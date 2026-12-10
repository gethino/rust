use app::mail::InvoiceEmail;
use app::models::{OWNER, Permission};
use app::testing::{final_invoice, member_of_new_tenant, member_with};
use laravel::mail;
use laravel::testing::prelude::*;

#[laravel::test]
async fn an_invoice_can_be_emailed_as_a_pdf(app: Application) -> laravel::Result<()> {
    let mail = mail::fake();
    let (tenant, owner) = member_of_new_tenant(OWNER).await?;
    let invoice = final_invoice(&tenant, &owner, 30_000).await?;

    app.post(format!("/invoices/{}/email", invoice.id))
        .acting_as(&owner)
        .form([("to", "Buyer@Example.com")])
        .await
        .assert_redirect();

    mail.assert_queued_where::<InvoiceEmail>(|queued| {
        queued.has_to("buyer@example.com") && queued.mailable().number == invoice.number()
    });

    Ok(())
}

#[laravel::test]
async fn the_recipient_must_be_an_email_address(app: Application) -> laravel::Result<()> {
    let mail = mail::fake();
    let (tenant, owner) = member_of_new_tenant(OWNER).await?;
    let invoice = final_invoice(&tenant, &owner, 30_000).await?;

    app.post(format!("/invoices/{}/email", invoice.id))
        .acting_as(&owner)
        .form([("to", "not-an-email")])
        .await
        .assert_invalid(&["to"]);

    mail.assert_nothing_sent();

    Ok(())
}

#[laravel::test]
async fn members_who_cannot_view_invoices_cannot_email_them(app: Application) -> laravel::Result<()> {
    let mail = mail::fake();
    let (tenant, owner) = member_of_new_tenant(OWNER).await?;
    let invoice = final_invoice(&tenant, &owner, 30_000).await?;
    let outsider = member_with(&tenant, &[Permission::ProductsView]).await?;

    app.post(format!("/invoices/{}/email", invoice.id))
        .acting_as(&outsider)
        .form([("to", "buyer@example.com")])
        .await
        .assert_forbidden();

    mail.assert_nothing_sent();

    Ok(())
}
