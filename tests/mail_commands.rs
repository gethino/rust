use laravel::mail::{self, Message};
use laravel::testing::prelude::*;

#[laravel::test]
async fn mail_test_sends_a_message_to_the_address(app: Application) {
    let mail = mail::fake();

    app.command("mail:test ops@example.com")
        .await
        .assert_successful()
        .assert_error_output_contains("Sent a test email to ops@example.com");

    mail.assert_sent_where::<Message>(|sent| sent.has_to("ops@example.com"));
}
