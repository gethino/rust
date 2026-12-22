use laravel::inertia;
use laravel::numeric::Decimal;
use laravel::prelude::*;
use laravel::validation::{Rule, Rules, ValidatesRequest, invalid};
use serde_json::json;

use crate::actions::invoices::{self, Draft, Line};
use crate::http::handlers::pos;
use crate::models::{Customer, InvoicePolicy, PaymentMethod, Product, Register, TenantUser};
use crate::rules::Rejected;
use crate::support::money;

#[laravel::input]
pub struct SaleForm {
    #[validate(exists(Customer::id).message("customer"))]
    customer_id: Option<u64>,
    method: PaymentMethod,
    #[serde(default)]
    #[validate(required.message("no_items"), max_items(200).message("too_many_items"))]
    items: Vec<SaleItem>,
}

#[laravel::input]
pub struct SaleItem {
    #[validate(required.message("required"), exists(Product::id).message("product"))]
    product_id: u64,
    #[validate(
        required.message("required"),
        decimal(0, 3).message("quantity"),
        min_value(0.001).message("quantity"),
        max_value(1_000_000).message("too_large"),
        invalid = "quantity"
    )]
    quantity: Decimal,
    /// The price agreed at the counter; the product's default price when left out.
    #[validate(
        decimal(0, 3).message("money"),
        min_value(0).message("not_negative"),
        max_value(1_000_000_000).message("too_large"),
        invalid = "money"
    )]
    unit_price: Option<Decimal>,
}

impl ValidatesRequest for SaleForm {
    /// Before any rule runs, so its errors can't reveal prices to a member who may not sell.
    async fn authorize(_: &Request) -> laravel::Result<bool> {
        TenantUser::current().await?.authorize(InvoicePolicy::sell, ()).await?;

        Ok(true)
    }

    async fn rules(&self, _: &Request, rules: Rules) -> laravel::Result<Rules> {
        let member = TenantUser::current().await?;

        if !member.tenant.pos_methods().contains(&self.method) {
            return Ok(rules.field("method", [Rule::custom(Rejected("payment_method"))]));
        }

        Ok(rules)
    }
}

pub async fn store(Valid(form): Valid<SaleForm>) -> laravel::Result<Redirect> {
    let member = TenantUser::current().await?;
    let Some(register) = Register::open_for(member.user_id).await? else {
        invalid!(register => "register_closed");
    };
    let customer_id = match form.customer_id {
        Some(id) => id,
        None => Customer::walk_in(member.tenant.locale).await?.id,
    };

    let ids: Vec<u64> = form.items.iter().map(|item| item.product_id).collect();
    let products = Product::query()
        .filter(Product::id.is_in(&ids) & Product::is_active.eq(true))
        .get()
        .await?;
    let mut lines = Vec::new();
    for item in &form.items {
        let Some(product) = products.iter().find(|product| product.id == item.product_id) else {
            invalid!(items => "product");
        };
        let Some(quantity) = money::to_milli(&item.quantity) else {
            invalid!(items => "quantity");
        };

        let unit_price = match &item.unit_price {
            Some(price) => {
                let Some(milli) = money::to_milli(price) else {
                    invalid!(items => "money");
                };
                milli
            }
            None => product.default_price,
        };

        lines.push(Line {
            product_id: Some(product.id),
            description: product.name.clone(),
            unit_id: product.unit_id,
            quantity,
            unit_price,
        });
    }

    let draft = Draft {
        customer_id,
        issue_date: crate::support::dates::today(),
        due_date: None,
        discount: 0,
        notes: None,
        project_id: None,
        lines,
    };
    if draft.total().is_none_or(|total| total <= 0) {
        invalid!(items => "zero_total");
    }

    let invoice = invoices::sell(&member, &register, draft, form.method).await?;
    inertia::flash("sale", json!({ "id": invoice.id, "number": invoice.number() }))?;

    Ok(redirect!(pos::show))
}
