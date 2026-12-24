// Bundle only the public website. Generated projects have their own interactive client.
const fs = require('node:fs');
const path = require('node:path');
const types = {
  css:'text/css', html:'text/html', js:'text/javascript', json:'application/json',
  svg:'image/svg+xml', woff2:'font/woff2', txt:'text/plain'
};
const files = {};
function add(url, file) {
  const ext = file.split('.').pop();
  const type = types[ext] + (ext === 'woff2' ? '' : '; charset=utf-8');
  files[url] = [type,fs.readFileSync(path.join(__dirname, '../web', file),'base64')];
}
add('/', 'index.html');
add('/docs', 'guide.html');
add('/examples', 'examples.html');
add('/examples/tasks/openapi.json', 'tasks-openapi.json');
for (const name of [
  'styles.css','mark.svg','inter.woff2','Inter-LICENSE.txt','instrument.woff2',
  'InstrumentSerif-LICENSE.txt','site.css','site.js','art.js','health-example.json',
  'guide.css','guide.js','examples.css','examples.js'
]) add('/'+name, name);
fs.mkdirSync(path.join(__dirname,'../dist'),{recursive:true});
fs.writeFileSync(path.join(__dirname,'../dist/worker.mjs'),
  'const files = '+JSON.stringify(files)+';\n'+fs.readFileSync(path.join(__dirname,'handler.js'),'utf8'));
