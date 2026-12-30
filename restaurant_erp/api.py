"""Whitelisted REST endpoints consumed by the React guest portal."""

import frappe
from frappe import _

from restaurant_erp.utils import (
    free_table,
    get_or_create_customer,
    resolve_warehouse,
)


# ────────────────────────────────────────────────────────────────────
# get_menu_items — public, guests browse the menu
# ────────────────────────────────────────────────────────────────────

@frappe.whitelist(allow_guest=True)
def get_menu_items():
    """
    Return all available menu Items for the guest portal.

    Public (allow_guest=True) — no auth required.
    """
    return frappe.get_all(
        "Item",
        filters={"custom_is_menu_item": 1, "disabled": 0},
        fields=[
            "item_code",
            "item_name",
            "standard_rate",
            "image",
            "custom_preparation_time",
        ],
        order_by="item_name asc",
    )


# ────────────────────────────────────────────────────────────────────
# create_guest_order — public, guest places a QR order
# ────────────────────────────────────────────────────────────────────

@frappe.whitelist(allow_guest=True)
def create_guest_order(
    table_number: str,
    items: list | str,
    customer_name: str | None = None,
    customer_phone: str | None = None,
):
    """
    Create and submit a Sales Order from the guest portal.

    Args:
        table_number: ``Restaurant Table`` name (e.g. "T-01").
        items: list (or JSON string) of ``{"item_code": "...", "qty": <number>}``.
        customer_name: optional guest name.
        customer_phone: optional phone (used to look up / create Customer).

    Returns:
        ``{"sales_order": name}``

    Raises:
        frappe.ValidationError on invalid table, invalid items, or
        insufficient ingredient stock (via ``validate_recipe_stock``).

    Security notes:
      - Rates are taken from ``Item.standard_rate`` — never from client input.
      - Items must have ``custom_is_menu_item = 1``.
      - The inserted Sales Order goes through the standard document
        lifecycle, so ``validate_recipe_stock``, ``on_sales_order_submit``,
        and the Material Issue Stock Entry all run.
    """
    if isinstance(items, str):
        items = frappe.parse_json(items)

    # 1. Validate table
    if not table_number or not frappe.db.exists("Restaurant Table", table_number):
        frappe.throw(_("Invalid table number: {0}").format(table_number))

    if not items:
        frappe.throw(_("Order must contain at least one item."))

    # 2. Validate every item is a menu item, and pull trusted rates
    order_items = []
    for row in items:
        item_code = row.get("item_code")
        qty = float(row.get("qty", 0))
        if not item_code or qty <= 0:
            frappe.throw(_("Each item needs a valid item_code and qty > 0."))
        item_doc = frappe.get_cached_doc("Item", item_code)
        if not item_doc.get("custom_is_menu_item"):
            frappe.throw(_("{0} is not a menu item.").format(item_code))
        order_items.append(
            {
                "item_code": item_code,
                "qty": qty,
                "rate": item_doc.standard_rate or 0,
            }
        )

    # 3. Resolve or create the Customer
    customer = get_or_create_customer(customer_phone, customer_name)

    # 4. Build the Sales Order
    company = (
        frappe.db.get_single_value("Global Defaults", "default_company")
        or frappe.db.get_value("Company", {}, "name")
    )

    doc = frappe.get_doc(
        {
            "doctype": "Sales Order",
            "customer": customer,
            "company": company,
            "transaction_date": frappe.utils.today(),
            "delivery_date": frappe.utils.today(),
            "custom_order_type": "Customer",
            "custom_table_number": table_number,
            "custom_guest_name": customer_name or "",
            "items": order_items,
        }
    )

    # If no warehouse set, inherit from Stock Settings (resolve_warehouse
    # also handles this in the validate hook, but setting it here avoids
    # a "missing mandatory field" error before validation runs).
    if not doc.get("set_warehouse"):
        doc.set_warehouse = resolve_warehouse(doc)

    doc.flags.ignore_permissions = True
    doc.insert()
    doc.submit()

    return {"sales_order": doc.name}


# ────────────────────────────────────────────────────────────────────
# check_stock — authenticated, called from the Phase 4 JS button
# ────────────────────────────────────────────────────────────────────

@frappe.whitelist()
def check_stock(sales_order_name: str) -> str:
    """
    Return a human-readable list of any ingredient shortages for a
    Draft Sales Order, or "All stock OK".

    Intended to be called from a custom button in ``sales_order.js``
    (Phase 4). Requires authentication (no ``allow_guest``).
    """
    doc = frappe.get_doc("Sales Order", sales_order_name)
    warehouse = resolve_warehouse(doc)
    if not warehouse:
        return _("No warehouse set — cannot check stock.")

    issues = []
    for item in doc.items:
        recipe = frappe.get_all(
            "Recipe Item",
            filters={"parent": item.item_code},
            fields=["inventory_item", "quantity_required"],
        )
        for r in recipe:
            required = (r.quantity_required or 0) * (item.qty or 0)
            available = (
                frappe.db.get_value(
                    "Bin",
                    {"item_code": r.inventory_item, "warehouse": warehouse},
                    "actual_qty",
                )
                or 0
            )
            if available < required:
                issues.append(
                    _("{0}: need {1}, have {2}").format(
                        r.inventory_item, round(required, 3), round(available, 3)
                    )
                )

    return "\n".join(issues) if issues else _("All stock OK")


# ────────────────────────────────────────────────────────────────────
# free_table_api — manual "Free Table" button (authenticated)
# ────────────────────────────────────────────────────────────────────

@frappe.whitelist()
def free_table_api(table_number: str) -> dict:
    """
    Clear a Restaurant Table's occupancy. Called by the "Free Table"
    button in ``sales_order.js`` when staff manually end an order
    (e.g. guest paid cash and walked out without an invoice).

    Requires authentication — no ``allow_guest``.
    """
    if not table_number:
        frappe.throw(_("table_number is required."))
    if not frappe.db.exists("Restaurant Table", table_number):
        frappe.throw(_("Restaurant Table {0} not found.").format(table_number))

    free_table(table_number)
    return {"status": "ok", "table": table_number}
