# Tasks API

A complete example of `vena make resource Task --api`. The model, controller, service, authorization scopes, migration and tests live under `app/`. The setup script copies the framework and web assets from the parent checkout into ignored directories. Run it from a source checkout with Blood 0.0.22 on PATH.

```sh
cd examples/tasks
sh setup.sh
./bin/vena test
./bin/vena routes
createdb vena_tasks
export VENA_DATABASE_URL="postgres://$USER@127.0.0.1:5432/vena_tasks?sslmode=disable"
export VENA_READER_KEY="$(openssl rand -hex 24)"
export VENA_EDITOR_KEY="$(openssl rand -hex 24)"
./bin/vena migrate
./bin/vena db seed
./bin/vena dev
```

Use a dedicated local PostgreSQL database. Adjust the URL for your installation. Set keys once and use the same values in the client. The seed inserts one task if the table is empty. The health endpoint is public. Read operations require `tasks.read` and writes require `tasks.write`. The editor has both scopes.

Open [the interactive reference](http://127.0.0.1:8080/docs) and paste your editor key into the token field. Or use a second terminal with the same keys exported. The sample below assumes a fresh database and the seeded ID 1.

```sh
url=http://127.0.0.1:8080/v1/tasks
read_auth="Authorization: Bearer $VENA_READER_KEY"
write_auth="Authorization: Bearer $VENA_EDITOR_KEY"

curl -H "$read_auth" "$url?done=false&page=1&per_page=10"
curl -H "$read_auth" "$url/1"
curl -H "$write_auth" --json '{"title":"Review pull request","done":false}' "$url"
curl -H "$write_auth" -X PUT --json '{"title":"First task","done":true}' "$url/1"
curl -H "$write_auth" -X DELETE "$url/1"
```

POST returns 201. PUT replaces the title and completion state. DELETE returns the removed record. A missing ID returns 404, a blank title returns 422 and invalid pagination returns 400. Page sizes are 1–100 with a default of 20. Page numbers are 1–1,000,000.

## Reversing the schema

Stop the server and back up any data you need. `./bin/vena migrate rollback --yes` drops the tasks table, including its data. It verifies the applied migration's name and checksum before running its inverse. Avoid concurrent migration commands.

The root integration test starts a separate temporary PostgreSQL cluster and exercises a newly generated app. Run `sh scripts/check.sh` then `sh scripts/check-postgres.sh` from the repository root.
