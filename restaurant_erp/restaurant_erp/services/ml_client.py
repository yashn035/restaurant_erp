# Copyright (c) 2026, Epicurean Restaurant ERP Team and contributors
# For license information, please see license.txt

"""HTTP client integrating ERPNext v15 with the FastAPI + XGBoost ML microservice."""

import os
from datetime import datetime
from typing import List, Optional

import frappe
import requests
from frappe.utils import flt

DEFAULT_ML_TIMEOUT = 10


def _get_ml_config() -> tuple:
    """Read ML service URL, timeout, and optional API key from site_config or env."""
    conf = getattr(frappe, "conf", None) or {}
    base_url = (
        conf.get("restaurant_ml_service_url")
        or os.getenv("RESTAURANT_ML_SERVICE_URL")
        or "http://localhost:8500"
    ).rstrip("/")
    timeout = int(
        conf.get("restaurant_ml_timeout")
        or os.getenv("RESTAURANT_ML_TIMEOUT")
        or DEFAULT_ML_TIMEOUT
    )
    api_key = conf.get("restaurant_ml_api_key") or os.getenv("RESTAURANT_ML_API_KEY") or ""
    return base_url, timeout, api_key


def _build_headers(api_key: str) -> dict:
    headers = {"Content-Type": "application/json", "Accept": "application/json"}
    if api_key:
        headers["X-API-Key"] = api_key
    return headers


def check_ml_health() -> dict:
    """Ping the FastAPI ML service /health endpoint with timeout handling."""
    base_url, timeout, api_key = _get_ml_config()
    try:
        resp = requests.get(
            f"{base_url}/health",
            headers=_build_headers(api_key),
            timeout=timeout,
        )
        resp.raise_for_status()
        return {"ok": True, "url": base_url, "response": resp.json()}
    except requests.Timeout:
        return {
            "ok": False,
            "url": base_url,
            "error": f"ML service timed out after {timeout}s",
        }
    except requests.RequestException as exc:
        return {"ok": False, "url": base_url, "error": str(exc)}


def collect_inventory_payload(item_codes: Optional[List[str]] = None) -> List[dict]:
    """
    Build validated IngredientRecord payloads from ERPNext Item & Bin tables
    for sending to FastAPI ``POST /predict/items``.
    """
    filters = {"disabled": 0, "is_stock_item": 1}
    if item_codes:
        filters["name"] = ["in", list(item_codes)]

    items = frappe.get_all(
        "Item",
        filters=filters,
        fields=[
            "name",
            "item_name",
            "item_group",
            "stock_uom",
            "custom_lead_time_days",
            "custom_seasonality_index",
        ],
    )
    now = datetime.now()
    is_weekend = 1 if now.weekday() >= 5 else 0

    payload = []
    for item in items:
        bins = frappe.get_all(
            "Bin",
            filters={"item_code": item.name},
            fields=["actual_qty"],
        )
        total_stock = max(0.0, sum(flt(b.actual_qty) for b in bins))
        lead_time = max(1, int(item.custom_lead_time_days or 2))
        seasonality = min(2.0, max(0.0, flt(item.custom_seasonality_index or 1.0)))

        payload.append(
            {
                "ingredient_id": item.name,
                "name": item.item_name or item.name,
                "category": _map_category(item.item_group),
                "current_stock": round(total_stock, 3),
                "unit": item.stock_uom or "unit",
                "lead_time_days": lead_time,
                "is_weekend": is_weekend,
                "seasonality_index": round(seasonality, 2),
                "weather_impact_score": 0.0,
            }
        )
    return payload


def _map_category(item_group: Optional[str]) -> str:
    if not item_group:
        return "Other"
    lowered = item_group.lower()
    if any(k in lowered for k in ("produce", "veg", "fruit")):
        return "Produce"
    if any(k in lowered for k in ("meat", "chicken", "poultry", "seafood", "fish")):
        return "Meat"
    if any(k in lowered for k in ("dairy", "milk", "cheese", "paneer")):
        return "Dairy"
    if any(k in lowered for k in ("dry", "grain", "spice", "flour", "rice")):
        return "Dry Goods"
    if any(k in lowered for k in ("bev", "drink", "coffee", "tea", "juice")):
        return "Beverage"
    return "Other"


def fetch_demand_predictions(items_payload: Optional[List[dict]] = None) -> dict:
    """
    Call FastAPI ``POST /predict/items`` with explicit ERPNext inventory records.
    Returns ``{"ok": True, "predictions": [...]}`` or ``{"ok": False, "error": ...}``.
    """
    base_url, timeout, api_key = _get_ml_config()
    records = items_payload if items_payload is not None else collect_inventory_payload()
    if not records:
        return {"ok": True, "predictions": [], "message": "No stock items to predict."}

    try:
        resp = requests.post(
            f"{base_url}/predict/items",
            json={"items": records},
            headers=_build_headers(api_key),
            timeout=timeout,
        )
        if resp.status_code >= 400:
            return {
                "ok": False,
                "status_code": resp.status_code,
                "error": f"ML service returned HTTP {resp.status_code}: {resp.text[:300]}",
            }
        data = resp.json()
        predictions = data.get("predictions", data) if isinstance(data, dict) else data
        return {"ok": True, "predictions": predictions}
    except requests.Timeout:
        frappe.logger("restaurant_erp").error(
            f"ML demand forecast timed out after {timeout}s ({base_url})."
        )
        return {
            "ok": False,
            "error": f"ML service timed out after {timeout}s",
        }
    except requests.RequestException as exc:
        frappe.logger("restaurant_erp").error(f"ML demand forecast request failed: {exc}")
        return {"ok": False, "error": str(exc)}
    except ValueError as exc:
        return {"ok": False, "error": f"Invalid JSON from ML service: {exc}"}


def sync_ml_demand_alerts(default_supplier: Optional[str] = None, company: Optional[str] = None) -> dict:
    """
    Scheduled job: fetch XGBoost demand predictions and raise idempotent draft
    Purchase Orders for ingredients flagged with ``reorder_needed=True``.
    """
    from restaurant_erp.api.purchase_order import create_purchase_order_internal

    result = fetch_demand_predictions()
    if not result.get("ok"):
        return result

    supplier = default_supplier or (getattr(frappe, "conf", None) or {}).get("restaurant_default_supplier")
    resolved_company = company or (getattr(frappe, "conf", None) or {}).get("default_company")
    today_key = datetime.utcnow().strftime("%Y-%m-%d")

    created, replayed, skipped, errors = 0, 0, 0, []
    for pred in result.get("predictions", []):
        if not pred.get("reorder_needed"):
            continue
        if not supplier or not resolved_company:
            skipped += 1
            continue

        item_code = pred["ingredient_id"]
        usage = flt(pred.get("predicted_daily_usage", 0))
        stock = flt(pred.get("current_stock", 0))
        qty = max(round(usage * 7 - stock, 2), round(usage * 3, 2), 1.0)
        idem_key = f"ml-reorder-{today_key}-{item_code}"

        try:
            res = create_purchase_order_internal(
                payload={
                    "supplier": supplier,
                    "company": resolved_company,
                    "items": [{"item_code": item_code, "qty": qty, "rate": 0.0}],
                    "ml_generated": 1,
                    "reorder_reason": "low_stock",
                    "ml_severity": pred.get("severity", "medium"),
                    "predicted_daily_usage": usage,
                    "days_until_stockout": flt(pred.get("days_until_stockout", 0)),
                    "ml_notes": f"Auto-generated from XGBoost forecast ({pred.get('days_until_stockout')} days left).",
                },
                idempotency_key=idem_key,
            )
            if res.get("idempotent_replay"):
                replayed += 1
            else:
                created += 1
        except Exception as exc:
            errors.append({"item_code": item_code, "error": str(exc)})

    return {
        "ok": True,
        "created": created,
        "replayed": replayed,
        "skipped": skipped,
        "errors": errors,
    }
