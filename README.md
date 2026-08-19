# Soglia

Verificatore di contrasti WCAG. Il rapporto fra due colori, il verdetto **per il testo
che stai davvero scrivendo**, e quando non passa il colore più vicino che passa — con la
tinta lasciata dov'era.

Quinto caso studio del laboratorio di [17Labs](https://17labs.it).

## Il problema

Il rapporto di contrasto è un numero solo, e da solo non decide niente. La stessa coppia
di colori passa a 24 px e non passa a 16; passa a 18,66 px se è grassetto e non passa se
non lo è. Gli strumenti che si trovano mostrano il numero con due spunte fisse accanto, e
la domanda vera resta senza risposta: *da che corpo in su questo colore va bene?*

Poi ce n'è una seconda, che si scopre lavorando. Controllare una coppia lo sa fare
chiunque. Il lavoro vero è **un tema intero**, dove le coppie sono *n×n*, e finché si
guardano una alla volta ne resta sempre fuori qualcuna. Questo strumento è nato lì: il
contrasto l'ho rincorso a mano su tutti e quattro i progetti precedenti, e ogni volta che
ne aggiungevo uno il conto dichiarato diventava falso.

## Le tre idee

**Un rapporto non è un verdetto.** La soglia si muove col corpo e col peso, perché è così
che è scritta la norma: 24 px, oppure 18,66 px se è grassetto. Qui la si sceglie, e il
verdetto cambia sotto gli occhi.

**Il trasparente si compone prima di essere misurato.**
`rgba(0,0,0,.5)` non è nero: sul bianco è `#808080`, e vale 3,95:1, non 21:1. Uno
strumento che accetta un colore con alfa e lo misura come se fosse opaco restituisce un
numero che su nessuno schermo esiste.

**Quando non passa, dice quale colore mettere.** La correzione si muove **solo in
luminosità, dentro OKLCh**: la tinta resta dov'era, e un rosso corretto resta rosso invece
di diventare rosa. Con un corollario che vale la pena scrivere: **a volte la risposta è
che il fondo è sbagliato.** Su un grigio medio non esiste nessun colore di testo che
arrivi a 7:1 — né il nero né il bianco. Dirlo vale più che proporre un colore che non
risolve.

## I numeri

| | |
|---|---|
| Controlli superati | 181 / 181 |
| di cui su valori **pubblicati da altri** | 8 |
| Implementazioni indipendenti che devono concordare | 2 (JavaScript e Python) |
| Coppie del tema di questa pagina verificate contro **AAA** | 50 |
| Elementi di testo della pagina resa, sotto AA | **0** su 162 |
| Peso sul filo, senza nessuna dipendenza | 25 KB |

## Come si fa la correzione

Niente ricerca binaria e nessuna ipotesi di monotonia. Si prova **tutta la scala di
luminosità OKLCh a passi di 0,001** — 1001 colori — tenendo ferme tinta e croma, si
arrotonda ogni candidato a 8 bit, si misura, e fra quelli che passano si tiene il più
vicino all'originale.

L'arrotondamento a 8 bit **prima** della misura non è un dettaglio: quello che si copia è
un esadecimale, e deve passare da esadecimale. Un suggerimento che raggiunge la soglia
solo in virgola mobile è un suggerimento sbagliato.

Dove il gamut non regge la croma richiesta, la croma viene abbassata tenendo ferme
luminosità e tinta — come fa CSS Color 4. Tagliare i canali e basta sposterebbe la tinta,
che è esattamente la cosa che qui non si vuole.

## La verifica, su sei livelli

```bash
npm test
```

**1. Ancore esterne.** Otto numeri pubblicati da altri, che non ho calcolato io da nessuna
parte: il 21:1 della definizione, il 4,48 di `#777` su bianco, il 4,54 di `#767676`, i
valori OKLCh del rosso, del verde e del blu puri. Sono l'unico punto in cui questo
progetto tocca il mondo fuori, ed è per questo che ci sono.

**2. Attese scritte a mano.** Letture, verdetti e composizioni ricavate leggendo la
specifica: `0xab` fa 171, e 18 px in grassetto **non** sono testo grande. Dicono cosa
*deve* succedere.

**3. Una seconda implementazione, in un altro linguaggio.**

```bash
python attese.py
```

`attese.py` ricalcola tutti i numeri in Python, scrivendo le formule dalla specifica W3C e
dall'articolo di Ottosson invece che dal file JavaScript. Se le due non concordano, una
delle due sbaglia. **Non è un oracolo indipendente sul significato:** se avessi capito
male la specifica avrei scritto due volte lo stesso errore, ed è precisamente il motivo
per cui esiste il livello 1.

**4. Proprietà su campione.** Mille coppie prese con un generatore a seme fisso — quindi
la stessa prova, ogni volta, su ogni macchina. Il rapporto sta fra 1 e 21, è simmetrico, e
l'andata e ritorno sRGB → OKLCh → sRGB torna al punto di partenza con scarto **0** su 255.

**5. La correzione mantiene quello che promette.** Che sia *la più vicina* non è un modo
di dire: per ogni caso si riprovano **tutte** le luminosità più vicine all'originale di
quella scelta, e nessuna deve passare. Non a campione, non a un passo: tutte.

E che non faccia girare la tinta si misura come **scostamento laterale** in OKLab
(*C · sin Δh*), non in gradi. In gradi la promessa non si potrebbe scrivere: spinto a
quasi bianco un colore saturo non esiste più, il gamut lo schiaccia, e a croma 0,002 un
solo livello RGB vale gradi interi. Lo scostamento peggiore misurato è **0,00225**, sotto
il passo a 8 bit (0,0039) — cioè sotto il limite oltre il quale nessun colore
rappresentabile potrebbe fare meglio.

**6. Il tema di questa pagina, passato al proprio strumento.** `verifica.mjs` legge
`stile.css` **dal disco** e verifica 50 coppie contro **AAA, non AA** — sarebbe una
barzelletta il contrario. Non è una copia dei colori in una costante: se cambio un valore
nel foglio di stile e non guardo il contrasto, la prova cade. Minimi effettivi: 7,26:1 sul
chiaro, 7,64:1 sullo scuro.

### Cosa ha trovato

**Un difetto in questa pagina**, misurando gli elementi davvero renderizzati invece dei
soli token del tema. Le caselle della diagonale della matrice — un colore contro sé stesso
— portavano un trattino grigio a 12 px: 4,05:1 nel tema chiaro, 3,53:1 nello scuro. Sotto
la soglia, su una pagina che promette AAA. Il trattino era decorazione travestita da
testo: adesso è un tratteggio, che è decorazione e basta, e il significato resta per chi
legge con uno screen reader.

Ha anche fatto vedere che il commento nel foglio di stile di **Distinta** («l'arancio vivo
dà 3,57:1») è misurato sul bianco: sul fondo cemento su cui quel colore sta davvero fa
**2,96:1**. La conclusione non cambia — quell'arancio non è mai usato per il testo,
proprio per questo — ma il numero scritto si riferiva a un altro fondo.

## Cosa non fa

- **Misura WCAG 2.x**, che è quello che le norme chiedono oggi. Non APCA, il modello più
  recente che WCAG 3 sta valutando e che sui fondi scuri dà giudizi diversi.
- **Non legge `lab()`, `lch()` né `color(display-p3 …)`**: li rifiuta invece di
  indovinare. Legge esadecimali a 3, 4, 6 e 8 cifre, `rgb()`/`rgba()` nelle due sintassi,
  `hsl()`, `oklch()`, `oklab()` e i 148 nomi CSS.
- **Non risolve `var(--altro)`**: quel valore lì dentro non c'è, e inventarlo sarebbe
  peggio che saltarlo.
- **Non apre una pagina per conto suo.** Riceve i colori, non li va a prendere: non c'è
  nessun server, e un progetto non ancora uscito non deve viaggiare per essere controllato.
- **La matrice non sa quali coppie esistano davvero nel tuo sito.** Due fondi non si
  useranno mai uno sull'altro, e il loro 1,09:1 non è un difetto. Dà i numeri di tutte le
  combinazioni; quali contino lo decidi tu.

## I file

```
contrasto.js    lettura, luminanza, composizione, OKLCh, verdetti,
                correzione, tavolozza                          (condiviso)
verifica.mjs    i sei livelli di verifica                      (Node)
attese.py       le stesse attese, ricalcolate in Python        (Python)
attese.json     le attese: ancore esterne e casi scritti a mano
index.html      la pagina
stile.css       il tema, autonomo — ed è anche l'oggetto della sesta prova
app.js          campi, provino, scala, verdetti, correzione, matrice
```

**`contrasto.js` è un file solo**, usato da Node durante le prove e dal browser a ogni
tasto premuto. Se la logica fosse scritta due volte le due versioni divergerebbero senza
che niente fallisca: cambierebbe solo il numero mostrato, che è il modo peggiore di
sbagliare.

## Il collegamento condivisibile

Ogni coppia ha il suo indirizzo, corpo e peso compresi. Sta nel **frammento** e non nella
query, così non viene inviato a nessun server nemmeno per sbaglio: i colori di un progetto
non ancora uscito sono un dato di chi lo sta facendo.

## Autonomo

Nessun percorso esce dalla cartella, nessun file condiviso con il sito di 17Labs, nessuna
richiesta a domini esterni. I caratteri sono quelli di sistema.

Il tema è il quinto di fila e non somiglia agli altri quattro: il sito è inchiostro e
ottone, Norma è carta calda e amaranto in graziato, Estratto è ardesia e verde contabile
tabulare, Distinta è cemento e arancio da officina, qui è **carta bianca, inchiostro nero
e un indaco solo** — registro da prova di stampa. Un verificatore di contrasti non può
permettersi un tema di fantasia: i campioni di colore vanno guardati su un fondo che non
li disturba.

Un dettaglio che non è un dettaglio: **il verdetto non è mai affidato al colore da solo.**
C'è sempre il segno e la parola. Lo chiede il criterio 1.4.1, e sarebbe il colmo violarlo
proprio qui.

## Provare

Doppio click su **`anteprima.cmd`** (server locale sulla porta 8185). Serve un server: da
`file://` il browser blocca i moduli JavaScript. La pagina se ne accorge e lo spiega,
invece di restare muta.

## Licenza

Il codice è sotto licenza **MIT** (vedi `LICENSE`).
