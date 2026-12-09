import {
  renderMarkdown, fixRelativePaths, ensureKatexCss, escapeHtml, slugOf, toCategories, stripFrontmatter, stripTemplates,
  WIKI_DIR, MD_DIR, ARTICLE_INDEX, CATEGORY_INDEX,
} from '/scripts/article.js';

export { escapeHtml, CATEGORY_INDEX };

const OVERVIEW = /^#{1,6}[ \t]+(?:\d+\.[ \t]*)?개요[ \t]*$/m;
const NEXT_HEADING = /^#{1,6}[ \t]/m;
const ICON_MAX_REM = 1.5;
const docUrl = slug => `${WIKI_DIR}${encodeURIComponent(slug)}/`;
const mdUrl = slug => `${MD_DIR}${encodeURIComponent(slug)}.md`;

export function pickOne(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

export async function loadJson(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url} 응답 ${res.status}`);
  return res.json();
}

export async function loadDocs() {
  const data = await loadJson(ARTICLE_INDEX);
  return Object.entries(data).map(([key, info]) => {
    const slug = slugOf(key);
    return { slug, title: String(info.title ?? slug), categories: toCategories(info.category) };
  });
}

function previewSource(src) {
  let body = stripTemplates(stripFrontmatter(src));
  const m = OVERVIEW.exec(body);
  if (m) {
    body = body.slice(m.index + m[0].length);
    const next = NEXT_HEADING.exec(body);
    if (next) body = body.slice(0, next.index);
  }
  return body.trim();
}

function unwrapFormatting(node) {
  for (const child of [...node.children]) {
    if (child.tagName === 'IMG' || child.classList.contains('katex')) continue;
    unwrapFormatting(child);
    child.replaceWith(...child.childNodes);
  }
}

function renderPreview(src, docs) {
  const tmp = document.createElement('div');
  tmp.innerHTML = renderMarkdown(previewSource(src), docs);
  fixRelativePaths(tmp);

  const out = document.createElement('div');
  for (const p of tmp.querySelectorAll(':scope > p')) {
    p.querySelectorAll('.math-display').forEach(el => el.replaceWith(' … '));
    p.querySelectorAll('iframe, br').forEach(el => el.replaceWith(' '));
    p.querySelectorAll('img').forEach(img => {
      const h = img.style.height;
      if (!(h.endsWith('rem') && parseFloat(h) <= ICON_MAX_REM)) img.replaceWith(' ');
    });
    unwrapFormatting(p);
    if (!p.textContent.trim() && !p.querySelector('img, .katex')) continue;
    if (out.hasChildNodes()) out.append(' ');
    out.append(...p.childNodes);
  }

  out.normalize();
  if (out.firstChild?.nodeType === Node.TEXT_NODE) out.firstChild.data = out.firstChild.data.trimStart();
  if (out.lastChild?.nodeType === Node.TEXT_NODE) out.lastChild.data = out.lastChild.data.trimEnd();
  return out;
}

async function fillPreview(el, docs) {
  try {
    const res = await fetch(mdUrl(el.dataset.slug));
    if (!res.ok) throw new Error(res.status);
    const out = renderPreview(await res.text(), docs);
    if (out.hasChildNodes()) el.replaceChildren(...out.childNodes);
    else el.remove();
  } catch (err) {
    console.error(err);
    el.remove();
  }
}

export function cardsHtml(docs, side) {
  return `
        <ol class="post-cards">
          ${docs.map(d => {
            const s = side(d);
            return `
          <li>
            <a class="post-card" href="${docUrl(d.slug)}">
              <div class="post-head">
                <h3 class="post-title">${escapeHtml(d.title)}</h3>
                ${s ? `<span class="post-category">${escapeHtml(s)}</span>` : ''}
              </div>
              <p class="post-preview" data-slug="${escapeHtml(d.slug)}"></p>
            </a>
          </li>`;
          }).join('')}
        </ol>`;
}

export function fillPreviews(root, docs) {
  ensureKatexCss();
  const known = new Set(docs.map(d => d.slug));
  root.querySelectorAll('.post-preview').forEach(el => fillPreview(el, known));
}
