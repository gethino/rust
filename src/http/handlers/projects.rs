use std::collections::HashMap;

use laravel::db;
use laravel::inertia::{self, Page, props};
use laravel::model::{create, update as save};
use laravel::numeric::Decimal;
use laravel::prelude::*;
use laravel::time::civil::Date;
use laravel::validation::{Rule, Rules, invalid};
use serde::{Deserialize, Serialize};

use crate::actions::reports::BILLED;
use crate::activity;
use crate::http::handlers::activities;
use crate::http::handlers::expenses::{self, ExpenseRow};
use crate::http::handlers::invoices::{CustomerOption, InvoiceRow};
use crate::models::{
    Customer, Expense, Invoice, InvoiceStatus, Permission, Project, ProjectPolicy, ProjectStatus, TenantUser,
};
use crate::support::{dates, money};

/// How many of its newest invoices and expenses a project's page shows before linking to the full lists.
const RECENT: u64 = 10;

#[derive(Clone, Copy, Debug, Default, PartialEq, Serialize, Deserialize, Enum)]
#[serde(rename_all = "snake_case")]
enum StatusFilter {
    #[default]
    Active,
    Completed,
    All,
}

#[laravel::query]
#[derive(Serialize)]
pub struct ProjectFilters {
    #[default]
    #[validate(max_length(100))]
    q: String,
    #[default]
    status: StatusFilter,
}

#[laravel::input]
#[validate(authenticated, rules = Self::rules)]
pub struct ProjectForm {
    #[validate(required.message("required"), max_length(120).message("too_long::max"))]
    name: String,
    customer_id: Option<u64>,
    #[validate(invalid = "date")]
    starts_on: Option<Date>,
    #[validate(after_or_equal(starts_on).message("end_before_start"), invalid = "date")]
    ends_on: Option<Date>,
    #[validate(max_length(2000).message("too_long::max"))]
    description: Option<String>,
    #[validate(
        decimal(0, 3).message("money"),
        min_value(0.001).message("not_positive"),
        max_value(1_000_000_000).message("too_large"),
        invalid = "money"
    )]
    agreed_price: Option<Decimal>,
}

impl ProjectForm {
    /// Any active customer, or the project's own once archived.
    async fn rules(&self, request: &Request, rules: Rules) -> laravel::Result<Rules> {
        let mut choosable = Customer::archived_at.is_null();
        if request.route("project").is_some() {
            let project: Project = request.model("project").await?;
            if let Some(id) = project.customer_id {
                choosable |= Customer::id.eq(id);
            }
        }

        Ok(rules.field(
            "customer_id",
            [Rule::exists(Customer::id).filter(choosable).message("customer")],
        ))
    }

    fn agreed_price(&self) -> laravel::Result<Option<i64>> {
        let Some(price) = &self.agreed_price else {
            return Ok(None);
        };
        let Some(dirhams) = money::to_milli(price) else {
            invalid!(agreed_price => "money");
        };

        Ok(Some(dirhams))
    }
}

/// A project as the invoice and expense forms and filters offer it.
#[derive(Serialize)]
pub(crate) struct ProjectOption {
    id: u64,
    name: String,
    status: ProjectStatus,
    customer_id: Option<u64>,
}

/// Every project by name, or none for a member who may not see them, which hides the project field and filter.
pub(crate) async fn options(member: &TenantUser) -> laravel::Result<Vec<ProjectOption>> {
    if !member.can_do(Permission::ProjectsView) {
        return Ok(Vec::new());
    }

    Ok(Project::query()
        .order_by(Project::name)
        .order_by(Project::id)
        .get()
        .await?
        .into_iter()
        .map(|project| ProjectOption {
            id: project.id,
            name: project.name,
            status: project.status,
            customer_id: project.customer_id,
        })
        .collect())
}

#[derive(Serialize)]
struct ProjectRow {
    id: u64,
    name: String,
    status: ProjectStatus,
    customer_name: Option<String>,
    starts_on: Option<Date>,
    ends_on: Option<Date>,
    agreed_price: Option<i64>,
    /// Null when the member may not view invoices.
    invoiced: Option<i64>,
}

#[derive(Serialize)]
struct ProjectDetail {
    id: u64,
    name: String,
    status: ProjectStatus,
    customer_id: Option<u64>,
    customer_name: Option<String>,
    starts_on: Option<Date>,
    ends_on: Option<Date>,
    description: Option<String>,
    agreed_price: Option<i64>,
}

/// What a project billed on final invoices, and what its proformas would add.
#[derive(Serialize)]
struct Sales {
    invoiced: i64,
    collected: i64,
    balance: i64,
    quoted: i64,
    /// The agreed price less what is invoiced; negative once more is invoiced. Null without an agreed price.
    remaining: Option<i64>,
}

#[derive(Serialize)]
struct Profit {
    cash: i64,
    accrual: i64,
}

#[derive(Serialize, db::FromRow)]
struct CustomerTotal {
    id: u64,
    name: String,
    invoiced: i64,
    collected: i64,
}

#[derive(Serialize)]
struct Abilities {
    update: bool,
    delete: bool,
    create_invoice: bool,
    create_expense: bool,
}

/// The agreed price is a sales figure, so it takes the right to see invoices, or to edit the project.
fn sees_price(member: &TenantUser) -> bool {
    member.can_do(Permission::InvoicesView) || member.can_do(Permission::ProjectsManage)
}

pub async fn index(Query(filters): Query<ProjectFilters>) -> laravel::Result<Page> {
    let member = TenantUser::current().await?;
    member.authorize(ProjectPolicy::view_any, ()).await?;

    let term = filters.q.trim();
    let matches = if term.is_empty() {
        None
    } else {
        let customers = Customer::query()
            .filter(Customer::name.contains(term) | Customer::company_name.contains(term))
            .pluck(Customer::id)
            .await?;

        Some(Project::name.contains(term) | Project::customer_id.is_in(&customers))
    };
    let status = match filters.status {
        StatusFilter::Active => Some(Project::status.eq(ProjectStatus::Active)),
        StatusFilter::Completed => Some(Project::status.eq(ProjectStatus::Completed)),
        StatusFilter::All => None,
    };

    let page = Project::query()
        .with(Project::customer)
        .filter(status)
        .filter(matches)
        .order_by(Project::id.desc())
        .paginate(20)
        .await?
        .appends(&filters);
    let ids: Vec<u64> = page.items().iter().map(|project| project.id).collect();
    let invoiced = if member.can_do(Permission::InvoicesView) {
        Some(invoiced_by_project(&ids).await?)
    } else {
        None
    };
    let sees_price = sees_price(&member);
    let projects = page.map(|project| ProjectRow {
        invoiced: invoiced
            .as_ref()
            .map(|totals| totals.get(&project.id).copied().unwrap_or(0)),
        customer_name: project.customer.as_ref().map(|customer| customer.name.clone()),
        agreed_price: project.agreed_price.filter(|_| sees_price),
        id: project.id,
        name: project.name,
        status: project.status,
        starts_on: project.starts_on,
        ends_on: project.ends_on,
    });
    let can_manage = member.can_do(Permission::ProjectsManage);

    Ok(inertia::render(
        "projects/Index",
        props! {
            projects,
            filters,
            customers => if can_manage { customers(None).await? } else { Vec::new() },
            can_manage,
        },
    ))
}

pub async fn store(Valid(form): Valid<ProjectForm>) -> laravel::Result<Redirect> {
    let member = TenantUser::current().await?;
    member.authorize(ProjectPolicy::create, ()).await?;

    let project = create!(Project {
        name: &form.name,
        customer_id: form.customer_id,
        starts_on: form.starts_on,
        ends_on: form.ends_on,
        description: form.description.as_deref(),
        agreed_price: form.agreed_price()?,
        created_by_user_id: member.user_id,
    })
    .await?;
    activity::log("project.created", Some(("project", project.id, &project.name)), None).await;
    inertia::flash("status", "saved")?;

    Ok(redirect!(show, &project))
}

pub async fn show(project: Project) -> laravel::Result<Page> {
    let member = TenantUser::current().await?;
    member.authorize(ProjectPolicy::view, &project).await?;

    let views_invoices = member.can_do(Permission::InvoicesView);
    let views_expenses = member.can_do(Permission::ExpensesView);
    let views_profit = member.can_do(Permission::ReportsViewProfitLoss);
    let manages = member.can_do(Permission::ProjectsManage);
    let creates_expenses = member.can_do(Permission::ExpensesManage);

    let sales = sales(&project).await?;
    let spent = Expense::query()
        .filter(Expense::project_id.eq(project.id))
        .sum::<i64>(Expense::amount)
        .await?
        .unwrap_or(0);
    let profit = views_profit.then_some(Profit {
        cash: sales.collected - spent,
        accrual: sales.invoiced - spent,
    });

    let invoices = if views_invoices {
        Some(
            Invoice::query()
                .filter(Invoice::project_id.eq(project.id))
                .order_by(Invoice::issue_date.desc())
                .order_by(Invoice::id.desc())
                .limit(RECENT)
                .get()
                .await?
                .into_iter()
                .map(InvoiceRow::from)
                .collect::<Vec<_>>(),
        )
    } else {
        None
    };
    let expenses = if views_expenses {
        Some(
            Expense::query()
                .filter(Expense::project_id.eq(project.id))
                .order_by(Expense::spent_at.desc())
                .order_by(Expense::id.desc())
                .limit(RECENT)
                .get()
                .await?
                .into_iter()
                .map(ExpenseRow::from)
                .collect::<Vec<_>>(),
        )
    } else {
        None
    };
    let by_customer = if views_invoices {
        customer_totals(project.id).await?
    } else {
        Vec::new()
    };
    let can = Abilities {
        update: manages,
        delete: member.can(ProjectPolicy::delete, &project).await?,
        create_invoice: member.can_do(Permission::InvoicesCreateEdit),
        create_expense: creates_expenses,
    };
    let customer = match project.customer_id {
        Some(id) => Customer::find(id).await?,
        None => None,
    };
    let (tenant_id, project_id) = (member.tenant_id, project.id);

    Ok(inertia::render(
        "projects/Show",
        props! {
            customers => if manages { customers(project.customer_id).await? } else { Vec::new() },
            projects => options(&member).await?,
            categories => if creates_expenses { expenses::categories().await? } else { Default::default() },
            project => ProjectDetail {
                id: project.id,
                customer_id: project.customer_id,
                customer_name: customer.map(|customer| customer.name),
                agreed_price: project.agreed_price.filter(|_| sees_price(&member)),
                name: project.name,
                status: project.status,
                starts_on: project.starts_on,
                ends_on: project.ends_on,
                description: project.description,
            },
            sales => views_invoices.then_some(sales),
            spent => views_expenses.then_some(spent),
            profit,
            by_customer,
            invoices,
            expenses,
            activity => inertia::optional(async move || activities::of(tenant_id, "project", project_id).await),
            can,
            today => dates::today(),
        },
    ))
}

pub async fn update(mut project: Project, Valid(form): Valid<ProjectForm>) -> laravel::Result<Redirect> {
    let member = TenantUser::current().await?;
    member.authorize(ProjectPolicy::update, &project).await?;

    save!(project {
        name: form.name.clone(),
        customer_id: form.customer_id,
        starts_on: form.starts_on,
        ends_on: form.ends_on,
        description: form.description.clone(),
        agreed_price: form.agreed_price()?,
    })
    .await?;
    activity::log("project.updated", Some(("project", project.id, &project.name)), None).await;
    inertia::flash("status", "saved")?;

    Ok(Redirect::back())
}

pub async fn destroy(project: Project) -> laravel::Result<Redirect> {
    let member = TenantUser::current().await?;
    member.authorize(ProjectPolicy::delete, &project).await?;

    let (id, name) = (project.id, project.name.clone());
    project.delete().await?;
    activity::log("project.deleted", Some(("project", id, &name)), None).await;
    inertia::flash("status", "project_deleted")?;

    Ok(redirect!(index))
}

async fn sales(project: &Project) -> laravel::Result<Sales> {
    let invoices = Invoice::query().filter(Invoice::project_id.eq(project.id));
    let billed = invoices.clone().filter(Invoice::status.is_in(BILLED));
    let invoiced = billed.sum::<i64>(Invoice::total_amount).await?.unwrap_or(0);
    let collected = billed.sum::<i64>(Invoice::amount_paid).await?.unwrap_or(0);
    let quoted = invoices
        .filter(Invoice::status.eq(InvoiceStatus::Proforma))
        .sum::<i64>(Invoice::total_amount)
        .await?
        .unwrap_or(0);

    Ok(Sales {
        invoiced,
        collected,
        balance: invoiced - collected,
        quoted,
        remaining: project.agreed_price.map(|price| price - invoiced),
    })
}

/// Final and paid invoices per customer, most billed first.
async fn customer_totals(project_id: u64) -> laravel::Result<Vec<CustomerTotal>> {
    db::query!(
        "SELECT customers.id, customers.name, SUM(invoices.total_amount) AS invoiced,
                SUM(invoices.amount_paid) AS collected
         FROM invoices JOIN customers ON customers.id = invoices.customer_id
         WHERE invoices.project_id = {project_id} AND invoices.status IN ('final', 'paid')
         GROUP BY customers.id, customers.name ORDER BY invoiced DESC, customers.id"
    )
    .select_as::<CustomerTotal>()
    .await
}

#[derive(db::FromRow)]
struct ProjectTotal {
    project_id: u64,
    total: i64,
}

async fn invoiced_by_project(ids: &[u64]) -> laravel::Result<HashMap<u64, i64>> {
    if ids.is_empty() {
        return Ok(HashMap::new());
    }

    Ok(db::query!(
        "SELECT project_id, SUM(total_amount) AS total FROM invoices
         WHERE project_id IN ({...ids}) AND status IN ('final', 'paid') GROUP BY project_id"
    )
    .select_as::<ProjectTotal>()
    .await?
    .into_iter()
    .map(|row| (row.project_id, row.total))
    .collect())
}

/// Active customers to pick from, plus the project's own once archived.
async fn customers(current: Option<u64>) -> laravel::Result<Vec<CustomerOption>> {
    let mut choosable = Customer::archived_at.is_null();
    if let Some(id) = current {
        choosable |= Customer::id.eq(id);
    }

    Ok(Customer::query()
        .filter(choosable)
        .order_by(Customer::name)
        .get()
        .await?
        .into_iter()
        .map(CustomerOption::from)
        .collect())
}
