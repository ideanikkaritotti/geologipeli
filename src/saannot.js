// Geologipelin säännöt: vuorot, liikkuminen ja toiminnot.
// Kaikki päätökset tehdään palvelimella; selain vain näyttää tilan ja lähettää pyyntöjä.
//
// Vuoden kulku:
//   1. Liikkuminen: jokainen pelaaja siirtyy kerran (kävely 1 ruutu ilmaiseksi, auto 2 ruutua 10 kolikolla,
//      juna kaupungista rataverkon toiseen kaupunkiin 50, lento kaupungista mihin tahansa kaupunkiin 200)
//   2. Toiminnot: kun kaikki ovat liikkuneet, jokainen tekee omassa ruudussaan TOIMINTOJA_VUODESSA toimintoa
//   3. Vuodenvaihde: kun kaikki ovat valmiita, pörssi (Galtonin lauta), kaivosten tuotto, luvat ja puistot
import LAUTA from "../public/pelilauta.json";

export const MALMI_IDT = ["kulta", "nico", "cr", "cuzn", "li", "fosfaatti", "fev", "teoll", "kivi"];
export const MALMIN_NIMI = { kulta: "kulta", nico: "nikkeli-koboltti", cr: "kromi", cuzn: "kupari-sinkki", li: "litium", fosfaatti: "fosfaatti", fev: "rauta-vanadiini", teoll: "teollisuusmineraalit", kivi: "rakennuskivi" };

export const HINNAT = {
  auto: 10, juna: 50, lento: 200, kairaus: 100, puisto: 100, lupa: 200, kaivos: 500,
};
export const ALKURAHAT = 1000;
export const ALKUSUOSIO = 10;
export const KAIRAUS_KAUPUNGISSA_SUOSIO = -2; // kairaus kaupungissa suututtaa asukkaat
export const SUOSIO_MIN = -5, SUOSIO_MAX = 10; // suosiorata laudalla
export const TOIMINTOJA_VUODESSA = 2;
export const LUVAN_KESTO = 2;   // vuotta
export const PUISTON_KESTO = 1; // vuotta
export const PAKOTUS_MS = 60000; // näin kauan odotettuaan kuka tahansa voi siirtää pelin eteenpäin

const avain = (r, k) => `${r},${k}`;
const KAUPUNKI = new Map(LAUTA.kaupungit.map((c) => [avain(c.r, c.k), c]));
const KRAATTERI = new Map(LAUTA.kraatterit.map((c) => [avain(c.r, c.k), c]));

// Rataverkon yhtenäiset osat: juna kulkee mistä tahansa kaupungista mihin tahansa samassa verkossa
const RATAOSA = new Map();
{
  const naapurit = new Map();
  for (const [a, b] of LAUTA.radat) {
    if (!naapurit.has(a)) naapurit.set(a, []); if (!naapurit.has(b)) naapurit.set(b, []);
    naapurit.get(a).push(b); naapurit.get(b).push(a);
  }
  let n = 0;
  for (const nimi of naapurit.keys()) {
    if (RATAOSA.has(nimi)) continue;
    const jono = [nimi]; RATAOSA.set(nimi, n);
    while (jono.length) for (const x of naapurit.get(jono.pop())) if (!RATAOSA.has(x)) { RATAOSA.set(x, n); jono.push(x); }
    n++;
  }
}
export const kaupunkiRuudussa = (r, k) => KAUPUNKI.get(avain(r, k)) || null;
export const onMaata = (r, k) => LAUTA.ruudut[r] !== undefined && LAUTA.ruudut[r][k] !== undefined && LAUTA.ruudut[r][k] !== ".";
export const junaYhteys = (a, b) => a !== b && RATAOSA.has(a) && RATAOSA.get(a) === RATAOSA.get(b);
const etaisyys = (a, b) => Math.max(Math.abs(a.r - b.r), Math.abs(a.k - b.k));

// --- Satunnaisuus: huoneen siemen + ruutu ratkaisee piilotetut esiintymät (samat koko pelin ajan) ---
function satunnainen(...osat) {
  let h = 2166136261;
  for (const ch of osat.join("|")) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); h ^= h >>> 15; h = Math.imul(h, 2246822507); h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
const rajaa = (x, a, b) => Math.max(a, Math.min(b, x));

// Ruudun todelliset malmit {malmi: pitoisuus 1–3}. Kivilajit kertovat, mitä voi olla (potentiaali),
// mutta vasta kairaus kertoo, mitä oikeasti on. Kraatterista voi löytyä mitä tahansa malmia.
export function esiintymat(peli, r, k) {
  const pot = LAUTA.potentiaali[avain(r, k)] || {}, tulos = {};
  const TODENNAKOISYYS = [0, 0.35, 0.6, 0.85];
  for (const [m, taso] of Object.entries(pot)) {
    if (satunnainen(peli.siemen, r, k, m, "on") >= TODENNAKOISYYS[taso]) continue;
    const x = satunnainen(peli.siemen, r, k, m, "taso");
    tulos[m] = rajaa(taso + (x < 0.25 ? -1 : x > 0.75 ? 1 : 0), 1, 3);
  }
  if (KRAATTERI.has(avain(r, k))) {
    for (const m of MALMI_IDT) if (satunnainen(peli.siemen, r, k, m, "kraatteri") < 0.25)
      tulos[m] = Math.max(tulos[m] || 0, 1 + Math.floor(satunnainen(peli.siemen, r, k, m, "kt") * 3));
    if (!Object.keys(tulos).length) tulos[MALMI_IDT[Math.floor(satunnainen(peli.siemen, r, k, "jokin") * MALMI_IDT.length)]] = 2;
  }
  return tulos;
}

// --- Pelin tila ---
export function uusiPeli() {
  return {
    siemen: crypto.randomUUID(), vaihe: "liike", vaiheAlku: Date.now(),
    pelaajat: {},      // salainen avain -> pelaaja
    luvat: [],         // {r, k, omistaja, haettu, valmistuu, myonnetty}
    kaivokset: [],     // {r, k, omistaja, perustettu}
    kairaukset: [],    // {r, k, omistaja}
    puistot: [],       // pelaajien perustamat {r, k, omistaja, nimi, perustettu, valmistuu}
  };
}

const VARIT = ["#e6194b", "#3cb44b", "#4363d8", "#f58231", "#911eb4", "#42d4f4", "#f032e6", "#9a6324", "#000075", "#808000"];
export function uusiPelaaja(peli, nimi, hahmo) {
  const n = Object.keys(peli.pelaajat).length;
  const radalliset = LAUTA.kaupungit.filter((c) => RATAOSA.has(c.nimi));
  const alku = radalliset[Math.floor(Math.random() * radalliset.length)];
  return {
    id: crypto.randomUUID().slice(0, 8), nimi, hahmo, vari: VARIT[n % VARIT.length],
    r: alku.r, k: alku.k, rahat: ALKURAHAT, suosio: ALKUSUOSIO, varasto: {}, tiedot: {},
    liikkunut: peli.vaihe !== "liike", toimintoja: peli.vaihe === "toiminta" ? TOIMINTOJA_VUODESSA : 0, valmis: false,
  };
}

// Genetiivi kansallispuiston nimeen: "Maijan", "Pekan"… (konsonanttiloppuisiin -in, numeroihin :n)
function genetiivi(nimi) {
  if (/[0-9]$/.test(nimi)) return nimi + ":n";
  if (/[aeiouyäöå]$/i.test(nimi)) return nimi + "n";
  return nimi + "in";
}

// Mitä ruutu on tämän pelaajan kannalta
export function ruudunLaji(peli, r, k, pelaaja, vuosi) {
  const a = avain(r, k);
  if (LAUTA.puistot[a]) return { laji: "puisto", nimi: LAUTA.puistot[a] };
  const pu = peli.puistot.find((p) => p.r === r && p.k === k);
  if (pu && vuosi >= pu.valmistuu) return { laji: "puisto", nimi: pu.nimi };
  if (pu && pu.omistaja !== pelaaja?.id) return { laji: "varattu", nimi: pu.nimi };
  if (KAUPUNKI.has(a)) return { laji: "kaupunki", nimi: KAUPUNKI.get(a).nimi, kraatteri: KRAATTERI.get(a)?.nimi };
  return { laji: "tavallinen", kraatteri: KRAATTERI.get(a)?.nimi, oma_puisto: !!pu };
}

const virhe = (teksti) => ({ virhe: teksti });

// --- Liikkuminen (vaihe "liike") ---
export function siirry(peli, p, viesti) {
  if (peli.vaihe !== "liike") return virhe("Nyt ei ole liikkumisvaihe.");
  if (p.liikkunut) return virhe("Olet jo liikkunut tänä vuonna.");
  const tapa = viesti.tapa, r = Math.floor(viesti.r), k = Math.floor(viesti.k);
  if (tapa === "pysy") { p.liikkunut = true; return { teksti: null }; }
  if (!onMaata(r, k)) return virhe("Sinne ei pääse.");
  const kohde = { r, k }, matka = etaisyys(p, kohde);
  if (tapa === "kavele") {
    if (matka !== 1) return virhe("Kävellen pääset vain viereiseen ruutuun.");
  } else if (tapa === "auto") {
    if (matka < 1 || matka > 2) return virhe("Autolla pääset enintään 2 ruutua.");
    if (p.rahat < HINNAT.auto) return virhe("Rahat eivät riitä autoon.");
    p.rahat -= HINNAT.auto;
  } else if (tapa === "juna" || tapa === "lento") {
    const tulos = matkusta(p, tapa, r, k);
    if (tulos.virhe) return tulos;
  } else return virhe("Tuntematon liikkumistapa.");
  p.r = r; p.k = k; p.liikkunut = true;
  return { teksti: null };
}

function matkusta(p, tapa, r, k) {
  const mista = kaupunkiRuudussa(p.r, p.k), minne = kaupunkiRuudussa(r, k);
  if (!mista) return virhe("Junaan ja lentokoneeseen pääsee vain kaupungista.");
  if (!minne || minne === mista) return virhe("Valitse toinen kaupunki.");
  if (tapa === "juna" && !junaYhteys(mista.nimi, minne.nimi)) return virhe(`${mista.nimi} – ${minne.nimi}: ei junayhteyttä.`);
  if (p.rahat < HINNAT[tapa]) return virhe("Rahat eivät riitä.");
  p.rahat -= HINNAT[tapa];
  p.r = r; p.k = k;
  return { teksti: `${p.nimi} ${tapa === "juna" ? "matkusti junalla" : "lensi"}: ${mista.nimi} → ${minne.nimi}` };
}

// --- Toiminnot (vaihe "toiminta") ---
const ARVIOSANAT = ["ei merkkejä", "heikkoja merkkejä", "selviä merkkejä", "vahvoja merkkejä"];
export function toiminto(peli, p, viesti, vuosi, hinnat) {
  if (peli.vaihe !== "toiminta") return virhe("Toimintoja voi tehdä, kun kaikki ovat liikkuneet.");
  if (p.toimintoja <= 0 || p.valmis) return virhe("Toimintosi tältä vuodelta on käytetty.");
  const { r, k } = p, a = avain(r, k), ruutu = ruudunLaji(peli, r, k, p, vuosi);
  if (ruutu.laji === "puisto") return virhe(`${ruutu.nimi}: kansallispuistossa ei saa tehdä mitään.`);
  if (ruutu.laji === "varattu") return virhe(`${ruutu.nimi} on perusteilla: täällä ei voi tehdä mitään.`);
  let tulos;
  switch (viesti.laji) {
    case "etsi": {
      const todelliset = esiintymat(peli, r, k), pot = LAUTA.potentiaali[a] || {}, arvio = {};
      for (const m of new Set([...Object.keys(pot), ...Object.keys(todelliset)])) {
        const x = satunnainen(peli.siemen, p.id, r, k, m, "arvio");
        arvio[m] = rajaa((todelliset[m] || 0) + (x < 0.25 ? -1 : x > 0.75 ? 1 : 0), 0, 3);
      }
      if (p.tiedot[a]?.laji !== "tarkka") p.tiedot[a] = { laji: "arvio", malmit: arvio, vuosi };
      const loydot = Object.entries(arvio).filter(([, v]) => v > 0).sort((x, y) => y[1] - x[1]);
      tulos = { teksti: `${p.nimi} etsi malmeja${ruutu.kraatteri ? " kraatterista" : ""}.`,
        oma: loydot.length ? "Etsinnän arvio: " + loydot.map(([m, v]) => `${MALMIN_NIMI[m]} – ${ARVIOSANAT[v]}`).join(", ") : "Etsintä ei löytänyt merkkejä malmeista." };
      break;
    }
    case "kairaa": {
      if (p.rahat < HINNAT.kairaus) return virhe("Kairaus maksaa 100 kolikkoa.");
      p.rahat -= HINNAT.kairaus;
      const todelliset = esiintymat(peli, r, k), pot = LAUTA.potentiaali[a] || {}, tarkka = {};
      for (const m of new Set([...Object.keys(pot), ...Object.keys(todelliset)])) tarkka[m] = todelliset[m] || 0;
      p.tiedot[a] = { laji: "tarkka", malmit: tarkka, vuosi };
      if (!peli.kairaukset.some((x) => x.r === r && x.k === k && x.omistaja === p.id)) peli.kairaukset.push({ r, k, omistaja: p.id });
      let lisa = "";
      if (ruutu.laji === "kaupunki") { p.suosio = Math.max(SUOSIO_MIN, Math.min(SUOSIO_MAX, p.suosio + KAIRAUS_KAUPUNGISSA_SUOSIO)); lisa = ` Asukkaat suuttuivat (${KAIRAUS_KAUPUNGISSA_SUOSIO} suosiota).`; }
      const loydot = Object.entries(tarkka).filter(([, v]) => v > 0).sort((x, y) => y[1] - x[1]);
      tulos = { teksti: `${p.nimi} kairasi${ruutu.laji === "kaupunki" ? " keskellä kaupunkia: " + ruutu.nimi : ""}.`,
        oma: (loydot.length ? "Kairaus: " + loydot.map(([m, v]) => `${MALMIN_NIMI[m]} ${"●".repeat(v)}`).join(", ") : "Kairaus: ei malmia.") + lisa };
      break;
    }
    case "myy": {
      if (ruutu.laji !== "kaupunki") return virhe("Malmeja voi myydä vain kaupungissa.");
      let summa = 0, maara = 0;
      for (const [m, n] of Object.entries(p.varasto)) { summa += n * (hinnat[m] || 0); maara += n; }
      if (!maara) return virhe("Varastosi on tyhjä.");
      p.rahat += summa; p.varasto = {};
      tulos = { teksti: `${p.nimi} myi ${maara} erää malmia: ${ruutu.nimi}, ${summa} kolikkoa.` };
      break;
    }
    case "juna": case "lento": {
      tulos = matkusta(p, viesti.laji, Math.floor(viesti.r), Math.floor(viesti.k));
      if (tulos.virhe) return tulos;
      break;
    }
    case "vaikuta": {
      if (ruutu.laji !== "tavallinen" || ruutu.oma_puisto) return virhe("Kansallispuiston voi perustaa vain tavalliseen ruutuun.");
      if (peli.kaivokset.some((x) => x.r === r && x.k === k)) return virhe("Ruudussa on jo kaivos.");
      if (p.rahat < HINNAT.puisto) return virhe("Kansallispuisto maksaa 100 kolikkoa.");
      p.rahat -= HINNAT.puisto;
      const nimi = `${genetiivi(p.nimi)} kansallispuisto`;
      peli.puistot.push({ r, k, omistaja: p.id, nimi, perustettu: vuosi, valmistuu: vuosi + PUISTON_KESTO });
      const perutut = peli.luvat.filter((l) => l.r === r && l.k === k);
      peli.luvat = peli.luvat.filter((l) => !(l.r === r && l.k === k));
      tulos = { teksti: `${p.nimi} ehdotti kansallispuistoa: ${nimi} perustetaan vuonna ${vuosi + PUISTON_KESTO}.`
        + (perutut.length ? " Ruudun kaivoslupa peruttiin." : "") };
      break;
    }
    case "lupa": {
      if (peli.luvat.some((l) => l.r === r && l.k === k)) return virhe("Tähän ruutuun on jo haettu kaivoslupaa.");
      if (peli.kaivokset.some((x) => x.r === r && x.k === k)) return virhe("Ruudussa on jo kaivos.");
      if (p.rahat < HINNAT.lupa) return virhe("Kaivoslupa maksaa 200 kolikkoa.");
      p.rahat -= HINNAT.lupa;
      peli.luvat.push({ r, k, omistaja: p.id, haettu: vuosi, valmistuu: vuosi + LUVAN_KESTO, myonnetty: false });
      tulos = { teksti: `${p.nimi} haki kaivoslupaa. Päätös vuonna ${vuosi + LUVAN_KESTO}.` };
      break;
    }
    case "kaivos": {
      const lupa = peli.luvat.find((l) => l.r === r && l.k === k && l.omistaja === p.id && l.myonnetty);
      if (!lupa) return virhe("Kaivos tarvitsee myönnetyn kaivosluvan tähän ruutuun.");
      if (peli.kaivokset.some((x) => x.r === r && x.k === k)) return virhe("Ruudussa on jo kaivos.");
      if (p.rahat < HINNAT.kaivos) return virhe("Kaivos maksaa 500 kolikkoa.");
      p.rahat -= HINNAT.kaivos;
      peli.luvat = peli.luvat.filter((l) => l !== lupa);
      peli.kaivokset.push({ r, k, omistaja: p.id, perustettu: vuosi });
      tulos = { teksti: `${p.nimi} perusti kaivoksen${ruutu.nimi ? ": " + ruutu.nimi : ""}.` };
      break;
    }
    default: return virhe("Tuntematon toiminto.");
  }
  p.toimintoja -= 1;
  if (p.toimintoja <= 0) p.valmis = true;
  return tulos;
}

// --- Vaiheiden vaihtuminen ---
// aktiiviset = yhteydessä olevien pelaajien avaimet. Palauttaa "toiminta", "vuosi" tai null.
export function seuraavaVaihe(peli, aktiiviset, pakota = false) {
  const pelaajat = aktiiviset.map((a) => peli.pelaajat[a]).filter(Boolean);
  if (!pelaajat.length) return null;
  if (peli.vaihe === "liike" && (pakota || pelaajat.every((p) => p.liikkunut))) {
    peli.vaihe = "toiminta"; peli.vaiheAlku = Date.now();
    for (const p of Object.values(peli.pelaajat)) { p.toimintoja = TOIMINTOJA_VUODESSA; p.valmis = false; }
    return "toiminta";
  }
  if (peli.vaihe === "toiminta" && (pakota || pelaajat.every((p) => p.valmis))) return "vuosi";
  return null;
}

// Vuodenvaihde: kutsutaan, kun pörssin uusi vuosi on arvottu. Palauttaa tapahtumat.
export function vuodenvaihde(peli, uusiVuosi) {
  const tapahtumat = [];
  const nimi = (id) => Object.values(peli.pelaajat).find((p) => p.id === id);
  // Kaivokset tuottavat malmia omistajan varastoon (pitoisuus = erää vuodessa), myydään kaupungissa pörssihintaan
  for (const kv of peli.kaivokset) {
    const p = nimi(kv.omistaja); if (!p) continue;
    let erat = 0;
    for (const [m, n] of Object.entries(esiintymat(peli, kv.r, kv.k))) { p.varasto[m] = (p.varasto[m] || 0) + n; erat += n; }
    tapahtumat.push(`🏭 ${p.nimi}: kaivos tuotti ${erat ? erat + " erää malmia" : "ei mitään, ruudussa ei ole malmia"}.`);
  }
  // Pelaajien puistot valmistuvat
  for (const pu of peli.puistot) if (pu.valmistuu === uusiVuosi) tapahtumat.push(`🌲 ${pu.nimi} on perustettu: siellä ei saa enää tehdä mitään.`);
  // Kaivosluvat: päätös, kun aika täyttyy. Asukkaiden suosio ratkaisee: miinuksella lupa hylätään.
  for (const l of [...peli.luvat]) {
    if (l.myonnetty || uusiVuosi < l.valmistuu) continue;
    const p = nimi(l.omistaja);
    if (p && p.suosio >= 0) { l.myonnetty = true; tapahtumat.push(`📜 ${p.nimi} sai kaivosluvan.`); }
    else { peli.luvat = peli.luvat.filter((x) => x !== l); if (p) tapahtumat.push(`📜 ${p.nimi}: kaivoslupa hylättiin, asukkaat vastustavat.`); }
  }
  peli.vaihe = "liike"; peli.vaiheAlku = Date.now();
  for (const p of Object.values(peli.pelaajat)) { p.liikkunut = false; p.toimintoja = 0; p.valmis = false; }
  return tapahtumat;
}

// Julkinen tila kaikille + oma salainen osa (löydöt, varasto)
export function julkinenTila(peli, aktiiviset) {
  return {
    vaihe: peli.vaihe, vaiheAlku: peli.vaiheAlku, pakotus_ms: PAKOTUS_MS, hinnat: HINNAT, toimintoja_vuodessa: TOIMINTOJA_VUODESSA,
    pelaajat: Object.entries(peli.pelaajat).map(([a, p]) => ({
      id: p.id, nimi: p.nimi, hahmo: p.hahmo, vari: p.vari, r: p.r, k: p.k, rahat: p.rahat, suosio: p.suosio,
      liikkunut: p.liikkunut, toimintoja: p.toimintoja, valmis: p.valmis, paikalla: aktiiviset.includes(a),
    })),
    luvat: peli.luvat, kaivokset: peli.kaivokset, kairaukset: peli.kairaukset, puistot: peli.puistot,
  };
}
