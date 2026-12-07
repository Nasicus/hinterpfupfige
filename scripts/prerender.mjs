// After `vite build`: writes the start page per language as real HTML (search engines, link previews),
// the SPA shell for everything else, robots.txt and sitemap.xml.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';

const SITE = 'https://hinterpfupfige.ch';
const dist = new URL('../dist/', import.meta.url);
const { renderHome, getDict, HREFLANG, LANG_PATHS, COUNT } = await import('../dist-ssr/prerender.js');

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

// x-default is /en, not '/': '/' only forwards (by JS, to /en for unmatched languages), so it can't be a target of its own
const X_DEFAULT = SITE + LANG_PATHS.en;
const alternates = [
  ...langs.map(l => `<link rel="alternate" hreflang="${HREFLANG[l]}" href="${SITE}${LANG_PATHS[l]}">`),
  `<link rel="alternate" hreflang="x-default" href="${X_DEFAULT}">`,
].join('\n');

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

function renderPage(lang, url, extraHead = '') {
  const t = getDict(lang);
  const title = t.seoTitle(COUNT), description = t.seoDescription(COUNT);
  // WebSite: the site name Google shows above the result
  const ld = [{ '@context': 'https://schema.org', '@type': 'WebSite', name: 'Hinterpfupfige', url: `${SITE}/` }, {
    '@context': 'https://schema.org', '@type': 'WebApplication', name: 'Hinterpfupfige', url, image: `${SITE}/og.png`,
    description, inLanguage: HREFLANG[lang], applicationCategory: 'GameApplication',
    operatingSystem: 'Any', isAccessibleForFree: true, offers: { '@type': 'Offer', price: '0', priceCurrency: 'CHF' },
  }];
  const head = [
    extraHead,
    fontPreloads,
    `<title>${esc(title)}</title>`,
    `<meta name="description" content="${esc(description)}">`,
    `<link rel="canonical" href="${url}">`,
    alternates,
    renderOg(title, description, url, OG_LOCALE[lang]),
    `<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>`,
  ].filter(Boolean).join('\n');
  return setSeo(template, head)
    .replace(/<html lang="[^"]*">/, () => `<html lang="${lang}">`)
    .replace(ROOT, () => `<div id="root">${renderHome(lang)}</div>`);
}

// served for /ch, /de, /en (cleanUrls)
for (const l of langs) writeFileSync(new URL(`${LANG_PATHS[l].slice(1)}.html`, dist), renderPage(l, SITE + LANG_PATHS[l]));

// '/': forwards to the visitor's language before anything renders; the English page stays for crawlers without JS.
// Keep in sync with getInitialLang in src/i18n.tsx.
const forward = `<script>(function(){var l=(function(){try{return localStorage.getItem('hp:lang')}catch(e){}})();
if(!l){l='en';for(var i=0;i<navigator.languages.length;i++){var x=navigator.languages[i];
if(/^(gsw|de-CH|de-LI)/i.test(x)){l='gsw';break}if(/^de/i.test(x)){l='de';break}if(/^en/i.test(x))break}}
var p=${JSON.stringify(LANG_PATHS)}[l]||'/en';location.replace(p+location.search+location.hash)})()</script>`;
writeFileSync(new URL('index.html', dist), renderPage('en', X_DEFAULT, forward)); // the same page as /en, so its canonical

// duels, the game, new duel: personal or thin, keep them out of search; previews mostly come from invite links
const gsw = getDict('gsw');
writeFileSync(new URL('app.html', dist), setSeo(template, [
  `<meta name="robots" content="noindex">`,
  `<title>Hinterpfupfige</title>`,
  `<meta name="description" content="${esc(gsw.shareChallenge(gsw.someone))}">`,
  renderOg('Hinterpfupfige', gsw.shareChallenge(gsw.someone), '', OG_LOCALE.gsw),
].join('\n')));

writeFileSync(new URL('robots.txt', dist), `User-agent: *\nAllow: /\n\nSitemap: ${SITE}/sitemap.xml\n`);
const links = [...langs.map(l => `    <xhtml:link rel="alternate" hreflang="${HREFLANG[l]}" href="${SITE}${LANG_PATHS[l]}"/>`),
  `    <xhtml:link rel="alternate" hreflang="x-default" href="${X_DEFAULT}"/>`].join('\n');
writeFileSync(new URL('sitemap.xml', dist), `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${langs.map(l => `  <url>\n    <loc>${SITE}${LANG_PATHS[l]}</loc>\n${links}\n  </url>`).join('\n')}
</urlset>
`);
console.log(`prerendered ${langs.map(l => LANG_PATHS[l]).join(', ')}, /, app.html, robots.txt, sitemap.xml`);
