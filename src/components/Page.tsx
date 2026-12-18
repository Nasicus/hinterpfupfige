import { useState, type FormEvent, type MouseEvent, type ReactNode } from 'react';
import { getGoogleFirstName, setName, useName } from '../firebase';
import { useT } from '../i18n';
import { Link } from '../router';
import { AccountMenu } from './AccountMenu';

export function Brand({ sub, backTo = '/' }: { sub?: string; backTo?: string }) {
  const t = useT();
  return (
    <header className="brand">
      <Link to={backTo} className="brandlink">
        <div className="flag" aria-hidden="true" />
        <div>
          <h1>Hinterpfupfige</h1>
          <p>{sub ?? t.brandSub}</p>
        </div>
      </Link>
    </header>
  );
}

export function Page({ children }: { children: ReactNode }) {
  return (
    <div className="page">
      <div className="page-top"><Brand /><AccountMenu /></div>
      <main className="page-body">{children}</main>
    </div>
  );
}

// renders children once there's a nickname
export function NameGate({ children, prompt }: { children: ReactNode; prompt?: string }) {
  const t = useT();
  const name = useName(); // a name arriving from the account lets this through by itself
  // derived, not initial state: signing in with Google on the invite screen fills it without overwriting typed text
  const [typed, setTyped] = useState<string | null>(null);
  const draft = typed ?? getGoogleFirstName();
  if (name) return <>{children}</>;
  return (
    <form className="card namegate" onSubmit={handleSubmit}>
      <label htmlFor="nick" className="eyebrow">{prompt ?? t.nickPrompt}</label>
      <div className="row">
        <input id="nick" value={draft} onChange={e => setTyped(e.target.value)} maxLength={24} placeholder={t.nickPlaceholder} autoFocus autoComplete="nickname" />
        <button className="btn primary" disabled={!draft.trim()}>{t.ok}</button>
      </div>
    </form>
  );

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!draft.trim()) return;
    setName(draft);
  }
}

export function Segmented<V extends string | number>({ value, options, onChange, label, columns = options.length }: {
  value: V; options: { value: V; label: ReactNode }[]; onChange: (v: V) => void; label: string; columns?: number;
}) {
  return (
    <div className="lv" role="radiogroup" aria-label={label} style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}>
      {options.map(o => (
        // a mouse click leaves focus where it was: in the game, Space confirms the pin and goes on, it mustn't re-click a setting.
        // Except from a text field: a phone's keyboard would pop up again after each tap
        <button key={String(o.value)} type="button" role="radio" aria-checked={o.value === value} onMouseDown={keepFocus} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );

  function keepFocus(e: MouseEvent) {
    if (!(document.activeElement instanceof HTMLInputElement)) e.preventDefault();
  }
}
