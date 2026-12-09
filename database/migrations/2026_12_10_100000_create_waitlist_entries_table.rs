use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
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
