use laravel::inertia::{self, Page, props};
use laravel::prelude::*;
use serde::Serialize;

use crate::http::handlers::invoices::InvoiceRow;
use crate::models::{Invoice, InvoicePolicy, InvoiceStatus, PaymentMethod, Permission, TenantUser};
use crate::support::dates;

/// Each column shows the newest invoices; the rest stay reachable from the list.
const PER_COLUMN: u64 = 50;

#[derive(Serialize)]
struct Column {
    status: InvoiceStatus,
    total: u64,
    invoices: Vec<InvoiceRow>,
}

#[derive(Serialize)]
struct Abilities {
    finalize: bool,
    cancel: bool,
    record_payment: bool,
}

pub async fn show() -> laravel::Result<Page> {
    let member = TenantUser::current().await?;
    member.authorize(InvoicePolicy::board, ()).await?;

    let mut columns = Vec::new();
    for status in [
        InvoiceStatus::Proforma,
        InvoiceStatus::Final,
        InvoiceStatus::Paid,
        InvoiceStatus::Cancelled,
    ] {
        let in_column = Invoice::status.eq(status);
        let total = Invoice::query().filter(in_column.clone()).count().await?;
        let invoices = Invoice::query()
            .filter(in_column)
            .order_by(Invoice::issue_date.desc())
            .order_by(Invoice::id.desc())
            .limit(PER_COLUMN)
            .get()
            .await?
            .into_iter()
            .map(InvoiceRow::from)
            .collect();

        columns.push(Column {
            status,
            total,
            invoices,
        });
    }

    let can = Abilities {
        finalize: member.can_do(Permission::InvoicesFinalize),
        cancel: member.can_do(Permission::InvoicesVoid),
        record_payment: member.can_do(Permission::PaymentsRecord),
    };

    Ok(inertia::render(
        "invoices/Board",
        props! {
            columns,
            can,
            can_create => member.can_do(Permission::InvoicesCreateEdit),
            payment_methods => PaymentMethod::ALL,
            today => dates::today(),
        },
    ))
}
