use laravel::prelude::*;

use crate::models::{Invoice, InvoiceItem, InvoicePolicy, TenantUser};
use crate::pdf::{self, InvoiceDocument, Letterhead, PdfTemplate};

#[laravel::query]
pub struct PdfOptions {
    /// Another template just for this download; the company's default when missing or unknown.
    template: Option<PdfTemplate>,
}

pub async fn show(mut invoice: Invoice, Query(options): Query<PdfOptions>) -> laravel::Result<Response> {
    let member = TenantUser::current().await?;
    member.authorize(InvoicePolicy::view, &invoice).await?;

    invoice
        .load(Invoice::items.query(|items| items.order_by(InvoiceItem::position)))
        .await?;
    let tenant = &member.tenant;
    let template = options.template.unwrap_or(tenant.default_template);
    let document = InvoiceDocument::new(&invoice, tenant.locale);
    let pdf = pdf::render(template, &Letterhead::of(tenant).await?, &[document]).await?;

    Ok(pdf.with_headers([
        ("content-type", "application/pdf".to_owned()),
        (
            "content-disposition",
            format!("inline; filename=\"{}.pdf\"", invoice.number()),
        ),
    ]))
}
