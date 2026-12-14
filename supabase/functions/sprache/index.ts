// Supabase Edge Function "sprache": macht aus einer Sprachaufnahme Text (Mistral Voxtral, EU).
// Die App nimmt selbst auf und schickt die Aufnahme roh im Body, Gerätekennung im Header x-device.
// Gespeichert wird die Aufnahme nicht.
// Secret (Edge Functions → Secrets): MISTRAL_API_KEY. SUPABASE_URL und SUPABASE_SERVICE_ROLE_KEY stellt Supabase bereit.
// Kostenbremse: höchstens PRO_GERAET Aufnahmen pro Gerät und GESAMT insgesamt in 24 Stunden
// (gezählt in vision_jobs mit status "sprache").
import { createClient } from "npm:@supabase/supabase-js@2";

const PRO_GERAET = 80;
const GESAMT = 2000;
const MAX_BYTES = 6_000_000;
const MODEL = "voxtral-mini-latest";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info, x-device",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });
const fail = (message: string, status = 500) => json({ error: message }, status);

const EXT: Record<string, string> = { "audio/webm": "webm", "audio/mp4": "m4a", "audio/x-m4a": "m4a", "audio/aac": "aac", "audio/ogg": "ogg", "audio/mpeg": "mp3", "audio/wav": "wav" };

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return fail("Nur POST", 405);

  const device = req.headers.get("x-device") || "";
  if (device.length < 8 || device.length > 64) return fail("Ungültiges Gerät", 400);
  const type = (req.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
  const ext = EXT[type];
  if (!ext) return fail("Dieses Aufnahmeformat kenne ich nicht.", 415);
  const audio = new Uint8Array(await req.arrayBuffer());
  if (audio.length < 800) return fail("Ich habe nichts gehört. Nochmal?", 400);
  if (audio.length > MAX_BYTES) return fail("Die Aufnahme ist zu lang.", 413);

  const since = new Date(Date.now() - 864e5).toISOString();
  const [mine, all] = await Promise.all([
    db.from("vision_jobs").select("id", { count: "exact", head: true }).eq("device", device).eq("status", "sprache").gte("created_at", since),
    db.from("vision_jobs").select("id", { count: "exact", head: true }).eq("status", "sprache").gte("created_at", since),
  ]);
  if ((mine.count ?? 0) >= PRO_GERAET || (all.count ?? 0) >= GESAMT) return fail("Die Spracheingabe macht für heute Pause. Tippen geht natürlich weiter.", 429);
  await db.from("vision_jobs").insert({ device, status: "sprache" });

  try {
    const form = new FormData();
    form.append("model", MODEL);
    form.append("language", "de");
    form.append("file", new Blob([audio], { type }), `aufnahme.${ext}`);
    const r = await fetch("https://api.mistral.ai/v1/audio/transcriptions", {
      method: "POST",
      headers: { Authorization: `Bearer ${Deno.env.get("MISTRAL_API_KEY")}` },
      body: form,
    });
    if (!r.ok) {
      console.error("Mistral", r.status, await r.text());
      return fail(r.status === 402 || r.status === 401 ? "Die Spracheingabe macht gerade Pause." : "Die Spracheingabe ist gerade nicht erreichbar.", 502);
    }
    const out = await r.json();
    const text = String(out.text || "").trim();
    return json({ text });
  } catch (err) {
    console.error("sprache", err);
    return fail("Da ist etwas schiefgelaufen. Versuch es nochmal.", 500);
  }
});
