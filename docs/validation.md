# Validating requests in Vena

Use `@derive(std.Json, vena.Validate)` for a typed JSON request. Blood decodes the JSON. Vena generates a pure `Validate.collect` implementation from the field rules. **Call the validator explicitly before reading or writing application state.** Deriving the trait alone does not run validation.

## Try the rollout preview

Run the [demo](../README.md#run-locally), then send a preview with a one-character audience and a large rollout.

```sh
curl -i http://127.0.0.1:8080/v1/flags/beta/preview \
  -H 'Authorization: Bearer demo-editor' \
  --json '{"audience":"Q","percent":75}'
```

The HTTP 422 response uses `application/problem+json`. A generated field rule and an application rule report their errors together.

```json
{
  "title": "Validation failed",
  "status": 422,
  "errors": [
    {"field":"audience","code":"min_len","message":"Minimum length is 2."},
    {"field":"confirmed","code":"confirmation_required","message":"Confirm rollouts above 50%."}
  ]
}
```

Use `field` and `code` for client logic. Each field can have multiple errors. Generated errors follow struct declaration order. Custom errors follow in the order added. Messages are intended for people.

Try again with `{"audience":"QA","percent":75,"confirmed":true}`. The server returns 200 with the proposed key, audience and percentage. Neither request changes the flag or its history.

## Declare rules

```blood
@derive(std.Json, vena.Validate)
pub struct Rollout {
    @vena.Validate(required: true, min_len: 2, max_len: 40)
    audience: str = "",
    @vena.Validate(required: true, min: 1, max: 100)
    percent: Option<i64>,
    confirmed: bool = false,
}
```

| Attribute | Applies to | Meaning |
|---|---|---|
| `required: true` | `str`, `Option<T>` | Reject blank strings and missing or null options. Present `false` and `0` count as values. |
| `min_len`, `max_len` | `str`, `Option<str>` | Inclusive lengths in Unicode scalar values. Whitespace counts. |
| `min`, `max` | Signed and unsigned integer fields, including optional integers | Inclusive bounds. Literals must fit both the field type and the compiler's signed 64-bit attribute format. |
| `name` | Annotated fields | Set the field name used by clients. Match any `@std.Json(rename: "...")` explicitly. |

The five rule names are also their error codes. Missing optional fields skip the other rules. A blank required string yields a single `required` error. Vena uses Blood's `trim()` for this check and leaves the original string unchanged. It does not recursively validate collections or nested objects.

Use `Option<T>` for a field whose absence should produce an aggregated error. For a string, a default of `""` also handles a missing key, but explicit JSON null still fails decoding. If a non-optional field has no default, Blood rejects a missing key before the handler runs.

## Run checks in the handler

Declare `fails { http.Answered }` on the service operation and its implementation. Use `vena.validate(plan)?` to apply only the generated rules. To include application rules, collect a report and finish it once.

```blood
fn check_confirmation(plan: Rollout, mut issues: vena.Errors) {
    let percent = plan.percent ?? return
    if percent > 50 && percent <= 100 && !plan.confirmed {
        issues.add("confirmed", "confirmation_required", "Confirm rollouts above 50%.")
    }
}

fn check_plan(plan: Rollout) fails { http.Answered } {
    let issues = vena.errors(plan)
    check_confirmation(plan, mut issues)
    issues.finish()?
}
```

`issues.finish()?` consumes the report. An empty report succeeds. Otherwise the generated HTTP handler returns the 422 problem. For a non-HTTP caller, inspect `issues.items` directly. For custom checks alone, start from `vena.Errors {}`. Custom messages are returned verbatim, so keep submitted values and internal details out of them.

## Error order

1. The transport applies body limits. By default the demo rejects bodies over 16 KiB with 413. Adjust `VENA_BODY_LIMIT` in [server settings](cli.md#configuration-and-logs).
2. The guard checks access. The preview requires `flags.write`. Missing credentials yield 401 and the reader key yields 403. The [quota](authentication.md) can return 429 before decoding.
3. Malformed JSON or an incompatible type produces Blood's `http.JsonBodyProblem` with 422. It reports the first decoding failure and may include `field`, `at`, `expected` and `found`.
4. A decoded request reaches the explicit validation call. Rule failures produce `vena.ValidationProblem` with an `errors` array. The Phase 1 response layer preserves both 422 formats.
5. The demo looks up the flag only after successful validation. An unknown key yields 404.

The [runtime tests](../vena/validation_tests.blood), [HTTP tests](../demo/main_tests.blood) and [compile-error checks](../scripts/check-declarations.sh) run together with `sh scripts/check.sh`.
