use laravel::auth::{Access, policy};
use laravel::model::{BelongsTo, Faker, IntoCreate, create, factory, model};
use laravel::prelude::*;
use laravel::time::Timestamp;

use crate::models::{Permission, Role, Tenant, TenantUser};

#[model(connection = "central")]
pub struct TenantInvitation {
    pub id: u64,
    pub tenant_id: u64,
    pub role_id: u64,
    pub email: String,
    pub invited_by_user_id: Option<u64>,
    pub expires_at: Timestamp,
    pub accepted_at: Option<Timestamp>,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,

    #[belongs_to]
    pub tenant: BelongsTo<Tenant>,
    #[belongs_to]
    pub role: BelongsTo<Role>,
}

impl TenantInvitation {
    pub fn is_pending(&self) -> bool {
        self.accepted_at.is_none() && self.expires_at > laravel::now().into()
    }
}

pub struct InvitationPolicy;

#[policy]
impl InvitationPolicy {
    pub fn create(member: &TenantUser, role: &Role) -> Access {
        if member.tenant_id != role.tenant_id {
            return Access::deny_as_not_found();
        }

        if role.is_owner() && !member.is_owner() {
            return Access::deny("owner_only");
        }

        Access::from(member.can_do(Permission::TenantManageMembersRoles))
    }

    pub fn update(member: &TenantUser, invitation: &TenantInvitation) -> Access {
        Self::delete(member, invitation)
    }

    pub fn delete(member: &TenantUser, invitation: &TenantInvitation) -> Access {
        if member.tenant_id != invitation.tenant_id {
            return Access::deny_as_not_found();
        }

        Access::from(member.can_do(Permission::TenantManageMembersRoles))
    }
}

#[factory(TenantInvitation)]
pub struct TenantInvitationFactory;

impl TenantInvitationFactory {
    fn definition(fake: &mut Faker) -> impl IntoCreate<TenantInvitation> {
        create!(TenantInvitation {
            tenant: Tenant::factory(),
            role: Role::factory(),
            email: fake.unique().email(),
            expires_at: laravel::now() + 7.days(),
        })
    }
}

impl TenantInvitation {
    pub fn url(&self) -> laravel::Result<String> {
        laravel::url::temporary_signed_route(crate::http::handlers::invitations::show, self.expires_at, self)
    }
}
