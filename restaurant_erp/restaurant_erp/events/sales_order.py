# Copyright (c) 2026, Epicurean Restaurant ERP Team and contributors
# For license information, please see license.txt

"""Document event handlers for Sales Order."""

import frappe
from frappe import _

from restaurant_erp.services.recipe_service import (
    cancel_material_issue_for_doc,
    create_material_issue_for_doc,
    validate_recipe_stock,
)
from restaurant_erp.services.table_service import (
    occupy_table_for_order,
    release_table,
    validate_table_for_sales_order,
)


def validate(doc, method=None):
    """Validate table availability (no double booking) and ingredient availability."""
    validate_table_for_sales_order(doc)
    validate_recipe_stock(doc)


def on_submit(doc, method=None):
    """
    On Sales Order submit:
      1. Re-verify table availability and ingredient stock (race condition guard).
      2. Mark the Restaurant Table as Occupied for Dine-In / QR Orders.
      3. Optionally create Material Issue Stock Entry if configured on the order.
    """
    validate_table_for_sales_order(doc)
    validate_recipe_stock(doc)

    table_number = getattr(doc, "custom_restaurant_table", None)
    service_type = getattr(doc, "custom_service_type", None) or "Dine-In"
    if table_number and service_type in ("Dine-In", "QR Order"):
        occupy_table_for_order(table_number, doc.name)

    if getattr(doc, "custom_deduct_ingredients_on_submit", 0):
        se_name = create_material_issue_for_doc(doc)
        if se_name:
            frappe.msgprint(
                _("Material Issue Stock Entry {0} created for recipe ingredients.").format(se_name),
                indicator="green",
                alert=True,
            )


def on_cancel(doc, method=None):
    """Reverse any auto-generated Material Issue Stock Entry and release table."""
    cancelled_se = cancel_material_issue_for_doc(doc)
    if cancelled_se:
        frappe.msgprint(
            _("Reversed Material Issue Stock Entry {0}.").format(cancelled_se),
            indicator="orange",
            alert=True,
        )

    table_number = getattr(doc, "custom_restaurant_table", None)
    if table_number:
        release_table(table_number, sales_order_name=doc.name)
