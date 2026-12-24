import assert from 'node:assert/strict';
import test from 'node:test';
import worker from '../dist/worker.mjs';

const request = (path, method = 'GET') => worker.fetch(new Request('https://vena.tokyocrew.com' + path, { method }));

test('the homepage introduces the starter and distinguishes docs from examples', async () => {
  const page = await (await request('/')).text();
  assert.match(page, /href="\/docs"/);
  assert.match(page, /href="\/examples"/);
  assert.match(page, /\/v1\/health/);
  assert.doesNotMatch(page, /\/v1\/(tasks|flags)/);
  assert.deepEqual(await (await request('/health-example.json')).json(), {service:'my-api',status:'ok'});
});

test('docs serve the framework guide and preserve old chapter links', async () => {
  const docs = await (await request('/docs')).text();
  for (const id of ['start','routing','controllers','middleware','authentication','validation','database','openapi','testing','deployment','cli']) {
    assert.ok(docs.includes('<article id="' + id + '">'), id);
  }
  assert.equal((await request('/guide')).headers.get('location'), '/docs');
  assert.equal((await request('/docs.html')).headers.get('location'), '/docs');
});

test('Tasks has a separate read-only example and contract', async () => {
  const examples = await (await request('/examples')).text();
  assert.match(examples, /Tasks API/);
  const spec = await (await request('/examples/tasks/openapi.json')).json();
  assert.equal(spec.info.title, 'Tasks API');
  assert.equal(spec.paths['/v1/tasks/{id}'].get.operationId, 'show_task');
  assert.equal((await request('/examples', 'POST')).status, 405);
  assert.equal((await request('/reference')).status, 404);
});
