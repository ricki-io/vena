// Render only text from the spec and from API responses.
const el = id => document.getElementById(id);
const operations = [];
let spec, active, controller, inputs, media;
const format = value => JSON.stringify(value, null, 2);
const verbs = ['get','put','post','patch','delete','options','head','trace'];
function badge(node, verb) {
  node.dataset.verb = verb;
  node.textContent = verb;
  node.className = 'method';
}
function resolve(schema) {
  if (!schema) return {};
  if (schema.$ref) return spec.components.schemas[schema.$ref.split('/').pop()] || {};
  return schema.anyOf?.[0] || schema;
}
function sample(schema, name, depth=0) {
  if (depth > 6) return null;
  const s = resolve(schema);
  if (s.example !== undefined) return s.example;
  if (s.default !== undefined) return s.default;
  if (s.enum) return s.enum[0];
  if (s.type === 'boolean') return false;
  if (s.type === 'integer' || s.type === 'number') return s.minimum ?? 1;
  if (s.type === 'array') return [sample(s.items,name,depth+1)];
  if (s.type === 'object') {
    return Object.fromEntries(Object.entries(s.properties || {}).map(
      ([key,value]) => [key, sample(value,key,depth+1)]));
  }
  if (spec.info.title === 'Feature flags') {
    if (name === 'key') return 'beta';
    if (name === 'audience') return 'staff';
  }
  return 'example';
}
function showLive(show) {
  el('live-pane').hidden = !show;
  el('schema-pane').hidden = show;
  el('schema-tab').setAttribute('aria-pressed',String(!show));
  el('live-tab').setAttribute('aria-pressed',String(show));
}
function schema() {
  const response = active.op.responses[el('codes').value];
  const entry = Object.values(response.content || {})[0];
  const shape = resolve(entry?.schema);
  const expanded = shape.items ? {...shape,items:resolve(shape.items)} : shape;
  el('shape').textContent = entry ? format(expanded) : response.description;
}
function showFields(body) {
  const shape = resolve(body);
  el('fields').replaceChildren();
  for (const [name, field] of Object.entries(shape.properties || {})) {
    const row = document.createElement('p');
    const details = [name, resolve(field).type, shape.required?.includes(name) ? 'required' : 'optional'];
    if (field.minLength != null) details.push('min length ' + field.minLength);
    if (field.maxLength != null) details.push('max length ' + field.maxLength);
    if (field.minimum != null) details.push('min ' + field.minimum);
    if (field.maximum != null) details.push('max ' + field.maximum);
    if (field.description) details.push(field.description);
    row.textContent = details.filter(Boolean).join(' · ');
    el('fields').append(row);
  }
}
function selectOperation() {
  controller?.abort();
  active = operations.find(({op})=>encodeURIComponent(op.operationId) === location.hash.slice(1)) || operations[0];
  const {op, path, verb} = active;
  for (const item of el('endpoints').children) {
    if(item.hash === '#' + encodeURIComponent(op.operationId)) item.setAttribute('aria-current','page');
    else item.removeAttribute('aria-current');
  }
  el('picker').value = op.operationId;
  el('operation').textContent = op.operationId;
  el('summary').textContent = (op.summary || op.operationId).replace(/\.$/,'');
  el('path').textContent = path;
  badge(el('method'),verb);
  el('inputs').replaceChildren();
  inputs = (op.parameters || []).map((p,i)=>{
    const label = document.createElement('label');
    const tag = document.createElement('code');
    label.htmlFor = 'param'+i;
    label.textContent = p.name;
    tag.textContent = [p.in,resolve(p.schema).type,p.required?'required':'optional'].filter(Boolean).join(' · ');
    label.append(tag);
    const input = document.createElement('input');
    input.id = label.htmlFor;
    input.required = p.required;
    input.autocomplete = 'off';
    if (p.required) input.value = sample(p.schema,p.name);
    if (p.in === 'cookie') {
      input.disabled = true;
      input.value = '';
      input.placeholder = 'Managed by your browser';
    }
    el('inputs').append(label,input);
    return {p,input};
  });
  const protectedRoute = !!op.security?.length;
  el('auth').hidden = !protectedRoute;
  el('scope').textContent = op['x-vena-scope'] || '';
  el('hint').hidden = spec.info.title !== 'Feature flags';
  el('warning').hidden = ['GET','HEAD','OPTIONS'].includes(verb);
  el('warning').textContent = 'Sends a live ' + verb + ' request to this server.';
  const content = op.requestBody?.content;
  media = content && Object.keys(content)[0];
  el('body').hidden = !media;
  if (media) {
    el('media').textContent = media;
    const def = content[media].schema;
    const example = sample(def);
    el('payload').value = media === 'application/json' ? format(example)
      : media === 'application/x-www-form-urlencoded' ? new URLSearchParams(example).toString() : '';
    showFields(def);
  }
  if (!inputs.length && !media && !protectedRoute) el('inputs').textContent = 'No parameters required.';
  el('codes').replaceChildren();
  for(const [code,res] of Object.entries(op.responses)) {
    el('codes').add(new Option(code+' · '+res.description,code));
  }
  schema();
  showLive(false);
  el('send').disabled = verb === 'TRACE';
  el('feedback').textContent = verb === 'TRACE' ? 'Browsers cannot send TRACE requests.' : '';
  el('output').textContent = 'Send a request to see the response.';
  el('http-status').hidden = true;
  el('detail').hidden = false;
}
async function send(event) {
  event.preventDefault();
  const {op,verb} = active;
  const request = new AbortController();
  controller = request;
  el('feedback').textContent = '';
  el('feedback').setAttribute('role','status');
  el('send').disabled = true;
  try {
    let path = active.path;
    const params = new URLSearchParams();
    const headers = new Headers();
    for(const {p,input} of inputs) {
      const value = input.value;
      if (!value || input.disabled) continue;
      if(p.in === 'path') {
        if(value === '.' || value === '..') throw Error('Enter a valid path segment.');
        path = path.replace('{'+p.name+'}',encodeURIComponent(value));
      }
      if(p.in === 'query') params.append(p.name,value);
      if(p.in === 'header') headers.set(p.name,value);
    }
    const url = new URL(path,location.origin);
    if(url.origin !== location.origin) throw Error('Only same-origin requests are supported.');
    url.search = params.toString();
    if(op.security?.length && el('token').value) {
      const key = el('token').value.trim();
      if(el('scheme').value === 'Bearer') headers.set('Authorization','Bearer '+key);
      else headers.set('X-API-Key',key);
    }
    const options = {method:verb,headers,signal:request.signal,redirect:'error',cache:'no-store'};
    if(media) {
      headers.set('Content-Type',media);
      options.body = el('payload').value;
      if (media === 'application/json') {
        try { JSON.parse(options.body); } catch { throw Error('Check the request body. It must be valid JSON.'); }
      }
    }
    showLive(true);
    el('http-status').hidden = true;
    el('output').textContent = 'Sending…';
    const start = performance.now();
    const response = await fetch(url,options);
    const body = await response.text();
    if (request.signal.aborted) return;
    let result = body || '(empty body)';
    if (body && response.headers.get('Content-Type')?.includes('json')) {
      try { result = format(JSON.parse(body)); } catch { /* Show the original response. */ }
    }
    el('output').textContent = result;
    el('http-status').hidden = false;
    el('http-status').classList.toggle('bad',!response.ok);
    el('http-status').textContent = response.status+' '+response.statusText+' · '+Math.ceil(performance.now()-start)+' ms';
    el('feedback').textContent = 'Received HTTP '+response.status;
  } catch (error) {
    if(request.signal.aborted) return;
    el('feedback').setAttribute('role','alert');
    el('feedback').textContent = error.message;
    el('output').textContent = 'No response received.';
    el('http-status').hidden = true;
  } finally {
    if(!request.signal.aborted) el('send').disabled = false;
  }
}
async function load() {
  const res = await fetch('/openapi.json');
  if(!res.ok) throw Error('OpenAPI request returned '+res.status);
  spec = await res.json();
  el('api').textContent = spec.info.title;
  el('version').textContent = 'v'+spec.info.version+' · OpenAPI '+spec.openapi;
  document.title = spec.info.title+' · Vena API reference';
  for(const [path, methods] of Object.entries(spec.paths)) {
    for(const [method, op] of Object.entries(methods)){
      if(!verbs.includes(method)) continue;
      const verb = method.toUpperCase();
      operations.push({verb,path,op});
      const link = document.createElement('a');
      link.href='#'+encodeURIComponent(op.operationId);
      const label = document.createElement('span');
      badge(label,verb);
      link.append(label,document.createTextNode(path));
      el('endpoints').append(link);
      el('picker').add(new Option(verb+' '+path,op.operationId));
    }
  }
  if(!operations.length) throw Error('No supported operations are available.');
  el('picker').onchange = e=>location.hash=encodeURIComponent(e.target.value);
  el('codes').onchange = schema;
  el('schema-tab').onclick = ()=>showLive(false);
  el('live-tab').onclick = ()=>showLive(true);
  el('request').onsubmit = send;
  window.addEventListener('hashchange',selectOperation);
  selectOperation();
}
load().catch(error=>{
  el('api').textContent = 'Reference unavailable';
  el('error').hidden = false;
  el('error').textContent = error.message+' Check /openapi.json and reload this page.';
});
