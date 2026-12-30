frappe.ui.form.on("Sales Order", {
    setup(frm) {
        frm.set_query("custom_restaurant_table", () => ({
            filters: {
                is_active: 1,
                status: ["in", ["Available", "Reserved"]],
            },
        }));

        frm.set_query("custom_table_reservation", (doc) => {
            const filters = {
                docstatus: 1,
                status: ["in", ["Confirmed", "Seated"]],
            };
            if (doc.custom_restaurant_table) {
                filters.restaurant_table = doc.custom_restaurant_table;
            }
            return { filters };
        });
    },

    refresh(frm) {
        toggle_service_fields(frm);

        if (frm.doc.docstatus === 0 && (frm.doc.items || []).length > 0) {
            frm.add_custom_button(__("Check Recipe Stock"), () => {
                preview_recipe_stock(frm);
            }, __("Restaurant"));
        }

        if (frm.doc.custom_restaurant_table) {
            frm.add_custom_button(__("Check Table Status"), () => {
                check_table_slot(frm, true);
            }, __("Restaurant"));
        }
    },

    custom_service_type(frm) {
        toggle_service_fields(frm);
        if (!["Dine-In", "QR Order"].includes(frm.doc.custom_service_type)) {
            frm.set_value("custom_restaurant_table", "");
            frm.set_value("custom_table_reservation", "");
        }
    },

    custom_restaurant_table(frm) {
        if (!frm.doc.custom_restaurant_table) {
            return;
        }
        // Populate default kitchen warehouse from table when not already selected
        frappe.call({
            method: "frappe.client.get_value",
            args: {
                doctype: "Restaurant Table",
                filters: { name: frm.doc.custom_restaurant_table },
                fieldname: ["default_warehouse", "seating_capacity", "status"],
            },
            callback(r) {
                if (r.message) {
                    if (r.message.default_warehouse && !frm.doc.set_warehouse) {
                        frm.set_value("set_warehouse", r.message.default_warehouse);
                    }
                    if (
                        frm.doc.custom_guest_count &&
                        r.message.seating_capacity &&
                        cint(frm.doc.custom_guest_count) > cint(r.message.seating_capacity)
                    ) {
                        frappe.msgprint({
                            title: __("Capacity Warning"),
                            indicator: "orange",
                            message: __(
                                "Guest count ({0}) exceeds Table {1} capacity ({2}).",
                                [frm.doc.custom_guest_count, frm.doc.custom_restaurant_table, r.message.seating_capacity]
                            ),
                        });
                    }
                }
            },
        });
        check_table_slot(frm, false);
    },

    custom_table_reservation(frm) {
        if (!frm.doc.custom_table_reservation) {
            return;
        }
        frappe.call({
            method: "frappe.client.get_value",
            args: {
                doctype: "Table Reservation",
                filters: { name: frm.doc.custom_table_reservation },
                fieldname: [
                    "restaurant_table",
                    "party_size",
                    "reservation_datetime",
                    "phone",
                    "customer",
                ],
            },
            callback(r) {
                if (r.message) {
                    if (r.message.restaurant_table) {
                        frm.set_value("custom_restaurant_table", r.message.restaurant_table);
                    }
                    if (r.message.party_size) {
                        frm.set_value("custom_guest_count", r.message.party_size);
                    }
                    if (r.message.reservation_datetime) {
                        frm.set_value("custom_reservation_datetime", r.message.reservation_datetime);
                    }
                    if (r.message.phone && !frm.doc.custom_customer_phone) {
                        frm.set_value("custom_customer_phone", r.message.phone);
                    }
                    if (r.message.customer && !frm.doc.customer) {
                        frm.set_value("customer", r.message.customer);
                    }
                }
            },
        });
    },

    custom_reservation_datetime(frm) {
        if (frm.doc.custom_restaurant_table) {
            check_table_slot(frm, false);
        }
    },

    validate(frm) {
        const needs_table = ["Dine-In", "QR Order"].includes(frm.doc.custom_service_type);
        if (needs_table && !frm.doc.custom_restaurant_table) {
            frappe.throw(__("Please select a Restaurant Table for {0} orders.", [frm.doc.custom_service_type]));
        }
    },
});

frappe.ui.form.on("Sales Order Item", {
    qty(frm, cdt, cdn) {
        const row = frappe.get_doc(cdt, cdn);
        if (flt(row.qty) < 0) {
            frappe.model.set_value(cdt, cdn, "qty", 1);
            frappe.msgprint(__("Item quantity cannot be negative."));
        }
    },
});

function toggle_service_fields(frm) {
    const is_dine_in = ["Dine-In", "QR Order"].includes(frm.doc.custom_service_type);
    frm.toggle_display(["custom_restaurant_table", "custom_guest_count"], is_dine_in);
    frm.toggle_reqd("custom_restaurant_table", is_dine_in);
    frm.toggle_display("custom_table_reservation", frm.doc.custom_service_type === "Dine-In");
}

function check_table_slot(frm, show_available_msg) {
    if (!frm.doc.custom_restaurant_table) {
        return;
    }
    frappe.call({
        method: "restaurant_erp.api.restaurant.check_table_availability",
        args: {
            table_number: frm.doc.custom_restaurant_table,
            reservation_datetime: frm.doc.custom_reservation_datetime || "",
            exclude_reservation: frm.doc.custom_table_reservation || "",
            exclude_sales_order: frm.doc.name || "",
        },
        callback(r) {
            const data = r.message && r.message.data;
            if (!data) {
                return;
            }
            if (!data.available) {
                frappe.msgprint({
                    title: __("Table Conflict"),
                    indicator: "red",
                    message: data.reason || __("Table is currently unavailable."),
                });
            } else if (show_available_msg) {
                frappe.msgprint({
                    title: __("Table Available"),
                    indicator: "green",
                    message: __("Table {0} is available for this order.", [frm.doc.custom_restaurant_table]),
                });
            }
        },
    });
}

function preview_recipe_stock(frm) {
    const items = (frm.doc.items || [])
        .filter((r) => r.item_code && flt(r.qty) > 0)
        .map((r) => ({
            item_code: r.item_code,
            qty: flt(r.qty),
            warehouse: r.warehouse || frm.doc.set_warehouse || "",
        }));

    if (!items.length) {
        frappe.msgprint(__("Add at least one item before checking recipe stock."));
        return;
    }

    frappe.call({
        method: "restaurant_erp.api.restaurant.check_recipe_stock",
        args: {
            items: JSON.stringify(items),
            default_warehouse: frm.doc.set_warehouse || "",
            table_number: frm.doc.custom_restaurant_table || "",
            company: frm.doc.company || "",
        },
        callback(r) {
            const data = r.message && r.message.data;
            if (!data) {
                return;
            }
            if (!(data.requirements || []).length) {
                frappe.msgprint(__("No recipe ingredients linked to the selected items."));
                return;
            }

            const rows_html = data.requirements
                .map((req) => {
                    const color = req.is_available ? "green" : "red";
                    const label = req.is_available ? "OK" : `SHORT (${req.shortage_qty})`;
                    return `<tr>
                        <td>${frappe.utils.escape_html(req.ingredient_name || req.item_code)}</td>
                        <td>${frappe.utils.escape_html(req.warehouse || "")}</td>
                        <td style="text-align:right">${req.required_qty} ${frappe.utils.escape_html(req.uom || "")}</td>
                        <td style="text-align:right">${req.available_qty} ${frappe.utils.escape_html(req.uom || "")}</td>
                        <td style="color:${color};font-weight:bold">${label}</td>
                    </tr>`;
                })
                .join("");

            frappe.msgprint({
                title: data.sufficient
                    ? __("Recipe Stock Sufficient")
                    : __("Insufficient Recipe Stock"),
                indicator: data.sufficient ? "green" : "red",
                message: `<table class="table table-bordered table-condensed">
                    <thead><tr><th>Ingredient</th><th>Warehouse</th><th>Required</th><th>Available</th><th>Status</th></tr></thead>
                    <tbody>${rows_html}</tbody>
                </table>`,
            });
        },
    });
}
