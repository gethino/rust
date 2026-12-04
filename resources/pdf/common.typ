// Shared data and helpers for the invoice templates. Every value in data.json is preformatted text.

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
  set document(title: data.invoices.map(invoice => invoice.number).join(", "), author: company.name)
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
  block(lr(customer.phone))
  if customer.address != none { text(fill: muted, paragraphs(customer.address, alignment: alignment)) }
}

// The end marker of the invoice on the current page; pages belong to the first invoice ending on or after them.
#let invoice-end() = {
  let ends = query(<invoice-end>).filter(end => end.location().page() >= here().page())
  if ends.len() > 0 { ends.first() }
}

// Each invoice counts its own pages, so a merged PDF says "Page 1 of 2" for every invoice.
#let page-of() = context {
  let current = counter(page).get().first()
  let end = invoice-end()
  let total = if end != none { counter(page).at(end.location()).first() } else { current }
  [#labels.page #lr[#current] #labels.of #lr[#total]]
}

#let cancelled-watermark(size: 72pt) = context {
  let end = invoice-end()
  if end != none and end.value == "cancelled" {
    place(
      center + horizon,
      rotate(-30deg, text(size: size, weight: "bold", fill: danger.transparentize(85%), labels.cancelled_mark)),
    )
  }
}

// Lay out every invoice, each on fresh pages with its own page count.
#let each-invoice(render) = {
  for (index, invoice) in data.invoices.enumerate() {
    if index > 0 { pagebreak() }
    counter(page).update(1)
    render(invoice)
    [#metadata(invoice.status)<invoice-end>]
  }
}
