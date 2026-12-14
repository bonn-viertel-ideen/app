// Supabase Edge Function "foto-ki": zeigt, wie ein Ort nach einem Wunsch aussehen könnte.
// Mit Foto: Foto speichern → Claude formuliert den Wunsch als Bildanweisung → FLUX.2 [pro] (Black Forest Labs, EU-Server)
// bearbeitet das Foto → Ergebnis speichern → beide Adressen zurück an die App.
// Ohne Foto: Claude beschreibt aus Wunsch und Ort eine ganze Szene, FLUX.2 malt sie neu.
// Secrets (Edge Functions → Secrets): ANTHROPIC_API_KEY, BFL_API_KEY. SUPABASE_URL und
// SUPABASE_SERVICE_ROLE_KEY stellt Supabase selbst bereit.
// Kostenbremse: höchstens PRO_GERAET Bilder pro Gerät und GESAMT Bilder insgesamt in 24 Stunden.
import Anthropic from "npm:@anthropic-ai/sdk";
import { createClient } from "npm:@supabase/supabase-js@2";

const PRO_GERAET = 10;
const GESAMT = 150;
const BFL = "https://api.eu.bfl.ai/v1/flux-2-pro";

const anthropic = new Anthropic();
const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

const SYSTEM = `You turn a citizen's wish for a public place in Bonn, Germany into one short editing instruction for a photo-editing model.
The input is a photo of the real place and the wish in German.
Write the instruction in English, at most 70 words. Always:
- keep the same camera position, perspective, light and the existing buildings, so the place stays recognisable;
- describe only the changes the person wants (trees, benches, play equipment, water features, shade sails, bike racks, planters, lighting, small stages, café tables …) as realistic, high-quality, buildable urban design in a German city;
- end with: "Photorealistic, natural daylight, no text, no logos."
If there is no photo (the input says "Kein Foto"), write instead a full scene description (at most 90 words) of a typical, realistic street-level view of the named place type in Bonn, Germany (German residential or shopping street, typical facades, pavement), showing the wished changes, eye-level camera; end the same way.
If the input says "Änderung am Bild", the photo is an earlier visualisation of the idea and the wish is feedback on it (for example "it is a busy main road, not a pedestrian zone", "fewer benches", "more colourful"). Write an instruction that keeps the image as it is and applies only the requested changes, staying realistic for the place.
Set ok to false if the wish is offensive, violent, sexual, about specific people, defaces property or makes no sense for a public place; then put a short, friendly German sentence in hint explaining what works instead. Otherwise hint is an empty string.`;

const SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["ok", "prompt", "hint"],
  properties: { ok: { type: "boolean" }, prompt: { type: "string" }, hint: { type: "string" } },
};

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });
const fail = (message: string, status = 500) => json({ error: message }, status);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const r16 = (n: number) => Math.max(256, Math.min(1440, Math.round(n / 16) * 16));

async function upload(path: string, bytes: Uint8Array) {
  const { error } = await db.storage.from("fotos").upload(path, bytes, { contentType: "image/jpeg", upsert: true });
  if (error) throw new Error("Speichern fehlgeschlagen: " + error.message);
  return db.storage.from("fotos").getPublicUrl(path).data.publicUrl;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return fail("Nur POST", 405);

  let image: string, wish: string, device: string, w: number, h: number, before: string | null, place: string, nophoto: boolean, edit: boolean;
  try {
    const b = await req.json();
    image = typeof b.image === "string" ? b.image : "";
    before = typeof b.before === "string" && b.before.startsWith(Deno.env.get("SUPABASE_URL") + "/storage/v1/object/public/fotos/") ? b.before : null;
    wish = String(b.wish || "").trim().slice(0, 600);
    place = String(b.place || "").trim().slice(0, 120);
    nophoto = b.nophoto === true;
    edit = b.edit === true;
    device = String(b.device || "");
    w = r16(+b.w || 1024);
    h = r16(+b.h || 768);
    if (wish.length < 3) return fail("Beschreib kurz, was du dir wünschst.", 400);
    if (device.length < 8 || device.length > 64) return fail("Ungültiges Gerät", 400);
    if (!nophoto && !before && !image.startsWith("data:image/jpeg;base64,")) return fail("Das Foto ist nicht angekommen. Mach es bitte nochmal.", 400);
  } catch {
    return fail("Ungültige Anfrage", 400);
  }

  // Kostenbremse
  const since = new Date(Date.now() - 864e5).toISOString();
  const [mine, all] = await Promise.all([
    db.from("vision_jobs").select("id", { count: "exact", head: true }).eq("device", device).neq("status", "sprache").gte("created_at", since),
    db.from("vision_jobs").select("id", { count: "exact", head: true }).neq("status", "sprache").gte("created_at", since),
  ]);
  if ((mine.count ?? 0) >= PRO_GERAET) return fail(`Du hast heute schon ${PRO_GERAET} KI-Bilder erzeugt. Morgen geht es weiter!`, 429);
  if ((all.count ?? 0) >= GESAMT) return fail("Heute wurden schon sehr viele KI-Bilder erzeugt. Morgen geht es weiter!", 429);
  const job = crypto.randomUUID();
  await db.from("vision_jobs").insert({ id: job, device, status: "start" });

  try {
    // 1. Foto speichern (beim zweiten Versuch mit demselben Foto wiederverwenden)
    if (edit && !before) return fail("Das Bild zum Ändern fehlt.", 400);
    if (!before && !nophoto) {
      const bytes = Uint8Array.from(atob(image.split(",")[1]), (c) => c.charCodeAt(0));
      if (bytes.length > 3_000_000) return fail("Das Foto ist zu groß.", 413);
      before = await upload(`${job}/vorher.jpg`, bytes);
    }

    // 2. Wunsch als Bildanweisung formulieren
    const msg = await anthropic.beta.messages.create({
      model: "claude-opus-5-5",
      max_tokens: 2000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      system: SYSTEM,
      output_config: { effort: "low", format: { type: "json_schema", schema: SCHEMA } },
      messages: [{ role: "user", content: `${edit ? "Änderung am Bild." : nophoto ? "Kein Foto." : "Foto vorhanden."}\nOrt: ${place || "Bonn"}\nWunsch: ${wish}` }],
    });
    const text = msg.content.find((c) => c.type === "text");
    if (msg.stop_reason === "refusal" || !text || text.type !== "text") return fail("Diesen Wunsch kann ich nicht umsetzen. Versuch es anders.", 422);
    const plan = JSON.parse(text.text);
    if (!plan.ok) return fail(plan.hint || "Diesen Wunsch kann ich nicht umsetzen. Versuch es anders.", 422);

    // 3. Foto bearbeiten lassen
    const key = Deno.env.get("BFL_API_KEY")!;
    const start = await fetch(BFL, {
      method: "POST",
      headers: { "x-key": key, accept: "application/json", "Content-Type": "application/json" },
      body: JSON.stringify({ prompt: plan.prompt, ...(before ? { input_image: before } : {}), width: w, height: h, output_format: "jpeg", safety_tolerance: 2, user: job }),
    });
    if (start.status === 402) { console.error("BFL: Guthaben leer"); return fail("Die Foto-KI macht gerade Pause. Versuch es später nochmal.", 503); }
    if (!start.ok) { console.error("BFL Start", start.status, await start.text()); return fail("Die Foto-KI ist gerade nicht erreichbar.", 502); }
    const { polling_url } = await start.json();

    let sample = "";
    for (let i = 0; i < 120 && !sample; i++) {
      await sleep(1000);
      const p = await fetch(polling_url, { headers: { "x-key": key, accept: "application/json" } });
      if (!p.ok) continue;
      const r = await p.json();
      if (r.status === "Ready") sample = r.result?.sample;
      else if (r.status === "Request Moderated" || r.status === "Content Moderated") return fail("Das Bild wurde vom Sicherheitsfilter gestoppt. Bitte keine Personen oder Kennzeichen und einen anderen Wunsch probieren.", 422);
      else if (r.status === "Error" || r.status === "Failed" || r.status === "Task not found") { console.error("BFL", r); return fail("Das Bild ist leider nichts geworden. Nochmal?", 502); }
    }
    if (!sample) return fail("Das dauert gerade zu lange. Versuch es gleich nochmal.", 504);

    // 4. Ergebnis sofort sichern (BFL-Links laufen nach 10 Minuten ab)
    const out = new Uint8Array(await (await fetch(sample)).arrayBuffer());
    const after = await upload(`${job}/nachher.jpg`, out);
    await db.from("vision_jobs").update({ status: "fertig" }).eq("id", job);
    return json({ before, after, prompt: plan.prompt });
  } catch (err) {
    console.error("foto-ki", err);
    return fail("Da ist etwas schiefgelaufen. Versuch es nochmal.", 500);
  }
});
