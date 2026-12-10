use laravel::console::{Console, command};
use laravel::mail::{self, Message};

/// Send one email straight away, not through the queue, to check the mail gateway: a rejected key or sender
/// shows up here as an error instead of a failed job.
#[command("mail:test")]
async fn send_test_mail(
    /// The address to send the test email to.
    to: String,
    console: &mut Console,
) -> laravel::Result<()> {
    mail::to(to.as_str())
        .send(
            Message::new()
                .subject("اختبار البريد — Test email")
                .text("إذا وصلتك هذه الرسالة فإعدادات البريد تعمل.\n\nIf you received this, the mail gateway works."),
        )
        .await?;

    console.success(format!("Sent a test email to {to}."));

    Ok(())
}
