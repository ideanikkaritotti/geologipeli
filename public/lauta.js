// Kuvitettu lautapelikartta: Suomi metsineen, järvineen, jokineen ja kylineen.
// Kaikki piirretään koodilla canvasille (oma grafiikka). Aineisto: kartta.json + kalliopera.png.

const KIVET = {
  R: { nimi: "Rapakivigraniitti", vari: "#c75a45" },
  G: { nimi: "Graniitti", vari: "#df8c5e" },
  D: { nimi: "Granodioriitti", vari: "#e6b77c" },
  L: { nimi: "Liuske ja gneissi", vari: "#a3a48f" },
  V: { nimi: "Vihreäkivi", vari: "#8daa5b" },
  E: { nimi: "Emäksiset kivet", vari: "#86604a" },
  P: { nimi: "Pohjagneissi", vari: "#e9cf8c" },
  K: { nimi: "Kvartsiitti", vari: "#79aeb0" },
};

const KM = 3;          // pikseliä per kilometri
let RUUTU = 60;        // pieni ruutu pikseleinä (asetetaan aineistosta)
const REUNA = 56;      // laudan reunus

const VARI = {
  meri: "#6e9c98", meriTumma: "#557f7b", maa: "#8b7a4e", maaVaalea: "#a58e5c",
  naapuri: "#6d6a4c", muste: "#2a2118", kuusi: "#2f3d26", kuusiVaalea: "#41553a", kuusiTumma: "#1e271a",
  jarvi: "#78aaa4", paperi: "#e9dcbc", kehys: "#3a2e22",
};
const LEHTIPUUT = ["#d9632f", "#e8893a", "#f0b13c", "#c9452e", "#e9c14a"];

// --- Apufunktiot ---
function siemen(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// Arvokohina (value noise) metsien ja aukeiden vaihteluun
function kohina(seed) {
  const r = siemen(seed), N = 256, p = new Float32Array(N * N);
  for (let i = 0; i < p.length; i++) p[i] = r();
  const s = (t) => t * t * (3 - 2 * t);
  const v = (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y), xf = s(x - xi), yf = s(y - yi);
    const g = (a, b) => p[((b & 255) * N) + (a & 255)];
    const a = g(xi, yi) + (g(xi + 1, yi) - g(xi, yi)) * xf;
    const b = g(xi, yi + 1) + (g(xi + 1, yi + 1) - g(xi, yi + 1)) * xf;
    return a + (b - a) * yf;
  };
  return (x, y) => v(x, y) * 0.6 + v(x * 2.3 + 17, y * 2.3 + 5) * 0.3 + v(x * 5.1 + 3, y * 5.1 + 11) * 0.1;
}

function polku(c, renkaat, s = KM) {
  for (const rengas of renkaat) {
    rengas.forEach(([x, y], i) => (i ? c.lineTo(x * s, y * s) : c.moveTo(x * s, y * s)));
    c.closePath();
  }
}
function piirraPolyt(c, polyt, s = KM) { c.beginPath(); for (const p of polyt) polku(c, p, s); }

function lataaKuva(src) {
  return new Promise((ok, virhe) => { const i = new Image(); i.onload = () => ok(i); i.onerror = virhe; i.src = src; });
}

// --- Pääfunktio ---
async function piirraLauta(canvas, data) {
  const kalliokuva = await lataaKuva("kalliopera.png");
  RUUTU = data.pieni * KM;
  const W = data.km.leveys * KM, H = data.km.korkeus * KM;
  canvas.width = W + 2 * REUNA; canvas.height = H + 2 * REUNA;
  const c = canvas.getContext("2d");
  const rnd = siemen(1917), metsaKohina = kohina(7), lehtiKohina = kohina(23);

  // Maski metsien sijoittelua varten (1 px = 1 km): 255 = Suomen kuiva maa, 128 = naapurimaa
  const mk = document.createElement("canvas"); mk.width = data.km.leveys; mk.height = data.km.korkeus;
  const m = mk.getContext("2d");
  m.fillStyle = "#000"; m.fillRect(0, 0, mk.width, mk.height);
  m.fillStyle = "#808080"; piirraPolyt(m, data.naapurit, 1); m.fill("evenodd");
  m.fillStyle = "#fff"; piirraPolyt(m, data.suomi, 1); m.fill("evenodd");
  m.fillStyle = "#000"; piirraPolyt(m, data.jarvet, 1); m.fill("evenodd");
  m.strokeStyle = "#000"; m.lineWidth = 2.5;
  for (const j of data.joet) { m.beginPath(); j.forEach(([x, y], i) => (i ? m.lineTo(x, y) : m.moveTo(x, y))); m.stroke(); }
  const maski = m.getImageData(0, 0, mk.width, mk.height).data;
  const maskiArvo = (x, y) => { x = Math.floor(x); y = Math.floor(y); if (x < 0 || y < 0 || x >= mk.width || y >= mk.height) return 0; return maski[(y * mk.width + x) * 4]; };

  c.save(); c.translate(REUNA, REUNA);

  // 1. Meri ja aallot
  c.fillStyle = VARI.meri; c.fillRect(0, 0, W, H);
  c.strokeStyle = "rgba(255,255,255,.16)"; c.lineWidth = 1.6; c.lineCap = "round";
  for (let i = 0; i < 5000; i++) {
    const x = rnd() * W, y = rnd() * H;
    if (maskiArvo(x / KM, y / KM) !== 0) continue;
    const l = 8 + rnd() * 10;
    c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + l / 2, y - 3, x + l, y); c.stroke();
  }

  // 2. Rannikon vaaleat aaltorenkaat (Suomi ja naapurit)
  for (const [lev, alfa] of [[30, 0.08], [18, 0.12], [8, 0.2]]) {
    c.strokeStyle = `rgba(230,240,225,${alfa})`; c.lineWidth = lev; c.lineJoin = "round";
    piirraPolyt(c, data.naapurit); c.stroke();
    piirraPolyt(c, data.suomi); c.stroke();
  }

  // 3. Naapurimaat: himmeä maa
  c.fillStyle = VARI.naapuri; piirraPolyt(c, data.naapurit); c.fill("evenodd");

  // 4. Suomen maa + kallioperän hienovarainen sävy
  c.save();
  piirraPolyt(c, data.suomi); c.clip("evenodd");
  c.fillStyle = VARI.maa; c.fillRect(0, 0, W, H);
  c.globalAlpha = 0.32; c.imageSmoothingEnabled = true;
  c.drawImage(kalliokuva, 0, 0, W, H);
  c.globalAlpha = 1;
  // Maaston kirjavuus: vaaleampia ja tummempia läikkiä
  for (let i = 0; i < 2500; i++) {
    const x = rnd() * W, y = rnd() * H;
    c.fillStyle = rnd() < 0.5 ? "rgba(255,240,200,.06)" : "rgba(40,30,10,.06)";
    c.beginPath(); c.ellipse(x, y, 10 + rnd() * 30, 6 + rnd() * 16, rnd() * 3, 0, 7); c.fill();
  }
  c.restore();

  // 6. Joet: tumma reuna + vesi + vaalea juova
  c.lineCap = "round"; c.lineJoin = "round";
  for (const [vari, lev] of [[VARI.muste, 6.5], [VARI.jarvi, 4], ["rgba(255,255,255,.45)", 1.2]]) {
    c.strokeStyle = vari; c.lineWidth = lev;
    for (const j of data.joet) { c.beginPath(); j.forEach(([x, y], i) => (i ? c.lineTo(x * KM, y * KM) : c.moveTo(x * KM, y * KM))); c.stroke(); }
  }

  // 5. Järvet
  c.fillStyle = VARI.jarvi; piirraPolyt(c, data.jarvet); c.fill("evenodd");
  c.save(); piirraPolyt(c, data.jarvet); c.clip("evenodd");
  c.strokeStyle = "rgba(255,255,255,.35)"; c.lineWidth = 4; piirraPolyt(c, data.jarvet); c.stroke();
  c.restore();
  c.strokeStyle = VARI.muste; c.lineWidth = 1.6; piirraPolyt(c, data.jarvet); c.stroke();

  // 7. Polut kaupunkien välillä (pienin virittävä puu + muutama lisäyhteys)
  const kaup = data.kaupungit.map((k) => ({ ...k, px: k.x * KM, py: k.y * KM }));
  const reunat = [], liitetty = new Set([0]);
  while (liitetty.size < kaup.length) {
    let paras = null;
    for (const i of liitetty) for (let j = 0; j < kaup.length; j++) {
      if (liitetty.has(j)) continue;
      const d = Math.hypot(kaup[i].px - kaup[j].px, kaup[i].py - kaup[j].py);
      if (!paras || d < paras.d) paras = { i, j, d };
    }
    reunat.push(paras); liitetty.add(paras.j);
  }
  for (let i = 0; i < kaup.length; i++) for (let j = i + 1; j < kaup.length; j++) {
    const d = Math.hypot(kaup[i].px - kaup[j].px, kaup[i].py - kaup[j].py);
    if (d < 120 * KM && !reunat.some((r) => (r.i === i && r.j === j) || (r.i === j && r.j === i)) && rnd() < 0.35) reunat.push({ i, j, d });
  }
  const polkuPisteet = [];
  for (const r of reunat) {
    const a = kaup[r.i], b = kaup[r.j];
    const mx = (a.px + b.px) / 2 + (rnd() - 0.5) * r.d * 0.25, my = (a.py + b.py) / 2 + (rnd() - 0.5) * r.d * 0.25;
    const askel = Math.ceil(r.d / 8.5);
    for (let s = 0; s <= askel; s++) {
      const t = s / askel, u = 1 - t;
      const x = u * u * a.px + 2 * u * t * mx + t * t * b.px, y = u * u * a.py + 2 * u * t * my + t * t * b.py;
      const arvo = maskiArvo(x / KM, y / KM);
      polkuPisteet.push({ x, y, maalla: arvo === 255 });
    }
  }
  // Polun pohja (vaalea maa) ja kivet
  c.fillStyle = "rgba(170,140,95,.55)";
  for (const p of polkuPisteet) if (p.maalla) { c.beginPath(); c.arc(p.x, p.y, 7, 0, 7); c.fill(); }
  c.fillStyle = "#efe6d0";
  for (const p of polkuPisteet) if (p.maalla) {
    c.beginPath(); c.ellipse(p.x + (rnd() - 0.5) * 3, p.y + (rnd() - 0.5) * 3, 2.8, 2.1, rnd() * 3, 0, 7); c.fill();
  }

  // Ruudukko pistetaulukkona polkuja ja kyliä varten (puiden välttely)
  const VALT = 12, vg = new Map();
  const vlisaa = (x, y, r) => { const k = `${Math.floor(x / VALT)},${Math.floor(y / VALT)}`; if (!vg.has(k)) vg.set(k, []); vg.get(k).push([x, y, r]); };
  for (const p of polkuPisteet) vlisaa(p.x, p.y, 9);
  for (const k of kaup) vlisaa(k.px, k.py, 34);
  const vapaa = (x, y) => {
    const gx = Math.floor(x / VALT), gy = Math.floor(y / VALT);
    for (let dx = -3; dx <= 3; dx++) for (let dy = -3; dy <= 3; dy++) {
      const l = vg.get(`${gx + dx},${gy + dy}`); if (!l) continue;
      for (const [px, py, r] of l) if ((px - x) ** 2 + (py - y) ** 2 < r * r) return false;
    }
    return true;
  };

  // 8. Puut: kerätään ensin, piirretään ylhäältä alas
  const puut = [];
  const VALI = 7.5;
  for (let y = 0; y < H; y += VALI * 0.8) for (let x = 0; x < W; x += VALI) {
    const px = x + (rnd() - 0.5) * VALI, py = y + (rnd() - 0.5) * VALI;
    const arvo = maskiArvo(px / KM, py / KM);
    if (arvo === 0) continue;
    const pohjoinen = 1 - py / H; // 0 etelä … 1 pohjoinen
    const n = metsaKohina(px / 95, py / 95);
    if (arvo === 128) { // naapurimaa: harvaa, himmeää metsää
      if (n > 0.5 && rnd() < 0.55) puut.push({ x: px, y: py, laji: "naapuri", k: 0.8 + rnd() * 0.3 });
      continue;
    }
    if (!vapaa(px, py)) continue;
    const tunturi = pohjoinen > 0.84 ? (pohjoinen - 0.84) / 0.16 : 0;
    const raja = 0.42 + tunturi * 0.35;
    if (n < raja) {
      // aukea: reunoilla ja paikoin lehtipuuryhmiä
      const reuna = n > raja - 0.035;
      if (tunturi < 0.6 && ((reuna && lehtiKohina(px / 40, py / 40) > 0.5 && rnd() < 0.7) || (lehtiKohina(px / 50, py / 50) > 0.74 && rnd() < 0.5)))
        puut.push({ x: px, y: py, laji: "lehti", k: 0.9 + rnd() * 0.5 });
      else if (rnd() < 0.05) puut.push({ x: px, y: py, laji: "heina", k: 1 });
      continue;
    }
    if (tunturi > 0 && rnd() < tunturi * 0.6) continue;
    puut.push({ x: px, y: py, laji: "kuusi", k: (0.85 + rnd() * 0.45) * (1 - tunturi * 0.3) });
  }
  // Lehtipuuryhmät kaupunkien ympärille
  for (const k of kaup) {
    for (let i = 0; i < 14; i++) {
      const a = rnd() * Math.PI * 2, r = 36 + rnd() * 26;
      const x = k.px + Math.cos(a) * r, y = k.py + Math.sin(a) * r;
      if (maskiArvo(x / KM, y / KM) === 255) puut.push({ x, y, laji: "lehti", k: 1 + rnd() * 0.5 });
    }
  }
  puut.sort((a, b) => a.y - b.y);
  for (const p of puut) {
    if (p.laji === "kuusi") kuusi(c, p.x, p.y, p.k, rnd);
    else if (p.laji === "lehti") lehtipuu(c, p.x, p.y, p.k, rnd);
    else if (p.laji === "heina") heina(c, p.x, p.y);
    else naapuriPuu(c, p.x, p.y, p.k);
  }

  // 9. Tunturit Lapin pohjoisosaan
  const tunturit = [];
  for (let i = 0; i < 400 && tunturit.length < 26; i++) {
    const x = rnd() * W, y = rnd() * H * 0.2;
    if (maskiArvo(x / KM, y / KM) !== 255 || !vapaa(x, y)) continue;
    if (tunturit.some(([a, b]) => Math.hypot(a - x, b - y) < 85)) continue;
    tunturit.push([x, y, 0.8 + rnd() * 0.7]);
  }
  tunturit.sort((a, b) => a[1] - b[1]).forEach(([x, y, k]) => tunturi(c, x, y, k));

  // 10. Naapurimaiden usva
  c.fillStyle = "rgba(110,156,152,.38)"; piirraPolyt(c, data.naapurit); c.fill("evenodd");

  // 11. Rantaviivat musteella
  c.strokeStyle = VARI.muste; c.lineWidth = 1.5; piirraPolyt(c, data.naapurit); c.stroke();
  c.lineWidth = 2.8; piirraPolyt(c, data.suomi); c.stroke();

  // 12. Kylät ja nimet
  for (const k of kaup) kyla(c, k.px, k.py, rnd);
  c.textAlign = "center"; c.textBaseline = "middle";
  for (const k of kaup) {
    c.font = "bold 17px Georgia, 'Times New Roman', serif";
    const w = c.measureText(k.nimi).width + 16, y = k.py + 30;
    c.fillStyle = "rgba(242,232,206,.92)"; c.strokeStyle = VARI.muste; c.lineWidth = 1.5;
    c.beginPath(); c.roundRect(k.px - w / 2, y - 11, w, 22, 4); c.fill(); c.stroke();
    c.fillStyle = VARI.muste; c.fillText(k.nimi, k.px, y + 1);
  }

  // 13. Ruudukko kuvituksen päällä
  const S = data.sarakkeet, R = data.rivit, I = data.iso;
  c.lineCap = "butt";
  c.strokeStyle = "rgba(255,248,225,.28)"; c.lineWidth = 1; c.setLineDash([3, 5]);
  c.beginPath();
  for (let k = 1; k < S; k++) if (k % I) { c.moveTo(k * RUUTU, 0); c.lineTo(k * RUUTU, H); }
  for (let r = 1; r < R; r++) if (r % I) { c.moveTo(0, r * RUUTU); c.lineTo(W, r * RUUTU); }
  c.stroke(); c.setLineDash([]);
  for (const [vari, lev] of [["rgba(255,248,225,.35)", 4], ["rgba(30,22,14,.7)", 1.8]]) {
    c.strokeStyle = vari; c.lineWidth = lev; c.beginPath();
    for (let k = I; k < S; k += I) { c.moveTo(k * RUUTU, 0); c.lineTo(k * RUUTU, H); }
    for (let r = I; r < R; r += I) { c.moveTo(0, r * RUUTU); c.lineTo(W, r * RUUTU); }
    c.stroke();
  }
  c.restore();

  // 14. Kehys ja koordinaatit
  c.fillStyle = VARI.kehys;
  c.fillRect(0, 0, canvas.width, REUNA); c.fillRect(0, canvas.height - REUNA, canvas.width, REUNA);
  c.fillRect(0, 0, REUNA, canvas.height); c.fillRect(canvas.width - REUNA, 0, REUNA, canvas.height);
  // Kehyksen kuviointi: pienet kuusenoksat
  c.strokeStyle = "rgba(233,220,188,.12)"; c.lineWidth = 1.5;
  for (let x = 10; x < canvas.width; x += 18) for (const y of [8, canvas.height - 8]) {
    c.beginPath(); c.moveTo(x, y - 4); c.lineTo(x + 6, y); c.lineTo(x, y + 4); c.stroke();
  }
  c.strokeStyle = VARI.paperi; c.lineWidth = 2; c.strokeRect(REUNA - 4, REUNA - 4, W + 8, H + 8);
  c.strokeStyle = VARI.muste; c.lineWidth = 3; c.strokeRect(REUNA, REUNA, W, H);
  c.fillStyle = VARI.paperi; c.font = "bold 24px Georgia, serif"; c.textAlign = "center"; c.textBaseline = "middle";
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
function kuusi(c, x, y, k, rnd) {
  const h = 17 * k, w = 6.5 * k;
  // varjo
  c.fillStyle = "rgba(20,25,10,.25)";
  c.beginPath(); c.ellipse(x + 2, y + 1, w * 0.9, 2.2, 0, 0, 7); c.fill();
  // runko
  c.strokeStyle = "#3a2a1a"; c.lineWidth = 1.4; c.beginPath(); c.moveTo(x, y + 1); c.lineTo(x, y - 3); c.stroke();
  // kolme kerrosta havuja
  const savy = rnd() < 0.5 ? VARI.kuusi : rnd() < 0.5 ? VARI.kuusiVaalea : "#36462b";
  c.fillStyle = savy; c.strokeStyle = VARI.kuusiTumma; c.lineWidth = 1;
  c.beginPath();
  c.moveTo(x, y - h);
  c.lineTo(x + w * 0.45, y - h * 0.62); c.lineTo(x + w * 0.25, y - h * 0.64);
  c.lineTo(x + w * 0.75, y - h * 0.3); c.lineTo(x + w * 0.45, y - h * 0.32);
  c.lineTo(x + w, y - 2); c.lineTo(x - w, y - 2);
  c.lineTo(x - w * 0.45, y - h * 0.32); c.lineTo(x - w * 0.75, y - h * 0.3);
  c.lineTo(x - w * 0.25, y - h * 0.64); c.lineTo(x - w * 0.45, y - h * 0.62);
  c.closePath(); c.fill(); c.stroke();
  // valon puoli
  c.strokeStyle = "rgba(160,190,120,.35)"; c.lineWidth = 1;
  c.beginPath(); c.moveTo(x - w * 0.15, y - h * 0.8); c.lineTo(x - w * 0.5, y - h * 0.4); c.stroke();
}

function lehtipuu(c, x, y, k, rnd) {
  const r = 6 * k, vari = LEHTIPUUT[Math.floor(rnd() * LEHTIPUUT.length)];
  c.fillStyle = "rgba(20,25,10,.25)"; c.beginPath(); c.ellipse(x + 2, y + 1, r, 2.5, 0, 0, 7); c.fill();
  c.strokeStyle = "#3a2a1a"; c.lineWidth = 1.6; c.beginPath(); c.moveTo(x, y); c.lineTo(x, y - r); c.stroke();
  c.fillStyle = vari; c.strokeStyle = VARI.muste; c.lineWidth = 1.1;
  c.beginPath();
  c.arc(x - r * 0.45, y - r * 1.25, r * 0.7, 0, 7); c.arc(x + r * 0.45, y - r * 1.3, r * 0.72, 0, 7);
  c.arc(x, y - r * 1.85, r * 0.75, 0, 7);
  c.fill();
  c.beginPath(); c.arc(x - r * 0.45, y - r * 1.25, r * 0.7, 0.6, 3.6); c.stroke();
  c.beginPath(); c.arc(x + r * 0.45, y - r * 1.3, r * 0.72, -0.4, 2.4); c.stroke();
  c.beginPath(); c.arc(x, y - r * 1.85, r * 0.75, 3.3, 6.1); c.stroke();
  c.fillStyle = "rgba(255,240,180,.35)"; c.beginPath(); c.arc(x - r * 0.25, y - r * 2, r * 0.3, 0, 7); c.fill();
}

function naapuriPuu(c, x, y, k) {
  const h = 13 * k, w = 5 * k;
  c.fillStyle = "#4a4e36"; c.beginPath(); c.moveTo(x, y - h); c.lineTo(x + w, y); c.lineTo(x - w, y); c.closePath(); c.fill();
}

function tunturi(c, x, y, k) {
  const w = 30 * k, h = 18 * k;
  c.fillStyle = "#b7a67c"; c.strokeStyle = VARI.muste; c.lineWidth = 1.5;
  c.beginPath(); c.moveTo(x - w, y);
  c.bezierCurveTo(x - w * 0.55, y - h * 1.35, x + w * 0.45, y - h * 1.35, x + w, y);
  c.closePath(); c.fill(); c.stroke();
  // varjopuoli viivoituksella
  c.save(); c.beginPath(); c.moveTo(x - w, y); c.bezierCurveTo(x - w * 0.55, y - h * 1.35, x + w * 0.45, y - h * 1.35, x + w, y); c.closePath(); c.clip();
  c.strokeStyle = "rgba(42,33,24,.45)"; c.lineWidth = 1;
  for (let i = 0; i < 9; i++) { const sx = x + w * 0.05 + i * w * 0.12; c.beginPath(); c.moveTo(sx, y - h * 1.2); c.lineTo(sx + w * 0.12, y); c.stroke(); }
  // lumilakki
  c.fillStyle = "rgba(250,248,240,.85)"; c.beginPath(); c.ellipse(x - w * 0.05, y - h * 0.98, w * 0.32, h * 0.18, 0, 0, 7); c.fill();
  c.restore();
}

function heina(c, x, y) {
  c.strokeStyle = "rgba(60,50,25,.5)"; c.lineWidth = 1;
  c.beginPath(); c.moveTo(x - 3, y); c.lineTo(x - 4, y - 4); c.moveTo(x, y); c.lineTo(x, y - 5); c.moveTo(x + 3, y); c.lineTo(x + 4, y - 4); c.stroke();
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
  c.fillStyle = "rgba(190,160,110,.65)"; c.beginPath(); c.ellipse(x, y, 30, 20, 0, 0, 7); c.fill();
  const talot = [[-11, -3, 1], [11, -6, 0.9], [0, 8, 1.15]];
  talot.sort((a, b) => a[1] - b[1]);
  for (const [dx, dy, k] of talot) talo(c, x + dx, y + dy, k, rnd);
}
