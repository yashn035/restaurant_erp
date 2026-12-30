app_name = "restaurant_erp"
app_title = "Restaurant ERP"
app_publisher = "Epicurean Restaurant ERP Team"
app_description = (
    "Restaurant Management ERP application built on ERPNext v15 and Frappe Framework "
    "with recipe stock validation, table double-booking control, thermal billing, "
    "idempotent REST APIs, and FastAPI + XGBoost demand forecasting."
)
app_email = "dev@epicurean-erp.local"
app_license = "MIT"
required_apps = ["frappe", "erpnext"]

# Includes in Desk
app_include_css = ["/assets/restaurant_erp/css/thermal_receipt.css"]

# Client-side JavaScript per DocType
doctype_js = {
    "Item": "public/js/item.js",
    "Sales Order": "public/js/sales_order.js",
    "Sales Invoice": "public/js/sales_invoice.js",
    "Stock Entry": "public/js/stock_entry.js",
    "Purchase Order": "public/js/purchase_order.js",
}

# Installation hook
after_install = "restaurant_erp.setup.install.after_install"

# Exported fixtures isolated by module
fixtures = [
    {
        "dt": "Custom Field",
        "filters": [["module", "=", "Restaurant ERP"]],
    }
]

# Server-side Document Event Handlers
doc_events = {
    "Sales Order": {
        "validate": "restaurant_erp.events.sales_order.validate",
        "on_submit": "restaurant_erp.events.sales_order.on_submit",
        "on_cancel": "restaurant_erp.events.sales_order.on_cancel",
    },
    "Sales Invoice": {
        "validate": "restaurant_erp.events.sales_invoice.validate",
        "on_submit": "restaurant_erp.events.sales_invoice.on_submit",
        "on_cancel": "restaurant_erp.events.sales_invoice.on_cancel",
    },
    "Stock Entry": {
        "validate": "restaurant_erp.events.stock_entry.validate",
        "on_submit": "restaurant_erp.events.stock_entry.on_submit",
        "on_cancel": "restaurant_erp.events.stock_entry.on_cancel",
    },
    "Purchase Order": {
        "validate": "restaurant_erp.events.purchase_order.validate",
        "on_submit": "restaurant_erp.events.purchase_order.on_submit",
        "on_cancel": "restaurant_erp.events.purchase_order.on_cancel",
    },
}

# Scheduled Tasks
scheduler_events = {
    "daily": [
        "restaurant_erp.services.ml_client.sync_ml_demand_alerts",
    ],
}
