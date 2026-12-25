import Image from "next/image";
import Link from "next/link";

export default function CreditsPage() {
  return (
    <main className="credits">
      <Link href="/editor">← Zur Werkstatt</Link>
      <span className="eyebrow" style={{ marginTop: 40 }}>KUTTE / QUELLEN & HINWEISE</span>
      <h1>Die Geschichten hinter<br />deiner Geschichte.</h1>
      <h2>Bands: MusicBrainz</h2>
      <p>Bandnamen und Suchinformationen stammen aus <a href="https://musicbrainz.org" rel="noreferrer">MusicBrainz</a>. Band-Patches verwenden eigene Stoff- und Schriftgestaltungen, keine nachgezeichneten Bandlogos. Hinweise zu Datenlizenzen: <a href="https://musicbrainz.org/doc/About/Data_License" rel="noreferrer">MusicBrainz Data License</a>.</p>
      <h2>Filme: The Movie Database (TMDB)</h2>
      <Image className="credits-logo" src={`${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/tmdb.svg`} width={140} height={18} alt="The Movie Database (TMDB)" />
      <p>This product uses the TMDB API but is not endorsed or certified by TMDB.</p>
      <p>Filminformationen und optionale Poster stammen aus <a href="https://www.themoviedb.org" rel="noreferrer">TMDB</a>. Eine Verbindung bedeutet keine Übertragung von Bildrechten; die Rechte an Bildern liegen bei ihren jeweiligen Rechteinhabern.</p>
      <h2>Bücher: Open Library</h2>
      <p>Buchtitel, Autoren und optionale Cover stammen aus <a href="https://openlibrary.org" rel="noreferrer">Open Library / Internet Archive</a>. Es gelten die <a href="https://openlibrary.org/developers/licensing" rel="noreferrer">Lizenz- und Nutzungshinweise von Open Library</a>. Coverrechte liegen bei ihren jeweiligen Rechteinhabern.</p>
      <h2>Eigene Patch-Motive</h2>
      <p>Die acht Motive unter „Eigene Patches“ sind eigene Bilder von Doomsday Radio. Sie liegen als Dateien auf dieser Seite. „Motiv ändern“ kann einen bestehenden Patch durch so ein Bild ersetzen; passt das quadratische Motiv an der alten Stelle nicht, wird es verkleinert oder leicht verschoben. Solange das Bild sichtbar ist, zeigt der Patch das Motiv selbst. Die gespeicherte Beschriftung bleibt als Rückfall erhalten, falls die Datei fehlt.</p>
      <h2>Besucherzählung: NeatStats</h2>
      <p>Diese Seite lädt das Zählskript von <a href="https://neatstats.net" rel="noreferrer">NeatStats</a>. Es erfasst Seitenaufrufe. Das URL-Fragment mit deiner Gestaltung bleibt im Browser und ist nicht Teil des gezählten Pfads. Wie bei jedem externen Skript sieht der Anbieter dabei unter anderem deine IP-Adresse.</p>
      <h2>Ein Link, kein Konto</h2>
      <p>Der Hex-Code hinter dem # enthält deinen Seed oder deine vollständige Gestaltung. Es gibt keine Profil-Datenbank. Ein geteiltes Design ändert sich nicht, wenn jemand eine Kopie bearbeitet. Jede gültige Änderung steht sofort in der Adresse. Speichere den Link, bevor du einen neuen Entwurf öffnest. Der Rückgängig-Verlauf endet beim Neuladen oder Verlassen der Seite.</p>
      <p>Der Code ist keine Verschlüsselung und kein Passwort. Jeder mit dem Link kann die Informationen lesen und eigene Kopien gestalten. Das URL-Fragment wird nicht an unseren Server geschickt. {process.env.NEXT_PUBLIC_KUTTE_STATIC === "1"
        ? "Dieser statische Export enthält keine Katalogsuche. Gespeicherte Cover und Poster lädt der Browser weiterhin direkt bei TMDB oder Open Library, falls ein Link solche Bilder enthält. Diese Anbieter sehen dabei unter anderem deine IP-Adresse."
        : "Suchanfragen gehen über unseren Server an die Kataloganbieter; externe Cover und Poster werden vom Browser bei ihren Anbietern geladen. Diese sehen dabei unter anderem deine IP-Adresse."} Bildquellen können ausfallen; dann bleibt die Textbeschriftung erhalten.</p>
      <h2>Eigene Formen statt Marken</h2>
      <p>Das 3D-Modell, die Stofftexturen und Dekorationen sind prozedural erstellt. Der Dreizack-Stern ist ein eigenes geometrisches Motiv, kein Mercedes-Benz-Logo. Die Rasierklinge ist ausschliesslich ein dekoratives 3D-Element.</p>
      <p>Dies ist ein lokales, nicht-kommerzielles MVP. Vor einer Veröffentlichung oder kommerziellen Nutzung müssen Anbieterbedingungen und Bildrechte erneut geprüft werden.</p>
    </main>
  );
}
