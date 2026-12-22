// Lettore minimo di GTFS-Realtime (protobuf), senza librerie: servono solo l'affollamento dei veicoli
// (VehiclePosition.occupancy_status) e gli avvisi di servizio (Alert). I numeri dei campi vengono da
// gtfs-realtime.proto; il risultato e' stato confrontato col lettore ufficiale (push/test-gtfsrt.mjs).

const text = (bytes) => new TextDecoder().decode(bytes);

function* fields(buf) {
  let p = 0;
  while (p < buf.length) {
    let tag = 0;
    let shift = 0;
    let byte;
    do {
      byte = buf[p++];
      tag += (byte & 0x7f) * 2 ** shift;
      shift += 7;
    } while (byte & 0x80);
    const field = Math.floor(tag / 8);
    const type = tag % 8;
    if (type === 0) {
      let value = 0;
      let move = 0;
      do {
        byte = buf[p++];
        value += (byte & 0x7f) * 2 ** move;
        move += 7;
      } while (byte & 0x80);
      yield [field, value];
    } else if (type === 2) {
      let length = 0;
      let move = 0;
      do {
        byte = buf[p++];
        length += (byte & 0x7f) * 2 ** move;
        move += 7;
      } while (byte & 0x80);
      yield [field, buf.subarray(p, p + length)];
      p += length;
    } else if (type === 1) {
      yield [field, buf.subarray(p, p + 8)];
      p += 8;
    } else if (type === 5) {
      yield [field, buf.subarray(p, p + 4)];
      p += 4;
    } else {
      throw new Error("tipo protobuf non gestito: " + type);
    }
  }
}

function* entities(buf) {
  for (const [field, value] of fields(buf)) if (field === 2) yield value;
}

function headerTimestamp(buf) {
  for (const [field, value] of fields(buf)) {
    if (field !== 1) continue;
    for (const [inner, number] of fields(value)) if (inner === 3) return number;
  }
  return 0;
}

// OccupancyStatus -> 1 posti liberi, 2 pochi posti, 3 solo in piedi, 4 pieno; gli altri valori (non disponibile,
// non sale nessuno) non dicono niente e si scartano. 0 EMPTY, 1 MANY_SEATS, 2 FEW_SEATS, 3 STANDING_ROOM_ONLY,
// 4 CRUSHED_STANDING_ROOM_ONLY, 5 FULL.
const LEVEL = { 0: 1, 1: 1, 2: 2, 3: 3, 4: 4, 5: 4 };

// -> { t: istante del feed, v: { trip_id: livello } }. Un campo assente non e' "vuoto": si guarda che ci sia.
export function parseOccupancy(buf) {
  const trips = {};
  for (const entity of entities(buf)) {
    for (const [field, vehicle] of fields(entity)) {
      if (field !== 4) continue;
      let tripId = "";
      let status = null;
      for (const [inner, value] of fields(vehicle)) {
        if (inner === 1) for (const [tripField, tripValue] of fields(value)) if (tripField === 1) tripId = text(tripValue);
        if (inner === 9) status = value;
      }
      if (tripId && status !== null && LEVEL[status]) trips[tripId] = LEVEL[status];
    }
  }
  return { t: headerTimestamp(buf), v: trips };
}

function translated(buf) {
  let first = "";
  let italian = "";
  for (const [field, value] of fields(buf)) {
    if (field !== 1) continue;
    let content = "";
    let language = "";
    for (const [inner, piece] of fields(value)) {
      if (inner === 1) content = text(piece);
      if (inner === 2) language = text(piece);
    }
    if (!first) first = content;
    if (language.toLowerCase().startsWith("it")) italian = content;
  }
  return (italian || first).trim();
}

// Avvisi attivi adesso: [{ i, r: [linee], s: [fermate], e: effetto, h: titolo, d: testo, a: da, b: fino a }].
// Gli avvisi uguali per linee diverse (stesso titolo e testo) si uniscono.
export function parseAlerts(buf, nowSeconds = Math.floor(Date.now() / 1000)) {
  const merged = new Map();
  for (const entity of entities(buf)) {
    let id = "";
    for (const [field, value] of fields(entity)) if (field === 1) id = text(value);
    for (const [field, alert] of fields(entity)) {
      if (field !== 5) continue;
      const item = { i: id, r: [], s: [], e: 0, h: "", d: "", a: 0, b: 0 };
      const periods = [];
      for (const [inner, value] of fields(alert)) {
        if (inner === 1) {
          let start = 0;
          let end = 0;
          for (const [timeField, time] of fields(value)) {
            if (timeField === 1) start = time;
            if (timeField === 2) end = time;
          }
          periods.push([start, end]);
        } else if (inner === 5) {
          for (const [selector, piece] of fields(value)) {
            if (selector === 2) item.r.push(text(piece));
            if (selector === 5) item.s.push(text(piece));
          }
        } else if (inner === 7) item.e = value;
        else if (inner === 10) item.h = translated(value);
        else if (inner === 11) item.d = translated(value);
      }
      const active = !periods.length || periods.some(([start, end]) => (!start || start <= nowSeconds) && (!end || end >= nowSeconds));
      if (!active || (!item.r.length && !item.s.length) || (!item.h && !item.d)) continue;
      item.a = periods.length ? Math.min(...periods.map((period) => period[0] || 0)) : 0;
      item.b = periods.length ? Math.max(...periods.map((period) => period[1] || 0)) : 0;
      item.d = item.d.replace(/\s*\(@romamobilita\)\s*$/i, "").slice(0, 700);
      const key = item.h + "\n" + item.d;
      const known = merged.get(key);
      if (known) {
        known.r = Array.from(new Set(known.r.concat(item.r)));
        known.s = Array.from(new Set(known.s.concat(item.s)));
      } else merged.set(key, item);
    }
  }
  return Array.from(merged.values());
}
