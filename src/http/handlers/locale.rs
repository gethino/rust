use laravel::prelude::*;

use crate::models::Locale;

#[laravel::input]
#[validate(anyone)]
pub struct ChooseLocale {
    locale: Locale,
}

pub async fn update(session: Session, Valid(form): Valid<ChooseLocale>) -> Redirect {
    session.put("locale", form.locale);

    Redirect::back()
}
