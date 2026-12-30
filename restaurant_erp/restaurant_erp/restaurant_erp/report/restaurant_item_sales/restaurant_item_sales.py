# Copyright (c) 2026, Epicurean Restaurant ERP Team and contributors
# For license information, please see license.txt

"""Parameterized MariaDB SQL Script Report: Item-wise Restaurant Sales & Revenue."""

import frappe
from frappe import _
from frappe.utils import flt, getdate

ALLOWED_SERVICE_TYPES = {"Dine-In", "Takeaway", "Delivery", "QR Order"}


def execute(filters=None):
    filters = frappe._dict(filters or {})
    validate_filters(filters)
    columns = get_columns()
    data = get_data(filters)
    report_summary = get_report_summary(data)
    chart = get_chart_data(data)
    return columns, data, None, chart, report_summary


def validate_filters(filters):
    filters = frappe._dict(filters or {})
    if filters.get("from_date") and filters.get("to_date"):
        if getdate(filters.from_date) > getdate(filters.to_date):
            frappe.throw(_("From Date cannot be after To Date."))
    if filters.get("service_type") and filters.service_type not in ALLOWED_SERVICE_TYPES:
        frappe.throw(_("Invalid Service Type filter."))


def get_columns():
    return [
        {
            "label": _("Posting Date"),
            "fieldname": "posting_date",
            "fieldtype": "Date",
            "width": 105,
        },
        {
            "label": _("Item Code"),
            "fieldname": "item_code",
            "fieldtype": "Link",
            "options": "Item",
            "width": 130,
        },
        {
            "label": _("Item Name"),
            "fieldname": "item_name",
            "fieldtype": "Data",
            "width": 180,
        },
        {
            "label": _("Item Group"),
            "fieldname": "item_group",
            "fieldtype": "Link",
            "options": "Item Group",
            "width": 120,
        },
        {
            "label": _("Service Type"),
            "fieldname": "service_type",
            "fieldtype": "Data",
            "width": 100,
        },
        {
            "label": _("Table"),
            "fieldname": "table_number",
            "fieldtype": "Link",
            "options": "Restaurant Table",
            "width": 90,
        },
        {
            "label": _("Section"),
            "fieldname": "table_section",
            "fieldtype": "Data",
            "width": 100,
        },
        {
            "label": _("Invoices"),
            "fieldname": "invoice_count",
            "fieldtype": "Int",
            "width": 80,
        },
        {
            "label": _("Qty Sold"),
            "fieldname": "qty_sold",
            "fieldtype": "Float",
            "precision": 2,
            "width": 95,
        },
        {
            "label": _("Avg Rate"),
            "fieldname": "avg_rate",
            "fieldtype": "Currency",
            "width": 105,
        },
        {
            "label": _("Gross Sales"),
            "fieldname": "gross_amount",
            "fieldtype": "Currency",
            "width": 115,
        },
        {
            "label": _("Discount"),
            "fieldname": "discount_amount",
            "fieldtype": "Currency",
            "width": 105,
        },
        {
            "label": _("Net Revenue"),
            "fieldname": "net_revenue",
            "fieldtype": "Currency",
            "width": 120,
        },
    ]


def build_query_and_params(filters):
    """
    Build a strictly parameterized MariaDB SQL query joining Sales Invoice,
    Sales Invoice Item, Item, and Restaurant Table.
    """
    conditions = ["si.docstatus = 1", "si.is_return = 0"]
    params = {}

    if filters.get("from_date"):
        conditions.append("si.posting_date >= %(from_date)s")
        params["from_date"] = str(filters["from_date"])

    if filters.get("to_date"):
        conditions.append("si.posting_date <= %(to_date)s")
        params["to_date"] = str(filters["to_date"])

    if filters.get("company"):
        conditions.append("si.company = %(company)s")
        params["company"] = filters["company"]

    if filters.get("item_code"):
        conditions.append("sii.item_code = %(item_code)s")
        params["item_code"] = filters["item_code"]

    if filters.get("item_group"):
        conditions.append("i.item_group = %(item_group)s")
        params["item_group"] = filters["item_group"]

    if filters.get("service_type"):
        conditions.append("si.custom_service_type = %(service_type)s")
        params["service_type"] = filters["service_type"]

    if filters.get("restaurant_table"):
        conditions.append("si.custom_restaurant_table = %(restaurant_table)s")
        params["restaurant_table"] = filters["restaurant_table"]

    where_clause = " AND ".join(conditions)

    query = f"""
        SELECT
            si.posting_date AS posting_date,
            sii.item_code AS item_code,
            COALESCE(sii.item_name, i.item_name, sii.item_code) AS item_name,
            COALESCE(i.item_group, sii.item_group) AS item_group,
            COALESCE(si.custom_service_type, 'Dine-In') AS service_type,
            si.custom_restaurant_table AS table_number,
            rt.section AS table_section,
            COUNT(DISTINCT si.name) AS invoice_count,
            SUM(sii.qty) AS qty_sold,
            CASE
                WHEN SUM(sii.qty) > 0 THEN ROUND(SUM(sii.net_amount) / SUM(sii.qty), 2)
                ELSE 0
            END AS avg_rate,
            ROUND(SUM(sii.qty * COALESCE(NULLIF(sii.price_list_rate, 0), sii.rate)), 2) AS gross_amount,
            ROUND(SUM(GREATEST(0, (sii.qty * COALESCE(NULLIF(sii.price_list_rate, 0), sii.rate)) - sii.net_amount)), 2) AS discount_amount,
            ROUND(SUM(sii.net_amount), 2) AS net_revenue
        FROM `tabSales Invoice` AS si
        INNER JOIN `tabSales Invoice Item` AS sii
            ON sii.parent = si.name AND sii.parenttype = 'Sales Invoice'
        INNER JOIN `tabItem` AS i
            ON i.name = sii.item_code
        LEFT JOIN `tabRestaurant Table` AS rt
            ON rt.name = si.custom_restaurant_table
        WHERE {where_clause}
        GROUP BY
            si.posting_date,
            sii.item_code,
            COALESCE(sii.item_name, i.item_name, sii.item_code),
            COALESCE(i.item_group, sii.item_group),
            COALESCE(si.custom_service_type, 'Dine-In'),
            si.custom_restaurant_table,
            rt.section
        ORDER BY
            si.posting_date DESC,
            net_revenue DESC
    """
    return query, params


def get_data(filters):
    query, params = build_query_and_params(filters)
    return frappe.db.sql(query, params, as_dict=True)


def get_report_summary(data):
    total_qty = sum(flt(row.get("qty_sold")) for row in data)
    total_revenue = sum(flt(row.get("net_revenue")) for row in data)
    total_discount = sum(flt(row.get("discount_amount")) for row in data)
    unique_items = len({row.get("item_code") for row in data if row.get("item_code")})

    return [
        {
            "value": round(total_revenue, 2),
            "indicator": "Green",
            "label": _("Total Net Revenue"),
            "datatype": "Currency",
        },
        {
            "value": round(total_qty, 2),
            "indicator": "Blue",
            "label": _("Total Qty Sold"),
            "datatype": "Float",
        },
        {
            "value": unique_items,
            "indicator": "Purple",
            "label": _("Unique Items Sold"),
            "datatype": "Int",
        },
        {
            "value": round(total_discount, 2),
            "indicator": "Orange",
            "label": _("Total Discounts"),
            "datatype": "Currency",
        },
    ]


def get_chart_data(data):
    if not data:
        return None
    totals_by_item = {}
    for row in data:
        label = row.get("item_name") or row.get("item_code")
        totals_by_item[label] = totals_by_item.get(label, 0.0) + flt(row.get("net_revenue"))

    top_items = sorted(totals_by_item.items(), key=lambda x: x[1], reverse=True)[:10]
    return {
        "data": {
            "labels": [item[0] for item in top_items],
            "datasets": [
                {
                    "name": _("Net Revenue"),
                    "values": [round(item[1], 2) for item in top_items],
                }
            ],
        },
        "type": "bar",
    }
