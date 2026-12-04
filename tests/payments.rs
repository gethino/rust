use app::actions::invoices::{self as actions, NewPayment};
use app::models::{Invoice, InvoiceStatus, OWNER, Payment, PaymentMethod, Permission, Tenant};
use app::support::dates;
use app::testing::{final_invoice, in_tenant, member, member_of_new_tenant, member_with, proforma};
use laravel::testing::prelude::*;
use laravel::time::Timestamp;

fn payment(amount: &str) -> serde_json::Value {
    json!({ "amount": amount, "paid_at": dates::today(), "method": "cash" })
}

async fn reload(tenant: &Tenant, invoice: &Invoice) -> laravel::Result<Invoice> {
    in_tenant(tenant, || Invoice::find_or_fail(invoice.id)).await
}

async fn payments_of(tenant: &Tenant, invoice: &Invoice) -> laravel::Result<Vec<Payment>> {
    in_tenant(tenant, || invoice.payments().order_by(Payment::id).get()).await
}

#[laravel::test]
async fn payments_settle_a_final_invoice(app: Application) -> laravel::Result<()> {
    let (tenant, owner) = member_of_new_tenant(OWNER).await?;
    let invoice = final_invoice(&tenant, &owner, 100_000).await?;

    app.post(format!("/invoices/{}/payments", invoice.id))
        .acting_as(&owner)
        .json(json!({ "amount": "40.5", "paid_at": "2026-12-01", "method": "cheque", "reference": "CHQ-17" }))
        .await
        .assert_redirect_to(format!("/invoices/{}", invoice.id));

    let partly = reload(&tenant, &invoice).await?;
    assert_eq!((partly.status, partly.amount_paid), (InvoiceStatus::Final, 40_500));
    assert_eq!(partly.balance(), 59_500);
    let [first] = payments_of(&tenant, &invoice).await?.try_into().unwrap();
    assert_eq!(first.amount, 40_500);
    assert_eq!(first.method, PaymentMethod::Cheque);
    assert_eq!(first.reference.as_deref(), Some("CHQ-17"));
    assert_eq!(first.paid_at.to_string(), "2026-12-01");
    assert_eq!(first.created_by_user_id, owner.id);

    app.post(format!("/invoices/{}/payments", invoice.id))
        .acting_as(&owner)
        .json(payment("59.5"))
        .await
        .assert_redirect();

    let paid = reload(&tenant, &invoice).await?;
    assert_eq!((paid.status, paid.amount_paid), (InvoiceStatus::Paid, 100_000));

    Ok(())
}

#[laravel::test]
async fn a_payment_cannot_exceed_the_balance(app: Application) -> laravel::Result<()> {
    let (tenant, owner) = member_of_new_tenant(OWNER).await?;
    let invoice = final_invoice(&tenant, &owner, 10_000).await?;

    app.post(format!("/invoices/{}/payments", invoice.id))
        .acting_as(&owner)
        .json(json!({ "amount": "10.001", "paid_at": "2999-01-01", "method": "cash" }))
        .await
        .assert_invalid_messages(&[("amount", "overpayment"), ("paid_at", "future_date")]);

    for amount in ["0", "-5", "1.0001", "abc"] {
        app.post(format!("/invoices/{}/payments", invoice.id))
            .acting_as(&owner)
            .json(payment(amount))
            .await
            .assert_invalid(&["amount"]);
    }

    app.post(format!("/invoices/{}/payments", invoice.id))
        .acting_as(&owner)
        .json(json!({ "amount": "1", "paid_at": dates::today(), "method": "barter" }))
        .await
        .assert_invalid(&["method"]);

    assert!(payments_of(&tenant, &invoice).await?.is_empty());

    Ok(())
}

#[laravel::test]
async fn only_final_invoices_take_payments(app: Application) -> laravel::Result<()> {
    let (tenant, owner) = member_of_new_tenant(OWNER).await?;
    let draft = proforma(&tenant, &owner, 10_000).await?;
    let paid = final_invoice(&tenant, &owner, 10_000).await?;
    app.post(format!("/invoices/{}/payments", paid.id))
        .acting_as(&owner)
        .json(payment("10"))
        .await
        .assert_redirect();

    app.post(format!("/invoices/{}/payments", draft.id))
        .acting_as(&owner)
        .json(payment("5"))
        .await
        .assert_forbidden()
        .assert_see("not_final");
    app.post(format!("/invoices/{}/payments", paid.id))
        .acting_as(&owner)
        .json(payment("1"))
        .await
        .assert_forbidden();

    assert!(payments_of(&tenant, &draft).await?.is_empty());
    assert_eq!(payments_of(&tenant, &paid).await?.len(), 1);

    Ok(())
}

#[laravel::test]
async fn reversing_a_payment_keeps_it_but_reopens_the_invoice(app: Application) -> laravel::Result<()> {
    let (tenant, owner) = member_of_new_tenant(OWNER).await?;
    let invoice = final_invoice(&tenant, &owner, 10_000).await?;
    for amount in ["4", "6"] {
        app.post(format!("/invoices/{}/payments", invoice.id))
            .acting_as(&owner)
            .json(payment(amount))
            .await
            .assert_redirect();
    }
    assert_eq!(reload(&tenant, &invoice).await?.status, InvoiceStatus::Paid);
    let [_, six] = payments_of(&tenant, &invoice).await?.try_into().unwrap();

    app.post(format!("/payments/{}/reversal", six.id))
        .acting_as(&owner)
        .await
        .assert_redirect_to(format!("/invoices/{}", invoice.id));

    let reopened = reload(&tenant, &invoice).await?;
    assert_eq!((reopened.status, reopened.amount_paid), (InvoiceStatus::Final, 4_000));
    let [four, six] = payments_of(&tenant, &invoice).await?.try_into().unwrap();
    assert!(four.reversed_at.is_none());
    assert!(six.reversed_at.is_some());
    assert_eq!(six.reversed_by_user_id, Some(owner.id));

    app.post(format!("/payments/{}/reversal", six.id))
        .acting_as(&owner)
        .await
        .assert_forbidden()
        .assert_see("already_reversed");
    assert_eq!(reload(&tenant, &invoice).await?.amount_paid, 4_000);

    app.get(format!("/invoices/{}", invoice.id))
        .acting_as(&owner)
        .await
        .assert_inertia()
        .has_count("payments", 2)
        .equals("invoice.balance", 6_000);

    Ok(())
}

#[laravel::test]
async fn permissions_gate_recording_and_reversing(app: Application) -> laravel::Result<()> {
    let (tenant, owner) = member_of_new_tenant(OWNER).await?;
    let invoice = final_invoice(&tenant, &owner, 10_000).await?;
    let viewer = member_with(&tenant, &[Permission::InvoicesView, Permission::PaymentsView]).await?;
    let cashier = member_with(&tenant, &[Permission::InvoicesView, Permission::PaymentsRecord]).await?;

    app.post(format!("/invoices/{}/payments", invoice.id))
        .acting_as(&viewer)
        .json(payment("1"))
        .await
        .assert_forbidden();

    app.post(format!("/invoices/{}/payments", invoice.id))
        .acting_as(&cashier)
        .json(payment("1"))
        .await
        .assert_redirect();
    let [recorded] = payments_of(&tenant, &invoice).await?.try_into().unwrap();

    for member in [&viewer, &cashier] {
        app.post(format!("/payments/{}/reversal", recorded.id))
            .acting_as(member)
            .await
            .assert_forbidden();
    }

    app.get(format!("/invoices/{}", invoice.id))
        .acting_as(&cashier)
        .await
        .assert_inertia()
        .equals("payments", serde_json::Value::Null)
        .equals("can.record_payment", true)
        .equals("can.reverse_payment", false);

    Ok(())
}

#[laravel::test]
async fn a_payment_cannot_exceed_whats_left_after_earlier_payments(app: Application) -> laravel::Result<()> {
    let (tenant, owner) = member_of_new_tenant(OWNER).await?;
    let invoice = final_invoice(&tenant, &owner, 10_000).await?;
    let pay = |amount: &str| {
        app.post(format!("/invoices/{}/payments", invoice.id))
            .acting_as(&owner)
            .json(payment(amount))
    };

    pay("4").await.assert_redirect();
    pay("6.001").await.assert_invalid_messages(&[("amount", "overpayment")]);
    pay("6").await.assert_redirect();

    let paid = reload(&tenant, &invoice).await?;
    assert_eq!((paid.status, paid.amount_paid), (InvoiceStatus::Paid, 10_000));

    Ok(())
}

#[laravel::test]
async fn a_payment_rechecks_the_balance_that_others_changed(_app: Application) -> laravel::Result<()> {
    let (tenant, owner) = member_of_new_tenant(OWNER).await?;
    let member = member(&tenant, &owner).await?;
    let stale = final_invoice(&tenant, &owner, 10_000).await?;
    let full = || NewPayment {
        amount: 10_000,
        paid_at: dates::today(),
        method: PaymentMethod::Cash,
        reference: None,
    };

    in_tenant(&tenant, || actions::record_payment(&member, &stale, full())).await?;
    let error = in_tenant(&tenant, || actions::record_payment(&member, &stale, full()))
        .await
        .unwrap_err();
    assert_eq!(error.status(), 403, "the invoice is paid now: {error}");

    let cancelled = final_invoice(&tenant, &owner, 10_000).await?;
    in_tenant(&tenant, || actions::cancel(&member, &cancelled)).await?;
    let error = in_tenant(&tenant, || actions::record_payment(&member, &cancelled, full()))
        .await
        .unwrap_err();
    assert!(error.to_string().contains("not_final"), "{error}");

    let partly = final_invoice(&tenant, &owner, 10_000).await?;
    let mut four = full();
    four.amount = 4_000;
    in_tenant(&tenant, || actions::record_payment(&member, &partly, four)).await?;
    let error = in_tenant(&tenant, || actions::record_payment(&member, &partly, full()))
        .await
        .unwrap_err();
    assert_eq!(error.status(), 422);

    assert_eq!(reload(&tenant, &stale).await?.amount_paid, 10_000);
    assert!(payments_of(&tenant, &cancelled).await?.is_empty());
    assert_eq!(reload(&tenant, &partly).await?.amount_paid, 4_000);

    Ok(())
}

#[laravel::test]
async fn members_who_may_not_record_payments_learn_nothing_from_validation(app: Application) -> laravel::Result<()> {
    let (tenant, owner) = member_of_new_tenant(OWNER).await?;
    let invoice = final_invoice(&tenant, &owner, 10_000).await?;
    let outsider = member_with(&tenant, &[Permission::CustomersView]).await?;

    for amount in ["5", "10.001"] {
        app.post(format!("/invoices/{}/payments", invoice.id))
            .acting_as(&outsider)
            .json(payment(amount))
            .await
            .assert_forbidden();
    }

    Ok(())
}

#[laravel::test]
async fn today_is_the_date_in_libya(app: Application) -> laravel::Result<()> {
    let (tenant, owner) = member_of_new_tenant(OWNER).await?;
    let invoice = final_invoice(&tenant, &owner, 10_000).await?;
    // 00:30 on December 4 in Tripoli, while UTC is still on December 3.
    app.travel_to("2026-12-03T22:30:00Z".parse::<Timestamp>().unwrap());

    app.get(format!("/invoices/{}", invoice.id))
        .acting_as(&owner)
        .await
        .assert_inertia()
        .equals("today", "2026-12-04");
    app.post(format!("/invoices/{}/payments", invoice.id))
        .acting_as(&owner)
        .json(json!({ "amount": "1", "paid_at": "2026-12-05", "method": "cash" }))
        .await
        .assert_invalid_messages(&[("paid_at", "future_date")]);
    app.post(format!("/invoices/{}/payments", invoice.id))
        .acting_as(&owner)
        .json(json!({ "amount": "1", "paid_at": "2026-12-04", "method": "cash" }))
        .await
        .assert_redirect();

    Ok(())
}
