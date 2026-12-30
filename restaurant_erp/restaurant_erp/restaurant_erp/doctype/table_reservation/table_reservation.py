# Copyright (c) 2026, Epicurean Restaurant ERP Team and contributors
# For license information, please see license.txt

import frappe
from frappe import _
from frappe.model.document import Document

from restaurant_erp.services.table_service import (
    release_table,
    reserve_table_record,
    validate_table_for_reservation,
)


class TableReservation(Document):
    """Submittable table reservation DocType with overlap and capacity validation."""

    def validate(self):
        if (self.party_size or 0) < 1:
            frappe.throw(_("Party Size must be at least 1."))
        if (self.duration_minutes or 0) < 15:
            frappe.throw(_("Reservation duration must be at least 15 minutes."))
        validate_table_for_reservation(self)

    def on_submit(self):
        if self.status in ("Pending", ""):
            self.db_set("status", "Confirmed", update_modified=False)
        reserve_table_record(self.restaurant_table, self.name, status="Reserved")

    def on_update_after_submit(self):
        if self.status == "Seated":
            reserve_table_record(self.restaurant_table, self.name, status="Occupied")
        elif self.status in ("Checked Out", "Cancelled", "No-Show"):
            release_table(self.restaurant_table, reservation_name=self.name)
        elif self.status == "Confirmed":
            reserve_table_record(self.restaurant_table, self.name, status="Reserved")

    def on_cancel(self):
        self.db_set("status", "Cancelled", update_modified=False)
        release_table(self.restaurant_table, reservation_name=self.name)
