use laravel::storage;
use laravel::time::civil::Date;
use serde::Serialize;

use crate::models::{Invoice, InvoiceStatus, Locale, Tenant};
use crate::support::money::MILLI;
use crate::support::phone;
use crate::support::words;

/// The business printed on every page: its name, contacts, bank details and logo.
pub struct Letterhead {
    pub locale: Locale,
    pub company: Company,
    pub logo: Option<Logo>,
}

#[derive(Serialize)]
pub struct Company {
    pub name: String,
    pub phone: Option<String>,
    pub address: Option<String>,
    pub bank_details: Option<String>,
}

pub struct Logo {
    pub extension: String,
    pub bytes: Vec<u8>,
}

impl Letterhead {
    pub async fn of(tenant: &Tenant) -> laravel::Result<Self> {
        let logo = match &tenant.logo_path {
            Some(path) if storage::exists(path).await? => Some(Logo {
                extension: path.rsplit('.').next().unwrap_or("png").to_owned(),
                bytes: storage::get(path).await?.to_vec(),
            }),
            _ => None,
        };

        Ok(Self {
            locale: tenant.locale,
            company: Company {
                name: tenant.name.clone(),
                phone: tenant.phone.as_deref().map(phone::display),
                address: tenant.address.clone(),
                bank_details: tenant.bank_details.clone(),
            },
            logo,
        })
    }
}

/// One invoice as the templates print it: every value already formatted in the tenant's language.
#[derive(Serialize)]
pub struct InvoiceDocument {
    title: &'static str,
    number: String,
    proforma_number: Option<String>,
    status: InvoiceStatus,
    mark: Option<&'static str>,
    issue_date: String,
    due_date: Option<String>,
    customer: Customer,
    items: Vec<Item>,
    subtotal: String,
    discount: Option<String>,
    total: String,
    total_in_words: String,
    paid: Option<String>,
    balance: Option<String>,
    /// `paid`, `partial` or `due` once the invoice is issued; absent on proformas and cancelled invoices.
    payment_status: Option<&'static str>,
    notes: Option<String>,
}

#[derive(Serialize)]
struct Customer {
    name: String,
    company: Option<String>,
    phone: String,
    address: Option<String>,
}

#[derive(Serialize)]
struct Item {
    description: String,
    quantity: String,
    unit: String,
    unit_price: String,
    amount: String,
}

impl InvoiceDocument {
    /// An empty document, only for listing the fields a template can use.
    pub fn example() -> Self {
        Self {
            title: "",
            number: String::new(),
            proforma_number: None,
            status: InvoiceStatus::Proforma,
            mark: None,
            issue_date: String::new(),
            due_date: None,
            customer: Customer {
                name: String::new(),
                company: None,
                phone: String::new(),
                address: None,
            },
            items: Vec::new(),
            subtotal: String::new(),
            discount: None,
            total: String::new(),
            total_in_words: String::new(),
            paid: None,
            balance: None,
            payment_status: None,
            notes: None,
        }
    }

    /// A made-up issued invoice, partly paid and discounted, so a layout preview shows every optional part.
    pub fn preview(locale: Locale) -> Self {
        let labels = Labels::of(locale);
        let arabic = locale == Locale::Ar;
        let line = |description: &str, quantity_milli: i64, unit: &str, price: i64| Item {
            description: description.to_owned(),
            quantity: quantity(quantity_milli),
            unit: unit.to_owned(),
            unit_price: money(price),
            amount: money(quantity_milli * price / MILLI),
        };
        let total = 148_500;

        Self {
            title: labels.invoice_title,
            number: "INV-000123".to_owned(),
            proforma_number: Some("PRO-000123".to_owned()),
            status: InvoiceStatus::Final,
            mark: None,
            issue_date: date(Date::constant(2026, 12, 9)),
            due_date: Some(date(Date::constant(2026, 12, 23))),
            customer: Customer {
                name: if arabic {
                    "أحمد المبروك"
                } else {
                    "Ahmed Al-Mabrouk"
                }
                .to_owned(),
                company: Some(
                    if arabic {
                        "شركة النور"
                    } else {
                        "Al-Noor Company"
                    }
                    .to_owned(),
                ),
                phone: phone::display("+218910000000"),
                address: Some(if arabic { "طرابلس" } else { "Tripoli" }.to_owned()),
            },
            items: vec![
                line(
                    if arabic {
                        "طباعة ملصقات A3"
                    } else {
                        "A3 poster printing"
                    },
                    10_000,
                    "",
                    6_500,
                ),
                line(
                    if arabic {
                        "تجليد حراري"
                    } else {
                        "Thermal binding"
                    },
                    25_000,
                    "",
                    3_000,
                ),
                line(if arabic { "تصميم شعار" } else { "Logo design" }, 1_000, "", 15_000),
            ],
            subtotal: money(155_000),
            discount: Some(money(6_500)),
            total: money(total),
            total_in_words: words::amount(total, locale),
            paid: Some(money(100_000)),
            balance: Some(money(48_500)),
            payment_status: Some("partial"),
            notes: Some(
                if arabic {
                    "شكرًا لتعاملكم معنا."
                } else {
                    "Thank you for your business."
                }
                .to_owned(),
            ),
        }
    }

    /// The invoice must have its items loaded, in order.
    pub fn new(invoice: &Invoice, locale: Locale) -> Self {
        let labels = Labels::of(locale);
        let billed = matches!(invoice.status, InvoiceStatus::Final | InvoiceStatus::Paid);
        let customer = &invoice.customer_snapshot;

        Self {
            title: if invoice.invoice_number.is_some() {
                labels.invoice_title
            } else {
                labels.proforma_title
            },
            number: invoice.number().to_owned(),
            proforma_number: invoice
                .invoice_number
                .is_some()
                .then(|| invoice.proforma_number.clone()),
            status: invoice.status,
            mark: match invoice.status {
                InvoiceStatus::Paid => Some(labels.paid_mark),
                InvoiceStatus::Cancelled => Some(labels.cancelled_mark),
                InvoiceStatus::Proforma | InvoiceStatus::Final => None,
            },
            issue_date: date(invoice.issue_date),
            due_date: invoice.due_date.map(date),
            customer: Customer {
                name: customer.name.clone(),
                company: customer.company_name.clone(),
                phone: if customer.phone == phone::PLACEHOLDER {
                    String::new()
                } else {
                    phone::display(&customer.phone)
                },
                address: customer.address.clone(),
            },
            items: invoice
                .items
                .iter()
                .map(|item| Item {
                    description: item.description.clone(),
                    quantity: quantity(item.quantity),
                    unit: item.unit(locale).to_owned(),
                    unit_price: money(item.unit_price),
                    amount: money(item.line_total),
                })
                .collect(),
            subtotal: money(invoice.subtotal()),
            discount: (invoice.discount_amount > 0).then(|| money(invoice.discount_amount)),
            total: money(invoice.total_amount),
            total_in_words: words::amount(invoice.total_amount, locale),
            paid: billed.then(|| money(invoice.amount_paid)),
            balance: billed.then(|| money(invoice.balance())),
            payment_status: payment_status(invoice),
            notes: invoice.notes.clone(),
        }
    }
}

fn payment_status(invoice: &Invoice) -> Option<&'static str> {
    match invoice.status {
        InvoiceStatus::Paid => Some("paid"),
        InvoiceStatus::Final if invoice.amount_paid > 0 => Some("partial"),
        InvoiceStatus::Final => Some("due"),
        InvoiceStatus::Proforma | InvoiceStatus::Cancelled => None,
    }
}

/// Every word the templates print, in the tenant's language.
#[derive(Serialize)]
pub struct Labels {
    proforma_title: &'static str,
    invoice_title: &'static str,
    number: &'static str,
    proforma_number: &'static str,
    bill_to: &'static str,
    issue_date: &'static str,
    due_date: &'static str,
    item: &'static str,
    description: &'static str,
    quantity: &'static str,
    unit: &'static str,
    unit_price: &'static str,
    amount: &'static str,
    subtotal: &'static str,
    discount: &'static str,
    total: &'static str,
    paid: &'static str,
    balance: &'static str,
    notes: &'static str,
    bank_details: &'static str,
    phone: &'static str,
    page: &'static str,
    of: &'static str,
    currency: &'static str,
    paid_mark: &'static str,
    cancelled_mark: &'static str,
    signature: &'static str,
    stamp: &'static str,
    thanks: &'static str,
}

impl Labels {
    pub fn of(locale: Locale) -> &'static Self {
        match locale {
            Locale::Ar => &ARABIC,
            Locale::En => &ENGLISH,
        }
    }
}

static ARABIC: Labels = Labels {
    proforma_title: "فاتورة مبدئية",
    invoice_title: "فاتورة نهائية",
    number: "الرقم",
    proforma_number: "رقم الفاتورة المبدئية",
    bill_to: "فاتورة إلى",
    issue_date: "تاريخ الإصدار",
    due_date: "تاريخ الاستحقاق",
    item: "#",
    description: "الوصف",
    quantity: "الكمية",
    unit: "الوحدة",
    unit_price: "سعر الوحدة",
    amount: "المبلغ",
    subtotal: "المجموع الفرعي",
    discount: "الخصم",
    total: "الإجمالي",
    paid: "المدفوع",
    balance: "الرصيد المستحق",
    notes: "ملاحظات",
    bank_details: "البيانات المصرفية",
    phone: "الهاتف",
    page: "صفحة",
    of: "من",
    currency: "د.ل",
    paid_mark: "مدفوعة",
    cancelled_mark: "ملغاة",
    signature: "التوقيع",
    stamp: "الختم",
    thanks: "شكرًا لتعاملكم معنا",
};

static ENGLISH: Labels = Labels {
    proforma_title: "Proforma invoice",
    invoice_title: "Final invoice",
    number: "Number",
    proforma_number: "Proforma no.",
    bill_to: "Bill to",
    issue_date: "Issue date",
    due_date: "Due date",
    item: "#",
    description: "Description",
    quantity: "Qty",
    unit: "Unit",
    unit_price: "Unit price",
    amount: "Amount",
    subtotal: "Subtotal",
    discount: "Discount",
    total: "Total",
    paid: "Paid",
    balance: "Balance due",
    notes: "Notes",
    bank_details: "Bank details",
    phone: "Phone",
    page: "Page",
    of: "of",
    currency: "LYD",
    paid_mark: "PAID",
    cancelled_mark: "CANCELLED",
    signature: "Signature",
    stamp: "Stamp",
    thanks: "Thank you for your business",
};

/// `1234500` dirhams → `1,234.500`, as the app shows amounts.
pub fn money(dirhams: i64) -> String {
    let sign = if dirhams < 0 { "-" } else { "" };
    let dirhams = dirhams.unsigned_abs();
    let dinars = (dirhams / MILLI as u64).to_string();

    let mut grouped = String::new();
    for (index, digit) in dinars.chars().enumerate() {
        if index > 0 && (dinars.len() - index).is_multiple_of(3) {
            grouped.push(',');
        }
        grouped.push(digit);
    }

    format!("{sign}{grouped}.{:03}", dirhams % MILLI as u64)
}

/// `1500` thousandths → `1.5`, `2000` → `2`.
pub fn quantity(thousandths: i64) -> String {
    let whole = thousandths / MILLI;
    let fraction = format!("{:03}", (thousandths % MILLI).abs());
    let fraction = fraction.trim_end_matches('0');

    if fraction.is_empty() {
        whole.to_string()
    } else {
        format!("{whole}.{fraction}")
    }
}

pub fn date(date: Date) -> String {
    format!("{:02}/{:02}/{}", date.day(), date.month(), date.year())
}

#[cfg(test)]
mod tests {
    use super::{money, quantity};

    #[test]
    fn it_formats_amounts_like_the_app() {
        assert_eq!(money(0), "0.000");
        assert_eq!(money(1_500), "1.500");
        assert_eq!(money(1_234_500), "1,234.500");
        assert_eq!(money(1_000_000_000_001), "1,000,000,000.001");
        assert_eq!(money(-12_345_678), "-12,345.678");
    }

    #[test]
    fn it_trims_quantities() {
        assert_eq!(quantity(1_500), "1.5");
        assert_eq!(quantity(2_000), "2");
        assert_eq!(quantity(1), "0.001");
        assert_eq!(quantity(10_250), "10.25");
    }
}
