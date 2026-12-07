/* =========================================================================
   আদ দাওয়াহ — netlify/lib/seo.js

   লেখার পাতা (/lekha/<id>) আর sitemap.xml বানানোর সাধারণ কোড।
   দুটো edge function (netlify/edge-functions/) এটা ব্যবহার করে।

   কনটেন্ট আসে গিটহাব থেকে, সাইট যেভাবে পড়ে ঠিক সেভাবে — তাই প্যানেলে
   নতুন লেখা দিলে deploy ছাড়াই সেটার পাতা ও sitemap তৈরি হয়ে যায়।
   ========================================================================= */

export const SITE_URL = 'https://addawahglobal.org';
const GH_RAW = 'https://raw.githubusercontent.com/addawahmagazine/Ad-Dawah/main/content/';
const NAMES = ['articles', 'categories', 'authors', 'issues'];

/* ---------- কনটেন্ট লোড (এক মিনিটের জন্য মনে রাখা হয়) ---------- */
let cache = null, cacheAt = 0;

async function getJSON(name, origin){
  const minute = Math.floor(Date.now() / 60000);
  try{
    const r = await fetch(`${GH_RAW}${name}.json?m=${minute}`, { signal: AbortSignal.timeout(3500) });
    if (r.ok) return await r.json();
  }catch(e){ /* নিচের বিকল্পে যাবে */ }
  // গিটহাব না পেলে সাইটের নিজের কপি
  const r = await fetch(`${origin}/content/${name}.json`);
  if (!r.ok) throw new Error(`content/${name}.json — ${r.status}`);
  return r.json();
}

export async function loadContent(origin){
  if (cache && Date.now() - cacheAt < 60000) return cache;
  const [arts, cats, auths, issues] = await Promise.all(NAMES.map(n => getJSON(n, origin)));
  cache = {
    articles:   arts.articles     || [],
    categories: cats.categories   || [],
    authors:    auths.authors     || [],
    issues:     issues.issues     || [],
  };
  cacheAt = Date.now();
  return cache;
}

/* ---------- ছোট সাহায্যকারী ---------- */
const BN_DIGITS = ['০','১','২','৩','৪','৫','৬','৭','৮','৯'];
const bn = v => String(v).replace(/[0-9]/g, d => BN_DIGITS[+d]);
export const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const absUrl = u => !u ? '' : /^https?:\/\//.test(u) ? u : SITE_URL + (u.startsWith('/') ? '' : '/') + u;

export function articleInfo(a, data){
  const cat    = data.categories.find(c => c.id === a.cat) || null;
  const issue  = data.issues.find(i => i.id === a.issue) || null;
  const guest  = String(a.guest || '').trim();
  const author = guest || (data.authors.find(x => x.id === a.author) || {}).name || '';
  return { cat, issue, author };
}

/* CMS-এর সাজসজ্জার চিহ্ন (**, *, __, [লিংক](url)) সরিয়ে সাধারণ লেখা */
const plain = t => String(t || '')
  .replace(/\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)/g, '$1')
  .replace(/\*\*\*|\*\*|\*|__/g, '')
  .replace(/\s+/g, ' ')
  .trim();

const cut = (t, n) => t.length > n ? t.slice(0, n).replace(/\s+\S*$/, '') + '…' : t;

/* বিবরণ (meta description)।
   নিয়ম: খণ্ডন ব্লকের "দাবি" কখনো এখানে আসবে না — শুধু সম্পাদকের লেখা
   সংক্ষিপ্তসার, নয়তো সাধারণ অনুচ্ছেদ (para) থেকে নেওয়া হয়। */
export function descriptionOf(a){
  let t = plain(a.excerpt);
  if (!t){
    const first = (a.body || []).find(b => b.type === 'para' && plain(b.text));
    t = plain(first?.text);
  }
  return cut(t || 'আদ দাওয়াহ — কুরআন ও সুন্নাহর আলোকে পরিচালিত ত্রৈমাসিক ইসলামী পত্রিকা।', 160);
}

/* ---------- লেখার মূল অংশ HTML (app.js-এর bodyHTML-এর সরল রূপ) ---------- */
function rich(txt){
  let h = esc(String(txt || ''));
  h = h.replace(/\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
  h = h.replace(/\*\*\*(?!\s)([^\n]*?[^\s*])\*\*\*/g, '<strong><em>$1</em></strong>');
  h = h.replace(/\*\*(?!\s)([^\n]*?[^\s*])\*\*/g, '<strong>$1</strong>');
  h = h.replace(/(^|[^*])\*(?!\s)([^*\n]*?[^\s*])\*(?!\*)/g, '$1<em>$2</em>');
  h = h.replace(/__(?!\s)([^_\n]*[^\s_])__/g, '<u>$1</u>');
  h = h.replace(/\n{2,}/g, '</p><p>').replace(/\n/g, '<br>');
  return h;
}
const AR_RE = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/g;
const BN_RE = /[\u0980-\u09FF]/g;
function langOf(txt){
  const t = String(txt || '');
  const ar = (t.match(AR_RE) || []).length, b = (t.match(BN_RE) || []).length;
  if (!ar && !b) return null;
  return ar >= b * 2 ? 'ar' : 'bn';
}
function segments(text){
  const out = [];
  for (const block of String(text || '').split(/\n\s*\n/)){
    let cur = null;
    for (const line of block.split('\n')){
      if (!line.trim()) continue;
      const lg = langOf(line) || (cur && cur.lang) || 'bn';
      if (cur && cur.lang === lg) cur.lines.push(line);
      else { cur = { lang: lg, lines: [line] }; out.push(cur); }
    }
  }
  return out.map(sg => ({ ar: sg.lang === 'ar', text: sg.lines.join('\n') }));
}
function blockAttrs(b, ar){
  const cls = [];
  if (b.size && b.size !== 'normal') cls.push('para--' + b.size);
  if (b.align && b.align !== 'auto') cls.push('al-' + b.align);
  if (ar) cls.push('ar');
  return (cls.length ? ` class="${esc(cls.join(' '))}"` : '') + (ar ? ' lang="ar" dir="rtl"' : '');
}
const parasHTML = (text, b = {}) => segments(text).map(sg => `<p${blockAttrs(b, sg.ar)}>${rich(sg.text)}</p>`).join('');

function bodyHTML(blocks){
  let qn = 0;
  return (blocks || []).map(b => {
    if (b.type === 'qa'){
      qn++;
      return `<section class="qna" id="q-${qn}">
        <div class="qna__q"><span class="qna__num">প্রশ্ন-${bn(qn)}</span><h3 class="qna__qt">${esc(b.question || '')}</h3></div>
        <div class="qna__a"><span class="qna__lbl">উত্তর</span>${parasHTML(b.answer || '')}</div>
      </section>`;
    }
    if (b.type === 'heading') return `<h3${blockAttrs(b, langOf(b.text) === 'ar')}>${esc(b.text)}</h3>`;
    if (b.type === 'quote'){
      const segs = segments(b.text);
      const allAr = segs.length && segs.every(sg => sg.ar);
      return `<blockquote${allAr ? ' class="ar" lang="ar" dir="rtl"' : ''}>${parasHTML(b.text)}${b.source ? `<footer dir="ltr">${esc(b.source)}</footer>` : ''}</blockquote>`;
    }
    if (b.type === 'image') return `<figure class="art__fig"><img src="${esc(b.src)}" alt="${esc(b.caption || '')}" loading="lazy">${b.caption ? `<figcaption>${esc(b.caption)}</figcaption>` : ''}</figure>`;
    if (b.type === 'refute') return `<div class="refute">
        <div class="refute__claim"><span class="refute__lbl">দাবি</span>${parasHTML(b.claim)}</div>
        <div class="refute__answer"><span class="refute__lbl">জবাব</span>${parasHTML(b.answer)}</div>
      </div>`;
    return parasHTML(b.text, b);
  }).join('');
}

/* মোডালের ভেতরের লেখা — app.js-এর openArticle যা দেখায় তার মতোই,
   যাতে JS চালু হয়ে নতুন করে আঁকলে পাতা লাফিয়ে না ওঠে */
export function articleHTML(a, info){
  const { cat, issue, author } = info;
  const source = issue
    ? `${esc(issue.label)}${a.page ? ` • পৃষ্ঠা ${bn(a.page)}` : ''} ॥ ${esc(issue.greg)}`
    : 'কেবল ওয়েবসাইটে প্রকাশিত';
  const hero = a.thumb ? `<figure class="art__hero"><img src="${esc(a.thumb)}" alt="${esc(a.title)}"></figure>` : '';
  return `${hero}
    ${cat?.name ? `<p class="art__cat" style="color:${esc(cat.color)}">${esc(cat.name)}</p>` : ''}
    <h1 class="art__h" id="modalTitle">${esc(a.title)}</h1>
    <div class="art__meta">
      <span>${esc(author)}</span>
      <span>${source}</span>
      ${a.read ? `<span>পড়তে ${bn(a.read)} মিনিট</span>` : ''}
    </div>
    <div class="art__body">${bodyHTML(a.body)}</div>`;
}

/* ---------- index.html-এ লেখার তথ্য বসানো ---------- */
const setMeta = (html, attr, key, value) => {
  const re = new RegExp(`(<meta ${attr}="${key}" content=")[^"]*(">)`);
  return re.test(html)
    ? html.replace(re, `$1${esc(value)}$2`)
    : html.replace('</head>', `<meta ${attr}="${key}" content="${esc(value)}">\n</head>`);
};

export function pageHTML(html, a, data){
  const info = articleInfo(a, data);
  const url = `${SITE_URL}/lekha/${a.id}`;
  const title = `${a.title} — আদ দাওয়াহ`;
  const desc = descriptionOf(a);
  const image = absUrl(a.thumb || info.issue?.cover) || `${SITE_URL}/assets/og-cover.jpg`;

  const ld = {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: cut(String(a.title || ''), 110),
    description: desc,
    inLanguage: 'bn',
    url,
    mainEntityOfPage: url,
    image: [image],
    ...(info.author ? { author: { '@type': 'Person', name: info.author } } : {}),
    ...(info.cat?.name ? { articleSection: info.cat.name } : {}),
    publisher: { '@type': 'Organization', name: 'আদ দাওয়াহ', logo: { '@type': 'ImageObject', url: `${SITE_URL}/assets/icons/icon-512.png` } },
    ...(info.issue ? { isPartOf: { '@type': 'PublicationIssue', name: info.issue.label, isPartOf: { '@type': 'Periodical', name: 'আদ দাওয়াহ', url: `${SITE_URL}/` } } } : {}),
  };

  // relative ঠিকানা (assets/, content/) যেন /lekha/... থেকেও ঠিক জায়গায় যায়
  html = html.replace('<meta charset="utf-8">', '<meta charset="utf-8">\n<base href="/">');
  html = html.replace(/<title>[^<]*<\/title>/, `<title>${esc(title)}</title>`);
  html = setMeta(html, 'name', 'description', desc);
  html = html.replace(/<link rel="canonical" href="[^"]*">/, `<link rel="canonical" href="${url}">`);
  html = setMeta(html, 'property', 'og:type', 'article');
  html = setMeta(html, 'property', 'og:title', a.title);
  html = setMeta(html, 'property', 'og:description', desc);
  html = setMeta(html, 'property', 'og:url', url);
  html = setMeta(html, 'property', 'og:image', image);
  if (a.thumb || info.issue?.cover){
    // প্রচ্ছদের মাপ জানা নেই — ভুল মাপ দেওয়ার চেয়ে না দেওয়া ভালো
    html = html.replace(/<meta property="og:image:(width|height|type)" content="[^"]*">\r?\n?/g, '');
  }
  html = html.replace('</head>',
    `<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>\n</head>`);

  // লেখাটি মোডালে আগে থেকেই বসানো থাকে — গুগল ও পাঠক দুজনেই সঙ্গে সঙ্গে দেখেন
  html = html.replace('<div class="modal" id="modal" hidden>', '<div class="modal" id="modal">');
  html = html.replace('<div class="modal__body" id="modalBody"></div>',
    `<div class="modal__body" id="modalBody"><article>${articleHTML(a, info)}</article></div>`);
  return html;
}

export function notFoundHTML(html){
  html = html.replace('<meta charset="utf-8">', '<meta charset="utf-8">\n<base href="/">\n<meta name="robots" content="noindex">');
  html = html.replace(/<title>[^<]*<\/title>/, '<title>লেখাটি পাওয়া যায়নি — আদ দাওয়াহ</title>');
  return html;
}

/* ---------- sitemap.xml ---------- */
export function sitemapXML(data){
  const urls = [`${SITE_URL}/`, ...data.articles.filter(a => a.id).map(a => `${SITE_URL}/lekha/${encodeURIComponent(a.id)}`)];
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((u, k) => `  <url><loc>${esc(u)}</loc>${k === 0 ? '<priority>1.0</priority>' : ''}</url>`).join('\n')}
</urlset>
`;
}
