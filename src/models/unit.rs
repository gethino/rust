use laravel::auth::policy;
use laravel::model::model;

use crate::models::{Permission, TenantUser};

/// A unit of measure a company sells by. Lives in the tenant database; invoice lines copy its names.
#[model]
pub struct Unit {
    pub id: u64,
    pub name_ar: String,
    pub name_en: String,
}

pub struct UnitPolicy;

#[policy]
impl UnitPolicy {
    pub fn manage(member: &TenantUser) -> bool {
        member.can_do(Permission::ProductsManage)
    }
}
