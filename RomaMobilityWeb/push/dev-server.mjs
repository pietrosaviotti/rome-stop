// Il Worker in locale, per provare l'app senza pubblicarlo: node push/dev-server.mjs  (porta 8787, KV in memoria).
// Poi, nella console dell'app:  localStorage.setItem("roma-mobility-web/push-url", JSON.stringify("http://localhost:8787"))
// Solo per le prove: finge l'origine del sito e risponde a qualunque origine.
import http from "node:http";
import worker from "./worker.js";

const store = new Map();
const env = { DATA: { get: async (k) => store.get(k) ?? null, put: async (k, v) => store.set(k, v), delete: async (k) => store.delete(k) } };

http.createServer(async (req, res) => {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const headers = new Headers();
  for (const [key, value] of Object.entries(req.headers)) if (typeof value === "string") headers.set(key, value);
  headers.set("origin", "https://romamobility.netlify.app");
  const body = ["GET", "HEAD"].includes(req.method) ? undefined : Buffer.concat(chunks);
  const response = await worker.fetch(new Request("http://localhost:8787" + req.url, { method: req.method, headers, body }), env);
  const out = {};
  response.headers.forEach((value, key) => (out[key] = value));
  out["access-control-allow-origin"] = "*";
  out["access-control-allow-headers"] = "Content-Type";
  out["access-control-allow-methods"] = "GET, POST, DELETE, OPTIONS";
  res.writeHead(response.status, out);
  res.end(Buffer.from(await response.arrayBuffer()));
}).listen(8787, () => console.log("Worker in locale su http://localhost:8787"));
