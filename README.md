# Epicurean Restaurant ERP (ERPNext v15 + Frappe + FastAPI/XGBoost)

This repository contains the upgraded **Epicurean Restaurant Management ERP** platform:

- **`/restaurant_erp`** *(NEW — ERPNext v15 / Frappe Framework app)*: Custom DocTypes (`Recipe Item`, `Restaurant Table`, `Table Reservation`, `API Idempotency Key`), Custom Fields (`Item`, `Sales Order`, `Sales Invoice`, `Stock Entry`, `Purchase Order`), `doc_events` business logic (recipe stock validation, double-booking prevention, automatic Material Issue Stock Entry creation & cancel reversal), client scripts, MariaDB SQL Script Report (`Restaurant Item Sales`), 80 mm thermal receipt Jinja Print Format, token-authenticated REST APIs with concurrency-safe idempotent Purchase Order creation, and ERPNext ↔ FastAPI ML client.
- **`/ml-service`** *(UPGRADED)*: Separate Python **FastAPI + XGBoost** demand forecasting & low-stock alerting microservice (`POST /predict/items`, `POST /predict/demand`, `POST /predict`, `POST /trigger-batch`, `WS /ws/alerts`, `GET /health`).
- **`/client`** *(Preserved)*: React (Vite) + Tailwind CSS + Framer Motion legacy/companion web UI.
- **`/server`** *(Preserved)*: Node.js/Express + MongoDB (Mongoose) legacy REST API.
- **`/scripts`**: Data generation, XGBoost training pipelines, and utilities.
- **`/tools`**: Standalone QR Code generator.

## Quick Start

### 1. ERPNext v15 Custom App (`restaurant_erp`)
See [restaurant_erp/README.md](./restaurant_erp/README.md) for full `bench get-app`, `install-app`, `migrate`, API documentation, and `site_config.json` instructions.

```bash
bench get-app ./restaurant_erp
bench --site <your-site> install-app restaurant_erp
bench --site <your-site> migrate
bench build --app restaurant_erp
```

### 2. FastAPI + XGBoost ML Service (`ml-service`)
```bash
cd ml-service
pip install -r requirements.txt
cp .env.example .env
uvicorn main:app --host 0.0.0.0 --port 8500 --reload
```

### 3. Automated Tests
```bash
pytest restaurant_erp/restaurant_erp/tests -v
pytest ml-service/tests -v
```

### 4. Legacy MERN Services (Preserved)
```bash
docker-compose up --build
```

## Security Notes
- Do **not** commit `.env` files, MongoDB URIs, SMTP passwords, or Frappe API keys/secrets.
- Hardcoded credentials previously present in `ml-service/config.py` and `ml-service/db_service.py` have been removed.
- Pre-existing `server/.env` in the upstream Git repository should be rotated and removed from Git tracking before production deployment.
