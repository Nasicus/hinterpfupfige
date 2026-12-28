import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { attachBasemap, escapeHtml, hideGemeindeLabels } from '../basemap';
import { findCanton } from '../cantonShapes';
import { BASEMAPS, CNAMES, CODES, getCodeToAdd, getPinName, getSeat, T } from '../data';
import { CANTON_BONUS, compareTallies, formatClock, formatNumber, getTally, HINT_COST_PCT, HINT_MULT, HINT_WORTH_KM, formatKm, scoreGuess, formatSecs, getTone, getVerdict, getCantonPin, getDistance, getTarget, getTownPlaces, type Guess, type Pt, type Snap } from '../geo';
import { LangSelect, useT } from '../i18n';
import { recordAnswer } from '../misses';
import { CH, LEAFLET_PREFIX, makeCanton, makeDot, makeLine, makeTooltip, MAP_LIMITS, toLatLng } from '../overlay';
import { useTitle } from '../router';
import { isSoundOn, playBeep, setSoundOn, unlockAudio } from '../sound';
import { Brand, Segmented } from './Page';
import { Sheet } from './Sheet';

type Phase = 'ask' | 'reveal' | 'done';
type Opponent = { name: string; guesses: Guess[] };

const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const PIN_TAP_PX = 20; // about the pin itself: a tap beside it moves the pin
const DOUBLE_TAP_MS = 400; // quicker than this is a double-tap or double-click, never a decision
const BASE_KEY = 'hp:basemap'; // only an explicit pick
let failedBase = ''; // later games start on OSM instead of failing again, until a reload or a pick of that map
const PIN_KEY = 'hp:pinFirst'; // '0': a mouse click guesses right away
const HINTS_KNOWN_KEY = 'hp:hintsKnown'; // took a hint once, or was told about them
const COUNT_MARKS = [15, 10, 5, 4, 3, 2, 1]; // seconds left that flash over the map and beep; the clock turns red at the first mark
const PHONE = '(max-width: 860px) and (orientation: portrait)'; // landscape phones get the rail: a sheet would leave no map

// One round: a fixed list of towns. `saved` resumes a half-played round at the first unplayed town.
export function Game({ towns, saved, onGuess, onDone, opponent, heading, canton, doneActions, onNext, summaryNote, notes, stats, settings, fairPlay, timeLimit = 0, timerKey, sheetOpenAtStart = false, shownAtStart, backTo, lockedBase, lockFailActions, cantonStep = false, noHints = false }: {
  towns: Snap[];
  saved: Guess[];
  onGuess?: (g: Guess, idx: number) => Promise<unknown>;
  opponent?: Opponent; // only once they've played this round
  heading: string;
  canton: string;
  doneActions: ReactNode;
  onNext?: () => void; // N on the summary, like the next town: the doneActions button that carries on
  onDone?: (results: Guess[]) => void; // with the last town's guess, not when reopening a finished round
  summaryNote?: ReactNode; // under the round total
  notes?: ReactNode; // duels: the players' lines on the round, above the summary's buttons
  stats?: ReactNode; // above the summary's list of towns; on phones in the sheet
  settings?: ReactNode; // above the map style picker
  sheetOpenAtStart?: boolean; // phones: a settings change restarts the game, and its settings must stay in view
  shownAtStart?: number; // a finished round opens zoomed in on this town
  backTo?: string; // where the brand's back chevron leads, home without
  fairPlay?: boolean; // remind that googling is off limits
  timeLimit?: number; // seconds per town, 0 = none
  timerKey?: string; // per-town progress a reload must not reset (hints; the start time when there's a limit)
  lockedBase?: string; // the one map allowed, never a fallback (PLAN.md)
  lockFailActions?: ReactNode; // next to Retry, when the locked map can't show
  cantonStep?: boolean; // canton mode: each town starts with a click into its canton, on the town's clock, without hints
  noHints?: boolean;
}) {
  useTitle(`${heading} · Hinterpfupfige`);
  const [results, setResults] = useState<Guess[]>(saved);
  const [i, setI] = useState(Math.min(saved.length, towns.length - 1));
  const [phase, setPhase] = useState<Phase>(saved.length >= towns.length ? 'done' : 'ask');
  const [hint, setHint] = useState(() => saved.length < towns.length ? getSavedHint(timerKey, saved.length) : 0);
  const [picked, setPicked] = useState(() => getSavedCanton(timerKey, saved.length)); // canton clicked for this town, -1 = outside
  const [cantonPin, setCantonPin] = useState(() => getSavedCantonPin(timerKey, saved.length)); // where that click was
  const [hintTipAt, setHintTipAt] = useState<number | null>(null); // the town whose reveal explains hints
  const pickedAt = useRef(0);
  const [cantonFlash, setCantonFlash] = useState(0); // when the canton result went up, 0 = gone
  const [pending, setPending] = useState<Pt | null>(null);
  const pendingAt = useRef(0);
  const revealAt = useRef(0);
  const doneAt = useRef(0);
  // without a limit the clock is only the tiebreak: a tab reopened next day must not count the night
  const startKey = timeLimit ? timerKey : undefined;
  const [qStart, setQStart] = useState(() => saved.length < towns.length ? getQuestionStart(startKey, saved.length) : Date.now());
  const [now, setNow] = useState(() => Date.now());
  const [save, setSave] = useState<'idle' | 'saving' | 'error'>('idle');
  const [base, setBaseId] = useState(() => {
    if (lockedBase) return lockedBase;
    const id = BASEMAPS.find(b => b.id === localStorage.getItem(BASE_KEY))?.id ?? BASEMAPS[0].id;
    return id === failedBase ? 'osm' : id;
  });
  const [toast, setToast] = useState<{ name: string; nbs: string[] } | null>(null);
  const [mapNotice, setMapNotice] = useState(false);
  const [lockFailed, setLockFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [touch, setTouch] = useState(() => matchMedia('(pointer: coarse)').matches);
  const [pinFirst, setPinFirst] = useState(() => localStorage.getItem(PIN_KEY) !== '0');
  const [sound, setSound] = useState(isSoundOn);
  const touchRef = useRef(touch); // read in the click right after pointerdown, before a re-render
  const phone = useMediaQuery(PHONE);
  const [sheetOpen, setSheetOpen] = useState(sheetOpenAtStart);
  const [shown, setShown] = useState<number | null>(shownAtStart ?? null); // the summary's town picked to look at alone, with its neighbours; null = all
  const [peek, setPeek] = useState(0);
  const hudRef = useRef<HTMLDivElement>(null);

  const t = useT();
  const mapEl = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const overlayRef = useRef<L.LayerGroup | null>(null);

  const town = towns[i];
  const pinName = getPinName(town);
  const last = results[i];
  const opp = opponent?.guesses;
  const { pts: total, ms: totalMs } = getTally(results);
  const hintsLeft = noHints ? 0 : town.nb.length - hint;
  const step = cantonStep && picked === null ? 'canton' : 'town';
  const cantonRight = cantonStep ? picked === town.c : undefined;
  const baseLabel = BASEMAPS.find(b => b.id === base)?.label ?? base;

  // ---------- map ----------
  useEffect(() => {
    const map = L.map(mapEl.current!, { ...MAP_LIMITS, doubleClickZoom: false, boxZoom: false });
    map.attributionControl.setPrefix(LEAFLET_PREFIX);
    map.fitBounds(CH, { padding: [12, 12] });
    overlayRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;
    const handlePointerDown = (e: PointerEvent) => { touchRef.current = e.pointerType === 'touch'; setTouch(touchRef.current); };
    mapEl.current!.addEventListener('pointerdown', handlePointerDown, true);
    map.on('click', e => clickRef.current({ lat: e.latlng.lat, lon: e.latlng.lng }, e.containerPoint));
    // the sheet's peek changes height on phones; Leaflet only follows window resizes
    const resize = new ResizeObserver(() => map.invalidateSize());
    resize.observe(mapEl.current!);
    return () => { resize.disconnect(); map.remove(); mapRef.current = null; };
  }, []);

  useEffect(() => attachBasemap(mapRef.current!, base, handleBaseFail), [base, attempt]);

  // Leaflet and document listeners are bound once; the refs point them at this render's handlers
  const clickRef = useRef<(p: Pt, at: L.Point) => void>(() => {});
  clickRef.current = handleMapClick;

  // camera follows the phase
  useEffect(() => {
    if (phase === 'ask') fly(getHomeBounds(canton), 13, 12, 0);
    else if (phase === 'reveal') flyToTown(i);
    else if (shown != null) flyToTown(shown);
    else fly(L.latLngBounds(towns.flatMap((_, j) => getTownPts(j))), 10, 30);
  }, [phase, i, shown]);

  useEffect(() => {
    const overlay = overlayRef.current!;
    overlay.clearLayers();
    mapEl.current!.classList.toggle('asking', phase === 'ask');
    const named = phase === 'ask' ? [] : phase === 'reveal' ? [town] : shown != null ? [towns[shown]] : towns.filter((_, j) => results[j]);
    const nbs = phase === 'ask' ? [] : phase === 'reveal' ? town.nb : shown == null ? [] : towns[shown].nb;
    hideGemeindeLabels([...named, ...nbs].map(x => x.name));
    for (const n of nbs) makeDot(n, 5, 'm-nb').bindTooltip(`${escapeHtml(getPinName(n))}<span>${getNeighbourCode(n)}</span>`, makeTooltip('t-nb')).addTo(overlay);
    if (phase === 'done') {
      if (shown != null) makeCanton(towns[shown].c, 'answer').addTo(overlay).bringToBack();
      towns.forEach((x, j) => {
        const r = results[j];
        if (!r || (shown != null && j !== shown)) return;
        const o = opp?.[j];
        const pinSize = shown == null ? 4 : 7;
        const target = getTarget(x, r.g);
        for (const p of getTownPlaces(x)) if (p !== target) makeDot(p, pinSize, 'm-done ' + getTone(r.pts)).addTo(overlay);
        if (o?.g) {
          makeLine(o.g, getTarget(x, o.g), 'opp').addTo(overlay);
          const dot = makeDot(o.g, pinSize, 'm-opp').addTo(overlay);
          if (shown != null) dot.bindTooltip(escapeHtml(opponent!.name), makeTooltip('t-opp'));
        }
        if (shown != null) addCantonPin(r, x);
        if (r.g) { makeLine(r.g, target, getTone(r.pts)).addTo(overlay); makeDot(r.g, pinSize, 'm-guess').addTo(overlay); }
        makeDot(target, shown == null ? 6 : 9, 'm-done ' + getTone(r.pts)).bindTooltip(`${escapeHtml(target === x ? getPinName(x) : x.name)}${shown == null ? '' : `<span>${getCodeToAdd(x.name, x.c)}</span>`}<b>${r.pts}</b>`, makeTooltip(shown == null ? 't-done' : 't-target')).addTo(overlay);
      });
      return;
    }
    const c = picked ?? (pending ? findCanton(pending) : -1);
    if (cantonStep && c >= 0) makeCanton(c, picked === null ? '' : cantonRight ? 'good' : 'bad').addTo(overlay).bringToBack();
    if (phase === 'ask') {
      if (pending) makeDot(pending, 9, 'm-pending').addTo(overlay);
      return;
    }
    if (!cantonRight) makeCanton(town.c, 'answer').addTo(overlay).bringToBack(); // right: already outlined in green
    const o = opp?.[i];
    const target = getTarget(town, last?.g);
    for (const p of getTownPlaces(town)) if (p !== target) makeDot(p, 6, 'm-target').addTo(overlay);
    if (o?.g) {
      makeLine(o.g, getTarget(town, o.g), 'opp').addTo(overlay);
      makeDot(o.g, 7, 'm-opp').bindTooltip(escapeHtml(opponent!.name), makeTooltip('t-opp')).addTo(overlay);
    }
    addCantonPin(last, town);
    if (last?.g) { makeLine(last.g, target, '').addTo(overlay); makeDot(last.g, 7, 'm-guess').addTo(overlay); }
    makeDot(target, 9, 'm-target').bindTooltip(`${escapeHtml(target === town ? pinName : town.name)}<span>${getCodeToAdd(town.name, town.c)}</span>`, makeTooltip('t-target')).addTo(overlay);

    function addCantonPin(r: Guess | undefined, x: Snap) {
      const pin = getCantonPin(r);
      if (pin) makeDot(pin, 5, 'm-first').bindTooltip(`${t.firstClick}<span>${formatKm(getDistance(pin, getTarget(x, pin)))}</span>`, makeTooltip('t-first')).addTo(overlay);
    }
  }, [phase, i, pending, results, opp, town, towns, last, opponent, pinName, cantonStep, picked, cantonRight, shown, t]);

  // ---------- clock, toast, keys ----------
  useEffect(() => {
    if (phase !== 'ask') return;
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, [phase]);

  // out of time: a dropped but unconfirmed pin still counts, otherwise 0 points
  const limitMs = timeLimit * 1000;
  const timeLeft = limitMs - (now - qStart);
  useEffect(() => {
    if (phase === 'ask' && limitMs && timeLeft <= 0) {
      playBeep(1320, 0.4);
      guess(pending, !pending || step === 'canton');
    }
  }, [now, phase]);

  // only marks below the limit: a 10 s limit doesn't open on a flashing 10
  const secsLeft = Math.ceil(timeLeft / 1000);
  const countMark = phase === 'ask' && limitMs && secsLeft < timeLimit && COUNT_MARKS.includes(secsLeft) ? secsLeft : 0;
  useEffect(() => {
    if (countMark) playBeep(countMark <= 3 ? 880 : 660);
  }, [countMark]);
  useEffect(() => {
    if (!limitMs) return;
    unlockAudio(); // desktop browsers allow it once the page had any click, like the one that started this game
    document.addEventListener('pointerup', unlockAudio, true);
    document.addEventListener('keydown', unlockAudio, true);
    return () => {
      document.removeEventListener('pointerup', unlockAudio, true);
      document.removeEventListener('keydown', unlockAudio, true);
    };
  }, [limitMs]);

  useEffect(() => {
    if (phase === 'ask') setToast({ name: pinName, nbs: [] });
    else setToast(null);
  }, [phase, i, pinName]);
  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), 2500);
    return () => clearTimeout(id);
  }, [toast]);
  useEffect(() => {
    if (!cantonFlash) return;
    const id = setTimeout(() => setCantonFlash(0), 2000);
    return () => clearTimeout(id);
  }, [cantonFlash]);
  useEffect(() => {
    if (!mapNotice) return;
    const id = setTimeout(() => setMapNotice(false), 4500);
    return () => clearTimeout(id);
  }, [mapNotice]);

  const keyRef = useRef<(e: KeyboardEvent) => void>(() => {});
  keyRef.current = handleKey;
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => keyRef.current(e);
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, []);

  // ---------- render ----------
  const clockText = phase !== 'ask' ? (phase === 'reveal' ? formatSecs(last.ms) : formatClock(totalMs))
    : limitMs ? formatClock(Math.max(0, timeLeft) + 999) : formatClock(now - qStart);

  return (
    <div className={'app' + (phone ? ' phone' : '')} style={{ '--peek': `${peek}px` } as CSSProperties}>
      <main className="mapwrap">
        <div ref={mapEl} className="map asking" />
        {phone ? renderHud() : renderToast()}
        {countMark > 0 && <div key={countMark} className="count" aria-hidden="true">{countMark}</div>}
        {cantonFlash > 0 && phase === 'ask' && step === 'town' && <div key={cantonFlash} className={'cflash ' + (cantonRight ? 'good' : 'bad')} aria-hidden="true">
          {cantonRight ? `${t.cantonName(CNAMES[town.c])} +${CANTON_BONUS}` : t.cantonWrong}
        </div>}
        {lockFailed && <div className="mapfail" role="alert">
          <p>{t.mapLockedDown(baseLabel)}</p>
          <div className="actions"><button className="btn primary" onClick={handleRetryBase}>{t.retry}</button>{lockFailActions}</div>
        </div>}
      </main>
      {phone
        ? <Sheet peek={renderNow()} open={sheetOpen} onOpenChange={setSheetOpen} onPeekResize={setPeek}>
          {renderMore()}
          {renderSettings()}
          <Brand sub={heading} backTo={backTo} />
        </Sheet>
        : <aside className="rail">
          <Brand sub={heading} backTo={backTo} />
          <section className="play" aria-live="polite">
            {renderProg()}
            {phase !== 'done' && renderSign()}
            {phase === 'ask' && renderPrompt()}
            {renderNow()}
            {renderMore()}
          </section>
          {renderSettings()}
        </aside>}
    </div>
  );

  // phones: what the rail shows above the actions sits on the map instead
  function renderHud() {
    return <div ref={hudRef} className="hud">
      <div className="hud-card">
        {phase !== 'done' && renderSign()}
        {renderProg()}
        {phase === 'done' && shown != null && renderShownStats()}
      </div>
      {phase === 'ask' && hint > 0 && renderHintNames(town.nb.slice(0, hint).map(getPinName))}
      {mapNotice && renderMapNotice()}
    </div>;
  }

  function renderToast() {
    return <div className={'toast' + (toast || mapNotice ? ' show' : '')} aria-hidden="true">
      {toast && <>
        <span className="t-name">{toast.name}</span>
        {toast.nbs.length > 0 && renderHintNames(toast.nbs)}
      </>}
      {mapNotice && renderMapNotice()}
    </div>;
  }

  function renderMapNotice() {
    return <span className="t-notice">{t.mapDown}</span>;
  }

  function renderHintNames(names: string[]) {
    return <span className="t-hint"><small>{t.nearInline}</small>{names.map(n => <b key={n}>{n}</b>)}</span>;
  }

  function renderProg() {
    return <div className="prog">
      <div className="bar" style={{ '--n': towns.length } as CSSProperties}>
        {towns.map((_, j) => <i key={j} className={results[j] ? getTone(results[j].pts) : j === i && phase !== 'done' ? 'cur' : ''} />)}
      </div>
      <div className="tally">
        <span>{t.townOf(Math.min(i + 1, towns.length), towns.length)}</span>
        <span className={'clock' + (phase === 'ask' && limitMs && timeLeft <= COUNT_MARKS[0] * 1000 ? ' low' : '')} title={t.time}>{clockText}</span>
        <span><b>{formatNumber(total)}</b> {t.pts}</span>
      </div>
    </div>;
  }

  function renderSettings() {
    // nothing left to play from here (a duel's next round starts on its own clock): only the map on screen still matters
    const over = phase === 'done' && !onNext;
    if (over && lockedBase) return null;
    return <section className="settings" aria-label={t.settings}>
      {settings}
      <div className="eyebrow">{t.map}</div>
      {lockedBase ? <p className="worth">{t.mapLocked(baseLabel)}</p>
        : <Segmented label={t.mapStyle} value={base} onChange={handleBaseChange} columns={3} options={BASEMAPS.map(b => ({ value: b.id, label: b.label }))} />}
      {!over && <>
        {!touch && <>
          <div className="eyebrow">{t.mouseClick}</div>
          <Segmented label={t.mouseClick} value={pinFirst ? 'pin' : 'guess'} onChange={handlePinFirstChange}
            options={[{ value: 'pin', label: t.pinThenConfirm }, { value: 'guess', label: t.guessAtOnce }]} />
        </>}
        {limitMs > 0 && <>
          <div className="eyebrow">{t.countdownSound}</div>
          <Segmented label={t.countdownSound} value={sound ? 'on' : 'off'} onChange={handleSoundChange}
            options={[{ value: 'on', label: t.on }, { value: 'off', label: t.off }]} />
        </>}
        <LangSelect />
      </>}
    </section>;
  }

  // what this phase needs at hand: on phones the sheet's peek
  function renderNow() {
    return phase === 'ask' ? renderAskActions() : phase === 'reveal' ? renderResult() : renderFinal();
  }

  // on phones only once the sheet is pulled up
  function renderMore() {
    return phase === 'ask' ? renderAskNotes() : phase === 'reveal' ? renderRevealDetails() : renderRecap();
  }

  function renderSign() {
    const show = phase === 'reveal' || (phase === 'ask' && cantonRight);
    const seat = getSeat(town);
    return <>
      <div className="sign"><div className="sign-name" lang="de" key={i}>{town.name}{seat && <small>{seat}</small>}</div></div>
      <div className="facts">
        <span>{t.inhabitants(formatNumber(town.pop))}</span>
        {phase === 'ask' && cantonRight === false && step === 'town'
          ? <span className="cant bad">{t.cantonWrong}</span>
          : <span className={'cant' + (show ? '' : ' unknown') + (phase === 'ask' && cantonRight ? ' good' : '')} title={show ? CNAMES[town.c] : undefined}>
            {show ? t.cantonName(CNAMES[town.c]) : t.cantonUnknown}{phase === 'ask' && cantonRight && ` +${CANTON_BONUS}`}
          </span>}
      </div>
    </>;
  }

  function renderPrompt() {
    const prompt = step === 'canton' ? (touch ? t.promptCantonTouch : t.promptCantonMouse)
      : pending ? (touch ? t.promptPending : t.promptPendingMouse) : touch ? t.promptTouch : t.promptMouse;
    return <>
      <p className="prompt">{prompt}<small>{touch ? t.subTouch : t.subMouse}</small></p>
      {hint > 0 && <div className="hint"><div className="eyebrow">{t.near}</div>{renderChips(false, hint)}</div>}
    </>;
  }

  function renderAskActions() {
    return <div className="actions">
      {(touch || pinFirst || pending) && <button className="btn primary" onClick={() => pending && guess(pending)} disabled={!pending}>
        {pending ? (step === 'canton' ? t.thisCanton : t.guessHere) : touch ? t.tapMapFirst : t.clickMapFirst}{!touch && <kbd>{t.spaceKey}</kbd>}
      </button>}
      {/* a mouse click must leave focus on the map: Space on a focused hint button would take another hint, not confirm the pin */}
      {/* disabled rather than gone: on phones the guess button would slide down into its slot */}
      {!noHints && <button className="btn" onMouseDown={e => e.preventDefault()} onClick={giveHint} disabled={hintsLeft <= 0 || step === 'canton'}>
        {hintsLeft <= 0 ? t.noHintsLeft : <>{hint === 0 ? t.giveHint : t.anotherHint} <small>−{HINT_COST_PCT}%</small></>} <kbd>N</kbd>
      </button>}
    </div>;
  }

  function renderAskNotes() {
    return <>
      <p className="worth">{t.worthUpTo(formatNumber(1000 * HINT_MULT[hint] + (step === 'canton' || cantonRight ? CANTON_BONUS : 0)), hint)}</p>
      {fairPlay && <p className="worth fairplay">{t.noGoogling}</p>}
    </>;
  }

  function renderResult() {
    const r = last, o = opp?.[i];
    const isLast = i === towns.length - 1;
    return <>
      <div className={'result ' + getTone(r.pts)}>
        <div className="pts">{r.pts ? '+' + formatNumber(r.pts) : '0'}</div>
        <div className="verdict"><b>{t.verdicts[getVerdict(r)]}</b><span>{[r.g ? t.kmOff(formatKm(r.d!)) : '', r.hint > 0 ? t.hintsUsed(r.hint) : '', getCantonText(r)].filter(Boolean).join(' · ')}</span></div>
      </div>
      {o && <p className="oppline"><i className="lg-o" />{opponent!.name}: <b className={getTone(o.pts)}>{o.pts ? '+' + formatNumber(o.pts) : '0'}</b>
        <span>{o.g ? t.kmOff(formatKm(o.d!)) : getNoPinText(o)} · {formatSecs(o.ms)}{o.hint > 0 && ` · ${t.hintsUsed(o.hint)}`}{o.cantonRight !== undefined && ` · ${getCantonText(o)}`}</span></p>}
      {hintTipAt === i && <p className="tip">{t.hintTip(HINT_COST_PCT, HINT_WORTH_KM)}</p>}
      <div className="actions">
        <button className="btn primary" onClick={advance} disabled={save !== 'idle'}>{isLast ? t.seeSummary : t.nextTown} <kbd>{t.spaceKey}</kbd></button>
      </div>
      {save === 'saving' && !phone && <p className="worth">{t.saving}</p>} {/* phones: the peek would jump twice per town */}
      {save === 'error' && <p className="worth bad">{t.saveFailed} <button className="linkbtn" onClick={() => persist(results[i], i)}>{t.retry}</button></p>}
    </>;
  }

  function renderRevealDetails() {
    const r = last, o = opp?.[i];
    return <>
      <div className="legend">
        {r.g && <span><i className="lg-g" />{t.yourPin}</span>}
        {o?.g && <span><i className="lg-o" />{opponent!.name}</span>}
        <span><i className="lg-t" />{getPinName(town)}</span>
      </div>
      <div className="hint"><div className="eyebrow">{t.neighbours}</div>{renderChips(true)}</div>
    </>;
  }

  function renderFinal() {
    const oppTally = opp && getTally(opp);
    const c = oppTally ? compareTallies({ pts: total, ms: totalMs }, oppTally) : 0;
    const roundWon = c > 0, roundLost = c < 0;
    return <>
      <div className="final">
        <div className="eyebrow">{t.roundComplete}</div>
        <div className="big">{formatNumber(total)}<span> / {formatNumber(towns.length * (1000 + (cantonStep ? CANTON_BONUS : 0)))}</span></div>
        {oppTally && <div className={'best' + (roundWon ? ' new' : '')}>{opponent!.name}: {formatNumber(oppTally.pts)}{' · '}{roundWon ? t.roundYours : roundLost ? t.roundTheirs : t.roundTied}</div>}
        {summaryNote}
        <div className="best">{oppTally && `${t.you}: `}{getTimeText(totalMs)}</div>
        {oppTally && <div className="best">{opponent!.name}: {getTimeText(oppTally.ms)}</div>}
      </div>
      {notes}
      <div className="actions">{doneActions}</div>
    </>;
  }

  function getTimeText(ms: number) {
    return t.timeAvg(formatClock(ms), formatSecs(ms / towns.length));
  }

  function renderRecap() {
    return <>
      {stats}
      {opp && <div className="legend">
        <span><i className="lg-g" />{t.yourPin}</span>
        <span><i className="lg-o" />{opponent!.name}</span>
      </div>}
      <ol className={'recap' + (opp ? ' has-opp' : '')}>
        {towns.map((x, j) => {
          const r = results[j];
          if (!r) return null;
          return <li key={j}><button aria-pressed={shown === j} onClick={() => toggleTown(j)}>
            <span className="rn">{x.name}<small>{getCodeToAdd(x.name, x.c)}</small></span>
            <span className="rk">{r.g ? formatKm(r.d!) : getNoPinText(r)}</span>
            <span className="rt">{formatSecs(r.ms)}</span>
            <span className={'rp ' + getTone(r.pts)}>{r.pts}</span>
            {opp && <span className={'rp ' + getTone(opp[j]?.pts ?? 0)}>{opp[j]?.pts ?? '–'}</span>}
          </button>{!phone && shown === j && renderShownStats()}</li>;
        })}
      </ol>
    </>;
  }

  // the summary's picked town, player by player; on phones on the map, as picking one closes the sheet
  function renderShownStats() {
    const mine = results[shown!], theirs = opp?.[shown!];
    return <div className="shownstats">
      {mine && renderStatsRow(t.you, 'lg-g', mine)}
      {theirs && renderStatsRow(opponent!.name, 'lg-o', theirs)}
    </div>;
  }

  function renderStatsRow(name: string, dot: string, r: Guess) {
    return <div>
      <b><i className={dot} />{name}</b>
      <span>{r.g ? formatKm(r.d!) : getNoPinText(r)}</span>
      <span>{formatSecs(r.ms)}</span>
      <span>{!noHints && t.hintsUsed(r.hint)}</span>
      <span className={'rp ' + getTone(r.pts)}>{r.pts}</span>
    </div>;
  }

  function getNoPinText(r: Guess) {
    return r.timedOut ? t.timeUpShort : t.skipped;
  }

  function getCantonText(r: Guess) {
    return r.cantonRight === undefined ? '' : r.cantonRight ? t.cantonBonus(CANTON_BONUS) : t.cantonMissed;
  }

  function renderChips(withKm: boolean, count = Infinity) {
    return <ul className="chips">{town.nb.slice(0, count).map(n => <li key={n.name}>{getPinName(n)}{withKm && <span>{[getNeighbourCode(n), formatKm(getDistance(n, town))].filter(Boolean).join(' · ')}</span>}</li>)}</ul>;
  }

  // ---------- actions ----------
  function toggleTown(j: number) {
    setSheetOpen(false);
    setShown(shown === j ? null : j);
  }

  // as its reveal shows it: with the neighbours, which hints name
  function flyToTown(j: number) {
    const first = getCantonPin(results[j]);
    fly(L.latLngBounds([...getTownPts(j), ...[...towns[j].nb, ...first ? [first] : []].map(toLatLng)]), 11, 50);
  }

  // a town and the pins dropped for it
  function getTownPts(j: number) {
    return [...getTownPlaces(towns[j]), results[j]?.g, opp?.[j]?.g].filter(p => p != null).map(toLatLng);
  }

  function handleBaseChange(id: string) {
    localStorage.setItem(BASE_KEY, id);
    failedBase = '';
    setBaseId(id);
  }

  function handleBaseFail() {
    if (lockedBase) { setLockFailed(true); return; }
    failedBase = base;
    setBaseId('osm'); // hp:basemap keeps the pick, so the next page load tries it again
    setMapNotice(true);
  }

  function handleRetryBase() {
    setLockFailed(false);
    setAttempt(a => a + 1);
  }

  function handlePinFirstChange(v: string) {
    localStorage.setItem(PIN_KEY, v === 'pin' ? '1' : '0');
    setPinFirst(v === 'pin');
  }

  function handleSoundChange(v: string) {
    setSoundOn(v === 'on');
    setSound(v === 'on');
    unlockAudio();
  }

  // a tap, or a click with pinFirst, drops a pin; confirm with the button, Space/Enter, or by tapping the pin again (fingers are imprecise)
  function handleMapClick(p: Pt, at: L.Point) {
    if (phone && sheetOpen) {
      setSheetOpen(false);
      return;
    }
    if (phase !== 'ask') return;
    const tap = touchRef.current;
    if (!tap && !pinFirst) guess(p);
    else if (tap && pending && Date.now() - pendingAt.current > DOUBLE_TAP_MS
      && at.distanceTo(mapRef.current!.latLngToContainerPoint(toLatLng(pending))) < PIN_TAP_PX) guess(pending);
    else {
      pendingAt.current = Date.now();
      setPending(p);
    }
  }

  function handleKey(e: KeyboardEvent) {
    const tgt = e.target instanceof Element ? e.target : null;
    if (tgt?.closest('input, select, textarea') || e.metaKey || e.ctrlKey || e.altKey) return;
    const k = e.key;
    if (k === 'n' || k === 'N') {
      if (e.repeat) return;
      if (phase === 'reveal') advance();
      else if (phase === 'ask') giveHint();
      else if (Date.now() - doneAt.current > DOUBLE_TAP_MS) onNext?.(); // a double N doesn't skip the summary
    } else if ((k === 'Enter' || k === ' ') && (pending || phase === 'reveal') && !tgt?.closest('button, a')) {
      e.preventDefault();
      if (e.repeat) return; // a held key would confirm the pin and then skip the reveal
      if (pending) guess(pending);
      else advance();
    } else if (k === 'h' || k === 'H') giveHint();
  }

  // In the canton step a pin picks the canton; running out of time there ends the whole town, an
  // unconfirmed canton pin still counting.
  function guess(p: Pt | null, timedOut = false) {
    if (phase !== 'ask') return;
    if (step === 'canton' && p && !timedOut) {
      pickCanton(p);
      return;
    }
    if (p && !timedOut && Date.now() - pickedAt.current < DOUBLE_TAP_MS) return; // a double-click's second click on the town
    const c = step === 'canton' && p ? findCanton(p) : picked;
    const right = cantonStep ? c === town.c : undefined;
    const elapsed = Date.now() - qStart;
    const r = scoreGuess(town, step === 'canton' ? null : p, hint, limitMs ? Math.min(elapsed, limitMs) : elapsed, timedOut, right,
      step === 'canton' ? p : cantonPin);
    if (i === towns.length - 1) onDone?.([...results.slice(0, i), r]);
    clearTownProgress(timerKey, i);
    if (!noHints && ['lost', 'timeUp'].includes(getVerdict(r)) && !localStorage.getItem(HINTS_KNOWN_KEY)) {
      localStorage.setItem(HINTS_KNOWN_KEY, '1');
      setHintTipAt(i);
    }
    setResults(rs => [...rs.slice(0, i), r]);
    setPicked(c);
    setPending(null);
    setSheetOpen(false);
    revealAt.current = Date.now();
    setPhase('reveal');
    persist(r, i);
    recordAnswer(town, r).catch(e => console.warn(e));
  }

  function pickCanton(p: Pt) {
    const c = findCanton(p);
    pickedAt.current = Date.now();
    setPicked(c);
    setCantonPin(p);
    setCantonFlash(pickedAt.current);
    if (timerKey) {
      localStorage.setItem(`hp:qc:${timerKey}:${i}`, String(c));
      localStorage.setItem(`hp:qp:${timerKey}:${i}`, JSON.stringify(p));
    }
    setPending(p); // stays for the town: who knows the spot already confirms again
  }

  function persist(r: Guess, idx: number) {
    if (!onGuess) return;
    setSave('saving');
    onGuess(r, idx).then(() => setSave('idle'), () => setSave('error'));
  }

  function giveHint() {
    // "Next town" sits where the hint button lands: a double-click on it must not burn a hint
    if (phase !== 'ask' || step === 'canton' || hintsLeft <= 0 || Date.now() - qStart < DOUBLE_TAP_MS) return;
    const h = hint + 1;
    setHint(h);
    localStorage.setItem(HINTS_KNOWN_KEY, '1');
    if (timerKey) localStorage.setItem(`hp:qh:${timerKey}:${i}`, String(h));
    setToast({ name: pinName, nbs: town.nb.slice(0, h).map(getPinName) });
  }

  function advance() {
    // "Next town" sits where "Guess here" was: a double-click must not skip the reveal
    if (phase !== 'reveal' || save !== 'idle' || Date.now() - revealAt.current < DOUBLE_TAP_MS) return;
    setSheetOpen(false);
    if (i >= towns.length - 1) {
      doneAt.current = Date.now();
      setPhase('done');
      return;
    }
    setI(i + 1);
    setHint(getSavedHint(timerKey, i + 1));
    setPicked(getSavedCanton(timerKey, i + 1));
    setCantonPin(getSavedCantonPin(timerKey, i + 1));
    setQStart(getQuestionStart(startKey, i + 1));
    setNow(Date.now());
    setPhase('ask');
  }

  // labels hang off to the right of markers, so leave room for them there
  function fly(bounds: L.LatLngBounds, maxZoom: number, padding = 40, labelRoom = 130) {
    const map = mapRef.current;
    if (!map) return;
    const hud = hudRef.current;
    const top = padding + (hud ? hud.offsetTop + hud.offsetHeight : 0);
    const o = { paddingTopLeft: L.point(padding, top), paddingBottomRight: L.point(padding + labelRoom, padding), maxZoom };
    if (reduced) map.fitBounds(bounds, o);
    else map.flyToBounds(bounds, { ...o, duration: 0.7 });
  }
}

// a reload must not restart the clock on a town that was already on screen, nor drop its hints
function getQuestionStart(timerKey: string | undefined, idx: number) {
  if (!timerKey) return Date.now();
  const key = `hp:qs:${timerKey}:${idx}`;
  const stored = Number(localStorage.getItem(key));
  if (stored) return stored;
  const now = Date.now();
  localStorage.setItem(key, String(now));
  return now;
}

const getSavedHint = (timerKey: string | undefined, idx: number) => timerKey ? Number(localStorage.getItem(`hp:qh:${timerKey}:${idx}`)) || 0 : 0;
// a reload must not give the canton another try
function getSavedCanton(timerKey: string | undefined, idx: number) {
  const v = timerKey ? localStorage.getItem(`hp:qc:${timerKey}:${idx}`) : null;
  return v === null ? null : Number(v);
}

function getSavedCantonPin(timerKey: string | undefined, idx: number): Pt | null {
  const v = timerKey ? localStorage.getItem(`hp:qp:${timerKey}:${idx}`) : null;
  return v ? JSON.parse(v) : null;
}

function clearTownProgress(timerKey: string | undefined, idx: number) {
  if (!timerKey) return;
  localStorage.removeItem(`hp:qs:${timerKey}:${idx}`);
  localStorage.removeItem(`hp:qh:${timerKey}:${idx}`);
  localStorage.removeItem(`hp:qc:${timerKey}:${idx}`);
  localStorage.removeItem(`hp:qp:${timerKey}:${idx}`);
}

function getHomeBounds(canton: string) {
  const c = CODES.indexOf(canton);
  return c < 0 ? CH : L.latLngBounds(T.filter(t => t.c === c).map(toLatLng)).pad(0.12);
}

// snapshots don't store a neighbour's canton; by position only for Gemeinden merged away since: the simplified
// outlines miss a few border villages
const getNeighbourCode = (n: Pt & { name: string }) => getCodeToAdd(n.name, T.find(x => x.name === n.name)?.c ?? findCanton(n));

function useMediaQuery(query: string) {
  const [matches, setMatches] = useState(() => matchMedia(query).matches);
  useEffect(() => {
    const m = matchMedia(query);
    const handleChange = () => setMatches(m.matches);
    m.addEventListener('change', handleChange);
    return () => m.removeEventListener('change', handleChange);
  }, [query]);
  return matches;
}
