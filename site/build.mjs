/**
 * 개인정보 처리방침 페이지를 만든다.
 *
 *   docs/privacy-policy.md             → site/privacy/index.html             (최신 방침)
 *   docs/privacy-policy-YYYY-MM-DD.md  → site/privacy/YYYY-MM-DD/index.html  (이전 방침, 날짜는 그 시행일)
 *
 * 방침을 바꾸는 순서는 site/README.md에 있다. 빈칸이 남았거나, 날짜가 어긋나거나, 이전 방침
 * 링크가 끊기면 만들지 않고 멈춘다 — 배포도 함께 멈춘다.
 *
 * 방침의 원본은 마크다운 한 곳이다. 고칠 때는 그 문서만 고치고 이 스크립트를 다시 돌린다
 * (`node site/build.mjs`). 배포 워크플로가 올리기 전에 같은 일을 하므로, 생성된 HTML은
 * 저장소에 넣지 않는다.
 *
 * 방침이 쓰는 마크다운만 다룬다 — ##, 굵게, 링크, 목록, 표, 문단. 그 밖의 문법이 필요해지면
 * 라이브러리를 들이기 전에 먼저 문서를 단순하게 고친다.
 */
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const docs = join(here, '..', 'docs');
const outDir = join(here, 'privacy');

const escape = (text) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** 글 안의 꾸밈 — 이스케이프를 먼저 하고, 그 위에 태그를 얹는다 */
function inline(raw) {
  return escape(raw)
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '<a href="$2" rel="noopener">$1</a>')
    .replace(/(^|[\s(])(https?:\/\/[^\s<)]+)/g, '$1<a href="$2" rel="noopener">$2</a>')
    .replace(
      /(^|[\s(:])([\w.+-]+@[\w-]+\.[\w.-]+)/g,
      (_, before, mail) =>
        `${before}<a href="mailto:${mail}">${mail.replace('@', '<wbr>@')}</a>`, // 좁은 칸에서는 @ 앞에서 꺾는다
    );
}

const rows = (line) =>
  line
    .trim()
    .replace(/^\||\|$/g, '')
    .split('|')
    .map((cell) => cell.trim());

function render(markdown) {
  const lines = markdown.split('\n');
  const out = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    if (!line.trim()) {
      i += 1;
    } else if (line.startsWith('## ')) {
      out.push(`<h2>${inline(line.slice(3))}</h2>`);
      i += 1;
    } else if (line.trimStart().startsWith('|')) {
      const block = [];
      while (i < lines.length && lines[i].trimStart().startsWith('|')) {
        block.push(lines[i]);
        i += 1;
      }
      const [head, , ...body] = block;
      out.push(
        '<div class="table-scroll"><table><thead><tr>' +
          rows(head).map((c) => `<th>${inline(c)}</th>`).join('') +
          '</tr></thead><tbody>' +
          body
            .map((r) => `<tr>${rows(r).map((c) => `<td>${inline(c)}</td>`).join('')}</tr>`)
            .join('') +
          '</tbody></table></div>',
      );
    } else if (/^\s*- /.test(line)) {
      const items = [];
      while (i < lines.length && /^\s*- /.test(lines[i])) {
        items.push(`<li>${inline(lines[i].replace(/^\s*- /, ''))}</li>`);
        i += 1;
      }
      out.push(`<ul>${items.join('')}</ul>`);
    } else {
      const para = [];
      while (
        i < lines.length &&
        lines[i].trim() &&
        !lines[i].startsWith('## ') &&
        !lines[i].trimStart().startsWith('|') &&
        !/^\s*- /.test(lines[i])
      ) {
        para.push(lines[i].trim());
        i += 1;
      }
      out.push(`<p>${inline(para.join(' '))}</p>`);
    }
  }
  return out.join('\n');
}

/** 방침 하나를 읽는다. 시행일은 본문의 '시행일자: 2026년 10월 7일'에서 가져온다 */
function read(file) {
  const source = readFileSync(join(docs, file), 'utf8');
  const blank = source.match(/【[^】]*】/);
  if (blank) throw new Error(`docs/${file}: 채우지 않은 자리가 있어요 — ${blank[0]}`);

  const found = source.match(/시행일자:\s*((\d{4})년 (\d{1,2})월 (\d{1,2})일)/);
  if (!found) throw new Error(`docs/${file}: '시행일자: 2026년 10월 7일' 꼴의 줄이 없어요`);
  const [, label, year, month, day] = found;
  return { file, source, label, date: `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}` };
}

/**
 * 새 방침은 시행일보다 먼저 공지한다. 그동안은 이전 방침이 아직 적용 중이라, 이전 방침의
 * 안내는 '지났다'가 아니라 **언제부터 새 방침이 적용되는지**를 말한다 — 시행일 전후 모두 맞다.
 */
function page(policy, next) {
  const archived = Boolean(next);
  const title = archived ? '이전 개인정보 처리방침' : '개인정보 처리방침';
  const notice = archived
    ? `
      <p class="notice">이전 방침이에요. ${next.label}부터는 새 방침이 적용돼요. <a href="/privacy/">최신 방침 보기</a></p>`
    : '';
  return `<!doctype html>
<html lang="ko">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${title} — Reread</title>
  <meta name="description" content="Reread 앱의 개인정보 처리방침입니다." />
  <meta name="theme-color" content="#fdfbf7" />
  <link rel="icon" href="/favicon.png" />
  <link rel="canonical" href="https://reread.cloud/privacy${archived ? `/${policy.date}/` : ''}" />
  <link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css" />
  <link rel="stylesheet" href="/style.css" />
</head>
<body>
  <div class="wrap">
    <header class="top">
      <a class="wordmark" href="/">Reread</a>
      <nav><a href="/">홈</a></nav>
    </header>

    <main class="doc">
      <h1>${title}</h1>
      <p class="updated">시행일 ${policy.label}</p>${notice}
${render(policy.source)}
    </main>

    <footer>
      <p><a href="/">Reread 홈</a> · <a href="mailto:support.woogie@gmail.com">support.woogie@gmail.com</a></p>
      <p>© 2026 woogie · Reread</p>
    </footer>
  </div>
</body>
</html>
`;
}

const current = read('privacy-policy.md');
const archive = readdirSync(docs)
  .filter((file) => /^privacy-policy-\d{4}-\d{2}-\d{2}\.md$/.test(file))
  .sort()
  .map(read);
const policies = [...archive, current];

policies.forEach((policy, i) => {
  if (policy !== current && policy.file !== `privacy-policy-${policy.date}.md`)
    throw new Error(`docs/${policy.file}: 파일 이름과 본문의 시행일(${policy.date})이 달라요`);
  if (i > 0 && policy.date <= policies[i - 1].date)
    throw new Error(`docs/${policy.file}: 시행일이 docs/${policies[i - 1].file}보다 늦어야 해요`);
  for (const [, date] of policy.source.matchAll(/reread\.cloud\/privacy\/([^)\s/]+)/g))
    if (!archive.some((old) => old.date === date))
      throw new Error(`docs/${policy.file}: 이전 방침 ${date}의 원본이 없어요`);
});

rmSync(outDir, { recursive: true, force: true });
policies.forEach((policy, i) => {
  const dir = policy === current ? outDir : join(outDir, policy.date);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'index.html'), page(policy, policies[i + 1]));
  console.log(`docs/${policy.file} → ${join(dir, 'index.html')}`);
});
