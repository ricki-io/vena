namespace app

test "__table__ require authorization and validate titles" {
    provide { sql.Recorder(.Postgres), Deny, App, vena.Guard(Api.contract()), vena.Problems } {
        assert http.call_req(http.TestReq.get("/v1/__table__")).status == 403
        assert http.call_req(http.TestReq.post("/v1/__table__").body_json("{")).status == 403
    }
    assert vena.errors(__Type__Input { title: " " }).items.len() == 1
    assert vena.errors(__Type__Input { title: "Example" }).items.len() == 0
    assert Api.scope("create___stem__") == "__table__.write"
}
