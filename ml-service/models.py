"""
models.py — Pydantic Data Schemas
===================================
Single source of truth for request/response validation across the
FastAPI + XGBoost demand forecasting and low-stock alert microservice.
"""

from datetime import datetime, timezone
from enum import Enum
from typing import List, Optional

from pydantic import BaseModel, Field, field_validator


class AlertSeverity(str, Enum):
    """Severity levels for stock alerts."""

    CRITICAL = "critical"  # Stockout imminent (< 1 day)
    HIGH = "high"          # Reorder needed within lead time
    MEDIUM = "medium"      # Approaching reorder threshold
    LOW = "low"            # Comfortable buffer


class IngredientCategory(str, Enum):
    """Standard ingredient categories."""

    PRODUCE = "Produce"
    MEAT = "Meat"
    DAIRY = "Dairy"
    DRY_GOODS = "Dry Goods"
    BEVERAGE = "Beverage"
    OTHER = "Other"


class IngredientRecord(BaseModel):
    """Validated input record representing one ingredient for XGBoost inference."""

    ingredient_id: str = Field(..., min_length=1, max_length=140, description="Unique identifier / ERPNext Item code")
    name: str = Field(..., min_length=1, max_length=200, description="Ingredient name")
    category: IngredientCategory = Field(default=IngredientCategory.OTHER)
    current_stock: float = Field(..., ge=0, description="Current stock in units")
    unit: str = Field(default="unit", min_length=1, max_length=32, description="Unit of measurement (kg, g, l, etc.)")
    lead_time_days: int = Field(default=2, ge=1, le=90, description="Days required for supplier delivery")
    supplier: Optional[str] = None

    # Contextual features used by the XGBoost model
    is_weekend: int = Field(default=0, ge=0, le=1)
    seasonality_index: float = Field(default=1.0, ge=0.0, le=2.0)
    weather_impact_score: float = Field(default=0.0, ge=-1.0, le=1.0)

    @field_validator("category", mode="before")
    @classmethod
    def coerce_category(cls, value):
        if isinstance(value, IngredientCategory):
            return value
        if isinstance(value, str):
            for member in IngredientCategory:
                if member.value.lower() == value.strip().lower():
                    return member
        return IngredientCategory.OTHER


class DemandPredictionRequest(BaseModel):
    """Batch request payload for POST /predict/items."""

    items: List[IngredientRecord] = Field(..., min_length=1, max_length=500)


class PredictionResult(BaseModel):
    """Output of the XGBoost prediction for a single ingredient."""

    ingredient_id: str
    name: str
    category: str
    current_stock: float
    unit: str
    lead_time_days: int
    predicted_daily_usage: float = Field(..., description="Model-predicted daily consumption")
    days_until_stockout: float = Field(..., description="Current Stock / Predicted Usage")
    suggested_reorder_qty: float = Field(default=0.0, description="Recommended order quantity when reorder_needed=True")
    reorder_needed: bool = Field(..., description="True if days_until_stockout <= lead_time_days")
    severity: AlertSeverity
    predicted_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))


class DemandPredictionResponse(BaseModel):
    """Structured batch response for POST /predict/items."""

    count: int
    reorder_count: int
    model_version: str = "xgboost"
    predictions: List[PredictionResult]


class AlertPayload(BaseModel):
    """Structured payload for an email or push alert."""

    subject: str
    recipient: str
    items: List[PredictionResult]
    generated_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    total_critical: int = 0
    total_high: int = 0


class WebSocketNotification(BaseModel):
    """Payload broadcast to connected frontend dashboards over /ws/alerts."""

    event: str = "low_stock_alert"
    timestamp: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    alerts: List[PredictionResult]
    summary: str = Field(..., description="Human-readable summary, e.g. '3 items need reorder'")


class BatchJobResponse(BaseModel):
    """Response from the /trigger-batch endpoint."""

    status: str
    items_checked: int
    alerts_triggered: int
    details: List[PredictionResult]
