# The Vena CLI

The CLI and development watcher are written in Blood. On macOS or Linux, `bin/vena` uses a short shell launcher to compile the CLI on first use and after source changes. The executable stays in `cli/.blood/`. Install Blood 0.0.22 and Git. The launcher checks `BLOOD_BIN` (an executable path), PATH, the checkout's `.blood/toolchain/bin` and `~/.blood/bin` in that order.

To use `vena` from another directory, run this from the framework checkout. The second PATH entry makes a checkout-local compiler available to new projects too.

```sh
export PATH="$PWD/bin:$PWD/.blood/toolchain/bin:$PATH"
vena --help
vena new ../books-api
cd ../books-api
./bin/vena test
./bin/vena routes
# public GET /v1/health -> health (200)
./bin/vena dev --port 9000
```

Run `curl http://127.0.0.1:9000/v1/health` in a second terminal. Expect `{"service":"books-api","status":"ok"}`. Edit the status in `app/controllers/health.blood`, save and repeat the request after the rebuild. Update `app/main_tests.blood` to match intentional changes.

## Choose a dependency source

Run `new` from the framework CLI. The parent directory must exist. Use a new folder name that starts with an ASCII letter and contains up to 63 letters, digits, underscores or hyphens.

- From a Git checkout, `vena new ../books-api` pins the current committed revision as a Blood Git dependency. The manifest uses a local `file://` URL and the `vena` subdirectory. Uncommitted framework edits are excluded. Other machines need access to that URL to fetch the package.
- For a shared project, `vena new ../books-api --git "$VENA_REPO" "$VENA_COMMIT"` takes a credential-free HTTPS Git URL and a full 40-character lowercase commit ID. Use a trusted repository containing this version of Vena. The CLI runs `blood pkg lock`. Commit `app/package.blood` and `package.lock` together. To upgrade, change the revision, lock again and run the tests.
- `vena new ../books-api --vendor` copies the current runtime into `vena/`. This is the default from an extracted source archive. Commit the snapshot with the app and update it explicitly. Blood still fetches the locked upstream packages on a cold cache.

Every project gets its own CLI source, launcher, web assets and templates for local settings. Those files stay at the version used to create the app when you change the runtime pin.

## Generate a route or resource

```sh
vena make route Hello --public
vena make resource Task --api
vena test
vena routes
```

The first command adds a public GET to the starter service. The second registers five protected endpoints, a controller, JSON model, validation, migration, seed and tests. Each resource starts with `id`, `title` and `done`. The table and path use the snake_case name plus a trailing s. Review the fields, SQL and scopes before migrating. See [Tasks API](../examples/tasks/README.md).

Use a fresh 0.1.0 starter. Keep the `// vena:` markers in the service, handler, access, database and entry point files. Commit custom edits first and run one generator at a time. The first resource enables database-backed startup and requires distinct reader and editor keys.

## Generate individual components

```sh
./bin/vena make controller Book
./bin/vena make model Book
./bin/vena make middleware Audit
./bin/vena make migration CreateBooks
./bin/vena check
```

Generators accept PascalCase ASCII names and refuse to overwrite files. They write to `app/` in a new project or `demo/` in the framework checkout. Standalone controllers, models and middleware need explicit registration. In a starter, migrations register automatically.

| File in a new project | Next step |
| --- | --- |
| `controllers/book.blood` | Declare a route in `services/api.blood` with a public or scoped access rule. Call `BookController.index()` from its implementation in `Handlers`. |
| `models/book.blood` | Edit the fields. Add `Book.schema()` to `specification()` in `main.blood` when exposing the type over HTTP. |
| `middleware/audit.blood` | Implement the hooks. Provide `Audit, vena.Intercept` around the app. |
| `migrations/create_books.blood` | Review the generated SQL and version. Check the matching inverse in `app/database.blood`. Generation never connects to a database. |

## Commands

Each command finds the closest enclosing Vena workspace and uses `app.main` for projects or `demo.main` for the demo. The initial fetch requires network access or a populated Blood package cache.

| Command | Behavior |
| --- | --- |
| `vena migrate` | Apply pending migrations in a generated project using `VENA_DATABASE_URL`. |
| `vena migrate rollback --yes` | Verify and reverse the latest applied migration. This can delete data. |
| `vena db seed` | Run seed queries in a transaction. |
| `vena check` | Fetch locked dependencies and run Blood's type and ownership checks. |
| `vena test` | Run workspace tests, including the starter's loopback HTTP tests. |
| `vena routes` | Print the compiled contract to stdout. Compiler messages go to stderr. |
| `vena openapi` | Write the [OpenAPI 3.1 document](openapi.md) to stdout. |
| `vena dev` | Build and serve on loopback. Watch for edits and restart after successful builds. |
| `vena dev --port 9000 --no-reload` | Build once, run on the chosen port and exit on build failure. |
| `vena build` | Build `.blood/server`. Keep `web/` in the working directory for browser pages. |
| `vena build --release` | Build the optimized executable at the same path. |

Both apps handle `--routes` and `--openapi` before reading settings, connecting to a database or listening. Keep these branches in custom entry points to support the corresponding commands.

## Configuration and logs

Copy `.env.example` to `.env` at the workspace root to customize local settings. The file is optional and ignored by Git. Run a compiled server from that directory. Process variables override file values, including explicit empty strings. The CLI's `--port` takes precedence over both.

| Setting | Default | Accepted values |
| --- | --- | --- |
| `VENA_PORT` | 8080 | 1 through 65535 |
| `VENA_BODY_LIMIT` | 16384 | 1 through 16777216 bytes |
| `VENA_DEBUG` | false | Enable browser-only HTML for GET requests accepting HTML on 404 and 500. Keep off outside development. |
| `VENA_LOG` | false | true, false, 1 or 0 |

Use one UTF-8 `KEY=value` per line. Blank lines and lines beginning with `#` are ignored. Matching single or double quotes preserve surrounding spaces. Values are literal, with no interpolation or shell execution. Invalid or repeated keys stop startup. The demo also reads the [API keys](authentication.md) and [database URL](database.md) this way.

Inside a `std.sys.Host` provider, `vena.configure()` returns the settings and a typed `vena.ServerConfig`. You can validate application settings alongside the server defaults.

```blood
let (settings, config) = vena.configure()?
let region = settings.get("REGION")? ?? "local"
let page_size = settings.number("PAGE_SIZE", 20, 1, 100)?
let previews = settings.flag("PREVIEWS", false)?
```

The outer `vena.RequestLog(config.log_requests)` layer writes method, route pattern, status and elapsed microseconds to stderr when enabled. The JSON field `request_id` matches the `X-Request-ID` response header even when handling errors. IDs are local to the server process. It uses `<unmatched>` for unmatched paths and omits path values, query strings, headers and bodies. Requests rejected by the HTTP parser before dispatch bypass this layer.

## Reload behavior

The watcher polls Blood files under `app/`, `demo/` and `vena/`, plus root Blood files, `package.lock` and `.env`. It skips hidden subdirectories. Restart the CLI after changing exported environment variables.

Requests reach the previous process during compilation. Compile errors leave the watcher active. A successful build stops the old process and launches the replacement, with a possible short gap. In-memory flags and quotas reset. The flags demo rechecks migrations. Generated resources require an explicit `vena migrate`. If the replacement exits, for example on invalid settings or a port conflict, fix the error and restart. Ctrl-C stops the watcher and its server.
