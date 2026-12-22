use app::http::handlers::expenses::MAX_RECEIPT_PIXELS;
use app::models::{Expense, OWNER, Permission};
use app::testing::{in_tenant, member_of_new_tenant, member_with};
use laravel::http::client::Attachment;
use laravel::model::create;
use laravel::storage;
use laravel::testing::prelude::*;
use laravel::time::Timestamp;
use laravel::time::civil::date;

const PDF: &[u8] = b"%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF\n";

fn expense_form<'a>(amount: &'a str, spent_at: &'a str) -> [(&'static str, &'a str); 5] {
    [
        ("title", "Office rent"),
        ("category", "  Rent "),
        ("amount", amount),
        ("spent_at", spent_at),
        ("notes", ""),
    ]
}

#[laravel::test]
async fn owners_record_expenses_in_dirhams(app: Application) -> laravel::Result<()> {
    app.travel_to("2026-11-20T10:00:00Z".parse::<Timestamp>().unwrap());
    let (tenant, owner) = member_of_new_tenant(OWNER).await?;

    app.post("/expenses")
        .acting_as(&owner)
        .form(expense_form("1250.5", "2026-11-20"))
        .await
        .assert_redirect();

    let expense = in_tenant(&tenant, || Expense::query().first_or_fail()).await?;
    assert_eq!(expense.amount, 1_250_500);
    assert_eq!(expense.category.as_deref(), Some("Rent"));
    assert_eq!(expense.notes, None);
    assert_eq!(expense.spent_at, date(2026, 11, 20));
    assert_eq!(expense.created_by_user_id, owner.id);
    assert_eq!(expense.receipt_path, None);

    app.put(format!("/expenses/{}", expense.id))
        .acting_as(&owner)
        .form([
            ("title", "Rent"),
            ("category", ""),
            ("amount", "900"),
            ("spent_at", "2026-11-01"),
            ("notes", "November"),
        ])
        .await
        .assert_redirect();

    let expense = in_tenant(&tenant, || Expense::find_or_fail(expense.id)).await?;
    assert_eq!(expense.title, "Rent");
    assert_eq!(expense.category, None);
    assert_eq!(expense.amount, 900_000);
    assert_eq!(expense.notes.as_deref(), Some("November"));

    app.get("/expenses?month=all")
        .acting_as(&owner)
        .await
        .assert_inertia()
        .equals("expenses.data.0.amount", 900_000)
        .equals("expenses.data.0.receipt", serde_json::Value::Null)
        .equals("today", "2026-11-20");

    app.delete(format!("/expenses/{}", expense.id))
        .acting_as(&owner)
        .await
        .assert_redirect_to("/expenses");
    assert!(in_tenant(&tenant, || Expense::find(expense.id)).await?.is_none());

    Ok(())
}

#[laravel::test]
async fn expenses_need_a_title_a_positive_amount_and_a_past_date(app: Application) -> laravel::Result<()> {
    // 00:30 on November 21 in Tripoli, still November 20 in UTC.
    app.travel_to("2026-11-20T22:30:00Z".parse::<Timestamp>().unwrap());
    let (_, owner) = member_of_new_tenant(OWNER).await?;

    app.post("/expenses")
        .acting_as(&owner)
        .form([("title", ""), ("amount", "0"), ("spent_at", "2026-11-22")])
        .await
        .assert_invalid_messages(&[
            ("title", "required"),
            ("amount", "not_positive"),
            ("spent_at", "future_date"),
        ]);

    for amount in ["abc", "1.2345", "2000000000"] {
        app.post("/expenses")
            .acting_as(&owner)
            .form(expense_form(amount, "2026-11-21"))
            .await
            .assert_invalid(&["amount"]);
    }

    app.post("/expenses")
        .acting_as(&owner)
        .form(expense_form("10", "2026-11-21"))
        .await
        .assert_redirect();

    Ok(())
}

#[laravel::test]
async fn viewers_list_expenses_but_only_managers_change_them(app: Application) -> laravel::Result<()> {
    let (tenant, _) = member_of_new_tenant(OWNER).await?;
    let viewer = member_with(&tenant, &[Permission::ExpensesView]).await?;
    let outsider = member_with(&tenant, &[]).await?;
    let expense = in_tenant(&tenant, || Expense::factory().create()).await?;

    app.get("/expenses")
        .acting_as(&viewer)
        .await
        .assert_inertia()
        .component("expenses/Index")
        .equals("can_manage", false);
    app.get("/expenses").acting_as(&outsider).await.assert_forbidden();

    app.post("/expenses")
        .acting_as(&viewer)
        .form(expense_form("10", "2026-01-01"))
        .await
        .assert_forbidden();
    app.put(format!("/expenses/{}", expense.id))
        .acting_as(&viewer)
        .form(expense_form("10", "2026-01-01"))
        .await
        .assert_forbidden();
    app.delete(format!("/expenses/{}", expense.id))
        .acting_as(&viewer)
        .await
        .assert_forbidden();

    assert_eq!(in_tenant(&tenant, || Expense::query().count()).await?, 1);

    Ok(())
}

#[laravel::test]
async fn the_list_filters_by_month_category_and_text_and_totals_every_page(app: Application) -> laravel::Result<()> {
    app.travel_to("2026-11-20T10:00:00Z".parse::<Timestamp>().unwrap());
    let (tenant, owner) = member_of_new_tenant(OWNER).await?;
    in_tenant(&tenant, || async {
        Expense::factory()
            .count(23)
            .state(|expense, _| expense.amount(1_000).category("Fuel").spent_at(date(2026, 11, 3)))
            .create()
            .await?;
        create!(Expense::factory() { title: "Rent", amount: 500_000, spent_at: date(2026, 11, 1), category: "Rent" })
            .await?;
        create!(Expense::factory() { title: "Paper", notes: "for the printer", amount: 7_000, spent_at: date(2026, 11, 30) })
            .await?;
        create!(Expense::factory() { title: "October rent", amount: 500_000, spent_at: date(2026, 10, 31), category: "Rent" })
            .await?;
        Ok::<_, laravel::Error>(())
    })
    .await?;

    app.get("/expenses")
        .acting_as(&owner)
        .await
        .assert_inertia()
        .equals(
            "filters",
            json!({ "month": "2026-11", "category": "", "project": null, "q": "", "sort": null, "dir": null }),
        )
        .equals("expenses.total", 25)
        .has_count("expenses.data", 20)
        .equals("expenses.data.0.title", "Paper")
        .equals("total", 23_000 + 500_000 + 7_000)
        .equals("categories", json!(["Fuel", "Rent"]));

    app.get("/expenses?month=2026-10")
        .acting_as(&owner)
        .await
        .assert_inertia()
        .has_count("expenses.data", 1)
        .equals("total", 500_000);

    app.get("/expenses?month=all&category=Rent")
        .acting_as(&owner)
        .await
        .assert_inertia()
        .equals("filters.month", "all")
        .has_count("expenses.data", 2)
        .equals("total", 1_000_000);

    app.get("/expenses?month=nonsense&q=printer")
        .acting_as(&owner)
        .await
        .assert_inertia()
        .equals("filters.month", "2026-11")
        .has_count("expenses.data", 1)
        .equals("expenses.data.0.title", "Paper")
        .equals("total", 7_000);

    Ok(())
}

#[laravel::test]
async fn a_photo_or_pdf_receipt_is_kept_privately_with_the_expense(app: Application) -> laravel::Result<()> {
    let disk = storage::fake("local")?;
    let (tenant, owner) = member_of_new_tenant(OWNER).await?;

    app.post("/expenses")
        .acting_as(&owner)
        .form(expense_form("10", "2026-01-01"))
        .attach("receipt", Attachment::fake_image("receipt.png", 600, 800))
        .await
        .assert_redirect();

    let expense = in_tenant(&tenant, || Expense::query().first_or_fail()).await?;
    let png = format!("files/{}/receipts/{}.png", tenant.id, expense.id);
    assert_eq!(expense.receipt_path.as_deref(), Some(png.as_str()));
    disk.assert_exists(&png).await;

    app.get(format!("/expenses/{}/receipt", expense.id))
        .acting_as(&owner)
        .await
        .assert_ok()
        .assert_header("content-type", "image/png");
    app.get("/expenses?month=all")
        .acting_as(&owner)
        .await
        .assert_inertia()
        .satisfies("expenses.data.0.receipt.url", |url: String| {
            url.ends_with(&format!("/expenses/{}/receipt", expense.id))
        });

    app.put(format!("/expenses/{}", expense.id))
        .acting_as(&owner)
        .form(expense_form("10", "2026-01-01"))
        .attach("receipt", Attachment::from_data(PDF.to_vec(), "receipt.pdf"))
        .await
        .assert_redirect();

    let pdf = format!("files/{}/receipts/{}.pdf", tenant.id, expense.id);
    disk.assert_missing(&png).await;
    disk.assert_exists(&pdf).await;
    app.get(format!("/expenses/{}/receipt", expense.id))
        .acting_as(&owner)
        .await
        .assert_ok()
        .assert_header("content-type", "application/pdf");
    app.get("/expenses?month=all")
        .acting_as(&owner)
        .await
        .assert_inertia()
        .equals("expenses.data.0.receipt.kind", "pdf");

    app.put(format!("/expenses/{}", expense.id))
        .acting_as(&owner)
        .form(expense_form("10", "2026-01-01"))
        .await
        .assert_redirect();
    disk.assert_exists(&pdf).await;

    let mut removal = expense_form("10", "2026-01-01").to_vec();
    removal.push(("remove_receipt", "1"));
    app.put(format!("/expenses/{}", expense.id))
        .acting_as(&owner)
        .form(removal)
        .await
        .assert_redirect();
    disk.assert_missing(&pdf).await;
    assert_eq!(
        in_tenant(&tenant, || Expense::find_or_fail(expense.id))
            .await?
            .receipt_path,
        None
    );
    app.get(format!("/expenses/{}/receipt", expense.id))
        .acting_as(&owner)
        .await
        .assert_not_found();

    Ok(())
}

#[laravel::test]
async fn deleting_an_expense_deletes_its_receipt(app: Application) -> laravel::Result<()> {
    let disk = storage::fake("local")?;
    let (tenant, owner) = member_of_new_tenant(OWNER).await?;

    app.post("/expenses")
        .acting_as(&owner)
        .form(expense_form("10", "2026-01-01"))
        .attach("receipt", Attachment::from_data(PDF.to_vec(), "scan.pdf"))
        .await
        .assert_redirect();
    let expense = in_tenant(&tenant, || Expense::query().first_or_fail()).await?;
    let path = expense.receipt_path.clone().unwrap();
    disk.assert_exists(&path).await;

    app.delete(format!("/expenses/{}", expense.id))
        .acting_as(&owner)
        .await
        .assert_redirect_to("/expenses");

    disk.assert_missing(&path).await;

    Ok(())
}

#[laravel::test]
async fn an_expense_whose_receipt_cant_be_saved_is_not_recorded(app: Application) -> laravel::Result<()> {
    let _disk = storage::fake("local")?;
    let (tenant, owner) = member_of_new_tenant(OWNER).await?;
    storage::make_directory(&format!("files/{}/receipts/1.pdf", tenant.id)).await?;

    app.post("/expenses")
        .acting_as(&owner)
        .form(expense_form("10", "2026-01-01"))
        .attach("receipt", Attachment::from_data(PDF.to_vec(), "scan.pdf"))
        .await
        .assert_server_error();

    assert_eq!(in_tenant(&tenant, || Expense::query().count()).await?, 0);

    Ok(())
}

#[laravel::test]
async fn receipts_must_be_small_photos_or_pdfs(app: Application) -> laravel::Result<()> {
    let _disk = storage::fake("local")?;
    let (tenant, owner) = member_of_new_tenant(OWNER).await?;
    let mut huge_pdf = PDF.to_vec();
    huge_pdf.resize(5_200 * 1024, b' ');

    let cases = [
        (Attachment::fake("receipt.txt", 10), "receipt_type"),
        (Attachment::from_data(huge_pdf, "receipt.pdf"), "receipt_too_big"),
        (
            Attachment::fake_image("receipt.png", MAX_RECEIPT_PIXELS + 1, 10),
            "dimensions:10000",
        ),
    ];
    for (attachment, message) in cases {
        app.post("/expenses")
            .acting_as(&owner)
            .form(expense_form("10", "2026-01-01"))
            .attach("receipt", attachment)
            .await
            .assert_invalid_messages(&[("receipt", message)]);
    }

    assert_eq!(in_tenant(&tenant, || Expense::query().count()).await?, 0);

    Ok(())
}

#[laravel::test]
async fn receipts_are_only_shown_to_expense_viewers_of_the_tenant(app: Application) -> laravel::Result<()> {
    let _disk = storage::fake("local")?;
    let (tenant, owner) = member_of_new_tenant(OWNER).await?;
    let (_, stranger) = member_of_new_tenant(OWNER).await?;
    let outsider = member_with(&tenant, &[Permission::InvoicesView]).await?;

    app.post("/expenses")
        .acting_as(&owner)
        .form(expense_form("10", "2026-01-01"))
        .attach("receipt", Attachment::fake_image("receipt.png", 60, 80))
        .await
        .assert_redirect();
    let expense = in_tenant(&tenant, || Expense::query().first_or_fail()).await?;

    app.get(format!("/expenses/{}/receipt", expense.id))
        .acting_as(&outsider)
        .await
        .assert_forbidden();
    app.get(format!("/expenses/{}/receipt", expense.id))
        .acting_as(&stranger)
        .await
        .assert_not_found();

    Ok(())
}

#[laravel::test]
async fn an_expenses_history_comes_alone_for_its_dialog(app: Application) -> laravel::Result<()> {
    let (tenant, owner) = member_of_new_tenant(OWNER).await?;
    let stranger = member_with(&tenant, &[]).await?;

    app.post("/expenses")
        .acting_as(&owner)
        .form(expense_form("10", "2026-11-20"))
        .await
        .assert_redirect();
    let expense = in_tenant(&tenant, || Expense::query().first_or_fail()).await?;

    let history = app
        .get(format!("/expenses/{}/activity", expense.id))
        .acting_as(&owner)
        .await;
    history.assert_ok();
    let history: serde_json::Value = history.json();
    assert_eq!(history[0]["action"], "expense.created");

    app.get(format!("/expenses/{}/activity", expense.id))
        .acting_as(&stranger)
        .await
        .assert_forbidden();

    Ok(())
}
