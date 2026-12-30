# Copyright (c) 2026, Epicurean Restaurant ERP Team and contributors
# For license information, please see license.txt

"""Recipe expansion, ingredient stock validation, and Material Issue Stock Entry lifecycle."""

from collections import defaultdict
from typing import Dict, List, Optional, Tuple

import frappe
from frappe import _
from frappe.utils import flt


def _resolve_warehouse(
    recipe_row,
    order_item_warehouse: Optional[str],
    fallback_warehouse: Optional[str],
    company: Optional[str],
) -> Optional[str]:
    """Resolve the source warehouse for an ingredient line using ERPNext precedence."""
    if getattr(recipe_row, "source_warehouse", None):
        return recipe_row.source_warehouse
    if order_item_warehouse:
        return order_item_warehouse
    if fallback_warehouse:
        return fallback_warehouse
    if company:
        stock_default = frappe.db.get_single_value("Stock Settings", "default_warehouse")
        if stock_default:
            return stock_default
    return None


def _sales_order_has_active_material_issue(sales_order_name: Optional[str]) -> bool:
    """Return True if the linked Sales Order already has a submitted Material Issue Stock Entry."""
    if not sales_order_name:
        return False
    so_se = frappe.db.get_value("Sales Order", sales_order_name, "custom_material_issue_entry")
    if so_se and frappe.db.get_value("Stock Entry", so_se, "docstatus") == 1:
        return True
    existing = frappe.db.get_value(
        "Stock Entry",
        {
            "custom_source_sales_order": sales_order_name,
            "custom_auto_generated": 1,
            "docstatus": 1,
        },
        "name",
    )
    return bool(existing)


def calculate_required_ingredients(doc) -> Dict[Tuple[str, str], dict]:
    """
    Calculate aggregated raw ingredient requirements for all menu items on a
    Sales Order or Sales Invoice.

    For Sales Invoices, lines whose originating Sales Order already has a
    submitted Material Issue Stock Entry are excluded to avoid double deduction
    while still deducting newly added invoice lines.
    """
    requirements: Dict[Tuple[str, str], dict] = {}
    fallback_warehouse = getattr(doc, "set_warehouse", None)
    table_name = getattr(doc, "custom_restaurant_table", None)
    if not fallback_warehouse and table_name:
        fallback_warehouse = frappe.db.get_value(
            "Restaurant Table", table_name, "default_warehouse"
        )

    company = getattr(doc, "company", None)
    is_invoice = getattr(doc, "doctype", None) == "Sales Invoice"
    so_deducted_cache: Dict[str, bool] = {}

    for line in getattr(doc, "items", []) or []:
        ordered_qty = flt(getattr(line, "qty", 0))
        if ordered_qty <= 0 or not getattr(line, "item_code", None):
            continue

        if is_invoice:
            so_name = getattr(line, "sales_order", None)
            if so_name:
                if so_name not in so_deducted_cache:
                    so_deducted_cache[so_name] = _sales_order_has_active_material_issue(so_name)
                if so_deducted_cache[so_name]:
                    continue

        item_doc = frappe.get_cached_doc("Item", line.item_code)
        recipe_rows = getattr(item_doc, "custom_recipe_items", None) or []
        if not recipe_rows:
            continue

        for row in recipe_rows:
            ingredient_code = getattr(row, "ingredient_item", None)
            base_qty = flt(getattr(row, "qty_required", 0))
            if not ingredient_code or base_qty <= 0:
                continue

            wastage_pct = flt(getattr(row, "wastage_percent", 0))
            if wastage_pct < 0 or wastage_pct >= 100:
                frappe.throw(
                    _(
                        "Invalid wastage percentage ({0}%) for ingredient {1} in menu item {2}."
                    ).format(wastage_pct, ingredient_code, line.item_code)
                )

            effective_unit_qty = base_qty * (1.0 + wastage_pct / 100.0)
            needed_qty = flt(effective_unit_qty * ordered_qty, 4)

            warehouse = _resolve_warehouse(
                row,
                getattr(line, "warehouse", None),
                fallback_warehouse,
                company,
            )
            if not warehouse:
                frappe.throw(
                    _(
                        "Source warehouse is required to validate ingredient {0} for menu item {1}."
                    ).format(ingredient_code, line.item_code)
                )

            key = (ingredient_code, warehouse)
            if key not in requirements:
                requirements[key] = {
                    "item_code": ingredient_code,
                    "ingredient_name": getattr(row, "ingredient_name", None) or ingredient_code,
                    "warehouse": warehouse,
                    "uom": getattr(row, "uom", None) or frappe.db.get_value("Item", ingredient_code, "stock_uom"),
                    "required_qty": 0.0,
                    "source_dishes": [],
                }

            requirements[key]["required_qty"] = flt(
                requirements[key]["required_qty"] + needed_qty, 4
            )
            if line.item_code not in requirements[key]["source_dishes"]:
                requirements[key]["source_dishes"].append(line.item_code)

    return requirements


def get_available_qty(item_code: str, warehouse: str) -> float:
    """Return current actual stock quantity from ERPNext Bin table."""
    qty = frappe.db.get_value(
        "Bin",
        {"item_code": item_code, "warehouse": warehouse},
        "actual_qty",
    )
    return flt(qty)


def check_recipe_stock_availability(doc) -> dict:
    """
    Non-throwing availability summary for client previews and REST APIs.

    Returns:
        {
            "sufficient": bool,
            "requirements": [...],
            "shortages": [...]
        }
    """
    req_map = calculate_required_ingredients(doc)
    items_summary: List[dict] = []
    shortages: List[dict] = []

    for req in req_map.values():
        available = get_available_qty(req["item_code"], req["warehouse"])
        shortage = flt(max(0.0, req["required_qty"] - available), 4)
        entry = {
            **req,
            "available_qty": flt(available, 4),
            "shortage_qty": shortage,
            "is_available": shortage <= 0,
        }
        items_summary.append(entry)
        if shortage > 0:
            shortages.append(entry)

    return {
        "sufficient": len(shortages) == 0,
        "requirements": items_summary,
        "shortages": shortages,
    }


def validate_recipe_stock(doc) -> List[dict]:
    """
    Validate ingredient stock for all menu items on the document.
    Raises ``frappe.ValidationError`` (via ``frappe.throw``) with a detailed breakdown
    when any ingredient has insufficient stock.
    """
    status = check_recipe_stock_availability(doc)
    if status["shortages"]:
        lines = []
        for s in status["shortages"]:
            dishes = ", ".join(s["source_dishes"])
            lines.append(
                _(
                    "{0} ({1}) in {2}: needed {3} {4}, available {5} {4}, shortage {6} {4} [dishes: {7}]"
                ).format(
                    s["ingredient_name"],
                    s["item_code"],
                    s["warehouse"],
                    s["required_qty"],
                    s["uom"] or "",
                    s["available_qty"],
                    s["shortage_qty"],
                    dishes,
                )
            )
        detail = "<br>".join(lines)
        frappe.throw(
            _("Insufficient ingredient stock to process {0} {1}:<br>{2}").format(
                doc.doctype, doc.name or _("(New)"), detail
            ),
            title=_("Insufficient Recipe Stock"),
        )
    return status["requirements"]


def _find_existing_material_issue(doc) -> Optional[str]:
    """
    Detect any already-submitted Material Issue Stock Entry linked to this document
    or its originating Sales Order, preventing duplicate stock deductions.
    """
    direct_link = getattr(doc, "custom_material_issue_entry", None)
    if direct_link:
        docstatus = frappe.db.get_value("Stock Entry", direct_link, "docstatus")
        if docstatus == 1:
            return direct_link

    if doc.doctype == "Sales Invoice":
        existing = frappe.db.get_value(
            "Stock Entry",
            {
                "custom_source_sales_invoice": doc.name,
                "custom_auto_generated": 1,
                "docstatus": 1,
            },
            "name",
        )
        if existing:
            return existing

    elif doc.doctype == "Sales Order":
        existing = frappe.db.get_value(
            "Stock Entry",
            {
                "custom_source_sales_order": doc.name,
                "custom_auto_generated": 1,
                "docstatus": 1,
            },
            "name",
        )
        if existing:
            return existing

    return None


def create_material_issue_for_doc(doc) -> Optional[str]:
    """
    Create and submit an ERPNext Material Issue Stock Entry for the document's
    recipe ingredients. Safe against duplicates.
    """
    existing = _find_existing_material_issue(doc)
    if existing:
        frappe.logger("restaurant_erp").info(
            f"Skipping Material Issue for {doc.doctype} {doc.name}; already deducted by {existing}."
        )
        if not getattr(doc, "custom_material_issue_entry", None):
            doc.db_set("custom_material_issue_entry", existing, update_modified=False)
        return existing

    # Do not double-deduct if the Sales Invoice itself updates stock directly
    if doc.doctype == "Sales Invoice" and getattr(doc, "update_stock", 0):
        return None

    requirements = validate_recipe_stock(doc)
    if not requirements:
        return None

    stock_entry = frappe.new_doc("Stock Entry")
    stock_entry.stock_entry_type = "Material Issue"
    stock_entry.purpose = "Material Issue"
    stock_entry.company = doc.company
    stock_entry.posting_date = getattr(doc, "posting_date", None) or getattr(
        doc, "transaction_date", None
    )
    stock_entry.custom_auto_generated = 1
    stock_entry.custom_restaurant_table = getattr(doc, "custom_restaurant_table", None)
    stock_entry.remarks = _(
        "Auto-generated Material Issue for recipe ingredients of {0} {1}."
    ).format(doc.doctype, doc.name)

    if doc.doctype == "Sales Invoice":
        stock_entry.custom_source_sales_invoice = doc.name
    elif doc.doctype == "Sales Order":
        stock_entry.custom_source_sales_order = doc.name

    for req in requirements:
        stock_entry.append(
            "items",
            {
                "item_code": req["item_code"],
                "s_warehouse": req["warehouse"],
                "qty": req["required_qty"],
                "uom": req["uom"],
                "stock_uom": req["uom"],
                "conversion_factor": 1.0,
            },
        )

    stock_entry.flags.ignore_permissions = True
    stock_entry.insert()
    stock_entry.submit()

    doc.db_set("custom_material_issue_entry", stock_entry.name, update_modified=False)
    return stock_entry.name


def cancel_material_issue_for_doc(doc) -> Optional[str]:
    """
    Reverse/cancel the auto-generated Material Issue Stock Entry linked to this
    Sales Invoice or Sales Order without duplicating reversals.
    """
    se_name = getattr(doc, "custom_material_issue_entry", None)
    if not se_name:
        filter_key = (
            "custom_source_sales_invoice"
            if doc.doctype == "Sales Invoice"
            else "custom_source_sales_order"
        )
        se_name = frappe.db.get_value(
            "Stock Entry",
            {filter_key: doc.name, "custom_auto_generated": 1, "docstatus": 1},
            "name",
        )

    if not se_name:
        return None

    se = frappe.get_doc("Stock Entry", se_name)

    # Guard: only cancel if this document owns the Stock Entry
    if doc.doctype == "Sales Invoice" and se.custom_source_sales_invoice != doc.name:
        return None
    if doc.doctype == "Sales Order" and se.custom_source_sales_order != doc.name:
        return None

    if se.docstatus == 1:
        se.flags.ignore_permissions = True
        se.cancel()
        return se.name

    return None


def update_item_recipe_total(item_doc) -> float:
    """Calculate total ingredient qty per unit on Item.custom_total_recipe_qty."""
    total = sum(
        flt(getattr(row, "qty_required", 0))
        for row in (getattr(item_doc, "custom_recipe_items", None) or [])
    )
    return flt(total, 4)
