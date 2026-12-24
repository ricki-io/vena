# __PROJECT__

This is a Vena 0.1.0 project. Install Blood 0.0.22 and Git on PATH. The launcher compiles your CLI on first use.

```sh
./bin/vena test
./bin/vena routes
./bin/vena dev --port 8080
```

Open [the API reference](http://127.0.0.1:8080/docs) or run `curl http://127.0.0.1:8080/v1/health`. Edit `app/controllers/health.blood` to rebuild. A compile error leaves the previous server running. Ctrl-C stops it.

## Add a public route

```sh
./bin/vena make route Hello --public
```

Edit `app/controllers/hello.blood`. Route declarations live in `app/services/api.blood`. Bindings live in `app/controllers/handlers.blood`. Keep the `// vena:` markers for generators. Every operation must declare a scope or public access.

## Add a database resource

```sh
./bin/vena make resource Task --api
./bin/vena test
```

The generator creates five authenticated routes under `/v1/tasks`. Configure `VENA_DATABASE_URL` for a dedicated local PostgreSQL database and set distinct `VENA_READER_KEY` and `VENA_EDITOR_KEY` values before starting the server. Copy `.env.example` to `.env` and edit it locally or export these variables. Process settings override file values. Keep secrets out of Git.

Run `./bin/vena migrate` and optionally `./bin/vena db seed`, then `./bin/vena dev`. See the [Tasks example](https://github.com/ricki-io/vena/tree/v0.1.0/examples/tasks) for requests and database setup.

## Build and inspect

Use `./bin/vena openapi > openapi.json` to export the API description and `./bin/vena build --release` to produce `.blood/server`. Keep `web/` in the working directory. Commit the workspace, lockfile, CLI, web assets and any `vena/` runtime snapshot. Local Git dependencies require access to the named checkout. To share them use an accessible HTTPS URL and full commit ID, then run `blood pkg lock`.

Vena is experimental. Keep this starter on loopback.
