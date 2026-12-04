// Classic Business: A4 with a header band, a bordered zebra table, a totals box and a signature area.
#import "/common.typ": *

#show: setup

#let border = rgb("#cfd6dd")
#let zebra = rgb("#f4faf7")

#set page(
  paper: "a4",
  margin: (x: 15mm, top: 14mm, bottom: 26mm),
  background: cancelled-watermark(),
  footer: {
    set text(size: 7.5pt, fill: muted)
    block(width: 100%, stroke: (top: 0.6pt + brand-dark), inset: (top: 5pt), grid(
      columns: (1fr, auto),
      column-gutter: 8mm,
      if company.bank_details != none {
        text(weight: "semibold", fill: ink, labels.bank_details)
        paragraphs(company.bank_details)
      },
      align(end, page-of()),
    ))
  },
)

#let panel(title, body) = block(
  width: 100%,
  stroke: 0.6pt + border,
  radius: 3pt,
  clip: true,
  {
    block(
      width: 100%,
      fill: brand-soft,
      inset: (x: 8pt, y: 5pt),
      below: 0pt,
      text(size: 8pt, weight: "semibold", fill: brand-dark, title),
    )
    block(width: 100%, inset: 8pt, above: 0pt, body)
  },
)

#let detail(label, value) = (text(fill: muted, label), align(end, value))

#let totals(invoice) = {
  let row(label, value, fill: none, color: ink, weight: "regular") = (
    table.cell(fill: fill, text(fill: color, weight: weight, label)),
    table.cell(fill: fill, align(end, text(fill: color, weight: weight, value))),
  )
  table(
    columns: (1fr, auto),
    stroke: 0.6pt + border,
    inset: (x: 8pt, y: 6pt),
    ..row(labels.subtotal, money(invoice.subtotal)),
    ..if invoice.discount != none { row(labels.discount, discount(invoice.discount)) },
    ..row(labels.total, money-with-currency(invoice.total, currency-fill: white), fill: brand-dark, color: white, weight: "bold"),
    ..if invoice.paid != none {
      (
        ..row(labels.paid, money(invoice.paid)),
        ..row(labels.balance, money-with-currency(invoice.balance), fill: brand-soft, weight: "bold"),
      )
    },
  )
}

#let sign-box(label) = block(width: 100%, height: 24mm, stroke: (bottom: 0.6pt + ink), {
  align(bottom + start, text(size: 8pt, fill: muted, label))
})

#each-invoice(invoice => {
  block(width: 100%, fill: brand-dark, radius: 4pt, inset: (x: 14pt, y: 12pt), grid(
    columns: (1fr, auto),
    column-gutter: 10mm,
    align: horizon,
    {
      if data.logo != none {
        box(fill: white, radius: 3pt, inset: 5pt, image(data.logo, height: 13mm))
        v(4pt)
        text(size: 11pt, weight: "bold", fill: white, company.name)
      } else {
        text(size: 17pt, weight: "bold", fill: white, company.name)
      }
      v(3pt)
      contact-lines(fill: white.transparentize(20%))
    },
    align(end, {
      text(size: 24pt, weight: "bold", fill: white, invoice.title)
      v(-4pt)
      text(size: 11pt, weight: "medium", fill: white, lr(invoice.number))
    }),
  ))

  if invoice.mark != none {
    v(1mm)
    let color = if invoice.status == "cancelled" { danger } else { brand-dark }
    align(end, box(fill: color, radius: 2pt, inset: (x: 9pt, y: 4pt), text(size: 8.5pt, weight: "bold", fill: white, invoice.mark)))
  } else {
    v(4mm)
  }

  grid(
    columns: (1fr, 1fr),
    column-gutter: 6mm,
    panel(labels.bill_to, customer-lines(invoice.customer)),
    panel(invoice.title, grid(
      columns: (1fr, auto),
      row-gutter: 6pt,
      ..detail(labels.number, lr(invoice.number)),
      ..detail(labels.issue_date, lr(invoice.issue_date)),
      ..if invoice.due_date != none { detail(labels.due_date, lr(invoice.due_date)) },
      ..if invoice.proforma_number != none { detail(labels.proforma_number, lr(invoice.proforma_number)) },
    )),
  )

  v(6mm)

  table(
    columns: (auto, 1fr, auto, auto, auto, auto),
    stroke: 0.6pt + border,
    inset: (x: 6pt, y: 6pt),
    fill: (_, y) => if y == 0 { brand-dark } else if calc.even(y) { zebra },
    align: (x, y) => if x == 1 { start + horizon } else if x == 3 or y == 0 { center + horizon } else { end + horizon },
    table.header(
      ..(labels.item, labels.description, labels.quantity, labels.unit, labels.unit_price, labels.amount).map(label => text(
        size: 8pt,
        weight: "semibold",
        fill: white,
        label,
      )),
    ),
    ..invoice
      .items
      .enumerate()
      .map(((index, item)) => (
        lr[#(index + 1)],
        item.description,
        lr(item.quantity),
        item.unit,
        money(item.unit_price),
        text(weight: "semibold", money(item.amount)),
      ))
      .flatten(),
  )

  v(5mm)

  block(breakable: false, grid(
    columns: (1fr, 78mm),
    column-gutter: 8mm,
    if invoice.notes != none {
      panel(labels.notes, paragraphs(invoice.notes))
    },
    totals(invoice),
  ))

  v(12mm)

  block(breakable: false, grid(
    columns: (1fr, 1fr),
    column-gutter: 20mm,
    sign-box(labels.signature),
    sign-box(labels.stamp),
  ))
})
