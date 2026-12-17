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

// Malmikivien esiintymät maalausjärjestyksessä (myöhempi peittää aiemman).
// maara: esiintymien lukumäärä, L: puolipituus km (arvonta painottuu pieniin), suhde: leveys/pituus,
// prov: todennäköisyys, että esiintymä syntyy malmiprovinssiin eikä satunnaiseen paikkaan.
const ESIINTYMAT = [
  { i: KIVI.KIILLELIUSKE, muoto: "vyo", maara: [14, 20], L: [24, 130], suhde: [0.16, 0.32], prov: 0.35 },
  { i: KIVI.GRANIITTI, muoto: "pluto", maara: [12, 18], L: [13, 56], suhde: [0.6, 1], prov: 0.25 },
  { i: KIVI.KVARTSIITTI, muoto: "linssi", maara: [5, 8], L: [16, 60], suhde: [0.22, 0.45], prov: 0.5 },
  { i: KIVI.METABASALTTI, muoto: "vyo", maara: [7, 11], L: [16, 85], suhde: [0.14, 0.3], prov: 0.85 },
  { i: KIVI.DIABAASI, muoto: "juoni", maara: [5, 9], L: [30, 120], suhde: [0, 0], prov: 0.4 },
  { i: KIVI.DIABAASI, muoto: "pluto", maara: [3, 6], L: [9, 30], suhde: [0.5, 0.9], prov: 0.5 },
  { i: KIVI.GABRO, muoto: "pluto", maara: [5, 8], L: [8, 28], suhde: [0.5, 1], prov: 0.75 },
  { i: KIVI.KERROSINTRUUSIO, muoto: "linssi", maara: [1, 3], L: [12, 30], suhde: [0.25, 0.5], prov: 0.8 },
  { i: KIVI.SERPENTINIITTI, muoto: "linssi", maara: [2, 4], L: [5, 11], suhde: [0.3, 0.6], prov: 0.9 },
  { i: KIVI.KARBONATIITTI, muoto: "pluto", maara: [1, 2], L: [3.5, 6.5], suhde: [0.7, 1], prov: 0.3 },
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
  kohina.fbm = (x, y, oktaavit = 3) => {
    let s = 0, amp = 1, norm = 0;
    for (let o = 0; o < oktaavit; o++) { s += amp * kohina(x, y); norm += amp; amp *= 0.5; x = x * 2 + 17.3; y = y * 2 + 9.1; }
    return s / norm;
  };
  return kohina;
}

// Arpoo kallioperän 2 km:n ruudukolle. maski: {res, rivit} ("." meri/ulkomaa, "#" maa, "~" järvi).
// Palauttaa {L, K, res, kivi: Uint8Array (255 = ei maata)}.
function arvoKalliopera(siemen, maski) {
  const res = maski.res, K = maski.rivit.length, L = maski.rivit[0].length;
  const rnd = mulberry(siemen * 2654435761), kohina = teeKohina(rnd);
  const kivi = new Uint8Array(L * K).fill(255);
  const maat = [];
  for (let r = 0; r < K; r++) for (let c = 0; c < L; c++) if (maski.rivit[r][c] !== ".") { maat.push(r * L + c); kivi[r * L + c] = 0; }
  const valilta = ([a, b]) => a + rnd() * (b - a);
  const kmX = (c) => (c + 0.5) * res, kmY = (r) => (r + 0.5) * res;

  // 1. Pohja: arkeeinen raja (pohjagneissi koillisessa) kiemurtelee ja siirtyy joka pelissä
  const ax = 300, ay = 600, kulma = Math.atan2(380, 340) + (rnd() - 0.5) * 0.35;
  const nx = Math.sin(kulma), ny = -Math.cos(kulma), siirto = (rnd() - 0.5) * 90;
  for (const i of maat) {
    const x = kmX(i % L), y = kmY(Math.floor(i / L));
    const s = (x - ax) * nx + (y - ay) * ny + siirto + 55 * kohina.fbm(x / 200, y / 200) + 14 * kohina.fbm(x / 35 + 50, y / 35);
    kivi[i] = s > 0 ? KIVI.POHJAGNEISSI : KIVI.GRANODIORIITTI;
  }

  // Maalaa yksi esiintymä: ellipsi, jota voi taivuttaa ja jonka reunaa kohina rikkoo
  function maalaa(i, cx, cy, a, b, th, muoto, ehto) {
    const cs = Math.cos(th), sn = Math.sin(th), taivutus = muoto === "vyo" || muoto === "juoni" ? (rnd() - 0.5) * 0.5 : 0;
    const rosoisuus = muoto === "juoni" ? 0.15 : 0.45, mittakaava = Math.max(b * 1.4, 3), oma = rnd() * 100;
    const R = a + b + 4, c0 = Math.max(0, Math.floor((cx - R) / res)), c1 = Math.min(L - 1, Math.ceil((cx + R) / res));
    const r0 = Math.max(0, Math.floor((cy - R) / res)), r1 = Math.min(K - 1, Math.ceil((cy + R) / res));
    let n = 0;
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
      const j = r * L + c;
      if (kivi[j] === 255 || (ehto && !ehto(kivi[j]))) continue;
      const dx = kmX(c) - cx, dy = kmY(r) - cy;
      const u = dx * cs + dy * sn;
      let v = -dx * sn + dy * cs - taivutus * a * Math.sin((u / a) * Math.PI);
      const leveys = muoto === "vyo" ? b * (0.65 + 0.7 * (0.5 + 0.5 * kohina(u / a * 2.5 + oma, oma))) : b;
      const d = (u / a) ** 2 + (v / leveys) ** 2 + rosoisuus * kohina.fbm(kmX(c) / mittakaava + oma, kmY(r) / mittakaava, 2);
      if (d < 1) { kivi[j] = i; n++; }
    }
    return n;
  }
  const satunnainenMaa = () => { const j = maat[Math.floor(rnd() * maat.length)]; return [kmX(j % L), kmY(Math.floor(j / L))]; };
  const onMaata = (x, y) => { const c = Math.floor(x / res), r = Math.floor(y / res); return r >= 0 && r < K && c >= 0 && c < L && kivi[r * L + c] !== 255; };
  const trendi = (x, y) => -0.7 + 1.6 * kohina.fbm(x / 350 + 7, y / 350 + 3, 2);   // alueellinen suuntaus

  // 2. Rapakivi: 1–4 isoa pyöreää aluetta Etelä-Suomessa, jotuninen hiekkakivi 0–2 pientä altaana
  for (let n = 1 + Math.floor(rnd() * 4); n > 0; n--) {
    let x, y, yrita = 0;
    do { [x, y] = satunnainenMaa(); } while (y < 820 && ++yrita < 200);
    const a = valilta([14, 42]);
    maalaa(KIVI.RAPAKIVI, x, y, a, a * valilta([0.7, 1]), rnd() * Math.PI, "pluto");
  }
  for (let n = 1 + Math.floor(rnd() * 2); n > 0; n--) {
    let x, y, yrita = 0;
    do { [x, y] = satunnainenMaa(); } while (y < 500 && ++yrita < 200);
    const a = valilta([12, 30]);
    maalaa(KIVI.JOTUNINEN, x, y, a, a * valilta([0.3, 0.5]), trendi(x, y), "linssi");
  }
  // Kaledonidit: vuoristo on vain käsivarren kärjessä, mutta joka toisessa pelissä
  if (rnd() < 0.5) {
    const a = valilta([25, 50]);
    maalaa(KIVI.KALEDONIDIT, 200, 128, a, a * 0.55, Math.atan2(80, 108), "linssi");
  }

  // 3. Malmiprovinssit: 4–6 aluetta, joihin malmikivet kasautuvat
  const provinssit = [];
  for (let n = 4 + Math.floor(rnd() * 3); n > 0; n--) provinssit.push(satunnainenMaa());
  const SIGMA = 45;
  for (const e of ESIINTYMAT) {
    // malmin omat suosikkiprovinssit (osa provinsseista ei anna tätä malmia lainkaan)
    let paino = provinssit.map(() => (rnd() < 0.55 ? rnd() : 0));
    if (!paino.some((p) => p > 0)) paino[Math.floor(rnd() * paino.length)] = 1;
    const summa = paino.reduce((s, p) => s + p, 0);
    const maara = Math.round(valilta(e.maara));
    for (let n = 0, yrita = 0; n < maara && yrita < maara * 20; yrita++) {
      let x, y;
      if (rnd() < e.prov) {
        let t = rnd() * summa, k = 0;
        while (t > paino[k]) t -= paino[k++];
        const [px, py] = provinssit[Math.min(k, provinssit.length - 1)];
        const gr = Math.sqrt(-2 * Math.log(rnd() + 1e-9)) * SIGMA, gk = rnd() * Math.PI * 2;
        x = px + Math.cos(gk) * gr; y = py + Math.sin(gk) * gr;
        if (!onMaata(x, y)) continue;
      } else [x, y] = satunnainenMaa();
      const a = e.L[0] * (e.L[1] / e.L[0]) ** (rnd() ** 1.8);   // painottuu pieniin
      const b = e.muoto === "juoni" ? 1.7 : a * valilta(e.suhde);
      const th = trendi(x, y) + (rnd() - 0.5) * (e.muoto === "pluto" ? Math.PI : 0.7);
      if (maalaa(e.i, x, y, a, b, th, e.muoto) >= (e.muoto === "juoni" ? 4 : 1)) n++;
    }
  }
  return { L, K, res, kivi };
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
  // Luokka pikselille: neljän lähimmän ruudun painotettu enemmistö (bilineaarinen) pyöristää
  // ruudukon portaat, ja hakupisteen vääristäminen kohinalla tekee reunoista orgaanisia.
  const luokka = new Uint8Array(W * H), ck = kp.res * P2;
  const solu = (r, c) => tay[Math.min(kp.K - 1, Math.max(0, r)) * kp.L + Math.min(kp.L - 1, Math.max(0, c))];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const kx = x / P2, ky = y / P2;
    const wx = 1.3 * kohina.fbm(kx / 6, ky / 6, 2), wy = 1.3 * kohina.fbm(kx / 6 + 31.7, ky / 6 + 17.2, 2);
    const gx = (x + wx * P2) / ck - 0.5, gy = (y + wy * P2) / ck - 0.5;
    const c0 = Math.floor(gx), r0 = Math.floor(gy), fx = gx - c0, fy = gy - r0;
    const a = solu(r0, c0), b = solu(r0, c0 + 1), c = solu(r0 + 1, c0), d = solu(r0 + 1, c0 + 1);
    const wa = (1 - fx) * (1 - fy), wb = fx * (1 - fy), wc = (1 - fx) * fy, wd = fx * fy;
    const pa = wa + (b === a ? wb : 0) + (c === a ? wc : 0) + (d === a ? wd : 0);
    const pb = wb + (c === b ? wc : 0) + (d === b ? wd : 0);
    const pc = wc + (d === c ? wd : 0);
    let paras = a, pp = pa;
    if (pb > pp) { pp = pb; paras = b; }
    if (pc > pp) { pp = pc; paras = c; }
    if (wd > pp) paras = d;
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
  const lahi = sumea(raja, 1), keski = sumea(raja, 4);
  const varit = yksikot.map((y) => [1, 3, 5].map((k) => parseInt(y.vari.slice(k, k + 2), 16)));
  const MUSTE = [42, 31, 22];
  const fill = document.createElement("canvas"); fill.width = W; fill.height = H;
  const fc = fill.getContext("2d"), kuva = fc.createImageData(W, H), d = kuva.data;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, v = varit[luokka[i]];
    let k = 1 + 0.035 * kohina.fbm(x / 24, y / 24, 2) + 0.02 * (rnd() * 2 - 1), lisa = 0;
    if (raja[i]) { k *= 0.42; }
    else if (lahi[i]) k *= 0.88;                   // varjo rajan vieressä
    else if (keski[i]) { k *= 1.07; lisa = 6; }     // valoreunus alueen sisäpuolella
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
      case "pohjagneissi": { const w = 3.5 + rnd() * 2; c.strokeStyle = tumma;
        c.beginPath(); c.moveTo(px - w, py - 1); c.lineTo(px + w, py - 2); c.stroke(); break; }
    }
  }
  c.drawImage(vesikerros, 0, 0, ulos.width, ulos.height);
  return ulos;
}
