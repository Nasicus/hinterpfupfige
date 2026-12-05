import { useState, type FormEvent, type ReactNode } from 'react';
import { getName, setName } from '../firebase';
import { Link } from '../router';

export function Brand({ sub = 'Swiss Gemeinde duels' }: { sub?: string }) {
  return (
    <header className="brand">
      <Link to="/" className="brandlink">
        <div className="flag" aria-hidden="true" />
        <div>
          <h1>Hinterpfupfige</h1>
          <p>{sub}</p>
        </div>
      </Link>
    </header>
  );
}

export function Page({ children }: { children: ReactNode }) {
  return (
    <div className="page">
      <Brand />
      <main className="page-body">{children}</main>
    </div>
  );
}

// renders children once there's a nickname
export function NameGate({ children, prompt = 'What should your opponents call you?' }: { children: ReactNode; prompt?: string }) {
  const [name, setLocal] = useState(getName());
  const [draft, setDraft] = useState('');
  if (name) return <>{children}</>;
  return (
    <form className="card namegate" onSubmit={handleSubmit}>
      <label htmlFor="nick" className="eyebrow">{prompt}</label>
      <div className="row">
        <input id="nick" value={draft} onChange={e => setDraft(e.target.value)} maxLength={24} placeholder="Nickname" autoFocus autoComplete="nickname" />
        <button className="btn primary" disabled={!draft.trim()}>OK</button>
      </div>
    </form>
  );

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!draft.trim()) return;
    setName(draft);
    setLocal(getName());
  }
}

export function Segmented<V extends string | number>({ value, options, onChange, label }: {
  value: V; options: { value: V; label: ReactNode; sub?: ReactNode }[]; onChange: (v: V) => void; label: string;
}) {
  return (
    <div className="lv" role="radiogroup" aria-label={label} style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}>
      {options.map(o => (
        <button key={String(o.value)} type="button" role="radio" aria-checked={o.value === value} onClick={() => onChange(o.value)}>
          {o.label}{o.sub != null && <small>{o.sub}</small>}
        </button>
      ))}
    </div>
  );
}
