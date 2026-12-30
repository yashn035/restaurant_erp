# Restaurant ERP — Frappe/ERPNext v15 Custom App

A Frappe/ERPNext v15 customization for the **Epicurean Restaurant ERP**. It extends the standard **Sales**, **Purchase**, **Inventory**, and **HR** modules with restaurant-specific DocTypes, server-side Python hooks, client-side JavaScript form scripts, a SQL Script Report, a Jinja Print Format, and bidirectional REST integration with a FastAPI ML microservice.

> **Target role:** Junior ERPNext Developer (6 months – 1 year experience)

---

## Table of Contents

- [Architecture](#architecture)
- [Feature Summary](#feature-summary)
- [Requirement Mapping](#requirement-mapping)
- [Installation](#installation)
- [Configuration](#configuration)
- [Testing](#testing)
- [Known Limitations](#known-limitations)
- [License](#license)

---

## Architecture

```text
┌───────────────────────────────────────────────────────────────────┐
│  Guest Portal (React 18 + Vite — separate MERN repo)              │
│    Browsing → POST /api/method/restaurant_erp.api.create_guest_order
└────────────────────────────┬──────────────────────────────────────┘
                             │ REST (Frappe token / guest API)
┌────────────────────────────▼──────────────────────────────────────┐
│  Frappe / ERPNext v15 (MariaDB 10.6+, Redis, Node 18+, Python 3.11)
│                                                                   │
│  Standard modules used (not re-implemented):                      │
│   Sales Order · Sales Invoice · Purchase Order · Bin · Stock Entry│
│   Item · Customer · Supplier · Employee · Attendance              │
│                                                                   │
│  Custom app: restaurant_erp (this app)                            │
│   ├─ DocTypes      : Recipe Item (child), Restaurant Table        │
│   ├─ Custom fields : 15 custom_* fields on standard DocTypes      │
│   ├─ Python hooks  : sales_order.py · sales_invoice.py · tasks.py │
│   ├─ Client JS     : sales_order.js · sales_invoice.js            │
│   ├─ Reports       : Top Menu Items (SQL, MariaDB)                │
│   ├─ Print Formats : Restaurant Bill (Jinja, 80mm)                │
│   ├─ REST API      : api.py (guest) · ml_api.py (ML service)      │
│   └─ Patches       : v1_0 · v1_1 · v1_2 (idempotent, upgrade-safe)│
└────────────────────────────┬──────────────────────────────────────┘
                             │ REST both ways
┌────────────────────────────▼──────────────────────────────────────┐
│  ML Service (FastAPI + XGBoost — separate MERN repo)              │
│    POST /trigger-batch      ← from Frappe (scheduled + on-submit) │
│    POST /api/method/restaurant_erp.ml_api.create_purchase_order_from_ml
│                             ← to Frappe (ML → Purchase Orders)    │
└───────────────────────────────────────────────────────────────────┘
```

**Design principles:**

1. **Never touch ERPNext core.** All customization lives in the custom app.
2. **Use the standard modules.** Orders, invoices, stock, purchasing, and HR all go through ERPNext's document lifecycle — inheriting accounting, audit trails, and permissions.
3. **Customize with the ladder.** Customize Form → Client Script → Server Script → Custom App. This app uses **Custom App** for everything reusable, so it is Git-versioned and upgrade-safe.
4. **Defence in depth.** Stock validation and table double-booking checks run server-side (`validate_recipe_stock`, `validate_table_availability`). Client JS is UX convenience, not enforcement.
5. **Idempotent by default.** Every patch and every ML-triggered Purchase Order is safe to re-run.

---

## Feature Summary

### DocTypes & Forms

| DocType | Type | Fields |
|---|---|---|
| **Recipe Item** | Child table (attached to `Item`) | `inventory_item` (Link → Item), `quantity_required` (Float), `unit` (Link → UOM, fetched from `inventory_item.stock_uom`) |
| **Restaurant Table** | Standalone | `table_number` (unique), `capacity`, `location` (Select), `is_occupied` (Check, read-only), `current_order` (Link → Sales Order) |

**15 Custom fields** (patches `v1_0` → `v1_2`, all `custom_*` prefixed):

- `Item` (3): `custom_is_menu_item`, `custom_recipe`, `custom_preparation_time`
- `Bin` (4): `custom_reorder_level`, `custom_mfg_date`, `custom_expiry_date`, `custom_supplier`
- `Sales Order` (3): `custom_guest_name`, `custom_table_number`, `custom_order_type`
- `Sales Invoice` (2): `custom_table_number`, `custom_gst_rate`
- `Stock Entry` (1): `custom_sales_order` (back-reference for cancel reversal)
- `Purchase Order` (2): `custom_ml_generated`, `custom_ml_severity`

### Server-side Python hooks

| Hook | Event | File | Purpose |
|---|---|---|---|
| `validate_recipe_stock` | `Sales Order` validate (1) | `sales_order.py` | Block SO if any ingredient is below required qty in the warehouse |
| `validate_table_availability` | `Sales Order` validate (2) | `sales_order.py` | Block double-booking a table already occupied by another SO |
| `on_sales_order_submit` | `Sales Order` submit | `sales_order.py` | Mark table occupied, create a Material Issue Stock Entry, enqueue ML batch |
| `on_sales_order_cancel` | `Sales Order` cancel | `sales_order.py` | Free table, cancel linked Stock Entry (reverses ingredient deduction) |
| `apply_gst` | `Sales Invoice` validate | `sales_invoice.py` | Default `custom_gst_rate = 5.0` (only when `None`), bounds-check 0–100 |
| `on_sales_invoice_submit` | `Sales Invoice` submit | `sales_invoice.py` | Free the table (customer billed → left) |
| `trigger_ml_batch` | Daily cron `0 6 * * *` + on every SO submit | `tasks.py` → `ml_client.py` | POST to FastAPI `/trigger-batch` |

### Client-side JavaScript

| File | Feature |
|---|---|
| `restaurant_erp/public/js/sales_order.js` | • **Check Recipe Stock** button (Draft Customer orders) — calls `check_stock`<br>• **Free Table** button (submitted orders whose table is still occupied)<br>• Table picker filtered via `set_query` (`is_occupied = 0`, or own table on edit)<br>• Occupancy warning + capacity hint on table selection |
| `restaurant_erp/public/js/sales_invoice.js` | • GST indicator badge (`GST @ 5% = ₹X.XX`)<br>• **Print Restaurant Bill** button (guarded by `frappe.db.exists("Print Format", "Restaurant Bill")`) |

### Reports

- **Top Menu Items** (`restaurant_erp/restaurant_erp/report/top_menu_items/`) — MariaDB Script Report
  - Companion `top_menu_items.js` defines `from_date` (month start) and `to_date` (today) filters
  - SQL: `frappe.db.sql` JOIN across `` `tabSales Order Item` ``, `` `tabSales Order` ``, `` `tabItem` `` with named parameters
  - Returns columns + data + bar chart + KPI summary (`Total Orders`, `Total Items Sold`, `Total Revenue`)
  - Top 10 by revenue, excludes Draft/Cancelled SOs (`docstatus = 1`)

### Print Formats

- **Restaurant Bill** (`restaurant_erp/restaurant_erp/print_format/restaurant_bill/`) — Jinja, thermal-receipt friendly
  - 80 mm-friendly centered layout with scoped CSS and `@media print` overrides
  - Header · meta block (Bill No / Date / Table / Guest) · itemized table · subtotal + discount + GST + grand total · footer
  - Defensive Jinja guards: `doc.get("custom_order_type")` and `frappe.db.has_column("Company", "gstin")`

### REST API

**Guest portal endpoints** (`api.py`, `allow_guest=True`):

| Endpoint | Purpose |
|---|---|
| `get_menu_items()` | Public list of `Item`s with `custom_is_menu_item = 1` |
| `create_guest_order(table_number, items, customer_name, customer_phone)` | Creates and submits a `Sales Order` using `Item.standard_rate` (never client price) |

**Authenticated endpoints** (`api.py`, `ml_api.py`):

| Endpoint | Purpose |
|---|---|
| `check_stock(sales_order_name)` | Return shortage list for a Draft SO (called from `sales_order.js`) |
| `free_table_api(table_number)` | Clear a table's occupancy (manual Free Table button) |
| `ml_api.create_purchase_order_from_ml(...)` | **Idempotent** ML → Frappe PO creation |
| `ml_api.get_low_stock_items()` | Return `Bin` rows where `actual_qty <= custom_reorder_level` |

**Frappe → ML client** (`ml_client.py`):

| Function | Calls | Notes |
|---|---|---|
| `get_health()` | `GET /health` | Returns dict or `None` |
| `get_predictions()` | `POST /predict` | Returns list or `None` |
| `trigger_batch()` | `POST /trigger-batch` | Returns HTTP status or `None`; never raises |

---

## Requirement Mapping

Every bullet from the **Junior ERPNext Developer** job description, mapped to a specific file / function:

| JD Requirement | Implementation | File(s) |
|---|---|---|
| **Develop and customize ERPNext applications** | Custom app `restaurant_erp` (15 custom fields, 2 custom DocTypes, 6 `doc_events` hooks, 3 patches) | `restaurant_erp/` (this repo) |
| **Create and customize DocTypes** | `Recipe Item` (child table, 3 fields) and `Restaurant Table` (standalone, 5 fields, named by `table_number`) | `restaurant_erp/restaurant_erp/doctype/recipe_item/`<br>`restaurant_erp/restaurant_erp/doctype/restaurant_table/` |
| **Customize Forms** | 15 `custom_*` fields created via `create_custom_field` with `depends_on` rules | `restaurant_erp/patches/v1_0/add_custom_fields.py`, `v1_1/add_stock_entry_ref.py`, `v1_2/add_po_ml_fields.py` |
| **Create Reports** | `Top Menu Items` Script Report with JS filters, columns, bar chart, KPI summary | `restaurant_erp/restaurant_erp/report/top_menu_items/` |
| **Create Print Formats** | `Restaurant Bill` Jinja Print Format — scoped CSS, `@media print` overrides | `restaurant_erp/restaurant_erp/print_format/restaurant_bill/` |
| **Server-side scripts (Python)** | 6 `doc_events` hooks, 1 daily cron job, 4 `api.py` endpoints, 2 `ml_api.py` endpoints, 3 idempotent patches | `sales_order.py`, `sales_invoice.py`, `tasks.py`, `api.py`, `ml_api.py`, `ml_client.py`, `utils.py`, `patches/` |
| **Client-side scripts (JavaScript)** | `sales_order.js` (2 buttons, `set_query` filter, occupancy warning, capacity hint) + `sales_invoice.js` (GST badge, Print button) | `restaurant_erp/public/js/sales_order.js`, `sales_invoice.js` |
| **Sales module** | Standard `Sales Order` + `Sales Invoice` extended with custom fields, hooks, and print format | `sales_order.py`, `sales_invoice.py`, `restaurant_bill.*` |
| **Purchase module** | Standard `Purchase Order` — ML creates Draft POs via `ml_api.create_purchase_order_from_ml` | `ml_api.py`, `ml-service/scheduler.py` *(separate MERN repo)* |
| **Inventory module** | Standard `Bin` + `Stock Entry` (`Material Issue` on SO submit, reversed on cancel) | `sales_order.py::_deduct_recipe_ingredients`, `ml_api.py::get_low_stock_items` |
| **Accounting module** | Standard Taxes & Charges on `Sales Invoice`; `custom_gst_rate` metadata + reconciled print format | `sales_invoice.py::apply_gst`, `restaurant_bill.html` |
| **HR module** | Uses standard `Employee` + `Attendance` DocTypes (not re-implemented) | Standard ERPNext modules |
| **SQL queries (MariaDB)** | Parameterized `frappe.db.sql` JOIN across 3 `tab*` tables + aggregate KPI query + PO idempotency JOIN | `report/top_menu_items/top_menu_items.py`, `ml_api.py::_find_existing_draft_po` |
| **REST API integrations** | Frappe ↔ FastAPI ML service + guest portal REST endpoints | `ml_client.py`, `ml_api.py`, `api.py`, `ml-service/scheduler.py` *(separate MERN repo)* |
| **Git & Linux** | Bench CLI workflow, editable installs, atomic conventional commits, `.gitignore` | [docs/PUSH_CHECKLIST.md](docs/PUSH_CHECKLIST.md) |

---

## Installation

### Prerequisites

- **Frappe Bench CLI** (`pip install frappe-bench`)
- **MariaDB 10.6+**, **Redis 6+**, **Node 18+**, **Python 3.11+**, **wkhtmltopdf**
- On Windows: run `bench` inside **WSL2 (Ubuntu)** or **Frappe Docker**

```bash
# 1. Init bench on Frappe v15
bench init --frappe-branch version-15 epicurean-bench
cd epicurean-bench

# 2. Create the site
bench new-site epicurean.local \
  --admin-password admin \
  --mariadb-root-password root

# 3. Get and install ERPNext v15
bench get-app erpnext --branch version-15
bench --site epicurean.local install-app erpnext

# 4. Get restaurant_erp from GitHub
bench get-app restaurant_erp https://github.com/yashn035/restaurant_erp.git

# 5. Install and migrate (runs patches v1_0 → v1_2)
bench --site epicurean.local install-app restaurant_erp
bench --site epicurean.local migrate
bench --site epicurean.local clear-cache

# 6. Start
bench start
```

Open `http://epicurean.local:8000` (after adding `127.0.0.1 epicurean.local` to `/etc/hosts`) and log in as `Administrator` / `admin`.

### Verifying the install

```python
import frappe

frappe.db.exists("DocType", "Recipe Item")             # → 'Recipe Item'
frappe.db.exists("DocType", "Restaurant Table")        # → 'Restaurant Table'
frappe.db.count("Custom Field", {"dt": ["in", [
    "Item", "Bin", "Sales Order", "Sales Invoice",
    "Stock Entry", "Purchase Order"
]]})                                                   # → 15
frappe.db.exists("Report", "Top Menu Items")           # → 'Top Menu Items'
frappe.db.exists("Print Format", "Restaurant Bill")    # → 'Restaurant Bill'
```

---

## Configuration

### Frappe → ML service URL

```bash
bench --site epicurean.local set-config ml_service_url "http://localhost:8500"
```

### ML → Frappe credentials

```bash
bench --site epicurean.local execute \
    frappe.core.doctype.user.user.generate_keys --args '["Administrator"]'
```

Store the returned keys in `ml-service/.env`:

```dotenv
FRAPPE_URL=http://frappe:8000
FRAPPE_API_KEY=<api_key>
FRAPPE_API_SECRET=<api_secret>
```

---

## Testing

### Smoke test matrix

| # | Test | Expected |
|---|---|---|
| 1 | Submit SO with insufficient ingredient stock | Rejected with ingredient shortage list |
| 2 | Submit SO with a table occupied by another SO | Rejected: `Table T-01 is currently occupied by SAL-ORD-...` |
| 3 | Submit valid SO | Table marked occupied, `Material Issue` Stock Entry created, `Bin` decremented |
| 4 | Cancel submitted SO | Table freed, Stock Entry cancelled, `Bin` restored |
| 5 | `api.get_menu_items` (no auth) | Returns menu items (`custom_is_menu_item = 1`) |
| 6 | `api.create_guest_order` with fake price | Rate ignored — uses `Item.standard_rate` |
| 7 | `ml_api.create_purchase_order_from_ml` called twice | First: `created: true`; second: `created: false`, same PO |
| 8 | `ml_api.create_purchase_order_from_ml` (no auth) | `PermissionError` / 403 |
| 9 | `ml_client.get_health` with ML service down | Returns `None` + Error Log entry |
| 10 | `Top Menu Items` with `from_date > to_date` | Rejected: `From Date cannot be after To Date.` |

> **Current test status:** All Python/JSON/JS files pass static syntax checks (`py_compile`, `ConvertFrom-Json`, `node --check`). Live `bench` runtime testing has not been executed yet on this Windows host (requires WSL2/Linux/Docker).

---

## Known Limitations

1. **ML service still reads stock from MongoDB** (`db_service.py`). Next step: replace the `pymongo` fetch with HTTP calls to Frappe (`ml_api.get_low_stock_items` / `GET /api/resource/Bin`).
2. **No live WebSocket push into Frappe Desk.** Next step: call `frappe.realtime.publish_realtime(...)` inside `create_purchase_order_from_ml`.
3. **`Bin.custom_supplier` is a `Data` field**, not yet a `Link` to `Supplier`.
4. **No automated Frappe `unittest` suite yet.** Next step: add unit tests runnable via `bench --site epicurean.local run-tests --app restaurant_erp`.
5. **Item code mapping.** `ml-service/scheduler.py` passes `item.name` as `item_code`, so ERPNext `Item.item_code` values must match MongoDB `Inventory.name`.
6. **Print Format HTML loading.** If `frappe.get_doc("Print Format", "Restaurant Bill").html` is blank on a specific Frappe v15 minor release after `migrate`, inline `restaurant_bill.html` into `restaurant_bill.json`'s `html` field and re-migrate.

---

## Related Docs

- [docs/AUDIT.md](docs/AUDIT.md) — Pre-migration MERN security & ERP gap audit
- [docs/PUSH_CHECKLIST.md](docs/PUSH_CHECKLIST.md) — Commit sequence & pre-push secret scan

## License

MIT. See [LICENSE](LICENSE).
