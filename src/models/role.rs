use laravel::auth::{Access, policy};
use laravel::db::Json;
use laravel::model::{BelongsTo, Faker, IntoCreate, create, factory, model};
use laravel::prelude::*;
use laravel::time::Timestamp;
use serde::{Deserialize, Serialize};

use crate::models::{Locale, Module, Tenant, TenantUser};

#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, Serialize, Deserialize, Enum)]
pub enum Permission {
    #[serde(rename = "customers.view")]
    CustomersView,
    #[serde(rename = "customers.manage")]
    CustomersManage,
    #[serde(rename = "products.view")]
    ProductsView,
    #[serde(rename = "products.manage")]
    ProductsManage,
    #[serde(rename = "invoices.view")]
    InvoicesView,
    #[serde(rename = "invoices.create_edit")]
    InvoicesCreateEdit,
    #[serde(rename = "invoices.finalize")]
    InvoicesFinalize,
    #[serde(rename = "invoices.void")]
    InvoicesVoid,
    #[serde(rename = "invoices.bulk_export")]
    InvoicesBulkExport,
    #[serde(rename = "invoices.board")]
    InvoicesBoard,
    #[serde(rename = "pos.sell")]
    PosSell,
    #[serde(rename = "registers.manage")]
    RegistersManage,
    #[serde(rename = "payments.view")]
    PaymentsView,
    #[serde(rename = "payments.record")]
    PaymentsRecord,
    #[serde(rename = "payments.reverse")]
    PaymentsReverse,
    #[serde(rename = "expenses.view")]
    ExpensesView,
    #[serde(rename = "expenses.manage")]
    ExpensesManage,
    #[serde(rename = "projects.view")]
    ProjectsView,
    #[serde(rename = "projects.manage")]
    ProjectsManage,
    #[serde(rename = "reports.view_sales")]
    ReportsViewSales,
    #[serde(rename = "reports.view_profit_loss")]
    ReportsViewProfitLoss,
    #[serde(rename = "tenant.manage_settings")]
    TenantManageSettings,
    #[serde(rename = "tenant.manage_members_roles")]
    TenantManageMembersRoles,
    #[serde(rename = "tenant.manage_modules")]
    TenantManageModules,
}

impl Permission {
    pub const ALL: [Self; 24] = [
        Self::CustomersView,
        Self::CustomersManage,
        Self::ProductsView,
        Self::ProductsManage,
        Self::InvoicesView,
        Self::InvoicesCreateEdit,
        Self::InvoicesFinalize,
        Self::InvoicesVoid,
        Self::InvoicesBulkExport,
        Self::InvoicesBoard,
        Self::PosSell,
        Self::RegistersManage,
        Self::PaymentsView,
        Self::PaymentsRecord,
        Self::PaymentsReverse,
        Self::ExpensesView,
        Self::ExpensesManage,
        Self::ProjectsView,
        Self::ProjectsManage,
        Self::ReportsViewSales,
        Self::ReportsViewProfitLoss,
        Self::TenantManageSettings,
        Self::TenantManageMembersRoles,
        Self::TenantManageModules,
    ];

    /// The module that must be active for this permission to count; none for core permissions.
    pub fn module(self) -> Option<Module> {
        match self {
            Self::InvoicesBoard => Some(Module::InvoiceKanban),
            Self::PosSell | Self::RegistersManage => Some(Module::Pos),
            Self::ProjectsView | Self::ProjectsManage => Some(Module::Projects),
            _ => None,
        }
    }

    pub fn is_active_for(self, tenant: &Tenant) -> bool {
        self.module().is_none_or(|module| tenant.has(module))
    }
}

pub const OWNER: &str = "Owner";

#[model(connection = "central")]
pub struct Role {
    pub id: u64,
    pub tenant_id: u64,
    pub name: String,
    #[default]
    pub is_system: bool,
    pub permissions: Json<Vec<Permission>>,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,

    #[belongs_to]
    pub tenant: BelongsTo<Tenant>,
}

impl Role {
    pub fn is_owner(&self) -> bool {
        self.is_system && self.name == OWNER
    }

    /// System roles are stored under fixed English names; this is the name a reader sees.
    pub fn label(&self, locale: Locale) -> &str {
        match (self.is_system, locale, self.name.as_str()) {
            (true, Locale::Ar, OWNER) => "مالك",
            (true, Locale::Ar, "Accountant") => "محاسب",
            (true, Locale::Ar, "Staff") => "موظف",
            _ => &self.name,
        }
    }

    pub fn allows(&self, permission: Permission) -> bool {
        self.is_owner() || self.permissions.contains(&permission)
    }

    /// The roles every new tenant starts with.
    pub fn defaults() -> [(&'static str, Vec<Permission>); 3] {
        use Permission::*;

        [
            (OWNER, Permission::ALL.to_vec()),
            (
                "Accountant",
                vec![
                    CustomersView,
                    ProductsView,
                    InvoicesView,
                    InvoicesCreateEdit,
                    InvoicesFinalize,
                    InvoicesVoid,
                    InvoicesBulkExport,
                    InvoicesBoard,
                    PosSell,
                    RegistersManage,
                    PaymentsView,
                    PaymentsRecord,
                    PaymentsReverse,
                    ExpensesView,
                    ExpensesManage,
                    ProjectsView,
                    ProjectsManage,
                    ReportsViewSales,
                    ReportsViewProfitLoss,
                ],
            ),
            (
                "Staff",
                vec![
                    CustomersView,
                    CustomersManage,
                    ProductsView,
                    InvoicesView,
                    InvoicesCreateEdit,
                    PaymentsView,
                    PaymentsRecord,
                    ProjectsView,
                ],
            ),
        ]
    }
}

pub struct RolePolicy;

#[policy]
impl RolePolicy {
    pub fn view_any(member: &TenantUser) -> bool {
        member.can_do(Permission::TenantManageMembersRoles)
    }

    pub fn create(member: &TenantUser) -> bool {
        member.can_do(Permission::TenantManageMembersRoles)
    }

    pub fn update(member: &TenantUser, role: &Role) -> Access {
        if member.tenant_id != role.tenant_id {
            return Access::deny_as_not_found();
        }

        if role.is_owner() {
            return Access::deny("owner_role_locked");
        }

        Access::from(member.can_do(Permission::TenantManageMembersRoles))
    }

    pub async fn delete(member: &TenantUser, role: &Role) -> laravel::Result<Access> {
        if member.tenant_id != role.tenant_id {
            return Ok(Access::deny_as_not_found());
        }

        if !member.can_do(Permission::TenantManageMembersRoles) {
            return Ok(Access::from(false));
        }

        if role.is_system {
            return Ok(Access::deny("system_role_locked"));
        }

        if TenantUser::query()
            .filter(TenantUser::role_id.eq(role.id))
            .exists()
            .await?
        {
            return Ok(Access::deny("role_in_use"));
        }

        Ok(Access::allow())
    }
}

#[factory(Role)]
pub struct RoleFactory;

impl RoleFactory {
    fn definition(fake: &mut Faker) -> impl IntoCreate<Role> {
        create!(Role {
            tenant: Tenant::factory(),
            name: fake.unique().word(),
            permissions: Json(Vec::<Permission>::new()),
        })
    }
}
