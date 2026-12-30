// Sales Invoice form script — restaurant_erp
//
// Features:
//   • GST indicator badge (rate × net total)
//   • "Print Restaurant Bill" button on submitted invoices

frappe.ui.form.on("Sales Invoice", {

    refresh(frm) {

        // ── GST indicator (visible on all states) ───────────────────
        const rate = frm.doc.custom_gst_rate;
        if (rate !== undefined && rate !== null) {
            const net = frm.doc.net_total || 0;
            const gst = ((net * rate) / 100).toFixed(2);
            frm.dashboard.add_indicator(
                __("GST @ {0}% = ₹{1}", [rate, gst]),
                "blue"
            );
        }

        // ── Print Restaurant Bill button (submitted only) ───────────
        if (frm.doc.docstatus === 1) {
            frm.add_custom_button(
                __("Print Restaurant Bill"),
                () => {
                    frappe.db
                        .exists("Print Format", "Restaurant Bill")
                        .then((exists) => {
                            if (!exists) {
                                frappe.msgprint(
                                    __(
                                        "Print Format 'Restaurant Bill' is not installed yet. " +
                                        "It is created by restaurant_erp in Phase 6."
                                    )
                                );
                                return;
                            }
                            frappe.utils.print_format.print_by_name(
                                frm.doc.doctype,
                                frm.doc.name,
                                "Restaurant Bill",
                                null,   // no_letterhead
                                true    // trigger_print
                            );
                        });
                },
                __("Actions")
            );
        }
    },
});
