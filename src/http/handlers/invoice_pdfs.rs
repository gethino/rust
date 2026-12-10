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
    let pdf = render(&member, &mut invoice, options.template).await?;

    Ok(pdf.with_headers([
        ("content-type", "application/pdf".to_owned()),
        ("content-disposition", disposition(&invoice)),
    ]))
}

/// The invoice typeset for the member's company, in `template` or the company's default.
pub async fn render(
    member: &TenantUser,
    invoice: &mut Invoice,
    template: Option<PdfTemplate>,
) -> laravel::Result<Vec<u8>> {
    member.authorize(InvoicePolicy::view, invoice).await?;

    invoice
        .load(Invoice::items.query(|items| items.order_by(InvoiceItem::position)))
        .await?;
    let tenant = &member.tenant;
    let template = template.unwrap_or(tenant.default_template);
    let document = InvoiceDocument::new(invoice, tenant.locale);

    pdf::render(template, &Letterhead::of(tenant).await?, &[document]).await
}

/// Shown inline and saved under the invoice's number. Company prefixes may be Arabic, which a header carries only
/// percent-encoded in `filename*` (RFC 6266), next to an ASCII `filename` for older browsers.
fn disposition(invoice: &Invoice) -> String {
    let name = format!("{}.pdf", invoice.number());
    if name.is_ascii() {
        return format!("inline; filename=\"{name}\"");
    }

    let encoded: String = name
        .bytes()
        .map(|byte| match byte {
            b'0'..=b'9' | b'A'..=b'Z' | b'a'..=b'z' | b'-' | b'.' | b'_' => char::from(byte).to_string(),
            _ => format!("%{byte:02X}"),
        })
        .collect();

    format!(
        "inline; filename=\"invoice-{}.pdf\"; filename*=UTF-8''{encoded}",
        invoice.id
    )
}
