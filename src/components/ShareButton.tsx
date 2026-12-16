import { useState } from 'react';
import { getChallengeText, type Duel } from '../duel';
import { getName } from '../firebase';
import { useT } from '../i18n';

// the link is both the invite and the "your turn" nudge, for those without push
export function ShareButton({ d, primary, nudge }: { d: Duel; primary?: boolean; nudge?: string }) {
  const t = useT();
  const [copied, markCopied] = useCopied();
  const label = nudge ? t.remind(nudge) : t.sendChallenge;
  return (
    <button className={'btn' + (primary ? ' primary' : '')} onClick={handleShare}>
      {copied ? t.linkCopied : label}
    </button>
  );

  async function handleShare() {
    const me = getName() || t.someone;
    const text = nudge ? t.shareNudge(me) : getChallengeText(d, me, t);
    if (await share(text, `${location.origin}/d/${d.id}`)) markCopied();
  }
}

// the share sheet where there is one, else the clipboard; true = copied
export async function share(text: string, url: string, separator = ' ') {
  if (navigator.share) {
    try {
      await navigator.share({ title: 'Hinterpfupfige', text, url });
      return false;
    } catch (e) {
      if ((e as Error).name === 'AbortError') return false;
    }
  }
  await navigator.clipboard.writeText(text + separator + url);
  return true;
}

// true for two seconds after the setter's call
export function useCopied() {
  const [copied, setCopied] = useState(false);
  return [copied, () => {
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }] as const;
}
