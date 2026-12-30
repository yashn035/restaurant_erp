"""
train_mock_model.py — Generate a Mock XGBoost Model
======================================================
Creates synthetic training data and trains an XGBoost Regressor
to predict Target_Next_Day_Usage. Saves the model as
demand_model.joblib so the service can run immediately.

Run this ONCE before starting the service:
    python train_mock_model.py
"""

import os
import numpy as np
import pandas as pd
from xgboost import XGBRegressor
import joblib

# ── Output path ──────────────────────────────────────────────────
MODEL_DIR = os.path.dirname(os.path.abspath(__file__))
MODEL_PATH = os.path.join(MODEL_DIR, "demand_model.joblib")

# ── Feature columns (must match prediction_service.py) ───────────
FEATURE_COLUMNS = [
    "current_stock",
    "lead_time_days",
    "is_weekend",
    "seasonality_index",
    "weather_impact_score",
]


def generate_synthetic_data(n_samples: int = 2000) -> pd.DataFrame:
    """
    Generates synthetic training data that simulates real restaurant
    inventory consumption patterns.

    The target (daily usage) is a noisy function of:
        - Base consumption rate (varies by stock level proxy)
        - Weekend boost (~20% more on weekends)
        - Seasonality multiplier
        - Weather impact (hot weather → more beverages, etc.)
        - Lead time as a proxy for ingredient importance
    """
    np.random.seed(42)

    data = {
        "current_stock": np.random.uniform(0.5, 50.0, n_samples),
        "lead_time_days": np.random.choice([1, 2, 3, 5, 7], n_samples),
        "is_weekend": np.random.choice([0, 1], n_samples, p=[0.71, 0.29]),
        "seasonality_index": np.random.uniform(0.6, 1.6, n_samples),
        "weather_impact_score": np.random.uniform(-0.5, 0.5, n_samples),
    }

    df = pd.DataFrame(data)

    # ── Synthetic target: Target_Next_Day_Usage ──────────────────
    # Base usage: roughly proportional to log(stock) — busier restaurants
    # keep more stock.
    base_usage = 1.5 + 0.8 * np.log1p(df["current_stock"])

    # Weekend boost: 20% higher on weekends
    weekend_effect = 1.0 + 0.2 * df["is_weekend"]

    # Seasonality: direct multiplier
    season_effect = df["seasonality_index"]

    # Weather: adds/subtracts up to 15% of base
    weather_effect = 1.0 + 0.15 * df["weather_impact_score"]

    # Lead time: shorter lead times correlate with high-demand items
    lead_effect = 1.0 + 0.05 * (5 - df["lead_time_days"])

    # Combine all factors with Gaussian noise
    noise = np.random.normal(0, 0.3, n_samples)
    df["Target_Next_Day_Usage"] = np.maximum(
        0.1,
        base_usage * weekend_effect * season_effect * weather_effect * lead_effect
        + noise,
    )

    return df


def train_model():
    """Train XGBoost Regressor and save to disk."""
    print("=" * 50)
    print("🏗️  Generating synthetic training data...")
    df = generate_synthetic_data(2000)

    X = df[FEATURE_COLUMNS]
    y = df["Target_Next_Day_Usage"]

    print(f"   Samples: {len(df)}")
    print(f"   Features: {FEATURE_COLUMNS}")
    print(f"   Target stats: mean={y.mean():.2f}, "
          f"std={y.std():.2f}, min={y.min():.2f}, max={y.max():.2f}")
    print()

    # ── Train XGBoost ────────────────────────────────────────────
    print("🔧 Training XGBoost Regressor...")
    model = XGBRegressor(
        n_estimators=150,
        max_depth=5,
        learning_rate=0.1,
        subsample=0.8,
        colsample_bytree=0.8,
        random_state=42,
        objective="reg:squarederror",
    )
    model.fit(X, y, verbose=False)

    # ── Evaluate (quick sanity check) ────────────────────────────
    predictions = model.predict(X)
    mae = np.mean(np.abs(predictions - y))
    r2 = 1 - np.sum((y - predictions) ** 2) / np.sum((y - y.mean()) ** 2)
    print(f"   Train MAE: {mae:.3f}")
    print(f"   Train R²:  {r2:.4f}")
    print()

    # ── Save model ───────────────────────────────────────────────
    joblib.dump(model, MODEL_PATH)
    size_kb = os.path.getsize(MODEL_PATH) / 1024
    print(f"💾 Model saved to: {MODEL_PATH} ({size_kb:.1f} KB)")
    print("=" * 50)
    print("✅ Done! You can now start the service with:")
    print("   python -m uvicorn main:app --port 8500 --reload")


if __name__ == "__main__":
    train_model()
