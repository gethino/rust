use laravel::auth::policy;
use laravel::model::{Faker, IntoCreate, create, factory, model};
use laravel::time::Timestamp;
use laravel::time::civil::Date;

use crate::models::{Permission, TenantUser};

/// Lives in the tenant database. `amount` is in dirhams; `created_by_user_id` is the central user who recorded it.
#[model]
pub struct Expense {
    pub id: u64,
    pub title: String,
    pub category: Option<String>,
    pub amount: i64,
    pub spent_at: Date,
    pub notes: Option<String>,
    pub receipt_path: Option<String>,
    pub created_by_user_id: u64,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
    /// The project this was spent on. Last, as the column was added after the others.
    pub project_id: Option<u64>,
}

pub struct ExpensePolicy;

#[policy]
impl ExpensePolicy {
    pub fn view_any(member: &TenantUser) -> bool {
        member.can_do(Permission::ExpensesView)
    }

    pub fn view(member: &TenantUser, _expense: &Expense) -> bool {
        member.can_do(Permission::ExpensesView)
    }

    pub fn create(member: &TenantUser) -> bool {
        member.can_do(Permission::ExpensesManage)
    }

    pub fn update(member: &TenantUser, _expense: &Expense) -> bool {
        member.can_do(Permission::ExpensesManage)
    }

    pub fn delete(member: &TenantUser, _expense: &Expense) -> bool {
        member.can_do(Permission::ExpensesManage)
    }
}

#[factory(Expense)]
pub struct ExpenseFactory;

impl ExpenseFactory {
    fn definition(fake: &mut Faker) -> impl IntoCreate<Expense> {
        create!(Expense {
            title: fake.word(),
            amount: fake.number::<i64>(1_000..1_000_000),
            spent_at: crate::support::dates::today(),
            created_by_user_id: 1_u64,
        })
    }
}
