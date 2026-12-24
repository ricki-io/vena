# Vena · a small API framework for Blood

**Declare a route once. Review who can call it alongside the contract.** Vena is an experimental Blood 0.0.22 package and a working feature-flag API.

A flag can be public to read and private to update at exactly the same URL. The [demo](demo/main.blood) declares its access rules on the service.

```blood
@derive(http.Api, vena.Access)
@http.api(prefix: "/v1", summary: "Feature flags")
pub service Flags {
    /// Read the current value of a flag.
    @http.get(path: "/flags/{key}", public: true)
    fn read(key: str) -> Flag fails { std.NotFound }

    /// Set a flag and record changes.
    @http.put(path: "/flags/{key}")
    @http.body(change)
    @vena.auth(scope: "flags.write")
    fn update(key: str, change: Change) -> Flag fails { std.NotFound }

    /// Read a flag's value history, oldest first.
    @http.get(path: "/flags/{key}/history")
    @vena.auth(scope: "flags.history")
    fn history(key: str) -> Vec<Flag> fails { std.NotFound }
}
```

[Blood HTTP](https://github.com/anomalyco/blood/tree/v0.0.22/pkg/http) generates the routes, client and contract. Vena generates `Flags.Policy`. The app decides which credentials grant each scope. With both derives, forgetting a rule or combining a public route with a required scope fails compilation. See the [architecture and API guide](docs/architecture.md) for the wiring and its limits.

## Run locally

Install [Blood 0.0.22](https://github.com/anomalyco/blood/releases/tag/v0.0.22) and its platform prerequisites from the [setup guide](https://github.com/anomalyco/blood#get-started). From the folder containing `workspace.blood`, run

```sh
sh scripts/check.sh
./.blood/flags
```

The check script fetches dependencies, checks the workspace, runs the tests, builds the demo and verifies six invalid declarations. The first fetch uses GitHub. The workspace pins the compiler and `package.lock` pins the dependencies. The server binds to 127.0.0.1 on port 8080. Stop it with Ctrl-C.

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
| GET /v1/flags/beta | 200 | 200 | 200 |
| PUT /v1/flags/beta with valid JSON | 401 | 403 | 200 |
| GET /v1/flags/beta/history | 401 | 200 | 200 |

## Build your own API

1. Copy the [demo package](demo/package.blood) into a workspace member. Change its name, entry point and namespace, then register it in `workspace.blood`.
2. Derive `http.Api` and `vena.Access`. Mark each operation with either `public: true` or `@vena.auth(scope: "...")`. Implement the service in a layer.
3. Implement `vena.Authorizer` to decide which scopes the caller may use. Wire the generated policy and the matching contract into the guard. Use the same layers in tests.

```blood
bundle Demo = { Memory, Flags.App, DemoAuth, Flags.Policy }
bundle Responses = { vena.Problems, NoCache, vena.Intercept }

pub fn main() fails { std.sys.IoError, http.RouteConflict } {
    provide { std.sys.Host, Demo, vena.Guard(Flags.contract()), Responses } {
        http.serve(8080)?
    }
}
```

The [full demo](demo/main.blood) also sets a 16 KiB request body limit. The [integration tests](demo/main_tests.blood) use Blood's loopback client and raw requests. The [middleware tests](vena/middleware_tests.blood) show early returns and error handling.

## Local development only

The demo accepts public test tokens and stores unbounded history in memory. It binds to loopback. [Blood is pre-alpha](https://blood-lang.org/) and its TLS and cryptography are unaudited. Vena currently supports standalone services. Keep the generated app, policy and contract together.
