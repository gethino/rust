use laravel::inertia::{self, Page, props};
use laravel::model::update as save;
use laravel::prelude::*;

use crate::activity;
use crate::http::handlers::company_logos;
use crate::models::{Locale, TenantPolicy, TenantUser};
use crate::pdf::{PdfTemplate, html};
use crate::rules::HtmlTemplate;
use crate::support::color::{self, HexColor};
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
    #[validate(max_length(200000).message("too_long::max"), HtmlTemplate)]
    html_template: Option<String>,
    locale: Locale,
    #[validate(required.message("required"), HexColor)]
    brand_color: String,
    #[validate(required.message("required"), invalid = "invalid")]
    default_template: PdfTemplate,
    #[validate(required.message("required"), max_length(10).message("too_long::max"), alpha_dash.message("alpha_dash"))]
    proforma_prefix: String,
    #[validate(required.message("required"), max_length(10).message("too_long::max"), alpha_dash.message("alpha_dash"))]
    invoice_prefix: String,
}

pub async fn edit() -> laravel::Result<Page> {
    let member = TenantUser::current().await?;
    member.authorize(TenantPolicy::update, &*member.tenant).await?;

    let tenant = &*member.tenant;
    // The version busts the browser's cache when a new logo replaces the old one at the same URL.
    let versioned = |has_logo: bool, url: laravel::Result<String>| -> laravel::Result<Option<String>> {
        Ok(match has_logo {
            true => Some(format!("{}?v={}", url?, tenant.updated_at.as_second())),
            false => None,
        })
    };
    let logo_url = versioned(tenant.logo_path.is_some(), route!(company_logos::show))?;
    let brand_logo_url = versioned(tenant.brand_logo_path.is_some(), route!(company_logos::show_brand))?;

    Ok(inertia::render(
        "settings/Company",
        props! {
            company => tenant,
            default_template => tenant.default_template,
            templates => PdfTemplate::ALL,
            html_template => tenant.html_template.clone(),
            html_sample => html::SAMPLE,
            html_ai_instructions => html::ai_instructions(),
            logo_url,
            brand_logo_url,
        },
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
        html_template: form.html_template.filter(|template| !template.trim().is_empty()),
        locale: form.locale,
        brand_color: color::normalize(&form.brand_color).unwrap_or_else(|| color::DEFAULT_BRAND.to_owned()),
        default_template: form.default_template,
        proforma_prefix: form.proforma_prefix.to_uppercase(),
        invoice_prefix: form.invoice_prefix.to_uppercase(),
    })
    .await?;
    activity::log("company.settings_updated", None, None).await;

    inertia::flash("status", "saved")?;

    Ok(Redirect::back())
}
