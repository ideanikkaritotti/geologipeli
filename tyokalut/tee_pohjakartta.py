"""Piirtää lautapelin pohjakartan: Suomen kallioperä lähes 1:1 skannatusta
kartasta, kuvitettuna lämpimällä lautapelityylillä (litteät maanläheiset värit,
musteääriviivat, käsinpiirretyt kuviot). Meri ja naapurimaat Natural Earthista.

Käyttö (aja tee_kartta.py ensin, tämä lukee public/kartta.json):
  python3 tyokalut/tee_pohjakartta.py <kallioperakartta.jpg> public/
Tulos: public/pohjakartta.webp (4 px/km)
"""
import json, os, sys, time
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage
from scipy.cluster.vq import kmeans2

Image.MAX_IMAGE_PIXELS = None
P = 8           # piirtoresoluutio px/km (ylinäytteistys)
LOPPU = 4       # lopullinen px/km
E0, E1, N0, N1 = 3060, 3780, 6600, 7800
SOV = {"k": 11.85, "ox": 5336, "oy": 5606, "rot": -0.0145}
W, H = (E1 - E0) * P, (N1 - N0) * P

MUSTE = np.array([42, 31, 22], np.float32)
MERI = np.array([104, 146, 141], np.float32)
VESI = np.array([118, 166, 160], np.float32)
NAAPURI = np.array([104, 104, 78], np.float32)

# Kivilajiperheet kuvioita varten (värit skannauksen selitteestä)
PERHEET = {
    "rapakivi": [(226, 100, 112)], "graniitti": [(234, 131, 109)], "granodioriitti": [(228, 166, 125)],
    "liuske": [(161, 162, 157), (168, 157, 146)], "vihreakivi": [(167, 192, 101), (201, 206, 142), (184, 198, 120)],
    "emaksinen": [(151, 94, 67), (170, 131, 70), (109, 81, 69), (166, 84, 168)],
    "pohjagneissi": [(242, 210, 125)], "kvartsiitti": [(161, 200, 205), (75, 177, 195)],
}

# Karttaselitteen yksiköt (värit mitattu skannauksen selitteestä). Samanväriset yksiköt on
# yhdistetty, koska niitä ei voi erottaa pelkän värin perusteella.
YKSIKOT = [
    ("Kaledonidien kivilajit", [(218, 165, 178), (214, 165, 176), (211, 163, 173), (207, 161, 169)]),
    ("Emäksinen syväkivi (Kaledonidit)", [(168, 132, 139)]),
    ("Diabaasi", [(109, 81, 69)]),
    ("Jotuninen savi- ja hiekkakivi", [(192, 162, 166), (184, 161, 164)]),
    ("Rapakivigraniitti ja kvartsiporfyyri", [(225, 100, 112), (212, 100, 109)]),
    ("Gabro-anortosiitti ja diabaasi", [(159, 145, 134)]),
    ("Graniitti", [(233, 131, 109)]),
    ("Granodioriitti ja kvartsidioriitti", [(228, 166, 125)]),
    ("Gabro, anortosiitti ja peridotiitti", [(152, 94, 67)]),
    ("Serpentiniitti ja vuolukivi", [(167, 85, 169), (195, 144, 192)]),
    ("Metabasaltti, vihreäkivi ja amfiboliitti", [(167, 192, 101), (200, 205, 141)]),
    ("Kiilleliuske, fylliitti ja gneissi", [(158, 158, 153), (161, 162, 157), (155, 155, 150), (192, 193, 187)]),
    ("Kvartsiitti", [(76, 177, 195), (160, 200, 206)]),
    ("Peridotiitti-gabro-kerrosintruusio", [(170, 131, 70)]),
    ("Karbonatiittikompleksi", [(73, 70, 64)]),
    ("Pohjagneissi ja granuliitti", [(240, 211, 128), (236, 208, 126), (237, 209, 123), (240, 210, 125), (242, 210, 124)]),
]

# Pienet malmikivet (emäksinen syväkivi Kaledonideissa, serpentiniitti, karbonatiitti)
HARVINAISET = (1, 9, 14)

def aika(t, viesti): print(f"{time.time() - t:6.1f}s {viesti}", flush=True)

def tyylittele(rgb):
    """Skannauksen kirkas väri -> lämmin, hieman murrettu lautapelisävy."""
    c = np.asarray(rgb, np.float32)
    harmaa = c.mean(-1, keepdims=True)
    c = harmaa + (c - harmaa) * 0.78            # vähemmän kylläisyyttä
    c = c * 0.86                                  # tummemmaksi
    c = c * 0.85 + np.array([150, 118, 72]) * 0.15  # lämmin sävy
    return np.clip(c, 0, 255)

def rasteroi(polyt, arvo=255, leveys=None):
    im = Image.new("L", (W, H), 0); d = ImageDraw.Draw(im)
    for p in polyt:
        d.polygon([(x * P, y * P) for x, y in p[0]], fill=arvo)
        for reika in p[1:]: d.polygon([(x * P, y * P) for x, y in reika], fill=0)
    return np.asarray(im) > 0

def etaisyys(f, c): return np.sqrt(((f - np.array(c, np.float32)) ** 2).sum(-1))
def poista_pienet(m, minimi):
    lab, n = ndimage.label(m)
    if not n: return m
    koot = ndimage.sum(m, lab, range(1, n + 1))
    return np.isin(lab, 1 + np.flatnonzero(koot >= minimi))
def erikoisalueet(f, suomi):
    """Pienet tai kuvioidut selitteen yksiköt, jotka k-means ja pehmennys hukkaavat
    (indeksit YKSIKOT-listaan). Palauttaa {yksikkö: maski} levitysjärjestyksessä."""
    H, W = f.shape[:2]
    E = E0 + (np.arange(W) + .5)[None, :] / P; N = N1 - (np.arange(H) + .5)[:, None] / P
    lum = f.mean(-1); sat = f.max(-1) - f.min(-1)
    tulos = {}
    # Serpentiniitti: violetti
    m = ((etaisyys(f, (167, 85, 169)) < 50) | (etaisyys(f, (195, 144, 192)) < 26)) & suomi
    tulos[9] = ndimage.binary_dilation(ndimage.binary_opening(m, iterations=1), iterations=1) & suomi
    # Diabaasi: tumman ruskea (paksut alueet, ei musteviivoja)
    m = (etaisyys(f, (109, 81, 69)) < 32) & (f[..., 0] - f[..., 2] > 22) & suomi
    m = ndimage.binary_opening(m, iterations=3)
    tulos[2] = ndimage.binary_dilation(m, iterations=1) & suomi
    # Karbonatiitti (Siilinjärvi): musta, valkopilkullinen, leveä alue
    # Siilinjärven karbonatiitti on kapea kaista (n. 2 km): tunnistetaan tummista pikseleistä
    # sen tunnetun sijainnin ympäriltä (KKJ n. 3536 E, 7006 N), jotta musteviivat eivät sekoitu.
    ikkuna = (np.abs(E - 3536) < 6) & (np.abs(N - 7006) < 12)
    m = ndimage.binary_closing((lum < 120) & ikkuna, iterations=4)
    m = poista_pienet(ndimage.binary_opening(m, iterations=3) & suomi, 150)
    # Sokli: vaaleanpunainen pyöreä alue itä-Lapissa (postkaledoninen alkalikivi ja karbonatiitti)
    pinkki = (etaisyys(f, (218, 165, 178)) < 40) & (f[..., 0] - f[..., 1] > 30) & (f[..., 2] > f[..., 1] + 4) & suomi
    sokli = pinkki & (E > 3500) & (N > 7400)
    sokli = poista_pienet(ndimage.binary_opening(sokli, iterations=2), 500)
    tulos[14] = m | ndimage.binary_closing(sokli, iterations=4) & suomi
    # Jotuninen: vaaleanpunaiset raidat etelämpänä (Satakunta, Muhos, Ahvenanmaa ym.)
    jot = pinkki & (N < 7300)
    jot = ndimage.binary_opening(jot, iterations=1)
    jot = ndimage.binary_closing(jot, iterations=14) & suomi
    jot = poista_pienet(ndimage.binary_opening(jot, iterations=6), 1500)
    tulos[3] = jot
    # Emäksinen syväkivi Kaledonideissa: ristiviivoitettu pieni alue Halti-Saanan rajalla
    # (KKJ n. 3276 E, 7700 N); valtaosa siitä on Norjan puolella.
    tulos[1] = (np.hypot(E - 3276.2, N - 7700.0) < 1.9) & suomi
    return {k: tulos[k] for k in (3, 2, 9, 14, 1)}

def main(skannaus, kohde):
    t = time.time()
    data = json.load(open(os.path.join(kohde, "kartta.json")))
    sc = np.asarray(Image.open(skannaus).convert("RGB"))

    # 1. Näytteistä skannaus laudan koordinaatteihin
    cr, sr = np.cos(SOV["rot"]), np.sin(SOV["rot"])
    bx = (np.arange(W) + 0.5) / P; by = (np.arange(H) + 0.5) / P
    a = np.zeros((H, W, 3), np.uint8)
    for y0 in range(0, H, 800):
        yy = by[y0:y0 + 800]
        dx = (E0 + bx)[None, :] - 3500; dy = 7340 - (N1 - yy)[:, None]
        sx = SOV["ox"] + SOV["k"] * (cr * dx - sr * dy); sy = SOV["oy"] + SOV["k"] * (sr * dx + cr * dy)
        for ch in range(3):
            a[y0:y0 + 800, :, ch] = ndimage.map_coordinates(sc[:, :, ch], [sy, sx], order=1, mode="constant", cval=228)
    del sc
    aika(t, "näytteistetty")

    suomi = rasteroi(data["suomi"])
    naapuri = rasteroi(data["naapurit"]) & ~suomi
    f = a.astype(np.float32); lum = f.mean(-1); sat = f.max(-1) - f.min(-1)
    viiva = (lum < 105) & suomi
    vesi = (lum > 222) & (sat < 20) & suomi
    vesi = ndimage.binary_opening(vesi, iterations=1)
    # kasvata järviä niiden vaaleisiin reunoihin (skannauksen pehmeät reunat)
    vesi = ndimage.binary_propagation(vesi, mask=(lum > 198) & (sat < 34) & suomi)
    vesi = ndimage.binary_closing(vesi, iterations=2) & suomi
    kivi = suomi & ~viiva & ~vesi & (sat >= 12)

    # 2. Värialueet: k-means ja samankaltaisten yhdistäminen
    rng = np.random.default_rng(1)
    idx = np.flatnonzero(kivi.ravel())
    cent, _ = kmeans2(f.reshape(-1, 3)[rng.choice(idx, 250000, replace=False)], 30, seed=3, minit="++", iter=30)
    # yhdistä lähekkäiset keskukset (ettei liukuvärit tee turhia rajoja)
    ryhma = list(range(len(cent)))
    def juuri(i):
        while ryhma[i] != i: i = ryhma[i]
        return i
    for i in range(len(cent)):
        for j in range(i + 1, len(cent)):
            if np.linalg.norm(cent[i] - cent[j]) < 20: ryhma[juuri(j)] = juuri(i)
    juuret = sorted({juuri(i) for i in range(len(cent))})
    kartta = np.array([juuret.index(juuri(i)) for i in range(len(cent))])
    K = len(juuret)
    yh = np.array([cent[[i for i in range(len(cent)) if kartta[i] == k]].mean(0) for k in range(K)])
    lab = np.full((H, W), -1, np.int16)
    ff = f.reshape(-1, 3)
    for s in range(0, ff.shape[0], 3_000_000):
        dd = ((ff[s:s + 3_000_000, None, :] - cent[None]) ** 2).sum(-1)
        lab.ravel()[s:s + 3_000_000] = kartta[dd.argmin(-1)]
    lab[~kivi] = -1
    ind = ndimage.distance_transform_edt(lab < 0, return_distances=False, return_indices=True)
    lab = lab[tuple(ind)]; del ind
    aika(t, f"luokiteltu, {K} väriä")

    # pehmennys: one-hot gauss + argmax -> orgaaniset reunat
    paras = np.full((H, W), -1.0, np.float32); pehmea = np.zeros((H, W), np.int16)
    for k in range(K):
        g = ndimage.gaussian_filter((lab == k).astype(np.float32), 3.3)
        u = g > paras; paras[u] = g[u]; pehmea[u] = k
    lab = pehmea; del paras, pehmea
    aika(t, "pehmennetty")

    # perhe jokaiselle värille
    refs, nimet = [], []
    for n, cs in PERHEET.items():
        for c in cs: refs.append(c); nimet.append(n)
    refs = np.array(refs, np.float32)
    perhe = [nimet[((refs - c) ** 2).sum(-1).argmin()] for c in yh]

    # 3. Täytöt
    tyyli = tyylittele(yh)
    for k in range(K):
        if perhe[k] == "kvartsiitti" and (yh[k].max() - yh[k].min()) < 30: tyyli[k] = tyylittele(np.array([[175, 170, 160]]))[0]
        elif perhe[k] == "kvartsiitti": tyyli[k] = (150, 148, 176) if yh[k].mean() > 150 else (118, 112, 156)
    kuva = tyyli[lab]
    kuva[~suomi] = MERI
    kuva[naapuri] = NAAPURI

    # Reunat: alueiden rajat ja valoreunus niiden sisäpuolella
    ero = np.sqrt(((tyyli[:, None, :] - tyyli[None, :, :]) ** 2).sum(-1))
    raja = np.zeros((H, W), bool); heikko = np.zeros((H, W), bool)
    vx = ero[lab[:, 1:], lab[:, :-1]]; vy = ero[lab[1:, :], lab[:-1, :]]
    raja[:, 1:] |= vx > 38; raja[1:, :] |= vy > 38
    heikko[:, 1:] |= (vx > 0) & (vx <= 38); heikko[1:, :] |= (vy > 0) & (vy <= 38)
    raja &= suomi; heikko &= suomi
    et = ndimage.distance_transform_edt(~raja)
    reunus = (et > 3) & (et < 9) & suomi
    kuva[reunus] = kuva[reunus] * 1.07 + 6
    varjo = (et >= 1.5) & (et <= 3) & suomi
    kuva[varjo] = kuva[varjo] * 0.88
    aika(t, "täytöt ja reunat")

    # Paperin ja siveltimen tekstuuri
    kohina = ndimage.gaussian_filter(rng.standard_normal((H // 4, W // 4)).astype(np.float32), 6)
    kohina = np.kron(kohina / (kohina.std() + 1e-6), np.ones((4, 4), np.float32))[:H, :W]
    hieno = ndimage.gaussian_filter(rng.standard_normal((H, W)).astype(np.float32), 1.2)
    hieno /= hieno.std() + 1e-6
    voima = np.where(suomi, 1.0, 0.35)
    kuva *= (1 + voima * (0.035 * kohina + 0.025 * hieno))[:, :, None]
    del hieno

    # 4. Meri: rannikon renkaat
    maa = suomi | naapuri
    em = ndimage.distance_transform_edt(~maa)
    for r0, r1, k in [(4, 10, 1.10), (16, 20, 1.06), (30, 33, 1.04)]:
        rr = (em > r0) & (em < r1); kuva[rr] = kuva[rr] * k + 4

    # 5. Vesistöt (järvet skannauksesta, naapureissa Natural Earth)
    vesi |= rasteroi(data["jarvet"]) & naapuri
    # --- Kivitiedot peliin: jokaisen pienen ruudun koostumus selitteen yksiköinä ---
    yref, yidx = [], []
    for i, (_, cs) in enumerate(YKSIKOT):
        for c in cs: yref.append(c); yidx.append(i)
    yref = np.array(yref, np.float32)
    yks_k = np.array([yidx[((yref - c) ** 2).sum(-1).argmin()] for c in yh])  # klusteri -> yksikkö
    yks = yks_k[lab].astype(np.int16)
    for i, alue in erikoisalueet(f, suomi).items():   # kuvioidut ja pienet yksiköt (vain pelidataan)
        yks[alue & ~vesi] = i
    yks[~suomi] = -1
    # Järvien alle päätellään kallioperä: lähimmän kivilajin arvo (laskettu 2 px/km -tarkkuudella)
    S = P // 2
    pien = yks[::S, ::S].copy()
    pien[vesi[::S, ::S]] = -1
    _, ind = ndimage.distance_transform_edt(pien < 0, return_indices=True)
    tayte = pien[ind[0], ind[1]]; del ind
    jy, jx = np.nonzero(vesi & suomi)
    yks[jy, jx] = tayte[np.minimum(jy // S, tayte.shape[0] - 1), np.minimum(jx // S, tayte.shape[1] - 1)]
    del jy, jx, tayte, pien
    tiedot = {"yksikot": [{"nimi": n, "vari": "#%02x%02x%02x" % tuple(int(v) for v in tyylittele(np.array(cs[0], np.float32)))}
                          for n, cs in YKSIKOT],
              "ruudut": {}}
    R = 20 * P
    for r in range(H // R):
        for c in range(W // R):
            blok = yks[r * R:(r + 1) * R, c * R:(c + 1) * R]
            b = blok[blok >= 0]
            if b.size < 0.05 * R * R: continue
            m = np.bincount(b, minlength=len(YKSIKOT)) / b.size
            # Harvinaiset malmikivet (pienet esiintymät) pidetään mukana jo 0,5 %:sta alkaen
            # vähintään 5 %:n osuudella, jotta niiden malmit näkyvät pelissä.
            harv = {i: max(m[i] * 100, 5.0) for i in HARVINAISET if m[i] >= 0.005}
            for i in harv: m[i] = 0
            m[m < 0.02] = 0                       # alle 2 %:n rippeet pois
            m[np.argsort(-m)[3 - len(harv):]] = 0 # korkeintaan 3 kivilajia ruutua kohden
            m = m / m.sum() * (100 - sum(harv.values()))   # yhteensä tasan 100 %
            for i, v in harv.items(): m[i] = v
            pros = np.floor(m).astype(int)
            for i in np.argsort(-(m - pros))[:100 - pros.sum()]: pros[i] += 1   # suurimmat jakojäännökset
            osat = [[int(i), int(v)] for i, v in enumerate(pros) if v > 0]
            tiedot["ruudut"][f"{r},{c}"] = sorted(osat, key=lambda x: -x[1])
    # 2 km:n kivikartta Geologin silmät -näkymään (enemmistö 16x16 pikselin lohkosta)
    B = 2 * P
    merk = "abcdefghijklmnop"
    rivit = []
    for y in range(H // B):
        blok = yks[y * B:(y + 1) * B].reshape(B, W // B, B).transpose(1, 0, 2).reshape(W // B, -1)
        rivi = ""
        for bb in blok:
            v = bb[bb >= 0]
            rivi += "." if v.size < bb.size * 0.5 else merk[np.bincount(v).argmax()]
        rivit.append(rivi)
    tiedot["kivikartta"] = rivit; tiedot["kivikartta_res"] = 2
    json.dump(tiedot, open(os.path.join(kohde, "kivitiedot.json"), "w"), ensure_ascii=False, separators=(",", ":"))
    del yks
    aika(t, "kivitiedot")

    kuva[vesi] = VESI
    ev = ndimage.distance_transform_edt(vesi)
    kuva[(ev > 2) & (ev < 6)] = VESI * 1.12 + 6
    kuva = np.clip(kuva, 0, 255).astype(np.uint8)
    aika(t, "vedet")

    # 6. Piirretyt kuviot ja viivat
    im = Image.fromarray(kuva); d = ImageDraw.Draw(im)
    mus = tuple(int(v) for v in MUSTE)
    sis = et > 10  # kuviot vain alueiden sisälle
    vapaa = sis & ~viiva & ~vesi & suomi
    if True:
        # kuvion valinta perheittäin
        lp = np.array([perhe[k] for k in range(K)])
        askel = 38
        for y in range(askel // 2, H, askel):
            for x in range(askel // 2, W, askel):
                px = int(x + rng.uniform(-askel * 0.4, askel * 0.4)); py = int(y + rng.uniform(-askel * 0.4, askel * 0.4))
                if px >= W or py >= H or not vapaa[py, px]: continue
                # vältä skannauksen omia kuvioita (viivoja lähellä)
                if viiva[max(0, py - 14):py + 14, max(0, px - 14):px + 14].any(): continue
                p = lp[lab[py, px]]
                pohja = tuple(int(v) for v in kuva[py, px])
                tumma = tuple(int(v * 0.62) for v in pohja)
                vaalea = tuple(min(255, int(v * 1.15 + 10)) for v in pohja)
                if rng.random() < 0.35: continue
                if p == "vihreakivi":  # pienet kuuset
                    h = rng.uniform(16, 24); w = h * 0.42
                    d.polygon([(px, py - h), (px + w, py), (px - w, py)], fill=(58, 78, 44), outline=mus, width=2)
                    d.line([(px, py), (px, py + 4)], fill=mus, width=2)
                elif p in ("graniitti", "rapakivi"):  # lohkareet
                    r = rng.uniform(5, 9)
                    d.ellipse([px - r, py - r * 0.75, px + r, py + r * 0.75], fill=vaalea, outline=mus, width=2)
                    d.arc([px - r * 0.6, py - r * 0.45, px + r * 0.3, py + r * 0.2], 200, 300, fill=mus, width=1)
                    if p == "rapakivi":  # rapakiven ovoidi: rengas
                        d.ellipse([px - r * 0.45, py - r * 0.35, px + r * 0.45, py + r * 0.35], outline=tumma, width=2)
                elif p == "granodioriitti":  # matalat kumpareet
                    w = rng.uniform(10, 16)
                    d.arc([px - w, py - w * 0.6, px + w, py + w * 0.6], 190, 350, fill=tumma, width=2)
                elif p == "liuske":  # liuskeisuus: aaltoviiva
                    w = rng.uniform(10, 16)
                    pts = [(px - w + i * w / 4, py + (3 if i % 2 else -3)) for i in range(9)]
                    d.line(pts, fill=tumma, width=2, joint="curve")
                elif p == "kvartsiitti":  # kide
                    r = rng.uniform(5, 8)
                    d.polygon([(px, py - r * 1.4), (px + r * 0.7, py), (px, py + r * 0.6), (px - r * 0.7, py)], fill=vaalea, outline=mus, width=2)
                elif p == "emaksinen":  # tummat pisteet
                    for _ in range(3):
                        qx, qy = px + rng.uniform(-8, 8), py + rng.uniform(-8, 8)
                        d.ellipse([qx - 2.5, qy - 2.5, qx + 2.5, qy + 2.5], fill=tumma)
                elif p == "pohjagneissi":  # lyhyet juovat
                    w = rng.uniform(7, 11)
                    d.line([(px - w, py - 2), (px + w, py - 4)], fill=tumma, width=2)
    aika(t, "kuviot")

    kuva = np.asarray(im).astype(np.float32)
    # Skannauksen viivat (liuskeisuus, siirrokset, symbolit) musteella
    v = ndimage.binary_dilation(viiva, iterations=1)
    kuva[v] = kuva[v] * 0.25 + MUSTE * 0.75
    # Alueiden rajat ja vesien rannat musteella
    rv = ndimage.binary_dilation(raja, iterations=1)
    kuva[rv] = kuva[rv] * 0.42 + MUSTE * 0.58
    kuva[heikko & ~rv] = kuva[heikko & ~rv] * 0.8
    vr = vesi ^ ndimage.binary_erosion(vesi, iterations=2)
    kuva[vr] = kuva[vr] * 0.3 + MUSTE * 0.7
    kuva = np.clip(kuva, 0, 255).astype(np.uint8)
    im = Image.fromarray(kuva); d = ImageDraw.Draw(im)

    # 7. Naapurimaiden puut ja usva, meren aallot
    naap_sis = ndimage.binary_erosion(naapuri, iterations=10) & ~vesi
    ndimage_kohina = ndimage.gaussian_filter(rng.standard_normal((H // 64 + 1, W // 64 + 1)), 2.0)
    puut = []
    for _ in range(140000):
        x, y = int(rng.uniform(0, W)), int(rng.uniform(0, H))
        if naap_sis[y, x]:
            if ndimage_kohina[y // 64, x // 64] > 0.0: puut.append((y, x))
        elif em[y, x] > 40 and rng.random() < 0.08:
            l = rng.uniform(18, 30)
            d.line([(x, y), (x + l * 0.5, y - 4), (x + l, y)], fill=(130, 168, 162), width=3, joint="curve")
    for y, x in sorted(puut):
        h = rng.uniform(22, 34); w = h * 0.36
        sav = (58, 72, 46) if rng.random() < 0.6 else (72, 88, 56)
        d.polygon([(x, y - h), (x + w, y), (x - w, y)], fill=sav, outline=(34, 40, 26), width=2)
    kuva = np.asarray(im).astype(np.float32)
    kuva[naapuri] = kuva[naapuri] * 0.7 + MERI * 0.3   # usva
    # rantaviivat
    rs = suomi ^ ndimage.binary_erosion(suomi, iterations=3)
    kuva[rs] = MUSTE
    rn = naapuri ^ ndimage.binary_erosion(naapuri, iterations=2)
    kuva[rn & ~suomi] = kuva[rn & ~suomi] * 0.4 + MUSTE * 0.6
    im = Image.fromarray(np.clip(kuva, 0, 255).astype(np.uint8))
    aika(t, "viimeistely")

    im = im.resize(((E1 - E0) * LOPPU, (N1 - N0) * LOPPU), Image.LANCZOS)
    im.save(os.path.join(kohde, "pohjakartta.webp"), quality=84, method=6)
    aika(t, f"tallennettu {os.path.getsize(os.path.join(kohde, 'pohjakartta.webp')) // 1024} kt")

if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
