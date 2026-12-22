use laravel::db::{self, Transaction};

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .create("projects", |table| {
            table.id();
            table.string("name");
            table.enumeration("status", ["active", "completed"]).default("active");
            table
                .foreign_id("customer_id")
                .nullable()
                .constrained()
                .restrict_on_delete();
            table.date("starts_on").nullable();
            table.date("ends_on").nullable();
            table.text("description").nullable();
            table.big_integer("agreed_price").nullable();
            table.big_integer("created_by_user_id");
            table.timestamps();

            table.index(["status", "name"]);
        })
        .await?;

    // Written as SQL because the schema builder rebuilds a SQLite table to give it a foreign key, which it can't do
    // to invoices while their items and payments point at them. SQLite adds a nullable reference in place.
    db::query!(
        tx,
        "ALTER TABLE invoices ADD COLUMN project_id INTEGER REFERENCES projects (id) ON DELETE RESTRICT;
         ALTER TABLE expenses ADD COLUMN project_id INTEGER REFERENCES projects (id) ON DELETE RESTRICT;
         CREATE INDEX invoices_project_id_index ON invoices (project_id);
         CREATE INDEX expenses_project_id_index ON expenses (project_id);"
    )
    .unprepared()
    .await?;

    Ok(())
}
