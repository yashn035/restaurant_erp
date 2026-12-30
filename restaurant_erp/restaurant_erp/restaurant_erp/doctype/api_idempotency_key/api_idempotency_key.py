# Copyright (c) 2026, Epicurean Restaurant ERP Team and contributors
# For license information, please see license.txt

from frappe.model.document import Document


class APIIdempotencyKey(Document):
    """Stores idempotency keys with DB-level unique constraint to prevent duplicate writes."""

    pass
