# Bau dir dein Viertel (App)

Einfache Web-App ohne Build-Werkzeuge: Netlify liefert die Dateien so aus, wie sie hier liegen.
Ohne Supabase-Daten in `config.js` läuft sie im Demo-Modus (Beispieldaten, Begleiter ohne KI).

## Einrichtung (einmalig)

1. **Supabase-Projekt** (Region Frankfurt) anlegen.
2. **Datenbank:** Inhalt von `supabase/schema.sql` im Dashboard unter *SQL Editor* einfügen → *Run*.
3. **Schlüssel für die App:** *Project Settings → API Keys* → den **Publishable key** (`sb_publishable_…`)
   und die **Project URL** (`https://<id>.supabase.co`, steht unter *Project Settings → Data API* oder hinter dem Knopf *Connect*)
   in `config.js` eintragen. Der **Secret key** kommt nirgendwo hin.
4. **KI-Begleiter:**
   - Anthropic-Konto auf platform.claude.com (privat), Guthaben aufladen, Ausgabelimit setzen, API-Key erzeugen.
   - Supabase: *Edge Functions → Secrets* → `ANTHROPIC_API_KEY` = der Schlüssel.
   - *Edge Functions → Deploy a new function → Via Editor*, Name `begleiter`, Inhalt von `supabase/functions/begleiter/index.ts`.
   - In den Einstellungen der Funktion **„Verify JWT“ ausschalten** (die App schickt den Publishable key, kein Login-Token).
5. **Netlify:** Repo verbinden, Build command leer lassen, Publish directory leer lassen (bzw. `.`).

## Moderation
- Ab 3 Meldungen wird ein Beitrag automatisch ausgeblendet.
- Von Hand: *Table Editor* → `ideas` oder `comments` → Spalte `hidden` auf `true`/`false`.
- Status einer Idee: `ideas.status` 0 = veröffentlicht, 1 = sammelt Bewertungen, 2 = im Ideenheft, 3 = Antwort da; Text in `ideas.answer`.
- Gemeldetes sehen: Tabelle `reports`.

## Grenzen des Prototyps
- Kein Login: Sterne und Meldungen hängen an einer zufälligen Gerätekennung und lassen sich mit Aufwand mehrfach abgeben.
- Eigene Fotos bleiben auf dem Gerät; veröffentlicht wird die gezeichnete Szene.
- Die Orte in `app.js` (PLACES) sind Beispiele und werden durch echte Möglichkeitsorte ersetzt.
