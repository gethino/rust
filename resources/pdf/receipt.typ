// Compact Receipt: an 80 mm roll for thermal printers and WhatsApp, one page per invoice.
#import "/common.typ": *

#show: setup

#set page(width: 80mm, height: auto, margin: (x: 4mm, y: 5mm), background: cancelled-watermark(size: 34pt))
#set text(size: 8pt)
#set block(spacing: 0.55em)

#let dashed = line(length: 100%, stroke: (paint: ink, thickness: 0.5pt, dash: "dashed"))
#let separator = block(spacing: 2.4mm, dashed)

#let pair(label, value, weight: "regular", size: 8pt) = grid(
  columns: (1fr, auto),
  column-gutter: 3mm,
  text(weight: weight, size: size, label), align(end, text(weight: weight, size: size, value)),
)

#each-invoice(invoice => {
  align(center, {
    if data.logo != none {
      image(data.logo, height: 12mm)
      block(text(size: 10pt, weight: "bold", company.name))
    } else {
      text(size: 12pt, weight: "bold", company.name)
    }
    contact-lines(size: 7.5pt, alignment: center)
  })

  separator

  align(center, {
    text(size: 11pt, weight: "bold", invoice.title)
    block(lr(text(size: 9pt, weight: "medium", invoice.number)))
    if invoice.mark != none {
      let color = if invoice.status == "cancelled" { danger } else { brand-dark }
      box(stroke: 0.8pt + color, inset: (x: 6pt, y: 2.5pt), radius: 2pt, text(size: 7.5pt, weight: "bold", fill: color, invoice.mark))
    }
  })

  v(1mm)
  {
    set text(fill: muted)
    pair(labels.issue_date, lr(invoice.issue_date))
    if invoice.due_date != none { pair(labels.due_date, lr(invoice.due_date)) }
    if invoice.proforma_number != none { pair(labels.proforma_number, lr(invoice.proforma_number)) }
  }

  separator

  text(size: 7pt, fill: muted, labels.bill_to)
  customer-lines(invoice.customer)

  separator

  for item in invoice.items {
    block(breakable: false, below: 2mm, {
      block(text(weight: "medium", item.description))
      pair(
        text(fill: muted)[#lr(item.quantity) #item.unit × #money(item.unit_price)],
        text(weight: "semibold", money(item.amount)),
      )
    })
  }

  separator

  pair(labels.subtotal, money(invoice.subtotal))
  if invoice.discount != none { pair(labels.discount, discount(invoice.discount)) }
  pair(labels.total, money-with-currency(invoice.total), weight: "bold", size: 10pt)
  if invoice.paid != none {
    pair(labels.paid, money(invoice.paid))
    pair(labels.balance, money-with-currency(invoice.balance), weight: "semibold")
  }

  if invoice.notes != none {
    separator
    text(size: 7pt, fill: muted, labels.notes)
    paragraphs(invoice.notes)
  }

  if company.bank_details != none {
    separator
    align(center, {
      text(size: 7pt, fill: muted, labels.bank_details)
      paragraphs(company.bank_details, alignment: center)
    })
  }

  separator
  align(center, text(size: 7.5pt, weight: "medium", labels.thanks))
})
