import logging
import os
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.routes import router as api_router
from app.ml.predictor import engine

logging.basicConfig(
    level=os.getenv("LOG_LEVEL", "INFO"),
    format="%(asctime)s | %(levelname)s | %(name)s | %(message)s",
)
logger = logging.getLogger("unsw.main")


@asynccontextmanager
async def lifespan(_app: FastAPI):
    logger.info("Iniciando API de Análise Preditiva UNSW-NB15 (KNN e SVM)...")
    engine.initialize()
    logger.info("Relatórios e modelos KNN/SVM prontos.")
    yield
    logger.info("Encerrando API.")


app = FastAPI(
    title="Análise Preditiva UNSW-NB15 (KNN & SVM)",
    description=(
        "API simplificada de detecção de intrusão em redes sobre o dataset UNSW-NB15, "
        "comparando os modelos clássicos KNN e SVM com análise de variáveis mais importantes."
    ),
    version="2.0.0",
    lifespan=lifespan,
)

cors_origins = os.getenv("CORS_ORIGINS", "*").split(",")
app.add_middleware(
    CORSMiddleware,
    allow_origins=[o.strip() for o in cors_origins if o.strip()],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(api_router)


@app.get("/")
def root():
    return {
        "service": "Análise Preditiva UNSW-NB15 (KNN & SVM)",
        "docs": "/docs",
        "health": "/api/v1/health",
    }
