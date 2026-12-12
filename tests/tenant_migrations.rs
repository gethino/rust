use laravel::config::database::ConnectionConfig;
use laravel::db;
use laravel::testing::prelude::*;

#[path = "../database/tenant_migrations/2026_12_12_100000_create_registers_table.rs"]
mod create_registers_table;

#[laravel::test]
async fn adding_registers_keeps_the_payments_a_company_already_has(_app: Application) -> laravel::Result<()> {
    let path = std::env::temp_dir().join(format!("legacy-{}.sqlite", laravel::str::random(12)));
    db::manager().add_connection(
        "legacy_tenant",
        ConnectionConfig::new(format!("sqlite://{}?mode=rwc", path.display())),
    );
    let database = db::connection("legacy_tenant")?;
    db::query!(
        database,
        "CREATE TABLE payments (id INTEGER PRIMARY KEY AUTOINCREMENT, amount INTEGER NOT NULL)"
    )
    .insert()
    .await?;
    db::query!(database, "INSERT INTO payments (amount) VALUES (7000)")
        .insert()
        .await?;

    database
        .transaction(async |tx| create_registers_table::migrate(tx).await)
        .await?;

    let rows = db::query!(database, "SELECT amount, register_id FROM payments")
        .select()
        .await?;
    let [row] = rows.as_slice() else {
        panic!("the existing payment should still be there");
    };
    assert_eq!(row.try_get::<i64>("amount")?, 7000);
    assert_eq!(row.try_get::<Option<i64>>("register_id")?, None);

    let _ = std::fs::remove_file(path);

    Ok(())
}
