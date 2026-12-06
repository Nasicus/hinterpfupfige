import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import type { LevelId } from './data';

const pluralize = (n: number, one: string, many: string) => (n === 1 ? one : many);

const en = {
  brandSub: 'Swiss Gemeinde duels',
  seoTitle: 'Hinterpfupfige · the Swiss Gemeinde map duel',
  seoDescription: 'Wo isch das Kaff? Find Swiss Gemeinden on the map and challenge friends to a duel with the same towns. Free, in the browser.',
  loading: 'Loading…',
  signInFailed: (e: string) => `Couldn't sign in: ${e}`,
  home: 'Home',
  ok: 'OK',

  // home
  lead: 'Wo isch das Kaff? Challenge a friend to a Gemeinde duel: same towns for both, closest pin wins.',
  newDuel: 'New duel',
  practice: 'Practice',
  tour: 'Tour',
  tourStatus: (seen: string, total: string, cycles: number) => `${seen} of ${total}${cycles ? ` · ${cycles}× completed` : ''}`,
  tourDone: (n: number, total: string) => `Done! That's all ${total} ${pluralize(n, 'Gemeinde', 'Gemeinden')}. The next tour starts over.`,
  tourNext: 'Continue',
  loadingDuels: 'Loading your duels…',
  noDuels: 'No duels yet. Start one and send the link to someone.',
  howTitle: 'How it works',
  noGoogling: <><b>No googling.</b> Honour code.</>,
  steps: [
    'You get a Gemeinde, somewhere between Genf and Romanshorn.',
    'Drop your pin on the map. Closer means more points; hints cost some.',
    'Challenge someone with a link. Same Gemeinden for both of you, round by round.',
  ] as [string, string, string],
  nameNote: (n: string) => <><b>Hinterpfupfige</b>, Swiss German: the last village before nowhere. It doesn't exist. The other {n} Gemeinden do.</>,
  inviteEyebrow: 'Duel invitation',
  listYourTurn: 'Your turn',
  listWaiting: 'Waiting',
  listFinished: 'Finished',
  accountGuest: 'Playing as a guest on this device.',
  accountPitch: 'Sign in with Google to keep your duels on all your devices.',
  signInGoogle: 'Sign in with Google',
  merging: 'Moving your guest duels to your Google account…',
  signedInAs: (email: string) => <>Signed in with Google as <b>{email}</b>.</>,
  signOut: 'Sign out',
  nameIs: (name: string) => <>Your name: <b>{name}</b></>,
  changeName: 'change',
  googleFailed: (e: string) => `Google sign-in didn't work: ${e}`,
  nobodyYet: 'Nobody yet',
  rowRound: (r: number, n: number) => `Round ${r}/${n}`,
  rowYourTurn: 'your turn',
  rowWaitingAccept: 'waiting for someone to accept',
  rowWaitingFor: (name: string) => `waiting for ${name}`,
  youWon: 'You won',
  theyWon: (name: string) => `${name} won`,
  draw: 'Draw',

  // nickname
  nickPrompt: 'What should your opponents call you?',
  nickPlaceholder: 'Nickname',

  // new duel
  rounds: 'Rounds',
  perRound: 'Gemeinden per round',
  timeLimit: 'Time per Gemeinde',
  timeCustom: 'Custom',
  timePerTown: (l: string) => `${l} per Gemeinde`,
  unlimitedTime: 'no time limit',
  timeUpShort: 'too late',
  whichTowns: 'Which towns',
  canton: 'Canton',
  allOfSwitzerland: 'All of Switzerland',
  levels: { cities: 'Cities', towns: 'Towns', villages: 'Villages', all: 'All' } satisfies Record<LevelId, string>,
  poolInfo: (total: number, pool: string) => <><b>{total}</b> {pluralize(total, 'Gemeinde', 'Gemeinden')} per player, picked from {pool}.</>,
  poolTooSmall: ' Not enough for all rounds, some will repeat.',
  create: 'Create and play round 1',
  createFailed: (e: string) => `Couldn't create the duel: ${e}`,
  howTurnsWork: "You play the first round, then send the link. Rounds alternate: whoever's turn it is plays the open round and starts the next one.",
  describe: (rounds: number, perRound: number, level: string, region: string) =>
    `${rounds} ${pluralize(rounds, 'round', 'rounds')} × ${perRound} ${pluralize(perRound, 'Gemeinde', 'Gemeinden')} · ${level} · ${region}`,
  allOfSwitzerlandLower: 'all of Switzerland',
  fromPop: (n: string) => `from ${n} inhabitants`,
  allSizes: 'every size',
  townCount: (n: number, shown: string) => `${shown} ${pluralize(n, 'Gemeinde', 'Gemeinden')}`,

  // duel
  loadingDuel: 'Loading duel…',
  duelNotFound: 'Duel not found.',
  playRound: (r: number) => `Play round ${r}`,
  startRound: (r: number) => `Start round ${r}`,
  rematch: 'Rematch',
  shareHint: 'Send the link to whoever you want to play. The first person to open it takes the duel.',
  deleteDuel: 'Delete duel',
  sureClickAgain: 'Sure? Click again',
  statusWon: 'Gwunne! You won.',
  statusWonOnPoints: (me: string, them: string) => `Gwunne! Level on rounds, but more points (${me} vs ${them}).`,
  statusWonFaster: (me: string, them: string) => `Gwunne! Level on rounds and points, but you were faster (${me} vs ${them}).`,
  statusLost: (name: string) => `${name} won. Revanche?`,
  statusLostOnPoints: (name: string, them: string, me: string) => `${name} won: level on rounds, but more points (${them} vs ${me}). Revanche?`,
  statusLostSlower: (name: string, them: string, me: string) => `${name} won: level on rounds and points, but faster (${them} vs ${me}). Revanche?`,
  statusDraw: 'Draw. Exactly the same, unbelievable.',
  statusYourTurn: 'Your turn.',
  statusWaitingAccept: 'Waiting for someone to accept.',
  statusPlayFirst: 'Play round 1, then send the link.',
  statusWaitingFor: (name: string) => `Waiting for ${name}.`,
  roundN: (r: number) => `Round ${r}`,
  playedHidden: "Played. You'll see it after your round.",
  skipped: 'skipped',
  duelFull: 'This duel already has two players.',
  startYourOwn: 'Start your own',
  challengesYou: (name: string) => `${name} challenges you`,
  joinLead: 'Same Gemeinden for both of you, closest pin wins.',
  joinNickPrompt: 'Pick a nickname to accept',
  acceptDuel: 'Accept duel',
  joinFailed: "Couldn't join the duel. Someone else might have been faster.",

  // share
  sendChallenge: 'Send challenge link',
  remind: (name: string) => `Remind ${name}`,
  linkCopied: 'Link copied',
  someone: 'Someone',
  shareChallenge: (name: string) => `${name} challenges you to a Gemeinde duel. Wo isch das Kaff?`,
  shareNudge: (name: string) => `${name} is waiting for you in our Gemeinde duel. Your turn!`,

  // play
  roundOf: (r: number, n: number, opp: string) => `Round ${r} of ${n} · vs ${opp}`,
  pickingTowns: 'Picking Gemeinden…',
  startFailed: (e: string) => `Couldn't start the round: ${e}`,
  backToDuel: 'Back to duel',
  practiceHeading: (n: number) => `Practice · ${n} towns, nothing saved`,
  playAgain: 'Play again',
  duelSomeone: 'Duel someone',

  // game
  townOf: (i: number, n: number) => <>Town <b>{i}</b> of {n}</>,
  pts: 'pts',
  time: 'Time',
  inhabitants: (n: string) => `${n} inhabitants`,
  cantonUnknown: 'Kanton ?',
  cantonName: (name: string) => `Kanton ${name}`,
  promptPending: 'Pin dropped. Confirm it, or tap somewhere else.',
  promptTouch: 'Tap the map where it is.',
  promptMouse: 'Click the map where it is.',
  subTouch: 'Pinch to zoom.',
  subMouse: 'Scroll to zoom, drag to pan.',
  near: 'Near',
  nearInline: 'near',
  guessHere: 'Guess here',
  tapMapFirst: 'Tap the map first',
  giveHint: 'Give hint',
  anotherHint: (left: number) => `Another hint (${left} left)`,
  justShowMe: 'Just show me',
  worthUpTo: (pts: string, hints: number) => <>Worth up to <b>{pts}</b> pts{hints > 0 && ` after ${hints} ${pluralize(hints, 'hint', 'hints')}`}.</>,
  hintsUsed: (n: number) => `${n} ${pluralize(n, 'hint', 'hints')}`,
  kmOff: (km: string) => `${km} off`,
  skippedCap: 'Skipped',
  yourPin: 'your pin',
  neighbours: 'Neighbours',
  nextTown: 'Next town',
  seeSummary: 'See round summary',
  saving: 'Saving…',
  saveFailed: "Couldn't save your guess.",
  retry: 'Retry',
  roundComplete: 'Round complete',
  roundYours: 'round is yours',
  roundTheirs: 'round goes to them',
  roundTied: 'tied',
  timeAvg: (total: string, avg: string) => `Time ${total} · avg ${avg} per town`,
  settings: 'Settings',
  map: 'Map',
  mapStyle: 'Map style',
  language: 'Language',
  verdicts: { timeUp: "Time's up!", skipped: 'Now you know', hammer: 'Spot on!', veryGood: 'Very good', notBad: 'Not bad', roughly: 'Roughly…', lost: 'Where are you?!' },
};

export type Dict = typeof en;

// Swiss Standard German: "ss", never "ß"
const de: Dict = {
  brandSub: 'Gemeinde-Duelle',
  seoTitle: 'Hinterpfupfige · das Gemeinde-Duell auf der Schweizer Karte',
  seoDescription: 'Wo isch das Kaff? Finde Schweizer Gemeinden auf der Karte und fordere Freunde zum Duell heraus: dieselben Gemeinden für beide. Gratis im Browser.',
  loading: 'Lädt…',
  signInFailed: e => `Anmeldung fehlgeschlagen: ${e}`,
  home: 'Startseite',
  ok: 'OK',

  lead: 'Wo isch das Kaff? Fordere jemanden zum Gemeinde-Duell heraus: dieselben Gemeinden für beide, wer näher dran ist, gewinnt.',
  newDuel: 'Neues Duell',
  practice: 'Üben',
  tour: 'Tour',
  tourStatus: (seen, total, cycles) => `${seen} von ${total}${cycles ? ` · ${cycles}× durch` : ''}`,
  tourDone: (n, total) => `Durch! Alle ${total} ${pluralize(n, 'Gemeinde', 'Gemeinden')} geschafft. Die nächste Tour beginnt von vorn.`,
  tourNext: 'Weiter',
  loadingDuels: 'Deine Duelle werden geladen…',
  noDuels: 'Noch keine Duelle. Starte eines und schick jemandem den Link.',
  howTitle: "So geht's",
  noGoogling: <><b>Googeln verboten.</b> Ehrensache.</>,
  steps: [
    'Du bekommst eine Gemeinde, irgendwo zwischen Genf und Romanshorn.',
    'Setz deinen Pin auf die Karte. Je näher, desto mehr Punkte; Tipps kosten etwas.',
    'Fordere jemanden per Link heraus. Dieselben Gemeinden für euch beide, Runde um Runde.',
  ],
  nameNote: n => <><b>Hinterpfupfige</b>, schweizerdeutsch: das hinterletzte Kaff vor dem Nirgendwo. Den Ort gibt es nicht. Die anderen {n} Gemeinden schon.</>,
  inviteEyebrow: 'Einladung zum Duell',
  listYourTurn: 'Du bist dran',
  listWaiting: 'Warten',
  listFinished: 'Beendet',
  accountGuest: 'Du spielst als Gast auf diesem Gerät.',
  accountPitch: 'Melde dich mit Google an, dann hast du deine Duelle auf allen Geräten.',
  signInGoogle: 'Mit Google anmelden',
  merging: 'Deine Gast-Duelle werden ins Google-Konto übernommen…',
  signedInAs: email => <>Mit Google angemeldet als <b>{email}</b>.</>,
  signOut: 'Abmelden',
  nameIs: name => <>Dein Name: <b>{name}</b></>,
  changeName: 'ändern',
  googleFailed: e => `Google-Anmeldung fehlgeschlagen: ${e}`,
  nobodyYet: 'Noch niemand',
  rowRound: (r, n) => `Runde ${r}/${n}`,
  rowYourTurn: 'du bist dran',
  rowWaitingAccept: 'warten, bis jemand annimmt',
  rowWaitingFor: name => `${name} ist dran`,
  youWon: 'Gewonnen',
  theyWon: name => `${name} hat gewonnen`,
  draw: 'Unentschieden',

  nickPrompt: 'Wie sollen dich deine Gegner nennen?',
  nickPlaceholder: 'Spitzname',

  rounds: 'Runden',
  perRound: 'Gemeinden pro Runde',
  timeLimit: 'Zeit pro Gemeinde',
  timeCustom: 'Eigene',
  timePerTown: l => `${l} pro Gemeinde`,
  unlimitedTime: 'ohne Zeitlimit',
  timeUpShort: 'zu spät',
  whichTowns: 'Welche Gemeinden',
  canton: 'Kanton',
  allOfSwitzerland: 'Ganze Schweiz',
  levels: { cities: 'Städte', towns: 'Kleinstädte', villages: 'Dörfer', all: 'Alle' },
  poolInfo: (total, pool) => <><b>{total}</b> {pluralize(total, 'Gemeinde', 'Gemeinden')} pro Spieler, ausgewählt aus {pool}.</>,
  poolTooSmall: ' Zu wenige für alle Runden, einige kommen mehrmals vor.',
  create: 'Erstellen und Runde 1 spielen',
  createFailed: e => `Duell konnte nicht erstellt werden: ${e}`,
  howTurnsWork: 'Du spielst die erste Runde und schickst dann den Link. Danach abwechselnd: Wer dran ist, spielt die offene Runde und startet die nächste.',
  describe: (rounds, perRound, level, region) =>
    `${rounds} ${pluralize(rounds, 'Runde', 'Runden')} × ${perRound} ${pluralize(perRound, 'Gemeinde', 'Gemeinden')} · ${level} · ${region}`,
  allOfSwitzerlandLower: 'ganze Schweiz',
  fromPop: n => `ab ${n} Einwohnern`,
  allSizes: 'jede Grösse',
  townCount: (n, shown) => `${shown} ${pluralize(n, 'Gemeinde', 'Gemeinden')}`,

  loadingDuel: 'Duell wird geladen…',
  duelNotFound: 'Duell nicht gefunden.',
  playRound: r => `Runde ${r} spielen`,
  startRound: r => `Runde ${r} starten`,
  rematch: 'Revanche',
  shareHint: 'Schick den Link, wem du willst. Wer ihn zuerst öffnet, ist dein Gegner.',
  deleteDuel: 'Duell löschen',
  sureClickAgain: 'Sicher? Nochmals klicken',
  statusWon: 'Gewonnen!',
  statusWonOnPoints: (me, them) => `Gewonnen! Gleich viele Runden, aber mehr Punkte (${me} gegen ${them}).`,
  statusWonFaster: (me, them) => `Gewonnen! Gleich viele Runden und Punkte, aber du warst schneller (${me} gegen ${them}).`,
  statusLost: name => `${name} hat gewonnen. Revanche?`,
  statusLostOnPoints: (name, them, me) => `${name} hat gewonnen: gleich viele Runden, aber mehr Punkte (${them} gegen ${me}). Revanche?`,
  statusLostSlower: (name, them, me) => `${name} hat gewonnen: gleich viele Runden und Punkte, aber schneller (${them} gegen ${me}). Revanche?`,
  statusDraw: 'Unentschieden. Exakt gleich, unglaublich.',
  statusYourTurn: 'Du bist dran.',
  statusWaitingAccept: 'Warten, bis jemand annimmt.',
  statusPlayFirst: 'Spiel Runde 1, dann schick den Link.',
  statusWaitingFor: name => `${name} ist dran.`,
  roundN: r => `Runde ${r}`,
  playedHidden: 'Gespielt. Du siehst es nach deiner Runde.',
  skipped: 'übersprungen',
  duelFull: 'Dieses Duell hat schon zwei Spieler.',
  startYourOwn: 'Eigenes starten',
  challengesYou: name => `${name} fordert dich heraus`,
  joinLead: 'Dieselben Gemeinden für euch beide, wer näher dran ist, gewinnt.',
  joinNickPrompt: 'Wähle einen Spitznamen, um anzunehmen',
  acceptDuel: 'Duell annehmen',
  joinFailed: 'Beitritt fehlgeschlagen. Vielleicht war jemand schneller.',

  sendChallenge: 'Link schicken',
  remind: name => `${name} erinnern`,
  linkCopied: 'Link kopiert',
  someone: 'Jemand',
  shareChallenge: name => `${name} fordert dich zum Gemeinde-Duell heraus. Wo isch das Kaff?`,
  shareNudge: name => `${name} wartet im Gemeinde-Duell auf dich. Du bist dran!`,

  roundOf: (r, n, opp) => `Runde ${r} von ${n} · gegen ${opp}`,
  pickingTowns: 'Gemeinden werden ausgewählt…',
  startFailed: e => `Runde konnte nicht gestartet werden: ${e}`,
  backToDuel: 'Zurück zum Duell',
  practiceHeading: n => `Üben · ${n} Gemeinden, nichts wird gespeichert`,
  playAgain: 'Nochmals',
  duelSomeone: 'Jemanden herausfordern',

  townOf: (i, n) => <>Gemeinde <b>{i}</b> von {n}</>,
  pts: 'Pkt.',
  time: 'Zeit',
  inhabitants: n => `${n} Einwohner`,
  cantonUnknown: 'Kanton ?',
  cantonName: name => `Kanton ${name}`,
  promptPending: 'Pin gesetzt. Bestätige oder tippe woanders hin.',
  promptTouch: 'Tippe auf die Karte, wo es liegt.',
  promptMouse: 'Klicke auf die Karte, wo es liegt.',
  subTouch: 'Mit zwei Fingern zoomen.',
  subMouse: 'Mausrad zum Zoomen, ziehen zum Verschieben.',
  near: 'In der Nähe',
  nearInline: 'bei',
  guessHere: 'Hier ist es',
  tapMapFirst: 'Zuerst auf die Karte tippen',
  giveHint: 'Tipp geben',
  anotherHint: left => `Noch ein Tipp (${left} übrig)`,
  justShowMe: 'Zeig es mir einfach',
  worthUpTo: (pts, hints) => <>Bis zu <b>{pts}</b> Punkte{hints > 0 && ` nach ${hints} ${pluralize(hints, 'Tipp', 'Tipps')}`}.</>,
  hintsUsed: n => `${n} ${pluralize(n, 'Tipp', 'Tipps')}`,
  kmOff: km => `${km} daneben`,
  skippedCap: 'Übersprungen',
  yourPin: 'dein Pin',
  neighbours: 'Nachbarn',
  nextTown: 'Nächste Gemeinde',
  seeSummary: 'Zur Rundenübersicht',
  saving: 'Wird gespeichert…',
  saveFailed: 'Deine Antwort konnte nicht gespeichert werden.',
  retry: 'Nochmals versuchen',
  roundComplete: 'Runde beendet',
  roundYours: 'Runde geht an dich',
  roundTheirs: 'Runde verloren',
  roundTied: 'unentschieden',
  timeAvg: (total, avg) => `Zeit ${total} · Schnitt ${avg} pro Gemeinde`,
  settings: 'Einstellungen',
  map: 'Karte',
  mapStyle: 'Kartenstil',
  language: 'Sprache',
  verdicts: { timeUp: 'Zeit abgelaufen!', skipped: 'Jetzt weisst du es', hammer: 'Volltreffer!', veryGood: 'Sehr gut', notBad: 'Nicht schlecht', roughly: 'Ungefähr…', lost: 'Wo bist du?!' },
};

const gsw: Dict = {
  brandSub: 'Gmeind-Duell',
  seoTitle: 'Hinterpfupfige · s Gmeind-Duell uf de Schwiizer Chartä',
  seoDescription: 'Wo isch das Kaff? Find Schwiizer Gmeinde uf de Chartä und forder dini Fründe zum Duell use: di gliiche Gmeinde für beidi. Gratis im Browser.',
  loading: 'Am Lade…',
  signInFailed: e => `Amälde hät nöd klappt: ${e}`,
  home: 'Startsite',
  ok: 'OK',

  lead: 'Wo isch das Kaff? Forder öpper zum Gmeind-Duell use: di gliiche Gmeinde für beidi, wer nöcher dra isch, günnt.',
  newDuel: 'Neus Duell',
  practice: 'Üebe',
  tour: 'Tour',
  tourStatus: (seen, total, cycles) => `${seen} vo ${total}${cycles ? ` · ${cycles}× dure` : ''}`,
  tourDone: (n, total) => `Dure! Alli ${total} ${pluralize(n, 'Gmeind', 'Gmeinde')} gschafft. Di nächscht Tour fangt vo vorne a.`,
  tourNext: 'Wiiter',
  loadingDuels: 'Dini Duell wärded glade…',
  noDuels: 'No kei Duell. Start eis und schick öpperem de Link.',
  howTitle: 'So gaht s',
  noGoogling: <><b>Googlä isch verbote.</b> Ehresach.</>,
  steps: [
    'Du bechunnsch e Gmeind, irgendwo zwüsche Genf und Romanshorn.',
    'Setz din Pin uf d Chartä. Je nöcher, desto meh Pünkt; Tipps chostet echli.',
    'Forder öpper per Link use. Di gliiche Gmeinde für eu beidi, Rundi für Rundi.',
  ],
  nameNote: n => <><b>Hinterpfupfige</b>: s hinderletschte Kaff vor em Nüt. Gits nöd. Di andere {n} Gmeinde scho.</>,
  inviteEyebrow: 'Iiladig zum Gmeind-Duell',
  listYourTurn: 'Du bisch dra',
  listWaiting: 'Am Warte',
  listFinished: 'Fertig',
  accountGuest: 'Du spilsch als Gast uf däm Grät.',
  accountPitch: 'Mit Google amälde, dänn hesch dini Duell uf allne Grät.',
  signInGoogle: 'Mit Google amälde',
  merging: 'Dini Gast-Duell wärded is Google-Konto übernoh…',
  signedInAs: email => <>Mit Google agmäldet als <b>{email}</b>.</>,
  signOut: 'Abmälde',
  nameIs: name => <>Din Namä: <b>{name}</b></>,
  changeName: 'ändere',
  googleFailed: e => `Google-Amäldig hät nöd klappt: ${e}`,
  nobodyYet: 'No niemer',
  rowRound: (r, n) => `Rundi ${r}/${n}`,
  rowYourTurn: 'du bisch dra',
  rowWaitingAccept: 'am Warte, bis öpper animmt',
  rowWaitingFor: name => `${name} isch dra`,
  youWon: 'Gunne',
  theyWon: name => `${name} hät gunne`,
  draw: 'Unentschiedä',

  nickPrompt: 'Wie sölled dir dini Gägner säge?',
  nickPlaceholder: 'Namä',

  rounds: 'Rundene',
  perRound: 'Gmeinde pro Rundi',
  timeLimit: 'Ziit pro Gmeind',
  timeCustom: 'Eigeti',
  timePerTown: l => `${l} pro Gmeind`,
  unlimitedTime: 'ohni Ziitlimit',
  timeUpShort: 'z spat',
  whichTowns: 'Weli Gmeinde',
  canton: 'Kanton',
  allOfSwitzerland: 'Ganzi Schwiiz',
  levels: { cities: 'Städt', towns: 'Städtli', villages: 'Dörfer', all: 'Alli' },
  poolInfo: (total, pool) => <><b>{total}</b> {pluralize(total, 'Gmeind', 'Gmeinde')} pro Spiler, usgwählt us {pool}.</>,
  poolTooSmall: ' Z wenig für alli Rundene, es paar chömed doppelt.',
  create: 'Erstelle und Rundi 1 spile',
  createFailed: e => `Duell erstelle hät nöd klappt: ${e}`,
  howTurnsWork: 'Du spilsch di erscht Rundi und schicksch dänn de Link. Dänn abwächsligswiis: Wer dra isch, spilt di offeni Rundi und startet di nächscht.',
  describe: (rounds, perRound, level, region) =>
    `${rounds} ${pluralize(rounds, 'Rundi', 'Rundene')} × ${perRound} ${pluralize(perRound, 'Gmeind', 'Gmeinde')} · ${level} · ${region}`,
  allOfSwitzerlandLower: 'ganzi Schwiiz',
  fromPop: n => `ab ${n} Iiwohner`,
  allSizes: 'jedi Grössi',
  townCount: (n, shown) => `${shown} ${pluralize(n, 'Gmeind', 'Gmeinde')}`,

  loadingDuel: 'Duell wird glade…',
  duelNotFound: 'Duell nöd gfunde.',
  playRound: r => `Rundi ${r} spile`,
  startRound: r => `Rundi ${r} starte`,
  rematch: 'Revanche',
  shareHint: 'Schick de Link, wem du wotsch. Wer en zerscht uftuet, isch din Gägner.',
  deleteDuel: 'Duell lösche',
  sureClickAgain: 'Sicher? Nomal klicke',
  statusWon: 'Gunne!',
  statusWonOnPoints: (me, them) => `Gunne! Gliich vill Rundene, aber meh Pünkt (${me} gäge ${them}).`,
  statusWonFaster: (me, them) => `Gunne! Gliich vill Rundene und Pünkt, aber du bisch schnäller gsi (${me} gäge ${them}).`,
  statusLost: name => `${name} hät gunne. Revanche?`,
  statusLostOnPoints: (name, them, me) => `${name} hät gunne: gliich vill Rundene, aber meh Pünkt (${them} gäge ${me}). Revanche?`,
  statusLostSlower: (name, them, me) => `${name} hät gunne: gliich vill Rundene und Pünkt, aber schnäller (${them} gäge ${me}). Revanche?`,
  statusDraw: 'Unentschiedä. Exakt gliich, unglaublich.',
  statusYourTurn: 'Du bisch dra.',
  statusWaitingAccept: 'Am Warte, bis öpper animmt.',
  statusPlayFirst: 'Spil Rundi 1, dänn schick de Link.',
  statusWaitingFor: name => `${name} isch dra.`,
  roundN: r => `Rundi ${r}`,
  playedHidden: 'Gspilt. Du gsehsch es nach dinere Rundi.',
  skipped: 'übersprunge',
  duelFull: 'Das Duell hät scho zwei Spiler.',
  startYourOwn: 'Es eignigs starte',
  challengesYou: name => `${name} forderet dich use`,
  joinLead: 'Di gliiche Gmeinde für eu beidi, wer nöcher dra isch, günnt.',
  joinNickPrompt: 'Wähl en Namä zum aanäh',
  acceptDuel: 'Duell aanäh',
  joinFailed: 'Biiträte hät nöd klappt. Villicht isch öpper schnäller gsi.',

  sendChallenge: 'Link schicke',
  remind: name => `${name} stupfe`,
  linkCopied: 'Link kopiert',
  someone: 'Öpper',
  shareChallenge: name => `${name} forderet dich zum Gmeind-Duell use. Wo isch das Kaff?`,
  shareNudge: name => `${name} wartet im Gmeind-Duell uf di. Du bisch dra!`,

  roundOf: (r, n, opp) => `Rundi ${r} vo ${n} · gäge ${opp}`,
  pickingTowns: 'Gmeinde wärded usgsuecht…',
  startFailed: e => `Rundi starte hät nöd klappt: ${e}`,
  backToDuel: 'Zrugg zum Duell',
  practiceHeading: n => `Üebe · ${n} Gmeinde, nüt wird gspeicheret`,
  playAgain: 'Nomal',
  duelSomeone: 'Öpper usefordere',

  townOf: (i, n) => <>Gmeind <b>{i}</b> vo {n}</>,
  pts: 'Pünkt',
  time: 'Ziit',
  inhabitants: n => `${n} Iiwohner`,
  cantonUnknown: 'Kanton ?',
  cantonName: name => `Kanton ${name}`,
  promptPending: 'Pin gsetzt. Bestätig oder tipp nöimet anders ane.',
  promptTouch: 'Tipp det uf d Chartä wo s isch.',
  promptMouse: 'Klick uf d Chartä wo s isch.',
  subTouch: 'Mit zwei Finger zoome.',
  subMouse: 'Mit em Muusrad zoome, zie zum Verschiebe.',
  near: 'I de Nöchi',
  nearInline: 'bi',
  guessHere: 'Da isch es',
  tapMapFirst: 'Zerscht uf d Chartä tippe',
  giveHint: 'Tipp gäh',
  anotherHint: left => `No en Tipp (no ${left})`,
  justShowMe: 'Zeig mer s eifach',
  worthUpTo: (pts, hints) => <>Bis zu <b>{pts}</b> Pünkt{hints > 0 && ` nach ${hints} ${pluralize(hints, 'Tipp', 'Tipps')}`}.</>,
  hintsUsed: n => `${n} ${pluralize(n, 'Tipp', 'Tipps')}`,
  kmOff: km => `${km} dänäbed`,
  skippedCap: 'Übersprunge',
  yourPin: 'din Pin',
  neighbours: 'Nachbare',
  nextTown: 'Nächschti Gmeind',
  seeSummary: 'Zur Rundi-Übersicht',
  saving: 'Wird gspeicheret…',
  saveFailed: 'Speichere hät nöd klappt.',
  retry: 'Nomal probiere',
  roundComplete: 'Rundi fertig',
  roundYours: 'Rundi ghört dir',
  roundTheirs: 'Rundi verlore',
  roundTied: 'unentschiedä',
  timeAvg: (total, avg) => `Ziit ${total} · Schnitt ${avg} pro Gmeind`,
  settings: 'Iistellige',
  map: 'Chartä',
  mapStyle: 'Chartä-Stil',
  language: 'Sprach',
  verdicts: { timeUp: 'Ziit abgloffe!', skipped: 'Jetzt weisch es', hammer: 'Hammer!', veryGood: 'Sehr guet', notBad: 'Nöd schlecht', roughly: 'Ungfähr…', lost: 'Wo bisch du?!' },
};

export type Lang = 'en' | 'de' | 'gsw';
const DICTS: Record<Lang, Dict> = { en, de, gsw };
export const LANGS: { id: Lang; label: string }[] = [
  { id: 'gsw', label: 'Schwiizerdütsch' },
  { id: 'de', label: 'Deutsch' },
  { id: 'en', label: 'English' },
];
const KEY = 'hp:lang';

// start page per language, prerendered for search engines; '/' forwards to one of them (scripts/prerender.mjs)
export const LANG_PATHS: Record<Lang, string> = { gsw: '/ch', de: '/de', en: '/en' };
export const getPathLang = (path: string) => (Object.keys(LANG_PATHS) as Lang[]).find(l => LANG_PATHS[l] === path.replace(/\/$/, ''));

// a language URL wins and sticks; otherwise de-CH browsers get Swiss German: it's a game among Swiss friends.
// Keep in sync with the redirect script for '/' in scripts/prerender.mjs.
function getInitialLang(): Lang {
  const fromPath = getPathLang(location.pathname);
  if (fromPath) {
    localStorage.setItem(KEY, fromPath);
    return fromPath;
  }
  const saved = localStorage.getItem(KEY);
  if (saved === 'en' || saved === 'de' || saved === 'gsw') return saved;
  for (const l of navigator.languages) {
    if (/^(gsw|de-CH|de-LI)/i.test(l)) return 'gsw';
    if (/^de/i.test(l)) return 'de';
    if (/^en/i.test(l)) return 'en';
  }
  return 'en';
}

const LangContext = createContext<{ lang: Lang; setLang: (l: Lang) => void }>({ lang: 'en', setLang: () => {} });

// `initial` skips detection, for prerendering where there's no browser
export function LangProvider({ children, initial }: { children: ReactNode; initial?: Lang }) {
  const [lang, setLangState] = useState(() => initial ?? getInitialLang());
  useEffect(() => { document.documentElement.lang = lang; }, [lang]);
  return <LangContext.Provider value={{ lang, setLang }}>{children}</LangContext.Provider>;

  function setLang(l: Lang) {
    localStorage.setItem(KEY, l);
    setLangState(l);
  }
}

export const useT = () => DICTS[useContext(LangContext).lang];
export const getDict = (l: Lang) => DICTS[l];

export function LangSelect() {
  const { lang, setLang } = useContext(LangContext);
  const t = useT();
  return (
    <select aria-label={t.language} value={lang} onChange={e => handleChange(e.target.value as Lang)}>
      {LANGS.map(l => <option key={l.id} value={l.id}>{l.label}</option>)}
    </select>
  );

  // on a language's start page the URL follows, or a reload would switch back; same page, so no navigation
  function handleChange(l: Lang) {
    setLang(l);
    if (getPathLang(location.pathname)) history.replaceState(null, '', LANG_PATHS[l]);
  }
}
