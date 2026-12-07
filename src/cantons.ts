// A page per canton for search: /de/kantone/zuerich, /en/cantons/zurich, and a hub per language.
// German and English only: nobody searches in dialect, and a dialect page would take the Swiss searchers' result.

import { CNAMES, CODES, T } from './data';
import type { Lang } from './i18n';

export type PageLang = 'de' | 'en';
export const PAGE_LANGS: PageLang[] = ['de', 'en'];
export type CantonRoute = { lang: PageLang; canton: number | null }; // null: the hub

// in CODES order; English searchers write Zurich, Geneva, Ticino
const NAMES_EN = ['Zurich', 'Bern', 'Lucerne', 'Uri', 'Schwyz', 'Obwalden', 'Nidwalden', 'Glarus', 'Zug', 'Fribourg', 'Solothurn',
  'Basel-Stadt', 'Basel-Landschaft', 'Schaffhausen', 'Appenzell Ausserrhoden', 'Appenzell Innerrhoden', 'St. Gallen', 'Graubünden',
  'Aargau', 'Thurgau', 'Ticino', 'Vaud', 'Valais', 'Neuchâtel', 'Geneva', 'Jura'];
const HUB: Record<PageLang, string> = { de: '/de/kantone', en: '/en/cantons' };

export const getCantonName = (c: number, lang: PageLang) => (lang === 'en' ? NAMES_EN[c] : CNAMES[c]);

function toSlug(name: string, lang: PageLang) {
  const s = name.toLowerCase();
  const plain = lang === 'de' ? s.replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue') : s;
  return plain.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z]+/g, '-').replace(/^-|-$/g, '');
}

export const getCantonPath = (lang: PageLang, canton: number | null) =>
  canton === null ? HUB[lang] : `${HUB[lang]}/${toSlug(getCantonName(canton, lang), lang)}`;

export function getCantonRoute(path: string): CantonRoute | null {
  const p = path.replace(/\/$/, '');
  for (const lang of PAGE_LANGS) {
    if (p === HUB[lang]) return { lang, canton: null };
    const c = CODES.findIndex((_, j) => getCantonPath(lang, j) === p);
    if (c >= 0) return { lang, canton: c };
  }
  return null;
}

// Swiss German readers get the German pages
export const toPageLang = (lang: Lang): PageLang => (lang === 'en' ? 'en' : 'de');

export const getTownsOf = (c: number) => T.filter(t => t.c === c); // sorted by population, like T

// canton pages link to /practice?canton=ZH and /tour?canton=ZH: that canton with all its Gemeinden, kept as that screen's setting
export function takeCantonFromUrl<S extends { canton: string; minPop: number }>(key: string, saved: S): S {
  const canton = new URLSearchParams(location.search).get('canton');
  if (!canton || !CODES.includes(canton)) return saved;
  const s = { ...saved, canton, minPop: 0 };
  localStorage.setItem(key, JSON.stringify(s));
  history.replaceState(null, '', location.pathname);
  return s;
}
