// Prova del Worker in locale: KV finto in memoria, servizio push e Transitous simulati.
// Uso: node push/test-worker.mjs   (dalla cartella RomaMobilityWeb)
import worker from "./worker.js";
import { unb64u, b64u, hkdf, concat, enc } from "./webpush.js";

const store = new Map();
const env = { DATA: { get: async (k) => store.get(k) ?? null, put: async (k, v) => store.set(k, v), delete: async (k) => store.delete(k) } };
const ORIGIN = "https://romamobility.netlify.app";
const ok = (cond, label) => { console.log((cond ? "ok   " : "NO   ") + label); if (!cond) process.exitCode = 1; };

// Un "telefono" finto: chiavi vere, cosi' si puo' decifrare quello che arriva.
const ua = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
const uaPublic = new Uint8Array(await crypto.subtle.exportKey("raw", ua.publicKey));
const auth = crypto.getRandomValues(new Uint8Array(16));
const subscription = { endpoint: "https://web.push.apple.com/QAbc123", keys: { p256dh: b64u(uaPublic), auth: b64u(auth) } };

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
let pushStatus = 201;
let liveShift = 0; // ritardo simulato del mezzo in Transitous
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, init = {}) => {
  url = String(url);
  if (url.startsWith("https://web.push.apple.com")) {
    pushed.push({ auth: init.headers.Authorization, message: await decrypt(new Uint8Array(init.body)) });
    return new Response(null, { status: pushStatus });
  }
  if (url.startsWith("https://api.transitous.org")) {
    const eventAt = Date.parse(new URL(url).searchParams.get("time")) + 10 * 60000;
    return new Response(JSON.stringify({ stopTimes: [{ tripId: "T1", place: { departure: new Date(eventAt + liveShift).toISOString() } }] }));
  }
  return realFetch(url, init);
};

const call = (method, path, body, origin = ORIGIN) =>
  worker.fetch(new Request("https://push.example" + path, { method, headers: { Origin: origin, "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined }), env).then(async (r) => ({ status: r.status, cors: r.headers.get("Access-Control-Allow-Origin"), data: await r.json() }));

const key = await call("GET", "/key");
ok(key.status === 200 && unb64u(key.data.key).length === 65 && key.cors === ORIGIN, "GET /key: chiave VAPID pubblica, CORS solo per il sito");
ok((await call("POST", "/subscribe", { subscription }, "https://altro.sito")).status === 403, "altra origine rifiutata");
ok((await call("POST", "/subscribe", { subscription: { ...subscription, endpoint: "https://malevolo.example/x" } })).status === 400, "servizio push sconosciuto rifiutato");
const sub = await call("POST", "/subscribe", { subscription });
const token = sub.data.token;
ok(sub.status === 200 && /^[A-Za-z0-9_-]{32}$/.test(token), "POST /subscribe: token casuale");

const now = Date.now();
const sched = await call("POST", "/schedule", { token, items: [
  { id: "viaggio1-0", at: now - 1000, title: "Il bus 64 passa tra 3 minuti", body: "Alla fermata Venezia.", url: "/" },
  { id: "viaggio1-1", at: now + 10 * 60000, title: "Scendi ora", body: "Termini.", url: "/" },
  { id: "viaggio1-2", at: now + 5 * 60000, title: "Live", body: "x", live: { stopId: "S1", tripId: "T1", event: "dep", eventAt: now + 8 * 60000 } },
  { id: "x", at: now + 999 * 24 * 3600000, title: "troppo avanti" },
] });
ok(sched.status === 200 && sched.data.scheduled === 3, "POST /schedule: 3 accettati, quello fra 999 giorni scartato");
ok((await call("POST", "/schedule", { token: "inventato_inventato_inv", items: [] })).status === 404, "token sconosciuto rifiutato");

// Cron: parte quello gia' scaduto; quello "live" viene spostato di +4 minuti dal tempo reale.
liveShift = 4 * 60000;
await worker.scheduled({}, env, { waitUntil: (p) => p });
await new Promise((r) => setTimeout(r, 50));
let queue = JSON.parse(store.get("queue"));
ok(pushed.length === 1 && pushed[0].message.title === "Il bus 64 passa tra 3 minuti", "cron: inviato l'avviso scaduto, testo decifrato correttamente");
ok(/^vapid t=[\w-]+\.[\w-]+\.[\w-]+, k=[\w-]+$/.test(pushed[0].auth), "intestazione VAPID presente");
const liveItem = queue.find((i) => i.id === "viaggio1-2");
ok(queue.length === 2 && Math.abs(liveItem.at - (now + 9 * 60000)) < 1000, "tempo reale: avviso spostato da +5 a +9 minuti");

const del = await call("DELETE", "/schedule/viaggio1-*?token=" + token);
queue = JSON.parse(store.get("queue"));
ok(del.data.removed === 2 && queue.length === 0, "DELETE /schedule/viaggio1-*: cancellati quelli del viaggio");

// Iscrizione scaduta (410): al prossimo invio il dispositivo viene tolto.
await call("POST", "/schedule", { token, items: [{ id: "y", at: now, title: "Prova", body: "" }] });
pushStatus = 410;
await worker.scheduled({}, env, { waitUntil: (p) => p });
await new Promise((r) => setTimeout(r, 50));
ok(!store.has("sub:" + token), "risposta 410: iscrizione rimossa");

const sub2 = await call("POST", "/subscribe", { subscription });
pushStatus = 201;
const t = await call("POST", "/test", { token: sub2.data.token });
ok(t.data.status === 201 && pushed.at(-1).message.title === "Prova riuscita", "POST /test: prova immediata");
await call("POST", "/unsubscribe", { token: sub2.data.token });
ok(!store.has("sub:" + sub2.data.token), "POST /unsubscribe: iscrizione tolta");
