use laravel::auth::{Access, Authorizable, policy};
use laravel::model::{BelongsTo, Faker, IntoCreate, create, factory, model};
use laravel::time::Timestamp;

use crate::models::{Permission, Role, Tenant, User};

#[model(connection = "central")]
pub struct TenantUser {
    pub id: u64,
    pub tenant_id: u64,
    pub user_id: u64,
    pub role_id: u64,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,

    #[belongs_to]
    pub tenant: BelongsTo<Tenant>,
    #[belongs_to]
    pub user: BelongsTo<User>,
    #[belongs_to]
    pub role: BelongsTo<Role>,
}

impl Authorizable for TenantUser {}

impl TenantUser {
    /// The signed-in user's membership in the current tenant, with its tenant and role loaded.
    pub async fn current() -> laravel::Result<Self> {
        let Some(tenant_id) = laravel::context::get::<u64>("tenant_id") else {
            laravel::abort!(404);
        };
        let Some(user_id) = laravel::context::get::<u64>("user_id") else {
            laravel::abort!(401);
        };

        Self::membership(user_id, tenant_id)
            .await?
            .ok_or_else(|| laravel::abort(404))
    }

    /// The ids of this company's members whose name or username contains `term`, for finding what they created.
    pub async fn ids_named(tenant_id: u64, term: &str) -> laravel::Result<Vec<u64>> {
        let users: Vec<u64> = User::query()
            .filter(User::name.contains(term) | User::username.contains(term))
            .get()
            .await?
            .into_iter()
            .map(|user| user.id)
            .collect();
        if users.is_empty() {
            return Ok(users);
        }

        Ok(Self::query()
            .filter(Self::tenant_id.eq(tenant_id) & Self::user_id.is_in(&users))
            .get()
            .await?
            .into_iter()
            .map(|member| member.user_id)
            .collect())
    }

    pub fn can_do(&self, permission: Permission) -> bool {
        permission.is_active_for(&self.tenant) && self.role.allows(permission)
    }

    pub fn is_owner(&self) -> bool {
        self.role.is_owner()
    }

    pub async fn owners_count(tenant_id: u64) -> laravel::Result<u64> {
        let owner = Role::query()
            .filter(Role::tenant_id.eq(tenant_id) & Role::is_system.eq(true) & Role::name.eq(crate::models::OWNER))
            .first_or_fail()
            .await?;

        TenantUser::query()
            .filter(TenantUser::role_id.eq(owner.id))
            .count()
            .await
    }
}

impl TenantUser {
    /// A user's membership in a tenant, with its tenant and role loaded, queried once per request.
    #[laravel::once]
    pub async fn membership(user_id: u64, tenant_id: u64) -> laravel::Result<Option<TenantUser>> {
        TenantUser::query()
            .with((TenantUser::tenant, TenantUser::role))
            .filter(TenantUser::tenant_id.eq(tenant_id) & TenantUser::user_id.eq(user_id))
            .first()
            .await
    }
}

pub struct MemberPolicy;

#[policy]
impl MemberPolicy {
    pub fn view_any(member: &TenantUser) -> bool {
        member.can_do(Permission::TenantManageMembersRoles)
    }

    pub fn update(member: &TenantUser, target: &TenantUser) -> Access {
        Self::manage(member, target)
    }

    pub async fn delete(member: &TenantUser, target: &TenantUser) -> laravel::Result<Access> {
        let access = Self::manage(member, target);
        if !access.allowed() {
            return Ok(access);
        }

        if target.is_owner() && TenantUser::owners_count(target.tenant_id).await? <= 1 {
            return Ok(Access::deny("last_owner"));
        }

        Ok(Access::allow())
    }
}

impl MemberPolicy {
    fn manage(member: &TenantUser, target: &TenantUser) -> Access {
        if member.tenant_id != target.tenant_id {
            return Access::deny_as_not_found();
        }

        if !member.can_do(Permission::TenantManageMembersRoles) {
            return Access::from(false);
        }

        if target.is_owner() && !member.is_owner() {
            return Access::deny("owner_only");
        }

        Access::allow()
    }
}

#[factory(TenantUser)]
pub struct TenantUserFactory;

impl TenantUserFactory {
    fn definition(_: &mut Faker) -> impl IntoCreate<TenantUser> {
        create!(TenantUser {
            tenant: Tenant::factory(),
            user: User::factory(),
            role: Role::factory(),
        })
    }
}
