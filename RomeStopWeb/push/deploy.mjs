// Pubblica il Worker delle notifiche su Cloudflare con le API ufficiali (senza wrangler).
// Uso: CLOUDFLARE_API_TOKEN=... CLOUDFLARE_ACCOUNT_ID=... node push/deploy.mjs
// Il token non e' mai salvato nel progetto: arriva solo dalle variabili d'ambiente.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const NAME = "roma-mobility-push";
const KV_TITLE = "roma-mobility-push";
const CRON = "* * * * *"; // ogni minuto: spedisce gli avvisi in scadenza
const token = process.env.CLOUDFLARE_API_TOKEN;
const account = process.env.CLOUDFLARE_ACCOUNT_ID;
if (!token || !account) throw new Error("servono CLOUDFLARE_API_TOKEN e CLOUDFLARE_ACCOUNT_ID");
const API = "https://api.cloudflare.com/client/v4/accounts/" + account;
const here = (file) => readFileSync(fileURLToPath(new URL(file, import.meta.url)), "utf8");

async function cf(method, path, body, isForm = false) {
  const response = await fetch(API + path, {
    method,
    headers: { Authorization: "Bearer " + token, ...(body && !isForm ? { "Content-Type": "application/json" } : {}) },
    body: body ? (isForm ? body : JSON.stringify(body)) : undefined,
  });
  const data = await response.json();
  if (!data.success) throw new Error(method + " " + path + ": " + JSON.stringify(data.errors));
  return data.result;
}

const spaces = await cf("GET", "/storage/kv/namespaces?per_page=100");
const kv = spaces.find((ns) => ns.title === KV_TITLE) || (await cf("POST", "/storage/kv/namespaces", { title: KV_TITLE }));
console.log("KV", kv.title);

const form = new FormData();
form.append("metadata", new Blob([JSON.stringify({
  main_module: "worker.js",
  compatibility_date: "2026-10-01",
  bindings: [{ type: "kv_namespace", name: "DATA", namespace_id: kv.id }],
})], { type: "application/json" }));
form.append("worker.js", new Blob([here("./worker.js")], { type: "application/javascript+module" }), "worker.js");
form.append("webpush.js", new Blob([here("./webpush.js")], { type: "application/javascript+module" }), "webpush.js");
form.append("gtfsrt.js", new Blob([here("./gtfsrt.js")], { type: "application/javascript+module" }), "gtfsrt.js");
await cf("PUT", "/workers/scripts/" + NAME, form, true);
console.log("Worker caricato");

await cf("PUT", "/workers/scripts/" + NAME + "/schedules", [{ cron: CRON }]);
console.log("Controllo ogni minuto attivo");

await cf("POST", "/workers/scripts/" + NAME + "/subdomain", { enabled: true, previews_enabled: false });
const sub = await cf("GET", "/workers/subdomain");
console.log("Indirizzo https://" + NAME + "." + sub.subdomain + ".workers.dev");
