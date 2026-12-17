# Legt in PostHog das Dashboard "Bau dir dein Viertel" an (läuft in GitHub Actions).
# Braucht das GitHub-Secret POSTHOG_PERSONAL_KEY (Personal API key, Rechte:
# dashboard write, insight write). Gibt nur Namen aus, keine Daten.
import json, os, sys, urllib.request, urllib.error

KEY = os.environ.get("POSTHOG_PERSONAL_KEY", "").strip()
HOST = "https://eu.posthog.com"
NAME = "Bau dir dein Viertel"
if not KEY:
    print("::notice::POSTHOG_PERSONAL_KEY fehlt noch, nichts zu tun."); sys.exit(0)

def api(method, path, body=None):
    req = urllib.request.Request(HOST + path, method=method, data=json.dumps(body).encode() if body is not None else None,
                                 headers={"Authorization": "Bearer " + KEY, "Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            return json.loads(r.read() or b"{}")
    except urllib.error.HTTPError as e:
        print(f"::error::PostHog {method} {path.split('?')[0]} -> {e.code}: {e.read()[:300].decode(errors='replace')}"); sys.exit(1)

P = "/api/projects/399033"  # Projekt-Nummer aus der PostHog-Adresszeile
ev = lambda e, **kw: {"kind": "EventsNode", "event": e, "name": e, **kw}
prop = lambda k, v: [{"key": k, "value": v, "operator": "exact", "type": "event"}]
last30 = {"date_from": "-30d"}
def trends(series, display="ActionsLineGraph", breakdown=None, interval="day"):
    src = {"kind": "TrendsQuery", "series": series, "interval": interval, "dateRange": last30, "trendsFilter": {"display": display}}
    if breakdown: src["breakdownFilter"] = {"breakdown": breakdown, "breakdown_type": "event", "breakdown_limit": 40}
    return {"kind": "InsightVizNode", "source": src}

INSIGHTS = [
  ("1 · Wo bricht der Ideen-Ablauf ab?", "Von 'Idee gestartet' bis 'veröffentlicht' innerhalb einer Stunde. Ohne Bild-Schritt, weil 'nur beschreiben' ihn überspringt (siehe 10 und 11).",
   {"kind": "InsightVizNode", "source": {"kind": "FunnelsQuery", "dateRange": last30,
     "series": [ev("idee_gestartet"), ev("ort_gewaehlt"), ev("schritt_erreicht", properties=prop("schritt", ["2"]), custom_name="Wunsch (Schritt 2)"),
                ev("schritt_erreicht", properties=prop("schritt", ["4"]), custom_name="Teilen (Schritt 4)"), ev("idee_veroeffentlicht")],
     "funnelsFilter": {"funnelWindowInterval": 1, "funnelWindowIntervalUnit": "hour", "funnelVizType": "steps"}}}),
  ("2 · Besuche pro Tag", "Wie oft die App geöffnet wurde.", trends([ev("app_geoeffnet", math="total")])),
  ("3 · Welche Bereiche angesehen werden", "Karte, Ideen, Feedback, Schritte der neuen Idee …",
   trends([ev("bereich_angesehen", math="total")], "ActionsBarValue", "bereich")),
  ("4 · Wie lange Leute in den Bereichen bleiben (Median, Sekunden)", "Typische Verweildauer je Bereich.",
   trends([ev("bereich_verlassen", math="median", math_property="sekunden")], "ActionsBarValue", "bereich")),
  ("5 · Was angeklickt wird", "Nur benannte Knöpfe, keine Texte.",
   trends([ev("klick", math="total")], "ActionsBarValue", "element")),
  ("6 · Wo abgebrochen wird", "Idee verworfen, nach Schritt.",
   trends([ev("idee_abgebrochen", math="total")], "ActionsBarValue", "schritt")),
  ("7 · Fehler", "Sollte nahe null bleiben.",
   trends([ev("bild_fehler", math="total"), ev("foto_fehler", math="total"), ev("sprache_genutzt", math="total", properties=prop("erfolg", ["false"]), custom_name="Sprache fehlgeschlagen")])),
  ("8 · Mitmachen", "Veröffentlicht, bewertet, kommentiert, geteilt, Feedback.",
   trends([ev(e, math="total") for e in ["idee_veroeffentlicht", "idee_bewertet", "kommentar_geschrieben", "idee_geteilt", "app_empfohlen", "feedback_gegeben"]], interval="week")),
  ("9 · Woher die Besuche kommen", "Einstieg: Start, geteilte Idee …",
   trends([ev("app_geoeffnet", math="total")], "ActionsPie", "einstieg")),
  ("10 · Mit Foto, Skizze oder nur Text?", "Veröffentlichte Ideen nach Art. Ziel: möglichst viele mit echtem Foto.",
   trends([ev("idee_veroeffentlicht", math="total")], "ActionsPie", "art")),
  ("11 · Wege ohne Foto", "Wie oft gefragt wird, was gewählt wird und wie oft ein Foto nachgereicht wird.",
   trends([ev("ohne_foto_gefragt", math="total", custom_name="Kein-Foto-Fenster gezeigt"),
           ev("ohne_foto_weiter", math="total", properties=prop("art", ["nur_text"]), custom_name="Nur beschreiben"),
           ev("ohne_foto_weiter", math="total", properties=prop("art", ["skizze"]), custom_name="KI-Skizze ohne Foto"),
           ev("foto_hinzugefuegt", math="total", custom_name="Foto hinzugefügt"),
           ev("foto_nachgereicht", math="total", custom_name="Foto nachgereicht")], "ActionsBarValue")),
  ("12 · Bilder: neu gemalt oder angepasst", "Erzeugte Bilder nach Modus (Foto, ohne Foto, Anpassung).",
   trends([ev("bild_erzeugt", math="total")], "ActionsBarValue", "modus")),
  ("13 · Bürgerantrag: wie weit kommen Leute?", "Kasten geöffnet, Text kopiert, Formular geöffnet, eingereicht.",
   {"kind": "InsightVizNode", "source": {"kind": "FunnelsQuery", "dateRange": last30,
     "series": [ev("antrag_geoeffnet"), ev("antrag_text_kopiert"), ev("antrag_formular_geoeffnet"), ev("antrag_eingereicht")],
     "funnelsFilter": {"funnelWindowInterval": 1, "funnelWindowIntervalUnit": "day", "funnelVizType": "steps"}}}),
  ("14 · Standort-Probleme nach Browser", "Wo die Standortfreigabe scheitert.",
   trends([ev("standort_fehler", math="total")], "ActionsBarValue", "browser")),
  ("15 · Ideen-Atlas und Mitmachbudget", "Atlas geöffnet, Ideen mit Mitmachbudget-Einordnung, Text kopiert.",
   trends([ev("ideen_ansicht", math="total", properties=prop("ansicht", ["atlas"]), custom_name="Atlas geöffnet"),
           ev("idee_veroeffentlicht", math="total", properties=prop("mitmachbudget", ["true"]), custom_name="Veröffentlicht, Mitmachbudget-tauglich"),
           ev("mitmachbudget_text_kopiert", math="total", custom_name="Mitmachbudget-Text kopiert")], "ActionsBarValue")),
  ("16 · Wo geteilt wird", "Geteilte Ideen und App-Empfehlungen nach Kanal (WhatsApp, Instagram, nebenan.de …).",
   trends([ev("idee_geteilt", math="total"), ev("app_empfohlen", math="total")], "ActionsBarValue", "kanal")),
  ("17 · Welcher Bildvorschlag gewählt wird", "Von drei Vorschlägen: Wie oft wird gewechselt, und zu welchem? Vorschlag 1 ist der wörtlichste.",
   trends([ev("variante_gewaehlt", math="total")], "ActionsBarValue", "nr")),
  ("18 · Von wo aus geteilt wird", "Erfolgsseite, Bild in der Ideenansicht, eigene Karte …",
   trends([ev("teilen_geoeffnet", math="total")], "ActionsBarValue", "quelle")),
]

existing = [d for d in api("GET", P + "/dashboards/?limit=200").get("results", []) if d.get("name") == NAME and not d.get("deleted")]
for d in existing:  # neu aufbauen, damit Änderungen hier immer gelten
    api("PATCH", f"{P}/dashboards/{d['id']}/", {"deleted": True})
dash = api("POST", P + "/dashboards/", {"name": NAME, "description": "Wie Leute durch die App kommen. Automatisch angelegt aus analytics/posthog_dashboard.py.", "pinned": True})
for name, desc, query in INSIGHTS:
    api("POST", P + "/insights/", {"name": name, "description": desc, "query": query, "dashboards": [dash["id"]], "saved": True})
    print("angelegt:", name)
print(f"Dashboard fertig: {HOST}/project/399033/dashboard/{dash['id']}")
