# The Vena CLI

Use `./bin/vena` from the framework checkout or a generated project. To run `vena` from anywhere, add the checkout's `bin` directory to your shell's PATH for the current session.

```sh
export PATH="$PWD/bin:$PATH"
vena --help
```

The CLI uses Python 3.9+ and the standard library on macOS and Linux. It looks for the Blood compiler in `BLOOD_BIN` (an executable path), on PATH, in the CLI checkout's `.blood/toolchain/bin`, then in `~/.blood/bin`. Use Blood 0.0.22, the version pinned in the workspace. If you have a checkout-local compiler, add it to PATH before switching directories so the generated CLI can use it too.

```sh
export PATH="$PWD/.blood/toolchain/bin:$PATH"
```

## Commands

| Command | Behavior |
| --- | --- |
| `vena new ../books-api` | Create an independent API in a new folder. Available from the framework CLI. |
| `vena check` | Fetch locked dependencies and run Blood's type and ownership checks. |
| `vena test` | Run workspace tests, including the starter's loopback HTTP tests. |
| `vena routes` | Build and print the compiled contract to stdout. Compiler messages go to stderr. |
| `vena openapi` | Write the [OpenAPI 3.1 document](openapi.md) to stdout. |
| `vena dev` | Build and serve on loopback. Watch for edits and restart after successful builds. |
| `vena dev --port 9000 --no-reload` | Build once, run on the chosen port and exit on build failure. |
| `vena build` | Build `.blood/server`. Keep `web/` in the working directory for browser pages. |
| `vena build --release` | Build the optimized executable at the same path. |

## From a new directory to a response

```sh
vena new ../books-api
cd ../books-api
vena routes
# public GET /v1/health -> health (200)
vena dev --port 9000
```

In a second terminal run `curl http://127.0.0.1:9000/v1/health`. Expect `{"service":"books-api","status":"ok"}`. Edit the status in `app/main.blood`, save and repeat the request after the rebuild. Update `app/main_tests.blood` to match intentional changes.

The parent directory must exist. Choose a new folder name that starts with an ASCII letter and contains up to 63 letters, digits, underscores or hyphens. The generator refuses existing paths. It copies Vena's runtime sources into `vena/` and includes its own lockfile without the demo's PostgreSQL dependencies. New projects do not track later changes in the framework checkout. Review and update the snapshot and dependency manifests together when upgrading.

## Development behavior

- Commands find the nearest parent `workspace.blood` and use `app.main` for generated projects or `demo.main` for the framework checkout. Keep those entry points when editing the examples. The first dependency fetch needs network access or a populated Blood package cache.
- Both apps accept `--routes` before reading settings or starting the listener. They print `vena.inventory` from the same generated contract that the guard uses. Keep that branch in custom entry points to support `vena routes`.
- The `--openapi` branch exports the reference before normal server startup. Visit `/docs` on a running project to try the same operations.
- Port selection uses `--port`, then `VENA_PORT`, then 8080. Values must be between 1 and 65535. Stop an existing listener or choose a free port.
- The watcher polls the app, demo and framework source directories, `workspace.blood` and `package.lock`. It ignores hidden subdirectories. Changes to exported environment variables require restarting the CLI.
- While a new executable compiles, requests still reach the previous process. On success Vena stops that process and launches the replacement. There can be a short gap between them. In-memory flags and quotas reset. The demo reruns its database migration check if PostgreSQL is configured.
- Compile errors leave the watcher active. A server that exits after a successful build stops the CLI, including on invalid startup settings or a port conflict. Inspect the error, correct the settings and restart. Ctrl-C stops the watcher and its server.
