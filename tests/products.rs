use app::models::{OWNER, Permission, Product};
use app::testing::{in_tenant, member_of_new_tenant, member_with};
use laravel::model::create;
use laravel::testing::prelude::*;

#[laravel::test]
async fn products_store_prices_as_dirhams(app: Application) -> laravel::Result<()> {
    let (tenant, owner) = member_of_new_tenant(OWNER).await?;

    app.post("/products")
        .acting_as(&owner)
        .form([
            ("name", "Ceramic tiles"),
            ("category", "Flooring"),
            ("product_type", "product"),
            ("unit_id", "6"),
            ("default_price", "12.5"),
        ])
        .await
        .assert_redirect();

    let product = in_tenant(&tenant, || Product::query().first_or_fail()).await?;
    assert_eq!(product.default_price, 12_500);
    assert_eq!(product.unit_id, 6);
    assert_eq!(product.category.as_deref(), Some("Flooring"));
    assert!(
        !product.is_active,
        "an unticked toggle is not sent, so the product is inactive"
    );

    Ok(())
}

#[laravel::test]
async fn prices_have_at_most_three_decimals_and_are_not_negative(app: Application) -> laravel::Result<()> {
    let (_, owner) = member_of_new_tenant(OWNER).await?;

    for price in ["1.2345", "-1", "abc", "2000000000"] {
        app.post("/products")
            .acting_as(&owner)
            .form([
                ("name", "Tiles"),
                ("product_type", "product"),
                ("unit_id", "1"),
                ("default_price", price),
            ])
            .await
            .assert_invalid(&["default_price"]);
    }

    Ok(())
}

#[laravel::test]
async fn the_list_splits_active_and_inactive_and_searches_categories(app: Application) -> laravel::Result<()> {
    let (tenant, owner) = member_of_new_tenant(OWNER).await?;
    in_tenant(&tenant, || async {
        create!(Product::factory() { name: "Tiles", category: "Flooring" }).await?;
        create!(Product::factory() { name: "Grout" }).await?;
        Product::factory().inactive().create().await?;
        Ok::<_, laravel::Error>(())
    })
    .await?;

    app.get("/products")
        .acting_as(&owner)
        .await
        .assert_inertia()
        .component("products/Index")
        .has_count("products.data", 2);

    app.get("/products?q=floor")
        .acting_as(&owner)
        .await
        .assert_inertia()
        .has_count("products.data", 1)
        .equals("products.data.0.name", "Tiles");

    app.get("/products?inactive=true")
        .acting_as(&owner)
        .await
        .assert_inertia()
        .has_count("products.data", 1);

    Ok(())
}

#[laravel::test]
async fn products_are_edited_with_known_categories_offered(app: Application) -> laravel::Result<()> {
    let (tenant, owner) = member_of_new_tenant(OWNER).await?;
    let product = in_tenant(&tenant, || async {
        create!(Product::factory() { category: "Flooring" }).await?;
        create!(Product::factory() { category: "Flooring" }).await?;
        create!(Product::factory() { category: "Paint" }).await
    })
    .await?;

    app.get("/products")
        .acting_as(&owner)
        .await
        .assert_inertia()
        .equals("categories", json!(["Flooring", "Paint"]))
        .has_count("units", 11);

    app.put(format!("/products/{}", product.id))
        .acting_as(&owner)
        .form([
            ("name", "Labour"),
            ("category", ""),
            ("product_type", "service"),
            ("unit_id", "9"),
            ("default_price", "25"),
            ("is_active", "1"),
        ])
        .await
        .assert_redirect();

    let product = in_tenant(&tenant, || Product::find_or_fail(product.id)).await?;
    assert_eq!(product.name, "Labour");
    assert_eq!(product.category, None);
    assert_eq!(product.default_price, 25_000);
    assert!(product.is_active);

    Ok(())
}

#[laravel::test]
async fn viewers_cannot_manage_products(app: Application) -> laravel::Result<()> {
    let (tenant, _) = member_of_new_tenant(OWNER).await?;
    let product = in_tenant(&tenant, || Product::factory().create()).await?;
    let viewer = member_with(&tenant, &[Permission::ProductsView]).await?;
    let outsider = member_with(&tenant, &[Permission::CustomersView]).await?;

    app.get("/products").acting_as(&viewer).await.assert_ok();
    app.post("/products")
        .acting_as(&viewer)
        .form([
            ("name", "Labour"),
            ("product_type", "service"),
            ("unit_id", "9"),
            ("default_price", "25"),
        ])
        .await
        .assert_forbidden();
    app.put(format!("/products/{}", product.id))
        .acting_as(&viewer)
        .form([
            ("name", "Labour"),
            ("product_type", "service"),
            ("unit_id", "9"),
            ("default_price", "25"),
        ])
        .await
        .assert_forbidden();
    app.get("/products").acting_as(&outsider).await.assert_forbidden();

    Ok(())
}

#[laravel::test]
async fn a_new_product_is_flashed_so_the_open_form_can_pick_it(app: Application) -> laravel::Result<()> {
    let (tenant, owner) = member_of_new_tenant(OWNER).await?;

    let page = app
        .post("/products")
        .acting_as(&owner)
        .header("referer", "/invoices/create")
        .form([
            ("name", "Grout"),
            ("product_type", "product"),
            ("unit_id", "1"),
            ("default_price", "8"),
        ])
        .follow_redirects()
        .await;

    let product = in_tenant(&tenant, || Product::query().first_or_fail()).await?;
    page.assert_inertia().flash("product.id", product.id);

    Ok(())
}
