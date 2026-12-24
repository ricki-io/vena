namespace app

@derive(std.Json, vena.Schema, sql.Row)
pub struct __Type__ { pub id: i64, pub title: str, pub done: bool }

@derive(std.Json, vena.Schema, vena.Validate)
pub struct __Type__Input {
    @vena.Validate(required: true, max_len: 160)
    pub title: str = "",
    pub done: bool = false,
}

pub fn __Type__.query() -> vena.Table { vena.table("__table__") }
