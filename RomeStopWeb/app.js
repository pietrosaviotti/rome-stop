/*
 * Rome Stop - versione web.
 *
 * Stessa logica dell'app Expo, portata su una pagina sola:
 *  - le fermate arrivano dai due file GTFS in data/ (stops.txt e cotral_stops.txt, formato CSV);
 *  - gli orari arrivano da Transitland interrogata con lo stop_id della fermata;
 *  - la mappa e' Leaflet con le tessere OpenStreetMap, senza chiavi da pagare.
 */

"use strict";

/* ------------------------------------------------------------------ *
 * Configurazione
 * ------------------------------------------------------------------ */

const TRANSITLAND_BASE = "https://transit.land/api/v2/rest";
const ATAC_FEED = "f-sr-atac~romatpl~trenitalia";
const COTRAL_FEED = "f-cotral~lazio~italia";
// Ferrovie regionali COTRAL (Roma-Lido "Metromare" e Roma-Viterbo): feed a parte su Transitland.
const FERRO_FEED = "f-cotral~lazio~ferro";
// Le stazioni Trenitalia si interrogano su Transitous (orari, binario e tempo reale).
const TRAIN_FEED = "transitous";

// Su Netlify la chiave resta sul server, dentro la funzione netlify/functions/departures.js.
// Se la funzione non risponde (per esempio aprendo il sito in locale) si chiama Transitland
// direttamente con questa chiave, che pero' a quel punto e' leggibile da chiunque apra la pagina.
const PROXY_URL = "/api/departures";

const ROME = { lat: 41.9028, lon: 12.4964 };
const MARKER_MIN_ZOOM = 14; // sotto questo zoom niente pin: sarebbero migliaia
const MAX_MARKERS = 400;
const GPS_ZOOM = 17;

const WINDOW_OPTIONS = [30, 60, 90, 180];
const REFRESH_OPTIONS = [15, 30, 60];
const STORAGE = {
  favorites: "roma-mobility-web/favorites",
  settings: "roma-mobility-web/settings",
  lastPosition: "roma-mobility-web/last-position",
  seenVersion: "roma-mobility-web/seen-version",
};

// Cambia a ogni pubblicazione: chi apre l'app dopo un aggiornamento vede cosa c'e' di nuovo.
const APP_VERSION = "2026.12.25-3";
// Novita' di ogni versione, la piu' recente in cima. Dopo un aggiornamento si apre una scheda con quelle
// delle versioni nuove rispetto all'ultima vista. A ogni pubblicazione: nuova voce in cima + APP_VERSION.
const APP_CHANGES = [
  {
    version: "2026.12.25-3",
    items: ["Nuova correzione per il microfono su iPhone."],
  },
  {
    version: "2026.12.25-2",
    items: ["Il microfono si ferma da solo, riparte sempre e vibra quando ti ascolta (su Android)."],
  },
  {
    version: "2026.12.25-1",
    items: [
      "Parla invece di scrivere: tocca il microfono nelle barre di ricerca.",
      "Molti più luoghi, negozi e locali nella ricerca.",
    ],
  },
  {
    version: "2026.12.24-1",
    items: [
      "Toccando una linea vedi il percorso del mezzo sulla mappa, con tutte le fermate.",
      "Il conto alla rovescia della partenza è più chiaro.",
      "Testi più corti: il colore dice se l’orario è in tempo reale.",
      "Vibrazione più decisa.",
    ],
  },
  {
    version: "2026.12.23-2",
    items: ["Nuovo indirizzo email di contatto."],
  },
  {
    version: "2026.12.23-1",
    items: [
      "Vibrazione al tocco, con un interruttore nelle Impostazioni (su Android).",
      "Le notifiche si accendono e si spengono con un interruttore.",
      "Nell’app Android puoi mettere una fermata in un widget sulla schermata Home.",
      "Nuovo logo e mappa più chiara con il tema scuro.",
    ],
  },
  {
    version: "2026.12.22-7",
    items: ["Il tasto «Aggiungi alla schermata Home» del vecchio sito apre solo la pagina che spiega come aggiungere l’app."],
  },
  {
    version: "2026.12.22-6",
    items: ["La scheda Privacy nelle Impostazioni ora segue la lingua scelta."],
  },
  {
    version: "2026.12.22-5",
    items: [
      "L’app ora si chiama Rome Stop, con il suo logo definitivo.",
    ],
  },
  {
    version: "2026.12.22-4",
    items: [
      "Le schede si aprono a qualsiasi altezza: trascinale e restano dove le lasci, e sotto non si vede più la mappa.",
      "L’informativa sulla privacy è ora in tutte le lingue dell’app.",
    ],
  },
  {
    version: "2026.12.22-3",
    items: [
      "Avvisi automatici più chiari: un riepilogo dice cosa hai scelto e l’orario che scrivi non torna più a quello di prima.",
    ],
  },
  {
    version: "2026.12.22-2",
    items: [
      "Avvisi fissi sulle fermate preferite: scegli linee, giorni e orari e ti avviso prima che passi il mezzo, anche con l’app chiusa.",
      "Nuovo tasto «Segnala un problema» in Impostazioni.",
    ],
  },
  {
    version: "2026.12.22-1",
    items: [
      "Nuova mappa vettoriale, più nitida: ruotala con due dita e tocca la bussola per riportare il Nord in alto.",
    ],
  },
  {
    version: "2026.12.21-3",
    items: [
      "L’app ora si chiama Rome Stop, con un nuovo logo.",
      "Sulla mappa, da vicino, ogni fermata mostra il mezzo che ci passa: autobus, tram, metro o treno.",
    ],
  },
  {
    version: "2026.12.21-2",
    items: [
      "Gli orari in tempo reale non spariscono più dopo un errore momentaneo: l’app riprova da sola.",
      "Informazioni, privacy e fonti dei dati sono ora in una sezione a parte, in fondo alle Impostazioni.",
    ],
  },
  {
    version: "2026.12.21-1",
    items: [
      "Nuova informativa sulla privacy: la trovi in Impostazioni › Privacy. L’app resta gratuita e senza pubblicità.",
    ],
  },
  {
    version: "2026.12.07-2",
    items: [
      "C’è una presentazione per scegliere lingua, posizione e preferenze: la trovi in Impostazioni › Rivedi la presentazione.",
    ],
  },
  {
    version: "2026.12.06-5",
    items: [
      "Quanto è pieno il bus: dato ufficiale di Roma Mobilità per circa metà dei mezzi, e il tasto «Quanto è pieno?» per segnalarlo dall’autobus.",
      "Avvisi di servizio ATAC nella scheda della fermata, per le linee che ci passano.",
    ],
  },
  {
    version: "2026.12.06-4",
    items: [
      "Nuova grafica: caratteri di sistema, colori più calmi, mappa meno carica e scheda della fermata a due altezze, così la mappa resta visibile.",
      "Lingue: scegli la tua in Impostazioni (11, dall’inglese al giapponese).",
      "Alla prima visita dal browser ti spiego come aggiungere l’app alla schermata Home.",
      "Vicino a te: le fermate intorno a te con i prossimi bus, senza cercare.",
      "Senza gradini: nei percorsi il tratto a piedi per carrozzina e passeggino.",
    ],
  },
  {
    version: "2026.12.06-2",
    items: [
      "L’app si apre molto più in fretta, anche con poco segnale: parte subito dalla copia salvata sul telefono, e la mappa si ricorda le zone che hai già visto.",
      "Niente più attese di servizi esterni prima del disegno della pagina: la mappa è inclusa nell’app.",
      "Indirizzi di Roma più completi: «Via del Corso», «P.zza di Spagna», «V.le Marconi», «Via XX Settembre» e «Corso Vittorio Emanuele II» ora si trovano, anche con CAP, «Roma» o interno in fondo e con qualche errore di battitura.",
      "Se il civico non è nell’archivio ufficiale, ti porto in un punto stimato tra i due civici vicini invece che sul più vicino, e te lo dico.",
    ],
  },
  {
    version: "2026.12.06-1",
    items: [
      "Roma-Viterbo: 12 stazioni della tratta urbana (da Euclide a La Giustiniana) ora hanno i treni, con orari e campanella. Restano senza treni solo le 7 più a nord.",
      "Fermate ATAC aggiornate all’elenco di oggi: 44 fermate nuove (per esempio Termini) e 97 che non esistono più tolte.",
    ],
  },
  {
    version: "2026.10.18-3",
    items: [
      "Roma-Viterbo completa sulla mappa: anche Euclide, Tor di Quinto, Saxa Rubra, Prima Porta e le altre stazioni. Dove ora non ferma nessun treno lo trovi scritto, con le stazioni più vicine.",
      "Metromare e Roma-Viterbo: orari con la destinazione, anche dei treni che arrivano al capolinea, e la campanella per farti avvisare.",
      "Dai percorsi con questi treni si apre la scheda della stazione.",
    ],
  },
  {
    version: "2026.10.18-2",
    items: [
      "Nella scheda di una fermata c’è la campanella accanto a ogni mezzo: toccala e ti avviso 2 minuti prima che passi, anche a schermo spento e se è in ritardo.",
      "Il Metromare e la Roma-Viterbo ora compaiono anche nei percorsi suggeriti.",
    ],
  },
  {
    version: "2026.10.18-1",
    items: [
      "Notifiche vere di Rome Stop: arrivano anche a schermo spento e ad app chiusa, senza altre app. Attivale in Impostazioni › Notifiche.",
      "Durante il viaggio gli avvisi seguono il tempo reale: se il bus è in ritardo, «passa tra 3 minuti» arriva più tardi.",
      "Non serve più ntfy: puoi disinstallarla.",
    ],
  },
  {
    version: "2026.10.16-2",
    items: ["Dopo ogni aggiornamento si apre questa scheda con l’elenco delle novità."],
  },
  {
    version: "2026.10.16-1",
    items: [
      "L’app si apre molto più in fretta: la mappa compare subito e le fermate arrivano subito dopo.",
      "Ricerca nuova con 77.000 luoghi di Roma e dintorni: negozi, locali, scuole, ospedali, monumenti, parchi.",
      "Bastano pezzi di parola («sush», «piazza navon») e puoi cercare per tipo: «farmacia» trova le più vicine.",
      "Tieni premuto su un punto della mappa: indirizzo, «Indicazioni», «Parti da qui» e «Salva».",
      "Nella ricerca c’è «Cerca sulla mappa»: sposti la mappa sotto la puntina e scegli il punto.",
    ],
  },
  {
    version: "2026.10.12-1",
    items: ["Nel percorso scelto ci sono «Prima» e «Dopo»: la stessa corsa più presto o più tardi."],
  },
];

/* ------------------------------------------------------------------ *
 * Utilita'
 * ------------------------------------------------------------------ */

const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => Array.from(document.querySelectorAll(selector));

function normalizeText(value) {
  return String(value || "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function numberOrNull(value) {
  if (value === null || value === undefined) return null;
  const text = String(value).trim().replace(",", ".");
  if (!text) return null;
  const parsed = Number(text);
  return Number.isFinite(parsed) ? parsed : null;
}

// Toglie dal nome il codice che i file COTRAL ripetono in coda ("Velletri # CF952A").
function cleanStopName(value, code) {
  const text = String(value || "").trim();
  const codeText = String(code || "").trim();
  if (!codeText) return text.replace(/\s*#\s*\S+\s*$/, "").trim();
  const suffix = "#" + codeText;
  const lower = text.toLowerCase();
  const at = lower.lastIndexOf(suffix.toLowerCase());
  const cut = at >= 0 ? text.slice(0, at) : text.replace(/\s*#\s*\S+\s*$/, "");
  return cut.replace(/\s+/g, " ").trim();
}

function haversineMeters(a, b) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLon = toRad(b.lon - a.lon);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const h = Math.sin(dLat / 2) ** 2 + Math.sin(dLon / 2) ** 2 * Math.cos(lat1) * Math.cos(lat2);
  return 2 * 6371000 * Math.asin(Math.sqrt(h));
}

function distanceLabel(meters) {
  if (!Number.isFinite(meters)) return "";
  return meters < 950 ? Math.round(meters) + " m" : (meters / 1000).toFixed(1).replace(".", ",") + " km";
}

function waitLabel(date, now = new Date()) {
  const minutes = Math.round((date.getTime() - now.getTime()) / 60000);
  if (minutes <= 0) return "in arrivo";
  if (minutes === 1) return "1 min";
  if (minutes < 60) return minutes + " min";
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest ? hours + " h " + rest + " min" : hours + " h";
}

// 75 -> "1 ora e 15 minuti", 180 -> "3 ore", 45 -> "45 minuti".
function timeWindowLabel(minutes) {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  const parts = [];
  if (hours) parts.push(hours + (hours === 1 ? " ora" : " ore"));
  if (rest) parts.push(rest + " minuti");
  // Lo spazio senza larghezza dopo "e" non si vede: serve al traduttore per riconoscere questa "e" e non le altre.
  return parts.join(" e\u200b ") || "0 minuti";
}

/* ------------------------------------------------------------------ *
 * Ora di Roma (il telefono potrebbe stare su un altro fuso)
 * ------------------------------------------------------------------ */

const romeClockFormat = new Intl.DateTimeFormat(I18N.locale, {
  timeZone: "Europe/Rome",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

const romePartsFormat = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/Rome",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hour12: false,
});

function romeParts(date = new Date()) {
  const parts = {};
  romePartsFormat.formatToParts(date).forEach((part) => {
    if (part.type !== "literal") parts[part.type] = part.value;
  });
  return parts;
}

function romeDateString(date = new Date()) {
  const p = romeParts(date);
  return p.year + "-" + p.month + "-" + p.day;
}

function romeSecondsOfDay(date = new Date()) {
  const p = romeParts(date);
  return Number(p.hour) * 3600 + Number(p.minute) * 60 + Number(p.second);
}

function formatClock(date) {
  return romeClockFormat.format(date);
}

// "25:10:00" (orario GTFS oltre la mezzanotte) -> secondi dall'inizio del giorno di servizio.
function clockToSeconds(clock) {
  const match = /^(\d{1,3}):(\d{2})(?::(\d{2}))?$/.exec(String(clock || "").trim());
  if (!match) return null;
  return Number(match[1]) * 3600 + Number(match[2]) * 60 + Number(match[3] || 0);
}

function daysBetweenIsoDates(isoA, isoB) {
  const a = Date.parse(isoA + "T12:00:00Z");
  const b = Date.parse(isoB + "T12:00:00Z");
  if (!Number.isFinite(a) || !Number.isFinite(b)) return 0;
  return Math.round((a - b) / 86400000);
}


/* ------------------------------------------------------------------ *
 * Come si leggono i nomi
 * ------------------------------------------------------------------ */

// Nei file GTFS e' tutto in maiuscolo ("PIAVE/XX SETTEMBRE"): sullo schermo diventa "Piave/XX Settembre".
const KEEP_UPPERCASE = new Set(["MA", "MB", "MB1", "MC", "FS", "FL", "GRA", "XX", "II", "III", "IV", "VI", "VII", "VIII", "IX", "XI", "XII", "XIII", "XIV", "XV", "XX", "XXI"]);
const LOWERCASE_WORDS = new Set(["di", "da", "de", "del", "della", "dello", "dei", "degli", "delle", "e", "ed", "a", "al", "allo", "alla", "ai", "agli", "alle", "in", "su", "per", "con", "tra", "fra", "il", "lo", "la", "i", "gli", "le", "un", "uno", "una"]);

function prettyWord(word, index) {
  if (!word) return word;
  const upper = word.toUpperCase();
  if (KEEP_UPPERCASE.has(upper)) return upper;
  const lower = word.toLowerCase();
  // Prima le preposizioni: "DI" sembrerebbe anche un numero romano (501).
  if (index > 0 && LOWERCASE_WORDS.has(lower)) return lower;
  if (/^[IVXLCDM]+$/.test(upper) && upper.length > 1 && !LOWERCASE_WORDS.has(lower)) return upper;
  return lower.charAt(0).toUpperCase() + lower.slice(1);
}

function prettyName(value) {
  const text = String(value || "").trim();
  if (!text) return "";
  let index = 0;
  // Se chi pubblica i dati ha gia' scritto in minuscolo si sistemano solo le preposizioni rimaste
  // maiuscole ("Arco DI Travertino"); altrimenti si riscrive tutto parola per parola.
  const words = text !== text.toUpperCase()
    ? text.replace(/(\s)(DI|DEL|DELLA|DELLO|DEI|DEGLI|DELLE|DA|DAL|DALLA|E|IN)(?=\s)/g, (match, space, word) => space + word.toLowerCase())
    : text.replace(/[^\s\/\-.,()]+/g, (word) => prettyWord(word, index++));
  // Abbreviazioni: "P.za", "L.go", "Staz.ne", "Osp.le" (non "Staz.Ne").
  return words.replace(/\b([A-Z][a-z]*)\.(Za|Zza|Go|Le|So|Ne|Lo|Li|Ni)\b/g, (match, first, second) => first + "." + second.toLowerCase());
}

// I file COTRAL scrivono "COMUNE | Luogo": sullo schermo e' piu' naturale "Luogo, Comune".
function prettyCotralName(value) {
  const parts = String(value || "").split("|").map((part) => part.trim()).filter(Boolean);
  if (parts.length < 2) return prettyName(parts[0] || value);
  const town = prettyName(parts[0]);
  const place = prettyName(parts.slice(1).join(" "));
  return place + ", " + town;
}

// I feed chiamano le metro "MEA", "MEB1": sulle banchine e sui cartelli c'e' scritto MA, MB1.
function prettyLineName(value) {
  const text = String(value || "").trim().toUpperCase();
  const metro = /^ME([ABC]1?)$/.exec(text);
  if (metro) return "M" + metro[1];
  return text.replace(/^0+(?=\d)/, "");
}

// Il colore segue le linee vere: metro A arancio, B blu, C verde; COTRAL blu scuro; bus in grigio.
function lineTone(row) {
  if (row.rail) return "tone-rail";
  const line = prettyLineName(row.line);
  if (line === "MA") return "tone-ma";
  if (line === "MB" || line === "MB1") return "tone-mb";
  if (line === "MC") return "tone-mc";
  if (row.operator === "COTRAL") return "tone-cotral";
  return "tone-bus";
}

/* ------------------------------------------------------------------ *
 * Lettura dei file GTFS (.txt)
 * ------------------------------------------------------------------ */

function parseCsvLine(line) {
  const output = [];
  let current = "";
  let quoted = false;
  const text = String(line || "");
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (char === '"' && quoted && text[index + 1] === '"') {
      current += '"';
      index += 1;
      continue;
    }
    if (char === '"') {
      quoted = !quoted;
      continue;
    }
    if (char === "," && !quoted) {
      output.push(current.trim());
      current = "";
      continue;
    }
    current += char;
  }
  output.push(current.trim());
  return output;
}

// Regge tutti e due i dialetti dei file: stops.txt (LF, virgolette solo sui nomi)
// e cotral_stops.txt (BOM iniziale, CRLF, tutti i campi tra virgolette).
function parseCsv(text) {
  const lines = String(text || "")
    .replace(/^﻿/, "")
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .split("\n")
    .filter((line) => line.trim());
  if (!lines.length) return [];
  const headers = parseCsvLine(lines[0]).map((value) => value.trim());
  return lines.slice(1).map((line) => {
    const values = parseCsvLine(line);
    const row = {};
    headers.forEach((header, index) => {
      row[header] = values[index] === undefined ? "" : values[index];
    });
    return row;
  });
}

function metroLineFromStopId(stopId) {
  const raw = String(stopId || "").toUpperCase();
  if (raw.startsWith("C")) return "C";
  if (raw.startsWith("B1")) return "B1";
  if (raw.startsWith("B")) return "B";
  if (raw.startsWith("A")) return "A";
  return "";
}

// Senza stop_times.txt non si sa quali linee servono la fermata: la metro si riconosce dal
// codice (AD12, BP8...), tutto il resto e' superficie.
function isMetroStopId(stopId) {
  return /^[ABC][A-Z0-9]+$/.test(String(stopId || "").trim().toUpperCase());
}

function parseAtacStops(rows) {
  const stops = [];
  rows.forEach((row) => {
    const stopId = String(row.stop_id || "").trim();
    const lat = numberOrNull(row.stop_lat);
    const lon = numberOrNull(row.stop_lon);
    if (!stopId || lat === null || lon === null) return;
    const code = String(row.stop_code || stopId).trim();
    const metro = isMetroStopId(stopId);
    stops.push({
      id: "atac:" + stopId,
      operator: "ATAC",
      feed: ATAC_FEED,
      stopId,
      code,
      name: prettyName(cleanStopName(row.stop_name || "Fermata", code)),
      lat,
      lon,
      mode: metro ? "Metro" : "Bus",
      metroLine: metro ? metroLineFromStopId(stopId) : "",
    });
  });

  // Le banchine della metro diventano una stazione sola: i file ATAC non hanno parent_station,
  // quindi si raggruppa per nome + linea (Termini A e Termini B restano due stazioni distinte).
  const stations = new Map();
  const plain = [];
  stops.forEach((stop) => {
    if (stop.mode !== "Metro") {
      plain.push(stop);
      return;
    }
    const key = normalizeText(stop.name) + "|" + stop.metroLine;
    if (!stations.has(key)) stations.set(key, []);
    stations.get(key).push(stop);
  });

  stations.forEach((children, key) => {
    const first = children[0];
    const sorted = children.slice().sort((a, b) => a.stopId.localeCompare(b.stopId));
    plain.push({
      id: "metro:" + key,
      operator: "ATAC",
      feed: ATAC_FEED,
      stopId: first.stopId,
      code: "Metro " + first.metroLine,
      name: first.name,
      lat: sorted.reduce((sum, item) => sum + item.lat, 0) / sorted.length,
      lon: sorted.reduce((sum, item) => sum + item.lon, 0) / sorted.length,
      mode: "MetroStation",
      metroLine: first.metroLine,
      children: sorted,
    });
  });

  return plain;
}

function parseCotralStops(rows) {
  const stops = [];
  rows.forEach((row) => {
    const stopId = String(row.stop_id || "").trim();
    const lat = numberOrNull(row.stop_lat);
    const lon = numberOrNull(row.stop_lon);
    if (!stopId || lat === null || lon === null) return;
    stops.push({
      id: "cotral:" + stopId,
      operator: "COTRAL",
      feed: COTRAL_FEED,
      stopId,
      code: stopId,
      name: prettyCotralName(cleanStopName(row.stop_name || "Fermata Cotral", stopId)),
      lat,
      lon,
      mode: "Cotral",
      metroLine: "",
    });
  });
  return stops;
}

// data/stazioni.json: [nome, id, lat, lon, tipo] con tipo "fs" / "fs+" (Trenitalia, "+" con alta
// velocita'), "rl" (Roma-Lido), "rv" (Roma-Viterbo) o "rv0": stazioni della Roma-Viterbo che esistono
// (OpenStreetMap, gestore ASTRAL) ma che il feed COTRAL attuale non ha (oggi le 7 piu' a nord, da Sacrofano a Santa Lucia).
function parseStations(rows) {
  return rows.map(([rawName, id, lat, lon, kind]) => {
    const noService = kind === "rv0";
    const type = noService ? "rv" : kind;
    const fs = type === "fs" || type === "fs+";
    return {
      id: "treno:" + id,
      operator: fs ? "Trenitalia" : "COTRAL",
      feed: fs ? TRAIN_FEED : FERRO_FEED,
      stopId: id,
      code: "",
      name: prettyName(String(rawName).replace(/\s+LL$/, "")),
      lat,
      lon,
      mode: "Train",
      rail: type,
      noService,
      metroLine: "",
    };
  });
}

function withSearchText(stop) {
  const childCodes = (stop.children || []).map((child) => child.code + " " + child.stopId).join(" ");
  const extra = stop.mode === "Train" ? "stazione treno treni ferrovia " + (stop.rail === "rl" ? "metromare lido" : stop.rail === "rv" ? "roma viterbo" : "fs fl") : "";
  stop.search = normalizeText([stop.code, stop.stopId, stop.name, stop.operator, stop.metroLine, childCodes, extra].join(" "));
  return stop;
}

// Le fermate arrivano in tre file JSON gia' puliti (ricavati da stops.txt e cotral_stops.txt con
// strumenti/fermate.js): prima Roma (ATAC e metro, ~140 KB compressi), poi COTRAL e stazioni.
async function readJson(path) {
  const response = await fetch(path, { cache: "force-cache" });
  if (!response.ok) throw new Error("non riesco a leggere " + path + " (HTTP " + response.status + ")");
  return response.json();
}

function romaStopsFromFile(data) {
  const atac = data.atac.map(([stopId, code, name, lat, lon]) => ({
    id: "atac:" + stopId, operator: "ATAC", feed: ATAC_FEED, stopId, code: code || stopId, name,
    lat: lat / 1e5, lon: lon / 1e5, mode: "Bus", metroLine: "",
  }));
  const metro = data.metro.map(([name, line, lat, lon, stopId, children]) => ({
    id: "metro:" + normalizeText(name) + "|" + line, operator: "ATAC", feed: ATAC_FEED, stopId, code: "Metro " + line, name,
    lat: lat / 1e5, lon: lon / 1e5, mode: "MetroStation", metroLine: line,
    children: children.map(([childId, childCode, childLat, childLon, childLine]) => ({
      id: "atac:" + childId, operator: "ATAC", feed: ATAC_FEED, stopId: childId, code: childCode, name,
      lat: childLat / 1e5, lon: childLon / 1e5, mode: "Metro", metroLine: childLine,
    })),
  }));
  return atac.concat(metro).map(withSearchText);
}

function cotralStopsFromFile(rows) {
  return rows.map(([stopId, name, lat, lon]) => withSearchText({
    id: "cotral:" + stopId, operator: "COTRAL", feed: COTRAL_FEED, stopId, code: stopId, name,
    lat: lat / 1e5, lon: lon / 1e5, mode: "Cotral", metroLine: "",
  }));
}

// Aggiunge fermate a quelle gia' note e ridisegna quello che le mostra.
function addStops(list) {
  list.forEach((stop) => {
    state.stops.push(stop);
    state.byId.set(stop.id, stop);
    (stop.children || []).forEach((child) => platformToStation.set(child.stopId, stop));
  });
  buildGrid(state.stops);
  refreshMarkers();
  if (!$("#view-list").hidden) renderList();
}


/* ------------------------------------------------------------------ *
 * Orari da Transitland (interrogata con lo stop_id della fermata)
 * ------------------------------------------------------------------ */

let proxyAvailable = null; // null = da scoprire, true = funzione Netlify attiva, false = chiamata diretta

function departureParams(windowMinutes) {
  return {
    relative_date: "today",
    next: String(Math.max(10, windowMinutes) * 60),
    // Con use_service_window=true Transitland risponde con lo stesso giorno della settimana ma di
    // un'altra data: tornavano le corse di sette giorni dopo, e senza nessuna previsione in tempo reale.
    use_service_window: "false",
    limit: "80",
    include_alerts: "false",
  };
}


// Chiede qualcosa a Transitland: dalla funzione Netlify (la chiave sta sul server, mai nel codice).
// Senza funzione (sito aperto in locale) prova direttamente; se Transitland rifiuta, l'app usa Transitous.
async function requestTransitland(proxyQuery, directPath) {
  if (proxyAvailable !== false) {
    // Un errore momentaneo (500 di Transitland, rete che cade, funzione che si sveglia) non deve spegnere la
    // funzione per tutta la sessione: si riprova una volta, poi l'errore passa a chi chiama (che usa Transitous).
    // Solo un 404/405 vuol dire "la funzione non c'e'" (sito aperto in locale).
    let lastError = null;
    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        const response = await fetch(PROXY_URL + "?" + proxyQuery.toString());
        if (response.ok) {
          proxyAvailable = true;
          return response.json();
        }
        if (response.status === 404 || response.status === 405) {
          proxyAvailable = false;
          lastError = null;
          break;
        }
        lastError = new Error("il servizio orari ha risposto " + response.status);
        if (response.status < 500 && response.status !== 429) break;
      } catch (error) {
        lastError = error;
      }
      if (attempt === 0) await new Promise((resolve) => setTimeout(resolve, 700));
    }
    if (proxyAvailable !== false) throw lastError || new Error("il servizio orari non risponde");
  }

  const response = await fetch(TRANSITLAND_BASE + directPath, {
    headers: { Accept: "application/json" },
  });
  if (response.status === 401 || response.status === 403) throw new Error("Transitland non risponde dal browser: si usa Transitous");
  if (!response.ok) throw new Error("Transitland ha risposto " + response.status);
  return response.json();
}

async function requestDepartures(stop, params) {
  const key = stop.feed + ":" + stop.stopId;
  const query = new URLSearchParams(params);
  const proxyQuery = new URLSearchParams(params);
  proxyQuery.set("stop", key);
  const encodedKey = key.split(":").map(encodeURIComponent).join(":");
  return requestTransitland(proxyQuery, "/stops/" + encodedKey + "/departures?" + query.toString());
}

// Tutte le fermate di una corsa, in ordine, con i loro orari: e' da qui che escono le fermate successive.
const tripCache = new Map();

async function requestTrip(routeId, tripId) {
  const cacheKey = routeId + "/" + tripId;
  if (tripCache.has(cacheKey)) return tripCache.get(cacheKey);
  const proxyQuery = new URLSearchParams({ route: String(routeId), trip: String(tripId) });
  const payload = await requestTransitland(proxyQuery, "/routes/" + encodeURIComponent(routeId) + "/trips/" + encodeURIComponent(tripId));
  const trip = Array.isArray(payload?.trips) ? payload.trips[0] : null;
  if (!trip || !Array.isArray(trip.stop_times)) throw new Error("corsa non trovata");
  tripCache.set(cacheKey, trip);
  return trip;
}

function collectDepartures(payload) {
  if (Array.isArray(payload?.departures)) return payload.departures;
  if (Array.isArray(payload?.stops)) {
    return payload.stops.flatMap((stop) => (Array.isArray(stop?.departures) ? stop.departures : []));
  }
  return [];
}

function parseIsoInstant(value) {
  if (!value) return null;
  const time = Date.parse(value);
  return Number.isFinite(time) ? new Date(time) : null;
}

// Trasforma una partenza grezza in una riga da mostrare.
function mapDeparture(raw, stop, platformLabel) {
  const scheduledIso = raw?.departure?.scheduled_local || raw?.arrival?.scheduled_local || null;
  const estimatedIso = raw?.departure?.estimated_local || raw?.arrival?.estimated_local || null;
  const scheduledClock = raw?.departure?.scheduled || raw?.departure_time || raw?.arrival?.scheduled || null;
  const delay = raw?.departure?.delay ?? raw?.arrival?.delay ?? null;
  const relationship = String(raw?.schedule_relationship || "").toUpperCase();
  const isStatic = relationship === "STATIC" || relationship === "NO_DATA";

  const today = romeDateString();
  const serviceDate = /^\d{4}-\d{2}-\d{2}$/.test(String(raw?.service_date || "")) ? raw.service_date : today;
  // Se il feed non copre oggi, Transitland risponde con un giorno equivalente di un'altra data:
  // l'orario vale come indicazione, quindi lo si riporta a oggi invece di mostrarlo fra mesi.
  const approximate = Math.abs(daysBetweenIsoDates(serviceDate, today)) > 1;

  let date = null;
  if (!approximate) {
    date = parseIsoInstant(estimatedIso) || parseIsoInstant(scheduledIso);
  }
  if (!date) {
    const seconds = clockToSeconds(scheduledClock);
    if (seconds === null) return null;
    // Differenza rispetto all'orologio di Roma: niente conti sui fusi, va bene anche dopo la mezzanotte.
    let delta = seconds - romeSecondsOfDay();
    if (delta < -6 * 3600) delta += 86400;
    date = new Date(Date.now() + delta * 1000);
  }

  const isRealtime = !approximate && !isStatic && Boolean(estimatedIso || (delay !== null && delay !== undefined));
  const scheduledDate = parseIsoInstant(scheduledIso);
  const line = String(
    raw?.trip?.route?.route_short_name || raw?.trip?.route?.route_long_name || raw?.trip?.route?.route_id || "",
  ).trim();
  const shortLine = prettyLineName(line);
  const escapedLine = shortLine.replace(/[.*+?^${}()|[\]\\]/g, (char) => "\\" + char);
  const lineSuffix = new RegExp("\\s*\\(" + escapedLine + "\\)\\s*$", "i");
  const destination = String(raw?.trip?.trip_headsign || raw?.stop_headsign || raw?.trip?.route?.route_long_name || "")
    .replace(/\s*#\s*\S+\s*$/, "")
    // La linea e' gia' scritta nella targhetta accanto: "Anagnina (MA)" diventa "Anagnina".
    .replace(lineSuffix, "")
    .trim();

  // Di quanto il mezzo e' avanti o indietro rispetto al programma: serve per stimare le fermate dopo.
  const estimatedDate = parseIsoInstant(estimatedIso);
  const offsetSeconds = isRealtime && estimatedDate && scheduledDate
    ? Math.round((estimatedDate.getTime() - scheduledDate.getTime()) / 1000)
    : 0;

  return {
    key: [raw?.trip?.trip_id || "", line, destination, formatClock(date), platformLabel || ""].join("|"),
    routeId: raw?.trip?.route?.id || null,
    tripId: raw?.trip?.id || null,
    gtfsTripId: raw?.trip?.trip_id || null,
    directionId: raw?.trip?.direction_id ?? null,
    stopSequence: Number.isFinite(Number(raw?.stop_sequence)) ? Number(raw.stop_sequence) : null,
    fromStopId: stop.stopId,
    fromFeed: stop.feed,
    offsetSeconds,
    line: prettyLineName(line) || "-",
    operator: stop.operator,
    destination: prettyName(destination) || "Direzione sconosciuta",
    platformLabel: platformLabel || "",
    date,
    displayTime: formatClock(date),
    scheduledTime: scheduledDate ? formatClock(scheduledDate) : null,
    delayMinutes: delay === null || delay === undefined ? null : Math.round(delay / 60),
    isRealtime,
    approximate,
  };
}

function sortAndDedupe(rows, windowMinutes) {
  const now = Date.now();
  const end = now + windowMinutes * 60000;
  const seen = new Map();
  rows
    .filter((row) => row && row.date.getTime() > now - 60000 && row.date.getTime() <= end)
    .sort((a, b) => a.date - b.date)
    .forEach((row) => {
      const existing = seen.get(row.key);
      if (!existing || (row.isRealtime && !existing.isRealtime)) seen.set(row.key, row);
    });
  return Array.from(seen.values()).sort((a, b) => a.date - b.date);
}

// Da ottobre 2026 Transitland scarica di nuovo gli orari COTRAL aggiornati. I COTRAL passano di rado:
// si guarda avanti almeno due ore, anche se nelle impostazioni c'e' meno.
const COTRAL_WINDOW_MINUTES = 120;

// Tempo reale COTRAL: COTRAL non lo pubblica, lo ricava e lo pubblica BusOne (busone.app) in GTFS-Realtime,
// gratis per uso personale e non commerciale, con attribuzione. Le corse hanno gli stessi trip_id del GTFS
// COTRAL di Transitland. Il file (~160 KB compresso) si scarica solo con una fermata COTRAL aperta,
// al massimo una volta ogni 30 secondi.
const BUSONE_TRIP_UPDATES = "https://proxy.busone.app/cotral/gtfs-rt/trip-updates.json";
let busoneCache = { at: 0, promise: null };

function busoneTripUpdates() {
  if (busoneCache.promise && Date.now() - busoneCache.at < 30000) return busoneCache.promise;
  busoneCache = {
    at: Date.now(),
    promise: fetch(BUSONE_TRIP_UPDATES, {
      headers: {
        // BusOne chiede a chi usa i dati di presentarsi: app, contatto e tipo di uso.
        "X-BusOne-Client": "Rome Stop (https://github.com/pietrosaviotti/rome-stop)",
        "X-BusOne-Use": "personal",
      },
    })
      .then((response) => {
        if (!response.ok) throw new Error("BusOne " + response.status);
        return response.json();
      })
      .then((payload) => {
        const byTrip = new Map();
        (payload.entity || []).forEach((entity) => {
          const update = entity.tripUpdate;
          if (update && update.trip && update.trip.tripId) byTrip.set(update.trip.tripId, update);
        });
        return byTrip;
      })
      .catch((error) => {
        busoneCache = { at: 0, promise: null };
        throw error;
      }),
  };
  return busoneCache.promise;
}

// Sposta la partenza sull'orario stimato, se BusOne ha la corsa e la fermata (o almeno il ritardo della corsa).
function withBusoneRealtime(row, stop, byTrip) {
  const update = row.gtfsTripId ? byTrip.get(row.gtfsTripId) : null;
  if (!update) return row;
  const stopUpdate = (update.stopTimeUpdate || []).find((item) => item.stopId === stop.stopId);
  const event = stopUpdate && (stopUpdate.departure || stopUpdate.arrival);
  let date = null;
  let delay = null;
  if (event && event.time) {
    date = new Date(Number(event.time) * 1000);
    delay = Number.isFinite(Number(event.delay)) ? Number(event.delay) : null;
  } else if (Number.isFinite(Number(update.delay))) {
    delay = Number(update.delay);
    date = new Date(row.date.getTime() + (delay - (row.offsetSeconds || 0)) * 1000);
  }
  if (!date || Number.isNaN(date.getTime())) return row;
  return Object.assign({}, row, {
    date,
    displayTime: formatClock(date),
    isRealtime: true,
    delayMinutes: delay === null ? row.delayMinutes : Math.round(delay / 60),
    offsetSeconds: delay === null ? row.offsetSeconds : delay,
  });
}

function isCotral(stop) {
  return stop && stop.feed === COTRAL_FEED;
}

// Le linee FL non hanno il nome nei dati Trenitalia ("REG"): si riconoscono dai capolinea.
const FL_TERMINI = [
  ["FL1", ["fiumicino aeroporto", "orte", "fara sabina", "poggio mirteto", "monterotondo", "gallese", "civita castellana"]],
  ["FL2", ["tivoli", "guidonia", "lunghezza", "bagni di tivoli", "avezzano", "mandela", "arsoli", "carsoli", "sulmona", "pescara"]],
  ["FL3", ["viterbo", "cesano", "bracciano", "capranica", "anguillara", "vigna di valle", "oriolo"]],
  ["FL4", ["frascati", "albano", "velletri"]],
  ["FL5", ["civitavecchia", "ladispoli", "cerveteri", "santa marinella", "montalto"]],
  ["FL6", ["cassino", "frosinone", "colleferro", "valmontone", "anagni", "labico", "zagarolo", "isernia", "boiano", "campobasso"]],
  ["FL7", ["latina", "formia", "minturno", "sezze", "priverno", "fondi", "cisterna", "monte s biagio"]],
  ["FL8", ["nettuno", "anzio", "aprilia", "campoleone"]],
];

function trainLine(stopTime) {
  const short = String(stopTime.routeShortName || stopTime.displayName || "").toUpperCase();
  const ends = [stopTime.tripTo?.name, stopTime.tripFrom?.name].map((name) => normalizeText(name || ""));
  if (/italo/i.test(stopTime.agencyName || "")) return "Italo";
  if (ends.some((name) => name.startsWith("fiumicino aeroporto")) && ends.some((name) => name === "roma termini") && short === "RV") return "Leonardo";
  if (stopTime.mode === "REGIONAL_RAIL" || short === "REG" || short === "RV") {
    for (const name of ends) {
      if (!name || name.startsWith("roma ")) continue;
      const found = FL_TERMINI.find(([, termini]) => termini.some((terminus) => name.startsWith(terminus)));
      if (found) return found[0];
    }
  }
  return short || "Treno";
}

// Partenze da una stazione Trenitalia: Transitous ha orari, binario e tempo reale.
// options.exact: solo questa fermata (Transitous unisce le fermate con nomi simili: a Flaminio anche la metro A).
// options.arrivals: anche i treni che qui finiscono la corsa ("Arriva da ...").
async function loadTrainDepartures(stop, windowMinutes, options = {}) {
  const stopId = options.stopId || stop.stopId;
  const params = new URLSearchParams({ stopId, n: "60", window: String(Math.max(60, windowMinutes) * 60) });
  if (options.arrivals) params.set("both", "true");
  const response = await fetch(TRANSITOUS + "/v5/stoptimes?" + params.toString());
  if (!response.ok) throw new Error("Transitous ha risposto " + response.status);
  const payload = await response.json();
  const seen = new Set();
  const rows = (payload.stopTimes || []).map((stopTime) => {
    const place = stopTime.place || {};
    if (options.exact && place.stopId !== stopId) return null;
    const iso = place.departure || place.arrival;
    const scheduledIso = place.scheduledDeparture || place.scheduledArrival || iso;
    const endsHere = !place.departure;
    if (!iso || (endsHere && !options.arrivals)) return null; // un treno che qui finisce la corsa non e' una partenza
    // Con "both" lo stesso treno puo' comparire due volte (arrivo e partenza): basta una.
    if (seen.has(stopTime.tripId)) return null;
    seen.add(stopTime.tripId);
    const date = new Date(iso);
    const scheduled = new Date(scheduledIso);
    const delaySeconds = Math.round((date - scheduled) / 1000);
    return {
      key: stopTime.tripId + "|" + iso,
      routeId: null,
      tripId: null,
      transitousTripId: stopTime.tripId,
      gtfsTripId: null,
      stopSequence: null,
      fromStopId: stopId,
      fromFeed: TRAIN_FEED,
      offsetSeconds: stopTime.realTime ? delaySeconds : 0,
      line: options.line ? options.line(stopTime) : trainLine(stopTime),
      operator: options.operator || "Trenitalia",
      rail: true,
      destination: endsHere
        ? "Arriva da " + (prettyName(stopTime.tripFrom?.name || "") || "capolinea")
        : prettyName(stopTime.headsign || stopTime.tripTo?.name || "") || "Direzione sconosciuta",
      platformLabel: "",
      track: place.track || place.scheduledTrack || "",
      trainNumber: stopTime.tripShortName || "",
      cancelled: Boolean(stopTime.cancelled || stopTime.tripCancelled || place.cancelled),
      date,
      displayTime: formatClock(date),
      scheduledTime: formatClock(scheduled),
      delayMinutes: stopTime.realTime ? Math.round(delaySeconds / 60) : null,
      isRealtime: Boolean(stopTime.realTime),
      approximate: false,
    };
  }).filter(Boolean);
  return sortAndDedupe(rows, Math.max(60, windowMinutes));
}

// Roma-Lido e Roma-Viterbo: Transitland ha gli orari ma non la direzione scritta; la si legge
// dall'ultima fermata di una corsa per direzione (una richiesta per direzione, poi resta in memoria).
const FERRO_LINES = { ROMALIDO: "Lido", RVURB: "RV", RVEXT: "RV" };
const ferroTerminus = new Map();

async function loadFerroDepartures(stop, windowMinutes) {
  const window = Math.max(windowMinutes, 60);
  const payload = await requestDepartures(stop, departureParams(window));
  const raw = collectDepartures(payload);
  const rows = raw.map((item) => {
    const row = mapDeparture(item, stop, "");
    if (!row || row.approximate) return null;
    const short = String(item?.trip?.route?.route_short_name || "").toUpperCase();
    row.line = FERRO_LINES[short] || row.line;
    row.rail = true;
    // Senza destinazione il dato mette il nome della linea ("Metromare"): la direzione la si ricava sotto.
    if (!item?.trip?.trip_headsign) row.destination = "Direzione sconosciuta";
    return row;
  }).filter(Boolean);

  const unknown = new Map();
  rows.forEach((row) => {
    if (row.destination !== "Direzione sconosciuta" || !row.routeId || !row.tripId) return;
    const key = row.routeId + "|" + row.directionId;
    if (!ferroTerminus.has(key) && !unknown.has(key)) unknown.set(key, row);
  });
  await Promise.all(Array.from(unknown.entries()).map(async ([key, row]) => {
    try {
      const trip = await requestTrip(row.routeId, row.tripId);
      const stops = trip.stop_times.slice().sort((a, b) => a.stop_sequence - b.stop_sequence);
      const last = stops[stops.length - 1];
      ferroTerminus.set(key, prettyName(last?.stop?.stop_name || ""));
    } catch (error) {
      ferroTerminus.set(key, "");
    }
  }));
  rows.forEach((row) => {
    const name = ferroTerminus.get(row.routeId + "|" + row.directionId);
    if (row.destination === "Direzione sconosciuta" && name) row.destination = name;
  });
  return sortAndDedupe(rows, window);
}

// Una fermata normale e' una sola chiamata; una stazione della metro sono le sue banchine.
async function loadDepartures(stop, windowMinutes) {
  if (stop.feed === TRAIN_FEED) return loadTrainDepartures(stop, windowMinutes);
  if (stop.noService) return [];
  if (stop.feed === FERRO_FEED) {
    // Da ottobre 2026 Metromare e Roma-Viterbo sono anche su Transitous, con le destinazioni scritte;
    // se non risponde, restano gli orari di Transitland.
    try {
      return await loadTrainDepartures(stop, windowMinutes, {
        stopId: "it-Lazio-Cotral-Ferrovie_" + stop.stopId,
        exact: true,
        arrivals: true,
        operator: "COTRAL",
        line: (stopTime) => FERRO_LINES[String(stopTime.routeShortName || "").toUpperCase()] || stopTime.routeShortName || "Treno",
      });
    } catch (error) {
      return loadFerroDepartures(stop, windowMinutes);
    }
  }
  if (isCotral(stop)) {
    const cotralWindow = Math.max(windowMinutes, COTRAL_WINDOW_MINUTES);
    const [payload, byTrip] = await Promise.all([
      requestDepartures(stop, departureParams(cotralWindow)),
      // Senza tempo reale gli orari programmati bastano: un errore di BusOne non blocca la scheda.
      busoneTripUpdates().catch(() => null),
    ]);
    const rows = collectDepartures(payload)
      .map((item) => mapDeparture(item, stop, ""))
      .filter((row) => row && !row.approximate)
      .map((row) => (byTrip ? withBusoneRealtime(row, stop, byTrip) : row));
    return sortAndDedupe(rows, cotralWindow);
  }

  const targets = stop.mode === "MetroStation" && stop.children?.length
    ? stop.children.map((child) => ({ stop: child, label: child.code }))
    : [{ stop, label: "" }];

  const results = await Promise.all(
    targets.map(async ({ stop: target, label }) => {
      let rows = null;
      try {
        const payload = await requestDepartures(target, departureParams(windowMinutes));
        // Il calendario ATAC e' aggiornato: se oggi non passa niente (una linea sospesa, come il tram a
        // Rossini) la scheda resta vuota, invece di ripescare corse di un altro giorno segnate con "~".
        rows = collectDepartures(payload)
          .map((item) => mapDeparture(item, target, label))
          .filter((row) => row && !row.approximate);
      } catch (error) {
        console.warn("Transitland non risponde per", target.stopId, error);
      }
      // Transitland non ha tutte le fermate (a dicembre 2026 mancavano Termini 05000 e altre: 3 su 40 nel campione)
      // e puo' non rispondere (chiave rifiutata, troppe richieste): in quel caso gli orari li da' Transitous.
      if (!rows || !rows.length) {
        try {
          rows = await loadAtacFromTransitous(target, windowMinutes, label);
        } catch (error) {
          if (rows === null) throw error; // ne' l'una ne' l'altra: la scheda dice che gli orari non ci sono
          rows = [];
        }
      }
      return rows;
    }),
  );

  return sortAndDedupe(results.flat(), windowMinutes);
}

// Le partenze di una fermata ATAC da Transitous, con le stesse righe di Transitland. L'identificativo della corsa
// di Transitous finisce con il trip_id del GTFS ("...it-Lazio-Rome_0#589-12"), che serve per l'affollamento.
async function loadAtacFromTransitous(stop, windowMinutes, label) {
  const stopId = "it-Lazio-Rome_" + stop.stopId;
  const params = new URLSearchParams({ stopId, n: "60", window: String(Math.max(60, windowMinutes) * 60) });
  const response = await fetch(TRANSITOUS + "/v5/stoptimes?" + params.toString());
  if (!response.ok) throw new Error("Transitous ha risposto " + response.status);
  const payload = await response.json();
  const rows = (payload.stopTimes || []).map((stopTime) => {
    const place = stopTime.place || {};
    if (place.stopId !== stopId || !place.departure) return null;
    const date = new Date(place.departure);
    const scheduled = new Date(place.scheduledDeparture || place.departure);
    const delaySeconds = Math.round((date - scheduled) / 1000);
    const line = prettyLineName(stopTime.routeShortName || stopTime.displayName || "") || "-";
    return {
      key: stopTime.tripId + "|" + place.departure,
      routeId: null,
      tripId: null,
      transitousTripId: stopTime.tripId,
      gtfsTripId: String(stopTime.tripId).split("it-Lazio-Rome_")[1] || null,
      directionId: null,
      stopSequence: null,
      fromStopId: stop.stopId,
      fromFeed: stop.feed,
      offsetSeconds: stopTime.realTime ? delaySeconds : 0,
      line,
      operator: stop.operator,
      destination: prettyName(stopTime.headsign || stopTime.tripTo?.name || "") || "Direzione sconosciuta",
      platformLabel: label || "",
      cancelled: Boolean(stopTime.cancelled || stopTime.tripCancelled || place.cancelled),
      date,
      displayTime: formatClock(date),
      scheduledTime: formatClock(scheduled),
      delayMinutes: stopTime.realTime ? Math.round(delaySeconds / 60) : null,
      isRealtime: Boolean(stopTime.realTime),
      approximate: false,
    };
  }).filter((row) => row && !row.cancelled);
  return sortAndDedupe(rows, Math.max(60, windowMinutes));
}

/* ------------------------------------------------------------------ *
 * Stato salvato nel telefono
 * ------------------------------------------------------------------ */

function readStorage(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch (error) {
    return fallback;
  }
}

function writeStorage(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (error) {
    // Spazio pieno o navigazione privata: le preferenze non si salvano, l'app funziona lo stesso.
  }
}

const state = {
  stops: [],
  byId: new Map(),
  favorites: readStorage(STORAGE.favorites, {}),
  settings: Object.assign(
    { windowMinutes: 60, refreshSeconds: 30, theme: "auto", locationAllowed: false, haptics: true },
    readStorage(STORAGE.settings, {}),
  ),
  position: null,
  filter: "tutte",
  query: "",
  openStop: null,
  directionFilter: "",
  refreshTimer: null,
};

function isFavorite(stop) {
  return Boolean(state.favorites[stop.id]);
}

function toggleFavorite(stop) {
  if (state.favorites[stop.id]) delete state.favorites[stop.id];
  else state.favorites[stop.id] = true;
  writeStorage(STORAGE.favorites, state.favorites);
}

function saveSettings() {
  writeStorage(STORAGE.settings, state.settings);
}


/* ------------------------------------------------------------------ *
 * Tema
 * ------------------------------------------------------------------ */

const THEMES = [
  { value: "auto", label: "Automatico" },
  { value: "light", label: "Chiaro" },
  { value: "dark", label: "Scuro" },
];

// Colore della barra dell'orologio di iOS: bianco sul chiaro, blu notte sullo scuro.
const BAR_LIGHT = "#ffffff";
const BAR_DARK = "#101c33";

// Colore della striscia dell'orologio. Da iOS 26 Safari non legge piu' theme-color: usa lo sfondo del
// body, o un elemento fixed largo quanto lo schermo se ce n'e' uno in cima (per questo l'impianto
// della pagina non ne ha: vedi il commento su body in styles.css).
function setBarColor(color) {
  // iOS 26: la striscia e' lo sfondo del body. Scriverlo direttamente nello stile la ridipinge subito
  // (col solo cambio della variabile CSS iOS puo' aspettare il ridisegno successivo).
  document.body.style.backgroundColor = color;
  // iOS fino al 18 e Android usano ancora theme-color.
  const meta = document.getElementById("theme-color");
  if (meta) meta.setAttribute("content", color);
}

function darkNow() {
  if (state.settings.theme === "dark") return true;
  if (state.settings.theme === "light") return false;
  return window.matchMedia("(prefers-color-scheme: dark)").matches;
}

function applyTheme() {
  const root = document.documentElement;
  if (state.settings.theme === "auto") root.removeAttribute("data-theme");
  else root.setAttribute("data-theme", state.settings.theme);

  const dark = darkNow();
  setBarColor(dark ? BAR_DARK : BAR_LIGHT);
  if (map) {
    applyTiles();
    refreshMarkers();
  }
}

/* ------------------------------------------------------------------ *
 * Mappa
 * ------------------------------------------------------------------ */

let map = null;
let markerLayer = null;
let meMarker = null;
const grid = new Map(); // indice a celle: con 21.000 fermate scorrerle tutte a ogni spostamento e' troppo
const CELL = 0.01;

// Mappa calma: colori spenti, cosi' fermate, linee e percorsi sono le cose che si vedono.
// Sul tema scuro la base si ridipinge in map-adapter.js.
function applyTiles() {
  if (map) map.setDark(darkNow());
}

function cellKey(lat, lon) {
  return Math.floor(lat / CELL) + ":" + Math.floor(lon / CELL);
}

function buildGrid(stops) {
  grid.clear();
  stops.forEach((stop) => {
    const key = cellKey(stop.lat, stop.lon);
    if (!grid.has(key)) grid.set(key, []);
    grid.get(key).push(stop);
  });
}

function stopsInBounds(bounds) {
  const south = bounds.getSouth();
  const north = bounds.getNorth();
  const west = bounds.getWest();
  const east = bounds.getEast();
  const found = [];
  for (let row = Math.floor(south / CELL); row <= Math.floor(north / CELL); row += 1) {
    for (let col = Math.floor(west / CELL); col <= Math.floor(east / CELL); col += 1) {
      const cell = grid.get(row + ":" + col);
      if (!cell) continue;
      cell.forEach((stop) => {
        if (stop.lat >= south && stop.lat <= north && stop.lon >= west && stop.lon <= east) found.push(stop);
      });
      if (found.length > MAX_MARKERS * 4) return found;
    }
  }
  return found;
}

// Gli stessi colori delle linee vere, gli stessi del logo.
const TONES = {
  "tone-ma": "#e08a2e",
  "tone-mb": "#2f7fd1",
  "tone-mc": "#4e9a5f",
  "tone-cotral": "#1b2e4f",
  "tone-bus": "#7c8aa3",
  "tone-rail": "#b4235a",
  "tone-tram": "#14917e",
};

// Miniature dei mezzi dentro i segnaposto delle fermate (si vedono avvicinandosi sulla mappa).
const STOP_GLYPHS = {
  bus: '<path fill-rule="evenodd" d="M7 3h10a2.5 2.5 0 0 1 2.5 2.5V16a2 2 0 0 1-1.5 1.94V20.5a1 1 0 0 1-1 1h-1a1 1 0 0 1-1-1V18H9.5v2.5a1 1 0 0 1-1 1h-1a1 1 0 0 1-1-1v-2.56A2 2 0 0 1 5 16V5.5A2.5 2.5 0 0 1 7 3Zm-.5 3.5V11h11V6.5h-11ZM8 13.5a1.25 1.25 0 1 0 0 2.5 1.25 1.25 0 0 0 0-2.5Zm8 0a1.25 1.25 0 1 0 0 2.5 1.25 1.25 0 0 0 0-2.5Z"/>',
  tram: '<path fill-rule="evenodd" d="M8 1.6h8v1.4h-3.2V5H17a2.5 2.5 0 0 1 2.5 2.5V16a2.5 2.5 0 0 1-2 2.45L19 21h-2l-1.5-2.5h-7L7 21H5l1.5-2.55A2.5 2.5 0 0 1 4.5 16V7.5A2.5 2.5 0 0 1 7 5h4.2V3H8V1.6ZM7 8v4h10V8H7Zm1 6a1.25 1.25 0 1 0 0 2.5A1.25 1.25 0 0 0 8 14Zm8 0a1.25 1.25 0 1 0 0 2.5A1.25 1.25 0 0 0 16 14Z"/>',
  train: '<path fill-rule="evenodd" d="M12 2.5c-4.2 0-7 1-7 4V16a2.5 2.5 0 0 0 2 2.45L5.5 21h2L9 18.5h6L16.5 21h2L17 18.45A2.5 2.5 0 0 0 19 16V6.5c0-3-2.8-4-7-4ZM6.5 7.5h11v4h-11v-4ZM8 14a1.25 1.25 0 1 0 0 2.5A1.25 1.25 0 0 0 8 14Zm8 0a1.25 1.25 0 1 0 0 2.5A1.25 1.25 0 0 0 16 14Z"/>',
  metro: '<path d="M4.5 18.5V5.5h2.6L12 12.2l4.9-6.7h2.6v13h-2.4v-8.1L12 16.2 6.9 10.4v8.1Z"/>',
};
STOP_GLYPHS.cotral = STOP_GLYPHS.bus;

// I mezzi che passano dalla fermata. data/tram.json (dal GTFS di Roma Mobilita') dice quali fermate hanno il tram.
let tramStops = null;
function stopKinds(stop) {
  if (stop.mode === "MetroStation") return ["metro"];
  if (stop.mode === "Train") return ["train"];
  if (stop.operator === "COTRAL") return ["cotral"];
  if (tramStops && tramStops.tram.has(stop.stopId)) return ["tram"];
  if (tramStops && tramStops.both.has(stop.stopId)) return ["tram", "bus"];
  return ["bus"];
}

// Le preferite sono sempre gialle, sulla mappa e negli elenchi.
const FAVORITE_COLOR = "#f2c230";

function stopTone(stop) {
  if (stop.mode === "MetroStation") return "tone-m" + String(stop.metroLine || "a").toLowerCase().charAt(0);
  if (stop.mode === "Train") return "tone-rail";
  if (stop.operator === "COTRAL") return "tone-cotral";
  if (tramStops && (tramStops.tram.has(stop.stopId) || tramStops.both.has(stop.stopId))) return "tone-tram";
  return "tone-bus";
}

function refreshMarkers() {
  if (!map || !markerLayer) return;
  markerLayer.clearLayers();
  // Con un percorso aperto sulla mappa si vede solo quello, senza i pallini di tutte le fermate;
  // nella schermata dei mezzi in tempo reale contano solo i mezzi.
  if (nav.shown || fleet.on || lineView.on) return;
  const hint = $("#map-hint");
  const far = map.getZoom() < MARKER_MIN_ZOOM;
  // Con un percorso sulla mappa l'avviso non serve.
  hint.hidden = !far || Boolean(nav.shown);

  const center = map.getCenter();
  const from = { lat: center.lat, lon: center.lng };
  // Da lontano restano solo le preferite: le tue fermate si trovano sempre.
  const inView = far
    ? state.stops.filter((stop) => isFavorite(stop) && map.getBounds().contains([stop.lat, stop.lon]))
    : stopsInBounds(map.getBounds());
  const visible = inView
    .sort((a, b) => haversineMeters(from, a) - haversineMeters(from, b))
    .slice(0, MAX_MARKERS)
    // Le preferite si disegnano per ultime, sopra le altre.
    .sort((a, b) => Number(isFavorite(a)) - Number(isFavorite(b)));

  // Piu' ci si avvicina, piu' i pallini crescono: da lontano restano puntini discreti.
  const zoom = map.getZoom();
  const base = zoom >= 18 ? 7 : zoom >= 17 ? 6 : zoom >= 16 ? 5 : 4;
  const ring = darkNow() ? BAR_DARK : "#ffffff";

  // Da vicino ogni fermata mostra il mezzo che ci passa; con troppe fermate in vista restano i pallini.
  const withGlyph = zoom >= 16 && visible.length <= 170;
  const glyphSize = zoom >= 18 ? 32 : zoom >= 17 ? 28 : 24;

  visible.forEach((stop) => {
    const station = stop.mode === "MetroStation" || stop.mode === "Train";
    const favorite = isFavorite(stop);
    if (withGlyph) {
      const kinds = stopKinds(stop);
      const height = glyphSize + (station ? 4 : 0);
      const width = kinds.length > 1 ? Math.round(height * 1.75) : height;
      const fill = favorite ? FAVORITE_COLOR : TONES[stopTone(stop)];
      const ink = favorite ? "#13284f" : "#ffffff";
      const glyphs = kinds.map((kind) => '<svg viewBox="0 0 24 24" aria-hidden="true">' + STOP_GLYPHS[kind] + "</svg>").join("");
      const icon = L.divIcon({
        className: "stop-pin" + (stop.noService && !favorite ? " is-quiet" : ""),
        html: '<span class="stop-pin-body" style="background:' + fill + ";border-color:" + ring + ";color:" + ink + '">' + glyphs + "</span>",
        iconSize: [width, height],
        iconAnchor: [width / 2, height / 2],
      });
      const pin = L.marker([stop.lat, stop.lon], { icon, keyboard: false, riseOnHover: false, zIndexOffset: favorite ? 200 : 0 });
      pin.on("click", () => openStop(stop));
      pin.bindTooltip(stop.name, { direction: "top", offset: [0, -height / 2], className: "stop-tip" });
      pin.addTo(markerLayer);
      return;
    }
    const marker = L.circleMarker([stop.lat, stop.lon], {
      radius: (station ? base + 2.5 : base) + (favorite ? 1.5 : 0),
      color: ring,
      weight: station || favorite ? 2.5 : 1.6,
      fillColor: favorite ? FAVORITE_COLOR : TONES[stopTone(stop)],
      // Stazioni dove ora non ferma nessun treno: pallino tenue.
      fillOpacity: stop.noService && !favorite ? 0.35 : 1,
    });
    marker.on("click", () => openStop(stop));
    marker.bindTooltip(stop.name, { direction: "top", offset: [0, -8], className: "stop-tip" });
    marker.addTo(markerLayer);
  });
}

// Posizioni dei COTRAL da BusOne (11 KB compressi, ogni 20 secondi solo con la mappa davanti).
// Il nome della linea arriva da data/cotral_routes.json (route_id -> sigla, da Transitland).
const BUSONE_VEHICLES = "https://proxy.busone.app/cotral/gtfs-rt/vehicle-positions.json";
const VEHICLE_MIN_ZOOM = 11;
let vehicleLayer = null;
let vehicleTimer = null;
let vehicleData = { at: 0, list: [] };
let cotralRoutes = null;

function loadCotralRoutes() {
  if (!cotralRoutes) {
    cotralRoutes = fetch("data/cotral_routes.json").then((response) => (response.ok ? response.json() : {})).catch(() => ({}));
  }
  return cotralRoutes;
}

async function fetchVehicles() {
  if (Date.now() - vehicleData.at < 15000) return vehicleData.list;
  const [response, routes] = await Promise.all([
    fetch(BUSONE_VEHICLES, {
      headers: {
        "X-BusOne-Client": "Rome Stop (https://github.com/pietrosaviotti/rome-stop)",
        "X-BusOne-Use": "personal",
      },
    }),
    loadCotralRoutes(),
  ]);
  if (!response.ok) throw new Error("BusOne " + response.status);
  const payload = await response.json();
  const list = (payload.entity || [])
    .map((entity) => entity.vehicle)
    .filter((vehicle) => vehicle && vehicle.position && Number.isFinite(vehicle.position.latitude))
    .map((vehicle) => ({
      id: vehicle.vehicle?.id || "",
      lat: vehicle.position.latitude,
      lon: vehicle.position.longitude,
      bearing: Number(vehicle.position.bearing) || 0,
      line: routes[vehicle.trip?.routeId] || "",
      nextStop: vehicle.stopId || "",
      at: Number(vehicle.timestamp) * 1000 || Date.now(),
    }));
  vehicleData = { at: Date.now(), list };
  return list;
}

function vehiclePopup(vehicle) {
  const stop = vehicle.nextStop ? state.byId.get("cotral:" + vehicle.nextStop) : null;
  const ago = Math.max(0, Math.round((Date.now() - vehicle.at) / 1000));
  return '<div class="vehicle-pop"><strong>' + escapeHtml(vehicle.line ? "COTRAL " + vehicle.line : "Autobus COTRAL") + "</strong>" +
    (stop ? "<span>Prossima fermata: " + escapeHtml(stop.name) + "</span>" : "") +
    "<span>Posizione di " + (ago < 60 ? ago + " secondi" : Math.round(ago / 60) + " minuti") + " fa · stima BusOne</span></div>";
}

async function refreshVehicles() {
  if (!map || !vehicleLayer) return;
  const show = !$("#view-map").hidden && document.visibilityState === "visible" && map.getZoom() >= VEHICLE_MIN_ZOOM && !nav.shown && !lineView.on &&
    (!fleet.on || fleet.filter === "tutti" || fleet.filter === "cotral");
  if (!show) {
    vehicleLayer.clearLayers();
    return;
  }
  let list;
  try {
    list = await fetchVehicles();
  } catch (error) {
    return;
  }
  if (lineView.on) return vehicleLayer.clearLayers(); // aperta mentre si scaricavano le posizioni
  const bounds = map.getBounds().pad(0.1);
  vehicleLayer.clearLayers();
  list.filter((vehicle) => bounds.contains([vehicle.lat, vehicle.lon])).forEach((vehicle) => {
    const icon = L.divIcon({
      className: "vehicle-icon",
      html: '<span class="vehicle-arrow" data-bearing="' + Math.round(vehicle.bearing) + '" style="transform:rotate(' + Math.round(vehicle.bearing - map.getBearing()) + 'deg)"></span><span class="vehicle-label">' + escapeHtml(vehicle.line || "COTRAL") + "</span>",
      iconSize: null,
    });
    L.marker([vehicle.lat, vehicle.lon], { icon, keyboard: false, zIndexOffset: 500 })
      .bindPopup(() => vehiclePopup(vehicle), { closeButton: false, className: "vehicle-popup", offset: [0, -6] })
      .addTo(vehicleLayer);
  });
}

function startVehicles() {
  window.clearInterval(vehicleTimer);
  vehicleTimer = window.setInterval(refreshVehicles, 20000);
  refreshVehicles();
}

function initMap() {
  // Si riparte da dove eri l'ultima volta: la mappa e' subito sulle tue fermate, anche prima del GPS.
  const last = readStorage(STORAGE.lastPosition, null);
  const start = last && Number.isFinite(last.lat) ? [last.lat, last.lon] : [ROME.lat, ROME.lon];
  // Mappa vettoriale OpenFreeMap (dati OpenStreetMap) disegnata da MapLibre: si ruota con due dita (vedi map-adapter.js).
  map = L.map("map").setView(start, last ? 16 : 13);
  applyTiles();
  wireCompass();
  markerLayer = L.layerGroup().addTo(map);
  vehicleLayer = L.layerGroup().addTo(map);
  map.on("moveend zoomend", refreshMarkers);
  map.on("moveend zoomend", refreshVehicles);
  startVehicles();
  if (last) state.position = { lat: last.lat, lon: last.lon };
  refreshMarkers();
}

function wireCompass() {
  const button = $("#btn-compass");
  if (!button || !map) return;
  const needle = button.querySelector("svg");
  const update = () => {
    const bearing = map.getBearing();
    const turned = Math.abs(bearing) > 0.5;
    button.hidden = !turned;
    if (turned && needle) needle.style.transform = "rotate(" + -bearing + "deg)";
  };
  map.on("rotate", update);
  button.addEventListener("click", () => map.resetNorth());
  update();
}

function centerMap(lat, lon, zoom) {
  if (!map) return;
  map.setView([lat, lon], zoom || Math.max(map.getZoom(), 16), { animate: true });
}

function showPosition(coords, zoom) {
  state.position = { lat: coords.latitude, lon: coords.longitude };
  writeStorage(STORAGE.lastPosition, { lat: coords.latitude, lon: coords.longitude, at: Date.now() });
  if (!map) return;
  if (meMarker) meMarker.remove();
  meMarker = L.circleMarker([coords.latitude, coords.longitude], {
    radius: 7,
    color: darkNow() ? BAR_DARK : "#ffffff",
    weight: 3,
    fillColor: "#2f7fd1",
    fillOpacity: 1,
  }).addTo(map);
  if (zoom) map.setView([coords.latitude, coords.longitude], zoom);
}

// Con silenzioso = true (la ricerca automatica all'apertura) un tentativo fallito non disturba.
function askPosition(zoom, silenzioso, done) {
  const button = $("#btn-gps");
  if (!navigator.geolocation) {
    if (!silenzioso) toast("Questo browser non sa dirmi dove sei.");
    if (done) done(false);
    return;
  }
  button.classList.add("is-busy");
  navigator.geolocation.getCurrentPosition(
    (result) => {
      button.classList.remove("is-busy");
      // Il primo si' resta salvato: dalle prossime aperture la posizione si cerca da sola.
      if (!state.settings.locationAllowed) {
        state.settings.locationAllowed = true;
        saveSettings();
      }
      showPosition(result.coords, zoom);
      refreshMarkers();
      renderList();
      if (done) done(true);
    },
    (error) => {
      button.classList.remove("is-busy");
      if (error && error.code === 1) {
        state.settings.locationAllowed = false;
        saveSettings();
      }
      if (!silenzioso) toast("Non trovo la tua posizione. Controlla di averla attivata per questo sito.");
      if (done) done(false);
    },
    { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 },
  );
}

let toastTimer = null;

function toast(message) {
  const box = $("#toast");
  box.textContent = message;
  box.hidden = false;
  if (/^(Non|Notifiche non|L’iscrizione|Il servizio)/.test(message)) haptic("error");
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => {
    box.hidden = true;
  }, 4200);
}

/* ------------------------------------------------------------------ *
 * Vibrazione: un colpetto su ogni comando, piu' marcato quando qualcosa riesce o non va.
 * Funziona su Android (anche nell'app del Play Store); iPhone non la permette alle app web.
 * ------------------------------------------------------------------ */

// Colpi sotto i 25-30 ms su molti telefoni economici non si sentono: il motorino non fa in tempo a partire.
const HAPTIC = { tick: 30, tap: 40, toggle: 55, snap: 35, hold: 70, listen: [40, 60, 40], success: [45, 70, 70], error: [80, 70, 80] };
const HAPTIC_TARGETS = 'button, a[href], summary, label, input[type="checkbox"], [role="button"], [role="switch"], [role="tab"], [data-step], .wheel-item, .stop-pin';
let lastHaptic = 0;

const canVibrate = () => typeof navigator.vibrate === "function";

function haptic(kind) {
  if (state.settings.haptics === false || !canVibrate()) return;
  const strong = kind === "success" || kind === "error" || kind === "listen";
  // Due colpi ravvicinati si sentono come un ronzio: vince il primo, salvo gli esiti.
  if (!strong && performance.now() - lastHaptic < 60) return;
  lastHaptic = performance.now();
  try {
    navigator.vibrate(HAPTIC[kind] || HAPTIC.tap);
  } catch (error) {
    // Vibrazione negata dal telefono: l'app funziona lo stesso.
  }
}

document.addEventListener("click", (event) => {
  const el = event.target.closest && event.target.closest(HAPTIC_TARGETS);
  if (!el || el.disabled || el.getAttribute("aria-disabled") === "true") return;
  haptic(el.matches('[role="switch"], [aria-pressed], input[type="checkbox"]') ? "toggle" : "tap");
}, true);

/* ------------------------------------------------------------------ *
 * Widget: solo dentro l'app Android si puo' mettere una fermata sulla schermata Home del telefono.
 * ------------------------------------------------------------------ */

const APP_FLAG = "roma-mobility-web/android-app";
if (document.referrer.startsWith("android-app://app.romestop")) writeStorage(APP_FLAG, true);

function widgetStopIds(stop) {
  if (stop.feed === TRAIN_FEED) return [stop.stopId];
  if (stop.feed === FERRO_FEED) return ["it-Lazio-Cotral-Ferrovie_" + stop.stopId];
  if (isCotral(stop) || stop.noService) return []; // i bus COTRAL non hanno orari su Transitous
  const targets = stop.mode === "MetroStation" && stop.children?.length ? stop.children : [stop];
  return targets.map((target) => "it-Lazio-Rome_" + target.stopId).slice(0, 6);
}

function renderWidgetButton(stop) {
  $("#stop-widget").hidden = !(readStorage(APP_FLAG, false) && widgetStopIds(stop).length);
}

function addToWidget() {
  const stop = state.openStop;
  if (!stop) return;
  const query = new URLSearchParams({ ids: widgetStopIds(stop).join(","), name: stop.name, lang: I18N.lang });
  window.location.href = "intent://fermata?" + query.toString() + "#Intent;scheme=romestopwidget;package=app.romestop;end";
}

/* ------------------------------------------------------------------ *
 * Sezioni
 * ------------------------------------------------------------------ */

function showView(name) {
  $$(".view").forEach((view) => {
    view.hidden = view.id !== "view-" + name;
  });
  $$(".tab").forEach((tab) => {
    const on = tab.dataset.view === name;
    tab.classList.toggle("is-on", on);
    if (on) tab.setAttribute("aria-current", "page");
    else tab.removeAttribute("aria-current");
  });
  if (name === "map" && map) window.setTimeout(() => {
    map.invalidateSize();
    refreshVehicles();
  }, 60);
  if (name === "list") {
    renderList();
    updateAlertsEntry();
  }
  // Il rullo si posiziona solo quando e' visibile (nascosto non ha misure).
  if (name === "settings") window.setTimeout(syncWheel, 0);
}

/* ------------------------------------------------------------------ *
 * Ricerca: fermate nei file, vie e piazze da OpenStreetMap
 * ------------------------------------------------------------------ */

const placeCache = new Map();
let placeTimer = null;
let placeToken = 0;

// Il riquadro tiene la ricerca dentro il Lazio, cosi' "Via Roma" non porta a Milano.
const LAZIO_VIEWBOX = "11.35,42.95,14.05,40.95";

async function searchPlaces(query) {
  const key = query.toLowerCase();
  if (placeCache.has(key)) return placeCache.get(key);
  const url =
    "https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5&addressdetails=1&accept-language=it" +
    "&countrycodes=it&bounded=1&viewbox=" + LAZIO_VIEWBOX + "&q=" + encodeURIComponent(query);
  const response = await fetch(url, { headers: { Accept: "application/json" } });
  if (!response.ok) throw new Error("ricerca luoghi non disponibile");
  const payload = await response.json();
  const seen = new Set();
  const places = payload
    .filter((item) => Number.isFinite(Number(item.lat)) && Number.isFinite(Number(item.lon)))
    .map((item) => {
      const address = item.address || {};
      const name = item.name || String(item.display_name || "").split(",")[0];
      const town = address.city || address.town || address.village || address.municipality || "";
      return { name: name.trim(), town: town.trim(), lat: Number(item.lat), lon: Number(item.lon) };
    })
    .filter((place) => {
      const placeKey = place.name.toLowerCase() + "|" + place.town.toLowerCase();
      if (seen.has(placeKey)) return false;
      seen.add(placeKey);
      return true;
    });
  placeCache.set(key, places);
  return places;
}

function schedulePlaceSearch() {
  window.clearTimeout(placeTimer);
  const query = state.query.trim();
  const list = $("#place-list");
  if (query.length < 3 || state.filter !== "tutte") {
    list.hidden = true;
    list.innerHTML = "";
    return;
  }
  // Mezzo secondo di pausa: si interroga OpenStreetMap solo quando si smette di scrivere.
  placeTimer = window.setTimeout(async () => {
    const token = ++placeToken;
    try {
      const places = await searchPlaces(query);
      if (token !== placeToken) return;
      renderPlaces(places);
    } catch (error) {
      if (token !== placeToken) return;
      list.hidden = true;
      list.innerHTML = "";
    }
  }, 500);
}

function renderPlaces(places) {
  const list = $("#place-list");
  if (!places.length) {
    list.hidden = true;
    list.innerHTML = "";
    return;
  }

  list.hidden = false;
  list.innerHTML = places
    .map((place, index) => {
      const where = place.town && place.town !== place.name ? "<small>" + escapeHtml(place.town) + "</small>" : "";
      return (
        '<li><button type="button" class="stop-row" data-place="' + index + '">' +
        '<span class="badge tone-place"><svg viewBox="0 0 24 24" aria-hidden="true">' +
        '<path d="M12 21.5s7-6.1 7-11.2A7 7 0 0 0 5 10.3c0 5.1 7 11.2 7 11.2Z"/><circle cx="12" cy="10" r="2.4"/>' +
        "</svg></span>" +
        '<span class="stop-name">' + escapeHtml(place.name) + where + "</span>" +
        "</button></li>"
      );
    })
    .join("");

  list.querySelectorAll("[data-place]").forEach((button) => {
    button.addEventListener("click", () => {
      const place = places[Number(button.dataset.place)];
      if (!place) return;
      showView("map");
      centerMap(place.lat, place.lon, 17);
      toast("Sei su " + place.name + ".");
    });
  });
  renderList();
}

/* ------------------------------------------------------------------ *
 * Elenco delle fermate
 * ------------------------------------------------------------------ */

// Nei nomi delle fermate "via", "piazza" o "metro" non compaiono quasi mai: cercando
// "piazza Bologna" o "metro Termini" si tiene solo la parte che conta davvero.
const PAROLE_GENERICHE = new Set([
  "via", "viale", "v", "piazza", "piazzale", "largo", "corso", "lungotevere", "ponte", "circonvallazione",
  "vicolo", "borgo", "stazione", "fermata", "palina", "metro", "metropolitana", "linea", "bus", "autobus", "capolinea",
]);

function searchWords(query) {
  const words = query.split(" ").filter(Boolean);
  const significant = words.filter((word) => !PAROLE_GENERICHE.has(word));
  return significant.length ? significant : words;
}

function referencePoint() {
  if (state.position) return state.position;
  if (map) {
    const center = map.getCenter();
    return { lat: center.lat, lon: center.lng };
  }
  return { lat: ROME.lat, lon: ROME.lon };
}

function badgeText(stop) {
  if (stop.mode === "MetroStation") return "M" + stop.metroLine;
  if (stop.mode === "Train") return stop.rail === "rl" ? "Lido" : stop.rail === "rv" ? "RV" : "FS";
  // Il codice interno COTRAL (f13090) non e' scritto da nessuna parte alla fermata: meglio la sigla.
  if (stop.operator === "COTRAL") return "COTRAL";
  return stop.code;
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => {
    return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char];
  });
}

function matchesFilter(stop) {
  switch (state.filter) {
    case "metro":
      return stop.mode === "MetroStation";
    case "bus":
      return stop.operator === "ATAC" && stop.mode !== "MetroStation";
    case "cotral":
      return stop.operator === "COTRAL" && stop.mode !== "Train";
    case "treni":
      return stop.mode === "Train";
    case "preferite":
      return isFavorite(stop);
    default:
      return true;
  }
}

/* ------------------------------------------------------------------ *
 * Vicino a te: le fermate piu' vicine con i prossimi passaggi, senza cercare niente.
 * Una scheda per luogo (le due paline opposte di una via si uniscono: si vedono entrambe le direzioni),
 * al massimo quattro, entro 700 m, con i primi tre mezzi in arrivo. Si aggiorna ogni volta che si apre la
 * sezione Fermate (non in continuazione: ogni scheda e' una richiesta agli orari).
 * ------------------------------------------------------------------ */

const nearby = { token: 0, at: 0, key: "", html: "" };
const ICON_PIN = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11Z"/><circle cx="12" cy="10" r="2.4"/></svg>';
const ICON_TO = '<svg viewBox="0 0 24 24" aria-hidden="true"><line x1="5" y1="12" x2="19" y2="12"/><polyline points="13 6 19 12 13 18"/></svg>';

function nearbyGroups() {
  if (!state.position) return [];
  const nearStops = state.stops
    .filter((stop) => stop.mode !== "Train" && !isCotral(stop) && !stop.noService)
    .map((stop) => ({ stop, distance: haversineMeters(state.position, stop) }))
    .filter((item) => item.distance <= 700)
    .sort((a, b) => a.distance - b.distance);
  const groups = new Map();
  for (const item of nearStops) {
    const name = normalizeText(item.stop.name);
    if (!groups.has(name)) {
      if (groups.size >= 4) continue;
      groups.set(name, { name: item.stop.name, distance: item.distance, stops: [] });
    }
    const group = groups.get(name);
    // Un secondo palo con lo stesso nome conta solo se e' a pochi passi dal primo (l'altro lato della strada).
    if (group.stops.length < 2 && (!group.stops.length || haversineMeters(group.stops[0], item.stop) <= 200)) group.stops.push(item.stop);
  }
  return Array.from(groups.values());
}

async function renderNearby() {
  const box = $("#nearby");
  const list = $("#nearby-list");
  const visible = state.position && !state.query.trim() && ["tutte", "bus", "metro"].includes(state.filter);
  box.hidden = !visible;
  if (!visible) return;
  const groups = nearbyGroups();
  if (!groups.length) {
    box.hidden = true;
    return;
  }
  const key = groups.map((group) => group.stops.map((stop) => stop.id).join("+")).join("|");
  const token = ++nearby.token;
  // Stessa zona e meno di un minuto: si riusa quello che c'e' gia' (niente richieste a ogni cambio di sezione).
  if (key === nearby.key && Date.now() - nearby.at < 60000 && nearby.html) {
    list.innerHTML = nearby.html;
    bindNearby(list);
    return;
  }
  list.innerHTML = groups.map(() => '<div class="skeleton nearby-skeleton"></div>').join("");

  const cards = await Promise.all(groups.map(async (group) => {
    let rows = [];
    try {
      const lists = await Promise.all(group.stops.map((stop) => loadDepartures(stop, 45).catch(() => [])));
      rows = lists.flat().filter((row) => !row.cancelled).sort((a, b) => a.date - b.date).slice(0, 3);
    } catch (error) {
      rows = [];
    }
    return { group, rows };
  }));
  if (token !== nearby.token) return;

  const now = new Date();
  nearby.html = cards.map(({ group, rows }) => {
    const first = group.stops[0];
    return (
      // In alto la FERMATA (segnaposto, nome grande, distanza e codice); sotto, in un riquadro a parte,
      // i PASSAGGI: linea, freccia verso la destinazione, minuti.
      '<div class="nearby-card">' +
      '<button type="button" class="nearby-head" data-stop="' + escapeHtml(first.id) + '">' +
      '<span class="nearby-pin ' + stopTone(first) + '">' + ICON_PIN + "</span>" +
      '<span class="nearby-title"><strong class="nearby-name">' + escapeHtml(group.name) + "</strong>" +
      "<small>" + distanceLabel(group.distance) + " · " + escapeHtml(stopSubtitle(first)) + "</small></span>" +
      CHEVRON + "</button>" +
      '<div class="nearby-times"><p class="nearby-caption">Prossimi passaggi</p>' +
      (rows.length
        ? '<ul class="nearby-rows">' + rows.map((row) =>
          '<li><span class="line ' + lineTone(row) + '">' + escapeHtml(row.line) + "</span>" +
          '<span class="nearby-dest">' + ICON_TO + "<span>" + escapeHtml(row.destination) + "</span></span>" +
          etaHtml(etaText(row.date, now), row) + "</li>").join("") + "</ul>"
        : '<p class="nearby-none">Nessun mezzo in arrivo a breve.</p>') +
      "</div></div>"
    );
  }).join("");
  nearby.key = key;
  nearby.at = Date.now();
  list.innerHTML = nearby.html;
  bindNearby(list);
}

function bindNearby(list) {
  list.querySelectorAll("[data-stop]").forEach((button) => {
    button.addEventListener("click", () => {
      const stop = state.byId.get(button.dataset.stop);
      if (stop) openStop(stop, { center: true });
    });
  });
}

function renderList() {
  if (state.query.trim() || state.filter === "preferite" || state.filter === "cotral" || state.filter === "treni") $("#nearby").hidden = true;
  else if (state.position) renderNearby();
  const listEl = $("#stop-list");
  const emptyEl = $("#list-empty");
  if (!listEl || !state.stops.length) return;
  const point = referencePoint();
  const query = normalizeText(state.query);

  let stops = state.stops.filter(matchesFilter);
  if (query) {
    const words = searchWords(query);
    stops = stops.filter((stop) => words.every((word) => stop.search.includes(word)));
  }

  const rows = stops
    .map((stop) => ({ stop, distance: haversineMeters(point, stop) }))
    // Cercando "termini" la stazione della metro deve venire prima delle decine di paline omonime.
    .sort((a, b) => {
      if (query) {
        const rank = (item) => (item.stop.mode === "MetroStation" ? 0 : 1);
        if (rank(a) !== rank(b)) return rank(a) - rank(b);
      }
      return a.distance - b.distance;
    })
    .slice(0, 40);

  listEl.innerHTML = rows
    .map(({ stop, distance }) => {
      return (
        '<li><button type="button" class="stop-row" data-stop="' + escapeHtml(stop.id) + '">' +
        '<span class="badge ' + stopTone(stop) + (isFavorite(stop) ? " is-favorite" : "") + '">' + escapeHtml(badgeText(stop)) + "</span>" +
        '<span class="stop-name">' + escapeHtml(stop.name) + "</span>" +
        (isFavorite(stop) ? '<span class="stop-star" aria-label="Preferita">&#9733;</span>' : "") +
        '<span class="stop-distance">' + distanceLabel(distance) + "</span>" +
        "</button></li>"
      );
    })
    .join("");

  listEl.querySelectorAll("[data-stop]").forEach((button) => {
    button.addEventListener("click", () => {
      const stop = state.byId.get(button.dataset.stop);
      if (stop) openStop(stop, { center: true });
    });
  });

  const note = $("#search-note");
  const placesShown = !$("#place-list").hidden;
  if (rows.length) {
    emptyEl.hidden = true;
    note.textContent = state.query.trim()
      ? rows.length + (rows.length === 1 ? " fermata trovata" : " fermate trovate")
      : state.position
        ? "Le fermate più vicine a te"
        : "Le fermate più vicine al centro della mappa";
  } else {
    emptyEl.hidden = false;
    note.textContent = "";
    if (state.filter === "preferite") {
      emptyEl.textContent = "Qui finiscono le fermate a cui metti la stella. Aprine una e tocca la stella in alto.";
    } else if (query) {
      emptyEl.textContent = placesShown
        ? "Nessuna fermata con questo nome. Tocca il luogo qui sopra per vederlo sulla mappa."
        : "Nessuna fermata con questo nome. Prova con il numero scritto sulla palina.";
    } else {
      emptyEl.textContent = "Nessuna fermata qui intorno.";
    }
  }
}

/* ------------------------------------------------------------------ *
 * Scheda della fermata
 * ------------------------------------------------------------------ */

let currentRows = [];
let loadToken = 0; // la risposta di una fermata aperta prima non deve sovrascrivere quella nuova
let etaTicker = null;

function stopSubtitle(stop) {
  if (stop.mode === "MetroStation") return "Metropolitana, linea " + stop.metroLine;
  if (stop.mode === "Train") {
    if (stop.rail === "rl") return "Ferrovia Roma-Lido (Metromare)";
    if (stop.rail === "rv") return "Ferrovia Roma-Viterbo" + (stop.noService ? ", ora senza treni" : "");
    return "Stazione ferroviaria" + (stop.rail === "fs+" ? ", anche alta velocità" : "");
  }
  if (stop.operator === "COTRAL") return "Autobus COTRAL, fermata " + stop.stopId;
  return "Fermata " + stop.code;
}

function openStop(stop, options = {}) {
  state.openStop = stop;
  state.directionFilter = "";
  currentRows = [];
  tripToken += 1;

  exitLineView();
  sheetShow();
  $("#panel-departures").hidden = false;
  $("#panel-trip").hidden = true;
  $("#sheet-title").textContent = stop.name;
  $("#sheet-sub").textContent = stopSubtitle(stop);
  $("#sheet-directions").hidden = true;
  $("#sheet-directions").innerHTML = "";
  setFavoriteButton(isFavorite(stop));
  renderWidgetButton(stop);
  // La scheda copre la meta' bassa della mappa: la fermata si porta nella parte alta, ancora visibile.
  if (options.center) centerAbove(stop.lat, stop.lon, 17);
  else revealStop(stop);

  // Via i dati della fermata precedente: finche' non arrivano i nuovi si vede che sta caricando.
  showSkeleton();
  refreshDepartures();
  startAutoRefresh();
}

// Porta il punto nella parte alta della mappa (quella che la scheda a meta' altezza lascia libera).
function centerAbove(lat, lon, zoom) {
  if (!map) return;
  map.centerAbove([lat, lon], zoom, 0.26);
}

function revealStop(stop) {
  if (!map || !stop || !Number.isFinite(stop.lat)) return;
  const size = map.getSize();
  const point = map.latLngToContainerPoint([stop.lat, stop.lon]);
  if (point.y > size.y * 0.4 || point.y < 90 || point.x < 20 || point.x > size.x - 20) {
    map.panBy([point.x - size.x / 2, point.y - size.y * 0.24], { animate: true });
  }
}

// La scheda della fermata ha un'altezza LIBERA: la lasci dove vuoi, fra "mezza" e "tutta". Se la lasci molto vicino al
// massimo, si porta al massimo; se la butti in basso con slancio, si chiude. Regole (da "Designing Fluid Interfaces"):
//  - segue il dito 1:1, e riparte da dove si trova adesso anche se stava ancora muovendosi;
//  - al rilascio la velocita' del dito passa alla molla, e si guarda dove arriverebbe con lo slancio (proiezione);
//  - oltre il massimo oppone resistenza (effetto elastico), mai uno spazio vuoto: la scheda e' alta quanto il massimo e
//    si sposta con una trasformazione, quindi sotto non si vede mai la mappa;
//  - il contenuto scorre da solo solo a scheda tutta aperta; da aperta a meta' si trascina la scheda anche dalla lista.
const sheetUi = { v: 0, max: 0, anim: 0, target: 0, drag: null, closing: false, noClickUntil: 0 };

const rubberband = (over, dimension, constant = 0.55) => (over * dimension * constant) / (dimension + constant * Math.abs(over));
const projectMomentum = (velocity, rate = 0.998) => ((velocity / 1000) * rate) / (1 - rate); // px/s -> px

function sheetMetrics() {
  const body = $("#sheet-stop .sheet-body");
  const max = body.offsetHeight || Math.min(window.innerHeight * 0.93, 800);
  // Nella vista linea la scheda resta piu' bassa: sopra si deve vedere il percorso.
  const half = Math.min(Math.min(window.innerHeight * (lineView.on ? 0.48 : 0.64), 580), max);
  const min = Math.min(half, Math.max(200, window.innerHeight * 0.3));
  return { max, half, min };
}

// v = altezza visibile in pixel (0 = chiusa, max = tutta aperta).
function sheetApply(v) {
  const sheet = $("#sheet-stop");
  sheetUi.v = v;
  sheet.querySelector(".sheet-body").style.transform = "translateY(" + (sheetUi.max - v) + "px)";
  const full = v >= sheetUi.max - 1;
  if (sheet.classList.contains("is-full") !== full) {
    sheet.classList.toggle("is-full", full);
    $("#sheet-grab").setAttribute("aria-expanded", String(full));
  }
}

// Molla con smorzamento critico (nessun rimbalzo); con un colpo di dito ("flick") un filo di rimbalzo, come i fogli di iOS.
function sheetSpring(target, velocity, done, damping = 1, response = 0.34) {
  cancelAnimationFrame(sheetUi.anim);
  sheetUi.target = target;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    sheetApply(target);
    if (done) done();
    return;
  }
  const omega = (2 * Math.PI) / response;
  let x = sheetUi.v - target;
  let speed = velocity;
  let last = performance.now();
  const step = (now) => {
    const dt = Math.min(0.032, (now - last) / 1000);
    last = now;
    speed += (-omega * omega * x - 2 * damping * omega * speed) * dt;
    x += speed * dt;
    if (Math.abs(x) < 0.4 && Math.abs(speed) < 8) {
      sheetUi.anim = 0;
      sheetApply(target);
      if (done) done();
      return;
    }
    sheetApply(target + x);
    sheetUi.anim = requestAnimationFrame(step);
  };
  sheetUi.anim = requestAnimationFrame(step);
}

// Apre la scheda (o, se era gia' aperta o stava chiudendosi, la riprende da dov'e').
function sheetShow() {
  const sheet = $("#sheet-stop");
  const wasHidden = sheet.hidden;
  const wasClosing = sheetUi.closing;
  sheetUi.closing = false;
  sheet.hidden = false;
  const m = sheetMetrics();
  sheetUi.max = m.max;
  if (wasHidden) {
    sheetApply(0);
    sheetSpring(m.half, 0, null, 1, 0.38);
  } else if (wasClosing) {
    sheetSpring(m.half, 0, null, 1, 0.38); // stava chiudendosi: si ferma e torna su
  }
}

function closeSheet() {
  exitLineView();
  state.openStop = null;
  tripToken += 1;
  stopAutoRefresh();
  const sheet = $("#sheet-stop");
  if (sheet.hidden || sheetUi.closing) return;
  sheetUi.closing = true;
  sheetSpring(0, -300, () => {
    if (!sheetUi.closing) return;
    sheetUi.closing = false;
    sheet.hidden = true;
    sheet.classList.remove("is-full");
    $("#sheet-grab").setAttribute("aria-expanded", "false");
    sheetUi.v = 0;
  }, 1, 0.3);
}

function wireSheetDrag() {
  const sheet = $("#sheet-stop");
  const body = sheet.querySelector(".sheet-body");
  const grab = $("#sheet-grab");
  // Maniglia, testata e titolo della corsa: da qui si trascina sempre, anche a scheda piena.
  const chrome = (el) => Boolean(el.closest("#sheet-grab, .sheet-head, .trip-title, .trip-departure"));
  const scroller = () => body.querySelector(".panel:not([hidden]) .departures, .panel:not([hidden]) .trip-stops");

  const begin = (id, x, y, options) => {
    cancelAnimationFrame(sheetUi.anim);
    sheetUi.anim = 0;
    const m = sheetMetrics();
    sheetUi.max = m.max;
    sheetUi.drag = { id, x0: x, y0: y, v0: sheetUi.v, m, samples: [{ y, t: performance.now() }], moved: false, captured: false, ...options };
    sheet.classList.add("is-dragging");
  };
  const move = (y) => {
    const d = sheetUi.drag;
    let v = d.v0 + (d.y0 - y);
    if (v > d.m.max) v = d.m.max + rubberband(v - d.m.max, d.m.max);
    if (Math.abs(y - d.y0) > 3) d.moved = true;
    sheetApply(v);
    d.samples.push({ y, t: performance.now() });
    if (d.samples.length > 6) d.samples.shift();
  };
  const end = () => {
    const d = sheetUi.drag;
    if (!d) return;
    sheetUi.drag = null;
    sheet.classList.remove("is-dragging");
    const { max, min, half } = d.m;
    if (!d.moved) {
      // Un tocco: sulla maniglia alza o abbassa; altrove la scheda, se era stata fermata a meta' corsa, riprende il suo moto.
      if (d.fromGrab) sheetSpring(sheetUi.v >= max - 1 ? half : max, 0);
      else if (Math.abs(sheetUi.v - sheetUi.target) > 1) sheetSpring(sheetUi.target, 0);
      return;
    }
    sheetUi.noClickUntil = performance.now() + 80; // il rilascio non deve contare come tocco su una riga
    const first = d.samples[0];
    const last = d.samples[d.samples.length - 1];
    let velocity = last.t > first.t ? ((first.y - last.y) / (last.t - first.t)) * 1000 : 0; // px/s, positivo = verso l'alto
    // Se il dito si e' fermato prima di staccarsi non c'e' slancio: la scheda resta dove l'hai lasciata.
    if (performance.now() - last.t > 90) velocity = 0;
    const projected = sheetUi.v + projectMomentum(velocity);
    if (projected < min * 0.72) return closeSheet();
    let target = Math.min(max, Math.max(min, projected));
    // Molto vicino al massimo: va al massimo. Altrimenti resta dove l'ha lasciata l'utente.
    if (target > max - Math.max(40, (max - min) * 0.1)) target = max;
    if (target === max && d.v0 < max - 1) haptic("snap");
    sheetSpring(target, velocity, null, Math.abs(velocity) > 600 ? 0.86 : 1, 0.34);
  };

  // --- dito (a scheda non piena), mouse e penna: Pointer Events ---
  body.addEventListener("pointerdown", (event) => {
    if (event.button > 0 || event.target.closest("input, select, textarea")) return;
    const fromChrome = chrome(event.target);
    // Con la scheda tutta aperta la lista scorre da sola (o ha la sua barra): solo maniglia e testata trascinano. Col dito, tirando
    // giu' la lista quando e' in cima, ci pensano gli eventi "touch" qui sotto.
    if (sheetUi.v >= sheetUi.max - 1 && !fromChrome) return;
    begin(event.pointerId, event.clientX, event.clientY, { fromGrab: event.target.closest("#sheet-grab") !== null });
  });
  body.addEventListener("pointermove", (event) => {
    const d = sheetUi.drag;
    if (!d || d.touchSource || event.pointerId !== d.id) return;
    if (!d.captured) {
      const dx = event.clientX - d.x0;
      const dy = event.clientY - d.y0;
      if (Math.hypot(dx, dy) < 8) return;
      if (Math.abs(dx) > Math.abs(dy) * 1.4) {
        // Movimento in orizzontale: non e' per noi. Si lascia tutto com'era.
        sheetUi.drag = null;
        sheet.classList.remove("is-dragging");
        if (Math.abs(sheetUi.v - sheetUi.target) > 1) sheetSpring(sheetUi.target, 0);
        return;
      }
      d.captured = true;
      d.y0 = event.clientY; // si parte da qui: niente scatto dei primi pixel
      d.samples = [{ y: event.clientY, t: performance.now() }];
      try { body.setPointerCapture(event.pointerId); } catch (error) { /* gia' rilasciato */ }
    }
    move(event.clientY);
  });
  const release = (event) => {
    const d = sheetUi.drag;
    if (!d || d.touchSource || (event && event.pointerId !== d.id)) return;
    if (!d.captured) { d.moved = false; }
    end();
  };
  body.addEventListener("pointerup", release);
  body.addEventListener("pointercancel", release);

  // --- dito a scheda tutta aperta: tirando giu' la lista quando e' in cima, scende la scheda ---
  let touch = null;
  body.addEventListener("touchstart", (event) => {
    if (event.touches.length !== 1) { touch = null; return; }
    const list = scroller();
    touch = { y: event.touches[0].clientY, atTop: !list || list.scrollTop <= 0, active: false };
  }, { passive: true });
  body.addEventListener("touchmove", (event) => {
    if (!touch || event.touches.length !== 1) return;
    const y = event.touches[0].clientY;
    if (!touch.active) {
      if (sheetUi.v < sheetUi.max - 1 || !touch.atTop || chrome(event.target) || y - touch.y < 8) return;
      touch.active = true;
      begin(-1, event.touches[0].clientX, y, { touchSource: true, captured: true });
    }
    if (event.cancelable) event.preventDefault();
    move(y);
  }, { passive: false });
  const touchEnd = () => {
    if (touch && touch.active) end();
    touch = null;
  };
  body.addEventListener("touchend", touchEnd);
  body.addEventListener("touchcancel", touchEnd);

  // Dopo un trascinamento il "clic" che il browser manda al rilascio non deve aprire la riga sotto il dito.
  body.addEventListener("click", (event) => {
    if (performance.now() < sheetUi.noClickUntil) {
      event.stopPropagation();
      event.preventDefault();
    }
  }, true);

  // Da tastiera o lettore di schermo il clic arriva senza movimento (detail 0).
  grab.addEventListener("click", (event) => {
    if (event.detail !== 0) return;
    const m = sheetMetrics();
    sheetUi.max = m.max;
    sheetSpring(sheetUi.v >= m.max - 1 ? m.half : m.max, 0);
  });

  // Se cambia lo schermo (rotazione, barra del browser) l'altezza visibile mantiene la stessa proporzione.
  window.addEventListener("resize", () => {
    if (sheet.hidden || !sheetUi.max) return;
    const ratio = sheetUi.v / sheetUi.max;
    sheetUi.max = sheetMetrics().max;
    sheetApply(ratio * sheetUi.max);
  });
}

function setFavoriteButton(on) {
  const button = $("#sheet-fav");
  button.classList.toggle("is-on", on);
  button.setAttribute("aria-pressed", on ? "true" : "false");
  button.setAttribute("aria-label", on ? "Togli dai preferiti" : "Salva nei preferiti");
  renderStopWatch();
}

function showSkeleton() {
  $("#sheet-status").textContent = "Cerco gli orari…";
  $("#sheet-rows").innerHTML = Array.from({ length: 4 })
    .map(() => '<li><div class="departure is-loading"><span class="skeleton skeleton-line"></span><span class="skeleton skeleton-text"></span><span class="skeleton skeleton-eta"></span></div></li>')
    .join("");
}

async function refreshDepartures() {
  const stop = state.openStop;
  if (!stop) return;
  const token = ++loadToken;
  const button = $("#sheet-refresh");
  button.disabled = true;

  try {
    const rows = await loadDepartures(stop, state.settings.windowMinutes);
    if (token !== loadToken || state.openStop !== stop) return; // e' gia' stata aperta un'altra fermata
    currentRows = rows;
    renderDirections();
    renderDepartures();
    decorateOccupancy(rows, token);
    showAlerts(stop, rows, token);
    if (stop.noService) {
      $("#sheet-status").textContent = "Nel calendario COTRAL di oggi questa stazione non c’è. Le stazioni più vicine con i treni: " + nearestServedStations(stop) + ".";
    } else if (stop.mode === "Train") {
      $("#sheet-status").textContent = rows.length ? "Aggiornato alle " + formatClock(new Date()) : "Nessun treno nella prossima ora.";
    } else if (isCotral(stop)) {
      $("#sheet-status").textContent = rows.length
        ? "Aggiornato alle " + formatClock(new Date())
        : "Nessuna corsa COTRAL entro " + timeWindowLabel(Math.max(state.settings.windowMinutes, COTRAL_WINDOW_MINUTES)) + ".";
    } else {
      $("#sheet-status").textContent = rows.length
        ? "Aggiornato alle " + formatClock(new Date())
        : "Nessun mezzo in arrivo entro " + timeWindowLabel(state.settings.windowMinutes) + ".";
    }
  } catch (error) {
    if (token !== loadToken) return;
    currentRows = [];
    $("#sheet-rows").innerHTML = "";
    $("#sheet-status").textContent = "Orari non disponibili adesso. Riprova fra poco.";
    console.warn("orari non disponibili:", error);
  } finally {
    if (token === loadToken) button.disabled = false;
  }
}

// Per la metro i tasti non portano il codice della banchina ma la direzione vera, presa dalle corse.
function renderDirections() {
  const box = $("#sheet-directions");
  const stop = state.openStop;
  if (!stop || stop.mode !== "MetroStation" || !currentRows.length) {
    box.hidden = true;
    return;
  }

  const byPlatform = new Map();
  currentRows.forEach((row) => {
    if (!row.platformLabel) return;
    if (!byPlatform.has(row.platformLabel)) byPlatform.set(row.platformLabel, new Map());
    const destinations = byPlatform.get(row.platformLabel);
    destinations.set(row.destination, (destinations.get(row.destination) || 0) + 1);
  });
  if (byPlatform.size < 2) {
    box.hidden = true;
    return;
  }

  const options = [{ value: "", label: "Tutte" }].concat(
    Array.from(byPlatform.entries()).map(([platform, destinations]) => {
      const best = Array.from(destinations.entries()).sort((a, b) => b[1] - a[1])[0];
      return { value: platform, label: "Verso " + (best ? best[0] : platform) };
    }),
  );

  box.hidden = false;
  box.innerHTML = options
    .map(
      (option) =>
        '<button type="button" class="chip' + (option.value === state.directionFilter ? " is-on" : "") +
        '" data-direction="' + escapeHtml(option.value) + '">' + escapeHtml(option.label) + "</button>",
    )
    .join("");
  box.querySelectorAll("[data-direction]").forEach((chip) => {
    chip.addEventListener("click", () => {
      state.directionFilter = chip.dataset.direction;
      box.querySelectorAll(".chip").forEach((element) => element.classList.toggle("is-on", element === chip));
      renderDepartures();
    });
  });
}

// Quanto manca: sotto l'ora si contano i minuti, sopra si scrive in ore.
function etaText(date, now) {
  const minutes = Math.round((date.getTime() - now.getTime()) / 60000);
  if (minutes <= 0) return { value: "ora", unit: "" };
  return durationText(minutes);
}

function durationText(minutes) {
  if (minutes < 60) return { value: String(Math.max(0, minutes)), unit: "min" };
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return { value: hours + "h" + (rest ? " " + String(rest).padStart(2, "0") : ""), unit: "" };
}

function etaHtml(eta, row) {
  const classes = ["eta"];
  if (row.isRealtime) classes.push("is-live");
  if (row.approximate) classes.push("is-guess");
  return (
    '<span class="' + classes.join(" ") + '">' +
    '<span class="eta-value">' + escapeHtml(eta.value) + "</span>" +
    (eta.unit ? '<span class="eta-unit">' + eta.unit + "</span>" : "") +
    "</span>"
  );
}

function visibleRows() {
  return state.directionFilter
    ? currentRows.filter((row) => row.platformLabel === state.directionFilter)
    : currentRows;
}

const CHEVRON = '<svg class="chevron" viewBox="0 0 12 12" aria-hidden="true"><polyline points="4 2 8 6 4 10"/></svg>';

function renderDepartures() {
  renderStopWatch();
  const list = $("#sheet-rows");
  const now = new Date();
  const rows = visibleRows();

  if (!rows.length) {
    list.innerHTML = "";
    return;
  }

  list.innerHTML = rows
    .map((row) => {
      const title = row.isRealtime
        ? "In tempo reale"
        : row.approximate
          ? "Orario indicativo, da un calendario non aggiornato"
          : "Orario programmato, previsto alle " + row.displayTime;
      return (
        '<li><button type="button" class="departure" data-row="' + escapeHtml(row.key) + '" title="' + escapeHtml(title) + '">' +
        '<span class="line ' + lineTone(row) + (row.line.length > 5 ? " is-long" : "") + '">' + escapeHtml(row.line) + "</span>" +
        '<span class="destination">' + escapeHtml(row.destination) +
        (row.rail && (row.track || row.cancelled || row.delayMinutes)
          ? '<small class="train-info">' + [
            row.cancelled ? '<span class="is-cancelled">Soppresso</span>' : "",
            row.track ? "Binario " + escapeHtml(row.track) : "",
            !row.cancelled && row.delayMinutes > 0 ? '<span class="is-late">+' + row.delayMinutes + " min</span>" : "",
          ].filter(Boolean).join(" · ") + "</small>"
          : "") + occHtml(row) + "</span>" +
        etaHtml(etaText(row.date, now), row) +
        CHEVRON +
        "</button>" + bellHtml(row) + "</li>"
      );
    })
    .join("");

  list.querySelectorAll("[data-row]").forEach((button) => {
    button.addEventListener("click", () => {
      const row = currentRows.find((item) => item.key === button.dataset.row);
      if (row) openTrip(row);
    });
  });
  list.querySelectorAll("[data-bell]").forEach((button) => {
    button.addEventListener("click", () => {
      const row = currentRows.find((item) => item.key === button.dataset.bell);
      if (row) toggleWatch(row, button);
    });
  });
}

function startAutoRefresh() {
  stopAutoRefresh();
  state.refreshTimer = window.setInterval(() => {
    if (document.visibilityState === "visible" && state.openStop && $("#panel-trip").hidden) refreshDepartures();
  }, state.settings.refreshSeconds * 1000);
  // I minuti scendono da soli, senza richiamare ogni volta gli orari.
  etaTicker = window.setInterval(() => {
    if (state.openStop && currentRows.length && $("#panel-trip").hidden) renderDepartures();
  }, 20000);
}

function stopAutoRefresh() {
  if (state.refreshTimer) window.clearInterval(state.refreshTimer);
  if (etaTicker) window.clearInterval(etaTicker);
  state.refreshTimer = null;
  etaTicker = null;
}

/* ------------------------------------------------------------------ *
 * Fermate successive di una corsa
 * ------------------------------------------------------------------ */

let tripToken = 0;
const platformToStation = new Map(); // banchina metro (AD12) -> stazione, per aprire la fermata giusta

function localStopFor(stopId, feed) {
  const id = String(stopId || "");
  if (feed === COTRAL_FEED) return state.byId.get("cotral:" + id) || null;
  return platformToStation.get(id) || state.byId.get("atac:" + id) || null;
}

function tripStopName(stopTime, feed) {
  const local = localStopFor(stopTime.stop?.stop_id, feed);
  if (local) return local.name;
  const raw = cleanStopName(stopTime.stop?.stop_name || "Fermata", stopTime.stop?.stop_id);
  return feed === COTRAL_FEED ? prettyCotralName(raw) : prettyName(raw);
}

async function openTrip(row) {
  const token = ++tripToken;
  enterLineView(row);
  renderCrowdBox(row, token);
  $("#panel-departures").hidden = true;
  $("#panel-trip").hidden = false;

  const lineBadge = $("#trip-line");
  lineBadge.className = "line " + lineTone(row);
  lineBadge.textContent = row.line;
  $("#trip-destination").textContent = "Verso " + row.destination;
  $("#trip-sub").textContent = "Da " + (state.openStop ? state.openStop.name : "questa fermata");
  $("#trip-status").textContent = "Cerco le fermate…";
  const list = $("#trip-stops");
  list.className = "trip-stops " + lineTone(row);
  list.innerHTML = Array.from({ length: 5 })
    .map(() => '<li class="trip-stop"><span class="trip-dot"></span><span class="skeleton skeleton-text"></span><span class="skeleton skeleton-eta"></span></li>')
    .join("");

  if (row.transitousTripId) {
    try {
      const response = await fetch(TRANSITOUS + "/v5/trip?tripId=" + encodeURIComponent(row.transitousTripId));
      if (!response.ok) throw new Error("Transitous " + response.status);
      const trip = await response.json();
      if (token !== tripToken) return;
      renderTrainTrip(trip, row);
    } catch (error) {
      if (token !== tripToken) return;
      list.innerHTML = "";
      $("#trip-status").textContent = "Non riesco a leggere le fermate di questo treno. Riprova fra poco.";
    }
    return;
  }

  if (!row.routeId || !row.tripId) {
    list.innerHTML = "";
    $("#trip-status").textContent = "Per questa corsa le fermate successive non sono disponibili.";
    return;
  }

  try {
    const trip = await requestTrip(row.routeId, row.tripId);
    if (token !== tripToken) return;
    renderTrip(trip, row);
  } catch (error) {
    if (token !== tripToken) return;
    list.innerHTML = "";
    $("#trip-status").textContent = "Non riesco a leggere il percorso di questa corsa. Riprova fra poco.";
    console.warn("percorso non disponibile:", error);
  }
}

function renderTrainTrip(trip, row) {
  const list = $("#trip-stops");
  const leg = (trip.legs || []).find((item) => item.mode !== "WALK");
  if (!leg) {
    list.innerHTML = "";
    $("#trip-status").textContent = "Non trovo le fermate di questo treno.";
    return;
  }
  const stops = [leg.from].concat(leg.intermediateStops || [], [leg.to]);
  const base = String(row.fromStopId).replace(/:station$/, "");
  // Certe corse passano due volte dalla stessa stazione (andata e ritorno): vale il passaggio con l'orario di partenza scelto.
  let origin = 0;
  let closest = Infinity;
  stops.forEach((item, index) => {
    if (String(item.stopId || "").replace(/:station$/, "") !== base && String(item.parentId || "").replace(/:station$/, "") !== base) return;
    const gap = Math.abs(new Date(item.departure || item.arrival || 0) - row.date);
    if (gap < closest) {
      closest = gap;
      origin = index;
    }
  });
  // Alcune corse tornano anche indietro: ci si ferma alla destinazione scritta sul treno.
  const headed = String(row.destination || "").toLowerCase();
  const terminus = stops.findIndex((item, index) => index > origin && String(item.name || "").replace(/\s+LL$/, "").toLowerCase() === headed);
  if (terminus > 0) stops.length = terminus + 1;
  const remaining = stops.slice(origin);
  const now = new Date();
  list.innerHTML = remaining.map((item, index) => {
    const when = new Date(item.arrival || item.departure || row.date);
    const name = escapeHtml(prettyName(String(item.name || "Stazione").replace(/\s+LL$/, "")));
    const local = state.byId.get("treno:" + item.parentId) || state.byId.get("treno:" + item.stopId);
    if (index === 0) {
      return '<li class="trip-stop is-origin"><span class="trip-dot"></span><span class="trip-name">' + name +
        "<small>Parte alle " + escapeHtml(formatClock(row.date)) + (row.track ? ", binario " + escapeHtml(row.track) : "") + "</small></span><span></span></li>";
    }
    const minutes = Math.max(0, Math.round((when - row.date) / 60000));
    const data = local ? ' data-open="' + escapeHtml(local.id) + '" role="button" tabindex="0"' : "";
    return '<li class="trip-stop"' + data + '><span class="trip-dot"></span><span class="trip-name">' + name + "</span>" +
      '<span class="trip-time">' + etaHtml(durationText(minutes), row) + "<small>arrivo " + escapeHtml(formatClock(when)) + "</small></span></li>";
  }).join("");
  const geometry = leg.legGeometry;
  showLine(
    geometry && geometry.points ? decodePolyline(geometry.points, geometry.precision || 6) : [],
    stops.map((item) => ({ lat: item.lat, lon: item.lon, stop: state.byId.get("treno:" + item.parentId) || state.byId.get("treno:" + item.stopId) || null })),
    origin
  );
  const count = remaining.length - 1;
  $("#trip-status").textContent = (row.trainNumber ? "Treno " + row.trainNumber + " · " : "") +
    (count ? count + (count === 1 ? " fermata" : " fermate") : "Questo treno finisce qui.");
  list.querySelectorAll("[data-open]").forEach((item) => {
    item.addEventListener("click", () => {
      const stop = state.byId.get(item.dataset.open);
      if (stop) openStop(stop, { center: true });
    });
  });
}

function renderTrip(trip, row) {
  const list = $("#trip-stops");
  const stopTimes = trip.stop_times.slice().sort((a, b) => a.stop_sequence - b.stop_sequence);

  // La fermata di partenza: prima per numero d'ordine nella corsa, poi per codice.
  let origin = stopTimes.findIndex((item) => row.stopSequence !== null && item.stop_sequence === row.stopSequence);
  if (origin < 0) origin = stopTimes.findIndex((item) => String(item.stop?.stop_id) === String(row.fromStopId));
  if (origin < 0) {
    list.innerHTML = "";
    $("#trip-status").textContent = "Non trovo questa fermata nel percorso della corsa.";
    return;
  }

  const originSeconds = clockToSeconds(stopTimes[origin].departure_time || stopTimes[origin].arrival_time);
  const remaining = stopTimes.slice(origin);
  const now = new Date();

  list.innerHTML = remaining
    .map((stopTime, index) => {
      const seconds = clockToSeconds(stopTime.arrival_time || stopTime.departure_time);
      const travel = originSeconds !== null && seconds !== null ? Math.max(0, seconds - originSeconds) : null;
      // L'arrivo e' la partenza da qui (gia' corretta col ritardo, se in tempo reale) piu' il viaggio.
      const arrival = travel !== null ? new Date(row.date.getTime() + travel * 1000) : null;
      const name = escapeHtml(tripStopName(stopTime, row.fromFeed));
      const local = localStopFor(stopTime.stop?.stop_id, row.fromFeed);

      if (index === 0) {
        return (
          '<li class="trip-stop is-origin"><span class="trip-dot"></span>' +
          '<span class="trip-name">' + name + "<small>Parti da qui alle " + escapeHtml(formatClock(row.date)) + "</small></span><span></span></li>"
        );
      }

      const minutes = travel !== null ? Math.round(travel / 60) : null;
      const duration = minutes !== null ? durationText(minutes) : { value: "–", unit: "" };
      const data = local ? ' data-open="' + escapeHtml(local.id) + '" role="button" tabindex="0"' : "";
      return (
        '<li class="trip-stop"' + data + '><span class="trip-dot"></span>' +
        '<span class="trip-name">' + name + "</span>" +
        '<span class="trip-time">' + etaHtml(duration, row) +
        (arrival ? "<small>arrivo " + escapeHtml(formatClock(arrival)) + "</small>" : "") +
        "</span></li>"
      );
    })
    .join("");

  const coordinates = (stopTime) => stopTime.stop?.geometry?.coordinates || [];
  showLine(
    (trip.shape?.geometry?.coordinates || []).map((point) => [point[1], point[0]]),
    stopTimes.map((stopTime) => ({ lat: coordinates(stopTime)[1], lon: coordinates(stopTime)[0], stop: localStopFor(stopTime.stop?.stop_id, row.fromFeed) })),
    origin
  );

  const count = remaining.length - 1;
  const last = remaining[remaining.length - 1];
  const total = originSeconds !== null ? clockToSeconds(last.arrival_time || last.departure_time) - originSeconds : null;
  $("#trip-status").textContent = count
    ? count + (count === 1 ? " fermata" : " fermate") + (total !== null && total > 0 ? " · " + Math.round(total / 60) + " min" : "")
    : "Questa è l’ultima fermata della corsa.";

  // Toccando una fermata della lista se ne aprono le partenze.
  list.querySelectorAll("[data-open]").forEach((item) => {
    const open = () => {
      const stop = state.byId.get(item.dataset.open);
      if (stop) openStop(stop, { center: true });
    };
    item.addEventListener("click", open);
    item.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        open();
      }
    });
  });
}

/* ------------------------------------------------------------------ *
 * Vista linea: scheda in alto, percorso del mezzo sulla mappa, fermate nella scheda in basso
 * ------------------------------------------------------------------ */

const lineView = { on: false, row: null, layer: null, timer: null };

function enterLineView(row) {
  lineView.on = true;
  lineView.row = row;
  clearLine();
  $("#view-map").classList.add("is-line");
  $("#sheet-stop").classList.add("is-line");
  $("#line-card").hidden = false;
  $("#line-badge").className = "line " + lineTone(row);
  $("#line-badge").textContent = row.line;
  $("#line-destination").textContent = "Verso " + row.destination;
  $("#line-from").innerHTML = "<span>Da</span> " + escapeHtml(state.openStop ? state.openStop.name : "questa fermata");
  $("#trip-departure").className = "trip-departure " + lineTone(row);
  renderDepartureBox();
  window.clearInterval(lineView.timer);
  lineView.timer = window.setInterval(renderDepartureBox, 15000);
  showView("map");
  // La bussola sta sotto la scheda, che cambia altezza col nome della destinazione.
  $("#view-map").style.setProperty("--line-card-bottom", $("#line-card").offsetTop + $("#line-card").offsetHeight + "px");
  refreshMarkers();
  if (vehicleLayer) vehicleLayer.clearLayers();
  sheetUi.max = sheetMetrics().max;
  sheetSpring(sheetMetrics().half, 0);
}

function exitLineView() {
  if (!lineView.on) return;
  lineView.on = false;
  window.clearInterval(lineView.timer);
  clearLine();
  $("#view-map").classList.remove("is-line");
  $("#sheet-stop").classList.remove("is-line");
  $("#line-card").hidden = true;
  refreshMarkers();
  refreshVehicles();
}

function clearLine() {
  if (lineView.layer) lineView.layer.remove();
  lineView.layer = null;
}

// Il conto alla rovescia della partenza da questa fermata: un riquadro a se', diverso dagli orari delle fermate dopo.
function renderDepartureBox() {
  const row = lineView.row;
  if (!row) return;
  const eta = etaText(row.date, new Date());
  const now = eta.value === "ora";
  $("#departure-label").textContent = now ? "In partenza" : "Parte tra";
  $("#departure-note").textContent = "alle " + formatClock(row.date);
  $("#departure-value").textContent = eta.value;
  $("#departure-unit").textContent = eta.unit;
  $("#trip-departure").classList.toggle("is-live", Boolean(row.isRealtime));
}

// shape: punti [lat, lon] del tracciato sulla strada; stops: tutte le fermate della corsa; origin: quella da cui parti.
function showLine(shape, stops, origin) {
  if (!lineView.on || !map) return;
  clearLine();
  const places = stops.map((item, index) => ({ ...item, index })).filter((item) => Number.isFinite(item.lat) && Number.isFinite(item.lon));
  if (places.length < 2) return;
  // Certi tracciati hanno pochi punti: se ne aggiunge uno ogni 25 metri, cosi' il taglio cade alla fermata.
  const raw = shape.length > 1 ? shape : places.map((item) => [item.lat, item.lon]);
  const path = [raw[0]];
  for (let i = 1; i < raw.length; i++) {
    const [aLat, aLon] = raw[i - 1];
    const [bLat, bLon] = raw[i];
    const steps = Math.ceil(haversineMeters({ lat: aLat, lon: aLon }, { lat: bLat, lon: bLon }) / 25);
    for (let step = 1; step < steps; step++) path.push([aLat + ((bLat - aLat) * step) / steps, aLon + ((bLon - aLon) * step) / steps]);
    path.push(raw[i]);
  }
  const start = places.find((item) => item.index >= origin) || places[0];

  // Dove si taglia il tracciato. Le fermate si cercano in ordine, ognuna dopo la precedente: cosi' nelle linee
  // che ripassano nella stessa strada non si prende il passaggio di ritorno.
  let cut = 0;
  let from = 0;
  for (const place of places) {
    let best = Infinity;
    let at = cut;
    for (let i = cut; i < path.length; i++) {
      const distance = haversineMeters({ lat: path[i][0], lon: path[i][1] }, place);
      if (distance < best) {
        best = distance;
        at = i;
      } else if (best < 60 && distance > best + 150) break; // passata la fermata
    }
    cut = at;
    if (place === start) from = at;
  }

  const color = getComputedStyle($("#trip-stops")).getPropertyValue("--dot").trim() || "#1b2e4f";
  const ring = darkNow() ? BAR_DARK : "#ffffff";
  const layer = L.layerGroup();
  const before = path.slice(0, from + 1);
  const ahead = path.slice(from, cut + 1); // fino all'ultima fermata della corsa
  if (before.length > 1) L.polyline(before, { color, weight: 4, opacity: 0.32 }).addTo(layer);
  if (ahead.length > 1) {
    L.polyline(ahead, { color: ring, weight: 11, opacity: 1 }).addTo(layer);
    L.polyline(ahead, { color, weight: 6, opacity: 1 }).addTo(layer);
  }
  // In cima la fermata di partenza, poi il capolinea, poi le prossime; sotto quelle gia' passate.
  const rank = (item) => (item.index === origin ? 3 : item.index === stops.length - 1 ? 2 : item.index > origin ? 1 : 0);
  [...places].sort((x, y) => rank(x) - rank(y)).forEach((item) => {
    const passed = item.index < origin;
    const here = item.index === origin;
    const end = item.index === stops.length - 1;
    const dot = L.circleMarker([item.lat, item.lon], {
      radius: here ? 9 : end ? 7 : passed ? 3 : 4.5,
      color: here ? ring : color,
      weight: here ? 4 : passed ? 1.5 : 2.5,
      fillColor: here || end ? color : ring,
      fillOpacity: passed ? 0.7 : 1,
    });
    if (item.stop) dot.on("click", () => openStop(item.stop, { center: true }));
    dot.addTo(layer);
  });
  layer.addTo(map);
  lineView.layer = layer;
  fitLine(ahead.length > 1 ? ahead : path);
}

// Il tratto che resta da fare, inquadrato nello spazio libero fra le due schede.
function fitLine(points) {
  const view = $("#view-map").getBoundingClientRect();
  const top = $("#line-card").getBoundingClientRect().bottom - view.top + 18;
  const bottom = sheetMetrics().half - (window.innerHeight - view.bottom) + 18;
  map.fitBounds(points, { paddingTopLeft: [34, Math.max(24, top)], paddingBottomRight: [34, Math.max(24, bottom)], maxZoom: 16 });
}

/* ------------------------------------------------------------------ *
 * Rullo "Quanto guardare avanti": ore e minuti a quarti d'ora, da 15 minuti a 3 ore
 * ------------------------------------------------------------------ */

const WHEEL_ITEM = 40;
const WHEEL_HOURS = [0, 1, 2, 3];
const WHEEL_MINUTES = [0, 15, 30, 45];
let wheelTimer = null;

function wheelIndex(column) {
  const last = column.children.length - 1;
  return Math.min(last, Math.max(0, Math.round(column.scrollTop / WHEEL_ITEM)));
}

function moveWheel(column, index, smooth) {
  column.scrollTo({ top: index * WHEEL_ITEM, behavior: smooth ? "smooth" : "auto" });
}

function paintWheel(hours, minutes) {
  $$("#wheel-hours .wheel-item").forEach((item, index) => {
    item.classList.toggle("is-on", WHEEL_HOURS[index] === hours);
  });
  $$("#wheel-minutes .wheel-item").forEach((item, index) => {
    const value = WHEEL_MINUTES[index];
    item.classList.toggle("is-on", value === minutes);
    // Oltre le 3 ore non si va, e zero minuti non ha senso: quelle voci si vedono spente.
    item.classList.toggle("is-off", (hours === 3 && value > 0) || (hours === 0 && value === 0));
  });
  const hoursCol = $("#wheel-hours");
  const minutesCol = $("#wheel-minutes");
  hoursCol.setAttribute("aria-valuenow", String(hours));
  hoursCol.setAttribute("aria-valuetext", hours + (hours === 1 ? " ora" : " ore"));
  minutesCol.setAttribute("aria-valuenow", String(minutes));
  minutesCol.setAttribute("aria-valuetext", minutes + " minuti");
  $("#wheel-summary").innerHTML = "Vedi i mezzi in arrivo entro <strong>" + timeWindowLabel(hours * 60 + minutes) + "</strong>.";
}

// Quando il rullo si ferma: si legge la scelta, si correggono i casi impossibili, si salva.
function commitWheel() {
  const hoursCol = $("#wheel-hours");
  const minutesCol = $("#wheel-minutes");
  const hours = WHEEL_HOURS[wheelIndex(hoursCol)];
  let minuteIndex = wheelIndex(minutesCol);
  if (hours === 3 && minuteIndex > 0) minuteIndex = 0;
  if (hours === 0 && minuteIndex === 0) minuteIndex = 1;
  if (minuteIndex !== wheelIndex(minutesCol)) moveWheel(minutesCol, minuteIndex, true);

  const minutes = WHEEL_MINUTES[minuteIndex];
  paintWheel(hours, minutes);
  const total = hours * 60 + minutes;
  if (total !== state.settings.windowMinutes) {
    state.settings.windowMinutes = total;
    saveSettings();
    haptic("tick");
  }
}

function syncWheel() {
  const total = Math.min(180, Math.max(15, Math.round(state.settings.windowMinutes / 15) * 15));
  const hours = Math.floor(total / 60);
  const minutes = total % 60;
  moveWheel($("#wheel-hours"), WHEEL_HOURS.indexOf(hours), false);
  moveWheel($("#wheel-minutes"), WHEEL_MINUTES.indexOf(minutes), false);
  paintWheel(hours, minutes);
}

function buildWheel() {
  const hoursCol = $("#wheel-hours");
  const minutesCol = $("#wheel-minutes");
  hoursCol.innerHTML = WHEEL_HOURS.map((h) => '<div class="wheel-item">' + h + (h === 1 ? " ora" : " ore") + "</div>").join("");
  minutesCol.innerHTML = WHEEL_MINUTES.map((m) => '<div class="wheel-item">' + String(m).padStart(2, "0") + " min</div>").join("");

  [hoursCol, minutesCol].forEach((column) => {
    column.addEventListener("scroll", () => {
      window.clearTimeout(wheelTimer);
      wheelTimer = window.setTimeout(commitWheel, 120);
    });
    // Toccare una voce la porta al centro.
    Array.from(column.children).forEach((item, index) => {
      item.addEventListener("click", () => moveWheel(column, index, true));
    });
    // Con la tastiera: frecce su e giu'.
    column.addEventListener("keydown", (event) => {
      if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
      event.preventDefault();
      const next = wheelIndex(column) + (event.key === "ArrowDown" ? 1 : -1);
      moveWheel(column, Math.min(column.children.length - 1, Math.max(0, next)), true);
    });
  });
}

/* ------------------------------------------------------------------ *
 * Impostazioni
 * ------------------------------------------------------------------ */

function chipRow(container, options, isActive, onPick) {
  container.innerHTML = options
    .map(
      (option) =>
        '<button type="button" class="chip' + (isActive(option.value) ? " is-on" : "") + '" data-value="' +
        option.value + '">' + option.label + "</button>",
    )
    .join("");
  container.querySelectorAll("[data-value]").forEach((chip) => {
    chip.addEventListener("click", () => onPick(chip.dataset.value));
  });
}

function renderSettings() {
  chipRow(
    $("#opt-theme"),
    THEMES,
    (value) => state.settings.theme === value,
    (value) => {
      state.settings.theme = value;
      saveSettings();
      applyTheme();
      renderSettings();
    },
  );

  chipRow(
    $("#opt-refresh"),
    [
      { value: 15, label: "15 secondi" },
      { value: 30, label: "30 secondi" },
      { value: 60, label: "1 minuto" },
    ],
    (value) => state.settings.refreshSeconds === value,
    (value) => {
      state.settings.refreshSeconds = Number(value);
      saveSettings();
      renderSettings();
    },
  );

  chipRow(
    $("#opt-lang"),
    I18N.languages.map((item) => ({ value: item.code, label: item.name })),
    (value) => I18N.lang === value,
    (value) => {
      if (value !== I18N.lang) I18N.choose(value); // ricarica la pagina nella lingua scelta
    },
  );

  $("#card-install").hidden = isStandalone();
  $("#app-version").textContent = "Versione " + APP_VERSION;
}

/* ------------------------------------------------------------------ *
 * Aggiornamenti: l'app si aggiorna da sola e lo dice
 * ------------------------------------------------------------------ */

let bannerAction = null;

function showBanner(title, text, actionLabel, action) {
  $("#update-text").innerHTML = "<strong>" + escapeHtml(title) + "</strong>" + escapeHtml(text);
  const button = $("#update-action");
  button.hidden = !action;
  button.textContent = actionLabel || "Aggiorna";
  bannerAction = action || null;
  $("#update-banner").hidden = false;
  if (!action) window.setTimeout(() => ($("#update-banner").hidden = true), 9000);
}

// Chi apre l'app dopo una pubblicazione vede in una riga cosa e' cambiato.
// Dopo ogni aggiornamento (anche saltando versioni) si apre la scheda con le novita' non ancora viste.
function announceNewVersion() {
  const seen = readStorage(STORAGE.seenVersion, null);
  writeStorage(STORAGE.seenVersion, APP_VERSION);
  if (!seen || seen === APP_VERSION) return;
  const seenIndex = APP_CHANGES.findIndex((entry) => entry.version === seen);
  const fresh = APP_CHANGES.slice(0, seenIndex >= 0 ? seenIndex : 3);
  if (!fresh.length) return;
  openNews(fresh);
}

function openNews(entries) {
  const day = (version) => {
    const [y, m, d] = version.split("-")[0].split(".").map(Number);
    return new Intl.DateTimeFormat(I18N.locale, { day: "numeric", month: "long" }).format(new Date(y, m - 1, d));
  };
  $("#news-list").innerHTML = entries.map((entry, index) =>
    (entries.length > 1 ? '<p class="news-when">' + (index === 0 ? "Questa versione" : "Aggiornamento del " + day(entry.version)) + "</p>" : "") +
    '<ul class="news-items">' + entry.items.map((item) => "<li>" + escapeHtml(item) + "</li>").join("") + "</ul>").join("");
  $("#news-sub").textContent = "Versione " + APP_VERSION + " · " + day(APP_VERSION);
  $("#news-sheet").hidden = false;
  $("#news-ok").focus({ preventScroll: true });
}

function closeNews() {
  $("#news-sheet").hidden = true;
}

function watchForUpdates() {
  if (!("serviceWorker" in navigator)) return;
  let hadController = Boolean(navigator.serviceWorker.controller);

  // Quando il nuovo service worker prende il posto del vecchio, la versione nuova e' pronta.
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (!hadController) {
      hadController = true; // prima installazione, non un aggiornamento
      return;
    }
    showBanner("C’è una versione nuova", "Tocca Aggiorna per usarla subito.", "Aggiorna", () => window.location.reload());
  });

  navigator.serviceWorker
    .register("sw.js")
    .then((registration) => {
      // Si controlla a ogni ritorno sull'app e ogni mezz'ora mentre resta aperta.
      const check = () => registration.update().catch(() => {});
      document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "visible") check();
      });
      window.setInterval(check, 30 * 60 * 1000);
    })
    .catch(() => {
      // Senza service worker il sito funziona comunque, solo senza copia offline.
    });
}

/* ------------------------------------------------------------------ *
 * Collegamenti e avvio
 * ------------------------------------------------------------------ */

function wireEvents() {
  wireSheetDrag();
  wireModalSheet($("#news-sheet"), closeNews);
  wireModalSheet($("#install-sheet"), closeInstall);
  wireModalSheet($("#time-sheet"), () => { $("#time-sheet").hidden = true; });
  wireRouteSheetDrag();
  wireInstall();
  wireAlertsPage();
  wireTour();
  $$("[data-news-close]").forEach((element) => element.addEventListener("click", closeNews));
  $$(".tab").forEach((tab) => tab.addEventListener("click", () => showView(tab.dataset.view)));
  $$("[data-close]").forEach((element) => element.addEventListener("click", closeSheet));
  $("#btn-gps").addEventListener("click", () => askPosition(GPS_ZOOM));
  const backToDepartures = () => {
    tripToken += 1;
    exitLineView();
    $("#panel-trip").hidden = true;
    $("#panel-departures").hidden = false;
    renderDepartures();
    sheetSpring(sheetMetrics().half, 0);
  };
  $("#trip-back").addEventListener("click", backToDepartures);
  $("#line-back").addEventListener("click", backToDepartures);
  $("#sheet-refresh").addEventListener("click", () => {
    showSkeleton();
    refreshDepartures();
  });
  wireStopWatch();
  wireReportProblem();
  $("#sheet-fav").addEventListener("click", () => {
    if (!state.openStop) return;
    toggleFavorite(state.openStop);
    setFavoriteButton(isFavorite(state.openStop));
    renderList();
    refreshMarkers();
  });
  $("#update-action").addEventListener("click", () => {
    if (bannerAction) bannerAction();
  });
  $("#update-close").addEventListener("click", () => {
    $("#update-banner").hidden = true;
  });

  let searchTimer = null;
  $("#search").addEventListener("input", (event) => {
    state.query = event.target.value;
    window.clearTimeout(searchTimer);
    searchTimer = window.setTimeout(renderList, 130);
    schedulePlaceSearch();
  });

  $$("#search-filters .chip").forEach((chip) => {
    chip.addEventListener("click", () => {
      state.filter = chip.dataset.filter;
      $$("#search-filters .chip").forEach((element) => element.classList.toggle("is-on", element === chip));
      renderList();
      schedulePlaceSearch();
    });
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !$("#sheet-stop").hidden) closeSheet();
  });

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible" && state.openStop && $("#panel-trip").hidden) refreshDepartures();
  });

  window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => {
    if (state.settings.theme === "auto") applyTheme();
  });
}

async function boot() {
  // La lingua (dizionario) si carica subito, in parallelo a tutto il resto.
  I18N.start();
  // Le fermate si chiedono subito, in parallelo alla costruzione della mappa.
  const romaFile = readJson("data/fermate-roma.json");
  romaFile.catch(() => {});
  readJson("data/tram.json").then((data) => {
    tramStops = { tram: new Set(data.tram), both: new Set(data.both) };
    refreshMarkers();
  }).catch(() => {});
  applyTheme();
  watchForUpdates();
  // La mappa compare subito; le fermate arrivano mentre la si guarda (prima Roma, poi COTRAL e treni).
  state.stops = [];
  $("#splash").hidden = true;
  $("#app").hidden = false;
  $("#tabs").hidden = false;

  initMap();
  buildWheel();
  renderSettings();
  wireEvents();
  wireNavigation();
  showView("map");
  // Arrivo da "?installa=1" (dal vecchio indirizzo o da un link condiviso): si apre subito la scheda per mettere
  // l'app sulla Home, e la presentazione resta per il primo avvio dell'app installata.
  const wantInstall = new URLSearchParams(location.search).has("installa") && !isStandalone();
  // iPhone con dati da portare: un manifest senza indirizzo di partenza fa salvare sull'icona l'indirizzo di adesso.
  if (location.hash.startsWith("#importa=") && !isStandalone()) {
    const manifest = document.querySelector('link[rel="manifest"]');
    if (manifest) manifest.href = "manifest-importa.webmanifest";
  }
  if (!wantInstall && sessionStorage.getItem("rome-stop-imported")) {
    sessionStorage.removeItem("rome-stop-imported");
    window.setTimeout(() => toast("Preferiti e impostazioni portati dal vecchio indirizzo."), 900);
  }
  // Al primo avvio c'e' la presentazione: al suo posto niente novita', niente invito e niente richiesta di posizione.
  // Va deciso prima di announceNewVersion, che segna la versione come gia' vista.
  const tourFrom = wantInstall ? null : tourStartIndex();
  if (wantInstall) openInstall(true); // solo la pagina che spiega come aggiungere l'app: non si chiude e non si salta
  else if (tourFrom === null) announceNewVersion();
  else {
    writeStorage(STORAGE.seenVersion, APP_VERSION);
    openTour(tourFrom);
  }
  // Alla prima visita dal browser (non dall'icona sulla Home) si spiega come aggiungere l'app.
  if (!wantInstall) window.setTimeout(maybeAskInstall, 2500);

  // A ogni apertura si cerca la posizione: se non e' ancora stata condivisa, e' qui che viene chiesta;
  // se e' gia' stata data, arriva senza domande. Chi nella presentazione ha detto di no non viene richiesto di
  // nuovo: c'e' il tasto sulla mappa.
  if (tourFrom === null && !wantInstall) {
    if (state.settings.locationAllowed || !state.settings.locationSkipped) askPosition(GPS_ZOOM, true);
    else locationGranted().then((granted) => granted && askPosition(GPS_ZOOM, true));
  }

  try {
    addStops(romaStopsFromFile(await romaFile));
  } catch (error) {
    toast("Non riesco a caricare le fermate. Controlla la rete e riapri l’app.");
    console.error(error);
  }
  const [cotral, stations] = await Promise.all([
    readJson("data/fermate-cotral.json").then(cotralStopsFromFile).catch((error) => {
      console.warn("fermate COTRAL non caricate:", error);
      return [];
    }),
    readJson("data/stazioni.json").then((rows) => parseStations(rows).map(withSearchText)).catch((error) => {
      console.warn("stazioni non caricate:", error);
      return [];
    }),
  ]);
  addStops(cotral.concat(stations));
}


/* ================================================================== *
 * Navigazione: da dove a dove, con i mezzi
 *
 * I percorsi li calcola Transitous (api.transitous.org), un servizio pubblico e gratuito basato su
 * MOTIS che carica gli stessi dati aperti di Roma (ATAC con il tempo reale) e i treni regionali.
 * Le sue fermate hanno lo stop_id dei nostri file ("it-Lazio-Rome_71262" -> 71262), cosi' dal
 * percorso si apre la scheda della fermata. I bus COTRAL mancano anche li': il loro calendario
 * pubblico non si scarica. Condizioni d'uso: progetto non commerciale, poche richieste, link visibile
 * alle fonti (nelle impostazioni e in fondo ai percorsi).
 * ================================================================== */

const TRANSITOUS = "https://api.transitous.org/api";
const NAV_RECENTS_KEY = "roma-mobility-web/nav-recents";
const NAV_LAST_KEY = "roma-mobility-web/nav-last";
const RAIL_MODES = new Set(["RAIL", "REGIONAL_RAIL", "REGIONAL_FAST_RAIL", "HIGHSPEED_RAIL", "LONG_DISTANCE", "NIGHT_RAIL", "SUBURBAN"]);

const nav = {
  from: { here: true },
  to: null,
  picking: "to", // quale dei due campi si sta scegliendo
  returnTo: null, // da dove si e' arrivati alla ricerca: null (mappa) o "plan"
  timeMode: "now",
  timeValue: "",
  timeDay: 0, // 0 = oggi, 1 = domani...
  settingSlot: null, // "home", "work" o "place" mentre si sceglie un preferito
  sort: "fast",
  itineraries: [],
  direct: [],
  nextCursor: null,
  token: 0,
  routeLayer: null,
  shown: null,
};

/* ---------------- icone (disegnate, niente emoji) ---------------- */

const ICON = {
  walk: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="13" cy="4.5" r="1.8"/><path d="M10 21l2-6 3 3v3M12 15l-1-5 3-2 3 4h3M11 10l-3 2-1 4"/></svg>',
  bike: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="6" cy="17" r="3.5"/><circle cx="18" cy="17" r="3.5"/><path d="M6 17l4-8h5l3 8M10 9l-1.5-3H6M13 17l-3-8"/></svg>',
  bus: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="3.5" width="14" height="14" rx="3"/><path d="M5 11h14M8 20.5v-3M16 20.5v-3"/><circle cx="8.5" cy="14.3" r=".6"/><circle cx="15.5" cy="14.3" r=".6"/></svg>',
  tram: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="5" width="12" height="12.5" rx="3"/><path d="M6 11h12M9 2.5h6M12 2.5V5M8 21l2-3.5M16 21l-2-3.5"/></svg>',
  metro: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="3.5" width="14" height="14" rx="4"/><path d="M9 7.5l3 4 3-4M8 21l2-3.5M16 21l-2-3.5"/></svg>',
  train: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="3" width="12" height="14.5" rx="4"/><path d="M6 10.5h12M8 21l2-3.5M16 21l-2-3.5"/><circle cx="9.5" cy="13.8" r=".6"/><circle cx="14.5" cy="13.8" r=".6"/></svg>',
  pin: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21.5s7-6.1 7-11.2A7 7 0 0 0 5 10.3c0 5.1 7 11.2 7 11.2Z"/><circle cx="12" cy="10" r="2.4"/></svg>',
  here: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="3.5"/><circle cx="12" cy="12" r="8"/></svg>',
  clock: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></svg>',
  sep: '<svg class="leg-sep" viewBox="0 0 12 12" aria-hidden="true"><polyline points="4 2 8 6 4 10"/></svg>',
};

/* ---------------- piccole utilita' ---------------- */

function clockOf(iso) {
  return formatClock(new Date(iso));
}

// Sotto l'ora "45 min", sopra "1 h 12 min" (o "2 h" tondo).
function durationLabel(minutes) {
  const total = Math.max(0, Math.round(minutes));
  if (total < 60) return total + " min";
  const hours = Math.floor(total / 60);
  const rest = total % 60;
  return hours + " h" + (rest ? " " + rest + " min" : "");
}

function minutesBetween(fromIso, toIso) {
  return Math.max(0, Math.round((new Date(toIso) - new Date(fromIso)) / 60000));
}

function metersLabel(meters) {
  if (!Number.isFinite(meters)) return "";
  return meters < 950 ? Math.round(meters / 10) * 10 + " m" : (meters / 1000).toFixed(1).replace(".", ",") + " km";
}

function transitousStopId(stopId) {
  const text = String(stopId || "");
  return text.includes("_") ? text.slice(text.lastIndexOf("_") + 1) : text;
}

function localStopForLeg(place) {
  if (!place || !place.stopId) return null;
  const raw = String(place.stopId);
  // Stazioni di treni: Metromare e Roma-Viterbo ("..._RL_PORTASPAOLO") e Trenitalia.
  if (raw.startsWith("it-Lazio-Cotral-Ferrovie_")) return state.byId.get("treno:" + raw.slice("it-Lazio-Cotral-Ferrovie_".length)) || null;
  if (raw.startsWith("it-trenitalia_")) {
    return state.byId.get("treno:" + raw) || state.byId.get("treno:" + raw + ":station") ||
      (place.parentId ? state.byId.get("treno:" + place.parentId) : null) || null;
  }
  const id = transitousStopId(place.stopId);
  // Le fermate COTRAL di Transitous hanno lo stop_id del nostro cotral_stops.txt (f3583).
  return localStopFor(id, ATAC_FEED) || localStopFor(id, COTRAL_FEED);
}

function placeLabel(place, fallback) {
  if (!place || place.name === "START" || place.name === "END" || !place.name) return fallback;
  const local = localStopForLeg(place);
  return local ? local.name : prettyName(place.name);
}

function isTransit(leg) {
  return leg.mode !== "WALK" && leg.mode !== "BIKE" && leg.mode !== "CAR";
}

function legKind(leg) {
  if (leg.mode === "SUBWAY" || leg.mode === "METRO") return "metro";
  if (leg.mode === "TRAM") return "tram";
  if (RAIL_MODES.has(leg.mode)) return "train";
  return "bus";
}

function legLine(leg) {
  const raw = leg.routeShortName || leg.displayName || "";
  // Ferrovie COTRAL: stesse sigle delle stazioni (Metromare = "Lido", Roma-Viterbo = "RV").
  if (/^(ROMALIDO|RVURB|RVEXT)$/i.test(raw)) return /^ROMALIDO$/i.test(raw) ? "Lido" : "RV";
  const name = prettyLineName(raw);
  if (legKind(leg) === "train") return name && name !== "REG" ? name : "Treno";
  return name || "Linea";
}

function legTone(leg) {
  const kind = legKind(leg);
  if (kind === "train") return "tone-rail";
  if (/cotral/i.test(leg.agencyName || "")) return "tone-cotral";
  const line = legLine(leg);
  if (line === "MA") return "tone-ma";
  if (line === "MB" || line === "MB1") return "tone-mb";
  if (line === "MC") return "tone-mc";
  return "tone-bus";
}

// Colore della linea sulla mappa: metro coi loro colori, treni magenta, bus e tram blu (chiaro sullo scuro).
function legColor(leg) {
  const tone = legTone(leg);
  if (tone === "tone-ma") return "#e08a2e";
  if (tone === "tone-mb") return "#2f7fd1";
  if (tone === "tone-mc") return "#4e9a5f";
  if (tone === "tone-rail") return "#b4235a";
  return darkNow() ? "#9ec3ff" : "#1b2e4f";
}

function legChip(leg) {
  return '<span class="leg-chip ' + legTone(leg) + '">' + ICON[legKind(leg)] + escapeHtml(legLine(leg)) + "</span>";
}

function legsHtml(itinerary) {
  const parts = [];
  itinerary.legs.forEach((leg) => {
    if (isTransit(leg)) parts.push(legChip(leg));
    else if (leg.mode === "WALK" && leg.duration >= 60) parts.push('<span class="leg-walk" title="A piedi">' + ICON.walk + "</span>");
  });
  return '<div class="legs">' + parts.join(ICON.sep) + "</div>";
}

// Decodifica i tracciati "polyline" di Google (MOTIS indica la precisione).
function decodePolyline(encoded, precision = 6) {
  const factor = Math.pow(10, precision);
  const points = [];
  let index = 0;
  let lat = 0;
  let lon = 0;
  while (index < encoded.length) {
    for (const axis of [0, 1]) {
      let result = 0;
      let shift = 0;
      let byte;
      do {
        byte = encoded.charCodeAt(index++) - 63;
        result |= (byte & 0x1f) << shift;
        shift += 5;
      } while (byte >= 0x20 && index < encoded.length);
      const delta = result & 1 ? ~(result >> 1) : result >> 1;
      if (axis === 0) lat += delta;
      else lon += delta;
    }
    points.push([lat / factor, lon / factor]);
  }
  return points;
}

/* ---------------- posizione ---------------- */

function currentPosition() {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      if (state.position) return resolve(state.position);
      return reject(new Error("posizione non disponibile"));
    }
    navigator.geolocation.getCurrentPosition(
      (result) => {
        showPosition(result.coords);
        resolve({ lat: result.coords.latitude, lon: result.coords.longitude });
      },
      () => (state.position ? resolve(state.position) : reject(new Error("posizione non disponibile"))),
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 },
    );
  });
}

async function resolvePoint(point) {
  if (point.here) return currentPosition();
  return { lat: point.lat, lon: point.lon };
}

/* ---------------- pannello ---------------- */

function openNavPanel(page) {
  $("#nav-panel").hidden = false;
  $("#nav-page-search").hidden = page !== "search";
  $("#nav-page-plan").hidden = page !== "plan";
}

function closeNavPanel() {
  $("#nav-panel").hidden = true;
}

/* ---------------- ricerca del luogo ---------------- */

const geocodeCache = new Map();
let geocodeTimer = null;
let geocodeToken = 0;

function readRecents() {
  const list = readStorage(NAV_RECENTS_KEY, []);
  return Array.isArray(list) ? list : [];
}

function rememberPlace(place) {
  if (place.here) return;
  const list = readRecents().filter((item) => !(item.name === place.name && item.sub === place.sub));
  list.unshift({ name: place.name, sub: place.sub || "", lat: place.lat, lon: place.lon, kind: place.kind || "place", tone: place.tone || "" });
  writeStorage(NAV_RECENTS_KEY, list.slice(0, 8));
}

function startSearch(picking, returnTo) {
  nav.picking = picking;
  nav.settingSlot = null;
  nav.returnTo = returnTo || null;
  openNavPanel("search");
  const input = $("#nav-search-input");
  input.value = "";
  input.placeholder = picking === "from" ? "Da dove parti?" : "Dove vuoi andare?";
  renderSearchHome();
  input.focus({ preventScroll: true });
}

/* ---------------- preferiti: Casa, Lavoro, luoghi e tragitti ---------------- */

const NAV_SAVED_KEY = "roma-mobility-web/nav-saved";

const ICON_HOME = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 11 12 4l8 7"/><path d="M6 10v10h12V10"/><path d="M10 20v-5h4v5"/></svg>';
const ICON_WORK = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="7.5" width="17" height="12" rx="2"/><path d="M9 7.5V5.5h6v2M3.5 12.5h17"/></svg>';
const ICON_STAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3.6 2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8L3.5 9.8l5.9-.9Z"/></svg>';
const ICON_EDIT = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16Z"/><path d="m13.5 6.5 4 4"/></svg>';
const ICON_STREET = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 21 10 3M17 21 14 3M12 6v2M12 11v2M12 16v2"/></svg>';
const ICON_FOOD = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 3v8M5 3v5a2 2 0 0 0 4 0V3M7 11v10M17 21V3c-2 1-3 4-3 8h3"/></svg>';
const ICON_HEALTH = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="4"/><path d="M12 8v8M8 12h8"/></svg>';
const ICON_SCHOOL = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m2.5 9 9.5-5 9.5 5-9.5 5Z"/><path d="M6.5 11v5c3 2 8 2 11 0v-5M21.5 9v5"/></svg>';
const ICON_SHOP = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 8h14l-1 12H6Z"/><path d="M9 8a3 3 0 0 1 6 0"/></svg>';
const ICON_ROUTE = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="6" cy="18" r="2.2"/><circle cx="18" cy="6" r="2.2"/><path d="M8 18h6a3.5 3.5 0 0 0 0-7h-4a3.5 3.5 0 0 1 0-7h6"/></svg>';

function readSaved() {
  const saved = readStorage(NAV_SAVED_KEY, {}) || {};
  return {
    home: saved.home || null,
    work: saved.work || null,
    places: Array.isArray(saved.places) ? saved.places : [],
    trips: Array.isArray(saved.trips) ? saved.trips : [],
  };
}

function writeSaved(saved) {
  writeStorage(NAV_SAVED_KEY, saved);
}

function cleanPoint(place) {
  if (!place || place.here) return { here: true };
  return { name: place.name, sub: place.sub || "", lat: place.lat, lon: place.lon, kind: place.kind || "place", tone: place.tone || "", category: place.category || "" };
}

function samePlace(a, b) {
  if (!a || !b) return false;
  if (a.here || b.here) return Boolean(a.here && b.here);
  return a.name === b.name && Math.abs(a.lat - b.lat) < 0.0005 && Math.abs(a.lon - b.lon) < 0.0005;
}

function isSavedPlace(place) {
  return readSaved().places.some((item) => samePlace(item, place));
}

function toggleSavedPlace(place) {
  const saved = readSaved();
  const exists = saved.places.some((item) => samePlace(item, place));
  saved.places = exists ? saved.places.filter((item) => !samePlace(item, place)) : [cleanPoint(place)].concat(saved.places).slice(0, 20);
  writeSaved(saved);
  return !exists;
}

function tripSaved(from, to) {
  return readSaved().trips.some((trip) => samePlace(trip.from, from) && samePlace(trip.to, to));
}

function toggleSavedTrip() {
  if (!nav.to) return;
  const saved = readSaved();
  const exists = tripSaved(nav.from, nav.to);
  saved.trips = exists
    ? saved.trips.filter((trip) => !(samePlace(trip.from, nav.from) && samePlace(trip.to, nav.to)))
    : [{ from: cleanPoint(nav.from), to: cleanPoint(nav.to) }].concat(saved.trips).slice(0, 12);
  writeSaved(saved);
  updateTripStar();
  toast(exists ? "Tragitto tolto dai preferiti." : "Tragitto salvato: lo trovi in «Dove vuoi andare?».");
}

function updateTripStar() {
  const button = $("#nav-fav-trip");
  if (!button) return;
  const on = Boolean(nav.to) && tripSaved(nav.from, nav.to);
  button.classList.toggle("is-on", on);
  button.setAttribute("aria-pressed", on ? "true" : "false");
  button.setAttribute("aria-label", on ? "Togli il tragitto dai preferiti" : "Salva il tragitto nei preferiti");
}

/* ---------------- mete frequenti (suggerimenti senza rete) ---------------- */

// Coordinate controllate una per una: servono per suggerire mentre si scrive, anche prima della rete.
const POPULAR_PLACES = [
  ["Stazione Termini", 41.9010, 12.5016],
  ["Colosseo", 41.8902, 12.4922],
  ["Fontana di Trevi", 41.9009, 12.4833],
  ["Pantheon", 41.8986, 12.4769],
  ["Piazza Navona", 41.8992, 12.4731],
  ["Piazza di Spagna", 41.9057, 12.4823],
  ["Piazza Venezia", 41.8958, 12.4826],
  ["Basilica di San Pietro", 41.9022, 12.4539],
  ["Musei Vaticani", 41.9065, 12.4536],
  ["Trastevere, Santa Maria in Trastevere", 41.8894, 12.4700],
  ["Stazione Tiburtina", 41.9104, 12.5306],
  ["Stazione Ostiense", 41.8718, 12.4863],
  ["Aeroporto di Fiumicino", 41.7995, 12.2462],
  ["Aeroporto di Ciampino", 41.7994, 12.5949],
  ["Circo Massimo", 41.8861, 12.4851],
  ["Galleria Borghese", 41.9142, 12.4921],
  ["Piazza del Popolo", 41.9109, 12.4764],
  ["Campo de’ Fiori", 41.8956, 12.4722],
  ["Stadio Olimpico", 41.9340, 12.4547],
  ["EUR, Palazzo dei Congressi", 41.8339, 12.4722],
].map(([name, lat, lon]) => ({ name, sub: "Roma", lat, lon, kind: "place", popular: true, search: normalizeText(name) }));

// Parole scritte a meta' ("colos", "piazza nav"): ogni parola deve comparire all'inizio di una parola del nome.
function matchesWords(haystack, words) {
  const parts = haystack.split(" ");
  return words.every((word) => parts.some((part) => part.startsWith(word)));
}

function localSuggestions(text) {
  const words = normalizeText(text).split(" ").filter(Boolean);
  if (!words.length) return [];
  const saved = readSaved();
  const own = [saved.home && { ...saved.home, slot: "home", name: "Casa", sub: saved.home.name }, saved.work && { ...saved.work, slot: "work", name: "Lavoro", sub: saved.work.name }]
    .filter(Boolean)
    .concat(saved.places, readRecents())
    .filter((place) => matchesWords(normalizeText(place.name + " " + (place.sub || "")), words));
  const popular = POPULAR_PLACES.filter((place) => matchesWords(place.search, words));
  const significant = searchWords(words.join(" "));
  const stops = state.stops
    .filter((stop) => matchesWords(stop.search, significant))
    .sort((a, b) => (a.mode === "MetroStation" ? 0 : 1) - (b.mode === "MetroStation" ? 0 : 1))
    .slice(0, 3)
    .map((stop) => ({
      name: stop.name,
      sub: stopSubtitle(stop),
      lat: stop.lat,
      lon: stop.lon,
      kind: "stop",
      tone: stop.mode === "MetroStation" ? stopTone(stop) : "tone-stop",
    }));
  return dedupePlaces(own.concat(popular, stops)).slice(0, 6);
}

// Stesso nome a meno di 400 m = stesso luogo (il servizio restituisce spesso lo stesso posto piu' volte).
function dedupePlaces(list) {
  const kept = [];
  list.forEach((place) => {
    const key = normalizeText(place.name);
    const twin = kept.find((other) => normalizeText(other.name) === key && haversineMeters(other, place) < 400);
    if (!twin) kept.push(place);
  });
  return kept;
}

/* ---------------- righe degli elenchi ---------------- */

function placeIcon(place) {
  if (place.here) return { cls: "is-here", svg: ICON.here };
  if (place.pickMap) return { cls: "is-here", svg: ICON_PICK_MAP };
  if (place.slot === "home") return { cls: "is-fav", svg: ICON_HOME };
  if (place.slot === "work") return { cls: "is-fav", svg: ICON_WORK };
  if (place.trip) return { cls: "is-fav", svg: ICON_ROUTE };
  if (place.saved) return { cls: "is-fav", svg: ICON_STAR };
  if (place.kind === "stop") return { cls: place.tone || "tone-stop", svg: place.tone && place.tone !== "tone-stop" ? ICON.metro : ICON.bus };
  if (place.kind === "address") return { cls: "", svg: ICON_HOME };
  if (place.kind === "street") return { cls: "", svg: ICON_STREET };
  const category = String(place.category || "");
  if (/restaurant|fast_food|cafe|bar|pub|ice_cream|bakery|food|ristorante|fast food|gelateria|forno|pasticceria/.test(category)) return { cls: "", svg: ICON_FOOD };
  if (/pharmacy|hospital|clinic|doctor|dentist|farmacia|ospedale|clinica|medico|dentista/.test(category)) return { cls: "", svg: ICON_HEALTH };
  if (/school|university|college|kindergarten|library|scuola|università|istituto|biblioteca/.test(category)) return { cls: "", svg: ICON_SCHOOL };
  if (/shop|supermarket|mall|store|marketplace|supermercato|minimarket|abbigliamento|scarpe|centro commerciale|libreria|elettronica|telefonia|ottico|fiorista|arredamento|ferramenta|gioielleria|tabaccheria|edicola|enoteca|giocattoli|mercato/.test(category)) return { cls: "", svg: ICON_SHOP };
  return { cls: "", svg: ICON.pin };
}

// action: null | "star" (salva/togli il luogo) | "edit" (Casa, Lavoro) | "unstar-trip"
function placeRow(place, index, group, action) {
  const icon = placeIcon(place);
  let actionHtml = "";
  if (action === "star") {
    const on = isSavedPlace(place);
    actionHtml = '<button type="button" class="nav-row-action' + (on ? " is-on" : "") + '" data-action="star" data-group="' + group +
      '" data-index="' + index + '" aria-pressed="' + on + '" aria-label="' + (on ? "Togli dai preferiti" : "Salva nei preferiti") + '">' + ICON_STAR + "</button>";
  } else if (action === "edit") {
    actionHtml = '<button type="button" class="nav-row-action" data-action="edit" data-group="' + group + '" data-index="' + index +
      '" aria-label="Cambia l’indirizzo di ' + escapeHtml(place.name) + '">' + ICON_EDIT + "</button>";
  } else if (action === "unstar-trip") {
    actionHtml = '<button type="button" class="nav-row-action is-on" data-action="unstar-trip" data-group="' + group + '" data-index="' + index +
      '" aria-label="Togli il tragitto dai preferiti">' + ICON_STAR + "</button>";
  }
  return (
    '<li><div class="nav-row-wrap"><button type="button" class="nav-row" data-group="' + group + '" data-index="' + index + '">' +
    '<span class="nav-row-icon ' + icon.cls + '">' + icon.svg + "</span>" +
    '<span class="nav-row-text"><span class="nav-row-title">' + escapeHtml(place.name) + "</span>" +
    (place.sub ? '<span class="nav-row-sub' + (place.empty ? " is-empty" : "") + '">' + escapeHtml(place.sub) + "</span>" : "") +
    "</span></button>" + actionHtml + "</div></li>"
  );
}

function bindPlaceRows(container, groups) {
  container.querySelectorAll(".nav-row").forEach((row) => {
    row.addEventListener("click", () => {
      const place = groups[row.dataset.group][Number(row.dataset.index)];
      if (!place) return;
      if (place.pickMap) {
        startMapPick();
      } else if (place.trip) {
        nav.from = place.trip.from;
        nav.to = place.trip.to;
        showPlan();
      } else if (place.slot && place.empty) {
        startSettingSlot(place.slot);
      } else {
        choosePlace(place);
      }
    });
  });
  container.querySelectorAll(".nav-row-action").forEach((button) => {
    button.addEventListener("click", () => {
      const place = groups[button.dataset.group][Number(button.dataset.index)];
      if (!place) return;
      if (button.dataset.action === "star") {
        const on = toggleSavedPlace(place);
        button.classList.toggle("is-on", on);
        button.setAttribute("aria-pressed", String(on));
        button.setAttribute("aria-label", on ? "Togli dai preferiti" : "Salva nei preferiti");
        if (!$("#nav-search-input").value.trim()) renderSearchHome();
      } else if (button.dataset.action === "edit") {
        startSettingSlot(place.slot);
      } else if (button.dataset.action === "unstar-trip") {
        const saved = readSaved();
        saved.trips = saved.trips.filter((trip) => !(samePlace(trip.from, place.trip.from) && samePlace(trip.to, place.trip.to)));
        writeSaved(saved);
        renderSearchHome();
      }
    });
  });
}

/* ---------------- pagina di ricerca ---------------- */

// Impostare Casa, Lavoro o un nuovo luogo preferito: la ricerca sceglie il posto e lo salva.
function startSettingSlot(slot) {
  nav.settingSlot = slot;
  const input = $("#nav-search-input");
  input.value = "";
  input.placeholder = slot === "home" ? "Indirizzo di casa" : slot === "work" ? "Indirizzo del lavoro" : "Luogo da salvare nei preferiti";
  renderSearchHome();
  input.focus({ preventScroll: true });
}

function renderSearchHome() {
  const body = $("#nav-search-body");
  const saved = readSaved();
  const groups = {
    here: [{ here: true, name: "Posizione attuale", sub: "Usa dove ti trovi adesso" }],
    fav: [],
    trips: saved.trips.map((trip) => ({ trip, name: "Verso " + pointText(trip.to), sub: "Da " + pointText(trip.from) })),
    recent: readRecents(),
    popular: POPULAR_PLACES.slice(0, 8),
    map: [{ pickMap: true, name: "Cerca sulla mappa", sub: "Sposta la mappa e scegli il punto" }],
  };
  let html = '<ul class="nav-list">' + placeRow(groups.map[0], 0, "map", null) + "</ul>";

  if (nav.settingSlot) {
    // Mentre si imposta un preferito si mostrano solo i posti da cui sceglierlo.
    html += '<p class="nav-empty">Scrivi l’indirizzo, oppure scegli uno dei luoghi qui sotto.</p>';
  } else {
    if (nav.picking === "from") html += '<ul class="nav-list">' + placeRow(groups.here[0], 0, "here") + "</ul>";

    groups.fav = [
      saved.home ? { ...saved.home, slot: "home", name: "Casa", sub: saved.home.name } : { slot: "home", name: "Casa", sub: "Tocca per impostare", empty: true },
      saved.work ? { ...saved.work, slot: "work", name: "Lavoro", sub: saved.work.name } : { slot: "work", name: "Lavoro", sub: "Tocca per impostare", empty: true },
    ].concat(saved.places.map((place) => ({ ...place, saved: true })));
    html += '<div class="nav-section-head"><p class="nav-section">Preferiti</p>' +
      '<button type="button" class="text-button" id="nav-add-fav">+ Aggiungi</button></div><ul class="nav-list">' +
      groups.fav.map((place, i) => placeRow(place, i, "fav", place.slot ? (place.empty ? null : "edit") : "star")).join("") + "</ul>";

    if (groups.trips.length) {
      html += '<p class="nav-section">Tragitti preferiti</p><ul class="nav-list">' +
        groups.trips.map((trip, i) => placeRow(trip, i, "trips", "unstar-trip")).join("") + "</ul>";
    }

    // Aprendo dalla mappa, c'e' anche l'ultimo percorso: un tocco e si ritrovano i risultati.
    const last = readStorage(NAV_LAST_KEY, null);
    if (nav.picking === "to" && !nav.returnTo && last && last.to && !tripSaved(last.from, last.to)) {
      groups.last = [{ trip: last, name: pointText(last.to), sub: "Da " + pointText(last.from) }];
      html += '<p class="nav-section">Ultimo percorso</p><ul class="nav-list">' + placeRow(groups.last[0], 0, "last", null) + "</ul>";
    }
  }

  if (groups.recent.length) {
    html += '<p class="nav-section">Recenti</p><ul class="nav-list">' +
      groups.recent.map((p, i) => placeRow(p, i, "recent", nav.settingSlot ? null : "star")).join("") + "</ul>";
  }
  html += '<p class="nav-section">Mete frequenti</p><ul class="nav-list">' +
    groups.popular.map((p, i) => placeRow(p, i, "popular", nav.settingSlot ? null : "star")).join("") + "</ul>";

  body.innerHTML = html;
  bindPlaceRows(body, groups);
  const addButton = $("#nav-add-fav");
  if (addButton) addButton.addEventListener("click", () => startSettingSlot("place"));
}

// Campidoglio: da qui parte la numerazione delle vie consolari.
const ROME_CENTER = { lat: 41.8933, lon: 12.4829 };

// Parole che non distinguono una via dall'altra ("via", "di", "della"...).
const STREET_FILLERS = new Set([
  "via", "viale", "v", "piazza", "piazzale", "p", "largo", "corso", "vicolo", "lungotevere", "circonvallazione",
  "borgo", "strada", "di", "del", "della", "dello", "dei", "degli", "delle", "de", "d", "da", "n", "numero", "civico",
]);

// "Via del Corso": qui "corso" e' il nome, non il tipo di via. Un tipo di via messo in fondo (e non primo)
// resta fra le parole che distinguono la via.
function streetWords(text) {
  const tokens = normalizeText(text).split(" ");
  return tokens.filter((word, index) => word && (!STREET_FILLERS.has(word) ||
    (index > 0 && index === tokens.length - 1 && STREET_TYPES.has(word) && tokens.slice(0, index).every((other) => STREET_FILLERS.has(other)))));
}

// Abbreviazioni che si scrivono a mano: "p.zza di Spagna", "v.le Marconi", "c.so Trieste", "l.re Flaminio".
const ABBREVIATIONS = [
  [/(^|[\s,])p\.?\s?z{1,2}a(?=[\s.,]|$)\.?/gi, "$1piazza"],
  [/(^|[\s,])p\.?\s?le(?=[\s.,]|$)\.?/gi, "$1piazzale"],
  [/(^|[\s,])v\.?\s?le(?=[\s.,]|$)\.?/gi, "$1viale"],
  [/(^|[\s,])c\.?\s?so(?=[\s.,]|$)\.?/gi, "$1corso"],
  [/(^|[\s,])l\.?\s?go(?=[\s.,]|$)\.?/gi, "$1largo"],
  [/(^|[\s,])l\.?\s?re(?=[\s.,]|$)\.?/gi, "$1lungotevere"],
  [/(^|[\s,])str\.(?=\s|$)/gi, "$1strada"],
  [/(^|[\s,])v\.\s?(?=\S)/gi, "$1via "],
];

// "Via Ostiense 131, 00154 Roma", "via ostiense 131 int 3": si tolgono CAP, citta' e interno in fondo.
function tidyAddressText(text) {
  let value = String(text || "").replace(/\s+/g, " ").trim();
  for (const [pattern, word] of ABBREVIATIONS) value = value.replace(pattern, word);
  for (let guard = 0; guard < 5; guard += 1) {
    const before = value;
    value = value
      .replace(/[\s,]+(?:roma|rm|italia)\s*$/i, "")
      .replace(/[\s,]+0\d{4}\s*$/, "")
      .replace(/[\s,]+(?:int|interno|scala|sc|piano|pt)\.?\s*\w{1,3}\s*$/i, "")
      .replace(/[\s,]+$/, "");
    if (value === before) break;
  }
  return value;
}

// L'archivio scrive i numeri a parole ("VIA VENTI SETTEMBRE", "VITTORIO EMANUELE SECONDO"): chi cerca scrive
// "XX", "20" o "II". Per ogni parola di questo tipo si provano le forme alternative.
const NUMERI_CARDINALI = ["", "uno", "due", "tre", "quattro", "cinque", "sei", "sette", "otto", "nove", "dieci", "undici", "dodici", "tredici",
  "quattordici", "quindici", "sedici", "diciassette", "diciotto", "diciannove", "venti", "ventuno", "ventidue", "ventitre", "ventiquattro",
  "venticinque", "ventisei", "ventisette", "ventotto", "ventinove", "trenta", "trentuno", "trentadue", "trentatre", "trentaquattro",
  "trentacinque", "trentasei", "trentasette", "trentotto", "trentanove"];
const NUMERI_ORDINALI = ["", "primo", "secondo", "terzo", "quarto", "quinto", "sesto", "settimo", "ottavo", "nono", "decimo"];
const ROMANI = { i: 1, v: 5, x: 10 };

function numeralAlternatives(word) {
  let value = 0;
  if (/^\d{1,2}$/.test(word)) value = Number(word);
  else if (/^[ivx]{2,}$/.test(word)) {
    for (let i = 0; i < word.length; i += 1) {
      const current = ROMANI[word[i]];
      const next = ROMANI[word[i + 1]] || 0;
      value += current < next ? -current : current;
    }
  }
  if (value < 1 || value >= NUMERI_CARDINALI.length) return null;
  const cardinal = NUMERI_CARDINALI[value];
  let ordinal = NUMERI_ORDINALI[value];
  if (!ordinal) ordinal = (/(tre|sei)$/.test(cardinal) ? cardinal : cardinal.slice(0, -1)) + "esimo";
  return [word, cardinal, ordinal];
}

// Distanza tra due parole (per gli errori di battitura): bastano 1-2 modifiche.
function editDistance(a, b) {
  const row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i += 1) {
    let previous = row[0];
    row[0] = i;
    for (let j = 1; j <= b.length; j += 1) {
      const kept = row[j];
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, previous + (a[i - 1] === b[j - 1] ? 0 : 1));
      previous = kept;
    }
  }
  return row[b.length];
}

// "Via Prenestina 300", "via prenestina, 300", "via prenestina n. 300/b" -> via + numero civico.
function parseAddress(text) {
  const match = normalizeText(tidyAddressText(text)).match(/^(.*?[a-z].*?)\s+(?:n\s+)?(\d{1,4})\s*([a-z])?(?:\s+\d+)?$/);
  if (!match || !streetWords(match[1]).length) return null;
  return { street: match[1], number: Number(match[2]), label: match[2] + (match[3] || "").toUpperCase() };
}

/* ---------------- numeri civici ufficiali di Roma (ANNCSU) ---------------- */

// L'archivio nazionale dei numeri civici (Agenzia delle Entrate e Istat, CC BY 4.0) ha ogni civico di
// Roma con le sue coordinate; OpenStreetMap, e quindi Transitous, ne conosce solo una parte.
// In data/civici: vie.json (tutte le vie) e 32 file con i civici, scaricati solo quando servono.
const CIVICI_URL = "data/civici/";
const STREET_TYPES = new Set(["via", "viale", "piazza", "piazzale", "largo", "corso", "vicolo", "lungotevere", "circonvallazione", "borgo", "strada", "salita", "clivo", "vicolo", "galleria", "passeggiata", "rampa", "scalinata", "piazzetta", "lungomare", "traversa", "contrada", "localita"]);
let streetIndex = null;
const civiciShards = new Map();

function loadStreetIndex() {
  if (!streetIndex) {
    streetIndex = fetch(CIVICI_URL + "vie.json")
      .then((response) => {
        if (!response.ok) throw new Error("vie " + response.status);
        return response.json();
      })
      .then((rows) => rows.map(([name, shard, lat, lon]) => {
        const words = normalizeText(name).split(" ");
        return { name, shard, lat: lat / 1e5, lon: lon / 1e5, type: words[0], words: streetWords(name) };
      }))
      .catch((error) => {
        streetIndex = null;
        throw error;
      });
  }
  return streetIndex;
}

function loadCivici(shard) {
  if (!civiciShards.has(shard)) {
    civiciShards.set(shard, fetch(CIVICI_URL + "civici-" + String(shard).padStart(2, "0") + ".json")
      .then((response) => {
        if (!response.ok) throw new Error("civici " + response.status);
        return response.json();
      })
      .catch((error) => {
        civiciShards.delete(shard);
        throw error;
      }));
  }
  return civiciShards.get(shard);
}

// Ogni civico e' scritto come differenza dal precedente, in centomillesimi di grado.
function decodeCivici(entry) {
  let lat = entry[0];
  let lon = entry[1];
  return entry[2].split(";").map((part) => {
    const [label, delta] = part.split(":");
    const [dLat, dLon] = delta.split(",").map(Number);
    lat += dLat;
    lon += dLon;
    return { label, number: parseInt(label, 10), lat: lat / 1e5, lon: lon / 1e5 };
  });
}

function matchStreets(index, text, limit) {
  const typed = streetWords(text);
  if (!typed.length || typed.join("").length < 3) return [];
  const typedType = normalizeText(text).split(" ")[0];
  const near = referencePoint();
  // Ogni parola scritta ha le sue forme ("xx" -> "venti"); alla seconda passata si perdonano gli errori di battitura.
  const alternatives = typed.map((word) => numeralAlternatives(word) || [word]);
  const run = (fuzzy) => index
    .map((street) => {
      let typos = 0;
      const found = alternatives.every((forms) => forms.some((form) => street.words.some((candidate) => {
        if (candidate.startsWith(form)) return true;
        if (!fuzzy || form.length < 4) return false;
        const close = editDistance(form, candidate.slice(0, form.length)) <= (form.length >= 8 ? 2 : 1);
        if (close) typos += 1;
        return close;
      })));
      if (!found) return null;
      const flat = alternatives.flat();
      const extra = street.words.filter((candidate) => !flat.some((form) => candidate.startsWith(form))).length;
      const whole = alternatives.every((forms) => forms.some((form) => street.words.includes(form)));
      let score = (whole ? 3 : 0) - extra * 1.2 - typos - haversineMeters(near, street) / 5000;
      if (STREET_TYPES.has(typedType)) score += typedType === street.type ? 1.5 : -1;
      return { street, score };
    })
    .filter(Boolean)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((result) => result.street);
  const exact = run(false);
  return exact.length ? exact : run(true);
}

function distanceNote(place) {
  if (!state.position) return "";
  return metersLabel(haversineMeters(state.position, place)) + " · ";
}

// Indirizzi ufficiali: "via anapo 51" -> Via Anapo 51; "via anapo" -> la via.
async function officialAddresses(text) {
  text = tidyAddressText(text);
  const address = parseAddress(text);
  const index = await loadStreetIndex();
  const streets = matchStreets(index, address ? address.street : text, address ? 3 : 4);
  if (!address) {
    return streets.map((street) => ({ name: prettyName(street.name), sub: distanceNote(street) + "Roma", lat: street.lat, lon: street.lon, kind: "street" }));
  }
  const results = [];
  const typed = streetWords(address.street);
  for (const [position, street] of streets.entries()) {
    const shard = await loadCivici(street.shard);
    if (!shard[street.name]) continue;
    const numbers = decodeCivici(shard[street.name]);
    const exact = numbers.find((item) => item.label === address.label) || numbers.find((item) => item.number === address.number);
    const pretty = prettyName(street.name);
    if (exact) {
      results.push({ name: pretty + " " + exact.label, sub: distanceNote(exact) + "Roma", lat: exact.lat, lon: exact.lon, kind: "address" });
      continue;
    }
    // Il civico non esiste nell'archivio: lo si stima fra i due civici vicini dello stesso lato della via
    // (stessa parita'), solo sulla via piu' somigliante a quella scritta (non su "Via Capranica Prenestina").
    const flat = typed.flatMap((word) => numeralAlternatives(word) || [word]);
    const extraWords = street.words.filter((candidate) => !flat.some((form) => candidate.startsWith(form))).length;
    if (position > 0 || extraWords > 2) continue;
    const estimate = estimateCivico(numbers, address.number);
    if (estimate) {
      results.push({
        name: pretty + " " + address.label,
        sub: estimate.note + " · Roma",
        lat: estimate.far ? street.lat : estimate.lat,
        lon: estimate.far ? street.lon : estimate.lon,
        kind: "address",
        estimated: true,
      });
    }
  }
  return results;
}

// Un civico che l'archivio non ha: si cerca fra i civici dello stesso lato (pari o dispari) quello subito prima e
// quello subito dopo, e lo si mette in proporzione tra i due. Se i due sono lontani (la via ha un salto) vale il piu' vicino.
function estimateCivico(numbers, wanted) {
  const side = numbers.filter((item) => Number.isFinite(item.number) && item.number % 2 === wanted % 2);
  const pool = side.length ? side : numbers.filter((item) => Number.isFinite(item.number));
  let lower = null;
  let upper = null;
  for (const item of pool) {
    if (item.number < wanted && (!lower || item.number > lower.number)) lower = item;
    if (item.number > wanted && (!upper || item.number < upper.number)) upper = item;
  }
  if (lower && upper && haversineMeters(lower, upper) < 400) {
    const share = (wanted - lower.number) / (upper.number - lower.number);
    return {
      lat: lower.lat + (upper.lat - lower.lat) * share,
      lon: lower.lon + (upper.lon - lower.lon) * share,
      note: "Il " + wanted + " non è nell’archivio: posizione stimata tra il " + lower.label + " e il " + upper.label,
    };
  }
  const nearest = lower && upper ? (wanted - lower.number <= upper.number - wanted ? lower : upper) : lower || upper;
  if (!nearest) return null;
  // Il civico piu' vicino e' lontano (il 95 per il 5): meglio la via, senza fingere una precisione che non c'e'.
  if (Math.abs(nearest.number - wanted) > 30) return { far: true, note: "Il " + wanted + " non è nell’archivio: ti porto sulla via" };
  return { lat: nearest.lat, lon: nearest.lon, note: "Il " + wanted + " non c’è: ti porto al civico più vicino, il " + nearest.label };
}

function areaTown(item) {
  // Aree dal piu' grande al piu' piccolo: Italia / Lazio / Roma (provincia) / Genazzano, oppure
  // Italia / Lazio / Roma / Roma / Municipio Roma V. Il comune e' l'ultima prima dei municipi.
  const areas = (item.areas || []).map((area) => area.name).filter((name) => name && !/^Municipio/i.test(name));
  return areas.length > 2 ? areas[areas.length - 1] : areas.find((name) => name !== "Italia" && name !== "Lazio") || "";
}

// Il servizio mette spesso in cima civici sbagliati (Via Casilina km 71,700 a Ferentino per "via casilina 700",
// Via di Casal Boccone 208 per "via di boccea 200"): si riordina guardando via giusta, civico e distanza.
function rankGeocode(items, text) {
  const address = parseAddress(text);
  const typed = streetWords(address ? address.street : text);
  const near = referencePoint();
  return items
    .map((item, rank) => {
      const words = streetWords(item.street || item.name);
      const hits = typed.filter((word) => words.some((candidate) => candidate.startsWith(word))).length;
      const extra = words.filter((candidate) => !typed.some((word) => candidate.startsWith(word))).length;
      let score = -rank * 0.3;
      if (typed.length) score += hits === typed.length ? 6 - Math.min(extra, 3) * 0.5 : hits * 1.5;
      // Vicino conta molto (la farmacia a 200 m prima di quella a 5 km), ma in scala: da 20 a 40 km cambia poco.
      score -= Math.log2(1 + haversineMeters(near, item) / 1000) * 1.5;
      const result = { item, score, sameStreet: hits === typed.length && typed.length > 0, extra, exact: false, nearNumber: null };
      if (address) {
        const houseNumber = String(item.houseNumber || "");
        if (/km/i.test(houseNumber)) result.score -= 6;
        else if (houseNumber) {
          const number = parseInt(houseNumber, 10);
          if (number === address.number) {
            result.score += 4;
            result.exact = true;
          } else if (Math.abs(number - address.number) <= 12) {
            result.score += 2.5;
            result.nearNumber = number;
          } else result.score -= 1;
        } else if (item.type === "ADDRESS") result.score += 0.5;
      }
      return result;
    })
    .sort((a, b) => b.score - a.score);
}

async function geocodeRequest(text) {
  const near = referencePoint();
  const url = TRANSITOUS + "/v1/geocode?text=" + encodeURIComponent(text) + "&place=" + near.lat.toFixed(4) + "," + near.lon.toFixed(4) +
    "&placeBias=5&numResults=20&language=it";
  const response = await fetch(url);
  if (!response.ok) throw new Error("ricerca non disponibile");
  const payload = await response.json();
  return (Array.isArray(payload) ? payload : [])
    .filter((item) => Number.isFinite(item.lat) && Number.isFinite(item.lon))
    // Solo il Lazio: stesso riquadro della ricerca delle fermate.
    .filter((item) => item.lat > 40.7 && item.lat < 43.0 && item.lon > 11.3 && item.lon < 14.1);
}

async function geocode(text) {
  const key = text.toLowerCase();
  if (geocodeCache.has(key)) return geocodeCache.get(key);
  const address = parseAddress(text);
  let ranked = rankGeocode(await geocodeRequest(text), text);

  // Civico che OpenStreetMap non conosce: meglio portare sulla via giusta che su un'altra via.
  let streetOnly = null;
  if (address && !ranked.some((r) => r.sameStreet && (r.exact || r.nearNumber !== null))) {
    const streets = rankGeocode(await geocodeRequest(address.street), address.street)
      .filter((r) => r.sameStreet && r.extra === 0 && r.item.type === "ADDRESS" && !r.item.houseNumber);
    // La numerazione parte dal lato verso il centro: per i civici bassi si sceglie quel tratto.
    if (address.number <= 60) streets.sort((a, b) => haversineMeters(ROME_CENTER, a.item) - haversineMeters(ROME_CENTER, b.item));
    streetOnly = streets[0] || null;
    if (streetOnly) ranked = [streetOnly].concat(ranked);
  }

  const places = ranked.map((r) => {
    const item = r.item;
    const town = areaTown(item);
    const isStop = item.type === "STOP";
    const local = isStop ? localStopFor(transitousStopId(item.id), ATAC_FEED) : null;
    let name = local ? local.name : prettyName(item.name);
    let sub = isStop ? (local ? stopSubtitle(local) : "Fermata") + (town ? ", " + town : "") : town;
    if (!isStop && item.street && item.houseNumber && item.name.indexOf(item.street) === -1) sub = [item.street + " " + item.houseNumber, town].filter(Boolean).join(", ");
    if (address && r.nearNumber !== null && r.sameStreet && r.extra === 0) sub = "Civico più vicino al " + address.number + (town ? " · " + town : "");
    if (r === streetOnly) sub = "Civico " + address.number + " non trovato: ti porto sulla via" + (town ? " · " + town : "");
    if (!isStop && r !== streetOnly) sub = distanceNote(item) + sub;
    return {
      name,
      sub,
      lat: item.lat,
      lon: item.lon,
      category: item.category || "",
      kind: isStop ? "stop" : "place",
      tone: local && local.mode === "MetroStation" ? stopTone(local) : isStop ? "tone-stop" : "",
    };
  });
  const unique = dedupePlaces(places).slice(0, 10);
  geocodeCache.set(key, unique);
  return unique;
}

function renderFound(local, remote, waiting, official = [], addressFirst = false) {
  const body = $("#nav-search-body");
  const known = local.concat(official);
  // Con gli indirizzi ufficiali, le vie e i civici di Transitous a Roma sono doppioni meno precisi.
  const remoteOnly = remote.filter((place) => !known.some((other) => normalizeText(other.name) === normalizeText(place.name) && haversineMeters(other, place) < 400) &&
    !(official.length && place.kind === "place" && !place.category && official.some((other) => haversineMeters(other, place) < 1500)));
  const groups = { local, remote: remoteOnly, official, map: [{ pickMap: true, name: "Cerca sulla mappa", sub: "Non lo trovi? Sceglilo sulla mappa" }] };
  const section = (title, list, group) => list.length
    ? '<p class="nav-section">' + title + '</p><ul class="nav-list">' + list.map((p, i) => placeRow(p, i, group, nav.settingSlot || p.slot ? null : "star")).join("") + "</ul>"
    : "";
  const addresses = section("Indirizzi", official, "official");
  let html = (addressFirst ? addresses : "") + section("Suggerimenti", local, "local") + section("Luoghi", remoteOnly, "remote") + (addressFirst ? "" : addresses);
  if (!waiting) html += '<ul class="nav-list nav-list-map">' + placeRow(groups.map[0], 0, "map", null) + "</ul>";
  if (!local.length && !remoteOnly.length && !official.length) {
    html = waiting
      ? '<div class="skeleton trip-skeleton"></div>'
      : '<p class="nav-empty">Nessun luogo con questo nome. Prova con la via, il quartiere o il nome del locale.</p>';
  }
  body.innerHTML = html;
  bindPlaceRows(body, groups);
}

function onSearchInput() {
  const text = $("#nav-search-input").value.trim();
  window.clearTimeout(geocodeTimer);
  if (!text) {
    renderSearchHome();
    return;
  }
  // Subito i suggerimenti che l'app conosce gia' (mete frequenti, preferiti, fermate): bastano 1-2 lettere.
  const local = localSuggestions(text);
  renderFound(local, [], text.length >= 2);
  if (text.length < 2) return;

  // "via ...", "piazza ..." o un numero civico: in cima gli indirizzi.
  const address = parseAddress(text);
  const addressFirst = Boolean(address) || STREET_TYPES.has(normalizeText(tidyAddressText(text)).split(" ")[0]);
  // Con un civico, dei risultati di Transitous restano solo locali, fermate e la via giusta
  // (niente "Via Napoli 51" per "via anapo 51").
  const relevant = (list) => address
    ? list.filter((place) => place.kind === "stop" || place.category || matchesWords(normalizeText(place.name), streetWords(address.street)))
    : list;
  const body = $("#nav-search-body");
  body.setAttribute("aria-busy", "true");
  geocodeTimer = window.setTimeout(async () => {
    const token = ++geocodeToken;
    let official = [];
    let mine = [];
    let places = [];
    const merged = () => dedupePlaces(mine.concat(places));
    // Indirizzi ufficiali e luoghi del file arrivano prima (file sul sito): si mostrano senza aspettare Transitous.
    const officialDone = officialAddresses(text)
      .then((list) => {
        official = list;
        if (token === geocodeToken) renderFound(local, merged(), true, official, addressFirst);
      })
      .catch(() => {});
    const luoghiDone = searchLuoghi(text)
      .then((list) => {
        mine = relevant(list);
        if (token === geocodeToken) renderFound(local, merged(), true, official, addressFirst);
      })
      .catch(() => {});
    try {
      places = relevant(await geocode(tidyAddressText(text)));
      await Promise.all([officialDone, luoghiDone]);
      if (token !== geocodeToken) return;
      renderFound(local, merged(), false, official, addressFirst);
    } catch (error) {
      await Promise.all([officialDone, luoghiDone]);
      if (token !== geocodeToken) return;
      if (official.length || mine.length) renderFound(local, mine, false, official, addressFirst);
      else if (!local.length) body.innerHTML = '<p class="nav-empty">La ricerca non risponde adesso. Controlla la connessione e riprova.</p>';
    } finally {
      if (token === geocodeToken) body.removeAttribute("aria-busy");
    }
  }, 200);
}

function choosePlace(place) {
  // Si sta impostando Casa, Lavoro o un preferito: si salva e si torna all'elenco.
  if (nav.settingSlot) {
    const saved = readSaved();
    const point = cleanPoint(place.here ? state.position && { name: "Posizione attuale", lat: state.position.lat, lon: state.position.lon } : place);
    if (nav.settingSlot === "home") saved.home = point;
    else if (nav.settingSlot === "work") saved.work = point;
    else if (!saved.places.some((item) => samePlace(item, point))) saved.places.unshift(point);
    writeSaved(saved);
    const label = nav.settingSlot === "home" ? "Casa" : nav.settingSlot === "work" ? "Lavoro" : place.name;
    nav.settingSlot = null;
    toast("Fatto: «" + label + "» è nei preferiti.");
    const input = $("#nav-search-input");
    input.value = "";
    input.placeholder = nav.picking === "from" ? "Da dove parti?" : "Dove vuoi andare?";
    renderSearchHome();
    return;
  }

  // Casa e Lavoro si usano col loro indirizzo, ma nella pianificazione si leggono col loro nome.
  const target = place.slot ? { ...place, name: place.name, sub: place.sub } : place;
  if (!place.popular && !place.slot && !place.trip) rememberPlace(target);
  const chosen = place.here ? { here: true } : cleanPoint(target);
  if (nav.picking === "from") nav.from = chosen;
  else {
    nav.to = chosen;
    if (!nav.returnTo) nav.from = { here: true };
  }
  if (!nav.to) {
    startSearch("to", "plan");
    return;
  }
  showPlan();
}

/* ---------------- pianifica un viaggio ---------------- */

function pointText(point) {
  if (!point) return "";
  return point.here ? "Posizione attuale" : point.name;
}

function showPlan(replan = true) {
  openNavPanel("plan");
  if (nav.to) writeStorage(NAV_LAST_KEY, { from: nav.from, to: nav.to });
  $("#nav-from-text").textContent = pointText(nav.from);
  const toText = $("#nav-to-text");
  toText.textContent = nav.to ? pointText(nav.to) : "Scegli la meta";
  toText.classList.toggle("is-empty", !nav.to);
  updateTripStar();
  updateTimeText();
  if (replan || !nav.itineraries.length) planTrip();
}

function timeParam() {
  if (nav.timeMode === "now" || !nav.timeValue) return null;
  const [hours, minutes] = nav.timeValue.split(":").map(Number);
  const date = new Date();
  date.setDate(date.getDate() + (nav.timeDay || 0));
  date.setHours(hours, minutes, 0, 0);
  return date.toISOString();
}

const DAY_FORMAT = new Intl.DateTimeFormat(I18N.locale, { weekday: "short", day: "numeric", month: "short" });

function dayLabel(offset) {
  if (offset === 0) return "Oggi";
  if (offset === 1) return "Domani";
  const date = new Date();
  date.setDate(date.getDate() + offset);
  const text = DAY_FORMAT.format(date);
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function updateTimeText() {
  const label = $("#nav-time-text");
  // Testo corto: deve stare su una riga nel tasto.
  const day = nav.timeDay || 0;
  const when = day === 0 ? "" : dayLabel(day) + " ";
  if (nav.timeMode === "depart") label.textContent = (day ? when : "Partenza ") + "alle " + nav.timeValue;
  else if (nav.timeMode === "arrive") label.textContent = (day ? when : "Arrivo ") + "verso le " + nav.timeValue;
  else label.textContent = "Partendo ora";
}

function planSkeleton() {
  return Array.from({ length: 3 }).map(() => '<div class="skeleton trip-skeleton"></div>').join("");
}

// "Senza gradini": Transitous calcola i tratti a piedi per carrozzina e passeggino (niente scale, dove
// OpenStreetMap lo sa). Non dice invece quali mezzi hanno la pedana o l'ascensore: segna tutto "non accessibile"
// (anche la metro), quindi quel dato non si usa e nell'app lo diciamo.
function accessParams(params) {
  if (state.settings.accessible) params.set("pedestrianProfile", "WHEELCHAIR");
  return params;
}

async function planTrip(more) {
  if (!nav.to) return;
  const results = $("#nav-results");
  const token = ++nav.token;
  if (!more) {
    nav.itineraries = [];
    nav.direct = [];
    nav.nextCursor = null;
    results.setAttribute("aria-busy", "true");
    results.innerHTML = planSkeleton();
  }

  try {
    const [from, to] = await Promise.all([resolvePoint(nav.from), resolvePoint(nav.to)]);
    const params = new URLSearchParams({
      fromPlace: from.lat.toFixed(6) + "," + from.lon.toFixed(6),
      toPlace: to.lat.toFixed(6) + "," + to.lon.toFixed(6),
      numItineraries: "8",
      directModes: "WALK,BIKE",
      maxDirectTime: "5400",
      // Di serie Transitous guarda solo 15 minuti di partenze e al massimo 15 minuti a piedi
      // all’inizio e alla fine: troppo poco, molte mete restavano senza percorso. Con un orario
      // scelto basta mezz'ora: con un'ora "Arriva entro le 8:30" proponeva arrivi alle 7:30.
      searchWindow: "3600",
      maxPreTransitTime: "1800",
      maxPostTransitTime: "1800",
    });
    accessParams(params);
    const time = timeParam();
    // Con un orario scelto si guardano le soluzioni da 10 minuti prima a 10 minuti dopo: partenze
    // ("Parti") o arrivi ("Arriva entro") fra T-10 e T+10.
    const chosen = time ? new Date(time).getTime() : null;
    if (chosen !== null) {
      params.set("time", new Date(chosen + (nav.timeMode === "arrive" ? 10 : -10) * 60000).toISOString());
      params.set("searchWindow", "1200");
    }
    if (nav.timeMode === "arrive") params.set("arriveBy", "true");
    if (more && nav.nextCursor) params.set("pageCursor", nav.nextCursor);

    const response = await fetch(TRANSITOUS + "/v5/plan?" + params.toString());
    if (!response.ok) throw new Error("pianificatore: risposta " + response.status);
    const payload = await response.json();
    if (token !== nav.token) return;

    const known = new Set(nav.itineraries.map((it) => it.startTime + "|" + it.endTime + "|" + it.legs.length));
    // Prima pagina: solo dentro i 10 minuti; le pagine chieste dopo ("Partenze piu' tardi") si mostrano tutte.
    const inWindow = (it) => {
      if (chosen === null || more) return true;
      const moment = Date.parse(nav.timeMode === "arrive" ? it.endTime : it.startTime);
      return Math.abs(moment - chosen) <= 10 * 60000 + 30000;
    };
    (payload.itineraries || [])
      .filter((it) => !it.legs.some(implausibleLeg))
      .filter(inWindow)
      .forEach((it) => {
        const key = it.startTime + "|" + it.endTime + "|" + it.legs.length;
        if (!known.has(key)) nav.itineraries.push(it);
      });
    if (!more) nav.direct = payload.direct || [];
    // Con "Arriva entro" le altre soluzioni utili sono quelle che partono prima.
    nav.nextCursor = (nav.timeMode === "arrive" ? payload.previousPageCursor : payload.nextPageCursor) || null;
    // Pagina vuota (per esempio di notte): si prova da sola la pagina dopo, una volta.
    if (!nav.itineraries.length && nav.nextCursor && !more) {
      planTrip(true);
      return;
    }
    renderPlan();
  } catch (error) {
    if (token !== nav.token) return;
    results.innerHTML = /posizione/.test(error.message)
      ? '<p class="nav-empty">Non trovo la tua posizione. Attivala per questo sito oppure scegli un punto di partenza.</p>'
      : '<p class="nav-empty">Non riesco a calcolare il percorso adesso. Controlla la connessione e riprova.</p>';
    console.warn("pianificazione non riuscita:", error);
  } finally {
    if (token === nav.token) results.removeAttribute("aria-busy");
  }
}

// Alcune corse ATAC arrivano da Transitous con un tempo reale sballato: tutte le fermate allo stesso
// minuto, cosi' un bus di 7 minuti risulta di 0. Un percorso costruito su quei tempi puo' promettere
// coincidenze impossibili, quindi si scarta. Regola: tratta prevista di almeno 4 minuti che in tempo
// reale durerebbe meno della meta'.
function implausibleLeg(leg) {
  if (!isTransit(leg) || !leg.realTime || !leg.scheduledStartTime || !leg.scheduledEndTime) return false;
  const scheduled = new Date(leg.scheduledEndTime) - new Date(leg.scheduledStartTime);
  const live = new Date(leg.endTime) - new Date(leg.startTime);
  return scheduled >= 240000 && live < scheduled * 0.5;
}

function walkingSeconds(itinerary) {
  return itinerary.legs.filter((leg) => !isTransit(leg)).reduce((sum, leg) => sum + (leg.duration || 0), 0);
}

// Stesse linee dalla stessa fermata = stessa scheda, con piu' orari di partenza (come fa Moovit).
// Stesse fermate di salita e discesa = stesso tragitto, anche con linee diverse (come Moovit:
// "3NAV / 19BUS" da Pitagora con gli orari di tutte e due). Senza mezzi: a piedi o in bici.
function tripSignature(itinerary) {
  const transit = itinerary.legs.filter(isTransit);
  if (!transit.length) return "diretto:" + itinerary.legs.map((leg) => leg.mode).join(",");
  return transit.map((leg) => normalizeText(placeLabel(leg.from, "")) + ">" + normalizeText(placeLabel(leg.to, ""))).join("|");
}

function groupItineraries(list) {
  const groups = new Map();
  list.forEach((itinerary) => {
    const signature = tripSignature(itinerary);
    if (!groups.has(signature)) groups.set(signature, []);
    groups.get(signature).push(itinerary);
  });
  // Partendo: in testa la corsa che parte prima. Con "Arriva entro": quella che parte piu' tardi,
  // cioe' che arriva piu' vicino all'ora scelta.
  const latestFirst = nav.timeMode === "arrive";
  return Array.from(groups.values()).map((items) => {
    items.sort((a, b) => (latestFirst ? -1 : 1) * (new Date(a.startTime) - new Date(b.startTime)));
    return { best: items[0], all: items };
  });
}

function sortGroups(groups) {
  // "Arriva entro": prima chi arriva piu' vicino all'ora scelta (e quindi parte piu' tardi).
  const byArrival = nav.timeMode === "arrive"
    ? (a, b) => new Date(b.best.endTime) - new Date(a.best.endTime) || new Date(b.best.startTime) - new Date(a.best.startTime)
    : (a, b) => new Date(a.best.endTime) - new Date(b.best.endTime);
  if (nav.sort === "walk") return groups.sort((a, b) => walkingSeconds(a.best) - walkingSeconds(b.best) || byArrival(a, b));
  if (nav.sort === "changes") return groups.sort((a, b) => a.best.transfers - b.best.transfers || byArrival(a, b));
  return groups.sort(byArrival);
}

function departureLine(group) {
  const first = group.best.legs.find(isTransit);
  if (!first) return "";
  const now = new Date();
  const firstStart = new Date(first.startTime).getTime();
  const times = group.all
    .map((it) => it.legs.find(isTransit))
    .filter(Boolean)
    // Solo le corse vicine: un COTRAL di domattina non serve accanto a quello di stasera.
    .filter((leg) => Math.abs(new Date(leg.startTime).getTime() - firstStart) <= 2 * 3600000)
    .slice(0, 4)
    .sort((a, b) => new Date(a.startTime) - new Date(b.startTime))
    .map((leg) => ({ leg, minutes: Math.round((new Date(leg.startTime) - now) / 60000) }));
  // "Parte tra 2 min, 11 min" entro l'ora, "alle 08:32, 08:41" piu' avanti (o un altro giorno).
  const strong = (item, text) => '<strong class="' + (item.leg.realTime ? "is-live" : "") + '">' + text + "</strong>";
  const soon = times.filter((item) => item.minutes > 0 && item.minutes < 60).map((item) => strong(item, item.minutes + " min"));
  const later = times.filter((item) => item.minutes >= 60).map((item) => strong(item, clockOf(item.leg.startTime)));
  const parts = [];
  if (times.some((item) => item.minutes <= 0)) parts.push(strong(times[0], "adesso"));
  if (soon.length) parts.push("tra " + soon.join(", "));
  if (later.length) parts.push("alle " + later.join(", "));
  return '<p class="trip-depart">Parte ' + parts.join(", poi ") + " da " + escapeHtml(placeLabel(first.from, "fermata")) + "</p>";
}

// Per ogni tratta coi mezzi, le linee che la fanno nel gruppo: "3NAV / 19BUS".
function groupLines(group) {
  const sets = [];
  group.all.forEach((itinerary) => {
    itinerary.legs.filter(isTransit).forEach((leg, k) => {
      sets[k] = sets[k] || [];
      if (!sets[k].some((item) => item.line === legLine(leg))) sets[k].push({ line: legLine(leg), leg });
    });
  });
  return sets;
}

function groupLegsHtml(group) {
  const sets = groupLines(group);
  const parts = [];
  let k = 0;
  group.best.legs.forEach((leg) => {
    if (isTransit(leg)) {
      const set = sets[k++] || [{ line: legLine(leg), leg }];
      parts.push('<span class="leg-chip ' + legTone(leg) + '">' + ICON[legKind(leg)] + escapeHtml(set.slice(0, 3).map((item) => item.line).join(" / ") + (set.length > 3 ? " +" + (set.length - 3) : "")) + "</span>");
    } else if (leg.mode === "WALK" && leg.duration >= 60) parts.push('<span class="leg-walk" title="A piedi">' + ICON.walk + "</span>");
  });
  return '<div class="legs">' + parts.join(ICON.sep) + "</div>";
}

// "tra 1 min, 15, 25" entro l'ora, poi l'orario: come nell'elenco delle partenze.
function timesText(legs) {
  const now = Date.now();
  return legs.map((leg, i) => {
    const minutes = Math.round((Date.parse(leg.startTime) - now) / 60000);
    const text = minutes <= 0 ? "adesso" : minutes < 60 ? minutes + (i === 0 ? " min" : "") : clockOf(leg.startTime);
    return '<strong class="' + (leg.realTime ? "is-live" : "") + '">' + text + "</strong>";
  }).join(", ");
}

function tripCard(group, index) {
  const it = group.best;
  const minutes = Math.round(it.duration / 60);
  const walk = Math.round(walkingSeconds(it) / 60);
  const extra = [walk ? durationLabel(walk) + " a piedi" : "", it.transfers ? it.transfers + (it.transfers === 1 ? " cambio" : " cambi") : "senza cambi"].filter(Boolean).join(" · ");
  return (
    '<button type="button" class="trip-card" data-group="' + index + '">' +
    '<span class="trip-time"><span class="trip-duration">' + (minutes < 60 ? minutes + " <small>min</small>" : Math.floor(minutes / 60) + '<span class="unit">h</span>' + (minutes % 60 ? " " + (minutes % 60) + " <small>min</small>" : "")) + "</span>" +
    '<span class="trip-clock">' + clockOf(it.startTime) + "<strong>" + clockOf(it.endTime) + "</strong></span></span>" +
    '<span class="trip-body">' + groupLegsHtml(group) + departureLine(group) + '<p class="trip-extra">' + extra + "</p></span>" +
    "</button>"
  );
}

function renderPlan() {
  const results = $("#nav-results");
  const groups = sortGroups(groupItineraries(nav.itineraries));
  nav.groups = groups;
  let html = "";

  if (groups.length) {
    html += groups.map(tripCard).join("");
  } else {
    html += '<p class="nav-empty">Nessun percorso con i mezzi a quest’ora. Prova un altro orario, oppure a piedi o in bici.</p>';
  }

  const walk = nav.direct.find((d) => d.legs.every((leg) => leg.mode === "WALK"));
  const bike = nav.direct.find((d) => d.legs.some((leg) => leg.mode === "BIKE"));
  if (walk || bike) {
    html += '<p class="nav-section">A piedi e in bici</p><div class="direct-grid">';
    [["walk", walk, "A piedi"], ["bike", bike, "Bici"]].forEach(([kind, it, label]) => {
      if (!it) return;
      const meters = it.legs.reduce((sum, leg) => sum + (leg.distance || 0), 0);
      html += '<button type="button" class="direct-card" data-direct="' + kind + '"><strong>' + durationLabel(it.duration / 60) +
        '</strong><span>' + ICON[kind] + label + " " + metersLabel(meters) + "</span></button>";
    });
    html += "</div>";
  }

  if (nav.nextCursor && groups.length) html += '<button type="button" class="pill-button nav-more" id="nav-more">' + (nav.timeMode === "arrive" ? "Partenze prima" : "Partenze più tardi") + '</button>';
  if (state.settings.accessible) {
    html += '<p class="nav-credit">Percorso a piedi senza gradini, dove OpenStreetMap lo sa. Gli orari non dicono quali mezzi e quali ascensori funzionano: controlla con ATAC prima di partire.</p>';
  }
  html += '<p class="nav-credit">Percorsi calcolati con <a href="https://transitous.org/sources/" target="_blank" rel="noopener">Transitous</a>, dati di Roma Mobilità e Trenitalia.</p>';
  results.innerHTML = html;

  results.querySelectorAll("[data-group]").forEach((card) => {
    card.addEventListener("click", () => showItinerary(nav.groups[Number(card.dataset.group)].best));
  });
  results.querySelectorAll("[data-direct]").forEach((card) => {
    card.addEventListener("click", () => showItinerary(card.dataset.direct === "walk" ? walk : bike));
  });
  const moreButton = $("#nav-more");
  if (moreButton) moreButton.addEventListener("click", () => {
    moreButton.disabled = true;
    moreButton.textContent = "Cerco…";
    planTrip(true);
  });
}

/* ---------------- percorso sulla mappa ---------------- */

function clearRoute() {
  $("#view-map").style.removeProperty("--route-h");
  if (nav.routeLayer) nav.routeLayer.remove();
  nav.routeLayer = null;
  nav.shown = null;
  $("#route-sheet").hidden = true;
  $("#view-map").classList.remove("has-route");
  window.setTimeout(() => map.invalidateSize(), 0);
  $("#nav-open").hidden = false;
  $("#btn-gps").hidden = false;
  $("#btn-fleet").hidden = false;
  refreshMarkers();
}

// Scheda del percorso: la maniglia in alto la alza o l'abbassa a piacere (da un terzo a quasi tutto lo schermo); la mappa
// sopra occupa lo spazio che resta. Molto vicino al massimo scatta al massimo.
function wireRouteSheetDrag() {
  const sheet = $("#route-sheet");
  const view = $("#view-map");
  const handle = sheet && sheet.querySelector(".route-grab");
  if (!handle) return;
  let d = null;
  const bounds = () => {
    const h = view.clientHeight;
    return { h, min: Math.round(h * 0.28), max: Math.round(h * 0.88) };
  };
  const set = (px) => view.style.setProperty("--route-h", Math.round(px) + "px");
  const down = (event) => {
    if (event.button > 0 || event.target.closest("button")) return;
    const b = bounds();
    d = { id: event.pointerId, y0: event.clientY, h0: sheet.offsetHeight, b };
    handle.setPointerCapture?.(event.pointerId);
    sheet.classList.add("is-dragging");
  };
  const moveFn = (event) => {
    if (!d || event.pointerId !== d.id) return;
    let h = d.h0 + (d.y0 - event.clientY);
    if (h > d.b.max) h = d.b.max + rubberband(h - d.b.max, d.b.max);
    if (h < d.b.min) h = d.b.min - rubberband(d.b.min - h, d.b.max);
    set(h);
  };
  const up = () => {
    if (!d) return;
    const { b } = d;
    d = null;
    sheet.classList.remove("is-dragging");
    let h = sheet.offsetHeight;
    h = Math.min(b.max, Math.max(b.min, h));
    if (h > b.max - Math.max(40, (b.max - b.min) * 0.1)) h = b.max;
    set(h);
    window.setTimeout(() => map && map.invalidateSize(), 0);
  };
  [handle, sheet.querySelector(".route-sheet-head")].forEach((el) => {
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointermove", moveFn);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
  });
}

function drawRoute(itinerary) {
  if (nav.routeLayer) nav.routeLayer.remove();
  const layer = L.layerGroup();
  const bounds = [];
  const ring = darkNow() ? BAR_DARK : "#ffffff";

  itinerary.legs.forEach((leg) => {
    const geometry = leg.legGeometry;
    const points = geometry && geometry.points ? decodePolyline(geometry.points, geometry.precision || 6) : [[leg.from.lat, leg.from.lon], [leg.to.lat, leg.to.lon]];
    points.forEach((point) => bounds.push(point));
    const transit = isTransit(leg);
    L.polyline(points, {
      color: transit ? legColor(leg) : darkNow() ? "#9aa7bf" : "#5b6680",
      weight: transit ? 6 : 4,
      opacity: 0.95,
      dashArray: transit ? null : "1 8",
      lineCap: "round",
    }).addTo(layer);
    if (transit) {
      [leg.from, leg.to].forEach((stop) => {
        L.circleMarker([stop.lat, stop.lon], { radius: 6, color: legColor(leg), weight: 3, fillColor: ring, fillOpacity: 1 }).addTo(layer);
      });
    }
  });

  const first = itinerary.legs[0].from;
  const last = itinerary.legs[itinerary.legs.length - 1].to;
  L.circleMarker([first.lat, first.lon], { radius: 7, color: ring, weight: 3, fillColor: "#2f7fd1", fillOpacity: 1 }).addTo(layer);
  L.circleMarker([last.lat, last.lon], { radius: 8, color: ring, weight: 3, fillColor: "#e0572e", fillOpacity: 1 }).addTo(layer);

  layer.addTo(map);
  nav.routeLayer = layer;
  // La mappa ora occupa solo la parte sopra la lista: basta un margine uguale su tutti i lati.
  map.fitBounds(bounds, { padding: [30, 30] });
}

function stepHtml({ cls, tone, place, placeStop, note, time, live, extra }) {
  const link = placeStop ? ' is-link" data-open="' + escapeHtml(placeStop.id) + '" role="button" tabindex="0' : "";
  return (
    '<li class="step ' + cls + '" style="--tone:' + tone + '">' +
    '<span class="step-rail" aria-hidden="true"></span><span class="step-dot" aria-hidden="true"></span>' +
    '<div class="step-main"><div class="step-place' + link + '">' + escapeHtml(place) + "</div>" +
    (note ? '<div class="step-note">' + note + "</div>" : "") + (extra || "") + "</div>" +
    '<span class="step-time' + (live ? " is-live" : "") + '">' + (time || "") + "</span></li>"
  );
}

function lineChoices(itinerary, k) {
  const group = (nav.groups || []).find((item) => item.all.includes(itinerary));
  if (!group) return [];
  const byLine = new Map();
  group.all.forEach((other) => {
    const leg = other.legs.filter(isTransit)[k];
    if (!leg || Date.parse(leg.startTime) < Date.now() - 60000) return;
    const key = legLine(leg) + "|" + (leg.headsign || "");
    if (!byLine.has(key)) byLine.set(key, []);
    byLine.get(key).push(leg);
  });
  return Array.from(byLine.values())
    .map((list) => list.sort((a, b) => Date.parse(a.startTime) - Date.parse(b.startTime)).slice(0, 3))
    .sort((a, b) => Date.parse(a[0].startTime) - Date.parse(b[0].startTime));
}

function choicesHtml(choices) {
  if (choices.length < 2 && !(choices[0] && choices[0].length > 1)) return "";
  return '<ul class="step-choices">' + choices.map((list) =>
    "<li>" + legChip(list[0]) + '<span class="choice-head">' + escapeHtml(prettyName(list[0].headsign || "")) + "</span>" +
    '<span class="choice-times">' + timesText(list) + "</span></li>").join("") + "</ul>";
}

function renderSteps(itinerary) {
  const fromName = pointText(nav.from) || "Partenza";
  const toName = pointText(nav.to) || "Arrivo";
  const steps = [];
  const legs = itinerary.legs;
  let transitIndex = 0;

  legs.forEach((leg, index) => {
    const isFirst = index === 0;
    const startName = isFirst ? fromName : placeLabel(leg.from, "Fermata");
    if (isTransit(leg)) {
      const tone = legColor(leg);
      const stops = (leg.intermediateStops || []).filter((stop) => stop.name);
      const count = stops.length + 1;
      const minutes = minutesBetween(leg.startTime, leg.endTime);
      const list = stops.length
        ? '<button type="button" class="step-toggle" aria-expanded="false">' + count + " fermate · " + durationLabel(minutes) + "</button>" +
          '<ul class="step-stops" hidden>' + stops.map((stop) =>
            "<li><span>" + escapeHtml(placeLabel(stop, "Fermata")) + "</span><span>" + clockOf(stop.arrival || stop.departure) + "</span></li>").join("") + "</ul>"
        : '<div class="step-note">' + count + " fermata · " + durationLabel(minutes) + "</div>";
      steps.push(stepHtml({
        cls: "is-transit",
        tone,
        place: startName,
        placeStop: localStopForLeg(leg.from),
        note: null,
        time: clockOf(leg.startTime),
        live: leg.realTime,
        extra: '<div class="step-line">' + legChip(leg) + "<span>verso " + escapeHtml(prettyName(leg.headsign || "")) + "</span></div>" +
          choicesHtml(lineChoices(itinerary, transitIndex++)) + list,
      }));
    } else {
      const minutes = Math.max(1, Math.round((leg.duration || 0) / 60));
      const label = leg.mode === "BIKE" ? "In bici" : "A piedi";
      steps.push(stepHtml({
        cls: "is-walk",
        tone: "var(--scheduled)",
        place: startName,
        placeStop: isFirst ? null : localStopForLeg(leg.from),
        note: label + " " + durationLabel(minutes) + (leg.distance ? " · " + metersLabel(leg.distance) : ""),
        time: clockOf(leg.startTime),
        live: false,
      }));
    }
  });

  const lastLeg = legs[legs.length - 1];
  steps.push(stepHtml({ cls: "is-end", tone: "#e0572e", place: toName, note: "Sei arrivato", time: clockOf(lastLeg.endTime), live: false }));

  const list = $("#route-steps");
  list.innerHTML = steps.join("");
  list.querySelectorAll(".step-toggle").forEach((button) => {
    button.addEventListener("click", () => {
      const stopsList = button.nextElementSibling;
      const open = stopsList.hidden;
      stopsList.hidden = !open;
      button.setAttribute("aria-expanded", open ? "true" : "false");
    });
  });
  list.querySelectorAll("[data-open]").forEach((item) => {
    const open = () => {
      const stop = state.byId.get(item.dataset.open);
      if (stop) openStop(stop);
    };
    item.addEventListener("click", open);
    item.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        open();
      }
    });
  });
}

function showItinerary(itinerary) {
  if (!itinerary) return;
  nav.shown = itinerary;
  closeNavPanel();
  showView("map");
  if (fleet.on) stopFleet();
  closePointCard();
  $("#nav-open").hidden = true;
  $("#btn-gps").hidden = true;
  $("#btn-fleet").hidden = true;
  $("#map-hint").hidden = true;

  const minutes = Math.round(itinerary.duration / 60);
  $("#route-summary").innerHTML =
    '<div class="route-total"><strong>' + durationLabel(minutes) + "</strong><span>" + clockOf(itinerary.startTime) + " – " + clockOf(itinerary.endTime) +
    '</span><button type="button" id="route-start" class="start-button">' + ICON_PLAY + "Avvia</button></div>" +
    // Come Moovit: la stessa corsa prima o dopo, con i suoi orari.
    '<div class="route-shift">' +
    '<button type="button" class="route-shift-btn" data-shift="-1" aria-label="Corsa precedente">' + ICON_PREV + "Prima</button>" +
    '<span class="route-shift-time">' + clockOf(itinerary.startTime) + " – " + clockOf(itinerary.endTime) + "</span>" +
    '<button type="button" class="route-shift-btn" data-shift="1" aria-label="Corsa successiva">Dopo' + ICON_NEXT + "</button></div>" +
    (itinerary.legs.some(isTransit) ? groupLegsHtml((nav.groups || []).find((group) => group.all.includes(itinerary)) || { best: itinerary, all: [itinerary] }) : "");
  renderSteps(itinerary);
  $("#route-sheet").hidden = false;
  $("#view-map").classList.add("has-route");
  // La mappa si ridisegna dopo che il foglio ha preso la sua altezza.
  window.setTimeout(() => {
    map.invalidateSize();
    drawRoute(itinerary);
  }, 60);
}

/* ---------------- orario ---------------- */

// Rullo generico: una colonna di valori che si ferma sempre su uno, come quello di iOS ma senza
// tasti in piu'. Serve per l'orario di partenza o di arrivo.
function makeWheel(column, values, label) {
  column.innerHTML = values.map((value) => '<div class="wheel-item">' + label(value) + "</div>").join("");
  let timer = null;
  const index = () => Math.min(values.length - 1, Math.max(0, Math.round(column.scrollTop / WHEEL_ITEM)));
  const paint = () => {
    const current = index();
    Array.from(column.children).forEach((item, i) => item.classList.toggle("is-on", i === current));
    column.setAttribute("aria-valuenow", String(values[current]));
    column.setAttribute("aria-valuetext", label(values[current]));
  };
  column.addEventListener("scroll", () => {
    window.clearTimeout(timer);
    timer = window.setTimeout(paint, 100);
  });
  Array.from(column.children).forEach((item, i) => {
    item.addEventListener("click", () => column.scrollTo({ top: i * WHEEL_ITEM, behavior: "smooth" }));
  });
  column.addEventListener("keydown", (event) => {
    if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
    event.preventDefault();
    const next = Math.min(values.length - 1, Math.max(0, index() + (event.key === "ArrowDown" ? 1 : -1)));
    column.scrollTo({ top: next * WHEEL_ITEM, behavior: "smooth" });
  });
  return {
    get: () => values[index()],
    set: (value) => {
      const i = Math.max(0, values.indexOf(value));
      column.scrollTop = i * WHEEL_ITEM;
      paint();
    },
  };
}

let timeWheels = null;

function timeWheelsReady() {
  if (timeWheels) return timeWheels;
  const hours = Array.from({ length: 24 }, (_, i) => i);
  const minutes = Array.from({ length: 12 }, (_, i) => i * 5);
  const days = Array.from({ length: 14 }, (_, i) => i);
  timeWheels = {
    days: makeWheel($("#time-days"), days, dayLabel),
    hours: makeWheel($("#time-hours"), hours, (h) => String(h).padStart(2, "0")),
    minutes: makeWheel($("#time-minutes"), minutes, (m) => String(m).padStart(2, "0")),
  };
  return timeWheels;
}

function openTimeSheet() {
  $("#time-sheet").hidden = false;
  if (!nav.timeValue) {
    // Di partenza, il prossimo quarto d'ora.
    const now = new Date(Date.now() + 15 * 60000);
    const rounded = Math.ceil(now.getMinutes() / 5) * 5;
    now.setMinutes(rounded % 60);
    if (rounded === 60) now.setHours(now.getHours() + 1);
    nav.timeValue = String(now.getHours()).padStart(2, "0") + ":" + String(now.getMinutes()).padStart(2, "0");
  }
  setTimeMode(nav.timeMode);
}

function setTimeMode(mode) {
  nav.pendingMode = mode;
  $$("#time-mode .chip").forEach((chip) => chip.classList.toggle("is-on", chip.dataset.mode === mode));
  $("#time-field").hidden = mode === "now";
  if (mode !== "now") {
    // Il rullo si posiziona quando e' visibile (nascosto non ha misure).
    window.setTimeout(() => {
      const [h, m] = nav.timeValue.split(":").map(Number);
      const wheels = timeWheelsReady();
      wheels.days.set(nav.timeDay || 0);
      wheels.hours.set(h);
      wheels.minutes.set(Math.round(m / 5) * 5 % 60);
    }, 0);
  }
}

/* ---------------- dettato nelle barre di ricerca ---------------- */

// Il riconoscimento della voce e' quello del telefono o del browser (su Chrome lo fa Google, su iPhone Apple):
// l'app riceve solo il testo. Dove non esiste, il microfono non compare.
// Regola: il microfono si chiude sempre da solo (fine della frase, silenzio, Invio, tocco altrove) e la
// schermata torna subito com'era, senza aspettare il telefono, che a volte non avvisa di aver finito.
const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
const MIC_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21" /></svg>';
// Millisecondi: attesa del permesso e dell'avvio, silenzio iniziale, pausa dopo le parole, dopo la frase chiusa.
const VOICE_WAIT = { start: 20000, silence: 8000, pause: 2000, final: 800 };
let voice = null; // il dettato in corso: ce n'e' al massimo uno
let leftover = null; // su iPhone: un riconoscimento gia' tolto dallo schermo che sta ancora finendo da solo

// iPhone e iPad: per un difetto di iOS (WebKit) dopo la prima dettatura il microfono resta muto finche' non
// si chiude l'app. Aggiramento: un suono muto della sintesi vocale prima di ogni ascolto, e il riconoscimento
// lasciato finire da solo invece di troncarlo.
const isAppleTouch = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

function primeAudio(then) {
  let done = false;
  const go = () => {
    if (done) return;
    done = true;
    then();
  };
  try {
    speechSynthesis.cancel();
    const sound = new SpeechSynthesisUtterance("a");
    sound.volume = 0;
    sound.rate = 2;
    sound.lang = I18N.locale;
    sound.onend = go;
    sound.onerror = go;
    speechSynthesis.speak(sound);
    setTimeout(go, 1500); // se la sintesi vocale non risponde si parte lo stesso
  } catch (error) {
    go();
  }
}

// byUser: l'ha chiesto chi usa l'app (Invio, tocco altrove), quindi il microfono va chiuso subito.
function stopListening() {
  if (voice) voice.finish("", true);
}

function startListening(input, button) {
  const session = { button, input };
  const before = input.placeholder;
  let recognition = null;
  let started = false;
  let ended = false;
  let heard = false;
  const apple = isAppleTouch();
  // Chiude il riconoscimento del telefono. Su iPhone non si tronca: finisce da solo, o dopo qualche secondo.
  const release = (byUser) => {
    const current = recognition;
    const cut = () => {
      try {
        current.abort();
      } catch (error) {
        // Gia' chiuso.
      }
    };
    if (!current || ended) return;
    if (!apple) return cut();
    leftover = current;
    try {
      if (byUser && started) current.stop();
    } catch (error) {
      cut();
    }
    setTimeout(() => {
      if (leftover !== current) return;
      leftover = null;
      cut();
    }, 4000);
  };
  let timer = 0;
  const wait = (ms, message) => {
    clearTimeout(timer);
    timer = setTimeout(() => session.finish(message), ms);
  };
  // Chiude tutto una volta sola: prima lo schermo, poi il microfono.
  session.finish = (message, byUser) => {
    if (voice !== session) return;
    voice = null;
    clearTimeout(timer);
    button.classList.remove("is-starting", "is-listening");
    button.setAttribute("aria-pressed", "false");
    button.setAttribute("aria-label", "Cerca con la voce");
    input.placeholder = before;
    release(byUser);
    if (message) toast(message);
    else if (heard) haptic("success");
  };
  try {
    recognition = new Recognition();
    recognition.lang = I18N.locale;
    recognition.interimResults = true;
    recognition.continuous = false;
    recognition.onstart = () => {
      if (voice !== session) return;
      started = true;
      button.classList.remove("is-starting");
      button.classList.add("is-listening");
      input.placeholder = "Ti ascolto…";
      haptic("listen");
      wait(VOICE_WAIT.silence, apple ? "Non ho sentito niente. Se succede ancora, usa il microfono della tastiera." : "Non ho sentito niente. Riprova.");
    };
    recognition.onresult = (event) => {
      if (voice !== session) return;
      // Intanto la schermata e' stata chiusa: quello che si sente non interessa piu'.
      if (!input.offsetParent) return session.finish();
      const results = Array.from(event.results);
      const parts = results.map((result) => result[0].transcript.trim()).filter(Boolean);
      if (!parts.length) return;
      // Alcuni Android ripetono la frase intera in ogni pezzo ("cinema", "cinema Barberini"): vale l'ultimo.
      const repeated = parts.length > 1 && parts[parts.length - 1].toLowerCase().startsWith(parts[0].toLowerCase());
      // Chrome e Safari a volte chiudono la frase con un punto, che nella ricerca disturba.
      input.value = (repeated ? parts[parts.length - 1] : parts.join(" ")).replace(/[.。।]+$/, "");
      input.dispatchEvent(new Event("input", { bubbles: true }));
      heard = true;
      wait(results[results.length - 1].isFinal ? VOICE_WAIT.final : VOICE_WAIT.pause);
    };
    recognition.onerror = (event) => {
      if (event.error === "not-allowed" || event.error === "service-not-allowed") session.finish("Non posso usare il microfono: consentilo nelle impostazioni del telefono.");
      else if (event.error === "no-speech") session.finish("Non ho sentito niente. Riprova.");
      else if (event.error !== "aborted") session.finish("Non riesco ad ascoltare adesso. Puoi scrivere.");
    };
    // Finito senza che lo chiedessimo noi: dopo il permesso, la prima volta, puo' chiudersi senza ascoltare.
    recognition.onend = () => {
      ended = true;
      if (leftover === recognition) leftover = null;
      if (heard) session.finish();
      else session.finish(started ? "Non ho sentito niente. Riprova." : "Tocca di nuovo il microfono per parlare.");
    };
  } catch (error) {
    toast("Non riesco ad ascoltare adesso. Puoi scrivere.");
    return;
  }
  voice = session;
  if (leftover) {
    try {
      leftover.abort();
    } catch (error) {
      // Gia' chiuso.
    }
    leftover = null;
  }
  const begin = () => {
    if (voice !== session) return; // annullato nel frattempo
    try {
      recognition.start();
    } catch (error) {
      session.finish("Non riesco ad ascoltare adesso. Puoi scrivere.");
    }
  };
  input.blur();
  input.value = "";
  input.dispatchEvent(new Event("input", { bubbles: true }));
  input.placeholder = "Un momento…";
  button.classList.add("is-starting");
  button.setAttribute("aria-pressed", "true");
  button.setAttribute("aria-label", "Ferma il microfono");
  wait(VOICE_WAIT.start, "Non riesco ad ascoltare adesso. Puoi scrivere.");
  // Per ultimo: su iPhone il suono muto va chiesto subito, dentro il tocco, e l'ascolto parte quando finisce.
  if (apple && window.speechSynthesis) primeAudio(begin);
  else begin();
}

function wireVoiceSearch() {
  if (!Recognition) return;
  ["#search", "#nav-search-input", "#alerts-search"].forEach((selector) => {
    const input = $(selector);
    const field = input.closest(".search");
    // Il tasto sta fuori dalla <label>, che puo' contenere solo il suo campo.
    const wrap = document.createElement("div");
    wrap.className = "search-wrap";
    const button = document.createElement("button");
    button.type = "button";
    button.className = "mic";
    button.innerHTML = MIC_ICON;
    button.setAttribute("aria-label", "Cerca con la voce");
    button.setAttribute("aria-pressed", "false");
    field.replaceWith(wrap);
    wrap.append(field, button);
    button.addEventListener("click", () => {
      const again = voice?.button === button;
      stopListening();
      if (!again) startListening(input, button);
    });
    // Chi tocca il campo vuole scrivere; Invio chiude dettato e tastiera.
    input.addEventListener("focus", stopListening);
    input.addEventListener("keydown", (event) => {
      if (event.key !== "Enter") return;
      stopListening();
      input.blur();
    });
  });
  // Un tocco su qualsiasi altra cosa (un risultato, un'altra sezione) chiude il microfono.
  document.addEventListener("click", (event) => {
    if (!event.target.closest?.(".mic")) stopListening();
  }, true);
  document.addEventListener("keydown", (event) => {
    if ((event.key === "Enter" || event.key === "Escape") && !event.target.closest?.(".mic")) stopListening();
  });
  // La finestra del permesso puo' nascondere la pagina: in quel momento il dettato non va chiuso.
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && voice?.button.classList.contains("is-listening")) stopListening();
  });
  window.addEventListener("pagehide", stopListening);
}

function wireNavigation() {
  wireVoiceSearch();
  // La barra sulla mappa riparte sempre da una ricerca vuota; l'ultimo percorso resta fra i recenti.
  $("#nav-open").addEventListener("click", () => startSearch("to", null));
  $("#nav-search-input").addEventListener("input", onSearchInput);
  $("#nav-search-cancel").addEventListener("click", () => {
    if (nav.settingSlot) {
      startSearch(nav.picking, nav.returnTo);
      return;
    }
    if (nav.returnTo === "plan" && nav.to) showPlan(false);
    else closeNavPanel();
  });
  $("#nav-plan-back").addEventListener("click", closeNavPanel);
  $("#nav-fav-trip").addEventListener("click", toggleSavedTrip);
  $("#stop-route-btn").addEventListener("click", () => {
    const stop = state.openStop;
    if (!stop) return;
    closeSheet();
    showView("map");
    nav.from = { here: true };
    nav.to = { name: stop.name, sub: stopSubtitle(stop), lat: stop.lat, lon: stop.lon, kind: "stop", tone: stop.mode === "MetroStation" ? stopTone(stop) : "tone-stop" };
    nav.returnTo = null;
    rememberPlace(nav.to);
    showPlan();
  });
  $("#nav-from").addEventListener("click", () => startSearch("from", "plan"));
  $("#nav-to").addEventListener("click", () => startSearch("to", "plan"));
  $("#nav-swap").addEventListener("click", () => {
    const from = nav.from;
    nav.from = nav.to || { here: true };
    nav.to = from;
    showPlan();
  });
  $("#nav-show-map").addEventListener("click", () => {
    if (nav.groups && nav.groups.length) showItinerary(nav.groups[0].best);
  });
  const accessChip = $("#nav-access");
  accessChip.classList.toggle("is-on", Boolean(state.settings.accessible));
  accessChip.setAttribute("aria-pressed", String(Boolean(state.settings.accessible)));
  accessChip.addEventListener("click", () => {
    state.settings.accessible = !state.settings.accessible;
    saveSettings();
    accessChip.classList.toggle("is-on", state.settings.accessible);
    accessChip.setAttribute("aria-pressed", String(state.settings.accessible));
    planTrip(false); // i percorsi cambiano: si ricalcolano
  });
  $$("#nav-sort .chip[data-sort]").forEach((chip) => {
    chip.addEventListener("click", () => {
      nav.sort = chip.dataset.sort;
      $$("#nav-sort .chip[data-sort]").forEach((element) => element.classList.toggle("is-on", element === chip));
      if (nav.itineraries.length) renderPlan();
    });
  });

  $("#nav-time").addEventListener("click", openTimeSheet);
  $$("[data-time-close]").forEach((element) => element.addEventListener("click", () => ($("#time-sheet").hidden = true)));
  $$("#time-mode .chip").forEach((chip) => chip.addEventListener("click", () => setTimeMode(chip.dataset.mode)));
  $("#time-confirm").addEventListener("click", () => {
    nav.timeMode = nav.pendingMode || "now";
    if (nav.timeMode !== "now") {
      const wheels = timeWheelsReady();
      nav.timeValue = String(wheels.hours.get()).padStart(2, "0") + ":" + String(wheels.minutes.get()).padStart(2, "0");
      nav.timeDay = wheels.days.get();
    } else {
      nav.timeDay = 0;
    }
    $("#time-sheet").hidden = true;
    updateTimeText();
    planTrip();
  });

  $("#route-back").addEventListener("click", () => {
    clearRoute();
    showPlan(false);
  });
  $("#route-close").addEventListener("click", clearRoute);

  const sheet = $("#route-sheet");
  L.DomEvent.disableScrollPropagation(sheet);
  L.DomEvent.disableClickPropagation(sheet);
  let unlockTimer = null;
  const lockMap = () => {
    window.clearTimeout(unlockTimer);
    if (map && map.dragging.enabled()) map.dragging.disable();
  };
  // Sblocco con un attimo di ritardo: lo scorrimento per inerzia continua dopo che il dito si alza.
  const unlockMap = () => {
    window.clearTimeout(unlockTimer);
    unlockTimer = window.setTimeout(() => map && map.dragging.enable(), 700);
  };
  sheet.addEventListener("touchstart", lockMap, { passive: true });
  sheet.addEventListener("pointerdown", lockMap);
  sheet.addEventListener("touchend", unlockMap);
  sheet.addEventListener("touchcancel", unlockMap);
  sheet.addEventListener("pointerup", unlockMap);
  sheet.addEventListener("pointercancel", unlockMap);

  wireLive();
  wireFleet();
  wirePoint();
}


/* ------------------------------------------------------------------ *
 * Navigazione attiva ("Avvia"), come su Moovit: un riquadro con l'indicazione
 * del momento sopra la mappa, che avanza da solo con la posizione e l'orario,
 * e gli avvisi sul telefono anche a schermo spento.
 *
 * Su iPhone una pagina web a schermo spento viene congelata: non puo' mandare
 * notifiche da sola. Gli avvisi quindi si programmano all'avvio sul nostro Cloudflare Worker
 * (push/worker.js), che li spedisce all'ora giusta come notifiche vere (Web Push) e intanto
 * li sposta col tempo reale del mezzo.
 * ------------------------------------------------------------------ */

const NAV_LIVE_KEY = "roma-mobility-web/nav-live";
const ALERTS_KEY = "roma-mobility-web/alerts";
// Il Worker delle notifiche (push/worker.js, pubblicato su Cloudflare).
const PUSH_URL = readStorage("roma-mobility-web/push-url", null) || "https://roma-mobility-push.tb-080575.workers.dev";
// Una posizione piu' vecchia di cosi' non dice piu' dove sei: si ragiona con l'orario.
const FIX_FRESH_MS = 90000;

const live = {
  on: false,
  itinerary: null,
  destName: "",
  steps: [],
  index: 0,
  pausedUntil: 0, // dopo le frecce l'avanzamento automatico aspetta un po'
  watchId: null,
  timer: null,
  follow: true,
  lastFocus: 0,
  wakeLock: null,
  fix: null,
  pushTrip: "", // prefisso degli avvisi programmati per questo viaggio
};

const ICON_PLAY = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l10.5-6.5Z"/></svg>';
const ICON_PREV = '<svg viewBox="0 0 24 24" aria-hidden="true"><polyline points="15 5 8 12 15 19"/></svg>';
const ICON_NEXT = '<svg viewBox="0 0 24 24" aria-hidden="true"><polyline points="9 5 16 12 9 19"/></svg>';

function capitalize(text) {
  return text ? text.charAt(0).toUpperCase() + text.slice(1) : text;
}

// "il bus 64", "la metro B", "il tram 8", "il treno FL1": come lo si direbbe a voce.
function lineArticle(leg) {
  const kind = legKind(leg);
  const line = legLine(leg);
  if (kind === "metro") return "la metro " + line.replace(/^M/, "");
  if (kind === "tram") return "il tram " + line;
  if (kind === "train") return line === "Treno" ? "il treno" : "il treno " + line;
  return "il bus " + line;
}

// Nella guida basta il numero ("il 64", "l’87"): che sia un bus lo dicono icona ed etichetta.
function shortLine(leg) {
  if (legKind(leg) !== "bus") return lineArticle(leg);
  const line = legLine(leg);
  if (I18N.lang !== "it") return line; // nelle altre lingue l'articolo non serve
  return (/^(8|11(?!\d)|H$)/.test(line) ? "l’" : "il ") + line;
}

// "San Giovanni (MA - MC)" -> "San Giovanni".
const shortHeadsign = (name) => String(name).replace(/\s*\([^)]*\)/g, "").trim();

/* ---------------- passi del viaggio ---------------- */

function buildLiveSteps(itinerary, destName) {
  const steps = [];
  const legs = itinerary.legs;
  legs.forEach((leg, index) => {
    const start = Date.parse(leg.startTime);
    const end = Date.parse(leg.endTime);
    const next = legs[index + 1];
    const last = index === legs.length - 1;

    if (!isTransit(leg)) {
      // Cambio sulla stessa banchina: non e' un passo da seguire.
      if (index > 0 && !last && (leg.distance || 0) < 30 && (leg.duration || 0) < 90) return;
      const bike = leg.mode === "BIKE";
      const toName = last ? destName : placeLabel(leg.to, "la fermata");
      steps.push({
        kind: bike ? "bike" : "walk",
        icon: bike ? ICON.bike : ICON.walk,
        tone: "var(--scheduled)",
        title: (bike ? "Pedala fino a " : "Cammina fino a ") + toName,
        detail: durationLabel(Math.max(1, Math.round((leg.duration || 0) / 60))) + (leg.distance ? " · " + metersLabel(leg.distance) : "") +
          (next && isTransit(next) ? " · poi " + shortLine(next) : ""),
        start,
        end,
        target: { lat: leg.to.lat, lon: leg.to.lon },
        radius: last ? 40 : 35,
      });
      return;
    }

    const line = shortLine(leg);
    const fromName = placeLabel(leg.from, "la fermata");
    const toName = placeLabel(leg.to, "la fermata");
    const headsign = shortHeadsign(prettyName(leg.headsign || ""));
    const before = steps.length ? steps[steps.length - 1].end : start;
    const k = legs.slice(0, index).filter(isTransit).length;
    const others = lineChoices(itinerary, k).filter((list) => legLine(list[0]) !== legLine(leg));
    steps.push({
      kind: "wait",
      others: others.slice(0, 1).map((list) => ({ line: legLine(list[0]), start: Date.parse(list[0].startTime) })),
      icon: ICON[legKind(leg)],
      tone: legColor(leg),
      chip: legChip(leg),
      title: "Aspetta " + line,
      detail: "",
      start: Math.min(before, start),
      end: start,
      target: { lat: leg.from.lat, lon: leg.from.lon },
      live: leg.realTime,
      line,
      fromName,
      headsign,
    });
    const stops = (leg.intermediateStops || [])
      .filter((stop) => stop.name && Number.isFinite(stop.lat))
      .map((stop) => ({ name: placeLabel(stop, "Fermata"), stopId: stop.stopId || "", lat: stop.lat, lon: stop.lon, time: Date.parse(stop.departure || stop.arrival) || 0 }));
    stops.push({ name: toName, stopId: leg.to.stopId || "", lat: leg.to.lat, lon: leg.to.lon, time: end });
    steps.push({
      kind: "ride",
      icon: ICON[legKind(leg)],
      tone: legColor(leg),
      chip: legChip(leg),
      title: "Scendi a " + toName,
      detail: "",
      start,
      end,
      target: { lat: leg.to.lat, lon: leg.to.lon },
      radius: 80,
      live: leg.realTime,
      stops,
      line,
      fromName,
      headsign,
      tripId: leg.tripId || "",
      fromStopId: leg.from.stopId || "",
    });
  });

  const lastLeg = legs[legs.length - 1];
  steps.push({
    kind: "arrive",
    icon: ICON.pin,
    tone: "#e0572e",
    title: "Sei arrivato",
    detail: destName,
    start: Date.parse(lastLeg.endTime),
    end: Infinity,
    target: { lat: lastLeg.to.lat, lon: lastLeg.to.lon },
  });
  return steps;
}

function freshFix() {
  return live.fix && Date.now() - live.fix.at < FIX_FRESH_MS ? live.fix : null;
}

// Fermate che mancano, destinazione compresa: con la posizione se c'e', altrimenti con l'orario.
function remainingStops(step, now) {
  const total = step.stops.length;
  const fix = freshFix();
  if (fix) {
    let nearest = -1;
    let best = 250;
    step.stops.forEach((stop, i) => {
      const distance = haversineMeters(fix, stop);
      if (distance < best) {
        best = distance;
        nearest = i;
      }
    });
    if (nearest >= 0) return Math.max(0, total - nearest - 1);
  }
  const reached = step.stops.filter((stop) => stop.time && stop.time <= now).length;
  return Math.max(0, total - reached);
}

function liveDetail(step, now) {
  if (step.kind === "wait") {
    return "<span>A " + escapeHtml(step.fromName) + (step.headsign ? " · direzione " + escapeHtml(step.headsign) : "") +
      " · parte alle " + clockOf(step.end) +
      (step.others && step.others.length ? " · oppure " + escapeHtml(step.others.map((o) => o.line + " alle " + clockOf(o.start)).join(", ")) : "") + "</span>";
  }
  if (step.kind === "ride") {
    const left = remainingStops(step, now);
    const text = left === 0 ? "Scendi adesso" : left === 1 ? "Scendi alla prossima fermata" : step.headsign + " · arrivo alle " + clockOf(step.end);
    return step.chip + " <span>" + escapeHtml(text) + "</span>";
  }
  return escapeHtml(step.detail);
}

// Il numero grande a destra: minuti all'arrivo del mezzo, metri che mancano, fermate che mancano.
function liveWhen(step, now) {
  const minutesTo = (time) => Math.ceil((time - now) / 60000);
  if (step.kind === "wait") {
    const minutes = minutesTo(step.end);
    if (minutes <= 0) return { value: "ora", unit: "" };
    return minutes < 60 ? { value: minutes, unit: "min" } : { value: clockOf(step.end), unit: "" };
  }
  if (step.kind === "ride") {
    const left = remainingStops(step, now);
    return { value: left, unit: left === 1 ? "fermata" : "fermate" };
  }
  if (step.kind === "walk" || step.kind === "bike") {
    const fix = freshFix();
    if (fix) {
      const meters = haversineMeters(fix, step.target);
      return meters >= 1000 ? { value: (meters / 1000).toFixed(1).replace(".", ","), unit: "km" } : { value: Math.max(0, Math.round(meters / 10) * 10), unit: "m" };
    }
    return { value: Math.max(0, minutesTo(step.end)), unit: "min" };
  }
  return { value: "", unit: "" };
}

/* ---------------- avanzamento ---------------- */

function stepDone(step, now) {
  const fix = freshFix();
  const distance = fix && step.target ? haversineMeters(fix, step.target) : null;
  if (step.kind === "walk" || step.kind === "bike") return fix ? distance <= step.radius : now >= step.end;
  // Il mezzo e' partito: se ti sei allontanato dalla fermata ci sei salito (senza posizione, dopo un paio di minuti).
  if (step.kind === "wait") return now >= step.end + 20000 && (!fix || distance > 100 || now >= step.end + 120000);
  if (step.kind === "ride") return fix ? distance <= step.radius && now >= step.end - 180000 : now >= step.end;
  return false;
}

function autoAdvance() {
  if (!live.on || Date.now() < live.pausedUntil) return;
  const now = Date.now();
  let index = live.index;
  while (index < live.steps.length - 1 && stepDone(live.steps[index], now)) index += 1;
  if (index !== live.index) goToStep(index, false);
}

function goToStep(index, manual) {
  const next = Math.max(0, Math.min(live.steps.length - 1, index));
  const changed = next !== live.index;
  live.index = next;
  if (manual) live.pausedUntil = Date.now() + 45000;
  saveLive();
  renderLive();
  if (changed || manual) {
    live.follow = true;
    focusStep();
  }
}

/* ---------------- schermo ---------------- */

function renderLive() {
  if (!live.on) return;
  const now = Date.now();
  const step = live.steps[live.index];
  $("#live-card").style.setProperty("--tone", step.tone);
  $("#live-icon").innerHTML = step.icon;
  $("#live-title").textContent = step.title;
  $("#live-sub").innerHTML = liveDetail(step, now);
  const when = liveWhen(step, now);
  const whenBox = $("#live-when");
  whenBox.innerHTML = when.value === "" ? "" : escapeHtml(String(when.value)) + (when.unit ? "<small>" + when.unit + "</small>" : "");
  whenBox.classList.toggle("is-live", Boolean(step.live) && step.kind === "wait");
  $("#live-count").textContent = "Passo " + (live.index + 1) + " di " + live.steps.length;
  $("#live-prev").disabled = live.index === 0;
  $("#live-next").disabled = live.index === live.steps.length - 1;

  const arrival = live.steps[live.steps.length - 1].start;
  const left = Math.round((arrival - now) / 60000);
  $("#live-eta").textContent = step.kind === "arrive" ? "Sei arrivato" : "Arrivo alle " + clockOf(arrival);
  $("#live-left").textContent = step.kind === "arrive" ? live.destName : left > 0 ? "tra " + durationLabel(left) : "tra poco";
  if (!$("#live-list").hidden) renderLiveList();
}

function renderLiveList() {
  $("#live-list").innerHTML = live.steps
    .map((step, i) =>
      '<li><button type="button" class="live-row' + (i === live.index ? " is-current" : i < live.index ? " is-done" : "") +
      '" data-step="' + i + '" style="--tone:' + step.tone + '"><span class="live-row-icon">' + step.icon + "</span>" +
      '<span class="live-row-text">' + escapeHtml(step.title) + "</span>" +
      '<span class="live-row-time">' + clockOf(step.kind === "wait" ? step.end : step.start) + "</span></button></li>")
    .join("");
}

// Inquadra quello che serve adesso: te e il prossimo punto, oppure le fermate che mancano.
function focusStep() {
  if (!live.on || !map) return;
  const step = live.steps[live.index];
  const fix = freshFix();
  const points = step.kind === "ride"
    ? step.stops.slice(Math.max(0, step.stops.length - remainingStops(step, Date.now()) - 1)).map((stop) => [stop.lat, stop.lon])
    : [[step.target.lat, step.target.lon]];
  if (fix) points.push([fix.lat, fix.lon]);
  const box = $("#view-map").getBoundingClientRect();
  const top = Math.max(20, $("#live-card").getBoundingClientRect().bottom - box.top + 16);
  const bottom = Math.max(20, box.bottom - $("#live-bar").getBoundingClientRect().top + 16);
  map.fitBounds(points, { paddingTopLeft: [28, top], paddingBottomRight: [28, bottom], maxZoom: 17 });
  live.lastFocus = Date.now();
}

function onLiveFix(position) {
  live.fix = { lat: position.coords.latitude, lon: position.coords.longitude, at: Date.now() };
  showPosition(position.coords);
  autoAdvance();
  renderLive();
  if (live.follow && Date.now() - live.lastFocus > 8000) focusStep();
}

function tickLive() {
  autoAdvance();
  renderLive();
}

async function keepAwake() {
  // Schermo acceso mentre si seguono le indicazioni (iOS 16.4+; se non c'e', pazienza).
  try {
    if (live.on && "wakeLock" in navigator && document.visibilityState === "visible" && !live.wakeLock) {
      live.wakeLock = await navigator.wakeLock.request("screen");
      live.wakeLock.addEventListener("release", () => (live.wakeLock = null));
    }
  } catch (error) {
    live.wakeLock = null;
  }
}

function saveLive() {
  if (!live.on) return;
  writeStorage(NAV_LIVE_KEY, {
    itinerary: live.itinerary,
    from: nav.from,
    to: nav.to,
    index: live.index,
    pushTrip: live.pushTrip,
  });
}

function startLive(itinerary, resume) {
  if (!itinerary) return;
  if (live.on) stopLive(false);
  live.on = true;
  live.itinerary = itinerary;
  live.destName = pointText(nav.to) || "Arrivo";
  live.steps = buildLiveSteps(itinerary, live.destName);
  live.index = resume ? Math.min(resume.index || 0, live.steps.length - 1) : 0;
  live.pushTrip = resume ? resume.pushTrip || "" : "";
  live.pausedUntil = 0;
  live.follow = true;
  nav.shown = itinerary;

  closeNavPanel();
  showView("map");
  $("#route-sheet").hidden = true;
  $("#view-map").classList.remove("has-route");
  $("#view-map").classList.add("is-live");
  $("#nav-open").hidden = true;
  $("#map-hint").hidden = true;
  $("#btn-gps").hidden = false;
  $("#btn-fleet").hidden = true;
  $("#live").hidden = false;
  $("#live-list").hidden = true;
  $("#view-map").classList.remove("live-list-open");
  $("#live-steps-btn").setAttribute("aria-expanded", "false");
  document.body.classList.add("live-on");
  refreshMarkers();

  if (navigator.geolocation) {
    live.watchId = navigator.geolocation.watchPosition(onLiveFix, () => {}, { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 });
  }
  live.timer = window.setInterval(tickLive, 5000);
  keepAwake();
  autoAdvance();
  renderLive();
  saveLive();
  window.setTimeout(() => {
    map.invalidateSize();
    drawRoute(itinerary);
    focusStep();
  }, 60);

  if (!resume) scheduleAlerts();
  $("#live-hint").hidden = resume || readAlertSettings().on;
}

function stopLive(backToRoute) {
  if (!live.on) return;
  live.on = false;
  window.clearInterval(live.timer);
  if (live.watchId !== null && navigator.geolocation) navigator.geolocation.clearWatch(live.watchId);
  live.watchId = null;
  if (live.wakeLock) live.wakeLock.release().catch(() => {});
  live.wakeLock = null;
  cancelAlerts();
  writeStorage(NAV_LIVE_KEY, null);
  $("#live").hidden = true;
  $("#view-map").classList.remove("is-live", "live-list-open");
  document.body.classList.remove("live-on");
  const arrival = live.steps.length ? live.steps[live.steps.length - 1].start : 0;
  if (backToRoute && Date.now() < arrival) showItinerary(live.itinerary);
  else clearRoute();
}

// Riaperta l'app durante un viaggio (iOS a volte la chiude a schermo spento): si riprende da dove eri.
function resumeLive() {
  const saved = readStorage(NAV_LIVE_KEY, null);
  if (!saved || !saved.itinerary || !saved.itinerary.legs) return;
  const legs = saved.itinerary.legs;
  const arrival = Date.parse(legs[legs.length - 1].endTime);
  if (Date.now() > arrival + 30 * 60000) {
    writeStorage(NAV_LIVE_KEY, null);
    return;
  }
  nav.from = saved.from || { here: true };
  nav.to = saved.to || null;
  startLive(saved.itinerary, saved);
}

/* ---------------- notifiche vere (Web Push, Cloudflare Worker) ---------------- */

// { on, token }: il token identifica questo telefono sul Worker (lo crea il Worker all'iscrizione).
function readAlertSettings() {
  const saved = readStorage(ALERTS_KEY, null);
  return saved && saved.token ? saved : { on: false, token: "" };
}

function pushSupported() {
  return "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
}

// Su iPhone le notifiche esistono solo per l'app aperta dalla schermata Home.
function isStandalone() {
  return window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone === true;
}

async function pushApi(method, path, body) {
  const response = await fetch(PUSH_URL + path, {
    method,
    headers: body ? { "Content-Type": "application/json" } : {},
    body: body ? JSON.stringify(body) : undefined,
    keepalive: method === "DELETE",
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "notifiche: risposta " + response.status);
  return data;
}

async function enablePush() {
  const permission = await Notification.requestPermission();
  if (permission !== "granted") throw new Error("permesso negato");
  const registration = await navigator.serviceWorker.ready;
  const { key } = await pushApi("GET", "/key");
  const subscription = (await registration.pushManager.getSubscription()) ||
    (await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: unb64uApp(key) }));
  const { token } = await pushApi("POST", "/subscribe", { subscription: subscription.toJSON(), token: readAlertSettings().token || undefined });
  writeStorage(ALERTS_KEY, { on: true, token, synced: Date.now() });
}

async function disablePush() {
  const settings = readAlertSettings();
  writeStorage(ALERTS_KEY, { on: false, token: "" });
  try {
    if (settings.token) await pushApi("POST", "/unsubscribe", { token: settings.token });
    const registration = await navigator.serviceWorker.ready;
    const subscription = await registration.pushManager.getSubscription();
    if (subscription) await subscription.unsubscribe();
  } catch (error) {
    // Spente comunque sul telefono.
  }
}

// All'apertura (al massimo una volta al giorno) si conferma l'iscrizione: iOS a volte la rinnova.
async function syncPush() {
  const settings = readAlertSettings();
  if (!settings.on || !pushSupported() || Date.now() - (settings.synced || 0) < 24 * 3600000) return;
  try {
    const registration = await navigator.serviceWorker.ready;
    const subscription = await registration.pushManager.getSubscription();
    if (!subscription || Notification.permission !== "granted") {
      writeStorage(ALERTS_KEY, { on: false, token: "" });
      renderAlertsCard();
      return;
    }
    const { token } = await pushApi("POST", "/subscribe", { subscription: subscription.toJSON(), token: settings.token });
    writeStorage(ALERTS_KEY, { on: true, token, synced: Date.now() });
  } catch (error) {
    // Si riprova alla prossima apertura.
  }
}

function unb64uApp(text) {
  return Uint8Array.from(atob(text.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (text.length % 4)) % 4)), (c) => c.charCodeAt(0));
}

// Gli avvisi legati a un mezzo portano fermata e corsa: il Worker ne segue il tempo reale e li sposta.
function plannedAlerts(steps, destName) {
  const alerts = [];
  steps.forEach((step, i) => {
    if (step.kind !== "ride") return;
    const last = step.stops[step.stops.length - 1];
    const stopName = last.name;
    const follow = (stopId, event, eventAt) => (step.tripId && stopId ? { stopId, tripId: step.tripId, event, eventAt } : null);
    alerts.push({
      at: step.start - 180000,
      title: capitalize(step.line) + " passa tra 3 minuti",
      body: "Alla fermata " + step.fromName + (step.headsign ? ", direzione " + step.headsign : "") + ".",
      live: follow(step.fromStopId, "dep", step.start),
    });
    // Quando il mezzo lascia la penultima fermata, la prossima e' quella giusta.
    const before = step.stops.length >= 2 ? step.stops[step.stops.length - 2] : null;
    if (before && before.time > step.start) {
      alerts.push({ at: before.time, title: "Scendi alla prossima fermata", body: "La prossima è " + stopName + ": preparati a scendere.", live: follow(before.stopId, "dep", before.time) });
    } else if (step.end - 120000 > step.start) {
      // Il Worker sposta l'avviso quanto si sposta l'arrivo: resta 2 minuti prima.
      alerts.push({ at: step.end - 120000, title: "Scendi alla prossima fermata", body: "La prossima è " + stopName + ": preparati a scendere.", live: follow(last.stopId, "arr", step.end) });
    }
    const next = steps[i + 1];
    let body = "Sei quasi arrivato.";
    if (next && (next.kind === "walk" || next.kind === "bike")) body = next.title + " (" + next.detail + ").";
    else if (next && next.kind === "wait" && steps[i + 2]) body = "Ora prendi " + steps[i + 2].line + " da " + steps[i + 2].fromName + ".";
    else if (next && next.kind === "arrive") body = "Sei arrivato a " + destName + ".";
    alerts.push({ at: step.end, title: "Scendi ora: " + stopName, body, live: follow(last.stopId, "arr", step.end) });
  });

  const first = steps[0];
  if (first && (first.kind === "walk" || first.kind === "bike")) {
    const ride = steps.find((step) => step.kind === "ride");
    alerts.push({
      at: first.start - 60000,
      title: "È ora di partire",
      body: first.title + (ride ? ": " + ride.line + " parte alle " + clockOf(ride.start) + "." : "."),
    });
  }
  const lastMove = steps[steps.length - 2];
  if (lastMove && lastMove.kind !== "ride") {
    alerts.push({ at: steps[steps.length - 1].start, title: "Sei arrivato", body: destName });
  }
  return alerts.sort((a, b) => a.at - b.at);
}

async function scheduleAlerts() {
  const settings = readAlertSettings();
  if (!settings.on || !settings.token) return;
  const alerts = plannedAlerts(live.steps, live.destName).filter((alert) => alert.at > Date.now() + 5000);
  if (!alerts.length) return;
  const trip = "rm" + Date.now().toString(36);
  const items = alerts.map((alert, i) => ({ id: trip + "-" + i, at: alert.at, title: I18N.t(alert.title), body: I18N.t(alert.body), url: "/", live: alert.live || undefined }));
  try {
    await pushApi("POST", "/schedule", { token: settings.token, items });
    live.pushTrip = trip;
    saveLive();
    if (!live.on) return cancelAlerts();
    toast("Avvisi pronti: te ne arriveranno " + items.length + " durante il viaggio, anche a schermo spento.");
  } catch (error) {
    toast("Non sono riuscito a programmare gli avvisi: segui le indicazioni nell’app.");
  }
}

// Terminato il viaggio, gli avvisi non ancora arrivati si cancellano.
function cancelAlerts() {
  const trip = live.pushTrip;
  const { token } = readAlertSettings();
  live.pushTrip = "";
  if (!trip || !token) return;
  pushApi("DELETE", "/schedule/" + encodeURIComponent(trip + "-*") + "?token=" + encodeURIComponent(token)).catch(() => {});
}

function renderAlertsCard() {
  const settings = readAlertSettings();
  const supported = pushSupported();
  const needsHome = !isStandalone() && /iPhone|iPad|iPod/.test(navigator.userAgent);
  $("#push-help").hidden = !(needsHome || !supported);
  $("#push-status").textContent = settings.on
    ? "Attive su questo telefono."
    : needsHome
      ? "Per riceverle, apri Rome Stop dall’icona sulla schermata Home."
      : supported ? "Spente." : "Questo browser non le supporta.";
  $("#push-switch").setAttribute("aria-checked", String(Boolean(settings.on)));
  $("#push-switch").disabled = !settings.on && (!supported || needsHome);
  $("#alerts-test").hidden = !settings.on;
}

function renderHapticsCard() {
  $("#card-haptics").hidden = !canVibrate();
  $("#haptics-switch").setAttribute("aria-checked", String(state.settings.haptics !== false));
}

/* ---------------- collegamenti ---------------- */

function wireLive() {
  renderAlertsCard();

  // "Avvia" sta nel riepilogo del percorso, che si ridisegna a ogni percorso aperto.
  $("#route-summary").addEventListener("click", (event) => {
    const shift = event.target.closest("[data-shift]");
    if (shift && nav.shown) {
      shiftItinerary(Number(shift.dataset.shift), shift);
      return;
    }
    if (event.target.closest("#route-start") && nav.shown) startLive(nav.shown, null);
  });
  $("#live-prev").innerHTML = ICON_PREV;
  $("#live-next").innerHTML = ICON_NEXT;
  $("#live-prev").addEventListener("click", () => goToStep(live.index - 1, true));
  $("#live-next").addEventListener("click", () => goToStep(live.index + 1, true));
  $("#live-stop").addEventListener("click", () => stopLive(true));
  $("#live-steps-btn").addEventListener("click", () => {
    const list = $("#live-list");
    list.hidden = !list.hidden;
    $("#view-map").classList.toggle("live-list-open", !list.hidden);
    $("#live-steps-btn").setAttribute("aria-expanded", list.hidden ? "false" : "true");
    if (!list.hidden) {
      renderLiveList();
      const current = list.querySelector(".is-current");
      if (current) current.scrollIntoView({ block: "nearest" });
    }
  });
  $("#live-list").addEventListener("click", (event) => {
    const row = event.target.closest("[data-step]");
    if (!row) return;
    $("#live-list").hidden = true;
    $("#view-map").classList.remove("live-list-open");
    $("#live-steps-btn").setAttribute("aria-expanded", "false");
    goToStep(Number(row.dataset.step), true);
  });
  $("#live-hint-close").addEventListener("click", () => ($("#live-hint").hidden = true));
  $("#live-hint-open").addEventListener("click", () => {
    $("#live-hint").hidden = true;
    showView("settings");
    window.setTimeout(() => $("#alerts-card").scrollIntoView({ block: "start", behavior: "smooth" }), 80);
  });

  // Spostando la mappa col dito si smette di seguirti; il tasto posizione ti riprende.
  map.on("dragstart", () => {
    if (live.on) live.follow = false;
  });
  $("#btn-gps").addEventListener("click", () => {
    if (!live.on) return;
    live.follow = true;
    window.setTimeout(focusStep, 400);
  });

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState !== "visible" || !live.on) return;
    keepAwake();
    tickLive();
    focusStep();
  });

  $("#haptics-switch").addEventListener("click", () => {
    state.settings.haptics = state.settings.haptics === false;
    saveSettings();
    renderHapticsCard();
    haptic("success");
  });
  $("#stop-widget").addEventListener("click", addToWidget);
  renderHapticsCard();

  $("#push-switch").addEventListener("click", async () => {
    const button = $("#push-switch");
    button.disabled = true;
    try {
      if (readAlertSettings().on) {
        await disablePush();
        toast("Notifiche spente.");
        return;
      }
      await enablePush();
      haptic("success");
      toast("Notifiche attive.");
    } catch (error) {
      toast(/permesso/.test(error.message)
        ? "Notifiche non consentite: puoi attivarle in Impostazioni › Notifiche › Rome Stop."
        : "Non riesco ad attivarle adesso. Riprova fra poco.");
    } finally {
      button.disabled = false;
      renderAlertsCard();
    }
  });
  $("#alerts-test").addEventListener("click", async () => {
    const button = $("#alerts-test");
    button.disabled = true;
    try {
      const { status } = await pushApi("POST", "/test", { token: readAlertSettings().token });
      if (status === 404 || status === 410) {
        writeStorage(ALERTS_KEY, { on: false, token: "" });
        toast("L’iscrizione non è più valida: riattiva le notifiche.");
      } else toast("Prova mandata.");
    } catch (error) {
      toast("Il servizio delle notifiche non risponde adesso. Riprova fra poco.");
    } finally {
      button.disabled = false;
      renderAlertsCard();
    }
  });
  syncPush();

  resumeLive();
}

/* ------------------------------------------------------------------ *
 * Mezzi in tempo reale: una schermata a parte sulla mappa.
 *
 * ATAC (bus, tram, metro) e treni: Transitous /api/v1/map/trips, i tratti fra due fermate che i mezzi
 * percorrono nei prossimi minuti, con gli orari gia' corretti dal tempo reale. La posizione la calcola
 * l'app lungo il tracciato, secondo per secondo: e' una stima da orari + ritardi, non il GPS.
 * La risposta pesa (i pullman a lunga percorrenza portano tracciati lunghissimi): precisione 4
 * (circa 11 m), cinque minuti alla volta, solo da zoom 14, solo con la schermata aperta.
 * COTRAL: posizioni GPS da BusOne (stesso livello della mappa normale).
 * ------------------------------------------------------------------ */

const FLEET_MIN_ZOOM = 14;
const FLEET_WINDOW_MS = 5 * 60000;
const FLEET_KINDS = {
  BUS: "bus", TRAM: "tram", SUBWAY: "metro", METRO: "metro",
  REGIONAL_RAIL: "treni", HIGHSPEED_RAIL: "treni", LONG_DISTANCE: "treni", NIGHT_RAIL: "treni", SUBURBAN: "treni", RAIL: "treni",
};
const fleet = { on: false, layer: null, segments: [], box: null, until: 0, token: 0, tick: null, moveTimer: null, filter: "tutti", markers: new Map(), loading: false };

function fleetLine(segment) {
  const trip = (segment.raw || segment).trips[0] || {};
  return prettyLineName(trip.routeShortName || trip.displayName || "") || "?";
}

function fleetTone(segment) {
  const line = fleetLine(segment);
  if (line === "MA") return "tone-ma";
  if (line === "MB" || line === "MB1") return "tone-mb";
  if (line === "MC") return "tone-mc";
  if (segment.kind === "treni") return "tone-rail";
  if (segment.kind === "tram") return "tone-tram";
  return "tone-atac";
}

function prepareSegment(raw) {
  const kind = FLEET_KINDS[raw.mode];
  const tripId = raw.trips && raw.trips[0] ? raw.trips[0].tripId : "";
  // I COTRAL arrivano dal GPS di BusOne: qui si saltano per non vederli due volte.
  if (!kind || !tripId || /cotral/i.test(tripId)) return null;
  const points = decodePolyline(raw.polyline, 4);
  if (points.length < 2) return null;
  const lengths = [0];
  for (let i = 1; i < points.length; i += 1) {
    lengths.push(lengths[i - 1] + haversineMeters({ lat: points[i - 1][0], lon: points[i - 1][1] }, { lat: points[i][0], lon: points[i][1] }));
  }
  return {
    raw,
    kind,
    tripId,
    points,
    lengths,
    dep: Date.parse(raw.departure),
    arr: Date.parse(raw.arrival),
    delay: Math.round((Date.parse(raw.arrival) - Date.parse(raw.scheduledArrival)) / 60000),
    realTime: Boolean(raw.realTime),
  };
}

// Punto e direzione lungo il tracciato a una certa frazione del tratto.
function pointAlong(segment, fraction) {
  const total = segment.lengths[segment.lengths.length - 1];
  const target = Math.max(0, Math.min(1, fraction)) * total;
  let i = 1;
  while (i < segment.lengths.length - 1 && segment.lengths[i] < target) i += 1;
  const a = segment.points[i - 1];
  const b = segment.points[i];
  const span = segment.lengths[i] - segment.lengths[i - 1] || 1;
  const t = (target - segment.lengths[i - 1]) / span;
  const lat = a[0] + (b[0] - a[0]) * t;
  const lon = a[1] + (b[1] - a[1]) * t;
  const bearing = (Math.atan2((b[1] - a[1]) * Math.cos((a[0] * Math.PI) / 180), b[0] - a[0]) * 180) / Math.PI;
  return { lat, lon, bearing };
}

async function fetchFleet(force) {
  if (!fleet.on || !map || map.getZoom() < FLEET_MIN_ZOOM) return;
  const view = map.getBounds();
  const now = Date.now();
  if (!force && fleet.box && fleet.box.contains(view) && now < fleet.until - 120000) return;
  const box = view.pad(0.25);
  const token = ++fleet.token;
  fleet.loading = true;
  updateFleetNote();
  const params = new URLSearchParams({
    zoom: "15",
    min: box.getSouth().toFixed(5) + "," + box.getWest().toFixed(5),
    max: box.getNorth().toFixed(5) + "," + box.getEast().toFixed(5),
    startTime: new Date(now - 60000).toISOString(),
    endTime: new Date(now + FLEET_WINDOW_MS).toISOString(),
    precision: "4",
  });
  try {
    const response = await fetch(TRANSITOUS + "/v1/map/trips?" + params.toString());
    if (!response.ok) throw new Error("Transitous " + response.status);
    const list = await response.json();
    if (token !== fleet.token) return;
    fleet.segments = list.map(prepareSegment).filter(Boolean);
    fleet.box = box;
    fleet.until = now + FLEET_WINDOW_MS;
  } catch (error) {
    if (token === fleet.token) fleet.error = true;
  } finally {
    if (token === fleet.token) {
      fleet.loading = false;
      updateFleetNote();
      moveFleet();
    }
  }
}

// Per ogni corsa: il tratto che sta percorrendo adesso, oppure il prossimo (fermo alla fermata).
function moveFleet() {
  if (!fleet.on || !fleet.layer) return;
  const now = Date.now();
  const far = map.getZoom() < FLEET_MIN_ZOOM;
  const current = new Map();
  if (!far) {
    fleet.segments.forEach((segment) => {
      if (now > segment.arr + 20000 || segment.dep - now > 3 * 60000) return;
      if (fleet.filter !== "tutti" && fleet.filter !== segment.kind) return;
      const score = now >= segment.dep ? 0 : segment.dep - now;
      const best = current.get(segment.tripId);
      if (!best || score < best.score) current.set(segment.tripId, { segment, score });
    });
  }
  const view = map.getBounds().pad(0.05);
  const seen = new Set();
  current.forEach(({ segment }, tripId) => {
    const span = Math.max(1, segment.arr - segment.dep);
    const where = pointAlong(segment, (now - segment.dep) / span);
    if (!view.contains([where.lat, where.lon])) return;
    seen.add(tripId);
    let marker = fleet.markers.get(tripId);
    if (!marker) {
      const icon = L.divIcon({
        className: "vehicle-icon",
        html: '<span class="vehicle-arrow fleet-arrow ' + fleetTone(segment) + '"></span><span class="vehicle-label fleet-label ' + fleetTone(segment) +
          (segment.realTime ? "" : " is-sched") + '">' + escapeHtml(fleetLine(segment)) + "</span>",
        iconSize: null,
      });
      marker = L.marker([where.lat, where.lon], { icon, keyboard: false, zIndexOffset: 400 })
        .bindPopup(() => fleetPopup(fleet.markers.get(tripId).segment), { closeButton: false, className: "vehicle-popup", offset: [0, -6] })
        .addTo(fleet.layer);
      fleet.markers.set(tripId, marker);
    } else {
      marker.setLatLng([where.lat, where.lon]);
    }
    marker.segment = segment;
    const arrow = marker.getElement() && marker.getElement().querySelector(".fleet-arrow");
    if (arrow) {
      arrow.dataset.bearing = String(Math.round(where.bearing));
      arrow.style.transform = "rotate(" + Math.round(where.bearing - map.getBearing()) + "deg)";
    }
  });
  fleet.markers.forEach((marker, tripId) => {
    if (!seen.has(tripId)) {
      marker.remove();
      fleet.markers.delete(tripId);
    }
  });
}

function fleetPopup(segment) {
  if (!segment) return "";
  const to = localStopForLeg(segment.raw.to);
  const next = to ? to.name : prettyName(segment.raw.to.name || "");
  const late = segment.delay > 0 ? "in ritardo di " + segment.delay + " min" : segment.delay < 0 ? "in anticipo di " + -segment.delay + " min" : "in orario";
  const kind = { bus: "Bus", tram: "Tram", metro: "Metro", treni: "Treno" }[segment.kind] || "Mezzo";
  return '<div class="vehicle-pop"><strong>' + escapeHtml(kind + " " + fleetLine(segment)) + "</strong>" +
    "<span>Prossima fermata: " + escapeHtml(next) + ", alle " + escapeHtml(clockOf(segment.raw.arrival)) + "</span>" +
    (segment.realTime ? '<span class="is-live">' + late + "</span>" : "") + "</div>";
}

function updateFleetNote() {
  const note = $("#fleet-note");
  if (!note || !fleet.on) return;
  if (map.getZoom() < FLEET_MIN_ZOOM) note.textContent = "Avvicina la mappa per vedere i mezzi.";
  else if (fleet.loading && !fleet.segments.length) note.textContent = "Cerco i mezzi in zona…";
  else if (fleet.error && !fleet.segments.length) note.textContent = "I mezzi non arrivano adesso. Riprova fra poco.";
  else note.textContent = "";
}

function startFleet() {
  if (fleet.on) return;
  if (live.on) return toast("Prima termina la navigazione.");
  if (nav.shown) clearRoute();
  fleet.on = true;
  fleet.error = false;
  showView("map");
  $("#view-map").classList.add("is-fleet");
  $("#fleet-bar").hidden = false;
  $("#nav-open").hidden = true;
  $("#map-hint").hidden = true;
  $("#btn-fleet").setAttribute("aria-pressed", "true");
  if (map.getZoom() < FLEET_MIN_ZOOM) map.setZoom(15);
  refreshMarkers();
  refreshVehicles();
  updateFleetNote();
  fetchFleet(true);
  window.clearInterval(fleet.tick);
  fleet.tick = window.setInterval(() => {
    if (document.visibilityState !== "visible") return;
    moveFleet();
    if (Date.now() > fleet.until - 120000) fetchFleet(true);
  }, 1000);
}

function stopFleet() {
  if (!fleet.on) return;
  fleet.on = false;
  fleet.token += 1;
  window.clearInterval(fleet.tick);
  fleet.layer.clearLayers();
  fleet.markers.clear();
  fleet.segments = [];
  fleet.box = null;
  $("#view-map").classList.remove("is-fleet");
  $("#fleet-bar").hidden = true;
  $("#nav-open").hidden = false;
  $("#btn-fleet").setAttribute("aria-pressed", "false");
  refreshMarkers();
  refreshVehicles();
}

function wireFleet() {
  fleet.layer = L.layerGroup().addTo(map);
  $("#btn-fleet").addEventListener("click", () => (fleet.on ? stopFleet() : startFleet()));
  $("#fleet-close").addEventListener("click", stopFleet);
  $$("#fleet-filter .chip").forEach((chip) => {
    chip.addEventListener("click", () => {
      fleet.filter = chip.dataset.kind;
      $$("#fleet-filter .chip").forEach((element) => element.classList.toggle("is-on", element === chip));
      moveFleet();
      refreshVehicles();
    });
  });
  map.on("moveend zoomend", () => {
    if (!fleet.on) return;
    updateFleetNote();
    moveFleet();
    window.clearTimeout(fleet.moveTimer);
    fleet.moveTimer = window.setTimeout(() => fetchFleet(false), 500);
  });
}

/* ---------------- Prima / Dopo: la stessa corsa piu' presto o piu' tardi ---------------- */

// Prima si cerca fra le corse gia' trovate con le stesse fermate; se finiscono, si chiede a Transitous
// un'altra ora di soluzioni dopo (o prima) di quella mostrata e si tiene la piu' vicina con lo stesso tragitto.
async function shiftItinerary(direction, button) {
  const current = nav.shown;
  const signature = tripSignature(current);
  const start = Date.parse(current.startTime);
  const pick = (list) => {
    const same = list.filter((it) => tripSignature(it) === signature && !it.legs.some(implausibleLeg));
    const candidates = same.filter((it) => (direction > 0 ? Date.parse(it.startTime) > start + 30000 : Date.parse(it.startTime) < start - 30000));
    candidates.sort((a, b) => direction * (Date.parse(a.startTime) - Date.parse(b.startTime)));
    return candidates[0] || null;
  };

  let next = pick(nav.itineraries.concat(nav.direct || []));
  if (!next) {
    const label = button.innerHTML;
    button.disabled = true;
    button.textContent = "Cerco…";
    try {
      const [from, to] = await Promise.all([resolvePoint(nav.from), resolvePoint(nav.to)]);
      const params = new URLSearchParams({
        fromPlace: from.lat.toFixed(6) + "," + from.lon.toFixed(6),
        toPlace: to.lat.toFixed(6) + "," + to.lon.toFixed(6),
        numItineraries: "8",
        directModes: "WALK,BIKE",
        maxDirectTime: "5400",
        searchWindow: "3600",
        maxPreTransitTime: "1800",
        maxPostTransitTime: "1800",
      });
      accessParams(params);
      if (direction > 0) params.set("time", new Date(start + 60000).toISOString());
      else {
        params.set("time", new Date(Date.parse(current.endTime) - 60000).toISOString());
        params.set("arriveBy", "true");
      }
      const response = await fetch(TRANSITOUS + "/v5/plan?" + params.toString());
      if (!response.ok) throw new Error("pianificatore: risposta " + response.status);
      const payload = await response.json();
      const found = (payload.itineraries || []).concat(payload.direct || []);
      next = pick(found);
      if (next && nav.shown === current) {
        // Resta fra le soluzioni: tornando all'elenco e con altri Prima/Dopo la si ritrova.
        if (isTransitItinerary(next)) nav.itineraries.push(next);
        nav.groups = sortGroups(groupItineraries(nav.itineraries));
      }
    } catch (error) {
      console.warn("altre corse non disponibili:", error);
    } finally {
      button.disabled = false;
      button.innerHTML = label;
    }
  }
  if (nav.shown !== current) return;
  if (!next) {
    toast(direction > 0 ? "Non trovo corse più tardi con questo tragitto." : "Non trovo corse prima con questo tragitto.");
    return;
  }
  showItinerary(next);
}

function isTransitItinerary(itinerary) {
  return itinerary.legs.some(isTransit);
}

/* ------------------------------------------------------------------ *
 * Un punto qualsiasi della mappa, come su Google Maps:
 *  - tenendo premuto sulla mappa cade una puntina e sotto compare una scheda con l'indirizzo
 *    e "Indicazioni", "Parti da qui", "Salva";
 *  - "Cerca sulla mappa" nella ricerca: si sposta la mappa sotto la puntina fissa al centro e
 *    si conferma il punto.
 * L'indirizzo arriva da Transitous /api/v1/reverse-geocode.
 * La scheda non oscura la mappa (resta usabile) e si chiude trascinandola giu': segue il dito 1:1
 * e al rilascio va dove la porta la velocita' (molla senza rimbalzo, come su iOS).
 * ------------------------------------------------------------------ */

const ICON_MAP_PIN = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-6.5-6.2-6.5-11.2a6.5 6.5 0 0 1 13 0C18.5 14.8 12 21 12 21Z"/><circle cx="12" cy="9.8" r="2.4"/></svg>';
const ICON_PICK_MAP = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 3.5 3.5 6v14.5L9 18l6 2.5 5.5-2.5V3.5L15 6Z"/><path d="M9 3.5V18M15 6v14.5"/></svg>';

const point = { place: null, marker: null, token: 0, pickToken: 0, picking: false, pickTimer: null, pickPlace: null };

function areaName(item) {
  const areas = (item.areas || []).map((area) => area.name).filter(Boolean);
  const town = areas.filter((name) => !/^Municipio/i.test(name)).pop() || "";
  return town;
}

async function reversePlace(lat, lon) {
  const fallback = { name: "Punto sulla mappa", sub: lat.toFixed(5) + ", " + lon.toFixed(5), lat, lon, kind: "place" };
  try {
    const response = await fetch(TRANSITOUS + "/v1/reverse-geocode?place=" + lat.toFixed(6) + "," + lon.toFixed(6) + "&language=it");
    if (!response.ok) return fallback;
    const [list, notable] = await Promise.all([response.json(), nearestNotable(lat, lon, 250)]);
    if ((!Array.isArray(list) || !list.length) && !notable) return fallback;
    const items = Array.isArray(list) ? list : [];
    const address = items.find((item) => item.type === "ADDRESS" && haversineMeters({ lat, lon }, item) < 80);
    const near = items.find((item) => item.type === "PLACE" && item.name && haversineMeters({ lat, lon }, item) < 120);
    const main = address || near || items[0];
    const town = main ? areaName(main) : "";
    const addressName = main ? (main.type === "ADDRESS" && main.houseNumber && main.name.indexOf(main.houseNumber) === -1 ? main.name + " " + main.houseNumber : prettyName(main.name)) : "";
    // Dentro (o quasi) un monumento, una stazione, un parco: il nome e' quello.
    if (notable && notable.distance < 60) {
      return { name: notable.name, sub: [notable.cat ? capitalizeFirst(I18N.cat(notable.cat)) : "", address ? addressName : "", town].filter(Boolean).join(" · "), lat, lon, kind: "place" };
    }
    const nearby = notable ? notable.name : near && address ? prettyName(near.name) : "";
    const sub = [nearby ? "vicino a " + nearby : "", town].filter(Boolean).join(" · ");
    return { name: addressName || "Punto sulla mappa", sub: sub || town, lat, lon, kind: "place" };
  } catch (error) {
    return fallback;
  }
}

/* ---------------- puntina e scheda dopo la pressione lunga ---------------- */

function dropPin(lat, lon) {
  if (point.marker) point.marker.remove();
  const icon = L.divIcon({ className: "drop-pin", html: '<span class="drop-pin-body">' + ICON_MAP_PIN + "</span>", iconSize: [36, 44], iconAnchor: [18, 42] });
  point.marker = L.marker([lat, lon], { icon, keyboard: false, interactive: false, zIndexOffset: 900 }).addTo(map);
}

async function openPointCard(lat, lon) {
  const token = ++point.token;
  dropPin(lat, lon);
  point.place = { name: "Punto sulla mappa", sub: "", lat, lon, kind: "place" };
  const card = $("#point-card");
  card.hidden = false;
  card.style.transform = "";
  $("#point-title").textContent = "Cerco l’indirizzo…";
  $("#point-sub").textContent = state.position ? metersLabel(haversineMeters(state.position, { lat, lon })) + " da te" : "";
  $("#point-title").classList.add("is-loading");
  updatePointSave();
  const place = await reversePlace(lat, lon);
  if (token !== point.token) return;
  point.place = place;
  $("#point-title").classList.remove("is-loading");
  $("#point-title").textContent = place.name;
  $("#point-sub").textContent = [state.position ? metersLabel(haversineMeters(state.position, place)) + " da te" : "", place.sub].filter(Boolean).join(" · ");
  updatePointSave();
}

function closePointCard() {
  point.token += 1;
  $("#point-card").hidden = true;
  if (point.marker) point.marker.remove();
  point.marker = null;
  point.place = null;
}

function updatePointSave() {
  const button = $("#point-save");
  const on = Boolean(point.place && point.place.name !== "Punto sulla mappa" && isSavedPlace(point.place));
  button.classList.toggle("is-on", on);
  button.setAttribute("aria-pressed", String(on));
  $("#point-save-label").textContent = on ? "Salvato" : "Salva";
}

// Molla criticamente smorzata (nessun rimbalzo), parte dal valore e dalla velocita' attuali.
function springTo(element, from, to, velocity, done) {
  const response = 0.32; // secondi, come i fogli di iOS
  const omega = (2 * Math.PI) / response;
  let x = from - to;
  let v = velocity;
  let last = performance.now();
  const step = (now) => {
    const dt = Math.min(0.032, (now - last) / 1000);
    last = now;
    // Integrazione semplice di x'' = -omega^2 x - 2 omega x'  (smorzamento critico)
    const a = -omega * omega * x - 2 * omega * v;
    v += a * dt;
    x += v * dt;
    if (Math.abs(x) < 0.5 && Math.abs(v) < 5) {
      element.style.transform = to ? "translateY(" + to + "px)" : "";
      if (done) done();
      return;
    }
    element.style.transform = "translateY(" + (to + x) + "px)";
    element._spring = requestAnimationFrame(step);
  };
  cancelAnimationFrame(element._spring);
  element._spring = requestAnimationFrame(step);
}

// Schede a comparsa dal basso con sfondo scuro (novita', installazione, "quando vuoi viaggiare"): si afferrano dalla maniglia o dalla
// parte alta e seguono il dito; lasciate in basso o con slancio si chiudono, altrimenti la molla le riporta su. Mai spazio vuoto
// sotto (vedi .sheet-body::after nel foglio di stile).
function wireModalSheet(sheet, close) {
  if (!sheet) return;
  const body = sheet.querySelector(".sheet-body");
  const backdrop = sheet.querySelector(".sheet-backdrop");
  let d = null;
  const apply = (y) => {
    body.style.transform = y ? "translateY(" + y + "px)" : "";
    if (backdrop) backdrop.style.opacity = y > 0 ? String(Math.max(0, 1 - y / Math.max(1, body.offsetHeight))) : "";
  };
  const reset = () => { body.style.transform = ""; if (backdrop) backdrop.style.opacity = ""; };
  body.addEventListener("pointerdown", (event) => {
    if (sheet.classList.contains("is-landing")) return; // pagina intera: non si trascina via
    if (event.button > 0 || event.target.closest("button, a, input, select, textarea, [role=spinbutton]")) return;
    // Solo dalla maniglia e dalla fascia alta: nel resto della scheda il dito serve a scorrere e a scegliere.
    if (event.clientY - body.getBoundingClientRect().top > 72) return;
    cancelAnimationFrame(body._spring);
    const match = /translateY\((-?[\d.]+)px\)/.exec(body.style.transform || "");
    const offset = match ? Number(match[1]) : 0;
    d = { id: event.pointerId, y0: event.clientY - offset, samples: [{ y: event.clientY, t: event.timeStamp }], offset, captured: false, x0: event.clientX };
  });
  body.addEventListener("pointermove", (event) => {
    if (!d || event.pointerId !== d.id) return;
    if (!d.captured) {
      if (Math.hypot(event.clientX - d.x0, event.clientY - d.y0 - d.offset) < 8) return;
      d.captured = true;
      try { body.setPointerCapture(event.pointerId); } catch (error) { /* rilasciato */ }
    }
    let y = event.clientY - d.y0;
    if (y < 0) y = -rubberband(-y, 120); // verso l'alto non c'e' niente: opposizione crescente
    d.offset = y;
    apply(y);
    d.samples.push({ y: event.clientY, t: event.timeStamp });
    if (d.samples.length > 5) d.samples.shift();
  });
  const release = () => {
    if (!d) return;
    const state_ = d;
    d = null;
    if (!state_.captured) return;
    const first = state_.samples[0];
    const last = state_.samples[state_.samples.length - 1];
    let velocity = last.t > first.t ? ((last.y - first.y) / (last.t - first.t)) * 1000 : 0; // px/s, positivo = verso il basso
    if (performance.now() - last.t > 90) velocity = 0; // dito fermo prima di staccarsi: nessuno slancio
    const height = body.offsetHeight;
    const projected = state_.offset + projectMomentum(velocity);
    const follow = (y) => { body.style.transform = y ? "translateY(" + y + "px)" : ""; if (backdrop) backdrop.style.opacity = y > 0 ? String(Math.max(0, 1 - y / height)) : ""; };
    const spring = (from, to, speed, done) => {
      const omega = (2 * Math.PI) / 0.32;
      let x = from - to;
      let v = speed;
      let prev = performance.now();
      const step = (now) => {
        const dt = Math.min(0.032, (now - prev) / 1000);
        prev = now;
        v += (-omega * omega * x - 2 * omega * v) * dt;
        x += v * dt;
        if (Math.abs(x) < 0.5 && Math.abs(v) < 5) { follow(to); if (done) done(); return; }
        follow(to + x);
        body._spring = requestAnimationFrame(step);
      };
      cancelAnimationFrame(body._spring);
      body._spring = requestAnimationFrame(step);
    };
    if (projected > height * 0.4) spring(state_.offset, height + 40, velocity, () => { close(); reset(); });
    else spring(state_.offset, 0, velocity, reset);
  };
  body.addEventListener("pointerup", release);
  body.addEventListener("pointercancel", release);
}

function wireCardDrag(card) {
  let start = null;
  let history = [];
  let offset = 0;
  card.addEventListener("pointerdown", (event) => {
    if (event.target.closest("button")) return;
    cancelAnimationFrame(card._spring);
    // Si riparte da dove si trova la scheda adesso (anche se stava ancora tornando su).
    const match = /translateY\((-?[\d.]+)px\)/.exec(card.style.transform || "");
    offset = match ? Number(match[1]) : 0;
    start = event.clientY - offset;
    history = [{ y: event.clientY, t: event.timeStamp }];
    card.setPointerCapture(event.pointerId);
  });
  card.addEventListener("pointermove", (event) => {
    if (start === null) return;
    let y = event.clientY - start;
    // Verso l'alto resiste (non c'e' niente oltre), verso il basso segue il dito.
    if (y < 0) y = -((-y * 60 * 0.55) / (60 + 0.55 * -y));
    offset = y;
    card.style.transform = "translateY(" + y + "px)";
    history.push({ y: event.clientY, t: event.timeStamp });
    if (history.length > 5) history.shift();
  });
  const release = () => {
    if (start === null) return;
    start = null;
    const first = history[0];
    const last = history[history.length - 1];
    const velocity = last && first && last.t > first.t ? ((last.y - first.y) / (last.t - first.t)) * 1000 : 0;
    // Dove arriverebbe col suo slancio (stessa proiezione dello scorrimento di iOS).
    const projected = offset + (velocity / 1000) * 0.998 / (1 - 0.998);
    const height = card.offsetHeight;
    if (projected > height * 0.5) {
      springTo(card, offset, height + 40, velocity, () => {
        closePointCard();
        closeMapPick(false);
      });
    } else {
      springTo(card, offset, 0, velocity);
    }
  };
  card.addEventListener("pointerup", release);
  card.addEventListener("pointercancel", release);
}

/* ---------------- "Cerca sulla mappa" ---------------- */

function startMapPick() {
  point.picking = true;
  closeNavPanel();
  closePointCard();
  showView("map");
  $("#view-map").classList.add("is-picking");
  $("#pick-bar").hidden = false;
  $("#pick-card").hidden = false;
  $("#pick-title").textContent = "Sposta la mappa sul punto";
  $("#pick-sub").textContent = "";
  $("#pick-confirm").disabled = true;
  $("#pick-mode").textContent = nav.settingSlot === "home" ? "Scegli dov’è casa" : nav.settingSlot === "work" ? "Scegli dov’è il lavoro" : nav.picking === "from" ? "Scegli da dove parti" : "Scegli dove vuoi andare";
  updatePickPlace();
}

function updatePickPlace() {
  if (!point.picking) return;
  window.clearTimeout(point.pickTimer);
  $("#pick-confirm").disabled = true;
  $("#pick-title").textContent = "Cerco l’indirizzo…";
  point.pickTimer = window.setTimeout(async () => {
    const token = ++point.pickToken;
    const center = map.getCenter();
    const place = await reversePlace(center.lat, center.lng);
    if (token !== point.pickToken || !point.picking) return;
    point.pickPlace = place;
    $("#pick-title").textContent = place.name;
    $("#pick-sub").textContent = place.sub;
    $("#pick-confirm").disabled = false;
  }, 350);
}

function closeMapPick(backToSearch) {
  if (!point.picking) return;
  point.picking = false;
  point.pickToken += 1;
  $("#view-map").classList.remove("is-picking");
  $("#pick-bar").hidden = true;
  $("#pick-card").hidden = true;
  if (backToSearch) startSearch(nav.picking, nav.returnTo);
}

function wirePoint() {
  // Pressione lunga (su iPhone Leaflet la trasforma in "contextmenu"), clic destro sul computer.
  map.on("contextmenu", (event) => {
    if (point.picking || nav.shown || live.on || fleet.on) return;
    haptic("hold");
    openPointCard(event.latlng.lat, event.latlng.lng);
  });
  // Un tocco altrove sulla mappa chiude la scheda.
  map.on("click", () => {
    if (!$("#point-card").hidden) closePointCard();
  });
  map.on("moveend", () => {
    if (point.picking) updatePickPlace();
  });
  wireCardDrag($("#point-card"));

  $("#point-close").addEventListener("click", closePointCard);
  $("#point-go").addEventListener("click", () => {
    if (!point.place) return;
    const place = cleanPoint(point.place);
    closePointCard();
    nav.from = { here: true };
    nav.to = place;
    nav.returnTo = null;
    showPlan();
  });
  $("#point-from").addEventListener("click", () => {
    if (!point.place) return;
    const place = cleanPoint(point.place);
    closePointCard();
    nav.from = place;
    nav.to = null;
    startSearch("to", "plan");
  });
  $("#point-save").addEventListener("click", () => {
    if (!point.place || point.place.name === "Punto sulla mappa") return;
    const on = toggleSavedPlace(point.place);
    updatePointSave();
    toast(on ? "Salvato nei preferiti: lo trovi in «Dove vuoi andare?»." : "Tolto dai preferiti.");
  });

  $("#pick-cancel").addEventListener("click", () => closeMapPick(true));
  $("#pick-confirm").addEventListener("click", () => {
    const place = point.pickPlace;
    if (!place) return;
    closeMapPick(false);
    choosePlace(place);
  });
}

/* ------------------------------------------------------------------ *
 * Luoghi di Roma e dintorni, da OpenStreetMap (strumenti/luoghi.py) e Overture Maps (strumenti/luoghi-overture.mjs):
 * 215.000 negozi, locali, scuole, monumenti, parchi, quartieri e le vie dei comuni intorno
 * (quelle di Roma arrivano dai civici ANNCSU). data/luoghi/luoghi-<xy>.json contiene i luoghi con una
 * parola che comincia per "xy": per una ricerca si scarica un solo file piccolo, poi resta in copia.
 * Righe: [nome, tipo in italiano, lat*1e5, lon*1e5, indirizzo, comune]. (c) OpenStreetMap (ODbL); Overture Maps.
 * ------------------------------------------------------------------ */

const LUOGHI_URL = "data/luoghi/";
const LUOGHI_STOP = new Set(["via", "viale", "piazza", "piazzale", "largo", "corso", "vicolo", "lungotevere", "di", "del", "della",
  "dello", "dei", "degli", "delle", "de", "da", "dal", "la", "il", "lo", "le", "gli", "i", "e", "ed", "a", "al", "in", "the", "and"]);
const luoghiFiles = new Map();
// A parita' di nome vince il luogo piu' importante: "Colosseo" e' il monumento, non il bar o il belvedere.
const LUOGHI_PESO = {
  attrazione: 3, "sito archeologico": 2.5, monumento: 2, museo: 2, stazione: 2, aeroporto: 2, stadio: 2, castello: 2,
  "università": 1.6, ospedale: 1.6, parco: 1.5, fontana: 1.5, porta: 1.5, teatro: 1.4, "centro commerciale": 1.4, quartiere: 1.3, paese: 1.6,
};
let notevoli = null;

function luoghiKey(word) {
  if (/^\d/.test(word)) return "0";
  return /^[a-z]{2}/.test(word) ? word.slice(0, 2) : null;
}

function loadLuoghi(key) {
  if (!luoghiFiles.has(key)) {
    luoghiFiles.set(key, fetch(LUOGHI_URL + "luoghi-" + key + ".json")
      .then((response) => (response.ok ? response.json() : []))
      .then((rows) => rows.map(([name, cat, lat, lon, address, town, alias]) => ({
        name, cat, address, town, lat: lat / 1e5, lon: lon / 1e5,
        n: normalizeText(name),
        // Si cerca anche per tipo ("farmacia") e per comune ("tivoli villa d este").
        h: normalizeText(name + " " + (alias || "") + " " + (cat === "via" ? "" : cat) + " " + (town || "")),
      })))
      .catch((error) => {
        luoghiFiles.delete(key);
        throw error;
      }));
  }
  return luoghiFiles.get(key);
}

// Parole scritte anche a meta' ("sush", "piazza navon"), in qualsiasi ordine; anche per tipo ("farmacia").
async function searchLuoghi(text) {
  const words = normalizeText(text).split(" ").filter(Boolean);
  const strong = words.filter((word) => word.length >= 2 && !LUOGHI_STOP.has(word));
  if (!strong.length || strong.join("").length < 3) return [];
  const near = referencePoint();
  const phrase = words.join(" ");
  const found = [];
  // Si parte dal file della parola piu' lunga; se li' non c'e' niente (la parola era il comune, come
  // "tivoli" in "tivoli villa d este") si prova con le altre.
  const keys = [...new Set(strong.slice().sort((x, y) => y.length - x.length).map(luoghiKey).filter(Boolean))].slice(0, 3);
  for (const key of keys) {
    const rows = await loadLuoghi(key);
    scoreLuoghi(rows, words, phrase, near, found);
    if (found.length) break;
  }
  found.sort((x, y) => y.score - x.score);
  return found.slice(0, 8).map(luogoPlace);
}

function scoreLuoghi(rows, words, phrase, near, found) {
  rows.forEach((row) => {
    const nameWords = row.n.split(" ");
    let score = 0;
    if (!matchesWords(row.h, words)) {
      // "poste piazza bologna": parte nel nome e il resto nell'indirizzo. Vale meno di una corrispondenza piena.
      if (!row.address || words.length < 2 || !words.some((word) => !LUOGHI_STOP.has(word) && nameWords.some((candidate) => candidate.startsWith(word)))) return;
      if (!matchesWords(row.h + " " + normalizeText(row.address), words)) return;
      score -= 2;
    }
    if (row.n === phrase) score += 6;
    else if (row.n.startsWith(phrase)) score += 4;
    score += words.filter((word) => nameWords.includes(word)).length * 1.5;
    // Trovato solo per il tipo ("farmacia" su "Farmacia Rossi" no, su "Rossi" si'): conta la vicinanza.
    if (!words.some((word) => nameWords.some((candidate) => candidate.startsWith(word)))) score -= 1.5;
    score -= Math.log2(1 + haversineMeters(near, row) / 1000) * 1.6;
    score += (LUOGHI_PESO[row.cat] || 1) - 1;
    found.push({ row, score });
  });
}

function capitalizeFirst(text) {
  return text ? text.charAt(0).toUpperCase() + text.slice(1) : "";
}

function luogoPlace({ row }) {
  {
    const label = row.cat && row.cat !== "via" ? capitalizeFirst(I18N.cat(row.cat)) : "";
    const where = [row.address, row.town].filter(Boolean).join(", ");
    return {
      name: row.name,
      sub: distanceNote(row) + [label, where].filter(Boolean).join(" · "),
      lat: row.lat,
      lon: row.lon,
      kind: row.cat === "via" ? "street" : "place",
      category: row.cat,
    };
  }
}

// Il luogo notevole piu' vicino (monumento, museo, stazione, parco...) per la pressione lunga.
async function nearestNotable(lat, lon, radius) {
  if (!notevoli) {
    notevoli = fetch(LUOGHI_URL + "notevoli.json")
      .then((response) => (response.ok ? response.json() : []))
      .then((rows) => rows.map(([name, cat, rowLat, rowLon]) => ({ name, cat, lat: rowLat / 1e5, lon: rowLon / 1e5 })))
      .catch(() => {
        notevoli = null;
        return [];
      });
  }
  const list = await notevoli;
  let best = null;
  let bestDistance = radius;
  list.forEach((item) => {
    if (Math.abs(item.lat - lat) > 0.01 || Math.abs(item.lon - lon) > 0.014) return;
    // Distanza "pesata": il Colosseo a 80 m conta piu' di una targa a 40 m.
    const distance = haversineMeters({ lat, lon }, item) / (LUOGHI_PESO[item.cat] || 1);
    if (distance < bestDistance) {
      best = item;
      bestDistance = distance;
    }
  });
  return best ? Object.assign({ distance: bestDistance }, best) : null;
}

/* ------------------------------------------------------------------ *
 * Avvisi fissi sulle fermate preferite: "il 64 da questa fermata, dalle 7 alle 9, avvisami 5 minuti prima".
 * La regola sta sul Worker (push/worker.js), che ogni minuto guarda le partenze: l'app puo' restare chiusa.
 * ------------------------------------------------------------------ */

const STOP_RULES_KEY = "roma-mobility-web/stop-rules";
const watchDraft = { lines: new Set(), lead: 5, days: "feriali", from: "07:00", to: "09:00" };

function readStopRules() {
  return readStorage(STOP_RULES_KEY, {}) || {};
}

function stopRuleId(stop) {
  return "f" + String(stop.id).replace(/[^\w-]/g, "").slice(-30);
}

// I codici di Transitous della fermata (una stazione della metro sono le sue banchine, al massimo tre).
function transitousIdsForStop(stop) {
  const parts = stop.children && stop.children.length ? stop.children : [stop];
  return parts.slice(0, 3).map((part) => {
    if (part.feed === TRAIN_FEED) return part.stopId;
    if (part.feed === FERRO_FEED) return "it-Lazio-Cotral-Ferrovie_" + part.stopId;
    if (part.feed === COTRAL_FEED) return "it-Lazio-Cotral_" + part.stopId;
    return "it-Lazio-Rome_" + part.stopId;
  });
}

// Riepilogo corto di una regola: ogni pezzo e' un testo a se', cosi' si traduce da solo.
function watchRecapHtml(rule) {
  const parts = [
    rule.days === "tutti" ? "Ogni giorno" : "Lun-Ven",
    rule.from + "-" + rule.to,
    rule.lead + " min",
    rule.lines && rule.lines.length ? "Linee: " + rule.lines.join(", ") : "Tutte le linee",
  ];
  return parts.map((part) => "<span>" + escapeHtml(part) + "</span>").join(" · ");
}

function renderStopWatch() {
  const box = $("#stop-watch");
  if (!box) return;
  const stop = state.openStop;
  if (!stop || !isFavorite(stop) || stop.noService) {
    box.hidden = true;
    return;
  }
  box.hidden = false;
  const rule = readStopRules()[stop.id];
  if (box.dataset.stop !== stop.id) {
    box.dataset.stop = stop.id;
    $("#stop-watch-panel").hidden = true;
    $("#stop-watch-toggle").setAttribute("aria-expanded", "false");
  }
  $("#stop-watch-toggle").classList.toggle("is-on", Boolean(rule));
  $("#stop-watch-label").textContent = rule ? "Avvisi automatici attivi" : "Avvisi automatici";
  const recap = $("#stop-watch-recap");
  recap.hidden = !rule || !$("#stop-watch-panel").hidden;
  if (rule) recap.innerHTML = watchRecapHtml(rule);
  // Con il pannello aperto si aggiornano solo le linee: le scelte e gli orari che stai scrivendo non si toccano.
  if (!$("#stop-watch-panel").hidden) renderWatchLines();
}

function watchChips(group, items, isOn) {
  return items
    .map((item) => '<button type="button" class="chip' + (isOn(item.value) ? " is-on" : "") + '" data-group="' + group + '" data-value="' + escapeHtml(String(item.value)) + '" aria-pressed="' + isOn(item.value) + '">' + escapeHtml(item.label) + "</button>")
    .join("");
}

function renderWatchLines() {
  const seen = [...new Set(currentRows.map((row) => row.line).filter(Boolean))];
  watchDraft.lines.forEach((line) => { if (!seen.includes(line)) seen.push(line); });
  seen.sort((x, y) => String(x).localeCompare(String(y), "it", { numeric: true }));
  $("#watch-lines").innerHTML = watchChips("lines", [{ value: "", label: "Tutte" }].concat(seen.map((line) => ({ value: line, label: line }))),
    (value) => (value === "" ? watchDraft.lines.size === 0 : watchDraft.lines.has(value)));
}

// Disegna le scelte a pulsanti. Gli orari NON si riscrivono qui: li tengono i campi stessi (vedi openWatchPanel).
function renderWatchPanel() {
  const stop = state.openStop;
  if (!stop) return;
  renderWatchLines();
  $("#watch-lead").innerHTML = watchChips("lead", [2, 5, 10].map((n) => ({ value: n, label: n + " min" })), (value) => Number(value) === watchDraft.lead);
  $("#watch-days").innerHTML = watchChips("days", [{ value: "feriali", label: "Lun-Ven" }, { value: "tutti", label: "Ogni giorno" }], (value) => value === watchDraft.days);
  const on = Boolean(readStopRules()[stop.id]);
  $("#watch-save").textContent = on ? "Aggiorna gli avvisi" : "Attiva gli avvisi";
  $("#watch-off").hidden = !on;
}

function openWatchPanel() {
  const stop = state.openStop;
  const panel = $("#stop-watch-panel");
  const open = panel.hidden;
  panel.hidden = !open;
  $("#stop-watch-toggle").setAttribute("aria-expanded", open ? "true" : "false");
  if (!stop) return;
  if (!open) {
    renderStopWatch();
    return;
  }
  const rule = readStopRules()[stop.id];
  if (rule) {
    watchDraft.lines = new Set(rule.lines || []);
    Object.assign(watchDraft, { lead: rule.lead, days: rule.days, from: rule.from, to: rule.to });
  } else {
    Object.assign(watchDraft, { lines: new Set(), lead: 5, days: "feriali", from: "07:00", to: "09:00" });
  }
  $("#watch-from").value = watchDraft.from;
  $("#watch-to").value = watchDraft.to;
  $("#stop-watch-recap").hidden = true;
  renderWatchPanel();
}

async function saveStopRule() {
  const stop = state.openStop;
  if (!stop) return;
  watchDraft.from = $("#watch-from").value || watchDraft.from || "07:00";
  watchDraft.to = $("#watch-to").value || watchDraft.to || "09:00";
  const button = $("#watch-save");
  button.disabled = true;
  try {
    const settings = readAlertSettings();
    if (!settings.on || !settings.token) {
      if (!pushSupported() || (!isStandalone() && /iPhone|iPad|iPod/.test(navigator.userAgent))) {
        toast("Per gli avvisi apri Rome Stop dalla schermata Home e attiva le notifiche in Impostazioni.");
        return;
      }
      await enablePush();
      renderAlertsCard();
    }
    const rule = {
      id: stopRuleId(stop),
      stops: transitousIdsForStop(stop),
      lines: [...watchDraft.lines],
      lead: watchDraft.lead,
      days: watchDraft.days,
      from: watchDraft.from,
      to: watchDraft.to,
      // Testi nella lingua dell'app: il Worker riempie linea, minuti, fermata e destinazione.
      title: I18N.t("Linea {line} passa tra {min} min"),
      body: I18N.t("Alla fermata {stop}, direzione {dest}."),
      stopName: stop.name,
    };
    await pushApi("POST", "/rules", { token: readAlertSettings().token, rule });
    const all = readStopRules();
    all[stop.id] = { lines: rule.lines, lead: rule.lead, days: rule.days, from: rule.from, to: rule.to };
    writeStorage(STOP_RULES_KEY, all);
    $("#stop-watch-panel").hidden = true;
    $("#stop-watch-toggle").setAttribute("aria-expanded", "false");
    renderStopWatch();
    toast("Avvisi automatici attivati per questa fermata.");
  } catch (error) {
    toast(/permesso/.test(error.message)
      ? "Notifiche non consentite: puoi attivarle in Impostazioni › Notifiche › Rome Stop."
      : /troppi/.test(error.message) ? "Hai già troppi avvisi automatici: toglierne uno prima." : "Non riesco ad attivarle adesso. Riprova fra poco.");
  } finally {
    button.disabled = false;
  }
}

async function removeStopRule() {
  const stop = state.openStop;
  if (!stop) return;
  const settings = readAlertSettings();
  try {
    if (settings.token) await pushApi("DELETE", "/rules/" + encodeURIComponent(stopRuleId(stop)) + "?token=" + encodeURIComponent(settings.token));
  } catch (error) {
    // Se il servizio non risponde, la regola resta sul server ma sul telefono risulta tolta: scade con la disiscrizione.
  }
  const all = readStopRules();
  delete all[stop.id];
  writeStorage(STOP_RULES_KEY, all);
  $("#stop-watch-panel").hidden = true;
  $("#stop-watch-toggle").setAttribute("aria-expanded", "false");
  renderStopWatch();
  toast("Avvisi automatici tolti per questa fermata.");
}

function wireStopWatch() {
  $("#stop-watch-toggle").addEventListener("click", openWatchPanel);
  ["watch-from", "watch-to"].forEach((id) => {
    const field = document.getElementById(id);
    const keep = () => { watchDraft[id === "watch-from" ? "from" : "to"] = field.value || watchDraft[id === "watch-from" ? "from" : "to"]; };
    field.addEventListener("input", keep);
    field.addEventListener("change", keep);
  });
  $("#watch-save").addEventListener("click", saveStopRule);
  $("#watch-off").addEventListener("click", removeStopRule);
  $("#stop-watch-panel").addEventListener("click", (event) => {
    const chip = event.target.closest(".chip[data-group]");
    if (!chip) return;
    const { group, value } = chip.dataset;
    if (group === "lines") {
      if (value === "") watchDraft.lines.clear();
      else if (watchDraft.lines.has(value)) watchDraft.lines.delete(value);
      else watchDraft.lines.add(value);
    } else if (group === "lead") {
      watchDraft.lead = Number(value);
    } else if (group === "days") {
      watchDraft.days = value;
    }
    renderWatchPanel();
  });
}

// "Segnala un problema": email gia' scritta con la versione e il tipo di telefono (nient'altro).
function wireReportProblem() {
  const link = $("#report-problem");
  if (!link) return;
  const body = "Cosa non funziona?\n\n\n---\nVersione: " + APP_VERSION + "\nTelefono: " + navigator.userAgent;
  link.href = "mailto:saviottistudi" + "os@gmail.com?subject=" + encodeURIComponent("Rome Stop: segnalazione") + "&body=" + encodeURIComponent(body);
}

/* ------------------------------------------------------------------ *
 * "Avvisami quando passa": la campanella accanto a una partenza programma sul Worker delle notifiche
 * un avviso 2 minuti prima dell'arrivo del mezzo alla fermata. L'avviso e' legato alla corsa di
 * Transitous (stesso trip_id del GTFS che usa Transitland): se il mezzo ritarda, arriva piu' tardi.
 * ------------------------------------------------------------------ */

const WATCH_KEY = "roma-mobility-web/watch";
const ICON_BELL = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2h-15Z"/><path d="M10 20.5a2 2 0 0 0 4 0"/></svg>';

function readWatches() {
  const all = readStorage(WATCH_KEY, {}) || {};
  const now = Date.now();
  // Quelli gia' passati si dimenticano.
  Object.keys(all).forEach((key) => {
    if (all[key].at < now - 5 * 60000) delete all[key];
  });
  return all;
}

function watchKey(row) {
  const trip = row.gtfsTripId || row.transitousTripId || row.tripId || row.key;
  return String(trip) + "@" + row.fromStopId;
}

function bellHtml(row) {
  if (row.cancelled) return "";
  const on = Boolean(readWatches()[watchKey(row)]);
  return '<button type="button" class="dep-bell' + (on ? " is-on" : "") + '" data-bell="' + escapeHtml(row.key) + '" aria-pressed="' + on +
    '" aria-label="' + (on ? "Non avvisarmi più per " : "Avvisami quando passa ") + escapeHtml(row.line) + '">' + ICON_BELL + "</button>";
}

// Il codice di Transitous della fermata e la sua corsa, per seguire il tempo reale.
function transitousStopFor(row) {
  if (row.fromFeed === TRAIN_FEED) return row.fromStopId;
  if (row.fromFeed === FERRO_FEED) return "it-Lazio-Cotral-Ferrovie_" + row.fromStopId;
  if (row.fromFeed === COTRAL_FEED) return "it-Lazio-Cotral_" + row.fromStopId;
  return "it-Lazio-Rome_" + row.fromStopId;
}

async function liveForRow(row) {
  const stopId = transitousStopFor(row);
  if (row.transitousTripId) return { stopId, tripId: row.transitousTripId, event: "dep", eventAt: row.date.getTime() };
  if (!row.gtfsTripId) return null;
  try {
    const params = new URLSearchParams({ stopId, time: new Date(row.date.getTime() - 10 * 60000).toISOString(), n: "80" });
    const response = await fetch(TRANSITOUS + "/v5/stoptimes?" + params.toString());
    if (!response.ok) return null;
    const data = await response.json();
    const hit = (data.stopTimes || []).find((st) => String(st.tripId).endsWith("_" + row.gtfsTripId));
    if (!hit) return null;
    const when = Date.parse(hit.place.departure || hit.place.arrival);
    return { stopId: hit.place.stopId || stopId, tripId: hit.tripId, event: "dep", eventAt: Number.isFinite(when) ? when : row.date.getTime() };
  } catch (error) {
    return null;
  }
}

async function toggleWatch(row, button) {
  const key = watchKey(row);
  const watches = readWatches();
  const settings = readAlertSettings();

  if (watches[key]) {
    pushApi("DELETE", "/schedule/" + encodeURIComponent(watches[key].id) + "?token=" + encodeURIComponent(settings.token)).catch(() => {});
    delete watches[key];
    writeStorage(WATCH_KEY, watches);
    renderDepartures();
    toast("Avviso tolto.");
    return;
  }

  const minutesAway = (row.date.getTime() - Date.now()) / 60000;
  if (minutesAway < 2.5) {
    toast("Passa tra meno di 3 minuti: è quasi lì.");
    return;
  }
  button.disabled = true;
  try {
    // Notifiche non ancora attive: si chiede il permesso adesso (serve il tocco dell'utente).
    if (!settings.on || !settings.token) {
      if (!pushSupported() || (!isStandalone() && /iPhone|iPad|iPod/.test(navigator.userAgent))) {
        toast("Per gli avvisi apri Rome Stop dalla schermata Home e attiva le notifiche in Impostazioni.");
        return;
      }
      await enablePush();
      renderAlertsCard();
    }
    const live = await liveForRow(row);
    const eventAt = live ? live.eventAt : row.date.getTime();
    const stop = state.openStop;
    const id = "st" + Date.now().toString(36);
    const what = row.rail ? "Il treno " + row.line : "Linea " + row.line;
    await pushApi("POST", "/schedule", {
      token: readAlertSettings().token,
      items: [{
        id,
        at: eventAt - 120000,
        title: I18N.t(what + " arriva tra 2 minuti"),
        body: I18N.t((stop ? "Alla fermata " + stop.name : "Alla tua fermata") + (row.destination ? ", direzione " + row.destination : "") + "."),
        url: "/",
        live: live || undefined,
      }],
    });
    watches[key] = { id, at: eventAt };
    writeStorage(WATCH_KEY, watches);
    renderDepartures();
    toast("Ti avviso 2 minuti prima che passi" + (live ? ", anche se è in ritardo." : "."));
  } catch (error) {
    toast(/permesso/.test(error.message)
      ? "Notifiche non consentite: puoi attivarle in Impostazioni › Notifiche › Rome Stop."
      : "Non riesco a programmare l’avviso adesso. Riprova fra poco.");
  } finally {
    button.disabled = false;
  }
}

// Per le stazioni della Roma-Viterbo ora senza treni: le due piu' vicine dove i treni fermano.
function nearestServedStations(stop) {
  return state.stops
    .filter((other) => other.mode === "Train" && other.rail === "rv" && !other.noService)
    .map((other) => ({ other, distance: haversineMeters(stop, other) }))
    .sort((a, b) => a.distance - b.distance)
    .slice(0, 2)
    .map(({ other, distance }) => other.name + " (" + metersLabel(distance) + ")")
    .join(" e ");
}

/* ------------------------------------------------------------------ *
 * Aggiungi alla schermata Home
 *
 * Su iPhone le notifiche e l'apertura a schermo intero esistono solo per l'app aperta dall'icona sulla Home, e
 * Apple non permette di farlo da codice: si spiega a parole, coi passaggi giusti per il browser in uso. Si apre
 * una sola volta (mai dall'icona, mai se c'e' la scheda delle novita'); dopo, "Come si fa" nelle Impostazioni.
 * ------------------------------------------------------------------ */

const INSTALL_KEY = "roma-mobility-web/install-seen";
let installEvent = null; // Chrome su Android offre l'installazione con un tasto vero

window.addEventListener("beforeinstallprompt", (event) => {
  event.preventDefault();
  installEvent = event;
  // Se la scheda di installazione e' gia' aperta (arrivo da "?installa=1") il tasto compare appena Chrome e' pronto.
  const sheet = $("#install-sheet");
  if (sheet && !sheet.hidden) updateInstall();
});

window.addEventListener("appinstalled", () => {
  installEvent = null;
  writeStorage(INSTALL_KEY, Date.now());
  // Arrivo dal tasto "aggiungi": resta la conferma. Altrimenti la scheda si chiude.
  if ($("#install-sheet").classList.contains("is-landing")) {
    $("#install-now").hidden = true;
    $("#install-steps").hidden = true;
    $("#install-done").hidden = false;
  } else closeInstall();
});

function installKind() {
  const agent = navigator.userAgent || "";
  const ios = /iPad|iPhone|iPod/.test(agent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const android = /Android/.test(agent);
  if (!ios && !android) return "desktop";
  // Dentro Instagram, Facebook, TikTok ecc. la pagina si apre in un mini-browser che non puo' aggiungerla.
  if (/FBAN|FBAV|Instagram|Line\/|TikTok|musical_ly|Snapchat|Twitter|LinkedInApp|Pinterest|GSA\/|WhatsApp/.test(agent)) return ios ? "ios-app" : "android-app";
  if (ios) {
    if (/CriOS|FxiOS|EdgiOS|OPiOS|DuckDuckGo/.test(agent)) return "ios-other";
    return /Safari/.test(agent) ? "ios-safari" : "ios-app";
  }
  return "android";
}

const INSTALL_STEPS = {
  "ios-safari": [
    "In Safari tocca ••• accanto alla barra degli indirizzi, poi «Condividi» (sui telefoni più vecchi è il quadrato con la freccia, in basso).",
    "Scorri e tocca «Aggiungi alla schermata Home».",
    "Lascia acceso «Apri come app web» e tocca «Aggiungi».",
    "Apri Rome Stop dall’icona sulla Home: da lì arrivano anche le notifiche.",
  ],
  "ios-other": [
    "Tocca ••• o «Condividi» nel menu del tuo browser, poi «Aggiungi alla schermata Home».",
    "Se non trovi l’opzione, apri questa pagina in Safari e segui gli stessi passaggi.",
    "Apri Rome Stop dall’icona sulla Home: da lì arrivano anche le notifiche.",
  ],
  "ios-app": [
    "Questo browser dentro un’altra app non può aggiungere Rome Stop alla Home.",
    "Apri questa pagina in Safari (di solito: ••• › «Apri in Safari»), poi segui i passaggi.",
  ],
  android: [
    "Tocca ⋮ in alto a destra nel browser.",
    "Scegli «Installa app» oppure «Aggiungi a schermata Home».",
    "Apri Rome Stop dall’icona sulla Home: da lì arrivano anche le notifiche.",
  ],
  "android-app": [
    "Questo browser dentro un’altra app non può aggiungere Rome Stop alla Home.",
    "Apri questa pagina in Chrome (di solito: ⋮ › «Apri nel browser»), poi segui i passaggi.",
  ],
  desktop: [
    "Sul computer l’app si apre dal sito. Per averla come icona cerca «Installa» nella barra degli indirizzi di Chrome o Edge.",
    "Il telefono è il suo posto: apri questo sito dal telefono e segui i passaggi.",
  ],
};

// "landing" = si arriva da un tasto "Aggiungi alla schermata Home": logo grande, un solo tasto (Android) o i passaggi (iPhone).
let installStepsTimer = 0;

function updateInstall() {
  const sheet = $("#install-sheet");
  const landing = sheet.classList.contains("is-landing");
  const kind = installKind();
  $("#install-now").hidden = !installEvent;
  // Nella scheda "landing" con il tasto pronto i passaggi a parole non servono.
  if (landing && installEvent) $("#install-steps").hidden = true;
  $("#install-arrow").hidden = !(landing && kind === "ios-safari");
}

function openInstall(landing) {
  const kind = installKind();
  const sheet = $("#install-sheet");
  const isLanding = landing === true;
  sheet.classList.toggle("is-landing", isLanding);
  $("#install-steps").innerHTML = INSTALL_STEPS[kind].map((step) => "<li>" + escapeHtml(step) + "</li>").join("");
  $("#install-steps").hidden = false;
  $("#install-done").hidden = true;
  sheet.hidden = false;
  window.clearTimeout(installStepsTimer);
  // Su Android Chrome offre il tasto dopo un attimo: i passaggi compaiono solo se non arriva.
  if (isLanding && kind === "android" && !installEvent) {
    $("#install-steps").hidden = true;
    installStepsTimer = window.setTimeout(() => { if (!installEvent) $("#install-steps").hidden = false; }, 3000);
  }
  updateInstall();
  if (!isLanding) $("#install-later").focus({ preventScroll: true });
}

function closeInstall() {
  if ($("#install-sheet").classList.contains("is-landing")) return; // la pagina di installazione non si chiude
  $("#install-sheet").hidden = true;
}

function maybeAskInstall() {
  if (tour.open || isStandalone() || readStorage(INSTALL_KEY, null) || installKind() === "desktop") return;
  // Se si e' aperta la scheda delle novita' o quella di un percorso, non si accavalla: succede la prossima volta.
  if (!$("#news-sheet").hidden || !$("#nav-panel").hidden) return;
  writeStorage(INSTALL_KEY, Date.now());
  openInstall();
}

function wireInstall() {
  $$("[data-install-close]").forEach((element) => element.addEventListener("click", closeInstall));
  $("#install-open").addEventListener("click", openInstall);
  $("#install-now").addEventListener("click", async () => {
    if (!installEvent) return;
    installEvent.prompt();
    try {
      await installEvent.userChoice;
    } catch (error) {
      // Annullato: resta la scheda con i passaggi.
    }
    installEvent = null;
    if (!$("#install-sheet").classList.contains("is-landing")) closeInstall();
    else updateInstall();
  });
}

/* ------------------------------------------------------------------ *
 * Affollamento, avvisi di servizio e segnalazioni
 *
 * Roma Servizi per la Mobilita' pubblica nei suoi dati aperti quanto sono pieni circa la meta' dei bus in servizio
 * (campo occupancy_status del feed dei veicoli) e gli avvisi di servizio. Il browser non puo' leggerli (niente CORS,
 * formato protobuf): li legge il Worker (push/worker.js) e li passa a noi in JSON piccolo (GET /occupancy, /alerts).
 * Per le corse senza dato ufficiale chi e' a bordo puo' dire "quanto e' pieno" (POST /crowd): anonimo, vale 45 minuti.
 * Se il Worker non risponde non si mostra niente, mai un dato inventato.
 * ------------------------------------------------------------------ */

const OCC_LABELS = { 1: "Posti liberi", 2: "Pochi posti", 3: "Solo in piedi", 4: "Pieno" };
const CROWD_ID_KEY = "roma-mobility-web/crowd-id";
const workerFeeds = { occupancy: { at: 0, data: null, pending: null }, alerts: { at: 0, data: null, pending: null } };

async function workerGet(path) {
  const response = await fetch(PUSH_URL + path);
  if (!response.ok) throw new Error("Worker " + response.status);
  return response.json();
}

// Un dato del Worker si tiene "ttl" millisecondi; se il Worker non risponde resta quello vecchio (o niente).
function cachedWorker(name, ttl, path) {
  const feed = workerFeeds[name];
  if (feed.data && Date.now() - feed.at < ttl) return Promise.resolve(feed.data);
  if (!feed.pending) {
    feed.pending = workerGet(path)
      .then((data) => {
        feed.data = data;
        feed.at = Date.now();
        return data;
      })
      .catch(() => feed.data)
      .finally(() => {
        feed.pending = null;
      });
  }
  return feed.pending;
}

function officialLevel(row, official) {
  const trips = official && official.v;
  if (!trips) return 0;
  if (row.gtfsTripId && trips[row.gtfsTripId]) return trips[row.gtfsTripId];
  // L'identificativo di Transitous finisce con quello del GTFS.
  if (row.transitousTripId) {
    const hit = Object.keys(trips).find((id) => row.transitousTripId.endsWith("_" + id));
    if (hit) return trips[hit];
  }
  return 0;
}

function occHtml(row) {
  if (!row.occ) return "";
  const level = row.occ.level;
  const label = OCC_LABELS[level];
  const source = row.occ.source === "official" ? "Dato ufficiale di Roma Mobilità" : "Segnalato da " + row.occ.n + (row.occ.n === 1 ? " persona a bordo" : " persone a bordo");
  return (
    '<small class="occ occ-' + level + '" title="' + escapeHtml(source) + '"><span class="occ-pips" aria-hidden="true">' +
    [1, 2, 3, 4].map((n) => '<i class="' + (n <= level ? "is-on" : "") + '"></i>').join("") + "</span>" + label +
    (row.occ.source === "users" ? " · utenti" : "") + "</small>"
  );
}

async function decorateOccupancy(rows, token) {
  const buses = rows.filter((row) => !row.rail && (row.gtfsTripId || row.transitousTripId) && row.date - Date.now() < 30 * 60000);
  if (!buses.length) return;
  const official = await cachedWorker("occupancy", 20000, "/occupancy");
  if (!official || token !== loadToken) return;
  let changed = false;
  const missing = [];
  for (const row of buses) {
    const level = officialLevel(row, official);
    if (level) {
      row.occ = { level, source: "official" };
      changed = true;
    } else if (row.gtfsTripId) missing.push(row);
  }
  if (missing.length) {
    try {
      const ids = Array.from(new Set(missing.map((row) => row.gtfsTripId))).slice(0, 12);
      const crowd = await workerGet("/crowd?trips=" + encodeURIComponent(ids.join(",")));
      for (const row of missing) {
        if (crowd[row.gtfsTripId]) {
          row.occ = { level: crowd[row.gtfsTripId].l, source: "users", n: crowd[row.gtfsTripId].n };
          changed = true;
        }
      }
    } catch (error) {
      // Senza segnalazioni resta il solo dato ufficiale.
    }
  }
  if (changed && token === loadToken) renderDepartures();
}

function crowdId() {
  let id = readStorage(CROWD_ID_KEY, null);
  if (!id) {
    id = String(crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2) + Date.now().toString(36)).replace(/[^\w-]/g, "");
    writeStorage(CROWD_ID_KEY, id);
  }
  return id;
}

// "Quanto e' pieno?": solo per un bus che sta per passare, e solo se il servizio dei dati risponde.
async function renderCrowdBox(row, token) {
  const box = $("#trip-crowd");
  box.hidden = true;
  box.innerHTML = "";
  if (row.rail || !row.gtfsTripId) return;
  const minutes = (row.date.getTime() - Date.now()) / 60000;
  if (minutes > 30 || minutes < -10) return;
  const official = await cachedWorker("occupancy", 20000, "/occupancy");
  if (!official || token !== tripToken) return;
  const known = row.occ;
  let html = '<p class="crowd-title">Quanto è pieno?</p>';
  if (known && known.source === "official") {
    html += '<p class="crowd-now">' + occHtml(row) + '</p><p class="crowd-note">Dato ufficiale di Roma Mobilità.</p>';
  } else {
    if (known) html += '<p class="crowd-now">' + occHtml(row) + "</p>";
    html += '<div class="crowd-buttons">' +
      [[1, "Posti liberi"], [3, "Solo in piedi"], [4, "Pieno"]].map(([level, text]) => '<button type="button" class="chip" data-crowd="' + level + '">' + text + "</button>").join("") +
      '</div><p class="crowd-note">Sei a bordo? Dillo agli altri: la segnalazione è anonima e vale 45 minuti.</p>';
  }
  box.innerHTML = html;
  box.hidden = false;
  box.querySelectorAll("[data-crowd]").forEach((button) => {
    button.addEventListener("click", async () => {
      box.querySelectorAll("button").forEach((item) => (item.disabled = true));
      try {
        const response = await fetch(PUSH_URL + "/crowd", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ trip: row.gtfsTripId, level: Number(button.dataset.crowd), id: crowdId() }),
        });
        if (!response.ok) throw new Error("Worker " + response.status);
        row.occ = { level: Number(button.dataset.crowd), source: "users", n: 1 };
        box.innerHTML = '<p class="crowd-title">Grazie!</p><p class="crowd-note">Segnalazione anonima inviata.</p>';
        toast("Grazie!");
      } catch (error) {
        box.querySelectorAll("button").forEach((item) => (item.disabled = false));
        toast("Non riesco a inviare la segnalazione adesso. Riprova fra poco.");
      }
    });
  });
}

// Avvisi di servizio per le linee che passano da qui (e per la fermata, se e' citata).
const ALERT_EFFECTS = { 1: "Sospeso", 2: "Servizio ridotto", 3: "Ritardi", 4: "Deviazione", 6: "Modifica", 9: "Fermata spostata" };
const METRO_ROUTE = { MA: "MEA", MB: "MEB", MB1: "MEB1", MC: "MEC" };

async function showAlerts(stop, rows, token) {
  const box = $("#sheet-alerts");
  box.hidden = true;
  box.innerHTML = "";
  if (isCotral(stop) || stop.mode === "Train") return;
  const all = await cachedWorker("alerts", 300000, "/alerts");
  if (!all || token !== loadToken || state.openStop !== stop) return;
  const lines = new Set();
  rows.forEach((row) => {
    lines.add(row.line);
    if (METRO_ROUTE[row.line]) lines.add(METRO_ROUTE[row.line]);
  });
  const severity = { 1: 0, 2: 1, 3: 2, 9: 3, 4: 4, 6: 5 };
  const mine = all
    .filter((alert) => alert.r.some((route) => lines.has(route)) || alert.s.includes(stop.stopId))
    .sort((a, b) => (severity[a.e] ?? 9) - (severity[b.e] ?? 9))
    .slice(0, 4);
  if (!mine.length) return;
  // Una sola riga chiusa ("3 avvisi di servizio"): le partenze restano in vista, gli avvisi si aprono al tocco.
  box.innerHTML = '<details class="alerts-group"><summary><span class="alert-tag tag-1">!</span><span>' + mine.length +
    (mine.length === 1 ? " avviso di servizio" : " avvisi di servizio") + "</span></summary>" + mine.map((alert) => {
    const on = alert.r.filter((route) => lines.has(route));
    const title = alert.h || alert.d.split(/[.\n]/)[0];
    return (
      '<details class="alert"><summary>' +
      (ALERT_EFFECTS[alert.e] ? '<span class="alert-tag tag-' + alert.e + '">' + ALERT_EFFECTS[alert.e] + "</span>" : "") +
      '<span translate="no">' + escapeHtml(title) + "</span></summary>" +
      (alert.d ? '<p translate="no">' + escapeHtml(alert.d) + "</p>" : "") +
      (on.length ? '<small class="alert-lines">Linee: ' + escapeHtml(on.join(", ")) + "</small>" : "") +
      "</details>"
    );
  }).join("") + '<p class="alerts-note">Testo ufficiale di ATAC, in italiano.</p><button type="button" class="text-button alerts-all">Tutti gli avvisi</button></details>';
  box.hidden = false;
  box.querySelector(".alerts-all").addEventListener("click", openAlertsPage);
}

/* ------------------------------------------------------------------ *
 * Tutti gli avvisi di servizio ATAC (non solo quelli della fermata aperta)
 * La voce "Avvisi di servizio" compare in cima alle Fermate solo se il Worker risponde; apre un elenco con la
 * ricerca per linea. I testi sono quelli ufficiali (in italiano): translate="no".
 * ------------------------------------------------------------------ */

const alertsPage = { all: [] };
const ALERT_SEVERITY = { 1: 0, 2: 1, 3: 2, 9: 3, 4: 4, 6: 5 };

function sortedAlerts(list) {
  return list.slice().sort((a, b) => (ALERT_SEVERITY[a.e] ?? 9) - (ALERT_SEVERITY[b.e] ?? 9));
}

async function updateAlertsEntry() {
  const button = $("#alerts-open");
  const all = await cachedWorker("alerts", 300000, "/alerts");
  if (!all || !all.length) {
    button.hidden = true;
    return;
  }
  $("#alerts-count").textContent = String(all.length);
  button.hidden = false;
}

function alertItemHtml(alert) {
  const routes = alert.r.slice(0, 6).map((route) => '<span class="alert-line">' + escapeHtml(route) + "</span>").join("") +
    (alert.r.length > 6 ? '<span class="alert-line is-more">+' + (alert.r.length - 6) + "</span>" : "");
  const title = alert.h || alert.d.split(/[.\n]/)[0];
  return (
    '<details class="alert"><summary>' +
    (ALERT_EFFECTS[alert.e] ? '<span class="alert-tag tag-' + alert.e + '">' + ALERT_EFFECTS[alert.e] + "</span>" : "") +
    '<span translate="no">' + escapeHtml(title) + "</span></summary>" +
    (alert.d ? '<p translate="no">' + escapeHtml(alert.d) + "</p>" : "") +
    (routes ? '<div class="alert-lines-row">' + routes + "</div>" : "") +
    "</details>"
  );
}

function renderAlertsPage() {
  const body = $("#alerts-body");
  const query = normalizeText($("#alerts-search").value);
  const list = alertsPage.all.filter((alert) => !query ||
    alert.r.some((route) => normalizeText(route) === query || normalizeText(route).startsWith(query)) ||
    normalizeText(alert.h).includes(query));
  if (!list.length) {
    body.innerHTML = '<p class="nav-empty">' + (query ? "Nessun avviso per questa linea." : "Non riesco a leggere gli avvisi adesso. Riprova fra poco.") + "</p>";
    return;
  }
  body.innerHTML = '<p class="alerts-total">' + (list.length === 1 ? "1 avviso attivo" : list.length + " avvisi attivi") + "</p>" +
    list.map(alertItemHtml).join("") + '<p class="alerts-note">Testo ufficiale di ATAC, in italiano.</p>';
}

async function openAlertsPage() {
  $("#alerts-panel").hidden = false;
  $("#alerts-search").value = "";
  $("#alerts-body").innerHTML = '<div class="skeleton trip-skeleton"></div>';
  const all = await cachedWorker("alerts", 300000, "/alerts");
  alertsPage.all = all ? sortedAlerts(all) : [];
  renderAlertsPage();
}

function wireAlertsPage() {
  $("#alerts-open").addEventListener("click", openAlertsPage);
  $("#alerts-close").addEventListener("click", () => ($("#alerts-panel").hidden = true));
  $("#alerts-search").addEventListener("input", renderAlertsPage);
}

/* ------------------------------------------------------------------ *
 * Presentazione al primo avvio
 *
 * Lingua, come funziona, posizione, preferenze e poi: dal browser "Aggiungi alla Home", dall'icona le notifiche
 * (su iPhone l'app sulla Home ha una memoria sua, quindi li' la presentazione ricompare ed e' il momento giusto).
 * Chi usa gia' l'app non la vede da sola: c'e' "Rivedi la presentazione" in Impostazioni. La memoria tiene il
 * punto a cui si e' (cambiando lingua la pagina si ricarica e si riparte da li') oppure "done".
 * ------------------------------------------------------------------ */

const TOUR_KEY = "roma-mobility-web/onboarding";
const tour = { open: false, index: 0, slides: [], settle: 0 };

function tourStartIndex() {
  const saved = readStorage(TOUR_KEY, null);
  if (saved === "done") return null;
  if (Number.isInteger(saved)) return saved;
  if (readStorage(STORAGE.seenVersion, null)) {
    writeStorage(TOUR_KEY, "done"); // usa gia' l'app
    return null;
  }
  return 0;
}

function openTour(from) {
  const last = isStandalone() ? "push" : installKind() === "desktop" ? null : "home";
  const names = ["lang", "how", "position", "prefs"].concat(last ? [last] : []);
  $$(".tour-slide").forEach((slide) => (slide.hidden = !names.includes(slide.dataset.slide)));
  tour.slides = names.map((name) => $('.tour-slide[data-slide="' + name + '"]'));
  tour.open = true;
  $("#tour-dots").innerHTML = names.map(() => "<span></span>").join("");

  chipRow(
    $("#tour-lang"),
    I18N.languages.map((item) => ({ value: item.code, label: item.name })),
    (value) => I18N.lang === value,
    (value) => {
      if (value === I18N.lang) return goTour(1);
      writeStorage(TOUR_KEY, 1);
      I18N.choose(value); // ricarica: la presentazione riparte dalla seconda schermata
    },
  );
  renderTourPrefs();
  if (last === "home") {
    $("#tour-steps").innerHTML = INSTALL_STEPS[installKind()].map((step) => "<li>" + escapeHtml(step) + "</li>").join("");
    $("#tour-install").hidden = !installEvent;
  }
  if (last === "push") {
    const settings = readAlertSettings();
    const on = Boolean(settings.on && settings.token);
    $("#tour-push").hidden = on || !pushSupported();
    $("#tour-push-status").textContent = on ? "Attive su questo telefono." : pushSupported() ? "" : "Questo browser non le supporta.";
  }
  $("#tour-position").hidden = false;
  $("#tour-position-status").textContent = "";

  $("#tour").hidden = false;
  goTour(Math.min(from, tour.slides.length - 1), true);
}

function renderTourPrefs() {
  chipRow($("#tour-theme"), THEMES, (value) => state.settings.theme === value, (value) => {
    state.settings.theme = value;
    saveSettings();
    applyTheme();
    renderTourPrefs();
    renderSettings();
  });
  const on = Boolean(state.settings.accessible);
  [$("#tour-access"), $("#nav-access")].forEach((chip) => {
    chip.classList.toggle("is-on", on);
    chip.setAttribute("aria-pressed", String(on));
  });
}

// Lo stato dei comandi per la schermata "index" (senza scorrere: serve anche quando si scorre col dito).
function showTourState(index) {
  tour.index = index;
  writeStorage(TOUR_KEY, index);
  const end = index === tour.slides.length - 1;
  tour.slides.forEach((slide, i) => (slide.inert = i !== index));
  Array.from($("#tour-dots").children).forEach((dot, i) => {
    if (i === index) dot.setAttribute("aria-current", "step");
    else dot.removeAttribute("aria-current");
  });
  $("#tour-back").hidden = !index; // alla prima schermata "Avanti" prende tutta la larghezza
  $("#tour-skip").style.visibility = end ? "hidden" : "visible";
  $("#tour-next").textContent = end ? "Inizia" : "Avanti";
  if (tour.slides[index].dataset.slide === "home") writeStorage(INSTALL_KEY, Date.now());
}

function goTour(index, instant) {
  if (index < 0 || index >= tour.slides.length) return;
  showTourState(index);
  const calm = instant || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  $("#tour-track").scrollTo({ left: tour.slides[index].offsetLeft, behavior: calm ? "auto" : "smooth" });
  tour.slides[index].querySelector("h2").focus({ preventScroll: true });
}

function closeTour() {
  tour.open = false;
  $("#tour").hidden = true;
  writeStorage(TOUR_KEY, "done");
  writeStorage(INSTALL_KEY, Date.now()); // l'invito e' gia' passato (resta in Impostazioni)
  if (!state.settings.locationAllowed) {
    locationGranted().then((granted) => {
      if (granted) return askPosition(GPS_ZOOM, true); // permesso gia' dato: nessuna domanda
      state.settings.locationSkipped = true;
      saveSettings();
    });
  }
}

// Il browser ha gia' il permesso per la posizione? (dove non si puo' sapere: no)
async function locationGranted() {
  try {
    return (await navigator.permissions.query({ name: "geolocation" })).state === "granted";
  } catch (error) {
    return false;
  }
}

function wireTour() {
  $("#tour-skip").addEventListener("click", closeTour);
  $("#tour-back").addEventListener("click", () => goTour(tour.index - 1));
  $("#tour-next").addEventListener("click", () => (tour.index === tour.slides.length - 1 ? closeTour() : goTour(tour.index + 1)));
  $("#tour-open").addEventListener("click", () => openTour(0));
  // Scorrendo col dito: quando si ferma, punti e tasti seguono.
  $("#tour-track").addEventListener("scroll", () => {
    window.clearTimeout(tour.settle);
    tour.settle = window.setTimeout(() => {
      const track = $("#tour-track");
      if (!tour.open || !track.clientWidth) return;
      const index = tour.slides.findIndex((slide) => Math.abs(slide.offsetLeft - track.scrollLeft) < track.clientWidth / 2);
      if (index >= 0 && index !== tour.index) showTourState(index);
    }, 120);
  }, { passive: true });
  window.addEventListener("resize", () => {
    if (tour.open) $("#tour-track").scrollTo({ left: tour.slides[tour.index].offsetLeft });
  });
  $("#tour-position").addEventListener("click", () => {
    const button = $("#tour-position");
    button.disabled = true;
    askPosition(GPS_ZOOM, true, (ok) => {
      button.disabled = false;
      button.hidden = ok;
      if (ok) {
        state.settings.locationSkipped = false;
        saveSettings();
      }
      $("#tour-position-status").textContent = ok
        ? "Posizione attivata."
        : "Non ho avuto la posizione: puoi attivarla dopo con il tasto in basso a destra sulla mappa.";
    });
  });
  $("#tour-access").addEventListener("click", () => {
    state.settings.accessible = !state.settings.accessible;
    saveSettings();
    renderTourPrefs();
  });
  $("#tour-install").addEventListener("click", async () => {
    if (!installEvent) return;
    installEvent.prompt();
    try {
      await installEvent.userChoice;
    } catch (error) {
      // Annullato: restano i passaggi scritti.
    }
    installEvent = null;
    $("#tour-install").hidden = true;
  });
  $("#tour-push").addEventListener("click", async () => {
    const button = $("#tour-push");
    button.disabled = true;
    try {
      await enablePush();
      renderAlertsCard();
      button.hidden = true;
      $("#tour-push-status").textContent = "Attive su questo telefono.";
    } catch (error) {
      $("#tour-push-status").textContent = /permesso/.test(error.message)
        ? "Notifiche non consentite: puoi attivarle in Impostazioni › Notifiche › Rome Stop."
        : "Non riesco ad attivarle adesso. Riprova fra poco.";
    }
    button.disabled = false;
  });
}

boot();
