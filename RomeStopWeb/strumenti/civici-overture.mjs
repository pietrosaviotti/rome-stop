// Numeri civici di Roma dai dati ANNCSU (CC BY 4.0) come li distribuisce Overture Maps.
// Uso:  node strumenti/civici-overture.mjs <addresses.jsonl> <cartella di uscita>
// Il file si scarica con strumenti/overture-scarica.mjs. Stesso formato di strumenti/civici-anncsu.mjs:
//  vie.json            [[nome, file, lat*1e5, lon*1e5], ...]  una riga per via, in ordine alfabetico
//  civici-NN.json      { "VIA ANAPO": [lat*1e5, lon*1e5, "1A:0,0;3:-2,1;..."], ... }
import fs from "node:fs";

// Terzo argomento facoltativo, "civici di prima" (es. data/civici): si tengono anche i civici che il
// nuovo rilascio non ha piu'.
const [source, out, previous] = process.argv.slice(2);
if (!out) throw new Error("uso: addresses.jsonl cartella-uscita");
const SHARDS = 32;
const streets = new Map();
let kept = 0;
for (const line of fs.readFileSync(source, "utf8").split("\n")) {
  if (!line) continue;
  const r = JSON.parse(line);
  if (r.address_levels?.[2]?.value !== "Roma" || !r.street || !/^\d/.test(r.number || "")) continue;
  const name = r.street.trim().replace(/\s+/g, " ");
  const label = String(r.number).trim() + String(r.unit || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (/[:;,]/.test(label)) continue;
  if (!streets.has(name)) streets.set(name, new Map());
  const numbers = streets.get(name);
  if (numbers.has(label)) continue;
  numbers.set(label, [Math.round(r.bbox.ymin * 1e5), Math.round(r.bbox.xmin * 1e5)]);
  kept += 1;
}
// I civici gia' nell'app restano: si aggiunge solo cio' che manca.
if (previous) {
  for (let i = 0; i < SHARDS; i += 1) {
    const content = JSON.parse(fs.readFileSync(previous + "/civici-" + String(i).padStart(2, "0") + ".json", "utf8"));
    for (const [name, [lat0, lon0, text]] of Object.entries(content)) {
      if (!streets.has(name)) streets.set(name, new Map());
      const numbers = streets.get(name);
      let lat = lat0;
      let lon = lon0;
      for (const part of text.split(";")) {
        const [label, delta] = part.split(":");
        const [dLat, dLon] = delta.split(",").map(Number);
        lat += dLat;
        lon += dLon;
        if (numbers.has(label)) continue;
        numbers.set(label, [lat, lon]);
        kept += 1;
      }
    }
  }
}

// Se i dati sono chiaramente incompleti non si sovrascrive niente.
if (kept < 500000) throw new Error("solo " + kept + " civici: qualcosa non va");

const natural = (a, b) => parseInt(a, 10) - parseInt(b, 10) || a.localeCompare(b);
const names = [...streets.keys()].sort((a, b) => a.localeCompare(b, "it"));
const perShard = Math.ceil(kept / SHARDS);
const shards = Array.from({ length: SHARDS }, () => ({}));
const index = [];
let shard = 0;
let filled = 0;
for (const name of names) {
  const entries = [...streets.get(name).entries()].sort((a, b) => natural(a[0], b[0]));
  if (filled >= perShard && shard < SHARDS - 1) {
    shard += 1;
    filled = 0;
  }
  const [lat0, lon0] = entries[0][1];
  let prev = [lat0, lon0];
  const parts = entries.map(([label, point]) => {
    const text = label + ":" + (point[0] - prev[0]) + "," + (point[1] - prev[1]);
    prev = point;
    return text;
  });
  shards[shard][name] = [lat0, lon0, parts.join(";")];
  const middle = entries[Math.floor(entries.length / 2)][1];
  index.push([name, shard, middle[0], middle[1]]);
  filled += entries.length;
}

fs.mkdirSync(out, { recursive: true });
fs.writeFileSync(out + "/vie.json", JSON.stringify(index));
shards.forEach((content, i) => fs.writeFileSync(out + "/civici-" + String(i).padStart(2, "0") + ".json", JSON.stringify(content)));
console.log({ civici: kept, vie: names.length });
