frappe.ui.form.on("Table Reservation", {
    setup(frm) {
        frm.set_query("restaurant_table", () => ({
            filters: {
                is_active: 1,
                status: ["!=", "Maintenance"],
            },
        }));
    },

    refresh(frm) {
        if (frm.doc.docstatus === 1 && frm.doc.status === "Confirmed") {
            frm.add_custom_button(__("Mark Seated"), () => {
                frm.set_value("status", "Seated");
                frm.save("Update");
            }, __("Actions"));
        }

        if (frm.doc.docstatus === 1 && ["Confirmed", "Seated"].includes(frm.doc.status)) {
            frm.add_custom_button(__("Check Out"), () => {
                frappe.confirm(
                    __("Check out guest and release Table {0}?", [frm.doc.restaurant_table]),
                    () => {
                        frm.set_value("status", "Checked Out");
                        frm.save("Update");
                    }
                );
            }, __("Actions"));
        }
    },

    restaurant_table(frm) {
        check_slot(frm);
    },

    reservation_datetime(frm) {
        check_slot(frm);
    },

    duration_minutes(frm) {
        check_slot(frm);
    },
});

function check_slot(frm) {
    if (!frm.doc.restaurant_table || !frm.doc.reservation_datetime) {
        return;
    }
    frappe.call({
        method: "restaurant_erp.api.restaurant.check_table_availability",
        args: {
            table_number: frm.doc.restaurant_table,
            reservation_datetime: frm.doc.reservation_datetime,
            duration_minutes: frm.doc.duration_minutes || 90,
            exclude_reservation: frm.doc.name,
        },
        callback(r) {
            if (r.message && r.message.data && !r.message.data.available) {
                frappe.msgprint({
                    title: __("Table Conflict Detected"),
                    indicator: "red",
                    message: r.message.data.reason || __("Selected table is not available for this slot."),
                });
            }
        },
    });
}
