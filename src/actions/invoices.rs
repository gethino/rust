use laravel::auth::Authorizable;
use laravel::db::{self, col};
use laravel::model::{create, update};
use laravel::time::civil::Date;
use laravel::validation::invalid;

use crate::activity;
use crate::models::{
    Customer, CustomerSnapshot, Invoice, InvoiceItem, InvoicePolicy, InvoiceStatus, Payment, PaymentMethod,
    PaymentPolicy, Project, Register, TenantUser, Unit,
};
use crate::support::{dates, money};

/// A validated invoice in whole dirhams and thousandths, ready to save.
pub struct Draft {
    pub customer_id: u64,
    pub issue_date: Date,
    pub due_date: Option<Date>,
    pub discount: i64,
    pub notes: Option<String>,
    pub project_id: Option<u64>,
    pub lines: Vec<Line>,
}

pub struct Line {
    pub product_id: Option<u64>,
    pub description: String,
    pub unit_id: u64,
    pub quantity: i64,
    pub unit_price: i64,
}

impl Line {
    pub fn total(&self) -> Option<i64> {
        money::line_total(self.quantity, self.unit_price)
    }
}

impl Draft {
    pub fn subtotal(&self) -> Option<i64> {
        self.lines
            .iter()
            .try_fold(0_i64, |sum, line| sum.checked_add(line.total()?))
            .filter(|subtotal| *subtotal <= money::MAX_TOTAL)
    }

    pub fn total(&self) -> Option<i64> {
        self.subtotal()?.checked_sub(self.discount)
    }
}

pub struct NewPayment {
    pub amount: i64,
    pub paid_at: Date,
    pub method: PaymentMethod,
    pub reference: Option<String>,
    pub register_id: Option<u64>,
}

/// SQLite has one writer, and a transaction that read before another one committed must start over.
const ATTEMPTS: u32 = 5;

/// Start a proforma under the tenant's next proforma number.
pub async fn create(member: &TenantUser, draft: Draft) -> laravel::Result<Invoice> {
    let (snapshot, total) = prepare(&draft).await?;

    let invoice = db::transaction_with_attempts(ATTEMPTS, async |_| {
        let seq = Invoice::query().max::<i64>(Invoice::proforma_seq).await?.unwrap_or(0) + 1;
        let invoice = create!(Invoice {
            proforma_seq: seq,
            proforma_number: number(&member.tenant.proforma_prefix, seq),
            customer_id: draft.customer_id,
            customer_snapshot: snapshot.clone(),
            issue_date: draft.issue_date,
            due_date: draft.due_date,
            discount_amount: draft.discount,
            total_amount: total,
            notes: draft.notes.as_deref(),
            project_id: draft.project_id,
            created_by_user_id: member.user_id,
        })
        .await?;
        write_items(&invoice, &draft).await?;

        Ok(invoice)
    })
    .await?;

    activity::log("invoice.created", Some(("invoice", invoice.id, invoice.number())), None).await;

    Ok(invoice)
}

/// A counter sale: an invoice created, finalized and paid in full in one step.
pub async fn sell(
    member: &TenantUser,
    register: &Register,
    draft: Draft,
    method: PaymentMethod,
) -> laravel::Result<Invoice> {
    let invoice = create(member, draft).await?;
    let invoice = finalize(member, &invoice).await?;
    let payment = NewPayment {
        amount: invoice.balance(),
        paid_at: dates::today(),
        method,
        reference: None,
        register_id: Some(register.id),
    };

    record_payment(member, &invoice, payment).await
}

/// Replace an editable invoice's customer, dates, and lines. A final invoice can't drop below what's paid.
pub async fn update(member: &TenantUser, invoice: &Invoice, draft: Draft) -> laravel::Result<Invoice> {
    let (snapshot, total) = prepare(&draft).await?;

    let (invoice, changes) = db::transaction_with_attempts(ATTEMPTS, async |_| {
        let mut invoice = locked(invoice.id).await?;
        member.authorize(InvoicePolicy::update, &invoice).await?;
        if total < invoice.amount_paid {
            invalid!(discount_amount => "below_paid");
        }
        let status = invoice.status.settled(total, invoice.amount_paid);
        let before = InvoiceItem::query()
            .filter(InvoiceItem::invoice_id.eq(invoice.id))
            .get()
            .await?;
        let mut changes = changes(&invoice, &before, &draft, &snapshot, total);
        changes.extend(project_change(invoice.project_id, draft.project_id).await?);

        update!(invoice {
            customer_id: draft.customer_id,
            customer_snapshot: snapshot.clone(),
            issue_date: draft.issue_date,
            due_date: draft.due_date,
            discount_amount: draft.discount,
            total_amount: total,
            notes: draft.notes.clone(),
            project_id: draft.project_id,
            status,
        })
        .await?;
        invoice.items().delete().await?;
        write_items(&invoice, &draft).await?;

        Ok((invoice, changes))
    })
    .await?;

    activity::log_changes("invoice.updated", ("invoice", invoice.id, invoice.number()), &changes).await;

    Ok(invoice)
}

/// Move an invoice to another project, or out of any, whatever its status: its amounts don't change.
pub async fn assign_project(
    member: &TenantUser,
    invoice: &Invoice,
    project_id: Option<u64>,
) -> laravel::Result<Invoice> {
    let (invoice, change) = db::transaction_with_attempts(ATTEMPTS, async |_| {
        let mut invoice = locked(invoice.id).await?;
        member.authorize(InvoicePolicy::assign_project, &invoice).await?;
        let change = project_change(invoice.project_id, project_id).await?;

        update!(invoice { project_id }).await?;

        Ok((invoice, change))
    })
    .await?;

    if let Some(change) = change {
        activity::log_changes("invoice.updated", ("invoice", invoice.id, invoice.number()), &[change]).await;
    }

    Ok(invoice)
}

/// Turn a proforma into a final invoice under the tenant's next invoice number.
pub async fn finalize(member: &TenantUser, invoice: &Invoice) -> laravel::Result<Invoice> {
    let invoice = db::transaction_with_attempts(ATTEMPTS, async |_| {
        let mut invoice = locked(invoice.id).await?;
        member.authorize(InvoicePolicy::finalize, &invoice).await?;
        let customer = Customer::find_or_fail(invoice.customer_id).await?;
        let seq = Invoice::query().max::<i64>(Invoice::invoice_seq).await?.unwrap_or(0) + 1;

        update!(invoice {
            status: InvoiceStatus::Final,
            invoice_seq: Some(seq),
            invoice_number: Some(number(&member.tenant.invoice_prefix, seq)),
            customer_snapshot: CustomerSnapshot::from(&customer),
            finalized_at: Some(laravel::now()),
        })
        .await?;

        Ok(invoice)
    })
    .await?;

    activity::log(
        "invoice.finalized",
        Some(("invoice", invoice.id, invoice.number())),
        None,
    )
    .await;

    Ok(invoice)
}

pub async fn cancel(member: &TenantUser, invoice: &Invoice) -> laravel::Result<Invoice> {
    let invoice = db::transaction_with_attempts(ATTEMPTS, async |_| {
        let mut invoice = locked(invoice.id).await?;
        member.authorize(InvoicePolicy::cancel, &invoice).await?;

        update!(invoice {
            status: InvoiceStatus::Cancelled,
            cancelled_at: Some(laravel::now()),
        })
        .await?;

        Ok(invoice)
    })
    .await?;

    activity::log(
        "invoice.cancelled",
        Some(("invoice", invoice.id, invoice.number())),
        None,
    )
    .await;

    Ok(invoice)
}

pub async fn record_payment(member: &TenantUser, invoice: &Invoice, payment: NewPayment) -> laravel::Result<Invoice> {
    let invoice = db::transaction_with_attempts(ATTEMPTS, async |_| {
        let invoice = locked(invoice.id).await?;
        member.authorize(PaymentPolicy::record, &invoice).await?;
        if payment.amount > invoice.balance() {
            invalid!(amount => "overpayment");
        }

        create!(Payment {
            invoice_id: invoice.id,
            amount: payment.amount,
            paid_at: payment.paid_at,
            method: payment.method,
            reference: payment.reference.as_deref(),
            register_id: payment.register_id,
            created_by_user_id: member.user_id,
        })
        .await?;

        settle(invoice).await
    })
    .await?;

    let amount = money::plain(payment.amount);
    activity::log(
        "payment.recorded",
        Some(("invoice", invoice.id, invoice.number())),
        Some(&amount),
    )
    .await;

    Ok(invoice)
}

/// Keep a reversed payment in the history, but stop counting it towards the invoice.
pub async fn reverse_payment(member: &TenantUser, payment: &Payment) -> laravel::Result<Invoice> {
    let invoice = db::transaction_with_attempts(ATTEMPTS, async |_| {
        let invoice = locked(payment.invoice_id).await?;
        let mut payment = Payment::find_or_fail(payment.id).await?;
        member.authorize(PaymentPolicy::reverse, &payment).await?;

        update!(payment {
            reversed_at: Some(laravel::now()),
            reversed_by_user_id: Some(member.user_id),
        })
        .await?;

        settle(invoice).await
    })
    .await?;

    let amount = money::plain(payment.amount);
    activity::log(
        "payment.reversed",
        Some(("invoice", invoice.id, invoice.number())),
        Some(&amount),
    )
    .await;

    Ok(invoice)
}

/// Read the invoice again inside the transaction, locked against other writers, so its checks see
/// payments, edits, and status changes that landed after the request first loaded it.
async fn locked(id: u64) -> laravel::Result<Invoice> {
    db::table("invoices")
        .filter(col("id").eq(id))
        .lock_for_update()
        .value::<i64>("id")
        .await?;

    Invoice::find_or_fail(id).await
}

async fn prepare(draft: &Draft) -> laravel::Result<(CustomerSnapshot, i64)> {
    let customer = Customer::find_or_fail(draft.customer_id).await?;
    let Some(total) = draft.total() else {
        invalid!(items => "too_large");
    };

    Ok((CustomerSnapshot::from(&customer), total))
}

/// What an edit changes, as language-neutral entries the activity timeline words and formats. Lines are paired by
/// description, because an edit rewrites them all.
fn changes(
    invoice: &Invoice,
    before: &[InvoiceItem],
    draft: &Draft,
    snapshot: &CustomerSnapshot,
    total: i64,
) -> Vec<serde_json::Value> {
    use serde_json::{Value, json};

    const LIMIT: usize = 20;
    let note = |notes: &Option<String>| notes.as_deref().map(|text| text.chars().take(80).collect::<String>());
    let mut changes: Vec<Value> = Vec::new();
    let mut field = |name: &str, from: Value, to: Value| {
        if from != to {
            changes.push(json!({ "field": name, "from": from, "to": to }));
        }
    };

    field("customer", json!(invoice.customer_snapshot.name), json!(snapshot.name));
    field(
        "issue_date",
        json!(invoice.issue_date.to_string()),
        json!(draft.issue_date.to_string()),
    );
    field(
        "due_date",
        json!(invoice.due_date.map(|date| date.to_string())),
        json!(draft.due_date.map(|date| date.to_string())),
    );
    field("discount", json!(invoice.discount_amount), json!(draft.discount));
    field("notes", json!(note(&invoice.notes)), json!(note(&draft.notes)));
    field("total", json!(invoice.total_amount), json!(total));

    let mut unmatched: Vec<&InvoiceItem> = before.iter().collect();
    for line in &draft.lines {
        let Some(at) = unmatched.iter().position(|item| item.description == line.description) else {
            changes.push(json!({ "field": "item.added", "item": line.description, "quantity": line.quantity, "price": line.unit_price }));
            continue;
        };
        let item = unmatched.remove(at);
        for (name, from, to) in [
            ("item.quantity", item.quantity, line.quantity),
            ("item.price", item.unit_price, line.unit_price),
        ] {
            if from != to {
                changes.push(json!({ "field": name, "item": line.description, "from": from, "to": to }));
            }
        }
    }
    for item in unmatched {
        changes.push(json!({ "field": "item.removed", "item": item.description, "quantity": item.quantity, "price": item.unit_price }));
    }

    changes.truncate(LIMIT);
    changes
}

/// The activity entry for moving between projects, by name so it still reads right once a project is renamed.
async fn project_change(from: Option<u64>, to: Option<u64>) -> laravel::Result<Option<serde_json::Value>> {
    if from == to {
        return Ok(None);
    }

    Ok(Some(serde_json::json!({
        "field": "project",
        "from": Project::name_of(from).await?,
        "to": Project::name_of(to).await?,
    })))
}

async fn write_items(invoice: &Invoice, draft: &Draft) -> laravel::Result<()> {
    let units = Unit::query().get().await?;
    for (position, line) in (0_i32..).zip(&draft.lines) {
        let Some(unit) = units.iter().find(|unit| unit.id == line.unit_id) else {
            invalid!(items => "unit");
        };
        create!(invoice.items() {
            product_id: line.product_id,
            description: &line.description,
            unit_id: unit.id,
            unit_ar: &unit.name_ar,
            unit_en: &unit.name_en,
            quantity: line.quantity,
            unit_price: line.unit_price,
            line_total: line.total().unwrap_or_default(),
            position,
        })
        .await?;
    }

    Ok(())
}

/// Recount what's paid from the payments that still stand, and mark the (freshly locked) invoice paid or unpaid.
async fn settle(mut invoice: Invoice) -> laravel::Result<Invoice> {
    let amount_paid = Payment::query()
        .filter(Payment::invoice_id.eq(invoice.id) & Payment::reversed_at.is_null())
        .sum::<i64>(Payment::amount)
        .await?
        .unwrap_or(0);
    let status = invoice.status.settled(invoice.total_amount, amount_paid);

    update!(invoice { amount_paid, status }).await?;

    Ok(invoice)
}

fn number(prefix: &str, seq: i64) -> String {
    format!("{prefix}-{seq:04}")
}
