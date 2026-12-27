import { useState } from 'react';
import { getCantonName, getCantonPath, getTownsOf, toPageLang, type CantonRoute, type PageLang } from '../cantons';
import { Landing } from '../components/Landing';
import { TownDialog } from '../components/TownDialog';
import { CODES, DATA_YEAR, type Town } from '../data';
import { formatNumber } from '../geo';
import { LangLinks, useLang, useT } from '../i18n';
import { Link, useTitle } from '../router';

// prerendered for search (scripts/prerender.mjs) in the path's language; shown in the reader's when they come from a start page
export function CantonPage({ route }: { route: CantonRoute }) {
  return route.canton === null ? <Hub /> : <Canton c={route.canton} />;
}

function Canton({ c }: { c: number }) {
  const t = useT();
  const lang = toPageLang(useLang());
  const name = getCantonName(c, lang);
  const towns = getTownsOf(c);
  const n = formatNumber(towns.length);
  const largest = towns[0], smallest = towns[towns.length - 1];
  const people = towns.reduce((a, x) => a + x.pop, 0);
  const [shown, setShown] = useState<Town | null>(null);
  useTitle(t.cantonTitle(name, n));
  return (
    <Landing brand eyebrow={t.cantonWord} sign={name} canton={c} heading={t.cantonHeading(name, n)}
      more={<CantonLinks current={c} />} footer={<LangLinks paths={{ de: getCantonPath('de', c), en: getCantonPath('en', c) }} />}>
      <p className="lead">{t.cantonIntro(largest.name, formatNumber(largest.pop), smallest.name, formatNumber(smallest.pop))}</p>
      <div className="actions">
        <Link to={`/practice?canton=${CODES[c]}`} className="btn primary">{t.cantonPlay}</Link>
        <Link to={`/tour?canton=${CODES[c]}`} className="btn">{t.cantonTour}</Link>
      </div>
      <dl className="stats">
        <div><dt>{t.cantonStats.towns}</dt><dd>{n}</dd></div>
        <div><dt>{t.cantonStats.people}</dt><dd>{formatNumber(people)}</dd></div>
        <div><dt>{t.cantonStats.largest}</dt><dd><button type="button" className="townbtn" onClick={() => setShown(largest)}>{largest.name}</button></dd></div>
        <div><dt>{t.cantonStats.smallest}</dt><dd><button type="button" className="townbtn" onClick={() => setShown(smallest)}>{smallest.name}</button></dd></div>
        <div><dt>{t.cantonStats.small}</dt><dd>{formatNumber(towns.filter(x => x.pop < 1000).length)}</dd></div>
      </dl>
      <section className="townlist" aria-labelledby="list">
        <h2 id="list" className="group">{t.cantonList}</h2>
        <table>
          <thead><tr><th scope="col">#</th><th scope="col">{t.colTown}</th><th scope="col">{t.colPop}</th></tr></thead>
          <tbody>{towns.map((x, k) => (
            // the whole row takes the click; the button is for the keyboard, its click bubbles up here
            <tr key={x.i} onClick={() => setShown(x)}><td>{k + 1}</td><td><button type="button" className="townbtn">{x.name}</button></td><td>{formatNumber(x.pop)}</td></tr>
          ))}</tbody>
        </table>
        <p className="worth">{t.cantonDataNote(DATA_YEAR)}</p>
      </section>
      {shown && <TownDialog town={shown} onClose={() => setShown(null)} />}
    </Landing>
  );
}

function Hub() {
  const t = useT();
  const lang = toPageLang(useLang());
  useTitle(t.hubTitle);
  return (
    <Landing brand sign={t.cantonsWord} heading={t.hubHeading} footer={<LangLinks paths={{ de: getCantonPath('de', null), en: getCantonPath('en', null) }} />}>
      <p className="lead">{t.hubIntro}</p>
      <CantonList lang={lang} />
    </Landing>
  );
}

// on the start page and under each canton: every canton page is a link away
export function CantonLinks({ current }: { current?: number }) {
  const t = useT();
  const lang = toPageLang(useLang());
  return (
    <section className="cantons" aria-labelledby="cantons">
      <h2 id="cantons" className="eyebrow"><Link to={getCantonPath(lang, null)}>{current === undefined ? t.homeCantons : t.otherCantons}</Link></h2>
      <CantonList lang={lang} current={current} />
    </section>
  );
}

function CantonList({ lang, current }: { lang: PageLang; current?: number }) {
  const t = useT();
  const cantons = CODES.map((_, c) => c).filter(c => c !== current)
    .sort((a, b) => getCantonName(a, lang).localeCompare(getCantonName(b, lang), lang));
  return (
    <ul className="cantonlist">
      {cantons.map(c => (
        <li key={c}><Link to={getCantonPath(lang, c)}>{getCantonName(c, lang)}{' '}<small>{t.townsCount(formatNumber(getTownsOf(c).length))}</small></Link></li>
      ))}
    </ul>
  );
}
