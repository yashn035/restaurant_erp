"""
prediction_service.py — XGBoost Demand Prediction Engine
==========================================================
Loads the trained XGBoost model and provides validated prediction
methods for both DataFrames and Pydantic IngredientRecord payloads.
"""

import logging
import math
import os
from typing import List

import joblib
import numpy as np
import pandas as pd
from xgboost import XGBRegressor

from config import settings
from models import AlertSeverity, IngredientRecord, PredictionResult

logger = logging.getLogger(__name__)

# Must match the columns the serialized XGBoost model was trained on.
FEATURE_COLUMNS = [
    "current_stock",
    "lead_time_days",
    "is_weekend",
    "seasonality_index",
    "weather_impact_score",
]


class DemandPredictor:
    """Encapsulates XGBoost model loading and inference."""

    def __init__(self, model_path: str = None):
        self.model = None
        self.model_path = model_path or settings.MODEL_PATH
        self._load_model()

    def _load_model(self) -> None:
        """Load the XGBoost model from native JSON (preferred) or legacy joblib."""
        target = self.model_path
        if not os.path.exists(target) and target.endswith(".json"):
            fallback = target[:-5] + ".joblib"
            if os.path.exists(fallback):
                logger.warning(f"Native JSON model not found; falling back to {fallback}")
                target = fallback

        try:
            if target.endswith(".json"):
                model = XGBRegressor()
                model.load_model(target)
                self.model = model
            else:
                self.model = joblib.load(target)
            logger.info(f"XGBoost model loaded successfully from: {target}")
        except FileNotFoundError:
            logger.error(
                f"Model file not found at {target}. "
                f"Run 'python train_mock_model.py' first."
            )
            raise
        except Exception as exc:
            logger.error(f"Failed to load model: {exc}")
            raise

    @staticmethod
    def _classify_severity(days_until_stockout: float, lead_time_days: int) -> AlertSeverity:
        if days_until_stockout < 1.0:
            return AlertSeverity.CRITICAL
        if days_until_stockout <= lead_time_days:
            return AlertSeverity.HIGH
        if days_until_stockout <= lead_time_days * 1.5:
            return AlertSeverity.MEDIUM
        return AlertSeverity.LOW

    @staticmethod
    def _compute_reorder_qty(current_stock: float, daily_usage: float, lead_time_days: int) -> float:
        target_cover_days = max(7, lead_time_days + 3)
        raw_qty = max(daily_usage * target_cover_days - current_stock, daily_usage * 3)
        return round(max(0.0, raw_qty), 2)

    def predict(self, inventory_df: pd.DataFrame) -> List[PredictionResult]:
        """Run XGBoost inference on a DataFrame containing FEATURE_COLUMNS."""
        if self.model is None:
            raise RuntimeError("Model is not loaded. Cannot run predictions.")

        if inventory_df is None or inventory_df.empty:
            logger.warning("Empty inventory DataFrame — nothing to predict.")
            return []

        missing_cols = [col for col in FEATURE_COLUMNS if col not in inventory_df.columns]
        if missing_cols:
            raise ValueError(f"Missing required feature columns: {missing_cols}")

        df = inventory_df.reset_index(drop=True).copy()
        X = df[FEATURE_COLUMNS].astype(float)

        if X.isna().any().any():
            raise ValueError("Feature matrix contains NaN values.")

        logger.info(f"Running XGBoost prediction on {len(X)} ingredient(s)...")
        raw_predictions = self.model.predict(X)
        predicted_usage = np.maximum(np.asarray(raw_predictions, dtype=float), 0.01)

        results: List[PredictionResult] = []
        for pos, row in df.iterrows():
            usage = float(predicted_usage[pos])
            if not math.isfinite(usage) or usage <= 0:
                usage = 0.01

            stock = max(0.0, float(row["current_stock"]))
            lead = max(1, int(round(float(row["lead_time_days"]))))
            days_left = stock / usage
            if not math.isfinite(days_left):
                days_left = 9999.0

            needs_reorder = days_left <= lead
            severity = self._classify_severity(days_left, lead)
            suggested_qty = (
                self._compute_reorder_qty(stock, usage, lead) if needs_reorder else 0.0
            )

            category = row.get("category", "Other")
            if hasattr(category, "value"):
                category = category.value

            results.append(
                PredictionResult(
                    ingredient_id=str(row["ingredient_id"]),
                    name=str(row["name"]),
                    category=str(category),
                    current_stock=round(stock, 3),
                    unit=str(row.get("unit", "unit")),
                    lead_time_days=lead,
                    predicted_daily_usage=round(usage, 3),
                    days_until_stockout=round(days_left, 2),
                    suggested_reorder_qty=suggested_qty,
                    reorder_needed=needs_reorder,
                    severity=severity,
                )
            )

        reorder_count = sum(1 for r in results if r.reorder_needed)
        logger.info(
            f"Prediction complete: {reorder_count}/{len(results)} item(s) flagged for reorder."
        )
        return results

    def predict_records(self, records: List[IngredientRecord]) -> List[PredictionResult]:
        """Run XGBoost inference directly on validated Pydantic IngredientRecord objects."""
        if not records:
            return []
        rows = [
            {
                "ingredient_id": rec.ingredient_id,
                "name": rec.name,
                "category": rec.category.value,
                "current_stock": rec.current_stock,
                "unit": rec.unit,
                "lead_time_days": rec.lead_time_days,
                "supplier": rec.supplier or "",
                "is_weekend": rec.is_weekend,
                "seasonality_index": rec.seasonality_index,
                "weather_impact_score": rec.weather_impact_score,
            }
            for rec in records
        ]
        return self.predict(pd.DataFrame(rows))


predictor = DemandPredictor()
