use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .alter("activities", |table| {
            table.text("changes").nullable();
        })
        .await
}
