"""
SQL Query Report: Top Menu Items by Revenue.

Joins tabSales Order Item → tabSales Order → tabItem and returns the
top 10 menu items by revenue for a given date range.

Demonstrates:
  * Raw MariaDB SQL via frappe.db.sql with named parameters (%(name)s)
  * Multi-table JOIN across parent/child DocType tables
  * DocType table naming convention (``tab<DocType>``)
  * Aggregation (SUM, COUNT DISTINCT, AVG) + GROUP BY + ORDER BY
  * Frappe Report protocol: execute(filters) -> (columns, data, message, chart, summary)
  * Chart + report_summary optional return values
"""

import frappe
from frappe import _


def execute(filters=None):
    """
    Script Report entry point.

    Args:
        filters: dict with optional keys ``from_date`` and ``to_date``.

    Returns:
        Tuple ``(columns, data, message, chart, report_summary)``.
        ``message`` is None (no banner); ``chart`` and ``report_summary``
        are optional and safely ignored by Frappe if None.
    """
    filters = filters or {}

    # ── Resolve date range with sensible defaults ──────────────────
    from_date = filters.get("from_date")
    to_date = filters.get("to_date")

    if not from_date:
        from_date = frappe.utils.get_first_day(frappe.utils.today())
    if not to_date:
        to_date = frappe.utils.today()

    if frappe.utils.getdate(from_date) > frappe.utils.getdate(to_date):
        frappe.throw(_("From Date cannot be after To Date."))

    # ── Build the response ─────────────────────────────────────────
    columns = _get_columns()
    data = _get_data(from_date, to_date)
    chart = _get_chart(data)
    summary = _get_summary(from_date, to_date)

    return columns, data, None, chart, summary


# ────────────────────────────────────────────────────────────────────
# Columns
# ────────────────────────────────────────────────────────────────────

def _get_columns():
    return [
        {
            "label": _("Item Code"),
            "fieldname": "item_code",
            "fieldtype": "Link",
            "options": "Item",
            "width": 160,
        },
        {
            "label": _("Item Name"),
            "fieldname": "item_name",
            "fieldtype": "Data",
            "width": 240,
        },
        {
            "label": _("Total Qty Sold"),
            "fieldname": "total_qty",
            "fieldtype": "Float",
            "precision": 2,
            "width": 120,
        },
        {
            "label": _("Orders"),
            "fieldname": "order_count",
            "fieldtype": "Int",
            "width": 90,
        },
        {
            "label": _("Avg Rate"),
            "fieldname": "avg_rate",
            "fieldtype": "Currency",
            "options": "currency",
            "width": 120,
        },
        {
            "label": _("Revenue"),
            "fieldname": "total_revenue",
            "fieldtype": "Currency",
            "options": "currency",
            "width": 140,
        },
    ]


# ────────────────────────────────────────────────────────────────────
# SQL — the core of this report
# ────────────────────────────────────────────────────────────────────

def _get_data(from_date, to_date):
    """
    Return the top 10 menu items by revenue in the given date range.

    SQL notes:
      * ``tabSales Order Item`` is the child table; ``parent`` holds the
        Sales Order name; ``tabSales Order.name`` matches it.
      * ``so.docstatus = 1`` excludes Draft (0) and Cancelled (2).
      * ``i.custom_is_menu_item = 1`` restricts to menu items (a
        custom field created in Phase 2).
      * ``transaction_date`` is the posting date on the Sales Order.
      * Named parameters (%(from_date)s) are passed via the second arg
        of frappe.db.sql — never string-interpolate user input.
    """
    return frappe.db.sql(
        """
        SELECT
            soi.item_code                          AS item_code,
            soi.item_name                          AS item_name,
            SUM(soi.qty)                           AS total_qty,
            COUNT(DISTINCT so.name)                AS order_count,
            AVG(soi.rate)                          AS avg_rate,
            SUM(soi.amount)                        AS total_revenue
        FROM `tabSales Order Item` soi
        INNER JOIN `tabSales Order` so  ON so.name = soi.parent
        INNER JOIN `tabItem`        i   ON i.name  = soi.item_code
        WHERE so.docstatus = 1
          AND i.custom_is_menu_item = 1
          AND so.transaction_date BETWEEN %(from_date)s AND %(to_date)s
        GROUP BY soi.item_code, soi.item_name
        ORDER BY total_revenue DESC
        LIMIT 10
        """,
        {"from_date": from_date, "to_date": to_date},
        as_dict=True,
    )


# ────────────────────────────────────────────────────────────────────
# Chart — bar chart of top items by revenue
# ────────────────────────────────────────────────────────────────────

def _get_chart(data):
    if not data:
        return None
    return {
        "data": {
            "labels": [row["item_name"] or row["item_code"] for row in data],
            "datasets": [
                {
                    "name": _("Revenue"),
                    "values": [row["total_revenue"] or 0 for row in data],
                }
            ],
        },
        "type": "bar",
        "colors": ["#f39c12"],
        "barOptions": {"stacked": False},
    }


# ────────────────────────────────────────────────────────────────────
# Summary — grand totals across the full filtered range
# ────────────────────────────────────────────────────────────────────

def _get_summary(from_date, to_date):
    """
    Return grand-total KPIs across *all* menu items in the range (not
    just the top 10), rendered as cards above the report table.

    A second aggregate SQL is used here to keep the "top 10" query
    simple. In a high-volume deployment this could reuse a single
    window function, but on a restaurant dataset the two-query approach
    is clear and fast.
    """
    totals = frappe.db.sql(
        """
        SELECT
            COALESCE(SUM(soi.qty), 0)      AS total_qty,
            COALESCE(SUM(soi.amount), 0)   AS total_revenue,
            COUNT(DISTINCT so.name)        AS total_orders
        FROM `tabSales Order Item` soi
        INNER JOIN `tabSales Order` so  ON so.name = soi.parent
        INNER JOIN `tabItem`        i   ON i.name  = soi.item_code
        WHERE so.docstatus = 1
          AND i.custom_is_menu_item = 1
          AND so.transaction_date BETWEEN %(from_date)s AND %(to_date)s
        """,
        {"from_date": from_date, "to_date": to_date},
        as_dict=True,
    )

    if not totals or not totals[0]:
        return None

    t = totals[0]
    return [
        {
            "label": _("Total Orders"),
            "value": t["total_orders"] or 0,
            "datatype": "Int",
            "indicator": "Blue",
        },
        {
            "label": _("Total Items Sold"),
            "value": round(t["total_qty"] or 0, 2),
            "datatype": "Float",
            "indicator": "Green",
        },
        {
            "label": _("Total Revenue"),
            "value": t["total_revenue"] or 0,
            "datatype": "Currency",
            "indicator": "Orange",
        },
    ]
