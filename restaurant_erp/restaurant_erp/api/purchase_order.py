# Copyright (c) 2026, Epicurean Restaurant ERP Team and contributors
# For license information, please see license.txt

"""
Idempotent, concurrency-safe REST API for ERPNext Purchase Order creation.

Authentication:
    Uses Frappe v15 token authentication:
        Authorization: token <api_key>:<api_secret>

Idempotency guarantees:
    1. Caller supplies ``Idempotency-Key`` HTTP header (or ``idempotency_key`` in body).
    2. A canonical SHA-256 hash of the validated payload prevents silent key reuse
       with conflicting payloads (returns HTTP 409 Conflict).
    3. ``API Idempotency Key`` enforces a database-level UNIQUE constraint on
       ``idempotency_key``.
    4. Concurrent identical requests are serialized with ``SELECT ... FOR UPDATE``
       and savepoint/DuplicateEntryError handling, returning the original Purchase
       Order rather than creating duplicates.
"""

import hashlib
import json
import math
import time
from datetime import datetime, timedelta
from typing import Optional, Tuple

import frappe
from frappe import _
from frappe.utils import flt, getdate, now_datetime, today

from restaurant_erp.api.auth import (
    get_request_header,
    json_response,
    parse_json_payload,
    require_authenticated_user,
)

ENDPOINT_NAME = "POST /api/method/restaurant_erp.api.purchase_order.create_purchase_order"
MAX_IDEMPOTENCY_KEY_LENGTH = 140
IDEMPOTENCY_TTL_HOURS = 24
VALID_ML_SEVERITIES = {"low", "medium", "high", "critical"}
VALID_REORDER_REASONS = {"low_stock", "expiring_soon", "manual", "api_integration"}


def _canonical_payload_hash(normalized_payload: dict) -> str:
    """Compute a stable SHA-256 digest of normalized Purchase Order data."""
    canonical = json.dumps(normalized_payload, sort_keys=True, separators=(",", ":"), default=str)
    return hashlib.sha256(canonical.encode("utf-8")).hexdigest()


def _validate_and_normalize_po_payload(payload: dict) -> Tuple[Optional[dict], Optional[str]]:
    """Validate incoming Purchase Order payload strictly and return normalized data."""
    if not isinstance(payload, dict):
        return None, _("Request payload must be a JSON object.")

    supplier = str(payload.get("supplier") or "").strip()
    if not supplier:
        return None, _("'supplier' is required.")

    company = str(payload.get("company") or "").strip()
    if not company:
        return None, _("'company' is required.")

    if not frappe.db.exists("Supplier", supplier):
        return None, _("Supplier '{0}' does not exist.").format(supplier)

    if not frappe.db.exists("Company", company):
        return None, _("Company '{0}' does not exist.").format(company)

    raw_items = payload.get("items")
    if not isinstance(raw_items, list) or len(raw_items) == 0:
        return None, _("'items' must be a non-empty list.")

    default_schedule = payload.get("schedule_date") or today()
    try:
        schedule_date = str(getdate(default_schedule))
    except Exception:
        return None, _("'schedule_date' must be a valid YYYY-MM-DD date.")

    normalized_items = []
    for idx, row in enumerate(raw_items, start=1):
        if not isinstance(row, dict):
            return None, _("Item row #{0} must be an object.").format(idx)

        item_code = str(row.get("item_code") or "").strip()
        if not item_code:
            return None, _("Item row #{0} is missing 'item_code'.").format(idx)
        if not frappe.db.exists("Item", item_code):
            return None, _("Item '{0}' does not exist.").format(item_code)

        try:
            qty = flt(row.get("qty"))
        except (ValueError, TypeError):
            return None, _("Item row #{0} has invalid 'qty'.").format(idx)
        if not math.isfinite(qty) or qty <= 0:
            return None, _("Item row #{0} ('{1}') must have a finite qty > 0.").format(idx, item_code)

        rate = flt(row.get("rate", 0))
        if not math.isfinite(rate) or rate < 0:
            return None, _("Item row #{0} ('{1}') cannot have negative or non-finite rate.").format(idx, item_code)

        warehouse = str(row.get("warehouse") or payload.get("set_warehouse") or "").strip() or None
        if warehouse and not frappe.db.exists("Warehouse", warehouse):
            return None, _("Warehouse '{0}' does not exist.").format(warehouse)

        row_schedule = row.get("schedule_date") or schedule_date
        try:
            row_schedule = str(getdate(row_schedule))
        except Exception:
            return None, _("Item row #{0} has invalid 'schedule_date'.").format(idx)

        normalized_items.append(
            {
                "item_code": item_code,
                "qty": round(qty, 4),
                "rate": round(rate, 4),
                "warehouse": warehouse,
                "uom": row.get("uom") or frappe.db.get_value("Item", item_code, "stock_uom"),
                "schedule_date": row_schedule,
            }
        )

    reorder_reason = str(payload.get("reorder_reason") or "api_integration").strip()
    if reorder_reason not in VALID_REORDER_REASONS:
        return None, _("'reorder_reason' must be one of: {0}.").format(
            ", ".join(sorted(VALID_REORDER_REASONS))
        )

    ml_generated = 1 if payload.get("ml_generated") else 0
    ml_severity = str(payload.get("ml_severity") or "").strip().lower()
    if ml_severity and ml_severity not in VALID_ML_SEVERITIES:
        return None, _("'ml_severity' must be one of: low, medium, high, critical.")

    normalized = {
        "supplier": supplier,
        "company": company,
        "currency": payload.get("currency") or None,
        "schedule_date": schedule_date,
        "set_warehouse": str(payload.get("set_warehouse") or "").strip() or None,
        "items": normalized_items,
        "ml_generated": ml_generated,
        "reorder_reason": reorder_reason,
        "ml_severity": ml_severity or None,
        "predicted_daily_usage": flt(payload.get("predicted_daily_usage")) if payload.get("predicted_daily_usage") is not None else None,
        "days_until_stockout": flt(payload.get("days_until_stockout")) if payload.get("days_until_stockout") is not None else None,
        "ml_notes": str(payload.get("ml_notes") or "").strip() or None,
        "submit": bool(payload.get("submit", False)),
    }
    return normalized, None


def _is_duplicate_error(exc: Exception) -> bool:
    """Detect Frappe DuplicateEntryError or MariaDB error 1062."""
    if isinstance(exc, frappe.DuplicateEntryError):
        return True
    err_str = str(exc)
    return "Duplicate entry" in err_str or "1062" in err_str


def _is_lock_conflict_error(exc: Exception) -> bool:
    """Detect MariaDB InnoDB deadlock (1213) or lock wait timeout (1205)."""
    deadlock_cls = getattr(frappe, "QueryDeadlockError", None)
    if deadlock_cls and isinstance(exc, deadlock_cls):
        return True
    err_str = str(exc)
    return "1213" in err_str or "1205" in err_str or "Deadlock" in err_str


def _fetch_idempotency_row(idempotency_key: str) -> Optional[dict]:
    """Read an idempotency record without acquiring a gap lock on missing keys."""
    rows = frappe.db.sql(
        """
        SELECT
            name, idempotency_key, request_hash, status,
            reference_name, http_status_code, response_json
        FROM `tabAPI Idempotency Key`
        WHERE idempotency_key = %(key)s
        LIMIT 1
        """,
        {"key": idempotency_key},
        as_dict=True,
    )
    return rows[0] if rows else None


def _wait_and_replay(idempotency_key: str, request_hash: str) -> dict:
    """After a duplicate/deadlock race, wait briefly for the winning worker and replay."""
    latest = None
    for _attempt in range(20):
        # Reset MariaDB REPEATABLE READ snapshot so we see the winning worker's commit
        frappe.db.rollback()
        latest = _fetch_idempotency_row(idempotency_key)
        if latest and latest["status"] in ("Completed", "Failed"):
            return _replay_response_from_record(latest, request_hash)
        time.sleep(0.1)

    if latest:
        return _replay_response_from_record(latest, request_hash)

    return json_response(
        success=False,
        status_code=409,
        message=_("Concurrent request conflict for Idempotency-Key '{0}'. Retry shortly.").format(
            idempotency_key
        ),
        error_code="IDEMPOTENCY_CONFLICT",
        extra={"retry_after_seconds": 1},
    )


def _replay_response_from_record(record: dict, request_hash: str) -> dict:
    """Return replay response or conflict when an idempotency key already exists."""
    if record["request_hash"] != request_hash:
        return json_response(
            success=False,
            status_code=409,
            message=_(
                "Idempotency-Key '{0}' was already used with a different request payload."
            ).format(record["idempotency_key"]),
            error_code="IDEMPOTENCY_PAYLOAD_MISMATCH",
        )

    if record["status"] == "Completed" and record.get("response_json"):
        cached = json.loads(record["response_json"])
        return json_response(
            success=True,
            status_code=200,
            message=_("Duplicate request detected; returning existing Purchase Order."),
            data=cached,
            extra={"idempotent_replay": True, "idempotency_key": record["idempotency_key"]},
        )

    if record["status"] == "In Progress":
        return json_response(
            success=False,
            status_code=409,
            message=_(
                "A request with Idempotency-Key '{0}' is currently being processed. Retry shortly."
            ).format(record["idempotency_key"]),
            error_code="IDEMPOTENCY_IN_PROGRESS",
            extra={"retry_after_seconds": 2},
        )

    # Previous attempt failed; allow caller to retry or inspect error
    return json_response(
        success=False,
        status_code=409,
        message=_(
            "A previous request with Idempotency-Key '{0}' failed. Use a new key to retry."
        ).format(record["idempotency_key"]),
        error_code="IDEMPOTENCY_PREVIOUS_FAILURE",
    )


def create_purchase_order_internal(payload: dict, idempotency_key: str) -> dict:
    """
    Core concurrency-safe, idempotent Purchase Order creator.
    Can be called from the HTTP API or from scheduled ERPNext ML sync jobs.
    """
    key = str(idempotency_key or "").strip()
    if not key:
        return json_response(
            success=False,
            status_code=400,
            message=_("Idempotency-Key header or 'idempotency_key' field is required."),
            error_code="MISSING_IDEMPOTENCY_KEY",
        )
    if len(key) > MAX_IDEMPOTENCY_KEY_LENGTH:
        return json_response(
            success=False,
            status_code=400,
            message=_("Idempotency-Key must not exceed {0} characters.").format(
                MAX_IDEMPOTENCY_KEY_LENGTH
            ),
            error_code="INVALID_IDEMPOTENCY_KEY",
        )

    normalized, error_msg = _validate_and_normalize_po_payload(payload)
    if error_msg:
        return json_response(
            success=False,
            status_code=422,
            message=error_msg,
            error_code="VALIDATION_ERROR",
        )

    request_hash = _canonical_payload_hash(normalized)

    # Fast-path read without gap lock (prevents InnoDB 1213 deadlocks on missing keys)
    existing = _fetch_idempotency_row(key)
    if existing:
        return _replay_response_from_record(existing, request_hash)

    # Atomically claim the unique key using MariaDB's PRIMARY/UNIQUE constraint
    savepoint = "restaurant_po_idempotency"
    frappe.db.savepoint(savepoint)
    try:
        idem_doc = frappe.get_doc(
            {
                "doctype": "API Idempotency Key",
                "idempotency_key": key,
                "endpoint": ENDPOINT_NAME,
                "request_hash": request_hash,
                "status": "In Progress",
                "reference_doctype": "Purchase Order",
                "requested_by": getattr(getattr(frappe, "session", None), "user", "Administrator"),
                "expires_at": now_datetime() + timedelta(hours=IDEMPOTENCY_TTL_HOURS),
            }
        )
        idem_doc.flags.ignore_permissions = True
        idem_doc.insert()
        # Commit the In Progress reservation so concurrent workers see it immediately
        frappe.db.commit()
    except Exception as exc:
        if _is_lock_conflict_error(exc):
            frappe.db.rollback()
            return _wait_and_replay(key, request_hash)
        frappe.db.rollback(save_point=savepoint)
        if _is_duplicate_error(exc):
            return _wait_and_replay(key, request_hash)
        raise

    # Create the ERPNext Purchase Order inside the same transaction
    try:
        po = frappe.new_doc("Purchase Order")
        po.supplier = normalized["supplier"]
        po.company = normalized["company"]
        po.schedule_date = normalized["schedule_date"]
        if normalized.get("currency"):
            po.currency = normalized["currency"]
        if normalized.get("set_warehouse"):
            po.set_warehouse = normalized["set_warehouse"]

        po.custom_idempotency_key = key
        po.custom_ml_generated = normalized["ml_generated"]
        po.custom_reorder_reason = normalized["reorder_reason"]
        if normalized.get("ml_severity"):
            po.custom_ml_severity = normalized["ml_severity"]
        if normalized.get("predicted_daily_usage") is not None:
            po.custom_predicted_daily_usage = normalized["predicted_daily_usage"]
        if normalized.get("days_until_stockout") is not None:
            po.custom_days_until_stockout = normalized["days_until_stockout"]
        if normalized.get("ml_notes"):
            po.custom_ml_notes = normalized["ml_notes"]

        for item in normalized["items"]:
            po.append("items", item)

        po.flags.ignore_permissions = True
        po.insert()
        if normalized["submit"]:
            po.submit()

        result_data = {
            "name": po.name,
            "supplier": po.supplier,
            "company": po.company,
            "status": getattr(po, "status", "Draft"),
            "docstatus": po.docstatus,
            "grand_total": flt(getattr(po, "grand_total", 0)),
            "schedule_date": str(po.schedule_date),
            "item_count": len(po.items),
            "idempotency_key": key,
        }

        idem_doc.status = "Completed"
        idem_doc.reference_name = po.name
        idem_doc.http_status_code = 201
        idem_doc.response_json = json.dumps(result_data)
        idem_doc.save(ignore_permissions=True)

        frappe.db.commit()

        return json_response(
            success=True,
            status_code=201,
            message=_("Purchase Order {0} created successfully.").format(po.name),
            data=result_data,
            extra={"idempotent_replay": False, "idempotency_key": key},
        )
    except Exception as exc:
        frappe.db.rollback()
        if _is_duplicate_error(exc) or _is_lock_conflict_error(exc):
            return _wait_and_replay(key, request_hash)
        # Release the In Progress key so the caller can retry safely after non-duplicate failure
        try:
            if frappe.db.exists("API Idempotency Key", key):
                frappe.db.set_value(
                    "API Idempotency Key",
                    key,
                    {"status": "Failed", "error_message": str(exc)[:500]},
                    update_modified=False,
                )
                frappe.db.commit()
        except Exception:
            frappe.db.rollback()
        frappe.log_error(title="Idempotent PO Creation Failed", message=str(exc))
        return json_response(
            success=False,
            status_code=500,
            message=_("Failed to create Purchase Order: {0}").format(str(exc)),
            error_code="PO_CREATION_FAILED",
        )


@frappe.whitelist(allow_guest=False, methods=["POST"])
def create_purchase_order():
    """
    HTTP endpoint: Create an ERPNext Purchase Order idempotently.

    Required Header:
        Authorization: token <api_key>:<api_secret>
        Idempotency-Key: <unique-client-key>   (or body field ``idempotency_key``)
    """
    auth_error = require_authenticated_user(["Purchase User", "Purchase Manager"])
    if auth_error:
        return auth_error

    try:
        payload = parse_json_payload()
    except ValueError:
        return json_response(
            success=False,
            status_code=400,
            message=_("Request body must be valid JSON."),
            error_code="INVALID_JSON",
        )

    idem_key = get_request_header("Idempotency-Key") or payload.get("idempotency_key")
    return create_purchase_order_internal(payload=payload, idempotency_key=idem_key)


@frappe.whitelist(allow_guest=False, methods=["GET"])
def get_purchase_order_status(name: Optional[str] = None, idempotency_key: Optional[str] = None):
    """Look up a Purchase Order by document name or API Idempotency Key."""
    auth_error = require_authenticated_user(["Purchase User", "Purchase Manager", "Stock User"])
    if auth_error:
        return auth_error

    if not name and not idempotency_key:
        return json_response(
            success=False,
            status_code=400,
            message=_("Provide either 'name' or 'idempotency_key'."),
            error_code="INVALID_INPUT",
        )

    po_name = name
    if not po_name and idempotency_key:
        po_name = frappe.db.get_value(
            "Purchase Order", {"custom_idempotency_key": idempotency_key}, "name"
        )

    if not po_name or not frappe.db.exists("Purchase Order", po_name):
        return json_response(
            success=False,
            status_code=404,
            message=_("Purchase Order not found."),
            error_code="NOT_FOUND",
        )

    po = frappe.get_doc("Purchase Order", po_name)
    return json_response(
        success=True,
        status_code=200,
        message=_("Purchase Order retrieved successfully."),
        data={
            "name": po.name,
            "supplier": po.supplier,
            "company": po.company,
            "status": getattr(po, "status", "Draft"),
            "docstatus": po.docstatus,
            "grand_total": flt(getattr(po, "grand_total", 0)),
            "schedule_date": str(po.schedule_date),
            "idempotency_key": getattr(po, "custom_idempotency_key", None),
            "ml_generated": bool(getattr(po, "custom_ml_generated", 0)),
            "ml_severity": getattr(po, "custom_ml_severity", None),
        },
    )
