// Costruisce data/i18n/<lingua>.json dalle chiavi italiane (strumenti/i18n/chiavi.json) e dalle traduzioni
// (strumenti/i18n/<lingua>.txt, una per riga: "numero|testo", il numero e' la posizione della chiave).
// Uso (dalla cartella del sito):  node strumenti/i18n.mjs          tutte le lingue che hanno un .txt
//                                  node strumenti/i18n.mjs en de    solo quelle
// Controlla che ogni chiave abbia la sua traduzione e che nelle traduzioni non ci siano numeri inventati.
import fs from "node:fs";
const here = new URL("./i18n/", import.meta.url);
const out = new URL("../data/i18n/", import.meta.url);
const keys = JSON.parse(fs.readFileSync(new URL("chiavi.json", here), "utf8"));
const wanted = process.argv.slice(2);
// Come finiscono nel dizionario (vedi i18n.js):
//  "~testo"  categoria di un luogo ("ristorante"): si traduce solo dove l'app mostra una categoria (I18N.cat), mai dentro i nomi;
//  "=testo"  parola da sola ("Casa", "Oggi", "Annulla"): vale solo se e' tutto il testo, cosi' non tocca "Casa del Cinema";
//  il resto vale a pezzi. Le parole che l'app usa come inizio di una frase ("Fermata 123", "Verso Anagnina") restano a pezzi.
const categories = new Set(JSON.parse(fs.readFileSync(new URL("categorie.json", here), "utf8")));
const PREFIX = new Set(["Fermata", "Treno", "Verso", "Linea", "Binario", "Civico", "Direzione", "Partenza", "Arrivo", "arrivo", "Parte", "Mezzo", "Passo", "Versione", "Aspetta", "Pieno", "Linee:"]);
const mark = (key) => {
  if (categories.has(key)) return "~" + key;
  if (!key.startsWith("=") && !key.includes("{n}") && /^[\p{L}\p{N}][\p{L}\p{N}'.!?:]*$/u.test(key) && !PREFIX.has(key)) return "=" + key;
  return key;
};
const langs = fs.readdirSync(here).filter((f) => f.endsWith(".txt")).map((f) => f.slice(0, -4)).filter((l) => !wanted.length || wanted.includes(l));
fs.mkdirSync(out, { recursive: true });
let bad = 0;
for (const lang of langs) {
  const lines = fs.readFileSync(new URL(lang + ".txt", here), "utf8").split(/\r?\n/).filter(Boolean);
  const byId = new Map();
  for (const line of lines) {
    const at = line.indexOf("|");
    const id = Number(line.slice(0, at));
    if (!Number.isInteger(id) || id < 0 || id >= keys.length) { console.log(lang, "numero fuori posto:", line.slice(0, 60)); bad += 1; continue; }
    if (byId.has(id)) { console.log(lang, "numero doppio:", id); bad += 1; }
    byId.set(id, line.slice(at + 1));
  }
  const missing = keys.map((_, i) => i).filter((i) => !byId.has(i));
  if (missing.length) { console.log(lang, "mancano", missing.length, "traduzioni, per esempio:", missing.slice(0, 8).map((i) => i + " " + keys[i].slice(0, 30)).join(" ; ")); bad += missing.length; }
  const dictionary = {};
  let same = 0;
  keys.forEach((key, i) => {
    const text = byId.get(i);
    if (text === undefined || text === "") return;
    // Segnaposto {n}: deve esserci in tutte e due le parti
    if (key.includes("{n}") !== text.includes("{n}")) { console.log(lang, "segnaposto {n} non coincide:", i, key, "->", text); bad += 1; }
    if (text === key) same += 1;
    else dictionary[mark(key)] = text;
  });
  fs.writeFileSync(new URL(lang + ".json", out), JSON.stringify(dictionary));
  console.log(lang + ": " + Object.keys(dictionary).length + " traduzioni (" + same + " uguali all'italiano, omesse), " + fs.statSync(new URL(lang + ".json", out)).size + " byte");
}
if (bad) { console.log("\nCi sono " + bad + " problemi."); process.exitCode = 1; }
