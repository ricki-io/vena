namespace app

pub struct __Type__Controller {}

pub fn __Type__Controller.index(page: Option<i64>, per_page: Option<i64>, done: Option<bool>) -> Vec<__Type__>
    needs { sql.Db } fails { std.NotFound, http.Answered } {
    let q = __Type__.query().page(page, per_page)?
    if done is .Some(value) { q = q.where_eq("done", value) }
    let list = q.order_by("id", .Asc).select(["id", "title", "done"])
    vena.record(try list.query_as<__Type__>())?
}

pub fn __Type__Controller.show(id: i64) -> __Type__ needs { sql.Db } fails { std.NotFound, http.Answered } {
    let q = __Type__.query().find(id).select(["id", "title", "done"])
    vena.record(try q.query_one<__Type__>())?
}

pub fn __Type__Controller.create(input: __Type__Input) -> __Type__ needs { sql.Db } fails { std.NotFound, http.Answered } {
    vena.validate(input)?
    let q = __Type__.query().set("title", input.title).set("done", input.done).insert()
    vena.record(try sql"$q RETURNING id, title, done".returning_one<__Type__>())?
}

pub fn __Type__Controller.update(id: i64, input: __Type__Input) -> __Type__ needs { sql.Db } fails { std.NotFound, http.Answered } {
    vena.validate(input)?
    let q = __Type__.query().find(id).set("title", input.title).set("done", input.done).update()
    vena.record(try sql"$q RETURNING id, title, done".returning_one<__Type__>())?
}

pub fn __Type__Controller.remove(id: i64) -> __Type__ needs { sql.Db } fails { std.NotFound, http.Answered } {
    let q = __Type__.query().find(id).delete()
    vena.record(try sql"$q RETURNING id, title, done".returning_one<__Type__>())?
}
