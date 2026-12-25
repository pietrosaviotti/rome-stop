// Scarica da Overture Maps (S3 pubblico) solo i blocchi che toccano Roma: circa 70 MB per i luoghi, 60 per i civici.
// Uso:  node strumenti/overture-scarica.mjs places|addresses <cartella fuori dal sito>
// Serve: npm install hyparquet hyparquet-compressors (in una cartella fuori dal sito).
import { asyncBufferFromUrl, parquetMetadataAsync, parquetReadObjects, parquetSchema } from "hyparquet";
import { compressors } from "hyparquet-compressors";
import fs from "node:fs";

// Aggiornare al rilascio piu' nuovo: https://stac.overturemaps.org/catalog.json
const RELEASE = "2026-12-16.0";
const [theme, folder] = process.argv.slice(2);
if (!["places", "addresses"].includes(theme) || !folder) throw new Error("uso: places|addresses cartella");
const base = "https://overturemaps-us-west-2.s3.us-west-2.amazonaws.com";
const prefix = theme === "places" ? "theme=places/type=place" : "theme=addresses/type=address";
// Luoghi: citta' metropolitana di Roma (come luoghi.py). Indirizzi: il comune di Roma.
const box = theme === "places" ? { s: 41.40, n: 42.35, w: 11.70, e: 13.35 } : { s: 41.65, n: 42.15, w: 12.20, e: 12.86 };
const wanted = theme === "places"
  ? ["names", "basic_category", "confidence", "addresses", "operating_status", "bbox"]
  : ["country", "street", "number", "unit", "address_levels", "bbox"];

const list = await (await fetch(base + "/?list-type=2&prefix=release/" + RELEASE + "/" + prefix + "/")).text();
const keys = [...list.matchAll(/<Key>(.*?)<\/Key>/g)].map((m) => m[1]);
const out = fs.createWriteStream(folder + "/" + theme + ".jsonl");
let rows = 0;
let columns = null;
for (const key of keys) {
  const file = await asyncBufferFromUrl({ url: base + "/" + key });
  const metadata = await parquetMetadataAsync(file);
  columns ||= wanted.filter((c) => parquetSchema(metadata).children.some((child) => child.element.name === c));
  let start = 0;
  for (const group of metadata.row_groups) {
    const count = Number(group.num_rows);
    const stat = (name) => group.columns.find((c) => c.meta_data.path_in_schema.join(".") === name).meta_data.statistics;
    const hit = Number(stat("bbox.xmin").min_value) <= box.e && Number(stat("bbox.xmax").max_value) >= box.w &&
      Number(stat("bbox.ymin").min_value) <= box.n && Number(stat("bbox.ymax").max_value) >= box.s;
    if (hit) {
      const data = await parquetReadObjects({ file, metadata, compressors, columns, rowStart: start, rowEnd: start + count });
      for (const row of data) {
        const lat = row.bbox.ymin;
        const lon = row.bbox.xmin;
        if (lat < box.s || lat > box.n || lon < box.w || lon > box.e) continue;
        if (row.country && row.country !== "IT") continue;
        out.write(JSON.stringify(row, (k, v) => (typeof v === "bigint" ? Number(v) : v)) + "\n");
        rows += 1;
      }
    }
    start += count;
  }
  console.log(key.slice(-60), "righe tenute:", rows);
}
out.end();
console.log(theme, "fatto:", rows, "righe");
