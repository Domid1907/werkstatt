# Lifestyle

Domis persönliche Sammel-App. Installierbare Web-App (PWA): läuft offline, speichert alles auf dem Gerät
und gleicht sich über Supabase zwischen Handy und PC ab. Ein Startscreen führt in die einzelnen Bereiche.

## Bereiche
| Bereich | Ordner | Inhalt |
|---|---|---|
| Werkstatt | `werkstatt/` | Ideenboard für Handwerks- und Kunstprojekte: Foto, Kategorien, Werkzeuge, Materialien, Vorgehensweise, Quelle |
| Rezepte („Domis Küche“) | `rezepte/` | Kochbuch: Foto, Zutaten, Zubereitung, Quelle. Suche findet Gerichte auch über ihre Zutaten |

Jeder Bereich hat seinen eigenen Look, Login und Sync sind gemeinsam (Startscreen > Konto & Sync).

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
