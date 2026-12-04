use laravel::inertia;
use laravel::numeric::Decimal;
use laravel::prelude::*;
use laravel::time::civil::Date;
use laravel::validation::{Rule, Rules, ValidatesRequest, invalid};

use crate::actions::invoices::{self as actions, NewPayment};
use crate::http::handlers::invoices;
use crate::models::{Invoice, InvoiceStatus, PaymentMethod, PaymentPolicy, TenantUser};
use crate::rules::Rejected;
use crate::support::dates::NotFuture;
use crate::support::money;

#[laravel::input]
pub struct PaymentForm {
    #[validate(
        required.message("required"),
        decimal(0, 3).message("money"),
        min_value(0.001).message("not_positive"),
        max_value(1_000_000_000).message("too_large"),
        invalid = "money"
    )]
    amount: Decimal,
    #[validate(required.message("required"), NotFuture, invalid = "date")]
    paid_at: Date,
    method: PaymentMethod,
    #[validate(max_length(100).message("too_long::max"))]
    reference: Option<String>,
}

impl ValidatesRequest for PaymentForm {
    /// Before any rule reads the invoice, so its errors can't reveal a balance the member may not see.
    async fn authorize(request: &Request) -> laravel::Result<bool> {
        let invoice: Invoice = request.model("invoice").await?;
        TenantUser::current()
            .await?
            .authorize(PaymentPolicy::record, &invoice)
            .await?;

        Ok(true)
    }

    async fn rules(&self, request: &Request, rules: Rules) -> laravel::Result<Rules> {
        let invoice: Invoice = request.model("invoice").await?;
        let overpays = money::to_milli(&self.amount).is_some_and(|amount| amount > invoice.balance());

        if invoice.status == InvoiceStatus::Final && overpays {
            return Ok(rules.field("amount", [Rule::custom(Rejected("overpayment"))]));
        }

        Ok(rules)
    }
}

impl PaymentForm {
    fn into_payment(self) -> laravel::Result<NewPayment> {
        let Some(amount) = money::to_milli(&self.amount) else {
            invalid!(amount => "money");
        };

        Ok(NewPayment {
            amount,
            paid_at: self.paid_at,
            method: self.method,
            reference: self.reference,
        })
    }
}

pub async fn store(invoice: Invoice, Valid(form): Valid<PaymentForm>) -> laravel::Result<Redirect> {
    let member = TenantUser::current().await?;
    let invoice = actions::record_payment(&member, &invoice, form.into_payment()?).await?;
    inertia::flash("status", "payment_recorded")?;

    Ok(redirect!(invoices::show, &invoice))
}
