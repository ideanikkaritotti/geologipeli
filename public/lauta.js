// Lautapelikartta: Suomen kallioperä kuvitettuna lautapelityyliin (oma grafiikka).
// Aineisto: kartta.json (ruudukko, kaupungit) + pohjakartta.webp (kuvitus).

const KIVET = {
  R: { nimi: "Rapakivigraniitti", vari: "#c75a45" },
  G: { nimi: "Graniitti", vari: "#df8c5e" },
  D: { nimi: "Granodioriitti", vari: "#e6b77c" },
  L: { nimi: "Liuske ja gneissi", vari: "#a3a48f" },
  V: { nimi: "Vihreäkivi", vari: "#8daa5b" },
  E: { nimi: "Emäksiset kivet", vari: "#86604a" },
  P: { nimi: "Pohjagneissi", vari: "#e9cf8c" },
  K: { nimi: "Kvartsiitti", vari: "#9893b0" },
  w: { nimi: "Järvi", vari: "#76a6a0" },
};

const KM = 4;          // pikseliä per kilometri (pohjakartta.webp on 4 px/km)
let RUUTU = 60;        // pieni ruutu pikseleinä (asetetaan aineistosta)
const REUNA = 64;      // laudan reunus

const VARI = {
  meri: "#6e9c98", meriTumma: "#557f7b", maa: "#8b7a4e", maaVaalea: "#a58e5c",
  naapuri: "#6d6a4c", muste: "#2a2118", kuusi: "#2f3d26", kuusiVaalea: "#41553a", kuusiTumma: "#1e271a",
  jarvi: "#78aaa4", paperi: "#e9dcbc", kehys: "#3a2e22",
};
const LEHTIPUUT = ["#d9632f", "#e8893a", "#f0b13c", "#c9452e", "#e9c14a"];

// --- Apufunktiot ---
function siemen(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }



function lataaKuva(src) {
  return new Promise((ok, virhe) => { const i = new Image(); i.onload = () => ok(i); i.onerror = virhe; i.src = src; });
}

// --- Pääfunktio ---
// Pohjakartta (kallioperä kuvitettuna) on valmiiksi piirretty kuva, ks. tyokalut/tee_pohjakartta.py.
// Sen päälle piirretään kaupungit, ruudukko ja kehys.
// pohja: valmis kallioperäkuva (arvottu kallioperä canvasina); oletuksena oikea pohjakartta.webp
async function piirraLauta(canvas, data, pohja, vaihtoehdot = {}) {
  pohja = pohja || await lataaKuva("pohjakartta.webp");
  RUUTU = data.pieni * KM;
  const W = data.km.leveys * KM, H = data.km.korkeus * KM;
  canvas.width = W + 2 * REUNA; canvas.height = H + 2 * REUNA;
  const c = canvas.getContext("2d");
  const rnd = siemen(1917);

  c.save(); c.translate(REUNA, REUNA);
  c.drawImage(pohja, 0, 0, W, H);

  piirraPuistot(c, data);

  // Meteoriittikraatterit: jokainen keskitetään siihen pieneen ruutuun, jossa se oikeasti on.
  // Jos ruutu on jo varattu (Suvasvedet), käytetään lähintä vapaata naapuriruutua.
  const varattu = new Set();
  for (const kr of [...(data.kraatterit || [])].sort((a, b) => b.lapimitta - a.lapimitta)) {
    const p = data.pieni;
    let paras = null;
    for (let dr = -1; dr <= 1; dr++) for (let dk = -1; dk <= 1; dk++) {
      const r = Math.floor(kr.y / p) + dr, k = Math.floor(kr.x / p) + dk;
      if (varattu.has(`${r},${k}`)) continue;
      const d = Math.hypot((k + 0.5) * p - kr.x, (r + 0.5) * p - kr.y) + (dr || dk ? 1000 : 0);
      if (!paras || d < paras.d) paras = { r, k, d };
    }
    kr.r = paras.r; kr.k = paras.k; varattu.add(`${paras.r},${paras.k}`);
  }
  // Kaupungit: keskitetään siihen pieneen ruutuun, jossa kaupunki on. Jos ruutu on varattu
  // (kraatteri tai toinen kaupunki) tai merta, käytetään lähintä vapaata maaruutua.
  const p = data.pieni;
  for (const kp of data.kaupungit) {
    let paras = null;
    for (let dr = -2; dr <= 2; dr++) for (let dk = -2; dk <= 2; dk++) {
      const r = Math.floor(kp.y / p) + dr, k = Math.floor(kp.x / p) + dk;
      if (varattu.has(`${r},${k}`) || !data.ruudut[r] || data.ruudut[r][k] === "." || data.ruudut[r][k] === undefined) continue;
      const d = Math.hypot((k + 0.5) * p - kp.x, (r + 0.5) * p - kp.y);
      if (!paras || d < paras.d) paras = { r, k, d };
    }
    kp.r = paras.r; kp.k = paras.k; varattu.add(`${paras.r},${paras.k}`);
  }
  data.tiet = data.tiet || laskeTiet(data);
  // radat ja laivareitit piirretään metsäkerrokselle laudan päälle (metsa.js), jotta ne näkyvät aina
  const kraatteriSade = (kr) => 9 + Math.min(kr.lapimitta, 17) / 17 * 12; // mahtuu ruutuun heitteleineen
  for (const kr of data.kraatterit || []) kraatteri(c, (kr.k + 0.5) * RUUTU, (kr.r + 0.5) * RUUTU, kraatteriSade(kr), rnd);
  c.font = "italic bold 13px Georgia, serif"; c.textAlign = "center"; c.textBaseline = "middle";
  for (const kr of data.kraatterit || []) {
    const nimi = kr.nimi.replace(/ \(.*\)/, ""), x = (kr.k + 0.5) * RUUTU, y = (kr.r + 1) * RUUTU - 7;
    c.lineWidth = 3.5; c.strokeStyle = "rgba(242,232,206,.9)"; c.strokeText(nimi, x, y);
    c.fillStyle = "#4a2a3a"; c.fillText(nimi, x, y);
  }
  if (!vaihtoehdot.metsa) piirraKaupungit(c, data);   // metsän kanssa kaupungit piirretään metsän päälle
  if (!vaihtoehdot.metsa) piirraRuudukko(c, data);
  const S = data.sarakkeet, R = data.rivit, I = data.iso;   // metsän kanssa ruudukko piirretään metsän päälle
  c.restore();

  // Kehys ja koordinaatit
  c.fillStyle = VARI.kehys;
  c.fillRect(0, 0, canvas.width, REUNA); c.fillRect(0, canvas.height - REUNA, canvas.width, REUNA);
  c.fillRect(0, 0, REUNA, canvas.height); c.fillRect(canvas.width - REUNA, 0, REUNA, canvas.height);
  c.strokeStyle = "rgba(233,220,188,.12)"; c.lineWidth = 1.5;
  for (let x = 10; x < canvas.width; x += 18) for (const y of [8, canvas.height - 8]) {
    c.beginPath(); c.moveTo(x, y - 4); c.lineTo(x + 6, y); c.lineTo(x, y + 4); c.stroke();
  }
  c.strokeStyle = VARI.paperi; c.lineWidth = 2; c.strokeRect(REUNA - 4, REUNA - 4, W + 8, H + 8);
  c.strokeStyle = VARI.muste; c.lineWidth = 3; c.strokeRect(REUNA, REUNA, W, H);
  c.fillStyle = VARI.paperi; c.font = "bold 28px Georgia, serif"; c.textAlign = "center"; c.textBaseline = "middle";
  for (let k = 0; k < S / I; k++) {
    const x = REUNA + (k + 0.5) * I * RUUTU, t = String.fromCharCode(65 + k);
    c.fillText(t, x, REUNA / 2); c.fillText(t, x, canvas.height - REUNA / 2);
  }
  for (let r = 0; r < R / I; r++) {
    const y = REUNA + (r + 0.5) * I * RUUTU;
    c.fillText(r + 1, REUNA / 2, y); c.fillText(r + 1, canvas.width - REUNA / 2, y);
  }
}


// Kansallispuistot: vihreä viivoitus, katkoviivaraja puiston ruutujen ympärille, merkki ja nimi.
// Piirretään sekä laudalle että metsän päälle (puistot näkyvät aina).
function piirraPuistot(c, data, viivoitus = true) {
  c.save(); c.textBaseline = "middle";
  // Kansallispuistot: vihreä viivoitus ja katkoviivaraja puiston ruutujen ympärille
  const puistoRuudut = new Map();
  for (const pu of data.kansallispuistot || []) for (const [r, k] of pu.ruudut) puistoRuudut.set(`${r},${k}`, pu);
  c.save();
  if (viivoitus) for (const [avain] of puistoRuudut) {
    const [r, k] = avain.split(",").map(Number), x = k * RUUTU, y = r * RUUTU;
    c.save(); c.beginPath(); c.rect(x, y, RUUTU, RUUTU); c.clip();
    c.fillStyle = "rgba(60,110,50,.22)"; c.fillRect(x, y, RUUTU, RUUTU);
    c.strokeStyle = "rgba(40,85,35,.45)"; c.lineWidth = 2;
    for (let d = -RUUTU; d < RUUTU; d += 12) { c.beginPath(); c.moveTo(x + d, y + RUUTU); c.lineTo(x + d + RUUTU, y); c.stroke(); }
    c.restore();
  }
  c.strokeStyle = "#2f5e2a"; c.lineWidth = 3; c.setLineDash([9, 5]); c.lineCap = "round";
  for (const [avain, pu] of puistoRuudut) {
    const [r, k] = avain.split(",").map(Number), x = k * RUUTU, y = r * RUUTU;
    const sama = (rr, kk) => puistoRuudut.get(`${rr},${kk}`) === pu;
    c.beginPath();
    if (!sama(r - 1, k)) { c.moveTo(x, y); c.lineTo(x + RUUTU, y); }
    if (!sama(r + 1, k)) { c.moveTo(x, y + RUUTU); c.lineTo(x + RUUTU, y + RUUTU); }
    if (!sama(r, k - 1)) { c.moveTo(x, y); c.lineTo(x, y + RUUTU); }
    if (!sama(r, k + 1)) { c.moveTo(x + RUUTU, y); c.lineTo(x + RUUTU, y + RUUTU); }
    c.stroke();
  }
  c.restore();

  // Kansallispuistomerkit: pieni vihreä kuusimerkki puiston keskiruudun yläkulmaan
  for (const pu of data.kansallispuistot || []) {
    const [r, k] = pu.keski, x = (k + 1) * RUUTU - 15, y = r * RUUTU + 15;
    puistoMerkki(c, x, y);
    if (pu.lyhyt) {
      c.font = "italic bold 15px Georgia, serif"; c.textAlign = "center";
      const nimi = pu.lyhyt;
      const ry = Math.min(...pu.ruudut.map((q) => q[0])), kx = pu.ruudut.reduce((a, q) => a + q[1] + 0.5, 0) / pu.ruudut.length;
      c.lineWidth = 4; c.strokeStyle = "rgba(242,232,206,.95)"; c.strokeText(nimi, kx * RUUTU, ry * RUUTU + 14);
      c.fillStyle = "#24481f"; c.fillText(nimi, kx * RUUTU, ry * RUUTU + 14);
    }
  }

  c.restore();
}

// Ruudukko (pienet ruudut katkoviivalla, isot yhtenäisellä)
function piirraRuudukko(c, data) {
  const W = data.km.leveys * KM, H = data.km.korkeus * KM;
  // Ruudukko kuvituksen päällä
  const S = data.sarakkeet, R = data.rivit, I = data.iso;
  c.lineCap = "butt";
  c.strokeStyle = "rgba(255,248,225,.3)"; c.lineWidth = 1.2; c.setLineDash([4, 6]);
  c.beginPath();
  for (let k = 1; k < S; k++) if (k % I) { c.moveTo(k * RUUTU, 0); c.lineTo(k * RUUTU, H); }
  for (let r = 1; r < R; r++) if (r % I) { c.moveTo(0, r * RUUTU); c.lineTo(W, r * RUUTU); }
  c.stroke(); c.setLineDash([]);
  for (const [vari, lev] of [["rgba(255,248,225,.35)", 5], ["rgba(30,22,14,.75)", 2.2]]) {
    c.strokeStyle = vari; c.lineWidth = lev; c.beginPath();
    for (let k = I; k < S; k += I) { c.moveTo(k * RUUTU, 0); c.lineTo(k * RUUTU, H); }
    for (let r = I; r < R; r += I) { c.moveTo(0, r * RUUTU); c.lineTo(W, r * RUUTU); }
    c.stroke();
  }
}

// Kaupungit: kylä ruudun keskelle ja nimikyltti ruudun alareunaan
function piirraKaupungit(c, data) {
  const rnd = siemen(2024);
  c.save(); c.textAlign = "center"; c.textBaseline = "middle";
  for (const kp of data.kaupungit) kyla(c, (kp.k + 0.5) * RUUTU, (kp.r + 0.5) * RUUTU - 6, rnd);
  // Kaupunkien nimikyltit ruudun alareunaan
  for (const kp of data.kaupungit) {
    c.font = "bold 14px Georgia, 'Times New Roman', serif";
    const x = (kp.k + 0.5) * RUUTU, y = (kp.r + 1) * RUUTU - 11;
    const w = Math.min(c.measureText(kp.nimi).width + 12, RUUTU + 24);
    c.fillStyle = "rgba(242,232,206,.92)"; c.strokeStyle = VARI.muste; c.lineWidth = 1.3;
    c.beginPath(); c.roundRect(x - w / 2, y - 9, w, 18, 4); c.fill(); c.stroke();
    c.fillStyle = VARI.muste; c.fillText(kp.nimi, x, y + 1, w - 8);
  }

  c.restore();
}

// --- Tieverkko kaupunkien välillä ---
// Kaupungit yhdistetään "ahneella harvalla verkolla": parit lyhimmästä alkaen, ja tie rakennetaan,
// jos verkkoa pitkin matka olisi yli 1,4-kertainen linnuntiehen verrattuna. Jokainen tie haetaan
// A*-haulla 2 km:n maskilla (maa halpa, järvi kallis, meri/ulkomaa hyvin kallis) ja olemassa
// olevia teitä suositaan, jolloin tiet yhtyvät luontevasti. Tulos: [{pisteet: [[x, y] km], lautta: [bool]}]
// Erikoisyhteydet (käyttäjän toiveet): rata Joensuusta Kuopioon pohjoista kautta (Outokummun
// suunnalta) ja laivareitti Maarianhaminasta Turkuun. Maarianhamina ei kuulu tieverkkoon.
const RATA_JOENSUU_KUOPIO = { mista: "Joensuu", minne: "Kuopio", kautta: [[548, 828], [512, 812]] };
// Yhteydet, joita ei rakenneta (käyttäjän toive)
const POISTETUT_YHTEYDET = [["Lahti", "Mikkeli"]];
const LAIVAREITIT = [{ mista: "Maarianhamina", minne: "Turku", kautta: [[62, 1097], [95, 1106], [140, 1112]] }];

function laskeTiet(data) {
  const m = data.maski; if (!m) return [];
  const res = m.res, L = m.rivit[0].length, K = m.rivit.length, p = data.pieni;
  const kaup = data.kaupungit.map((kp) => ({ nimi: kp.nimi, x: (kp.k + 0.5) * p, y: (kp.r + 0.5) * p }));
  const indeksi = (nimi) => kaup.findIndex((k) => k.nimi === nimi);
  const saarella = new Set(LAIVAREITIT.map((l) => indeksi(l.mista)));
  const n = kaup.length, et = (a, b) => Math.hypot(kaup[a].x - kaup[b].x, kaup[a].y - kaup[b].y);
  const verkko = Array.from({ length: n }, () => Array(n).fill(Infinity));
  for (let i = 0; i < n; i++) verkko[i][i] = 0;
  const lisaaKaari = (i, j, d) => {
    for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) {   // Floyd-päivitys uudella kaarella
      const v = Math.min(verkko[a][i] + d + verkko[j][b], verkko[a][j] + d + verkko[i][b]);
      if (v < verkko[a][b]) verkko[a][b] = v;
    }
  };
  // Rata lasketaan verkkoon valmiiksi, jottei Joensuun ja Kuopion väliin tule erillistä tietä
  const ri = indeksi(RATA_JOENSUU_KUOPIO.mista), rj = indeksi(RATA_JOENSUU_KUOPIO.minne);
  if (ri >= 0 && rj >= 0) lisaaKaari(ri, rj, et(ri, rj) * 1.15);
  const parit = [];
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) if (!saarella.has(i) && !saarella.has(j)) parit.push([et(i, j), i, j]);
  parit.sort((a, b) => a[0] - b[0]);
  // Radat eivät haaraudu eivätkä risteä: yhteys hylätään, jos sen linnuntie leikkaa jo valitun yhteyden.
  const poistettu = (i, j) => POISTETUT_YHTEYDET.some(([a, b]) => (kaup[i].nimi === a && kaup[j].nimi === b) || (kaup[i].nimi === b && kaup[j].nimi === a));
  const ristikkain = (a, b, c, d) => {
    if (a === c || a === d || b === c || b === d) return false;
    const o = (p, q, r) => Math.sign((kaup[q].x - kaup[p].x) * (kaup[r].y - kaup[p].y) - (kaup[q].y - kaup[p].y) * (kaup[r].x - kaup[p].x));
    return o(a, b, c) !== o(a, b, d) && o(c, d, a) !== o(c, d, b);
  };
  const kaaret = [];
  if (ri >= 0 && rj >= 0) kaaret.push([ri, rj]);                  // rata Joensuu–Kuopio (lasketaan erikseen)
  for (const [d, i, j] of parit) {
    if (verkko[i][j] <= 1.4 * d || poistettu(i, j) || kaaret.some(([a, b]) => ristikkain(i, j, a, b))) continue;
    kaaret.push([i, j]); lisaaKaari(i, j, d);
  }
  if (ri >= 0 && rj >= 0) kaaret.shift();
  const maasto = new Float32Array(L * K), meri = new Float32Array(L * K);
  for (let r = 0; r < K; r++) for (let c = 0; c < L; c++) {
    const t = m.rivit[r][c];
    maasto[r * L + c] = t === "#" ? 1 : t === "~" ? 6 : 40;
    meri[r * L + c] = t === "." ? 1 : 25;                           // laiva kulkee merellä, maa kallista
  }
  const tie = new Uint8Array(L * K);
  const solu = (x, y) => [Math.min(K - 1, Math.max(0, Math.floor(y / res))), Math.min(L - 1, Math.max(0, Math.floor(x / res)))];

  // A*-haku 2 km:n ruudukolla pisteestä toiseen; palauttaa solut
  function haku([x0, y0], [x1, y1], hinta, tieAlennus) {
    const [r0, c0] = solu(x0, y0), [r1, c1] = solu(x1, y1);
    const alku = r0 * L + c0, loppu = r1 * L + c1;
    const g = new Float32Array(L * K).fill(Infinity), mista = new Int32Array(L * K).fill(-1);
    const keko = [[0, alku]]; g[alku] = 0;
    const minimi = 1;
    const h = (q) => minimi * 1.2 * Math.hypot((q % L) - c1, ((q / L) | 0) - r1);
    const lisaa = (f, q) => { keko.push([f, q]); let k = keko.length - 1; while (k) { const y = (k - 1) >> 1; if (keko[y][0] <= keko[k][0]) break; [keko[y], keko[k]] = [keko[k], keko[y]]; k = y; } };
    const ota = () => { const ylin = keko[0], v = keko.pop(); if (keko.length) { keko[0] = v; let k = 0; for (;;) { const a = 2 * k + 1, b = a + 1; let s = k; if (a < keko.length && keko[a][0] < keko[s][0]) s = a; if (b < keko.length && keko[b][0] < keko[s][0]) s = b; if (s === k) break; [keko[s], keko[k]] = [keko[k], keko[s]]; k = s; } } return ylin; };
    while (keko.length) {
      const [f, q] = ota();
      if (q === loppu) break;
      if (f - h(q) > g[q] + 1e-4) continue;
      const r = (q / L) | 0, c = q % L;
      for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
        if (!dr && !dc) continue;
        const rr = r + dr, cc = c + dc; if (rr < 0 || rr >= K || cc < 0 || cc >= L) continue;
        const w = rr * L + cc, pit = dr && dc ? 1.414 : 1;
        const lahella = Math.hypot(cc - c0, rr - r0) < 4 || Math.hypot(cc - c1, rr - r1) < 4;
        const v = g[q] + pit * (hinta[w] + (tieAlennus && !lahella ? (tie[w] === 1 ? 12 : tie[w] === 2 ? 4 : 0) : 0));
        if (v < g[w]) { g[w] = v; mista[w] = q; lisaa(v + h(w), w); }
      }
    }
    const polku = [];
    for (let q = loppu; q >= 0; q = mista[q]) { polku.push(q); if (q === alku) break; }
    return polku.reverse();
  }
  function reitti(pisteetLapi, hinta, tieAlennus, merkitse) {
    let solut = [];
    for (let a = 0; a < pisteetLapi.length - 1; a++) {
      const osa = haku(pisteetLapi[a], pisteetLapi[a + 1], hinta, tieAlennus);
      solut = solut.concat(a ? osa.slice(1) : osa);
    }
    if (merkitse) for (const q of solut) {                       // rata (1) ja sen vieruskaista (2): muut radat väistävät
      tie[q] = 1;
      const r = (q / L) | 0, c = q % L;
      for (let dr = -2; dr <= 2; dr++) for (let dc = -2; dc <= 2; dc++) {
        const w = (r + dr) * L + c + dc;
        if (r + dr >= 0 && r + dr < K && c + dc >= 0 && c + dc < L && !tie[w]) tie[w] = 2;
      }
    }
    let pisteet = solut.map((q) => [((q % L) + 0.5) * res, (((q / L) | 0) + 0.5) * res]);
    pisteet[0] = pisteetLapi[0]; pisteet[pisteet.length - 1] = pisteetLapi[pisteetLapi.length - 1];
    for (let kerta = 0; kerta < 3; kerta++) {                    // Chaikin-pehmennys
      const u = [pisteet[0]];
      for (let a = 0; a < pisteet.length - 1; a++) {
        const [x0, y0] = pisteet[a], [x1, y1] = pisteet[a + 1];
        u.push([x0 * 0.75 + x1 * 0.25, y0 * 0.75 + y1 * 0.25], [x0 * 0.25 + x1 * 0.75, y0 * 0.25 + y1 * 0.75]);
      }
      u.push(pisteet[pisteet.length - 1]); pisteet = u;
    }
    const lautta = pisteet.map(([x, y]) => { const [r, c] = solu(x, y); return m.rivit[r][c] === "."; });
    return { pisteet, lautta };
  }
  const xy = (i) => [kaup[i].x, kaup[i].y];
  const tiet = [];
  if (ri >= 0 && rj >= 0) tiet.push({ tyyppi: "rata", ...reitti([xy(ri), ...RATA_JOENSUU_KUOPIO.kautta, xy(rj)], maasto, true, true) });
  for (const [i, j] of kaaret) tiet.push({ tyyppi: "tie", ...reitti([xy(i), xy(j)], maasto, true, true) });
  for (const l of LAIVAREITIT) {
    const i = indeksi(l.mista), j = indeksi(l.minne);
    if (i < 0 || j < 0) continue;
    const r = reitti([...l.kautta, xy(j)], meri, false, false);    // satamasta suoraan ensimmäiseen reittipisteeseen
    tiet.push({ tyyppi: "laiva", pisteet: [xy(i), ...r.pisteet], lautta: [true, ...r.lautta] });
  }
  return tiet;
}

// Radat ja reitit: junaradat kiskoineen ja pölkkyineen,
// laivareitti katkoviivana merellä pienen laivan kera.
function piirraTiet(c, tiet) {
  c.save(); c.lineCap = "round"; c.lineJoin = "round";
  const osat = (tie, lautta) => {                               // yhtenäiset maa- tai lauttaosuudet
    const tulos = []; let nyk = null;
    tie.pisteet.forEach((pt, a) => {
      if (tie.lautta[a] !== lautta) { nyk = null; return; }
      if (!nyk) { nyk = []; tulos.push(nyk); if (a) nyk.push(tie.pisteet[a - 1]); }
      nyk.push(pt);
    });
    return tulos;
  };
  const viiva = (pts) => { c.beginPath(); pts.forEach(([x, y], a) => (a ? c.lineTo(x * KM, y * KM) : c.moveTo(x * KM, y * KM))); c.stroke(); };
  // Kaikki maayhteydet ovat junaratoja: soraratapenger, mustat ratapölkyt ja kiskot.
  const radat = tiet.filter((t) => t.tyyppi === "tie" || t.tyyppi === "rata").flatMap((t) => osat(t, false));
  c.strokeStyle = "rgba(20,15,8,.4)"; c.lineWidth = 11; radat.forEach(viiva);          // varjo
  c.strokeStyle = "#8a7a5c"; c.lineWidth = 8; radat.forEach(viiva);                    // penger
  c.strokeStyle = "#2a2118"; c.lineCap = "butt"; c.lineWidth = 7; c.setLineDash([1.6, 3.4]); radat.forEach(viiva); // pölkyt
  c.setLineDash([]); c.lineWidth = 4.2; c.strokeStyle = "#2a2118"; radat.forEach(viiva);   // kiskot: musta reuna…
  c.lineWidth = 2; c.strokeStyle = "#8a7a5c"; radat.forEach(viiva);                       // …ja väli
  c.lineCap = "round";
  for (const reitti of tiet.filter((t) => t.tyyppi === "laiva")) {
    c.strokeStyle = "rgba(20,50,60,.45)"; c.lineWidth = 7; c.setLineDash([12, 8]); viiva(reitti.pisteet);
    c.strokeStyle = "#f2e8ce"; c.lineWidth = 3.6; viiva(reitti.pisteet); c.setLineDash([]);
    const pts = reitti.pisteet, keski = Math.floor(pts.length / 2), [x0, y0] = pts[keski - 2], [x1, y1] = pts[keski + 2];
    laiva(c, pts[keski][0] * KM, pts[keski][1] * KM - 9, x1 < x0 ? -1 : 1);
  }
  c.restore();
}

// Pieni höyrylaiva laivareitin päälle (suunta 1 = oikealle, -1 = vasemmalle)
function laiva(c, x, y, suunta) {
  c.save(); c.translate(x, y); c.scale(suunta, 1);
  c.strokeStyle = "#2a2118"; c.lineWidth = 1.6; c.lineJoin = "round";
  c.fillStyle = "rgba(20,40,50,.3)"; c.beginPath(); c.ellipse(1, 9, 15, 3, 0, 0, 7); c.fill();
  c.fillStyle = "#a8452f"; c.beginPath(); c.moveTo(-15, 1); c.lineTo(16, 1); c.lineTo(11, 8); c.lineTo(-12, 8); c.closePath(); c.fill(); c.stroke();
  c.fillStyle = "#f2e8ce"; c.beginPath(); c.rect(-8, -5, 14, 6); c.fill(); c.stroke();
  c.fillStyle = "#2a2118"; c.beginPath(); c.rect(1, -12, 4, 7); c.fill();
  c.fillStyle = "rgba(242,232,206,.75)"; c.beginPath(); c.arc(6, -16, 3, 0, 7); c.arc(10, -19, 2.4, 0, 7); c.fill();
  c.fillStyle = "#2a2118"; for (const wx of [-5, -1, 3]) c.fillRect(wx, -3, 2, 2);
  c.restore();
}

// --- Kuvitusosat ---
function puistoMerkki(c, x, y) {
  c.save();
  c.fillStyle = "#2f5e2a"; c.strokeStyle = "#f2e8ce"; c.lineWidth = 2;
  c.beginPath(); c.arc(x, y, 11, 0, 7); c.fill(); c.stroke();
  c.fillStyle = "#f2e8ce";
  c.beginPath(); c.moveTo(x, y - 7); c.lineTo(x + 4, y - 1); c.lineTo(x + 2, y - 1); c.lineTo(x + 5.5, y + 4); c.lineTo(x - 5.5, y + 4);
  c.lineTo(x - 2, y - 1); c.lineTo(x - 4, y - 1); c.closePath(); c.fill();
  c.fillRect(x - 1, y + 4, 2, 3);
  c.restore();
}

function kraatteri(c, x, y, r, rnd) {
  c.save();
  // heittele: säteittäiset musteviivat ja roiskeet
  c.strokeStyle = "rgba(42,33,24,.55)"; c.lineCap = "round";
  const n = Math.round(14 + r * 0.6);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + rnd() * 0.2, r1 = r * 1.18, r2 = r * (1.32 + rnd() * 0.22);
    c.lineWidth = 1 + rnd() * 1.2;
    c.beginPath(); c.moveTo(x + Math.cos(a) * r1, y + Math.sin(a) * r1); c.lineTo(x + Math.cos(a) * r2, y + Math.sin(a) * r2); c.stroke();
  }
  c.fillStyle = "rgba(42,33,24,.45)";
  for (let i = 0; i < n * 0.8; i++) {
    const a = rnd() * Math.PI * 2, rr = r * (1.35 + rnd() * 0.25);
    c.beginPath(); c.arc(x + Math.cos(a) * rr, y + Math.sin(a) * rr, 0.8 + rnd() * 1.4, 0, 7); c.fill();
  }
  // reunavalli
  c.fillStyle = "#cfa96f"; c.strokeStyle = "#2a2118"; c.lineWidth = 2.2;
  c.beginPath(); c.arc(x, y, r * 1.15, 0, 7); c.fill(); c.stroke();
  // valli varjostus: valo vasemmalta ylhäältä
  c.strokeStyle = "rgba(255,240,200,.6)"; c.lineWidth = Math.max(2, r * 0.1);
  c.beginPath(); c.arc(x, y, r * 1.03, Math.PI * 0.95, Math.PI * 1.6); c.stroke();
  // allas
  const g = c.createRadialGradient(x + r * 0.25, y + r * 0.25, r * 0.1, x, y, r * 0.9);
  g.addColorStop(0, "#7d6248"); g.addColorStop(1, "#4b3729");
  c.fillStyle = g; c.strokeStyle = "#2a2118"; c.lineWidth = 1.8;
  c.beginPath(); c.arc(x, y, r * 0.88, 0, 7); c.fill(); c.stroke();
  // varjo altaan yläreunassa
  c.fillStyle = "rgba(20,12,8,.35)";
  c.beginPath(); c.arc(x, y, r * 0.88, Math.PI, 0); c.arc(x, y - r * 0.1, r * 0.8, 0, Math.PI, true); c.fill();
  // keskuskohouma isoissa kraattereissa
  if (r > 25) {
    c.fillStyle = "#a88457"; c.strokeStyle = "#2a2118"; c.lineWidth = 1.4;
    c.beginPath(); c.ellipse(x, y + r * 0.05, r * 0.18, r * 0.13, 0, 0, 7); c.fill(); c.stroke();
  }
  // pieni kipinä merkiksi
  c.strokeStyle = "#ffe9a8"; c.lineWidth = 1.6;
  const sx = x + r * 0.9, sy = y - r * 0.9, sk = Math.max(3, r * 0.16);
  c.beginPath(); c.moveTo(sx - sk, sy); c.lineTo(sx + sk, sy); c.moveTo(sx, sy - sk); c.lineTo(sx, sy + sk); c.stroke();
  c.restore();
}

function talo(c, x, y, k, rnd) {
  const w = 14 * k, h = 9 * k, kat = 8 * k;
  c.fillStyle = "rgba(20,15,5,.3)"; c.fillRect(x - w / 2 + 3, y - 1, w, 3);
  c.fillStyle = "#e9dcbc"; c.strokeStyle = VARI.muste; c.lineWidth = 1.3;
  c.beginPath(); c.rect(x - w / 2, y - h, w, h); c.fill(); c.stroke();
  // ristikkorakenne
  c.beginPath(); c.moveTo(x - w / 2, y - h); c.lineTo(x, y); c.moveTo(x + w / 2, y - h); c.lineTo(x, y); c.stroke();
  // ovi
  c.fillStyle = "#6b3d22"; c.fillRect(x - 2 * k, y - 5 * k, 4 * k, 5 * k);
  // katto
  c.fillStyle = rnd() < 0.5 ? "#a8452f" : "#d9a441";
  c.beginPath(); c.moveTo(x - w / 2 - 2.5, y - h); c.lineTo(x, y - h - kat); c.lineTo(x + w / 2 + 2.5, y - h); c.closePath(); c.fill(); c.stroke();
}

function kyla(c, x, y, rnd) {
  c.fillStyle = "rgba(190,160,110,.65)"; c.beginPath(); c.ellipse(x, y, 26, 17, 0, 0, 7); c.fill();
  const talot = [[-11, -3, 1], [11, -6, 0.9], [0, 8, 1.15]];
  talot.sort((a, b) => a[1] - b[1]);
  for (const [dx, dy, k] of talot) talo(c, x + dx, y + dy, k, rnd);
}
