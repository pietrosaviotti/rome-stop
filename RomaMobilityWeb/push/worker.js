// Cloudflare Worker "roma-mobility-push": notifiche vere (Web Push) per Roma Mobility.
//
// L'app (romamobility.netlify.app, aggiunta alla schermata Home) si iscrive e programma gli avvisi di un
// viaggio; ogni minuto un Cron Trigger spedisce quelli in scadenza. Le consegna Apple (o Google) anche a
// schermo spento e ad app chiusa, con l'icona di Roma Mobility.
// Mentre il telefono dorme, gli avvisi legati a un mezzo si aggiornano col tempo reale di Transitous:
// se il bus e' in ritardo, anche "passa tra 3 minuti" arriva piu' tardi.
//
// KV (binding DATA):  vapid              chiavi VAPID (create qui la prima volta, mai nel repository)
//                     sub:<token>        iscrizione di un dispositivo {endpoint, keys}
//                     queue              avvisi in attesa [{token, id, at, title, body, url, live?}]
import { sendPush, vapidKeys, b64u } from "./webpush.js";

const ORIGIN = "https://romamobility.netlify.app";
const SUBJECT = "https://github.com/pietrosaviotti012-jpg/roma-mobility";
const TRANSITOUS = "https://api.transitous.org/api/v5/stoptimes";
const MAX_PENDING = 40; // avvisi in attesa per dispositivo
const MAX_TITLE = 80;
const MAX_BODY = 240;
const MAX_AHEAD = 3 * 24 * 3600 * 1000; // al massimo tre giorni avanti
const PUSH_HOSTS = /(^|\.)(push\.apple\.com|fcm\.googleapis\.com|push\.services\.mozilla\.com|notify\.windows\.com)$/;

function cors(request) {
  return request.headers.get("Origin") === ORIGIN
    ? { "Access-Control-Allow-Origin": ORIGIN, "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS", "Access-Control-Allow-Headers": "Content-Type", "Access-Control-Max-Age": "86400", Vary: "Origin" }
    : { Vary: "Origin" };
}

function json(request, data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { ...cors(request), "Content-Type": "application/json", "Cache-Control": "no-store" } });
}

const clip = (text, max) => String(text || "").slice(0, max);

async function readQueue(env) {
  return JSON.parse((await env.DATA.get("queue")) || "[]");
}

async function subscription(env, token) {
  if (!/^[A-Za-z0-9_-]{20,64}$/.test(String(token || ""))) return null;
  const raw = await env.DATA.get("sub:" + token);
  return raw ? JSON.parse(raw) : null;
}

function cleanItem(token, item, now) {
  const at = Number(item.at);
  if (!item.id || !Number.isFinite(at) || at < now - 60000 || at > now + MAX_AHEAD) return null;
  const out = { token, id: clip(item.id, 64), at, title: clip(item.title, MAX_TITLE), body: clip(item.body, MAX_BODY), url: clip(item.url || "/", 120) };
  // Facoltativo: il mezzo a cui e' legato l'avviso, per seguirne il tempo reale.
  const live = item.live;
  if (live && live.stopId && live.tripId && Number.isFinite(Number(live.eventAt))) {
    out.live = { stopId: clip(live.stopId, 120), tripId: clip(live.tripId, 200), event: live.event === "arr" ? "arr" : "dep", eventAt: Number(live.eventAt), checked: 0 };
  }
  return out.title ? out : null;
}

// Tempo reale: a meno di 15 minuti dall'avviso, ogni 2 minuti si rilegge l'orario del mezzo e lo si sposta.
async function refreshLive(queue, now) {
  const due = queue.filter((item) => item.live && item.at - now < 15 * 60000 && item.at > now - 60000 && now - item.live.checked > 110000);
  await Promise.all(due.map(async (item) => {
    item.live.checked = now;
    try {
      const params = new URLSearchParams({ stopId: item.live.stopId, time: new Date(item.live.eventAt - 30 * 60000).toISOString(), n: "80", both: "true" });
      const response = await fetch(TRANSITOUS + "?" + params, { headers: { "User-Agent": "RomaMobility push (" + SUBJECT + ")" } });
      if (!response.ok) return;
      const data = await response.json();
      const hit = (data.stopTimes || []).find((st) => st.tripId === item.live.tripId);
      const when = hit && Date.parse(item.live.event === "arr" ? hit.place.arrival || hit.place.departure : hit.place.departure || hit.place.arrival);
      if (!Number.isFinite(when)) return;
      item.at += when - item.live.eventAt;
      item.live.eventAt = when;
    } catch (error) {
      // Senza risposta resta l'orario che c'era.
    }
  }));
  return due.length > 0;
}

async function deliver(env, now) {
  const queue = await readQueue(env);
  if (!queue.length) return { sent: 0 };
  const changed = await refreshLive(queue, now);
  const due = queue.filter((item) => item.at <= now + 30000);
  if (!due.length) {
    if (changed) await env.DATA.put("queue", JSON.stringify(queue));
    return { sent: 0 };
  }
  const gone = new Set();
  let sent = 0;
  await Promise.all(due.map(async (item) => {
    const sub = await subscription(env, item.token);
    if (!sub) return gone.add(item.token);
    try {
      const status = await sendPush(env.DATA, sub, { title: item.title, body: item.body, url: item.url, tag: item.id }, SUBJECT);
      if (status === 404 || status === 410) gone.add(item.token);
      else if (status >= 200 && status < 300) sent += 1;
    } catch (error) {
      // Errore di rete: l'avviso si perde piuttosto che arrivare in ritardo di molto.
    }
  }));
  for (const token of gone) await env.DATA.delete("sub:" + token);
  const rest = queue.filter((item) => !due.includes(item) && !gone.has(item.token));
  await env.DATA.put("queue", JSON.stringify(rest));
  return { sent, removed: gone.size };
}

export default {
  async scheduled(event, env, ctx) {
    ctx.waitUntil(deliver(env, Date.now()));
  },

  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors(request) });
    // Scrivono solo le pagine di Roma Mobility (e gli strumenti di prova che lo dichiarano).
    if (request.method !== "GET" && request.headers.get("Origin") !== ORIGIN) return json(request, { error: "origine non ammessa" }, 403);

    if (url.pathname === "/key" && request.method === "GET") {
      return json(request, { key: (await vapidKeys(env.DATA)).publicKey });
    }

    let body = {};
    if (request.method === "POST") {
      try {
        body = await request.json();
      } catch (error) {
        return json(request, { error: "richiesta non valida" }, 400);
      }
    }

    if (url.pathname === "/subscribe" && request.method === "POST") {
      const sub = body.subscription || {};
      let host = "";
      try {
        host = new URL(sub.endpoint).hostname;
      } catch (error) {
        host = "";
      }
      if (!PUSH_HOSTS.test(host) || !sub.keys || !sub.keys.p256dh || !sub.keys.auth) return json(request, { error: "iscrizione non valida" }, 400);
      const token = (await subscription(env, body.token)) ? body.token : b64u(crypto.getRandomValues(new Uint8Array(24)));
      await env.DATA.put("sub:" + token, JSON.stringify({ endpoint: sub.endpoint, keys: { p256dh: sub.keys.p256dh, auth: sub.keys.auth }, at: Date.now() }));
      return json(request, { token });
    }

    if (url.pathname === "/unsubscribe" && request.method === "POST") {
      if (await subscription(env, body.token)) {
        await env.DATA.delete("sub:" + body.token);
        const queue = await readQueue(env);
        await env.DATA.put("queue", JSON.stringify(queue.filter((item) => item.token !== body.token)));
      }
      return json(request, { ok: true });
    }

    if (url.pathname === "/schedule" && request.method === "POST") {
      const sub = await subscription(env, body.token);
      if (!sub) return json(request, { error: "dispositivo sconosciuto" }, 404);
      const now = Date.now();
      const items = (Array.isArray(body.items) ? body.items : [body]).map((item) => cleanItem(body.token, item, now)).filter(Boolean);
      const ids = new Set(items.map((item) => item.id));
      const queue = (await readQueue(env)).filter((item) => !(item.token === body.token && ids.has(item.id)));
      const mine = queue.filter((item) => item.token === body.token).length;
      if (mine + items.length > MAX_PENDING) return json(request, { error: "troppi avvisi in attesa" }, 429);
      await env.DATA.put("queue", JSON.stringify(queue.concat(items)));
      return json(request, { scheduled: items.length });
    }

    // DELETE /schedule/<id>?token=...   (un id che finisce con * toglie tutti quelli che cominciano cosi')
    if (url.pathname.startsWith("/schedule/") && request.method === "DELETE") {
      const token = url.searchParams.get("token");
      if (!(await subscription(env, token))) return json(request, { error: "dispositivo sconosciuto" }, 404);
      const id = decodeURIComponent(url.pathname.slice("/schedule/".length));
      const match = id.endsWith("*") ? (item) => item.id.startsWith(id.slice(0, -1)) : (item) => item.id === id;
      const queue = await readQueue(env);
      const rest = queue.filter((item) => !(item.token === token && match(item)));
      if (rest.length !== queue.length) await env.DATA.put("queue", JSON.stringify(rest));
      return json(request, { removed: queue.length - rest.length });
    }

    // Prova immediata dalle impostazioni.
    if (url.pathname === "/test" && request.method === "POST") {
      const sub = await subscription(env, body.token);
      if (!sub) return json(request, { error: "dispositivo sconosciuto" }, 404);
      const status = await sendPush(env.DATA, sub, { title: "Prova riuscita", body: "Le notifiche di Roma Mobility arrivano su questo telefono.", url: "/", tag: "prova" }, SUBJECT);
      if (status === 404 || status === 410) await env.DATA.delete("sub:" + body.token);
      return json(request, { status });
    }

    return json(request, { error: "non trovato" }, 404);
  },
};
