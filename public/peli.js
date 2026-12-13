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
  ws.onopen = () => { $("tila").textContent = "Yhdistetty"; ws.send(JSON.stringify({ tyyppi: "liity", nimi, hahmo })); };
  ws.onclose = () => {
    $("tila").textContent = "Yhteys katkesi, yhdistetään uudelleen…";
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
    nakyma.z = Math.min(r.width / kuva.naturalWidth, r.height / kuva.naturalHeight);
    nakyma.x = (r.width - kuva.naturalWidth * nakyma.z) / 2;
    nakyma.y = (r.height - kuva.naturalHeight * nakyma.z) / 2;
    paivitaNakyma();
  };
  kuva.complete ? tee() : kuva.addEventListener("load", tee, { once: true });
}

ikkuna.addEventListener("wheel", (e) => {
  e.preventDefault();
  const r = ikkuna.getBoundingClientRect();
  const mx = e.clientX - r.left, my = e.clientY - r.top;
  const k = Math.exp(-e.deltaY * 0.0015);
  const uusiZ = Math.min(4, Math.max(0.2, nakyma.z * k));
  nakyma.x = mx - (mx - nakyma.x) * (uusiZ / nakyma.z);
  nakyma.y = my - (my - nakyma.y) * (uusiZ / nakyma.z);
  nakyma.z = uusiZ;
  paivitaNakyma();
}, { passive: false });

let raahaus = null;
ikkuna.addEventListener("pointerdown", (e) => {
  raahaus = { sx: e.clientX, sy: e.clientY, x: nakyma.x, y: nakyma.y, liikkui: false };
  ikkuna.setPointerCapture(e.pointerId);
});
ikkuna.addEventListener("pointermove", (e) => {
  if (!raahaus) return;
  const dx = e.clientX - raahaus.sx, dy = e.clientY - raahaus.sy;
  if (Math.abs(dx) + Math.abs(dy) > 5) raahaus.liikkui = true;
  if (raahaus.liikkui) { nakyma.x = raahaus.x + dx; nakyma.y = raahaus.y + dy; paivitaNakyma(); }
});
ikkuna.addEventListener("pointerup", (e) => {
  if (raahaus && !raahaus.liikkui && ws?.readyState === 1) {
    const r = ikkuna.getBoundingClientRect();
    const x = (e.clientX - r.left - nakyma.x) / nakyma.z / kuva.naturalWidth;
    const y = (e.clientY - r.top - nakyma.y) / nakyma.z / kuva.naturalHeight;
    if (x >= 0 && x <= 1 && y >= 0 && y <= 1) ws.send(JSON.stringify({ tyyppi: "liiku", x, y }));
  }
  raahaus = null;
});
window.addEventListener("resize", () => { if (!$("peli").hidden) sovitaKartta(); });

if (!NAYTA_ALOITUS) {
  // Suoraan peliin: tallennettu tai satunnainen nimi ja hahmo, huone URL:n #-osasta tai "aula".
  const nimi = localStorage.getItem("nimi") || `Geologi-${Math.floor(100 + Math.random() * 900)}`;
  const hahmo = localStorage.getItem("hahmo") || HAHMOT[Math.floor(Math.random() * HAHMOT.length)].id;
  const huone = (location.hash.slice(1).toLowerCase().match(/^[a-z0-9_-]{1,32}$/) || ["aula"])[0];
  aloitaPeli(nimi, hahmo, huone);
}
