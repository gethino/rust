// Minimal: A4, airy, black and gray with a thin brand-green accent.
#import "/common.typ": *

#show: setup

#set page(
  paper: "a4",
  margin: (x: 18mm, top: 18mm, bottom: 24mm),
  background: cancelled-watermark(),
  footer: {
    set text(size: 7.5pt, fill: muted)
    line(length: 100%, stroke: 0.4pt + hairline)
    v(-2pt)
    grid(
      columns: (1fr, auto),
      column-gutter: 8mm,
      if company.bank_details != none {
        text(weight: "medium", labels.bank_details)
        paragraphs(company.bank_details)
      },
      align(end, page-of()),
    )
  },
)

#let meta(label, value) = (text(fill: muted, label), align(end, value))

#let totals(invoice) = {
  set align(start)
  let rows = ((labels.subtotal, money(invoice.subtotal)),)
  if invoice.discount != none { rows.push((labels.discount, discount(invoice.discount))) }
  grid(
    columns: (1fr, auto),
    row-gutter: 7pt,
    ..rows.map(((label, value)) => (text(fill: muted, label), align(end, value))).flatten(),
    grid.cell(colspan: 2, line(length: 100%, stroke: 0.6pt + brand)),
    text(weight: "bold", size: 11pt, labels.total),
    align(end, text(weight: "bold", size: 11pt, money-with-currency(invoice.total))),
    ..if invoice.paid != none {
      (
        text(fill: muted, labels.paid), align(end, money(invoice.paid)),
        text(weight: "semibold", labels.balance), align(end, text(weight: "semibold", money-with-currency(invoice.balance))),
      )
    },
  )
}

#each-invoice(invoice => {
  grid(
    columns: (1fr, auto),
    column-gutter: 10mm,
    {
      brand-mark()
      if data.logo != none {
        v(4pt)
        text(weight: "semibold", size: 11pt, company.name)
      }
      v(2pt)
      contact-lines()
    },
    align(end, {
      text(size: 22pt, weight: "light", invoice.title)
      v(-6pt)
      text(size: 11pt, weight: "medium", fill: muted, lr(invoice.number))
      if invoice.mark != none {
        v(2pt)
        let color = if invoice.status == "cancelled" { danger } else { brand-dark }
        box(stroke: 0.8pt + color, inset: (x: 7pt, y: 3pt), radius: 3pt, text(size: 8pt, weight: "bold", fill: color, invoice.mark))
      }
    }),
  )

  v(6mm)
  line(length: 100%, stroke: 0.8pt + brand)
  v(6mm)

  grid(
    columns: (1fr, 62mm),
    column-gutter: 12mm,
    {
      text(size: 8pt, weight: "medium", fill: muted, upper(labels.bill_to))
      v(2pt)
      customer-lines(invoice.customer)
    },
    grid(
      columns: (1fr, auto),
      row-gutter: 6pt,
      ..meta(labels.issue_date, lr(invoice.issue_date)),
      ..if invoice.due_date != none { meta(labels.due_date, lr(invoice.due_date)) },
      ..if invoice.proforma_number != none { meta(labels.proforma_number, lr(invoice.proforma_number)) },
    ),
  )

  v(9mm)

  table(
    columns: (auto, 1fr, auto, auto, auto),
    stroke: (x, y) => if y == 0 { (bottom: 0.8pt + ink) } else { (bottom: 0.4pt + hairline) },
    inset: (x: 5pt, y: 7pt),
    align: (x, y) => if x >= 2 { end + horizon } else { start + horizon },
    table.header(
      ..(labels.item, labels.description, labels.quantity, labels.unit_price, labels.amount).map(label => text(
        size: 8pt,
        weight: "semibold",
        fill: muted,
        label,
      )),
    ),
    ..invoice
      .items
      .enumerate()
      .map(((index, item)) => (
        text(fill: muted, lr[#(index + 1)]),
        item.description,
        [#lr(item.quantity) #text(fill: muted, size: 8pt, item.unit)],
        money(item.unit_price),
        text(weight: "medium", money(item.amount)),
      ))
      .flatten(),
  )

  v(5mm)
  align(end, block(width: 72mm, breakable: false, totals(invoice)))

  if invoice.notes != none {
    v(8mm)
    block(breakable: false, {
      text(size: 8pt, weight: "medium", fill: muted, upper(labels.notes))
      v(2pt)
      paragraphs(invoice.notes)
    })
  }
})
