use laravel::db::{self, Transaction};

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .alter("tenants", |table| {
            table
                .enumeration("register_count_mode", ["total", "denominations"])
                .default("total");
        })
        .await?;

    // Accountants already close the day's books, so they may also close any cashier's register.
    db::query!(
        tx,
        "UPDATE roles SET permissions = json_insert(permissions, '$[#]', 'registers.manage') \
         WHERE is_system = 1 AND name = 'Accountant' AND permissions NOT LIKE '%registers.manage%'"
    )
    .update()
    .await?;

    Ok(())
}
