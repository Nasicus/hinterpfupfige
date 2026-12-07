// Build-time entry (vite build --ssr): renders the start page per language for scripts/prerender.mjs
import { renderToString } from 'react-dom/server';
import { T } from './data';
import { formatNumber } from './geo';
import { getDict, HREFLANG, LangProvider, LANG_PATHS, type Lang } from './i18n';
import { Home } from './screens/Home';

export { getDict, HREFLANG, LANG_PATHS };
export const COUNT = formatNumber(T.length);

export const renderHome = (lang: Lang) => renderToString(<LangProvider initial={lang}><Home uid={null} /></LangProvider>);
