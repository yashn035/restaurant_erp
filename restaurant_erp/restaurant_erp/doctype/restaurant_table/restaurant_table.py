"""Controller for the Restaurant Table DocType."""

import frappe
from frappe import _
from frappe.model.document import Document


class RestaurantTable(Document):
    """Represents a physical dining table and tracks live occupancy."""

    def validate(self):
        """Ensure table capacity is a positive integer."""
        if self.capacity is not None and self.capacity < 1:
            frappe.throw(_("Table capacity must be at least 1."))
