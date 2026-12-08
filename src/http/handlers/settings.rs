use laravel::prelude::*;

use crate::http::handlers::{company, members, units};
use crate::models::{Permission, TenantUser};

/// The settings landing: the first section this member may open.
pub async fn show() -> laravel::Result<Redirect> {
    let member = TenantUser::current().await?;

    if member.can_do(Permission::TenantManageSettings) {
        Ok(redirect!(company::edit))
    } else if member.can_do(Permission::ProductsManage) {
        Ok(redirect!(units::index))
    } else if member.can_do(Permission::TenantManageMembersRoles) {
        Ok(redirect!(members::index))
    } else {
        laravel::abort!(403)
    }
}
