# Copyright (c) 2026, Epicurean Restaurant ERP Team and contributors
# For license information, please see license.txt

"""Document event handlers for Sales Invoice."""

import frappe
from frappe import _

from restaurant_erp.services.recipe_service import (
    cancel_material_issue_for_doc,
    create_material_issue_for_doc,
    validate_recipe_stock,
)
from restaurant_erp.services.table_service import release_table


def validate(doc, method=None):
    """Validate recipe ingredient availability unless already deducted on Sales Order."""
    if not getattr(doc, "custom_auto_deduct_ingredients", 1):
        return
    if getattr(doc, "update_stock", 0):
        return

    # Validate only lines not already deducted by a submitted Material Issue on their Sales Order
    validate_recipe_stock(doc)


def on_submit(doc, method=None):
    """
    On Sales Invoice submit:
      1. Create Material Issue Stock Entry for recipe ingredients (no duplicates).
      2. Release table occupied by linked Sales Order when billing completes.
    """
    if getattr(doc, "custom_auto_deduct_ingredients", 1) and not getattr(doc, "update_stock", 0):
        se_name = create_material_issue_for_doc(doc)
        if se_name:
            frappe.msgprint(
                _("Recipe ingredients deducted via Stock Entry {0}.").format(se_name),
                indicator="green",
                alert=True,
            )

    table_number = getattr(doc, "custom_restaurant_table", None)
    linked_orders = {
        getattr(item, "sales_order", None)
        for item in (getattr(doc, "items", []) or [])
        if getattr(item, "sales_order", None)
    }
    if table_number:
        for so_name in linked_orders:
            release_table(table_number, sales_order_name=so_name)


def on_cancel(doc, method=None):
    """Cancel auto-generated Material Issue Stock Entry to restore inventory accurately."""
    cancelled_se = cancel_material_issue_for_doc(doc)
    if cancelled_se:
        frappe.msgprint(
            _("Cancelled Material Issue Stock Entry {0} and restored ingredient stock.").format(
                cancelled_se
            ),
            indicator="orange",
            alert=True,
        )
