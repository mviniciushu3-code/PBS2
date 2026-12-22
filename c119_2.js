/* ======================================================================
   ENGINE DE DOUBLES — 2 Pokémon ativos por lado, alvos, golpes em área,
   ordem de até 4 ações por turno, trocas/pivôs e substituições ao fim do turno.
   Reaproveita o cálculo de dano (computeBattleDamage) e os helpers do Singles.
   ====================================================================== */
const DBL_STATUS_MOVES = {
  'helping hand': { Name:'Helping Hand', Type:'Normal', Category:'Status', Accuracy:101, PP:20, IsStatus:true },
  'follow me': { Name:'Follow Me', Type:'Normal', Category:'Status', Accuracy:101, PP:20, IsStatus:true },
  'rage powder': { Name:'Rage Powder', Type:'Bug', Category:'Status', Accuracy:101, PP:20, IsStatus:true },
  'wide guard': { Name:'Wide Guard', Type:'Rock', Category:'Status', Accuracy:101, PP:10, IsStatus:true },
  'trick room': { Name:'Trick Room', Type:'Psychic', Category:'Status', Accuracy:101, PP:5, IsStatus:true },
  'tailwind': { Name:'Tailwind', Type:'Flying', Category:'Status', Accuracy:101, PP:15, IsStatus:true },
};
const DBL_ALL_ADJ = new Set(['earthquake','magnitude','bulldoze','explosion','self-destruct','misty explosion','surf','discharge','lava plume','sludge wave','brutal swing','boomburst','mind blown','searing shot','parabolic charge','petal blizzard']);
const DBL_BOOSTS = {
  'swords dance': [['Atk',2]], 'nasty plot': [['SpA',2]], 'bulk up': [['Atk',1],['Def',1]], 'calm mind': [['SpA',1],['SpD',1]],
  'shell smash': [['Def',-1],['SpD',-1],['Atk',2],['SpA',2],['Spe',2]],
};
const D = { ui: { pick: null }, ctx: null, cpuTaken: null };

/* ---------- helpers de estado ---------- */
const dEmptyStg = () => ({Atk:0,Def:0,SpA:0,SpD:0,Spe:0,Acc:0,Eva:0});
const dP = idx => battle.sharedPrepared[idx];
const dS = sd => battle.sides[sd];
const dOpp = sd => sd === 'A' ? 'B' : 'A';
const dHuman = sd => sd === 'A' || battle.mode === 'pvp';
function dStg(sd, idx){ const S = dS(sd); return S.stg[idx] || (S.stg[idx] = dEmptyStg()); }
function dAlive(sd, idx){ return idx != null && dS(sd).hp[idx] > 0; }
function dActives(sd){ const S = dS(sd); return S.active.map((idx, slot) => ({ idx, slot })).filter(x => x.idx != null && S.hp[x.idx] > 0 && !isCommanding(sd, x.idx)); }   // Beta 144: Tatsugiri no Commander não está em campo (Champions)
// ===== Beta 144: Commander (Showdown data/abilities.ts + conditions.ts commanding/commanded; Champions scripts.ts) — só Duplas.
//  Tatsugiri (Commander) com Dondozo aliado em campo: entra na boca dele (vol.commanding = Dondozo), Dondozo ganha +2 em Atk/Def/SpA/SpD/Spe
//  (vol.commanded = Tatsugiri). Tatsugiri não age nem é alvo (Champions: não está mais em campo; golpes do oponente nele vão para o Dondozo,
//  golpes de alcance no lado do Dondozo viram de alvo único). Os dois não trocam nem são arrastados. Se o Dondozo cair, o Tatsugiri sai da boca. =====
function isCommanding(sd, idx){ return !!battle && battle.format === 'doubles' && idx != null && volPeek(sd, idx).commanding != null; }
function isCommanded(sd, idx){ return !!battle && battle.format === 'doubles' && idx != null && volPeek(sd, idx).commanded != null; }
function commanderLocked(sd, idx){ return isCommanding(sd, idx) || isCommanded(sd, idx); }
function baseSpeciesKey(p){ return normKey(spName(p)).split(/[- ]/)[0]; }
function commanderCheck(sd){
  if(!battle || battle.format !== 'doubles' || !battle.sides || !battle.sides[sd]) return;
  const S = dS(sd);
  S.active.forEach(i => {   // Tatsugiri sai da boca se o Dondozo não está mais em campo
    if(i == null) return; const v = volPeek(sd, i);
    if(v.commanding != null && !(S.hp[i] > 0 && S.active.includes(v.commanding) && S.hp[v.commanding] > 0)){ delete volOf(sd, i).commanding; if(S.hp[i] > 0) dLog(`<b>${dP(i).name}</b> saiu da boca do Dondozo.`); }
  });
  S.active.forEach(i => {
    if(i == null || S.hp[i] <= 0 || isCommanding(sd, i)) return;
    const p = dP(i); if(!p || abOf(sd, i) !== 'commander' || baseSpeciesKey(p) !== 'tatsugiri' || p.transformed) return;
    const j = S.active.find(k => k != null && k !== i && S.hp[k] > 0); if(j == null) return;
    const q = dP(j); if(!q || baseSpeciesKey(q) !== 'dondozo' || isCommanded(sd, j)) return;
    volOf(sd, i).commanding = j; volOf(sd, j).commanded = i;
    dLog(`<b>${p.name}</b> entrou na boca de <b>${q.name}</b> (Commander)!`);
    dWith(sd, j, () => { const t = ['Atk','Def','SpA','SpD','Spe'].map(k => changeStage(sd, k, 2)).filter(Boolean).map(fmtStageChange).filter(Boolean).join(', '); if(t) dLog(`${q.name}: ${t}.`); });
    if(D.ctx && D.ctx.order) D.ctx.order.forEach(z => { if(z.side === sd && z.idx === i && !z.done) z._cmdCancel = true; });   // a ação do Tatsugiri neste turno é cancelada
  });
}
// Order Up (Champions): com o Tatsugiri na boca e em campo, o Dondozo ganha +1 conforme a forma (Curly Atk, Droopy Def, Stretchy Spe).
function orderUpBoost(sd, idx){
  const t = volPeek(sd, idx).commanded; if(t == null || !dS(sd).active.includes(t) || dS(sd).hp[t] <= 0) return '';
  const f = normKey(spName(dP(t))), st = /droopy/.test(f) ? 'Def' : /stretchy/.test(f) ? 'Spe' : 'Atk';
  let txt = ''; dWith(sd, idx, () => { txt = fmtStageChange(changeStage(sd, st, 1)); });
  return txt ? `${dP(idx).name}: ${txt} (Order Up).` : '';
}
function dBench(sd){ const S = dS(sd); return S.roster.filter(i => S.hp[i] > 0 && !S.active.includes(i)); }
function dNm(sd, idx){ const p = dP(idx); return `<b>${p ? p.name : '?'}</b>`; }
function dStatusMove(name){ const k = normKey(name); return STATUS_MOVES[k] || HARDCODED_STATUS_MOVES[k] || DBL_STATUS_MOVES[k] || null; }
// head (opcional): só o cabeçalho da linha ("X usou Y!"). Ele aparece JUNTO com a animação de HP;
// o resto da linha (% de HP perdido etc.) só aparece quando a animação termina.
function dLog(html, head){
  if(!battle._tl){ battle._tl = dNewTL(battle.turn); battle.log.push(battle._tl); }
  cpSettle(html); battle._tl.lines.push(html); battle._tl.heads.push(head || null); battle._tl.snaps.push(dViewSnap()); battle._dpend = battle._tl;
  (battle._tl.atts || (battle._tl.atts = [])).length = battle._tl.lines.length - 1; battle._tl.atts.push(battle._curAtt ? { sd: battle._curAtt.sd, slot: battle._curAtt.slot } : null);   // quem está agindo nesta linha (para deslizar o card no celular)
}
// Linha de entrada em campo (troca / envio). O dEnter logo em seguida faz essa linha já mostrar quem entrou, com o HP
// de ANTES das armadilhas — assim a barra anima o dano de cada hazard na linha seguinte.
function dLogEntry(html, slow){ dLog(html); battle._entryMark = battle._tl.lines.length - 1; if(slow) (battle._tl.slow || (battle._tl.slow = {}))[battle._entryMark] = true; }   // slow: arrasto — o Pokémon novo aparece um pouco depois da linha
// Beta 135: Future Sight / Doom Desire com berry de resistência — a linha aparece, o item some um pouco depois e só então o HP anima
function dFutBerryMark(){ const b = battle._futBerry; if(!b || !battle._tl) return; (battle._tl.berryAt || (battle._tl.berryAt = {}))[battle._tl.lines.length - 1] = { sd: b.sd, idx: b.idx }; battle._futBerry = null; }
function dNewTL(turn){
  const tl = { turn, lines: [], heads: [], snaps: [], atts: [], actions: [], hp0: dViewSnap() };
  const op = tl.actions.push;   // cada cálculo guarda a linha do log em que aparece (_line): o painel Cálculo acompanha a animação
  tl.actions.push = function(...xs){ xs.forEach(x => { if(x && typeof x === 'object' && x._line == null) x._line = tl.lines.length; }); return op.apply(this, xs); };
  return tl;
}
function dViewSnap(){
  const o = {};
  ['A','B'].forEach(sd => {
    const S = battle.sides[sd], hp = {}, st = {}, sub = {}, stg = {}, rech = {}, semi = {}, cur = {}, iu = {}, it = {};
    S.roster.forEach(i => { hp[i] = cpLess(sd, i, S.hp[i]); st[i] = S.status[i] || 'Healthy'; });
    S.active.forEach(i => { if(i == null) return; iu[i] = !!(S.itemUsed && S.itemUsed[i]); { const _p = battle.sharedPrepared[i]; it[i] = _p ? { item: _p.item, itemReal: _p.itemReal } : null; } sub[i] = S.subs[i] || 0; cur[i] = isCursed(S, i); stg[i] = Object.assign({}, S.stg[i] || dEmptyStg()); rech[i] = !!S.rech[i]; semi[i] = S.semis[i] ? Object.assign({}, S.semis[i]) : null; });
    const vol = {}, slc = {}, frc = {}, txc = {}, rs = {};
    S.active.forEach(i => { if(i == null) return; vol[i] = S.vol && S.vol[i] ? JSON.parse(JSON.stringify(S.vol[i])) : {}; slc[i] = (S.sleepCounter || {})[i] || 0; rs[i] = (S.restSleep || {})[i] || 0; frc[i] = (S.frozenCounter || {})[i] || 0; txc[i] = (S.toxicCounter || {})[i] || 0; });
    o[sd] = { hp, st, sub, stg, rech, semi, cur, iu, it, vol, slc, frc, txc, rs, a: S.active.slice(), ros: S.roster.slice(), rn: Object.assign({}, S.rageN || {}), fc: faintCountNow(S) };   // Beta 145: Rage Fist / Last Respects
  });
  o.mg = Object.assign({}, battle.megaOv || {});
  o.ill = Object.assign({}, battle.illusion || {});   // Beta 142: Illusion acompanha o log
  { const pp = {}; Object.keys(o.mg).forEach(k => { pp[k] = (battle._ppHold && battle._ppHold[k]) || battle.sharedPrepared[k]; }); Object.defineProperty(o, '_pp', { value: pp, enumerable: false }); }   // Beta 114
  o.env = { weather: battle.weather, terrain: battle.terrain, wi: battle.weatherInfo ? Object.assign({}, battle.weatherInfo) : null, ti: battle.terrainInfo ? Object.assign({}, battle.terrainInfo) : null, tr: battle.trickRoom, tw: Object.assign({}, battle.tailwind) };
  return o;
}
function dViewApply(v){
  const sv = {};
  ['A','B'].forEach(sd => {
    const S = battle.sides[sd], w = v[sd];
    sv[sd] = { hp: S.hp, status: S.status, active: S.active, subs: S.subs, stg: S.stg, rech: S.rech, semis: S.semis, curse: S.curse, api: S.activePokeIdx };
    S.hp = Object.assign({}, S.hp, w.hp); S.status = Object.assign({}, S.status, w.st); S.active = w.a.slice();
    S.subs = Object.assign({}, S.subs, w.sub); S.stg = Object.assign({}, S.stg, w.stg); S.rech = Object.assign({}, S.rech, w.rech);
    S.semis = Object.assign({}, S.semis); Object.keys(w.semi).forEach(k => { S.semis[k] = w.semi[k]; });
    { const c = Object.assign({}, S.curse || {}); Object.keys(w.cur || {}).forEach(k => { if(w.cur[k]) c[k] = true; else delete c[k]; }); S.curse = c; }
    dSyncActive(sd);
  });
  const e0 = { weather: battle.weather, terrain: battle.terrain, wi: battle.weatherInfo, ti: battle.terrainInfo, tr: battle.trickRoom, tw: battle.tailwind };
  const e = v.env;
  battle.weather = e.weather; battle.terrain = e.terrain; battle.weatherInfo = e.wi; battle.terrainInfo = e.ti; battle.trickRoom = e.tr; battle.tailwind = e.tw;
  return () => {
    ['A','B'].forEach(sd => { const S = battle.sides[sd], o = sv[sd]; S.hp = o.hp; S.status = o.status; S.active = o.active; S.subs = o.subs; S.stg = o.stg; S.rech = o.rech; S.semis = o.semis; S.curse = o.curse; S.activePokeIdx = o.api; });
    battle.weather = e0.weather; battle.terrain = e0.terrain; battle.weatherInfo = e0.wi; battle.terrainInfo = e0.ti; battle.trickRoom = e0.tr; battle.tailwind = e0.tw;
  };
}
function dHpDelta(v0, v1){
  let d = 0;
  ['A','B'].forEach(sd => {
    const ids = new Set([...(v0[sd].a || []), ...(v1[sd].a || [])].filter(i => i != null));
    ids.forEach(i => { const x = v0[sd].hp[i], y = v1[sd].hp[i]; if(x !== undefined && y !== undefined && !(x <= 0 && y > 0)) d = Math.max(d, Math.abs(y - x)); });
  });
  return d;
}
// Apresentação do log em Doubles: igual ao Singles — primeiro anima o HP, depois aparece a linha do log, uma por vez.
function dQueuePres(tl){
  if(!battle || !tl) return;
  if(battleFastMode){ tl._shown = tl.lines.length; return; }
  const from = tl._shown || 0;
  if(tl.lines.length <= from) return;
  cancelPresentation();
  const startView = from > 0 ? tl.snaps[from - 1] : (tl.hp0 || tl.snaps[0]);
  dpres = { log: tl, base: from > 0 ? startView : null, shown: from, view: startView, phase: 'hp', token: ++presToken, timer: null };
  const tk = dpres.token; dpres._v0 = startView;
  dpres.timer = btTimeout(() => dPresStep(tk), 350);
}
function dStatusLater(token, p, at){
  const ix = at === undefined ? p.shown - 1 : at;
  if(at === undefined && p._stAt === ix) return;   // v1.1.10: já agendado quando a linha apareceu (fase 'text')
  p._stAt = ix;
  const sn = p.log.snaps && p.log.snaps[ix]; if(!sn) return;
  const w = JSON.parse(JSON.stringify(sn)); if(sn._pp) Object.defineProperty(w, '_pp', { value: sn._pp, enumerable: false });   // Beta 114
  const _go = () => { const _bw = fxLeft() - 30; if(_bw > 0){ btTimeout(_go, _bw); return; }   // v1.1.34: não redesenha o card com a pokébola no ar
    if(dpres === p && p.token === token){ const _w0 = fxStages(p, p.log, true); p.stView = w; renderBattle(); fxStatDiff(_w0, fxStages(p, p.log, true), p.log.lines[ix]); } };
  btTimeout(_go, STATUS_SHOW_DELAY);
}
// Beta 136: item consumido só some do card um pouco DEPOIS da linha do log (Doubles) — mesma regra do Singles
function dViewCopy(v){ const o = JSON.parse(JSON.stringify(v)); if(v._pp) Object.defineProperty(o, '_pp', { value: v._pp, enumerable: false }); return o; }
function dIuHold(p, nv){
  if(!p || !p.view || !nv) return nv;
  if(p._iuP && p._iuP.t){ clearTimeout(p._iuP.t); p._iuP = null; }
  let out = nv;
  ['A','B'].forEach(sd => { const a = p.view[sd], b = out[sd]; if(!a || !b || !b.iu) return;
    Object.keys(b.iu).forEach(i => { if(!b.iu[i] || !a.iu || a.iu[i] !== false) return;
      if(out === nv) out = dViewCopy(nv); out[sd].iu[i] = false; ((p._iuP || (p._iuP = { s: [] })).s).push([sd, i]); }); });
  return out;
}
function dIuRelease(token, p, ms){
  const P = p && p._iuP; if(!P || P.t) return;
  P.t = btTimeout(() => { if(dpres !== p || p.token !== token || p._iuP !== P) return; p._iuP = null;
    if(!p.view) return; const v = dViewCopy(p.view); let ch = false;
    P.s.forEach(([sd, i]) => { if(v[sd] && v[sd].iu && v[sd].iu[i] === false){ v[sd].iu[i] = true; ch = true; } });
    if(ch){ p.view = v; renderBattle(); } }, ms || 450);
}
function dPresStep(token){
  const p = dpres; if(!p || p.token !== token || !battle) return;
  if(!__bgRun && uiBusy()){ p.timer = btTimeout(() => dPresStep(token), 150); return; }
  if(!p._go){ const _w = Math.max(__hpAnimUntil - performance.now(), fxLeft()); if(_w > 0){ p.timer = btTimeout(() => dPresStep(token), _w + 60); return; } p._go = true; }   // v1.1.22: idem presStep
  const tl = p.log; let delay = 0;
  { const _w = Math.max(fxHold(), p.phase === 'hp' && tl.mh && tl.mh[p.shown] ? fxPopLeft() : 0); if(_w > 0){ p.timer = btTimeout(() => dPresStep(token), _w + 30); return; } }   // v1.1.31: idem presStep
  const _rcl = nv => { const L = []; ['A','B'].forEach(k => (((p.view || {})[k] || {}).a || []).forEach((i, slot) => { if(i != null && nv[k] && !(nv[k].a || []).includes(i) && (nv[k].a || [])[slot] != null && p.view[k].hp[i] > 0) L.push({ sd: k, slot }); })); return L; };   // v1.1.29: quem sai (vivo) volta para a pokébola antes
  if(p.phase === 'swap' && p.next && !p.next._rc){ Object.defineProperty(p.next, '_rc', { value: true, enumerable: false, writable: true }); const w = fxRecall(_rcl(p.next)); if(w){ p.timer = btTimeout(() => dPresStep(token), w); return; } }
  if(p.phase === 'swap'){   // arrasto (Roar, Dragon Tail...): a linha já apareceu; agora o Pokémon novo entra no card
    p.view = p.next; p.next = null; p.phase = 'hp'; dblPresScrollReq = p.swapReq || null; p.swapReq = null; renderBattle();
    p.timer = btTimeout(() => dPresStep(token), 1000); return;
  }
  if(p.shown >= tl.lines.length){ tl._shown = tl.lines.length; dpres = null; renderBattle(); presFlushDeferred(); return; }
  const _mfx = i => { const f = tl.mvfx && tl.mvfx[i]; return f ? fxMove(f.mk, f, f.tg, f.k) : 0; };   // v1.1.29: animação do golpe — a linha (só o cabeçalho) aparece junto; o HP cai quando ela acerta
  const _nfx = i => { const f = tl.fxn && tl.fxn[i]; if(!f || p._nA === i) return 0; p._nA = i; return Math.max(0, ...f.map(x => fxNote(x[0], x[1], x[2]))); };   // v1.1.34: Missed / Critical Hit
  if(p.phase === 'hp' && tl.mvfx && tl.mvfx[p.shown] && !tl.mvfx[p.shown].hdr && p._fxA !== p.shown && moveFxHas(tl.mvfx[p.shown].mk)){ p._fxA = p._bA = p.shown; renderBattle(); p.timer = btTimeout(() => dPresStep(token), _mfx(p.shown)); return; }
  // Beta 135: berry de resistência — 1) a linha do log com a berry (HP ainda sem o dano), 2) um pouco depois o item some do card, 3) o HP anima
  if(p.phase === 'hp' && tl.berryAt && tl.berryAt[p.shown] && p._bDone !== p.shown){
    if(p._bA !== p.shown){ p._bA = p.shown; renderBattle(); p.timer = btTimeout(() => dPresStep(token), 450); return; }
    p._bDone = p.shown; const b = tl.berryAt[p.shown], v0 = p.view;
    if(v0 && v0[b.sd]){ const v = JSON.parse(JSON.stringify(v0)); if(v0._pp) Object.defineProperty(v, '_pp', { value: v0._pp, enumerable: false }); v[b.sd].iu = Object.assign({}, v[b.sd].iu || {}, { [b.idx]: true }); p.view = v; renderBattle(); }
    p.timer = btTimeout(() => dPresStep(token), 500); return;
  }
  if(p.phase === 'hp'){
    const nv = dIuHold(p, tl.snaps[p.shown] || p.view);
    const changed = JSON.stringify(nv) !== JSON.stringify(p.view);
    const d = dHpDelta(p.view, nv);
    // Celular: o card desliza sozinho até o Pokémon que está recebendo o dano (só quando UM Pokémon em campo perde HP).
    // Também desliza até o Pokémon que está USANDO o golpe (atacante). Se atacante e alvo estão na mesma fileira (golpe no aliado), vale o alvo.
    { const hit = [];
      ['A','B'].forEach(k => (nv[k].a || []).forEach((i, slot) => { if(i == null) return; const x = p.view[k].hp[i], y = nv[k].hp[i]; if(x !== undefined && y !== undefined && y < x) hit.push({ sd: k, slot }); }));
      const att = (tl.atts && tl.atts[p.shown]) || null, reqs = [];
      if(att) reqs.push(att);
      if(hit.length === 1) reqs.push(hit[0]);
      // Nocauteado nesta linha e Pokémon que entrou em campo: o card desliza até ele (por último, então vale sobre os outros pedidos da fileira)
      ['A','B'].forEach(k => (nv[k].a || []).forEach((i, slot) => { if(i == null) return; const x = p.view[k].hp[i], y = nv[k].hp[i]; if(x > 0 && y !== undefined && y <= 0) reqs.push({ sd: k, slot }); }));
      ['A','B'].forEach(k => (nv[k].a || []).forEach((i, slot) => { if(i != null && ((p.view[k] || {}).a || [])[slot] !== i) reqs.push({ sd: k, slot }); }));
      if(reqs.length) dblPresScrollReq = reqs; }
    // Entrou outro Pokémon em campo: o card troca e a linha do log aparece NO MESMO instante.
    const swap = ['A','B'].some(k => JSON.stringify((p.view[k] || {}).a || []) !== JSON.stringify((nv[k] || {}).a || []));
    if(swap && !(d === 0 && tl.slow && tl.slow[p.shown]) && p._rcA !== p.shown){ p._rcA = p.shown; const L = _rcl(nv), w = fxRecall(L); if(w){ if(L.some(x => x.sd === 'B')) (p._cpuW || (p._cpuW = {}))[p.shown] = true; dblPresScrollReq = null; p.timer = btTimeout(() => dPresStep(token), w); return; } }
    if(swap && battle.mode === 'pvc' && JSON.stringify((p.view.B || {}).a || []) !== JSON.stringify((nv.B || {}).a || []) && !(p._cpuW && p._cpuW[p.shown])){   // CPU vai mandar um Pokémon: pausa antes
      (p._cpuW || (p._cpuW = {}))[p.shown] = true; dblPresScrollReq = null; p.timer = btTimeout(() => dPresStep(token), CPU_ENTRY_PAUSE); return; }
    const slow = swap && d === 0 && tl.slow && tl.slow[p.shown];
    if(slow){ p.next = nv; p.swapReq = dblPresScrollReq; dblPresScrollReq = null; p.shown++; dStatusLater(token, p); dIuRelease(token, p); p.phase = 'swap'; renderBattle(); p.timer = btTimeout(() => dPresStep(token), 1400); return; }   // arrasto: primeiro a linha do log, depois o Pokémon novo
    { const _hv = p.view, _hx = tl.lines[p.shown]; if(d > 0 && hurtKind(_hx)) setTimeout(() => fxHurt(_hv, nv, _hx, true), 0); }   // v1.4.0: idem presStep
    p.view = nv; p.phase = 'text';
    if(changed && swap && d === 0){ p.shown++; dStatusLater(token, p); p.phase = 'hp'; renderBattle(); dIuRelease(token, p); delay = 700; }
    else if(changed){ renderBattle(); delay = d > 0 ? hpAnimDur(d) + 300 : ((tl.form && tl.form[p.shown]) ? 0 : 250); delay = Math.max(delay, _nfx(p.shown));
      if(!(tl.heads && tl.heads[p.shown])){ const _ix = p.shown; if(d > 0) btTimeout(() => { if(dpres === p && p.token === token) dStatusLater(token, p, _ix); }, hpAnimDur(d)); else dStatusLater(token, p, _ix); } }   // v1.1.10: linha sem cabeçalho já está na tela => status/voláteis 300 ms depois DELA (igual ao Singles)   // Beta 94: troca de forma sem pausa vazia
  } else { p.shown++; dStatusLater(token, p); p.phase = 'hp'; renderBattle(); dIuRelease(token, p, 250); delay = 700; if(tl.mvfx && tl.mvfx[p.shown - 1] && tl.mvfx[p.shown - 1].hdr) delay = Math.max(delay, _mfx(p.shown - 1)); delay = Math.max(delay, _nfx(p.shown - 1)); }   // a linha já estava na tela desde a fase 'hp'
  delay = Math.max(delay, faintLeft(), fxLeft());
  p.timer = btTimeout(() => dPresStep(token), delay);
}
function dRenderPres(){
  const tl0 = battle && battle._dpend;
  if(tl0){ battle._dpend = null; dQueuePres(tl0); }
  if(dpres && (!battle || !battle.log.includes(dpres.log))) cancelPresentation();
  const cont0 = document.getElementById('battleContent');
  if(!battle || !dpres){ renderBattleInner(); if(cont0) cont0.classList.remove('pres-lock'); return; }
  const _real = battle, _F = presFrozenFor(dpres.log, _real);
  if(_F){
    // REGRA 13: estado de antes do turno; só HP, substitutos e os Pokémon em campo seguem o log.
    // v1.1.25: equipe inteira nocauteada (Modo Infinito) — até alguém entrar, o lado continua com quem estava em campo (senão o bloco todo some por um instante)
    const v = (() => { const w = dpres.view; if(!w) return w; const L = dpres._lastA || (dpres._lastA = {}); let o = w;
      ['A','B'].forEach(sd => { const x = w[sd]; if(!x || !x.a) return; if(x.a.some(i => i != null)){ L[sd] = x.a.slice(); return; } if(!L[sd]) return;
        const hp = Object.assign({}, x.hp); L[sd].forEach(i => { if(i != null) hp[i] = 0; }); if(o === w) o = Object.assign({}, w); o[sd] = Object.assign({}, x, { a: L[sd].slice(), hp }); });
      return o; })();
    _F.log = _real.log.map(t => {
      if(t !== dpres.log) return t;
      const ls = t.lines.slice(0, dpres.shown);
      if((dpres.phase === 'text' || dpres._bA === dpres.shown) && t.heads && (t.heads[dpres.shown] || t.lines[dpres.shown])) ls.push(t.heads[dpres.shown] || t.lines[dpres.shown]);   // Beta 133: sem cabeçalho = a linha inteira junto com a animação de HP
      return Object.assign({}, t, { lines: ls, actions: (t.actions || []).filter(a => a._line == null || a._line < dpres.shown) });   // Cálculo: só o que já apareceu
    });
    _F.need = null; _F.await = null; _F.finished = false; _F.winner = null;
    // Nocaute: o card só mostra "Nocauteado" depois da linha do log que o anuncia (a barra de HP chega a 0 antes)
    { const shownV = dpres.shown > 0 ? (dpres.log.snaps || [])[dpres.shown - 1] : (dpres.log.hp0 || null); _F._koPending = new Set();
      if(v) ['A','B'].forEach(sd => { const w = v[sd], w0 = shownV && shownV[sd]; if(!w) return; Object.keys(w.hp || {}).forEach(i => { if(w.hp[i] <= 0 && !(w0 && w0.hp && w0.hp[i] !== undefined && w0.hp[i] <= 0)) _F._koPending.add(sd + ':' + i); }); }); }
    battle = _F;
    try {
      ['A','B'].forEach(sd => { const S = _F.sides[sd], w = v && v[sd]; if(!w) return;
        { const _a0 = (dpres.log.hp0 && dpres.log.hp0[sd] && dpres.log.hp0[sd].a) || S.active || [];   // v1.1.10: quem entra em campo chega com o contador do Badly Poisoned zerado
          (w.a || []).forEach(i => { if(i != null && !_a0.includes(i)) S.toxicCounter = Object.assign({}, S.toxicCounter, { [i]: (w.txc || {})[i] || 0 }); }); }
        S.hp = Object.assign({}, S.hp, w.hp); S.active = w.a.slice(); S.subs = Object.assign({}, S.subs, w.sub);
        { const _w = (dpres.stView && dpres.stView[sd]) || (dpres.log.hp0 && dpres.log.hp0[sd]);   // v1.1.10: substituto novo só depois da linha do log (como os voláteis)
          if(_w && w.sub) Object.keys(w.sub).forEach(i => { if(w.sub[i] > 0 && !((_w.sub || {})[i] > 0)) S.subs[i] = 0; }); }
        if(w.rn) S.rageN = Object.assign({}, S.rageN || {}, w.rn); if(w.fc !== undefined) S.faintCount = w.fc;   // Beta 145: PD do Rage Fist / Last Respects muda na hora
        if(w.semi){ S.semis = Object.assign({}, S.semis); Object.keys(w.semi).forEach(k => { S.semis[k] = w.semi[k]; }); }   // Beta 95: semi-invulnerável acompanha o log
        if(w.iu) S.itemUsed = Object.assign({}, S.itemUsed, w.iu);   // item consumido some do card junto com a linha do log
        if(w.it){   // Beta 136: item trocado (Thief, Trick, Knock Off...) só muda no card depois da linha do log que o anuncia
          const _sv = dpres.shown > 0 ? (dpres.log.snaps || [])[dpres.shown - 1] : dpres.log.hp0, _s0 = _sv && _sv[sd];
          if(!_F._spOrig) _F._spOrig = Object.assign({}, _F.sharedPrepared);
          Object.keys(w.it).forEach(i => { let src = w.it[i]; const o = _s0 && _s0.it && _s0.it[i];
            if(o && src && (o.item !== src.item || o.itemReal !== src.itemReal)){ src = o; S.itemUsed = Object.assign({}, S.itemUsed, { [i]: !!(_s0.iu && _s0.iu[i]) }); }
            const b = _F._spOrig[i]; if(b && src) _F.sharedPrepared[i] = (b.item !== src.item || b.itemReal !== src.itemReal) ? Object.assign({}, b, src) : b; }); }
        if(w.ros && w.a.every(i => i == null || w.ros.includes(i))) S.roster = w.ros.slice();   // Beta 156: banco segue o roster da linha do log (modo infinito)
        S.active.forEach(i => { if(i != null && !S.roster.includes(i)) S.roster = S.roster.concat([i]); });
        // Velocidade (stage de Spe) acompanha o log na hora (regra 13: o resto fica congelado)
        S.active.forEach(i => { if(i != null && w.stg && w.stg[i]) S.stg = Object.assign({}, S.stg, { [i]: Object.assign({}, S.stg[i] || dEmptyStg(), { Spe: w.stg[i].Spe || 0 }) }); });
        dSyncActive(sd); });
      presBenchBaseForms(_F, _real);   // Beta 94: quem foi para o banco volta à forma base na hora
      // Beta 142: a Illusion no card segue a linha do log já mostrada (presIllApply)
      { const _sv = dpres.shown > 0 ? (dpres.log.snaps || [])[dpres.shown - 1] : dpres.log.hp0, _i0 = (dpres.log.hp0 && dpres.log.hp0.ill) || {};
        if(_sv && _sv.ill){ const m = {}; new Set([...Object.keys(_i0), ...Object.keys(_sv.ill), ...Object.keys(_F.illusion || {})]).forEach(k => { m[k] = _sv.ill[k] != null ? _sv.ill[k] : null; }); presIllApply(_F, m); } }
      // Status e voláteis: só depois da linha do log que os anuncia (dStatusLater)
      { const sv = dpres.stView; if(sv) ['A','B'].forEach(sd => { const S = _F.sides[sd], w = sv[sd]; if(!w) return;
        if(w.st) S.status = Object.assign({}, S.status, w.st);
        if(w.rs){ const _r = Object.assign({}, S.restSleep || {}); Object.keys(w.rs).forEach(i => { if(w.rs[i]) _r[i] = w.rs[i]; else delete _r[i]; }); S.restSleep = _r; }   // Beta 153: sono do Rest (x/2)
        ['slc','frc','txc'].forEach(k => { const key = { slc: 'sleepCounter', frc: 'frozenCounter', txc: 'toxicCounter' }[k]; if(w[k]) S[key] = Object.assign({}, S[key] || {}, w[k]); });
        if(w.vol){ S.vol = Object.assign({}, S.vol || {}); Object.keys(w.vol).forEach(i => { S.vol[i] = w.vol[i]; presAltFormSwap(_F, _real, Number(i), w.vol[i]); }); } }); }   // Beta 89: Aegislash/Morpeko trocam de forma depois da linha do log
      if(v && v.mg){ const _sv = dpres.stView; Object.keys(v.mg).forEach(k => { const _sp = _sv && _sv.mg && _sv.mg[k] && _sv._pp && _sv._pp[k];   // Beta 114: habilidade da Mega muda só depois da linha do log (ex.: Mummy)
        const _was = _F.megaOv && _F.megaOv[k];
        const _cur = _F.sharedPrepared[k], _isM = !!(_cur && v.mg[k] && (_cur.realName || _cur.name) === v.mg[k]);   // v1.1.17: o item trocado (_spOrig) volta a forma base — a Mega não pode piscar
        _F.sharedPrepared[k] = _sp || ((_was && _isM) ? _cur : ((_real._megaPrepAt && _real._megaPrepAt[k]) || _real.sharedPrepared[k])); }); _F.megaOv = Object.assign({}, v.mg); }   // Mega muda o card na hora
      if(v && v.env && v.env.tw) _F.tailwind = Object.assign({}, v.env.tw);
      { const sv = dpres.stView; __boostView = {}; if(sv) ['A','B'].forEach(sd => { const w = sv[sd]; if(w && w.stg) Object.keys(w.stg).forEach(i => { if((_F.sides[sd].active || []).includes(Number(i))) __boostView[sd + ':' + i] = w.stg[i]; }); }); }   // v1.1.15
      renderBattleInner();
    } finally { battle = _real; __boostView = null; }
    const c2 = document.getElementById('battleContent'); if(c2) c2.classList.add('pres-lock');
    return;
  }
  const undo = dViewApply(dpres.view);
  const saved = { log: battle.log, need: battle.need, aw: battle.await, fin: battle.finished };
  battle.log = battle.log.map(t => {
    if(t !== dpres.log) return t;
    const ls = t.lines.slice(0, dpres.shown);
    // fase 'text' = a barra de HP está animando: mostra só o cabeçalho da linha pendente
    if((dpres.phase === 'text' || dpres._bA === dpres.shown) && t.heads && (t.heads[dpres.shown] || t.lines[dpres.shown])) ls.push(t.heads[dpres.shown] || t.lines[dpres.shown]);   // Beta 133: sem cabeçalho = a linha inteira junto com a animação de HP
    return Object.assign({}, t, { lines: ls, actions: (t.actions || []).filter(a => a._line == null || a._line < dpres.shown) });   // Cálculo: só o que já apareceu
  });
  battle.need = null; battle.await = null; battle.finished = false;
  try { renderBattleInner(); }
  finally { battle.log = saved.log; battle.need = saved.need; battle.await = saved.aw; battle.finished = saved.fin; undo(); }
  const cont1 = document.getElementById('battleContent'); if(cont1) cont1.classList.add('pres-lock');
}
let lastTgtClick = null;
let dblPresScrollReq = null; // pedido de deslizar o card (celular) durante a animação do turno
function dSyncActive(sd){ const S = dS(sd); const a = S.active.find(i => i != null && S.hp[i] > 0); S.activePokeIdx = a != null ? a : (S.active.find(i => i != null) ?? S.activePokeIdx); }
// Executa fn com o Pokémon (sd, idx) como "ativo" do lado: os helpers do Singles (changeStage, setBattleWeather, applyEntryWeather...) passam a agir nele.
function dWith(sd, idx, fn){
  const S = dS(sd), o = [S.activePokeIdx, S.stages];
  S.activePokeIdx = idx; S.stages = dStg(sd, idx);
  try { return fn(); } finally { S.activePokeIdx = o[0]; S.stages = o[1]; }
}
function dSpeed(sd, idx){
  const p = dP(idx); if(!p) return 0;
  let v = stageVal(p.speFinal, dStg(sd, idx).Spe || 0);
  { const _m = abilitySpeedMult(sd, idx); if(_m !== 1) v = Math.floor(v * _m); }   // Chlorophyll / Protosynthesis
  if(getStatusOf(sd, idx) === 'Paralyzed' && abOf(sd, idx) !== 'quick feet') v = Math.floor(v / 2);   // Beta 150: Quick Feet
  if(battle.tailwind && battle.tailwind[sd] > 0) v *= 2;
  return v;
}
function dCalc(aSd, aIdx, dSd, dIdx, move, roll, crit, obp, noMulti, extra){
  const A = dS(aSd), Dd = dS(dSd);
  const sv = [A.activePokeIdx, Dd.activePokeIdx, A.flashFire, Dd.currentEntryTurn];
  Dd.activePokeIdx = dIdx; A.activePokeIdx = aIdx;
  A.flashFire = A.ff[aIdx] ? { idx: aIdx, entry: A.currentEntryTurn || 0 } : null;
  const _dl = battle._defLoc; battle._defLoc = { side: dSd, idx: dIdx };
  try { return computeBattleDamage(dP(aIdx), dP(dIdx), move, roll, crit, dStg(aSd, aIdx), dStg(dSd, dIdx), obp, getStatusOf(aSd, aIdx), noMulti, extra); }
  finally { Dd.activePokeIdx = sv[1]; A.activePokeIdx = sv[0]; A.flashFire = sv[2]; battle._defLoc = _dl; }
}
function dMoveKind(m, isStatus){
  const _rg = moveRangeOf(m, isStatus);   // Beta 102: Range da planilha (golpes sem Range: lógica antiga)
  if(isStatus && _rg){
    const k = normKey(m.Name);
    if(_rg === 'ally' || _rg === 'allies') return 'ally';
    if(_rg === 'selfally') return 'selfally';
    if(_rg === 'normal' || _rg === 'long' || _rg === 'other') return 'single';
    if((_rg === 'foes' || _rg === 'adj') && statusTargetsFoe(k, m)) return 'spread';
    if(_rg === 'self' && statusTargetsFoe(k, m)) return 'single';   // dado conflitante (ex.: Screech marcado como Self): o efeito no alvo continua
    return 'self';
  }
  if(!isStatus && _rg && !m.isStruggle && !m.counterKind){
    if(_rg === 'foes' || _rg === 'adj') return 'spread';
    if(_rg === 'random') return 'random';
    if(_rg === 'normal' || _rg === 'long' || _rg === 'other') return 'single';
  }
  if(isStatus){ if(normKey(m.Name) === 'helping hand') return 'ally'; if(VOL_TARGET_STATUS.has(normKey(m.Name))) return 'single'; const _pl = statusMovePlan(m); return (_pl && _pl.target.length) ? 'single' : 'self'; }
  if(m.isStruggle) return 'self';   // Beta 98: Struggle — sem escolha de alvo; oponente aleatório (definido ao montar o turno)
  if(m.counterKind) return 'self';   // Counter & cia.: o alvo é decidido na hora (último atacante)
  return (m.detail && m.detail.isSpreadCapable) ? 'spread' : 'single';
}

/* ---------- criação da batalha ---------- */
function dNewSide(valid, shared, active){
  const S = { roster: valid.slice(), hp: {}, pp: {}, status: {}, sleepCounter: {}, frozenCounter: {}, toxicCounter: {},
    active, activePokeIdx: active[0], stages: dEmptyStg(), stg: {}, itemUsed: {}, faintCount: 0, prevAlive: {}, currentEntryTurn: 0,
    revealed: {}, subs: {}, flinch: {}, rech: {}, semis: {}, prot: {}, lastProtectTurn: {}, lastProtectAcc: {}, lastMove: {}, entry: {}, ff: {}, hh: {}, rageN: {},
    wide: false, quick: false, crafty: false, mat: false, protStreak: {}, endure: {}, recharge: false, flinched: false, semi: null, sub: 0, protected: false };
  for(const idx of valid){
    S.hp[idx] = shared[idx].hpMax; S.pp[idx] = {};
    for(const m of shared[idx].moveResults){ const k = baseMoveNameFromKey(m.moveKey); if(k in S.pp[idx]) continue; const info = findMoveInfo(k); S.pp[idx][k] = info ? (info.PP ?? 20) : 20; }
    for(const sm of shared[idx].statusMoves){ if(sm.Name in S.pp[idx]) continue; S.pp[idx][sm.Name] = sm.PP || 20; }
    S.status[idx] = 'Healthy'; S.sleepCounter[idx] = 0; S.frozenCounter[idx] = 0; S.toxicCounter[idx] = 0;
    S.prevAlive[idx] = true; S.stg[idx] = dEmptyStg(); S.entry[idx] = 0;
  }
  return S;
}
function dblInit(){
  currentPokemons.forEach(ensureGender);   // Beta 99: Gender oculto
  try{ hpAnimPrev = {}; cancelPresentation(); presClearDeferred(); }catch(e){}
  fixDoublesLeads();
  if(!battleSetup._teamsReady) currentPokemons.forEach((p, i) => { if(p && p.battleOnly && !presetKept(i) && !(typeof btIdxInUse === 'function' && btIdxInUse(i))) currentPokemons[i] = null; });   // os de outras abas de batalha ficam
  const N = effInfiniteMode();
  const size = N > 1 ? Math.max(4, N) : 6;
  if(!battleSetup._teamsReady && (battleSetup.randomA || N > 1)){ const t = genRandomTeamIdx(size); if(t.length){ battleSetup.A = t; battleSetup.leadA = t[0]; battleSetup.leadA2 = t[1] ?? null; } }
  if(!battleSetup._teamsReady && (battleSetup.randomB || N > 1)){ const t = genRandomTeamIdx(size); if(t.length){ battleSetup.B = t; battleSetup.leadB = t[0]; battleSetup.leadB2 = t[1] ?? null; } }
  fixDoublesLeads();
  const rosterA = battleSetup.A.filter(i => currentPokemons[i]), rosterB = battleSetup.B.filter(i => currentPokemons[i]);
  if(!rosterA.length || !rosterB.length){ alert('Selecione pelo menos 1 Pokémon para cada lado.'); return; }
  const shared = {};
  __battleInitPrep = true;
  try { for(const idx of new Set([...rosterA, ...rosterB])){ const p = prepareBattleSide(idx); if(p && (p.moveResults.length + (p.statusMoves || []).length) > 0) shared[idx] = p; } } finally { __battleInitPrep = false; }
  const validA = rosterA.filter(i => shared[i]);
  let validB = rosterB.filter(i => shared[i]);
  if(!validA.length || !validB.length){ alert('Erro ao preparar Pokémon (faltam golpes de dano).'); return; }
  // VGC Reg M-D: a CPU leva 4 dos 6 (escolhidos pela mesma lógica da lead, na ordem; as 2 primeiras são as leads)
  if(isVgcTier(battleSetup.tier) && battleSetup.mode === 'pvc' && validB.length > 4){
    const pool = validB.slice(), four = [];
    while(four.length < 4 && pool.length){ const f = battleSetup.cpuLogic === 'random' ? pool[Math.floor(Math.random() * pool.length)] : pickCpuLead(shared, battleSetup.leadA, pool, validA); four.push(f); pool.splice(pool.indexOf(f), 1); }
    validB = four;
  }
  const pickLeads = (valid, l1, l2) => { let l = [...new Set([l1, l2].filter(i => i != null && valid.includes(i)))]; for(const i of valid){ if(l.length >= 2) break; if(!l.includes(i)) l.push(i); } return l.slice(0, 2); };
  const la = pickLeads(validA, battleSetup.leadA, battleSetup.leadA2);
  let lb;
  if(battleSetup.mode === 'pvc'){
    const f = pickCpuLead(shared, la[0], validB, validA); lb = [f];
    const rest = validB.filter(i => i !== f);
    if(rest.length) lb.push(pickCpuLead(shared, la[0], rest, validA));
  } else lb = pickLeads(validB, battleSetup.leadB, battleSetup.leadB2);
  while(la.length < 2) la.push(null); while(lb.length < 2) lb.push(null);
  battle = {
    format: 'doubles', mode: battleSetup.mode, infiniteMode: N, score: { A: 0, B: 0 }, cpuLogic: battleSetup.mode === 'pvc' ? battleSetup.cpuLogic : null,
    sharedPrepared: shared, weather: 'none', terrain: 'none', weatherInfo: null, terrainInfo: null, healMode: null,
    sides: { A: dNewSide(validA, shared, la), B: dNewSide(validB, shared, lb) },
    trickRoom: 0, tailwind: { A: 0, B: 0 }, redir: { A: null, B: null },
    turn: 1, log: [], finished: false, winner: null,
    pendingAction: { A: null, B: null }, pendingReplacement: { A: null, B: null }, awaitingReplacement: null, cpuWaiting: false,
    dp: { A: [null, null], B: [null, null] }, dd: { A: [null, null], B: [null, null] }, need: null, await: null,
    rngSeed: Math.floor(Math.random() * 0xFFFFFFFF) >>> 0, rngCounter: 0, history: [], historyIdx: -1,
  };
  D.ui.pick = null;
  refreshBattlePrepared();
  battle._tl = dNewTL(0);
  const entries = [];
  ['A','B'].forEach(sd => dS(sd).active.forEach((idx, slot) => { if(idx != null) entries.push({ sd, slot, idx, spd: dSpeed(sd, idx) }); }));
  entries.sort((x, y) => y.spd - x.spd);
  entries.forEach(e => dEnter(e.sd, e.slot, e.idx, false, true));
  ['A','B'].forEach(commanderCheck);   // Beta 144: Commander com os dois já em campo
  if(battle._tl.lines.length) battle.log.push(battle._tl); battle._tl = null; battle._dpend = null;
  dblPush(); renderBattle();
}

/* ---------- entrada em campo ---------- */
// Registra no log do Doubles as mudanças de entrada/habilidade (mesmo formato do dEnter).
function dLogChanges(ch, idx){
  (ch || []).forEach(c => {
    if(c.type === 'hazard' || c.type === 'note') dLog(c.text);
    else if(c.type === 'weather-change') dLog(LF.weatherChange(c.name || dP(idx).name, c.weather));
    else if(c.type === 'terrain-change') dLog(LF.terrainChange(c.name || dP(idx).name, c.terrain));
    else if(c.type === 'seed-activate') dLog(LF.seed(Object.assign({}, c, { name: c.name || dP(idx).name })));
  });
}
function dEnter(sd, slot, idx, afterFaint, initial, batonPass){
  const S = dS(sd);
  const _old = S.active[slot];
  if(S.active[slot] != null) setCursed(S, S.active[slot], false);
  setCursed(S, idx, false);
  S.active[slot] = idx; dSyncActive(sd);
  const _regen = volOnEnter(sd, _old, idx, !!batonPass);   // Baton Pass transfere Ingrain / Magnet Rise / Telekinesis · Regenerator de quem saiu
  if(_old != null && battle.sharedPrepared[_old] && battle.sharedPrepared[_old].transformed) refreshBattlePrepared();   // Beta 113: quem usou Transform volta ao banco com o sprite dele
  if(!initial) S.stg[idx] = dEmptyStg();   // na entrada inicial os stages já começam zerados (não apaga o Intimidate de quem entrou antes)
  S.prot[idx] = false;   // Beta 114: estas limpezas estavam comentadas sem querer (substituto / recarga / semi-invulnerável voltavam com o Pokémon)
  if(S.protStreak) S.protStreak[idx] = 0; if(S.endure) S.endure[idx] = false; S.flinch[idx] = false; S.rech[idx] = false; S.semis[idx] = null; S.subs[idx] = 0;
  S.lastMove[idx] = null; S.toxicCounter[idx] = 0; S.lastProtectTurn[idx] = -10; S.lastProtectAcc[idx] = 101; S.ff[idx] = false; S.hh[idx] = false; S.rageN[idx] = 0;
  S.entry[idx] = initial ? 0 : battle.turn; S.currentEntryTurn = S.entry[idx];
  { const L = battle._tl, mk = battle._entryMark; battle._entryMark = null;
    if(L && mk != null && mk === L.lines.length - 1) L.snaps[mk] = Object.assign({}, L.snaps[mk], { [sd]: dViewSnap()[sd], ill: Object.assign({}, battle.illusion || {}) }); }   // Beta 142: a Illusion de quem entrou vale já na linha da entrada
  if(_regen) dLog(_regen);
  if(battle._entryQ && !initial){ battle._entryQ.push({ sd, slot, idx, afterFaint: !!afterFaint }); return; }   // v1.1.22: substitutos do fim do turno — todos entram e só depois as habilidades / armadilhas agem, por Speed (dEntryFlush)
  dEnterFx(sd, slot, idx, afterFaint, initial);
}
// v1.1.22: efeitos da entrada dos substitutos do fim do turno, com TODOS já em campo, do mais rápido ao mais lento (Trick Room inverte).
//  Antes cada um ativava ao entrar: Intimidate (e cia.) não pegava em quem entrava depois. true = alguém caiu / saiu na entrada (pede outro).
function dEntryFlush(){
  const q = battle._entryQ || []; battle._entryQ = null; let again = false;
  const on = e => dS(e.sd).active[e.slot] === e.idx && dS(e.sd).hp[e.idx] > 0;
  while(q.length){
    let k = 0; q.forEach((e, i) => { const a = dSpeed(e.sd, e.idx), b = dSpeed(q[k].sd, q[k].idx); if(battle.trickRoom > 0 ? a < b : a > b) k = i; });
    const e = q.splice(k, 1)[0]; if(!on(e)) continue;
    battle._eeDbl = null; dEnterFx(e.sd, e.slot, e.idx, e.afterFaint, false);
    if(battle._eeDbl){ battle._eeDbl = null; const o = battle._eeOut || (battle._eeOut = { A: [], B: [] }); o[e.sd].push(e.slot); again = true; }
    dTrackFaints();
    if(!(dS(e.sd).hp[e.idx] > 0)) again = true;
  }
  return again;
}
function dEntryDone(){ battle._eeOut = null; if(dEntryFlush()){ dAfterTurn(); return; } if(dFinishIfOut()) return; dNextTurn(); }
function dEnterFx(sd, slot, idx, afterFaint, initial){
  const S = dS(sd), p = dP(idx);
  const ch = dWith(sd, idx, () => applyEntryWeather(sd, afterFaint, !initial));
  ch.forEach(c => {
    if(c.type === 'hazard'){ dLog(c.text); if(c._dsnap) battle._tl.snaps[battle._tl.snaps.length - 1] = c._dsnap; }
    else if(c.type === 'note') dLog(c.text);
    else if(c.type === 'weather-change') dLog(LF.weatherChange(c.name || dP(idx).name, c.weather));
    else if(c.type === 'terrain-change') dLog(LF.terrainChange(c.name || dP(idx).name, c.terrain));
    else if(c.type === 'seed-activate') dLog(LF.seed(Object.assign({}, c, { name: c.name || dP(idx).name })));
  });
  if(!initial) commanderCheck(sd);   // Beta 144: Commander (na entrada inicial: depois de todos entrarem)
  if(!initial && S.hp[idx] > 0 && eeEntryTake(sd, idx) && dBench(sd).length && !commanderLocked(sd, idx)){ dLog(LF.emergencyExit(p.name)); battle._eeDbl = { sd, slot, idx }; }   // Beta 145: Emergency Exit nas armadilhas
  else if(battle._eeEntry && battle._eeEntry.side === sd && battle._eeEntry.idx === idx) battle._eeEntry = null;
}
// Beta 145: Doubles — quem entrou e ativou o Emergency Exit nas armadilhas troca de novo (pos = posição na ordem do turno)
function dEePivot(pos, then){
  for(let g = 0; g < 8 && battle._eeDbl; g++){
    const e = battle._eeDbl; battle._eeDbl = null;
    if(dS(e.sd).active[e.slot] !== e.idx || !dAlive(e.sd, e.idx) || !dBench(e.sd).length) continue;
    if(dPivotAt(e.sd, e.slot, e.idx, pos, { pass: false, via: 'Emergency Exit' })){ if(then) battle.await.then = then; return true; }
    dTrackFaints();
  }
  return false;
}
function dDoSwitch(sd, slot, to){
  const S = dS(sd), old = S.active[slot];
  if(!S.roster.includes(to) || S.hp[to] <= 0 || S.active.includes(to)){ dLog(`${dNm(sd, old)} tentou trocar, mas falhou.`); return null; }
  dLogEntry(LF.switchMsg(sd, dP(old).name, entryName(sd, to, slot)));
  dEnter(sd, slot, to, false); return null;
}

/* ---------- alvos ---------- */
function dResolveTargets(a, m, mk){
  const sd = a.side, o = dOpp(sd), kind = dMoveKind(m, false);
  if(a._cmdFail && kind !== 'spread') return { list: [] };   // Beta 144: mirou o aliado que está no Commander
  const foes = dActives(o), ally = dActives(sd).filter(x => x.idx !== a.idx);
  if(kind === 'spread'){
    const list = foes.map(x => ({ sd: o, idx: x.idx, slot: x.slot }));
    if(DBL_ALL_ADJ.has(mk) || moveRangeOf(m, false) === 'adj') ally.forEach(x => list.push({ sd, idx: x.idx, slot: x.slot }));
    return { list, spread: true };
  }
  if(COUNTER_FAMILY[mk]){   // Counter & cia.: alvo = quem está na posição do último atacante (Follow Me ainda atrai)
    const rec = counterRecFor(sd, a.idx, mk); if(!rec) return { list: foes[0] ? [{ sd: o, idx: foes[0].idx }] : [] };   // falha depois (battleMoveFailReason)
    const rd = dRedirFor(rec.sd, a.side, a.idx); if(rd != null && dAlive(rec.sd, rd)) return { list: [{ sd: rec.sd, idx: rd }], spread: false };
    const ti = dS(rec.sd).active[rec.slot];
    if(ti != null && dAlive(rec.sd, ti)) return { list: [{ sd: rec.sd, idx: ti }], spread: false };
    if(COUNTER_FAMILY[mk].cat === 'L' && foes.length){ const f = foes[Math.floor(battleRandom() * foes.length)]; return { list: [{ sd: o, idx: f.idx }], spread: false }; }   // Metal Burst / Comeuppance: outro adversário
    return { list: [] };
  }
  if(kind === 'random'){ if(!foes.length) return { list: [] }; const f = foes[Math.floor(battleRandom() * foes.length)]; a.tgt = { sd: o, slot: f.slot }; }   // Beta 102: One Random (Outrage, Thrash, Petal Dance, Raging Fury, Uproar): oponente sorteado
  // Beta 139 (Showdown tracksTarget): Snipe Shot, Stalwart e Propeller Tail seguem o POKÉMON escolhido (ignoram Ally Switch e quem atrai golpes)
  const _trk = mk === 'snipe shot' || ['stalwart', 'propeller tail'].includes(normKey(dP(a.idx).ability || ''));
  if(_trk && kind !== 'random' && a.tgt && a.tIdx0 != null && a.tIdx0 !== a.idx && dS(a.tgt.sd).active.includes(a.tIdx0) && dAlive(a.tgt.sd, a.tIdx0)) return { list: [{ sd: a.tgt.sd, idx: a.tIdx0 }], spread: false };
  let tgt = a.tgt || { sd: o, slot: foes[0] ? foes[0].slot : 0 };
  let tIdx = dS(tgt.sd).active[tgt.slot];
  // Beta 139: mirou o aliado, mas depois do Ally Switch a posição é do próprio usuário => falha
  if(a.tgt && tgt.sd === sd && a.slot0 != null && tgt.slot !== a.slot0 && tIdx === a.idx) return { list: [], selfAfterSwitch: true };
  if(tIdx == null || !dAlive(tgt.sd, tIdx)){
    if(tgt.sd === sd) return { list: [] };
    if(!foes[0]) return { list: [] };
    tgt = { sd: o, slot: foes[0].slot }; tIdx = foes[0].idx;
  }
  if(tgt.sd === o && !m.isStruggle && !_trk){
    const rd = dRedirFor(o, a.side, a.idx);
    if(rd != null && dAlive(o, rd)) tIdx = rd;
    else {
      const info = findMoveInfo(baseMoveNameFromKey(m.moveKey));
      const mt = (m.detail && m.detail.moveType) || (info && info.Type) || '';
      const want = mt === 'Water' ? 'storm drain' : mt === 'Electric' ? 'lightning rod' : null;
      // Beta 110: Mold Breaker NÃO impede o redirecionamento (Showdown: o alvo é escolhido antes do ignoreAbility); só ignora a imunidade
      if(want && !ignoresRedirect(dP(a.idx))){ const f = foes.find(x => normKey(dP(x.idx).ability || '') === want); if(f) tIdx = f.idx; }
    }
  }
  return { list: [{ sd: tgt.sd, idx: tIdx }], spread: false };
}

/* ---------- fluxo do turno ---------- */
// Redirecionamento (Follow Me / Rage Powder) para golpes do atacante (aSd, aIdx). Rage Powder não atrai quem é imune a pó.
function dRedirFor(o, aSd, aIdx){
  const rd = battle.redir && battle.redir[o]; if(rd == null) return null;
  if(ignoresRedirect(dP(aIdx))) return null;   // Stalwart / Propeller Tail: não é atraído
  if(battle.redirPowder && battle.redirPowder[o] && powderImmune(dP(aIdx), aSd, aIdx)) return null;
  return rd;
}
function dMkAct(sd, slot, ch){
  const S = dS(sd), idx = S.active[slot];
  if(!ch || idx == null) return null;
  const base = { side: sd, slot, idx, speed: dSpeed(sd, idx), tgt: ch.tgt, slot0: slot,   // slot0: posição na escolha (Acupressure depois do Ally Switch)
    tIdx0: ch.tgt && dS(ch.tgt.sd) ? dS(ch.tgt.sd).active[ch.tgt.slot] : null };   // Beta 139: o Pokémon mirado na escolha (Snipe Shot / Stalwart / Propeller Tail)
  if(ch.type === 'switch') return Object.assign(base, { type: 'switch', priority: SWITCH_PRIORITY, to: ch.idx });
  if(ch.type === 'status-move'){ const sm = dStatusMove(ch.key); return sm ? Object.assign(base, { type: 'status-move', priority: effMovePriority(dP(idx), sm.Name) + mmFrac(dP(idx)), pranksterBoosted: pranksterBoosts(dP(idx), sm.Name), move: sm }) : null; }
  const m = getBattleMoveByKey(dP(idx), ch.key);
  return m ? Object.assign(base, { type: 'move', priority: effMovePriority(dP(idx), m.moveKey), move: m }) : null;
}
function dChosenCount(){
  let need = 0, have = 0;
  ['A','B'].forEach(sd => { if(!dHuman(sd)) return; dS(sd).active.forEach((idx, slot) => { if(!dNeedsInput(sd, slot)) return; need++; if(battle.dp[sd][slot]) have++; }); });
  return { need, have };
}
function dNeedsInput(sd, slot){ const S = dS(sd), idx = S.active[slot]; return idx != null && S.hp[idx] > 0 && !isCommanding(sd, idx) && !S.rech[idx] && !S.semis[idx] && !uproarLockOf(sd, idx); }
function dRunTurn(){
  if(battle.finished || battle.need || battle.await) return;
  const c = dChosenCount(); if(c.have < c.need) return;
  // Beta 151: entrada do turno (escolhas + semente do RNG) — o Redo refaz o turno igual depois de um Undo na escolha do U-turn
  battle._tsr = { seed: battle.rngSeed, n: battle.rngCounter, dp: JSON.stringify(battle.dp), mp: battle.megaPend ? JSON.stringify(battle.megaPend) : null };
  D.cpuTaken = new Set(); D.ui.pick = null; D.ui.tgtMode = null; D.ui.tgtModes = {};
  if(battle.mode === 'pvc'){ cpuShowMoves = null; __cpuInfo = null; cpuPreviewMove.B = null; }   // v1.1.22: começou o turno — a área da CPU volta para os Pokémon e fica assim
  const acts = [];
  ['A','B'].forEach(sd => dS(sd).active.forEach((idx, slot) => {
    if(idx == null || !dAlive(sd, idx) || isCommanding(sd, idx)) return;   // Beta 144: Tatsugiri no Commander não age
    const S = dS(sd); let a = null;
    if(S.rech[idx]) a = { side: sd, slot, idx, type: 'recharge', priority: 0, speed: dSpeed(sd, idx) };
    else if(S.semis[idx]){ const sm = S.semis[idx], m0 = getBattleMoveByKey(dP(idx), sm.moveKey), m = m0 || sm.mv; a = m ? Object.assign({ side: sd, slot, idx, type: 'move', priority: getMovePriority(m.moveKey), speed: dSpeed(sd, idx), move: m, tgt: sm.tgt, semiAttack: true }, m0 ? {} : { noPP: true, viaSleepTalk: true, viaCopycat: true, lmSet: true }) : null; }   // Beta 138: golpe copiado (Copycat)
    else if(uproarLockOf(sd, idx)){   // Uproar / Rampaging: preso no golpe, alvo aleatório, sem gastar PP
      const _ul = uproarLockOf(sd, idx), m = getBattleMoveByKey(dP(idx), _ul.moveKey) || _ul.mv, fo = dActives(dOpp(sd)), f = fo.length ? fo[Math.floor(battleRandom() * fo.length)] : null;
      a = m ? { side: sd, slot, idx, type: 'move', priority: effMovePriority(dP(idx), m.moveKey), speed: dSpeed(sd, idx), move: m, tgt: f ? { sd: dOpp(sd), slot: f.slot } : null, noPP: true } : null;
    }
    else a = dMkAct(sd, slot, dHuman(sd) ? battle.dp[sd][slot] : cpuChooseWithMega(sd, dS(sd).active.filter(i => i != null && dAlive(sd, i) && !dS(sd).rech[i] && !dS(sd).semis[i] && !uproarLockOf(sd, i)), () => dCpuChoose(sd, slot)));
    if(a && (a.type === 'move' || a.type === 'status-move') && !a.semiAttack && !a.noPP){   // Encore: só o golpe do Encore (Struggle se bloqueado)
      const f = dEncoreForced(sd, idx), _k = x => normKey(baseMoveNameFromKey(x.moveKey || x.Name || ''));
      if(f && _k(f.move) !== _k(a.move)){ a._encoreSwap = true; a.type = f.type; a.move = f.move; a.priority = effMovePriority(dP(idx), f.move.moveKey || f.move.Name) + (f.type === 'status-move' ? mmFrac(dP(idx)) : 0); a.pranksterBoosted = f.type === 'status-move' ? pranksterBoosts(dP(idx), f.move.Name) : false; }
      // Beta 98: rede de segurança — nenhum golpe utilizável (sem PP / bloqueados) => Struggle (alvo: oponente aleatório)
      if(!(a.move && a.move.isStruggle) && dP(idx).struggle){ const _sv = S.activePokeIdx; S.activePokeIdx = idx; const _np = sideHasNoPP(sd); S.activePokeIdx = _sv;
        if(_np){ const fo = dActives(dOpp(sd)), fr = fo.length ? fo[Math.floor(battleRandom() * fo.length)] : null;
          a.type = 'move'; a.move = dP(idx).struggle; a.priority = 0; a.pranksterBoosted = false; a.tgt = fr ? { sd: dOpp(sd), slot: fr.slot } : null; } }
    }
    if(a && a.type === 'move' && a.move && a.move.isStruggle){ const fo = dActives(dOpp(sd)), fr = fo.length ? fo[Math.floor(battleRandom() * fo.length)] : null; a.tgt = fr ? { sd: dOpp(sd), slot: fr.slot } : null; }   // Struggle: oponente aleatório
    if(a && a.move && (a.type === 'move' || a.type === 'status-move')) a.moveSlot = moveSlotOf(dP(idx), a.type === 'move' ? 'damage' : 'status', a.type === 'move' ? a.move.moveKey : a.move.Name);   // Beta 156: slot do golpe
    if(a) acts.push(a);
  }));
  ['A','B'].forEach(sd => { if(!dHuman(sd) && !(battle._cpuMegaT && battle._cpuMegaT[sd] === battle.turn)) cpuMegaDecide(sd, acts.filter(a => a.side === sd && (a.type === 'move' || a.type === 'status-move') && !a.semiAttack).map(a => a.idx)); });
  const _fracLines = fracPriorityApply(acts, a => a.idx);   // Beta 126: Quick Claw / Stall / Lagging Tail / Full Incense
  const tb = acts.map(a => (a._tb = battleRandom())), tr = battle.trickRoom > 0;
  const order = acts.map((a, i) => ({ a, tb: tb[i] })).sort((x, y) => {
    if(x.a.priority !== y.a.priority) return y.a.priority - x.a.priority;
    if(x.a.speed !== y.a.speed) return tr ? x.a.speed - y.a.speed : y.a.speed - x.a.speed;
    return x.tb < y.tb ? -1 : 1;
  }).map(x => x.a);
  battle._tl = dNewTL(battle.turn); freezeBattleView(battle._tl); battle.log.push(battle._tl); battle.dd = { A: [null, null], B: [null, null] };
  _fracLines.forEach(t => dLog(t));
  battle.hitLog = { turn: battle.turn, list: [] };   // Avalanche / Revenge: quem causou dano a quem NESTE turno (zera também depois de Desfazer)
  D.ctx = { order };
  dContinue(0);
}
function dSideDead(sd){ const S = dS(sd); return !S.roster.some(i => S.hp[i] > 0); }
function dContinue(start){
  const order = D.ctx.order;
  for(let i = start; i < order.length; i++){
    if(battle.finished) break;
    if(dSideDead('A') || dSideDead('B')) break;
    const a = order[i];
    battle._zlRest = order.slice(i + 1);   // Beta 103: Zoom Lens — quem ainda vai agir
    // Mega Evolução: depois das trocas, antes do 1º golpe. A nova velocidade já reordena o resto do turno.
    if(!D.ctx.megaDone && a.type !== 'switch'){
      D.ctx.megaDone = true;
      const mg = megaStepRun(order.slice(i), (sd, idx) => dSpeed(sd, idx),
        m => { const _ms = dS(m.side).active.indexOf(m.idx); battle._curAtt = _ms >= 0 ? { sd: m.side, slot: _ms } : null; dLog(m.text); dLogChanges(m.changes, m.idx); battle._curAtt = null; });
      if(mg.length){   // Beta 96: a Mega também desliza o card (celular) até quem evoluiu
        const rest = order.slice(i), trR = battle.trickRoom > 0;
        rest.forEach(x => { if(dS(x.side).active[x.slot] === x.idx) x.speed = dSpeed(x.side, x.idx); });
        const tbs = rest.map(() => battleRandom());
        const re = rest.map((x, k) => ({ x, tb: tbs[k] })).sort((p, q) => (p.x.priority !== q.x.priority) ? q.x.priority - p.x.priority : (p.x.speed !== q.x.speed ? (trR ? p.x.speed - q.x.speed : q.x.speed - p.x.speed) : (p.tb < q.tb ? -1 : 1))).map(z => z.x);
        order.splice(i, rest.length, ...re);
        i--; continue;
      }
    }
    // Beta 123: Focus Punch — "está se concentrando!" depois das trocas e da Mega, antes do 1º golpe (Showdown priorityChargeMove)
    if(!D.ctx.focusDone && a.type !== 'switch'){
      D.ctx.focusDone = true;
      order.slice(i).forEach(x => { const bb = isBeakBlastAct(x); if((!isFocusPunchAct(x) && !bb) || dS(x.side).active[x.slot] !== x.idx || !dAlive(x.side, x.idx)) return;   // Beta 142: + Beak Blast
        battle._curAtt = { sd: x.side, slot: x.slot }; dLog(bb ? beakBlastStart(x.side, x.idx) : focusPunchStart(x.side, x.idx)); battle._curAtt = null; });
    }
    // Beta 75 — ordem dinâmica (Gen 8+; Showdown battle.ts go(): updateSpeed() + queue.sort() antes de cada golpe)
    if(i > 0 && a.type !== 'switch' && order.length - i > 1){
      const rest = order.slice(i), trR = battle.trickRoom > 0;
      rest.forEach(x => { if(dS(x.side).active[x.slot] === x.idx) x.speed = dSpeed(x.side, x.idx); if(x._tb == null) x._tb = battleRandom(); });
      const re = rest.slice().sort((p, q) => (!!p._first !== !!q._first) ? (p._first ? -1 : 1) : (p._first && q._first) ? p._first - q._first : (!!p._last !== !!q._last) ? (p._last ? 1 : -1) : (p.priority !== q.priority) ? q.priority - p.priority : (p.speed !== q.speed ? (trR ? p.speed - q.speed : q.speed - p.speed) : (p._tb < q._tb ? -1 : 1)));
      if(re.some((x, k) => x !== rest[k])){ order.splice(i, rest.length, ...re); i--; continue; }
    }
    const _eeHp0 = eeHpSnap(); battle._confHitIdx = null;   // Beta 144: Emergency Exit
    battle._bzkQ = null;   // Beta 151: Berserk (golpes desta ação)
    const _syn0 = synchroSnap();   // Beta 152: Synchronize
    const r = dExec(a, order);
    a.done = true;
    ['A','B'].forEach(commanderCheck);   // Beta 144: Dondozo caiu => o Tatsugiri sai da boca
    if((a.type === 'move' || a.type === 'status-move') && !a.viaDancer && !a.viaSleepTalk && battle.mres && battle.mres[a.idx] && battle.mres[a.idx].t === battle.turn && battle.mres[a.idx].r === true){   /* Beta 120: Dancer */
      const dn = a.type === 'status-move' ? a.move.Name : baseMoveNameFromKey(a.move.moveKey || '');
      if(DANCE_MOVES.has(normKey(dn))){
        const ins = [];
        dancersFor(a.side, a.idx).forEach((d, k) => {
          const mv = dancerMoveFor(d.idx, dn), sl = dS(d.sd).active.indexOf(d.idx); if(!mv || sl < 0) return;
          const tgt = (a.side === d.sd && a.tgt && a.tgt.sd !== d.sd) ? { sd: a.tgt.sd, slot: a.tgt.slot } : { sd: a.side, slot: a.slot };
          ins.push({ side: d.sd, slot: sl, idx: d.idx, type: mv.type, move: mv.move, priority: a.priority, speed: 0, tgt, noPP: true, viaDancer: true, danceName: (mv.move.Name || mv.move.moveName || dn), _first: k + 1 });
        });
        if(ins.length) order.splice(i + 1, 0, ...ins);
      }
    }
    berserkFlush(false).forEach(x => dLog(x.text));   // Beta 151: Berserk (golpe de 1 hit: antes da Sitrus Berry)
    if(a.type !== 'switch') synchroLines(a.side, a.idx, _syn0, a.tgt).forEach(t => dLog(t));   // Beta 152: Synchronize (antes das berries)
    dTrackFaints();
    postStepEffects();   // Sitrus Berry / formas / Protosynthesis
    berserkFlush(true).forEach(x => dLog(x.text));   // Beta 151: Berserk (multi-hit: depois da Sitrus Berry)
    mirrorHerbFlush().forEach(t => dLog(t));   // Beta 125: Mirror Herb (depois do golpe / da entrada)
    symbiosisFlush().forEach(t => dLog(t));   // Beta 124: Symbiosis (depois da ação: berry, Gem, Weakness Policy...)
    // Beta 144: Emergency Exit — alvos atingidos (o primeiro; quem já sai pelo Eject Button fica de fora) e o próprio usuário (não na confusão)
    if(a.type === 'move'){
      const _rr = r || {}; let _ee = null;
      ['A','B'].forEach(sd => (dS(sd).active || []).forEach((i, sl) => { if(_ee || i == null || (sd === a.side && i === a.idx) || (_rr.eject && _rr.eject.idx === i)) return;
        if(emergencyExitCrossed(sd, i, _eeHp0[sd + ':' + i]) && dBench(sd).length) _ee = { sd, slot: sl, idx: i }; }));
      if(_ee && !_rr.eject){ dLog(LF.emergencyExit(dP(_ee.idx).name)); _ee.via = 'Emergency Exit'; _rr.eject = _ee; }
      if(battle._confHitIdx !== a.idx && dS(a.side).active[a.slot] === a.idx && emergencyExitCrossed(a.side, a.idx, _eeHp0[a.side + ':' + a.idx]) && dBench(a.side).length){
        dLog(LF.emergencyExit(dP(a.idx).name)); _rr.pivot = { pass: false, via: 'Emergency Exit' }; }
      if(!r && (_rr.eject || _rr.pivot)){ if(_rr.eject && dPivotAt(_rr.eject.sd, _rr.eject.slot, _rr.eject.idx, i, { pass: false, via: 'Emergency Exit' })){ if(_rr.pivot) battle.await.then = { a: { side: a.side, slot: a.slot, idx: a.idx }, pv: _rr.pivot }; renderBattle(); return; }
        if(_rr.pivot && dS(a.side).active[a.slot] === a.idx && dPivot(a, i, _rr.pivot)){ renderBattle(); return; } }
    }
    // Eject Button primeiro (o portador sai); depois o pivô de quem atacou (U-turn, Volt Switch, Flip Turn...)
    if(r && r.eject){
      if(dPivotAt(r.eject.sd, r.eject.slot, r.eject.idx, i, { pass: false, via: r.eject.via || 'Eject Button' })){ if(r.pivot) battle.await.then = { a: { side: a.side, slot: a.slot, idx: a.idx }, pv: r.pivot }; renderBattle(); return; }
    }
    if(r && r.pivot && dS(a.side).active[a.slot] === a.idx && dPivot(a, i, r.pivot)) { renderBattle(); return; }
    if(dEePivot(i)){ renderBattle(); return; }   // Beta 145: Emergency Exit nas armadilhas (troca / U-turn / Eject Button da CPU)
  }
  dEndTurn();
}
function dTrackFaints(){
  let _nF = 0;   // Beta 159: Soul-Heart
  ['A','B'].forEach(sd => { const S = dS(sd); S.roster.forEach(i => {
    const alive = S.hp[i] > 0, was = S.prevAlive[i];
    if(was === true && !alive){ _nF++; S.faintCount = (S.faintCount || 0) + 1; S.semis[i] = null; S.subs[i] = 0; S.rech[i] = false;
      if((S.active || []).includes(i)) powerOfAlchemyLines(sd, i).forEach(t => dLog(t)); }   // Power of Alchemy / Receiver (Beta 155) do aliado
    S.prevAlive[i] = alive;
  }); });
  soulHeartLines(_nF).forEach(t => dLog(t));   // Beta 159: Soul-Heart
  ['A','B'].forEach(commanderCheck);   // Beta 144: Dondozo caiu => o Tatsugiri sai da boca
}
function dExec(a, order){
  if(a._cmdCancel || (a.type !== 'recharge' && isCommanding(a.side, a.idx))) return null;   // Beta 144: Commander cancela a ação do Tatsugiri
  if(a.tgt && (a.type === 'move' || a.type === 'status-move')){ const _ti = dS(a.tgt.sd).active[a.tgt.slot];
    if(isCommanding(a.tgt.sd, _ti)){
      if(a.tgt.sd === a.side) a._cmdFail = true;   // aliado no Commander: o golpe falha (sem alvo)
      else { const fo = dActives(a.tgt.sd); if(fo.length){ const f = fo[Math.floor(battleRandom() * fo.length)]; a.tgt = { sd: a.tgt.sd, slot: f.slot }; a.tIdx0 = f.idx; } }   // oponente no Commander: vai para o Dondozo
    } }
  const S0 = dS(a.side), _try = (a.type === 'move' || a.type === 'status-move') && S0.active[a.slot] === a.idx && S0.hp[a.idx] > 0;
  battle._chAbort = false; battle._mvStarted = false; battle._mvLines = null;
  if(_try) mresSet(a.idx, false); else if(a.type === 'recharge' && S0.active[a.slot] === a.idx) mresSet(a.idx, null);   // Beta 114: não conseguiu agir => falha
  const _mvTry = _try && !a.viaDancer;
  if(_mvTry) metroTry(a.side, a.idx, a.type === 'status-move' ? a.move.Name : (a.move.moveKey || a.move.moveName));   // Beta 126: Metronome (item)
  hurtCk();   // Beta 140: Assurance
  let r; try { r = _dExec(a, order); } finally { battle._ppHold = null; hurtAfter(a); }
  if(_try && battle._mvStarted){   // Beta 114: Stomping Tantrum / Temper Flare
    const L = battle._mvLines || [];
    let mr;
    if(a.type === 'move') mr = battle._mvOk ? true : (dS(a.side).semis && dS(a.side).semis[a.idx] && !a.semiAttack) ? null : mresFromLines(L);
    else mr = (L.length > 0 && !L.some(l => MOVE_FAIL_RX.test(l))) ? true : mresFromLines(L);
    mresSet(a.idx, mr, L.some(l => MRES_PROT_RX.test(l)));   // Beta 140: alguém se protegeu (Temper Flare)
    if(_mvTry) metroAfter(a.idx, mr === true || (a.type === 'move' && !!(dS(a.side).semis && dS(a.side).semis[a.idx]) && !a.semiAttack));   // Beta 126: carga conta como sucesso
  }
  if(_try) chargeAfterAction(a.side, a.idx, a, !battle._chAbort);   // Electric Boost: golpe Electric usado (ou tentado e impedido)
  return r;
}
function _dExec(a, order){
  const sd = a.side, S = dS(sd), idx = a.idx;
  if(S.active[a.slot] !== idx || S.hp[idx] <= 0) return null;
  if(a.type === 'switch') return dDoSwitch(sd, a.slot, a.to);
  glaiveRushClear(sd, idx, a);    // Glaive Rush: Wide Open some na próxima ação do usuário (antes de recarga, flinch, sono...)
  if(a.type === 'recharge'){ S.rech[idx] = false; truantReset(sd, idx); dLog(LF.recharge(dP(idx).name)); return null; }   // Truant: vadia e recarrega no mesmo turno
  const _sp = () => { if(a.type === 'move' && !a.semiAttack) solarPrevented(sd, idx, a.move); };
  destinyBondClear(sd, idx, a);   // Destiny Bond acaba quando o usuário age de novo
  if(a.type === 'status-move' && normKey((a.move && a.move.Name) || '') === 'chilly reception') dLog(LF.chillyJoke(dP(idx).name));   // Beta 115: escolhido direto => avisa antes (mesmo se falhar)
  if((a.viaDancer || a.viaInstruct) && (S.flinch[idx] || (S._flT && S._flT[idx] === battle.turn))){   /* Beta 160: + Instruct */ dLog(LF.flinch(dP(idx).name)); { const _sf = steadfastLine(sd, idx); if(_sf) dLog(_sf); } battle._chAbort = true; return null; }   /* Beta 120: flinch vale o turno todo para o Dancer */
  if(S.flinch[idx] && !a.viaDancer && (a.type === 'move' || a.type === 'status-move') && getStatusOf(sd, idx) !== 'Asleep' && truantLoafs(sd, idx)){ S.flinch[idx] = false; S.semis[idx] = null; _sp(); dLog(LF.truantLoaf(dP(idx).name)); battle._chAbort = true; return null; }   // Truant vem antes do flinch
  if(S.flinch[idx]){ S.flinch[idx] = false; (S._flT || (S._flT = {}))[idx] = battle.turn; S.semis[idx] = null; _sp(); dLog(LF.flinch(dP(idx).name)); { const _sf = steadfastLine(sd, idx); if(_sf) dLog(_sf); } battle._chAbort = true; return null; }   /* Beta 151: Steadfast */
  if((a.type === 'move' || a.type === 'status-move') && throatChopBlocks(sd, idx, a.type === 'move' ? a.move.moveKey : a.move.Name)){   // Throat Chop
    dLog(LF.throatChopBlock(dP(idx).name)); if(a.type === 'move' && normKey(baseMoveNameFromKey(a.move.moveKey)) === 'uproar') uproarAfter(sd, idx, false).forEach(t => dLog(t)); return null; }
  if((a.type === 'move' || a.type === 'status-move') && (healBlockMoveBlocks(sd, idx, a.type === 'move' ? a.move.moveKey : a.move.Name)
     || (a.type === 'move' && volPeek(sd, idx).healBlock > 0 && normKey(baseMoveNameFromKey(a.move.moveKey)) === 'pollen puff' && a.tgt && a.tgt.sd === sd && S.active[a.tgt.slot] !== idx))){   // Beta 108: Heal Block (Heal Pulse; Pollen Puff no aliado)
    dLog(LF.healBlockCant(dP(idx).name, a.type === 'move' ? (a.move.moveName || baseMoveNameFromKey(a.move.moveKey)) : a.move.Name)); return null; }
  const st = getStatusOf(sd, idx);
  if(st === 'Asleep'){
    truantReset(sd, idx);   // Truant: sono zera a contagem
    S.sleepCounter[idx] = (S.sleepCounter[idx] || 0) + 1;
    if(sleepWakes(S, idx)){ S.status[idx] = 'Healthy'; S.sleepCounter[idx] = 0; dLog(LF.wake(dP(idx).name)); }
    else { dLog(LF.stillAsleep(dP(idx).name)); S.semis[idx] = null; if(!(a.type === 'status-move' && normKey(a.move.Name) === 'sleep talk') && !(a.type === 'move' && normKey(baseMoveNameFromKey(a.move.moveKey || '')) === 'snore')){ _sp(); battle._chAbort = true; return null; } }   // Sleep Talk e Snore funcionam dormindo
  } else if(st === 'Frozen'){
    const mn = normKey(baseMoveNameFromKey(a.move.moveKey || a.move.Name));
    const thawMove = DEFROST_MOVES.has(mn) && !(mn === 'burn up' && !hasTypeP(dP(idx), 'Fire'));   // v1.1.1: só golpes com flag defrost (sem gastar a contagem); Burn Up sem ser Fire: falha e não descongela
    if(!thawMove) S.frozenCounter[idx] = (S.frozenCounter[idx] || 0) + 1;
    if(thawMove){ S.status[idx] = 'Healthy'; S.frozenCounter[idx] = 0; dLog(LF.thawByMove(dP(idx).name)); }
    else if(S.frozenCounter[idx] >= 3 || battleRandom() < 0.25){ S.status[idx] = 'Healthy'; S.frozenCounter[idx] = 0; dLog(LF.thaw(dP(idx).name)); }
    else { dLog(LF.stillFrozen(dP(idx).name)); S.semis[idx] = null; _sp(); battle._chAbort = true; return null; }
  }
  if(!a.viaDancer && getStatusOf(sd, idx) !== 'Asleep' && truantLoafs(sd, idx)){ dLog(LF.truantLoaf(dP(idx).name)); S.semis[idx] = null; _sp(); battle._chAbort = true; return null; }   // Truant: falha sem gastar PP
  // Confusão: depois de sono, congelamento e flinch; antes da paixão e da paralisia (Beta 103, ordem do Showdown)
  { const cc = confusionCheck(sd, idx);
    if(cc && cc.snapped) dLog(LF.snapOut(dP(idx).name));
    else if(cc && cc.confused) dLog(LF.confused(dP(idx).name));
    else if(cc && cc.hit){ battle._confHitIdx = idx; battle._curAtt = { sd, slot: a.slot }; battle._tl.actions.push(Object.assign({ _dblCalc: true }, cc.hit)); dLog(LF.confusionHit(cc.hit)); battle._curAtt = null; S.semis[idx] = null; _sp(); battle._chAbort = true; return null; } }
  { const at = attractBeforeMove(sd, idx); if(at){ at.lines.forEach(t => dLog(t)); if(at.skip){ S.semis[idx] = null; _sp(); battle._chAbort = true; return null; } } }   // Beta 101: paixão (depois da confusão)
  // Beta 103: paralisia por último (Showdown onBeforeMove: confusão 3 → paixão 2 → paralisia 1)
  if(st === 'Paralyzed' && battleRandom() < PARA_SKIP_CHANCE){ dLog(LF.paraSkip(dP(idx).name)); S.semis[idx] = null; _sp(); battle._chAbort = true; return null; }
  if(isFocusPunchAct(a) && focusPunchLost(sd, idx)){ dLog(LF.focusLost(dP(idx).name)); battle._chAbort = true; return null; }   /* Beta 123: Focus Punch perdeu a concentração (sem PP, não vira o último golpe) */
  battle._curAtt = { sd, slot: a.slot };
  if(a.viaDancer){ const lf = dancerLockFail(sd, idx, a.type === 'status-move' ? a.move.Name : a.move.moveKey);   /* Beta 120 */
    if(lf){ dLog(LF.dancerFail(dP(idx).name, a.danceName, lf)); battle._curAtt = null; battle._chAbort = true; return null; }
    dLog(LF.dancer(dP(idx).name, a.danceName)); }
  { const _st = a.type === 'status-move', _sc = stanceChangeLine(sd, idx, normKey(_st ? (a.move.Name || '') : baseMoveNameFromKey(a.move.moveKey || '')), !_st); if(_sc){ dLog(_sc); (battle._tl.form || (battle._tl.form = {}))[battle._tl.lines.length - 1] = true; } }   // Stance Change (Beta 94: marcada — sem pausa vazia antes da linha)
  const _L0 = battle._tl ? battle._tl.lines.length : 0; battle._upDone = false; battle._mvOk = false; battle._hadTarget = false;
  let _r;
  battle._mvStarted = true;
  try { _r = a.type === 'status-move' ? dStatusAct(a) : dMoveAct(a, order); }
  finally { battle._curAtt = null; }
  { // Uproar (falhou antes de atacar => se acalma) e Throat Spray
    const mn = a.type === 'move' ? a.move.moveKey : a.move.Name, nl = battle._tl ? battle._tl.lines.slice(_L0) : [];
    battle._mvLines = nl.slice();
    const ok = a.type === 'move' ? !!battle._mvOk : (nl.length > 0 && !nl.some(l => MOVE_FAIL_RX.test(l)));
    if(a.type === 'move' && normKey(baseMoveNameFromKey(mn)) === 'uproar' && !battle._upDone) uproarAfter(sd, idx, false).forEach(t => dLog(t));
    if(a.type === 'move' && !a.viaSleepTalk && !a.viaDancer && RAMPAGE_MOVES.has(normKey(baseMoveNameFromKey(mn))) && dS(sd).active.includes(idx)) rampAfter(sd, idx, !!battle._mvOk, mn).forEach(t => dLog(t));   // Rampaging
    if(a.type === 'move' && CRASH_MOVES.has(normKey(baseMoveNameFromKey(mn))) && battle._hadTarget && !battle._mvOk) crashLines(sd, idx).forEach(t => dLog(t));   // dano de queda
    if(ok && dS(sd).active.includes(idx)){ const ts = throatSprayLine(sd, idx, mn); if(ts) dLog(ts); }
    if(a.type === 'move' && normKey(baseMoveNameFromKey(mn)) === 'spit up' && battle._mvStarted && dS(sd).active.includes(idx) && dS(sd).hp[idx] > 0 && stockpileOf(sd, idx)){   // Beta 133: Spit Up remove as cargas
      const e = stockpileEnd(sd, idx); dLog(LF.stockpileEnd(battle.sharedPrepared[idx].name) + (e ? ' ' + e : '')); }
  }
  return _r;
}

/* ---------- golpes de dano ---------- */
function dMoveAct(a, order){
  const mk = a && a.move ? normKey(baseMoveNameFromKey(a.move.moveKey || '')) : '';
  const svM = __moldMove, svC = __moldCalled;
  if(mk === 'burning jealousy' || mk === 'alluring voice') battle._bjSnap = Object.assign({}, battle._raised || {});   // Beta 139: quem subiu stat ANTES do golpe (o Weakness Policy do próprio golpe não conta)
  if(a.viaSleepTalk) __moldCalled = true;
  else if(MOLD_MOVES.has(mk)) __moldMove = { idx: a.idx };
  try { return _dMoveAct(a, order); } finally { __moldMove = svM; __moldCalled = svC; beakBlastAfter(a.side, a.idx, a); }   // Beta 142: Beak Blast acaba ao usar
}
function _dMoveAct(a, order){
  if(a.move && !a.move.isStruggle){ const fm = getBattleMoveByKey(dP(a.idx), a.move.moveKey); if(fm) a.move = fm; }   // tipo atual (Electrify / Plasma Fists)
  const sd = a.side, S = dS(sd), idx = a.idx, att = dP(idx), m = a.move;
  const mk = normKey(baseMoveNameFromKey(m.moveKey)), info = lrInfo(att, findMoveInfo(baseMoveNameFromKey(m.moveKey)));   // Beta 150: Long Reach
  const nm = dNm(sd, idx), mn = m.moveName;
  let note = '';
  if(!a.viaSleepTalk && disableBlocks(sd, idx, m.moveKey)){ if(a.semiAttack) S.semis[idx] = null; dLog(LF.disableBlock(att.name, mn)); return null; }   // Disable (onBeforeMove): falha sem gastar PP
  if(!a.viaSleepTalk && !m.isStruggle && imprisonBlocks(sd, idx, m.moveKey)){ if(a.semiAttack) S.semis[idx] = null; dLog(LF.imprisonBlock(att.name, mn)); return null; }   /* Beta 120: Imprison (onFoeBeforeMove): não age, sem gastar PP */
  if(a.viaSleepTalk && healBlockMoveBlocks(sd, idx, m.moveKey)){ dLog(LF.healBlockCant(att.name, mn)); return null; }   // Beta 114: Heal Block — golpe chamado também falha
  if(!a.semiAttack && gravityBlocks(m.moveKey)){ dLog(LF.moveFail(att.name, mn, 'bloqueado pela Gravity')); return null; }
  if(a.semiAttack && !S.semis[idx]) return null;   // Fly/Bounce cancelado (Gravity / Smack Down) antes de atacar
  copycatMark(a, m.moveKey || m.moveName);   // Beta 138: Copycat (turno de carga conta)
  if(a.semiAttack){ S.semis[idx] = null; }
  else if(SEMI_MOVES[mk]){
    const _sunSkip = chargeSkipActive(mk, att);
    const herb = !_sunSkip && mk !== 'sky drop' && normKey(att.item || '') === 'power herb' && !S.itemUsed[idx];
    const _cb = CHARGE_BOOST[mk];   // Electro Shot / Meteor Beam: SpA +1 · Skull Bash: Def +1 (também quando o turno de carga é pulado)
    const _boost = () => dWith(sd, idx, () => applyStageList(sd, _cb));
    if(_sunSkip){ /* sob Sun/Mega Sol (Solar) ou chuva (Electro Shot): sem turno de carga e o Power Herb NÃO é consumido */
      if(_cb) note += ` ${att.name}: ${_boost()}.`;
    }
    else if(herb){ useItem(sd, idx); note = ` ${att.name} usou Power Herb e pulou o turno de carga!`; if(_cb) note += ` ${att.name}: ${_boost()}.`; }
    else {
      S.semis[idx] = { idx, moveKey: m.moveKey, kind: SEMI_MOVES[mk], base: mk, name: mn, tgt: a.tgt, mv: a.viaCopycat ? m : undefined };   // Beta 138: golpe copiado (Copycat)
      markRevealed(sd, idx, baseMoveNameFromKey(m.moveKey));
      if(mk === 'solar beam') dFxMark(sd, idx, 'solar beam carga', sd, idx);
      dLog(LF.semiCharge(att.name, mn, SEMI_MOVES[mk], _cb ? _boost() : '')); return null;
    }
  }
  if(!a.noPP && !consumePP(sd, idx, baseMoveNameFromKey(m.moveKey), pressureCount(sd, idx, m, false, a.tgt))){ dLog(LF.nop(att.name, mn, 'sem PP')); return null; }
  if(!m.isStruggle && !a.viaDancer) markRevealed(sd, idx, baseMoveNameFromKey(m.moveKey));
  if(mk === 'gigaton hammer' && S.lastMove[idx] === 'gigaton hammer'){ dLog(LF.moveFail(att.name, mn, 'não pode ser usado em turnos seguidos')); return null; }
  if(TYPE_LOSE_MOVES[mk]){ const bf = burnUpFail(sd, idx, mk); if(bf){ dLog(LF.moveFail(att.name, mn, bf)); return null; } }   // Burn Up: só Fire
  if(!a.viaDancer && (!a.viaSleepTalk || a.lmSet)){ (S.lastTgt || (S.lastTgt = {}))[idx] = a.tgt ? { sd: a.tgt.sd, slot: a.tgt.slot } : null; }   // Beta 159: alvo do último golpe (Instruct)
  if(!a.viaDancer && (!a.viaSleepTalk || a.lmSet)) S.lastMove[idx] = mk;   /* Beta 120: Dancer não vira o último golpe. Beta 139: nem o chamado por Sleep Talk / Copycat */
  if(!m.isStruggle) choiceLockSet(sd, idx, m.moveKey);
  { const pf = primalMoveFail(m); if(pf){ dLog(LF.moveFail(att.name, mn, pf)); return null; } }
  if(EXPLOSIVE_MOVES.has(mk)){
    const damp = [...dActives('A'), ...dActives('B')].find(x => normKey(dP(x.idx).ability || '') === 'damp' && (x.idx === idx || !attackerIgnoresAbility(dP(idx))));   // Beta 110: Mold Breaker ignora o Damp dos outros
    if(damp){ dLog(LF.moveFail(att.name, mn, 'Damp de ' + dP(damp.idx).name + ' impede explosões')); return null; }
  }
  if(FIRST_TURN_MOVES.has(mk) && (battle.turn !== (S.entry[idx] || 0) + 1 || a.viaInstruct)){   /* Beta 160: pelo Instruct sempre falha */ dLog(LF.moveFail(att.name, baseMoveNameFromKey(m.moveKey), a.viaInstruct ? 'não funciona pelo Instruct' : 'não é o primeiro turno em campo')); return null; }   // Fake Out / First Impression
  if(mk === 'uproar' && !a.noPP){ const fo = dActives(dOpp(sd)); if(fo.length){ const f = fo[Math.floor(battleRandom() * fo.length)]; a.tgt = { sd: dOpp(sd), slot: f.slot }; } }   // Uproar: oponente aleatório
  const tg = dResolveTargets(a, m, mk);
  battle._hadTarget = tg.list.length > 0;
  if(tg.selfAfterSwitch){ dLog(LF.moveFail(att.name, mn, 'o alvo mudou de posição')); return null; }   // Beta 139: Ally Switch
  if(!tg.list.length){ dLog(`${nm} usou <b>${mn}</b>, mas não havia alvo!`); return null; }
  { const t0 = tg.list[0], fr = battleMoveFailReason(sd, idx, m, t0.sd, t0.idx); if(fr){ dLog(LF.moveFail(att.name, mn, fr)); return null; } }   // Snore / Steel Roller / Poltergeist / Aura Wheel / Last Resort
  if(mk === 'round' && order){   // Beta 136: Round — o próximo Round do turno (de qualquer lado) age logo em seguida, ignorando a Speed, com 120 de BP
    const cur = order.indexOf(a), j = order.findIndex((x, k) => k > cur && !x.done && x.type === 'move' && x.move && normKey(baseMoveNameFromKey(x.move.moveKey || '')) === 'round');
    if(j > cur){ const [x] = order.splice(j, 1); order.splice(cur + 1, 0, x); x._roundSrc = true; x._first = Date.now() + Math.random(); delete x._last; } }
  if(FUTURE_MOVES.has(mk)){ const t0 = tg.list[0], fu = futureApply(sd, idx, t0.sd, t0.idx, m); dLog(fu.fail ? LF.moveFail(att.name, mn, fu.fail) : fu.text); return null; }   // Beta 132: Future Sight / Doom Desire
  // Armor Tail / Queenly Majesty: um portador em campo protege a si e ao aliado de golpes de prioridade.
  { const _foeSides = [...new Set(tg.list.filter(t => t.sd !== sd).map(t => t.sd))];
    for(const _fs of _foeSides){
      const _pg = priorityGuardHolder(att, m.moveKey, dActives(_fs).filter(x => dAlive(_fs, x.idx)).map(x => dP(x.idx)));
      if(_pg){ dLog(LF.moveFail(att.name, mn, _pg.ability + ' de ' + _pg.name)); return null; }
    } }
  // Beta 148: Protean / Libero (PrepareHit: antes de Protect, precisão e imunidade). Sucker Punch / Upper Hand que vão falhar no alvo não ativam.
  if(!m.isStruggle && proteanPending(sd, idx)){
    const _t0 = tg.list[0], _x = (order && _t0) ? order.find(z => z.idx === _t0.idx && z.side === _t0.sd) : null;
    let _ptNo = false;
    if(SUCKER_PUNCH_MOVES.has(mk) && _t0 && _t0.sd !== sd) _ptNo = !_x || _x.done || _x.type !== 'move';
    if(mk === 'upper hand' && _t0 && _t0.sd !== sd) _ptNo = !_x || _x.done || !upperHandTargetOK(_x);
    if(!_ptNo){ const _pt = proteanTry(sd, idx, m.moveKey, (m.detail && m.detail.moveType) || (info && info.Type) || ''); if(_pt) dLog(_pt); }   // _dHit relê o Pokémon preparado (tipos novos)
  }
  const spread = tg.spread && tg.list.length > 1;
  let obp = dWith(sd, idx, () => { S.rage = { idx, entry: S.currentEntryTurn || 0, n: S.rageN[idx] || 0 }; return moveOverrideBP(sd, m.moveKey); });
  if(mk === 'round' && a._roundSrc) battle._roundBoost = { idx, turn: battle.turn };   // Beta 136/137: Round depois de outro Round no turno = ×2 (BP mod)
  let hhNote = '';
  let hhMult = 1;
  if(S.hh[idx]){ hhMult = 1.5; S.hh[idx] = false; hhNote = ' (Helping Hand ×1,5)'; }   // o ×1,5 entra no BP de cada alvo (computeBattleDamage: extra.hh) e aparece em "BP Final" no log de cálculo
  // Alvo único: a linha de "usou X!" é fundida com o resultado (igual ao Singles). Golpe em área: cabeçalho + uma linha "↳" por alvo.
  const _hd = `<b>${att.name}</b> usou <b>${mn}</b>!`;
  const ho = { spread, obp, hhMult, order, mk, info, headTxt: spread ? null : _hd, headDone: !!spread, noteTxt: note + hhNote };
  if(spread) dLog(`${_hd}${note}${hhNote} <span style="color:var(--text-dim)">[área ×0,75]</span>`);
  let total = 0, totalAll = 0, anyHit = false, fgHit = false, foeKO = false; const hitMons = [];
  const _spStart = (spread && battle._tl) ? battle._tl.lines.length : -1; ho.fxH = _spStart - 1;
  let _dd = null, _ddBl = false;   // Beta 145: Dragon Darts
  if(mk === 'dragon darts' && !spread && tg.list.length === 1 && tg.list[0].sd !== sd){
    const t1 = tg.list[0], rd = dRedirFor(t1.sd, sd, idx);
    const t2x = (rd != null && rd === t1.idx) ? null : dActives(t1.sd).find(x => x.idx !== t1.idx);
    if(t2x){
      const t2 = { sd: t1.sd, idx: t2x.idx }, f1 = dartsFail(a, t1.sd, t1.idx, info), f2 = dartsFail(a, t2.sd, t2.idx, info);
      const accOf = f => f === 'acc' ? false : (f === 'imm' || !f) ? true : undefined;
      if(!f1 && !f2) _dd = [{ t: t1, n: 1, acc: true }, { t: t2, n: 1, acc: true }];
      else if(f1 && !f2) _dd = [{ t: t2, n: 2, acc: true }];
      else if(!f1 && f2) _dd = [{ t: t1, n: 2, acc: true }];
      else _dd = [{ t: t1, n: f1 === 'imm' ? 1 : null, acc: accOf(f1) }];   // os dois falham: só a falha do alvo escolhido aparece
      if((f1 === 'acc' && !f2) || (f2 === 'acc' && !f1)) _ddBl = true;   // Blunder Policy: um hit desviado por erro de precisão
    }
  }
  if(_dd && _dd.length > 1){ dLog(`${_hd}${note}${hhNote}`); ho.headTxt = null; ho.headDone = true; }   // dois alvos: cabeçalho + uma linha por alvo (com o nome)
  const _tgl = _dd ? _dd.map(x => Object.assign({}, x.t, { _n: x.n, _acc: x.acc })) : tg.list;
  for(const t of _tgl){
    if(battle.finished) break;
    if(_dd && !(dS(t.sd).hp[t.idx] > 0)) continue;
    const r = dHit(a, t.sd, t.idx, _dd ? Object.assign(ho, { dartsHits: t._n, accPre: t._acc }) : ho);
    if(r.hit && r.eff > 0 && !(t.sd === sd && t.idx === idx)){ const _gm = gemConsume(sd, idx, (m.detail && m.detail.moveType) || (info && info.Type) || ''); if(_gm) dLog(_gm); }   // Normal Gem (os outros alvos do golpe em área já foram calculados com o ×1,3) · Beta 136: alvo imune não gasta a gem
    total += r.dealt || 0; totalAll += r.dealtAll || 0; if(r.hit) anyHit = true; if(r.hit && r.eff > 0) fgHit = true;
    if(r.hit && r.sd && r.sd !== sd && !(dS(r.sd).hp[r.idx] > 0)) foeKO = true;
    if(mk === 'glaive rush' && r.hit && r.eff > 0) volOf(sd, idx).wideOpen = battle.turn;   // vale logo após o uso (Showdown: volatile glaiverush) até a próxima ação do usuário   // Glaive Rush acertou: usuário fica Wide Open
    if((mk === 'steel roller' || mk === 'ice spinner') && r.hit && r.eff > 0){ const sr = steelRollerClear(); if(sr) dLog(sr); }   // Steel Roller / Ice Spinner: destroem o terreno (Ice Spinner: mesmo se o usuário cair)
    if(r.hitMon && r.idx !== idx) hitMons.push({ sd: r.sd, idx: r.idx, dragged: !!r.dragged });
  }
  if(_ddBl && !battle.finished && dS(sd).hp[idx] > 0) dBlunder(sd, idx, mk);   // Blunder Policy: depois do golpe (um hit desviado por erro de precisão)
  // Golpe em área: o HP de todos os alvos cai AO MESMO TEMPO (a 1ª linha "↳" já anima todas as barras).
  if(_spStart >= 0 && battle._tl){
    const _tl = battle._tl, _end = _tl.lines.length - 1;
    if(_end >= _spStart){
      const _fin = _tl.snaps[_end];
      for(let i = _spStart; i <= _end; i++){
        const sn = JSON.parse(JSON.stringify(_tl.snaps[i]));
        ['A','B'].forEach(k => { sn[k].hp = Object.assign({}, _fin[k].hp); sn[k].sub = Object.assign({}, _fin[k].sub); });
        _tl.snaps[i] = sn;
      }
    }
  }
  if(!ho.headDone && ho.headTxt) dLog(ho.headTxt);
  const out = {};
  if(RECHARGE_MOVES.has(mk) && anyHit && (total > 0 || totalAll > 0)) S.rech[idx] = true;   // Beta 77: só recarrega se conectou e causou dano
  // Recuo / Struggle
  const rk = mk.replace(/[^a-z]/g, '');
  let recoilBase = 0;
  if(m.isStruggle) recoilBase = Math.max(1, Math.round(att.hpMax * STRUGGLE_RECOIL_FRACTION[0] / STRUGGLE_RECOIL_FRACTION[1]));
  else if(rk === 'steelbeam') recoilBase = Math.max(1, Math.ceil(att.hpMax / 2));
  else if(total > 0 && RECOIL_MOVES_N[rk]){ const rf = RECOIL_MOVES_N[rk]; recoilBase = Math.max(1, Math.round(total * rf[0] / rf[1])); }
  if(recoilBase > 0 && S.hp[idx] > 0){
    const ab = normKey(dP(idx).ability || '');   // habilidade atual (ex.: Rock Head que virou Mummy sofre recuo)
    if((ab === 'magic guard' && !m.isStruggle) || (!m.isStruggle && !ROCK_HEAD_NO_BLOCK.has(rk) && ab === 'rock head')) dLog(`${nm} não sofre recuo (${dP(idx).ability}).`);
    else { if(m.isStruggle) hurtCk(); const b = S.hp[idx]; S.hp[idx] = Math.max(0, b - recoilBase); if(m.isStruggle) hurtSync(); dLog(LF.recoil(att.name, b - S.hp[idx], S.hp[idx], att.hpMax));   // recuo: depois do dano e do nocaute do alvo
      if(S.hp[idx] <= 0){ dLog(LF.faint(att.name)); faintFirst(foeKO ? dOpp(sd) : sd); } }
  }
  // Autodestruição: dano no usuário → nocaute do usuário → nocaute do(s) alvo(s). O usuário cai primeiro.
  if((SELF_KO_MOVES.has(mk) || (mk === 'final gambit' && fgHit)) && S.hp[idx] > 0){
    const b = S.hp[idx]; S.hp[idx] = 0; faintFirst(sd);
    dLog(LF.selfKO(att.name, mk, b, att.hpMax)); dLog(LF.faint(att.name));
    (ho.lateFaints || []).forEach(n => dLog(LF.faint(n)));
  }
  if(TYPE_LOSE_MOVES[mk] && anyHit && fgHit){ const bu = burnUpLose(sd, idx, mk); if(bu) dLog(bu); }   // Beta 104: + Double Shock   // Burn Up: perde o tipo Fire depois de acertar
  battle._mvOk = fgHit;
  if(mk === 'uproar'){ battle._upDone = true; uproarAfter(sd, idx, fgHit, m.moveKey).forEach(t => dLog(t)); }   // Uproar: começa (acorda todos) ou se acalma
  { const byS = hitMons.slice().sort((p, q) => dSpeed(q.sd, q.idx) - dSpeed(p.sd, p.idx));   // o mais rápido primeiro
    magicianLines(sd, idx, byS.filter(x => dS(x.sd).active.includes(x.idx))).forEach(t => dLog(t));   // Magician
    const lo = lifeOrbRecoil(sd, idx, totalAll, info); if(lo){ dLog(lo); if(S.hp[idx] <= 0){ dLog(LF.faint(att.name)); faintFirst(foeKO ? dOpp(sd) : sd); } }   // Life Orb: depois do dano (e do nocaute) do alvo
    const sb = shellBellHeal(sd, idx, totalAll, info); if(sb) dLog(sb);
    gemRefreshIfUsed();   // Shell Bell: dano total do golpe (todos os alvos), depois do recuo, do Magician e do Life Orb
    if(info && info.Contact && !PIVOT_DAMAGE_MOVES.has(mk)) pickpocketLines(sd, idx, byS.filter(x => !x.dragged && dS(x.sd).active.includes(x.idx))).forEach(t => dLog(t)); }   // Pickpocket
  // Mudanças de stage do usuário (Close Combat, Draco Meteor...)
  if(total > 0 && S.hp[idx] > 0 && SELF_STAT_CHANGES[mk]){
    dWith(sd, idx, () => { const ch = SELF_STAT_CHANGES[mk]; const txt = Object.keys(ch).map(k => fmtStageChange(changeStage(sd, k, ch[k]))).join(', '); dLog(`${nm}: ${txt}.`); });
  }
  if(mk === 'order up' && total > 0 && S.hp[idx] > 0){ const ou = orderUpBoost(sd, idx); if(ou) dLog(ou); }   // Beta 144: Order Up · Beta 156: a Sheer Force NÃO tira o bônus (Showdown hasSheerForceBoost; teste orderup.js)
  // Red Card / Eject Button: com vários portadores atingidos, só o mais rápido de cada item ativa.
  let carded = false;
  { const its = (ho.items || []).filter(x => dAlive(x.sd, x.idx) && dS(x.sd).active.includes(x.idx) && heldItem(x.sd, x.idx) === x.it).sort((p, q) => q.spe - p.spe);
    const rc = its.find(x => x.it === 'red card');
    const rcb = (rc && S.hp[idx] > 0) ? (volPeek(sd, idx).ingrain ? 'Ingrain' : commanderLocked(sd, idx) ? 'Commander' : (normKey(att.ability || '') === 'suction cups' ? 'Suction Cups' : null)) : null;
    if(rcb){ useItem(rc.sd, rc.idx); dLog(`<b>${dP(rc.idx).name}</b> mostrou o Red Card para <b>${att.name}</b>, mas ele não saiu (${rcb})!`); }   // consumido, mas não troca
    else if(rc && S.hp[idx] > 0 && S.active[a.slot] === idx && dBench(sd).length){
      useItem(rc.sd, rc.idx); dLog(`<b>${dP(rc.idx).name}</b> mostrou o Red Card para <b>${att.name}</b>!`);
      const bench = dBench(sd), to = bench[Math.floor(battleRandom() * bench.length)];
      dLogEntry(LF.dragged(att.name, dP(to).name), true); dEnter(sd, a.slot, to, false); carded = true;
    }
    const ej = its.find(x => x.it === 'eject button' && !commanderLocked(x.sd, x.idx));   // Beta 144: Commander — o Eject Button não ativa
    if(ej && dAlive(ej.sd, ej.idx) && dBench(ej.sd).length){
      useItem(ej.sd, ej.idx); dLog(`<b>${dP(ej.idx).name}</b> usou o Eject Button!`);
      out.eject = { sd: ej.sd, slot: dS(ej.sd).active.indexOf(ej.idx), idx: ej.idx };
    } }
  if(!carded && PIVOT_DAMAGE_MOVES.has(mk) && fgHit && S.hp[idx] > 0 && dBench(sd).length) out.pivot = { pass: false, via: mn };   // com Eject Button o atacante também troca (depois)
  return out;
}
function dSetStatus(tSd, tIdx, st, by){
  const T = dS(tSd); T.status[tIdx] = st; if(st === 'Asleep'){ T.sleepCounter[tIdx] = 0; if(T.restSleep) delete T.restSleep[tIdx]; } if(st === 'Frozen') T.frozenCounter[tIdx] = 0; T.toxicCounter[tIdx] = 0;
  dLog(LF.statusGain({ name: dP(tIdx).name, newStatus: st, oldStatus: 'Healthy' }));
}
function dSec(sd, idx, tSd, tIdx, info, mk){
  if(!battleSecEffects) return;
  const ov = SEC_OVERRIDES[mk];
  if(!info || (!ov && (!info.SecondaryEffect || !info.SecEffects || !info.SecEffects.length))) return;
  const att = dP(idx), def = dP(tIdx), T = dS(tSd);
  if(sheerForceOn(att, info)) return;   // Sheer Force: remove os efeitos secundários (o BP Mod ×1,3 vem do Teambuilder)
  const _ig = attackerIgnoresAbility(att);   // Beta 109: Mold Breaker ignora Shield Dust e as imunidades quebráveis (Showdown flags.breakable)
  const blocked = (normKey(def.ability || '') === 'shield dust' && !_ig) || normKey(def.item || '') === 'covert cloak';
  const serene = normKey(att.ability || '') === 'serene grace';
  const dT = typesOfP(def), dAb = normKey(def.ability || ''), bAb = _ig ? '' : dAb;
  const _pvAlly = () => !_ig && fieldMons(tSd).some(i => abOf(tSd, i) === 'pastel veil');
  const _corr = normKey(att.ability || '') === 'corrosion';   // Beta 125: Corrosion envenena Poison / Steel
  const IMM = {
    Burned: () => dT.includes('Fire') || dAb === 'comatose' || ['water veil','water bubble','thermal exchange'].includes(bAb),   // Beta 109: Mold Breaker ignora (Comatose não)
    Poisoned: () => (!_corr && (dT.includes('Poison') || dT.includes('Steel'))) || dAb === 'comatose' || ['immunity','pastel veil'].includes(bAb) || _pvAlly(),   // Beta 110: Pastel Veil do aliado também · Beta 125: Corrosion
    'Badly Poisoned': () => (!_corr && (dT.includes('Poison') || dT.includes('Steel'))) || dAb === 'comatose' || ['immunity','pastel veil'].includes(bAb) || _pvAlly(),   // Beta 101: "Badly Poison" na coluna N (Poison Fang)
    Paralyzed: () => dT.includes('Electric') || dAb === 'comatose' || bAb === 'limber',
    Frozen: () => dT.includes('Ice') || dAb === 'comatose' || bAb === 'magma armor' || sunOnFor(tSd, tIdx),   // sol: não congela
    Asleep: () => dAb === 'comatose' || ['insomnia','vital spirit','sweet veil'].includes(bAb),
  };
  const STAT = STAGE_NAME_MAP;
  (ov || info.SecEffects).forEach(({ chance, effect }) => {
    const mm = String(effect).match(/^(atk|def|spa|spd|spe|acc|eva)\s*([+-])\s*(\d+)$/i);
    const allN = secAllBoost(effect);   // Ancient Power: All+1 (usuário)
    const toUser = (!!mm && mm[2] === '+') || allN > 0;
    if(!toUser && blocked) return;
    if(!battleSecAlways && !(battleRandom() * 100 < Math.min(100, chance * (serene ? 2 : 1)))) return;
    if(allN){ if(dS(sd).hp[idx] > 0) dWith(sd, idx, () => dLog(`${dNm(sd, idx)} ${applyStageList(sd, SEC_ALL_STATS.map(st => [st, allN]))}.`)); return; }
    if(mm){
      const stat = STAT[mm[1].toLowerCase()], n = Number(mm[3]);
      if(toUser){ if(dS(sd).hp[idx] > 0) dWith(sd, idx, () => dLog(`${dNm(sd, idx)} ${fmtStageChange(changeStage(sd, stat, n))}.`)); }
      else if(T.hp[tIdx] > 0) dWith(tSd, tIdx, () => { const r = changeStage(tSd, stat, -n, { ignoreAbility: attackerIgnoresAbility(att), byFoe: tSd !== sd, src: { sd, idx } }); if(!r.blocked) dLog(`${dNm(tSd, tIdx)} ${fmtStageChange(r)}.`); });   // bloqueado (Clear Body...): sem mensagem
      return;
    }
    if(T.hp[tIdx] <= 0) return;
    let key = normKey(secPick(effect));
    if(key === 'jealousy'){ if((battle._bjSnap || {})[tSd + tIdx] !== battle.turn) return; key = 'burn'; }
    if(key === 'allure'){ if((battle._bjSnap || {})[tSd + tIdx] !== battle.turn) return; key = 'confusion'; }   // Beta 142: Alluring Voice   // Beta 139: Burning Jealousy
    if(key === 'flinch'){ if(dFlinchOK(tSd, tIdx) && !flinchImmune(def, attackerIgnoresAbility(att))) T.flinch[tIdx] = true; return; }   // só se o alvo ainda vai agir
    if(key === 'traps'){ if(dS(sd).hp[idx] > 0){ const ce = cantEscapeApply(sd, idx, tSd, tIdx, info.Name); if(ce.text) dLog(ce.text); } return; }   // Spirit Shackle / Anchor Shot
    if(key === 'throat chop'){ throatChopApply(tSd, tIdx); return; }   // sem mensagem (como no jogo)
    if(key === 'eerie spell'){ const es = ppCutLast(tSd, tIdx, 3, 'Eerie Spell'); if(es) dLog(es); return; }   // Beta 139
    if(key === 'salt cure'){ const sc = saltCureApply(tSd, tIdx); if(sc) dLog(sc); return; }   // Beta 111: Salt Cure
    if(key === 'norecover2t'){ const hb = healBlockSecondary(tSd, tIdx, _ig); if(hb) dLog(hb); return; }   // Beta 114: Psychic Noise (Heal Block 2 turnos)
    if(key === 'syrup'){ if(dS(sd).hp[idx] > 0){ const sy = syrupApply(sd, idx, tSd, tIdx); if(sy) dLog(sy); } return; }   // Beta 107: Syrup Bomb
    if((key === 'confusion' || key === 'dire claw' || SEC_STATUS_KEYS.has(key)) && safeguardBlocks(tSd, tIdx, sd, idx, true)) return;   // Beta 115: Safeguard (em silêncio)
    if(key === 'confusion'){ const c = applyConfusion(tSd, tIdx, true, _ig); if(c.ok) dLog(c.text); return; }
    const st = { burn:'Burned', poison:'Poisoned', 'badly poison':'Badly Poisoned', 'badly posion':'Badly Poisoned', 'badly poisoned':'Badly Poisoned', toxic:'Badly Poisoned', paralyze:'Paralyzed', freeze:'Frozen', sleep:'Asleep' }[key === 'dire claw' ? direClawPick() : key];
    if(!st || getStatusOf(tSd, tIdx) !== 'Healthy' || IMM[st]() || (!_ig && abOfP_ps(bAb)) || (!_ig && leafGuardBlocks(tSd, tIdx)) || (!_ig && flowerVeilOn(tSd, tIdx)) || (st === 'Asleep' && (uproarActive() || (sweetVeilOn(tSd) && !_ig)))) return;
    dSetStatus(tSd, tIdx, st);
    abilityStatusCureLines(tSd, tIdx).forEach(t => dLog(t));   // Beta 109: passou pelo Mold Breaker => a habilidade cura na hora
  });
}
// Beta 145: Dragon Darts (Showdown smartTarget: getSmartTargets + hitStep*): 1º hit no alvo escolhido, 2º no aliado dele. Se um dos dois
//  não levaria dano (proteção, semi-invulnerável, errou pela precisão, imunidade de tipo ou habilidade), os 2 hits vão no outro. Follow Me /
//  Rage Powder: os 2 hits no centro das atenções. Mirando o aliado: os 2 hits nele. Tatsugiri no Commander nunca é alvo (Champions).
//  Devolve o motivo da falha ('prot' / 'semi' / 'acc' / 'imm') ou null. A precisão é sorteada aqui (uma vez por alvo, como no Showdown).
function dartsFail(a, tSd, tIdx, info){
  const sd = a.side, idx = a.idx, att = dP(idx), def = dP(tIdx), T = dS(tSd), m = a.move, mk = 'dragon darts';
  const pv = protectionVerdict(mk, { status: false, spread: false, priority: effMovePriority(att, m.moveKey), contact: !!(info && info.Contact), pierce: piercesProtect(att, info) }, { prot: T.prot[tIdx] || null, wide: T.wide, quick: T.quick, crafty: false, mat: T.mat });
  if(pv.blocked) return 'prot';
  const noGuard = normKey(att.ability || '') === 'no guard' || normKey(def.ability || '') === 'no guard' || lockOnSureP(att, def);
  const ds = T.semis[tIdx];
  if(ds && ds.kind !== 'charge' && !noGuard && !SEMI_HITTERS[ds.kind].has(mk)) return 'semi';
  const mtype = (m.detail && m.detail.moveType) || (info && info.Type) || 'Dragon';
  const acc = (noGuard || teleSureHit(tSd, tIdx, mk, ds)) ? 101 : battleHitAccuracy(mk, info, tSd, tIdx, att);
  if(battleAccuracyEnabled && acc < 101 && battleRandom() * 100 >= acc) return 'acc';
  if(abilityTypeImmunity(att, def, mtype, m.moveKey)) return 'imm';
  if(heldItem(tSd, tIdx) !== 'ring target'){ const c = TYPE_CHART[mtype] || {}; const e = [def.type1, def.type2, def.type3].filter(Boolean).reduce((p, t) => p * (c[t] !== undefined ? c[t] : 1), 1); if(e === 0) return 'imm'; }
  return null;
}
function dHit(a, tSd, tIdx, o){   // Beta 113: Shell Side Arm decide físico/especial contra ESTE alvo
  if(o && o.mk === 'shell side arm'){ const ph = ssaDecide(a.side, a.idx, tSd, tIdx);
    return ssaExec(ph, () => _dHit(a, tSd, tIdx, Object.assign({}, o, { info: MOVES['shell side arm'] || o.info }))); }
  return _dHit(a, tSd, tIdx, o);
}
function _dHit(a, tSd, tIdx, o){
  const sd = a.side, idx = a.idx, S = dS(sd), T = dS(tSd);
  let att = dP(idx), def = dP(tIdx);   // let: Mummy / Wandering Spirit trocam a habilidade no meio do golpe
  const m = a.move, mk = o.mk, info = o.info;
  let mv = (o.spread && att.sprMap && att.sprMap[m.moveKey]) ? att.sprMap[m.moveKey] : m;
  const nm = dNm(sd, idx), dn = dNm(tSd, tIdx), res = { dealt: 0, hit: false };
  const sp = !!o.spread, flushHead = () => { if(o.headTxt && !o.headDone) dLog(o.headTxt); o.headDone = true; };
  // Beta 148: Upper Hand / Sucker Punch falham ANTES do Protect do alvo (Showdown onTry vem antes do TryHit)
  if(mk === 'upper hand'){   // Upper Hand: o alvo precisa ainda ir usar um golpe de dano com prioridade +1 a +3
    const x = o.order.find(z => z.idx === tIdx && z.side === tSd);
    if(!x || x.done || !upperHandTargetOK(x)){ dLog(LF.moveFail(att.name, m.moveName, (x && x.done) ? def.name + ' já agiu' : def.name + ' não vai usar golpe de prioridade')); o.headDone = true; return res; }   // v1.1.18: o motivo diz quem era o alvo
  }
  if(SUCKER_PUNCH_MOVES.has(mk)){
    const x = o.order.find(z => z.idx === tIdx && z.side === tSd);
    if(!x || x.done || x.type !== 'move'){ dLog(LF.moveFail(att.name, m.moveName, (x && x.done) ? def.name + ' já agiu' : def.name + ' não vai usar golpe de dano')); o.headDone = true; return res; }   // v1.1.18: o motivo diz quem era o alvo
  }
  let pierced = null;   // Beta 150: Piercing Drill / Unseen Fist
  { const _pv = protectionVerdict(mk, { status: false, spread: dMoveKind(m, false) === 'spread', priority: effMovePriority(att, m.moveKey), contact: !!(info && info.Contact), pierce: piercesProtect(att, info) }, { prot: T.prot[tIdx] || null, wide: T.wide, quick: T.quick, crafty: false, mat: T.mat });
    if(_pv.blocked){
      let note = '', fnt = false;
      if(_pv.contact && S.hp[idx] > 0){
        note = applyProtectContact(_pv.contact, {
          name: att.name, hpMax: att.hpMax, ability: att.ability, t1: att.type1, t2: att.type2,
          hp: () => S.hp[idx], setHp: v => { S.hp[idx] = v; },
          status: () => getStatusOf(sd, idx), setStatus: st => { S.status[idx] = st; S.toxicCounter[idx] = 0; },
          corr: normKey(def.ability || '') === 'corrosion',   /* Beta 125: Baneful Bunker de quem tem Corrosion */
          blocked: st => !!statusBlockReason(sd, idx, st, normKey(def.ability || '') === 'corrosion' ? { ability: 'Corrosion' } : null) || safeguardOn(sd) || flowerVeilOn(sd, idx),   /* Beta 116 */
          stage: (stat, d) => dWith(sd, idx, () => fmtStageChange(changeStage(sd, stat, d)))
        });
        fnt = S.hp[idx] <= 0;
      }
      const side = PROTECT_SIDE_FLAG[_pv.by];
      dLog(sp ? (side ? `<b>${protectName(_pv.by)}</b> protegeu <b>${def.name}</b>!${note}` : `<b>${def.name}</b> se protegeu!${note}`) : LF.blocked({ attackerName: att.name, moveName: m.moveName, defenderName: def.name, by: _pv.by, note, attackerFainted: fnt })); dProtMark(tSd, tIdx, 'hit');
      o.headDone = true; return res;
    }
    if(_pv.lift){ T.prot[tIdx] = false; T.wide = false; T.quick = false; T.mat = false; dLog(`A proteção de <b>${def.name}</b> foi quebrada por <b>${m.moveName}</b>!`); }
    if(_pv.pierced){ pierced = _pv.pierced; flushHead(); dLog(LF.pierce(att, def)); }
  }
  if(psychicTerrainBlocks(att, m.moveKey, tSd, tIdx, sd)){ dLog(sp ? `${LF.psyTerrainBlock(def.name)}` : LF.moveFail(att.name, m.moveName, LF.psyTerrainBlock(def.name))); o.headDone = true; return res; }   // Psychic Terrain
  const noGuard = normKey(att.ability || '') === 'no guard' || normKey(def.ability || '') === 'no guard' || lockOnSureP(att, def);   // Beta 137: Lock-On
  const dsemi = T.semis[tIdx];
  if(dsemi && dsemi.kind !== 'charge' && !noGuard && !SEMI_HITTERS[dsemi.kind].has(mk)){ dFxNote('miss', tSd, tIdx); dLog(sp ? `<b>${def.name}</b> está invulnerável!` : LF.miss({ attackerName: att.name, moveName: m.moveName, semiDodge: def.name })); o.headDone = true; return res; }
  if(telepathyBlocks(sd, idx, tSd, tIdx, att)){ flushHead(); dLog(LF.telepathy(def.name)); return res; }   // Beta 108: Telepathy
  const mtype = (m.detail && m.detail.moveType) || (info && info.Type) || '';
  const dAb = normKey(def.ability || '');
  const stormNoMiss = !dsemi && !attackerIgnoresAbility(att) && ((mtype === 'Water' && dAb === 'storm drain') || (mtype === 'Electric' && dAb === 'lightning rod'));
  const acc = (noGuard || stormNoMiss || teleSureHit(tSd, tIdx, mk, dsemi) || minimizeSureHit(mk, tSd, tIdx, dsemi)) ? 101 : battleHitAccuracy(mk, info, tSd, tIdx, att);   // Telekinesis no alvo: sempre acerta
  if(mk === 'poltergeist'){ flushHead(); dLog(LF.poltergeist(def.name, itemNameNow(tSd, tIdx))); }   // antes da checagem de precisão
  const accRoll = battleRandom() * 100;
  if(o.accPre === false || (o.accPre !== true && battleAccuracyEnabled && acc < 101 && accRoll >= acc)){ dFxNote('miss', tSd, tIdx); dLog(sp ? `errou <b>${def.name}</b>!` : LF.miss({ attackerName: att.name, moveName: m.moveName })); o.headDone = true; dBlunder(sd, idx, mk); return res; }   // Beta 142: Blunder Policy
  { const sbt = screenBreakText(mk, mtype, tSd, tIdx); if(sbt){ flushHead(); dLog(sbt); } }   // Brick Break / Psychic Fangs / Raging Bull: acertou => quebra as telas do lado do alvo (até de aliado) antes do dano
  let semiCut = false;
  if(dsemi && SEMI_GROUND_CANCEL.has(mk) && (dsemi.base === 'fly' || dsemi.base === 'bounce')){ flushHead(); T.semis[tIdx] = null; semiCut = true; dLog(`${dn} foi derrubado e perdeu ${dsemi.name}!`); }
  // Absorção por habilidade
  const imm = abilityTypeImmunity(att, def, mtype, m.moveKey);
  if(ABSORB_EFFECT[imm]){
    flushHead();
    const fx = ABSORB_EFFECT[imm];
    if(imm === 'Flash Fire'){ const had = T.ff[tIdx]; T.ff[tIdx] = true; dLog(`${dn} absorveu o golpe com Flash Fire! ${had ? '(boost já ativo)' : 'Seus golpes de Fire ficam ×1,5.'}`); }
    else if(fx.stage){
      const [bst, bn] = fx.stage;
      dWith(tSd, tIdx, () => { if(canChangeStage(tSd, bst, bn)){ const r = changeStage(tSd, bst, bn); dLog(`${dn} absorveu o golpe com ${imm}! ${fmtStageChange(r)}.`); } else dLog(`${dn} é imune (${imm}).`); });
    } else {
      const hpNow = T.hp[tIdx], heal = healBlocked(tSd, tIdx) ? 0 : Math.min(def.hpMax - hpNow, Math.max(1, Math.floor(def.hpMax * fx.heal)));   // Beta 114: Heal Block
      if(heal > 0){ T.hp[tIdx] = hpNow + heal; dLog(`${dn} absorveu o golpe com ${imm} e recuperou ${heal} HP.`); } else dLog(`${dn} é imune (${imm}).`);
    }
    return res;
  }
  if(mk === 'pollen puff' && tSd === sd && tIdx !== idx){   // Beta 108: Pollen Puff no aliado = cura 50% (passa pelo substituto)
    if(imm){ flushHead(); dLog(`${dn} é imune (${imm}).`); return res; }
    if(volPeek(tSd, tIdx).healBlock > 0){ o.headDone = true; dLog(LF.moveFail(att.name, m.moveName, def.name + ' está sob Heal Block')); return res; }
    const h = Math.min(def.hpMax - T.hp[tIdx], Math.floor(def.hpMax * 0.5));
    if(!(h > 0)){ o.headDone = true; dLog(LF.moveFail(att.name, m.moveName, def.name + ' está com o HP cheio')); return res; }
    flushHead(); T.hp[tIdx] += h; dLog(LF.floralHeal(def.name, h, T.hp[tIdx], def.hpMax)); res.hit = true; return res;
  }
  const hasSash = heldItem(tSd, tIdx) === 'focus sash';
  const _sturdy = normKey(def.ability || '') === 'sturdy' && !attackerIgnoresAbility(att) && tIdx !== idx;   // Sturdy: golpe de OUTRO Pokémon
  let sturdyHeld = false;
  const subBypass = SUB_BYPASS_MOVES.has(mk) || normKey(att.ability || '') === 'infiltrator' || ignoresSubs(att);   // Stalwart
  const declared = (m.detail && m.detail.multiHits) || 1;
  const buList = mk === 'beat up' ? beatUpList(sd, idx) : null;   // Beta 146: Beat Up (um hit por membro do time)
  const tripleBP = buList ? buList.map(x => x.bp) : ((m.detail && m.detail.tripleHitsBP) || null);   // Triple Axel / Triple Kick
  const skillLink = normKey(att.ability || '') === 'skill link';
  const nHits = o.dartsHits != null ? o.dartsHits : battleMultiHitCount(mk, declared, tripleBP, skillLink);   // Beta 145: Dragon Darts em 2 alvos = 1 hit em cada
  const perHitAcc = battleMultiHitPerHitAcc(mk, tripleBP);
  const hpBefore = T.hp[tIdx], atkStatus = getStatusOf(sd, idx);
  let subAbs = 0, hpDone = 0, totalDmg = 0, lastRes = null, sash = false, endured = false, crit = false, lastRoll = 1, hitsDone = 0, missAt = 0, debrisLayers = 0;
  const debris = dAb === 'toxic debris' && !attackerIgnoresAbility(att) && !!(m.detail && m.detail.isPhysical) && tSd !== sd;
  const cRA = (info && info.Contact) ? contactRecoilAbility(def) : null; let dsgHit = false, cHurt = 0, fband = 0, hHurt = 0, helmetKO = false, msCK = false; const abilN = []; let berryTxt = '';   // Beta 135: berry antes do dano
  const hitRecs = []; let csPend = null, krFlinch = false;
  const _fickle = fickleRoll(mk); __fickleAllOut = _fickle;
  try {
  for(let h = 0; h < nHits; h++){
    // Triple Axel/Kick e Population Bomb: precisão antes de cada hit (Skill Link: só a inicial).
    if(h > 0 && perHitAcc && !skillLink && battleAccuracyEnabled && acc < 101 && battleRandom() * 100 >= acc){ missAt = h + 1; break; }
    const hc = rollCrit(sd, idx, m.moveKey, tSd, tIdx);   // estágio de crítico
    const ri = Math.floor(battleRandom() * 16);
    const hbp = tripleBP ? calcBpFinal(tripleBP[h], bpModsForBase(m.detail || {}, tripleBP[h], att).mods) : o.obp;
    const r = dCalc(sd, idx, tSd, tIdx, mv, ROLL_MULTS[ri], hc, hbp, nHits > 1 || !!tripleBP, ((o.hhMult || 1) !== 1 || pierced) ? Object.assign({}, (o.hhMult || 1) !== 1 ? { hh: o.hhMult } : {}, pierced ? { pierce: pierced } : {}) : null);
    lastRes = r; lastRoll = ROLL_MULTS[ri]; hitsDone++; if(hc) crit = true;
    const _hb = T.hp[tIdx];
    const curSub = T.subs[tIdx] || 0; let hitSub = false, ifb = false;
    if(!(curSub > 0 && !subBypass) && iceFaceBlocks(att, tSd, tIdx, m.moveKey)){ ifb = true; abilN.push(iceFaceBreak(tIdx)); }   // Ice Face: sem dano
    let dsgB = false;
    if(!ifb && !(curSub > 0 && !subBypass) && disguiseBlocks(att, tSd, tIdx, r)){ ifb = true; dsgB = true; dsgHit = true; disguiseMark(tIdx); if(h === 0) crit = false; }   // Beta 153: Disguise (sem dano, sem crítico)
    if(ifb){ /* nenhum dano neste hit */ }
    else if(curSub > 0 && !subBypass){ const toSub = Math.min(curSub, r.damage); T.subs[tIdx] = curSub - toSub; subAbs += toSub; hitSub = true; }
    else {
      const pre = T.hp[tIdx]; let nh = pre - r.damage;
      if(nh <= 0 && _sturdy && pre === def.hpMax){ nh = 1; sturdyHeld = true; }   // Sturdy antes do Focus Sash (multistrike: só com HP cheio)
      else if(nh <= 0 && hasSash && !sash && pre === def.hpMax && pre === hpBefore){ nh = 1; sash = true; useItem(tSd, tIdx); }   // Focus Sash é consumido
      else if(nh <= 0 && T.endure && T.endure[tIdx]){ nh = 1; endured = true; }
      else if(nh <= 0 && pre > 0 && focusBandSaves(tSd, tIdx)){ nh = 1; fband++; }   // Focus Band: 10% a cada hit
      nh = Math.max(0, nh); hpDone += pre - nh; T.hp[tIdx] = nh;
      if(r.typeEff > 0) counterHitRecord(tSd, tIdx, sd, idx, pre - nh, !!(mv.detail && mv.detail.isPhysical));   // Counter / Mirror Coat / Metal Burst
      if(debris && pre - nh > 0 && setHazard(sd, 'tspikes')) debrisLayers++;   // Toxic Debris: cada hit físico (que não acerta o substituto) espalha Toxic Spikes no lado do atacante
    }
    totalDmg += ifb ? 0 : r.damage;
    const ms = nHits > 1 || !!tripleBP, hN = [], attPre = S.hp[idx];
    let hPre = '';
    if(!hitSub){ const rb = resistBerryEat(tSd, tIdx, r.calc, _hb); if(rb){ if(ms) hPre = rb; else berryTxt = rb; } }   // Beta 124: berry de resistência   // Beta 101: multistrike — efeitos de cada hit logo depois dele
    // Rough Skin / Iron Barbs: cada hit de contato que acerta o Pokémon (não o substituto), mesmo com 0 de dano (imune: não ativa — Beta 101)
    if(cRA && !hitSub && r.typeEff > 0 && S.hp[idx] > 0 && normKey(att.ability || '') !== 'magic guard'){ const b = S.hp[idx]; S.hp[idx] = Math.max(0, b - Math.max(1, Math.floor(att.hpMax / 8))); if(ms){ hN.push(LF.contactHurt(att.name, cRA, b - S.hp[idx], S.hp[idx], att.hpMax)); if(S.hp[idx] <= 0) msCK = true; } else cHurt += b - S.hp[idx]; }
    // Rocky Helmet do alvo: cada hit de contato que acerta o Pokémon tira 1/6 do HP máx. do atacante
    if(info && info.Contact && !hitSub && r.typeEff > 0 && S.hp[idx] > 0 && tIdx !== idx){ const rh = rockyHelmetDmg(att, tSd, tIdx); if(rh){ const b = S.hp[idx]; S.hp[idx] = Math.max(0, b - rh); if(ms){ hN.push(LF.contactHurt(att.name, 'Rocky Helmet', b - S.hp[idx], S.hp[idx], att.hpMax)); if(S.hp[idx] <= 0) msCK = true; } else hHurt += b - S.hp[idx]; if(S.hp[idx] <= 0) helmetKO = true; } }
    if(!hitSub && !ifb && r.typeEff > 0){ const pt = poisonTouchLine(sd, idx, tSd, tIdx, info); if(pt) (ms ? hN : abilN).push(pt); }   // Poison Touch (cada hit)
    if(!hitSub && r.typeEff > 0){ const cbd = cursedBodyRoll(tSd, tIdx, sd, idx, mk); if(cbd) (ms ? hN : abilN).push(cbd); }   // Cursed Body (cada hit que atinge o Pokémon; aliado também)
    if(!hitSub && !ifb && r.typeEff > 0){ const cch = cuteCharmRoll(tSd, tIdx, sd, idx, !!(info && info.Contact)); if(cch) (ms ? hN : abilN).push(cch); }   // Beta 101: Cute Charm (cada hit de contato)
    if(!hitSub && !ifb && r.typeEff > 0) hitReactAbilities(sd, idx, tSd, tIdx, !!(mv.detail && mv.detail.isPhysical), !!(info && info.Contact), { eff: r.typeEff, mk, crit: !!hc, type: (mv.detail && mv.detail.moveType) || (info && info.Type) || '' }).forEach(t => (ms ? hN : abilN).push(t));   /* Beta 116: Weak Armor / Gooey / Tangling Hair */
    if(!hitSub && r.typeEff > 0 && !krFlinch && T.hp[tIdx] > 0 && tIdx !== idx && dFlinchOK(tSd, tIdx)){   // King's Rock: chance independente a cada hit
      const krc = kingsRockChance(att, sd, idx, info, mk, def);
      if(krc && (battleSecAlways || battleRandom() * 100 < krc)){ krFlinch = true; T.flinch[tIdx] = true; }
    }
    hitRecs.push({ damage: ifb ? 0 : r.damage, rollIdx: ri, isCrit: dsgB ? false : hc, calc: r.calc, hpBefore: _hb, hpAfter: T.hp[tIdx], subAfter: T.subs[tIdx] || 0, attHp: attPre, pre: hPre, bu: buList ? buList[h] : undefined });
    // Static / Flame Body / Spicy Spray: a cada hit que atinge o Pokémon (multistrike: vale já para o hit seguinte; a linha sai junto do hit)
    if(!hitSub && !ifb && r.typeEff > 0 && S.hp[idx] > 0 && !(tSd === sd && tIdx === idx) && !csPend){   // Beta 89: também quando o ALIADO acerta (Showdown onDamagingHit não olha o lado)
      const cs = contactStatusRoll(def, att, info, sd, idx, tSd, tIdx);
      if(cs){ if(nHits > 1 || tripleBP){ S.status[idx] = cs.status; if(cs.status === 'Asleep') S.sleepCounter[idx] = 0; S.toxicCounter[idx] = 0; hN.push(LF.statusGain({ name: att.name, newStatus: cs.status, oldStatus: 'Healthy' }) + ` (${cs.by})`); } else csPend = cs; }
    }
    // Effect Spore: cada hit de contato que atinge o Pokémon sorteia; se o atacante dormir, o golpe acaba na hora.
    let esSleep = false;
    if(info && info.Contact && !hitSub && tIdx !== idx && r.typeEff > 0 && normKey(def.ability || '') === 'effect spore'){
      const es = effectSporeRoll(sd, idx);
      if(es){ (ms ? hN : abilN).push(LF.effectSpore(def.name, att.name, es)); esSleep = es === 'Asleep'; }
    }
    // Mummy / Wandering Spirit: golpe de contato que atingiu o Pokémon (não o substituto). Os próximos hits já usam as habilidades novas.
    if(info && info.Contact && !hitSub && tIdx !== idx && r.typeEff > 0){
      const _ppA = dP(idx), _ppT = dP(tIdx);
      const cal = contactAbilityLines(sd, idx, tSd, tIdx);
      if(cal.length && !ms){ if(!battle._ppHold) battle._ppHold = {}; if(!(idx in battle._ppHold)) battle._ppHold[idx] = _ppA; if(!(tIdx in battle._ppHold)) battle._ppHold[tIdx] = _ppT; }   // Beta 114: card só muda na linha do Mummy
      if(cal.length){ cal.forEach(t => (ms ? hN : abilN).push(t)); att = dP(idx); def = dP(tIdx); mv = (o.spread && att.sprMap && att.sprMap[m.moveKey]) || getBattleMoveByKey(att, m.moveKey) || mv; }
    }
    if(dsgB) (ms ? hN : abilN).push(disguiseBust(tSd, tIdx));   // Beta 153: Disguise caiu (−1/8 do HP)
    if(ms){ const _bm = berryMidHitLines(tSd, tIdx).concat(berryMidHitLines(sd, idx)); if(_bm.length){ _bm.forEach(t => hN.push(t)); hitRecs[hitRecs.length - 1].berryMid = [[tSd, tIdx], [sd, idx]].filter(([x, y]) => (battle.sides[x].itemUsed || {})[y]); } }   // Beta 152: Sitrus / Oran logo depois do hit
    { const hr = hitRecs[hitRecs.length - 1]; if(hN.length) (hr.notes || (hr.notes = [])).push(...hN); hr.attPost = S.hp[idx]; hr.tPost = T.hp[tIdx]; }
    if(S.hp[idx] <= 0) break;   // o atacante caiu (Rough Skin): ele cai primeiro
    if(esSleep) break;   // Effect Spore fez o atacante dormir
    if(T.hp[tIdx] <= 0) break;
  }
  } finally { __fickleAllOut = false; }
  const subbed = subAbs > 0 && hpDone === 0;
  const dealt = subbed ? subAbs : Math.max(0, hpDone);   // Beta 152: soma dos hits (a Sitrus no meio do multi-hit não desconta)
  if(!dsgHit && !hitRecs.some(h => h.calc && h.damage === 0 && h.calc.damage > 0)) cpuMemNote(sd, idx, tSd, tIdx, mv, nHits > 1 || tripleBP ? (totalDmg > 0 ? Infinity : 0) : totalDmg);   // v1.1.24
  if(hpDone > 0 && tIdx !== idx) battleHitRecord(sd, idx, tSd, tIdx);
  if(hpDone > 0 && tIdx !== idx) berserkNote(tSd, tIdx, hpDone, nHits > 1 || !!tripleBP || o.dartsHits != null);   // Beta 151: Berserk   // Avalanche / Revenge do alvo: "o atacante me causou dano neste turno"
  res.dealt = hpDone; res.dealtAll = dealt; res.hit = true; res.eff = lastRes ? lastRes.typeEff : 0; res.hitMon = dealt > 0 && !subbed; res.sd = tSd; res.idx = tIdx;
  if(battle._tl && hitRecs.length){
    const rec = { _dblCalc: true, type: 'move', attackerName: att.name, defenderName: def.name, moveName: m.moveName, defenderMax: def.hpMax };
    if(nHits > 1 || tripleBP){ rec.hits = hitRecs; rec.multiStrike = true; rec.missAt = missAt; rec.calc = Object.assign({}, hitRecs[0].calc, { multi: hitRecs.length, damage: totalDmg }); }
    else { rec.calc = hitRecs[0].calc; rec.rollIdx = hitRecs[0].rollIdx; rec.hpBefore = hitRecs[0].hpBefore; rec.defenderAfter = hitRecs[0].hpAfter; }
    battle._tl.actions.push(rec);
  }
  const eff = lastRes.typeEff;
  const _rec = { attackerName: att.name, defenderName: def.name, moveName: m.moveName, defenderMax: def.hpMax, damage: dealt, typeEff: eff,
    rollIdx: hitRecs[hitRecs.length - 1].rollIdx, isCrit: crit, defenderAfter: T.hp[tIdx], subHit: subbed, subAbsorbed: subAbs,
    subBroken: (T.subs[tIdx] || 0) <= 0, subRemain: T.subs[tIdx] || 0, fainted: T.hp[tIdx] <= 0 && !subbed, focusSashConsumed: sash, sturdyHeld, endureHeld: endured,
    hitNote: (!sp && !o.headDone) ? (o.noteTxt || '') : '', fickle: _fickle && eff > 0, berryNote: berryTxt };
  // Autodestruição (Self-Destruct, Explosion... / Final Gambit que acertou): o nocaute do alvo vem depois do nocaute do usuário
  if(_rec.fainted && S.hp[idx] > 0 && (SELF_KO_MOVES.has(mk) || (mk === 'final gambit' && eff > 0))){ _rec._faintLater = true; (o.lateFaints || (o.lateFaints = [])).push(def.name); }
  if(nHits > 1 || tripleBP){ _rec.hits = hitRecs.map(h => ({ damage: h.damage, isCrit: h.isCrit, rollIdx: h.rollIdx, notes: h.notes, pre: h.pre })); _rec.multiStrike = true; _rec.missAt = missAt; }
  // Beta 142: Illusion quebrada pelo golpe que nocauteia: a ilusão acaba ANTES do "foi nocauteado!" (nome real), como no Singles
  let _illDone = false;
  if(hpDone > 0 && !subbed && T.hp[tIdx] <= 0 && !_rec.multiStrike){ const ie = illusionEnd(tIdx); if(ie){ _rec.illEnd = ie; _rec.illReal = spName(battle.sharedPrepared[tIdx]); _illDone = true; } }
  if(eff > 0) dFxMark(sd, idx, mk, tSd, tIdx, o.fxH, lastRes.calc && lastRes.calc.wbType);   // v1.1.29
  const _ls0 = battle._tl ? battle._tl.snaps.length : 0;   // Beta 89: linhas do dano (o HP do atacante só cai nas linhas de Rough Skin / Rocky Helmet)
  { const _fo = { nohead: sp || !!o.headDone };
    if(_rec.multiStrike && hitRecs.length > 1){
      // Beta 77: multistrike — uma linha do log por hit, cada uma com a sua animação de HP (como no Singles); o "Total" vem por último
      const part = (k, nn, pr) => fmtDamageHtml(Object.assign({}, _rec, { _headOnly: true, _hitsShown: k, _hitNotes: nn, _hitPre: pr }), _fo), full = fmtDamageHtml(_rec, _fo);
      const fix = (hr, aHp, tHp) => { const sn = battle._tl.snaps[battle._tl.snaps.length - 1];
        if(sn && sn[tSd]){ if(sn[tSd].hp) sn[tSd].hp[tIdx] = tHp !== undefined ? tHp : hr.hpAfter; if(sn[tSd].sub && tIdx in sn[tSd].sub) sn[tSd].sub[tIdx] = hr.subAfter; }
        if(sn && sn[sd] && sn[sd].hp && aHp !== undefined) sn[sd].hp[idx] = aHp; };
      let prev = part(0, 0); const _mh = () => { (battle._tl.mh || (battle._tl.mh = {}))[battle._tl.lines.length] = 1; };   // v1.1.31: a próxima linha espera a animação do hit anterior
      for(let k = 1; k <= hitRecs.length; k++){
        const hr = hitRecs[k - 1];
        if(hr.pre){   // Beta 135: berry de resistência numa linha própria ANTES do hit (HP ainda sem o dano dele); o item some um pouco depois da linha
          const c0 = part(k - 1, k - 1, k); dLog(k === 1 ? c0 : c0.slice(prev.length));
          const L = battle._tl.lines.length - 1, sn = battle._tl.snaps[L];
          if(sn && sn[tSd]){ if(sn[tSd].hp) sn[tSd].hp[tIdx] = hr.hpBefore; if(sn[tSd].sub && tIdx in sn[tSd].sub) sn[tSd].sub[tIdx] = hr.subAfter; }
          if(sn && sn[sd] && sn[sd].hp) sn[sd].hp[idx] = hr.attHp;
          for(let j = _ls0; j < L; j++){ const s0 = battle._tl.snaps[j]; if(s0 && s0[tSd] && s0[tSd].iu && tIdx in s0[tSd].iu) s0[tSd].iu[tIdx] = false; }   // hits de antes: item ainda no card
          (battle._tl.berryAt || (battle._tl.berryAt = {}))[L] = { sd: tSd, idx: tIdx };
          prev = c0;
        }
        const cur = part(k, k - 1), _first = k === 1 && !hr.pre;
        if(hr.isCrit && eff > 0) dFxNote('crit', tSd, tIdx);
        dLog(_first ? cur : cur.slice(prev.length), _first ? prev : null);
        fix(hr, hr.attHp); prev = cur; _mh();
        if(hr.notes && hr.notes.length){   // Beta 101: Rough Skin / Rocky Helmet / Cute Charm... do hit numa linha própria, logo depois dele
          const cur2 = part(k, k); dLog(cur2.slice(prev.length)); fix(hr, hr.attPost, hr.tPost); prev = cur2; _mh();
          if(hr.berryMid && hr.berryMid.length){ const L = battle._tl.lines.length - 1; for(let j = _ls0; j < L; j++){ const s0 = battle._tl.snaps[j]; hr.berryMid.forEach(([x, y]) => { if(s0 && s0[x] && s0[x].iu && y in s0[x].iu) s0[x].iu[y] = false; }); } }   // Beta 152: a berry some do card só na linha dela
        }
      }
      if(_rec.missAt) dFxNote('miss', tSd, tIdx);
      dLog(full.startsWith(prev) ? full.slice(prev.length) : full);
    } else { if(_rec.isCrit && eff > 0) dFxNote('crit', tSd, tIdx); dLog(fmtDamageHtml(_rec, _fo), fmtDamageHtml(Object.assign({}, _rec, { _headOnly: true, _hitsShown: 0 }), _fo));
      if(berryTxt) (battle._tl.berryAt || (battle._tl.berryAt = {}))[battle._tl.lines.length - 1] = { sd: tSd, idx: tIdx }; }   // Beta 135: berry no cabeçalho, antes do dano
  } o.headDone = true;   // MESMO formatador do Singles
  const afH = (info && info.Contact && hpDone > 0 && !subbed) ? aftermathHurt(sd, idx, tSd, tIdx) : 0;   // Beta 152: Aftermath
  const ioH = (hpDone > 0 && !subbed) ? innardsOutHurt(sd, idx, tSd, tIdx, hpDone) : 0;   // Beta 153: Innards Out
  if(cHurt + hHurt + afH + ioH > 0 && battle._tl){ const _h0 = S.hp[idx] + cHurt + hHurt + afH + ioH; for(let k = (battle._tl.snaps === undefined ? 0 : _ls0); k < battle._tl.snaps.length; k++){ const sn = battle._tl.snaps[k]; if(sn && sn[sd] && sn[sd].hp) sn[sd].hp[idx] = _h0; } }
  if(hpDone > 0 && !subbed && !_illDone){ const ie = illusionEnd(tIdx); if(ie) dLog(ie); }   // Illusion: dano de golpe de dano quebra a ilusão
  if(T.hp[tIdx] <= 0 && !subbed && tSd !== sd && volPeek(tSd, tIdx).destinyBond && S.hp[idx] > 0){   // Destiny Bond (aliado não ativa)
    S.hp[idx] = 0; dLog(LF.destinyBond(def.name, att.name)); dLog(LF.faint(att.name)); faintFirst(tSd);
  }
  if(fband) dLog(`${dn} aguentou com 1 HP (Focus Band)!`);
  if(cHurt > 0){ dLog(LF.contactHurt(att.name, cRA, cHurt, hHurt > 0 ? S.hp[idx] + hHurt : S.hp[idx], att.hpMax)); const sn = battle._tl.snaps[battle._tl.snaps.length - 1]; if(hHurt > 0 && sn && sn[sd] && sn[sd].hp) sn[sd].hp[idx] = S.hp[idx] + hHurt; }
  if(afH > 0){ dLog(LF.contactHurt(att.name, 'Aftermath', afH, hHurt > 0 ? S.hp[idx] + hHurt : S.hp[idx], att.hpMax)); const sn = battle._tl.snaps[battle._tl.snaps.length - 1]; if(hHurt > 0 && sn && sn[sd] && sn[sd].hp) sn[sd].hp[idx] = S.hp[idx] + hHurt; }   // Beta 152
  if(ioH > 0){ dLog(LF.contactHurt(att.name, 'Innards Out', ioH, hHurt > 0 ? S.hp[idx] + hHurt : S.hp[idx], att.hpMax)); const sn = battle._tl.snaps[battle._tl.snaps.length - 1]; if(hHurt > 0 && sn && sn[sd] && sn[sd].hp) sn[sd].hp[idx] = S.hp[idx] + hHurt; }   // Beta 153
  if(hHurt > 0) dLog(LF.contactHurt(att.name, 'Rocky Helmet', hHurt, S.hp[idx], att.hpMax));
  if((cHurt > 0 || hHurt > 0 || afH > 0 || ioH > 0 || msCK) && S.hp[idx] <= 0) faintFirst(tSd !== sd && T.hp[tIdx] <= 0 && !subbed ? tSd : sd);   // Showdown: alvo cai antes => o atacante vence
  battle._ppHold = null; abilN.forEach(t => dLog(t));
  if(debrisLayers) dLog(`Toxic Debris de <b>${def.name}</b> espalhou Toxic Spikes no campo de <b>${sideTitle(sd)}</b> (camada ${hazardsOf(sd).tspikes}/2).`);
  if(HAZARD_ON_HIT[mk]){   // Beta 156 (Ceaseless Edge) / Beta 157 (Stone Axe): Showdown — Spikes / Stealth Rock no lado adversário de QUEM USOU (mesmo acertando o aliado); Sheer Force impede; no substituto só com o usuário vivo
    const hk = HAZARD_ON_HIT[mk];
    if(!sheerForceOn(att, info) && (!subbed || S.hp[idx] > 0)){ const hz = sd === 'A' ? 'B' : 'A'; if(setHazard(hz, hk)) dLog(hazardSetText(hz, hk)); }
  }
  if(HAZARD_CLEAR_USER.has(mk) && dealt > 0 && clearHazards(sd)) dLog(`As armadilhas do campo de <b>${sideTitle(sd)}</b> foram removidas!`);
  if(HAZARD_CLEAR_USER.has(mk) && dealt > 0 && S.hp[idx] > 0 && !sheerForceOn(att, info)){ const rf = rapidSpinFree(sd, idx); if(rf) dLog(rf); }   // Rapid Spin / Mortal Spin soltam o usuário
  if(BINDING_MOVES.has(mk) && hpDone > 0 && !subbed && T.hp[tIdx] > 0){ const bd = bindApply(sd, idx, tSd, tIdx, baseMoveNameFromKey(m.moveKey)); if(bd) dLog(bd); }   // golpes de amarrar
  if(mk === 'jaw lock' && hpDone > 0 && !subbed) jawLockLines(sd, idx, tSd, tIdx).forEach(t => dLog(t));
  if(dealt > 0 && !subbed){ T.rageN[tIdx] = (T.rageN[tIdx] || 0) + Math.max(1, hitsDone);
    if(battle._tl && battle._tl.snaps) for(let k = Math.max(0, _ls0 || 0); k < battle._tl.snaps.length; k++){ const sn = battle._tl.snaps[k]; if(sn && sn[tSd] && sn[tSd].rn) sn[tSd].rn[tIdx] = T.rageN[tIdx]; } }   // Beta 145: o PD do Rage Fist muda já na linha do dano
  // Smack Down / Thousand Arrows: o alvo fica no chão (perde Magnet Rise e Telekinesis)
  if((hpDone > 0 || subAbs > 0 || dsgHit) && heldItem(tSd, tIdx) === 'air balloon'){ useItem(tSd, tIdx, true); refreshBattlePrepared(); dLog(`O Air Balloon de ${dn} estourou!`); }
  if(GROUNDING_HIT_MOVES.has(mk) && dealt > 0 && !subbed){ const gt = applyGroundingHit(tSd, tIdx, dsemi); if(gt && !semiCut) dLog(gt); }
  if((mk === 'pluck' || mk === 'bug bite') && dealt > 0 && !subbed) pluckLines(sd, idx, tSd, tIdx).forEach(t => dLog(t));
  if(mk === 'clear smog' && dealt > 0 && !subbed){ const cs = clearSmogLine(tSd, tIdx); if(cs) dLog(cs); }   // Beta 111: Clear Smog
  if(mk === 'knock off' && dealt > 0 && !subbed) knockOffLines(sd, idx, tSd, tIdx, helmetKO).forEach(t => dLog(t));
  if(ITEM_STEAL_MOVES.has(mk) && dealt > 0 && !subbed) thiefLines(sd, idx, tSd, tIdx, m.moveName).forEach(t => dLog(t));
  if(mk === 'plasma fists' && dealt > 0 && !subbed && battle.plasmaTurn !== battle.turn){ battle.plasmaTurn = battle.turn; refreshBattlePrepared(); dLog(LF.plasma()); }
  // Eject Button / Red Card: decididos no fim do golpe (depois do último hit e de todos os alvos)
  // Dragon Tail / Circle Throw: decide o arrasto antes do Eject Button / Red Card (que então não ativam)
  let dragHit = false;
  if(DRAG_HIT_MOVES.has(mk) && dealt > 0 && !subbed && T.hp[tIdx] > 0 && S.hp[idx] > 0 && dBench(tSd).length){
    const db = dragHitBlock(att, tSd, tIdx); if(db) dLog(LF.dragHitBlocked(def.name, db)); else dragHit = true;
  }
  if(!dragHit && dealt > 0 && !subbed && T.hp[tIdx] > 0 && !sheerForceOn(att, info)){ const it = heldItem(tSd, tIdx); if(it === 'eject button' || it === 'red card') (o.items || (o.items = [])).push({ sd: tSd, idx: tIdx, it, spe: dSpeed(tSd, tIdx) }); }
  if(mk === 'fell stinger' && !subbed && T.hp[tIdx] <= 0 && S.hp[idx] > 0) dWith(sd, idx, () => dLog(LF.fellStinger(dNm(sd, idx), fmtStageChange(changeStage(sd, 'Atk', 3)))));   // Fell Stinger: Atk +3
  // Eelevate: nocauteou com golpe de dano => +1 no maior stat (não ativa se o nocaute encerra a batalha)
  if(!subbed && T.hp[tIdx] <= 0 && S.hp[idx] > 0 && tSd !== sd && normKey(att.ability || '') === 'eelevate' && !dSideDead(tSd)){
    const bst = beastBoostStat(att);
    if(bst) dWith(sd, idx, () => { if(canChangeStage(sd, bst, 1)) dLog(LF.eelevate(att.name, fmtStageChange(changeStage(sd, bst, 1)))); });
  }
  // Moxie: nocauteou (até aliado) com golpe de dano => Atk +1 (depois do Fell Stinger; não ativa se o nocaute encerra a batalha)
  if(!subbed && T.hp[tIdx] <= 0 && S.hp[idx] > 0 && tIdx !== idx && normKey(dP(idx).ability || '') === 'moxie' && !dSideDead(tSd))
    dWith(sd, idx, () => { if(canChangeStage(sd, 'Atk', 1)) dLog(LF.moxie(dP(idx).name, fmtStageChange(changeStage(sd, 'Atk', 1)))); });
  if(dealt > 0 && !subbed){
    if(dAb === 'sand spit'){ if(dWith(tSd, tIdx, () => setBattleWeather('sand', tSd, battle.turn))){ refreshBattlePrepared(); dLog(`${dn} levantou uma tempestade de areia!`); } }
    else if(dAb === 'seed sower'){ if(dWith(tSd, tIdx, () => setBattleTerrain('grassy', tSd, battle.turn))){ refreshBattlePrepared(); dLog(`${dn} criou o Grassy Terrain!`); mimicrySync().forEach(t => dLog(t)); } }   // Beta 154: Mimicry
  }
  if(dealt > 0 && (DRAIN_MOVES_50.has(mk) || DRAIN_MOVES_75.has(mk)) && S.hp[idx] > 0){
    const pct = DRAIN_MOVES_75.has(mk) ? 0.75 : 0.5, heal = drainAmount(sd, idx, dealt, pct);   // Big Root
    const oz = liquidOozeHit(att, def, sd, idx, heal);
    if(oz){ dLog(oz.text); if(S.hp[idx] <= 0) faintFirst(sd); }   // Liquid Ooze: o usuário cai antes do alvo
    else if(!(volPeek(sd, idx).healBlock > 0)){
      const b = S.hp[idx], n = Math.min(att.hpMax, b + heal);
      if(n > b){ S.hp[idx] = n; dLog(LF.drain(att.name, n - b, n, att.hpMax)); }   // depois da linha do dano: animação da cura + esta linha
    }
  }
  if(!subbed && getStatusOf(tSd, tIdx) === 'Frozen' && eff > 0 && ((info && info.Type === 'Fire') || THAW_MOVES.has(mk))){ T.status[tIdx] = 'Healthy'; T.frozenCounter[tIdx] = 0; dLog(`${dn} descongelou!`); }
  if(mk === 'fake out' && dealt > 0 && !subbed && !sheerForceOn(att, info) && dFlinchOK(tSd, tIdx) && !flinchImmune(def, attackerIgnoresAbility(att))) T.flinch[tIdx] = true;   // só se o alvo ainda vai agir
  if(krFlinch) dLog(`${dn} hesitou (${flinchSrcName(sd, idx)})`);
  if(dealt > 0 && !subbed) dSec(sd, idx, tSd, tIdx, info, mk);   // igual ao Singles: com o alvo nocauteado ainda vale o bônus no usuário (Ancient Power); efeitos no alvo exigem alvo vivo (dSec)
  if(dealt > 0 && !subbed && T.hp[tIdx] > 0){
    if(dAb === 'electromorphosis'){ volOf(tSd, tIdx).charge = true; dLog(LF.electricBoost(dn, 'Electromorphosis')); }
    if(dAb === 'stamina') dWith(tSd, tIdx, () => { if(canChangeStage(tSd, 'Def', 1)) dLog(`${dn} ${fmtStageChange(changeStage(tSd, 'Def', 1))} (Stamina).`); });
    if(!m.isStruggle && !sheerForceOn(att, info)){ const cc = colorChangeTry(tSd, tIdx, mtype || '', m.moveKey); if(cc) dLog(cc); }   // Beta 154: Color Change (depois do status do golpe)
    const it = normKey(def.item || '');
    if(!T.itemUsed[tIdx]){
      if(mtype === 'Water' && (it === 'absorb bulb' || it === 'luminous moss')){ useItem(tSd, tIdx); const stt = it === 'absorb bulb' ? 'SpA' : 'SpD'; dWith(tSd, tIdx, () => dLog(`${dn} consumiu ${def.item}: ${fmtStageChange(changeStage(tSd, stt, 1))}.`)); }
      else if(mtype === 'Electric' && it === 'cell battery' && dWith(tSd, tIdx, () => canChangeStage(tSd, 'Atk', 1))){ useItem(tSd, tIdx); dWith(tSd, tIdx, () => dLog(`${dn} consumiu ${def.item}: ${fmtStageChange(changeStage(tSd, 'Atk', 1))}.`)); }
    }
  }
  if(csPend && S.hp[idx] > 0 && getStatusOf(sd, idx) === 'Healthy') dSetStatus(sd, idx, csPend.status, csPend.by);   // golpe de 1 hit: sorteado no hit
  if(T.hp[tIdx] <= 0){ T.subs[tIdx] = 0; }   // "foi nocauteado!" já vem na linha de dano (fmtDamageHtml), igual ao Singles
  if(dragHit && T.hp[tIdx] > 0 && T.active.includes(tIdx)){   // Dragon Tail / Circle Throw: arrasta um aleatório do banco
    const bench = dBench(tSd);
    if(bench.length){ const to = bench[Math.floor(battleRandom() * bench.length)]; dLogEntry(LF.dragged(def.name, dP(to).name), true); dEnter(tSd, T.active.indexOf(tIdx), to, false); res.dragged = true; }
  }
  return res;
}

/* ---------- golpes de status ---------- */
/* Beta 120: Mycelium Might — golpe de STATUS ignora as habilidades ignoráveis (como o Mold Breaker), também via Sleep Talk */
function dStatusAct(a){
  const svM = __moldMove; if(a && mmFrac(dP(a.idx))) __moldMove = { idx: a.idx };
  try { return _dStatusAct(a); } finally { __moldMove = svM; }
}
function _dStatusAct(a){
  const sd = a.side, S = dS(sd), idx = a.idx, m = a.move, mk = normKey(m.Name), nm = dNm(sd, idx), o = dOpp(sd);
  let att = dP(idx);   // let: a Protean/Libero troca o tipo antes do efeito
  if(!a.viaSleepTalk && !a.viaBounce && disableBlocks(sd, idx, m.Name)){ dLog(LF.disableBlock(att.name, m.Name)); return null; }   // Disable (onBeforeMove): falha sem gastar PP
  if(!a.viaSleepTalk && !a.viaBounce && imprisonBlocks(sd, idx, m.Name)){ dLog(LF.imprisonBlock(att.name, m.Name)); return null; }   /* Beta 120: Imprison (onFoeBeforeMove): não age, sem gastar PP */
  if(a.viaSleepTalk && healBlockMoveBlocks(sd, idx, m.Name)){ dLog(LF.healBlockCant(att.name, m.Name)); return null; }   // Beta 114: Heal Block — golpe chamado também falha
  if(!a.viaBounce && gravityBlocks(m.Name)){ dLog(LF.moveFail(att.name, m.Name, 'bloqueado pela Gravity')); return null; }
  if(!a.viaBounce && tauntBlocks(sd, idx, m.Name)){ dLog(LF.tauntBlock(att.name, m.Name)); return null; }   // Taunt (onBeforeMove): falha sem gastar PP
  if(!a.noPP && !consumePP(sd, idx, m.Name, pressureCount(sd, idx, m, true, a.tgt))){ dLog(LF.nop(att.name, m.Name, 'sem PP')); return null; }
  if(!a.viaDancer && !a.viaBounce){ markRevealed(sd, idx, m.Name); if(!a.viaSleepTalk || a.lmSet){ S.lastMove[idx] = mk; (S.lastTgt || (S.lastTgt = {}))[idx] = a.tgt ? { sd: a.tgt.sd, slot: a.tgt.slot } : null; } }   // Beta 159: + alvo (Instruct)   /* Beta 120: Dancer / Magic Bounce não viram o último golpe */
  copycatMark(a, m.Name);   // Beta 138: Copycat
  if(!a.viaBounce) choiceLockSet(sd, idx, m.Name);
  const H = `<b>${att.name}</b> usou <b>${m.Name}</b>`;
  const fail = r => { dLog(LF.moveFail(att.name, m.Name, r)); return null; };
  if(a._cmdFail && dMoveKind(m, true) !== 'spread') return fail('não há alvo');   // Beta 144: aliado no Commander
  // Beta 140: Stalwart / Propeller Tail — golpe de status no oponente segue o Pokémon escolhido (o Ally Switch do outro lado não muda o alvo)
  if(ignoresRedirect(att) && a.tgt && a.tgt.sd === o && a.tIdx0 != null && dS(o).active.includes(a.tIdx0) && dAlive(o, a.tIdx0)) a.tgt = { sd: o, slot: dS(o).active.indexOf(a.tIdx0) };
  // Beta 139 (Ally Switch): mirou o aliado, mas a posição agora é do próprio usuário => falha (qualquer golpe; Acupressure incluído)
  if(a.tgt && a.tgt.sd === sd && a.slot0 != null && a.tgt.slot !== a.slot0 && S.active[a.tgt.slot] === idx) return fail('o alvo mudou de posição');
  { const foeT = statusTargetsFoe(mk, m), all = FIELD_ALL_STATUS.has(mk);   // prioridade: Armor Tail / Queenly Majesty / Psychic Terrain
    const tg0 = (a.tgt && a.tgt.sd === o) ? dS(o).active[a.tgt.slot] : null;
    const tIdx0 = tg0 != null && dAlive(o, tg0) ? tg0 : (foeT && !(a.tgt && a.tgt.sd === sd) && dActives(o)[0] ? dActives(o)[0].idx : null);
    if((foeT && tIdx0 != null) || all){ const pg = priorityGuardHolder(att, m.Name, dActives(o).map(x => dP(x.idx))); if(pg) return fail(pg.ability + ' de ' + pg.name); }
    // Beta 148: Protean / Libero (PrepareHit: antes de Psychic Terrain, Good as Gold, Magic Bounce, Protect do alvo e precisão)
    if(!a.viaBounce && proteanPending(sd, idx) && !proteanPreFail(sd, idx, m, tIdx0 != null ? o : null, tIdx0)){
      const _pt = proteanTry(sd, idx, m.Name, statusMoveTypeFor(m, idx)); if(_pt){ dLog(_pt); att = dP(idx); } }
    if(foeT && tIdx0 != null && psychicTerrainBlocks(att, m.Name, o, tIdx0, sd)) return fail(LF.psyTerrainBlock(dP(tIdx0).name)); }
  { // Beta 103: Good as Gold — o alvo (oponente, aliado escolhido, ou o aliado dos golpes One Ally / All Allies / Self/Ally)
    const rg = moveRangeOf(m, true), foeT = statusTargetsFoe(mk, m) || (mk === 'curse' && hasTypeP(att, 'Ghost'));
    let gt = null;
    if(dMoveKind(m, true) !== 'spread'){
      if(rg === 'ally' || rg === 'allies' || rg === 'selfally'){
        const al = a.tgt && a.tgt.sd === sd ? S.active[a.tgt.slot] : (rg === 'selfally' ? null : dActives(sd).find(x => x.idx !== idx)?.idx);
        if(al != null && al !== idx && dAlive(sd, al)) gt = { sd, idx: al };
      } else if(foeT){
        let t = (a.tgt && !(a.tgt.sd === sd && S.active[a.tgt.slot] === idx)) ? a.tgt : null, ti = t ? dS(t.sd).active[t.slot] : null;
        if(ti == null || !dAlive(t.sd, ti)){ const f = dActives(o)[0]; t = f ? { sd: o, slot: f.slot } : null; ti = f ? f.idx : null; }
        if(t && t.sd === o){ const rd = dRedirFor(o, sd, idx); if(rd != null && dAlive(o, rd)) ti = rd; }
        if(t && ti != null) gt = { sd: t.sd, idx: ti };
      }
    }
    if(gt && !dS(gt.sd).prot[gt.idx] && !(dS(gt.sd).semis || {})[gt.idx] && goodAsGoldBlocks(att, idx, gt.sd, gt.idx)){ dLog(LF.moveText(att.name, m.Name, LF.statusAbsorbImmune(dP(gt.idx).name, 'Good as Gold'))); return null; }
  }
  if(!a.viaBounce && MB_GENERIC.has(mk)){   /* Beta 120: Magic Bounce — o alvo usa o golpe de volta no usuário (proteção e semi-invulnerável vêm antes) */
    let bt = null;
    if(HAZARD_SET_MOVES[mk]){ const f = dActives(o).find(x => { const sm = (dS(o).semis || {})[x.idx]; return magicBounceOf(sd, idx, o, x.idx) && !(sm && sm.kind !== 'charge'); }); if(f) bt = { sd: o, idx: f.idx }; }   /* Beta 122: um só Magic Bounce por lado; semi-invulnerável não reflete */
    else {
      let t = (a.tgt && !(a.tgt.sd === sd && S.active[a.tgt.slot] === idx)) ? a.tgt : null, ti = t ? dS(t.sd).active[t.slot] : null;
      if(ti == null || !dAlive(t.sd, ti)){ const f = dActives(o)[0]; t = f ? { sd: o, slot: f.slot } : null; ti = f ? f.idx : null; }
      if(t && t.sd === o){ const rd = dRedirFor(o, sd, idx); if(rd != null && dAlive(o, rd)) ti = rd; }
      if(t && ti != null && magicBounceOf(sd, idx, t.sd, ti)){
        const T = dS(t.sd), tp = dP(ti), spv = protectionVerdict(mk, { status: true, foeStatus: true, priority: effMovePriority(att, m.Name), spread: false, contact: false }, { prot: T.prot[ti] || null, wide: T.wide, quick: T.quick, crafty: T.crafty, mat: T.mat });
        const tsm = T.semis[ti];
        if(!spv.blocked && !(tsm && tsm.kind !== 'charge')) bt = { sd: t.sd, idx: ti };
      }
    }
    if(bt){
      dLog(LF.moveText(att.name, m.Name, LF.bounced(dP(bt.idx).name, m.Name)));
      const bS = dS(bt.sd);
      dStatusAct({ side: bt.sd, idx: bt.idx, slot: bS.active.indexOf(bt.idx), type: 'status-move', move: m, noPP: true, viaBounce: true, priority: a.priority, speed: 0, tgt: { sd, slot: S.active.indexOf(idx) } });
      return null;
    }
  }
  /* Beta 122: Magic Bounce dos golpes com tratamento próprio (Encore, Disable, Leech Seed, Parting Shot...): reflete ANTES da precisão do golpe
     original; o golpe refletido testa a precisão contra o usuário. Golpes em área seguem por alvo (checkT / dBounceApply). */
  if(!a.viaBounce && MB_REFLECT.has(mk) && !MB_GENERIC.has(mk) && dMoveKind(m, true) !== 'spread'){
    let t = (a.tgt && !(a.tgt.sd === sd && S.active[a.tgt.slot] === idx)) ? a.tgt : null, ti = t ? dS(t.sd).active[t.slot] : null;
    if(ti == null || !dAlive(t.sd, ti)){ const f = dActives(o)[0]; t = f ? { sd: o, slot: f.slot } : null; ti = f ? f.idx : null; }
    if(t && t.sd === o){ const rd = dRedirFor(o, sd, idx); if(rd != null && dAlive(o, rd)) ti = rd; }
    if(t && ti != null && magicBounceOf(sd, idx, t.sd, ti)){
      const T = dS(t.sd), tsm = T.semis[ti], spv = protectionVerdict(mk, { status: true, foeStatus: true, priority: effMovePriority(att, m.Name), spread: false, contact: false }, { prot: T.prot[ti] || null, wide: T.wide, quick: T.quick, crafty: T.crafty, mat: T.mat });
      if(!spv.blocked && !(tsm && tsm.kind !== 'charge')){
        if(mbReflectMiss(mk, m, t.sd, ti, sd, idx)){ dLog(LF.moveText(att.name, m.Name, LF.bounced(dP(ti).name, m.Name) + ' Mas errou ' + att.name + '!')); return null; }
        a._mbOk = true;
      }
    }
  }
  if(mk === 'destiny bond'){ const db = destinyBondUse(sd, idx); if(db.fail) return fail(db.fail); dLog(LF.moveText(att.name, m.Name, db.text)); return null; }
  if(mk === 'perish song'){ const ps = perishSongApply(sd, idx); if(ps.fail) return fail(ps.fail); dLog(LF.moveText(att.name, m.Name, ps.text)); return null; }
  if(mk === 'parting shot'){
    const foes = dActives(o);
    let t = (a.tgt && !(a.tgt.sd === sd && S.active[a.tgt.slot] === idx)) ? a.tgt : null;
    let tIdx = t ? dS(t.sd).active[t.slot] : null;
    if(tIdx == null || !dAlive(t.sd, tIdx)){ t = null; tIdx = null; if(foes[0]){ t = { sd: o, slot: foes[0].slot }; tIdx = foes[0].idx; } }
    if(!t) return fail('sem alvo');
    if(t.sd === o){ const rd = dRedirFor(o, sd, idx); if(rd != null && dAlive(o, rd)){ tIdx = rd; t = { sd: o, slot: dS(o).active.indexOf(rd) }; } }
    const T = dS(t.sd), tp = dP(tIdx);
    { const spv = protectionVerdict(mk, { status: true, foeStatus: t.sd !== sd, priority: effMovePriority(att, m.Name), spread: false, contact: false }, { prot: T.prot[tIdx] || null, wide: T.wide, quick: T.quick, crafty: T.crafty, mat: T.mat });
      if(spv.blocked){ dLog(LF.blocked({ attackerName: att.name, moveName: m.Name, defenderName: tp.name, by: spv.by })); dProtMark(t.sd, tIdx, 'hit'); return null; } }
    const tsm = T.semis[tIdx];
    if(tsm && tsm.kind !== 'charge' && normKey(att.ability || '') !== 'no guard' && normKey(tp.ability || '') !== 'no guard' && !lockOnSureP(att, tp)){ dFxNote('miss', t.sd, tIdx); dLog(LF.miss({ attackerName: att.name, moveName: m.Name, semiDodge: tp.name })); return null; }
    { const ea = electricStatusAbsorb(sd, idx, t.sd, tIdx, m); if(ea){ dLog(LF.moveText(att.name, m.Name, ea)); return null; } }
    if(pranksterDarkBlocks(a, tp, t.sd !== sd)) return fail(LF.pranksterDark(tp.name));
    const ps = partingShotApply(sd, idx, t.sd, tIdx, attackerIgnoresAbility(att));
    dLog(LF.moveText(att.name, m.Name, ps.text));
    if(ps.bounce) return dBench(t.sd).length ? { eject: { sd: t.sd, slot: t.slot, idx: tIdx, via: 'Parting Shot (Magic Bounce)' } } : null;
    return (ps.ok && dBench(sd).length) ? { pivot: { pass: false, via: 'Parting Shot' } } : null;
  }
  if(CANT_ESCAPE_MOVES.has(mk) || mk === 'octolock' || mk === 'floral healing' || mk === 'heal pulse'){   // golpes de status com alvo: prisão / Floral Healing (aliado ou oponente)
    const foes = dActives(o);
    let t = (a.tgt && !(a.tgt.sd === sd && S.active[a.tgt.slot] === idx)) ? a.tgt : null;
    let tIdx = t ? dS(t.sd).active[t.slot] : null;
    if(tIdx == null || !dAlive(t.sd, tIdx)){ t = null; tIdx = null; if(foes[0]){ t = { sd: o, slot: foes[0].slot }; tIdx = foes[0].idx; } }
    if(!t) return fail('sem alvo');
    if(t.sd === o){ const rd = dRedirFor(o, sd, idx); if(rd != null && dAlive(o, rd)){ tIdx = rd; t = { sd: o, slot: dS(o).active.indexOf(rd) }; } }
    const T = dS(t.sd), tp = dP(tIdx);
    if(PROTECTABLE_TRAP_STATUS.has(mk)){ const spv = protectionVerdict(mk, { status: true, foeStatus: t.sd !== sd, priority: effMovePriority(att, m.Name), spread: false, contact: false }, { prot: T.prot[tIdx] || null, wide: T.wide, quick: T.quick, crafty: T.crafty, mat: T.mat });
      if(spv.blocked){ dLog(LF.blocked({ attackerName: att.name, moveName: m.Name, defenderName: tp.name, by: spv.by })); dProtMark(t.sd, tIdx, 'hit'); return null; } }
    const tsm = T.semis[tIdx];
    if(tsm && tsm.kind !== 'charge' && normKey(att.ability || '') !== 'no guard' && normKey(tp.ability || '') !== 'no guard' && !lockOnSureP(att, tp)){ dFxNote('miss', t.sd, tIdx); dLog(LF.miss({ attackerName: att.name, moveName: m.Name, semiDodge: tp.name })); return null; }
    if(pranksterDarkBlocks(a, tp, t.sd !== sd)) return fail(LF.pranksterDark(tp.name));
    if(subUp(T.subs[tIdx], att) > 0) return fail('o substituto de ' + tp.name + ' bloqueou');
    const r = mk === 'octolock' ? octolockApply(sd, idx, t.sd, tIdx) : mk === 'floral healing' ? floralHealApply(t.sd, tIdx) : mk === 'heal pulse' ? healPulseApply(sd, idx, t.sd, tIdx) : cantEscapeApply(sd, idx, t.sd, tIdx, m.Name);
    if(r.fail) return fail(r.fail);
    dLog(LF.moveText(att.name, m.Name, r.text), (mk === 'floral healing' || mk === 'heal pulse') ? LF.moveHead(att.name, m.Name) : undefined); return null;
  }
  if(mk === 'fairy lock'){ const fl = fairyLockApply(); if(fl.fail) return fail(fl.fail); dLog(LF.moveText(att.name, m.Name, fl.text)); return null; }
  if(mk === 'no retreat'){ const nr = noRetreatApply(sd, idx); if(nr.fail) return fail(nr.fail); dLog(LF.moveText(att.name, m.Name, nr.text)); return null; }
  if(mk === 'clangorous soul'){ const cs = clangorousSoulApply(sd, idx); if(cs.fail) return fail(cs.fail); dLog(LF.moveText(att.name, m.Name, cs.text)); return null; }
  if(mk === 'belly drum'){ const bd = bellyDrumApply(sd, idx); if(bd.fail) return fail(bd.fail); dFxMark(sd, idx, mk, sd, idx); dLog(LF.moveText(att.name, m.Name, bd.text)); return null; }   // Beta 159
  if(mk === 'stuff cheeks'){ const sc = stuffCheeksApply(sd, idx); if(sc.fail) return fail(sc.fail); dLog(LF.moveText(att.name, m.Name, sc.text)); return null; }   // Beta 159
  if(mk === 'focus energy'){ const fe = pumpApply(sd, idx, 2, 'Focus Energy'); if(fe.fail) return fail(fe.fail); dLog(LF.moveText(att.name, m.Name, fe.text)); return null; }
  if(mk === 'charge'){ dLog(LF.moveText(att.name, m.Name, chargeApply(sd, idx))); return null; }   // SpD +1 e Electric Boost
  if(mk === 'coaching'){   // Coaching: Atk +1 e Def +1 só no ALIADO (Showdown: target adjacentAlly); sem aliado falha
    const al = dActives(sd).find(x => x.idx !== idx); if(!al) return fail('não há aliado em campo');
    const ct = dWith(sd, al.idx, () => applyStageList(sd, [['Atk', 1], ['Def', 1]]));
    dLog(LF.moveText(att.name, m.Name, `${dP(al.idx).name}: ${ct}.`)); return null;
  }
  { const _apl = statusMovePlan(m), _arg = moveRangeOf(m, true);   // v1.0.1: Range "ally" / "allies" (Aromatic Mist): o efeito da planilha vai no ALIADO, não no usuário; sem aliado falha
    if(_apl && (_arg === 'ally' || _arg === 'allies') && _apl.self.length && !_apl.target.length && !_apl.team.length){
      const al = dActives(sd).find(x => x.idx !== idx); if(!al) return fail('não há aliado em campo');
      const ct = dWith(sd, al.idx, () => applyStageList(sd, _apl.self));
      dLog(LF.moveText(att.name, m.Name, `${dP(al.idx).name}: ${ct}.`)); return null;
    } }
  if(mk === 'dragon cheer'){   // aliado: +1 (+2 se Dragon); aliado com Soundproof é imune (lista sonora do usuário)
    const al = dActives(sd).find(x => x.idx !== idx); if(!al) return fail('não há aliado em campo');
    const ap = dP(al.idx);
    if(isSoundMove(mk) && normKey(ap.ability || '') === 'soundproof' && !attackerIgnoresAbility(att)) return fail(LF.statusAbsorbImmune(ap.name, 'Soundproof'));
    const dc = pumpApply(sd, al.idx, hasTypeP(ap, 'Dragon') ? 2 : 1, 'Dragon Cheer'); if(dc.fail) return fail(dc.fail);
    dLog(LF.moveText(att.name, m.Name, dc.text)); return null;
  }
  if(mk === 'rest'){
    if(a.viaSleepTalk && !a.viaCopycat) return fail('não funciona pelo Sleep Talk');
    const rf = restFail(sd, idx); if(rf) return fail(rf);
    dLog(LF.moveText(att.name, m.Name, restApply(sd, idx)), LF.moveHead(att.name, m.Name)); return null;
  }
  if(mk === 'copycat'){   // Beta 138
    const cc = copycatPick(); if(cc.fail) return fail(cc.fail);
    const pk = dancerMoveFor(idx, cc.k); if(!pk) return fail('golpe indisponível');
    metroTry(sd, idx, pk.type === 'move' ? (pk.move.moveKey || pk.move.moveName) : pk.move.Name);
    dLog(LF.moveText(att.name, 'Copycat', LF.copycat(pk.type === 'move' ? pk.move.moveName : pk.move.Name)));
    const foes = dActives(o), ft = foes.length ? foes[Math.floor(battleRandom() * foes.length)] : null;
    const sub = { side: sd, slot: a.slot, idx, type: pk.type, move: pk.move, priority: 0, speed: 0, tgt: ft ? { sd: o, slot: ft.slot } : null, noPP: true, viaSleepTalk: true, viaCopycat: true };
    if(pk.type !== 'move') return dStatusAct(sub);
    battle._mvOk = false;
    const rr = dMoveAct(sub, D.ctx ? D.ctx.order : [sub]);
    { // Beta 139: Outrage / Thrash / Petal Dance copiados prendem o usuário (o Uproar já é tratado dentro do golpe)
      const cmk = normKey(baseMoveNameFromKey(pk.move.moveKey || '')), vv = volOf(sd, idx);
      if(RAMPAGE_MOVES.has(cmk) && dS(sd).active.includes(idx)){ rampAfter(sd, idx, !!battle._mvOk, pk.move.moveKey).forEach(t => dLog(t)); if(vv.ramp && !vv.ramp.mv) vv.ramp.mv = pk.move; }
      if(cmk === 'uproar' && vv.uproar > 0 && !vv.uproarMv) vv.uproarMv = pk.move;
    }
    return rr;
  }
  if(mk === 'sleep talk'){
    if(!asleepLike(sd, idx)) return fail(att.name + ' não está dormindo');   // Comatose conta como dormindo
    const pk = sleepTalkPick(att); if(!pk) return fail('nenhum golpe para chamar');
    metroTry(sd, idx, pk.type === 'move' ? (pk.move.moveKey || pk.move.moveName) : pk.move.Name);   // Beta 126: Metronome conta o golpe chamado
    dLog(LF.moveText(att.name, 'Sleep Talk', `Chamou <b>${pk.type === 'move' ? pk.move.moveName : pk.move.Name}</b>!`));
    const foes = dActives(o), ft = foes.length ? foes[Math.floor(battleRandom() * foes.length)] : null;
    const sub = { side: sd, slot: a.slot, idx, type: pk.type, move: pk.move, priority: 0, speed: 0, tgt: ft ? { sd: o, slot: ft.slot } : null, noPP: true, viaSleepTalk: true };
    return pk.type === 'move' ? dMoveAct(sub, D.ctx ? D.ctx.order : [sub]) : dStatusAct(sub);
  }
  // Beta 102: Self/Ally (Milk Drink, Acupressure) — o alvo escolhido: o próprio usuário ou o aliado. Aliado fora de campo => falha;
  //  aliado atrás de um substituto => falha (Showdown: só o próprio usuário passa pelo substituto).
  let selfAllyT = idx;
  // Beta 137 (Acupressure, Gen 5+): age em quem está AGORA na posição escolhida; se agora é o próprio usuário mas a escolha
  //  era o aliado (Ally Switch), falha. Crafty Shield do próprio lado: falha no aliado (no usuário funciona).
  //  Beta 139: a checagem vale para QUALQUER golpe de status e fica logo depois do gasto de PP (ver acima).
  if(moveRangeOf(m, true) === 'selfally' && a.tgt && a.tgt.sd === sd && S.active[a.tgt.slot] !== idx){
    const al = S.active[a.tgt.slot];
    if(al == null || !dAlive(sd, al)) return fail('sem alvo');
    if(subUp(S.subs[al], att) > 0) return fail('o substituto de ' + dP(al).name + ' bloqueou');
    if(mk === 'acupressure' && S.crafty) return fail('o Crafty Shield protegeu ' + dP(al).name);
    selfAllyT = al;
  }
  if(mk === 'power trick'){ dLog(LF.moveText(att.name, m.Name, powerTrickApply(sd, idx))); return null; }   // Beta 137
  if(mk === 'acupressure'){ const ac = dWith(sd, selfAllyT, () => acupressureApply(sd)); if(ac.fail) return fail(ac.fail); dLog(LF.boost(att.name, m.Name, (selfAllyT === idx ? '' : dP(selfAllyT).name + ': ') + ac.text)); return null; }
  if(WEATHER_HEAL_MOVES.has(mk)){   // Moonlight / Synthesis / Morning Sun / Shore Up / Recover
    const h = weatherHealApply(sd, selfAllyT, mk); if(h.fail) return fail(h.fail);
    if(mk === 'roost'){ const ro = roostStart(sd, idx); if(ro) h.text += ' ' + ro; }   // Beta 104
    dLog(LF.moveText(att.name, m.Name, h.text), LF.moveHead(att.name, m.Name)); return null;
  }
  if(mk === 'haze'){ dLog(LF.moveText(att.name, m.Name, hazeApply())); return null; }   /* Beta 118 */
  if(mk === 'imprison'){ const im = imprisonApply(sd, idx); if(im.fail) return fail(im.fail); dLog(LF.moveText(att.name, m.Name, im.text)); return null; }   /* Beta 120 */
  if(mk === 'magnetic flux'){ const mf = magneticFluxApply(sd); if(mf.fail) return fail(mf.fail); dLog(LF.moveText(att.name, m.Name, mf.text)); return null; }   /* Beta 120 */
  if(mk === 'gear up'){ const gu = gearUpApply(sd); if(gu.fail) return fail(gu.fail); dLog(LF.moveText(att.name, m.Name, gu.text)); return null; }   /* Beta 157 */
  if(mk === 'gravity'){
    if(gravityOn()) return fail('a Gravity já está ativa');
    const gl = activateGravity(); dLog(LF.moveText(att.name, m.Name, gl[0])); gl.slice(1).forEach(t => dLog(t)); return null;
  }
  if(mk === 'life dew'){   // Beta 114
    const ld = lifeDewRun(sd, idx, dActives(sd).map(x => x.idx).filter(i => i !== idx));
    if(!ld.any) return fail(ld.parts.join('; ')); dLog(LF.moveText(att.name, m.Name, ld.parts.join(' '))); return null;
  }
  if(mk === 'ally switch'){   // Beta 114
    const r = allySwitchApply(sd, idx); if(r.fail) return fail(r.fail);
    const order = (D.ctx && D.ctx.order) || []; order.forEach(x => { if(x.side === sd && r.moved.includes(x.idx)) x.slot = S.active.indexOf(x.idx); });
    dSyncActive(sd); dLog(LF.moveText(att.name, m.Name, r.text)); r.extra.forEach(t => dLog(t)); return null;
  }
  if(mk === 'stockpile'){ const r = stockpileApply(sd, idx); if(r.fail) return fail(r.fail); dLog(LF.moveText(att.name, m.Name, r.text)); return null; }   // Beta 133
  if(mk === 'conversion'){ const r = conversionApply(sd, idx); if(r.fail) return fail(r.fail); dLog(LF.moveText(att.name, m.Name, r.text)); return null; }   // Beta 158
  if(mk === 'swallow'){ const r = swallowApply(sd, idx); if(r.fail) return fail(r.fail); dLog(LF.moveText(att.name, m.Name, r.text), LF.moveHead(att.name, m.Name)); return null; }   // Beta 133
  if(mk === 'wish' || mk === 'healing wish' || mk === 'lunar dance'){   // Beta 111 · Beta 114: Lunar Dance
    const w = mk === 'wish' ? wishApply(sd, idx) : mk === 'lunar dance' ? lunarDanceApply(sd, idx) : healingWishApply(sd, idx); if(w.fail) return fail(w.fail);
    dLog(LF.moveText(att.name, m.Name, w.text)); return null;
  }
  if(mk === 'aqua ring'){   // Beta 107
    const v = volOf(sd, idx); if(v.aquaRing) return fail(att.name + ' já está com o Aqua Ring');
    v.aquaRing = true; dLog(LF.moveText(att.name, m.Name, LF.aquaRing(att.name))); return null;
  }
  if(mk === 'ingrain'){
    const v = volOf(sd, idx); if(v.ingrain) return fail(att.name + ' já está enraizado');
    v.ingrain = true; refreshBattlePrepared(); dLog(LF.moveText(att.name, m.Name, `${att.name} fincou raízes no chão!`)); return null;
  }
  if(mk === 'magnet rise'){
    const v = volOf(sd, idx);
    if(v.ingrain) return fail(att.name + ' está enraizado (Ingrain)');
    if(v.smacked) return fail(att.name + ' foi derrubado ao chão (Smack Down)');
    if(v.magnetRise > 0) return fail('Magnet Rise já está ativo');
    v.magnetRise = MAGNET_RISE_TURNS; refreshBattlePrepared();
    dLog(LF.moveText(att.name, m.Name, `${att.name} passou a flutuar com eletromagnetismo! (${MAGNET_RISE_TURNS} turnos)${battleGroundedIdx(sd, idx) ? ' (mas continua no chão)' : ''}`)); return null;
  }
  if(mk === 'encore' || mk === 'embargo' || mk === 'spite' || mk === 'soak' || mk === 'magic powder' || mk === 'topsy-turvy' || mk === 'spicy extract' || mk === 'transform' || mk === 'attract' || mk === 'disable' || mk === 'taunt' || mk === 'torment' || mk === 'telekinesis' || mk === 'pain split' || mk === 'psych up' || mk === 'simple beam' || mk === 'leech seed' || mk === "forest's curse" || mk === 'trick-or-treat' || mk === 'reflect type' || mk === 'conversion 2' || mk === 'instruct' || mk === 'gastro acid' || mk === 'entrainment' || mk === 'skill swap' || mk === 'role play' || mk === 'worry seed' || mk === 'doodle' || mk === 'electrify' || mk === 'memento' || mk === 'after you' || mk === 'quash' || mk === 'lock-on' || mk === 'mind reader' || mk === 'power swap' || mk === 'guard swap' || mk === 'power split' || mk === 'guard split' || mk === 'speed swap' || mk === 'strength sap' || mk === 'trick' || mk === 'switcheroo' || mk === 'yawn' || ((mk in CONFUSE_STATUS) && mk !== 'teeter dance') || FORCE_SWITCH_STATUS.has(mk)){   /* Beta 115: Teeter Dance vai pelo caminho de área */
    // alvo escolhido (nunca o próprio usuário); sem alvo válido => primeiro oponente em campo
    const foes = dActives(o);
    let t = (a.tgt && !(a.tgt.sd === sd && S.active[a.tgt.slot] === idx)) ? a.tgt : null;
    let tIdx = t ? dS(t.sd).active[t.slot] : null;
    if(tIdx == null || !dAlive(t.sd, tIdx)){ t = null; tIdx = null; if(foes[0]){ t = { sd: o, slot: foes[0].slot }; tIdx = foes[0].idx; } }
    if(!t) return fail('sem alvo');
    if(t.sd === o){ const rd = dRedirFor(o, sd, idx); if(rd != null && dAlive(o, rd)){ tIdx = rd; t = { sd: o, slot: dS(o).active.indexOf(rd) }; } }
    { const lr = dLightningRodStatus(sd, idx, m, t.sd, tIdx); if(lr != null){ tIdx = lr; t = { sd: o, slot: dS(o).active.indexOf(lr) }; } }   // Lightning Rod atrai
    const T = dS(t.sd), tp = dP(tIdx);
    { const spv = protectionVerdict(mk, { status: true, foeStatus: t.sd !== sd, priority: effMovePriority(att, m.Name), spread: false, contact: false }, { prot: T.prot[tIdx] || null, wide: T.wide, quick: T.quick, crafty: T.crafty, mat: T.mat });
      if(spv.blocked){ dLog(LF.blocked({ attackerName: att.name, moveName: m.Name, defenderName: tp.name, by: spv.by })); dProtMark(t.sd, tIdx, 'hit'); return null; } }
    const tsm = T.semis[tIdx];
    if(tsm && tsm.kind !== 'charge' && normKey(att.ability || '') !== 'no guard' && normKey(tp.ability || '') !== 'no guard' && !lockOnSureP(att, tp)){ dFxNote('miss', t.sd, tIdx); dLog(LF.miss({ attackerName: att.name, moveName: m.Name, semiDodge: tp.name })); return null; }
    { const ea = electricStatusAbsorb(sd, idx, t.sd, tIdx, m); if(ea){ dLog(LF.moveText(att.name, m.Name, ea)); return null; } }   // Volt Absorb / Motor Drive / Lightning Rod
    if(pranksterDarkBlocks(a, tp, t.sd !== sd)) return fail(LF.pranksterDark(tp.name));   // Prankster x Dark (aliado Dark é afetado)
    if(mk === 'encore'){   // ignora o substituto (bypasssub)
      const acc = battleHitAccuracy(mk, m, t.sd, tIdx, att);
      if(!a._mbOk && battleAccuracyEnabled && acc < 101 && battleRandom() * 100 >= acc){ dFxNote('miss', t.sd, tIdx); dLog(LF.miss({ attackerName: att.name, moveName: m.Name })); dBlunder(sd, idx, mk); return null; }
      const en = encoreApply(sd, idx, t.sd, tIdx, attackerIgnoresAbility(att)); if(en.fail) return fail(en.fail);
      if(en.cured){ dLog(LF.moveText(att.name, m.Name, en.text)); return null; }   // Mental Herb curou: nada muda na ação do alvo
      // mod Champions: se o alvo ainda vai usar um golpe neste turno, a ação vira o golpe do Encore; senão conta a partir do próximo turno
      const order = (D.ctx && D.ctx.order) || [], cur = order.indexOf(a);
      const j = order.findIndex((x, k) => k > cur && x.side === en.sd && x.idx === en.idx && !x.done && (x.type === 'move' || x.type === 'status-move'));
      if(j < 0) volOf(en.sd, en.idx).encore.turns++;
      else { const x = order[j], f = dEncoreForced(en.sd, en.idx), _k = y => normKey(baseMoveNameFromKey(y.moveKey || y.Name || ''));
        if(f && _k(f.move) !== _k(x.move)){ x.type = f.type; x.move = f.move; x.priority = effMovePriority(dP(en.idx), f.move.moveKey || f.move.Name) + (f.type === 'status-move' ? mmFrac(dP(en.idx)) : 0);
          if(f.type === 'move' && x.tgt && x.tgt.sd === en.sd){ const fo = dActives(dOpp(en.sd)); x.tgt = fo.length ? { sd: dOpp(en.sd), slot: fo[Math.floor(battleRandom() * fo.length)].slot } : null; } } }
      dLog(LF.moveText(att.name, m.Name, en.text)); return null;
    }
    if(mk === 'disable'){   // ignora o substituto (bypasssub)
      const acc = battleHitAccuracy(mk, m, t.sd, tIdx, att);
      if(!a._mbOk && battleAccuracyEnabled && acc < 101 && battleRandom() * 100 >= acc){ dFxNote('miss', t.sd, tIdx); dLog(LF.miss({ attackerName: att.name, moveName: m.Name })); dBlunder(sd, idx, mk); return null; }
      const order = (D.ctx && D.ctx.order) || [], cur = order.indexOf(a);
      const di = disableApply(sd, idx, t.sd, tIdx, attackerIgnoresAbility(att),
        (s2, i2) => order.some((x, k) => k > cur && x.side === s2 && x.idx === i2 && !x.done && (x.type === 'move' || x.type === 'status-move')));
      if(di.fail) return fail(di.fail);
      dLog(LF.moveText(att.name, m.Name, di.text)); return null;
    }
    if(mk === 'embargo'){   /* Beta 124: Embargo — o substituto bloqueia */
      const acc = battleHitAccuracy(mk, m, t.sd, tIdx, att);
      if(!a._mbOk && battleAccuracyEnabled && acc < 101 && battleRandom() * 100 >= acc){ dFxNote('miss', t.sd, tIdx); dLog(LF.miss({ attackerName: att.name, moveName: m.Name })); dBlunder(sd, idx, mk); return null; }
      if(t.sd !== sd && subUp(T.subs[tIdx], att) > 0) return fail('o substituto de ' + tp.name + ' bloqueou');
      const eb = embargoApply(t.sd, tIdx); if(eb.fail) return fail(eb.fail); dLog(LF.moveText(att.name, m.Name, eb.text)); return null;
    }
    if(mk === 'spite'){   /* Beta 120: Spite (bypasssub) */
      const acc = battleHitAccuracy(mk, m, t.sd, tIdx, att);
      if(!a._mbOk && battleAccuracyEnabled && acc < 101 && battleRandom() * 100 >= acc){ dFxNote('miss', t.sd, tIdx); dLog(LF.miss({ attackerName: att.name, moveName: m.Name })); dBlunder(sd, idx, mk); return null; }
      const sp = spiteApply(t.sd, tIdx); if(sp.fail) return fail(sp.fail); dLog(LF.moveText(att.name, m.Name, sp.text)); return null;
    }
    if(mk === 'taunt' || mk === 'torment'){   // ignoram o substituto (bypasssub)
      const acc = battleHitAccuracy(mk, m, t.sd, tIdx, att);
      if(!a._mbOk && battleAccuracyEnabled && acc < 101 && battleRandom() * 100 >= acc){ dFxNote('miss', t.sd, tIdx); dLog(LF.miss({ attackerName: att.name, moveName: m.Name })); dBlunder(sd, idx, mk); return null; }
      const order = (D.ctx && D.ctx.order) || [], cur = order.indexOf(a);
      const tt = tauntTormentApply(mk, sd, idx, t.sd, tIdx, attackerIgnoresAbility(att),
        (s2, i2) => order.some((x, k) => k > cur && x.side === s2 && x.idx === i2 && !x.done && (x.type === 'move' || x.type === 'status-move')));
      if(tt.fail) return fail(tt.fail);
      dLog(LF.moveText(att.name, m.Name, tt.text)); return null;
    }
    if(mk === 'attract'){   // Beta 101: passa pelo substituto; gênero checado antes da precisão (onTryImmunity)
      if(!attractGenderOK(idx, tIdx)) return fail(LF.attractImmune(tp.name));
      const acc = battleHitAccuracy(mk, m, t.sd, tIdx, att);
      if(!a._mbOk && battleAccuracyEnabled && acc < 101 && battleRandom() * 100 >= acc){ dFxNote('miss', t.sd, tIdx); dLog(LF.miss({ attackerName: att.name, moveName: m.Name })); dBlunder(sd, idx, mk); return null; }
      const ar = attractApply(sd, idx, t.sd, tIdx, attackerIgnoresAbility(att)); if(ar.fail) return fail(ar.fail);
      dLog(LF.moveText(att.name, m.Name, ar.text)); return null;
    }
    if(mk === 'lock-on' || mk === 'mind reader'){   // Beta 137
      if(t.sd !== sd && subUp(T.subs[tIdx], att) > 0) return fail('o substituto de ' + tp.name + ' bloqueou');
      const lo = lockOnApply(sd, idx, t.sd, tIdx); if(lo.fail) return fail(lo.fail); dLog(LF.moveText(att.name, m.Name, lo.text)); return null;
    }
    if(mk === 'quash'){   /* Beta 136: Quash (Showdown action.order = 201) — o alvo age por último no turno, ignorando a prioridade.
         Vários alvos de Quash: do mais rápido ao mais lento (Gen 8+). After You depois sobrepõe. Precisão 100; o Protect bloqueia. */
      const acc = battleHitAccuracy(mk, m, t.sd, tIdx, att);
      if(!a._mbOk && battleAccuracyEnabled && acc < 101 && battleRandom() * 100 >= acc){ dFxNote('miss', t.sd, tIdx); dLog(LF.miss({ attackerName: att.name, moveName: m.Name })); dBlunder(sd, idx, mk); return null; }
      const order = (D.ctx && D.ctx.order) || [], cur = order.indexOf(a);
      const j = order.findIndex((x, k) => k > cur && x.side === t.sd && x.idx === tIdx && !x.done && x.type !== 'switch');
      if(j < 0) return fail(tp.name + ' já agiu');
      const x = order[j]; x._last = true; delete x._first;
      { const rest = order.splice(cur + 1), lst = rest.filter(y => y._last && !y._first), oth = rest.filter(y => !(y._last && !y._first));
        const trR = battle.trickRoom > 0; lst.forEach(y => { if(dS(y.side).active[y.slot] === y.idx) y.speed = dSpeed(y.side, y.idx); if(y._tb == null) y._tb = battleRandom(); });
        lst.sort((p, q) => (p.priority !== q.priority) ? q.priority - p.priority : (p.speed !== q.speed ? (trR ? p.speed - q.speed : q.speed - p.speed) : (p._tb < q._tb ? -1 : 1)));
        order.push(...oth, ...lst); }
      dLog(LF.moveText(att.name, m.Name, `<b>${tp.name}</b> vai agir por último neste turno!`)); return null;
    }
    if(mk === 'instruct'){   // Beta 159: o alvo repete o último golpe logo em seguida, no mesmo alvo (ignora o substituto)
      const order = (D.ctx && D.ctx.order) || [], cur = order.indexOf(a);
      const ip = instructPlan(t.sd, tIdx, order.slice(cur + 1).filter(x => !x.done)); if(ip.fail) return fail(ip.fail);
      const tSl = dS(t.sd).active.indexOf(tIdx), lt = (dS(t.sd).lastTgt || {})[tIdx];
      const act = tSl >= 0 ? dMkAct(t.sd, tSl, { type: ip.type, key: ip.data, tgt: lt ? { sd: lt.sd, slot: lt.slot } : null }) : null;
      if(!act) return fail(ip.name + ' indisponível');
      Object.assign(act, { speed: 0, viaInstruct: true, _first: 1e-6 });   // Beta 160: o golpe mantém a PRÓPRIA prioridade (Psychic Terrain, Prankster)
      order.splice(cur + 1, 0, act);
      dLog(LF.moveText(att.name, m.Name, LF.instruct(tp.name, ip.name))); return null;
    }
    if(mk === 'after you'){
      const order = (D.ctx && D.ctx.order) || [], cur = order.indexOf(a);
      const j = order.findIndex(x => x.side === t.sd && x.idx === tIdx && !x.done && (x.type === 'move' || x.type === 'status-move'));
      if(j < 0 || (cur >= 0 && j < cur)) return fail(tp.name + ' já agiu ou não vai usar golpe');
      if(cur >= 0 && j > cur + 1){ const [x] = order.splice(j, 1); order.splice(cur + 1, 0, x); }   // age logo em seguida, ignorando a prioridade
      if(j >= 0) order[cur >= 0 ? cur + 1 : j]._first = Date.now() + Math.random();   // a ordem dinâmica não desfaz o After You
      dLog(LF.moveText(att.name, m.Name, LF.afterYou(tp.name))); return null;
    }
    if(mk === "forest's curse" || mk === 'trick-or-treat'){   // adiciona Grass / Ghost ao alvo
      if(subUp(T.subs[tIdx], att) > 0 && t.sd !== sd) return fail('o substituto de ' + tp.name + ' bloqueou');
      const acc = battleHitAccuracy(mk, m, t.sd, tIdx, att);
      if(!a._mbOk && battleAccuracyEnabled && acc < 101 && battleRandom() * 100 >= acc){ dFxNote('miss', t.sd, tIdx); dLog(LF.miss({ attackerName: att.name, moveName: m.Name })); dBlunder(sd, idx, mk); return null; }
      const ta = typeAddApply(sd, idx, t.sd, tIdx, mk === 'trick-or-treat' ? 'Ghost' : 'Grass', m.Name, attackerIgnoresAbility(att));
      if(ta.fail) return fail(ta.fail);
      dLog(LF.moveText(att.name, m.Name, ta.text)); return null;
    }
    if(mk === 'psych up'){ dLog(LF.moveText(att.name, m.Name, psychUpApply(sd, idx, t.sd, tIdx))); return null; }   // ignora o substituto
    // Beta 138: Power Swap / Guard Swap / Speed Swap passam pelo substituto (bypasssub); Power Split / Guard Split não (nem no aliado)
    if(mk === 'power swap' || mk === 'guard swap'){ dLog(LF.moveText(att.name, m.Name, stageSwapApply(sd, idx, t.sd, tIdx, mk === 'power swap' ? ['Atk','SpA'] : ['Def','SpD'], m.Name))); return null; }
    if(mk === 'speed swap'){ dLog(LF.moveText(att.name, m.Name, speedSwapApply(sd, idx, t.sd, tIdx))); return null; }
    if(mk === 'power split' || mk === 'guard split'){
      if(subUp(T.subs[tIdx], att) > 0) return fail('o substituto de ' + tp.name + ' bloqueou');
      dLog(LF.moveText(att.name, m.Name, statSplitApply(sd, idx, t.sd, tIdx, mk === 'power split' ? ['Atk','SpA'] : ['Def','SpD'], m.Name))); return null;
    }
    if(mk === 'leech seed'){   // Beta 106
      if(subUp(T.subs[tIdx], att) > 0) return fail('o substituto de ' + tp.name + ' bloqueou');
      const acc = battleHitAccuracy(mk, m, t.sd, tIdx, att);
      if(!a._mbOk && battleAccuracyEnabled && acc < 101 && battleRandom() * 100 >= acc){ dFxNote('miss', t.sd, tIdx); dLog(LF.miss({ attackerName: att.name, moveName: m.Name })); dBlunder(sd, idx, mk); return null; }
      const ls = leechSeedApply(sd, idx, S.active.indexOf(idx), t.sd, tIdx, t.slot); if(ls.fail) return fail(ls.fail);
      dLog(LF.moveText(att.name, m.Name, ls.text)); return null;
    }
    if(mk === 'simple beam'){
      if(subUp(T.subs[tIdx], att) > 0 && t.sd !== sd) return fail('o substituto de ' + tp.name + ' bloqueou');
      const acc = battleHitAccuracy(mk, m, t.sd, tIdx, att);
      if(!a._mbOk && battleAccuracyEnabled && acc < 101 && battleRandom() * 100 >= acc){ dFxNote('miss', t.sd, tIdx); dLog(LF.miss({ attackerName: att.name, moveName: m.Name })); dBlunder(sd, idx, mk); return null; }
      const sb = simpleBeamApply(sd, idx, t.sd, tIdx); if(sb.fail) return fail(sb.fail);
      dLog(LF.moveText(att.name, m.Name, sb.text)); return null;
    }
    if(mk === 'pain split'){   // sempre acerta; substituto bloqueia
      if(subUp(T.subs[tIdx], att) > 0 && t.sd !== sd) return fail('o substituto de ' + tp.name + ' bloqueou');
      dLog(LF.moveText(att.name, m.Name, painSplitApply(sd, idx, t.sd, tIdx))); return null;
    }
    if(mk === 'transform'){   // Beta 110: sempre acerta (menos semi-invulnerável, acima); substituto => falha
      if(subUp(T.subs[tIdx], att) > 0) return fail('o substituto de ' + tp.name + ' bloqueou');
      const tr = transformApply(sd, idx, t.sd, tIdx, attackerIgnoresAbility(att));
      if(tr.fail) return fail(tr.fail);
      dLog(LF.moveText(att.name, m.Name, tr.text)); return null;
    }
    if(mk === 'soak' || mk === 'magic powder' || mk === 'topsy-turvy' || mk === 'spicy extract'){   // Beta 116: substituto bloqueia; Topsy-Turvy sempre acerta (ACCURACY_OVERRIDES) · Beta 118: Spicy Extract
      if(mk === 'magic powder' && !a._mbOk){ const pi = powderImmune(tp, t.sd, tIdx, attackerIgnoresAbility(att)); if(pi) return fail(LF.powderImmune(tp.name, pi)); }   // pó
      if(subUp(T.subs[tIdx], att) > 0 && t.sd !== sd) return fail('o substituto de ' + tp.name + ' bloqueou');
      const acc = battleHitAccuracy(mk, m, t.sd, tIdx, att);
      if(!a._mbOk && battleAccuracyEnabled && acc < 101 && battleRandom() * 100 >= acc){ dFxNote('miss', t.sd, tIdx); dLog(LF.miss({ attackerName: att.name, moveName: m.Name })); dBlunder(sd, idx, mk); return null; }
      const pt = mk === 'topsy-turvy' ? topsyTurvyApply(sd, idx, t.sd, tIdx, attackerIgnoresAbility(att))
        : mk === 'spicy extract' ? spicyExtractApply(sd, idx, t.sd, tIdx, attackerIgnoresAbility(att))
        : pureTypeApply(sd, idx, t.sd, tIdx, mk === 'soak' ? 'Water' : 'Psychic', m.Name, attackerIgnoresAbility(att));
      if(pt.fail) return fail(pt.fail);
      dLog(LF.moveText(att.name, m.Name, pt.text)); return null;
    }
    if(mk === 'reflect type'){   // sempre acerta; ignora o substituto
      const rt = reflectTypeApply(sd, idx, t.sd, tIdx);
      if(rt.fail) return fail(rt.fail);
      dLog(LF.moveText(att.name, m.Name, rt.text)); return null;
    }
    if(mk === 'conversion 2'){   // Beta 158: sempre acerta; ignora o substituto e o Protect
      const c2 = conversion2Apply(sd, idx, t.sd, tIdx);
      if(c2.fail) return fail(c2.fail);
      dLog(LF.moveText(att.name, m.Name, c2.text)); return null;
    }
    if(mk === 'memento'){
      if(subUp(T.subs[tIdx], att) > 0 && t.sd !== sd) return fail('o substituto de ' + tp.name + ' bloqueou');
      const acc = battleHitAccuracy(mk, m, t.sd, tIdx, att);
      if(!a._mbOk && battleAccuracyEnabled && acc < 101 && battleRandom() * 100 >= acc){ dFxNote('miss', t.sd, tIdx); dLog(LF.miss({ attackerName: att.name, moveName: m.Name })); dBlunder(sd, idx, mk); return null; }
      const mt = dWith(t.sd, tIdx, () => applyStageList(t.sd, [['Atk',-2],['SpA',-2]], { ignoreAbility: attackerIgnoresAbility(att), byFoe: t.sd !== sd }));
      S.hp[idx] = 0;
      dLog(LF.moveText(att.name, m.Name, LF.memento(att.name, tp.name, mt))); return null;
    }
    if(mk === 'strength sap'){
      if(subUp(T.subs[tIdx], att) > 0 && t.sd !== sd) return fail('o substituto de ' + tp.name + ' bloqueou');
      const acc = battleHitAccuracy(mk, m, t.sd, tIdx, att);
      if(!a._mbOk && battleAccuracyEnabled && acc < 101 && battleRandom() * 100 >= acc){ dFxNote('miss', t.sd, tIdx); dLog(LF.miss({ attackerName: att.name, moveName: m.Name })); dBlunder(sd, idx, mk); return null; }
      const ss = strengthSapApply(sd, idx, t.sd, tIdx); if(ss.fail) return fail(ss.fail);
      dLog(LF.moveText(att.name, m.Name, ss.text), LF.moveHead(att.name, m.Name)); return null;
    }
    if(mk === 'telekinesis'){
      if(subUp(T.subs[tIdx], att) > 0 && t.sd !== sd) return fail('o substituto de ' + tp.name + ' bloqueou');
      const tf = telekinesisFail(t.sd, tIdx); if(tf) return fail(tf);
      volOf(t.sd, tIdx).tele = TELEKINESIS_TURNS; refreshBattlePrepared();
      dLog(LF.moveText(att.name, m.Name, `${tp.name} foi erguido no ar! (${TELEKINESIS_TURNS} turnos)${battleGroundedIdx(t.sd, tIdx) ? ' (mas continua no chão)' : ''}`)); return null;
    }
    const acc = (mk === 'yawn' || teleSureHit(t.sd, tIdx, mk, tsm)) ? 101 : battleHitAccuracy(mk, m, t.sd, tIdx, att);   // Yawn sempre acerta (exceto semi-invulnerável)
    if(!a._mbOk && battleAccuracyEnabled && acc < 101 && battleRandom() * 100 >= acc){ dFxNote('miss', t.sd, tIdx); dLog(LF.miss({ attackerName: att.name, moveName: m.Name })); dBlunder(sd, idx, mk); return null; }
    if(mk === 'yawn'){
      if(subUp(T.subs[tIdx], att) > 0 && t.sd !== sd) return fail('o substituto de ' + tp.name + ' bloqueou');
      const yf = yawnFail(t.sd, tIdx, attackerIgnoresAbility(att)); if(yf) return fail(yf);
      if(safeguardBlocks(t.sd, tIdx, sd, idx, true)) return fail(LF.safeguardBlock(tp.name));   // Beta 115
      volOf(t.sd, tIdx).yawn = 2; dLog(LF.moveText(att.name, m.Name, `${tp.name} ficou sonolento!`)); return null;
    }
    if(mk === 'trick' || mk === 'switcheroo'){
      if(subUp(T.subs[tIdx], att) > 0) return fail('o substituto de ' + tp.name + ' bloqueou');
      const tr = trickApply(sd, idx, t.sd, tIdx);
      if(tr.fail) return fail(tr.fail);
      dLog(LF.moveText(att.name, m.Name, tr.text)); return null;
    }
    if(mk in CONFUSE_STATUS){
      if(subUp(T.subs[tIdx], att) > 0 && t.sd !== sd) return fail('o substituto de ' + tp.name + ' bloqueou');
      const st = CONFUSE_STATUS[mk], parts = [];
      if(st) dWith(t.sd, tIdx, () => parts.push(`${tp.name} ${fmtStageChange(changeStage(t.sd, st[0], st[1]))}`));
      const c = safeguardBlocks(t.sd, tIdx, sd, idx, true) ? { ok: false, text: LF.safeguardBlock(tp.name) } : applyConfusion(t.sd, tIdx, false, attackerIgnoresAbility(att));   // Beta 115: Safeguard
      if(!st && !c.ok) return fail(c.text);
      parts.push(c.ok ? c.text : `(${c.text})`);
      dLog(LF.moveText(att.name, m.Name, parts.join('. '))); return null;
    }
    if(mk === 'gastro acid'){
      if(subUp(T.subs[tIdx], att) > 0 && t.sd !== sd) return fail('o substituto de ' + tp.name + ' bloqueou');
      const g = gastroAcidApply(sd, idx, t.sd, tIdx, attackerIgnoresAbility(att));
      if(g.fail) return fail(g.fail);
      dLog(LF.moveText(att.name, m.Name, g.text)); return null;
    }
    if(mk === 'electrify'){
      if(subUp(T.subs[tIdx], att) > 0 && t.sd !== sd) return fail('o substituto de ' + tp.name + ' bloqueou');
      const x = (D.ctx && D.ctx.order || []).find(z => z.idx === tIdx && z.side === t.sd);
      if(!x || x.done || !(x.type === 'move' || x.type === 'status-move')) return fail(tp.name + ' já agiu ou não vai usar golpe');
      if(!battle.electrify) battle.electrify = {}; battle.electrify[tIdx] = battle.turn; refreshBattlePrepared();
      dLog(LF.moveText(att.name, m.Name, LF.electrify(tp.name))); return null;
    }
    if(mk === 'skill swap' || mk === 'role play' || mk === 'worry seed' || mk === 'doodle'){   // Beta 99
      if(mk === 'doodle' && t.sd === sd) return fail('só mira um oponente');
      if((mk === 'worry seed' || mk === 'doodle') && subUp(T.subs[tIdx], att) > 0 && t.sd !== sd) return fail('o substituto de ' + tp.name + ' bloqueou');
      if(mk === 'worry seed' || mk === 'doodle'){ const acc = battleHitAccuracy(mk, m, t.sd, tIdx, att); if(!a._mbOk && battleAccuracyEnabled && acc < 101 && battleRandom() * 100 >= acc){ dFxNote('miss', t.sd, tIdx); dLog(LF.miss({ attackerName: att.name, moveName: m.Name })); dBlunder(sd, idx, mk); return null; } }
      const ab = mk === 'skill swap' ? skillSwapApply(sd, idx, t.sd, tIdx) : mk === 'role play' ? rolePlayApply(sd, idx, t.sd, tIdx) : mk === 'worry seed' ? worrySeedApply(sd, idx, t.sd, tIdx) : doodleApply(sd, idx, t.sd, tIdx);
      if(ab.fail) return fail(ab.fail);
      dLog(LF.moveText(att.name, m.Name, ab.text)); (ab.extra || []).forEach(x => dLog(x)); return null;
    }
    if(mk === 'entrainment'){
      if(subUp(T.subs[tIdx], att) > 0 && t.sd !== sd) return fail('o substituto de ' + tp.name + ' bloqueou');
      const e = entrainmentApply(sd, idx, t.sd, tIdx, attackerIgnoresAbility(att));
      if(e.fail) return fail(e.fail);
      dLog(LF.moveText(att.name, m.Name, e.text)); e.extra.forEach(x => dLog(x)); return null;
    }
    // Roar / Whirlwind: o alvo sai e entra um Pokémon aleatório do banco (as armadilhas de entrada agem).
    { const db = dragHitBlock(att, t.sd, tIdx); if(db) return fail(db === 'Ingrain' ? tp.name + ' está enraizado (Ingrain)' : tp.name + ' não sai (' + db + ')'); }   // Ingrain / Suction Cups / Guard Dog
    const bench = dBench(t.sd);
    if(!bench.length) return fail('sem Pokémon para entrar');
    const to = bench[Math.floor(battleRandom() * bench.length)];
    dLogEntry(LF.moveText(att.name, m.Name, LF.dragged(tp.name, dP(to).name)), true);
    dEnter(t.sd, T.active.indexOf(tIdx), to, false);
    return null;
  }
  if(mk === 'substitute' || mk === 'shed tail'){
    const shed = mk === 'shed tail', cost = shed ? Math.ceil(att.hpMax / 2) : Math.floor(att.hpMax / 4), sub = Math.floor(att.hpMax / 4);
    if((S.subs[idx] || 0) > 0) return fail('já possui um substituto');
    if(cost <= 0 || S.hp[idx] <= cost) return fail('HP insuficiente');
    if(shed && !dBench(sd).length) return fail('sem Pokémon para trocar');
    S.hp[idx] -= cost; S.subs[idx] = sub; dLog(LF.sub(att.name, m.Name, cost, sub), `<b>${att.name}</b> usou <b>${m.Name}</b>!`);
    return shed ? { pivot: { pass: true, via: 'Shed Tail', subOnly: true } } : null;
  }
  if(mk === 'baton pass'){ if(!dBench(sd).length) return fail('sem Pokémon para trocar'); dLog(LF.pivot(att.name, m.Name)); return { pivot: { pass: true, via: 'Baton Pass' } }; }
  if(mk === 'curse'){
    if(!isGhostNow(att)){ dWith(sd, idx, () => { const tx = applyStageList(sd, [['Atk',1],['Def',1],['Spe',-1]]); dFxBoost(sd, idx, mk, tx); dLog(LF.boost(att.name, m.Name, tx)); }); return null; }
    // Ghost: não escolhe alvo; sempre um oponente aleatório. Protect/Detect/Spiky Shield não bloqueiam; substituto não impede.
    const foes = dActives(o);
    if(!foes.length) return fail('sem alvo');
    const tf = foes[Math.floor(battleRandom() * foes.length)], T = dS(o), tp = dP(tf.idx), tsm = T.semis[tf.idx];
    if(tsm && tsm.kind !== 'charge' && normKey(att.ability || '') !== 'no guard' && normKey(tp.ability || '') !== 'no guard' && !lockOnSureP(att, tp)){ dFxNote('miss', o, tf.idx); dLog(LF.miss({ attackerName: att.name, moveName: m.Name, semiDodge: tp.name })); return null; }
    if(isCursed(T, tf.idx)) return fail(tp.name + ' já está amaldiçoado');
    const cost = curseCost(att);
    S.hp[idx] = Math.max(0, S.hp[idx] - cost);   // se zerar, o golpe ainda é executado por completo e o usuário desmaia
    setCursed(T, tf.idx, true); dFxMark(sd, idx, 'curse', o, tf.idx, undefined, 'ghost');
    dLog(LF.curse({ attackerName: att.name, moveName: m.Name, defenderName: tp.name, cost, hpAfter: S.hp[idx], hpMax: att.hpMax, fainted: S.hp[idx] <= 0 }), `<b>${att.name}</b> usou <b>${m.Name}</b>!`);
    return null;
  }
  if(mk === 'tidy up'){ ['A','B'].forEach(x => dS(x).active.forEach(i => { if(i != null) dS(x).subs[i] = 0; })); const hc = clearHazards('A') | clearHazards('B'); dWith(sd, idx, () => dLog(LF.boost(att.name, m.Name, applyStageList(sd, [['Atk',1],['Spe',1]]) + '; substitutos removidos' + (hc ? '; armadilhas removidas' : '')))); return null; }
  { const hk = HAZARD_SET_MOVES[mk];   // armadilhas afetam o CAMPO do oponente (Protect e Substitute não impedem)
    if(hk){
      if(!setHazard(o, hk)) return fail(HAZARD_NAME[hk] + ' já está no máximo');
      dLog(LF.hazardSet(att.name, m.Name, hazardSetText(o, hk))); return null;
    }
    if(mk === 'court change'){
      courtChangeHazards();
      const tw = battle.tailwind.A; battle.tailwind.A = battle.tailwind.B; battle.tailwind.B = tw;   // Court Change também troca Tailwind (condição de um lado só)
      dLog(LF.hazardSet(att.name, m.Name, 'Os dois lados do campo foram trocados!')); return null;
    } }
  { const pk = protectKind(mk);
    if(pk){
      if(mk === 'mat block' && (battle.turn !== (S.entry[idx] || 0) + 1 || a.viaInstruct)) return fail(a.viaInstruct ? 'não funciona pelo Instruct' : 'não é o primeiro turno em campo');   // Beta 160: Instruct
      let streak = 0;
      if(pk !== 'none'){
        if(!S.protStreak) S.protStreak = {};
        const at = protectAttempt(pk, { turn: S.lastProtectTurn[idx], streak: S.protStreak[idx] }, battle.turn);
        streak = at.streak;
        if(at.pct < 101 && battleRandom() * 100 >= at.pct){ S.lastProtectTurn[idx] = -10; S.protStreak[idx] = 0; dLog(LF.protectFail(att.name, m.Name)); return null; }   // falhou: a sequência recomeça
        S.lastProtectTurn[idx] = battle.turn; S.protStreak[idx] = streak + 1;
      }
      if(!a.viaBounce){ const _pt = proteanTry(sd, idx, m.Name, statusMoveTypeFor(m, idx)); if(_pt){ dLog(_pt); att = dP(idx); } }   // Beta 148: Protean depois do teste de sucesso
      if(PROTECT_MOVES[mk]) S.prot[idx] = mk;
      else if(mk === 'endure'){ if(!S.endure) S.endure = {}; S.endure[idx] = true; }
      else S[PROTECT_SIDE_FLAG[mk]] = true;
      dLog(LF.protect(att.name, m.Name)); if(mk !== 'endure') dProtMark(sd, PROTECT_MOVES[mk] ? idx : null, 'up'); return null;
    } }
  {
    const plan = (mk === 'corrosive gas' || mk === 'heal block' || mk === 'teeter dance') ? { self: [], team: [], target: [], cg: true, hb: mk === 'heal block', td: mk === 'teeter dance' } : growthPlan(statusMovePlan(m), mk, sd, idx);   // Beta 113: Corrosive Gas (todos os adjacentes)
    if(plan){
      let tg = null;
      // Beta 102: Range Many Others / All Others (String Shot, Cotton Spore, Sweet Scent...) => cada oponente (e o aliado, em All
      //  Others) é checado e afetado separadamente; Wide Guard bloqueia (golpe em área).
      const spreadSt = (plan.cg || plan.target.length) && dMoveKind(m, true) === 'spread';
      const checkT = (t, tIdx, spr) => {
        const tg = { sd: t.sd, idx: tIdx };
        const T = dS(tg.sd), tp = dP(tg.idx);
        { const spv = protectionVerdict(mk, { status: true, foeStatus: tg.sd !== sd, priority: effMovePriority(att, m.Name), spread: spr, contact: false }, { prot: T.prot[tg.idx] || null, wide: T.wide, quick: T.quick, crafty: T.crafty, mat: T.mat });
          if(spv.blocked){ dLog(LF.blocked({ attackerName: att.name, moveName: m.Name, defenderName: tp.name, by: spv.by })); dProtMark(tg.sd, tg.idx, 'hit'); return null; } }
        const tsm = T.semis[tg.idx];
        if(tsm && tsm.kind !== 'charge' && normKey(att.ability || '') !== 'no guard' && normKey(tp.ability || '') !== 'no guard' && !lockOnSureP(att, tp)){ dFxNote('miss', tg.sd, tg.idx); dLog(LF.miss({ attackerName: att.name, moveName: m.Name, semiDodge: tp.name })); return null; }
        if(!plan.cg && !plan.hb && !plan.td && MB_REFLECT.has(mk) && magicBounceOf(sd, idx, tg.sd, tg.idx)) return { sd: tg.sd, idx: tg.idx, bounce: true, noAcc: !!a._mbOk && !spr };   /* Beta 120: Magic Bounce */
        if(goodAsGoldBlocks(att, idx, tg.sd, tg.idx)){ dLog(LF.moveText(att.name, m.Name, LF.statusAbsorbImmune(tp.name, 'Good as Gold'))); return null; }   // Beta 103
        { const ea = electricStatusAbsorb(sd, idx, tg.sd, tg.idx, m); if(ea){ dLog(LF.moveText(att.name, m.Name, ea)); return null; } }   // Volt Absorb / Motor Drive / Lightning Rod
        if(pranksterDarkBlocks(a, tp, tg.sd !== sd)){ fail(LF.pranksterDark(tp.name)); return null; }   // Prankster x Dark
        if(subUp(T.subs[tg.idx], att) > 0 && tg.sd !== sd && !SOUND_STAT_MOVES.has(mk)){ fail('o substituto de ' + tp.name + ' bloqueou'); return null; }
        if(POWDER_MOVES.has(mk)){ const pi = powderImmune(tp, tg.sd, tg.idx, attackerIgnoresAbility(att)); if(pi){ fail(LF.powderImmune(tp.name, pi)); return null; } }   // pó/esporos
        const acc = teleSureHit(tg.sd, tg.idx, mk, tsm) ? 101 : battleHitAccuracy(mk, m, tg.sd, tg.idx, att);   // Gravity ×6840/4096 · Telekinesis no alvo: sempre acerta
        if(battleAccuracyEnabled && acc < 101 && battleRandom() * 100 >= acc){ dFxNote('miss', tg.sd, tg.idx); dLog(spr ? LF.moveText(att.name, m.Name, `Errou <b>${tp.name}</b>!`) : LF.miss({ attackerName: att.name, moveName: m.Name })); dBlunder(sd, idx, mk); return null; }
        return tg;
      };
      if(spreadSt){
        const list = dActives(o).map(x => ({ sd: o, idx: x.idx, slot: x.slot }));
        if(moveRangeOf(m, true) === 'adj') dActives(sd).filter(x => x.idx !== idx).forEach(x => list.push({ sd, idx: x.idx, slot: x.slot }));
        if(!list.length) return fail('sem alvo');
        const spr = list.length > 1, parts = [];
        list.forEach(t => {
          if(!dAlive(t.sd, t.idx)) return;
          const g = checkT({ sd: t.sd, slot: t.slot }, t.idx, spr); if(!g) return;
          if(g.bounce){ parts.push(dBounceApply(sd, idx, g, plan, m)); return; }   /* Beta 120 */
          if(plan.hb){   // Beta 114: Heal Block — substituto bloqueia
            if(subUp(dS(g.sd).subs[g.idx], att) > 0){ parts.push('o substituto de ' + dP(g.idx).name + ' bloqueou'); return; }
            const r = healBlockApply(sd, idx, g.sd, g.idx, attackerIgnoresAbility(att)); parts.push(r.fail ? '(' + r.fail + ')' : r.text); return;
          }
          if(plan.td){   // Beta 115: Teeter Dance — confunde cada adjacente (o substituto do aliado também bloqueia); Safeguard impede
            if(g.sd === sd && subUp(dS(g.sd).subs[g.idx], att) > 0){ parts.push('o substituto de ' + dP(g.idx).name + ' bloqueou'); return; }
            if(safeguardBlocks(g.sd, g.idx, sd, idx, true)){ parts.push('(' + LF.safeguardBlock(dP(g.idx).name) + ')'); return; }
            const c = applyConfusion(g.sd, g.idx, false, attackerIgnoresAbility(att)); parts.push(c.ok ? c.text : '(' + c.text + ')'); return;
          }
          if(plan.cg){   // Beta 113: Corrosive Gas — o substituto do aliado também bloqueia (Showdown: só o próprio usuário passa)
            if(g.sd === sd && subUp(dS(g.sd).subs[g.idx], att) > 0){ parts.push('o substituto de ' + dP(g.idx).name + ' bloqueou'); return; }
            const r = corrosiveGasOn(sd, idx, g.sd, g.idx); parts.push(r.fail ? '(' + r.fail + ')' : r.text); return;
          }
          const tx = applyStatusPlan({ self: [], team: [], target: plan.target }, {
            user: { side: sd, name: att.name, wrap: fn => dWith(sd, idx, fn) }, team: [],
            target: { side: g.sd, name: dP(g.idx).name, wrap: fn => dWith(g.sd, g.idx, fn) },
            targetOpts: { ignoreAbility: attackerIgnoresAbility(att), byFoe: g.sd !== sd, src: { sd, idx } } });
          if(tx) parts.push(tx);
        });
        if(plan.cg){ if(parts.length) dLog(LF.moveText(att.name, m.Name, parts.join('; '))); return null; }
        if(parts.length) dLog(LF.boost(att.name, m.Name, parts.join('; ')));
        return null;
      }
      if(plan.target.length){
        const foes = dActives(o);
        let t = (a.tgt && !(a.tgt.sd === sd && S.active[a.tgt.slot] === idx)) ? a.tgt : null;   // o alvo nunca pode ser o próprio usuário
        let tIdx = t ? dS(t.sd).active[t.slot] : null;
        if(tIdx == null || !dAlive(t.sd, tIdx)){ t = null; tIdx = null; if(foes[0]){ t = { sd: o, slot: foes[0].slot }; tIdx = foes[0].idx; } }
        if(!t) return fail('sem alvo');
        if(t.sd === o){ const rd = dRedirFor(o, sd, idx); if(rd != null && dAlive(o, rd)) tIdx = rd; }
        { const lr = dLightningRodStatus(sd, idx, m, t.sd, tIdx); if(lr != null) tIdx = lr; }   // Lightning Rod atrai
        tg = checkT(t, tIdx, false); if(!tg) return null;
        if(tg.bounce){ dLog(LF.boost(att.name, m.Name, dBounceApply(sd, idx, tg, plan, m))); return null; }   /* Beta 120 */
      }
      const txt = applyStatusPlan(plan, {
        user: { side: sd, name: att.name, wrap: fn => dWith(sd, idx, fn) },
        team: dActives(sd).map(x => ({ side: sd, name: dP(x.idx).name, wrap: fn => dWith(sd, x.idx, fn),
          immune: (x.idx !== idx && isSoundMove(m.Name) && normKey(dP(x.idx).ability || '') === 'soundproof' && !attackerIgnoresAbility(att)) ? 'Soundproof' : goodAsGoldBlocks(att, idx, sd, x.idx) ? 'Good as Gold' : null })),   // Howl: aliado com Soundproof é imune
        target: tg ? { side: tg.sd, name: dP(tg.idx).name, wrap: fn => dWith(tg.sd, tg.idx, fn) } : null,
        targetOpts: { ignoreAbility: attackerIgnoresAbility(att), byFoe: !!tg && tg.sd !== sd, src: { sd, idx } }
      }) + ((plan.psn && tg) ? (t => t ? '; ' + t : '')(toxicThreadPsn(sd, idx, tg.sd, tg.idx)) : '');
      const dfg = mk === 'defog' && (clearHazards('A') | clearHazards('B'));   // Defog remove as armadilhas dos DOIS lados
      const dfs = (mk === 'defog' && tg) ? clearScreens(tg.sd).concat(safeguardClear(tg.sd)) : [];   // ... e as telas (e o Safeguard, Beta 115) do lado do alvo
      const dft = mk === 'defog' ? steelRollerClear() : '';   // Beta 94: Defog também remove o terreno (Showdown: this.field.clearTerrain())
      if(mk === 'minimize') volOf(sd, idx).minimize = true; dFxBoost(sd, idx, mk, txt);
      dLog(LF.boost(att.name, m.Name, txt + (dfg ? '; armadilhas removidas' : '') + (dfs.length ? '; telas removidas (' + dfs.join(', ') + ')' : '') + (dft ? '; terreno removido' : ''))); return null;
    }
  }
  if(DBL_BOOSTS[mk]){ dWith(sd, idx, () => { const tx = applyStageList(sd, DBL_BOOSTS[mk]); dFxBoost(sd, idx, mk, tx); dLog(LF.boost(att.name, m.Name, tx)); }); return null; }
  if(mk === 'magic room'){ dLog(LF.moveText(att.name, m.Name, magicRoomToggle())); return null; }
  if(mk === 'wonder room'){ dLog(LF.moveText(att.name, m.Name, wonderRoomToggle())); return null; }   // Beta 115
  if(mk === 'safeguard'){ const sg = safeguardApply(sd); if(sg.fail) return fail(sg.fail); dLog(LF.moveText(att.name, m.Name, sg.text)); return null; }   // Beta 115
  if(mk === 'recycle'){ const rc = recycleApply(sd, idx); if(rc.fail) return fail(rc.fail); dLog(LF.moveText(att.name, m.Name, rc.text)); return null; }   // Beta 113
  if(mk === 'teatime'){   // Beta 113
    const tt = teatimeRun(sd, idx, statusMoveTypeFor(m, idx) === 'Electric');
    if(tt.fail) return fail((tt.lines.length ? tt.lines.join('. ') + '. ' : '') + 'Nada aconteceu (ninguém comeu berry)');
    dLog(LF.moveText(att.name, m.Name, tt.lines.join(' '))); return null;
  }
  if(SCREEN_MOVES[mk]){ const sc = screenMoveApply(sd, idx, mk); if(sc.fail) return fail(sc.fail); dLog(LF.moveText(att.name, m.Name, sc.text)); return null; }   // Reflect / Light Screen / Aurora Veil
  if(mk === 'revival blessing'){   // Beta 115
    if(!revivalFainted(sd).length) return fail('não há Pokémon desmaiado no time');
    dLog(LF.moveHead(att.name, m.Name)); return { pivot: { pass: false, via: 'Revival Blessing', revive: true } };
  }
  if(mk === 'chilly reception'){   // Beta 115: neve e troca (mesmo se já estava nevando; sem banco: só a neve)
    if(dWith(sd, idx, () => setBattleWeather('snow', sd, battle.turn))){ refreshBattlePrepared(); dLog(LF.weatherChange(att.name, 'snow')); }
    else if(!dBench(sd).length) return fail(weatherMoveFailReason());   /* Beta 117: sem neve nova e sem troca => falha (Showdown) */
    else dLog(LF.moveText(att.name, m.Name, '(' + weatherMoveFailReason() + ')'));
    return dBench(sd).length ? { pivot: { pass: false, via: 'Chilly Reception' } } : null;
  }
  if(WEATHER_MOVE_MAP[mk]){ const w = WEATHER_MOVE_MAP[mk]; if(dWith(sd, idx, () => setBattleWeather(w, sd, battle.turn))){ refreshBattlePrepared(); dLog(LF.weatherChange(att.name, w)); return null; } return fail(weatherMoveFailReason()); }
  if(TERRAIN_MOVE_MAP[mk]){ const t = TERRAIN_MOVE_MAP[mk]; if(dWith(sd, idx, () => setBattleTerrain(t, sd, battle.turn))){ refreshBattlePrepared(); dLog(LF.terrainChange(att.name, t)); mimicrySync().forEach(x => dLog(x)); return null; } return fail('o terreno já está ativo'); }
  if(mk === 'helping hand'){
    const al = a.tgt && a.tgt.sd === sd ? S.active[a.tgt.slot] : dActives(sd).find(x => x.idx !== idx)?.idx;
    if(al == null || al === idx || !dAlive(sd, al)) return fail('sem aliado');
    dFxMark(sd, idx, mk, sd, al); S.hh[al] = true; dLog(`${H}! Vai ajudar <b>${dP(al).name}</b>.`); return null;
  }
  if(mk === 'follow me' || mk === 'rage powder'){ battle.redir[sd] = idx; (battle.redirPowder || (battle.redirPowder = {}))[sd] = mk === 'rage powder'; dLog(`${H}! Atrai a atenção dos oponentes.`); return null; }
  if(mk === 'trick room'){ dFxMark(sd, idx, mk, sd, idx, undefined, battle.trickRoom > 0 ? 'off' : ''); dLog(LF.moveText(att.name, m.Name, trickRoomToggle())); return null; }   /* Beta 118: igual ao Singles */
  if(mk === 'tailwind'){ const tw = tailwindApply(sd); if(tw.fail) return fail(tw.fail); dFxMark(sd, idx, mk, sd, idx); dLog(LF.moveText(att.name, m.Name, tw.text)); return null; }   /* Beta 118: + Wind Rider / Wind Power */
  if(mk === 'thunder wave' && a.tgt){   // Thunder Wave: ainda sem paralisia; a absorção (e a Lightning Rod) já valem
    let ti = dS(a.tgt.sd).active[a.tgt.slot], ts = a.tgt.sd;
    if(ti != null && dAlive(ts, ti)){ const lr = dLightningRodStatus(sd, idx, m, ts, ti); if(lr != null){ ti = lr; ts = dOpp(sd); }
      const TT = dS(ts), spv = protectionVerdict(mk, { status: true, foeStatus: ts !== sd, priority: effMovePriority(att, m.Name), spread: false, contact: false }, { prot: TT.prot[ti] || null, wide: TT.wide, quick: TT.quick, crafty: TT.crafty, mat: TT.mat });
      if(spv.blocked){ dLog(LF.blocked({ attackerName: att.name, moveName: m.Name, defenderName: dP(ti).name, by: spv.by })); dProtMark(ts, ti, 'hit'); return null; }
      const ea = electricStatusAbsorb(sd, idx, ts, ti, m); if(ea){ dLog(LF.moveText(att.name, m.Name, ea)); return null; }
      if(pranksterDarkBlocks(a, dP(ti), ts !== sd)) return fail(LF.pranksterDark(dP(ti).name)); }
  }
  if(SAP_FOE_STATUS.has(statusKeyFor(m, idx)) && a.tgt){   // golpe de status sem efeito programado: a habilidade do alvo ainda absorve (Sap Sipper, Water Absorb, Flash Fire...)
    const ti = dS(a.tgt.sd).active[a.tgt.slot], ts = a.tgt.sd;
    if(ti != null && dAlive(ts, ti) && ts !== sd){
      const TT = dS(ts), spv = protectionVerdict(mk, { status: true, foeStatus: true, priority: effMovePriority(att, m.Name), spread: false, contact: false }, { prot: TT.prot[ti] || null, wide: TT.wide, quick: TT.quick, crafty: TT.crafty, mat: TT.mat });
      if(spv.blocked){ dLog(LF.blocked({ attackerName: att.name, moveName: m.Name, defenderName: dP(ti).name, by: spv.by })); dProtMark(ts, ti, 'hit'); return null; }
      const ea = electricStatusAbsorb(sd, idx, ts, ti, m); if(ea){ dLog(LF.moveText(att.name, m.Name, ea)); return null; }
    }
  }
  if(POWDER_MOVES.has(mk) && a.tgt && !a._mbOk){   // (Beta 122: Magic Bounce reflete antes) pó/esporos sem efeito programado: ainda assim Grass, Overcoat e Safety Goggles são imunes
    const ti = dS(a.tgt.sd).active[a.tgt.slot];
    if(ti != null && dAlive(a.tgt.sd, ti)){ const pi = powderImmune(dP(ti), a.tgt.sd, ti, attackerIgnoresAbility(att)); if(pi) return fail(LF.powderImmune(dP(ti).name, pi)); }
  }
  if(STATUS_INFLICT_MOVES[mk] && a.tgt){   // Toxic / Will-O-Wisp / Thunder Wave / Glare / Stun Spore / Hypnosis / Sing / Sleep Powder
    const ts = a.tgt.sd, ti = dS(ts).active[a.tgt.slot];
    if(ti == null || !dAlive(ts, ti)) return fail('sem alvo');
    const sure = toxicSure(att, mk), tsm = dS(ts).semis[ti];
    if(tsm && tsm.kind !== 'charge' && !sure && normKey(att.ability || '') !== 'no guard' && normKey(dP(ti).ability || '') !== 'no guard' && !lockOnSureP(att, dP(ti))){ dFxNote('miss', ts, ti); dLog(LF.miss({ attackerName: att.name, moveName: m.Name, semiDodge: dP(ti).name })); return null; }
    if(!isSoundMove(mk) && subUp(dS(ts).subs[ti], att) > 0 && ts !== sd) return fail('o substituto de ' + dP(ti).name + ' bloqueou');
    const acc = sure ? 101 : battleHitAccuracy(mk, m, ts, ti, att);
    if(!a._mbOk && battleAccuracyEnabled && acc < 101 && battleRandom() * 100 >= acc){ dFxNote('miss', ts, ti); dLog(LF.miss({ attackerName: att.name, moveName: m.Name })); dBlunder(sd, idx, mk); return null; }
    if(pranksterDarkBlocks(a, dP(ti), ts !== sd)) return fail(LF.pranksterDark(dP(ti).name));
    const sl = statusMoveApply(sd, idx, ts, ti, m); if(sl.fail) return fail(sl.fail);
    dLog(LF.moveText(att.name, m.Name, sl.text)); return null;
  }
  if(mk === 'heal bell'){ const hb = healBellApply(sd, idx); if(hb.fail) return fail(hb.fail); dLog(LF.moveText(att.name, m.Name, hb.text)); return null; }   // Beta 136
  { const si = soundImmuneNotes(sd, idx, mk); if(si.length){ dLog(LF.moveText(att.name, m.Name, '(sem efeito) ' + si.join(' '))); return null; } }   // golpe sonoro: Soundproof
  dLog(LF.noEffect(att.name, m.Name)); return null;
}

/* ---------- pivôs ---------- */
function dPivot(a, pos, pv){ return dPivotAt(a.side, a.slot, a.idx, pos, pv); }
function dPivotAt(sd, slot, idx, pos, pv){
  if(pv && pv.revive){   // Beta 115: Revival Blessing
    if(!revivalFainted(sd).length) return false;
    if(!dHuman(sd)){ dReviveDo(sd, cpuRevivePick(sd)); return false; }
    battle.await = { kind: 'pivot', sd, slot, idx, pos, pv }; return true;
  }
  if(!dBench(sd).length) return false;
  if(commanderLocked(sd, idx)) return false;   // Beta 144: Commander — U-turn / Eject Button / Emergency Exit não trocam
  if(!dHuman(sd)){ dPivotDo(sd, slot, idx, dCpuReplacePick(sd), pv); return false; }
  battle.await = { kind: 'pivot', sd, slot, idx, pos, pv };
  return true;
}
function dPivotDo(sd, slot, oldIdx, to, pv){
  const S = dS(sd), oldStg = Object.assign({}, dStg(sd, oldIdx)), oldSub = S.subs[oldIdx] || 0, oldCurse = isCursed(S, oldIdx);
  dLogEntry(LF.switchMsg(sd, dP(oldIdx).name, entryName(sd, to, slot), pv.via));
  dEnter(sd, slot, to, false, false, pv.pass && !pv.subOnly);
  if(pv.pass && !pv.subOnly && oldCurse) setCursed(S, to, true);   // Baton Pass transfere a maldição
  if(pv.pass && !pv.subOnly) S.stg[to] = oldStg;
  if(pv.pass && oldSub > 0) S.subs[to] = oldSub;
}
function dReviveDo(sd, i){
  const S = dS(sd); dLog(revivalDo(sd, i));
  const slot = S.active.indexOf(i);
  if(slot >= 0) dEnter(sd, slot, i, false);   // o lugar dele em campo estava vazio: volta direto
}
function dPivotPick(to){
  const w = battle.await;
  if(w && w.kind === 'pivot' && w.pv && w.pv.revive){   // Beta 115: Revival Blessing
    if(!revivalFainted(w.sd).includes(to)) return;
    battle.await = null; dReviveDo(w.sd, to); dTrackFaints(); dContinue(w.pos + 1); return;
  }
  if(!w || w.kind !== 'pivot' || !dBench(w.sd).includes(to)) return;
  battle.await = null; dPivotDo(w.sd, w.slot, w.idx, to, w.pv);
  dTrackFaints();
  if(dEePivot(w.pos, w.then)){ renderBattle(); return; }   // Beta 145: Emergency Exit nas armadilhas de quem entrou
  // depois do Eject Button: o atacante que usou U-turn / Volt Switch / Flip Turn também troca
  if(w.then){ const t = w.then; if(dS(t.a.side).active[t.a.slot] === t.a.idx && dAlive(t.a.side, t.a.idx) && dPivot(t.a, w.pos, t.pv)){ renderBattle(); return; } }
  dContinue(w.pos + 1);
}

/* ---------- fim do turno ---------- */
function dEndTurn(){
  battle._eeEot = eeHpSnap();   // Beta 145: Emergency Exit pelo dano de fim de turno
  battle._eotEndure = { A: Object.assign({}, dS('A').endure || {}), B: Object.assign({}, dS('B').endure || {}) };   // Beta 132: Endure ainda segura o Future Sight
  ['A','B'].forEach(sd => { const S = dS(sd); S.wide = false; S.quick = false; S.crafty = false; S.mat = false; S.active.forEach(i => { if(i != null){ S.prot[i] = false; if(S.endure) S.endure[i] = false; S.flinch[i] = false; S.hh[i] = false; } }); });
  battle.redir = { A: null, B: null }; battle.redirPowder = { A: false, B: false };
  dHealerStep();   // Beta 152: Healer (antes do dano de queimadura / veneno)
  // dano de status e habilidades
  ['A','B'].forEach(sd => dActives(sd).forEach(({ idx }) => {
    { const sdm = sandDamage(sd, idx); if(sdm){ const q = dP(idx), Q = dS(sd); dLog(LF.weatherDamage(q.name, sdm, Q.hp[idx], q.hpMax)); } }   // tempestade de areia
    { const q = dP(idx), Q = dS(sd); if(Q.hp[idx] > 0){   // Beta 107: Rain Dish / Ice Body no passo do clima (Showdown onWeather, ordem 1)
      const ib = iceBodyHeal(sd, idx); if(ib) dLog(LF.heal({ name: q.name, heal: ib, label: 'Ice Body', hpAfter: Q.hp[idx], hpMax: q.hpMax }));
      const rd = rainDishHeal(sd, idx); if(rd) dLog(LF.heal({ name: q.name, heal: rd, label: 'Rain Dish', hpAfter: Q.hp[idx], hpMax: q.hpMax })); } }
    { const ft = futureTick(sd, dS(sd).active.indexOf(idx)); if(ft){ dLog(ft); dFutBerryMark(); } if(!(dS(sd).hp[idx] > 0)) return; }   // Beta 132: Future Sight (residual 3)
    { const w = wishTick(sd, dS(sd).active.indexOf(idx)); if(w) dLog(LF.heal({ name: w.name, heal: w.heal, label: 'Wish de ' + w.src, hpAfter: w.hpAfter, hpMax: w.hpMax })); }   // Beta 111: Wish (residual 4)
    { const ho = hydrationCure(sd, idx); if(ho) dLog(LF.hydration(dP(idx).name, ho)); else { const sk = shedSkinCure(sd, idx); if(sk) dLog(LF.shedSkin(dP(idx).name, sk)); } }   // Hydration / Shed Skin (Beta 125): antes do dano de status
    const S = dS(sd), p = dP(idx), st = getStatusOf(sd, idx); if(S.hp[idx] <= 0) return;
    { const gh = grassyHealAmount(sd, idx); if(gh > 0){ S.hp[idx] += gh; dLog(LF.heal({ name: p.name, heal: gh, label: 'Grassy Terrain', hpAfter: S.hp[idx], hpMax: p.hpMax })); } }   // Grassy Terrain (antes do Leftovers)
    { const lh = leftoversHeal(sd, idx); if(lh) dLog(LF.heal({ name: p.name, heal: lh, label: 'Leftovers', hpAfter: S.hp[idx], hpMax: p.hpMax })); }   // Leftovers (antes do Ingrain)
    { const bs = blackSludgeLine(sd, idx); if(bs) dLog(bs); if(S.hp[idx] <= 0) return; }   // Beta 107: Black Sludge
    { const ah = aquaRingHealAmount(sd, idx); if(ah > 0){ S.hp[idx] += ah; dLog(LF.heal({ name: p.name, heal: ah, label: 'Aqua Ring', hpAfter: S.hp[idx], hpMax: p.hpMax })); } }   // Beta 107: Aqua Ring (6)
    { const ih = ingrainHealAmount(sd, idx); if(ih > 0){ S.hp[idx] += ih; dLog(LF.heal({ name: p.name, heal: ih, label: 'Ingrain', hpAfter: S.hp[idx], hpMax: p.hpMax })); } }
    leechTick(sd, idx, t => dLog(t));   // Beta 107: Leech Seed (Showdown 8: depois do Ingrain, antes do veneno/queimadura)
    if(S.hp[idx] <= 0) return;
    const mg = normKey(p.ability || '') === 'magic guard', max = p.hpMax; let dmg = 0, heal = 0, label = '';
    if(st === 'Burned'){ dmg = mg ? 0 : (normKey(p.ability || '') === 'heatproof' ? Math.max(1, Math.floor(max / 32)) : Math.floor(max / 16)); label = 'queimadura'; }   // Beta 150: Heatproof = metade (1/32)
    else if(st === 'Poisoned' || st === 'Badly Poisoned'){
      let n = 1; if(st === 'Badly Poisoned'){ S.toxicCounter[idx] = Math.min(15, (S.toxicCounter[idx] || 0) + 1); n = S.toxicCounter[idx]; }
      label = st === 'Poisoned' ? 'veneno' : 'veneno grave';
      if(normKey(p.ability || '') === 'poison heal') heal = healBlocked(sd, idx) ? 0 : Math.max(1, Math.floor(max / 8)); /* Beta 114: Heal Block */ else dmg = mg ? 0 : Math.max(1, Math.floor(max * n / (st === 'Poisoned' ? 8 : 16)));
    }
    if(dmg > 0){ S.hp[idx] = Math.max(0, S.hp[idx] - dmg); dLog(`${dNm(sd, idx)} sofreu ${dmg} de ${label} (${S.hp[idx]}/${max})${S.hp[idx] <= 0 ? ' — nocauteado!' : ''}`); }
    if(heal > 0 && S.hp[idx] < max){ const b = S.hp[idx]; S.hp[idx] = Math.min(max, b + heal); dLog(`${dNm(sd, idx)} recuperou ${S.hp[idx] - b} HP (${label}).`); }
    orbLines(sd, idx).forEach(o => dLog(o.text));   // Flame / Toxic Orb (depois do dano de status)
    if(S.hp[idx] > 0 && isCursed(S, idx) && !mg){ const cd = curseTick(p); S.hp[idx] = Math.max(0, S.hp[idx] - cd); const _ct = `${dNm(sd, idx)} sofreu ${cd} de maldição (${S.hp[idx]}/${max})${S.hp[idx] <= 0 ? ' — nocauteado!' : ''}`; dLog(_ct, _ct); }
    if(S.hp[idx] > 0) saltCureTick(sd, idx, t => dLog(t));   // Beta 111: Salt Cure (13)
    if(S.hp[idx] > 0) bindOctoTick(sd, idx, t => dLog(t));   // amarrar / Octolock (depois da maldição; Showdown onResidualOrder 13 e 14)
    if(S.hp[idx] > 0) syrupTick(sd, idx, t => dLog(t));   // Beta 107: Syrup Bomb (14)
    if(S.hp[idx] <= 0) return;
    const ab = normKey(p.ability || '');
    { const hv = harvestLine(sd, idx); if(hv) dLog(hv); }   // Harvest
    pickupLine(sd, idx).forEach(t => dLog(t));   // Beta 156: Pickup (mesmo momento do Harvest)
    if(ab === 'speed boost') dWith(sd, idx, () => { if(canChangeStage(sd, 'Spe', 1)) dLog(`${dNm(sd, idx)} Speed Boost: ${fmtStageChange(changeStage(sd, 'Spe', 1))}.`); });
    { const md = moodyText(sd, idx); if(md) dLog(`${dNm(sd, idx)} Moody: ${md}.`); }   // Beta 151
    { const cc = cudChewLine(sd, idx); if(cc) dLog(cc); }   // Beta 152: Cud Chew
    badDreamsLines(sd, idx).forEach(t => dLog(t));   // Beta 159: Bad Dreams
    if(ab === 'solar power' && sunOnFor(sd, idx) && !weatherEndsThisTurn()){ const b = S.hp[idx], d = Math.min(b, Math.max(1, Math.floor(max / 8))); S.hp[idx] = b - d; dLog(`${dNm(sd, idx)} Solar Power: −${d} HP.${S.hp[idx] <= 0 ? ' Nocauteado!' : ''}`); }
    if(ab === 'dry skin' && !umbrellaOf(sd, idx)){
      const w = fieldWeather();
      if((w === 'rain' || w === 'heavyrain') && S.hp[idx] < max && !healBlocked(sd, idx)){ /* Beta 114: Heal Block */ const b = S.hp[idx], h = Math.min(max - b, Math.max(1, Math.floor(max / 8))); S.hp[idx] = b + h; dLog(`${dNm(sd, idx)} Dry Skin: +${h} HP.`); }
      else if(w === 'sun' || w === 'harshsun'){ const b = S.hp[idx], d = Math.min(b, Math.max(1, Math.floor(max / 8))); S.hp[idx] = b - d; dLog(`${dNm(sd, idx)} Dry Skin: −${d} HP.${S.hp[idx] <= 0 ? ' Nocauteado!' : ''}`); }
    }
  }));
  ['A','B'].forEach(sd => [0, 1].forEach(sl => { const ft = futureTick(sd, sl); if(ft){ dLog(ft); dFutBerryMark(); } }));   // Beta 132: Future Sight em posição vazia: falha sem mensagem
  battle._eotEndure = null;
  yawnTickLines().forEach(y => dLog(y.text));
  roostEnd();   // Beta 104: Roost acaba (o Flying volta)
  perishTick((sd, idx, text) => dLog(text));   // Perish Song
  glaiveRushExpire();   // Glaive Rush: o turno de vulnerabilidade acabou
  uproarThroatTickLines().forEach(t => dLog(t));   // Uproar / Throat Chop
  rampTickLines().forEach(t => dLog(t));   // Rampaging: turno impedido encerra a fúria
  encoreTickLines().forEach(t => dLog(t));   // Encore
  tauntTickLines().forEach(t => dLog(t));   // Taunt
  healBlockTickLines().forEach(t => dLog(t));   // Beta 114: Heal Block
  embargoTickLines().forEach(t => dLog(t));   // Beta 124: Embargo
  disableTickLines().forEach(t => dLog(t));   // Disable
  hungerSwitchLines().forEach(t => dLog(t));   // Hunger Switch (Morpeko)
  dTickEnv();
  postStepEffects();
  mirrorHerbFlush().forEach(t => dLog(t));   // Beta 125: Mirror Herb (fim do turno)
  symbiosisFlush().forEach(t => dLog(t));   // Beta 124: Symbiosis (berries do fim do turno)
  dTrackFaints();
  { const h0 = battle._eeEot || {}; battle._eeEot = null; battle._eeOut = { A: [], B: [] };   // Beta 145: Emergency Exit no fim do turno => sai como substituto de nocaute
    ['A','B'].forEach(sd => { const S = dS(sd); let nb = dBench(sd).length; S.active.forEach((i, slot) => {
      if(i == null || !(S.hp[i] > 0) || nb <= 0 || commanderLocked(sd, i) || !emergencyExitCrossed(sd, i, h0[sd + ':' + i])) return;
      nb--; battle._eeOut[sd].push(slot); dLog(LF.emergencyExit(dP(i).name)); }); }); }
  dAfterTurn();
}
function dTickEnv(){
  const fake = { actions: [] };
  const wi = battle.weatherInfo;
  if(battle.weather !== 'none' && wi && wi.dur === null && wi.setter){
    const S = dS(wi.setter.side);
    if(!S.active.includes(wi.setter.idx) || S.hp[wi.setter.idx] <= 0){ battle.weather = 'none'; battle.weatherInfo = null; dLog('O clima extremo se dissipou.'); refreshBattlePrepared(); }
  }
  tickEnvironment(fake);
  fake.actions.forEach(x => { if(x.type === 'weather-end') dLog(LF.weatherEnd(x.weather)); else if(x.type === 'terrain-end') dLog(LF.terrainEnd(x.terrain)); else if(x.type === 'note'){ dLog(x.text); const _z = x._tf && battle._tl && battle._tl.snaps[battle._tl.snaps.length - 1]; if(_z && _z.env) _z.env = Object.assign({}, _z.env, x._tf); }; });
}
// hold (Beta 149): CPU — escolhe as leads agora, mas elas só entram depois do jogador (battle._dInfLeads; ver dCpuEnterPending).
function dInfiniteRefill(sd, N, hold){
  const S = dS(sd), other = dOpp(sd);
  if(S.roster.some(i => S.hp[i] > 0)) return false;
  battle.score[other]++;
  const old = [...S.roster], created = [];
  for(let k = 0; k < N; k++){ const i = addInfiniteMon(sd); if(i !== null) created.push(i); }
  if(!created.length) return false;
  infiniteTeamReset(sd, t => dLog(t));
  S.faintCount = 0;   // nova equipe: a contagem do Last Respects recomeça
  if(dHuman(sd)){   // jogador: a nova equipe passa pela tela de seleção (lead / VGC: 4 de 6)
    old.forEach(i => { dropMon(sd, i); }); S.active = [null, null];
    created.forEach(i => { S.stg[i] = dEmptyStg(); S.entry[i] = 0; S.prevAlive[i] = true; });
    dSyncActive(sd);
    dLog(`Seu time foi derrotado e substituído por ${created.length} novos Pokémon! Escolha ${created.length > 1 ? 'as leads' : 'a lead'}.`);
    battlePreview = battle._wave = { wave: true, stage: sd, team: { [sd]: created.slice() }, picks: { [sd]: [] } };   // v1.1.26: guardada também na batalha — o Undo / Redo volta exatamente para esta tela
    return true;
  }
  if(isVgcTier(battleSetup.tier) && created.length > 4){   // CPU no VGC: leva 4 dos 6
    const keep = [], _pool = created.slice(); while(keep.length < 4 && _pool.length){ const f = cpuInfiniteLeadPick(sd, _pool); keep.push(f); _pool.splice(_pool.indexOf(f), 1); }   /* Beta 123: os 4 pela lógica da lead (era sorteio) */
    created.filter(i => !keep.includes(i)).forEach(i => dropMon(sd, i)); created.length = 0; keep.forEach(i => created.push(i));
  }
  old.forEach(i => { dropMon(sd, i); S.active = S.active.map(x => x === i ? null : x); });
  created.forEach(i => { S.stg[i] = dEmptyStg(); S.entry[i] = 0; S.prevAlive[i] = true; });
  S.active = [null, null]; dSyncActive(sd);
  dLog(`${sd === 'A' ? 'Seu time' : 'O time do oponente'} foi derrotado e substituído por ${created.length} novos Pokémon!`);
  { /* Beta 123: as 2 leads da CPU pela mesma lógica da lead inicial (cpuInfiniteLeadPick); o resto fica no banco */
    const pool = created.slice(), leads = [];
    while(leads.length < 2 && pool.length){ const f = cpuInfiniteLeadPick(sd, pool); leads.push(f); pool.splice(pool.indexOf(f), 1); }
    if(hold){ battle._dInfLeads = Object.assign(battle._dInfLeads || {}, { [sd]: leads }); return true; }
    leads.forEach((i, slot) => { dLogEntry(LF.autoSwitch(sd, entryName(sd, i, slot))); dEnter(sd, slot, i, true); }); }   // um de cada vez
  return true;
}
// Fim de batalha (algum lado sem Pokémon). true = acabou.
function dFinishIfOut(){
  const inf = battle.mode === 'pvc' && Number(battle.infiniteMode) > 0;
  const _dfr = sd => !!(battle._dInfDefer && battle._dInfDefer[sd]);   // Beta 149: a equipe nova desse lado só é gerada depois do jogador escolher
  if(inf && battle.infiniteMode >= 3){ ['A','B'].forEach(sd => { if(dSideDead(sd) && !_dfr(sd)) dInfiniteRefill(sd, Number(battle.infiniteMode), !dHuman(sd) && !!battle._dInfHold); }); }
  battle._dInfHold = false;
  if(battlePreview && battlePreview.wave){ dblPush(); renderBattle(); return true; }   // pausa: o jogador escolhe a nova equipe (o turno continua no Confirmar)
  const aD = dSideDead('A') && !_dfr('A'), bD = dSideDead('B') && !_dfr('B');
  if(!aD && !bD) return false;
  const oz = battle._oozeFirst && battle._oozeFirst.turn === battle.turn ? battle._oozeFirst.side : null;   // Liquid Ooze: o usuário caiu antes
  battle.finished = true; battle.winner = aD && bD ? (oz ? (oz === 'A' ? 'B' : 'A') : 'draw') : (aD ? 'B' : 'A'); battle.need = null; battle.cpuRep = null;
  if(battle.winner === 'draw'){ dLog(LF.lose('A')); dLog(LF.lose('B')); } else { dLog(LF.lose(battle.winner === 'A' ? 'B' : 'A')); dLog(LF.win(battle.winner)); }
  dblPush(); renderBattle(); return true;
}
// Põe um Pokémon do banco no lugar vazio. Se ele cair nas armadilhas de entrada, entra o próximo (até alguém ficar ou o banco acabar).
// pickFn(bench) escolhe quem entra; null = o primeiro do banco.
function dFillSlot(sd, slot, pickFn){
  const S = dS(sd);
  for(let g = 0; g < 12; g++){
    const bench = dBench(sd); if(!bench.length) return false;
    const pick = pickFn ? pickFn(bench) : bench[0];
    dLogEntry(LF.autoSwitch(sd, entryName(sd, pick, slot)));
    dEnter(sd, slot, pick, true); dTrackFaints();
    if(S.hp[pick] > 0 && !(battle._eeDbl && battle._eeDbl.idx === pick)) return true;
    battle._eeDbl = null;   // Beta 145: Emergency Exit nas armadilhas => entra o próximo
  }
  return false;
}
function dAfterTurn(){
  if(!battle._entryQ) battle._entryQ = [];   // v1.1.22: ver dEntryFlush
  // Beta 149 — Modo Infinito, nocaute duplo (o turno acaba com os dois lados precisando de Pokémon):
  //  · só a equipe do jogador acabou: a CPU (ainda tem Pokémon) escolhe primeiro; a equipe nova do jogador vem depois, já vendo o campo;
  //  · só a equipe da CPU acabou: o jogador escolhe primeiro; a equipe nova da CPU só é gerada depois (as leads sabendo o campo);
  //  · as duas acabaram: cada um escolhe as leads sem saber as do outro (a CPU escolhe agora) e elas entram juntas.
  if(battle.mode === 'pvc' && Number(battle.infiniteMode) >= 3 && !battle._dInfDbl){
    const _emp = sd => { const S = dS(sd); return S.active.some(i => i == null || S.hp[i] <= 0); };
    ['A','B'].forEach(h => { if(!dHuman(h)) return; const c = dOpp(h); if(dHuman(c)) return;
      const hd = dSideDead(h), cd = dSideDead(c);
      if(hd && !cd && _emp(c)) dCpuEnterPending([c]);
      else if(cd && !hd && _emp(h) && dBench(h).length){ battle._dInfDefer = Object.assign(battle._dInfDefer || {}, { [c]: true }); }
      else if(hd && cd) battle._dInfHold = true;
    });
    battle._dInfDbl = true;   // só na primeira passada do fim do turno
  }
  if(dFinishIfOut()) return;
  // Substituições
  // REGRA: a CPU JAMAIS entra em campo antes de o player humano escolher o seu (nocaute duplo/simultâneo).
  const need = { A: [], B: [] }, cpuWait = [];
  ['A','B'].forEach(sd => {
    const S = dS(sd), bench = dBench(sd), empty = [], _eo = (battle._eeOut && battle._eeOut[sd]) || [];
    S.active.forEach((i, slot) => { if(i == null || S.hp[i] <= 0 || _eo.includes(slot)) empty.push(slot); });   // Beta 145: + Emergency Exit
    if(!empty.length) return;
    const k = Math.min(empty.length, bench.length);
    empty.slice(k).forEach(slot => { if(!(S.hp[S.active[slot]] > 0)) S.active[slot] = null; });
    if(!k){ if(battle._dInfDefer && battle._dInfDefer[sd]) cpuWait.push(sd); dSyncActive(sd); return; }   // Beta 149: equipe nova adiada
    if(!dHuman(sd)){ cpuWait.push(sd); return; }          // CPU: adiada até o(s) humano(s) escolherem
    if(bench.length <= empty.length){ empty.slice(0, k).forEach(slot => dFillSlot(sd, slot)); return; }
    need[sd] = empty.slice(0, k);
  });
  if(dFinishIfOut()) return;
  if(need.A.length || need.B.length){ battle.need = need; battle.cpuRep = cpuWait; dblPush(); renderBattle(); return; }
  dCpuEnterPending(cpuWait);
  dEntryDone();
}
// Entrada da CPU no campo — só chamada depois que todos os humanos já escolheram (ver dAfterTurn / dReplacePick).
function dCpuEnterPending(list){
  (list || []).forEach(sd => {
    if(battle._dInfDefer && battle._dInfDefer[sd]){   // Beta 149: só agora a equipe nova (as leads já sabendo o campo do jogador)
      delete battle._dInfDefer[sd]; if(dSideDead(sd)){ dInfiniteRefill(sd, Number(battle.infiniteMode)); return; }
    }
    const _held = battle._dInfLeads && battle._dInfLeads[sd];
    if(_held){   // Beta 149: leads escolhidas antes, sem saber as do jogador — entram agora
      delete battle._dInfLeads[sd];
      _held.forEach((i, slot) => { if(dS(sd).active[slot] == null && dS(sd).hp[i] > 0){ dLogEntry(LF.autoSwitch(sd, entryName(sd, i, slot))); dEnter(sd, slot, i, true); dTrackFaints(); } });
    }
    const S = dS(sd), empty = [], _eo = (battle._eeOut && battle._eeOut[sd]) || [];
    S.active.forEach((i, slot) => { if(i == null || S.hp[i] <= 0 || _eo.includes(slot)) empty.push(slot); });   // Beta 145: + Emergency Exit
    empty.forEach(slot => dFillSlot(sd, slot, bench => bench.length === 1 ? bench[0] : dCpuReplacePick(sd)));
    dSyncActive(sd);
  });
}
function dReplacePick(sd, idx, want){
  const nd = battle.need; if(!nd || !nd[sd].length || !dBench(sd).includes(idx)) return;
  const slot = (want != null && nd[sd].includes(want)) ? nd[sd].splice(nd[sd].indexOf(want), 1)[0] : nd[sd].shift();   // v1.1.15: slot escolhido
  dLogEntry(LF.autoSwitch(sd, entryName(sd, idx, slot)));
  dEnter(sd, slot, idx, true); dTrackFaints();
  const _eeR = !!(battle._eeDbl && battle._eeDbl.idx === idx); battle._eeDbl = null;   // Beta 145: Emergency Exit nas armadilhas => pede outro
  // Nocauteado pelas armadilhas de entrada: o mesmo lugar pede outro Pokémon em seguida (o adversário espera).
  if(!(dS(sd).hp[idx] > 0) || _eeR){
    const b = dBench(sd).length;
    if(b > 0) nd[sd].unshift(slot);
    if(nd[sd].length > b) nd[sd] = nd[sd].slice(0, b);
    if(dSideDead(sd) && dFinishIfOut()) return;
  }
  if(!nd.A.length && !nd.B.length){ const _cw = battle.cpuRep; battle.cpuRep = null; battle.need = null; dCpuEnterPending(_cw); dEntryDone(); } else renderBattle();
}
function dNextTurn(){
  battle.need = null; battle.await = null; battle._entryQ = null; battle._eeOut = null; battle._eeDbl = null; battle._dInfDbl = false; battle._dInfDefer = null; battle._dInfLeads = null;   // Beta 149
  ['A','B'].forEach(sd => { const S = dS(sd); S.active.forEach((i, slot) => { if(i != null && S.hp[i] <= 0) S.active[slot] = null; }); dSyncActive(sd); });
  battle.megaPend = { A: {}, B: {} };
  ['A','B'].forEach(sd => { const W = (battle.wish || {})[sd]; if(W) Object.keys(W).forEach(k => { if(W[k].turn <= battle.turn) delete W[k]; }); });   // Beta 111: Wish de posição vazia expira
  battle.turn++; battle.dp = { A: [null, null], B: [null, null] }; battle.dd = { A: [null, null], B: [null, null] }; D.ui.pick = null; D.ui.tgtMode = null; D.ui.tgtModes = {}; battle._tl = null;
  dblPush(); renderBattle();
}

/* ---------- histórico (Undo/Redo) ---------- */
function dSer(){ return JSON.stringify(battle, (k, v) => (k === 'history' || k === 'sharedPrepared' || k === '_tl' || k === '_dpend') ? undefined : v); }
function dblPush(){
  const b = battle; if(b.historyIdx < b.history.length - 1) b.history = b.history.slice(0, b.historyIdx + 1);
  b.history.push(dSer()); b.historyIdx = b.history.length - 1;
}
function dRestore(i){
  const b = battle, o = JSON.parse(b.history[i]), keep = { sharedPrepared: b.sharedPrepared, history: b.history, historyIdx: i, _tpBack: b._tpBack };
  Object.keys(b).forEach(k => delete b[k]); Object.assign(b, o, keep); b._cpuMegaT = {};
  if(battleUndoReroll){ b.rngSeed = Math.floor(Math.random() * 0xFFFFFFFF) >>> 0; b.rngCounter = 0; }
  auraSelBattle = b._aura !== undefined ? b._aura : null;   // Beta 77: aura manual volta no Undo
  hpAnimReset();
  b._tl = null; D.ui.pick = null;
  battlePreview = b._wave || null;   // v1.1.26: a tela da nova equipe aparece / some junto com o momento restaurado (antes ela ficava presa por cima do turno anterior)
  if(b._wave){ const t = b.log[b.log.length - 1]; if(t && t.lines){ t._shown = t.lines.length; b._tl = t; } }
  refreshBattlePrepared(); renderBattle();
}
// Beta 151: Undo no meio do turno (escolha do U-turn / Volt Switch / Eject Button...) volta para o começo DESTE turno
//  e guarda o turno para o Redo refazê-lo (mesmas escolhas, mesma semente) até a mesma escolha.
let _dRedoTurn = null;
const dUndo = () => { if(!battle) return;
  if(battle.await && battle._tsr && battle.history[battle.historyIdx]){ _dRedoTurn = { hist: battle.history, hIdx: battle.historyIdx, t: battle._tsr }; dRestore(battle.historyIdx); return; }
  _dRedoTurn = null;
  if(battle.historyIdx > 0) dRestore(battle.historyIdx - 1); else tpBackToPreview(); };   // Beta 89: antes do turno 1 = tela de seleção de lead
const dRedoTurnOk = () => !!(battle && _dRedoTurn && battle.history === _dRedoTurn.hist && battle.historyIdx === _dRedoTurn.hIdx && battle.historyIdx === battle.history.length - 1 && !battle.await && !battle.need && !battle.finished);   // Beta 89: antes do turno 1 = tela de seleção de lead
const dRedo = () => {
  if(dRedoTurnOk()){ const r = _dRedoTurn; _dRedoTurn = null; dRestore(r.hIdx);
    battle.rngSeed = r.t.seed; battle.rngCounter = r.t.n; battle.dp = JSON.parse(r.t.dp); if(r.t.mp) battle.megaPend = JSON.parse(r.t.mp);
    dRunTurn(); renderBattle(); return; }
  if(battle && battle.historyIdx < battle.history.length - 1) dRestore(battle.historyIdx + 1); };

/* ---------- CPU ---------- */
function dCpuReplacePick(sd){ return withCpuIllusion(sd, () => _dCpuReplacePick(sd)); }
function _dCpuReplacePick(sd){
  const S = dS(sd), bench = dBench(sd), foe = dActives(dOpp(sd))[0];
  if(!foe) return bench[0];
  let best = bench[0], bs = -Infinity;
  for(const i of bench){
    const sc = matchupScore(dP(i), S.hp[i], dP(i).hpMax, dP(foe.idx), dS(dOpp(sd)).hp[foe.idx], dP(foe.idx).hpMax, dEmptyStg(), dStg(dOpp(sd), foe.idx), undefined);
    if(sc > bs){ bs = sc; best = i; }
  }
  return best;
}
function dCpuChoose(sd, slot){ return withCpuIllusion(sd, () => _dCpuChoose(sd, slot)); }
function _dCpuChoose(sd, slot){
  const S = dS(sd), idx = S.active[slot], p = dP(idx), o = dOpp(sd), st = getStatusOf(sd, idx);
  const foes = dActives(o), ally = dActives(sd).filter(x => x.idx !== idx);
  const pool = S.pp[idx] || {}, hasPP = k => (!battlePPEnabled || pool[k] === undefined || pool[k] > 0) && !gravityBlocks(k) && !moveLockBlocks(sd, idx, k);
  let best = null, bestScore = -1;
  const _rnd = battle.cpuLogic === 'random', _all = [];   // v1.1.17: Fácil = realmente aleatório (qualquer golpe utilizável, alvo sorteado)
  const cand = (score, ch) => { if(_rnd) _all.push(ch); score += Math.random() * 0.02; if(score > bestScore){ bestScore = score; best = ch; } };
  const frac = (tSd, tIdx, mv, base) => {
    // Illusion: a CPU vê o disfarce; no Difícil vale o pior caso entre o que vê e os suspeitos
    const views = cpuTargetViews(tSd, tIdx, sd, battle.cpuLogic), mt = (base.detail && base.detail.moveType) || '';
    // Médio e Difícil: golpe de prioridade contra um lado com Armor Tail / Queenly Majesty em campo falha => 0 (o Fácil é aleatório)
    if(cpuFutureRepeat(base, tSd, tIdx)) return { f: 0, ko: false, guard: true };   // Beta 134: Future Sight / Doom Desire já previsto nessa posição (em QUALQUER nível)
    if(battle.cpuLogic !== 'random' && (battleMoveFailReason(sd, idx, base, tSd, tIdx) || (tSd !== sd && cpuUpperHandUseless(base, tIdx)))) return { f: 0, ko: false, guard: true };   // golpe que vai falhar
    if(battle.cpuLogic !== 'random' && psychicTerrainBlocks(p, base.moveKey, tSd, tIdx, sd)) return { f: 0, ko: false, guard: true };   // Psychic Terrain
    if(battle.cpuLogic !== 'random' && tSd !== sd && priorityGuardHolder(p, base.moveKey, dActives(tSd).map(x => dP(x.idx)).concat(views.map(v => v.def)))) return { f: 0, ko: false, guard: true };
    const info = findMoveInfo(baseMoveNameFromKey(base.moveKey));
    const acc = Math.min(1, battleMoveAccuracy(baseMoveNameFromKey(base.moveKey), info) / 100);
    let f = Infinity, ko = true;
    views.forEach(v => {
      if(abilityTypeImmunity(p, v.def, mt, base.moveKey)){ f = 0; ko = false; return; }
      const r = estimateDamageRange(p, v.def, mv, dStg(sd, idx), dStg(tSd, tIdx), undefined, st);
      f = Math.min(f, Math.min(1.2, ((r.min + r.max) / 2) / v.hp) * acc); if(!(r.min >= v.hp)) ko = false;
    });
    if(!(f > 0) && cpuMemZero(sd, tSd, tIdx, p, base)) f = -0.05;   // v1.1.24: já deu 0 contra este alvo
    return { f: isFinite(f) ? f : 0, ko };
  };
  let strongest = 0;
  const moves = p.moveResults.filter(m => hasPP(baseMoveNameFromKey(m.moveKey)) && !(normKey(baseMoveNameFromKey(m.moveKey)) === 'fake out' && battle.turn !== (S.entry[idx] || 0) + 1)
    && !(normKey(baseMoveNameFromKey(m.moveKey)) === 'gigaton hammer' && S.lastMove[idx] === 'gigaton hammer'));   // Gigaton Hammer: não pode ser escolhido duas vezes seguidas (Showdown: flag cantusetwice)
  for(const m of moves){
    const kind = dMoveKind(m, false), pri = getMovePriority(m.moveKey);
    if(kind === 'spread'){
      const useSpr = foes.length > 1 && p.sprMap && p.sprMap[m.moveKey];
      const mv = useSpr ? p.sprMap[m.moveKey] : m; let sc = 0;
      let _gd = false; foes.forEach(f => { const r = frac(o, f.idx, mv, m); if(r.guard) _gd = true; sc += r.f + (r.ko ? 0.35 : 0); });
      if(DBL_ALL_ADJ.has(normKey(baseMoveNameFromKey(m.moveKey))) || moveRangeOf(m, false) === 'adj') ally.forEach(x => { const r = frac(sd, x.idx, mv, m); sc -= r.f * 1.3; });
      if(SELF_KO_MOVES.has(normKey(baseMoveNameFromKey(m.moveKey)))) sc -= 0.5;
      strongest = Math.max(strongest, sc); cand(sc + (_gd ? 0 : pri * 0.03), { type: 'move', key: m.moveKey, tgt: null });
    } else {
      foes.forEach(f => { const r = frac(o, f.idx, m, m); const sc = r.f + (r.ko ? 0.4 : 0); strongest = Math.max(strongest, sc); cand(sc + (r.guard ? 0 : pri * 0.03), { type: 'move', key: m.moveKey, tgt: { sd: o, slot: f.slot } }); });
    }
  }
  if(!moves.length && !(p.statusMoves || []).some(sm => hasPP(sm.Name)) && p.struggle) cand(0.3, { type: 'move', key: p.struggle.moveKey, tgt: foes[0] ? { sd: o, slot: foes[0].slot } : null });
  // ameaça recebida (para Protect)
  let threat = 0;
  foes.forEach(f => (dP(f.idx).moveResults || []).forEach(fm => { const r = estimateDamageRange(dP(f.idx), p, fm, dStg(o, f.idx), dStg(sd, idx), undefined, 'Healthy'); threat = Math.max(threat, ((r.min + r.max) / 2) / Math.max(1, S.hp[idx])); }));
  for(const sm of (p.statusMoves || [])){
    if(!hasPP(sm.Name)) continue;
    const k = normKey(sm.Name), first = battle.turn === (S.entry[idx] || 0) + 1;
    let sc = 0;
    if(PROTECT_MOVES[k]){ if(S.lastProtectTurn[idx] !== battle.turn - 1) sc = threat > 0.55 ? 0.5 : 0.08; }
    else if(k === 'wide guard'){ const sp = foes.some(f => (dP(f.idx).moveResults || []).some(fm => fm.detail && fm.detail.isSpreadCapable)); sc = sp && !S.wide ? 0.3 : 0; }
    else if(k === 'helping hand'){ sc = ally.length ? 0.3 : 0; if(sc) cand(sc, { type: 'status-move', key: sm.Name, tgt: { sd, slot: ally[0].slot } }); continue; }
    else if(k === 'follow me' || k === 'rage powder'){ sc = ally.length && first ? 0.38 : (ally.length ? 0.15 : 0); }
    else if(k === 'trick room'){ const mySp = dSpeed(sd, idx), minF = Math.min(...foes.map(f => dSpeed(o, f.idx)), Infinity); sc = (battle.trickRoom <= 0 && mySp < minF) ? 0.55 : 0; }
    else if(k === 'tailwind'){ sc = battle.tailwind[sd] > 0 ? 0 : 0.42; }
    else if(DBL_BOOSTS[k]){ const stg = dStg(sd, idx); const done = DBL_BOOSTS[k].some(([s, d]) => d > 0 && (stg[s] || 0) >= 2); sc = (!done && S.hp[idx] / p.hpMax > 0.6 && threat < 0.5) ? 0.33 : 0; }
    else if(WEATHER_MOVE_MAP[k]){ sc = battle.weather !== WEATHER_MOVE_MAP[k] ? 0.25 : 0; }
    else if(TERRAIN_MOVE_MAP[k]){ sc = battle.terrain !== TERRAIN_MOVE_MAP[k] ? 0.25 : 0; }
    else if(k === 'substitute'){ sc = (S.subs[idx] || 0) <= 0 && S.hp[idx] / p.hpMax > 0.5 ? 0.12 : 0; }
    if(sc > 0 || _rnd) cand(sc, { type: 'status-move', key: sm.Name, tgt: null });
  }
  if(_rnd && _all.length){ const _u = []; _all.forEach(c => { if(!_u.some(x => x.type === c.type && x.key === c.key)) _u.push(c); });
    const _k = _u[Math.floor(battleRandom() * _u.length)], _ts = _all.filter(c => c.type === _k.type && c.key === _k.key); best = _ts[Math.floor(battleRandom() * _ts.length)]; }
  const bench = switchLockText(sd, idx) ? [] : dBench(sd).filter(i => !D.cpuTaken.has(i));
  // Beta 75 — Médio/Difícil: troca quando corre risco de nocaute sem nocautear, ou preso num golpe fraco, e o banco tem quem
  //  entre bem (perde pouco HP ao entrar). Sem loop: quem acabou de entrar por troca não sai no turno seguinte.
  if(bench.length && battle.cpuLogic !== 'random' && !(S._cpuSwIn && S._cpuSwIn[idx] != null && battle.turn - S._cpuSwIn[idx] <= 1)){
    const Z = {Atk:0,Def:0,SpA:0,SpD:0,Spe:0,Acc:0,Eva:0}; let bb = null;
    for(const b of bench){ const q = dP(b), hp = S.hp[b]; let off = 0, inc = 0;
      foes.forEach(f => { const fp = dP(f.idx), fhp = Math.max(1, dS(o).hp[f.idx]);
        (q.moveResults || []).forEach(m => { const r = estimateDamageRange(q, fp, m, Z, dStg(o, f.idx), undefined, 'Healthy'); off = Math.max(off, ((r.min + r.max) / 2) / fhp); });
        (fp.moveResults || []).forEach(fm => { const r = estimateDamageRange(fp, q, fm, dStg(o, f.idx), Z, undefined, 'Healthy'); inc = Math.max(inc, ((r.min + r.max) / 2) / Math.max(1, hp)); }); });
      const v = Math.min(off, 1.2) - inc; if(!bb || v > bb.v) bb = { b, v, inc }; }
    const curV = Math.min(strongest, 1.2) - threat, locked = !!choiceLockOf(sd, idx);
    if(bb && ((threat >= 0.9 && bestScore < 0.9 && bb.inc < 0.5 && bb.v - curV > 0.5) || (locked && strongest < 0.15 && bb.inc < 0.7))){
      D.cpuTaken.add(bb.b); S._cpuSwIn = S._cpuSwIn || {}; S._cpuSwIn[bb.b] = battle.turn; return { type: 'switch', idx: bb.b };
    }
  }
  if(bench.length && bestScore < 0.12 && Math.random() < 0.5){
    const sw = dCpuReplacePick(sd); if(!D.cpuTaken.has(sw)){ D.cpuTaken.add(sw); return { type: 'switch', idx: sw }; }
  }
  return best;
}

/* ---------- renderização: usa o MESMO card e o MESMO layout do Singles ----------
   Cada Pokémon ativo é "projetado" no formato 1x1 do Singles na hora de desenhar
   (dblProject), então battleSideCardHtml / renderBattleInner servem aos dois modos. */
let DBL_CUR = null;
const skey = side => (DBL_CUR && DBL_CUR.side === side) ? side + DBL_CUR.slot : side;
// v1.1.22: Doubles — Pokémon selecionado do lado o (o que está com o card / contorno à mostra, ou o Pokémon em campo tocado no banco):
//  é contra ele que o outro lado calcula (PD, dano estimado, % da CPU) enquanto não há alvo escolhido. null = nenhum.
function dblSelSlot(o){
  const O = battle.sides[o], ok = k => k != null && O.active[k] != null && O.hp[O.active[k]] > 0;
  if(o === 'B' && battle.mode === 'pvc'){
    const v = cpuPreviewMove.B, i = typeof v === 'string' && v.startsWith('bench:') ? Number(v.slice(6)) : null, k = i != null ? O.active.indexOf(i) : -1;
    if(k >= 0 && ok(k)) return k;
    return ok(cpuShowMoves) ? cpuShowMoves : null; }
  if(meBenchView && o === 'A'){ const k = O.active.indexOf(meBenchView.idx); if(k >= 0 && ok(k)) return k; }
  const k = dblShow[o] === 1 ? 1 : 0; return ok(k) ? k : null;
}
// Pokémon do BANCO do lado o selecionado só para ver (toque): também vira o adversário da conta.
function dblSelBench(o){
  const O = battle.sides[o]; let i = null;
  if(o === 'B' && battle.mode === 'pvc'){ const v = cpuPreviewMove.B; if(typeof v === 'string' && v.startsWith('bench:')) i = Number(v.slice(6)); }
  else if(o === 'A' && meBenchView) i = meBenchView.idx;
  return i != null && O.roster.includes(i) && O.hp[i] > 0 && !(O.active || []).includes(i) && battle.sharedPrepared[i] ? i : null;
}
function dblFocusFoe(side, slot){
  const b = battle, o = dOpp(side), O = b.sides[o], ch = (b.dd && b.dd[side][slot]) || b.dp[side][slot];
  if(ch && ch.tgt && ch.tgt.sd === o){ const t = O.active[ch.tgt.slot]; if(t != null && O.hp[t] > 0) return t; }
  const _sl = dblSelSlot(o); if(_sl != null) return O.active[_sl];   // v1.1.22: o adversário selecionado
  const first = O.active.find(i => i != null && O.hp[i] > 0);
  if(first != null) return first;
  const any = O.active.find(i => i != null);
  return any != null ? any : O.activePokeIdx;
}
function dblToAction(side, slot){
  const b = battle, S = b.sides[side], idx = S.active[slot], p = dP(idx), ch = (b.dd && b.dd[side][slot]) || b.dp[side][slot];
  if(!ch || !p) return null;
  if(ch.type === 'switch') return { side, type: 'switch', targetIdx: ch.idx };
  if(ch.type === 'status-move'){ const sm = dStatusMove(ch.key); return sm ? { side, type: 'status-move', pokeIdx: idx, move: sm } : null; }
  const m = getBattleMoveByKey(p, ch.key); if(!m) return null;
  const mv = dSpreadMove(p, m, side);
  return { side, type: 'move', pokeIdx: idx, move: mv, noTgt: !!(ch.need && !ch.tgt && !ch.free) && dblSelSlot(dOpp(side)) == null && dblSelBench(dOpp(side)) == null };   // v1.1.22: sem alvo ainda, mas com adversário selecionado = estimado contra ele
}
function dblProject(side, slot, fn){
  const b = battle, S = b.sides[side], o = dOpp(side), O = b.sides[o], idx = S.active[slot], foe = dblFocusFoe(side, slot);
  const sv = {
    S: [S.activePokeIdx, S.stages, S.sub, S.recharge, S.semi, S.lastMoveKey],
    O: [O.activePokeIdx, O.stages, O.sub, O.recharge, O.semi],
    pa: [b.pendingAction[side], b.pendingAction[o]], aw: b.awaitingReplacement, cur: DBL_CUR
  };
  const needSlot = (b.need && b.need[side] && b.need[side].length) ? b.need[side][0] : null;
  const pivot = !!(b.await && b.await.kind === 'pivot' && b.await.sd === side && b.await.idx === idx);
  const awaiting = needSlot === slot || pivot;
  try {
    S.activePokeIdx = idx; S.stages = dStg(side, idx); S.sub = S.subs[idx] || 0; S.recharge = !!S.rech[idx]; S.semi = S.semis[idx] || null; S.lastMoveKey = S.lastMove[idx] || null;
    // Beta 142: contra a CPU, se o Player 1 marcou a troca no slot do alvo, o card da CPU calcula contra quem vai entrar
    let _swT = null;
    if(!b.finished && !presActive()) _swT = dblSelBench(o);   // v1.1.22: banco do adversário tocado (dos dois lados)
    if(_swT == null && foe != null && (b.mode !== 'pvc' || side === 'B') && !b.finished){ const _fs = O.active.indexOf(foe), _ch = _fs >= 0 ? ((b.dd && b.dd[o] && b.dd[o][_fs]) || (b.dp && b.dp[o] && b.dp[o][_fs])) : null;
      if(_ch && _ch.type === 'switch' && _ch.idx != null && b.sharedPrepared[_ch.idx] && O.hp[_ch.idx] > 0) _swT = _ch.idx; }
    // v1.1.5: substituição no Doubles — o Pokémon clicado uma vez entra no lugar vago e já vira o alvo do card da CPU
    if(_swT == null && b.mode === 'pvc' && side === 'B' && o === 'A' && !b.finished && b.need && b.need.A && b.need.A.length && b.pendingReplacement && b.pendingReplacement.A != null){
      const _rp = b.pendingReplacement.A, _ns = b.need.A[0], _myCh = (b.dd && b.dd[side] && b.dd[side][slot]) || (b.dp && b.dp[side] && b.dp[side][slot]);
      const _hit = foe == null || !(O.hp[foe] > 0) || O.active.indexOf(foe) === _ns || (_myCh && _myCh.tgt && _myCh.tgt.sd === o && _myCh.tgt.slot === _ns) || (!(_myCh && _myCh.tgt) && slot === _ns);
      if(_hit && b.sharedPrepared[_rp] && O.hp[_rp] > 0 && !O.active.includes(_rp)) _swT = _rp; }
    // v1.1.5: modo Infinito (nova equipe) — o Pokémon clicado uma vez na tela de seleção vira o alvo do card da CPU
    if(_swT == null && b.mode === 'pvc' && side === 'B' && o === 'A' && typeof battlePreview !== 'undefined' && battlePreview && battlePreview.wave && battlePreview.stage === 'A' && battlePreview.lastTp && battlePreview.lastTp.A != null){
      const _w = battlePreview.lastTp.A; if(b.sharedPrepared[_w] && O.hp[_w] > 0) _swT = _w; }
    if(_swT != null){ O.activePokeIdx = _swT; O.stages = {Atk:0,Def:0,SpA:0,SpD:0,Spe:0,Acc:0,Eva:0}; O.sub = 0; O.recharge = false; O.semi = null; __stakeoutView = _swT; }
    else if(foe != null){ O.activePokeIdx = foe; O.stages = dStg(o, foe); O.sub = O.subs[foe] || 0; O.recharge = !!O.rech[foe]; O.semi = O.semis[foe] || null; }
    b.pendingAction[side] = dblToAction(side, slot); b.pendingAction[o] = null;
    b.awaitingReplacement = { A: false, B: false }; b.awaitingReplacement[side] = awaiting;
    const _koP = !!(b._koPending && b._koPending.has(side + ':' + idx));   // HP já chegou a 0, mas a linha "foi nocauteado!" ainda não apareceu
    DBL_CUR = { side, slot, idx, foe, lock: !awaiting && (!!(b.need || b.await) || (S.hp[idx] <= 0 && !_koP)) };
    return fn();
  } finally {
    [S.activePokeIdx, S.stages, S.sub, S.recharge, S.semi, S.lastMoveKey] = sv.S;
    [O.activePokeIdx, O.stages, O.sub, O.recharge, O.semi] = sv.O;
    b.pendingAction[side] = sv.pa[0]; b.pendingAction[o] = sv.pa[1]; b.awaitingReplacement = sv.aw; DBL_CUR = sv.cur; __stakeoutView = null;
  }
}
function dWithSlot(side, slot, fn){
  if(!battle || battle.format !== 'doubles' || slot === undefined || slot === null || slot === '') return fn();
  return dblProject(side, Number(slot), fn);
}
function dCanFight(){
  const b = battle; if(!b || b.finished || b.need || b.await) return false;
  const c = dChosenCount(); return c.have >= c.need;
}
function dblLinesHtml(t){ return (t.lines || []).map(l => String(l).startsWith('<div class="action-line"') ? l : `<div class="action-line">${l}</div>`).join(''); }
function dblFieldChips(){
  const c = (l, v) => `<div class="env-chip"><span class="env-label">${l}</span><span class="env-value">${v}</span></div>`;
  const tw = battle.tailwind || {};   /* Beta 118: também no Singles */
  return (battle.trickRoom > 0 ? c('Trick Room', battle.trickRoom + 't') : '') + (tw.A > 0 ? c('Tailwind A', tw.A + 't') : '') + (tw.B > 0 ? c('Tailwind B', tw.B + 't') : '');
}
// Escolha de alvo (única peça que o Singles não tem: em Doubles existem 2 inimigos e 1 aliado possíveis).
// v1.1.10: Doubles — ordem de ação do turno (Speed efetiva dos 4 em campo; Trick Room inverte), sprites pequenos à esquerda do campo.
//  O primeiro a agir fica em cima. Mesma regra do raio (⚡): Illusion mostra o Pokémon imitado; nocaute só sai depois da linha do log.
// v1.1.21: ordem de Speed — golpe escolhido que vai subir a Speed do usuário (setup, ou golpe de dano com 100% de +Spe que conecta no alvo escolhido)
const SPE_SETUP_STATUS = { 'agility': 2, 'rock polish': 2, 'autotomize': 2, 'shift gear': 2, 'shell smash': 2, 'dragon dance': 1, 'quiver dance': 1, 'victory dance': 1, 'tidy up': 1, 'clangorous soul': 1, 'no retreat': 1 };
const SPE_SELF_DAMAGE = { 'flame charge': [1, true], 'trailblaze': [1, true], 'rapid spin': [1, true], 'aqua step': [1, true], 'esper wing': [1, true], 'scale shot': [1, false] };   // [Spe, efeito secundário (Sheer Force apaga)]
function dSpeHyp(sd, slot, idx){
  try {
    if(!dHuman(sd) || presActive() || battle.finished) return null;
    const ch = (battle.dd && battle.dd[sd] && battle.dd[sd][slot]) || (battle.dp && battle.dp[sd] && battle.dp[sd][slot]); if(!ch || (ch.type !== 'move' && ch.type !== 'status-move')) return null;
    const P = dP(idx); if(!P || !(dS(sd).hp[idx] > 0)) return null;
    const mk = normKey(ch.type === 'move' ? baseMoveNameFromKey(ch.key || '') : (ch.key || ''));
    if(mk === 'tailwind') return (battle.tailwind && battle.tailwind[sd] > 0) ? null : { tw: true };
    const ab = abOf(sd, idx), cur = dStg(sd, idx).Spe || 0;
    let d = 0;
    if(ch.type === 'status-move'){ d = SPE_SETUP_STATUS[mk] || 0;
      if(mk === 'clangorous soul' && !(dS(sd).hp[idx] > Math.floor(P.hpMax / 3))) d = 0;
      if(mk === 'no retreat' && volPeek(sd, idx).noRetreat) d = 0; }
    else { const e = SPE_SELF_DAMAGE[mk]; if(!e) return null; d = e[0];
      if(e[1] && ab === 'sheer force') return null;
      const t = ch.tgt, ti = t && dS(t.sd) && dS(t.sd).active[t.slot]; if(ti == null || !(dS(t.sd).hp[ti] > 0)) return null;
      const m = getBattleMoveByKey(P, ch.key), D = dP(ti); if(!m || !D) return null;
      const type = (m.detail || {}).moveType || 'Normal', tc = TYPE_CHART[type] || {}, tys = [D.type1, D.type2, D.type3].filter(Boolean);
      const scr = (type === 'Normal' || type === 'Fighting') && ['scrappy', "mind's eye"].includes(ab);
      let ef = tys.reduce((a, x) => a * ((scr && x === 'Ghost') ? 1 : (tc[x] ?? 1)), 1);
      if(ef > 0 && abilityTypeImmunity(P, D, type, m.moveKey)) ef = 0;
      if(ef > 0 && wonderGuardBlocks(P, D, m, ef)) ef = 0;
      if(!(ef > 0)) return null; }
    if(!d) return null;
    if(ab === 'simple') d *= 2; if(ab === 'contrary') d = -d;
    const nx = Math.max(-6, Math.min(6, cur + d)); if(nx === cur) return null;
    return { stage: nx };
  } catch(e){ return null; }
}
function dblActOrderHtml(){
  try {
    const all = [];   // v1.1.20: a ordem nunca some (nem na janela das trocas): só se atualiza
    ['A','B'].forEach(sd => dS(sd).active.forEach((i, slot) => { if(i == null) return;   // v1.1.15: nocauteado continua (em cinza) até ser substituído
      const shown = (sd === 'B' && battle.mode === 'pvc' && illusionShownPrep(i)) || battle.sharedPrepared[i]; if(!shown) return;
      const _mto = (dHuman(sd) && !presActive()) ? megaPendTo(sd, i) : null;   // v1.1.21: Mega / Reverter Mega marcado — sprite e Speed da forma nova (possibilidade: contorno azul diferente)
      const _mp = _mto !== null && _mto !== undefined ? ((battle._mpCache || {})[i + '|' + (_mto || '(base)')] || (speedShown(sd, i), (battle._mpCache || {})[i + '|' + (_mto || '(base)')])) : null;
      all.push({ sd, slot, spe: withIllusionView(sd, i, () => speedShown(sd, i)), ico: iconNameOf(_mp || shown), name: (_mp || shown).name, ko: !(dS(sd).hp[i] > 0 || koPendingAt(sd, i)), hyp: _mp ? 'mg' : false }); }));
    // v1.1.21: golpe escolhido que sobe a Speed (Agility, Dragon Dance, Trailblaze, Flame Charge, Tailwind...) — a ordem já mostra a Speed nova (possibilidade: contorno azul diferente)
    { const _tw = []; all.forEach(x => { if(x.ko) return; const i = dS(x.sd).active[x.slot], h = dSpeHyp(x.sd, x.slot, i); if(!h) return;
        if(h.tw){ _tw.push(x.sd); return; }
        const st = dStg(x.sd, i), sv = st.Spe; st.Spe = h.stage; try { x.spe = withIllusionView(x.sd, i, () => speedShown(x.sd, i)); } finally { st.Spe = sv; } x.hyp = x.hyp || 'sp'; });
      [...new Set(_tw)].forEach(sd => { if(!battle.tailwind) battle.tailwind = {}; const sv = battle.tailwind[sd]; battle.tailwind[sd] = 4;
        try { all.forEach(x => { if(x.sd !== sd || x.ko) return; const i = dS(sd).active[x.slot]; x.spe = withIllusionView(sd, i, () => speedShown(sd, i)); x.hyp = x.hyp || 'sp'; }); } finally { battle.tailwind[sd] = sv; } }); }
    // v1.1.17: escolha do substituto — o Pokémon tocado entra na ordem como se já estivesse em campo (no lugar do nocauteado), com a cor um pouco diferente
    if(!presActive()) ['A','B'].forEach(sd => { const pr = battle.pendingReplacement && battle.pendingReplacement[sd], nd = battle.need && battle.need[sd];
      if(pr == null || !nd || !nd.length || !battle.sharedPrepared[pr] || !dHuman(sd)) return; const sl = nd[0], q = battle.sharedPrepared[pr];
      for(let k = all.length - 1; k >= 0; k--) if(all[k].sd === sd && all[k].slot === sl) all.splice(k, 1);
      all.push({ sd, slot: sl, spe: speedShown(sd, pr), ico: iconNameOf(q), name: q.name, ko: false, hyp: 'sw' }); });
    // v1.1.20: Pokémon do banco tocado (troca marcada do player / banco da CPU tocado) — entra na ordem como se a troca já tivesse acontecido, com a cor diferente
    if(!presActive()) ['A','B'].forEach(sd => { const hy = [];
      if(dHuman(sd)) [0, 1].forEach(sl => { const ch = (battle.dd && battle.dd[sd] && battle.dd[sd][sl]) || (battle.dp && battle.dp[sd] && battle.dp[sd][sl]); if(ch && ch.type === 'switch' && ch.idx != null) hy.push([sl, ch.idx]); });
      else if(sd === 'B' && battle.mode === 'pvc'){ const cv = cpuPreviewMove.B; if(typeof cv === 'string' && cv.startsWith('bench:')){ const bi = Number(cv.slice(6)), sl = __cpuBenchSl != null ? __cpuBenchSl : ((dblShow && dblShow.B) || 0);
        if(!dS('B').active.includes(bi) && dS('B').hp[bi] > 0) hy.push([sl, bi]); } }
      hy.forEach(([sl, bi]) => { const q = battle.sharedPrepared[bi]; if(!q || all.some(x => x.sd === sd && x.slot === sl && x.hyp)) return;
        for(let k = all.length - 1; k >= 0; k--) if(all[k].sd === sd && all[k].slot === sl) all.splice(k, 1);
        all.push({ sd, slot: sl, spe: speedShown(sd, bi), ico: iconNameOf(q), name: q.name, ko: false, hyp: 'sw' }); }); });
    const tr = battle.trickRoom > 0;
    all.sort((a, b) => a.spe !== b.spe ? (tr ? a.spe - b.spe : b.spe - a.spe) : (a.sd !== b.sd ? (a.sd === 'A' ? -1 : 1) : a.slot - b.slot));
    const who = sd => sd === 'A' ? 'Você' : (battle.mode === 'pvc' ? 'CPU' : 'Player 2');
    return `<div class="act-order" title="Ordem de ação (Speed${tr ? ', Trick Room' : ''}; prioridade dos golpes não entra)">${all.map((x, k) => {
      const tie = all.some((y, j) => j !== k && y.spe === x.spe);
      return `<span class="ao-it ao-${x.sd === 'A' ? 'me' : 'op'}${tie ? ' ao-tie' : ''}${x.ko ? ' ao-ko' : ''}${x.hyp ? ' ao-hyp' : ''}" title="${k + 1}º: ${String(x.name).replace(/"/g, '&quot;')} (${who(x.sd)})${x.hyp ? (x.hyp === 'sw' ? ' — se entrar' : ' — possibilidade (Mega / Speed do golpe escolhido)') : ''}${tie ? ' — Speed tie' : ''}">${pkIcon(x.ico, 'ao-ico')}${battleShowSpeedNum ? `<span class="ao-n">${x.spe}</span>` : ''}</span>`; }).join('')}</div>`;
  } catch(e){ return ''; }
}
function dblExtraHtml(side, slot){
  const S = dS(side), idx = S.active[slot], o = dOpp(side), pk = D.ui.pick;
  const ch = (battle.dd && battle.dd[side][slot]) || battle.dp[side][slot], conf = !!battle.dp[side][slot];
  if(S.hp[idx] <= 0) return '';
  if(false && pk && pk.sd === side && pk.slot === slot){   // (Beta 74: a escolha de alvo é sempre na grade — dTargetGridHtml)
    const opts = [];
    // Ordem dos botões = posição na tela: o lado de cima (B) é espelhado (slot 2 à esquerda, slot 1 à direita)
    dActives(o).slice().sort((a, b) => o === 'B' ? b.slot - a.slot : a.slot - b.slot).forEach(f => opts.push({ tsd: o, slot: f.slot, idx: f.idx, ally: false }));
    dActives(side).filter(x => x.idx !== idx).forEach(x => opts.push({ tsd: side, slot: x.slot, idx: x.idx, ally: true }));
    const _pm = pk.kind === 'move' ? getBattleMoveByKey(dP(idx), pk.key) : null, _isSpr = !!(_pm && dMoveKind(_pm, false) === 'spread');
    const _foesN = dActives(o).length;
    const dmgTxt = t => {
      try {
        if(!_pm || !_pm.detail) return '';
        const _ill = !t.ally && illusionShownPrep(t.idx), p0 = dP(idx), tp = _ill || megaPendPrepIdx(t.tsd, t.idx) || dP(t.idx); let mv = _pm;   // Illusion: contra o imitado · v1.1.2: Mega marcada do alvo
        if(_isSpr && _foesN > 1 && p0.sprMap && p0.sprMap[_pm.moveKey]) mv = Object.assign({}, p0.sprMap[_pm.moveKey], { moveKey: _pm.moveKey, moveName: _pm.moveName });
        if(!tp || !tp.hpMax) return '';
        if(t.ally && normKey(baseMoveNameFromKey(mv.moveKey || '')) === 'pollen puff') return pollenAllyShort(t.tsd, t.idx);   // Beta 146
        const r = withDefMega(t.tsd, _ill ? null : t.idx, () => battleDamageSpread(p0, tp, mv, dStg(side, idx), dStg(t.tsd, t.idx), moveOverrideBP(side, mv.moveKey), getStatusOf(side, idx), side));
        return `${Math.floor(r.min / tp.hpMax * 100)}% – ${Math.floor(r.max / tp.hpMax * 100)}%`;
      } catch(e){ return ''; }
    };
    return `<div class="battle-actions-group"><div class="battle-actions-label">${monoIcon('target')}</div><div class="battle-actions-grid">${opts.map(t => {
      const pp = dP(t.idx), h = dS(t.tsd).hp[t.idx], pct = pp.hpMax > 0 && h > 0 ? Math.max(1, Math.floor(h / pp.hpMax * 100)) : 0;
      const sel = !!(ch && ch.tgt && ch.tgt.sd === t.tsd && ch.tgt.slot === t.slot);
      return `<button type="button" class="battle-action-btn${sel ? ' selected' : ''}" data-dbl-tgt="1" data-tsd="${t.tsd}" data-tslot="${t.slot}" style="border-color:${t.ally ? 'var(--mint)' : 'var(--coral)'};${sel ? 'background:rgba(111,227,180,0.15);box-shadow:0 0 0 1px var(--mint) inset;' : ''}"><div class="battle-action-title">${pp.name}</div><div class="battle-action-sub">${h}/${pp.hpMax} ${pct}%</div>${(() => { const d = dmgTxt(t); return d ? `<div class="battle-action-sub">${d}</div>` : ''; })()}</button>`;
    }).join('')}</div></div>`;
  }
  if(conf) return '';   // confirmado: já aparece no bloco do lugar dos golpes
  if(ch && ch.type !== 'switch'){
    // Beta 93: sem o texto "Atinge todos os alvos · prévia: ..." (pedido do usuário)
  }
  return '';
}
// ===== Beta 73: escolha de alvo no Doubles. Duplo clique no golpe (ou Confirmar) => a grade dos 4 golpes vira os 4 lugares do
//  campo: em cima os adversários (como aparecem na tela), embaixo o meu lado. Escolhendo para o meu slot 1, o aliado fica embaixo à
//  ESQUERDA (e eu à direita); para o slot 2, o aliado fica embaixo à DIREITA (e eu à esquerda). Tocar num alvo válido confirma.
//  Golpe sem escolha de alvo (spread, em si mesmo, no aliado) confirma direto. "Voltar" volta aos golpes.
// Beta 104: cada Pokémon tem a SUA grade de alvos (D.ui.tgtModes['A0'], ['A1']...) — abrir a de um não fecha a do outro.
function dTgtModeGet(sd, slot){ const m = D.ui.tgtModes && D.ui.tgtModes[sd + slot]; if(m) return m; const t = D.ui.tgtMode; return (t && t.sd === sd && t.slot === slot) ? t : null; }
function dTgtModeOn(sd, slot){ return !!dTgtModeGet(sd, slot); }
function dTgtModeSet(sd, slot, v){ if(!D.ui.tgtModes) D.ui.tgtModes = {}; if(v) D.ui.tgtModes[sd + slot] = v; else delete D.ui.tgtModes[sd + slot];
  const t = D.ui.tgtMode; if(!v && t && t.sd === sd && t.slot === slot) D.ui.tgtMode = null; }
// Beta 102 — Range no seletor de alvos (Doubles). Todo golpe abre a grade. Range de escolha (Normal, long-range, One Other, One Ally,
//  Self/Ally): o jogador escolhe 1 entre os permitidos; a seta fica no escolhido. Range de área (Self, Many Others, All Others, All,
//  Your Party, All Allies, Your Side, Other Side, Both Sides, One Random, Varies): a seta aparece em TODOS os afetados e o jogador só
//  confirma (One Random: os dois oponentes; Varies: só o usuário). Golpe sem Range na planilha: classificação antiga.
const RANGE_ROLES = { normal:['foe','ally'], long:['foe','ally'], other:['foe'], ally:['ally'], selfally:['self','ally'], self:['self'], varies:['self'],
  party:['self','ally'], allies:['ally'], foes:['foe'], adj:['foe','ally'], all:['foe','self','ally'], field:['foe','self','ally'], foeside:['foe'], myside:['self','ally'], random:['foe'] };
const RANGE_PICK = new Set(['normal','long','other','ally','selfally']);
function dTgtRule(sd, m, isStatus){
  let rg = moveRangeOf(m, isStatus);
  if(!isStatus && m && (m.counterKind || m.isStruggle)) rg = m.isStruggle ? 'random' : 'varies';
  if(isStatus && rg === 'self' && statusTargetsFoe(normKey(m.Name), m)) rg = 'normal';   // dado conflitante (ex.: Screech): segue o efeito
  if(!rg){ const k = dMoveKind(m, isStatus); rg = k === 'spread' ? (DBL_ALL_ADJ.has(normKey(baseMoveNameFromKey(m.moveKey || ''))) ? 'adj' : 'foes') : k === 'self' ? 'self' : k === 'ally' ? 'ally' : 'normal'; }
  const roles = RANGE_ROLES[rg] || RANGE_ROLES.normal;
  return { rg, pick: RANGE_PICK.has(rg), has: t => roles.includes(t.self ? 'self' : t.tsd === sd ? 'ally' : 'foe') };
}
function dTgtCellsOf(sd, slot){   // os 4 lugares (vivos), na ordem da tela
  const S = dS(sd), o = dOpp(sd), idx = S.active[slot];
  const foeAt = k => { const i = dS(o).active[k]; return i != null && dAlive(o, i) ? { tsd: o, slot: k, idx: i } : { tsd: o, slot: k, idx: null }; };
  const top = o === 'B' ? [foeAt(1), foeAt(0)] : [foeAt(0), foeAt(1)];   // como na tela (regra 6)
  const allySlot = 1 - slot, aIdx = S.active[allySlot];
  const ally = { tsd: sd, slot: allySlot, idx: aIdx != null && dAlive(sd, aIdx) ? aIdx : null, ally: true }, self = { tsd: sd, slot, idx, self: true };
  return { top, bottom: slot === 0 ? [self, ally] : [ally, self] };   // igual à tela: slot 1 à esquerda, slot 2 à direita
}
const TGT_ARROW_SVG = '<svg class="dbl-tgt-arw" viewBox="0 0 64 72" aria-hidden="true"><defs><linearGradient id="tgtArwG" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff35f"/><stop offset=".45" stop-color="#eeed4d"/><stop offset="1" stop-color="#e2d647"/></linearGradient></defs><path d="M0 0L64 36L0 72V48L22 36L0 24Z" fill="url(#tgtArwG)"/></svg>';   // Beta 103: formato da foto
// v1.2.0: golpe de área com mais de um alvo em campo = a versão spread (dano x0,75), a mesma conta do turno. p = quem usa (lado sd), m = o golpe
function dSpreadMove(p, m, sd){
  if(!m || !m.detail || !p.sprMap || !p.sprMap[m.moveKey] || dMoveKind(m, false) !== 'spread') return m;
  const n = dActives(dOpp(sd)).length + (DBL_ALL_ADJ.has(normKey(baseMoveNameFromKey(m.moveKey))) || moveRangeOf(m, false) === 'adj' ? dActives(sd).length - 1 : 0);
  return n > 1 ? Object.assign({}, p.sprMap[m.moveKey], { moveKey: m.moveKey, moveName: m.moveName }) : m;
}
function dTargetGridHtml(sd, slot){
  const S = dS(sd), idx = S.active[slot], dd = battle.dd && battle.dd[sd][slot];
  if(idx == null || !dd) return '';
  const isSt = dd.type !== 'move', m = !isSt ? getBattleMoveByKey(dP(idx), dd.key) : dStatusMove(dd.key);
  const rule = dTgtRule(sd, m, isSt), { top, bottom } = dTgtCellsOf(sd, slot);
  const dmg = t => {
    try {
      if(!m || !m.detail || t.idx == null || (m.counterKind && t.tsd === sd)) return '';
      const _ill = t.tsd !== sd && illusionShownPrep(t.idx), p0 = megaPendPrepIdx(sd, idx) || dP(idx), tp = _ill || megaPendPrepIdx(t.tsd, t.idx) || dP(t.idx);   // v1.1.2: Mega marcada do alvo
      if(t.tsd === sd && t.idx !== idx && normKey(baseMoveNameFromKey(m.moveKey || '')) === 'pollen puff') return pollenAllyShort(sd, t.idx);   // Beta 146
      const mv = dSpreadMove(p0, getBattleMoveByKey(p0, m.moveKey) || m, sd), r = withDefMega(t.tsd, _ill ? null : t.idx, () => battleDamageSpread(p0, tp, mv, dStg(sd, idx), dStg(t.tsd, t.idx), moveOverrideBP(sd, m.moveKey), getStatusOf(sd, idx), sd));
      if(r.none) return '';
      return `${Math.floor(r.min / tp.hpMax * 100)}% – ${Math.floor(r.max / tp.hpMax * 100)}%`;
    } catch(e){ return ''; }
  };
  const cell = t => {
    if(t.idx == null) return `<div class="dbl-tgt-cell empty"></div>`;
    const pp = dP(t.idx), h = dS(t.tsd).hp[t.idx], pct = pp.hpMax > 0 && h > 0 ? Math.max(1, Math.floor(h / pp.hpMax * 100)) : 0;
    const ok = rule.has(t);
    const d = t.self ? '' : dmg(t);
    const sel = ok && dd.tgt && dd.tgt.sd === t.tsd && dd.tgt.slot === t.slot;
    const hit = ok && (rule.pick ? sel : true);   // seta: no escolhido, ou em todos os afetados
    return `<button type="button" class="dbl-tgt-cell${t.tsd !== sd ? ' foe' : ' mine'}${ok ? '' : ' off'}${hit ? ' hit' : ''}" ${ok ? `data-tgt-cell="1" data-osd="${sd}" data-oslot="${slot}" data-tsd="${t.tsd}" data-tslot="${t.slot}"` : 'disabled'}>${hit ? TGT_ARROW_SVG : ''}
      <div class="dbl-tgt-name"><span class="tgt-c">${pkIcon(iconNameOf(pp), 'sm')}<span>${pp.name}</span></span><span class="tgt-m">${nameMarks(pp)}</span></div><div class="dbl-tgt-hp bench-hp-sub">${benchHpHtml(pct)}</div>${d && (ok || m.counterKind) ? `<div class="dbl-tgt-dmg">${d}</div>` : ''}</button>`;
  };
  return `<div class="dbl-tgt-wrap"><div class="dbl-tgt-top"><div class="dbl-tgt-head" style="visibility:hidden" aria-hidden="true">${monoIcon('target')}</div></div><div class="dbl-tgt-grid">${top.map(cell).join('')}${bottom.map(cell).join('')}</div></div>`;
}
// Toque no alvo: seleciona (prévia de dano). Toque duplo no mesmo alvo — ou o botão Confirmar — confirma a ação.
// Ação já confirmada: no lugar da grade de golpes mostra o que foi escolhido + "Confirmado · n/m — toque para alterar"
// Beta 89 (Doubles): golpe de status escolhido => o bloco de dano estimado continua no lugar (mesmo tamanho), com a descrição do golpe
function statusPreviewBoxHtml(m){
  const d = m ? (statusMoveDescription(m) || '') : '';
  return `<div class="battle-preview-box st-prev"><div><b>${m ? m.Name : ''}</b></div><div class="st-prev-desc">${d || '—'}</div></div>`;
}
function dConfirmedBlockHtml(sd, slot){
  const ch = battle.dp[sd][slot]; if(!ch) return '';
  const S = dS(sd), idx = S.active[slot], cnt = dChosenCount();
  let what = '';
  if(ch.type === 'switch') what = `Troca ${monoIcon('arrowRight')} <b>${dP(ch.idx) ? dP(ch.idx).name : ''}</b>`;
  else {
    const m = ch.type === 'move' ? getBattleMoveByKey(dP(idx), ch.key) : dStatusMove(ch.key), mn = m ? (m.moveName || m.Name) : ch.key;
    const ti = ch.tgt ? dS(ch.tgt.sd).active[ch.tgt.slot] : null, spr = ch.type === 'move' && m && dMoveKind(m, false) === 'spread';
    what = `<b>${mn}</b>${spr ? ` ${monoIcon('arrowRight')} todos os alvos` : (ti != null ? ` ${monoIcon('arrowRight')} <b>${dP(ti).name}</b>` : '')}`;
  }
  // Beta 96: Cancelar de volta no bloco dos golpes (como antes da Beta 89) — o do lugar do Confirmar continua; os dois fazem o mesmo
  // Beta 111: com o turno já sendo executado (animação), os dois Cancelar somem (o espaço fica: nada se mexe)
  return `<div class="dbl-confirmed"><div class="dbl-confirmed-what">${what}</div><button class="primary battle-lutar-inline dbl-cancel" data-battle-lutar="1" data-dbl-lutar="${sd}"${presActive() ? ' disabled style="visibility:hidden"' : ''} title="Confirmado (${cnt.have}/${cnt.need}) — cancelar para alterar">${monoIcon('x')} Cancelar</button></div>`;
}
function dTgtCellPick(sd, slot, tsd, tslot){
  const dd = battle.dd && battle.dd[sd][slot]; if(!dd) return;
  { const _tm = dTgtModeGet(sd, slot); if(_tm && _tm.t && Date.now() - _tm.t < 450) return; }   // Beta 76: o 2º toque do duplo clique no golpe não cai na grade
  if(dd.free){   // Beta 102: golpe de área — não há escolha; toque duplo em qualquer afetado confirma
    const now = Date.now(), k = sd + slot + ':area';
    if(lastTgtClick && lastTgtClick.key === k && now - lastTgtClick.t < 600){ lastTgtClick = null; dTgtModeSet(sd, slot, null); dConfirmSlot(sd, slot); return; }
    lastTgtClick = { key: k, t: now }; return;
  }
  const now = Date.now(), k = sd + slot + ':' + tsd + tslot, same = !!(dd.tgt && dd.tgt.sd === tsd && dd.tgt.slot === tslot);
  dd.tgt = { sd: tsd, slot: tslot };
  if(same && lastTgtClick && lastTgtClick.key === k && now - lastTgtClick.t < 600){ lastTgtClick = null; dTgtModeSet(sd, slot, null); dConfirmSlot(sd, slot); return; }
  lastTgtClick = { key: k, t: now };
  renderBattle();
}
/* SLOTS (Doubles) — índices 0/1 no código:
   • Player (vs CPU), card de baixo: ESQUERDA = slot 1 (índice 0) · DIREITA = slot 2 (índice 1).
   • CPU / outro player (dois cards de cima): DIREITA = slot 1 (índice 0) · ESQUERDA = slot 2 (índice 1)
     (espelhado via CSS `.dbl-cpu .dbl-slot[data-dbl-slot]` no desktop). */
// v1.1.4: tira dos cards os blocos do Pokémon em campo (marcados com <!--FLD:lado:slot-->) para o bloco do campo de batalha
function fieldSplit(html){
  const slots = {};
  const out = html.replace(/<!--FLD:([AB]):(\d)-->([\s\S]*?)<!--\/FLD-->/g, (m, sd, sl, inner) => { slots[Number(sl)] = inner; return ''; });
  return { html: out, slots };
}
// v1.1.13: Doubles — card único: um card por vez (sem deslizar). Troca sozinho depois da ação (dblScrollReq) e ao tocar no sprite.
//  Os dois cards continuam montados no mesmo lugar (um por cima do outro, o outro invisível): o espaço é o do maior, nada se mexe.
function dPivotSlot(sd){ const w = battle && battle.await; return w && w.kind === 'pivot' && w.sd === sd ? w.slot : null; }
function battleSideBlockHtml(side){
  if(!battle || battle.format !== 'doubles') return battleSideCardHtml(side);
  if(dblScrollReq && dblScrollReq.sd === side && !presActive() && !(dblScrollReq.slot === 'first' && !(battle.turn > dblScrollReq.turn))){ const q = dblScrollReq; dblScrollReq = null; let sl = q.slot;
    if(sl === 'first'){ sl = [0, 1].find(k => { try { return dNeedsInput(side, k); } catch(e){ return false; } }); if(sl == null) sl = 0; }
    dblShow[side] = sl; }
  if(!presActive() && dHuman(side) && __dblTurnSeen[side] !== battle.turn && !(battle.need && battle.need[side] && battle.need[side].length)){ __dblTurnSeen[side] = battle.turn;   // v1.1.17: começo de cada turno = o Pokémon do 1º slot (se ele precisar escolher)
    const _f = [0, 1].find(k => { try { return dNeedsInput(side, k); } catch(e){ return false; } }); dblShow[side] = _f == null ? 0 : _f; }
  // substituição (nocaute / U-turn): o card de quem precisa ser substituído aparece sozinho (uma vez por pedido; o toque no sprite continua valendo)
  const _nd = !presActive() && battle.need && battle.need[side] && battle.need[side].length ? battle.need[side] : null;
  if(_nd){ const nk = battle.turn + ':' + _nd.join(','); if(__dblNeedKey[side] !== nk) __dblNeedKey[side] = nk; dblShow[side] = _nd[0]; }   // v1.1.15: seleção unificada · v1.1.20: um card só — o da substituição (o outro slot não aparece até a troca terminar)
  { const _aw = !presActive() ? dPivotSlot(side) : null; if(_aw != null) dblShow[side] = _aw; }   // v1.1.23: U-turn / Revival Blessing — também uma tela só
  if(side === 'B' && battle.mode === 'pvc' && cpuShowMoves != null) dblShow.B = cpuShowMoves;
  let cur = dblShow[side] === 1 ? 1 : 0; const act = battle.sides[side].active || [];
  if(act[cur] == null && act[1 - cur] != null) cur = 1 - cur;
  return `<div class="dbl-row dbl-one" id="dblRow${side}">${[0, 1].map(slot => `<div class="dbl-slot${slot === cur ? ' is-cur' : ''}" data-dbl-slot="${slot}">${battleSideCardHtml(side, slot)}</div>`).join('')}</div>`;
}
function fieldSlotShown(side, slot){   // v1.1.13: o Pokémon cujo card (golpes) está à mostra — contorno no sprite e no nome
  if(!battle || presActive() || __pvLogHold || performance.now() < __hpAnimUntil) return false;   // v1.1.15: durante a animação do turno, sem contorno · v1.1.22: só volta depois de TODAS (turno, barras de HP e o log no lugar dos golpes)
  if(side === 'B' && battle.mode === 'pvc') return cpuShowMoves === slot;
  if(battle.format !== 'doubles') return false;
  let cur = dblShow[side] === 1 ? 1 : 0; const act = battle.sides[side].active || []; if(act[cur] == null && act[1 - cur] != null) cur = 1 - cur;
  return cur === slot;
}
function dblSyncBar(row){
  const bar = row && row.nextElementSibling; if(!bar || !bar.classList.contains('dbl-bar')) return;
  const th = bar.firstElementChild, sw = row.scrollWidth, cw = row.clientWidth, max = sw - cw, w = sw ? cw / sw : 1;
  th.style.width = (w * 100) + '%'; th.style.left = (max > 0 ? (row.scrollLeft / max) * (1 - w) * 100 : 0) + '%';
}
function dblSyncAllBars(){ document.querySelectorAll('.dbl-row').forEach(dblSyncBar); }
(function dblBarEvents(){
  document.addEventListener('scroll', e => { const t = e.target; if(t && t.classList && t.classList.contains('dbl-row')) dblSyncBar(t); }, true);
  window.addEventListener('resize', dblSyncAllBars);
  let drag = null;
  const move = e => {
    if(!drag) return;
    const r = drag.bar.getBoundingClientRect(), f = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
    drag.row.scrollLeft = f * (drag.row.scrollWidth - drag.row.clientWidth);
  };
  document.addEventListener('pointerdown', e => {
    const bar = e.target.closest && e.target.closest('.dbl-bar'); if(!bar) return;
    drag = { bar, row: bar.previousElementSibling }; drag.row.style.scrollSnapType = 'none';
    try { bar.setPointerCapture(e.pointerId); } catch(_) {}
    move(e);
  });
  document.addEventListener('pointermove', move);
  const end = () => {
    if(!drag) return;
    const row = drag.row, slots = row.querySelectorAll('.dbl-slot'); let best = 0, bd = Infinity;
    slots.forEach((el, i) => { const d = Math.abs(el.offsetLeft - row.scrollLeft); if(d < bd){ bd = d; best = i; } });
    row.style.scrollSnapType = ''; row.scrollTo({ left: slots[best] ? slots[best].offsetLeft : 0, behavior: 'smooth' }); drag = null;
  };
  document.addEventListener('pointerup', end); document.addEventListener('pointercancel', end);
})();

/* ---------- ações (mesmos botões do Singles) ---------- */
function dPickAction(sd, slot, type, value){
  const b = battle, S = dS(sd), idx = S.active[slot];
  dTgtModeSet(sd, slot, null);
  if(idx == null) return false;
  if(!b.dd) b.dd = { A: [null, null], B: [null, null] };
  const prev = b.dd[sd][slot] || b.dp[sd][slot];
  const clearPick = () => { if(D.ui.pick && D.ui.pick.sd === sd && D.ui.pick.slot === slot) D.ui.pick = null; };
  if(type === 'switch'){
    if(switchLockText(sd, idx)) return false;   // preso por Arena Trap ou Ingrain
    const to = Number(value), other = b.dp[sd][1 - slot] || b.dd[sd][1 - slot];
    if(other && other.type === 'switch' && other.idx === to) return false;
    b.dd[sd][slot] = { type: 'switch', idx: to, tgt: null }; b.dp[sd][slot] = null; clearPick(); return true;
  }
  const kind = type, key = value;
  const m = kind === 'move' ? getBattleMoveByKey(dP(idx), key) : dStatusMove(key); if(!m) return false;
  const mk = dMoveKind(m, kind === 'status-move'), o = dOpp(sd);
  const foes = dActives(o), ally = dActives(sd).filter(x => x.idx !== idx);
  // Beta 102: TODO golpe abre o seletor de alvos (como no Champions). Range de área: free = sem escolha, só confirmar
  //  (o tgt guardado é o de antes: aliado p/ One Ally, um oponente p/ a prévia do spread, nenhum p/ os outros).
  const rule = dTgtRule(sd, m, kind === 'status-move'), { top, bottom } = dTgtCellsOf(sd, slot);
  const okCells = top.concat(bottom).filter(t => t.idx != null && rule.has(t)), okT = t => !!t && okCells.some(c => c.tsd === t.sd && c.slot === t.slot);
  const same = prev && prev.type === kind && prev.key === key;
  if(rule.pick){
    let tgt = same && okT(prev.tgt) ? prev.tgt : null;
    if(!tgt && rule.rg === 'selfally') tgt = { sd, slot };   // Self/Ally: começa no próprio usuário
    if(!tgt){ const at = dAutoTgt(sd, slot); if(okT(at)) tgt = at; }
    if(!tgt && okCells[0]) tgt = { sd: okCells[0].tsd, slot: okCells[0].slot };
    b.dd[sd][slot] = { type: kind, key, tgt, need: true, free: !tgt }; b.dp[sd][slot] = null;
  } else {
    const tgt = mk === 'ally' ? (ally[0] ? { sd, slot: ally[0].slot } : null) : mk === 'spread' ? dAutoTgt(sd, slot) : null;
    b.dd[sd][slot] = { type: kind, key, tgt, need: true, free: true }; b.dp[sd][slot] = null;
  }
  D.ui.pick = { sd, slot, kind, key }; return 'pick';
}
// Beta 75 — alvo pré-selecionado ao escolher um golpe de alvo único: o alvo que este Pokémon usou no turno anterior
//  (se ainda houver alguém vivo nesse lugar); no primeiro turno dele, o adversário da FRENTE (mesma coluna na tela).
function dFrontFoeSlot(sd, slot){ return dOpp(sd) === 'B' ? 1 - slot : slot; }
function dAutoTgt(sd, slot){
  const o = dOpp(sd), S = dS(sd), idx = S.active[slot], L = battle.lastTgt && battle.lastTgt[sd] && battle.lastTgt[sd][slot];
  const alive = t => { if(!t) return false; const i = dS(t.sd).active[t.slot]; return i != null && dAlive(t.sd, i) && !(t.sd === sd && t.slot === slot); };
  if(L && L.idx === idx && alive(L.tgt)) return { sd: L.tgt.sd, slot: L.tgt.slot };
  const f = { sd: o, slot: dFrontFoeSlot(sd, slot) }; if(alive(f)) return f;
  const g = { sd: o, slot: 1 - f.slot }; return alive(g) ? g : null;
}
// Clique no alvo: só seleciona (mostra o dano estimado). Duplo clique no mesmo alvo confirma a ação deste Pokémon.
function dPickTarget(tsd, tslot){
  const p = D.ui.pick; if(!p) return;
  const now = Date.now(), k = p.sd + p.slot + ':' + tsd + tslot;
  const dd = battle.dd[p.sd][p.slot];
  const same = !!(dd && dd.tgt && dd.tgt.sd === tsd && dd.tgt.slot === tslot);
  if(same && lastTgtClick && lastTgtClick.key === k && now - lastTgtClick.t < 600){ lastTgtClick = null; dConfirmSlot(p.sd, p.slot); return; }
  lastTgtClick = { key: k, t: now };
  let _need = true;
  if(p.kind === 'move'){ const _pm = getBattleMoveByKey(dP(dS(p.sd).active[p.slot]), p.key); if(_pm && dMoveKind(_pm, false) === 'spread') _need = false; }
  { const _o = battle.dd[p.sd][p.slot]; if(_o && _o.free){ renderBattle(); return; } }   // Beta 102: área — sem escolha
  battle.dd[p.sd][p.slot] = { type: p.kind, key: p.key, tgt: { sd: tsd, slot: tslot }, need: _need };
  battle.dp[p.sd][p.slot] = null;
  renderBattle();
}
// Confirma a ação de UM Pokémon. Quando o último Pokémon humano confirma, o turno roda.
function dConfirmSlot(sd, slot){
  const b = battle; if(!b || b.finished || b.need || b.await) return;
  const idx = dS(sd).active[slot]; if(idx == null) return;
  const dd = b.dd && b.dd[sd][slot];
  if(!dd){ if(!dNeedsInput(sd, slot) && dCanFight()) dRunTurn(); return; }
  if(dd.need && !dd.tgt && !dd.free) return;
  const _dpBefore = JSON.parse(JSON.stringify(b.dp)), _mpBefore = b.megaPend ? JSON.parse(JSON.stringify(b.megaPend)) : null;
  b.dp[sd][slot] = dd; b.dd[sd][slot] = null; __dpStack.push({ sd, slot, turn: b.turn });   // v1.1.15: Undo cancela a última ação confirmada
  if(dd.tgt && dd.type !== 'switch'){ if(!b.lastTgt) b.lastTgt = { A: [null, null], B: [null, null] }; b.lastTgt[sd][slot] = { idx, tgt: { sd: dd.tgt.sd, slot: dd.tgt.slot } }; }
  if(D.ui.pick && D.ui.pick.sd === sd && D.ui.pick.slot === slot) D.ui.pick = null;
  if(dCanFight()){
    // Undo depois do turno: volta para antes desta (última) confirmação — as ações já confirmadas continuam marcadas
    if(b.history && b.historyIdx === b.history.length - 1 && b.history[b.historyIdx]){
      try { const o = JSON.parse(b.history[b.historyIdx]); o.dp = _dpBefore; o.dd = { A: [null, null], B: [null, null] }; if(_mpBefore) o.megaPend = _mpBefore; b.history[b.historyIdx] = JSON.stringify(o); } catch(e){}
    }
    dblScrollReq = { sd, slot: 'first', turn: b.turn };   // v1.1.13: card único — depois do turno, o 1º Pokémon que precisa escolher
    dRunTurn(); return;
  }
  // Ação decidida: desliza automaticamente para o outro Pokémon do mesmo lado que ainda precisa escolher (celular).
  const other = 1 - slot;
  if(dNeedsInput(sd, other) && !b.dp[sd][other]) dblScrollReq = { sd, slot: other };
  renderBattle();
}
function dLutarClick(sd, slot){
  const b = battle; if(!b) return;
  if(b.dp[sd][slot]){ b.dd[sd][slot] = b.dp[sd][slot]; b.dp[sd][slot] = null; renderBattle(); return; }
  { const dd = b.dd && b.dd[sd][slot];
    if(dd && dd.need && dd.type !== 'switch'){
      if(dTgtModeOn(sd, slot)){ if(!dd.tgt && !dd.free) return; dTgtModeSet(sd, slot, null); }   // na grade: Confirmar com alvo escolhido confirma
      else { dTgtModeSet(sd, slot, { sd, slot, t: Date.now() }); D.ui.pick = null; renderBattle(); return; }   // abre a grade de alvos (com o alvo pré-selecionado marcado)
    } }
  dConfirmSlot(sd, slot);
}
// v1.1.15: Doubles — dois lugares vagos ao mesmo tempo (seleção unificada: escolhe o Pokémon e depois o slot)
function dRepTwo(side){ return !!(battle && battle.format === 'doubles' && battle.need && battle.need[side] && battle.need[side].length >= 2 && !(battle.await && battle.await.kind === 'pivot')); }
// v1.1.15: Doubles — o último Pokémon que confirmou a ação neste turno (o Undo cancela essa ação e volta ao card dele)
function dPickedSlot(){
  const b = battle; if(!b || b.format !== 'doubles' || b.finished || b.need || b.await || !b.dp || presActive()) return null;
  for(let k = __dpStack.length - 1; k >= 0; k--){ const q = __dpStack[k]; if(q.turn === b.turn && b.dp[q.sd] && b.dp[q.sd][q.slot]) return q; }
  for(const sd of ['A','B']) for(const slot of [0, 1]) if(dHuman(sd) && b.dp[sd] && b.dp[sd][slot]) return { sd, slot };
  return null;
}
function dUndoPick(){ const q = dPickedSlot(); if(!q) return false; const b = battle;
  b.dd[q.sd][q.slot] = b.dp[q.sd][q.slot]; b.dp[q.sd][q.slot] = null; __dpStack = __dpStack.filter(x => !(x.sd === q.sd && x.slot === q.slot));
  if(!(q.sd === 'B' && b.mode === 'pvc')) dblShow[q.sd] = q.slot; dblScrollReq = null; renderBattle(); return true; }
// ===== v1.1.22 — MODO AUTOMÁTICO (⚙️ Geral): uma CPU assume o lado do player (com 2 players, uma opção para cada).
//  Usa a MESMA lógica da CPU (nível escolhido no menu) e age pelos mesmos caminhos dos botões. Espera todas as animações. Depois de um
//  Undo (há Redo disponível) ele para, para dar para jogar à mão; volta quando a próxima ação é feita. Vale por aba de batalha.
const autoPlay = {};
let __autoIdle = 0, __autoRun = false;
function autoPlayKey(){ return String((typeof BT !== 'undefined' && BT.view) || 'x'); }
// v1.1.26: o robô está na tela desde o começo de toda batalha, dormindo (pausado); um toque acorda. Nas Opções dá para tirar (OFF).
function autoSt(){ const k = autoPlayKey(); return autoPlay[k] || (autoPlay[k] = { A: true, B: true, paused: true, def: true, first: true }); }
function autoLbl(sd){ return autoPlayOn(sd) ? (autoSt().paused ? 'PAUSADO' : 'ON') : 'OFF'; }
function autoPlayOn(sd){ const a = autoSt(); return !!(a && a[sd]) && !(sd === 'B' && battle && battle.mode === 'pvc'); }
function autoPlaySet(sd){ const a = autoSt(); if(a.def){ a.def = false; a.A = a.B = false; } a[sd] = !a[sd]; a.paused = false; if(a[sd]) a.first = true; __autoIdle = 0; renderBattle(); }
// v1.1.23: tempo de decisão (⚙️) e, na tela, Pausar / Parar (só ícones, na borda esquerda do campo). Ao ligar, a 1ª ação espera um pouco mais.
const AUTO_SPDS = [1, 2, 3, 5]; let autoSpd = (() => { try { const v = Number(localStorage.getItem('pd_autoSpd')); return AUTO_SPDS.includes(v) ? v : 2; } catch(e){ return 2; } })();
const AUTO_START_MS = 1500;
function autoSpdNext(){ autoSpd = AUTO_SPDS[(AUTO_SPDS.indexOf(autoSpd) + 1) % AUTO_SPDS.length]; try { localStorage.setItem('pd_autoSpd', String(autoSpd)); } catch(e){} renderBattle(); }
function gearDockHtml(){ return `<button type="button" class="gear-dock${gearPopOpen ? ' on' : ''}" data-gear title="Opções (arraste para mudar de lugar)" aria-label="Opções">${monoIcon('gear')}</button>`; }   // v1.1.27: Opções no lugar do robô; o robô fica à esquerda dele
function autoCtlHtml(){ if(!battle || !(autoPlayOn('A') || autoPlayOn('B'))) return ''; const p = !!autoSt().paused, t = p ? 'Modo automático pausado — toque para continuar' : 'Modo automático jogando — toque para pausar';
  return `<div class="auto-ctl"><button type="button" class="${p ? 'is-stop' : 'is-run'}" data-auto-ctl="pause" title="${t}" aria-label="${t}">${monoIcon(p ? 'robotOff' : 'robot')}</button></div>`; }   // v1.1.25: fica na tela enquanto o modo estiver ligado; desligar é só nas Opções
// v1.1.24: depois de voltar turnos (Undo), a máquina joga de novo a partir dali — um turno novo, com novos sorteios (⚙️ Geral). Desligado: espera a próxima ação à mão / Redo.
let autoUndoNew = (() => { try { return localStorage.getItem('pd_autoUndoNew') === '1'; } catch(e){ return false; } })(), __autoKey = '';
function autoBehind(){ const b = battle; return !battlePreview && !!(b._atChoice || b.historyIdx < b.history.length - 1 || (b.format === 'doubles' && dRedoTurnOk()) || (b._redoCP && !b.pausedTurn && b._redoCP.hIdx === b.historyIdx)); }
function autoFresh(){ const b = battle; b.rngSeed = Math.floor(Math.random() * 0xFFFFFFFF) >>> 0; b.rngCounter = 0; b._autoT = null;   // outros sorteios e outra decisão
  ['A', 'B'].filter(sd => dHuman(sd) && autoPlayOn(sd)).forEach(sd => { if(b.format === 'doubles'){ if(b.dp) b.dp[sd] = [null, null]; if(b.dd) b.dd[sd] = [null, null]; } else b.pendingAction[sd] = null; }); }
// v1.1.28: Undo com o robô jogando: ele PAUSA (o ícone mostra) e um toque o faz jogar dali; sozinho, só volta com a próxima ação à mão ou o Redo até o fim.
function autoUndoPause(){ if(!battle) return; const a = autoSt(); if(a.paused || autoUndoNew || !(autoPlayOn('A') || autoPlayOn('B'))) return; a.paused = true; a.undoP = true; a.wake = false; }
// v1.1.29: robô jogando e nada à frente para refazer: a seta da direita (Redo) acelera a decisão dele — joga já, sem esperar o resto do tempo.
function autoCanNow(){ return !!(battle && !battle.finished && (autoPlayOn('A') || autoPlayOn('B')) && !autoSt().paused && !presActive() && !battleCanRedo()); }
function autoNow(){ if(!autoCanNow()) return false; autoSt().wake = true; return true; }
function redoBtnAttrs(){ const n = !battleCanRedo() && autoCanNow(); return `data-float-undo="redo" ${n || battleCanRedo() ? '' : 'disabled'} title="${n ? 'Robô: jogar agora, sem esperar o tempo de decisão' : 'Redo (avançar turno)'}" aria-label="${n ? 'Robô: jogar agora' : 'Redo'}"`; }
function autoStateKey(){ const b = battle; return JSON.stringify([autoPlayKey(), b.turn, b.historyIdx, battlePreview && battlePreview.stage, b.need, b.await && [b.await.kind, b.await.sd, b.await.slot], b.awaitingReplacement]); }
function autoCtl(k){ const a = autoSt(); __autoIdle = 0; a.def = false;
  a.paused = !a.paused; a.undoP = false; a.first = false; a.wake = false;   // v1.1.25: só as decisões param; a animação do turno continua · v1.1.29: tocar para ativar liga o tempo de decisão (⚙️) e, no fim dele, o robô joga — também depois de um Undo
  renderBattle(); }
function autoLogic(fn){   // 2 players: a batalha não tem nível de CPU — vale o último escolhido no menu
  const had = battle.cpuLogic, b = battle; if(!had) b.cpuLogic = battleSetup.cpuLogic || 'hard';
  try { return fn(); } finally { b.cpuLogic = had; }
}
function autoReplacePick(sd){
  if(reviveAwait(sd)) return cpuRevivePick(sd);
  if(battle.format === 'doubles') return dCpuReplacePick(sd);
  const o = battle.sides[sd === 'A' ? 'B' : 'A'], up = o.hp[o.activePokeIdx] > 0;   // o adversário também caiu: escolhe sem saber quem entra
  const L = getAvailableSwitchTargets(sd), p = autoLogic(() => cpuPickReplacement(sd, up ? o.activePokeIdx : null));
  return L.includes(p) ? p : L[0];
}
// Um passo. true = fez alguma coisa.
function autoPlayStep(){
  const b = battle, hum = ['A', 'B'].filter(dHuman), on = hum.filter(autoPlayOn); if(!on.length) return false;
  if(battlePreview){   // Modo Infinito: equipe nova do player
    const P = battlePreview, sd = P.stage; if(!P.wave || !on.includes(sd)) return false;
    const nd = P.need || tpNeed(sd, P.team[sd]), pool = P.team[sd].slice(), pk = [];
    while(pk.length < nd.pick && pool.length){ const f = cpuInfiniteLeadPick(sd, pool); pk.push(f); pool.splice(pool.indexOf(f), 1); }
    P.picks[sd] = pk; tpConfirm(); return true;
  }
  const dbl = b.format === 'doubles';
  if(dbl){
    if(b.await){ if(b.await.kind !== 'pivot' || !on.includes(b.await.sd)) return false; const p = autoReplacePick(b.await.sd); if(p == null) return false; dConfirmRep(b.await.sd, p); return true; }
    if(b.need){ const sd = on.find(x => b.need[x] && b.need[x].length); if(!sd) return false; const p = autoReplacePick(sd); if(p == null) return false; dConfirmRep(sd, p); return true; }
    let did = false;
    on.forEach(sd => { D.cpuTaken = new Set(b.dp[sd].filter(c => c && c.type === 'switch').map(c => c.idx));
      [0, 1].forEach(slot => { if(!dNeedsInput(sd, slot) || b.dp[sd][slot]) return;
        const S = dS(sd), ids = S.active.filter((i, k) => i != null && dNeedsInput(sd, k));
        const ch = autoLogic(() => cpuChooseWithMega(sd, ids, () => dCpuChoose(sd, slot))) || autoFallback(sd, slot);
        if(ch){ b.dp[sd][slot] = ch; b.dd[sd][slot] = null; dTgtModeSet(sd, slot, null); did = true; } }); });
    if(dCanFight() && hum.every(sd => autoPlayOn(sd) || !dS(sd).active.some((i, k) => dNeedsInput(sd, k)))){ dblScrollReq = null; resolveBattleTurn(); renderBattle(); return true; }
    if(did) renderBattle();
    return did;
  }
  const aw = b.awaitingReplacement;
  if(aw && (aw.A || aw.B)){ const sd = on.find(x => aw[x]); if(!sd) return false; const p = autoReplacePick(sd); if(p == null) return false; confirmReplacement(sd, p); return true; }
  const free = sd => !(b.sides[sd].recharge || getSemi(sd) || uproarLockOf(sd, b.sides[sd].activePokeIdx)), tag = sd => b.turn + ':' + b.historyIdx + ':' + b.sides[sd].activePokeIdx;
  let did = false;
  on.forEach(sd => { if(!free(sd) || (b.pendingAction[sd] && b._autoT && b._autoT[sd] === tag(sd))) return;
    const a = autoLogic(() => cpuChooseWithMega(sd, [b.sides[sd].activePokeIdx], () => cpuChooseAction(sd))) || defaultActionFor(sd);
    if(a){ b.pendingAction[sd] = a; (b._autoT || (b._autoT = {}))[sd] = tag(sd); did = true; } });
  if(hum.every(sd => autoPlayOn(sd) || !free(sd))){ resolveBattleTurn(); return true; }
  if(did) renderBattle();
  return did;
}
function autoFallback(sd, slot){ const p = dP(dS(sd).active[slot]), m = p && p.moveResults[0], f = dActives(dOpp(sd))[0]; return m ? { type: 'move', key: m.moveKey, tgt: f ? { sd: dOpp(sd), slot: f.slot } : null } : (p && p.struggle ? { type: 'move', key: p.struggle.moveKey, tgt: f ? { sd: dOpp(sd), slot: f.slot } : null } : null); }
setInterval(() => {
  if(battle && !battle.finished){ const a = autoSt(); if(a.paused && a.undoP && !presActive() && !(battle.historyIdx < battle.history.length - 1) && !autoBehind()){ a.paused = a.undoP = false; renderBattle(); } }
  if(__autoRun || !battle || battle.finished || !(autoPlayOn('A') || autoPlayOn('B')) || autoSt().paused){ __autoIdle = 0; return; }
  const _bh = autoBehind();
  if(presActive() || __pvLogHold || performance.now() < __hpAnimUntil || uiBusy() || document.hidden || document.querySelector('.pd-confirm-ov, .ros-modal-ov, #gearPop, #condPop')){ __autoIdle = 0; return; }   // v1.1.24: + o log que ainda está por cima dos golpes / da escolha
  { const k = autoStateKey(); if(k !== __autoKey){ __autoKey = k; __autoIdle = 0; } }   // v1.1.24: tela nova (escolha de Pokémon, próximo turno...) = o tempo de decisão começa do zero
  const _a = autoSt();
  if(++__autoIdle * 200 < (_a.wake ? 200 : autoSpd * 1000 + (_a.first ? AUTO_START_MS : 0))) return; __autoIdle = 0; _a.first = _a.wake = false;
  __autoRun = true; try { if(_bh) autoFresh(); autoPlayStep(); } catch(e){ console.error(e); } finally { __autoRun = false; }
}, 200);
function dConfirmRep(side, idx){
  battle.pendingReplacement = { A: null, B: null };
  if(battle.await && battle.await.kind === 'pivot') return dPivotPick(idx);
  return dReplacePick(side, idx);
}

/* ======================================================================
   TELA DE SELEÇÃO (universal: toda batalha começa por ela). Tier Livre: o time inteiro vai; escolho a lead (Doubles: as 2 leads,
   na ordem slot 1 / slot 2). Tier VGC Reg M-D (Doubles): levo 6 e escolho 4; os 2 primeiros escolhidos são as leads.
   A CPU escolhe a dela sozinha (no VGC, os 4 pela mesma lógica da lead); no PvP cada player escolhe na sua vez.
   Modo Infinito: a cada nova equipe do jogador a tela abre de novo (Doubles; no Singles a nova lead é escolhida na troca).
   ====================================================================== */
// Beta 141: VGC Reg M-A, M-B, M-C e M-D (Doubles) — por enquanto todas com as regras da M-D
function isVgcTier(t){ return /^vgc-m[a-d]$/.test(t || ''); }
function tpNeed(sd, team){ const vgc = isVgcTier(battleSetup.tier) && battleSetup.format === 'doubles', n = team.length;
  return vgc ? { pick: Math.min(4, n), leads: Math.min(2, n) } : { pick: Math.min(battleSetup.format === 'doubles' ? 2 : 1, n), leads: Math.min(battleSetup.format === 'doubles' ? 2 : 1, n) }; }
// Monta os times (aleatórios / Modo Infinito) e abre a tela de seleção. false = time inválido.
function tpBegin(){
  currentPokemons.forEach((p, i) => { if(p && p.battleOnly && !presetKept(i) && !btIdxInUse(i)) currentPokemons[i] = null; });
  const N = effInfiniteMode(), dbl = battleSetup.format === 'doubles';
  const size = N > 1 ? (dbl ? Math.max(4, N) : N) : 6;
  if(battleSetup.randomA || N > 1){ const t = genRandomTeamIdx(size); if(t.length) battleSetup.A = t; }
  if(battleSetup.randomB || N > 1){ const t = genRandomTeamIdx(size); if(t.length) battleSetup.B = t; }
  battleSetup._teamsReady = true;
  const A = battleSetup.A.filter(i => currentPokemons[i]), B = battleSetup.B.filter(i => currentPokemons[i]);
  if(!A.length || !B.length){ alert('Selecione pelo menos 1 Pokémon para cada lado.'); return false; }
  battleSetup.A = A; battleSetup.B = B;
  battlePreview = { stage: 'A', team: { A: A.slice(), B: B.slice() }, picks: { A: [], B: [] } };
  // Beta 81: Lead aleatória (modo aleatório) — só na primeira equipe aleatória de cada jogador: a escolha é sorteada e a tela é pulada
  if(battleSetup.randomOn && rndOpts().randomLead){
    const shuf = a => { a = a.slice(); for(let i = a.length - 1; i > 0; i--){ const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
    const auto = {};
    ['A', 'B'].forEach(sd => { if(battleSetup['random' + sd] || N > 1){ const T = battlePreview.team[sd]; battlePreview.picks[sd] = shuf(T).slice(0, tpNeed(sd, T).pick); auto[sd] = true; } });
    battlePreview.auto = auto;
  }
  return true;
}
// Beta 81: confirma sozinho as escolhas sorteadas (Lead aleatória). O jogador sem equipe aleatória ainda escolhe na tela.
function tpAutoAdvance(){
  const P = battlePreview; if(!P || !P.auto || P.wave) return;
  if(P.auto[P.stage]) tpConfirm();
}
function tpTitle(sd, nd, wave){
  const who = battleSetup.mode === 'pvp' ? (sd === 'A' ? 'Player 1 — ' : 'Player 2 — ') : '';
  if(wave) return who + (nd.pick > nd.leads ? `Nova equipe! Escolha ${nd.pick} Pokémon (os ${nd.leads} primeiros são as leads).` : (nd.leads > 1 ? 'Nova equipe! Escolha as 2 leads.' : 'Nova equipe! Escolha a lead.'));
  if(nd.pick > nd.leads) return who + `Escolha ${nd.pick} Pokémon. Os ${nd.leads} primeiros são as leads.`;
  return who + (nd.leads > 1 ? 'Escolha as 2 leads.' : 'Escolha a lead.');
}
// Beta 75: Modo Infinito (nova onda) — a seleção da nova equipe fica no lugar dos cards do jogador (o resto da batalha continua na tela)
// v1.1.26: a tela é um card de batalha de verdade: moldura da escolha no lugar dos golpes, cards da tela de leads em 2 colunas iguais (v1.1.28), Undo |
//  Confirmar | Redo, robô e bandeira nos lugares de sempre.
function tpWaveInject(cont){
  const P = battlePreview; if(!P || !P.wave || !cont) return;
  if(typeof presActive === 'function' && presActive()) return;   // Beta 77: só depois da animação do nocaute (fim da apresentação do turno)
  const box = cont.querySelector(P.stage === 'B' ? '.dbl-cpu' : '.dbl-me'); if(!box) return;
  box.innerHTML = `<div class="dbl-row dbl-one"><div class="dbl-slot is-cur"><div class="bt-card tp-wave" data-lk="${P.stage}0" style="background:var(--panel-2);border:1px solid var(--line);border-radius:10px;padding:4px 14px 14px;">${tpInnerHtml()}</div></div></div>`;
  tpBind(box);
}
function renderTeamPreview(){
  const cont = document.getElementById('battleContent'); if(!cont || !battlePreview) return;
  if(battlePreview.wave){ renderBattle(); return; }
  cont.innerHTML = tpInnerHtml();
  tpBind(cont); arenaSync(null);
}
function tpInnerHtml(){
  const P = battlePreview, sd = P.stage, team = P.team[sd] || [], picks = P.picks[sd] || [], nd = P.need || tpNeed(sd, team);
  const card = i => {
    const p = currentPokemons[i]; if(!p) return '';
    const k = picks.indexOf(i), on = k >= 0;
    const tag = on ? `<span class="tp-num">${k + 1}</span>${k < nd.leads ? '<span class="tp-lead">Lead</span>' : ''}` : '';
    const ml = (p.moves || []).filter(Boolean).slice(0, 4), mv = P.wave ? ml.map(m => `<span>${m}</span>`).join('') : ml.join(' · ');
    return `<button type="button" class="tp-card${on ? ' on' : ''}" data-tp-idx="${i}"${P.wave ? ` data-hold-mon="${i}"` : ''}>
      <div class="tp-top">${pkIcon(iconNameOf(p), 'lg')}<div class="tp-name">${p.name}${nameMarks(p)}</div>${tag}</div>
      <div class="tp-meta">${itemWithSpr(p.item || '')} · ${p.abilityUsed || p.ability || '—'}</div>
      <div class="tp-moves">${mv}</div></button>`;
  };
  const oppSd = sd === 'A' ? 'B' : 'A';
  const oppHtml = P.wave ? '' : `<div class="tp-opp"><div class="tp-opp-label">${battleSetup.mode === 'pvc' ? 'Time da CPU' : (oppSd === 'A' ? 'Time do Player 1' : 'Time do Player 2')}</div>
    <div class="tp-opp-list">${(P.team[oppSd] || []).map(i => currentPokemons[i] ? `<span class="tp-opp-mon">${pkIcon(currentPokemons[i].name, 'sm')}${currentPokemons[i].name}</span>` : '').join('')}</div></div>`;
  if(P.wave){   // v1.1.28: no meio da batalha — os mesmos cards, em 2 colunas iguais, com Undo | Confirmar | Redo, robô e opções nos lugares de sempre
    const ur = (k, on) => k === 'redo' ? `<button type="button" class="battle-toolbar-btn lut-ur" ${redoBtnAttrs()}>${monoIcon('arrowRight')}</button>` : `<button type="button" class="battle-toolbar-btn lut-ur" data-float-undo="${k}" ${on ? '' : 'disabled'} title="${k === 'undo' ? 'Undo (voltar)' : 'Redo (avançar)'}" aria-label="${k === 'undo' ? 'Undo' : 'Redo'}">${monoIcon(k === 'undo' ? 'arrowLeft' : 'arrowRight')}</button>`;
    return `<div class="tp-wrap"><div class="tp-title">${tpTitle(sd, nd, true)}</div><div class="tp-grid">${team.map(card).join('')}</div>
      <div class="bt-btn-slot"><div class="lut-float">${ur('undo', battleCanUndo())}<div class="lut-mid"><button type="button" class="primary battle-lutar-inline" id="tpConfirm" ${picks.length === nd.pick ? '' : 'disabled'}>${monoIcon('swords')} Confirmar</button></div>${ur('redo', battleCanRedo())}</div></div>
      <div class="auto-row">${autoCtlHtml()}${gearDockHtml()}</div></div>`;
  }
  return `<div class="tp-wrap">
    <div class="tp-title">${tpTitle(sd, nd, P.wave)}</div>
    <div class="tp-grid">${team.map(card).join('')}</div>
    ${oppHtml}
    <button class="primary tp-confirm" id="tpConfirm" ${picks.length === nd.pick ? '' : 'disabled'}>${monoIcon('swords')} Confirmar</button>
    ${P._redoBattle ? `<button type="button" class="battle-toolbar-btn tp-redo" id="tpRedoBtn" title="Redo (voltar à batalha)" aria-label="Redo">Redo ${monoIcon('arrowRight')}</button>` : ''}
    ${P.wave ? '' : `<button class="secondary tp-reset" id="tpResetBtn" style="margin-top:14px;">Nova Batalha</button>`}
  </div>`;
}
function tpBind(cont){
  const P = battlePreview, sd = P.stage, team = P.team[sd] || [], nd = P.need || tpNeed(sd, team);
  cont.querySelectorAll('[data-tp-idx]').forEach(b => b.addEventListener('click', () => {
    const i = Number(b.dataset.tpIdx), L = P.picks[sd] || (P.picks[sd] = []), k = L.indexOf(i);
    if(k >= 0) L.splice(k, 1); else if(L.length < nd.pick) L.push(i); else { L.pop(); L.push(i); }
    P.lastTp = P.lastTp || {}; P.lastTp[sd] = L.includes(i) ? i : (L.length ? L[L.length - 1] : null);   // v1.1.5: modo Infinito — o card da CPU calcula contra o Pokémon clicado
    renderTeamPreview();
  }));
  cont.querySelector('#tpConfirm').addEventListener('click', () => tpConfirm());
  cont.querySelector('#tpRedoBtn')?.addEventListener('click', () => tpRedo());   // v1.1.17
  cont.querySelector('#tpResetBtn')?.addEventListener('click', () => {   // Beta 77: Nova Batalha já na escolha das leads (volta ao menu)
    pdConfirm('Encerrar esta batalha e voltar ao menu? O progresso será perdido.', () => {   // Beta 93: pede confirmação também aqui
      battlePreview = null;
      if(typeof btCloseCurrent === 'function' && btCloseCurrent()) return;
      resetBattle(); }, 'Encerrar');
  });
}
// Beta 89: Desfazer no começo do turno 1 volta à tela de seleção de lead (mesmas equipes; as escolhas ficam marcadas).
function tpBackToPreview(){
  const P = battle && battle._tpBack; if(!P) return false;
  const Q = JSON.parse(JSON.stringify(P)); Q.stage = 'A';
  battleSetup.A = Q.team.A.slice(); battleSetup.B = Q.team.B.slice();
  cancelPresentation(); presClearDeferred(); hpAnimPrev = {};
  Object.defineProperty(Q, '_redoBattle', { value: battle, enumerable: false, writable: true, configurable: true });   // v1.1.17: Redo na tela das leads volta à batalha como estava
  battle = null; battlePreview = Q; renderBattle(); return true;
}
function tpRedo(){ const P = battlePreview, B = P && P._redoBattle; if(!B) return; battlePreview = null; battle = B; hpAnimPrev = {}; renderBattle(); }
function tpConfirm(){
  const P = battlePreview; if(!P) return;
  const _tpBack = P.wave ? null : (() => { const c = JSON.parse(JSON.stringify(P)); delete c.auto; return c; })();
  const sd = P.stage, team = P.team[sd], nd = P.need || tpNeed(sd, team), picks = (P.picks[sd] || []).slice();
  if(picks.length !== nd.pick) return;
  if(P.wave){ battlePreview = null; delete battle._wave; dWaveApply(sd, picks, nd); return; }
  if(sd === 'A' && battleSetup.mode === 'pvp'){ P.stage = 'B'; if(P.auto && P.auto.B) return tpConfirm(); renderTeamPreview(); return; }   // Beta 81: P2 com Lead aleatória não escolhe
  const apply = (s, pk) => {
    const T = P.team[s], n2 = tpNeed(s, T);
    if(n2.pick > n2.leads) battleSetup[s] = pk.slice();                 // VGC: só os 4 escolhidos (as leads primeiro)
    else battleSetup[s] = T.slice();                                  // Livre: o time inteiro
    battleSetup['lead' + s] = pk[0] ?? null; battleSetup['lead' + s + '2'] = pk[1] ?? null;
  };
  apply('A', P.picks.A || []);
  if(battleSetup.mode === 'pvp') apply('B', P.picks.B || []); else battleSetup.B = P.team.B.slice();
  battlePreview = null;
  try { initBattle(); } catch(e){ console.error(e); }
  if(!battle){ if(typeof btCloseCurrent === 'function' && btCloseCurrent()) return; }
  else if(_tpBack) battle._tpBack = _tpBack;
  renderBattle();
}
// Doubles, Modo Infinito: aplica a nova equipe do jogador (VGC: só os escolhidos ficam) e põe as leads em campo; o turno segue.
function dWaveApply(sd, picks, nd){
  const S = dS(sd);
  if(nd.pick > nd.leads) S.roster.slice().forEach(i => { if(!picks.includes(i)) dropMon(sd, i); });
  picks.slice(0, 2).forEach((i, slot) => { if(S.active[slot] == null){ dLogEntry(LF.autoSwitch(sd, entryName(sd, i, slot))); dEnter(sd, slot, i, true); dTrackFaints(); } });
  dSyncActive(sd);
  dAfterTurn();
}
/* ======================================================================
   ABAS DE BATALHA — a aba "Batalha" é só o MENU (modo, formato, times...). "Iniciar Batalha" abre a batalha numa aba
   própria ("Batalha 1", "Batalha 2", "Batalha 3"): até 3 batalhas ao mesmo tempo. Cada aba guarda o seu estado inteiro
   (batalha, setup, Undo/Redo, Aura escolhida, builds editadas dos Pokémon...). Ao sair de uma aba no meio da animação do
   turno, a animação é concluída na hora. Mudar o time no Teambuilder fecha as abas (os índices dos Pokémon mudam).
   ====================================================================== */
const BATTLE_TABS_MAX = 3;
// Beta 73: cada batalha tem a SUA cópia dos Pokémon (currentPokemons próprio): mudar o time no Teambuilder não afeta as batalhas.
//  "home" = estado do Teambuilder e do Menu (sem batalha). A animação de uma batalha continua em segundo plano (btTimeout/btRunAs).
const BT = { tabs: [], view: 'calc', home: null, seq: 0, lastSub: 'menu' };
let __bgRun = false;   // true enquanto um passo da animação de uma aba que NÃO está na tela roda em segundo plano (não desenha)
function btCloneSetup(x){ return JSON.parse(JSON.stringify(x)); }
function btIdxInUse(i){ return false; }   // (cada batalha tem a própria lista de Pokémon)
function btCtxSave(){
  return { battle, battleSetup, auraSelBattle, _auraSig, cpuPreviewMove, openStatsPanels, openCondPanels, openPreviewRolls, openHpDamage,
    lastMoveClick, lastReplacementClick, lastTgtClick, dblScrollReq, dblPresScrollReq, Dui: D.ui, Dctx: D.ctx, DcpuTaken: D.cpuTaken,
    stSnap: window._stSnap, moveAdd: { A: battleMoveAddOpen.A, B: battleMoveAddOpen.B }, preview: battlePreview,
    pokes: currentPokemons, pres, dpres, presDeferred };
}
function btCtxLoad(c){
  battle = c.battle; battleSetup = c.battleSetup; auraSelBattle = c.auraSelBattle; _auraSig = c._auraSig; cpuPreviewMove = c.cpuPreviewMove;
  openStatsPanels = c.openStatsPanels; openCondPanels = c.openCondPanels; openPreviewRolls = c.openPreviewRolls; openHpDamage = c.openHpDamage;
  lastMoveClick = c.lastMoveClick; lastReplacementClick = c.lastReplacementClick; lastTgtClick = c.lastTgtClick; dblScrollReq = c.dblScrollReq; dblPresScrollReq = c.dblPresScrollReq;
  D.ui = c.Dui || { pick: null }; D.ctx = c.Dctx || null; D.cpuTaken = c.DcpuTaken || null; window._stSnap = c.stSnap;
  battleMoveAddOpen.A = !!(c.moveAdd && c.moveAdd.A); battleMoveAddOpen.B = !!(c.moveAdd && c.moveAdd.B); battlePreview = c.preview || null;
  if(c.pokes) currentPokemons = c.pokes;
  pres = c.pres || null; dpres = c.dpres || null; presDeferred = c.presDeferred || [];
  hpAnimPrev = {};
}
function btFreshUi(){
  battle = null; auraSelBattle = null; _auraSig = ''; cpuPreviewMove = {}; openStatsPanels = new Set(); openCondPanels = new Set(); openPreviewRolls = new Set(); openHpDamage = new Set();
  lastMoveClick = null; lastReplacementClick = null; lastTgtClick = null; dblScrollReq = null; dblPresScrollReq = null; dblShow = { A: 0, B: 0 }; cpuShowMoves = null;
  D.ui = { pick: null }; D.ctx = null; D.cpuTaken = null; window._stSnap = null; battleMoveAddOpen.A = false; battleMoveAddOpen.B = false; hpAnimPrev = {}; battlePreview = null;
  pres = null; dpres = null; presDeferred = [];
}
const btTabOf = id => BT.tabs.find(x => x.id === id) || null;
// Timer da animação: roda no contexto da aba que o criou (na tela ou em segundo plano)
let __bgOwner = null;   // aba dona do passo que está rodando em segundo plano
function btTimeout(fn, ms){ const owner = __bgOwner || BT.view; return presLater(() => btRunAs(owner, fn), ms, owner); }
// v1.1.23: PAUSA da animação do turno. Relógio próprio por aba de batalha: parado enquanto está pausado; os passos do log (btTimeout) e as
//  barras de HP usam esse relógio, então tudo continua exatamente de onde parou.
const presPauseSt = {};   // aba -> { at: quando pausou (null = rodando), total: ms já pausados }
function presOwner(){ return __bgOwner || BT.view; }
function presClock(o){ const p = presPauseSt[o || presOwner()], n = performance.now(); return p ? n - p.total - (p.at != null ? n - p.at : 0) : n; }
function presPaused(o){ const p = presPauseSt[o || presOwner()]; return !!(p && p.at != null); }
function presLater(fn, ms, owner){ const o = owner || presOwner(), end = presClock(o) + (ms || 0);
  const chk = () => { if(presPaused(o)){ setTimeout(chk, 80); return; } const r = end - presClock(o); if(r > 4){ setTimeout(chk, r); return; } fn(); };
  return setTimeout(chk, ms); }
function presPauseSet(on, keepHp){ const o = presOwner(), p = presPauseSt[o] || (presPauseSt[o] = { at: null, total: 0 }); if((p.at != null) === !!on) return;
  if(on) p.at = performance.now();
  else { const d = performance.now() - p.at, had = __hpAnimUntil > p.at; p.total += d; p.at = null; if(had && !keepHp) hpAnimBusy(__hpAnimUntil + d); }
  presPauseSync(); }
function presPauseBtnHtml(){ const on = presPaused(); return `<button type="button" class="primary battle-lutar-inline pres-pause${on ? ' on' : ''}" data-pres-pause title="${on ? 'Continuar a animação' : 'Pausar a animação'}" aria-label="${on ? 'Continuar' : 'Pausar'}">${monoIcon(on ? 'play' : 'pause')}</button>`; }
function presPauseSync(){ const _bc = document.getElementById('battleContent'); if(_bc) _bc.classList.toggle('pres-paused', presPaused()); fxPauseSync(); document.querySelectorAll('#battleContent [data-pres-pause]').forEach(b => { b.outerHTML = presPauseBtnHtml(); }); }
document.addEventListener('click', e => { const t = e.target && e.target.closest && e.target.closest('[data-pres-pause], [data-auto-ctl]'); if(!t || !battle) return;
  e.stopPropagation(); e.preventDefault();
  if(t.dataset.autoCtl){ if(e.detail === 0 || e.timeStamp - __autoTapT > 700) autoCtl(t.dataset.autoCtl); return; }
  if(presActive()) presPauseSet(!presPaused()); }, true);
// v1.1.28: o robô responde ao SOLTAR o dedo, não ao clique: se o card fosse redesenhado com o dedo em cima, o navegador não mandava clique nenhum
let __autoTapT = -1e9;
document.addEventListener('pointerdown', e => { const t = e.target && e.target.closest && e.target.closest('[data-auto-ctl]'); if(!t || e.button > 0) return;
  const off = () => { window.removeEventListener('pointerup', up, true); window.removeEventListener('pointercancel', off, true); };
  const up = ev => { if(ev.pointerId !== e.pointerId) return; off(); if(Math.hypot(ev.clientX - e.clientX, ev.clientY - e.clientY) > 14 || !battle) return; __autoTapT = ev.timeStamp; setTimeout(() => { if(battle) autoCtl('pause'); }, 0); };
  window.addEventListener('pointerup', up, true); window.addEventListener('pointercancel', off, true); }, true);
function btRunAs(owner, fn){
  if(owner === BT.view){ fn(); return; }
  const t = btTabOf(owner); if(!t || !t.ctx) return;   // aba fechada (ou não é aba de batalha): descarta
  const cur = btCtxSave(); btCtxLoad(t.ctx); __bgRun = true; __bgOwner = owner;
  try { fn(); } catch(e){ console.error(e); }
  finally { __bgRun = false; __bgOwner = null; t.ctx = btCtxSave(); btCtxLoad(cur); }
}
function btShow(view){
  if(view !== BT.view){
    const from = btTabOf(BT.view);
    if(from) from.ctx = btCtxSave(); else BT.home = btCtxSave();
    const to = btTabOf(view);
    if(to) btCtxLoad(to.ctx); else if(BT.home) btCtxLoad(BT.home);
    BT.view = view;
  }
  if(view !== 'calc') BT.lastSub = view;
  const isB = view !== 'calc';
  document.getElementById('tabCalc').style.display = isB ? 'none' : 'block';
  document.getElementById('tabBattle').style.display = isB ? 'block' : 'none';
  document.body.classList.toggle('battle-tab-active', isB);
  btRenderTabs();
  if(isB) renderBattle();
}
function btStart(){
  if(BT.view !== 'menu') return initBattle();
  if(BT.tabs.length >= BATTLE_TABS_MAX){ alert(`Já existem ${BATTLE_TABS_MAX} batalhas abertas. Feche uma delas (✕ na aba) para começar outra.`); return; }
  BT.home = btCtxSave();
  const used = new Set(BT.tabs.map(t => t.num)); let num = 1; while(used.has(num)) num++;
  const tab = { id: 'b' + (++BT.seq), num, ctx: null };
  btFreshUi(); battleSetup = btCloneSetup(BT.home.battleSetup);
  currentPokemons = JSON.parse(JSON.stringify(BT.home.pokes)).map(stripCalcOnlyFields);   // cópia própria desta batalha
  BT.tabs.push(tab); BT.view = tab.id;
  if(!tpBegin()){   // time inválido: volta ao menu
    BT.tabs = BT.tabs.filter(t => t !== tab); btCtxLoad(BT.home); BT.view = 'menu'; btShow('menu'); return;
  }
  tab.fmt = battleSetup.format === 'doubles' ? 'Doubles' : 'Singles';
  BT.tabs.sort((a, b) => a.num - b.num);
  btShow(tab.id);
  tpAutoAdvance();   // Beta 81: Lead aleatória
}
function btClose(id){
  const t = btTabOf(id); if(!t) return;
  BT.tabs = BT.tabs.filter(x => x !== t);
  if(BT.view === id){ if(BT.home) btCtxLoad(BT.home); BT.view = 'menu'; btShow('menu'); return; }
  btRenderTabs();
}
function btCloseCurrent(){ if(!btTabOf(BT.view)) return false; btClose(BT.view); return true; }
function btResetAll(){ /* Beta 73: as batalhas são independentes do Teambuilder (nada a fazer) */ }
function btRenderTabs(){
  // Abas de cima: Teambuilder | Batalha. As batalhas ficam num SUBMENU dentro de Batalha: Menu | Batalha 1 ✕ | Batalha 2 ✕ ...
  document.body.classList.toggle('bt-solo', !!btTabOf(BT.view));   // v1.2.0: batalha aberta = página própria, sem o cabeçalho do site
  const bar = document.querySelector('.tab-bar');
  if(bar) bar.querySelectorAll('.tab-btn[data-tab]').forEach(b => b.classList.toggle('active', BT.view === 'calc' ? b.dataset.tab === 'calc' : b.dataset.tab === 'battle'));
  const sub = document.getElementById('battleSubTabs'); if(!sub) return;
  sub.innerHTML = '';
  const mk = (id, label, closable) => {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'sub-tab-btn' + (BT.view === id ? ' active' : ''); b.dataset.btab = id;
    b.innerHTML = label + (closable ? `<span class="btab-x" data-btab-x="${id}" title="Fechar esta batalha" role="button"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></span>` : '');
    b.addEventListener('click', e => {
      if(closable && e.target.closest('[data-btab-x]')){
        e.stopPropagation();
        const t = BT.tabs.find(x => x.id === id); if(!t) return;
        const ctxB = BT.view === t.id ? battle : (t.ctx && t.ctx.battle);
        if(ctxB && !ctxB.finished){ pdConfirm(`Fechar a Batalha ${t.num}? O progresso será perdido.`, () => btClose(t.id), 'Fechar'); return; }
        btClose(t.id); return;
      }
      btShow(id);
    });
    sub.appendChild(b);
  };
  mk('menu', 'Menu', false);
  BT.tabs.forEach(t => mk(t.id, 'Batalha ' + t.num, true));
  sub.style.display = BT.tabs.length ? '' : 'none';   // sem batalhas abertas, só o menu: o submenu fica escondido
}
