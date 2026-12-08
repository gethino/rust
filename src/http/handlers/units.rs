use laravel::inertia::{self, Page, props};
use laravel::model::{create, update as save};
use laravel::prelude::*;
use serde::Serialize;

use crate::activity;
use crate::models::{InvoiceItem, Product, TenantUser, Unit, UnitPolicy};

#[laravel::input]
#[validate(authenticated)]
pub struct UnitForm {
    #[validate(required.message("required"), max_length(50).message("too_long::max"))]
    name_ar: String,
    #[validate(required.message("required"), max_length(50).message("too_long::max"))]
    name_en: String,
}

#[derive(Serialize)]
struct UnitRow {
    #[serde(flatten)]
    unit: Unit,
    uses: u64,
}

pub async fn index() -> laravel::Result<Page> {
    let member = TenantUser::current().await?;
    member.authorize(UnitPolicy::manage, ()).await?;

    let mut units = Vec::new();
    for unit in Unit::query().order_by(Unit::id).get().await? {
        let products = Product::query().filter(Product::unit_id.eq(unit.id)).count().await?;
        let lines = InvoiceItem::query()
            .filter(InvoiceItem::unit_id.eq(unit.id))
            .count()
            .await?;
        units.push(UnitRow {
            unit,
            uses: products + lines,
        });
    }

    Ok(inertia::render("settings/Units", props! { units }))
}

pub async fn store(Valid(form): Valid<UnitForm>) -> laravel::Result<Redirect> {
    let member = TenantUser::current().await?;
    member.authorize(UnitPolicy::manage, ()).await?;

    let unit = create!(Unit {
        name_ar: form.name_ar.trim(),
        name_en: form.name_en.trim(),
    })
    .await?;
    activity::log("unit.created", Some(("unit", unit.id, &unit.name_en)), None).await;

    inertia::flash("status", "saved")?;

    Ok(Redirect::back())
}

/// Renaming only changes what new invoice lines print; issued invoices keep the names they were written with.
pub async fn update(mut unit: Unit, Valid(form): Valid<UnitForm>) -> laravel::Result<Redirect> {
    let member = TenantUser::current().await?;
    member.authorize(UnitPolicy::manage, ()).await?;

    save!(unit {
        name_ar: form.name_ar.trim().to_owned(),
        name_en: form.name_en.trim().to_owned(),
    })
    .await?;
    activity::log("unit.updated", Some(("unit", unit.id, &unit.name_en)), None).await;

    inertia::flash("status", "saved")?;

    Ok(Redirect::back())
}

pub async fn destroy(unit: Unit) -> laravel::Result<Redirect> {
    let member = TenantUser::current().await?;
    member.authorize(UnitPolicy::manage, ()).await?;

    let in_use = Product::query().filter(Product::unit_id.eq(unit.id)).exists().await?
        || InvoiceItem::query()
            .filter(InvoiceItem::unit_id.eq(unit.id))
            .exists()
            .await?;
    if in_use {
        inertia::flash("status", "unit_in_use")?;

        return Ok(Redirect::back());
    }

    let (id, name) = (unit.id, unit.name_en.clone());
    unit.delete().await?;
    activity::log("unit.deleted", Some(("unit", id, &name)), None).await;

    inertia::flash("status", "unit_deleted")?;

    Ok(Redirect::back())
}
