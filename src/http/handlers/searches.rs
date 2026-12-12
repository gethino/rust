use laravel::prelude::*;
use serde::Serialize;

use crate::models::{Activity, Customer, Expense, Invoice, InvoiceStatus, Permission, Product, TenantUser};
use crate::support::phone;

const PER_KIND: u64 = 5;

#[laravel::query]
pub struct SearchFilters {
    #[default]
    #[validate(max_length(100))]
    q: String,
}

#[derive(Serialize)]
struct Hit {
    id: u64,
    title: String,
    subtitle: Option<String>,
    href: String,
    amount: Option<i64>,
    status: Option<InvoiceStatus>,
}

#[derive(Default, Serialize)]
pub struct Results {
    invoices: Vec<Hit>,
    customers: Vec<Hit>,
    products: Vec<Hit>,
    expenses: Vec<Hit>,
}

/// Find invoices, customers, products and expenses by what a person types, limited to what they may view.
pub async fn index(Query(filters): Query<SearchFilters>) -> laravel::Result<Json<Results>> {
    let member = TenantUser::current().await?;
    let term = filters.q.trim();
    let mut results = Results::default();
    if term.chars().count() < 2 {
        return Ok(Json(results));
    }

    let authors = TenantUser::ids_named(member.tenant_id, term).await?;

    if member.can_do(Permission::InvoicesView) {
        let matches = Invoice::proforma_number.contains(term)
            | Invoice::invoice_number.contains(term)
            | Invoice::customer_snapshot.path("name").contains(term)
            | Invoice::customer_snapshot.path("company_name").contains(term)
            | Invoice::created_by_user_id.is_in(&authors);
        let invoices = Invoice::query()
            .filter(matches)
            .order_by(Invoice::issue_date.desc())
            .order_by(Invoice::id.desc())
            .limit(PER_KIND)
            .get()
            .await?;
        results.invoices = invoices
            .into_iter()
            .map(|invoice| Hit {
                id: invoice.id,
                title: invoice.number().to_owned(),
                subtitle: Some(invoice.customer_snapshot.name.clone()),
                href: format!("/invoices/{}", invoice.id),
                amount: Some(invoice.total_amount),
                status: Some(invoice.status),
            })
            .collect();
    }

    if member.can_do(Permission::CustomersView) {
        let digits = phone::search_digits(term);
        let added = Activity::created_by(member.tenant_id, "customer", &authors).await?;
        let by_name =
            Customer::name.contains(term) | Customer::company_name.contains(term) | Customer::id.is_in(&added);
        let matches = if digits.len() >= 3 {
            by_name | Customer::phone.contains(&digits)
        } else {
            by_name
        };
        let customers = Customer::query()
            .filter(matches)
            .filter(Customer::archived_at.is_null())
            .order_by(Customer::name)
            .limit(PER_KIND)
            .get()
            .await?;
        results.customers = customers
            .into_iter()
            .map(|customer| Hit {
                id: customer.id,
                title: customer.company_name.clone().unwrap_or_else(|| customer.name.clone()),
                subtitle: customer.company_name.as_ref().map(|_| customer.name.clone()),
                href: format!("/customers/{}", customer.id),
                amount: None,
                status: None,
            })
            .collect();
    }

    if member.can_do(Permission::ProductsView) {
        let added = Activity::created_by(member.tenant_id, "product", &authors).await?;
        let products = Product::query()
            .filter(Product::name.contains(term) | Product::category.contains(term) | Product::id.is_in(&added))
            .order_by(Product::name)
            .limit(PER_KIND)
            .get()
            .await?;
        results.products = products
            .into_iter()
            .map(|product| Hit {
                id: product.id,
                href: format!("/products?{}", encode_query(&product.name)),
                title: product.name,
                subtitle: product.category,
                amount: Some(product.default_price),
                status: None,
            })
            .collect();
    }

    if member.can_do(Permission::ExpensesView) {
        let expenses = Expense::query()
            .filter(
                Expense::title.contains(term)
                    | Expense::notes.contains(term)
                    | Expense::created_by_user_id.is_in(&authors),
            )
            .order_by(Expense::spent_at.desc())
            .order_by(Expense::id.desc())
            .limit(PER_KIND)
            .get()
            .await?;
        results.expenses = expenses
            .into_iter()
            .map(|expense| Hit {
                id: expense.id,
                href: format!(
                    "/expenses?month=all&{}&expense={}",
                    encode_query(&expense.title),
                    expense.id
                ),
                subtitle: Some(expense.spent_at.to_string()),
                title: expense.title,
                amount: Some(expense.amount),
                status: None,
            })
            .collect();
    }

    Ok(Json(results))
}

/// `q=<text>` with the text percent-encoded, for list links that filter by name.
fn encode_query(text: &str) -> String {
    let encoded: String = text
        .bytes()
        .map(|byte| match byte {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'_' | b'.' | b'~' => (byte as char).to_string(),
            _ => format!("%{byte:02X}"),
        })
        .collect();

    format!("q={encoded}")
}
