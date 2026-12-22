// Prova degli avvisi fissi sulle fermate preferite: KV finto in memoria, servizio push e Transitous simulati.
// Uso: node push/test-rules.mjs   (dalla cartella RomaMobilityWeb)
import worker, { evaluateRules, ruleApplies, cleanRule } from "./worker.js";
import { b64u, hkdf, concat, enc } from "./webpush.js";

const store = new Map();
const env = { DATA: { get: async (k) => store.get(k) ?? null, put: async (k, v) => store.set(k, v), delete: async (k) => store.delete(k) } };
const ORIGIN = "https://romestop.netlify.app";
const ok = (cond, label) => { console.log((cond ? "ok   " : "NO   ") + label); if (!cond) process.exitCode = 1; };

const ua = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
const uaPublic = new Uint8Array(await crypto.subtle.exportKey("raw", ua.publicKey));
const auth = crypto.getRandomValues(new Uint8Array(16));
const subscription = { endpoint: "https://web.push.apple.com/Rules123", keys: { p256dh: b64u(uaPublic), auth: b64u(auth) } };

async function decrypt(body) {
  const salt = body.slice(0, 16);
  const keyLen = body[20];
  const serverKey = body.slice(21, 21 + keyLen);
  const peer = await crypto.subtle.importKey("raw", serverKey, { name: "ECDH", namedCurve: "P-256" }, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: peer }, ua.privateKey, 256));
  const ikm = await hkdf(auth, shared, concat(enc("WebPush: info\0"), uaPublic, serverKey), 32);
  const cek = await hkdf(salt, ikm, enc("Content-Encoding: aes128gcm\0"), 16);
  const nonce = await hkdf(salt, ikm, enc("Content-Encoding: nonce\0"), 12);
  const aes = await crypto.subtle.importKey("raw", cek, "AES-GCM", false, ["decrypt"]);
  const plain = new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: nonce }, aes, body.slice(21 + keyLen)));
  return JSON.parse(new TextDecoder().decode(plain.slice(0, plain.lastIndexOf(2))));
}

const pushed = [];
let departures = []; // [{ tripId, line, headsign, atMs }]
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, init = {}) => {
  url = String(url);
  if (url.startsWith("https://web.push.apple.com")) {
    pushed.push(await decrypt(new Uint8Array(init.body)));
    return new Response(null, { status: 201 });
  }
  if (url.startsWith("https://api.transitous.org")) {
    return new Response(JSON.stringify({ stopTimes: departures.map((d) => ({ tripId: d.tripId, routeShortName: d.line, headsign: d.headsign, place: { departure: new Date(d.atMs).toISOString() } })) }));
  }
  return realFetch(url, init);
};

const call = async (method, path, body) => {
  const response = await worker.fetch(new Request("https://push.example" + path, { method, headers: { Origin: ORIGIN, "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined }), env);
  return { status: response.status, data: await response.json() };
};

const sub = await call("POST", "/subscribe", { subscription });
const token = sub.data.token;

// Lunedi 21 dicembre 2026, 07:50 a Roma (06:50 UTC): ora e giorno "feriale".
const monday = Date.parse("2026-12-21T06:50:00Z");
const sunday = Date.parse("2026-12-20T06:50:00Z");

ok(cleanRule(token, { id: "x" }) === null, "regola senza fermata rifiutata");
ok(cleanRule(token, { id: "a b", stops: ["it-Lazio-Rome_1"] }) === null, "id con spazi rifiutato");
const clean = cleanRule(token, { id: "r-1", stops: ["it-Lazio-Rome_70240", "inventata!!"], lines: ["64", " h "], lead: 7, days: "boh", from: "25:99", to: "09:30" });
ok(clean && clean.stops.length === 1 && clean.lead === 5 && clean.days === "tutti" && clean.from === "07:00" && clean.to === "09:30" && clean.lines.join() === "64,H", "regola ripulita: fermata sbagliata tolta, anticipo, giorni e ora con valori sicuri");

const rule = { id: "r-1", stops: ["it-Lazio-Rome_70240"], lines: ["64"], lead: 5, days: "feriali", from: "07:00", to: "09:00", title: "Linea {line} passa tra {min} min", body: "Alla fermata {stop}, direzione {dest}.", stopName: "Termini" };
ok(ruleApplies(cleanRule(token, rule), monday), "lunedi alle 7:50: la regola vale");
ok(!ruleApplies(cleanRule(token, rule), sunday), "domenica: una regola 'feriali' non vale");
ok(!ruleApplies(cleanRule(token, rule), Date.parse("2026-12-21T12:30:00Z")), "alle 13:30: fuori fascia");

const saved = await call("POST", "/rules", { token, rule });
ok(saved.status === 200 && saved.data.saved === "r-1", "POST /rules: salvata");
ok((await call("POST", "/rules", { token: "inventato_inventato_inv", rule })).status === 404, "dispositivo sconosciuto rifiutato");
const listed = await call("GET", "/rules?token=" + token);
ok(listed.data.rules.length === 1 && listed.data.rules[0].token === undefined, "GET /rules: elenco senza il token");

// Alle 7:50 un bus 64 parte alle 7:55 (fra 5 minuti), un 170 fra 5 minuti, un 64 fra 12 minuti.
departures = [
  { tripId: "A", line: "64", headsign: "Vaticano", atMs: monday + 5 * 60000 },
  { tripId: "B", line: "170", headsign: "Termini", atMs: monday + 5 * 60000 },
  { tripId: "C", line: "64", headsign: "Vaticano", atMs: monday + 12 * 60000 },
];
const first = await evaluateRules(env, monday);
ok(first.sent === 1 && pushed.length === 1, "il 64 fra 5 minuti arriva; il 170 (altra linea) e il 64 fra 12 minuti no");
ok(pushed[0].title === "Linea 64 passa tra 5 min" && pushed[0].body === "Alla fermata Termini, direzione Vaticano.", "testi riempiti con linea, minuti, fermata e destinazione");
const again = await evaluateRules(env, monday + 20000);
ok(again.sent === 0 && pushed.length === 1, "lo stesso mezzo non avvisa due volte");
const sundayRun = await evaluateRules(env, sunday);
ok(sundayRun.checked === 0 && pushed.length === 1, "di domenica la regola 'feriali' non interroga nemmeno Transitous");

const removed = await call("DELETE", "/rules/r-1?token=" + token);
ok(removed.data.removed === 1 && (await call("GET", "/rules?token=" + token)).data.rules.length === 0, "DELETE /rules: tolta");

// Un massimo di regole per telefono.
for (let i = 0; i < 8; i += 1) await call("POST", "/rules", { token, rule: { ...rule, id: "m-" + i } });
ok((await call("POST", "/rules", { token, rule: { ...rule, id: "m-9" } })).status === 429, "oltre 8 avvisi fissi per telefono: rifiutato");

// Togliendo il dispositivo spariscono anche le regole.
await call("POST", "/unsubscribe", { token });
ok(JSON.parse(store.get("rules") || "[]").length === 0, "disiscrizione: le regole del telefono spariscono");
