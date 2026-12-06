// Prova del lettore GTFS-Realtime sui feed veri di Roma Mobilita'.
// Uso: node push/test-gtfsrt.mjs   (dalla cartella RomaMobilityWeb)
// Se c'e' la libreria ufficiale (BINDINGS_DIR=cartella con node_modules/gtfs-realtime-bindings) confronta i due lettori.
import { createRequire } from "node:module";
import { parseOccupancy, parseAlerts } from "./gtfsrt.js";

const ok = (cond, label) => { console.log((cond ? "ok   " : "NO   ") + label); if (!cond) process.exitCode = 1; };
const BASE = "https://romamobilita.it/wp-content/uploads/shared/";
const get = async (name) => new Uint8Array(await (await fetch(BASE + name)).arrayBuffer());

const vehicles = await get("rome_rtgtfs_vehicle_positions_feed.pb");
const occupancy = parseOccupancy(vehicles);
const count = Object.keys(occupancy.v).length;
ok(count > 50 && Math.abs(Date.now() / 1000 - occupancy.t) < 600, "occupazione: " + count + " veicoli con dato, feed di " + Math.round(Date.now() / 1000 - occupancy.t) + " s fa");
ok(Object.values(occupancy.v).every((level) => level >= 1 && level <= 4), "livelli solo da 1 a 4");

const alerts = parseAlerts(await get("rome_rtgtfs_service_alerts_feed.pb"));
ok(alerts.length > 10 && alerts.every((a) => a.h || a.d) && alerts.every((a) => a.r.length || a.s.length), "avvisi: " + alerts.length + " attivi, tutti con testo e linea o fermata");
ok(alerts.some((a) => /[a-zàèéìòù]{4}/i.test(a.d)) && !alerts.some((a) => /\(@romamobilita\)\s*$/.test(a.d)), "testi italiani, firma tolta");

if (process.env.BINDINGS_DIR) {
  const { transit_realtime } = createRequire(process.env.BINDINGS_DIR + "/")("gtfs-realtime-bindings");
  const msg = transit_realtime.FeedMessage.decode(vehicles);
  const LEVEL = { 0: 1, 1: 1, 2: 2, 3: 3, 4: 4, 5: 4 };
  const official = new Map(); // per corsa: se due veicoli fanno la stessa corsa vale l'ultimo, come nel nostro lettore
  for (const entity of msg.entity) {
    const v = entity.vehicle;
    // Il lettore ufficiale da' 0 anche per il campo assente: il confronto vale solo dove il campo c'e' (ha una propria proprieta').
    if (!v || !Object.prototype.hasOwnProperty.call(v, "occupancyStatus") || !LEVEL[v.occupancyStatus] || !v.trip || !v.trip.tripId) continue;
    official.set(v.trip.tripId, LEVEL[v.occupancyStatus]);
  }
  let same = 0;
  for (const [trip, level] of official) if (occupancy.v[trip] === level) same += 1;
  ok(official.size > 0 && same === official.size, "stessi livelli del lettore ufficiale: " + same + "/" + official.size);
  ok(official.size === count, "stesso numero di corse: " + official.size + " / " + count);
}
