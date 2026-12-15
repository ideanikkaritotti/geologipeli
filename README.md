# Geologipeli

Online-moninpeli selaimessa: pelaajat ovat geologeja, jotka etsivät Suomen kallioperästä arvometalleja (kulta, kupari, nikkeli, uraani…), perustavat kaivoksia, myyvät malmia, huolehtivat asukkaiden tyytyväisyydestä ja kampittavat toisiaan luonnonsuojelualueilla.

## Nykytila (pohja)
- Cloudflare Worker palvelee pelin (`public/`).
- Jokainen pelihuone on oma Durable Object (`src/index.js`), joka välittää pelaajien liikkeet ja chatin WebSocketilla reaaliajassa.
- Pelilautana Suomen kallioperäkartta (`public/kartta.jpg`).

## Kehitys
```
npm install
npm run dev      # http://localhost:8787
npm run deploy   # julkaisee Cloudflareen (vaatii kirjautumisen: npx wrangler login)
```

## Kartta-aineisto
`public/kartta.json` (ruudukko, rajat, kaupungit) ja `public/pohjakartta.webp` (kuvitettu kallioperä) tehdään skripteillä:
```
pip install numpy pillow pyproj shapely scipy
python3 tyokalut/tee_kartta.py <natural-earth-geojson-hakemisto> <kallioperakartta.jpg> public/
python3 tyokalut/tee_pohjakartta.py <kallioperakartta.jpg> public/   # n. 4 min
```
Rantaviivat, järvet, joet ja kaupungit: [Natural Earth](https://www.naturalearthdata.com/) (public domain).
Kivilajit: Suomen kallioperäkartta 1:1 000 000, kohdistettu KKJ-koordinaatistoon (EPSG:2393).
Pieni ruutu = 20 × 20 km, iso ruutu = 3 × 3 pientä = 60 × 60 km.

## Vuorot ja säännöt

Pelisäännöt ovat palvelimella `src/saannot.js` (vuorot, liikkuminen, toiminnot, piilotetut esiintymät).
Selaimen puoli on `public/vuorot.js`. Lauta-aineisto sääntöjä varten (kaupunkien ruudut, radat,
kraatterit, puistot, kivilajien malmipotentiaali) tehdään komennolla `node tyokalut/tee_pelilauta.mjs`
-> `public/pelilauta.json`.
