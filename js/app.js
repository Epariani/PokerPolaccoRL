/* Poker Polacco — interfaccia. Il motore (probabilità, avversari, agente RL) è in motore.js,
 * i pesi della rete dell'agente RL in pesi_rl.js. */
(function () {
  "use strict";
  const M = window.Motore;
  const $ = id => document.getElementById(id);
  const NOMI_BOT = ["Pascal", "Fermat", "Bernoulli", "Laplace", "Gauss", "Bayes", "Poisson",
                    "Markov", "Kolmogorov"];
  const NOMI_RL = ["Bellman", "Pavlov", "Thorndike", "Skinner", "Samuel", "Turing", "Shannon",
                   "Minsky", "Hebb"];
  const BLUFF = { 0: "mai", 0.15: "a volte", 0.3: "spesso", 0.5: "sfacciati" };
  const ETICHETTE_SCALA = ["carta alta", "coppia", "scala", "doppia c.", "tris", "full",
                           "poker", "sc. colore"];
  const ETICHETTE_BREVI = ["c. alta", "coppia", "scala", "doppia", "tris", "full", "poker", "s. col."];
  const rnd = M.generatore((Date.now() ^ Math.floor(Math.random() * 1e9)) >>> 0);

  let impost = { n: 4, avversari: "computer", livello: "bayesiano", bluff: 0.15, velocita: 800, calcolatore: true };
  let S = null;           // stato della partita
  let sel = null;         // chiamata che sto preparando: {cat, p}
  let timer = null, gettone = 0;
  let calc = { chiave: null, esatte: null, ascolto: null, rl: null };

  // ---------------------------------------------------------------- utilità
  const pct = p => {
    if (p >= 0.9995) return "100%";
    if (p > 0 && p < 0.001) return "<0,1%";
    const v = p * 100;
    return (v < 10 ? v.toFixed(1) : v.toFixed(0)).replace(".", ",") + "%";
  };
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  const CHIAVE_STAT = "pokerPolacco2.stat";
  function leggiStat() {
    let s = null;
    try { s = JSON.parse(localStorage.getItem(CHIAVE_STAT)); } catch (e) { /* niente */ }
    s = s || {};
    for (const k of ["computer", "rl", "misto", "casuale"]) s[k] = s[k] || { giocate: 0, vinte: 0 };
    return s;
  }
  function scriviStat(s) { try { localStorage.setItem(CHIAVE_STAT, JSON.stringify(s)); } catch (e) { /* niente */ } }
  const pctIntero = p => Math.round(100 * p) + "%";

  function htmlCarta(c, classi) {
    const v = M.VALORI[c >> 2], s = M.SEMI[c & 3];
    const rossa = (c & 3) === 1 || (c & 3) === 2;
    return `<div class="carta ${rossa ? "rossa" : ""} ${classi || ""}" role="img" aria-label="${M.NOMI_VALORI[c >> 2]} di ${["picche", "cuori", "quadri", "fiori"][c & 3]}">` +
      `<span class="v">${v}</span><span class="s">${s}</span><span class="g">${s}</span></div>`;
  }

  // ---------------------------------------------------------------- partita
  const vivi = () => S.giocatori.filter(g => g.vivo);
  function prossimoVivo(id) {
    const n = S.giocatori.length;
    for (let k = 1; k <= n; k++) { const g = S.giocatori[(id + k) % n]; if (g.vivo) return g.id; }
    return id;
  }
  function ordineDa(id) {
    const out = [], n = S.giocatori.length;
    for (let k = 0; k < n; k++) { const g = S.giocatori[(id + k) % n]; if (g.vivo) out.push(g); }
    return out;
  }

  /* Gli avversari: computer (livello e bluff scelti), agenti RL, metà e metà, oppure
   * casuali: ognuno è un agente RL o un computer di livello a caso che bluffa con una
   * probabilità a caso tra 0 e 60%. Chi sono lo si scopre a fine partita. */
  const TIPI_CASUALI = ["principiante", "esperto", "campione", "bayesiano", "rl"];
  function creaAvversari(n) {
    const nomiC = M.mescola(NOMI_BOT.slice(), rnd), nomiR = M.mescola(NOMI_RL.slice(), rnd);
    const out = [];
    for (let i = 1; i < n; i++) {
      if (impost.avversari === "casuale") {
        const tipo = TIPI_CASUALI[Math.floor(rnd() * TIPI_CASUALI.length)];
        // nomi misti: dal nome non si capisce chi è
        const nome = (rnd() < 0.5 && nomiR.length) || !nomiC.length ? nomiR.pop() : nomiC.pop();
        out.push({ id: i, nome, tipo, bluff: tipo === "rl" ? 0 : Math.round(rnd() * 12) * 0.05 });
        continue;
      }
      const rl = impost.avversari === "rl" || (impost.avversari === "misto" && i % 2 === 1);
      out.push(rl ? { id: i, nome: nomiR.pop(), tipo: "rl", bluff: 0 }
                  : { id: i, nome: nomiC.pop(), tipo: impost.livello, bluff: impost.bluff });
    }
    return out;
  }
  const nascosti = () => S && S.avversari === "casuale" && S.fase !== "fine";
  function etichettaTipo(g) {
    if (g.umano) return "";
    if (nascosti()) return `<span class="tag mistero" title="lo scopri a fine partita">?</span>`;
    if (g.tipo === "rl") return `<span class="tag rl">RL</span>`;
    return `<span class="tag">${g.tipo}${S.avversari === "casuale" ? " · bluff " + pctIntero(g.bluff) : ""}</span>`;
  }

  function nuovaPartita(rivincita) {
    gettone++; clearTimeout(timer);
    const n = rivincita ? S.giocatori.length : impost.n;
    const avv = rivincita ? S.giocatori.slice(1).map(g => ({ id: g.id, nome: g.nome, tipo: g.tipo, bluff: g.bluff })) : creaAvversari(n);
    const cred = rivincita ? S.cred : new M.Credenze();
    const serata = rivincita ? S.serata + 1 : 1;
    S = {
      giocatori: [{ id: 0, nome: "Tu", umano: true, tipo: "umano", bluff: 0 }].concat(avv.map(g => Object.assign(g, { umano: false })))
        .map(g => Object.assign(g, { carte: 1, mano: [], vivo: true, fumetto: null })),
      avversari: rivincita ? S.avversari : impost.avversari,
      cred, serata, ultimoGiro: null,
      apre: Math.floor(rnd() * n),
      fase: "turno", giro: 0, auto: false, contata: false, umanoFuori: false,
    };
    $("preparazione").hidden = true;
    $("partita").hidden = false;
    nuovoGiro();
  }

  function nuovoGiro() {
    clearTimeout(timer);
    S.giro++;
    const mazzo = M.mescola(Array.from({ length: 52 }, (_, i) => i), rnd);
    let p = 0;
    for (const g of S.giocatori) {
      g.mano = g.vivo ? mazzo.slice(p, p + g.carte).sort((a, b) => a - b) : [];
      if (g.vivo) p += g.carte;
      g.fumetto = null;
    }
    S.chiamata = -1; S.chiChiama = null; S.storia = []; S.esito = null; S.fase = "turno"; S.ultimoGiro = null;
    S.turno = S.apre;
    sel = null; calc.chiave = null;
    avanza();
  }

  function avanza() {
    if (S.fase !== "turno") { render(); return; }
    const g = S.giocatori[S.turno];
    if (g.umano) { preparaSelezione(); render(); return; }
    g.fumetto = { tipo: "pensa" };
    render();
    const mio = gettone;
    const attesa = S.umanoFuori ? Math.min(impost.velocita, 250) : impost.velocita;
    timer = setTimeout(() => {
      if (mio !== gettone) return;
      const st = statoPer(g);
      const d = g.tipo === "rl" ? M.decidiRL(st, S.cred, rnd)
        : M.decidi(g.tipo, st, rnd, { bluff: g.bluff, cred: S.cred });
      esegui(g, d.mossa);
    }, attesa);
  }

  function statoPer(g) {
    return {
      io: g.id, mie: g.mano, chiamata: S.chiamata,
      storia: S.storia.map(h => ({ id: h.id, chiamata: h.chiamata })),
      ordine: ordineDa(g.id).map(x => ({ id: x.id, carte: x.carte })),
    };
  }

  function esegui(g, mossa) {
    if (mossa === M.DUBITO) { g.fumetto = { tipo: "dubita" }; risolvi(g); return; }
    S.chiamata = mossa; S.chiChiama = g.id;
    S.storia.push({ id: g.id, chiamata: mossa });
    g.fumetto = { tipo: "chiama", chiamata: mossa };
    S.turno = prossimoVivo(g.id);
    calc.chiave = null;
    avanza();
  }

  function risolvi(dubitatore) {
    const tavolo = [];
    for (const g of vivi()) tavolo.push(...g.mano);
    const vera = M.vera(S.chiamata, tavolo);
    // le carte si scoprono: tutti aggiornano le Beta dei bluff
    const mani = {};
    for (const g of vivi()) mani[g.id] = g.mano;
    S.ultimoGiro = S.cred.osservaGiro(S.storia, mani);
    const perdente = vera ? dubitatore : S.giocatori[S.chiChiama];
    perdente.carte++;
    const fuori = perdente.carte >= 5;
    if (fuori) perdente.vivo = false;
    S.esito = { dubitatore: dubitatore.id, chiamante: S.chiChiama, chiamata: S.chiamata, vera, perdente: perdente.id, fuori };
    S.apre = fuori ? prossimoVivo(perdente.id) : perdente.id;
    S.fase = "svelato";
    if (perdente.umano && fuori) S.umanoFuori = true;
    if (vivi().length === 1) {
      S.fase = "fine";
      S.vincitore = vivi()[0].id;
      if (!S.contata) {
        const st = leggiStat();
        st[S.avversari].giocate++; if (S.vincitore === 0) st[S.avversari].vinte++;
        scriviStat(st); S.contata = true;
      }
    }
    render();
    if (S.fase === "svelato" && S.auto) {
      const mio = gettone;
      timer = setTimeout(() => { if (mio === gettone) nuovoGiro(); }, 1400);
    }
  }

  // ---------------------------------------------------------------- la mia chiamata
  function selDa(i) { const c = M.CHIAMATE[i]; return { cat: c.cat, p: c.p.slice() }; }
  function selIndice() { return sel ? M.indice(sel.cat, sel.p) : -1; }
  function preparaSelezione() {
    const i = selIndice();
    if (i <= S.chiamata) sel = S.chiamata < M.NC - 1 ? selDa(S.chiamata + 1) : null;
  }
  function mioTurno() { return S && S.fase === "turno" && S.giocatori[S.turno].umano; }
  const legale = i => i > S.chiamata;
  function scegliIndice(i) { if (mioTurno() && legale(i)) { sel = selDa(i); render(); } }

  function primaLegaleInCategoria(k) {
    for (let i = M.INIZIO_CAT[k]; i < M.INIZIO_CAT[k + 1]; i++) if (legale(i)) return i;
    return -1;
  }

  function renderMossa() {
    const attiva = mioTurno();
    $("mossa").classList.toggle("inattiva", !attiva);
    const cur = S.chiamata;
    // categorie
    let h = "";
    M.CATEGORIE.forEach((nome, k) => {
      const ok = attiva && primaLegaleInCategoria(k) >= 0;
      const prem = attiva && sel && sel.cat === k;
      h += `<button type="button" data-cat="${k}" aria-pressed="${prem}" ${ok ? "" : "disabled"}>${nome}</button>`;
    });
    $("categorie").innerHTML = h;
    // valori
    let v = "";
    if (attiva && sel) {
      const fila = (etich, voci) => `<div class="fila"><span>${etich}</span>${voci}</div>`;
      const chip = (txt, attr, ok, prem) =>
        `<button type="button" ${attr} aria-pressed="${prem}" ${ok ? "" : "disabled"}>${txt}</button>`;
      const k = sel.cat;
      if (k === 0 || k === 1 || k === 4 || k === 6) {
        let voci = "";
        for (let r = 0; r < 13; r++) voci += chip(M.VALORI[r], `data-a="${r}"`, legale(M.indice(k, [r])), sel.p[0] === r);
        v = fila("Valore", voci);
      } else if (k === 2 || k === 7) {
        let voci = "";
        for (let w = 0; w < 10; w++) voci += chip(M.VALORI[M.FINESTRE[w][4]], `data-a="${w}"`, legale(M.indice(k, [w])), sel.p[0] === w);
        v = fila("Fino al", voci);
      } else if (k === 3) {
        let v1 = "", v2 = "";
        for (let hh = 1; hh < 13; hh++) v1 += chip(M.VALORI[hh], `data-a="${hh}"`, legale(M.indice(3, [hh, hh - 1])), sel.p[0] === hh);
        for (let l = 0; l < 12; l++) v2 += chip(M.VALORI[l], `data-b="${l}"`, l < sel.p[0] && legale(M.indice(3, [sel.p[0], l])), sel.p[1] === l);
        v = fila("Coppia più alta", v1) + fila("Coppia più bassa", v2);
      } else {
        let v1 = "", v2 = "";
        for (let x = 0; x < 13; x++) v1 += chip(M.VALORI[x], `data-a="${x}"`, legale(M.indice(5, [x, x === 12 ? 11 : 12])), sel.p[0] === x);
        for (let y = 0; y < 13; y++) v2 += chip(M.VALORI[y], `data-b="${y}"`, y !== sel.p[0] && legale(M.indice(5, [sel.p[0], y])), sel.p[1] === y);
        v = fila("Tris di", v1) + fila("Coppia di", v2);
      }
    }
    $("valori").innerHTML = v;
    const i = selIndice();
    if (!S || S.fase !== "turno") $("anteprima").innerHTML = "";
    else if (!attiva) $("anteprima").innerHTML = `<span class="tenue">Tocca a ${esc(S.giocatori[S.turno].nome)}.</span>`;
    else if (i >= 0 && legale(i)) $("anteprima").innerHTML = `Chiamerai <b>${M.nome(i)}</b>`;
    else if (cur === M.NC - 1) $("anteprima").innerHTML = `Sopra la scala reale non si può andare: resta solo il dubbio.`;
    else $("anteprima").innerHTML = `<span class="tenue">Scegli una chiamata più alta di ${M.nome(cur)}.</span>`;
    $("chiama").disabled = !(attiva && i >= 0 && legale(i));
    $("dubito").disabled = !(attiva && cur >= 0);
  }

  $("categorie").addEventListener("click", e => {
    const b = e.target.closest("button[data-cat]");
    if (!b || !mioTurno()) return;
    const k = +b.dataset.cat;
    const i = primaLegaleInCategoria(k);
    if (i >= 0) { sel = selDa(i); render(); }
  });
  $("valori").addEventListener("click", e => {
    const b = e.target.closest("button");
    if (!b || !mioTurno() || !sel) return;
    const k = sel.cat;
    if (b.dataset.a !== undefined) {
      const a = +b.dataset.a;
      if (k === 3) {
        let l = sel.p[1] < a && legale(M.indice(3, [a, sel.p[1]])) ? sel.p[1] : -1;
        if (l < 0) for (let x = 0; x < a; x++) if (legale(M.indice(3, [a, x]))) { l = x; break; }
        sel = { cat: 3, p: [a, l] };
      } else if (k === 5) {
        let y = sel.p[1] !== a && legale(M.indice(5, [a, sel.p[1]])) ? sel.p[1] : -1;
        if (y < 0) for (let x = 0; x < 13; x++) if (x !== a && legale(M.indice(5, [a, x]))) { y = x; break; }
        sel = { cat: 5, p: [a, y] };
      } else sel = { cat: k, p: [a] };
    } else if (b.dataset.b !== undefined) {
      sel = { cat: k, p: [sel.p[0], +b.dataset.b] };
    }
    render();
  });
  $("chiama").addEventListener("click", () => {
    const i = selIndice();
    if (mioTurno() && legale(i)) esegui(S.giocatori[0], i);
  });
  $("dubito").addEventListener("click", () => {
    if (mioTurno() && S.chiamata >= 0) esegui(S.giocatori[0], M.DUBITO);
  });

  // ---------------------------------------------------------------- calcolatore
  function aggiornaCalcolo() {
    const io = S.giocatori[0];
    if (!io.vivo || S.fase !== "turno") return false;
    const chiave = S.giro + "|" + S.storia.length;
    if (calc.chiave === chiave) return true;
    const altri = ordineDa(0).filter(g => g.id !== 0).map(g => ({ id: g.id, carte: g.carte }));
    let K = 0;
    for (const g of altri) K += g.carte;
    const storia = S.storia.map(h => ({ id: h.id, chiamata: h.chiamata }));
    calc.esatte = M.probabilitaEsatte(io.mano, K);
    calc.ascolto = M.probabilitaBayes(io.mano, 0, altri, storia, S.cred, { S: 3000, rnd });
    calc.rl = null;
    if (typeof window.PESI_RL !== "undefined" && S.chiamata < M.NC - 1) {
      const st = Object.assign(statoPer(io), { storia });
      const o = M.osservaRL(st, calc.ascolto, calc.esatte, S.cred);
      calc.rl = { pi: M.politicaRL(o.s, o.A, window.PESI_RL.pesi), mosse: o.mosse, bluff: o.A.map(r => r[16] === 1) };
    }
    calc.chiave = chiave;
    return true;
  }

  function barre(i) {
    return `<div class="barra"><span>solo le tue carte</span><span class="traccia"><span class="riemp" style="width:${(calc.esatte[i] * 100).toFixed(1)}%"></span></span><span class="num">${pct(calc.esatte[i])}</span></div>` +
      `<div class="barra"><span>con le chiamate</span><span class="traccia"><span class="riemp ascolto" style="width:${(calc.ascolto[i] * 100).toFixed(1)}%"></span></span><span class="num">${pct(calc.ascolto[i])}</span></div>`;
  }

  function renderCalcolatore() {
    const corpo = $("calc-corpo");
    $("calc-on").checked = impost.calcolatore;
    if (!impost.calcolatore) { corpo.innerHTML = `<p class="calc-spento">Il calcolatore è spento: si gioca a occhio.</p>`; return; }
    if (!S) { corpo.innerHTML = `<p class="calc-spento">Inizia una partita: qui vedrai la probabilità che ogni chiamata sia vera.</p>`; return; }
    if (!S.giocatori[0].vivo) { corpo.innerHTML = `<p class="calc-spento">Sei fuori: il calcolatore torna alla prossima partita.</p>`; return; }
    if (!aggiornaCalcolo()) { corpo.innerHTML = `<p class="calc-spento">Giro finito. Le probabilità tornano con le nuove carte.</p>`; return; }
    const cur = S.chiamata;
    let h = "";
    if (cur >= 0) h += `<div class="misura"><div class="etich">Sul tavolo: <b>${M.nome(cur)}</b></div>${barre(cur)}</div>`;
    else h += `<div class="misura"><div class="etich">Nessuna chiamata sul tavolo.</div></div>`;
    const i = selIndice();
    if (mioTurno() && i >= 0 && i > cur) h += `<div class="misura"><div class="etich">La tua scelta: <b>${M.nome(i)}</b></div>${barre(i)}</div>`;
    if (mioTurno()) {
      const soglia = M.sogliaCampione(vivi().length);
      const p = calc.ascolto;
      let txt;
      if (cur >= 0 && (cur === M.NC - 1 || p[cur] < soglia)) txt = `dubiterebbe: la chiamata sul tavolo è sotto il ${Math.round(soglia * 100)}%.`;
      else {
        let best = -1, scelta = -1;
        for (let k = cur + 1; k < M.NC; k++) if (p[k] > best) best = p[k];
        for (let k = M.NC - 1; k > cur; k--) if (p[k] >= best - 1e-12) { scelta = k; break; }
        txt = `chiamerebbe <b>${M.nome(scelta)}</b>.`;
      }
      h += `<p class="consiglio">Un bayesiano al tuo posto ${txt}</p>`;
      if (calc.rl) {
        // le quattro mosse più probabili per l'agente, su tutte quelle permesse
        const ord = calc.rl.pi.map((q, j) => j).sort((x, y) => calc.rl.pi[y] - calc.rl.pi[x]).slice(0, 4)
          .filter(j => calc.rl.pi[j] >= 0.01);
        const testo = ord.map(j => {
          const m = calc.rl.mosse[j];
          const nome = m === M.DUBITO ? "dubito" : M.nome(m) + (calc.rl.bluff[j] ? " <i>(bluff)</i>" : "");
          return `<span class="mossa-rl">${nome} <b>${pctIntero(calc.rl.pi[j])}</b></span>`;
        });
        h += `<p class="consiglio rl">L'agente RL al tuo posto: ${testo.join(" · ")}</p>`;
      }
    }
    // rilanci più probabili
    const cand = [];
    for (let k = cur + 1; k < M.NC; k++) cand.push(k);
    cand.sort((a, b) => calc.ascolto[b] - calc.ascolto[a] || b - a);
    h += `<div class="etich tenue">Rilanci più probabili</div><ul class="rilanci"><li class="intest"><span></span><span>carte</span><span>chiamate</span></li>`;
    for (const k of cand.slice(0, 6)) {
      h += `<li><button type="button" data-i="${k}" ${mioTurno() ? "" : "disabled"}><span>${M.nome(k)}</span><span class="num">${pct(calc.esatte[k])}</span><span class="num">${pct(calc.ascolto[k])}</span></button></li>`;
    }
    h += `</ul><p class="nota">«Solo le tue carte» è esatta. «Con le chiamate» è una stima su 3000 mani simulate, come fanno i bayesiani: ogni chiamata conta tanto quanto è credibile chi l'ha fatta (vedi «Chi bluffa?»).</p>`;
    corpo.innerHTML = h;
  }
  // ---------------------------------------------------------------- chi bluffa?
  function curvaBeta(a, b) {
    const W = 120, H = 26, pts = [];
    let max = 0;
    const ys = [];
    for (let i = 0; i <= 60; i++) { const y = M.betaPdf(Math.min(0.999, Math.max(0.001, i / 60 * 0.8)), a, b); ys.push(y); if (y > max) max = y; }
    ys.forEach((y, i) => pts.push(`${(i / 60 * W).toFixed(1)},${(H - 1 - y / max * (H - 3)).toFixed(1)}`));
    return `<svg class="curva" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true"><polyline points="${pts.join(" ")}"/></svg>`;
  }
  function renderBluff() {
    const box = $("bluff-corpo");
    if (!S) { box.innerHTML = `<p class="calc-spento">Qui vedrai quanto bluffa ciascun giocatore, imparato giro dopo giro.</p>`; return; }
    if (!impost.calcolatore) { box.innerHTML = `<p class="calc-spento">Accendi il calcolatore per vedere le stime.</p>`; return; }
    let h = `<ul class="lista-bluff">`;
    for (const g of S.giocatori) {
      const [a, b] = S.cred.get(g.id);
      const m = a / (a + b), lo = M.betaQuantile(0.05, a, b), hi = M.betaQuantile(0.95, a, b);
      const oss = S.cred.osservazioni(g.id), bl = a - M.PRIORE[0];
      const tipo = etichettaTipo(g);
      h += `<li class="${g.vivo ? "" : "spento"}"><div class="riga-nome"><b>${esc(g.nome)}</b>${tipo}<span class="num">${pctIntero(m)}</span></div>` +
        `<div class="intervallo" title="intervallo al 90%: ${pctIntero(lo)}–${pctIntero(hi)}"><span class="banda" style="left:${(lo / 0.8 * 100).toFixed(1)}%;width:${(Math.max(0.01, hi - lo) / 0.8 * 100).toFixed(1)}%"></span><span class="punto" style="left:${(Math.min(m, 0.8) / 0.8 * 100).toFixed(1)}%"></span>${curvaBeta(a, b)}</div>` +
        `<div class="dettaglio">${oss ? `${bl} bluff su ${oss} ${oss === 1 ? "chiamata" : "chiamate"} con valori nuovi` : "ancora nessuna chiamata scoperta"}${g.umano ? " · così ti vedono gli altri" : ""}</div></li>`;
    }
    h += `</ul><p class="nota">Ognuno parte da una Beta(1, 9): un bluff ogni dieci chiamate. Quando le carte si scoprono, ogni chiamata che nominava valori nuovi senza averne una carta è un bluff (+1 sopra), le altre +1 sotto. La barra è l'intervallo al 90%, da 0 a 80%.</p>`;
    if (S.serata > 1) h += `<p class="nota">Partita ${S.serata} con gli stessi avversari: le stime vengono dalle partite precedenti.</p>`;
    box.innerHTML = h;
  }

  $("calc-corpo").addEventListener("click", e => {
    const b = e.target.closest("button[data-i]");
    if (b) scegliIndice(+b.dataset.i);
  });
  $("calc-on").addEventListener("change", e => { impost.calcolatore = e.target.checked; render(); });

  // ---------------------------------------------------------------- tavolo
  function renderTavolo() {
    const svela = S.fase !== "turno";
    const ev = S.esito ? M.CHIAMATE[S.esito.chiamata].valori : [];
    const classeCarta = c => svela && ev.indexOf(c >> 2) >= 0 ? (S.esito.vera ? "vera-ok" : "evidenzia") : "";
    // avversari, nell'ordine di gioco dopo di te
    let h = "";
    for (let k = 1; k < S.giocatori.length; k++) {
      const g = S.giocatori[k];
      const turno = S.fase === "turno" && S.turno === g.id;
      let carte = "";
      if (svela && g.mano.length) carte = g.mano.map(c => htmlCarta(c, "piccola " + classeCarta(c))).join("");
      else if (g.vivo) carte = Array.from({ length: g.carte }, () => `<div class="carta piccola dorso" aria-hidden="true"></div>`).join("");
      let fum = "", cls = "";
      const f = g.fumetto;
      if (f && f.tipo === "pensa") { fum = "ci pensa"; cls = "pensa"; }
      else if (f && f.tipo === "dubita") { fum = "Dubito!"; cls = "dubita"; }
      else if (f && f.tipo === "chiama") { fum = M.nome(f.chiamata); cls = "chiama"; }
      else if (g.vivo && S.fase === "turno" && S.apre === g.id && S.chiamata < 0) fum = "apre il giro";
      const stato = g.vivo ? `${g.carte} ${g.carte === 1 ? "carta" : "carte"}` : "fuori";
      const etich = S.avversari === "casuale" ? etichettaTipo(g)
        : g.tipo === "rl" ? `<span class="tag rl">RL</span>` : (S.avversari === "misto" ? `<span class="tag">pc</span>` : "");
      const q = impost.calcolatore ? `<span class="q" title="frequenza di bluff stimata">bluff ${pctIntero(S.cred.media(g.id))}</span>` : "";
      h += `<div class="seggio ${turno ? "di-turno" : ""} ${g.vivo || (svela && g.mano.length) ? "" : "fuori"}">` +
        `<div class="nome"><b>${esc(g.nome)}</b>${etich}<span>${stato}</span></div>${q}` +
        `<div class="carte">${carte}</div><div class="fumetto ${cls}">${esc(fum)}</div></div>`;
    }
    $("avversari").innerHTML = h;

    // la chiamata sul tavolo
    const chi = id => id === 0 ? "Tu" : S.giocatori[id].nome;
    if (S.chiamata < 0) {
      const ap = S.giocatori[S.apre];
      $("sul-tavolo").innerHTML = `<div class="chi">${ap.umano ? "Apri tu il giro." : esc(ap.nome) + " apre il giro."}</div><div class="cosa vuoto">nessuna chiamata</div>`;
    } else {
      $("sul-tavolo").innerHTML = `<div class="chi">${S.chiChiama === 0 ? "Hai chiamato" : esc(chi(S.chiChiama)) + " ha chiamato"}</div><div class="cosa">${M.nome(S.chiamata)}</div>`;
    }
    $("storia").innerHTML = S.storia.slice(0, -1).map(x => `<li><b>${esc(chi(x.id))}</b> ${M.nome(x.chiamata)}</li>`).join("");

    // esito del dubito
    const E = S.esito;
    if (E) {
      const d = S.giocatori[E.dubitatore], c = S.giocatori[E.chiamante], p = S.giocatori[E.perdente];
      const frase = (d.umano ? "Hai dubitato" : esc(d.nome) + " ha dubitato") + ` di «${M.nome(E.chiamata)}», chiamata ${c.umano ? "da te" : "da " + esc(c.nome)}.`;
      let perde;
      if (p.umano) perde = E.fuori ? "Perdi il giro e sei fuori." : `Perdi il giro: ora hai ${p.carte} carte.`;
      else perde = E.fuori ? `Perde ${esc(p.nome)}, che è fuori.` : `Perde ${esc(p.nome)}, che ora ha ${p.carte} carte.`;
      let bott = "";
      if (S.fase === "fine") {
        const v = S.giocatori[S.vincitore];
        perde += ` <b>${v.umano ? "Hai vinto la partita!" : esc(v.nome) + " vince la partita."}</b>`;
        bott = `<button type="button" class="primario" data-az="rivincita">Rivincita</button><button type="button" data-az="nuova">Nuova partita</button>`;
      } else if (S.umanoFuori && !S.auto) {
        bott = `<button type="button" class="primario" data-az="guarda">Guarda come finisce</button><button type="button" data-az="rivincita">Rivincita</button><button type="button" data-az="nuova">Nuova partita</button>`;
      } else if (!S.auto) {
        bott = `<button type="button" class="primario" data-az="giro">Prossimo giro</button>`;
      }
      let giro = "";
      if (S.ultimoGiro && S.ultimoGiro.length) {
        giro = `<ol class="giro-scoperto">` + S.ultimoGiro.map(x => {
          const t = x.bluff === null ? `<span class="tag appoggio" title="non nomina valori nuovi: si appoggia alle chiamate precedenti">appoggio</span>`
            : x.bluff ? `<span class="tag bluff">bluff</span>` : `<span class="tag onesta">coperta</span>`;
          return `<li><b>${esc(chi(x.id))}</b> ${M.nome(x.chiamata)} ${t}</li>`;
        }).join("") + `</ol>`;
      }
      let riv = S.fase === "fine" ? `<p class="tenue piccolo">La rivincita tiene gli stessi avversari: si ricordano dei tuoi bluff, e tu dei loro.</p>` : "";
      if (S.fase === "fine" && S.avversari === "casuale") {
        const elenco = S.giocatori.slice(1).map(g => `<li><b>${esc(g.nome)}</b> ${g.tipo === "rl" ? "agente RL" : g.tipo + ", propensione al bluff " + pctIntero(g.bluff)}` +
          ` <span class="tenue">(stima dei bluff: ${pctIntero(S.cred.media(g.id))})</span></li>`).join("");
        riv = `<div class="rivelazione"><p><b>Chi erano.</b></p><ul>${elenco}</ul></div>` + riv;
      }
      $("esito").innerHTML = `<p class="verdetto ${E.vera ? "vera" : "falsa"}">La chiamata è ${E.vera ? "vera" : "falsa"}.</p><p>${frase} ${perde}</p>${giro}<div class="bottoni">${bott}</div>${riv}`;
      $("esito").hidden = false;
    } else { $("esito").hidden = true; $("esito").innerHTML = ""; }

    // le mie carte
    const io = S.giocatori[0];
    $("mie-carte").innerHTML = io.mano.length ? io.mano.map(c => htmlCarta(c, classeCarta(c))).join("") : `<div class="carta vuota"></div>`;
    $("mie-info").textContent = io.vivo
      ? `Hai ${io.carte} ${io.carte === 1 ? "carta" : "carte"}: alla quinta sei fuori.`
      : "Sei fuori da questa partita.";
  }
  $("esito").addEventListener("click", e => {
    const b = e.target.closest("button[data-az]");
    if (!b) return;
    if (b.dataset.az === "giro") nuovoGiro();
    else if (b.dataset.az === "guarda") { S.auto = true; nuovoGiro(); }
    else if (b.dataset.az === "nuova") mostraPreparazione();
    else if (b.dataset.az === "rivincita") nuovaPartita(true);
  });

  // ---------------------------------------------------------------- scala delle chiamate
  const tela = $("scala"), tip = $("scala-tip");
  let geo = null;
  function posizione(i) {                                 // 0..1 lungo la scala
    const c = M.CHIAMATE[i].cat;
    const n = M.INIZIO_CAT[c + 1] - M.INIZIO_CAT[c];
    return (c + (i - M.INIZIO_CAT[c] + 0.5) / n) / 8;
  }
  function daPosizione(t) {
    const c = Math.max(0, Math.min(7, Math.floor(t * 8)));
    const n = M.INIZIO_CAT[c + 1] - M.INIZIO_CAT[c];
    const j = Math.max(0, Math.min(n - 1, Math.floor((t * 8 - c) * n)));
    return M.INIZIO_CAT[c] + j;
  }
  function disegnaScala() {
    const dpr = window.devicePixelRatio || 1;
    const W = tela.clientWidth, H = tela.clientHeight;
    if (!W || !H) return;
    tela.width = Math.round(W * dpr); tela.height = Math.round(H * dpr);
    const g = tela.getContext("2d");
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, W, H);
    const verticale = H > W;
    // la striscia dei gradini e lo spazio per le etichette
    geo = verticale
      ? { verticale, a0: H - 4, a1: 4, b0: W - 34, b1: W - 6 }      // asse: dal basso in alto
      : { verticale, a0: 4, a1: W - 4, b0: 30, b1: H - 10 };
    const lungo = t => geo.a0 + (geo.a1 - geo.a0) * t;
    const cur = S ? S.chiamata : -1;
    const p = (impost.calcolatore && S && S.fase === "turno" && S.giocatori[0].vivo && aggiornaCalcolo()) ? calc.ascolto : null;
    g.font = "12px 'Alegreya Sans', system-ui, sans-serif";
    g.textBaseline = "middle";
    for (let k = 0; k < 8; k++) {
      // etichetta e separatore della banda
      const m = lungo((k + 0.5) / 8);
      g.fillStyle = "#A9B9CB";
      if (verticale) { g.textAlign = "right"; g.fillText(ETICHETTE_SCALA[k], geo.b0 - 6, m); }
      else {
        g.textAlign = "center";
        g.font = "11px 'Alegreya Sans', system-ui, sans-serif";
        g.fillText((W < 620 ? ETICHETTE_BREVI : ETICHETTE_SCALA)[k], m, 12);
      }
      if (k > 0) {
        const s = lungo(k / 8);
        g.strokeStyle = "rgba(233,238,244,.35)"; g.lineWidth = 1;
        g.beginPath();
        if (verticale) { g.moveTo(geo.b0 - 4, s); g.lineTo(geo.b1, s); } else { g.moveTo(s, geo.b0 - 2); g.lineTo(s, geo.b1); }
        g.stroke();
      }
    }
    // i gradini
    for (let i = 0; i < M.NC; i++) {
      const c = M.CHIAMATE[i].cat;
      const n = M.INIZIO_CAT[c + 1] - M.INIZIO_CAT[c];
      const passo = Math.abs(geo.a1 - geo.a0) / 8 / n;
      const t = posizione(i);
      let alfa;
      if (i <= cur) alfa = 0.07;
      else if (p) alfa = 0.1 + 0.9 * p[i];
      else alfa = (i - M.INIZIO_CAT[c]) % 2 ? 0.28 : 0.4;
      g.fillStyle = `rgba(251,248,241,${alfa.toFixed(3)})`;
      const spessore = Math.max(1, passo - (passo > 3 ? 1 : 0));
      const centro = lungo(t);
      if (verticale) g.fillRect(geo.b0, centro - spessore / 2, geo.b1 - geo.b0, spessore);
      else g.fillRect(centro - spessore / 2, geo.b0, spessore, geo.b1 - geo.b0);
    }
    // segni: chiamata sul tavolo (arancio) e chiamata scelta (avorio)
    const segno = (i, colore, spesso) => {
      const m = lungo(posizione(i));
      g.strokeStyle = colore; g.lineWidth = spesso;
      g.beginPath();
      if (verticale) { g.moveTo(geo.b0 - 5, m); g.lineTo(geo.b1 + 3, m); } else { g.moveTo(m, geo.b0 - 4); g.lineTo(m, geo.b1 + 3); }
      g.stroke();
    };
    const i = S && mioTurno() ? selIndice() : -1;
    if (i > cur) segno(i, "#FBF8F1", 2);
    if (cur >= 0) segno(cur, "#EB6834", 3);
    tela.classList.toggle("cliccabile", !!(S && mioTurno()));
    tela.setAttribute("aria-label", cur >= 0 ? `Scala delle chiamate: sul tavolo ${M.nome(cur)}, gradino ${cur + 1} di 306` : "Scala delle chiamate: nessuna chiamata sul tavolo");
  }
  function indiceDaEvento(e) {
    if (!geo) return -1;
    const r = tela.getBoundingClientRect();
    const a = geo.verticale ? e.clientY - r.top : e.clientX - r.left;
    const t = (a - geo.a0) / (geo.a1 - geo.a0);
    if (t < 0 || t > 1) return -1;
    return daPosizione(t);
  }
  tela.addEventListener("mousemove", e => {
    const i = indiceDaEvento(e);
    if (i < 0) { tip.hidden = true; return; }
    let txt = M.nome(i);
    if (impost.calcolatore && S && S.fase === "turno" && S.giocatori[0].vivo && calc.ascolto) txt += ": " + pct(calc.ascolto[i]);
    tip.textContent = txt;
    tip.hidden = false;
    const larg = tip.offsetWidth;
    tip.style.left = Math.max(6, Math.min(window.innerWidth - larg - 6, e.clientX - larg - 14)) + "px";
    tip.style.top = (e.clientY - 14) + "px";
  });
  tela.addEventListener("mouseleave", () => { tip.hidden = true; });
  tela.addEventListener("click", e => { const i = indiceDaEvento(e); if (i >= 0) scegliIndice(i); });
  window.addEventListener("resize", () => disegnaScala());

  // ---------------------------------------------------------------- render
  function renderStat() {
    const st = leggiStat();
    const parti = [];
    if (st.computer.giocate) parti.push(`contro i computer ${st.computer.vinte} su ${st.computer.giocate}`);
    if (st.rl.giocate) parti.push(`contro l'RL ${st.rl.vinte} su ${st.rl.giocate}`);
    if (st.misto.giocate) parti.push(`misti ${st.misto.vinte} su ${st.misto.giocate}`);
    if (st.casuale.giocate) parti.push(`casuali ${st.casuale.vinte} su ${st.casuale.giocate}`);
    $("statistiche").textContent = parti.length ? "Partite vinte: " + parti.join(" · ") : "";
  }
  function render() {
    renderStat();
    if (S) { renderTavolo(); renderMossa(); }
    renderCalcolatore();
    renderBluff();
    disegnaScala();
  }

  // ---------------------------------------------------------------- preparazione
  function mostraPreparazione() {
    gettone++; clearTimeout(timer);
    S = null; sel = null;
    $("partita").hidden = true;
    $("preparazione").hidden = false;
    const f = $("form-prep");
    f.num.value = impost.n; $("num-val").textContent = impost.n;
    f.calcolatore.checked = impost.calcolatore;
    for (const r of f.avversari) r.checked = r.value === impost.avversari;
    for (const r of f.livello) r.checked = r.value === impost.livello;
    for (const r of f.bluff) r.checked = +r.value === impost.bluff;
    for (const r of f.velocita) r.checked = +r.value === impost.velocita;
    aggiornaForm();
    render();
  }
  function aggiornaForm() {
    const f = $("form-prep");
    $("opz-computer").hidden = f.avversari.value === "rl" || f.avversari.value === "casuale";
  }
  $("form-prep").addEventListener("change", aggiornaForm);
  $("form-prep").num.addEventListener("input", e => { $("num-val").textContent = e.target.value; });
  $("form-prep").addEventListener("submit", e => {
    e.preventDefault();
    const f = e.target;
    impost = {
      n: +f.num.value,
      avversari: f.avversari.value,
      livello: f.livello.value,
      bluff: +f.bluff.value,
      velocita: +f.velocita.value,
      calcolatore: f.calcolatore.checked,
    };
    nuovaPartita(false);
  });
  $("nuova").addEventListener("click", mostraPreparazione);
  if (typeof window.PESI_RL === "undefined") {
    for (const r of $("form-prep").avversari) if (r.value !== "computer") r.disabled = true;
  }

  mostraPreparazione();
})();
