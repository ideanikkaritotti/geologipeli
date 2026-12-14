// Geologipeli – selainasiakas
const $ = (id) => document.getElementById(id);
let ws, minunId, pelaajat = new Map();
let nakyma = { x: 0, y: 0, z: 1 }; // kartan siirto ja zoom

const HAHMOT = [
  { id: "kullankaivaja", nimi: "Kullankaivaja", kuvaus: "Vanha konkari, joka haistaa kullan kilometrien päästä." },
  { id: "professori", nimi: "Professori", kuvaus: "Tietää jokaisen kivilajin latinaksi. Ja muistuttaa siitä." },
  { id: "kenttatutkija", nimi: "Kenttätutkija", kuvaus: "Innokas nuori, joka hakkaa jokaista kiveä vasaralla." },
  { id: "kaivosinsinoori", nimi: "Kaivosinsinööri", kuvaus: "Kypärä päässä ja hakku olalla. Ei turhia puheita." },
];
const hahmoKuva = (id) => `hahmot/${HAHMOT.some((h) => h.id === id) ? id : HAHMOT[0].id}.svg`;

const valittuHahmo = localStorage.getItem("hahmo") || HAHMOT[0].id;
for (const h of HAHMOT) {
  const l = document.createElement("label");
  l.className = "hahmokortti";
  l.innerHTML = `<input type="radio" name="hahmo" value="${h.id}"><img src="${hahmoKuva(h.id)}" alt=""><b>${h.nimi}</b><span>${h.kuvaus}</span>`;
  if (h.id === valittuHahmo) l.querySelector("input").checked = true;
  $("hahmovalinta").appendChild(l);
}

$("huone").value = location.hash.slice(1) || "aula";
$("nimi").value = localStorage.getItem("nimi") || "";

// Aloitusnäkymä (hahmovalinta) on toistaiseksi pois päältä kehityksen nopeuttamiseksi.
// Vaihda true, niin se palaa.
const NAYTA_ALOITUS = false;

function aloitaPeli(nimi, hahmo, huone) {
  localStorage.setItem("nimi", nimi);
  localStorage.setItem("hahmo", hahmo);
  location.hash = huone;
  $("liittyminen").hidden = true;
  $("peli").hidden = false;
  $("huonenimi").textContent = huone;
  sovitaKartta();
  yhdista(nimi, hahmo, huone);
}

$("liitylomake").addEventListener("submit", (e) => {
  e.preventDefault();
  const nimi = $("nimi").value.trim(), huone = $("huone").value.trim().toLowerCase();
  const hahmo = document.querySelector('input[name="hahmo"]:checked').value;
  aloitaPeli(nimi, hahmo, huone);
});


function yhdista(nimi, hahmo, huone) {
  const prot = location.protocol === "https:" ? "wss:" : "ws:";
  ws = new WebSocket(`${prot}//${location.host}/ws/${encodeURIComponent(huone)}`);
  ws.onopen = () => { $("tila").textContent = "yhdistetty"; $("tilapilleri").classList.add("yhdistetty"); ws.send(JSON.stringify({ tyyppi: "liity", nimi, hahmo })); };
  ws.onclose = () => {
    $("tila").textContent = "yhdistetään uudelleen…"; $("tilapilleri").classList.remove("yhdistetty");
    setTimeout(() => yhdista(nimi, hahmo, huone), 2000);
  };
  ws.onmessage = (e) => kasitteleViesti(JSON.parse(e.data));
}

function kasitteleViesti(v) {
  switch (v.tyyppi) {
    case "tervetuloa":
      minunId = v.sinä.id;
      pelaajat.clear();
      $("pelaajakerros").innerHTML = "";
      v.pelaajat.forEach(lisaaPelaaja);
      break;
    case "liittyi": lisaaPelaaja(v.pelaaja); chatRivi(null, `${v.pelaaja.nimi} liittyi peliin`); break;
    case "poistui": {
      const p = pelaajat.get(v.id);
      if (p) { p.el.remove(); pelaajat.delete(v.id); chatRivi(null, `${p.nimi} poistui`); }
      break;
    }
    case "liikkui": {
      const p = pelaajat.get(v.id);
      if (p) { p.x = v.x; p.y = v.y; sijoita(p); }
      break;
    }
    case "chat": chatRivi(v, v.teksti); break;
  }
  paivitaLista();
}

function lisaaPelaaja(p) {
  if (pelaajat.has(p.id)) return;
  const el = document.createElement("div");
  el.className = "geologi" + (p.id === minunId ? " minä" : "");
  el.innerHTML = `<div class="nimi"></div><div class="merkki"></div>`;
  el.querySelector(".nimi").textContent = p.nimi;
  const m = el.querySelector(".merkki");
  m.style.backgroundImage = `url(${hahmoKuva(p.hahmo)})`;
  m.style.borderColor = p.vari;
  $("pelaajakerros").appendChild(el);
  p.el = el;
  pelaajat.set(p.id, p);
  sijoita(p);
}

function sijoita(p) { p.el.style.left = p.x * 100 + "%"; p.el.style.top = p.y * 100 + "%"; }

function paivitaLista() {
  $("pelaajamaara").textContent = pelaajat.size || "";
  const ul = $("pelaajalista");
  ul.innerHTML = "";
  for (const p of pelaajat.values()) {
    const li = document.createElement("li");
    li.innerHTML = `<span class="pallo"></span><span></span>`;
    li.firstChild.style.backgroundImage = `url(${hahmoKuva(p.hahmo)})`;
    li.firstChild.style.borderColor = p.vari;
    li.lastChild.textContent = p.nimi + (p.id === minunId ? " (sinä)" : "");
    ul.appendChild(li);
  }
}

function chatRivi(lahettaja, teksti) {
  const d = document.createElement("div");
  if (lahettaja) {
    const b = document.createElement("b");
    b.textContent = lahettaja.nimi + ": ";
    b.style.color = lahettaja.vari;
    d.appendChild(b);
  } else d.style.color = "#888";
  d.appendChild(document.createTextNode(teksti));
  $("chatloki").appendChild(d);
  $("chatloki").scrollTop = 1e9;
  if (lahettaja && $("paneeli-chat").hidden) {
    // uusi viesti suljetussa chatissa: laskuri pallonappiin
    const m = $("chatuudet"); m.hidden = false; m.textContent = (Number(m.textContent) || 0) + 1;
  }
}

$("chatlomake").addEventListener("submit", (e) => {
  e.preventDefault();
  const t = $("chatteksti").value.trim();
  if (t && ws?.readyState === 1) ws.send(JSON.stringify({ tyyppi: "chat", teksti: t }));
  $("chatteksti").value = "";
});

// --- Kartan zoomaus, raahaus ja klikkaus ---
const ikkuna = $("karttaikkuna"), kartta = $("kartta"), kuva = $("karttakuva");
function paivitaNakyma() {
  kartta.style.transform = `translate(${nakyma.x}px, ${nakyma.y}px) scale(${nakyma.z})`;
  kartta.style.setProperty("--kaanto", 1 / nakyma.z); // hahmot pysyvät samankokoisina zoomista riippumatta
}
function sovitaKartta() {
  const tee = () => {
    const r = ikkuna.getBoundingClientRect();
    nakyma.z = Math.min(r.width / kuva.width, r.height / kuva.height);
    nakyma.x = (r.width - kuva.width * nakyma.z) / 2;
    nakyma.y = (r.height - kuva.height * nakyma.z) / 2;
    paivitaNakyma();
  };
  tee();
}

ikkuna.addEventListener("wheel", (e) => {
  e.preventDefault();
  const r = ikkuna.getBoundingClientRect();
  const mx = e.clientX - r.left, my = e.clientY - r.top;
  const k = Math.exp(-e.deltaY * 0.0015);
  const uusiZ = Math.min(3, Math.max(0.1, nakyma.z * k));
  nakyma.x = mx - (mx - nakyma.x) * (uusiZ / nakyma.z);
  nakyma.y = my - (my - nakyma.y) * (uusiZ / nakyma.z);
  nakyma.z = uusiZ;
  paivitaNakyma();
}, { passive: false });

// Geologinappulat on toistaiseksi piilotettu (käyttäjän pyyntö). Vaihda true, niin ne palaavat.
const NAYTA_GEOLOGIT = false;
if (!NAYTA_GEOLOGIT) $("pelaajakerros").hidden = true;

// Osoittimet: hiiri, kynä ja sormet. Yksi sormi raahaa, kaksi sormea nipistää (zoom + siirto).
// Napautus ilman liikettä: hiirellä siirtää geologin, kosketuksella näyttää ruudun tiedot.
const osoittimet = new Map();
let ele = null; // käynnissä oleva raahaus/nipistys
function zoomaa(uusiZ, mx, my) {
  uusiZ = Math.min(3, Math.max(0.1, uusiZ));
  nakyma.x = mx - (mx - nakyma.x) * (uusiZ / nakyma.z);
  nakyma.y = my - (my - nakyma.y) * (uusiZ / nakyma.z);
  nakyma.z = uusiZ;
}
function aloitaEle() {
  const r = ikkuna.getBoundingClientRect(), p = [...osoittimet.values()];
  const kx = p.reduce((a, q) => a + q.x, 0) / p.length - r.left, ky = p.reduce((a, q) => a + q.y, 0) / p.length - r.top;
  const etaisyys = p.length > 1 ? Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) : 0;
  ele = { kx, ky, etaisyys, x: nakyma.x, y: nakyma.y, z: nakyma.z, liikkui: ele?.liikkui || p.length > 1, alku: ele?.alku || performance.now() };
}
ikkuna.addEventListener("pointerdown", (e) => {
  ikkuna.setPointerCapture(e.pointerId);
  osoittimet.set(e.pointerId, { x: e.clientX, y: e.clientY });
  aloitaEle();
});
ikkuna.addEventListener("pointermove", (e) => {
  if (e.pointerType === "mouse") naytaRuutu(ruutuKohdassa(e), e);
  if (!osoittimet.has(e.pointerId)) return;
  osoittimet.set(e.pointerId, { x: e.clientX, y: e.clientY });
  const r = ikkuna.getBoundingClientRect(), p = [...osoittimet.values()];
  const kx = p.reduce((a, q) => a + q.x, 0) / p.length - r.left, ky = p.reduce((a, q) => a + q.y, 0) / p.length - r.top;
  if (Math.abs(kx - ele.kx) + Math.abs(ky - ele.ky) > 6) ele.liikkui = true;
  if (!ele.liikkui) return;
  // siirto keskipisteen mukana, zoom sormien etäisyyden mukaan
  nakyma.x = ele.x + (kx - ele.kx); nakyma.y = ele.y + (ky - ele.ky); nakyma.z = ele.z;
  if (p.length > 1 && ele.etaisyys > 0) zoomaa(ele.z * Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) / ele.etaisyys, kx, ky);
  paivitaNakyma();
});
function lopetaOsoitin(e) {
  if (!osoittimet.has(e.pointerId)) return;
  osoittimet.delete(e.pointerId);
  const napautus = e.type === "pointerup" && !ele.liikkui && osoittimet.size === 0 && performance.now() - ele.alku < 600;
  if (napautus) {
    const ruutu = ruutuKohdassa(e);
    if (e.pointerType === "mouse") { if (NAYTA_GEOLOGIT) siirraGeologi(ruutu); }
    else naytaRuutu(ruutu, e, true); // kosketus: tietokortti, josta voi siirtää geologin
  }
  if (osoittimet.size) aloitaEle(); else ele = null;
}
ikkuna.addEventListener("pointerup", lopetaOsoitin);
ikkuna.addEventListener("pointercancel", lopetaOsoitin);
function siirraGeologi(ruutu) {
  if (!ruutu || ws?.readyState !== 1) return;
  const x = (REUNA + (ruutu.k + 0.5) * RUUTU) / kuva.width;
  const y = (REUNA + (ruutu.r + 0.5) * RUUTU) / kuva.height;
  ws.send(JSON.stringify({ tyyppi: "liiku", x, y }));
}
// --- Lautaruudukko ---
let lauta = null;
function ruutuKohdassa(e) {
  if (!lauta) return null;
  const r = ikkuna.getBoundingClientRect();
  const px = (e.clientX - r.left - nakyma.x) / nakyma.z - REUNA;
  const py = (e.clientY - r.top - nakyma.y) / nakyma.z - REUNA;
  const k = Math.floor(px / RUUTU), rr = Math.floor(py / RUUTU);
  if (rr < 0 || rr >= lauta.rivit || k < 0 || k >= lauta.sarakkeet) return null;
  const t = lauta.ruudut[rr][k];
  return t === "." ? null : { r: rr, k, tyyppi: t };
}
function ruudunNimi(r, k) {
  // Iso ruutu kirjain+numero (esim. D7), pieni ruutu 1–9 sen sisällä
  return `${String.fromCharCode(65 + Math.floor(k / lauta.iso))}${Math.floor(r / lauta.iso) + 1}.${(r % lauta.iso) * lauta.iso + (k % lauta.iso) + 1}`;
}
let kiinnitettyRuutu = null;
// --- Malmipotentiaali: jokaisesta kivilajista voi löytyä vain yhtä malmia (tai ei mitään) ---
const MALMIT = [
  { id: "kulta", nimi: "Kulta", vari: "#f2c94c" },
  { id: "cuzn", nimi: "Kupari ja sinkki", vari: "#d9824a" },
  { id: "nico", nimi: "Nikkeli ja koboltti", vari: "#9fc7a0" },
  { id: "cr", nimi: "Kromi", vari: "#8fb3d9" },
  { id: "fev", nimi: "Rauta ja vanadiini", vari: "#b5735a" },
  { id: "fosfaatti", nimi: "Fosfaatti", vari: "#d7a6e8" },
  { id: "li", nimi: "Litium", vari: "#f0a6b8" },
  { id: "talkki", nimi: "Talkki", vari: "#a9d6cf" },
  { id: "teoll", nimi: "Teollisuusmineraalit", vari: "#e3e3e3" },
  { id: "kivi", nimi: "Rakennuskivi", vari: "#bfae98" },
];
// Kivilaji -> malmi. Puuttuvat kivilajit (granodioriitti, pohjagneissi, diabaasi, jotuninen
// hiekkakivi, Kaledonidit) ovat tyhjiä; pohjagneissi antaa rakennuskiveä tasoittamaan Lappia. Paino 3: taso määräytyy kivilajin osuudesta ruudussa
// (≥ 50 % runsaasti, ≥ 20 % kohtalaisesti, ≥ 5 % vähän).
const KIVILAJIN_MALMI = {
  "Metabasaltti, vihreäkivi ja amfiboliitti": "kulta",
  "Kiilleliuske, fylliitti ja gneissi": "cuzn",
  "Gabro, anortosiitti ja peridotiitti": "nico",
  "Serpentiniitti ja vuolukivi": "talkki",
  "Peridotiitti-gabro-kerrosintruusio": "cr",
  "Gabro-anortosiitti ja diabaasi": "fev",
  "Karbonatiittikompleksi": "fosfaatti",
  "Graniitti": "li",
  "Rapakivigraniitti ja kvartsiporfyyri": "kivi",
  "Kvartsiitti": "teoll",
  "Pohjagneissi ja granuliitti": "kivi",
};
const MALMIPOTENTIAALI = Object.fromEntries(Object.entries(KIVILAJIN_MALMI).map(([k, m]) => [k, { [m]: 3 }]));
const TASOT = [[1.5, 3, "runsaasti"], [0.6, 2, "kohtalaisesti"], [0.15, 1, "vähän"]];
// Ruudun malmipotentiaali kivilajiosuuksilla painotettuna: [[malmi, pisteet 0–3, taso, sana]]
function malmipotentiaali(osat) {
  const summa = {};
  for (const [t, p] of osat) for (const [m, w] of Object.entries(MALMIPOTENTIAALI[t.nimi] || {})) summa[m] = (summa[m] || 0) + (p / 100) * w;
  return MALMIT.map((m) => { const v = summa[m.id] || 0, t = TASOT.find(([raja]) => v >= raja); return t ? [m, v, t[1], t[2]] : null; })
    .filter(Boolean).sort((a, b) => b[1] - a[1]);
}
function malmiHtml(osat) {
  const lista = malmipotentiaali(osat);
  if (!lista.length) return "";
  return `<div class="malmitieto"><div class="malmiotsikko">⛏ Mitä täältä voi löytää</div>` + lista.map(([m, , taso, sana]) =>
    `<div class="malmirivi"><i style="background:${m.vari}"></i><span>${m.nimi}</span><span class="pisteet">${"●".repeat(taso)}<em>${"●".repeat(3 - taso)}</em></span><b>${sana}</b></div>`).join("") + `</div>`;
}

function naytaRuutu(ruutu, e, kiinnita = false) {
  const kor = $("korostus"), tieto = $("ruututieto");
  if (kiinnitettyRuutu && !kiinnita) return; // kosketuksen tietokortti pysyy, kunnes napautetaan muualle
  tieto.classList.toggle("kiinnitetty", kiinnita);
  kiinnitettyRuutu = kiinnita ? ruutu : null;
  if (!ruutu) { kor.style.display = "none"; tieto.hidden = true; return; }
  kor.style.display = "block";
  kor.style.left = REUNA + ruutu.k * RUUTU + "px"; kor.style.top = REUNA + ruutu.r * RUUTU + "px";
  kor.style.width = kor.style.height = RUUTU + "px";
  tieto.hidden = false;
  const osat = koostumus(ruutu.r, ruutu.k);
  tieto.innerHTML = `<div class="ruutuotsikko">Ruutu ${ruudunNimi(ruutu.r, ruutu.k)}</div>` + osat.map(([t, p]) =>
    `<div class="kivirivi"><i style="background:${t.vari}"></i><span>${t.nimi}</span><span class="palkki"><span style="width:${p}%;background:${t.vari}"></span></span><b>${p} %</b></div>`).join("")
    + malmiHtml(osat)
    + (onKansallispuisto(ruutu.r, ruutu.k) ? (() => { const pu = puistoRuudussa.get(`${ruutu.r},${ruutu.k}`);
      return `<div class="kraatteritieto puisto"><b>🌲 ${pu.nimi}</b><br>${String(pu.ala).replace(".", ",")} km² · perustettu ${pu.perustettu}<br><i>Malminetsintä ja kaivokset laskevat<br>asukkaiden tyytyväisyyttä.</i></div>`; })() : "")
    + lauta.kaupungit.filter((kp) => kp.r === ruutu.r && kp.k === ruutu.k).map((kp) => `<div class="kraatteritieto"><b>🏘 ${kp.nimi}</b></div>`).join("")
    + kraatteritRuudussa(ruutu.r, ruutu.k).map((k) =>
    `<div class="kraatteritieto"><b>☄ ${k.nimi}</b><br>Meteoriittikraatteri · läpimitta ${k.lapimitta_teksti}<br>Ikä ${k.ika} · tunnistettu ${k.tunnistettu}</div>`).join("");
  if (kiinnita) {
    if (NAYTA_GEOLOGIT) tieto.insertAdjacentHTML("beforeend", `<button id="siirratanne">Siirrä geologi tähän</button>`);
    if (NAYTA_GEOLOGIT) $("siirratanne").onclick = () => { siirraGeologi(ruutu); naytaRuutu(null, null, true); };
    tieto.style.left = tieto.style.top = "";
    return;
  }
  const r = $("peli").getBoundingClientRect();
  const x = e.clientX - r.left + 16, y = e.clientY - r.top + 18;
  tieto.style.left = Math.min(x, r.width - tieto.offsetWidth - 8) + "px";
  tieto.style.top = Math.min(y, r.height - tieto.offsetHeight - 8) + "px";
}
ikkuna.addEventListener("pointerleave", () => naytaRuutu(null));

// --- Pallonapit ja kelluvat paneelit ---
function asetaPaneeli(id, auki) {
  const p = $(id), nappi = document.querySelector(`[data-paneeli="${id}"]`);
  p.hidden = !auki; nappi.classList.toggle("auki", auki);
  if (auki) {
    if (id === "paneeli-chat") { $("chatuudet").hidden = true; $("chatuudet").textContent = ""; $("chatloki").scrollTop = 1e9; }
  }
  const tila = JSON.parse(localStorage.getItem("paneelit") || "{}"); tila[id] = auki;
  localStorage.setItem("paneelit", JSON.stringify(tila));
}
document.querySelectorAll(".pallo-nappi").forEach((n) => n.addEventListener("click", () => asetaPaneeli(n.dataset.paneeli, $(n.dataset.paneeli).hidden)));
document.querySelectorAll(".paneeli .sulje").forEach((n) => n.addEventListener("click", () => asetaPaneeli(n.closest(".paneeli").id, false)));

window.addEventListener("resize", () => { if (!$("peli").hidden) sovitaKartta(); });

Promise.all(["kartta.json", "kivitiedot.json", "kraatterit.json", "kansallispuistot.json"].map((f) => fetch(f + "?v=20").then((v) => v.json()))).then(async ([data, kivet, kraatterit, puistot]) => {
  lauta = data; kivitiedot = kivet; data.kraatterit = kraatterit; data.kansallispuistot = puistot;
  for (const pu of puistot) for (const [r, k] of pu.ruudut) puistoRuudussa.set(`${r},${k}`, pu);
  // selite karttaselitteen yksiköistä
  $("selitelista").innerHTML = "";
  for (const y of kivet.yksikot) {
    const li = document.createElement("li");
    li.innerHTML = `<i style="background:${y.vari}"></i>${y.nimi}`;
    const i = $("selitelista").children.length;
    li.addEventListener("pointerenter", (e) => { if (e.pointerType === "mouse") korostaKivilaji(i); });
    li.addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse") korostaKivilaji(-1); });
    li.addEventListener("click", (e) => { if (e.pointerType !== "mouse") korostaKivilaji(korostettuKivi === i ? -1 : i); });
    $("selitelista").appendChild(li);
  }
  await piirraLauta(kuva, data);
  karttaData = data; rakennaMalmilista(); piirraMalmikerros();
  kaynnista();
});

// Kansallispuistoruudut: malminetsintä ja kaivokset näissä laskevat asukkaiden tyytyväisyyttä
const puistoRuudussa = new Map();
function onKansallispuisto(r, k) { return puistoRuudussa.has(`${r},${k}`); }

// Kraatterit, joiden alue osuu ruutuun
function kraatteritRuudussa(r, k) {
  return (lauta.kraatterit || []).filter((kr) => kr.r === r && kr.k === k);
}

// Ruudun kivilajikoostumus (laskettu pohjakartasta, ks. tyokalut/tee_pohjakartta.py):
// [[{nimi, vari}, prosentti], …] suurimmasta pienimpään
let kivitiedot = null;
function koostumus(r, k) {
  if (!kivitiedot) return [];
  return (kivitiedot.ruudut[`${r},${k}`] || []).map(([i, p]) => [kivitiedot.yksikot[i], p]);
}

// Kivilajin korostus: kun selitteen kivilajin päällä on hiiri (tai sitä napautetaan),
// kartalla näytetään vain kyseisen kivilajin alueet; muut korostukset (puistot, malmit, kaupungit) piiloon.
let pohjakuva = null, korostettuKivi = -1;
lataaKuva("pohjakartta.webp").then((k) => { pohjakuva = k; });
function korostaKivilaji(i) {
  if (i === korostettuKivi) return;
  korostettuKivi = i;
  const k = $("kivikerros");
  document.querySelectorAll("#selitelista li").forEach((li, j) => li.classList.toggle("valittu", j === i));
  kartta.classList.toggle("kivikorostus", i >= 0);
  k.hidden = i < 0 || !pohjakuva || !karttaData;
  if (k.hidden) return;
  k.width = kuva.width; k.height = kuva.height;
  const c = k.getContext("2d"), W = karttaData.km.leveys * KM, H = karttaData.km.korkeus * KM;
  c.translate(REUNA, REUNA);
  c.drawImage(pohjakuva, 0, 0, W, H);                       // puhdas pohja ilman merkintöjä
  c.fillStyle = "rgba(14,10,6,.68)"; c.fillRect(0, 0, W, H);
  const px = kivitiedot.kivikartta_res * KM, merkki = String.fromCharCode(97 + i), alue = new Path2D();
  kivitiedot.kivikartta.forEach((rivi, y) => { for (let x = 0; x < rivi.length; x++) if (rivi[x] === merkki) alue.rect(x * px, y * px, px, px); });
  c.save(); c.clip(alue); c.drawImage(pohjakuva, 0, 0, W, H);   // kivilajin alueet täysin kirkkaina
  c.fillStyle = kivitiedot.yksikot[i].vari; c.globalAlpha = 0.3; c.fillRect(0, 0, W, H); c.restore();
  c.strokeStyle = "rgba(255,240,200,.12)"; c.lineWidth = 1;    // ruudukko suunnistamisen tueksi
  for (let r = 0; r < karttaData.rivit; r++) for (let s = 0; s < karttaData.sarakkeet; s++)
    if (karttaData.ruudut[r][s] !== ".") c.strokeRect(s * RUUTU, r * RUUTU, RUUTU, RUUTU);
}
// --- Malmisuodatin: korostaa ruudut, joista valittuja malmeja voi löytyä ---
let karttaData = null;
const valitutMalmit = new Set(JSON.parse(localStorage.getItem("malmisuodatin") || "[]").filter((id) => MALMIT.some((m) => m.id === id)));
// Suodattimessa näytetään vain malmit, joita löytyy jostain pelin maaruudusta
function laudanMalmit() {
  if (!karttaData) return [];
  const loytyy = new Set();
  for (const avain of Object.keys(kivitiedot.ruudut)) {
    const [r, s] = avain.split(",").map(Number);
    if ((karttaData.ruudut[r]?.[s] ?? ".") === ".") continue;
    for (const [m] of malmipotentiaali(koostumus(r, s))) loytyy.add(m.id);
  }
  return MALMIT.filter((m) => loytyy.has(m.id));
}
function rakennaMalmilista() {
  const malmit = laudanMalmit();
  for (const id of [...valitutMalmit]) if (karttaData && !malmit.some((m) => m.id === id)) valitutMalmit.delete(id);
  $("malmilista").innerHTML = malmit.map((m) =>
    `<li><label class="valinta"><input type="checkbox" value="${m.id}"${valitutMalmit.has(m.id) ? " checked" : ""}><i style="background:${m.vari}"></i>${m.nimi}</label></li>`).join("");
  $("malmilista").querySelectorAll("input").forEach((x) => x.addEventListener("change", () => {
    x.checked ? valitutMalmit.add(x.value) : valitutMalmit.delete(x.value); piirraMalmikerros();
  }));
}
function piirraMalmikerros() {
  localStorage.setItem("malmisuodatin", JSON.stringify([...valitutMalmit]));
  const k = $("malmikerros"), maara = $("malmimaara");
  maara.hidden = !valitutMalmit.size; maara.textContent = valitutMalmit.size || "";
  k.hidden = !valitutMalmit.size || !karttaData;
  if (k.hidden) return;
  k.width = kuva.width; k.height = kuva.height;
  const c = k.getContext("2d");
  c.fillStyle = "rgba(16,11,6,.6)"; c.fillRect(0, 0, k.width, k.height);   // kaikki himmeäksi
  c.translate(REUNA, REUNA);
  const himmennys = [0, 0.44, 0.14, 0];
  for (const avain of Object.keys(kivitiedot.ruudut)) {
    const [r, s] = avain.split(",").map(Number);
    if (karttaData.ruudut[r]?.[s] === "." || karttaData.ruudut[r]?.[s] === undefined) continue;   // vain pelin maaruudut
    const paras = malmipotentiaali(koostumus(r, s)).find(([m]) => valitutMalmit.has(m.id));
    if (!paras) continue;
    const [m, , taso] = paras, x = s * RUUTU, y = r * RUUTU;
    c.clearRect(x, y, RUUTU, RUUTU);
    if (himmennys[taso]) { c.fillStyle = `rgba(16,11,6,${himmennys[taso]})`; c.fillRect(x, y, RUUTU, RUUTU); }
    if (taso < 2) continue;                    // "vähän": vain hieman kirkkaampi, ei kehystä
    const l = taso === 3 ? 5 : 2;
    c.strokeStyle = m.vari; c.globalAlpha = taso === 3 ? 0.95 : 0.6; c.lineWidth = l;
    c.strokeRect(x + l / 2 + 1, y + l / 2 + 1, RUUTU - l - 2, RUUTU - l - 2);
    c.globalAlpha = 1;
  }
}
$("malmityhjenna").addEventListener("click", () => { valitutMalmit.clear(); rakennaMalmilista(); piirraMalmikerros(); });
rakennaMalmilista();


function kaynnista() {
  if (NAYTA_ALOITUS) return;
  // Suoraan peliin: tallennettu tai satunnainen nimi ja hahmo, huone URL:n #-osasta tai "aula".
  const nimi = localStorage.getItem("nimi") || `Geologi-${Math.floor(100 + Math.random() * 900)}`;
  const hahmo = localStorage.getItem("hahmo") || HAHMOT[Math.floor(Math.random() * HAHMOT.length)].id;
  const huone = (location.hash.slice(1).toLowerCase().match(/^[a-z0-9_-]{1,32}$/) || ["aula"])[0];
  aloitaPeli(nimi, hahmo, huone);
}

// Palauta aiemmin auki olleet paneelit
for (const [id, auki] of Object.entries(JSON.parse(localStorage.getItem("paneelit") || "{}"))) if (auki && $(id)) asetaPaneeli(id, true);
