use std::collections::BTreeSet;

use laravel::inertia::{self, Page, props};
use laravel::model::{create, update as save};
use laravel::numeric::Decimal;
use laravel::prelude::*;
use laravel::validation::invalid;
use serde::Serialize;

use crate::activity;
use crate::http::handlers::activities;
use crate::models::{Permission, Product, ProductPolicy, ProductType, TenantUser, Unit};
use crate::support::money;

#[laravel::query]
#[derive(Serialize)]
pub struct ProductFilters {
    #[default]
    #[validate(max_length(100))]
    q: String,
    #[default]
    inactive: bool,
}

#[laravel::input]
#[validate(authenticated)]
pub struct ProductForm {
    #[validate(required.message("required"), max_length(255).message("too_long::max"))]
    name: String,
    #[validate(max_length(100).message("too_long::max"))]
    category: Option<String>,
    product_type: ProductType,
    #[validate(exists(Unit::id).message("unit"))]
    unit_id: u64,
    #[validate(
        required.message("required"),
        decimal(0, 3).message("money"),
        min_value(0).message("not_negative"),
        max_value(1_000_000_000).message("too_large"),
        invalid = "money"
    )]
    default_price: Decimal,
    #[serde(default)]
    is_active: bool,
}

impl ProductForm {
    fn price(&self) -> laravel::Result<i64> {
        let Some(dirhams) = money::to_milli(&self.default_price) else {
            invalid!(default_price => "money");
        };

        Ok(dirhams)
    }
}

pub async fn index(Query(filters): Query<ProductFilters>) -> laravel::Result<Page> {
    let member = TenantUser::current().await?;
    member.authorize(ProductPolicy::view_any, ()).await?;

    let term = filters.q.trim();
    let products = Product::query()
        .filter(Product::is_active.eq(!filters.inactive))
        .filter((!term.is_empty()).then(|| Product::name.contains(term) | Product::category.contains(term)))
        .order_by(Product::name)
        .paginate(20)
        .await?
        .appends(&filters);

    Ok(inertia::render(
        "products/Index",
        props! {
            products,
            filters,
            units => Unit::query().order_by(Unit::id).get().await?,
            can_manage => member.can_do(Permission::ProductsManage),
        },
    ))
}

pub async fn create() -> laravel::Result<Page> {
    let member = TenantUser::current().await?;
    member.authorize(ProductPolicy::create, ()).await?;

    form_page(None).await
}

pub async fn store(Valid(form): Valid<ProductForm>) -> laravel::Result<Redirect> {
    let member = TenantUser::current().await?;
    member.authorize(ProductPolicy::create, ()).await?;

    let product = create!(Product {
        name: &form.name,
        category: form.category.as_deref(),
        product_type: form.product_type,
        unit_id: form.unit_id,
        default_price: form.price()?,
        is_active: form.is_active,
    })
    .await?;
    activity::log("product.created", Some(("product", product.id, &product.name)), None).await;

    inertia::flash("status", "saved")?;

    Ok(redirect!(index))
}

pub async fn edit(product: Product) -> laravel::Result<Page> {
    let member = TenantUser::current().await?;
    member.authorize(ProductPolicy::update, &product).await?;

    form_page(Some(product)).await
}

pub async fn update(mut product: Product, Valid(form): Valid<ProductForm>) -> laravel::Result<Redirect> {
    let member = TenantUser::current().await?;
    member.authorize(ProductPolicy::update, &product).await?;

    save!(product {
        name: form.name.clone(),
        category: form.category.clone(),
        product_type: form.product_type,
        unit_id: form.unit_id,
        default_price: form.price()?,
        is_active: form.is_active,
    })
    .await?;
    activity::log("product.updated", Some(("product", product.id, &product.name)), None).await;

    inertia::flash("status", "saved")?;

    Ok(redirect!(index))
}

async fn form_page(product: Option<Product>) -> laravel::Result<Page> {
    let id = product.as_ref().map_or(0, |product| product.id);
    let tenant_id: u64 = laravel::context::get("tenant_id").unwrap_or_default();
    let categories: BTreeSet<String> = Product::query()
        .filter(Product::category.is_not_null())
        .pluck(Product::category)
        .await?
        .into_iter()
        .flatten()
        .collect();

    Ok(inertia::render(
        "products/Form",
        props! {
            product,
            activity => inertia::optional(async move || activities::of(tenant_id, "product", id).await),
            categories,
            units => Unit::query().order_by(Unit::id).get().await?,
        },
    ))
}
