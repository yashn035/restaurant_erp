frappe.ui.form.on("Restaurant Table", {
    refresh(frm) {
        // Color-coded status indicator
        const indicator_map = {
            Available: "green",
            Reserved: "orange",
            Occupied: "red",
            Maintenance: "gray",
        };
        if (frm.doc.status && indicator_map[frm.doc.status]) {
            frm.page.set_indicator(frm.doc.status, indicator_map[frm.doc.status]);
        }

        // Action button to release an occupied or reserved table safely
        if (!frm.is_new() && ["Reserved", "Occupied"].includes(frm.doc.status)) {
            frm.add_custom_button(__("Mark Available"), () => {
                frappe.confirm(
                    __("Release table {0} and clear current occupancy links?", [frm.doc.table_number]),
                    () => {
                        frm.set_value("status", "Available");
                        frm.set_value("current_sales_order", "");
                        frm.set_value("current_reservation", "");
                        frm.save();
                    }
                );
            }, __("Actions"));
        }

        // Live availability check button
        if (!frm.is_new()) {
            frm.add_custom_button(__("Check Schedule"), () => {
                frappe.call({
                    method: "restaurant_erp.api.restaurant.check_table_availability",
                    args: {
                        table_number: frm.doc.table_number,
                    },
                    callback(r) {
                        if (r.message && r.message.data) {
                            const info = r.message.data;
                            frappe.msgprint({
                                title: __("Table {0} Availability", [frm.doc.table_number]),
                                indicator: info.available ? "green" : "orange",
                                message: info.available
                                    ? __("Table is currently available.")
                                    : __("Conflict detected: {0}", [info.reason || "Table is occupied"]),
                            });
                        }
                    },
                });
            }, __("Actions"));
        }
    },
});
