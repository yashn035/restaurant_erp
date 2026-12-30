# Copyright (c) 2026, Your Name and contributors
# For license information, please see license.txt

app_name = "restaurant_erp"
app_title = "Restaurant ERP"
app_publisher = "Your Name"
app_description = (
    "ERPNext v15 customization for Epicurean Restaurant ERP "
    "(recipes, tables, billing, reports, ML integration)."
)
app_email = "you@example.com"
app_license = "MIT"
app_version = "1.0.0"

# ────────────────────────────────────────────────────────────────────
# Dependencies
# ────────────────────────────────────────────────────────────────────
required_apps = ["erpnext"]

# ────────────────────────────────────────────────────────────────────
# Document Events
# ────────────────────────────────────────────────────────────────────
doc_events = {
    "Sales Order": {
        # validate is now a LIST — both hooks run before save
        "validate": [
            "restaurant_erp.sales_order.validate_recipe_stock",
            "restaurant_erp.sales_order.validate_table_availability",
        ],
        "on_submit": "restaurant_erp.sales_order.on_sales_order_submit",
        "on_cancel": "restaurant_erp.sales_order.on_sales_order_cancel",
    },
    "Sales Invoice": {
        "validate":  "restaurant_erp.sales_invoice.apply_gst",
        "on_submit": "restaurant_erp.sales_invoice.on_sales_invoice_submit",
    },
}

# ────────────────────────────────────────────────────────────────────
# Scheduled Tasks
# ────────────────────────────────────────────────────────────────────
scheduler_events = {
    "cron": {
        # Daily 06:00 UTC — trigger the ML batch pipeline
        "0 6 * * *": [
            "restaurant_erp.tasks.trigger_ml_batch",
        ],
    },
}

# ────────────────────────────────────────────────────────────────────
# Client-side JavaScript
# ────────────────────────────────────────────────────────────────────
doctype_js = {
    "Sales Order":   "public/js/sales_order.js",
    "Sales Invoice": "public/js/sales_invoice.js",
}
