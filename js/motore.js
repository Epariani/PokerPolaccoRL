/* Poker Polacco — motore del gioco (casella 13, con i bluff e l'agente RL della casella 20).
 *
 * Carte 0..51: valore = c >> 2 (0 = 2, ..., 12 = asso), seme = c & 3.
 * Le 306 chiamate sono in ordine crescente: carta alta (13), coppia (13),
 * scala (10), doppia coppia (78), tris (13), full (156), poker (13), scala colore (10).
 * Una chiamata parla di TUTTE le carte sul tavolo.
 */
(function (radice) {
  "use strict";

  const VALORI = ["2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K", "A"];
  const NOMI_VALORI = ["2", "3", "4", "5", "6", "7", "8", "9", "10", "fante", "donna", "re", "asso"];
  const SEMI = ["♠", "♥", "♦", "♣"];
  const CATEGORIE = ["carta alta", "coppia", "scala", "doppia coppia", "tris", "full",
                     "poker", "scala colore"];
  const NR = 13;
  const FINESTRE = [[12, 0, 1, 2, 3]];
  for (let t = 4; t <= 12; t++) FINESTRE.push([t - 4, t - 3, t - 2, t - 1, t]);

  // ------------------------------------------------------------- chiamate
  const CHIAMATE = [];   // {cat, p: [..], valori: [ranghi coinvolti], req: [[r,q],...]}
  for (let r = 0; r < NR; r++) CHIAMATE.push({ cat: 0, p: [r] });
  for (let r = 0; r < NR; r++) CHIAMATE.push({ cat: 1, p: [r] });
  for (let w = 0; w < 10; w++) CHIAMATE.push({ cat: 2, p: [w] });
  for (let h = 0; h < NR; h++) for (let l = 0; l < h; l++) CHIAMATE.push({ cat: 3, p: [h, l] });
  for (let r = 0; r < NR; r++) CHIAMATE.push({ cat: 4, p: [r] });
  for (let x = 0; x < NR; x++) for (let y = 0; y < NR; y++) if (x !== y) CHIAMATE.push({ cat: 5, p: [x, y] });
  for (let r = 0; r < NR; r++) CHIAMATE.push({ cat: 6, p: [r] });
  for (let w = 0; w < 10; w++) CHIAMATE.push({ cat: 7, p: [w] });
  const NC = CHIAMATE.length; // 306
  const QUANTE = { 0: 1, 1: 2, 4: 3, 6: 4 };
  const INIZIO_CAT = [];
  CHIAMATE.forEach((c, i) => {
    if (INIZIO_CAT[c.cat] === undefined) INIZIO_CAT[c.cat] = i;
    if (c.cat in QUANTE) { c.req = [[c.p[0], QUANTE[c.cat]]]; c.valori = [c.p[0]]; }
    else if (c.cat === 2 || c.cat === 7) { c.valori = FINESTRE[c.p[0]].slice(); c.req = c.valori.map(r => [r, 1]); }
    else if (c.cat === 3) { c.req = [[c.p[0], 2], [c.p[1], 2]]; c.valori = c.p.slice(); }
    else { c.req = [[c.p[0], 3], [c.p[1], 2]]; c.valori = c.p.slice(); }
  });
  INIZIO_CAT.push(NC);

  function indice(cat, p) {
    for (let i = INIZIO_CAT[cat]; i < INIZIO_CAT[cat + 1]; i++) {
      const c = CHIAMATE[i];
      if (c.p.length === p.length && c.p.every((v, j) => v === p[j])) return i;
    }
    return -1;
  }

  function nome(i) {
    const c = CHIAMATE[i];
    const v = r => NOMI_VALORI[r];
    switch (c.cat) {
      case 0: return "carta alta " + v(c.p[0]);
      case 1: return "coppia di " + v(c.p[0]);
      case 2: return "scala al " + v(FINESTRE[c.p[0]][4]);
      case 3: return "doppia coppia " + v(c.p[0]) + " e " + v(c.p[1]);
      case 4: return "tris di " + v(c.p[0]);
      case 5: return "full di " + v(c.p[0]) + " e " + v(c.p[1]);
      case 6: return "poker di " + v(c.p[0]);
      default: return c.p[0] === 9 ? "scala reale" : "scala colore al " + v(FINESTRE[c.p[0]][4]);
    }
  }

  // ------------------------------------------------------------- verità
  function conteggi(carte) {
    const cnt = new Int8Array(NR);
    const pres = new Uint8Array(52);
    for (const c of carte) { cnt[c >> 2]++; pres[c] = 1; }
    return { cnt, pres };
  }

  function veraDa(i, cnt, pres) {
    const c = CHIAMATE[i];
    if (c.cat === 7) {
      const w = FINESTRE[c.p[0]];
      for (let s = 0; s < 4; s++) {
        let ok = true;
        for (const r of w) if (!pres[r * 4 + s]) { ok = false; break; }
        if (ok) return true;
      }
      return false;
    }
    for (const [r, q] of c.req) if (cnt[r] < q) return false;
    return true;
  }

  function vera(i, carte) {
    const { cnt, pres } = conteggi(carte);
    return veraDa(i, cnt, pres);
  }

  // tutte le 306 verità in un colpo solo (usata dal Monte Carlo)
  function tutteVere(cnt, pres, out) {
    let k = 0;
    for (let r = 0; r < NR; r++) out[k++] = cnt[r] >= 1 ? 1 : 0;
    for (let r = 0; r < NR; r++) out[k++] = cnt[r] >= 2 ? 1 : 0;
    for (let w = 0; w < 10; w++) {
      const f = FINESTRE[w];
      out[k++] = (cnt[f[0]] && cnt[f[1]] && cnt[f[2]] && cnt[f[3]] && cnt[f[4]]) ? 1 : 0;
    }
    for (let h = 0; h < NR; h++) for (let l = 0; l < h; l++) out[k++] = (cnt[h] >= 2 && cnt[l] >= 2) ? 1 : 0;
    for (let r = 0; r < NR; r++) out[k++] = cnt[r] >= 3 ? 1 : 0;
    for (let x = 0; x < NR; x++) for (let y = 0; y < NR; y++) if (x !== y) out[k++] = (cnt[x] >= 3 && cnt[y] >= 2) ? 1 : 0;
    for (let r = 0; r < NR; r++) out[k++] = cnt[r] >= 4 ? 1 : 0;
    for (let w = 0; w < 10; w++) {
      const f = FINESTRE[w];
      let v = 0;
      for (let s = 0; s < 4 && !v; s++) {
        if (pres[f[0] * 4 + s] && pres[f[1] * 4 + s] && pres[f[2] * 4 + s] &&
            pres[f[3] * 4 + s] && pres[f[4] * 4 + s]) v = 1;
      }
      out[k++] = v;
    }
    return out;
  }

  // ------------------------------------------------------------- probabilità esatte
  const C = [];
  for (let n = 0; n < 64; n++) {
    C.push(new Float64Array(64));
    C[n][0] = 1;
    for (let k = 1; k <= n; k++) C[n][k] = C[n - 1][k - 1] + (k <= n - 1 ? C[n - 1][k] : 0);
  }
  const comb = (n, k) => (k < 0 || n < 0 || k > n) ? 0 : C[n][k];

  /* P(chiamata vera) per tutte le chiamate, esatta: le K carte degli altri sono
   * un sottoinsieme a caso delle carte che non si vedono (ipergeometrica
   * multivariata; inclusione-esclusione sui semi per le scale colore). */
  function probabilitaEsatte(mie, K, scarti) {
    scarti = scarti || [];
    const nota = new Uint8Array(52);
    for (const c of mie) nota[c] = 1;
    for (const c of scarti) nota[c] = 1;
    let N = 0;
    for (let c = 0; c < 52; c++) if (!nota[c]) N++;
    const m = new Int8Array(NR), a = new Int8Array(NR);
    for (const c of mie) m[c >> 2]++;
    for (let r = 0; r < NR; r++) a[r] = 4 - m[r];
    for (const c of scarti) a[c >> 2]--;
    const den = comb(N, K);
    const P = new Float64Array(NC);
    // code ipergeometriche per un valore: coda[r][j] = P(gli altri hanno >= j carte di r)
    const coda = [];
    for (let r = 0; r < NR; r++) {
      const t = new Float64Array(6);
      for (let k = 4; k >= 0; k--) t[k] = t[k + 1] + comb(a[r], k) * comb(N - a[r], K - k) / den;
      coda.push(t);
    }
    const due = (r, m1, s, m2) => {                      // P(k_r >= m1, k_s >= m2)
      let tot = 0;
      for (let k1 = m1; k1 <= a[r]; k1++)
        for (let k2 = m2; k2 <= a[s]; k2++)
          tot += comb(a[r], k1) * comb(a[s], k2) * comb(N - a[r] - a[s], K - k1 - k2);
      return tot / den;
    };
    const serve = (r, q) => Math.max(0, q - m[r]);
    for (let i = 0; i < NC; i++) {
      const c = CHIAMATE[i];
      if (c.cat in QUANTE) {
        const j = serve(c.p[0], QUANTE[c.cat]);
        P[i] = j > 4 ? 0 : coda[c.p[0]][j];
      } else if (c.cat === 3 || c.cat === 5) {
        const [[r, q1], [s, q2]] = c.req;
        P[i] = due(r, serve(r, q1), s, serve(s, q2));
      } else if (c.cat === 2) {
        let poly = [1];
        let A = 0;
        for (const r of FINESTRE[c.p[0]]) {
          const f = [];
          for (let k = 0; k <= 4; k++) f.push(k < serve(r, 1) ? 0 : comb(a[r], k));
          const nuovo = new Array(poly.length + 4).fill(0);
          for (let x = 0; x < poly.length; x++) for (let y = 0; y < 5; y++) nuovo[x + y] += poly[x] * f[y];
          poly = nuovo;
          A += a[r];
        }
        let tot = 0;
        for (let j = 0; j < poly.length; j++) tot += poly[j] * comb(N - A, K - j);
        P[i] = tot / den;
      } else {                                            // scala colore
        const w = FINESTRE[c.p[0]];
        const manc = [], ok = [];
        for (let s = 0; s < 4; s++) {
          let mm = 0, possibile = true;
          for (const r of w) {
            const carta = r * 4 + s;
            if (mie.indexOf(carta) < 0) mm++;
            if (scarti.indexOf(carta) >= 0) possibile = false;
          }
          manc.push(mm); ok.push(possibile);
        }
        let tot = 0;
        for (let sub = 1; sub < 16; sub++) {
          let M = 0, possibile = true, bit = 0;
          for (let s = 0; s < 4; s++) if (sub >> s & 1) { M += manc[s]; bit++; if (!ok[s]) possibile = false; }
          if (!possibile) continue;
          tot += (bit % 2 ? 1 : -1) * comb(N - M, K - M) / den;
        }
        P[i] = tot;
      }
      P[i] = Math.min(1, Math.max(0, P[i]));
    }
    return P;
  }

  // ------------------------------------------------------------- caso
  function generatore(seme) {                            // mulberry32
    let t = (seme >>> 0) || 1;
    return function () {
      t += 0x6D2B79F5;
      let r = Math.imul(t ^ t >>> 15, 1 | t);
      r ^= r + Math.imul(r ^ r >>> 7, 61 | r);
      return ((r ^ r >>> 14) >>> 0) / 4294967296;
    };
  }

  function mescola(arr, rnd) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  /* Stima bayesiana dell'"ascoltatore": si campionano S possibili mani degli
   * altri giocatori e si pesa ciascuna con eps^b, dove b è il numero di
   * chiamate altrui che la mano di chi le ha fatte non sostiene (chi chiama
   * dovrebbe avere almeno una carta dei valori che nomina).
   *   altri:  [{id, carte}] nell'ordine del tavolo
   *   storia: [{id, chiamata}] chiamate del giro (anche le proprie: ignorate) */
  function probabilitaAscolto(mie, io, altri, storia, opz) {
    opz = opz || {};
    const S = opz.S || 1500, eps = opz.eps || 0.1, rnd = opz.rnd || Math.random;
    const prove = storia.filter(h => h.id !== io);
    let K = 0;
    for (const g of altri) K += g.carte;
    if (!prove.length) return probabilitaEsatte(mie, K);
    const nota = new Uint8Array(52);
    for (const c of mie) nota[c] = 1;
    const pool = [];
    for (let c = 0; c < 52; c++) if (!nota[c]) pool.push(c);
    const blocco = {};
    let pos = 0;
    for (const g of altri) { blocco[g.id] = [pos, pos + g.carte]; pos += g.carte; }
    const somma = new Float64Array(NC);
    const vere = new Uint8Array(NC);
    let wtot = 0;
    const cnt = new Int8Array(NR), pres = new Uint8Array(52);
    const lb = Math.log(eps);
    const pesi = new Float64Array(S);
    const campioni = [];
    let maxlog = -Infinity;
    for (let s = 0; s < S; s++) {
      // estrazione parziale di Fisher-Yates delle prime K carte
      for (let i = 0; i < K; i++) {
        const j = i + Math.floor(rnd() * (pool.length - i));
        const t = pool[i]; pool[i] = pool[j]; pool[j] = t;
      }
      const mano = pool.slice(0, K);
      let lw = 0;
      for (const h of prove) {
        const [x, y] = blocco[h.id] || [0, 0];
        const vals = CHIAMATE[h.chiamata].valori;
        let sost = false;
        for (let i = x; i < y && !sost; i++) if (vals.indexOf(mano[i] >> 2) >= 0) sost = true;
        if (!sost) lw += lb;
      }
      pesi[s] = lw;
      if (lw > maxlog) maxlog = lw;
      campioni.push(mano);
    }
    for (let s = 0; s < S; s++) {
      const w = Math.exp(pesi[s] - maxlog);
      cnt.fill(0); pres.fill(0);
      for (const c of mie) { cnt[c >> 2]++; pres[c] = 1; }
      for (const c of campioni[s]) { cnt[c >> 2]++; pres[c] = 1; }
      tutteVere(cnt, pres, vere);
      for (let i = 0; i < NC; i++) if (vere[i]) somma[i] += w;
      wtot += w;
    }
    for (let i = 0; i < NC; i++) somma[i] /= wtot;
    return somma;
  }


  // ============================================================= casella 20: bluff
  /* Una chiamata è un BLUFF se nomina valori nuovi (non detti prima nel giro da
   * altri giocatori) e chi la fa non ha nessuna carta di quei valori. Se non nomina
   * valori nuovi si appoggia alle chiamate altrui e non dice nulla della mano. */
  function nominatiPrima(storia, k, chi) {
    const v = new Uint8Array(NR);
    for (let t = 0; t < k; t++) if (storia[t].id !== chi) for (const r of CHIAMATE[storia[t].chiamata].valori) v[r] = 1;
    return v;
  }
  function valoriNuovi(i, nominati) { return CHIAMATE[i].valori.filter(r => !nominati[r]); }
  function eBluff(i, mano, nominati) {                       // null, true, false
    const nv = valoriNuovi(i, nominati);
    if (!nv.length) return null;
    for (const c of mano) if (nv.indexOf(c >> 2) >= 0) return false;
    return true;
  }
  function classifica(storia, mani) {                        // mani: {id: [carte]}
    return storia.map((h, k) => ({ id: h.id, chiamata: h.chiamata,
      bluff: eBluff(h.chiamata, mani[h.id], nominatiPrima(storia, k, h.id)) }));
  }

  /* Credenze: per ogni giocatore una Beta(a, b) sulla frequenza dei suoi bluff.
   * Priore Beta(1, 9); a fine giro +1 ad a per ogni bluff, +1 a b per ogni chiamata
   * con valori nuovi sostenuta. Tutti vedono le stesse carte scoperte, quindi una
   * sola tabella pubblica basta per tutti i giocatori. */
  const PRIORE = [1, 9];
  class Credenze {
    constructor(priore) { this.priore = (priore || PRIORE).slice(); this.ab = {}; }
    get(id) { return this.ab[id] ? this.ab[id].slice() : this.priore.slice(); }
    media(id) { const [a, b] = this.get(id); return a / (a + b); }
    osservazioni(id) { const [a, b] = this.get(id); return a + b - this.priore[0] - this.priore[1]; }
    aggiorna(id, bluff) { const ab = this.get(id); ab[bluff ? 0 : 1] += 1; this.ab[id] = ab; }
    osservaGiro(storia, mani) {
      const out = classifica(storia, mani);
      for (const x of out) if (x.bluff !== null) this.aggiorna(x.id, x.bluff);
      return out;
    }
    copia() { const c = new Credenze(this.priore); for (const k in this.ab) c.ab[k] = this.ab[k].slice(); return c; }
  }

  // densità e quantili della Beta (per il calcolatore)
  function lgamma(x) {                                        // Lanczos
    const g = 7, c = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313,
      -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
    if (x < 0.5) return Math.log(Math.PI / Math.sin(Math.PI * x)) - lgamma(1 - x);
    x -= 1;
    let a = c[0];
    const t = x + g + 0.5;
    for (let i = 1; i < g + 2; i++) a += c[i] / (x + i);
    return 0.5 * Math.log(2 * Math.PI) + (x + 0.5) * Math.log(t) - t + Math.log(a);
  }
  function betaPdf(x, a, b) {
    if (x <= 0 || x >= 1) return 0;
    return Math.exp((a - 1) * Math.log(x) + (b - 1) * Math.log(1 - x) - (lgamma(a) + lgamma(b) - lgamma(a + b)));
  }
  function betaQuantile(p, a, b) {
    const N = 2000;
    let acc = 0;
    const dens = [];
    for (let i = 0; i < N; i++) { const d = betaPdf((i + 0.5) / N, a, b); dens.push(d); acc += d; }
    let s = 0;
    for (let i = 0; i < N; i++) { s += dens[i]; if (s / acc >= p) return (i + 0.5) / N; }
    return 1;
  }

  /* Probabilità del "bayesiano": come probabilitaAscolto, ma ogni chiamata altrui
   * con valori nuovi pesa un campione (1 - q)/p_s se la mano di chi l'ha fatta la
   * sostiene, q/(1 - p_s) altrimenti, con q = media della Beta di quel giocatore e
   * p_s = probabilità a priori (esatta) che una sua mano a caso la sostenga. */
  function probabilitaBayes(mie, io, altri, storia, cred, opz) {
    opz = opz || {};
    const S = opz.S || 1500, rnd = opz.rnd || Math.random;
    let K = 0;
    for (const g of altri) K += g.carte;
    const prove = [];
    for (let t = 0; t < storia.length; t++) {
      const h = storia[t];
      if (h.id === io) continue;
      const nv = valoriNuovi(h.chiamata, nominatiPrima(storia, t, h.id));
      if (nv.length) prove.push({ id: h.id, nv });
    }
    if (!prove.length) return probabilitaEsatte(mie, K);
    const nota = new Uint8Array(52);
    for (const c of mie) nota[c] = 1;
    const pool = [];
    for (let c = 0; c < 52; c++) if (!nota[c]) pool.push(c);
    const N = pool.length;
    const blocco = {};
    let pos = 0;
    for (const g of altri) { blocco[g.id] = [pos, pos + g.carte]; pos += g.carte; }
    const termini = [];
    for (const pr of prove) {
      const [x, y] = blocco[pr.id] || [0, 0];
      const k = y - x;
      let A = 0;
      for (const c of pool) if (pr.nv.indexOf(c >> 2) >= 0) A++;
      const ps = 1 - comb(N - A, k) / comb(N, k);
      if (ps <= 1e-12 || ps >= 1 - 1e-12) continue;
      const q = cred.media(pr.id);
      termini.push({ x, y, nv: pr.nv, si: Math.log((1 - q) / ps), no: Math.log(q / (1 - ps)) });
    }
    const somma = new Float64Array(NC), vere = new Uint8Array(NC);
    const cnt = new Int8Array(NR), pres = new Uint8Array(52);
    const pesi = new Float64Array(S), campioni = [];
    let maxlog = -Infinity, wtot = 0;
    for (let s = 0; s < S; s++) {
      for (let i = 0; i < K; i++) {
        const j = i + Math.floor(rnd() * (N - i));
        const t = pool[i]; pool[i] = pool[j]; pool[j] = t;
      }
      const mano = pool.slice(0, K);
      let lw = 0;
      for (const tm of termini) {
        let sost = false;
        for (let i = tm.x; i < tm.y && !sost; i++) if (tm.nv.indexOf(mano[i] >> 2) >= 0) sost = true;
        lw += sost ? tm.si : tm.no;
      }
      pesi[s] = lw;
      if (lw > maxlog) maxlog = lw;
      campioni.push(mano);
    }
    for (let s = 0; s < S; s++) {
      const w = Math.exp(pesi[s] - maxlog);
      cnt.fill(0); pres.fill(0);
      for (const c of mie) { cnt[c >> 2]++; pres[c] = 1; }
      for (const c of campioni[s]) { cnt[c >> 2]++; pres[c] = 1; }
      tutteVere(cnt, pres, vere);
      for (let i = 0; i < NC; i++) if (vere[i]) somma[i] += w;
      wtot += w;
    }
    for (let i = 0; i < NC; i++) somma[i] /= wtot;
    return somma;
  }

  /* I tre rilanci possibili: il più probabile a parità alto, a parità basso, e il
   * bluff più probabile (valori nuovi, nessuna carta in mano di quei valori). */
  function bersagli(p, cur, mie, nominati) {
    if (cur >= NC - 1) return { alta: -1, bassa: -1, bluff: -1 };
    let best = -1;
    for (let i = cur + 1; i < NC; i++) if (p[i] > best) best = p[i];
    let alta = -1, bassa = -1;
    for (let i = cur + 1; i < NC; i++) if (p[i] >= best - 1e-12) { if (bassa < 0) bassa = i; alta = i; }
    const miei = new Uint8Array(NR);
    for (const c of mie) miei[c >> 2] = 1;
    let bb = -1, bl = -1;
    for (let i = cur + 1; i < NC; i++) {
      const vs = CHIAMATE[i].valori;
      let nuovo = false, coperto = false;
      for (const r of vs) if (!nominati[r]) { nuovo = true; if (miei[r]) coperto = true; }
      if (nuovo && !coperto && p[i] >= bb - 1e-12) { bb = Math.max(bb, p[i]); bl = i; }
    }
    return { alta, bassa, bluff: bl };
  }

  // ============================================================= agente RL
  /* Scelta non parametrica: l'agente dà un punteggio a OGNI mossa permessa (dubito e
   * tutte le chiamate più alte) con la stessa rete, e sceglie a caso con probabilità
   * proporzionali a exp(punteggio). Stesse caratteristiche di codice/rl.py:
   * 13 dello stato e 19 di ciascuna mossa. */
  const CATEGORIA = CHIAMATE.map(c => c.cat);
  const VALORE_PRINCIPALE = CHIAMATE.map(c => (c.cat === 2 || c.cat === 7 ? FINESTRE[c.p[0]][4] : c.p[0]) / 12);
  const logp = p => Math.log10(Math.min(1, Math.max(1e-4, p))) / 4 + 1;

  function osservaRL(stato, p, pSorda, cred) {
    const { io, chiamata: cur, ordine, storia, mie } = stato;
    const n = ordine.length;
    const iMe = ordine.findIndex(g => g.id === io);
    const prossimo = ordine[(iMe + 1) % n];
    const chi = storia.length ? storia[storia.length - 1].id : null;
    let T = 0;
    for (const g of ordine) T += g.carte;
    const s = [
      cur < 0 ? 1 : 0, cur >= 0 ? p[cur] : 0, cur >= 0 ? pSorda[cur] : 0,
      chi !== null ? cred.media(chi) : 0, cred.media(io), cred.media(prossimo.id),
      n / 10, T / 40, mie.length / 5, prossimo.carte / 5, storia.length / 8,
      cur >= 0 ? CATEGORIA[cur] / 7 : 0, cur >= 0 ? cur / 305 : 0,
    ];
    const nom = nominatiPrima(storia, storia.length, io);
    const miei = new Int8Array(NR);
    for (const c of mie) miei[c >> 2]++;
    const A = [], mosse = [];
    if (cur >= 0) {
      const d = new Array(19).fill(0);
      d[0] = 1; d[1] = 1 - p[cur]; d[2] = logp(1 - p[cur]); d[3] = 1 - pSorda[cur];
      A.push(d); mosse.push(DUBITO);
    }
    for (let a = cur + 1; a < NC; a++) {
      const vs = CHIAMATE[a].valori;
      let nuovi = 0, hoNuovi = false, tengo = 0;
      for (const r of vs) { tengo += miei[r]; if (!nom[r]) { nuovi++; if (miei[r]) hoNuovi = true; } }
      const riga = [0, p[a], logp(p[a]), pSorda[a], 0, 0, 0, 0, 0, 0, 0, 0,
        VALORE_PRINCIPALE[a], a / 305, (a - Math.max(cur, -1)) / 305,
        cur >= 0 && CATEGORIA[a] === CATEGORIA[cur] ? 1 : 0,
        nuovi > 0 && !hoNuovi ? 1 : 0, nuovi === 0 ? 1 : 0, Math.min(tengo, 4) / 4];
      riga[4 + CATEGORIA[a]] = 1;
      A.push(riga); mosse.push(a);
    }
    return { s, A, mosse };
  }

  function politicaRL(s, A, W) {
    const n1 = W.b1.length, n2 = W.b2.length, dm = A[0].length;
    // la parte dello stato del primo strato è la stessa per tutte le mosse
    const base = W.b1.slice();
    for (let i = 0; i < s.length; i++) if (s[i]) for (let j = 0; j < n1; j++) base[j] += s[i] * W.W1[dm + i][j];
    const z = new Float64Array(A.length);
    const h1 = new Float64Array(n1), h2 = new Float64Array(n2);
    for (let k = 0; k < A.length; k++) {
      const x = A[k];
      for (let j = 0; j < n1; j++) {
        let v = base[j];
        for (let i = 0; i < dm; i++) if (x[i]) v += x[i] * W.W1[i][j];
        h1[j] = Math.tanh(v);
      }
      for (let j = 0; j < n2; j++) {
        let v = W.b2[j];
        for (let i = 0; i < n1; i++) v += h1[i] * W.W2[i][j];
        h2[j] = Math.tanh(v);
      }
      let v = W.b3[0];
      for (let i = 0; i < n2; i++) v += h2[i] * W.W3[i][0];
      z[k] = v;
    }
    let m = -Infinity;
    for (const v of z) if (v > m) m = v;
    let tot = 0;
    const pi = Array.from(z, v => { const e = Math.exp(v - m); tot += e; return e; });
    return pi.map(v => v / tot);
  }

  function decidiRL(stato, cred, rnd, pesi) {
    const W = pesi || (typeof radice.PESI_RL !== "undefined" ? radice.PESI_RL.pesi : null);
    if (stato.chiamata === NC - 1) return { mossa: DUBITO, p: null, pi: [1], mosse: [DUBITO] };
    const altri = stato.ordine.filter(g => g.id !== stato.io).map(g => ({ id: g.id, carte: g.carte }));
    let K = 0;
    for (const g of altri) K += g.carte;
    const p = probabilitaBayes(stato.mie, stato.io, altri, stato.storia, cred, { rnd });
    const pS = probabilitaEsatte(stato.mie, K);
    const o = osservaRL(stato, p, pS, cred);
    const pi = politicaRL(o.s, o.A, W);
    let u = rnd(), j = 0;
    for (; j < pi.length - 1; j++) { if (u < pi[j]) break; u -= pi[j]; }
    return { mossa: o.mosse[j], p, pi, mosse: o.mosse, bluff: o.A[j][16] === 1 };
  }

  // ------------------------------------------------------------- giocatori artificiali
  /* livelli:
   *   principiante: "sordo", P(vera | sue carte), dubita sotto 1/2
   *   esperto:      "ascoltatore", tiene conto delle chiamate, dubita sotto 1/2
   *   campione:     ascoltatore con la soglia migliore trovata nell'articolo
   *                 (1/2 in due, 0,4 in tre, 0,3 in quattro, 0,2 da cinque in su) */
  const sogliaCampione = n => n <= 2 ? 0.5 : n === 3 ? 0.4 : n === 4 ? 0.3 : 0.2;
  const LIVELLI = {
    principiante: { nome: "Principianti", ascolta: "no", soglia: () => 0.5 },
    esperto: { nome: "Esperti", ascolta: "fisso", soglia: () => 0.5 },
    campione: { nome: "Campioni", ascolta: "fisso", soglia: sogliaCampione },
    bayesiano: { nome: "Bayesiani", ascolta: "beta", soglia: sogliaCampione },
  };
  const DUBITO = -1;

  /* Giocatore algoritmico. opz.bluff: probabilità di bluffare quando rilancia;
   * opz.cred: le Credenze pubbliche (servono ai bayesiani). */
  function decidi(livello, stato, rnd, opz) {
    opz = opz || {};
    const L = LIVELLI[livello];
    const altri = stato.ordine.filter(g => g.id !== stato.io).map(g => ({ id: g.id, carte: g.carte }));
    let K = 0;
    for (const g of altri) K += g.carte;
    const p = L.ascolta === "fisso" ? probabilitaAscolto(stato.mie, stato.io, altri, stato.storia, { rnd })
      : L.ascolta === "beta" ? probabilitaBayes(stato.mie, stato.io, altri, stato.storia, opz.cred || new Credenze(), { rnd })
      : probabilitaEsatte(stato.mie, K);
    const cur = stato.chiamata;
    const soglia = L.soglia(stato.ordine.length);
    if (cur >= 0 && (cur === NC - 1 || p[cur] < soglia)) return { mossa: DUBITO, p };
    const b = bersagli(p, cur, stato.mie, nominatiPrima(stato.storia, stato.storia.length, stato.io));
    if (b.bluff >= 0 && opz.bluff > 0 && rnd() < opz.bluff) return { mossa: b.bluff, p, bluff: true };
    return { mossa: b.alta, p };
  }

  const API = {
    VALORI, NOMI_VALORI, SEMI, CATEGORIE, FINESTRE, CHIAMATE, NC, INIZIO_CAT, LIVELLI, DUBITO,
    indice, nome, vera, conteggi, veraDa, probabilitaEsatte, probabilitaAscolto, decidi,
    generatore, mescola, sogliaCampione,
    nominatiPrima, eBluff, classifica, Credenze, PRIORE, betaPdf, betaQuantile,
    probabilitaBayes, bersagli, osservaRL, politicaRL, decidiRL,
  };
  if (typeof module !== "undefined" && module.exports) module.exports = API;
  else radice.Motore = API;
})(typeof window !== "undefined" ? window : globalThis);
