use laravel::prelude::*;
use serde::Serialize;

use crate::models::{TenantPolicy, TenantUser};
use crate::pdf::{InvoiceDocument, Letterhead, html};

#[laravel::input]
#[validate(authenticated)]
pub struct PreviewForm {
    #[validate(required, max_length(200000))]
    html_template: String,
}

#[derive(Serialize)]
pub struct Preview {
    html: Option<String>,
    /// The line of the first placeholder that doesn't parse.
    error_line: Option<usize>,
}

/// The layout being edited, filled with sample data and the company's own letterhead, without saving it.
pub async fn store(Valid(form): Valid<PreviewForm>) -> laravel::Result<Json<Preview>> {
    let member = TenantUser::current().await?;
    member.authorize(TenantPolicy::update, &*member.tenant).await?;

    if let Err(error) = html::check(&form.html_template) {
        return Ok(Json(Preview {
            html: None,
            error_line: Some(error.line().unwrap_or(1)),
        }));
    }
    let letterhead = Letterhead::of(&member.tenant).await?;
    let document = InvoiceDocument::preview(letterhead.locale);

    Ok(Json(Preview {
        html: Some(html::render(&form.html_template, &letterhead, &document)?),
        error_line: None,
    }))
}
