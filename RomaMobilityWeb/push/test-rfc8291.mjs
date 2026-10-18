// Verifica della cifratura con l'esempio dell'RFC 8291 (sezione 5 e appendice A).
// Uso: node push/test-rfc8291.mjs   (dalla cartella RomaMobilityWeb)
import { encryptPayload, unb64u, b64u, enc, concat } from "./webpush.js";

const asPublic = "BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8";
const asPrivate = "yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw";
const uaPublic = "BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4";
const authSecret = "BTBZMqHH6r4Tts7J_aSIgg";
const salt = "DGv6ra1nlYgDCS1FRnbzlw";
const plaintext = "When I grow up, I want to be a watermelon";
// Header di 86 byte e testo cifrato dell'appendice A (scritti a parte nell'RFC: si uniscono come byte).
const header = "DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8";
const cipher = "8pfeW0KbunFT06SuDKoJH9Ql87S1QUrdirN6GcG7sFz1y1sqLgVi1VhjVkHsUoEsbI_0LpXMuGvnzQ";

const pub = unb64u(asPublic);
const jwk = { kty: "EC", crv: "P-256", d: asPrivate, x: b64u(pub.slice(1, 33)), y: b64u(pub.slice(33, 65)), ext: true };
const keyPair = {
  privateKey: await crypto.subtle.importKey("jwk", jwk, { name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]),
  publicKey: await crypto.subtle.importKey("raw", pub, { name: "ECDH", namedCurve: "P-256" }, true, []),
};
const body = await encryptPayload({ keys: { p256dh: uaPublic, auth: authSecret } }, enc(plaintext), { keyPair, salt: unb64u(salt) });
const got = b64u(body);
const expectedBytes = concat(unb64u(header), unb64u(cipher));
console.log("lunghezza", body.length, "attesa", expectedBytes.length);
console.log(got === b64u(expectedBytes) ? "OK: uguale byte per byte all'esempio dell'RFC 8291" : "DIVERSO:\n" + got);
process.exitCode = got === b64u(expectedBytes) ? 0 : 1;
