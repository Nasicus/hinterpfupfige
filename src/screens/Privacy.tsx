import { Page } from '../components/Page';
import { useLang, useT } from '../i18n';
import { useTitle } from '../router';

const CONTACT = 'hallo@hinterpfupfige.ch';
const mail = <a href={`mailto:${CONTACT}`}>{CONTACT}</a>;

// Swiss German gets the German text: legal text reads best in Standard German
export function Privacy() {
  const t = useT();
  const lang = useLang();
  useTitle(`${t.privacy} · Hinterpfupfige`);
  return <Page><article className="legal">{lang === 'en' ? <English /> : <German />}</article></Page>;
}

function German() {
  return <>
    <h2>Datenschutz & Impressum</h2>
    <p className="worth">Stand: Dezember 2026</p>

    <h3>Wer</h3>
    <p>Hinterpfupfige ist ein privates, nicht kommerzielles Hobbyprojekt von Patrick Zenhäusern, Schweiz. Er ist verantwortlich für
      die Bearbeitung deiner Daten im Sinn des Datenschutzgesetzes (DSG). Kontakt: {mail}</p>

    <h3>Was gespeichert wird</h3>
    <ul>
      <li><b>Gastkonto:</b> Beim ersten Besuch bekommt dein Browser ein anonymes Konto mit einer zufälligen ID.</li>
      <li><b>Spieldaten:</b> dein Nickname, deine Duelle (Gemeinden, Klicks, Punkte, Zeiten, Nachrichten an den Gegner), deine Tour (Fortschritt, Klicks, Punkte, Zeiten), deine Bestwerte beim Üben und die Gemeinden, die du noch nicht kanntest.</li>
      <li><b>Mit Google-Anmeldung:</b> E-Mail-Adresse, Name und Profilbild-Link deines Google-Kontos, damit dein Konto auf allen
        Geräten dasselbe ist. Der Vorname wird als Nickname vorgeschlagen. Andere Spieler sehen deine E-Mail-Adresse nie; ich sehe sie
        in der Firebase-Verwaltung, nutze sie aber für nichts.</li>
      <li><b>Mit E-Mail-Anmeldung:</b> deine E-Mail-Adresse, aus demselben Grund und genauso unsichtbar für andere. Den Anmeldelink
        verschickt Google (Firebase) an diese Adresse.</li>
      <li><b>Benachrichtigungen:</b> Wenn du sie einschaltest, ein Token für dein Gerät und deine Sprache, um dir zu melden, wenn du
        dran bist. Zugestellt werden sie über Google und den Push-Dienst deines Browsers.</li>
      <li><b>In deinem Browser:</b> deine Anmeldung (bis der Anmeldelink benutzt ist auch die Adresse, an die er ging), dein Nickname und Einstellungen wie Sprache, Karte und deine letzten
        Spieleinstellungen. Löschst du die Browserdaten, ist ein Gastkonto weg.</li>
    </ul>
    <p>Dein Duell-Gegner sieht deinen Nickname, deine Ergebnisse und Nachrichten in eurem Duell, solange es noch niemand angenommen hat auch jeder mit dem Link dazu.
      Es gibt keine Werbung, kein Tracking und keine Analyse-Tools.</p>

    <h3>Wo die Daten liegen</h3>
    <p>Die Spieldaten liegen bei Google Firebase in Zürich. Die Konten (bei Anmeldung samt E-Mail-Adresse, bei Google auch Name und
      Profilbild-Link) speichert Google in den USA. Die Website und die Benachrichtigungen laufen über weltweit verteilte Server von
      Google, die technische Zugriffsdaten wie IP-Adresse und Zeitpunkt protokollieren. Für die USA ist Google unter dem Swiss-U.S.
      Data Privacy Framework zertifiziert, für andere Länder gelten Standardvertragsklauseln.</p>

    <h3>Karten</h3>
    <p>Die Karte lädt dein Browser direkt bei den Kartenanbietern, die dabei deine IP-Adresse sehen: standardmässig OpenFreeMap
      (Kartendaten und die Schrift der Karte) und swisstopo (Bundesamt für Landestopografie, das Relief), sonst OpenStreetMap über den Server
      der FOSSGIS e.V. (Deutschland), swisstopo oder, nur wenn du sie wählst, Google Maps. Die übrigen Schriften kommen von dieser Website selbst.</p>

    <h3>Daten</h3>
    <p>Gemeinde-Positionen © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap-Mitwirkende</a> (ODbL) und © swisstopo, Namen und Einwohnerzahlen von Wikidata, die Gemeindeliste und die Kantonsgrenzen vom Bundesamt für Statistik (BFS), GEOSTAT.</p>

    <h3>Deine Rechte</h3>
    <p>Die Daten bleiben gespeichert, bis du sie löschen lässt. Du kannst jederzeit Auskunft verlangen, sie berichtigen oder löschen
      lassen: {mail}. Als Gast schick bitte den Link zu einem deiner Duelle mit, damit ich dein Konto finde.</p>
  </>;
}

function English() {
  return <>
    <h2>Privacy & imprint</h2>
    <p className="worth">As of December 2026</p>

    <h3>Who</h3>
    <p>Hinterpfupfige is a private, non-commercial hobby project by Patrick Zenhäusern, Switzerland, who is responsible for processing
      your data under the Swiss Data Protection Act (FADP). Contact: {mail}</p>

    <h3>What is stored</h3>
    <ul>
      <li><b>Guest account:</b> on your first visit, your browser gets an anonymous account with a random ID.</li>
      <li><b>Game data:</b> your nickname, your duels (Gemeinden, clicks, points, times, messages to your opponent), your tour (progress, clicks, points, times), your practice records and the Gemeinden you didn't know yet.</li>
      <li><b>With Google sign-in:</b> the email address, name and profile picture link of your Google account, so your account is the
        same on every device. Your first name is suggested as nickname. Other players never see your email address; I can see it in
        the Firebase console but don't use it for anything.</li>
      <li><b>With e-mail sign-in:</b> your email address, for the same reason and just as invisible to others. Google (Firebase) sends
        the sign-in link to it.</li>
      <li><b>Notifications:</b> if you turn them on, a token for your device and your language, to tell you when it's your turn.
        They are delivered via Google and your browser's push service.</li>
      <li><b>In your browser:</b> your sign-in (until the sign-in link is used, also the address it went to), your nickname and settings such as language, map and your last game settings. If you
        clear your browser data, a guest account is gone.</li>
    </ul>
    <p>Your duel opponent sees your nickname, your results and messages in your duel, and until someone accepts it, so does anyone with its link. There
      are no ads, no tracking and no analytics tools.</p>

    <h3>Where the data is</h3>
    <p>Game data is stored with Google Firebase in Zurich. Accounts (once signed in including email address, with Google also name and profile
      picture link) are stored by Google in the USA. The website and notifications run on Google servers around the world, which log
      technical access data such as IP address and time. For the USA, Google is certified under the Swiss-U.S. Data Privacy Framework;
      for other countries, standard contractual clauses apply.</p>

    <h3>Maps</h3>
    <p>Your browser loads the map directly from the map providers, who see your IP address: by default OpenFreeMap (map data and the
      map's font) and swisstopo (Federal Office of Topography, the relief), otherwise OpenStreetMap via the server of FOSSGIS e.V. (Germany),
      swisstopo or, only if you pick it, Google Maps. All other fonts come from this website itself.</p>

    <h3>Data</h3>
    <p>Municipality positions © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a> (ODbL) and © swisstopo, names and population from Wikidata, the list of municipalities and the canton boundaries from the Federal Statistical Office (FSO), GEOSTAT.</p>

    <h3>Your rights</h3>
    <p>Data is kept until you ask for deletion. You can ask at any time what data is stored about you, and have it corrected or
      deleted: {mail}. As a guest, please include the link to one of your duels so I can find your account.</p>
  </>;
}
