// Satunnainen kallioperä: joka peli arpoo Suomen kartalle uuden kallioperän siemenluvusta.
// Sama siemen tuottaa aina saman kartan, joten huoneen kaikki pelaajat näkevät saman laudan.
//
// Pelattavuussäännöt:
// - Pohja on rakennuskiveä: idässä ja pohjoisessa pohjagneissiä, lännessä ja etelässä
//   granodioriittia (raja kiemurtelee ja siirtyy joka pelissä), etelässä muutama rapakivialue.
// - Malmikivet arvotaan minne tahansa. Ne kasautuvat muutamaan "malmiprovinssiin", ja
//   jokaisella malmilla on omat suosikkiprovinssinsa, joten esim. kultaa ei aina löydy etelästä.
// - Harvinaiset kivet ovat harvoja, pieniä esiintymiä (kuten oikeassa kartassa), yleisemmät
//   ovat pidempiä vyöhykkeitä ja isoja plutoneita.
//
// Kivilajien indeksit ovat kivitiedot.json:n yksiköt (0 Kaledonidit … 13 Pohjagneissi).

const KIVI = { KALEDONIDIT: 0, JOTUNINEN: 1, RAPAKIVI: 2, DIABAASI: 3, GRANIITTI: 4, GRANODIORIITTI: 5, GABRO: 6,
  SERPENTINIITTI: 7, METABASALTTI: 8, KIILLELIUSKE: 9, KVARTSIITTI: 10, KERROSINTRUUSIO: 11, KARBONATIITTI: 12, POHJAGNEISSI: 13 };

// Kivilajit, jotka arvotaan pienipiirteisenä mosaiikkina (kuten oikeassa kartassa):
// jokaiselle oma venytetty kohinakenttä, jonka korkeimmat kohdat (osuus-kvantiili) saavat kivilajin.
// mitta: vaihtelun mittakaava km, venytys: kuinka paljon pidempiä kuin leveitä vyöhykkeet ovat,
// prov: kuinka voimakkaasti kivilaji kasautuu malmiprovinsseihin (harvinaiset lähes vain niihin),
// alue: laajojen vyöhykkeiden voimakkuus (tiheät ja tyhjät seudut). Järjestys = maalausjärjestys.
const MOSAIIKKI = [
  { i: KIVI.KIILLELIUSKE, osuus: 0.18, mitta: 16, venytys: 3.2, prov: 0.2, alue: 0.22 },
  { i: KIVI.GRANIITTI, osuus: 0.09, mitta: 8, venytys: 1.8, prov: 0.1, alue: 0.2 },
  { i: KIVI.METABASALTTI, osuus: 0.024, mitta: 12, venytys: 3.5, prov: 1.1, alue: 0.1 },
  { i: KIVI.KVARTSIITTI, osuus: 0.013, mitta: 9, venytys: 3, prov: 0.9, alue: 0.1 },
  { i: KIVI.GABRO, osuus: 0.011, mitta: 6, venytys: 1.6, prov: 1.0, alue: 0.1 },
  { i: KIVI.DIABAASI, osuus: 0.006, mitta: 7, venytys: 1.5, prov: 0.9, alue: 0.1 },
  { i: KIVI.KERROSINTRUUSIO, osuus: 0.003, mitta: 6, venytys: 2.2, prov: 1.6, alue: 0 },
  { i: KIVI.SERPENTINIITTI, osuus: 0.0007, mitta: 3, venytys: 2.5, prov: 1.6, alue: 0 },
];

function satunnainenSiemen() { return 1 + Math.floor(Math.random() * 999999); }

function mulberry(a) {
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// Arvokohina (value noise) välillä noin -1…1 ja sen oktaavisumma
function teeKohina(rnd) {
  const p = new Uint8Array(512), v = new Float32Array(256);
  for (let i = 0; i < 256; i++) { p[i] = i; v[i] = rnd() * 2 - 1; }
  for (let i = 255; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; }
  for (let i = 0; i < 256; i++) p[i + 256] = p[i];
  const h = (x, y) => v[p[p[x & 255] + (y & 255)]];
  const kohina = (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
    const u = xf * xf * (3 - 2 * xf), w = yf * yf * (3 - 2 * yf);
    const a = h(xi, yi), b = h(xi + 1, yi), c = h(xi, yi + 1), d = h(xi + 1, yi + 1);
    return a + (b - a) * u + (c - a) * w + (a - b - c + d) * u * w;
  };
  kohina.fbm = (x, y, oktaavit = 3, vahvistus = 0.5) => {
    let s = 0, amp = 1, norm = 0;
    for (let o = 0; o < oktaavit; o++) { s += amp * kohina(x, y); norm += amp; amp *= vahvistus; x = x * 2 + 17.3; y = y * 2 + 9.1; }
    return s / norm;
  };
  return kohina;
}

// Arpoo kallioperän 1 km:n ruudukolle. maski: {res: 2, rivit} ("." meri/ulkomaa, "#" maa, "~" järvi).
// Palauttaa {L, K, res, kivi: Uint8Array (255 = ei maata)}.
function arvoKalliopera(siemen, maski) {
  const res = 1, jako = maski.res / res;
  const K = maski.rivit.length * jako, L = maski.rivit[0].length * jako;
  const rnd = mulberry(siemen * 2654435761), kohina = teeKohina(rnd);
  const kivi = new Uint8Array(L * K).fill(255);
  const maat = [];
  for (let r = 0; r < K; r++) for (let c = 0; c < L; c++) if (maski.rivit[(r / jako) | 0][(c / jako) | 0] !== ".") { maat.push(r * L + c); kivi[r * L + c] = 0; }
  const N = maat.length;
  const valilta = ([a, b]) => a + rnd() * (b - a);
  const kmX = (c) => (c + 0.5) * res, kmY = (r) => (r + 0.5) * res;

  // Rakenteellinen kehys: koko kartalla yksi vallitseva suuntaus (liuskeisuus), jota laaja
  // kohina taivuttaa. Jokaiselle maaruudulle venytetyt koordinaatit u (pitkin) ja v (poikki).
  const suunta = -0.55 + (rnd() - 0.5) * 0.7, cs = Math.cos(suunta), sn = Math.sin(suunta);
  const U = new Float32Array(N), V = new Float32Array(N), X = new Float32Array(N), Y = new Float32Array(N);
  for (let n = 0; n < N; n++) {
    const i = maat[n], x = kmX(i % L), y = kmY((i / L) | 0);
    const xw = x + 95 * kohina.fbm(x / 190 + 11, y / 190, 3), yw = y + 95 * kohina.fbm(x / 190, y / 190 + 23, 3);
    X[n] = x; Y[n] = y; U[n] = xw * cs + yw * sn; V[n] = -xw * sn + yw * cs;
  }
  const venytetty = (k, n, mitta, venytys, okt = 4) => k.fbm(U[n] / (mitta * venytys), V[n] / mitta, okt, 0.62);

  // 1. Pohja: arkeeinen raja (pohjagneissi koillisessa) kiemurtelee, sormeilee ja siirtyy joka pelissä
  const ax = 300, ay = 600, kulma = Math.atan2(380, 340) + (rnd() - 0.5) * 0.35;
  const nx = Math.sin(kulma), ny = -Math.cos(kulma), siirto = (rnd() - 0.5) * 90;
  const kp0 = teeKohina(rnd);
  for (let n = 0; n < N; n++) {
    const x = X[n], y = Y[n];
    const s = (x - ax) * nx + (y - ay) * ny + siirto + 55 * kohina.fbm(x / 200, y / 200) + 40 * venytetty(kp0, n, 14, 2.5);
    kivi[maat[n]] = s > 0 ? KIVI.POHJAGNEISSI : KIVI.GRANODIORIITTI;
  }

  // Maalaa yksi kappale (rapakivi, hiekkakivi, Kaledonidit, diabaasijuonet, karbonatiitti):
  // ellipsi, jota voi taivuttaa ja jonka reunaa fraktaalikohina rikkoo
  function maalaa(i, cx, cy, a, b, th, muoto) {
    const cs = Math.cos(th), sn = Math.sin(th), taivutus = muoto === "juoni" ? (rnd() - 0.5) * 0.5 : 0;
    const rosoisuus = muoto === "juoni" ? 0.25 : 0.55, mittakaava = Math.max(b * 0.9, 2.5), oma = rnd() * 100;
    const R = a + b + 4, c0 = Math.max(0, Math.floor((cx - R) / res)), c1 = Math.min(L - 1, Math.ceil((cx + R) / res));
    const r0 = Math.max(0, Math.floor((cy - R) / res)), r1 = Math.min(K - 1, Math.ceil((cy + R) / res));
    let n = 0;
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
      const j = r * L + c;
      if (kivi[j] === 255) continue;
      const dx = kmX(c) - cx, dy = kmY(r) - cy;
      const u = dx * cs + dy * sn, v = -dx * sn + dy * cs - taivutus * a * Math.sin((u / a) * Math.PI);
      const d = (u / a) ** 2 + (v / b) ** 2 + rosoisuus * kohina.fbm(kmX(c) / mittakaava + oma, kmY(r) / mittakaava, 4, 0.6);
      if (d < 1) { kivi[j] = i; n++; }
    }
    return n;
  }
  const satunnainenMaa = () => { const n = Math.floor(rnd() * N); return [X[n], Y[n]]; };

  // 2. Malmiprovinssit: 4–6 aluetta, joihin malmikivet kasautuvat. Jokaisella kivilajilla on
  // omat suosikkiprovinssinsa (osa provinsseista ei anna sitä lainkaan).
  const provinssit = [];
  for (let n = 4 + Math.floor(rnd() * 3); n > 0; n--) { const [x, y] = satunnainenMaa(); provinssit.push({ x, y, s: valilta([40, 85]) }); }
  const provinssikentta = () => {
    let w = provinssit.map(() => (rnd() < 0.55 ? 0.4 + 0.6 * rnd() : 0));
    if (!w.some((p) => p > 0)) w[Math.floor(rnd() * w.length)] = 1;
    const kentta = new Float32Array(N);
    for (let n = 0; n < N; n++) {
      let m = 0;
      for (let k = 0; k < provinssit.length; k++) {
        if (!w[k]) continue;
        const p = provinssit[k], d2 = (X[n] - p.x) ** 2 + (Y[n] - p.y) ** 2;
        if (d2 < 9 * p.s * p.s) m = Math.max(m, w[k] * Math.exp(-d2 / (2 * p.s * p.s)));
      }
      kentta[n] = m;
    }
    return { kentta, w };
  };

  // 3. Mosaiikki: jokaisen kivilajin kentän korkeimmat kohdat (osuus maasta) saavat kivilajin
  const F = new Float32Array(N);
  const mosaiikki = (e) => {
    const k = teeKohina(rnd), ka = teeKohina(rnd), { kentta } = provinssikentta();
    for (let n = 0; n < N; n++)
      F[n] = venytetty(k, n, e.mitta, e.venytys) + e.alue * ka.fbm(X[n] / 160, Y[n] / 160, 2) + e.prov * kentta[n];
    const raja = Float32Array.from(F).sort()[Math.floor(N * (1 - e.osuus))];
    for (let n = 0; n < N; n++) if (F[n] > raja) kivi[maat[n]] = e.i;
  };
  mosaiikki(MOSAIIKKI[0]);   // kiilleliuske
  mosaiikki(MOSAIIKKI[1]);   // graniitti

  // Rapakivi: 1–4 isoa yhtenäistä batoliittia Etelä-Suomessa, jotuninen hiekkakivi 1–2 altaana
  for (let n = 1 + Math.floor(rnd() * 4); n > 0; n--) {
    let x, y, yrita = 0;
    do { [x, y] = satunnainenMaa(); } while (y < 820 && ++yrita < 200);
    const a = valilta([14, 42]);
    maalaa(KIVI.RAPAKIVI, x, y, a, a * valilta([0.7, 1]), rnd() * Math.PI, "pluto");
    // pienet satelliittimassiivit reunoilla
    for (let m = Math.floor(rnd() * 4); m > 0; m--) {
      const gk = rnd() * Math.PI * 2, et = a * valilta([1.1, 1.8]), b = a * valilta([0.12, 0.3]);
      maalaa(KIVI.RAPAKIVI, x + Math.cos(gk) * et, y + Math.sin(gk) * et, b, b * valilta([0.6, 1]), rnd() * Math.PI, "pluto");
    }
  }
  for (let n = 1 + Math.floor(rnd() * 2); n > 0; n--) {
    let x, y, yrita = 0;
    do { [x, y] = satunnainenMaa(); } while (y < 500 && ++yrita < 200);
    const a = valilta([12, 30]);
    maalaa(KIVI.JOTUNINEN, x, y, a, a * valilta([0.3, 0.5]), suunta + (rnd() - 0.5) * 0.6, "linssi");
  }
  // Kaledonidit: vuoristo on vain käsivarren kärjessä, mutta joka toisessa pelissä
  if (rnd() < 0.5) { const a = valilta([25, 50]); maalaa(KIVI.KALEDONIDIT, 200, 128, a, a * 0.55, Math.atan2(80, 108), "linssi"); }

  // Malmikivet mosaiikkina provinssien ympärille
  for (const e of MOSAIIKKI.slice(2)) mosaiikki(e);
  // Diabaasijuonet: pitkiä kapeita juonia, usein parvina
  for (let n = 3 + Math.floor(rnd() * 4); n > 0; n--) {
    const [x, y] = satunnainenMaa(), th = rnd() * Math.PI;
    for (let m = 1 + Math.floor(rnd() * 3); m > 0; m--)
      maalaa(KIVI.DIABAASI, x + (rnd() - 0.5) * 30, y + (rnd() - 0.5) * 30, valilta([20, 80]), valilta([0.7, 1.4]), th + (rnd() - 0.5) * 0.2, "juoni");
  }
  // Karbonatiitti: 1–2 pientä pyöreää kompleksia
  for (let n = 1 + Math.floor(rnd() * 2); n > 0; n--) {
    const [x, y] = satunnainenMaa(), a = valilta([2.5, 5]);
    maalaa(KIVI.KARBONATIITTI, x, y, a, a * valilta([0.6, 1]), rnd() * Math.PI, "pluto");
  }
  return { L, K, res, kivi, suunta };
}

// --- Yksinkertainen lauta: jokainen pieni ruutu on kokonaan yhtä kivilajia ---
// Kivilajien määrät seuraavat oikean Suomen kallioperän pinta-alaosuuksia (osuudet: kivilajin
// indeksi -> osuus), ja jokaista kivilajia on vähintään yksi ruutu. Ensin kivilajit jaetaan
// ruutuihin sattumanvaraisesti, sitten ruutuja vaihdetaan keskenään niin, että sama kivilaji
// on hieman todennäköisemmin naapurissa (vaihdot eivät muuta kivilajien määriä).
const YKSINK_VETO = 0.7;    // naapurivedon voimakkuus: 0 = täysin satunnainen, isompi = isommat laikut

function arvoYksinkertainen(siemen, maski, pieni, osuudet) {
  const res = 1, jako = maski.res / res;
  const K = maski.rivit.length * jako, L = maski.rivit[0].length * jako, n = pieni / res;
  const rnd = mulberry(siemen * 2654435761 + 12345);
  const kivi = new Uint8Array(L * K).fill(255);
  const maata = (r, c) => maski.rivit[(r / jako) | 0][(c / jako) | 0] !== ".";
  // Maaruudut (ruudut, joissa on vähänkin maata) ja niiden naapurit
  const RK = Math.ceil(K / n), CK = Math.ceil(L / n), indeksi = new Int32Array(RK * CK).fill(-1), ruudut = [];
  for (let R = 0; R < RK; R++) for (let C = 0; C < CK; C++) {
    let on = false;
    for (let r = R * n; r < Math.min(K, (R + 1) * n) && !on; r++) for (let c = C * n; c < Math.min(L, (C + 1) * n); c++) if (maata(r, c)) { on = true; break; }
    if (on) { indeksi[R * CK + C] = ruudut.length; ruudut.push([R, C]); }
  }
  const N = ruudut.length;
  const naapurit = ruudut.map(([R, C]) => [[1, 0], [-1, 0], [0, 1], [0, -1]]
    .map(([dr, dc]) => (R + dr >= 0 && R + dr < RK && C + dc >= 0 && C + dc < CK ? indeksi[(R + dr) * CK + C + dc] : -1)).filter((j) => j >= 0));
  // Ruutumäärät suurimpien jakojäännösten menetelmällä, vähintään 1 jokaiselle kivilajille
  const lajit = Object.keys(osuudet).map(Number).filter((i) => osuudet[i] > 0);
  const summa = lajit.reduce((s, i) => s + osuudet[i], 0);
  const maarat = new Map(lajit.map((i) => [i, 1]));
  const vapaa = N - lajit.length, tavoite = lajit.map((i) => [i, (osuudet[i] / summa) * N]);
  let jaettu = 0;
  for (const [i, t] of tavoite) { const m = Math.max(0, Math.floor(t) - 1); maarat.set(i, 1 + m); jaettu += m; }
  tavoite.sort((a, b) => (b[1] - Math.floor(b[1])) - (a[1] - Math.floor(a[1])));
  for (let q = 0; jaettu < vapaa; q++, jaettu++) { const i = tavoite[q % tavoite.length][0]; maarat.set(i, maarat.get(i) + 1); }
  for (; jaettu > vapaa; jaettu--) { const i = [...maarat].sort((a, b) => b[1] - a[1])[0][0]; maarat.set(i, maarat.get(i) - 1); }
  // Satunnainen jako (sekoitus)
  const laji = new Uint8Array(N);
  let q = 0;
  for (const [i, m] of maarat) for (let k = 0; k < m; k++) laji[q++] = i;
  for (let i = N - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [laji[i], laji[j]] = [laji[j], laji[i]]; }
  // Naapurivetoa: Metropolis-vaihdot
  const samoja = (a, t) => { let s = 0; for (const j of naapurit[a]) if (laji[j] === t) s++; return s; };
  for (let kierros = 0; kierros < 40 * N; kierros++) {
    const a = Math.floor(rnd() * N), b = Math.floor(rnd() * N), ta = laji[a], tb = laji[b];
    if (ta === tb) continue;
    let d = samoja(a, tb) - samoja(a, ta) + samoja(b, ta) - samoja(b, tb);
    if (naapurit[a].includes(b)) d -= 2;
    if (d >= 0 || rnd() < Math.exp(YKSINK_VETO * d)) { laji[a] = tb; laji[b] = ta; }
  }
  for (let s = 0; s < N; s++) {
    const [R, C] = ruudut[s];
    for (let r = R * n; r < Math.min(K, (R + 1) * n); r++) for (let c = C * n; c < Math.min(L, (C + 1) * n); c++) if (maata(r, c)) kivi[r * L + c] = laji[s];
  }
  return { L, K, res, kivi, suunta: -0.55, yksinkertainen: true, ruutulajit: laji, ruudut, naapurit };
}

// Kivilajien pinta-alaosuudet oikeasta kallioperästä (kivitiedot.json:n kivikartta)
function kivilajiOsuudet(kivitiedot) {
  const osuudet = {};
  for (const rivi of kivitiedot.kivikartta) for (const ch of rivi) if (ch !== ".") { const i = ch.charCodeAt(0) - 97; osuudet[i] = (osuudet[i] || 0) + 1; }
  return osuudet;
}

// Ruutujen koostumus samoilla säännöillä kuin tee_pohjakartta.py: korkeintaan 3 kivilajia,
// alle 2 % pois, harvinaiset (serpentiniitti, karbonatiitti) mukana vähintään 5 %:lla, summa 100 %.
function koostumuksetKalliopera(kp, pieni, lkm) {
  const n = pieni / kp.res, ruudut = {};
  const HARV = [KIVI.SERPENTINIITTI, KIVI.KARBONATIITTI];
  for (let R = 0; R * n < kp.K; R++) for (let C = 0; C * n < kp.L; C++) {
    const m = new Array(lkm).fill(0);
    let maa = 0;
    for (let r = R * n; r < Math.min(kp.K, (R + 1) * n); r++) for (let c = C * n; c < Math.min(kp.L, (C + 1) * n); c++) {
      const v = kp.kivi[r * kp.L + c];
      if (v !== 255) { m[v]++; maa++; }
    }
    if (!maa) continue;
    for (let i = 0; i < lkm; i++) m[i] /= maa;
    const harv = {};
    for (const i of HARV) if (m[i] >= 0.005) { harv[i] = Math.max(m[i] * 100, 5); m[i] = 0; }
    const hs = Object.values(harv).reduce((s, v) => s + v, 0), hn = Object.keys(harv).length;
    for (let i = 0; i < lkm; i++) if (m[i] < 0.02) m[i] = 0;
    const jarjestys = m.map((v, i) => [v, i]).sort((a, b) => b[0] - a[0]);
    for (const [, i] of jarjestys.slice(Math.max(0, 3 - hn))) m[i] = 0;
    const ms = m.reduce((s, v) => s + v, 0);
    for (let i = 0; i < lkm; i++) m[i] = ms ? (m[i] / ms) * (100 - hs) : 0;
    for (const [i, v] of Object.entries(harv)) m[i] = ms ? v : 100 / hn;
    const pros = m.map(Math.floor);
    let jaljella = 100 - pros.reduce((s, v) => s + v, 0);
    for (const [, i] of m.map((v, i) => [v - pros[i], i]).sort((a, b) => b[0] - a[0])) { if (jaljella-- <= 0) break; pros[i]++; }
    ruudut[`${R},${C}`] = pros.map((v, i) => [i, v]).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
  }
  return ruudut;
}

// Kivitiedot-olio samassa muodossa kuin kivitiedot.json (peli.js käyttää sitä sellaisenaan)
function kivitiedotKalliopera(kp, yksikot, pieni) {
  const merkit = "abcdefghijklmn", kivikartta = [];
  for (let r = 0; r < kp.K; r++) {
    let rivi = "";
    for (let c = 0; c < kp.L; c++) { const v = kp.kivi[r * kp.L + c]; rivi += v === 255 ? "." : merkit[v]; }
    kivikartta.push(rivi);
  }
  return { yksikot, ruudut: koostumuksetKalliopera(kp, pieni, yksikot.length), kivikartta, kivikartta_res: kp.res };
}

// --- Piirto lautapelityyliin: värit, musterajat, valoreunat, paperitekstuuri ja kuviot ---
// Palauttaa canvasin (km * KM pikseliä), jossa kallioperän päällä on vesikerros (meri, järvet, naapurit).
function piirraKalliopera(kp, yksikot, vesikerros, KMPX, siemen) {
  const P2 = 2;                                    // täyttöjen resoluutio px/km
  const W = kp.L * kp.res * P2, H = kp.K * kp.res * P2;
  const rnd = mulberry(siemen * 7 + 3), kohina = teeKohina(rnd);
  // Meren ruudut saavat lähimmän maan kivilajin, ettei rannikon reunoille jää aukkoja
  const tay = Uint8Array.from(kp.kivi), jono = [];
  for (let i = 0; i < tay.length; i++) if (tay[i] !== 255) jono.push(i);
  for (let q = 0; q < jono.length; q++) {
    const i = jono[q], r = Math.floor(i / kp.L), c = i % kp.L;
    for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const rr = r + dr, cc = c + dc;
      if (rr < 0 || rr >= kp.K || cc < 0 || cc >= kp.L) continue;
      const j = rr * kp.L + cc;
      if (tay[j] === 255) { tay[j] = tay[i]; jono.push(j); }
    }
  }
  // Luokka pikselille: 3x3 lähimmän ruudun painotettu enemmistö (neliöllinen B-splini) pyöristää
  // ruudukon portaat, ja hakupisteen vääristäminen kohinalla tekee reunoista orgaanisia.
  const luokka = new Uint8Array(W * H), ck = kp.res * P2;
  const solu = (r, c) => tay[Math.min(kp.K - 1, Math.max(0, r)) * kp.L + Math.min(kp.L - 1, Math.max(0, c))];
  const paino = new Float32Array(16), wx3 = new Float32Array(3), wy3 = new Float32Array(3);
  const vaar = kp.yksinkertainen ? 0.2 : 0.55;     // yksinkertaisella laudalla rajat pysyvät ruutujen rajoilla
  const bs = (t) => { t = Math.abs(t); return t < 0.5 ? 0.75 - t * t : t < 1.5 ? 0.5 * (1.5 - t) ** 2 : 0; };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const kx = x / P2, ky = y / P2;
    const gx = (x / ck) + vaar * kohina.fbm(kx / 3, ky / 3, 2), gy = (y / ck) + vaar * kohina.fbm(kx / 3 + 31.7, ky / 3 + 17.2, 2);
    const c0 = Math.floor(gx), r0 = Math.floor(gy), fx = gx - c0 - 0.5, fy = gy - r0 - 0.5;
    for (let d = -1; d <= 1; d++) { wx3[d + 1] = bs(fx - d); wy3[d + 1] = bs(fy - d); }
    let paras = 0, pp = -1;
    for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) paino[solu(r0 + dr, c0 + dc)] = 0;
    for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
      const k = solu(r0 + dr, c0 + dc), p = (paino[k] += wx3[dc + 1] * wy3[dr + 1]);
      if (p > pp) { pp = p; paras = k; }
    }
    luokka[y * W + x] = paras;
  }
  const raja = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, v = luokka[i];
    if ((x + 1 < W && luokka[i + 1] !== v) || (y + 1 < H && luokka[i + W] !== v)) raja[i] = 1;
  }
  const sumea = (lahde, sade) => {                 // erotuva laatikkosumennus
    const t = new Uint16Array(W * H), u = new Uint16Array(W * H);
    for (let y = 0; y < H; y++) { let s = 0; const o = y * W;
      for (let x = -sade; x < W; x++) { if (x + sade < W) s += lahde[o + x + sade]; if (x - sade - 1 >= 0) s -= lahde[o + x - sade - 1]; if (x >= 0) t[o + x] = s; } }
    for (let x = 0; x < W; x++) { let s = 0;
      for (let y = -sade; y < H; y++) { if (y + sade < H) s += t[(y + sade) * W + x]; if (y - sade - 1 >= 0) s -= t[(y - sade - 1) * W + x]; if (y >= 0) u[y * W + x] = s; } }
    return u;
  };
  const lahi = sumea(raja, 1), keski = sumea(raja, 2);
  const varit = yksikot.map((y) => [1, 3, 5].map((k) => parseInt(y.vari.slice(k, k + 2), 16)));
  const MUSTE = [42, 31, 22];
  const fill = document.createElement("canvas"); fill.width = W; fill.height = H;
  const fc = fill.getContext("2d"), kuva = fc.createImageData(W, H), d = kuva.data;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, v = varit[luokka[i]];
    let k = 1 + 0.035 * kohina.fbm(x / 24, y / 24, 2) + 0.02 * (rnd() * 2 - 1), lisa = 0;
    if (raja[i]) { k *= 0.42; }
    else if (lahi[i]) k *= 0.88;                   // varjo rajan vieressä
    else if (keski[i]) { k *= 1.03; lisa = 2; }     // valoreunus alueen sisäpuolella
    for (let ch = 0; ch < 3; ch++) d[i * 4 + ch] = raja[i] ? v[ch] * k + MUSTE[ch] * 0.58 : v[ch] * k + lisa;
    d[i * 4 + 3] = 255;
  }
  fc.putImageData(kuva, 0, 0);

  const ulos = document.createElement("canvas");
  ulos.width = kp.L * kp.res * KMPX; ulos.height = kp.K * kp.res * KMPX;
  const c = ulos.getContext("2d"), s = KMPX / P2;
  c.imageSmoothingEnabled = true; c.imageSmoothingQuality = "high";
  c.drawImage(fill, 0, 0, ulos.width, ulos.height);

  // Kuviot kivilajiperheittäin (samat kuin valmiissa pohjakartassa)
  const PERHE = ["liuske", "hiekka", "rapakivi", "emaksinen", "graniitti", "granodioriitti", "emaksinen", "emaksinen",
    "vihreakivi", "liuske", "kvartsiitti", "emaksinen", "emaksinen", "pohjagneissi"];
  const mus = "rgb(42,31,22)", askel = 19;
  c.lineCap = "round"; c.lineJoin = "round";
  for (let y = askel / 2; y < ulos.height; y += askel) for (let x = askel / 2; x < ulos.width; x += askel) {
    const px = x + (rnd() - 0.5) * askel * 0.8, py = y + (rnd() - 0.5) * askel * 0.8;
    const fx = Math.floor(px / s), fy = Math.floor(py / s);
    if (fx < 0 || fy < 0 || fx >= W || fy >= H || rnd() < 0.35) continue;
    const i = fy * W + fx;
    const kr = Math.floor(fy / ck) * kp.L + Math.floor(fx / ck);
    if (keski[i] || kp.kivi[kr] === 255) continue;   // vain alueiden sisälle ja maalle
    const v = varit[luokka[i]], tumma = `rgb(${v.map((q) => q * 0.62 | 0)})`, vaalea = `rgb(${v.map((q) => Math.min(255, q * 1.15 + 10) | 0)})`;
    c.lineWidth = 1;
    switch (PERHE[luokka[i]]) {
      case "vihreakivi": { const h = 8 + rnd() * 4, w = h * 0.42;
        c.fillStyle = "rgb(58,78,44)"; c.strokeStyle = mus;
        c.beginPath(); c.moveTo(px, py - h); c.lineTo(px + w, py); c.lineTo(px - w, py); c.closePath(); c.fill(); c.stroke();
        c.beginPath(); c.moveTo(px, py); c.lineTo(px, py + 2); c.stroke(); break; }
      case "graniitti": case "rapakivi": { const r = 2.5 + rnd() * 2;
        c.fillStyle = vaalea; c.strokeStyle = mus;
        c.beginPath(); c.ellipse(px, py, r, r * 0.75, 0, 0, 7); c.fill(); c.stroke();
        if (PERHE[luokka[i]] === "rapakivi") { c.strokeStyle = tumma; c.beginPath(); c.ellipse(px, py, r * 0.45, r * 0.35, 0, 0, 7); c.stroke(); }
        break; }
      case "granodioriitti": { const w = 5 + rnd() * 3; c.strokeStyle = tumma;
        c.beginPath(); c.ellipse(px, py, w, w * 0.6, 0, Math.PI * 1.06, Math.PI * 1.94); c.stroke(); break; }
      case "liuske": { const w = 5 + rnd() * 3; c.strokeStyle = tumma; c.beginPath();
        for (let k = 0; k < 9; k++) c.lineTo(px - w + k * w / 4, py + (k % 2 ? 1.5 : -1.5)); c.stroke(); break; }
      case "kvartsiitti": { const r = 2.5 + rnd() * 1.5; c.fillStyle = vaalea; c.strokeStyle = mus;
        c.beginPath(); c.moveTo(px, py - r * 1.4); c.lineTo(px + r * 0.7, py); c.lineTo(px, py + r * 0.6); c.lineTo(px - r * 0.7, py); c.closePath(); c.fill(); c.stroke(); break; }
      case "emaksinen": c.fillStyle = tumma;
        for (let k = 0; k < 3; k++) { c.beginPath(); c.arc(px + (rnd() - 0.5) * 8, py + (rnd() - 0.5) * 8, 1.25, 0, 7); c.fill(); } break;
      case "hiekka": c.fillStyle = vaalea;
        for (let k = 0; k < 4; k++) { c.beginPath(); c.arc(px + (rnd() - 0.5) * 8, py + (rnd() - 0.5) * 6, 0.9, 0, 7); c.fill(); } break;
      case "pohjagneissi": {      // liuskeisuusjuovat vallitsevan suuntauksen mukaan
        const w = 5 + rnd() * 3, a = (kp.suunta || 0) + (rnd() - 0.5) * 0.5, dx = Math.cos(a) * w, dy = Math.sin(a) * w; c.strokeStyle = tumma;
        for (const o of [-3, 3]) { c.beginPath(); c.moveTo(px - dx - Math.sin(a) * o, py - dy + Math.cos(a) * o); c.quadraticCurveTo(px + Math.sin(a) * 2, py - Math.cos(a) * 2, px + dx - Math.sin(a) * o, py + dy + Math.cos(a) * o); c.stroke(); }
        break; }
    }
  }
  c.drawImage(vesikerros, 0, 0, ulos.width, ulos.height);
  return ulos;
}
