# Rome Stop - versione web

Sito statico: una pagina sola, mappa vettoriale MapLibre GL con OpenFreeMap (dati OpenStreetMap), rotazione a due dita, le fermate dentro
due file GTFS `.txt` e gli orari chiesti a Transitland con lo `stop_id` della fermata.
Nessuna app da installare, nessun abbonamento Apple, niente Expo.

```
index.html               struttura della pagina
styles.css               aspetto, temi chiaro e scuro, margini per notch e barra di sistema
app.js                   tutta la logica (lettura file, mappa, ricerca, orari, fermate successive)
sw.js                    copia locale del sito e aggiornamenti automatici
manifest.webmanifest     nome e icone quando lo aggiungi alla schermata Home
data/stops.txt           8.336 fermate ATAC (bus, tram, banchine metro), GTFS di Roma Mobilita' del 6 dicembre 2026
data/cotral_stops.txt    12.717 fermate COTRAL
data/fermate-roma.json   8.235 fermate ATAC e 78 stazioni metro, gia' pulite (da stops.txt con strumenti/fermate.js)
data/fermate-cotral.json 12.717 fermate COTRAL (da cotral_stops.txt con strumenti/fermate.js)
data/luoghi/             77.000 luoghi di Roma e dintorni da OpenStreetMap, divisi per le prime due lettere delle parole
data/stazioni.json       268 stazioni: 234 Trenitalia del Lazio (Transitous) + 34 Roma-Lido e Roma-Viterbo (COTRAL)
data/cotral_routes.json  route_id COTRAL -> sigla della linea, per i mezzi sulla mappa
data/civici/             516.331 numeri civici di Roma (ANNCSU): vie.json + 32 file caricati solo quando servono
data/i18n/              le traduzioni (un .json per lingua, da strumenti/i18n con node strumenti/i18n.mjs)
vendor/maplibre/         MapLibre GL JS 5.24.2 locale (licenza BSD-3)
map-adapter.js           offre ad app.js le funzioni di Leaflet che usa (mappa, segnaposto, cerchi, linee) sopra MapLibre
i18n.js                  il traduttore (vedi "Dicembre 2026")
push/                    il Worker di Cloudflare: notifiche, affollamento, avvisi, segnalazioni (e le sue prove)
strumenti/               gli script che rigenerano civici, fermate, luoghi e traduzioni
icons/                   ricavate dal logo: icona app, logo chiaro e logo scuro
netlify.toml             pubblicazione e regola /api/*
netlify/functions/       la funzione che parla con Transitland tenendo la chiave sul server
```

## Com'e' fatta

Tre sezioni in basso: **Mappa**, **Fermate**, **Impostazioni**.

- **Mappa**: le fermate compaiono avvicinandosi; il tasto tondo centra sulla tua posizione.
- **Fermate**: cerca fermate (filtri metro, bus e tram, COTRAL, preferite) e anche vie e piazze,
  chieste a Nominatim di OpenStreetMap e limitate al Lazio.
- **Impostazioni**: tema, quanto guardare avanti, ogni quanto aggiornare.

Toccando una fermata si apre la sua scheda con le partenze. **Toccando una corsa** si vedono le
fermate successive, quanto ci mette il mezzo ad arrivare a ognuna partendo da li' e l'orario di
arrivo. I dati arrivano da Transitland (`/routes/{linea}/trips/{corsa}`); se la corsa e' in tempo
reale, gli orari tengono conto del suo anticipo o ritardo. Toccando una di quelle fermate se ne
aprono le partenze.

## Come arrivare (navigazione)

Sulla mappa c'e' la barra **Dove vuoi andare?**. Il flusso ricalca Moovit:

1. **ricerca** del luogo (vie, piazze, locali, fermate): bastano poche lettere ("colos", "piazza bolo").
   Mentre scrivi compaiono subito i suggerimenti che l'app conosce gia' (mete frequenti, preferiti,
   recenti, fermate), poi i luoghi trovati da Transitous; i doppioni vicini meno di 400 m spariscono;
2. **Pianifica un viaggio**: partenza (di solito *Posizione attuale*) e arrivo, tasto per scambiarli,
   *Partendo ora / Parti alle / Arriva entro* con il **giorno** (oggi, domani, fino a due settimane),
   ordine per *piu' veloci*, *meno a piedi*,
   *meno cambi*; le corse uguali dalla stessa fermata stanno in una scheda sola con piu' orari;
3. alternative **a piedi e in bici**;
4. il percorso scelto si disegna **sulla mappa** con i colori delle linee e un foglio con le tappe
   (fermate intermedie apribili, fermate che portano alla loro scheda con le partenze).

**Preferiti** (salvati solo nel telefono): *Casa* e *Lavoro* in cima a "Dove vuoi andare?" (matita
per cambiarli), altri luoghi con la stella accanto ai risultati o con *+ Aggiungi*, e i **tragitti**
salvati con la stella in alto a destra in *Pianifica un viaggio*. Dalla scheda di una fermata,
**Ottieni indicazioni** calcola il percorso dalla tua posizione fino a li'. Le durate oltre l'ora si
leggono "1 h 12 min".

**Indirizzi con il civico.** Il geocoder di Transitous mette spesso in cima risultati sbagliati
("via casilina 700" -> Via Casilina km 71,700 a Ferentino; "via di boccea 200" -> Via di Casal Boccone 208).
L'app riordina i risultati: via giusta, civico uguale o vicino (segnato *Civico piu' vicino al ...*),
distanza da te; i civici "km" solo se li scrivi tu. Se OpenStreetMap non conosce il civico, porta sulla
via giusta (*Civico N non trovato: ti porto sulla via*) invece che su un'altra via.

**Numeri civici ufficiali.** OpenStreetMap (e quindi Transitous e Nominatim) conosce solo una parte dei
civici di Roma: "via anapo 51" o "via nemorense 51" non c'erano. L'app usa l'archivio nazionale
**ANNCSU** (Agenzia delle Entrate e Istat, licenza CC BY 4.0), con le coordinate di ogni civico:
`data/civici/vie.json` ha le 15.130 vie (nome, file, punto centrale) e i 32 file `civici-NN.json` i
516.331 civici, scritti come differenze in centomillesimi di grado. Scrivendo un indirizzo l'app scarica
l'elenco delle vie (circa 200 KB compressi) e poi solo il file della via giusta (circa 70 KB); il service
worker li tiene in copia. Se il civico non esiste mostra il piu' vicino sulla stessa via. Per aggiornarli:
`strumenti/civici-anncsu.mjs` legge le celle H3 di Roma dal mirror dei rilasci ANNCSU
(pub-1e760dc850cb4a5aa5f8afb77713f8cd.r2.dev, progetto anncsu-open) con la libreria hyparquet.

**Ricerca generica.** "sushi", "farmacia", "ospedale": i luoghi di Transitous con la distanza da te e
l'icona del tipo di posto, i piu' vicini prima.

**Tragitti uniti.** I percorsi che salgono e scendono alle stesse fermate sono una scheda sola anche con
linee diverse ("H / 170", "MB / MB1"), con fino a quattro partenze; nel dettaglio, alla fermata, ogni
linea con la sua direzione e i suoi orari (come Moovit); nella navigazione "oppure ... alle ...".

**Piu' percorsi.** Di serie Transitous guarda solo 15 minuti di partenze (`searchWindow=900`) e 15
minuti a piedi all'inizio e alla fine: l'app chiede un'ora di partenze e fino a 30 minuti a piedi
(da 8 a 15-28 percorsi per le stesse mete). Se la prima pagina e' vuota prova da sola la successiva.

## Avvio veloce

La mappa compare subito: le fermate arrivano dopo, in JSON gia' pulito (prima Roma, ~140 KB compressi,
poi COTRAL e stazioni). Prima l'app scaricava e leggeva 1,7 MB di CSV (stops.txt + cotral_stops.txt) prima di
mostrare qualsiasi cosa. I CSV restano in data/ come sorgente: `node strumenti/fermate.js` rigenera i JSON
(stessi id delle fermate, quindi le preferite restano).

**Apertura (dicembre 2026).** Il tempo se ne andava in rete, non nel calcolo (leggere e disegnare le fermate costa
~100 ms su un computer). Cambiato: (1) Leaflet 1.9.4 e' una copia locale in `vendor/leaflet/` (stessi byte di cdnjs, impronte
SRI verificate) invece di due richieste a un altro sito che bloccavano il disegno; (2) il foglio dei font Google
si carica senza bloccare (`media=print` + `onload`); (3) il Service Worker apre prima la copia salvata di pagina, CSS e
JS e scarica la nuova in sottofondo: le versioni nuove arrivano comunque, perche' ogni `CACHE_VERSION` nuovo fa installare
un Service Worker nuovo e compare "C'e' una versione nuova"; (4) le ultime 700 tessere OpenStreetMap restano salvate
(`crossOrigin: true` sul layer, cache `roma-mobility-tiles` che non cambia con le versioni, rinnovate dopo 3 giorni);
(5) `boot()` chiede `fermate-roma.json` prima di costruire la mappa e c'e' un `preload` in index.html.

**Indirizzi (dicembre 2026).** Provati 72 indirizzi veri: 12 non davano nulla, ora tutti rispondono. `tidyAddressText` espande
p.zza/p.le/v.le/c.so/l.go/l.re/v. e toglie CAP, "Roma" e interno in fondo; `numeralAlternatives` traduce "XX", "20", "II"
nelle parole dell'archivio ("VIA VENTI SETTEMBRE", "VITTORIO EMANUELE SECONDO"); se nessuna via corrisponde, seconda passata con
errori di battitura (1-2 lettere). "Via del Corso": un tipo di via in fondo e non primo e' il nome (`streetWords`).
Civico che l'archivio non ha: `estimateCivico` lo mette in proporzione tra il civico prima e quello dopo dello stesso lato
(se distano meno di 400 m); se il piu' vicino e' a piu' di 30 numeri porta sulla via. L'archivio ANNCSU del mirror e' di settembre 2026,
nessun rilascio piu' nuovo trovato.

## Dicembre 2026: grafica, lingue, affollamento

**Grafica.** Uno strato finale in fondo a `styles.css` ("Design 2026"): caratteri di sistema (SF su iPhone, `ui-rounded`
per numeri e sigle: niente font da scaricare), blu "trasporti" per le azioni, schede piatte con ombra leggera, mappa piu'
calma (filtro sulle tessere: `LIGHT_TILES`/`DARK_TILES`). La scheda della fermata ha due altezze (meta' e quasi tutto
schermo) e **non copre la mappa**: si trascina la maniglia, un tocco (o Invio) la alza o abbassa, trascinata in basso a
meta' chiude (`wireSheetDrag`); la fermata si porta nella parte alta (`centerAbove`). Non cambia niente della fascia
sotto l'orologio (vedi le note nel file di memoria del progetto: `--top-band`, `--bar`, `--surface`).

**Lingue** (italiano + 10: en es fr de pt ro ru zh ja hi, niente arabo: servirebbe il layout da destra a sinistra).
`i18n.js` sostituisce sullo schermo i testi italiani con quelli di `data/i18n/<lingua>.json` ({ "testo italiano":
"traduzione" }) senza toccare la logica: nomi di fermate e dati dei servizi restano come sono. Un MutationObserver
traduce anche quello che l'app scrive dopo; `translate="no"` (usato per gli avvisi ufficiali ATAC) esclude un elemento.
Chiavi: pezzi di testo (anche piccoli: "Aggiornato alle"), a parola intera, vince la piu' lunga; `=Da` vale solo se
tutto il nodo e' quello (parole ambigue: "Da", "A", "ora"); `{n} ore` accetta un numero qualunque; ogni chiave in
minuscolo vale anche con la maiuscola iniziale; `e\u200b` e' la "e" delle durate ("1 ora e 15 minuti"). Lingua: la scelta
salvata, altrimenti quella del telefono (inglese se non e' una delle nostre). Cambiando lingua la pagina si ricarica.
Come si aggiunge o cambia un testo: 1) il testo italiano nel codice; 2) la voce in `strumenti/i18n/chiavi.json` (in
fondo: l'indice e' la posizione); 3) la riga `indice|traduzione` in ogni `strumenti/i18n/<lingua>.txt`;
4) `node strumenti/i18n.mjs` (controlla che non manchi niente e scrive `data/i18n/*.json`);
5) `node strumenti/i18n-prova.mjs` (frasi campione in tutte le lingue). Per le notifiche costruite nel codice si usa
`I18N.t(testo)` prima di mandarle al Worker. Date e orari seguono `I18N.locale`.

**Aggiungi alla schermata Home.** Alla prima visita dal browser (mai dall'icona, mai insieme alla scheda delle
novita'; una volta sola, poi "Come si fa" nelle Impostazioni) si apre una scheda coi passaggi giusti: Safari su iOS 26
("..." › Condividi › Aggiungi alla schermata Home, lasciando acceso "Apri come app web"), altri browser iOS, browser
dentro altre app (Instagram, Facebook... non possono: si manda a Safari), Android (tasto vero con
`beforeinstallprompt`). Chiave: `roma-mobility-web/install-seen`.

**Presentazione al primo avvio** (`#tour`): lingua, come funziona, posizione, preferenze (tema, senza gradini) e poi
"Aggiungi alla Home" dal browser oppure le notifiche dall'icona (su iPhone l'app sulla Home ha una memoria sua: ricompare
li'). Al primo avvio prende il posto di novita', invito all'installazione e richiesta di posizione; chi salta la
posizione non viene richiesto di nuovo (`locationSkipped`). Chiave `roma-mobility-web/onboarding`: numero della
schermata oppure "done"; chi usa gia' l'app (ha `seen-version`) non la vede. Si rivede da Impostazioni.

**Vicino a te** (sezione Fermate, con la posizione): fino a 4 luoghi entro 700 m, i primi 3 mezzi di ciascuno; le due
paline opposte con lo stesso nome si uniscono; si aggiorna aprendo la sezione, al massimo una volta al minuto.

**Senza gradini**: chip nei percorsi, aggiunge `pedestrianProfile=WHEELCHAIR` alla richiesta a Transitous (il tratto a
piedi cambia davvero). Il campo `wheelchairAccessible` dei mezzi non si usa: Transitous li segna tutti "NOT_ACCESSIBLE",
anche la metro. L'app lo dice nella nota in fondo ai percorsi.

**Affollamento, avvisi di servizio, segnalazioni.** Roma Servizi per la Mobilita' pubblica nel feed dei veicoli
(`wp-content/uploads/shared/rome_rtgtfs_vehicle_positions_feed.pb`, protobuf, senza CORS) il campo
`occupancy_status` per circa la meta' dei bus (~355 su ~726) e un feed degli avvisi di servizio
(`rome_rtgtfs_service_alerts_feed.pb`, ~100 avvisi attivi, con linee e periodo). Li legge il Worker
(`push/gtfsrt.js`, lettore protobuf senza librerie, confrontato col lettore ufficiale in `push/test-gtfsrt.mjs`) e li serve in
JSON piccolo: `GET /occupancy` ({t, v: {trip_id: 1-4}}: 1 posti liberi, 2 pochi posti, 3 solo in piedi, 4 pieno; un campo
assente NON e' "vuoto": la libreria ufficiale da' 0 anche se manca), `GET /alerts`. L'app abbina la corsa col
`trip_id` GTFS (`row.gtfsTripId`, o la coda dell'id Transitous): accanto alla partenza compaiono i quattro segni e
la scritta; gli avvisi stanno in una riga chiusa nella scheda. Per le corse senza dato, "Quanto e' pieno?" nel dettaglio
della corsa (`POST /crowd`, anonimo: nel KV solo livello, ora e un'impronta di 12 caratteri, mai l'identificativo del
dispositivo; vale 45 minuti; il Worker rifiuta oltre 600 scritture al giorno **per istanza** (non e' un limite globale: il piano
gratuito di KV ne da' 1000 in tutto, divise con le notifiche, e se si esaurisce il servizio smette di accettare segnalazioni). Se il Worker non risponde non si mostra niente. Prove in locale: `node push/dev-server.mjs` e nella console
`localStorage.setItem("roma-mobility-web/push-url", JSON.stringify("http://localhost:8787"))`.
**Il Worker e' pubblicato dal 6 dicembre 2026** (account Cloudflare di Pietro, sottodominio tb-080575; per aggiornarlo servono un token "Edit Cloudflare Workers" e l'id dell'account come variabili d'ambiente, mai dentro questa cartella). Prima di allora serviva pubblicare il Worker (`push/deploy.mjs`, vedi sopra: servono un token Cloudflare "Edit Cloudflare Workers" e
l'id dell'account come variabili d'ambiente): finche' non e' pubblicato queste tre funzioni restano nascoste.

**ATAC: ripiego su Transitous.** Se Transitland non risponde o non ha la fermata (nel campione di 40 fermate ne
mancavano 3), gli orari arrivano da Transitous (`loadAtacFromTransitous`), con le stesse righe e il `trip_id` del GTFS.
Le fermate ATAC si rigenerano dal GTFS di Roma Mobilita' (`https://romamobilita.it/sites/default/files/rome_static_gtfs.zip`,
si estrae `stops.txt` in `data/` e `node strumenti/fermate.js`).

**Prove.** `node push/test-worker.mjs` (26 controlli sul Worker, feed veri), `node push/test-gtfsrt.mjs` (lettore
protobuf; con `BINDINGS_DIR` lo confronta con la libreria ufficiale), `node strumenti/i18n-prova.mjs`.

## Ricerca dei luoghi

`data/luoghi/` viene da un estratto OpenStreetMap (Geofabrik, Italia centrale) letto con
`strumenti/luoghi.py` (pyosmium): negozi, locali, scuole, ospedali, monumenti (anche quelli disegnati come
relazioni: Pantheon, Colosseo), parchi, quartieri, paesi e le vie dei comuni intorno a Roma (quelle di Roma
arrivano dai civici ANNCSU). Ogni luogo ha il tipo in italiano ("farmacia", "supermercato"), cosi' si cerca
anche per tipo, e il comune ("tivoli villa d este"). Il file `luoghi-xy.json` contiene i luoghi con una
parola che comincia per "xy": una ricerca scarica un solo file (di solito pochi KB, al massimo ~180 KB
compressi) e poi resta in copia. A parita' di nome vincono i luoghi importanti (monumenti, stazioni, parchi).
`notevoli.json` (7.000 monumenti, musei, stazioni, parchi) serve a dare un nome al punto tenuto premuto.

Rigenerarlo: scaricare `centro-latest.osm.pbf` da download.geofabrik.de, poi
`python -I strumenti/luoghi.py centro-latest.osm.pbf data/luoghi data/civici/vie.json` (serve `pip install osmium`).
Su GitHub la cartella ha piu' di 100 file: dal sito si caricano al massimo 100 file per volta.

## Un punto sulla mappa

Tenendo premuto sulla mappa (o col tasto destro) cade una puntina e compare una scheda con l'indirizzo
(Transitous `/api/v1/reverse-geocode` + il luogo notevole piu' vicino), "Indicazioni", "Parti da qui" e
"Salva". La scheda non oscura la mappa e si chiude trascinandola giu' (segue il dito, al rilascio usa la
velocita', molla senza rimbalzo). "Cerca sulla mappa" (in cima alla ricerca e in fondo ai risultati): una
puntina fissa al centro, si sposta la mappa e si conferma il punto; vale anche per impostare Casa e Lavoro.

## Treni

- **Stazioni Trenitalia** (`data/stazioni.json`, tipo `fs`/`fs+`): partenze da Transitous
  `/api/v5/stoptimes?stopId=it-trenitalia_08409:station` con binario (`place.track`), tempo reale e
  soppressioni; toccando un treno le fermate arrivano da `/api/v5/trip?tripId=...`. I dati Trenitalia
  chiamano i regionali solo "REG": la linea **FL1...FL8** si ricava dai capolinea (`FL_TERMINI`),
  "Leonardo" e' l'RV Termini-Fiumicino.
- **Roma-Lido (Metromare) e Roma-Viterbo**: le gestisce COTRAL dal 2022, feed Transitland a parte
  `f-cotral~lazio~ferro` (stazioni `RL_*` e `RN_*`, linee ROMALIDO, RVURB, RVEXT). Le corse non hanno la
  destinazione scritta: l'app legge l'ultima fermata di una corsa per direzione. Niente tempo reale, e
  dal 12 ottobre 2026 sono anche in Transitous (pull request #2581 accettata), quindi compaiono nei percorsi; il feed e'
  `http://travel.mob.cotralspa.it:7777/GTFS/GTFS_FERRO.zip`.
- **Orari**: da Transitous (`stoptimes` con `stopId=it-Lazio-Cotral-Ferrovie_<id>`, solo quella fermata perche'
  Transitous unisce i nomi simili e a Flaminio darebbe la metro A; `both=true` per i treni che finiscono
  la corsa, "Arriva da ..."); se Transitous non risponde, Transitland come prima.
- **Stazioni senza treni** (tipo `rv0` in stazioni.json): le stazioni della Roma-Viterbo che esistono in
  OpenStreetMap (gestore ASTRAL) ma che il feed COTRAL non ha. A ottobre erano 19; dal 6 dicembre 2026 il feed
  ha le 12 della tratta urbana (Euclide...La Giustiniana, id `RN_EUCLIDE` ecc., trovate per coordinate: i nomi
  differiscono, es. "Grotta Rossa") e ne restano 7 (Sacrofano...Santa Lucia, tratta Riano-Morlupo in raddoppio).
  Pallino tenue, scheda con le due stazioni piu' vicine coi treni. Per ricontrollare: `node` con le fermate
  di `f-cotral~lazio~ferro` da Transitland e confronto per coordinate (entro 400 m).
- Le stazioni sono sulla mappa (pallino magenta) e nel filtro **Treni** di Fermate.
- Lista delle stazioni rigenerabile: Transitous `/api/v1/map/stops?min=..&max=..` a riquadri sul Lazio,
  tenendo gli `it-trenitalia_*` con modi ferroviari, piu' `/stops?feed_onestop_id=f-cotral~lazio~ferro`.

## COTRAL in movimento

Sulla mappa, da zoom 11, i COTRAL con la sigla della linea e una freccia nella direzione di marcia:
BusOne `cotral/gtfs-rt/vehicle-positions.json` (circa 11 KB compressi) ogni 20 secondi, solo con la
mappa davanti e l'app aperta. Toccando un mezzo: linea, prossima fermata, quanto e' vecchia la posizione.

## Mezzi in tempo reale (schermata a parte)

Il tasto con il bus sopra quello della posizione apre una schermata sulla mappa con i soli mezzi in
movimento e i filtri Tutti / Bus / Tram / Metro / Treni / COTRAL.

- **ATAC e treni**: Transitous `/api/v1/map/trips` restituisce i tratti fra due fermate percorsi nei
  prossimi minuti, con gli orari gia' corretti dal tempo reale; l'app muove ogni mezzo lungo il tracciato
  secondo per secondo. E' una **stima** (orario + ritardo), non il GPS. Etichetta piena = corsa con tempo
  reale, chiara e tratteggiata = solo orario.
- **COTRAL**: GPS da BusOne (lo stesso livello della mappa normale).
- Peso: la risposta comprende i tracciati interi dei pullman a lunga percorrenza (FlixBus e simili, che non
  si possono escludere): con precisione 4 (circa 11 m) e cinque minuti alla volta sono circa 160 KB
  compressi ogni 3 minuti, solo da zoom 14 e solo con la schermata aperta.
- **Perche' non solo BusOne**: BusOne non ha ATAC (nel Lazio solo COTRAL e treni). Il GPS vero ATAC esiste
  (Roma Mobilita', `rome_rtgtfs_vehicle_positions_feed.pb`, aggiornato ogni pochi secondi) ma non permette
  la lettura dal browser (niente CORS): servirebbe un piccolo server (funzione Netlify con pubblicazione da
  GitHub). Transitland resta la fonte delle partenze ATAC e COTRAL alle fermate.

## Orario scelto

"Parti" e "Arriva entro" mostrano le soluzioni che partono (o arrivano) fra 10 minuti prima e 10 minuti
dopo l'orario scelto: `time` spostato di 10 minuti e `searchWindow=1200`, poi un filtro sulla prima
pagina. "Partenze piu' tardi" / "Partenze prima" vanno oltre.

## Navigazione attiva (Avvia)

Nel riepilogo di un percorso c'e' **Avvia**: in alto un riquadro con cosa fare adesso (cammina fino a,
aspetta il bus, scendi a... con i minuti, i metri o le fermate che mancano), frecce per scorrere i
passi, sotto l'orario di arrivo, **Tappe** e **Termina**. Il passo va avanti da solo con la posizione
(arrivato al punto, allontanato dalla fermata dopo la partenza) o, senza posizione, con l'orario.
Lo schermo resta acceso (Wake Lock). Se iOS chiude l'app, riaprendola il viaggio riprende.

**Notifiche vere (Web Push).** Su iPhone una pagina web a schermo spento e' congelata e non puo'
mandare notifiche da sola: le spedisce il Cloudflare Worker `push/worker.js` (gratis, sull'account di
Northstar) e le consegna Apple, con l'icona di Rome Stop, anche ad app chiusa.

- In Impostazioni › Notifiche «Attiva le notifiche» chiede il permesso, iscrive il telefono
  (`POST /subscribe` restituisce un token casuale) e salva il token. Su iPhone funziona solo con l'app
  aperta dalla schermata Home (la scheda lo spiega).
- **Avvia** manda gli avvisi del viaggio in un colpo solo (`POST /schedule`: mezzo fra 3 minuti, "scendi
  alla prossima" quando il mezzo lascia la penultima fermata, "scendi ora"); **Termina** li cancella
  (`DELETE /schedule/<viaggio>-*`).
- Ogni minuto un Cron Trigger spedisce quelli in scadenza. Gli avvisi legati a un mezzo portano fermata
  e corsa: a meno di 15 minuti dall'ora, ogni 2 minuti il Worker rilegge il tempo reale su Transitous
  (`/api/v5/stoptimes`) e sposta l'avviso se il mezzo e' in ritardo o in anticipo.
- Dati in KV (`roma-mobility-push`): chiavi VAPID create dal Worker (nessun segreto nel repository),
  iscrizioni `sub:<token>`, coda `queue`. CORS solo per romestop.netlify.app; al massimo 40 avvisi
  in attesa per telefono, testi brevi, iscrizioni tolte se Apple risponde 404/410.
- **Avvisami quando passa**: nella scheda di una fermata la campanella accanto a un mezzo programma un avviso
  2 minuti prima che passi. La partenza si collega alla corsa di Transitous cercando nelle `stoptimes` della
  fermata il `tripId` che finisce con il trip_id del GTFS di Transitland (ATAC `it-Lazio-Rome_`, COTRAL
  `it-Lazio-Cotral_`, ferrovie `it-Lazio-Cotral-Ferrovie_`; per i treni c'e' gia'): cosi' il Worker la segue in tempo reale.
- La posizione a schermo spento no: una web app su iPhone non riceve il GPS in background.
- Prove: `node push/test-rfc8291.mjs` (cifratura identica all'esempio dell'RFC 8291) e
  `node push/test-worker.mjs` (endpoint, invio, tempo reale, 404/410 con KV e servizi simulati).
- Pubblicazione: `CLOUDFLARE_API_TOKEN=... CLOUDFLARE_ACCOUNT_ID=... node push/deploy.mjs`.

I percorsi li calcola **Transitous** (`api.transitous.org`), servizio pubblico e gratuito basato su
MOTIS, direttamente dal telefono: nessun server nostro. Copre ATAC (bus, tram, metro, con tempo
reale), i treni regionali Trenitalia e, da ottobre 2026, anche i **COTRAL** (Transitous ora prende il
loro feed da BusOne). Le fermate di Transitous hanno lo stop_id dei nostri file
(`it-Lazio-Rome_71262` -> 71262, e per i COTRAL `f3583`).

**Orario scelto.** Con "Parti alle" o "Arriva entro" si chiede mezz'ora di soluzioni (con "Partendo ora"
un'ora): con un'ora intera "Arriva entro le 8:30" proponeva per primi arrivi alle 7:30. Con "Arriva
entro" in testa va chi arriva piu' vicino all'orario scelto (cioe' parte piu' tardi), la corsa
mostrata di ogni gruppo e' la piu' tarda e il tasto in fondo chiede le "Partenze prima"
(`previousPageCursor`).

Alcune corse arrivano con un tempo reale incoerente (tutte le fermate allo stesso minuto): i percorsi
che le usano vengono scartati, perche' promettono coincidenze impossibili.

Condizioni d'uso di Transitous: progetto **non commerciale**, poche richieste, link visibile alle
fonti (c'e' nelle impostazioni e sotto i percorsi). Chiedono anche che il progetto sia **open source**
e che sul sito ci sia un **contatto**: se pubblichi il codice su GitHub e aggiungi un recapito nei
crediti, sei a posto.

## Pubblicare su Netlify

1. Su app.netlify.com: **Add new site > Deploy manually** e trascina dentro questa cartella.
   (Oppure metti la cartella su GitHub e collega il repository: `publish` e `functions` sono
   gia' scritti in `netlify.toml`.)
2. A sito creato vai in **Site configuration > Environment variables** e aggiungi:

   | Nome | Valore |
   |---|---|
   | `TRANSITLAND_API_KEY` | la tua chiave Transitland |

3. Fai un nuovo deploy (**Deploys > Trigger deploy**) perche' la variabile venga letta.

La funzione risponde solo a due domande (partenze da una fermata, fermate di una corsa) e aggiunge
la chiave lato server: **la chiave non compare mai nella pagina**. Senza la variabile il sito
funziona lo stesso ma usa la chiave di riserva scritta in `app.js`, che chiunque puo' leggere.

## Aggiornare l'app sui telefoni

Non serve togliere e rimettere l'icona: il service worker controlla se c'e' una versione nuova
ogni volta che riapri l'app e ogni mezz'ora mentre e' aperta.

- se l'app e' aperta quando arriva l'aggiornamento compare **"C'e' una versione nuova"** con il
  tasto **Aggiorna**;
- alla prima apertura dopo l'aggiornamento compare **"Rome Stop e' stata aggiornata"** con una
  riga su cosa e' cambiato.

Ogni volta che pubblichi:

1. in `app.js` cambia `APP_VERSION` e aggiungi in cima ad `APP_CHANGES` la voce con l'elenco delle novita' (dopo l'aggiornamento si apre una scheda con quelle non ancora viste);
2. in `sw.js` alza `CACHE_VERSION` (ora e' `v43`).

**Unica eccezione:** il colore della barra dell'orologio iOS lo legge solo quando aggiungi il sito
alla schermata Home. Con questa versione la barra e' cambiata, quindi l'icona va tolta e rimessa
**una volta**. Dagli aggiornamenti successivi non serve piu'.

## La barra dell'orologio

La barra resta quella di iOS (`default`): niente sfocatura sopra la pagina e niente testo coperto.

**Da iOS 26 Safari non legge piu' `theme-color`**: colora la striscia con lo sfondo del `body`,
a meno che in cima ci sia un elemento `position: fixed` largo quanto lo schermo (e alto almeno
6 px), nel qual caso usa quello e lo ricalcola solo quando quell'elemento cambia. Per questo:

- la pagina e' una colonna flex (schermate + schede) senza elementi fissi in cima;
- il `body` ha il colore della striscia (`--bar`: bianco / `#101c33`) e le schermate il loro sfondo;
- al cambio di aspetto lo script riscrive `document.body.style.backgroundColor`, che iOS ridipinge subito.

`theme-color` resta per iOS fino al 18 e per Android. Non aggiungere elementi `fixed` a tutta
larghezza che tocchino il bordo alto, o la striscia smette di seguire il tema.

## La fascia sotto l'orologio

Su iOS 26 la pagina passa sotto l'orologio e iOS sfoca tutto cio' che ci finisce sotto: e' un effetto
del sistema e non si puo' spegnere. Per questo l'app comincia **sotto** una fascia di colore pieno
(`--top-band` in styles.css, alta quanto la zona dell'orologio): iOS sfoca un colore uniforme e la
sfocatura non si vede. Non mettere niente in quella fascia; i pannelli a tutto schermo partono da
`--top-overlay`.

## La posizione

Dopo il primo si' l'app se lo ricorda: alle aperture successive cerca la posizione da sola e,
nell'attesa, riparte dall'ultimo punto in cui eri. Se non l'hai ancora condivisa, la richiesta arriva all'apertura.

Se l'iPhone rifa' la domanda a ogni apertura, la fa iOS e non l'app. Per non vederla piu':
**Impostazioni > App > Safari > Posizione > Consenti**.

## Cose da sapere

- Gli orari ATAC arrivano dal GTFS di Roma Mobilita' via Transitland: in **blu** quando il mezzo
  trasmette la sua posizione, in grigio quando e' l'orario programmato.
- **COTRAL**: fino a settembre 2026 il calendario su Transitland era fermo all'agosto 2025 (certificato
  del server COTRAL sbagliato). Da ottobre 2026 Transitland scarica di nuovo gli orari aggiornati
  (`travel.mob.cotralspa.it:7777`), quindi le partenze COTRAL si chiedono come quelle ATAC, su almeno
  due ore. Il **tempo reale** COTRAL, che l'azienda non pubblica, arriva da
  [BusOne](https://proxy.busone.app/cotral/readme) (`/cotral/gtfs-rt/trip-updates.json`, circa 160 KB
  compresso): stessi trip_id di Transitland, scaricato solo con una fermata COTRAL aperta e al massimo
  ogni 30 secondi. Condizioni di BusOne: gratis per uso personale e non commerciale, attribuzione
  "BusOne (https://busone.app) e fonte originale", e le richieste devono presentarsi con gli header
  `X-BusOne-Client` e `X-BusOne-Use: personal` (l'app li manda). BusOne ha anche le posizioni dei
  mezzi (`vehicle-positions.json`) e il GTFS statico: non usati per ora.
- Le fermate **preferite** sono gialle sulla mappa e negli elenchi, e restano visibili anche con la
  mappa lontana.
- La mappa arriva da OpenFreeMap (stile `positron`, tessere vettoriali, dati OpenStreetMap): gratuita e senza chiave, ma
  senza garanzie di servizio. Se un giorno non bastasse, si possono ospitare le tessere da soli (stesso stile). Il
  tema scuro non usa uno stile diverso, rende scura la tela con un filtro (`DARK_TILES`).
- Rotazione: due dita sul telefono (o tasto destro + trascina sul computer); il tasto bussola riporta il Nord in alto.
  Lo zoom di MapLibre e' quello di Leaflet meno 1: `map-adapter.js` converte, cosi' le soglie dell'app non cambiano.

## Provarlo in locale

```
python -m http.server 5191 --directory .
```

Poi apri http://localhost:5191. In locale la funzione Netlify non c'e': il sito se ne accorge da
solo (riceve un 404) e passa alla chiamata diretta a Transitland.

## Codice aperto

Il codice e' pubblicato su https://github.com/pietrosaviotti/rome-stop con licenza MIT
(file LICENSE): e' una delle condizioni di Transitous. A ogni pubblicazione su Netlify vanno caricati
gli stessi file anche li'.
