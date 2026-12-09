use laravel::db::AnyTransaction;

pub async fn migrate(tx: &mut AnyTransaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .create("waitlist_entries", |table| {
            table.id();
            table.string("name");
            table.string("phone").unique();
            table.string("business").nullable();
            table.enumeration("locale", ["ar", "en"]).default("ar");
            table.timestamp("created_at");
        })
        .await
}
