// Cloudflare Worker "roma-mobility-push" (il nome tecnico resta): notifiche vere (Web Push) per Rome Stop.
//
// L'app (romestop.netlify.app, aggiunta alla schermata Home) si iscrive e programma gli avvisi di un
// viaggio; ogni minuto un Cron Trigger spedisce quelli in scadenza. Le consegna Apple (o Google) anche a
// schermo spento e ad app chiusa, con l'icona di Rome Stop.
// Mentre il telefono dorme, gli avvisi legati a un mezzo si aggiornano col tempo reale di Transitous:
// se il bus e' in ritardo, anche "passa tra 3 minuti" arriva piu' tardi.
//
// KV (binding DATA):  vapid              chiavi VAPID (create qui la prima volta, mai nel repository)
//                     sub:<token>        iscrizione di un dispositivo {endpoint, keys}
//                     queue              avvisi in attesa [{token, id, at, title, body, url, live?}]
//                     rules              avvisi fissi delle fermate preferite [{token, id, stops, lines, lead, days, from, to, title, body}]
//                     ra:<regola>:<corsa>:<minuto>   "gia' avvisato" (1 ora), per non mandare due volte lo stesso avviso
//                     crowd:<corsa>      segnalazioni anonime "quanto e' pieno" [{l, at, w}], 1 ora
//
// Oltre alle notifiche, il Worker fa da ponte per i dati aperti di Roma Servizi per la Mobilita' che il browser non
// puo' leggere (niente CORS, formato protobuf): GET /occupancy (quanto sono pieni i mezzi, dal feed dei veicoli) e
// GET /alerts (avvisi di servizio attivi). Le segnalazioni degli utenti (GET/POST /crowd) sono anonime: si tiene solo
// un'impronta casuale del dispositivo per non contare due volte la stessa persona.
import { sendPush, vapidKeys, b64u } from "./webpush.js";
import { parseOccupancy, parseAlerts } from "./gtfsrt.js";

const ORIGIN = "https://romestop.netlify.app";
const SUBJECT = "https://github.com/pietrosaviotti/rome-stop";
const TRANSITOUS = "https://api.transitous.org/api/v5/stoptimes";
const MAX_PENDING = 40; // avvisi in attesa per dispositivo
const MAX_TITLE = 80;
const MAX_BODY = 240;
const MAX_AHEAD = 3 * 24 * 3600 * 1000; // al massimo tre giorni avanti
const MOBILITA = "https://romamobilita.it/wp-content/uploads/shared/";
const TRIP_ID = /^[\w#.:-]{1,64}$/;
const CROWD_FRESH_MS = 45 * 60000;
const MAX_RULES_PER_DEVICE = 8;
const MAX_RULE_FETCHES = 40; // richieste a Transitous per ogni minuto (limite delle richieste di un Worker: 50)
const MAX_WRITES_PER_DAY = 600; // la quota gratuita di KV e' 1000 scritture al giorno, divise con le notifiche
const memo = new Map();
const writes = { day: "", n: 0 };
const PUSH_HOSTS = /(^|\.)(push\.apple\.com|fcm\.googleapis\.com|push\.services\.mozilla\.com|notify\.windows\.com)$/;

function cors(request) {
  return request.headers.get("Origin") === ORIGIN
    ? { "Access-Control-Allow-Origin": ORIGIN, "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS", "Access-Control-Allow-Headers": "Content-Type", "Access-Control-Max-Age": "86400", Vary: "Origin" }
    : { Vary: "Origin" };
}

function json(request, data, status = 200, maxAge = 0) {
  return new Response(JSON.stringify(data), { status, headers: { ...cors(request), "Content-Type": "application/json", "Cache-Control": maxAge ? "public, max-age=" + maxAge : "no-store" } });
}

// Un feed di Roma Mobilita': si scarica al massimo ogni "ttl" millisecondi, anche con molti utenti insieme.
async function cached(name, ttl, build) {
  const known = memo.get(name);
  if (known && Date.now() - known.at < ttl) return known.body;
  const body = await build();
  memo.set(name, { at: Date.now(), body });
  return body;
}

async function mobilita(file) {
  const response = await fetch(MOBILITA + file, { headers: { "User-Agent": "RomaMobility (" + SUBJECT + ")" } });
  if (!response.ok) throw new Error("Roma Mobilita' " + response.status);
  return new Uint8Array(await response.arrayBuffer());
}

function crowdSummary(list, now) {
  const fresh = (list || []).filter((entry) => now - entry.at < CROWD_FRESH_MS);
  if (!fresh.length) return null;
  return { l: Math.round(fresh.reduce((sum, entry) => sum + entry.l, 0) / fresh.length), n: fresh.length };
}

async function fingerprint(id) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("roma-mobility:" + id));
  return b64u(digest).slice(0, 12);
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
      const params = new URLSearchParams({ stopId: item.live.stopId, time: new Date(item.live.eventAt - 10 * 60000).toISOString(), n: "80", both: "true" });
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

// ---- Avvisi fissi sulle fermate preferite ----
// Una regola dice: "da questa fermata, per queste linee, avvisami N minuti prima, in questi giorni e a queste ore".
// Ogni minuto il Worker guarda le partenze (Transitous, con il tempo reale) e manda l'avviso quando manca il tempo scelto.

async function readRules(env) {
  return JSON.parse((await env.DATA.get("rules")) || "[]");
}

function cleanRule(token, rule) {
  if (!rule || !/^[\w-]{3,40}$/.test(String(rule.id || ""))) return null;
  const stops = (Array.isArray(rule.stops) ? rule.stops : []).map((id) => clip(id, 120)).filter((id) => /^[\w.:#-]{3,120}$/.test(id)).slice(0, 3);
  if (!stops.length) return null;
  const time = (value, fallback) => (/^([01]\d|2[0-3]):[0-5]\d$/.test(String(value)) ? String(value) : fallback);
  return {
    token,
    id: String(rule.id),
    stops,
    lines: (Array.isArray(rule.lines) ? rule.lines : []).map((line) => clip(line, 12).trim().toUpperCase()).filter(Boolean).slice(0, 20),
    lead: [2, 3, 5, 10, 15].includes(Number(rule.lead)) ? Number(rule.lead) : 5,
    days: rule.days === "feriali" ? "feriali" : "tutti",
    from: time(rule.from, "07:00"),
    to: time(rule.to, "09:00"),
    // Testi gia' tradotti dall'app, con {line}, {min}, {stop} e {dest} da riempire.
    title: clip(rule.title || "Linea {line} passa tra {min} min", MAX_TITLE),
    body: clip(rule.body || "Alla fermata {stop}, direzione {dest}.", MAX_BODY),
    stopName: clip(rule.stopName, 60),
  };
}

// Giorno della settimana (0 = lunedi') e minuti dall'inizio della giornata, a Roma.
function romeClock(ms) {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Rome", weekday: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date(ms));
  const get = (type) => parts.find((part) => part.type === type).value;
  return { dow: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].indexOf(get("weekday")), minutes: Number(get("hour")) * 60 + Number(get("minute")) };
}

const toMinutes = (hhmm) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3));

// La partenza ("departureMs") cade nei giorni e nelle ore scelti?
function ruleApplies(rule, departureMs) {
  const clock = romeClock(departureMs);
  if (rule.days === "feriali" && clock.dow > 4) return false;
  const from = toMinutes(rule.from);
  const to = toMinutes(rule.to);
  return from <= to ? clock.minutes >= from && clock.minutes <= to : clock.minutes >= from || clock.minutes <= to;
}

const fill = (text, values) => text.replace(/\{(line|min|stop|dest)\}/g, (_, key) => values[key]);

async function evaluateRules(env, now) {
  const rules = await readRules(env);
  if (!rules.length) return { checked: 0, sent: 0 };
  // Nel giro di questo minuto interessano solo le regole che hanno un'ora valida entro il loro anticipo.
  const live = rules.filter((rule) => ruleApplies(rule, now + rule.lead * 60000));
  const jobs = [];
  for (const rule of live) for (const stopId of rule.stops) if (jobs.length < MAX_RULE_FETCHES) jobs.push({ rule, stopId });
  const gone = new Set();
  let sent = 0;
  await Promise.all(jobs.map(async ({ rule, stopId }) => {
    try {
      const params = new URLSearchParams({ stopId, time: new Date(now).toISOString(), n: "14" });
      const response = await fetch(TRANSITOUS + "?" + params, { headers: { "User-Agent": "RomeStop push (" + SUBJECT + ")" } });
      if (!response.ok) return;
      const data = await response.json();
      for (const stopTime of data.stopTimes || []) {
        if (stopTime.cancelled || stopTime.tripCancelled) continue;
        const dep = Date.parse((stopTime.place && (stopTime.place.departure || stopTime.place.arrival)) || "");
        if (!Number.isFinite(dep)) continue;
        const line = String(stopTime.routeShortName || stopTime.displayName || "").trim();
        if (rule.lines.length && !rule.lines.includes(line.toUpperCase())) continue;
        const delta = dep - now;
        // Una finestra di un minuto e mezzo attorno al momento giusto: il Worker gira ogni minuto, quindi lo prende una volta sola.
        if (delta > rule.lead * 60000 + 15000 || delta <= rule.lead * 60000 - 75000) continue;
        if (!ruleApplies(rule, dep)) continue;
        const key = "ra:" + rule.id + ":" + String(stopTime.tripId).slice(-40) + ":" + Math.floor(dep / 60000);
        if (await env.DATA.get(key)) continue;
        const sub = await subscription(env, rule.token);
        if (!sub) { gone.add(rule.token); return; }
        const values = { line: line || "-", min: String(Math.max(1, Math.round(delta / 60000))), stop: rule.stopName || "la tua fermata", dest: clip(stopTime.headsign || (stopTime.tripTo && stopTime.tripTo.name) || "", 50) || "-" };
        const status = await sendPush(env.DATA, sub, { title: fill(rule.title, values), body: fill(rule.body, values), url: "/", tag: "ra-" + rule.id }, SUBJECT);
        if (status === 404 || status === 410) { gone.add(rule.token); return; }
        if (status >= 200 && status < 300) {
          sent += 1;
          await env.DATA.put(key, "1", { expirationTtl: 3600 });
        }
      }
    } catch (error) {
      // Nessuna risposta: si riprova fra un minuto.
    }
  }));
  if (gone.size) {
    for (const token of gone) await env.DATA.delete("sub:" + token);
    await env.DATA.put("rules", JSON.stringify(rules.filter((rule) => !gone.has(rule.token))));
  }
  return { checked: jobs.length, sent };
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

export { evaluateRules, ruleApplies, cleanRule };

export default {
  async scheduled(event, env, ctx) {
    ctx.waitUntil(Promise.all([deliver(env, Date.now()), evaluateRules(env, Date.now())]));
  },

  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors(request) });
    // Scrivono solo le pagine di Rome Stop (e gli strumenti di prova che lo dichiarano).
    if (request.method !== "GET" && request.headers.get("Origin") !== ORIGIN) return json(request, { error: "origine non ammessa" }, 403);

    if (url.pathname === "/key" && request.method === "GET") {
      return json(request, { key: (await vapidKeys(env.DATA)).publicKey });
    }

    // ---- dati aperti di Roma Mobilita' (sola lettura) ----
    if (url.pathname === "/occupancy" && request.method === "GET") {
      try {
        const data = await cached("occupancy", 20000, async () => parseOccupancy(await mobilita("rome_rtgtfs_vehicle_positions_feed.pb")));
        return json(request, data, 200, 20);
      } catch (error) {
        return json(request, { error: "dati non disponibili" }, 502);
      }
    }
    if (url.pathname === "/alerts" && request.method === "GET") {
      try {
        const data = await cached("alerts", 300000, async () => parseAlerts(await mobilita("rome_rtgtfs_service_alerts_feed.pb")));
        return json(request, data, 200, 120);
      } catch (error) {
        return json(request, { error: "dati non disponibili" }, 502);
      }
    }
    // Segnalazioni degli utenti per le corse senza dato ufficiale: GET /crowd?trips=a,b,c (al massimo 12).
    if (url.pathname === "/crowd" && request.method === "GET") {
      const ids = String(url.searchParams.get("trips") || "").split(",").filter((id) => TRIP_ID.test(id)).slice(0, 12);
      const now = Date.now();
      const out = {};
      await Promise.all(ids.map(async (id) => {
        const summary = crowdSummary(JSON.parse((await env.DATA.get("crowd:" + id)) || "[]"), now);
        if (summary) out[id] = summary;
      }));
      return json(request, out, 200, 15);
    }

    let body = {};
    if (request.method === "POST") {
      try {
        body = await request.json();
      } catch (error) {
        return json(request, { error: "richiesta non valida" }, 400);
      }
    }

    // POST /crowd { trip, level 1-4, id }: un'indicazione anonima su una corsa (1 posti liberi, 3 solo in piedi, 4 pieno).
    if (url.pathname === "/crowd" && request.method === "POST") {
      const level = Number(body.level);
      if (!TRIP_ID.test(String(body.trip || "")) || ![1, 2, 3, 4].includes(level) || !/^[\w-]{8,64}$/.test(String(body.id || ""))) {
        return json(request, { error: "segnalazione non valida" }, 400);
      }
      const day = new Date().toISOString().slice(0, 10);
      if (writes.day !== day) {
        writes.day = day;
        writes.n = 0;
      }
      if (writes.n >= MAX_WRITES_PER_DAY) return json(request, { error: "troppe segnalazioni oggi" }, 429);
      writes.n += 1;
      const now = Date.now();
      const who = await fingerprint(body.id);
      const key = "crowd:" + body.trip;
      const list = JSON.parse((await env.DATA.get(key)) || "[]").filter((entry) => now - entry.at < CROWD_FRESH_MS && entry.w !== who);
      list.push({ l: level, at: now, w: who });
      await env.DATA.put(key, JSON.stringify(list.slice(-20)), { expirationTtl: 3600 });
      return json(request, crowdSummary(list, now));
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
        const rules = await readRules(env);
        await env.DATA.put("rules", JSON.stringify(rules.filter((rule) => rule.token !== body.token)));
      }
      return json(request, { ok: true });
    }

    // POST /rules {token, rule}: crea o sostituisce un avviso fisso. GET /rules?token=  elenco. DELETE /rules/<id>?token=
    if (url.pathname === "/rules" && request.method === "POST") {
      const sub = await subscription(env, body.token);
      if (!sub) return json(request, { error: "dispositivo sconosciuto" }, 404);
      const rule = cleanRule(body.token, body.rule);
      if (!rule) return json(request, { error: "regola non valida" }, 400);
      const rules = (await readRules(env)).filter((old) => !(old.token === body.token && old.id === rule.id));
      if (rules.filter((old) => old.token === body.token).length >= MAX_RULES_PER_DEVICE) return json(request, { error: "troppi avvisi fissi" }, 429);
      await env.DATA.put("rules", JSON.stringify(rules.concat(rule)));
      return json(request, { saved: rule.id });
    }
    if (url.pathname === "/rules" && request.method === "GET") {
      const token = url.searchParams.get("token");
      if (!(await subscription(env, token))) return json(request, { error: "dispositivo sconosciuto" }, 404);
      return json(request, { rules: (await readRules(env)).filter((rule) => rule.token === token).map(({ token: _t, ...rest }) => rest) });
    }
    if (url.pathname.startsWith("/rules/") && request.method === "DELETE") {
      const token = url.searchParams.get("token");
      if (!(await subscription(env, token))) return json(request, { error: "dispositivo sconosciuto" }, 404);
      const id = decodeURIComponent(url.pathname.slice("/rules/".length));
      const rules = await readRules(env);
      const rest = rules.filter((rule) => !(rule.token === token && rule.id === id));
      if (rest.length !== rules.length) await env.DATA.put("rules", JSON.stringify(rest));
      return json(request, { removed: rules.length - rest.length });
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
      const status = await sendPush(env.DATA, sub, { title: "Prova riuscita", body: "Le notifiche di Rome Stop arrivano su questo telefono.", url: "/", tag: "prova" }, SUBJECT);
      if (status === 404 || status === 410) await env.DATA.delete("sub:" + body.token);
      return json(request, { status });
    }

    return json(request, { error: "non trovato" }, 404);
  },
};
