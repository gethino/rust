use laravel::inertia;
use laravel::model::update as save;
use laravel::prelude::*;

use crate::models::Tenant;

pub async fn store(mut tenant: Tenant) -> laravel::Result<Redirect> {
    save!(tenant {
        disabled_at: Some(laravel::now())
    })
    .await?;
    inertia::flash("status", "company_disabled")?;

    Ok(Redirect::back())
}

pub async fn destroy(mut tenant: Tenant) -> laravel::Result<Redirect> {
    save!(tenant { disabled_at: None }).await?;
    inertia::flash("status", "company_enabled")?;

    Ok(Redirect::back())
}
