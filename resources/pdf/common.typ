// Shared data and helpers for the invoice and report templates. Every value in data.json is preformatted text.

#let data = json("/data.json")
#let labels = data.labels
#let company = data.company
#let is-rtl = data.lang == "ar"

#let brand = rgb("#22B573")
#let brand-dark = rgb("#14794b")
#let brand-soft = rgb("#e9f8f1")
#let ink = rgb("#1f2933")
#let muted = rgb("#6b7280")
#let hairline = rgb("#e5e7eb")
#let danger = rgb("#dc2626")

// Numbers, codes, dates and phones keep their left-to-right order inside Arabic text.
#let lr(body) = box(text(dir: ltr, body))

// Free text keeps each line in its own script's direction, aligned with the document.
#let paragraphs(value, alignment: auto) = {
  set align(if alignment != auto { alignment } else if is-rtl { right } else { left })
  for line in value.split("\n") {
    let first = line.match(regex("[\p{Arabic}\p{Latin}]"))
    let arabic = first != none and first.text.match(regex("\p{Arabic}")) != none
    block(spacing: 0.5em, text(dir: if first == none { auto } else if arabic { rtl } else { ltr }, line))
  }
}

#let money(value) = lr[#value]
#let money-with-currency(value, currency-fill: muted) = [#lr[#value] #text(size: 0.85em, fill: currency-fill, labels.currency)]
#let discount(value) = lr[−#value]

#let setup(body) = {
  let title = if "report" in data { data.report.title } else { data.invoices.map(invoice => invoice.number).join(", ") }
  set document(title: title, author: company.name)
  set text(
    font: "IBM Plex Sans Arabic",
    lang: data.lang,
    dir: if is-rtl { rtl } else { ltr },
    size: 9.5pt,
    fill: ink,
  )
  set par(leading: 0.6em, spacing: 0.9em)
  // Arabic text often embeds sizes, account numbers and codes ("60×120", "001-234-567"); the bidi algorithm reverses
  // their parts, so each run containing a digit is set left-to-right.
  show regex("[\p{Latin}+]*\d[\p{Latin}\d×\-/.:,+]*[\p{Latin}\d]"): it => if is-rtl { lr(it) } else { it }
  body
}

// The logo, or the company's name where there is none.
#let brand-mark(height: 16mm, size: 16pt, fill: ink) = {
  if data.logo != none {
    image(data.logo, height: height)
  } else {
    text(size: size, weight: "bold", fill: fill, company.name)
  }
}

#let contact-lines(fill: muted, size: 8.5pt, alignment: auto) = {
  set text(size: size, fill: fill)
  if company.phone != none { block(spacing: 0.5em, lr(company.phone)) }
  if company.address != none { paragraphs(company.address, alignment: alignment) }
}

#let customer-lines(customer, alignment: auto) = {
  set block(spacing: 0.5em)
  block(text(weight: "semibold", customer.name))
  if customer.company != none { block(customer.company) }
  if customer.phone != "" { block(lr(customer.phone)) }
  if customer.address != none { text(fill: muted, paragraphs(customer.address, alignment: alignment)) }
}

#let current-invoice = state("current-invoice", 0)

// Lay out every invoice on fresh pages. Each counts its own pages ("Page 1 of 2" in a merged PDF too) and, when
// cancelled, carries a watermark. `footer` receives that page number; the bottom margin grows to fit the footer, since
// bank details can run many lines, leaving `margin.bottom` below it and `footer-gap` above it. The footer finds its
// invoice's end by a unique label: scanning every invoice's marker on every page is quadratic in big merged exports.
#let each-invoice(render, margin: (:), footer: none, footer-gap: 6mm, watermark-size: 72pt) = context {
  let page-of = context {
    let end = label("invoice-end-" + str(current-invoice.get()))
    [#labels.page #lr[#counter(page).get().first()] #labels.of #lr[#counter(page).at(end).first()]]
  }
  let margin = if footer == none { margin } else {
    let height = measure(width: page.width - 2 * margin.x, footer([#labels.page 1 #labels.of 1])).height
    (..margin, bottom: margin.bottom + footer-gap + height)
  }
  set page(margin: margin, footer-descent: footer-gap, footer: if footer != none { footer(page-of) })

  for (index, invoice) in data.invoices.enumerate() {
    let watermark = if invoice.status == "cancelled" {
      let mark = text(size: watermark-size, weight: "bold", fill: danger.transparentize(85%), labels.cancelled_mark)
      place(center + horizon, rotate(-30deg, mark))
    }
    if index > 0 { pagebreak(weak: true) }
    set page(background: watermark)
    current-invoice.update(index)
    counter(page).update(1)
    render(invoice)
    [#metadata(none)#label("invoice-end-" + str(index))]
  }
}
