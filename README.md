# Vena · a small API framework for Blood

Vena is an experimental API framework for Blood 0.0.22. Define typed routes and access rules together, then generate an interactive OpenAPI reference from those declarations.

[Framework documentation](https://vena.tokyocrew.com/docs) · [Examples](https://vena.tokyocrew.com/examples) · [Release packages](https://github.com/ricki-io/vena/releases/tag/v0.1.0) · [Tasks example](examples/tasks/README.md) · [Run the landing page](#run-the-demo) · [Interactive docs and OpenAPI](docs/openapi.md) · [CLI guide](docs/cli.md)

## Install Vena 0.1.0

Install [Blood 0.0.22](https://github.com/anomalyco/blood/releases/tag/v0.0.22) with its [platform prerequisites](https://github.com/anomalyco/blood#get-started) and Git. On macOS or Linux, install from a source checkout with Blood on PATH.

```sh
git clone --branch v0.1.0 https://github.com/ricki-io/vena.git
(cd vena && sh install.sh)
export PATH="$HOME/.local/bin:$PATH"
vena --version
```

You can also unpack a [native release](https://github.com/ricki-io/vena/releases/tag/v0.1.0) and run `sh install.sh` from its directory. Set an absolute `PREFIX` to change the installation directory. The native CLI still uses Blood to compile your app. To work directly from a checkout, use `./bin/vena`.

## Create an API

```sh
vena new books-api
cd books-api
vena make route Hello --public
vena test
vena dev
```

Open [the interactive reference](http://127.0.0.1:8080/docs) and send a GET to [the health endpoint](http://127.0.0.1:8080/v1/health). Edit `app/controllers/health.blood` and save to rebuild and restart. A failed build keeps the last working server running. Press Ctrl-C to stop.

From a Git checkout, the starter pins Vena to the current commit using the local repository path. Use `--vendor` for a portable snapshot or `--git URL COMMIT` for a shared HTTPS repository. Extracted source archives default to a snapshot.

## Generate a CRUD resource

```sh
vena make resource Task --api
vena test
vena routes
```

The generator registers a controller, typed model, validated input, access scopes, five routes, OpenAPI schemas, migration, seed and tests. Set `VENA_DATABASE_URL` to a dedicated local PostgreSQL database and set distinct `VENA_READER_KEY` and `VENA_EDITOR_KEY`. Then run `vena migrate`, `vena db seed` and `vena dev`. Follow the [Tasks API walkthrough](examples/tasks/README.md) for all five operations.

## Generate individual components

```sh
./bin/vena make controller Book
./bin/vena make model Book
./bin/vena make middleware Audit
./bin/vena make migration CreateBooks
./bin/vena check
```

For a standalone controller, register the route in `app/services/api.blood`. The [CLI guide](docs/cli.md) explains how to wire each generated file. Copy `.env.example` to `.env` for local settings and request logging. Process variables take precedence.

## The feature-flag demo

A flag can be public to read and private to update at exactly the same URL. The [demo](demo/main.blood) declares its access rules on the service.

```blood
@derive(http.Api, vena.Access)
@http.api(prefix: "/v1", summary: "Feature flags")
pub service Flags {
    /// Read the current value of a flag.
    @http.get(path: "/flags/{key}", public: true)
    fn read(key: str) -> Flag fails { std.NotFound, http.Answered }

    /// Set a flag and record changes.
    @http.put(path: "/flags/{key}")
    @http.body(change)
    @vena.auth(scope: "flags.write")
    fn update(key: str, change: Change) -> Flag fails { std.NotFound, http.Answered }

    /// Read a flag's value history, oldest first.
    @http.get(path: "/flags/{key}/history")
    @vena.auth(scope: "flags.history")
    fn history(key: str) -> Vec<Flag> fails { std.NotFound, http.Answered }

    /// Check a proposed rollout without changing the flag.
    @http.post(path: "/flags/{key}/preview")
    @http.body(plan)
    @vena.auth(scope: "flags.write")
    fn preview(key: str, plan: Rollout) -> Preview fails { std.NotFound, http.Answered }

    /// Inspect the authenticated subject and its grants.
    @http.get(path: "/me")
    @http.request(request)
    @vena.auth(scope: "identity.read")
    fn me(request: http.Request) -> vena.Identity fails { http.Answered }
}
```

[Blood HTTP](https://github.com/anomalyco/blood/tree/v0.0.22/pkg/http) generates the routes, client and contract. Vena generates `Flags.Policy`. The app decides which credentials grant each scope. With both derives, forgetting a rule or combining a public route with a required scope fails compilation. See the [architecture and API guide](docs/architecture.md) for the wiring and its limits.

## Run the demo

From the framework checkout, inspect the routes and start the development server.

```sh
./bin/vena routes
./bin/vena dev
```

The [framework documentation](http://127.0.0.1:8080/docs) covers installation through deployment. The [Examples page](http://127.0.0.1:8080/examples) shows the Tasks API with read-only requests and responses. The [local demo reference](http://127.0.0.1:8080/reference) lets you edit requests and inspect real responses. Export the same document without starting a server using `./bin/vena openapi > openapi.json`.

The first dependency fetch uses GitHub. The demo binds to loopback on port 8080 by default. To persist changes across restarts, set `VENA_DATABASE_URL` to a **dedicated local PostgreSQL database** before starting the demo. Startup applies migrations automatically. See [PostgreSQL and the query builder](docs/database.md) for setup, transactions and a disposable integration test.

In another terminal, try a public read, a denied write, a successful write and a history query.

```sh
flag=http://127.0.0.1:8080/v1/flags/beta
curl -i "$flag"
curl -i -X PUT --json '{"enabled":true}' "$flag"
curl -i -X PUT -H 'Authorization: Bearer demo-editor' --json '{"enabled":true}' "$flag"
curl -i -H 'Authorization: Bearer demo-reader' "$flag/history"
```

Expect 200, 401, 200 and 200. The history starts with `false` and ends with `true`. Repeating the same update leaves the history unchanged. Restarting resets it. Only the key `beta` exists.

| Route | Anonymous | demo-reader | demo-editor |
|---|---:|---:|---:|
| GET /v1/me | 401 | 200 | 200 |
| GET /v1/flags/beta | 200 | 200 | 200 |
| PUT /v1/flags/beta with valid JSON | 401 | 403 | 200 |
| GET /v1/flags/beta/history | 401 | 200 | 200 |
| POST /v1/flags/beta/preview with a valid rollout | 401 | 403 | 200 |

## Identify the caller

```sh
curl -i http://127.0.0.1:8080/v1/me -H 'X-API-Key: demo-reader'
```

Choose one of `X-API-Key` or `Authorization: Bearer`. Both use the same registry. The demo grants 20 immediate requests per subject and refills one token per second. A 429 includes `Retry-After`. The [authentication guide](docs/authentication.md) explains scope checks, key configuration and quota limits.

## Validate a rollout

```sh
curl -i -H 'Authorization: Bearer demo-editor' \
  --json '{"audience":"Q","percent":75}' "$flag/preview"
```

This returns 422 with separate errors for the short audience and missing confirmation. Use `{"audience":"QA","percent":75,"confirmed":true}` for a successful preview. See the [validation guide](docs/validation.md) for field rules, custom checks and the response format.

## Wire Vena into an existing workspace

1. Copy the [demo package](demo/package.blood) into a workspace member. Change its name, entry point and namespace, then register it in `workspace.blood`.
2. Derive `http.Api` and `vena.Access`. Mark each operation with either `public: true` or `@vena.auth(scope: "...")`. Implement the service in a layer.
3. Provide `vena.ApiKeys` and `vena.Scoped` to enforce scopes and a per-subject quota. Wire the generated policy and the matching contract into the guard. Use the same layers in tests.
4. Derive `vena.Validate` for request types and call `vena.validate(input)?` or `vena.errors(input)` in the handler before changing state.

```blood
bundle Api = { Handlers, Flags.App, Flags.Policy }
bundle Demo = { Memory, Api }
bundle Responses = { vena.Problems, NoCache, vena.Intercept }

provide { std.sys.Host } {
    let (settings, config) = vena.configure()?
    let port = config.port
    let ring = configured_keys(settings)?
    let quota = vena.Quota.per_minute(60, 20)?
    provide {
        Demo, vena.ApiKeys(move ring), vena.Scoped(move quota),
        vena.Guard(Flags.contract()), Responses, vena.RequestLog(config.log_requests),
    } {
        std.sys.Stdio.eprintln(vena.inventory(Flags.contract()))
        std.sys.Stdio.eprintln("http://127.0.0.1:$port/v1/flags/beta")
        let options = http.ServeOptions { config: http.Config { max_body: config.max_body } }
        http.serve_with(port, options, { _ => .Continue })?
    }
}
```

The [full demo](demo/main.blood) defaults to a 16 KiB request body limit. The [integration tests](demo/main_tests.blood) use Blood's loopback client and raw requests. The [middleware tests](vena/middleware_tests.blood) show early returns and error handling.

## Verify this checkout

```sh
sh scripts/check.sh
sh scripts/check-cli.sh
sh scripts/check-postgres.sh
```

The integration scripts use curl. The first command checks and tests both Blood workspaces, builds `.blood/flags` and verifies compile-time errors. The CLI test creates a temporary API and exercises the real compiler and server. The last test needs [PostgreSQL server tools](docs/database.md#run-the-postgresql-test).

## Local development only

When both `VENA_READER_KEY` and `VENA_EDITOR_KEY` are absent, the demo accepts public test tokens. The demo uses loopback HTTP. History is unbounded in both storage modes. [Blood is pre-alpha](https://blood-lang.org/) and its TLS and cryptography are unaudited. Vena currently supports standalone services. Keep the generated app, policy and contract together.
