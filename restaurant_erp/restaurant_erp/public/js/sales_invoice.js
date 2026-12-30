frappe.ui.form.on("Sales Invoice", {
    setup(frm) {
        frm.set_query("custom_restaurant_table", () => ({
            filters: {
                is_active: 1,
            },
        }));
    },

    refresh(frm) {
        const is_dine_in = ["Dine-In", "QR Order"].includes(frm.doc.custom_service_type);
        frm.toggle_display("custom_restaurant_table", is_dine_in);

        if (!frm.is_new() && frm.doc.docstatus === 1) {
            frm.add_custom_button(__("Print 80mm Receipt"), () => {
                const url = frappe.urllib.get_full_url(
                    `/printview?doctype=Sales%20Invoice&name=${encodeURIComponent(frm.doc.name)}` +
                        `&format=${encodeURIComponent("Restaurant Thermal Receipt")}&no_letterhead=1`
                );
                window.open(url, "_blank");
            }, __("Restaurant"));
        }

        if (frm.doc.custom_material_issue_entry) {
            frm.add_custom_button(__("View Ingredient Stock Entry"), () => {
                frappe.set_route("Form", "Stock Entry", frm.doc.custom_material_issue_entry);
            }, __("Restaurant"));
        }
    },

    custom_service_type(frm) {
        const is_dine_in = ["Dine-In", "QR Order"].includes(frm.doc.custom_service_type);
        frm.toggle_display("custom_restaurant_table", is_dine_in);
        if (!is_dine_in && frm.doc.custom_restaurant_table) {
            frm.set_value("custom_restaurant_table", "");
        }
    },

    update_stock(frm) {
        if (frm.doc.update_stock && frm.doc.custom_auto_deduct_ingredients) {
            frappe.msgprint({
                title: __("Stock Deduction Notice"),
                indicator: "blue",
                message: __(
                    "'Update Stock' is enabled on this Sales Invoice, so auto recipe Material Issue will be skipped to prevent duplicate deductions."
                ),
            });
        }
    },
});
