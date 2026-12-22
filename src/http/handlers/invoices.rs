use laravel::inertia::{self, Page, props};
use laravel::numeric::Decimal;
use laravel::prelude::*;
use laravel::time::Timestamp;
use laravel::time::civil::Date;
use laravel::url;
use laravel::validation::{Rule, Rules, Sometimes, ValidatesRequest, invalid};
use serde::{Deserialize, Serialize};

use crate::actions::invoices::{self, Draft, Line};
use crate::http::handlers::{activities, invoice_emails, invoice_html, invoice_pdfs, projects, shared_invoice_pdfs};
use crate::models::{
    Activity, Customer, CustomerSnapshot, Invoice, InvoiceItem, InvoicePolicy, InvoiceStatus, Payment, PaymentMethod,
    PaymentPolicy, Permission, Product, Project, StatusFilter, TenantUser, Unit, User,
};
use crate::pdf::PdfTemplate;
use crate::rules::Rejected;
use crate::support::sort::Direction;
use crate::support::{dates, money};

#[laravel::query]
#[derive(Serialize)]
pub struct InvoiceFilters {
    #[default]
    #[validate(max_length(100))]
    q: String,
    #[default]
    status: StatusFilter,
    /// Only this project's invoices.
    project: Option<u64>,
    sort: Option<InvoiceSort>,
    dir: Option<Direction>,
}

#[derive(Clone, Copy, Debug, Serialize, Deserialize, Enum)]
#[serde(rename_all = "snake_case")]
enum InvoiceSort {
    Number,
    Customer,
    Date,
    Total,
}

#[laravel::query]
pub struct NewInvoice {
    customer_id: Option<u64>,
    project_id: Option<u64>,
}

#[laravel::input]
pub struct InvoiceForm {
    #[validate(required.message("required"), invalid = "customer")]
    customer_id: u64,
    #[validate(required.message("required"), invalid = "date")]
    issue_date: Date,
    #[validate(after_or_equal(issue_date).message("due_before_issue"), invalid = "date")]
    due_date: Option<Date>,
    #[validate(
        decimal(0, 3).message("money"),
        min_value(0).message("not_negative"),
        max_value(1_000_000_000).message("too_large"),
        invalid = "money"
    )]
    discount_amount: Option<Decimal>,
    #[validate(max_length(2000).message("too_long::max"))]
    notes: Option<String>,
    /// Left out by members who don't see projects, so their edits keep the invoice where it is.
    project_id: Sometimes<Option<u64>>,
    #[serde(default)]
    #[validate(required.message("no_items"), max_items(200).message("too_many_items"))]
    items: Vec<ItemForm>,
}

#[laravel::input]
pub struct ItemForm {
    #[validate(exists(Product::id).message("product"))]
    product_id: Option<u64>,
    #[validate(required.message("required"), max_length(255).message("too_long::max"))]
    description: String,
    #[validate(exists(Unit::id).message("unit"))]
    unit_id: u64,
    #[validate(
        required.message("required"),
        decimal(0, 3).message("quantity"),
        min_value(0.001).message("quantity"),
        max_value(1_000_000).message("too_large"),
        invalid = "quantity"
    )]
    quantity: Decimal,
    #[validate(
        required.message("required"),
        decimal(0, 3).message("money"),
        min_value(0).message("not_negative"),
        max_value(1_000_000_000).message("too_large"),
        invalid = "money"
    )]
    unit_price: Decimal,
}

impl ValidatesRequest for InvoiceForm {
    /// Before any rule reads the invoice or customers, so their errors can't reveal what the member may not see.
    async fn authorize(request: &Request) -> laravel::Result<bool> {
        let member = TenantUser::current().await?;
        match edited(request).await? {
            Some(invoice) => member.authorize(InvoicePolicy::update, &invoice).await?,
            None => member.authorize(InvoicePolicy::create, ()).await?,
        }

        Ok(true)
    }

    /// Checks that span fields, or need the invoice being edited, so they show with the rest on the first submit.
    async fn rules(&self, request: &Request, mut rules: Rules) -> laravel::Result<Rules> {
        let invoice = edited(request).await?;

        let mut choosable = Customer::archived_at.is_null();
        if let Some(invoice) = &invoice {
            choosable |= Customer::id.eq(invoice.customer_id);
        }
        rules = rules.field(
            "customer_id",
            [Rule::exists(Customer::id).filter(choosable).message("customer")],
        );

        if TenantUser::current().await?.can_do(Permission::ProjectsView) {
            let current = invoice.as_ref().and_then(|invoice| invoice.project_id);
            rules = rules.field(
                "project_id",
                [Rule::exists(Project::id)
                    .filter(Project::choosable(current))
                    .message("project")],
            );
        }

        let Some(draft) = self.draft() else {
            return Ok(rules);
        };
        // Totals mean nothing until each amount passes its own rules, which already name the problem.
        if draft.discount < 0 || draft.lines.iter().any(|line| line.quantity <= 0 || line.unit_price < 0) {
            return Ok(rules);
        }
        let (Some(subtotal), Some(total)) = (draft.subtotal(), draft.total()) else {
            return Ok(rules.field("items", [Rule::custom(Rejected("too_large"))]));
        };
        let paid = invoice.map_or(0, |invoice| invoice.amount_paid);

        if draft.discount > subtotal {
            rules = rules.field("discount_amount", [Rule::custom(Rejected("discount_too_large"))]);
        } else if total <= 0 {
            rules = rules.field("items", [Rule::custom(Rejected("zero_total"))]);
        } else if total < paid {
            rules = rules.field("discount_amount", [Rule::custom(Rejected("below_paid"))]);
        }

        Ok(rules)
    }
}

/// The invoice a `PUT /invoices/{invoice}` edits; none when creating one.
async fn edited(request: &Request) -> laravel::Result<Option<Invoice>> {
    match request.route("invoice") {
        Some(_) => Ok(Some(request.model("invoice").await?)),
        None => Ok(None),
    }
}

impl InvoiceForm {
    /// The invoice in whole dirhams and thousandths, or `None` while an amount isn't valid yet.
    fn draft(&self) -> Option<Draft> {
        let lines = self
            .items
            .iter()
            .map(|item| {
                Some(Line {
                    product_id: item.product_id,
                    description: item.description.clone(),
                    unit_id: item.unit_id,
                    quantity: money::to_milli(&item.quantity)?,
                    unit_price: money::to_milli(&item.unit_price)?,
                })
            })
            .collect::<Option<_>>()?;

        Some(Draft {
            customer_id: self.customer_id,
            issue_date: self.issue_date,
            due_date: self.due_date,
            discount: self.discount_amount.as_ref().map_or(Some(0), money::to_milli)?,
            notes: self.notes.clone(),
            project_id: None,
            lines,
        })
    }

    /// `current` is the project the invoice is in now, kept unless a member who sees projects sent another.
    fn into_draft(self, member: &TenantUser, current: Option<u64>) -> laravel::Result<Draft> {
        let Some(mut draft) = self.draft() else {
            invalid!(items => "too_large");
        };
        draft.project_id = match self.project_id {
            Sometimes::Present(chosen) if member.can_do(Permission::ProjectsView) => chosen,
            _ => current,
        };

        Ok(draft)
    }
}

/// An invoice as lists show it.
#[derive(Serialize)]
pub struct InvoiceRow {
    id: u64,
    number: String,
    proforma_number: String,
    invoice_number: Option<String>,
    status: InvoiceStatus,
    issue_date: Date,
    due_date: Option<Date>,
    customer_name: String,
    total_amount: i64,
    amount_paid: i64,
}

impl From<Invoice> for InvoiceRow {
    fn from(invoice: Invoice) -> Self {
        Self {
            id: invoice.id,
            number: invoice.number().to_owned(),
            proforma_number: invoice.proforma_number,
            invoice_number: invoice.invoice_number,
            status: invoice.status,
            issue_date: invoice.issue_date,
            due_date: invoice.due_date,
            customer_name: invoice.customer_snapshot.name,
            total_amount: invoice.total_amount,
            amount_paid: invoice.amount_paid,
        }
    }
}

/// Who made an invoice and who last edited it, for its page.
#[derive(Serialize)]
struct Authors {
    created_by: Option<String>,
    created_at: Timestamp,
    edited_by: Option<String>,
    edited_at: Option<Timestamp>,
}

impl Authors {
    async fn of(invoice: &Invoice, tenant_id: u64) -> laravel::Result<Self> {
        let created_by = User::find(invoice.created_by_user_id).await?.map(|user| user.name);
        let edit = Activity::query()
            .filter(
                Activity::tenant_id.eq(tenant_id)
                    & Activity::subject_type.eq("invoice")
                    & Activity::subject_id.eq(invoice.id)
                    & Activity::action.eq("invoice.updated"),
            )
            .order_by(Activity::id.desc())
            .first()
            .await?;
        let edited_by = match edit.as_ref().and_then(|entry| entry.user_id) {
            Some(id) => User::find(id).await?.map(|user| user.name),
            None => None,
        };

        Ok(Self {
            created_by,
            created_at: invoice.created_at,
            edited_by,
            edited_at: edit.map(|entry| entry.created_at),
        })
    }
}

/// An invoice with its lines, as its page and form show it.
#[derive(Serialize)]
struct InvoiceDetail {
    id: u64,
    proforma_number: String,
    invoice_number: Option<String>,
    status: InvoiceStatus,
    customer_id: u64,
    customer: CustomerSnapshot,
    issue_date: Date,
    due_date: Option<Date>,
    discount_amount: i64,
    subtotal: i64,
    total_amount: i64,
    amount_paid: i64,
    balance: i64,
    notes: Option<String>,
    project_id: Option<u64>,
    items: Vec<ItemRow>,
}

#[derive(Serialize)]
pub struct ItemRow {
    id: u64,
    product_id: Option<u64>,
    description: String,
    unit_id: u64,
    unit_ar: String,
    unit_en: String,
    quantity: i64,
    unit_price: i64,
    line_total: i64,
}

impl From<&InvoiceItem> for ItemRow {
    fn from(item: &InvoiceItem) -> Self {
        Self {
            id: item.id,
            product_id: item.product_id,
            description: item.description.clone(),
            unit_id: item.unit_id,
            unit_ar: item.unit_ar.clone(),
            unit_en: item.unit_en.clone(),
            quantity: item.quantity,
            unit_price: item.unit_price,
            line_total: item.line_total,
        }
    }
}

#[derive(Serialize)]
struct PaymentRow {
    id: u64,
    amount: i64,
    paid_at: Date,
    method: PaymentMethod,
    reference: Option<String>,
    reversed_at: Option<laravel::time::Timestamp>,
}

#[derive(Serialize)]
pub(crate) struct CustomerOption {
    pub(crate) id: u64,
    pub(crate) name: String,
    pub(crate) company_name: Option<String>,
    pub(crate) phone: String,
}

impl From<Customer> for CustomerOption {
    fn from(customer: Customer) -> Self {
        Self {
            id: customer.id,
            name: customer.name,
            company_name: customer.company_name,
            phone: customer.phone,
        }
    }
}

#[derive(Serialize)]
pub(crate) struct ProductOption {
    pub(crate) id: u64,
    pub(crate) name: String,
    pub(crate) category: Option<String>,
    pub(crate) unit_id: u64,
    pub(crate) default_price: i64,
}

#[derive(Serialize)]
struct Abilities {
    update: bool,
    finalize: bool,
    cancel: bool,
    record_payment: bool,
    reverse_payment: bool,
    assign_project: bool,
}

pub async fn index(Query(filters): Query<InvoiceFilters>) -> laravel::Result<Page> {
    let member = TenantUser::current().await?;
    member.authorize(InvoicePolicy::view_any, ()).await?;

    let term = filters.q.trim();
    let authors = if term.is_empty() {
        Vec::new()
    } else {
        TenantUser::ids_named(member.tenant_id, term).await?
    };
    let matches = (!term.is_empty()).then(|| {
        Invoice::proforma_number.contains(term)
            | Invoice::invoice_number.contains(term)
            | Invoice::customer_snapshot.path("name").contains(term)
            | Invoice::customer_snapshot.path("company_name").contains(term)
            | Invoice::created_by_user_id.is_in(&authors)
    });

    let (sort, dir) = (filters.sort.unwrap_or(InvoiceSort::Date), filters.dir);
    let project = filters.project.filter(|_| member.can_do(Permission::ProjectsView));
    let ordered = Invoice::query()
        .filter(filters.status.condition())
        .filter(project.map(|id| Invoice::project_id.eq(id)))
        .filter(matches);
    let ordered = match (sort, dir.unwrap_or(Direction::Desc)) {
        (InvoiceSort::Number, Direction::Asc) => ordered.order_by(Invoice::id),
        (InvoiceSort::Number, Direction::Desc) => ordered.order_by(Invoice::id.desc()),
        (InvoiceSort::Customer, Direction::Asc) => ordered.order_by(Invoice::customer_snapshot.path("name")),
        (InvoiceSort::Customer, Direction::Desc) => ordered.order_by(Invoice::customer_snapshot.path("name").desc()),
        (InvoiceSort::Date, Direction::Asc) => ordered.order_by(Invoice::issue_date).order_by(Invoice::id),
        (InvoiceSort::Date, Direction::Desc) => ordered
            .order_by(Invoice::issue_date.desc())
            .order_by(Invoice::id.desc()),
        (InvoiceSort::Total, Direction::Asc) => ordered.order_by(Invoice::total_amount).order_by(Invoice::id),
        (InvoiceSort::Total, Direction::Desc) => ordered
            .order_by(Invoice::total_amount.desc())
            .order_by(Invoice::id.desc()),
    };
    let invoices = ordered.paginate(20).await?.appends(&filters).map(InvoiceRow::from);

    Ok(inertia::render(
        "invoices/Index",
        props! {
            invoices,
            filters,
            projects => projects::options(&member).await?,
            can_create => member.can_do(Permission::InvoicesCreateEdit),
            can_board => member.can_do(Permission::InvoicesBoard),
        },
    ))
}

pub async fn create(Query(new): Query<NewInvoice>) -> laravel::Result<Page> {
    let member = TenantUser::current().await?;
    member.authorize(InvoicePolicy::create, ()).await?;

    form_page(&member, None, new.customer_id, new.project_id).await
}

pub async fn store(Valid(form): Valid<InvoiceForm>) -> laravel::Result<Redirect> {
    let member = TenantUser::current().await?;

    let invoice = invoices::create(&member, form.into_draft(&member, None)?).await?;
    inertia::flash("status", "saved")?;

    Ok(redirect!(show, &invoice))
}

#[derive(Serialize)]
struct Neighbor {
    id: u64,
    number: String,
}

impl From<Invoice> for Neighbor {
    fn from(invoice: Invoice) -> Self {
        Self {
            id: invoice.id,
            number: invoice.number().to_owned(),
        }
    }
}

/// The invoices just newer and just older than this one in the list's default order (issue date, then id).
async fn neighbors(invoice: &Invoice) -> laravel::Result<(Option<Neighbor>, Option<Neighbor>)> {
    let newer = Invoice::issue_date.gt(invoice.issue_date)
        | (Invoice::issue_date.eq(invoice.issue_date) & Invoice::id.gt(invoice.id));
    let older = Invoice::issue_date.lt(invoice.issue_date)
        | (Invoice::issue_date.eq(invoice.issue_date) & Invoice::id.lt(invoice.id));

    let newer = Invoice::query()
        .filter(newer)
        .order_by(Invoice::issue_date)
        .order_by(Invoice::id)
        .first()
        .await?;
    let older = Invoice::query()
        .filter(older)
        .order_by(Invoice::issue_date.desc())
        .order_by(Invoice::id.desc())
        .first()
        .await?;

    Ok((newer.map(Neighbor::from), older.map(Neighbor::from)))
}

pub async fn show(mut invoice: Invoice) -> laravel::Result<Page> {
    let member = TenantUser::current().await?;
    member.authorize(InvoicePolicy::view, &invoice).await?;

    let payments = if member.can_do(Permission::PaymentsView) {
        let payments = invoice
            .payments()
            .order_by(Payment::paid_at.desc())
            .order_by(Payment::id.desc())
            .get()
            .await?;

        Some(payments.into_iter().map(PaymentRow::from).collect::<Vec<_>>())
    } else {
        None
    };
    let can = Abilities {
        update: member.can(InvoicePolicy::update, &invoice).await?,
        finalize: member.can(InvoicePolicy::finalize, &invoice).await?,
        cancel: member.can(InvoicePolicy::cancel, &invoice).await?,
        record_payment: member.can(PaymentPolicy::record, &invoice).await?,
        reverse_payment: member.can_do(Permission::PaymentsReverse),
        assign_project: member.can(InvoicePolicy::assign_project, &invoice).await?,
    };
    load_items(&mut invoice).await?;
    let (newer, older) = neighbors(&invoice).await?;
    let (tenant_id, invoice_id) = (member.tenant_id, invoice.id);
    let authors = Authors::of(&invoice, tenant_id).await?;
    let pdf_url = route!(invoice_pdfs::show, &invoice)?;
    let share_url = url::signed_route(shared_invoice_pdfs::show, (&*member.tenant, &invoice))?;
    let email_url = route!(invoice_emails::store, &invoice)?;
    let customer_email = Customer::find(invoice.customer_id)
        .await?
        .and_then(|customer| customer.email);
    let html_url = match member.tenant.html_template {
        Some(_) => Some(route!(invoice_html::show, &invoice)?),
        None => None,
    };

    Ok(inertia::render(
        "invoices/Show",
        props! {
            pdf_url,
            share_url,
            email_url,
            customer_email,
            html_url,
            default_template => member.tenant.default_template,
            templates => PdfTemplate::ALL,
            authors,
            invoice => InvoiceDetail::from(invoice),
            newer,
            older,
            payments,
            activity => inertia::optional(async move || activities::of(tenant_id, "invoice", invoice_id).await),
            can,
            projects => projects::options(&member).await?,
            payment_methods => PaymentMethod::ALL,
            today => dates::today(),
        },
    ))
}

pub async fn edit(mut invoice: Invoice) -> laravel::Result<Page> {
    let member = TenantUser::current().await?;
    member.authorize(InvoicePolicy::update, &invoice).await?;

    load_items(&mut invoice).await?;
    let (customer_id, project_id) = (invoice.customer_id, invoice.project_id);

    form_page(&member, Some(invoice), Some(customer_id), project_id).await
}

pub async fn update(invoice: Invoice, Valid(form): Valid<InvoiceForm>) -> laravel::Result<Redirect> {
    let member = TenantUser::current().await?;
    let draft = form.into_draft(&member, invoice.project_id)?;
    let invoice = invoices::update(&member, &invoice, draft).await?;
    inertia::flash("status", "saved")?;

    Ok(redirect!(show, &invoice))
}

pub(crate) async fn load_items(invoice: &mut Invoice) -> laravel::Result<()> {
    invoice
        .load(Invoice::items.query(|items| items.order_by(InvoiceItem::position)))
        .await
}

/// Active customers and products to pick from, plus the invoice's own customer even once archived.
async fn form_page(
    member: &TenantUser,
    invoice: Option<Invoice>,
    customer_id: Option<u64>,
    project_id: Option<u64>,
) -> laravel::Result<Page> {
    let mut choosable = Customer::archived_at.is_null();
    if let Some(invoice) = &invoice {
        choosable |= Customer::id.eq(invoice.customer_id);
    }

    let customers: Vec<CustomerOption> = Customer::query()
        .filter(choosable)
        .order_by(Customer::name)
        .get()
        .await?
        .into_iter()
        .map(CustomerOption::from)
        .collect();
    let products: Vec<ProductOption> = Product::query()
        .filter(Product::is_active.eq(true))
        .order_by(Product::name)
        .get()
        .await?
        .into_iter()
        .map(|product| ProductOption {
            id: product.id,
            name: product.name,
            category: product.category,
            unit_id: product.unit_id,
            default_price: product.default_price,
        })
        .collect();

    Ok(inertia::render(
        "invoices/Form",
        props! {
            invoice => invoice.map(InvoiceDetail::from),
            customers,
            products,
            units => Unit::query().order_by(Unit::id).get().await?,
            today => dates::today(),
            customer_id,
            projects => projects::options(member).await?,
            project_id,
        },
    ))
}

impl From<Invoice> for InvoiceDetail {
    fn from(invoice: Invoice) -> Self {
        Self {
            id: invoice.id,
            subtotal: invoice.subtotal(),
            balance: invoice.balance(),
            items: invoice.items.iter().map(ItemRow::from).collect(),
            proforma_number: invoice.proforma_number,
            invoice_number: invoice.invoice_number,
            status: invoice.status,
            customer_id: invoice.customer_id,
            customer: invoice.customer_snapshot,
            issue_date: invoice.issue_date,
            due_date: invoice.due_date,
            discount_amount: invoice.discount_amount,
            total_amount: invoice.total_amount,
            amount_paid: invoice.amount_paid,
            notes: invoice.notes,
            project_id: invoice.project_id,
        }
    }
}

impl From<Payment> for PaymentRow {
    fn from(payment: Payment) -> Self {
        Self {
            id: payment.id,
            amount: payment.amount,
            paid_at: payment.paid_at,
            method: payment.method,
            reference: payment.reference,
            reversed_at: payment.reversed_at,
        }
    }
}
