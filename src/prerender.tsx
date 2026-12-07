// Build-time entry (vite build --ssr): renders the start page per language and the canton pages for scripts/prerender.mjs
import { renderToString } from 'react-dom/server';
import { getCantonName, getCantonPath, getTownsOf, PAGE_LANGS, type CantonRoute } from './cantons';
import { CODES, T } from './data';
import { formatNumber } from './geo';
import { getDict, HREFLANG, LangProvider, LANG_PATHS, type Lang } from './i18n';
import { CantonPage } from './screens/Canton';
import { Home } from './screens/Home';

export { getCantonPath, getDict, HREFLANG, LANG_PATHS, PAGE_LANGS };
export const COUNT = formatNumber(T.length);
export const CANTON_COUNT = CODES.length;

export const renderHome = (lang: Lang) => renderToString(<LangProvider initial={lang}><Home uid={null} /></LangProvider>);
export const renderCanton = (route: CantonRoute) => renderToString(<LangProvider initial={route.lang}><CantonPage route={route} /></LangProvider>);

// crumbs: the names in the breadcrumb, start page → hub → canton
export function getCantonHead({ lang, canton }: CantonRoute) {
  const t = getDict(lang);
  const crumbs = { home: 'Hinterpfupfige', hub: t.hubHeading, canton: '' };
  if (canton === null) return { title: t.hubTitle, description: t.hubDescription(COUNT), crumbs };
  const name = getCantonName(canton, lang), towns = getTownsOf(canton), n = formatNumber(towns.length);
  return {
    title: t.cantonTitle(name, n),
    description: t.cantonDescription(name, n, towns[0].name, towns[towns.length - 1].name),
    crumbs: { ...crumbs, canton: t.cantonOf(name) },
  };
}
