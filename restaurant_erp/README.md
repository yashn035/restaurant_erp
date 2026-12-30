# Restaurant ERP (Frappe / ERPNext v15 App)

A complete **Restaurant Management ERP** custom application built for **ERPNext v15** and the **Frappe Framework**, integrated with the repository's **FastAPI + XGBoost** demand forecasting microservice.

## Features

- **Custom DocTypes**
  - `Recipe Item` (Child Table linked on `Item.custom_recipe_items`)
  - `Restaurant Table` (Standard DocType with occupancy tracking, seating capacity, section, default kitchen warehouse)
  - `Table Reservation` (Submittable DocType with time-slot overlap & capacity validation)
  - `API Idempotency Key` (DB-unique backing store for concurrency-safe idempotent REST writes)
- **Custom Fields** (`fixtures/custom_field.json`, isolated under module `Restaurant ERP`)
  - `Item`, `Sales Order`, `Sales Invoice`, `Stock Entry`, `Purchase Order`
- **Server-Side Document Events (`hooks.py` → `doc_events`)**
  - `validate`, `on_submit`, `on_cancel` on `Sales Order`, `Sales Invoice`, `Stock Entry`, and `Purchase Order`
  - Recipe ingredient aggregation (including wastage %), `Bin.actual_qty` stock validation
  - Double-booking prevention for reservations and active dine-in orders
  - Automatic `Material Issue` `Stock Entry` creation with duplicate-deduction guard and automatic reversal on cancellation
- **Client-Side JavaScript**
  - Form scripts for `Item`, `Sales Order`, `Sales Invoice`, `Stock Entry`, `Purchase Order`, `Restaurant Table`, and `Table Reservation`
- **MariaDB SQL Script Report**
  - `Restaurant Item Sales` (`restaurant_item_sales`): strictly parameterized joins across `tabSales Invoice`, `tabSales Invoice Item`, `tabItem`, and `tabRestaurant Table`
- **80 mm Thermal Receipt Print Format**
  - `Restaurant Thermal Receipt`: Jinja template for `Sales Invoice` styled for 80 mm thermal printers
- **Authenticated REST API & Idempotent Purchase Order Creation**
  - Token auth (`Authorization: token <api_key>:<api_secret>`)
  - `Idempotency-Key` header + SHA-256 payload fingerprint + `SELECT ... FOR UPDATE` + savepoint / `DuplicateEntryError` handling
- **FastAPI + XGBoost Integration**
  - `restaurant_erp/services/ml_client.py` calls `POST /predict/items` with timeouts and structured error handling
  - Daily scheduler job `sync_ml_demand_alerts` creates idempotent draft Purchase Orders for flagged items

## Installation into an ERPNext v15 Bench

```bash
# Inside your frappe-bench directory (Frappe/ERPNext v15)
bench get-app /path/to/repo/restaurant_erp
bench --site <your-site> install-app restaurant_erp
bench --site <your-site> migrate
bench --site <your-site> clear-cache
bench build --app restaurant_erp
```

### Site Configuration (`sites/<your-site>/site_config.json`)

```json
{
  "restaurant_ml_service_url": "http://localhost:8500",
  "restaurant_ml_timeout": 10,
  "restaurant_ml_api_key": "",
  "restaurant_default_supplier": "Fresh Farms",
  "default_company": "Epicurean Kitchen"
}
```

> Do not commit real API keys or secrets to Git.

## Running the FastAPI + XGBoost ML Service

```bash
cd ml-service
pip install -r requirements.txt
cp .env.example .env   # Configure optional ERPNEXT_URL / API keys
uvicorn main:app --host 0.0.0.0 --port 8500 --reload
```

## REST API Reference

All endpoints require Frappe token authentication:

```http
Authorization: token <api_key>:<api_secret>
```

### 1. Create Purchase Order (Idempotent)

`POST /api/method/restaurant_erp.api.purchase_order.create_purchase_order`

Headers:
- `Authorization: token <api_key>:<api_secret>`
- `Idempotency-Key: po-2026-12-30-paneer-001`
- `Content-Type: application/json`

Request Body:
```json
{
  "supplier": "Fresh Farms",
  "company": "Epicurean Kitchen",
  "schedule_date": "2026-12-31",
  "items": [
    {
      "item_code": "ING-PANEER",
      "qty": 5,
      "rate": 320,
      "warehouse": "Kitchen - EK"
    }
  ],
  "ml_generated": 1,
  "reorder_reason": "low_stock",
  "ml_severity": "high",
  "predicted_daily_usage": 1.25,
  "days_until_stockout": 1.6
}
```

Response (`201 Created` on first request, `200 OK` on retry with `"idempotent_replay": true`):
```json
{
  "message": {
    "success": true,
    "status_code": 201,
    "message": "Purchase Order PUR-ORD-00001 created successfully.",
    "data": {
      "name": "PUR-ORD-00001",
      "supplier": "Fresh Farms",
      "company": "Epicurean Kitchen",
      "status": "Draft",
      "docstatus": 0,
      "grand_total": 1600.0,
      "schedule_date": "2026-12-31",
      "item_count": 1,
      "idempotency_key": "po-2026-12-30-paneer-001"
    },
    "idempotent_replay": false,
    "idempotency_key": "po-2026-12-30-paneer-001"
  }
}
```

Error Status Codes:
- `400`: Missing/invalid `Idempotency-Key` or malformed JSON
- `401`: Missing or invalid Frappe token (`Guest`)
- `403`: Authenticated user lacks `Purchase User` / `Purchase Manager` role
- `409`: Key already used with a different payload (`IDEMPOTENCY_PAYLOAD_MISMATCH`) or still `In Progress`
- `422`: Validation failure (missing supplier/company/item, `qty <= 0`, negative rate, invalid date)

### 2. Other Endpoints

- `GET  /api/method/restaurant_erp.api.purchase_order.get_purchase_order_status?idempotency_key=...`
- `GET  /api/method/restaurant_erp.api.restaurant.list_tables?status=Available`
- `POST /api/method/restaurant_erp.api.restaurant.check_table_availability`
- `POST /api/method/restaurant_erp.api.restaurant.check_recipe_stock`
- `GET  /api/method/restaurant_erp.api.restaurant.get_ml_service_health`
- `POST /api/method/restaurant_erp.api.restaurant.get_ml_demand_forecast`

## Running Tests

```bash
# Mocked ERPNext/Frappe business logic, report SQL, Jinja receipt, metadata integrity
pytest restaurant_erp/restaurant_erp/tests -v

# Live FastAPI + XGBoost ML service tests
pytest ml-service/tests -v
```
