    fn list___table__(page: Option<i64>, per_page: Option<i64>, done: Option<bool>) -> Vec<__Type__> fails { std.NotFound, http.Answered } {
        __Type__Controller.index(page, per_page, done)?
    }
    fn show___stem__(id: i64) -> __Type__ fails { std.NotFound, http.Answered } {
        __Type__Controller.show(id)?
    }
    fn create___stem__(input: __Type__Input) -> __Type__ fails { std.NotFound, http.Answered } {
        __Type__Controller.create(input)?
    }
    fn update___stem__(id: i64, input: __Type__Input) -> __Type__ fails { std.NotFound, http.Answered } {
        __Type__Controller.update(id, input)?
    }
    fn delete___stem__(id: i64) -> __Type__ fails { std.NotFound, http.Answered } {
        __Type__Controller.remove(id)?
    }
