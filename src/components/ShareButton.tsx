import { useState } from 'react';
import { getChallengeText, type Duel } from '../duel';
import { getName } from '../firebase';
import { useT } from '../i18n';

// the link is both the invite and the "your turn" nudge, for those without push
export function ShareButton({ d, primary, nudge }: { d: Duel; primary?: boolean; nudge?: string }) {
  const t = useT();
  const [copied, setCopied] = useState(false);
  const label = nudge ? t.remind(nudge) : t.sendChallenge;
  return (
    <button className={'btn' + (primary ? ' primary' : '')} onClick={handleShare}>
      {copied ? t.linkCopied : label}
    </button>
  );

  async function handleShare() {
    const url = `${location.origin}/d/${d.id}`;
    const me = getName() || t.someone;
    const text = nudge ? t.shareNudge(me) : getChallengeText(d, me, t);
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
