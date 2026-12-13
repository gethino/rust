use laravel::prelude::*;
use laravel::time::Timestamp;

use crate::actions::registers as actions;
use crate::http::handlers::registers::user_names;
use crate::models::{Register, RegisterPolicy, TenantUser};
use crate::pdf::{self, Column, Letterhead, ReportDocument, ReportLabels, Table, date, money};
use crate::support::dates::TIME_ZONE;

/// The end-of-day report: the register's figures and sales on paper, for the accountant's file.
pub async fn show(register: Register) -> laravel::Result<Response> {
    let member = TenantUser::current().await?;
    member.authorize(RegisterPolicy::view, &register).await?;

    let names = user_names(
        &[Some(register.cashier_user_id), register.closed_by_user_id]
            .into_iter()
            .flatten()
            .collect::<Vec<_>>(),
    )
    .await?;
    let sales = actions::sales(&register).await?;
    let summary = actions::figures(&register).await?;

    let labels = ReportLabels::of(member.tenant.locale);
    let cashier = names.get(&register.cashier_user_id).cloned().unwrap_or_default();
    let mut document = ReportDocument::about(
        labels,
        labels.register,
        labels.register_caption,
        pdf::joined(&[&format!("#{}", register.id), &cashier]),
    );

    let counted = register.counted_cash.map_or_else(|| "—".to_owned(), money);
    let difference = register.difference().map_or_else(|| "—".to_owned(), money);
    document.cards = vec![
        [labels.opening_cash.to_owned(), money(register.opening_float)],
        [labels.expected_cash.to_owned(), money(summary.expected_cash)],
        [labels.counted_cash.to_owned(), counted],
        [labels.difference.to_owned(), difference],
    ];

    document.tables.push(Table {
        title: None,
        columns: vec![
            Column::text(labels.cashier),
            Column::text(labels.opened),
            Column::text(labels.closed),
            Column::text(labels.closed_by),
        ],
        rows: vec![vec![
            cashier,
            moment(register.opened_at),
            register.closed_at.map_or_else(|| labels.still_open.to_owned(), moment),
            register
                .closed_by_user_id
                .and_then(|id| names.get(&id).cloned())
                .unwrap_or_else(|| "—".to_owned()),
        ]],
        totals: None,
    });

    let methods = &summary.totals.methods;
    if !methods.is_empty() {
        document.tables.push(Table {
            title: Some(labels.by_method),
            columns: vec![
                Column::text(labels.method),
                Column::number(labels.payments),
                Column::number(labels.amount),
            ],
            rows: methods
                .iter()
                .map(|row| {
                    vec![
                        labels.method(row.method).to_owned(),
                        row.count.to_string(),
                        money(row.amount),
                    ]
                })
                .collect(),
            totals: Some(vec![
                labels.total.to_owned(),
                methods.iter().map(|row| row.count).sum::<u64>().to_string(),
                money(methods.iter().map(|row| row.amount).sum()),
            ]),
        });
    }

    if summary.totals.reversed_count > 0 {
        document.tables.push(Table {
            title: None,
            columns: vec![
                Column::text(labels.reversed),
                Column::number(labels.payments),
                Column::number(labels.amount),
            ],
            rows: vec![vec![
                labels.method(crate::models::PaymentMethod::Cash).to_owned(),
                summary.totals.reversed_count.to_string(),
                money(summary.totals.reversed_cash),
            ]],
            totals: None,
        });
    }

    if let Some(breakdown) = &register.count_breakdown {
        let rows = breakdown.0.iter().filter(|(_, count)| *count > 0);
        document.tables.push(Table {
            title: Some(labels.cash_count),
            columns: vec![
                Column::number(labels.denomination),
                Column::number(labels.count),
                Column::number(labels.amount),
            ],
            rows: rows
                .map(|(value, count)| vec![money(*value), count.to_string(), money(value * *count as i64)])
                .collect(),
            totals: None,
        });
    }

    if !sales.is_empty() {
        document.tables.push(Table {
            title: Some(labels.sales),
            columns: vec![
                Column::code(labels.invoice),
                Column::text(labels.method),
                Column::code(labels.time),
                Column::number(labels.amount),
            ],
            rows: sales
                .iter()
                .map(|sale| {
                    let method = labels.method(sale.method);
                    vec![
                        sale.invoice_number.clone(),
                        if sale.reversed {
                            pdf::joined(&[method, labels.reversed])
                        } else {
                            method.to_owned()
                        },
                        moment(sale.paid_at),
                        money(sale.amount),
                    ]
                })
                .collect(),
            totals: None,
        });
    }

    if let Some(note) = &register.note {
        document.tables.push(Table {
            title: None,
            columns: vec![Column::text(labels.note)],
            rows: vec![vec![note.clone()]],
            totals: None,
        });
    }

    let pdf = pdf::render_report(&Letterhead::of(&member.tenant).await?, &document).await?;

    Ok(pdf.with_headers([
        ("content-type", "application/pdf".to_owned()),
        (
            "content-disposition",
            format!("inline; filename=\"register-{}.pdf\"", register.id),
        ),
    ]))
}

fn moment(at: Timestamp) -> String {
    let local = at
        .in_tz(TIME_ZONE)
        .expect("Africa/Tripoli is in the bundled time zone database");

    format!("{} {:02}:{:02}", date(local.date()), local.hour(), local.minute())
}
