use laravel::prelude::*;

use crate::models::{Invoice, InvoiceItem, InvoicePolicy, TenantUser};
use crate::pdf::{InvoiceDocument, Letterhead, html};

/// The invoice in the company's own HTML layout. The layout is uploaded by a member, so the page runs in a CSP
/// sandbox: no scripts, forms or network, only inline styles and the inlined logo and fonts. It shares our origin
/// and may open the print dialog so the app's viewer can print it; it still can't run anything.
pub async fn show(mut invoice: Invoice) -> laravel::Result<Response> {
    let member = TenantUser::current().await?;
    member.authorize(InvoicePolicy::view, &invoice).await?;

    let Some(template) = member.tenant.html_template.as_deref() else {
        return Err(laravel::abort(404));
    };

    page(&member, &mut invoice, template).await
}

/// `invoice` laid out by `template`, as a sandboxed page.
pub async fn page(member: &TenantUser, invoice: &mut Invoice, template: &str) -> laravel::Result<Response> {
    let tenant = &member.tenant;
    invoice
        .load(Invoice::items.query(|items| items.order_by(InvoiceItem::position)))
        .await?;
    let document = InvoiceDocument::new(invoice, tenant.locale);
    let page = html::render(template, &Letterhead::of(tenant).await?, &document)?;

    Ok(page.into_bytes().with_headers([
        ("content-type", "text/html; charset=utf-8".to_owned()),
        (
            "content-security-policy",
            "sandbox allow-same-origin allow-modals; default-src 'none'; img-src data:; font-src data:; style-src 'unsafe-inline'".to_owned(),
        ),
    ]))
}
