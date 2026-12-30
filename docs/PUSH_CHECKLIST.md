# Push Checklist

Before any push to this repo:

1. **Secret scan** — no `.env`, no `api_secret`, no `mongodb+srv://`
   ```bash
   git grep -nE 'api_secret|mongodb\+srv://|password\s*=\s*["'\''][^"'\'']+["'\'']' -- . ':!*.md' ':!*.example'
   ```
   Expect: 0 matches.
2. **`.gitignore`** covers `__pycache__/`, `*.pyc`, `.env`, `site_config.json`.
3. **`bench get-app`** works on a fresh site (see `README.md` → Installation).
4. **Version tag** bumped if releasing (`pyproject.toml`, `restaurant_erp/__init__.py`, `restaurant_erp/hooks.py`).

## Commit history (this repo)

| # | Commit | Files |
|---|---|---|
| 1 | `feat: scaffold restaurant_erp Frappe v15 custom app` | `pyproject.toml`, `hooks.py`, `modules.txt`, `patches.txt`, `doctype/` |
| 2 | `feat: add 12 custom fields to standard DocTypes (patch v1_0)` | `patches/v1_0/`, `patches.txt` |
| 3 | `feat: wire Python server hooks (validate, on_submit, on_cancel, cron)` | `sales_order.py`, `sales_invoice.py`, `tasks.py`, `api.py`, `utils.py`, `patches/v1_1/` |
| 4 | `feat: add client JS form scripts and double-booking guard` | `public/js/*.js`, `api.py`, `sales_order.py`, `hooks.py` |
| 5 | `feat: add Top Menu Items SQL Script Report` | `report/top_menu_items/` |
| 6 | `feat: add Restaurant Bill Jinja Print Format` | `print_format/restaurant_bill/` |
| 7 | `feat: bidirectional REST between Frappe and FastAPI ML service` | `ml_client.py`, `ml_api.py`, `tasks.py`, `patches/v1_2/` |
| 8 | `docs: add README, LICENSE, JD mapping, push checklist` | `README.md`, `LICENSE`, `.gitignore`, `docs/` |
