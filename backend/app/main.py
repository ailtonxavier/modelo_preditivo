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
    logger.info("Starting UNSW-NB15 Predictive Intrusion Analytics API...")
    engine.initialize()
    logger.info("Predictive engine ready.")
    yield
    logger.info("Shutting down API.")


app = FastAPI(
    title="NetSentinel UNSW-NB15 Predictive Analytics API",
    description=(
        "Plataforma de ciencia de dados preditiva para deteccao de intrusao em redes "
        "baseada no dataset UNSW-NB15, com benchmark multi-modelo, calibracao de limiar, "
        "explicabilidade local SHAP e inferencia em lote."
    ),
    version="1.0.0",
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
        "service": "NetSentinel UNSW-NB15 Predictive Analytics API",
        "docs": "/docs",
        "health": "/api/v1/health",
    }
