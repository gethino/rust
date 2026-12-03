use laravel::inertia::{self, Page, props};
use laravel::model::update as save;
use laravel::prelude::*;

use crate::models::{Locale, TenantPolicy, TenantUser};
use crate::support::phone::{self, Phone};

#[laravel::input]
#[validate(authenticated)]
pub struct CompanyForm {
    #[validate(required.message("required"), max_length(255).message("too_long::max"))]
    name: String,
    #[validate(max_length(30).message("too_long::max"), Phone)]
    phone: Option<String>,
    #[validate(max_length(1000).message("too_long::max"))]
    address: Option<String>,
    #[validate(max_length(2000).message("too_long::max"))]
    bank_details: Option<String>,
    locale: Locale,
    #[validate(required.message("required"), max_length(10).message("too_long::max"), alpha_dash.message("alpha_dash"))]
    proforma_prefix: String,
    #[validate(required.message("required"), max_length(10).message("too_long::max"), alpha_dash.message("alpha_dash"))]
    invoice_prefix: String,
}

pub async fn edit() -> laravel::Result<Page> {
    let member = TenantUser::current().await?;
    member.authorize(TenantPolicy::update, &*member.tenant).await?;

    Ok(inertia::render(
        "settings/Company",
        props! { company => &*member.tenant },
    ))
}

pub async fn update(Valid(form): Valid<CompanyForm>) -> laravel::Result<Redirect> {
    let member = TenantUser::current().await?;
    member.authorize(TenantPolicy::update, &*member.tenant).await?;

    let mut tenant = (*member.tenant).clone();
    save!(tenant {
        name: form.name,
        phone: form.phone.as_deref().map(phone::normalize),
        address: form.address,
        bank_details: form.bank_details,
        locale: form.locale,
        proforma_prefix: form.proforma_prefix.to_uppercase(),
        invoice_prefix: form.invoice_prefix.to_uppercase(),
    })
    .await?;

    inertia::flash("status", "saved")?;

    Ok(Redirect::back())
}
