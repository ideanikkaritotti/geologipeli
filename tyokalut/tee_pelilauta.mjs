// Tekee pelisääntöjen tarvitseman tiiviin lauta-aineiston: public/pelilauta.json
// Käyttö: node tyokalut/tee_pelilauta.mjs
// Palvelin (src/index.js) ja selain käyttävät samaa tiedostoa, joten kaupunkien ja kraatterien
// ruudut ovat molemmissa samat. Sijoittelu on sama kuin public/lauta.js:ssä.
import { readFileSync, writeFileSync } from "node:fs";

const lue = (f) => JSON.parse(readFileSync(new URL(`../public/${f}`, import.meta.url)));
const kartta = lue("kartta.json"), kivet = lue("kivitiedot.json");
const kraatterit = lue("kraatterit.json"), puistot = lue("kansallispuistot.json");
const p = kartta.pieni;

// Kraatterit omiin ruutuihinsa (suurin ensin), törmäyksessä lähin vapaa naapuri
const varattu = new Set();
for (const kr of [...kraatterit].sort((a, b) => b.lapimitta - a.lapimitta)) {
  let paras = null;
  for (let dr = -1; dr <= 1; dr++) for (let dk = -1; dk <= 1; dk++) {
    const r = Math.floor(kr.y / p) + dr, k = Math.floor(kr.x / p) + dk;
    if (varattu.has(`${r},${k}`)) continue;
    const d = Math.hypot((k + 0.5) * p - kr.x, (r + 0.5) * p - kr.y) + (dr || dk ? 1000 : 0);
    if (!paras || d < paras.d) paras = { r, k, d };
  }
  kr.r = paras.r; kr.k = paras.k; varattu.add(`${paras.r},${paras.k}`);
}
// Kaupungit lähimpään vapaaseen maaruutuun
for (const kp of kartta.kaupungit) {
  let paras = null;
  for (let dr = -2; dr <= 2; dr++) for (let dk = -2; dk <= 2; dk++) {
    const r = Math.floor(kp.y / p) + dr, k = Math.floor(kp.x / p) + dk;
    if (varattu.has(`${r},${k}`) || !kartta.ruudut[r] || kartta.ruudut[r][k] === "." || kartta.ruudut[r][k] === undefined) continue;
    const d = Math.hypot((k + 0.5) * p - kp.x, (r + 0.5) * p - kp.y);
    if (!paras || d < paras.d) paras = { r, k, d };
  }
  kp.r = paras.r; kp.k = paras.k; varattu.add(`${paras.r},${paras.k}`);
}

// Rautatieyhteydet (yksinkertaistettu todellisesta rataverkosta). Sodankylään ja Maarianhaminaan ei kulje junaa.
const RADAT = [
  ["Helsinki", "Hämeenlinna"], ["Hämeenlinna", "Tampere"], ["Helsinki", "Turku"], ["Turku", "Tampere"],
  ["Helsinki", "Lahti"], ["Lahti", "Kouvola"], ["Kouvola", "Lappeenranta"], ["Lappeenranta", "Savonlinna"],
  ["Lappeenranta", "Joensuu"], ["Kouvola", "Mikkeli"], ["Mikkeli", "Kuopio"], ["Joensuu", "Kuopio"],
  ["Tampere", "Pori"], ["Tampere", "Jyväskylä"], ["Jyväskylä", "Kuopio"], ["Tampere", "Vaasa"],
  ["Vaasa", "Kokkola"], ["Kokkola", "Oulu"], ["Kuopio", "Oulu"], ["Oulu", "Kemi"],
  ["Kemi", "Rovaniemi"], ["Rovaniemi", "Kemijärvi"],
];
const nimet = new Set(kartta.kaupungit.map((k) => k.nimi));
for (const [a, b] of RADAT) if (!nimet.has(a) || !nimet.has(b)) throw new Error(`Tuntematon kaupunki radalla ${a}–${b}`);

// Kivilaji -> malmi (sama kuin public/peli.js KIVILAJIN_MALMI)
const KIVILAJIN_MALMI = {
  "Metabasaltti, vihreäkivi ja amfiboliitti": "kulta", "Kiilleliuske, fylliitti ja gneissi": "cuzn",
  "Gabro, anortosiitti ja peridotiitti": "nico", "Serpentiniitti ja vuolukivi": "teoll",
  "Peridotiitti-gabro-kerrosintruusio": "cr", "Diabaasi ja gabro": "fev", "Karbonatiittikompleksi": "fosfaatti",
  "Graniitti": "li", "Rapakivigraniitti ja kvartsiporfyyri": "kivi", "Kvartsiitti": "teoll",
  "Pohjagneissi ja granuliitti": "kivi", "Granodioriitti ja kvartsidioriitti": "kivi",
  "Kaledonidien kivilajit": "cuzn", "Jotuninen savi- ja hiekkakivi": "kivi",
};
// Taso kuten ruututiedossa: ≥ 50 % runsaasti (3), ≥ 20 % kohtalaisesti (2), ≥ 5 % vähän (1)
const potentiaali = {};
for (const [avain, osat] of Object.entries(kivet.ruudut)) {
  const summa = {};
  for (const [i, pros] of osat) { const m = KIVILAJIN_MALMI[kivet.yksikot[i].nimi]; if (m) summa[m] = (summa[m] || 0) + pros; }
  const t = {};
  for (const [m, s] of Object.entries(summa)) { const taso = s >= 50 ? 3 : s >= 20 ? 2 : s >= 5 ? 1 : 0; if (taso) t[m] = taso; }
  if (Object.keys(t).length) potentiaali[avain] = t;
}

const puistoruudut = {};
for (const pu of puistot) for (const [r, k] of pu.ruudut) puistoruudut[`${r},${k}`] = pu.nimi;

const ulos = {
  rivit: kartta.rivit, sarakkeet: kartta.sarakkeet, iso: kartta.iso,
  ruudut: kartta.ruudut,
  kaupungit: kartta.kaupungit.map((k) => ({ nimi: k.nimi, r: k.r, k: k.k })),
  radat: RADAT,
  kraatterit: kraatterit.map((k) => ({ nimi: k.nimi, r: k.r, k: k.k })),
  puistot: puistoruudut,
  potentiaali,
};
writeFileSync(new URL("../public/pelilauta.json", import.meta.url), JSON.stringify(ulos));
console.log("pelilauta.json:", ulos.kaupungit.length, "kaupunkia,", Object.keys(potentiaali).length, "ruutua, ", Object.keys(puistoruudut).length, "puistoruutua");
