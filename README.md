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
