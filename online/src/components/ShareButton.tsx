import { useState } from 'react';
import { getName } from '../firebase';
import { useT } from '../i18n';

// no push on the free plan: the link is both the invite and the "your turn" nudge
export function ShareButton({ id, primary, nudge }: { id: string; primary?: boolean; nudge?: string }) {
  const t = useT();
  const [copied, setCopied] = useState(false);
  const label = nudge ? t.remind(nudge) : t.sendChallenge;
  return (
    <button className={'btn' + (primary ? ' primary' : '')} onClick={handleShare}>
      {copied ? t.linkCopied : label}
    </button>
  );

  async function handleShare() {
    const url = `${location.origin}/d/${id}`;
    const me = getName() || t.someone;
    const text = nudge ? t.shareNudge(me) : t.shareChallenge(me);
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
