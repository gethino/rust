use laravel::mail::Mailable;

#[derive(Mailable)]
#[mail(subject = "دعوة للانضمام إلى {tenant} — Invitation to join {tenant}")]
pub struct Invitation {
    pub tenant: String,
    pub role_ar: String,
    pub role_en: String,
    pub url: String,
}

#[derive(Mailable)]
#[mail(subject = "إعادة تعيين كلمة المرور — Reset your password")]
pub struct ResetPassword {
    pub token: String,
    pub url: String,
}
