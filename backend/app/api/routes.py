from fastapi import APIRouter, HTTPException

from app.ml.predictor import engine

router = APIRouter(prefix="/api/v1", tags=["Análise Preditiva KNN & SVM"])


def _ensure_ready() -> None:
    if engine.metrics_report is None or engine.eda_report is None:
        raise HTTPException(status_code=503, detail="Os modelos ainda estão sendo carregados.")


@router.get("/health")
def health_check():
    ready = engine.metrics_report is not None and engine.eda_report is not None
    return {
        "status": "healthy" if ready else "initializing",
        "models_loaded": list(engine.metrics_report["binary_models"].keys()) if ready and engine.metrics_report else [],
        "trained_at": engine.metrics_report.get("trained_at") if engine.metrics_report else None,
        "champion_model_id": engine.metrics_report.get("champion_model_id") if engine.metrics_report else None,
    }


@router.get("/overview")
def get_overview():
    _ensure_ready()
    assert engine.metrics_report is not None
    assert engine.eda_report is not None

    champ_id = engine.metrics_report["champion_model_id"]
    champ = engine.metrics_report["binary_models"][champ_id]
    comparison = [
        {
            "model_id": m_id,
            "model_name": m_data["model_name"],
            "short_name": m_data["short_name"],
            "train_seconds": m_data["train_seconds"],
            **m_data["metrics"],
        }
        for m_id, m_data in engine.metrics_report["binary_models"].items()
    ]

    return {
        "trained_at": engine.metrics_report["trained_at"],
        "total_pipeline_seconds": engine.metrics_report["total_pipeline_seconds"],
        "train_file": engine.metrics_report["train_file"],
        "test_file": engine.metrics_report["test_file"],
        "champion_model_id": champ_id,
        "champion_model_name": champ["model_name"],
        "champion_metrics": champ["metrics"],
        "dataset_summary": engine.eda_report["dataset_summary"],
        "model_comparison": comparison,
        "attack_cat_distribution": engine.eda_report["attack_cat_distribution"],
        "top_features_consensus": engine.metrics_report["importance_methodology"]["consensus_top_features"],
    }


@router.get("/models/metrics")
def get_model_metrics():
    _ensure_ready()
    return engine.metrics_report


@router.get("/eda")
def get_eda():
    _ensure_ready()
    return engine.eda_report
