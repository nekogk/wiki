import { initSearch } from '/scripts/search.js';

export const SITE_NAME = '다냐위키';
const COPYRIGHT = '© 2026 Raeyon Kim. All rights reserved.';
const WIDE = matchMedia('(min-width: 64rem)');

function headerHtml() {
  return `
    <header class="site-header">
      <a href="/" class="site-logo">
        <img src="/icon.svg" alt="">
        <span>${SITE_NAME}</span>
      </a>
    </header>`;
}

function footerHtml() {
  return `
    <footer>
      <p>${COPYRIGHT}</p>
    </footer>`;
}

function sideHtml() {
  return `
  <aside class="site-side">
    <div class="site-side-inner">
      <div class="site-side-search"></div>
      <div class="site-theme" role="group" aria-label="테마">
        <button type="button" class="theme-btn" data-theme-choice="system">시스템</button>
        <button type="button" class="theme-btn" data-theme-choice="light">라이트</button>
        <button type="button" class="theme-btn" data-theme-choice="dark">다크</button>
      </div>
      <nav class="site-toc" aria-label="목차" hidden></nav>
    </div>
  </aside>`;
}

function placeSearch(header, slot) {
  const box = document.querySelector('.site-search');
  if (!box) return;
  const target = WIDE.matches ? slot : header;
  if (box.parentElement === target) return;
  const focused = box.contains(document.activeElement);
  target.append(box);
  if (focused) box.querySelector('input')?.focus();
}

let tocSource = null;

export function setToc(body) {
  tocSource = body;
  renderToc();
}

function renderToc() {
  const nav = document.querySelector('.site-toc');
  if (!nav) return;

  const heads = tocSource ? [...tocSource.querySelectorAll('h2[data-num], h3[data-num], h4[data-num], h5[data-num], h6[data-num]')] : [];
  if (!heads.length) {
    nav.hidden = true;
    nav.replaceChildren();
    return;
  }

  const ol = document.createElement('ol');
  ol.className = 'site-toc-list';
  for (const h of heads) {
    const num = h.dataset.num;
    const text = h.dataset.title ?? h.textContent.trim();

    const li = document.createElement('li');
    li.className = 'site-toc-item';
    li.style.setProperty('--depth', h.dataset.depth ?? 0);

    const a = document.createElement('a');
    a.href = `#${encodeURIComponent(h.id)}`;
    a.title = `${num} ${text}`;

    const numEl = document.createElement('span');
    numEl.className = 'site-toc-num';
    numEl.textContent = num;
    const textEl = document.createElement('span');
    textEl.className = 'site-toc-text';
    textEl.textContent = text;

    a.append(numEl, textEl);
    li.append(a);
    ol.append(li);
  }
  nav.replaceChildren(ol);
  nav.hidden = false;
}

function initLayout() {
  const container = document.querySelector('.container');
  if (!container) return;

  if (!container.querySelector(':scope > .site-header')) container.insertAdjacentHTML('afterbegin', headerHtml());
  if (!container.querySelector(':scope > footer')) container.insertAdjacentHTML('beforeend', footerHtml());

  const header = container.querySelector(':scope > .site-header');
  initSearch(header);

  if (!document.querySelector('.site-side')) container.insertAdjacentHTML('afterend', sideHtml());
  const side = document.querySelector('.site-side');
  const slot = side.querySelector('.site-side-search');

  window.wikiTheme?.sync();
  placeSearch(header, slot);
  WIDE.addEventListener('change', () => placeSearch(header, slot));
  renderToc();
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initLayout);
else initLayout();
