# Copyright (c) 2026, Epicurean Restaurant ERP Team and contributors
# For license information, please see license.txt

"""Post-install hooks for Restaurant ERP."""

import frappe


def after_install():
    """Ensure baseline metadata or messages are ready after app installation."""
    frappe.logger("restaurant_erp").info(
        "Restaurant ERP installed successfully. Run `bench migrate` to sync fixtures."
    )
