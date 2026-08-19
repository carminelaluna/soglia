/* ============================================================
   Soglia — verifica del motore

   Sei livelli, e servono a cose diverse.

   1. ANCORE — numeri pubblicati da altri: il 21:1 della
      definizione, il 4,48 di #777 su bianco, i valori OKLCh del
      rosso puro. Non li ho calcolati io da nessuna parte. Sono
      l'unico punto in cui questo progetto tocca il mondo fuori.

   2. ATTESE A MANO — letture, verdetti e composizioni scritte
      leggendo la specifica: 0xab fa 171, e 18 px in grassetto
      NON sono testo grande. Dicono cosa deve succedere.
      `attese.py` le ricalcola in Python, e se le due
      implementazioni non concordano una delle due sbaglia.

   3. PROPRIETA' SU CAMPIONE — mille coppie prese con un
      generatore a seme fisso (quindi ripetibile) e passate al
      setaccio di quello che deve valere SEMPRE: il rapporto e'
      simmetrico, sta fra 1 e 21, la correzione raggiunge davvero
      la soglia, e non c'e' un colore piu' vicino che la
      raggiunga lo stesso.

   4. MINIMALITA' — la correzione dice di essere il colore piu'
      vicino che passa. E' una promessa verificabile, e si
      verifica per esteso: si riprovano tutte le luminosita' piu'
      vicine all'originale di quella scelta, e nessuna deve
      passare. Non a campione, non a un passo: tutte.

   5. LA TAVOLOZZA — quello che si estrae da un CSS incollato, e
      soprattutto quello che NON si estrae: i commenti, le misure,
      e il valore di un var() che li' dentro non c'e'.

   6. IL TEMA DI QUESTA PAGINA — stile.css letto dal disco e
      passato al proprio strumento, contro AAA e non AA. Un
      verificatore di contrasti che non regge il proprio esame
      non vale niente, e questo e' l'unico modo di impedire che
      succeda di nascosto.

   Uso:
     node verifica.mjs
     node verifica.mjs --dettagli
   ============================================================ */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import {
  leggiColore, rapporto, luminanza, componi, a8bit, esadecimale,
  inOklch, daOklch, verdetto, correzione, analizza,
  estraiTavolozza, matrice, PASSO_L, NOMI_COLORE
} from './contrasto.js';

const QUI = dirname(fileURLToPath(import.meta.url));
const DETTAGLI = process.argv.includes('--dettagli');
const attese = JSON.parse(readFileSync(join(QUI, 'attese.json'), 'utf8'));

let fatte = 0, cadute = 0;
const guasti = [];

function verifica(nome, condizione, dettaglio) {
  fatte++;
  if (!condizione) { cadute++; guasti.push(`${nome}\n        ${dettaglio}`); }
  else if (DETTAGLI) console.log(`      ok  ${nome}`);
}

const vicino = (a, b, t = 0.005) => Math.abs(a - b) <= t;
const col = t => { const c = leggiColore(t); if (!c.ok) throw new Error(`attesa illeggibile: ${t}`); return c; };
const daValore = v => Array.isArray(v) ? { r: v[0], g: v[1], b: v[2], a: v[3] } : col(v);

/* ============================================================
   1 — Ancore: i numeri che vengono da fuori
   ============================================================ */
console.log('\n  1. Ancore esterne\n');

for (const c of attese.ancore) {
  const r = rapporto(col(c.testo), col(c.fondo));
  verifica(`ancora · ${c.caso}`, vicino(r, c.rapporto, 0.005),
    `atteso ${c.rapporto} (${c.fonte}), ottenuto ${r.toFixed(4)}`);
}
for (const c of attese.oklch.filter(x => x.fonte)) {
  const o = inOklch(col(c.colore));
  verifica(`ancora · oklch · ${c.caso}`,
    vicino(o.L, c.L, 0.002) && vicino(o.C, c.C, 0.002) && vicino(o.h, c.h, 0.2),
    `atteso L ${c.L} C ${c.C} h ${c.h}, ottenuto L ${o.L.toFixed(4)} C ${o.C.toFixed(4)} h ${o.h.toFixed(2)}`);
}
console.log(`     ${fatte - cadute}/${fatte} ancore confermate`);

/* ============================================================
   2 — Attese scritte a mano
   ============================================================ */
console.log('\n  2. Attese scritte a mano\n');
const primoLivello = fatte;

for (const c of attese.letture) {
  const t = c.tolleranza ?? 0.01;
  const v = leggiColore(c.testo);
  verifica(`lettura · ${c.caso}`,
    v.ok && vicino(v.r, c.r, t) && vicino(v.g, c.g, t) && vicino(v.b, c.b, t) && vicino(v.a, c.a, 0.001),
    v.ok
      ? `atteso ${c.r},${c.g},${c.b} alfa ${c.a}; ottenuto ${v.r.toFixed(1)},${v.g.toFixed(1)},${v.b.toFixed(1)} alfa ${v.a}`
      : `rifiutato: ${v.motivo}`);
}

for (const c of attese.lettureRifiutate) {
  const v = leggiColore(c.testo);
  verifica(`rifiuto · ${c.caso}`, !v.ok,
    `«${c.testo}» andava rifiutato, invece ha dato ${v.ok ? esadecimale(v) : ''}`);
}

for (const c of attese.rapporti) {
  const r = rapporto(col(c.testo), col(c.fondo));
  verifica(`rapporto · ${c.caso}`, vicino(r, c.rapporto, 0.005),
    `atteso ${c.rapporto}, ottenuto ${r.toFixed(4)}`);
}

for (const c of attese.composizioni) {
  const r = a8bit(componi(daValore(c.sopra), daValore(c.sotto)));
  verifica(`composizione · ${c.caso}`, esadecimale(r) === c.risultato,
    `atteso ${c.risultato}, ottenuto ${esadecimale(r)}`);
}

for (const c of attese.oklch) {
  const o = inOklch(col(c.colore));
  verifica(`oklch · ${c.caso}`,
    vicino(o.L, c.L, 0.002) && vicino(o.C, c.C, 0.002) && (c.h === null || vicino(o.h, c.h, 0.2)),
    `atteso L ${c.L} C ${c.C} h ${c.h}, ottenuto L ${o.L.toFixed(4)} C ${o.C.toFixed(4)} h ${o.h.toFixed(2)}`);
}

for (const c of attese.verdetti) {
  const v = verdetto(c.rapporto, c.corpo, c.peso);
  verifica(`verdetto · ${c.caso}`,
    v.grande === c.grande && v.aa === c.aa && v.aaa === c.aaa && v.nonTesto === c.nonTesto,
    `atteso grande ${c.grande} aa ${c.aa} aaa ${c.aaa} nonTesto ${c.nonTesto}; ` +
    `ottenuto grande ${v.grande} aa ${v.aa} aaa ${v.aaa} nonTesto ${v.nonTesto}`);
}

for (const c of attese.correzioni) {
  const r = correzione(col(c.testo), col(c.fondo), c.soglia);
  if (c.risultato === null) {
    verifica(`correzione · ${c.caso}`, !r.ok,
      `atteso «impossibile», ottenuto ${r.ok ? r.hex : ''}`);
  } else {
    verifica(`correzione · ${c.caso}`, r.ok && r.hex === c.risultato,
      `atteso ${c.risultato}, ottenuto ${r.ok ? r.hex : 'niente: ' + r.motivo}`);
  }
}

/* Due dettagli che non stanno nel file delle attese perche' sono
   sul comportamento, non su un numero. */
verifica('lettura · i 148 nomi CSS ci sono tutti', NOMI_COLORE.size === 148,
  `attesi 148 nomi, trovati ${NOMI_COLORE.size}`);
verifica('lettura · un nome non e un colore per caso',
  !leggiColore('bananayellow').ok, 'un nome inventato va rifiutato');

{
  /* Il fondo trasparente si posa sul bianco: dichiarato, e qui
     verificato, perche' una scelta non verificata e' un'opinione. */
  const a = analizza('#ffffff', 'transparent');
  verifica('analisi · fondo trasparente vuol dire bianco',
    a.ok && esadecimale(a.fondoEffettivo) === '#ffffff' && vicino(a.rapporto, 1, 0.001),
    `ottenuto fondo ${a.ok ? esadecimale(a.fondoEffettivo) : '—'}`);

  const b = analizza('rgba(0,0,0,.5)', '#ffffff');
  verifica('analisi · il testo trasparente si compone prima di misurare',
    b.ok && esadecimale(b.testoEffettivo) === '#808080' && b.composto,
    `ottenuto ${b.ok ? esadecimale(b.testoEffettivo) : '—'}, atteso #808080`);
}
console.log(`     ${fatte - primoLivello - cadute} verifiche superate su ${fatte - primoLivello}`);

/* ============================================================
   3 — Proprieta' su campione

   Seme fisso: la stessa prova, ogni volta, su ogni macchina. Una
   prova che cambia campione a ogni esecuzione fallisce a caso e
   smette di essere creduta.
   ============================================================ */
console.log('\n  3. Proprieta\' su mille coppie prese a caso (seme fisso)\n');

function seme(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const caso = seme(1704);
const colore = () => ({
  r: Math.floor(caso() * 256), g: Math.floor(caso() * 256), b: Math.floor(caso() * 256), a: 1
});

let fuoriIntervallo = 0, asimmetrici = 0, roundtrip = 0, peggioreRoundtrip = 0;
for (let i = 0; i < 1000; i++) {
  const a = colore(), b = colore();
  const r = rapporto(a, b);
  if (!(r >= 1 && r <= 21)) fuoriIntervallo++;
  if (Math.abs(r - rapporto(b, a)) > 1e-12) asimmetrici++;
  /* sRGB -> OKLCh -> sRGB deve tornare al punto di partenza:
     se la conversione perde per strada, la correzione sposta
     colori senza dirlo. */
  const o = inOklch(a);
  const t = a8bit(daOklch(o));
  const scarto = Math.max(Math.abs(t.r - a.r), Math.abs(t.g - a.g), Math.abs(t.b - a.b));
  peggioreRoundtrip = Math.max(peggioreRoundtrip, scarto);
  if (scarto > 1) roundtrip++;
}
verifica('proprieta · il rapporto sta fra 1 e 21', fuoriIntervallo === 0,
  `${fuoriIntervallo} coppie fuori intervallo`);
verifica('proprieta · il rapporto e simmetrico', asimmetrici === 0,
  `${asimmetrici} coppie danno due numeri diversi secondo l ordine`);
verifica('proprieta · sRGB -> OKLCh -> sRGB torna al punto di partenza', roundtrip === 0,
  `${roundtrip} colori tornano indietro cambiati (scarto peggiore ${peggioreRoundtrip})`);
console.log(`     1000 coppie · intervallo, simmetria e andata e ritorno`);
console.log(`     scarto peggiore dell'andata e ritorno: ${peggioreRoundtrip} su 255`);

/* ============================================================
   4 — La correzione mantiene quello che promette
   ============================================================ */
console.log('\n  4. La correzione: raggiunge la soglia, e nessun colore piu\' vicino la raggiunge\n');

const SOGLIE = [3, 4.5, 7];
let corrette = 0, nonRaggiunte = 0, nonMinime = 0, tintaPersa = 0, impossibili = 0;
let cromaSchiacciata = 0;
let peggiorTinta = 0;

const caso2 = seme(99);
const colore2 = () => ({
  r: Math.floor(caso2() * 256), g: Math.floor(caso2() * 256), b: Math.floor(caso2() * 256), a: 1
});

for (let i = 0; i < 400; i++) {
  const testo = colore2(), fondo = colore2();
  const soglia = SOGLIE[i % 3];
  const c = correzione(testo, fondo, soglia);

  if (!c.ok) {
    impossibili++;
    /* Se dice «impossibile» deve esserlo davvero: ne' il nero ne'
       il bianco arrivano alla soglia. */
    const nero = rapporto({ r: 0, g: 0, b: 0 }, fondo);
    const bianco = rapporto({ r: 255, g: 255, b: 255 }, fondo);
    verifica(`correzione · impossibile dichiarato a torto (caso ${i})`,
      Math.max(nero, bianco) < soglia,
      `dice impossibile ma il nero da ${nero.toFixed(2)} e il bianco ${bianco.toFixed(2)}`);
    continue;
  }
  corrette++;

  if (rapporto(c.colore, fondo) < soglia) nonRaggiunte++;

  if (!c.gia) {
    /* Minimalita', verificata per esteso e non a un passo solo:
       si riprovano TUTTE le luminosita' piu' vicine all'originale
       di quella scelta, e nessuna deve passare. E' la promessa
       scritta nell'interfaccia, e questo e' l'unico modo di
       controllarla senza fidarsi del motore.

       Il confronto usa la luminosita' sulla griglia, non quella
       riletta dal colore arrotondato: fra le due c'e' meno di un
       millesimo, ed e' abbastanza per far sembrare piu' vicino un
       colore che e' lo stesso. */
    const L0 = c.Lpartenza, scelta = c.L;
    const distanza = Math.abs(scelta - L0);
    let piuVicino = 0;
    for (let k = 0; k <= 1000; k++) {
      const L = k * PASSO_L;
      if (Math.abs(L - L0) >= distanza) continue;
      const q = a8bit(daOklch({ L, C: c.cromaPrima, h: c.tintaPrima }));
      if (rapporto(q, fondo) >= soglia) { piuVicino++; break; }
    }
    if (piuVicino) nonMinime++;

    /* La tinta non deve girare: e' tutto il motivo per cui la
       correzione passa da OKLCh invece che da RGB.

       Misurata in gradi, pero', la promessa non si puo' scrivere:
       a croma quasi nulla — un colore spinto a quasi bianco, dove
       il gamut non regge piu' la saturazione — un solo livello RGB
       di differenza vale gradi interi, e non e' il motore che ha
       girato la tinta, e' la griglia a 8 bit che non ha un posto
       piu' vicino dove metterla.

       Quello che si puo' promettere e' lo SCOSTAMENTO LATERALE:
       quanto il colore finale esce dal raggio della tinta di
       partenza, misurato in OKLab, cioe' C · sin(Δh). Deve stare
       sotto un passo a 8 bit (1/255 = 0,0039), che e' il limite
       sotto cui nessun colore rappresentabile potrebbe fare
       meglio. Un grado su un colore vivo lo sfonda; quattro gradi
       su un quasi nero no, e infatti quel quasi nero e' il colore
       giusto. */
    if (c.cromaPrima > 0.005) {
      const d = Math.abs(((c.tintaDopo - c.tintaPrima + 540) % 360) - 180);
      const laterale = c.cromaDopo * Math.sin(d * Math.PI / 180);
      peggiorTinta = Math.max(peggiorTinta, laterale);
      if (laterale > 1 / 255) tintaPersa++;
      if (c.cromaDopo < c.cromaPrima / 2) cromaSchiacciata++;
    }
  }
}
verifica('correzione · raggiunge sempre la soglia', nonRaggiunte === 0,
  `${nonRaggiunte} correzioni restano sotto la soglia che dichiarano`);
verifica('correzione · e sempre la piu vicina', nonMinime === 0,
  `${nonMinime} correzioni hanno un colore piu vicino che passa lo stesso`);
verifica('correzione · non esce dal raggio della tinta di partenza', tintaPersa === 0,
  `${tintaPersa} correzioni si scostano lateralmente di piu di un passo a 8 bit ` +
  `(peggiore ${peggiorTinta.toFixed(5)}, limite ${(1 / 255).toFixed(5)})`);
console.log(`     ${corrette} correzioni calcolate, ${impossibili} casi dichiarati impossibili`);
console.log(`     scostamento laterale peggiore: ${peggiorTinta.toFixed(5)} in OKLab, sotto il passo a 8 bit (${(1 / 255).toFixed(5)})`);
console.log(`     ${cromaSchiacciata} correzioni finite dove il gamut dimezza la croma: la tinta resta, la saturazione no`);

/* ============================================================
   5 — La tavolozza: estrarre i colori da un CSS
   ============================================================ */
console.log('\n  5. Lettura di una tavolozza\n');

const cssDiProva = `
  /* --finto: #ff0000; sta in un commento e non conta */
  :root {
    --fondo: #ffffff;
    --testo: rgb(51 56 63);
    --accento: hsl(230 58% 42%);
    --velo: rgba(46, 62, 168, .1);
    --spesso: 2px;                 /* non e un colore */
    --rimando: var(--accento);     /* non si inventa */
  }
  .qualcosa { color: rebeccapurple; }
`;
{
  const voci = estraiTavolozza(cssDiProva);
  const nomi = voci.map(v => v.nome);
  verifica('tavolozza · prende le variabili di colore',
    ['--fondo', '--testo', '--accento', '--velo'].every(n => nomi.includes(n)),
    `trovati: ${nomi.join(', ')}`);
  verifica('tavolozza · lascia stare quello che non e un colore',
    !nomi.includes('--spesso'), `trovati: ${nomi.join(', ')}`);
  verifica('tavolozza · non inventa il valore di var(--altro)',
    !nomi.includes('--rimando'), `trovati: ${nomi.join(', ')}`);
  verifica('tavolozza · ignora i commenti',
    !voci.some(v => esadecimale(v.colore) === '#ff0000'), 'ha preso un colore da dentro un commento');
  verifica('tavolozza · prende anche i colori fuori dalle variabili',
    voci.some(v => esadecimale(v.colore) === '#663399'), 'rebeccapurple non e stato raccolto');

  const m = matrice(voci, 4.5);
  verifica('matrice · una coppia per ogni combinazione, senza ripetere',
    m.length === voci.length * (voci.length - 1) / 2,
    `attese ${voci.length * (voci.length - 1) / 2} coppie, ottenute ${m.length}`);

  console.log(`     ${voci.length} colori riconosciuti nel CSS di prova, ${m.length} coppie`);
}

/* ============================================================
   6 — Il tema di questa pagina, passato al proprio strumento

   Legge stile.css dal disco. Non e' una copia dei colori in una
   costante: se qualcuno cambia un valore nel foglio di stile e
   non guarda il contrasto, questa prova cade.
   ============================================================ */
console.log('\n  6. Il tema di Soglia contro il proprio strumento (AAA, non AA)\n');

const css = readFileSync(join(QUI, attese.tema.file), 'utf8');

function tavolozzaDelTema(nome) {
  const inizio = css.indexOf(`html[data-tema="${nome}"]`);
  if (inizio < 0) return null;
  const apre = css.indexOf('{', inizio);
  const chiude = css.indexOf('}', apre);
  const blocco = css.slice(apre + 1, chiude);
  const mappa = new Map();
  for (const m of blocco.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) {
    const c = leggiColore(m[2].trim());
    if (c.ok) mappa.set(m[1], c);
  }
  return mappa;
}

let minimoTesto = Infinity, minimoUi = Infinity, coppieTema = 0;
for (const nomeTema of attese.tema.temi) {
  const t = tavolozzaDelTema(nomeTema);
  verifica(`tema · il blocco «${nomeTema}» esiste in ${attese.tema.file}`, t && t.size > 0,
    'blocco non trovato: il foglio di stile e cambiato di struttura');
  if (!t) continue;

  const prendi = n => {
    const c = t.get(n);
    if (!c) verifica(`tema · ${nomeTema} · manca ${n}`, false, 'variabile non trovata');
    return c;
  };

  for (const nomeFondo of attese.tema.fondi) {
    const fondo = prendi(nomeFondo);
    if (!fondo) continue;

    for (const nomeTesto of attese.tema.testo) {
      const testo = prendi(nomeTesto);
      if (!testo) continue;
      const r = rapporto(a8bit(componi(testo, fondo)), fondo);
      coppieTema++;
      minimoTesto = Math.min(minimoTesto, r);
      verifica(`tema · ${nomeTema} · ${nomeTesto} su ${nomeFondo}`,
        r >= attese.tema.sogliaTesto,
        `${r.toFixed(2)}:1, sotto ${attese.tema.sogliaTesto}. ` +
        `Il colore piu vicino che passa: ${(correzione(testo, fondo, attese.tema.sogliaTesto).hex ?? '—')}`);
    }

    for (const nomeUi of attese.tema.nonTesto) {
      const ui = prendi(nomeUi);
      if (!ui) continue;
      const r = rapporto(a8bit(componi(ui, fondo)), fondo);
      coppieTema++;
      minimoUi = Math.min(minimoUi, r);
      verifica(`tema · ${nomeTema} · ${nomeUi} su ${nomeFondo} (non testuale)`,
        r >= attese.tema.sogliaNonTesto,
        `${r.toFixed(2)}:1, sotto ${attese.tema.sogliaNonTesto}`);
    }
  }

  for (const c of attese.tema.coppie) {
    const sopra = prendi(c.sopra), sotto = prendi(c.sotto);
    if (!sopra || !sotto) continue;
    const r = rapporto(a8bit(componi(sopra, sotto)), sotto);
    coppieTema++;
    minimoTesto = Math.min(minimoTesto, r);
    verifica(`tema · ${nomeTema} · ${c.sopra} su ${c.sotto}`, r >= c.soglia,
      `${r.toFixed(2)}:1, sotto ${c.soglia}`);
  }
}
console.log(`     ${coppieTema} coppie del tema verificate nei due temi`);
console.log(`     testo: minimo ${minimoTesto.toFixed(2)}:1 (soglia ${attese.tema.sogliaTesto})`);
console.log(`     bordi: minimo ${minimoUi.toFixed(2)}:1 (soglia ${attese.tema.sogliaNonTesto})`);

/* ============================================================
   Esito
   ============================================================ */
console.log(`\n  ${fatte - cadute} controlli superati su ${fatte}`);
if (cadute) {
  console.error(`\n  ${cadute} falliti:\n`);
  for (const g of guasti.slice(0, 12)) console.error(`    ${g}\n`);
  if (guasti.length > 12) console.error(`    ...e altri ${guasti.length - 12}.\n`);
  process.exit(1);
}
console.log('  Tutto a posto.\n');
