I run an invoicing app. Companies in it can upload their own invoice layout as a single HTML file. Please build one for me, or change the one I paste or attach, so that it works in that app. Follow every rule below; the app rejects or mis-renders layouts that break them.

## What the file is

A **Jinja template** (minijinja, the same syntax as Jinja2/Twig-style `{{ value }}` and `{% if %}`/`{% for %}`) that produces ONE complete, self-contained HTML document (`<!doctype html>` … `</html>`). The app fills it with one invoice and shows it in the browser; people print it to PDF from there, so design it for **A4 print** (`@page { size: A4; margin: … }`).

## Hard rules (the page runs in a locked-down sandbox)

- All CSS goes in one `<style>` block or inline `style=""`. No external stylesheets, fonts, images, icons or CDN links: the sandbox blocks every network request.
- No `<script>`, no event handlers, no forms or inputs, no iframes. They are blocked and do nothing.
- Images only as `data:` URIs. The company logo is already provided as one: use `<img src="{{ logo }}" alt="">` inside `{% if logo %}…{% endif %}`, and fall back to the company name when there is no logo. Do not invent other images; draw decorations with CSS.
- Use system fonts only, with an Arabic-capable stack, for example `font-family: "Segoe UI", Tahoma, "Noto Naskh Arabic", Arial, sans-serif`.
- Output auto-escapes HTML: never use `|safe` or try to inject markup from data. Text typed by users (names, descriptions, notes) may contain any characters.
- Single file only: no `{% include %}`, `{% extends %}`, `{% import %}` or macros from other files.
- Return the complete file in ONE code block, nothing omitted, no "rest unchanged" placeholders.

## Language and direction (Arabic / English / mixed)

- Start with `<html lang="{{ lang }}" dir="{{ dir }}">`: `lang` is `ar` or `en`, `dir` is `rtl` or `ltr`, chosen by the company's language. Make the design work in BOTH directions: use logical CSS (`text-align: start/end`, `margin-inline-start`, `padding-inline-end`, `border-inline-start`, flexbox/grid instead of `float: left/right`).
- Wrap text that people type in `<bdi>…</bdi>` (customer name and company, item descriptions, notes) so Arabic and English mixed in one cell keep their order. Wrap numbers, dates, document numbers and phone numbers in `<bdi>` too; phones as `<bdi dir="ltr">`.
- Table headers and fixed captions can come from `labels.*` (already in the company's language) or be written directly in Arabic, English or both, such as `البيان / Description`.
- Item descriptions can be long and can mix both scripts: let cells wrap and keep numeric columns `white-space: nowrap`.
- Invoices can have many lines (50+). Repeat the header row on each printed page with `<thead>` and avoid splitting a row across pages (`tr { break-inside: avoid; }`).

## Data you can use

Missing optional values are simply absent: they print as empty text and are false in `{% if %}`. Guard optional blocks, for example `{% if invoice.discount %}…{% endif %}`. Never print the word "None". Every amount, quantity and date arrives already formatted as text (amounts like `1,234.500`, dates like `31/12/2026`): print them as-is, never calculate with them or reformat them. The one exception is `{{ invoice.total | compact }}`, which drops zero decimals (`1,234.500` prints as `1,234.5`, `15.000` as `15`); use it on an amount only when the company asks for that.

Top-level values: `lang`, `dir`, `logo` (data URI or empty), `company`, `invoice`, `labels`.

`company`: `name`, `phone`, `address`, `bank_details`.

`invoice`:
{{INVOICE_FIELDS}}

`invoice.customer`: `name`, `company`, `phone`, `address`.

`invoice.items` (loop over it: `{% for item in invoice.items %}…{% endfor %}`, with `loop.index` for the row number): `description`, `quantity`, `unit` (already in the company's language, e.g. "pc" or "قطعة"), `unit_price`, `amount`.

`invoice.mark` is a ready-made stamp text (such as PAID or CANCELLED) and is only present for those statuses: show it prominently when present. `invoice.number` is the invoice number once issued, otherwise the proforma number; `invoice.title` is the matching document title ("Final invoice" or "Proforma invoice").

`labels` are captions already translated into the company's language. Available keys and their English values (Arabic companies get the Arabic equivalents):

{{LABELS}}

## Starting point

This is the app's own sample layout. Keep its structure and placeholders and restyle or extend it, or use it as a reference for the syntax:

```html
{{SAMPLE}}
```

## How to work

1. If I describe a design (colours, logo position, columns, paper size, language), build exactly that.
2. If I paste or attach my current layout, or a picture or PDF of an invoice I want to copy, reproduce the look but replace every real value with the placeholders above, and keep the rules at the top.
3. If something I ask for is impossible in the sandbox (web fonts, scripts, external images), tell me briefly and use the closest allowed alternative.
4. Finish with the complete HTML file in one code block. I will paste or upload it into the app and check it with a real invoice.
