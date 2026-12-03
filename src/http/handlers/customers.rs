use laravel::inertia::{self, Page, props};
use laravel::model::{create, update as save};
use laravel::prelude::*;
use laravel::validation::invalid;
use serde::Serialize;

use crate::models::{Customer, CustomerKind, CustomerPolicy, Permission, TenantUser};
use crate::support::phone;

#[laravel::query]
#[derive(Serialize)]
pub struct CustomerFilters {
    #[default]
    #[validate(max_length(100))]
    q: String,
    #[default]
    archived: bool,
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
    #[validate(required.message("required"), max_length(30).message("too_long::max"))]
    phone: String,
    #[transform(lowercase)]
    #[validate(email.message("email"), max_length(255).message("too_long::max"))]
    email: Option<String>,
    #[validate(max_length(1000).message("too_long::max"))]
    address: Option<String>,
}

impl CustomerForm {
    fn normalized_phone(&self) -> laravel::Result<String> {
        let phone = phone::normalize(&self.phone);
        if !phone::is_valid(&phone) {
            invalid!(phone => "phone");
        }

        Ok(phone)
    }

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
        phone: form.normalized_phone()?,
        email: form.email.as_deref(),
        address: form.address.as_deref(),
    })
    .await?;

    inertia::flash("status", "saved")?;

    Ok(redirect!(index))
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
        phone: form.normalized_phone()?,
        email: form.email.clone(),
        address: form.address.clone(),
    })
    .await?;

    inertia::flash("status", "saved")?;

    Ok(redirect!(index))
}
