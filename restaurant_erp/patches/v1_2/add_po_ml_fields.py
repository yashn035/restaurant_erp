"""
Patch: add ML-tracking fields to Purchase Order.

  * ``custom_ml_generated`` (Check, read_only) — set to 1 by
    ``restaurant_erp.ml_api.create_purchase_order_from_ml``. Used by the
    idempotency check to recognise auto-generated POs.
  * ``custom_ml_severity`` (Select) — the alert severity that triggered
    the PO (critical / high / medium / low). Shown only when
    ``custom_ml_generated = 1``.

Idempotent — safe to re-run.
"""

import frappe
from frappe.custom.doctype.custom_field.custom_field import create_custom_field


def execute() -> None:
    """Add custom_ml_generated and custom_ml_severity fields to Purchase Order."""
    if not frappe.db.exists(
        "Custom Field",
        {"dt": "Purchase Order", "fieldname": "custom_ml_generated"},
    ):
        create_custom_field(
            "Purchase Order",
            {
                "fieldname": "custom_ml_generated",
                "label": "ML Generated",
                "fieldtype": "Check",
                "default": "0",
                "insert_after": "supplier",
                "read_only": 1,
                "in_list_view": 1,
                "description": (
                    "Set to 1 by the ML service when this Purchase Order "
                    "was created automatically in response to a low-stock "
                    "alert. Used for idempotency on re-runs."
                ),
            },
        )

    if not frappe.db.exists(
        "Custom Field",
        {"dt": "Purchase Order", "fieldname": "custom_ml_severity"},
    ):
        create_custom_field(
            "Purchase Order",
            {
                "fieldname": "custom_ml_severity",
                "label": "ML Severity",
                "fieldtype": "Select",
                "options": "\ncritical\nhigh\nmedium\nlow",
                "insert_after": "custom_ml_generated",
                "read_only": 1,
                "depends_on": "eval:doc.custom_ml_generated==1",
                "description": "Alert severity that triggered this PO.",
            },
        )

    frappe.clear_cache()
    frappe.logger().info("restaurant_erp: PO ML fields patch applied")
