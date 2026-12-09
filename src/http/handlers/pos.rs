use laravel::inertia::{self, Page, props};
use laravel::prelude::*;

use crate::http::handlers::invoices::{CustomerOption, ProductOption};
use crate::models::{Customer, InvoicePolicy, Product, TenantUser};

pub async fn show() -> laravel::Result<Page> {
    let member = TenantUser::current().await?;
    member.authorize(InvoicePolicy::sell, ()).await?;

    let walk_in = Customer::walk_in(member.tenant.locale).await?;
    let customers: Vec<CustomerOption> = Customer::query()
        .filter(Customer::archived_at.is_null())
        .order_by(Customer::name)
        .get()
        .await?
        .into_iter()
        .map(|customer| CustomerOption {
            id: customer.id,
            name: customer.name,
            company_name: customer.company_name,
            phone: customer.phone,
        })
        .collect();
    let products: Vec<ProductOption> = Product::query()
        .filter(Product::is_active.eq(true))
        .order_by(Product::name)
        .get()
        .await?
        .into_iter()
        .map(|product| ProductOption {
            id: product.id,
            name: product.name,
            category: product.category,
            unit_id: product.unit_id,
            default_price: product.default_price,
        })
        .collect();

    Ok(inertia::render(
        "pos/Index",
        props! {
            customers,
            products,
            walk_in_id => walk_in.id,
            payment_methods => member.tenant.pos_methods(),
        },
    ))
}
