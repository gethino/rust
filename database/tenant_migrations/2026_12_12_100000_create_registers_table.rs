use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .create("registers", |table| {
            table.id();
            table.big_integer("cashier_user_id");
            table.timestamp("opened_at");
            table.date("opened_on");
            table.big_integer("opening_float").default(0);
            table.timestamp("closed_at").nullable();
            table.big_integer("closed_by_user_id").nullable();
            table.big_integer("expected_cash").nullable();
            table.big_integer("counted_cash").nullable();
            table.json("totals").nullable();
            table.json("count_breakdown").nullable();
            table.text("note").nullable();
            table.timestamps();

            table.index(["opened_on", "cashier_user_id"]);
        })
        .await?;

    laravel::db::query!(
        tx,
        "CREATE UNIQUE INDEX registers_one_open_per_cashier ON registers (cashier_user_id) WHERE closed_at IS NULL"
    )
    .insert()
    .await?;

    tx.schema()
        .alter("payments", |table| {
            table
                .foreign_id("register_id")
                .nullable()
                .constrained()
                .restrict_on_delete();
        })
        .await
}
