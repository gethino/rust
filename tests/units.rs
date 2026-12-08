use app::models::{InvoiceItem, OWNER, Permission, Product, Unit};
use app::testing::{in_tenant, member_of_new_tenant, member_with, proforma};
use laravel::testing::prelude::*;

#[laravel::test]
async fn units_can_be_added_renamed_and_removed(app: Application) -> laravel::Result<()> {
    let (tenant, owner) = member_of_new_tenant(OWNER).await?;

    app.get("/settings/units")
        .acting_as(&owner)
        .await
        .assert_ok()
        .assert_inertia()
        .component("settings/Units")
        .has_count("units", 11);

    app.post("/settings/units")
        .acting_as(&owner)
        .form([("name_ar", "لفة"), ("name_en", "Roll")])
        .await
        .assert_redirect();
    let roll = in_tenant(&tenant, || Unit::query().order_by(Unit::id.desc()).first_or_fail()).await?;
    assert_eq!((roll.name_ar.as_str(), roll.name_en.as_str()), ("لفة", "Roll"));

    app.put(format!("/settings/units/{}", roll.id))
        .acting_as(&owner)
        .form([("name_ar", "رول"), ("name_en", "Reel")])
        .await
        .assert_redirect();
    let renamed = in_tenant(&tenant, || Unit::find_or_fail(roll.id)).await?;
    assert_eq!(renamed.name_en, "Reel");

    app.delete(format!("/settings/units/{}", roll.id))
        .acting_as(&owner)
        .await
        .assert_redirect();
    assert!(in_tenant(&tenant, || Unit::find(roll.id)).await?.is_none());

    Ok(())
}

#[laravel::test]
async fn both_names_are_required(app: Application) -> laravel::Result<()> {
    let (_tenant, owner) = member_of_new_tenant(OWNER).await?;

    app.post("/settings/units")
        .acting_as(&owner)
        .form([("name_ar", ""), ("name_en", "Roll")])
        .await
        .assert_invalid(&["name_ar"]);

    Ok(())
}

#[laravel::test]
async fn a_unit_in_use_is_kept_and_issued_invoices_keep_their_wording(app: Application) -> laravel::Result<()> {
    let (tenant, owner) = member_of_new_tenant(OWNER).await?;
    let invoice = proforma(&tenant, &owner, 5_000).await?;

    // The invoice line uses "Piece" (id 1); renaming it must not rewrite the line.
    app.put("/settings/units/1")
        .acting_as(&owner)
        .form([("name_ar", "حبة"), ("name_en", "Each")])
        .await
        .assert_redirect();
    let line = in_tenant(&tenant, || {
        InvoiceItem::query()
            .filter(InvoiceItem::invoice_id.eq(invoice.id))
            .first_or_fail()
    })
    .await?;
    assert_eq!((line.unit_ar.as_str(), line.unit_en.as_str()), ("قطعة", "Piece"));

    app.delete("/settings/units/1")
        .acting_as(&owner)
        .await
        .assert_redirect();
    assert!(
        in_tenant(&tenant, || Unit::find(1)).await?.is_some(),
        "a unit used by an invoice stays"
    );

    // Products count as use as well.
    app.post("/products")
        .acting_as(&owner)
        .form([
            ("name", "Tiles"),
            ("product_type", "product"),
            ("unit_id", "6"),
            ("default_price", "1"),
        ])
        .await
        .assert_redirect_to("/products");
    app.delete("/settings/units/6")
        .acting_as(&owner)
        .await
        .assert_redirect();
    assert!(
        in_tenant(&tenant, || Unit::find(6)).await?.is_some(),
        "a unit used by a product stays"
    );
    assert_eq!(
        in_tenant(&tenant, || Product::query().first_or_fail()).await?.unit_id,
        6
    );

    Ok(())
}

#[laravel::test]
async fn only_managers_reach_units(app: Application) -> laravel::Result<()> {
    let (tenant, _owner) = member_of_new_tenant(OWNER).await?;
    let staff = member_with(&tenant, &[Permission::ProductsView]).await?;

    app.get("/settings/units").acting_as(&staff).await.assert_forbidden();
    app.post("/settings/units")
        .acting_as(&staff)
        .form([("name_ar", "ع"), ("name_en", "X")])
        .await
        .assert_forbidden();

    Ok(())
}
