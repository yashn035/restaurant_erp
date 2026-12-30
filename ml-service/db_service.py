"""
db_service.py — Inventory Data Source Layer
=============================================
Fetches active inventory for scheduled batch predictions from either:
  1. ERPNext v15 REST API (preferred when ERPNEXT_URL + token keys are set)
  2. Legacy MongoDB (when DATABASE_URL is explicitly configured)

Never contains hardcoded credentials.
"""

import logging
from datetime import datetime
from typing import List

import httpx
import pandas as pd

from config import settings

logger = logging.getLogger(__name__)


def _is_weekend() -> int:
    return 1 if datetime.now().weekday() >= 5 else 0


def _get_seasonality_index() -> float:
    month = datetime.now().month
    seasonal_map = {
        1: 0.8, 2: 0.8, 3: 0.9, 4: 1.2, 5: 1.3, 6: 1.3,
        7: 1.0, 8: 1.0, 9: 1.1, 10: 1.4, 11: 1.5, 12: 1.5,
    }
    return seasonal_map.get(month, 1.0)


def _fetch_from_erpnext(weekend: int, seasonality: float) -> List[dict]:
    """Fetch active stock Items and Bin totals from ERPNext v15 using Token Auth."""
    url = settings.ERPNEXT_URL.rstrip("/")
    headers = {
        "Authorization": f"token {settings.ERPNEXT_API_KEY}:{settings.ERPNEXT_API_SECRET}",
        "Accept": "application/json",
    }
    records: List[dict] = []
    with httpx.Client(timeout=settings.ERPNEXT_TIMEOUT) as client:
        items_resp = client.get(
            f"{url}/api/resource/Item",
            headers=headers,
            params={
                "fields": '["name","item_name","item_group","stock_uom","custom_lead_time_days","custom_seasonality_index"]',
                "filters": '[["disabled","=",0],["is_stock_item","=",1]]',
                "limit_page_length": 500,
            },
        )
        items_resp.raise_for_status()
        items = items_resp.json().get("data", [])

        bins_resp = client.get(
            f"{url}/api/resource/Bin",
            headers=headers,
            params={
                "fields": '["item_code","actual_qty"]',
                "limit_page_length": 2000,
            },
        )
        bins_resp.raise_for_status()
        stock_by_item = {}
        for b in bins_resp.json().get("data", []):
            code = b.get("item_code")
            stock_by_item[code] = stock_by_item.get(code, 0.0) + max(0.0, float(b.get("actual_qty") or 0.0))

    for item in items:
        code = item.get("name")
        records.append(
            {
                "ingredient_id": code,
                "name": item.get("item_name") or code,
                "category": item.get("item_group") or "Other",
                "current_stock": float(stock_by_item.get(code, 0.0)),
                "unit": item.get("stock_uom") or "unit",
                "lead_time_days": max(1, int(item.get("custom_lead_time_days") or 2)),
                "supplier": settings.ERPNEXT_DEFAULT_SUPPLIER or "",
                "is_weekend": weekend,
                "seasonality_index": float(item.get("custom_seasonality_index") or seasonality),
                "weather_impact_score": 0.0,
            }
        )
    return records


def _fetch_from_mongodb(weekend: int, seasonality: float) -> List[dict]:
    """Fetch legacy inventory documents from MongoDB when DATABASE_URL is configured."""
    from pymongo import MongoClient

    client = MongoClient(settings.DATABASE_URL, serverSelectionTimeoutMS=5000)
    try:
        db = client[settings.MONGO_DB_NAME]
        docs = list(db.inventories.find())
    finally:
        client.close()

    return [
        {
            "ingredient_id": str(d["_id"]),
            "name": d.get("name", "Unknown"),
            "category": d.get("category", "Other"),
            "current_stock": max(0.0, float(d.get("quantity", 0))),
            "unit": d.get("unit", "unit"),
            "lead_time_days": max(1, int(d.get("leadTime", 3))),
            "supplier": d.get("supplier", ""),
            "is_weekend": weekend,
            "seasonality_index": seasonality,
            "weather_impact_score": 0.0,
        }
        for d in docs
    ]


def fetch_active_inventory() -> pd.DataFrame:
    """
    Fetch active inventory items from ERPNext (preferred) or MongoDB (legacy).
    Returns an empty DataFrame if no data source is configured or reachable.
    """
    weekend = _is_weekend()
    seasonality = _get_seasonality_index()
    records: List[dict] = []

    if settings.ERPNEXT_URL and settings.ERPNEXT_API_KEY and settings.ERPNEXT_API_SECRET:
        try:
            records = _fetch_from_erpnext(weekend, seasonality)
            logger.info(f"Fetched {len(records)} active inventory item(s) from ERPNext.")
            return pd.DataFrame(records)
        except Exception as exc:
            logger.error(f"ERPNext inventory fetch failed: {exc}")

    if settings.DATABASE_URL:
        try:
            records = _fetch_from_mongodb(weekend, seasonality)
            logger.info(f"Fetched {len(records)} active inventory item(s) from MongoDB.")
            return pd.DataFrame(records)
        except Exception as exc:
            logger.error(f"MongoDB inventory fetch failed: {exc}")
    else:
        logger.warning(
            "No inventory data source configured (set ERPNEXT_URL+API keys or DATABASE_URL). "
            "Use POST /predict/items to score explicit payloads."
        )

    return pd.DataFrame(records)
