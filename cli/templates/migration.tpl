namespace app

fn create___table__() -> vena.Step {
    vena.Step {
        up: sql.Migration {
            version: __version__,
            name: "create___table__",
            up: "CREATE TABLE \"__table__\" (id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
                title TEXT NOT NULL, done BOOLEAN NOT NULL DEFAULT FALSE)",
        },
        down: [sql"DROP TABLE \"__table__\""],
    }
}

fn seed___table__() -> sql.Query {
    sql"INSERT INTO \"__table__\" (title) SELECT 'First __Type__' WHERE NOT EXISTS (SELECT 1 FROM \"__table__\")"
}
