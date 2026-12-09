use laravel::inertia;
use laravel::model::create;
use laravel::prelude::*;
use laravel::validation::ValidRequest;

use crate::models::{Locale, WaitlistEntry};
use crate::support::phone::{self, Phone};

#[laravel::input]
#[validate(anyone)]
pub struct JoinWaitlist {
    #[validate(required.message("required"), max_length(255).message("too_long::max"))]
    name: String,
    #[validate(required.message("required"), max_length(30).message("too_long::max"), Phone)]
    phone: String,
    #[validate(max_length(255).message("too_long::max"))]
    business: Option<String>,
}

pub async fn store(session: Session, form: ValidRequest<JoinWaitlist>) -> laravel::Result<Redirect> {
    let phone = phone::normalize(&form.phone);

    // Joining twice is not an error: the person is on the list either way.
    if WaitlistEntry::query()
        .filter(WaitlistEntry::phone.eq(&phone))
        .first()
        .await?
        .is_none()
    {
        create!(WaitlistEntry {
            name: &form.name,
            phone: &phone,
            business: form.business.as_deref(),
            locale: session.get::<Locale>("locale").unwrap_or_default(),
            created_at: laravel::now(),
        })
        .await?;
    }

    inertia::flash("status", "waitlist_joined")?;

    Ok(Redirect::back())
}

/// Platform → Waitlist: who signed up on the public site, newest first.
pub async fn index() -> laravel::Result<inertia::Page> {
    let entries = WaitlistEntry::query().order_by(WaitlistEntry::id.desc()).get().await?;

    Ok(inertia::render("admin/Waitlist", inertia::props! { entries }))
}
