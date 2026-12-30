"""Shared helpers for the Restaurant ERP app."""

import frappe


def set_table_occupied(table_number: str, sales_order_name: str) -> None:
    """Mark a Restaurant Table as occupied by the given Sales Order."""
    if not table_number:
        return
    if not frappe.db.exists("Restaurant Table", table_number):
        return
    frappe.db.set_value(
        "Restaurant Table",
        table_number,
        {"is_occupied": 1, "current_order": sales_order_name},
        update_modified=False,
    )


def free_table(table_number: str) -> None:
    """Mark a Restaurant Table as free (clears current_order)."""
    if not table_number:
        return
    if not frappe.db.exists("Restaurant Table", table_number):
        return
    frappe.db.set_value(
        "Restaurant Table",
        table_number,
        {"is_occupied": 0, "current_order": None},
        update_modified=False,
    )


def resolve_warehouse(doc) -> str | None:
    """
    Return the warehouse to check/deduct stock from.

    Priority:
      1. ``doc.set_warehouse`` (set on the Sales Order)
      2. Global default from Stock Settings
      3. Company default warehouse (if configured)
    """
    warehouse = doc.get("set_warehouse")
    if warehouse:
        return warehouse
    warehouse = frappe.db.get_single_value("Stock Settings", "default_warehouse")
    if warehouse:
        return warehouse
    company = doc.get("company") or frappe.db.get_single_value(
        "Global Defaults", "default_company"
    )
    if company:
        warehouse = frappe.db.get_value(
            "Warehouse", {"company": company, "is_group": 0}, "name"
        )
    return warehouse


def get_or_create_customer(phone: str | None, name: str | None) -> str:
    """
    Return an existing Customer for the phone, or create one, or fall
    back to the standard ``Walk-In Customer``.
    """
    if phone:
        customer = frappe.db.get_value("Customer", {"mobile_no": phone}, "name")
        if customer:
            return customer

    if frappe.db.exists("Customer", "Walk-In Customer"):
        return "Walk-In Customer"

    # Last resort: create a Walk-In Customer so the SO can proceed
    cust = frappe.get_doc(
        {
            "doctype": "Customer",
            "customer_name": name or "Walk-In Customer",
            "customer_type": "Individual",
            "customer_group": frappe.db.get_single_value(
                "Selling Settings", "customer_group"
            )
            or "Commercial",
            "territory": frappe.db.get_single_value(
                "Selling Settings", "territory"
            )
            or "All Territories",
        }
    )
    cust.flags.ignore_permissions = True
    cust.insert()
    return cust.name
