// Web Push standard, con le sole funzioni crittografiche del Worker (niente librerie):
// chiavi VAPID (RFC 8292) e cifratura aes128gcm (RFC 8291). Ripreso dal Worker di Northstar
// (TradingBot/src/bot/dashboard/worker.js); la cifratura coincide byte per byte con l'esempio
// dell'RFC 8291, appendice A (vedi push/test-rfc8291.mjs).

export const enc = (text) => new TextEncoder().encode(text);
export const b64u = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
export const unb64u = (text) => Uint8Array.from(atob(text.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (text.length % 4)) % 4)), (c) => c.charCodeAt(0));

export function concat(...parts) {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let offset = 0;
  for (const p of parts) {
    out.set(p, offset);
    offset += p.length;
  }
  return out;
}

// Le chiavi VAPID le crea il Worker la prima volta e le tiene in KV: nessun segreto nel repository.
export async function vapidKeys(store) {
  const saved = await store.get("vapid");
  if (saved) {
    const { publicKey, privateJwk } = JSON.parse(saved);
    const key = await crypto.subtle.importKey("jwk", privateJwk, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
    return { publicKey, key };
  }
  const pair = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
  const publicKey = b64u(await crypto.subtle.exportKey("raw", pair.publicKey));
  const privateJwk = await crypto.subtle.exportKey("jwk", pair.privateKey);
  await store.put("vapid", JSON.stringify({ publicKey, privateJwk }));
  return { publicKey, key: pair.privateKey };
}

export async function vapidHeader(store, endpoint, subject) {
  const { publicKey, key } = await vapidKeys(store);
  const header = b64u(enc(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  const claims = b64u(enc(JSON.stringify({ aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: subject })));
  const signature = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, enc(`${header}.${claims}`));
  return `vapid t=${header}.${claims}.${b64u(signature)}, k=${publicKey}`;
}

export async function hkdf(salt, ikm, info, length) {
  const key = await crypto.subtle.importKey("raw", ikm, "HKDF", false, ["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt, info }, key, length * 8));
}

// `fixed` serve solo al test: chiave del server e salt dell'esempio dell'RFC al posto di quelli casuali.
export async function encryptPayload(subscription, payload, fixed = null) {
  const clientKey = unb64u(subscription.keys.p256dh);
  const auth = unb64u(subscription.keys.auth);
  const local = fixed ? fixed.keyPair : await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
  const serverKey = new Uint8Array(await crypto.subtle.exportKey("raw", local.publicKey));
  const peer = await crypto.subtle.importKey("raw", clientKey, { name: "ECDH", namedCurve: "P-256" }, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: peer }, local.privateKey, 256));
  const ikm = await hkdf(auth, shared, concat(enc("WebPush: info\0"), clientKey, serverKey), 32);
  const salt = fixed ? fixed.salt : crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(salt, ikm, enc("Content-Encoding: aes128gcm\0"), 16);
  const nonce = await hkdf(salt, ikm, enc("Content-Encoding: nonce\0"), 12);
  const aes = await crypto.subtle.importKey("raw", cek, "AES-GCM", false, ["encrypt"]);
  const cipher = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce }, aes, concat(payload, new Uint8Array([2]))));
  const header = new Uint8Array(21 + serverKey.length);
  header.set(salt, 0);
  new DataView(header.buffer).setUint32(16, 4096);
  header[20] = serverKey.length;
  header.set(serverKey, 21);
  return concat(header, cipher);
}

// Una notifica a un dispositivo. Restituisce lo stato HTTP del servizio push (201 = consegnata ad Apple/Google).
export async function sendPush(store, subscription, message, subject) {
  const body = await encryptPayload(subscription, enc(JSON.stringify(message)));
  const response = await fetch(subscription.endpoint, {
    method: "POST",
    body,
    headers: {
      Authorization: await vapidHeader(store, subscription.endpoint, subject),
      "Content-Encoding": "aes128gcm",
      "Content-Type": "application/octet-stream",
      TTL: "3600",
      Urgency: "high",
    },
  });
  return response.status;
}
