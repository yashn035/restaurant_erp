# Copyright (c) 2026, Epicurean Restaurant ERP Team and contributors
# For license information, please see license.txt

import frappe
from frappe import _
from frappe.model.document import Document


class RestaurantTable(Document):
    """Master DocType representing a physical dining table in the restaurant."""

    def validate(self):
        self.table_number = (self.table_number or "").strip()
        if not self.table_number:
            frappe.throw(_("Table Number is mandatory."))

        if (self.seating_capacity or 0) < 1:
            frappe.throw(_("Seating Capacity must be at least 1."))

        if not self.table_name:
            self.table_name = f"Table {self.table_number}"

        # Clear stale occupancy references when table is marked Available or Maintenance
        if self.status in ("Available", "Maintenance"):
            self.current_sales_order = None
            self.current_reservation = None
