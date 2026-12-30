"""Metadata integrity tests verifying all Frappe v15 JSON schemas, hooks, and paths."""

import json
from pathlib import Path

APP_ROOT = Path(__file__).resolve().parents[1]
MODULE_ROOT = APP_ROOT / "restaurant_erp"


def test_required_custom_doctypes_exist_and_are_valid_json():
    expected = {
        "recipe_item": ("Recipe Item", 1),
        "restaurant_table": ("Restaurant Table", 0),
        "table_reservation": ("Table Reservation", 0),
        "api_idempotency_key": ("API Idempotency Key", 0),
    }
    for folder, (expected_name, expected_istable) in expected.items():
        json_path = MODULE_ROOT / "doctype" / folder / f"{folder}.json"
        assert json_path.exists(), f"Missing DocType JSON: {json_path}"
        data = json.loads(json_path.read_text(encoding="utf-8"))
        assert data["doctype"] == "DocType"
        assert data["name"] == expected_name
        assert data["module"] == "Restaurant ERP"
        assert data.get("istable", 0) == expected_istable
        assert data["fields"], f"{expected_name} has no fields"
        if not expected_istable:
            assert data["permissions"], f"{expected_name} must define permissions"


def test_custom_fields_cover_all_five_required_doctypes():
    fixture_path = APP_ROOT / "fixtures" / "custom_field.json"
    assert fixture_path.exists()
    fields = json.loads(fixture_path.read_text(encoding="utf-8"))
    by_dt = {}
    for cf in fields:
        assert cf["doctype"] == "Custom Field"
        assert cf["module"] == "Restaurant ERP"
        assert cf["name"] == f"{cf['dt']}-{cf['fieldname']}"
        by_dt.setdefault(cf["dt"], set()).add(cf["fieldname"])

    required_doctypes = {
        "Item",
        "Sales Order",
        "Sales Invoice",
        "Stock Entry",
        "Purchase Order",
    }
    assert required_doctypes.issubset(by_dt.keys())
    assert "custom_recipe_items" in by_dt["Item"]
    assert "custom_restaurant_table" in by_dt["Sales Order"]
    assert "custom_material_issue_entry" in by_dt["Sales Invoice"]
    assert "custom_source_sales_invoice" in by_dt["Stock Entry"]
    assert "custom_idempotency_key" in by_dt["Purchase Order"]

    # Ensure Purchase Order idempotency key enforces DB-level uniqueness
    idem_cf = next(
        cf for cf in fields if cf["dt"] == "Purchase Order" and cf["fieldname"] == "custom_idempotency_key"
    )
    assert idem_cf.get("unique") == 1


def test_report_and_print_format_metadata():
    report_json = MODULE_ROOT / "report" / "restaurant_item_sales" / "restaurant_item_sales.json"
    assert report_json.exists()
    rdata = json.loads(report_json.read_text(encoding="utf-8"))
    assert rdata["report_type"] == "Script Report"
    assert rdata["ref_doctype"] == "Sales Invoice"

    pf_json = MODULE_ROOT / "print_format" / "restaurant_thermal_receipt" / "restaurant_thermal_receipt.json"
    pf_html = MODULE_ROOT / "print_format" / "restaurant_thermal_receipt" / "restaurant_thermal_receipt.html"
    assert pf_json.exists() and pf_html.exists()
    pdata = json.loads(pf_json.read_text(encoding="utf-8"))
    assert pdata["print_format_type"] == "Jinja"
    assert pdata["doc_type"] == "Sales Invoice"
    assert "80mm" in pf_html.read_text(encoding="utf-8")


def test_hooks_references_all_client_scripts_and_events():
    hooks_text = (APP_ROOT / "hooks.py").read_text(encoding="utf-8")
    for js_rel in [
        "public/js/item.js",
        "public/js/sales_order.js",
        "public/js/sales_invoice.js",
        "public/js/stock_entry.js",
        "public/js/purchase_order.js",
    ]:
        assert js_rel in hooks_text
        assert (APP_ROOT / js_rel).exists()

    for event in ("validate", "on_submit", "on_cancel"):
        assert f'"{event}"' in hooks_text


def test_table_reservation_status_allows_update_after_submit():
    res_json = MODULE_ROOT / "doctype" / "table_reservation" / "table_reservation.json"
    data = json.loads(res_json.read_text(encoding="utf-8"))
    status_field = next(f for f in data["fields"] if f["fieldname"] == "status")
    assert status_field.get("allow_on_submit") == 1
