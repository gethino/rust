use std::collections::{HashMap, HashSet};

use laravel::console::{Console, command};
use laravel::container::Inject;
use laravel::db;
use laravel::model::{create, update};
use laravel::prelude::*;
use laravel::time::civil::Date;
use serde::Deserialize;
use serde_json::json;

use crate::models::{
    Activity, Customer, CustomerKind, CustomerSnapshot, Invoice, InvoiceStatus, PaymentMethod, Product, Tenant,
    TenantUser, Unit, User,
};
use crate::services::tenant_databases::TenantDatabases;
use crate::support::phone;

/// Shared by every imported customer who had no phone; searching `0000000` lists them.
const PLACEHOLDER_PHONE: &str = "+218000000000";

#[derive(Deserialize)]
struct SourceCustomer {
    id: u64,
    name: String,
    contact_name: Option<String>,
    phone: Option<String>,
    email: Option<String>,
    /// Exports that know a customer is a business (not a person) say so.
    #[serde(default)]
    company: bool,
    #[serde(default)]
    address: Option<String>,
    #[serde(default)]
    location: Option<String>,
}

#[derive(Deserialize)]
struct SourceItem {
    id: u64,
    name: String,
    price: i64,
    unit: Option<String>,
}

#[derive(Deserialize)]
struct SourceInvoice {
    id: u64,
    number: String,
    date: String,
    due: Option<String>,
    status: String,
    sub_total: i64,
    discount_val: i64,
    tax: i64,
    total: i64,
    due_amount: i64,
    notes: Option<String>,
    customer_id: u64,
}

#[derive(Deserialize)]
struct SourceLine {
    invoice_id: u64,
    item_id: Option<u64>,
    name: String,
    description: Option<String>,
    quantity: String,
    price: i64,
    total: i64,
    discount_val: i64,
    unit: Option<String>,
}

#[derive(Deserialize)]
struct SourcePayment {
    id: u64,
    invoice_id: Option<u64>,
    amount: i64,
    date: String,
    method: Option<String>,
    #[serde(rename = "ref")]
    reference: Option<String>,
    notes: Option<String>,
}

struct NewCustomer {
    source_id: u64,
    kind: CustomerKind,
    company_name: Option<String>,
    name: String,
    phone: String,
    email: Option<String>,
    address: Option<String>,
    location: Option<String>,
}

struct NewProduct {
    source_id: u64,
    name: String,
    unit: &'static str,
    price: i64,
}

struct NewLine {
    product_source_id: Option<u64>,
    description: String,
    unit: &'static str,
    quantity: i64,
    unit_price: i64,
    line_total: i64,
}

struct NewPayment {
    amount: i64,
    paid_at: Date,
    method: PaymentMethod,
    reference: Option<String>,
}

struct NewInvoice {
    seq: i64,
    number: String,
    customer_source_id: u64,
    status: InvoiceStatus,
    issue_date: Date,
    due_date: Option<Date>,
    discount: i64,
    total: i64,
    notes: Option<String>,
    lines: Vec<NewLine>,
    payments: Vec<NewPayment>,
}

#[derive(Default)]
struct Plan {
    customers: Vec<NewCustomer>,
    products: Vec<NewProduct>,
    invoices: Vec<NewInvoice>,
    /// Source rows that can't be imported, kept in `skipped.json` so nothing is lost silently.
    skipped: Vec<serde_json::Value>,
    /// Anything that would make the imported books differ from the source; a real run refuses while there are any.
    problems: Vec<String>,
}

/// Import one company's customers, products, invoices and payments from an InvoiceShelf export into an empty business.
/// `scripts/invoiceshelf/README.md` explains how to produce the export directory and run this.
#[command("import:invoiceshelf")]
async fn import_invoiceshelf(
    /// The business's slug.
    slug: String,
    /// Directory holding customers.json, items.json, invoices.json, lines.json and payments.json.
    directory: String,
    /// The email of the member the imported invoices and payments are attributed to.
    user_email: String,
    /// Show what would be imported without writing anything.
    #[arg(long)]
    dry_run: bool,
    databases: Inject<TenantDatabases>,
    console: &mut Console,
) -> laravel::Result<()> {
    let plan = plan(
        read(&directory, "customers").await?,
        read(&directory, "items").await?,
        read(&directory, "invoices").await?,
        read(&directory, "lines").await?,
        read(&directory, "payments").await?,
    );

    let skipped = format!("{directory}/skipped.json");
    tokio::fs::write(&skipped, serde_json::to_vec_pretty(&plan.skipped)?).await?;

    console.line(format!(
        "Customers: {} ({} with the placeholder phone).",
        plan.customers.len(),
        plan.customers
            .iter()
            .filter(|customer| customer.phone == PLACEHOLDER_PHONE)
            .count()
    ));
    console.line(format!("Products: {}.", plan.products.len()));
    console.line(format!(
        "Invoices: {} ({} lines, {} payments), total {}, paid {}.",
        plan.invoices.len(),
        plan.invoices.iter().map(|invoice| invoice.lines.len()).sum::<usize>(),
        plan.invoices
            .iter()
            .map(|invoice| invoice.payments.len())
            .sum::<usize>(),
        plan.invoices.iter().map(|invoice| invoice.total).sum::<i64>(),
        plan.invoices
            .iter()
            .flat_map(|invoice| &invoice.payments)
            .map(|payment| payment.amount)
            .sum::<i64>(),
    ));
    console.line(format!("Skipped rows (listed in {skipped}): {}.", plan.skipped.len()));
    for problem in &plan.problems {
        console.line(format!("PROBLEM: {problem}"));
    }

    if dry_run {
        console.line("Dry run: nothing was written.");

        return Ok(());
    }

    if !plan.problems.is_empty() {
        return Err(laravel::Error::msg(
            "The export doesn't reconcile; fix the problems above first.",
        ));
    }

    let tenant = Tenant::query().filter(Tenant::slug.eq(&slug)).first_or_fail().await?;
    let user = User::query()
        .filter(User::email.eq(user_email.to_lowercase()))
        .first_or_fail()
        .await?;
    let connection = databases.connect(&tenant).await?;

    db::using_connection(&connection, write(&plan, user.id)).await?;

    console.success(format!("Imported into `{}`.", tenant.name));

    Ok(())
}

async fn read<T: serde::de::DeserializeOwned>(directory: &str, name: &str) -> laravel::Result<Vec<T>> {
    Ok(serde_json::from_slice(
        &tokio::fs::read(format!("{directory}/{name}.json")).await?,
    )?)
}

async fn write(plan: &Plan, user_id: u64) -> laravel::Result<()> {
    if Customer::query().exists().await? || Product::query().exists().await? || Invoice::query().exists().await? {
        return Err(laravel::Error::msg(
            "The business already has data; import into an empty one.",
        ));
    }

    db::transaction(async |_| {
        let mut customers = HashMap::new();
        for source in &plan.customers {
            let customer = create!(Customer {
                kind: source.kind,
                company_name: source.company_name.as_deref(),
                name: &source.name,
                phone: &source.phone,
                email: source.email.as_deref(),
                address: source.address.as_deref(),
                location: source.location.as_deref(),
            })
            .await?;
            customers.insert(source.source_id, customer);
        }

        let units = Unit::query().get().await?;
        let mut products = HashMap::new();
        for source in &plan.products {
            let product = create!(Product {
                name: &source.name,
                unit_id: unit_id(&units, source.unit),
                default_price: source.price,
            })
            .await?;
            products.insert(source.source_id, product.id);
        }

        for source in &plan.invoices {
            let customer = &customers[&source.customer_source_id];
            let numbered = source.status != InvoiceStatus::Proforma;
            let amount_paid: i64 = source.payments.iter().map(|payment| payment.amount).sum();

            let invoice = create!(Invoice {
                proforma_seq: source.seq,
                proforma_number: format!("PRO-{:06}", source.seq),
                invoice_seq: numbered.then_some(source.seq),
                invoice_number: numbered.then(|| source.number.clone()),
                customer_id: customer.id,
                customer_snapshot: CustomerSnapshot::from(customer),
                status: source.status,
                issue_date: source.issue_date,
                due_date: source.due_date,
                discount_amount: source.discount,
                total_amount: source.total,
                amount_paid,
                notes: source.notes.as_deref(),
                created_by_user_id: user_id,
                finalized_at: numbered.then(laravel::now),
            })
            .await?;

            for (position, line) in source.lines.iter().enumerate() {
                create!(crate::models::InvoiceItem {
                    invoice_id: invoice.id,
                    product_id: line.product_source_id.and_then(|id| products.get(&id).copied()),
                    description: &line.description,
                    unit_id: unit_id(&units, line.unit),
                    unit_ar: unit_of(&units, line.unit).name_ar.as_str(),
                    unit_en: unit_of(&units, line.unit).name_en.as_str(),
                    quantity: line.quantity,
                    unit_price: line.unit_price,
                    line_total: line.line_total,
                    position: i32::try_from(position + 1).unwrap_or(i32::MAX),
                })
                .await?;
            }

            for payment in &source.payments {
                create!(crate::models::Payment {
                    invoice_id: invoice.id,
                    amount: payment.amount,
                    paid_at: payment.paid_at,
                    method: payment.method,
                    reference: payment.reference.as_deref(),
                    created_by_user_id: user_id,
                })
                .await?;
            }
        }

        Ok(())
    })
    .await
}

/// Maps the export onto the app's rules without touching a database, and records every place the two disagree.
/// Money in both systems is thousandths of a dinar, so amounts carry over unchanged.
fn plan(
    customers: Vec<SourceCustomer>,
    items: Vec<SourceItem>,
    invoices: Vec<SourceInvoice>,
    lines: Vec<SourceLine>,
    payments: Vec<SourcePayment>,
) -> Plan {
    let mut plan = Plan::default();

    for source in customers {
        let name = tidy(&source.name);
        // Customers need a phone here, so those without one get the obvious placeholder to find and fix later.
        let phone = match source
            .phone
            .as_deref()
            .filter(|raw| raw.chars().any(|c| c.is_alphanumeric()))
        {
            Some(raw) => phone::normalize(raw),
            None => PLACEHOLDER_PHONE.to_owned(),
        };
        if !phone::is_valid(&phone) {
            plan.problems
                .push(format!("customer {} ({name}) has an invalid phone", source.id));
            continue;
        }

        let contact = source
            .contact_name
            .as_deref()
            .map(tidy)
            .filter(|contact| !contact.is_empty() && *contact != name);
        let (kind, company_name, name) = match contact {
            Some(contact) => (CustomerKind::PersonInCompany, Some(name), contact),
            None if source.company => (CustomerKind::Company, None, name),
            None => (CustomerKind::Person, None, name),
        };

        plan.customers.push(NewCustomer {
            source_id: source.id,
            kind,
            company_name,
            name,
            phone,
            email: source
                .email
                .map(|email| email.trim().to_lowercase())
                .filter(|email| !email.is_empty()),
            address: source.address.as_deref().map(tidy).filter(|text| !text.is_empty()),
            location: source.location.as_deref().map(tidy).filter(|text| !text.is_empty()),
        });
    }

    for source in items {
        plan.products.push(NewProduct {
            source_id: source.id,
            name: tidy(&source.name),
            unit: unit_name(source.unit.as_deref()),
            price: source.price,
        });
    }

    let customer_ids: HashSet<u64> = plan.customers.iter().map(|customer| customer.source_id).collect();
    let product_ids: HashSet<u64> = plan.products.iter().map(|product| product.source_id).collect();
    let mut lines_by_invoice: HashMap<u64, Vec<SourceLine>> = HashMap::new();
    for line in lines {
        lines_by_invoice.entry(line.invoice_id).or_default().push(line);
    }
    let mut payments_by_invoice: HashMap<u64, Vec<SourcePayment>> = HashMap::new();
    for payment in payments {
        match payment.invoice_id {
            Some(invoice_id) if payment.amount > 0 => payments_by_invoice.entry(invoice_id).or_default().push(payment),
            _ => plan.skipped.push(json!({
                "kind": if payment.invoice_id.is_none() { "payment without an invoice" } else { "zero payment" },
                "source_payment_id": payment.id,
                "invoice_id": payment.invoice_id,
                "amount": payment.amount,
                "date": payment.date,
                "method": payment.method,
                "reference": payment.reference,
                "notes": payment.notes,
            })),
        }
    }

    for source in invoices {
        let label = source.number.clone();
        let Some(seq) = source
            .number
            .rsplit('-')
            .next()
            .and_then(|digits| digits.parse::<i64>().ok())
        else {
            plan.problems.push(format!("{label}: number has no sequence"));
            continue;
        };
        if !customer_ids.contains(&source.customer_id) {
            plan.problems.push(format!("{label}: its customer wasn't imported"));
        }
        if source.tax != 0 {
            plan.problems
                .push(format!("{label}: has tax, which the app doesn't model"));
        }

        let mut line_discounts = 0;
        let mut new_lines = Vec::new();
        for line in lines_by_invoice.remove(&source.id).unwrap_or_default() {
            let Some(quantity) = thousandths(&line.quantity) else {
                plan.problems.push(format!("{label}: bad quantity {}", line.quantity));
                continue;
            };
            // The app has no per-line discount: keep the gross line and move the discount to the invoice.
            let line_total = crate::support::money::line_total(quantity, line.price).unwrap_or_default();
            line_discounts += line.discount_val;
            if line_total - line.discount_val != line.total {
                plan.problems
                    .push(format!("{label}: line `{}` total doesn't match", line.name));
            }

            let description = match line
                .description
                .as_deref()
                .map(str::trim)
                .filter(|text| !text.is_empty())
            {
                Some(text) => format!("{}\n{text}", tidy(&line.name)),
                None => tidy(&line.name),
            };
            new_lines.push(NewLine {
                product_source_id: line.item_id.filter(|id| product_ids.contains(id)),
                description,
                unit: unit_name(line.unit.as_deref()),
                quantity,
                unit_price: line.price,
                line_total,
            });
        }

        let new_payments: Vec<NewPayment> = payments_by_invoice
            .remove(&source.id)
            .unwrap_or_default()
            .into_iter()
            .filter_map(|payment| {
                Some(NewPayment {
                    amount: payment.amount,
                    paid_at: payment.date.parse().ok()?,
                    method: match payment.method.as_deref() {
                        Some("Credit Card") => PaymentMethod::Card,
                        _ => PaymentMethod::Cash,
                    },
                    reference: payment.reference,
                })
            })
            .collect();

        let gross: i64 = new_lines.iter().map(|line| line.line_total).sum();
        let paid: i64 = new_payments.iter().map(|payment| payment.amount).sum();
        let discount = source.discount_val + line_discounts;
        if gross - line_discounts != source.sub_total || gross - discount + source.tax != source.total {
            plan.problems
                .push(format!("{label}: lines don't add up to the source total"));
        }
        if paid != source.total - source.due_amount {
            plan.problems
                .push(format!("{label}: payments don't match the paid amount"));
        }

        let status = match source.status.as_str() {
            "DRAFT" => InvoiceStatus::Proforma,
            "COMPLETED" => InvoiceStatus::Paid,
            "SENT" => InvoiceStatus::Final.settled(source.total, paid),
            other => {
                plan.problems.push(format!("{label}: unknown status {other}"));
                continue;
            }
        };
        let (Some(issue_date), due_date) = (
            tripoli_date(&source.date),
            source.due.as_deref().and_then(|due| due.parse().ok()),
        ) else {
            plan.problems.push(format!("{label}: bad date {}", source.date));
            continue;
        };

        plan.invoices.push(NewInvoice {
            seq,
            number: source.number,
            customer_source_id: source.customer_id,
            status,
            issue_date,
            due_date,
            discount,
            total: source.total,
            notes: source
                .notes
                .map(|notes| plain_text(&notes))
                .filter(|notes| !notes.is_empty()),
            lines: new_lines,
            payments: new_payments,
        });
    }

    plan.problems.extend(
        lines_by_invoice
            .keys()
            .map(|id| format!("lines for unknown invoice {id}")),
    );

    plan
}

/// InvoiceShelf keeps notes as rich-text HTML (`<p>…</p>`); here they are plain text, one paragraph per line.
fn plain_text(html: &str) -> String {
    let mut text = String::new();
    let mut in_tag = false;
    for c in html
        .replace("</p>", "\n")
        .replace("<br>", "\n")
        .replace("<br/>", "\n")
        .replace("<br />", "\n")
        .chars()
    {
        match c {
            '<' => in_tag = true,
            '>' if in_tag => in_tag = false,
            _ if !in_tag => text.push(c),
            _ => {}
        }
    }

    text.replace("&nbsp;", " ")
        .replace("&lt;", "<")
        .replace("&gt;", ">")
        .replace("&quot;", "\"")
        .replace("&#39;", "'")
        .replace("&amp;", "&")
        .lines()
        .map(str::trim)
        .filter(|line| !line.is_empty())
        .collect::<Vec<_>>()
        .join("\n")
}

fn tidy(text: &str) -> String {
    text.split_whitespace().collect::<Vec<_>>().join(" ")
}

/// InvoiceShelf stores times in UTC; Libya is UTC+2 all year, so from 22:00 UTC the business date is the next day.
fn tripoli_date(timestamp: &str) -> Option<Date> {
    let (date, time) = timestamp.split_once(' ')?;
    let date: Date = date.parse().ok()?;
    let hour: u32 = time.get(..2)?.parse().ok()?;

    Some(if hour >= 22 { date.plus(1.days()) } else { date })
}

/// "2.50" is 2500 thousandths; more than three decimals would lose precision, so it is rejected.
fn thousandths(quantity: &str) -> Option<i64> {
    let (whole, fraction) = quantity.split_once('.').unwrap_or((quantity, ""));
    if fraction.len() > 3 && fraction[3..].chars().any(|digit| digit != '0') {
        return None;
    }
    let fraction = format!("{fraction:0<3}");

    whole
        .parse::<i64>()
        .ok()?
        .checked_mul(1000)?
        .checked_add(fraction[..3].parse().ok()?)
}

/// InvoiceShelf's unit names mapped to the company's default units by English name.
fn unit_name(unit: Option<&str>) -> &'static str {
    match unit {
        Some("box") => "Box",
        Some("meter") => "Meter",
        Some("sqm") => "m²",
        Some("hour") => "Hour",
        _ => "Piece",
    }
}

fn unit_of<'a>(units: &'a [Unit], name: &str) -> &'a Unit {
    units.iter().find(|unit| unit.name_en == name).unwrap_or(&units[0])
}

fn unit_id(units: &[Unit], name: &str) -> u64 {
    unit_of(units, name).id
}

#[cfg(test)]
mod tests {
    use super::{
        PLACEHOLDER_PHONE, SourceCustomer, SourceInvoice, SourceLine, SourcePayment, plain_text, plan, thousandths,
        tripoli_date,
    };
    use crate::models::{CustomerKind, InvoiceStatus};

    fn customer(id: u64, name: &str, contact: Option<&str>, phone: Option<&str>) -> SourceCustomer {
        SourceCustomer {
            id,
            name: name.into(),
            contact_name: contact.map(Into::into),
            phone: phone.map(Into::into),
            email: Some(" A@B.com ".into()),
            company: false,
            address: None,
            location: None,
        }
    }

    fn invoice(number: &str, status: &str, total: i64, due_amount: i64) -> SourceInvoice {
        SourceInvoice {
            id: 1,
            number: number.into(),
            date: "2026-08-20 23:29:00".into(),
            due: None,
            status: status.into(),
            sub_total: total,
            discount_val: 0,
            tax: 0,
            total,
            due_amount,
            notes: None,
            customer_id: 1,
        }
    }

    fn line(quantity: &str, price: i64, total: i64, discount_val: i64) -> SourceLine {
        SourceLine {
            invoice_id: 1,
            item_id: None,
            name: "Banner".into(),
            description: None,
            quantity: quantity.into(),
            price,
            total,
            discount_val,
            unit: None,
        }
    }

    fn payment(id: u64, invoice_id: Option<u64>, amount: i64) -> SourcePayment {
        SourcePayment {
            id,
            invoice_id,
            amount,
            date: "2026-08-21".into(),
            method: None,
            reference: Some(format!("PAY-{id}")),
            notes: None,
        }
    }

    #[test]
    fn it_gives_customers_without_a_phone_the_placeholder() {
        let plan = plan(
            vec![
                customer(1, "School", Some("Emad"), Some("\u{2066}+218 91-7141518\u{2069}")),
                customer(2, "Plain  Name", None, Some("0914344731")),
                customer(3, "No phone", None, None),
            ],
            vec![],
            vec![],
            vec![],
            vec![],
        );

        assert_eq!(plan.customers.len(), 3);
        assert_eq!(plan.customers[0].phone, "+218917141518");
        assert_eq!(plan.customers[0].kind, CustomerKind::PersonInCompany);
        assert_eq!(plan.customers[0].company_name.as_deref(), Some("School"));
        assert_eq!(plan.customers[1].name, "Plain Name");
        assert_eq!(plan.customers[1].email.as_deref(), Some("a@b.com"));
        assert_eq!(plan.customers[2].phone, PLACEHOLDER_PHONE);
    }

    #[test]
    fn it_moves_a_line_discount_to_the_invoice_and_keeps_the_totals() {
        let plan = plan(
            vec![customer(1, "A", None, None)],
            vec![],
            vec![invoice("INV-000004", "SENT", 9000, 4000)],
            vec![line("2.50", 4000, 9000, 1000)],
            vec![payment(1, Some(1), 5000), payment(2, Some(1), 0), payment(3, None, 700)],
        );

        assert!(plan.problems.is_empty(), "{:?}", plan.problems);
        let invoice = &plan.invoices[0];
        assert_eq!((invoice.seq, invoice.status), (4, InvoiceStatus::Final));
        assert_eq!((invoice.lines[0].quantity, invoice.lines[0].line_total), (2500, 10_000));
        assert_eq!((invoice.discount, invoice.total), (1000, 9000));
        assert_eq!(invoice.payments.len(), 1);
        assert_eq!(plan.skipped.len(), 2);
    }

    #[test]
    fn it_flags_an_export_that_does_not_reconcile() {
        let plan = plan(
            vec![customer(1, "A", None, None)],
            vec![],
            vec![invoice("INV-000005", "COMPLETED", 5000, 0)],
            vec![line("1", 5000, 5000, 0)],
            vec![],
        );

        assert_eq!(plan.problems, ["INV-000005: payments don't match the paid amount"]);
    }

    #[test]
    fn it_turns_rich_text_notes_into_plain_lines() {
        assert_eq!(
            plain_text("<p>تم التخفيض </p><p>المدفوع &amp; 100 &lt;دل&gt;</p>"),
            "تم التخفيض\nالمدفوع & 100 <دل>"
        );
        assert_eq!(plain_text("<p>&nbsp;</p>"), "");
        assert_eq!(plain_text("already plain"), "already plain");
    }

    #[test]
    fn it_converts_quantities_and_utc_times() {
        assert_eq!(thousandths("2.5"), Some(2500));
        assert_eq!(thousandths("10.00"), Some(10_000));
        assert_eq!(thousandths("0.0005"), None);
        assert_eq!(
            tripoli_date("2026-08-20 23:29:00").map(|d| d.to_string()),
            Some("2026-08-21".into())
        );
        assert_eq!(
            tripoli_date("2026-08-20 21:59:00").map(|d| d.to_string()),
            Some("2026-08-20".into())
        );
    }
}

/// One imported invoice's real origin in InvoiceShelf.
#[derive(Deserialize)]
struct SourceHistory {
    /// The InvoiceShelf invoice number, such as `INV-000004`.
    number: String,
    /// When it was created, as an RFC 3339 UTC time.
    created_at: String,
    /// The creator's name in InvoiceShelf; none when it never recorded one.
    creator_name: Option<String>,
}

/// Give imported invoices their real creator and created time, with the "created" entry in their history. Creators
/// are matched by name against the business's members; invoices that were already given a history entry are left alone.
#[command("import:invoiceshelf-history")]
async fn import_invoiceshelf_history(
    /// The business's slug.
    slug: String,
    /// A JSON file of `{number, created_at, creator_name}` rows, one per InvoiceShelf invoice.
    file: String,
    /// Show what would change without writing anything.
    #[arg(long)]
    dry_run: bool,
    databases: Inject<TenantDatabases>,
    console: &mut Console,
) -> laravel::Result<()> {
    let rows: Vec<SourceHistory> = serde_json::from_slice(&tokio::fs::read(&file).await?)?;
    let tenant = Tenant::query().filter(Tenant::slug.eq(&slug)).first_or_fail().await?;

    let member_ids: Vec<u64> = TenantUser::query()
        .filter(TenantUser::tenant_id.eq(tenant.id))
        .get()
        .await?
        .into_iter()
        .map(|member| member.user_id)
        .collect();
    let members = User::query().filter(User::id.is_in(&member_ids)).get().await?;
    let creator = |name: &str| {
        let mut matches = members
            .iter()
            .filter(|user| user.name.eq_ignore_ascii_case(name.trim()));
        match (matches.next(), matches.next()) {
            (Some(user), None) => Some(user.id),
            _ => None,
        }
    };

    let already: HashSet<u64> = Activity::query()
        .filter(Activity::tenant_id.eq(tenant.id) & Activity::action.eq("invoice.created"))
        .get()
        .await?
        .into_iter()
        .filter_map(|entry| entry.subject_id)
        .collect();

    let connection = databases.connect(&tenant).await?;
    let (mut changed, mut unmatched_names, mut skipped) = (0, HashSet::new(), 0);

    for row in &rows {
        let created_at: laravel::time::Timestamp = row
            .created_at
            .parse()
            .map_err(|error: laravel::time::Error| laravel::Error::msg(error.to_string()))?;
        let user_id = row.creator_name.as_deref().and_then(|name| {
            let found = creator(name);
            if found.is_none() {
                unmatched_names.insert(name.to_owned());
            }
            found
        });

        // Drafts are numbered INV- in InvoiceShelf and PRO- here, with the same digits.
        let proforma = row.number.replacen("INV-", "PRO-", 1);
        let Some(mut invoice) = db::using_connection(&connection, async {
            Invoice::query()
                .filter(Invoice::invoice_number.eq(&row.number) | Invoice::proforma_number.eq(&proforma))
                .first()
                .await
        })
        .await?
        else {
            console.line(format!("No invoice {}; skipped.", row.number));
            skipped += 1;
            continue;
        };
        if already.contains(&invoice.id) {
            skipped += 1;
            continue;
        }
        changed += 1;
        if dry_run {
            continue;
        }

        db::using_connection(&connection, async {
            update!(invoice {
                created_at,
                created_by_user_id: user_id.unwrap_or(invoice.created_by_user_id),
            })
            .await
        })
        .await?;
        create!(Activity {
            tenant_id: tenant.id,
            user_id,
            action: "invoice.created",
            subject_type: "invoice",
            subject_id: invoice.id,
            subject_label: invoice.number(),
            created_at,
        })
        .await?;
    }

    console.line(format!(
        "{changed} invoices given their history, {skipped} left as they were."
    ));
    for name in &unmatched_names {
        console.line(format!(
            "No unique member named `{name}`; those invoices keep their creator unknown."
        ));
    }
    if dry_run {
        console.line("Dry run: nothing was written.");
    }

    Ok(())
}
