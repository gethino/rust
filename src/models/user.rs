use laravel::auth::{Authenticatable, RememberToken};
use laravel::hash::PasswordHash;
use laravel::mail::Address;
use laravel::model::{Faker, IntoCreate, create, factory, model};
use laravel::time::Timestamp;

#[model(connection = "central")]
#[derive(Authenticatable)]
pub struct User {
    pub id: u64,
    pub name: String,
    #[auth(username)]
    pub username: String,
    pub email: String,
    pub email_verified_at: Option<Timestamp>,
    #[default]
    #[serde(skip)]
    pub is_super_admin: bool,
    #[serde(skip)]
    pub password: PasswordHash,
    #[serde(skip)]
    pub remember_token: Option<RememberToken>,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
    /// When the dashboard tour started by itself, on their first visit.
    #[serde(skip)]
    pub toured_at: Option<Timestamp>,
}

#[factory(User)]
pub struct UserFactory;

impl UserFactory {
    fn definition(fake: &mut Faker) -> impl IntoCreate<User> {
        create!(User {
            name: fake.name(),
            username: fake.unique().user_name(),
            email: fake.unique().email(),
            email_verified_at: laravel::now(),
            password: "password",
        })
    }

    pub fn unverified(self) -> Self {
        self.state(|user, _| user.email_verified_at(None::<Timestamp>))
    }

    pub fn super_admin(self) -> Self {
        self.state(|user, _| user.is_super_admin(true))
    }
}

impl User {
    /// The username behind what someone typed to sign in: a username as is, or the account's username for its email.
    pub async fn username_for(login: &str) -> laravel::Result<String> {
        if !login.contains('@') {
            return Ok(login.to_owned());
        }

        let user = Self::query().filter(Self::email.eq(login)).first().await?;

        Ok(user.map_or_else(|| login.to_owned(), |user| user.username))
    }

    /// The email behind what someone typed to reset a password, which is what the reset broker looks accounts up by.
    pub async fn email_for(login: &str) -> laravel::Result<String> {
        if login.contains('@') {
            return Ok(login.to_owned());
        }

        let user = Self::query().filter(Self::username.eq(login)).first().await?;

        Ok(user.map_or_else(|| login.to_owned(), |user| user.email))
    }
}

impl From<&User> for Address {
    fn from(user: &User) -> Self {
        Address::new(&user.email).with_name(&user.name)
    }
}
