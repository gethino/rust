use app::models::{Customer, Invoice, Locale, OWNER};
use app::pdf::html;
use app::testing::{final_invoice, in_tenant, member_of_new_tenant};
use laravel::model::create;
use laravel::model::update;
use laravel::testing::prelude::*;

const LAYOUT: &str = r#"<h1>{{ company.name }}</h1><p>{{ invoice.number }} {{ labels.total }} {{ invoice.total }}</p>
<ul>{% for item in invoice.items %}<li>{{ item.description }}</li>{% endfor %}</ul><i>{{ nothing.here }}</i>"#;

#[laravel::test]
async fn the_invoice_is_rendered_into_the_company_layout(app: Application) -> laravel::Result<()> {
    let (mut tenant, owner) = member_of_new_tenant(OWNER).await?;
    let invoice = final_invoice(&tenant, &owner, 5_000).await?;
    let url = format!("/invoices/{}/html", invoice.id);

    app.get(&url).acting_as(&owner).await.assert_not_found();
    app.get(format!("/invoices/{}", invoice.id))
        .acting_as(&owner)
        .await
        .assert_inertia()
        .equals("html_url", serde_json::Value::Null);

    update!(tenant {
        name: "<b>Acme</b>".to_owned(),
        locale: Locale::En,
        html_template: Some(LAYOUT.to_owned())
    })
    .await?;

    let response = app.get(&url).acting_as(&owner).await;
    response.assert_ok().assert_header(
        "content-security-policy",
        "sandbox allow-same-origin allow-modals; default-src 'none'; img-src data:; font-src data:; style-src 'unsafe-inline'",
    );
    let page = response.text();
    assert!(page.contains("<h1>&lt;b&gt;Acme"), "{page}");
    assert!(!page.contains("<b>"), "{page}");
    assert!(page.contains("INV-0001 Total 5.000"), "{page}");
    assert!(page.contains("<li>"), "{page}");
    assert!(page.contains("<i></i>"), "{page}");

    app.get(format!("/invoices/{}", invoice.id))
        .acting_as(&owner)
        .await
        .assert_inertia()
        .satisfies("html_url", |value: String| value.ends_with(&url));

    Ok(())
}

#[laravel::test]
async fn the_bundled_sample_is_a_valid_layout(_app: Application) -> laravel::Result<()> {
    html::check(html::SAMPLE).expect("sample parses");

    Ok(())
}

#[laravel::test]
async fn the_bundled_sample_renders_without_printing_missing_values_as_none(app: Application) -> laravel::Result<()> {
    let (mut tenant, owner) = member_of_new_tenant(OWNER).await?;
    let invoice = final_invoice(&tenant, &owner, 5_000).await?;
    update!(tenant {
        html_template: Some(html::SAMPLE.to_owned())
    })
    .await?;

    let response = app
        .get(format!("/invoices/{}/html", invoice.id))
        .acting_as(&owner)
        .await;
    response.assert_ok();
    let page = response.text();
    assert!(page.contains("INV-0001"), "{page}");
    assert!(!page.contains("None"), "{page}");

    Ok(())
}

#[laravel::test]
async fn another_companys_members_cannot_open_the_layout(app: Application) -> laravel::Result<()> {
    let (tenant, owner) = member_of_new_tenant(OWNER).await?;
    let invoice = final_invoice(&tenant, &owner, 5_000).await?;
    let (_other, stranger) = member_of_new_tenant(OWNER).await?;

    app.get(format!("/invoices/{}/html", invoice.id))
        .acting_as(&stranger)
        .await
        .assert_not_found();

    Ok(())
}

/// A layout written in Arabic, with an English caption mixed into the table header.
const ARABIC_LAYOUT: &str = r#"<html lang="{{ lang }}" dir="{{ dir }}"><body>
<h1>فاتورة رقم <bdi>{{ invoice.number }}</bdi></h1>
<table><thead><tr><th>البيان / Item</th><th>الكمية</th><th>الوحدة / Unit</th><th>السعر</th><th>المبلغ</th></tr></thead>
<tbody>{% for item in invoice.items %}<tr class="line"><td>{{ item.description }}</td><td>{{ item.quantity }}</td><td>{{ item.unit }}</td><td>{{ item.unit_price }}</td><td>{{ item.amount }}</td></tr>{% endfor %}</tbody></table>
<p>الإجمالي: {{ invoice.total }}</p></body></html>"#;

#[laravel::test]
async fn many_mixed_language_lines_render_in_arabic_and_english_layouts(app: Application) -> laravel::Result<()> {
    let (mut tenant, owner) = member_of_new_tenant(OWNER).await?;
    app.post("/settings/units")
        .acting_as(&owner)
        .form([("name_ar", "لفة"), ("name_en", "Roll")])
        .await
        .assert_redirect();
    let customer = in_tenant(
        &tenant,
        || create!(Customer::factory() { name: "شركة النور Al-Nour Co" }),
    )
    .await?;

    let descriptions = [
        "بلاط أرضيات",
        "Ceramic tiles 60x60",
        "إسمنت (Portland) 50kg",
        "Labour — تركيب",
        "دهان <b>أبيض</b>",
        "Sand & gravel رمل وحصى",
        "أنابيب PVC 110mm",
        "Copper wire نحاس 2.5mm²",
        "خدمة النقل",
        "Scaffolding rental إيجار سقالات",
        "مفاتيح كهرباء",
        "Paint رول",
    ];
    let items: Vec<_> = descriptions
        .iter()
        .enumerate()
        .map(|(index, description)| {
            let unit_id = [1, 2, 5, 12][index % 4];
            json!({
                "description": description,
                // Cycle through Piece, Box, Meter and the new Roll unit.
                "unit_id": unit_id,
                "quantity": "2",
                "unit_price": format!("{}.5", index + 1),
            })
        })
        .collect();
    app.post("/invoices")
        .acting_as(&owner)
        .json(json!({ "customer_id": customer.id, "issue_date": "2026-12-01", "items": items }))
        .await
        .assert_redirect();
    let invoice = in_tenant(&tenant, || Invoice::query().first_or_fail()).await?;
    let url = format!("/invoices/{}/html", invoice.id);

    update!(tenant {
        locale: Locale::Ar,
        html_template: Some(ARABIC_LAYOUT.to_owned())
    })
    .await?;
    let page = app.get(&url).acting_as(&owner).await.text();
    assert!(page.contains(r#"dir="rtl""#), "{page}");
    assert!(
        page.contains("البيان / Item") && page.contains("الوحدة / Unit"),
        "{page}"
    );
    assert_eq!(
        page.matches(r#"<tr class="line">"#).count(),
        descriptions.len(),
        "{page}"
    );
    assert!(page.contains("بلاط أرضيات") && page.contains("إيجار سقالات"), "{page}");
    assert!(
        page.contains("لفة") && page.contains("متر") && page.contains("صندوق"),
        "{page}"
    );
    assert!(!page.contains("Roll"), "Arabic invoices print the Arabic unit: {page}");
    assert!(
        page.contains("دهان &lt;b&gt;أبيض&lt;") && !page.contains("<b>"),
        "markup in a description is escaped: {page}"
    );
    assert!(page.contains("Sand &amp; gravel"), "{page}");

    // The same invoice in an English company prints English units, left to right.
    update!(tenant { locale: Locale::En }).await?;
    let page = app.get(&url).acting_as(&owner).await.text();
    assert!(page.contains(r#"dir="ltr""#), "{page}");
    assert!(
        page.contains("Roll") && page.contains("Meter") && page.contains("Box"),
        "{page}"
    );
    assert!(!page.contains("لفة"), "{page}");

    Ok(())
}

#[laravel::test]
async fn the_ai_instructions_list_every_field_and_label_a_layout_can_use(app: Application) -> laravel::Result<()> {
    let text = html::ai_instructions();

    for field in [
        "proforma_number",
        "mark",
        "due_date",
        "subtotal",
        "discount",
        "balance",
        "notes",
        "customer",
    ] {
        assert!(text.contains(&format!("`{field}`")), "missing invoice field {field}");
    }
    for label in ["bill_to", "unit_price", "bank_details", "cancelled_mark", "thanks"] {
        assert!(text.contains(&format!("`labels.{label}`")), "missing label {label}");
    }
    assert!(text.contains("<!doctype html>"), "the sample is included");
    for marker in ["{{INVOICE_FIELDS}}", "{{LABELS}}", "{{SAMPLE}}"] {
        assert!(!text.contains(marker), "{marker} was not filled in");
    }

    let (_tenant, owner) = member_of_new_tenant(OWNER).await?;
    app.get("/settings/company")
        .acting_as(&owner)
        .await
        .assert_inertia()
        .satisfies("html_ai_instructions", |value: String| value.contains("Hard rules"));

    Ok(())
}

#[laravel::test]
async fn the_tripoli_center_layout_prints_the_amount_in_words_and_payment_status(
    app: Application,
) -> laravel::Result<()> {
    let layout = include_str!("../resources/pdf/tripoli-center.jinja");
    html::check(layout).expect("layout parses");

    let (mut tenant, owner) = member_of_new_tenant(OWNER).await?;
    let invoice = final_invoice(&tenant, &owner, 5_000).await?;
    update!(tenant {
        locale: Locale::Ar,
        html_template: Some(layout.to_owned())
    })
    .await?;

    let response = app
        .get(format!("/invoices/{}/html", invoice.id))
        .acting_as(&owner)
        .await;

    response.assert_ok();
    let page = response.text();
    assert!(page.contains("الفاتورة النهائية / Final Invoice"), "{page}");
    assert!(page.contains("خمسة دنانير ليبية"), "{page}");
    assert!(page.contains("المتبقي / Balance due"), "{page}");
    assert!(page.contains("Tripoli.center11<span>@</span>gmail.com"), "{page}");
    assert!(!page.contains("None"), "{page}");

    Ok(())
}

#[laravel::test]
async fn the_layout_being_edited_is_previewed_with_sample_data_without_saving(app: Application) -> laravel::Result<()> {
    let (tenant, owner) = member_of_new_tenant(OWNER).await?;

    let page: serde_json::Value = app
        .post("/settings/company/html-preview")
        .acting_as(&owner)
        .form([("html_template", LAYOUT)])
        .await
        .json();
    assert!(page["html"].as_str().unwrap().contains("INV-000123"), "{page}");
    assert_eq!(page["error_line"], serde_json::Value::Null);

    let broken: serde_json::Value = app
        .post("/settings/company/html-preview")
        .acting_as(&owner)
        .form([("html_template", "<p>\n{% for item in %}</p>")])
        .await
        .json();
    assert_eq!(broken["html"], serde_json::Value::Null);
    assert_eq!(broken["error_line"], 2);
    assert!(tenant.html_template.is_none());

    Ok(())
}

#[laravel::test]
async fn the_compact_filter_drops_only_zero_decimals(app: Application) -> laravel::Result<()> {
    let (mut tenant, owner) = member_of_new_tenant(OWNER).await?;
    let invoice = final_invoice(&tenant, &owner, 5_000).await?;
    update!(tenant {
        html_template: Some("[{{ invoice.total | compact }}]".to_owned())
    })
    .await?;

    let page = app
        .get(format!("/invoices/{}/html", invoice.id))
        .acting_as(&owner)
        .await
        .text();
    assert_eq!(page, "[5]");

    Ok(())
}
