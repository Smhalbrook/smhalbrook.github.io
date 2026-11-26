#!/usr/bin/env node
/*
 * it-from-bit build script — zero dependencies.
 * Reads content/ (Markdown + front matter, JSON data) and writes:
 *   - index.html            (template.html with content baked in, so the
 *                            site is fully readable without JavaScript and
 *                            works when opened straight from disk)
 *   - content/manifest.json (machine-readable list of all content)
 * Usage:  node build.js
 */
const fs = require('fs');
const path = require('path');

const ROOT = __dirname;
const C = (...p) => path.join(ROOT, 'content', ...p);

/* ---------- tiny front matter + markdown ---------- */
function parseFrontMatter(src) {
  const m = src.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!m) return { data: {}, body: src };
  const data = {};
  for (const line of m[1].split(/\r?\n/)) {
    const kv = line.match(/^([A-Za-z0-9_-]+):\s*(.*)$/);
    if (!kv) continue;
    let v = kv[2].trim();
    if (/^\[.*\]$/.test(v)) v = v.slice(1, -1).split(',').map(s => unq(s.trim())).filter(Boolean);
    else v = unq(v);
    data[kv[1]] = v;
  }
  return { data, body: m[2] };
}
const unq = s => s.replace(/^(['"])(.*)\1$/, '$2');
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function inline(s) {
  s = esc(s);
  s = s.replace(/`([^`]+)`/g, '<code>$1</code>');
  s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  s = s.replace(/(^|[^*])\*([^*]+)\*/g, '$1<em>$2</em>');
  s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, t, u) => {
    const ext = /^https?:/.test(u);
    return `<a href="${u}"${ext ? ' rel="noopener" target="_blank"' : ''}>${t}${ext ? '<span class="sr-only"> (opens in a new tab)</span>' : ''}</a>`;
  });
  return s;
}

function markdown(md, headingOffset = 0) {
  const lines = md.replace(/\r/g, '').split('\n');
  const out = [];
  let para = [], list = null, quote = [], raw = null;
  const flushPara = () => { if (para.length) { out.push(`<p>${inline(para.join(' '))}</p>`); para = []; } };
  const flushList = () => { if (list) { out.push(`<${list.type}>${list.items.map(i => `<li>${inline(i)}</li>`).join('')}</${list.type}>`); list = null; } };
  const flushQuote = () => { if (quote.length) { out.push(`<blockquote>${markdown(quote.join('\n'))}</blockquote>`); quote = []; } };
  const flushAll = () => { flushPara(); flushList(); flushQuote(); };
  for (const line of lines) {
    let m;
    // raw HTML block: starts with a tag on its own line, ends at a blank line
    if (raw) { if (!line.trim()) { out.push(raw.join('\n')); raw = null; } else raw.push(line); continue; }
    if (/^<[a-zA-Z!]/.test(line) && !para.length) { flushAll(); raw = [line]; continue; }
    if (/^>\s?/.test(line)) { flushPara(); flushList(); quote.push(line.replace(/^>\s?/, '')); continue; }
    flushQuote();
    if (!line.trim()) { flushPara(); flushList(); continue; }
    if ((m = line.match(/^(#{1,6})\s+(.*)$/))) {
      flushAll();
      const lvl = Math.min(6, m[1].length + headingOffset);
      out.push(`<h${lvl}>${inline(m[2])}</h${lvl}>`); continue;
    }
    if ((m = line.match(/^\s*[-*]\s+(.*)$/)) || (m = line.match(/^\s*\d+\.\s+(.*)$/))) {
      flushPara();
      const type = /^\s*\d+\./.test(line) ? 'ol' : 'ul';
      if (!list || list.type !== type) { flushList(); list = { type, items: [] }; }
      list.items.push(m[1]); continue;
    }
    flushList();
    para.push(line.trim());
  }
  flushAll();
  if (raw) out.push(raw.join('\n'));
  return out.join('\n');
}

/* ---------- load content ---------- */
const readDir = dir => fs.existsSync(dir) ? fs.readdirSync(dir).filter(f => f.endsWith('.md')).sort() : [];
const slug = f => f.replace(/\.md$/, '').replace(/^\d+-/, '').replace(/^\d{4}-\d{2}-\d{2}-/, '');

const data = {};
if (fs.existsSync(C('data'))) for (const f of fs.readdirSync(C('data')).filter(f => f.endsWith('.json')))
  data[f.replace(/\.json$/, '')] = JSON.parse(fs.readFileSync(C('data', f), 'utf8'));

const projects = readDir(C('projects')).map(f => {
  const { data: d, body } = parseFrontMatter(fs.readFileSync(C('projects', f), 'utf8'));
  return { ...d, slug: slug(f), file: `content/projects/${f}`, html: markdown(body, 2) };
}).sort((a, b) => (Number(a.order) || 999) - (Number(b.order) || 999) || String(b.date || '').localeCompare(String(a.date || '')));

const journal = readDir(C('journal')).map(f => {
  const { data: d, body } = parseFrontMatter(fs.readFileSync(C('journal', f), 'utf8'));
  return { ...d, slug: slug(f), file: `content/journal/${f}`, html: markdown(body, 2) };
}).sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));

const aboutSrc = fs.existsSync(C('about.md')) ? parseFrontMatter(fs.readFileSync(C('about.md'), 'utf8')) : { data: {}, body: '' };

/* ---------- render ---------- */
const fmtDate = d => {
  if (!d) return '';
  const dt = new Date(d + 'T12:00:00Z');
  return isNaN(dt) ? esc(d) : `<time datetime="${esc(d)}">${dt.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' })}</time>`;
};

function dashboard(name, title) {
  const d = data[name];
  if (!d) return `<!-- dashboard "${esc(name)}" not found in content/data -->`;
  const head = `<tr><th scope="col">Period</th>${d.series.map(s => `<th scope="col">${esc(s.name)}</th>`).join('')}</tr>`;
  const rows = d.x.map((x, i) => `<tr><th scope="row">${esc(x)}</th>${d.series.map(s => `<td>${s.y[i] == null ? '—' : esc(s.y[i])}</td>`).join('')}</tr>`).join('');
  return `<figure class="dashboard" data-embed="plotly" data-source="${esc(name)}">
  <figcaption class="dashboard__caption"><span class="dashboard__title">${esc(title || name)}</span><span class="badge">${esc(d.label || 'Example data')}</span></figcaption>
  <div class="dashboard__mount" aria-hidden="true"></div>
  <details class="dashboard__table"><summary>View data as a table</summary>
    <div class="table-wrap"><table><caption class="sr-only">${esc(title || name)} — ${esc(d.label || '')}</caption><thead>${head}</thead><tbody>${rows}</tbody></table></div>
  </details>
  <script type="application/json" class="dashboard__data">${JSON.stringify(d).replace(/</g, '\\u003c')}</script>
</figure>`;
}

const tags = t => Array.isArray(t) && t.length ? `<ul class="tags" aria-label="Tags">${t.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : '';

const projectsHTML = projects.map(p => `
<article class="card" id="project-${esc(p.slug)}" data-observe>
  <header class="card__glance">
    <p class="meta">${fmtDate(p.date)}</p>
    <h3 class="card__title" data-resolve>${esc(p.title || p.slug)}</h3>
  </header>
  <p class="card__summary" data-resolve="soft">${esc(p.summary || '')}</p>
  ${tags(p.tags)}
  <details class="card__full">
    <summary><span class="deeper">Open full project</span></summary>
    <div class="prose">
${p.html}
${p.dashboard ? dashboard(p.dashboard, p.dashboard_title) : ''}
    </div>
  </details>
</article>`).join('\n');

const journalHTML = journal.map(j => `
<article class="entry" id="journal-${esc(j.slug)}" data-observe>
  <header class="card__glance">
    <p class="meta">${fmtDate(j.date)}</p>
    <h3 class="card__title" data-resolve>${esc(j.title || j.slug)}</h3>
  </header>
  <p class="card__summary" data-resolve="soft">${esc(j.summary || '')}</p>
  <details class="card__full">
    <summary><span class="deeper">Read entry</span></summary>
    <div class="prose">
${j.html}
    </div>
  </details>
</article>`).join('\n');

const aboutHTML = `<p class="lede" data-resolve="soft">${esc(aboutSrc.data.summary || '')}</p>
<div class="prose">
${markdown(aboutSrc.body, 2)}
</div>`;

const tpl = fs.readFileSync(path.join(ROOT, 'template.html'), 'utf8');
const html = tpl
  .replace('<!-- @projects -->', projectsHTML || '<p>No projects yet.</p>')
  .replace('<!-- @journal -->', journalHTML || '<p>No entries yet.</p>')
  .replace('<!-- @about -->', aboutHTML)
  .replace('<!-- @counts -->', `${projects.length} project${projects.length === 1 ? '' : 's'} · ${journal.length} entr${journal.length === 1 ? 'y' : 'ies'}`)
  .replace('<!-- @generated -->', `<!-- GENERATED by build.js from template.html + content/ — edit those, not this file. -->`);
fs.writeFileSync(path.join(ROOT, 'index.html'), html);

const strip = ({ html, ...rest }) => rest;
fs.writeFileSync(C('manifest.json'), JSON.stringify({ generated: new Date().toISOString(), projects: projects.map(strip), journal: journal.map(strip), about: aboutSrc.data, data: Object.keys(data) }, null, 2));
console.log(`Built index.html — ${projects.length} projects, ${journal.length} journal entries, ${Object.keys(data).length} data files.`);
