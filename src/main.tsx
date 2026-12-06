import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/archivo/wdth.css';
import '@fontsource-variable/inter';
import './styles.css';
import { App } from './App';
import { LangProvider } from './i18n';

// a tab from before a deploy asks for code chunks that no longer exist: reload instead of a blank page
addEventListener('vite:preloadError', () => location.reload());

createRoot(document.getElementById('root')!).render(<StrictMode><LangProvider><App /></LangProvider></StrictMode>);
