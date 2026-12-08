use laravel::db::AnyTransaction;

pub async fn migrate(tx: &mut AnyTransaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .create("activities", |table| {
            table.id();
            table.foreign_id("tenant_id").nullable();
            table.foreign_id("user_id").nullable();
            table.foreign_id("impersonator_id").nullable();
            table.string("action");
            table.string("subject_type").nullable();
            table.foreign_id("subject_id").nullable();
            table.string("subject_label").nullable();
            table.string("detail").nullable();
            table.string("ip").nullable();
            table.timestamp("created_at");

            table.index(["tenant_id", "id"]);
            table.index(["user_id", "id"]);
        })
        .await
}
