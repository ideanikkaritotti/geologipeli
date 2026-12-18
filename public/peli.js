// Geologipeli – selainasiakas
const $ = (id) => document.getElementById(id);
let ws, minunId, pelaajat = new Map();
let peli = { nappulat: [], tontit: {}, kaivokset: {}, vuorossa: null, liikkunut: false }, omaId = null, omaRaha = 0;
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


// Pysyvä tunniste, jolla palvelin muistaa pelaajan varat (sama selain = sama pelaaja).
function pelaajaAvain() {
  let a = localStorage.getItem("pelaajaAvain");
  if (!a) { a = crypto.randomUUID(); localStorage.setItem("pelaajaAvain", a); }
  return a;
}

function yhdista(nimi, hahmo, huone) {
  const prot = location.protocol === "https:" ? "wss:" : "ws:";
  ws = new WebSocket(`${prot}//${location.host}/ws/${encodeURIComponent(huone)}`);
  ws.onopen = () => { $("tila").textContent = "yhdistetty"; $("tilapilleri").classList.add("yhdistetty"); ws.send(JSON.stringify({ tyyppi: "liity", nimi, hahmo, avain: pelaajaAvain() })); };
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
      if (v.porssi) asetaPorssi(v.porssi, v.kourut);
      kartoitetut = new Map((v.kartoitetut || []).map((q) => [`${q.r},${q.k}`, q]));
      asetaKalliopera(v.kalliopera?.siemen ?? 0, v.kalliopera?.lauta);
      paivitaMetsa();
      if (v.varat) { asetaVarat(v.varat); omaRaha = v.varat.raha; }
      break;
    case "varat":
      asetaVarat(v.varat); omaRaha = v.varat.raha; paivitaPalkki(); paivitaMyyntinapit();
      if (v.tuotto) chatRivi(null, "Kaivoksesi tuottivat: " + Object.entries(v.tuotto).map(([id, m]) => `${m} × ${MALMIT.find((x) => x.id === id)?.nimi || id}`).join(", "));
      break;
    case "kalliopera":
      kartoitetut = new Map();                                     // uusi kallioperä = uusi metsä
      asetaKalliopera(v.siemen, v.lauta);
      chatRivi(null, v.siemen ? `${v.nimi} arpoi uuden ${v.lauta === "yksinkertainen" ? "yksinkertaisen" : "todenmukaisen"} kallioperän (kartta #${v.siemen})` : `${v.nimi} vaihtoi laudaksi oikean Suomen kallioperän`);
      break;
    case "myynti": {
      const m = MALMIT.find((x) => x.id === v.malmi);
      chatRivi(null, `${v.nimi} myi ${v.maara} × ${m?.nimi || v.malmi} hintaan ${v.hinta.toLocaleString("fi-FI")} € (yht. ${v.summa.toLocaleString("fi-FI")} €)`);
      break;
    }
    case "porssi_nollattu": nollaaPorssiNakyma(v.porssi); chatRivi(null, `${v.nimi} nollasi pörssin – vuosi 1 ja alkuhinnat`); break;
    case "vuosi": vuodenvaihde(v); chatRivi(null, `Vuosi ${v.porssi.vuosi} alkoi – pörssikurssit päivittyivät`); break;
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
    case "pelitila":
      peli = v.peli;
      if ("omaId" in v) omaId = v.omaId;
      if (v.teksti && lauta) chatRivi(null, v.teksti);
      paivitaPelilauta(); paivitaLoydot();
      break;
    case "kartoitettu": {
      kartoitetut.set(`${v.r},${v.k}`, v);
      paivitaMetsa();
      if (lauta) chatRivi(null, `${v.nimi} kartoitti ruudun ${ruudunNimi(v.r, v.k)} kallioperän`);
      break;
    }
    case "ruutupaivitys": {
      const q = v.ruutu, avain = `${q.r},${q.k}`;
      kartoitetut.set(avain, q);
      paivitaLoydot(); paivitaPalkki();
      if (kiinnitettyRuutu) naytaRuutu(kiinnitettyRuutu, null, null);
      if (lauta) {
        const l = loyto(q.r, q.k);
        chatRivi(null, v.tapahtuma === "malminetsinta"
          ? `${v.nimi} teki malminetsinnän ruudussa ${ruudunNimi(q.r, q.k)}: ${l?.malmi?.nimi || "?"}`
          : `${v.nimi} koekairasi ruudun ${ruudunNimi(q.r, q.k)}: ${q.kairaus.koko} esiintymä`);
      }
      break;
    }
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
  if (!karttaData) return;                                   // lauta ei ole vielä piirretty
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
  if (e.pointerType === "mouse") korostaRuutu(ruutuKohdassa(e));   // hiiri vain korostaa, tiedot klikkaamalla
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
    if (ruutu && e.pointerType === "mouse") ruutu.hiiri = true;  // hiirellä saman ruudun klikkaus poistaa valinnan
    valitseRuutu(ruutu);
    // hiiri: tiedot klikkauskohdan viereen, kosketus: tietokortti alareunaan; pysyy kunnes klikataan muualle
    naytaRuutu(valittuRuutu, { clientX: e.clientX, clientY: e.clientY }, e.pointerType === "mouse" ? "hiiri" : true);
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
  if (!karttaData) return null;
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
// Järjestys arvokkaimmasta halvimpaan (kallioperäpaneelin ryhmät)
const MALMIT = [
  { id: "kulta", nimi: "Kulta", vari: "#f2c94c" },
  { id: "nico", nimi: "Nikkeli ja koboltti", vari: "#9fc7a0" },
  { id: "cr", nimi: "Kromi", vari: "#8fb3d9" },
  { id: "cuzn", nimi: "Kupari ja sinkki", vari: "#d9824a" },
  { id: "li", nimi: "Litium", vari: "#f0a6b8" },
  { id: "fosfaatti", nimi: "Fosfaatti", vari: "#d7a6e8" },
  { id: "fev", nimi: "Rauta ja vanadiini", vari: "#b5735a" },
  { id: "teoll", nimi: "Teollisuusmineraalit", vari: "#e3e3e3" },
  { id: "kivi", nimi: "Rakennuskivi", vari: "#bfae98" },
];
// Kivilaji -> malmi. Jokainen kivilaji antaa yhtä malmia; pohjagneissi antaa rakennuskiveä tasoittamaan Lappia. Paino 3: taso määräytyy kivilajin osuudesta ruudussa
// (≥ 50 % runsaasti, ≥ 20 % kohtalaisesti, ≥ 5 % vähän).
const KIVILAJIN_MALMI = {
  "Metabasaltti, vihreäkivi ja amfiboliitti": "kulta",
  "Kiilleliuske, fylliitti ja gneissi": "cuzn",
  "Gabro, anortosiitti ja peridotiitti": "nico",
  "Serpentiniitti ja vuolukivi": "teoll",
  "Peridotiitti-gabro-kerrosintruusio": "cr",
  "Diabaasi ja gabro": "fev",
  "Karbonatiittikompleksi": "fosfaatti",
  "Graniitti": "li",
  "Rapakivigraniitti ja kvartsiporfyyri": "kivi",
  "Kvartsiitti": "teoll",
  "Pohjagneissi ja granuliitti": "kivi",
  "Granodioriitti ja kvartsidioriitti": "kivi",
  "Kaledonidien kivilajit": "cuzn",
  "Jotuninen savi- ja hiekkakivi": "kivi",
};
// Ruudun kivilajirivillä näytetään sen malmi: kivilajin osuus = todennäköisyys löytää kyseistä malmia
const malmiKivelle = (nimi) => MALMIT.find((m) => m.id === KIVILAJIN_MALMI[nimi]);

// Hiiren alla olevan ruudun reunus (ilman tietoja)
function korostaRuutu(ruutu) {
  const kor = $("korostus");
  if (!ruutu) { kor.style.display = "none"; return; }
  kor.style.display = "block";
  kor.style.left = REUNA + ruutu.k * RUUTU + "px"; kor.style.top = REUNA + ruutu.r * RUUTU + "px";
  kor.style.width = kor.style.height = RUUTU + "px";
}
// Ruudun tiedot. kiinnita: true = kortti alareunaan (kosketus), "hiiri" = klikkauskohdan viereen.
let kiinnitysTapa = null, kiinnitysKohta = null;
function naytaRuutu(ruutu, e, kiinnita = true) {
  const tieto = $("ruututieto");
  if (e) kiinnitysKohta = e; else e = kiinnitysKohta;
  if (kiinnita === null) kiinnita = kiinnitysTapa || true;           // uudelleenpiirto samalla tavalla
  kiinnitysTapa = kiinnita;
  tieto.classList.toggle("kiinnitetty", kiinnita === true);
  kiinnitettyRuutu = ruutu;
  if (!ruutu) { tieto.hidden = true; return; }
  tieto.hidden = false;
  const osat = koostumus(ruutu.r, ruutu.k), avain = `${ruutu.r},${ruutu.k}`;
  const puistoHtml = onKansallispuisto(ruutu.r, ruutu.k) ? (() => { const pu = puistoRuudussa.get(avain);
      return `<div class="kraatteritieto puisto"><b>🌲 ${pu.nimi}</b><br>${String(pu.ala).replace(".", ",")} km² · perustettu ${pu.perustettu}<br><i>Malminetsintä ja kaivokset laskevat asukkaiden tyytyväisyyttä.</i></div>`; })() : "";
  if (!onAvoin(ruutu.r, ruutu.k)) {
    tieto.innerHTML = `<div class="ruutuotsikko">Ruutu ${ruudunNimi(ruutu.r, ruutu.k)}</div>`
      + lauta.kaupungit.filter((kp) => kp.r === ruutu.r && kp.k === ruutu.k).map((kp) => `<div class="metsatieto"><b>🏘 ${kp.nimi}</b></div>`).join("")
      + `<div class="metsatieto">🌲 Metsää. Kallioperä on tuntematon.<br><i>Valitse ruutu ja kartoita sen kallioperä.</i></div>` + puistoHtml;
  } else tieto.innerHTML = `<div class="ruutuotsikko">Ruutu ${ruudunNimi(ruutu.r, ruutu.k)}<span class="otsikkovihje">osuus = todennäköisyys löytää malmia</span></div><div class="kivitaulu">` + osat.map(([t, p]) =>
    { const m = malmiKivelle(t.nimi);
      return `<div class="kivirivi"><i style="background:${t.vari}"></i><span>${t.nimi}</span><span class="palkki"><span style="width:${p}%;background:${t.vari}"></span></span><b>${p} %</b>`
        + (m ? `<span class="kivimalmi" title="${p} %:n todennäköisyys: ${m.nimi}">${symboli(m.id)}<span>${m.nimi}</span></span>` : "<span></span>") + `</div>`; }).join("")
    + `</div>` + puistoHtml
    + lauta.kaupungit.filter((kp) => kp.r === ruutu.r && kp.k === ruutu.k).map((kp) => `<div class="kraatteritieto"><b>🏘 ${kp.nimi}</b></div>`).join("")
    + kraatteritRuudussa(ruutu.r, ruutu.k).map((k) =>
    `<div class="kraatteritieto"><b>☄ ${k.nimi}</b><br>Meteoriittikraatteri · läpimitta ${k.lapimitta_teksti}<br>Ikä ${k.ika} · tunnistettu ${k.tunnistettu}</div>`).join("")
    + loytoHtml(ruutu.r, ruutu.k)
    + (kartoitetut.has(avain) ? `<div class="kartoittaja">🔍 Kartoittanut ${kartoitetut.get(avain).nimi.replace(/[<>&]/g, "")}</div>` : "");
  if (kiinnita === true) {
    if (NAYTA_GEOLOGIT) tieto.insertAdjacentHTML("beforeend", `<button id="siirratanne">Siirrä geologi tähän</button>`);
    if (NAYTA_GEOLOGIT) $("siirratanne").onclick = () => { siirraGeologi(ruutu); naytaRuutu(null, null, true); };
    tieto.style.left = tieto.style.top = tieto.style.bottom = "";
    return;
  }
  telakoiRuututieto();
}
// Hiirellä ruututiedot alas toimintopalkin oikealle puolelle (käyttäjän toive); jos tila ei riitä, palkin yläpuolelle
function telakoiRuututieto() {
  const tieto = $("ruututieto");
  if (tieto.hidden || tieto.classList.contains("kiinnitetty")) return;
  const r = $("peli").getBoundingClientRect(), pk = $("toimintopalkki").getBoundingClientRect();
  const vasen = pk.right - r.left + 10, ala = r.bottom - pk.bottom;
  tieto.style.top = "";
  if (vasen + tieto.offsetWidth <= r.width - 8) { tieto.style.left = vasen + "px"; tieto.style.bottom = ala + "px"; }
  else { tieto.style.left = pk.left - r.left + "px"; tieto.style.bottom = r.bottom - pk.top + 10 + "px"; }
}
window.addEventListener("resize", telakoiRuututieto);
ikkuna.addEventListener("pointerleave", () => korostaRuutu(null));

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

// Lauta piirretään vasta, kun palvelin kertoo huoneen kallioperän siemenen (ks. asetaKalliopera).
let maski = null, oikeatKivitiedot = null, vesikerros = null;
Promise.all(["kartta.json", "kivitiedot.json", "kraatterit.json", "kansallispuistot.json", "maski.json"].map((f) => fetch(f + "?v=37").then((v) => v.json()))).then(async ([data, kivet, kraatterit, puistot, mask]) => {
  // Kvartsiitti piirretään violettina (turkoosi sekoittuisi järviin), selite samaan sävyyn
  kivet.yksikot.find((y) => y.nimi === "Kvartsiitti").vari = "#8a84aa";
  lauta = data; oikeatKivitiedot = kivet; maski = mask; data.maski = mask; data.kraatterit = kraatterit; data.kansallispuistot = puistot;
  for (const pu of puistot) for (const [r, k] of pu.ruudut) puistoRuudussa.set(`${r},${k}`, pu);
  vesikerros = await lataaKuva("vesikerros.webp?v=37");
  kaynnista();
});

// --- Kallioperän arvonta: siemen 0 = oikea Suomen kallioperä, muut = arvottu (satunnainen.js) ---
// Laudan tyyppi: "yksinkertainen" = jokainen ruutu on kokonaan yhtä kivilajia ja kivilaji vaihtuu
// ruudun rajalla (naapuria ei voi päätellä), "todenmukainen" = oikean kartan kaltainen mosaiikki.
let nykyinenSiemen = null, oikeaPohja = null, lautatyyppi = "todenmukainen";
const yksinkertainenLauta = () => lautatyyppi === "yksinkertainen" && nykyinenSiemen !== 0;
async function asetaKalliopera(siemen, tyyppi = "todenmukainen") {
  if ((siemen === nykyinenSiemen && tyyppi === lautatyyppi) || !lauta) return;
  nykyinenSiemen = siemen; lautatyyppi = tyyppi;
  document.querySelectorAll("#lautatyyppi button").forEach((n) => n.classList.toggle("valittu", n.dataset.lauta === tyyppi));
  const eka = !karttaData;
  $("karttanimi").textContent = "Arvotaan…";
  $("arvonappi").disabled = true;
  await new Promise((ok) => setTimeout(ok, 40));            // anna selaimen piirtää tila ensin
  let pohja, tiedot;
  if (siemen === 0) {
    oikeaPohja = oikeaPohja || await lataaKuva("pohjakartta.webp");
    pohja = oikeaPohja; tiedot = oikeatKivitiedot;
  } else {
    const kp = tyyppi === "yksinkertainen" ? arvoYksinkertainen(siemen, maski, lauta.pieni, kivilajiOsuudet(oikeatKivitiedot)) : arvoKalliopera(siemen, maski);
    tiedot = kivitiedotKalliopera(kp, oikeatKivitiedot.yksikot, lauta.pieni);
    pohja = piirraKalliopera(kp, tiedot.yksikot, vesikerros, KM, siemen);
  }
  if (siemen !== nykyinenSiemen) return;                    // uudempi arvonta ehti väliin
  kivitiedot = tiedot; pohjakuva = pohja;
  await piirraLauta(kuva, lauta, pohja, { metsa: true });
  karttaData = lauta;
  paivitaMetsa();
  if (eka) sovitaKartta();
  rakennaSelite(); paivitaKorostus();
  if (kiinnitettyRuutu) naytaRuutu(null, null, true);
  valitseRuutu(null);
  $("karttanimi").textContent = siemen ? `Kartta #${siemen}` : "Oikea Suomen kallioperä";
  $("lautatyyppi").hidden = siemen === 0;
  $("arvonappi").disabled = false;
  $("oikeanappi").hidden = siemen === 0;
}
$("arvonappi").addEventListener("click", () => { if (ws?.readyState === 1) ws.send(JSON.stringify({ tyyppi: "arvo_kalliopera" })); });
// Laudan tyypin vaihto arpoo samalla uuden kallioperän koko huoneelle (uusi peli)
document.querySelectorAll("#lautatyyppi button").forEach((n) => n.addEventListener("click", () => {
  if (n.dataset.lauta === lautatyyppi || ws?.readyState !== 1) return;
  if (kartoitetut.size && !confirm("Laudan vaihto aloittaa uuden pelin kaikille. Jatketaanko?")) return;
  ws.send(JSON.stringify({ tyyppi: "arvo_kalliopera", lauta: n.dataset.lauta }));
}));
$("oikeanappi").addEventListener("click", () => { if (ws?.readyState === 1) ws.send(JSON.stringify({ tyyppi: "arvo_kalliopera", oikea: true })); });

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

// --- Kallioperäpaneeli: kivilajien selite + malmivalinnat ---
// Hiiri kivilajin päällä (puhelimella napautus) korostaa sen kivilajin alueet. Ruksitut malmit
// korostavat pysyvästi kaikkien niiden kivilajien alueet, joista malmia voi löytyä.
// Korostuksen ajaksi muut merkinnät (puistot, kaupungit, kraatterit) piilotetaan.
let pohjakuva = null, karttaData = null, hoverKivi = -1;
const valitutMalmit = new Set(JSON.parse(localStorage.getItem("malmisuodatin") || "[]").filter((id) => MALMIT.some((m) => m.id === id)));
const kivilajinMalmi = (i) => MALMIT.find((m) => m.id === KIVILAJIN_MALMI[kivitiedot.yksikot[i].nimi]);
const kivilajiLaudalla = (i) => kivitiedot.kivikartta.some((rivi) => rivi.includes(String.fromCharCode(97 + i)));

// Lyhyet nimet tiiviiseen selitteeseen (koko nimi näkyy vihjeenä)
const LYHYT_NIMI = {
  "Kaledonidien kivilajit": "Kaledonidit", "Jotuninen savi- ja hiekkakivi": "Jotuninen hiekkakivi",
  "Rapakivigraniitti ja kvartsiporfyyri": "Rapakivi", "Diabaasi ja gabro": "Diabaasi ja gabro", "Graniitti": "Graniitti",
  "Granodioriitti ja kvartsidioriitti": "Granodioriitti", "Gabro, anortosiitti ja peridotiitti": "Gabro ja peridotiitti",
  "Serpentiniitti ja vuolukivi": "Serpentiniitti", "Metabasaltti, vihreäkivi ja amfiboliitti": "Metabasaltti ja vihreäkivi",
  "Kiilleliuske, fylliitti ja gneissi": "Kiilleliuske ja gneissi", "Kvartsiitti": "Kvartsiitti",
  "Peridotiitti-gabro-kerrosintruusio": "Kerrosintruusio", "Karbonatiittikompleksi": "Karbonatiitti",
  "Pohjagneissi ja granuliitti": "Pohjagneissi",
};
// Selite ryhmitellään malmeittain: yksi rivi per malmi (ruksi + nimi), perässä kivilajit, joista sitä saa.
function rakennaSelite() {
  const lista = $("selitelista");
  lista.innerHTML = "";
  for (const m of MALMIT) {
    const kivet = kivitiedot.yksikot.map((y, i) => [y, i]).filter(([, i]) => kivilajinMalmi(i)?.id === m.id && kivilajiLaudalla(i));
    if (!kivet.length) continue;
    const rivi = document.createElement("li");
    rivi.className = "malmiryhma";
    rivi.innerHTML = `<label><input type="checkbox" value="${m.id}"${valitutMalmit.has(m.id) ? " checked" : ""}>${symboli(m.id)}<b style="color:${m.vari}">${m.nimi}</b></label><span class="kivet"></span>`;
    const ruksi = rivi.querySelector("input");
    ruksi.addEventListener("change", () => { ruksi.checked ? valitutMalmit.add(m.id) : valitutMalmit.delete(m.id); paivitaKorostus(); });
    for (const [y, i] of kivet) {
      const nimi = document.createElement("span");
      nimi.className = "kivinimi"; nimi.dataset.kivi = i; nimi.title = y.nimi;
      nimi.innerHTML = `<i style="background:${y.vari}"></i>${LYHYT_NIMI[y.nimi] || y.nimi}`;
      nimi.addEventListener("pointerenter", (e) => { if (e.pointerType === "mouse") { hoverKivi = i; paivitaKorostus(); } });
      nimi.addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse") { hoverKivi = -1; paivitaKorostus(); } });
      nimi.addEventListener("click", (e) => { if (e.pointerType !== "mouse") { hoverKivi = hoverKivi === i ? -1 : i; paivitaKorostus(); } });
      rivi.querySelector(".kivet").appendChild(nimi);
    }
    lista.appendChild(rivi);
  }
  for (const id of [...valitutMalmit]) if (!kivitiedot.yksikot.some((_, i) => kivilajinMalmi(i)?.id === id && kivilajiLaudalla(i))) valitutMalmit.delete(id);
}

function paivitaKorostus() {
  localStorage.setItem("malmisuodatin", JSON.stringify([...valitutMalmit]));
  const maara = $("malmimaara");
  maara.hidden = !valitutMalmit.size; maara.textContent = valitutMalmit.size || "";
  const k = $("kivikerros");
  if (!kivitiedot || !karttaData || !pohjakuva) { k.hidden = true; return; }
  const kivet = hoverKivi >= 0 ? [hoverKivi]
    : kivitiedot.yksikot.map((_, i) => i).filter((i) => valitutMalmit.has(kivilajinMalmi(i)?.id));
  document.querySelectorAll("#selitelista [data-kivi]").forEach((el) => el.classList.toggle("valittu", kivet.includes(+el.dataset.kivi)));
  kartta.classList.toggle("kivikorostus", kivet.length > 0);
  k.hidden = !kivet.length;
  if (k.hidden) return;
  k.width = kuva.width; k.height = kuva.height;
  const c = k.getContext("2d"), W = karttaData.km.leveys * KM, H = karttaData.km.korkeus * KM;
  const px = kivitiedot.kivikartta_res * KM;
  c.translate(REUNA, REUNA);
  c.drawImage(pohjakuva, 0, 0, W, H);                       // puhdas pohja ilman merkintöjä
  c.fillStyle = "rgba(14,10,6,.68)"; c.fillRect(0, 0, W, H);
  for (const i of kivet) {
    const merkki = String.fromCharCode(97 + i), alue = new Path2D();
    kivitiedot.kivikartta.forEach((rivi, y) => {      // vierekkäiset solut yhdeksi suorakaiteeksi
      for (let x = rivi.indexOf(merkki); x >= 0; x = rivi.indexOf(merkki, x)) {
        let x1 = x; while (rivi[x1] === merkki) x1++;
        alue.rect(x * px, y * px, (x1 - x) * px, px); x = x1;
      }
    });
    c.save(); c.clip(alue); c.drawImage(pohjakuva, 0, 0, W, H);   // kivilajin alueet täysin kirkkaina
    c.fillStyle = kivitiedot.yksikot[i].vari; c.globalAlpha = 0.3; c.fillRect(0, 0, W, H); c.restore();
  }
  c.strokeStyle = "rgba(255,240,200,.12)"; c.lineWidth = 1;    // ruudukko suunnistamisen tueksi
  for (let r = 0; r < karttaData.rivit; r++) for (let s = 0; s < karttaData.sarakkeet; s++)
    if (karttaData.ruudut[r][s] !== ".") c.strokeRect(s * RUUTU, r * RUUTU, RUUTU, RUUTU);
}
$("malmityhjenna").addEventListener("click", () => {
  valitutMalmit.clear(); document.querySelectorAll("#selitelista input").forEach((x) => { x.checked = false; }); paivitaKorostus();
});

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


// --- Metsä, ruudun valinta ja toimintopalkki ---
// Vain kartoitetut ruudut näkyvät, muu Suomi (kaupunkiruudut mukaan lukien) on metsää (metsa.js).
let kartoitetut = new Map(), valittuRuutu = null, metsaAjastin = 0;
const metsakangas = $("metsakerros");
metsakangas.style.left = metsakangas.style.top = REUNA + "px";
function avoimetRuudut() {
  return new Set(kartoitetut.keys());
}
let ilmanMetsaa = localStorage.getItem("ilmanMetsaa") === "1";   // tarkastelutila (vain omassa selaimessa)
function onAvoin(r, k) {
  return ilmanMetsaa || kartoitetut.has(`${r},${k}`);
}
function paivitaMetsa() {
  if (!karttaData || !vesikerros) return;
  cancelAnimationFrame(metsaAjastin);                              // useampi muutos kerralla -> yksi piirto
  metsaAjastin = requestAnimationFrame(() => {
    piirraMetsa(metsakangas, karttaData, vesikerros, avoimetRuudut(), ilmanMetsaa, yksinkertainenLauta());
    paivitaLoydot(); paivitaPelilauta();
    if (kiinnitettyRuutu) naytaRuutu(kiinnitettyRuutu, null, null);
  });
}
function valitseRuutu(ruutu) {
  if (ruutu && valittuRuutu && ruutu.r === valittuRuutu.r && ruutu.k === valittuRuutu.k && ruutu.hiiri) ruutu = null;
  valittuRuutu = ruutu;
  const v = $("valinta");
  v.style.display = ruutu ? "block" : "none";
  if (ruutu) {
    v.style.left = REUNA + ruutu.k * RUUTU + "px"; v.style.top = REUNA + ruutu.r * RUUTU + "px";
    v.style.width = v.style.height = RUUTU + "px";
  }
  paivitaPalkki();
}
// Toimintopalkki: ennen nappulan asettamista valittu ruutu (Aseta geologi tähän),
// sen jälkeen aina oman nappulan ruutu. Toiminnot vain omalla vuorolla.
function paivitaPalkki() {
  paivitaPalkkiSisalto(); telakoiRuututieto();
}
function paivitaPalkkiSisalto() {
  const oma = omaNappula(), vuorossa = peli.nappulat.find((n) => n.id === peli.vuorossa);
  const omaVuoro = !!oma && peli.vuorossa === oma.id, yhteys = ws?.readyState === 1;
  if (oma) $("toimintopalkki").style.setProperty("--oma-vari", oma.vari);
  $("asetus").hidden = !!oma; $("toiminnot").hidden = !oma;
  $("lopetanappi").hidden = !omaVuoro;
  const vt = $("tpvuoro");
  if (!oma) vt.innerHTML = `<span>🎯 <b>Aseta geologisi laudalle:</b> valitse mikä tahansa ruutu</span>`;
  else if (omaVuoro) vt.innerHTML = `<span class="pallo" style="background:${oma.vari}"></span><span><b>Sinun vuorosi:</b> ${peli.liikkunut ? "tee toiminto ruudussasi" : "liiku nuolilla 1 ruutu tai tee toiminto"}</span>`;
  else vt.innerHTML = vuorossa ? `<span class="pallo" style="background:${vuorossa.vari}"></span><span>Vuorossa: <b></b></span>` : "";
  if (!oma || omaVuoro || !vuorossa) {} else vt.querySelector("b").textContent = vuorossa.nimi;
  const r = oma ? { r: oma.r, k: oma.k } : valittuRuutu, nappi = $("kartoitanappi");
  $("toimintopalkki").classList.toggle("valittu", !!r);
  $("asetanappi").disabled = !valittuRuutu || !yhteys;
  if (!r) { $("tpruutu").textContent = "Valitse ruutu kartalta"; $("tptila").textContent = ""; return; }
  const avain = `${r.r},${r.k}`, kaupunki = lauta.kaupungit.find((kp) => kp.r === r.r && kp.k === r.k);
  $("tpruutu").textContent = `Ruutu ${ruudunNimi(r.r, r.k)}`;
  const omistaja = peli.nappulat.find((n) => n.id === peli.tontit[avain]);
  $("tptila").textContent = (kaupunki ? `· ${kaupunki.nimi} ` : "") + (kartoitetut.has(avain) ? "· kartoitettu" : "· metsää")
    + (omistaja ? ` · tontti: ${omistaja.id === oma?.id ? "sinun" : omistaja.nimi}` : "");
  if (!oma) return;
  const q = kartoitetut.get(avain), voi = omaVuoro && yhteys, eiVuoro = "Odota vuoroasi";
  nappi.disabled = !!q || !voi;
  nappi.title = !omaVuoro ? eiVuoro : q ? "Ruutu on jo kartoitettu" : "Kartoita kallioperä: ruudun kallioperä paljastuu kaikille pelaajille";
  $("etsintanappi").disabled = !q || !!q.malmi || !voi;
  $("etsintanappi").title = !omaVuoro ? eiVuoro : !q ? "Kartoita kallioperä ensin" : q.malmi ? "Malminetsintä on jo tehty"
    : "Suorita malminetsintä: selviää, mitä malmia ruudusta saa varmasti kaivoksella";
  $("kairausnappi").disabled = !q?.malmi || !!q.kairaus || !voi;
  $("kairausnappi").title = !omaVuoro ? eiVuoro : !q?.malmi ? "Suorita malminetsintä ensin" : q.kairaus ? "Ruutu on jo koekairattu"
    : "Koekairaa: selviää, kuinka suuri esiintymä on (pieni 50 %, keskisuuri 35 %, suuri 15 %)";
  $("tonttinappi").disabled = !voi || !!omistaja || omaRaha < 100;
  $("tonttinappi").title = !omaVuoro ? eiVuoro : omistaja ? "Tontti on jo ostettu" : omaRaha < 100 ? "Rahat eivät riitä (100 €)"
    : "Osta tontti 100 eurolla: ruudun reunat muuttuvat sinun värisiksi";
  paivitaLiikenapit();
  const kv = peli.kaivokset?.[avain], omaTontti = omistaja && omistaja.id === oma.id;
  $("kaivosnappi").disabled = !voi || !q?.kairaus || !omaTontti || !!kv || omaRaha < 500;
  $("kaivosnappi").title = !omaVuoro ? eiVuoro : kv ? "Ruudussa on jo kaivos" : !omaTontti ? "Osta ruudun tontti ensin"
    : !q?.kairaus ? "Koekairaa ruutu ensin" : omaRaha < 500 ? "Rahat eivät riitä (500 €)" : `Perusta kaivos (500 €): tuottaa ${KOKO_NUMERO[q.kairaus.koko]} × ${loyto(r.r, r.k)?.malmi?.nimi} aina kun vuorosi päättyy`;
}
for (const [id, tyyppi] of [["etsintanappi", "malminetsinta"], ["kairausnappi", "koekairaus"], ["tonttinappi", "osta_tontti"], ["kartoitanappi", "kartoita"], ["kaivosnappi", "perusta_kaivos"]])
  $(id).addEventListener("click", () => {
    const n = omaNappula();
    if (!n || ws?.readyState !== 1) return;
    ws.send(JSON.stringify({ tyyppi, r: n.r, k: n.k, malmi: loyto(n.r, n.k)?.malmi?.id }));
    $(id).disabled = true;
  });
const GEOLOGI_SVG = `<svg viewBox="0 0 16 16"><circle cx="8" cy="4" r="2.6"/><path d="M3 15c0-3.6 2.2-6.4 5-6.4s5 2.8 5 6.4z"/></svg>`;
// Liikkuminen toimintopalkin nuolinapeilla (3×3, keskellä oma geologi). Nuolen päällä kohderuutu korostuu kartalla.
const LIIKESUUNNAT = [[-1, -1, "↖", "luoteeseen"], [-1, 0, "↑", "pohjoiseen"], [-1, 1, "↗", "koilliseen"], [0, -1, "←", "länteen"], null,
  [0, 1, "→", "itään"], [1, -1, "↙", "lounaaseen"], [1, 0, "↓", "etelään"], [1, 1, "↘", "kaakkoon"]];
for (const s of LIIKESUUNNAT) {
  const b = document.createElement("button");
  b.type = "button";
  if (!s) { b.className = "liikekeski"; b.disabled = true; b.innerHTML = GEOLOGI_SVG; $("liikenapit").appendChild(b); continue; }
  const [dr, dk, nuoli] = s;
  b.className = "liikenappi"; b.textContent = nuoli; b.dataset.dr = dr; b.dataset.dk = dk;
  const korosta = (on) => document.querySelector(`.siirtoruutu[data-suunta="${dr},${dk}"]`)?.classList.toggle("kohde", on);
  b.addEventListener("pointerenter", () => korosta(true));
  b.addEventListener("pointerleave", () => korosta(false));
  b.addEventListener("click", () => {
    const n = omaNappula();
    if (!n || !voiSiirtya(n.r + dr, n.k + dk)) return;
    ws.send(JSON.stringify({ tyyppi: "siirry", r: n.r + dr, k: n.k + dk }));
    b.disabled = true;
  });
  $("liikenapit").appendChild(b);
}
function paivitaLiikenapit() {
  const n = omaNappula(), omaVuoro = !!n && peli.vuorossa === n.id;
  $("liikkuminen").classList.toggle("kaytetty", omaVuoro && peli.liikkunut);
  for (const b of document.querySelectorAll("#liikenapit .liikenappi")) {
    const dr = +b.dataset.dr, dk = +b.dataset.dk, s = LIIKESUUNNAT.find((x) => x && x[0] === dr && x[1] === dk);
    const ok = !!n && voiSiirtya(n.r + dr, n.k + dk);
    b.disabled = !ok;
    b.title = !omaVuoro ? "Odota vuoroasi" : peli.liikkunut ? "Olet jo liikkunut tällä vuorolla"
      : ok ? `Liiku ${s[3]}: ruutu ${ruudunNimi(n.r + dr, n.k + dk)}` : "Sinne ei voi liikkua";
  }
}
$("asetanappi").addEventListener("click", () => {
  const r = valittuRuutu;
  if (!r || omaNappula() || ws?.readyState !== 1) return;
  ws.send(JSON.stringify({ tyyppi: "aseta", r: r.r, k: r.k }));
  $("asetanappi").disabled = true;
});
$("lopetanappi").addEventListener("click", () => { if (ws?.readyState === 1) ws.send(JSON.stringify({ tyyppi: "lopeta_vuoro" })); });

// --- Pelinappulat, siirtoruudut ja tontit ---
const omaNappula = () => peli.nappulat.find((n) => n.id === omaId) || null;
// Yksi askel naapuriin (myös vinottain), vain maaruutuun, vain vuoron alussa
function voiSiirtya(r, k) {
  const n = omaNappula();
  if (!n || peli.vuorossa !== n.id || peli.liikkunut || ws?.readyState !== 1) return false;
  if (Math.max(Math.abs(n.r - r), Math.abs(n.k - k)) !== 1) return false;
  return lauta?.ruudut[r]?.[k] !== undefined && lauta.ruudut[r][k] !== ".";
}
function paivitaPelilauta() {
  if (!lauta) return;
  // Nappulat ruudun keskelle; samassa ruudussa olevat vierekkäin
  const kerros = $("nappulakerros"); kerros.innerHTML = "";
  const ruuduittain = new Map();
  for (const n of peli.nappulat) { const a = `${n.r},${n.k}`; ruuduittain.set(a, [...(ruuduittain.get(a) || []), n]); }
  for (const lista of ruuduittain.values()) lista.forEach((n, i) => {
    const el = document.createElement("div");
    el.className = "nappula" + (n.id === peli.vuorossa ? " vuorossa" : "");
    el.style.background = n.vari;
    el.style.left = REUNA + (n.k + 0.5) * RUUTU + (i - (lista.length - 1) / 2) * 22 + "px";
    el.style.top = REUNA + (n.r + 0.5) * RUUTU + "px";
    el.title = n.nimi + (n.id === omaId ? " (sinä)" : "");
    el.innerHTML = GEOLOGI_SVG;
    kerros.appendChild(el);
  });
  // Tontit: reunat omistajan värillä (yhtenäisen alueen sisäreunat jätetään pois)
  const tk = $("tonttikerros"); tk.innerHTML = "";
  for (const [avain, id] of Object.entries(peli.tontit)) {
    const n = peli.nappulat.find((x) => x.id === id);
    if (!n) continue;
    const [r, k] = avain.split(",").map(Number), sama = (rr, kk) => peli.tontit[`${rr},${kk}`] === id;
    const el = document.createElement("div");
    el.className = "tonttiruutu";
    Object.assign(el.style, { left: REUNA + k * RUUTU + "px", top: REUNA + r * RUUTU + "px", width: RUUTU + "px", height: RUUTU + "px", borderColor: n.vari,
      borderTopWidth: sama(r - 1, k) ? 0 : "5px", borderBottomWidth: sama(r + 1, k) ? 0 : "5px",
      borderLeftWidth: sama(r, k - 1) ? 0 : "5px", borderRightWidth: sama(r, k + 1) ? 0 : "5px" });
    el.title = `Tontti: ${n.nimi}`;
    tk.appendChild(el);
  }
  // Mihin voi liikkua
  const oma = omaNappula();
  if (oma) for (let dr = -1; dr <= 1; dr++) for (let dk = -1; dk <= 1; dk++) {
    if (!voiSiirtya(oma.r + dr, oma.k + dk)) continue;
    const el = document.createElement("div");
    el.className = "siirtoruutu"; el.dataset.suunta = `${dr},${dk}`;
    Object.assign(el.style, { left: REUNA + (oma.k + dk) * RUUTU + 6 + "px", top: REUNA + (oma.r + dr) * RUUTU + 6 + "px", width: RUUTU - 12 + "px", height: RUUTU - 12 + "px" });
    tk.appendChild(el);
  }
  paivitaPalkki();
}

// --- Löydöt: malminetsinnän tulos ja koekairauksen esiintymä ---
// Palvelin arpoo luvun u (0–1); malmi valitaan ruudun kivilajiosuuksista kumulatiivisesti, joten
// kivilajin osuus = todennäköisyys saada sen malmi. Kaikki selaimet päätyvät samaan tulokseen.
function loyto(r, k) {
  const q = kartoitetut.get(`${r},${k}`);
  if (!q?.malmi) return null;
  const osat = koostumus(r, k);
  let kertyma = 0, valittu = osat[osat.length - 1];
  for (const o of osat) { kertyma += o[1]; if (q.malmi.u * 100 < kertyma) { valittu = o; break; } }
  return valittu ? { kivi: valittu[0], malmi: malmiKivelle(valittu[0].nimi), koko: q.kairaus?.koko, q } : null;
}
const KOKO_TEKSTI = { pieni: "pieni esiintymä", keskisuuri: "keskisuuri esiintymä", suuri: "suuri esiintymä" };
// Löydöt piirretään maisemaan: malmisymboli ruudun vasempaan alakulmaan, koekairauksen koko numerona
// oikeaan alakulmaan (pieni 1, keskisuuri 2, suuri 3). Kaivos näkyy oikeassa yläkulmassa omistajan värillä.
const KOKO_NUMERO = { pieni: 1, keskisuuri: 2, suuri: 3 };
const KAIVOS_SVG = `<svg viewBox="0 0 24 24"><path d="M5 21L9 4h6l4 17M7 13h10M8.2 8h7.6M9 4l6 9M15 4l-6 9"/><path class="pyora" d="M12 1.5a2.5 2.5 0 1 1 0 .01"/></svg>`;
function paivitaLoydot() {
  const kerros = $("loytokerros");
  kerros.innerHTML = "";
  if (!lauta || !kivitiedot) return;
  for (const [avain] of kartoitetut) {
    const [r, k] = avain.split(",").map(Number), l = loyto(r, k);
    if (!l?.malmi) continue;
    const el = document.createElement("div");
    el.className = "loyto";
    el.style.left = REUNA + k * RUUTU + "px"; el.style.top = REUNA + r * RUUTU + "px";
    el.style.width = el.style.height = RUUTU + "px";
    el.innerHTML = symboli(l.malmi.id) + (l.koko ? `<b class="koko">${KOKO_NUMERO[l.koko]}</b>` : "");
    el.title = l.malmi.nimi + (l.koko ? ` · ${KOKO_TEKSTI[l.koko]}` : "");
    const kv = peli.kaivokset?.[avain], omistaja = kv && peli.nappulat.find((n) => n.id === kv.omistaja);
    if (kv) el.insertAdjacentHTML("beforeend", `<span class="kaivos" style="background:${omistaja?.vari || "#555"}" title="Kaivos (${omistaja?.nimi || "?"}): +${kv.maara} / vuoro">${KAIVOS_SVG}</span>`);
    kerros.appendChild(el);
  }
}
function loytoHtml(r, k) {
  const l = loyto(r, k);
  if (!l) return "";
  return `<div class="loytotieto"><div>⛏ Malminetsintä: ${symboli(l.malmi.id)}<b>${l.malmi.nimi}</b> <i>(${l.kivi.nimi.toLowerCase()})</i></div>`
    + (l.koko ? `<div>🔩 Koekairaus: <b>${KOKO_TEKSTI[l.koko]}</b></div>` : "") + `</div>`;
}
// Tarkastelutila: kartta ilman metsää, jotta kallioperän arvontaa voi katsoa kokonaan
$("ilmanmetsaa").checked = ilmanMetsaa;
$("ilmanmetsaa").addEventListener("change", (e) => {
  ilmanMetsaa = e.target.checked;
  localStorage.setItem("ilmanMetsaa", ilmanMetsaa ? "1" : "0");
  paivitaMetsa();
});
