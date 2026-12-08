use std::io::Cursor;

use app::http::handlers::company_logos::MAX_LOGO_PIXELS;
use app::models::{OWNER, Tenant, User};
use app::testing::{final_invoice, has_image, join, member_of_new_tenant};
use laravel::http::client::Attachment;
use laravel::storage;
use laravel::testing::prelude::*;

#[laravel::test]
async fn owners_upload_a_logo_that_every_pdf_carries(app: Application) -> laravel::Result<()> {
    let disk = storage::fake("local")?;
    let (tenant, owner) = member_of_new_tenant(OWNER).await?;

    app.post("/settings/company/logo")
        .acting_as(&owner)
        .attach("logo", Attachment::fake_image("logo.png", 240, 80))
        .await
        .assert_redirect();

    let path = format!("files/{}/logo.png", tenant.id);
    disk.assert_exists(&path).await;
    let tenant = Tenant::find_or_fail(tenant.id).await?;
    assert_eq!(tenant.logo_path.as_deref(), Some(path.as_str()));

    app.get("/settings/company/logo")
        .acting_as(&owner)
        .await
        .assert_ok()
        .assert_header("content-type", "image/png");
    app.get("/settings/company")
        .acting_as(&owner)
        .await
        .assert_inertia()
        .satisfies("logo_url", |url: String| url.contains("/settings/company/logo?v="));

    let invoice = final_invoice(&tenant, &owner, 5_000).await?;
    for template in ["minimal", "classic", "receipt"] {
        let response = app
            .get(format!("/invoices/{}/pdf?template={template}", invoice.id))
            .acting_as(&owner)
            .await;
        response.assert_ok();
        assert!(has_image(response.text().as_bytes()), "{template}");
    }

    Ok(())
}

#[laravel::test]
async fn without_a_logo_pdfs_carry_no_image(app: Application) -> laravel::Result<()> {
    let (tenant, owner) = member_of_new_tenant(OWNER).await?;
    let invoice = final_invoice(&tenant, &owner, 5_000).await?;

    let response = app
        .get(format!("/invoices/{}/pdf?template=classic", invoice.id))
        .acting_as(&owner)
        .await;

    response.assert_ok();
    assert!(!has_image(response.text().as_bytes()));

    Ok(())
}

#[laravel::test]
async fn a_jpeg_logo_replaces_the_png_one(app: Application) -> laravel::Result<()> {
    let disk = storage::fake("local")?;
    let (tenant, owner) = member_of_new_tenant(OWNER).await?;
    let mut jpeg = Cursor::new(Vec::new());
    image::RgbImage::from_pixel(240, 80, image::Rgb([20, 121, 75])).write_to(&mut jpeg, image::ImageFormat::Jpeg)?;

    app.post("/settings/company/logo")
        .acting_as(&owner)
        .attach("logo", Attachment::fake_image("logo.png", 240, 80))
        .await
        .assert_redirect();
    app.post("/settings/company/logo")
        .acting_as(&owner)
        .attach("logo", Attachment::from_data(jpeg.into_inner(), "logo.jpg"))
        .await
        .assert_redirect();

    let path = format!("files/{}/logo.jpg", tenant.id);
    disk.assert_missing(&format!("files/{}/logo.png", tenant.id)).await;
    disk.assert_exists(&path).await;
    assert_eq!(
        Tenant::find_or_fail(tenant.id).await?.logo_path.as_deref(),
        Some(path.as_str())
    );

    let invoice = final_invoice(&tenant, &owner, 5_000).await?;
    let response = app.get(format!("/invoices/{}/pdf", invoice.id)).acting_as(&owner).await;
    response.assert_ok();
    assert!(has_image(response.text().as_bytes()));

    Ok(())
}

#[laravel::test]
async fn logos_must_be_small_png_or_jpeg_images(app: Application) -> laravel::Result<()> {
    let disk = storage::fake("local")?;
    let (tenant, owner) = member_of_new_tenant(OWNER).await?;
    let mut huge_png = b"\x89PNG\r\n\x1a\n".to_vec();
    huge_png.resize(1_100 * 1024, 0);

    app.post("/settings/company/logo")
        .acting_as(&owner)
        .attach("logo", Attachment::fake("logo.pdf", 10))
        .await
        .assert_invalid_messages(&[("logo", "image")]);

    app.post("/settings/company/logo")
        .acting_as(&owner)
        .attach("logo", Attachment::from_data(huge_png, "logo.png"))
        .await
        .assert_invalid_messages(&[("logo", "too_big")]);

    app.post("/settings/company/logo")
        .acting_as(&owner)
        .attach("logo", Attachment::fake_image("logo.png", MAX_LOGO_PIXELS + 1, 10))
        .await
        .assert_invalid_messages(&[("logo", "dimensions:2000")]);

    disk.assert_missing(&format!("files/{}/logo.png", tenant.id)).await;

    Ok(())
}

#[laravel::test]
async fn removing_the_logo_deletes_its_file(app: Application) -> laravel::Result<()> {
    let disk = storage::fake("local")?;
    let (tenant, owner) = member_of_new_tenant(OWNER).await?;

    app.post("/settings/company/logo")
        .acting_as(&owner)
        .attach("logo", Attachment::fake_image("logo.png", 240, 80))
        .await
        .assert_redirect();
    app.delete("/settings/company/logo")
        .acting_as(&owner)
        .await
        .assert_redirect();

    disk.assert_missing(&format!("files/{}/logo.png", tenant.id)).await;
    assert_eq!(Tenant::find_or_fail(tenant.id).await?.logo_path, None);
    app.get("/settings/company/logo")
        .acting_as(&owner)
        .await
        .assert_not_found();

    Ok(())
}

#[laravel::test]
async fn only_settings_managers_change_the_logo(app: Application) -> laravel::Result<()> {
    let _disk = storage::fake("local")?;
    let (tenant, _) = member_of_new_tenant(OWNER).await?;
    let staff = User::factory().create().await?;
    join(&tenant, &staff, "Staff").await?;

    app.post("/settings/company/logo")
        .acting_as(&staff)
        .attach("logo", Attachment::fake_image("logo.png", 240, 80))
        .await
        .assert_forbidden();
    app.delete("/settings/company/logo")
        .acting_as(&staff)
        .await
        .assert_forbidden();

    Ok(())
}

#[laravel::test]
async fn the_company_logo_is_separate_from_the_invoice_logo(app: Application) -> laravel::Result<()> {
    let disk = storage::fake("local")?;
    let (tenant, owner) = member_of_new_tenant(OWNER).await?;

    app.post("/settings/company/brand-logo")
        .acting_as(&owner)
        .attach("logo", Attachment::fake_image("mark.png", 120, 120))
        .await
        .assert_redirect();

    let path = format!("files/{}/brand.png", tenant.id);
    disk.assert_exists(&path).await;
    let stored = Tenant::find_or_fail(tenant.id).await?;
    assert_eq!(stored.brand_logo_path.as_deref(), Some(path.as_str()));
    assert_eq!(stored.logo_path, None);

    app.get("/settings/company/brand-logo")
        .acting_as(&owner)
        .await
        .assert_ok()
        .assert_header("content-type", "image/png");

    let invoice = final_invoice(&stored, &owner, 5_000).await?;
    let response = app
        .get(format!("/invoices/{}/pdf?template=classic", invoice.id))
        .acting_as(&owner)
        .await;
    assert!(!has_image(response.text().as_bytes()));

    app.delete("/settings/company/brand-logo")
        .acting_as(&owner)
        .await
        .assert_redirect();
    assert_eq!(Tenant::find_or_fail(tenant.id).await?.brand_logo_path, None);
    disk.assert_missing(&path).await;

    Ok(())
}
