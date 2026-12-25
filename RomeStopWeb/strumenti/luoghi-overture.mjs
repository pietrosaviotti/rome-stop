// Aggiunge ai luoghi di OpenStreetMap (strumenti/luoghi.py) quelli di Overture Maps (Meta, Microsoft, Foursquare...).
// Uso:  node strumenti/luoghi-overture.mjs <places.jsonl> <cartella luoghi solo OSM> <cartella di uscita>
// La cartella "solo OSM" resta intatta: rilanciando lo script non si accumulano doppioni.
// Il file places.jsonl si scarica con strumenti/overture-scarica.mjs.
import fs from "node:fs";
import path from "node:path";

const [source, osmDir, outDir] = process.argv.slice(2);
if (!outDir || path.resolve(osmDir) === path.resolve(outDir)) throw new Error("uso: places.jsonl cartella-osm cartella-uscita (diverse)");

const MIN_CONFIDENCE = 0.7;
// Studi privati, uffici e ditte: non sono mete da cercare e gonfiano i file.
const SKIP = new Set(["attorney_or_law_firm", "behavioral_or_mental_health_clinic", "private_lodging", "professional_service",
  "corporate_or_business_office", "home_service", "supplier_or_distributor", "manufacturer", "wholesaler", "technical_service",
  "media_service", "design_service", "building_or_construction_service", "event_or_party_service", "real_estate_service",
  "sport_league", "sport_team", "labor_union"]);
// Tipi scritti come in luoghi.py, cosi' si traducono e si cercano allo stesso modo.
const LABELS = {
  restaurant: "ristorante", casual_eatery: "ristorante", fast_food_restaurant: "fast food", cafe: "bar", coffee_shop: "bar", bar: "bar",
  pharmacy_and_drug_store: "farmacia", hospital: "ospedale", dental_clinic: "dentista", college_university: "università",
  elementary_school: "scuola", middle_school: "scuola", high_school: "scuola", preschool: "scuola dell'infanzia", library: "biblioteca",
  bank_or_credit_union: "banca", police_station: "polizia", christian_place_of_worship: "chiesa", theatre_venue: "teatro",
  movie_theater: "cinema", gas_station: "distributore", dance_club: "discoteca", shopping_mall: "centro commerciale",
  department_store: "grande magazzino", electronics_store: "elettronica", convenience_store: "minimarket",
  fashion_and_apparel_store: "abbigliamento", hotel: "hotel", bed_and_breakfast: "b&b", museum: "museo", art_gallery: "galleria",
  park: "parco", stadium_arena: "stadio", swimming_pool: "piscina", gym: "palestra", playground: "parco giochi",
  monument: "monumento", historic_site: "sito archeologico", train_station: "stazione", airport: "aeroporto",
};
const STOP = new Set(("via viale piazza piazzale largo corso vicolo lungotevere di del della dello dei degli delle de da dal la il lo le gli i e ed a al in the and").split(" "));

const norm = (text) => String(text || "").normalize("NFD").replace(/\p{Mn}/gu, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
const titleCase = (text) => text.toLowerCase().replace(/(^|[\s('’\-./])(\p{L})/gu, (_, a, b) => a + b.toUpperCase());
// "VIA ARENULA, 4" -> "Via Arenula 4"
const tidy = (text, capsOver) => {
  const value = String(text || "").replace(/\s+/g, " ").trim();
  return value.length > capsOver && value === value.toUpperCase() && /\p{L}/u.test(value) ? titleCase(value) : value;
};

// Luoghi gia' presenti: ogni riga sta in piu' file, si contano una volta.
const files = new Map();
const known = new Map();
for (const file of fs.readdirSync(osmDir).filter((f) => /^luoghi-.+\.json$/.test(f))) {
  const rows = JSON.parse(fs.readFileSync(path.join(osmDir, file), "utf8"));
  files.set(file.slice(7, -5), rows);
  for (const row of rows) known.set(JSON.stringify(row), row);
}

const grid = new Map();
const cell = (lat, lon) => [Math.floor(lat / 200), Math.floor(lon / 200)];
function remember(row) {
  const key = cell(row[2], row[3]).join(":");
  if (!grid.has(key)) grid.set(key, []);
  grid.get(key).push({ n: norm(row[0]), cat: row[1], lat: row[2], lon: row[3], row });
}
for (const row of known.values()) if (row[1] !== "via") remember(row);

// Doppione: a meno di ~150 m e con lo stesso nome, o un nome dentro l'altro per lo stesso tipo di posto.
function duplicate(name, cat, lat, lon) {
  const n = norm(name);
  const [y, x] = cell(lat, lon);
  for (let dy = -1; dy <= 1; dy += 1) {
    for (let dx = -1; dx <= 1; dx += 1) {
      for (const other of grid.get((y + dy) + ":" + (x + dx)) || []) {
        if (Math.hypot(other.lat - lat, (other.lon - lon) * 0.75) > 135) continue;
        if (other.n === n) return other;
        if (cat && other.cat === cat && (" " + other.n + " ").includes(" " + n + " ")) return other;
        if (cat && other.cat === cat && (" " + n + " ").includes(" " + other.n + " ")) return other;
      }
    }
  }
  return null;
}

// In quali file va un luogo: le prime due lettere delle parole che lo distinguono.
function keysFor(text) {
  const keys = new Set();
  for (const word of norm(text).split(" ")) {
    if (STOP.has(word) || word.length < 2) continue;
    if (/^\d/.test(word)) keys.add("0");
    else if (/^[a-z]{2}/.test(word)) keys.add(word.slice(0, 2));
  }
  return keys;
}
function put(key, row) {
  if (!files.has(key)) files.set(key, []);
  if (!files.get(key).includes(row)) files.get(key).push(row);
}
// La stessa riga, letta da file diversi, deve essere un oggetto solo.
for (const [key, rows] of files) files.set(key, rows.map((row) => known.get(JSON.stringify(row))));

const places = fs.readFileSync(source, "utf8").split("\n").filter(Boolean).map((line) => JSON.parse(line))
  .filter((p) => p.names?.primary && p.confidence >= MIN_CONFIDENCE && p.operating_status !== "permanently_closed" &&
    p.basic_category && !SKIP.has(p.basic_category) && !p.basic_category.startsWith("b2b_"))
  .sort((a, b) => b.confidence - a.confidence);

let added = 0;
for (const p of places) {
  const name = tidy(p.names.primary, 4);
  const cat = LABELS[p.basic_category] || "";
  const lat = Math.round(p.bbox.ymin * 1e5);
  const lon = Math.round(p.bbox.xmin * 1e5);
  if (name.length < 2 || name.length > 80) continue;
  const same = duplicate(name, cat, lat, lon);
  if (same) {
    // "Trattoria Da Enzo al 29" e' il "Da Enzo" che c'e' gia': niente doppione, ma il nome lungo si cerca
    // lo stesso (settima colonna della riga).
    if (norm(name).length > same.n.length && (" " + norm(name) + " ").includes(" " + same.n + " ")) {
      const extra = same.row[6] ? same.row[6] + " " + name : name;
      if (extra.length <= 160) {
        same.row[6] = extra;
        for (const key of keysFor(name)) put(key, same.row);
      }
    }
    continue;
  }
  const address = tidy(p.addresses?.[0]?.freeform, 3).replace(/\s*,\s*(?=\d)/g, " ").slice(0, 60);
  const row = [name, cat, lat, lon, address, tidy(p.addresses?.[0]?.locality, 3)];
  remember(row);
  added += 1;
  for (const key of keysFor(name + " " + cat)) put(key, row);
}

fs.mkdirSync(outDir, { recursive: true });
let total = 0;
let largest = ["", 0];
for (const [key, rows] of files) {
  const text = JSON.stringify(rows);
  fs.writeFileSync(path.join(outDir, "luoghi-" + key + ".json"), text);
  const size = Buffer.byteLength(text);
  total += size;
  if (size > largest[1]) largest = [key, size];
}
console.log({ osm: known.size, overture: added, file: files.size, MB: Math.round(total / 1e6), piuGrande: largest });
