# Vena · a small API framework for Blood

**Declare a route once. Review who can call it alongside the contract.** Vena is an experimental Blood 0.0.22 package and a working feature-flag API.

A flag can be public to read and private to update at exactly the same URL. This is the entire declaration for those two operations inside the demo's `Flags` service.

```blood
@http.get(path: "/flags/{key}", public: true)
fn read(key: str) -> Flag fails { std.NotFound }

@http.put(path: "/flags/{key}")
@http.body(change)
fn update(key: str, change: Change) -> Flag fails { std.NotFound }
```

[Blood HTTP](https://github.com/anomalyco/blood/tree/v0.0.22/pkg/http) derives routing, JSON binding, a typed client and contract metadata from `@derive(http.Api)`. Vena uses that metadata to apply a policy before the generated handler decodes the JSON. Removing `public: true` puts a route behind the policy. The inventory test makes the change visible in code review.

## Run locally

Install [Blood 0.0.22](https://github.com/anomalyco/blood/releases/tag/v0.0.22) and its platform prerequisites from the [setup guide](https://github.com/anomalyco/blood#get-started). From the folder containing `workspace.blood`, run

```sh
blood pkg fetch
blood check
blood test
blood run demo.main
```

The first fetch uses GitHub. The workspace pins the compiler and `package.lock` pins the dependencies. The server binds to 127.0.0.1 on port 8080. Stop it with Ctrl-C.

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

## How to build another API

1. Copy the [demo package](demo/package.blood) into a new workspace member. Change its name, entry and namespace. Keep the dependencies on `vena` and `http`.
2. Declare a service with `@derive(http.Api)`. Use typed parameters, return values and `fails`. Implement that service in a layer. In the demo, [Memory](demo/main.blood) stores the transitions under a mutex.
3. Implement [vena.Policy](vena/vena.blood). Return `.Allow` to dispatch, `.Challenge` to request a bearer credential or `.Forbid` to deny access. Use the matched endpoint and request to decide. A policy can use Blood effects to access other services.
4. Compose the layers in order. Always pass the contract from the same service as the generated app.

```blood
provide { std.sys.Host, Memory, Flags.App, DemoPolicy, vena.Guard(Flags.contract()) } {
    http.serve(8080)?
}
```

5. Test through the same stack. The [test suite](demo/main_tests.blood) uses `http.Call.Loopback` for the generated client and `http.call_req` for raw requests. Each test gets a fresh store. Pin the output of `vena.inventory(Flags.contract())` to review additions, access changes, methods, templates, operation names and success statuses.

## Request lifecycle

| Stage | Owner | Behavior |
|---|---|---|
| Parse and match | Blood | Reads the request and identifies the route and template. |
| Check metadata | Vena | Uses the route ID to index the contract. Checks the template and method, including implicit HEAD for GET. Missing or inconsistent route data returns 500. |
| Decide access | Vena and the app | Explicitly public routes skip the policy. All other matched operations require a decision. A challenge adds `WWW-Authenticate: Bearer`. |
| Decode and execute | Blood and the app | The generated adapter binds input, calls the service and maps declared errors. Invalid JSON reaches 422 only after access is granted. |

Vena uses `application/problem+json` for its own errors, including unmatched routes (404) and unsupported methods (405 with `Allow`). It passes through handler responses. Transport errors may occur before Vena runs.

## Boundaries and next steps

- **Local prototype only.** Demo tokens are public strings. The store is volatile and history grows without a bound. The guard runs after transport buffering. [Blood is pre-alpha](https://blood-lang.org/) and its TLS and cryptography are unaudited.
- **Supported scope.** Use a standalone generated app with its own unmodified contract. The guard relies on the route ordering in 0.0.22. A different contract with identical methods and paths but altered access flags cannot be detected. The inventory is a review aid and excludes payload schemas and policy logic.
- **Next design milestone.** Generate the app and guard together so they cannot be paired with different contracts. Add a request-scoped identity service, then use the same contract to describe authorization and errors in OpenAPI. Test each addition against a second independent API before expanding the public interface.
