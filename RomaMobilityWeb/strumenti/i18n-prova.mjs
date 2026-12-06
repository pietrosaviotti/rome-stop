// Prova del traduttore su frasi campione in tutte le lingue (senza browser): node strumenti/i18n-prova.mjs
// Controlla che il dizionario si carichi, che le frasi cambino, che {n} e gli orari restino, e che "Metro A" non diventi altro.
import fs from "node:fs";
import vm from "node:vm";
const root = new URL("../", import.meta.url);
const langs = fs.readdirSync(new URL("data/i18n/", root)).filter((f) => f.endsWith(".json")).map((f) => f.slice(0, -5));
let bad = 0;
const ok = (cond, label) => { if (!cond) { bad += 1; console.log("NO  " + label); } };
for (const lang of langs) {
  const sandbox = {
    navigator: { languages: [lang] }, localStorage: { getItem: () => null, setItem() {} },
    document: { documentElement: {}, querySelector: () => null, title: "", body: null, createTreeWalker() { return { currentNode: null, nextNode: () => null }; } },
    location: { reload() {} }, console, MutationObserver: class { observe() {} }, NodeFilter: { SHOW_ELEMENT: 1, SHOW_TEXT: 4, FILTER_ACCEPT: 1, FILTER_REJECT: 2 },
    fetch: async (url) => ({ ok: true, json: async () => JSON.parse(fs.readFileSync(new URL(url, root), "utf8")) }),
  };
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(new URL("i18n.js", root), "utf8"), sandbox);
  await vm.runInContext("I18N.start()", sandbox);
  const t = (text) => vm.runInContext("I18N.t(" + JSON.stringify(text) + ")", sandbox);
  const samples = [
    "Aggiornato alle 18:24. Tocca una corsa per le fermate successive.",
    "Alla fermata Termini, direzione Anagnina.",
    "Nessun mezzo in arrivo entro 1 ora e\u200b 15 minuti.",
    "Il 300 non è nell’archivio: posizione stimata tra il 292 e il 302",
    "Metropolitana, linea A",
    "5 fermate fino al capolinea",
    "Parte alle 18:30, binario 5",
  ];
  for (const text of samples) {
    const out = t(text);
    ok(out !== text, lang + ": non tradotta: " + text.slice(0, 40));
    for (const keep of ["18:24", "18:30", "292", "302", "300", "Termini", "Anagnina", "Termini"]) if (text.includes(keep)) ok(out.includes(keep), lang + ": perso '" + keep + "' in: " + out.slice(0, 60));
  }
  ok(/\bA\b/.test(t("Metropolitana, linea A")), lang + ": la lettera della linea A e' sparita: " + t("Metropolitana, linea A"));
  ok(!t("Metro A").includes("To ") && !/^\s*(Da|A)\s*$/.test(t("Metro A")), lang + ": Metro A storpiata: " + t("Metro A"));
  ok(t("5 min") !== undefined, lang + ": minuti");
  // I nomi propri non si toccano (e le parole generiche valgono solo da sole)
  for (const name of ["Parco di Centocelle (MC)", "Casa del Cinema", "Ospedale San Camillo", "Stazione Trastevere", "Oggi Mi Va", "Mappa Pizza", "Chiaro di Luna", "Sito archeologico del Foro"]) ok(t(name) === name, lang + ": nome storpiato: " + name + " -> " + t(name));
  ok(t("Oggi") !== "Oggi" && t("Annulla") !== "Annulla", lang + ": le parole sole si traducono");
  const cat = vm.runInContext("I18N.cat(\"ristorante\")", sandbox);
  ok(cat !== "ristorante", lang + ": categoria non tradotta");
  // titoli delle notifiche per bus, tram, treno, metro
  for (const title of ["Linea 64 arriva tra 2 minuti", "Il treno REG 20087 arriva tra 2 minuti", "Il tram 8 passa tra 3 minuti", "Il bus 64 passa tra 3 minuti", "La metro A passa tra 3 minuti"]) ok(!/(^|s)(Il|La|arriva|passa|tra)(s|$)/.test(t(title)) || lang === "ro", lang + ": titolo con parole italiane: " + t(title));
  console.log(lang + ": " + t("Alla fermata Termini, direzione Anagnina.") + "  |  " + t("Nessun mezzo in arrivo entro 1 ora e\u200b 15 minuti."));
}
if (bad) { console.log(bad + " problemi"); process.exitCode = 1; } else console.log("tutto ok");
