"""Suomen törmäyskraatterit laudalle: public/kraatterit.json

Koordinaatit: Wikipedia, Impact structures in Finland.
Läpimitat ja iät: käyttäjän antama taulukko (Suomen törmäyskraatterit, varmistumisjärjestys).
"""
import json
from pyproj import Transformer

E0, N1 = 3060, 7800
T = Transformer.from_crs("EPSG:4326", "EPSG:2393", always_xy=True)
KRAATTERIT = [
    # nro, nimi, lat, lon, läpimitta km (piirtoon), läpimitta teksti, ikä teksti, tunnistettu
    (1, "Lappajärvi", 63.1444, 23.6508, 17, "17 km (15–24)", "76,2 ± 0,29 milj. v.", 1967),
    (2, "Sääksjärvi", 61.4066, 22.3792, 5, "5 km", "602 ± 17 milj. v.", 1969),
    (3, "Söderfjärden", 63.0039, 21.5579, 5.5, "5,5 km (4,4–6)", "yli 640 milj. v.", 1978),
    (4, "Iso-Naakkima", 62.2023, 27.1252, 3, "3 km (2,4–3)", "n. 1200 milj. v.", 1990),
    (5, "Lumparn", 60.1429, 20.1215, 9, "9 km (8,5–10)", "530–1570 milj. v.", 1993),
    (6, "Suvasvesi N (Kukkarinselkä)", 62.6530, 28.1786, 3.5, "3,5 km (3–5)", "85 ± 1,2 milj. v.", 1995),
    (7, "Karikkoselkä", 62.2212, 25.2459, 1.5, "1,5 km (1,4–2,4)", "n. 245 milj. v.", 1994),
    (8, "Saarijärvi", 65.2915, 28.3894, 2.1, "2,1 km (1,6–2,8)", "600–1980 milj. v.", 1997),
    (9, "Paasselkä", 62.1549, 29.4008, 10, "10 km (7–12,5)", "228,7 ± 3,0 milj. v.", 1999),
    (10, "Suvasvesi S (Haapaselkä)", 62.5924, 28.2143, 3.8, "3,8 km (3,5–4,2)", "710–1400 milj. v.", 2000),
    (11, "Keurusselkä", 62.1302, 24.6327, 14, "14 km (9–30)", "1144 ± 10 milj. v.", 2003),
    (12, "Summanen", 62.6479, 25.3782, 2.6, "2,6 km", "alle 1880 milj. v.", 2017),
]
out = []
for nro, nimi, lat, lon, d, dt, ika, v in KRAATTERIT:
    x, y = T.transform(lon, lat)
    out.append({"nro": nro, "nimi": nimi, "x": round(x / 1000 - E0, 2), "y": round(N1 - y / 1000, 2),
                "lapimitta": d, "lapimitta_teksti": dt, "ika": ika, "tunnistettu": v})
json.dump(out, open("public/kraatterit.json", "w"), ensure_ascii=False, indent=1)
print(out[0])
