use app::models::{Locale, OWNER};
use app::pdf::html;
use app::testing::{final_invoice, member_of_new_tenant};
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
        "sandbox; default-src 'none'; img-src data:; font-src data:; style-src 'unsafe-inline'",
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
