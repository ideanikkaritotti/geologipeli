"""Suomen kansallispuistot laudalle: public/kansallispuistot.json

Lähde: Wikipedia, List of national parks of Finland (keskipiste, pinta-ala, perustamisvuosi).
Tarkkoja rajoja ei ole saatavilla tästä ympäristöstä, joten puisto kuvataan saman
pinta-alan ympyränä; kolme suurta Lapin puistoa on muotoiltu karkeasti ellipseiksi.
Ruutu kuuluu puistoon, jos >= 25 % siitä on puiston alueella. Jokainen puisto saa
vähintään keskipisteensä ruudun.
"""
import json, math
from pyproj import Transformer
from shapely.geometry import Point, box
from shapely import affinity

E0, N1, PIENI = 3060, 7800, 20
T = Transformer.from_crs("EPSG:4326", "EPSG:2393", always_xy=True)
PUISTOT = [  # nimi, lat, lon, km², perustettu
    ("Saaristomeren kansallispuisto", 59.91472, 21.87750, 500, 1982), ("Perämeren kansallispuisto", 65.617, 24.317, 157, 1991),
    ("Selkämeren kansallispuisto", 61.53500, 21.56389, 913, 2011), ("Itäisen Suomenlahden kansallispuisto", 60.28472, 27.27389, 6.7, 1982),
    ("Tammisaaren saariston kansallispuisto", 59.82278, 23.45417, 52, 1989), ("Helvetinjärven kansallispuisto", 62.033, 23.850, 49.8, 1982),
    ("Hiidenportin kansallispuisto", 63.87278, 29.05861, 45, 1982), ("Hossan kansallispuisto", 65.48972, 29.32361, 110, 2017),
    ("Isojärven kansallispuisto", 61.69833, 25.01083, 19, 1982), ("Kauhanevan-Pohjankankaan kansallispuisto", 62.17917, 22.40639, 57, 1982),
    ("Kolin kansallispuisto", 63.05750, 29.88722, 30, 1991), ("Koloveden kansallispuisto", 62.25750, 28.81667, 23, 1990),
    ("Kurjenrahkan kansallispuisto", 60.72056, 22.38361, 29, 1998), ("Lauhanvuoren kansallispuisto", 62.15194, 22.17500, 53, 1982),
    ("Leivonmäen kansallispuisto", 61.933, 26.033, 29, 2003), ("Lemmenjoen kansallispuisto", 68.500, 25.500, 2850, 1956),
    ("Liesjärven kansallispuisto", 60.68056, 23.85833, 22, 1956), ("Linnansaaren kansallispuisto", 62.11056, 28.50944, 38, 1956),
    ("Nuuksion kansallispuisto", 60.30750, 24.49917, 45, 1994), ("Oulangan kansallispuisto", 66.37556, 29.33861, 270, 1956),
    ("Päijänteen kansallispuisto", 61.38667, 25.39333, 14, 1993), ("Pallas-Yllästunturin kansallispuisto", 68.15889, 24.04028, 1020, 2005),
    ("Patvinsuon kansallispuisto", 63.11139, 30.70444, 105, 1982), ("Petkeljärven kansallispuisto", 62.583, 31.183, 6, 1956),
    ("Puurijärven ja Isonsuon kansallispuisto", 61.24917, 22.56694, 27, 1993), ("Pyhä-Häkin kansallispuisto", 62.84556, 25.47250, 13, 1956),
    ("Pyhä-Luoston kansallispuisto", 67.06639, 26.97361, 142, 2005), ("Repoveden kansallispuisto", 61.183, 26.883, 15, 2003),
    ("Riisitunturin kansallispuisto", 66.233, 28.500, 77, 1982), ("Rokuan kansallispuisto", 64.55611, 26.51000, 4.3, 1956),
    ("Salamajärven kansallispuisto", 63.267, 24.750, 62, 1982), ("Sallan kansallispuisto", 66.800, 28.850, 99.83, 2022),
    ("Seitsemisen kansallispuisto", 61.933, 23.433, 45.5, 1982), ("Sipoonkorven kansallispuisto", 60.31500, 25.21889, 18.6, 2011),
    ("Etelä-Konneveden kansallispuisto", 62.55833, 26.64722, 15.44, 2014), ("Syötteen kansallispuisto", 65.74750, 27.91194, 299, 2000),
    ("Teijon kansallispuisto", 60.22389, 22.96028, 33.85, 2015), ("Tiilikkajärven kansallispuisto", 63.667, 28.300, 34, 1982),
    ("Torronsuon kansallispuisto", 60.733, 23.617, 25.5, 1990), ("Urho Kekkosen kansallispuisto", 68.21806, 28.14028, 2550, 1983),
    ("Valkmusan kansallispuisto", 60.567, 26.733, 17, 1996),
]
# Suurten puistojen karkea muoto: (keski-lat, keski-lon, puoliakseli itä-länsi km, pohjois-etelä km, kierto astetta)
MUODOT = {
    "Pallas-Yllästunturin kansallispuisto": (67.95, 24.10, 9, 42, 0),
    "Urho Kekkosen kansallispuisto": (68.28, 28.25, 26, 31, 0),
    "Lemmenjoen kansallispuisto": (68.62, 25.45, 42, 21, 20),
}

def main():
    kartta = json.load(open("public/kartta.json"))
    ruudut = kartta["ruudut"]
    maa = lambda r, k: 0 <= r < len(ruudut) and 0 <= k < len(ruudut[0]) and ruudut[r][k] != "."
    out = []
    for nimi, lat, lon, ala, vuosi in PUISTOT:
        if nimi in MUODOT:
            clat, clon, a, b, rot = MUODOT[nimi]
            x, y = T.transform(clon, clat); x, y = x / 1000 - E0, N1 - y / 1000
            muoto = affinity.rotate(affinity.scale(Point(x, y).buffer(1, 64), a, b), rot)
        else:
            x, y = T.transform(lon, lat); x, y = x / 1000 - E0, N1 - y / 1000
            muoto = Point(x, y).buffer(math.sqrt(ala / math.pi), 64)
        cx, cy = muoto.centroid.x, muoto.centroid.y
        osat = []
        for r in range(int(muoto.bounds[1] // PIENI), int(muoto.bounds[3] // PIENI) + 1):
            for k in range(int(muoto.bounds[0] // PIENI), int(muoto.bounds[2] // PIENI) + 1):
                if maa(r, k) and muoto.intersection(box(k * PIENI, r * PIENI, (k + 1) * PIENI, (r + 1) * PIENI)).area >= 0.25 * PIENI ** 2:
                    osat.append([r, k])
        kr, kk = int(cy // PIENI), int(cx // PIENI)
        if not maa(kr, kk):  # meripuisto: lähin maaruutu
            kr, kk = min(((r, k) for r in range(kr - 3, kr + 4) for k in range(kk - 3, kk + 4) if maa(r, k)),
                         key=lambda p: (p[0] + 0.5 - cy / PIENI) ** 2 + (p[1] + 0.5 - cx / PIENI) ** 2)
        if [kr, kk] not in osat: osat.append([kr, kk])
        lyhyt = {"Lemmenjoen kansallispuisto": "Lemmenjoki", "Urho Kekkosen kansallispuisto": "Urho Kekkonen",
                 "Pallas-Yllästunturin kansallispuisto": "Pallas-Yllästunturi", "Selkämeren kansallispuisto": "Selkämeri"}.get(nimi)
        out.append({"nimi": nimi, "lyhyt": lyhyt, "ala": ala, "perustettu": vuosi, "keski": [kr, kk], "ruudut": osat})
    json.dump(out, open("public/kansallispuistot.json", "w"), ensure_ascii=False, separators=(",", ":"))
    for p in sorted(out, key=lambda p: -len(p["ruudut"]))[:8]: print(p["nimi"], len(p["ruudut"]))
    print(len(out), "puistoa,", sum(len(p["ruudut"]) for p in out), "ruutua")

main()
