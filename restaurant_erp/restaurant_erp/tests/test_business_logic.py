"""Unit & integration tests for Restaurant ERP server logic, API, report, print format, and ML client."""

import json
import sqlite3
import sys
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import Mock, patch

import pytest
import requests
from jinja2 import Environment

PKG_PARENT = Path(__file__).resolve().parents[2]
if str(PKG_PARENT) not in sys.path:
    sys.path.insert(0, str(PKG_PARENT))

from restaurant_erp.tests.frappe_mock import DuplicateEntryError, ValidationError, install_frappe_mock


@pytest.fixture
def env():
    """Fresh mocked Frappe v15 environment seeded with realistic restaurant master data."""
    frappe = install_frappe_mock()
    db = frappe.db

    db.add("Company", "Epicurean Kitchen", {"company_name": "Epicurean Kitchen", "default_warehouse": "Kitchen - EK"})
    db.add("Supplier", "Fresh Farms", {"supplier_name": "Fresh Farms"})
    db.add("Warehouse", "Kitchen - EK", {"warehouse_name": "Kitchen - EK"})

    # Raw ingredients
    db.add("Item", "ING-PANEER", {"item_name": "Paneer", "stock_uom": "Kg", "item_group": "Dairy", "is_stock_item": 1, "disabled": 0, "custom_lead_time_days": 2, "custom_seasonality_index": 1.1})
    db.add("Item", "ING-TOMATO", {"item_name": "Tomato Puree", "stock_uom": "Kg", "item_group": "Produce", "is_stock_item": 1, "disabled": 0, "custom_lead_time_days": 1, "custom_seasonality_index": 1.0})
    db.add("Item", "ING-BUTTER", {"item_name": "Butter", "stock_uom": "Kg", "item_group": "Dairy", "is_stock_item": 1, "disabled": 0, "custom_lead_time_days": 3, "custom_seasonality_index": 1.0})

    # Menu items with recipes
    db.add(
        "Item",
        "DISH-PANEER-TIKKA",
        {
            "item_name": "Paneer Tikka",
            "stock_uom": "Nos",
            "item_group": "Menu",
            "is_stock_item": 0,
            "custom_is_menu_item": 1,
            "custom_recipe_items": [
                SimpleNamespace(ingredient_item="ING-PANEER", ingredient_name="Paneer", qty_required=0.25, uom="Kg", source_warehouse="Kitchen - EK", wastage_percent=0),
                SimpleNamespace(ingredient_item="ING-TOMATO", ingredient_name="Tomato Puree", qty_required=0.10, uom="Kg", source_warehouse="Kitchen - EK", wastage_percent=10),
            ],
        },
    )
    db.add(
        "Item",
        "DISH-BUTTER-PANEER",
        {
            "item_name": "Butter Paneer",
            "stock_uom": "Nos",
            "item_group": "Menu",
            "is_stock_item": 0,
            "custom_is_menu_item": 1,
            "custom_recipe_items": [
                SimpleNamespace(ingredient_item="ING-PANEER", ingredient_name="Paneer", qty_required=0.20, uom="Kg", source_warehouse="Kitchen - EK", wastage_percent=0),
                SimpleNamespace(ingredient_item="ING-BUTTER", ingredient_name="Butter", qty_required=0.05, uom="Kg", source_warehouse="Kitchen - EK", wastage_percent=0),
            ],
        },
    )

    # Stock balances
    db.set_bin("ING-PANEER", "Kitchen - EK", 2.0)
    db.set_bin("ING-TOMATO", "Kitchen - EK", 1.0)
    db.set_bin("ING-BUTTER", "Kitchen - EK", 1.0)

    # Tables
    db.add(
        "Restaurant Table",
        "T1",
        {
            "table_number": "T1",
            "table_name": "Table 1",
            "section": "Main Hall",
            "seating_capacity": 4,
            "status": "Available",
            "is_active": 1,
            "default_warehouse": "Kitchen - EK",
        },
    )
    db.add(
        "Restaurant Table",
        "T2",
        {
            "table_number": "T2",
            "table_name": "Table 2",
            "section": "Rooftop",
            "seating_capacity": 2,
            "status": "Available",
            "is_active": 1,
            "default_warehouse": "Kitchen - EK",
        },
    )
    return frappe


def test_recipe_stock_validation_aggregates_and_blocks_shortage(env):
    from restaurant_erp.events import sales_order as so_events
    from restaurant_erp.services.recipe_service import calculate_required_ingredients

    # 4 Paneer Tikka (1.0kg paneer, 0.44kg tomato w/ 10% wastage) + 2 Butter Paneer (0.4kg paneer, 0.1kg butter)
    order = env.new_doc("Sales Order")
    order.company = "Epicurean Kitchen"
    order.custom_service_type = "Dine-In"
    order.custom_restaurant_table = "T1"
    order.custom_guest_count = 3
    order.append("items", {"item_code": "DISH-PANEER-TIKKA", "qty": 4, "warehouse": "Kitchen - EK"})
    order.append("items", {"item_code": "DISH-BUTTER-PANEER", "qty": 2, "warehouse": "Kitchen - EK"})

    reqs = calculate_required_ingredients(order)
    assert reqs[("ING-PANEER", "Kitchen - EK")]["required_qty"] == pytest.approx(1.4)
    assert reqs[("ING-TOMATO", "Kitchen - EK")]["required_qty"] == pytest.approx(0.44)
    assert reqs[("ING-BUTTER", "Kitchen - EK")]["required_qty"] == pytest.approx(0.10)

    # Should validate cleanly
    so_events.validate(order)

    # Now request way more paneer than available (2.0kg available)
    order.items[0].qty = 10
    with pytest.raises(ValidationError) as exc_info:
        so_events.validate(order)
    assert "Paneer" in str(exc_info.value)
    assert "shortage" in str(exc_info.value).lower()


def test_material_issue_creation_deduplication_and_cancel_reversal(env):
    from restaurant_erp.events import sales_invoice as si_events
    from restaurant_erp.events import sales_order as so_events

    # Submit Sales Invoice with recipe items -> auto Material Issue deducts ingredients
    inv = env.new_doc("Sales Invoice")
    inv.company = "Epicurean Kitchen"
    inv.posting_date = "2026-12-30"
    inv.custom_service_type = "Takeaway"
    inv.custom_auto_deduct_ingredients = 1
    inv.update_stock = 0
    inv.append("items", {"item_code": "DISH-PANEER-TIKKA", "qty": 2, "warehouse": "Kitchen - EK"})
    inv.insert()

    si_events.on_submit(inv)
    assert inv.custom_material_issue_entry is not None
    assert env.db.bins[("ING-PANEER", "Kitchen - EK")] == pytest.approx(1.5)
    assert env.db.bins[("ING-TOMATO", "Kitchen - EK")] == pytest.approx(0.78)

    # Calling on_submit again must NOT double-deduct
    first_se = inv.custom_material_issue_entry
    si_events.on_submit(inv)
    assert inv.custom_material_issue_entry == first_se
    assert env.db.bins[("ING-PANEER", "Kitchen - EK")] == pytest.approx(1.5)

    # Cancelling the Sales Invoice reverses the Material Issue and restores exact quantities
    si_events.on_cancel(inv)
    assert env.db.bins[("ING-PANEER", "Kitchen - EK")] == pytest.approx(2.0)
    assert env.db.bins[("ING-TOMATO", "Kitchen - EK")] == pytest.approx(1.0)
    assert env.db.store["Stock Entry"][first_se].docstatus == 2

    # If Sales Order deducted first, linked Sales Invoice must NOT deduct again
    so = env.new_doc("Sales Order")
    so.company = "Epicurean Kitchen"
    so.custom_service_type = "Dine-In"
    so.custom_restaurant_table = "T1"
    so.custom_guest_count = 2
    so.custom_deduct_ingredients_on_submit = 1
    so.append("items", {"item_code": "DISH-BUTTER-PANEER", "qty": 2, "warehouse": "Kitchen - EK"})
    so.insert()
    so_events.on_submit(so)
    assert env.db.bins[("ING-PANEER", "Kitchen - EK")] == pytest.approx(1.6)

    inv2 = env.new_doc("Sales Invoice")
    inv2.company = "Epicurean Kitchen"
    inv2.custom_auto_deduct_ingredients = 1
    inv2.custom_restaurant_table = "T1"
    inv2.update_stock = 0
    inv2.append("items", {"item_code": "DISH-BUTTER-PANEER", "qty": 2, "warehouse": "Kitchen - EK", "sales_order": so.name})
    inv2.insert()
    si_events.on_submit(inv2)
    assert env.db.bins[("ING-PANEER", "Kitchen - EK")] == pytest.approx(1.6)
    # Table T1 released upon billing the linked order
    assert env.db.store["Restaurant Table"]["T1"].status == "Available"


def test_table_double_booking_prevention(env):
    from restaurant_erp.events import sales_order as so_events
    from restaurant_erp.restaurant_erp.doctype.table_reservation.table_reservation import TableReservation

    # Reservation 1: 19:00 for 90 mins on T1
    r1 = TableReservation(
        {
            "doctype": "Table Reservation",
            "customer_name": "Aarav",
            "phone": "9999999999",
            "restaurant_table": "T1",
            "party_size": 4,
            "reservation_datetime": "2026-12-30 19:00:00",
            "duration_minutes": 90,
            "status": "Pending",
        },
        env.db,
    )
    r1.validate()
    r1.insert()
    r1.on_submit()
    assert env.db.store["Restaurant Table"]["T1"].status == "Reserved"

    # Overlapping reservation 2: 20:00 for 60 mins on T1 -> MUST FAIL
    r2 = TableReservation(
        {
            "doctype": "Table Reservation",
            "customer_name": "Priya",
            "phone": "8888888888",
            "restaurant_table": "T1",
            "party_size": 2,
            "reservation_datetime": "2026-12-30 20:00:00",
            "duration_minutes": 60,
            "status": "Pending",
        },
        env.db,
    )
    with pytest.raises(ValidationError) as exc_info:
        r2.validate()
    assert "reserved" in str(exc_info.value).lower()

    # Non-overlapping reservation 3: 20:30 for 60 mins on T1 -> MUST PASS
    r3 = TableReservation(
        {
            "doctype": "Table Reservation",
            "customer_name": "Rohan",
            "phone": "7777777777",
            "restaurant_table": "T1",
            "party_size": 3,
            "reservation_datetime": "2026-12-30 20:30:00",
            "duration_minutes": 60,
            "status": "Pending",
        },
        env.db,
    )
    r3.validate()

    # Capacity overflow on T2 (capacity 2) -> MUST FAIL
    r_big = TableReservation(
        {
            "doctype": "Table Reservation",
            "customer_name": "Group",
            "phone": "6666666666",
            "restaurant_table": "T2",
            "party_size": 5,
            "reservation_datetime": "2026-12-30 19:00:00",
            "duration_minutes": 60,
            "status": "Pending",
        },
        env.db,
    )
    with pytest.raises(ValidationError):
        r_big.validate()

    # Walk-in Sales Order at 19:30 on T1 without linking r1 -> MUST FAIL
    so_conflict = env.new_doc("Sales Order")
    so_conflict.company = "Epicurean Kitchen"
    so_conflict.custom_service_type = "Dine-In"
    so_conflict.custom_restaurant_table = "T1"
    so_conflict.custom_guest_count = 2
    so_conflict.custom_reservation_datetime = "2026-12-30 19:30:00"
    so_conflict.append("items", {"item_code": "DISH-BUTTER-PANEER", "qty": 1, "warehouse": "Kitchen - EK"})
    with pytest.raises(ValidationError):
        so_events.validate(so_conflict)

    # Cancel r1 releases T1
    r1.on_cancel()
    assert env.db.store["Restaurant Table"]["T1"].status == "Available"


def test_rest_api_auth_and_idempotent_purchase_order(env):
    from restaurant_erp.api import purchase_order as po_api

    payload = {
        "supplier": "Fresh Farms",
        "company": "Epicurean Kitchen",
        "schedule_date": "2026-12-31",
        "items": [{"item_code": "ING-PANEER", "qty": 5, "rate": 320, "warehouse": "Kitchen - EK"}],
        "ml_generated": 1,
        "ml_severity": "high",
        "predicted_daily_usage": 1.25,
        "days_until_stockout": 1.6,
    }

    # 1. Guest access blocked with 401
    env.session.user = "Guest"
    env.request = SimpleNamespace(headers={"Idempotency-Key": "k-auth"}, get_json=lambda silent=True: payload)
    res_unauth = po_api.create_purchase_order()
    assert res_unauth["status_code"] == 401
    assert res_unauth["error_code"] == "UNAUTHORIZED"

    # 2. Unauthorized role blocked with 403
    env.session.user = "waiter@epicurean.local"
    env._roles_map["waiter@epicurean.local"] = ["Sales User"]
    res_forbidden = po_api.create_purchase_order()
    assert res_forbidden["status_code"] == 403

    # 3. Authorized request missing Idempotency-Key -> 400
    env.session.user = "Administrator"
    env.request = SimpleNamespace(headers={}, get_json=lambda silent=True: payload)
    res_missing_key = po_api.create_purchase_order()
    assert res_missing_key["status_code"] == 400

    # 4. Invalid qty -> 422
    bad_payload = {**payload, "items": [{"item_code": "ING-PANEER", "qty": 0, "rate": 320}]}
    env.request = SimpleNamespace(headers={"Idempotency-Key": "k-bad"}, get_json=lambda silent=True: bad_payload)
    res_bad = po_api.create_purchase_order()
    assert res_bad["status_code"] == 422

    # 5. Valid new PO -> 201
    env.request = SimpleNamespace(headers={"Idempotency-Key": "po-key-001"}, get_json=lambda silent=True: payload)
    res1 = po_api.create_purchase_order()
    assert res1["status_code"] == 201
    assert res1["idempotent_replay"] is False
    po_name = res1["data"]["name"]
    assert len(env.db.store["Purchase Order"]) == 1

    # 6. Retry with identical key & payload -> 200 replay, NO duplicate PO
    res2 = po_api.create_purchase_order()
    assert res2["status_code"] == 200
    assert res2["idempotent_replay"] is True
    assert res2["data"]["name"] == po_name
    assert len(env.db.store["Purchase Order"]) == 1

    # 7. Reuse same key with DIFFERENT payload -> 409 Conflict
    diff_payload = {**payload, "items": [{"item_code": "ING-PANEER", "qty": 99, "rate": 320}]}
    env.request = SimpleNamespace(headers={"Idempotency-Key": "po-key-001"}, get_json=lambda silent=True: diff_payload)
    res_conflict = po_api.create_purchase_order()
    assert res_conflict["status_code"] == 409
    assert res_conflict["error_code"] == "IDEMPOTENCY_PAYLOAD_MISMATCH"

    # 8. Concurrent race condition (DuplicateEntryError during key reserve) -> replays winner
    # Simulate DB already holding key inserted by another worker between read and insert
    existing_idem = env.db.store["API Idempotency Key"]["po-key-001"]
    orig_sql = env.db.sql
    first_call = {"done": False}

    def race_sql(query, values=None, as_dict=False):
        if not first_call["done"] and "tabAPI Idempotency Key" in query:
            first_call["done"] = True
            return []  # Simulate stale pre-check before another thread commits
        return orig_sql(query, values, as_dict)

    env.db.sql = race_sql
    env.request = SimpleNamespace(headers={"Idempotency-Key": "po-key-001"}, get_json=lambda silent=True: payload)
    res_race = po_api.create_purchase_order()
    assert res_race["status_code"] == 200
    assert res_race["idempotent_replay"] is True
    assert res_race["data"]["name"] == po_name
    assert len(env.db.store["Purchase Order"]) == 1
    assert existing_idem.status == "Completed"


def test_sql_script_report_parameterized_and_injection_safe(env):
    from restaurant_erp.restaurant_erp.report.restaurant_item_sales import restaurant_item_sales as report

    evil_item = "X' OR '1'='1"
    query, params = report.build_query_and_params(
        {
            "from_date": "2026-12-01",
            "to_date": "2026-12-31",
            "item_code": evil_item,
            "service_type": "Dine-In",
        }
    )
    # Malicious string MUST NOT appear inside the SQL text
    assert evil_item not in query
    assert params["item_code"] == evil_item
    assert "%(item_code)s" in query
    assert "%(from_date)s" in query
    assert "%(to_date)s" in query

    # Reject invalid date range
    with pytest.raises(ValidationError):
        report.validate_filters({"from_date": "2026-12-31", "to_date": "2026-12-01"})

    # Reject unexpected service_type value
    with pytest.raises(ValidationError):
        report.validate_filters({"service_type": "Dine-In'; DROP TABLE tabItem;--"})

    # Update SQLite fixture to include sii.rate and a manual-rate item (price_list_rate = 0)
    con = sqlite3.connect(":memory:")
    con.row_factory = sqlite3.Row
    con.executescript(
        """
        CREATE TABLE `tabItem` (name TEXT PRIMARY KEY, item_name TEXT, item_group TEXT);
        CREATE TABLE `tabRestaurant Table` (name TEXT PRIMARY KEY, section TEXT);
        CREATE TABLE `tabSales Invoice` (
            name TEXT PRIMARY KEY, posting_date TEXT, docstatus INT, is_return INT,
            company TEXT, custom_service_type TEXT, custom_restaurant_table TEXT
        );
        CREATE TABLE `tabSales Invoice Item` (
            parent TEXT, parenttype TEXT, item_code TEXT, item_name TEXT,
            item_group TEXT, qty REAL, price_list_rate REAL, rate REAL, net_amount REAL
        );
        INSERT INTO `tabItem` VALUES ('D1', 'Paneer Tikka', 'Menu');
        INSERT INTO `tabItem` VALUES ('D2', 'Chef Special', 'Menu');
        INSERT INTO `tabRestaurant Table` VALUES ('T1', 'Main Hall');
        INSERT INTO `tabSales Invoice` VALUES ('SINV-1', '2026-12-29', 1, 0, 'EK', 'Dine-In', 'T1');
        INSERT INTO `tabSales Invoice` VALUES ('SINV-2', '2026-12-29', 0, 0, 'EK', 'Dine-In', 'T1');
        INSERT INTO `tabSales Invoice Item` VALUES ('SINV-1', 'Sales Invoice', 'D1', 'Paneer Tikka', 'Menu', 2, 300, 270, 540);
        INSERT INTO `tabSales Invoice Item` VALUES ('SINV-1', 'Sales Invoice', 'D2', 'Chef Special', 'Menu', 1, 0, 500, 500);
        INSERT INTO `tabSales Invoice Item` VALUES ('SINV-2', 'Sales Invoice', 'D1', 'Paneer Tikka', 'Menu', 9, 300, 300, 2700);
        """
    )
    # Translate MariaDB %(name)s -> SQLite :name and GREATEST -> MAX strictly for verification
    q, p = report.build_query_and_params({"from_date": "2026-12-01", "to_date": "2026-12-31", "service_type": "Dine-In"})
    sqlite_q = q.replace("%(", ":").replace(")s", "").replace("GREATEST(0,", "MAX(0,")
    rows = {r["item_code"]: dict(r) for r in con.execute(sqlite_q, p).fetchall()}
    assert len(rows) == 2
    assert rows["D1"]["qty_sold"] == 2.0
    assert rows["D1"]["gross_amount"] == 600.0
    assert rows["D1"]["discount_amount"] == 60.0
    assert rows["D1"]["net_revenue"] == 540.0
    assert rows["D1"]["table_section"] == "Main Hall"
    assert rows["D2"]["gross_amount"] == 500.0  # Falls back to sii.rate when price_list_rate is 0
    assert rows["D2"]["discount_amount"] == 0.0
    summary = report.get_report_summary(list(rows.values()))
    assert summary[0]["value"] == 1040.0


def test_thermal_receipt_jinja_renders_complete_80mm_bill():
    template_path = (
        PKG_PARENT
        / "restaurant_erp"
        / "restaurant_erp"
        / "print_format"
        / "restaurant_thermal_receipt"
        / "restaurant_thermal_receipt.html"
    )
    template = Environment(autoescape=True).from_string(template_path.read_text(encoding="utf-8"))

    mock_frappe = SimpleNamespace(
        db=SimpleNamespace(exists=lambda dt, name: True),
        get_doc=lambda dt, name: SimpleNamespace(company_name="Epicurean Bistro", phone_no="+91-22-55551234", tax_id="27AABCE1234F1Z5"),
    )
    doc = SimpleNamespace(
        company="Epicurean Bistro",
        company_address_display=None,
        company_gstin=None,
        name="ACC-SINV-00042",
        posting_date="2026-12-30",
        posting_time="21:15:30",
        custom_service_type="Dine-In",
        custom_restaurant_table="T1",
        custom_guest_count=4,
        customer_name="Meera Sharma",
        customer="CUST-001",
        custom_customer_phone="+91-9876543210",
        contact_mobile=None,
        items=[
            SimpleNamespace(item_name="Paneer Tikka", item_code="D1", qty=2, rate=300.0, amount=600.0, discount_percentage=0),
            SimpleNamespace(item_name="Butter Naan", item_code="D2", qty=4, rate=60.0, amount=240.0, discount_percentage=10),
        ],
        currency="INR",
        net_total=840.0,
        total=840.0,
        discount_amount=40.0,
        additional_discount_percentage=0,
        taxes=[
            SimpleNamespace(description="CGST", rate=2.5, tax_amount=20.0),
            SimpleNamespace(description="SGST", rate=2.5, tax_amount=20.0),
        ],
        total_taxes_and_charges=40.0,
        rounding_adjustment=0.0,
        rounded_total=840.0,
        grand_total=840.0,
        payments=[SimpleNamespace(mode_of_payment="UPI", amount=840.0)],
        paid_amount=840.0,
        outstanding_amount=0.0,
        status="Paid",
        custom_receipt_footer_note="Thank you for dining at Epicurean!",
    )
    html = template.render(doc=doc, frappe=mock_frappe)
    for expected in [
        "size: 80mm auto",
        "Epicurean Bistro",
        "27AABCE1234F1Z5",
        "ACC-SINV-00042",
        "Meera Sharma",
        "Table No:",
        "T1",
        "Paneer Tikka",
        "Butter Naan",
        "CGST",
        "SGST",
        "840.00",
        "UPI",
        "Thank you for dining at Epicurean!",
    ]:
        assert expected in html


def test_ml_client_handles_success_timeout_and_http_error(env):
    from restaurant_erp.services import ml_client

    ok_resp = Mock(status_code=200)
    ok_resp.json.return_value = {"predictions": [{"ingredient_id": "ING-PANEER", "reorder_needed": True, "predicted_daily_usage": 1.8}]}
    with patch("restaurant_erp.services.ml_client.requests.post", return_value=ok_resp):
        res = ml_client.fetch_demand_predictions([{"ingredient_id": "ING-PANEER", "name": "Paneer", "current_stock": 2.0}])
    assert res["ok"] is True
    assert res["predictions"][0]["ingredient_id"] == "ING-PANEER"

    with patch("restaurant_erp.services.ml_client.requests.post", side_effect=requests.Timeout("slow")):
        res_to = ml_client.fetch_demand_predictions([{"ingredient_id": "ING-PANEER", "name": "Paneer", "current_stock": 2.0}])
    assert res_to["ok"] is False
    assert "timed out" in res_to["error"].lower()

    err_resp = Mock(status_code=503, text="Service unavailable")
    with patch("restaurant_erp.services.ml_client.requests.post", return_value=err_resp):
        res_err = ml_client.fetch_demand_predictions([{"ingredient_id": "ING-PANEER", "name": "Paneer", "current_stock": 2.0}])
    assert res_err["ok"] is False
    assert res_err["status_code"] == 503


def test_mixed_invoice_deducts_only_undeduced_lines_and_po_guards(env):
    from restaurant_erp.api import purchase_order as po_api
    from restaurant_erp.events import purchase_order as po_events
    from restaurant_erp.events import sales_invoice as si_events
    from restaurant_erp.events import sales_order as so_events

    # Submit SO with 2 Butter Paneer (deducts 0.4 Paneer, 0.1 Butter)
    so = env.new_doc("Sales Order")
    so.company = "Epicurean Kitchen"
    so.custom_service_type = "Dine-In"
    so.custom_restaurant_table = "T1"
    so.custom_guest_count = 2
    so.custom_deduct_ingredients_on_submit = 1
    so.append("items", {"item_code": "DISH-BUTTER-PANEER", "qty": 2, "warehouse": "Kitchen - EK"})
    so.insert()
    so_events.on_submit(so)
    assert env.db.bins[("ING-PANEER", "Kitchen - EK")] == pytest.approx(1.6)

    # Mixed Sales Invoice: SO line (already deducted) + 1 NEW direct Paneer Tikka (needs 0.25 Paneer, 0.11 Tomato)
    inv = env.new_doc("Sales Invoice")
    inv.company = "Epicurean Kitchen"
    inv.custom_auto_deduct_ingredients = 1
    inv.update_stock = 0
    inv.append("items", {"item_code": "DISH-BUTTER-PANEER", "qty": 2, "warehouse": "Kitchen - EK", "sales_order": so.name})
    inv.append("items", {"item_code": "DISH-PANEER-TIKKA", "qty": 1, "warehouse": "Kitchen - EK"})
    inv.insert()
    si_events.on_submit(inv)
    assert env.db.bins[("ING-PANEER", "Kitchen - EK")] == pytest.approx(1.35)
    assert env.db.bins[("ING-TOMATO", "Kitchen - EK")] == pytest.approx(0.89)
    assert env.db.bins[("ING-BUTTER", "Kitchen - EK")] == pytest.approx(0.90)  # NOT double-deducted!

    # Purchase Order validate detects duplicate key even when doc.name is None
    po1 = env.new_doc("Purchase Order")
    po1.supplier = "Fresh Farms"
    po1.company = "Epicurean Kitchen"
    po1.schedule_date = "2026-12-31"
    po1.custom_idempotency_key = "dup-key-test"
    po1.append("items", {"item_code": "ING-PANEER", "qty": 2, "rate": 100})
    po1.insert()

    po2 = env.new_doc("Purchase Order")
    po2.name = None
    po2.custom_idempotency_key = "dup-key-test"
    po2.append("items", {"item_code": "ING-PANEER", "qty": 2, "rate": 100})
    with pytest.raises(DuplicateEntryError):
        po_events.validate(po2)

    # API rejects non-finite qty/rate (inf / nan)
    env.session.user = "Administrator"
    bad_inf = {
        "supplier": "Fresh Farms",
        "company": "Epicurean Kitchen",
        "items": [{"item_code": "ING-PANEER", "qty": float("inf"), "rate": 100}],
    }
    env.request = SimpleNamespace(headers={"Idempotency-Key": "inf-key"}, get_json=lambda silent=True: bad_inf)
    res_inf = po_api.create_purchase_order()
    assert res_inf["status_code"] == 422

