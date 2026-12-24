# Authentication and rate limits

## Try the demo

Run the [local server](../README.md#run-locally). With no key settings, these public demo credentials work only against the example configuration.

```sh
curl -i http://127.0.0.1:8080/v1/me -H 'X-API-Key: demo-reader'
curl -i http://127.0.0.1:8080/v1/me -H 'Authorization: Bearer demo-editor'
```

The first response is a 200 with the following body.

```json
{"subject":"reader","scopes":["identity.read","flags.history"]}
```

The editor also has `flags.write`. GET on a flag is public. GET on its history needs `flags.history`. PUT and POST preview both need `flags.write`. GET /v1/me needs `identity.read`.

To replace the demo keys, set **both** `VENA_READER_KEY` and `VENA_EDITOR_KEY` in the server environment or [local settings file](cli.md#configuration-and-logs) and restart. Providing only one, setting an empty or malformed value, or assigning the same key twice stops startup. Both variables absent enables the demo credentials. The keyring takes a snapshot at startup and does not reload running processes.

Use exactly one credential header. Vena treats header names and the Bearer scheme case-insensitively. Key values are case-sensitive and accept 1–256 ASCII letters, digits or the characters `-._~`. These are syntax limits. Never use short test strings as real credentials. Duplicate headers, mixed methods and comma-joined values are rejected on protected routes. The registry ignores query parameters and cookies.

## Wire an application

Populate a [keyring](../vena/auth.blood) from application configuration. The demo's `keys` function assigns one or more exact scopes to each subject.

```blood
fn keys(reader: str, editor: str) -> vena.Keyring fails { vena.AuthError } {
    let ring = vena.Keyring.new()
    ring.add(reader, vena.Identity { subject: "reader", scopes: ["identity.read", "flags.history"] })?
    ring.add(editor, vena.Identity { subject: "editor", scopes: ["identity.read", "flags.history", "flags.write"] })?
    ring
}
```

Inside the host entry point, provide the service implementation, generated app and policy, API key resolver, quota, guard and response layers together. The [full demo](../demo/main.blood) also sets a request body limit.

```blood
let (settings, config) = vena.configure()?
let ring = configured_keys(settings)?
let quota = vena.Quota.per_minute(60, 20)?
provide {
    Demo, vena.ApiKeys(move ring), vena.Scoped(move quota),
    vena.Guard(Flags.contract()), Responses,
} {
    http.serve(config.port)?
}
```

The registry stores SHA-256 digests and compares fixed-size bytes with Blood's `std.crypto.ct_eq`. Each lookup scans the configured keys. This approach targets small sets of opaque, high-entropy API keys. The registry is separate from the serializable identity. Request headers, the process environment and temporary buffers can still contain the original credential.

### Read the identity

Declare an operation with `@http.request(request)` and `fails { http.Answered }`. In a layer that needs `vena.Authenticator`, call `vena.identity(request)?`. This looks up the current request again against the immutable registry without spending a second token. No global current user is stored.

The generated policy invokes `vena.Scoped`. It authenticates, checks the exact scope with `Identity.can`, then admits the subject against its quota. A scope named `*` has no special meaning. Replace `vena.Authenticator` to change credential storage. A replacement must resolve a request consistently throughout dispatch. Replacing `vena.Authorizer` replaces **both** the scope check and quota enforcement. A custom authorizer must supply the checks it needs. Applications remain responsible for ownership or tenant checks on individual resources.

## Quota behavior

Vena uses Blood's [keyed token bucket](https://github.com/anomalyco/blood/tree/v0.0.22/pkg/ratelimit) and a monotonic clock. The demo starts each subject with 20 tokens and restores one per second up to 20. The configured 60 per minute is a refill rate, so a full bucket allows a burst. All protected operations share a bucket per subject, including implicit HEAD requests. Multiple keys with the same subject share a budget within the running process, even if they grant different scopes.

| Result | HTTP response | Token spent |
|---|---|---|
| Public route | Handler response | No |
| Missing, invalid or ambiguous credentials | 401 and `WWW-Authenticate: Bearer` | No |
| Valid identity without the scope | 403 | No |
| Bucket empty | 429 and `Retry-After` in whole seconds, rounded up | No |
| All subject slots active when a new one is needed | 503 | No |
| Authorized request admitted | Handler response, including 404 or 422 from the handler | Yes |

The third argument to `Quota.per_minute` caps tracked subjects and defaults to 1024. All three arguments must be positive. At capacity, the limiter prunes fully refilled buckets before refusing a new subject. Denied requests do not postpone refill. The [quota tests](../vena/auth_tests.blood) and [HTTP tests](../demo/auth_tests.blood) check boundaries with controlled timestamps.

## Limits of this prototype

The limiter lives in one process. Restarting clears it and separate replicas have independent budgets. It does not throttle public traffic, failed authentication or parsing before dispatch. The demo uses plain HTTP on loopback with public fallback keys. Blood's [cryptography and TLS are pre-alpha](https://blood-lang.org/). Keep this setup local.

For deployment planning, see [OWASP's REST guidance](https://cheatsheetseries.owasp.org/cheatsheets/REST_Security_Cheat_Sheet.html) on transport security and credential handling, and [RFC 6585 §4](https://www.rfc-editor.org/rfc/rfc6585#section-4) for 429 semantics.
