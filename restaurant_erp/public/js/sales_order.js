// Sales Order form script — restaurant_erp
//
// Features:
//   • "Check Recipe Stock" button  (Draft Customer orders)
//   • "Free Table" button          (Submitted orders whose table is still occupied)
//   • Table-picker filtered to free tables (new SO) / free + own table (edit)
//   • Occupancy warning + capacity hint when a table is chosen

frappe.ui.form.on("Sales Order", {

    // ─────────────────────────────────────────────────────────────────
    // setup — restrict the table picker at query time
    // ─────────────────────────────────────────────────────────────────
    setup(frm) {
        frm.set_query("custom_table_number", () => {
            // While editing an existing SO, include its own table even
            // if it's now marked occupied (is_occupied=1, current_order=<this SO>).
            if (frm.doc.name) {
                return {
                    or_filters: [
                        ["is_occupied", "=", 0],
                        ["current_order", "=", frm.doc.name],
                    ],
                };
            }
            // New SO: only free tables
            return { filters: { is_occupied: 0 } };
        });
    },

    // ─────────────────────────────────────────────────────────────────
    // refresh — add contextual buttons
    // ─────────────────────────────────────────────────────────────────
    refresh(frm) {

        // ── Button 1: Check Recipe Stock (Draft + Customer order) ────
        if (
            frm.doc.docstatus === 0 &&
            frm.doc.custom_order_type === "Customer"
        ) {
            frm.add_custom_button(
                __("Check Recipe Stock"),
                () => {
                    frappe.call({
                        method: "restaurant_erp.api.check_stock",
                        args: { sales_order_name: frm.doc.name },
                        freeze: true,
                        freeze_message: __("Checking recipe stock…"),
                        callback: (r) => {
                            const msg =
                                (r && r.message) || __("No response from server.");
                            const is_ok = msg === __("All stock OK");
                            frappe.msgprint({
                                title: __("Stock Check Result"),
                                indicator: is_ok ? "green" : "orange",
                                message:
                                    '<pre class="mb-0" style="white-space:pre-wrap">' +
                                    frappe.utils.escape_html(msg) +
                                    "</pre>",
                            });
                        },
                    });
                },
                __("Actions")
            );
        }

        // ── Button 2: Free Table (Submitted + table still occupied) ──
        if (
            frm.doc.docstatus === 1 &&
            frm.doc.custom_table_number &&
            frm.doc.status !== "Closed"
        ) {
            frappe.db
                .get_value(
                    "Restaurant Table",
                    frm.doc.custom_table_number,
                    "is_occupied"
                )
                .then((r) => {
                    const occupied = r && r.message && r.message.is_occupied;
                    if (!occupied) return;

                    frm.add_custom_button(
                        __("Free Table {0}", [frm.doc.custom_table_number]),
                        () => {
                            frappe.confirm(
                                __(
                                    "Free table {0} and clear its current order?",
                                    [frm.doc.custom_table_number]
                                ),
                                () => {
                                    frappe.call({
                                        method: "restaurant_erp.api.free_table_api",
                                        args: {
                                            table_number: frm.doc.custom_table_number,
                                        },
                                        callback: () => {
                                            frappe.show_alert({
                                                message: __("Table freed."),
                                                indicator: "green",
                                            });
                                            frm.reload_doc();
                                        },
                                    });
                                }
                            );
                        },
                        __("Actions")
                    );
                });
        }
    },

    // ─────────────────────────────────────────────────────────────────
    // custom_table_number — occupancy warning + capacity hint
    // ─────────────────────────────────────────────────────────────────
    custom_table_number(frm) {
        if (!frm.doc.custom_table_number) return;

        frappe.db
            .get_value("Restaurant Table", frm.doc.custom_table_number, [
                "is_occupied",
                "current_order",
                "capacity",
            ])
            .then((r) => {
                const data = (r && r.message) || {};

                if (data.is_occupied && data.current_order !== frm.doc.name) {
                    frappe.show_alert(
                        {
                            message: __(
                                "⚠ Table {0} is already occupied by {1}",
                                [
                                    frm.doc.custom_table_number,
                                    data.current_order || "another order",
                                ]
                            ),
                            indicator: "orange",
                        },
                        6
                    );
                } else if (data.capacity) {
                    frappe.show_alert(
                        {
                            message: __("Table {0} seats {1}", [
                                frm.doc.custom_table_number,
                                data.capacity,
                            ]),
                            indicator: "blue",
                        },
                        3
                    );
                }
            });
    },
});
