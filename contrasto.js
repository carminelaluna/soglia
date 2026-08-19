/* ============================================================
   Soglia — il motore

   Un file solo, usato da Node durante le prove e dal browser a
   ogni tasto premuto. Se la logica fosse scritta due volte le
   due versioni divergerebbero senza che niente fallisca:
   cambierebbe solo il numero mostrato, che e' il modo peggiore
   di sbagliare.

   Contiene, nell'ordine:

     1. lettura dei colori     — hex, rgb, hsl, oklch, oklab, nomi
     2. luminanza e rapporto   — la formula WCAG 2.x, e basta
     3. composizione           — il trasparente sopra il suo fondo
     4. OKLab / OKLCh          — serve alla correzione, non ai conti
     5. verdetti               — la soglia dipende da corpo e peso
     6. correzione             — il colore piu' vicino che passa
     7. tavolozza              — estrarre i colori da un CSS

   Il rapporto di contrasto e' definito su sRGB a 8 bit. Percio'
   ogni colore proposto viene arrotondato a 8 bit PRIMA di essere
   misurato: quello che si copia e' un esadecimale, e deve passare
   da esadecimale. Un suggerimento che passa solo in virgola
   mobile e' un suggerimento sbagliato.
   ============================================================ */

/* ============================================================
   1 — LETTURA DEI COLORI

   Un colore e' { r, g, b, a }: canali 0-255 in virgola mobile,
   alfa 0-1. I canali restano in virgola mobile perche' oklch()
   non cade sulla griglia a 8 bit; si arrotonda solo dove serve.
   ============================================================ */

/* I 148 nomi CSS, piu' `transparent`. Tabella compatta di
   proposito: in colonna occuperebbe tre schermate e nessuno la
   leggerebbe comunque. */
const NOMI = (
  'aliceblue f0f8ff antiquewhite faebd7 aqua 00ffff aquamarine 7fffd4 azure f0ffff ' +
  'beige f5f5dc bisque ffe4c4 black 000000 blanchedalmond ffebcd blue 0000ff ' +
  'blueviolet 8a2be2 brown a52a2a burlywood deb887 cadetblue 5f9ea0 chartreuse 7fff00 ' +
  'chocolate d2691e coral ff7f50 cornflowerblue 6495ed cornsilk fff8dc crimson dc143c ' +
  'cyan 00ffff darkblue 00008b darkcyan 008b8b darkgoldenrod b8860b darkgray a9a9a9 ' +
  'darkgreen 006400 darkgrey a9a9a9 darkkhaki bdb76b darkmagenta 8b008b ' +
  'darkolivegreen 556b2f darkorange ff8c00 darkorchid 9932cc darkred 8b0000 ' +
  'darksalmon e9967a darkseagreen 8fbc8f darkslateblue 483d8b darkslategray 2f4f4f ' +
  'darkslategrey 2f4f4f darkturquoise 00ced1 darkviolet 9400d3 deeppink ff1493 ' +
  'deepskyblue 00bfff dimgray 696969 dimgrey 696969 dodgerblue 1e90ff firebrick b22222 ' +
  'floralwhite fffaf0 forestgreen 228b22 fuchsia ff00ff gainsboro dcdcdc ghostwhite f8f8ff ' +
  'gold ffd700 goldenrod daa520 gray 808080 green 008000 greenyellow adff2f grey 808080 ' +
  'honeydew f0fff0 hotpink ff69b4 indianred cd5c5c indigo 4b0082 ivory fffff0 khaki f0e68c ' +
  'lavender e6e6fa lavenderblush fff0f5 lawngreen 7cfc00 lemonchiffon fffacd ' +
  'lightblue add8e6 lightcoral f08080 lightcyan e0ffff lightgoldenrodyellow fafad2 ' +
  'lightgray d3d3d3 lightgreen 90ee90 lightgrey d3d3d3 lightpink ffb6c1 lightsalmon ffa07a ' +
  'lightseagreen 20b2aa lightskyblue 87cefa lightslategray 778899 lightslategrey 778899 ' +
  'lightsteelblue b0c4de lightyellow ffffe0 lime 00ff00 limegreen 32cd32 linen faf0e6 ' +
  'magenta ff00ff maroon 800000 mediumaquamarine 66cdaa mediumblue 0000cd ' +
  'mediumorchid ba55d3 mediumpurple 9370db mediumseagreen 3cb371 mediumslateblue 7b68ee ' +
  'mediumspringgreen 00fa9a mediumturquoise 48d1cc mediumvioletred c71585 ' +
  'midnightblue 191970 mintcream f5fffa mistyrose ffe4e1 moccasin ffe4b5 ' +
  'navajowhite ffdead navy 000080 oldlace fdf5e6 olive 808000 olivedrab 6b8e23 ' +
  'orange ffa500 orangered ff4500 orchid da70d6 palegoldenrod eee8aa palegreen 98fb98 ' +
  'paleturquoise afeeee palevioletred db7093 papayawhip ffefd5 peachpuff ffdab9 ' +
  'peru cd853f pink ffc0cb plum dda0dd powderblue b0e0e6 purple 800080 ' +
  'rebeccapurple 663399 red ff0000 rosybrown bc8f8f royalblue 4169e1 saddlebrown 8b4513 ' +
  'salmon fa8072 sandybrown f4a460 seagreen 2e8b57 seashell fff5ee sienna a0522d ' +
  'silver c0c0c0 skyblue 87ceeb slateblue 6a5acd slategray 708090 slategrey 708090 ' +
  'snow fffafa springgreen 00ff7f steelblue 4682b4 tan d2b48c teal 008080 ' +
  'thistle d8bfd8 tomato ff6347 turquoise 40e0d0 violet ee82ee wheat f5deb3 ' +
  'white ffffff whitesmoke f5f5f5 yellow ffff00 yellowgreen 9acd32'
).split(' ');

export const NOMI_COLORE = (() => {
  const m = new Map();
  for (let i = 0; i < NOMI.length; i += 2) m.set(NOMI[i], NOMI[i + 1]);
  return m;
})();

const limita = (v, min, max) => (v < min ? min : v > max ? max : v);
const numero = t => {
  const v = parseFloat(t);
  return Number.isFinite(v) ? v : null;
};

/* Un canale scritto come numero (0-255) o come percentuale. */
function canale(t) {
  const v = numero(t);
  if (v === null) return null;
  return t.trim().endsWith('%') ? limita(v * 255 / 100, 0, 255) : limita(v, 0, 255);
}

/* L'alfa: 0-1 oppure percentuale. Assente vuol dire opaco. */
function alfa(t) {
  if (t === undefined || t === null || t === '') return 1;
  const v = numero(t);
  if (v === null) return null;
  return limita(t.trim().endsWith('%') ? v / 100 : v, 0, 1);
}

/* L'angolo di tinta: gradi, ma anche turn, rad e grad sono CSS
   validi e capitano copiando da un generatore di tavolozze. */
function angolo(t) {
  const v = numero(t);
  if (v === null) return null;
  const u = t.trim().toLowerCase();
  if (u.endsWith('turn')) return v * 360;
  if (u.endsWith('rad')) return v * 180 / Math.PI;
  if (u.endsWith('grad')) return v * 0.9;
  return v;
}

/* rgb(0 0 0 / 50%) e rgb(0, 0, 0, .5) sono la stessa cosa: la
   virgola e' la sintassi vecchia, la barra quella nuova. Le
   accetto entrambe perche' un CSS vero contiene entrambe. */
function argomenti(dentro) {
  const [testa, coda] = dentro.split('/');
  const parti = testa.trim().split(/[\s,]+/).filter(Boolean);
  let a = coda === undefined ? undefined : coda.trim();
  if (a === undefined && parti.length === 4) a = parti.pop();
  return { parti, a };
}

/**
 * Legge un colore CSS. Torna { ok, r, g, b, a, formato } oppure
 * { ok: false, motivo } — mai un'eccezione: chi scrive nel campo
 * passa per forza da stati incompleti come `#ab`, e un motivo
 * scritto vale piu' di un campo che diventa rosso.
 */
export function leggiColore(testo) {
  if (typeof testo !== 'string') return { ok: false, motivo: 'Non è testo.' };
  const t = testo.trim().toLowerCase();
  if (!t) return { ok: false, motivo: 'Vuoto.' };

  if (t === 'transparent') return { ok: true, r: 0, g: 0, b: 0, a: 0, formato: 'nome' };
  if (NOMI_COLORE.has(t)) {
    const h = NOMI_COLORE.get(t);
    return {
      ok: true, formato: 'nome',
      r: parseInt(h.slice(0, 2), 16),
      g: parseInt(h.slice(2, 4), 16),
      b: parseInt(h.slice(4, 6), 16),
      a: 1
    };
  }

  if (t[0] === '#') {
    const h = t.slice(1);
    if (!/^[0-9a-f]+$/.test(h)) return { ok: false, motivo: 'L’esadecimale ammette solo 0-9 e a-f.' };
    const doppio = n => parseInt(n + n, 16);
    if (h.length === 3 || h.length === 4) {
      return {
        ok: true, formato: 'hex',
        r: doppio(h[0]), g: doppio(h[1]), b: doppio(h[2]),
        a: h.length === 4 ? doppio(h[3]) / 255 : 1
      };
    }
    if (h.length === 6 || h.length === 8) {
      return {
        ok: true, formato: 'hex',
        r: parseInt(h.slice(0, 2), 16),
        g: parseInt(h.slice(2, 4), 16),
        b: parseInt(h.slice(4, 6), 16),
        a: h.length === 8 ? parseInt(h.slice(6, 8), 16) / 255 : 1
      };
    }
    return { ok: false, motivo: 'Un esadecimale ha 3, 4, 6 o 8 cifre.' };
  }

  const f = t.match(/^([a-z]+)\((.*)\)$/s);
  if (!f) return { ok: false, motivo: 'Non è un colore CSS che sappia leggere.' };
  const nome = f[1];
  const { parti, a: at } = argomenti(f[2]);
  const al = alfa(at);
  if (al === null) return { ok: false, motivo: 'Alfa non valida.' };

  if (nome === 'rgb' || nome === 'rgba') {
    if (parti.length < 3) return { ok: false, motivo: 'rgb() vuole tre canali.' };
    const [r, g, b] = parti.map(canale);
    if (r === null || g === null || b === null) return { ok: false, motivo: 'Canali non validi.' };
    return { ok: true, r, g, b, a: al, formato: 'rgb' };
  }

  if (nome === 'hsl' || nome === 'hsla') {
    if (parti.length < 3) return { ok: false, motivo: 'hsl() vuole tinta, saturazione e luminosità.' };
    const h = angolo(parti[0]), s = numero(parti[1]), l = numero(parti[2]);
    if (h === null || s === null || l === null) return { ok: false, motivo: 'Valori hsl non validi.' };
    const c = daHsl(h, limita(s, 0, 100) / 100, limita(l, 0, 100) / 100);
    return { ok: true, ...c, a: al, formato: 'hsl' };
  }

  if (nome === 'oklch' || nome === 'oklab') {
    if (parti.length < 3) return { ok: false, motivo: `${nome}() vuole tre valori.` };
    let L = numero(parti[0]);
    if (L === null) return { ok: false, motivo: 'Luminosità non valida.' };
    if (parti[0].trim().endsWith('%')) L /= 100;
    L = limita(L, 0, 1);
    let x = numero(parti[1]), y;
    if (x === null) return { ok: false, motivo: 'Valori non validi.' };
    /* In oklch la percentuale della croma e' riferita a 0,4;
       in oklab quella degli assi a 0,4 con segno. */
    if (parti[1].trim().endsWith('%')) x = x * 0.4 / 100;
    if (nome === 'oklch') {
      y = angolo(parti[2]);
      if (y === null) return { ok: false, motivo: 'Tinta non valida.' };
      const c = daOklch({ L, C: Math.max(0, x), h: y });
      return { ok: true, ...c, a: al, formato: 'oklch' };
    }
    y = numero(parti[2]);
    if (y === null) return { ok: false, motivo: 'Valori non validi.' };
    if (parti[2].trim().endsWith('%')) y = y * 0.4 / 100;
    const c = daOklab({ L, a: x, b: y });
    return { ok: true, ...c, a: al, formato: 'oklab' };
  }

  return { ok: false, motivo: `«${nome}()» non è fra i formati letti.` };
}

/* hsl -> rgb, la conversione di sempre. */
function daHsl(h, s, l) {
  const k = n => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = n => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return { r: f(0) * 255, g: f(8) * 255, b: f(4) * 255 };
}

/** Arrotonda a 8 bit: la griglia su cui il rapporto e' definito. */
export const a8bit = c => ({
  r: Math.round(limita(c.r, 0, 255)),
  g: Math.round(limita(c.g, 0, 255)),
  b: Math.round(limita(c.b, 0, 255)),
  a: c.a === undefined ? 1 : c.a
});

/** Esadecimale a sei cifre (otto se c'e' trasparenza). */
export function esadecimale(c, conAlfa = false) {
  const q = a8bit(c);
  const d = n => n.toString(16).padStart(2, '0');
  const base = '#' + d(q.r) + d(q.g) + d(q.b);
  if (!conAlfa || q.a >= 1) return base;
  return base + d(Math.round(limita(q.a, 0, 1) * 255));
}

/* ============================================================
   2 — LUMINANZA E RAPPORTO

   WCAG 2.x, per intero:

     canale/255, poi  c/12,92  se <= 0,04045
                      ((c+0,055)/1,055)^2,4  altrimenti
     L = 0,2126 R + 0,7152 G + 0,0722 B
     rapporto = (L1 + 0,05) / (L2 + 0,05)

   Lo 0,05 e' la luce ambientale riflessa dallo schermo spento:
   e' il motivo per cui il rapporto massimo e' 21 e non infinito.
   ============================================================ */

const lineare = v => {
  const c = v / 255;
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
};

/** Luminanza relativa WCAG. L'alfa non entra: componila prima. */
export function luminanza(c) {
  const q = a8bit(c);
  return 0.2126 * lineare(q.r) + 0.7152 * lineare(q.g) + 0.0722 * lineare(q.b);
}

/** Rapporto di contrasto fra due colori opachi. Da 1 a 21. */
export function rapporto(c1, c2) {
  const a = luminanza(c1), b = luminanza(c2);
  const chiaro = Math.max(a, b), scuro = Math.min(a, b);
  return (chiaro + 0.05) / (scuro + 0.05);
}

/* Il rapporto si mostra troncato, non arrotondato: 4,497 scritto
   come 4,5 accanto a una spunta verde e' una bugia da un decimo,
   e la soglia e' esattamente li'. */
export const tronca = (n, cifre = 2) => {
  const f = Math.pow(10, cifre);
  return Math.floor(n * f) / f;
};

/* ============================================================
   3 — COMPOSIZIONE

   Il colore trasparente non ha un contrasto suo: ha quello del
   colore che risulta una volta posato sul suo fondo. E' l'errore
   che fanno quasi tutti gli strumenti a due campi — accettano
   rgba(0,0,0,.6) e lo misurano come se fosse nero.
   ============================================================ */

/** `sopra` steso su `sotto`, source-over. Il risultato e' opaco
    se lo e' il fondo. */
export function componi(sopra, sotto) {
  const as = sopra.a === undefined ? 1 : sopra.a;
  const ab = sotto.a === undefined ? 1 : sotto.a;
  const a = as + ab * (1 - as);
  if (a === 0) return { r: 0, g: 0, b: 0, a: 0 };
  const m = ch => (sopra[ch] * as + sotto[ch] * ab * (1 - as)) / a;
  return { r: m('r'), g: m('g'), b: m('b'), a };
}

/* ============================================================
   4 — OKLab e OKLCh

   Non servono al rapporto: servono a correggerlo. Muovere un
   colore in RGB per farlo passare lo sporca di tinta — un rosso
   schiarito diventa rosa. In OKLCh la luminosita' e' un asse suo:
   si muove quella e la tinta resta dov'era.

   Matrici di Bjorn Ottosson.
   ============================================================ */

const cbrt = Math.cbrt;

export function inOklab(c) {
  const r = lineare(c.r), g = lineare(c.g), b = lineare(c.b);
  const l = cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return {
    L: 0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s,
    a: 1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s,
    b: 0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s
  };
}

export function inOklch(c) {
  const o = inOklab(c);
  const C = Math.sqrt(o.a * o.a + o.b * o.b);
  let h = Math.atan2(o.b, o.a) * 180 / Math.PI;
  if (h < 0) h += 360;
  /* Sotto la soglia di croma la tinta e' rumore numerico: un
     grigio non ha tinta, e fingere che ne abbia una fa ruotare
     il suggerimento su un colore a caso. */
  return { L: o.L, C, h: C < 1e-6 ? 0 : h };
}

const daLineare = v => {
  const c = v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055;
  return c * 255;
};

/* Senza limiti: serve a sapere SE il colore sta nel gamut. */
function oklabCrudo({ L, a, b }) {
  const l_ = L + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = L - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = L - 0.0894841775 * a - 1.2914855480 * b;
  const l = l_ * l_ * l_, m = m_ * m_ * m_, s = s_ * s_ * s_;
  return {
    r: daLineare(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
    g: daLineare(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
    b: daLineare(-0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s)
  };
}

const dentroGamut = c =>
  c.r >= -0.5 && c.r <= 255.5 && c.g >= -0.5 && c.g <= 255.5 && c.b >= -0.5 && c.b <= 255.5;

export function daOklab(o) {
  const c = oklabCrudo(o);
  return { r: limita(c.r, 0, 255), g: limita(c.g, 0, 255), b: limita(c.b, 0, 255) };
}

/**
 * OKLCh -> sRGB. Fuori dal gamut si abbassa la croma tenendo
 * ferme luminosita' e tinta, come fa CSS Color 4: tagliare i
 * canali e basta sposta anche la tinta, ed e' esattamente la
 * cosa che qui non si vuole.
 */
export function daOklch({ L, C, h }) {
  const r = h * Math.PI / 180;
  const cerca = c => oklabCrudo({ L, a: Math.cos(r) * c, b: Math.sin(r) * c });
  let fuori = cerca(C);
  if (dentroGamut(fuori)) {
    return { r: limita(fuori.r, 0, 255), g: limita(fuori.g, 0, 255), b: limita(fuori.b, 0, 255) };
  }
  let basso = 0, alto = C;
  for (let i = 0; i < 20; i++) {
    const mezzo = (basso + alto) / 2;
    if (dentroGamut(cerca(mezzo))) basso = mezzo; else alto = mezzo;
  }
  const c = cerca(basso);
  return { r: limita(c.r, 0, 255), g: limita(c.g, 0, 255), b: limita(c.b, 0, 255) };
}

/* ============================================================
   5 — VERDETTI

   Il rapporto non e' il verdetto. La stessa coppia di colori
   passa o non passa a seconda del corpo e del peso del testo, ed
   e' il punto che gli strumenti a un numero solo non dicono.

   WCAG 2.1 chiama «grande» il testo da 18 pt (24 px) in su,
   oppure da 14 pt (18,66 px) se e' in grassetto.

     testo normale   AA 4,5   AAA 7
     testo grande    AA 3     AAA 4,5
     elementi non testuali (1.4.11)   3, e non esiste un AAA
   ============================================================ */

export const CORPO_GRANDE = 24;
export const CORPO_GRANDE_GRASSETTO = 18.66;

export const grande = (corpo, peso) =>
  corpo >= CORPO_GRANDE || (peso >= 700 && corpo >= CORPO_GRANDE_GRASSETTO);

/**
 * Verdetto completo per un rapporto. `corpo` in px, `peso` come
 * in CSS (400 normale, 700 grassetto).
 */
export function verdetto(r, corpo = 16, peso = 400) {
  const g = grande(corpo, peso);
  const soglia = { aa: g ? 3 : 4.5, aaa: g ? 4.5 : 7, nonTesto: 3 };
  return {
    rapporto: r,
    grande: g,
    soglia,
    aa: r >= soglia.aa,
    aaa: r >= soglia.aaa,
    nonTesto: r >= soglia.nonTesto,
    /* Il testo piu' piccolo che questo rapporto regge in AA:
       serve a rispondere alla domanda vera, che non e' «passo?»
       ma «da che corpo in su passo?». */
    corpoMinimoAA: r >= 4.5 ? 0 : r >= 3 ? CORPO_GRANDE : null,
    corpoMinimoAAGrassetto: r >= 4.5 ? 0 : r >= 3 ? CORPO_GRANDE_GRASSETTO : null
  };
}

/** Quanto serve per il livello chiesto: 'aa' | 'aaa' | 'nonTesto'. */
export function sogliaRichiesta(livello, corpo = 16, peso = 400) {
  if (livello === 'nonTesto') return 3;
  const g = grande(corpo, peso);
  if (livello === 'aaa') return g ? 4.5 : 7;
  return g ? 3 : 4.5;
}

/* ============================================================
   6 — CORREZIONE

   La domanda utile non e' «passa?» ma «e allora quale colore
   metto?». La risposta e': lo stesso colore, spostato in
   luminosita' del minimo indispensabile.

   Niente ricerca binaria e nessuna ipotesi di monotonia. Si
   prova tutta la scala di luminosita' OKLCh a passi di 0,001 —
   1001 colori — tenendo ferme tinta e croma, si arrotonda ogni
   candidato a 8 bit, si misura, e fra quelli che passano si
   tiene il piu' vicino all'originale. E' esatto sulla griglia,
   costa un millesimo di secondo, e si spiega in una riga.

   La croma viene abbassata dove il gamut non la regge (lo fa
   daOklch): a luminosita' estreme un colore saturo non esiste,
   e insistere darebbe un suggerimento che il browser non sa
   mostrare.
   ============================================================ */

export const PASSO_L = 0.001;

/**
 * Il colore piu' vicino a `testo` che, sul fondo dato, raggiunge
 * la soglia. Torna { ok, colore, hex, rapporto, verso, deltaL }.
 * Se nemmeno il nero o il bianco bastano, ok e' falso e il
 * motivo lo dice: e' il caso di un fondo a meta' scala, dove la
 * soglia richiesta non e' raggiungibile da nessun colore.
 */
export function correzione(testo, fondo, soglia = 4.5) {
  const sfondo = a8bit(componi(fondo, { r: 255, g: 255, b: 255, a: 1 }));
  const sopra = a8bit(componi(testo, sfondo));
  const partenza = inOklch(sopra);

  if (rapporto(sopra, sfondo) >= soglia) {
    return {
      ok: true, gia: true, colore: sopra, hex: esadecimale(sopra),
      rapporto: rapporto(sopra, sfondo), verso: 'fermo', deltaL: 0
    };
  }

  let scelto = null, distanza = Infinity;
  for (let i = 0; i <= 1000; i++) {
    const L = i * PASSO_L;
    const c = a8bit(daOklch({ L, C: partenza.C, h: partenza.h }));
    if (rapporto(c, sfondo) < soglia) continue;
    const d = Math.abs(L - partenza.L);
    if (d < distanza) { distanza = d; scelto = { L, colore: c }; }
  }

  if (!scelto) {
    /* Succede sul serio: su un fondo grigio medio nemmeno il nero
       puro arriva a 7:1. Il motivo dice il fatto e si ferma li':
       che cosa convenga cambiare lo decide chi chiama, perche' da
       qui non si sa se l'altro colore sia libero di muoversi. */
    const nero = rapporto({ r: 0, g: 0, b: 0 }, sfondo);
    const bianco = rapporto({ r: 255, g: 255, b: 255 }, sfondo);
    return {
      ok: false,
      motivo: `Su questo fondo il massimo possibile è ${tronca(Math.max(nero, bianco), 2)
        .toFixed(2).replace('.', ',')}:1, e lo danno il nero o il bianco.`,
      massimo: Math.max(nero, bianco)
    };
  }

  const arrivo = inOklch(scelto.colore);
  return {
    ok: true, gia: false,
    colore: scelto.colore,
    hex: esadecimale(scelto.colore),
    rapporto: rapporto(scelto.colore, sfondo),
    verso: scelto.L < partenza.L ? 'scurito' : 'schiarito',
    deltaL: scelto.L - partenza.L,
    /* La luminosita' scelta sulla griglia, non quella riletta dal
       colore arrotondato: servono a chi vuole verificare che sia
       davvero la piu' vicina, e le due non coincidono per via
       dell'arrotondamento a 8 bit. */
    L: scelto.L, Lpartenza: partenza.L,
    tintaPrima: partenza.h, tintaDopo: arrivo.h,
    cromaPrima: partenza.C, cromaDopo: arrivo.C
  };
}

/**
 * L'analisi completa di una coppia: quello che serve alla pagina
 * in una chiamata sola.
 */
export function analizza(testoColore, fondoColore, corpo = 16, peso = 400) {
  const t = leggiColore(testoColore);
  const f = leggiColore(fondoColore);
  if (!t.ok) return { ok: false, dove: 'testo', motivo: t.motivo };
  if (!f.ok) return { ok: false, dove: 'fondo', motivo: f.motivo };

  /* Il fondo trasparente si posa sul bianco: e' quello che c'e'
     sotto nel 99 % delle pagine, e fingere il nero darebbe un
     numero peggiore del vero. Il caso e' comunque dichiarato. */
  const sfondo = a8bit(componi(f, { r: 255, g: 255, b: 255, a: 1 }));
  const sopra = a8bit(componi(t, sfondo));
  const r = rapporto(sopra, sfondo);

  return {
    ok: true,
    testo: t, fondo: f,
    testoEffettivo: sopra, fondoEffettivo: sfondo,
    composto: t.a < 1 || f.a < 1,
    rapporto: r,
    verdetto: verdetto(r, corpo, peso)
  };
}

/* ============================================================
   7 — TAVOLOZZA

   Il motivo per cui questo progetto esiste. Il controllo di una
   coppia lo fanno in venti; il lavoro vero e' un tema intero, e
   li' le coppie sono n×n. Su cinque siti le ho rincorse a mano,
   una alla volta, e ogni volta che ne aggiungevo una il conto
   diventava falso.
   ============================================================ */

const LETTERALE = new RegExp(
  '#[0-9a-fA-F]{3,8}\\b' +
  '|(?:rgba?|hsla?|oklch|oklab)\\([^)]*\\)' +
  '|\\b(?:' + [...NOMI_COLORE.keys()].join('|') + '|transparent)\\b',
  'g'
);

/**
 * Estrae i colori da un pezzo di CSS, o da un elenco scritto a
 * mano una per riga. Le custom property danno il nome; quello
 * che resta viene tenuto lo stesso, senza nome.
 *
 * `var(--altro)` non viene risolto: il valore non e' li' e
 * inventarlo sarebbe peggio che saltarlo.
 */
export function estraiTavolozza(css, massimo = 60) {
  const visti = new Map();
  const aggiungi = (nome, testo) => {
    const c = leggiColore(testo);
    if (!c.ok) return;
    const chiave = esadecimale(c, true);
    if (visti.has(chiave)) {
      /* Stesso colore con due nomi: tengo il primo e annoto. */
      if (nome && !visti.get(chiave).alias.includes(nome)) visti.get(chiave).alias.push(nome);
      return;
    }
    if (visti.size >= massimo) return;
    visti.set(chiave, { nome: nome || testo.trim(), testo: testo.trim(), colore: c, alias: [] });
  };

  /* Prima le dichiarazioni con nome: --accento, --fondo... */
  const senzaCommenti = String(css).replace(/\/\*[\s\S]*?\*\//g, ' ');
  const dichiarazioni = /(--[\w-]+)\s*:\s*([^;{}]+)[;}]/g;
  let m;
  while ((m = dichiarazioni.exec(senzaCommenti)) !== null) {
    const valore = m[2].trim();
    const soli = valore.match(LETTERALE);
    if (soli && soli.length === 1 && soli[0].length >= valore.length - 1) aggiungi(m[1], soli[0]);
  }

  /* Poi tutto il resto, per un elenco incollato senza CSS
     intorno o per i colori scritti inline. */
  const tutti = senzaCommenti.match(LETTERALE) || [];
  for (const t of tutti) aggiungi(null, t);

  return [...visti.values()];
}

/**
 * La matrice: ogni colore contro ogni altro. Torna solo la meta'
 * sopra la diagonale — il rapporto e' simmetrico, e stampare due
 * volte lo stesso numero fa cercare una differenza che non c'e'.
 */
export function matrice(voci, soglia = 4.5) {
  const righe = [];
  for (let i = 0; i < voci.length; i++) {
    for (let j = i + 1; j < voci.length; j++) {
      const a = voci[i].colore, b = voci[j].colore;
      const composto = (a.a < 1) || (b.a < 1);
      /* Con una trasparenza in gioco l'ordine conta: e' l'unico
         caso in cui la coppia non e' simmetrica. Si compone il
         primo sul secondo, che e' il verso che si usa leggendo. */
      const fondo = a8bit(componi(b, { r: 255, g: 255, b: 255, a: 1 }));
      const sopra = a8bit(componi(a, fondo));
      const r = rapporto(sopra, fondo);
      righe.push({ i, j, rapporto: r, composto, passa: r >= soglia });
    }
  }
  return righe;
}
