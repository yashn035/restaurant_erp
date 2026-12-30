# Copyright (c) 2026, Epicurean Restaurant ERP Team and contributors
# For license information, please see license.txt

"""Document event handlers for Purchase Order."""

import frappe
from frappe import _
from frappe.utils import flt


def validate(doc, method=None):
    """Validate Purchase Order items and guard against duplicate idempotency keys."""
    if not (getattr(doc, "items", None) or []):
        frappe.throw(_("Purchase Order must contain at least one item."))

    for row in doc.items:
        if flt(getattr(row, "qty", 0)) <= 0:
            frappe.throw(
                _("Quantity must be greater than zero for item {0}.").format(
                    getattr(row, "item_code", "")
                )
            )
        if flt(getattr(row, "rate", 0)) < 0:
            frappe.throw(
                _("Rate cannot be negative for item {0}.").format(
                    getattr(row, "item_code", "")
                )
            )

    idem_key = getattr(doc, "custom_idempotency_key", None)
    if idem_key:
        filters = {"custom_idempotency_key": idem_key}
        if doc.name:
            filters["name"] = ["!=", doc.name]
        existing = frappe.db.get_value("Purchase Order", filters, "name")
        if existing:
            frappe.throw(
                _("A Purchase Order ({0}) already exists for idempotency key '{1}'.").format(
                    existing, idem_key
                ),
                exc=frappe.DuplicateEntryError,
            )


def on_submit(doc, method=None):
    """Log submission of ML-generated Purchase Orders for auditability."""
    if getattr(doc, "custom_ml_generated", 0):
        frappe.logger("restaurant_erp").info(
            f"ML-generated Purchase Order {doc.name} submitted "
            f"(severity={getattr(doc, 'custom_ml_severity', '')})."
        )


def on_cancel(doc, method=None):
    """Log cancellation of ML-generated Purchase Orders."""
    if getattr(doc, "custom_ml_generated", 0):
        frappe.logger("restaurant_erp").info(
            f"ML-generated Purchase Order {doc.name} cancelled."
        )
