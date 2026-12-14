"""Tekee lautapelikartan aineiston: public/kartta.json ja public/kallioperä.png

Lähteet:
  - Natural Earth 10m (public domain): valtiot, järvet, joet, kaupungit
    https://github.com/nvkelso/natural-earth-vector/tree/master/geojson
  - Skannattu Suomen kallioperäkartta 1:1 000 000 (kivilajit)

Käyttö:
  python3 tyokalut/tee_kartta.py <natural-earth-hakemisto> <kallioperakartta.jpg> public/

Kaikki koordinaatit ovat KKJ-yhtenäiskoordinaatistossa (EPSG:2393) kilometreinä,
laudan vasemmasta yläkulmasta (itä E0, pohjoinen N1) mitattuna.
"""
import json, sys, os
import numpy as np
from PIL import Image, ImageFilter
from pyproj import Transformer
from shapely.geometry import shape, box, Point, mapping
from shapely import transform as stf
from shapely.ops import unary_union

Image.MAX_IMAGE_PIXELS = None

PIENI = 20          # km, pieni ruutu
ISO = 3             # iso ruutu = 3 x 3 pientä (60 km)
E0, E1 = 3060, 3780  # laudan rajat (km)
N0, N1 = 6600, 7800

# Skannauksen kohdistus KKJ:hon (sovitettu Suomen ääriviivaan, IoU 0.70)
SOV = {"k": 11.85, "ox": 5336, "oy": 5606, "rot": -0.0145}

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

T = Transformer.from_crs("EPSG:4326", "EPSG:2393", always_xy=True)

def kkj(geom):
    g = stf(geom, lambda c: np.column_stack(T.transform(c[:, 0], c[:, 1])) / 1000.0)
    return g

def lauta(geom):
    """KKJ km -> laudan koordinaatit (x itään, y alas), pyöristys 0.1 km."""
    return stf(geom, lambda c: np.round(np.column_stack([c[:, 0] - E0, N1 - c[:, 1]]), 1))

def polyt(g):
    out = []
    for p in getattr(g, "geoms", [g]):
        if p.geom_type != "Polygon" or p.is_empty: continue
        out.append([list(map(list, p.exterior.coords))] + [list(map(list, r.coords)) for r in p.interiors])
    return out

def viivat(g):
    out = []
    for l in getattr(g, "geoms", [g]):
        if l.geom_type == "LineString" and not l.is_empty: out.append(list(map(list, l.coords)))
    return out

def lue(nimi, hak):
    return json.load(open(os.path.join(hak, nimi + ".geojson")))["features"]

def main(ne, skannaus, kohde):
    alue = box(E0, N0, E1, N1)
    maat = {}
    for f in lue("ne_10m_admin_0_countries", ne):
        a3 = f["properties"]["ADM0_A3"]
        if a3 in ("FIN", "ALD", "SWE", "NOR", "RUS", "EST"):
            g = kkj(shape(f["geometry"])).intersection(alue)
            if not g.is_empty: maat[a3] = g
    suomi = unary_union([maat.pop("FIN"), maat.pop("ALD")])
    naapurit = unary_union(list(maat.values()))

    jarvet = []
    for nimi in ("ne_10m_lakes", "ne_10m_lakes_europe"):
        for f in lue(nimi, ne):
            g = shape(f["geometry"])
            if not g.intersects(box(19, 59.5, 32, 70.2)): continue
            g = kkj(g).intersection(alue)
            if g.area > 15: jarvet.append(g)
    jarvet = unary_union(jarvet) if jarvet else None

    joet = []
    for nimi in ("ne_10m_rivers_lake_centerlines", "ne_10m_rivers_europe"):
        for f in lue(nimi, ne):
            g = shape(f["geometry"])
            if not g.intersects(box(19, 59.5, 32, 70.2)): continue
            g = kkj(g).intersection(suomi.buffer(3))
            if not g.is_empty and g.length > 25: joet.append(g)
    joet = unary_union(joet) if joet else None

    kaupungit = []
    for f in lue("ne_10m_populated_places_simple", ne):
        p = f["properties"]
        if p.get("adm0_a3") not in ("FIN", "ALD"): continue
        x, y = T.transform(p["longitude"], p["latitude"])
        kaupungit.append((p.get("pop_max") or 0, {"Mariehamn": "Maarianhamina"}.get(p["name"], p["name"]), x / 1000, y / 1000))
    kaupungit.sort(reverse=True)
    valitut = []
    for pop, nimi, x, y in kaupungit:
        if all((x - a) ** 2 + (y - b) ** 2 > 55 ** 2 for _, a, b in valitut):
            valitut.append((nimi, x, y))
        if len(valitut) >= 26: break

    # --- Kivilajit skannauksesta ---
    im = Image.open(skannaus).convert("RGB")
    S = 4
    im = im.resize((im.width // S, im.height // S), Image.BOX).filter(ImageFilter.MedianFilter(3))
    a = np.asarray(im).astype(np.float32)
    avaimet = list(LUOKAT)
    refs, ids = [], []
    for i, k in enumerate(avaimet):
        for c in LUOKAT[k][1]: refs.append(c); ids.append(i)
    for c in EI_KIVEA: refs.append(c); ids.append(-1)
    refs = np.array(refs, np.float32); ids = np.array(ids)

    def skannauspikseli(E, N):
        dx, dy = E - 3500, 7340 - N
        cr, sr = np.cos(SOV["rot"]), np.sin(SOV["rot"])
        x = (SOV["ox"] + SOV["k"] * (cr * dx - sr * dy)) / S
        y = (SOV["oy"] + SOV["k"] * (sr * dx + cr * dy)) / S
        return x, y

    # Kivilajikuva 2 km/pikseli
    RES = 2
    w, h = (E1 - E0) // RES, (N1 - N0) // RES
    EE, NN = np.meshgrid(E0 + (np.arange(w) + 0.5) * RES, N1 - (np.arange(h) + 0.5) * RES)
    sx, sy = skannauspikseli(EE, NN)
    sx = np.clip(sx.round().astype(int), 0, a.shape[1] - 1); sy = np.clip(sy.round().astype(int), 0, a.shape[0] - 1)
    # Käytä pientä ikkunaa: luokittele 3x3 naapurusto, enemmistö
    luokka = np.full((h, w), -1, int)
    laskuri = np.zeros((h, w, len(avaimet)), int)
    for oy in (-2, 0, 2):
        for ox in (-2, 0, 2):
            px = a[np.clip(sy + oy, 0, a.shape[0] - 1), np.clip(sx + ox, 0, a.shape[1] - 1)]
            d = ((px[:, :, None, :] - refs[None, None]) ** 2).sum(-1)
            l = ids[d.argmin(-1)]; l[d.min(-1) > 45 ** 2] = -1
            for i in range(len(avaimet)): laskuri[:, :, i] += (l == i)
    on = laskuri.sum(-1) > 0
    luokka[on] = laskuri.argmax(-1)[on]
    # Täytä aukot (järvet, viivat) lähimmällä luokalla
    from scipy import ndimage
    idx = ndimage.distance_transform_edt(luokka < 0, return_distances=False, return_indices=True)
    taytetty = luokka[tuple(idx)]

    # Kivikartta 2 km tarkkuudella: kirjain per pikseli, "w" = järvi, "." = ei Suomea
    from PIL import ImageDraw
    mm = Image.new("L", (w, h), 0); md = ImageDraw.Draw(mm)
    for p in getattr(suomi, "geoms", [suomi]):
        if p.geom_type != "Polygon": continue
        md.polygon([((x - E0) / RES, (N1 - y) / RES) for x, y in p.exterior.coords], fill=255)
        for rr in p.interiors: md.polygon([((x - E0) / RES, (N1 - y) / RES) for x, y in rr.coords], fill=0)
    suomimaski = np.asarray(mm) > 0
    keski = a[sy, sx]
    klum = keski.mean(-1); ksat = keski.max(-1) - keski.min(-1)
    jarvi = (klum > 222) & (ksat < 20)
    kirj = np.array(avaimet)[taytetty]
    kirj[jarvi] = "w"; kirj[~suomimaski] = "."
    kivikartta = ["".join(r) for r in kirj]

    # Pienet ruudut: maata jos >= 35 % ruudusta Suomea
    cols, rows = (E1 - E0) // PIENI, (N1 - N0) // PIENI
    ruudut = []
    suomi_p = suomi.buffer(0)
    for r in range(rows):
        rivi = ""
        for c in range(cols):
            b = box(E0 + c * PIENI, N1 - (r + 1) * PIENI, E0 + (c + 1) * PIENI, N1 - r * PIENI)
            if suomi_p.intersection(b).area < 0.35 * PIENI * PIENI:
                rivi += "."; continue
            k = PIENI // RES
            blok = taytetty[r * k:(r + 1) * k, c * k:(c + 1) * k]
            rivi += avaimet[np.bincount(blok.ravel(), minlength=len(avaimet)).argmax()]
        ruudut.append(rivi)

    # Kivilajikuva: indeksi -> väri, vain Suomen alueella (alfa)
    VARIT = {"R": (199, 90, 69), "G": (223, 140, 94), "D": (230, 183, 124), "L": (163, 164, 143),
             "V": (141, 170, 91), "E": (134, 96, 74), "P": (233, 207, 140), "K": (121, 174, 176)}
    rgba = np.zeros((h, w, 4), np.uint8)
    for i, k in enumerate(avaimet): rgba[taytetty == i, :3] = VARIT[k]
    rgba[:, :, 3] = 255

    simp = lambda g, t: lauta(g.simplify(t, preserve_topology=True))
    data = {
        "lahteet": "Natural Earth (public domain); Suomen kallioperäkartta 1:1 000 000",
        "km": {"leveys": E1 - E0, "korkeus": N1 - N0, "E0": E0, "N1": N1},
        "pieni": PIENI, "iso": ISO, "sarakkeet": cols, "rivit": rows,
        "luokat": {**{k: v[0] for k, v in LUOKAT.items()}, "w": "Järvi"},
        "ruudut": ruudut,
        "kalliopera_res": RES,
        "kivikartta": kivikartta,
        "suomi": polyt(simp(suomi, 0.6)),
        "naapurit": polyt(simp(naapurit, 1.0)),
        "jarvet": polyt(simp(jarvet, 0.5)) if jarvet else [],
        "joet": viivat(simp(joet, 0.8)) if joet else [],
        "kaupungit": [{"nimi": n, "x": round(x - E0, 1), "y": round(N1 - y, 1)} for n, x, y in valitut],
    }
    json.dump(data, open(os.path.join(kohde, "kartta.json"), "w"), ensure_ascii=False, separators=(",", ":"))
    print("\n".join(ruudut))
    print(cols, rows, "maaruutuja", sum(len(r) - r.count(".") for r in ruudut))
    print("kaupungit:", [v[0] for v in valitut])
    print("koko", os.path.getsize(os.path.join(kohde, "kartta.json")))

if __name__ == "__main__":
    main(*sys.argv[1:4])
