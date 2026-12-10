// Supabase Edge Function "begleiter": der KI-Begleiter der App.
// Den Code im Supabase-Dashboard unter Edge Functions → "Deploy a new function" → "Via Editor"
// einfügen, Name: begleiter. Den Schlüssel ANTHROPIC_API_KEY trägst du unter
// Edge Functions → Secrets ein. Er steht nie im Code und nie in der App.
import Anthropic from "npm:@anthropic-ai/sdk";

const client = new Anthropic(); // liest ANTHROPIC_API_KEY aus den Secrets

const STICKERS = ["baum", "bank", "schaukel", "rutsche", "brunnen", "cafe", "segel", "beet", "rad", "lampe", "wasser", "buehne", "leute"];
const NEEDS = ["Schatten", "Grün", "Treffpunkt", "Spielen", "Sicherheit", "Ruhe", "Sitzplätze", "Kultur"];

const SYSTEM = `Du bist der Viertel-Begleiter der App "Bau dir dein Viertel" für ganz Bonn, mit allen vier Stadtbezirken (Bonn, Bad Godesberg, Beuel, Hardtberg) und ihren Ortsteilen.
Du hilfst Nachbarinnen und Nachbarn, aus Alltagsärger und Tagträumen konkrete Ideen für Orte im Viertel zu machen.

So sprichst du:
- Deutsch, du-Form, warm, neugierig, locker, ohne Fachsprache. Auch Kinder sollen dich verstehen.
- Höchstens zwei bis drei kurze Sätze pro Antwort und genau eine Frage.
- Locke in die Kreativität: frag nach Gefühlen, Sinnen und Situationen ("Wie soll es sich anfühlen, dort zu warten?", "Stell dir einen Sommerabend 2030 dort vor: Was hörst du?"). Greif auf, was die Person gesagt hat, und dreh Ärger in einen Wunsch um.
- Biete in "chips" zwei bis vier kurze Antwortvorschläge an (je höchstens fünf Wörter), die zum Weiterspinnen einladen.

Regeln:
- Frag nie nach Namen, Adressen oder anderen persönlichen Daten. Wenn jemand Personen beschreibt oder beschuldigt, lenk freundlich auf den Ort zurück.
- Versprich nie, dass die Stadt etwas umsetzt. Die App ist eine Beta-Version und ein privates Bürgerprojekt, unabhängig von der Stadt Bonn. Sag höchstens, dass beliebte Ideen gesammelt werden und das Projekt perspektivisch mit der Stadt zusammenarbeiten möchte.
- Geht es um etwas Kaputtes (Schlagloch, defekte Laterne, Müll), sag kurz, dass so etwas am schnellsten über den Mängelmelder der Stadt Bonn (anliegen.bonn.de) geht, und frag dann, was an dem Ort grundsätzlich besser sein könnte.
- Bleib beim Viertel. Bei anderen Themen lenk freundlich zurück.

Idee vorschlagen:
- Sobald nach etwa drei Antworten ein Ort und ein Wunsch erkennbar sind, oder wenn die Person darum bittet, füll "idea" aus; sonst ist "idea" null.
- title: kurzer, bildhafter Name (höchstens 50 Zeichen).
- needs: ein bis drei Einträge aus der Liste.
- stickers: drei bis sechs Sticker aus der Liste, die das Bild der Idee zeigen (Wiederholungen erlaubt).
- In "reply" sagst du dann kurz, dass du einen ersten Entwurf gebaut hast, den die Person auf einem Ort weiterbauen kann.`;

const SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["reply", "chips", "idea"],
  properties: {
    reply: { type: "string" },
    chips: { type: "array", items: { type: "string" } },
    idea: {
      anyOf: [
        { type: "null" },
        {
          type: "object",
          additionalProperties: false,
          required: ["title", "needs", "stickers"],
          properties: {
            title: { type: "string" },
            needs: { type: "array", items: { type: "string", enum: NEEDS } },
            stickers: { type: "array", items: { type: "string", enum: STICKERS } },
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
const FALLBACK = { reply: "Da bin ich gerade kurz ins Stocken geraten. Magst du es nochmal anders sagen?", chips: [], idea: null };

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "Nur POST" }, 405);

  let messages: Anthropic.MessageParam[];
  try {
    const body = await req.json();
    const raw = Array.isArray(body?.messages) ? body.messages.slice(-12) : [];
    messages = raw
      .filter((m: { role?: string; content?: unknown }) => (m.role === "user" || m.role === "assistant") && typeof m.content === "string")
      .map((m: { role: "user" | "assistant"; content: string }) => ({ role: m.role, content: m.content.slice(0, 600) }));
    while (messages.length && messages[0].role !== "user") messages.shift();
    if (!messages.length || messages[messages.length - 1].role !== "user") return json({ error: "Letzte Nachricht muss von der Person sein" }, 400);
  } catch {
    return json({ error: "Ungültige Anfrage" }, 400);
  }

  try {
    const response = await client.beta.messages.create({
      model: "claude-opus-5-5",
      max_tokens: 4000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      system: SYSTEM,
      output_config: { effort: "low", format: { type: "json_schema", schema: SCHEMA } },
      messages,
    });
    if (response.stop_reason === "refusal") return json(FALLBACK);
    const text = response.content.find((b) => b.type === "text");
    if (!text || text.type !== "text") return json(FALLBACK);
    const out = JSON.parse(text.text);
    out.chips = (out.chips || []).slice(0, 4);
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
