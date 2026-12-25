// Supabase Edge Function "projekt": Daten für die Projekt-Übersicht (admin.html).
// Nur mit dem Projekt-Passwort im Header x-admin-key. Das Passwort steht als Secret ADMIN_KEY
// bei Supabase (Edge Functions → Secrets) und sonst nirgends.
// GET  → Zahlen, alle Rückmeldungen mit Kontaktwünschen, neueste Ideen
// POST → { feedback: id, status?, answer?, hidden? } · { idea: id, hidden? , geloest?: false }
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
    const [fb, votes, contacts, ideas, convs, aerger, auch, reps] = await Promise.all([
      db.from("feedback").select("*").order("created_at", { ascending: false }).limit(500),
      db.from("feedback_votes").select("feedback_id"),
      db.from("feedback_contact").select("*"),
      db.from("ideas").select("id,created_at,title,ortsteil,place_name,vision_url,hidden,report_count,example,geloest_at,geloest_foto").eq("example", false).order("created_at", { ascending: false }).limit(100),
      db.from("gespraeche").select("*").order("updated_at", { ascending: false }).limit(150),
      db.from("aerger").select("id,created_at,lat,lng,ortsteil,bezirk,place_name,body,thema,photo_url,idea_id,geloest_at,geloest_foto,mm_at,hidden,report_count").order("created_at", { ascending: false }).limit(300),
      db.from("nervt_auch").select("aerger_id"),
      db.from("reports").select("target,reason,created_at").eq("kind", "aerger"),
    ]);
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
      ideas: ideas.data || [],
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
