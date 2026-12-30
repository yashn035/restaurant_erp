"""Sales Invoice server-side hooks: GST default + table release."""

import frappe
from frappe import _

from restaurant_erp.utils import free_table


# ────────────────────────────────────────────────────────────────────
# validate — ensure GST rate is populated & sane
# ────────────────────────────────────────────────────────────────────

def apply_gst(doc, method):
    """
    Ensure ``custom_gst_rate`` has a sensible value.

    ERPNext applies taxes through standard ``Tax Rule`` / ``Taxes and
    Charges Template`` documents. This hook does *not* inject tax rows
    — it only ensures the metadata field used by the Restaurant Bill
    print format is populated. Configure a Tax Rule named "Restaurant
    GST 5%" in ERPNext to have ERPNext compute the actual GST.
    """
    if doc.get("custom_gst_rate") is None:
        doc.custom_gst_rate = 5.0

    rate = doc.custom_gst_rate
    if rate < 0 or rate > 100:
        frappe.throw(_("GST rate must be between 0 and 100."))


# ────────────────────────────────────────────────────────────────────
# on_submit — free the table (customer billed, presumably left)
# ────────────────────────────────────────────────────────────────────

def on_sales_invoice_submit(doc, method):
    """
    When a Sales Invoice tied to a Restaurant Table is submitted, mark
    the table free. If the invoice was created from a Sales Order, the
    table is auto-populated in the SI's ``custom_table_number`` field
    via a standard "Create → Sales Invoice" mapping (see README note
    about setting up the field mapper).
    """
    if doc.get("custom_table_number"):
        free_table(doc.custom_table_number)
