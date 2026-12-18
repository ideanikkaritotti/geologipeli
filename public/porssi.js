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

// Pörssipaneelin lista: nimi, kurssiviiva, hinta ja viimeisin muutos.
// Kurssiviivan päällä hiirellä (tai sormella liu'uttaen) näkee kunkin vuoden hinnan.
const VIIVAN_VUODET = 20;
function piirraKurssit() {
  if (!porssi) return;
  $("porssivuosi").textContent = `Vuosi ${porssi.vuosi}`;
  const lista = $("kurssilista");
  lista.innerHTML = "";
  for (const m of MALMIT) {
    const h = porssi.hinnat[m.id];
    if (!h) continue;
    const li = document.createElement("li");
    li.innerHTML = `<span class="kurssinimi">${symboli(m.id)}${m.nimi}</span>
      <canvas width="128" height="44"></canvas><b></b><span class="kurssimuutos"></span>
      <button class="myynappi" type="button" data-id="${m.id}">Myy</button>`;
    li.querySelector(".myynappi").addEventListener("click", () => {
      if (ws?.readyState === 1 && (varat[m.id] || 0) > 0) ws.send(JSON.stringify({ tyyppi: "myy", malmi: m.id }));
    });
    const cv = li.querySelector("canvas"), arvot = h.slice(-VIIVAN_VUODET);
    const naytaVuosi = (i) => {     // i = indeksi arvoissa, -1 = nykyhetki
      const j = i < 0 ? arvot.length - 1 : i;
      const ennen = j > 0 ? arvot[j - 1] : h.length > arvot.length ? h[h.length - arvot.length - 1] : null;
      const muutos = ennen ? Math.round((arvot[j] / ennen - 1) * 100) : null;
      const vuosi = porssi.vuosi - (arvot.length - 1 - j);
      li.querySelector("b").textContent = euroa(arvot[j]);
      const mu = li.querySelector(".kurssimuutos");
      mu.textContent = i < 0 ? (muutos === null ? "–" : prosentti(muutos)) : `vuosi ${vuosi}`;
      mu.className = "kurssimuutos " + (i >= 0 ? "vuosi" : muutos > 0 ? "nousu" : muutos < 0 ? "lasku" : "");
      li.classList.toggle("selaa", i >= 0);
      piirraKurssiviiva(cv, arvot, m.vari, i);
    };
    const kohta = (e) => {
      const r = cv.getBoundingClientRect(), u = (e.clientX - r.left) / r.width;
      return Math.max(0, Math.min(arvot.length - 1, Math.round(u * (arvot.length - 1))));
    };
    cv.addEventListener("pointerdown", (e) => { cv.setPointerCapture(e.pointerId); naytaVuosi(kohta(e)); });
    cv.addEventListener("pointermove", (e) => { if (e.pointerType === "mouse" || cv.hasPointerCapture(e.pointerId)) naytaVuosi(kohta(e)); });
    cv.addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse") naytaVuosi(-1); });
    cv.addEventListener("pointerup", (e) => { if (e.pointerType !== "mouse") naytaVuosi(-1); });
    cv.addEventListener("pointercancel", () => naytaVuosi(-1));
    naytaVuosi(-1);
    lista.appendChild(li);
  }
  paivitaMyyntinapit();
}

// Myy-napit: myy koko varaston pörssin nykyhinnalla. Pois käytöstä, jos malmia ei ole tai vuodenvaihde on kesken.
function paivitaMyyntinapit() {
  if (!porssi) return;
  for (const nappi of document.querySelectorAll("#kurssilista .myynappi")) {
    const id = nappi.dataset.id, maara = varat[id] || 0, hinta = porssi.hinnat[id]?.at(-1) || 0;
    nappi.textContent = maara > 0 ? `Myy ${maara}` : "Myy";
    nappi.disabled = maara <= 0 || animaatioKaynnissa;
    nappi.title = maara > 0 ? `Myy ${maara} kpl à ${euroa(hinta)} = ${euroa(maara * hinta)}` : "Sinulla ei ole tätä malmia";
  }
}

// Pörssin nollaus: keskeneräinen vuodenvaihde keskeytetään, ettei se palauta vanhoja kursseja
function nollaaPorssiNakyma(pr) {
  if (animaatioKaynnissa) {
    cancelAnimationFrame(vuodenvaihde.kehys);
    animaatioKaynnissa = false;
    $("galton").hidden = true;
    $("vuosinappi").disabled = false;
  }
  asetaPorssi(pr);
}

$("nollaaporssi").addEventListener("click", function () {
  // kaksi painallusta: ensimmäinen kysyy varmistuksen
  if (ws?.readyState !== 1) return;
  if (!this.classList.contains("varmista")) {
    this.classList.add("varmista"); this.textContent = "Varmasti?";
    clearTimeout(this.ajastin);
    this.ajastin = setTimeout(() => { this.classList.remove("varmista"); this.textContent = "Nollaa"; }, 3000);
    return;
  }
  clearTimeout(this.ajastin); this.classList.remove("varmista"); this.textContent = "Nollaa";
  ws.send(JSON.stringify({ tyyppi: "nollaa_porssi" }));
});

function piirraKurssiviiva(cv, arvot, vari, valittu = -1) {
  // piirtotarkkuus näkyvän koon mukaan (puhelimella viiva on leveämpi)
  if (cv.clientWidth) { cv.width = cv.clientWidth * 2; cv.height = cv.clientHeight * 2; }
  const c = cv.getContext("2d"), W = cv.width, H = cv.height, n = arvot.length;
  c.clearRect(0, 0, W, H);
  const min = Math.min(...arvot), max = Math.max(...arvot), vali = max - min || 1;
  const x = (i) => (n === 1 ? W / 2 : 5 + (i / (n - 1)) * (W - 10));
  const y = (v) => H - 5 - ((v - min) / vali) * (H - 10);
  c.strokeStyle = "rgba(255,240,210,.15)"; c.lineWidth = 1;
  c.beginPath(); c.moveTo(0, y(arvot[0])); c.lineTo(W, y(arvot[0])); c.stroke();      // lähtötaso
  c.strokeStyle = vari; c.lineWidth = 3; c.lineJoin = "round";
  c.beginPath(); arvot.forEach((v, i) => (i ? c.lineTo(x(i), y(v)) : c.moveTo(x(i), y(v)))); c.stroke();
  const k = valittu >= 0 ? valittu : n - 1;
  if (valittu >= 0) { c.strokeStyle = "rgba(255,240,210,.6)"; c.lineWidth = 1.5; c.beginPath(); c.moveTo(x(k), 0); c.lineTo(x(k), H); c.stroke(); }
  c.fillStyle = vari; c.strokeStyle = "#1c160f"; c.lineWidth = 2;
  c.beginPath(); c.arc(x(k), y(arvot[k]), valittu >= 0 ? 5.5 : 4, 0, 7); c.fill(); if (valittu >= 0) c.stroke();
}

document.querySelector('[data-paneeli="paneeli-porssi"]').addEventListener("click", () => setTimeout(piirraKurssit));

$("vuosinappi").addEventListener("click", () => {
  if (animaatioKaynnissa || ws?.readyState !== 1) return;
  ws.send(JSON.stringify({ tyyppi: "vuosi" }));
});

// --- Galtonin lauta ---
// Palvelin arpoo jokaiselle malmille 9 vasen/oikea-valintaa -> kouru k (binomijakauma).
// Lauta piirretään tiheämmäksi: 18 nastariviä puolikkailla askelilla. Pallolle arvotaan
// 18 askeleen reitti, jossa on täsmälleen 2k oikealle-askelta, joten se päätyy palvelimen
// kouruun ja todennäköisyydet pysyvät samoina.
const GRIVIT = 18;

function satunnainenReitti(kouru) {
  const r = Array.from({ length: GRIVIT }, (_, i) => (i < 2 * kouru ? 1 : 0));
  for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [r[i], r[j]] = [r[j], r[i]]; }
  return r;
}

function siemenluku(t) { let h = 2166136261; for (const ch of t) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return () => ((h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0) / 4294967296); }

function vaalenna(hex, k) {
  const n = parseInt(hex.slice(1), 16), c = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  return `rgb(${c.map((v) => Math.round(k > 0 ? v + (255 - v) * k : v * (1 + k))).join(",")})`;
}

// Staattinen lauta (puu, messinkinastat, kourut) valmiiksi omalle kankaalleen
function piirraLautapohja(g, d) {
  const cv = document.createElement("canvas");
  cv.width = d.W * d.dpr; cv.height = d.H * d.dpr;
  const c = cv.getContext("2d"); c.scale(d.dpr, d.dpr);
  // puulevy ja syyt
  const pu = c.createLinearGradient(0, 0, d.W, d.H);
  pu.addColorStop(0, "#6b4426"); pu.addColorStop(.5, "#7d5230"); pu.addColorStop(1, "#5c381e");
  c.fillStyle = pu; c.beginPath(); c.roundRect(0, 0, d.W, d.H, 12); c.fill();
  const rnd = siemenluku("puu");
  for (let i = 0; i < 70; i++) {
    const y = rnd() * d.H, a = 2 + rnd() * 5, f = 0.004 + rnd() * 0.01;
    c.strokeStyle = `rgba(${rnd() < .5 ? "40,22,10" : "150,100,60"},${0.08 + rnd() * 0.12})`; c.lineWidth = 0.6 + rnd() * 1.6;
    c.beginPath(); for (let x = 0; x <= d.W; x += 6) { const yy = y + Math.sin(x * f + i) * a; x ? c.lineTo(x, yy) : c.moveTo(x, yy); } c.stroke();
  }
  // reunakehys
  c.strokeStyle = "#3a2312"; c.lineWidth = 6; c.beginPath(); c.roundRect(3, 3, d.W - 6, d.H - 6, 10); c.stroke();
  c.strokeStyle = "rgba(255,220,160,.18)"; c.lineWidth = 1; c.beginPath(); c.roundRect(7, 7, d.W - 14, d.H - 14, 8); c.stroke();
  // suppilo
  c.fillStyle = "rgba(30,16,6,.55)";
  c.beginPath(); c.moveTo(d.x0 - 26, 8); c.lineTo(d.x0 - 8, d.yla - 26); c.lineTo(d.x0 + 8, d.yla - 26); c.lineTo(d.x0 + 26, 8); c.closePath(); c.fill();
  // messinkiniitit
  for (let r = 0; r < GRIVIT; r++) for (let j = 0; j <= r; j++) {
    const x = d.nastaX(r, j), y = d.nastaY(r);
    c.fillStyle = "rgba(0,0,0,.35)"; c.beginPath(); c.arc(x + 1, y + 1.5, d.pinR, 0, 7); c.fill();
    const gr = c.createRadialGradient(x - d.pinR * .35, y - d.pinR * .4, 0.3, x, y, d.pinR);
    gr.addColorStop(0, "#fff3c4"); gr.addColorStop(.35, "#e2b65a"); gr.addColorStop(1, "#7a5318");
    c.fillStyle = gr; c.beginPath(); c.arc(x, y, d.pinR, 0, 7); c.fill();
  }
  // kourut: syvennys, messinkiset väliseinät ja arvokyltit
  c.fillStyle = "rgba(25,12,4,.45)"; c.fillRect(d.x0 - d.n / 2 * d.dx, d.kouruYla, d.n * d.dx, d.pohja - d.kouruYla);
  for (let k = 0; k <= d.n; k++) {
    const x = d.x0 + (k - d.n / 2) * d.dx;
    const gr = c.createLinearGradient(x - 2, 0, x + 2, 0); gr.addColorStop(0, "#7a5318"); gr.addColorStop(.5, "#f0cf7c"); gr.addColorStop(1, "#7a5318");
    c.fillStyle = gr; c.fillRect(x - 1.6, d.kouruYla, 3.2, d.pohja - d.kouruYla);
    c.fillStyle = "#e2b65a"; c.beginPath(); c.arc(x, d.kouruYla, 2.6, 0, 7); c.fill();
  }
  const pg = c.createLinearGradient(0, d.pohja, 0, d.pohja + 5); pg.addColorStop(0, "#f0cf7c"); pg.addColorStop(1, "#7a5318");
  c.fillStyle = pg; c.fillRect(d.x0 - d.n / 2 * d.dx - 2, d.pohja, d.n * d.dx + 4, 5);
  c.font = `700 ${d.dx < 34 ? 9 : 10.5}px system-ui, sans-serif`; c.textAlign = "center"; c.textBaseline = "middle";
  kourut.forEach((p, k) => {
    const x = d.kouruX(k), y = d.pohja + 17, w = d.dx - 4;
    c.fillStyle = "#24160b"; c.beginPath(); c.roundRect(x - w / 2, y - 9, w, 18, 4); c.fill();
    c.strokeStyle = "rgba(240,207,124,.5)"; c.lineWidth = 1; c.stroke();
    c.fillStyle = p > 0 ? "#9be096" : p < 0 ? "#f59a8a" : "#f4ead6";
    c.fillText((p > 0 ? "+" : "") + p + "%", x, y + .5);
  });
  return cv;
}

// Malmimöhkäle: epäsäännöllinen, pyörivä, kiiltävä
function piirraMohkale(c, x, y, R, kulma, m, muoto) {
  c.save(); c.translate(x, y);
  c.fillStyle = "rgba(0,0,0,.35)"; c.beginPath(); c.ellipse(1.5, 2.5, R, R * .9, 0, 0, 7); c.fill();
  c.rotate(kulma);
  c.beginPath();
  muoto.forEach((k, i) => { const a = (i / muoto.length) * Math.PI * 2, px = Math.cos(a) * R * k, py = Math.sin(a) * R * k; i ? c.lineTo(px, py) : c.moveTo(px, py); });
  c.closePath();
  c.fillStyle = m.vari; c.fill();
  c.save(); c.clip();
  c.strokeStyle = vaalenna(m.vari, -.35); c.lineWidth = 1;            // pyörivät pinnat näyttävät pyörimisen
  c.beginPath(); c.moveTo(-R, -R * .2); c.lineTo(R * .3, R * .1); c.lineTo(R * .1, R); c.moveTo(R * .3, R * .1); c.lineTo(R, -R * .5); c.stroke();
  c.rotate(-kulma);
  const kiilto = c.createRadialGradient(-R * .4, -R * .45, 0, -R * .2, -R * .2, R * 1.3);
  kiilto.addColorStop(0, "rgba(255,255,255,.85)"); kiilto.addColorStop(.25, "rgba(255,255,255,.25)"); kiilto.addColorStop(1, "rgba(0,0,0,.35)");
  c.fillStyle = kiilto; c.fillRect(-R * 1.5, -R * 1.5, R * 3, R * 3);
  c.restore();
  c.strokeStyle = vaalenna(m.vari, -.55); c.lineWidth = 1.2; c.stroke();
  c.restore();
}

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

  // mitat: koko käytettävissä oleva korkeus
  const W = Math.min(420, window.innerWidth - 36), H = Math.max(400, Math.min(680, window.innerHeight - 200));
  const n = kourut.length, dx = (W - 30) / n, s = dx / 4, x0 = W / 2, yla = 52;
  const ballR = Math.min(8, dx * .24), pinR = Math.max(2.2, Math.min(3.4, s * .38));
  const pohja = H - 34, kouruYla = H - 34 - Math.max(70, H * .2), alin = kouruYla - 16;
  const dy = (alin - yla) / (GRIVIT - 1);
  const d = { W, H, dpr: window.devicePixelRatio || 1, n, dx, x0, yla, pinR, pohja, kouruYla,
    nastaX: (r, j) => x0 + (j - r / 2) * 2 * s, nastaY: (r) => yla + r * dy, kouruX: (k) => x0 + (k - (n - 1) / 2) * dx };
  cv.style.width = W + "px"; cv.style.height = H + "px";
  cv.width = W * d.dpr; cv.height = H * d.dpr;
  const c = cv.getContext("2d"); c.setTransform(d.dpr, 0, 0, d.dpr, 0, 0);
  const pohjakangas = piirraLautapohja(c, d);

  // näytettävä pörssi päivittyy pallo kerrallaan
  const vanha = porssi || v.porssi;
  porssi = { ...vanha, vuosi: v.porssi.vuosi, hinnat: Object.fromEntries(Object.entries(vanha.hinnat).map(([id, h]) => [id, h.slice()])) };
  piirraKurssit();

  const kosketus = pinR + ballR, rivinAika = 95, pudotus = 300;
  const pallot = MALMIT.filter((m) => v.polut[m.id]).map((m, i) => {
    const kouru = v.polut[m.id].reduce((a, b) => a + b, 0), rnd = siemenluku(m.id + v.porssi.vuosi);
    return { m, kouru, reitti: satunnainenReitti(kouru), alku: i * 360, pomppu: Array.from({ length: GRIVIT }, () => .25 + rnd() * .35),
      muoto: Array.from({ length: 9 }, () => .82 + rnd() * .26), valmis: false, kulma: 0 };
  });
  const pino = new Array(n).fill(0), valahdykset = [], kyltit = [];
  const kouruPohjaY = (taso) => pohja - ballR - 1 - taso * ballR * 1.85;

  function paikka(p, t) {
    if (t < 0) return null;
    const ensin = d.nastaY(0) - kosketus;
    if (t < pudotus) { const u = t / pudotus; return [x0, 6 + (ensin - 6) * u * u, 0]; }
    t -= pudotus;
    const r = Math.floor(t / rivinAika);
    if (r < GRIVIT) {
      const u = (t % rivinAika) / rivinAika, oik = p.reitti.slice(0, r).reduce((a, b) => a + b, 0);
      const xa = x0 + (oik - r / 2) * 2 * s, suunta = p.reitti[r] ? 1 : -1;
      const ya = d.nastaY(r) - kosketus, yb = (r + 1 < GRIVIT ? d.nastaY(r + 1) : alin + dy) - kosketus;
      // vino heitto: pomppu ylös nastasta, sitten painovoima
      const v0 = -p.pomppu[r] * dy, g = 2 * ((yb - ya) - v0);
      return [xa + suunta * s * u, ya + v0 * u + 0.5 * g * u * u, xa + suunta * s * u - x0];
    }
    t -= GRIVIT * rivinAika;
    if (p.taso === undefined) { p.taso = pino[p.kouru]++; p.sivu = (p.taso % 2 ? 1 : -1) * ballR * .35 * (p.taso > 0); }
    const xk = d.kouruX(p.kouru) + p.sivu, ya = alin + dy - kosketus, yl = kouruPohjaY(p.taso);
    const putoaa = 260;
    if (t < putoaa) { const u = t / putoaa; return [xk, ya + (yl - ya) * u * u, xk - x0]; }
    // osuma kasaan tai pohjaan: kaksi vaimenevaa pomppua
    const tt = t - putoaa;
    if (!p.valmis) { p.valmis = true; laskeutui(p); }
    const pomppu = tt < 380 ? Math.abs(Math.sin((tt / 380) * Math.PI * 2)) * Math.exp(-tt / 110) * ballR * 1.4 : 0;
    return [xk, yl - pomppu, xk - x0, tt >= 380];
  }

  function laskeutui(p) {
    const muutos = v.muutokset[p.m.id], uusi = v.porssi.hinnat[p.m.id].at(-1);
    valahdykset.push({ k: p.kouru, alku: performance.now(), vari: muutos > 0 ? "120,220,110" : muutos < 0 ? "245,110,90" : "244,234,214" });
    // kyltit omille kaistoilleen, etteivät ne peitä toisiaan
    const nyt = performance.now(), varatut = new Set(kyltit.filter((k) => nyt - k.alku < 2400).map((k) => k.kaista));
    let kaista = 0; while (varatut.has(kaista)) kaista++;
    kyltit.push({ p, alku: nyt, teksti: `${p.m.nimi} ${euroa(uusi)}`, muutos, kaista });
    porssi.hinnat[p.m.id]?.push(uusi);                 // kurssiviivan uusi piste heti
    piirraKurssit();
    const rivi = document.createElement("div");
    rivi.innerHTML = `${symboli(p.m.id)}<span>${p.m.nimi}</span><b class="${muutos > 0 ? "nousu" : muutos < 0 ? "lasku" : ""}">${prosentti(muutos)}</b>`;
    tulokset.appendChild(rivi);
  }

  function piirra(aika) {
    c.clearRect(0, 0, W, H);
    c.drawImage(pohjakangas, 0, 0, W, H);
    const nyt = performance.now();
    for (const f of valahdykset) {               // kourun välähdys
      const u = (nyt - f.alku) / 900; if (u > 1) continue;
      const x = d.kouruX(f.k) - dx / 2 + 2, gr = c.createLinearGradient(0, pohja, 0, kouruYla);
      gr.addColorStop(0, `rgba(${f.vari},${.55 * (1 - u)})`); gr.addColorStop(1, `rgba(${f.vari},0)`);
      c.fillStyle = gr; c.fillRect(x, kouruYla, dx - 4, pohja - kouruYla);
    }
    let valmiit = true;
    for (const p of pallot) {
      const sij = paikka(p, aika - p.alku);
      if (!sij || !sij[3]) valmiit = false;
      if (!sij) continue;
      p.kulma = sij[2] / ballR * 1.1;            // vierimisen mukainen pyöriminen
      piirraMohkale(c, sij[0], sij[1], ballR, p.kulma, p.m, p.muoto);
    }
    c.font = "600 11px system-ui, sans-serif"; c.textAlign = "center"; c.textBaseline = "middle";
    for (const k of kyltit) {                    // nimi ja uusi hinta nousevat kourusta
      const u = (nyt - k.alku) / 2400; if (u > 1) continue;
      const a = u < .12 ? u / .12 : u > .7 ? (1 - u) / .3 : 1;
      const tw = c.measureText(k.teksti).width + 14, x = Math.max(tw / 2 + 6, Math.min(W - tw / 2 - 6, d.kouruX(k.p.kouru)));
      const y = kouruYla - 14 - k.kaista * 23 - u * 14;
      c.globalAlpha = a;
      c.fillStyle = "rgba(28,18,10,.92)"; c.beginPath(); c.roundRect(x - tw / 2, y - 10, tw, 20, 10); c.fill();
      c.strokeStyle = k.p.m.vari; c.lineWidth = 1.5; c.stroke();
      c.fillStyle = k.muutos > 0 ? "#bff0b8" : k.muutos < 0 ? "#ffc2b6" : "#f4ead6"; c.fillText(k.teksti, x, y + .5);
      c.globalAlpha = 1;
    }
    return valmiit && kyltit.every((k) => nyt - k.alku > 2400);
  }

  const alku = performance.now();
  function kehys(nyt) {
    if (!piirra(nyt - alku)) { vuodenvaihde.kehys = requestAnimationFrame(kehys); return; }
    animaatioKaynnissa = false;
    asetaPorssi(v.porssi);
    $("vuosinappi").disabled = false;
    vuodenvaihde.sulku = setTimeout(() => { $("galton").hidden = true; }, 6000);
  }
  vuodenvaihde.kehys = requestAnimationFrame(kehys);
}
$("galtonsulje").addEventListener("click", () => { if (!animaatioKaynnissa) $("galton").hidden = true; });
