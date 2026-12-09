import markdownit from 'https://cdn.jsdelivr.net/npm/markdown-it@14.1.0/+esm';
import katex from 'https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.mjs';
import { setToc } from '/scripts/layout.js';

export const WIKI_DIR = '/w/';
export const MD_DIR = '/articles/';
export const TEMPLATE_MD_DIR = '/articles/templates/';
export const ASSET_DIR = '/articles/files/';
export const ARTICLE_INDEX = '/indexes/article.json';
export const CATEGORY_INDEX = '/indexes/category.json';
export const TEMPLATE_DIR = '/t/';
export const TEMPLATE_INDEX = '/indexes/templete.json';
export const FILE_PAGE_DIR = '/f/';
export const FILE_INDEX = '/indexes/file.json';
const KATEX_CSS = 'https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.min.css';
const MAP_URL = 'https://sluqecu.dacordia.com/';

const MATH_OPEN = '\uE000', MATH_CLOSE = '\uE001';
const CODE_OPEN = '\uE002', CODE_CLOSE = '\uE003';
const HTML_OPEN = '\uE004', HTML_CLOSE = '\uE005';
const BLOCK_OPEN = '\uE006', BLOCK_CLOSE = '\uE007';

const placeholderRe = (open, close, wrap = s => s) => new RegExp(wrap(`${open}(\\d+)${close}`), 'g');
const CODE_RE = placeholderRe(CODE_OPEN, CODE_CLOSE);
const HTML_RE = placeholderRe(HTML_OPEN, HTML_CLOSE);
const MATH_RE = placeholderRe(MATH_OPEN, MATH_CLOSE);
const MATH_P_RE = placeholderRe(MATH_OPEN, MATH_CLOSE, s => `<p>${s}</p>`);
const MATH_BR_RE = placeholderRe(MATH_OPEN, MATH_CLOSE, s => `(?:<br>\\s*)?(${s})(?:\\s*<br>)?`);
const BLOCK_RE = placeholderRe(BLOCK_OPEN, BLOCK_CLOSE);
const BLOCK_BR_RE = placeholderRe(BLOCK_OPEN, BLOCK_CLOSE, s => `(?:<br>\\s*)?(${s})(?:\\s*<br>)?`);
const BLOCK_P_RE = new RegExp(`<p>((?:\\s*${BLOCK_OPEN}\\d+${BLOCK_CLOSE})+)\\s*</p>`, 'g');

const FRONTMATTER = /^\uFEFF?---\r?\n[\s\S]*?\r?\n---\r?\n?/;
const EMBED = /!\[\[([^\]]+)\]\]/g;
const FILE_EXT = /\.[a-z][a-z0-9]{0,4}$/i;
const IMAGE_EXT = /\.(png|jpe?g|gif|webp|svg|avif|bmp)$/i;
const MAP_EMBED = /!\[\[map:\s*(-?[\d.]+)\s*,\s*(-?[\d.]+)\s*(?:,\s*(-?[\d.]+)\s*)?(?:\\?\|\s*([^\]]*?)\s*)?\]\]/g;
const md = markdownit({ html: true, linkify: true, breaks: true });

md.core.ruler.push('shift_headings', state => {
  for (const t of state.tokens) {
    if (t.type === 'heading_open' || t.type === 'heading_close') {
      t.tag = 'h' + Math.min(Number(t.tag.slice(1)) + 1, 6);
    }
  }
});

md.core.ruler.push('drop_empty_table_head', state => {
  const t = state.tokens;
  for (let i = 0; i < t.length; i++) {
    if (t[i].type !== 'thead_open') continue;
    let end = i;
    while (t[end].type !== 'thead_close') end++;
    const empty = t.slice(i, end).every(x => x.type !== 'inline' || !x.content.trim());
    if (empty) t.splice(i, end - i + 1);
  }
});

export function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

export function slugOf(path) {
  return path.split('/').filter(Boolean).pop();
}

export function toCategories(value) {
  if (Array.isArray(value)) return value.filter(Boolean).map(String);
  return value ? [String(value)] : [];
}

export function stripFrontmatter(src) {
  return src.replace(FRONTMATTER, '');
}

function templateName(inner) {
  const name = inner.split(/\\?\|/)[0].trim();
  if (!name || FILE_EXT.test(name) || /^map:/i.test(name)) return null;
  return name;
}

export function stripTemplates(src) {
  return src.replace(EMBED, (m, inner) => (templateName(inner) ? '' : m));
}

export function ensureKatexCss() {
  if (document.querySelector(`link[href="${KATEX_CSS}"]`)) return;
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = KATEX_CSS;
  document.head.append(link);
}

function mapOutsideFences(src, fn) {
  const out = [];
  let buf = [];
  let fence = null;
  const flush = () => { if (buf.length) { out.push(fn(buf.join('\n'))); buf = []; } };

  for (const line of src.split('\n')) {
    const m = line.match(/^\s*(`{3,}|~{3,})/);
    if (fence) {
      out.push(line);
      if (m && m[1][0] === fence[0] && m[1].length >= fence.length && /^\s*[`~]+\s*$/.test(line)) fence = null;
    } else if (m) {
      flush();
      fence = m[1];
      out.push(line);
    } else {
      buf.push(line);
    }
  }
  flush();
  return out.join('\n');
}

function encodePath(p) {
  return p.split('/').map(encodeURIComponent).join('/');
}

function headingId(text) {
  return text.trim().toLowerCase().replace(/\s+/g, '-').replace(/[^\p{L}\p{N}_-]/gu, '');
}

function wikiTargetSlug(target) {
  const pathPart = target.split('#')[0].trim();
  if (!pathPart) return null;
  return pathPart.replace(/\.md$/, '').split('/').pop();
}

function resolveWikiTarget(target, docs) {
  const [pathPart, heading] = target.split('#');
  const hash = heading ? '#' + headingId(heading) : '';
  if (!pathPart.trim()) return hash;
  const slug = wikiTargetSlug(target);
  if (docs && !docs.has(slug)) return null;
  return `${WIKI_DIR}${encodeURIComponent(slug)}/${hash}`;
}

function wikiLink(target, label, ctx, fallback) {
  if (ctx.selfSlug && wikiTargetSlug(target) === ctx.selfSlug) return `<strong>${label}</strong>`;
  const href = resolveWikiTarget(target, ctx.docs);
  return href !== null ? `<a href="${href}">${label}</a>` : fallback;
}

function sizeStyle(opt) {
  const m = (opt ?? '').trim().match(/^(\d+)(?:x(\d+))?$/);
  if (!m) return null;
  const rem = n => `${Number((n / 16).toFixed(4))}rem`;
  return m[2]
    ? `width: ${rem(m[1])}; aspect-ratio: ${m[1]} / ${m[2]};`
    : `width: ${rem(m[1])}; height: auto;`;
}

const styleAttr = style => (style ? ` style="${style}"` : '');

function mapIframe(lat, lng, zoom = '0', opt) {
  const theme = document.documentElement.dataset.theme === 'light' ? 'light' : 'dark';
  const src = `${MAP_URL}?at=${lat},${lng}&z=${zoom}&embed=1&theme=${theme}`;
  return `<iframe class="map-embed" src="${src}"${styleAttr(sizeStyle(opt))} loading="lazy" title="Map (${lat}, ${lng})"></iframe>`;
}

function assetUrl(src) {
  if (/^([a-z][a-z0-9+.-]*:|\/|#)/i.test(src)) return src;
  return `${ASSET_DIR}${encodePath(decodeURIComponent(src))}`;
}

function transformText(text, ctx) {
  const { maths, htmls, blocks, templates } = ctx;
  const codes = [];
  const keep = h => { htmls.push(h); return HTML_OPEN + (htmls.length - 1) + HTML_CLOSE; };

  text = text.replace(/%%[\s\S]*?%%/g, '');
  text = text.replace(/(`+)([\s\S]*?[^`])\1(?!`)/g, m => {
    codes.push(m);
    return CODE_OPEN + (codes.length - 1) + CODE_CLOSE;
  });

  text = text.replace(/\$\$([\s\S]+?)\$\$/g, (_, tex) => {
    maths.push({ tex: tex.replace(/^[ \t]*>[ \t]?/gm, ''), display: true });
    return MATH_OPEN + (maths.length - 1) + MATH_CLOSE;
  });

  text = text.replace(/(^|[^\\$])\$(?=\S)((?:\\.|[^$\\\n])+?)(?<=\S)\$(?!\d)/g, (_, pre, tex) => {
    maths.push({ tex, display: false });
    return pre + MATH_OPEN + (maths.length - 1) + MATH_CLOSE;
  });

  text = text.replace(MAP_EMBED, (_, lat, lng, zoom, opt) => keep(mapIframe(lat, lng, zoom, opt)));
  text = text.replace(EMBED, (_, inner) => {
    const [target, opt] = inner.split(/\\?\|/);
    const name = target.trim();
    if (IMAGE_EXT.test(name)) {
      const style = sizeStyle(opt);
      const alt = opt && !style ? opt.trim() : '';
      return keep(`<img src="${assetUrl(name)}" alt="${escapeHtml(alt)}"${styleAttr(style)} loading="lazy">`);
    }
    if (FILE_EXT.test(name)) {
      const label = escapeHtml(opt ? opt.trim() : name.split('/').pop());
      return keep(`<a href="${assetUrl(name)}">${label}</a>`);
    }
    const html = templates?.get(name);
    if (html) {
      blocks.push(html);
      return BLOCK_OPEN + (blocks.length - 1) + BLOCK_CLOSE;
    }
    return keep(`<span class="wikilink-unresolved">틀 없음: ${escapeHtml(name)}</span>`);
  });

  text = text.replace(/\[\[([^\]]+)\]\]/g, (_, inner) => {
    const [target, alias] = inner.split(/\\?\|/);
    const name = target.trim();
    const label = escapeHtml((alias ?? name.split('#').pop().split('/').pop()).trim());
    return keep(wikiLink(name, label, ctx, `<span class="wikilink-unresolved">${label}</span>`));
  });

  text = text.replace(/==([^=\n]+)==/g, (_, inner) => keep('<mark>') + inner + keep('</mark>'));
  return text.replace(CODE_RE, (_, i) => codes[+i]);
}

function restorePlaceholders(html, { maths, htmls, blocks }) {
  html = html.replace(HTML_RE, (_, i) => htmls[+i]);

  const render = i => {
    const { tex, display } = maths[+i];
    const out = katex.renderToString(tex.trim(), { displayMode: display, throwOnError: false });
    return display ? `<span class="math-display">${out}</span>` : out;
  };

  html = html.replace(MATH_BR_RE, (whole, ph, i) => (maths[+i].display ? ph : whole));
  html = html.replace(MATH_P_RE, (_, i) => render(i));
  html = html.replace(MATH_RE, (_, i) => render(i));
  html = html.replace(BLOCK_BR_RE, '$1');
  html = html.replace(BLOCK_P_RE, (_, inner) => inner);
  return html.replace(BLOCK_RE, (_, i) => blocks[+i]);
}

function buildCallouts(root) {
  for (const bq of root.querySelectorAll('blockquote')) {
    const first = bq.firstElementChild;
    if (!first || first.tagName !== 'P') continue;
    const m = first.innerHTML.match(/^\s*\[!([\w-]+)\]([+-]?)[ \t]*([^\n<]*?)\s*(?:<br>\s*|$)/);
    if (!m) continue;

    const [whole, type, fold, rawTitle] = m;
    first.innerHTML = first.innerHTML.slice(whole.length);
    if (!first.innerHTML.trim()) first.remove();

    const box = document.createElement(fold ? 'details' : 'div');
    box.className = `callout callout-${type.toLowerCase()}`;
    if (fold === '+') box.open = true;

    const head = document.createElement(fold ? 'summary' : 'div');
    head.className = 'callout-title';
    head.innerHTML = rawTitle || type.charAt(0).toUpperCase() + type.slice(1);

    const body = document.createElement('div');
    body.className = 'callout-body';
    body.append(...bq.childNodes);

    box.append(head);
    if (body.textContent.trim() || body.querySelector('img,.katex')) box.append(body);
    bq.replaceWith(box);
  }
}

function isMarker(cell, mark) {
  return cell.children.length === 0 && cell.textContent.trim() === mark;
}

function mergeTableCells(root) {
  for (const table of root.querySelectorAll('table')) {
    const rows = [...table.rows];

    for (const row of rows) {
      let left = null;
      for (const cell of [...row.cells]) {
        if (left && isMarker(cell, '<')) { left.colSpan += 1; cell.remove(); }
        else left = cell;
      }
    }

    const owner = [];
    rows.forEach((row, r) => {
      owner[r] = [];
      let col = 0;
      for (const cell of [...row.cells]) {
        const span = cell.colSpan;
        const up = r > 0 ? owner[r - 1][col] : null;
        let target = cell;
        if (up && isMarker(cell, '^') && up.parentElement.parentElement === row.parentElement) {
          up.rowSpan += 1;
          cell.remove();
          target = up;
        }
        for (let k = 0; k < span; k++) owner[r][col + k] = target;
        col += span;
      }
    });
  }
}

function addHeadingIds(root) {
  const used = new Map();
  for (const h of root.querySelectorAll('h1, h2, h3, h4, h5, h6')) {
    let id = headingId(h.textContent) || 'section';
    const n = used.get(id) || 0;
    used.set(id, n + 1);
    if (n) id += '-' + n;
    h.id = id;
  }
}

function numberHeadings(root) {
  const heads = [...root.querySelectorAll('h2, h3, h4, h5, h6')].filter(h => !h.closest('.wiki-template'));
  if (!heads.length) return;
  const level = h => Number(h.tagName[1]);
  const top = Math.min(...heads.map(level));
  const counters = [];
  for (const h of heads) {
    const depth = Math.min(level(h) - top, counters.length);
    counters.length = depth + 1;
    counters[depth] = (counters[depth] ?? 0) + 1;
    const num = counters.join('.') + '.';
    h.dataset.num = num;
    h.dataset.slug = h.id;
    h.id = num.slice(0, -1);
    h.dataset.depth = depth;
    h.dataset.title = h.textContent.trim();
    const span = document.createElement('span');
    span.className = 'heading-num';
    span.textContent = num;
    h.prepend(span, ' ');
  }
}

function headingFromHash(root, hash) {
  let key;
  try { key = decodeURIComponent(hash.replace(/^#/, '')); } catch { return null; }
  if (!key) return null;
  return document.getElementById(key) ?? root.querySelector(`[data-slug="${CSS.escape(key)}"]`);
}

function fixHeadingLinks(root) {
  for (const a of root.querySelectorAll('a[href^="#"]')) {
    const h = headingFromHash(root, a.getAttribute('href'));
    if (h?.dataset.num) a.setAttribute('href', `#${h.id}`);
  }
}

function scrollToHash(root) {
  if (!location.hash) return;
  const h = headingFromHash(root, location.hash);
  if (!h) return;
  if (h.dataset.num && location.hash !== `#${h.id}`) history.replaceState(null, '', `#${h.id}`);
  h.scrollIntoView();
}

function wrapTables(root) {
  for (const t of root.querySelectorAll('table')) {
    const wrap = document.createElement('div');
    wrap.className = 'table-wrap';
    t.replaceWith(wrap);
    wrap.append(t);
  }
}

function wrapImages(root) {
  for (const img of root.querySelectorAll('img')) {
    if (img.closest('table, .img-scroll, .file-view')) continue;
    const wrap = document.createElement('span');
    wrap.className = 'img-scroll';
    img.replaceWith(wrap);
    wrap.append(img);
  }
}

export function fixRelativePaths(root) {
  for (const img of root.querySelectorAll('img[src]')) {
    const m = (img.getAttribute('alt') ?? '').match(/^(.*?)\\?\|(\d+(?:x\d+)?)$/);
    if (m && !img.getAttribute('style')) {
      img.setAttribute('alt', m[1].trim());
      img.setAttribute('style', sizeStyle(m[2]));
    }
  }
  for (const a of root.querySelectorAll('a[href]')) {
    const m = a.getAttribute('href').match(/^(?![a-z][a-z0-9+.-]*:|\/|#)([^#]+)\.md(#.*)?$/i);
    if (m) a.setAttribute('href', `${WIKI_DIR}${encodeURIComponent(decodeURIComponent(m[1]).split('/').pop())}/${m[2] ?? ''}`);
  }
}

export function renderMarkdown(src, docs = null, templates = null, selfSlug = null) {
  const ctx = { docs, templates, selfSlug, maths: [], htmls: [], blocks: [] };
  const pre = mapOutsideFences(stripFrontmatter(src), t => transformText(t, ctx));
  return restorePlaceholders(md.render(pre), ctx);
}

async function loadTemplate(name, docs, selfSlug) {
  try {
    const res = await fetch(`${TEMPLATE_MD_DIR}${encodeURIComponent(name)}.md`);
    if (!res.ok) throw new Error(`${res.status}`);
    const html = renderMarkdown(await res.text(), docs, null, selfSlug);
    return `<div class="article-body wiki-template" data-template="${escapeHtml(name)}">${html}</div>`;
  } catch (err) {
    console.error(`틀을 불러오지 못했습니다: ${name}`, err);
    return null;
  }
}

async function loadTemplateMap(src, docs, selfSlug) {
  const names = new Set();
  mapOutsideFences(stripFrontmatter(src), block => {
    const plain = block.replace(/%%[\s\S]*?%%/g, '').replace(/(`+)([\s\S]*?[^`])\1(?!`)/g, '');
    for (const m of plain.matchAll(EMBED)) {
      const name = templateName(m[1]);
      if (name) names.add(name);
    }
    return block;
  });
  const entries = await Promise.all([...names].map(async name => [name, await loadTemplate(name, docs, selfSlug)]));
  return new Map(entries);
}

const collator = new Intl.Collator('ko');
function categoryLine(value, catDirs) {
  const slugs = toCategories(value);
  if (!slugs.length) return '';
  const items = slugs
    .map(slug => ({ slug, name: catDirs[slug]?.title }))
    .sort((a, b) => collator.compare(a.name ?? a.slug, b.name ?? b.slug))
    .map(({ slug, name }) => (name
      ? `<a href="/c/${encodeURIComponent(slug)}/">${escapeHtml(name)}</a>`
      : escapeHtml(slug)));
  return `<p class="article-meta">분류: ${items.join(', ')}</p>`;
}

async function renderFilePage(root, slug) {
  const res = await fetch(FILE_INDEX);
  if (!res.ok) throw new Error(`파일 목록을 불러오지 못했습니다 (${res.status})`);
  const info = (await res.json())[slug];
  if (!info) throw new Error(`${slug} 파일을 찾을 수 없습니다`);

  const name = String(info.file ?? slug);
  const title = `파일:${info.title ?? slug}`;
  const url = assetUrl(name);
  const view = IMAGE_EXT.test(name)
    ? `<a href="${url}"><img src="${url}" alt="${escapeHtml(title)}"></a>`
    : `<a href="${url}">${escapeHtml(name)}</a>`;

  root.innerHTML = `<header class="article-header">
        <h1>${escapeHtml(title)}</h1>
      </header>
      <div class="article-body file-view">${view}</div>`;
}

async function main() {
  const root = document.getElementById('content');
  if (!root) return;
  ensureKatexCss();
  const slug = decodeURIComponent(slugOf(location.pathname) ?? '');
  const isTemplate = location.pathname.startsWith(TEMPLATE_DIR);
  
  if (location.pathname.startsWith(FILE_PAGE_DIR)) {
    try {
      await renderFilePage(root, slug);
    } catch (err) {
      root.innerHTML = `<p class="load-error">파일을 불러오지 못했습니다. ${escapeHtml(err.message)}</p>`;
      console.error(err);
    }
    return;
  }
  
  const getJson = url => fetch(url).then(r => (r.ok ? r.json() : {})).catch(() => ({}));

  try {
    const [mdRes, meta, catDirs, tplMeta] = await Promise.all([
      fetch(`${isTemplate ? TEMPLATE_MD_DIR : MD_DIR}${encodeURIComponent(slug)}.md`),
      getJson(ARTICLE_INDEX),
      getJson(CATEGORY_INDEX),
      isTemplate ? getJson(TEMPLATE_INDEX) : {},
    ]);
    if (!mdRes.ok) throw new Error(`${slug}.md를 찾을 수 없습니다 (${mdRes.status})`);

    const bySlug = new Map(Object.entries(meta).map(([k, v]) => [slugOf(k), v]));
    const info = isTemplate
      ? (tplMeta[slug] ? { title: `틀:${tplMeta[slug].title ?? slug}` } : null)
      : bySlug.get(slug);
    const header = info
      ? `<header class="article-header">
        <h1>${escapeHtml(info.title)}</h1>
        ${categoryLine(info.category, catDirs)}
      </header>`
      : '';
    const docs = bySlug.size ? new Set(bySlug.keys()) : null;
    const mdText = await mdRes.text();
    const templateMap = await loadTemplateMap(mdText, docs, slug);

    root.innerHTML = header
      + `<div class="article-body">${renderMarkdown(mdText, docs, templateMap, slug)}</div>`;

    fixRelativePaths(root);
    mergeTableCells(root);
    buildCallouts(root);
    addHeadingIds(root.querySelector('.article-body'));
    numberHeadings(root.querySelector('.article-body'));
    wrapTables(root);
    wrapImages(root.querySelector('.article-body'));
    setToc(root.querySelector('.article-body'));

    const articleBody = root.querySelector('.article-body');
    fixHeadingLinks(articleBody);
    scrollToHash(articleBody);
    addEventListener('hashchange', () => scrollToHash(articleBody));
  } catch (err) {
    root.innerHTML = `<p class="load-error">글을 불러오지 못했습니다. ${escapeHtml(err.message)}</p>`;
    console.error(err);
  }
}

main();
