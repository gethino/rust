use std::collections::HashMap;

use laravel::inertia::{self, Page, props};
use laravel::prelude::*;
use serde_json::{Value, json};

use crate::models::{Activity, Tenant, TenantPolicy, TenantUser, User};

const PAGE: u64 = 50;
const RECORD_LIMIT: u64 = 100;

#[laravel::query]
pub struct Feed {
    /// Show entries older than this one; 0 starts from the newest.
    #[default]
    before: u64,
    /// Platform page only: limit to one company; 0 means all.
    #[default]
    company: u64,
}

/// Settings → Activity: the current company's history.
pub async fn index(Query(feed): Query<Feed>) -> laravel::Result<Page> {
    let member = TenantUser::current().await?;
    member.authorize(TenantPolicy::update, &*member.tenant).await?;

    let (rows, next_before) = rows(Some(member.tenant_id), feed.before).await?;

    Ok(inertia::render(
        "settings/Activity",
        props! { rows, nextBefore => next_before },
    ))
}

/// Platform → Activity: every company, plus sign-in and super-admin events.
pub async fn platform(Query(feed): Query<Feed>) -> laravel::Result<Page> {
    let company = (feed.company > 0).then_some(feed.company);
    let (rows, next_before) = rows(company, feed.before).await?;
    let companies: Vec<_> = Tenant::query()
        .order_by(Tenant::name)
        .get()
        .await?
        .into_iter()
        .map(|tenant| json!({ "id": tenant.id, "name": tenant.name }))
        .collect();

    Ok(inertia::render(
        "admin/Activity",
        props! { rows, nextBefore => next_before, companies, company => feed.company },
    ))
}

/// One page of entries, newest first, and the cursor for the next page.
async fn rows(tenant_id: Option<u64>, before: u64) -> laravel::Result<(Vec<Value>, Option<u64>)> {
    let mut query = Activity::query();
    if let Some(tenant_id) = tenant_id {
        query = query.filter(Activity::tenant_id.eq(tenant_id));
    }
    if before > 0 {
        query = query.filter(Activity::id.lt(before));
    }

    let mut entries = query.order_by(Activity::id.desc()).limit(PAGE + 1).get().await?;
    let has_more = entries.len() as u64 > PAGE;
    entries.truncate(PAGE as usize);
    let next_before = has_more.then(|| entries.last().map(|entry| entry.id)).flatten();

    Ok((present(entries).await?, next_before))
}

/// The history of one record for the toggle under it. A record's own log is short, so it is not paged.
pub async fn of(tenant_id: u64, kind: &str, id: u64) -> laravel::Result<Vec<Value>> {
    let entries = Activity::query()
        .filter(Activity::tenant_id.eq(tenant_id) & Activity::subject_type.eq(kind) & Activity::subject_id.eq(id))
        .order_by(Activity::id.desc())
        .limit(RECORD_LIMIT)
        .get()
        .await?;

    present(entries).await
}

/// Attach the names the entries refer to, in one query per kind.
async fn present(entries: Vec<Activity>) -> laravel::Result<Vec<Value>> {
    let user_ids: Vec<u64> = entries
        .iter()
        .flat_map(|entry| [entry.user_id, entry.impersonator_id])
        .flatten()
        .collect();
    let users: HashMap<u64, User> = User::query()
        .filter(User::id.is_in(&user_ids))
        .get()
        .await?
        .into_iter()
        .map(|user| (user.id, user))
        .collect();
    let tenant_ids: Vec<u64> = entries.iter().filter_map(|entry| entry.tenant_id).collect();
    let tenants: HashMap<u64, String> = Tenant::query()
        .filter(Tenant::id.is_in(&tenant_ids))
        .get()
        .await?
        .into_iter()
        .map(|tenant| (tenant.id, tenant.name))
        .collect();

    Ok(entries
        .into_iter()
        .map(|entry| {
            let user = entry.user_id.and_then(|id| users.get(&id));
            let impersonator = entry.impersonator_id.and_then(|id| users.get(&id));

            json!({
                "id": entry.id,
                "action": entry.action,
                "userName": user.map(|user| user.name.as_str()),
                "impersonatorName": impersonator.map(|user| user.name.as_str()),
                "company": entry.tenant_id.and_then(|id| tenants.get(&id)),
                "subjectLabel": entry.subject_label,
                "detail": entry.detail,
                "changes": entry.changes.as_deref().and_then(|changes| serde_json::from_str::<Value>(changes).ok()),
                "createdAt": entry.created_at,
            })
        })
        .collect())
}
