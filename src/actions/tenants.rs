use laravel::db::{self, Json};
use laravel::mail;
use laravel::model::{create, update};
use laravel::prelude::*;

use crate::mail::Invitation;
use crate::models::{Locale, Role, Tenant, TenantInvitation, TenantUser, User};
use crate::services::tenant_databases::TenantDatabases;

/// Create a business with its default roles and its own migrated database.
pub async fn create(databases: &TenantDatabases, name: &str, slug: &str, locale: Locale) -> laravel::Result<Tenant> {
    let tenant = db::connection("central")?
        .transaction(async |_| {
            let mut tenant = create!(Tenant { name, slug, locale }).await?;
            update!(tenant {
                db_path: databases.path_for(tenant.id)
            })
            .await?;

            for (name, permissions) in Role::defaults() {
                create!(Role {
                    tenant_id: tenant.id,
                    name,
                    is_system: true,
                    permissions: Json(permissions),
                })
                .await?;
            }

            Ok(tenant)
        })
        .await?;

    databases.connect(&tenant).await?;

    Ok(tenant)
}

pub async fn invite(
    tenant: &Tenant,
    role: &Role,
    email: &str,
    invited_by: Option<u64>,
) -> laravel::Result<TenantInvitation> {
    let invitation = create!(TenantInvitation {
        tenant_id: tenant.id,
        role_id: role.id,
        email,
        invited_by_user_id: invited_by,
        expires_at: laravel::now() + 7.days(),
    })
    .await?;

    send_invitation(tenant, role, &invitation).await?;

    Ok(invitation)
}

/// Give an unaccepted invitation a fresh seven days and email its link again.
pub async fn resend(mut invitation: TenantInvitation) -> laravel::Result<()> {
    let tenant = Tenant::find_or_fail(invitation.tenant_id).await?;
    let role = Role::find_or_fail(invitation.role_id).await?;

    update!(invitation {
        expires_at: laravel::now() + 7.days()
    })
    .await?;

    send_invitation(&tenant, &role, &invitation).await
}

async fn send_invitation(tenant: &Tenant, role: &Role, invitation: &TenantInvitation) -> laravel::Result<()> {
    mail::to(&invitation.email)
        .queue(Invitation {
            tenant: tenant.name.clone(),
            role_ar: role.label(Locale::Ar).to_owned(),
            role_en: role.label(Locale::En).to_owned(),
            url: invitation.url()?,
        })
        .await
}

pub async fn accept(mut invitation: TenantInvitation, user: &User) -> laravel::Result<()> {
    db::connection("central")?
        .transaction(async |_| {
            let already_member = TenantUser::query()
                .filter(TenantUser::tenant_id.eq(invitation.tenant_id) & TenantUser::user_id.eq(user.id))
                .exists()
                .await?;

            if !already_member {
                create!(TenantUser {
                    tenant_id: invitation.tenant_id,
                    user_id: user.id,
                    role_id: invitation.role_id,
                })
                .await?;
            }

            update!(invitation {
                accepted_at: laravel::now()
            })
            .await?;

            Ok(())
        })
        .await
}
