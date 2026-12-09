use app::models::{Locale, OWNER, Tenant, User};
use app::pdf::PdfTemplate;
use app::testing::{join, member_of_new_tenant};
use laravel::testing::prelude::*;

#[laravel::test]
async fn owners_update_company_settings(app: Application) -> laravel::Result<()> {
    let (tenant, owner) = member_of_new_tenant(OWNER).await?;

    app.get("/settings/company")
        .acting_as(&owner)
        .await
        .assert_ok()
        .assert_inertia()
        .component("settings/Company")
        .equals("company.name", "Acme")
        .equals("default_template", "minimal")
        .equals("templates", json!(["minimal", "classic", "receipt"]))
        .equals("logo_url", serde_json::Value::Null)
        .missing("company.db_path");

    app.put("/settings/company")
        .acting_as(&owner)
        .form([
            ("name", "Acme Trading"),
            ("phone", "091 234 5678"),
            ("locale", "en"),
            ("brand_color", "2F80ED"),
            ("default_template", "classic"),
            ("proforma_prefix", "pf"),
            ("invoice_prefix", "INV"),
        ])
        .await
        .assert_redirect();

    let tenant = Tenant::find_or_fail(tenant.id).await?;
    assert_eq!(tenant.name, "Acme Trading");
    assert_eq!(tenant.phone.as_deref(), Some("+218912345678"));
    assert_eq!(tenant.locale, Locale::En);
    assert_eq!(tenant.brand_color, "#2f80ed");
    assert_eq!(tenant.proforma_prefix, "PF");
    assert_eq!(tenant.default_template, PdfTemplate::Classic);

    app.get("/dashboard")
        .acting_as(&owner)
        .await
        .assert_inertia()
        .equals("locale", "en")
        .equals("tenant.brand", "#2f80ed");

    Ok(())
}

#[laravel::test]
async fn company_settings_require_permission_and_valid_input(app: Application) -> laravel::Result<()> {
    let (tenant, owner) = member_of_new_tenant(OWNER).await?;
    let staff = User::factory().create().await?;
    join(&tenant, &staff, "Staff").await?;

    app.get("/settings/company").acting_as(&staff).await.assert_forbidden();

    app.put("/settings/company")
        .acting_as(&owner)
        .form([
            ("name", ""),
            ("phone", "123"),
            ("locale", "fr"),
            ("brand_color", "chartreuse"),
            ("default_template", "fancy"),
            ("proforma_prefix", "P F"),
            ("invoice_prefix", "INV"),
        ])
        .await
        .assert_invalid(&[
            "name",
            "phone",
            "locale",
            "brand_color",
            "default_template",
            "proforma_prefix",
        ]);

    Ok(())
}

#[laravel::test]
async fn the_html_layout_is_saved_checked_and_cleared(app: Application) -> laravel::Result<()> {
    let (tenant, owner) = member_of_new_tenant(OWNER).await?;
    let save = async |layout: &str| {
        app.put("/settings/company")
            .acting_as(&owner)
            .form([
                ("name", "Acme"),
                ("locale", "ar"),
                ("default_template", "minimal"),
                ("proforma_prefix", "PRO"),
                ("invoice_prefix", "INV"),
                ("brand_color", "2F80ED"),
                ("html_template", layout),
            ])
            .await
    };

    save("<p>{{ invoice.number }}").await.assert_redirect();
    assert_eq!(
        Tenant::find_or_fail(tenant.id).await?.html_template.as_deref(),
        Some("<p>{{ invoice.number }}")
    );

    save("<p>{% if %}</p>").await.assert_invalid(&["html_template"]);
    save("  ").await.assert_redirect();
    assert_eq!(Tenant::find_or_fail(tenant.id).await?.html_template, None);

    Ok(())
}
