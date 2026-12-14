// Geologipeli – malmipörssi ja vuodenvaihteen Galtonin lauta.
// Palvelin (Pelihuone) arpoo jokaiselle malmille pallon reitin; kaikki pelaajat näkevät saman.
// Käyttää peli.js:n MALMIT-listaa (nimet, värit, arvojärjestys) ja ws-yhteyttä.

let porssi = null;
let kourut = [-50, -25, -15, -5, 0, 10, 15, 25, 50, 100];
let animaatioKaynnissa = false;

const euroa = (h) => h.toLocaleString("fi-FI") + " €";
const prosentti = (p) => (p > 0 ? "+" : p < 0 ? "−" : "±") + Math.abs(p) + " %";

function asetaPorssi(pr, k) {
  porssi = pr;
  if (k) kourut = k;
  if (!animaatioKaynnissa) piirraKurssit();
}

// Pörssipaneelin lista: nimi, kurssiviiva, hinta ja viimeisin muutos
function piirraKurssit() {
  if (!porssi) return;
  $("porssivuosi").textContent = `Vuosi ${porssi.vuosi}`;
  const lista = $("kurssilista");
  lista.innerHTML = "";
  for (const m of MALMIT) {
    const h = porssi.hinnat[m.id];
    if (!h) continue;
    const nyt = h[h.length - 1], ennen = h.length > 1 ? h[h.length - 2] : nyt;
    const muutos = Math.round((nyt / ennen - 1) * 100);
    const li = document.createElement("li");
    li.innerHTML = `<span class="kurssinimi"><i style="background:${m.vari}"></i>${m.nimi}</span>
      <canvas width="128" height="44"></canvas><b>${euroa(nyt)}</b>
      <span class="kurssimuutos ${muutos > 0 ? "nousu" : muutos < 0 ? "lasku" : ""}">${h.length > 1 ? prosentti(muutos) : "–"}</span>`;
    li.title = `${m.nimi}: ${h.map(euroa).join(" → ")}`;
    piirraKurssiviiva(li.querySelector("canvas"), h, m.vari);
    lista.appendChild(li);
  }
}

function piirraKurssiviiva(cv, h, vari) {
  const c = cv.getContext("2d"), W = cv.width, H = cv.height, n = Math.min(h.length, 20), arvot = h.slice(-n);
  const min = Math.min(...arvot), max = Math.max(...arvot), vali = max - min || 1;
  const x = (i) => (n === 1 ? W / 2 : 4 + (i / (n - 1)) * (W - 8));
  const y = (v) => H - 5 - ((v - min) / vali) * (H - 10);
  c.strokeStyle = "rgba(255,240,210,.15)"; c.lineWidth = 1;
  c.beginPath(); c.moveTo(0, y(arvot[0])); c.lineTo(W, y(arvot[0])); c.stroke();      // lähtötaso
  c.strokeStyle = vari; c.lineWidth = 3; c.lineJoin = "round";
  c.beginPath(); arvot.forEach((v, i) => (i ? c.lineTo(x(i), y(v)) : c.moveTo(x(i), y(v)))); c.stroke();
  c.fillStyle = vari; c.beginPath(); c.arc(x(n - 1), y(arvot[n - 1]), 4, 0, 7); c.fill();
}

$("vuosinappi").addEventListener("click", () => {
  if (animaatioKaynnissa || ws?.readyState !== 1) return;
  ws.send(JSON.stringify({ tyyppi: "vuosi" }));
});

// --- Galtonin lauta ---
const GL = { W: 380, H: 390, rivit: 9, dy: 24, yla: 46 };
function vuodenvaihde(v) {
  if (v.kourut) kourut = v.kourut;
  animaatioKaynnissa = true;
  $("vuosinappi").disabled = true;
  clearTimeout(vuodenvaihde.sulku);   // edellisen vuoden sulkuajastin ei saa piilottaa uutta animaatiota
  cancelAnimationFrame(vuodenvaihde.kehys);
  const ikkuna = $("galton"), cv = $("galtonkangas"), tulokset = $("galtontulokset");
  $("galtonotsikko").textContent = `Vuodenvaihde: vuosi ${v.porssi.vuosi} alkaa`;
  tulokset.innerHTML = "";
  ikkuna.hidden = false;
  const dpr = window.devicePixelRatio || 1;
  cv.width = GL.W * dpr; cv.height = GL.H * dpr;
  const c = cv.getContext("2d"); c.scale(dpr, dpr);
  const n = kourut.length, rivit = n - 1, dx = (GL.W - 20) / n, x0 = GL.W / 2;
  const pohja = GL.yla + rivit * GL.dy + 14, alareuna = GL.H - 34;
  const kouruX = (k) => x0 + (k - (n - 1) / 2) * dx;
  const pallot = MALMIT.filter((m) => v.polut[m.id]).map((m, i) => ({
    m, polku: v.polut[m.id], alku: i * 420, kouru: v.polut[m.id].reduce((a, b) => a + b, 0), valmis: false,
  }));
  const pino = new Array(n).fill(0);
  const R = 7, rivinAika = 150;

  function pallonPaikka(p, t) {
    // ennen ensimmäistä nastaa: putoaa suppilosta
    if (t < 0) return null;
    const pudotus = 260;
    if (t < pudotus) { const u = t / pudotus; return [x0, 10 + (GL.yla - R - 10) * u * u]; }
    t -= pudotus;
    const r = Math.floor(t / rivinAika);
    if (r < rivit) {
      const u = (t % rivinAika) / rivinAika;
      const oikeat = p.polku.slice(0, r).reduce((a, b) => a + b, 0);
      const xa = x0 + (oikeat - r / 2) * dx, xb = xa + (p.polku[r] ? dx / 2 : -dx / 2);
      const ya = GL.yla + r * GL.dy - R;
      return [xa + (xb - xa) * u, ya + GL.dy * u * u - 9 * Math.sin(Math.PI * u) * (1 - u)];
    }
    // kouruun
    t -= rivit * rivinAika;
    const loppuY = alareuna - R - p.paikka * (2 * R + 1);
    const ya = GL.yla + rivit * GL.dy - R, u = Math.min(1, t / 380);
    if (u >= 1) return [kouruX(p.kouru), loppuY, true];
    return [kouruX(p.kouru), ya + (loppuY - ya) * u * u];
  }

  function piirra(aika) {
    c.clearRect(0, 0, GL.W, GL.H);
    // nastat
    c.fillStyle = "rgba(244,234,214,.55)";
    for (let r = 0; r < rivit; r++) for (let j = 0; j <= r; j++) {
      c.beginPath(); c.arc(x0 + (j - r / 2) * dx, GL.yla + r * GL.dy, 3, 0, 7); c.fill();
    }
    // kourut ja niiden arvot
    c.strokeStyle = "rgba(244,234,214,.35)"; c.lineWidth = 1.5;
    for (let k = 0; k <= n; k++) { const x = x0 + (k - n / 2) * dx; c.beginPath(); c.moveTo(x, pohja); c.lineTo(x, alareuna); c.stroke(); }
    c.beginPath(); c.moveTo(x0 - (n / 2) * dx, alareuna); c.lineTo(x0 + (n / 2) * dx, alareuna); c.stroke();
    c.font = "600 11px system-ui, sans-serif"; c.textAlign = "center";
    kourut.forEach((p, k) => {
      c.fillStyle = p > 0 ? "#8fd18a" : p < 0 ? "#f08a7a" : "#f4ead6";
      c.fillText((p > 0 ? "+" : "") + p + "%", kouruX(k), alareuna + 16);
    });
    // pallot
    let kaikkiValmiit = true;
    for (const p of pallot) {
      if (p.paikka === undefined && aika - p.alku >= 260 + rivit * rivinAika) p.paikka = pino[p.kouru]++;
      const sij = pallonPaikka(p, aika - p.alku);
      if (!sij || !sij[2]) kaikkiValmiit = false;
      if (!sij) continue;
      if (sij[2] && !p.valmis) { p.valmis = true; naytaTulos(p); }
      c.fillStyle = p.m.vari; c.strokeStyle = "#1c160f"; c.lineWidth = 1.5;
      c.beginPath(); c.arc(sij[0], sij[1], R, 0, 7); c.fill(); c.stroke();
    }
    return kaikkiValmiit;
  }

  function naytaTulos(p) {
    const muutos = v.muutokset[p.m.id];
    const rivi = document.createElement("div");
    rivi.innerHTML = `<i style="background:${p.m.vari}"></i>${p.m.nimi}<b class="${muutos > 0 ? "nousu" : muutos < 0 ? "lasku" : ""}">${prosentti(muutos)}</b>`;
    tulokset.appendChild(rivi);
  }

  const alku = performance.now();
  function kehys(nyt) {
    if (!piirra(nyt - alku)) { vuodenvaihde.kehys = requestAnimationFrame(kehys); return; }
    // valmis: päivitä pörssi ja sulje hetken päästä
    animaatioKaynnissa = false;
    asetaPorssi(v.porssi);
    $("vuosinappi").disabled = false;
    vuodenvaihde.sulku = setTimeout(() => { $("galton").hidden = true; }, 7000);
  }
  vuodenvaihde.kehys = requestAnimationFrame(kehys);
}
$("galtonsulje").addEventListener("click", () => { if (!animaatioKaynnissa) $("galton").hidden = true; });
