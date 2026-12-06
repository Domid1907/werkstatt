# Domis Werkstatt

Persönliches Ideenboard für Handwerks- und Kunstprojekte. Installierbare Web-App (PWA):
läuft offline, speichert alles auf dem Gerät und gleicht sich über Supabase zwischen Handy und PC ab.

## Funktionen
- Übersicht in 2 Spalten (Foto + Titel), Suche, Filter nach Kategorien
- Projektseite: Foto, Werkzeuge, Materialien, Vorgehensweise, Link zur Quelle
- Foto per Kamera oder aus der Galerie (wird auf max. 1600 px verkleinert)
- Komplett offline nutzbar (Service Worker + IndexedDB)
- Cloud-Sync mit Supabase (Login per E-Mail/Passwort, private Fotos, Row Level Security)
- Sicherung als JSON-Datei inkl. Fotos

## Einrichtung
1. **Supabase:** Projekt anlegen, im SQL Editor `supabase/setup.sql` ausführen.
2. Unter *Project Settings > API* die Project URL und den Publishable/anon Key in `config.js` eintragen
   (oder in der App unter *Sync & Konto > Supabase-Verbindung*).
3. Unter *Authentication > URL Configuration* die Site URL auf die GitHub-Pages-Adresse setzen.
4. **GitHub Pages:** *Settings > Pages > Deploy from a branch > main / (root)*.
5. App auf dem Handy öffnen und installieren:
   - iPhone (Safari): Teilen > Zum Home-Bildschirm
   - Android (Chrome): Menü > App installieren

## Updates
Bei jeder Änderung `VERSION` in `sw.js` und `APP_VERSION` in `js/app.js` erhöhen, damit installierte Apps die neue Version laden.

## Aufbau
| Datei | Zweck |
|---|---|
| `index.html`, `css/app.css` | Oberfläche |
| `js/store.js` | Lokaler Speicher (IndexedDB) |
| `js/sync.js` | Abgleich mit Supabase (zuletzt geänderte Version gewinnt) |
| `js/app.js` | App-Logik |
| `sw.js` | Offline-Cache |
| `vendor/supabase-2.119.0.js` | supabase-js, lokal eingebunden für Offline-Betrieb |
