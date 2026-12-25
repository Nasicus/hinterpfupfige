import { useEffect, useState, type MouseEvent, type ReactNode } from 'react';

export function go(path: string, replace = false) {
  if (replace) history.replaceState(null, '', path);
  else history.pushState(null, '', path);
  dispatchEvent(new PopStateEvent('popstate'));
  scrollTo(0, 0);
}

let currentPath = '';
let previousPath = '';

// the page this one was reached from, by a link or the browser's back; '' after a load
export function getPreviousPath() {
  return previousPath;
}

export function usePath() {
  const [path, setPath] = useState(location.pathname);
  useEffect(() => {
    currentPath = location.pathname;
    const handlePopState = () => {
      if (location.pathname !== currentPath) previousPath = currentPath;
      currentPath = location.pathname;
      setPath(currentPath);
    };
    addEventListener('popstate', handlePopState);
    return () => removeEventListener('popstate', handlePopState);
  }, []);
  return path;
}

export function Link({ to, className, children }: { to: string; className?: string; children: ReactNode }) {
  return <a href={to} className={className} onClick={handleClick}>{children}</a>;

  function handleClick(e: MouseEvent) {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    e.preventDefault();
    go(to);
  }
}

export function useTitle(title: string) {
  useEffect(() => { document.title = title; }, [title]);
}
