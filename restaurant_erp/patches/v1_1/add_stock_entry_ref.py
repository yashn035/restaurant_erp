"""
Patch: add a ``custom_sales_order`` link field on Stock Entry so
recipe-deduction Stock Entries created by ``on_sales_order_submit``
can be located and reversed by ``on_sales_order_cancel``.

Idempotent — safe to re-run.
"""

import frappe
from frappe.custom.doctype.custom_field.custom_field import create_custom_field


def execute():
    """Add read-only Sales Order back-reference field to Stock Entry."""
    if not frappe.db.exists(
        "Custom Field",
        {"dt": "Stock Entry", "fieldname": "custom_sales_order"},
    ):
        create_custom_field(
            "Stock Entry",
            {
                "fieldname": "custom_sales_order",
                "label": "Sales Order (Restaurant ERP)",
                "fieldtype": "Link",
                "options": "Sales Order",
                "insert_after": "remarks",
                "read_only": 1,
                "no_copy": 1,
                "description": (
                    "Back-reference to the Sales Order that caused this "
                    "Material Issue. Set automatically by restaurant_erp."
                ),
            },
        )
    frappe.clear_cache()
    frappe.logger().info("restaurant_erp: Stock Entry ref patch applied")
