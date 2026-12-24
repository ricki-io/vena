# __PROJECT__

A standalone Blood 0.0.22 API built with Vena. Install Blood and Python 3.9+ on your PATH. From this directory run

```sh
./bin/vena test
./bin/vena routes
./bin/vena dev --port 8080
```

Open http://127.0.0.1:8080/v1/health or run `curl http://127.0.0.1:8080/v1/health`. Edit `app/main.blood` and save to rebuild. A successful build restarts the server and resets in-memory state. A compile error leaves the previous server running. Press Ctrl-C to stop.

## Add a route

Declare the operation on `Api`, implement it in `Handlers`, then add a test in `app/main_tests.blood`. Every operation requires an explicit access rule. The starter denies all scoped requests until you replace `Deny` with an authorizer. Public requests bypass it.

## Build

Run `./bin/vena check` to typecheck and `./bin/vena build --release` to produce `.blood/server`. Run `VENA_PORT=9000 ./.blood/server` to select another loopback port. The first dependency fetch needs network access unless Blood has a warm package cache. Commit the workspace, lockfile, CLI and the `vena/` source snapshot with your app. Updating the original framework checkout does not change this copy.

This starter is for local development. Blood and its cryptography are experimental.

## Interactive reference

Open [the docs](http://127.0.0.1:8080/docs) to send a request to your own running server. The same document is available at `/openapi.json` or offline via `./bin/vena openapi > openapi.json`. Add `vena.Schema` to new JSON structs and include each `Type.schema()` in the models list in `specification()`. For a validated input, register `vena.validated<Type>(Type.schema())`. Retain the `web/` directory and run your binary from the project root to serve the reference UI.
