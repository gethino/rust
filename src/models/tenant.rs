use laravel::auth::policy;
use laravel::db::Json;
use laravel::model::{Faker, IntoCreate, create, factory, model};
use laravel::prelude::*;
use laravel::time::Timestamp;
use serde::{Deserialize, Serialize};

use crate::models::{CountMode, PaymentMethod, Permission, TenantUser};
use crate::pdf::PdfTemplate;

#[derive(Clone, Copy, Debug, Default, PartialEq, Serialize, Deserialize, Enum)]
#[serde(rename_all = "snake_case")]
pub enum Locale {
    #[default]
    Ar,
    En,
}

/// An optional feature. The platform admin makes it available to a tenant; the tenant's owner then turns it on.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize, Enum)]
#[serde(rename_all = "snake_case")]
pub enum Module {
    InvoiceKanban,
    Pos,
    Projects,
}

impl Module {
    pub const ALL: [Self; 3] = [Self::InvoiceKanban, Self::Pos, Self::Projects];
}

#[model(connection = "central")]
pub struct Tenant {
    pub id: u64,
    pub name: String,
    pub slug: String,
    pub phone: Option<String>,
    pub address: Option<String>,
    pub logo_path: Option<String>,
    pub brand_logo_path: Option<String>,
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
    pub disabled_at: Option<Timestamp>,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
    /// The accent color of the business's screens, `#rrggbb`. Last, as the column was added after the others.
    #[default]
    pub brand_color: String,
    #[default]
    pub modules_available: Json<Vec<Module>>,
    #[default]
    pub modules_enabled: Json<Vec<Module>>,
    /// Besides cash, which the point of sale always accepts.
    #[default]
    pub pos_payment_methods: Json<Vec<PaymentMethod>>,
    #[default]
    pub register_count_mode: CountMode,
}

impl Tenant {
    pub fn connection_name(&self) -> String {
        format!("tenant_{}", self.id)
    }

    pub fn is_disabled(&self) -> bool {
        self.disabled_at.is_some()
    }

    pub fn pos_methods(&self) -> Vec<PaymentMethod> {
        PaymentMethod::ALL
            .into_iter()
            .filter(|method| *method == PaymentMethod::Cash || self.pos_payment_methods.contains(method))
            .collect()
    }

    pub fn has(&self, module: Module) -> bool {
        self.modules_available.contains(&module) && self.modules_enabled.contains(&module)
    }
}

pub struct TenantPolicy;

#[policy]
impl TenantPolicy {
    pub fn update(member: &TenantUser, tenant: &Tenant) -> bool {
        member.tenant_id == tenant.id && member.can_do(Permission::TenantManageSettings)
    }

    pub fn manage_modules(member: &TenantUser, tenant: &Tenant) -> bool {
        member.tenant_id == tenant.id && member.can_do(Permission::TenantManageModules)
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

    pub fn disabled(self) -> Self {
        self.state(|tenant, _| tenant.disabled_at(laravel::now()))
    }
}
