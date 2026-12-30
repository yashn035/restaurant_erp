# Copyright (c) 2026, Epicurean Restaurant ERP Team and contributors
# For license information, please see license.txt

"""Restaurant table availability, double-booking prevention, and occupancy sync."""

from datetime import datetime, timedelta
from typing import Optional

import frappe
from frappe import _
from frappe.utils import get_datetime, now_datetime

DEFAULT_SLOT_MINUTES = 90
ACTIVE_RESERVATION_STATUSES = ("Pending", "Confirmed", "Seated")
DINE_IN_SERVICE_TYPES = ("Dine-In", "QR Order")


def _to_datetime(value) -> Optional[datetime]:
    if not value:
        return None
    return get_datetime(value)


def _slots_overlap(
    start_a: datetime,
    duration_a: int,
    start_b: datetime,
    duration_b: int,
) -> bool:
    """Return True if two half-open intervals [start, start + duration) overlap."""
    end_a = start_a + timedelta(minutes=duration_a)
    end_b = start_b + timedelta(minutes=duration_b)
    return start_a < end_b and start_b < end_a


def get_table_conflict(
    table_number: str,
    reservation_datetime=None,
    duration_minutes: int = DEFAULT_SLOT_MINUTES,
    exclude_reservation: Optional[str] = None,
    exclude_sales_order: Optional[str] = None,
) -> Optional[dict]:
    """
    Check whether a table is unavailable due to status, an overlapping
    Table Reservation, or an active Sales Order.

    Returns a conflict dict ``{"type": ..., "reference": ..., "reason": ...}``
    or ``None`` when the table is free.
    """
    if not table_number:
        return None

    table = frappe.db.get_value(
        "Restaurant Table",
        table_number,
        [
            "name",
            "status",
            "is_active",
            "seating_capacity",
            "current_sales_order",
            "current_reservation",
        ],
        as_dict=True,
    )
    if not table:
        return {
            "type": "missing",
            "reference": table_number,
            "reason": _("Restaurant Table {0} does not exist.").format(table_number),
        }

    if not table.is_active:
        return {
            "type": "inactive",
            "reference": table_number,
            "reason": _("Restaurant Table {0} is inactive.").format(table_number),
        }

    if table.status == "Maintenance":
        return {
            "type": "maintenance",
            "reference": table_number,
            "reason": _("Restaurant Table {0} is under maintenance.").format(table_number),
        }

    slot_start = _to_datetime(reservation_datetime) or now_datetime()
    slot_duration = int(duration_minutes or DEFAULT_SLOT_MINUTES)

    # 1. Check active Table Reservations for overlapping slots
    reservations = frappe.get_all(
        "Table Reservation",
        filters={
            "restaurant_table": table_number,
            "docstatus": ["<", 2],
            "status": ["in", list(ACTIVE_RESERVATION_STATUSES)],
        },
        fields=["name", "customer_name", "reservation_datetime", "duration_minutes", "status"],
    )
    for res in reservations:
        if exclude_reservation and res.name == exclude_reservation:
            continue
        res_start = _to_datetime(res.reservation_datetime)
        res_duration = int(res.duration_minutes or DEFAULT_SLOT_MINUTES)
        if res_start and _slots_overlap(slot_start, slot_duration, res_start, res_duration):
            return {
                "type": "reservation",
                "reference": res.name,
                "reason": _(
                    "Table {0} is already reserved by {1} ({2}, status: {3}) at {4}."
                ).format(table_number, res.customer_name, res.name, res.status, res.reservation_datetime),
            }

    # 2. Check active Dine-In / QR Sales Orders occupying the table
    if table.status == "Occupied" and table.current_sales_order:
        if not exclude_sales_order or table.current_sales_order != exclude_sales_order:
            return {
                "type": "sales_order",
                "reference": table.current_sales_order,
                "reason": _(
                    "Table {0} is currently occupied by Sales Order {1}."
                ).format(table_number, table.current_sales_order),
            }

    active_orders = frappe.get_all(
        "Sales Order",
        filters={
            "custom_restaurant_table": table_number,
            "docstatus": 1,
            "status": ["not in", ["Completed", "Closed", "Cancelled"]],
        },
        fields=["name", "customer_name", "custom_reservation_datetime", "custom_table_reservation"],
    )
    for order in active_orders:
        if exclude_sales_order and order.name == exclude_sales_order:
            continue
        # Allow a Sales Order that is explicitly linked to the caller's reservation
        if exclude_reservation and order.custom_table_reservation == exclude_reservation:
            continue
        order_slot = _to_datetime(order.custom_reservation_datetime)
        if order_slot:
            if _slots_overlap(slot_start, slot_duration, order_slot, DEFAULT_SLOT_MINUTES):
                return {
                    "type": "sales_order",
                    "reference": order.name,
                    "reason": _(
                        "Table {0} already has an active Sales Order {1} scheduled at {2}."
                    ).format(table_number, order.name, order.custom_reservation_datetime),
                }
        else:
            return {
                "type": "sales_order",
                "reference": order.name,
                "reason": _(
                    "Table {0} is currently occupied by active Sales Order {1}."
                ).format(table_number, order.name),
            }

    return None


def validate_table_for_reservation(doc) -> None:
    """Validate capacity and overlapping bookings on a Table Reservation."""
    if not doc.restaurant_table:
        frappe.throw(_("Restaurant Table is required."))

    capacity = frappe.db.get_value(
        "Restaurant Table", doc.restaurant_table, "seating_capacity"
    )
    if capacity and (doc.party_size or 0) > int(capacity):
        frappe.throw(
            _(
                "Party size ({0}) exceeds seating capacity ({1}) of Table {2}."
            ).format(doc.party_size, capacity, doc.restaurant_table)
        )

    if doc.status in ("Cancelled", "Checked Out", "No-Show"):
        return

    conflict = get_table_conflict(
        table_number=doc.restaurant_table,
        reservation_datetime=doc.reservation_datetime,
        duration_minutes=doc.duration_minutes or DEFAULT_SLOT_MINUTES,
        exclude_reservation=doc.name,
    )
    if conflict:
        frappe.throw(conflict["reason"], title=_("Double Booking Prevented"))


def validate_table_for_sales_order(doc) -> None:
    """Prevent double-booking a restaurant table when validating/submitting a Sales Order."""
    service_type = getattr(doc, "custom_service_type", None) or "Dine-In"
    table_number = getattr(doc, "custom_restaurant_table", None)

    if service_type in DINE_IN_SERVICE_TYPES and not table_number:
        frappe.throw(
            _("Restaurant Table is mandatory for {0} orders.").format(service_type)
        )

    if not table_number:
        return

    linked_reservation = getattr(doc, "custom_table_reservation", None)
    guest_count = int(getattr(doc, "custom_guest_count", 0) or 0)
    capacity = frappe.db.get_value("Restaurant Table", table_number, "seating_capacity")
    if capacity and guest_count > int(capacity):
        frappe.throw(
            _("Guest count ({0}) exceeds seating capacity ({1}) of Table {2}.").format(
                guest_count, capacity, table_number
            )
        )

    conflict = get_table_conflict(
        table_number=table_number,
        reservation_datetime=getattr(doc, "custom_reservation_datetime", None),
        duration_minutes=DEFAULT_SLOT_MINUTES,
        exclude_reservation=linked_reservation,
        exclude_sales_order=doc.name,
    )
    if conflict:
        frappe.throw(conflict["reason"], title=_("Table Not Available"))


def occupy_table_for_order(table_number: str, sales_order_name: str) -> None:
    """Mark a Restaurant Table as Occupied by the submitted Sales Order."""
    if not table_number:
        return
    frappe.db.set_value(
        "Restaurant Table",
        table_number,
        {
            "status": "Occupied",
            "current_sales_order": sales_order_name,
            "last_occupied_at": now_datetime(),
        },
        update_modified=False,
    )


def reserve_table_record(
    table_number: str, reservation_name: str, status: str = "Reserved"
) -> None:
    """Update Restaurant Table status for a reservation lifecycle event."""
    if not table_number:
        return
    updates = {
        "status": status,
        "current_reservation": reservation_name,
    }
    if status == "Occupied":
        updates["last_occupied_at"] = now_datetime()
    frappe.db.set_value("Restaurant Table", table_number, updates, update_modified=False)


def release_table(
    table_number: str,
    sales_order_name: Optional[str] = None,
    reservation_name: Optional[str] = None,
) -> None:
    """Release a table only if it is still held by the releasing document."""
    if not table_number:
        return

    table = frappe.db.get_value(
        "Restaurant Table",
        table_number,
        ["status", "current_sales_order", "current_reservation"],
        as_dict=True,
    )
    if not table:
        return

    updates = {}
    if sales_order_name and table.current_sales_order == sales_order_name:
        updates["current_sales_order"] = None
    if reservation_name and table.current_reservation == reservation_name:
        updates["current_reservation"] = None

    if not updates:
        return

    remaining_order = (
        None if "current_sales_order" in updates else table.current_sales_order
    )
    remaining_res = (
        None if "current_reservation" in updates else table.current_reservation
    )
    if remaining_order:
        updates["status"] = "Occupied"
    elif remaining_res:
        updates["status"] = "Reserved"
    elif table.status != "Maintenance":
        updates["status"] = "Available"

    frappe.db.set_value("Restaurant Table", table_number, updates, update_modified=False)
