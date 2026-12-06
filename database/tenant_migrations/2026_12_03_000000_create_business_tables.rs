use laravel::db::AnyTransaction;

pub async fn migrate(tx: &mut AnyTransaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .create("customers", |table| {
            table.id();
            table.enumeration("kind", ["company", "person", "person_in_company"]);
            table.string("company_name").nullable();
            table.string("name");
            table.string("phone");
            table.string("email").nullable();
            table.text("address").nullable();
            table.timestamp("archived_at").nullable();
            table.timestamps();
            table.text("location").nullable();

            table.index(["archived_at", "name"]);
            table.index("phone");
        })
        .await?;

    tx.schema()
        .create("products", |table| {
            table.id();
            table.string("name");
            table.string("category").nullable();
            table
                .enumeration("product_type", ["product", "service"])
                .default("product");
            table
                .enumeration(
                    "scale",
                    [
                        "piece", "box", "kg", "ton", "meter", "m2", "m3", "liter", "hour", "day", "month",
                    ],
                )
                .default("piece");
            table.big_integer("default_price").default(0);
            table.boolean("is_active").default(true);
            table.timestamps();

            table.index(["is_active", "name"]);
        })
        .await?;

    tx.schema()
        .create("invoices", |table| {
            table.id();
            table.big_integer("proforma_seq").unique();
            table.string("proforma_number").unique();
            table.big_integer("invoice_seq").nullable().unique();
            table.string("invoice_number").nullable().unique();
            table.foreign_id("customer_id").constrained().restrict_on_delete();
            table.json("customer_snapshot");
            table
                .enumeration("status", ["proforma", "final", "paid", "cancelled"])
                .default("proforma");
            table.date("issue_date");
            table.date("due_date").nullable();
            table.big_integer("discount_amount").default(0);
            table.big_integer("total_amount").default(0);
            table.big_integer("amount_paid").default(0);
            table.text("notes").nullable();
            table.big_integer("created_by_user_id");
            table.timestamp("finalized_at").nullable();
            table.timestamp("cancelled_at").nullable();
            table.timestamps();

            table.index(["customer_id", "status"]);
            table.index("status");
            table.index("issue_date");
        })
        .await?;

    tx.schema()
        .create("invoice_items", |table| {
            table.id();
            table.foreign_id("invoice_id").constrained().cascade_on_delete();
            table
                .foreign_id("product_id")
                .nullable()
                .references("products")
                .null_on_delete();
            table.string("description");
            table.string("scale");
            table.big_integer("quantity");
            table.big_integer("unit_price");
            table.big_integer("line_total");
            table.integer("position");
            table.timestamps();

            table.index(["invoice_id", "position"]);
        })
        .await?;

    tx.schema()
        .create("payments", |table| {
            table.id();
            table.foreign_id("invoice_id").constrained().restrict_on_delete();
            table.big_integer("amount");
            table.date("paid_at");
            table.enumeration("method", ["cash", "bank_transfer", "cheque", "card"]);
            table.string("reference").nullable();
            table.big_integer("created_by_user_id");
            table.timestamp("reversed_at").nullable();
            table.big_integer("reversed_by_user_id").nullable();
            table.timestamps();

            table.index(["invoice_id", "paid_at"]);
        })
        .await?;

    tx.schema()
        .create("exports", |table| {
            table.id();
            table.big_integer("user_id");
            table.foreign_id("customer_id").constrained().restrict_on_delete();
            table.enumeration("format", ["zip", "pdf"]);
            table.enumeration("template", ["minimal", "classic", "receipt"]);
            table
                .enumeration("status", ["pending", "ready", "failed"])
                .default("pending");
            table.string("status_filter");
            table.integer("invoice_count").default(0);
            table.string("path").nullable();
            table.text("error").nullable();
            table.timestamp("expires_at");
            table.timestamps();

            table.index(["user_id", "customer_id"]);
            table.index("expires_at");
        })
        .await?;

    tx.schema()
        .create("expenses", |table| {
            table.id();
            table.string("title");
            table.string("category").nullable();
            table.big_integer("amount");
            table.date("spent_at");
            table.text("notes").nullable();
            table.string("receipt_path").nullable();
            table.big_integer("created_by_user_id");
            table.timestamps();

            table.index("spent_at");
        })
        .await
}
