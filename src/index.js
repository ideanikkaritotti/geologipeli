import { DurableObject } from "cloudflare:workers";

// Worker: staattiset tiedostot (public/) palvellaan automaattisesti.
// /ws/<huone> avaa WebSocket-yhteyden pelihuoneeseen (Durable Object).
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const m = url.pathname.match(/^\/ws\/([a-zA-Z0-9_-]{1,32})$/);
    if (m) {
      if (request.headers.get("Upgrade") !== "websocket") {
        return new Response("Odotettiin WebSocket-yhteyttä", { status: 426 });
      }
      const stub = env.PELIHUONE.get(env.PELIHUONE.idFromName(m[1].toLowerCase()));
      return stub.fetch(request);
    }
    return new Response("Ei löytynyt", { status: 404 });
  },
};

const HAHMOT = ["kullankaivaja", "professori", "kenttatutkija", "kaivosinsinoori"];
const VARIT = ["#e6194b", "#3cb44b", "#4363d8", "#f58231", "#911eb4", "#42d4f4", "#f032e6", "#9a6324", "#000075", "#808000"];

// --- Pörssi: malmien hinnat kehittyvät vuodenvaihteessa Galtonin laudan mukaan ---
// Pallo putoaa RIVIT nastariviä; jokaisella rivillä 50/50 vasemmalle tai oikealle.
// Oikealle-askelten määrä = kouru, eli muutos noudattaa binomijakaumaa (≈ normaalijakauma).
const KOURUT = [-50, -25, -15, -5, 0, 10, 15, 25, 50, 100];
const RIVIT = KOURUT.length - 1;
const MALMIHINNAT = { kulta: 1200, nico: 420, cr: 260, cuzn: 300, li: 340, fosfaatti: 150, fev: 110, teoll: 70, kivi: 40 };
const ALKURAHA = 1000;         // uuden pelaajan rahat euroina
const AVAIN_OK = /^[a-zA-Z0-9-]{8,64}$/;
const HISTORIA = 40;          // montako vuotta kurssihistoriaa säilytetään
const VUODEN_VALI_MS = 9000;  // vuodenvaihteiden minimiväli (animaatio ehtii loppuun)
const ARVONTA_VALI_MS = 1500; // kallioperän uudelleenarvonnan minimiväli
const KARTOITUKSIA_MAX = 2200;  // enemmän kuin laudalla on ruutuja
const TONTIN_HINTA = 100;
const KAIVOKSEN_HINTA = 500;
const LAUTATYYPIT = ["yksinkertainen", "todenmukainen"];
const ruutuOk = (r, k) => Number.isInteger(r) && Number.isInteger(k) && r >= 0 && r < 60 && k >= 0 && k < 36;
const uusiSiemen = () => 1 + (crypto.getRandomValues(new Uint32Array(1))[0] % 999999);

function uusiPorssi() {
  return { vuosi: 1, hinnat: Object.fromEntries(Object.entries(MALMIHINNAT).map(([id, h]) => [id, [h]])), viimeksi: 0 };
}

// Yksi pelihuone = yksi Durable Object. Pitää kirjaa pelaajista ja välittää liikkeet kaikille.
export class Pelihuone extends DurableObject {
  async fetch(request) {
    const pari = new WebSocketPair();
    const [asiakas, palvelin] = Object.values(pari);
    this.ctx.acceptWebSocket(palvelin);
    const id = crypto.randomUUID().slice(0, 8);
    const vari = VARIT[this.ctx.getWebSockets().length % VARIT.length];
    palvelin.serializeAttachment({ id, nimi: null, vari, x: 0.5, y: 0.6 });
    return new Response(null, { status: 101, webSocket: asiakas });
  }

  async porssi() {
    if (!this._porssi) this._porssi = (await this.ctx.storage.get("porssi")) || uusiPorssi();
    // uusia malmeja lisätty koodiin jälkikäteen -> lisää ne
    for (const [id, h] of Object.entries(MALMIHINNAT)) this._porssi.hinnat[id] ??= [h];
    return this._porssi;
  }

  async vaihdaVuosi() {
    const pr = await this.porssi();
    if (Date.now() - pr.viimeksi < VUODEN_VALI_MS) return;
    const polut = {}, muutokset = {};
    for (const id of Object.keys(MALMIHINNAT)) {
      const bitit = [...crypto.getRandomValues(new Uint8Array(RIVIT))].map((b) => b & 1);
      const kouru = bitit.reduce((a, b) => a + b, 0);
      const h = pr.hinnat[id];
      h.push(Math.max(1, Math.round(h[h.length - 1] * (1 + KOURUT[kouru] / 100))));
      if (h.length > HISTORIA) h.shift();
      polut[id] = bitit; muutokset[id] = KOURUT[kouru];
    }
    pr.vuosi += 1; pr.viimeksi = Date.now();
    await this.ctx.storage.put("porssi", pr);
    this.lahetaKaikille({ tyyppi: "vuosi", porssi: pr, polut, muutokset, kourut: KOURUT });
  }

  // Huoneen kallioperä: siemen, josta selain arpoo laudan (0 = oikea Suomen kallioperä), ja
  // laudan tyyppi: "yksinkertainen" (joka ruutu yhtä kivilajia) tai "todenmukainen" (mosaiikki).
  // Uusi huone saa aina uuden satunnaisen yksinkertaisen kallioperän; vanhat huoneet ovat todenmukaisia.
  async kalliopera() {
    if (!this._kalliopera) {
      this._kalliopera = await this.ctx.storage.get("kalliopera");
      if (!this._kalliopera) { this._kalliopera = { siemen: uusiSiemen(), lauta: "yksinkertainen", viimeksi: 0 }; await this.ctx.storage.put("kalliopera", this._kalliopera); }
    }
    return this._kalliopera;
  }

  // Kartoitetut ruudut: [{r, k, nimi}], nollataan kun kallioperä arvotaan uudelleen
  async kartoitetut() {
    if (!this._kartoitetut) this._kartoitetut = (await this.ctx.storage.get("kartoitetut")) || [];
    return this._kartoitetut;
  }

  // Pelitila: nappulat (pelaajan avain -> {id, nimi, vari, r, k}), tontit ("r,k" -> nappulan id),
  // vuoro {jarjestys: [avain], nyt, liikkunut}. Nollataan, kun kallioperä arvotaan uudelleen (uusi peli).
  async peli() {
    if (!this._peli) this._peli = (await this.ctx.storage.get("peli")) || { nappulat: {}, tontit: {}, vuoro: { jarjestys: [], nyt: 0, liikkunut: false } };
    return this._peli;
  }
  async tallennaPeli() { await this.ctx.storage.put("peli", this._peli); }
  // Julkinen tila: ei pelaajien avaimia
  julkinenPeli(g) {
    const vuorossa = g.nappulat[g.vuoro.jarjestys[g.vuoro.nyt]];
    return { nappulat: Object.values(g.nappulat), tontit: g.tontit, kaivokset: g.kaivokset || {}, vuorossa: vuorossa?.id || null, liikkunut: g.vuoro.liikkunut };
  }
  yhdistetytAvaimet(paitsi) {
    return new Set(this.ctx.getWebSockets().filter((w) => w !== paitsi).map((w) => w.deserializeAttachment()?.avain).filter(Boolean));
  }
  // Vuoro seuraavalle yhdistetylle pelaajalle (tai pysyy, jos vuorossa oleva on ainoa).
  // ohitaVain: siirrä vain, jos vuorossa oleva ei ole enää yhteydessä.
  seuraavaVuoro(g, ohitaVain = false, paitsi) {
    const j = g.vuoro.jarjestys, paikalla = this.yhdistetytAvaimet(paitsi);
    if (!j.length) return;
    if (ohitaVain && paikalla.has(j[g.vuoro.nyt])) return;
    for (let i = 1; i <= j.length; i++) {
      const n = (g.vuoro.nyt + i) % j.length;
      if (paikalla.has(j[n])) { g.vuoro.nyt = n; g.vuoro.liikkunut = false; return; }
    }
  }
  lahetaPeli(g, teksti) { this.lahetaKaikille({ tyyppi: "pelitila", peli: this.julkinenPeli(g), teksti }); }
  // Toiminto vain omalla vuorolla ja siinä ruudussa, jossa oma nappula seisoo
  async omaVuoro(p, r, k) {
    const g = await this.peli(), n = g.nappulat[p.avain];
    if (!n || g.vuoro.jarjestys[g.vuoro.nyt] !== p.avain) return null;
    if (r !== undefined && (n.r !== r || n.k !== k)) return null;
    return g;
  }
  // Toiminto tehty: vuoro vaihtuu
  // Vuoro päättyy: vuorossa olleen pelaajan kaivokset tuottavat (pieni 1, keskisuuri 2, suuri 3), sitten vuoro vaihtuu
  async toimintoTehty(g, teksti) {
    const avain = g.vuoro.jarjestys[g.vuoro.nyt], n = g.nappulat[avain];
    const omat = n ? Object.values(g.kaivokset || {}).filter((kv) => kv.omistaja === n.id) : [];
    if (omat.length) {
      const v = await this.varat(avain), tuotto = {};
      for (const kv of omat) { v[kv.malmi] = (v[kv.malmi] || 0) + kv.maara; tuotto[kv.malmi] = (tuotto[kv.malmi] || 0) + kv.maara; }
      await this.ctx.storage.put("varat:" + avain, v);
      for (const w of this.ctx.getWebSockets()) if (w.deserializeAttachment()?.avain === avain) try { w.send(JSON.stringify({ tyyppi: "varat", varat: v, tuotto })); } catch {}
    }
    this.seuraavaVuoro(g); await this.tallennaPeli(); this.lahetaPeli(g, teksti);
  }

  // Pelaajan varat (raha + malmit) huoneen muistissa, avaimena selaimen pysyvä tunniste.
  async varat(avain) {
    const nimi = "varat:" + avain;
    let v = await this.ctx.storage.get(nimi);
    if (!v) { v = { raha: ALKURAHA }; await this.ctx.storage.put(nimi, v); }
    for (const id of Object.keys(MALMIHINNAT)) v[id] ??= 0;
    return v;
  }

  pelaajat() {
    return this.ctx.getWebSockets()
      .map((ws) => ws.deserializeAttachment())
      .filter((p) => p && p.nimi);
  }

  lahetaKaikille(viesti, paitsi) {
    const data = JSON.stringify(viesti);
    for (const ws of this.ctx.getWebSockets()) {
      if (ws !== paitsi) {
        try { ws.send(data); } catch {}
      }
    }
  }

  async webSocketMessage(ws, raaka) {
    let viesti;
    try { viesti = JSON.parse(raaka); } catch { return; }
    const p = ws.deserializeAttachment();

    if (viesti.tyyppi === "liity") {
      p.nimi = String(viesti.nimi || "Geologi").slice(0, 24);
      p.hahmo = HAHMOT.includes(viesti.hahmo) ? viesti.hahmo : HAHMOT[0];
      const avain = AVAIN_OK.test(String(viesti.avain)) ? String(viesti.avain) : p.id;
      p.avain = avain;
      ws.serializeAttachment(p);
      const kp = await this.kalliopera();
      const g = await this.peli();
      const oma = g.nappulat[avain];
      if (oma) { oma.nimi = p.nimi; }
      this.seuraavaVuoro(g, true); await this.tallennaPeli();

      ws.send(JSON.stringify({ tyyppi: "tervetuloa", sinä: p, pelaajat: this.pelaajat(), porssi: await this.porssi(), kourut: KOURUT, kalliopera: { siemen: kp.siemen, lauta: kp.lauta || "todenmukainen" }, kartoitetut: await this.kartoitetut(), varat: await this.varat(avain) }));
      ws.send(JSON.stringify({ tyyppi: "pelitila", peli: this.julkinenPeli(g), omaId: oma?.id || null }));
      this.lahetaKaikille({ tyyppi: "liittyi", pelaaja: p }, ws);
      this.lahetaPeli(g);
    } else if (viesti.tyyppi === "aseta" && p.nimi) {
      // Pelin alussa pelaaja asettaa nappulansa mihin tahansa ruutuun
      const g = await this.peli(), r = viesti.r, k = viesti.k;
      if (g.nappulat[p.avain] || !ruutuOk(r, k)) return;
      const kaytetyt = new Set(Object.values(g.nappulat).map((n) => n.vari));
      const vari = VARIT.find((v) => !kaytetyt.has(v)) || VARIT[Object.keys(g.nappulat).length % VARIT.length];
      const n = { id: crypto.randomUUID().slice(0, 8), nimi: p.nimi, vari, r, k };
      g.nappulat[p.avain] = n;
      g.vuoro.jarjestys.push(p.avain);
      if (g.vuoro.jarjestys.length === 1) { g.vuoro.nyt = 0; g.vuoro.liikkunut = false; }
      this.seuraavaVuoro(g, true);
      await this.tallennaPeli();
      ws.send(JSON.stringify({ tyyppi: "pelitila", peli: this.julkinenPeli(g), omaId: n.id }));
      this.lahetaPeli(g, `${p.nimi} asetti geologinsa laudalle`);
    } else if (viesti.tyyppi === "siirry" && p.nimi) {
      // Vuoron alussa yksi askel naapuriruutuun (myös vinottain)
      const g = await this.omaVuoro(p), r = viesti.r, k = viesti.k;
      if (!g || g.vuoro.liikkunut || !ruutuOk(r, k)) return;
      const n = g.nappulat[p.avain];
      if (Math.max(Math.abs(n.r - r), Math.abs(n.k - k)) !== 1) return;
      n.r = r; n.k = k; g.vuoro.liikkunut = true;
      await this.tallennaPeli();
      this.lahetaPeli(g);
    } else if (viesti.tyyppi === "perusta_kaivos" && p.nimi) {
      // Kaivos omalle tontille koekairattuun ruutuun. Malmin päättelee selain kivilajiosuuksista (sama kaikilla).
      const g = await this.omaVuoro(p, viesti.r, viesti.k), avain = `${viesti.r},${viesti.k}`;
      if (!g || !(viesti.malmi in MALMIHINNAT)) return;
      g.kaivokset ??= {};
      const n = g.nappulat[p.avain];
      if (g.kaivokset[avain] || g.tontit[avain] !== n.id) return;
      const q = (await this.kartoitetut()).find((x) => x.r === viesti.r && x.k === viesti.k);
      if (!q?.kairaus) return;
      const v = await this.varat(p.avain);
      if (v.raha < KAIVOKSEN_HINTA) return;
      v.raha -= KAIVOKSEN_HINTA;
      await this.ctx.storage.put("varat:" + p.avain, v);
      ws.send(JSON.stringify({ tyyppi: "varat", varat: v }));
      g.kaivokset[avain] = { omistaja: n.id, malmi: viesti.malmi, maara: { pieni: 1, keskisuuri: 2, suuri: 3 }[q.kairaus.koko] };
      await this.toimintoTehty(g, `${p.nimi} perusti kaivoksen`);
    } else if (viesti.tyyppi === "lopeta_vuoro" && p.nimi) {
      const g = await this.omaVuoro(p);
      if (g) await this.toimintoTehty(g, `${p.nimi} lopetti vuoronsa`);
    } else if (viesti.tyyppi === "osta_tontti" && p.nimi) {
      const g = await this.omaVuoro(p, viesti.r, viesti.k), avain = `${viesti.r},${viesti.k}`;
      if (!g || g.tontit[avain]) return;
      const v = await this.varat(p.avain);
      if (v.raha < TONTIN_HINTA) return;
      v.raha -= TONTIN_HINTA;
      await this.ctx.storage.put("varat:" + p.avain, v);
      ws.send(JSON.stringify({ tyyppi: "varat", varat: v }));
      g.tontit[avain] = g.nappulat[p.avain].id;
      await this.toimintoTehty(g, `${p.nimi} osti tontin`);
    } else if (viesti.tyyppi === "liiku" && p.nimi) {
      const x = Number(viesti.x), y = Number(viesti.y);
      if (!(x >= 0 && x <= 1 && y >= 0 && y <= 1)) return;
      p.x = x; p.y = y;
      ws.serializeAttachment(p);
      this.lahetaKaikille({ tyyppi: "liikkui", id: p.id, x, y });
    } else if (viesti.tyyppi === "myy" && p.nimi) {
      // Malmit myydään pörssin nykyhinnalla (koko varasto kerralla). Ei vaadi omaa vuoroa.
      if (!(viesti.malmi in MALMIHINNAT)) return;
      const v = await this.varat(p.avain), maara = v[viesti.malmi];
      if (!(maara > 0)) return;
      const hinta = (await this.porssi()).hinnat[viesti.malmi].at(-1), summa = hinta * maara;
      v.raha += summa; v[viesti.malmi] = 0;
      await this.ctx.storage.put("varat:" + p.avain, v);
      ws.send(JSON.stringify({ tyyppi: "varat", varat: v }));
      this.lahetaKaikille({ tyyppi: "myynti", nimi: p.nimi, malmi: viesti.malmi, maara, hinta, summa });
    } else if (viesti.tyyppi === "nollaa_porssi" && p.nimi) {
      // Pörssi alkuun: vuosi 1 ja malmien alkuhinnat
      this._porssi = uusiPorssi();
      await this.ctx.storage.put("porssi", this._porssi);
      this.lahetaKaikille({ tyyppi: "porssi_nollattu", porssi: this._porssi, nimi: p.nimi });
    } else if (viesti.tyyppi === "vuosi" && p.nimi) {
      await this.vaihdaVuosi();
    } else if (viesti.tyyppi === "arvo_kalliopera" && p.nimi) {
      const kp = await this.kalliopera();
      if (Date.now() - kp.viimeksi < ARVONTA_VALI_MS) return;
      kp.siemen = viesti.oikea ? 0 : uusiSiemen(); kp.viimeksi = Date.now();
      if (LAUTATYYPIT.includes(viesti.lauta)) kp.lauta = viesti.lauta;
      await this.ctx.storage.put("kalliopera", kp);
      this._kartoitetut = []; await this.ctx.storage.put("kartoitetut", []);
      this._peli = null; await this.ctx.storage.delete("peli");    // uusi kallioperä = uusi peli
      const g = await this.peli();
      this.lahetaKaikille({ tyyppi: "pelitila", peli: this.julkinenPeli(g), omaId: null });
      this.lahetaKaikille({ tyyppi: "kalliopera", siemen: kp.siemen, lauta: kp.lauta || "todenmukainen", nimi: p.nimi });
    } else if (viesti.tyyppi === "kartoita" && p.nimi) {
      const r = viesti.r, k = viesti.k;
      if (!ruutuOk(r, k)) return;
      const g = await this.omaVuoro(p, r, k);
      if (!g) return;
      const lista = await this.kartoitetut();
      if (lista.length >= KARTOITUKSIA_MAX || lista.some((q) => q.r === r && q.k === k)) return;
      const merkinta = { r, k, nimi: p.nimi };
      lista.push(merkinta);
      await this.ctx.storage.put("kartoitetut", lista);
      this.lahetaKaikille({ tyyppi: "kartoitettu", ...merkinta, vari: p.vari });
      await this.toimintoTehty(g);
    } else if ((viesti.tyyppi === "malminetsinta" || viesti.tyyppi === "koekairaus") && p.nimi) {
      // Malminetsintä arpoo luvun 0–1, josta jokainen selain päättelee saman malmin ruudun kivilajiosuuksilla
      // (osuus = todennäköisyys). Koekairaus arpoo esiintymän koon: pieni 50 %, keskisuuri 35 %, suuri 15 %.
      const g = await this.omaVuoro(p, viesti.r, viesti.k);
      if (!g) return;
      const lista = await this.kartoitetut();
      const q = lista.find((x) => x.r === viesti.r && x.k === viesti.k);
      if (!q) return;                                              // vain kartoitetussa ruudussa
      const satunnainen = () => crypto.getRandomValues(new Uint32Array(1))[0] / 4294967296;
      if (viesti.tyyppi === "malminetsinta") {
        if (q.malmi) return;
        q.malmi = { u: satunnainen(), nimi: p.nimi };
      } else {
        if (!q.malmi || q.kairaus) return;
        const u = satunnainen();
        q.kairaus = { koko: u < 0.5 ? "pieni" : u < 0.85 ? "keskisuuri" : "suuri", nimi: p.nimi };
      }
      await this.ctx.storage.put("kartoitetut", lista);
      this.lahetaKaikille({ tyyppi: "ruutupaivitys", tapahtuma: viesti.tyyppi, ruutu: q, nimi: p.nimi });
      await this.toimintoTehty(g);
    } else if (viesti.tyyppi === "chat" && p.nimi) {
      const teksti = String(viesti.teksti || "").slice(0, 200);
      if (teksti) this.lahetaKaikille({ tyyppi: "chat", nimi: p.nimi, vari: p.vari, teksti });
    }
  }

  async webSocketClose(ws) { this.poistu(ws); }
  async webSocketError(ws) { this.poistu(ws); }

  async poistu(ws) {
    const p = ws.deserializeAttachment();
    try { ws.close(1000, "Hei hei"); } catch {}
    if (p && p.nimi) this.lahetaKaikille({ tyyppi: "poistui", id: p.id }, ws);
    // Poistunut pelaaja ei pidä vuoroa: vuoro siirtyy seuraavalle paikalla olevalle
    const g = await this.peli(), ennen = g.vuoro.nyt;
    this.seuraavaVuoro(g, true, ws);
    if (g.vuoro.nyt !== ennen) { await this.tallennaPeli(); this.lahetaPeli(g); }
  }
}
