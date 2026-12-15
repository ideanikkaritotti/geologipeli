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

import * as S from "./saannot.js";

const HAHMOT = ["kullankaivaja", "professori", "kenttatutkija", "kaivosinsinoori"];

// --- Pörssi: malmien hinnat kehittyvät vuodenvaihteessa Galtonin laudan mukaan ---
// Pallo putoaa RIVIT nastariviä; jokaisella rivillä 50/50 vasemmalle tai oikealle.
// Oikealle-askelten määrä = kouru, eli muutos noudattaa binomijakaumaa (≈ normaalijakauma).
const KOURUT = [-50, -25, -15, -5, 0, 10, 15, 25, 50, 100];
const RIVIT = KOURUT.length - 1;
const MALMIHINNAT = { kulta: 1200, nico: 420, cr: 260, cuzn: 300, li: 340, fosfaatti: 150, fev: 110, teoll: 70, kivi: 40 };
const HISTORIA = 40;          // montako vuotta kurssihistoriaa säilytetään

function uusiPorssi() {
  return { vuosi: 1, hinnat: Object.fromEntries(Object.entries(MALMIHINNAT).map(([id, h]) => [id, [h]])) };
}

// Yksi pelihuone = yksi Durable Object. Pitää kirjaa pelaajista, vuoroista ja pörssistä.
// Pelin tila on tallessa storagessa ("peli", "porssi"), joten se säilyy, vaikka huone nukahtaa.
export class Pelihuone extends DurableObject {
  async fetch(request) {
    const pari = new WebSocketPair();
    const [asiakas, palvelin] = Object.values(pari);
    this.ctx.acceptWebSocket(palvelin);
    palvelin.serializeAttachment({ avain: null });
    return new Response(null, { status: 101, webSocket: asiakas });
  }

  async porssi() {
    if (!this._porssi) this._porssi = (await this.ctx.storage.get("porssi")) || uusiPorssi();
    // uusia malmeja lisätty koodiin jälkikäteen -> lisää ne
    for (const [id, h] of Object.entries(MALMIHINNAT)) this._porssi.hinnat[id] ??= [h];
    return this._porssi;
  }

  async peli() {
    if (!this._peli) this._peli = (await this.ctx.storage.get("peli")) || S.uusiPeli();
    return this._peli;
  }

  async tallenna() {
    await this.ctx.storage.put({ peli: this._peli, porssi: this._porssi });
  }

  nykyhinnat(pr) { return Object.fromEntries(Object.entries(pr.hinnat).map(([id, h]) => [id, h[h.length - 1]])); }

  // Pörssin uusi vuosi: jokaiselle malmille Galtonin laudan reitti
  arvoPorssi(pr) {
    const polut = {}, muutokset = {};
    for (const id of Object.keys(MALMIHINNAT)) {
      const bitit = [...crypto.getRandomValues(new Uint8Array(RIVIT))].map((b) => b & 1);
      const kouru = bitit.reduce((a, b) => a + b, 0);
      const h = pr.hinnat[id];
      h.push(Math.max(1, Math.round(h[h.length - 1] * (1 + KOURUT[kouru] / 100))));
      if (h.length > HISTORIA) h.shift();
      polut[id] = bitit; muutokset[id] = KOURUT[kouru];
    }
    pr.vuosi += 1;
    return { polut, muutokset };
  }

  // Yhteydessä olevien pelaajien avaimet
  aktiiviset() {
    return [...new Set(this.ctx.getWebSockets().map((ws) => ws.deserializeAttachment()?.avain).filter(Boolean))];
  }

  lahetaKaikille(viesti, paitsi) {
    const data = JSON.stringify(viesti);
    for (const ws of this.ctx.getWebSockets()) {
      if (ws !== paitsi) {
        try { ws.send(data); } catch {}
      }
    }
  }

  // Jokainen saa julkisen tilan + omat salaiset tietonsa (löydöt ja varasto)
  lahetaTila() {
    const peli = this._peli, julkinen = S.julkinenTila(peli, this.aktiiviset());
    for (const ws of this.ctx.getWebSockets()) {
      const a = ws.deserializeAttachment()?.avain, p = a && peli.pelaajat[a];
      if (!p) continue;
      try { ws.send(JSON.stringify({ tyyppi: "tila", vuosi: this._porssi.vuosi, tila: julkinen, oma: { id: p.id, varasto: p.varasto, tiedot: p.tiedot } })); } catch {}
    }
  }

  // Siirtää vaihetta eteenpäin, jos kaikki ovat valmiita (tai pakotetaan). Vuodenvaihteessa pörssi ja tuotot.
  async etene(pakota = false) {
    const peli = await this.peli(), pr = await this.porssi();
    const seuraava = S.seuraavaVaihe(peli, this.aktiiviset(), pakota);
    if (seuraava === "toiminta") this.lahetaKaikille({ tyyppi: "tapahtuma", teksti: "Kaikki ovat liikkuneet: toimintojen vuoro." });
    if (seuraava === "vuosi") {
      const { polut, muutokset } = this.arvoPorssi(pr);
      const tapahtumat = S.vuodenvaihde(peli, pr.vuosi);
      this.lahetaKaikille({ tyyppi: "vuosi", porssi: pr, polut, muutokset, kourut: KOURUT });
      for (const t of tapahtumat) this.lahetaKaikille({ tyyppi: "tapahtuma", teksti: t });
    }
    return seuraava;
  }

  async webSocketMessage(ws, raaka) {
    let viesti;
    try { viesti = JSON.parse(raaka); } catch { return; }
    const liitos = ws.deserializeAttachment() || {};
    const peli = await this.peli(), pr = await this.porssi();
    const p = liitos.avain ? peli.pelaajat[liitos.avain] : null;
    const vastaa = (v) => { try { ws.send(JSON.stringify(v)); } catch {} };

    if (viesti.tyyppi === "liity") {
      const avain = String(viesti.avain || "").slice(0, 64) || crypto.randomUUID();
      const nimi = String(viesti.nimi || "Geologi").slice(0, 24), hahmo = HAHMOT.includes(viesti.hahmo) ? viesti.hahmo : HAHMOT[0];
      const uusi = !peli.pelaajat[avain];
      if (uusi) peli.pelaajat[avain] = S.uusiPelaaja(peli, nimi, hahmo);
      Object.assign(peli.pelaajat[avain], { nimi, hahmo });
      ws.serializeAttachment({ avain });
      vastaa({ tyyppi: "tervetuloa", id: peli.pelaajat[avain].id, porssi: pr, kourut: KOURUT });
      if (uusi) this.lahetaKaikille({ tyyppi: "tapahtuma", teksti: `${nimi} liittyi peliin` }, ws);
    } else if (!p) {
      return;
    } else if (viesti.tyyppi === "siirry" || viesti.tyyppi === "toiminto") {
      const tulos = viesti.tyyppi === "siirry" ? S.siirry(peli, p, viesti) : S.toiminto(peli, p, viesti, pr.vuosi, this.nykyhinnat(pr));
      if (tulos.virhe) { vastaa({ tyyppi: "virhe", teksti: tulos.virhe }); return; }
      if (tulos.teksti) this.lahetaKaikille({ tyyppi: "tapahtuma", teksti: tulos.teksti });
      if (tulos.oma) vastaa({ tyyppi: "loyto", teksti: tulos.oma });
      await this.etene();
    } else if (viesti.tyyppi === "valmis") {
      if (peli.vaihe === "liike") S.siirry(peli, p, { tapa: "pysy" });
      else { p.valmis = true; p.toimintoja = 0; }
      await this.etene();
    } else if (viesti.tyyppi === "pakota") {
      if (Date.now() - peli.vaiheAlku < S.PAKOTUS_MS) { vastaa({ tyyppi: "virhe", teksti: "Odota vielä hetki muita pelaajia." }); return; }
      this.lahetaKaikille({ tyyppi: "tapahtuma", teksti: `${p.nimi} siirsi pelin eteenpäin odottamatta muita.` });
      await this.etene(true);
    } else if (viesti.tyyppi === "nollaa") {
      // Demo: koko huone alusta. Yhteydessä olevat pelaajat saavat uudet hahmot samoilla nimillä.
      const vanhat = peli.pelaajat;
      this._peli = S.uusiPeli(); this._porssi = uusiPorssi();
      for (const a of this.aktiiviset()) if (vanhat[a]) this._peli.pelaajat[a] = S.uusiPelaaja(this._peli, vanhat[a].nimi, vanhat[a].hahmo);
      this.lahetaKaikille({ tyyppi: "nollattu", porssi: this._porssi, kourut: KOURUT, nimi: p.nimi });
    } else if (viesti.tyyppi === "chat") {
      const teksti = String(viesti.teksti || "").slice(0, 200);
      if (teksti) this.lahetaKaikille({ tyyppi: "chat", nimi: p.nimi, vari: p.vari, teksti });
      return;
    } else return;
    await this.tallenna();
    this.lahetaTila();
  }

  async webSocketClose(ws) { await this.poistu(ws); }
  async webSocketError(ws) { await this.poistu(ws); }

  async poistu(ws) {
    const a = ws.deserializeAttachment()?.avain;
    try { ws.close(1000, "Hei hei"); } catch {}
    if (!a) return;
    ws.serializeAttachment({ avain: null });
    // Poistunut ei enää pidättele muita: vaihe voi edetä
    const peli = await this.peli(); await this.porssi();
    if (await this.etene()) await this.tallenna();
    if (peli.pelaajat[a]) this.lahetaKaikille({ tyyppi: "tapahtuma", teksti: `${peli.pelaajat[a].nimi} poistui` });
    this.lahetaTila();
  }
}
