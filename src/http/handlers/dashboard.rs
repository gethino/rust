use laravel::inertia::{self, Page, props};

use crate::models::{Customer, Permission, Product, TenantUser};

#[laravel::auth::page(home)]
pub async fn show() -> laravel::Result<Page> {
    let member = TenantUser::current().await?;

    let customers = if member.can_do(Permission::CustomersView) {
        Some(
            Customer::query()
                .filter(Customer::archived_at.is_null())
                .count()
                .await?,
        )
    } else {
        None
    };
    let products = if member.can_do(Permission::ProductsView) {
        Some(Product::query().filter(Product::is_active.eq(true)).count().await?)
    } else {
        None
    };

    Ok(inertia::render("Dashboard", props! { customers, products }))
}
