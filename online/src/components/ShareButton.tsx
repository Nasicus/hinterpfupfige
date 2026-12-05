import { useState } from 'react';
import { getName } from '../firebase';

// no push on the free plan: the link is both the invite and the "your turn" nudge
export function ShareButton({ id, primary, nudge }: { id: string; primary?: boolean; nudge?: string }) {
  const [copied, setCopied] = useState(false);
  const label = nudge ? `Remind ${nudge}` : 'Send challenge link';
  return (
    <button className={'btn' + (primary ? ' primary' : '')} onClick={handleShare}>
      {copied ? 'Link copied' : label}
    </button>
  );

  async function handleShare() {
    const url = `${location.origin}/d/${id}`;
    const me = getName() || 'Someone';
    const text = nudge ? `${me} is waiting for you in our Gemeinde duel. Your turn!` : `${me} challenges you to a Gemeinde duel. Wo isch das Kaff?`;
    if (navigator.share) {
      try { await navigator.share({ title: 'Hinterpfupfige', text, url }); return; } catch (e) {
        if ((e as Error).name === 'AbortError') return;
      }
    }
    await navigator.clipboard.writeText(`${text} ${url}`);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }
}
