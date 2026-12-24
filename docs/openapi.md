# OpenAPI and the interactive reference

Start the demo from the Vena workspace root with `./bin/vena dev`. The [landing page](http://127.0.0.1:8080/) shows a read-only [Tasks API](../examples/tasks/README.md) example. Its documentation links open the public Tasks reference. The [local demo reference](http://127.0.0.1:8080/docs) reads [the current OpenAPI document](http://127.0.0.1:8080/openapi.json) from that same server. New projects show their own reference at both `/` and `/docs`.

## Try the demo

1. Open [Read](http://127.0.0.1:8080/docs#read) and send the request with `beta`. The response shows the flag's current value. Try an unknown key to see a 404.
2. Open [Preview](http://127.0.0.1:8080/docs#preview). With the default local keys, enter `demo-editor` as a bearer token. Set `percent` to 90 and leave `confirmed` false. Send the request to see a 422 validation problem. Set `confirmed` to true and resend for a 200. Preview leaves the flag unchanged.
3. Switch to [Update](http://127.0.0.1:8080/docs#update) only if you intend to change the flag. Requests run directly against your server and can persist data when PostgreSQL is configured.

The page keeps the credential in its input while you switch operations. It sends credentials on protected requests only. Clear the field or reload to remove it. With custom settings use the keys you configured. The demo credentials work only with the [default settings](authentication.md).

## Export a document

```sh
./bin/vena openapi > openapi.json
```

The CLI compiles the service and runs its `--openapi` branch. This works without a running server, demo credentials, or database. Compiler diagnostics go to stderr. The browser's **OpenAPI JSON** button downloads the served version. Both use the same [OpenAPI 3.1](https://spec.openapis.org/oas/v3.1.0.html) renderer.

## Describe your service

Add `vena.Schema` to serializable structs and register each model once, including nested types. For a request with `vena.Validate`, use `vena.validated<T>(T.schema())` to include required flags, integer bounds, and text length limits. Add field comments for rules that involve more than one field.

```blood
@derive(std.Json, vena.Schema)
pub struct Health { service: str, status: str }

fn specification() -> str {
    let models = [Health.schema()]
    vena.openapi(Api.contract(), "0.1.0", models, |name: str| -> str { Api.scope(name) })
}
```

The version argument identifies your API. The service summary supplies the title. The generated `Api.scope` lookup shares the scope declarations used by the guard. Protected operations include both bearer and `X-API-Key` alternatives plus the exact `x-vena-scope`. Custom authorizers with different authentication methods need a corresponding change to the security schemes.

Provide `vena.Reference(specification(), false)` immediately outside `vena.Guard(Api.contract())`. See [the starter](../templates/starter/app/main.blood) for the full program. The layer needs `std.sys.Fs`. It only handles otherwise unmatched GET and HEAD requests for a fixed set of public paths. Existing operations retain priority. The second argument selects the framework landing page when true. To keep the docs private, omit the layer and use the CLI export.

Keep the `web/` directory and its font licenses alongside the workspace. Run the server from that directory's parent. HTML, scripts, styles and fonts are read from disk on request. Reload your browser after editing those files. API operations, the JSON endpoint and the CLI export work without web assets.

## Coverage

- Generated JSON models cover simple structs with field names matching their JSON keys, scalar values, vectors, optional fields and registered nested models. Unregistered types keep a title. Use explicit DTOs for custom codecs, renamed or flattened fields and tagged unions.
- Standard operations include path, query, header and cookie bindings, request content and the declared success status. The renderer includes common framework errors and declared `NotFound` failures. Custom handler errors and arbitrary business rules can require extra documentation.
- The interactive client targets JSON APIs. Cookies are browser-managed. Raw uploads, streaming, complex query serialization and nonstandard HTTP methods are outside the starter's supported workflow. Only one body representation is described per operation.
