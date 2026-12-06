use laravel::auth::policy;
use laravel::model::{Faker, IntoCreate, create, factory, model};
use laravel::prelude::*;
use laravel::time::Timestamp;
use serde::{Deserialize, Serialize};

use crate::models::{Permission, TenantUser};
use crate::pdf::PdfTemplate;

#[derive(Clone, Copy, Debug, Default, PartialEq, Serialize, Deserialize, Enum)]
#[serde(rename_all = "snake_case")]
pub enum Locale {
    #[default]
    Ar,
    En,
}

#[model(connection = "central")]
pub struct Tenant {
    pub id: u64,
    pub name: String,
    pub slug: String,
    pub phone: Option<String>,
    pub address: Option<String>,
    pub logo_path: Option<String>,
    pub bank_details: Option<String>,
    #[default]
    pub default_template: PdfTemplate,
    #[serde(skip)]
    pub html_template: Option<String>,
    #[default]
    pub proforma_prefix: String,
    #[default]
    pub invoice_prefix: String,
    #[default]
    pub locale: Locale,
    #[default]
    #[serde(skip)]
    pub db_path: String,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}

impl Tenant {
    pub fn connection_name(&self) -> String {
        format!("tenant_{}", self.id)
    }
}

pub struct TenantPolicy;

#[policy]
impl TenantPolicy {
    pub fn update(member: &TenantUser, tenant: &Tenant) -> bool {
        member.tenant_id == tenant.id && member.can_do(Permission::TenantManageSettings)
    }
}

#[factory(Tenant)]
pub struct TenantFactory;

impl TenantFactory {
    fn definition(fake: &mut Faker) -> impl IntoCreate<Tenant> {
        create!(Tenant {
            name: fake.company(),
            slug: fake.unique().slug(),
        })
    }
}
