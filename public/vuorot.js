// Geologipeli – vuorot: liikkuminen, toiminnot ja laudan pelimerkit.
// Palvelin päättää kaiken (src/saannot.js); tämä tiedosto näyttää tilan ja lähettää pyynnöt.
// Käyttää peli.js:n globaaleja: ws, minunId, lauta, RUUTU, REUNA, kuva, $, ruudunNimi, MALMIT, chatRivi.

let peliTila = null, omaTila = null, pelivuosi = 1, pelilauta = null;
let matkatila = null; // "juna" | "lento" kun valitaan kohdekaupunkia
let nappulaValittu = false; // liikkumisruudut näkyvät vasta, kun omaa nappulaa painetaan
const MALMI = (id) => MALMIT.find((m) => m.id === id) || { nimi: id, vari: "#ccc" };
const kolikot = (n) => `${n.toLocaleString("fi-FI")} 🪙`;
const ruutuAvain = (r, k) => `${r},${k}`;

function minä() { return peliTila?.pelaajat.find((p) => p.id === minunId) || null; }
function kaupunkiRuudussa(r, k) { return pelilauta?.kaupungit.find((c) => c.r === r && c.k === k) || null; }
function onMaata(r, k) { return pelilauta && pelilauta.ruudut[r]?.[k] !== undefined && pelilauta.ruudut[r][k] !== "."; }

// Rataverkon osat (sama logiikka kuin palvelimella)
let rataosa = new Map();
function rakennaRataverkko() {
  const naap = new Map();
  for (const [a, b] of pelilauta.radat) { (naap.get(a) || naap.set(a, []).get(a)).push(b); (naap.get(b) || naap.set(b, []).get(b)).push(a); }
  let n = 0;
  for (const nimi of naap.keys()) {
    if (rataosa.has(nimi)) continue;
    const jono = [nimi]; rataosa.set(nimi, n);
    while (jono.length) for (const x of naap.get(jono.pop())) if (!rataosa.has(x)) { rataosa.set(x, n); jono.push(x); }
    n++;
  }
}
const junaYhteys = (a, b) => a !== b && rataosa.has(a) && rataosa.get(a) === rataosa.get(b);

// Ruudun laji minun kannaltani (sama kuin palvelimen ruudunLaji)
function ruudunLaji(r, k) {
  const a = ruutuAvain(r, k);
  if (pelilauta.puistot[a]) return { laji: "puisto", nimi: pelilauta.puistot[a] };
  const pu = peliTila?.puistot.find((p) => p.r === r && p.k === k);
  if (pu && pelivuosi >= pu.valmistuu) return { laji: "puisto", nimi: pu.nimi };
  if (pu && pu.omistaja !== minunId) return { laji: "varattu", nimi: pu.nimi };
  const kp = kaupunkiRuudussa(r, k);
  if (kp) return { laji: "kaupunki", nimi: kp.nimi };
  return { laji: "tavallinen", oma_puisto: !!pu };
}

// Minne voin liikkua tässä tilassa: Map "r,k" -> {tapa, hinta}
function kohteet() {
  const m = minä(), tulos = new Map();
  if (!m || !peliTila) return tulos;
  const liike = peliTila.vaihe === "liike" && !m.liikkunut;
  const toiminta = peliTila.vaihe === "toiminta" && !m.valmis && m.toimintoja > 0;
  if (matkatila && (liike || toiminta)) {
    const mista = kaupunkiRuudussa(m.r, m.k);
    if (!mista) return tulos;
    for (const c of pelilauta.kaupungit) {
      if (c === mista || (matkatila === "juna" && !junaYhteys(mista.nimi, c.nimi))) continue;
      tulos.set(ruutuAvain(c.r, c.k), { tapa: matkatila, hinta: peliTila.hinnat[matkatila] });
    }
    return tulos;
  }
  if (!liike || !nappulaValittu) return tulos;
  for (let dr = -2; dr <= 2; dr++) for (let dk = -2; dk <= 2; dk++) {
    const d = Math.max(Math.abs(dr), Math.abs(dk)), r = m.r + dr, k = m.k + dk;
    if (!d || !onMaata(r, k)) continue;
    tulos.set(ruutuAvain(r, k), d === 1 ? { tapa: "kavele", hinta: 0 } : { tapa: "auto", hinta: peliTila.hinnat.auto });
  }
  return tulos;
}

const TAVAN_NIMI = { kavele: "Kävele", auto: "Aja autolla", juna: "Matkusta junalla", lento: "Lennä" };
// Oman nappulan painallus: liikkumisvaiheessa näyttää tai piilottaa ruudut, joihin voi liikkua
function painaNappulaa(ruutu) {
  const m = minä();
  if (!ruutu || !m || ruutu.r !== m.r || ruutu.k !== m.k || matkatila) return false;
  if (peliTila.vaihe !== "liike" || m.liikkunut) return false;
  nappulaValittu = !nappulaValittu;
  paivitaGeologit(); piirraPelikerros(); paivitaVuoropalkki();
  return true;
}
function liikuRuutuun(ruutu) {
  if (!ruutu || ws?.readyState !== 1) return false;
  if (painaNappulaa(ruutu)) return true;
  const kohde = kohteet().get(ruutuAvain(ruutu.r, ruutu.k));
  if (!kohde) return false;
  const m = minä();
  if (kohde.hinta > m.rahat) { ilmoitus("Rahat eivät riitä."); return true; }
  if (peliTila.vaihe === "toiminta") ws.send(JSON.stringify({ tyyppi: "toiminto", laji: kohde.tapa, r: ruutu.r, k: ruutu.k }));
  else ws.send(JSON.stringify({ tyyppi: "siirry", tapa: kohde.tapa, r: ruutu.r, k: ruutu.k }));
  matkatila = null; nappulaValittu = false;
  return true;
}
function liikeNappiHtml(ruutu) {
  const kohde = ruutu && kohteet().get(ruutuAvain(ruutu.r, ruutu.k));
  if (!kohde) return "";
  return `<button id="liikutanne">${TAVAN_NIMI[kohde.tapa]} tänne${kohde.hinta ? ` (${kohde.hinta} 🪙)` : ""}</button>`;
}

// --- Viestit palvelimelta ---
function kasitteleVuoroviesti(v) {
  switch (v.tyyppi) {
    case "tila":
      if (v.tila.vaihe !== "liike") nappulaValittu = false;
      peliTila = v.tila; omaTila = v.oma; pelivuosi = v.vuosi; minunId = v.oma.id;
      paivitaGeologit(); piirraPelikerros(); paivitaVuoropalkki();
      if (!kasitteleVuoroviesti.keskitetty) { kasitteleVuoroviesti.keskitetty = true; keskitaMinuun(); }
      return true;
    case "tapahtuma": chatRivi(null, v.teksti); return true;
    case "loyto": chatRivi(null, "🔎 " + v.teksti); ilmoitus(v.teksti, 7000); return true;
    case "virhe": ilmoitus(v.teksti); return true;
    case "nollattu":
      matkatila = null; asetaPorssi(v.porssi, v.kourut); $("galton").hidden = true;
      chatRivi(null, `${v.nimi} aloitti pelin alusta.`); ilmoitus("Peli aloitettiin alusta.");
      kasitteleVuoroviesti.keskitetty = false; return true;
  }
  return false;
}

// Pelin alussa kartta lähennetään omaan geologiin, jotta liikkumisruudut erottuvat
function keskitaMinuun() {
  const m = minä(); if (!m) return;
  const r = ikkuna.getBoundingClientRect(), palkki = $("vuoropalkki").offsetHeight;
  nakyma.z = Math.max(nakyma.z, Math.min(0.55, r.width / (RUUTU * 9)));
  nakyma.x = r.width / 2 - (REUNA + (m.k + 0.5) * RUUTU) * nakyma.z;
  nakyma.y = (r.height - palkki) / 2 - (REUNA + (m.r + 0.5) * RUUTU) * nakyma.z;
  paivitaNakyma();
}

function ilmoitus(teksti, kesto = 3500) {
  const el = $("ilmoitus");
  el.textContent = teksti; el.hidden = false;
  clearTimeout(ilmoitus.ajastin); ilmoitus.ajastin = setTimeout(() => { el.hidden = true; }, kesto);
}

// --- Geologinappulat ruutujen keskelle; saman ruudun geologit vierekkäin ---
function paivitaGeologit() {
  const kerros = $("pelaajakerros");
  kerros.hidden = false;
  const nakyvat = peliTila.pelaajat.filter((p) => p.paikalla || p.id === minunId);
  const ryhmat = new Map();
  for (const p of nakyvat) { const a = ruutuAvain(p.r, p.k); ryhmat.set(a, [...(ryhmat.get(a) || []), p]); }
  const olemassa = new Set();
  for (const ryhma of ryhmat.values()) ryhma.forEach((p, i) => {
    olemassa.add(p.id);
    let el = kerros.querySelector(`[data-id="${p.id}"]`);
    if (!el) {
      el = document.createElement("div"); el.dataset.id = p.id;
      el.innerHTML = `<div class="nimi"></div>${nappulaSvg(p.id, p.vari)}`;
      el.dataset.vari = p.vari;
      kerros.appendChild(el);
    }
    if (el.dataset.vari !== p.vari) { el.querySelector("svg").outerHTML = nappulaSvg(p.id, p.vari); el.dataset.vari = p.vari; }
    const oma = p.id === minunId;
    el.className = "geologi" + (oma ? " minä" : "") + (oma && nappulaValittu ? " valittu" : "")
      + (oma && peliTila.vaihe === "liike" && !p.liikkunut && !matkatila ? " voi-liikkua" : "");
    el.querySelector(".nimi").textContent = p.nimi;
    const siirto = (i - (ryhma.length - 1) / 2) * RUUTU * 0.42;
    el.style.left = REUNA + (p.k + 0.5) * RUUTU + siirto + "px";
    el.style.top = REUNA + (p.r + 0.85) * RUUTU + "px";
    el.style.zIndex = p.id === minunId ? 2 : 1;
  });
  for (const el of [...kerros.children]) if (!olemassa.has(el.dataset.id)) el.remove();
  // geologit-paneeli
  const ul = $("pelaajalista"); ul.innerHTML = "";
  for (const p of peliTila.pelaajat) {
    const li = document.createElement("li");
    li.className = p.paikalla ? "" : "poissa";
    li.innerHTML = `<span class="pallo"></span><span class="pnimi"></span><span class="ptila"></span><span class="prahat"></span>`;
    li.querySelector(".pallo").style.backgroundImage = `url(${hahmoKuva(p.hahmo)})`;
    li.querySelector(".pallo").style.borderColor = p.vari;
    li.querySelector(".pnimi").textContent = p.nimi + (p.id === minunId ? " (sinä)" : "");
    li.querySelector(".ptila").textContent = !p.paikalla ? "poissa" : valmiina(p) ? "✓" : "…";
    li.querySelector(".prahat").textContent = `${p.rahat} 🪙 · ☺ ${p.suosio}`;
    ul.appendChild(li);
  }
  $("pelaajamaara").textContent = peliTila.pelaajat.filter((p) => p.paikalla).length || "";
}
// Pelinappula: klassinen sorvattu nappula pelaajan värissä, valo vasemmalta ylhäältä
function nappulaSvg(id, vari) {
  const v = (t) => sekoita(vari, t > 0 ? "#ffffff" : "#000000", Math.abs(t)), g = `n${id}`;
  return `<svg class="nappula" viewBox="0 0 48 64" width="52" height="70" aria-hidden="true">
    <defs>
      <linearGradient id="${g}r" x1="0" x2="1"><stop offset="0" stop-color="${v(.35)}"/><stop offset=".38" stop-color="${vari}"/><stop offset="1" stop-color="${v(-.6)}"/></linearGradient>
      <radialGradient id="${g}p" cx=".35" cy=".32" r=".75"><stop offset="0" stop-color="${v(.6)}"/><stop offset=".45" stop-color="${vari}"/><stop offset="1" stop-color="${v(-.55)}"/></radialGradient>
    </defs>
    <ellipse cx="25" cy="60" rx="20" ry="4" fill="rgba(20,12,6,.45)"/>
    <path d="M6 55 Q6 49 12 48 L36 48 Q42 49 42 55 Q42 59 24 59 Q6 59 6 55Z" fill="url(#${g}r)" stroke="#2a2118" stroke-width="1.6"/>
    <path d="M12 48 Q16 38 18 27 L30 27 Q32 38 36 48Z" fill="url(#${g}r)" stroke="#2a2118" stroke-width="1.6"/>
    <ellipse cx="24" cy="27" rx="9.5" ry="3" fill="url(#${g}r)" stroke="#2a2118" stroke-width="1.6"/>
    <circle cx="24" cy="15" r="11" fill="url(#${g}p)" stroke="#2a2118" stroke-width="1.6"/>
    <ellipse cx="19.5" cy="10.5" rx="3.6" ry="2.2" fill="rgba(255,255,255,.7)" transform="rotate(-30 19.5 10.5)"/>
    <path d="M15 51 Q24 53 33 51" stroke="rgba(255,255,255,.35)" stroke-width="1.4" fill="none"/>
  </svg>`;
}
const valmiina = (p) => (peliTila.vaihe === "liike" ? p.liikkunut : p.valmis);

// --- Pelimerkit laudalla: radat, kairausreiät, kaivosluvat, kaivokset, uudet puistot ja liikkumiskohteet ---
function piirraPelikerros() {
  const cv = $("pelikerros");
  if (!pelilauta || !kuva.width) return;
  if (cv.width !== kuva.width) { cv.width = kuva.width; cv.height = kuva.height; }
  const c = cv.getContext("2d");
  c.clearRect(0, 0, cv.width, cv.height);
  c.save(); c.translate(REUNA, REUNA);
  const keski = (r, k) => [(k + 0.5) * RUUTU, (r + 0.5) * RUUTU];
  const vari = (id) => peliTila?.pelaajat.find((p) => p.id === id)?.vari || "#888";

  // Rautatiet: ratapölkkyviiva kaupunkien välillä
  const kp = Object.fromEntries(pelilauta.kaupungit.map((c) => [c.nimi, c]));
  c.lineCap = "round";
  for (const [lev, tyyli, viiva] of [[5, "rgba(40,28,18,.55)", []], [2, "rgba(242,232,206,.75)", [6, 6]]]) {
    c.lineWidth = lev; c.strokeStyle = tyyli; c.setLineDash(viiva); c.beginPath();
    for (const [a, b] of pelilauta.radat) { const [x1, y1] = keski(kp[a].r, kp[a].k), [x2, y2] = keski(kp[b].r, kp[b].k); c.moveTo(x1, y1); c.lineTo(x2, y2); }
    c.stroke();
  }
  c.setLineDash([]);
  if (!peliTila) { c.restore(); return; }
  suosiorata(c);

  // Liikkumiskohteet
  for (const [a, kohde] of kohteet()) {
    const [r, k] = a.split(",").map(Number);
    c.fillStyle = kohde.tapa === "kavele" ? "rgba(120,220,110,.32)" : kohde.tapa === "auto" ? "rgba(255,210,80,.28)" : "rgba(120,190,255,.35)";
    c.strokeStyle = kohde.tapa === "kavele" ? "rgba(150,240,140,.9)" : kohde.tapa === "auto" ? "rgba(255,220,110,.85)" : "rgba(150,210,255,.95)";
    c.lineWidth = 3;
    c.beginPath(); c.roundRect(k * RUUTU + 4, r * RUUTU + 4, RUUTU - 8, RUUTU - 8, 8); c.fill(); c.stroke();
  }
  // Pelaajien kansallispuistot: perusteilla katkoviiva, valmiina vihreä viivoitus
  for (const pu of peliTila.puistot) {
    const x = pu.k * RUUTU, y = pu.r * RUUTU, valmis = pelivuosi >= pu.valmistuu;
    c.save(); c.beginPath(); c.rect(x, y, RUUTU, RUUTU); c.clip();
    c.fillStyle = valmis ? "rgba(60,110,50,.35)" : "rgba(60,110,50,.15)"; c.fillRect(x, y, RUUTU, RUUTU);
    c.strokeStyle = "rgba(40,85,35,.5)"; c.lineWidth = 2;
    for (let d = -RUUTU; d < RUUTU; d += valmis ? 10 : 18) { c.beginPath(); c.moveTo(x + d, y + RUUTU); c.lineTo(x + d + RUUTU, y); c.stroke(); }
    c.restore();
    c.strokeStyle = vari(pu.omistaja); c.lineWidth = 3; c.setLineDash(valmis ? [] : [7, 5]);
    c.strokeRect(x + 2, y + 2, RUUTU - 4, RUUTU - 4); c.setLineDash([]);
    puistoMerkki(c, x + 14, y + 14);
  }
  // Kairausreiät: pieni musta reikä omistajan värisellä renkaalla
  const reikia = new Map();
  for (const ka of peliTila.kairaukset) {
    const a = ruutuAvain(ka.r, ka.k), i = reikia.get(a) || 0; reikia.set(a, i + 1);
    const x = ka.k * RUUTU + 12 + i * 11, y = (ka.r + 1) * RUUTU - 12;
    c.fillStyle = vari(ka.omistaja); c.beginPath(); c.arc(x, y, 5.5, 0, 7); c.fill();
    c.fillStyle = "#1a120c"; c.beginPath(); c.arc(x, y, 2.8, 0, 7); c.fill();
  }
  // Kaivosluvat: lippu, jossa jäljellä olevat vuodet
  for (const l of peliTila.luvat) {
    const x = (l.k + 1) * RUUTU - 20, y = l.r * RUUTU + 8;
    c.strokeStyle = "#2a2118"; c.lineWidth = 2; c.beginPath(); c.moveTo(x, y); c.lineTo(x, y + 26); c.stroke();
    c.fillStyle = vari(l.omistaja); c.beginPath(); c.moveTo(x, y); c.lineTo(x + 16, y + 5); c.lineTo(x, y + 11); c.fill();
    c.font = "bold 10px sans-serif"; c.textAlign = "left"; c.textBaseline = "middle";
    const jaljella = l.myonnetty ? "✓" : `${Math.max(0, l.valmistuu - pelivuosi)}v`;
    c.lineWidth = 3; c.strokeStyle = "rgba(242,232,206,.9)"; c.strokeText(jaljella, x + 3, y + 19); c.fillStyle = "#2a2118"; c.fillText(jaljella, x + 3, y + 19);
  }
  // Kaivokset: kaivostorni omistajan värillä
  for (const kv of peliTila.kaivokset) {
    const x = (kv.k + 1) * RUUTU - 22, y = kv.r * RUUTU + 34;
    c.fillStyle = vari(kv.omistaja); c.strokeStyle = "#2a2118"; c.lineWidth = 1.8;
    c.beginPath(); c.roundRect(x - 13, y - 2, 26, 14, 3); c.fill(); c.stroke();
    c.beginPath(); c.moveTo(x - 9, y - 2); c.lineTo(x - 2, y - 22); c.lineTo(x + 2, y - 22); c.lineTo(x + 9, y - 2); c.stroke();
    c.beginPath(); c.moveTo(x - 6, y - 10); c.lineTo(x + 6, y - 10); c.stroke();
    c.fillStyle = "#f2e8ce"; c.beginPath(); c.arc(x, y - 22, 3.5, 0, 7); c.fill(); c.stroke();
  }
  c.restore();
}

// --- Suosiorata laudan vasemmassa yläkulmassa (naapurimaiden päällä): −5 … 10 ---
// Pystysuora mittari, 10 ylimpänä. Jokaisella pelaajalla oman värinen sydän omassa kohdassaan.
const SUOSIO_MIN = -5, SUOSIO_MAX = 10;
function suosiorata(c) {
  const n = SUOSIO_MAX - SUOSIO_MIN + 1, ruutuK = 60, lev = 250, x0 = 22, y0 = 64;
  const kork = n * ruutuK;
  c.save();
  // pohja: paperi musteraamilla ja varjolla
  c.shadowColor = "rgba(0,0,0,.45)"; c.shadowBlur = 14; c.shadowOffsetY = 5;
  c.fillStyle = "#e9dcbc"; c.beginPath(); c.roundRect(x0, y0 - 50, lev, kork + 62, 12); c.fill();
  c.shadowColor = "transparent";
  c.strokeStyle = "#2a2118"; c.lineWidth = 3; c.stroke();
  c.strokeStyle = "rgba(42,33,24,.45)"; c.lineWidth = 1.2; c.beginPath(); c.roundRect(x0 + 6, y0 - 44, lev - 12, kork + 50, 8); c.stroke();
  c.fillStyle = "#2a2118"; c.font = "bold 22px Georgia, serif"; c.textAlign = "center"; c.textBaseline = "middle";
  c.fillText("Suosio", x0 + lev / 2, y0 - 22);
  const nakyvat = peliTila.pelaajat.filter((p) => p.paikalla || p.id === minunId);
  for (let i = 0; i < n; i++) {
    const arvo = SUOSIO_MAX - i, y = y0 + i * ruutuK, x = x0 + 12, w = lev - 24;
    // väri: punainen (miinus) -> hiekka (0) -> vihreä (plus)
    const t = arvo < 0 ? arvo / -SUOSIO_MIN : arvo / SUOSIO_MAX;
    c.fillStyle = arvo < 0 ? `rgba(176,64,46,${0.25 + 0.5 * -t})` : arvo === 0 ? "rgba(190,160,110,.55)" : `rgba(84,134,60,${0.2 + 0.55 * t})`;
    c.fillRect(x, y, w, ruutuK - 4);
    c.strokeStyle = "rgba(42,33,24,.7)"; c.lineWidth = 1.5; c.strokeRect(x, y, w, ruutuK - 4);
    c.fillStyle = "#2a2118"; c.font = `bold ${arvo === 0 ? 24 : 20}px Georgia, serif`;
    c.fillText(arvo > 0 ? "+" + arvo : String(arvo), x + 24, y + (ruutuK - 4) / 2 + 1);
    // sydämet tähän kohtaan
    const taalla = nakyvat.filter((p) => Math.max(SUOSIO_MIN, Math.min(SUOSIO_MAX, p.suosio)) === arvo);
    taalla.forEach((p, j) => {
      const askel = Math.min(42, (w - 100) / Math.max(1, taalla.length - 1));
      sydan3d(c, x + 82 + j * askel + (taalla.length === 1 ? 40 : 0), y + (ruutuK - 4) / 2 + 1, 21, p.vari, p.id === minunId);
    });
  }
  // raja: miinuksella kaivosluvat hylätään
  const yRaja = y0 + (SUOSIO_MAX + 1) * ruutuK - 2;
  c.strokeStyle = "#7a2418"; c.lineWidth = 3; c.setLineDash([8, 5]);
  c.beginPath(); c.moveTo(x0 + 8, yRaja); c.lineTo(x0 + lev - 8, yRaja); c.stroke(); c.setLineDash([]);
  c.restore();
}

// Kolmiulotteisen näköinen sydän: varjo, sävytetty täyttö, reunan tummennus ja kiiltoheijastus
function sydan3d(c, x, y, k, vari, oma) {
  const polku = new Path2D();
  polku.moveTo(x, y + k * 0.95);
  polku.bezierCurveTo(x - k * 1.25, y + k * 0.15, x - k * 1.1, y - k * 0.95, x - k * 0.5, y - k * 0.95);
  polku.bezierCurveTo(x - k * 0.15, y - k * 0.95, x, y - k * 0.65, x, y - k * 0.45);
  polku.bezierCurveTo(x, y - k * 0.65, x + k * 0.15, y - k * 0.95, x + k * 0.5, y - k * 0.95);
  polku.bezierCurveTo(x + k * 1.1, y - k * 0.95, x + k * 1.25, y + k * 0.15, x, y + k * 0.95);
  c.save();
  // pudotusvarjo laudalle
  c.fillStyle = "rgba(20,12,6,.45)";
  c.beginPath(); c.ellipse(x + k * 0.18, y + k * 0.98, k * 0.8, k * 0.2, 0, 0, 7); c.fill();
  c.shadowColor = "rgba(0,0,0,.5)"; c.shadowBlur = k * 0.4; c.shadowOffsetX = k * 0.12; c.shadowOffsetY = k * 0.2;
  // täyttö: valo vasemmalta ylhäältä
  const g = c.createRadialGradient(x - k * 0.45, y - k * 0.45, k * 0.1, x, y, k * 1.35);
  g.addColorStop(0, sekoita(vari, "#ffffff", 0.45)); g.addColorStop(0.45, vari); g.addColorStop(1, sekoita(vari, "#000000", 0.55));
  c.fillStyle = g; c.fill(polku);
  c.shadowColor = "transparent";
  // reunan tummennus antaa pyöreyttä
  c.save(); c.clip(polku);
  c.strokeStyle = "rgba(0,0,0,.35)"; c.lineWidth = k * 0.35; c.stroke(polku);
  // kiiltoheijastukset
  c.fillStyle = "rgba(255,255,255,.75)";
  c.beginPath(); c.ellipse(x - k * 0.52, y - k * 0.5, k * 0.24, k * 0.13, -0.6, 0, 7); c.fill();
  c.fillStyle = "rgba(255,255,255,.35)";
  c.beginPath(); c.ellipse(x + k * 0.45, y - k * 0.58, k * 0.12, k * 0.07, 0.5, 0, 7); c.fill();
  c.restore();
  c.strokeStyle = oma ? "#f2e8ce" : "#2a2118"; c.lineWidth = oma ? 2.6 : 1.6; c.stroke(polku);
  c.restore();
}
function sekoita(a, b, t) {
  const h = (v) => [1, 3, 5].map((i) => parseInt(v.slice(i, i + 2), 16));
  const [x, y] = [h(a), h(b)];
  return `rgb(${x.map((v, i) => Math.round(v + (y[i] - v) * t)).join(",")})`;
}

// --- Vuoropalkki: vuosi, vaihe, rahat ja toiminnot ---
const TOIMINNOT = [
  { laji: "etsi", nimi: "🔎 Etsi malmeja", hinta: 0, vihje: "Epätarkka arvio ruudun malmeista heti" },
  { laji: "kairaa", nimi: "⛏ Kairaa", hinta: "kairaus", vihje: "Tarkka tieto ruudun malmeista" },
  { laji: "myy", nimi: "💰 Myy malmit", hinta: 0, vihje: "Myy varaston pörssihintaan", vain: "kaupunki" },
  { laji: "juna", nimi: "🚆 Juna", hinta: "juna", vihje: "Toiseen kaupunkiin rataa pitkin", vain: "kaupunki", matka: true },
  { laji: "lento", nimi: "✈ Lento", hinta: "lento", vihje: "Mihin tahansa kaupunkiin", vain: "kaupunki", matka: true },
  { laji: "vaikuta", nimi: "🌲 Vaikuta", hinta: "puisto", vihje: "Perusta kansallispuisto: vuoden päästä täällä ei saa tehdä mitään", vain: "tavallinen" },
  { laji: "lupa", nimi: "📜 Hae kaivoslupaa", hinta: "lupa", vihje: "Päätös 2 vuoden päästä" },
  { laji: "kaivos", nimi: "🏭 Perusta kaivos", hinta: "kaivos", vihje: "Vaatii myönnetyn luvan; tuottaa malmia joka vuosi" },
];
const VAIHEEN_NIMI = { liike: "Liikkuminen", toiminta: "Toiminnot" };

function paivitaVuoropalkki() {
  const palkki = $("vuoropalkki"), m = minä();
  if (!peliTila || !m) { palkki.hidden = true; document.documentElement.style.setProperty("--palkki", "0px"); return; }
  palkki.hidden = false;
  const varasto = Object.entries(omaTila.varasto || {}).filter(([, n]) => n > 0);
  const hinnat = porssi ? Object.fromEntries(Object.entries(porssi.hinnat).map(([id, h]) => [id, h[h.length - 1]])) : {};
  const varastoArvo = varasto.reduce((s, [id, n]) => s + n * (hinnat[id] || 0), 0);
  const odotetaan = peliTila.pelaajat.filter((p) => p.paikalla && !valmiina(p) && p.id !== minunId).map((p) => p.nimi);
  const ruutu = ruudunLaji(m.r, m.k);
  let html = `<div class="vuororivi">
    <b class="vuosi">Vuosi ${pelivuosi}</b><span class="vaihe">${VAIHEEN_NIMI[peliTila.vaihe]}</span>
    <span class="arvo" title="Kolikot">${kolikot(m.rahat)}</span>
    <span class="arvo" title="Suosio asukkaiden keskuudessa">☺ ${m.suosio}</span>
    ${varasto.length ? `<span class="arvo" title="${varasto.map(([id, n]) => `${MALMI(id).nimi}: ${n}`).join(", ")}">📦 ${varasto.reduce((s, [, n]) => s + n, 0)} (${varastoArvo} 🪙)</span>` : ""}
  </div>`;
  const paikka = `${ruudunNimi(m.r, m.k)}${ruutu.nimi ? " · " + ruutu.nimi : ""}`;
  const kaupungissa = ruutu.laji === "kaupunki";
  const matkaNapit = (kaupungissa ? [["juna", "🚆 Juna"], ["lento", "✈ Lento"]] : [])
    .map(([t, n]) => `<button data-matka="${t}" class="${matkatila === t ? "valittu" : ""}">${n} ${peliTila.hinnat[t]} 🪙</button>`).join("");
  const odotus = () => {
    const kulunut = Date.now() - peliTila.vaiheAlku;
    return `<div class="vuoroohje">Odotetaan${odotetaan.length ? ": " + odotetaan.join(", ") : " muita"}…</div>`
      + (odotetaan.length ? `<div class="napit"><button data-pakota ${kulunut < peliTila.pakotus_ms ? "disabled" : ""}>Jatka odottamatta${kulunut < peliTila.pakotus_ms ? ` (${Math.ceil((peliTila.pakotus_ms - kulunut) / 1000)} s)` : ""}</button></div>` : "");
  };
  if (peliTila.vaihe === "liike" && !m.liikkunut) {
    html += `<div class="vuoroohje">${matkatila ? `Valitse kohdekaupunki (${matkatila === "juna" ? "junalla vain rataverkon kaupunkeihin" : "lennolla mihin tahansa kaupunkiin"}).`
      : nappulaValittu ? `Olet ruudussa <b>${paikka}</b>. Valitse kartalta: <span class="vihrea">vihreä</span> kävellen, <span class="keltainen">keltainen</span> autolla ${peliTila.hinnat.auto} 🪙.`
      : `Olet ruudussa <b>${paikka}</b>. Paina nappulaasi nähdäksesi, minne voit liikkua.`}</div>
      <div class="napit">${matkaNapit}${matkatila ? `<button data-peru>Peru</button>` : ""}<button data-valmis>Pysy paikallasi</button></div>`;
  } else if (peliTila.vaihe === "toiminta" && !m.valmis && m.toimintoja > 0) {
    const kielletty = ruutu.laji === "puisto" || ruutu.laji === "varattu";
    html += `<div class="vuoroohje">Ruutu <b>${paikka}</b> · toimintoja jäljellä <b>${m.toimintoja}/${peliTila.toimintoja_vuodessa}</b>
      ${kielletty ? `<br><i>${ruutu.laji === "puisto" ? "Kansallispuistossa ei saa tehdä mitään." : `${ruutu.nimi} on perusteilla: täällä ei voi tehdä mitään.`}</i>` : ""}
      ${matkatila ? "<br>Valitse kohdekaupunki kartalta." : ""}</div><div class="napit toiminnot">`;
    for (const t of TOIMINNOT) {
      if (t.vain && t.vain !== ruutu.laji) continue;
      const hinta = typeof t.hinta === "string" ? peliTila.hinnat[t.hinta] : t.hinta;
      const syy = toiminnonEste(t, ruutu, m, hinta);
      html += `<button data-toiminto="${t.laji}" ${syy ? `disabled title="${syy}"` : `title="${t.vihje}"`} class="${matkatila === t.laji ? "valittu" : ""}">${t.nimi}${hinta ? ` <small>${hinta} 🪙</small>` : ""}</button>`;
    }
    html += `${matkatila ? `<button data-peru>Peru</button>` : ""}<button data-valmis class="lopeta">Lopeta vuoro</button></div>`;
  } else html += odotus();
  palkki.innerHTML = html;
  document.documentElement.style.setProperty("--palkki", palkki.offsetHeight + "px");
  palkki.querySelectorAll("[data-matka]").forEach((b) => b.onclick = () => { matkatila = matkatila === b.dataset.matka ? null : b.dataset.matka; piirraPelikerros(); paivitaVuoropalkki(); });
  palkki.querySelectorAll("[data-toiminto]").forEach((b) => b.onclick = () => {
    const t = TOIMINNOT.find((x) => x.laji === b.dataset.toiminto);
    if (t.matka) { matkatila = matkatila === t.laji ? null : t.laji; piirraPelikerros(); paivitaVuoropalkki(); return; }
    ws?.send(JSON.stringify({ tyyppi: "toiminto", laji: t.laji }));
  });
  palkki.querySelector("[data-peru]")?.addEventListener("click", () => { matkatila = null; piirraPelikerros(); paivitaVuoropalkki(); });
  palkki.querySelector("[data-valmis]")?.addEventListener("click", () => { matkatila = null; ws?.send(JSON.stringify({ tyyppi: "valmis" })); });
  palkki.querySelector("[data-pakota]")?.addEventListener("click", () => ws?.send(JSON.stringify({ tyyppi: "pakota" })));
}
setInterval(() => { if (peliTila && document.querySelector("#vuoropalkki [data-pakota][disabled]")) paivitaVuoropalkki(); }, 1000);

// Miksi toimintoa ei voi tehdä (tyhjä = voi)
function toiminnonEste(t, ruutu, m, hinta) {
  if (ruutu.laji === "puisto" || ruutu.laji === "varattu") return "Täällä ei saa tehdä mitään";
  if (hinta > m.rahat) return "Rahat eivät riitä";
  const samassa = (x) => x.r === m.r && x.k === m.k;
  if (t.laji === "myy" && !Object.values(omaTila.varasto || {}).some((n) => n > 0)) return "Varasto on tyhjä";
  if (t.laji === "juna" && !pelilauta.kaupungit.some((c) => junaYhteys(ruutu.nimi, c.nimi))) return "Tänne ei kulje junaa";
  if (t.laji === "vaikuta" && (ruutu.oma_puisto || peliTila.kaivokset.some(samassa))) return "Ruudussa on jo puisto tai kaivos";
  if (t.laji === "lupa" && (peliTila.luvat.some(samassa) || peliTila.kaivokset.some(samassa))) return "Ruudussa on jo lupa tai kaivos";
  if (t.laji === "kaivos" && !peliTila.luvat.some((l) => samassa(l) && l.omistaja === minunId && l.myonnetty)) return "Tarvitset myönnetyn kaivosluvan tähän ruutuun";
  return "";
}

// --- Ruututietoon: omat löydöt ja ruudun pelimerkit ---
const ARVIO = ["ei merkkejä", "heikkoja merkkejä", "selviä merkkejä", "vahvoja merkkejä"];
function vuoroRuutuHtml(r, k) {
  if (!peliTila) return "";
  const a = ruutuAvain(r, k), nimi = (id) => peliTila.pelaajat.find((p) => p.id === id)?.nimi || "?";
  let html = "";
  const tieto = omaTila?.tiedot?.[a];
  if (tieto) {
    const rivit = Object.entries(tieto.malmit).sort((x, y) => y[1] - x[1]);
    html += `<div class="malmitieto omat"><div class="malmiotsikko">${tieto.laji === "tarkka" ? "⛏ Kairaustulos (vain sinä näet)" : "🔎 Etsinnän arvio (vain sinä näet)"}</div>`
      + (rivit.length ? rivit.map(([id, v]) => `<div class="malmirivi"><i style="background:${MALMI(id).vari}"></i><span>${MALMI(id).nimi}</span><span class="pisteet">${"●".repeat(v)}<em>${"●".repeat(3 - v)}</em></span><b>${tieto.laji === "tarkka" ? (v ? "pitoisuus " + v : "ei malmia") : ARVIO[v]}</b></div>`).join("") : "<div>Ei malmeja.</div>")
      + `</div>`;
  }
  const merkit = [];
  for (const pu of peliTila.puistot.filter((x) => x.r === r && x.k === k))
    merkit.push(pelivuosi >= pu.valmistuu ? `🌲 <b>${pu.nimi}</b>: täällä ei saa tehdä mitään` : `🌲 <b>${pu.nimi}</b> perusteilla (valmis vuonna ${pu.valmistuu}): muut eivät voi tehdä täällä mitään`);
  for (const l of peliTila.luvat.filter((x) => x.r === r && x.k === k))
    merkit.push(`📜 Kaivoslupa: ${nimi(l.omistaja)} – ${l.myonnetty ? "myönnetty" : `päätös vuonna ${l.valmistuu}`}`);
  for (const kv of peliTila.kaivokset.filter((x) => x.r === r && x.k === k)) merkit.push(`🏭 Kaivos: ${nimi(kv.omistaja)}`);
  const kairaajat = [...new Set(peliTila.kairaukset.filter((x) => x.r === r && x.k === k).map((x) => nimi(x.omistaja)))];
  if (kairaajat.length) merkit.push(`⛏ Kairattu: ${kairaajat.join(", ")}`);
  const tassa = peliTila.pelaajat.filter((p) => p.r === r && p.k === k && (p.paikalla || p.id === minunId)).map((p) => p.nimi);
  if (tassa.length) merkit.push(`🧭 Täällä: ${tassa.join(", ")}`);
  if (merkit.length) html += `<div class="kraatteritieto">${merkit.join("<br>")}</div>`;
  return html;
}

// --- Nollaus (demo): kaksi napautusta varmistukseksi ---
$("nollaanappi").addEventListener("click", (e) => {
  const b = e.currentTarget;
  if (!b.classList.contains("varmista")) {
    b.classList.add("varmista"); b.textContent = "Varmasti? Kaikkien eteneminen nollautuu";
    clearTimeout(b.ajastin); b.ajastin = setTimeout(() => { b.classList.remove("varmista"); b.textContent = "Nollaa peli (aloita alusta)"; }, 4000);
    return;
  }
  b.classList.remove("varmista"); b.textContent = "Nollaa peli (aloita alusta)";
  ws?.send(JSON.stringify({ tyyppi: "nollaa" }));
});
