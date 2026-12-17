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
async function piirraLauta(canvas, data, pohja) {
  pohja = pohja || await lataaKuva("pohjakartta.webp");
  RUUTU = data.pieni * KM;
  const W = data.km.leveys * KM, H = data.km.korkeus * KM;
  canvas.width = W + 2 * REUNA; canvas.height = H + 2 * REUNA;
  const c = canvas.getContext("2d");
  const rnd = siemen(1917);

  c.save(); c.translate(REUNA, REUNA);
  c.drawImage(pohja, 0, 0, W, H);

  // Kansallispuistot: vihreä viivoitus ja katkoviivaraja puiston ruutujen ympärille
  const puistoRuudut = new Map();
  for (const pu of data.kansallispuistot || []) for (const [r, k] of pu.ruudut) puistoRuudut.set(`${r},${k}`, pu);
  c.save();
  for (const [avain] of puistoRuudut) {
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
  for (const kp of data.kaupungit) kyla(c, (kp.k + 0.5) * RUUTU, (kp.r + 0.5) * RUUTU - 6, rnd);
  const kraatteriSade = (kr) => 9 + Math.min(kr.lapimitta, 17) / 17 * 12; // mahtuu ruutuun heitteleineen
  for (const kr of data.kraatterit || []) kraatteri(c, (kr.k + 0.5) * RUUTU, (kr.r + 0.5) * RUUTU, kraatteriSade(kr), rnd);
  c.font = "italic bold 13px Georgia, serif"; c.textAlign = "center"; c.textBaseline = "middle";
  for (const kr of data.kraatterit || []) {
    const nimi = kr.nimi.replace(/ \(.*\)/, ""), x = (kr.k + 0.5) * RUUTU, y = (kr.r + 1) * RUUTU - 7;
    c.lineWidth = 3.5; c.strokeStyle = "rgba(242,232,206,.9)"; c.strokeText(nimi, x, y);
    c.fillStyle = "#4a2a3a"; c.fillText(nimi, x, y);
  }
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

  // Kaupunkien nimikyltit ruudun alareunaan
  for (const kp of data.kaupungit) {
    c.font = "bold 14px Georgia, 'Times New Roman', serif";
    const x = (kp.k + 0.5) * RUUTU, y = (kp.r + 1) * RUUTU - 11;
    const w = Math.min(c.measureText(kp.nimi).width + 12, RUUTU + 24);
    c.fillStyle = "rgba(242,232,206,.92)"; c.strokeStyle = VARI.muste; c.lineWidth = 1.3;
    c.beginPath(); c.roundRect(x - w / 2, y - 9, w, 18, 4); c.fill(); c.stroke();
    c.fillStyle = VARI.muste; c.fillText(kp.nimi, x, y + 1, w - 8);
  }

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
