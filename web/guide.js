// Preserve links to the API operations previously published under /docs.
if (['#health','#list_tasks','#show_task','#create_task','#update_task','#delete_task'].includes(location.hash)) {
  location.replace('/examples' + location.hash);
}
const chapters = Array.from(document.querySelectorAll('article'));
const byId = id => document.getElementById(id);
const title = page => page.querySelector('h1').textContent;
const menu = document.querySelector('nav');
const picker = byId('chapters');
for (const page of chapters) {
  const link = document.createElement('a');
  link.href = '#' + page.id;
  link.textContent = title(page);
  menu.append(link);
  picker.add(new Option(title(page), page.id));
}
// Match strings and comments first so their contents stay a single token.
const syntax = {
  Blood: {
    string: /"(?:\\.|[^"\\])*"/,
    comment: /\/\/.*/,
    keyword: /\b(?:fn|move|mut|pub|struct|let|return|if|else|fails|needs|use|enum|match)\b/,
    call: /@[\w.]+|\b[a-z_]\w*(?=\s*\()/,
    type: /\b(?:(?:[a-z_]\w*\.)*[A-Z]\w*|str|bool|[iuf]\d+)\b/,
    literal: /\b(?:true|false|\d+)\b/
  },
  Terminal: {
    string: /"(?:\\.|[^"\\])*"|'[^']*'|https?:\/\/\S+/,
    comment: /#.*/,
    variable: /\b[A-Z_]\w*(?==)|\$\w+/,
    command: /(?:^|(?<=\()|(?<=&& ))[\w.-]+|\.\/[\w./-]+/,
    option: /(?<!\S)--?[\w-]+(?=\s|$)/,
    literal: /\b(?:true|false|\d+)\b/
  },
  '.env': {
    variable: /^[A-Z_]\w*(?==)/,
    string: /(?<==).+/
  }
};
function highlight(code, language) {
  const text = code.textContent;
  const rules = Object.entries(syntax[language]);
  const tokens = new RegExp(rules.map(([name, rule]) => '(?<' + name + '>' + rule.source + ')').join('|'), 'gm');
  const parts = document.createDocumentFragment();
  let end = 0;
  for (const match of text.matchAll(tokens)) {
    parts.append(text.slice(end, match.index));
    const span = document.createElement('span');
    span.className = rules.find(([name]) => match.groups[name] !== undefined)[0];
    span.textContent = match[0];
    parts.append(span);
    end = match.index + match[0].length;
  }
  parts.append(text.slice(end));
  code.replaceChildren(parts);
}
for (const pre of document.querySelectorAll('pre')) {
  const bar = document.createElement('div');
  bar.className = 'toolbar';
  const text = pre.textContent;
  bar.textContent = /^(fn|@)/.test(text) ? 'Blood' : text.startsWith('VENA_') ? '.env' : 'Terminal';
  highlight(pre.querySelector('code'), bar.textContent);
  const button = document.createElement('button');
  button.textContent = 'Copy';
  button.setAttribute('aria-live', 'polite');
  button.onclick = async () => {
    try {
      await navigator.clipboard.writeText(text);
      button.textContent = 'Copied';
    } catch {
      const range = document.createRange();
      range.selectNodeContents(pre);
      getSelection().removeAllRanges();
      getSelection().addRange(range);
      button.textContent = 'Selected';
    }
    setTimeout(() => button.textContent = 'Copy', 1800);
  };
  bar.append(button);
  pre.tabIndex = 0;
  pre.before(bar);
}
function adjacent(id, page, label) {
  const link = byId(id);
  link.hidden = !page;
  if (page) {
    link.textContent = label.replace('TITLE',title(page));
    link.href = '#' + page.id;
  }
}
function filter() {
  const term = byId('filter').value.toLowerCase().trim();
  chapters.forEach((page,i) => menu.children[i].hidden = !page.textContent.toLowerCase().includes(term));
  byId('empty').hidden = !!menu.querySelector('a:not([hidden])');
}
function show() {
  if (location.hash === '#content') { byId('content').focus(); return; }
  const i = Math.max(0, chapters.findIndex(page => page.id === location.hash.slice(1)));
  const current = chapters[i];
  chapters.forEach((page,j) => {
    page.hidden = j !== i;
    const link = menu.children[j];
    if (i === j) link.setAttribute('aria-current','page');
    else link.removeAttribute('aria-current');
  });
  document.title = title(current) + ' · Vena documentation';
  byId('progress').textContent = 'Vena 0.1.0   /   Chapter ' + (i+1) + ' of ' + chapters.length;
  picker.value = current.id;
  adjacent('previous',chapters[i-1],'← TITLE');
  adjacent('next',chapters[i+1],'TITLE →');
  byId('filter').value = '';
  filter();
  window.scrollTo(0,0);
}
picker.onchange = () => location.hash = picker.value;
byId('filter').oninput = filter;
window.addEventListener('hashchange', show);
show();
