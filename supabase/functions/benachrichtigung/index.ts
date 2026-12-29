// Supabase Edge Function "benachrichtigung": freiwillige E-Mail-Benachrichtigungen über Brevo (EU).
// Der Brevo-Schlüssel steht nur als Secret BREVO_API_KEY bei Supabase.
// POST { action: "anmelden", email, name?, prefs?, device }   → Bestätigungsmail
//      { action: "bestaetigen", code }                         → aktiv, gibt token zurück
//      { action: "einstellungen", token }                      → Einstellungen lesen
//      { action: "speichern", token, prefs, name? }            → Einstellungen speichern
//      { action: "abmelden", token }                           → Adresse wird gelöscht
//      { action: "versand" }                                   → tägliche Sammelmails (GitHub-Zeitplan)
import { createClient } from "npm:@supabase/supabase-js@2";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
const SITE = "https://baudirdeinviertel.de";
const FROM = { name: "Bau dir dein Viertel", email: "hallo@baudirdeinviertel.de" };
const REPLY = { email: "baudirdeinviertel@proton.me", name: "Bau dir dein Viertel" };
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });
const PREFS = ["kommentare", "bewertungen", "foto", "politik", "unterstuetzt"] as const;
type Prefs = Record<(typeof PREFS)[number], boolean>;
const cleanPrefs = (p: any): Prefs =>
  Object.fromEntries(PREFS.map((k) => [k, p && typeof p[k] === "boolean" ? p[k] : true])) as Prefs;
const rnd = () => Array.from(crypto.getRandomValues(new Uint8Array(24)), (b) => b.toString(16).padStart(2, "0")).join("");
const esc = (s: string) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
const okMail = (e: string) => /^[^\s@]{1,64}@[^\s@]{1,80}\.[a-z]{2,}$/i.test(e);
const ok = (t: unknown) => typeof t === "string" && /^[0-9a-f]{48}$/.test(t);

class HttpError extends Error { constructor(public status: number, msg: string) { super(msg); } }

async function sendMail(to: string, subject: string, html: string, manageUrl?: string) {
  const key = Deno.env.get("BREVO_API_KEY");
  if (!key) throw new HttpError(503, "nicht_eingerichtet");
  const r = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: { "api-key": key, "Content-Type": "application/json", accept: "application/json" },
    body: JSON.stringify({
      sender: FROM, replyTo: REPLY, to: [{ email: to }], subject, htmlContent: html,
      ...(manageUrl ? { headers: { "List-Unsubscribe": `<${manageUrl}>` } } : {}),
    }),
  });
  if (!r.ok) { console.error("Brevo", r.status, await r.text()); throw new HttpError(502, "Die Mail konnte gerade nicht verschickt werden. Versuch es später nochmal."); }
}

const frame = (inner: string, foot = "") => `<!doctype html><html><body style="margin:0;background:#eef5f5;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#0b3c46">
<div style="max-width:520px;margin:0 auto;padding:24px 16px"><div style="background:#fff;border-radius:16px;padding:24px">
<p style="margin:0 0 16px;font-weight:800;font-size:15px;color:#0e6470">Bau dir dein Viertel</p>${inner}</div>
<p style="font-size:12px;color:#5b7479;line-height:1.5;margin:14px 8px">${foot}Ein privates, nicht-kommerzielles Bürgerprojekt für Bonn, unabhängig von der Stadt. <a href="${SITE}/impressum.html" style="color:#5b7479">Impressum</a> · <a href="${SITE}/datenschutz.html" style="color:#5b7479">Datenschutz</a></p></div></body></html>`;
const btn = (href: string, label: string) =>
  `<p style="margin:20px 0"><a href="${href}" style="display:inline-block;background:#c6f432;color:#0b3c46;text-decoration:none;font-weight:700;padding:12px 20px;border-radius:12px">${label}</a></p>`;

/* ---------- Anmelden, bestätigen, verwalten ---------- */
async function anmelden(b: any) {
  if (!Deno.env.get("BREVO_API_KEY")) throw new HttpError(503, "nicht_eingerichtet");
  const email = String(b.email || "").trim().toLowerCase();
  const device = String(b.device || "");
  const name = String(b.name || "").trim().slice(0, 30) || null;
  if (!okMail(email)) throw new HttpError(400, "Bitte gib eine gültige E-Mail-Adresse ein.");
  if (device.length < 8 || device.length > 64) throw new HttpError(400, "Gerät unbekannt");
  const { data: a } = await db.from("abos").select("*").eq("email", email).maybeSingle();
  if (a?.confirm_sent_at && Date.now() - Date.parse(a.confirm_sent_at) < 10 * 60e3)
    throw new HttpError(429, "Wir haben dir gerade schon eine Mail geschickt. Schau in dein Postfach, auch in den Spam-Ordner.");
  const { count } = await db.from("abos").select("*", { count: "exact", head: true })
    .eq("pending_device", device).gte("confirm_sent_at", new Date(Date.now() - 864e5).toISOString());
  if ((count ?? 0) >= 3) throw new HttpError(429, "Heute wurden von diesem Gerät schon genug Anmeldungen verschickt.");
  const code = rnd();
  const row = { email, name: name ?? a?.name ?? null, prefs: cleanPrefs(b.prefs), confirm_token: code, pending_device: device, confirm_sent_at: new Date().toISOString() };
  if (a) await db.from("abos").update(row).eq("id", a.id);
  else await db.from("abos").insert({ ...row, token: rnd() });
  const link = `${SITE}/#abo-ok-${code}`;
  const neu = !a?.confirmed_at;
  await sendMail(email, neu ? "Bitte bestätige deine E-Mail-Adresse" : "Neues Gerät bestätigen",
    frame(`<h1 style="font-size:22px;margin:0 0 10px">${name ? `Hallo ${esc(name)}!` : "Hallo!"}</h1>
<p style="line-height:1.55;margin:0">${neu ? "Du möchtest per E-Mail Bescheid bekommen, wenn sich bei deinen Ideen in <b>Bau dir dein Viertel</b> etwas tut. Bitte bestätige kurz, dass das deine Adresse ist:" : "Du möchtest Benachrichtigungen auch für die Ideen von einem weiteren Gerät bekommen. Bitte bestätige das kurz:"}</p>
${btn(link, neu ? "Ja, Benachrichtigungen einschalten" : "Gerät hinzufügen")}
<p style="line-height:1.55;margin:0;font-size:14px;color:#5b7479">Du bekommst höchstens eine kurze Mail am Tag und nur, wenn es wirklich etwas Neues gibt. Wenn du das nicht warst, ignoriere diese Mail einfach. Ohne Bestätigung löschen wir die Adresse nach zwei Tagen.</p>`));
  return { ok: true };
}

async function bestaetigen(b: any) {
  if (!ok(b.code)) throw new HttpError(400, "Der Link ist ungültig.");
  const { data: a } = await db.from("abos").select("*").eq("confirm_token", b.code).maybeSingle();
  if (!a) throw new HttpError(404, "Der Link ist abgelaufen oder wurde schon benutzt. Melde dich in der App einfach nochmal an.");
  if (Date.now() - Date.parse(a.confirm_sent_at) > 3 * 864e5) throw new HttpError(410, "Der Link ist abgelaufen. Melde dich in der App einfach nochmal an.");
  const devices = Array.from(new Set([...(a.devices || []), a.pending_device].filter(Boolean)));
  const now = new Date().toISOString();
  await db.from("abos").update({ devices, confirm_token: null, pending_device: null, confirmed_at: a.confirmed_at || now, aktiv_at: now, geprueft_at: a.geprueft_at || now, erinnert_at: null }).eq("id", a.id);
  return { ok: true, token: a.token, email: a.email, name: a.name, prefs: a.prefs };
}

async function byToken(t: unknown) {
  if (!ok(t)) throw new HttpError(400, "Der Link ist ungültig.");
  const { data: a } = await db.from("abos").select("*").eq("token", t).maybeSingle();
  if (!a || !a.confirmed_at) throw new HttpError(404, "Diese Benachrichtigung gibt es nicht mehr.");
  return a;
}

/* ---------- Tägliche Sammelmail ---------- */
async function versand() {
  const now = new Date();
  // Aufräumen: unbestätigte Adressen nach zwei Tagen löschen, inaktive nach 13 Monaten
  await db.from("abos").delete().is("confirmed_at", null).lt("created_at", new Date(Date.now() - 2 * 864e5).toISOString());
  await db.from("abos").delete().not("erinnert_at", "is", null).lt("erinnert_at", new Date(Date.now() - 30 * 864e5).toISOString());
  const { data: abos } = await db.from("abos").select("*").not("confirmed_at", "is", null)
    .lt("geprueft_at", new Date(Date.now() - 20 * 3600e3).toISOString()).limit(250);
  let sent = 0;
  for (const a of abos || []) {
    try {
      const since = a.geprueft_at as string, p = cleanPrefs(a.prefs), dev: string[] = a.devices || [];
      const tok = `${SITE}/#abo-${a.token}`;
      // Nach 12 Monaten einmal nachfragen
      if (!a.erinnert_at && Date.now() - Date.parse(a.aktiv_at) > 365 * 864e5) {
        await sendMail(a.email, "Möchtest du weiter Bescheid bekommen?", frame(`<p style="line-height:1.55;margin:0">Seit einem Jahr bekommst du Neuigkeiten zu deinen Ideen. Wenn du das weiter möchtest, öffne einmal deine Einstellungen. Sonst löschen wir deine Adresse in 30 Tagen automatisch.</p>${btn(tok, "Ja, weiter Bescheid bekommen")}`), tok);
        await db.from("abos").update({ erinnert_at: now.toISOString() }).eq("id", a.id);
        continue;
      }
      if (!dev.length) { await db.from("abos").update({ geprueft_at: now.toISOString() }).eq("id", a.id); continue; }
      const [{ data: own }, { data: pat }] = await Promise.all([
        db.from("ideas").select("id,title").in("device", dev).eq("hidden", false).eq("example", false),
        db.from("ideas").select("id,title").in("pate_device", dev).gt("pate_seen", new Date(Date.now() - 60 * 864e5).toISOString()).eq("hidden", false),
      ]);
      const ownIds = Array.from(new Set([...(own || []), ...(pat || [])].map((i) => i.id)));
      let favIds: string[] = [];
      if (p.unterstuetzt) {
        const { data: r } = await db.from("ratings").select("idea_id").in("device", dev);
        favIds = (r || []).map((x) => x.idea_id).filter((id) => !ownIds.includes(id));
      }
      const all = [...ownIds, ...favIds];
      const lines: { id: string; title: string; own: boolean; what: string[] }[] = [];
      if (all.length) {
        const [{ data: ideas }, { data: com }, { data: rat }, { data: ent }] = await Promise.all([
          db.from("ideas").select("id,title,photo_at,photo_by,antrag_result_at,geloest_at,geloest_by,hidden").in("id", all),
          db.from("comments").select("idea_id,device").in("idea_id", all).eq("hidden", false).gt("created_at", since),
          p.bewertungen && ownIds.length ? db.from("ratings").select("idea_id,device").in("idea_id", ownIds).gt("created_at", since) : Promise.resolve({ data: [] as any[] }),
          db.from("entwuerfe").select("idea_id,device").in("idea_id", all).eq("hidden", false).eq("erster", false).gt("created_at", since),
        ]);
        for (const i of ideas || []) {
          if (i.hidden) continue;
          const isOwn = ownIds.includes(i.id), what: string[] = [];
          const c = (com || []).filter((x) => x.idea_id === i.id && !dev.includes(x.device)).length;
          if (c && (isOwn ? p.kommentare : true)) what.push(`${c} ${c === 1 ? "neuer Kommentar" : "neue Kommentare"}`);
          const r = isOwn ? (rat || []).filter((x) => x.idea_id === i.id && !dev.includes(x.device)).length : 0;
          if (r) what.push(`${r} ${r === 1 ? "neue Bewertung" : "neue Bewertungen"}`);
          if (p.foto && i.photo_at && i.photo_at > since && !dev.includes(i.photo_by)) what.push(isOwn ? "ein Foto aus der Nachbarschaft" : "jetzt mit echtem Foto");
          const en = (ent || []).filter((x) => x.idea_id === i.id && !dev.includes(x.device)).length;
          if (en && p.foto) what.push(`${en} ${en === 1 ? "neuer Entwurf" : "neue Entwürfe"}`);
          if (p.politik && i.antrag_result_at && i.antrag_result_at > since) what.push("Neues von der Politik");
          if (i.geloest_at && i.geloest_at > since && !dev.includes(i.geloest_by)) what.push("als umgesetzt gemeldet 🎉");
          if (what.length) lines.push({ id: i.id, title: i.title, own: isOwn, what });
        }
      }
      if (lines.length) {
        lines.sort((x, y) => Number(y.own) - Number(x.own));
        const li = lines.map((l) => `<li style="margin:0 0 12px;line-height:1.5"><a href="${SITE}/#idee-${l.id}" style="color:#0e6470;font-weight:700">„${esc(l.title)}“</a>${l.own ? "" : ' <span style="color:#5b7479;font-size:13px">(von dir unterstützt)</span>'}<br>${esc(l.what.join(", "))}</li>`).join("");
        const n = lines.length;
        await sendMail(a.email, n === 1 ? `Neues bei „${lines[0].title.slice(0, 50)}“` : `Neues bei ${n} Ideen in deinem Viertel`,
          frame(`<h1 style="font-size:21px;margin:0 0 12px">${a.name ? `Hallo ${esc(a.name)}, es` : "Es"} tut sich was!</h1><ul style="padding-left:18px;margin:0">${li}</ul>${btn(`${SITE}/#meine`, "In der App ansehen")}`,
            `Du bekommst diese Mail, weil du Benachrichtigungen eingeschaltet hast. <a href="${tok}" style="color:#5b7479">Einstellungen ändern oder abmelden</a><br><br>`), tok);
        sent++;
      }
      await db.from("abos").update({ geprueft_at: now.toISOString() }).eq("id", a.id);
    } catch (e) {
      console.error("versand", a.id, e);
      if (e instanceof HttpError && e.status === 503) break; // Brevo noch nicht eingerichtet
    }
  }
  return { ok: true, geprueft: (abos || []).length, verschickt: sent };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "Nur POST" }, 405);
  try {
    const b = await req.json().catch(() => ({}));
    switch (b.action) {
      case "anmelden": return json(await anmelden(b));
      case "bestaetigen": return json(await bestaetigen(b));
      case "einstellungen": {
        const a = await byToken(b.token);
        await db.from("abos").update({ aktiv_at: new Date().toISOString(), erinnert_at: null }).eq("id", a.id);
        return json({ email: a.email, name: a.name, prefs: cleanPrefs(a.prefs) });
      }
      case "speichern": {
        const a = await byToken(b.token);
        const name = typeof b.name === "string" ? b.name.trim().slice(0, 30) || null : a.name;
        await db.from("abos").update({ prefs: cleanPrefs(b.prefs), name, aktiv_at: new Date().toISOString(), erinnert_at: null }).eq("id", a.id);
        return json({ ok: true });
      }
      case "abmelden": {
        const a = await byToken(b.token);
        await db.from("abos").delete().eq("id", a.id);
        return json({ ok: true });
      }
      case "status": return json({ eingerichtet: !!Deno.env.get("BREVO_API_KEY") });
      case "versand": return json(await versand());
      default: return json({ error: "Unbekannte Aktion" }, 400);
    }
  } catch (e) {
    if (e instanceof HttpError) return json({ error: e.message }, e.status);
    console.error(e);
    return json({ error: "Da ist etwas schiefgelaufen. Versuch es später nochmal." }, 500);
  }
});
