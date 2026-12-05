// Build-time entry (vite build --ssr): renders the start page per language for scripts/prerender.mjs
import { renderToString } from 'react-dom/server';
import { getDict, LangProvider, LANG_PATHS, type Lang } from './i18n';
import { Home } from './screens/Home';

export { getDict, LANG_PATHS };

export const renderHome = (lang: Lang) => renderToString(<LangProvider initial={lang}><Home uid={null} email={null} /></LangProvider>);
