from typing import Any, Dict, List, Optional
from pydantic import BaseModel, Field


class PredictionRequest(BaseModel):
    model_id: str = Field(
        default="lightgbm",
        description="Identificador do modelo binario: lightgbm, random_forest ou logistic_regression",
    )
    threshold: float = Field(default=0.5, ge=0.05, le=0.95)
    features: Dict[str, Any] = Field(
        ...,
        description="Dicionario com os atributos do fluxo de rede (campos omitidos recebem o valor mediano/padrao do treino)",
    )


class FeatureContribution(BaseModel):
    feature: str
    label: str
    value: Any
    contribution: float
    direction: str


class CategoryProbability(BaseModel):
    category: str
    probability: float


class ModelConsensusItem(BaseModel):
    model_id: str
    model_name: str
    attack_probability: float
    predicted_label: int
    verdict: str


class PredictionResponse(BaseModel):
    model_id: str
    model_name: str
    threshold: float
    predicted_label: int
    verdict: str
    risk_level: str
    attack_probability: float
    normal_probability: float
    predicted_attack_cat: str
    attack_cat_probabilities: List[CategoryProbability]
    feature_contributions: List[FeatureContribution]
    base_value: float
    model_consensus: List[ModelConsensusItem]
    normalized_features: Dict[str, Any]


class RetrainRequest(BaseModel):
    random_state: int = Field(default=42, ge=0, le=99999)
    lgbm_estimators: int = Field(default=250, ge=50, le=600)
    rf_estimators: int = Field(default=140, ge=30, le=400)


class BatchSampleRequest(BaseModel):
    size: int = Field(default=500, ge=20, le=5000)
    model_id: str = Field(default="lightgbm")
    threshold: float = Field(default=0.5, ge=0.05, le=0.95)
    seed: Optional[int] = Field(default=None)
