# Lifestyle

Domis persönliche Sammel-App. Installierbare Web-App (PWA): läuft offline, speichert alles auf dem Gerät
und gleicht sich über Supabase zwischen Handy und PC ab. Ein Startscreen führt in die einzelnen Bereiche.

## Bereiche
| Bereich | Ordner | Inhalt |
|---|---|---|
| Werkstatt | `werkstatt/` | Ideenboard für Handwerks- und Kunstprojekte: Foto, Kategorien, Werkzeuge, Materialien, Vorgehensweise, Quelle |
| Rezepte („Domis Küche“) | `rezepte/` | Kochbuch: Foto, Zutaten, Zubereitung, Quelle. Suche findet Gerichte auch über ihre Zutaten |
| Sport | `sport/` | Wochenplan zum Abhaken, Trainingspläne, Intervall-Timer mit Tönen, Ernährung |
| Reisen („Domis Atlas“) | `reisen/` | Weltkarte mit Spots (Ort aus echter Karte gewählt, Fotos, Beschreibung, beste Reisezeit, Dauer, Tipps, Quellen), bereiste Länder grün, Export als Text für die Routenplanung mit Claude |

Jeder Bereich hat seinen eigenen Look, Login und Sync sind gemeinsam (Startscreen > Konto & Sync).

**Reisen:** Die Karte kommt von [OpenFreeMap](https://openfreemap.org) (OpenStreetMap-Daten), die Ortssuche von
[Photon](https://photon.komoot.io). Beides ist kostenlos und braucht keinen API-Key, aber Internet. Spots und Länder
sind auch offline in der Liste lesbar. Ländergrenzen: Natural Earth (gemeinfrei), Kartenbibliothek: MapLibre GL JS
(`vendor/`, BSD-Lizenz).

## Einrichtung
1. **Supabase:** im SQL Editor `supabase/setup.sql` ausführen (mehrfaches Ausführen schadet nicht).
2. Unter *Project Settings > API* die Project URL und den Publishable/anon Key in `config.js` eintragen
   (oder in der App unter *Konto & Sync > Supabase-Verbindung*).
3. Unter *Authentication > URL Configuration* die Site URL auf die GitHub-Pages-Adresse setzen.
4. **GitHub Pages:** *Settings > Pages > Deploy from a branch > main / (root)*.
5. App auf dem Handy öffnen und installieren:
   - iPhone (Safari): Teilen > Zum Home-Bildschirm
   - Android (Chrome): Menü > App installieren

## Neuen Bereich ergänzen
1. Tabelle in `supabase/setup.sql` anlegen (Vorlage: `recipes`) und ausführen.
2. Bereich in `js/areas.js` eintragen (Store + Sync mit Feldzuordnung).
3. Ordner mit `index.html`, `app.css`, `app.js` anlegen (Vorlage: `rezepte/`).
4. Kachel in `index.html` und Dateien in `sw.js` ergänzen.

## Updates
Bei jeder Änderung `VERSION` in `sw.js` und `APP_VERSION` in `js/hub.js` und `werkstatt/app.js` erhöhen,
damit installierte Apps die neue Version laden.

## Aufbau
| Datei | Zweck |
|---|---|
| `index.html`, `css/hub.css`, `js/hub.js` | Startscreen, Konto & Sync |
| `js/store.js` | Lokaler Speicher (IndexedDB), eine Datenbank pro Bereich |
| `js/sync.js` | Gemeinsamer Login (`Cloud`) und Abgleich pro Bereich (`makeSync`, zuletzt geänderte Version gewinnt) |
| `js/areas.js` | Liste der Bereiche mit ihren Tabellen |
| `sw.js` | Offline-Cache für alle Bereiche |
| `vendor/supabase-2.119.0.js` | supabase-js, lokal eingebunden für Offline-Betrieb |

## Sport und Claude
Pläne, Zirkel, Ernährung und die Häkchen jeder Woche liegen als JSON in der Tabelle `sport` (Spalten `kind` und `data`).
Das Format steht oben in `sport/defaults.js`. Claude kann diese Einträge über Supabase direkt ändern, z. B.:
- `kind = 'week'`: `data.days` ersetzt den Plan nur für diese Woche (Ausfall, Wanderung), `data.note` erscheint als Coach-Hinweis.
- `kind = 'plan'` oder `'circuit'`: Plan bzw. Zirkel dauerhaft ändern.
- `kind = 'nutrition'`: Ernährungsseite.
Wichtig bei Änderungen per SQL: `updated_at` auf die aktuelle Zeit in Millisekunden setzen (größer als der alte Wert), sonst behält ein Gerät seine lokale Fassung.
Die Startinhalte aus `sport/defaults.js` legt die App beim ersten Öffnen selbst an und lädt sie hoch.

Timer: Bildschirm bleibt während des Timers an (Wake Lock). Töne sind kurze WAV-Klänge, damit Spotify unter Android nur kurz leiser wird.
