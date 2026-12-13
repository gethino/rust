use serde::Serialize;

use crate::models::{Locale, PaymentMethod};
use crate::pdf::date;
use crate::support::dates;
use crate::support::period::Period;

/// A report as `report.typ` prints it: every value already formatted in the tenant's language.
#[derive(Serialize)]
pub struct ReportDocument {
    pub title: &'static str,
    /// The word before `period_label`; "Period" unless the report is about something else.
    pub period_caption: &'static str,
    pub period_label: String,
    /// `[label, value]` pairs shown as figures above the tables.
    pub cards: Vec<[String; 2]>,
    pub tables: Vec<Table>,
    /// A line under the tables, such as why a list stops early.
    pub note: Option<&'static str>,
    pub printed_on: String,
    pub labels: &'static ReportLabels,
}

impl ReportDocument {
    /// A report with no figures yet, titled and dated for `period`.
    pub fn new(labels: &'static ReportLabels, title: &'static str, period: &Period) -> Self {
        Self::about(labels, title, labels.period, period.label.clone())
    }

    /// A report with no figures yet, about something other than a period, such as one cashier's register.
    pub fn about(labels: &'static ReportLabels, title: &'static str, caption: &'static str, label: String) -> Self {
        Self {
            title,
            period_caption: caption,
            period_label: label,
            cards: Vec::new(),
            tables: Vec::new(),
            note: None,
            printed_on: date(dates::today()),
            labels,
        }
    }
}

#[derive(Serialize)]
pub struct Table {
    pub title: Option<&'static str>,
    pub columns: Vec<Column>,
    pub rows: Vec<Vec<String>>,
    pub totals: Option<Vec<String>>,
}

#[derive(Serialize)]
pub struct Column {
    pub label: &'static str,
    /// Amounts and counts: set left-to-right and aligned to the column's end.
    pub numeric: bool,
    /// Codes such as invoice numbers: set left-to-right, aligned with the text.
    pub code: bool,
}

impl Column {
    pub fn text(label: &'static str) -> Self {
        Self {
            label,
            numeric: false,
            code: false,
        }
    }

    pub fn number(label: &'static str) -> Self {
        Self {
            label,
            numeric: true,
            code: false,
        }
    }

    pub fn code(label: &'static str) -> Self {
        Self {
            label,
            numeric: false,
            code: true,
        }
    }
}

/// Every word the report PDFs print, in the tenant's language.
#[derive(Serialize)]
pub struct ReportLabels {
    pub summary: &'static str,
    pub customers: &'static str,
    pub ledger: &'static str,
    pub profit_loss: &'static str,
    pub period: &'static str,
    pub amounts_in: &'static str,
    pub printed_on: &'static str,
    pub invoiced: &'static str,
    pub collected: &'static str,
    pub invoice_count: &'static str,
    pub expenses: &'static str,
    pub month: &'static str,
    pub by_month: &'static str,
    pub customer: &'static str,
    pub invoices: &'static str,
    pub balance: &'static str,
    pub total: &'static str,
    pub date: &'static str,
    pub reference: &'static str,
    pub details: &'static str,
    pub money_in: &'static str,
    pub money_out: &'static str,
    pub balance_after: &'static str,
    pub net: &'static str,
    pub truncated: &'static str,
    pub uncategorized: &'static str,
    pub income: &'static str,
    pub profit: &'static str,
    pub cash_basis: &'static str,
    pub accrual_basis: &'static str,
    pub cash_profit: &'static str,
    pub accrual_profit: &'static str,
    pub by_category: &'static str,
    pub category: &'static str,
    pub nothing: &'static str,
    pub register: &'static str,
    pub register_caption: &'static str,
    pub cashier: &'static str,
    pub opened: &'static str,
    pub closed: &'static str,
    pub closed_by: &'static str,
    pub still_open: &'static str,
    pub opening_cash: &'static str,
    pub expected_cash: &'static str,
    pub counted_cash: &'static str,
    pub difference: &'static str,
    pub by_method: &'static str,
    pub payments: &'static str,
    pub method: &'static str,
    pub amount: &'static str,
    pub invoice: &'static str,
    pub time: &'static str,
    pub sales: &'static str,
    pub cash_count: &'static str,
    pub denomination: &'static str,
    pub count: &'static str,
    pub note: &'static str,
    pub reversed: &'static str,
    pub unpaid: &'static str,
    pub as_of: &'static str,
    pub not_due: &'static str,
    pub overdue_1_30: &'static str,
    pub overdue_31_60: &'static str,
    pub overdue_60_plus: &'static str,
    pub due: &'static str,
    pub days_overdue: &'static str,
    #[serde(skip)]
    methods: [&'static str; 4],
}

impl ReportLabels {
    pub fn of(locale: Locale) -> &'static Self {
        match locale {
            Locale::Ar => &ARABIC,
            Locale::En => &ENGLISH,
        }
    }

    pub fn method(&self, method: PaymentMethod) -> &'static str {
        match method {
            PaymentMethod::Cash => self.methods[0],
            PaymentMethod::BankTransfer => self.methods[1],
            PaymentMethod::Cheque => self.methods[2],
            PaymentMethod::Card => self.methods[3],
        }
    }
}

static ARABIC: ReportLabels = ReportLabels {
    summary: "ملخص المبيعات",
    customers: "المبيعات حسب العميل",
    ledger: "دفتر النقدية",
    profit_loss: "الأرباح والخسائر",
    period: "الفترة",
    amounts_in: "المبالغ بالدينار الليبي",
    printed_on: "طُبع في",
    invoiced: "المفوتر",
    collected: "المحصّل",
    invoice_count: "الفواتير الصادرة",
    expenses: "المصروفات",
    month: "الشهر",
    by_month: "حسب الشهر",
    customer: "العميل",
    invoices: "الفواتير",
    balance: "الرصيد المستحق",
    total: "الإجمالي",
    date: "التاريخ",
    reference: "الرقم",
    details: "البيان",
    money_in: "الوارد",
    money_out: "الصادر",
    balance_after: "الرصيد",
    net: "الصافي",
    truncated: "تعرض القائمة أول 2000 حركة فقط، والإجماليات تشمل الفترة كاملة.",
    uncategorized: "بدون فئة",
    income: "الإيرادات",
    profit: "الربح",
    cash_basis: "الأساس النقدي",
    accrual_basis: "أساس الاستحقاق",
    cash_profit: "الربح النقدي",
    accrual_profit: "ربح الاستحقاق",
    by_category: "المصروفات حسب الفئة",
    category: "الفئة",
    nothing: "لا توجد بيانات في هذه الفترة.",
    register: "تقرير إغلاق الصندوق",
    register_caption: "الصندوق",
    cashier: "الكاشير",
    opened: "الفتح",
    closed: "الإغلاق",
    closed_by: "أغلقه",
    still_open: "ما زال مفتوحًا",
    opening_cash: "النقد عند الفتح",
    expected_cash: "النقد المتوقع",
    counted_cash: "النقد المُعَدّ",
    difference: "الفرق",
    by_method: "المقبوضات حسب طريقة الدفع",
    payments: "الدفعات",
    method: "الطريقة",
    amount: "المبلغ",
    invoice: "الفاتورة",
    time: "الوقت",
    sales: "المبيعات",
    cash_count: "جرد النقد",
    denomination: "الفئة",
    count: "العدد",
    note: "ملاحظة",
    reversed: "معكوسة",
    unpaid: "الفواتير غير المدفوعة",
    as_of: "حتى تاريخ",
    not_due: "لم يحن موعدها",
    overdue_1_30: "متأخرة 1–30 يومًا",
    overdue_31_60: "متأخرة 31–60 يومًا",
    overdue_60_plus: "متأخرة أكثر من 60 يومًا",
    due: "الاستحقاق",
    days_overdue: "أيام التأخير",
    methods: ["نقدًا", "تحويل مصرفي", "صك", "بطاقة"],
};

static ENGLISH: ReportLabels = ReportLabels {
    summary: "Sales summary",
    customers: "Sales by customer",
    ledger: "Cash ledger",
    profit_loss: "Profit and loss",
    period: "Period",
    amounts_in: "Amounts in Libyan dinars (LYD)",
    printed_on: "Printed on",
    invoiced: "Invoiced",
    collected: "Collected",
    invoice_count: "Invoices issued",
    expenses: "Expenses",
    month: "Month",
    by_month: "By month",
    customer: "Customer",
    invoices: "Invoices",
    balance: "Balance due",
    total: "Total",
    date: "Date",
    reference: "No.",
    details: "Details",
    money_in: "In",
    money_out: "Out",
    balance_after: "Balance",
    net: "Net",
    truncated: "Only the first 2,000 entries are listed; the totals cover the whole period.",
    uncategorized: "Uncategorized",
    income: "Income",
    profit: "Profit",
    cash_basis: "Cash basis",
    accrual_basis: "Accrual basis",
    cash_profit: "Cash profit",
    accrual_profit: "Accrual profit",
    by_category: "Expenses by category",
    category: "Category",
    nothing: "Nothing in this period.",
    register: "End-of-day report",
    register_caption: "Register",
    cashier: "Cashier",
    opened: "Opened",
    closed: "Closed",
    closed_by: "Closed by",
    still_open: "Still open",
    opening_cash: "Opening cash",
    expected_cash: "Expected cash",
    counted_cash: "Counted cash",
    difference: "Difference",
    by_method: "Taken by payment method",
    payments: "Payments",
    method: "Method",
    amount: "Amount",
    invoice: "Invoice",
    time: "Time",
    sales: "Sales",
    cash_count: "Cash count",
    denomination: "Note or coin",
    count: "Count",
    note: "Note",
    reversed: "Reversed",
    unpaid: "Unpaid invoices",
    as_of: "As of",
    not_due: "Not yet due",
    overdue_1_30: "1–30 days overdue",
    overdue_31_60: "31–60 days overdue",
    overdue_60_plus: "Over 60 days overdue",
    due: "Due",
    days_overdue: "Days overdue",
    methods: ["Cash", "Bank transfer", "Cheque", "Card"],
};

/// Parts of one cell joined by `·`, each a bidi isolate, so that a Latin name ending in a period, next to
/// Arabic, keeps its period and its place.
pub fn joined(parts: &[&str]) -> String {
    parts
        .iter()
        .map(|part| format!("\u{2068}{part}\u{2069}"))
        .collect::<Vec<_>>()
        .join(" · ")
}
