use laravel::db::{self, Transaction};

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .alter("users", |table| {
            table.timestamp("toured_at").nullable();
        })
        .await?;

    // People who already use the app don't need the welcome tour.
    db::query!(tx, "UPDATE users SET toured_at = created_at").update().await?;

    Ok(())
}
