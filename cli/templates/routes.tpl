    /// List __table__ with optional page, per_page and done filters.
    @http.get(path: "/__table__")
    @vena.auth(scope: "__table__.read")
    fn list___table__(page: Option<i64>, per_page: Option<i64>, done: Option<bool>) -> Vec<__Type__> fails { std.NotFound, http.Answered }

    /// Fetch one __Type__.
    @http.get(path: "/__table__/{id}")
    @vena.auth(scope: "__table__.read")
    fn show___stem__(id: i64) -> __Type__ fails { std.NotFound, http.Answered }

    /// Create a __Type__.
    @http.post(path: "/__table__", status: 201)
    @http.body(input)
    @vena.auth(scope: "__table__.write")
    fn create___stem__(input: __Type__Input) -> __Type__ fails { std.NotFound, http.Answered }

    /// Replace a __Type__.
    @http.put(path: "/__table__/{id}")
    @http.body(input)
    @vena.auth(scope: "__table__.write")
    fn update___stem__(id: i64, input: __Type__Input) -> __Type__ fails { std.NotFound, http.Answered }

    /// Delete a __Type__ and return the deleted record.
    @http.delete(path: "/__table__/{id}")
    @vena.auth(scope: "__table__.write")
    fn delete___stem__(id: i64) -> __Type__ fails { std.NotFound, http.Answered }
