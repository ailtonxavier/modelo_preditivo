import threading
from typing import Any, Dict, Optional

from app.ml.pipeline import load_or_train_artifacts


class AnalyticsEngine:
    """Mantém em memória os relatórios gerados pelo pipeline KNN e SVM."""

    def __init__(self) -> None:
        self._lock = threading.RLock()
        self.metrics_report: Optional[Dict[str, Any]] = None
        self.eda_report: Optional[Dict[str, Any]] = None

    def initialize(self) -> None:
        with self._lock:
            loaded = load_or_train_artifacts()
            self.metrics_report = loaded["metrics_report"]
            self.eda_report = loaded["eda_report"]


engine = AnalyticsEngine()
