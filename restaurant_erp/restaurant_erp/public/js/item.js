frappe.ui.form.on("Item", {
    setup(frm) {
        // Only allow active stock items as recipe ingredients (exclude self)
        frm.set_query("ingredient_item", "custom_recipe_items", (doc) => ({
            filters: {
                is_stock_item: 1,
                disabled: 0,
                name: ["!=", doc.name || ""],
            },
        }));

        frm.set_query("source_warehouse", "custom_recipe_items", () => ({
            filters: {
                is_group: 0,
                disabled: 0,
            },
        }));
    },

    refresh(frm) {
        toggle_recipe_sections(frm);
        recalculate_recipe_total(frm);
    },

    custom_is_menu_item(frm) {
        toggle_recipe_sections(frm);
        if (frm.doc.custom_is_menu_item && !frm.doc.custom_prep_time_minutes) {
            frm.set_value("custom_prep_time_minutes", 15);
        }
    },

    validate(frm) {
        if (!frm.doc.custom_is_menu_item) {
            return;
        }
        const rows = frm.doc.custom_recipe_items || [];
        const seen = new Set();
        for (const row of rows) {
            if (!row.ingredient_item) {
                frappe.throw(__("Ingredient Item is required in every Recipe row."));
            }
            if ((flt(row.qty_required) || 0) <= 0) {
                frappe.throw(
                    __("Qty Per Unit must be greater than zero for {0}.", [row.ingredient_item])
                );
            }
            if (seen.has(row.ingredient_item)) {
                frappe.msgprint({
                    title: __("Duplicate Ingredient"),
                    indicator: "orange",
                    message: __(
                        "Ingredient {0} appears more than once in the recipe. Consider consolidating it.",
                        [row.ingredient_item]
                    ),
                });
            }
            seen.add(row.ingredient_item);
        }
        recalculate_recipe_total(frm);
    },
});

frappe.ui.form.on("Recipe Item", {
    ingredient_item(frm, cdt, cdn) {
        const row = frappe.get_doc(cdt, cdn);
        if (!row.ingredient_item) {
            return;
        }
        frappe.call({
            method: "frappe.client.get_value",
            args: {
                doctype: "Item",
                filters: { name: row.ingredient_item },
                fieldname: ["item_name", "stock_uom"],
            },
            callback(r) {
                if (r.message) {
                    frappe.model.set_value(cdt, cdn, "ingredient_name", r.message.item_name);
                    frappe.model.set_value(cdt, cdn, "uom", r.message.stock_uom);
                }
            },
        });
    },

    qty_required(frm) {
        recalculate_recipe_total(frm);
    },

    custom_recipe_items_remove(frm) {
        recalculate_recipe_total(frm);
    },
});

function toggle_recipe_sections(frm) {
    const is_menu = Boolean(frm.doc.custom_is_menu_item);
    frm.toggle_display(
        [
            "custom_dietary_type",
            "custom_prep_time_minutes",
            "custom_recipe_section",
            "custom_recipe_items",
            "custom_total_recipe_qty",
        ],
        is_menu
    );
}

function recalculate_recipe_total(frm) {
    const rows = frm.doc.custom_recipe_items || [];
    const total = rows.reduce((sum, row) => sum + (flt(row.qty_required) || 0), 0);
    if (flt(frm.doc.custom_total_recipe_qty, 4) !== flt(total, 4)) {
        frm.set_value("custom_total_recipe_qty", flt(total, 4));
    }
}
