use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .create("roles", |table| {
            table.id();
            table.foreign_id("tenant_id").constrained().cascade_on_delete();
            table.string("name");
            table.boolean("is_system").default(false);
            table.json("permissions").default("[]");
            table.timestamps();

            table.unique(["tenant_id", "name"]);
        })
        .await
}
