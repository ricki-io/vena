const select = s => document.querySelector(s);
const toggle = select('.menu');
function menu(open) {
  select('nav').classList.toggle('open', open);
  toggle.setAttribute('aria-expanded', String(open));
}
toggle.onclick = () => menu(!select('nav').classList.contains('open'));
select('nav').onclick = () => menu(false);
document.addEventListener('keydown', e => {
  if(e.key === 'Escape' && select('nav').classList.contains('open')) {
    menu(false);
    toggle.focus();
  }
});
let timer;
for (const button of document.querySelectorAll('.copy')) {
  button.onclick = async () => {
    const code = document.getElementById(button.dataset.copy);
    const message = select('#notice');
    try {
      await navigator.clipboard.writeText(code.textContent);
      message.textContent = 'Copied to clipboard';
    } catch {
      const selection = getSelection();
      selection.selectAllChildren(code);
      message.textContent = 'Text selected. Use your copy shortcut.';
    }
    clearTimeout(timer);
    timer = setTimeout(() => message.textContent = '', 2400);
  };
}
function display(text) {
  const result = select('#result');
  result.replaceChildren();
  for (const token of text.split(/("(?:\\.|[^"\\])*"(?::)?|true|false|null|\d+)/g)) {
    const part = document.createElement('span');
    if(token.startsWith('"')) part.className = token.endsWith(':') ? 'key' : 'string';
    else if(/^(true|false|null|\d+)$/.test(token)) part.className = 'literal';
    part.textContent = token;
    result.append(part);
  }
}
async function run() {
  const button = select('#run'), status = select('#status'), elapsed = select('#elapsed');
  button.disabled = true;
  status.textContent = 'Sending…';
  elapsed.textContent = '';
  const start = performance.now();
  try {
    const res = await fetch(select('.endpoint').dataset.example,{cache:'no-store'});
    display(JSON.stringify(await res.json(), null, 2));
    status.classList.toggle('bad', !res.ok);
    status.textContent = res.status + ' ' + (res.statusText || (res.ok ? 'OK' : 'Error'));
    elapsed.textContent = Math.ceil(performance.now()-start) + ' ms';
  } catch {
    status.classList.add('bad');
    status.textContent = 'Unavailable';
    display('Could not load the sample health check. Try again.');
  } finally { button.disabled = false; }
}
select('#run').onclick = run;
run();
