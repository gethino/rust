use laravel::inertia::{self, Page, props};
use laravel::model::{create, update as save};
use laravel::prelude::*;
use laravel::time::Timestamp;
use serde::Serialize;

use crate::http::handlers::exports;
use crate::http::handlers::invoices::InvoiceRow;
use crate::models::{
    Customer, CustomerKind, CustomerPolicy, Export, ExportFormat, ExportPolicy, ExportStatus, Invoice, InvoiceStatus,
    Permission, StatusFilter, TenantUser,
};
use crate::pdf::PdfTemplate;
use crate::support::phone::{self, Phone};

#[laravel::query]
#[derive(Serialize)]
pub struct CustomerFilters {
    #[default]
    #[validate(max_length(100))]
    q: String,
    #[default]
    archived: bool,
}

#[laravel::query]
#[derive(Serialize)]
pub struct CustomerInvoiceFilters {
    #[default]
    status: StatusFilter,
}

/// One of the signed-in member's exports of this customer's invoices.
#[derive(Serialize)]
struct ExportRow {
    id: u64,
    format: ExportFormat,
    template: PdfTemplate,
    status: ExportStatus,
    invoice_count: i32,
    created_at: Timestamp,
    expires_at: Timestamp,
    download_url: Option<String>,
}

/// What the customer was billed on final invoices, what they paid, and what they still owe.
#[derive(Serialize)]
struct Totals {
    invoiced: i64,
    paid: i64,
    balance: i64,
}

#[laravel::input]
#[validate(authenticated)]
pub struct CustomerForm {
    kind: CustomerKind,
    #[validate(
        required_if(kind, "person_in_company").message("required"),
        max_length(255).message("too_long::max")
    )]
    company_name: Option<String>,
    #[validate(required.message("required"), max_length(255).message("too_long::max"))]
    name: String,
    #[validate(required.message("required"), max_length(30).message("too_long::max"), Phone)]
    phone: String,
    #[transform(lowercase)]
    #[validate(email.message("email"), max_length(255).message("too_long::max"))]
    email: Option<String>,
    #[validate(max_length(1000).message("too_long::max"))]
    address: Option<String>,
}

impl CustomerForm {
    /// Only a contact person belongs to a separate company; a company's own name is `name`.
    fn company_name(&self) -> Option<&str> {
        match self.kind {
            CustomerKind::PersonInCompany => self.company_name.as_deref(),
            CustomerKind::Person | CustomerKind::Company => None,
        }
    }
}

pub async fn index(Query(filters): Query<CustomerFilters>) -> laravel::Result<Page> {
    let member = TenantUser::current().await?;
    member.authorize(CustomerPolicy::view_any, ()).await?;

    let term = filters.q.trim();
    let digits = phone::search_digits(term);
    let matches = (!term.is_empty()).then(|| {
        let by_name = Customer::name.contains(term) | Customer::company_name.contains(term);
        if digits.len() >= 3 {
            by_name | Customer::phone.contains(&digits)
        } else {
            by_name
        }
    });

    let customers = Customer::query()
        .filter(if filters.archived {
            Customer::archived_at.is_not_null()
        } else {
            Customer::archived_at.is_null()
        })
        .filter(matches)
        .order_by(Customer::name)
        .paginate(20)
        .await?
        .appends(&filters);

    Ok(inertia::render(
        "customers/Index",
        props! {
            customers,
            filters,
            can_manage => member.can_do(Permission::CustomersManage),
        },
    ))
}

pub async fn create() -> laravel::Result<Page> {
    let member = TenantUser::current().await?;
    member.authorize(CustomerPolicy::create, ()).await?;

    Ok(inertia::render(
        "customers/Form",
        props! { customer => None::<Customer> },
    ))
}

pub async fn store(Valid(form): Valid<CustomerForm>) -> laravel::Result<Redirect> {
    let member = TenantUser::current().await?;
    member.authorize(CustomerPolicy::create, ()).await?;

    create!(Customer {
        kind: form.kind,
        company_name: form.company_name(),
        name: &form.name,
        phone: phone::normalize(&form.phone),
        email: form.email.as_deref(),
        address: form.address.as_deref(),
    })
    .await?;

    inertia::flash("status", "saved")?;

    Ok(redirect!(index))
}

pub async fn show(customer: Customer, Query(filters): Query<CustomerInvoiceFilters>) -> laravel::Result<Page> {
    let member = TenantUser::current().await?;
    member.authorize(CustomerPolicy::view, &customer).await?;

    let (invoices, totals) = if member.can_do(Permission::InvoicesView) {
        let invoices = Invoice::query()
            .filter(Invoice::customer_id.eq(customer.id))
            .filter(filters.status.condition())
            .order_by(Invoice::issue_date.desc())
            .order_by(Invoice::id.desc())
            .paginate(20)
            .await?
            .appends(&filters)
            .map(InvoiceRow::from);

        (Some(invoices), Some(totals(&customer).await?))
    } else {
        (None, None)
    };

    let can_export = member.can(ExportPolicy::create, ()).await?;
    let exports = if can_export {
        Some(exports(&member, &customer).await?)
    } else {
        None
    };

    Ok(inertia::render(
        "customers/Show",
        props! {
            customer,
            invoices,
            filters,
            totals,
            exports,
            can_export,
            default_template => member.tenant.default_template,
            can_manage => member.can_do(Permission::CustomersManage),
            can_create_invoice => member.can_do(Permission::InvoicesCreateEdit),
        },
    ))
}

pub async fn edit(customer: Customer) -> laravel::Result<Page> {
    let member = TenantUser::current().await?;
    member.authorize(CustomerPolicy::update, &customer).await?;

    Ok(inertia::render("customers/Form", props! { customer => Some(customer) }))
}

pub async fn update(mut customer: Customer, Valid(form): Valid<CustomerForm>) -> laravel::Result<Redirect> {
    let member = TenantUser::current().await?;
    member.authorize(CustomerPolicy::update, &customer).await?;

    save!(customer {
        kind: form.kind,
        company_name: form.company_name().map(str::to_owned),
        name: form.name.clone(),
        phone: phone::normalize(&form.phone),
        email: form.email.clone(),
        address: form.address.clone(),
    })
    .await?;

    inertia::flash("status", "saved")?;

    Ok(redirect!(index))
}

/// The member's unexpired exports for this customer, newest first.
async fn exports(member: &TenantUser, customer: &Customer) -> laravel::Result<Vec<ExportRow>> {
    let exports = Export::query()
        .filter(
            Export::user_id.eq(member.user_id)
                & Export::customer_id.eq(customer.id)
                & Export::expires_at.gt(laravel::now().timestamp()),
        )
        .order_by(Export::id.desc())
        .limit(10)
        .get()
        .await?;

    exports
        .into_iter()
        .map(|export| {
            Ok(ExportRow {
                download_url: if export.is_downloadable() {
                    Some(route!(exports::show, &export)?)
                } else {
                    None
                },
                id: export.id,
                format: export.format,
                template: export.template,
                status: export.status,
                invoice_count: export.invoice_count,
                created_at: export.created_at,
                expires_at: export.expires_at,
            })
        })
        .collect()
}

async fn totals(customer: &Customer) -> laravel::Result<Totals> {
    let billed = Invoice::query().filter(
        Invoice::customer_id.eq(customer.id) & Invoice::status.is_in([InvoiceStatus::Final, InvoiceStatus::Paid]),
    );
    let invoiced = billed.sum::<i64>(Invoice::total_amount).await?.unwrap_or(0);
    let paid = billed.sum::<i64>(Invoice::amount_paid).await?.unwrap_or(0);

    Ok(Totals {
        invoiced,
        paid,
        balance: invoiced - paid,
    })
}
