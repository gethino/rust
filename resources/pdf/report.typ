// Reports: A4 under the company letterhead; figures as cards, then tables. Every value is preformatted text.
#import "/common.typ": *

#show: setup

#let report = data.report
#let words = report.labels

#let footer(page-of) = {
  set text(size: 7.5pt, fill: muted)
  line(length: 100%, stroke: 0.4pt + hairline)
  v(-2pt)
  grid(
    columns: (1fr, auto),
    [#words.printed_on #lr(report.printed_on)],
    align(end, page-of),
  )
}

#set page(
  paper: "a4",
  margin: (x: 16mm, top: 16mm, bottom: 18mm),
  footer-descent: 5mm,
  footer: context footer([#labels.page #lr[#counter(page).get().first()] #labels.of #lr[#counter(page).final().first()]]),
)

#let cell(value, column) = if column.numeric or column.code { lr(value) } else { value }

#let card(label, value) = block(
  width: 100%,
  fill: brand-soft,
  radius: 6pt,
  inset: (x: 10pt, y: 8pt),
  {
    text(size: 8pt, fill: muted, label)
    v(-4pt)
    text(size: 13pt, weight: "bold", fill: ink, lr(value))
  },
)

#let report-table(t) = {
  if t.title != none {
    v(4mm)
    text(size: 10.5pt, weight: "semibold", t.title)
    v(1mm)
  }
  if t.rows.len() == 0 {
    text(fill: muted, words.nothing)
    return
  }
  let numeric = t.columns.map(column => column.numeric)
  let row-cells(row) = row.enumerate().map(((x, value)) => cell(value, t.columns.at(x)))
  let body = if t.totals != none { t.rows.slice(0, -1) } else { t.rows }
  table(
    columns: t.columns.map(column => if column.numeric or column.code { auto } else { 1fr }),
    stroke: (x, y) => if y == 0 { (bottom: 0.8pt + ink) } else { (bottom: 0.4pt + hairline) },
    fill: (x, y) => if y > 0 and calc.even(y) { rgb("#f9fafb") },
    inset: (x: 5pt, y: 5.5pt),
    align: (x, y) => if numeric.at(x) { end + horizon } else { start + horizon },
    table.header(
      ..t.columns.map(column => text(size: 8pt, weight: "semibold", fill: muted, column.label)),
    ),
    ..body.map(row-cells).flatten(),
    ..if t.totals != none {
      // The last row rides in the footer so the totals never start a page alone.
      (
        table.footer(
          repeat: false,
          ..row-cells(t.rows.last()),
          ..t.totals.enumerate().map(((x, value)) => table.cell(
            stroke: (top: 0.8pt + brand, bottom: none),
            text(weight: "bold", cell(value, t.columns.at(x))),
          )),
        ),
      )
    },
  )
}

#grid(
  columns: (1fr, auto),
  column-gutter: 10mm,
  {
    brand-mark(height: 14mm)
    if data.logo != none {
      v(3pt)
      text(weight: "semibold", size: 10.5pt, company.name)
    }
    v(2pt)
    contact-lines()
  },
  align(end, {
    text(size: 18pt, weight: "semibold", report.title)
    v(-4pt)
    text(size: 10.5pt, fill: muted, [#words.period: #report.period_label])
  }),
)

#v(4mm)
#line(length: 100%, stroke: 0.8pt + brand)
#v(1mm)
#text(size: 8pt, fill: muted, words.amounts_in)
#v(3mm)

#grid(
  columns: (1fr,) * calc.min(report.cards.len(), 4),
  column-gutter: 4mm,
  row-gutter: 4mm,
  ..report.cards.map(((label, value)) => card(label, value)),
)

#for t in report.tables {
  v(2mm)
  report-table(t)
}

#if report.note != none {
  v(4mm)
  text(size: 8.5pt, fill: muted, style: "italic", report.note)
}
