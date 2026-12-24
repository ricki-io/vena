// Render only text from the spec and from API responses.
const el = id => document.getElementById(id);
const operations = [];
let spec, active;
const task = {"id":1,"title":"Review pull request","done":false};
const created = {"id":2,"title":"Publish release notes","done":false};
const updated = {...task, done:true};
const examples = {
  health: {service:'tasks',status:'ok'},
  list_tasks: [task,created],
  show_task: task,
  create_task: created,
  update_task: updated,
  delete_task: task
};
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
  active = operations.find(({op})=>encodeURIComponent(op.operationId) === location.hash.slice(1)) || operations.find(({op})=>op.operationId === 'show_task') || operations[0];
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
  const inputs = op.parameters || [];
  inputs.forEach((p,i)=>{
    const label = document.createElement('label');
    const tag = document.createElement('code');
    label.htmlFor = 'param'+i;
    label.textContent = p.name;
    tag.textContent = [p.in,resolve(p.schema).type,p.required?'required':'optional'].filter(Boolean).join(' · ');
    label.append(tag);
    const input = document.createElement('input');
    input.id = label.htmlFor;
    input.readOnly = true;
    input.autocomplete = 'off';
    input.value = ({id: task.id, page: 1, per_page: 20, done:'false'})[p.name] ?? '';
    el('inputs').append(label,input);
  });
  const protectedRoute = !!op.security?.length;
  el('auth').hidden = !protectedRoute;
  el('scope').textContent = op['x-vena-scope'] || '';
  const content = op.requestBody?.content;
  const media = content && Object.keys(content)[0];
  el('body').hidden = !media;
  if (media) {
    el('media').textContent = media;
    const def = content[media].schema;
    const {title,done} = examples[op.operationId];
    el('payload').readOnly = true;
    el('payload').value = format({title,done});
    showFields(def);
  }
  if (!inputs.length && !media && !protectedRoute) el('inputs').textContent = 'No parameters required.';
  el('codes').replaceChildren();
  for(const [code,res] of Object.entries(op.responses)) {
    el('codes').add(new Option(code+' · '+res.description,code));
  }
  schema();
  showLive(true);
  el('output').textContent = format(examples[op.operationId]);
  el('http-status').textContent = Object.keys(op.responses).find(code=>code.startsWith('2')) + ' · Example';
  el('detail').hidden = false;
}
function send(event) {
  event.preventDefault();
  showLive(true);
  el('output').focus();
  el('live-pane').scrollIntoView({block:'nearest'});
}
async function load() {
  const res = await fetch('/examples/tasks/openapi.json');
  if(!res.ok) throw Error('OpenAPI request returned '+res.status);
  spec = await res.json();
  el('api').textContent = spec.info.title;
  el('version').textContent = 'v'+spec.info.version+' · OpenAPI '+spec.openapi;
  document.title = spec.info.title+' · Vena examples';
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
  el('error').textContent = error.message+' Check /examples/tasks/openapi.json and reload this page.';
});
