use laravel::inertia;
use laravel::prelude::*;
use laravel::validation::{Rule, Rules, ValidatesRequest};

use crate::actions;
use crate::models::{Customer, ExportFormat, ExportPolicy, Invoice, StatusFilter, TenantUser};
use crate::pdf::PdfTemplate;
use crate::rules::Rejected;

/// The most invoices one export may hold, so a single job stays quick.
pub const MAX_INVOICES: u64 = 500;

#[laravel::input]
pub struct ExportForm {
    #[validate(required.message("required"), invalid = "invalid")]
    format: ExportFormat,
    #[validate(required.message("required"), invalid = "invalid")]
    status: StatusFilter,
    #[validate(invalid = "invalid")]
    template: Option<PdfTemplate>,
}

impl ValidatesRequest for ExportForm {
    /// Before the rules count the customer's invoices, so a member without the permission learns nothing.
    async fn authorize(_request: &Request) -> laravel::Result<bool> {
        TenantUser::current().await?.authorize(ExportPolicy::create, ()).await?;

        Ok(true)
    }

    async fn rules(&self, request: &Request, rules: Rules) -> laravel::Result<Rules> {
        let customer: Customer = request.model("customer").await?;
        let count = Invoice::query()
            .filter(Invoice::customer_id.eq(customer.id))
            .filter(self.status.condition())
            .count()
            .await?;

        Ok(match count {
            0 => rules.field("status", [Rule::custom(Rejected("no_invoices"))]),
            count if count > MAX_INVOICES => rules.field("status", [Rule::custom(Rejected("too_many_invoices"))]),
            _ => rules,
        })
    }
}

pub async fn store(customer: Customer, Valid(form): Valid<ExportForm>) -> laravel::Result<Redirect> {
    let member = TenantUser::current().await?;
    let template = form.template.unwrap_or(member.tenant.default_template);

    actions::exports::queue(&member, &customer, form.format, template, form.status).await?;
    inertia::flash("status", "export_queued")?;

    Ok(Redirect::back())
}
