/* ============================================================
   Soglia — l'interfaccia

   Qui non c'e' nessun calcolo: sta tutto in contrasto.js, che e'
   lo stesso file che gira sotto Node nelle prove. Questo modulo
   legge i campi, chiede al motore e disegna la risposta.

   Ordine:  1 tema · 2 stato e collegamento · 3 la coppia
            4 scala e verdetti · 5 correzione · 6 tavolozza
   ============================================================ */
import {
  leggiColore, analizza, esadecimale, verdetto, correzione, rapporto,
  componi, a8bit, sogliaRichiesta, tronca, estraiTavolozza, matrice, inOklch
} from './contrasto.js';

const $ = s => document.querySelector(s);
const num = n => tronca(n, 2).toFixed(2).replace('.', ',');

/* ====================== 1 — TEMA =========================== */
const radice = document.documentElement;
$('#tema').addEventListener('click', () => {
  const nuovo = radice.getAttribute('data-tema') === 'scuro' ? 'chiaro' : 'scuro';
  radice.setAttribute('data-tema', nuovo);
  try { localStorage.setItem('soglia-tema', nuovo); } catch (e) {}
});

/* ====================== 2 — STATO E COLLEGAMENTO ===========

   La coppia sta nel frammento, non nella query: cosi' non viene
   inviata a nessun server nemmeno per sbaglio. Un colore di un
   progetto non ancora uscito e' un dato di chi lo sta facendo.
   ============================================================ */
const campi = { testo: $('#testo'), fondo: $('#fondo'), corpo: $('#corpo'), peso: $('#peso') };

function daFrammento() {
  const f = new URLSearchParams(location.hash.slice(1));
  if (f.has('t')) campi.testo.value = f.get('t');
  if (f.has('f')) campi.fondo.value = f.get('f');
  if (f.has('c') && [...campi.corpo.options].some(o => o.value === f.get('c'))) {
    campi.corpo.value = f.get('c');
  }
  if (f.has('p')) campi.peso.value = f.get('p') === '700' ? '700' : '400';
}

function nelFrammento() {
  const f = new URLSearchParams({
    t: campi.testo.value.trim(), f: campi.fondo.value.trim(),
    c: campi.corpo.value, p: campi.peso.value
  });
  history.replaceState(null, '', '#' + f.toString());
}

$('#collega').addEventListener('click', async e => {
  nelFrammento();
  const b = e.currentTarget;
  const prima = b.textContent;
  try {
    await navigator.clipboard.writeText(location.href);
    b.textContent = 'Copiato';
  } catch (err) {
    /* Senza permesso agli appunti il collegamento e' comunque
       nella barra dell'indirizzo: dirlo e' meglio che tacere. */
    b.textContent = 'È nella barra dell’indirizzo';
  }
  setTimeout(() => { b.textContent = prima; }, 1800);
});

/* ====================== 3 — LA COPPIA ====================== */
const scelte = { testo: $('#scelta-testo'), fondo: $('#scelta-fondo') };
const campioni = { testo: $('#campione-testo'), fondo: $('#campione-fondo') };
const errori = { testo: $('#errore-testo'), fondo: $('#errore-fondo') };

for (const dove of ['testo', 'fondo']) {
  campi[dove].addEventListener('input', disegna);
  scelte[dove].addEventListener('input', () => {
    campi[dove].value = scelte[dove].value;
    disegna();
  });
}
campi.corpo.addEventListener('change', disegna);
campi.peso.addEventListener('change', disegna);

$('#scambia').addEventListener('click', () => {
  const t = campi.testo.value;
  campi.testo.value = campi.fondo.value;
  campi.fondo.value = t;
  disegna();
});

/* ====================== 4 — SCALA E VERDETTI ===============

   La scala e' logaritmica perche' le soglie stanno tutte nel
   primo terzo: fra 3 e 7 succede tutto quello che conta, e fra
   12 e 21 non cambia niente. Su una scala lineare le tre tacche
   si accavallerebbero a sinistra.
   ============================================================ */
const MASSIMO = Math.log(21);
const posizione = r => Math.max(0, Math.min(100, Math.log(Math.max(1, r)) / MASSIMO * 100));

const TACCHE = [
  { v: 3, nome: 'Grande, bordi' },
  { v: 4.5, nome: 'Normale AA' },
  { v: 7, nome: 'Normale AAA' }
];

(function scalaFissa() {
  const barra = $('#barra'), etichette = $('#etichette');
  for (const t of TACCHE) {
    const tacca = document.createElement('div');
    tacca.className = 'scala__tacca';
    tacca.style.left = posizione(t.v) + '%';
    barra.appendChild(tacca);

    const e = document.createElement('div');
    e.className = 'scala__etichetta';
    e.style.left = posizione(t.v) + '%';
    /* La descrizione sta in uno span perche' sotto i 620 px le tre
       etichette si toccherebbero: li' resta solo il numero. */
    e.innerHTML = `<b>${String(t.v).replace('.', ',')}</b><span>${t.nome}</span>`;
    etichette.appendChild(e);
  }
})();

const RIGHE = [
  { cosa: 'Testo normale', nota: 'sotto 24 px, o sotto 18,66 px in grassetto', livello: 'AA', soglia: 4.5, grande: false },
  { cosa: 'Testo normale', nota: 'lo stesso, al livello alto', livello: 'AAA', soglia: 7, grande: false },
  { cosa: 'Testo grande', nota: 'da 24 px, oppure da 18,66 px in grassetto', livello: 'AA', soglia: 3, grande: true },
  { cosa: 'Testo grande', nota: 'lo stesso, al livello alto', livello: 'AAA', soglia: 4.5, grande: true },
  { cosa: 'Elementi non testuali', nota: 'bordi di campi, icone, tracciati di grafici (1.4.11)', livello: 'AA', soglia: 3, grande: null }
];

const SI = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m4 12.5 5.2 5.2L20 7"/></svg>';
const NO = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>';

/* ====================== IL DISEGNO ========================= */
function disegna() {
  const a = analizza(campi.testo.value, campi.fondo.value,
    parseFloat(campi.corpo.value), parseInt(campi.peso.value, 10));

  const lettoTesto = leggiColore(campi.testo.value);
  const lettoFondo = leggiColore(campi.fondo.value);
  errori.testo.textContent = lettoTesto.ok ? '' : lettoTesto.motivo;
  errori.fondo.textContent = lettoFondo.ok ? '' : lettoFondo.motivo;
  campi.testo.setAttribute('aria-invalid', String(!lettoTesto.ok));
  campi.fondo.setAttribute('aria-invalid', String(!lettoFondo.ok));

  /* Con un campo non leggibile si tiene a schermo l'ultimo esito
     valido invece di azzerare tutto: chi sta scrivendo «#ab» sta
     per scrivere «#abc», e far lampeggiare la pagina a ogni
     tasto e' peggio che aspettare. */
  if (!a.ok) return;

  for (const dove of ['testo', 'fondo']) {
    const c = dove === 'testo' ? a.testo : a.fondo;
    campioni[dove].style.background =
      `rgba(${Math.round(c.r)},${Math.round(c.g)},${Math.round(c.b)},${c.a})`;
    const opaco = esadecimale(dove === 'testo' ? a.testoEffettivo : a.fondoEffettivo);
    if (scelte[dove].value !== opaco) scelte[dove].value = opaco;
  }

  const sfondo = esadecimale(a.fondoEffettivo);
  const sopra = esadecimale(a.testoEffettivo);
  $('#carta').style.background = sfondo;
  $('#carta').style.color = sopra;
  $('#provino-riga').style.fontSize = campi.corpo.value + 'px';
  $('#provino-riga').style.fontWeight = campi.peso.value;
  $('#provino-nota').textContent = `${sopra} su ${sfondo}`;

  $('#nota-composizione').textContent = a.composto
    ? `Composito: ${sopra} è quello che si vede davvero, il trasparente è già posato sul fondo.`
    : '';

  $('#numero').innerHTML = `${num(a.rapporto)}<span>:1</span>`;

  const v = a.verdetto;
  const corpo = campi.corpo.value.replace('.', ',');
  const peso = campi.peso.value === '700' ? 'in grassetto' : 'normale';
  const contesto = `A ${corpo} px ${peso} vale la soglia del ${v.grande ? 'testo grande' : 'testo normale'}: `
    + (v.aaa ? 'passa AA e AAA.'
      : v.aa ? `passa AA, non AAA (servirebbe ${String(v.soglia.aaa).replace('.', ',')}).`
        : `non passa AA (servirebbe ${String(v.soglia.aa).replace('.', ',')}).`);
  $('#dove').textContent = contesto;
  $('#nota-grande').textContent = v.grande
    ? 'Con questo corpo la norma lo considera testo grande: la soglia scende.'
    : 'Con questo corpo vale la soglia piena.';

  $('#pieno').style.width = posizione(a.rapporto) + '%';

  $('#verdetti').innerHTML = RIGHE.map(r => {
    const passa = a.rapporto >= r.soglia;
    const tuo = r.grande === null ? false : r.grande === v.grande;
    return `<div class="verdetto"${tuo ? ' aria-current="true"' : ''}>
      <div class="verdetto__cosa">
        <b>${r.cosa} · ${r.livello}${tuo ? ' &nbsp;<span>— il tuo testo</span>' : ''}</b>
        <span>${r.nota}</span>
      </div>
      <span class="segno segno--${passa ? 'si' : 'no'}">${passa ? SI : NO}${passa ? 'Passa' : 'Non passa'}</span>
      <span class="verdetto__soglia">${String(r.soglia).replace('.', ',')}:1</span>
    </div>`;
  }).join('');

  correzioni(a);
  nelFrammento();
}

/* ====================== 5 — CORREZIONE ===================== */
function correzioni(a) {
  const box = $('#correzione'), lista = $('#proposte');
  const corpo = parseFloat(campi.corpo.value), peso = parseInt(campi.peso.value, 10);

  const mancanti = [
    { nome: 'AA', soglia: sogliaRichiesta('aa', corpo, peso) },
    { nome: 'AAA', soglia: sogliaRichiesta('aaa', corpo, peso) }
  ].filter(m => a.rapporto < m.soglia);

  if (!mancanti.length) {
    box.hidden = true;
    return;
  }
  box.hidden = false;
  $('#correzione-come').textContent = 'Solo luminosità, tinta invariata';

  lista.innerHTML = mancanti.map(m => {
    const c = correzione(a.testo, a.fondo, m.soglia);
    if (c.ok) {
      const punti = Math.round(Math.abs(c.deltaL) * 100);
      return riga(c.hex,
        `${m.nome} · ${String(m.soglia).replace('.', ',')}:1`,
        `${c.verso} di ${punti} punt${punti === 1 ? 'o' : 'i'} di luminosità · ora ${num(c.rapporto)}:1`,
        'testo');
    }
    /* Se il testo non basta, si prova il fondo: e' l'altra meta'
       della coppia, e spesso e' quella giusta da toccare. */
    const f = correzione(a.fondo, a.testo, m.soglia);
    if (f.ok) {
      const punti = Math.round(Math.abs(f.deltaL) * 100);
      return riga(f.hex,
        `${m.nome} · ${String(m.soglia).replace('.', ',')}:1 — cambiando il fondo`,
        `nessun colore di testo ci arriva; il fondo ${f.verso} di ${punti} punti sì · ${num(f.rapporto)}:1`,
        'fondo');
    }
    /* Ne il testo ne il fondo, da soli, ci arrivano: e' il caso
       in cui l'unica risposta utile e' che la coppia va ripensata,
       non che manca un colore. */
    return `<p class="avviso">${c.motivo} Non basta cambiare uno dei due colori:
      a ${String(m.soglia).replace('.', ',')}:1 questa coppia non ci arriva.</p>`;
  }).join('');

  for (const b of lista.querySelectorAll('button')) {
    b.addEventListener('click', () => {
      campi[b.dataset.dove].value = b.dataset.hex;
      disegna();
    });
  }
}

const riga = (hex, titolo, come, dove) => `
  <div class="proposta">
    <span class="proposta__campione" style="background:${hex}"></span>
    <span>
      <span class="proposta__hex">${hex}</span>
      <span class="targhetta" style="margin-left:8px">${titolo}</span>
      <span class="proposta__come" style="display:block">${come}</span>
    </span>
    <button type="button" data-hex="${hex}" data-dove="${dove}">Usa</button>
  </div>`;

/* ====================== 6 — TAVOLOZZA ======================

   Il limite di venti colori non e' pigrizia: venti colori sono
   gia' 190 coppie, e una tabella piu' larga di cosi' non si
   legge piu' — diventa un tappeto di numeri in cui l'unico
   rosso che conta si perde.
   ============================================================ */
const MASSIMO_MATRICE = 20;

const ESEMPIO = `:root {
  /* Una tavolozza verosimile, con due errori dentro. */
  --fondo:      #ffffff;
  --carta:      #f4f4f6;
  --testo:      #2b2f36;
  --secondario: #8b929c;     /* grigio da segnaposto: non regge il testo */
  --accento:    #2e3ea8;
  --successo:   #1f9d55;
  --errore:     #d13b3b;
  --bordo:      #e2e4e9;
}`;

$('#esempio').addEventListener('click', () => {
  $('#incolla').value = ESEMPIO;
  tavolozza();
});
$('#svuota').addEventListener('click', () => {
  $('#incolla').value = '';
  tavolozza();
});
$('#incolla').addEventListener('input', tavolozza);
$('#soglia-matrice').addEventListener('change', tavolozza);

function tavolozza() {
  const testo = $('#incolla').value;
  const griglia = $('#griglia'), conto = $('#conto'), legenda = $('#legenda');
  const voci = estraiTavolozza(testo, MASSIMO_MATRICE);
  const soglia = parseFloat($('#soglia-matrice').value);

  if (voci.length < 2) {
    griglia.innerHTML = '';
    legenda.textContent = '';
    conto.textContent = voci.length === 1 ? 'Un colore solo: ce ne vogliono due.' : '';
    return;
  }

  const coppie = matrice(voci, soglia);
  const cadute = coppie.filter(c => !c.passa).length;
  conto.textContent = `${voci.length} colori · ${coppie.length} coppie · ${cadute} sotto ${String(soglia).replace('.', ',')}:1`;

  const nomi = voci.map((v, i) =>
    `<th scope="col"><span class="griglia__intestazione"><span class="griglia__punto" style="background:${esadecimale(v.colore)}"></span>${etichetta(v)}</span></th>`);

  const righe = voci.map((v, i) => {
    const celle = voci.map((w, j) => {
      /* La diagonale e' un colore contro se stesso: sempre 1:1, e
         non e' una coppia. Ci andava un trattino, ma un trattino
         e' testo, e a 12 px in grigio da 4,05:1 — sotto la soglia,
         su una pagina che promette AAA. Ora e' un tratteggio, cioe'
         decorazione vera, e il significato resta per chi legge con
         uno screen reader. L'ha trovato l'audit di questa pagina
         fatto con questo motore. */
      if (i === j) return '<td class="cella-diagonale"><span class="nascosto">stesso colore</span></td>';
      const c = coppie.find(x => (x.i === Math.min(i, j) && x.j === Math.max(i, j)));
      const cl = c.passa ? 'cella--si' : 'cella--no';
      return `<td><button type="button" class="cella ${cl}" data-t="${v.testo}" data-f="${w.testo}"
        title="${etichetta(v)} su ${etichetta(w)}${c.composto ? ', composito' : ''}">${num(c.rapporto)}</button></td>`;
    }).join('');
    return `<tr><th scope="row"><span class="griglia__intestazione"><span class="griglia__punto" style="background:${esadecimale(v.colore)}"></span>${etichetta(v)}</span></th>${celle}</tr>`;
  });

  griglia.innerHTML = `<table>
    <caption class="nascosto">Rapporto di contrasto fra ogni coppia di colori della tavolozza</caption>
    <thead><tr><th></th>${nomi.join('')}</tr></thead>
    <tbody>${righe.join('')}</tbody></table>`;

  legenda.innerHTML = `<span class="segno segno--si">${SI}Sopra la soglia</span>`
    + `<span class="segno segno--no">${NO}Sotto la soglia</span>`
    + `<span>Un clic su un numero porta la coppia qui sopra.</span>`
    + (estraiTavolozza(testo, 999).length > MASSIMO_MATRICE
      ? `<span>Solo i primi ${MASSIMO_MATRICE} colori: oltre, la tabella non si legge più.</span>` : '');

  for (const b of griglia.querySelectorAll('.cella[data-t]')) {
    b.addEventListener('click', () => {
      campi.testo.value = b.dataset.t;
      campi.fondo.value = b.dataset.f;
      disegna();
      $('#numero').scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
  }
}

const etichetta = v => (v.nome.startsWith('--') ? v.nome.slice(2) : v.nome);

/* ====================== AVVIO ============================== */
daFrammento();
disegna();
tavolozza();
window.__sogliaPronta = true;
