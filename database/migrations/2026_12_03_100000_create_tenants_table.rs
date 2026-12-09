use laravel::db::AnyTransaction;

pub async fn migrate(tx: &mut AnyTransaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .create("tenants", |table| {
            table.id();
            table.string("name");
            table.string("slug").unique();
            table.string("phone").nullable();
            table.text("address").nullable();
            table.string("logo_path").nullable();
            table.string("brand_logo_path").nullable();
            table.text("bank_details").nullable();
            table
                .enumeration("default_template", ["minimal", "classic", "receipt"])
                .default("minimal");
            table.text("html_template").nullable();
            table.string("proforma_prefix").default("PRO");
            table.string("invoice_prefix").default("INV");
            table.enumeration("locale", ["ar", "en"]).default("ar");
            table.string("db_path").default("");
            table.timestamp("disabled_at").nullable();
            table.timestamps();
            table.string("brand_color").default("#22b573");
            table.json("modules_available").default("[]");
            table.json("modules_enabled").default("[]");
            table.json("pos_payment_methods").default("[]");
        })
        .await
}
