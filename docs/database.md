# PostgreSQL and the query builder

Run `sh scripts/check.sh` first. The same executable and routes work in both modes. With `VENA_DATABASE_URL` unset, changes last until the demo exits. A configured URL selects PostgreSQL. Connection or migration failures stop startup.

## Try it locally

Use an empty database dedicated to Vena. The demo creates tables and seeds a disabled `beta` flag. For example, with a local PostgreSQL role that can create databases and connect over loopback, run

```sh
createdb -h 127.0.0.1 vena_demo
VENA_DATABASE_URL="postgres://$USER@127.0.0.1:5432/vena_demo?sslmode=disable" ./.blood/flags
```

Adjust the role and port for your installation. If the role needs a password, supply a properly encoded connection URL through your local environment. Keep it out of source control. The example uses plaintext loopback for local development. Blood's PostgreSQL driver and cryptography are experimental.

With the default demo keys, enable the flag from another terminal.

```sh
flag=http://127.0.0.1:8080/v1/flags/beta
curl -i -X PUT -H 'Authorization: Bearer demo-editor' --json '{"enabled":true}' "$flag"
curl -H 'Authorization: Bearer demo-reader' "$flag/history"
```

Restart the demo with the same URL. The second startup should apply zero migrations. Reading history again returns the original `false` and the new `true`. Repeating the PUT leaves that history unchanged. API keys and quota counters remain process-local.

## Build and execute queries

[The builder](../vena/query.blood) uses Blood's `sql` package. Only [the demo](../demo/package.blood) depends on the PostgreSQL adapter. A handler with `needs { sql.Db }` can build a statement and decode rows using `@derive(sql.Row)`.

```blood
fn recent(key: str) -> Vec<Flag> needs { sql.Db } fails { sql.Error } {
    let q = vena.table("flag_history")
        .where_eq("key", key)
        .order_by("id", .Desc)
        .limit(10)
        .select(["key", "enabled"])
    q.query_as<Flag>()?
}
```

Use application-defined table and column names. The builder validates and quotes individual identifiers. Choose allowed columns explicitly when exposing sorting or projection to clients. Values are bound separately, including the limit. Repeated equality filters combine with `AND`.

| Statement | Example |
| --- | --- |
| Insert | `vena.table("items").set("id", id).set("name", name).insert()` |
| Update | `vena.table("items").where_eq("id", id).set("name", name).update()` |
| Delete | `vena.table("items").where_eq("id", id).delete()` |

Each finalizer returns a composable `sql.Query`. Call `.exec()?` for a changed-row count or `.build(.Postgres)?` to inspect SQL and bindings without connecting. Invalid identifiers, empty projections, missing assignments, updates or deletes without filters, and incompatible clauses fail at build or execution with `sql.Error.Usage`. A filter can still match multiple rows. For joins and other expressions use Blood's parameterized SQL literals.

## Migrations and transactions

[The entry point](../demo/main.blood) owns one bounded pool. It provides `sql.pg.Pooled(pool)` and the `Postgres` storage layer, then calls `sql.migrate(migrations())?` before serving. Run a single migrator at a time. Append a new positive, increasing version to [migrations](../demo/postgres.blood) for each schema change. Leave applied versions intact. Blood records checksums in `schema_migrations`. Each version and its ledger entry commit together. A failed version rolls back and earlier committed versions remain. Migrations are forward-only.

[The write path](../demo/postgres.blood) opens `sql.tx`, reads the flag with `FOR UPDATE`, and compares its current value with the requested value. For a transition it updates the flag and inserts the history row on the same transaction handle. Returning normally commits both changes. A propagated error rolls back both. Use `tx.exec(query)?` inside the closure to keep a write on that connection. A plain `query.exec()?` uses the surrounding database layer.

Missing flags return 404. Other database errors produce a generic 500 response. History is ordered by the generated ID and has no pagination or retention policy.

## Run the PostgreSQL test

Install PostgreSQL server tools and Python 3, stop anything on loopback port 8080, then run as a non-root user from the repo root.

```sh
# Use the server installation's bin directory if it is missing from PATH.
export PATH="$(pg_config --bindir):$PATH"
python3 scripts/check-postgres.py
```

On Homebrew, a client-only `libpq` may come first. For PostgreSQL 15 use `export PATH="$(brew --prefix postgresql@15)/bin:$PATH"`. The test uses `initdb`, `pg_ctl` and `psql`. It starts a private temporary cluster on a free loopback port, overrides the demo URL and keys, checks startup failures, persistence, duplicate writes and rollback, then stops the cluster and removes its files.
