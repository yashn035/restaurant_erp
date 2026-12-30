"""Sales Order server-side hooks: recipe validation, table occupancy, stock deduction."""

import frappe
from frappe import _

from restaurant_erp.utils import (
    free_table,
    resolve_warehouse,
    set_table_occupied,
)


# ────────────────────────────────────────────────────────────────────
# validate — block SO if any ingredient is short
# ────────────────────────────────────────────────────────────────────

def validate_recipe_stock(doc, method):
    """
    Before the Sales Order is saved, verify that every ingredient
    required by every dish in ``doc.items`` is available in the target
    warehouse. This mirrors the Express ``{ quantity: { $gte: requiredQty } }``
    conditional check from the original MERN codebase.

    Runs for both ``Staff`` and ``Customer`` orders.
    Raises ``frappe.ValidationError`` on shortages so the SO cannot be saved.
    """
    warehouse = resolve_warehouse(doc)
    if not warehouse:
        frappe.throw(
            _(
                "Please set a warehouse on the Sales Order, or configure "
                "a default warehouse in Stock Settings."
            )
        )

    issues = []
    for item in doc.items:
        # A menu Item may have zero recipe rows (e.g. a bottled drink)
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

    if issues:
        frappe.throw(
            _("Insufficient stock for the following ingredients:\n{0}").format(
                "\n".join(issues)
            )
        )


# ────────────────────────────────────────────────────────────────────
# on_submit — occupy table, deduct ingredients, trigger ML
# ────────────────────────────────────────────────────────────────────

def on_sales_order_submit(doc, method):
    """
    Called once the Sales Order transitions Draft → Submitted.

    1. Mark the Restaurant Table as occupied (if ``custom_table_number`` set).
    2. Create a Material Issue Stock Entry deducting all recipe
       ingredients for every item in the order.
    3. Enqueue an async ML batch trigger.
    """
    if doc.get("custom_table_number"):
        set_table_occupied(doc.custom_table_number, doc.name)

    _deduct_recipe_ingredients(doc)

    frappe.enqueue(
        "restaurant_erp.tasks.trigger_ml_batch",
        queue="short",
        timeout=30,
        is_async=True,
    )


def _deduct_recipe_ingredients(doc) -> None:
    """
    Aggregate ingredient requirements across all items and create a
    single ``Material Issue`` Stock Entry, tagged with ``custom_sales_order``
    so it can be reversed on cancel.
    """
    warehouse = resolve_warehouse(doc)
    if not warehouse:
        frappe.log_error(
            title="Recipe Deduction Skipped",
            message=f"Sales Order {doc.name} has no resolvable warehouse.",
        )
        return

    ingredients: dict[str, float] = {}
    for item in doc.items:
        recipe = frappe.get_all(
            "Recipe Item",
            filters={"parent": item.item_code},
            fields=["inventory_item", "quantity_required"],
        )
        for r in recipe:
            qty = (r.quantity_required or 0) * (item.qty or 0)
            ingredients[r.inventory_item] = (
                ingredients.get(r.inventory_item, 0) + qty
            )

    if not ingredients:
        return

    se = frappe.new_doc("Stock Entry")
    se.stock_entry_type = "Material Issue"
    se.purpose = "Material Issue"
    se.company = doc.company
    se.custom_sales_order = doc.name
    for item_code, qty in ingredients.items():
        se.append(
            "items",
            {
                "item_code": item_code,
                "qty": round(qty, 3),
                "s_warehouse": warehouse,
            },
        )
    se.flags.ignore_permissions = True
    se.insert()
    se.submit()


# ────────────────────────────────────────────────────────────────────
# on_cancel — free table, reverse stock
# ────────────────────────────────────────────────────────────────────

def on_sales_order_cancel(doc, method):
    """
    Called when a submitted Sales Order is cancelled.

    1. Free the Restaurant Table.
    2. Cancel any Stock Entry created for this SO so ingredients are
       returned to the warehouse.
    """
    if doc.get("custom_table_number"):
        free_table(doc.custom_table_number)

    for se_name in frappe.get_all(
        "Stock Entry",
        filters={"custom_sales_order": doc.name, "docstatus": 1},
        pluck="name",
    ):
        se = frappe.get_doc("Stock Entry", se_name)
        se.flags.ignore_permissions = True
        se.cancel()


# ────────────────────────────────────────────────────────────────────
# validate (second hook) — prevent double-booking a table
# ────────────────────────────────────────────────────────────────────

def validate_table_availability(doc, method):
    """
    Block saving a Sales Order that references a table already occupied
    by *another* Sales Order. Runs as the second ``Sales Order.validate``
    hook (see hooks.py).

    The check is skipped when:
      - ``custom_table_number`` is empty (Staff orders, takeaway), or
      - the table's ``current_order`` points to *this* Sales Order
        (i.e. the same SO is being re-validated on edit).

    Raises ``frappe.ValidationError`` on collision.
    """
    table = doc.get("custom_table_number")
    if not table:
        return

    if not frappe.db.exists("Restaurant Table", table):
        frappe.throw(_("Restaurant Table {0} does not exist.").format(table))

    occupied, current_order = frappe.db.get_value(
        "Restaurant Table", table, ["is_occupied", "current_order"]
    )
    if occupied and current_order and current_order != doc.name:
        frappe.throw(
            _(
                "Table {0} is currently occupied by Sales Order {1}. "
                "Free the table or cancel that order before seating this one."
            ).format(table, current_order)
        )
