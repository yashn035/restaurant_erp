frappe.ui.form.on("Purchase Order", {
    refresh(frm) {
        const is_ml = Boolean(frm.doc.custom_ml_generated);
        frm.toggle_display(
            [
                "custom_ml_severity",
                "custom_predicted_daily_usage",
                "custom_days_until_stockout",
                "custom_ml_notes",
            ],
            is_ml
        );

        if (is_ml && frm.doc.custom_ml_severity === "critical") {
            frm.dashboard.set_headline_alert(
                __("Critical ML Reorder Alert: Stockout predicted in {0} day(s).", [
                    frm.doc.custom_days_until_stockout || 0,
                ]),
                "red"
            );
        }

        frm.add_custom_button(__("Fetch ML Demand Forecast"), () => {
            const item_codes = (frm.doc.items || [])
                .map((row) => row.item_code)
                .filter(Boolean);

            frappe.call({
                method: "restaurant_erp.api.restaurant.get_ml_demand_forecast",
                args: {
                    item_codes: JSON.stringify(item_codes),
                },
                freeze: true,
                freeze_message: __("Querying FastAPI XGBoost ML Service..."),
                callback(r) {
                    const res = r.message;
                    if (!res || !res.success) {
                        frappe.msgprint({
                            title: __("ML Forecast Unavailable"),
                            indicator: "orange",
                            message: (res && res.message) || __("Could not reach ML service."),
                        });
                        return;
                    }
                    const predictions = (res.data && res.data.predictions) || [];
                    if (!predictions.length) {
                        frappe.msgprint(__("No forecast data returned for these items."));
                        return;
                    }
                    const rows = predictions
                        .map(
                            (p) => `<tr>
                                <td>${frappe.utils.escape_html(p.name || p.ingredient_id)}</td>
                                <td style="text-align:right">${p.current_stock} ${frappe.utils.escape_html(p.unit || "")}</td>
                                <td style="text-align:right">${p.predicted_daily_usage}/day</td>
                                <td style="text-align:right">${p.days_until_stockout}</td>
                                <td>${frappe.utils.escape_html((p.severity || "").toUpperCase())}</td>
                            </tr>`
                        )
                        .join("");
                    frappe.msgprint({
                        title: __("XGBoost Demand Forecast"),
                        indicator: "blue",
                        message: `<table class="table table-bordered table-condensed">
                            <thead><tr><th>Item</th><th>Stock</th><th>Pred. Usage</th><th>Days Left</th><th>Severity</th></tr></thead>
                            <tbody>${rows}</tbody>
                        </table>`,
                    });
                },
            });
        }, __("ML Forecast"));
    },
});
