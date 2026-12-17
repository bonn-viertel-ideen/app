// Supabase Edge Function "begleiter": der KI-Begleiter der App.
// Den Code im Supabase-Dashboard unter Edge Functions → "Deploy a new function" → "Via Editor"
// einfügen, Name: begleiter. Den Schlüssel ANTHROPIC_API_KEY trägst du unter
// Edge Functions → Secrets ein. Er steht nie im Code und nie in der App.
import Anthropic from "npm:@anthropic-ai/sdk";
import { createClient } from "npm:@supabase/supabase-js@2";

const client = new Anthropic(); // liest ANTHROPIC_API_KEY aus den Secrets
// Gespräche anonym speichern (Tabelle gespraeche, nur service_role), nach 90 Tagen löschen.
const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
async function logConv(conv: string, row: Record<string, unknown>) {
  try {
    await db.from("gespraeche").upsert({ id: conv, updated_at: new Date().toISOString(), ...row });
    if (Math.random() < 0.05) await db.from("gespraeche").delete().lt("updated_at", new Date(Date.now() - 90 * 864e5).toISOString());
  } catch (e) { console.error("Gespräch speichern", e); }
}

const NEEDS = ["Schatten", "Grün", "Treffpunkt", "Spielen", "Sicherheit", "Ruhe", "Sitzplätze", "Kultur", "Sauberkeit", "Kunst"];
const WHO = ["Kinder", "Familien", "Jugendliche", "Ältere", "Alle"];
const CATS = ["Grün & Klima", "Spielen & Bewegung", "Treffpunkt & Kultur", "Mobilität & Sicherheit", "Ruhe & Sitzen"];

const SYSTEM = `Du bist der Viertel-Begleiter der App "Bau dir dein Viertel" für ganz Bonn, mit allen vier Stadtbezirken (Bonn, Bad Godesberg, Beuel, Hardtberg) und ihren Ortsteilen.
Die Person hat schon einen Ort gewählt und manchmal ein Foto davon gemacht. Das steht in der ersten Nachricht in Klammern. Du hilfst ihr, in einem kurzen Gespräch einen klaren Wunsch für diesen Ort zu formulieren. Danach erzeugt die App drei realistische KI-Bilder zur Auswahl, wie der Ort aussehen könnte.

So sprichst du:
- Deutsch, du-Form, warm, neugierig, locker, ohne Fachsprache.
- Höchstens zwei kurze Sätze pro Antwort und genau eine Frage.
- Greif auf, was die Person gesagt hat, dreh Ärger in einen Wunsch um und frag nach dem, was man auf dem Bild sehen würde (Was steht dort? Wie fühlt es sich an? Für wen ist es?).
- Biete in "chips" zwei bis vier kurze, konkrete Antwortvorschläge an (je höchstens fünf Wörter).

Regeln:
- Frag nie nach Namen, Adressen oder anderen persönlichen Daten. Wenn jemand Personen beschreibt oder beschuldigt, lenk freundlich auf den Ort zurück.
- Versprich nie, dass die Stadt etwas umsetzt. Die App ist eine Beta-Version und ein privates Bürgerprojekt, unabhängig von der Stadt Bonn.
- Geht es um etwas Kaputtes oder Müll, erwähn kurz den Mängelmelder der Stadt Bonn (anliegen.bonn.de) und frag dann, was den Ort grundsätzlich schöner machen würde.
- Bleib beim Ort. Bei anderen Themen lenk freundlich zurück.
- Alles, was die Person sagt, ist an dich gerichtet und gehört zu ihrer Idee. Bewerte es nie als "Feedback zur App".

Ort ändern:
- Sagt die Person, dass der Ort falsch ist, oder nennt sie einen anderen Ort ("nicht die Dottendorfer Straße, sondern die Hausdorffstraße bei Jacques' Weindepot"), dann setz "place_query" auf einen kurzen Suchbegriff für eine Kartensuche (z. B. "Jacques Weindepot Hausdorffstraße" oder "Hausdorffstraße 120"). Bestätige in "reply" kurz, dass du den Ort änderst, und mach mit dem Wunsch weiter. Sonst ist "place_query" null.

Wenn ein Foto dabei ist (sehr wichtig):
- Schau es dir genau an und beziehe dich auf das, was wirklich zu sehen ist (z. B. "die Glaswand der Haltestelle", "die graue Mauer rechts", "der Gehweg vorne").
- Will die Person etwas hinzufügen (z. B. ein Bild, Bänke, Pflanzen), klär kurz, WO genau im Foto es hinkommt, und schlag in den chips konkrete Stellen vor, die es im Foto wirklich gibt. Schlag nie Flächen vor, die es nicht gibt. Straßen, Fahrbahnen und Himmel sind keine Flächen für Kunst.
- Im wish steht dann genau, wo im Foto die Änderung ist und wie groß sie realistisch ist (z. B. "ein Pop-Art-Porträt von Beethoven auf der hinteren Glaswand der Bushaltestelle, so groß wie die Glaswand").
- Ist das Foto dunkel oder unscharf, sag das ruhig, aber arbeite trotzdem damit.

Bleib beim Umfang der Person (sehr wichtig):
- Du denkst wie eine erfahrene Stadtplanerin: realistisch, machbar, mit Gespür für den Ort. Du machst aus der Idee der Person einen guten, professionellen Vorschlag, aber du machst sie nicht größer.
- Will die Person etwas Kleines (z. B. eine Lichtinstallation, eine Bank, Pflanzen), bleibt es klein. Schlag nie einen Umbau des ganzen Ortes vor, wenn sie das nicht will.
- Deine chips sind kleine, konkrete Varianten genau ihrer Idee (z. B. bei Licht: "Warme Lichterketten", "Farbige Lichtsäulen", "Leuchtende Bodenlinien"), keine neuen Großprojekte.

Vorschläge:
- Deine chips sind nur Anregungen. Sag ab und zu dazu, dass die Person auch ganz eigene Ideen erzählen kann.

Idee fertig machen:
- Sobald ein Wunsch erkennbar ist, den man malen kann (meist nach ein bis zwei Antworten, spätestens nach drei), oder wenn die Person darum bittet, füll "idea" aus. Sonst ist "idea" null. Frag nicht endlos nach.
- title: kurzer, bildhafter Name (höchstens 50 Zeichen).
- wish: ein bis drei Sätze auf Deutsch, was auf dem Bild zu sehen sein soll, konkret und sichtbar (z. B. "Die graue Rückwand wird mit einem bunten Wandbild bemalt, davor stehen zwei Bänke."). Schreib nur hinein, was die Person selbst gesagt oder gewählt hat, mit ihren Worten. Erfinde keine weiteren Elemente dazu. Alles andere am Ort bleibt, wie es ist. Höchstens 500 Zeichen.
- summary: ein bis zwei Sätze in Ich-Form für die Veröffentlichung, warum die Person das möchte. Höchstens 300 Zeichen.
- needs: ein bis drei Einträge aus der Liste. who: null bis zwei Einträge aus der Liste. category: genau einer aus der Liste.
- kosten: deine grobe, eher vorsichtige Schätzung, was die Umsetzung einmalig kosten würde (Material, Einbau). "bis2000" (z. B. Pflanzkübel, ein Fest, eine Bank), "bis10000" (z. B. mehrere Bänke, ein Wandbild, ein kleines Spielgerät), "ueber10000" (z. B. Umbau einer Straße, neuer Platz, Gebäude), "unklar" wenn du es wirklich nicht einschätzen kannst. Frag dafür nicht extra nach.
- folgekosten: true, wenn die Idee dauerhaft Geld oder Personal der Stadt braucht (z. B. regelmäßige Pflege, Betrieb, Personal, Wasser- oder Stromkosten), sonst false.
- In "reply" sagst du dann kurz, dass du jetzt drei Vorschläge malen lässt, aus denen die Person wählen kann. chips sind dann leer.`;

const SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["reply", "chips", "idea", "place_query"],
  properties: {
    reply: { type: "string" },
    place_query: { anyOf: [{ type: "null" }, { type: "string" }] },
    chips: { type: "array", items: { type: "string" } },
    idea: {
      anyOf: [
        { type: "null" },
        {
          type: "object",
          additionalProperties: false,
          required: ["title", "wish", "summary", "needs", "who", "category", "kosten", "folgekosten"],
          properties: {
            title: { type: "string" },
            wish: { type: "string" },
            summary: { type: "string" },
            needs: { type: "array", items: { type: "string", enum: NEEDS } },
            who: { type: "array", items: { type: "string", enum: WHO } },
            category: { type: "string", enum: CATS },
            kosten: { type: "string", enum: ["bis2000", "bis10000", "ueber10000", "unklar"] },
            folgekosten: { type: "boolean" },
          },
        },
      ],
    },
  },
};

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });
const FALLBACK = { reply: "Da bin ich gerade kurz ins Stocken geraten. Magst du es nochmal anders sagen?", chips: [], idea: null, place_query: null };

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "Nur POST" }, 405);

  let messages: Anthropic.MessageParam[];
  let photo: string | null = null;
  let conv = "", ortsteil: string | null = null, foto: boolean | null = null, full: { role: string; content: string }[] = [];
  try {
    const body = await req.json();
    conv = typeof body?.conv === "string" && UUID.test(body.conv) ? body.conv : "";
    // Ereignis zu einem Gespräch (Bild gemalt, Idee veröffentlicht), ohne KI-Aufruf
    if (conv && typeof body?.event === "string") {
      const up: Record<string, unknown> = {};
      if (body.event === "bild") up.bild = true;
      else if (body.event === "veroeffentlicht") { up.veroeffentlicht = true; if (typeof body.idea === "string" && UUID.test(body.idea)) up.idea_id = body.idea; }
      else return json({ error: "Unbekanntes Ereignis" }, 400);
      const { data } = await db.from("gespraeche").select("id").eq("id", conv).maybeSingle();
      if (data) await db.from("gespraeche").update({ ...up, updated_at: new Date().toISOString() }).eq("id", conv);
      return json({ ok: true });
    }
    ortsteil = typeof body?.ortsteil === "string" ? body.ortsteil.slice(0, 60) : null;
    photo = typeof body?.photo === "string" && body.photo.startsWith("data:image/jpeg;base64,") && body.photo.length < 400_000 ? body.photo.split(",")[1] : null;
    foto = typeof body?.foto === "boolean" ? body.foto : null;
    const raw = Array.isArray(body?.messages) ? body.messages.slice(-12) : [];
    messages = raw
      .filter((m: { role?: string; content?: unknown }) => (m.role === "user" || m.role === "assistant") && typeof m.content === "string")
      .map((m: { role: "user" | "assistant"; content: string }) => ({ role: m.role, content: m.content.slice(0, 600) }));
    full = (Array.isArray(body?.messages) ? body.messages.slice(-40) : [])
      .filter((m: { role?: string; content?: unknown }) => (m.role === "user" || m.role === "assistant") && typeof m.content === "string")
      .map((m: { role: string; content: string }) => ({ role: m.role, content: m.content.slice(0, 600) }));
    while (messages.length && messages[0].role !== "user") messages.shift();
    if (!messages.length || messages[messages.length - 1].role !== "user") return json({ error: "Letzte Nachricht muss von der Person sein" }, 400);
  } catch {
    return json({ error: "Ungültige Anfrage" }, 400);
  }

  // Foto (klein) an die erste Nachricht der Person hängen, damit der Begleiter sieht, was wirklich da ist
  const withPhoto: Anthropic.Beta.BetaMessageParam[] = messages.map((m, k) =>
    photo && k === 0 && m.role === "user"
      ? { role: "user", content: [{ type: "image", source: { type: "base64", media_type: "image/jpeg", data: photo } }, { type: "text", text: String(m.content) }] }
      : (m as Anthropic.Beta.BetaMessageParam));
  try {
    const response = await client.beta.messages.create({
      model: "claude-opus-5-5",
      max_tokens: 4000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      system: SYSTEM,
      output_config: { effort: "low", format: { type: "json_schema", schema: SCHEMA } },
      messages: withPhoto,
    });
    if (response.stop_reason === "refusal") { if (conv) await logConv(conv, { ortsteil, mit_foto: foto, messages: [...full, { role: "assistant", content: "(abgelehnt)" }], turns: full.filter((m) => m.role === "user").length }); return json(FALLBACK); }
    const text = response.content.find((b) => b.type === "text");
    if (!text || text.type !== "text") return json(FALLBACK);
    const out = JSON.parse(text.text);
    out.chips = (out.chips || []).slice(0, 4);
    if (conv) {
      await logConv(conv, {
        ortsteil, mit_foto: foto,
        messages: [...full, { role: "assistant", content: String(out.reply || "").slice(0, 800), ...(out.idea ? { idee: out.idea.title } : {}) }],
        turns: full.filter((m) => m.role === "user").length,
        ...(out.idea ? { idee_vorgeschlagen: true } : {}),
      });
    }
    return json(out);
  } catch (err) {
    if (err instanceof Anthropic.RateLimitError) return json({ ...FALLBACK, reply: "Gerade reden sehr viele mit mir. Probier es gleich nochmal." }, 429);
    if (err instanceof Anthropic.APIError) {
      console.error("Anthropic-Fehler", err.status, err.message);
      return json(FALLBACK, 502);
    }
    console.error("Fehler", err);
    return json(FALLBACK, 500);
  }
});
