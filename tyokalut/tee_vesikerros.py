"""Vesikerros satunnaiselle kallioperälle: pohjakartta.webp, josta Suomen kallioalueet on
tehty läpinäkyviksi. Jäljelle jäävät meri, naapurimaat, järvet rantaviivoineen ja rannikon
musteviiva. Selain piirtää arvotun kallioperän tämän kerroksen alle (public/satunnainen.js).

Lisäksi public/maski.json: 2 km:n maski (1 = Suomen maata, 2 = järvi) arvontaa varten.

Käyttö (tee_kartta.py ja tee_pohjakartta.py ensin):
  python3 tyokalut/tee_vesikerros.py <kallioperakartta.jpg> public/
"""
import json, os, sys
import numpy as np
from PIL import Image
from scipy import ndimage

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from tee_pohjakartta import P, LOPPU, E0, E1, N0, N1, SOV, W, H, rasteroi

Image.MAX_IMAGE_PIXELS = None


def main(skannaus, kohde):
    data = json.load(open(os.path.join(kohde, "kartta.json")))
    sc = np.asarray(Image.open(skannaus).convert("RGB"))
    # Sama näytteistys ja järvien tunnistus kuin tee_pohjakartta.py:ssä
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
    suomi = rasteroi(data["suomi"])
    f = a.astype(np.float32); lum = f.mean(-1); sat = f.max(-1) - f.min(-1)
    del a, f
    vesi = (lum > 222) & (sat < 20) & suomi
    vesi = ndimage.binary_opening(vesi, iterations=1)
    vesi = ndimage.binary_propagation(vesi, mask=(lum > 198) & (sat < 34) & suomi)
    vesi = ndimage.binary_closing(vesi, iterations=2) & suomi
    rs = suomi ^ ndimage.binary_erosion(suomi, iterations=3)       # rannikon musteviiva
    nakyva = ~suomi | vesi | rs
    # Läpinäkyvyys 8 px/km -> 4 px/km keskiarvona (pehmeät reunat)
    s = P // LOPPU
    alfa = nakyva.reshape(H // s, s, W // s, s).mean((1, 3))
    pohja = Image.open(os.path.join(kohde, "pohjakartta.webp")).convert("RGB")
    rgba = np.dstack([np.asarray(pohja), (alfa * 255).round().astype(np.uint8)])
    Image.fromarray(rgba, "RGBA").save(os.path.join(kohde, "vesikerros.webp"), quality=84, method=6)
    print("vesikerros.webp", os.path.getsize(os.path.join(kohde, "vesikerros.webp")) // 1024, "kt")

    # 2 km maski: enemmistö 16x16 lohkosta
    B = 2 * P
    hh, ww = H // B, W // B
    maa = suomi[:hh * B, :ww * B].reshape(hh, B, ww, B).mean((1, 3)) >= 0.5
    jarvi = vesi[:hh * B, :ww * B].reshape(hh, B, ww, B).mean((1, 3)) >= 0.5
    rivit = ["".join("." if not maa[y, x] else ("~" if jarvi[y, x] else "#") for x in range(ww)) for y in range(hh)]
    json.dump({"res": 2, "rivit": rivit}, open(os.path.join(kohde, "maski.json"), "w"), separators=(",", ":"))
    print("maski.json", hh, "x", ww)


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
