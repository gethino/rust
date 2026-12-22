use laravel::config::database::ConnectionConfig;
use laravel::db;
use laravel::testing::prelude::*;

#[path = "../database/tenant_migrations/2026_12_12_100000_create_registers_table.rs"]
mod create_registers_table;

#[path = "../database/tenant_migrations/2026_12_03_000000_create_business_tables.rs"]
mod create_business_tables;

#[path = "../database/tenant_migrations/2026_12_22_100000_create_projects_table.rs"]
mod create_projects_table;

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

#[laravel::test]
async fn adding_projects_keeps_invoices_with_their_items_and_payments(_app: Application) -> laravel::Result<()> {
    let path = std::env::temp_dir().join(format!("legacy-{}.sqlite", laravel::str::random(12)));
    db::manager().add_connection(
        "legacy_projects",
        ConnectionConfig::new(format!("sqlite://{}?mode=rwc", path.display())),
    );
    let database = db::connection("legacy_projects")?;
    database
        .transaction(async |tx| {
            create_business_tables::migrate(tx).await?;
            create_registers_table::migrate(tx).await
        })
        .await?;
    db::query!(
        database,
        "INSERT INTO customers (id, kind, name, phone) VALUES (1, 'person', 'Salem', '+218910000000');
         INSERT INTO invoices (id, proforma_seq, proforma_number, customer_id, customer_snapshot, issue_date,
                               total_amount, created_by_user_id)
         VALUES (1, 1, 'PRO-0001', 1, '{{}}', '2026-12-01', 9000, 1);
         INSERT INTO invoice_items (invoice_id, description, unit_id, unit_ar, unit_en, quantity, unit_price,
                                    line_total, position)
         VALUES (1, 'Banner', 1, 'قطعة', 'Piece', 1000, 9000, 9000, 0);
         INSERT INTO payments (invoice_id, amount, paid_at, method, created_by_user_id)
         VALUES (1, 4000, '2026-12-02', 'cash', 1);
         INSERT INTO expenses (title, amount, spent_at, created_by_user_id) VALUES ('Paper', 500, '2026-12-01', 1);"
    )
    .unprepared()
    .await?;

    database
        .transaction(async |tx| create_projects_table::migrate(tx).await)
        .await?;

    let rows = db::query!(
        database,
        "SELECT (SELECT total_amount FROM invoices WHERE project_id IS NULL) AS invoice,
                (SELECT SUM(line_total) FROM invoice_items) AS items,
                (SELECT SUM(amount) FROM payments) AS payments,
                (SELECT SUM(amount) FROM expenses WHERE project_id IS NULL) AS expenses"
    )
    .select()
    .await?;
    let [row] = rows.as_slice() else {
        panic!("one row of totals");
    };
    for (column, kept) in [
        ("invoice", 9000),
        ("items", 9000),
        ("payments", 4000),
        ("expenses", 500),
    ] {
        assert_eq!(row.try_get::<i64>(column)?, kept, "{column}");
    }

    let _ = std::fs::remove_file(path);

    Ok(())
}
