// Lautapelikartta: piirtää kallioperäruudukon canvasille lämpimällä, käsinpiirretyllä tyylillä.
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
const MERI = "#a9c9c4", PAPERI = "#efe2c4", MUSTE = "#3b2b20";
const RUUTU = 56; // pikseliä per pieni ruutu canvasilla
const REUNA = 44; // reunus koordinaateille

// Toistettava satunnaisluku (sama kartta joka kerta)
function siemen(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

function savyta(hex, m) {
  const n = parseInt(hex.slice(1), 16);
  const k = (v) => Math.max(0, Math.min(255, Math.round(v * m)));
  return `rgb(${k(n >> 16)},${k((n >> 8) & 255)},${k(n & 255)})`;
}

function piirraLauta(canvas, data) {
  const { sarakkeet: S, rivit: Rv, iso: I, ruudut } = data;
  canvas.width = S * RUUTU + 2 * REUNA;
  canvas.height = Rv * RUUTU + 2 * REUNA;
  const c = canvas.getContext("2d");
  const rnd = siemen(1917);
  const maa = (r, k) => r >= 0 && r < Rv && k >= 0 && k < S && ruudut[r][k] !== ".";

  // Paperitausta ja meri
  c.fillStyle = PAPERI; c.fillRect(0, 0, canvas.width, canvas.height);
  c.save(); c.translate(REUNA, REUNA);
  c.fillStyle = MERI; c.fillRect(0, 0, S * RUUTU, Rv * RUUTU);
  // Aaltoviivat merelle
  c.strokeStyle = "#ffffff70"; c.lineWidth = 2; c.lineCap = "round";
  for (let i = 0; i < S * Rv * 0.35; i++) {
    const x = rnd() * S * RUUTU, y = rnd() * Rv * RUUTU;
    if (maa(Math.floor(y / RUUTU), Math.floor(x / RUUTU))) continue;
    c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + 6, y - 5, x + 12, y); c.quadraticCurveTo(x + 18, y + 5, x + 24, y); c.stroke();
  }

  // Rannikon "korkeuskäyrät" meren puolella
  for (const [leveys, alfa] of [[22, 0.18], [12, 0.25]]) {
    c.strokeStyle = `rgba(255,255,255,${alfa})`; c.lineWidth = leveys;
    for (let r = 0; r < Rv; r++) for (let k = 0; k < S; k++) if (maa(r, k)) c.strokeRect(k * RUUTU, r * RUUTU, RUUTU, RUUTU);
  }

  // Maaruudut: väri + kivilajin kuviointi
  for (let r = 0; r < Rv; r++) for (let k = 0; k < S; k++) {
    const t = ruudut[r][k]; if (t === ".") continue;
    const x = k * RUUTU, y = r * RUUTU;
    c.fillStyle = savyta(KIVET[t].vari, 0.95 + rnd() * 0.1);
    c.fillRect(x, y, RUUTU, RUUTU);
    kuvioi(c, t, x, y, rnd);
  }

  // Pienten ruutujen ohuet katkoviivat
  c.strokeStyle = "rgba(59,43,32,.28)"; c.lineWidth = 1.2; c.setLineDash([4, 5]);
  for (let r = 0; r < Rv; r++) for (let k = 0; k < S; k++) {
    if (!maa(r, k)) continue;
    const x = k * RUUTU, y = r * RUUTU;
    if (k % I !== I - 1 && maa(r, k + 1)) viiva(c, x + RUUTU, y, x + RUUTU, y + RUUTU);
    if (r % I !== I - 1 && maa(r + 1, k)) viiva(c, x, y + RUUTU, x + RUUTU, y + RUUTU);
  }
  c.setLineDash([]);

  // Isojen ruutujen rajat: paksu musteviiva
  c.strokeStyle = "rgba(59,43,32,.75)"; c.lineWidth = 3.5; c.lineCap = "round";
  for (let r = 0; r < Rv; r++) for (let k = 0; k < S; k++) {
    if (!maa(r, k)) continue;
    const x = k * RUUTU, y = r * RUUTU;
    if (k % I === I - 1 && maa(r, k + 1)) viiva(c, x + RUUTU, y, x + RUUTU, y + RUUTU, rnd);
    if (r % I === I - 1 && maa(r + 1, k)) viiva(c, x, y + RUUTU, x + RUUTU, y + RUUTU, rnd);
  }

  // Rantaviiva
  c.strokeStyle = MUSTE; c.lineWidth = 4;
  for (let r = 0; r < Rv; r++) for (let k = 0; k < S; k++) {
    if (!maa(r, k)) continue;
    const x = k * RUUTU, y = r * RUUTU;
    if (!maa(r - 1, k)) viiva(c, x, y, x + RUUTU, y, rnd);
    if (!maa(r + 1, k)) viiva(c, x, y + RUUTU, x + RUUTU, y + RUUTU, rnd);
    if (!maa(r, k - 1)) viiva(c, x, y, x, y + RUUTU, rnd);
    if (!maa(r, k + 1)) viiva(c, x + RUUTU, y, x + RUUTU, y + RUUTU, rnd);
  }
  c.restore();

  // Reunus ja koordinaatit (isot ruudut: A, B, C… ja 1, 2, 3…)
  c.strokeStyle = MUSTE; c.lineWidth = 3; c.strokeRect(REUNA - 2, REUNA - 2, S * RUUTU + 4, Rv * RUUTU + 4);
  c.fillStyle = MUSTE; c.font = "bold 22px Georgia, serif"; c.textAlign = "center"; c.textBaseline = "middle";
  for (let k = 0; k < S / I; k++) {
    const x = REUNA + (k + 0.5) * I * RUUTU, kirjain = String.fromCharCode(65 + k);
    c.fillText(kirjain, x, REUNA / 2); c.fillText(kirjain, x, canvas.height - REUNA / 2);
  }
  for (let r = 0; r < Rv / I; r++) {
    const y = REUNA + (r + 0.5) * I * RUUTU;
    c.fillText(r + 1, REUNA / 2, y); c.fillText(r + 1, canvas.width - REUNA / 2, y);
  }
}

// Hieman huojuva viiva, jotta jälki näyttää käsin piirretyltä
function viiva(c, x1, y1, x2, y2, rnd) {
  c.beginPath(); c.moveTo(x1, y1);
  if (rnd) {
    const mx = (x1 + x2) / 2 + (rnd() - 0.5) * 2.5, my = (y1 + y2) / 2 + (rnd() - 0.5) * 2.5;
    c.quadraticCurveTo(mx, my, x2, y2);
  } else c.lineTo(x2, y2);
  c.stroke();
}

// Kivilajikohtaiset pikkukuviot (kuin karttasymbolit)
function kuvioi(c, t, x, y, rnd) {
  c.save();
  c.strokeStyle = "rgba(59,43,32,.35)"; c.fillStyle = "rgba(59,43,32,.35)"; c.lineWidth = 1.6; c.lineCap = "round";
  const n = 3 + Math.floor(rnd() * 3);
  for (let i = 0; i < n; i++) {
    const px = x + 8 + rnd() * (RUUTU - 16), py = y + 8 + rnd() * (RUUTU - 16);
    c.beginPath();
    switch (t) {
      case "R": case "G": // graniitit: pienet ristit
        c.moveTo(px - 4, py); c.lineTo(px + 4, py); c.moveTo(px, py - 4); c.lineTo(px, py + 4); c.stroke(); break;
      case "D": // granodioriitti: pisteet
        c.arc(px, py, 1.8, 0, 7); c.fill(); break;
      case "L": // liuske: aaltoileva liuskeisuus
        c.moveTo(px - 7, py); c.quadraticCurveTo(px - 3, py - 4, px, py); c.quadraticCurveTo(px + 3, py + 4, px + 7, py); c.stroke(); break;
      case "V": // vihreäkivi: kolmiot
        c.moveTo(px, py - 4); c.lineTo(px + 4, py + 3); c.lineTo(px - 4, py + 3); c.closePath(); c.stroke(); break;
      case "E": // emäksiset: täytetyt ympyrät
        c.fillStyle = "rgba(30,20,15,.45)"; c.arc(px, py, 3, 0, 7); c.fill(); break;
      case "P": // pohjagneissi: lyhyet viivaparit
        c.moveTo(px - 6, py - 2); c.lineTo(px + 6, py - 3); c.moveTo(px - 6, py + 2); c.lineTo(px + 6, py + 1); c.stroke(); break;
      case "K": // kvartsiitti: kimallus
        c.strokeStyle = "rgba(255,255,255,.7)";
        c.moveTo(px - 4, py); c.lineTo(px + 4, py); c.moveTo(px, py - 4); c.lineTo(px, py + 4);
        c.moveTo(px - 2.5, py - 2.5); c.lineTo(px + 2.5, py + 2.5); c.moveTo(px + 2.5, py - 2.5); c.lineTo(px - 2.5, py + 2.5); c.stroke(); break;
    }
  }
  c.restore();
}
