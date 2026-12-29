// Supabase Edge Function "projekt": Daten für die Projekt-Übersicht (admin.html).
// Nur mit dem Projekt-Passwort im Header x-admin-key. Das Passwort steht als Secret ADMIN_KEY
// bei Supabase (Edge Functions → Secrets) und sonst nirgends.
// GET  → Zahlen, alle Rückmeldungen mit Kontaktwünschen, neueste Ideen
// POST → { feedback: id, status?, answer?, hidden? } · { idea: id, hidden? , geloest?: false }
//        · { idea: id, foto_weg: true } · { idea: id, pate_weg: true } · { entwurf: id, hidden? , haupt?: true }
//        · { aerger: id, hidden?, geloest?: false, mm?: false }
import { createClient } from "npm:@supabase/supabase-js@2";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info, x-admin-key",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

function same(a: string, b: string) {
  if (!a || !b || a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}
const count = async (table: string, since?: string) => {
  let q = db.from(table).select("*", { count: "exact", head: true });
  if (since) q = q.gte("created_at", since);
  return (await q).count ?? 0;
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  const key = (Deno.env.get("ADMIN_KEY") || "").trim();
  if (key.length < 12) return json({ error: "ADMIN_KEY fehlt bei Supabase (mindestens 12 Zeichen)." }, 500);
  if (!same((req.headers.get("x-admin-key") || "").trim(), key)) {
    await new Promise((r) => setTimeout(r, 800));
    return json({ error: "Falsches Passwort" }, 401);
  }

  if (req.method === "GET") {
    const week = new Date(Date.now() - 7 * 864e5).toISOString();
    const [fb, votes, contacts, ideas, convs, aerger, auch, reps, ents] = await Promise.all([
      db.from("feedback").select("*").order("created_at", { ascending: false }).limit(500),
      db.from("feedback_votes").select("feedback_id"),
      db.from("feedback_contact").select("*"),
      db.from("ideas").select("id,created_at,title,ortsteil,place_name,vision_url,photo_url,photo_at,photo_by,device,haupt_fest,pate_device,pate_name,pate_seen,owner_seen,hidden,report_count,example,geloest_at,geloest_foto").eq("example", false).order("created_at", { ascending: false }).limit(100),
      db.from("gespraeche").select("*").order("updated_at", { ascending: false }).limit(150),
      db.from("aerger").select("id,created_at,lat,lng,ortsteil,bezirk,place_name,body,thema,photo_url,idea_id,geloest_at,geloest_foto,mm_at,hidden,report_count").order("created_at", { ascending: false }).limit(300),
      db.from("nervt_auch").select("aerger_id"),
      db.from("reports").select("target,reason,created_at").eq("kind", "aerger"),
      db.from("entwuerfe").select("id,idea_id,created_at,vision_url,wunsch,erster,hidden").order("created_at"),
    ]);
    const fc: Record<string, number> = {};
    { const { data: favs } = await db.from("entwurf_favs").select("entwurf_id"); (favs || []).forEach((f) => (fc[f.entwurf_id] = (fc[f.entwurf_id] || 0) + 1)); }
    const ac: Record<string, number> = {};
    (auch.data || []).forEach((a) => (ac[a.aerger_id] = (ac[a.aerger_id] || 0) + 1));
    const gruende: Record<string, string[]> = {};
    (reps.data || []).forEach((r) => { if (r.reason) (gruende[r.target] ||= []).push(r.reason); });
    if (fb.error) return json({ error: "Feedback-Tabelle fehlt: " + fb.error.message }, 500);
    const vc: Record<string, number> = {};
    (votes.data || []).forEach((v) => (vc[v.feedback_id] = (vc[v.feedback_id] || 0) + 1));
    const cc = Object.fromEntries((contacts.data || []).map((c) => [c.feedback_id, c]));
    const stats = {
      ideen: await count("ideas") , ideen7: await count("ideas", week),
      kommentare: await count("comments"), bewertungen: await count("ratings"),
      feedback: await count("feedback"), feedback7: await count("feedback", week),
      kontakte: (contacts.data || []).length,
      aerger: await count("aerger"), aerger7: await count("aerger", week),
    };
    return json({
      stats,
      feedback: (fb.data || []).map((f) => ({ ...f, device: undefined, votes: vc[f.id] || 0, contact: cc[f.id] || null })),
      ideas: (ideas.data || []).map((i) => {
        const aktiv = !!i.pate_device && !!i.pate_seen && Date.parse(i.pate_seen) > Date.now() - 60 * 864e5;
        return { ...i, device: undefined, photo_by: undefined, pate_device: undefined,
          foto_nachbar: !!i.photo_by && i.photo_by !== i.device, pate: aktiv,
          entwuerfe: (ents.data || []).filter((e) => e.idea_id === i.id).map((e) => ({ ...e, favs: fc[e.id] || 0, haupt: e.vision_url === i.vision_url })) };
      }),
      gespraeche: convs.data || [],
      aerger: (aerger.data || []).map((a) => ({ ...a, auch: ac[a.id] || 0, gruende: gruende[a.id] || [] })),
    });
  }

  if (req.method === "POST") {
    let b: Record<string, unknown>;
    try { b = await req.json(); } catch { return json({ error: "Ungültige Anfrage" }, 400); }
    if (typeof b.feedback === "string") {
      const up: Record<string, unknown> = {};
      if (typeof b.status === "number" && b.status >= 0 && b.status <= 3) up.status = b.status;
      if (typeof b.hidden === "boolean") up.hidden = b.hidden;
      if (typeof b.answer === "string") { up.answer = b.answer.trim().slice(0, 800) || null; up.answered_at = up.answer ? new Date().toISOString() : null; }
      const { error } = await db.from("feedback").update(up).eq("id", b.feedback);
      return error ? json({ error: error.message }, 400) : json({ ok: true });
    }
    // Entwürfe: aus- oder einblenden, als Hauptbild festlegen
    if (typeof b.entwurf === "string") {
      const { data: e } = await db.from("entwuerfe").select("id,idea_id,vision_url,erster").eq("id", b.entwurf).maybeSingle();
      if (!e) return json({ error: "Entwurf nicht gefunden" }, 404);
      if (b.haupt === true) {
        await db.from("ideas").update({ vision_url: e.vision_url, haupt_fest: true }).eq("id", e.idea_id);
        await db.from("idea_log").insert({ idea_id: e.idea_id, art: "team_haupt" });
        return json({ ok: true });
      }
      if (typeof b.hidden === "boolean") {
        await db.from("entwuerfe").update({ hidden: b.hidden }).eq("id", e.id);
        if (b.hidden) {
          const { data: idea } = await db.from("ideas").select("vision_url").eq("id", e.idea_id).single();
          if (idea && idea.vision_url === e.vision_url) {
            const { data: rest } = await db.from("entwuerfe").select("vision_url,erster").eq("idea_id", e.idea_id).eq("hidden", false).order("erster", { ascending: false }).limit(1);
            if (rest && rest[0]) await db.from("ideas").update({ vision_url: rest[0].vision_url, haupt_fest: false }).eq("id", e.idea_id);
          }
        }
        await db.from("idea_log").insert({ idea_id: e.idea_id, art: b.hidden ? "team_entwurf_weg" : "team_entwurf_da" });
        return json({ ok: true });
      }
      return json({ error: "Nichts zu ändern" }, 400);
    }
    // Foto aus der Nachbarschaft zurücknehmen, Patenschaft beenden
    if (typeof b.idea === "string" && (b.foto_weg === true || b.pate_weg === true)) {
      const id = b.idea as string;
      if (b.foto_weg === true) {
        const { data: i } = await db.from("ideas").select("vision_vorher").eq("id", id).single();
        await db.from("ideas").update({ photo_url: null, vision_url: i?.vision_vorher ?? null, vision_vorher: null, photo_by: null, photo_at: null, haupt_fest: false }).eq("id", id);
        await db.from("entwuerfe").update({ hidden: true }).eq("idea_id", id);
        await db.from("idea_log").insert({ idea_id: id, art: "team_foto_weg" });
      } else {
        await db.from("ideas").update({ pate_device: null, pate_name: null, pate_at: null, pate_seen: null }).eq("id", id);
        await db.from("idea_log").insert({ idea_id: id, art: "team_pate_weg" });
      }
      return json({ ok: true });
    }
    // Ideen und Ärgernisse: ein- oder ausblenden, Gelöst-Markierung zurücknehmen.
    // Beim Wiedereinblenden werden alte Meldungen gelöscht, sonst blendet die nächste Meldung sofort wieder aus.
    for (const [feld, tabelle, art] of [["idea", "ideas", "idea"], ["aerger", "aerger", "aerger"]] as const) {
      if (typeof b[feld] !== "string") continue;
      const id = b[feld] as string, up: Record<string, unknown> = {};
      if (typeof b.hidden === "boolean") up.hidden = b.hidden;
      if (b.hidden === false) up.report_count = 0;
      if (b.mm === false && tabelle === "aerger") up.mm_at = null;
      if (b.geloest === false) { up.geloest_at = null; up.geloest_foto = null; if (tabelle === "ideas") up.geloest_by = null; }
      if (!Object.keys(up).length) return json({ error: "Nichts zu ändern" }, 400);
      const { error } = await db.from(tabelle).update(up).eq("id", id);
      if (error) return json({ error: error.message }, 400);
      if (b.hidden === false) await db.from("reports").delete().eq("kind", art).eq("target", id);
      return json({ ok: true });
    }
    return json({ error: "Unbekannte Aktion" }, 400);
  }
  return json({ error: "Nicht erlaubt" }, 405);
});
