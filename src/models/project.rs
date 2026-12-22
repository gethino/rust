use laravel::auth::{Access, policy};
use laravel::db::Condition;
use laravel::model::{BelongsTo, Faker, IntoCreate, create, factory, model};
use laravel::prelude::*;
use laravel::time::Timestamp;
use laravel::time::civil::Date;
use serde::{Deserialize, Serialize};

use crate::models::{Customer, Expense, Invoice, Permission, TenantUser};

#[derive(Clone, Copy, Debug, Default, PartialEq, Serialize, Deserialize, Enum)]
#[serde(rename_all = "snake_case")]
pub enum ProjectStatus {
    #[default]
    Active,
    Completed,
}

/// Lives in the tenant database. Groups invoices and expenses; its dates are only information. `customer_id` is the
/// main customer, but a project's invoices may bill others too, and `agreed_price` (dirhams) covers all of them.
#[model]
pub struct Project {
    pub id: u64,
    pub name: String,
    #[default]
    pub status: ProjectStatus,
    pub customer_id: Option<u64>,
    pub starts_on: Option<Date>,
    pub ends_on: Option<Date>,
    pub description: Option<String>,
    pub agreed_price: Option<i64>,
    pub created_by_user_id: u64,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,

    #[belongs_to]
    pub customer: BelongsTo<Option<Customer>>,
}

impl Project {
    /// The projects a record may be put in: active ones, plus the one it is already in once that is completed.
    pub fn choosable(current: Option<u64>) -> Condition {
        let active = Self::status.eq(ProjectStatus::Active);

        match current {
            Some(id) => active | Self::id.eq(id),
            None => active,
        }
    }

    pub async fn name_of(id: Option<u64>) -> laravel::Result<Option<String>> {
        match id {
            Some(id) => Ok(Self::find(id).await?.map(|project| project.name)),
            None => Ok(None),
        }
    }

    pub async fn is_empty(&self) -> laravel::Result<bool> {
        Ok(!Invoice::query()
            .filter(Invoice::project_id.eq(self.id))
            .exists()
            .await?
            && !Expense::query()
                .filter(Expense::project_id.eq(self.id))
                .exists()
                .await?)
    }
}

pub struct ProjectPolicy;

#[policy]
impl ProjectPolicy {
    pub fn view_any(member: &TenantUser) -> bool {
        member.can_do(Permission::ProjectsView)
    }

    pub fn view(member: &TenantUser, _project: &Project) -> bool {
        member.can_do(Permission::ProjectsView)
    }

    pub fn create(member: &TenantUser) -> bool {
        member.can_do(Permission::ProjectsManage)
    }

    pub fn update(member: &TenantUser, _project: &Project) -> bool {
        member.can_do(Permission::ProjectsManage)
    }

    pub async fn delete(member: &TenantUser, project: &Project) -> laravel::Result<Access> {
        if !member.can_do(Permission::ProjectsManage) {
            return Ok(Access::from(false));
        }

        if !project.is_empty().await? {
            return Ok(Access::deny("project_in_use"));
        }

        Ok(Access::allow())
    }
}

#[factory(Project)]
pub struct ProjectFactory;

impl ProjectFactory {
    fn definition(fake: &mut Faker) -> impl IntoCreate<Project> {
        create!(Project {
            name: fake.company(),
            created_by_user_id: 1_u64,
        })
    }

    pub fn completed(self) -> Self {
        self.state(|project, _| project.status(ProjectStatus::Completed))
    }
}
