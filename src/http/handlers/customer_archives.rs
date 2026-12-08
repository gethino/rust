use laravel::inertia;
use laravel::model::update as save;
use laravel::prelude::*;

use crate::activity;
use crate::models::{Customer, CustomerPolicy, TenantUser};

pub async fn store(mut customer: Customer) -> laravel::Result<Redirect> {
    let member = TenantUser::current().await?;
    member.authorize(CustomerPolicy::update, &customer).await?;

    save!(customer {
        archived_at: Some(laravel::now())
    })
    .await?;
    activity::log(
        "customer.archived",
        Some(("customer", customer.id, &customer.name)),
        None,
    )
    .await;
    inertia::flash("status", "archived")?;

    Ok(Redirect::back())
}

pub async fn destroy(mut customer: Customer) -> laravel::Result<Redirect> {
    let member = TenantUser::current().await?;
    member.authorize(CustomerPolicy::update, &customer).await?;

    save!(customer { archived_at: None }).await?;
    activity::log(
        "customer.restored",
        Some(("customer", customer.id, &customer.name)),
        None,
    )
    .await;
    inertia::flash("status", "restored")?;

    Ok(Redirect::back())
}
