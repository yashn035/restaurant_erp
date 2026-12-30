"""
scheduler.py — APScheduler Daily Batch Job
=============================================
Orchestrates: DB/ERPNext fetch -> XGBoost predict -> Alert dispatch ->
Idempotent Purchase Order creation (ERPNext v15 preferred, legacy Node.js optional).
"""

import logging
from datetime import datetime, timezone
from typing import List

import httpx
from apscheduler.schedulers.asyncio import AsyncIOScheduler
from apscheduler.triggers.cron import CronTrigger

from alert_service import alert_service
from config import settings
from db_service import fetch_active_inventory
from models import PredictionResult
from prediction_service import predictor

logger = logging.getLogger(__name__)

scheduler = AsyncIOScheduler()
last_batch_alerts: List[PredictionResult] = []


def _dispatch_purchase_orders(reorder_items: List[PredictionResult]) -> None:
    """Create idempotent Purchase Orders in ERPNext v15 (or legacy Node.js API)."""
    today_str = datetime.now(timezone.utc).strftime("%Y-%m-%d")

    # 1. Preferred: ERPNext v15 idempotent Purchase Order REST API
    if settings.ERPNEXT_URL and settings.ERPNEXT_API_KEY and settings.ERPNEXT_API_SECRET:
        if not settings.ERPNEXT_DEFAULT_SUPPLIER or not settings.ERPNEXT_COMPANY:
            logger.warning(
                "ERPNext PO sync skipped: set ERPNEXT_DEFAULT_SUPPLIER and ERPNEXT_COMPANY."
            )
            return

        endpoint = (
            f"{settings.ERPNEXT_URL.rstrip('/')}"
            "/api/method/restaurant_erp.api.purchase_order.create_purchase_order"
        )
        headers = {
            "Authorization": f"token {settings.ERPNEXT_API_KEY}:{settings.ERPNEXT_API_SECRET}",
            "Content-Type": "application/json",
        }

        created, replayed = 0, 0
        with httpx.Client(timeout=settings.ERPNEXT_TIMEOUT) as client:
            for item in reorder_items:
                idem_key = f"ml-reorder-{today_str}-{item.ingredient_id}"
                payload = {
                    "supplier": settings.ERPNEXT_DEFAULT_SUPPLIER,
                    "company": settings.ERPNEXT_COMPANY,
                    "items": [
                        {
                            "item_code": item.ingredient_id,
                            "qty": max(item.suggested_reorder_qty, 1.0),
                            "rate": 0.0,
                        }
                    ],
                    "ml_generated": 1,
                    "reorder_reason": "low_stock",
                    "ml_severity": item.severity.value,
                    "predicted_daily_usage": item.predicted_daily_usage,
                    "days_until_stockout": item.days_until_stockout,
                    "ml_notes": f"Auto-generated: {item.days_until_stockout:.1f} days until stockout",
                }
                try:
                    resp = client.post(
                        endpoint,
                        json=payload,
                        headers={**headers, "Idempotency-Key": idem_key},
                    )
                    body = resp.json() if resp.content else {}
                    msg = body.get("message", body) if isinstance(body, dict) else {}
                    if resp.status_code == 201:
                        created += 1
                    elif isinstance(msg, dict) and msg.get("idempotent_replay"):
                        replayed += 1
                    else:
                        logger.warning(f"ERPNext PO API returned {resp.status_code}: {body}")
                except Exception as exc:
                    logger.error(f"ERPNext PO creation failed for {item.ingredient_id}: {exc}")

        logger.info(f"ERPNext PO sync done: {created} created, {replayed} idempotent replays.")
        return

    # 2. Legacy optional Node.js backend integration
    if settings.NODE_PO_API_URL:
        with httpx.Client(timeout=settings.ERPNEXT_TIMEOUT) as client:
            for item in reorder_items:
                payload = {
                    "inventoryItemId": item.ingredient_id,
                    "itemName": item.name,
                    "category": item.category,
                    "currentStock": item.current_stock,
                    "reorderLevel": 10,
                    "suggestedQuantity": max(item.suggested_reorder_qty, 1.0),
                    "unit": item.unit,
                    "supplier": "",
                    "predictedDailyUsage": item.predicted_daily_usage,
                    "daysUntilStockout": item.days_until_stockout,
                    "severity": item.severity.value,
                    "createdBy": "ML_SYSTEM",
                    "reason": "low_stock",
                    "notes": f"Auto-generated: {item.days_until_stockout:.1f} days until stockout",
                }
                try:
                    client.post(settings.NODE_PO_API_URL, json=payload)
                except Exception as exc:
                    logger.error(f"Legacy PO creation failed for {item.name}: {exc}")


def run_daily_stock_check() -> List[PredictionResult]:
    global last_batch_alerts
    job_start = datetime.now(timezone.utc)
    logger.info(f"BATCH JOB STARTED at {job_start.isoformat()}")
    reorder_items: List[PredictionResult] = []

    try:
        inventory_df = fetch_active_inventory()
        if inventory_df.empty:
            logger.warning("No active inventory retrieved — batch job skipped.")
            return []

        all_predictions = predictor.predict(inventory_df)
        reorder_items = [p for p in all_predictions if p.reorder_needed]
        last_batch_alerts = reorder_items

        if not reorder_items:
            logger.info("All stock levels are healthy. No alerts needed.")
            return []

        if settings.SMTP_USER and settings.ALERT_RECIPIENTS:
            alert_service.send_email_alert(reorder_items)

        alert_service.build_websocket_payload(reorder_items)
        _dispatch_purchase_orders(reorder_items)
    except Exception as exc:
        logger.critical(f"BATCH JOB FAILED: {exc}", exc_info=True)
    finally:
        elapsed = (datetime.now(timezone.utc) - job_start).total_seconds()
        logger.info(f"BATCH JOB COMPLETED in {elapsed:.2f}s")

    return reorder_items


def start_scheduler() -> None:
    if not settings.ENABLE_SCHEDULER:
        logger.info("APScheduler disabled by configuration.")
        return

    trigger = CronTrigger(hour=settings.SCHEDULER_HOUR, minute=settings.SCHEDULER_MINUTE)
    scheduler.add_job(
        run_daily_stock_check,
        trigger=trigger,
        id="daily_stock_check",
        name="Daily Low-Stock Prediction & Alert",
        replace_existing=True,
        misfire_grace_time=3600,
    )
    scheduler.start()
    logger.info(
        f"Scheduler started. Daily job runs at "
        f"{settings.SCHEDULER_HOUR:02d}:{settings.SCHEDULER_MINUTE:02d} UTC."
    )


def shutdown_scheduler() -> None:
    if scheduler.running:
        scheduler.shutdown(wait=False)
        logger.info("Scheduler shut down gracefully.")
