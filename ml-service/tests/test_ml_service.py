"""Live FastAPI + XGBoost verification tests for ml-service."""

import asyncio
import sys
from pathlib import Path

import httpx
import pandas as pd

ML_DIR = Path(__file__).resolve().parents[1]
if str(ML_DIR) not in sys.path:
    sys.path.insert(0, str(ML_DIR))

import config as ml_config
import main as ml_main
from prediction_service import predictor


def _request(method: str, path: str, **kwargs) -> httpx.Response:
    async def _run():
        transport = httpx.ASGITransport(app=ml_main.app)
        async with httpx.AsyncClient(transport=transport, base_url="http://testserver") as client:
            return await client.request(method, path, **kwargs)

    return asyncio.run(_run())


def test_health_endpoint():
    ml_config.settings.ML_API_KEY = ""
    resp = _request("GET", "/health")
    assert resp.status_code == 200
    body = resp.json()
    assert body["status"] == "healthy"
    assert body["model_loaded"] is True


def test_predict_items_runs_real_xgboost_inference():
    ml_config.settings.ML_API_KEY = ""
    payload = {
        "items": [
            {
                "ingredient_id": "ING-PANEER",
                "name": "Paneer",
                "category": "Dairy",
                "current_stock": 1.2,
                "unit": "kg",
                "lead_time_days": 3,
                "is_weekend": 1,
                "seasonality_index": 1.3,
                "weather_impact_score": 0.2,
            },
            {
                "ingredient_id": "ING-RICE",
                "name": "Basmati Rice",
                "category": "Unknown ERPNext Group",
                "current_stock": 50.0,
                "unit": "kg",
                "lead_time_days": 2,
                "is_weekend": 0,
                "seasonality_index": 1.0,
                "weather_impact_score": 0.0,
            },
        ]
    }
    resp = _request("POST", "/predict/items", json=payload)
    assert resp.status_code == 200
    body = resp.json()
    assert body["count"] == 2
    assert len(body["predictions"]) == 2
    paneer = body["predictions"][0]
    rice = body["predictions"][1]
    assert paneer["predicted_daily_usage"] > 0
    assert paneer["days_until_stockout"] >= 0
    assert paneer["severity"] in {"critical", "high", "medium", "low"}
    assert paneer["reorder_needed"] is True
    assert paneer["suggested_reorder_qty"] > 0
    assert rice["category"] == "Other"  # Unknown group gracefully coerced


def test_predict_single_demand_and_validation_errors():
    ml_config.settings.ML_API_KEY = ""
    ok = _request(
        "POST",
        "/predict/demand",
        json={
            "ingredient_id": "ING-OIL",
            "name": "Cooking Oil",
            "current_stock": 12.0,
            "unit": "l",
            "lead_time_days": 2,
        },
    )
    assert ok.status_code == 200
    assert ok.json()["ingredient_id"] == "ING-OIL"

    # Negative stock must return 422
    bad_stock = _request(
        "POST",
        "/predict/demand",
        json={
            "ingredient_id": "ING-OIL",
            "name": "Cooking Oil",
            "current_stock": -5.0,
            "unit": "l",
        },
    )
    assert bad_stock.status_code == 422

    # Empty items batch must return 422
    empty = _request("POST", "/predict/items", json={"items": []})
    assert empty.status_code == 422


def test_api_key_guard_when_configured():
    ml_config.settings.ML_API_KEY = "test-secret-key"
    try:
        r_unauth = _request(
            "POST",
            "/predict/demand",
            json={"ingredient_id": "X", "name": "Item X", "current_stock": 5.0},
        )
        assert r_unauth.status_code == 401

        r_ok = _request(
            "POST",
            "/predict/demand",
            headers={"X-API-Key": "test-secret-key"},
            json={"ingredient_id": "X", "name": "Item X", "current_stock": 5.0},
        )
        assert r_ok.status_code == 200
    finally:
        ml_config.settings.ML_API_KEY = ""


def test_non_contiguous_dataframe_index_regression():
    df = pd.DataFrame(
        [
            {
                "ingredient_id": "A",
                "name": "Item A",
                "category": "Dairy",
                "current_stock": 3.0,
                "unit": "kg",
                "lead_time_days": 2,
                "is_weekend": 0,
                "seasonality_index": 1.0,
                "weather_impact_score": 0.0,
            },
            {
                "ingredient_id": "B",
                "name": "Item B",
                "category": "Produce",
                "current_stock": 10.0,
                "unit": "kg",
                "lead_time_days": 1,
                "is_weekend": 1,
                "seasonality_index": 1.2,
                "weather_impact_score": 0.1,
            },
        ],
        index=[10, 42],  # Previously crashed with IndexError on predicted_usage[idx]!
    )
    results = predictor.predict(df)
    assert len(results) == 2
    assert results[0].ingredient_id == "A"
    assert results[1].ingredient_id == "B"


def test_alert_service_escapes_html_injection():
    from alert_service import alert_service
    from models import AlertSeverity, PredictionResult

    evil_item = PredictionResult(
        ingredient_id="EVIL-1",
        name="<script>alert('xss')</script>",
        category="Dairy",
        current_stock=0.5,
        unit="<b>kg</b>",
        lead_time_days=2,
        predicted_daily_usage=2.0,
        days_until_stockout=0.25,
        suggested_reorder_qty=10.0,
        reorder_needed=True,
        severity=AlertSeverity.CRITICAL,
    )
    rows_html = alert_service._build_table_rows([evil_item])
    assert "<script>" not in rows_html
    assert "&lt;script&gt;" in rows_html
    assert "<b>kg</b>" not in rows_html
