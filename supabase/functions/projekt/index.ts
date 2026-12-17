// Supabase Edge Function "projekt": Daten für die Projekt-Übersicht (admin.html).
// Nur mit dem Projekt-Passwort im Header x-admin-key. Das Passwort steht als Secret ADMIN_KEY
// bei Supabase (Edge Functions → Secrets) und sonst nirgends.
// GET  → Zahlen, alle Rückmeldungen mit Kontaktwünschen, neueste Ideen
// POST → { feedback: id, status?, answer?, hidden? } oder { idea: id, hidden }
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
    const [fb, votes, contacts, ideas, convs] = await Promise.all([
      db.from("feedback").select("*").order("created_at", { ascending: false }).limit(500),
      db.from("feedback_votes").select("feedback_id"),
      db.from("feedback_contact").select("*"),
      db.from("ideas").select("id,created_at,title,ortsteil,place_name,vision_url,hidden,report_count,example").eq("example", false).order("created_at", { ascending: false }).limit(100),
      db.from("gespraeche").select("*").order("updated_at", { ascending: false }).limit(150),
    ]);
    if (fb.error) return json({ error: "Feedback-Tabelle fehlt: " + fb.error.message }, 500);
    const vc: Record<string, number> = {};
    (votes.data || []).forEach((v) => (vc[v.feedback_id] = (vc[v.feedback_id] || 0) + 1));
    const cc = Object.fromEntries((contacts.data || []).map((c) => [c.feedback_id, c]));
    const stats = {
      ideen: await count("ideas") , ideen7: await count("ideas", week),
      kommentare: await count("comments"), bewertungen: await count("ratings"),
      feedback: await count("feedback"), feedback7: await count("feedback", week),
      kontakte: (contacts.data || []).length,
    };
    return json({
      stats,
      feedback: (fb.data || []).map((f) => ({ ...f, device: undefined, votes: vc[f.id] || 0, contact: cc[f.id] || null })),
      ideas: ideas.data || [],
      gespraeche: convs.data || [],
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
    if (typeof b.idea === "string" && typeof b.hidden === "boolean") {
      const { error } = await db.from("ideas").update({ hidden: b.hidden }).eq("id", b.idea);
      return error ? json({ error: error.message }, 400) : json({ ok: true });
    }
    return json({ error: "Unbekannte Aktion" }, 400);
  }
  return json({ error: "Nicht erlaubt" }, 405);
});
