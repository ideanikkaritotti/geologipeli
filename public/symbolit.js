// Geologipeli – resurssien ja malmien symbolit.
// Käsin piirretyn lautapelin tyyliin: paksut tummanruskeat ääriviivat, tasaiset lämpimät värit,
// yksi varjosävy ja vaalea kiilto. Kaikki 48×48-ruudukossa, piirretään suoraan SVG:nä.

const SYMBOLI_VIIVA = "#2b1d14";
const SYMBOLIT = {
  // Raha: kaksi kultakolikkoa (kulta ja rauta harkkoina, muut raakamalmina käyttäjän toiveesta), etummaisessa €-leima
  raha: `
    <circle cx="33" cy="15" r="10" fill="#d9a538"/>
    <path d="M26 9 a10 10 0 0 1 14 2" stroke="#f7dc8a" stroke-width="2" fill="none"/>
    <circle cx="22" cy="29" r="14.5" fill="#a87423"/>
    <circle cx="21" cy="27" r="14" fill="#f2c14e"/>
    <circle cx="21" cy="27" r="10" fill="none" stroke="#c4922c" stroke-width="2"/>
    <path d="M25.5 21.6 a6.6 6.6 0 1 0 0 10.8" stroke="#8a5d17" stroke-width="2.6" fill="none"/>
    <path d="M14.5 25.6h8M14.5 29h8" stroke="#8a5d17" stroke-width="2.2"/>
    <path d="M11 22 a11 11 0 0 1 6 -6" stroke="#fff3c4" stroke-width="2.4" fill="none"/>`,

  // Kulta: kaksi kultaharkkoa pinossa
  kulta: `
    <path d="M3 41 L7 32 L23 32 L27 41Z" fill="#d9a538"/>
    <path d="M7 32 L10 28 L20 28 L23 32Z" fill="#f7d774"/>
    <path d="M21 41 L25 32 L41 32 L45 41Z" fill="#d9a538"/>
    <path d="M25 32 L28 28 L38 28 L41 32Z" fill="#f7d774"/>
    <path d="M12 28 L16 19 L32 19 L36 28Z" fill="#e5b43a"/>
    <path d="M16 19 L19 15 L29 15 L32 19Z" fill="#fbe39a"/>
    <path d="M9 35.5 H15M27 35.5 H33M18 22.5 H24" stroke="#fff3c4" stroke-width="1.8"/>
    <path d="M40 4 l1.4 3.6 3.6 1.4 -3.6 1.4 -1.4 3.6 -1.4 -3.6 -3.6 -1.4 3.6 -1.4z" fill="#fff6d0" stroke-width="1.6"/>`,

  // Nikkeli ja koboltti: tumma sulfidimalmi, jossa pronssinhohtoista pentlandiittia ja vihreää garnieriittia
  nico: `
    <path d="M4 37 L7 25 L15 17 L27 15 L38 19 L44 30 L41 39 Q22 45 4 37Z" fill="#6f6b5e"/>
    <path d="M6 36 Q22 43 42 37 L41 39 Q22 45 4 37Z" fill="#4e4b41" stroke="none"/>
    <path d="M12 26 L18 20 L27 21 L29 28 L22 33 L13 32Z" fill="#c9a55a"/>
    <path d="M14 26 L18 22 L24 22" stroke="#f1dc9c" stroke-width="2" fill="none"/>
    <path d="M31 22 L37 23 L39 29 L33 30Z" fill="#c9a55a" stroke-width="2"/>
    <circle cx="33" cy="35" r="2.6" fill="#7fc48a" stroke-width="1.6"/><circle cx="9" cy="33" r="1.9" fill="#7fc48a" stroke-width="1.4"/>
    <circle cx="25" cy="37" r="1.5" fill="#e48ab0" stroke-width="1.2"/>`,

  // Kromi: musta kromiittimalmi, metallinen kiilto ja vihreitä kromikiillelaikkuja
  cr: `
    <path d="M6 38 L5 27 L13 17 L25 12 L36 16 L43 27 L40 38 Q23 44 6 38Z" fill="#2f3438"/>
    <path d="M13 17 L25 12 L36 16 L28 23 L17 24Z" fill="#59626b" stroke-width="2"/>
    <path d="M28 23 L36 16 L43 27 L35 30Z" fill="#454c53" stroke-width="2"/>
    <path d="M17 18 L24 15" stroke="#d6e2ec" stroke-width="2.2"/>
    <path d="M10 30 C12 27 16 28 17 31 C16 34 12 34 10 30Z" fill="#4fae72" stroke-width="1.8"/>
    <path d="M27 33 C29 31 33 32 33 34 C32 36 28 36 27 33Z" fill="#4fae72" stroke-width="1.6"/>
    <path d="M38 6 l1.2 3 3 1.2 -3 1.2 -1.2 3 -1.2 -3 -3 -1.2 3 -1.2z" fill="#ffffff" stroke-width="1.5"/>`,

  // Kupari ja sinkki: kivi, jossa kuparinhohtoisia möhkäleitä ja vihreä malakiittikuori
  cuzn: `
    <path d="M5 36 L9 23 L19 15 L32 16 L41 24 L43 36 Q24 44 5 36Z" fill="#7a7068"/>
    <path d="M7 35 Q24 42 42 35 L43 36 Q24 44 5 36Z" fill="#5a524b" stroke="none"/>
    <path d="M9 23 L19 15 L27 16 C24 20 20 21 16 25 C13 27 11 27 9 23Z" fill="#5fb07a"/>
    <path d="M11 22 C14 20 16 19 19 17" stroke="#a6e0b8" stroke-width="1.8" fill="none"/>
    <path d="M16 30 C17 26 22 24 25 27 C28 25 32 27 31 31 C30 35 19 36 16 30Z" fill="#d9824a"/>
    <path d="M19 29 C20 27 22 27 23 28" stroke="#f6c39a" stroke-width="2" fill="none"/>
    <path d="M33 22 C35 20 38 22 37 25 C36 27 33 26 33 22Z" fill="#d9824a" stroke-width="1.8"/>
    <circle cx="36" cy="32" r="1.6" fill="#3a62b8" stroke-width="1.2"/>`,

  // Litium: vaaleanpunaiset spodumeenikiteet pegmatiittikivessä
  li: `
    <path d="M12 34 L9 20 L13 13 L18 19 L19 34Z" fill="#e9889f"/>
    <path d="M24 33 L23 9 L28 4 L32 9 L31 33Z" fill="#f4b3c4"/>
    <path d="M28 4 L32 9 L31 33 L28 33Z" fill="#d7718c" stroke="none"/>
    <path d="M24 33 L23 9 L28 4 L32 9 L31 33Z M28 4 V33" fill="none"/>
    <path d="M33 34 L35 21 L40 18 L42 23 L39 34Z" fill="#e9889f"/>
    <path d="M25.5 12 V22" stroke="#fff0f4" stroke-width="2"/>
    <path d="M4 38 L7 31 Q24 27 42 31 L44 38 Q24 46 4 38Z" fill="#d9d2c6"/>
    <circle cx="13" cy="38" r="1.4" fill="#4a443c" stroke="none"/><circle cx="31" cy="40" r="1.4" fill="#4a443c" stroke="none"/>
    <circle cx="22" cy="36" r="1.1" fill="#4a443c" stroke="none"/>`,

  // Fosfaatti: vaalea karbonatiittikivi, jossa kuusikulmaisia apatiittikiteitä
  fosfaatti: `
    <path d="M5 35 L8 22 L18 14 L31 14 L41 21 L43 34 Q24 44 5 35Z" fill="#ddd6c8"/>
    <path d="M7 34 Q24 41 42 33 L43 34 Q24 44 5 35Z" fill="#b9b09f" stroke="none"/>
    <path d="M13 27 L14 21 L20 19 L24 23 L23 29 L17 31Z" fill="#c58fdb"/>
    <path d="M14 21 L20 19 L24 23 L18 25Z" fill="#e6c5f2" stroke-width="1.6"/>
    <path d="M27 21 L33 18 L39 22 L39 27 L33 30 L27 26Z" fill="#b57ccc"/>
    <path d="M27 21 L33 18 L39 22 L33 25Z" fill="#dcb5ec" stroke-width="1.6"/>
    <path d="M22 34 L26 32 L30 34 L30 37 L26 39 L22 37Z" fill="#c58fdb" stroke-width="1.8"/>
    <circle cx="10" cy="32" r="1.2" fill="#8a8170" stroke="none"/><circle cx="36" cy="33" r="1.2" fill="#8a8170" stroke="none"/>`,

  // Rauta ja vanadiini: kolme ruosteista rautaharkkoa pinossa
  fev: `
    <path d="M3 42 L6 32 L24 32 L27 42Z" fill="#a8634b"/>
    <path d="M6 32 L9 27 L21 27 L24 32Z" fill="#cf8f74"/>
    <path d="M21 42 L24 32 L42 32 L45 42Z" fill="#a8634b"/>
    <path d="M24 32 L27 27 L39 27 L42 32Z" fill="#cf8f74"/>
    <path d="M12 27 L15 17 L33 17 L36 27Z" fill="#b5735a"/>
    <path d="M15 17 L18 12 L30 12 L33 17Z" fill="#d9a08a"/>
    <circle cx="11" cy="38" r="1.5" fill="#6e3424" stroke="none"/><circle cx="36" cy="37" r="1.8" fill="#6e3424" stroke="none"/>
    <circle cx="28" cy="23" r="1.4" fill="#6e3424" stroke="none"/>
    <path d="M10 35 H16M19 20.5 H25" stroke="#e9b9a4" stroke-width="1.8"/>
    <path d="M38 20 q2.4 -3.5 4.8 0 q-2.4 3 -4.8 0z" fill="#7d6bb8" stroke-width="1.4"/>`,

  // Teollisuusmineraalit: valkoinen talkkikivi, jossa vihreitä serpentiinisuonia
  teoll: `
    <path d="M6 38 L5 27 L13 17 L25 12 L36 16 L43 27 L40 38 Q23 44 6 38Z" fill="#e9e5da"/>
    <path d="M13 17 L25 12 L36 16 L28 23 L17 24Z" fill="#fbfaf6" stroke-width="2"/>
    <path d="M28 23 L36 16 L43 27 L35 30Z" fill="#d6d0c2" stroke-width="2"/>
    <path d="M8 38 Q23 43 39 37 L40 38 Q23 44 6 38Z" fill="#bdb6a6" stroke="none"/>
    <path d="M8 31 C13 28 16 33 21 30 C25 28 27 32 31 31" stroke="#5f9a63" stroke-width="2.6" fill="none"/>
    <path d="M8 31 C13 28 16 33 21 30 C25 28 27 32 31 31" stroke="#a9d6a2" stroke-width="1.2" fill="none"/>
    <path d="M17 18 L24 15" stroke="#ffffff" stroke-width="2.2"/>
    <circle cx="36" cy="34" r="1.3" fill="#a9a293" stroke="none"/><circle cx="15" cy="35" r="1.1" fill="#a9a293" stroke="none"/>`,

  // Rakennuskivi: rapakivilohkare, jossa pyöreitä maasälpärakeita
  kivi: `
    <path d="M4 37 C2 28 8 18 18 15 C28 12 40 16 43 26 C45 33 43 38 40 40 Q22 45 4 37Z" fill="#c99a82"/>
    <path d="M6 37 Q22 43 41 39 L40 40 Q22 45 4 37Z" fill="#a07562" stroke="none"/>
    <circle cx="14" cy="28" r="4.2" fill="#e3ad7c" stroke-width="1.8"/><circle cx="14" cy="28" r="2" fill="#f4d3b0" stroke="none"/>
    <circle cx="29" cy="22" r="3.6" fill="#e3ad7c" stroke-width="1.8"/><circle cx="29" cy="22" r="1.7" fill="#f4d3b0" stroke="none"/>
    <circle cx="33" cy="33" r="3" fill="#e3ad7c" stroke-width="1.6"/>
    <circle cx="21" cy="35" r="1.3" fill="#2b1d14" stroke="none"/><circle cx="22" cy="24" r="1.1" fill="#2b1d14" stroke="none"/>
    <circle cx="38" cy="26" r="1.1" fill="#2b1d14" stroke="none"/><circle cx="9" cy="34" r="1" fill="#2b1d14" stroke="none"/>
    <path d="M14 18 C18 16 22 15 25 15" stroke="#ecc9b4" stroke-width="2" fill="none"/>`,
};

const RESURSSINIMET = {
  raha: "Raha", kulta: "Kulta", nico: "Nikkeli ja koboltti", cr: "Kromi", cuzn: "Kupari ja sinkki",
  li: "Litium", fosfaatti: "Fosfaatti", fev: "Rauta ja vanadiini", teoll: "Teollisuusmineraalit", kivi: "Rakennuskivi",
};

// Palauttaa symbolin SVG-merkkijonona. luokka lisätään <svg>-elementtiin (koko CSS:llä).
function symboli(id, luokka = "symboli") {
  const sisalto = SYMBOLIT[id];
  if (!sisalto) return "";
  return `<svg class="${luokka}" viewBox="0 0 48 48" aria-hidden="true"><g stroke="${SYMBOLI_VIIVA}" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round">${sisalto}</g></svg>`;
}

// --- Resurssipalkki vasemmassa ylänurkassa ---
const RESURSSIJARJESTYS = ["raha", "kulta", "nico", "cr", "cuzn", "li", "fosfaatti", "fev", "teoll", "kivi"];
const varat = Object.fromEntries(RESURSSIJARJESTYS.map((id) => [id, 0]));
const muotoileMaara = (id, n) => (id === "raha" ? `${Math.round(n).toLocaleString("fi-FI")} €` : Math.round(n).toLocaleString("fi-FI"));

function rakennaResurssipalkki() {
  const palkki = document.getElementById("resurssipalkki");
  palkki.innerHTML = RESURSSIJARJESTYS.map((id) =>
    `<div class="resurssi${id === "raha" ? " raha" : ""}" data-id="${id}" title="${RESURSSINIMET[id]}">${symboli(id)}<b>${muotoileMaara(id, varat[id])}</b></div>`).join("");
}

// Päivittää palkin. Muuttuneet luvut välähtävät (vihreä nousu, punainen lasku).
function asetaVarat(uudet) {
  for (const id of RESURSSIJARJESTYS) {
    if (uudet[id] === undefined) continue;
    const vanha = varat[id], uusi = Number(uudet[id]) || 0;
    varat[id] = uusi;
    const el = document.querySelector(`#resurssipalkki .resurssi[data-id="${id}"]`);
    if (!el) continue;
    el.querySelector("b").textContent = muotoileMaara(id, uusi);
    el.classList.toggle("tyhja", uusi === 0 && id !== "raha");
    if (uusi !== vanha) {
      el.classList.remove("nousi", "laski"); void el.offsetWidth;
      el.classList.add(uusi > vanha ? "nousi" : "laski");
    }
  }
}

rakennaResurssipalkki();
asetaVarat(varat);
// Mobiilissa paneelit avautuvat pystypalkin oikealle puolelle, jotta varat näkyvät aina.
new ResizeObserver(([e]) => document.documentElement.style.setProperty("--vasenleveys", `${Math.round(e.target.offsetWidth)}px`))
  .observe(document.getElementById("resurssipalkki"));
