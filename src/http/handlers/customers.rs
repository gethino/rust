use std::collections::BTreeSet;

use laravel::db;
use laravel::inertia::{self, Page, props};
use laravel::model::{create, update as save};
use laravel::prelude::*;
use laravel::time::Timestamp;
use serde::{Deserialize, Serialize};

use crate::activity;
use crate::http::handlers::invoices::InvoiceRow;
use crate::http::handlers::{activities, exports};
use crate::models::{
    Customer, CustomerKind, CustomerPolicy, Export, ExportFormat, ExportPolicy, ExportStatus, Invoice, InvoiceStatus,
    Permission, StatusFilter, TenantUser,
};
use crate::pdf::PdfTemplate;
use crate::support::phone::{self, Phone};
use crate::support::sort::Direction;

#[laravel::query]
#[derive(Serialize)]
pub struct CustomerFilters {
    #[default]
    #[validate(max_length(100))]
    q: String,
    #[default]
    archived: bool,
    sort: Option<CustomerSort>,
    dir: Option<Direction>,
}

#[derive(Clone, Copy, Debug, Serialize, Deserialize, Enum)]
#[serde(rename_all = "snake_case")]
enum CustomerSort {
    Name,
    Phone,
    Email,
}

#[laravel::query]
#[derive(Clone, Serialize)]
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
    #[validate(max_length(2000).message("too_long::max"))]
    location: Option<String>,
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

    let ordered = Customer::query()
        .filter(if filters.archived {
            Customer::archived_at.is_not_null()
        } else {
            Customer::archived_at.is_null()
        })
        .filter(matches);
    let ordered = match (
        filters.sort.unwrap_or(CustomerSort::Name),
        filters.dir.unwrap_or(Direction::Asc),
    ) {
        (CustomerSort::Name, Direction::Asc) => ordered.order_by(Customer::name),
        (CustomerSort::Name, Direction::Desc) => ordered.order_by(Customer::name.desc()),
        (CustomerSort::Phone, Direction::Asc) => ordered.order_by(Customer::phone).order_by(Customer::name),
        (CustomerSort::Phone, Direction::Desc) => ordered.order_by(Customer::phone.desc()).order_by(Customer::name),
        (CustomerSort::Email, Direction::Asc) => ordered.order_by(Customer::email).order_by(Customer::name),
        (CustomerSort::Email, Direction::Desc) => ordered.order_by(Customer::email.desc()).order_by(Customer::name),
    };
    let customers = ordered.paginate(20).await?.appends(&filters);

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
        props! { customer => None::<Customer>, companies => company_names().await? },
    ))
}

pub async fn store(Valid(form): Valid<CustomerForm>) -> laravel::Result<Redirect> {
    let member = TenantUser::current().await?;
    member.authorize(CustomerPolicy::create, ()).await?;

    let customer = create!(Customer {
        kind: form.kind,
        company_name: form.company_name(),
        name: &form.name,
        phone: phone::normalize(&form.phone),
        email: form.email.as_deref(),
        address: form.address.as_deref(),
        location: form.location.as_deref(),
    })
    .await?;
    activity::log(
        "customer.created",
        Some(("customer", customer.id, &customer.name)),
        None,
    )
    .await;

    inertia::flash("status", "saved")?;

    Ok(redirect!(index))
}

pub async fn show(customer: Customer, Query(filters): Query<CustomerInvoiceFilters>) -> laravel::Result<Page> {
    let member = TenantUser::current().await?;
    member.authorize(CustomerPolicy::view, &customer).await?;

    // Lazy, so the Downloads card's polling (a partial reload of `exports`) skips the invoice queries. Inertia
    // evaluates them after the tenant middleware has returned, so each runs on the tenant's connection itself.
    let can_view_invoices = member.can_do(Permission::InvoicesView);
    let can_export = member.can(ExportPolicy::create, ()).await?;
    let (customer_id, user_id, tenant_id) = (customer.id, member.user_id, member.tenant_id);
    let connection = member.tenant.connection_name();

    Ok(inertia::render(
        "customers/Show",
        props! {
            customer,
            activity => inertia::optional(async move || activities::of(tenant_id, "customer", customer_id).await),
            invoices => inertia::lazy({
                let (connection, filters) = (connection.clone(), filters.clone());
                async move || -> laravel::Result<Option<_>> {
                    if !can_view_invoices {
                        return Ok(None);
                    }
                    let invoices = db::using_connection(&connection, async {
                        Invoice::query()
                            .filter(Invoice::customer_id.eq(customer_id))
                            .filter(filters.status.condition())
                            .order_by(Invoice::issue_date.desc())
                            .order_by(Invoice::id.desc())
                            .paginate(20)
                            .await
                    })
                    .await?;

                    Ok(Some(invoices.appends(&filters).map(InvoiceRow::from)))
                }
            }),
            filters,
            totals => inertia::lazy({
                let connection = connection.clone();
                async move || -> laravel::Result<Option<Totals>> {
                    if !can_view_invoices {
                        return Ok(None);
                    }
                    db::using_connection(&connection, totals(customer_id)).await.map(Some)
                }
            }),
            exports => inertia::lazy(async move || -> laravel::Result<Option<Vec<ExportRow>>> {
                if !can_export {
                    return Ok(None);
                }
                db::using_connection(&connection, exports(user_id, customer_id)).await.map(Some)
            }),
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

    Ok(inertia::render(
        "customers/Form",
        props! { customer => Some(customer), companies => company_names().await? },
    ))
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
        location: form.location.clone(),
    })
    .await?;
    activity::log(
        "customer.updated",
        Some(("customer", customer.id, &customer.name)),
        None,
    )
    .await;

    inertia::flash("status", "saved")?;

    Ok(redirect!(index))
}

/// Companies already on file, to suggest when entering a contact person: companies themselves and the
/// company names written on contacts.
async fn company_names() -> laravel::Result<Vec<String>> {
    let mut names: BTreeSet<String> = Customer::query()
        .filter(Customer::company_name.is_not_null())
        .pluck(Customer::company_name)
        .await?
        .into_iter()
        .flatten()
        .collect();
    names.extend(
        Customer::query()
            .filter(Customer::kind.eq(CustomerKind::Company))
            .pluck(Customer::name)
            .await?,
    );

    Ok(names.into_iter().collect())
}

/// The user's unexpired exports for this customer, newest first.
async fn exports(user_id: u64, customer_id: u64) -> laravel::Result<Vec<ExportRow>> {
    let exports = Export::query()
        .filter(
            Export::user_id.eq(user_id)
                & Export::customer_id.eq(customer_id)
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

async fn totals(customer_id: u64) -> laravel::Result<Totals> {
    let billed = Invoice::query().filter(
        Invoice::customer_id.eq(customer_id) & Invoice::status.is_in([InvoiceStatus::Final, InvoiceStatus::Paid]),
    );
    let invoiced = billed.sum::<i64>(Invoice::total_amount).await?.unwrap_or(0);
    let paid = billed.sum::<i64>(Invoice::amount_paid).await?.unwrap_or(0);

    Ok(Totals {
        invoiced,
        paid,
        balance: invoiced - paid,
    })
}
