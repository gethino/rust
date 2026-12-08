use laravel::http::UploadedFile;
use laravel::inertia;
use laravel::model::update as save;
use laravel::prelude::*;
use laravel::storage::{self, FileResponse};

use crate::models::{Tenant, TenantPolicy, TenantUser};
use crate::rules::MaxPixels;

/// Plenty for a letterhead printed 16 mm tall, and small enough to decode on every PDF render.
pub const MAX_LOGO_PIXELS: u32 = 2000;

#[laravel::input]
#[validate(authenticated)]
pub struct LogoForm {
    #[validate(
        bail,
        required.message("required"),
        mimes("png", "jpg").message("image"),
        max_kilobytes(1024).message("too_big"),
        MaxPixels(MAX_LOGO_PIXELS)
    )]
    logo: UploadedFile,
}

/// Any member may see the logo their invoices carry.
pub async fn show() -> laravel::Result<FileResponse> {
    let member = TenantUser::current().await?;

    serve(member.tenant.logo_path.as_deref())
}

/// Any member may see the company's own logo, shown beside its name in the app.
pub async fn show_brand() -> laravel::Result<FileResponse> {
    let member = TenantUser::current().await?;

    serve(member.tenant.brand_logo_path.as_deref())
}

pub async fn store(Valid(form): Valid<LogoForm>) -> laravel::Result<Redirect> {
    let member = TenantUser::current().await?;
    member.authorize(TenantPolicy::update, &*member.tenant).await?;

    let mut tenant = (*member.tenant).clone();
    let path = replace(&tenant, &form.logo, "logo", tenant.logo_path.as_deref()).await?;
    save!(tenant { logo_path: Some(path) }).await?;

    inertia::flash("status", "logo_saved")?;

    Ok(Redirect::back())
}

pub async fn store_brand(Valid(form): Valid<LogoForm>) -> laravel::Result<Redirect> {
    let member = TenantUser::current().await?;
    member.authorize(TenantPolicy::update, &*member.tenant).await?;

    let mut tenant = (*member.tenant).clone();
    let path = replace(&tenant, &form.logo, "brand", tenant.brand_logo_path.as_deref()).await?;
    save!(tenant {
        brand_logo_path: Some(path)
    })
    .await?;

    inertia::flash("status", "logo_saved")?;

    Ok(Redirect::back())
}

pub async fn destroy() -> laravel::Result<Redirect> {
    let member = TenantUser::current().await?;
    member.authorize(TenantPolicy::update, &*member.tenant).await?;

    let mut tenant = (*member.tenant).clone();
    if let Some(path) = tenant.logo_path.as_deref() {
        storage::delete(path).await?;
    }
    save!(tenant { logo_path: None }).await?;

    inertia::flash("status", "logo_removed")?;

    Ok(Redirect::back())
}

pub async fn destroy_brand() -> laravel::Result<Redirect> {
    let member = TenantUser::current().await?;
    member.authorize(TenantPolicy::update, &*member.tenant).await?;

    let mut tenant = (*member.tenant).clone();
    if let Some(path) = tenant.brand_logo_path.as_deref() {
        storage::delete(path).await?;
    }
    save!(tenant { brand_logo_path: None }).await?;

    inertia::flash("status", "logo_removed")?;

    Ok(Redirect::back())
}

fn serve(path: Option<&str>) -> laravel::Result<FileResponse> {
    match path {
        Some(path) => storage::response(path),
        None => Err(laravel::abort(404)),
    }
}

/// Stores the upload as `{stem}.{ext}` in the tenant's folder and drops the file it replaces.
async fn replace(tenant: &Tenant, file: &UploadedFile, stem: &str, previous: Option<&str>) -> laravel::Result<String> {
    let extension = file.extension().unwrap_or("png");
    let path = file
        .store_as(format!("files/{}", tenant.id), format!("{stem}.{extension}"))
        .await?;

    if let Some(previous) = previous
        && previous != path
    {
        storage::delete(previous).await?;
    }

    Ok(path)
}
