"""Muuntaa skannatun kallioperäkartan lautapelin ruudukoksi.

Käyttö: python3 tyokalut/tee_ruudukko.py <kallioperakartta.jpg> public/ruudukko.json

Jokainen pieni ruutu saa kivilajiluokan sen mukaan, mikä luokka peittää
ruudusta eniten. Ruutu on merta/ulkomaata, jos kallioperäväriä on vähän.
"""
import json, sys
import numpy as np
from PIL import Image, ImageFilter

Image.MAX_IMAGE_PIXELS = None

# Kivilajiluokat ja niiden värit karttaselitteestä (mitattu skannauksesta).
LUOKAT = {
    "R": ("Rapakivigraniitti", [(226, 100, 112)]),
    "G": ("Graniitti", [(234, 131, 109)]),
    "D": ("Granodioriitti", [(228, 166, 125)]),
    "L": ("Liuske ja gneissi", [(161, 162, 157)]),
    "V": ("Vihreäkivi", [(167, 192, 101), (201, 206, 142)]),
    "E": ("Emäksiset kivet", [(151, 94, 67), (170, 131, 70), (109, 81, 69), (159, 145, 134), (166, 84, 168)]),
    "P": ("Pohjagneissi", [(242, 210, 125)]),
    "K": ("Kvartsiitti", [(161, 200, 205), (75, 177, 195)]),
}
EI_KIVEA = [(227, 228, 223), (246, 246, 242), (40, 40, 40), (120, 120, 120), (200, 200, 195)]

ISO = 3            # iso ruutu = 3 x 3 pientä
SARAKKEET_ISO = 10  # isoja ruutuja vaakasuunnassa Suomen leveydellä
SKAALA = 4         # käsitellään 1/4-resoluutiolla

def main(lahde, kohde):
    im = Image.open(lahde).convert("RGB")
    im = im.resize((im.width // SKAALA, im.height // SKAALA), Image.BOX).filter(ImageFilter.MedianFilter(3))
    a = np.asarray(im).astype(np.float32)
    H, W, _ = a.shape

    avaimet = list(LUOKAT)
    refs, ids = [], []
    for i, k in enumerate(avaimet):
        for c in LUOKAT[k][1]:
            refs.append(c); ids.append(i)
    for c in EI_KIVEA:
        refs.append(c); ids.append(-1)
    refs = np.array(refs, np.float32); ids = np.array(ids)
    d = ((a[:, :, None, :] - refs[None, None]) ** 2).sum(-1)
    luokka = ids[d.argmin(-1)]
    luokka[d.min(-1) > 45 ** 2] = -1

    # Peitä karttaselite ja otsikko (vasen yläosa).
    luokka[int(H * 0.135):int(H * 0.60), : int(W * 0.30)] = -1
    luokka[: int(H * 0.09), : int(W * 0.25)] = -1
    # Skannauksen reunat ja alareunan tekijätiedot.
    luokka[:, : int(W * 0.03)] = -1
    luokka[:, int(W * 0.97):] = -1
    luokka[: int(H * 0.015)] = -1
    luokka[int(H * 0.935):] = -1

    # Suomen rajaus kivipikseleiden perusteella.
    kivi = luokka >= 0
    sar = np.nonzero(kivi.sum(0) > 0.004 * H)[0]
    riv = np.nonzero(kivi.sum(1) > 0.004 * W)[0]
    x0, x1 = float(sar[0]), float(sar[-1])
    y0, y1 = float(riv[0]), float(riv[-1])
    pieni = (x1 - x0) / (SARAKKEET_ISO * ISO)
    cols = SARAKKEET_ISO * ISO
    rows = int(np.ceil((y1 - y0) / pieni / ISO)) * ISO
    y0 -= (rows * pieni - (y1 - y0)) / 2

    ruudut = []
    for r in range(rows):
        rivi = ""
        for c in range(cols):
            ya, yb = int(y0 + r * pieni), int(y0 + (r + 1) * pieni)
            xa, xb = int(x0 + c * pieni), int(x0 + (c + 1) * pieni)
            ala = luokka[max(ya, 0):max(yb, 0), xa:xb]
            kivet = ala[ala >= 0]
            if ala.size == 0 or kivet.size < 0.25 * ala.size:
                rivi += "."
            else:
                rivi += avaimet[np.bincount(kivet, minlength=len(avaimet)).argmax()]
        ruudut.append(rivi)

    json.dump({
        "iso": ISO, "sarakkeet": cols, "rivit": rows,
        "luokat": {k: v[0] for k, v in LUOKAT.items()},
        "ruudut": ruudut,
        "lahde": {"x0": x0 * SKAALA, "y0": y0 * SKAALA, "ruutu": pieni * SKAALA},
    }, open(kohde, "w"), ensure_ascii=False, indent=0)
    print("\n".join(ruudut))
    print(cols, rows, sum(r.count(".") for r in ruudut))

if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
