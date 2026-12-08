import json
import logging
import math
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Tuple

import joblib
import lightgbm as lgb
import numpy as np
import pandas as pd
from sklearn.compose import ColumnTransformer
from sklearn.ensemble import RandomForestClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (
    accuracy_score,
    average_precision_score,
    balanced_accuracy_score,
    brier_score_loss,
    classification_report,
    cohen_kappa_score,
    confusion_matrix,
    f1_score,
    log_loss,
    matthews_corrcoef,
    precision_recall_curve,
    precision_score,
    recall_score,
    roc_auc_score,
    roc_curve,
)
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import LabelEncoder, OneHotEncoder, OrdinalEncoder, StandardScaler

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
SAMPLES_PATH = ARTIFACTS_DIR / "samples.json"
REPORT_SCHEMA_VERSION = "2.0"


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
    thresholds = [round(t, 2) for t in np.arange(0.05, 0.96, 0.05)]
    results = []
    total = len(y_true)
    for thr in thresholds:
        y_pred = (y_prob >= thr).astype(int)
        tn, fp, fn, tp = confusion_matrix(y_true, y_pred, labels=[0, 1]).ravel()
        precision = tp / (tp + fp) if (tp + fp) > 0 else 0.0
        recall = tp / (tp + fn) if (tp + fn) > 0 else 0.0
        f1 = (2 * precision * recall / (precision + recall)) if (precision + recall) > 0 else 0.0
        fpr = fp / (fp + tn) if (fp + tn) > 0 else 0.0
        specificity = tn / (tn + fp) if (tn + fp) > 0 else 0.0
        accuracy = (tp + tn) / total if total > 0 else 0.0
        alert_rate = (tp + fp) / total if total > 0 else 0.0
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
                "specificity": _safe_float(specificity, 4),
                "alert_rate": _safe_float(alert_rate, 4),
            }
        )
    return results


def _compute_calibration_curve(
    y_true: np.ndarray, y_prob: np.ndarray, n_bins: int = 10
) -> Tuple[List[Dict[str, Any]], float]:
    edges = np.linspace(0.0, 1.0, n_bins + 1)
    bins_out = []
    ece = 0.0
    total = len(y_true)
    for i in range(n_bins):
        lo, hi = edges[i], edges[i + 1]
        if i == n_bins - 1:
            mask = (y_prob >= lo) & (y_prob <= hi)
        else:
            mask = (y_prob >= lo) & (y_prob < hi)
        cnt = int(mask.sum())
        if cnt > 0:
            mean_pred = float(y_prob[mask].mean())
            frac_pos = float(y_true[mask].mean())
            ece += (cnt / total) * abs(frac_pos - mean_pred)
            bins_out.append(
                {
                    "bin": f"{int(lo * 100)}-{int(hi * 100)}%",
                    "mean_predicted": _safe_float(mean_pred, 4),
                    "fraction_positive": _safe_float(frac_pos, 4),
                    "perfect": _safe_float((lo + hi) / 2.0, 4),
                    "count": cnt,
                }
            )
    return bins_out, _safe_float(ece, 4)


def _compute_score_density_and_ks(
    y_true: np.ndarray, y_prob: np.ndarray, n_bins: int = 20
) -> Tuple[List[Dict[str, Any]], float, float]:
    edges = np.linspace(0.0, 1.0, n_bins + 1)
    norm_probs = y_prob[y_true == 0]
    att_probs = y_prob[y_true == 1]
    norm_counts, _ = np.histogram(norm_probs, bins=edges)
    att_counts, _ = np.histogram(att_probs, bins=edges)
    norm_pct = norm_counts / max(len(norm_probs), 1)
    att_pct = att_counts / max(len(att_probs), 1)
    cdf_norm = np.cumsum(norm_pct)
    cdf_att = np.cumsum(att_pct)
    ks_diffs = np.abs(cdf_norm - cdf_att)
    ks_idx = int(np.argmax(ks_diffs))
    ks_stat = float(ks_diffs[ks_idx])
    ks_threshold = float((edges[ks_idx] + edges[ks_idx + 1]) / 2.0)

    distribution = []
    for i in range(n_bins):
        center = (edges[i] + edges[i + 1]) / 2.0
        distribution.append(
            {
                "score": _safe_float(center, 3),
                "range": f"{int(edges[i] * 100)}-{int(edges[i + 1] * 100)}%",
                "normal_pct": _safe_float(norm_pct[i] * 100.0, 2),
                "attack_pct": _safe_float(att_pct[i] * 100.0, 2),
                "cdf_normal": _safe_float(cdf_norm[i], 4),
                "cdf_attack": _safe_float(cdf_att[i], 4),
                "ks_gap": _safe_float(ks_diffs[i], 4),
            }
        )
    return distribution, _safe_float(ks_stat, 4), _safe_float(ks_threshold, 3)


def _compute_slice_analysis(
    test_df: pd.DataFrame, y_true: np.ndarray, y_prob: np.ndarray
) -> Dict[str, List[Dict[str, Any]]]:
    y_pred = (y_prob >= 0.5).astype(int)
    slices: Dict[str, List[Dict[str, Any]]] = {"by_protocol": [], "by_service": []}

    for col, key, top_n in [("proto", "by_protocol", 8), ("service", "by_service", 8)]:
        top_vals = list(test_df[col].value_counts().head(top_n).index)
        rows = []
        for val in top_vals:
            mask = (test_df[col] == val).to_numpy()
            n = int(mask.sum())
            if n == 0:
                continue
            yt = y_true[mask]
            yp = y_pred[mask]
            ypr = y_prob[mask]
            auc_val = (
                _safe_float(roc_auc_score(yt, ypr), 4)
                if len(np.unique(yt)) == 2
                else None
            )
            rows.append(
                {
                    "slice": "nao_identificado" if str(val) == "-" else str(val),
                    "count": n,
                    "attack_rate": _safe_float(100.0 * float(yt.mean()), 2),
                    "accuracy": _safe_float(accuracy_score(yt, yp), 4),
                    "precision": _safe_float(precision_score(yt, yp, zero_division=0), 4),
                    "recall": _safe_float(recall_score(yt, yp, zero_division=0), 4),
                    "f1": _safe_float(f1_score(yt, yp, zero_division=0), 4),
                    "roc_auc": auc_val,
                }
            )
        slices[key] = rows
    return slices


def _evaluate_binary_model(
    model_id: str,
    model_name: str,
    description: str,
    y_true: np.ndarray,
    y_prob: np.ndarray,
    train_seconds: float,
    feature_importances: List[Dict[str, Any]],
) -> Dict[str, Any]:
    y_pred = (y_prob >= 0.5).astype(int)
    tn, fp, fn, tp = confusion_matrix(y_true, y_pred, labels=[0, 1]).ravel()
    fpr_arr, tpr_arr, _ = roc_curve(y_true, y_prob)
    prec_arr, rec_arr, _ = precision_recall_curve(y_true, y_prob)
    cal_curve, ece = _compute_calibration_curve(y_true, y_prob, n_bins=10)
    score_dist, ks_stat, ks_thr = _compute_score_density_and_ks(y_true, y_prob, n_bins=20)
    clipped_prob = np.clip(y_prob, 1e-7, 1.0 - 1e-7)

    return {
        "model_id": model_id,
        "model_name": model_name,
        "description": description,
        "train_seconds": _safe_float(train_seconds, 2),
        "metrics": {
            "accuracy": _safe_float(accuracy_score(y_true, y_pred), 4),
            "balanced_accuracy": _safe_float(balanced_accuracy_score(y_true, y_pred), 4),
            "precision": _safe_float(precision_score(y_true, y_pred, zero_division=0), 4),
            "recall": _safe_float(recall_score(y_true, y_pred, zero_division=0), 4),
            "f1": _safe_float(f1_score(y_true, y_pred, zero_division=0), 4),
            "roc_auc": _safe_float(roc_auc_score(y_true, y_prob), 4),
            "pr_auc": _safe_float(average_precision_score(y_true, y_prob), 4),
            "mcc": _safe_float(matthews_corrcoef(y_true, y_pred), 4),
            "cohen_kappa": _safe_float(cohen_kappa_score(y_true, y_pred), 4),
            "brier_score": _safe_float(brier_score_loss(y_true, y_prob), 4),
            "log_loss": _safe_float(log_loss(y_true, clipped_prob), 4),
            "ece": ece,
            "ks_statistic": ks_stat,
            "ks_threshold": ks_thr,
            "fpr": _safe_float(fp / (fp + tn) if (fp + tn) > 0 else 0.0, 4),
            "specificity": _safe_float(tn / (tn + fp) if (tn + fp) > 0 else 0.0, 4),
        },
        "confusion_matrix": {
            "tp": int(tp),
            "fp": int(fp),
            "tn": int(tn),
            "fn": int(fn),
        },
        "roc_curve": _sample_curve(fpr_arr, tpr_arr, max_points=65),
        "pr_curve": _sample_curve(rec_arr[::-1], prec_arr[::-1], max_points=65),
        "calibration_curve": cal_curve,
        "score_distribution": score_dist,
        "threshold_analysis": _compute_threshold_analysis(y_true, y_prob),
        "feature_importances": feature_importances[:18],
    }


def _build_feature_importance_list(importances: np.ndarray) -> List[Dict[str, Any]]:
    total = float(np.sum(importances))
    norm = importances / total if total > 0 else importances
    items = []
    for idx, feat in enumerate(ALL_FEATURES):
        meta = FEATURE_METADATA.get(feat, {})
        items.append(
            {
                "feature": feat,
                "label": meta.get("label", feat),
                "group": meta.get("group", "Geral"),
                "importance": _safe_float(norm[idx], 5),
                "raw_importance": _safe_float(importances[idx], 4),
            }
        )
    items.sort(key=lambda x: x["importance"], reverse=True)
    return items


def _build_eda_report(train_df: pd.DataFrame, test_df: pd.DataFrame) -> Dict[str, Any]:
    # Attack category comparison between train and test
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

    # Top protocols by volume (using combined view or test set)
    combined = pd.concat(
        [
            train_df[["proto", "service", "state", "label", "attack_cat", "sttl", "ct_state_ttl", "dur", "rate", "sbytes", "dbytes"]],
            test_df[["proto", "service", "state", "label", "attack_cat", "sttl", "ct_state_ttl", "dur", "rate", "sbytes", "dbytes"]],
        ],
        ignore_index=True,
    )

    proto_stats = []
    for proto, grp in combined.groupby("proto"):
        total = len(grp)
        attacks = int(grp["label"].sum())
        normal = total - attacks
        proto_stats.append(
            {
                "name": str(proto),
                "total": int(total),
                "normal": int(normal),
                "attack": int(attacks),
                "attack_rate": _safe_float(100.0 * attacks / total, 2),
            }
        )
    proto_stats.sort(key=lambda x: x["total"], reverse=True)
    top_protocols = proto_stats[:10]

    service_stats = []
    for svc, grp in combined.groupby("service"):
        total = len(grp)
        attacks = int(grp["label"].sum())
        normal = total - attacks
        service_stats.append(
            {
                "name": "nao_identificado" if svc == "-" else str(svc),
                "raw_name": str(svc),
                "total": int(total),
                "normal": int(normal),
                "attack": int(attacks),
                "attack_rate": _safe_float(100.0 * attacks / total, 2),
            }
        )
    service_stats.sort(key=lambda x: x["total"], reverse=True)

    state_stats = []
    for st, grp in combined.groupby("state"):
        total = len(grp)
        attacks = int(grp["label"].sum())
        normal = total - attacks
        state_stats.append(
            {
                "name": str(st),
                "total": int(total),
                "normal": int(normal),
                "attack": int(attacks),
                "attack_rate": _safe_float(100.0 * attacks / total, 2),
            }
        )
    state_stats.sort(key=lambda x: x["total"], reverse=True)
    state_stats = state_stats[:8]

    # STTL distribution (key discriminating signal in UNSW-NB15)
    sttl_bins = [
        ("0-31", 0, 31),
        ("32-63", 32, 63),
        ("64-127", 64, 127),
        ("128-253", 128, 253),
        ("254-255", 254, 255),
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

    # ct_state_ttl distribution
    ct_state_ttl_dist = []
    for val in sorted(combined["ct_state_ttl"].unique()):
        sub = combined[combined["ct_state_ttl"] == val]
        att = int((sub["label"] == 1).sum())
        norm = int((sub["label"] == 0).sum())
        ct_state_ttl_dist.append(
            {
                "value": str(int(val)),
                "normal": norm,
                "attack": att,
                "attack_rate": _safe_float(100.0 * att / len(sub), 2) if len(sub) > 0 else 0.0,
            }
        )

    # Stratified scatter sample (log10 transformed bytes & rate/dur)
    rng = np.random.default_rng(42)
    scatter_normal = []
    scatter_attack = []
    for lbl, target_list in [(0, scatter_normal), (1, scatter_attack)]:
        sub = test_df[test_df["label"] == lbl]
        sample_idx = rng.choice(len(sub), size=min(180, len(sub)), replace=False)
        sampled = sub.iloc[sample_idx]
        for _, row in sampled.iterrows():
            target_list.append(
                {
                    "log_sbytes": _safe_float(math.log10(max(float(row["sbytes"]), 0.0) + 1.0), 3),
                    "log_dbytes": _safe_float(math.log10(max(float(row["dbytes"]), 0.0) + 1.0), 3),
                    "log_rate": _safe_float(math.log10(max(float(row["rate"]), 0.0) + 1.0), 3),
                    "sttl": int(row["sttl"]),
                    "dur": _safe_float(row["dur"], 4),
                    "attack_cat": str(row["attack_cat"]),
                }
            )

    # Feature descriptive stats: Normal vs Attack on test_df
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
                "normal_mean": _safe_float(n_mean, 3),
                "attack_mean": _safe_float(a_mean, 3),
                "normal_median": _safe_float(n_med, 3),
                "attack_median": _safe_float(a_med, 3),
                "p95": _safe_float(test_df[feat].quantile(0.95), 3),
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
            "train_attack_count": int((train_df["label"] == 1).sum()),
            "train_normal_count": int((train_df["label"] == 0).sum()),
            "train_attack_pct": _safe_float(100.0 * (train_df["label"] == 1).mean(), 2),
            "test_attack_count": int((test_df["label"] == 1).sum()),
            "test_normal_count": int((test_df["label"] == 0).sum()),
            "test_attack_pct": _safe_float(100.0 * (test_df["label"] == 1).mean(), 2),
            "attack_categories_count": len(categories),
            "unique_protocols": int(combined["proto"].nunique()),
            "unique_services": int(combined["service"].nunique()),
            "missing_values": 0,
        },
        "attack_cat_distribution": attack_cat_distribution,
        "top_protocols": top_protocols,
        "services": service_stats,
        "states": state_stats,
        "sttl_distribution": sttl_distribution,
        "ct_state_ttl_distribution": ct_state_ttl_dist,
        "scatter_normal": scatter_normal,
        "scatter_attack": scatter_attack,
        "feature_stats": feature_stats,
        "categorical_options": {
            "proto": sorted(list(train_df["proto"].value_counts().head(25).index)),
            "service": sorted(list(train_df["service"].unique())),
            "state": sorted(list(train_df["state"].unique())),
        },
    }


def _extract_samples(test_df: pd.DataFrame) -> List[Dict[str, Any]]:
    samples = []
    rng = np.random.default_rng(42)
    categories = [
        "Normal",
        "Generic",
        "Exploits",
        "Fuzzers",
        "DoS",
        "Reconnaissance",
        "Analysis",
        "Backdoor",
        "Shellcode",
        "Worms",
    ]
    sample_id = 1
    for cat in categories:
        sub = test_df[test_df["attack_cat"] == cat]
        if len(sub) == 0:
            continue
        k = min(3, len(sub))
        chosen = sub.iloc[rng.choice(len(sub), size=k, replace=False)]
        for idx_num, (_, row) in enumerate(chosen.iterrows(), start=1):
            feats = {}
            for col in CATEGORICAL_FEATURES:
                feats[col] = str(row[col])
            for col in NUMERIC_FEATURES:
                feats[col] = _safe_float(row[col], 6)
            samples.append(
                {
                    "sample_id": f"sample_{sample_id}",
                    "name": f"{cat} #{idx_num} ({row['proto'].upper()} / {row['service']})",
                    "true_label": int(row["label"]),
                    "true_attack_cat": str(row["attack_cat"]),
                    "source_row_id": int(row["id"]) if "id" in row else sample_id,
                    "features": feats,
                }
            )
            sample_id += 1
    return samples


def train_and_save_artifacts(
    random_state: int = 42,
    lgbm_estimators: int = 250,
    rf_estimators: int = 140,
) -> Dict[str, Any]:
    ARTIFACTS_DIR.mkdir(parents=True, exist_ok=True)
    t_total = time.perf_counter()
    logger.info("Loading datasets from %s and %s", TRAIN_CSV, TEST_CSV)

    train_df = load_dataset(TRAIN_CSV)
    test_df = load_dataset(TEST_CSV)

    X_train_raw = train_df[ALL_FEATURES].copy()
    y_train_bin = train_df["label"].values
    X_test_raw = test_df[ALL_FEATURES].copy()
    y_test_bin = test_df["label"].values

    # Compute default values (median for numeric, mode for categorical) for inference completion
    feature_defaults: Dict[str, Any] = {}
    for col in CATEGORICAL_FEATURES:
        feature_defaults[col] = str(X_train_raw[col].mode().iloc[0])
    for col in NUMERIC_FEATURES:
        feature_defaults[col] = _safe_float(X_train_raw[col].median(), 6)

    # Tree encoder: OrdinalEncoder safe for unseen categories in test/inference
    ordinal_encoder = OrdinalEncoder(
        handle_unknown="use_encoded_value",
        unknown_value=-1,
        dtype=np.float64,
    )
    X_train_tree = X_train_raw.copy()
    X_test_tree = X_test_raw.copy()
    X_train_tree[CATEGORICAL_FEATURES] = ordinal_encoder.fit_transform(X_train_raw[CATEGORICAL_FEATURES])
    X_test_tree[CATEGORICAL_FEATURES] = ordinal_encoder.transform(X_test_raw[CATEGORICAL_FEATURES])

    X_train_tree_np = X_train_tree[ALL_FEATURES].to_numpy(dtype=np.float64)
    X_test_tree_np = X_test_tree[ALL_FEATURES].to_numpy(dtype=np.float64)

    # 1. LightGBM Binary Classifier
    logger.info("Training LightGBM binary classifier...")
    t0 = time.perf_counter()
    lgbm_bin = lgb.LGBMClassifier(
        n_estimators=lgbm_estimators,
        learning_rate=0.06,
        num_leaves=63,
        subsample=0.8,
        subsample_freq=1,
        colsample_bytree=0.8,
        min_child_samples=25,
        class_weight="balanced",
        random_state=random_state,
        n_jobs=-1,
        verbose=-1,
    )
    lgbm_bin.fit(X_train_tree_np, y_train_bin)
    lgbm_train_time = time.perf_counter() - t0
    lgbm_probs = lgbm_bin.predict_proba(X_test_tree_np)[:, 1]
    lgbm_gain = lgbm_bin.booster_.feature_importance(importance_type="gain")
    lgbm_eval = _evaluate_binary_model(
        model_id="lightgbm",
        model_name="LightGBM Gradient Boosting",
        description="Gradient Boosted Decision Trees com split por ganho, balanceamento de classes e suporte nativo a explicabilidade SHAP (pred_contrib).",
        y_true=y_test_bin,
        y_prob=lgbm_probs,
        train_seconds=lgbm_train_time,
        feature_importances=_build_feature_importance_list(lgbm_gain),
    )

    # 2. Random Forest Binary Classifier
    logger.info("Training Random Forest binary classifier...")
    t0 = time.perf_counter()
    rf_bin = RandomForestClassifier(
        n_estimators=rf_estimators,
        max_depth=20,
        min_samples_leaf=2,
        class_weight="balanced_subsample",
        random_state=random_state,
        n_jobs=-1,
    )
    rf_bin.fit(X_train_tree_np, y_train_bin)
    rf_train_time = time.perf_counter() - t0
    rf_probs = rf_bin.predict_proba(X_test_tree_np)[:, 1]
    rf_eval = _evaluate_binary_model(
        model_id="random_forest",
        model_name="Random Forest Ensemble",
        description="Floresta de arvores de decisao com bagging e subamostragem balanceada para comparacao de estabilidade e variancia.",
        y_true=y_test_bin,
        y_prob=rf_probs,
        train_seconds=rf_train_time,
        feature_importances=_build_feature_importance_list(rf_bin.feature_importances_),
    )

    # 3. Logistic Regression Binary Classifier (Baseline Linear)
    logger.info("Training Logistic Regression baseline...")
    t0 = time.perf_counter()
    linear_pre = ColumnTransformer(
        transformers=[
            ("num", StandardScaler(), NUMERIC_FEATURES),
            ("cat", OneHotEncoder(handle_unknown="ignore", sparse_output=True), CATEGORICAL_FEATURES),
        ]
    )
    logreg_pipe = Pipeline(
        steps=[
            ("preprocess", linear_pre),
            (
                "clf",
                LogisticRegression(
                    max_iter=400,
                    C=1.0,
                    class_weight="balanced",
                    solver="lbfgs",
                    random_state=random_state,
                ),
            ),
        ]
    )
    logreg_pipe.fit(X_train_raw, y_train_bin)
    lr_train_time = time.perf_counter() - t0
    lr_probs = logreg_pipe.predict_proba(X_test_raw)[:, 1]

    # Map Logistic Regression coefficients back to original 42 features (mean abs coef for one-hot groups)
    coefs = np.abs(logreg_pipe.named_steps["clf"].coef_[0])
    num_count = len(NUMERIC_FEATURES)
    lr_imp_map = {}
    for i, feat in enumerate(NUMERIC_FEATURES):
        lr_imp_map[feat] = float(coefs[i])
    ohe = logreg_pipe.named_steps["preprocess"].named_transformers_["cat"]
    offset = num_count
    for cat_feat, cats in zip(CATEGORICAL_FEATURES, ohe.categories_):
        n_cats = len(cats)
        lr_imp_map[cat_feat] = float(np.mean(coefs[offset : offset + n_cats])) if n_cats > 0 else 0.0
        offset += n_cats
    lr_imp_arr = np.array([lr_imp_map[f] for f in ALL_FEATURES], dtype=np.float64)

    lr_eval = _evaluate_binary_model(
        model_id="logistic_regression",
        model_name="Logistic Regression (Baseline Linear)",
        description="Modelo linear regularizado (L2) com StandardScaler e One-Hot Encoding, usado como referencia de ganho nao-linear.",
        y_true=y_test_bin,
        y_prob=lr_probs,
        train_seconds=lr_train_time,
        feature_importances=_build_feature_importance_list(lr_imp_arr),
    )

    # 4. Multiclass LightGBM (10 attack categories)
    logger.info("Training LightGBM multiclass attack classifier...")
    t0 = time.perf_counter()
    cat_encoder = LabelEncoder()
    y_train_multi = cat_encoder.fit_transform(train_df["attack_cat"].values)
    y_test_multi = cat_encoder.transform(test_df["attack_cat"].values)
    class_names = [str(c) for c in cat_encoder.classes_]

    lgbm_multi = lgb.LGBMClassifier(
        objective="multiclass",
        num_class=len(class_names),
        n_estimators=min(lgbm_estimators, 220),
        learning_rate=0.06,
        num_leaves=63,
        subsample=0.8,
        subsample_freq=1,
        colsample_bytree=0.8,
        min_child_samples=20,
        class_weight="balanced",
        random_state=random_state,
        n_jobs=-1,
        verbose=-1,
    )
    lgbm_multi.fit(X_train_tree_np, y_train_multi)
    multi_train_time = time.perf_counter() - t0
    y_pred_multi = lgbm_multi.predict(X_test_tree_np)

    multi_cm = confusion_matrix(y_test_multi, y_pred_multi, labels=list(range(len(class_names))))
    multi_cls_report = classification_report(
        y_test_multi,
        y_pred_multi,
        target_names=class_names,
        output_dict=True,
        zero_division=0,
    )
    per_class_metrics = []
    for cname in class_names:
        entry = multi_cls_report.get(cname, {})
        per_class_metrics.append(
            {
                "category": cname,
                "precision": _safe_float(entry.get("precision", 0.0), 4),
                "recall": _safe_float(entry.get("recall", 0.0), 4),
                "f1": _safe_float(entry.get("f1-score", 0.0), 4),
                "support": int(entry.get("support", 0)),
            }
        )
    per_class_metrics.sort(key=lambda x: x["support"], reverse=True)

    multiclass_report = {
        "model_name": "LightGBM Multiclasse (10 Categorias)",
        "train_seconds": _safe_float(multi_train_time, 2),
        "accuracy": _safe_float(accuracy_score(y_test_multi, y_pred_multi), 4),
        "macro_f1": _safe_float(multi_cls_report["macro avg"]["f1-score"], 4),
        "weighted_f1": _safe_float(multi_cls_report["weighted avg"]["f1-score"], 4),
        "classes": class_names,
        "confusion_matrix": multi_cm.tolist(),
        "per_class": per_class_metrics,
    }

    # Build EDA & samples
    logger.info("Computing EDA summaries and extracting test samples...")
    eda_report = _build_eda_report(train_df, test_df)
    samples = _extract_samples(test_df)

    binary_models_report = {
        "lightgbm": lgbm_eval,
        "random_forest": rf_eval,
        "logistic_regression": lr_eval,
    }
    champion_id = max(
        binary_models_report.keys(),
        key=lambda k: binary_models_report[k]["metrics"]["roc_auc"],
    )
    champion_probs_map = {
        "lightgbm": lgbm_probs,
        "random_forest": rf_probs,
        "logistic_regression": lr_probs,
    }
    slice_analysis = _compute_slice_analysis(
        test_df, y_test_bin, champion_probs_map[champion_id]
    )

    metrics_report = {
        "schema_version": REPORT_SCHEMA_VERSION,
        "trained_at": datetime.now(timezone.utc).isoformat(),
        "total_pipeline_seconds": _safe_float(time.perf_counter() - t_total, 2),
        "hyperparameters": {
            "random_state": random_state,
            "lgbm_estimators": lgbm_estimators,
            "rf_estimators": rf_estimators,
        },
        "champion_model_id": champion_id,
        "train_file": TRAIN_CSV.name,
        "test_file": TEST_CSV.name,
        "binary_models": binary_models_report,
        "multiclass_model": multiclass_report,
        "slice_analysis": slice_analysis,
        "feature_defaults": feature_defaults,
        "feature_metadata": FEATURE_METADATA,
    }

    bundle = {
        "ordinal_encoder": ordinal_encoder,
        "cat_encoder": cat_encoder,
        "binary_models": {
            "lightgbm": lgbm_bin,
            "random_forest": rf_bin,
            "logistic_regression": logreg_pipe,
        },
        "multiclass_model": lgbm_multi,
        "feature_defaults": feature_defaults,
        "class_names": class_names,
    }

    logger.info("Persisting artifacts to %s", ARTIFACTS_DIR)
    joblib.dump(bundle, MODEL_ARTIFACT_PATH, compress=3)
    METRICS_REPORT_PATH.write_text(json.dumps(metrics_report, indent=2), encoding="utf-8")
    EDA_REPORT_PATH.write_text(json.dumps(eda_report, indent=2), encoding="utf-8")
    SAMPLES_PATH.write_text(json.dumps(samples, indent=2), encoding="utf-8")

    logger.info("Training pipeline finished in %.2fs", time.perf_counter() - t_total)
    return {
        "bundle": bundle,
        "metrics_report": metrics_report,
        "eda_report": eda_report,
        "samples": samples,
    }


def load_or_train_artifacts() -> Dict[str, Any]:
    if (
        MODEL_ARTIFACT_PATH.exists()
        and METRICS_REPORT_PATH.exists()
        and EDA_REPORT_PATH.exists()
        and SAMPLES_PATH.exists()
    ):
        logger.info("Loading cached model artifacts from %s", ARTIFACTS_DIR)
        bundle = joblib.load(MODEL_ARTIFACT_PATH)
        metrics_report = json.loads(METRICS_REPORT_PATH.read_text(encoding="utf-8"))
        if metrics_report.get("schema_version") != REPORT_SCHEMA_VERSION:
            logger.info("Cached artifacts schema outdated; retraining for schema %s", REPORT_SCHEMA_VERSION)
            return train_and_save_artifacts()
        eda_report = json.loads(EDA_REPORT_PATH.read_text(encoding="utf-8"))
        samples = json.loads(SAMPLES_PATH.read_text(encoding="utf-8"))
        return {
            "bundle": bundle,
            "metrics_report": metrics_report,
            "eda_report": eda_report,
            "samples": samples,
        }
    return train_and_save_artifacts()
