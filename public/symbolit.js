// Geologipeli – resurssien ja malmien symbolit.
// Käsin piirretyn lautapelin tyyliin: paksut tummanruskeat ääriviivat, tasaiset lämpimät värit,
// yksi varjosävy ja vaalea kiilto. Kaikki 48×48-ruudukossa, piirretään suoraan SVG:nä.

const SYMBOLI_VIIVA = "#2b1d14";
const SYMBOLIT = {
  // Raha: kaksi kultakolikkoa, etummaisessa €-leima
  raha: `
    <circle cx="33" cy="15" r="10" fill="#d9a538"/>
    <path d="M26 9 a10 10 0 0 1 14 2" stroke="#f7dc8a" stroke-width="2" fill="none"/>
    <circle cx="22" cy="29" r="14.5" fill="#a87423"/>
    <circle cx="21" cy="27" r="14" fill="#f2c14e"/>
    <circle cx="21" cy="27" r="10" fill="none" stroke="#c4922c" stroke-width="2"/>
    <path d="M25.5 21.6 a6.6 6.6 0 1 0 0 10.8" stroke="#8a5d17" stroke-width="2.6" fill="none"/>
    <path d="M14.5 25.6h8M14.5 29h8" stroke="#8a5d17" stroke-width="2.2"/>
    <path d="M11 22 a11 11 0 0 1 6 -6" stroke="#fff3c4" stroke-width="2.4" fill="none"/>`,

  // Kulta: kaksi möhkälettä ja kimallus
  kulta: `
    <path d="M25 20 C23 13 30 9 35 11 C41 11 44 18 40 23 C36 27 27 26 25 20Z" fill="#e5b43a"/>
    <path d="M7 35 C5 28 11 22 17 24 C20 18 29 18 31 24 C37 23 40 29 37 35 C34 41 11 42 7 35Z" fill="#f2c94c"/>
    <path d="M9 36 C16 38 28 39 36 35 C34 40 13 41 9 36Z" fill="#b8862b" stroke="none"/>
    <path d="M13 29 C14 27 16 26 18 27M23 24 C25 23 27 24 28 25" stroke="#fff3c4" stroke-width="2.2" fill="none"/>
    <circle cx="21" cy="32" r="1.4" fill="#b8862b" stroke="none"/>
    <path d="M40 4 l1.4 3.6 3.6 1.4 -3.6 1.4 -1.4 3.6 -1.4 -3.6 -3.6 -1.4 3.6 -1.4z" fill="#fff6d0" stroke-width="1.6"/>`,

  // Nikkeli ja koboltti: vihertävä nikkelikivi, josta kasvaa sinisiä kobolttikiteitä
  nico: `
    <path d="M17 23 L15 10 L19 5 L23 10 L22 23Z" fill="#3f6fc4"/>
    <path d="M19 5 L23 10 L22 23 L19 23Z" fill="#7fa6e6" stroke="none"/>
    <path d="M25 22 L27 13 L31 10 L33 15 L30 23Z" fill="#355fae"/>
    <path d="M5 37 L8 26 L17 21 L31 21 L40 27 L43 37 Q24 44 5 37Z" fill="#a3ad9a"/>
    <path d="M7 36 Q24 42 42 36 L43 37 Q24 44 5 37Z" fill="#7b8673" stroke="none"/>
    <path d="M17 21 L20 30 L31 21M20 30 L14 38M20 30 L33 36" stroke-width="1.6" fill="none" opacity=".55"/>
    <circle cx="12" cy="31" r="1.8" fill="#5fae6c" stroke="none"/><circle cx="27" cy="29" r="2.1" fill="#5fae6c" stroke="none"/>
    <circle cx="36" cy="32" r="1.6" fill="#5fae6c" stroke="none"/>`,

  // Kromi: peilikirkas kuusiomutteri
  cr: `
    <path d="M40 25 L32 11 L16 11 L8 25 L16 39 L32 39Z" fill="#8ea2b8"/>
    <path d="M40 25 L32 11 L16 11 L8 25Z" fill="#dfe8f2" stroke="none"/>
    <path d="M40 25 L32 11 L16 11 L8 25 L16 39 L32 39Z" fill="none"/>
    <circle cx="24" cy="25" r="7" fill="#3a4656"/>
    <path d="M18.5 21 a7 7 0 0 1 9 -2.6" stroke="#8ea2b8" stroke-width="2" fill="none"/>
    <path d="M13 22 L19 13M17 23 L21 17" stroke="#ffffff" stroke-width="2.4"/>
    <path d="M39 6 l1.2 3 3 1.2 -3 1.2 -1.2 3 -1.2 -3 -3 -1.2 3 -1.2z" fill="#ffffff" stroke-width="1.5"/>`,

  // Kupari ja sinkki: puinen kela, jolle on kierretty kuparilankaa
  cuzn: `
    <ellipse cx="22" cy="36" rx="15" ry="5.5" fill="#a8743f"/>
    <path d="M10 13 V35 Q22 41 34 35 V13Z" fill="#d9824a"/>
    <path d="M10 19 Q22 24 34 19M10 24 Q22 29 34 24M10 29 Q22 34 34 29" stroke="#9c4f22" stroke-width="1.6" fill="none"/>
    <path d="M14 16 V33" stroke="#f4b483" stroke-width="2.6" fill="none"/>
    <ellipse cx="22" cy="13" rx="15" ry="5.5" fill="#c48a52"/>
    <ellipse cx="22" cy="13" rx="4" ry="1.6" fill="#5a3a1c"/>
    <path d="M34 23 C41 22 45 28 41 31 C38 33 39 37 44 39" stroke-width="5" fill="none"/>
    <path d="M34 23 C41 22 45 28 41 31 C38 33 39 37 44 39" stroke="#e08b4f" stroke-width="2.4" fill="none"/>`,

  // Litium: vaaleanpunainen kiderypäs kivellä
  li: `
    <path d="M10 38 L8 23 L12 16 L17 21 L18 38Z" fill="#e9889f"/>
    <path d="M30 38 L31 23 L37 17 L41 23 L38 38Z" fill="#e9889f"/>
    <path d="M24 4 L30 14 L28 38 L20 38 L18 14Z" fill="#f4b3c4"/>
    <path d="M24 4 L30 14 L28 38 L24 38Z" fill="#d7718c" stroke="none"/>
    <path d="M24 4 L30 14 L28 38 L20 38 L18 14Z M24 4 V38" fill="none"/>
    <path d="M21 15 L21 27" stroke="#fff0f4" stroke-width="2.2"/>
    <path d="M5 38 Q24 33 43 38 Q41 45 24 45 Q7 45 5 38Z" fill="#8a7f74"/>
    <path d="M42 6 l1.2 3 3 1.2 -3 1.2 -1.2 3 -1.2 -3 -3 -1.2 3 -1.2z" fill="#fff0f4" stroke-width="1.5"/>`,

  // Fosfaatti: lannoitesäkki, josta pilkistää taimi
  fosfaatti: `
    <path d="M24 13 V4" stroke-width="2.4"/>
    <path d="M24 8 C19 2 13 4 14 7 C17 10 22 9 24 8Z" fill="#7bb661"/>
    <path d="M24 6 C28 0 35 2 34 5 C31 8 26 8 24 6Z" fill="#8fca72"/>
    <path d="M13 17 C8 25 7 36 11 41 Q24 46 37 41 C41 36 40 25 35 17Z" fill="#d8b98a"/>
    <path d="M11 41 Q24 46 37 41 C38 39 39 37 39 35 Q24 41 9 35 C9 37 10 39 11 41Z" fill="#b39364" stroke="none"/>
    <path d="M15 17 L12 11 Q24 7 36 11 L33 17Z" fill="#e6cfa6"/>
    <path d="M17 11.5 Q24 9.5 31 11.5 Q24 14 17 11.5Z" fill="#f2e6f7" stroke-width="1.4"/>
    <path d="M13 17 Q24 21 35 17" stroke="#7a4f24" stroke-width="3.4" fill="none"/>
    <circle cx="24" cy="31" r="6.5" fill="#d7a6e8"/>
    <path d="M22 35 V27 H25 a2.4 2.4 0 0 1 0 4.8 H22" stroke-width="2" fill="none"/>`,

  // Rauta ja vanadiini: kolme ruosteista harkkoa pinossa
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

  // Teollisuusmineraalit: kivihuhmar täynnä valkoista jauhetta ja survin
  teoll: `
    <path d="M17 39 L15 44 H33 L31 39Z" fill="#8c847a"/>
    <path d="M7 23 H41 C41 34 33 41 24 41 C15 41 7 34 7 23Z" fill="#b8b0a4"/>
    <path d="M10 31 C13 37 18 40 24 40 C30 40 35 37 38 31 C33 36 15 36 10 31Z" fill="#958c80" stroke="none"/>
    <ellipse cx="24" cy="23" rx="17" ry="4.5" fill="#8c847a"/>
    <path d="M10 23.5 Q24 15 38 23.5 Q24 27 10 23.5Z" fill="#f6f4ee" stroke-width="1.6"/>
    <path d="M20 24 L35 6 Q39 3 42 7 L26 26Z" fill="#ddd4c6"/>
    <path d="M34 8 L37 5.5" stroke="#ffffff" stroke-width="2"/>
    <circle cx="13" cy="15" r="1.4" fill="#f6f4ee" stroke-width="1.2"/><circle cx="9" cy="18" r="1" fill="#f6f4ee" stroke-width="1"/>`,

  // Rakennuskivi: kolme lohkottua kivipaasia pinossa
  kivi: `
    <path d="M3 30 H22 V42 H3Z" fill="#bfae98"/>
    <path d="M3 30 L7 26 H26 L22 30Z" fill="#dccdb6"/>
    <path d="M22 30 L26 26 V38 L22 42Z" fill="#9c8b75"/>
    <path d="M24 30 H43 V42 H24Z" fill="#b3a28b"/>
    <path d="M24 30 L28 26 H45 L43 30Z" fill="#d3c3aa"/>
    <path d="M13 17 H32 V29 H13Z" fill="#c7b7a0"/>
    <path d="M13 17 L17 13 H36 L32 17Z" fill="#e4d7c2"/>
    <path d="M32 17 L36 13 V25 L32 29Z" fill="#9c8b75"/>
    <path d="M7 35 l3 2M15 37 l2 -2M28 34 l3 2M37 36 l2 -2M18 22 l3 2M26 24 l2 -2" stroke-width="1.4" opacity=".6"/>`,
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
// Mobiilissa paneelit avautuvat palkin alle, jotta varat näkyvät aina.
new ResizeObserver(([e]) => document.documentElement.style.setProperty("--ylaosa", `${Math.round(e.target.offsetHeight)}px`))
  .observe(document.getElementById("vasenyla"));
