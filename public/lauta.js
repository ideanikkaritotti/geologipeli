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
async function piirraLauta(canvas, data) {
  const pohja = await lataaKuva("pohjakartta.webp");
  RUUTU = data.pieni * KM;
  const W = data.km.leveys * KM, H = data.km.korkeus * KM;
  canvas.width = W + 2 * REUNA; canvas.height = H + 2 * REUNA;
  const c = canvas.getContext("2d");
  const rnd = siemen(1917);

  c.save(); c.translate(REUNA, REUNA);
  c.drawImage(pohja, 0, 0, W, H);

  // Kaupungit
  const kaup = data.kaupungit.map((k) => ({ ...k, px: k.x * KM, py: k.y * KM }));
  for (const k of kaup) kyla(c, k.px, k.py, rnd);
  c.textAlign = "center"; c.textBaseline = "middle";
  for (const k of kaup) {
    c.font = "bold 19px Georgia, 'Times New Roman', serif";
    const w = c.measureText(k.nimi).width + 16, y = k.py + 32;
    c.fillStyle = "rgba(242,232,206,.92)"; c.strokeStyle = VARI.muste; c.lineWidth = 1.5;
    c.beginPath(); c.roundRect(k.px - w / 2, y - 12, w, 24, 4); c.fill(); c.stroke();
    c.fillStyle = VARI.muste; c.fillText(k.nimi, k.px, y + 1);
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
