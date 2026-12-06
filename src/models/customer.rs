use laravel::auth::policy;
use laravel::model::{Faker, IntoCreate, create, factory, model};
use laravel::prelude::*;
use laravel::time::Timestamp;
use serde::{Deserialize, Serialize};

use crate::models::{Permission, TenantUser};

#[derive(Clone, Copy, Debug, Default, PartialEq, Serialize, Deserialize, Enum)]
#[serde(rename_all = "snake_case")]
pub enum CustomerKind {
    #[default]
    Person,
    Company,
    PersonInCompany,
}

/// Lives in the tenant database; `archived_at` hides a customer without losing their invoices.
#[model]
pub struct Customer {
    pub id: u64,
    pub kind: CustomerKind,
    pub company_name: Option<String>,
    pub name: String,
    pub phone: String,
    pub email: Option<String>,
    pub address: Option<String>,
    pub archived_at: Option<Timestamp>,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
    /// A Google Maps link or a copied address. Last, as the column was added after the others.
    pub location: Option<String>,
}

pub struct CustomerPolicy;

#[policy]
impl CustomerPolicy {
    pub fn view_any(member: &TenantUser) -> bool {
        member.can_do(Permission::CustomersView)
    }

    pub fn view(member: &TenantUser, _customer: &Customer) -> bool {
        member.can_do(Permission::CustomersView)
    }

    pub fn create(member: &TenantUser) -> bool {
        member.can_do(Permission::CustomersManage)
    }

    pub fn update(member: &TenantUser, _customer: &Customer) -> bool {
        member.can_do(Permission::CustomersManage)
    }
}

#[factory(Customer)]
pub struct CustomerFactory;

impl CustomerFactory {
    fn definition(fake: &mut Faker) -> impl IntoCreate<Customer> {
        create!(Customer {
            kind: CustomerKind::Person,
            name: fake.name(),
            phone: format!("+21891{:07}", fake.number::<u32>(0..10_000_000)),
        })
    }

    pub fn archived(self) -> Self {
        self.state(|customer, _| customer.archived_at(laravel::now()))
    }
}
