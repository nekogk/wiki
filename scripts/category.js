import { escapeHtml, loadJson, loadDocs, cardsHtml, fillPreviews, pickOne, CATEGORY_INDEX } from '/scripts/common.js';

const listEl = document.getElementById('post-list');
const CHOSEONG = ['ㄱ', 'ㄲ', 'ㄴ', 'ㄷ', 'ㄸ', 'ㄹ', 'ㅁ', 'ㅂ', 'ㅃ', 'ㅅ', 'ㅆ', 'ㅇ', 'ㅈ', 'ㅉ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ'];
const MERGE = { 'ㄲ': 'ㄱ', 'ㄸ': 'ㄷ', 'ㅃ': 'ㅂ', 'ㅆ': 'ㅅ', 'ㅉ': 'ㅈ' };
const OTHER = '기타';
const collator = new Intl.Collator('ko');

function groupLabel(title) {
  let ch = Array.from(title.trim())[0] ?? '';
  const code = ch.codePointAt(0);
  if (code >= 0xac00 && code <= 0xd7a3) ch = CHOSEONG[Math.floor((code - 0xac00) / 588)];
  if (CHOSEONG.includes(ch)) return MERGE[ch] ?? ch;
  if (/[a-z]/i.test(ch)) return ch.toUpperCase();
  return OTHER;
}

async function main() {
  const folder = decodeURIComponent(location.pathname.split('/').filter(Boolean).pop() ?? '');

  try {
    const [cats, docs] = await Promise.all([loadJson(CATEGORY_INDEX), loadDocs()]);
    const name = cats[folder]?.title;
    if (!name) {
      listEl.innerHTML = '<p class="list-message">알 수 없는 분류입니다</p>';
      return;
    }

    const otherCategory = d => {
      const others = d.categories.filter(c => c !== folder);
      return others.length ? cats[pickOne(others)]?.title ?? '' : '';
    };

    const members = docs
      .filter(d => d.categories.includes(folder))
      .sort((a, b) => collator.compare(a.title, b.title));

    if (!members.length) {
      listEl.innerHTML = `<h1 class="page-title">분류:${escapeHtml(name)}</h1><p class="list-message">이 분류에는 아직 문서가 없습니다</p>`;
      return;
    }

    const groups = new Map();
    for (const d of members) {
      const label = groupLabel(d.title);
      if (!groups.has(label)) groups.set(label, []);
      groups.get(label).push(d);
    }
    const rest = groups.get(OTHER);
    if (rest) {
      groups.delete(OTHER);
      groups.set(OTHER, rest);
    }

    listEl.innerHTML = `<h1 class="page-title">분류:${escapeHtml(name)}</h1>`
      + `<p class="page-intro">${escapeHtml(name)} 분류에 속하는 문서가 ${members.length}개 있습니다.</p>` + [...groups].map(([label, list]) => `
      <section class="post-section">
        <h2 class="section-label">${escapeHtml(label)}</h2>
        ${cardsHtml(list, otherCategory)}
      </section>`).join('');
    fillPreviews(listEl, docs);
  } catch (err) {
    listEl.innerHTML = '<p class="list-message">문서 목록을 불러오지 못했습니다</p>';
    console.error(err);
  }
}

main();
