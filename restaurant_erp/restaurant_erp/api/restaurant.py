# Copyright (c) 2026, Epicurean Restaurant ERP Team and contributors
# For license information, please see license.txt

"""Custom authenticated REST endpoints for tables, recipe stock checks, and ML forecasts."""

import json
from types import SimpleNamespace
from typing import Optional

import frappe
from frappe import _
from frappe.utils import flt

from restaurant_erp.api.auth import json_response, require_authenticated_user
from restaurant_erp.services.ml_client import check_ml_health, fetch_demand_predictions
from restaurant_erp.services.recipe_service import check_recipe_stock_availability
from restaurant_erp.services.table_service import DEFAULT_SLOT_MINUTES, get_table_conflict


@frappe.whitelist(allow_guest=False, methods=["GET"])
def list_tables(status: Optional[str] = None, section: Optional[str] = None):
    """List active restaurant tables with optional status and section filters."""
    auth_error = require_authenticated_user(["Sales User", "Sales Manager", "Stock User"])
    if auth_error:
        return auth_error

    filters = {"is_active": 1}
    if status:
        filters["status"] = status
    if section:
        filters["section"] = section

    tables = frappe.get_all(
        "Restaurant Table",
        filters=filters,
        fields=[
            "name",
            "table_number",
            "table_name",
            "section",
            "floor",
            "seating_capacity",
            "status",
            "current_sales_order",
            "current_reservation",
            "default_warehouse",
        ],
        order_by="table_number asc",
    )
    return json_response(
        success=True,
        status_code=200,
        message=_("Tables retrieved successfully."),
        data={"tables": tables, "count": len(tables)},
    )


@frappe.whitelist(allow_guest=False, methods=["GET", "POST"])
def check_table_availability(
    table_number: str = "",
    reservation_datetime: Optional[str] = None,
    duration_minutes: int = DEFAULT_SLOT_MINUTES,
    exclude_reservation: Optional[str] = None,
    exclude_sales_order: Optional[str] = None,
):
    """Check whether a Restaurant Table is available for the requested time slot."""
    auth_error = require_authenticated_user(["Sales User", "Sales Manager"])
    if auth_error:
        return auth_error

    if not table_number or not str(table_number).strip():
        return json_response(
            success=False,
            status_code=400,
            message=_("'table_number' is required."),
            error_code="INVALID_INPUT",
        )

    try:
        conflict = get_table_conflict(
            table_number=str(table_number).strip(),
            reservation_datetime=reservation_datetime or None,
            duration_minutes=int(duration_minutes or DEFAULT_SLOT_MINUTES),
            exclude_reservation=exclude_reservation or None,
            exclude_sales_order=exclude_sales_order or None,
        )
        if conflict:
            return json_response(
                success=True,
                status_code=200,
                message=conflict["reason"],
                data={"table_number": table_number, "available": False, **conflict},
            )
        return json_response(
            success=True,
            status_code=200,
            message=_("Table {0} is available.").format(table_number),
            data={"table_number": table_number, "available": True},
        )
    except Exception as exc:
        frappe.log_error(title="Table Availability API Error", message=str(exc))
        return json_response(
            success=False,
            status_code=500,
            message=_("Failed to check table availability."),
            error_code="INTERNAL_ERROR",
        )


@frappe.whitelist(allow_guest=False, methods=["POST"])
def check_recipe_stock(
    items=None,
    default_warehouse: Optional[str] = None,
    table_number: Optional[str] = None,
    company: Optional[str] = None,
):
    """Preview aggregated recipe ingredient requirements and shortages for an order."""
    auth_error = require_authenticated_user(["Sales User", "Sales Manager", "Stock User"])
    if auth_error:
        return auth_error

    try:
        parsed_items = json.loads(items) if isinstance(items, str) else (items or [])
    except ValueError:
        return json_response(
            success=False,
            status_code=400,
            message=_("'items' must be a valid JSON list."),
            error_code="INVALID_JSON",
        )

    if not isinstance(parsed_items, list) or not parsed_items:
        return json_response(
            success=False,
            status_code=400,
            message=_("At least one item is required."),
            error_code="INVALID_INPUT",
        )

    try:
        mock_lines = [
            SimpleNamespace(
                item_code=row.get("item_code"),
                qty=flt(row.get("qty", 0)),
                warehouse=row.get("warehouse") or default_warehouse,
            )
            for row in parsed_items
            if isinstance(row, dict)
        ]
        pseudo_doc = SimpleNamespace(
            doctype="Sales Order",
            name="(Preview)",
            items=mock_lines,
            set_warehouse=default_warehouse,
            custom_restaurant_table=table_number,
            company=company,
        )
        result = check_recipe_stock_availability(pseudo_doc)
        return json_response(
            success=True,
            status_code=200,
            message=_("Recipe stock evaluated successfully."),
            data=result,
        )
    except frappe.ValidationError as exc:
        return json_response(
            success=False,
            status_code=422,
            message=str(exc),
            error_code="VALIDATION_ERROR",
        )
    except Exception as exc:
        frappe.log_error(title="Recipe Stock Check API Error", message=str(exc))
        return json_response(
            success=False,
            status_code=500,
            message=_("Failed to evaluate recipe stock."),
            error_code="INTERNAL_ERROR",
        )


@frappe.whitelist(allow_guest=False, methods=["GET"])
def get_ml_service_health():
    """Proxy health check for the connected FastAPI + XGBoost ML microservice."""
    auth_error = require_authenticated_user(["Purchase User", "Purchase Manager", "Stock User"])
    if auth_error:
        return auth_error

    health = check_ml_health()
    if health.get("ok"):
        return json_response(
            success=True,
            status_code=200,
            message=_("ML service is healthy."),
            data=health,
        )
    return json_response(
        success=False,
        status_code=503,
        message=health.get("error", _("ML service is unavailable.")),
        data=health,
        error_code="ML_SERVICE_UNAVAILABLE",
    )


@frappe.whitelist(allow_guest=False, methods=["POST"])
def get_ml_demand_forecast(item_codes=None):
    """Fetch XGBoost demand forecasts from FastAPI for selected or all stock items."""
    auth_error = require_authenticated_user(["Purchase User", "Purchase Manager", "Stock User"])
    if auth_error:
        return auth_error

    parsed_codes = None
    if item_codes:
        try:
            parsed_codes = json.loads(item_codes) if isinstance(item_codes, str) else list(item_codes)
        except (ValueError, TypeError):
            return json_response(
                success=False,
                status_code=400,
                message=_("'item_codes' must be a valid JSON list of Item codes."),
                error_code="INVALID_INPUT",
            )

    from restaurant_erp.services.ml_client import collect_inventory_payload

    records = collect_inventory_payload(parsed_codes or None)
    forecast = fetch_demand_predictions(records)
    if not forecast.get("ok"):
        return json_response(
            success=False,
            status_code=502,
            message=forecast.get("error", _("Failed to obtain ML forecast.")),
            error_code="ML_FORECAST_FAILED",
        )
    return json_response(
        success=True,
        status_code=200,
        message=_("Demand forecast retrieved successfully."),
        data={"predictions": forecast.get("predictions", [])},
    )
