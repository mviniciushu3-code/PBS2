/* V2 (amostra): só reorganiza a tela. Os controles são os mesmos elementos da v1.10.0, com os mesmos eventos. */
(function(){
  const $ = (q, r) => (r || document).querySelector(q), $$ = (q, r) => [...(r || document).querySelectorAll(q)], IMG = window.V2_IMG;
  const el = (tag, cls, html) => { const e = document.createElement(tag); if(cls) e.className = cls; if(html != null) e.innerHTML = html; return e; };
  const pair = (n, cls) => ['d', 'l'].map(k => `<img class="v2-${k} ${cls || ''}" src="${IMG[n + (k === 'd' ? 'Dark' : 'Light')]}" alt="">`).join('');
  document.title = 'Pokémon Battle Studio v2.0.0 (amostra)';

  /* ---- topo ---- */
  const top = $('.wrap > header'); top.classList.add('v2-top');
  const brand = el('button', 'v2-brand', `<img class="v2-emblem" src="${IMG.logo}" alt=""><img class="v2-mini" src="${IMG.mini}" alt="">`);
  brand.type = 'button'; brand.title = 'Pokémon Battle Studio'; brand.setAttribute('aria-label', 'Pokémon Battle Studio: voltar ao início da página'); brand.addEventListener('click', () => window.scrollTo({ top: 0, behavior: 'smooth' }));
  const tools = el('div', 'v2-tools'), eb = $('.eyebrow', top), badge = $('.beta-badge', top);
  badge.textContent = 'v2.0.0 amostra'; badge.title = 'Amostra do novo visual sobre a v1.10.0';
  tools.append(eb, $('#deviceToggle'), $('#fsToggle'), $('#themeToggle'));
  $('h1', top).classList.add('v2-sr'); const banner = $('.app-logo-banner', top); if(banner) banner.remove();
  const tabs = $('.tab-bar', top); top.append(brand, tabs, tools);
  $$('.tab-btn', tabs).forEach(b => b.insertAdjacentHTML('afterbegin', monoIcon(b.dataset.tab === 'battle' ? 'swords' : 'log')));
  const th = $('#themeToggle'), paintTheme = () => { const L = document.body.classList.contains('light');
    th.innerHTML = `<img src="${IMG.solrock}" alt=""><img src="${IMG.lunatone}" alt="">`; th.title = L ? 'Modo claro (Solrock). Tocar para o escuro' : 'Modo escuro (Lunatone). Tocar para o claro'; th.setAttribute('aria-label', L ? 'Mudar para o modo escuro' : 'Mudar para o modo claro'); };
  th.addEventListener('click', paintTheme); paintTheme();
  const onScroll = () => document.body.classList.toggle('v2-attop', window.scrollY < 90); addEventListener('scroll', onScroll, { passive: true }); onScroll();

  /* ---- Teambuilder: entrada | conteúdo ---- */
  const calc = $('#tabCalc'), hero = el('div', 'v2-hero', pair('hero')); hero.setAttribute('aria-hidden', 'true');
  const work = el('div', 'v2-work'), side = el('div', 'v2-side'), main = el('div', 'v2-main');
  side.append($('#sheetPanel'), $('#pasteInput').closest('.panel')); main.append($('#presetPanel'), $('#resultsPanel'), $('#flowPanel'));
  work.append(side, main); calc.prepend(hero, work);
  const mons = t => { try { return parsePaste(t).map(p => pkIcon(iconNameOf(p))).join(''); } catch(e){ return ''; } };
  $$('.preset-card').forEach(c => { const t = $('textarea', c); if(t) c.children[0].insertAdjacentHTML('afterend', `<div class="v2-mons" aria-hidden="true">${mons(t.value)}</div>`); });

  const _results = renderResults;
  renderResults = function(tr){ _results.apply(this, arguments); try {
    $$('#results .team-wrap').forEach(w => { const h = $('.team-header', w), nav = $('.team-nav', h), g = el('div', 'v2-teamgrid'), chips = el('div', 'v2-chips');
      $$(':scope > .poke-block', w).forEach(b => g.appendChild(b)); w.appendChild(g);
      $$('option', nav).forEach(o => { if(o.value === '') return; const b = el('button', 'v2-chip', pkIcon(iconNameOf(currentPokemons[o.value]) , 'sm')); b.type = 'button'; b.title = o.textContent; b.setAttribute('aria-label', 'Ir para ' + o.textContent);
        b.addEventListener('click', () => { nav.value = o.value; nav.dispatchEvent(new Event('change')); }); chips.appendChild(b); });
      nav.before(chips); });
  } catch(e){ console.error('[v2]', e); } };

  /* ---- Menu da Batalha ---- */
  const seg = (sel, after) => { const box = el('div', 'v2-seg'); box.setAttribute('role', 'group'); const paint = () => $$('button', box).forEach(b => { const on = b.value === sel.value; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
    [...sel.options].forEach(o => { const T = o.textContent.trim(), v = T.match(/^VGC Reg (.*)$/), m = T.match(/^(.*?) \((.*)\)$/) || T.match(/^(\d+) (por vez)$/) || (v && [T, v[1], 'VGC Reg']), b = el('button', '', m ? `${m[1]}<small>${m[2]}</small>` : o.textContent.trim()); b.type = 'button'; b.value = o.value; b.disabled = sel.disabled; b.dataset.v2 = sel.id + ':' + o.value;
      b.addEventListener('click', () => { if(sel.value === o.value) return; sel.value = o.value; sel.dispatchEvent(new Event('change', { bubbles: true })); paint(); if(after) after(); }); box.appendChild(b); });
    sel.classList.add('v2-native'); sel.after(box); paint(); return box; };
  const QM = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3 12h6m6 0h6"/><circle cx="12" cy="12" r="3"/></svg>';
  function setupLayout(){
    const w = $('#battleContent > .battle-setup-wrap'); if(!w || w.classList.contains('v2-setup')) return; w.classList.add('v2-setup');
    const [r1, r2, ta, tb] = w.children, start = $('#battleStartBtn', w), card = (t, cls) => { const c = el('section', 'v2-card' + (cls ? ' ' + cls : '')); if(t) c.appendChild(el('h3', '', t)); return c; };
    const txt = s => { const o = s && s.options[s.selectedIndex]; return o ? o.textContent.trim().replace(/ \(.*\)$/, '') : ''; };
    const sum = el('div', 'v2-vs-sum'), fmt = el('div', 'v2-vs-fmt'), paintSum = () => { fmt.textContent = txt($('#battleFormat', w)); sum.textContent = [txt($('#battleMode', w)), 'Tier ' + txt($('#battleTier', w)), $('#cpuLogicWrap', w).style.display !== 'none' ? 'CPU ' + txt($('#battleCpuLogic', w)).toLowerCase() : ''].filter(Boolean).join(' · '); };
    paintSum();
    // capa: formato escolhido + Iniciar Batalha
    const vs = el('div', 'v2-vs', pair('versus')), mid = el('div', 'v2-vs-mid'); mid.append(fmt, sum, start); vs.appendChild(mid);
    // partida
    const game = card('Partida'), field = id => { const s = $('#' + id, w), c = s.closest('.control'); c.classList.remove('control'); c.classList.add('v2-f'); seg(s, paintSum); game.appendChild(c); };
    ['battleMode', 'battleFormat', 'battleTier', 'battleCpuLogic'].forEach(field);
    // regras (chaves) e Modo Infinito
    const rules = card('Regras'), inf = card('Modo Infinito'), infSel = $('#infiniteModeSel', w), infLab = infSel.closest('label'), rnd = $('.rnd-box', w);
    inf.appendChild(infSel); seg(infSel); if(infSel.disabled) inf.appendChild(el('p', 'v2-hint', infSel.title + '.')); infLab.remove();
    $$('label:has(> input[type=checkbox])', r2).filter(l => !rnd.contains(l)).forEach(l => { l.classList.add('v2-sw'); rules.appendChild(l); });
    // Modo aleatório, em grupos
    const rc = card('', 'v2-rndcard'), rh = el('h3'), subs = el('div', 'v2-rnd'), opts = $$('.rnd-opt', rnd), G = [['Equipes', ['randomAChk', 'randomBChk', 'rndSdChk', 'rndLeadChk']], ['Golpes', ['rndMovesChk', 'rndMovesOptChk', 'rndMovesFullChk']], ['Itens e habilidades', ['rndItemsRndChk', 'rndItemsOptChk', 'rndAbChk']], ['Mega', ['rndMegaOneChk', 'rndMegaItemChk', 'rndMegaEvoChk']]];
    rh.appendChild($('.rnd-master', rnd)); rc.appendChild(rh);
    if(opts.length){ const left = new Set(opts), put = (t, L) => { if(!L.length) return; const s = el('section'); s.appendChild(el('h4', '', t)); L.forEach(o => { o.classList.add('v2-sw'); s.appendChild(o); left.delete(o); }); subs.appendChild(s); };
      G.forEach(([t, ids]) => put(t, ids.map(id => { const i = $('#' + id, rnd); return i && i.closest('.rnd-opt'); }).filter(Boolean))); put('Outros', [...left]); rc.appendChild(subs);
    } else rc.appendChild(el('p', 'v2-hint', 'Ligue para sortear equipes, golpes, itens, habilidades e Megas.'));
    // times, cada um com o próprio botão de sorteio
    const team = (box, sd, btn, rndOn) => { const c = card('', 'v2-team ' + sd), h = el('h3'), tt = box.children[0], s = el('span'); s.append(...tt.childNodes); s.style.color = 'var(--text)'; h.append(s, btn); c.appendChild(h);
      const groups = $$(':scope > .battle-setup-team', box); c.append(...groups); if(!groups.length) c.appendChild(el('div', 'v2-slots', `<i>${QM}</i>`.repeat(6)));
      if(rndOn) c.appendChild(el('p', 'v2-hint', 'Equipe aleatória ligada: este time é sorteado ao iniciar.')); return c; };
    const A = team(ta, 'a', $('#battleRandomTeamBtnA', w), battleSetup.randomA), B = team(tb, 'b', $('#battleRandomTeamBtnB', w), battleSetup.randomB);
    const cfg = el('div', 'v2-cfg'), c1 = el('div'), c2 = el('div'); c1.append(game, rules); c2.append(rc, inf); cfg.append(c1, c2);
    // qualquer controle novo que a v1 ganhe e esta amostra não conheça continua visível
    const rest = [r1, r2].flatMap(r => $$('input,select,button', r)).filter(x => !x.closest('.v2-seg')); if(rest.length) rules.append(...new Set(rest.map(x => x.closest('label,.control') || x)));
    [r1, r2, ta, tb].forEach(x => x.remove()); w.append(vs, cfg, A, B);
  }
  const _setup = renderSetup;
  renderSetup = function(){ const a = document.activeElement, k = a && $('#battleContent').contains(a) ? (a.dataset.v2 ? `[data-v2="${a.dataset.v2}"]` : a.id ? '#' + a.id : a.dataset.idx ? `[data-side="${a.dataset.side}"][data-idx="${a.dataset.idx}"]` : '') : '', y = window.scrollY;
    const r = _setup.apply(this, arguments); try { setupLayout(); if(k){ const n = $('#battleContent ' + k); if(n) n.focus({ preventScroll: true }); } if(window.scrollY !== y) window.scrollTo(0, y); } catch(e){ console.error('[v2]', e); } return r; };

  /* ---- Luta no PC: seu lado | campo + log | adversário ---- */
  const WIDE_MIN = 1240, root = document.documentElement, _stage = _fieldStageLayout;
  const wideOk = () => { try { return fsVW() >= WIDE_MIN && DeviceLayout.current() === 'desktop' && !document.body.classList.contains('fs-fit') && !document.body.classList.contains('force-mobile'); } catch(e){ return false; } };
  _fieldStageLayout = function(){
    const L = $('#battleContent .battle-dbl-layout'); if(!L || !L.offsetParent){ root.classList.remove('v2-wide'); return _stage.apply(this, arguments); }
    const on = wideOk(); if(root.classList.contains('v2-wide') !== on) root.classList.toggle('v2-wide', on);
    if(!on) return _stage.apply(this, arguments);
    const vw = root.clientWidth || fsVW(), vh = fsVH(), pad = 20, gap = 20, sideW = Math.round(Math.min(500, Math.max(380, vw * .271))), max = Math.round(Math.min(1080, vw - 2 * (pad + sideW + gap)));
    const head = $('.battle-head-row'), hasScore = !!$('#scoreBar > span'), t = hasScore ? 52 : 20, fh = Math.round(Math.max(316, Math.min(max * .59, vh * .52))), fw = Math.min(max, Math.round(fh / .5)), x0 = Math.round((vw - fw) / 2);
    const st = L.style, S = (k, v) => { if(st.getPropertyValue(k) !== v) st.setProperty(k, v); };
    S('--fld-l', x0 + 'px'); S('--fld-w', fw + 'px'); S('--fld-t', t + 'px'); S('--fld-h', fh + 'px'); S('--v2-fh', fh + 'px'); S('--v2-spz', (2.05 * Math.min(fh / 316, 1.7)).toFixed(3));
    S('--v2-side-w', sideW + 'px'); S('--v2-me-l', (x0 - gap - sideW) + 'px'); S('--v2-cpu-l', (x0 + fw + gap) + 'px'); S('--v2-col-t', (t - 10) + 'px'); S('--me-l', (x0 - gap - sideW) + 'px'); S('--me-w', sideW + 'px');
    if(head){ head.style.setProperty('--v2-hd-l', x0 + 'px'); head.style.setProperty('--v2-hd-w', fw + 'px'); }
    arenaSync(L);
  };
  /* primeira pintura já no visual novo */
  if(currentPokemons.length) computeAndRender(); else _computeAndRenderNow();
})();
