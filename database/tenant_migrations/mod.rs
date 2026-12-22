//! Forward-only migrations for each tenant's own database, recorded in that database's `migrations` table.

#[path = "2026_12_03_000000_create_business_tables.rs"]
mod create_business_tables;
#[path = "2026_12_22_100000_create_projects_table.rs"]
mod create_projects_table;
#[path = "2026_12_12_100000_create_registers_table.rs"]
mod create_registers_table;

use laravel::db::{self, Transaction};

pub const COUNT: i64 = MIGRATIONS.len() as i64;

const MIGRATIONS: [&str; 3] = [
    "2026_12_03_000000_create_business_tables",
    "2026_12_12_100000_create_registers_table",
    "2026_12_22_100000_create_projects_table",
];

/// Run the pending tenant migrations on `connection`, returning how many ran.
pub async fn run(connection: &str) -> laravel::Result<usize> {
    let database = db::connection(connection)?;

    if !database.schema().has_table("migrations").await? {
        database
            .schema()
            .create("migrations", |table| {
                table.increments("id");
                table.string("migration");
                table.integer("batch");
            })
            .await?;
    }

    let ran: Vec<String> = db::query!(database, "SELECT migration FROM migrations")
        .select()
        .await?
        .iter()
        .map(|row| row.try_get("migration"))
        .collect::<Result<_, _>>()?;
    let batch = db::query!(database, "SELECT MAX(batch) FROM migrations")
        .scalar::<Option<i64>>()
        .await?
        .flatten()
        .unwrap_or(0)
        + 1;

    let pending: Vec<&str> = MIGRATIONS
        .into_iter()
        .filter(|name| !ran.iter().any(|ran| ran == name))
        .collect();

    for &name in &pending {
        database
            .transaction(async |tx| {
                apply(name, tx).await?;

                db::query!(tx, "INSERT INTO migrations (migration, batch) VALUES ({name}, {batch})")
                    .insert()
                    .await?;

                Ok(())
            })
            .await?;
    }

    Ok(pending.len())
}

async fn apply(name: &str, tx: &mut Transaction<'_>) -> laravel::Result<()> {
    match name {
        "2026_12_03_000000_create_business_tables" => create_business_tables::migrate(tx).await,
        "2026_12_12_100000_create_registers_table" => create_registers_table::migrate(tx).await,
        "2026_12_22_100000_create_projects_table" => create_projects_table::migrate(tx).await,
        _ => unreachable!("tenant migration `{name}` isn't listed in `apply`"),
    }
}
