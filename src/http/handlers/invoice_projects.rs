use laravel::inertia;
use laravel::prelude::*;
use laravel::validation::{Rule, Rules, ValidatesRequest};

use crate::actions;
use crate::models::{Invoice, InvoicePolicy, Project, TenantUser};

#[laravel::input]
pub struct InvoiceProjectForm {
    project_id: Option<u64>,
}

impl ValidatesRequest for InvoiceProjectForm {
    async fn authorize(request: &Request) -> laravel::Result<bool> {
        let invoice: Invoice = request.model("invoice").await?;
        TenantUser::current()
            .await?
            .authorize(InvoicePolicy::assign_project, &invoice)
            .await?;

        Ok(true)
    }

    async fn rules(&self, request: &Request, rules: Rules) -> laravel::Result<Rules> {
        let invoice: Invoice = request.model("invoice").await?;

        Ok(rules.field(
            "project_id",
            [Rule::exists(Project::id)
                .filter(Project::choosable(invoice.project_id))
                .message("project")],
        ))
    }
}

/// Changes only the project, which a paid or cancelled invoice still allows.
pub async fn update(invoice: Invoice, Valid(form): Valid<InvoiceProjectForm>) -> laravel::Result<Redirect> {
    let member = TenantUser::current().await?;
    actions::invoices::assign_project(&member, &invoice, form.project_id).await?;
    inertia::flash("status", "saved")?;

    Ok(Redirect::back())
}
