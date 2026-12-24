# Public Vena website

Run `node site/build.cjs` from the repository root to bundle the site into `dist/worker.mjs`. Run `node --test site/test.mjs` after building to verify the routes. The Worker serves the homepage, framework documentation at `/docs` and the read-only Tasks example at `/examples`. The example contract in `web/tasks-openapi.json` comes from running `./bin/vena openapi` in the configured `examples/tasks` workspace.

Deploy the module to the existing `vena-site` Worker on `vena.tokyocrew.com`. Keep workers.dev and preview URLs disabled. The site does not need a database, credentials or bindings.

To preview the pages locally, run `./bin/vena dev` in the framework checkout. Its own demo reference is at `/reference`. Applications created with `vena new` still serve their own interactive API reference at `/` and `/docs`.
