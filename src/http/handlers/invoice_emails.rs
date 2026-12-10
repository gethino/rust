use laravel::inertia;
use laravel::mail::{self, Attachment};
use laravel::prelude::*;

use crate::activity;
use crate::http::handlers::invoice_pdfs;
use crate::mail::InvoiceEmail;
use crate::models::{Invoice, TenantUser};
use crate::pdf::money;

#[laravel::input]
#[validate(authenticated)]
pub struct SendInvoice {
    #[transform(lowercase)]
    #[validate(required.message("required"), email.message("email"), max_length(255).message("too_long::max"))]
    to: String,
}

/// Email the invoice's PDF to `to`, typically the customer.
pub async fn store(mut invoice: Invoice, Valid(form): Valid<SendInvoice>) -> laravel::Result<Redirect> {
    let member = TenantUser::current().await?;
    let pdf = invoice_pdfs::render(&member, &mut invoice, None).await?;

    mail::to(form.to.as_str())
        .queue(InvoiceEmail {
            number: invoice.number().to_owned(),
            company: member.tenant.name.clone(),
            customer: invoice.customer_snapshot.name.clone(),
            total: money(invoice.total_amount),
            pdf: Attachment::from_bytes(pdf, format!("{}.pdf", invoice.number())),
        })
        .await?;
    activity::log(
        "invoice.emailed",
        Some(("invoice", invoice.id, invoice.number())),
        Some(&form.to),
    )
    .await;
    inertia::flash("status", "invoice_emailed")?;

    Ok(Redirect::back())
}
