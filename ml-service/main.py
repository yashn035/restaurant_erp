"""
main.py — FastAPI Application Entry Point
============================================
Endpoints:
    - GET  /health           Service & model health check
    - POST /predict/items    Pydantic-validated XGBoost demand forecast (ERPNext v15)
    - POST /predict/demand   Single-ingredient XGBoost forecast
    - POST /predict          On-demand forecast from configured ERPNext/MongoDB source
    - POST /trigger-batch    Manually trigger the daily batch stock-check job
    - WS   /ws/alerts        Real-time WebSocket alert broadcasts
"""

import hmac
import json
import logging
import os
import sys
from contextlib import asynccontextmanager
from typing import List, Optional

from fastapi import Depends, FastAPI, Header, HTTPException, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from alert_service import alert_service
from config import settings
from db_service import fetch_active_inventory
from models import (
    BatchJobResponse,
    DemandPredictionRequest,
    DemandPredictionResponse,
    IngredientRecord,
    PredictionResult,
    WebSocketNotification,
)
from prediction_service import predictor
from scheduler import run_daily_stock_check, shutdown_scheduler, start_scheduler

logging.basicConfig(
    level=logging.DEBUG if settings.DEBUG else logging.INFO,
    format="%(asctime)s | %(levelname)-8s | %(name)-25s | %(message)s",
    datefmt="%Y-%m-%d %H:%M:%S",
    handlers=[
        logging.StreamHandler(sys.stdout),
        logging.FileHandler(
            os.path.join(os.path.dirname(__file__), "alert_service.log"),
            encoding="utf-8",
        ),
    ],
)
logger = logging.getLogger("main")


def verify_api_key(x_api_key: Optional[str] = Header(default=None, alias="X-API-Key")) -> None:
    """Validate optional shared API key when ML_API_KEY is configured."""
    if not settings.ML_API_KEY:
        return
    if not x_api_key or not hmac.compare_digest(x_api_key, settings.ML_API_KEY):
        raise HTTPException(status_code=401, detail="Invalid or missing X-API-Key header.")


class ConnectionManager:
    """Manages active WebSocket connections for real-time low-stock alerts."""

    def __init__(self):
        self.active_connections: List[WebSocket] = []

    async def connect(self, websocket: WebSocket):
        await websocket.accept()
        self.active_connections.append(websocket)

    def disconnect(self, websocket: WebSocket):
        if websocket in self.active_connections:
            self.active_connections.remove(websocket)

    async def broadcast(self, payload: WebSocketNotification):
        if not self.active_connections:
            return
        message = payload.model_dump_json()
        disconnected = []
        for connection in self.active_connections:
            try:
                await connection.send_text(message)
            except Exception:
                disconnected.append(connection)
        for conn in disconnected:
            self.disconnect(conn)


ws_manager = ConnectionManager()


@asynccontextmanager
async def lifespan(app: FastAPI):
    logger.info(f"{settings.APP_NAME} v{settings.APP_VERSION} starting up...")
    if predictor.model is None:
        raise RuntimeError("XGBoost model failed to load.")
    start_scheduler()
    yield
    shutdown_scheduler()
    logger.info("ML Service stopped.")


app = FastAPI(
    title=settings.APP_NAME,
    version=settings.APP_VERSION,
    description=(
        "Predictive low-stock alerting and demand forecasting microservice "
        "for Epicurean Restaurant ERP (ERPNext v15 + FastAPI + XGBoost)."
    ),
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health", tags=["System"])
async def health_check():
    """Health check endpoint reporting service status and model readiness."""
    return {
        "status": "healthy",
        "service": settings.APP_NAME,
        "version": settings.APP_VERSION,
        "model_loaded": predictor.model is not None,
    }


@app.post(
    "/predict/items",
    response_model=DemandPredictionResponse,
    tags=["Prediction"],
    summary="Predict daily demand for validated ingredient payloads",
    dependencies=[Depends(verify_api_key)],
)
async def predict_items(request: DemandPredictionRequest):
    """Accept validated ingredient records (e.g., from ERPNext v15) and run XGBoost inference."""
    try:
        predictions = predictor.predict_records(request.items)
        reorder_count = sum(1 for p in predictions if p.reorder_needed)
        return DemandPredictionResponse(
            count=len(predictions),
            reorder_count=reorder_count,
            model_version="xgboost",
            predictions=predictions,
        )
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc))
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc))
    except Exception as exc:
        logger.error(f"/predict/items failed: {exc}", exc_info=True)
        raise HTTPException(status_code=500, detail="Demand prediction failed.")


@app.post(
    "/predict/demand",
    response_model=PredictionResult,
    tags=["Prediction"],
    summary="Predict daily demand for a single ingredient",
    dependencies=[Depends(verify_api_key)],
)
async def predict_single_demand(record: IngredientRecord):
    """Run XGBoost inference for one validated ingredient record."""
    try:
        return predictor.predict_records([record])[0]
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc))
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc))
    except Exception as exc:
        logger.error(f"/predict/demand failed: {exc}", exc_info=True)
        raise HTTPException(status_code=500, detail="Demand prediction failed.")


@app.post(
    "/predict",
    response_model=List[PredictionResult],
    tags=["Prediction"],
    summary="On-demand prediction using configured ERPNext or MongoDB inventory source",
    dependencies=[Depends(verify_api_key)],
)
async def predict_inventory():
    """Fetch active inventory from configured source and return XGBoost predictions."""
    try:
        inventory_df = fetch_active_inventory()
        if inventory_df.empty:
            return []
        return predictor.predict(inventory_df)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc))
    except Exception as exc:
        logger.error(f"Prediction endpoint failed: {exc}", exc_info=True)
        raise HTTPException(status_code=500, detail=f"Prediction failed: {exc}")


@app.post(
    "/trigger-batch",
    response_model=BatchJobResponse,
    tags=["Scheduler"],
    summary="Manually trigger the daily batch stock-check job",
    dependencies=[Depends(verify_api_key)],
)
async def trigger_batch():
    """Run the daily stock check job on demand and broadcast WebSocket alerts."""
    try:
        reorder_items = run_daily_stock_check()
        if reorder_items and ws_manager.active_connections:
            ws_payload = alert_service.build_websocket_payload(reorder_items)
            await ws_manager.broadcast(ws_payload)
        inventory_df = fetch_active_inventory()
        return BatchJobResponse(
            status="completed",
            items_checked=len(inventory_df),
            alerts_triggered=len(reorder_items),
            details=reorder_items,
        )
    except Exception as exc:
        logger.error(f"Batch trigger failed: {exc}", exc_info=True)
        raise HTTPException(status_code=500, detail=f"Batch job failed: {exc}")


@app.websocket("/ws/alerts")
async def websocket_alerts(websocket: WebSocket):
    """WebSocket endpoint for live dashboard low-stock alert notifications."""
    await ws_manager.connect(websocket)
    try:
        while True:
            data = await websocket.receive_text()
            if data.lower() == "ping":
                await websocket.send_text(json.dumps({"event": "pong", "status": "connected"}))
            elif data.lower() == "get_latest":
                from scheduler import last_batch_alerts

                if last_batch_alerts:
                    payload = alert_service.build_websocket_payload(last_batch_alerts)
                    await websocket.send_text(payload.model_dump_json())
                else:
                    await websocket.send_text(
                        json.dumps({"event": "info", "message": "No recent alerts"})
                    )
    except WebSocketDisconnect:
        ws_manager.disconnect(websocket)


if __name__ == "__main__":
    import uvicorn

    uvicorn.run("main:app", host="0.0.0.0", port=settings.PORT, reload=True, log_level="info")
