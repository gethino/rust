use laravel::db::Json;
use laravel::inertia::{self, Page, props};
use laravel::model::update as save;
use laravel::prelude::*;
use serde::Serialize;

use crate::activity;
use crate::models::{CountMode, Module, PaymentMethod, TenantPolicy, TenantUser};

#[laravel::input]
#[validate(authenticated)]
pub struct ModulesForm {
    #[serde(default)]
    modules: Vec<Module>,
    #[serde(default)]
    pos_payment_methods: Vec<PaymentMethod>,
    register_count_mode: Option<CountMode>,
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

    Ok(inertia::render(
        "settings/Modules",
        props! {
            modules,
            payment_methods => PaymentMethod::ALL,
            pos_payment_methods => tenant.pos_methods(),
            register_count_mode => tenant.register_count_mode,
        },
    ))
}

pub async fn update(Valid(form): Valid<ModulesForm>) -> laravel::Result<Redirect> {
    let member = TenantUser::current().await?;
    member.authorize(TenantPolicy::manage_modules, &*member.tenant).await?;

    let mut tenant = (*member.tenant).clone();
    let enabled = Module::ALL
        .into_iter()
        .filter(|module| tenant.modules_available.contains(module) && form.modules.contains(module))
        .collect();
    let pos_payment_methods = if tenant.modules_available.contains(&Module::Pos) {
        PaymentMethod::ALL
            .into_iter()
            .filter(|method| form.pos_payment_methods.contains(method))
            .collect()
    } else {
        tenant.pos_payment_methods.0.clone()
    };
    let register_count_mode = match form.register_count_mode {
        Some(mode) if tenant.modules_available.contains(&Module::Pos) => mode,
        _ => tenant.register_count_mode,
    };
    save!(tenant {
        modules_enabled: Json(enabled),
        pos_payment_methods: Json(pos_payment_methods),
        register_count_mode: register_count_mode,
    })
    .await?;
    activity::log("company.modules_updated", None, None).await;

    inertia::flash("status", "saved")?;

    Ok(Redirect::back())
}
