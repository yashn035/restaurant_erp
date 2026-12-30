frappe.ui.form.on("Stock Entry", {
    refresh(frm) {
        const is_auto = Boolean(frm.doc.custom_auto_generated);
        frm.toggle_display(
            [
                "custom_source_sales_order",
                "custom_source_sales_invoice",
                "custom_restaurant_table",
            ],
            is_auto || Boolean(frm.doc.custom_source_sales_order || frm.doc.custom_source_sales_invoice)
        );

        if (is_auto && frm.doc.docstatus === 1) {
            frm.dashboard.set_headline_alert(
                __("Auto-generated Material Issue for Restaurant ERP recipe deduction. Cancel the originating Sales Invoice/Order to reverse safely."),
                "blue"
            );
        }
    },
});
