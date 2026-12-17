// Metsäpeite: Suomen maa-alue on metsän peitossa kuten naapurimaat. Näkyvissä ovat vain kaupungit,
// niitä yhdistävät tiet (kapea aukko tien ympärillä) ja kartoitetut ruudut. Kaupunkien ruudutkin
// ovat metsää: kylä ja nimi piirretään metsän päälle, kallioperä paljastuu vasta kartoittamalla. Kartoitus avaa ruudun
// kallioperän kaikille pelaajille; aukko ulottuu hieman naapuriruutuihin, joten myös lähiseudun
// kalliosta näkyy vilauksia. Metsä piirretään omalle kankaalleen (#metsakerros) laudan päälle.

// Kuusikuvio: saumaton laatta, jota toistetaan koko maan yli
function metsaKuvio() {
  const S = 240, c = document.createElement("canvas"); c.width = c.height = S;
  const g = c.getContext("2d"), rnd = mulberry(4242);
  g.fillStyle = "#5b6c4c"; g.fillRect(0, 0, S, S);
  // aluskasvillisuuden laikut
  for (let i = 0; i < 90; i++) {
    g.fillStyle = rnd() < 0.5 ? "rgba(120,135,80,.18)" : "rgba(30,40,24,.16)";
    const x = rnd() * S, y = rnd() * S, r = 4 + rnd() * 10;
    for (const [dx, dy] of [[0, 0], [S, 0], [-S, 0], [0, S], [0, -S]]) { g.beginPath(); g.ellipse(x + dx, y + dy, r, r * 0.7, 0, 0, 7); g.fill(); }
  }
  const puut = [], ASKEL = 5.2;
  for (let y = 0; y < S; y += ASKEL) for (let x = 0; x < S; x += ASKEL) {
    if (rnd() < 0.08) continue;
    puut.push({ x: x + (rnd() - 0.5) * ASKEL, y: y + (rnd() - 0.5) * ASKEL, k: 0.42 + rnd() * 0.22, lehti: rnd() < 0.035, s: rnd() });
  }
  const kaikki = [];
  for (const p of puut) for (const dx of [-S, 0, S]) for (const dy of [-S, 0, S]) {
    const x = p.x + dx, y = p.y + dy;
    if (x > -10 && x < S + 10 && y > -4 && y < S + 20) kaikki.push({ ...p, x, y });
  }
  kaikki.sort((a, b) => a.y - b.y);
  const SAVYT = ["#34442b", "#3f5334", "#394a2f", "#475c3e"];
  for (const p of kaikki) {
    const { x, y, k } = p;
    if (p.lehti) {                                                // koivu tai haapa
      const r = 4.2 * k * 1.6;
      g.fillStyle = p.s < 0.5 ? "#6f7f45" : "#80864a"; g.strokeStyle = "#1e271a"; g.lineWidth = 0.8;
      g.beginPath(); g.arc(x, y - r, r, 0, 7); g.fill(); g.stroke();
      g.fillStyle = "rgba(255,240,180,.25)"; g.beginPath(); g.arc(x - r * 0.3, y - r * 1.3, r * 0.35, 0, 7); g.fill();
      continue;
    }
    const h = 17 * k, w = 6.2 * k;
    g.fillStyle = "rgba(15,20,8,.28)"; g.beginPath(); g.ellipse(x + 1.5, y, w * 0.8, 1.6, 0, 0, 7); g.fill();
    g.fillStyle = SAVYT[(p.s * SAVYT.length) | 0]; g.strokeStyle = "#1a2216"; g.lineWidth = 0.8;
    g.beginPath();
    g.moveTo(x, y - h);
    g.lineTo(x + w * 0.45, y - h * 0.6); g.lineTo(x + w * 0.25, y - h * 0.62);
    g.lineTo(x + w, y - 1); g.lineTo(x - w, y - 1);
    g.lineTo(x - w * 0.25, y - h * 0.62); g.lineTo(x - w * 0.45, y - h * 0.6);
    g.closePath(); g.fill(); g.stroke();
    g.strokeStyle = "rgba(170,200,130,.3)"; g.beginPath(); g.moveTo(x - w * 0.1, y - h * 0.85); g.lineTo(x - w * 0.5, y - h * 0.2); g.stroke();
  }
  return c;
}

// Aukkomaski 1 px/km: 1 = näkyvissä, 0 = metsää. Reunat pehmennetään ja rikotaan kohinalla,
// jotta aukot näyttävät metsään hakatuilta eivätkä suorakaiteilta.
function metsaAukot(data, avoimet) {
  const L = data.km.leveys, K = data.km.korkeus, p = data.pieni;
  const ruudut = new Float32Array(L * K), tiet = new Float32Array(L * K);
  for (const avain of avoimet) {
    const [r, k] = avain.split(",").map(Number);
    for (let y = r * p; y < (r + 1) * p; y++) ruudut.fill(1, y * L + k * p, y * L + (k + 1) * p);
  }
  const leima = (x, y, sade) => {                                 // pyöreä leima tien kohdalle
    for (let yy = Math.floor(y - sade); yy <= y + sade; yy++) for (let xx = Math.floor(x - sade); xx <= x + sade; xx++)
      if (xx >= 0 && yy >= 0 && xx < L && yy < K && (xx + 0.5 - x) ** 2 + (yy + 0.5 - y) ** 2 <= sade * sade) tiet[yy * L + xx] = 1;
  };
  for (const tie of data.tiet || []) {
    if (tie.tyyppi === "laiva") continue;
    const pts = tie.pisteet;
    for (let a = 0; a < pts.length - 1; a++) {
      if (tie.lautta[a] && tie.lautta[a + 1]) continue;
      const [x0, y0] = pts[a], [x1, y1] = pts[a + 1], n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 0.5));
      for (let t = 0; t <= n; t++) leima(x0 + (x1 - x0) * t / n, y0 + (y1 - y0) * t / n, 1.3);
    }
  }
  const sumenna = (a, sade) => {                                  // laatikkosumennus vaaka + pysty
    const t = new Float32Array(L * K), d = 2 * sade + 1;
    for (let y = 0; y < K; y++) { let s = 0; const o = y * L;
      for (let x = -sade; x < L + sade; x++) { if (x + sade < L) s += a[o + x + sade]; if (x - sade - 1 >= 0) s -= a[o + x - sade - 1]; if (x >= 0 && x < L) t[o + x] = s / d; } }
    for (let x = 0; x < L; x++) { let s = 0;
      for (let y = -sade; y < K + sade; y++) { if (y + sade < K) s += t[(y + sade) * L + x]; if (y - sade - 1 >= 0) s -= t[(y - sade - 1) * L + x]; if (y >= 0 && y < K) a[y * L + x] = s / d; } }
  };
  sumenna(ruudut, 3); sumenna(ruudut, 3);
  sumenna(tiet, 1);
  const kohina = teeKohina(mulberry(777));
  const alfa = new Float32Array(L * K);
  for (let y = 0; y < K; y++) for (let x = 0; x < L; x++) {
    const i = y * L + x, n = kohina.fbm(x / 5, y / 5, 3);
    const a1 = (ruudut[i] - 0.3 + 0.2 * n) * 5 + 0.5;      // ruutuaukko ulottuu pari km ruudun yli
    const a2 = (tiet[i] - 0.4 + 0.25 * n) * 3 + 0.5;
    alfa[i] = Math.min(1, Math.max(0, a1, a2));
  }
  return alfa;
}

function alfaKankaalle(alfa, L, K, rgb) {
  const c = document.createElement("canvas"); c.width = L; c.height = K;
  const g = c.getContext("2d"), kuva = g.createImageData(L, K), d = kuva.data;
  for (let i = 0; i < L * K; i++) { d[i * 4] = rgb[0]; d[i * 4 + 1] = rgb[1]; d[i * 4 + 2] = rgb[2]; d[i * 4 + 3] = alfa[i] * 255; }
  g.putImageData(kuva, 0, 0);
  return c;
}

let _metsaKuvio = null, _metsaVaihtelu = null;
// Piirtää metsäkerroksen. avoimet: Set "r,k" kartoitetuista ruuduista.
function piirraMetsa(canvas, data, vesikerros, avoimet, ilmanMetsaa = false) {
  const W = data.km.leveys * KM, H = data.km.korkeus * KM, L = data.km.leveys, K = data.km.korkeus;
  if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
  const c = canvas.getContext("2d");
  c.globalCompositeOperation = "source-over"; c.clearRect(0, 0, W, H);
  if (ilmanMetsaa) {                                                // tarkastelutila: koko kallioperä näkyvissä
    piirraRuudukko(c, data);
    piirraTiet(c, (data.tiet || []).filter((t) => t.tyyppi === "laiva"));
    piirraKaupungit(c, data);
    return;
  }
  _metsaKuvio = _metsaKuvio || c.createPattern(metsaKuvio(), "repeat");
  c.fillStyle = _metsaKuvio; c.fillRect(0, 0, W, H);
  if (!_metsaVaihtelu) {                                            // laajat tummemmat kuusikot ja vaaleammat suot
    const kv = teeKohina(mulberry(31337)), vL = L / 4, vK = K / 4, a = new Float32Array(vL * vK), b = new Float32Array(vL * vK);
    for (let y = 0; y < vK; y++) for (let x = 0; x < vL; x++) {
      const n = kv.fbm(x / 9, y / 9, 3), s = kv.fbm(x / 4 + 50, y / 4 + 50, 2);
      a[y * vL + x] = Math.max(0, n) * 0.4;
      b[y * vL + x] = Math.max(0, s - 0.3) * 0.55;
    }
    _metsaVaihtelu = [alfaKankaalle(a, vL, vK, [22, 30, 16]), alfaKankaalle(b, vL, vK, [140, 146, 96])];
  }
  c.imageSmoothingEnabled = true;
  for (const v of _metsaVaihtelu) c.drawImage(v, 0, 0, W, H);
  c.drawImage(vesikerros, 0, 0, W, H);                             // meri, järvet, naapurimaat ja rajaviiva
  piirraPuistot(c, data, false);

  // Aukot: kaupungit, tiet ja kartoitetut ruudut
  const alfa = metsaAukot(data, avoimet);
  c.globalCompositeOperation = "destination-out";
  c.drawImage(alfaKankaalle(alfa, L, K, [0, 0, 0]), 0, 0, W, H);
  // Metsän varjo aukon reunalla (valo vasemmalta ylhäältä)
  const varjo = new Float32Array(L * K);
  for (let y = 1; y < K; y++) for (let x = 1; x < L; x++) { const i = y * L + x; varjo[i] = alfa[i] * (1 - alfa[i - L - 1]) * 0.45; }
  c.globalCompositeOperation = "source-over";
  c.drawImage(alfaKankaalle(varjo, L, K, [12, 16, 8]), 0, 0, W, H);
  piirraRuudukko(c, data);
  piirraTiet(c, (data.tiet || []).filter((t) => t.tyyppi === "laiva"));   // laivareitit meren päälle
  piirraKaupungit(c, data);                                        // kylät ja nimet metsän päälle
}
