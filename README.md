# Kutte

Eine stilisierte echte 3D-Metal-Kutte als teilbares Profil: Jeans oder Leder, Patches für Bands, Filme und Bücher sowie Nieten, eigene Dreizack-Sterne und dekorative Rasierklingen. Ohne Konto und ohne Profil-Datenbank.

Kutte ist der Charakter-Baukasten von **Doomsday Radio**, einem Radiosender nach dem Weltuntergang. Zuhörer gestalten hier die Kutte ihrer Figur und teilen sie als Link.

## Charakter

- **Spuren**: Der Regler hat die Stufen *Neu*, *Getragen*, *Vernarbt* und *Ödland*; neue Kutten starten mit *Getragen*. *Neu* zeigt dunkleren Stoff, kaum abgestoßene Kanten und blankes Metall. Ab *Vernarbt* kommen Flecken, Sonnenbleiche, Wüstenstaub auf Stoff und Patches, matteres Metall und bei Jeans ein ausgefranster Saum hinzu. *Ödland* ergänzt Brandflecken, drei ausgefranste Löcher, Fransen an den Armlöchern und stumpfes, rostfarbenes Metall. Die Spuren liegen pro Seed immer an denselben Stellen.
- **Schriftzüge**: Die Formen ⌒ *Bogen oben* und ⌣ *Bogen unten* machen aus einem Patch einen gebogenen Schriftzug, zum Beispiel oben die Crew und unten die Zone. Auf dem Rücken springt er an seinen festen Platz über bzw. unter dem Hauptpatch. *Rechteck* macht wieder einen normalen Patch daraus. Der Hauptpatch selbst bleibt rechteckig.
- **⚄ Würfeln** erzeugt einen ganzen Charakter: Crew- und Zonen-Schriftzug, Patches, Deko, Material und Spuren. Ein Schritt zurück holt den vorherigen Entwurf.
- **↶ Rückgängig / ↷ Wiederholen** (Strg+Z, Strg+Umschalt+Z oder Strg+Y; auf dem Mac mit ⌘): bis zu 100 Schritte. Schnelle Änderungen am selben Regler oder Text innerhalb von 1,2 Sekunden zählen als ein Schritt. Jeder Schritt aktualisiert sofort die URL, ohne zusätzlichen Zurück-Eintrag im Browser. Der Verlauf gilt nur für die geöffnete Seite und ist nicht Teil des Links.
- **Auswahl-Kürzel und Duplizieren**: Entf (oder Rücktaste) entfernt das gewählte Objekt, außer der Fokus liegt auf einem Regler, der Objektliste oder einem Eingabefeld. Esc hebt die Auswahl auf, „Duplizieren“ legt eine Kopie daneben (Hauptpatch und Schriftzüge werden dabei zu normalen Patches). Alles ist rückgängig machbar. Die Katalogsuche wiederholt kurzzeitige Fehler (429/502/503) einmal automatisch, Konfigurationsfehler sofort. Im Teilen-Popup bietet „Senden“ das Teilen-Menü des Geräts, sofern vorhanden. **＋ Patch** enthält die eigenen Kuttenmotive, die Katalogsuche und freien Text.
- **Bild speichern** im Teilen-Popup lädt die aktuelle Ansicht als `kutte.png` herunter: ohne Auswahlmarkierung, auf dunklem, staubigem Grund. Der animierte Hintergrund gehört nicht zum Bild.

## Doomsday-Atmosphäre

Die Kutte schwebt vor dem Hintergrund von doomsday.radio: verblasste Landkarte, orange Wählscheibe mit Skala, treibender Staub, Rostschleier, Vignette und feine Störlinien. Der Rauch reagiert auf die Mauszeiger-Bewegung (WebGL, [webgl-fluid-enhanced](https://www.npmjs.com/package/webgl-fluid-enhanced)) und steht bei reduzierter Bewegung still. Die Landkarte liegt als `src/app/doomsday-landkarte-stylized.jpg` bei. Das warme Hauptlicht und ein kühles Konturlicht halten Jeans, Patches und Metall im Vordergrund klar erkennbar.

Der Hintergrund liegt hinter dem transparenten 3D-Canvas und fängt keine Maus-/Touch-Ereignisse ab. Sandschleier laufen über CSS-Transformationen. Die Kutte wird nicht mehr als starrer Block per CSS auf und ab bewegt: Ihr Stoff reagiert auf simulierten Wind. Der Hintergrund benötigt keine externen Bilder und verändert keine gespeicherten Gestaltungsdaten.

## Rücken-Hauptpatch und Dekorationen

Die Beispiel-Kutten aus einfachen Seed-Links haben einen größeren, mittig angeordneten Hauptpatch auf dem Rücken, mit kleineren Patches darüber und darunter. Den Hauptpatch in der Objektliste oder auf dem Stoff auswählen, um Beschriftung, Höhe, Garnfarbe und Größe zu bearbeiten. Er bleibt horizontal mittig und gerade; seine Breite ist zwischen 0,9 und 1,65 einstellbar. Normale Patches bleiben auf maximal 0,85 begrenzt.

Jeder ausgewählte Text- oder Katalog-Patch kann über **Hauptpatch** das neue Hauptmotiv werden. Der bisherige Hauptpatch bleibt als kleiner normaler Patch erhalten; es gibt höchstens einen Hauptpatch. **Hauptpatch ✓** verkleinert ihn wieder zu einem normalen Patch. Entfernen ist ebenfalls möglich. Das Objektlimit zählt den Hauptpatch als einen Patch.

Dekorationen: Nieten, Dreizack-Sterne, Rasierklingen, Spikes, Ketten aus einzelnen Metallgliedern, Metallringe, Sicherheitsnadeln und Blitze. Alle sind echte 3D-Elemente, auf beiden Seiten platzierbar, skalierbar, drehbar und im geteilten Link enthalten.

## Stoff und Verarbeitung

Denim verwendet eigene prozedurale Farb-, Höhen- und Rauheits-Texturen in 1.024 × 1.024 Pixeln: feine diagonale 3:1-Köperwebung, gedämpfte Kett-/Schussfäden, mehrskalige unregelmäßige Auswaschungen und längliche Faserverdickungen. Die Webung hat am Kragen und an der Knopfleiste dieselbe Größenordnung wie am Körper. Helle Abnutzung folgt Saum, Öffnung und Armlochrändern statt sich nur als Kachel zu wiederholen. Geteilte Geometrie-Vertices erzeugen glatte, nach außen gerichtete Normalen; leichte Falten beeinflussen das Licht. Leder hat eine eigene, weniger raue Körnung. Doppelte plastische Nähte verlaufen am Saum und an der Knopfleiste.

Patches sind keine starren Boxen: Ihr leicht gewölbtes Stoffmesh folgt der Jackenoberfläche, die Kanten sind unregelmäßig, mit feinen Randfasern und einzeln modellierten Stichen. Stichlänge, Winkel und Abstand variieren reproduzierbar anhand der Objekt-ID. Dadurch bleibt die Verarbeitung beim Öffnen desselben Links identisch. Stoff- und Schrifttexturen werden lokal erzeugt. Eigene Patch-Motive liegen als WebP unter `public/patches/` und werden vom Browser geladen; Katalogbilder kommen weiter von den Anbietern. Beim Verschieben bleiben Patch-Texturen und geladene Bilder erhalten, statt bei jeder Positionsänderung erneut angelegt zu werden.

### Beweglicher Stoff

Ein grobes Masse-Feder-Gewebe mit 28 × 64 Zellen verformt die feinere sichtbare Geometrie. Schulterpunkte bleiben gehalten; strukturelle, diagonale und Biege-Verbindungen begrenzen die Dehnung. Schwerkraft, gedämpfte Bewegung und räumlich unterschiedliche Windböen lassen den freien Saum nachgeben. Vorgeformte Falten, eine abfallende Schulterlinie, dünne zugeschnittene Kragenteile und die doppelte Rückenpasse geben dem Stoff auch im Stillstand Form.

Kutte, Patches, Randfasern und Nähte verwenden dasselbe interpolierte Verformungsfeld. Metallteile werden mitgeführt, aber nicht weichgebogen. Die Mesh-Normalen werden erneuert; Schatten und Auswahl beziehen sich auf die tatsächlich verformte Geometrie, nicht auf eine reine Shader-Illusion.

Die Simulation arbeitet mit festen 1/60-Sekunden-Schritten und höchstens 30 Aktualisierungsimpulsen pro Sekunde; lange Unterbrechungen werden begrenzt. Beim Platzieren zeigt sie die unverformte Fläche für genaue Koordinaten. **Bewegung reduzieren** zeigt statische Falten. Unsichtbare/offscreen Szenen und Kutten mit mehr als 48 Objekten erhalten keine laufenden Simulationsimpulse. Das Demand-Rendering bleibt erhalten und wird nur bei Änderungen angestoßen. Die Bewegung ist kein gespeicherter Profilzustand.

## Lokal starten

Voraussetzungen: Node.js ab 22 und npm.

```powershell
npm install
npm run dev
```

- Werkstatt: http://localhost:3000/editor
- Nur die Kutte: http://localhost:3000/#b1ac6d00d
- Quellen und Hinweise: http://localhost:3000/credits

Der Produktionsstart ist `npm run build`, anschließend `npm start`. Ein Deployment ist nicht Bestandteil dieses MVP.

## Gestalten und teilen

Die Oberfläche zeigt nur die Kutte und ihre Werkzeuge. **＋ Patch** öffnet die eigenen Kuttenmotive, die Katalogsuche und eigenen Text; **＋ Deko** öffnet die Dekorationsauswahl. Schriftzüge bleiben reine Textformen und zeigen keine eigenen Patch-Bilder. Nach dem Hinzufügen schließt sich das Popup. Bearbeitungsregler erscheinen erst für ein ausgewähltes Objekt. Tooltips erklären die Aktionen bei Mauszeiger oder Tastaturfokus. **?** öffnet Bedienung, Tasten, Grenzen, Quellen und **Neue Kutte**. Die Seite lädt das Zählskript von [NeatStats](https://neatstats.net); Details stehen in der Credits-Ansicht.

Ohne URL-Fragment startet eine neue Kutte immer leer in Jeans, auch auf der Betrachtungsseite. Beim Öffnen erscheint sofort ihr vollständiger versionierter Hex-Datensatz hinter `#`. **Neue Kutte → Leer starten** öffnet ebenfalls einen leeren Entwurf mit neuem Zufalls-Seed. Das ist ein echter Seitenwechsel: Zurück im Browser holt den bisherigen Entwurf wieder. Bestehende einfache Seed-Links behalten ihre bisherigen Motive und werden beim Öffnen in das vollständige Datenformat überführt; gespeicherte Gestaltungslinks behalten ihre Gestaltung.

Bestehende Patches direkt anklicken: Die Auswahl wird am Rand markiert und die Bearbeitung erscheint sofort, auf Smartphones als Dialog. Ziehen im Drehmodus wählt keinen Patch aus; verdeckte Rückenobjekte lassen sich nicht durch den Stoff hindurch auswählen. **Motiv** ändert die Beschriftung direkt, außer ein eigenes Patch-Bild ist sichtbar: Dann bleibt das Bild die sichtbare Fläche, und das Textfeld erscheint wieder, wenn die Datei fehlt. **Motiv ändern** ersetzt den Patch durch eigenen Text, ein Katalogmotiv oder ein eigenes Patch-Bild. Ersetzen erhält ID, Drehung und Hauptpatch-Status und funktioniert auch bei 32 vorhandenen Patches. Passt das neue Motiv an der alten Stelle nicht, wird es verkleinert oder leicht verschoben, wie bei Schriftzügen. Der Größenregler endet an der größten Größe, die an der aktuellen Position noch auf den Stoff passt. Eine vorübergehend leere Beschriftung lässt sich neu eintippen; Teilen verlangt wieder einen gültigen Text.

Im Editor Material wählen und Vorder- oder Rückseite öffnen. Zum Bewegen **Verschieben** anklicken, ein Objekt auswählen und auf den Stoff tippen oder ziehen. Die Regler passen Position, Größe und Drehung an. Die Auswahl funktioniert auch über die Objektliste. Der Button zeigt die nächste Aktion: **Drehen** schaltet zurück zur Rotation der Kutte mit Maus/Touch um volle 360 Grad; eine fokussierte 3D-Ansicht reagiert auch auf die Pfeiltasten.

**Teilen ↗** erzeugt einen unveränderlichen Link und versucht, ihn in die Zwischenablage zu kopieren. Im Teilen-Popup bleibt er auch bei verweigertem Clipboard-Zugriff manuell kopierbar. Ein neuer Besucher sieht genau diese Gestaltung. Um eine Kopie zu bearbeiten, `/editor` an den Pfad vor dem `#` anhängen und das Fragment unverändert lassen: aus `/#…` wird `/editor#…`, aus `/kutte/#…` wird `/kutte/editor/#…`.

Popups halten den Tastaturfokus im Dialog. **Escape**, **×** oder ein Klick außerhalb schließen sie und geben den Fokus an den Auslöser zurück. Auf dem Smartphone bleiben Kopfzeile und 3D-Ansicht beim Scrollen sichtbar, die Werkzeuge liegen darunter, und die Bearbeitung öffnet sich als Blatt über der Kutte. Hilfe und Popups sind ohne Hover nutzbar. Schmale Hochformat-Ansichten rücken die Kamera zurück, damit die ganze Kutte im Bild bleibt. Fehler bleiben ausdrücklich sichtbar.

Jede gültige Änderung aktualisiert die aktuelle URL sofort, einschließlich Material, Motiven, Positionen und Dekorationen. Der vollständige Entwurf steckt im Hex-Code, nicht in einer Datenbank oder im Local Storage. Neuladen erhält ihn ohne vorheriges Teilen. `history.replaceState` aktualisiert dieselbe Adresse ohne Neuladen, Auswahlverlust oder einen Zurück-Eintrag pro Tastendruck. Echte Hash-Wechsel sowie Zurück/Vorwärts öffnen weiterhin die entsprechende Kutte.

Bereits kopierte Links bleiben unveränderliche Momentaufnahmen. Sichere die aktuelle Adresse, bevor du einen neuen Entwurf öffnest oder den Editor verlässt. Unvollständige Beschriftungen und Änderungen über dem URL-Limit werden nicht gespeichert: Die letzte gültige Gestaltung und ihre URL bleiben erhalten, ein Fehler wird angezeigt. Teilen eines noch nicht übernommenen Motivs ist gesperrt. Wer den Link besitzt, kann die Daten lesen und eigene Kopien erstellen; der Hex-Code ist kein Passwort.

### Hex-Format

- `/#<hex-seed>` erzeugt deterministisch eine Kutte aus einer lokalen Auswahl echter Namen und Titel; keine Kataloganfragen.
- Groß-/Kleinschreibung ist gleichwertig; führende Nullen unterscheiden Seeds. Seeds dürfen auch eine ungerade Anzahl von Hex-Zeichen haben.
- Der reservierte Präfix `4b55545445` (`KUTTE`) kennzeichnet bearbeitete Gestaltungen und ist nicht als einfacher Seed verfügbar.
- Diese Links enthalten einen Header mit Version, Byte-Länge und FNV-1a-Prüfsumme sowie DEFLATE-komprimiertes, schema-validiertes UTF-8-JSON. Der gesamte Datensatz wird in Hex geschrieben.
- Die Prüfsumme erkennt Beschädigungen, ist aber weder Signatur noch Verschlüsselung.
- Unbekannte Versionen oder beschädigte Daten werden ausdrücklich gemeldet, nicht als anderer Seed interpretiert.
- Eingaben sind auf 8.192 Hex-Zeichen begrenzt; JSON auf 65.536 Bytes. Dekompression verwendet einen festen, vorher begrenzten Ausgabepuffer.
- Version 2 ergänzt den Rücken-Hauptpatch und neue Deko-Typen. Einfache Hex-Seeds erzeugen jetzt das neue Rückenlayout. Bereits gespeicherte Version-1-Gestaltungslinks werden unverändert dekodiert; ihre Anordnung wird nicht automatisch umgebaut. Der ursprüngliche Generator bleibt intern als Version 1 verfügbar.
- Version 3 ergänzt die Spuren (`wear`, 0–3, Pflichtfeld) und die Schriftzug-Form von Patches (`shape`: `rocker-top` oder `rocker-bottom`). Ältere Versionen dürfen diese Felder nicht enthalten. Version-1/2-Links und einfache Seeds bleiben byte-genau erhalten, bis die erste Änderung sie im aktuellen Format mit der Stufe *Getragen* speichert; ihre Objekte bleiben dabei unverändert.
- Version 4 ergänzt eigene Patch-Bilder (`image.provider`: `local`). Version-3-Links bleiben lesbar und werden erst bei der nächsten Änderung als Version 4 gespeichert. Künftige Änderungen müssen weiterhin bewusst versioniert werden.

Das URL-Fragment hinter `#` wird vom Browser nicht als Teil der HTTP-Anfrage übertragen. Es ist dennoch öffentlich lesbar und kann beispielsweise über bewusstes Kopieren oder Screenshots geteilt werden.

## Statisch hosten

`npm run build:static` erzeugt den Ordner `out/` (reine HTML/JS/CSS-Dateien, wenige Megabyte inklusive der eigenen Patch-Motive). Er lässt sich auf jedem statischen Host ablegen (GitHub Pages, Netlify, Azure Static Web Apps, S3, nginx). Er muss unter dem Pfad `/kutte/` liegen (z. B. `https://doomsday.radio/kutte/`); einen anderen Unterpfad setzt `$env:KUTTE_BASE_PATH='/pfad'; npm run build:static`, die Domain-Wurzel `$env:KUTTE_BASE_PATH=''`. Die Hex-URL steckt im Fragment (`#…`), braucht also keine Serverregeln. Ohne Server entfällt die Katalogsuche (`/api/catalog`); eigene Patch-Motive, Text-Patches, Deko und alles Übrige funktionieren. Wer die Suche braucht, nutzt `npm run build` und `npm start` auf einem Node-Host.

## Kataloge konfigurieren

Die Vorlage [.env.example](.env.example) nach `.env.local` kopieren und den Dev-Server nach Änderungen neu starten.

| Variable | Zweck |
| --- | --- |
| `CATALOG_USER_AGENT` | Aussagekräftige App-Kennung mit echtem Kontakt/öffentlicher Projektadresse für MusicBrainz und Open Library, etwa `Kutte/0.1 (https://deine-projektadresse.example)`; Beispiel durch eigene Angaben ersetzen. |
| `TMDB_READ_TOKEN` | **API Read Access Token** von TMDB, kein Client-Token und nicht mit `NEXT_PUBLIC_` versehen. |

Band-Suche: MusicBrainz-Namen als eigene Text-Patches, keine Bandlogos. Film-Suche: TMDB-Titel und optionale Poster. Buch-Suche: Open Library-Titel und optionale Cover. Katalogzugriffe erfolgen über einen serverseitigen Endpunkt; Credentials bleiben dort.

Ohne Konfiguration zeigt die jeweilige Suche einen konkreten Konfigurationsfehler. Seed-Kutten, eigene Text-Patches und Dekorationen funktionieren weiterhin vollständig. Leere Ergebnisse, Zeitüberschreitungen und Anbieterfehler werden nicht durch erfundene Treffer ersetzt.

Suche: 2–80 Zeichen, 550 ms Verzögerung, höchstens 12 Ergebnisse; alte Anfragen werden abgebrochen/ignoriert. Anbieteranfragen: Timeout nach 7 Sekunden, maximal 1 MB Antwort, Cache für 5 Minuten mit maximal 100 Einträgen. MusicBrainz/Open Library: maximal eine Anfrage pro Sekunde und Kategorie; TMDB konservativ vier pro Sekunde. Zusätzlich nimmt `/api/catalog` höchstens 30 Anfragen pro Minute und Client-Adresse an. Die Begrenzung gilt gemeinsam innerhalb der lokalen Serverinstanz, nicht über mehrere verteilte Instanzen. Erfolgreiche Cache-Treffer benötigen keinen Anbieterzugriff.

Poster/Cover lädt der Browser direkt von festen Anbieterhosts. Anbieter erhalten dabei unter anderem die IP-Adresse. Bildbytes sind **nicht** im Link gespeichert. Bei CORS-/Bildfehlern bleibt ein beschrifteter Stoff-Patch; der Editor und die geteilte Ansicht melden das fehlende Bild.

## Bewusste Grenzen

- Höchstens 32 Patches, 64 Extras und 8.192 Hex-Zeichen. Das URL-Limit kann früher greifen als das Objektlimit; eine zu große Änderung wird mit sichtbarem Fehler abgewiesen, ohne die letzte gültige Gestaltung oder ihre URL zu verändern.
- Platzierung auf Vorder-/Rückseiten innerhalb sicherer Stoffflächen, nicht auf Armloch-Rändern, Kragen oder beliebigen anderen Oberflächen. Überlappung ist bewusst erlaubt.
- Eigene prozedurale Geometrie und vereinfachte Stoffsimulation, keine fotorealistische Modellvorlage. Formhaltende Kräfte ersetzen einen Körper im Inneren; Selbstkollision, Stoffrisse und physikalische Gewichte einzelner Aufnäher werden nicht simuliert.
- WebGL2/Hardwarebeschleunigung erforderlich. Eine fehlgeschlagene 3D-Initialisierung zeigt einen sichtbaren Fehler.
- Keine Uploads, Anmeldung, Profil-Datenbank, Local-Storage-Speicherung oder sozialen Funktionen. Gespeichert wird ausschließlich in der aktuellen URL. Der Rückgängig-Verlauf endet beim Neuladen oder Verlassen der Seite.
- Das gespeicherte PNG zeigt den aktuellen Blickwinkel der 3D-Ansicht in deren Auflösung, auf dunklem Grund und ohne den animierten Seitenhintergrund.
- Nicht-kommerzielles lokales MVP. Vor Veröffentlichung Anbieterbedingungen und Bildrechte prüfen.
- TMDB-Logo wurde unverändert von der [offiziellen Attribution-Seite](https://www.themoviedb.org/about/logos-attribution) bezogen. Anbieterhinweise, die eigenen Patch-Motive und der Hinweis auf NeatStats stehen in der Credits-Ansicht.

## Prüfen

```powershell
npm run typecheck
npm run lint
npm test
npx playwright install chromium
npm run test:e2e
npm run build
npm run build:static
node scripts/check-static.mjs
```

Die Browser-Tests verwenden Chromium mit Software-WebGL (SwiftShader), starten einen eigenen lokalen Testserver unter `127.0.0.1:3217` und prüfen Desktop, 390-Pixel-Ansicht sowie Touch-Emulation. Katalogantworten werden gezielt kontrolliert; echte API-Zugänge sind dafür nicht nötig.

Wenn bereits ein Dev-Server läuft, kann er für Tests wiederverwendet werden: `$env:KUTTE_TEST_URL='http://127.0.0.1:3000'; npm run test:e2e`. Software-WebGL braucht für die erste Initialisierung der detaillierten Materialien deutlich länger als Hardware-WebGL; die Browser-Prüfungen erlauben dafür bis zu 30 Sekunden.

Unit-Tests prüfen deterministische Seeds, leere neue Entwürfe, exakten Unicode-Roundtrip, beschädigte/überlange Links, begrenzte Dekompression, Platzierung und genaue Objektlimits sowie die drei Anbieteradapter, Caching, Rate Limits und Fehlerzustände. Dazu kommen byte-genaue Version-1/2-Links, die Version-3-Felder, eigene Patch-Bilder ab Version 4, das Nachziehen eines zu großen eigenen Motivs, die Ablehnung lokaler Bilder in Katalogantworten, stabile Stoffbindungen bei reinen Beschriftungsänderungen, der zentrierte Rückfalltext quadratischer Patches, eine gespeicherte Größe außerhalb des 0,01-Rasters, das Befördern und Zurückstufen eines quadratischen Hauptpatches, die Katalogbegrenzung pro Client-Adresse, Schriftzug-Formen, reproduzierbare Spuren und Fransen, die glatte V-Kante der Knopfleiste sowie gewürfelte Charaktere ohne doppelte Motive. Browser-Tests prüfen automatische Hex-URLs, fortlaufende Änderungen ohne Auswahl-/Fokusverlust oder zusätzliche History-Einträge, Neuladen ohne Teilen, unveränderliche kopierte Links und echtes Zurück/Vorwärts. Überlange Änderungen und verweigerte Browser-URL-Schreibzugriffe müssen die letzte gültige Gestaltung erhalten und sichtbar gemeldet werden; nicht gespeicherte Motive dürfen nicht versehentlich geteilt werden. Weitere Prüfungen decken direkte Patch-Auswahl gegenüber Drehgesten, verdeckte Objekte, Bearbeiten und Ersetzen bestehender Motive, eigene Patch-Motive samt Nachziehen eines oberen Seed-Patches, erneutes Öffnen eines geteilten lokalen Motivs, ein fehlendes lokales WebP im Editor und in der geteilten Ansicht, den Größenregler nach dem Verschieben eines lokalen Patches, ruhige Pfeiltasten im Verschiebemodus, Tastenkürzel auf Reglern, leere Neuanlage nach Reset/Neuladen, Maus/Touch, Hash-Wechsel, Suchantwort-Rennen, Bildfehler samt Verschwinden nach Motivwechsel, Bild-Wiederverwendung beim Verschieben, fehlendes WebGL und den Maximalumfang mit 96 Objekten ab. Die minimalistische Oberfläche wird außerdem auf versteckte Hilfen, Dialog-Fokus, Escape, Hinzufügen, Teilen, 44-Pixel-Kopfzeilen-Icons bei 390 Pixeln und mobile Überläufe geprüft. Die Charakter-Tests decken Spuren und Schriftzüge im Live-Hex ab, ebenso ältere Links, die bis zur ersten Änderung unverändert bleiben, Rückgängig/Wiederholen ohne zusätzliche Browser-History, Würfeln mit einem einzigen Rückgängig-Schritt und den PNG-Export.

Live-Katalogzugriffe sind nur mit gültiger lokaler Anbieter-Konfiguration verifizierbar. Touch-Emulation ist kein Test auf echten Smartphones; die gemessene Animations-Framerate ist keine Garantie für andere Hardware.

### Verifikation dieses MVP

Typecheck, Lint, 41 Unit-/Integrationstests, 29 Chromium-Browser-Tests, Produktionsbuild, statischer Export und die Auslieferung von `out/` unter `/kutte/` erfolgreich. Sichtgeprüft wurden außerdem Neu- und Ödland-Spuren, die Rückenschriftzüge um den Hauptpatch, die Kopfzeile bei 320 und 390 Pixeln, die geteilte Kutte im Hochformat, das Bearbeitungsblatt und ein exportiertes PNG ohne Auswahlrahmen. Die Textiltests prüfen reproduzierbare Oberflächen, unterschiedliche Farb-/Höhen-/Rauheitswerte und unregelmäßige Stiche innerhalb der Patch-Grenzen. Stofftests messen feste Schulterpunkte, beweglichen Saum, höchstens 20 Prozent Dehnung an geprüften Längsverbindungen und gemeinsame Oberflächenverschiebung. Die Browser-Prüfung zeigt Stoffbewegung ohne Kameradrehung auf Desktop und Mobil sowie Stillstand beim Platzieren und bei reduzierter Bewegung. Der Popup-Test prüft Fokus-Rückgabe nach Escape und Schließen sowie die mobile Breite. Der ursprüngliche Produktionsserver wurde zusätzlich geöffnet: Die Betrachtungsseite hatte keine sichtbaren Buttons und keine Darstellungsfehler; die Navigationsanfrage enthielt kein URL-Fragment.

Der Belastungstest mit 32 Patches und 64 Extras erreichte mit den detaillierten Textilien und plastischen Stichen in dieser Windows-/Chromium-/SwiftShader-Umgebung rund 10 Animationsframes pro Sekunde. Bei mehr als 48 Objekten werden laufende Stoffsimulation und Schatten abgeschaltet und die Pixelratio auf 1 begrenzt. Software-Rendering bleibt bei maximaler Belegung langsam; flüssige Darstellung auf echter Smartphone-Hardware ist nicht nachgewiesen.

Bei der ursprünglichen Produktionsprüfung waren keine Anbieter-Zugänge/Identifikationsdaten konfiguriert. Echte Suchergebnisse wurden nicht live verifiziert. Der Produktionsserver meldete fehlende TMDB-/Katalog-Konfiguration ausdrücklich mit HTTP 503 und ungültige Suchparameter mit HTTP 400; Anbieterantworten und Fehlerpfade sind kontrolliert getestet.
