use laravel::inertia::{self, Page, props};
use laravel::prelude::*;
use serde_json::json;

use crate::actions;
use crate::models::{Locale, OWNER, Role, Tenant};
use crate::services::tenant_databases::TenantDatabases;

#[laravel::input]
#[validate(authenticated)]
pub struct NewCompany {
    #[validate(required.message("required"), max_length(255).message("too_long::max"))]
    name: String,
    #[transform(lowercase)]
    #[validate(
        required.message("required"),
        max_length(64).message("too_long::max"),
        alpha_dash.message("alpha_dash"),
        ascii.message("alpha_dash"),
        unique(Tenant::slug).message("taken")
    )]
    slug: String,
    #[transform(lowercase)]
    #[validate(required.message("required"), email.message("email"), max_length(255).message("too_long::max"))]
    owner_email: String,
    #[validate(required.message("required"), invalid = "invalid")]
    locale: Locale,
}

pub async fn index() -> laravel::Result<Page> {
    let companies: Vec<_> = Tenant::query()
        .order_by(Tenant::id)
        .get()
        .await?
        .into_iter()
        .map(|tenant| {
            json!({
                "id": tenant.id,
                "name": tenant.name,
                "slug": tenant.slug,
                "locale": tenant.locale,
                "disabledAt": tenant.disabled_at,
                "createdAt": tenant.created_at,
            })
        })
        .collect();

    Ok(inertia::render("admin/Companies", props! { companies }))
}

pub async fn store(databases: Inject<TenantDatabases>, Valid(form): Valid<NewCompany>) -> laravel::Result<Redirect> {
    let tenant = actions::tenants::create(&databases, &form.name, &form.slug, form.locale).await?;
    let owner = Role::query()
        .filter(Role::tenant_id.eq(tenant.id) & Role::name.eq(OWNER))
        .first_or_fail()
        .await?;
    let invitation = actions::tenants::invite(&tenant, &owner, &form.owner_email, None).await?;

    inertia::flash("status", "company_created")?;
    inertia::flash("invitation_url", invitation.url()?)?;

    Ok(Redirect::back())
}
