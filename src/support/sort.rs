//! The `?dir=` half of a sortable list; each list brings its own `?sort=` columns.

use laravel::prelude::*;
use serde::{Deserialize, Serialize};

#[derive(Clone, Copy, Debug, PartialEq, Serialize, Deserialize, Enum)]
#[serde(rename_all = "snake_case")]
pub enum Direction {
    Asc,
    Desc,
}
