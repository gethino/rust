use std::collections::BTreeSet;

use laravel::db;
use laravel::http::UploadedFile;
use laravel::inertia::{self, Page, props};
use laravel::model::{create, update as save};
use laravel::numeric::Decimal;
use laravel::prelude::*;
use laravel::storage;
use laravel::time::civil::Date;
use laravel::validation::{Rule, Rules, Sometimes, invalid};
use serde::{Deserialize, Serialize};

use crate::activity;
use crate::http::handlers::{expense_receipts, projects};
use crate::models::{Expense, ExpensePolicy, Permission, Project, TenantUser};
use crate::rules::MaxPixels;
use crate::support::dates::{self, NotFuture};
use crate::support::money;
use crate::support::period::parse_month;
use crate::support::sort::Direction;

/// A phone photo of a till receipt is far below this; it only stops absurd images from being decoded.
pub const MAX_RECEIPT_PIXELS: u32 = 10_000;

#[laravel::query]
#[derive(Serialize)]
pub struct ExpenseFilters {
    /// `YYYY-MM`, or `all`; anything else means the current month.
    #[default]
    month: String,
    #[default]
    #[validate(max_length(60))]
    category: String,
    /// Only this project's expenses.
    project: Option<u64>,
    #[default]
    #[validate(max_length(100))]
    q: String,
    sort: Option<ExpenseSort>,
    dir: Option<Direction>,
}

#[derive(Clone, Copy, Debug, Serialize, Deserialize, Enum)]
#[serde(rename_all = "snake_case")]
enum ExpenseSort {
    Date,
    Name,
    Category,
    Amount,
}

#[laravel::input]
#[validate(authenticated, rules = Self::rules)]
pub struct ExpenseForm {
    #[validate(required.message("required"), max_length(120).message("too_long::max"))]
    title: String,
    #[validate(max_length(60).message("too_long::max"))]
    category: Option<String>,
    #[validate(
        required.message("required"),
        decimal(0, 3).message("money"),
        min_value(0.001).message("not_positive"),
        max_value(1_000_000_000).message("too_large"),
        invalid = "money"
    )]
    amount: Decimal,
    #[validate(required.message("required"), NotFuture, invalid = "date")]
    spent_at: Date,
    #[validate(max_length(1000).message("too_long::max"))]
    notes: Option<String>,
    /// Left out by members who don't see projects, so their edits keep the expense where it is.
    project_id: Sometimes<Option<u64>>,
    #[validate(
        bail,
        mimes("jpg", "png", "webp", "pdf").message("receipt_type"),
        max_kilobytes(5120).message("receipt_too_big"),
        MaxPixels(MAX_RECEIPT_PIXELS)
    )]
    receipt: Option<UploadedFile>,
    #[serde(default)]
    remove_receipt: bool,
}

impl ExpenseForm {
    async fn rules(&self, request: &Request, rules: Rules) -> laravel::Result<Rules> {
        if !TenantUser::current().await?.can_do(Permission::ProjectsView) {
            return Ok(rules);
        }
        let current = match request.route("expense") {
            Some(_) => request.model::<Expense>("expense").await?.project_id,
            None => None,
        };

        Ok(rules.field(
            "project_id",
            [Rule::exists(Project::id)
                .filter(Project::choosable(current))
                .message("project")],
        ))
    }

    /// `current` is the project the expense is in now, kept unless a member who sees projects sent another.
    fn project_id(&self, member: &TenantUser, current: Option<u64>) -> Option<u64> {
        match self.project_id {
            Sometimes::Present(chosen) if member.can_do(Permission::ProjectsView) => chosen,
            _ => current,
        }
    }

    fn amount(&self) -> laravel::Result<i64> {
        let Some(dirhams) = money::to_milli(&self.amount) else {
            invalid!(amount => "money");
        };

        Ok(dirhams)
    }
}

#[derive(Serialize)]
pub struct ExpenseRow {
    id: u64,
    title: String,
    category: Option<String>,
    amount: i64,
    spent_at: Date,
    notes: Option<String>,
    project_id: Option<u64>,
    receipt: Option<Receipt>,
}

#[derive(Serialize)]
struct Receipt {
    url: String,
    kind: &'static str,
}

pub async fn index(Query(mut filters): Query<ExpenseFilters>) -> laravel::Result<Page> {
    let member = TenantUser::current().await?;
    member.authorize(ExpensePolicy::view_any, ()).await?;

    let month = if filters.month == "all" {
        None
    } else {
        let first = parse_month(&filters.month).unwrap_or_else(|| dates::today().first_of_month());
        filters.month = first.strftime("%Y-%m").to_string();
        Some(first)
    };
    let category = filters.category.trim();
    let term = filters.q.trim();
    let authors = if term.is_empty() {
        Vec::new()
    } else {
        TenantUser::ids_named(member.tenant_id, term).await?
    };

    let project = filters.project.filter(|_| member.can_do(Permission::ProjectsView));

    let matching = Expense::query()
        .filter(project.map(|id| Expense::project_id.eq(id)))
        .filter(month.map(|first| Expense::spent_at.ge(first) & Expense::spent_at.le(first.last_of_month())))
        .filter((!category.is_empty()).then(|| Expense::category.eq(category)))
        .filter((!term.is_empty()).then(|| {
            Expense::title.contains(term) | Expense::notes.contains(term) | Expense::created_by_user_id.is_in(&authors)
        }));
    let total = matching.sum::<i64>(Expense::amount).await?.unwrap_or(0);
    let ordered = match (
        filters.sort.unwrap_or(ExpenseSort::Date),
        filters.dir.unwrap_or(Direction::Desc),
    ) {
        (ExpenseSort::Date, Direction::Asc) => matching.order_by(Expense::spent_at).order_by(Expense::id),
        (ExpenseSort::Date, Direction::Desc) => {
            matching.order_by(Expense::spent_at.desc()).order_by(Expense::id.desc())
        }
        (ExpenseSort::Name, Direction::Asc) => matching.order_by(Expense::title).order_by(Expense::id),
        (ExpenseSort::Name, Direction::Desc) => matching.order_by(Expense::title.desc()).order_by(Expense::id.desc()),
        (ExpenseSort::Category, Direction::Asc) => matching.order_by(Expense::category).order_by(Expense::id),
        (ExpenseSort::Category, Direction::Desc) => {
            matching.order_by(Expense::category.desc()).order_by(Expense::id.desc())
        }
        (ExpenseSort::Amount, Direction::Asc) => matching.order_by(Expense::amount).order_by(Expense::id),
        (ExpenseSort::Amount, Direction::Desc) => {
            matching.order_by(Expense::amount.desc()).order_by(Expense::id.desc())
        }
    };
    let expenses = ordered.paginate(20).await?.appends(&filters).map(ExpenseRow::from);

    Ok(inertia::render(
        "expenses/Index",
        props! {
            expenses,
            filters,
            total,
            categories => categories().await?,
            projects => projects::options(&member).await?,
            today => dates::today(),
            can_manage => member.can_do(Permission::ExpensesManage),
        },
    ))
}

pub async fn store(Valid(form): Valid<ExpenseForm>) -> laravel::Result<Redirect> {
    let member = TenantUser::current().await?;
    member.authorize(ExpensePolicy::create, ()).await?;

    // The receipt is named after the expense's id, so the row comes first and rolls back if the file can't be written.
    let expense = db::transaction(async |_| {
        let mut expense = create!(Expense {
            title: &form.title,
            category: form.category.as_deref(),
            amount: form.amount()?,
            spent_at: form.spent_at,
            notes: form.notes.as_deref(),
            project_id: form.project_id(&member, None),
            created_by_user_id: member.user_id,
        })
        .await?;
        if let Some(receipt) = &form.receipt {
            let path = store_receipt(&member, &expense, receipt).await?;
            save!(expense {
                receipt_path: Some(path)
            })
            .await?;
        }

        Ok(expense)
    })
    .await?;

    activity::log("expense.created", Some(("expense", expense.id, &expense.title)), None).await;
    inertia::flash("status", "saved")?;

    Ok(Redirect::back())
}

pub async fn update(mut expense: Expense, Valid(form): Valid<ExpenseForm>) -> laravel::Result<Redirect> {
    let member = TenantUser::current().await?;
    member.authorize(ExpensePolicy::update, &expense).await?;

    let previous = expense.receipt_path.clone();
    let receipt_path = match &form.receipt {
        Some(receipt) => Some(store_receipt(&member, &expense, receipt).await?),
        None if form.remove_receipt => None,
        None => previous.clone(),
    };

    save!(expense {
        title: form.title.clone(),
        category: form.category.clone(),
        amount: form.amount()?,
        spent_at: form.spent_at,
        notes: form.notes.clone(),
        project_id: form.project_id(&member, expense.project_id),
        receipt_path: receipt_path.clone(),
    })
    .await?;
    if let Some(previous) = previous
        && receipt_path.as_ref() != Some(&previous)
    {
        storage::delete(&previous).await?;
    }

    activity::log("expense.updated", Some(("expense", expense.id, &expense.title)), None).await;
    inertia::flash("status", "saved")?;

    Ok(Redirect::back())
}

pub async fn destroy(expense: Expense) -> laravel::Result<Redirect> {
    let member = TenantUser::current().await?;
    member.authorize(ExpensePolicy::delete, &expense).await?;

    let receipt = expense.receipt_path.clone();
    let (id, title) = (expense.id, expense.title.clone());
    expense.delete().await?;
    if let Some(path) = receipt {
        storage::delete(&path).await?;
    }
    activity::log("expense.deleted", Some(("expense", id, &title)), None).await;

    inertia::flash("status", "expense_deleted")?;

    Ok(redirect!(index))
}

/// Every category the company has used, for the filter and the form's suggestions.
pub(crate) async fn categories() -> laravel::Result<BTreeSet<String>> {
    Ok(Expense::query()
        .filter(Expense::category.is_not_null())
        .pluck(Expense::category)
        .await?
        .into_iter()
        .flatten()
        .collect())
}

/// Saved privately as `files/{tenant}/receipts/{expense}.{ext}`, replacing any receipt of the same type.
async fn store_receipt(member: &TenantUser, expense: &Expense, receipt: &UploadedFile) -> laravel::Result<String> {
    let extension = match receipt.extension() {
        Some("jpeg") | None => "jpg",
        Some(extension) => extension,
    };

    receipt
        .store_as(
            format!("files/{}/receipts", member.tenant_id),
            format!("{}.{extension}", expense.id),
        )
        .await
}

fn receipt(expense: &Expense) -> Option<Receipt> {
    let path = expense.receipt_path.as_deref()?;

    Some(Receipt {
        url: route!(expense_receipts::show, expense).expect("expense_receipts::show is routed"),
        kind: if path.ends_with(".pdf") { "pdf" } else { "image" },
    })
}

impl From<Expense> for ExpenseRow {
    fn from(expense: Expense) -> Self {
        Self {
            receipt: receipt(&expense),
            id: expense.id,
            title: expense.title,
            category: expense.category,
            amount: expense.amount,
            spent_at: expense.spent_at,
            notes: expense.notes,
            project_id: expense.project_id,
        }
    }
}
