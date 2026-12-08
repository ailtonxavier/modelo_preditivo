from fastapi import APIRouter, File, Form, HTTPException, UploadFile

from app.ml.predictor import engine
from app.schemas import BatchSampleRequest, PredictionRequest, PredictionResponse, RetrainRequest

router = APIRouter(prefix="/api/v1", tags=["Predictive Analytics"])


def _ensure_ready() -> None:
    if engine.bundle is None or engine.metrics_report is None or engine.eda_report is None:
        raise HTTPException(status_code=503, detail="Modelos ainda estao sendo inicializados.")


@router.get("/health")
def health_check():
    ready = engine.bundle is not None and engine.metrics_report is not None
    return {
        "status": "healthy" if ready else "initializing",
        "is_training": engine.is_training,
        "models_loaded": list(engine.bundle["binary_models"].keys()) if engine.bundle else [],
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
    comparison = []
    for m_id, m_data in engine.metrics_report["binary_models"].items():
        comparison.append(
            {
                "model_id": m_id,
                "model_name": m_data["model_name"],
                "train_seconds": m_data["train_seconds"],
                **m_data["metrics"],
            }
        )

    return {
        "trained_at": engine.metrics_report["trained_at"],
        "total_pipeline_seconds": engine.metrics_report["total_pipeline_seconds"],
        "train_file": engine.metrics_report["train_file"],
        "test_file": engine.metrics_report["test_file"],
        "champion_model_id": champ_id,
        "champion_model_name": champ["model_name"],
        "champion_metrics": champ["metrics"],
        "multiclass_summary": {
            "model_name": engine.metrics_report["multiclass_model"]["model_name"],
            "accuracy": engine.metrics_report["multiclass_model"]["accuracy"],
            "macro_f1": engine.metrics_report["multiclass_model"]["macro_f1"],
            "weighted_f1": engine.metrics_report["multiclass_model"]["weighted_f1"],
        },
        "dataset_summary": engine.eda_report["dataset_summary"],
        "model_comparison": comparison,
        "attack_cat_distribution": engine.eda_report["attack_cat_distribution"],
        "top_services": engine.eda_report["services"][:8],
    }


@router.get("/eda")
def get_eda():
    _ensure_ready()
    return engine.eda_report


@router.get("/models/metrics")
def get_model_metrics():
    _ensure_ready()
    return engine.metrics_report


@router.get("/samples")
def get_samples():
    _ensure_ready()
    assert engine.metrics_report is not None
    assert engine.eda_report is not None
    return {
        "samples": engine.samples,
        "feature_defaults": engine.metrics_report["feature_defaults"],
        "feature_metadata": engine.metrics_report["feature_metadata"],
        "categorical_options": engine.eda_report["categorical_options"],
    }


@router.post("/predict", response_model=PredictionResponse)
def predict_flow(payload: PredictionRequest):
    _ensure_ready()
    try:
        return engine.predict_single(
            raw_features=payload.features,
            model_id=payload.model_id,
            threshold=payload.threshold,
        )
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Erro ao executar inferencia: {exc}") from exc


@router.post("/predict/batch")
async def predict_batch_upload(
    file: UploadFile = File(...),
    model_id: str = Form("lightgbm"),
    threshold: float = Form(0.5),
):
    _ensure_ready()
    if not file.filename or not file.filename.lower().endswith(".csv"):
        raise HTTPException(status_code=400, detail="Envie um arquivo com extensao .csv valido.")
    content = await file.read()
    if not content:
        raise HTTPException(status_code=400, detail="O arquivo CSV enviado esta vazio.")
    try:
        return engine.predict_batch_csv_bytes(
            content=content,
            filename=file.filename,
            model_id=model_id,
            threshold=float(threshold),
        )
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Falha ao processar lote CSV: {exc}") from exc


@router.post("/predict/batch-sample")
def predict_batch_sample(payload: BatchSampleRequest):
    _ensure_ready()
    try:
        return engine.predict_batch_test_sample(
            size=payload.size,
            model_id=payload.model_id,
            threshold=payload.threshold,
            seed=payload.seed,
        )
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Falha ao pontuar amostra de teste: {exc}") from exc


@router.post("/models/retrain")
def retrain_models(payload: RetrainRequest):
    if engine.is_training:
        raise HTTPException(status_code=409, detail="Um ciclo de retreinamento ja esta em execucao.")
    try:
        report = engine.retrain(
            random_state=payload.random_state,
            lgbm_estimators=payload.lgbm_estimators,
            rf_estimators=payload.rf_estimators,
        )
        return {
            "status": "completed",
            "trained_at": report["trained_at"],
            "total_pipeline_seconds": report["total_pipeline_seconds"],
            "champion_model_id": report["champion_model_id"],
        }
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Falha no retreinamento: {exc}") from exc
