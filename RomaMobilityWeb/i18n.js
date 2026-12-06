/*
 * Lingue di Roma Mobility.
 *
 * L'app e' scritta in italiano. Per le altre lingue questo file sostituisce sullo schermo i testi italiani con
 * quelli di un dizionario (data/i18n/<lingua>.json: { "testo italiano": "traduzione" }). Non tocca la logica:
 * nomi di fermate, destinazioni e dati dei servizi non sono nel dizionario e restano come sono.
 *
 *  - la chiave e' un pezzo di testo italiano, anche con lo spazio finale ("Aggiornato alle "): i testi scritti
 *    con numeri e orari dentro ("Aggiornato alle 18:24.") si traducono per pezzi;
 *  - la sostituzione vale solo a parola intera, e a parita' di posizione vince la chiave piu' lunga;
 *  - un MutationObserver traduce anche quello che l'app scrive dopo (schede, avvisi, elenchi);
 *  - cambiando lingua la pagina si ricarica: cosi' non resta niente a meta' e l'italiano e' sempre quello vero.
 * Senza una lingua scelta si usa quella del telefono (italiano se non e' una delle nostre e non si sa, altrimenti inglese).
 */
(function () {
  "use strict";

  const KEY = "roma-mobility-web/lang";
  const LANGUAGES = [
    { code: "it", name: "Italiano", locale: "it-IT" },
    { code: "en", name: "English", locale: "en-GB" },
    { code: "es", name: "Español", locale: "es-ES" },
    { code: "fr", name: "Français", locale: "fr-FR" },
    { code: "de", name: "Deutsch", locale: "de-DE" },
    { code: "pt", name: "Português", locale: "pt-BR" },
    { code: "ro", name: "Română", locale: "ro-RO" },
    { code: "ru", name: "Русский", locale: "ru-RU" },
    { code: "zh", name: "中文", locale: "zh-CN" },
    { code: "ja", name: "日本語", locale: "ja-JP" },
    { code: "hi", name: "हिन्दी", locale: "hi-IN" },
  ];
  const known = (code) => LANGUAGES.find((item) => item.code === code);

  function detect() {
    try {
      const saved = JSON.parse(localStorage.getItem(KEY));
      if (saved && known(saved)) return { code: saved, chosen: true };
    } catch (error) {
      // Senza memoria disponibile si va con la lingua del telefono.
    }
    const preferred = Array.from(navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language]);
    for (const tag of preferred) {
      const code = String(tag || "").slice(0, 2).toLowerCase();
      if (known(code)) return { code, chosen: false };
    }
    return { code: preferred.some(Boolean) ? "en" : "it", chosen: false };
  }

  const current = detect();
  const SKIP = new Set(["SCRIPT", "STYLE", "TEXTAREA", "NOSCRIPT"]);
  const ATTRIBUTES = ["placeholder", "aria-label", "title", "alt"];
  let regex = null;
  let words = null;
  let exact = null; // chiavi "=testo": valgono solo se tutto il testo del nodo e' quello (parole ambigue come "Da", "A", "ora")
  let patterns = []; // chiavi con {n}: un numero qualunque ("{n} ore" -> "{n} hours")
  let categories = new Map(); // chiavi "~testo": categorie dei luoghi, solo per I18N.cat()
  const done = new WeakMap(); // nodo di testo -> { src, out }
  const doneAttr = new WeakMap(); // elemento -> { attributo: { src, out } }

  function translate(text) {
    if (!text || !words) return text;
    const trimmed = text.trim();
    if (exact.has(trimmed)) return text.replace(trimmed, exact.get(trimmed));
    let out = regex ? text.replace(regex, (match) => words.get(match) || match) : text;
    for (const [pattern, to] of patterns) out = out.replace(pattern, (match, digits) => to.split("{n}").join(digits));
    return out;
  }

  function buildRegex(dictionary) {
    const entries = Object.entries(dictionary).filter(([from, to]) => from && typeof to === "string" && to);
    const escape = (key) => key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    exact = new Map(entries.filter(([from]) => from.startsWith("=")).map(([from, to]) => [from.slice(1), to]));
    patterns = entries
      .filter(([from]) => !from.startsWith("=") && from.includes("{n}"))
      .map(([from, to]) => [new RegExp("(?<![\\p{L}\\p{N}])" + escape(from).replace("\\{n\\}", "(\\d+)") + "(?![\\p{L}\\p{N}])", "gu"), to]);
    // Chiavi "~testo": categorie dei luoghi ("ristorante"). Non entrano nella sostituzione a pezzi (storpierebbero
    // i nomi: "Parco di Centocelle"): si traducono solo dove l'app mostra una categoria, con I18N.cat().
    categories = new Map(entries.filter(([from]) => from.startsWith("~")).map(([from, to]) => [from.slice(1), to]));
    words = new Map(entries.filter(([from]) => !from.startsWith("=") && !from.startsWith("~") && !from.includes("{n}")));
    const keys = Array.from(words.keys()).sort((a, b) => b.length - a.length);
    if (!keys.length) return;
    const pattern = keys
      .map((key) => {
        const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        const before = /^[\p{L}\p{N}]/u.test(key) ? "(?<![\\p{L}\\p{N}])" : "";
        const after = /[\p{L}\p{N}]$/u.test(key) ? "(?![\\p{L}\\p{N}])" : "";
        return before + escaped + after;
      })
      .join("|");
    regex = new RegExp(pattern, "gu");
  }

  function textNode(node) {
    const value = node.nodeValue;
    const known = done.get(node);
    if (known && value === known.out) return; // l'ha scritto questo file: non e' un nuovo testo
    if (!value || !/\p{L}/u.test(value)) return;
    // Testi che non sono nostri (gli avvisi ufficiali di ATAC): translate="no" li lascia come sono.
    if (node.parentElement && node.parentElement.closest("[translate=no]")) return;
    // Nella pagina un paragrafo puo' andare a capo con spazi in mezzo: si confronta con gli spazi ridotti a uno
    // (a video e' uguale). Se non c'e' niente da tradurre il testo resta com'e'.
    const flat = value.replace(/\s+/g, " ");
    const out = translate(flat);
    if (out !== flat) {
      done.set(node, { src: value, out });
      node.nodeValue = out;
    } else if (known) done.delete(node);
  }

  function attribute(element, name) {
    const value = element.getAttribute(name);
    if (!value) return;
    const memo = doneAttr.get(element) || {};
    if (memo[name] && memo[name].out === value) return;
    const out = translate(value);
    if (out !== value) {
      memo[name] = { src: value, out };
      doneAttr.set(element, memo);
      element.setAttribute(name, out);
    }
  }

  function tree(root) {
    if (!root) return;
    if (root.nodeType === 3) return textNode(root);
    if (root.nodeType !== 1 || SKIP.has(root.tagName)) return;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
      acceptNode: (node) => (node.nodeType === 1 && SKIP.has(node.tagName) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
    });
    let node = walker.currentNode;
    while (node) {
      if (node.nodeType === 3) textNode(node);
      else if (node.nodeType === 1) for (const name of ATTRIBUTES) if (node.hasAttribute(name)) attribute(node, name);
      node = walker.nextNode();
    }
  }

  function watch() {
    new MutationObserver((mutations) => {
      for (const mutation of mutations) {
        if (mutation.type === "characterData") textNode(mutation.target);
        else if (mutation.type === "attributes") attribute(mutation.target, mutation.attributeName);
        else mutation.addedNodes.forEach(tree);
      }
    }).observe(document.documentElement, {
      subtree: true,
      childList: true,
      characterData: true,
      attributes: true,
      attributeFilter: ATTRIBUTES,
    });
  }

  // Carica il dizionario e traduce la pagina; per l'italiano non fa niente.
  async function start() {
    document.documentElement.lang = current.code;
    if (current.code === "it") return;
    try {
      const response = await fetch("data/i18n/" + current.code + ".json");
      if (!response.ok) throw new Error("dizionario " + response.status);
      buildRegex(await response.json());
    } catch (error) {
      console.warn("traduzioni non caricate:", error);
      return;
    }
    tree(document.body);
    document.title = translate(document.title);
    const description = document.querySelector('meta[name="description"]');
    if (description) description.content = translate(description.content);
    watch();
  }

  function choose(code) {
    if (!known(code)) return;
    try {
      localStorage.setItem(KEY, JSON.stringify(code));
    } catch (error) {
      // Senza memoria la scelta vale solo fino alla prossima apertura.
    }
    location.reload();
  }

  window.I18N = {
    lang: current.code,
    chosen: current.chosen,
    locale: (known(current.code) || LANGUAGES[0]).locale,
    languages: LANGUAGES,
    start,
    choose,
    t: translate,
    // La categoria di un luogo ("ristorante" -> "restaurant"); se non c'e' la traduzione resta com'e'.
    cat: (text) => categories.get(text) || text,
  };
})();
