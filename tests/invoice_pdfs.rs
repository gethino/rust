use app::actions::invoices::{self as actions, NewPayment};
use app::models::{Invoice, InvoiceItem, Locale, OWNER, PaymentMethod, Permission, Tenant, User};
use app::pdf::{self, InvoiceDocument, Letterhead, PdfTemplate};
use app::support::dates;
use app::testing::{
    final_invoice, in_tenant, member, member_of_new_tenant, member_with, page_count, page_width, proforma,
};
use laravel::model::update;
use laravel::testing::prelude::*;

/// 80 mm and 210 mm in points.
const RECEIPT_WIDTH: f64 = 226.77;
const A4_WIDTH: f64 = 595.28;

async fn invoices_in_every_status(tenant: &Tenant, user: &User) -> laravel::Result<Vec<Invoice>> {
    let member = member(tenant, user).await?;
    let draft = proforma(tenant, user, 12_500).await?;
    let unpaid = final_invoice(tenant, user, 30_000).await?;
    let paid = final_invoice(tenant, user, 7_000).await?;
    let to_cancel = proforma(tenant, user, 1_000).await?;

    in_tenant(tenant, || async {
        let paid = actions::record_payment(
            &member,
            &paid,
            NewPayment {
                amount: 7_000,
                paid_at: dates::today(),
                method: PaymentMethod::Cash,
                reference: None,
                register_id: None,
            },
        )
        .await?;
        let cancelled = actions::cancel(&member, &to_cancel).await?;

        Ok(vec![draft, unpaid, paid, cancelled])
    })
    .await
}

#[laravel::test]
async fn every_template_renders_every_status_in_arabic_and_english(app: Application) -> laravel::Result<()> {
    let (mut tenant, owner) = member_of_new_tenant(OWNER).await?;
    let invoices = invoices_in_every_status(&tenant, &owner).await?;

    for locale in [Locale::Ar, Locale::En] {
        update!(tenant { locale }).await?;

        for invoice in &invoices {
            for template in ["minimal", "classic", "receipt"] {
                let response = app
                    .get(format!("/invoices/{}/pdf?template={template}", invoice.id))
                    .acting_as(&owner)
                    .await;

                response
                    .assert_ok()
                    .assert_header("content-type", "application/pdf")
                    .assert_header(
                        "content-disposition",
                        &format!("inline; filename=\"{}.pdf\"", invoice.number()),
                    );
                assert!(response.text().starts_with("%PDF"), "{template} {locale:?}");
            }
        }
    }

    Ok(())
}

#[laravel::test]
async fn the_pdf_uses_the_company_default_unless_another_template_is_picked(app: Application) -> laravel::Result<()> {
    let (mut tenant, owner) = member_of_new_tenant(OWNER).await?;
    update!(tenant {
        default_template: PdfTemplate::Receipt
    })
    .await?;
    let invoice = final_invoice(&tenant, &owner, 5_000).await?;
    let width = async |query: &str| {
        let response = app
            .get(format!("/invoices/{}/pdf{query}", invoice.id))
            .acting_as(&owner)
            .await;
        response
            .assert_ok()
            .assert_header("content-disposition", "inline; filename=\"INV-0001.pdf\"");

        page_width(response.text().as_bytes())
    };

    for query in ["", "?template=fancy", "?template=receipt"] {
        assert!((width(query).await - RECEIPT_WIDTH).abs() < 0.1, "{query}");
    }
    for query in ["?template=minimal", "?template=classic"] {
        assert!((width(query).await - A4_WIDTH).abs() < 0.1, "{query}");
    }

    Ok(())
}

#[laravel::test]
async fn an_arabic_invoice_number_is_sent_percent_encoded(app: Application) -> laravel::Result<()> {
    let (mut tenant, owner) = member_of_new_tenant(OWNER).await?;
    update!(tenant {
        proforma_prefix: "فا".to_owned()
    })
    .await?;
    let invoice = proforma(&tenant, &owner, 5_000).await?;

    app.get(format!("/invoices/{}/pdf", invoice.id))
        .acting_as(&owner)
        .await
        .assert_ok()
        .assert_header(
            "content-disposition",
            &format!(
                "inline; filename=\"invoice-{}.pdf\"; filename*=UTF-8''%D9%81%D8%A7-0001.pdf",
                invoice.id
            ),
        );

    Ok(())
}

#[laravel::test]
async fn the_invoice_page_links_its_pdf(app: Application) -> laravel::Result<()> {
    let (tenant, owner) = member_of_new_tenant(OWNER).await?;
    let invoice = proforma(&tenant, &owner, 5_000).await?;

    app.get(format!("/invoices/{}", invoice.id))
        .acting_as(&owner)
        .await
        .assert_inertia()
        .satisfies("pdf_url", |url: String| {
            url.ends_with(&format!("/invoices/{}/pdf", invoice.id))
        })
        .equals("default_template", "minimal")
        .equals("templates", json!(["minimal", "classic", "receipt"]));

    Ok(())
}

#[laravel::test]
async fn pdfs_need_permission_to_view_invoices(app: Application) -> laravel::Result<()> {
    let (tenant, owner) = member_of_new_tenant(OWNER).await?;
    let invoice = proforma(&tenant, &owner, 5_000).await?;
    let outsider = member_with(&tenant, &[Permission::CustomersView]).await?;

    app.get(format!("/invoices/{}/pdf", invoice.id))
        .acting_as(&outsider)
        .await
        .assert_forbidden();

    Ok(())
}

#[laravel::test]
async fn another_tenants_invoice_is_not_found(app: Application) -> laravel::Result<()> {
    let (tenant, owner) = member_of_new_tenant(OWNER).await?;
    let invoice = proforma(&tenant, &owner, 5_000).await?;
    let (_, stranger) = member_of_new_tenant(OWNER).await?;

    app.get(format!("/invoices/{}/pdf", invoice.id))
        .acting_as(&stranger)
        .await
        .assert_not_found();

    Ok(())
}

#[laravel::test]
async fn several_invoices_render_into_one_document(_app: Application) -> laravel::Result<()> {
    let (tenant, owner) = member_of_new_tenant(OWNER).await?;
    let invoices = invoices_in_every_status(&tenant, &owner).await?;

    let documents = in_tenant(&tenant, || async {
        let mut documents = Vec::new();
        for invoice in &invoices[..3] {
            let mut invoice = Invoice::find_or_fail(invoice.id).await?;
            invoice
                .load(Invoice::items.query(|items| items.order_by(InvoiceItem::position)))
                .await?;
            documents.push(InvoiceDocument::new(&invoice, tenant.locale));
        }
        Ok::<_, laravel::Error>(documents)
    })
    .await?;

    for template in PdfTemplate::ALL {
        let pdf = pdf::render(template, &Letterhead::of(&tenant).await?, &documents).await?;

        assert_eq!(page_count(&pdf), 3, "{template:?}");
    }

    Ok(())
}

#[laravel::test]
async fn the_pdf_can_be_downloaded_instead_of_shown(app: Application) -> laravel::Result<()> {
    let (tenant, owner) = member_of_new_tenant(OWNER).await?;
    let invoice = final_invoice(&tenant, &owner, 5_000).await?;

    app.get(format!("/invoices/{}/pdf?download=true", invoice.id))
        .acting_as(&owner)
        .await
        .assert_ok()
        .assert_header("content-disposition", "attachment; filename=\"INV-0001.pdf\"");

    Ok(())
}

async fn share_url(app: &Application, owner: &User, invoice: &Invoice) -> String {
    let mut url = String::new();
    app.get(format!("/invoices/{}", invoice.id))
        .acting_as(owner)
        .await
        .assert_inertia()
        .satisfies("share_url", |shared: String| {
            url = shared;
            true
        });
    url
}

#[laravel::test]
async fn a_shared_link_opens_the_pdf_without_signing_in(app: Application) -> laravel::Result<()> {
    let (tenant, owner) = member_of_new_tenant(OWNER).await?;
    let invoice = final_invoice(&tenant, &owner, 5_000).await?;
    let url = share_url(&app, &owner, &invoice).await;

    let response = app.get(&url).await;
    response
        .assert_ok()
        .assert_header("content-disposition", "inline; filename=\"INV-0001.pdf\"");
    assert!(response.text().starts_with("%PDF"));

    app.get(format!("{url}&download=true"))
        .await
        .assert_ok()
        .assert_header("content-disposition", "attachment; filename=\"INV-0001.pdf\"");

    Ok(())
}

#[laravel::test]
async fn a_shared_link_cannot_be_changed_to_open_another_invoice(app: Application) -> laravel::Result<()> {
    let (tenant, owner) = member_of_new_tenant(OWNER).await?;
    let shared = final_invoice(&tenant, &owner, 5_000).await?;
    let other = final_invoice(&tenant, &owner, 9_000).await?;
    let url = share_url(&app, &owner, &shared).await;

    let tampered = url.replace(
        &format!("/invoices/{}/pdf", shared.id),
        &format!("/invoices/{}/pdf", other.id),
    );
    assert_ne!(tampered, url);
    app.get(&tampered).await.assert_forbidden();

    let unsigned = url.split('?').next().unwrap().to_owned();
    app.get(&unsigned).await.assert_forbidden();

    Ok(())
}

#[laravel::test]
async fn the_signed_in_pdf_still_needs_a_login(app: Application) -> laravel::Result<()> {
    let (tenant, owner) = member_of_new_tenant(OWNER).await?;
    let invoice = final_invoice(&tenant, &owner, 5_000).await?;

    app.get(format!("/invoices/{}/pdf", invoice.id))
        .await
        .assert_redirect_to("/login");

    Ok(())
}
