use laravel::db::{self, Transaction};

/// Projects stay hidden until a company turns the module on; then its accountants manage them and its staff see them.
pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    db::query!(
        tx,
        "UPDATE roles SET permissions = json_insert(permissions, '$[#]', 'projects.view') \
         WHERE is_system = 1 AND name IN ('Accountant', 'Staff') AND permissions NOT LIKE '%projects.view%'"
    )
    .update()
    .await?;
    db::query!(
        tx,
        "UPDATE roles SET permissions = json_insert(permissions, '$[#]', 'projects.manage') \
         WHERE is_system = 1 AND name = 'Accountant' AND permissions NOT LIKE '%projects.manage%'"
    )
    .update()
    .await?;

    Ok(())
}
