# Copyright (c) 2026, Epicurean Restaurant ERP Team and contributors
# For license information, please see license.txt

"""Document event handlers for Stock Entry."""

import frappe
from frappe import _


def validate(doc, method=None):
    """Ensure auto-generated Material Issue entries maintain valid traceability."""
    if getattr(doc, "custom_auto_generated", 0):
        if doc.stock_entry_type != "Material Issue":
            frappe.throw(
                _("Auto-generated Restaurant ERP Stock Entries must use type 'Material Issue'.")
            )
        if not (
            getattr(doc, "custom_source_sales_invoice", None)
            or getattr(doc, "custom_source_sales_order", None)
        ):
            frappe.throw(
                _(
                    "Auto-generated Material Issue Stock Entry must link to a Source Sales Order or Sales Invoice."
                )
            )


def on_submit(doc, method=None):
    """Sync back reference link if missing."""
    if not getattr(doc, "custom_auto_generated", 0):
        return
    if getattr(doc, "custom_source_sales_invoice", None):
        frappe.db.set_value(
            "Sales Invoice",
            doc.custom_source_sales_invoice,
            "custom_material_issue_entry",
            doc.name,
            update_modified=False,
        )
    elif getattr(doc, "custom_source_sales_order", None):
        frappe.db.set_value(
            "Sales Order",
            doc.custom_source_sales_order,
            "custom_material_issue_entry",
            doc.name,
            update_modified=False,
        )


def on_cancel(doc, method=None):
    """Clear the active reference on the source document when reversed manually."""
    if not getattr(doc, "custom_auto_generated", 0):
        return
    if getattr(doc, "custom_source_sales_invoice", None):
        current = frappe.db.get_value(
            "Sales Invoice",
            doc.custom_source_sales_invoice,
            "custom_material_issue_entry",
        )
        if current == doc.name:
            frappe.db.set_value(
                "Sales Invoice",
                doc.custom_source_sales_invoice,
                "custom_material_issue_entry",
                None,
                update_modified=False,
            )
    elif getattr(doc, "custom_source_sales_order", None):
        current = frappe.db.get_value(
            "Sales Order",
            doc.custom_source_sales_order,
            "custom_material_issue_entry",
        )
        if current == doc.name:
            frappe.db.set_value(
                "Sales Order",
                doc.custom_source_sales_order,
                "custom_material_issue_entry",
                None,
                update_modified=False,
            )
