import { useMemo, useState, type KeyboardEvent, type ReactNode } from 'react';
import { T } from '../data';
import { LangLinks, useT } from '../i18n';
import { Link } from '../router';
import { AccountMenu } from './AccountMenu';

// equirectangular, squashed by cos(46.8°) so Switzerland keeps its shape
const W = 5.95, N = 47.81, KX = Math.cos(46.8 * Math.PI / 180);
const round1 = (v: number) => Math.round(v * 10) / 10; // keeps the prerendered HTML small
const toXY = (lat: number, lon: number) => [round1((lon - W) * KX * 100), round1((N - lat) * 100)];
const VIEW = `0 0 ${(10.5 - W) * KX * 100} ${(N - 45.82) * 100}`;
// one path of round-capped stubs: 2,110 <circle>s made a DOM that was slow to build and style
const DOTS = T.map(t => { const [x, y] = toXY(t.lat, t.lon); return `M${x} ${y}h.01`; }).join('');

// every Gemeinde as a dot: Switzerland's outline without showing a map
function DotMap() {
  // two north of ~47.2°, above the sign, and Bettmeralp below it; fixed picks, so the prerendered page and the app
  // show the same pins
  const pins = useMemo(() => {
    const north = T.slice(200).filter(t => t.lat > 47.2).sort((a, b) => a.lon - b.lon);
    return [north[Math.floor(north.length / 6)], T.find(t => t.name === 'Bettmeralp')!, north[Math.floor(north.length * 5 / 6)]];
  }, []);
  return (
    <div className="dotmap">
      <svg viewBox={VIEW} aria-hidden="true"><path d={DOTS} className="dots" /></svg>
      {/* own layer: the pulse would otherwise repaint all 2,110 dots each frame in some browsers */}
      <svg viewBox={VIEW} aria-hidden="true" className="pins">
        {pins.map((t, k) => {
          const [x, y] = toXY(t.lat, t.lon);
          return <g key={t.i} className="pin" style={{ animationDelay: `${k * 0.9}s` }}><circle cx={x} cy={y} r={7} className="ring" /><circle cx={x} cy={y} r={3} /></g>;
        })}
      </svg>
    </div>
  );
}

export function Landing({ eyebrow, tagline, sign, back, facts, brand, langLinks, children }: {
  eyebrow?: ReactNode;
  tagline?: string; // the start page's question above the sign, bigger than an eyebrow
  sign: string;
  back?: string; // the sign turns over to show this
  facts?: ReactNode;
  brand?: boolean; // small wordmark on top, for when the sign doesn't say Hinterpfupfige
  langLinks?: boolean; // the start page's other languages, in the footer
  children: ReactNode;
}) {
  const t = useT();
  return (
    <div className="landing">
      <header className="landing-top">
        {brand
          ? <Link to="/" className="brandlink"><div className="flag" aria-hidden="true" /><span className="wordmark">Hinterpfupfige</span></Link>
          : <div className="flag" aria-hidden="true" />}
        <AccountMenu />
      </header>
      <section className="landing-hero">
        <DotMap />
        <div className="landing-sign">
          {eyebrow && <div className="eyebrow">{eyebrow}</div>}
          {tagline && <p className="tagline">{tagline}</p>}
          {back ? <FlipSign name={sign} back={back} /> : <div className="sign"><h1 className="sign-name">{sign}</h1></div>}
          {facts && <div className="facts">{facts}</div>}
        </div>
      </section>
      <main className="landing-body">{children}</main>
      <section className="steps" aria-labelledby="how">
        <h2 id="how" className="eyebrow">{t.howTitle}</h2>
        <ol>{t.steps.map((s, k) => <li key={k}><span className="stepnum">{k + 1}</span>{s}</li>)}</ol>
        <p className="fairplay">{t.noGoogling}</p>
      </section>
      <footer className="landing-foot">
        {langLinks && <LangLinks />}
        <Link to="/privacy">{t.privacy}</Link>
        <a href={`https://github.com/Nasicus/hinterpfupfige/tree/${__COMMIT__}`} className="commit">{__COMMIT__}</a>
      </footer>
    </div>
  );
}

function FlipSign({ name, back }: { name: string; back: string }) {
  const [flipped, setFlipped] = useState(false);
  const [used, setUsed] = useState(false); // the first flip ends the one-time nudge: it would turn the sign back mid-flip
  return (
    <div className={`flip${flipped ? ' flipped' : ''}${used ? ' used' : ''}`} role="button" tabIndex={0} aria-pressed={flipped} onClick={handleFlip} onKeyDown={handleKeyDown}>
      <div className="flip-inner">
        <div className="sign flip-face" aria-hidden={flipped}><h1 className="sign-name">{name}</h1></div>
        <div className="sign flip-face flip-back" aria-hidden={!flipped}><p>{back}</p></div>
      </div>
    </div>
  );

  function handleFlip() {
    setFlipped(f => !f);
    setUsed(true);
  }

  function handleKeyDown(e: KeyboardEvent) {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    e.preventDefault();
    handleFlip();
  }
}
