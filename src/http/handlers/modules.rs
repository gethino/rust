use laravel::db::Json;
use laravel::inertia::{self, Page, props};
use laravel::model::update as save;
use laravel::prelude::*;
use serde::Serialize;

use crate::activity;
use crate::models::{Module, TenantPolicy, TenantUser};

#[laravel::input]
#[validate(authenticated)]
pub struct ModulesForm {
    #[serde(default)]
    modules: Vec<Module>,
}

#[derive(Serialize)]
struct ModuleRow {
    module: Module,
    enabled: bool,
}

pub async fn index() -> laravel::Result<Page> {
    let member = TenantUser::current().await?;
    member.authorize(TenantPolicy::manage_modules, &*member.tenant).await?;

    let tenant = &*member.tenant;
    let modules: Vec<_> = tenant
        .modules_available
        .iter()
        .map(|module| ModuleRow {
            module: *module,
            enabled: tenant.modules_enabled.contains(module),
        })
        .collect();

    Ok(inertia::render("settings/Modules", props! { modules }))
}

pub async fn update(Valid(form): Valid<ModulesForm>) -> laravel::Result<Redirect> {
    let member = TenantUser::current().await?;
    member.authorize(TenantPolicy::manage_modules, &*member.tenant).await?;

    let mut tenant = (*member.tenant).clone();
    let enabled = Module::ALL
        .into_iter()
        .filter(|module| tenant.modules_available.contains(module) && form.modules.contains(module))
        .collect();
    save!(tenant {
        modules_enabled: Json(enabled)
    })
    .await?;
    activity::log("company.modules_updated", None, None).await;

    inertia::flash("status", "saved")?;

    Ok(Redirect::back())
}
