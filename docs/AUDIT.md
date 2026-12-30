# MERN App — Pre-Migration Audit

> This audit motivated rebuilding the core ERP backend on Frappe / ERPNext v15.
> Security findings below are **still open on the legacy MERN code** until rotated/patched;
> the Frappe custom app (`frappe_apps/restaurant_erp/`) avoids them by relying on
> ERPNext's standard security model.

## Security Issues Found in Legacy MERN + ML Code

1. **Hardcoded MongoDB Atlas credentials** in `ml-service/db_service.py:56` and `ml-service/config.py:32`. **Action required:** rotate credentials on Atlas and move them strictly to environment variables.
2. **Tracked `.env` file:** `server/.env` was previously tracked in Git. **Action required:** untrack (`git rm --cached server/.env`), rotate secrets, and scrub history if pushed publicly.
3. **Unprotected admin endpoints** — `inventory`, `staff`, `bills`, `reports`, `purchase-orders`, `menu` (write), `orders` (read all / status / payment), and `reservations` (read / update) lack auth middleware.
4. **Authentication without authorization (RBAC)** — `review.routes.js` and `worker.routes.js` admin endpoints accept any valid JWT (including a `Guest` token).
5. **Plaintext password logging** — `guest.controller.js:116` logs `req.body` on login.
6. **Hardcoded JWT secret fallback** (`'your_jwt_secret_key'`) in `auth.middleware.js`, `guest.controller.js`, and `worker.controller.js`.
7. **Client-supplied order total trusted** — `order.controller.js:108` saves `req.body.total` instead of recalculating from `Menu.price`.
8. **Hardcoded default worker password** — `worker.controller.js:231` assigns a static default password to approved staff.

## Functional Bugs Found in Legacy Code

- **Broken approval email:** `email.service.js` exports a default function while `worker.controller.js` imports `{ sendApprovalEmail }`.
- **Notification displays `₹undefined`:** `NotificationContext.jsx:72` reads `order.totalAmount`, whereas the model field is `order.total`.
- **Token precedence bug:** `api.js:15` sends `workerToken || guestToken`, breaking guest actions when both tokens exist.
- **Response sent before bill generation:** `order.controller.js:233` sends HTTP `200` before `await generateBillForOrder(updatedOrder)`.
- **Missing ML dependencies:** `pymongo` and `httpx` imported but omitted from `ml-service/requirements.txt`.
- **Hardcoded `localhost` URLs:** in `order.controller.js`, `menu.controller.js`, and legacy `scheduler.py`.
- **Missing `StockAlerts` link** in `Sidebar.jsx` and missing Dockerfiles referenced by `docker-compose.yml`.

## ERP Gaps Addressed by Frappe / ERPNext v15

| Gap | ERPNext Solution |
|---|---|
| No `Table` model (`totalTables = 20` hardcoded) | Custom `Restaurant Table` DocType |
| No `Supplier` model | Standard `Supplier` DocType (used by `ml_api._resolve_supplier`) |
| No `PurchaseReceipt` (PO approval didn't increment stock) | Standard `Purchase Receipt` DocType |
| No `StockMovement` audit ledger | Standard `Stock Ledger Entry` + `Material Issue` `Stock Entry` |
| No discounts on `Bill` | Standard `Sales Invoice` discount fields |
| No accounting / General Ledger | Standard ERPNext Accounting |
| No inventory / purchase reports | Standard ERPNext reports + custom `Top Menu Items` Script Report |
