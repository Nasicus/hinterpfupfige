// After `vite build`: writes the start page per language and the canton pages as real HTML (search engines, link
// previews), the SPA shell for everything else, robots.txt and sitemap.xml.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';

const SITE = 'https://hinterpfupfige.ch';
const dist = new URL('../dist/', import.meta.url);
const { renderHome, renderCanton, getCantonHead, getCantonPath, getDict, HREFLANG, LANG_PATHS, PAGE_LANGS, CANTON_COUNT, COUNT } =
  await import('../dist-ssr/prerender.js');

const OG_LOCALE = { gsw: 'de_CH', de: 'de_DE', en: 'en_US' };
const langs = Object.keys(LANG_PATHS);
const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
const template = readFileSync(new URL('index.html', dist), 'utf8');
const SEO = /<!--seo-->[\s\S]*?<!--\/seo-->/, ROOT = '<div id="root"></div>';
// a template that was already prerendered would get the forward script into every page: a reload loop
if (!SEO.test(template) || !template.includes(ROOT)) throw new Error('dist/index.html is not a fresh vite build');
const setSeo = (html, head) => html.replace(SEO, () => head);

// the sign's and the text's font, latin only: without a preload they arrive after the CSS and the h1 swaps late
const fontPreloads = readdirSync(new URL('assets/', dist))
  .filter(f => /^(archivo-latin-wdth|inter-latin-wght)-normal-.*\.woff2$/.test(f))
  .map(f => `<link rel="preload" href="/assets/${f}" as="font" type="font/woff2" crossorigin>`).join('\n');
if (!fontPreloads) throw new Error('font files not found in dist/assets');

// x-default is the English page, not '/': '/' only forwards (by JS, to /en for unmatched languages), so it can't be a target of its own
const X_DEFAULT = SITE + LANG_PATHS.en;
const renderLd = nodes => `<script type="application/ld+json">${JSON.stringify(nodes).replace(/</g, '\\u003c')}</script>`;

function renderOg(title, description, url, locale) {
  return [
    `<meta property="og:type" content="website">`,
    `<meta property="og:site_name" content="Hinterpfupfige">`,
    `<meta property="og:title" content="${esc(title)}">`,
    `<meta property="og:description" content="${esc(description)}">`,
    url && `<meta property="og:url" content="${url}">`,
    `<meta property="og:image" content="${SITE}/og.png">`,
    `<meta property="og:image:width" content="1200">`,
    `<meta property="og:image:height" content="630">`,
    `<meta property="og:image:alt" content="Hinterpfupfige: Wo isch das Kaff?">`,
    `<meta property="og:locale" content="${locale}">`,
    `<meta name="twitter:card" content="summary_large_image">`,
  ].filter(Boolean).join('\n');
}

// alternates: hreflang → URL, x-default included
function renderPage({ lang, url, title, description, alternates, nodes, body, extraHead = '' }) {
  const head = [
    extraHead,
    fontPreloads,
    `<title>${esc(title)}</title>`,
    `<meta name="description" content="${esc(description)}">`,
    `<link rel="canonical" href="${url}">`,
    ...Object.entries(alternates).map(([h, u]) => `<link rel="alternate" hreflang="${h}" href="${u}">`),
    renderOg(title, description, url, OG_LOCALE[lang]),
    renderLd(nodes),
  ].filter(Boolean).join('\n');
  return setSeo(template, head)
    .replace(/<html lang="[^"]*">/, () => `<html lang="${lang}">`)
    .replace(ROOT, () => `<div id="root">${body}</div>`);
}

const homeAlternates = { ...Object.fromEntries(langs.map(l => [HREFLANG[l], SITE + LANG_PATHS[l]])), 'x-default': X_DEFAULT };
function getHomePage(lang, url) {
  const t = getDict(lang);
  const title = t.seoTitle(COUNT), description = t.seoDescription(COUNT);
  return {
    lang, url, title, description, alternates: homeAlternates, body: renderHome(lang),
    // WebSite: the site name Google shows above the result
    nodes: [{ '@context': 'https://schema.org', '@type': 'WebSite', name: 'Hinterpfupfige', url: `${SITE}/` }, {
      '@context': 'https://schema.org', '@type': 'WebApplication', name: 'Hinterpfupfige', url, image: `${SITE}/og.png`,
      description, inLanguage: HREFLANG[lang], applicationCategory: 'GameApplication',
      operatingSystem: 'Any', isAccessibleForFree: true, offers: { '@type': 'Offer', price: '0', priceCurrency: 'CHF' },
    }],
  };
}

// German and English only (src/cantons.ts); canton null is the hub
function getCantonPage(lang, canton) {
  const url = SITE + getCantonPath(lang, canton);
  const { title, description, crumbs } = getCantonHead({ lang, canton });
  return {
    lang, url, title, description, body: renderCanton({ lang, canton }),
    alternates: { ...Object.fromEntries(PAGE_LANGS.map(l => [l, SITE + getCantonPath(l, canton)])), 'x-default': SITE + getCantonPath('en', canton) },
    nodes: [{
      '@context': 'https://schema.org', '@type': 'BreadcrumbList',
      itemListElement: [[crumbs.home, SITE + LANG_PATHS[lang]], [crumbs.hub, SITE + getCantonPath(lang, null)], ...(canton === null ? [] : [[crumbs.canton, url]])]
        .map(([name, item], k) => ({ '@type': 'ListItem', position: k + 1, name, item })),
    }],
  };
}

const pages = [
  ...langs.map(l => getHomePage(l, SITE + LANG_PATHS[l])),
  ...PAGE_LANGS.flatMap(l => [null, ...Array.from({ length: CANTON_COUNT }, (_, c) => c)].map(c => getCantonPage(l, c))),
];
// served by cleanUrls: /de/kantone/zuerich from de/kantone/zuerich.html, next to de/kantone.html
for (const p of pages) {
  const file = new URL(`${p.url.slice(SITE.length + 1)}.html`, dist);
  mkdirSync(new URL('.', file), { recursive: true });
  writeFileSync(file, renderPage(p));
}

// '/': forwards to the visitor's language before anything renders; the English page stays for crawlers without JS.
// Keep in sync with getInitialLang in src/i18n.tsx.
const forward = `<script>(function(){var l=(function(){try{return localStorage.getItem('hp:lang')}catch(e){}})();
if(!l){l='en';for(var i=0;i<navigator.languages.length;i++){var x=navigator.languages[i];
if(/^(gsw|de-CH|de-LI)/i.test(x)){l='gsw';break}if(/^de/i.test(x)){l='de';break}if(/^en/i.test(x))break}}
var p=${JSON.stringify(LANG_PATHS)}[l]||'/en';location.replace(p+location.search+location.hash)})()</script>`;
writeFileSync(new URL('index.html', dist), renderPage({ ...getHomePage('en', X_DEFAULT), extraHead: forward })); // the same page as /en, so its canonical

// The app's pages: personal or thin, kept out of search. What counts is their link previews: invite links for duels,
// shared results for the daily (served by cleanUrls).
const gsw = getDict('gsw');
const writeShell = (file, title, description, url) => writeFileSync(new URL(file, dist), setSeo(template, [
  `<meta name="robots" content="noindex">`,
  `<title>${esc(title)}</title>`,
  `<meta name="description" content="${esc(description)}">`,
  renderOg(title, description, url, OG_LOCALE.gsw),
].join('\n')));
writeShell('app.html', 'Hinterpfupfige', gsw.shareChallenge(gsw.someone), '');
writeShell('daily.html', `${gsw.daily} · Hinterpfupfige`, gsw.dailyIntro, `${SITE}/daily`);

writeFileSync(new URL('robots.txt', dist), `User-agent: *\nAllow: /\n\nSitemap: ${SITE}/sitemap.xml\n`);
writeFileSync(new URL('sitemap.xml', dist), `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${pages.map(p => `  <url>\n    <loc>${p.url}</loc>\n${Object.entries(p.alternates)
    .map(([h, u]) => `    <xhtml:link rel="alternate" hreflang="${h}" href="${u}"/>`).join('\n')}\n  </url>`).join('\n')}
</urlset>
`);
console.log(`prerendered ${pages.length} pages, /, app.html, daily.html, robots.txt, sitemap.xml`);
