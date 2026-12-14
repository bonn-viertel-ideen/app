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
  ("1 · Wo bricht der Ideen-Ablauf ab?", "Von 'Idee gestartet' bis 'veröffentlicht' innerhalb einer Stunde.",
   {"kind": "InsightVizNode", "source": {"kind": "FunnelsQuery", "dateRange": last30,
     "series": [ev("idee_gestartet"), ev("ort_gewaehlt"), ev("schritt_erreicht", properties=prop("schritt", ["2"]), custom_name="Wunsch (Schritt 2)"),
                ev("bild_erzeugt"), ev("schritt_erreicht", properties=prop("schritt", ["4"]), custom_name="Teilen (Schritt 4)"), ev("idee_veroeffentlicht")],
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
]

existing = [d for d in api("GET", P + "/dashboards/?limit=200").get("results", []) if d.get("name") == NAME and not d.get("deleted")]
for d in existing:  # neu aufbauen, damit Änderungen hier immer gelten
    api("PATCH", f"{P}/dashboards/{d['id']}/", {"deleted": True})
dash = api("POST", P + "/dashboards/", {"name": NAME, "description": "Wie Leute durch die App kommen. Automatisch angelegt aus analytics/posthog_dashboard.py.", "pinned": True})
for name, desc, query in INSIGHTS:
    api("POST", P + "/insights/", {"name": name, "description": desc, "query": query, "dashboards": [dash["id"]], "saved": True})
    print("angelegt:", name)
print(f"Dashboard fertig: {HOST}/project/399033/dashboard/{dash['id']}")
