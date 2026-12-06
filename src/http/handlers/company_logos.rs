use laravel::http::UploadedFile;
use laravel::inertia;
use laravel::model::update as save;
use laravel::prelude::*;
use laravel::storage::{self, FileResponse};

use crate::models::{TenantPolicy, TenantUser};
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

    match &member.tenant.logo_path {
        Some(path) => storage::response(path),
        None => Err(laravel::abort(404)),
    }
}

pub async fn store(Valid(form): Valid<LogoForm>) -> laravel::Result<Redirect> {
    let member = TenantUser::current().await?;
    member.authorize(TenantPolicy::update, &*member.tenant).await?;

    let mut tenant = (*member.tenant).clone();
    let extension = form.logo.extension().unwrap_or("png");
    let path = form
        .logo
        .store_as(format!("files/{}", tenant.id), format!("logo.{extension}"))
        .await?;

    if let Some(previous) = tenant.logo_path.as_deref()
        && previous != path
    {
        storage::delete(previous).await?;
    }
    save!(tenant { logo_path: Some(path) }).await?;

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
