use laravel::inertia::{self, Props, props};
use laravel::prelude::*;
use serde_json::{Value, json};

use crate::models::{Locale, Permission, TenantUser, User};

pub struct HandleInertiaRequests;

impl inertia::Middleware for HandleInertiaRequests {
    async fn share(&self, request: &Request) -> laravel::Result<Props> {
        let user: Option<User> = request.user().await?;
        let user_id = user.as_ref().map(|user| user.id);
        let session = request.session()?.clone();

        let tenants: Vec<Value> = match user_id {
            Some(user_id) => TenantUser::query()
                .with(TenantUser::tenant)
                .filter(TenantUser::user_id.eq(user_id))
                .order_by(TenantUser::id)
                .get()
                .await?
                .iter()
                .filter(|membership| !membership.tenant.is_disabled())
                .map(|membership| json!({ "id": membership.tenant_id, "name": membership.tenant.name }))
                .collect(),
            None => Vec::new(),
        };

        Ok(props! {
            name => laravel::config().app.name.clone(),
            auth => user.map(|user| json!({ "id": user.id, "name": user.name, "email": user.email, "isSuperAdmin": user.is_super_admin })),
            tenants,
            impersonating => session.get::<u64>("impersonator_id").is_some(),
            locale => inertia::lazy({
                let session = session.clone();
                async move || -> laravel::Result<Locale> {
                    Ok(match current(user_id, &session).await? {
                        Some(member) => member.tenant.locale,
                        None => session.get::<Locale>("locale").unwrap_or_default(),
                    })
                }
            }),
            tenant => inertia::lazy({
                let session = session.clone();
                async move || -> laravel::Result<Option<Value>> {
                    Ok(current(user_id, &session)
                        .await?
                        .map(|member| {
                            let tenant = &member.tenant;
                            let logo = tenant.brand_logo_path.is_some().then(|| {
                                format!("/settings/company/brand-logo?v={}", tenant.updated_at.as_second())
                            });

                            json!({ "id": member.tenant_id, "name": tenant.name, "brand": tenant.brand_color, "logo": logo })
                        }))
                }
            }),
            permissions => inertia::lazy(async move || -> laravel::Result<Vec<Permission>> {
                Ok(match current(user_id, &session).await? {
                    Some(member) => Permission::ALL.into_iter().filter(|permission| member.can_do(*permission)).collect(),
                    None => Vec::new(),
                })
            }),
        })
    }

    fn error_page(&self) -> Option<&str> {
        Some("Error")
    }

    fn configure(&self, config: inertia::Config) -> inertia::Config {
        config.encrypt_history(true)
    }
}

/// Lazy props render after the handler, once `resolve_tenant` has picked the session's tenant...
async fn current(user_id: Option<u64>, session: &Session) -> laravel::Result<Option<TenantUser>> {
    match (user_id, session.get::<u64>("tenant_id")) {
        (Some(user_id), Some(tenant_id)) => TenantUser::membership(user_id, tenant_id).await,
        _ => Ok(None),
    }
}
