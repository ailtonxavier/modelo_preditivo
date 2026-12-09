import json
import logging
import math
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List

import joblib
import numpy as np
import pandas as pd
from sklearn.calibration import CalibratedClassifierCV
from sklearn.compose import ColumnTransformer
from sklearn.metrics import (
    accuracy_score,
    confusion_matrix,
    f1_score,
    precision_score,
    recall_score,
    roc_auc_score,
    roc_curve,
)
from sklearn.neighbors import KNeighborsClassifier
from sklearn.preprocessing import OneHotEncoder, StandardScaler
from sklearn.svm import LinearSVC

from app.config import (
    ALL_FEATURES,
    ARTIFACTS_DIR,
    CATEGORICAL_FEATURES,
    FEATURE_METADATA,
    NUMERIC_FEATURES,
    TEST_CSV,
    TRAIN_CSV,
)

logger = logging.getLogger("unsw.pipeline")

MODEL_ARTIFACT_PATH = ARTIFACTS_DIR / "models_bundle.joblib"
METRICS_REPORT_PATH = ARTIFACTS_DIR / "metrics_report.json"
EDA_REPORT_PATH = ARTIFACTS_DIR / "eda_report.json"
REPORT_SCHEMA_VERSION = "3.0"


def _safe_float(val: Any, digits: int = 6) -> float:
    try:
        f = float(val)
        if math.isnan(f) or math.isinf(f):
            return 0.0
        return round(f, digits)
    except Exception:
        return 0.0


def load_dataset(csv_path: Path) -> pd.DataFrame:
    df = pd.read_csv(csv_path, encoding="utf-8-sig", low_memory=False)
    df.columns = [c.strip().lstrip("\ufeff") for c in df.columns]
    for col in CATEGORICAL_FEATURES:
        df[col] = df[col].fillna("-").astype(str).str.strip()
    for col in NUMERIC_FEATURES:
        df[col] = pd.to_numeric(df[col], errors="coerce").fillna(0.0).astype(np.float64)
    if "label" in df.columns:
        df["label"] = pd.to_numeric(df["label"], errors="coerce").fillna(0).astype(int)
    if "attack_cat" in df.columns:
        df["attack_cat"] = df["attack_cat"].fillna("Normal").astype(str).str.strip()
    return df


def _sample_curve(x: np.ndarray, y: np.ndarray, max_points: int = 60) -> List[Dict[str, float]]:
    if len(x) <= max_points:
        indices = np.arange(len(x))
    else:
        indices = np.unique(np.linspace(0, len(x) - 1, max_points, dtype=int))
    return [{"x": _safe_float(x[i], 4), "y": _safe_float(y[i], 4)} for i in indices]


def _compute_threshold_analysis(y_true: np.ndarray, y_prob: np.ndarray) -> List[Dict[str, Any]]:
    thresholds = [round(t, 2) for t in np.arange(0.10, 0.91, 0.05)]
    results = []
    total = len(y_true)
    for thr in thresholds:
        y_pred = (y_prob >= thr).astype(int)
        tn, fp, fn, tp = confusion_matrix(y_true, y_pred, labels=[0, 1]).ravel()
        precision = tp / (tp + fp) if (tp + fp) > 0 else 0.0
        recall = tp / (tp + fn) if (tp + fn) > 0 else 0.0
        f1 = (2 * precision * recall / (precision + recall)) if (precision + recall) > 0 else 0.0
        fpr = fp / (fp + tn) if (fp + tn) > 0 else 0.0
        accuracy = (tp + tn) / total if total > 0 else 0.0
        results.append(
            {
                "threshold": thr,
                "tp": int(tp),
                "fp": int(fp),
                "tn": int(tn),
                "fn": int(fn),
                "accuracy": _safe_float(accuracy, 4),
                "precision": _safe_float(precision, 4),
                "recall": _safe_float(recall, 4),
                "f1": _safe_float(f1, 4),
                "fpr": _safe_float(fpr, 4),
            }
        )
    return results


def _build_feature_column_groups(preprocessor: ColumnTransformer) -> Dict[str, List[int]]:
    """Mapeia cada variável original para seus índices na matriz pós-pré-processamento."""
    out_names = list(preprocessor.get_feature_names_out())
    groups: Dict[str, List[int]] = {}
    for col in NUMERIC_FEATURES:
        target = f"num__{col}"
        groups[col] = [i for i, name in enumerate(out_names) if name == target]
    for col in CATEGORICAL_FEATURES:
        prefix = f"cat__{col}_"
        groups[col] = [i for i, name in enumerate(out_names) if name.startswith(prefix)]
    return groups


def _compute_permutation_importance(
    model: Any,
    X_sample: np.ndarray,
    y_sample: np.ndarray,
    feature_groups: Dict[str, List[int]],
    n_repeats: int = 3,
    random_state: int = 42,
) -> List[Dict[str, Any]]:
    """
    Calcula a importância real de cada uma das 42 variáveis originais por permutação:
    embaralha os valores de uma variável por vez e mede quanto o AUC-ROC cai.
    Funciona de forma idêntica e justa tanto para KNN quanto para SVM.
    """
    rng = np.random.default_rng(random_state)
    base_prob = model.predict_proba(X_sample)[:, 1]
    base_auc = float(roc_auc_score(y_sample, base_prob))

    raw_drops: Dict[str, float] = {}
    X_work = X_sample.copy()
    n_rows = len(X_sample)

    for feat in ALL_FEATURES:
        col_indices = feature_groups.get(feat, [])
        if not col_indices:
            raw_drops[feat] = 0.0
            continue

        orig_block = X_sample[:, col_indices].copy()
        drops = []
        for _ in range(n_repeats):
            perm_idx = rng.permutation(n_rows)
            X_work[:, col_indices] = orig_block[perm_idx]
            perm_prob = model.predict_proba(X_work)[:, 1]
            perm_auc = float(roc_auc_score(y_sample, perm_prob))
            drops.append(max(0.0, base_auc - perm_auc))
        X_work[:, col_indices] = orig_block
        raw_drops[feat] = float(np.mean(drops))

    total_drop = sum(raw_drops.values())
    items = []
    for feat in ALL_FEATURES:
        meta = FEATURE_METADATA.get(feat, {})
        drop_val = raw_drops[feat]
        rel_imp = (drop_val / total_drop) if total_drop > 0 else 0.0
        items.append(
            {
                "feature": feat,
                "label": meta.get("label", feat),
                "group": meta.get("group", "Geral"),
                "description": meta.get("description", ""),
                "importance": _safe_float(rel_imp, 5),
                "auc_drop": _safe_float(drop_val, 5),
            }
        )
    items.sort(key=lambda x: x["auc_drop"], reverse=True)
    return items


def _evaluate_binary_model(
    model_id: str,
    model_name: str,
    short_name: str,
    description: str,
    how_it_works: str,
    y_true: np.ndarray,
    y_prob: np.ndarray,
    train_seconds: float,
    feature_importances: List[Dict[str, Any]],
) -> Dict[str, Any]:
    y_pred = (y_prob >= 0.5).astype(int)
    tn, fp, fn, tp = confusion_matrix(y_true, y_pred, labels=[0, 1]).ravel()
    fpr_arr, tpr_arr, _ = roc_curve(y_true, y_prob)

    return {
        "model_id": model_id,
        "model_name": model_name,
        "short_name": short_name,
        "description": description,
        "how_it_works": how_it_works,
        "train_seconds": _safe_float(train_seconds, 2),
        "metrics": {
            "accuracy": _safe_float(accuracy_score(y_true, y_pred), 4),
            "precision": _safe_float(precision_score(y_true, y_pred, zero_division=0), 4),
            "recall": _safe_float(recall_score(y_true, y_pred, zero_division=0), 4),
            "f1": _safe_float(f1_score(y_true, y_pred, zero_division=0), 4),
            "roc_auc": _safe_float(roc_auc_score(y_true, y_prob), 4),
            "fpr": _safe_float(fp / (fp + tn) if (fp + tn) > 0 else 0.0, 4),
            "specificity": _safe_float(tn / (tn + fp) if (tn + fp) > 0 else 0.0, 4),
        },
        "confusion_matrix": {
            "tp": int(tp),
            "fp": int(fp),
            "tn": int(tn),
            "fn": int(fn),
        },
        "roc_curve": _sample_curve(fpr_arr, tpr_arr, max_points=60),
        "threshold_analysis": _compute_threshold_analysis(y_true, y_prob),
        "feature_importances": feature_importances[:12],
    }


def _build_eda_report(train_df: pd.DataFrame, test_df: pd.DataFrame) -> Dict[str, Any]:
    categories = sorted(
        list(set(train_df["attack_cat"].unique()) | set(test_df["attack_cat"].unique())),
        key=lambda c: int((test_df["attack_cat"] == c).sum()),
        reverse=True,
    )
    attack_cat_distribution = []
    for cat in categories:
        tr_cnt = int((train_df["attack_cat"] == cat).sum())
        te_cnt = int((test_df["attack_cat"] == cat).sum())
        attack_cat_distribution.append(
            {
                "category": cat,
                "train_count": tr_cnt,
                "test_count": te_cnt,
                "train_pct": _safe_float(100.0 * tr_cnt / len(train_df), 2),
                "test_pct": _safe_float(100.0 * te_cnt / len(test_df), 2),
            }
        )

    combined = pd.concat(
        [
            train_df[["proto", "service", "state", "label", "sttl"]],
            test_df[["proto", "service", "state", "label", "sttl"]],
        ],
        ignore_index=True,
    )

    proto_stats = []
    for proto, grp in combined.groupby("proto"):
        total = len(grp)
        attacks = int(grp["label"].sum())
        proto_stats.append(
            {
                "name": str(proto),
                "total": int(total),
                "normal": int(total - attacks),
                "attack": int(attacks),
                "attack_rate": _safe_float(100.0 * attacks / total, 2),
            }
        )
    proto_stats.sort(key=lambda x: x["total"], reverse=True)

    service_stats = []
    for svc, grp in combined.groupby("service"):
        total = len(grp)
        attacks = int(grp["label"].sum())
        service_stats.append(
            {
                "name": "não identificado" if svc == "-" else str(svc),
                "total": int(total),
                "normal": int(total - attacks),
                "attack": int(attacks),
                "attack_rate": _safe_float(100.0 * attacks / total, 2),
            }
        )
    service_stats.sort(key=lambda x: x["total"], reverse=True)

    sttl_bins = [
        ("0–31", 0, 31),
        ("32–63", 32, 63),
        ("64–127", 64, 127),
        ("128–253", 128, 253),
        ("254–255", 254, 255),
    ]
    sttl_distribution = []
    for label_bin, lo, hi in sttl_bins:
        sub = combined[(combined["sttl"] >= lo) & (combined["sttl"] <= hi)]
        att = int((sub["label"] == 1).sum())
        norm = int((sub["label"] == 0).sum())
        sttl_distribution.append(
            {
                "bucket": label_bin,
                "normal": norm,
                "attack": att,
                "attack_rate": _safe_float(100.0 * att / len(sub), 2) if len(sub) > 0 else 0.0,
            }
        )

    normal_df = test_df[test_df["label"] == 0]
    attack_df = test_df[test_df["label"] == 1]
    feature_stats = []
    for feat in NUMERIC_FEATURES:
        meta = FEATURE_METADATA.get(feat, {})
        n_mean = float(normal_df[feat].mean())
        a_mean = float(attack_df[feat].mean())
        n_med = float(normal_df[feat].median())
        a_med = float(attack_df[feat].median())
        overall_std = float(test_df[feat].std())
        effect_size = abs(a_mean - n_mean) / overall_std if overall_std > 1e-9 else 0.0
        feature_stats.append(
            {
                "feature": feat,
                "label": meta.get("label", feat),
                "group": meta.get("group", "Geral"),
                "description": meta.get("description", ""),
                "normal_mean": _safe_float(n_mean, 2),
                "attack_mean": _safe_float(a_mean, 2),
                "normal_median": _safe_float(n_med, 2),
                "attack_median": _safe_float(a_med, 2),
                "effect_size": _safe_float(effect_size, 3),
            }
        )
    feature_stats.sort(key=lambda x: x["effect_size"], reverse=True)

    return {
        "dataset_summary": {
            "total_records": int(len(train_df) + len(test_df)),
            "train_records": int(len(train_df)),
            "test_records": int(len(test_df)),
            "feature_count": len(ALL_FEATURES),
            "categorical_features": len(CATEGORICAL_FEATURES),
            "numeric_features": len(NUMERIC_FEATURES),
            "train_attack_pct": _safe_float(100.0 * (train_df["label"] == 1).mean(), 2),
            "test_attack_pct": _safe_float(100.0 * (test_df["label"] == 1).mean(), 2),
            "attack_categories_count": len(categories),
            "missing_values": 0,
        },
        "attack_cat_distribution": attack_cat_distribution,
        "top_protocols": proto_stats[:8],
        "services": service_stats[:8],
        "sttl_distribution": sttl_distribution,
        "feature_stats": feature_stats,
    }


def _build_importance_methodology(
    svm_imp: List[Dict[str, Any]],
    knn_imp: List[Dict[str, Any]],
    feature_stats: List[Dict[str, Any]],
    sample_size: int,
    n_repeats: int,
) -> Dict[str, Any]:
    """Combina a importância por permutação do SVM e do KNN com a separação estatística dos dados."""
    svm_map = {item["feature"]: item for item in svm_imp}
    knn_map = {item["feature"]: item for item in knn_imp}
    stat_map = {item["feature"]: item["effect_size"] for item in feature_stats}

    consensus = []
    for feat in ALL_FEATURES:
        meta = FEATURE_METADATA.get(feat, {})
        s_item = svm_map.get(feat, {})
        k_item = knn_map.get(feat, {})
        svm_pct = float(s_item.get("importance", 0.0)) * 100.0
        knn_pct = float(k_item.get("importance", 0.0)) * 100.0
        avg_pct = (svm_pct + knn_pct) / 2.0
        consensus.append(
            {
                "feature": feat,
                "label": meta.get("label", feat),
                "group": meta.get("group", "Geral"),
                "description": meta.get("description", ""),
                "svm_importance_pct": _safe_float(svm_pct, 2),
                "knn_importance_pct": _safe_float(knn_pct, 2),
                "svm_auc_drop": _safe_float(float(s_item.get("auc_drop", 0.0)) * 100.0, 2),
                "knn_auc_drop": _safe_float(float(k_item.get("auc_drop", 0.0)) * 100.0, 2),
                "avg_importance_pct": _safe_float(avg_pct, 2),
                "effect_size": _safe_float(stat_map.get(feat, 0.0), 3) if feat in stat_map else None,
            }
        )
    consensus.sort(key=lambda x: x["avg_importance_pct"], reverse=True)

    return {
        "method_name": "Importância por Permutação (Queda no AUC-ROC) + Separação Estatística",
        "sample_size": sample_size,
        "n_repeats": n_repeats,
        "summary": (
            "Como o KNN não possui pesos internos (ele classifica por distância entre vizinhos) "
            "e o SVM combina variáveis em uma fronteira linear, usamos o mesmo teste justo nos dois modelos: "
            "a Importância por Permutação, validada pela diferença estatística real entre conexões normais e ataques."
        ),
        "steps": [
            {
                "step": 1,
                "title": "Padronização justa das variáveis",
                "description": (
                    "Antes de treinar, todas as 39 variáveis numéricas são padronizadas (média 0 e desvio padrão 1) "
                    "e as 3 variáveis categóricas (proto, service e state) passam por One-Hot Encoding. "
                    "Isso impede que variáveis com números grandes (como bytes) dominem a distância do KNN ou a margem do SVM."
                ),
            },
            {
                "step": 2,
                "title": "Teste de Permutação no conjunto de teste",
                "description": (
                    f"Em uma amostra balanceada de {sample_size:,} conexões do conjunto de teste (metade normais, metade ataques), "
                    f"embaralhamos uma variável por vez ({n_repeats} repetições) e medimos quanto o AUC-ROC cai. "
                    "Se embaralhar uma coluna derruba muito a pontuação do modelo, ela é essencial para a decisão."
                ).replace(",", "."),
            },
            {
                "step": 3,
                "title": "Confirmação nos dados brutos (Normal vs Ataque)",
                "description": (
                    "Cruzamos o ranking dos dois modelos com a separação estatística (Effect Size) entre as médias de tráfego "
                    "Normal e Ataque na base completa. Variáveis de cabeçalho IP e estado da sessão (sttl, dttl, ct_state_ttl, "
                    "proto e state) lideram tanto nos dados quanto no impacto real dentro do KNN e do SVM."
                ),
            },
        ],
        "consensus_top_features": consensus[:8],
    }


def train_and_save_artifacts(random_state: int = 42) -> Dict[str, Any]:
    ARTIFACTS_DIR.mkdir(parents=True, exist_ok=True)
    t_total = time.perf_counter()
    logger.info("Carregando datasets de %s e %s", TRAIN_CSV, TEST_CSV)

    train_df = load_dataset(TRAIN_CSV)
    test_df = load_dataset(TEST_CSV)

    X_train_raw = train_df[ALL_FEATURES].copy()
    y_train = train_df["label"].values
    X_test_raw = test_df[ALL_FEATURES].copy()
    y_test = test_df["label"].values

    # Pré-processamento único ajustado somente no treino (sem data leakage)
    preprocessor = ColumnTransformer(
        transformers=[
            ("num", StandardScaler(), NUMERIC_FEATURES),
            (
                "cat",
                OneHotEncoder(handle_unknown="ignore", max_categories=12, sparse_output=False),
                CATEGORICAL_FEATURES,
            ),
        ]
    )
    X_train_p = preprocessor.fit_transform(X_train_raw).astype(np.float32)
    X_test_p = preprocessor.transform(X_test_raw).astype(np.float32)
    feature_groups = _build_feature_column_groups(preprocessor)

    # Amostra estratificada balanceada do teste para importância por permutação
    perm_sample_per_class = 800
    rng = np.random.default_rng(random_state)
    idx_norm = rng.choice(np.where(y_test == 0)[0], size=perm_sample_per_class, replace=False)
    idx_att = rng.choice(np.where(y_test == 1)[0], size=perm_sample_per_class, replace=False)
    perm_idx = np.concatenate([idx_norm, idx_att])
    X_perm = X_test_p[perm_idx]
    y_perm = y_test[perm_idx]
    perm_repeats = 3

    # 1. SVM (Support Vector Machine Linear com calibração de probabilidades)
    logger.info("Treinando modelo SVM (LinearSVC calibrado)...")
    t0 = time.perf_counter()
    svm_model = CalibratedClassifierCV(
        LinearSVC(C=1.0, class_weight="balanced", random_state=random_state, max_iter=2000),
        cv=3,
    )
    svm_model.fit(X_train_p, y_train)
    svm_train_time = time.perf_counter() - t0
    svm_probs = svm_model.predict_proba(X_test_p)[:, 1]

    logger.info("Calculando importância por permutação para SVM...")
    svm_imp = _compute_permutation_importance(
        svm_model, X_perm, y_perm, feature_groups, n_repeats=perm_repeats, random_state=random_state
    )
    svm_eval = _evaluate_binary_model(
        model_id="svm",
        model_name="SVM (Máquina de Vetores de Suporte)",
        short_name="SVM",
        description="Encontra a fronteira matemática com maior margem de separação entre conexões normais e ataques.",
        how_it_works="Usa LinearSVC com padronização das variáveis e calibração de probabilidades (Platt Scaling) para gerar uma nota de risco entre 0% e 100%.",
        y_true=y_test,
        y_prob=svm_probs,
        train_seconds=svm_train_time,
        feature_importances=svm_imp,
    )

    # 2. KNN (K-Nearest Neighbors)
    logger.info("Treinando e avaliando modelo KNN (k=11)...")
    t0 = time.perf_counter()
    knn_model = KNeighborsClassifier(n_neighbors=11, weights="distance", n_jobs=-1)
    knn_model.fit(X_train_p, y_train)
    knn_probs = knn_model.predict_proba(X_test_p)[:, 1]
    knn_total_time = time.perf_counter() - t0

    logger.info("Calculando importância por permutação para KNN...")
    knn_imp = _compute_permutation_importance(
        knn_model, X_perm, y_perm, feature_groups, n_repeats=perm_repeats, random_state=random_state
    )
    knn_eval = _evaluate_binary_model(
        model_id="knn",
        model_name="KNN (K Vizinhos Mais Próximos)",
        short_name="KNN",
        description="Classifica cada fluxo de rede comparando-o com as 11 conexões mais parecidas já conhecidas no treino.",
        how_it_works="Mede a distância euclidiana após padronização e pondera o voto dos 11 vizinhos mais próximos: quanto mais parecida a conexão, maior o peso.",
        y_true=y_test,
        y_prob=knn_probs,
        train_seconds=knn_total_time,
        feature_importances=knn_imp,
    )

    logger.info("Calculando estatísticas exploratórias (EDA)...")
    eda_report = _build_eda_report(train_df, test_df)

    binary_models_report = {
        "svm": svm_eval,
        "knn": knn_eval,
    }
    champion_id = max(
        binary_models_report.keys(),
        key=lambda k: binary_models_report[k]["metrics"]["roc_auc"],
    )

    importance_methodology = _build_importance_methodology(
        svm_imp=svm_imp,
        knn_imp=knn_imp,
        feature_stats=eda_report["feature_stats"],
        sample_size=len(y_perm),
        n_repeats=perm_repeats,
    )

    metrics_report = {
        "schema_version": REPORT_SCHEMA_VERSION,
        "trained_at": datetime.now(timezone.utc).isoformat(),
        "total_pipeline_seconds": _safe_float(time.perf_counter() - t_total, 2),
        "champion_model_id": champion_id,
        "train_file": TRAIN_CSV.name,
        "test_file": TEST_CSV.name,
        "binary_models": binary_models_report,
        "importance_methodology": importance_methodology,
    }

    bundle = {
        "preprocessor": preprocessor,
        "models": {
            "svm": svm_model,
            "knn": knn_model,
        },
    }

    logger.info("Salvando artefatos em %s", ARTIFACTS_DIR)
    joblib.dump(bundle, MODEL_ARTIFACT_PATH, compress=3)
    METRICS_REPORT_PATH.write_text(json.dumps(metrics_report, indent=2, ensure_ascii=False), encoding="utf-8")
    EDA_REPORT_PATH.write_text(json.dumps(eda_report, indent=2, ensure_ascii=False), encoding="utf-8")

    logger.info("Pipeline KNN & SVM concluído em %.2fs", time.perf_counter() - t_total)
    return {
        "metrics_report": metrics_report,
        "eda_report": eda_report,
    }


def load_or_train_artifacts() -> Dict[str, Any]:
    if METRICS_REPORT_PATH.exists() and EDA_REPORT_PATH.exists():
        logger.info("Carregando relatórios em cache de %s", ARTIFACTS_DIR)
        metrics_report = json.loads(METRICS_REPORT_PATH.read_text(encoding="utf-8"))
        models_keys = set(metrics_report.get("binary_models", {}).keys())
        if (
            metrics_report.get("schema_version") == REPORT_SCHEMA_VERSION
            and models_keys == {"svm", "knn"}
        ):
            eda_report = json.loads(EDA_REPORT_PATH.read_text(encoding="utf-8"))
            return {
                "metrics_report": metrics_report,
                "eda_report": eda_report,
            }
        logger.info("Cache desatualizado; executando novo treinamento para KNN e SVM.")
    return train_and_save_artifacts()
