// Costruisce privacy/index.html con l'informativa in tutte le lingue dell'app.
// Uso (dalla cartella del sito):  node strumenti/privacy.mjs
// I testi stanno in strumenti/privacy-testi-1.mjs, -2.mjs e -3.mjs. La pagina mostra la lingua scelta nell'app
// (stessa memoria del telefono), altrimenti quella del telefono, altrimenti l'italiano; in alto si puo' cambiare.
import fs from "node:fs";
import * as one from "./privacy-testi-1.mjs";
import * as two from "./privacy-testi-2.mjs";
import * as three from "./privacy-testi-3.mjs";

const order = ["it", "en", "es", "fr", "de", "pt", "ro", "ru", "zh", "ja", "hi"];
const all = { ...one, ...two, ...three };
const GH = '<a href="https://github.com/pietrosaviotti/rome-stop">GitHub</a>';
const MAIL = '<a href="mailto:saviottipietro@gmail.com">saviottipietro@gmail.com</a>';
const GARANTE = '<a href="https://www.garanteprivacy.it">garanteprivacy.it</a>';
const fill = (html) => html.split("{{GH}}").join(GH).split("{{MAIL}}").join(MAIL).split("{{GARANTE}}").join(GARANTE);

let problems = 0;
const sections = order.map((code) => {
  const t = all[code];
  if (!t) { console.log("manca la lingua", code); problems += 1; return ""; }
  if (t.s.length !== 14) { console.log(code, "sezioni:", t.s.length, "(devono essere 14)"); problems += 1; }
  if (/\{\{/.test(JSON.stringify(t).replace(/\{\{(GH|MAIL|GARANTE)\}\}/g, ""))) { console.log(code, "segnaposto sconosciuto"); problems += 1; }
  const body = t.s.map(([h, html]) => "    <h2>" + h + "</h2>\n    " + fill(html)).join("\n\n");
  return `  <!-- ============ ${t.name.toUpperCase()} ============ -->
  <section lang="${code}" data-lang="${code}" hidden>
    <h1>${t.title}</h1>
    <p class="soft">${t.updated}</p>

    <div class="card">
      <p>${t.brief}</p>
    </div>

${body}
  </section>`;
}).join("\n\n");

const labels = JSON.stringify(Object.fromEntries(order.map((c) => [c, { back: all[c].back, title: all[c].docTitle, desc: all[c].desc }])));
const buttons = order.map((c) => `<button type="button" data-pick="${c}">${all[c].name}</button>`).join("\n    ");

const page = `<!doctype html>
<html lang="it">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
  <title>Privacy — Rome Stop</title>
  <meta name="description" content="${all.it.desc}" />
  <meta name="robots" content="index, follow" />
  <link rel="canonical" href="https://romestop.netlify.app/privacy/" />
  <style>
    :root { color-scheme: light dark; --ink: #0e1a33; --soft: #55627b; --bg: #f7f8fb; --card: #ffffff; --line: #e3e8f0; --live: #1d5fe0; --on-live: #ffffff; }
    @media (prefers-color-scheme: dark) { :root { --ink: #e8edf6; --soft: #a3b2cd; --bg: #0b1528; --card: #101c33; --line: #26344f; --live: #78b2ff; --on-live: #0b1528; } }
    body { margin: 0; background: var(--bg); color: var(--ink); font: 16px/1.55 -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, system-ui, sans-serif; }
    main { max-width: 720px; margin: 0 auto; padding: 24px 16px 48px; }
    h1 { font-size: 28px; letter-spacing: -0.02em; margin: 8px 0 4px; }
    h2 { font-size: 19px; margin: 28px 0 8px; }
    p, li { color: var(--ink); }
    .soft { color: var(--soft); font-size: 14px; }
    .card { background: var(--card); border: 1px solid var(--line); border-radius: 16px; padding: 16px 18px; margin: 16px 0; }
    a { color: var(--live); }
    .langs { display: flex; flex-wrap: wrap; gap: 8px; margin: 14px 0 6px; }
    .langs button { padding: 7px 13px; border: 1px solid var(--line); border-radius: 999px; background: var(--card); color: var(--ink); font: inherit; font-size: 14px; cursor: pointer; }
    .langs button[aria-pressed="true"] { background: var(--live); border-color: var(--live); color: var(--on-live); font-weight: 600; }
    section + section { border-top: 1px solid var(--line); margin-top: 36px; padding-top: 12px; }
  </style>
  <noscript><style>section[hidden] { display: block !important; }</style></noscript>
</head>
<body>
<main>

  <p class="soft"><a id="back" href="/">${all.it.back}</a></p>
  <div class="langs" role="group" aria-label="Language">
    ${buttons}
  </div>

${sections}

</main>
<script>
  (function () {
    var LABELS = ${labels};
    var CODES = ${JSON.stringify(order)};
    var KEY = "roma-mobility-web/lang"; // la stessa lingua scelta nell'app
    function pick() {
      var asked = new URLSearchParams(location.search).get("lang");
      if (asked && CODES.indexOf(asked) !== -1) return asked;
      try {
        var saved = JSON.parse(localStorage.getItem(KEY));
        if (saved && CODES.indexOf(saved) !== -1) return saved;
      } catch (error) { /* senza memoria si passa alla lingua del telefono */ }
      var preferred = navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language];
      for (var i = 0; i < preferred.length; i += 1) {
        var code = String(preferred[i] || "").slice(0, 2).toLowerCase();
        if (CODES.indexOf(code) !== -1) return code;
      }
      return "it";
    }
    function show(code) {
      document.querySelectorAll("section[data-lang]").forEach(function (s) { s.hidden = s.getAttribute("data-lang") !== code; });
      document.querySelectorAll("[data-pick]").forEach(function (b) { b.setAttribute("aria-pressed", String(b.getAttribute("data-pick") === code)); });
      document.documentElement.lang = code;
      document.title = LABELS[code].title;
      document.getElementById("back").textContent = LABELS[code].back;
      var meta = document.querySelector('meta[name="description"]');
      if (meta) meta.setAttribute("content", LABELS[code].desc);
    }
    document.querySelectorAll("[data-pick]").forEach(function (b) {
      b.addEventListener("click", function () { show(b.getAttribute("data-pick")); window.scrollTo(0, 0); });
    });
    show(pick());
  })();
</script>
</body>
</html>
`;
fs.writeFileSync(new URL("../privacy/index.html", import.meta.url), page);
console.log(problems ? "problemi: " + problems : "privacy/index.html scritta, " + order.length + " lingue, " + page.length + " byte");
