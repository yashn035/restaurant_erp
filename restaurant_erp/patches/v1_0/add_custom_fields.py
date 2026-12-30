"""
Patch: add custom fields to standard ERPNext DocTypes.

Run via: bench --site epicurean.local migrate
Or manually: bench --site epicurean.local execute restaurant_erp.patches.v1_0.add_custom_fields.execute

All fields are prefixed with ``custom_`` per Frappe convention so that
core ERPNext upgrades never clobber them. Idempotent: safely re-runnable.
"""

import frappe
from frappe.custom.doctype.custom_field.custom_field import create_custom_field


def execute():
    """Create all custom fields needed by the Restaurant ERP app."""
    _add_item_fields()
    _add_bin_fields()
    _add_sales_order_fields()
    _add_sales_invoice_fields()
    frappe.clear_cache()
    frappe.logger().info("restaurant_erp: custom fields patch applied")


# ────────────────────────────────────────────────────────────────────
# Helpers
# ────────────────────────────────────────────────────────────────────

def _exists(dt: str, fieldname: str) -> bool:
    """Return True if the custom field already exists on the DocType."""
    return bool(frappe.db.exists("Custom Field", {"dt": dt, "fieldname": fieldname}))


def _safe_create(dt: str, args: dict) -> None:
    """Create a custom field only if it doesn't already exist."""
    if _exists(dt, args["fieldname"]):
        return
    create_custom_field(dt, args)


# ────────────────────────────────────────────────────────────────────
# Item — restaurant dish metadata + recipe child table
# ────────────────────────────────────────────────────────────────────

def _add_item_fields() -> None:
    _safe_create("Item", {
        "fieldname": "custom_is_menu_item",
        "label": "Is Menu Item",
        "fieldtype": "Check",
        "insert_after": "item_group",
        "in_list_view": 0,
        "description": "Check this to mark the Item as a sellable restaurant dish.",
    })

    _safe_create("Item", {
        "fieldname": "custom_recipe",
        "label": "Recipe",
        "fieldtype": "Table",
        "options": "Recipe Item",
        "insert_after": "custom_is_menu_item",
        "depends_on": "eval:doc.custom_is_menu_item==1",
        "description": "Raw ingredients and quantities required to prepare one unit of this dish.",
    })

    _safe_create("Item", {
        "fieldname": "custom_preparation_time",
        "label": "Preparation Time (minutes)",
        "fieldtype": "Int",
        "insert_after": "custom_recipe",
        "depends_on": "eval:doc.custom_is_menu_item==1",
        "non_negative": 1,
    })


# ────────────────────────────────────────────────────────────────────
# Bin — per-warehouse stock metadata (reorder / expiry / supplier)
# ────────────────────────────────────────────────────────────────────

def _add_bin_fields() -> None:
    _safe_create("Bin", {
        "fieldname": "custom_reorder_level",
        "label": "Reorder Level",
        "fieldtype": "Float",
        "default": "10",
        "insert_after": "warehouse",
        "non_negative": 1,
        "description": "ML service triggers an alert when actual_qty drops below this.",
    })

    _safe_create("Bin", {
        "fieldname": "custom_mfg_date",
        "label": "Manufacturing Date",
        "fieldtype": "Date",
        "insert_after": "custom_reorder_level",
    })

    _safe_create("Bin", {
        "fieldname": "custom_expiry_date",
        "label": "Expiry Date",
        "fieldtype": "Date",
        "insert_after": "custom_mfg_date",
    })

    _safe_create("Bin", {
        "fieldname": "custom_supplier",
        "label": "Supplier",
        "fieldtype": "Data",
        "insert_after": "custom_expiry_date",
        "description": "Temporary Data field until a Supplier Link is added in a later phase.",
    })


# ────────────────────────────────────────────────────────────────────
# Sales Order — table, guest name, order type
# ────────────────────────────────────────────────────────────────────

def _add_sales_order_fields() -> None:
    _safe_create("Sales Order", {
        "fieldname": "custom_guest_name",
        "label": "Guest Name",
        "fieldtype": "Data",
        "insert_after": "customer_name",
        "depends_on": "eval:doc.custom_order_type=='Customer'",
    })

    _safe_create("Sales Order", {
        "fieldname": "custom_table_number",
        "label": "Table Number",
        "fieldtype": "Link",
        "options": "Restaurant Table",
        "insert_after": "custom_guest_name",
        "depends_on": "eval:doc.custom_order_type=='Customer'",
    })

    _safe_create("Sales Order", {
        "fieldname": "custom_order_type",
        "label": "Order Type",
        "fieldtype": "Select",
        "options": "Staff\nCustomer",
        "default": "Customer",
        "insert_after": "custom_table_number",
        "reqd": 0,
    })


# ────────────────────────────────────────────────────────────────────
# Sales Invoice — table reference + GST rate
# ────────────────────────────────────────────────────────────────────

def _add_sales_invoice_fields() -> None:
    _safe_create("Sales Invoice", {
        "fieldname": "custom_table_number",
        "label": "Table Number",
        "fieldtype": "Link",
        "options": "Restaurant Table",
        "insert_after": "customer_name",
        "read_only": 0,
    })

    _safe_create("Sales Invoice", {
        "fieldname": "custom_gst_rate",
        "label": "GST Rate (%)",
        "fieldtype": "Percent",
        "default": "5.0",
        "insert_after": "custom_table_number",
        "description": "Restaurant GST rate applied to the invoice. Defaults to 5%.",
    })
