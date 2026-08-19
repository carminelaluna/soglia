# ============================================================
#  Soglia - controllo delle attese, seconda implementazione
#
#  Le attese di `attese.json` non devono venire dal motore che
#  devono provare: un banco di prova generato dal codice misura
#  solo la coerenza del codice con se' stesso.
#
#  Percio' i numeri sono ricalcolati qui, in un altro linguaggio,
#  scrivendo le formule dalla specifica W3C e dall'articolo di
#  Bjorn Ottosson invece che dal file JavaScript. Se i due non
#  concordano, uno dei due sbaglia e va guardato.
#
#  Quello che questo controllo NON e': un oracolo indipendente
#  sul significato. Se avessi capito male la specifica, avrei
#  scritto due volte lo stesso errore. Per questo le voci di
#  `ancore` portano un valore pubblicato da altri - il 21:1 della
#  definizione, il 4,48 di #777 su bianco - che non ho calcolato
#  io ne' qui ne' in JavaScript.
#
#  Uso:
#     python attese.py            controlla, esce 1 se qualcosa non torna
#     python attese.py --stampa   ricalcola e stampa i valori
# ============================================================

import json
import math
import sys
from pathlib import Path

QUI = Path(__file__).resolve().parent
TOLLERANZA = 0.005          # sui rapporti: due centesimi non devono ballare
TOLLERANZA_OKLCH = 0.002    # su L e C
TOLLERANZA_TINTA = 0.2      # in gradi


# ---------- sRGB e luminanza, da WCAG 2.1 ----------

def _lineare(canale8):
    c = canale8 / 255
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def luminanza(rgb):
    r, g, b = (_lineare(round(v)) for v in rgb[:3])
    return 0.2126 * r + 0.7152 * g + 0.0722 * b


def rapporto(c1, c2):
    a, b = luminanza(c1), luminanza(c2)
    chiaro, scuro = max(a, b), min(a, b)
    return (chiaro + 0.05) / (scuro + 0.05)


def componi(sopra, sotto):
    """sopra steso su sotto, source-over. Canali 0-255, alfa 0-1."""
    a_s = sopra[3] if len(sopra) > 3 else 1.0
    a_b = sotto[3] if len(sotto) > 3 else 1.0
    a = a_s + a_b * (1 - a_s)
    if a == 0:
        return (0.0, 0.0, 0.0, 0.0)
    m = [(sopra[i] * a_s + sotto[i] * a_b * (1 - a_s)) / a for i in range(3)]
    return (m[0], m[1], m[2], a)


# ---------- OKLab, dalle matrici di Ottosson ----------

def in_oklab(rgb):
    r, g, b = (_lineare(round(v)) for v in rgb[:3])
    l = (0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b) ** (1 / 3)
    m = (0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b) ** (1 / 3)
    s = (0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b) ** (1 / 3)
    return (
        0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s,
        1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s,
        0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s,
    )


def in_oklch(rgb):
    L, a, b = in_oklab(rgb)
    C = math.hypot(a, b)
    h = math.degrees(math.atan2(b, a)) % 360
    return (L, C, 0.0 if C < 1e-6 else h)


def _da_lineare(v):
    c = v * 12.92 if v <= 0.0031308 else 1.055 * (v ** (1 / 2.4)) - 0.055
    return c * 255


def da_oklab(L, a, b):
    l_ = L + 0.3963377774 * a + 0.2158037573 * b
    m_ = L - 0.1055613458 * a - 0.0638541728 * b
    s_ = L - 0.0894841775 * a - 1.2914855480 * b
    l, m, s = l_ ** 3, m_ ** 3, s_ ** 3
    return (
        _da_lineare(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
        _da_lineare(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
        _da_lineare(-0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s),
    )


def _dentro_gamut(c):
    return all(-0.5 <= v <= 255.5 for v in c)


def da_oklch(L, C, h):
    r = math.radians(h)
    prova = lambda c: da_oklab(L, math.cos(r) * c, math.sin(r) * c)
    if _dentro_gamut(prova(C)):
        c = prova(C)
    else:
        basso, alto = 0.0, C
        for _ in range(20):
            mezzo = (basso + alto) / 2
            if _dentro_gamut(prova(mezzo)):
                basso = mezzo
            else:
                alto = mezzo
        c = prova(basso)
    return tuple(min(255.0, max(0.0, v)) for v in c)


def correzione(testo, fondo, soglia):
    """Il colore piu' vicino che passa: stessa scansione a passi
    di 0,001, e stessa regola di arrotondare a 8 bit prima di
    misurare. Torna None se nemmeno il nero o il bianco bastano."""
    sfondo = tuple(round(v) for v in componi(fondo, (255, 255, 255, 1.0))[:3])
    sopra = tuple(round(v) for v in componi(testo, sfondo + (1.0,))[:3])
    if rapporto(sopra, sfondo) >= soglia:
        return sopra
    L0, C, h = in_oklch(sopra)
    scelto, distanza = None, float('inf')
    for i in range(1001):
        L = i * 0.001
        c = tuple(round(v) for v in da_oklch(L, C, h))
        if rapporto(c, sfondo) < soglia:
            continue
        d = abs(L - L0)
        if d < distanza:
            distanza, scelto = d, c
    return scelto


# ---------- lettura dei colori: solo l'esadecimale ----------
# La lettura dei formati CSS non viene ricalcolata qui: le attese
# di `letture` sono scritte a occhio (#abc fa 170, 187, 204) e non
# hanno bisogno di una seconda macchina che le confermi.

def da_hex(t):
    t = t.lstrip('#')
    if len(t) in (3, 4):
        t = ''.join(c * 2 for c in t)
    v = [int(t[i:i + 2], 16) for i in range(0, len(t), 2)]
    return (v[0], v[1], v[2], (v[3] / 255) if len(v) == 4 else 1.0)


def colore(v):
    """Nel file un colore e' un esadecimale, oppure [r, g, b, a]
    quando serve un'alfa che l'esadecimale non sa scrivere: 0,5
    esatto non esiste a 8 bit, e le composizioni si fanno con
    quello."""
    return tuple(v) if isinstance(v, list) else da_hex(v)


# ---------- il controllo ----------

def main():
    stampa = '--stampa' in sys.argv
    attese = json.loads((QUI / 'attese.json').read_text(encoding='utf-8'))
    guasti = []
    fatte = 0

    def confronta(nome, atteso, ottenuto, tolleranza):
        nonlocal fatte
        fatte += 1
        if abs(atteso - ottenuto) > tolleranza:
            guasti.append(f'{nome}: atteso {atteso}, ricalcolato {ottenuto:.6f}')

    for gruppo in ('ancore', 'rapporti'):
        for c in attese[gruppo]:
            r = rapporto(da_hex(c['testo']), da_hex(c['fondo']))
            confronta(f"{gruppo} · {c['caso']}", c['rapporto'], r, TOLLERANZA)
            if stampa:
                print(f"  {c['caso']:<44} {r:8.4f}")

    for c in attese['composizioni']:
        risultato = componi(colore(c['sopra']), colore(c['sotto']))
        atteso = colore(c['risultato'])
        for i, canale in enumerate('rgb'):
            confronta(f"composizione · {c['caso']} · {canale}", atteso[i], round(risultato[i]), 0.5)
        if stampa:
            print(f"  {c['caso']:<44} "
                  f"#{round(risultato[0]):02x}{round(risultato[1]):02x}{round(risultato[2]):02x}")

    for c in attese['oklch']:
        L, C, h = in_oklch(da_hex(c['colore']))
        confronta(f"oklch · {c['caso']} · L", c['L'], L, TOLLERANZA_OKLCH)
        confronta(f"oklch · {c['caso']} · C", c['C'], C, TOLLERANZA_OKLCH)
        if c.get('h') is not None:
            confronta(f"oklch · {c['caso']} · h", c['h'], h, TOLLERANZA_TINTA)
        if stampa:
            print(f"  {c['caso']:<44} L {L:.4f}  C {C:.4f}  h {h:.2f}")

    for c in attese['correzioni']:
        atteso = c['risultato']
        ottenuto = correzione(da_hex(c['testo']), da_hex(c['fondo']), c['soglia'])
        fatte += 1
        if ottenuto is None:
            if atteso is not None:
                guasti.append(f"correzione · {c['caso']}: atteso {atteso}, nessun colore trovato")
        else:
            hex_ottenuto = '#%02x%02x%02x' % ottenuto
            if atteso is None:
                guasti.append(f"correzione · {c['caso']}: atteso impossibile, trovato {hex_ottenuto}")
            elif hex_ottenuto != atteso.lower():
                guasti.append(f"correzione · {c['caso']}: atteso {atteso}, ricalcolato {hex_ottenuto}")
            if stampa:
                print(f"  {c['caso']:<44} {hex_ottenuto}")

    print(f'\n  {fatte - len(guasti)} attese confermate su {fatte} '
          f'(seconda implementazione, Python)')
    if guasti:
        print(f'\n  {len(guasti)} non tornano:\n')
        for g in guasti:
            print(f'    {g}')
        return 1
    print('  Le due implementazioni concordano.\n')
    return 0


if __name__ == '__main__':
    sys.exit(main())
