use laravel::auth::policy;
use laravel::model::{Faker, IntoCreate, create, factory, model};
use laravel::prelude::*;
use laravel::time::Timestamp;
use serde::{Deserialize, Serialize};

use crate::models::{Permission, TenantUser};

#[derive(Clone, Copy, Debug, Default, PartialEq, Serialize, Deserialize, Enum)]
#[serde(rename_all = "snake_case")]
pub enum ProductType {
    #[default]
    Product,
    Service,
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Serialize, Deserialize, Enum)]
#[serde(rename_all = "snake_case")]
pub enum Scale {
    #[default]
    Piece,
    Box,
    Kg,
    Ton,
    Meter,
    M2,
    M3,
    Liter,
    Hour,
    Day,
    Month,
}

impl Scale {
    pub const ALL: [Self; 11] = [
        Self::Piece,
        Self::Box,
        Self::Kg,
        Self::Ton,
        Self::Meter,
        Self::M2,
        Self::M3,
        Self::Liter,
        Self::Hour,
        Self::Day,
        Self::Month,
    ];
}

/// Lives in the tenant database. `default_price` is in dirhams (1.000 LYD = 1000).
#[model]
pub struct Product {
    pub id: u64,
    pub name: String,
    pub category: Option<String>,
    #[default]
    pub product_type: ProductType,
    #[default]
    pub scale: Scale,
    #[default]
    pub default_price: i64,
    #[default]
    pub is_active: bool,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}

pub struct ProductPolicy;

#[policy]
impl ProductPolicy {
    pub fn view_any(member: &TenantUser) -> bool {
        member.can_do(Permission::ProductsView)
    }

    pub fn create(member: &TenantUser) -> bool {
        member.can_do(Permission::ProductsManage)
    }

    pub fn update(member: &TenantUser, _product: &Product) -> bool {
        member.can_do(Permission::ProductsManage)
    }
}

#[factory(Product)]
pub struct ProductFactory;

impl ProductFactory {
    fn definition(fake: &mut Faker) -> impl IntoCreate<Product> {
        create!(Product {
            name: fake.word(),
            default_price: fake.number::<i64>(1_000..1_000_000),
        })
    }

    pub fn inactive(self) -> Self {
        self.state(|product, _| product.is_active(false))
    }
}
