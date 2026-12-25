// Supabase Edge Function "foto-ki": zeigt, wie ein Ort nach einem Wunsch aussehen könnte.
// Mit Foto: Foto speichern → Claude formuliert den Wunsch als Bildanweisung → FLUX.2 [pro] (Black Forest Labs, EU-Server)
// bearbeitet das Foto → Ergebnis speichern → beide Adressen zurück an die App.
// Ohne Foto: Claude beschreibt aus Wunsch und Ort eine ganze Szene, FLUX.2 malt sie neu.
// Datenschutz: Claude findet auf jedem hochgeladenen Foto Personen und Kennzeichen, diese Stellen werden
// verpixelt, Claude prüft nochmal, und nur die bereinigte Fassung wird gespeichert. Das Original nie.
// Secrets (Edge Functions → Secrets): ANTHROPIC_API_KEY, BFL_API_KEY. SUPABASE_URL und
// SUPABASE_SERVICE_ROLE_KEY stellt Supabase selbst bereit.
// Kostenbremse: höchstens PRO_GERAET Aufträge pro Gerät und GESAMT Aufträge insgesamt in 24 Stunden.
// Ein Auftrag liefert bis zu drei Varianten zur Auswahl (Anpassungen und Foto-Nachreichen: eine).
import Anthropic from "npm:@anthropic-ai/sdk";
import { createClient } from "npm:@supabase/supabase-js@2";
import { Image } from "https://deno.land/x/imagescript@1.3.0/mod.ts";

const PRO_GERAET = 8; // Aufträge pro Gerät und Tag (ein Auftrag = bis zu 3 Bilder)
const GESAMT = 60; // Aufträge insgesamt pro Tag
const BFL = "https://api.eu.bfl.ai/v1/flux-2-pro";

const anthropic = new Anthropic();
const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

const SYSTEM = `You are an experienced urban designer in Germany. A citizen of Bonn has a wish for a public place. You turn it into editing instructions for a photo-editing model (FLUX.2).
You see the photo of the real place (if there is one). Look at it carefully first.

First, in scene, describe the photo's layout in English (at most 60 words): what is on the left, in the centre, on the right, in the foreground and background, which surfaces exist (walls, glass panels, advertising cases, ground), and the light (day, night, rain, blur).

Placement rules (most important, the result must stay believable):
- Use only surfaces and spaces that actually exist in the photo. Never turn a street, road, track, sky or open space into a wall or building, and never add new walls, buildings or structures to carry something.
- Put artworks, murals or posters only on an existing wall, glass panel, advertising case, column or similar surface, at a realistic size for that surface. If the wish names a place, use it; otherwise choose the most plausible existing surface.
- Keep everything else exactly as in the photo: same framing, perspective, light, weather, time of day, sharpness and colours. A dark, rainy or blurry photo stays dark, rainy or blurry.

The wish is the brief. Respect its scope strictly:
- Add or change only what the person asked for. If they want a light installation, add lighting and nothing else. If they want two benches, add two benches.
- Never redesign the whole place. Never remove, move or replace buildings, roofs, canopies, tracks, roads, platforms, stops, signs, trees or walls unless the wish says so.
- Prefer small, buildable, affordable interventions a German city could realistically carry out, with real materials and correct scale.
- Professional quality: tasteful, well placed, fitting the existing architecture. No fantasy, no futuristic or utopian look.
- Never add people, and never show readable licence plates.

Each instruction (English, at most 80 words):
- starts with "Edit this photo:" and describes precisely what to add and where (left, right, foreground, along the wall …);
- names the exact existing surface or spot from your scene description where the change goes;
- names 2–4 concrete existing elements you see that must stay exactly as they are (for example "keep the station canopy on the left, the tram tracks and the grey paving unchanged");
- says to keep the same camera position, perspective and light;
- ends with: "No people, no readable licence plates. Photorealistic, no text, no logos."

Write N variants (N is given in the input). They are different design directions within the same scope, so the person can choose. Variant 1 follows the person's words most literally. For example, for "Lichtinstallation": warm string lights across the walkway / slim coloured light columns along the edge / illuminated lines in the ground.
For each variant also write label (German, 2 to 4 words) and note (German, one short sentence, what makes this variant different).

If there is no photo (the input says "Kein Foto"), write instead full scene descriptions (at most 90 words) of a realistic street-level view of the named place in Bonn, Germany, eye-level camera, showing only the wished changes; end the same way.
If the input says "Änderung am Bild", the image is an earlier visualisation and the wish is feedback on it (for example "it is a busy main road", "fewer benches", "more colourful"). Write exactly one variant that keeps the image as it is and applies only the requested change.
Set ok to false if the wish is offensive, violent, sexual, about specific people, defaces property or makes no sense for a public place; then put a short, friendly German sentence in hint explaining what works instead. Otherwise hint is an empty string and variants has exactly N entries.`;

const CHECK = `You check a photo before it is published on a public website. Find every person (whole body including head, also small people in the background, people in cars or behind windows) and every vehicle licence plate in the photo.
Return each as a box with x, y, w, h as fractions of the image width and height (0 to 1, x/y = top-left corner). Make the boxes generous so the whole person or plate is covered. Statues, mannequins and people on posters or advertisements are not persons.
If there is none, return an empty list.`;
const CHECK_NACHHER = `You check a photo before it is published on a public website. Some areas have already been pixelated. Is there still a person whose face or appearance could identify them, or a licence plate whose characters can actually be read?
Pixelated areas, tiny, distant or blurry figures nobody could recognise, statues and people on posters do not count. Return each remaining one as a generous box with x, y, w, h as fractions of the image width and height (0 to 1, x/y = top-left). If there is none, return an empty list.`;
const CHECK_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["regions"],
  properties: {
    regions: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["art", "x", "y", "w", "h"],
        properties: { art: { type: "string", enum: ["person", "kennzeichen"] }, x: { type: "number" }, y: { type: "number" }, w: { type: "number" }, h: { type: "number" } },
      },
    },
  },
};
const NICHT_BEREINIGT = "Auf dem Foto sind Personen oder Autokennzeichen zu sehen, die wir nicht sicher unkenntlich machen konnten. Bitte mach ein Foto ohne Personen und Kennzeichen.";
type Region = { art: string; x: number; y: number; w: number; h: number };
// Findet Personen und Kennzeichen. null = Prüfung nicht möglich (dann wird nichts gespeichert).
async function findRegions(b64: string, nachher = false): Promise<Region[] | null> {
  const msg = await anthropic.beta.messages.create({
    model: "claude-opus-5-5",
    max_tokens: 2000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    system: nachher ? CHECK_NACHHER : CHECK,
    output_config: { effort: "medium", format: { type: "json_schema", schema: CHECK_SCHEMA } },
    messages: [{ role: "user", content: [{ type: "image", source: { type: "base64", media_type: "image/jpeg", data: b64 } }, { type: "text", text: "Prüfe dieses Foto." }] }],
  });
  const t = msg.content.find((c) => c.type === "text");
  if (msg.stop_reason === "refusal" || !t || t.type !== "text") return null;
  try { const r = JSON.parse(t.text); return Array.isArray(r.regions) ? r.regions : null; } catch { return null; }
}
// Macht die Bereiche unkenntlich (grobe Mosaik-Verpixelung mit Durchschnittsfarben, mit Rand).
function pixelate(img: Image, regions: Region[]) {
  const W = img.width, H = img.height, bm = img.bitmap;
  for (const r of regions) {
    const pad = r.art === "kennzeichen" ? 0.35 : 0.15;
    let x0 = Math.floor((r.x - r.w * pad) * W), y0 = Math.floor((r.y - r.h * pad) * H);
    let x1 = Math.ceil((r.x + r.w * (1 + pad)) * W), y1 = Math.ceil((r.y + r.h * (1 + pad)) * H);
    x0 = Math.max(0, x0); y0 = Math.max(0, y0); x1 = Math.min(W, x1); y1 = Math.min(H, y1);
    if (x1 - x0 < 2 || y1 - y0 < 2) continue;
    const bs = Math.max(6, Math.round(Math.min(x1 - x0, y1 - y0) / (r.art === "kennzeichen" ? 3 : 7)));
    for (let by = y0; by < y1; by += bs) for (let bx = x0; bx < x1; bx += bs) {
      const ex = Math.min(x1, bx + bs), ey = Math.min(y1, by + bs);
      let rs = 0, gs = 0, bsum = 0, n = 0;
      for (let y = by; y < ey; y++) for (let x = bx; x < ex; x++) { const i = (y * W + x) * 4; rs += bm[i]; gs += bm[i + 1]; bsum += bm[i + 2]; n++; }
      rs = rs / n; gs = gs / n; bsum = bsum / n;
      for (let y = by; y < ey; y++) for (let x = bx; x < ex; x++) { const i = (y * W + x) * 4; bm[i] = rs; bm[i + 1] = gs; bm[i + 2] = bsum; }
    }
  }
}
const b64of = (bytes: Uint8Array) => { let s = ""; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); return btoa(s); };

const FAITH = `You compare an original photo of a real place with edited drafts. A draft is faithful (treu) if the place is still clearly the same: same framing and perspective, same buildings, streets, ground and objects, and the only changes are the wished additions placed on surfaces or spaces that really exist in the original. A draft is not faithful if it adds new walls, buildings or structures, covers a street or open space, removes or moves existing things, or changes the viewpoint noticeably. Give a short German reason for each.`;
const FAITH_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["entwuerfe"],
  properties: {
    entwuerfe: {
      type: "array",
      items: { type: "object", additionalProperties: false, required: ["nr", "treu", "grund"], properties: { nr: { type: "integer" }, treu: { type: "boolean" }, grund: { type: "string" } } },
    },
  },
};

const SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["ok", "hint", "scene", "variants"],
  properties: {
    ok: { type: "boolean" },
    scene: { type: "string" },
    hint: { type: "string" },
    variants: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["label", "note", "prompt"],
        properties: { label: { type: "string" }, note: { type: "string" }, prompt: { type: "string" } },
      },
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
const fail = (message: string, status = 500) => json({ error: message }, status);
class HttpError extends Error { constructor(m: string, public status: number) { super(m); } }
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

  let image: string, wish: string, device: string, w: number, h: number, before: string | null, place: string, nophoto: boolean, edit: boolean, n: number, nurfoto: boolean;
  try {
    const b = await req.json();
    image = typeof b.image === "string" ? b.image : "";
    before = typeof b.before === "string" && b.before.startsWith(Deno.env.get("SUPABASE_URL") + "/storage/v1/object/public/fotos/") ? b.before : null;
    wish = String(b.wish || "").trim().slice(0, 600);
    place = String(b.place || "").trim().slice(0, 120);
    nophoto = b.nophoto === true;
    nurfoto = b.nurfoto === true; // nur Foto prüfen, verpixeln und speichern ("Das nervt", "Gelöst"), ohne KI-Bild
    edit = b.edit === true;
    n = edit || b.single === true ? 1 : 3;
    device = String(b.device || "");
    w = r16(+b.w || 1024);
    h = r16(+b.h || 768);
    if (!nurfoto && wish.length < 3) return fail("Beschreib kurz, was du dir wünschst.", 400);
    if (nurfoto && !image.startsWith("data:image/jpeg;base64,")) return fail("Das Foto ist nicht angekommen. Mach es bitte nochmal.", 400);
    if (device.length < 8 || device.length > 64) return fail("Ungültiges Gerät", 400);
    if (!nophoto && !before && !image.startsWith("data:image/jpeg;base64,")) return fail("Das Foto ist nicht angekommen. Mach es bitte nochmal.", 400);
  } catch {
    return fail("Ungültige Anfrage", 400);
  }

  // Kostenbremse
  const since = new Date(Date.now() - 864e5).toISOString();
  if (nurfoto) {
    const { count } = await db.from("vision_jobs").select("id", { count: "exact", head: true }).eq("device", device).eq("status", "foto").gte("created_at", since);
    if ((count ?? 0) >= 15) return fail("Heute hast du schon viele Fotos hochgeladen. Morgen geht es weiter!", 429);
  }
  const [mine, all] = nurfoto ? [{ count: 0 }, { count: 0 }] : await Promise.all([
    db.from("vision_jobs").select("id", { count: "exact", head: true }).eq("device", device).not("status", "in", "(sprache,foto)").gte("created_at", since),
    db.from("vision_jobs").select("id", { count: "exact", head: true }).not("status", "in", "(sprache,foto)").gte("created_at", since),
  ]);
  if ((mine.count ?? 0) >= PRO_GERAET) return fail(`Du hast heute schon ${PRO_GERAET}-mal Bilder malen lassen. Morgen geht es weiter!`, 429);
  if ((all.count ?? 0) >= GESAMT) return fail("Heute wurden schon sehr viele KI-Bilder erzeugt. Morgen geht es weiter!", 429);
  const job = crypto.randomUUID();
  await db.from("vision_jobs").insert({ id: job, device, status: nurfoto ? "foto" : "start" });

  try {
    // 1. Foto speichern (beim zweiten Versuch mit demselben Foto wiederverwenden)
    if (edit && !before) return fail("Das Bild zum Ändern fehlt.", 400);
    const key = Deno.env.get("BFL_API_KEY")!;
    const paintOne = async (prompt: string, nr: number, input: string | null = before, path?: string): Promise<string> => {
      const start = await fetch(BFL, {
        method: "POST",
        headers: { "x-key": key, accept: "application/json", "Content-Type": "application/json" },
        body: JSON.stringify({ prompt, ...(input ? { input_image: input } : {}), width: w, height: h, output_format: "jpeg", safety_tolerance: 2, user: job }),
      });
      if (start.status === 402) { console.error("BFL: Guthaben leer"); throw new HttpError("Die Foto-KI macht gerade Pause. Versuch es später nochmal.", 503); }
      if (!start.ok) { console.error("BFL Start", start.status, await start.text()); throw new HttpError("Die Foto-KI ist gerade nicht erreichbar.", 502); }
      const { polling_url } = await start.json();
      let sample = "";
      for (let i = 0; i < 75 && !sample; i++) {
        await sleep(1000);
        const p = await fetch(polling_url, { headers: { "x-key": key, accept: "application/json" } });
        if (!p.ok) continue;
        const r = await p.json();
        if (r.status === "Ready") sample = r.result?.sample;
        else if (r.status === "Request Moderated" || r.status === "Content Moderated") throw new HttpError("Das Bild wurde vom Sicherheitsfilter gestoppt. Bitte keine Personen oder Kennzeichen und einen anderen Wunsch probieren.", 422);
        else if (r.status === "Error" || r.status === "Failed" || r.status === "Task not found") { console.error("BFL", r); throw new HttpError("Das Bild ist leider nichts geworden. Nochmal?", 502); }
      }
      if (!sample) throw new HttpError("Das dauert gerade zu lange. Versuch es gleich nochmal.", 504);
      // 4. Ergebnis sofort sichern (BFL-Links laufen nach 10 Minuten ab)
      const out = new Uint8Array(await (await fetch(sample)).arrayBuffer());
      return await upload(path || `${job}/nachher${nr ? "-" + (nr + 1) : ""}.jpg`, out);
    };
    // Datenschutz: Personen und Kennzeichen dürfen nicht veröffentlicht werden. Das Original wird nie gespeichert.
    let bereinigt = false;
    if (!before && !nophoto) {
      const b64 = image.split(",")[1];
      const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
      if (bytes.length > 3_000_000) return fail("Das Foto ist zu groß.", 413);
      // erst finden, verpixeln, dann nochmal streng nachprüfen (bis zu zwei Durchgänge)
      let regions = await findRegions(b64);
      if (regions === null) return json({ error: NICHT_BEREINIGT, grund: "pruefung_fehlgeschlagen" }, 422);
      if (regions.length) {
        let img: Image;
        try { img = await Image.decode(bytes); } catch { return fail("Das Foto konnte nicht gelesen werden. Mach es bitte nochmal.", 400); }
        let ok = false, grund = "";
        for (let pass = 0; pass < 2 && !ok; pass++) {
          pixelate(img, regions);
          const jpg = await img.encodeJPEG(85);
          const left = await findRegions(b64of(jpg), true);
          if (left === null) { grund = "nachpruefung_fehlgeschlagen"; break; }
          if (!left.length) { ok = true; before = await upload(`${job}/vorher.jpg`, jpg); }
          else { regions = left; grund = `noch_sichtbar: ${left.length}`; }
        }
        if (!ok) return json({ error: NICHT_BEREINIGT, grund }, 422);
        bereinigt = true;
      } else {
        before = await upload(`${job}/vorher.jpg`, bytes);
      }
    }

    if (nurfoto) return json({ before, bereinigt });

    // 2. Wunsch als Bildanweisung formulieren
    const msg = await anthropic.beta.messages.create({
      model: "claude-opus-5-5",
      max_tokens: 2000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      system: SYSTEM,
      output_config: { effort: "medium", format: { type: "json_schema", schema: SCHEMA } },
      messages: [{
        role: "user",
        content: [
          ...(before ? [{ type: "image" as const, source: { type: "url" as const, url: before } }] : []),
          { type: "text" as const, text: `${edit ? "Änderung am Bild." : nophoto ? "Kein Foto." : "Foto vorhanden (siehe Bild)."}\nN: ${n}\nOrt: ${place || "Bonn"}\nWunsch: ${wish}` },
        ],
      }],
    });
    const text = msg.content.find((c) => c.type === "text");
    if (msg.stop_reason === "refusal" || !text || text.type !== "text") return fail("Diesen Wunsch kann ich nicht umsetzen. Versuch es anders.", 422);
    const plan = JSON.parse(text.text);
    if (!plan.ok) return fail(plan.hint || "Diesen Wunsch kann ich nicht umsetzen. Versuch es anders.", 422);
    const plans = (Array.isArray(plan.variants) ? plan.variants : []).filter((v: { prompt?: string }) => v && typeof v.prompt === "string" && v.prompt.length > 10).slice(0, n);
    if (!plans.length) return fail("Das Bild ist leider nichts geworden. Nochmal?", 502);

    // 3. Varianten parallel malen lassen
    const results = await Promise.allSettled(plans.map((v: { prompt: string }, k: number) => paintOne(v.prompt, k)));
    const variants = results
      .map((r, k) => r.status === "fulfilled" ? { url: r.value, label: String(plans[k].label || "").slice(0, 40), note: String(plans[k].note || "").slice(0, 160) } : null)
      .filter(Boolean) as { url: string; label: string; note: string }[];
    if (!variants.length) {
      const e = (results[0] as PromiseRejectedResult).reason;
      if (e instanceof HttpError) return fail(e.message, e.status);
      throw e;
    }
    // 5. Echtheitsprüfung: Entwürfe, die den Ort verändert haben (neue Wände, Straße überbaut, anderer Blickwinkel), aussortieren
    let shown = variants;
    if (before && !nophoto && variants.length > 1) {
      try {
        const verdict = await anthropic.beta.messages.create({
          model: "claude-opus-5-5",
          max_tokens: 1500,
          betas: ["server-side-fallback-2026-07-01"],
          fallbacks: "default",
          system: FAITH,
          output_config: { effort: "low", format: { type: "json_schema", schema: FAITH_SCHEMA } },
          messages: [{ role: "user", content: [
            { type: "text", text: `Wunsch: ${wish}\nOriginal:` },
            { type: "image", source: { type: "url", url: before } },
            ...variants.flatMap((v, k) => [{ type: "text" as const, text: `Entwurf ${k + 1}:` }, { type: "image" as const, source: { type: "url" as const, url: v.url } }]),
          ] }],
        });
        const t = verdict.content.find((c) => c.type === "text");
        if (t && t.type === "text") {
          const r = JSON.parse(t.text);
          const good = new Set((r.entwuerfe || []).filter((e: { nr: number; treu: boolean }) => e.treu).map((e: { nr: number }) => e.nr - 1));
          const keep = variants.filter((_, k) => good.has(k));
          console.log("Echtheit", JSON.stringify(r.entwuerfe || []));
          if (keep.length) shown = keep;
        }
      } catch (e) { console.error("Echtheitsprüfung", e); }
    }
    await db.from("vision_jobs").update({ status: "fertig" }).eq("id", job);
    return json({ before, after: shown[0].url, variants: shown, bereinigt, aussortiert: variants.length - shown.length });
  } catch (err) {
    console.error("foto-ki", err);
    return fail("Da ist etwas schiefgelaufen. Versuch es nochmal.", 500);
  }
});
