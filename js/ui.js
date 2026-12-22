/* Mandat — interface. Rendu par chaînes HTML + délégation d’événements.
   Écran principal : un plateau (jetons de politiques par ministère, cadrans d’indicateurs),
   une colonne d’opinion toujours visible, et des fiches centrées pour décider. */
(function () {
  'use strict';
  const M = window.MANDAT;
  const D = M.data;
  const I = window.MANDAT_ICON || (() => '');
  const SAVE_KEY = 'mandat-save-v52';
  const ACH_KEY = 'mandat-succes';

  // ------------------------------------------------------------------ état d’interface
  let S = null;
  const ui = {
    view: 'plateau', levDraft: {}, node: 'ind:economie', statInd: ['economie', 'emploi', 'confiance'], statGrp: null, statTab: 'ind', draft: {}, sheet: null, modals: [],
    setup: { partyId: 'centre', country: 'france', difficulty: 'normal', promises: ['chomage'], custom: { name: 'Mon parti', short: '', color: '#E07A1F', ideo: { econ: 0.6, social: 0.8, eco: -0.2 }, traits: ['order', 'business', 'courts', 'rural'] } }, congress: null, toast: null, sideOpen: false
  };

  // ------------------------------------------------------------------ utilitaires
  const app = document.getElementById('app');
  const nf0 = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 });
  const nf1 = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const nf2f = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }), nf2 = v => nf2f.format(+v);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const pct = (v, d = 0) => (d ? nf1 : nf0).format(v * 100) + ' %';
  const md = v => nf0.format(v) + ' Md€';
  const sign = (v, f) => (v > 0 ? '+' : v < 0 ? '−' : '±') + f(Math.abs(v));
  const pts = v => Math.round(Math.abs(v * 100)) === 0 ? '±0' : sign(v * 100, x => nf0.format(x));
  const lvlClass = v => v < 0.35 ? 'lv-bad' : v < 0.55 ? 'lv-mid' : 'lv-good';
  const toneOf = v => v > 0.004 ? 'good' : v < -0.004 ? 'bad' : 'muted';
  const remaining = () => M.turnsLeft(S);
  const catName = id => (D.CATEGORIES.find(c => c.id === id) || {}).name;

  function save() { try { localStorage.setItem(SAVE_KEY, M.serialize(S)); } catch (e) { /* stockage indisponible */ } }
  function loadSave() { try { const raw = localStorage.getItem(SAVE_KEY); return raw ? M.deserialize(raw) : null; } catch (e) { return null; } }
  function clearSave() { try { localStorage.removeItem(SAVE_KEY); } catch (e) { /* rien */ } }

  function toast(msg) {
    ui.toast = msg; renderToast();
    clearTimeout(toast.t); toast.t = setTimeout(() => { ui.toast = null; renderToast(); }, 3200);
  }

  // ------------------------------------------------------------------ graphiques
  function lineChart(series, opt = {}) {
    const W = 600, H = opt.h || 180, P = { l: 34, r: 10, t: 10, b: 20 };
    const n = opt.n || Math.max(2, ...series.map(s => s.values.length + (s.offset || 0)));
    const min = opt.min ?? 0, max = opt.max ?? 1;
    const x = i => P.l + (i / (Math.max(n - 1, 1))) * (W - P.l - P.r);
    const y = v => P.t + (1 - (v - min) / (max - min)) * (H - P.t - P.b);
    let g = '';
    (opt.ticks || [min, (min + max) / 2, max]).forEach(t => {
      g += `<line class="grid" x1="${P.l}" x2="${W - P.r}" y1="${y(t)}" y2="${y(t)}"/><text x="${P.l - 6}" y="${y(t) + 3}" text-anchor="end">${opt.fmt ? opt.fmt(t) : t}</text>`;
    });
    if (opt.ref != null) g += `<line class="ref" x1="${P.l}" x2="${W - P.r}" y1="${y(opt.ref)}" y2="${y(opt.ref)}"/>`;
    (opt.markers || []).forEach(m => {
      if (m.i < n) g += `<line x1="${x(m.i)}" x2="${x(m.i)}" y1="${P.t}" y2="${H - P.b}" stroke="var(--accent)" stroke-width="1" opacity=".5"/><text x="${x(m.i) + 3}" y="${P.t + 9}">${esc(m.label)}</text>`;
    });
    (opt.xlabels || []).forEach(l => { if (l.i < n) g += `<text x="${x(l.i)}" y="${H - 5}" text-anchor="middle">${esc(l.label)}</text>`; });
    series.forEach(s => {
      if (!s.values.length) return;
      const o = s.offset || 0;
      const p = s.values.map((v, i) => `${x(i + o).toFixed(1)},${y(Math.max(min, Math.min(max, v))).toFixed(1)}`);
      if (s.area) g += `<path d="M${p[0]} L${p.join(' L')} L${x(s.values.length - 1 + o)},${y(min)} L${x(o)},${y(min)} Z" fill="${s.color}" opacity=".12"/>`;
      g += `<polyline points="${p.join(' ')}" fill="none" stroke="${s.color}" stroke-width="${s.w || 2.2}" stroke-linejoin="round" stroke-linecap="round"${s.dash ? ' stroke-dasharray="6 5"' : ''}/>`;
      const last = s.values.length - 1;
      if (!s.noDot) g += `<circle cx="${x(last + o)}" cy="${y(Math.max(min, Math.min(max, s.values[last])))}" r="4" fill="${s.color}"/>`;
    });
    return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(opt.label || 'Graphique')}">${g}</svg>`;
  }

  function hemicycle(factions) {
    const rows = 9, R0 = 120, R1 = 280, cx = 300, cy = 300;
    const radii = Array.from({ length: rows }, (_, i) => R0 + (R1 - R0) * i / (rows - 1));
    const sumR = radii.reduce((a, r) => a + r, 0);
    const counts = radii.map(r => Math.round(M.SEATS * r / sumR));
    counts[rows - 1] += M.SEATS - counts.reduce((a, c) => a + c, 0);
    const seats = [];
    radii.forEach((r, i) => {
      for (let k = 0; k < counts[i]; k++) {
        const a = Math.PI - Math.PI * (k / (counts[i] - 1));
        seats.push({ a, x: cx + r * Math.cos(a), y: cy - r * Math.sin(a) });
      }
    });
    seats.sort((p, q) => q.a - p.a);
    const order = [...factions].sort((a, b) => (a.ideo.econ + a.ideo.social * 0.3) - (b.ideo.econ + b.ideo.social * 0.3));
    let idx = 0, g = '';
    order.forEach(f => {
      for (let k = 0; k < f.seats && idx < seats.length; k++, idx++) {
        const s = seats[idx];
        g += `<circle cx="${s.x.toFixed(1)}" cy="${s.y.toFixed(1)}" r="6.2" fill="${f.color}" ${f.role === 'opposition' ? 'opacity=".5"' : ''}/>`;
      }
    });
    const gov = factions.filter(f => f.role !== 'opposition').reduce((a, f) => a + f.seats, 0);
    g += `<text x="${cx}" y="${cy - 30}" text-anchor="middle" font-size="54" font-weight="800">${gov}</text>`;
    g += `<text x="${cx}" y="${cy - 6}" text-anchor="middle" font-size="15" style="fill:var(--muted)">sièges de la majorité · ${M.MAJORITY} requis</text>`;
    return `<svg class="hemi" viewBox="0 0 600 310" role="img" aria-label="Composition du Parlement">${g}</svg>`;
  }

  // ------------------------------------------------------------------ petits composants
  const initials = n => n.split(' ').map(x => x[0]).join('');
  const AV = ['#1D3DCC', '#2FA36B', '#D94A64', '#E5A53A', '#7B5BD6', '#2BB3B1', '#C0603A'];
  function avatar(m, size = '') {
    const h = [...m.name].reduce((a, c) => a + c.charCodeAt(0), 0);
    return `<span class="avatar ${size}" style="background:${AV[h % AV.length]}" aria-hidden="true">${esc(initials(m.name))}</span>`;
  }
  function gauge(label, v) {
    return `<div class="gauge"><span class="small muted">${label}</span><span class="meter ${lvlClass(v)}"><i style="width:${v * 100}%"></i></span><span class="num small">${Math.round(v * 100)}</span></div>`;
  }
  function fxRow(label, v, scale) {
    const w = Math.min(50, Math.abs(v) / scale * 50);
    return `<div class="fx"><span>${esc(label)}</span><span class="bar2"><i style="${v >= 0 ? `left:50%;width:${w}%;background:var(--good)` : `right:50%;width:${w}%;background:var(--bad)`}"></i></span><span class="num ${toneOf(v)}">${pts(v)}</span></div>`;
  }
  function partsList(parts, scale) {
    const rows = parts.filter(p => p.kind !== 'base' && Math.abs(p.value) > 0.002).sort((a, b) => b.value - a.value);
    return `<div class="parts">${rows.map(p => fxRow(p.label, p.value, scale)).join('')}</div>`;
  }

  // ------------------------------------------------------------------ bandeau + navigation
  const NAV = [
    { id: 'plateau', name: 'Plateau', icon: 'dashboard', main: 1 },
    { id: 'entreprises', name: 'Entreprises', icon: 'industrie', main: 1 },
    // onglet Pays mis de côté pour l'instant (PAYS_ON)
    { id: 'parlement', name: 'Parlement', icon: 'parliament' },
    { id: 'ligne', name: 'Ligne politique', icon: 'compass' },
    // { id: 'toile', name: 'Toile des causes', icon: 'network' }, // mise de côté pour l'instant
    { id: 'stats', name: 'Statistiques', icon: 'stats' },
    { id: 'opinion', name: 'Opinion', icon: 'opinion' },
    { id: 'budget', name: 'Budget', icon: 'budget' },
    { id: 'gouvernement', name: 'Gouvernement', icon: 'cabinet' },
    { id: 'monde', name: 'Europe et monde', icon: 'globe' }
  ];
  const NAV_OPP = [{ id: 'opposition', name: 'Opposition', icon: 'megaphone', main: 1 }, { id: 'parlement', name: 'Parlement', icon: 'parliament', main: 1 }, { id: 'stats', name: 'Statistiques', icon: 'stats' }, { id: 'budget', name: 'Budget de l’État', icon: 'budget' }];
  const navList = () => S && S.mode === 'opp' ? NAV_OPP : NAV;
  function header() {
    const fin = M.finances(S);
    const ratio = S.debt / S.gdp;
    const rem = remaining();
    return `
    <header class="band"><div class="band-inner gutter">
      <div class="brand"><b>Mandat</b><span>${esc(M.countryName())} · ${esc(M.quarterLabel(S.turn))} · mandat ${S.term}${S.leader && S.leader !== 'Vous' ? ' · ' + esc(S.leader) : ''}</span></div>
      <button class="party-chip" data-action="view" data-id="${S.mode === 'opp' ? 'opposition' : 'ligne'}" style="--pc:${M.party(S, S.mode === 'opp' ? S.me : S.partyId).color}" title="${S.mode === 'opp' ? 'Votre parti, dans l’opposition' : 'Cohérence avec la ligne du parti'}"><i></i><span><b>${esc(M.party(S, S.mode === 'opp' ? S.me : S.partyId).short)}</b><small>${S.mode === 'opp' ? 'dans l’opposition' : esc(M.party(S, S.partyId).spectrum)}</small></span>${S.mode === 'opp' ? '' : `<span class="coh-mini ${M.coherence(S) >= 0.6 ? 'good' : M.coherence(S) >= 0.4 ? 'warn' : 'bad'}">${Math.round(M.coherence(S) * 100)}</span>`}</button>
      <div class="ticker">
        <div class="tick"><span class="k">Note</span><span class="v ${S.macro.rating >= 4 ? 'down' : S.macro.rating <= 1 ? 'up' : ''}">${D.RATINGS[S.macro.rating]}</span></div>
        <div class="tick"><span class="k">Inflation</span><span class="v ${S.macro.infl > 0.04 ? 'down' : ''}">${nf1.format(S.macro.infl * 100)}<small>%</small></span></div>
        <div class="tick"><span class="k">Solde${S.eu && S.eu.edp ? ` <em class="edp-tag ${S.eu.edp.strikes >= 2 ? 'bad' : ''}" title="Procédure européenne pour déficit excessif${S.eu.edp.strikes ? ' : ' + (S.eu.edp.strikes >= 2 ? 'sanctions en cours' : 'mise en demeure') : ''}">UE</em>` : ''}</span><span class="v ${fin.balance < 0 ? 'down' : 'up'}">${sign(fin.balance, md)}</span></div>
        <div class="tick"><span class="k">Dette</span><span class="v ${ratio > 1.3 ? 'down' : ''}">${pct(ratio)}<small>du PIB</small></span></div>
        ${S.mode === 'opp' ? `<div class="tick cap" title="Points d’action : ils se rechargent de 3 chaque trimestre (6 au plus)."><span class="k">${I('megaphone')} Points d’action</span><span class="v">${S.opp.ap}<small>/6</small></span></div>` : `<div class="tick cap" title="${esc('Capital politique : ' + nf0.format(S.capital) + ' sur ' + M.CAP_MAX + '. Il paie les lois et les gestes politiques.' + (S.capParts ? '\nGain du dernier trimestre :\n' + S.capParts.map(x => (x[1] >= 0 ? '+' : '−') + nf1.format(Math.abs(x[1])) + '  ' + x[0]).join('\n') : ''))}"><span class="k">${I('capital')} Capital politique</span><span class="v">${nf0.format(S.capital)}<small>/${M.CAP_MAX}</small></span></div>`}
      </div>
      <div class="clock" title="Trimestres avant l’élection">
        <span class="k">Élection dans ${rem} trimestre${rem > 1 ? 's' : ''}</span>
        <span class="pips" style="--n:${Math.max(rem, Math.min(24, S.electionTurn - (S.termStart || 0)))}">${(n => Array.from({ length: n }, (_, i) => `<i class="${i < Math.max(0, n - rem) ? 'on' : ''}"></i>`).join(''))(Math.max(rem, Math.min(24, S.electionTurn - (S.termStart || 0))))}</span>
      </div>
      <button class="btn-end" data-action="end-turn" ${S.gameOver ? 'disabled' : ''}>Fin du trimestre</button>
    </div>
    <nav class="toolbar gutter" aria-label="Sections">
      ${M.inCampaign(S) ? `<button class="tool hot" data-action="view" data-id="campagne" aria-current="${ui.view === 'campagne' ? 'page' : 'false'}">${I('megaphone')}<span>Campagne</span></button>` : ''}
      ${navList().filter(n => n.main).map(n => { const pend = n.id === 'pays' ? M.pendingUnseen(S) : 0; return `<button class="tool tool-main" data-action="view" data-id="${n.id}" aria-current="${ui.view === n.id ? 'page' : 'false'}" ${pend ? `title="${pend} décision${pend > 1 ? 's' : ''} en attente"` : ''}>${I(n.icon)}<span>${n.name}</span>${pend ? `<b class="tool-badge">${pend}</b>` : ''}</button>`; }).join('')}
      <span class="tool-sep" aria-hidden="true"></span>
      ${navList().filter(n => !n.main).map(n => `<button class="tool minor" data-action="view" data-id="${n.id}" aria-current="${ui.view === n.id ? 'page' : 'false'}">${I(n.icon)}<span>${n.name}</span></button>`).join('')}
      <button class="tool compact" data-action="view" data-id="succes" title="Succès" aria-current="${ui.view === 'succes' ? 'page' : 'false'}">${I('trophy')}<span>Succès</span></button>
      <span class="tool-spacer"></span>
      <button class="tool compact" data-action="menu" title="Partie : sauvegarde, nouvelle partie">${I('menu')}<span>Partie</span></button>
    </nav></header>`;
  }

  // ------------------------------------------------------------------ le mode opposition
  function oppSidebar() {
    const O = M.oppStats(S), me = O.meP, hist = O.h;
    const gsort = ui.gSort || 'pop', rows = D.GROUPS.map(g => ({ g, a: O.mine[g.id] || 0 })).sort((a, b) => gsort === 'name' ? a.g.name.localeCompare(b.g.name, 'fr') : b.a - a.a);
    return `<aside class="sidebar ${ui.sideOpen ? 'open' : ''}" aria-label="Intentions de vote">
      <div class="pop"><div class="label">Intentions de vote · premier tour</div>
        <div class="opp-rank"><div class="or-r gov"><span class="or-n"><i style="background:${O.govP.color}"></i>${esc(O.govP.short)} <small>au pouvoir${O.coalition.length ? ' + alliés' : ''}</small></span><span class="or-b"><i style="width:${(O.govShare * 100).toFixed(1)}%;background:${O.govP.color}"></i></span><b class="num">${nf0.format(O.govShare * 100)}</b></div>
        ${O.ranked.map((r, i) => `<div class="or-r ${r.me ? 'me' : ''}"><span class="or-n"><i style="background:${r.color}"></i>${esc(r.short)}${r.me ? ' <small>vous</small>' : r.ally ? ' <small>allié</small>' : ''}</span><span class="or-b"><i style="width:${(r.v * 100).toFixed(1)}%;background:${r.color}"></i></span><b class="num">${nf1.format(r.v * 100)}</b></div>`).join('')}</div>
        ${hist.length > 1 ? lineChart([{ values: hist.map(x => x.me), color: me.color, w: 2.4 }, { values: hist.map(x => x.gov / 3), color: 'var(--muted)', w: 1.4, dash: 1 }], { min: 0, max: 0.3, ref: 0.15, ticks: [0, 0.1, 0.2, 0.3], fmt: v => Math.round(v * 100), h: 150, label: 'Vous (trait plein) et le gouvernement ÷ 3' }) : ''}
      </div>
      <button class="side-toggle" data-action="toggle-side">${ui.sideOpen ? 'Masquer les groupes' : 'Voir les groupes d’électeurs'}</button>
      <div class="side-body"><div class="side-gh"><span class="label">Vos voix par groupe</span><span class="gsort">${[['pop', 'Vote'], ['name', 'A→Z']].map(([k, l]) => `<button class="${gsort === k ? 'on' : ''}" data-action="g-sort" data-id="${k}">${l}</button>`).join('')}</span></div>
        <div class="glist">${rows.map(r => `<button class="gitem" data-action="explain-grp" data-id="${r.g.id}"><span class="gicon">${I(r.g.id)}</span><span class="gname">${esc(r.g.name)}<small class="gn">gouvernement ${nf0.format((M.oppShares(S).govByGroup[r.g.id] || 0) * 100)} %</small></span><span class="num gval">${nf0.format(r.a * 100)}</span><span class="gbar"><i style="width:${Math.min(100, r.a * 300)}%;background:${me.color}"></i></span></button>`).join('')}</div></div>
    </aside>`;
  }
  function viewOpposition() {
    const O = M.oppStats(S), ap = O.ap, rk = O.rank, tab = ui.oppTab || 'agir';
    const need = rk === 1 ? 'Vous êtes la première force d’opposition : au second tour, vous affronterez le gouvernement.' : `Il vous faut dépasser ${esc(O.ranked[0].name)} (${nf1.format(O.ranked[0].v * 100)} %) pour être au second tour.`;
    const hero = `<section class="panel opp-hero" style="--pc:${O.meP.color}"><div class="oh-l"><div class="label">Vous dirigez</div><h2>${esc(O.meP.name)}</h2><p class="small">${esc(need)}</p>
        <p class="small muted">Gouvernement : ${esc(O.govP.name)}${O.coalition.length ? ' et ses alliés' : ''} · ${O.govSeats} sièges sur ${M.SEATS} · élection dans ${O.turnsLeft} trimestre${O.turnsLeft > 1 ? 's' : ''}.</p>
        <div class="oh-base"><small>Vos militants</small><span class="tip-g"><i class="${O.base < 0.35 ? 'bad' : O.base < 0.5 ? 'warn' : ''}" style="width:${(O.base * 100).toFixed(0)}%"></i></span><b class="num">${Math.round(O.base * 100)}</b></div></div>
        <div class="oh-k"><div><small>Vos intentions de vote</small><b>${nf1.format((O.ranked.find(r => r.me) || { v: 0 }).v * 100)} %</b><em>${rk}${rk === 1 ? 're' : 'e'} force d’opposition</em></div><div><small>Le gouvernement</small><b>${nf0.format(O.govShare * 100)} %</b><em>${O.govShare < 0.5 ? 'battable au second tour' : 'encore majoritaire'}</em></div><div><small>Points d’action</small><b>${ap}</b><em>+3 par trimestre</em></div><div><small>Trésorerie du parti</small><b>${nf1.format(O.cash)} M€</b><em>+${nf1.format(O.income)} M€ par trimestre</em></div></div></section>`;
    const chall = O.challenge ? `<div class="nuance on">${I('alert')}<span><b>${esc(O.challenge.name)} conteste votre leadership.</b> Sans congrès, les militants voteront en ${esc(M.quarterLabel(O.challenge.until))} : vos chances ${Math.round(Math.min(0.95, O.base + 0.1) * 100)} %. Convoquer un congrès maintenant les porte à ${Math.round(Math.min(0.95, O.base + 0.25) * 100)} %. <button class="btn sm primary" data-action="opp-congress" ${ap < 2 || O.cash < 3 ? 'disabled' : ''}>Convoquer un congrès · 2 pts, 3 M€</button></span></div>` : '';
    const tabs = [['agir', 'Agir'], ['equipe', 'Contre-gouvernement'], ['programme', 'Programme'], ['fil', 'Le fil']];
    const body = tab === 'equipe' ? oppTeam(O) : tab === 'programme' ? oppProgram(O) : tab === 'fil' ? oppFeed(O) : oppAct(O);
    return `<div class="page opp-page">${hero}${chall}<div class="seg-row ent-tabs">${tabs.map(([k, l]) => `<button class="seg-b ${k === tab ? 'on' : ''}" data-action="opp-tab" data-id="${k}">${l}</button>`).join('')}</div>${body}</div>`;
  }
  const oppBtn = (ap, cost, action, id, label, dis) => `<button class="btn sm ${dis || ap < cost ? '' : 'primary'}" data-action="${action}" data-id="${esc(id)}" ${dis || ap < cost ? 'disabled' : ''}>${label}${cost ? ` · ${cost} pt${cost > 1 ? 's' : ''}` : ''}</button>`;
  function oppAct(O) {
    const AT = M.oppAttackList(S), PC = M.oppPropCands(S), ap = O.ap, CAT = Object.fromEntries(D.MINISTRIES.map(m => [m.id, m]));
    const streetN = { syndicats: 'Syndicats', agriculteurs: 'Agriculteurs', carburant: 'Automobilistes', enseignants: 'Enseignants', soignants: 'Soignants', cheminots: 'Cheminots' };
    const hot = O.hot && M.ISSUE[O.hot], st = O.aiStyle, defc = O.deficit * 100, lineL = O.line < 0.34 ? 'constructive' : O.line > 0.66 ? 'frontale' : 'équilibrée';
    const qag = O.qag, qList = AT.slice(0, 4).map(a => ({ a, o: M.oppQAGOdds(S, a) }));
    const duel = `<div class="cols opp-duel">
        <section class="panel og"><div class="panel-head"><h3>En face : ${esc(O.govP.name)}</h3><p>Le gouvernement est piloté par l’ordinateur. Son style décide de ses budgets et de ses réactions.</p></div>
          <div class="og-st"><span class="og-tag">${esc(st.name)}</span><span class="small">${esc(st.desc)}</span></div>
          <div class="facts tight"><div><span class="label">Déficit</span><b class="${defc > 5 ? 'bad' : defc > 3.5 ? 'warn' : ''}">${nf1.format(defc)} %</b><small>du PIB${defc > 5 ? ' : les électeurs le sanctionnent' : ''}</small></div><div><span class="label">Note de la dette</span><b class="${O.rating >= 4 ? 'bad' : O.rating >= 3 ? 'warn' : ''}">${D.RATINGS[O.rating]}</b><small>${O.rating >= 4 ? 'au bord de la crise de la dette' : O.rating >= 3 ? 'les marchés s’inquiètent' : 'les marchés sont calmes'}</small></div>${O.aiFocus ? `<div><span class="label">Il riposte sur</span><b>${esc((D.MINISTRIES.find(m => m.id === O.aiFocus) || {}).name || '')}</b><small>là où vous l’avez touché</small></div>` : ''}</div>
          ${hot ? `<div class="og-hot">${I(hot.icon)}<span><small>Le sujet du moment</small><b>${esc(hot.name)}</b></span><em>attaques ×1,4</em></div>` : ''}
          <p class="small muted">${O.midDone ? 'Élections de mi-mandat passées.' : `Élections locales de mi-mandat en ${esc(M.quarterLabel(O.midterm))} : un test pour votre parti.`}</p></section>
        <section class="panel"><div class="panel-head"><h3>Votre ligne</h3><p>Constructive : vos amendements et propositions passent mieux, le centre vous écoute, mais vos attaques portent moins et vos rivaux vous disent complaisant. Frontale : vos coups portent, vos militants vibrent, mais les modérés prennent peur.</p></div>
          ${sl('Ligne de l’opposition', O.line, { k: 'oppl', f: 'line', fmt: 'oppl', min: 0, max: 1, step: 0.05, ends: ['constructive', 'frontale'], hint: `Ligne ${lineL} : attaques ×${nf1.format(0.75 + 0.5 * O.line)}, militants ${O.line > 0.5 ? 'galvanisés' : O.line < 0.5 ? 'un peu frustrés' : 'stables'}.` })}
          <div class="label">Questions au gouvernement · une par trimestre, gratuite</div>
          ${qag ? `<div class="oq-res ${qag.win ? 'win' : 'lose'}">${I(qag.win ? 'check' : 'alert')}<span>${qag.win ? `<b>Gagné.</b> ${esc(qag.minister)} est resté sans voix.` : `<b>Perdu.</b> ${esc(qag.minister)} a retourné la question.`} « ${esc(qag.text)} »</span></div>`
            : qList.length ? `<div class="oq-l">${qList.map(({ a, o }) => `<div class="oq"><span><b>${esc(a.text)}</b><small>face à ${esc(o.mn.name)} (${Math.round(o.mn.comp * 100)}) · votre porte-parole ${o.sh ? esc(o.sh.name) + ' (' + Math.round(o.sh.comp * 100) + ')' : '—'}${M.oppHotK(S, a.id) > 1 ? ' · sujet du moment' : ''}</small></span><span class="oq-p num">${Math.round(o.p * 100)} %</span><button class="btn sm primary" data-action="opp-qag" data-id="${esc(a.id)}">Interpeller</button></div>`).join('')}</div>` : '<p class="small muted">Rien à reprocher pour l’instant.</p>'}</section></div>`;
    return duel + `<div class="cols even">
        <section class="panel"><div class="panel-head"><h3>Attaquer le gouvernement</h3><p>Une attaque porte si les chiffres vous donnent raison, et davantage si votre porte-parole du domaine est compétent. Elle s’use si vous la répétez.</p></div>
          ${AT.length ? `<div class="oa-l">${AT.map(a => `<div class="oa"><span class="opp-aw"><i style="width:${Math.min(100, a.w / 1.5 * 100).toFixed(0)}%"></i></span><span><b>${esc(a.text)}</b><small>${Object.keys(a.grp).length ? 'touche les ' + Object.keys(a.grp).map(g => esc(M.GRP[g].name.toLowerCase())).join(', ') : ''}${a.fresh ? '' : ' · déjà utilisée récemment'}</small></span><span class="oa-b">${oppBtn(ap, 1, 'opp-attack', a.id, 'Attaquer')}${oppBtn(ap, 2, 'opp-inquiry', a.id, 'Enquête', !O.inquiryReady.ok)}</span></div>`).join('')}</div>` : '<p class="small muted">Le gouvernement n’offre pas de prise pour l’instant : ses chiffres tiennent.</p>'}
          ${O.inquiry ? `<div class="nuance">${I('laws')}<span>Commission d’enquête en cours : « ${esc(O.inquiry.text)} ». Rapport en ${esc(M.quarterLabel(O.inquiry.until))}.</span></div>` : `<p class="small muted">Une commission d’enquête (2 points) rend son rapport en six mois : accablant si les faits sont solides, pétard mouillé sinon. ${O.inquiryReady.ok ? '' : 'Il faut un cinquième des députés dans l’opposition, et une seule à la fois.'}</p>`}</section>
        <section class="panel"><div class="panel-head"><h3>Proposer une loi</h3><p>Une par trimestre. La majorité rejette souvent, mais une proposition populaire vous fait connaître ; si elle passe, elle s’applique.</p></div>
          ${O.prop ? `<div class="nuance on">${I('ballot')}<span>Déposée : <b>${esc(M.POL[O.prop.pid].name)}</b>, ${esc(M.fmtPol(O.prop.pid, O.prop.from))} → ${esc(M.fmtPol(O.prop.pid, O.prop.to))}. Vote à la fin du trimestre.</span></div>` : ''}
          <div class="op-l">${PC.slice(0, 6).map(c => `<div class="op"><span><b>${esc(M.POL[c.pid].name)}</b><small>${esc(M.fmtPol(c.pid, c.from))} → ${esc(M.fmtPol(c.pid, c.to))}${c.doctrine ? ' · marqueur de votre camp' : ''}</small><small>adoption ${Math.round(c.odds * 100)} % · séduit ${Object.entries(c.grp).filter(([, v]) => v > 0.02).map(([g]) => esc(M.GRP[g].name.toLowerCase())).slice(0, 3).join(', ') || 'peu'}</small></span>${oppBtn(ap, 2, 'opp-prop', c.pid + '|' + c.to, 'Déposer', !!O.prop)}</div>`).join('')}</div></section></div>
      <div class="cols even">
        <section class="panel"><div class="panel-head"><h3>Le terrain</h3><p>Avec l’argent du parti : une tournée cible un groupe, un meeting galvanise les militants et donne de l’élan.</p></div>
          <div class="os-l">${D.GROUPS.map(g => `<button class="btn sm" data-action="opp-tour" data-id="${g.id}" ${O.cash < 2 ? 'disabled' : ''}>${I(g.id)} ${esc(g.name)}</button>`).join('')}</div>
          <p class="small"><button class="btn sm primary" data-action="opp-meeting" ${O.cash < 4 ? 'disabled' : ''}>Grand meeting national · 4 M€</button> <span class="muted">Tournée : 2 M€.</span></p></section>
        <section class="panel"><div class="panel-head"><h3>La rue, la censure, les alliances</h3><p>Manifester fait monter la tension six mois. Une motion par an : adoptée, elle renverse le gouvernement ; rejetée, elle le renforce. Un allié reporte ses voix sur vous au second tour.</p></div>
          ${O.street ? `<div class="nuance on">${I('megaphone')}<span>Vous êtes dans la rue avec les ${esc((streetN[O.street.mov] || '').toLowerCase())} jusqu’à ${esc(M.quarterLabel(O.street.until))}.</span></div>` : `<div class="os-l">${M.OPP_STREET.map(id => oppBtn(ap, 2, 'opp-street', id, esc(streetN[id]))).join('')}</div>`}
          <div class="oc"><span>Le gouvernement compte <b>${O.govSeats}</b> sièges ; il en faut <b>${M.MAJORITY}</b> pour censurer.</span>${oppBtn(ap, 3, 'opp-censure', '', 'Motion de censure', !O.censure.ready)}</div>
          ${O.ally ? `<p class="small">Allié pour le second tour : <b>${esc(M.party(S, O.ally).name)}</b>.</p>` : `<div class="os-l">${O.ranked.filter(r => !r.me).map(r => oppBtn(ap, 1, 'opp-ally', r.id, 'S’allier avec ' + esc(r.short))).join('')}</div>`}</section></div>`;
  }
  function oppTeam(O) {
    const CAT = Object.fromEntries(D.MINISTRIES.map(m => [m.id, m]));
    return `<section class="panel"><div class="panel-head"><h3>Votre contre-gouvernement</h3><p>Un porte-parole par domaine. Compétent, il donne du poids à vos attaques et à vos enquêtes et brille parfois à la télévision ; faible, il commet des gaffes. Remplacer un porte-parole coûte 1 point d’action.</p></div>
      <div class="sh-grid">${Object.entries(O.shadow).map(([cat, p]) => `<div class="sh z-${cat}"><div class="who">${avatar(p)}<div><div class="label">${esc(CAT[cat].name)}</div><b>${esc(p.name)}</b></div></div>${gauge('Compétence', p.comp)}
        <div class="sh-sw">${O.pool.map((c, i) => `<button class="btn sm" data-action="opp-shadow" data-id="${cat}" data-i="${i}" ${O.ap < 1 ? 'disabled' : ''} title="Compétence ${Math.round(c.comp * 100)} %">↔ ${esc(c.name.split(' ')[1] || c.name)} ${Math.round(c.comp * 100)}</button>`).join('')}</div></div>`).join('')}</div>
      <p class="small muted">Candidats disponibles : ${O.pool.map(c => `${esc(c.name)} (${Math.round(c.comp * 100)} %)`).join(', ')}.</p></section>`;
  }
  function oppProgram(O) {
    const PC = M.oppPropCands(S), inP = new Set(O.prog.map(x => x.pid));
    return `<section class="panel"><div class="panel-head"><h3>Votre programme</h3><p>Six mesures au plus, chiffrées et jugées par la Cour des comptes. Le programme pèse de plus en plus à l’approche de l’élection, d’autant plus qu’il est crédible. Le changer sans cesse le décrédibilise ; y mettre les marqueurs de votre camp rassure vos militants.</p></div>
      <div class="facts"><div><span class="label">Coût net</span><b class="${O.progCost > 20 ? 'bad' : ''}">${mdf(Math.abs(O.progCost))}</b><small>${O.progCost >= 0 ? 'de dépenses' : 'd’économies'} par an</small></div><div><span class="label">Crédibilité</span><b class="${O.progCred > 0.85 ? 'good' : O.progCred > 0.5 ? 'warn' : 'bad'}">${Math.round(O.progCred * 100)} %</b><small>${O.progCred > 0.85 ? 'chiffrage jugé sérieux' : 'financement flou'}</small></div><div><span class="label">Poids dans le vote</span><b>${Math.round(O.progW * 100)} %</b><small>monte jusqu’à l’élection</small></div></div>
      ${O.prog.length ? `<div class="op-l">${O.prog.map(x => `<div class="op"><span><b>${esc(x.name)}</b><small>${esc(M.fmtPol(x.pid, x.from))} → ${esc(M.fmtPol(x.pid, x.to))}</small></span><button class="btn sm" data-action="opp-progt" data-id="${x.pid}|${x.to}">Retirer</button></div>`).join('')}</div>` : '<p class="small muted">Programme vide : ajoutez des mesures ci-dessous.</p>'}
      <div class="label">Mesures possibles</div><div class="op-l">${PC.filter(c => !inP.has(c.pid)).map(c => `<div class="op"><span><b>${esc(M.POL[c.pid].name)}</b><small>${esc(M.fmtPol(c.pid, c.from))} → ${esc(M.fmtPol(c.pid, c.to))}${c.doctrine ? ' · marqueur de votre camp' : ''} · séduit ${Object.entries(c.grp).filter(([, v]) => v > 0.02).map(([g]) => esc(M.GRP[g].name.toLowerCase())).slice(0, 3).join(', ') || 'peu'}</small></span><button class="btn sm primary" data-action="opp-progt" data-id="${c.pid}|${c.to}" ${O.prog.length >= 6 ? 'disabled' : ''}>Ajouter</button></div>`).join('')}</div></section>`;
  }
  function oppFeed(O) { return `<section class="panel"><div class="panel-head"><h3>Le fil de votre opposition</h3></div>${O.log.length ? `<ul class="clean pm-log">${O.log.map(l => `<li class="${l.tone}"><small>${esc(M.quarterLabel(l.turn))}</small>${esc(l.text)}</li>`).join('')}</ul>` : '<p class="small muted">Rien encore : à vous de jouer.</p>'}</section>`; }
  // le Parlement vu des bancs de l'opposition
  function viewParlOpp() {
    const O = M.oppStats(S), fs = M.factions(S), ap = O.ap;
    const order = [...fs].sort((a, b) => (a.ideo.econ + a.ideo.social * 0.3) - (b.ideo.econ + b.ideo.social * 0.3));
    const role = f => f.id === S.me ? 'Vous' : f.role === 'gouvernement' ? 'Gouvernement' : f.role === 'coalition' ? 'Majorité' : 'Opposition';
    const center = `<text x="320" y="292" class="hc-big">${O.govSeats}</text><text x="320" y="316" class="hc-sub">sièges de la majorité · ${M.MAJORITY} requis</text>`;
    const bills = S.bills.map(b => { const P = M.POL[b.id], st = O.stance[b.id] || '', sup = M.billSupport(S, b.id, b.to, { levers: b.levers }), am = O.amend[b.id];
      return `<article class="lg other"><header><span class="lw-ic">${I(b.id)}</span><div><b>${esc(P.name)}</b><small>Texte du gouvernement · ${esc(M.fmtPol(b.id, b.from))} → ${esc(M.fmtPol(b.id, b.to))}</small></div></header>
        <div class="ob-r"><span><small>Chances d’adoption</small>${oddsBar(sup.prob)}</span><span class="seg">${[['pour', 'Pour'], ['abstention', 'Abstention'], ['contre', 'Contre']].map(([k, l]) => `<button class="seg-b" aria-pressed="${st === k}" data-action="opp-stance" data-id="${b.id}" data-v="${k}">${l}</button>`).join('')}</span></div>
        ${am ? `<p class="small ${am.accepted ? 'good' : 'muted'}">Votre amendement (${am.kind === 'adoucir' ? 'adoucir la réforme' : 'compenser les perdants'}) a été ${am.accepted ? 'accepté' : 'rejeté'}.</p>` : `<div class="os-l">${oppBtn(ap, 1, 'opp-amend', b.id + '|adoucir', 'Amender : adoucir')}${oppBtn(ap, 1, 'opp-amend', b.id + '|compenser', 'Amender : compenser les perdants')}</div>`}</article>`; }).join('');
    return `<div class="page"><section class="panel parl-stage"><div class="ps-top"><div><small>${esc(M.inst().low)}</small><h2>L’hémicycle vu de l’opposition</h2></div></div>
      <div class="ps-body">${bigHemi(order, 'groups', { center })}
        <div class="ps-side"><div class="pres-list">${order.slice().sort((a, b) => b.seats - a.seats).map(f => `<div class="pres ${f.id === S.me ? 'me' : ''}"><span class="pres-av" style="background:${f.color};color:#fff">${esc(f.short.slice(0, 2))}</span><span class="pres-n"><b>${esc(f.name)}</b><small>${f.seats} députés · ${role(f)}</small></span></div>`).join('')}</div></div></div></section>
      <section class="panel"><div class="panel-head"><h3>Les textes du gouvernement</h3><p>Votre vote compte quand la majorité est courte. Un amendement (1 point) est accepté si le gouvernement a besoin de vos voix, ou parfois s’il est bon : vous votez alors le texte et récoltez le mérite auprès de ceux que vous avez protégés.</p></div>
        ${bills ? `<div class="lg-list">${bills}</div>` : '<p class="small muted">Aucun texte à l’ordre du jour ce trimestre.</p>'}</section>
      ${O.results.length ? `<section class="panel"><div class="panel-head"><h3>Vos propositions de loi</h3></div><ul class="clean pm-log">${O.results.map(r => `<li class="${r.pass ? 'good' : ''}"><small>${esc(M.quarterLabel(r.turn))}</small>${esc(M.POL[r.pid].name)} : ${r.pass ? 'adoptée' : 'rejetée'}</li>`).join('')}</ul></section>` : ''}</div>`;
  }
  function oppReportModal(r) {
    const O = M.oppStats(S), h = O.h, prev = h.length > 1 ? h[h.length - 2] : null, cur = h[h.length - 1];
    const d = prev ? cur.me - prev.me : 0, dg = prev ? cur.gov - prev.gov : 0;
    return `<div class="paper-top"><span class="kicker">${esc(M.quarterLabel(S.turn - 1))} · bilan de l’opposition</span></div><h2>${d >= 0 ? 'Vous progressez' : 'Vous reculez'}</h2>
      <div class="facts"><div><span class="label">Vos intentions de vote</span><b class="${toneOf(d)}">${nf1.format(cur.me * 100)} %</b><small>${d >= 0 ? '+' : '−'}${nf1.format(Math.abs(d) * 100)} pt</small></div><div><span class="label">Le gouvernement</span><b class="${toneOf(-dg)}">${nf0.format(cur.gov * 100)} %</b><small>${dg >= 0 ? '+' : '−'}${nf1.format(Math.abs(dg) * 100)} pt</small></div><div><span class="label">Votre rang</span><b>${O.rank}${O.rank === 1 ? 're' : 'e'}</b><small>dans l’opposition</small></div></div>
      ${r.oppMidterm ? `<div class="label">Élections locales de mi-mandat</div><div class="opp-rank">${r.oppMidterm.ranked.map(x => `<div class="or-r ${x.id === S.me ? 'me' : ''}"><span class="or-n"><i style="background:${x.color}"></i>${esc(x.name)}</span><span class="or-b"><i style="width:${(x.v * 100).toFixed(1)}%;background:${x.color}"></i></span><b class="num">${nf1.format(x.v * 100)}</b></div>`).join('')}</div><p class="small">${r.oppMidterm.d > 0.01 || r.oppMidterm.first ? 'Un succès : trésorerie renflouée (+5 M€), militants galvanisés.' : r.oppMidterm.d < -0.01 ? 'Un revers : vos militants doutent.' : 'Un score stable, sans surprise.'} Le gouvernement est à ${nf0.format(r.oppMidterm.gov * 100)} %.</p>` : ''}
      ${(r.votes || []).length ? `<div class="label">Au Parlement</div><ul class="clean pm-log">${r.votes.map(v => `<li><b class="${v.passed ? '' : 'muted'}">${esc(v.name)}</b> ${v.passed ? 'adopté' : 'rejeté'}</li>`).join('')}</ul>` : ''}
      ${O.log.filter(l => l.turn >= S.turn - 1).length ? `<div class="label">Votre trimestre</div><ul class="clean pm-log">${O.log.filter(l => l.turn >= S.turn - 1).map(l => `<li class="${l.tone}">${esc(l.text)}</li>`).join('')}</ul>` : ''}
      <div class="sheet-actions"><button class="btn primary big" data-action="close-modal">Continuer</button></div>`;
  }
  function oppElectionModal(R_) {
    const win = R_.won;
    return `<div class="paper-top"><span class="kicker">${R_.early ? 'Élections anticipées' : 'Élections législatives'} · ${esc(M.quarterLabel(R_.turn - 1))}</span></div>
      <h2>${win ? 'Vous avez gagné : vous formez le gouvernement' : R_.govWins ? `${esc(R_.govName)} est reconduit` : 'Un autre parti d’opposition l’emporte'}</h2>
      <div class="label">Premier tour</div><div class="opp-rank">${[{ id: R_.govParty, name: R_.govName + ' (gouvernement)', color: M.party(S, R_.govParty).color, v: R_.gov }, ...R_.ranked].map(r => `<div class="or-r ${r.id === S.me || (win && r.id === S.partyId) ? 'me' : ''}"><span class="or-n"><i style="background:${r.color}"></i>${esc(r.name)}</span><span class="or-b"><i style="width:${(r.v * 100).toFixed(1)}%;background:${r.color}"></i></span><b class="num">${nf1.format(r.v * 100)}</b></div>`).join('')}</div>
      <p>Second tour : gouvernement ${nf0.format(R_.r2.gov * 100)} %, ${esc(M.party(S, R_.top).name)} ${nf0.format(R_.r2.opp * 100)} %.</p>
      <p class="small muted">${win ? 'Le jeu continue : vous gouvernez désormais, avec le Plateau, le Parlement et tout le reste. Bonne chance.' : 'Le jeu continue : vous restez dans l’opposition pour un nouveau mandat.'}</p>
      <div class="sheet-actions"><button class="btn primary big" data-action="close-modal">${win ? 'Prendre ses fonctions' : 'Continuer'}</button></div>`;
  }
  // ------------------------------------------------------------------ colonne d’opinion
  function sidebar() {
    if (S.mode === 'opp') return oppSidebar();
    const pl = M.poll(S);
    const h = S.history;
    const shown = S.pollShown ?? S.poll;
    const prev = h.length > 1 ? (h[h.length - 2].pollShown ?? h[h.length - 2].poll) : shown;
    const dp = shown - prev;
    const gs = ui.gSort || 'pop', elect = ((S.demo && S.demo.pop) || 68) * 0.72;
    const rows = D.GROUPS.map(g => ({ g, a: pl.byGroup[g.id], n: (pl.size ? pl.size[g.id] : 0) * elect })).sort((a, b) => gs === 'size' ? b.n - a.n : gs === 'name' ? a.g.name.localeCompare(b.g.name, 'fr') : b.a - a.a);
    const prom = M.promiseStatus(S);
    return `<aside class="sidebar ${ui.sideOpen ? 'open' : ''}" aria-label="Opinion publique">
      <div class="pop">
        ${M.inCampaign(S) ? `<button class="camp-banner" data-action="view" data-id="campagne">${I('megaphone')}<span><b>Campagne électorale</b><small>${S.campaign ? S.campaign.pts - M.campaignUsed(S) : 0} points à dépenser</small></span></button>` : ''}
        <div class="label">Sondages <span class="muted">· marge ±2 pts</span></div>
        <div class="pop-row"><span class="pop-big ${shown >= 0.5 ? 'good' : 'bad'}">${nf1.format(shown * 100)}<small>%</small></span>
          <span class="pop-delta ${toneOf(dp)}">${Math.abs(dp) > 0.0005 ? (dp > 0 ? I('arrowUp') : I('arrowDown')) + nf1.format(Math.abs(dp * 100)) : ''}</span></div>
        <div class="pop-bar"><i style="width:${shown * 100}%"></i><b></b></div>
        <div class="pollsters">${(S.polls || []).map(p => `<span>${esc(p.name)} <b class="num">${nf0.format(p.value * 100)}</b></span>`).join('')}</div>
        ${lineChart([{ values: h.slice(-20).map(x => x.pollShown ?? x.poll), color: 'var(--accent)', area: true }], { min: 0.25, max: 0.75, ref: 0.5, ticks: [0.25, 0.5, 0.75], fmt: v => Math.round(v * 100), h: 200, label: 'Tendance des intentions de vote' })}
      </div>
      <button class="side-toggle" data-action="toggle-side">${ui.sideOpen ? 'Masquer les groupes' : 'Voir les groupes d’électeurs'}</button>
      <div class="side-body">
        <div class="side-gh"><span class="label">Électeurs</span><span class="gsort">${[['pop', 'Vote'], ['size', 'Taille'], ['name', 'A→Z']].map(([k, l]) => `<button class="${gs === k ? 'on' : ''}" data-action="g-sort" data-id="${k}" title="${k === 'pop' ? 'Trier par vote pour vous' : k === 'size' ? 'Trier par nombre d’électeurs' : 'Trier par nom'}">${l}</button>`).join('')}</span></div>
        <div class="glist">${rows.map(r => `<button class="gitem" data-action="explain-grp" data-id="${r.g.id}" data-key="grp:${r.g.id}">
          <span class="gicon">${I(r.g.id)}</span>
          <span class="gname">${esc(r.g.name)}<small class="gn">${nf1.format(r.n)} M d’électeurs</small></span><span class="num gval ${r.a >= 0.5 ? 'good' : 'bad'}">${Math.round(r.a * 100)}</span>
          <span class="gbar"><i style="width:${r.a * 100}%" class="${r.a >= 0.5 ? 'ok' : 'ko'}"></i></span>
        </button>`).join('')}</div>
        ${prom.length ? `<div class="label side-h">Promesses</div><div class="plist">${prom.map(p => `<div class="pitem"><span class="${p.kept ? 'good' : 'warn'}">${I(p.kept ? 'check' : 'star')}</span><span><b>${esc(p.name)}</b><small>${esc(p.goal)}</small><span class="gbar"><i style="width:${p.progress * 100}%" class="${p.kept ? 'ok' : 'mid'}"></i></span></span></div>`).join('')}</div>` : ''}
      </div>
    </aside>`;
  }

  // ------------------------------------------------------------------ vue : plateau
  function dial(i, t) {
    const v = S.ind[i.id], tg = t[i.id], d = tg - v;
    return `<button class="dial ${lvlClass(v)}" data-action="explain-ind" data-id="${i.id}" data-key="ind:${i.id}" style="--v:${v.toFixed(3)};--t:${tg.toFixed(3)}">
      <span class="ring"><span class="ring-in">${I(i.id)}</span><span class="ring-target"></span></span>
      <span class="dial-val num">${Math.round(v * 100)}<span class="dial-trend ${d > 0.01 ? 'good' : d < -0.01 ? 'bad' : 'muted'}">${d > 0.01 ? I('arrowUp') : d < -0.01 ? I('arrowDown') : ''}</span></span>
      <span class="dial-name">${esc(i.name)}${i.stock ? ` <span class="stock-mark" title="Stock : évolue lentement, se reconstruit difficilement">${I('hourglass')}</span>` : ''}</span>
    </button>`;
  }
  function token(p) {
    const lvl = S.pol[p.id], eff = S.eff[p.id];
    const queued = S.bills.find(b => b.id === p.id);
    const levs = M.LEVERS_OF(p.id);
    if (levs.length) {
      const moved = levs.filter(l => Math.abs(S.lev[l.id] - l.start) > 1e-9).length;
      return `<button class="token host ${queued ? 'queued' : ''}" data-action="open-policy" data-id="${p.id}" data-key="pol:${p.id}" style="--v:${lvl};--e:${eff}">
        <span class="rk-shape"><span class="rk-in">${I(p.id)}</span></span>
        ${queued ? `<span class="tk-badge" title="Au vote ce trimestre">${I('ballot')}</span>` : M.locksOn(S, p.id).length ? `<span class="tk-badge lk" title="Verrouillé par un engagement">${I('shield')}</span>` : ''}
        ${doctrineOf(p.id) != null ? `<span class="tk-doc ${Math.abs(lvl - doctrineOf(p.id)) <= 0.1 ? 'ok' : ''}" title="Marqueur de votre parti" style="--pc:${M.party(S, S.partyId).color}">${I('target')}</span>` : ''}
        <span class="rk-tag">${levs.length + 1} réglages${moved ? ` · ${moved} modifié${moved > 1 ? 's' : ''}` : ''}</span>
        <span class="tk-name">${esc(p.name)}</span>
        <span class="tk-lvl num">${esc(M.fmtPol(p.id, lvl))}</span>
      </button>`;
    }
    return `<button class="token ${lvl === 0 ? 'off' : ''} ${queued ? 'queued' : ''}" data-action="open-policy" data-id="${p.id}" data-key="pol:${p.id}" style="--v:${lvl};--e:${eff}">
      <span class="tk-ring"><span class="tk-in">${I(p.id)}</span></span>
      ${queued ? `<span class="tk-badge" title="Au vote ce trimestre">${I('ballot')}</span>` : ''}
      ${doctrineOf(p.id) != null ? `<span class="tk-doc ${Math.abs(lvl - doctrineOf(p.id)) <= 0.1 ? 'ok' : ''}" title="Marqueur de votre parti : ${esc(M.fmtPol(p.id, doctrineOf(p.id)))} attendus" style="--pc:${M.party(S, S.partyId).color}">${I('target')}</span>` : ''}
      <span class="tk-name">${esc(p.name)}</span>
      <span class="tk-lvl num">${lvl === 0 && p.u[0] === 0 ? 'inactif' : esc(M.fmtPol(p.id, lvl))}</span>
    </button>`;
  }
  // ------------------------------------------------------------------ les dossiers : des réglages à effet immédiat, posés sur le plateau dans leur domaine
  const DOS = {
    fi: { cat: 'fiscalite', name: 'Fiscalité internationale', icon: 'earth', title: 'Les bénéfices qui partent ailleurs', sub: 'Multinationales, paradis fiscaux, taxe sur le numérique, impôt minimum mondial.' },
    pat: { cat: 'fiscalite', name: 'Patrimoine et héritage', icon: 'piggy', title: 'Ce qui se possède et se transmet', sub: 'Concentration du patrimoine, jeunes propriétaires, héritages.' },
    eg: { cat: 'economie', name: 'Prix des courses', icon: 'pouvoir_achat' },
    tal: { cat: 'economie', name: 'Talents', icon: 'recherche', title: 'Les talents qui partent ou arrivent', sub: 'Chercheurs, médecins, ingénieurs.' },
    mer: { cat: 'securite', name: 'La mer', icon: 'exportations', title: 'La puissance maritime', sub: 'Pêche, marine, éolien en mer, grands fonds, routes maritimes.' },
    noir: { cat: 'fiscalite', name: 'Fraude et travail au noir', icon: 'fraude', title: 'Fraude et travail au noir', sub: 'Économie souterraine, contrôles, statuts simplifiés.' },
    contrats: { cat: 'economie', name: 'Grands contrats', icon: 'handshake', title: 'Les grands contrats d’État à État', sub: 'Appels d’offres internationaux face aux grandes puissances.' },
    polar: { cat: 'institutions', name: 'Polarisation', icon: 'split', title: 'La polarisation du pays', sub: 'Un pays qui se rassemble ou se fracture.' },
    nom: { cat: 'institutions', name: 'Nominations', icon: 'crown', title: 'Les grandes nominations', sub: 'Banque centrale, Trésor, entreprises publiques, audiovisuel, police, renseignement.' },
    medias: { cat: 'institutions', name: 'Médias et presse', icon: 'newspaper', title: 'Médias et presse', sub: 'Audiovisuel public, réseaux sociaux, liberté de la presse.' },
    const: { cat: 'institutions', name: 'Constitution', icon: 'laws', title: 'La Constitution', sub: 'Les règles du jeu : mandat, scrutin, référendums, contre-pouvoirs.' },
    onu: { cat: 'securite', name: 'Votes à l’ONU', icon: 'globe', title: 'Les votes à l’ONU', sub: 'Assemblée générale et Conseil de sécurité.' },
    rens: { cat: 'securite', name: 'Renseignement', icon: 'surveillance', title: 'Renseignement et ingérences', sub: 'Notes des services, opérations, ingérences étrangères.' },
    ordre: { cat: 'securite', name: 'Maintien de l’ordre', icon: 'shield', title: 'Le maintien de l’ordre', sub: 'Doctrine, effectifs, formation, bavures.' }
  };
  function dosInfo(id) {
    if (id === 'fi') { const F = M.fiStats(S); return { v: F.share, val: `${nf0.format(F.share * 100)} % déclarés ailleurs`, alert: F.irr > 0.25, tag: 'dossier' }; }
    if (id === 'pat') { const P = M.patStats(S); return { v: P.top, val: `${nf0.format(P.top * 100)} % aux 10 % les plus riches`, tag: 'dossier' }; }
    if (id === 'eg') { const E = M.egStats(S); return { v: E.R.sat.agri, val: E.open ? 'à négocier' : E.last ? `courses ${E.last.food >= 0 ? '+' : '−'}${nf1.format(Math.abs(E.last.food))} %` : 'chaque hiver', alert: !!E.open, tag: E.open ? 'à signer' : 'dossier' }; }
    if (id === 'tal') { const T = M.talStats(S), c = T.list[0]; return { v: clamp(0.5 + c.net * 10, 0, 1), val: `chercheurs ${c.net >= 0 ? '+' : '−'}${nf1.format(Math.abs(c.net) * 100)} %/an`, alert: !!T.us, tag: T.us ? 'occasion' : 'dossier' }; }
    if (id === 'noir') { const N = M.noirStats(S); return { v: N.inf / 0.3, val: nf1.format(N.inf * 100) + ' % du PIB', alert: N.inf > N.inf0 + 0.01, tag: 'dossier' }; }
    if (id === 'contrats') { const C = M.ctrStats(S); return { v: C.offer ? C.offer.odds.p : 0.5, val: C.offer ? (C.offer.sent ? 'offre remise' : C.offer.clientName) : C.won + ' gagné' + (C.won > 1 ? 's' : ''), alert: !!(C.offer && !C.offer.sent), tag: C.offer && !C.offer.sent ? 'appel d’offres' : 'dossier' }; }
    if (id === 'polar') { const P = M.polarStats(S); return { v: P.v, val: Math.round(P.v * 100) + ' / 100', alert: P.v >= 0.6, tag: P.v >= 0.6 ? 'fracture' : 'dossier' }; }
    if (id === 'nom') { const N = M.nomStats(S); return { v: 0.5, val: N.open ? N.open.N.short + ' à pourvoir' : '7 postes', alert: !!N.open, tag: N.open ? 'à nommer' : 'dossier' }; }
    if (id === 'medias') { const Md = M.medStats(S); return { v: Md.free / 100, val: 'presse ' + Math.round(Md.free) + '/100', alert: Md.free < 65, tag: 'dossier' }; }
    if (id === 'const') { const K = M.constiStats(S); return { v: 0.5, val: K.ricOpen ? 'référendum' : K.ready ? 'révision possible' : 'révisée', alert: !!K.ricOpen, tag: K.ricOpen ? 'référendum' : 'dossier' }; }
    if (id === 'onu') { const U = M.unStats(S); return { v: 0.5, val: U.open ? 'vote ce trimestre' : 'prochain vote ' + M.quarterLabel(U.next), alert: !!(U.open && !U.open.v), tag: U.open ? 'à voter' : 'dossier' }; }
    if (id === 'rens') { const R = M.rensStats(S), G = M.ingStats(S); return { v: R.cap, val: 'capacités ' + Math.round(R.cap * 100), alert: !!(G.cur && !G.cur.resp), tag: G.cur && !G.cur.resp ? 'ingérence' : 'dossier' }; }
    if (id === 'ordre') { const O = M.ordStats(S); return { v: O.doct, val: O.doct < 0.35 ? 'désescalade' : O.doct > 0.65 ? 'fermeté' : 'équilibre', alert: !!(O.bav && O.bav.open), tag: O.bav && O.bav.open ? 'bavure' : 'dossier' }; }
    if (id === 'mer') { const R = M.merStats(S); return { v: R.score, val: `puissance ${nf0.format(R.score * 100)}/100`, alert: !!(R.red && !R.escort), tag: R.red && !R.escort ? 'mer Rouge' : 'dossier' }; }
  }
  function dosTokens(cat) {
    return Object.entries(DOS).filter(([, d]) => d.cat === cat).map(([id, d]) => { const x = dosInfo(id);
      return `<button class="token host dos ${x.alert ? 'alert' : ''}" data-action="open-dos" data-id="${id}" data-key="dos:${id}" style="--e:${clamp(x.v, 0, 1).toFixed(3)}" title="Effet immédiat, sans passer par le Parlement">
        <span class="rk-shape"><span class="rk-in">${I(d.icon)}</span></span>${x.alert ? `<span class="tk-badge" title="À traiter">${I('alert')}</span>` : ''}
        <span class="rk-tag">${esc(x.tag)}</span><span class="tk-name">${esc(d.name)}</span><span class="tk-lvl num">${esc(x.val)}</span></button>`; }).join('');
  }
  // ce que le dossier touche : les mêmes chiffres et les mêmes groupes que ceux qui s'allument au survol sur le plateau
  function dosTouch(id) {
    const g = M.graph(S, 'dos:' + id), live = g.effects.filter(e => e.key && Math.abs(e.value) > 0.0004), idle = g.effects.filter(e => e.key && Math.abs(e.value) <= 0.0004), money = g.effects.find(e => e.money != null);
    const nm = e => e.key.startsWith('ind:') ? nodeName(e.key) : e.name, ic = e => e.key.startsWith('grp:') ? I(e.key.slice(4)) : I(e.key.slice(4));
    return `<div class="dos-touch"><div class="label">Ce que ce dossier touche en ce moment</div>
      ${live.length ? `<div class="fx-list">${live.slice(0, 8).map(e => `<button class="dt-r" data-action="${e.key.startsWith('ind:') ? 'explain-ind' : 'explain-grp'}" data-id="${e.key.slice(4)}" data-key="${e.key}">${fxRow(nm(e), e.value, 0.03)}</button>`).join('')}</div>` : '<p class="small muted">Rien pour l’instant : vos réglages sont ceux du début du mandat.</p>'}
      ${money ? `<p class="small">Budget : <b class="${toneOf(money.money)}">${money.money >= 0 ? '+' : '−'}${mdf(Math.abs(money.money))} par an</b> par rapport au début.</p>` : ''}
      ${idle.length ? `<div class="dt-idle"><small class="muted">Peut aussi toucher :</small>${idle.map(e => `<span class="dt-chip ${e.weight > 0 ? 'pos' : 'neg'}" data-key="${e.key}">${esc(nm(e))}</span>`).join('')}</div>` : ''}</div>`;
  }
  // un réglage qui relève de la loi : sa valeur, et le chemin vers le Parlement
  function lawLever(lid, note) {
    const l = M.LEV[lid]; if (!l) return ''; const v = S.lev[lid], pend = S.bills.find(b => b.id === l.host);
    return `<div class="dos-law"><span class="dl-ic">${I('parliament')}</span><span class="dl-t"><b>${esc(l.name)} : ${esc(M.fmtLev(lid, v))}</b><small>${esc(note || l.desc)}${Math.abs(S.levEff[lid] - v) > l.step * 0.5 ? ` · effet en cours : ${esc(M.fmtLev(lid, S.levEff[lid]))}` : ''}</small></span><button class="btn sm" data-action="open-policy" data-id="${l.host}">${pend ? 'Loi en cours' : 'Changer par la loi'} ›</button></div>`;
  }
  function dosSheet(id) {
    const d = DOS[id]; if (!d) return '';
    const body = id === 'noir' ? noirPanel() : id === 'contrats' ? ctrPanel() : id === 'polar' ? polarPanel() : id === 'nom' ? nomPanel() : id === 'medias' ? medPanel() : id === 'const' ? constPanel() : id === 'onu' ? unPanel() : id === 'rens' ? rensPanel() : id === 'ordre' ? ordPanel() : id === 'fi' ? fiPanel() + nbReactPanel() : id === 'pat' ? patPanel() : id === 'tal' ? entTalents() : id === 'mer' ? viewMer() : '';
    return `<div class="sheet-head"><span class="sheet-icon">${I(d.icon)}</span><div><div class="label">Dossier · ${esc(D.CATEGORIES.find(c => c.id === d.cat).name)}</div><h2>${esc(d.title || d.name)}</h2><p class="small muted">${esc(d.sub || '')} Les réglages du gouvernement s’appliquent dès la fin du trimestre ; ceux qui relèvent de la loi passent par le Parlement.</p></div></div>
      ${dosTouch(id)}
      <div class="dos-body">${body}</div>`;
  }
  const UN_N = { usa: 'États-Unis', ru: 'Royaume-Uni', russie: 'Russie', chine: 'Chine', inde: 'Inde', golfe: 'Golfe', afrique: 'Afrique', latam: 'Amérique latine', asie: 'Japon et Corée' };
  // ------------------------------------------------------------------ l'État en profondeur : fraude, polarisation, nominations, médias, contrats, ONU, renseignement, ordre, Constitution
  const zWhy = (parts, f) => (parts = parts.filter(p => Math.abs(p.value) >= 0.004)).length ? `<div class="why">${parts.slice().sort((a, b) => Math.abs(b.value) - Math.abs(a.value)).map(p => `<div class="why-row"><span class="why-l">${esc(p.label)}</span><span class="num small ${p.value > 0 ? 'bad' : 'good'}">${f(p.value)}</span></div>`).join('')}</div>` : '<p class="small muted">Rien ne bouge pour l’instant.</p>';
  const zWhyGood = (parts, f) => (parts = parts.filter(p => Math.abs(p.value) >= 0.004)).length ? `<div class="why">${parts.slice().sort((a, b) => Math.abs(b.value) - Math.abs(a.value)).map(p => `<div class="why-row"><span class="why-l">${esc(p.label)}</span><span class="num small ${p.value > 0 ? 'good' : 'bad'}">${f(p.value)}</span></div>`).join('')}</div>` : '<p class="small muted">Rien ne bouge pour l’instant.</p>';
  const zPts = v => (v >= 0 ? '+' : '−') + nf1.format(Math.abs(v) * 100) + ' pt';
  const zSign = v => (v >= 0 ? '+' : '−') + nf1.format(Math.abs(v));
  const zChart = (h, f, o) => h.length > 1 ? lineChart([{ values: h.map(x => f(x)), color: o.color || 'var(--accent)', w: 2.4 }], { min: o.min, max: o.max, ticks: o.ticks, h: 110, fmt: o.fmt }) : '<p class="small muted">La courbe apparaîtra dans quelques trimestres.</p>';
  function zHead(name, x) { return x ? `<div class="z-who">${I('user')}<span><small>${esc(name)}</small><b>${esc(x.name)}</b><em>${x.kind === 'fidele' ? 'fidèle' : x.kind === 'ouverture' ? 'ouverture' : x.kind === 'interim' ? 'intérim' : 'haut fonctionnaire'} · compétence ${Math.round(x.comp * 100)} · indépendance ${Math.round((1 - x.loyal) * 100)}</em></span><button class="link" data-action="open-dos" data-id="nom">Nominations ›</button></div>` : ''; }

  function noirPanel() {
    const N = M.noirStats(S), m = N.money, d = N.inf - N.inf0;
    return `<section class="panel z"><div class="panel-head"><h3>L’économie souterraine</h3><p>Travail non déclaré, chiffre d’affaires dissimulé, fraude aux cotisations. Elle grossit quand les prélèvements et les normes pèsent, quand le chômage monte, quand la confiance dans l’État s’effondre ; elle recule avec les contrôles et des statuts simples. Chaque point de PIB qui passe au noir coûte environ ${mdf(0.003 * S.gdp)} de recettes.</p></div>
      <div class="facts"><div><span class="label">Économie souterraine</span><b class="${d > 0.002 ? 'bad' : d < -0.002 ? 'good' : ''}">${nf1.format(N.inf * 100)} % du PIB</b><small>${nf1.format(N.inf0 * 100)} % au début · tend vers ${nf1.format(N.target * 100)} %</small></div>
        <div><span class="label">Recettes ${m.lost >= 0 ? 'retrouvées' : 'perdues'}</span><b class="${m.lost >= 0 ? 'good' : 'bad'}">${mdf(Math.abs(m.lost))}</b><small>par an, par rapport au début</small></div>
        <div><span class="label">Redressements</span><b>${mdf(m.rec)}</b><small>par an · contrôles et statuts : ${mdf(m.cost)}</small></div></div>
      <div class="cols even"><div>${zChart(N.h, x => x.v * 100, { min: 0, max: Math.max(25, Math.ceil(N.inf * 100 / 5) * 5 + 5), ticks: [0, 10, 20], fmt: v => v + ' %' })}
        <div class="label">Ce qui pousse vers le noir</div>${zWhy(N.parts, v => (v >= 0 ? '+' : '−') + nf1.format(Math.abs(v) * 100) + ' pt')}</div>
        <div>${sl('Contrôles fiscaux et sociaux', N.ctrl, { k: 'noir', f: 'ctrl', fmt: 'pct', min: 0, max: 1, step: 0.1, ends: ['moyens actuels', 'contrôles massifs'], hint: `Coûte jusqu’à ${mdf(2.5 * S.gdp / (S.gdp0 || S.gdp))}/an, rapporte des redressements et fait reculer le noir ; les entrepreneurs et les précaires le vivent mal.` })}
          ${sl('Statuts simplifiés (micro-entreprise, chèque emploi)', N.simpl, { k: 'noir', f: 'simpl', fmt: 'pct', min: 0, max: 1, step: 0.1, ends: ['actuels', 'très simples'], hint: 'Déclarer devient facile : moins de noir, mais des cotisations allégées qui coûtent.' })}
          ${sl('Plafond des paiements en espèces', N.cash, { k: 'noir', f: 'cash', fmt: 'zcash', min: 0, max: 1, step: 0.25, ends: ['1 000 €', '200 €'], hint: 'Plus bas, il gêne la fraude… et les retraités, les ruraux, les précaires qui paient en liquide.' })}
          <p class="small"><button class="btn sm" data-action="open-policy" data-id="fraude">Loi sur la lutte contre la fraude ›</button></p></div></div></section>`;
  }
  function polarPanel() {
    const P = M.polarStats(S), v = P.v, lvl = v < 0.35 ? 'apaisé' : v < 0.5 ? 'tendu' : v < 0.65 ? 'divisé' : 'fracturé';
    return `<section class="panel z"><div class="panel-head"><h3>Un pays ${lvl}</h3><p>Quand les camps se replient sur eux-mêmes, tout se grippe : l’opposition vote contre tout, vos alliés se lassent, les partis se radicalisent, la rue s’échauffe et les émeutes deviennent plus probables. La polarisation monte avec les réformes brutales, les inégalités, les réseaux sociaux livrés à eux-mêmes et les ingérences étrangères.</p></div>
      <div class="pz-g"><span class="pz-t"><i style="left:${(v * 100).toFixed(1)}%"></i><b style="left:${(P.target * 100).toFixed(1)}%" title="Tendance"></b></span><span class="pz-l"><small>apaisé</small><small>tendu</small><small>divisé</small><small>fracturé</small></span></div>
      <div class="facts"><div><span class="label">Polarisation</span><b class="${v > 0.6 ? 'bad' : v > 0.48 ? 'warn' : 'good'}">${Math.round(v * 100)}</b><small>sur 100 · tend vers ${Math.round(P.target * 100)}</small></div>
        <div><span class="label">Ce que ça vous coûte</span><b>${v > 0.425 ? '−' + nf0.format((v - 0.42) * 150) + ' %' : 'rien'}</b><small>de voix de l’opposition sur vos textes</small></div></div>
      <div class="cols even"><div>${zChart(P.h, x => x.v * 100, { min: 0, max: 100, ticks: [0, 50, 100], fmt: v => v })}</div>
        <div><div class="label">Ce qui fait monter ou baisser</div>${zWhy(P.parts, v => (v >= 0 ? '+' : '−') + nf0.format(Math.abs(v) * 100))}
          <p class="small"><button class="btn sm primary" data-action="polar-debat" ${P.debatReady && S.capital >= 4 ? '' : 'disabled'}>Lancer un grand débat national · 4 capital</button> <span class="muted">Réunions publiques, cahiers de doléances : la tension retombe un peu. Une fois tous les deux ans.</span></p>
          <p class="small muted">Négocier vos réformes avec le Parlement clive deux fois moins que les imposer ; le passage en force clive beaucoup.</p></div></div></section>`;
  }
  function nomPanel() {
    const N = M.nomStats(S), O = N.open;
    const card = (c, i) => `<div class="nm-c ${c.kind}"><div class="label">${esc({ fidele: 'Un fidèle', techno: 'Un haut fonctionnaire reconnu', ouverture: 'Une personnalité d’ouverture' }[c.kind])}</div><b>${esc(c.name)}</b>${c.party ? `<small>${esc(M.party(S, c.party).name)}</small>` : '<small>sans étiquette</small>'}
      ${gauge('Compétence', c.comp)}${gauge('Indépendance', 1 - c.loyal)}<p class="small muted">${c.kind === 'fidele' ? 'Il appliquera votre ligne sans discuter. La presse criera au copinage.' : c.kind === 'techno' ? 'Compétent et respecté, il n’hésitera pas à vous contredire.' : 'Un geste d’ouverture salué dans le pays ; votre parti grince.'}</p>
      <button class="btn sm primary" data-action="nom-pick" data-i="${i}">Nommer</button></div>`;
    return `${O ? `<section class="panel z nm-open keep"><div class="panel-head"><h3>À nommer : ${esc(O.N.name)}</h3><p>${esc(O.N.what)} Mandat de ${O.N.dur / 4} ans : votre choix vous survivra peut-être. Sans décision avant ${esc(M.quarterLabel(O.until))}, un intérimaire assure la fonction.</p></div><div class="nm-g">${O.cands.map(card).join('')}</div></section>` : ''}
      <section class="panel z"><div class="panel-head"><h3>Les grandes nominations</h3><p>Les dirigeants des institutions et des entreprises publiques restent en place au-delà des élections. Compétents, ils améliorent les résultats de leur maison ; indépendants, ils rassurent les marchés et la presse ; fidèles, ils vous obéissent mais abîment la confiance. Limoger un indépendant fait scandale.</p></div>
        <div class="nm-l">${N.list.map(x => { const h = x.h; return `<div class="nm-r"><span class="nm-ic">${I(x.icon)}</span><span class="nm-t"><small>${esc(x.name)}</small><b>${esc(h.name)}</b><em>${esc({ fidele: 'fidèle', techno: 'haut fonctionnaire', ouverture: 'ouverture', interim: 'intérim' }[h.kind] || '')} · nommé par ${esc(h.by)} · jusqu’en ${esc(M.quarterLabel(h.until))}</em></span>
          <span class="nm-m"><span class="tip-g"><i class="${h.comp < 0.5 ? 'bad' : h.comp < 0.65 ? 'warn' : ''}" style="width:${Math.round(h.comp * 100)}%"></i></span><small>compétence ${Math.round(h.comp * 100)}</small></span>
          <span class="nm-m"><span class="tip-g"><i style="width:${Math.round((1 - h.loyal) * 100)}%"></i></span><small>indépendance ${Math.round((1 - h.loyal) * 100)}</small></span>
          <button class="btn sm" data-action="nom-fire" data-id="${x.id}" ${O || S.capital < 4 ? 'disabled' : ''}>Remplacer · 4</button></div>`; }).join('')}</div>
        ${N.log.length ? `<ul class="clean pm-log">${N.log.map(l => `<li><small>${esc(M.quarterLabel(l.turn))}</small>${esc(l.text)}</li>`).join('')}</ul>` : ''}</section>`;
  }
  function medPanel() {
    const Md = M.medStats(S), d = Md.free - Md.free0;
    return `<section class="panel z"><div class="panel-head"><h3>Médias publics et liberté de la presse</h3><p>Une presse libre vous critique, révèle vos scandales et protège le pays des manipulations ; la mettre au pas vous offre une couverture complaisante, jusqu’au jour où ça se sait. Réguler les réseaux sociaux freine la désinformation et les ingérences, mais trop serrer ressemble à de la censure et irrite Washington.</p></div>
      <div class="facts"><div><span class="label">Liberté de la presse</span><b class="${Md.free < 65 ? 'bad' : d < -1 ? 'warn' : d > 1 ? 'good' : ''}">${Math.round(Md.free)} / 100</b><small>${Math.round(Md.free0)} au début · tend vers ${Math.round(Md.target)}${Md.free < 65 ? ' · Bruxelles s’inquiète' : ''}</small></div>
        <div><span class="label">Audiovisuel public</span><b>${Md.budget >= 0 ? '+' : '−'}${nf0.format(Math.abs(Md.budget) * 100)} %</b><small>${Md.money ? (Md.money > 0 ? 'coûte ' : 'économise ') + mdf(Math.abs(Md.money)) + '/an' : 'budget inchangé'}</small></div></div>
      ${zHead('Président de l’audiovisuel public', Md.head)}
      <div class="cols even"><div>${zChart(Md.h, x => x.v, { min: 40, max: 100, ticks: [40, 70, 100], fmt: v => v })}<div class="label">Ce qui fait bouger l’indice</div>${zWhyGood(Md.parts, v => zSign(v))}</div>
        <div>${sl('Budget de l’audiovisuel public', Md.budget, { k: 'med', f: 'budget', fmt: 'pctS', min: -0.3, max: 0.3, step: 0.05, ends: ['−30 %', '+30 %'], hint: 'Plus de moyens : information, culture, résistance aux fausses nouvelles. Les retraités l’écoutent, les entrepreneurs y voient une dépense.' })}
          ${sl('Régulation des réseaux sociaux', Md.reg, { k: 'med', f: 'reg', fmt: 'lvl5', min: 0, max: 1, step: 0.05, ends: ['laisser-faire', 'régulation stricte'], hint: 'Transparence des algorithmes, retrait des contenus haineux, lutte contre les faux comptes.' })}
          ${sl('Pression du pouvoir sur les rédactions', Md.press, { k: 'med', f: 'press', fmt: 'lvl5', min: 0, max: 1, step: 0.05, ends: ['aucune', 'forte'], hint: 'Coups de fil, accès réservé, menaces de procès : une couverture plus douce, une presse moins libre, et le risque d’un scandale.' })}</div></div></section>`;
  }
  function ctrPanel() {
    const C = M.ctrStats(S), O = C.offer;
    const log = C.log.length ? `<div class="label">Derniers appels d’offres · ${C.won} gagné${C.won > 1 ? 's' : ''}, ${C.lost} perdu${C.lost > 1 ? 's' : ''}</div><ul class="clean pm-log">${C.log.map(l => `<li class="${l.win ? 'good' : ''}"><small>${esc(M.quarterLabel(l.turn))}</small>${esc(l.text)}</li>`).join('')}</ul>` : '';
    if (!O) return `<section class="panel z"><div class="panel-head"><h3>Les grands contrats d’État à État</h3><p>Avions de combat, réacteurs, trains, sous-marins, blé : des pays lancent des appels d’offres où vous affrontez Washington, Pékin, Séoul ou Berlin. Le prix, la technologie transférée, la part produite chez eux, vos exigences sur les droits humains et vos relations décident du vainqueur. Le prochain appel d’offres apparaîtra ici.</p></div>${log}</section>`;
    const G = O.gains, st = O.set;
    return `<section class="panel z ct-o keep"><div class="panel-head"><h3>${esc(O.clientName.charAt(0).toUpperCase() + O.clientName.slice(1))} veut acheter ${esc(O.what)}</h3><p>Un contrat de ${O.val} Md€, environ ${nf0.format(O.jobs * 1000)} emplois pendant des années. Face à vous : ${esc(O.rival)}. ${O.sent ? 'Votre offre est remise : réponse à la fin du trimestre.' : `Offre à remettre avant ${esc(M.quarterLabel(O.until))}.`}</p></div>
      <div class="cols even"><div>${sl('Prix proposé', st.prix, { k: 'ctr', f: 'prix', fmt: 'pctS', min: -0.3, max: 0.2, step: 0.05, ends: ['−30 % (au rabais)', '+20 % (marge)'], dis: O.sent, hint: 'Moins cher, vous gagnez plus souvent mais le contrat rapporte moins.' })}
          ${sl('Transfert de technologie', st.transfert, { k: 'ctr', f: 'transfert', fmt: 'pct', min: 0, max: 1, step: 0.1, ends: ['aucun', 'massif'], dis: O.sent, hint: 'Séduit le client… qui deviendra peut-être votre concurrent dans trois ans.' })}
          ${sl('Production sur place', st.local, { k: 'ctr', f: 'local', fmt: 'pct', min: 0, max: 1, step: 0.1, ends: ['tout chez vous', 'tout chez eux'], dis: O.sent, hint: 'Plus vous produisez chez eux, moins il reste d’emplois chez vous.' })}
          ${O.hr ? sl('Conditions sur les droits humains', st.cond, { k: 'ctr', f: 'cond', fmt: 'pct', min: 0, max: 1, step: 0.1, ends: ['aucune', 'exigeantes'], dis: O.sent, hint: 'Ce régime est contesté : les ONG et une partie de l’opinion vous regardent. Exiger des garanties peut faire perdre le contrat.' }) : ''}
          <label class="fi-tg"><input type="checkbox" data-action="ctr-visite" ${st.visite ? 'checked' : ''} ${O.sent ? 'disabled' : ''}><span><b>Visite du chef de l’État</b><small>Un voyage pour peser dans la décision : 3 de capital politique.</small></span></label></div>
        <div><div class="lw-f"><small>Chances de l’emporter</small>${oddsBar(O.odds.p)}</div>${zWhyGood(O.odds.parts, v => zPts(v))}
          <div class="facts"><div><span class="label">Valeur</span><b>${nf0.format(G.val)} Md€</b><small>sur plusieurs années</small></div><div><span class="label">Emplois chez vous</span><b>${nf0.format(G.jobs * 1000)}</b><small>pendant trois ans</small></div><div><span class="label">Recettes pour l’État</span><b>${mdf(G.state)}</b><small>par an</small></div></div>
          <div class="sheet-actions">${O.sent ? '<span class="pill">Offre remise</span>' : `<button class="btn primary" data-action="ctr-send">Remettre l’offre</button><button class="btn" data-action="ctr-drop">Ne pas répondre</button>`}</div></div></div>${log}</section>`;
  }
  function unPanel() {
    const U = M.unStats(S), O = U.open;
    const log = U.log.length ? `<ul class="clean pm-log">${U.log.map(l => `<li><small>${esc(M.quarterLabel(l.turn))}</small>${esc(l.text)}</li>`).join('')}</ul>` : '';
    if (!O) return `<section class="panel z"><div class="panel-head"><h3>Les votes à l’ONU</h3><p>Plusieurs fois par an, une résolution se vote à l’Assemblée générale ou au Conseil de sécurité. Votre voix vous rapproche d’un camp et vous éloigne d’un autre ; vos électeurs jugent votre cohérence. Prochaine résolution en ${esc(M.quarterLabel(U.next))}.</p></div>${log}</section>`;
    const R = O.R, sel = O.v, P = (O.prev.find(x => x.v === (sel || 'abst')) || {}).P, pl = { 1: 'pour', 0: 'abstention', '-1': 'contre' };
    const votes = [['pour', 'Pour'], ['abst', 'Abstention'], ['contre', 'Contre'], ...(R.cs && U.veto ? [['veto', 'Veto']] : [])];
    return `<section class="panel z un keep"><div class="panel-head"><div class="label">${R.cs ? 'Conseil de sécurité' : 'Assemblée générale'} · vote en fin de trimestre</div><h3>${esc(R.name)}</h3><p>${esc(R.text)}</p></div>
      <div class="un-pos">${Object.entries(R.pos).map(([a, p]) => `<span class="un-c v${p}"><b>${esc(a === 'union' ? 'Vos partenaires européens' : UN_N[a] || a)}</b><small>${pl[p] || (p > 0 ? 'plutôt pour' : 'divisés')}</small></span>`).join('')}</div>
      <div class="seg un-v">${votes.map(([k, l]) => `<button class="seg-b" aria-pressed="${sel === k}" data-action="un-set" data-id="${k}">${l}</button>`).join('')}</div>
      ${P ? `<div class="cols even"><div><div class="label">${sel ? 'Ce que votre vote change' : 'Sans consigne, vous vous abstiendrez'}</div><div class="fx-list">${P.rel.map(r => fxRow(r.name, r.d, 0.06)).join('')}${Math.abs(P.union) > 0.001 ? fxRow('Vos partenaires européens', P.union, 0.06) : ''}${Object.entries(P.grp).filter(([, w]) => Math.abs(w) > 1e-4).map(([g, w]) => fxRow(M.GRP[g].name, w, 0.04)).join('')}</div></div>
        <div><div class="facts"><div><span class="label">Issue probable</span><b class="${P.passes ? 'good' : 'bad'}">${P.passes ? 'adoptée' : P.p5veto || sel === 'veto' ? 'veto' : 'rejetée'}</b><small>${P.yes} pays pour, ${P.no} contre</small></div></div>
          ${R.cs && U.veto ? '<p class="small muted">Membre permanent, vous pouvez opposer votre veto : la résolution tombe, votre poids s’affirme, mais ceux qui la portaient ne l’oublieront pas.</p>' : ''}</div></div>` : ''}${log}</section>`;
  }
  function rensPanel() {
    const R = M.rensStats(S), G = M.ingStats(S), n = R.note;
    const ops = Object.entries(R.ops).map(([k, o]) => `<div class="op"><span><b>${esc(o.name)}</b><small>risque d’être révélée : ${Math.round(R.expo[k] * 100)} %</small></span><button class="btn sm ${R.opDone ? '' : 'primary'}" data-action="rens-op" data-id="${k}" ${R.opDone || S.capital < o.cost ? 'disabled' : ''}>Lancer · ${o.cost}</button></div>`).join('');
    const ing = G.cur ? `<section class="panel z ing keep"><div class="panel-head"><div class="label">Ingérence étrangère détectée</div><h3>${esc(G.cur.W.name)} : ${esc(G.cur.text.toLowerCase())}</h3><p>${G.cur.party ? `Elle profite à ${esc(G.cur.party)}. ` : ''}Depuis ${G.cur.dmg} trimestre${G.cur.dmg > 1 ? 's' : ''}. Chaque réponse a son prix : dénoncer apaise l’opinion, expulser des diplomates dissuade mais expose à des représailles, des sanctions européennes frappent fort, la discrétion évite la crise… sauf si la presse l’apprend.</p></div>
      ${G.cur.resp ? `<p class="small">Réponse choisie : <b>${esc(G.cur.resp === 'discret' ? 'discrétion' : G.cur.resp)}</b>.</p>` : `<div class="os-l"><button class="btn sm primary" data-action="ing-resp" data-id="denoncer">Dénoncer publiquement</button><button class="btn sm" data-action="ing-resp" data-id="expulser">Expulser des diplomates</button><button class="btn sm" data-action="ing-resp" data-id="sanctions" ${G.unionOk ? '' : 'disabled'}>Sanctions européennes</button><button class="btn sm" data-action="ing-resp" data-id="discret">Rester discret</button></div>`}</section>` : '';
    return `${ing}<section class="panel z"><div class="panel-head"><h3>Le renseignement</h3><p>Des services bien dotés déjouent les attentats, repèrent les ingérences étrangères et les cyberattaques, et donnent un avantage dans les grands contrats. Des techniques plus intrusives les rendent plus efficaces, au prix des libertés ; le contrôle parlementaire limite les dérives et les scandales.</p></div>
      <div class="facts"><div><span class="label">Capacités</span><b>${Math.round(R.cap * 100)} / 100</b><small>${R.money > 0.05 ? 'moyens en plus : ' + mdf(R.money) + '/an' : 'moyens actuels'}</small></div>
        <div><span class="label">Ingérences dissuadées</span><b>${Math.round(G.deter * 100)}</b><small>sur 100 · vos ripostes passées</small></div></div>
      ${zHead('Directeur du renseignement intérieur', R.head)}
      ${n ? `<div class="rn-note ${n.w > 0.5 ? 'hot' : ''}"><span class="rn-k">Note des services · ${esc(M.quarterLabel(S.turn))}</span><p>« ${esc(n.text)} »</p><small>Fiabilité estimée : ${Math.round(n.rel * 100)} %. Les services se trompent parfois.</small></div>` : '<p class="small muted">Les services ne signalent rien de saillant ce trimestre.</p>'}
      <div class="cols even"><div>${sl('Moyens supplémentaires', R.budget, { k: 'rens', f: 'budget', fmt: 'mdl', min: 0, max: 1.5, step: 0.1, ends: ['aucun', '1,5 Md€/an'], hint: 'Les recrutements produisent leurs effets en deux ou trois ans.' })}
          ${sl('Techniques intrusives (écoutes, algorithmes)', R.tech, { k: 'rens', f: 'tech', fmt: 'lvl5', min: 0, max: 1, step: 0.05, ends: ['encadrées', 'très larges'], hint: 'Plus efficaces, moins de libertés, plus de risque de scandale.' })}
          ${sl('Contrôle parlementaire des services', R.ctrl, { k: 'rens', f: 'ctrl', fmt: 'lvl5', min: 0, max: 1, step: 0.05, ends: ['faible', 'étroit'], hint: 'Moins de dérives révélées, un peu moins d’efficacité.' })}</div>
        <div><div class="label">Une opération ce trimestre</div><div class="op-l">${ops}</div>
          ${R.log.length ? `<ul class="clean pm-log">${R.log.map(l => `<li><small>${esc(M.quarterLabel(l.turn))}</small>${esc(l.text)}</li>`).join('')}</ul>` : ''}${G.log.length ? `<div class="label">Ingérences passées</div><ul class="clean pm-log">${G.log.map(l => `<li><small>${esc(M.quarterLabel(l.turn))}</small>${esc(l.text)}</li>`).join('')}</ul>` : ''}</div></div></section>`;
  }
  function ordPanel() {
    const O = M.ordStats(S);
    const bav = O.bav && O.bav.open ? `<section class="panel z ing keep"><div class="panel-head"><div class="label">Bavure · ${esc(M.quarterLabel(O.bav.turn))}</div><h3>Un manifestant grièvement blessé : que faites-vous ?</h3><p>Saisir l’inspection et suspendre les policiers apaise la colère mais fâche les syndicats policiers et la droite. Soutenir les forces de l’ordre ravit votre camp et clive le pays.</p></div><div class="os-l"><button class="btn sm primary" data-action="ord-bav" data-id="enquete">Enquête et suspension</button><button class="btn sm" data-action="ord-bav" data-id="soutien">Soutenir les forces de l’ordre</button></div></section>` : '';
    return `${bav}<section class="panel z"><div class="panel-head"><h3>Le maintien de l’ordre</h3><p>Face aux grèves et aux manifestations, la fermeté écourte les mouvements… tant qu’il n’y a pas de bavure, qui les relance et peut embraser les quartiers. La désescalade laisse durer les conflits mais apaise. La formation et les caméras-piétons réduisent les dérapages.</p></div>
      <div class="facts"><div><span class="label">Risque de bavure</span><b class="${O.bavP > 0.08 ? 'bad' : O.bavP > 0.04 ? 'warn' : ''}">${nf0.format(O.bavP * 100)} %</b><small>par trimestre${O.strikes ? ` · ${O.strikes} mouvement${O.strikes > 1 ? 's' : ''} en cours` : ' · aucun mouvement en cours'}</small></div>
        <div><span class="label">Effet sur les grèves</span><b>${O.hold >= 0 ? '+' : '−'}${nf0.format(Math.abs(O.hold) * 100)} pt</b><small>de chances de les voir s’essouffler chaque trimestre</small></div>
        <div><span class="label">Coût</span><b>${mdf(O.money)}</b><small>par an</small></div></div>
      ${zHead('Directeur général de la police', O.head)}
      ${sl('Doctrine', O.doct, { k: 'ord', f: 'doct', fmt: 'doct', min: 0, max: 1, step: 0.05, ends: ['désescalade', 'fermeté'], hint: 'Les conservateurs et les retraités veulent de la fermeté, les jeunes et les progressistes de la retenue.' })}
      ${sl('Effectifs de maintien de l’ordre', O.moyens, { k: 'ord', f: 'moyens', fmt: 'pct', min: 0, max: 1, step: 0.1, ends: ['actuels', '+ 30 %'], hint: 'Jusqu’à 0,8 Md€/an : plus de sécurité, moins de risque d’émeutes.' })}
      ${sl('Formation et caméras-piétons', O.form, { k: 'ord', f: 'form', fmt: 'pct', min: 0, max: 1, step: 0.1, ends: ['actuelles', 'généralisées'], hint: 'Jusqu’à 0,5 Md€/an : divise les bavures par deux.' })}
      ${O.log.length ? `<ul class="clean pm-log">${O.log.map(l => `<li><small>${esc(M.quarterLabel(l.turn))}</small>${esc(l.text)}</li>`).join('')}</ul>` : ''}</section>`;
  }
  function constPanel() {
    const K = M.constiStats(S), C = K.congress;
    const items = Object.entries(K.defs).map(([k, d]) => { const cur = K.cur[k], dr = K.draft[k];
      return `<div class="kz-r"><span class="kz-n"><b>${esc(d.name)}</b><small>aujourd’hui : ${esc((d.opts.find(o => o[0] === cur) || ['', '—'])[1])}</small></span><span class="seg">${d.opts.map(([v, l]) => `<button class="seg-b" aria-pressed="${(dr ?? cur) === v}" data-action="const-draft" data-id="${k}" data-v="${v}">${esc(l)}</button>`).join('')}</span></div>`; }).join('');
    const ric = K.ricOpen ? `<section class="panel z ing keep"><div class="panel-head"><div class="label">Référendum d’initiative citoyenne · ${esc(M.quarterLabel(K.ricOpen.until))}</div><h3>${esc(K.ricOpen.name)} : ${esc(M.fmtPol(K.ricOpen.pid, K.ricOpen.from))} → ${esc(M.fmtPol(K.ricOpen.pid, K.ricOpen.to))}</h3><p>Les citoyens ont réuni les signatures. Faire campagne coûte 2 de capital ; vous perdez gros si votre camp est battu.</p></div>
      <div class="lw-f"><small>Chances du oui</small>${oddsBar(K.ricOpen.odds)}</div><div class="seg">${[[1, 'Faire campagne pour'], [0, 'Rester neutre'], [-1, 'Faire campagne contre']].map(([v, l]) => `<button class="seg-b" aria-pressed="${K.ricOpen.stance === v}" data-action="ric" data-v="${v}">${l}</button>`).join('')}</div></section>` : '';
    return `${ric}<section class="panel z"><div class="panel-head"><h3>Réviser la Constitution</h3><p>Une révision par mandat : au Parlement, il faut les ${K.maj} des voix ; par référendum, les électeurs votent souvent sur vous plus que sur le texte. Changer le mode de scrutin ou la durée du mandat change les règles de vos prochaines élections, et celles de vos successeurs.</p></div>
      <div class="kz-l">${items}</div>
      ${K.items.length ? `<div class="cols even"><div><div class="label">Au Parlement · ${Math.round(C.yes)} voix attendues, ${C.need} requises</div><div class="kz-f">${C.rows.map(r => `<div class="or-r"><span class="or-n"><i style="background:${r.color}"></i>${esc(r.name)}</span><span class="or-b"><i style="width:${Math.round(r.p * 100)}%;background:${r.color}"></i></span><b class="num">${r.seats}</b></div>`).join('')}</div>
          <div class="lw-f"><small>Chances au Parlement</small>${oddsBar(C.p)}</div></div>
        <div><div class="facts"><div><span class="label">Popularité du projet</span><b class="${K.pop > 0.05 ? 'good' : K.pop < -0.05 ? 'bad' : ''}">${K.pop > 0.05 ? 'populaire' : K.pop < -0.05 ? 'impopulaire' : 'partagé'}</b><small>dans l’opinion</small></div></div>
          <div class="lw-f"><small>Chances par référendum</small>${oddsBar(K.ref)}</div>
          <div class="sheet-actions"><button class="btn primary" data-action="const-go" data-id="congres" ${K.ready && S.capital >= 5 ? '' : 'disabled'}>Vote du Parlement · 5</button><button class="btn" data-action="const-go" data-id="referendum" ${K.ready && S.capital >= 8 ? '' : 'disabled'}>Référendum · 8</button></div>
          ${K.ready ? '' : '<p class="small muted">Vous avez déjà révisé la Constitution pendant ce mandat.</p>'}<p class="small muted">Un référendum perdu : désaveu, capital perdu, pays plus divisé.</p></div></div>` : '<p class="small muted">Choisissez ci-dessus ce que vous voulez changer.</p>'}
      ${K.cur.urg ? `<p class="small">Passer une loi en force vous coûte désormais ${K.forceCost} de capital.</p>` : ''}
      ${K.log.length ? `<ul class="clean pm-log">${K.log.map(l => `<li class="${l.ok ? 'good' : ''}"><small>${esc(M.quarterLabel(l.turn))}</small>${esc(l.text)}</li>`).join('')}</ul>` : ''}</section>`;
  }
  function nbReactPanel() {
    const T = S.nbTaxLog || [], C = Object.entries(S.nbCopy || {});
    if (!T.length && !C.length) return `<section class="panel z"><div class="panel-head"><h3>Vos voisins réagissent</h3><p>Si vous baissez votre impôt sur les sociétés, vos voisins finiront par baisser le leur ; si une réforme vous donne un avantage, ils la copieront. Rien pour l’instant.</p></div></section>`;
    return `<section class="panel z"><div class="panel-head"><h3>Vos voisins réagissent</h3><p>La concurrence fiscale et l’imitation rognent vos avantages.</p></div><ul class="clean pm-log">${T.map(x => `<li><small>${esc(M.quarterLabel(x.turn))}</small>${esc(x.name)} baisse son impôt sur les sociétés : ${nf1.format(x.from * 100)} % → ${nf1.format(x.to * 100)} %</li>`).join('')}${C.map(([pid, c]) => `<li><small>${esc(M.quarterLabel(c.turn))}</small>${esc(c.by)} copie votre réforme : ${esc(M.POL[pid].name.toLowerCase())} (attractivité −1,2 pt)</li>`).join('')}</ul></section>`;
  }

  function guideDone() { try { return localStorage.getItem('mandat-guide') === '1'; } catch (e) { return !!ui.guideDone; } }
  function guideCard() {
    if (guideDone() || ui.guideDone) return '';
    const steps = [['dashboard', 'Le plateau', 'Chaque jeton rond est une politique. Cliquez dessus pour la régler : la loi part au Parlement, qui la vote ou non.'],
      ['capital', 'Deux ressources', 'Le capital politique (éclair violet) paie les lois et les gestes politiques. Les milliards (Md€) sont l’argent public : ils creusent le déficit et la dette.'],
      ['industrie', 'Ce trimestre', 'En haut du plateau : ce qui attend votre décision, ce qu’il faut surveiller et l’actualité du monde. Les filières et l’énergie ont leur propre tableau de bord.'],
      ['calendar', 'Fin du trimestre', 'Le bouton jaune fait avancer le temps : les chiffres bougent, les décisions arrivent. Une pastille rouge signale un onglet qui attend une décision.']];
    return `<section class="guide"><div class="guide-h"><b>Comment jouer</b><button class="btn sm" data-action="guide-done">Compris</button></div>
      <ol>${steps.map(([ic, h, d], i) => `<li><span class="g-n">${i + 1}</span><span class="g-ic">${I(ic)}</span><span><b>${h}</b><small>${d}</small></span></li>`).join('')}</ol></section>`;
  }
  // ------------------------------------------------------------------ budget européen 2028-2034
  function mffBar(d) { const other = Math.max(0, 1 - d.pac - d.coh - d.def); return `<span class="mf-bar">${[['pac', d.pac, '#6f9a3a'], ['coh', d.coh, '#2f7fd1'], ['def', d.def, '#7c5cd6'], ['autres', other, '#b0b0b8']].map(([k, v, c]) => `<i style="width:${(v * 100).toFixed(1)}%;background:${c}" title="${k} ${Math.round(v * 100)} %"></i>`).join('')}</span>`; }
  function mffSheet() {
    const F = M.mffStats(S); if (!F) return '<p class="muted">Pas de négociation en cours.</p>';
    if (F.state !== 'open') { const d = F.deal; return `<div class="sheet-head"><span class="sheet-icon">${I('globe')}</span><div><div class="label">Union européenne</div><h2>Budget européen 2028-2034</h2><p class="small muted">${d ? (d.rollover ? 'Faute d’accord, le budget précédent est reconduit.' : `Adopté en ${esc(M.quarterLabel(d.at))} : ${nf2(d.taille)} % du revenu national européen.`) : 'La négociation s’ouvrira bientôt.'}</p></div></div>
      ${d ? `<div class="mf-row"><span>Cadre adopté</span>${mffBar(d)}<b class="num ${toneOf(F.now ? F.now.net : 0)}">${F.now ? mdS(F.now.net) : '—'}</b></div>` : ''}`; }
    const P = F.P, v = F.set, pc = x => nf0.format(x * 100) + ' %';
    const col = (label, d, m, cls) => `<div class="mf-row ${cls || ''}"><span>${label}<small>${nf2(d.taille)} % du revenu national</small></span>${mffBar(d)}<b class="num ${toneOf(m.net)}">${mdS(m.net)}</b></div>`;
    return `<div class="sheet-head"><span class="sheet-icon">${I('globe')}</span><div><div class="label">Conseil européen · ${esc(M.quarterLabel(F.next))}${F.round ? ` · ${F.round + 1}e sommet` : ''}</div><h2>Le budget européen 2028-2034</h2><p class="small muted">Sept ans d’argent commun, décidés à l’unanimité des 27 : sa taille, ce qui va à l’agriculture, aux régions, à la défense et à l’industrie, et ce que chaque pays verse. Sans accord après trois sommets, l’ancien budget est reconduit.</p></div></div>
      <div class="mf-leg"><span><i style="background:#6f9a3a"></i>Agriculture (PAC)</span><span><i style="background:#2f7fd1"></i>Cohésion des régions</span><span><i style="background:#7c5cd6"></i>Défense et industrie</span><span><i style="background:#b0b0b8"></i>Recherche, migrations, administration</span><b>Votre solde net par an</b></div>
      ${col('Budget actuel', { taille: 1.12, pac: 0.31, coh: 0.30, def: 0.08 }, P.now)}${col('Ce que veulent les autres', P.C, P.cons)}${col('Votre proposition', v, P.mine, 'me')}${col('Accord probable', P.deal, P.dealM, 'deal')}
      <div class="mf-sl">${sl('Taille du budget', v.taille, { k: 'mff', f: 'taille', fmt: 'mf_t', min: 0.9, max: 1.4, step: 0.02, ends: ['0,9 % (frugal)', '1,4 % (ambitieux)'] })}
        ${sl('Part de l’agriculture', v.pac, { k: 'mff', f: 'pac', fmt: 'pct', min: 0.15, max: 0.4, step: 0.01, ends: ['15 %', '40 %'] })}
        ${sl('Part de la cohésion des régions', v.coh, { k: 'mff', f: 'coh', fmt: 'pct', min: 0.15, max: 0.4, step: 0.01, ends: ['15 %', '40 %'] })}
        ${sl('Part de la défense et de l’industrie', v.def, { k: 'mff', f: 'def', fmt: 'pct', min: 0.03, max: 0.3, step: 0.01, ends: ['3 %', '30 %'] })}
        ${sl('Réclamer un rabais sur votre contribution', v.rabais, { k: 'mff', f: 'rabais', fmt: 'mf_r', min: 0, max: 1, step: 0.1, ends: ['non', 'fermement'] })}
        ${sl('Votre fermeté', v.ferme, { k: 'mff', f: 'ferme', fmt: 'mf_f', min: 0, max: 1, step: 0.1, ends: ['chercher le compromis', 'menacer du veto'] })}</div>
      <div class="lw-f"><small>Chances d’un accord à ce sommet</small>${oddsBar(P.p)}</div>
      <p class="small">Votre poids dans le compromis : <b>${nf0.format(P.w * 100)} %</b> (taille de votre économie, crédibilité, fermeté). Plus vous êtes ferme, plus l’accord vous ressemble, mais plus le risque de blocage monte, et vos partenaires s’en souviendront.</p>
      <p class="small muted">S’il est adopté, le nouveau budget s’applique dès 2028 : vos versements et vos fonds changent dans le budget de l’État, l’agriculture, les régions et l’industrie en ressentent les effets.</p>`;
  }
  // ------------------------------------------------------------------ Conseil des ministres
  function fxChips(o) {
    const a = [...Object.entries(o.fx || {}).filter(([, w]) => Math.abs(w) > 1e-4).map(([k, w]) => `<span class="lw-fx ${w > 0 ? 'good' : 'bad'}">${w > 0 ? '▲' : '▼'} ${esc(M.IND[k].name)}</span>`),
      ...Object.entries(o.grp || {}).filter(([, w]) => Math.abs(w) > 1e-4).map(([g, w]) => `<span class="lw-gr ${w > 0 ? "good" : "bad"}">${w > 0 ? '☺' : '☹'} ${esc((D.GROUPS.find(x => x.id === g) || {}).name || g)}</span>`),
      ...Object.entries(o.rel || {}).filter(([, w]) => Math.abs(w) > 1e-4).map(([p, w]) => `<span class="lw-fx ${w > 0 ? 'good' : 'bad'}">${w > 0 ? '▲' : '▼'} relation ${esc(M.POW[p].name)}</span>`)];
    return a.length ? `<div class="cm-fx">${a.join('')}</div>` : '';
  }
  function councilSheet() {
    const C = M.councilStats(S); if (!C) return '<p class="muted">Pas de Conseil des ministres en cours.</p>';
    const tot = C.items.reduce((a, x) => a + x.now.money * (x.v > 0 ? 1 : 0), 0);
    return `<div class="sheet-head"><span class="sheet-icon">${I('cabinet')}</span><div><div class="label">Conseil des ministres · ${esc(M.quarterLabel(C.turn))}</div><h2>Les arbitrages du trimestre</h2><p class="small muted">Vos ministres vous soumettent ${C.items.length} dossiers. Réglez chaque curseur : à zéro, vous ne faites rien. Vos choix s’appliquent en fin de trimestre.</p></div></div>
      <div class="cm-list">${C.items.map(x => { const m = x.minister && S.cabinet[x.cat], o = x.v > 0 ? x.now : x.full, dir = x.now.money;
        return `<article class="cm ${x.v > 0 ? 'on' : ''}"><header>${m ? avatar(m, 'xs') : `<span class="br-ic">${I(x.cat)}</span>`}<span><small>${m ? esc(m.name) + ' · ' : ''}${esc((D.CATEGORIES.find(c => c.id === x.cat) || {}).name || '')}</small><b>${esc(x.title)}</b></span></header>
          <p>${esc(x.text)}</p>
          ${sl(x.v > 0 ? 'Votre arbitrage' : 'Ne rien faire pour l’instant', x.v, { k: 'cm', f: x.id, fmt: 'cm_' + x.id, min: 0, max: x.max, step: x.step, ends: ['rien', String(x.max).replace('.', ',') + x.unit] })}
          <div class="cm-eff"><span class="cm-money ${dir > 0.01 ? 'bad' : dir < -0.01 ? 'good' : ''}">${x.v > 0 ? (dir > 0 ? `Coût : ${mdf(dir)} par an` : `Rapporte ${mdf(-dir)} par an`) + ` pendant ${x.now.dur >= 8 ? x.now.dur / 4 + ' ans' : x.now.dur + ' trimestres'}` : `<span class="muted">${esc(x.none)}</span>`}</span>${x.v > 0 ? '' : '<small class="muted">Au maximum :</small>'}</div>
          ${fxChips(o)}</article>`; }).join('')}</div>
      <p class="small ${tot > 0.05 ? '' : 'muted'}">${tot > 0.05 ? `Au total, vos arbitrages coûtent ${mdf(tot)} par an au budget.` : 'Aucun arbitrage réglé pour l’instant.'} Les dossiers non tranchés sont clos sans mesure à la fin du trimestre.</p>`;
  }
  // ------------------------------------------------------------------ sommets
  function summitSheet() {
    const U = M.summitStats(S); if (!U) return '<p class="muted">Pas de sommet ce trimestre.</p>';
    const P = U.P;
    return `<div class="sheet-head"><span class="sheet-icon">${I('globe')}</span><div><div class="label">${esc(M.quarterLabel(U.turn))} · ${esc(U.place)}</div><h2>${esc(U.S.name)}</h2><p class="small muted">${esc(U.S.text)}</p></div></div>
      ${P.check ? `<div class="nuance ${P.check.kept ? '' : 'on'}">${I(P.check.kept ? 'check' : 'alert')}<span><b>${P.check.kept ? 'Votre engagement précédent est tenu' : 'Votre engagement précédent n’est pas tenu'}</b> : ${esc(P.check.text)} ${P.check.kept ? 'Votre crédibilité en sortira renforcée.' : 'Vos partenaires vous le feront payer.'}</span></div>` : ''}
      <div class="sm-sl">${U.S.sl.map(x => sl(x.name, U.set[x.k], { k: 'sm', f: x.k, fmt: 'sm_' + x.k, min: x.min, max: x.max, step: x.step, ends: x.ends })).join('')}</div>
      <div class="lw-f"><small>Chances que le communiqué final reprenne vos positions</small>${oddsBar(P.p)}</div>
      <ul class="sm-lines">${P.lines.map(l => `<li>${esc(l)}</li>`).join('')}</ul>
      ${fxChips({ grp: P.grp, rel: P.rel })}
      ${P.money > 0.01 ? `<p class="small">Coût : <b>${mdf(P.money * S.gdp / (S.gdp0 || S.gdp))}</b> par an pendant quatre ans.</p>` : ''}
      <p class="small muted">Le sommet a lieu en fin de trimestre avec ces réglages. Un communiqué favorable renforce votre crédibilité internationale, qui pèse dans toutes vos négociations.</p>`;
  }
  // ------------------------------------------------------------------ calendrier du monde
  function calSheet() {
    const W = M.worldCalStats(S);
    return `<div class="sheet-head"><span class="sheet-icon">${I('calendar')}</span><div><div class="label">Le monde</div><h2>Le calendrier du monde</h2><p class="small muted">Les grands rendez-vous qui vont peser sur vous, annoncés à l’avance, et le prix du pétrole.</p></div></div>
      <div class="facts"><div><span class="label">Baril de Brent</span><b>${nf0.format(W.oil)} $</b><small>${W.oil > 95 ? 'cher : carburants et chauffage pèsent' : W.oil < 65 ? 'bon marché' : 'prix habituel'}</small></div></div>
      ${W.oilHist.length > 1 ? `<div class="label">Le baril, trimestre par trimestre</div>${(() => { const sc = niceScale(W.oilHist.concat([75])); return lineChart([{ values: W.oilHist, color: 'var(--c-economie)', area: true }], { min: sc.min, max: sc.max, ticks: sc.ticks, ref: 75, h: 110, fmt: v => nf0.format(v) + ' $' }); })()}` : ''}
      <div class="label">À venir</div><div class="cal-list">${W.next.length ? W.next.map(E => `<div class="cal-i"><span class="cal-d">${esc(M.quarterLabel(E.turn))}</span><span><b>${esc(E.name)}</b><small>${esc(E.text)}</small>${E.out ? `<small class="muted">Issues possibles : ${E.out.map(o => esc(o.name.toLowerCase())).join(' ; ')}.</small>` : ''}</span></div>`).join('') : '<p class="small muted">Rien d’annoncé dans les deux prochaines années.</p>'}</div>
      ${W.past.length ? `<div class="label">Ce qui s’est passé</div><div class="cal-list">${W.past.map(E => `<div class="cal-i past"><span class="cal-d">${esc(M.quarterLabel(E.turn))}</span><span><b>${esc(E.name)} : ${esc(E.res.charAt(0).toLowerCase() + E.res.slice(1))}</b><small>${esc(E.text)}</small></span></div>`).join('')}</div>` : ''}`;
  }
  // ------------------------------------------------------------------ « Ce trimestre » : à décider, à surveiller, le monde
  const START_Y = () => +((M.quarterLabel(S.turn).match(/\d{4}/) || [2027])[0]);
  function briefBoard() {
    const use = M.investExtra(S) / M.investCapacity(S), sits = Object.keys(S.situations).map(id => M.SIT[id]);
    const row = (o) => `<button class="br-i ${o.tone || ''}" data-action="${o.action}" data-id="${esc(o.id || '')}" ${o.key ? `data-key="${esc(o.key)}"` : ''}><span class="br-ic">${I(o.icon)}</span><span class="br-t"><b>${esc(o.title)}</b>${o.sub ? `<small>${esc(o.sub)}</small>` : ''}</span>${o.gauge != null ? `<span class="br-g"><i style="width:${Math.round(Math.min(1, o.gauge) * 100)}%"></i><em class="num">${Math.round(o.gauge * 100)} %</em></span>` : '<span class="br-arr">›</span>'}</button>`;
    // à décider
    const dec = [];
    { const C = M.councilStats(S); if (C) { const n = C.items.filter(x => x.v > 0).length; dec.push({ action: 'open-council', id: '', icon: 'cabinet', tone: S.council && !S.council.seen ? 'new' : '', title: `Conseil des ministres : ${C.items.length} arbitrage${C.items.length > 1 ? 's' : ''}`, sub: n ? `${n} réglé${n > 1 ? 's' : ''} · ${C.items.map(x => x.title.toLowerCase()).join(', ')}` : C.items.map(x => x.title).join(' · ') }); } }
    { const F = M.mffStats(S); if (F && F.state === 'open') dec.push({ action: 'open-mff', id: '', icon: 'budget', tone: 'warn', title: 'Budget européen 2028-2034', sub: `Conseil européen ${M.quarterLabel(F.next)} · votre solde ${mdS(F.P.dealM.net)} par an · accord ${Math.round(F.P.p * 100)} %` }); }
    { const L = M.locksStats(S); if (L.offer) dec.push({ action: 'open-lock', id: '', icon: L.offer.icon, tone: 'warn', title: `On vous propose : ${L.offer.name.toLowerCase()}`, sub: `engagement de ${L.offer.dur / 4} ans · réponse ce trimestre` }); }
    { const N = M.nomStats(S); if (N.open) dec.push({ action: 'open-dos', id: 'nom', icon: 'crown', tone: 'warn', title: `Nommer : ${N.open.N.name.toLowerCase()}`, sub: `trois candidats · avant ${M.quarterLabel(N.open.until)}` }); }
    { const C = M.ctrStats(S); if (C.offer && !C.offer.sent) dec.push({ action: 'open-dos', id: 'contrats', icon: 'handshake', tone: 'new', title: `Appel d’offres : ${C.offer.what} pour ${C.offer.clientName}`, sub: `${C.offer.val} Md€ · ${C.offer.faceA} · chances ${Math.round(C.offer.odds.p * 100)} %` }); }
    { const U = M.unStats(S); if (U.open && !U.open.v) dec.push({ action: 'open-dos', id: 'onu', icon: 'globe', title: `ONU : ${U.open.R.name.toLowerCase()}`, sub: 'vote en fin de trimestre · sinon abstention' }); }
    { const G = M.ingStats(S); if (G.cur && !G.cur.resp) dec.push({ action: 'open-dos', id: 'rens', icon: 'surveillance', tone: 'bad', title: `Ingérence ${G.cur.de} détectée`, sub: G.cur.text }); }
    { const O = M.ordStats(S); if (O.bav && O.bav.open) dec.push({ action: 'open-dos', id: 'ordre', icon: 'shield', tone: 'bad', title: 'Bavure : soutenir la police ou enquêter ?', sub: 'réponse attendue ce trimestre' }); }
    { const K = M.constiStats(S); if (K.ricOpen) dec.push({ action: 'open-dos', id: 'const', icon: 'participation', tone: 'warn', title: `Référendum d’initiative citoyenne : ${K.ricOpen.name.toLowerCase()}`, sub: `vote en ${M.quarterLabel(K.ricOpen.until)} · oui ${Math.round(K.ricOpen.odds * 100)} %` }); }
    { const C = M.crisisStats(S); if (C) dec.push({ action: 'open-crisis', id: '', icon: 'crise', tone: 'bad', title: `Cellule de crise : ${C.name}`, sub: 'trois réponses possibles · sans décision, rien n’est fait' }); }
    { const E = M.egStats(S); if (E.open) dec.push({ action: 'open-eg', id: '', icon: 'agriculture', tone: 'warn', title: 'Négociations commerciales : le prix des courses', sub: `revenu agricole ${E.R.farm >= 0 ? '+' : '−'}${nf1.format(Math.abs(E.R.farm))} % · courses ${E.R.food >= 0 ? '+' : '−'}${nf1.format(Math.abs(E.R.food))} % · signature en fin de trimestre` }); }
    { const R = M.merStats(S); if (R.red && !R.escort) dec.push({ action: 'go-mer', id: '', icon: 'globe', tone: 'warn', title: 'Mer Rouge fermée : envoyer des frégates ?', sub: 'fret plus cher, exportations ralenties' }); }
    { const O = M.opaStats(S); if (O) dec.push({ action: 'open-opa', id: '', icon: 'entreprises', tone: 'warn', title: `Offre de rachat sur ${O.firm.name}`, sub: `${O.who[0]} · ${nf1.format(O.price)} Md€ · ${O.left > 1 ? 'réponse avant ' + M.quarterLabel(O.until) : 'réponse ce trimestre'}` }); }
    { const P = M.pairStats(S); if (P.reloc) dec.push({ action: 'open-reloc', id: '', icon: 'industrie', tone: 'new', title: `Une usine quitte la Chine`, sub: `${P.reloc.what} · ${nf1.format(P.reloc.jobs)} 000 emplois · ${P.reloc.rival} sur les rangs` }); }
    { const U = M.summitStats(S); if (U) dec.push({ action: 'open-summit', id: '', icon: 'globe', title: `${U.S.name} à ${U.place}`, sub: `fin du trimestre · chances d’un communiqué favorable ${Math.round(U.P.p * 100)} %` }); }
    { const LS = M.legStats(S); LS.live.filter(T => !T.mine && !T.stanceSet).slice(0, 2).forEach(T => dec.push({ action: 'view', id: 'parlement', icon: 'parliament', title: `Prendre position sur « ${T.L.name} »`, sub: `Texte du groupe ${T.byShort} · vote ${T.stage === 'seance' ? 'ce trimestre' : 'au trimestre prochain'}` }));
      LS.live.filter(T => T.mine && T.stage === 'commission' && !T.scopeSeen).slice(0, 1).forEach(T => dec.push({ action: 'view', id: 'parlement', icon: 'parliament', title: `Régler la portée de « ${T.L.name} »`, sub: 'Votre texte est en commission' })); }
    if (S.referendum) dec.push({ action: 'open-policy', id: S.referendum.pid, icon: 'participation', title: `Référendum : ${M.POL[S.referendum.pid].name}`, sub: `${M.fmtPol(S.referendum.pid, S.referendum.from)} → ${M.fmtPol(S.referendum.pid, S.referendum.to)} · fin du trimestre` });
    S.bills.forEach(b => dec.push({ action: 'open-policy', id: b.id, icon: 'ballot', tone: (b.amends || []).some(a => a.state === 'open') ? 'warn' : '', title: M.POL[b.id].name, sub: [b.stage === 'cmp' ? 'en navette' : 'vote en fin de trimestre', Math.abs(b.to - b.from) > 1e-9 ? `${M.fmtPol(b.id, b.from)} → ${M.fmtPol(b.id, b.to)}` : '', (b.amends || []).some(a => a.state === 'open') ? 'amendements à trancher' : ''].filter(Boolean).join(' · ') }));
    M.projectsStats(S).filter(x => (x.prop && !x.p) || (x.p && ['debat', 'financement'].includes(x.p.state))).forEach(x => dec.push({ action: 'open-policy', id: x.g.host, icon: 'infrastructures', tone: 'warn', title: x.g.name, sub: x.p ? (x.p.state === 'debat' ? 'débat public à trancher' : 'financement à choisir') : 'projet proposé' }));
    // à surveiller
    const watch = [];
    M.tipsStats(S).filter(t => t.on || t.stress >= 0.6).sort((a, b) => (b.on - a.on) || (b.stress - a.stress)).forEach(t => watch.push({ action: 'open-tip', id: t.id, icon: t.icon, tone: t.on ? 'bad' : 'warn', title: t.on ? `Emballement : ${t.name.toLowerCase()}` : `Point de bascule proche : ${t.name.toLowerCase()}`, sub: t.on ? 'la dynamique s’auto-entretient' : `tension ${Math.round(t.stress * 100)} %, seuil à 100 %`, gauge: Math.min(1, t.stress) }));
    { const P = M.polarStats(S); if (P.v >= 0.55) watch.push({ action: 'open-dos', id: 'polar', icon: 'split', tone: P.v >= 0.6 ? 'bad' : 'warn', title: P.v >= 0.6 ? 'Le pays se fracture' : 'Le pays se divise', sub: `polarisation ${Math.round(P.v * 100)} / 100` }); }
    { const R = M.rensStats(S); if (R.note && R.note.w > 0.5) watch.push({ action: 'open-dos', id: 'rens', icon: 'surveillance', tone: 'warn', title: 'Note des services', sub: R.note.text }); }
    M.risksAll(S).filter(r => r.risk >= 0.35).sort((a, b) => b.risk - a.risk).slice(0, 4).forEach(r => watch.push({ action: 'open-stat', id: 'risques.' + r.id, icon: 'alert', tone: r.level === 'alerte' ? 'bad' : 'warn', title: r.warn, sub: r.name, gauge: r.risk }));
    (S.retal || []).filter((x, i, a) => a.findIndex(y => y.power === x.power) === i).forEach(x => watch.push({ action: 'open-policy', id: 'protectionnisme', icon: 'exportations', tone: 'bad', title: `Guerre commerciale avec ${D.POWERS.find(p => p.id === x.power).name}`, sub: 'surtaxes sur vos exportations' }));
    M.actorStats(S).filter(a => a.act && a.act.kind === 'low' && a.id !== 'ong').forEach(a => watch.push({ action: 'open-actor', id: a.id, icon: a.icon, tone: 'bad', title: a.act.name, sub: a.short }));
    M.firmStats(S).filter(c => c.ev && !c.dead).forEach(c => watch.push({ action: 'open-firm', id: c.id, icon: 'industrie', tone: 'bad', title: `${c.name} : ${EV_NAME[c.ev.kind].toLowerCase()}`, sub: `décision ${plQ(c.ev.until - S.turn)}` }));
    if (S.court) watch.push({ action: 'open-actor', id: 'ong', icon: 'justice', tone: S.court.stage === 'condamne' ? 'bad' : 'warn', title: S.court.stage === 'condamne' ? 'Condamné pour inaction climatique' : 'Procès climatique en cours' });
    Object.entries(S.strikes || {}).forEach(([mid, st]) => watch.push({ action: 'open-stat', id: 'mouvements.' + mid, icon: M.MOV[mid].icon, tone: 'bad', title: M.MOV[mid].title, sub: st.hold ? `depuis ${plN(st.q + 1, 'trimestre')}` : 'mouvement en cours' }));
    M.svcStats(S).filter(x => x.state < 0.88).forEach(x => watch.push({ action: 'open-policy', id: x.id, icon: x.id, tone: 'bad', title: `${x.name} à bout`, sub: `moyens à ${pct(x.state)} du niveau de départ` }));
    M.sectorStats(S).rows.filter(r => r.level === 'penurie').forEach(r => watch.push({ action: 'open-sector', id: r.id, icon: 'emploi', tone: 'warn', title: `Pénurie de bras : ${r.short.toLowerCase()}` }));
    if (use >= 0.9) watch.push({ action: 'open-stat', id: 'secteurs.absorption', icon: 'infrastructures', tone: use > 1 ? 'bad' : 'warn', title: use > 1 ? 'Chantiers saturés' : 'Chantiers presque pleins', sub: 'capacité du bâtiment et des travaux publics', gauge: use });
    sits.filter(x => x.bad).forEach(x => watch.push({ action: 'explain-sit', id: x.id, key: 'sit:' + x.id, icon: 'alert', tone: 'bad', title: x.name }));
    const good = sits.filter(x => !x.bad);
    // le monde
    const T = M.trendsStats(S);
    const world = T.map(x => { const m = M.TREND_M[x.id], F = M.trendForecast(S, x.id), end = F.now[F.now.length - 1], up = end > F.value;
      const d = end - F.value, flat = Math.abs(d) < m.amp * 0.02, tone = flat ? '' : (d * m.good > 0 ? 'good' : 'bad');
      return `<button class="br-w" data-action="open-trend" data-id="${x.id}"><span class="br-t"><b>${esc(x.name)}</b><small>${esc(m.short)}</small></span><span class="br-v"><b class="num">${esc(trFmt(m, F.value))}</b><small class="${tone}">${flat ? 'stable sur 3 ans' : (d > 0 ? '▲ ' : '▼ ') + esc(trFmt(m, end)) + ' en ' + (START_Y() + 3)}</small></span></button>`; }).join('');
    const W = M.worldCalStats(S), oh = W.oilHist, o0 = oh.length > 4 ? oh[oh.length - 5] : oh[0] ?? W.oil;
    const cal = `<button class="br-w" data-action="open-cal" data-id=""><span class="br-t"><b>Baril de Brent</b><small>${W.next.length ? `À venir : ${esc(W.next[0].name.toLowerCase())}, ${esc(M.quarterLabel(W.next[0].turn))}` : 'prix mondial du pétrole'}</small></span><span class="br-v"><b class="num">${nf0.format(W.oil)} $</b><small class="${Math.abs(W.oil - o0) < 3 ? '' : W.oil > o0 ? 'bad' : 'good'}">${Math.abs(W.oil - o0) < 3 ? 'stable sur un an' : (W.oil > o0 ? '▲ ' : '▼ ') + nf0.format(Math.abs(W.oil - o0)) + ' $ sur un an'}</small></span></button>`;
    const col = (title, count, body, empty, extra) => `<div class="br-col"><div class="br-h"><h4>${title}</h4>${count ? `<span class="br-n">${count}</span>` : ''}${extra || ''}</div>${body || `<p class="br-empty">${empty}</p>`}</div>`;
    return `<section class="brief"><div class="brief-top"><h3>Ce trimestre</h3><small>${esc(M.quarterLabel(S.turn))}${S.bills.length ? ` · ordre du jour du Parlement ${M.agendaUsed(S)}/${M.agendaMax(S)}` : ''}</small></div>
      <div class="br-grid">
        ${col('À décider', dec.length, dec.slice(0, 6).map(row).join(''), 'Rien n’attend votre décision. Le plateau est à vous.')}
        ${col('À surveiller', watch.length, watch.slice(0, 6).map(row).join('') + (good.length ? `<div class="br-good">${good.map(x => `<button class="br-tag" data-action="explain-sit" data-id="${x.id}" data-key="sit:${x.id}">${I('star')}${esc(x.name)}</button>`).join('')}</div>` : ''), 'Aucun signal inquiétant.' + (good.length ? '' : ''))}
        ${col('Le monde en ce moment', 0, world + cal, 'Calme plat sur la scène mondiale.', `<button class="br-link" data-action="view" data-id="monde">Europe et monde ›</button>`)}
      </div></section>`;
  }
  function viewPlateau() {
    const sits = Object.keys(S.situations).map(id => M.SIT[id]);
    const figs = M.figures(S);
    const use = M.investExtra(S) / M.investCapacity(S);
    return `<div class="board">
      ${guideCard()}
      ${crisisBanner()}
      ${briefBoard()}
      ${desseinBar()}
      ${concernsRow()}
      <div class="zones">${D.CATEGORIES.map(c => {
        const m = S.cabinet[c.id];
        return `<section class="zone z-${c.id}">
          <div class="zone-head"><h3>${esc(c.name)}</h3>${m ? `<button class="zone-min" data-action="view" data-id="gouvernement" title="${esc(m.name)}, compétence ${Math.round(m.comp * 100)} %">${avatar(m, 'xs')}<span>${esc(m.name.split(' ')[1] || m.name)}</span></button>` : ''}</div>
          <div class="figs">${figs.filter(f => f.theme === c.id && f.primary).sort((a, b) => a.primary - b.primary).map(figChip).join('')}</div>
          ${c.id === 'ecologie' && S.phys ? mixBar(true) : ''}
          <button class="zone-more" data-action="open-theme" data-id="${c.id}">${I('gauge')} Tous les chiffres du domaine (${figs.filter(f => f.theme === c.id).length})</button>
          <div class="tokens">${dosTokens(c.id)}${D.POLICIES.filter(p => p.cat === c.id && !(S.grid && (p.id === 'nucleaire' || p.id === 'renouvelables'))).sort((a, b) => M.LEVERS_OF(b.id).length - M.LEVERS_OF(a.id).length).map(token).join('')}</div>
        </section>`;
      }).join('')}</div>
      <p class="hint">${I('info')} Survolez une mesure pour voir les chiffres qu’elle fait bouger (vert : dans le bon sens, rouge : dans le mauvais). Cliquez sur un chiffre pour comprendre ce qui le fait bouger.</p>
    </div>`;
  }





  // ------------------------------------------------------------------ Conseil de l'Union
  function euModal() {
    const C = S.euCouncil;
    if (!C.pid) {
      return `<div class="paper-top"><span class="kicker">Présidence du Conseil de l’Union</span><span class="pill good">Vous présidez</span></div>
        <h2>Quel texte mettre aux voix ?</h2><p>Votre pays préside le Conseil : vous fixez l’ordre du jour parmi les propositions de la Commission. Choisissez un texte qui peut réunir une majorité, un échec affaiblirait votre stature.</p>
        <div class="eu-pick">${C.pick.map(id => { const P = M.EUP[id]; return `<button class="opt" data-action="eu-pick" data-id="${id}"><b>${esc(P.name)}</b><small>${esc(P.desc)}</small></button>`; }).join('')}</div>`;
    }
    const P = M.EUP[C.pid];
    const stance = ui.euStance || 'pour', effort = ui.euEffort || 0, pacts = ui.euPacts || [];
    const mode = stance === 'pour' ? (ui.euVer === 0 ? 'amend' : ui.euVer === 2 ? 'optout' : null) : null;
    const f = M.euForecast(S, stance, effort, pacts, mode), e = M.euStats(S);
    const kk = mode === 'amend' ? 0.5 : mode === 'optout' ? 0.3 : 1, dir = stance === 'pour' ? 1 : stance === 'contre' ? -1 : 0;
    const fx2 = [...Object.entries(P.fx || {}).map(([k, v]) => `<span class="lw-fx ${v > 0 ? 'good' : 'bad'}">${v > 0 ? '▲' : '▼'} ${esc(M.IND[k].name)}</span>`), ...(P.money ? [`<span class="lw-fx ${P.money > 0 ? 'good' : 'bad'}">${P.money > 0 ? '+' : '−'}${nf1.format(Math.abs(P.money) * kk)} Md€/an</span>`] : []), ...Object.entries(P.grp || {}).map(([g, v]) => `<span class="lw-gr ${v > 0 ? 'good' : 'bad'}">${v > 0 ? '☺' : '☹'} ${esc(M.GRP[g].name)}</span>`)].join('');
    const due = e ? e.partners.filter(p => p.pact) : [];
    const tot = f.rows.reduce((a, r) => a + r.pop, 0);
    const tile = r => { const canAsk = !r.me && dir && M.euPactOk(S, r) && (dir > 0 ? r.lean < 0.75 : r.lean > 0.25), asked = pacts.includes(r.id), p = r.me ? (stance === 'pour' ? 1 : stance === 'contre' ? 0 : 0.5) : r.p;
      return `<div class="cs ${r.me ? 'me' : ''}" style="--w:${Math.max(4.5, r.pop / tot * 100).toFixed(1)}%;--h:${(p * 120).toFixed(0)}"><b>${esc(r.name)}</b><small>${nf0.format(r.pop / tot * 100)} %${r.states > 1 ? ' · ' + r.states + ' États' : ''}</small><em>${r.me ? ({ pour: 'pour', contre: 'contre', abstention: 'abst.' })[stance] : nf0.format(r.p * 100) + ' %'}</em>${canAsk || asked ? `<button class="cs-pact ${asked ? 'on' : ''}" data-action="eu-pact" data-id="${r.id}" title="Il vote avec vous ; vous voterez comme lui au prochain Conseil">${I('handshake')}${asked ? 'allié' : 'échange'}</button>` : r.pact ? '<small class="cs-due">promesse due</small>' : ''}</div>`; };
    const popY = f.yes, stY = f.yesSt;
    return `<div class="paper-top"><span class="kicker">Conseil de l’Union${C.pres ? ' · sous votre présidence' : ''}${C.mine ? ' · texte porté par votre pays' : ''}</span><span class="pill">Relation avec l’Union ${Math.round(S.rel.union * 100)}</span></div>
      <h2>${esc(P.name)}</h2><p>${esc(P.desc)}</p>
      <div class="lw-effects">${fx2}</div>
      ${due.length ? `<div class="edp-state warn">${I('handshake')}<div><b>Promesse à tenir</b><small>${due.map(p => { const r = f.rows.find(x => x.id === p.id); return `${esc(p.name)} vous a soutenu : il attend que vous votiez <b>${r && r.lean > 0.5 ? 'pour' : 'contre'}</b>.`; }).join(' ')}</small></div></div>` : ''}
      <div class="cs-ctl">
        ${sl('Votre vote', dir, { k: 'euc', f: 'stance', fmt: 'eustance', min: -1, max: 1, step: 1, ends: ['contre', 'pour'] })}
        ${stance === 'pour' ? sl('Le texte que vous défendez', ui.euVer ?? 1, { k: 'euc', f: 'ver', fmt: 'euver', min: 0, max: 2, step: 1, ends: ['allégé', 'avec dérogation'], hint: mode === 'amend' ? 'Effets réduits de moitié pour tous, plus de chances d’adoption · 3 capital.' : mode === 'optout' ? 'Vous n’en appliquez que 30 % chez vous · relation avec l’Union −4.' : 'Le texte s’appliquera pleinement chez vous.' }) : '<div></div>'}
        ${sl('Effort diplomatique', effort, { k: 'euc', f: 'effort', fmt: 'cap', min: 0, max: 6, step: 1, ends: ['aucun', '6 capital'], hint: 'Appels, visites, échanges : les hésitants basculent de votre côté.' })}
      </div>
      <div class="label">La table du Conseil · taille selon la population</div>
      <div class="cs-map">${f.rows.map(tile).join('')}</div>
      <div class="cs-gauges">
        <div class="csg"><small>Population favorable</small><span class="csg-bar"><i style="width:${(popY * 100).toFixed(1)}%"></i><span style="left:65%"></span></span><b class="num ${popY >= 0.65 ? 'good' : 'bad'}">${nf0.format(popY * 100)} % <small>/ 65 %</small></b></div>
        <div class="csg"><small>États favorables</small><span class="csg-bar"><i style="width:${(stY / f.totSt * 100).toFixed(1)}%"></i><span style="left:${(15 / f.totSt * 100).toFixed(1)}%"></span></span><b class="num ${stY >= 15 ? 'good' : 'bad'}">${nf0.format(stY)} <small>/ 15</small></b></div>
        <div class="csg tot"><small>Chances d’adoption (Conseil puis Parlement européen)</small><b class="num">${pct(f.total)}</b></div>
      </div>
      <div class="actions"><button class="btn primary big" data-action="eu-vote">Passer au vote</button><button class="link small" data-action="eu-postpone" ${S.capital < 2 ? 'disabled' : ''}>Demander un report d’un an (2 capital, partenaires agacés)</button></div>`;
  }
  // ------------------------------------------------------------------ vote animé du Conseil
  function euVoteModal(r) {
    const rows = [...r.rows].sort((a, b) => b.pop - a.pop), yesPop = r.share, yesSt = r.states, totSt = rows.reduce((a, x) => a + x.states, 0);
    return `<div class="seance eu-sc">
      <div class="sc-top"><span>Conseil de l’Union européenne · ${esc(M.quarterLabel(S.turn))}</span><span>Vote à la majorité qualifiée</span></div>
      <div class="sc-title"><small>Votre vote : ${({ pour: 'pour', contre: 'contre', abstention: 'abstention' })[r.stance] || ''}${r.mode === 'amend' ? ' · version allégée' : r.mode === 'optout' ? ' · avec dérogation' : ''}</small><h2>${esc(r.name)}</h2></div>
      <div class="eu-ring">${rows.map((x, i) => `<span class="eu-st ${x.v ? 'y' : 'n'} ${x.me ? 'me' : ''}" style="--i:${i};--s:${(1.6 + Math.sqrt(x.pop) * 7).toFixed(2)}rem"><b>${esc(x.name)}</b><small>${nf0.format(x.pop * 100)} %</small></span>`).join('')}</div>
      <div class="eu-tugs">
        <div><small>Population</small><div class="sc-tug"><span class="y" style="--w:${(yesPop * 100).toFixed(1)}%"></span><span class="maj" style="left:65%"><em>65 %</em></span></div><b class="cnt-pct cnt" style="--to:${Math.round(yesPop * 100)}"></b></div>
        <div><small>États</small><div class="sc-tug"><span class="y" style="--w:${(yesSt / totSt * 100).toFixed(1)}%"></span><span class="maj" style="left:${(15 / totSt * 100).toFixed(1)}%"><em>15</em></span></div><b class="cnt" style="--to:${yesSt}"></b></div>
        ${r.council ? `<div class="ep"><small>Parlement européen</small><div class="sc-tug"><span class="y late" style="--w:${(r.epShare * 100).toFixed(1)}%"></span><span class="maj" style="left:50%"><em>50 %</em></span></div><b class="cnt-pct cnt late" style="--to:${Math.round(r.epShare * 100)}"></b></div>` : ''}
      </div>
      <span class="sc-stamp eu ${r.adopted ? 'ok' : 'ko'}">${r.adopted ? 'Adoptée' : r.council ? 'Rejetée par le Parlement' : 'Rejetée'}</span>
      <p class="sc-note eu-note">${r.adopted ? 'Le texte s’imposera à votre pays' + (r.mode === 'amend' ? ', dans sa version allégée.' : r.mode === 'optout' ? ', avec votre dérogation.' : '.') : 'Le texte ne s’appliquera pas.'}</p>
      <div class="sc-foot eu-foot"><button class="btn primary big" data-action="close-modal">Continuer</button></div>
    </div>`;
  }
  // ------------------------------------------------------------------ grands projets
  // grands projets : dans la fiche de la politique concernée
  const STAGES = { etude: 'Étude', debat: 'Débat public', concertation: 'Concertation', financement: 'Financement', run: 'Chantier', done: 'En service' };
  const mdx = v => Math.abs(v) < 10 ? nf1.format(v) + '\u00a0Md€' : md(v);
  function projectsBlock(host) {
    const list = M.projectsStats(S, host);
    if (!list.length) return '';
    const card = x => {
      const g = x.g, p = x.p, sc = S.gdp / M.GDP0;
      const needTxt = x.need >= 0.6 ? 'fort' : x.need >= 0.35 ? 'réel' : 'faible';
      const why = x.needParts.filter(q => q.value > 0.02).sort((a, b) => b.value - a.value).slice(0, 2).map(q => q.label.toLowerCase()).join(', ');
      const fxT = Object.entries(g.fx).map(([k, v]) => `${(M.FIGS.find(f => f.ind === k) || { label: M.IND[k].name }).label}`).join(', ');
      const steps = ['etude', 'debat', 'financement', 'run', 'done'];
      const cur = p ? (p.state === 'concertation' ? 'debat' : p.state) : null;
      const track = `<div class="gp-steps">${steps.map(st => `<span class="${cur === st ? 'on' : cur && steps.indexOf(st) < steps.indexOf(cur) ? 'past' : ''}">${STAGES[st]}</span>`).join('')}</div>`;
      let body = '';
      if (!p) body = `${x.prop ? `<p class="small"><b>${esc(x.prop.by)}</b> le propose depuis ${M.quarterLabel(x.prop.turn)}.</p>` : ''}
        <div class="gp-variants">${g.variants.map((v, k) => `<button class="opt" data-action="gp" data-id="${g.id}" data-op="etude" data-arg="${k}" ${S.capital < 2 ? 'disabled' : ''}><b>${esc(v)}</b><small>${mdx(g.cost * M.VAR[k].cost * sc)} sur ${Math.round(g.q * M.VAR[k].q / 4)} ans · effets ×${nf1.format(M.VAR[k].fx)}</small><small class="muted">Lancer l’étude · 2 de capital</small></button>`).join('')}</div>`;
      else if (p.state === 'etude') body = `<p class="small">Étude en cours (${esc(g.variants[p.variant].toLowerCase())}), rendue en ${M.quarterLabel(p.until)}.</p>`;
      else if (p.state === 'debat') body = `<p class="small">Opposition locale : <b class="${x.opposition > 0.5 ? 'bad' : x.opposition > 0.3 ? 'warn' : ''}">${pct(x.opposition)}</b>. Passer outre expose à une occupation du site et à des recours.</p>
        <div class="actions"><button class="btn sm" data-action="gp" data-id="${g.id}" data-op="concerter" ${S.capital < 2 ? 'disabled' : ''}>Concerter (2 trimestres, 2 de capital)</button><button class="btn sm" data-action="gp" data-id="${g.id}" data-op="outre">Passer outre</button></div>`;
      else if (p.state === 'concertation') body = `<p class="small">Concertation en cours jusqu’en ${M.quarterLabel(p.until)}. Opposition locale ramenée à ${pct(x.opposition)}.</p>`;
      else if (p.state === 'financement') body = `<p class="small">Comment le financer ? (${g.pc} de capital pour lancer le chantier)</p><div class="gp-variants">
        <button class="opt" data-action="gp" data-id="${g.id}" data-op="financer" data-arg="etat"><b>Budget de l’État</b><small>${mdx(x.cost * sc / (x.q / 4))} par an pendant le chantier</small></button>
        <button class="opt" data-action="gp" data-id="${g.id}" data-op="financer" data-arg="ue" ${S.rel.union < 0.5 ? 'disabled' : ''}><b>Cofinancement de l’Union</b><small>30 % pris en charge${S.rel.union < 0.5 ? ' · relation avec l’Union insuffisante' : ''}</small></button>
        <button class="opt" data-action="gp" data-id="${g.id}" data-op="financer" data-arg="ppp"><b>Partenariat public-privé</b><small>Rien pendant le chantier, puis un loyer de ${mdx(x.cost * sc * 0.09)} par an pendant 15 ans</small></button></div>`;
      else if (p.state === 'run') body = `<div class="gp-bar"><i style="width:${Math.min(100, p.prog * 100)}%"></i></div><p class="small num">${pct(p.prog)} réalisé · ${p.delays} trimestre${p.delays > 1 ? 's' : ''} de retard · ${mdx(x.cost * sc)}${p.overrun > 1.05 ? ` (+${Math.round((p.overrun - 1) * 100)} %)` : ''}${p.zad ? ' · site occupé' : ''}</p>`;
      else if (p.state === 'done') body = `<p class="small">En service depuis ${M.quarterLabel(p.end)}. Rendement ×${nf1.format(x.yieldF)} selon le besoin comblé au départ. Entretien${p.funding === 'ppp' ? ' et loyer' : ''} à la charge de l’État.</p>`;
      return `<div class="gp ${p && p.state === 'done' ? 'on' : ''}"><div class="gp-head"><b>${esc(g.name)}</b>${p && !['done'].includes(p.state) ? `<button class="link small" data-action="gp" data-id="${g.id}" data-op="abandon">abandonner</button>` : ''}</div>
        ${!p || p.state !== 'done' ? `<div class="gp-need"><span class="small muted">Besoin ${needTxt}</span><span class="gp-bar"><i style="width:${x.need * 100}%;background:${x.need >= 0.5 ? 'var(--bad)' : 'var(--warn)'}"></i></span>${why ? `<small class="muted">${esc(why)}</small>` : ''}</div>` : ''}
        <small class="muted">${esc(g.desc)} Agit sur : ${esc(fxT.toLowerCase())}.</small>
        ${p ? track : ''}${body}</div>`;
    };
    return `<div><div class="label">Grands projets</div><p class="small muted">Plus le besoin est fort au moment où vous le décidez, plus l’équipement rapporte. Un projet inutile coûte surtout son entretien.</p><div class="gp-list">${list.map(card).join('')}</div></div>`;
  }
  function rankingPanel() {
    const rk = M.worldRanking(S), me = rk.find(r => r.me), r0 = S.rank0;
    return `<section class="panel"><div class="panel-head"><h3>Classement des puissances économiques</h3><p>Dans les sept premières, le pays siège au sommet annuel des grandes puissances (capital et relations en hausse). Son rang pèse sur son poids au Conseil de l’Union, l’attrait pour les investisseurs et la fierté nationale. En sortir est vécu comme un déclassement.</p></div>
      <div class="rank">${rk.map(r => `<div class="rank-row ${r.me ? 'me' : ''} ${r.rank === 7 ? 'cut' : ''}"><span class="num">${r.rank}</span><span>${esc(r.name)}</span><span class="num">${nf0.format(r.gdp)} Md€</span><span class="num small ${r.growth >= 0 ? "good" : "bad"}">${sign(r.growth * 100, v => nf1.format(v))} %</span></div>`).join('')}</div>
      <p class="small muted">Votre pays est ${me.rank}e${r0 && r0 !== me.rank ? ` (${r0}e au début du mandat)` : ''}. ${me.rank <= 7 ? 'Il fait partie du club des grandes puissances.' : 'Il est hors du club des grandes puissances.'} Dernière colonne : croissance depuis le début du mandat. Les pays émergents progressent vite, mais la Chine ralentit avec l’âge de sa population.</p>
      ${(() => { const C = M.worldCatch(S); if (!C) return '<p class="small good"><b>Vous êtes en tête.</b></p>'; const pc = v => nf1.format(v * 100) + ' %';
        return `<div class="catch"><span><small>Pour dépasser ${esc(C.up.name)}</small><b>${nf0.format(C.gap)} Md€</b><em>d’écart</em></span><span><small>Votre croissance</small><b class="${C.myG > C.theirG ? 'good' : 'bad'}">${pc(C.myG)}</b><em>par an, inflation comprise</em></span><span><small>La sienne</small><b>${pc(C.theirG)}</b><em>par an</em></span><span><small>Au rythme actuel</small><b>${C.years != null ? (C.years < 1 ? 'dans l’année' : 'dans ' + nf0.format(Math.ceil(C.years)) + ' ans') : 'jamais'}</b><em>${C.years != null ? 'vous passez devant' : 'il vous distance'}</em></span></div>
        ${(() => { const G = M.growthEngine(S); return `<div class="label">Ce qui fait votre croissance réelle (par an)</div><div class="why">${G.parts.map(p => `<div class="why-row"><span class="why-l">${esc(p.label)}</span><b class="num ${toneOf(p.value)}">${sign(p.value * 100, v => nf1.format(v))} pt</b></div>`).join('')}<div class="why-row tot"><span class="why-l"><b>Croissance réelle visée</b></span><b class="num">${nf1.format(G.total * 100)} %</b></div></div>`; })()}
        <p class="small muted">Une économie qui explose (innovation, IA, investissement) ou une population active qui grandit vite (naissances, immigration de travail) peut rattraper les plus grands. Quand la croissance dépasse 3,5 % plusieurs trimestres, l’élan d’un miracle économique s’enclenche et s’auto-entretient. Dans Rapports de force, vos droits de douane, contrôles et sanctions freinent la croissance des puissances visées, vos aides accélèrent celle de vos alliés.</p>`; })()}
    </section>`;
  }
  function neighborsPanel() {
    const el = M.elecFlows(S), tg = M.taxGap(S), mig = S.nbMigr || 0;
    return `<section class="panel"><div class="panel-head"><h3>Nos voisins</h3><p>Ils ont leur propre économie, leurs gouvernements et leurs élections. Leur santé tire vos exportations ; leurs choix détournent vers vous migrants, électricité et capitaux.</p></div>
      <div class="dec-grid">${M.neighborStats(S).map(n => { const st = n.st, d = st.eco - n.eco; return `<div class="dec"><div class="dec-top">${I('globe')}<b>${esc(n.name)}</b>${n.union ? '<span class="pill">Union</span>' : '<span class="pill warn">Hors Union</span>'}</div>
        <small>${esc(n.desc)}</small>
        <div class="kv"><span>Gouvernement</span><b>${esc(st.gov)}</b></div>
        <div class="kv"><span>Économie</span><b class="${d > 0.02 ? 'good' : d < -0.02 ? 'bad' : ''}">${d > 0.02 ? 'en forme' : d < -0.02 ? 'en difficulté' : 'stable'}</b></div>
        <div class="kv"><span>Relation avec vous</span><b>${Math.round(st.rel * 100)}</b></div>
        <div class="kv"><span>Prochaines élections</span><b>${M.quarterLabel(st.nextElec)}</b></div>
        <div class="kv"><span>Poids dans vos exportations</span><b>${pct(n.trade)}</b></div>
        <div class="kv"><span>Politique migratoire</span><b>${st.migr > 0.7 ? 'très fermée' : st.migr > 0.5 ? 'stricte' : 'ouverte'}</b></div></div>`; }).join('')}</div>
      <div class="cols2" style="margin-top:12px">
        <div><div class="label">Flux qui nous relient</div><div class="fx-list">
          <div class="fx-row"><span>Électricité vendue aux voisins</span><b class="num">${el.revenue > 0.05 ? md(el.revenue) + '/an' : el.surplus < 0 ? 'nous importons' : 'aucune (pas d’excédent)'}</b></div>
          <div class="fx-row"><span>Demande d’électricité des voisins</span><b class="num">${pct(el.need)} de notre production</b></div>
          <div class="fx-row"><span>Arrivées détournées par les frontières voisines</span><b class="num ${mig > 0.02 ? 'bad' : ''}">${mig >= 0 ? '+' : '−'}${pct(Math.abs(mig))}</b></div>
          <div class="fx-row"><span>Impôt sur les sociétés comparé aux voisins</span><b class="num ${tg > 0.02 ? 'bad' : tg < -0.02 ? 'good' : ''}">${tg >= 0 ? '+' : '−'}${nf1.format(Math.abs(tg) * 100)} pt</b></div>
        </div></div>
      </div>
    </section>`;
  }


  // ------------------------------------------------------------------ chiffres réels : une seule vérité
  const FIG_BY_IND = Object.fromEntries(M.FIGS.filter(f => f.ind && f.id).map(f => [f.ind, f.id]));
  function figFmt(f, v) { if (v == null || Number.isNaN(v)) return '—'; const d = f.dec || 0; return Number(v).toLocaleString('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d }).replace(/ /g, ' ').replace(/^-/, '−') + f.unit; }
  function deltaUnit(u) { return /^ ?%/.test(u) ? ' pt' : / % du PIB/.test(u) ? ' pt de PIB' : /indice/.test(u) ? ' pt' : u; }
  function figDeltaFmt(f, d) { const dd = f.dec || 0; return (d > 0 ? '+' : '−') + Math.abs(d).toLocaleString('fr-FR', { minimumFractionDigits: dd, maximumFractionDigits: dd }).replace(/ /g, ' ') + deltaUnit(f.unit); }
  function figHist(id) { return S.history.filter(h => h.fg && h.fg[id] != null); }
  function figYearAgo(id) { const h = figHist(id); return h.length >= 2 ? h[Math.max(0, h.length - 5)].fg[id] : null; }
  function figTone(f, d) { if (!f.good || d == null) return ''; const eps = Math.pow(10, -(f.dec || 0)) / 2; return d * f.good > eps ? 'good' : d * f.good < -eps ? 'bad' : ''; }
  function figChip(f) {
    const old = figYearAgo(f.id), d = old == null ? null : f.value - old;
    const show = d != null && Math.abs(d) >= Math.pow(10, -(f.dec || 0)) / 2;
    return `<button class="fig" data-action="open-fig" data-id="${f.id}" ${f.ind ? `data-key="ind:${f.ind}"` : ''}><small>${esc(f.label)}</small><b class="num">${figFmt(f, f.value)}</b>${show ? `<span class="fig-d ${figTone(f, d)}">${figDeltaFmt(f, d)} en un an</span>` : '<span class="fig-d muted">stable</span>'}</button>`;
  }
  function figSpark(id, tone) {
    const h = figHist(id); if (h.length < 2) return '';
    const v = h.map(x => x.fg[id]), lo = Math.min(...v), hi = Math.max(...v), r = hi - lo || 1;
    return `<svg class="spark ${tone}" viewBox="0 0 100 28" preserveAspectRatio="none" aria-hidden="true"><polyline points="${v.map((y, i) => `${(i / (v.length - 1) * 100).toFixed(1)},${(26 - (y - lo) / r * 22).toFixed(1)}`).join(' ')}" fill="none" stroke="currentColor" stroke-width="2" vector-effect="non-scaling-stroke"/></svg>`;
  }
  const RISK_THEME = { emeutes: 'securite', exode_soignants: 'services', faillites: 'economie', fuite_cerveaux: 'economie', blackout: 'ecologie', fermetures: 'economie', flambee_alim: 'social', scandale: 'institutions', fuite_capitaux: 'fiscalite', banque: 'fiscalite', attentat: 'securite', cyber: 'securite' };
  const MOV_THEME = { soignants: 'services', enseignants: 'services', cheminots: 'ecologie', agents: 'institutions', agriculteurs: 'economie', carburant: 'fiscalite', syndicats: 'economie' };
  function themeSheet(cat) {
    const figs = M.figures(S, cat);
    const risks = M.risksAll(S).filter(r => RISK_THEME[r.id] === cat);
    const movs = M.movementStats(S).filter(m => MOV_THEME[m.id] === cat);
    const soc = cat === 'institutions' ? D.LEVERS.filter(l => l.society) : [];
    const card = f => { const old = figYearAgo(f.id), d = old == null ? null : f.value - old, tone = figTone(f, d);
      return `<button class="kpi" data-action="open-fig" data-id="${f.id}"><small>${esc(f.label)}</small><b class="num">${figFmt(f, f.value)}</b>${figSpark(f.id, tone)}<span class="small ${tone || 'muted'}">${d != null && tone ? figDeltaFmt(f, d) + ' en un an' : f.target != null && Math.abs(f.target - f.value) >= Math.pow(10, -(f.dec || 0)) ? 'tend vers ' + figFmt(f, f.target) : 'stable'}</span></button>`; };
    return `<div class="sheet-head z-${cat}"><span class="sheet-icon">${I('gauge')}</span><div><div class="label">Tous les chiffres</div><h2>${esc(M.THEME_NAMES[cat])}</h2><p class="small muted">Cliquez sur un chiffre pour voir ce qui le fait bouger, chiffré, et les mesures qui agissent dessus.</p></div></div>
      ${cat === 'ecologie' && S.phys ? mixBar() : ''}
      <div class="kpi-grid">${figs.sort((a, b) => (b.primary ? 10 - b.primary : 0) - (a.primary ? 10 - a.primary : 0)).map(card).join('')}</div>
      ${cat === 'economie' ? '<p class="small"><button class="link" data-action="view" data-id="entreprises">Entreprises, filières et recrutement : onglet Entreprises</button></p>' : ''}
      ${risks.length ? `<div><div class="label">Risques à surveiller</div><div class="kpi-grid">${risks.map(r => `<button class="kpi" data-action="open-stat" data-id="risques.${r.id}"><small>${esc(r.name)}</small><b class="num ${r.level === 'alerte' ? 'bad' : r.level === 'signal' ? 'warn' : ''}">${pct(r.risk)}</b><span class="small ${r.level === 'alerte' ? 'bad' : 'muted'}">${r.level === 'alerte' ? 'Alerte : ' + esc(r.warn.toLowerCase()) : r.level === 'signal' ? 'Signal : ' + esc(r.warn.toLowerCase()) : 'Calme'}</span></button>`).join('')}</div></div>` : ''}
      ${movs.length ? `<div><div class="label">Tensions sociales</div><div class="kpi-grid">${movs.map(m => `<button class="kpi" data-action="open-stat" data-id="mouvements.${m.id}"><small>${esc(m.name)}</small><b class="num ${m.strike ? 'bad' : m.tension > 0.5 ? 'warn' : ''}">${pct(Math.min(1, m.tension))}</b><span class="small muted">${m.strike ? 'en grève' : m.tension > 0.5 ? 'mobilisation possible' : 'calme'}</span></button>`).join('')}</div></div>` : ''}
      ${soc.length ? `<div><div class="label">Choix de société</div><div class="kpi-grid">${soc.map(l => `<button class="kpi" data-action="open-policy" data-id="${l.host}"><small>${esc(l.name)}</small><b class="soc">${esc(M.fmtLev(l.id, S.lev[l.id]))}</b></button>`).join('')}</div></div>` : ''}`;
  }
  // emplois par filière : qui embauche, qui licencie, où les bras manquent
  const jobsFmt = v => v >= 1 ? nf1.format(v) + ' M' : nf0.format(Math.round(v * 1000) * 1000);
  const deltaJobs = v => Math.abs(v) < 0.0005 ? '=' : sign(v * 1000, x => nf0.format(Math.round(x)) + ' 000');
  function sectorTarget(r) { return r.ind ? `data-action="open-eco" data-id="ind:${r.ind}"` : r.id === 'btp' ? 'data-action="open-stat" data-id="secteurs.capacite"' : r.id === 'public' ? 'data-action="open-policy" data-id="fonction_publique"' : 'data-action="open-eco" data-id="ind:economie"'; }
  const LEVEL = { facile: ['Recrute sans peine', ''], tendu: ['Recrutement tendu', 'warn'], penurie: ['Pénurie de bras', 'bad'] };
  function sectorBlock() {
    const ss = M.sectorStats(S);
    return `<div><div class="label">Emplois par filière</div>
      <div class="sec-table">${ss.rows.slice().sort((a, b) => b.jobs - a.jobs).map(r => `<button class="sec-row" data-action="open-sector" data-id="${r.id}" title="Salaire net moyen : ${nf0.format(r.wage)} €/mois">
        <span>${esc(r.short)}</span><span class="num">${jobsFmt(r.jobs)}</span><span class="num small ${toneOf(r.jobs - r.jobs0)}">${deltaJobs(r.jobs - r.jobs0)}</span>${r.level === 'facile' ? '<span></span>' : `<span class="pill sm ${LEVEL[r.level][1]}">${LEVEL[r.level][0]}</span>`}</button>`).join('')}</div>
      <p class="small muted">Depuis le début du mandat. Quand le chômage est bas, les filières qui grandissent manquent de bras : leur croissance ralentit et les salaires montent. Former (apprentissage, universités), ouvrir des titres de séjour ou sélectionner l’immigration desserre l’étau.</p></div>`;
  }
  // ------------------------------------------------------------------ vue : entreprises
  const healthWord = h => h > 0.65 ? ['Florissante', 'good'] : h > 0.48 ? ['Solide', ''] : h > 0.33 ? ['Fragile', 'warn'] : ['En difficulté', 'bad'];
  const EV_NAME = { plan_social: 'Plan social annoncé', delocalisation: 'Menace de délocaliser' };
  const ORIGIN = { atlantique: 'États-Unis', orient: 'Chine', union: 'Union européenne', sud: 'Pays émergents' };
  const secShort = id => { const x = D.SECTORS.find(y => y.id === id); return x ? (x.short || x.name) : id; };
  const plN = (n, w, pl) => `${n} ${Math.abs(n) > 1 ? (pl || w + 's') : w}`;
  const plQ = n => n <= 0 ? 'en fin de trimestre' : n === 1 ? 'au prochain trimestre' : `dans ${n} trimestres`;
  const kJobs = k => k >= 10 ? nf0.format(Math.round(k)) + ' 000' : nf0.format(Math.round(k * 100) * 10);
  function firmCard(f) {
    const w = healthWord(f.h), old = f.hist.length >= 5 ? f.hist[f.hist.length - 5] : null, tr = old == null ? '' : f.h > old + 0.04 ? '↗' : f.h < old - 0.04 ? '↘' : '';
    return `<button class="firm ${f.dead ? 'dead' : ''} ${f.ev ? 'alert' : ''}" data-action="open-firm" data-id="${f.id}"><span class="fm-top"><b>${esc(f.name)}</b><i class="dot ${f.dead ? '' : w[1] || 'mid'}"></i></span>
      <small>${esc(f.fil && M.FIL.find(x => x.id === f.fil) ? (M.FIL.find(x => x.id === f.fil).name.split(/[ (,]/)[0]) : secShort(f.sector))}${f.stage === 'foreign' ? ' · ' + esc(ORIGIN[f.origin] || '') : f.owner === 'etat' ? ' · État' : ''}</small>
      <span class="fm-bot small"><span>${f.dead ? 'disparue' : kJobs(f.jobs) + ' emplois'}</span><span class="${w[1]}">${f.dead ? '' : w[0] + ' ' + tr}</span></span>
      ${f.dead ? '' : `<span class="fm-fin small"><span>CA ${(f.acc.ca >= 10 ? nf0 : nf1).format(f.acc.ca)} Md€</span><span class="${Math.abs(f.acc.res) < 0.05 ? 'muted' : toneOf(f.acc.res)}">${Math.abs(f.acc.res) < 0.05 ? 'à l’équilibre' : (f.acc.res >= 0 ? '+' : '−') + nf1.format(Math.abs(f.acc.res)) + ' Md€'}</span>${f.acc.licorne ? '<span class="pill sm accent">licorne</span>' : ''}</span>`}
      ${f.ev ? `<span class="fm-ev small">${I('alert')} ${EV_NAME[f.ev.kind]}</span>` : ''}${S.opa && S.opa.fid === f.id ? `<span class="fm-ev small">${I('alert')} offre de rachat</span>` : ''}</button>`;
  }
  const mdf = v => (Math.abs(v) >= 10 ? nf0.format(v) : nf1.format(v)) + ' Md€';
  function viewEntreprises() {
    const E = M.firmEconomy(S), fs = M.firmStats(S), c = E.counts, c0 = E.counts0 || c, h = E.hist, T = E.tot, T0 = E.tot0 || T;
    const tab = ui.entTab || 'tissu';
    const kpi = (lab, v, d, tip) => `<div class="kpi" title="${esc(tip || '')}"><div class="label">${lab}</div><div class="v">${v}</div>${d != null ? `<div class="small ${toneOf(d)}">${Math.abs(d) < 1e-9 ? 'comme au départ' : d} </div>` : ''}</div>`;
    const dd = (a, b, f) => Math.abs(a - b) < 1e-6 ? 0 : sign(a - b, f) + ' depuis le début';
    const bs = M.econStats(S).business;
    const tabs = [['tissu', 'Entreprises'], ['filieres', 'Filières'], ['commerce', 'Commerce extérieur'], ['climat', 'Climat des affaires'], ['ia', 'Course à l’IA']];
    return `<div class="page">
      <div class="kpis kpis-8">
        ${kpi('Attractivité', nf0.format(E.attr * 100) + '<small>/100</small>', null, 'Au-dessus de 52, des groupes étrangers s’implantent ; sous 38, ceux qui sont là partent.')}
        ${kpi('Financement des jeunes pousses', nf0.format(E.fin * 100) + '<small>/100</small>', null, 'Sous 42, les jeunes pousses prometteuses se font racheter par des groupes étrangers.')}
        ${kpi('Investissement des entreprises', mdf(T.inv) + '<small>/an</small>', dd(T.inv, T0.inv, mdf), 'Usines, machines, recherche : il soutient la croissance et l’innovation.')}
        ${kpi('Bénéfices', mdf(T.res) + '<small>/an</small>', dd(T.res, T0.res, mdf), 'Ils font l’impôt sur les sociétés et les dividendes de l’État.')}
        ${kpi('Licornes', T.licornes, dd(T.licornes, T0.licornes, x => nf0.format(x)), 'Jeunes entreprises valant plus d’un milliard d’euros.')}
        ${kpi('Champions et multinationales', c.champion + c.multi, dd(c.champion + c.multi, c0.champion + c0.multi, x => nf0.format(x)))}
        ${kpi('Emplois des groupes étrangers', kJobs(c.foreignJobs), dd(c.foreignJobs, c0.foreignJobs, x => kJobs(x)))}
        ${kpi('Créations / faillites', nf0.format(bs.creations / 1000) + ' k / ' + nf0.format(bs.failures / 1000) + ' k', null, 'Entreprises créées et en faillite chaque année, dans tout le pays.')}
      </div>
      <div class="seg-row ent-tabs">${tabs.map(([k, l]) => `<button class="seg-b ${k === tab ? 'on' : ''}" data-action="ent-tab" data-id="${k}">${l}</button>`).join('')}</div>
      ${tab === 'tissu' ? entTissu(fs, E) : tab === 'filieres' ? entFilieres() : tab === 'commerce' ? entCommerce() : tab === 'ia' ? entIA() : entClimat(E, h)}
    </div>`;
  }
  function entIA() {
    const A = M.aiStats(S), max = Math.max(...A.R.map(r => r.v)) * 1.04, me = A.me;
    const h = A.hist, ids = ['usa', 'chine', me.id, A.R.filter(r => r.eu && !r.me)[0].id];
    const COL = { usa: '#3b6fb6', chine: '#c0392b' }; const colOf = id => id === me.id ? 'var(--accent)' : COL[id] || '#8a8a96';
    const series = h.length > 1 ? ids.map(id => ({ values: h.map(x => x.v[id] ?? 0), color: colOf(id), w: id === me.id ? 3 : 1.8, noDot: id !== me.id })) : null;
    const yMax = Math.ceil(Math.max(...(h.length ? h.flatMap(x => ids.map(id => x.v[id] || 0)) : [100])) / 20) * 20;
    const weakest = [...A.parts].sort((a, b) => a.v - b.v).slice(0, 2);
    return `<div class="ai">
      <section class="panel ai-hero"><div class="ai-rank"><small>Rang mondial</small><b>${me.rank}<sup>e</sup></b><span class="${me.rank < A.rank0 ? 'good' : me.rank > A.rank0 ? 'bad' : 'muted'}">${me.rank < A.rank0 ? '▲ ' + (A.rank0 - me.rank) + ' depuis 2027' : me.rank > A.rank0 ? '▼ ' + (me.rank - A.rank0) + ' depuis 2027' : 'comme en 2027'}</span></div>
        <div class="ai-rank"><small>Dans l’Union</small><b>${A.euRank}<sup>${A.euRank === 1 ? 'er' : 'e'}</sup></b><span class="muted">sur les quatre grands</span></div>
        <div class="ai-rank"><small>Indice national</small><b>${nf0.format(me.v)}</b><span class="muted">États-Unis 2027 = 100</span></div>
        <p class="small">L’indice mesure la puissance de calcul, les talents, la recherche, les champions nationaux et la diffusion de l’IA dans les entreprises. Les États-Unis et la Chine investissent des centaines de milliards : rester dans la course demande un effort continu.</p></section>
      ${(() => { const X = M.aiTier(S); const fx = [['Croissance', X.tier.growth ? (X.tier.growth > 0 ? '+' : '−') + nf1.format(Math.abs(X.tier.growth) * 100) + ' pt d’indicateur' : 'neutre', X.tier.growth > 0 ? 'good' : X.tier.growth < 0 ? 'bad' : ''], ['Attractivité', X.tier.attract ? (X.tier.attract > 0 ? '+' : '−') + nf0.format(Math.abs(X.tier.attract) * 100) + ' pts' : 'neutre', X.tier.attract > 0 ? 'good' : X.tier.attract < 0 ? 'bad' : ''], ['Productivité', (X.prod >= 0 ? '+' : '−') + nf1.format(Math.abs(X.prod) * 100) + ' pt', X.prod > 0 ? 'good' : 'bad'], ['Emplois de bureau', (X.office >= 0 ? '+' : '−') + nf1.format(Math.abs(X.office) * 100) + ' pt', X.office < -0.005 ? 'bad' : '']];
        return `<section class="panel ai-tier"><div class="panel-head"><h3>Ce que votre rang vous rapporte</h3><p>Chaque palier change votre économie. L’IA détruit aussi des emplois de bureau : former et reconvertir en limite la casse.</p></div>
          <div class="ai-tiers">${X.tiers.map((T, i) => `<div class="ai-t ${T === X.tier ? 'on' : ''}"><small>${i === 0 ? '1er–2e' : i === 1 ? '3e–5e' : i === 2 ? '6e–8e' : 'au-delà'}</small><b>${esc(T.name)}</b><em>${T.growth > 0 ? 'croissance et attractivité en hausse' + (T.champions ? ', champions mondiaux attirés' : '') : T.growth < 0 ? 'talents qui partent, croissance freinée' : 'pas d’avantage particulier'}</em></div>`).join('<span class="ai-ta">›</span>')}</div>
          <div class="ai-fx">${fx.map(([k, v, c]) => `<span class="${c}"><small>${k}</small><b>${v}</b></span>`).join('')}<span><small>Préparation des salariés</small><b>${nf0.format(X.train / 1.2 * 100)} %</b><em>apprentissage, universités, numérique</em></span></div>
          <p class="small muted">L’IA nourrit aussi la composante Technologie de votre puissance et celle de l’Union (Europe et monde › Rapports de force).</p></section>`; })()}
      <div class="cols">
        <section class="panel"><div class="panel-head"><h3>Le classement</h3><p>Indice IA, mis à jour chaque trimestre.</p></div>
          <div class="ai-race">${A.R.map((r, i) => `<div class="ai-row ${r.me ? 'me' : ''}" style="--i:${i}"><span class="ai-pos">${r.rank}</span><span class="ai-name">${esc(r.name)}${r.eu ? ' <small>UE</small>' : ''}</span><span class="ai-track"><span class="ai-bar" style="--w:${(r.v / max * 100).toFixed(1)}%;--c:${colOf(r.id)}"></span></span><b class="num">${nf0.format(r.v)}</b></div>`).join('')}</div></section>
        <section class="panel"><div class="panel-head"><h3>La course dans le temps</h3><p>Vous, les deux géants et votre principal rival européen.</p></div>
          ${series ? lineChart(series, { min: 0, max: yMax, ticks: [0, yMax / 2, yMax], fmt: v => nf0.format(v), h: 200, label: 'Indice IA' }) + `<div class="legend">${ids.map(id => `<span><i style="background:${colOf(id)}"></i>${esc(A.R.find(r => r.id === id).name)}</span>`).join('')}</div>` : '<p class="small muted">La courbe apparaîtra au bout d’un an.</p>'}
        </section>
      </div>
      <section class="panel"><div class="panel-head"><h3>Ce qui fait votre score</h3><p>Points gagnés ou perdus sur chaque pilier depuis le début du mandat, et où agir.</p></div>
        <div class="ai-parts">${A.parts.map(p => `<div class="ai-part"><span class="ai-pi">${I(p.icon)}</span><span><b>${esc(p.name)}</b><small>${esc(p.how)}</small></span><b class="num ${p.v > 0.5 ? 'good' : p.v < -0.5 ? 'bad' : 'muted'}">${p.v >= 0 ? '+' : '−'}${nf1.format(Math.abs(p.v))}</b><button class="btn sm" data-action="open-policy" data-id="${p.pol}">Agir</button></div>`).join('')}</div>
        <p class="small"><b>Pistes les plus utiles :</b> ${weakest.map(p => esc(p.name.toLowerCase()) + ' (' + esc(p.how.toLowerCase()) + ')').join(' ; ')}. Les centres de données et usines de puces attirés par votre attractivité comptent aussi.</p></section>
    </div>`;
  }
  function entTissu(fs, E) {
    const col = (st, title, hint) => { const list = fs.filter(f => f.stage === st && (!f.dead || S.turn - f.dead < 4)).sort((a, b) => (a.dead ? 1 : 0) - (b.dead ? 1 : 0) || b.jobs - a.jobs);
      return `<div class="pipe-col"><div class="pipe-head"><b>${title}</b><span class="num">${list.filter(f => !f.dead).length}</span></div><p class="small muted">${hint}</p>${list.map(firmCard).join('') || '<p class="small muted">Aucune pour l’instant.</p>'}</div>`; };
    return `<section class="panel"><div class="panel-head"><h3>Le tissu économique</h3><p>De la jeune pousse à la multinationale : chaque entreprise vit au rythme de sa filière et de vos choix. Celles qui réussissent montent d’un cran, celles qui échouent ferment ou se font racheter. Cliquez sur une entreprise.</p></div>
        <div class="pipeline">${col('startup', 'Jeunes pousses', 'Naissent quand le financement suit ; meurent ou se font racheter sinon.')}${col('eti', 'En croissance', 'Deviennent des champions au-delà de 20 000 emplois, si leur santé tient.')}${col('champion', 'Champions nationaux', 'Leaders de leur filière : exportent, entraînent leurs sous-traitants.')}${col('multi', 'Multinationales', 'Conquièrent le monde ; relocalisent ou délocalisent selon le pays.')}</div>
        <div class="foreign-row">${col('foreign', 'Groupes étrangers implantés', 'Viennent quand le pays est attractif, repartent quand il ne l’est plus.')}</div></section>
      <section class="panel"><div class="panel-head"><h3>L’actualité des entreprises</h3></div>
        ${E.news.length ? `<ul class="clean firm-news">${E.news.map(n => `<li><small class="muted">${esc(M.quarterLabel(n.turn))}</small><button class="link" data-action="open-firm" data-id="${n.id}">${esc(n.name)}</button><span class="${n.tone === 'bad' ? 'bad' : n.tone === 'good' ? 'good' : ''}">${esc(n.text)}</span></li>`).join('')}</ul>` : '<p class="small muted">Rien de notable pour l’instant.</p>'}</section>`;
  }
  // ------------------------------------------------------------------ commerce extérieur : le solde, ses causes, les filières, les partenaires
  const TRADE_TO_SECTOR = { agri: 'agriculture', industrie: 'industrie', automobile: 'automobile', aeronautique: 'aeronautique', pharma: 'pharma', energie: 'energie', numerique: 'numerique', tourisme: 'tourisme', finance: 'finance' };
  const mdS = v => (v >= 0 ? '+' : '−') + nf0.format(Math.abs(v)) + ' Md€';
  function entCommerce() {
    const t = M.tradeStats(S), Dr = M.tradeDrivers(S), rows = M.tradeSectors(S), P = M.tradePartners(S);
    const hist = S.history.filter(h => h.tr), k0 = S.history.length ? S.history[0].gdp / S.gdp : 1;
    const bal = t.balance, pctGdp = bal / S.gdp, cover = t.exports / t.imports;
    const delta = Dr ? Dr.now - Dr.start : 0;
    const act = Dr ? Dr.rows.filter(r => r.kind !== 'demand' && r.kind !== 'world') : [], worst = [...act].sort((a, b) => a.value - b.value)[0], best = [...act].sort((a, b) => b.value - a.value)[0];
    const verdict = !Dr || Math.abs(delta) < 2 ? 'Votre solde n’a presque pas bougé depuis le début du mandat.'
      : delta < 0 ? `Votre solde s’est dégradé de ${nf0.format(-delta)} Md€ par an depuis le début du mandat${worst && worst.value < -1 ? `, surtout à cause de : ${worst.label.toLowerCase()}` : ''}.`
        : `Votre solde s’est amélioré de ${nf0.format(delta)} Md€ par an depuis le début du mandat${best && best.value > 1 ? `, surtout grâce à : ${best.label.toLowerCase()}` : ''}.`;
    // 1. le tableau de bord
    const mxXM = Math.max(t.exports, t.imports);
    const hero = `<section class="panel tr-hero">
      <div class="tr-big"><span class="label">Solde commercial</span><b class="${toneOf(bal)}">${mdS(bal)}<small> par an</small></b>
        <span class="tr-sub">${pctGdp >= 0 ? '+' : '−'}${nf1.format(Math.abs(pctGdp) * 100)} % du PIB${Dr ? ` · ${Dr.gdpPct0 >= 0 ? '+' : '−'}${nf1.format(Math.abs(Dr.gdpPct0) * 100)} % au début du mandat` : ''}</span>
        <p class="tr-verdict ${delta < -2 ? 'bad' : delta > 2 ? 'good' : ''}">${esc(verdict)}</p></div>
      <div class="tr-xm">
        <div class="tr-xm-row"><span>Ventes à l’étranger</span><span class="tr-xm-track"><i class="x" style="width:${(t.exports / mxXM * 100).toFixed(1)}%"></i></span><b class="num">${nf0.format(t.exports)}<small> Md€</small></b></div>
        <div class="tr-xm-row"><span>Achats à l’étranger</span><span class="tr-xm-track"><i class="m" style="width:${(t.imports / mxXM * 100).toFixed(1)}%"></i></span><b class="num">${nf0.format(t.imports)}<small> Md€</small></b></div>
        <p class="small">Pour 100 € achetés à l’étranger, le pays en vend <b>${nf0.format(cover * 100)} €</b>${Dr ? ` (${nf0.format(Dr.cover0 * 100)} € au début du mandat)` : ''}. ${bal < 0 ? 'Un déficit, c’est une part de votre demande qui fait tourner des usines à l’étranger.' : 'Un excédent soutient l’emploi et la croissance chez vous.'}</p>
      </div>
      ${(() => { const TP = M.tradeByActor(S), sel = ui.trP && TP.some(q => q.id === ui.trP) ? ui.trP : 'all', k = TP.findIndex(q => q.id === sel), hp = S.history.filter(h => h.ta && h.ta[sel]);
        const SHORT = { union: 'Union', golfe: 'Golfe', asie: 'Japon-Corée', latam: 'Am. latine', ru: 'Royaume-Uni', usa: 'États-Unis' };
        const seg = `<div class="seg tr-seg wrap">${[['all', 'Tous'], ...TP.map(q => [q.id, SHORT[q.id] || q.name])].map(([id, l]) => `<button class="seg-b" aria-pressed="${sel === id}" data-action="tr-p" data-id="${id}">${esc(l)}</button>`).join('')}</div>`;
        const mini = `<div class="tr-mini">${TP.map(q => { const v = S.history.filter(h => h.ta && h.ta[q.id]).map(h => h.ta[q.id][0] - h.ta[q.id][1]); return `<button class="tr-mc ${sel === q.id ? 'on' : ''}" data-action="tr-p" data-id="${q.id}"><span>${esc(SHORT[q.id] || q.name)}</span><b class="num ${toneOf(q.x - q.m)}">${mdS(q.x - q.m)}</b>${v.length > 1 ? spark(v, toneOf(q.x - q.m)) : '<small class="muted">courbe au prochain trimestre</small>'}<small>${nf0.format(q.x)} vendus · ${nf0.format(q.m)} achetés</small></button>`; }).join('')}</div>`;
        if (sel === 'all') return seg + mini;
        const q = TP[k], xs = hp.map(h => h.ta[sel][0]), ms = hp.map(h => h.ta[sel][1]);
        return seg + `<div class="tr-chart">${xs.length > 1 ? (() => { const sc = niceScale(xs.concat(ms)); return lineChart([{ values: xs, color: 'var(--tr-x)', w: 2.2 }, { values: ms, color: 'var(--tr-m)', w: 2.2 }], { h: 130, min: sc.min, max: sc.max, ticks: sc.ticks, fmt: v => nf0.format(v) }); })() : '<p class="small muted">La courbe apparaîtra à la fin du trimestre.</p>'}
          <div class="legend"><span><i style="background:var(--tr-x)"></i>Vos ventes · ${nf0.format(q.x)} Md€</span><span><i style="background:var(--tr-m)"></i>Achats · ${nf0.format(q.m)} Md€</span><b class="${toneOf(q.x - q.m)}">Solde ${mdS(q.x - q.m)}</b></div>
          <p class="small muted">${[q.parts.energie > 1 ? `dont ${nf0.format(q.parts.energie)} Md€ de gaz et de pétrole` : '', q.parts.voitures > 0.5 ? `dont ${nf0.format(q.parts.voitures)} Md€ de voitures électriques` : '', q.parts.surtaxes < -0.5 ? `ventes perdues par leurs surtaxes : ${nf0.format(-q.parts.surtaxes)} Md€` : '', q.parts.accords > 0.5 ? `ventes gagnées par vos accords : ${nf0.format(q.parts.accords)} Md€` : '', q.parts.vosDroits < -0.5 ? `achats évités par vos droits de douane : ${nf0.format(-q.parts.vosDroits)} Md€` : ''].filter(Boolean).join(' · ') || 'Échanges ordinaires.'}</p></div>`; })()}
      ${(!ui.trP || ui.trP === 'all') && hist.length > 1 ? (() => { const all = hist.flatMap(h => [h.tr.x, h.tr.m]), lo = Math.floor(Math.min(...all) * 0.97 / 50) * 50, hi = Math.ceil(Math.max(...all) * 1.02 / 50) * 50; return `<div class="tr-chart">${lineChart([{ values: hist.map(h => h.tr.x), color: 'var(--tr-x)', w: 2.2 }, { values: hist.map(h => h.tr.m), color: 'var(--tr-m)', w: 2.2 }], { h: 130, min: lo, max: hi, ticks: [lo, (lo + hi) / 2, hi], fmt: v => nf0.format(v) })}<div class="legend"><span><i style="background:var(--tr-x)"></i>Ventes</span><span><i style="background:var(--tr-m)"></i>Achats</span><span class="muted">Md€ par an, trimestre par trimestre</span></div></div>`; })() : ''}
    </section>`;
    // 2. pourquoi le solde a bougé (cascade)
    let water = '';
    if (Dr) {
      let cum = Dr.start; const steps = Dr.rows.map(r => { const a = cum; cum += r.value; return { ...r, a, b: cum }; });
      const vals = [Dr.start, Dr.now, 0, ...steps.flatMap(s => [s.a, s.b])], lo = Math.min(...vals), hi = Math.max(...vals), span = Math.max(1, hi - lo);
      const X = v => ((v - lo) / span * 100).toFixed(2);
      const bar = (a, b, cls) => `<span class="wf-track"><span class="wf-zero" style="left:${X(0)}%"></span><i class="${cls}" style="left:${X(Math.min(a, b))}%;width:${Math.max(0.6, Math.abs(b - a) / span * 100).toFixed(2)}%"></i></span>`;
      water = `<section class="panel"><div class="panel-head"><h3>Pourquoi votre solde a bougé</h3><p>De votre solde au début du mandat (à taille d’économie égale) à aujourd’hui : chaque cause, en milliards d’euros par an. En vert ce qui l’améliore, en rouge ce qui le creuse.</p></div>
        <div class="wf">
          <div class="wf-row total"><span class="wf-l">Solde au début du mandat</span>${bar(0, Dr.start, 'tot')}<b class="num">${mdS(Dr.start)}</b><span></span></div>
          ${steps.length ? steps.map(s => `<div class="wf-row"><span class="wf-l">${esc(s.label)}</span>${bar(s.a, s.b, s.value >= 0 ? 'up' : 'down')}<b class="num ${toneOf(s.value)}">${mdS(s.value)}</b>${s.act ? `<button class="btn sm" data-action="${s.act.action}" data-id="${esc(s.act.id)}">Agir</button>` : '<span></span>'}</div>`).join('') : '<p class="small muted">Rien n’a encore bougé.</p>'}
          <div class="wf-row total"><span class="wf-l">Solde aujourd’hui</span>${bar(0, Dr.now, 'tot')}<b class="num ${toneOf(Dr.now)}">${mdS(Dr.now)}</b><span></span></div>
        </div>
        <p class="small muted">La compétitivité des exportateurs dépend de leurs coûts (impôts de production, énergie, salaires), de l’innovation, des infrastructures et de vos accords. Ouvrez-la pour voir ce qui la fait bouger.</p></section>`;
    }
    // 3. filière par filière (graphique en papillon)
    const mx = Math.max(...rows.flatMap(r => [r.exp, r.imp]), 1);
    const sorted = [...rows].sort((a, b) => b.bal - a.bal);
    const fly = `<section class="panel"><div class="panel-head"><h3>Filière par filière</h3><p>À gauche ce que chaque filière achète à l’étranger, à droite ce qu’elle y vend. Le solde dit si elle rapporte ou coûte des devises. Cliquez pour ouvrir la filière.</p></div>
      <div class="bf"><div class="bf-row bf-head"><span></span><span class="bf-hl">${'Achats'} ←</span><span class="bf-hr">→ ${'Ventes'}</span><span>Solde</span><span>Depuis le début</span></div>
      ${sorted.map(r => { const d = r.bal0 == null ? null : r.bal * k0 - r.bal0, sec = TRADE_TO_SECTOR[r.id];
        const tags = [...r.taxed.map(pid => `<span class="bf-tag bad" title="Surtaxe de 25 % imposée par ${esc(M.POW[pid].name)}">${I('alert')}surtaxe ${esc(M.POW[pid].name)}</span>`), ...r.deals.map(id => `<span class="bf-tag good" title="${esc(M.DEAL[id].name)}">${I('handshake')}accord</span>`)].join('');
        return `<button class="bf-row" data-action="open-sector" data-id="${sec}" title="${esc(r.note || '')}">
          <span class="bf-name"><b>${esc(r.name)}</b>${tags}</span>
          <span class="bf-l"><i style="width:${(r.imp / mx * 100).toFixed(1)}%"></i><small class="num">${nf0.format(r.imp)}</small></span>
          <span class="bf-r"><i style="width:${(r.exp / mx * 100).toFixed(1)}%"></i><small class="num">${nf0.format(r.exp)}</small></span>
          <b class="num ${toneOf(r.bal)}">${mdS(r.bal)}</b>
          <span class="num small ${d == null || Math.abs(d) < 0.5 ? 'muted' : toneOf(d)}">${d == null || Math.abs(d) < 0.5 ? 'stable' : (d > 0 ? '▲ +' : '▼ −') + nf0.format(Math.abs(d))}</span></button>`; }).join('')}
      <div class="bf-row bf-tot"><span><b>Total</b></span><span class="bf-l num">${nf0.format(t.imports)}</span><span class="bf-r num">${nf0.format(t.exports)}</span><b class="num ${toneOf(bal)}">${mdS(bal)}</b><span class="num small ${toneOf(delta)}">${Math.abs(delta) < 0.5 ? 'stable' : (delta > 0 ? '▲ +' : '▼ −') + nf0.format(Math.abs(delta))}</span></div></div>
      <div class="legend"><span><i style="background:var(--tr-m)"></i>Achats à l’étranger</span><span><i style="background:var(--tr-x)"></i>Ventes à l’étranger</span><span class="muted">Md€ par an · « depuis le début » à taille d’économie égale</span></div></section>`;
    // 4. les partenaires
    const part = `<section class="panel"><div class="panel-head"><h3>Vos partenaires</h3><p>Leur poids dans vos ventes, l’état de la relation, les surtaxes qu’ils vous imposent et les accords possibles. Vos propres droits de douane les irritent : au-delà d’un seuil, ils ripostent.</p></div>
      <div class="tp-grid">${P.map(p => { const state = p.retal.length ? 'bad' : p.deals.length ? 'good' : p.prov > 0.08 ? 'warn' : '';
        const word = p.retal.length ? 'Guerre commerciale' : p.deals.length ? 'Accord en vigueur' : p.prov > 0.08 ? 'Tensions' : p.rel > 0.6 ? 'Relation cordiale' : 'Relation normale';
        return `<div class="tp ${state}"><div class="tp-h"><b>${esc(p.name)}</b><span class="tp-st ${state}">${word}</span></div>
          ${(() => { const q = M.tradeByPartner(S).find(z => z.id === p.id); return q ? `<div class="tp-xm"><span><small>Vous leur vendez</small><b class="num">${nf0.format(q.x)} Md€</b></span><span><small>Vous leur achetez</small><b class="num">${nf0.format(q.m)} Md€</b></span><span><small>Solde</small><b class="num ${toneOf(q.x - q.m)}">${mdS(q.x - q.m)}</b></span></div>` : ''; })()}
          <div class="tp-share"><span class="tp-track"><i style="width:${(p.share * 100).toFixed(1)}%"></i></span><span class="small"><b class="num">${nf0.format(p.share * 100)} %</b> de vos ventes</span></div>
          <div class="tp-rel"><span class="small muted">Relation</span><span class="meter ${p.rel > 0.6 ? 'lv-good' : p.rel > 0.42 ? 'lv-mid' : 'lv-bad'}"><i style="width:${p.rel * 100}%"></i></span><b class="num small">${nf0.format(p.rel * 100)}</b></div>
          ${p.retal.map(r => `<p class="tp-line bad">${I('alert')}<span>Surtaxe de 25 % sur votre ${esc(r.name)} depuis ${esc(M.quarterLabel(r.since))}. Elle tombera si vous retirez ce qui les fâche (${esc(p.why)}).</span></p>`).join('')}
          ${!p.retal.length && p.prov > 0.08 && p.why ? `<p class="tp-line warn">${I('alert')}<span>Ils s’agacent de vos mesures (${esc(p.why)}) : risque de représailles.</span></p>` : ''}
          ${p.deals.map(d => `<p class="tp-line good">${I('handshake')}<span>${esc(d.label)}${d.ramp < 0.99 ? ` · montée en charge ${nf0.format(d.ramp * 100)} %` : ''}</span></p>`).join('')}
          ${p.offers.length ? `<div class="tp-offers">${p.offers.map(o => `<button class="tp-offer" data-action="open-policy" data-id="${esc(o.host)}"><b>Négocier : ${esc(o.label.charAt(0).toLowerCase() + o.label.slice(1))}</b><small>En échange : ${esc(o.give.charAt(0).toLowerCase() + o.give.slice(1))}</small></button>`).join('')}</div>` : ''}
        </div>`; }).join('')}</div>
      <div><div class="label">Vos leviers</div>${polButtons(['protectionnisme', 'aides_entreprises', 'recherche', 'infrastructures', 'renouvelables', 'nucleaire'])}</div></section>`;
    const FA = M.flowAll(S).sort((a, b) => b.imp - a.imp), WS = M.wpStats(S), byId = Object.fromEntries(WS.actors.map(a => [a.id, a]));
    const prods = `<section class="panel"><div class="panel-head"><h3>Vos achats, produit par produit</h3><p>Ce que vous achetez à chaque puissance, ce que votre production a déjà repris, et vos droits ciblés. Cliquez sur un produit pour le taxer et voir la courbe des effets sur trois ans.</p></div>
      <div class="fl2 all">${FA.map((f, n) => { const a = byId[f.id]; return (n === 10 ? '</div><details class="fl2-more"><summary>Voir les ' + (FA.length - 10) + ' autres produits</summary><div class="fl2 all">' : '') + (() => { return `<button class="fl2-r" data-action="open-flow" data-id="${f.id}" data-i="${f.i}"><span class="fl2-n"><b>${esc(f.what)}</b><small style="color:${a.color}">${esc(a.name)}</small></span>
        <span class="fl2-v"><b class="num">${mdf(f.imp)}</b><small class="${f.imp < f.base * 0.97 ? 'good' : f.imp > f.base * 1.03 ? 'bad' : ''}">${Math.abs(f.imp - f.base) < f.base * 0.03 ? 'par an' : (f.imp < f.base ? '▼ ' : '▲ ') + mdf(Math.abs(f.base - f.imp)) + (f.fil === 'energie' ? ' (volume et prix)' : '')}</small></span>
        <span class="fl2-s"><span class="fl2-bar"><i style="width:${(Math.max(0, f.sub) * 100).toFixed(0)}%"></i></span><small class="${f.sub > 0.15 ? 'good' : f.sub < -0.02 ? 'bad' : ''}">${f.fil === 'energie' ? (Math.abs(f.sub) < 0.01 ? 'volume stable' : f.sub < 0 ? `volume +${nf0.format(-f.sub * 100)} %` : `volume −${nf0.format(f.sub * 100)} %`) : nf0.format(f.sub * 100) + ' % produit chez vous'}</small></span>
        <span class="fl2-t ${f.t > 0 || f.n > 0 ? 'on' : ''}">${[f.t > 0 ? 'droits ' + Math.round(f.t * 100) + ' %' : '', f.n > 0 ? (f.n >= 0.75 ? 'quota' : 'normes') : ''].filter(Boolean).join(' · ') || 'régler'} ›</span></button>`; })(); }).join('')}</div>${FA.length > 10 ? '</details>' : ''}
      <p class="small muted">Total : ${mdf(FA.reduce((a, f) => a + f.imp, 0))} d’achats suivis ici, ${mdf(FA.reduce((a, f) => a + f.rev, 0))} de recettes douanières ciblées.</p></section>`;
    const FX = M.flowXAll(S).sort((a, b) => b.x - a.x);
    const sells = `<section class="panel"><div class="panel-head"><h3>Vos ventes, produit par produit</h3><p>Ce que chaque puissance vous achète, comment ça évolue, et votre soutien à l’export. Cliquez pour régler le soutien et voir la courbe sur trois ans.</p></div>
      <div class="fl2 all">${FX.map((f, n) => { const a = byId[f.id]; return (n === 10 ? '</div><details class="fl2-more"><summary>Voir les ' + (FX.length - 10) + ' autres produits</summary><div class="fl2 all">' : '') + `<button class="fl2-r ex" data-action="open-flowx" data-id="${f.id}" data-i="${f.i}"><span class="fl2-n"><b>${esc(f.what)}</b><small style="color:${a.color}">${esc(a.name)}</small></span>
        <span class="fl2-v"><b class="num">${mdf(f.x)}</b><small class="${f.x > f.base * 1.03 ? 'good' : f.x < f.base * 0.97 ? 'bad' : ''}">${Math.abs(f.x - f.base) < f.base * 0.03 ? 'par an' : (f.x > f.base ? '▲ ' : '▼ ') + mdf(Math.abs(f.x - f.base))}</small></span>
        <span class="fl2-s"><small>${f.xs > 0 ? 'soutien ' + Math.round(f.xs * 100) + ' % · ' + mdf(f.cost) + '/an' : 'sans soutien'}</small></span><span class="fl2-t ${f.xs > 0 ? 'on good' : ''}">${f.xs > 0 ? 'soutenu' : 'soutenir'} ›</span></button>`; }).join('')}</div>${FX.length > 10 ? '</details>' : ''}
      <p class="small muted">Total : ${mdf(FX.reduce((a, f) => a + f.x, 0))} de ventes suivies ici, dont ${mdf(FX.reduce((a, f) => a + f.gain, 0))} grâce à votre soutien (coût ${mdf(FX.reduce((a, f) => a + f.cost, 0))} par an).</p></section>`;
    return hero + prods + sells + water + fly + part;
  }
  // ------------------------------------------------------------------ les filières, en fiches lisibles
  function spark(vals, cls) {
    if (!vals || vals.length < 2) return '';
    const mn = Math.min(...vals), mxv = Math.max(...vals), mid = (mn + mxv) / 2, sp = Math.max(mxv - mn, Math.abs(mid) * 0.06, 1e-6), lo = mid - sp / 2, W = 100, H = 26;
    const pts = vals.map((v, i) => `${(i / (vals.length - 1) * W).toFixed(1)},${(H - 2 - (v - lo) / sp * (H - 4)).toFixed(1)}`).join(' ');
    return `<svg class="spark ${cls}" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true"><polyline points="${pts}" fill="none" vector-effect="non-scaling-stroke"/></svg>`;
  }
  // ------------------------------------------------------------------ les filières : marché mondial d'un côté, santé chez vous de l'autre
  const STAGE_C = { emergente: 'var(--c-institutions)', croissance: 'var(--good)', mature: 'var(--accent)', declin: 'var(--bad)' };
  const STAGE_W = { emergente: 'Marché naissant', croissance: 'Marché en croissance', mature: 'Marché mûr', declin: 'Marché en déclin' };
  const jobsK = v => v >= 1000 ? nf1.format(v / 1000) + ' M' : nf0.format(v) + ' 000';
  const jobsN = v => Math.abs(v) >= 1e6 ? nf1.format(v / 1e6) + ' million' + (Math.abs(v) >= 2e6 ? 's' : '') : nf0.format(Math.round(Math.abs(v) / 100) * 100);
  function chainDots(chain) { return chain.map(d => { const lvl = d.kind === 'f' ? (d.sov > 0.5 ? 'ok' : d.sov > 0.25 ? 'mid' : 'weak') : (d.tension > 0.6 ? 'bad' : d.tension > 0.2 ? 'mid' : 'ok'); return `<i class="cd ${lvl}" title="${esc(d.kind === 'f' ? d.name + ' : ' + Math.round(d.sov * 100) + ' % produit chez vous' : d.what + ' (' + d.name + ') : ' + (d.tension > 0.6 ? 'approvisionnement menacé' : d.tension > 0.2 ? 'tensions' : 'calme'))}"></i>`; }).join(''); }
  // emplois chez vous, trimestre par trimestre (en milliers)
  function filJobsHist(f) {
    if (f.fresh) return S.history.filter(h => h.fs && h.fs[f.id] != null).map(h => f.jobs0 * h.fs[f.id]);
    return S.history.filter(h => h.sj && h.sj[f.id] != null).map(h => h.sj[f.id] * 1000);
  }
  // évolution sur un an (ou depuis le début si moins d'un an)
  function filNat(f) {
    const h = filJobsHist(f), now = f.jobs, back = h.length >= 5 ? h[h.length - 5] : h.length ? h[0] : f.jobs0, span = h.length >= 5 ? 1 : Math.max(0.25, (h.length) / 4);
    const g = back > 0 ? (now / back - 1) / span : 0;
    const word = g > 0.015 ? ['En progrès', 'good'] : g < -0.015 ? ['En recul', 'bad'] : ['Stable', ''];
    return { h, g, word, since: f.jobs - f.jobs0 };
  }
  function filCard(f) {
    const N = filNat(f), sec = f.ind ? M.sectorStats(S).rows.find(r => r.id === f.id) : null, tr = f.ind ? M.tradeSectors(S).find(x => x.ind === f.ind) : null;
    return `<button class="fc fl2 ${N.g < -0.015 ? 'down' : N.g > 0.015 ? 'up' : ''}" data-action="open-fil" data-id="${f.id}" style="--sc:${STAGE_C[f.stageNow]}">
      <div class="fc-h"><span class="fc-ic">${I(f.icon)}</span><b>${esc(f.name)}</b><span class="pill sm ${N.word[1]}">${N.word[0]}</span></div>
      <div class="fc-main"><div><span class="fc-big num">${jobsK(f.jobs)}</span><span class="fc-d num ${toneOf(N.g)}">emplois · ${Math.abs(N.g) < 0.002 ? 'stables' : (N.g > 0 ? '▲ +' : '▼ −') + nf1.format(Math.abs(N.g) * 100) + ' % sur un an'}</span></div>${spark(N.h, Math.abs(N.g) < 0.003 ? 'flat' : N.g >= 0 ? 'up' : 'down')}</div>
      <div class="fc-stats">
        <span><small>Monde</small><b class="num ${f.world >= 0 ? 'good' : 'bad'}">${f.world >= 0 ? '+' : '−'}${nf0.format(Math.abs(f.world))} %/an</b><em style="color:var(--sc)">${({ emergente: 'naissant', croissance: 'croissance', mature: 'mûr', declin: 'déclin' })[f.stageNow]}</em></span>
        ${tr ? `<span><small>Solde</small><b class="num ${toneOf(tr.bal)}">${mdS(tr.bal)}</b><em>avec l’étranger</em></span>` : `<span><small>Export</small><b class="num">${mdf(f.exp)}</b><em>par an</em></span>`}
        ${sec ? `<span><small>Salaire</small><b class="num">${nf0.format(sec.wage)} €</b><em class="${toneOf(sec.wage - sec.wage0)}">${Math.abs(sec.wage / sec.wage0 - 1) < 0.002 ? '=' : (sec.wage > sec.wage0 ? '+' : '−') + nf1.format(Math.abs(sec.wage / sec.wage0 - 1) * 100) + ' %'}</em></span>` : `<span><small>Soutien</small><b class="num">${f.spend > 0.05 ? mdf(f.spend) : '—'}</b><em>${f.spend > 0.05 ? 'par an' : 'aucun'}</em></span>`}
      </div>
      <div class="flc-f"><span class="flc-chain">${f.chain.length ? `Chaîne ${chainDots(f.chain)}` : '<small>pas de dépendance critique</small>'}</span>${Math.abs(f.trend) > 0.002 ? `<span class="flc-tr ${f.trend > 0 ? 'good' : 'bad'}">${I('globe')} ${f.trend > 0 ? 'portée' : 'bousculée'} par l’actualité</span>` : ''}${f.spend > 0.05 && f.ind ? `<span>Soutien ${mdf(f.spend)}/an</span>` : ''}</div></button>`;
  }
  function filCards() {
    const F = M.filStats(S), old = F.filter(f => f.ind), fresh = F.filter(f => f.fresh);
    return `<section class="panel"><div class="panel-head"><h3>Les filières</h3><p>Chaque carte dit deux choses : comment va le <b>marché mondial</b> (sur lequel vous n’avez pas prise) et comment va la filière <b>chez vous</b> (emplois sur un an, la petite courbe). Ouvrez-en une pour savoir pourquoi, et pour régler tout ce qui la concerne.</p></div>
      <div class="label">Les grandes filières</div><div class="fc-grid">${old.map(filCard).join('')}</div>
      <div class="label">Les filières d’avenir · petites au départ, rapides si vous les soutenez</div><div class="fc-grid">${fresh.map(filCard).join('')}</div>
      <p class="small muted">Chaîne : un point vert = maillon sûr, orange = fragile, rouge = menacé. Le soutien budgétaire aux filières coûte au total ${mdf(F.reduce((a, f) => a + f.spend, 0))} par an.</p></section>`;
  }
  // ce que fait un levier : sur la filière, en emplois, sur les autres filières
  function levFxText(f, l, v) {
    const x = M.filLeverFx(S, l.id, v); if (!x || v <= 0) return 'Aucun effet tant qu’il est à zéro.';
    const a = [];
    if (x.ind != null) a.push(`production +${nf1.format(x.ind / Math.max(0.2, (S.indStart || {})[f.ind] ?? 0.45) * 100)} %`);
    if (x.growth != null) a.push(`croissance +${nf1.format(x.growth * 100)} %/an`);
    a.push(`≈ +${jobsN(x.jobs)} emplois ${x.growth != null ? 'en 4 ans' : 'à terme'}`);
    x.feeds.forEach(fd => a.push(`${fd.name.toLowerCase()} +${nf1.format(fd.growth * 100)} %/an`));
    if (x.sov) a.push(`chaîne plus souveraine (+${nf0.format(x.sov * 100)} pts)`);
    return a.join(' · ');
  }
  // le marché mondial de la filière : qui le tient, comment ça bouge, la guerre des prix
  const ART = { chine: 'la Chine', usa: 'les États-Unis', asie: 'le Japon et la Corée' };
  function mkPanel(fid) {
    const K = M.mkStats(S, fid); if (!K) return '';
    const segs = [{ id: 'you', name: M.countryName ? M.countryName(S) : 'Vous', v: K.you, color: 'var(--accent)' }, ...K.riv, { id: 'other', name: 'Reste du monde', v: K.other, color: 'var(--line)' }];
    const ahead = K.riv.filter(r => r.v > K.you).sort((a, b) => b.v - a.v), behind = K.riv.filter(r => r.v <= K.you).sort((a, b) => b.v - a.v);
    const verdict = K.rank === 1 ? `Vous êtes en tête du marché mondial, devant ${behind.map(r => ART[r.id]).join(', ')}.` : `Vous êtes ${K.rank}e, derrière ${ahead.map(r => ART[r.id]).join(', ')}${behind.length ? `, devant ${behind.map(r => ART[r.id]).join(', ')}` : ''}.`;
    const H = K.hist, ch = H.you.length > 1 ? (() => { const all = H.you.concat(H.chine, H.usa, H.asie), sc = niceScale(all.concat([0])); return lineChart([{ values: H.you, color: 'var(--accent)', w: 2.8 }, ...K.riv.map(r => ({ values: H[r.id], color: r.color, w: 1.6 }))], { min: Math.max(0, sc.min), max: sc.max, ticks: sc.ticks.filter(v => v >= 0), h: 120, fmt: v => nf0.format(v) + ' %' }); })() : '<p class="small muted">La courbe des parts de marché apparaîtra au prochain trimestre.</p>';
    const W = K.war;
    return `<div class="label">${I('globe')} Le marché mondial : qui le tient</div>
      <div class="mk">
        <div class="mk-bar">${segs.map(x => `<i style="width:${Math.max(0.6, x.v).toFixed(1)}%;background:${x.color}" title="${esc(x.name)} : ${nf1.format(x.v)} %"></i>`).join('')}</div>
        <div class="mk-leg">${segs.filter(x => x.id !== 'other').map(x => `<span class="${x.id === 'you' ? 'me' : ''}"><i style="background:${x.color}"></i>${esc(x.id === 'you' ? 'Vous' : x.name)} <b class="num">${nf1.format(x.v)} %</b></span>`).join('')}<span class="muted"><i style="background:var(--line)"></i>Autres ${nf0.format(K.other)} %</span></div>
        <p class="small">${esc(verdict)} Votre part grandit avec la taille de la filière et votre soutien à l’export ; celle de la Chine progresse d’elle-même sur les marchés en croissance.</p>
        ${ch}
        ${W ? `<div class="nuance on mk-war">${I('alert')}<span><b>${esc(W.title)}</b> jusqu’à ${esc(M.quarterLabel(W.until))}. Pékin vend à perte : votre part et vos ventes reculent, la filière ralentit. ${W.protect > 0.02 ? `Vos droits et normes sur ces produits absorbent ${nf0.format((1 - W.k) * 100)} % du choc.` : 'Un droit anti-dumping ou des normes sur les produits de la filière en absorbent jusqu’à 70 %.'}${W.flows.length ? `<span class="mk-acts">${W.flows.map(x => `<button class="btn sm" data-action="open-flow" data-id="chine" data-i="${x.i}">Taxer ou normer : ${esc(x.what.toLowerCase())}</button>`).join('')}</span>` : ''}</span></div>` : ''}
      </div>`;
  }
  // la chaîne de valeur : amont, la filière, aval, clients étrangers ; le maillon faible en rouge
  function chainPanel(fid) {
    const C = M.filValueChain(S, fid); if (!C) return '';
    const up = C.up.map(d => { const weak = C.weak && ((d.kind === 'f' && C.weak.id === d.id) || (d.kind === 'ext' && C.weak.what === d.what));
      return d.kind === 'f' ? `<button class="vc-n ${weak ? 'weak' : d.sov > 0.5 ? 'ok' : d.sov > 0.25 ? 'mid' : 'lo'}" data-action="open-fil" data-id="${d.id}"><small>Filière nationale</small><b>${esc(d.name)}</b><span class="vc-bar"><i style="width:${(d.sov * 100).toFixed(0)}%"></i></span><em>${Math.round(d.sov * 100)} % produit chez vous</em></button>`
        : `<div class="vc-n ext ${weak ? 'weak' : d.tension > 0.6 ? 'lo' : d.tension > 0.2 ? 'mid' : 'ok'}"><small>Importé · ${esc(d.name)}</small><b>${esc(d.what)}</b><em>${d.tension > 0.6 ? 'approvisionnement menacé' : d.tension > 0.2 ? 'tensions' : 'flux normal'} · pèse ${Math.round(d.w * 100)} %</em></div>`; }).join('') || '<div class="vc-n ok"><b>Aucune dépendance critique</b><em>matières et composants disponibles</em></div>';
    const impT = C.imp.reduce((a, x) => a + x.v, 0);
    const me = `<div class="vc-n me"><small>La filière</small><b>${esc(C.name)}</b>${C.sov != null ? `<span class="vc-bar"><i style="width:${(C.sov * 100).toFixed(0)}%"></i></span><em>${Math.round(C.sov * 100)} % de vos besoins produits chez vous</em>` : ''}${impT > 0.3 ? `<em>encore ${mdf(impT)} importés par an</em>` : ''}</div>`;
    const down = C.down.length ? C.down.map(d => `<button class="vc-n ${d.risk > 0.15 ? 'mid' : 'ok'}" data-action="open-fil" data-id="${d.id}"><small>Filière cliente</small><b>${esc(d.name)}</b><em>en dépend à ${Math.round(d.w * 100)} %</em></button>`).join('') : '<div class="vc-n dim"><small>Filières clientes</small><em>vend surtout au consommateur</em></div>';
    const cl = C.cl.length ? C.cl.slice(0, 4).map(c => `<button class="vc-n cl" data-action="open-flowx" data-id="${c.id}" data-i="${c.i}" style="--cc:${c.color}"><small>${esc(c.name)}</small><b>${esc(c.what)}</b><em>${mdf(c.v)} par an</em></button>`).join('') : '<div class="vc-n dim"><small>Clients étrangers</small><em>peu d’exportations suivies</em></div>';
    const col = (t, body) => `<div class="vc-col"><span class="vc-h">${t}</span>${body}</div>`;
    const W = C.weak;
    return `<div class="label">Sa chaîne de valeur, de la matière première au client</div>
      <div class="vc">${col('Amont', up)}<span class="vc-arr" aria-hidden="true"></span>${col('Chez vous', me)}<span class="vc-arr" aria-hidden="true"></span>${col('Aval', down)}<span class="vc-arr" aria-hidden="true"></span>${col('Clients étrangers', cl)}</div>
      ${W ? `<div class="vc-weak">${I('alert')}<div><b>Maillon faible : ${esc(W.kind === 'f' ? W.name.toLowerCase() : W.what + ' (' + W.name + ')')}</b><span>S’il casse, la filière perd jusqu’à ${nf1.format(Math.abs(C.cut.own) * 100)} point${Math.abs(C.cut.own) >= 0.02 ? 's' : ''} de croissance par an${C.cut.down.length ? `, et l’onde se propage en aval : ${C.cut.down.map(d => esc(d.name.toLowerCase())).join(', ')}` : ''}. ${W.kind === 'f' ? `Le produire chez vous : <button class="link" data-action="open-fil" data-id="${W.id}">ouvrir la filière</button>.` : `Le sécuriser : <button class="link" data-action="open-actor" data-id="${W.pid === 'orient' ? 'chine' : W.pid === 'atlantique' ? 'usa' : 'golfe'}">stocks, accord ou diversification</button>.`}</span></div></div>`
        : '<p class="small muted">Aucun maillon fragile pour l’instant. Une crise, des surtaxes ou une relation dégradée avec un fournisseur peuvent en créer un.</p>'}`;
  }
  function filSheet(id) {
    const f = M.filStats(S).find(x => x.id === id); if (!f) return '';
    const N = filNat(f), sec = f.ind ? M.sectorStats(S).rows.find(r => r.id === f.id) : null, tr = f.ind ? M.tradeSectors(S).find(x => x.ind === f.ind) : null;
    const fig = f.ind ? M.figures(S).find(x => x.ind === f.ind) : null;
    const K = { emergente: 'Le marché mondial naît à peine : chaque euro y porte loin, mais tout part de petit.', croissance: 'Le marché mondial grandit : c’est le bon moment pour investir.', mature: 'Le marché mondial est installé : les aides rapportent moins, la bataille se joue sur les coûts.', declin: 'Le marché mondial recule : soutenir coûte cher et rapporte peu, sauf à se transformer.' }[f.stageNow];
    // pourquoi elle va bien ou mal chez vous
    let why = '';
    if (f.fresh) { const gp = M.filGrowthParts(S, f.id), tot = gp.reduce((a, p) => a + p.value, 0);
      why = `<div class="why">${gp.map(p => `<div class="why-row"><span class="why-l">${esc(p.label)}</span><b class="num ${toneOf(p.value)}">${sign(p.value * 100, v => nf1.format(v))} %/an</b></div>`).join('')}<div class="why-row tot"><span class="why-l"><b>Croissance chez vous</b></span><b class="num ${toneOf(tot)}">${sign(tot * 100, v => nf1.format(v))} %/an</b></div></div>`; }
    else if (fig) { const parts = (fig.parts || []).filter(p => Math.abs(p.value) > 1e-3).sort((a, b) => Math.abs(b.value) - Math.abs(a.value)).slice(0, 7);
      why = parts.length ? `<div class="why">${parts.map(p => `<div class="why-row"><span class="why-l">${esc(p.label)}</span><b class="num ${toneOf(p.value * (fig.good || 1))}">${figDeltaFmt(fig, p.value)}</b></div>`).join('')}</div><p class="small muted">Effet sur « ${esc(fig.label.toLowerCase())} » depuis le début du mandat, cause par cause. <button class="link" data-action="open-fig" data-id="${fig.id}">Voir le détail</button></p>` : '<p class="small muted">Rien n’a encore bougé depuis le début du mandat.</p>'; }
    const pols = (f.pols || []).filter(pid => M.POL[pid]);
    const polFx = pid => fig ? (fig.parts || []).filter(p => (p.kind === 'policy' || p.kind === 'lever') && p.id === pid).reduce((a, p) => a + p.value, 0) : 0;
    const firms = M.firmStats(S).filter(x => !x.dead && (x.fil === f.id || (!x.fil && f.ind && x.sector === f.id)));
    return `<div class="sheet-head"><span class="sheet-icon">${I(f.icon)}</span><div><div class="label">Filière${f.fresh ? ' d’avenir' : ''}</div><h2>${esc(f.name)}</h2></div></div>
      ${f.id === 'place' ? `<div class="nuance">${I('info')}<span><b>Deux choses différentes</b> : la « solidité financière » mesure la sûreté de vos banques (une réglementation stricte la renforce) ; la place financière mesure leur poids économique, leurs emplois et leurs exportations (une fiscalité attractive, une Bourse profonde et des fintech la font grandir). Trop de réglementation freine la place, trop peu fragilise les banques.</span></div>` : ''}
      <div class="fl-two">
        <div class="fl-box" style="--sc:${STAGE_C[f.stageNow]}"><span class="label">${I('globe')} Le marché mondial</span><b class="fl-st">${esc(STAGE_W[f.stageNow])}</b><span class="num ${f.world >= 0 ? 'good' : 'bad'}">${f.world >= 0 ? '+' : '−'}${nf0.format(Math.abs(f.world))} % par an dans le monde</span><small class="muted">${esc(K)}</small>${Math.abs(f.trend) > 0.002 ? `<small class="${f.trend > 0 ? 'good' : 'bad'}">L’actualité ${f.trend > 0 ? 'la porte' : 'la bouscule'} en ce moment.</small>` : ''}</div>
        <div class="fl-box me"><span class="label">${I('map')} Chez vous</span><b class="fl-st ${N.word[1]}">${N.word[0]}</b><span class="num"><b>${jobsK(f.jobs)}</b> emplois · <span class="${toneOf(N.g)}">${sign(N.g * 100, v => nf1.format(v))} % sur un an</span></span>
          <small class="muted">${N.since >= 0 ? '+' : '−'}${jobsK(Math.abs(N.since))} emplois depuis le début du mandat${tr ? ` · solde extérieur ${mdS(tr.bal)} par an` : ` · ${mdf(f.exp)} d’exportations par an`}${sec ? ` · salaire net ${nf0.format(sec.wage)} €` : ''}</small></div>
      </div>
      ${N.h.length > 1 ? `<div class="label">Emplois chez vous, trimestre par trimestre</div>${(() => { const sc = niceScale(N.h); return lineChart([{ values: N.h, color: 'var(--accent)', area: true }], { min: sc.min, max: sc.max, ticks: sc.ticks, h: 110, fmt: v => jobsK(v) }); })()}` : ''}
      <div class="label">Pourquoi elle ${N.g < -0.002 ? 'recule' : 'avance'} chez vous</div>${why}
      <div class="label">Vos leviers budgétaires · vous décidez seul, effet dès le trimestre suivant</div>
      <div class="fl-lv">${f.lv.map(l => `<div class="fl-lvi">${sl(l.name, l.v, { k: 'fil', f: l.id, fmt: 'mdl', min: 0, max: l.max, step: 0.5, ends: ['aucun', l.max + ' Md€/an'] })}
        <p class="fl-fx"><b>À ce niveau</b> ${esc(levFxText(f, l, l.v))}</p>${l.v < l.max ? `<p class="fl-fx muted"><b>Au maximum</b> ${esc(levFxText(f, l, l.max))}</p>` : ''}${l.grp ? `<p class="fl-fx muted">Opinion : ${Object.entries(l.grp).map(([g, w]) => esc((D.GROUPS.find(x => x.id === g) || {}).name || g) + (w > 0 ? ' apprécient' : ' n’aiment pas')).join(', ')}.</p>` : ''}</div>`).join('')}</div>
      <p class="small muted">Rendement décroissant : les premiers milliards rapportent le plus. L’effet dépend aussi du marché mondial (×${nf1.format({ emergente: 1.4, croissance: 1.15, mature: 0.8, declin: 0.55 }[f.stageNow])} pour un marché ${esc(STAGE_W[f.stageNow].replace('Marché ', '').toLowerCase())}).</p>
      ${pols.length ? `<div class="label">Ce qui se décide au Parlement · lois et réglages qui pèsent sur elle</div>
        <div class="fl-pols">${pols.map(pid => { const P = M.POL[pid], v = polFx(pid), levs = M.LEVERS_OF(pid);
          return `<button class="fl-pol" data-action="open-policy" data-id="${pid}"><span class="fc-ic">${I(pid)}</span><span><b>${esc(P.name)}</b><small>${esc(M.fmtPol(pid, S.pol[pid]))}${levs.length ? ' · ' + levs.slice(0, 3).map(l => esc(l.name.toLowerCase()) + ' ' + esc(M.fmtLev(l.id, S.lev[l.id]))).join(' · ') : ''}</small></span>${fig && Math.abs(v) > 1e-3 ? `<b class="num ${toneOf(v)}">${figDeltaFmt(fig, v)}</b>` : `<em>Régler</em>`}</button>`; }).join('')}</div>` : ''}
      ${mkPanel(f.id)}
      ${chainPanel(f.id)}
      ${firms.length ? `<div><div class="label">Ses entreprises</div><div class="firm-grid">${firms.map(firmCard).join('')}</div></div>` : ''}
      ${f.ind ? `<p class="small"><button class="link" data-action="open-sector-detail" data-id="${f.id}">Régions, recrutement et commerce de la filière</button></p>` : ''}`;
  }
  function entFilieres() {
    const ss = M.sectorStats(S), tr = Object.fromEntries(M.tradeSectors(S).map(x => [x.id, x])), fs = M.firmStats(S).filter(f => !f.dead);
    const TRADE = Object.fromEntries(Object.entries(TRADE_TO_SECTOR).map(([a, b]) => [b, a]));
    const hist = S.history.filter(h => h.sj), pen = ss.rows.filter(r => r.level !== 'facile');
    const k0 = S.history.length ? S.history[0].gdp / S.gdp : 1;
    const totJ = ss.rows.reduce((a, r) => a + r.jobs, 0), totJ0 = ss.rows.reduce((a, r) => a + r.jobs0, 0);
    const up = [...ss.rows].sort((a, b) => (b.jobs - b.jobs0) - (a.jobs - a.jobs0));
    const card = r => {
      const t = TRADE[r.id] ? tr[TRADE[r.id]] : null, n = fs.filter(f => f.sector === r.id), dj = r.jobs - r.jobs0, g = r.jobs / r.jobs0 - 1;
      const dt = t && t.bal0 != null ? t.bal * k0 - t.bal0 : null;
      return `<button class="fc ${dj < -0.005 ? 'down' : dj > 0.005 ? 'up' : ''}" data-action="open-sector" data-id="${r.id}">
        <div class="fc-h"><span class="fc-ic">${I(r.ind || ({ btp: 'logement', public: 'fonction_publique', services: 'entreprises' })[r.id] || 'industrie')}</span><b>${esc(r.short)}</b>${r.level !== 'facile' ? `<span class="pill sm ${LEVEL[r.level][1]}">${LEVEL[r.level][0]}</span>` : ''}</div>
        <div class="fc-main"><div><span class="fc-big num">${jobsFmt(r.jobs)}</span><span class="fc-d num ${toneOf(dj)}">${Math.abs(dj) < 0.0005 ? 'stable' : `${dj > 0 ? '▲' : '▼'} ${deltaJobs(dj).replace(/^[+−-]\s?/, '')} · ${g >= 0 ? '+' : '−'}${nf1.format(Math.abs(g) * 100)} %`}</span></div>${spark(hist.map(h => h.sj[r.id]), Math.abs(g) < 0.003 ? 'flat' : dj >= 0 ? 'up' : 'down')}</div>
        <div class="fc-stats">
          <span><small>Salaire net</small><b class="num">${nf0.format(r.wage)} €</b><em class="${toneOf(r.wage - r.wage0)}">${Math.abs(r.wage / r.wage0 - 1) < 0.002 ? '=' : (r.wage > r.wage0 ? '+' : '−') + nf1.format(Math.abs(r.wage / r.wage0 - 1) * 100) + ' %'}</em></span>
          <span><small>Solde extérieur</small>${t ? `<b class="num ${toneOf(t.bal)}">${mdS(t.bal)}</b><em class="${dt == null || Math.abs(dt) < 0.5 ? '' : toneOf(dt)}">${dt == null || Math.abs(dt) < 0.5 ? 'stable' : (dt > 0 ? '▲ ' : '▼ ') + nf0.format(Math.abs(dt))}</em>` : '<b class="muted">—</b><em>pas exportée</em>'}</span>
          <span><small>Entreprises suivies</small><b class="num">${n.length || '—'}</b><em>${n.length ? esc(n.slice(0, 2).map(f => f.name).join(', ')) : ''}</em></span>
        </div>
        ${t && t.taxed.length ? `<span class="fc-alert">${I('alert')}Surtaxe ${esc(t.taxed.map(pid => M.POW[pid].name).join(', '))}</span>` : ''}
      </button>`;
    };
    const main = ss.rows.filter(r => !['public', 'services', 'btp'].includes(r.id)).sort((a, b) => b.jobs - a.jobs), other = ss.rows.filter(r => ['public', 'services', 'btp'].includes(r.id));
    return filCards() + `<section class="panel"><div class="panel-head"><h3>Les autres secteurs</h3><p>Tournés vers le marché intérieur ou les services : ils suivent surtout la croissance, le pouvoir d’achat et vos dépenses publiques.</p></div><div class="fc-grid">${other.concat(main.filter(r => !M.FIL.some(F => F.id === r.id))).map(card).join('')}</div></section>
      <section class="panel"><div class="panel-head"><h3>Recrutement : les bras qui manquent</h3><p>Quand le chômage baisse, les filières qui grandissent ne trouvent plus assez de personnel : leur croissance ralentit et les salaires montent. Chaque type de métier a ses leviers.</p></div>
        ${pen.length ? `<div class="nuance on">${I('alert')}<span><b>Difficultés en cours</b> : ${pen.map(r => `<button class="link" data-action="open-sector" data-id="${r.id}">${esc(r.short)}</button> (${LEVEL[r.level][0].toLowerCase()})`).join(', ')}.</span></div>` : `<p class="small muted">Aucune filière ne manque de bras pour l’instant (chômage ${nf1.format(ss.u * 100)} %). Les tensions apparaissent sous 7,2 % de chômage.</p>`}
        <div class="skills">${Object.entries(M.SKILL_NAME).map(([k, name]) => { const parts = M.skillReliefParts(S, k).filter(p => Math.abs(p.value) > 0.004), tot = parts.reduce((a, p) => a + p.value, 0);
          return `<div class="skill"><div class="sk-head"><b>${esc(name.charAt(0).toUpperCase() + name.slice(1))}</b><span class="num ${toneOf(tot)}">${tot >= 0 ? '+' : '−'}${nf0.format(Math.abs(tot) * 100)} %</span></div>
            <p class="small muted">${ss.rows.filter(r => r.skill === k).map(r => esc(r.short)).join(', ')}</p>
            ${parts.length ? `<div class="why">${parts.map(p => `<div class="why-row"><button class="why-l" data-action="open-policy" data-id="${p.pid}">${esc(p.label)}</button><b class="num ${toneOf(p.value)}">${sign(p.value * 100, v => nf0.format(v))} %</b></div>`).join('')}</div>` : ''}
            <div class="chips">${M.skillLevers(k).map(id => `<button class="mini-chip" data-action="open-policy" data-id="${id}">${I(id)}${esc(M.POL[id].name)}</button>`).join('')}</div></div>`; }).join('')}</div>
        <p class="small muted">Pourcentage : part des pénuries évitée par vos choix (au-delà de 80 %, plus d’effet). Contrôler davantage l’immigration réduit les bras disponibles.</p></section>`;
  }
  function entClimat(E, h) {
    const partsList2 = ps => `<div class="why">${ps.sort((a, b) => Math.abs(b.value) - Math.abs(a.value)).map(p => `<div class="why-row"><span class="why-l">${esc(p.label)}</span><b class="num ${toneOf(p.value)}">${sign(p.value * 100, v => nf0.format(v))}</b></div>`).join('') || '<p class="small muted">Rien n’a bougé depuis le début du mandat.</p>'}</div>`;
    const bar = v => `<span class="meter ${v > 0.55 ? 'lv-good' : v > 0.42 ? 'lv-mid' : 'lv-bad'}"><i style="width:${v * 100}%"></i></span>`;
    const T = E.tot, fin = M.finances(S), div = fin.lines.revenue.find(l => l.id === '_dividendes'), rec = fin.lines.spending.find(l => l.id === '_recap'), is = fin.lines.revenue.find(l => l.id === 'impot_societes');
    return `<div class="cols even">
        <section class="panel"><div class="panel-head"><h3>Attractivité du pays</h3><p>Ce qui décide un groupe étranger à investir ici, ou à partir. En points.</p></div>
          ${bar(E.attr)}${h.length > 1 ? lineChart([{ values: h.map(x => x.attr), color: 'var(--accent)', area: true }], { min: 0, max: 1, ref: 0.52, ticks: [0, 0.5, 1], fmt: v => Math.round(v * 100), h: 90 }) : ''}
          ${partsList2(E.attrParts)}<div><div class="label">Vos leviers</div>${polButtons(['impot_societes', 'infrastructures', 'apprentissage', 'droit_travail', 'nucleaire', 'protectionnisme'])}</div></section>
        <section class="panel"><div class="panel-head"><h3>Faire naître des champions</h3><p>Une jeune pousse ne devient un champion que si elle trouve de l’argent pour grandir, des ingénieurs, et un marché. Sans financement, les meilleures sont rachetées à l’étranger.</p></div>
          ${bar(E.fin)}${partsList2(E.finParts)}<div><div class="label">Vos leviers</div>${polButtons(['startups', 'recherche', 'finance', 'universites', 'tech'])}</div></section>
      </div>
      <div class="cols even">
        <section class="panel"><div class="panel-head"><h3>Investissement et bénéfices</h3><p>Des entreprises en bonne santé investissent, ce qui soutient la croissance et l’innovation, et paient l’impôt sur les sociétés.</p></div>
          ${h.length > 1 ? lineChart([{ values: h.map(x => x.inv ?? T.inv), color: 'var(--c-economie)', w: 2 }, { values: h.map(x => x.res ?? T.res), color: 'var(--good)', w: 2 }], { h: 120, fmt: v => nf0.format(v) }) + '<div class="legend"><span><i style="background:var(--c-economie)"></i>Investissement</span><span><i style="background:var(--good)"></i>Bénéfices</span></div>' : ''}
          <p class="small">Impôt sur les sociétés : <b>${is ? mdf(is.value) : '—'}</b> par an, ${E.isF >= 1 ? '+' : '−'}${nf0.format(Math.abs(E.isF - 1) * 100)} % du fait des bénéfices depuis le début du mandat.</p></section>
        <section class="panel"><div class="panel-head"><h3>L’État actionnaire</h3><p>Les entreprises que l’État contrôle lui versent des dividendes quand elles gagnent de l’argent, et il doit combler leurs pertes.</p></div>
          <ul class="clean np-list">${M.firmStats(S).filter(f => !f.dead && f.acc.state).map(f => `<li><button class="link" data-action="open-firm" data-id="${f.id}">${esc(f.name)}</button><b class="${toneOf(f.acc.res)}">${pct(f.acc.state)} du capital · ${f.acc.res >= 0 ? 'bénéfice' : 'perte'} ${mdf(Math.abs(f.acc.res))}</b></li>`).join('') || '<li><span class="muted">Aucune.</span></li>'}</ul>
          <p class="small">${div ? `Dividendes versés à l’État : <b class="good">${mdf(div.value)}</b> par an.` : rec ? `Pertes à combler : <b class="bad">${mdf(rec.value)}</b> par an.` : 'Ni dividendes ni pertes notables.'} Nationaliser ou privatiser se règle dans « Entreprises publiques ».</p>${polButtons(['nationalisations'])}</section>
      </div>`;
  }
  function firmSheet(id) {
    const f = M.firmStats(S).find(x => x.id === id); if (!f) return '';
    const w = healthWord(f.h), E = M.firmEconomy(S);
    const next = f.dead ? 'Cette entreprise a disparu.' : f.stage === 'startup' ? `Pour grandir, elle doit rester en bonne santé (au-dessus de 62 %) et trouver des financements (aujourd’hui ${nf0.format(E.fin * 100)}/100, il en faut 42). Sinon : faillite, ou rachat par un groupe étranger.`
      : f.stage === 'eti' ? `Elle deviendra un champion national si elle dépasse 20 000 emplois en restant en bonne santé un an. Fragilisée, elle peut licencier ou faire faillite.`
      : f.stage === 'champion' ? `Très solide pendant un an et demi, elle partira à la conquête du monde. Affaiblie, elle peut annoncer un plan social ou menacer de délocaliser si la fiscalité ou l’énergie pèsent trop.`
      : f.stage === 'multi' ? `Elle dépend autant du monde que du pays : elle délocalise plus vite qu’un champion quand la fiscalité ou l’énergie lui déplaisent.`
      : `Elle reste tant que le pays est attractif (aujourd’hui ${nf0.format(E.attr * 100)}/100) et que les relations avec son pays d’origine tiennent. Une guerre commerciale la pousse à partir.`;
    return `<div class="sheet-head"><span class="sheet-icon">${I(D.SECTORS.find(x => x.id === f.sector) && D.SECTORS.find(x => x.id === f.sector).ind || 'industrie')}</span><div><div class="label">${esc(f.stageName)} · ${esc(secShort(f.sector))}</div><h2>${esc(f.name)}</h2><p class="small muted">${esc(f.desc || '')}${f.stage === 'foreign' ? ` Groupe de la ${esc(ORIGIN[f.origin] || '')}.` : ''}${f.owner === 'etat' ? ' L’État en est l’actionnaire principal.' : ''}</p></div></div>
      <div class="facts"><div><span class="label">Santé</span><b class="${w[1]}">${f.dead ? 'disparue' : w[0]}</b><small>${nf0.format(f.h * 100)}/100</small></div><div><span class="label">Emplois</span><b>${kJobs(f.jobs)}</b><small>${f.regs.slice(0, 2).map(esc).join(', ')}</small></div>
        <div><span class="label">Chiffre d’affaires</span><b>${mdf(f.acc.ca)}</b><small>${pct(f.acc.exp)} à l’export${f.stage === 'multi' ? ', ventes mondiales' : ''}</small></div>
        <div><span class="label">Résultat</span><b class="${toneOf(f.acc.res)}">${f.acc.res >= 0 ? '+' : '−'}${mdf(Math.abs(f.acc.res))}</b><small>marge ${nf1.format(f.acc.margin * 100)} %</small></div>
        <div><span class="label">Investit</span><b>${mdf(f.acc.inv)}</b><small>par an</small></div>
        ${f.acc.valo != null ? `<div><span class="label">Valeur</span><b>${mdf(f.acc.valo)}</b><small>${f.acc.licorne ? 'licorne' : 'licorne au-delà de 1 Md€'}</small></div>` : f.acc.state ? `<div><span class="label">Part de l’État</span><b>${pct(f.acc.state)}</b><small>dividendes ou pertes pour l’État</small></div>` : ''}</div>
      ${(f.hj || []).length > 1 ? (() => { const mini = (title, vals, color, ref) => { const sc = niceScale(vals.concat(ref != null ? [ref] : [])); const dg = sc.step >= 1 ? 0 : sc.step >= 0.1 ? 1 : sc.step >= 0.01 ? 2 : 3; const fmt = v => v.toLocaleString('fr-FR', { minimumFractionDigits: dg, maximumFractionDigits: dg }); return `<div><div class="label">${title}</div>${lineChart([{ values: vals, color, area: true }], { min: sc.min, max: sc.max, ticks: sc.ticks, fmt, h: 100, ref })}</div>`; };
        return `<div class="firm-charts">${mini('Emplois', f.hj.map(x => Math.round(x * 1000)), 'var(--accent)')}${mini('Chiffre d’affaires (Md€/an)', f.hc, 'var(--c-economie)')}${mini('Résultat (Md€/an)', f.hr, f.acc.res >= 0 ? 'var(--good)' : 'var(--bad)', 0)}${mini('Santé (sur 100)', f.hist.map(x => x * 100), 'var(--muted)', 50)}</div>
          <p class="small muted">Depuis ${esc(M.quarterLabel(f.ht[0]))}, trimestre par trimestre.</p>`; })() : `<p class="small muted">${I('stats')} Les courbes apparaîtront dès la fin du premier trimestre.</p>`}
      ${f.ev ? `<div class="nuance on">${I('alert')}<span><b>${EV_NAME[f.ev.kind]}</b> : décision ${plQ(f.ev.until - S.turn)}. Si sa santé repasse au-dessus de 45, elle y renonce.</span></div>` : ''}
      <div><div class="label">Ce qui fait sa santé, en points</div><div class="why">${f.parts.filter(p => Math.abs(p.value) >= 0.005).map(p => `<div class="why-row"><span class="why-l">${esc(p.label)}</span><b class="num ${toneOf(p.value)}">${sign(p.value * 100, v => nf0.format(v))}</b></div>`).join('') || '<p class="small muted">Rien de particulier.</p>'}</div></div>
      <div><div class="label">Ce qui l’attend</div><p class="small">${esc(next)}</p></div>
      ${S.opa && S.opa.fid === f.id ? `<div class="nuance on">${I('alert')}<span><b>Offre de rachat en cours</b> : <button class="link" data-action="open-opa">autoriser, bloquer ou contre-proposer</button>.</span></div>` : ''}
      ${f.fil && M.FIL.find(x => x.id === f.fil) ? (() => { const K = M.mkStats(S, f.fil), FL = M.FIL.find(x => x.id === f.fil); return `<div class="nuance">${I('globe')}<span>Elle grandit avec sa filière <b>${esc(FL.name.toLowerCase())}</b>${K ? `, où votre pays tient ${nf1.format(K.you)} % du marché mondial (${K.rank}e)` : ''}. En bonne santé, elle remporte des contrats à l’étranger, plus souvent si vous soutenez l’export de la filière. <button class="link" data-action="open-fil" data-id="${FL.id}">Ouvrir la filière</button></span></div>`; })() : ''}
      <p class="small"><button class="link" data-action="open-sector" data-id="${f.sector}">Voir son secteur</button></p>`;
  }
  // une filière en détail : emplois, salaires, recrutement, commerce, régions, et ce qui la fait bouger
  const SEC_TRADE = { agriculture: 'agri', industrie: 'industrie', automobile: 'automobile', aeronautique: 'aeronautique', pharma: 'pharma', energie: 'energie', numerique: 'numerique', tourisme: 'tourisme', finance: 'finance' };
  const SEC_LEVERS = { energie: ['nucleaire', 'renouvelables', 'automobile', 'transports'], btp: ['infrastructures', 'urbanisme', 'logement_social', 'apprentissage'], public: ['fonction_publique', 'hopital', 'ecoles'], services: ['tva', 'salaire_minimum', 'impot_societes'] };
  function sectorSheet(id) {
    const ss = M.sectorStats(S), r = ss.rows.find(x => x.id === id); if (!r) return '';
    const sec = D.SECTORS.find(x => x.id === id), re = M.regionEco(S), uNat = ss.u * 100;
    const tr = SEC_TRADE[id] ? M.tradeSectors(S).find(x => x.id === SEC_TRADE[id]) : null;
    const fig = r.ind ? M.figures(S).find(f => f.ind === r.ind) : null;
    const parts = fig ? (fig.parts || []).filter(p => Math.abs(p.value) > 1e-3).sort((a, b) => Math.abs(b.value) - Math.abs(a.value)).slice(0, 6) : [];
    const regs = D.REGIONS.map((rg, k) => ({ rg, k, here: sec.reg[k], share: (r.jobs * sec.reg[k]) / re[k].jobs, u: re[k].u })).sort((a, b) => b.here - a.here).slice(0, 4);
    const levers = SEC_LEVERS[id] || (fig && fig.levers) || [];
    const en = id === 'energie' ? M.energyImports(S) : null, el = id === 'energie' ? M.elecFlows(S) : null;
    return `<div class="sheet-head"><span class="sheet-icon">${I(r.ind || (id === 'btp' ? 'infrastructures' : id === 'public' ? 'fonction_publique' : 'economie'))}</span><div><div class="label">Filière</div><h2>${esc(r.name)}</h2></div></div>
      <div class="facts"><div><span class="label">Emplois</span><b>${jobsFmt(r.jobs)}</b><small class="${toneOf(r.jobs - r.jobs0)}">${deltaJobs(r.jobs - r.jobs0)} depuis le début</small></div>
        <div><span class="label">Salaire net moyen</span><b>${nf0.format(r.wage)} €</b><small>${sign((r.wage / r.wage0 - 1) * 100, v => nf1.format(v))} % depuis le début</small></div>
        <div><span class="label">Recrutement</span><b class="${LEVEL[r.level][1]}">${LEVEL[r.level][0]}</b><small>${r.level === 'facile' ? (ss.tight > 0 ? 'le marché du travail se tend' : `chômage national ${nf1.format(uNat)} %`) : 'les bras manquent : croissance freinée, salaires en hausse'}</small></div>
        ${tr ? `<div><span class="label">Commerce extérieur</span><b class="${toneOf(tr.bal)}">${sign(tr.bal, v => nf0.format(v))} Md€</b><small>${nf0.format(tr.exp)} vendus, ${nf0.format(tr.imp)} achetés par an</small></div>` : ''}</div>
      ${(() => { const parts = M.skillReliefParts(S, r.skill).filter(p => Math.abs(p.value) > 0.004);
        return `<div class="nuance ${r.level !== 'facile' ? 'on' : ''}">${I('emploi')}<span><b>Recruter des ${esc(M.SKILL_NAME[r.skill])}</b> : ${r.level === 'facile' ? (ss.tight > 0 ? 'le marché du travail se tend, les pénuries guettent.' : 'pas de difficulté tant que le chômage reste au-dessus de 7,2 %.') : `les bras manquent : sa croissance est freinée et les salaires montent.`} ${parts.length ? 'Ce qui aide aujourd’hui : ' + parts.map(p => `${esc(p.label.toLowerCase())} ${sign(p.value * 100, v => nf0.format(v))} %`).join(', ') + '.' : ''} Leviers : ${M.skillLevers(r.skill).map(id => `<button class="link" data-action="open-policy" data-id="${id}">${esc(M.POL[id].name.toLowerCase())}</button>`).join(', ')}.</span></div>`; })()}
      ${en ? `<div class="nuance">${I('energie')}<span><b>D’où vient le déficit énergétique</b> : gaz ${nf0.format(en.gas)} Md€ (chauffage, industrie, centrales : il baisse quand vous produisez plus d’électricité que le pays n’en consomme), pétrole ${nf0.format(en.oil)} Md€ (voitures et camions : il ne baisse qu’avec les voitures électriques, les transports publics et la taxe carbone). Électricité vendue aux voisins : ${nf0.format(el.revenue)} Md€${el.surplus > 0 && el.vol < el.surplus ? ', limitée par ce que les voisins peuvent acheter' : ''}.</span></div>` : ''}
      ${tr && (tr.taxed.length || tr.deals.length) ? `<div class="nuance ${tr.taxed.length ? 'on' : ''}">${I('globe')}<span>${tr.taxed.length ? `<b>Représailles</b> : ${tr.taxed.map(p => esc(D.POWERS.find(x => x.id === p).name)).join(', ')} taxe ses exportations. ` : ''}${tr.deals.length ? `<b>Accords en vigueur</b> : ${tr.deals.map(d => esc(M.DEAL[d].name)).join(', ')}.` : ''}</span></div>` : ''}
      ${(() => { const list = M.firmStats(S).filter(x => x.sector === id && !x.dead); return list.length ? `<div><div class="label">Ses entreprises</div><div class="firm-grid">${list.map(firmCard).join('')}</div></div>` : ''; })()}
      <div><div class="label">Les régions qui en vivent</div><div class="why">${regs.map(x => `<button class="why-row as-btn" data-action="explain-reg" data-id="${x.rg.id}"><span class="why-l">${esc(x.rg.name)}</span><b class="num">${pct(x.here)} de la filière</b><span class="why-sub"><span>${pct(x.share)} des emplois de la région</span><span>chômage régional <b class="${x.u > uNat + 1.5 ? 'bad' : x.u < uNat - 1 ? 'good' : ''}">${nf1.format(x.u)} %</b></span></span></button>`).join('')}</div></div>
      ${parts.length ? `<div><div class="label">Ce qui la fait bouger depuis le début du mandat</div><div class="why">${parts.map(p => `<div class="why-row"><span class="why-l">${esc(p.label)}</span><b class="num ${toneOf(p.value * (fig.good || 1))}">${figDeltaFmt(fig, p.value)}</b></div>`).join('')}</div><p class="small muted">Effet sur « ${esc(fig.label.toLowerCase())} ». <button class="link" data-action="open-fig" data-id="${fig.id}">Voir le détail</button></p></div>` : ''}
      ${id === 'btp' ? `<p class="small"><button class="link" data-action="open-stat" data-id="secteurs.capacite">Capacité des chantiers et comment l’augmenter</button></p>` : ''}
      ${levers.length ? `<div><div class="label">Vos leviers</div>${polButtons(levers)}</div>` : ''}`;
  }
  // dix barres, du dixième le plus modeste au plus aisé ; valeurs signées autour de zéro
  function decBars(vals, fmt, opts = {}) {
    const mx = Math.max(...vals.map(Math.abs), opts.min || 1e-9);
    return `<div class="decbars" role="img" aria-label="${esc(opts.aria || 'Par dixième de la population')}">${vals.map((v, k) => `<div class="db-col" title="${k === 0 ? 'Les 10 % les plus modestes' : k === 9 ? 'Les 10 % les plus aisés' : (k + 1) + 'e dixième'} : ${esc(fmt(v))}${opts.tip ? ' · ' + esc(opts.tip(k)) : ''}">
      <span class="db-v ${toneOf(v)}">${Math.abs(v) >= (opts.eps || 0.5) ? esc(fmt(v)) : ''}</span>
      <span class="db-bar"><i class="${v >= 0 ? 'pos' : 'neg'}" style="height:${Math.abs(v) / mx * 50}%"></i></span>
      <span class="db-k">${k + 1}</span></div>`).join('')}</div>
      <div class="db-axis small muted"><span>← les plus modestes</span><span>les plus aisés →</span></div>`;
  }
  function decBlock() {
    const inc = M.incomes(S);
    const pc = inc.now.map((v, k) => (v / inc.base[k] - 1) * 100);
    return `<div><div class="label">Niveau de vie par dixième, depuis le début du mandat</div>${decBars(pc, v => sign(v, x => nf1.format(x)) + ' %', { eps: 0.1, min: 1, tip: k => nf0.format(inc.now[k]) + ' €/mois aujourd’hui' })}</div>`;
  }
  function figSheet(id) {
    const f = M.figures(S).find(x => x.id === id); if (!f) return '';
    const old = figYearAgo(id), h = figHist(id);
    const eps = Math.pow(10, -(f.dec || 0)) / 2;
    const parts = (f.parts || []).filter(p => Math.abs(p.value) >= eps).sort((a, b) => Math.abs(b.value) - Math.abs(a.value));
    const sign1 = v => figDeltaFmt(f, v);
    const row = p => { const tone = f.good ? (p.value * f.good > 0 ? 'good' : 'bad') : '';
      const target = p.link && FIG_BY_IND[p.link] ? `data-action="open-fig" data-id="${FIG_BY_IND[p.link]}"` : p.pid && M.POL[p.pid] ? `data-action="open-policy" data-id="${p.pid}"` : p.dos ? `data-action="open-dos" data-id="${p.dos}"` : '';
      const lbl = p.link && FIG_BY_IND[p.link] ? (M.FIGS.find(x => x.id === FIG_BY_IND[p.link]) || {}).label || p.label : p.label;
      return `<div class="why-row">${target ? `<button class="why-l" ${target}>${esc(lbl)} ${I('arrowUp', 'rot')}</button>` : `<span class="why-l">${esc(p.label)}</span>`}<b class="num ${tone}">${sign1(p.value)}</b>
        ${p.detail ? `<div class="why-sub">${p.detail.filter(x => Math.abs(x.value) >= eps / 2).map(x => `<span>${esc(x.label)} <b class="${f.good ? (x.value * f.good > 0 ? 'good' : 'bad') : ''}">${sign1(x.value)}</b></span>`).join('')}</div>` : ''}</div>`; };
    let chart = '';
    if (h.length >= 2) {
      const vals = h.map(x => x.fg[id]), tg = h.map(x => x.ft && x.ft[id] != null ? x.ft[id] : null);
      const sc = niceScale([...vals, ...(f.base != null ? [f.base] : [])]);
      const xl = h.map((x, i) => ({ i, label: M.quarterLabel(x.turn) })).filter((x, i) => i === 0 || i === h.length - 1 || h[i].turn % 4 === 0);
      chart = `<div><div class="label">Évolution</div>${lineChart([{ values: vals, color: 'var(--accent)', area: true }], { min: sc.min, max: sc.max, ticks: sc.ticks, fmt: v => (sc.step < 0.1 ? v.toFixed(2).replace(".", ",") : sc.step < 1 ? nf1.format(v) : nf0.format(v)), h: 160, ref: f.base, xlabels: xl.filter((x, k, arr) => k === 0 || x.i - arr[k - 1].i >= Math.ceil(h.length / 6)), label: f.label })}</div>`;
    } else chart = `<p class="small muted">${I('stats')} La courbe apparaîtra dès la fin du premier trimestre.</p>`;
    return `<div class="sheet-head z-${f.theme}"><span class="sheet-icon">${I(f.ind || 'gauge')}</span><div><div class="label">${esc(M.THEME_NAMES[f.theme] || '')}</div><h2>${esc(f.label)}</h2><p class="small muted">${esc(f.desc || '')}</p></div></div>
      <div class="facts"><div><span class="label">Aujourd’hui</span><b class="num">${figFmt(f, f.value)}</b></div>
        ${old != null ? `<div><span class="label">Il y a un an</span><b class="num">${figFmt(f, old)}</b><small class="${figTone(f, f.value - old)}">${Math.abs(f.value - old) >= eps ? sign1(f.value - old) : 'stable'}</small></div>` : ''}
        ${f.base != null ? `<div><span class="label">Début du mandat</span><b class="num">${figFmt(f, f.base)}</b></div>` : ''}
        ${f.target != null ? `<div><span class="label">Si rien ne change</span><b class="num">${figFmt(f, f.target)}</b><small>tendance</small></div>` : ''}</div>
      ${chart}
      ${f.deciles ? decBlock() : ''}
      ${f.id === 'chomage' ? sectorBlock() : ''}
      ${parts.length ? `<div><div class="label">${esc(f.partsTitle || 'Ce qui le fait bouger')}</div><div class="why">${parts.map(row).join('')}</div>${parts.some(p => p.link) ? `<p class="small muted">${I('info')} Cliquez sur une cause pour remonter la chaîne.</p>` : ''}</div>` : `<p class="small muted">Rien n’a bougé depuis le début du mandat.</p>`}
      ${f.levers && f.levers.length ? `<div><div class="label">Mesures qui agissent dessus</div>${polButtons(f.levers)}</div>` : ''}`;
  }

  // ------------------------------------------------------------------ chiffres clés
  function statFmt(it, v) { return v == null ? '—' : (it.dec ? nf1.format(v) : nf0.format(v)) + it.unit; }
  function statTone(it) { if (!it.good || it.base == null) return ''; const d = (it.value - it.base) * it.good; return d > Math.abs(it.base) * 0.02 ? 'good' : d < -Math.abs(it.base) * 0.02 ? 'bad' : ''; }
  function niceScale(vals) {
    let lo = Math.min(...vals), hi = Math.max(...vals);
    if (hi - lo < 1e-9) { const d = Math.abs(hi) * 0.05 || 1; lo -= d; hi += d; }
    const pad = (hi - lo) * 0.15; lo -= pad; hi += pad;
    const raw = (hi - lo) / 4, mag = Math.pow(10, Math.floor(Math.log10(raw))), stp = [1, 2, 2.5, 5, 10].map(m => m * mag).find(m => m >= raw);
    lo = Math.floor(lo / stp) * stp; hi = Math.ceil(hi / stp) * stp;
    const ticks = []; for (let t = lo; t <= hi + stp / 2; t += stp) ticks.push(+t.toFixed(6));
    return { min: lo, max: hi, ticks, step: stp };
  }
  function statHistory(key) { return S.history.filter(h => (h.fg && h.fg[key] != null) || (h.ks && h.ks[key] != null)); }
  const hv = (h, key) => h.fg && h.fg[key] != null ? h.fg[key] : h.ks[key];
  function sparkline(key, tone) {
    const h = statHistory(key); if (h.length < 2) return '';
    const v = h.map(x => hv(x, key)), lo = Math.min(...v), hi = Math.max(...v), r = hi - lo || 1;
    const pts = v.map((y, i) => `${(i / (v.length - 1) * 100).toFixed(1)},${(26 - (y - lo) / r * 22).toFixed(1)}`).join(' ');
    return `<svg class="spark ${tone}" viewBox="0 0 100 28" preserveAspectRatio="none" aria-hidden="true"><polyline points="${pts}" fill="none" stroke="currentColor" stroke-width="2" vector-effect="non-scaling-stroke"/></svg>`;
  }
  function statChart(key, it) {
    const h = statHistory(key);
    if (h.length < 2) return `<p class="small muted">${I('stats')} La courbe apparaîtra dès la fin du premier trimestre.</p>`;
    const vals = h.map(x => hv(x, key)), tgt = h.map(x => x.kt && x.kt[key] != null ? x.kt[key] : null);
    const hasT = tgt.every(v => v != null);
    const sc = niceScale([...vals, ...(hasT ? tgt : []), ...(it.base != null ? [it.base] : [])]);
    const fmt = v => (sc.step < 1 ? nf1.format(v) : nf0.format(v));
    const xl = h.map((x, i) => ({ i, label: M.quarterLabel(x.turn) })).filter((x, i) => i === 0 || i === h.length - 1 || h[i].turn % 4 === 0);
    return `<div><div class="label">Évolution</div>
      ${lineChart([{ values: vals, color: 'var(--accent)', area: true }, ...(hasT ? [{ values: tgt, color: 'var(--good)', w: 1.6, dash: true }] : [])], { min: sc.min, max: sc.max, ticks: sc.ticks, fmt, h: 170, ref: it.base, xlabels: xl.filter((x, k, arr) => k === 0 || x.i - arr[k - 1].i >= Math.ceil(h.length / 6)), label: it.label })}
      <div class="legend"><span><i style="background:var(--accent)"></i>${esc(it.label)}</span>${it.base != null ? '<span><i style="background:var(--muted)"></i>Valeur au début du mandat</span>' : ''}${hasT ? `<span><i style="background:var(--good)"></i>${esc((it.targetLabel || 'objectif').replace(/^./, c => c.toUpperCase()))}</span>` : ''}</div></div>`;
  }
  function statSheet(key) {
    const [sid, iid] = key.split('.');
    const sec = M.keyStats(S).find(x => x.id === sid); const it = sec && sec.items.find(x => x.id === iid);
    if (!it) return '';
    const shown = it.parts.filter(p => Math.abs(p.value) >= (it.dec ? 0.05 : 0.5));
    return `<div class="sheet-head"><span class="sheet-icon">${I('gauge')}</span><div><div class="label">${esc(sec.name)}</div><h2>${esc(it.label)}</h2><p class="small muted">${esc(it.desc || '')}</p></div></div>
      <div class="facts"><div><span class="label">Aujourd’hui</span><b class="${statTone(it)}">${statFmt(it, it.value)}</b></div>
        ${it.base != null ? `<div><span class="label">Au début du mandat</span><b>${statFmt(it, it.base)}</b></div>` : ''}
        ${it.target != null ? `<div><span class="label">${esc((it.targetLabel || 'objectif').replace(/^./, c => c.toUpperCase()))}</span><b>${statFmt(it, it.target)}</b></div>` : ''}</div>
      ${statChart(key, it)}
      ${it.deciles ? decBlock() : ''}
      ${sid === 'risques' ? (() => { const im = M.riskImpact(S, iid); return `<div><div class="label">S’il survient</div><div class="why">${im.figs.map(f => `<div class="why-row"><button class="why-l" data-action="open-fig" data-id="${f.id}">${esc(f.label)}</button><b class="num ${f.delta * f.good > 0 ? 'good' : 'bad'}">${figDeltaFmt(f, f.delta)}</b></div>`).join('')}${im.cost > 0.5 ? `<div class="why-row"><span class="why-l">Coût pour l’État</span><b class="num bad">${md(im.cost)}</b></div>` : ''}</div>${im.extra.length ? `<p class="small muted">Et aussi : ${esc(im.extra.join(', '))}.</p>` : ''}<p class="small muted">${I('info')} Effet immédiat, qui s’estompe ensuite selon la vitesse de chaque chiffre.</p></div>`; })() : ''}
      ${shown.length ? `<div><div class="label">${esc(it.partsTitle || 'Ce qui le fait bouger')}</div><div class="fx-list">${shown.slice().sort((a, b) => Math.abs(b.value) - Math.abs(a.value)).map(p => `<div class="fx-row"><span>${esc(p.label)}</span><b class="num ${p.value * (it.good || 1) > 0 ? 'good' : 'bad'}">${p.value > 0 ? '+' : '−'}${it.dec ? nf1.format(Math.abs(p.value)) : nf0.format(Math.abs(p.value))}${esc(it.unit)}</b></div>`).join('')}</div></div>` : '<p class="small muted">Rien n’a bougé depuis le début du mandat.</p>'}
      ${it.levers && it.levers.length ? `<div><div class="label">Vos leviers</div>${polButtons(it.levers)}</div>` : ''}`;
  }

  // ------------------------------------------------------------------ économie réelle, immobilier, crise
  function econStrip() {
    const e = M.econStats(S), h = e.housing, tr = e.trade, bz = e.business;
    const item = (lab, val, tone, tip, kind) => `<button class="eco-item" ${kind ? `data-action="open-eco" data-id="${kind}"` : ''} title="${esc(tip)}"><small>${lab}</small><b class="num ${tone}">${val}</b></button>`;
    const trend = h.eq > h.priceReal + 2 ? ' ↗' : h.eq < h.priceReal - 2 ? ' ↘' : '';
    return `<div class="eco-strip">
      ${item('PIB', (e.growth >= 0 ? '+' : '') + nf1.format(e.growth * 100) + ' %/an', e.growth > 0.015 ? 'good' : e.growth < 0 ? 'bad' : '', 'Croissance réelle annualisée', 'ind:economie')}
      ${item('Chômage', nf1.format(e.unemployment * 100) + ' %', e.unemployment > 0.1 ? 'bad' : e.unemployment < 0.06 ? 'good' : '', 'Taux de chômage', 'ind:emploi')}
      ${item('Inflation', nf1.format(e.infl * 100) + ' %', e.infl > 0.04 ? 'bad' : '', 'Hausse des prix sur un an', 'ind:pouvoir_achat')}
      ${item('Prix immobilier', nf0.format(h.priceReal) + trend, h.priceReal > 115 ? 'bad' : h.priceReal < 90 ? 'warn' : '', 'Indice des prix réels du logement (100 au départ). Cliquez pour voir ce qui le fait bouger.', 'housing')}
      ${item('Logements construits', nf0.format(h.build) + '/an', h.build < 330000 ? 'bad' : h.build > 430000 ? 'good' : '', 'Mises en chantier par an', 'housing')}
      ${item('Exportations', nf0.format(tr.exports) + ' Md€', '', 'Ventes à l’étranger par an', 'trade')}
      ${item('Balance commerciale', (tr.balance >= 0 ? '+' : '') + nf0.format(tr.balance) + ' Md€', tr.balance < -120 ? 'bad' : tr.balance > 0 ? 'good' : '', 'Exportations moins importations', 'trade')}
      ${item('Voitures électriques', pct(e.ev) + ' des ventes', '', 'Part des voitures neuves électriques', 'ev')}
      ${item('Créations d’entreprises', nf0.format(bz.creations / 1000) + ' 000/an', '', 'Entreprises créées par an', 'business')}
      ${item('Défaillances', nf0.format(bz.failures / 1000) + ' 000/an', bz.failures > 65000 ? 'bad' : '', 'Entreprises en faillite par an', 'business')}
    </div>`;
  }
  function partRows(list, scale) { return list.length ? `<div class="fx-list">${list.slice().sort((a, b) => Math.abs(b.value) - Math.abs(a.value)).map(p => fxRow(p.label, p.value, scale)).join('')}</div>` : '<p class="small muted">Rien n’a bougé depuis le début du mandat.</p>'; }
  function polButtons(ids) { return `<div class="actions">${ids.map(pid => `<button class="btn sm" data-action="open-policy" data-id="${pid}">${I(pid)} ${esc(M.POL[pid].name)}</button>`).join('')}</div>`; }
  function ecoSheet(kind) {
    const e = M.econStats(S);
    const { parts } = M.targets(S);
    const head = (icon, label, title, desc) => `<div class="sheet-head"><span class="sheet-icon">${I(icon)}</span><div><div class="label">${label}</div><h2>${title}</h2><p class="small muted">${desc}</p></div></div>`;
    if (kind === 'housing') {
      const h = M.housingDash(S), hs = h.hist;
      const mini = (title, vals, color, fmt, ref) => { if (vals.length < 2) return ''; const sc = niceScale(vals.concat(ref != null ? [ref] : [])); return `<div><div class="label">${title}</div>${lineChart([{ values: vals, color, area: true }], { min: sc.min, max: sc.max, ticks: sc.ticks, fmt, h: 100, ref })}</div>`; };
      return head('logement', 'Le quotidien', 'Le logement', 'Les prix et les loyers montent quand la demande dépasse l’offre. La construction met des années à suivre. Les plus fragiles le paient en premier : c’est le mal-logement.') + `
        <div class="facts"><div><span class="label">Prix réels des logements</span><b class="${h.priceReal > 104 ? 'bad' : h.priceReal < 97 ? 'good' : ''}">${nf0.format(h.priceReal)}</b><small>100 au début, tend vers ${nf0.format(h.eq)}</small></div>
          <div><span class="label">Loyers réels</span><b class="${h.rentReal > 102 ? 'bad' : h.rentReal < 98 ? 'good' : ''}">${nf0.format(h.rentReal)}</b><small>${sign(h.rentG * 100, v => nf1.format(v))} % par an</small></div>
          <div><span class="label">Mises en chantier</span><b>${nf0.format(h.build / 1000)} 000</b><small>logements par an</small></div>
          <div><span class="label">Mal-logés</span><b class="${h.malLog > h.malLog0 * 1.03 ? 'bad' : h.malLog < h.malLog0 * 0.97 ? 'good' : ''}">${nf1.format(h.malLog)} M</b><small>${nf1.format(h.malLog0)} M au début</small></div></div>
        <div class="hd-charts">${mini('Prix réels (100 au début)', hs.map(x => x.p), 'var(--c-economie)', v => nf0.format(v), 100)}${mini('Loyers réels (100 au début)', hs.map(x => x.r), 'var(--warn)', v => nf0.format(v), 100)}${mini('Mises en chantier (milliers par an)', hs.map(x => x.b), 'var(--accent)', v => nf0.format(v))}${mini('Mal-logés (millions)', hs.map(x => x.m), 'var(--bad)', v => nf1.format(v))}</div>
        <div class="cols2"><div><div class="label">Ce qui pousse la demande</div>${partRows(h.demandParts, 0.15)}</div>
          <div><div class="label">Ce qui fait construire</div>${partRows(h.buildParts, 0.15)}<p class="small muted">La construction met plusieurs trimestres à suivre.</p></div></div>
        <div><div class="label">D’où vient le mal-logement (écart au début, en millions)</div><div class="why">${h.msParts.map(p => `<div class="why-row"><span class="why-l">${esc(p.label)}</span><b class="num ${p.value > 0 ? 'bad' : 'good'}">${sign(p.value, v => nf1.format(v))} M</b></div>`).join('') || '<p class="small muted">Rien n’a bougé.</p>'}</div></div>
        ${h.priceReal > 122 ? `<div class="nuance on">${I('alert')}<span><b>Bulle</b> : si la banque centrale remonte ses taux, la bulle peut éclater (krach, chantiers à l’arrêt, récession).</span></div>` : ''}
        <div><div class="label">Vos leviers</div>${polButtons(['urbanisme', 'logement_social', 'loyers', 'impot_fortune', 'immigration'])}<p class="small muted">Urbanisme : zéro artificialisation, préfabrication, prêt à taux zéro, avantage fiscal à l’investissement locatif. Impôt sur la fortune : frais de notaire, taxe sur les logements vacants. Encadrement des loyers : freine les loyers, mais trop serré il décourage les propriétaires de louer.</p></div>`;
    }
    if (kind === 'prices') {
      const P = M.priceStats(S), hs = P.hist;
      const tot = P.parts.reduce((a, p) => a + p.value, 0);
      return head('pouvoir_achat', 'Le quotidien', 'Prix et salaires', 'Chaque début d’année, patronat et syndicats négocient les salaires : ils rattrapent l’inflation passée, et plus encore quand les bras manquent. Des salaires qui montent plus vite que la productivité poussent à leur tour les prix : c’est la boucle prix-salaires.') + `
        <div class="facts"><div><span class="label">Inflation</span><b class="${P.infl > 0.035 ? 'bad' : ''}">${nf1.format(P.infl * 100)} %</b><small>tend vers ${nf1.format(tot * 100)} %</small></div>
          <div><span class="label">Salaires</span><b>${nf1.format(P.wageG * 100)} %</b><small>tend vers ${nf1.format(P.wageT * 100)} %</small></div>
          <div><span class="label">Salaire réel</span><b class="${P.real > 1.005 ? 'good' : P.real < 0.995 ? 'bad' : ''}">${sign((P.real - 1) * 100, v => nf1.format(v))} %</b><small>depuis le début du mandat</small></div>
          <div><span class="label">Chômage</span><b>${nf1.format(P.u * 100)} %</b><small>${P.u < 0.065 ? 'les salaires sont tirés vers le haut' : 'il freine les salaires'}</small></div></div>
        ${hs.length > 1 ? `<div class="label">Inflation et hausse des salaires, sur un an</div>${(() => { const all = hs.flatMap(x => [x.infl, x.wg]).map(v => v * 100), sc = niceScale(all.concat([0, 2])); return lineChart([{ values: hs.map(x => x.infl * 100), color: 'var(--bad)', w: 2.2 }, { values: hs.map(x => x.wg * 100), color: 'var(--good)', w: 2.2 }], { min: sc.min, max: sc.max, ticks: sc.ticks, ref: 2, h: 130, fmt: v => nf1.format(v) + ' %' }); })()}<div class="legend"><span><i style="background:var(--bad)"></i>Inflation</span><span><i style="background:var(--good)"></i>Salaires</span><span class="muted">la ligne : objectif de 2 %</span></div>` : ''}
        <div class="cols2"><div><div class="label">D’où vient l’inflation (points de hausse des prix)</div><div class="why">${P.parts.map(p => `<div class="why-row"><span class="why-l">${esc(p.label)}</span><b class="num ${p.id === 'socle' ? '' : p.value > 0 ? 'bad' : 'good'}">${sign(p.value * 100, v => nf1.format(v))}</b></div>`).join('')}<div class="why-row tot"><span class="why-l"><b>Inflation visée</b></span><b class="num">${nf1.format(tot * 100)} %</b></div></div></div>
          <div><div class="label">Ce qui fait monter les salaires</div><div class="why">${P.wageParts.map(p => `<div class="why-row"><span class="why-l">${esc(p.label)}</span><b class="num ${p.value >= 0 ? 'good' : 'bad'}">${sign(p.value * 100, v => nf1.format(v))}</b></div>`).join('')}<div class="why-row tot"><span class="why-l"><b>Hausse visée</b></span><b class="num">${nf1.format(P.wageT * 100)} %</b></div></div></div></div>
        <p class="small muted">L’inflation et les salaires rejoignent leur cible en quelques trimestres. La banque centrale relève ses taux quand l’inflation de la zone dépasse 2 %.</p>
        <div><div class="label">Vos leviers</div>${polButtons(['salaire_minimum', 'tva', 'taxe_carbone', 'protectionnisme', 'apprentissage'])}</div>`;
    }
    if (kind === 'trade') {
      const t = e.trade;
      return head('exportations', 'Économie réelle', 'Commerce extérieur', 'Ce que le pays vend et achète à l’étranger. Exporter fait tourner les usines ; importer, c’est une partie de la demande qui part ailleurs.') + `
        <div class="facts"><div><span class="label">Exportations</span><b>${nf0.format(t.exports)} Md€</b></div><div><span class="label">Importations</span><b>${nf0.format(t.imports)} Md€</b></div>
          <div><span class="label">Balance</span><b class="${t.balance < 0 ? 'bad' : 'good'}">${t.balance >= 0 ? '+' : ''}${nf0.format(t.balance)} Md€</b></div></div>
        <div class="cols2"><div><div class="label">Ce qui fait exporter</div>${partsList(parts.exportations, 0.15)}</div>
          <div><div class="label">Ce qui fait importer</div>${partRows([...t.parts.demand, ...t.parts.leak], 0.1)}<p class="small muted">Les importations qui remplacent la production nationale pèsent sur la croissance et l’industrie.</p></div></div>
        <div><div class="label">Vos leviers</div>${polButtons(['protectionnisme', 'automobile', 'aides_entreprises', 'nucleaire', 'renouvelables', 'impot_societes'])}</div>`;
    }
    if (kind === 'ev') {
      return head('automobile', 'Économie réelle', 'Voitures électriques', 'La part de voitures électriques dans les ventes monte avec le bonus, le prix du carburant, les normes et la baisse mondiale du prix des batteries. Reste à savoir où elles sont fabriquées.') + `
        <div class="facts"><div><span class="label">Part des ventes</span><b>${pct(e.ev)}</b></div><div><span class="label">Tend vers</span><b>${pct(e.evTarget)}</b></div>
          <div><span class="label">Batteries fabriquées ici</span><b class="${e.battery < 0.4 ? 'bad' : 'good'}">${pct(e.battery)}</b><small>le reste est importé</small></div></div>
        <div><div class="label">Ce qui fait passer à l’électrique</div>${partRows(e.evParts, 0.1)}</div>
        <div class="nuance ${e.battery < 0.4 ? 'on' : ''}">${I('link')}<span><b>La question industrielle</b> : sans usines de batteries, chaque voiture électrique vendue est en partie importée, ce qui creuse la balance commerciale et affaiblit la filière automobile. Avec des batteries fabriquées ici, la transition fait vivre les usines.</span></div>
        <div><div class="label">Vos leviers</div>${polButtons(['automobile', 'taxe_carbone', 'normes_env', 'nucleaire'])}</div>`;
    }
    const b = e.business;
    return head('entreprises', 'Économie réelle', 'Entreprises et startups', 'On crée des entreprises quand c’est simple, que le crédit est bon marché, que les talents sont là et que l’échec n’est pas une condamnation. Quand les taux montent, les jeunes entreprises tombent les premières.') + `
      <div class="facts"><div><span class="label">Créations</span><b>${nf0.format(b.creations)}</b><small>par an</small></div><div><span class="label">Défaillances</span><b class="${b.failures > 65000 ? 'bad' : ''}">${nf0.format(b.failures)}</b><small>par an</small></div></div>
      <div><div class="label">Ce qui fait créer</div>${partsList(parts.entreprises, 0.15)}</div>
      <div><div class="label">Vos leviers</div>${polButtons(['startups', 'impot_societes', 'droit_travail', 'universites', 'numerique', 'aides_entreprises'])}</div>`;
  }
  function housingPanel() {
    const h = M.housingStats(S), hist = S.history;
    const gap = h.demand - h.supply;
    return `<section class="panel"><div class="panel-head"><h3>Marché immobilier</h3><p>Les prix montent quand la demande (revenus, emploi, taux bas, arrivées, aides à l’achat) dépasse l’offre (construction, logements vacants ou touristiques remis sur le marché).</p></div>
      <div class="macro-grid">
        <div><span class="label">Prix réels</span><b class="${h.priceReal > 115 ? 'bad' : ''}">${nf0.format(h.priceReal)}</b><small>Indice 100 au début du mandat, inflation déduite.${h.priceReal > 122 ? ' Bulle : une hausse des taux peut la faire éclater.' : ''}</small></div>
        <div><span class="label">Construction</span><b>${nf0.format(h.build)}</b><small>Logements mis en chantier par an. Dépend des permis, du logement social, des taux et des prix.</small></div>
        <div><span class="label">Demande / offre</span><b class="${gap > 0.03 ? 'bad' : gap < -0.03 ? 'good' : ''}">${gap > 0.03 ? 'Pénurie' : gap < -0.03 ? 'Excédent' : 'Équilibre'}</b><small>${gap > 0 ? 'La demande dépasse l’offre : les prix montent.' : 'L’offre suffit : les prix se calment.'}</small></div>
        <div><span class="label">Taux du crédit</span><b>${nf1.format(h.mortgage * 100)} %</b><small>Suit la banque centrale. Des taux hauts refroidissent la demande… et les chantiers.</small></div>
      </div>
      <div class="actions"><button class="btn sm primary" data-action="open-eco" data-id="housing">${I('info')} Ce qui fait bouger les prix</button>${['urbanisme', 'logement_social', 'loyers', 'impot_fortune'].map(pid => `<button class="btn sm" data-action="open-policy" data-id="${pid}">${I(pid)} ${esc(M.POL[pid].name)}</button>`).join('')}</div>
    </section>`;
  }
  function consequences(id) {
    const out = D.LINKS.filter(l => l.from === id);
    const mech = (D.MECHANISMS || {})[id] || [];
    if (!out.length && !mech.length) return '';
    return `<div><div class="label">Ce qu’il entraîne</div>
      ${out.length ? `<div class="chips">${out.map(l => `<button class="mk-chip ${l.w > 0 ? 'good' : 'bad'}" data-action="explain-ind" data-id="${l.to}">${I(l.to)}${esc(M.IND[l.to].name)} ${l.w > 0 ? '↑' : '↓'}</button>`).join('')}</div>` : ''}
      ${mech.length ? `<ul class="clean mech-list">${mech.map(t => `<li>${I('link')}<span>${esc(t)}</span></li>`).join('')}</ul>` : ''}</div>`;
  }
  function crisisBanner() {
    const C = S.crisis || { level: 0 };
    if (C.level < 0.25 && !S.emergency && !S.unionNat) return '';
    const sev = C.level >= 0.7 ? 'Crise majeure' : C.level >= 0.4 ? 'Crise grave' : 'Tensions';
    return `<button class="crisis-banner ${C.level >= 0.4 ? 'hot' : ''}" data-action="open-crisis">${I('crise')}
      <span><b>${sev}</b> · gravité ${pct(C.level)}${S.emergency ? ` · état d’urgence (${S.emergency.until - S.turn} trim.)` : ''}${S.unionNat ? ' · union nationale' : ''}</span>
      <small>${C.rally > 0.05 ? `Union face à la crise : +${nf0.format(7 * C.rally)} capital/trimestre, Parlement plus conciliant` : 'L’opinion attend des mesures'}</small>
      <span class="cb-go">Gérer la crise →</span></button>`;
  }
  function crisisSheet() {
    const cl = M.crisisLevel(S), C = S.crisis || { rally: 0 };
    const em = M.canDeclareEmergency(S), un = M.canUnionNat(S);
    const act = M.activeMeasures(S);
    return `<div class="sheet-head"><span class="sheet-icon lv-bad">${I('crise')}</span><div><div class="label">Gestion de crise</div><h2>${cl.level >= 0.7 ? 'Crise majeure' : cl.level >= 0.4 ? 'Crise grave' : cl.level >= 0.25 ? 'Tensions' : 'Pas de crise'}</h2>
      <p class="small muted">Dans une crise grave, le pays se serre derrière son gouvernement : plus de capital politique, une opposition moins hostile, des procédures accélérées. Cette union s’use avec le temps : profitez-en pour agir.</p></div></div>
      <div class="facts"><div><span class="label">Gravité</span><b class="${cl.level >= 0.4 ? 'bad' : ''}">${pct(cl.level)}</b></div>
        <div><span class="label">Union face à la crise</span><b>${pct(C.rally)}</b><small>+${nf0.format(7 * C.rally)} capital par trimestre</small></div>
        <div><span class="label">Censure</span><b>${S.emergency ? 'Suspendue' : C.rally > 0.3 ? 'Peu probable' : 'Possible'}</b></div></div>
      ${cl.why.length ? `<div><div class="label">Ce qui fait la crise</div><div class="fx-list">${cl.why.map(w => fxRow(w.text, -w.v, 1)).join('')}</div></div>` : ''}
      <div class="crisis-tools">
        <div class="ct ${S.emergency ? 'on' : ''}"><b>${I('alert')} État d’urgence économique et sociale</b>
          <small>Un an de pouvoirs exceptionnels : +12 capital, gouvernement par ordonnances (le Sénat est court-circuité), 2 séances de plus à l’ordre du jour, lois 40 % moins chères, note souveraine gelée, pas de motion de censure. À la fin, on juge le résultat : si la crise n’a pas reculé d’un tiers, la confiance chute.</small>
          ${S.emergency ? `<span class="pill warn">En vigueur encore ${plN(S.emergency.until - S.turn, 'trimestre')}</span>` : `<button class="btn primary" data-action="emergency" ${em.ok ? '' : 'disabled'}>Déclarer l’état d’urgence</button>${em.ok ? '' : `<small class="muted">${esc(em.why)}</small>`}`}</div>
        <div class="ct ${S.unionNat ? 'on' : ''}"><b>${I('handshake')} Gouvernement d’union nationale</b>
          <small>Les partis modérés entrent au gouvernement pour deux ans au plus : une large majorité, mais votre parti doit partager le pouvoir. Ils repartent dès que la crise est passée.</small>
          ${S.unionNat ? `<span class="pill good">${S.unionNat.members.map(id => esc(M.party(S, id).short)).join(' + ')} jusqu’en ${M.quarterLabel(S.unionNat.until)}</span>` : `<button class="btn" data-action="union-nat" ${un.ok ? '' : 'disabled'}>Proposer l’union nationale <span class="cost">${I('capital')}6</span></button>${un.ok ? `<small class="muted">Rejoindraient : ${un.members.map(p => esc(p.name)).join(', ')}</small>` : `<small class="muted">${esc(un.why)}</small>`}`}</div>
        <div class="ct"><b>${I('dette')} Restructurer la dette</b>
          <small>Le dernier recours : effacer un quart de la dette aux dépens des créanciers. Les banques et les épargnants encaissent, l’Union s’agace, les marchés vous ferment la porte pendant trois ans.</small>
          ${(() => { const r = M.canRestructure(S); return `<button class="btn danger" data-action="restructure" ${r.ok ? '' : 'disabled'}>Restructurer</button>${r.ok ? '' : `<small class="muted">${esc(r.why)}</small>`}`; })()}</div>
      </div>
      <div><div class="label">Mesures d’urgence</div><p class="small muted">${S.emergency ? 'Choisissez celles que vous mettez en place : elles agissent tout de suite, pour une durée limitée, et pèsent sur le déficit.' : 'Disponibles pendant l’état d’urgence.'}</p>
        <div class="cm-grid">${D.CRISIS_MEASURES.map(m => { const a = act.find(x => x.id === m.id); return `<div class="cm ${a ? 'on' : ''}">${I(m.icon)}<b>${esc(m.name)}</b><small>${esc(m.desc)}</small>
          <small class="num ${m.money < 0 ? 'bad' : m.money > 0 ? 'good' : 'muted'}">${m.money ? sign(m.money, md) + ' par an' : 'Sans coût budgétaire'} · ${m.turns} trimestres</small>
          ${a ? `<span class="pill good">Active, encore ${a.left} trim.</span>` : `<button class="btn sm" data-action="crisis-measure" data-id="${m.id}" ${S.emergency ? '' : 'disabled'}>Mettre en place</button>`}</div>`; }).join('')}</div></div>`;
  }

  // ------------------------------------------------------------------ réglages en vraies unités, lignes rouges
  function redLineBits(id, to, levDraft, ctrl, min, max, fmtAt) {
    const rl = M.redLines(S, id, to, levDraft, ctrl);
    const pos = v => Math.max(0, Math.min(100, (v - min) / (max - min) * 100));
    const ticks = rl.filter(f => f.at != null).map(f => `<i class="rl-tick ${f.side}" style="left:${pos(f.at)}%;--pc:${f.color}" title="${esc(f.name)} : vote pour ${f.side === 'above' ? 'à partir de' : 'jusqu’à'} ${esc(fmtAt(f.at, f.side))}"></i>`).join('');
    const chips = rl.filter(f => f.seats >= 8 && (f.at != null || f.role !== 'gouvernement')).sort((a, b) => b.seats - a.seats).map(f => {
      const txt = f.at != null ? `${f.side === 'above' ? 'dès' : 'jusqu’à'} ${fmtAt(f.at, f.side)}` : f.side === 'all' ? 'pour' : 'contre';
      return `<span class="rl-chip ${f.p >= 0.5 ? 'yes' : 'no'}" style="--pc:${f.color}" title="${esc(f.name)}, ${f.seats} sièges : ${pct(f.p)} de chances de voter pour"><i></i>${esc(f.short)}${f.role === 'gouvernement' ? ' (vous)' : ''} · ${esc(txt)}</span>`;
    }).join('');
    return { ticks, chips };
  }
  function controlsBox(id, to, levDraft) {
    const p = M.POL[id], u = p.u, cur = S.pol[id];
    const levs = M.LEVERS_OF(id);
    const min = Math.min(u[0], u[1]), max = Math.max(u[0], u[1]);
    const pos = x => Math.max(0, Math.min(100, (x - min) / (max - min) * 100));
    const v = M.polVal(id, to), vCur = M.polVal(id, cur), ch = Math.abs(to - cur) > 1e-9;
    const fmtAt = (x, side) => { const st = u[2]; const sn = (side === 'above' ? Math.ceil(x / st - 1e-6) : Math.floor(x / st + 1e-6)) * st; return M.fmtNum(sn, st) + u[3]; };
    const rl = redLineBits(id, to, levDraft, 'pol', min, max, fmtAt);
    const ideal = M.partyIdeal(S, id);
    const marks = `${rl.ticks}<i class="st-tick" style="left:${pos(M.polVal(id, p.start))}%" title="Valeur de départ"></i>${ideal ? `<span class="ideal-mk" style="left:${pos(M.polVal(id, ideal.level))}%;--pc:${M.party(S, S.partyId).color}" title="Ligne de votre parti : ${esc(M.fmtPol(id, ideal.level))}">${I('target')}</span>` : ''}${p.perverse ? `<span class="perv-zone" style="${u[1] > u[0] ? `left:${pos(M.polVal(id, p.perverse.from))}%;right:0` : `left:0;right:${100 - pos(M.polVal(id, p.perverse.from))}%`}" title="Zone d’effets pervers"></span>` : ''}`;
    let html = `<div class="levers z-${p.cat}"><div class="lev-head"><span class="label">${levs.length ? `Réglages (${levs.length + 1})` : 'Réglage'}</span><span class="small muted">${levs.length ? 'Combinez-les librement : tous les réglages modifiés partent dans un seul projet de loi. ' : ''}Les repères colorés montrent où chaque groupe parlementaire bascule.</span></div>
      <div class="lever main ${ch ? 'changed' : ''}"><div class="lev-top"><b>${esc(u[4])}</b><span class="lev-val num">${ch ? `<s>${esc(M.fmtPol(id, cur))}</s> → ` : ''}<b>${esc(M.fmtNum(v, u[2]) + u[3])}</b></span></div>
        <div class="lev-track"><input type="range" id="r-${id}" min="${min}" max="${max}" step="${u[2]}" value="${v}" data-action="pdraft" data-id="${id}" data-unit="${esc(u[3])}" data-step="${u[2]}"><div class="lev-marks">${marks}</div></div>
        <div class="lev-ends num"><span>${esc(M.fmtNum(min, u[2]) + u[3])}</span><span>départ ${esc(M.fmtPol(id, p.start))}</span><span>${esc(M.fmtNum(max, u[2]) + u[3])}</span></div>
        ${rl.chips ? `<div class="rl-chips">${rl.chips}</div>` : ''}
        ${Math.abs(cur - S.eff[id]) > 0.01 ? `<small class="muted">Mise en œuvre en cours : ${esc(M.fmtPol(id, S.eff[id]))} appliqués.</small>` : ''}</div>`;
    levs.forEach(l => {
      const curV = S.lev[l.id], lv = levDraft[l.id] ?? curV, lch = Math.abs(lv - curV) > 1e-9, effV = S.levEff[l.id];
      if (l.opts) {
        const tr = curV && effV < 1 ? `Transition vers « ${esc(l.opts[curV].name)} » : ${pct(effV)} effectuée.` : '';
        html += `<div class="lever refonte ${lch ? 'changed' : ''}"><div class="lev-top"><b>${I('refonte')} ${esc(l.name)}</b><span class="tag">Refonte</span></div>
          <div class="opt-choices">${l.opts.map((o, i) => `<button class="opt ${i === lv ? 'on' : ''}" data-action="lev-set" data-host="${id}" data-lid="${l.id}" data-v="${i}"><b>${esc(o.name)}${i === curV ? ' <small>(actuel)</small>' : ''}</b><small>${esc(o.desc)}</small>${o.years ? `<small class="muted">Transition de ${o.years} ans · double financement : jusqu’à ${o.trans} Md€ par an au début</small>` : ''}</button>`).join('')}</div>
          <small class="muted">${esc(l.desc)} ${tr}</small></div>`;
        return;
      }
      let ctl, chips = '';
      if (l.toggle) ctl = `<span class="lev-tog"><button class="${!lv ? 'on' : ''}" data-action="lev-set" data-host="${id}" data-lid="${l.id}" data-v="0">Non</button><button class="${lv ? 'on' : ''}" data-action="lev-set" data-host="${id}" data-lid="${l.id}" data-v="1">Oui</button></span>`;
      else {
        const lfmt = (x, side) => { const sn = (side === 'above' ? Math.ceil((x - l.start) / l.step - 1e-6) : Math.floor((x - l.start) / l.step + 1e-6)) * l.step + l.start; return M.fmtLev(l.id, Math.max(l.min, Math.min(l.max, sn))); };
        const b = redLineBits(id, to, levDraft, l.id, l.min, l.max, lfmt);
        const lpos = x => (x - l.min) / (l.max - l.min) * 100;
        ctl = `<div class="lev-track"><input type="range" id="lv-${l.id}" min="${l.min}" max="${l.max}" step="${l.step}" value="${lv}" data-action="lev" data-host="${id}" data-lid="${l.id}"><div class="lev-marks">${b.ticks}<i class="st-tick" style="left:${lpos(l.start)}%" title="Valeur de départ"></i></div></div>
          <div class="lev-ends num"><span>${esc(M.fmtLev(l.id, l.min))}</span><span>départ ${esc(M.fmtLev(l.id, l.start))}</span><span>${esc(M.fmtLev(l.id, l.max))}</span></div>`;
        chips = b.chips;
      }
      html += `<div class="lever ${lch ? 'changed' : ''}"><div class="lev-top"><b>${esc(l.name)}</b><span class="lev-val num">${lch ? `<s>${esc(M.fmtLev(l.id, curV))}</s> → ` : ''}<b>${esc(M.fmtLev(l.id, lv))}</b></span></div>
        ${ctl}${chips ? `<div class="rl-chips">${chips}</div>` : ''}
        <small class="muted">${esc(l.desc)}${!l.toggle && Math.abs(effV - curV) > l.step * 0.05 ? ` Mise en œuvre en cours (${esc(M.fmtLev(l.id, Math.round((effV - l.start) / l.step) * l.step + l.start))} appliqués).` : ''}</small></div>`;
    });
    return html + '</div>';
  }
  function billChanges(b, v) {
    const p = M.POL[b.id];
    return [Math.abs(v.to - b.from) > 1e-9 ? `${p.u[4]} : ${M.fmtPol(b.id, b.from)} → ${M.fmtPol(b.id, v.to)}` : '', ...Object.entries(v.levers).filter(([lid, x]) => Math.abs(x - S.lev[lid]) > 1e-9).map(([lid, x]) => `${M.LEV[lid].name} : ${M.fmtLev(lid, S.lev[lid])} → ${M.fmtLev(lid, x)}`)].filter(Boolean);
  }
  function queuedBill(b) {
    const v = M.billEff(S, b);
    const list = arr => `<ul class="clean bill-changes">${arr.map(c => `<li>${esc(c)}</li>`).join('')}</ul>`;
    if (b.stage === 'cmp') {
      const odds = M.billOdds(S, b);
      return `<div class="bill-box"><p class="notice">${I('ballot')} <b>Navette parlementaire.</b> L’Assemblée a voté le texte (${b.anYes} voix) mais le Sénat l’a rejeté (${b.senYes} sur ${M.SENATE}). Que faire à la fin du trimestre ?</p>
        ${list(billChanges(b, v))}
        <div class="cmp-choice">
          <button class="opt ${b.choice === 'cmp' ? 'on' : ''}" data-action="bill-choice" data-id="${b.id}" data-v="cmp"><b>Accepter le compromis du Sénat</b><small>Adoption assurée, mais chaque changement est réduit d’un tiers :</small>${list(billChanges(b, b.cmp))}</button>
          <button class="opt ${b.choice !== 'cmp' ? 'on' : ''}" data-action="bill-choice" data-id="${b.id}" data-v="last"><b>Donner le dernier mot à l’Assemblée</b><small>Le texte complet, mais les députés revotent : ${pct(odds.prob)} de chances.</small></button>
        </div>
        <div class="actions"><button class="btn" data-action="withdraw" data-id="${b.id}">Abandonner le texte</button></div></div>`;
    }
    const odds = M.billOdds(S, b);
    const sen = M.senateSupport(S, b.id, v.to, v.levers);
    const am = b.amends || [];
    return `<div class="bill-box"><p class="notice">${I('ballot')} Projet de loi inscrit à l’ordre du jour${b.force ? ', adoption sans vote' : ''}. Vote à la fin du trimestre.</p>
      ${list(billChanges(b, v))}
      ${am.length ? `<div><div class="label">Amendements déposés</div><p class="small muted">Accepter un amendement modifie le texte et rallie le groupe qui l’a déposé. Le refuser le braque un peu.</p>
        <ul class="clean amends">${am.map(a => { const f = M.party(S, a.fid); return `<li class="am-${a.state}"><span class="am-party" style="--pc:${f.color}">${esc(f.short)}</span><span class="am-txt">${esc(M.amendText(S, b, a))}</span><span class="am-btns"><button class="btn sm ${a.state === 'ok' ? 'primary' : ''}" data-action="amend" data-id="${b.id}" data-aid="${a.id}" data-v="ok">${I('check')} Accepter</button><button class="btn sm ${a.state === 'ko' ? 'danger' : ''}" data-action="amend" data-id="${b.id}" data-aid="${a.id}" data-v="ko">Refuser</button></span></li>`; }).join('')}</ul></div>` : ''}
      ${b.force ? '' : `<div class="vote-box"><div class="vote-strip">${odds.factions.map(f => `<i style="width:${f.seats * f.p / M.SEATS * 100}%;background:${f.color}" title="${esc(f.name)}"></i>`).join('')}</div>
        <div class="odds-row"><div class="odds ${odds.prob > 0.7 ? 'good' : odds.prob > 0.4 ? 'warn' : 'bad'}"><span class="num">${pct(odds.prob)}</span><small>Assemblée (${nf0.format(odds.yes)} voix attendues)</small></div>
        <div class="odds ${sen.prob > 0.6 ? 'good' : sen.prob > 0.35 ? 'warn' : 'bad'}"><span class="num">${pct(sen.prob)}</span><small>Sénat</small></div></div></div>`}
      <div class="actions"><button class="btn" data-action="withdraw" data-id="${b.id}">Retirer le projet (capital remboursé)</button></div></div>`;
  }
  function voteLine(v) {
    const pill = v.navette ? '<span class="pill warn">Navette</span>' : v.passed ? `<span class="pill ${v.censored ? 'warn' : 'good'}">${v.censored ? 'Censure partielle' : v.amended || v.stage === 'cmp' ? 'Adoptée, amendée' : 'Adoptée'}</span>` : `<span class="pill bad">${v.censored === true ? 'Censurée' : 'Rejetée'}</span>`;
    const parts = [Math.abs(v.to - v.from) > 1e-9 ? `${M.fmtPol(v.id, v.from)} → ${M.fmtPol(v.id, v.to)}` : '', ...(v.levers || []).map(x => `${x.name} ${M.fmtLev(x.id, x.from)} → ${M.fmtLev(x.id, x.to)}`)].filter(Boolean);
    const votes = v.force ? 'en force' : [v.yes != null ? `${v.yes} députés` : '', v.senYes != null ? `${v.senYes} sénateurs` : ''].filter(Boolean).join(', ');
    return `<li>${pill}<span class="ri">${I(v.id)}</span><b>${esc(v.name)}</b> <span class="num small muted">${esc(parts.join(' · '))}${votes ? ' · ' + votes : ''}</span>${Array.isArray(v.censored) ? `<small class="bad"> Censuré par le Conseil constitutionnel : ${esc(v.censored.join(' ; '))}</small>` : ''}</li>`;
  }

  // ------------------------------------------------------------------ fiche : politique
  function policySheet(id) {
    const p = M.POL[id];
    const cur = S.pol[id];
    const queued = S.bills.find(b => b.id === id);
    const m = S.cabinet[p.cat];
    const pop = M.policyPopularity(S, id);
    const fin = p.revenue ? p.revenue * cur * S.gdp / M.GDP0 : p.cost ? -p.cost * cur * S.gdp / M.GDP0 : 0;
    const head = `<div class="sheet-head z-${p.cat}">
      <span class="sheet-icon">${I(id)}</span>
      <div><div class="label">${esc(catName(p.cat))}</div><h2>${esc(p.name)}</h2><p class="small muted">${esc(p.desc)}</p></div>
    </div>
    <div class="facts">
      <div><span class="label">${esc(p.u[4])}</span><b class="num">${esc(M.fmtPol(id, cur))}</b>${Math.abs(cur - S.eff[id]) > 0.01 ? `<small>mise en œuvre en cours</small>` : ''}</div>
      <div><span class="label">${p.revenue ? 'Rapporte' : 'Coûte'}</span><b class="${toneOf(fin)}">${fin === 0 ? '—' : md(Math.abs(fin))}</b><small>par an</small></div>
      <div><span class="label">Avis des électeurs</span><span class="opinion-strip"><i style="width:${pop.pro * 100}%;background:var(--good)"></i><i style="width:${Math.max(0, 1 - pop.pro - pop.con) * 100}%;background:var(--line)"></i><i style="width:${pop.con * 100}%;background:var(--bad)"></i></span><small><span class="good">${pct(pop.pro)} pour</span> · <span class="bad">${pct(pop.con)} contre</span></small></div>
      ${partyLineFact(id, cur)}
      <div><span class="label">Ministre</span><span class="min-line">${avatar(m, 'xs')}<b>${esc(m.name)}</b></span><small>compétence ${pct(m.comp)}</small></div>
    </div>
    ${M.locksOn(S, id).map(L => `<div class="nuance on lk-ban">${I('shield')}<span><b>Engagement : ${esc(L.name)}</b> jusqu’en ${esc(M.quarterLabel(L.until))} — ${esc(L.why.join(', '))}. Une loi contraire le rompt : ${esc(L.brk)}</span></div>`).join('')}`;
    if (S.referendum && S.referendum.pid === id) return head + `<p class="notice">${I('participation')} Référendum prévu à la fin du trimestre : ${esc(M.fmtPol(id, S.referendum.from))} → ${esc(M.fmtPol(id, S.referendum.to))}. Dernière estimation du oui : ${pct(M.referendumForecast(S, id, S.referendum.to).yes)}.</p>
      <div class="actions"><button class="btn" data-action="ref-cancel">Annuler le référendum (capital remboursé)</button></div>`;
    if (queued) return head + queuedBill(queued);

    const to = ui.draft[id] ?? cur;
    const levs = M.LEVERS_OF(id);
    const levDraft = ui.levDraft[id] || {};
    const levCh = M.levChanges(S, levDraft);
    const changed = Math.abs(to - cur) > 1e-9 || levCh.length > 0;
    const notes = [];
    { const fl = M.FIL.filter(F => (F.pols || []).includes(id)); if (fl.length) notes.push(`<div class="nuance">${I('industrie')}<span><b>Filières concernées</b> : ${fl.map(F => `<button class="link" data-action="open-fil" data-id="${F.id}">${esc(F.name.toLowerCase())}</button>`).join(', ')}. Leur fiche réunit cette loi, leurs leviers budgétaires et leur santé.</span></div>`); }
    if (p.perverse) notes.push(`<div class="nuance ${Math.max(to, cur) > p.perverse.from ? 'on' : ''}">${I('alert')}<span><b>Au-delà de ${esc(M.fmtPol(id, p.perverse.from))}</b> : ${esc(p.perverse.text)}${Math.max(to, cur) > p.perverse.from ? ' <em>Vous êtes dans la zone à risque.</em>' : ''}</span></div>`);
    if (M.SVC[id]) { const st = S.svc[id], f = M.svcFunding(S, id), f2 = to / p.start * M.catF(S, p.cat);
      notes.push(`<div class="nuance ${st < 0.9 || f < st - 0.03 ? 'on' : ''}">${I('hourglass')}<span><b>État réel du service : ${pct(st)}</b> (financé pour ${pct(f)}${Math.abs(to - cur) > 1e-9 ? `, ${pct(f2)} avec ce budget` : ''}). ${f < st - 0.02 ? 'Sous-financé, il tient encore sur ses réserves, mais il se dégrade, de plus en plus vite sous 85 %, jusqu’à l’effondrement possible.' : f > st + 0.02 ? 'Il se reconstruit lentement : recruter et former prend des années, et coûte cher.' : 'Le budget couvre ses besoins.'}</span></div>`); }
    { const an = actorNote(id, to, levDraft); if (an) notes.push(an); }
    if (['protectionnisme', 'tech', 'automobile'].includes(id)) {
      const rows = Object.keys(D.RETALIATION).map(pid => ({ pid, v: M.provocation(S, pid), rt: (S.retal || []).filter(x => x.power === pid) })).filter(x => x.v > 0.04 || x.rt.length);
      if (rows.length || id === 'protectionnisme') notes.push(`<div class="nuance ${rows.some(x => x.rt.length || x.v > 0.12) ? 'on' : ''}">${I('globe')}<span><b>Réactions de vos partenaires</b> : ${rows.length ? rows.map(x => `${esc(D.POWERS.find(p => p.id === x.pid).name)} ${x.rt.length ? `<b class="bad">taxe votre ${x.rt.map(r => esc(M.TS_NAME[r.sector])).join(' et ')}</b>` : x.v > 0.12 ? '<b class="bad">prête à riposter</b>' : '<b class="warn">s’agace</b>'}`).join(' · ') : 'aucune tension pour l’instant'}. Droits de douane, taxe sur le numérique ou surtaxe sur les voitures importées les poussent à taxer vos filières exportatrices ; un accord commercial en vigueur avec eux apaise les tensions.</span></div>`);
    }
    if (M.INVEST.includes(id)) { const ab = M.investExtra(S) / M.investCapacity(S);
      notes.push(`<div class="nuance ${ab > 1 ? 'on' : ''}">${I('alert')}<span><b>Rendements décroissants</b> : les premiers milliards rapportent beaucoup, les suivants de moins en moins. Chantiers : <b>${pct(ab)}</b> de leur capacité (${nf0.format(M.investCapacity(S))} Md€/an)${ab > 1 ? ' : au-delà de 100 %, les coûts flambent, une partie de l’argent est gaspillée et l’inflation monte.' : '.'} <button class="link" data-action="open-stat" data-id="secteurs.capacite">Augmenter la capacité</button></span></div>`); }
    M.synergiesOf(S, id).forEach(sy => notes.push(`<div class="nuance ${sy.value < -0.05 ? 'on' : ''}">${I('link')}<span><b>${esc(sy.names[sy.value >= 0 ? 0 : 1])}</b> ${Math.abs(sy.value) < 0.03 ? '<span class="muted">(sans effet pour l’instant)</span>' : `<span class="num ${sy.value >= 0 ? 'good' : 'bad'}">${sy.value >= 0 ? '+' : '−'}${Math.round(Math.abs(sy.value) * 100)} %</span>`} : ${esc(sy.desc)}</span></div>`));
    if (levCh.some(x => M.levReversal(S, x.id, x.to))) notes.push(`<div class="nuance on">${I('alert')}<span><b>Volte-face</b> : vous revenez sur un réglage modifié il y a moins de deux ans. Cela coûte plus de capital et entame la confiance.</span></div>`);
    if (Math.abs(to - cur) > 1e-9 && M.isReversal(S, id, to)) notes.push(`<div class="nuance on">${I('alert')}<span><b>Volte-face</b> : vous avez modifié cette mesure dans l’autre sens il y a moins de deux ans. Revenir dessus coûte 50 % de capital en plus, entame la confiance et renforce votre rival.</span></div>`);
    if (p.cost && Math.abs(M.catF(S, p.cat) - 1) > 1e-6) notes.push(`<div class="nuance ${M.catF(S, p.cat) < 1 ? 'on' : ''}">${I('budget')}<span><b>Loi de finances</b> : le budget de ce ministère est à ${pct(M.catF(S, p.cat))} de la normale. Coût et efficacité de la mesure en dépendent.</span></div>`);
    if (p.revenue && M.evasion(id, to) < 0.98) notes.push(`<div class="nuance on">${I('alert')}<span><b>Évasion fiscale</b> : à ce niveau, ${pct(1 - M.evasion(id, to))} des recettes théoriques s’évaporent (fraude, exil, optimisation). Chaque hausse rapporte de moins en moins.</span></div>`);
    if (id === 'immigration') notes.push(`<div class="nuance">${I('info')}<span><b>Des effets en cascade</b> : moins de contrôle, c’est plus d’arrivées, donc une population plus jeune et plus de main-d’œuvre, mais une cohésion fragilisée si l’intégration ne suit pas. Plus de contrôle, c’est l’inverse : cohésion préservée, mais population qui vieillit et pénuries de travailleurs. Arrivées actuelles : ${nf0.format(M.grossImmigration(S) * 1000)} 000 par an${Math.abs(to - cur) > 1e-9 ? (() => { const o = S.pol.immigration; S.pol.immigration = to; const g = M.grossImmigration(S); S.pol.immigration = o; return `, <b>${nf0.format(g * 1000)} 000</b> avec ce niveau`; })() : ''}.</span></div>`);
    const flowNote = () => { const f0 = M.migrationFlows(S); const o = S.pol[id]; S.pol[id] = to; const f1 = M.migrationFlows(S); S.pol[id] = o;
      const k = v => nf0.format(v * 1000) + ' 000';
      return `<div class="flows-cmp">${D.CHANNELS.map(c => `<span><small>${esc(c.name)}</small><b>${k(f0[c.id])}</b>${Math.abs(to - cur) > 1e-9 ? ` → <b class="${f1[c.id] > f0[c.id] ? 'up' : f1[c.id] < f0[c.id] ? 'down' : ''}">${k(f1[c.id])}</b>` : ''}</span>`).join('')}</div>`; };
    if (id === 'immigration' || id === 'immig_selection' || id === 'asile') notes.push(`<div class="nuance">${I('person')}<span><b>Arrivées par an selon le profil</b>${flowNote()}</span></div>`);
    if (id === 'immig_selection') notes.push(`<div class="nuance">${I('info')}<span><b>Choisir plutôt que compter</b> : des profils qualifiés s’intègrent plus vite, nourrissent l’innovation et rapportent des recettes, mais l’immigration choisie attire moins de monde et vide les pays d’origine de leurs talents (relations avec le Sud).</span></div>`);
    if (id === 'asile') notes.push(`<div class="nuance">${I('info')}<span><b>Un devoir qui a un coût</b> : les réfugiés viennent souvent de loin, coûtent cher à accueillir les premières années et s’intègrent lentement. Une Union européenne exigeante y est attentive.</span></div>`);
    if (id === 'integration') notes.push(`<div class="nuance">${I('info')}<span><b>Intégration</b> : ${pct(M.integrationRate(S))} des nouveaux arrivants s’intègrent chaque année (langue, emploi, logement). Plus ce rythme est élevé, plus vous pouvez accueillir sans tensions.</span></div>`);
    let body = controlsBox(id, to, levDraft);
    if (id === 'protectionnisme') body = `<div class="en-redirect">${I('globe')}<span><b>Droits de douane généraux</b><small>Ce réglage taxe toutes les importations. Pour viser un pays précis (États-Unis, Chine, pays émergents) et voir s’il cède ou riposte, passez par Europe et monde › Rapports de force.</small></span><button class="btn sm" data-action="go-power">Rapports de force</button></div>` + body;
    if (S.grid && (id === 'nucleaire' || id === 'renouvelables')) body = `<div class="en-redirect">${I('energie')}<span><b>La part ${id === 'nucleaire' ? 'du nucléaire' : 'des renouvelables'} dépend de vos centrales</b><small>Aujourd’hui ${nf0.format((M.gridState(S).share[id === 'nucleaire' ? 'nuc' : 'ren']) * 100)} % de l’électricité produite. Pour la changer, construisez ou fermez des centrales : chaque filière y a son coût, son délai et ses effets.</small></span><button class="btn primary sm" data-action="en-build" data-id="">Tableau de bord de l’énergie</button></div><div class="no-main">${body}</div>`;
    if (notes.length) body += `<div class="nuances">${notes.join('')}</div>`;
    if (id === 'defense' && M.geoStats(S)) { const g = M.geoStats(S); body += `<div class="sheet-block"><div class="label">Objectif de l’OTAN</div>${natoBar(g)}<p class="small">${g.gap > 0.001 ? `Pour tenir la trajectoire commune, il faudrait ${nf1.format(g.gap * 100)} pt de PIB de plus. En dessous, Washington menace vos exportations.` : 'Vous tenez la trajectoire commune vers 3,5 % du PIB en 2035.'} Jusqu’à 1,5 pt de hausse ne compte pas dans le déficit jugé par l’Union.</p></div>`; }
    if (id === 'hopital') body += healthBlock();
    if (id === 'nucleaire' || id === 'renouvelables') body += mixBar() + fleetBlock();
    if (id === 'apprentissage' || id === 'ecoles' || id === 'universites') body += eduBlock();
    body += projectsBlock(id);
    if (p.reg) {
      const lvl = to;
      const vals = D.REGIONS.map(r => (p.reg[r.id] || 0) * (lvl - p.start));
      const atLvl = esc(M.fmtPol(id, lvl)), atStart = esc(M.fmtPol(id, p.start));
      const sorted = D.REGIONS.map((r, k) => ({ r, v: vals[k], w: p.reg[r.id] || 0 })).filter(x => x.w).sort((a, b) => b.w - a.w);
      body += `<div class="reg-fx"><div>${hexMap(vals.map(v => 0.5 + v * 3), { small: true })}</div><div><div class="label">Effets par région</div>
        <p class="small muted">La même mesure ne pèse pas pareil partout. À ${atLvl} (départ ${atStart}) :</p>
        <ul class="clean reg-fx-list">${sorted.map(x => `<li><span>${esc(x.r.name)}</span><small class="muted">${x.w > 0 ? 'y gagne quand la mesure monte' : 'y perd quand la mesure monte'}</small><b class="num ${toneOf(x.v)}">${pts(x.v)}</b></li>`).join('')}</ul></div></div>`;
    }
    if (changed) {
      const pv = M.preview(S, id, to, levDraft);
      const indRows = Object.entries(pv.ind).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]));
      const grpRows = Object.entries(pv.grp).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]));
      const sup = pv.support;
      const strip = sup.factions.map(f => `<i style="width:${f.seats * f.p / M.SEATS * 100}%;background:${f.color}" title="${esc(f.name)}"></i>`).join('');
      const negoCost = pv.cost + M.negotiateCost(S), forceCost = pv.cost + M.forceCost(S);
      body += `<div class="forecast">
        <div><div class="label">Effets à terme</div><div class="fx-list">${indRows.map(([k, v]) => fxRow(M.IND[k].name, v, 0.12)).join('') || '<span class="small muted">Aucun effet direct</span>'}</div>
          <p class="small muted">${p.lag < 0.25 ? 'Effet lent : plusieurs années.' : p.lag < 0.5 ? 'Effet en quelques trimestres.' : 'Effet rapide.'} Budget : <b class="${toneOf(pv.money)}">${sign(pv.money, md)}</b> par an${levCh.length ? ', une fois appliqué' : ''}.${Math.abs(pv.once) > 0.05 ? ` <b class="${pv.once > 0 ? 'good' : 'bad'}">${pv.once > 0 ? 'Cession' : 'Rachat'} : ${sign(pv.once, md)}</b> une fois, ${pv.once > 0 ? 'affectés à la dette' : 'empruntés'} (le prix dépend de la conjoncture).` : ''}${Math.abs(pv.moneyTransition - pv.money) > 0.5 ? ` Pendant la transition : <b class="${toneOf(pv.moneyTransition)}">${sign(pv.moneyTransition, md)}</b> par an.` : ''}</p>
          ${pv.syn.length ? `<div class="syn-list">${pv.syn.map(x => { const sy = D.SYNERGIES.find(y => y.id === x.id); return `<span class="syn ${x.to > x.from ? 'good' : 'bad'}">${I(x.to > x.from ? 'link' : 'alert')}<span>${esc(sy.names[x.to >= 0 ? 0 : 1])}</span></span>`; }).join('')}</div>` : ''}</div>
        <div><div class="label">Réactions immédiates</div><div class="fx-list">${grpRows.map(([k, v]) => fxRow(M.GRP[k].name, v, 0.2)).join('') || '<span class="small muted">Indifférence générale</span>'}</div>
          <p class="small">Sondage estimé : <b class="${toneOf(pv.pollDelta)}">${sign(pv.pollDelta * 100, v => nf1.format(v))} pt</b></p>
          <p class="small">Cohérence avec votre ligne : <b class="${toneOf(cohAfter(id, to) - M.coherence(S))}">${sign((cohAfter(id, to) - M.coherence(S)) * 100, v => nf0.format(v))} pts</b></p></div>
        <div class="vote-box"><div class="label">Vote au Parlement</div>
          <div class="vote-strip">${strip}</div>
          <p class="small">Assemblée : ${nf0.format(sup.yes)} voix attendues, ${M.MAJORITY} requises</p>
          ${sup.fisc.pen > 0.05 ? `<p class="small bad"><b>« Qui paie ? »</b> Avec un déficit de ${nf1.format(sup.fisc.def * 100)} %, les députés rechignent à voter ${mdf(sup.fisc.net)} de dépenses non financées. Déposez une recette ou une économie le même trimestre.</p>` : sup.fisc.own > 0.5 && sup.fisc.others < -0.5 && sup.fisc.def > 0.05 ? '<p class="small good">Dépense financée par un autre texte de ce trimestre.</p>' : ''}
          <div class="odds ${sup.prob > 0.7 ? 'good' : sup.prob > 0.4 ? 'warn' : 'bad'}"><span class="num">${pct(sup.prob)}</span><small>chances à l’Assemblée</small></div>
          <p class="small">Sénat : <b class="${pv.senate.prob > 0.6 ? 'good' : pv.senate.prob > 0.35 ? 'warn' : 'bad'}">${pct(pv.senate.prob)}</b> <span class="muted">— s’il rejette, navette d’un trimestre</span></p>
          ${pv.cc.p > 0 ? `<p class="small bad">${I('alert')} Risque de censure constitutionnelle : ${pct(pv.cc.p)} (${esc(pv.cc.why[0])})</p>` : ''}
          ${(() => { const k = id + JSON.stringify([to, levDraft]); const sm = ui.sim && ui.sim.key === k ? ui.sim.d : null;
            return sm ? `<div class="sim"><div class="label">Dans deux ans, par rapport à ne rien faire</div><span>Croissance <b class="${toneOf(sm.growth)}">${sign(sm.growth, v => nf1.format(v))} pt</b></span><span>Chômage <b class="${toneOf(-sm.unemp)}">${sign(sm.unemp, v => nf1.format(v))} pt</b></span><span>Déficit <b class="${toneOf(-sm.deficit)}">${sign(sm.deficit, v => nf1.format(v))} pt de PIB</b></span><span>Dette <b class="${toneOf(-sm.debt)}">${sign(sm.debt, v => nf1.format(v))} pt de PIB</b></span></div>`
              : `<button class="btn sm" data-action="simulate" data-id="${id}">${I('stats')} Simuler l’effet sur deux ans</button>`; })()}
          <p class="small muted">${pv.slots} séance${pv.slots > 1 ? 's' : ''} sur ${M.agendaMax(S) - M.agendaUsed(S)} disponible${M.agendaMax(S) - M.agendaUsed(S) > 1 ? 's' : ''} ce trimestre</p>
        </div>
      </div>
      ${(() => { const im = M.incomeImpact(S, id, to, levDraft); if (Math.max(...im.map(Math.abs)) < 1) return '';
        const lo = im[0], mid = (im[4] + im[5]) / 2, hi = im[9], eur = v => sign(v, x => nf0.format(x)) + ' €';
        return `<div class="wallet"><div class="label">Qui gagne, qui perd</div>${decBars(im, eur, { aria: 'Effet sur le niveau de vie mensuel par dixième' })}
          <p class="small muted">Effet direct sur le niveau de vie mensuel par personne : ${eur(lo)} pour les 10 % les plus modestes, ${eur(mid)} au milieu, ${eur(hi)} pour les 10 % les plus aisés. Les effets sur l’emploi et les prix viennent ensuite.</p></div>`; })()}
      <p class="small muted">${I('info')} Après le dépôt, les groupes hésitants proposeront des amendements : à vous de les accepter pour gagner leurs voix, ou de les refuser.</p>
      <div class="sheet-actions">
        <button class="btn primary big" data-action="propose" data-id="${id}" ${pv.cost > S.capital ? 'disabled' : ''}>${I('ballot')} Déposer le projet <span class="cost">${I('capital')}${pv.cost}</span></button>
        <button class="btn big" data-action="propose-nego" data-id="${id}" ${negoCost > S.capital ? 'disabled' : ''} title="Concessions aux groupes parlementaires : plus de chances d’adoption">Négocier <span class="cost">${I('capital')}${negoCost}</span></button>
        <button class="btn big danger" data-action="propose-force" data-id="${id}" ${forceCost > S.capital ? 'disabled' : ''} title="Adoption sans vote. Abîme la confiance et la fidélité de votre parti, et peut provoquer une motion de censure.">Passer en force <span class="cost">${I('capital')}${forceCost}</span></button>
        <button class="link" data-action="reset-draft" data-id="${id}">Annuler</button>
      </div>
      ${levCh.length || !Math.abs(to - cur) ? '' : (() => { const f = M.referendumForecast(S, id, to); const cost = M.referendumCost(S); const blocked = S.referendum || (S.lastReferendum !== undefined && S.turn - S.lastReferendum < 4);
        return `<div class="ref-box"><span class="ref-ic">${I('participation')}</span><div><b>Ou bien, le soumettre au peuple</b><p class="small muted">Un référendum contourne le Parlement. Les électeurs votent sur la mesure… et sur vous. Victoire : la mesure passe, votre légitimité grandit. Défaite : un désaveu cinglant.</p></div>
          <div class="ref-odds ${f.yes > 0.55 ? 'good' : f.yes > 0.45 ? 'warn' : 'bad'}"><span class="num">${pct(f.yes)}</span><small>de oui estimés</small></div>
          <button class="btn" data-action="referendum" data-id="${id}" ${blocked || cost > S.capital ? 'disabled' : ''}>Organiser le référendum <span class="cost">${I('capital')}${cost}</span></button>
          ${blocked ? '<small class="muted">Un seul référendum par an.</small>' : ''}</div>`; })()}`;
    } else {
      const fxNow = Object.entries(p.fx).map(([k, w]) => ({ k, now: w * S.eff[id], fin: w * cur }));
      body += `<div class="forecast">
        <div><div class="label">Ce qu’elle produit aujourd’hui</div><div class="fx-list">${fxNow.map(f => fxRow(M.IND[f.k].name + (Math.abs(f.fin - f.now) > 0.003 ? ` (à terme ${pts(f.fin)})` : ''), f.now, 0.12)).join('')}</div></div>
        <div><div class="label">Qui y tient, qui la rejette</div><div class="fx-list">${Object.entries(p.grp).sort((a, b) => b[1] - a[1]).map(([k, w]) => fxRow(M.GRP[k].name, w * Math.max(cur, 0.1), 0.2)).join('')}</div></div>
      </div>
      <p class="small muted">Déplacez le curseur pour préparer un projet de loi et voir ses conséquences prévues.</p>`;
    }
    return head + body;
  }

  // ------------------------------------------------------------------ fiches : indicateur, groupe, situation, remaniement
  function indSheet(id) {
    const i = M.IND[id];
    const { t, parts } = M.targets(S);
    const h = S.history;
    return `<div class="sheet-head"><span class="sheet-icon ${lvlClass(S.ind[id])}">${I(id)}</span><div><div class="label">Indicateur</div><h2>${esc(i.name)}</h2><p class="small muted">${esc(i.desc)}</p></div></div>
      <div class="facts"><div><span class="label">Aujourd’hui</span><b>${Math.round(S.ind[id] * 100)}</b></div><div><span class="label">Se dirige vers</span><b class="${t[id] > S.ind[id] + 0.005 ? 'good' : t[id] < S.ind[id] - 0.005 ? 'bad' : ''}">${Math.round(t[id] * 100)}</b></div></div>
      ${lineChart([{ values: h.map(x => x.ind[id]), color: 'var(--accent)', area: true }], { min: 0, max: 1, ticks: [0, 0.5, 1], fmt: v => Math.round(v * 100), h: 130, label: 'Historique' })}
      ${i.stock ? `<div class="nuance">${I('hourglass')}<span><b>Un stock, pas un flux</b> : cet indicateur se construit sur des années. Il monte de ${pct(i.stock[0])} de l’écart par trimestre, mais se dégrade plus vite (${pct(i.stock[1])}). Ce que vous négligez aujourd’hui pèsera sur le mandat suivant.</span></div>` : ''}
      <div><div class="label">Ce qui le fait bouger</div>${partsList(parts[id], 0.15)}</div>
      ${consequences(id)}
      <p class="small muted">${I('info')} Rendements décroissants : plus un indicateur est déjà haut, plus chaque effort supplémentaire compte peu (et inversement, il est dur de tomber tout en bas).</p>`;
  }
  function grpSheet(id) {
    const g = M.GRP[id];
    const { parts } = M.moods(S);
    const pl = M.poll(S);
    const pol = D.POLICIES.filter(p => p.grp[id]).sort((a, b) => b.grp[id] - a.grp[id]);
    const chips = list => list.map(p => `<button class="mini-chip" data-action="open-policy" data-id="${p.id}">${I(p.id)}${esc(p.name)}</button>`).join('') || '<span class="small muted">—</span>';
    return `<div class="sheet-head"><span class="sheet-icon">${I(id)}</span><div><div class="label">Groupe d’électeurs</div><h2>${esc(g.name)}</h2></div></div>
      <div class="facts"><div><span class="label">Vote pour vous</span><b class="${pl.byGroup[id] >= 0.5 ? 'good' : 'bad'}">${pct(pl.byGroup[id])}</b></div><div><span class="label">Population</span><b>${pct(M.shares(S)[id])}</b>${M.DYN.includes(id) ? `<small>${sign((M.shares(S)[id] - M.voters(S.seed).baseShare[id]) * 100, v => nf1.format(v))} pt depuis le début</small>` : ''}</div></div>
      ${(() => { const F = Object.fromEntries(M.figures(S).map(f => [f.id, f])); const watch = Object.entries(g.w).sort((a, b) => b[1] - a[1]).map(([k]) => F[FIG_BY_IND[k]]).filter(Boolean);
        return watch.length ? `<div><div class="label">Ce que ce groupe surveille</div><div class="kpi-grid">${watch.map(f => { const old = figYearAgo(f.id), d = old == null ? null : f.value - old, tone = figTone(f, d); return `<button class="kpi" data-action="open-fig" data-id="${f.id}"><small>${esc(f.label)}</small><b class="num">${figFmt(f, f.value)}</b><span class="small ${tone || 'muted'}">${d != null && tone ? figDeltaFmt(f, d) + ' en un an' : 'stable'}</span></button>`; }).join('')}</div></div>` : ''; })()}
      <div><div class="label">Ce qui forge son humeur</div>${partsList(parts[id].map(p => p.kind === 'ind' && FIG_BY_IND[p.id] ? { ...p, label: (() => { const f = M.figures(S).find(x => x.id === FIG_BY_IND[p.id]); return f ? `${f.label} (${figFmt(f, f.value)})` : p.label; })() } : p), 0.3)}</div>
      <div><div class="label">Son rapport à votre camp</div>${partsList(M.affinityParts(S, id), 0.1)}</div>
      <div><div class="label">Mesures qu’il apprécie</div><div class="chips">${chips(pol.filter(p => p.grp[id] > 0))}</div></div>
      <div><div class="label">Mesures qu’il rejette</div><div class="chips">${chips(pol.filter(p => p.grp[id] < 0))}</div></div>`;
  }
  function sitSheet(id) {
    const x = M.SIT[id];
    const w = x.watch;
    const h = S.history;
    let chart = '';
    if (w) {
      const vals = h.map(r => w.key === 'debtRatio' ? r.debtRatio : w.key === 'greve' ? (r.greve ?? 0) : r.ind[w.key]);
      const lo = Math.min(w.on, w.off, ...vals), hi = Math.max(w.on, w.off, ...vals);
      const pad = (hi - lo) * 0.25 + 0.02;
      const min = lo - pad, max = hi + pad;
      const line = (v, color) => ({ values: vals.map(() => v), color, w: 1.4 });
      chart = lineChart([line(w.on, 'var(--bad)'), line(w.off, 'var(--good)'), { values: vals, color: 'var(--accent)' }],
        { min, max, ticks: [min, (min + max) / 2, max], fmt: v => w.key === 'greve' ? nf1.format(v) : Math.round(v * 100) + '%', h: 180, label: 'Historique' });
    }
    const label = w ? (w.key === 'debtRatio' ? 'Dette / PIB' : w.key === 'greve' ? 'Humeur des agents publics et ouvriers' : M.IND[w.key].name) : '';
    const active = S.situations[id] !== undefined;
    return `<div class="sheet-head"><span class="sheet-icon ${x.bad ? 'lv-bad' : 'lv-good'}">${I(x.bad ? 'alert' : 'star')}</span><div><div class="label">Situation · ${active ? 'en cours' : 'inactive'}</div><h2>${esc(x.name)}</h2><p class="small muted">${esc(x.text)}</p></div></div>
      ${w ? `<div><div class="label">${esc(label)}</div>${chart}<div class="legend"><span><i style="background:var(--accent)"></i>Valeur</span><span><i style="background:var(--bad)"></i>Seuil de déclenchement</span><span><i style="background:var(--good)"></i>Seuil de sortie</span></div></div>` : ''}
      <div><div class="label">Effets tant qu’elle dure</div><div class="fx-list">${Object.entries(x.fx || {}).map(([k, v]) => fxRow(M.IND[k].name, v, 0.08)).join('')}${Object.entries(x.grp || {}).map(([k, v]) => fxRow(M.GRP[k].name, v, 0.2)).join('')}</div></div>`;
  }
  function reshuffleSheet(cat) {
    const mi = D.MINISTRIES.find(x => x.id === cat);
    const cur = S.cabinet[cat];
    const list = [...S.candidates].sort((a, b) => b.comp - a.comp);
    return `<div class="sheet-head z-${cat}"><span class="sheet-icon">${I('cabinet')}</span><div><div class="label">Remaniement</div><h2>${esc(mi.name)}</h2>
      <p class="small muted">Remplacer ${esc(cur.name)} fâchera un peu ses proches : ${cur.sympathy.map(g => esc(M.GRP[g].name)).join(', ')}. Coût : ${M.RESHUFFLE_COST} de capital.</p></div></div>
      <div class="cand-list">${list.map(c => `<div class="cand">${avatar(c)}<div style="min-width:0"><b>${esc(c.name)}</b>${gauge('Compétence', c.comp)}${gauge('Loyauté', Math.min(1, c.loyalty + 0.15))}<p class="small muted">Proche des ${c.sympathy.map(g => esc(M.GRP[g].name)).join(', ')}</p></div>
        <button class="btn sm primary" data-action="appoint" data-cat="${cat}" data-id="${c.id}" ${S.capital < M.RESHUFFLE_COST ? 'disabled' : ''}>Nommer</button></div>`).join('')}</div>`;
  }
  // ------------------------------------------------------------------ fiche d'un acteur de la société civile
  function domActorSheet(id) {
    const a = M.actorStats(S).find(x => x.id === id), A = D.ACTORS.find(x => x.id === id); if (!a || !A) return '';
    const w = moodWord(a.m), parts = M.actorParts ? M.actorParts(S, A) : [...a.grief, ...a.likes];
    const sorted = [...parts].sort((x, y) => x.value - y.value);
    const wants = Object.entries(A.pol || {}).sort((x, y) => Math.abs(y[1]) - Math.abs(x[1])).slice(0, 5);
    const lev = Object.entries(A.lev || {}).filter(([k]) => M.LEV[k]).slice(0, 3);
    const extra = id === 'elus' ? `<li>${I('map')}<span><b>Satisfaire les attentes des régions</b> : un hôpital, une ligne, une usine là où elles sont demandées.</span><button class="btn sm" data-action="view" data-id="pays">Carte</button></li>`
      : id === 'ong' ? `<li>${I('climat')}<span><b>Tenir la trajectoire d’émissions</b> : taxe carbone, transports, rénovation, énergies propres.</span><button class="btn sm" data-action="open-policy" data-id="taxe_carbone">Taxe carbone</button></li>` : '';
    return `<div class="sheet-head"><span class="sheet-icon">${I(a.icon)}</span><div><div class="label">Société civile</div><h2>${esc(A.name)}</h2><p class="small muted">Ils jugent vos choix, pèsent sur les députés qui les écoutent${A.senate ? ' et sur le Sénat' : ''}, et passent à l’action quand ils sont à bout.</p></div></div>
      <div class="facts"><div><span class="label">Humeur</span><b class="${w[1]}">${w[0]}</b><small>${a.m >= 0 ? '+' : '−'}${nf0.format(Math.abs(a.m) * 100)} sur une échelle de −100 à +100</small></div>
        <div><span class="label">Force</span><b>${pct(a.str)}</b><small>leur capacité à mobiliser</small></div>
        <div><span class="label">En ce moment</span><b class="${a.act ? (a.act.kind === 'low' ? 'bad' : 'good') : ''}">${a.act ? esc(a.act.name) : 'rien de particulier'}</b><small>${a.act ? `jusqu’en ${M.quarterLabel(a.act.until)}` : 'ils observent'}</small></div></div>
      ${a.act ? `<p class="small ${a.act.kind === 'low' ? 'bad' : 'good'}">${esc((a.act.kind === 'low' ? A.low : A.high).text)}</p>` : ''}
      <div class="label">Ce qui fait leur humeur</div>
      ${sorted.length ? `<div class="act-parts">${sorted.map(p => `<div class="act-p"><span>${esc(p.label)}</span><span class="dbar"><i class="${p.value >= 0 ? 'pos' : 'neg'}" style="${p.value >= 0 ? 'left:50%' : 'right:50%'};width:${Math.min(1, Math.abs(p.value) / 0.4) * 50}%"></i></span><b class="num ${p.value >= 0 ? 'good' : 'bad'}">${p.value >= 0 ? '+' : '−'}${nf0.format(Math.abs(p.value) * 100)}</b>${p.id && M.POL[p.id] ? `<button class="btn sm" data-action="open-policy" data-id="${p.id}">Voir</button>` : '<span></span>'}</div>`).join('')}</div>` : '<p class="small muted">Rien ne les fâche ni ne les réjouit particulièrement.</p>'}
      <p class="small muted">Leur colère s’estompe avec le temps : une réforme pèse surtout les premières années, puis ils s’y habituent en partie.</p>
      <div class="label">Comment les apaiser</div>
      <ul class="clean act-how">${wants.map(([pid, wt]) => `<li>${I(pid)}<span><b>${wt > 0 ? 'Augmenter' : 'Réduire'} : ${esc(M.POL[pid].name)}</b> (aujourd’hui ${esc(M.fmtPol(pid, S.pol[pid]))})</span><button class="btn sm" data-action="open-policy" data-id="${pid}">Régler</button></li>`).join('')}
        ${lev.map(([k, wt]) => `<li>${I(M.LEV[k].host)}<span><b>${wt > 0 ? 'Augmenter' : 'Réduire'} : ${esc(M.LEV[k].name)}</b></span><button class="btn sm" data-action="open-policy" data-id="${M.LEV[k].host}">Régler</button></li>`).join('')}${extra}</ul>
      <div class="cols2"><div class="act-cons bad"><b>${I('alert')} À bout : ${esc(A.low.name)}</b><small>${esc(A.low.text)}</small></div><div class="act-cons good"><b>${I('star')} Satisfaits : ${esc(A.high.name)}</b><small>${esc(A.high.text)}</small></div></div>`;
  }
  // ------------------------------------------------------------------ ports et fret : capacité, charge, comment l'augmenter
  function portsPanel(wrap) {
    const P = M.portStats(S); if (!P) return '';
    const st = P.load > 1 ? ['pt-bad', 'Saturés'] : P.load > 0.95 ? ['pt-warn', 'Presque pleins'] : P.load > 0.85 ? ['pt-mid', 'Bien remplis'] : ['pt-good', 'De la marge'];
    const capTot = P.parts.reduce((a, p) => a + p.value, 0);
    const mx = Math.max(...P.rows.map(r => Math.max(r.cap, r.traffic)));
    return wrap('Ports et fret', 'Transports · vos portes sur le monde', `
      <div class="pt-gauge ${st[0]}"><div><small>Charge des ports</small><b>${nf0.format(P.load * 100)} %</b><em>${st[1]}</em></div>
        <span class="pt-track"><i style="width:${Math.min(100, P.load / 1.2 * 100).toFixed(1)}%"></i><span class="pt-mark" style="left:${(100 / 1.2).toFixed(1)}%"></span></span>
        <p class="small">${mdf(P.traffic)} d’exportations passent chaque année par la mer (55 % du total), pour ${mdf(P.capMd)} de capacité. ${P.load > 1 ? `<b class="bad">Les navires attendent : vos exportations perdent ${mdf(P.lossNow)} par an.</b>` : P.yrs != null && P.yrs < 15 ? `Au rythme actuel des exportations (${P.growth >= 0 ? '+' : '−'}${nf1.format(Math.abs(P.growth) * 100)} % par an), saturation dans <b>${P.yrs < 1 ? 'moins d’un an' : 'environ ' + nf0.format(P.yrs) + ' an' + (P.yrs >= 1.5 ? 's' : '')}</b>.` : 'Pas de saturation en vue au rythme actuel.'}</p></div>
      <div class="label">Port par port</div>
      <div class="pt-rows">${P.rows.map(r => `<div class="pt-row"><button class="pt-name" data-action="map-focus-city" data-id="${r.id}"><b>${esc(r.name)}</b><small>${mdf(r.traffic)} / ${mdf(r.cap)} par an${r.done ? ` · ${r.done} extension${r.done > 1 ? 's' : ''}` : ''}${r.run.length ? ` · chantier, ${r.run[0].left} trim.` : ''}</small></button>
        <span class="pt-bar" title="Trafic sur capacité"><span class="cap" style="width:${(r.cap / mx * 100).toFixed(1)}%"></span><i class="${r.load > 1 ? 'bad' : r.load > 0.95 ? 'warn' : ''}" style="width:${(Math.min(r.traffic, r.cap) / mx * 100).toFixed(1)}%"></i>${r.traffic > r.cap ? `<i class="over" style="left:${(r.cap / mx * 100).toFixed(1)}%;width:${((r.traffic - r.cap) / mx * 100).toFixed(1)}%"></i>` : ''}</span>
        <b class="num ${r.load > 1 ? 'bad' : r.load > 0.95 ? 'warn' : ''}">${nf0.format(r.load * 100)} %</b>
        <button class="btn sm" data-action="build-here" data-id="port" data-c="${r.id}" ${P.ext.slots <= 0 || r.run.length ? 'disabled' : ''}>Agrandir</button></div>`).join('')}</div>
      <div class="label">D’où vient la capacité</div>
      <div class="pt-parts">${P.parts.map(p => `<div><span>${esc(p.label)}</span><b class="num ${p.value < 0 ? 'bad' : p.label.startsWith('Capacité') ? '' : 'good'}">${p.label.startsWith('Capacité') ? '100' : (p.value >= 0 ? '+' : '−') + nf0.format(Math.abs(p.value) * 100)}</b></div>`).join('')}<div class="tot"><span>Capacité totale</span><b class="num">${nf0.format(capTot * 100)}</b></div></div>
      <div class="label">Comment l’augmenter</div>
      <div class="en-acts">
        <button class="en-a" data-action="build-here" data-id="port" data-c="${P.rows[0].id}" ${P.ext.slots <= 0 ? 'disabled' : ''}><span class="ic">${I('exportations')}</span><span><b>Agrandir un port : +12 points de capacité</b><small>${mdf(P.ext.cost)} · ${nf0.format(P.ext.years)} ans de travaux · environ ${mdf(P.ext.gainMd)} d’exportations en plus possibles. Choisissez le port avec « Agrandir » ci-dessus.${P.ext.slots <= 0 ? ' Trop de chantiers en cours.' : ''}</small></span></button>
        <button class="en-a" data-action="open-policy" data-id="infrastructures"><span class="ic">${I('transports')}</span><span><b>Mieux entretenir les réseaux</b><small>Dragage, grues, accès ferroviaires : chaque point de l’indicateur « Infrastructures » ajoute de la capacité, chaque point perdu en retire.</small></span></button>
      </div>
      <p class="small muted">Le fret ferroviaire écoule aussi ${mdf(P.rail)} par an ; il dépend de l’état des réseaux.</p>`);
  }
  // ------------------------------------------------------------------ tableau de bord de l'énergie (couche Énergie de la carte)
  function energyPanel(wrap) {
    const G = M.gridStats(S); if (!G) return '';
    const mix = M.energyMix(S), net = G.exp - G.imp - G.uns;
    return wrap('Votre électricité', 'Énergie · résumé', `
      <div class="mix-bar">${mix.filter(x => x.share > 0.002).map(x => `<i style="width:${x.share * 100}%;background:${x.color}" title="${esc(x.name)} : ${pct(x.share)}"></i>`).join('')}</div>
      <div class="atl-facts"><span><small>Besoins</small><b>${twh(G.D)}</b></span><span><small>${net >= 0 ? 'Export' : 'Import'}</small><b class="${net >= 0 ? 'good' : 'bad'}">${twh(Math.abs(net))}</b></span><span><small>Coût</small><b>${nf0.format(G.cost)} €/MWh</b></span><span><small>Marge hiver</small><b class="${G.margin < 0 ? 'bad' : G.margin < 0.05 ? 'warn' : 'good'}">${sgn(G.margin * 100, v => nf0.format(v))} %</b></span></div>
      ${G.alerts.map(a => `<p class="small ${a.level}">${I('alert')} <b>${esc(a.title)}</b></p>`).join('')}
      ${G.builds.length ? `<p class="small">${G.builds.length} chantier${G.builds.length > 1 ? 's' : ''} en cours.</p>` : ''}
      <button class="btn primary" data-action="en-build" data-id="">Ouvrir le tableau de bord de l’énergie</button>`);
  }

  function sheet() {
    if (!ui.sheet) return '';
    const { type, id } = ui.sheet;
    const body = type === 'lock' ? lockSheet() : type === 'crisis' ? crisisSheet() : type === 'tip' ? tipSheet(id) : type === 'contract' ? contractSheet(id) : type === 'dos' ? dosSheet(id) : type === 'eg' ? egSheet() : type === 'opa' ? opaSheet() : type === 'reloc' ? relocSheet() : type === 'flowx' ? flowXSheet(id, ui.sheet.i) : type === 'flow' ? flowSheet(id, ui.sheet.i) : type === 'epg' ? epgSheet(id) : type === 'actor' ? actorSheet(id) : type === 'pwme' ? pwMeSheet() : type === 'mff' ? mffSheet() : type === 'hh' ? hhSheet(id) : type === 'council' ? councilSheet() : type === 'summit' ? summitSheet() : type === 'cal' ? calSheet() : type === 'fil' ? filSheet(id) : type === 'trend' ? trendSheet(id) : type === 'eutext' ? euTextSheet(id) : type === 'theme' ? themeSheet(id) : type === 'fig' ? figSheet(id) : (type === 'ind' && FIG_BY_IND[id]) ? figSheet(FIG_BY_IND[id]) : type === 'stat' ? statSheet(id) : type === 'eco' ? ecoSheet(id) : type === 'crisis' ? crisisSheet() : type === 'future' ? futureSheet(id) : type === 'congress' ? congressSheet() : type === 'reg' ? regionSheet(id) : type === 'concerns' ? concernsSheet() : type === 'firm' ? firmSheet(id) : type === 'actor' ? actorSheet(id) : type === 'dessein' ? desseinSheet() : type === 'sector' ? sectorSheet(id) : type === 'policy' ? policySheet(id) : type === 'ind' ? indSheet(id) : type === 'grp' ? grpSheet(id) : type === 'sit' ? sitSheet(id) : reshuffleSheet(id);
    return `<div class="sheet-bg" data-action="close-sheet"></div>
      <div class="sheet" role="dialog" aria-modal="true" aria-label="Fiche"><button class="sheet-close" data-action="close-sheet" aria-label="Fermer">${I('close')}</button>${body}</div>`;
  }

  // ------------------------------------------------------------------ ligne politique : aides
  function doctrineOf(pid) { const d = M.party(S, S.partyId).doctrine; return d && d[pid] !== undefined ? d[pid] : null; }
  function cohAfter(pid, to) { const old = S.pol[pid]; S.pol[pid] = to; const c = M.coherence(S); S.pol[pid] = old; return c; }
  function partyLineFact(pid, cur) {
    const ideal = M.partyIdeal(S, pid);
    if (!ideal) return `<div><span class="label">Ligne du parti</span><b class="muted">Neutre</b><small>Pas un sujet pour votre camp</small></div>`;
    const gap = cur - ideal.level;
    const ok = Math.abs(gap) <= 0.1;
    return `<div><span class="label">${ideal.doctrine ? 'Marqueur du parti' : 'Ligne du parti'}</span><b class="${ok ? 'good' : Math.abs(gap) > 0.3 ? 'bad' : 'warn'}">${esc(M.fmtPol(pid, ideal.level))}</b><small>${ok ? 'Conforme à votre ligne' : gap < 0 ? 'Votre base attend plus' : 'Votre base attend moins'}</small></div>`;
  }
  function positionLabel(pos) {
    const e = pos.econ, so = pos.social;
    const h = e < -0.6 ? 'gauche radicale' : e < -0.2 ? 'gauche' : e < 0.2 ? 'centre' : e < 0.6 ? 'droite' : 'droite libérale';
    const v = so > 0.6 ? ', très autoritaire' : so > 0.25 ? ', conservatrice' : so < -0.6 ? ', très libertaire' : so < -0.25 ? ', progressiste' : '';
    return h + v + (pos.eco > 0.5 ? ', écologiste' : '');
  }
  function voterIdeo(v, i) {
    let e = 0, so = 0;
    v.groups.forEach(g => { e += M.GRP[g].ideo.econ; so += M.GRP[g].ideo.social; });
    const j1 = Math.sin(i * 12.9898) * 43758.5453, j2 = Math.sin(i * 78.233) * 12543.123;
    return { econ: Math.max(-1, Math.min(1, e / v.groups.length + ((j1 - Math.floor(j1)) - 0.5) * 0.5)), social: Math.max(-1, Math.min(1, so / v.groups.length + ((j2 - Math.floor(j2)) - 0.5) * 0.5)) };
  }
  function compass() {
    const W = 520, H = 440, P = 46;
    const x = e => W / 2 + e * 0.9 * (W / 2 - P);
    const y = so => H / 2 - so * 0.88 * (H / 2 - P);
    let g = `<rect x="${P}" y="${P}" width="${W - 2 * P}" height="${H - 2 * P}" rx="10" class="cmp-bg"/>`;
    g += `<rect x="${P}" y="${P}" width="${(W - 2 * P) / 2}" height="${(H - 2 * P) / 2}" class="cmp-q q1"/><rect x="${W / 2}" y="${P}" width="${(W - 2 * P) / 2}" height="${(H - 2 * P) / 2}" class="cmp-q q2"/>`;
    g += `<rect x="${P}" y="${H / 2}" width="${(W - 2 * P) / 2}" height="${(H - 2 * P) / 2}" class="cmp-q q3"/><rect x="${W / 2}" y="${H / 2}" width="${(W - 2 * P) / 2}" height="${(H - 2 * P) / 2}" class="cmp-q q4"/>`;
    g += `<line x1="${W / 2}" x2="${W / 2}" y1="${P}" y2="${H - P}" class="cmp-axis"/><line x1="${P}" x2="${W - P}" y1="${H / 2}" y2="${H / 2}" class="cmp-axis"/>`;
    g += `<text x="${P}" y="${H - P + 18}" class="cmp-lab">◀ Redistribution</text><text x="${W - P}" y="${H - P + 18}" text-anchor="end" class="cmp-lab">Marché ▶</text>`;
    g += `<text x="${W / 2}" y="${P - 12}" text-anchor="middle" class="cmp-lab">▲ Autorité, tradition</text><text x="${W / 2}" y="${H - P + 34}" text-anchor="middle" class="cmp-lab">▼ Libertés, progressisme</text>`;
    // électeurs
    const V = M.voters(S.seed).list;
    const sample = M.voterSample(S, 300);
    const step = V.length / 300;
    sample.forEach((sv, i) => {
      const idx = Math.floor(i * step);
      const vi = voterIdeo(V[idx], idx);
      g += `<circle cx="${x(vi.econ).toFixed(1)}" cy="${y(vi.social).toFixed(1)}" r="3" class="${sv.score > 0 ? 'cmp-v yes' : 'cmp-v'}"/>`;
    });
    // partis
    M.activeParties(S).forEach(p => {
      const me = p.id === S.partyId;
      g += `<g class="cmp-party ${me ? 'me' : ''}"><circle cx="${x(p.ideo.econ)}" cy="${y(p.ideo.social)}" r="${me ? 11 : 8}" fill="${p.color}" stroke="var(--surface)" stroke-width="2"/><text x="${x(p.ideo.econ)}" y="${y(p.ideo.social) - (me ? 16 : 13)}" text-anchor="middle">${esc(p.short)}</text></g>`;
    });
    // trajectoire du gouvernement
    const tr = S.history.filter(h => h.pos).map(h => h.pos);
    if (tr.length) {
      const pts = tr.map(p => `${x(p.econ).toFixed(1)},${y(p.social).toFixed(1)}`).join(' ');
      g += `<polyline points="${pts}" class="cmp-trail"/>`;
      const last = tr[tr.length - 1];
      g += `<g class="cmp-gov"><circle cx="${x(last.econ)}" cy="${y(last.social)}" r="9" /><circle cx="${x(last.econ)}" cy="${y(last.social)}" r="3.5" class="dot"/><text x="${x(last.econ) + 14}" y="${y(last.social) + 4}">Votre politique</text></g>`;
    }
    return `<svg class="compass" viewBox="0 0 ${W} ${H}" role="img" aria-label="Boussole politique : électeurs, partis et position de votre gouvernement">${g}</svg>`;
  }

  // ------------------------------------------------------------------ vue : ligne politique
  // l'échiquier qui bouge : chaque parti, sa trajectoire, et votre politique réelle
  function partyMap() {
    const P = M.pdriftStats(S), W = 520, H = 360, X = e => W / 2 + e * (W / 2 - 30), Y = so => H / 2 - so * (H / 2 - 28);
    const trails = P.parties.filter(p => p.trail.length > 1).map(p => `<polyline points="${p.trail.map(t => `${X(t[0]).toFixed(1)},${Y(t[1]).toFixed(1)}`).join(' ')}" style="stroke:${p.color}" class="pm-tr"/>`).join('');
    const dots = P.parties.map(p => { const me = p.id === P.me, moved = p.drift && Math.hypot(p.drift.econ, p.drift.social) > 0.03;
      return `${moved ? `<circle cx="${X(p.base.econ)}" cy="${Y(p.base.social)}" r="5" class="pm-base" style="stroke:${p.color}"/>` : ''}<circle cx="${X(p.ideo.econ)}" cy="${Y(p.ideo.social)}" r="${me ? 10 : 8}" style="fill:${p.color}" class="pm-d ${me ? 'me' : ''}"><title>${esc(p.name)}</title></circle><text x="${X(p.ideo.econ)}" y="${Y(p.ideo.social) - 13}" text-anchor="middle" class="pm-l">${esc(p.short)}${me ? ' (vous)' : ''}</text>`; }).join('');
    const g = P.gov, gt = P.govTrail.length > 1 ? `<polyline points="${P.govTrail.map(t => `${X(t[0]).toFixed(1)},${Y(t[1]).toFixed(1)}`).join(' ')}" class="pm-gt"/>` : '';
    const star = `<path transform="translate(${X(g.econ).toFixed(1)},${Y(g.social).toFixed(1)})" d="M0,-9 L2.6,-2.8 9,-2.8 3.8,1.2 5.6,8 0,4 -5.6,8 -3.8,1.2 -9,-2.8 -2.6,-2.8Z" class="pm-star"><title>La politique réellement menée</title></path>`;
    return `<section class="panel pmap"><div class="panel-head"><h3>Les partis bougent</h3><p>Chaque parti se repositionne selon votre politique : il se démarque si vous lui prenez ses idées, il va chercher les groupes en colère, et les extrêmes se radicalisent quand le gouvernement tient le centre. L’étoile marque la politique réellement menée ; les cercles vides, la position de départ des partis qui ont bougé.</p></div>
      <div class="pm-grid"><svg viewBox="0 0 ${W} ${H}" class="pm-svg" role="img" aria-label="Positions des partis">
        <line x1="${W / 2}" y1="10" x2="${W / 2}" y2="${H - 10}" class="pm-ax"/><line x1="10" y1="${H / 2}" x2="${W - 10}" y2="${H / 2}" class="pm-ax"/>
        <text x="14" y="${H / 2 - 6}" class="pm-at">Gauche</text><text x="${W - 14}" y="${H / 2 - 6}" text-anchor="end" class="pm-at">Droite</text><text x="${W - 14}" y="20" text-anchor="end" class="pm-at">↑ Ordre, autorité</text><text x="${W - 14}" y="${H - 12}" text-anchor="end" class="pm-at">↓ Libertés</text>
        ${trails}${gt}${dots}${star}</svg>
        <div><div class="label">Les derniers mouvements</div>${P.log.length ? `<ul class="clean pm-log">${P.log.slice(0, 8).map(l => `<li><small>${esc(M.quarterLabel(l.turn))}</small>${esc(l.text)}</li>`).join('')}</ul>` : '<p class="small muted">Aucun mouvement notable pour l’instant.</p>'}
        <p class="small muted">Un parti qui bouge vers vos électeurs déçus peut les capter ; un parti qui s’éloigne de vous rend les coalitions et les compromis plus difficiles.</p></div></div></section>`;
  }
  function viewLigne() {
    const party = M.party(S, S.partyId);
    const coh = M.coherence(S);
    const pos = M.govPosition(S);
    const hw = M.honeymoon(S);
    const base = M.hasTrait(S, 'base') ? 2 : 1;
    const markers = Object.entries(party.doctrine).map(([pid, lvl]) => ({ p: M.POL[pid], lvl, cur: S.pol[pid] }));
    const h = S.history;
    const cohTone = coh >= 0.6 ? 'good' : coh >= 0.4 ? 'warn' : 'bad';
    return `<div class="page">
      <section class="party-hero" style="--pc:${party.color}">
        <div class="ph-id"><span class="ph-flag"></span><div><div class="label">${esc(party.spectrum)}</div><h2>${esc(party.name)}</h2><p class="small muted">${esc(party.pitch)}</p></div></div>
        <div class="ph-coh"><span class="coh-ring ${cohTone}" style="--v:${coh}"><span>${Math.round(coh * 100)}</span></span><div><div class="label">Cohérence avec la ligne</div><p class="small">${coh >= 0.6 ? 'Votre base se reconnaît dans votre action.' : coh >= 0.4 ? 'Votre base s’interroge.' : 'Votre base se sent trahie.'}${hw < 1 ? ` <span class="muted">État de grâce : ${Math.round((1 - hw) * 100)} % des effets encore amortis.</span>` : ''}</p></div></div>
        <div class="ph-pos"><div class="label">Vous gouvernez</div><b>${esc(positionLabel(pos))}</b>
          <button class="btn sm" data-action="congress" ${S.congressTerm === S.term ? 'disabled' : ''}>${I('compass')} Convoquer un congrès</button></div>
      </section>
      ${partyPanel()}
      ${mandatePanel()}
      <div class="cols">
        <section class="panel"><div class="panel-head"><h3>Boussole politique</h3><p>Chaque point est un électeur, vert s’il vous soutient. La ligne pointillée suit votre politique réelle depuis le début.</p></div>
          ${compass()}
        </section>
        <div class="stack">
          <section class="panel"><div class="panel-head"><h3>Ce que la cohérence change</h3></div>
            <div class="effects">
              ${effRow('megaphone', 'Mobilisation de vos électeurs', 0.10 * (coh - 0.5) * hw * base * 100, 'pts d’affinité')}
              ${effRow('parliament', 'Discipline des députés', 0.4 * (coh - 0.5) * hw * 100, 'pts visés')}
              ${effRow('capital', 'Capital politique', 3 * (coh - 0.5) * hw, '/ trimestre', true)}
              <div class="eff-row ${coh < 0.3 && hw > 0.5 ? 'bad' : ''}"><span class="eff-ic">${I('split')}</span><span>Risque de scission</span><b>${coh < 0.3 && hw > 0.5 && S.loyalty < 0.55 ? '15 % / trim.' : 'nul'}</b></div>
            </div>
          </section>
          <section class="panel"><div class="panel-head"><h3>Atouts et handicaps</h3></div>
            <ul class="clean traits">${party.traits.map(t => `<li class="${t.good ? 'good' : 'bad'}"><span class="tr-ic">${I(t.good ? 'check' : 'alert')}</span><span><b>${esc(t.label)}</b><small>${esc(t.text)}</small></span></li>`).join('')}</ul>
          </section>
        </div>
      </div>
      <div class="cols">
        <section class="panel"><div class="panel-head"><h3>Les marqueurs de votre camp</h3><p>Ce que vos militants attendent. Chaque marqueur compte triple dans la cohérence.</p></div>
          <div class="markers">${markers.map(m => {
            const ok = Math.abs(m.cur - m.lvl) <= 0.1;
            return `<button class="marker z-${m.p.cat}" data-action="open-policy" data-id="${m.p.id}">
              <span class="mk-ic">${I(m.p.id)}</span><span class="mk-name"><b>${esc(m.p.name)}</b><small>${ok ? 'Conforme' : m.cur < m.lvl ? 'À augmenter' : 'À réduire'}</small></span>
              <span class="mk-track"><i style="width:${m.cur * 100}%"></i><b style="left:${m.lvl * 100}%"></b></span>
              <span class="pill ${ok ? 'good' : 'warn'}">${Math.round(m.cur * 100)} → ${Math.round(m.lvl * 100)}</span>
            </button>`;
          }).join('')}</div>
        </section>
        <section class="panel"><div class="panel-head"><h3>Cohérence au fil du temps</h3></div>
          ${iChart([{ label: 'Cohérence', color: party.color, values: h.map(x => x.coh ?? coh) }], { min: 0, max: 1, ref: 0.5, ticks: [0, 0.25, 0.5, 0.75, 1], fmt: v => Math.round(v * 100), h: 220 })}
        </section>
      </div>
      ${partyMap()}
    </div>`;
  }
  function partyPanel() {
    const P = M.partyStats(S), r = S.rival, inf = r.infl, nextPrimary = M.turnsLeft(S) - 4, me = M.party(S, S.partyId);
    const fr = P.cur.reduce((a, c) => a + c.frond, 0);
    return `<section class="panel pty"><div class="panel-head"><h3>Votre parti</h3><p>${P.seats} députés, trois courants. Chacun juge votre politique à l’aune de ses idées : mécontent, il fournit des frondeurs qui votent contre vos textes, et son chef peut briguer votre place.</p></div>
      <div class="pty-w">${P.cur.map(c => `<i style="width:${(c.w * 100).toFixed(1)}%;--c:${c.id === 'gauche' ? '#d4475a' : c.id === 'droite' ? '#2f6fd1' : me.color}" title="${esc(c.name)} : ${c.seats} députés"><span>${esc(c.name)} · ${c.seats}</span></i>`).join('')}</div>
      <div class="pty-grid">${P.cur.map(c => { const tone = c.sat > 0.6 ? 'good' : c.sat < 0.35 ? 'bad' : c.sat < 0.45 ? 'warn' : '';
        return `<article class="pty-c ${tone}"><header><span class="pty-av">${esc(c.leader.split(' ').map(x => x[0]).join(''))}</span><span><b>${esc(c.name)}</b><small>chef de file : ${esc(c.leader)}${c.rival ? ' · votre rival' : ''}</small></span></header>
          <div class="pty-sat"><span class="meter ${c.sat > 0.6 ? 'lv-good' : c.sat > 0.4 ? 'lv-mid' : 'lv-bad'}"><i style="width:${(c.sat * 100).toFixed(0)}%"></i></span><b class="num">${nf0.format(c.sat * 100)}</b><small>${c.target > c.sat + 0.03 ? '▲' : c.target < c.sat - 0.03 ? '▼' : '='}</small></div>
          <p class="small">${c.frond ? `<b class="bad">≈ ${c.frond} frondeur${c.frond > 1 ? 's' : ''}</b> sur ${c.seats} députés.` : `${c.seats} députés, aucun frondeur.`} Ce courant veut ${esc(c.wants)}.</p>
          <div class="why">${c.parts.map(p => `<div class="why-row"><span class="why-l">${esc(p.label)}</span><b class="num ${toneOf(p.value)}">${sign(p.value * 100, v => nf0.format(v))}</b></div>`).join('')}</div>
          ${sl('Gages accordés (postes, investitures, arbitrages)', c.gage, { k: 'pty', f: c.id, fmt: 'pty_g', min: 0, max: 2, step: 0.5, ends: ['aucun', 'beaucoup'] })}
        </article>`; }).join('')}</div>
      <p class="small muted">Chaque gage coûte du capital politique chaque trimestre (${P.cost > 0 ? `aujourd’hui ${nf1.format(P.cost)} par an` : 'aucun aujourd’hui'}). ${fr ? `Au total, environ ${fr} députés de votre camp voteraient contre un texte ordinaire.` : 'Votre groupe vote comme un seul homme.'}</p>
      <div class="pty-rival"><div class="who-line">${avatar(r)}<div><b>${esc(r.name)}</b><small>${r.inCabinet ? 'Membre de votre gouvernement' : 'Chef de ' + esc((P.cur.find(c => c.rival) || { name: 'un courant' }).name.toLowerCase())} · prépare sa candidature</small></div><span class="pill ${inf > 0.5 ? 'bad' : inf > 0.3 ? 'warn' : 'good'}">Influence ${pct(inf)}</span></div>
        <div class="meter ${inf > 0.5 ? 'lv-bad' : inf > 0.3 ? 'lv-mid' : 'lv-good'}"><i style="width:${inf * 100}%"></i></div>
        <p class="small muted">Son influence grandit quand son courant est mécontent, quand vous trahissez la ligne ou baissez dans les sondages. Au-delà de 50 % un an avant l’élection${nextPrimary > 0 ? ` (dans ${nextPrimary} trimestre${nextPrimary > 1 ? 's' : ''})` : ''}, vous serez défié pour l’investiture.</p>
        <div class="actions"><button class="btn sm" data-action="rival" data-id="coopt" ${r.inCabinet || S.capital < 6 ? 'disabled' : ''}>Lui offrir un ministère · 6</button><button class="btn sm danger" data-action="rival" data-id="confront" ${S.capital < 8 ? 'disabled' : ''}>Le recadrer publiquement · 8</button></div></div>
    </section>`;
  }
  function rivalPanel() {
    const r = S.rival, inf = r.infl;
    const nextPrimary = M.turnsLeft(S) - 4;
    return `<section class="panel"><div class="panel-head"><h3>Votre rival dans le parti</h3><span class="pill ${inf > 0.5 ? 'bad' : inf > 0.3 ? 'warn' : 'good'}">Influence ${pct(inf)}</span></div>
      <div class="who-line">${avatar(r)}<div><b>${esc(r.name)}</b><small>${r.inCabinet ? 'Membre de votre gouvernement' : 'Ténor du parti'}</small></div></div>
      <div class="meter ${inf > 0.5 ? 'lv-bad' : inf > 0.3 ? 'lv-mid' : 'lv-good'}"><i style="width:${inf * 100}%"></i></div>
      <p class="small muted">Son influence grandit quand vous trahissez la ligne ou baissez dans les sondages. Au-delà de 50 % un an avant l’élection${nextPrimary > 0 ? ` (dans ${nextPrimary} trimestre${nextPrimary > 1 ? 's' : ''})` : ''}, il vous défie lors d’une primaire.</p>
      <div class="actions"><button class="btn sm" data-action="rival" data-id="coopt" ${r.inCabinet || S.capital < 6 ? 'disabled' : ''}>Lui offrir un ministère · 6</button><button class="btn sm danger" data-action="rival" data-id="confront" ${S.capital < 8 ? 'disabled' : ''}>Le recadrer publiquement · 8</button></div>
    </section>`;
  }
  function effRow(icon, label, v, unit, raw) {
    const tone = v > 0.05 ? 'good' : v < -0.05 ? 'bad' : '';
    return `<div class="eff-row ${tone}"><span class="eff-ic">${I(icon)}</span><span>${label}</span><b>${sign(v, x => raw ? nf1.format(x) : nf1.format(x))} ${unit}</b></div>`;
  }

  // ------------------------------------------------------------------ graphiques interactifs
  const CHARTS = {};
  let chartSeq = 0;
  const SERIES_COLORS = ['#1D3DCC', '#D94A64', '#2A9450', '#E5A53A', '#7A4BCF', '#0E8F87', '#C0603A', '#3D8BD9', '#9C4F96', '#6B7A1F', '#5A6478', '#B3122E'];
  function iChart(series, opt = {}) {
    const id = 'ch' + (chartSeq++);
    const W = 640, H = opt.h || 240, P = { l: 40, r: 14, t: 12, b: 24 };
    const vis = series.filter(s => !s.hidden);
    const n = Math.max(2, opt.bars ? opt.bars.values.length : 0, ...vis.map(s => s.values.length + (s.proj ? s.proj.length : 0)));
    const min = opt.min ?? 0, max = opt.max ?? 1;
    const x = i => P.l + i / (n - 1) * (W - P.l - P.r);
    const y = v => P.t + (1 - (v - min) / (max - min)) * (H - P.t - P.b);
    let g = '';
    (opt.ticks || [min, max]).forEach(t => { g += `<line class="grid" x1="${P.l}" x2="${W - P.r}" y1="${y(t)}" y2="${y(t)}"/><text x="${P.l - 6}" y="${y(t) + 3}" text-anchor="end">${opt.fmt ? opt.fmt(t) : t}</text>`; });
    if (opt.ref != null) g += `<line class="ref" x1="${P.l}" x2="${W - P.r}" y1="${y(opt.ref)}" y2="${y(opt.ref)}"/>`;
    const turns = S.history.map(hh => hh.turn);
    turns.forEach((t, i) => { if (t % 4 === 0) g += `<text x="${x(i)}" y="${H - 6}" text-anchor="middle">${2027 + t / 4}</text>`; });
    S.elections.forEach(e => { const i = turns.indexOf(e.turn); if (i >= 0) g += `<line x1="${x(i)}" x2="${x(i)}" y1="${P.t}" y2="${H - P.b}" class="elec"/>`; });
    if (opt.bars) {
      const bw = Math.max(2, (W - P.l - P.r) / n * 0.6);
      opt.bars.values.forEach((v, i) => { const y0 = y(Math.max(min, Math.min(max, 0))), y1 = y(Math.max(min, Math.min(max, v))); g += `<rect x="${x(i) - bw / 2}" y="${Math.min(y0, y1)}" width="${bw}" height="${Math.abs(y1 - y0)}" fill="${v >= 0 ? 'var(--good)' : 'var(--bad)'}" opacity=".55"/>`; });
    }
    vis.forEach(s => {
      const pts = s.values.map((v, i) => v == null ? null : `${x(i).toFixed(1)},${y(Math.max(min, Math.min(max, v))).toFixed(1)}`).filter(Boolean);
      if (s.area && pts.length) g += `<path d="M${pts[0]} L${pts.join(' L')} L${x(s.values.length - 1)},${y(min)} L${x(0)},${y(min)} Z" fill="${s.color}" opacity=".1"/>`;
      g += `<polyline points="${pts.join(' ')}" fill="none" stroke="${s.color}" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/>`;
      if (s.proj && s.values.length) {
        const last = s.values.length - 1;
        const pp = [`${x(last)},${y(s.values[last])}`, ...s.proj.map((v, k) => `${x(last + k + 1).toFixed(1)},${y(Math.max(min, Math.min(max, v))).toFixed(1)}`)];
        g += `<polyline points="${pp.join(' ')}" fill="none" stroke="${s.color}" stroke-width="2" stroke-dasharray="4 4" opacity=".8"/>`;
      }
      const lv = s.values[s.values.length - 1];
      if (lv != null) g += `<circle cx="${x(s.values.length - 1)}" cy="${y(Math.max(min, Math.min(max, lv)))}" r="3.5" fill="${s.color}"/>`;
    });
    if (series.some(s => s.proj)) { const xi = x(S.history.length - 1); g += `<rect x="${xi}" y="${P.t}" width="${W - P.r - xi}" height="${H - P.t - P.b}" class="proj-zone"/><text x="${W - P.r - 4}" y="${P.t + 11}" text-anchor="end">prévision</text>`; }
    g += `<line class="xh" x1="0" x2="0" y1="${P.t}" y2="${H - P.b}" visibility="hidden"/>`;
    CHARTS[id] = { series: vis, bars: opt.bars, n, W, P, fmt: opt.tipFmt || (v => nf1.format(v * 100)), hist: S.history.length };
    return `<div class="ichart" data-chart="${id}"><svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(opt.label || 'Graphique')}">${g}</svg><div class="ich-tip" hidden></div></div>`;
  }
  document.addEventListener('mousemove', e => {
    const box = e.target.closest && e.target.closest('.ichart');
    document.querySelectorAll('.ichart .ich-tip:not([hidden])').forEach(t => { if (!box || !box.contains(t)) { t.hidden = true; const l = t.parentElement.querySelector('.xh'); if (l) l.setAttribute('visibility', 'hidden'); } });
    if (!box) return;
    const c = CHARTS[box.dataset.chart]; if (!c) return;
    const svg = box.querySelector('svg'); const r = svg.getBoundingClientRect();
    const xv = (e.clientX - r.left) / r.width * c.W;
    let i = Math.round((xv - c.P.l) / (c.W - c.P.l - c.P.r) * (c.n - 1));
    i = Math.max(0, Math.min(c.n - 1, i));
    const xi = c.P.l + i / (c.n - 1) * (c.W - c.P.l - c.P.r);
    const line = box.querySelector('.xh'); line.setAttribute('x1', xi); line.setAttribute('x2', xi); line.setAttribute('visibility', 'visible');
    const isProj = i >= c.hist;
    const turn = isProj ? S.turn + (i - c.hist + 1) : S.history[i].turn;
    const rows = c.series.map(s => {
      const v = i < s.values.length ? s.values[i] : s.proj ? s.proj[i - s.values.length] : null;
      return v == null ? '' : `<li><i style="background:${s.color}"></i><span>${esc(s.label)}</span><b>${c.fmt(v)}</b></li>`;
    }).join('') + (c.bars && i < c.bars.values.length ? `<li><i style="background:${c.bars.values[i] >= 0 ? 'var(--good)' : 'var(--bad)'}"></i><span>${esc(c.bars.label)}</span><b>${c.fmt(c.bars.values[i])}</b></li>` : '');
    const tip = box.querySelector('.ich-tip');
    tip.innerHTML = `<div class="label">${esc(M.quarterLabel(turn))}${isProj ? ' · prévision' : ''}</div><ul>${rows}</ul>`;
    tip.hidden = false;
    const px = (xi / c.W) * r.width;
    tip.style.left = Math.min(r.width - tip.offsetWidth - 4, Math.max(4, px + 12)) + 'px';
  });

  // ------------------------------------------------------------------ vue : statistiques
  function projection(id, steps = 4) {
    const { t } = M.targets(S);
    let v = S.ind[id]; const out = [];
    for (let k = 0; k < steps; k++) { v += (t[id] - v) * 0.3; out.push(v); }
    return out;
  }
  function viewStats() {
    const h = S.history;
    if (!ui.statGrp) { const pl = M.poll(S).byGroup; ui.statGrp = Object.entries(pl).sort((a, b) => a[1] - b[1]).slice(0, 3).map(x => x[0]); }
    const tabs = [['ind', 'Chiffres du pays'], ['grp', 'Groupes d’électeurs'], ['bud', 'Budget'], ['vote', 'Intentions de vote']];
    let body = '';
    if (ui.statTab === 'ind') {
      const th = ui.statTheme || 'economie';
      const figs = M.figures(S, th);
      const mini = f => { const hh = figHist(f.id); if (hh.length < 2) return ''; const v = hh.map(x => x.fg[f.id]); const sc = niceScale(v);
        return `<button class="mini" data-action="open-fig" data-id="${f.id}"><small>${esc(f.label)}</small><b class="num">${figFmt(f, f.value)}</b>${lineChart([{ values: v, color: 'var(--accent)', area: true }], { min: sc.min, max: sc.max, ticks: [sc.min, sc.max], fmt: x => (sc.step < 1 ? nf1.format(x) : nf0.format(x)), h: 90, label: f.label })}</button>`; };
      body = `<div class="seg">${D.CATEGORIES.map(c => `<button class="seg-b" aria-pressed="${th === c.id}" data-action="stat-theme" data-id="${c.id}">${esc(c.name)}</button>`).join('')}</div>
        <div class="mini-grid">${figs.map(mini).join('') || '<p class="small muted">Les courbes apparaîtront après le premier trimestre.</p>'}</div>`;
    } else if (ui.statTab === 'grp') {
      const series = D.GROUPS.map((g, k) => ({ id: g.id, label: g.name, color: SERIES_COLORS[k], values: h.map(x => x.grp ? x.grp[g.id] : null), hidden: !ui.statGrp.includes(g.id) }));
      body = `<div class="chips-row">${series.map(s => `<button class="s-chip" aria-pressed="${!s.hidden}" data-action="stat-toggle" data-kind="statGrp" data-id="${s.id}" style="--sc:${s.color}">${I(s.id)}${esc(s.label)}</button>`).join('')}</div>
        ${iChart(series, { min: 0, max: 1, ref: 0.5, ticks: [0, 0.25, 0.5, 0.75, 1], fmt: v => Math.round(v * 100) + '%', h: 300, label: 'Soutien par groupe' })}
        <p class="small muted">Part de chaque groupe prête à voter pour vous. Les traits verticaux marquent les élections.</p>`;
    } else if (ui.statTab === 'bud') {
      const rev = h.map(x => x.rev ?? null), sp = h.map(x => x.spend ?? null);
      const vals = [...rev, ...sp].filter(v => v != null);
      const hi = Math.ceil(Math.max(...vals) / 100) * 100 + 100, lo = Math.floor(Math.min(...vals) / 100) * 100 - 100;
      body = `<div class="cols">
        <div><div class="label">Recettes et dépenses (Md€ / an)</div>${iChart([{ label: 'Recettes', color: 'var(--good)', values: rev }, { label: 'Dépenses', color: 'var(--bad)', values: sp }], { min: lo, max: hi, ticks: [lo, (lo + hi) / 2, hi], fmt: v => nf0.format(v), tipFmt: v => md(v), h: 260 })}</div>
        <div><div class="label">Solde annuel (Md€)</div>${iChart([], { min: Math.min(-300, ...h.map(x => x.balance)), max: Math.max(50, ...h.map(x => x.balance)), ticks: [Math.min(-300, ...h.map(x => x.balance)), 0, Math.max(50, ...h.map(x => x.balance))], ref: 0, fmt: v => nf0.format(v), tipFmt: v => sign(v, md), bars: { label: 'Solde', values: h.map(x => x.balance) }, h: 260 })}</div>
      </div>
      <div><div class="label">Dette publique (% du PIB)</div>${iChart([{ label: 'Dette / PIB', color: 'var(--bad)', values: h.map(x => x.debtRatio), area: true }], { min: 0.6, max: 1.8, ref: 1.55, ticks: [0.6, 1, 1.4, 1.8], fmt: v => Math.round(v * 100) + '%', tipFmt: v => pct(v), h: 220 })}</div>`;
    } else {
      body = `${iChart([{ label: 'Intentions de vote', color: 'var(--accent)', values: h.map(x => x.poll), area: true }, { label: 'Cohérence', color: M.party(S, S.partyId).color, values: h.map(x => x.coh ?? null) }], { min: 0, max: 1, ref: 0.5, ticks: [0, 0.25, 0.5, 0.75, 1], fmt: v => Math.round(v * 100) + '%', h: 300 })}
        <div class="legend"><span><i style="background:var(--accent)"></i>Intentions de vote</span><span><i style="background:${M.party(S, S.partyId).color}"></i>Cohérence avec la ligne</span></div>`;
    }
    return `<div class="page"><section class="panel">
      <div class="panel-head"><h3>Statistiques</h3><span class="small muted">Survolez les courbes pour lire les valeurs</span></div>
      <div class="seg">${tabs.map(([id, n]) => `<button class="seg-b" aria-pressed="${ui.statTab === id}" data-action="stat-tab" data-id="${id}">${n}</button>`).join('')}</div>
      ${body}
    </section></div>`;
  }

  // ------------------------------------------------------------------ vue : opinion
  // ------------------------------------------------------------------ le quotidien : quatre ménages, prix et salaires, logement
  const eur = v => (v < 0 ? '−' : '') + nf0.format(Math.abs(Math.round(v))) + ' €';
  const eurS = v => (v > 0 ? '+' : v < 0 ? '−' : '±') + nf0.format(Math.abs(Math.round(v))) + ' €';
  function hhCard(h) {
    const tone = h.real > 15 ? 'good' : h.real < -15 ? 'bad' : '';
    const mx = Math.max(h.inc, h.exp);
    return `<button class="hh ${tone}" data-action="open-hh" data-id="${h.id}">
      <div class="hh-h"><span class="hh-av" aria-hidden="true">${esc(h.name.charAt(0))}</span><span><b>${esc(h.name)}, ${h.age} ans</b><small>${esc(h.job)}, ${esc(h.where)}</small></span></div>
      <div class="hh-m"><span><small>Reste à vivre</small><b class="num">${eur(h.rest)}</b><em class="${tone}">${Math.abs(h.real) < 5 ? 'comme au début du mandat' : `${eurS(h.real)} par mois depuis le début`}</em></span>${spark(h.hist.length > 1 ? h.hist : [h.rest0, h.rest0], h.real > 5 ? 'up' : h.real < -5 ? 'down' : 'flat')}</div>
      <div class="hh-bar"><span><i class="in" style="width:${(h.inc / mx * 100).toFixed(1)}%"></i></span><span><i class="out" style="width:${(h.exp / mx * 100).toFixed(1)}%"></i></span></div>
      <div class="hh-l"><small>${nf0.format(h.inc)} € de revenus</small><small>${nf0.format(h.exp)} € de dépenses</small></div></button>`;
  }
  function dailyPanel() {
    const HH = M.households(S), P = M.priceStats(S), H = M.housingDash(S);
    const real = P.wageG - P.infl;
    return `<section class="panel daily"><div class="panel-head"><h3>Le quotidien</h3><p>Quatre ménages suivis tout le mandat : ce qui reste à la fin du mois, en euros d’aujourd’hui. Puis les prix, les salaires et le logement qui l’expliquent.</p></div>
      <div class="hh-grid">${HH.map(hhCard).join('')}</div>
      <div class="dl-grid">
        <button class="dl" data-action="open-eco" data-id="prices"><small>Prix et salaires</small><span class="dl-k"><span><b class="num">${nf1.format(P.infl * 100)} %</b><em>inflation</em></span><span><b class="num">${nf1.format(P.wageG * 100)} %</b><em>salaires</em></span></span><span class="dl-v ${real > 0.002 ? 'good' : real < -0.002 ? 'bad' : ''}">${real > 0.002 ? 'Les salaires gagnent sur les prix' : real < -0.002 ? 'Les prix mangent les salaires' : 'Salaires et prix au coude à coude'}</span></button>
        <button class="dl" data-action="open-eco" data-id="housing"><small>Logement</small><span class="dl-k"><span><b class="num">${nf0.format(H.rentReal)}</b><em>loyers réels (100 au début)</em></span><span><b class="num">${nf1.format(H.malLog)} M</b><em>mal-logés</em></span></span><span class="dl-v ${H.malLog < H.malLog0 * 0.97 ? 'good' : H.malLog > H.malLog0 * 1.03 ? 'bad' : ''}">${nf0.format(H.build / 1000)} 000 logements mis en chantier par an</span></button>
      </div></section>`;
  }
  function hhSheet(id) {
    const h = M.households(S).find(x => x.id === id); if (!h) return '';
    const rows = [...h.lines].sort((a, b) => Math.abs(b.d) - Math.abs(a.d));
    return `<div class="sheet-head"><span class="sheet-icon hh-av big">${esc(h.name.charAt(0))}</span><div><div class="label">Un ménage suivi</div><h2>${esc(h.name)}, ${h.age} ans</h2><p class="small muted">${esc(h.job)}, ${esc(h.where)}.</p></div></div>
      <div class="facts"><div><span class="label">Reste à vivre</span><b>${eur(h.rest)}</b><small>par mois</small></div><div><span class="label">Depuis le début du mandat</span><b class="${toneOf(h.real)}">${eurS(h.real)}</b><small>en euros d’aujourd’hui</small></div><div><span class="label">Au début</span><b>${eur(h.rest0)}</b><small>par mois</small></div></div>
      ${h.hist.length > 1 ? `<div class="label">Reste à vivre, trimestre par trimestre (euros du début du mandat)</div>${(() => { const sc = niceScale(h.hist.concat([h.rest0])); return lineChart([{ values: h.hist, color: 'var(--accent)', area: true }], { min: sc.min, max: sc.max, ticks: sc.ticks, ref: h.rest0, h: 120, fmt: v => nf0.format(v) + ' €' }); })()}` : ''}
      <div class="label">Son budget du mois</div>
      <div class="hh-t"><div class="hh-r head"><span>Poste</span><span>Au début</span><span>Aujourd’hui</span><span>Écart</span></div>${rows.map(l => `<div class="hh-r"><span>${esc(l.label)}</span><span class="num">${eur(l.v0)}</span><span class="num">${eur(l.v)}</span><b class="num ${l.d > 2 ? 'good' : l.d < -2 ? 'bad' : 'muted'}">${Math.abs(l.d) < 2 ? '=' : eurS(l.d)}</b></div>`).join('')}
        <div class="hh-r tot"><span>Reste à vivre</span><span class="num">${eur(h.rest0)}</span><span class="num">${eur(h.rest)}</span><b class="num ${toneOf(h.rest - h.rest0)}">${eurS(h.rest - h.rest0)}</b></div></div>
      <p class="small muted">Écarts en euros courants. Les salaires suivent les négociations annuelles et le salaire minimum, les pensions leur revalorisation, les loyers le marché et l’encadrement, l’énergie le prix de l’électricité et du baril, les courses l’inflation, la TVA et les récoltes.</p>
      <div class="label">Ce qui peut l’aider</div>${polButtons({ ouvriere: ['salaire_minimum', 'allocations_familiales', 'taxe_carbone', 'logement_social'], retraite: ['pensions', 'hopital', 'taxe_carbone', 'tva'], cadre: ['impot_revenu', 'loyers', 'urbanisme', 'transports'], mere: ['salaire_minimum', 'creches', 'loyers', 'revenu_base'] }[h.id])}`;
  }
  function viewOpinion() {
    const pl = M.poll(S);
    const share = M.shares(S);
    const h = S.history;
    const marks = S.elections.map(e => ({ i: h.findIndex(x => x.turn === e.turn), label: 'Élection' })).filter(m => m.i >= 0);
    const xl = h.map((x, i) => ({ i, label: x.turn % 4 === 0 ? String(2027 + x.turn / 4) : '' })).filter(l => l.label);
    const sample = M.voterSample(S, 300);
    const col = sc => sc > 0.15 ? 'var(--good)' : sc > 0 ? 'var(--good-mid)' : sc > -0.15 ? 'var(--bad-mid)' : 'var(--bad)';
    const rows = D.GROUPS.map(g => ({ g, a: pl.byGroup[g.id], s: share[g.id] })).sort((a, b) => b.a - a.a);
    return `<div class="page">${dailyPanel()}<div class="cols">
      <section class="panel"><div class="panel-head"><h3>Intentions de vote</h3><span class="small muted">Participation estimée ${pct(pl.turnout)}</span></div>
        ${lineChart([{ values: h.map(x => x.pollShown ?? x.poll), color: 'var(--accent)', area: true }], { min: 0.2, max: 0.8, ref: 0.5, ticks: [0.2, 0.35, 0.5, 0.65, 0.8], fmt: v => Math.round(v * 100) + '%', markers: marks, xlabels: xl, label: 'Évolution des sondages' })}
        ${S.opposition ? `<div class="duel"><span style="--pc:${M.party(S, S.partyId).color}"><b>Vous</b> ${pct(S.pollShown ?? S.poll)}</span><span class="duel-bar"><i style="width:${(S.pollShown ?? S.poll) * 100}%;background:${M.party(S, S.partyId).color}"></i><i style="background:${M.party(S, S.opposition.party).color};flex:1"></i></span><span><b>${esc(S.opposition.leader)}</b> ${pct(1 - (S.pollShown ?? S.poll))}</span></div><p class="small muted">Duel de second tour face au chef de l’opposition (${esc(M.party(S, S.opposition.party).name)}).</p>` : ''}
      </section>
      <section class="panel"><div class="panel-head"><h3>Le pays en 300 citoyens</h3><span class="pill">${sample.filter(v => v.score > 0).length} vous soutiennent</span></div>
        <div class="mosaic">${sample.map(v => `<i style="background:${col(v.score)}" title="${esc(v.groups.map(g => M.GRP[g].name).join(', '))}"></i>`).join('')}</div>
        <div class="legend"><span><i style="background:var(--good)"></i>Convaincu</span><span><i style="background:var(--good-mid)"></i>Plutôt pour</span><span><i style="background:var(--bad-mid)"></i>Plutôt contre</span><span><i style="background:var(--bad)"></i>Hostile</span></div>
      </section></div>
      <div class="cols">
        <section class="panel"><div class="panel-head"><h3>Les médias</h3><p>Leur ton dépend de votre politique, de vos résultats et de votre communication. Ils influencent leurs publics.</p></div>
          <div class="medias">${D.MEDIA.map(md => { const st = S.media[md.id]; const hl = (S.headlines || []).find(x => x.media === md.id); return `<article class="media-c">
            <div class="md-head"><span class="md-ic">${I(md.id === 'reseaux' ? 'smartphone' : md.id === 'tele' ? 'tv' : 'newspaper')}</span><div><b>${esc(md.name)}</b><small>${esc(md.kind)}</small></div>
              <span class="pill ${st > 0.15 ? 'good' : st < -0.15 ? 'bad' : ''}">${st > 0.15 ? 'Favorable' : st < -0.15 ? 'Hostile' : 'Neutre'}</span></div>
            <div class="stance"><i style="left:${(st + 1) * 50}%"></i></div>
            ${hl ? `<p class="md-hl">« ${esc(hl.text)} »</p>` : ''}
            <div class="md-foot"><small>Lu par : ${Object.keys(md.audience).map(g => esc(M.GRP[g].name)).slice(0, 3).join(', ')}</small><button class="btn sm" data-action="media" data-kind="interview" data-id="${md.id}" ${S.mediaActed === S.turn || S.capital < 2 ? 'disabled' : ''}>${I('mic')} Entretien · 2</button></div>
          </article>`; }).join('')}</div>
          <div class="actions"><button class="btn" data-action="media" data-kind="press" ${S.mediaActed === S.turn || S.capital < 3 ? 'disabled' : ''}>${I('megaphone')} Conférence de presse · ${I('capital')}3</button><span class="small muted">Améliore le ton de tous les médias et atténue la prochaine attaque de l’opposition. Une opération par trimestre.</span></div>
        </section>
        <section class="panel"><div class="panel-head"><h3>Un pays qui change</h3><p>La taille des groupes évolue avec la situation : la pollution crée des écologistes, le chômage des précaires…</p></div>
          ${iChart(M.DYN.map((g, k) => ({ label: M.GRP[g].name, color: SERIES_COLORS[k + 1], values: S.history.map(x => x.memb ? x.memb[g] : null) })), { min: 0, max: 0.45, ticks: [0, 0.15, 0.3, 0.45], fmt: v => Math.round(v * 100) + '%', tipFmt: v => pct(v, 1), h: 200 })}
          <div class="legend">${M.DYN.map((g, k) => `<span><i style="background:${SERIES_COLORS[k + 1]}"></i>${esc(M.GRP[g].name)}</span>`).join('')}</div>
          <div class="panel-head"><h3>Les instituts</h3></div>
          <div class="lines">${(S.polls || []).map(p => `<div class="line"><span>${esc(p.name)}</span><span class="num">${pct(p.value, 1)}</span></div>`).join('')}</div>
          <p class="small muted">Les sondages se trompent de ±2 points. Seule l’élection dit la vérité.</p>
        </section>
      </div>
      <section class="panel"><div class="panel-head"><h3>Groupes d’électeurs</h3><p>Chaque citoyen appartient à plusieurs groupes.</p></div>
        <div class="gcards">${rows.map(r => `<button class="gcard" data-action="explain-grp" data-id="${r.g.id}"><span class="gicon big">${I(r.g.id)}</span><span><b>${esc(r.g.name)}</b><small>${pct(r.s)} de la population</small></span><span class="num gpct ${r.a >= 0.5 ? 'good' : 'bad'}">${pct(r.a)}</span></button>`).join('')}</div>
      </section>
      ${actorsPanel()}</div>`;
  }

  // ------------------------------------------------------------------ vue : grandes réformes
  // ------------------------------------------------------------------ loi de finances
  function budgetLawModal() {
    const L = S.budgetLaw, pv = M.budgetPreview(S), sup = pv.support;
    const partnerCat = S.deal ? S.deal.ministry : null;
    return `<div class="paper-top"><span class="kicker">Loi de finances ${L.year}</span><span class="pill">Note actuelle ${D.RATINGS[S.macro.rating]}</span></div>
      <h2>Le budget de l’an prochain</h2>
      <p class="small muted">Pour chaque ministère, coupez ou augmentez l’enveloppe (de −20 % à +20 %). Les coupes soulagent la dette mais affaiblissent les politiques du ministère et fâchent ceux qui en dépendent, deux fois plus qu’une hausse ne les réjouit.</p>
      <p class="small muted">Chaque ministre réclame son enveloppe : lui donner moins que demandé entame sa loyauté. La Cour des comptes juge la part de chaque euro bien employée (compétence du ministre, état des services, chantiers saturés, contrôles anticorruption).</p>
      <div class="bud-grid">${D.CATEGORIES.filter(c => c.id !== 'fiscalite').map(c => { const f = L.draft[c.id], d = f - 1, rq = (L.req || {})[c.id], ef = M.ministryEfficiency(S, c.id), mn = S.cabinet[c.id]; return `<div class="bud-row z-${c.id}">
        <span class="bud-meta small">${mn ? `${avatar(mn, 'xs')} ${esc(mn.name.split(' ')[1] || mn.name)} demande <b class="${rq != null && f + 1e-9 < rq ? 'bad' : 'good'}">${rq != null ? sign((rq - 1) * 100, v => nf0.format(v)) + ' %' : '—'}</b>` : ''} · <span class="${ef < 0.5 ? 'bad' : ef > 0.7 ? 'good' : ''}">efficacité ${pct(ef)}</span></span>
        <span class="bud-name"><i></i><b>${esc(D.MINISTRIES.find(m => m.id === c.id).name)}</b>${c.id === partnerCat ? `<small class="pill" style="color:${M.party(S, S.deal.partner).color}">tenu par ${esc(M.party(S, S.deal.partner).short)}</small>` : ''}</span>
        <span class="st-ctl"><button class="st-b" data-action="bud" data-id="${c.id}" data-d="-0.05" ${f <= 0.8 ? 'disabled' : ''} aria-label="Couper">${I('minus')}</button><b class="num ${d < 0 ? 'bad' : d > 0 ? 'good' : ''}">${d === 0 ? '±0' : sign(d * 100, v => nf0.format(v))} %</b><button class="st-b" data-action="bud" data-id="${c.id}" data-d="0.05" ${f >= 1.2 ? 'disabled' : ''} aria-label="Augmenter">${I('plus')}</button></span>
      </div>`; }).join('')}</div>
      <div class="facts"><div><span class="label">Solde actuel</span><b class="${toneOf(pv.balanceNow)}">${sign(pv.balanceNow, md)}</b></div><div><span class="label">Avec ce budget</span><b class="${toneOf(pv.balanceNew)}">${sign(pv.balanceNew, md)}</b><small>${sign(pv.balanceNew - pv.balanceNow, md)}</small></div>
        <div><span class="label">Chances d’adoption</span><b class="${sup.prob > 0.6 ? 'good' : sup.prob > 0.35 ? 'warn' : 'bad'}">${pct(sup.prob)}</b><small>${nf0.format(sup.yes)} voix attendues</small></div></div>
      <div class="vote-strip">${sup.factions.map(f => `<i style="width:${f.seats * f.p / M.SEATS * 100}%;background:${f.color}" title="${esc(f.name)}"></i>`).join('')}</div>
      <div class="actions"><button class="btn primary big" data-action="bud-vote" data-mode="vote">Soumettre au vote</button><button class="btn big danger" data-action="bud-vote" data-mode="force" ${S.capital < M.forceCost(S) ? 'disabled' : ''}>Passer en force <span class="cost">${I('capital')}${M.forceCost(S)}</span></button></div>
      <p class="small muted">Rejeté, le budget de l’an dernier est reconduit et votre autorité en prend un coup.</p>`;
  }
  // ------------------------------------------------------------------ Sécurité sociale
  const ONDAM = [{ v: 0.015, name: 'Serré', desc: '+1,5 % : économies, hôpital sous tension' }, { v: 0.025, name: 'Au fil de l’eau', desc: '+2,5 % : les besoins suivent le vieillissement' }, { v: 0.04, name: 'Généreux', desc: '+4 % : recrutements, mais déficit accru' }];
  function ssCards(acc) {
    return `<div class="ss-grid">${acc.map(c => { const prev = c.hist.length >= 4 ? c.hist[c.hist.length - 4] : null; return `<div class="ss-card ${c.bal < c.alert ? 'alert' : ''}"><small>${esc(c.name)}</small><b class="num ${toneOf(c.bal)}">${sign(c.bal, md)}</b>
      <span class="small muted">${nf0.format(c.rev)} de recettes · ${nf0.format(c.spend)} de dépenses</span>${prev != null ? `<span class="small ${toneOf(c.bal - prev)}">${Math.abs(c.bal - prev) < 0.5 ? 'stable sur un an' : sign(c.bal - prev, md) + ' en un an'}</span>` : ''}</div>`; }).join('')}</div>`;
  }
  function ssPanel() {
    const acc = M.ssAccounts(S);
    return `<section class="panel"><div class="panel-head"><h3>Sécurité sociale</h3><p>Les caisses de retraite, de santé et de chômage ont leurs propres comptes, financés par les cotisations. Leurs déficits s’accumulent en dette sociale, que la loi oblige à rembourser.</p></div>
      ${ssCards(acc)}
      <div class="ss-foot small"><span>Dette sociale : <b>${nf0.format(S.ssDebt || 0)} Md€</b>${(S.ssDebt || 0) > 200 ? ` <span class="warn">— au-delà de 230 Md€, la CRDS augmente d’office</span>` : ''}</span><span>CRDS : <b>${nf1.format(0.5 + (S.crds || 0))} %</b> des revenus</span><span>Dépenses de santé : <b>${pct(S.ssF || 1)}</b> de la pente normale</span></div>
      <p class="small muted">Une caisse durablement dans le rouge déclenche une alerte qu’il faudra trancher : cotisations, prestations ou dette.</p></section>`;
  }
  function ssLawModal() {
    const L = S.ssLaw, o = ui.ondam ?? 0.025, sup = M.ssSupport(S, o);
    return `<div class="paper-top"><span class="kicker">Loi de financement de la Sécurité sociale ${L.year}</span></div>
      <h2>Les comptes sociaux de l’an prochain</h2>
      <p class="small muted">Votée chaque année à côté du budget de l’État. Vous fixez la progression des dépenses de santé : l’hôpital vit de cette enveloppe.</p>
      ${ssCards(M.ssAccounts(S))}
      <div class="label">Objectif de dépenses de santé</div>
      <div class="ss-opts">${ONDAM.map(x => { const pv = M.ssPreview(S, x.v), on = Math.abs(x.v - o) < 1e-6; const g = Object.entries(pv.grp).filter(([, v]) => Math.abs(v) > 0.001); return `<button class="ss-opt ${on ? 'on' : ''}" data-action="ondam" data-id="${x.v}">
        <span class="ss-oh"><b>${esc(x.name)}</b><small>${esc(x.desc)}</small></span>
        <span class="kv"><span>Dépenses de santé</span><b class="${pv.money > 0.05 ? 'bad' : pv.money < -0.05 ? 'good' : ''}">${Math.abs(pv.money) < 0.05 ? 'inchangées' : (pv.money > 0 ? '+' : '−') + mdf(Math.abs(pv.money)) + '/an'}</b></span>
        <span class="kv"><span>Moyens de l’hôpital</span><b class="${pv.hop > 0.001 ? 'good' : pv.hop < -0.001 ? 'bad' : ''}">${Math.abs(pv.hop) < 0.001 ? 'au même niveau' : (pv.hop > 0 ? '+' : '−') + nf1.format(Math.abs(pv.hop) * 100) + ' %'}</b></span>
        <span class="kv"><span>Opinion</span><b class="${g.length && g[0][1] > 0 ? 'good' : g.length ? 'bad' : ''}">${g.length ? g.map(([k, v]) => `${esc(M.GRP[k].name)} ${v > 0 ? '+' : '−'}${nf1.format(Math.abs(v) * 100)}`).join(', ') : 'neutre'}</b></span>
        <span class="kv"><span>Chances d’adoption</span><b class="${pv.prob > 0.6 ? 'good' : pv.prob > 0.35 ? 'warn' : 'bad'}">${pct(pv.prob)}</b></span></button>`; }).join('')}</div>
      <div class="actions"><button class="btn primary big" data-action="ss-vote" data-mode="vote">Soumettre au vote</button><button class="btn big danger" data-action="ss-vote" data-mode="force" ${S.capital < M.forceCost(S) ? 'disabled' : ''}>Passer en force <span class="cost">${I('capital')}${M.forceCost(S)}</span></button></div>
      <div class="ss-buttons"><p class="small"><b>Soumettre au vote</b> : ${pct(sup.prob)} de chances. Si elle est rejetée, les dépenses suivent leur pente habituelle et vous perdez 2 de capital.</p>
      <p class="small"><b>Passer en force</b> : adoptée à coup sûr, contre ${M.forceCost(S)} de capital et un peu de loyauté de votre majorité.</p></div>`;
  }
  function macroPanel() {
    const m = S.macro, h = S.history;
    const cyc = m.cycle > 0.15 ? 'Croissance mondiale soutenue' : m.cycle < -0.15 ? 'Ralentissement mondial' : 'Conjoncture mondiale moyenne';
    return `<div class="cols">
      <section class="panel"><div class="panel-head"><h3>Conjoncture et marchés</h3><p>Ce que vous ne contrôlez pas, et qui pèse sur tout le reste.</p></div>
        <div class="macro-grid">
          <div><span class="label">Économie mondiale</span><b class="${m.cycle > 0.1 ? 'good' : m.cycle < -0.1 ? 'bad' : ''}">${cyc}</b><small>${m.gap < -0.1 ? 'Économie en sous-régime : une relance serait efficace.' : m.gap > 0.1 ? 'Économie en surchauffe : relancer créera surtout de l’inflation.' : 'Économie proche de son potentiel.'}</small></div>
          <div><span class="label">Inflation</span><b class="${m.infl > 0.04 ? 'bad' : m.infl < 0.01 ? 'warn' : 'good'}">${nf1.format(m.infl * 100)} %</b><small>Cible de la banque centrale : 2 %. L’inflation grignote le pouvoir d’achat mais allège la dette.</small></div>
          <div><span class="label">Taux de la banque centrale</span><b>${nf1.format(m.cb * 100)} %</b><small>Indépendante : elle monte ses taux si l’économie chauffe, ce qui freine la croissance.</small></div>
          <div><span class="label">Note souveraine</span><b class="${m.rating >= 4 ? 'bad' : m.rating <= 1 ? 'good' : ''}">${D.RATINGS[m.rating]}</b><span class="rating-scale">${D.RATINGS.map((r, k) => `<i class="${k === m.rating ? 'on' : ''} ${k >= 4 ? 'danger' : ''}">${r}</i>`).join('')}</span><small>Revue chaque année. À BB, les marchés peuvent fermer la porte et imposer un plan d’urgence.</small></div>
        </div>
      </section>
      ${housingPanel()}
      <section class="panel"><div class="panel-head"><h3>Prix et taux</h3></div>
        ${iChart([{ label: 'Inflation', color: 'var(--c-social)', values: h.map(x => x.infl ?? 0.02) }, { label: 'Taux banque centrale', color: 'var(--c-economie)', values: h.map(x => x.cb ?? 0.02) }, { label: 'Taux d’emprunt de l’État', color: 'var(--c-fiscalite)', values: h.map(x => x.eff ?? 0.03) }], { min: 0, max: 0.1, ticks: [0, 0.025, 0.05, 0.075, 0.1], fmt: v => nf1.format(v * 100) + '%', tipFmt: v => nf1.format(v * 100) + ' %', h: 200 })}
        <div class="legend"><span><i style="background:var(--c-social)"></i>Inflation</span><span><i style="background:var(--c-economie)"></i>Banque centrale</span><span><i style="background:var(--c-fiscalite)"></i>Emprunt de l’État</span></div>
      </section>
    </div>`;
  }

  // ------------------------------------------------------------------ vue : budget
  const PALETTE = ['#1D3DCC', '#3D8BD9', '#2FA36B', '#E5A53A', '#D94A64', '#7B5BD6', '#2BB3B1', '#9AA3B2'];
  let fcCache = null;
  function budgetForecast() {
    if (!fcCache || fcCache.turn !== S.turn || fcCache.bills !== S.bills.length || fcCache.seed !== S.rngState) fcCache = { turn: S.turn, bills: S.bills.length, seed: S.rngState, data: M.forecast(S, 8) };
    return fcCache.data;
  }
  function lineCat(id) {
    const k = id.replace(/^_(lev|rebuild|eu|cm)_/, '');
    if (M.POL[k]) return M.POL[k].cat;
    return { _interets: 'dette', _base: 'etat', _autres: 'autres', _accueil: 'social', _projets: 'economie', _surcout: 'economie', _elec: 'autres', _mutation: 'autres', _immig: 'autres' }[id] || 'autres';
  }
  // ------------------------------------------------------------------ vue : budget, organisée autour d'une question : pourquoi ce solde ?
  const BUD_COL = { fiscalite: 'var(--c-fiscalite)', economie: 'var(--c-economie)', social: 'var(--c-social)', services: 'var(--c-services)', securite: 'var(--c-securite)', ecologie: 'var(--c-ecologie)', institutions: 'var(--c-institutions)', dette: 'var(--bud-dette)', etat: 'var(--bud-etat)', autres: 'var(--bud-autres)' };
  function budgetHero(fin) {
    const h = S.history, yAgo = h.length > 4 ? h[h.length - 5] : null, h0 = h[0];
    const pctB = fin.balance / S.gdp, rule = -0.03;
    const dx = yAgo ? M.deficitExplain(S, 4) : null;
    const main = dx ? [...dx.parts].filter(p => !/^Croissance/.test(p.label)).sort((a, b) => Math.abs(b.value) - Math.abs(a.value))[0] : null;
    const verdict = !dx ? 'La comparaison sur un an sera disponible au bout de quatre trimestres.'
      : Math.abs(dx.delta) < 2 ? 'Le solde est stable sur un an.'
        : `En un an, le déficit s’est ${dx.delta < 0 ? 'creusé' : 'réduit'} de ${md(Math.abs(dx.delta))}${main && Math.abs(main.value) > 2 ? `, d’abord ${main.value < 0 ? 'à cause de' : 'grâce à'} : ${main.label.charAt(0).toLowerCase() + main.label.slice(1)} (${sign(main.value, md)})` : ''}.`;
    const per100 = fin.spending > 0 ? Math.round(fin.revenue / fin.spending * 100) : 100;
    const sc = Math.max(0.08, Math.abs(pctB) * 1.25), X = v => (Math.min(1, Math.abs(v) / sc) * 100).toFixed(1);
    return `<section class="panel bud-hero">
      <div class="bh-main"><span class="label">Solde public</span><b class="${fin.balance < 0 ? 'bad' : 'good'}">${sign(fin.balance, md)}<small> par an</small></b>
        <span class="bh-sub">${pctB >= 0 ? '+' : '−'}${nf1.format(Math.abs(pctB) * 100)} % du PIB${yAgo ? ` · il y a un an ${sign(yAgo.balance, md)}` : ''}${h0 && h.length > 1 ? ` · au début du mandat ${sign(h0.balance, md)}` : ''}</span>
        <p class="tr-verdict ${dx && dx.delta < -2 ? 'bad' : dx && dx.delta > 2 ? 'good' : ''}">${esc(verdict)}</p></div>
      <div class="bh-side">
        <div class="bh-rule"><div class="bh-rl"><span>Déficit</span><b class="num ${pctB < rule ? 'bad' : 'good'}">${nf1.format(Math.max(0, -pctB) * 100)} % du PIB</b></div>
          <span class="bh-track"><i class="${pctB < rule ? 'bad' : 'good'}" style="width:${X(Math.min(0, pctB))}%"></i><span class="bh-mark" style="left:${X(rule)}%"><em>3 % : règle européenne</em></span></span></div>
        <div class="bh-rule"><div class="bh-rl"><span>Dette</span><b class="num">${nf0.format(S.debt / S.gdp * 100)} % du PIB · ${md(S.debt)}</b></div>
          <span class="bh-track"><i class="debt" style="width:${Math.min(100, S.debt / S.gdp / 1.6 * 100).toFixed(1)}%"></i><span class="bh-mark" style="left:${(0.6 / 1.6 * 100).toFixed(1)}%"><em>60 %</em></span></span></div>
        <p class="small">Pour <b>100 €</b> dépensés, l’État lève <b>${per100} €</b> d’impôts et de cotisations, et emprunte <b>${Math.max(0, 100 - per100)} €</b>. Les intérêts de la dette coûtent déjà ${md((fin.lines.spending.find(l => l.id === '_interets') || { value: 0 }).value)} par an.</p>
      </div></section>`;
  }
  // recettes et dépenses côte à côte, à la même échelle : l'écart, c'est le déficit
  function budgetBars(fin) {
    const groupNames = { ...M.THEME_NAMES, dette: 'Intérêts de la dette', etat: 'Fonctionnement de l’État', autres: 'Autres dépenses' };
    const sp = {}; fin.lines.spending.forEach(l => { const c = lineCat(l.id); sp[c] = (sp[c] || 0) + l.value; });
    const spG = Object.entries(sp).map(([c, v]) => ({ c, v, name: groupNames[c] || c, col: BUD_COL[c] || 'var(--bud-autres)' })).sort((a, b) => b.v - a.v);
    const rv = [...fin.lines.revenue].sort((a, b) => b.value - a.value), top = rv.slice(0, 4), rest = rv.slice(4).reduce((a, l) => a + l.value, 0);
    const RCOL = ['var(--bud-r1)', 'var(--bud-r2)', 'var(--bud-r3)', 'var(--bud-r4)', 'var(--bud-r5)'];
    const rvG = [...top.map((l, i) => ({ v: l.value, name: l.name, col: RCOL[i] })), { v: rest, name: 'Autres recettes', col: RCOL[4] }];
    const gap = Math.max(0, fin.spending - fin.revenue), mx = Math.max(fin.spending, fin.revenue);
    const seg = (x, tot) => `<i style="width:${(x.v / mx * 100).toFixed(2)}%;background:${x.col}" title="${esc(x.name)} : ${md(x.v)} (${nf0.format(x.v / tot * 100)} %)">${x.v / mx > 0.075 ? `<span>${esc(x.name.length > 22 ? x.name.split(/[ &:,]/)[0] : x.name)}</span>` : ''}</i>`;
    return `<section class="panel"><div class="panel-head"><h3>Ce qui entre, ce qui sort</h3><p>Recettes et dépenses de l’année, à la même échelle. La partie hachurée est ce qu’il faut emprunter : le déficit.</p></div>
      <div class="bb"><div class="bb-row"><span class="bb-l"><b>Recettes</b><small class="num">${md(fin.revenue)}</small></span><span class="bb-bar">${rvG.map(x => seg(x, fin.revenue)).join('')}${gap > 0 ? `<i class="bb-gap" style="width:${(gap / mx * 100).toFixed(2)}%" title="Emprunt : ${md(gap)}"><span>Emprunt ${md(gap)}</span></i>` : ''}</span></div>
        <div class="bb-row"><span class="bb-l"><b>Dépenses</b><small class="num">${md(fin.spending)}</small></span><span class="bb-bar">${spG.map(x => seg(x, fin.spending)).join('')}</span></div></div>
      <div class="bb-leg"><div><div class="label">D’où vient l’argent</div>${rvG.map(x => `<div class="bb-li"><i style="background:${x.col}"></i><span>${esc(x.name)}</span><b class="num">${md(x.v)}</b></div>`).join('')}${gap > 0 ? `<div class="bb-li"><i class="bb-gap"></i><span>Emprunt (déficit)</span><b class="num bad">${md(gap)}</b></div>` : ''}</div>
        <div><div class="label">Où il va</div>${spG.map(x => `<div class="bb-li"><i style="background:${x.col}"></i><span>${esc(x.name)}</span><b class="num">${md(x.v)}</b></div>`).join('')}</div></div></section>`;
  }
  // de l'ancien solde au solde d'aujourd'hui : chaque cause, en cascade
  function budgetWhy() {
    const span = ui.budSpan || 'an', back = span === 'an' ? 4 : S.history.length - 1;
    const tabs = `<div class="seg-row sm">${[['an', 'En un an'], ['mandat', 'Depuis le début du mandat']].map(([k, l]) => `<button class="seg-b ${k === span ? 'on' : ''}" data-action="bud-span" data-id="${k}">${l}</button>`).join('')}</div>`;
    const head = `<div class="panel-head"><h3>Pourquoi le solde a bougé</h3>${tabs}</div>`;
    if (S.history.length <= back || back < 1) return `<section class="panel">${head}<p class="small muted">Disponible ${span === 'an' ? 'au bout de quatre trimestres' : 'après le premier trimestre'}.</p></section>`;
    const dx = M.deficitExplain(S, back), now = M.finances(S).balance, start = now - dx.delta;
    const HOW = { 'Vos mesures': 'Lois et réglages votés : impôts, prestations, budgets des ministères.', 'Intérêts de la dette': 'Plus de dette et des taux plus hauts : la charge grimpe toute seule.', 'Chômage et vieillissement': 'Plus de chômeurs et de retraités : les dépenses sociales suivent.', 'Autres': 'Évolution des recettes au-delà de la croissance, grands projets, Union européenne.' };
    let cum = start; const steps = dx.parts.slice().sort((a, b) => b.value - a.value).map(p => { const a = cum; cum += p.value; return { ...p, a, b: cum }; });
    const vals = [start, now, 0, ...steps.flatMap(s => [s.a, s.b])], lo = Math.min(...vals), hi = Math.max(...vals), sp = Math.max(1, hi - lo), X = v => ((v - lo) / sp * 100).toFixed(2);
    const bar = (a, b, cls) => `<span class="wf-track"><span class="wf-zero" style="left:${X(0)}%"></span><i class="${cls}" style="left:${X(Math.min(a, b))}%;width:${Math.max(0.6, Math.abs(b - a) / sp * 100).toFixed(2)}%"></i></span>`;
    return `<section class="panel">${head}
      <div class="wf">
        <div class="wf-row total"><span class="wf-l">Solde ${span === 'an' ? 'il y a un an' : 'au début du mandat'}</span>${bar(0, start, 'tot')}<b class="num">${sign(start, md)}</b><span></span></div>
        ${steps.map(s => `<div class="wf-row"><span class="wf-l">${esc(s.label)}${HOW[s.label] ? `<small>${esc(HOW[s.label])}</small>` : ''}</span>${bar(s.a, s.b, s.value >= 0 ? 'up' : 'down')}<b class="num ${toneOf(s.value)}">${sign(s.value, md)}</b><span></span></div>`).join('')}
        <div class="wf-row total"><span class="wf-l">Solde aujourd’hui</span>${bar(0, now, 'tot')}<b class="num ${toneOf(now)}">${sign(now, md)}</b><span></span></div>
      </div>
      <p class="small muted">La croissance et l’inflation gonflent à la fois les recettes et les dépenses ; leur effet net est isolé sur la première ligne. Le détail de vos mesures est juste en dessous.</p></section>`;
  }
  // ------------------------------------------------------------------ H4 · fiscalité internationale
  function fiPanel() {
    const F = M.fiStats(S), mx = Math.max(F.rate, ...F.nbs.map(n => n.r), 0.3);
    const bar = (name, r, cls) => `<div class="fi-r ${cls || ''}"><span>${esc(name)}</span><span class="fi-t"><i style="width:${(r / mx * 100).toFixed(1)}%"></i></span><b class="num">${nf1.format(r * 100)} %</b></div>`;
    const usW = F.irr > 0.6 ? 'furieux' : F.irr > 0.25 ? 'mécontent' : F.irr > 0.02 ? 'agacé' : 'indifférent';
    return `<section class="panel fi"><div class="panel-head"><h3>Fiscalité internationale</h3><p>Les multinationales déclarent leurs bénéfices là où l’impôt est bas. Plus votre taux s’écarte de celui des voisins et des paradis fiscaux, plus la base fond. L’impôt minimum mondial de 15 % limite la fuite, mais Washington en a exempté ses groupes.</p></div>
      <div class="fi-grid">
        <div><div class="label">Impôt sur les sociétés : vous, vos voisins, les paradis</div>
          ${bar('Vous', F.rate, 'me')}${F.nbs.map(n => bar(n.name, n.r)).join('')}<div class="fi-sep"></div>${F.havens.map(h => bar(h.name, h.r, 'hav')).join('')}
          <p class="small muted">Taux effectif payé par les grands groupes. Avec l’impôt minimum appliqué à tous, aucun ne descend sous 15 %.</p></div>
        <div class="fi-side">
          <div class="facts"><div><span class="label">Bénéfices déclarés ailleurs</span><b class="${F.share > F.share0 + 0.005 ? 'bad' : F.share < F.share0 - 0.005 ? 'good' : ''}">${nf0.format(F.share * 100)} %</b><small>${nf0.format(F.share0 * 100)} % au début du mandat</small></div>
            <div><span class="label">Impôt perdu</span><b class="bad">${mdf(F.lost)}</b><small>par an · l’impôt encaissé : ${mdf(F.is)}</small></div></div>
          ${lawLever('taxe_numerique', `Rapporte ${mdf(F.money.dst)} par an. Washington y voit une attaque contre ses entreprises.`)}
          ${sl('Lutte contre l’optimisation fiscale', F.anti, { k: 'fi', f: 'anti', fmt: 'pct', min: 0, max: 1, step: 0.1, ends: ['moyens actuels', 'contrôles massifs'], hint: `Divise jusqu’à par deux la fuite des bénéfices · coût ${F.money.anti > 0.05 ? mdf(F.money.anti) + '/an' : 'nul'}` })}
          <label class="fi-tg"><input type="checkbox" data-action="fi-us" ${F.us ? 'checked' : ''}><span><b>Appliquer l’impôt minimum aux groupes américains</b><small>Malgré l’exemption négociée par Washington : ${mdf(1.6 * S.gdp / 2600)} de plus par an, mais une vraie irritation américaine.</small></span></label>
          <div class="fi-us ${F.irr > 0.25 ? 'bad' : F.irr > 0.02 ? 'warn' : ''}">${I('globe')}<span>Washington est <b>${usW}</b>${F.usEsc != null ? ` · escalade au cran ${F.usEsc}` : ''}. Au-delà, il prépare des surtaxes sur votre luxe, vos vins et vos avions. <button class="link" data-action="open-actor" data-id="usa">Voir la relation</button></span></div>
        </div></div></section>`;
  }
  // ------------------------------------------------------------------ H5 · patrimoine et héritage
  function patPanel() {
    const P = M.patStats(S), H = P.h, k = v => v >= 1000 ? nf1.format(v / 1000) + ' M€' : nf0.format(v) + ' 000 €';
    const ch = H.length > 1 ? lineChart([{ values: H.map(x => x.top * 100), color: 'var(--bad)', w: 2.4 }, { values: H.map(x => x.y * 100), color: 'var(--good)', w: 2.4 }], { min: 0, max: 80, ticks: [0, 20, 40, 60, 80], h: 120, fmt: v => v + ' %' }) : '<p class="small muted">Les courbes apparaîtront au prochain trimestre.</p>';
    return `<section class="panel pat"><div class="panel-head"><h3>Patrimoine et héritage</h3><p>Le patrimoine est bien plus inégal que les revenus, et il se transmet. Les prix de l’immobilier enrichissent ceux qui possèdent déjà et ferment la porte aux jeunes. Les héritages pèsent de plus en plus avec le vieillissement.</p></div>
      <div class="facts"><div><span class="label">Détenu par les 10 % les plus riches</span><b class="${P.top > P.top0 + 0.005 ? 'bad' : P.top < P.top0 - 0.005 ? 'good' : ''}">${nf0.format(P.top * 100)} %</b><small>${nf0.format(P.top0 * 100)} % au début · vers ${nf0.format(P.tTop * 100)} %</small></div>
        <div><span class="label">Propriétaires chez les moins de 35 ans</span><b class="${P.ownY < P.ownY0 - 0.005 ? 'bad' : P.ownY > P.ownY0 + 0.005 ? 'good' : ''}">${nf0.format(P.ownY * 100)} %</b><small>${nf0.format(P.ownY0 * 100)} % au début · vers ${nf0.format(P.tY * 100)} %</small></div>
        <div><span class="label">Écart entre générations</span><b>× ${nf1.format(P.gap)}</b><small>patrimoine des plus de 60 ans / moins de 35 ans</small></div>
        <div><span class="label">Héritages et donations</span><b>${mdf(P.flow)}</b><small>par an · ${nf1.format(P.eff * 100)} % prélevés (${mdf(P.taxed)})</small></div></div>
      <div class="cols even"><div>${ch}<div class="legend"><span><i style="background:var(--bad)"></i>Part des 10 % les plus riches</span><span><i style="background:var(--good)"></i>Jeunes propriétaires</span></div>
        <div class="label">Ce qui fait bouger les choses</div><div class="why">${P.parts.length ? P.parts.map(p => `<div class="why-row"><span class="why-l">${esc(p.label)}</span><span class="num small ${toneOf(-p.top)}">${Math.abs(p.top) > 1e-4 ? (p.top > 0 ? '+' : '−') + nf1.format(Math.abs(p.top) * 100) + ' pt de concentration' : ''}</span><span class="num small ${toneOf(p.y)}">${Math.abs(p.y) > 1e-4 ? (p.y > 0 ? '+' : '−') + nf1.format(Math.abs(p.y) * 100) + ' pt de jeunes propriétaires' : ''}</span></div>`).join('') : '<p class="small muted">Rien n’a encore bougé.</p>'}</div></div>
        <div>${lawLever('abattement')}${lawLever('donation_jeunes')}
          <p class="small">${P.money > 0.05 ? `Manque à gagner : <b class="bad">${mdf(P.money)}/an</b> par rapport au début. ` : P.money < -0.05 ? `Recettes en plus : <b class="good">${mdf(-P.money)}/an</b>. ` : ''}Taux maximal sur les successions : <b>${nf0.format(P.succ)} %</b>, <button class="link" data-action="open-policy" data-id="impot_fortune">à changer par la loi</button> avec l’impôt sur la fortune. Revenus du capital : <button class="link" data-action="open-policy" data-id="impot_revenu">impôt sur le revenu</button>.</p></div></div></section>`;
  }
  // ------------------------------------------------------------------ H6 · négociations commerciales
  function egSheet() {
    const E = M.egStats(S), R = E.R, sg = (v, d = 1) => (v >= 0 ? '+' : '−') + nf1.format(Math.abs(v)) + ' %';
    const who = [['agri', 'Agriculteurs', 'agriculture'], ['indus', 'Industriels de l’agroalimentaire', 'industrie'], ['dist', 'Grande distribution', 'entreprises'], ['conso', 'Consommateurs', 'pouvoir_achat']];
    return `<div class="sheet-head"><span class="sheet-icon">${I('agriculture')}</span><div><div class="label">${E.open ? 'À signer avant le 1er mars' : 'Négociations commerciales annuelles'}</div><h2>Le prix des courses</h2><p class="small muted">Chaque hiver, les distributeurs, les industriels et les agriculteurs négocient les prix de l’année. Vous fixez les règles : un prix plancher qui protège le revenu paysan, un encadrement des marges des distributeurs, une limite aux promotions. Chaque curseur fait un gagnant et un perdant.</p></div></div>
      ${E.open ? '' : `<div class="nuance">${I('info')}<span>${E.last ? `Dernier accord ${esc(M.quarterLabel(E.last.turn - 1))} : revenu agricole ${sg(E.last.farm)}, prix des courses ${sg(E.last.food)} sur l’année.` : 'Pas encore de négociation.'} La prochaine s’ouvre au premier trimestre. Vos réglages s’appliqueront alors.</span></div>`}
      ${sl('Prix plancher garanti aux agriculteurs', E.set.plancher, { k: 'eg', f: 'plancher', fmt: 'eg', min: 0, max: 1, step: 0.1, ends: ['marché libre', 'coût de production couvert'] })}
      ${sl('Encadrement des marges de la distribution', E.set.marges, { k: 'eg', f: 'marges', fmt: 'eg', min: 0, max: 1, step: 0.1, ends: ['libres', 'strict'] })}
      ${sl('Limite aux promotions', E.set.promo, { k: 'eg', f: 'promo', fmt: 'eg', min: 0, max: 1, step: 0.1, ends: ['promos à volonté', 'très encadrées'] })}
      <div class="facts"><div><span class="label">Revenu des agriculteurs</span><b class="${toneOf(R.farm)}">${sg(R.farm)}</b><small>sur l’année</small></div><div><span class="label">Prix des courses</span><b class="${R.food > 1.5 ? 'bad' : R.food < 0.5 ? 'good' : ''}">${sg(R.food)}</b><small>sur l’année · ${R.food > 0.4 ? '+' : ''}${nf2(0.15 * (R.food - 0.4))} pt d’inflation</small></div><div><span class="label">Marges des industriels</span><b class="${toneOf(R.pme)}">${sg(R.pme)}</b><small>petites et moyennes entreprises</small></div></div>
      <div class="eg-who">${who.map(([id, n]) => { const v = R.sat[id]; return `<div class="eg-w"><span>${esc(n)}</span><span class="eg-b"><i class="${v > 0.6 ? 'good' : v < 0.4 ? 'bad' : 'mid'}" style="width:${(v * 100).toFixed(0)}%"></i></span><b class="num">${v > 0.6 ? 'satisfaits' : v < 0.4 ? 'furieux' : 'mitigés'}</b></div>`; }).join('')}</div>
      ${R.risk.agri > 0.3 ? `<div class="nuance on">${I('alert')}<span><b>Colère agricole</b> : les agriculteurs s’estiment floués. Risque de blocages des routes et des centrales d’achat.</span></div>` : ''}
      ${R.risk.dist > 0.5 ? `<div class="nuance on">${I('alert')}<span><b>Les distributeurs ripostent</b> : ils répercuteront sur les étiquettes (+1 % sur les courses) et déréférenceront des produits.</span></div>` : ''}
      ${E.h.length ? `<div class="label">Les années précédentes</div><div class="eg-h">${E.h.map(h => `<span><small>${esc(M.quarterLabel(h.t - 1).replace(/^T\d /, ''))}</small><b class="${toneOf(h.farm)}">agri ${sg(h.farm)}</b><b>courses ${sg(h.food)}</b></span>`).join('')}</div>` : ''}`;
  }
  // ------------------------------------------------------------------ H8 · talents
  function entTalents() {
    const T = M.talStats(S);
    const card = t => { const r = t.st / t.st0 - 1, h = t.hist;
      return `<section class="panel tal-c"><div class="panel-head"><h3>${esc(t.name)}</h3><span class="pill ${t.net > 0.002 ? 'good' : t.net < -0.002 ? 'bad' : ''}">${t.net > 0.002 ? 'le pays attire' : t.net < -0.002 ? 'le pays fait fuir' : 'autant d’arrivées que de départs'}</span></div>
        <div class="facts"><div><span class="label">Dans le pays</span><b>${nf0.format(Math.round(t.st) * 1000)}</b><small class="${toneOf(r)}">${Math.abs(r) < 0.001 ? 'comme au début' : (r > 0 ? '+' : '−') + nf1.format(Math.abs(r) * 100) + ' % depuis le début'}</small></div><div><span class="label">Solde par an</span><b class="${toneOf(t.flow)}">${t.flow >= 0 ? '+' : '−'}${nf0.format(Math.round(Math.abs(t.flow) * 1000))}</b><small>${t.net >= 0 ? '+' : '−'}${nf1.format(Math.abs(t.net) * 100)} % par an</small></div></div>
        ${h.length > 1 ? (() => { const sc = niceScale(h.map(v => v * 100).concat([100])); return lineChart([{ values: h.map(v => v * 100), color: 'var(--accent)', area: true }], { min: sc.min, max: sc.max, ticks: sc.ticks, ref: 100, h: 90, fmt: v => nf0.format(v) }); })() : ''}
        <div class="label">Ce qui les attire ou les fait partir</div><div class="why">${t.parts.map(p => `<div class="why-row"><span class="why-l">${esc(p.label)}</span><b class="num ${toneOf(p.value)}">${p.value >= 0 ? '+' : '−'}${nf1.format(Math.abs(p.value) * 100)} %/an</b></div>`).join('') || '<p class="small muted">Rien ne bouge.</p>'}</div>
        <p class="small muted">Ils nourrissent ${t.id === 'chercheurs' ? 'l’innovation, les biotechnologies et le spatial' : t.id === 'medecins' ? 'la santé et l’accès aux soins' : 'le numérique, la cybersécurité, la robotique et la compétitivité'}.</p></section>`; };
    return `${T.us ? `<div class="nuance on">${I('globe')}<span><b>Des chercheurs américains cherchent un pays</b> jusqu’à ${esc(M.quarterLabel(T.us.until))} : Washington a sabré ses budgets scientifiques. Un programme d’accueil rapporte deux fois et demie plus pendant cette fenêtre.</span></div>` : ''}
      <section class="panel"><div class="panel-head"><h3>Les talents qui partent ou arrivent</h3><p>Chercheurs, médecins et ingénieurs comparent les pays : salaires et moyens, impôts, universités, accueil des étrangers. Un départ ne se voit pas tout de suite, mais il manque pendant des années.</p></div>
        <div class="cols even">${sl('Programme d’accueil de chercheurs', T.prog, { k: 'tal', f: 'prog', fmt: 'mdl', min: 0, max: 3, step: 0.25, ends: ['aucun', '3 Md€/an'], hint: 'Chaires, laboratoires, salaires alignés sur l’étranger pour les meilleurs.' })}${sl('Formation et installation des médecins', T.med, { k: 'tal', f: 'med', fmt: 'mdl', min: 0, max: 2, step: 0.25, ends: ['aucun', '2 Md€/an'], hint: 'Plus de places en faculté, bourses contre installation dans les déserts médicaux.' })}</div>
        <p class="small">Autres leviers : <button class="link" data-action="open-policy" data-id="recherche">recherche publique</button>, <button class="link" data-action="open-policy" data-id="universites">universités</button>, <button class="link" data-action="open-policy" data-id="hopital">hôpital</button>, <button class="link" data-action="open-policy" data-id="immig_selection">immigration choisie</button>, <button class="link" data-action="open-policy" data-id="impot_revenu">impôt sur le revenu</button>.</p></section>
      <div class="tal-grid">${T.list.map(card).join('')}</div>`;
  }
  // ------------------------------------------------------------------ H12 · la mer
  function viewMer() {
    const R = M.merStats(S), H = R.h, fondsW = ['interdite', 'exploration autorisée', 'exploitation autorisée'][R.fonds];
    const comp = [['Zone économique', Math.min(1, Math.log10(1 + R.zee * 10) / 2), `${nf1.format(R.zee)} million${R.zee >= 2 ? 's' : ''} de km²`], ['Marine nationale', Math.min(1, R.ships / 25), `${nf0.format(R.ships)} grands bâtiments`], ['Éolien en mer', Math.min(1, R.off / 20), `${nf1.format(R.off)} GW installés`], ['Santé des stocks de poissons', R.stock, `${nf0.format(R.stock * 100)} / 100`], ['Routes maritimes', R.red ? (R.escort ? 0.8 : 0.2) : 0.5, R.red ? (R.escort ? 'vous escortez en mer Rouge' : 'mer Rouge fermée') : 'routes ouvertes']];
    return `<section class="panel mer-hero"><div class="panel-head"><h3>La mer</h3><p>Ports principaux : ${esc(R.ports)}.</p></div>
      <div class="mer-top"><div class="mer-score"><small>Puissance maritime</small><b>${nf0.format(R.score * 100)}</b><em>/100</em></div>
        <div class="mer-comp">${comp.map(([n, v, t]) => `<div class="mer-c"><span>${esc(n)}</span><span class="mer-b"><i style="width:${(v * 100).toFixed(0)}%"></i></span><small>${esc(t)}</small></div>`).join('')}</div></div>
      ${R.red ? `<div class="nuance on">${I('alert')}<span><b>Mer Rouge fermée</b> jusqu’à ${esc(M.quarterLabel(R.red.until))} environ : fret plus cher (+${nf2(R.infl * 100)} pt d’inflation), exportations ralenties. ${R.escort ? 'Vos frégates escortent les convois : la crise se résorbe plus vite, votre influence grandit.' : 'Rejoindre l’escorte européenne coûte 0,8 Md€ par an et écourte la crise.'} <button class="btn sm ${R.escort ? '' : 'primary'}" data-action="mer-escort" data-id="${R.escort ? 0 : 1}">${R.escort ? 'Rappeler les frégates' : 'Envoyer des frégates'}</button></span></div>` : ''}</section>
      <div class="cols even">
        <section class="panel"><div class="panel-head"><h3>Pêche</h3><p>Les quotas se fixent chaque décembre à Bruxelles, selon l’état des stocks. Protéger des zones fait souffrir les pêcheurs à court terme, puis remplit les filets.</p></div>
          <div class="facts"><div><span class="label">Quotas de vos pêcheurs</span><b class="${toneOf(R.quota - 1)}">${nf0.format(R.quota * 100)} %</b><small>de la référence</small></div><div><span class="label">Pêcheurs</span><b>${nf0.format(R.fish * 1000)}</b><small>${nf0.format(R.fleet)} navires</small></div><div><span class="label">Stocks</span><b class="${R.stock < 0.6 ? 'bad' : R.stock > 0.75 ? 'good' : ''}">${nf0.format(R.stock * 100)}/100</b><small>${R.stock < 0.6 ? 'surexploités' : 'tiennent'}</small></div></div>
          ${H.length > 1 ? lineChart([{ values: H.map(h => h.q * 100), color: 'var(--accent)', w: 2.2 }, { values: H.map(h => h.st * 100), color: 'var(--good)', w: 2.2 }], { min: 30, max: 140, ticks: [50, 75, 100, 125], h: 100, fmt: v => v }) + '<div class="legend"><span><i style="background:var(--accent)"></i>Quotas</span><span><i style="background:var(--good)"></i>Stocks</span></div>' : ''}
          ${sl('Modernisation de la flotte', R.peche, { k: 'mer', f: 'peche', fmt: 'mdl', min: 0, max: 1.5, step: 0.25, ends: ['aucune', '1,5 Md€/an'], hint: 'Revenus des pêcheurs en hausse, mais pêcher plus vide les stocks.' })}
          ${sl('Aires marines protégées', R.ampS, { k: 'mer', f: 'ampS', fmt: 'pct', min: 0, max: 0.6, step: 0.05, ends: ['aucune', '60 % des eaux'], hint: `${nf0.format(R.amp * 100)} % aujourd’hui. Les écologistes applaudissent, les pêcheurs grincent.` })}</section>
        <section class="panel"><div class="panel-head"><h3>Marine et grands fonds</h3><p>Une marine forte protège vos routes et votre zone économique, et pèse dans le classement des puissances. Les grands fonds recèlent nickel, cobalt et terres rares, au prix d’écosystèmes inconnus.</p></div>
          ${sl('Renforcer la marine', R.navyX, { k: 'mer', f: 'navyX', fmt: 'mdl', min: 0, max: 4, step: 0.5, ends: ['budget actuel', '4 Md€/an'], hint: `${nf0.format(R.ships)} grands bâtiments. Un navire se construit en plusieurs années : l’effet est lent.` })}
          ${sl('Exploitation des grands fonds marins', R.fonds, { k: 'mer', f: 'fonds', fmt: 'fonds', min: 0, max: 2, step: 1, ends: ['interdite', 'exploitation'], hint: R.zee < 0.5 ? 'Votre zone économique est petite : peu à gagner.' : 'Métaux critiques et redevances, mais l’environnement et les écologistes en paient le prix.' })}
          <p class="small">Effet sur votre puissance : armée ${R.power.military >= 0 ? '+' : '−'}${nf1.format(Math.abs(R.power.military) * 100)} pt, influence +${nf1.format(R.power.influence * 100)} pt, matières critiques +${nf1.format(R.power.critical * 100)} pt. Éolien en mer : <button class="link" data-action="en-open">électricité et centrales</button>.</p>
          ${R.money > 0.05 ? `<p class="small muted">Coût total : ${mdf(R.money)} par an.</p>` : R.money < -0.05 ? `<p class="small muted">Redevances nettes : ${mdf(-R.money)} par an.</p>` : ''}</section></div>`;
  }
  // ------------------------------------------------------------------ la toile des causes : mesures → chiffres → électeurs
  let webAdj = {};
  function viewToile() {
    const W = M.web(S), N = Object.fromEntries(W.nodes.map(n => [n.key, n])), cats = D.CATEGORIES;
    const live = ui.webLive, sel = ui.webSel && N[ui.webSel] ? ui.webSel : null;
    const X = { pol: 300, ind: 760, sit: 960, grp: 1200 }, ROW = 15.5, TOP = 36;
    // colonne des mesures, rangées par domaine, les dossiers en tête de leur domaine
    let y = TOP; const heads = [];
    cats.forEach(c => { heads.push({ c, y: y + 4 }); y += ROW * 1.4;
      W.nodes.filter(n => n.type === 'dos' && n.cat === c.id).concat(W.nodes.filter(n => n.type === 'pol' && n.cat === c.id)).forEach(n => { n.x = X.pol; n.y = y; y += ROW; }); y += ROW * 0.5; });
    const H = Math.max(y + 20, 900);
    // les chiffres : taille selon l'importance, les plus reliés au centre
    const inds = W.nodes.filter(n => n.type === 'ind'), mx = Math.max(...inds.map(n => n.imp || 0));
    inds.forEach(n => { n.r = 6 + 17 * Math.sqrt((n.imp || 0) / mx); });
    const ord = inds.slice().sort((a, b) => (b.imp || 0) - (a.imp || 0)), seq = []; ord.forEach((n, i) => { if (i % 2) seq.push(n); else seq.unshift(n); });
    const tot = seq.reduce((a, n) => a + 2 * n.r, 0), gap = Math.max(6, (H - TOP - 20 - tot) / (seq.length - 1)); let yy = TOP;
    seq.forEach(n => { n.x = X.ind; n.y = yy + n.r; yy += 2 * n.r + gap; });
    // les situations, à hauteur du chiffre qui les déclenche
    const used = {}; W.nodes.filter(n => n.type === 'sit').forEach(n => { const w = N['ind:' + n.watch]; const k = n.watch || '_'; used[k] = (used[k] || 0) + 1; n.x = X.sit + (used[k] - 1) * 14; n.y = (w ? w.y : H - 30) + (used[k] - 1) * 13 - 6; });
    // les groupes, taille selon leur poids dans l'électorat
    const grps = W.nodes.filter(n => n.type === 'grp'), gy = (H - TOP) / grps.length;
    grps.slice().sort((a, b) => b.vote - a.vote).forEach((n, i) => { n.x = X.grp; n.y = TOP + gy * (i + 0.5); n.r = 7 + 22 * Math.sqrt(n.size || 0.1); });
    // les liens
    const rOf = n => n.type === 'ind' ? n.r : n.type === 'grp' ? n.r : n.type === 'sit' ? 6 : 4;
    const path = e => { const a = N[e.a], b = N[e.b];
      if (a.type === 'ind' && b.type === 'ind') { const x0 = a.x + a.r, x1 = b.x + b.r, k = 30 + 0.22 * Math.abs(b.y - a.y); return `M${x0},${a.y} C${x0 + k},${a.y} ${x1 + k},${b.y} ${x1},${b.y}`; }
      const x0 = a.x + rOf(a), x1 = b.x - rOf(b), back = x1 < x0; if (back) { const k = 40 + 0.15 * Math.abs(b.y - a.y); return `M${a.x - rOf(a)},${a.y} C${a.x - rOf(a) - k},${a.y} ${b.x + rOf(b) + k},${b.y} ${b.x + rOf(b)},${b.y}`; }
      const mxp = (x0 + x1) / 2; return `M${x0},${a.y} C${mxp},${a.y} ${mxp},${b.y} ${x1},${b.y}`; };
    webAdj = {}; W.edges.forEach(e => { (webAdj[e.a] = webAdj[e.a] || new Set()).add(e.b); (webAdj[e.b] = webAdj[e.b] || new Set()).add(e.a); });
    const isLive = e => Math.abs(e.v) > 0.004;
    const edges = W.edges.filter(e => !live || isLive(e)).map((e, i) => `<path class="we ${e.w > 0 ? 'p' : 'n'} ${isLive(e) ? 'lv' : ''} ${e.ramp != null && e.ramp < 0.97 && isLive(e) ? 'rp' : ''}" data-a="${e.a}" data-b="${e.b}" d="${path(e)}" style="stroke-width:${(0.7 + 9 * Math.min(0.35, Math.abs(e.w))).toFixed(2)}"/>`).join('');
    const lbl = (x, y, t, anchor, cls) => `<text x="${x}" y="${y}" text-anchor="${anchor}" class="wl ${cls || ''}">${esc(t)}</text>`;
    const nodes = W.nodes.map(n => {
      const k = `data-key="${n.key}" data-action="web-sel" data-id="${n.key}"`;
      if (n.type === 'pol' || n.type === 'dos') { const ramp = n.moving ? `<circle cx="${n.x}" cy="${n.y}" r="7.5" class="wramp" style="stroke-dasharray:${(n.ramp * 47.1).toFixed(1)} 47.1"/>` : '';
        return `<g class="wn ${n.type} c-${n.cat} ${n.queued ? 'queued' : ''} ${sel === n.key ? 'sel' : ''}" ${k}>${ramp}${n.type === 'dos' ? `<circle cx="${n.x}" cy="${n.y}" r="5.5" class="wd"/>` : `<rect x="${n.x - 4}" y="${n.y - 4}" width="8" height="8" rx="2" class="wp" style="opacity:${(0.35 + 0.65 * Math.min(1, n.lvl / 0.8)).toFixed(2)}"/>`}${lbl(n.x - 12, n.y + 3.5, n.name + (n.moving ? ` · ${Math.round(n.ramp * 100)} %` : ''), 'end', n.type === 'dos' ? 'b' : '')}</g>`; }
      if (n.type === 'ind') { const d = n.value - n.start, tone = Math.abs(d) < 0.01 ? '' : d > 0 ? 'up' : 'dn';
        return `<g class="wn ind ${tone} ${sel === n.key ? 'sel' : ''}" ${k}><circle cx="${n.x}" cy="${n.y}" r="${n.r.toFixed(1)}" class="wi" style="--f:${n.value.toFixed(3)}"/><circle cx="${n.x}" cy="${n.y}" r="${(n.r * Math.sqrt(Math.max(0.04, n.value))).toFixed(1)}" class="wif"/>${lbl(n.x - n.r - 6, n.y + 3.5, nodeName(n.key), 'end', n.r > 14 ? 'b' : '')}${n.r > 13 ? `<text x="${n.x}" y="${n.y + 4}" text-anchor="middle" class="wv">${Math.round(n.value * 100)}</text>` : ''}</g>`; }
      if (n.type === 'sit') return `<g class="wn sit ${n.active ? (n.bad ? 'on bad' : 'on good') : 'off'} ${sel === n.key ? 'sel' : ''}" ${k}><path d="M${n.x},${n.y - 6} L${n.x + 6},${n.y} L${n.x},${n.y + 6} L${n.x - 6},${n.y} Z" class="ws"/>${n.active ? lbl(n.x + 10, n.y + 3.5, n.name, 'start', 'sitl') : ''}</g>`;
      return `<g class="wn grp ${sel === n.key ? 'sel' : ''}" ${k}><circle cx="${n.x}" cy="${n.y}" r="${n.r.toFixed(1)}" class="wg" style="--v:${n.vote.toFixed(3)}"/><text x="${n.x}" y="${n.y + 4}" text-anchor="middle" class="wv">${Math.round(n.vote * 100)}</text>${lbl(n.x + n.r + 8, n.y + 4, n.name, 'start', 'b')}</g>`;
    }).join('');
    const hd = heads.map(h => `<text x="20" y="${h.y}" class="wh c-${h.c.id}">${esc(h.c.name.toUpperCase())}</text>`).join('') + `<text x="${X.ind}" y="16" text-anchor="middle" class="wcol">LES CHIFFRES DU PAYS</text><text x="${X.sit}" y="16" text-anchor="middle" class="wcol">SITUATIONS</text><text x="${X.grp}" y="16" text-anchor="middle" class="wcol">LES ÉLECTEURS</text>`;
    const card = sel ? webCard(sel, N) : `<div class="wcard"><b>Survolez un élément</b><p class="small muted">Seuls ses liens restent visibles : en vert ce qu’il fait monter, en rouge ce qu’il fait baisser, plus épais quand l’effet est fort. Les lignes s’animent dans le sens de l’effet. Cliquez pour épingler et ouvrir sa fiche.</p></div>`;
    return `<div class="page toile"><section class="panel web-panel"><div class="panel-head"><h3>La toile des causes</h3><p>Tout le pays en un seul réseau : vos mesures et vos dossiers à gauche, les chiffres au centre (plus gros quand ils pèsent plus), les situations en cours, et les électeurs à droite.</p></div>
      <div class="web-bar"><div class="seg"><button class="seg-b" aria-pressed="${!live}" data-action="web-live" data-id="0">Tous les liens</button><button class="seg-b" aria-pressed="${!!live}" data-action="web-live" data-id="1">Effets en cours</button></div>
        <div class="legend"><span><i style="background:var(--good)"></i>fait monter</span><span><i style="background:var(--bad)"></i>fait baisser</span><span><i class="lg-ramp"></i>loi qui monte en charge</span><span><i class="lg-dos"></i>dossier</span><span><i class="lg-sit"></i>situation en cours</span></div></div>
      <div class="web-wrap"><svg class="web ${sel ? 'pinned' : ''}" viewBox="0 0 1420 ${Math.ceil(H)}" role="img" aria-label="Réseau des causes et des effets"><g class="wes">${edges}</g>${hd}<g class="wns">${nodes}</g></svg>${card}</div></section></div>`;
  }
  function webCard(key, N) {
    const n = N[key], g = M.graph(S, key), [t, id] = key.split(':');
    const open = t === 'pol' ? `data-action="open-policy" data-id="${id}"` : t === 'dos' ? `data-action="open-dos" data-id="${id}"` : t === 'ind' ? `data-action="explain-ind" data-id="${id}"` : t === 'grp' ? `data-action="explain-grp" data-id="${id}"` : `data-action="explain-sit" data-id="${id}" data-key="sit:${id}"`;
    const row = c => `<li><span>${esc(c.key && c.key.startsWith('ind:') ? nodeName(c.key) : c.name)}</span><b class="${toneOf(c.value)}">${Math.abs(c.value) > 0.0005 ? pts(c.value) : (c.weight > 0 ? '↗' : '↘')}</b></li>`;
    const eff = g.effects.filter(c => c.key).slice(0, 6), cau = g.causes.filter(c => Math.abs(c.value) > 0.001).slice(0, 6);
    const sub = t === 'pol' ? `${esc(M.fmtPol(id, S.pol[id]))}${n.moving ? ` · effet atteint ${Math.round(n.ramp * 100)} %` : ''}` : t === 'ind' ? `${Math.round(n.value * 100)} / 100 · ${n.value >= n.start ? '+' : '−'}${Math.round(Math.abs(n.value - n.start) * 100)} depuis le début` : t === 'grp' ? `${Math.round(n.vote * 100)} % votent pour vous · ${nf0.format((n.size || 0) * 100)} % de l’électorat` : t === 'sit' ? (n.active ? 'en cours' : 'pas en cours') : 'dossier du gouvernement';
    return `<div class="wcard on"><div class="wc-h"><b>${esc(t === 'ind' ? nodeName(key) : n.name)}</b><button class="btn sm" data-action="web-sel" data-id="">✕</button></div><small class="muted">${sub}</small>
      ${cau.length && t !== 'pol' && t !== 'dos' ? `<div class="label">Ce qui le fait bouger</div><ul class="clean wc-l">${cau.map(row).join('')}</ul>` : ''}
      ${eff.length ? `<div class="label">Ce qu’il touche</div><ul class="clean wc-l">${eff.map(row).join('')}</ul>` : ''}
      <button class="btn sm primary" ${open}>Ouvrir la fiche ›</button></div>`;
  }
  // survol : seuls les liens du nœud restent, animés dans le sens de l'effet
  function webFocus(key) {
    const svg = app.querySelector('svg.web'); if (!svg) return;
    svg.querySelectorAll('.we.on').forEach(x => x.classList.remove('on', 'in'));
    svg.querySelectorAll('.wn.nb').forEach(x => x.classList.remove('nb'));
    if (!key) { svg.classList.remove('focus'); return; }
    svg.classList.add('focus');
    svg.querySelectorAll(`.we[data-a="${key}"]`).forEach(x => x.classList.add('on'));
    svg.querySelectorAll(`.we[data-b="${key}"]`).forEach(x => x.classList.add('on', 'in'));
    (webAdj[key] || new Set()).forEach(k => { const el = svg.querySelector(`.wn[data-key="${k}"]`); if (el) el.classList.add('nb'); });
    const me = svg.querySelector(`.wn[data-key="${key}"]`); if (me) me.classList.add('nb');
  }
  function viewBudget() {
    const fin = M.finances(S);
    const dx = M.deficitExplain(S, 4), dl = Object.fromEntries(dx.lines.map(l => [l.id, l]));
    const fc = budgetForecast();
    const h = S.history.slice(-5);
    const cause = l => { if (!l) return ''; const c = [['vos mesures', l.policy], ['PIB et inflation', l.growth], [/chomage|pensions/.test(l.id) ? 'chômage, vieillissement' : 'autres', l.other]].sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))[0]; return Math.abs(c[1]) > 0.3 ? c[0] : ''; };
    const groupNames = { ...M.THEME_NAMES, dette: 'Dette', etat: 'Fonctionnement de l’État et Sécurité sociale', autres: 'Autres' };
    const groups = (lines, sgn) => { const g = {}; lines.forEach(l => { const c = lineCat(l.id); (g[c] = g[c] || { c, total: 0, d: 0, items: [] }).total += l.value; const x = dl[l.id]; g[c].d += x ? sgn * x.d : 0; g[c].items.push({ ...l, d: x ? sgn * x.d : 0, why: cause(x) }); }); return Object.values(g).sort((a, b) => b.total - a.total); };
    const table = (lines, sgn, title) => `<div><div class="label">${title}</div><div class="bud-table">${groups(lines, sgn).map(g => `<details><summary><span><i class="bud-dot" style="background:${sgn < 0 ? BUD_COL[g.c] || 'var(--bud-autres)' : 'var(--bud-r1)'}"></i>${esc(groupNames[g.c] || g.c)}</span><b class="num">${md(g.total)}</b><span class="num small ${Math.abs(g.d) < 0.5 ? 'muted' : (g.d * sgn > 0) === (sgn > 0) ? 'good' : 'bad'}">${Math.abs(g.d) < 0.5 ? '=' : sign(g.d, md)}</span></summary>
      ${g.items.sort((a, b) => b.value - a.value).map(l => `<div class="bt-row"><span>${esc(l.name)}</span><span class="num">${md(l.value)}</span><span class="num small ${Math.abs(l.d) < 0.3 ? 'muted' : ''}">${Math.abs(l.d) < 0.3 ? '=' : sign(l.d, md)}</span><span class="small muted">${esc(l.why)}</span></div>`).join('')}</details>`).join('')}</div></div>`;
    const fcPanel = (key, label, fmtv, color) => {
      const hist = h.map(x => key === 'deficit' ? -x.balance / x.gdp * 100 : key === 'debt' ? x.debtRatio * 100 : (x.fg ? (key === 'growth' ? x.fg.croissance : x.fg.chomage) : null)).filter(v => v != null);
      const fut = fc.map(x => x[key]);
      const sc = niceScale([...hist, ...fut]);
      return `<div><div class="label">${label}</div>${lineChart([{ values: hist, color, w: 2.2, noDot: true }, { values: fut, color, dash: true, offset: Math.max(0, hist.length - 1) }], { min: sc.min, max: sc.max, ticks: sc.ticks, fmt: fmtv, h: 120, n: Math.max(0, hist.length - 1) + fut.length, label })}
        <p class="small muted">Aujourd’hui ${fmtv(fut[0])} · dans un an ${fmtv(fut[4] ?? fut[fut.length - 1])} · dans deux ans ${fmtv(fut[fut.length - 1])}</p></div>`;
    };
    const pc = v => nf1.format(v) + ' %';
    const t = M.tradeStats(S);
    return `<div class="page">
      ${budgetHero(fin)}
      <div class="cols even">${budgetBars(fin)}${budgetWhy()}</div>
      ${gainsPanel(fin)}
      <div class="cols">
        <section class="panel"><div class="panel-head"><h3>Note de conjoncture</h3></div>
          <div class="conj">${M.conjoncture(S).map(t => `<p>${esc(t)}</p>`).join('')}</div>
          <p class="small"><button class="link" data-action="open-fig" data-id="croissance">${I('stats')} Comprendre la croissance</button> · <button class="link" data-action="open-fig" data-id="deficit">Le déficit</button> · <button class="link" data-action="open-fig" data-id="taux">Le taux d’emprunt</button></p>
          <button class="bud-trade" data-action="go-trade">${I('exportations')}<span><b>Commerce extérieur : ${sign(t.balance, md)} par an</b><small>Causes, filières et partenaires dans Entreprises</small></span><em>›</em></button>
        </section>
        <section class="panel"><div class="panel-head"><h3>Prévisions du ministère des Finances</h3><p>Le pays projeté sur deux ans si rien ne change (textes déjà votés et à l’ordre du jour compris, sans crise imprévue).</p></div>
          <div class="fc-grid">${fcPanel('deficit', 'Déficit (% du PIB)', pc, 'var(--bad)')}${fcPanel('debt', 'Dette (% du PIB)', v => nf0.format(v) + ' %', 'var(--c-fiscalite)')}${fcPanel('growth', 'Croissance (%/an)', pc, 'var(--c-economie)')}${fcPanel('unemp', 'Chômage (%)', pc, 'var(--c-social)')}</div>
        </section>
      </div>
      ${macroPanel()}
      <section class="panel"><div class="panel-head"><h3>Le budget ligne par ligne</h3><p>Montants annuels au rythme actuel, et ce qui a changé en un an. Ouvrez un domaine pour le détail.</p></div>
        <div class="cols2">${table(fin.lines.spending, -1, 'Dépenses')}${table(fin.lines.revenue, 1, 'Recettes')}</div>
      </section>
      ${ssPanel()}
    </div>`;
  }

  // ce qui a amélioré ou dégradé les comptes depuis le début du mandat, hors simple effet de la croissance
  function gainsPanel(fin) {
    const back = S.history.length - 1;
    const head = `<div class="panel-head"><h3>Ce qui rapporte, ce qui coûte</h3><p>Ce qui a changé dans les comptes depuis le début du mandat, à taille d’économie égale. Les montants sont annuels.</p></div>`;
    if (back < 1) return `<section class="panel">${head}<p class="small muted">Disponible après le premier trimestre.</p></section>`;
    const dx = M.deficitExplain(S, back);
    const names = Object.fromEntries([...fin.lines.revenue, ...fin.lines.spending].map(l => [l.id, l.name]));
    const nameOf = id => names[id] || (M.POL[id] ? M.POL[id].name : id.replace(/^_/, ''));
    const growth = dx.lines.reduce((a, l) => a + l.growth, 0);
    const why = l => { const pol = Math.abs(l.policy), oth = Math.abs(l.other); return pol < 0.3 && oth < 0.3 ? '' : pol >= oth ? 'lois et réglages votés' : /chomage|pensions/.test(l.id) ? 'chômage, vieillissement' : l.id === '_interets' ? 'taux et niveau de la dette' : 'évolution du pays'; };
    const items = dx.lines.map(l => ({ id: l.id, v: l.d - l.growth, why: why(l) })).filter(x => Math.abs(x.v) >= 0.5);
    const list = (arr, empty) => arr.length ? `<div class="why">${arr.map(x => `<div class="why-row">${M.POL[x.id.replace(/^_(lev|rebuild)_/, '')] ? `<button class="why-l" data-action="open-policy" data-id="${x.id.replace(/^_(lev|rebuild)_/, '')}">${esc(nameOf(x.id))}</button>` : `<span class="why-l">${esc(nameOf(x.id))}</span>`}<b class="num ${toneOf(x.v)}">${sign(x.v, md)}</b>${x.why ? `<span class="why-sub">${esc(x.why)}</span>` : ''}</div>`).join('')}</div>` : `<p class="small muted">${empty}</p>`;
    const gains = items.filter(x => x.v > 0).sort((a, b) => b.v - a.v).slice(0, 6), losses = items.filter(x => x.v < 0).sort((a, b) => a.v - b.v).slice(0, 6);
    return `<section class="panel">${head}
      <div class="cols2"><div><div class="label">Ce qui rapporte</div>${list(gains, 'Rien de notable.')}</div><div><div class="label">Ce qui coûte</div>${list(losses, 'Rien de notable.')}</div></div>
      <p class="small muted">En plus, la croissance et l’inflation ont fait varier l’ensemble des recettes et des dépenses de <b class="${toneOf(growth)}">${sign(growth, md)}</b> par an. Au total, le solde a bougé de <b class="${toneOf(dx.delta)}">${sign(dx.delta, md)}</b>.</p></section>`;
  }
  // commerce extérieur par filière : ce que le pays gagne et perd face au reste du monde
  function tradePanel() {
    const rows = M.tradeSectors(S), t = M.tradeStats(S), gr = S.history.length ? S.history[0].gdp / S.gdp : 1;
    const mx = Math.max(...rows.map(r => Math.abs(r.bal)), 1);
    const bar = v => `<span class="dbar"><i class="${v >= 0 ? 'pos' : 'neg'}" style="${v >= 0 ? 'left:50%' : 'right:50%'};width:${Math.abs(v) / mx * 50}%"></i></span>`;
    return `<section class="panel"><div class="panel-head"><h3>Échanges avec l’étranger</h3><p>Ce que chaque filière vend et achète au reste du monde, par an. Cliquez une filière pour voir ce qui la fait progresser.</p></div>
      <div class="trade-table"><div class="tt-row tt-head"><span>Filière</span><span>Ventes</span><span>Achats</span><span>Solde</span><span></span></div>
        ${rows.sort((a, b) => b.bal - a.bal).map(r => { const d = r.bal0 == null ? null : r.bal * gr - r.bal0; return `<button class="tt-row" data-action="open-eco" data-id="ind:${r.ind}" title="${esc(r.note || '')}${r.elec > 0.5 ? ` Dont ${nf0.format(r.elec)} Md€ d’électricité vendue aux voisins.` : ''}">
          <span>${esc(r.name)}${r.taxed.length ? ` <small class="bad" title="Représailles commerciales">${I('alert')}</small>` : ''}${r.deals.length ? ` <small class="good" title="Accord commercial en vigueur">${I('link')}</small>` : ''}${d != null && Math.abs(d) >= 1 ? ` <small class="${toneOf(d)}">${d > 0 ? '▲' : '▼'} ${nf0.format(Math.abs(d))}</small>` : ''}</span><span class="num">${nf0.format(r.exp)}</span><span class="num">${nf0.format(r.imp)}</span><b class="num ${toneOf(r.bal)}">${sign(r.bal, v => nf0.format(v))}</b>${bar(r.bal)}</button>`; }).join('')}
        <div class="tt-row tt-total"><span>Total</span><span class="num">${nf0.format(t.exports)}</span><span class="num">${nf0.format(t.imports)}</span><b class="num ${toneOf(t.balance)}">${sign(t.balance, v => nf0.format(v))}</b><span></span></div>
      </div>
      <p class="small muted">En milliards d’euros par an. ▲▼ : évolution du solde depuis le début du mandat, à taille d’économie égale.</p><button class="btn sm" data-action="go-trade">Comprendre le solde : causes, filières, partenaires →</button></section>`;
  }

  // ------------------------------------------------------------------ vue : parlement
  // ------------------------------------------------------------------ vue : les parlements, national et européen
  const FX_NAME = id => (M.IND && M.IND[id] ? M.IND[id].name : id);
  const GRP_NAME = id => (D.GROUPS.find(g => g.id === id) || { name: id }).name;
  function lawEffects(L, money) {
    const fx = Object.entries(L.fx || {}).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).slice(0, 4).map(([k, v]) => `<span class="lw-fx ${v >= 0 ? 'good' : 'bad'}">${v >= 0 ? '▲' : '▼'} ${esc(FX_NAME(k))}</span>`);
    const gr = Object.entries(L.grp || {}).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).slice(0, 3).map(([k, v]) => `<span class="lw-gr ${v >= 0 ? 'good' : 'bad'}">${v >= 0 ? '☺' : '☹'} ${esc(GRP_NAME(k))}</span>`);
    const m = money != null && Math.abs(money) >= 0.5 ? `<span class="lw-fx ${money >= 0 ? 'good' : 'bad'}">${money >= 0 ? '+' : '−'}${nf0.format(Math.abs(money))} Md€/an</span>` : '';
    return `<div class="lw-effects">${fx.join('')}${m}</div><div class="lw-effects">${gr.join('')}</div>`;
  }
  function oddsBar(p) { return `<span class="lw-odds ${p >= 0.66 ? 'good' : p >= 0.4 ? 'warn' : 'bad'}"><span><i style="width:${(p * 100).toFixed(0)}%"></i></span><b class="num">${nf0.format(p * 100)} %</b></span>`; }
  function viewParlement() {
    if (S.mode === 'opp') return viewParlOpp();
    const tab = ui.parlTab || 'national';
    const tabs = [['national', M.inst().low], ...(S.eu ? [['europe', 'Parlement européen']] : [])];
    return `<div class="page"><div class="seg-row ent-tabs">${tabs.map(([k, l]) => `<button class="seg-b ${k === tab ? 'on' : ''}" data-action="parl-tab" data-id="${k}">${esc(l)}</button>`).join('')}</div>
      ${tab === 'europe' && S.eu ? parlEurope() : parlNational()}</div>`;
  }
  // ------------------------------------------------------------------ curseurs : on règle, la fin du trimestre tranche
  // formats des curseurs du Conseil des ministres et des sommets
  function fmtSL(fmt, v) {
    if (fmt === 'gwy2') return Math.abs(v) < 0.05 ? 'rien' : (v > 0 ? '+' : '−') + nf1.format(Math.abs(v)) + ' GW/an';
    if (fmt === 'oppl') return v < 0.2 ? 'très constructive' : v < 0.4 ? 'constructive' : v <= 0.6 ? 'équilibrée' : v <= 0.8 ? 'frontale' : 'très frontale';
    if (fmt === 'dst') return v < 0.25 ? 'aucune' : nf1.format(v) + ' %';
    if (fmt === 'kEur') return v <= 0 ? 'aucun' : v >= 1000 ? nf1.format(v / 1000) + ' M€' : nf0.format(v) + ' 000 €';
    if (fmt === 'eg') return ['aucun', 'léger', 'modéré', 'fort', 'très fort'][Math.min(4, Math.round(v * 4))];
    if (fmt === 'fonds') return ['interdite', 'exploration', 'exploitation'][Math.round(v)] || '';
    if (fmt === 'norm') return v < 0.05 ? 'aucune' : v < 0.35 ? 'normes légères' : v < 0.65 ? 'normes strictes' : v < 0.9 ? 'quota' : 'quota strict';
    if (fmt === 'rank') return Math.round(v) + (Math.round(v) === 1 ? 'er' : 'e');
    if (fmt === 'duo_c') return ['aucune', 'un peu', 'réelle', 'grande', 'large'][Math.round(v * 4)] || '';
    if (fmt === 'duo_s') return ['vous seul', 'un peu', 'partagée', 'surtout à lui', 'à lui'][Math.round(v * 4)] || '';
    if (fmt === 'pty_g') return ['aucun', 'quelques-uns', 'des postes', 'beaucoup', 'tout ce qu’il veut'][Math.round(v * 2)] || '';
    if (fmt === 'mf_t') return nf2(v) + ' % du revenu';
    if (fmt === 'mf_r') return +v < 0.05 ? 'non' : +v < 0.5 ? 'discrètement' : 'fermement';
    if (fmt === 'mf_f') return +v < 0.3 ? 'conciliant' : +v < 0.7 ? 'ferme' : 'menace de veto';
    if (fmt.startsWith('cm_')) { const x = (M.councilStats(S) || { items: [] }).items.find(y => y.id === fmt.slice(3)); return +v === 0 ? 'rien' : String(Math.round(v * 100) / 100).replace('.', ',') + (x ? x.unit : ''); }
    if (fmt.startsWith('sm_')) { const k = fmt.slice(3), n = +v;
      if (k === 'chine') return n < -0.3 ? 'coopérer' : n > 0.3 ? 'fermeté' : 'équilibre';
      if (k === 'euro') return n < -0.3 ? 'surtout américains' : n > 0.3 ? 'surtout européens' : 'équilibrés';
      if (k === 'promesse') return nf1.format(n) + ' % du PIB';
      if (k === 'objectif') return '−' + nf0.format(n) + ' %';
      return n === 0 ? 'rien' : nf1.format(n) + ' Md€/an'; }
    return SLF[fmt](v);
  }
  const SLF = {
    pct: v => Math.round(v * 100) + ' %', pctS: v => (+v >= 0 ? '+' : '−') + Math.round(Math.abs(v) * 100) + ' %', lvl5: v => ['aucune', 'faible', 'modérée', 'forte', 'très forte'][Math.min(4, Math.round(v * 4))], doct: v => v < 0.2 ? 'désescalade' : v < 0.4 ? 'retenue' : v <= 0.6 ? 'équilibre' : v <= 0.8 ? 'fermeté' : 'fermeté totale', zcash: v => ['1 000 €', '800 €', '500 €', '300 €', '200 €'][Math.round(v * 4)], cap: v => (+v === 0 ? 'aucun' : v + ' capital'), md: v => (+v === 0 ? 'rien' : nf1.format(+v) + ' Md€/an'), months: v => (+v === 0 ? 'aucun' : Math.round(v) + ' mois'),
    scope: v => (v < -0.15 ? 'atténué' : v > 0.15 ? 'renforcé' : 'tel quel') + ` · effets ×${nf1.format(1 + 0.4 * v)}`, guard: v => (v < 0.1 ? 'aucun' : v < 0.5 ? 'quelques garanties' : 'évaluation et garde-fous'),
    stance: v => v < -0.6 ? 'contre' : v < -0.15 ? 'plutôt contre' : v < 0.15 ? 'liberté de vote' : v < 0.6 ? 'plutôt pour' : 'pour',
    mdl: v => (+v === 0 ? 'aucun' : nf1.format(+v) + ' Md€/an'),
    gw: v => (v < 10 ? nf1.format(+v) : nf0.format(+v)) + ' GW', gwy: v => +v === 0 ? 'aucun' : nf1.format(+v) + ' GW/an', shield: v => (+v === 0 ? 'aucun' : '−' + v + ' €/MWh'), year: v => 'en ' + v,
    eustance: v => ({ '-1': 'contre', '0': 'abstention', '1': 'pour' })[String(Math.round(v))], euver: v => ['version allégée', 'texte intégral', 'intégral, avec dérogation'][Math.round(v)],
    sanc: v => ['aucune', 'ciblées', 'sectorielles', 'lourdes'][Math.round(v)] || '', firm: v => v < 0.33 ? 'en partenaire' : v < 0.66 ? 'équilibré' : 'ferme', conc: v => v < 0.1 ? 'aucune' : v < 0.4 ? 'modestes' : v < 0.7 ? 'réelles' : 'importantes', dipl: v => ['aucun', 'visites', 'sommets réguliers', 'offensive diplomatique'][Math.round(v)] || ''
  };
  function sl(label, v, o) {
    const id = 'sl-' + o.k + '-' + (o.n ?? o.pid ?? '') + '-' + o.f;
    return `<label class="sl ${o.cls || ''}"><span class="sl-top"><b>${label}</b><span class="sl-v">${esc(fmtSL(o.fmt, v))}</span></span>
      <input type="range" id="${id}" min="${o.min}" max="${o.max}" step="${o.step}" value="${v}" data-action="sl" data-k="${o.k}" data-f="${o.f}" data-fmt="${o.fmt}" ${o.n != null ? `data-n="${o.n}"` : ''} ${o.pid ? `data-pid="${o.pid}"` : ''} ${o.dis ? 'disabled' : ''} style="--fill:${((v - o.min) / (o.max - o.min) * 100).toFixed(1)}%">
      ${o.ends ? `<span class="sl-ends"><small>${o.ends[0]}</small><small>${o.ends[1]}</small></span>` : ''}${o.hint ? `<small class="sl-h">${o.hint}</small>` : ''}</label>`;
  }
  // ------------------------------------------------------------------ hémicycle vivant : un siège par député, coloré par groupe ou par intention de vote
  function seatLayout(n, R0 = 130, R1 = 300, rows = 11) {
    rows = n > 500 ? 15 : rows;
    const cx = 320, cy = 320, radii = Array.from({ length: rows }, (_, i) => R0 + (R1 - R0) * i / (rows - 1));
    const sumR = radii.reduce((a, r) => a + r, 0), counts = radii.map(r => Math.round(n * r / sumR));
    counts[rows - 1] += n - counts.reduce((a, c) => a + c, 0);
    const seats = [];
    radii.forEach((r, i) => { for (let k = 0; k < counts[i]; k++) { const a = Math.PI - Math.PI * (k / Math.max(1, counts[i] - 1)); seats.push({ a, x: cx + r * Math.cos(a), y: cy - r * Math.sin(a) }); } });
    return seats.sort((p, q) => q.a - p.a || p.y - q.y);
  }
  // groups : [{ id, color, seats, yes? , p? }] dans l'ordre gauche → droite ; mode 'groups' | 'odds' | 'vote'
  function bigHemi(groups, mode, opts = {}) {
    const total = groups.reduce((a, g) => a + g.seats, 0), seats = seatLayout(total);
    let idx = 0, g = '';
    groups.forEach(G => {
      const yes = mode === 'vote' ? G.yes : mode === 'odds' ? Math.round(G.seats * G.p) : 0;
      for (let k = 0; k < G.seats && idx < seats.length; k++, idx++) {
        const s = seats[idx], v = mode === 'groups' ? '' : k < yes ? 'y' : 'n';
        const d = mode === 'vote' ? (s.x / 640 * 1600 + (idx % 7) * 12).toFixed(0) : 0;
        g += `<circle cx="${s.x.toFixed(1)}" cy="${s.y.toFixed(1)}" r="${(opts.r || 7.4)}" class="seat ${v}" style="--g:${G.color}${mode === 'vote' ? `;--d:${d}ms` : ''}" ${G.dim ? 'opacity=".35"' : ''}><title>${esc(G.short || G.name || '')}</title></circle>`;
      }
    });
    return `<svg viewBox="0 0 640 336" class="bighemi ${mode}" role="img" aria-label="Hémicycle">${g}${opts.center || ''}</svg>`;
  }
  const moodWordP = m => m > 0.65 ? ['allié', 'good'] : m > 0.5 ? ['bienveillant', 'good'] : m > 0.38 ? ['réservé', ''] : m > 0.22 ? ['méfiant', 'warn'] : ['hostile', 'bad'];
  const initials2 = n => n.split(' ').map(x => x[0]).join('').slice(0, 2);
  const STAGES_L = [['commission', 'Commission'], ['seance', 'Séance'], ['senat', 'Sénat'], ['cc', 'Conseil constit.'], ['done', 'Promulgation']];
  function parlNational() {
    const fs = M.factions(S), LS = M.legStats(S), cal = M.legCalendar(S), roleName = { gouvernement: 'Votre parti', coalition: 'Coalition', opposition: 'Opposition' };
    const order = [...fs].sort((a, b) => (a.ideo.econ + a.ideo.social * 0.3) - (b.ideo.econ + b.ideo.social * 0.3));
    const maj = fs.filter(f => f.role !== 'opposition').reduce((a, f) => a + f.seats, 0), loy = S.loyalty;
    const focus = LS.live.find(T => T.n === ui.legFocus) || null;
    const groups = order.map(f => { const sf = focus ? focus.sup.factions.find(x => x.id === f.id) : null; return { ...f, p: sf ? sf.p : 0 }; });
    const center = focus ? `<text x="320" y="292" class="hc-big">${nf0.format(focus.sup.yes)}</text><text x="320" y="316" class="hc-sub">voix attendues · ${M.MAJORITY} requises</text>` : `<text x="320" y="292" class="hc-big">${maj}</text><text x="320" y="316" class="hc-sub">sièges pour votre majorité · ${M.MAJORITY} requis</text>`;
    const sen = S.senate ? Object.entries(S.senate).reduce((a, [p, n]) => a + (p === S.partyId || (S.coalition || []).includes(p) ? n : 0), 0) : null;
    const hero = `<section class="panel parl-stage">
      <div class="ps-top"><div><small>${esc(M.inst().low)}</small><h2>${focus ? 'Intentions de vote : ' + esc(focus.L.name) : 'L’hémicycle'}</h2></div>
        <div class="ps-modes"><button class="seg-b ${!focus ? 'on' : ''}" data-action="leg-focus" data-id="">Groupes</button>${LS.live.map(T => `<button class="seg-b ${focus && focus.n === T.n ? 'on' : ''}" data-action="leg-focus" data-id="${T.n}">${esc(T.L.name.replace(/^Loi (sur |de |d’|pour |contre )(la |le |les |l’)?/i, '').slice(0, 28))}</button>`).join('')}</div></div>
      <div class="ps-body">${bigHemi(groups, focus ? 'odds' : 'groups', { center })}
        <div class="ps-side">
          <div class="ph-kpis"><span><small>Majorité</small><b class="${maj >= M.MAJORITY ? 'good' : 'bad'}">${maj >= M.MAJORITY ? 'Absolue' : 'Relative'}</b></span><span><small>Discipline</small><b class="${loy > 0.6 ? 'good' : loy > 0.4 ? 'warn' : 'bad'}">${pct(loy)}</b></span>${sen != null ? `<span><small>${esc(M.inst().high)}</small><b class="${sen >= M.SENATE_MAJ ? 'good' : 'bad'}">${sen} / ${M.SENATE}</b></span>` : ''}</div>
          <div class="pres-list">${LS.pres.slice().sort((a, b) => b.seats - a.seats).map(p => { const w = moodWordP(p.P.mood), sf = focus ? focus.sup.factions.find(x => x.id === p.id) : null; return `<div class="pres ${p.threat ? 'threat' : ''}" style="--pc:${p.color}">
            <span class="pres-av">${esc(initials2(p.P.name))}</span>
            <span class="pres-n"><b>${esc(p.P.name)}</b><small>${esc(p.short)} · ${p.seats} députés · ${roleName[p.role]}</small></span>
            <span class="pres-m"><span class="pm-bar"><i class="${w[1]}" style="width:${(p.P.mood * 100).toFixed(0)}%"></i></span><em class="${w[1]}">${w[0]}</em></span>
            ${focus ? `<span class="pres-v ${sf.p > 0.6 ? 'good' : sf.p < 0.4 ? 'bad' : 'warn'}"><span class="pv-bar"><i style="width:${(sf.p * 100).toFixed(0)}%"></i></span>${nf0.format(sf.p * 100)} % voteraient pour</span>` : ''}
            ${p.threat ? `<span class="pres-t">${I('alert')} Menace de motion de censure</span>` : ''}</div>`; }).join('')}</div>
        </div></div></section>`;
    // les textes en discussion
    const stageIdx = T => T.stage === 'commission' ? 0 : 1;
    const live = `<section class="panel"><div class="panel-head"><h3>Textes en discussion</h3><p>Un texte passe en commission, où vous réglez sa portée et ses garde-fous, puis en séance au trimestre suivant, puis au Sénat et devant le Conseil constitutionnel. Vos réglages comptent au moment du vote.</p></div>
      ${LS.live.length ? `<div class="lg-list">${LS.live.map(T => `<article class="lg ${T.mine ? 'mine' : 'other'}">
        <header><span class="lw-ic">${I(T.L.icon)}</span><div><b>${esc(T.L.name)}</b><small>${T.mine ? 'Texte de votre gouvernement' : `Proposition de ${esc(T.byName)}`} · déposé ${esc(M.quarterLabel(T.at))}</small></div><button class="btn sm ghost" data-action="leg-focus" data-id="${T.n}">Voir dans l’hémicycle</button></header>
        <div class="lg-steps">${STAGES_L.map(([k, l], i) => `<span class="${i < stageIdx(T) ? 'done' : i === stageIdx(T) ? 'on' : ''}">${l}</span>`).join('<i></i>')}</div>
        <div class="lg-sl">
          ${T.mine ? sl('Portée du texte', T.scope || 0, { k: 'leg', n: T.n, f: 'scope', fmt: 'scope', min: -1, max: 1, step: 0.1, dis: T.stage !== 'commission', ends: [`atténué${T.wish.soft.length ? ' · voulu par ' + esc(T.wish.soft.slice(0, 2).join(', ')) : ''}`, `renforcé${T.wish.hard.length ? ' · voulu par ' + esc(T.wish.hard.slice(0, 2).join(', ')) : ''}`], hint: T.stage === 'commission' ? 'Atténuer rallie ses adversaires mais réduit ses effets ; le renforcer fait l’inverse.' : 'Figée depuis la commission.' }) : sl('Votre consigne de vote', T.stance || 0, { k: 'leg', n: T.n, f: 'stance', fmt: 'stance', min: -1, max: 1, step: 0.1, ends: ['contre : l’auteur se braque', 'pour : l’auteur apprécie'], hint: !T.stanceSet ? '<span class="warn">Pas encore de consigne : vos députés voteront librement.</span>' : 'Votre consigne pèse sur votre parti et vos alliés.' })}
          ${T.mine ? sl('Garde-fous', T.guard || 0, { k: 'leg', n: T.n, f: 'guard', fmt: 'guard', min: 0, max: 1, step: 0.1, dis: T.stage !== 'commission', ends: ['aucun', 'évaluation, clause de revoyure'], hint: 'Rassure le centre et le Conseil constitutionnel ; un peu moins d’effet.' }) : ''}
          ${sl('Capital pour convaincre', T.lobby || 0, { k: 'leg', n: T.n, f: 'lobby', fmt: 'cap', min: 0, max: 8, step: 1, ends: ['aucun', '8 capital'], hint: 'Dépensé au moment du vote : rendez-vous, concessions locales, postes en commission.' })}
        </div>
        ${lawEffects(T.L, T.L.money * S.gdp / 2600 * T.k)}
        <footer><div class="lw-f"><small>Chances d’adoption${T.stage === 'seance' ? ' · vote en fin de trimestre' : ' · vote au trimestre prochain'}${T.mine ? ' · effets ×' + nf1.format(T.k) : ''}</small>${oddsBar(T.sup.prob)}</div>${T.cc > 0.15 ? `<span class="small warn">Risque de censure partielle : ${nf0.format(T.cc * 100)} %</span>` : ''}${T.mine ? `<button class="link small" data-action="leg-withdraw" data-n="${T.n}">Retirer</button>` : ''}</footer>
      </article>`).join('')}</div>` : '<p class="small muted">Aucun texte en discussion. Déposez-en un ci-dessous.</p>'}</section>`;
    // déposer
    const avail = `<section class="panel"><div class="panel-head"><h3>Déposer une proposition de loi</h3><p>Choisissez un texte : il passe en commission ce trimestre, vous y tranchez les amendements, puis il est voté au trimestre suivant. Deux textes de votre gouvernement au plus en même temps.</p></div>
      <div class="dep-list">${LS.avail.map(l => `<div class="dep ${l.cd ? 'cd' : ''}"><span class="lw-ic">${I(l.icon)}</span><span class="dep-n"><b>${esc(l.name)}</b><small>${esc(l.desc)}</small>${lawEffects(l, l.money)}</span>
        <span class="dep-o">${l.cd ? `<small class="muted">redéposable dans ${l.cd} trim.</small>` : oddsBar(l.sup.prob)}</span>
        <button class="btn sm ${!l.cd && l.sup.prob >= 0.5 ? 'primary' : ''}" data-action="leg-dep" data-id="${l.id}" ${l.cd || LS.busy >= 2 || S.capital < l.pc ? 'disabled' : ''}>Déposer · ${I('capital')} ${l.pc}</button></div>`).join('')}</div>
      ${LS.done.length ? `<div class="label">Lois adoptées</div><div class="lw-done">${LS.done.map(l => `<span>${I('check')}<b>${esc(l.name)}</b><small>${esc(M.quarterLabel(l.at))}${Math.abs(l.k - 1) > 0.05 ? ' · portée ×' + nf1.format(l.k) : ''}</small></span>`).join('')}</div>` : ''}</section>`;
    // calendrier
    const KIC = { budget: 'budget', eu: 'globe', commission: 'laws', seance: 'parliament', reforme: 'ballot', election: 'ballot' };
    const calendar = `<section class="panel"><div class="panel-head"><h3>Calendrier parlementaire</h3><p>Ce qui arrive dans les cinq prochains trimestres.</p></div>
      <div class="cal">${cal.map((c, i) => `<div class="cal-q ${i === 0 ? 'now' : ''}"><b>${esc(c.label)}${i === 0 ? ' · ce trimestre' : ''}</b>${c.ev.length ? c.ev.map(e => `<span class="cal-e ${e.kind}">${I(KIC[e.kind] || 'calendar')}<span><b>${esc(e.title)}</b><small>${esc(e.desc)}</small></span></span>`).join('') : '<small class="muted">Rien de prévu</small>'}</div>`).join('')}</div></section>`;
    const past = LS.past.length ? `<section class="panel"><div class="panel-head"><h3>Derniers votes</h3></div><div class="past">${LS.past.map(T => `<div class="pv ${T.stage === 'done' ? 'ok' : 'ko'}"><b>${T.stage === 'done' ? 'Adoptée' : 'Rejetée'}</b><span>${esc(T.L.name)} <small class="muted">· ${T.mine ? 'votre texte' : esc(T.byShort)}${T.vote ? ' · ' + T.vote.yes + ' voix' : ''}</small></span></div>`).join('')}</div></section>` : '';
    return hero + live + `<div class="cols">${avail}<div class="stack">${calendar}${past}${coalitionPanel()}${oppPanel()}</div></div>`;
  }
  // ------------------------------------------------------------------ la séance : chaque scrutin du trimestre, animé siège par siège
  function seanceItems(r) {
    const items = [];
    (r.votes || []).forEach(v => {
      const ch = [Math.abs(v.to - v.from) > 1e-9 ? `${M.fmtPol(v.id, v.from)} → ${M.fmtPol(v.id, v.to)}` : '', ...(v.levers || []).map(l => `${l.name.toLowerCase()} : ${M.fmtLev(l.id, l.from)} → ${M.fmtLev(l.id, l.to)}`)].filter(Boolean).join(' · ');
      items.push({ kind: 'Réforme du gouvernement', name: v.name, sub: ch, yes: v.yes, rows: v.rows, adopted: v.passed, force: v.force, stage: v.stage });
    });
    (r.legVotes || []).forEach(v => items.push({ kind: v.mine ? 'Proposition de loi du gouvernement' : `Proposition de loi · ${M.party(S, v.by).name}`, name: v.name, sub: !v.mine && v.stance != null ? 'Votre consigne : ' + SLF.stance(v.stance) : '', yes: v.yes, rows: v.rows, adopted: v.adopted, senate: v.senate, cc: v.cc }));
    return items;
  }
  function seanceModal(m) {
    const items = m.items, i = Math.min(ui.seanceI || 0, items.length - 1), v = items[i], last = i >= items.length - 1;
    const order = rows => [...rows].map(x => ({ ...x, ideo: (M.party(S, x.id) || {}).ideo || { econ: 0, social: 0 } })).sort((a, b) => (a.ideo.econ + a.ideo.social * 0.3) - (b.ideo.econ + b.ideo.social * 0.3));
    const fs = M.factions(S), rows = v.rows ? order(v.rows) : order(fs.map(f => ({ id: f.id, short: f.short, name: f.name, color: f.color, seats: f.seats, yes: 0, no: 0 })));
    const total = rows.reduce((a, x) => a + x.seats, 0), yes = v.force ? 0 : (v.yes ?? 0), no = total - yes, need = M.MAJORITY;
    const verdict = v.force ? 'Adopté sans vote' : v.adopted ? 'Adopté' : 'Rejeté';
    return `<div class="seance" data-k="${i}">
      <div class="sc-top"><span>${esc(M.inst().low)} · séance de ${esc(M.quarterLabel(S.turn - 1))}</span><span>Scrutin ${i + 1} sur ${items.length}</span></div>
      <div class="sc-title"><small>${esc(v.kind)}</small><h2>${esc(v.name)}</h2>${v.sub ? `<p>${esc(v.sub)}</p>` : ''}</div>
      <div class="sc-stage">
        <div class="sc-cnt y"><small>Pour</small><b class="cnt" style="--to:${yes}"></b></div>
        <div class="sc-hemi">${bigHemi(rows.map(x => ({ ...x, yes: v.force ? 0 : x.yes })), v.force ? 'groups' : 'vote', { r: 7 })}<span class="sc-stamp ${v.force ? 'force' : v.adopted ? 'ok' : 'ko'}">${verdict}</span></div>
        <div class="sc-cnt n"><small>Contre</small><b class="cnt" style="--to:${v.force ? 0 : no}"></b></div>
      </div>
      ${v.force ? `<p class="sc-note">Texte adopté sans vote, en engageant la responsabilité du gouvernement. Les députés ne se sont pas prononcés.</p>` : `<div class="sc-tug"><span class="y" style="--w:${(yes / total * 100).toFixed(1)}%"></span><span class="maj" style="left:${(need / total * 100).toFixed(1)}%"><em>majorité ${need}</em></span></div>
      <div class="sc-groups">${rows.map((x, k) => `<div class="scg" style="--k:${k}"><span class="sw" style="background:${x.color}"></span><span>${esc(x.short || x.name)}</span><span class="scg-bar"><i style="width:${(x.yes / Math.max(1, x.seats) * 100).toFixed(1)}%"></i></span><b class="num">${x.yes}<small>/${x.seats}</small></b></div>`).join('')}</div>`}
      ${v.adopted && (v.senate === false || v.cc) ? `<p class="sc-note">${v.senate === false ? 'Le Sénat s’y est opposé ; l’Assemblée a eu le dernier mot. ' : ''}${v.cc ? 'Le Conseil constitutionnel en a censuré une partie.' : ''}</p>` : ''}
      <div class="sc-foot"><button class="btn primary big" data-action="${last ? 'seance-end' : 'seance-next'}">${last ? 'Lever la séance' : 'Scrutin suivant →'}</button></div>
    </div>`;
  }
  function legVoteModal(r) {
    const groups = [...r.rows].map(x => ({ ...x, ideo: (M.party(S, x.id) || {}).ideo || { econ: 0, social: 0 } })).sort((a, b) => (a.ideo.econ + a.ideo.social * 0.3) - (b.ideo.econ + b.ideo.social * 0.3));
    return `<div class="paper-top"><span class="kicker">${esc(M.inst().low)} · vote en séance</span><span class="stamp ${r.adopted ? 'ok' : ''} late">${r.adopted ? 'Adoptée' : 'Rejetée'}</span></div>
      <h2>${esc(r.name)}</h2><p class="small muted">${r.mine ? 'Texte de votre gouvernement' : `Proposition de ${esc(M.party(S, r.by).name)}${r.stance ? ' · votre consigne : ' + ({ pour: 'soutien', contre: 'opposition', libre: 'liberté de vote' })[r.stance] : ''}`}</p>
      <div class="lv-hemi">${bigHemi(groups, 'vote', { center: `<text x="320" y="316" class="hc-sub">voix pour · ${r.need} requises</text>` })}<span class="hc-count" style="--to:${r.yes}"></span></div>
      <div class="nv-rows">${groups.map((x, i) => `<div class="nv-row" style="--i:${i}"><span class="sw" style="background:${x.color}"></span><span>${esc(x.short || x.name)}</span><span class="nv-split"><i class="y" style="width:${(x.yes / Math.max(1, x.seats) * 100).toFixed(1)}%"></i><i class="n"></i></span><span class="num small">${x.yes} / ${x.seats}</span></div>`).join('')}</div>
      ${r.adopted ? `<p>${r.senate === false ? 'Le Sénat s’y est opposé, mais l’Assemblée a eu le dernier mot. ' : r.senate ? 'Le Sénat l’a confirmé. ' : ''}${r.cc ? 'Le Conseil constitutionnel en a censuré une partie : ses effets sont réduits.' : 'Le texte est promulgué : ses effets montent en charge.'}</p>` : '<p>Le texte est rejeté.</p>'}
      <div class="actions"><span class="tool-spacer"></span><button class="btn primary big" data-action="close-modal">Continuer</button></div>`;
  }
  function parlEurope() {
    const e = M.euStats(S), com = e.com, X = M.euInitStats(S), my = M.EPG[e.myGroup];
    const order = ['gue', 'verts', 'sd', 'renew', 'ppe', 'cre', 'pfe', 'ni'], tot = order.reduce((a, id) => a + e.ep[id], 0);
    const nextLabel = M.quarterLabel(X.nextTurn);
    return `<section class="panel parl-hero">
        <div class="ph-hemi">${bigHemi(order.map(id => ({ id, color: M.EPG[id].color, seats: e.ep[id], short: M.EPG[id].short, dim: !com.coal.includes(id) && id !== e.myGroup })), 'groups', { r: 5, center: `<text x="320" y="292" class="hc-big">${com.seats}</text><text x="320" y="316" class="hc-sub">sièges pour la Commission · ${Math.ceil(tot / 2) + 1} requis</text>` })}<small class="muted">${com.seats} sièges soutiennent la Commission sur ${tot}</small></div>
        <div class="ph-side">
          <div class="ph-kpis"><span><small>Votre famille politique</small><b>${esc(my ? my.short : '—')}</b></span><span><small>Ses sièges</small><b>${my ? e.ep[e.myGroup] : '—'}</b></span><span><small>Commission</small><b>${esc(M.EPG[com.lead].short)}</b></span><span><small>Prochaines élections</small><b>${esc(M.quarterLabel(e.epNext))}</b></span></div>
          <div class="factions">${order.map(id => { const G = M.EPG[id], on = com.coal.includes(id); return `<div class="faction ${id === e.myGroup ? 'me' : ''}"><span class="sw" style="background:${G.color}"></span><span><b>${esc(G.name)}</b><br><span class="small muted">${id === e.myGroup ? 'votre famille' : on ? 'majorité de la Commission' : 'opposition'}</span></span><span class="num">${e.ep[id]}</span><span class="pill ${on ? 'accent' : ''}">${on ? 'majorité' : 'hors majorité'}</span></div>`; }).join('')}</div>
        </div></section>
      <section class="panel"><div class="panel-head"><h3>Porter un texte au Conseil de l’Union</h3><p>Normalement, la Commission choisit les textes. En dépensant du capital politique, vous inscrivez celui de votre choix au prochain Conseil (${esc(nextLabel)}). Il devra ensuite passer le Conseil (65 % de la population, 15 pays) et le Parlement européen. Adopté, il s’applique chez vous et chez vos voisins.</p></div>
        ${X.next ? `<div class="eu-pick">${I('check')}<span><b>Vous portez « ${esc(M.EUP[X.next].name)} » au Conseil de ${esc(nextLabel)}.</b>${sl('Effort diplomatique', X.effort, { k: 'eu', f: 'effort', fmt: 'cap', min: 0, max: 10, step: 1, ends: ['aucun', '10 capital'], hint: 'Dépensé le jour du Conseil : coups de fil, visites, échanges de soutiens.' })}</span></div>` : ''}
        <div class="lw-grid">${X.list.map(p => { const f = p.fB || p.f, on = X.next === p.id; return `<button class="lw sel ${on ? 'on' : ''}" data-action="eu-init" data-id="${on ? '' : p.id}" aria-pressed="${on}">
          <header><span class="lw-ic">${I(on ? 'check' : 'globe')}</span><b>${esc(p.name)}</b></header>
          <p>${esc(p.desc)}</p>
          ${lawEffects(p, p.money ? p.money * S.gdp / 2600 : null)}
          <div class="lw-two"><div class="lw-f"><small>Conseil des États</small>${oddsBar(f.council)}</div><div class="lw-f"><small>Parlement européen</small>${oddsBar(f.ep)}</div></div>
          <footer><div class="lw-f"><small>Chances d’adoption${on ? ' avec votre effort' : ''}</small>${oddsBar(f.total)}</div><span class="sel-mark">${on ? 'Choisi · cliquer pour retirer' : 'Choisir ce texte'}</span></footer>
        </button>`; }).join('')}</div>
        <p class="small muted">Au Conseil, vous pourrez encore amender le texte, chercher des alliés ou demander une dérogation. Le capital dépensé n’est pas rendu si vous retirez le texte.</p>
      </section>
      ${X.laws.length ? `<section class="panel"><div class="panel-head"><h3>Textes européens en vigueur</h3></div><div class="lw-done">${X.laws.map(l => `<span>${I('check')}<b>${esc(l.name)}</b></span>`).join('')}</div></section>` : ''}
      <p class="small"><button class="link" data-action="view" data-id="monde">${I('globe')} Banque centrale, Commission, procédure de déficit et alliances : onglet Europe et monde</button></p>`;
  }
  function natVoteModal(r) {
    const mx = Math.max(...r.rows.map(x => x.seats));
    return `<div class="paper-top"><span class="kicker">${esc(M.inst().low)} · proposition de loi</span><span class="stamp ${r.adopted ? 'ok' : ''}">${r.adopted ? 'Adoptée' : 'Rejetée'}</span></div>
      <h2>${esc(r.name)}</h2>
      <div class="nv-tot"><span class="good"><b class="num">${r.yes}</b> pour</span><span class="nv-bar"><i style="width:${(r.yes / (r.yes + r.no) * 100).toFixed(1)}%"></i><span style="left:${(r.need / (r.yes + r.no) * 100).toFixed(1)}%"></span></span><span class="bad"><b class="num">${r.no}</b> contre</span></div>
      <p class="small muted">Majorité requise : ${r.need} voix.</p>
      <div class="nv-rows">${r.rows.map((x, i) => `<div class="nv-row" style="--i:${i}"><span class="sw" style="background:${x.color}"></span><span>${esc(x.short || x.name)}</span><span class="nv-split" style="width:${(x.seats / mx * 100).toFixed(1)}%"><i class="y" style="width:${(x.yes / Math.max(1, x.seats) * 100).toFixed(1)}%"></i><i class="n"></i></span><span class="num small">${x.yes} / ${x.seats}</span></div>`).join('')}</div>
      <p>${r.adopted ? 'Le texte s’applique dès maintenant : ses effets montent en charge au fil des trimestres.' : 'Le texte est rejeté. Votre autorité en sort un peu entamée.'}</p>
      <div class="actions"><span class="tool-spacer"></span><button class="btn primary big" data-action="close-modal">Continuer</button></div>`;
  }

  function coalitionPanel() {
    const d = S.deal;
    if (!d) return `<section class="panel"><div class="panel-head"><h3>Coalition</h3><span class="pill ${(S.seats[S.partyId] || 0) >= M.MAJORITY ? 'good' : 'bad'}">${(S.seats[S.partyId] || 0) >= M.MAJORITY ? 'Majorité absolue' : 'Gouvernement minoritaire'}</span></div>
      <p class="small muted">${(S.seats[S.partyId] || 0) >= M.MAJORITY ? 'Vous gouvernez seul.' : 'Sans partenaire, chaque loi doit trouver des voix chez vos voisins politiques. Les motions de censure sont plus probables.'}</p></section>`;
    const p = M.party(S, d.partner);
    return `<section class="panel"><div class="panel-head"><h3>Coalition avec ${esc(p.short)}</h3><span class="pill ${d.satisfaction > 0.55 ? 'good' : d.satisfaction > 0.3 ? 'warn' : 'bad'}">Satisfaction ${pct(d.satisfaction)}</span></div>
      <div class="meter ${d.satisfaction > 0.55 ? 'lv-good' : d.satisfaction > 0.3 ? 'lv-mid' : 'lv-bad'}"><i style="width:${d.satisfaction * 100}%"></i></div>
      <ul class="clean demands">${d.demands.map(x => `<li class="dm-${x.state}">${I(x.pid)}<span><b>${esc(M.POL[x.pid].name)}</b> → ${esc(M.fmtPol(x.pid, x.to))} <small>${x.state === 'done' ? 'tenue' : x.state === 'failed' ? 'non tenue' : 'avant ' + esc(M.quarterLabel(x.deadline))}</small></span>${x.state === 'open' ? `<button class="btn sm" data-action="open-policy" data-id="${x.pid}">Agir</button>` : `<span class="pill ${x.state === 'done' ? 'good' : 'bad'}">${x.state === 'done' ? 'Tenue' : 'Rompue'}</span>`}</li>`).join('')}</ul>
      <p class="small muted">Sous 15 % de satisfaction, ${esc(p.name)} quitte la majorité. Les lois contraires à ses idées l’agacent.</p></section>`;
  }
  function oppPanel() {
    const o = S.opposition;
    if (!o) return '';
    const p = M.party(S, o.party);
    return `<section class="panel"><div class="panel-head"><h3>Chef de l’opposition</h3><span class="pill">Crédibilité ${pct(o.credibility)}</span></div>
      <div class="who-line"><span class="avatar" style="background:${p.color}">${esc(o.leader.split(' ').map(x => x[0]).join(''))}</span><div><b>${esc(o.leader)}</b><small>${esc(p.name)} · ${S.seats[o.party]} sièges</small></div></div>
      ${(() => { const AT = M.oppAttacks(S); return AT.length ? `<div class="label">Ce qu’elle vous reproche, chiffres à l’appui</div><div class="opp-at">${AT.map(a => `<button class="opp-ai" data-action="${a.act.kind === 'view' ? 'view' : 'open-policy'}" data-id="${esc(a.act.id)}"><span class="opp-aw"><i style="width:${Math.min(100, a.w / 1.5 * 100).toFixed(0)}%"></i></span><b>${esc(a.text)}</b><small>${Object.keys(a.grp).length ? 'Parle surtout aux ' + Object.keys(a.grp).map(g => esc(M.GRP[g].name.toLowerCase())).join(', ') : 'Repris par toute la presse d’opposition'} · corriger ›</small></button>`).join('')}</div>` : ''; })()}
      ${o.attacks.length ? `<ul class="clean attacks">${o.attacks.slice(0, 3).map(a => `<li><small>${esc(M.quarterLabel(a.turn))}</small> « ${esc(a.text)} »</li>`).join('')}</ul>` : ''}
      ${oppProgramBlock(o)}
      <p class="small muted">Chaque trimestre, l’opposition attaque votre point le plus faible. Une conférence de presse (onglet Opinion) atténue le coup.</p></section>`;
  }
  function oppProgramBlock(o) {
    const pr = o.program; if (!pr || !pr.items.length) return '';
    const ap = M.oppAppeal(S), attracted = Object.entries(ap).filter(([, v]) => v > 0.005).sort((a, b) => b[1] - a[1]).slice(0, 3);
    return `<div class="opp-prog"><div class="label">Son programme</div>
      <ul class="clean opp-items">${pr.items.map(x => { const taken = M.oppTaken(S, x); return `<li class="${taken ? 'taken' : ''}"><button class="link" data-action="open-policy" data-id="${x.pid}">${esc(M.POL[x.pid].name)}</button>${x.revert ? `<span class="opp-rev" title="Vous avez changé cette politique pendant le mandat">défaire votre réforme</span>` : ''}<span class="num">${esc(M.fmtPol(x.pid, x.from))} → ${esc(M.fmtPol(x.pid, x.to))}</span>${taken ? '<small class="good">repris par vous</small>' : x.topical ? '<small class="warn">sujet qui monte</small>' : '<small></small>'}</li>`; }).join('')}</ul>
      <p class="small"><b class="${pr.cred > 0.85 ? 'good' : pr.cred > 0.5 ? 'warn' : 'bad'}">Cour des comptes</b> : ${esc(pr.verdict)}.${attracted.length ? ` Séduit surtout : ${attracted.map(([g]) => esc(M.GRP[g].name.toLowerCase())).join(', ')}.` : ''}</p>
      <p class="small muted">Plus l’élection approche, plus ce programme pèse. Reprendre une de ses mesures lui coupe l’herbe sous le pied.</p></div>`;
  }

  function futurePanel() {
    const can = M.canDissolve(S);
    return `<section class="panel future"><div class="panel-head"><h3>Votre avenir à la tête du pays</h3><span class="small muted">Chef du gouvernement : <b>${esc(S.leader === 'Vous' ? 'vous' : S.leader)}</b></span></div>
      <div class="fut-grid">
        <button class="fut" data-action="fut" data-id="dissolve" ${can ? '' : 'disabled'}><span class="fut-ic">${I('justice')}</span><b>Dissoudre l’Assemblée</b><small>Élections anticipées à la fin du trimestre, sans campagne. À tenter quand les sondages sont bons. ${can ? '6 de capital.' : 'Possible un an après une élection, hors campagne.'}</small></button>
        <button class="fut" data-action="fut" data-id="relay" ${S.relayTerm === S.term || M.inCampaign(S) ? 'disabled' : ''}><span class="fut-ic">${I('relay')}</span><b>Passer le relais</b><small>Un ministre ou votre rival vous succède : effet de nouveauté, état de grâce relancé. Une fois par mandat.</small></button>
        <button class="fut danger" data-action="fut" data-id="resign"><span class="fut-ic">${I('door')}</span><b>Démissionner</b><small>Quitter le pouvoir de vous-même. Partir populaire laisse une belle trace.</small></button>
      </div></section>`;
  }
  function futureSheet(kind) {
    if (kind === 'relay') {
      const list = M.successors(S);
      return `<div class="sheet-head"><span class="sheet-icon">${I('relay')}</span><div><div class="label">Passage de relais</div><h2>Choisir un successeur</h2><p class="small muted">Votre successeur hérite de votre bilan, de votre majorité et de vos promesses. Son arrivée relance l’état de grâce et donne un coup de jeune au gouvernement.</p></div></div>
        <div class="cand-list">${list.map(c => `<div class="cand">${avatar(c)}<div style="min-width:0"><b>${esc(c.name)}</b><small class="muted">${esc(c.kind)}</small>${gauge('Compétence', c.comp)}</div><button class="btn sm primary" data-action="relay-go" data-id="${c.id}">Lui confier le pays</button></div>`).join('')}</div>`;
    }
    const txt = kind === 'dissolve'
      ? { t: 'Dissoudre l’Assemblée ?', d: `Les élections auront lieu à la fin de ce trimestre, sans campagne ni débat. Sondages actuels : ${pct(S.pollShown ?? S.poll)} (±2). Les électeurs n’aiment pas l’opportunisme : léger malus. Si vous gagnez, un nouveau mandat complet commence.`, b: 'Dissoudre · 6 capital', a: 'dissolve-go' }
      : { t: 'Démissionner ?', d: `La partie s’achève maintenant. ${(S.pollShown ?? S.poll) > 0.5 ? 'Vous partez populaire : les journaux salueront votre sortie.' : 'Vous partez impopulaire : la presse ne sera pas tendre.'}`, b: 'Confirmer la démission', a: 'resign-go' };
    return `<div class="sheet-head"><span class="sheet-icon ${kind === 'resign' ? 'lv-bad' : ''}">${I(kind === 'dissolve' ? 'justice' : 'door')}</span><div><div class="label">Décision grave</div><h2>${txt.t}</h2><p class="small muted">${txt.d}</p></div></div>
      <div class="sheet-actions"><button class="btn primary big ${kind === 'resign' ? 'danger-fill' : ''}" data-action="${txt.a}">${txt.b}</button><button class="btn" data-action="close-sheet">Renoncer</button></div>`;
  }

  // ------------------------------------------------------------------ vue : gouvernement
  // ------------------------------------------------------------------ le duo au sommet : une petite scène en 3D (CSS), qui s'incline sous la souris
  function duoScene(D) {
    const me = M.party(S, S.partyId), c2 = D.partyObj ? D.partyObj.color : '#c9a227', rel = D.rel;
    const ini = n => n === 'Le Roi' ? '♛' : n.split(' ').map(x => x[0]).join('').slice(0, 2);
    const cols = Array.from({ length: 6 }, (_, i) => `<span class="d3-col" style="--x:${-150 + i * 60}px"><i class="f"></i><i class="r"></i><i class="l"></i><i class="cap"></i></span>`).join('');
    const bust = (cls, color, label, name) => `<div class="d3-p ${cls}" style="--pc:${color}"><span class="d3-ped"><i class="t"></i><i class="f"></i><i class="r"></i><i class="l"></i></span><span class="d3-body"></span><span class="d3-head"><b>${esc(label)}</b></span><span class="d3-ring"></span><span class="d3-name">${esc(name)}</span></div>`;
    return `<div class="duo3d" data-tilt style="--rel:${rel.toFixed(2)};--lk:${rel > 0.6 ? 'var(--good)' : rel > 0.4 ? 'var(--warn)' : 'var(--bad)'}" aria-hidden="true">
      <div class="d3-sky"></div>
      <div class="d3-stage">
        <div class="d3-floor"></div>
        <div class="d3-palace"><span class="d3-steps"></span>${cols}<span class="d3-ped-roof"></span><span class="d3-flag" style="--fc:${me.color}"></span></div>
        ${bust('me', me.color, 'Vous', S.leader && S.leader !== 'Vous' ? S.leader : M.inst().chef)}
        ${bust('him', c2, ini(D.name), D.name)}
        <div class="d3-link"><i></i></div>
      </div></div>`;
  }
  function duoPanel() {
    const D = M.duoStats(S); if (!D) return '';
    const tone = D.rel > 0.6 ? 'good' : D.rel > 0.4 ? 'warn' : 'bad', word = D.rel > 0.75 ? 'Complicité' : D.rel > 0.6 ? 'Confiance' : D.rel > 0.4 ? 'Méfiance polie' : D.rel > 0.25 ? 'Tensions' : 'Guerre froide';
    const neutral = D.kind === 'roi' || D.kind === 'arbitre';
    return `<section class="panel duo"><div class="duo-grid">
      <div class="duo-side">${duoScene(D)}<div class="label">${esc(D.K.title)}${D.partyObj ? ` · <span style="color:${D.partyObj.color}">${esc(D.partyObj.short)}</span>` : ''}</div><h3 class="duo-n">${esc(D.name)}</h3>
        <div class="duo-rel ${tone}"><span class="meter lv-${tone === 'good' ? 'good' : tone === 'warn' ? 'mid' : 'bad'}"><i style="width:${(D.rel * 100).toFixed(0)}%"></i></span><b>${word}</b><small>${D.target > D.rel + 0.03 ? '▲ s’améliore' : D.target < D.rel - 0.03 ? '▼ se dégrade' : 'stable'}</small></div>
        <ul class="duo-pw">${D.K.powers.map(x => `<li>${esc(x)}</li>`).join('')}</ul>
        ${D.log.length ? `<div class="label">Ses derniers gestes</div><ul class="clean duo-log">${D.log.slice(0, 4).map(x => `<li class="${x.kind}"><small>${esc(M.quarterLabel(x.turn))}</small>${esc(x.text)}</li>`).join('')}</ul>` : ''}</div>
      <div class="duo-side">
        <div class="label">${neutral ? 'Ce qu’il surveille' : 'Ses priorités'}</div>
        <div class="duo-ag">${D.agenda.map(a => `<button class="duo-a ${a.moved * 1 > 0.02 ? 'ok' : a.moved < -0.02 ? 'ko' : ''}" data-action="open-policy" data-id="${a.id}">${I(a.id)}<span><b>${esc(a.name)}</b><small>${a.dir > 0 ? 'en veut plus' : 'en veut moins'} · ${a.moved > 0.02 ? 'vous l’avez suivi' : a.moved < -0.02 ? 'vous êtes allé contre' : 'rien n’a bougé'}</small></span></button>`).join('')}</div>
        <div class="label">Ce qui fait votre relation</div><div class="why">${D.parts.map(p => `<div class="why-row"><span class="why-l">${esc(p.label)}</span><b class="num ${toneOf(p.value)}">${sign(p.value * 100, v => nf0.format(v))}</b></div>`).join('')}</div>
        <div class="label">Votre entretien de la semaine</div>
        ${sl('Place laissée à ses priorités', D.meet.concede, { k: 'duo', f: 'concede', fmt: 'duo_c', min: 0, max: 1, step: 0.25, ends: ['aucune', 'large'], hint: 'Coûte du capital politique chaque trimestre, rapproche vos positions.' })}
        ${sl('Lui laisser la lumière', D.meet.spot, { k: 'duo', f: 'spot', fmt: 'duo_s', min: 0, max: 1, step: 0.25, ends: ['vous seul', 'à lui'], hint: 'Les bonnes nouvelles sont annoncées par votre partenaire au sommet : la relation y gagne, votre propre image s’efface un peu.' })}
      </div></div></section>`;
  }
  // l'inclinaison de la scène suit la souris
  function bindTilt() {
    app.querySelectorAll('[data-tilt]').forEach(el => {
      if (el._tilt) return; el._tilt = 1;
      el.addEventListener('pointermove', e => { const r = el.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5; el.style.setProperty('--ry', (x * 26).toFixed(2) + 'deg'); el.style.setProperty('--rx', (58 - y * 14).toFixed(2) + 'deg'); el.classList.add('live'); });
      el.addEventListener('pointerleave', () => { el.style.removeProperty('--ry'); el.style.removeProperty('--rx'); el.classList.remove('live'); });
    });
  }
  // le contrat d'objectifs d'un ministre
  // un engagement proposé : ce qu'il apporte, ce qu'il verrouille, ce que coûte de le rompre
  function lockSheet() {
    const L = M.locksStats(S).offer; if (!L) return '<p class="small muted">Plus de proposition en cours.</p>';
    return `<div class="sheet-head"><span class="sheet-icon">${I(L.icon)}</span><div><div class="label">Proposition d’engagement · ${L.dur / 4} ans</div><h2>${esc(L.name)}</h2><p class="small muted">${esc(L.pitch)}</p></div></div>
      <div class="lk-two"><div class="lk-c good"><div class="label">Ce que vous gagnez tout de suite</div><ul class="clean">${L.gain.map(g => `<li>${I('check')} ${esc(g)}</li>`).join('')}</ul></div>
        <div class="lk-c lock"><div class="label">Ce que vous ne pourrez plus faire jusqu’en ${esc(M.quarterLabel(S.turn + L.dur))}</div><ul class="clean">${L.rules.map(r => `<li>${I('shield')} <b>${esc(r.label)}</b> : ${esc(r.why)} (aujourd’hui ${esc(r.cur)})</li>`).join('')}</ul></div></div>
      <div class="nuance on">${I('alert')}<span><b>Rompre l’engagement</b> (en votant une loi contraire) : ${esc(L.brk.text)}${L.brk.capital ? ` ${-L.brk.capital} de capital politique perdus.` : ''}</span></div>
      <div class="sheet-actions"><button class="btn primary big" data-action="lock-go" data-id="oui">Signer l’engagement</button><button class="btn" data-action="lock-go" data-id="non">Décliner</button></div>`;
  }
  function locksPanel() {
    const L = M.locksStats(S); if (!L.live.length) return '';
    return `<section class="panel"><div class="panel-head"><h3>Vos engagements</h3><p>Ce que vous avez signé vous lie : une loi contraire rompt l’engagement et vous coûte cher.</p></div>
      <div class="lk-list">${L.live.map(x => `<div class="lk-i"><span class="lk-ic">${I(x.icon)}</span><span><b>${esc(x.name)}</b><small>jusqu’en ${esc(M.quarterLabel(x.until))} · ${x.rules.map(r => esc(r.why)).join(' · ')}</small></span></div>`).join('')}</div></section>`;
  }
  // la cellule de crise : pourquoi maintenant, trois réponses, leurs suites
  function crisisSheet() {
    const C = M.crisisStats(S); if (!C) return '<p class="small muted">Plus de crise en cours.</p>';
    const fx = f => `<span class="${f.delta * (f.good || 1) > 0 ? 'good' : 'bad'}">${esc(f.label)} ${f.delta > 0 ? '+' : '−'}${nf1.format(Math.abs(f.delta))}${esc(f.unit || '')}</span>`;
    return `<div class="sheet-head"><span class="sheet-icon lv-bad">${I(C.icon)}</span><div><div class="label">Cellule de crise · ${esc(M.quarterLabel(C.turn))}</div><h2>${esc(C.name)}</h2><p class="small muted">${esc(C.text.charAt(0).toUpperCase() + C.text.slice(1))}</p></div></div>
      ${C.causes && C.causes.length ? `<div class="label">Pourquoi maintenant</div><div class="why">${C.causes.map(p => `<div class="why-row"><span class="why-l">${esc(p.label)}</span><b class="num bad">+${Math.round(p.value * 100)} pts de risque</b></div>`).join('')}</div>` : ''}
      <div class="label">Votre réponse</div>
      <div class="cr-opts">${C.opts.map(o => `<div class="cr-o"><b>${esc(o.label)}</b>
        <div class="cr-fx">${o.money ? `<span class="bad">${mdf(o.money)} une fois</span>` : ''}${o.capital ? `<span class="bad">${o.capital} capital</span>` : ''}${o.fx.map(fx).join('')}${o.grp.map(g => `<span class="${g.v > 0 ? 'good' : 'bad'}">${esc(g.name)} ${g.v > 0 ? '▲' : '▼'}</span>`).join('')}</div>
        ${o.chain.length ? `<small class="cr-ch">Suites : ${o.chain.map(c => `${esc(c.name.toLowerCase())} ${c.v < 0 ? '<b class="good">moins probable</b>' : '<b class="bad">plus probable</b>'} pendant ${c.t / 4 >= 1 ? nf1.format(c.t / 4) + ' an' + (c.t >= 8 ? 's' : '') : c.t + ' trimestres'}`).join(' · ')}</small>` : ''}
        <button class="btn ${o.i === C.opts.length - 1 ? '' : 'primary'}" data-action="crisis-go" data-id="${o.i}">Choisir</button></div>`).join('')}</div>
      <p class="small muted">Sans décision avant la fin du trimestre, c’est la dernière réponse qui s’applique.</p>`;
  }
  // un point de bascule : tension, causes, ce qui arrive s'il bascule
  function tipSheet(id) {
    const T = M.tipsStats(S).find(x => x.id === id); if (!T) return '';
    const ch = T.h.length > 1 ? lineChart([{ values: T.h.map(v => v * 100), color: T.on ? 'var(--bad)' : 'var(--warn, #e8a33d)', area: true }], { min: 0, max: 150, ticks: [0, 50, 100, 150], ref: 100, h: 110, fmt: v => v + ' %' }) : '';
    return `<div class="sheet-head"><span class="sheet-icon ${T.on ? 'lv-bad' : ''}">${I(T.icon)}</span><div><div class="label">Point de bascule</div><h2>${esc(T.name)}</h2><p class="small muted">${esc(T.what)}</p></div></div>
      <div class="facts"><div><span class="label">Tension</span><b class="${T.on || T.stress >= 1 ? 'bad' : T.stress >= 0.6 ? 'warn' : 'good'}">${Math.round(T.stress * 100)} %</b><small>${T.on ? `emballement depuis ${esc(M.quarterLabel(T.since))}` : T.stress >= 1 ? `au-dessus du seuil : bascule au trimestre ${T.over >= 1 ? 'prochain' : 'suivant'}` : 'bascule au-delà de 100 % pendant deux trimestres'}</small></div><div><span class="label">Pour en sortir</span><b>${T.on ? 'sous 55 %' : '—'}</b><small>${T.on ? 'et au moins trois trimestres d’emballement' : 'rien à faire tant que la tension reste basse'}</small></div></div>
      <div class="tip-g"><i style="width:${Math.min(100, T.stress / 1.5 * 100).toFixed(0)}%" class="${T.on ? 'bad' : T.stress >= 0.6 ? 'warn' : ''}"></i><b style="left:${(100 / 1.5).toFixed(1)}%"></b></div>
      ${ch}
      <div class="label">Ce qui fait monter la tension</div><div class="why">${T.parts.length ? T.parts.sort((a, b) => b.value - a.value).map(p => `<div class="why-row"><span class="why-l">${esc(p.label)}</span><b class="num ${p.value > 0 ? 'bad' : 'good'}">${p.value > 0 ? '+' : '−'}${Math.round(Math.abs(p.value) * 100)} %</b></div>`).join('') : '<p class="small muted">Rien pour l’instant.</p>'}</div>
      <div class="label">S’il bascule, chaque trimestre</div><div class="cr-fx">${Object.entries(T.ind || {}).map(([k, v]) => `<span class="bad">${esc(M.IND[k].name)} ${v > 0 ? '+' : '−'}${Math.round(Math.abs(v) * 100)} pts</span>`).join('')}</div>
      <div class="label">Vos leviers</div>${polButtons(T.levers)}`;
  }
  function contractSheet(cat) {
    const m = S.cabinet[cat], mi = D.MINISTRIES.find(x => x.id === cat), C = ui.ct || { figs: [], amb: 1, money: 0 }, ch = M.contractChoices(S, cat);
    const AMB = M.CONTRACT_AMB, names = ['Prudent', 'Réaliste', 'Ambitieux', 'Très ambitieux'];
    const tgt = c => c.value + c.good * c.step * C.amb, fmt = (c, v) => figFmt(c, v);
    const risk = C.amb >= 1.6 && C.money < C.amb;
    return `<div class="sheet-head"><span class="sheet-icon">${avatar(m)}</span><div><div class="label">${esc(mi.name)} · contrat d’objectifs</div><h2>${esc(m.name)}</h2><p class="small muted">Choisissez un ou deux chiffres que le ministre devra faire bouger d’ici un an, le niveau d’ambition et les moyens que vous lui donnez. Tenu, le contrat rapporte du capital et de l’assurance au ministre ; manqué, il vous coûte du capital et sa loyauté. Il se renouvelle chaque année.</p></div></div>
      <div class="label">1. Les chiffres visés (deux au plus)</div>
      <div class="ct-figs">${ch.map(c => `<button class="ct-f ${C.figs.includes(c.id) ? 'on' : ''}" data-action="ct-fig" data-id="${c.id}"><b>${esc(c.label)}</b><small>aujourd’hui ${fmt(c, c.value)}${C.figs.includes(c.id) ? ` → objectif <b>${fmt(c, tgt(c))}</b>` : ''}</small></button>`).join('')}</div>
      <div class="label">2. L’ambition</div>
      <div class="seg ct-amb">${AMB.map((a, i) => `<button class="seg-b" aria-pressed="${Math.abs(C.amb - a) < 1e-9}" data-action="ct-amb" data-id="${a}">${names[i]}<small>×${nf1.format(a)}</small></button>`).join('')}</div>
      <div class="label">3. Les moyens</div>
      ${sl('Budget supplémentaire pour le ministère', C.money, { k: 'ct', f: 'money', fmt: 'mdl', min: 0, max: 6, step: 0.5, ends: ['aucun', '6 Md€/an'], hint: 'Les moyens font avancer les chiffres visés et réduisent le risque d’échec. Ils pèsent sur le déficit.' })}
      <div class="facts"><div><span class="label">S’il tient le contrat</span><b class="good">+${Math.round(2 * C.amb)} capital</b><small>compétence et loyauté en hausse</small></div><div><span class="label">S’il le manque</span><b class="bad">−${Math.round(C.amb)} capital</b><small>loyauté en baisse${C.amb >= 1.6 ? ', démission possible' : ''}</small></div><div><span class="label">Coût</span><b>${C.money ? mdf(C.money) + '/an' : 'aucun'}</b><small>pendant la durée du contrat</small></div></div>
      ${risk ? `<div class="nuance on">${I('alert')}<span><b>${esc(m.name)} juge le cap irréaliste</b> sans moyens à la hauteur : sa loyauté baissera à la signature.</span></div>` : ''}
      ${m.contract && m.contract.hist && m.contract.hist.length ? `<p class="small muted">Bilan des contrats précédents : ${m.contract.hist.map(h => `${h.met}/${h.of}`).join(', ')}.</p>` : ''}
      <div class="sheet-actions"><button class="btn primary big" data-action="ct-sign" ${C.figs.length ? '' : 'disabled'}>Signer le contrat</button>${m.contract ? '<button class="btn" data-action="ct-clear">Revenir à la feuille de route automatique</button>' : ''}</div>`;
  }
  function viewGouvernement() {
    return `<div class="page">${futurePanel()}${locksPanel()}<section class="panel">
      <div class="panel-head"><h3>Le gouvernement</h3><p>Chaque ministre a une feuille de route chiffrée pour l’année, tirée par vos services, ou un contrat d’objectifs que vous signez avec lui : les chiffres visés, l’ambition et les moyens. Tenue, elle lui donne de l’assurance et vous rapporte du capital ; manquée, elle entame sa loyauté. Un ministre déloyal peut démissionner avec fracas.</p></div>
      <div class="cabinet">${D.MINISTRIES.map(mi => {
        const m = S.cabinet[mi.id];
        return `<article class="minister z-${mi.id}">
          <div class="who">${avatar(m)}<div><div class="label">${esc(mi.name)}${m.party ? ` · <span style="color:${M.party(S, m.party).color}">${esc(M.party(S, m.party).short)}</span>` : m.rival ? ' · <span class="bad">votre rival</span>' : ''}</div><b>${esc(m.name)}</b><div class="small muted">En poste depuis ${esc(M.quarterLabel(m.since))}</div></div></div>
          ${gauge('Compétence', m.comp)}${gauge('Loyauté', m.loyalty)}
          <p class="small"><span class="muted">Proche des :</span> ${m.sympathy.map(g => esc(M.GRP[g].name)).join(', ')}</p>
          ${m.goals && m.goals.length ? (() => { const F = Object.fromEntries(M.figures(S, mi.id).map(f => [f.id, f])); return `<div class="roadmap"><div class="label">Feuille de route jusqu’en ${M.quarterLabel(m.goals[0].deadline)}</div>${m.goals.map(g => { const f = F[g.fig]; const cur = f ? f.value : g.from; const ok = g.dir > 0 ? cur >= g.target : cur <= g.target; const prog = Math.max(0, Math.min(1, (cur - g.from) / (g.target - g.from || 1)));
            return `<button class="rm-row" data-action="open-fig" data-id="${g.fig}"><span class="rm-l">${esc(g.label)}</span><span class="small ${ok ? 'good' : 'muted'}">aujourd’hui <b>${figFmt(g, cur)}</b></span><span class="small num">objectif <b>${figFmt(g, g.target)}</b></span><span class="gp-bar"><i style="width:${prog * 100}%;background:${ok ? 'var(--good)' : 'var(--accent)'}"></i></span></button>`; }).join('')}
            ${m.record && m.record.length ? `<small class="muted">Bilan précédent : ${m.record[m.record.length - 1].met}/${m.record[m.record.length - 1].of} objectif${m.record[m.record.length - 1].of > 1 ? 's' : ''} tenu${m.record[m.record.length - 1].met > 1 ? 's' : ''}</small>` : ''}</div>`; })() : ''}
          <div class="mn-acts"><button class="btn sm ${m.contract ? '' : 'primary'}" data-action="open-contract" data-id="${mi.id}">${m.contract ? `Contrat ${['prudent', 'réaliste', 'ambitieux', 'très ambitieux'][M.CONTRACT_AMB.indexOf(m.contract.amb)] || ''}${m.contract.money ? ' · ' + nf1.format(m.contract.money) + ' Md€' : ''}` : 'Fixer un contrat d’objectifs'}</button><button class="btn sm" data-action="reshuffle" data-id="${mi.id}">Remplacer · ${M.RESHUFFLE_COST} capital</button></div>
        </article>`;
      }).join('')}</div>
    </section></div>`;
  }

  // ------------------------------------------------------------------ vue : réseau de causes
  const TYPE_NAME = { ind: 'Indicateur', pol: 'Politique', grp: 'Groupe d’électeurs', sit: 'Situation' };
  function viewReseau() {
    const g = M.graph(S, ui.node);
    const [t, nid] = ui.node.split(':');
    const max = Math.max(0.05, ...g.causes.map(c => Math.abs(c.value)), ...g.effects.map(c => Math.abs(c.value)));
    const item = (c, side) => {
      const w = Math.min(100, Math.abs(c.value) / max * 100);
      const tone = c.value > 0.002 ? 'good' : c.value < -0.002 ? 'bad' : 'muted';
      const ic = c.key ? I(c.key.startsWith('sit:') ? 'alert' : c.key.split(':')[1]) : I('cabinet');
      const pot = c.weight != null && Math.abs(c.value) < 0.002 ? `<span class="edge-note">${c.trigger ? (c.weight < 0 ? 'se déclenche si l’indicateur chute' : 'se déclenche si l’indicateur monte') : 'force ' + Math.round(Math.abs(c.weight) * 100) + (c.weight > 0 ? ' (+)' : ' (−)')}</span>` : '';
      const fin = c.final != null && Math.abs(c.final - c.value) > 0.003 ? `<span class="edge-note">à terme ${pts(c.final)}</span>` : '';
      const tag = c.key ? 'button' : 'div';
      return `<${tag} class="edge ${side} ${tone}" ${c.key ? `data-action="node" data-id="${c.key}"` : ''}>
        <span class="edge-ic">${ic}</span><span class="edge-name">${esc(c.key && c.key.startsWith('ind:') ? nodeName(c.key) : c.name)}</span>
        <span class="edge-bar"><i style="width:${w}%"></i></span>
        <span class="num small ${tone}">${pts(c.value)}</span>${pot}${fin}${c.note ? `<span class="edge-note">${esc(c.note)}</span>` : ''}
      </${tag}>`;
    };
    const opts = [
      ['Chiffres du pays', D.INDICATORS.map(i => ['ind:' + i.id, nodeName('ind:' + i.id)])],
      ['Politiques', D.POLICIES.map(p => ['pol:' + p.id, p.name])],
      ['Groupes', D.GROUPS.map(p => ['grp:' + p.id, p.name])],
      ['Situations', D.SITUATIONS.map(p => ['sit:' + p.id, p.name])]
    ];
    const fgx = t === 'ind' && FIG_BY_IND[nid] ? M.figures(S).find(x => x.id === FIG_BY_IND[nid]) : null;
    const val = t === 'sit' ? (g.node.active ? 'En cours' : 'Inactive') : t === 'grp' ? pts(S.mood[nid]) : t === 'pol' ? M.fmtPol(nid, S.pol[nid]) : fgx ? figFmt(fgx, fgx.value) : Math.round(g.node.value * 100);
    return `<div class="page"><section class="panel">
      <div class="panel-head"><h3>Causes & effets</h3>
        <label class="small">Aller à <select id="node-select">${opts.map(([lab, list]) => `<optgroup label="${lab}">${list.map(([k, n]) => `<option value="${k}" ${k === ui.node ? 'selected' : ''}>${esc(n)}</option>`).join('')}</optgroup>`).join('')}</select></label></div>
      <p class="small muted">Valeurs en points, au trimestre actuel. Cliquez sur une cause ou un effet pour remonter la chaîne.</p>
      <div class="network">
        <div class="side"><div class="label">Causes</div>${g.causes.map(c => item(c, 'in')).join('') || '<p class="small muted">Aucune cause modélisée.</p>'}</div>
        <div class="core"><span class="core-icon">${I(t === 'sit' ? 'alert' : nid)}</span><div class="label">${TYPE_NAME[t]}</div><h2>${esc(t === 'ind' ? nodeName(key) : g.node.name)}</h2><div class="core-val">${val}</div><p class="small muted">${esc(g.node.desc)}</p>
          ${t === 'pol' ? `<button class="btn sm primary" data-action="open-policy" data-id="${nid}">Modifier cette politique</button>` : ''}
          ${t === 'sit' ? `<button class="btn sm" data-action="explain-sit" data-id="${nid}">Voir l’évolution</button>` : ''}</div>
        <div class="side"><div class="label">Effets</div>${g.effects.map(c => item(c, 'out')).join('') || '<p class="small muted">Aucun effet direct.</p>'}</div>
      </div>
    </section></div>`;
  }

  // ------------------------------------------------------------------ carte des régions
  function supportColor(v) {
    const d = Math.max(-1, Math.min(1, (v - 0.5) / 0.2));
    return d >= 0 ? `color-mix(in srgb, var(--good) ${Math.round(15 + 85 * d)}%, var(--surface-2))` : `color-mix(in srgb, var(--bad) ${Math.round(15 + 85 * -d)}%, var(--surface-2))`;
  }
  function hexMap(values, opt = {}) {
    const rows = D.MAP_ROWS, r = 26, w = Math.sqrt(3) * r;
    const cells = [];
    rows.forEach((row, y) => [...row].forEach((ch, x) => { if (ch !== '.') cells.push({ ch, cx: x * w + (y % 2 ? w / 2 : 0) + w / 2 + 4, cy: y * 1.5 * r + r + 4 }); }));
    const W = Math.max(...cells.map(c => c.cx)) + w / 2 + 4, H = Math.max(...cells.map(c => c.cy)) + r + 4;
    const byLetter = Object.fromEntries(D.REGIONS.map((rg, k) => [rg.letter, k]));
    const poly = (cx, cy) => Array.from({ length: 6 }, (_, i) => { const a = Math.PI / 180 * (60 * i - 30); return `${(cx + (r - 1) * Math.cos(a)).toFixed(1)},${(cy + (r - 1) * Math.sin(a)).toFixed(1)}`; }).join(' ');
    let g = '';
    cells.forEach(c => {
      const k = byLetter[c.ch];
      const col = opt.color ? opt.color(values[k]) : supportColor(values[k]), fv = opt.fmt ? opt.fmt(values[k]) : nf0.format(values[k] * 100) + ' %';
      g += `<polygon points="${poly(c.cx, c.cy)}" fill="${col}" class="hex ${opt.small ? '' : 'hex-btn'}" ${opt.small ? '' : `data-action="explain-reg" data-id="${D.REGIONS[k].id}"`}><title>${esc(D.REGIONS[k].name)} : ${esc(fv)}</title></polygon>`;
    });
    if (!opt.small) D.REGIONS.forEach((rg, k) => {
      const cs = cells.filter(c => c.ch === rg.letter);
      const cx = cs.reduce((a, c) => a + c.cx, 0) / cs.length, cy = cs.reduce((a, c) => a + c.cy, 0) / cs.length;
      g += `<g class="hex-lab" pointer-events="none"><text x="${cx}" y="${cy - 2}" text-anchor="middle">${esc(rg.short || rg.name)}</text><text x="${cx}" y="${cy + 14}" text-anchor="middle" class="v">${opt.fmt ? esc(opt.fmt(values[k])) : pct(values[k])}</text></g>`;
    });
    return `<svg class="hexmap ${opt.small ? 'small' : ''}" viewBox="0 0 ${W.toFixed(0)} ${H.toFixed(0)}" role="img" aria-label="Carte des régions : soutien au gouvernement">${g}</svg>`;
  }
  const STANCE_TXT = { ami: ['cofinance vos plans et projets', 'good'], neutre: ['ni alliée ni hostile', ''], hostile: ['freine vos projets, refuse de cofinancer', 'bad'] };
  function localPanel() {
    const L = M.locStats(S); if (!L) return '';
    const word = L.C.word === 'Land' ? 'Länder' : L.C.word === 'communauté autonome' ? 'communautés autonomes' : 'régions';
    const dot = S.lev.dotations ?? 0;
    return `<section class="panel"><div class="panel-head"><h3>Collectivités locales</h3><p>Votre camp dirige ${L.held.n} ${word} sur ${L.regions.length} (${pct(L.held.pop)} de la population).${L.C.upper >= 1 ? ' Leurs gouvernements forment la chambre haute : chaque élection régionale change la majorité du Bundesrat.' : L.C.upper > 0 ? ' Les élus locaux pèsent dans l’élection de la chambre haute.' : ''} Dotations de l’État : ${dot > 0 ? '+' : dot < 0 ? '−' : ''}${Math.abs(dot)} % par rapport au début du mandat.</p></div>
      <div class="loc-grid">${L.regions.map(r => { const S_ = STANCE_TXT[r.stance]; return `<button class="loc-card" data-action="explain-reg" data-id="${r.id}" style="--pc:${r.partyObj.color}">
        <span class="loc-top"><b>${esc(r.name)}</b><span class="pill" style="color:${r.partyObj.color}">${esc(r.partyObj.short)}${r.gov ? ' · votre camp' : ''}</span></span>
        <span class="loc-pres">${I('user')} ${esc(r.pres)} <small>${esc(L.C.title.toLowerCase())}</small></span>
        <span class="loc-rel"><span class="meter ${r.rel < 0.4 ? 'lv-bad' : r.rel < 0.6 ? 'lv-mid' : 'lv-good'}"><i style="width:${r.rel * 100}%"></i></span><b class="num">${Math.round(r.rel * 100)}</b></span>
        <small class="${S_[1]}">${S_[0]}</small>
        <span class="loc-foot"><small>Budget ${mdf(r.money.B)} · dont État ${mdf(r.money.transfers)}</small><small>Élection : ${M.quarterLabel(r.next)}</small></span></button>`; }).join('')}</div>
      <p class="small muted">Les dotations se règlent sur le plateau, dans « Grands travaux ». Une région amie cofinance un tiers de vos plans régionaux et 15 % des grands projets qui la traversent ; une région hostile les retarde.</p></section>`;
  }
  // ------------------------------------------------------------------ atlas : la carte immersive de l'onglet Pays
  // géométrie : régions en cellules de Voronoï (une par ville) découpées dans le contour réel du pays
  function clipHalf(poly, a, b, c) { // garde les points p tels que a*x + b*y <= c
    const out = [], n = poly.length; if (!n) return out;
    for (let i = 0; i < n; i++) {
      const P = poly[i], Q = poly[(i + 1) % n], dp = a * P[0] + b * P[1] - c, dq = a * Q[0] + b * Q[1] - c;
      if (dp <= 0) out.push(P);
      if ((dp <= 0) !== (dq <= 0)) { const t = dp / (dp - dq); out.push([P[0] + t * (Q[0] - P[0]), P[1] + t * (Q[1] - P[1])]); }
    }
    return out;
  }
  function polyArea(p) { let a = 0; for (let i = 0; i < p.length; i++) { const [x1, y1] = p[i], [x2, y2] = p[(i + 1) % p.length]; a += x1 * y2 - x2 * y1; } return a / 2; }
  function polyCentroid(p) { let a = 0, cx = 0, cy = 0; for (let i = 0; i < p.length; i++) { const [x1, y1] = p[i], [x2, y2] = p[(i + 1) % p.length], f = x1 * y2 - x2 * y1; a += f; cx += (x1 + x2) * f; cy += (y1 + y2) * f; } a /= 2; return a ? [cx / (6 * a), cy / (6 * a)] : p[0]; }
  let atlasCache = null;
  function atlasGeo() {
    const G = M.geoOf(); if (atlasCache && atlasCache.G === G) return atlasCache;
    const all = [...G.outline, ...G.islands.flat()];
    const lo0 = Math.min(...all.map(p => p[0])), lo1 = Math.max(...all.map(p => p[0])), la0 = Math.min(...all.map(p => p[1])), la1 = Math.max(...all.map(p => p[1]));
    const kx = Math.cos((la0 + la1) / 2 * Math.PI / 180), W0 = 1000, sc = W0 / ((lo1 - lo0) * kx), pad = 90;
    const P = (lon, lat) => [pad + (lon - lo0) * kx * sc, pad + (la1 - lat) * sc];
    const W = W0 + 2 * pad, H = (la1 - la0) * sc + 2 * pad;
    const polys = [G.outline, ...G.islands].map(pl => pl.map(([a, b]) => P(a, b)));
    const cities = G.cities.map(c => { const [x, y] = P(c.lon, c.lat); return { ...c, x, y }; });
    const pieces = [];
    cities.forEach((s0, i) => {
      polys.forEach(pl => {
        let piece = pl;
        for (let j = 0; j < cities.length && piece.length > 2; j++) { if (i === j) continue; const s1 = cities[j]; piece = clipHalf(piece, s1.x - s0.x, s1.y - s0.y, (s1.x ** 2 + s1.y ** 2 - s0.x ** 2 - s0.y ** 2) / 2); }
        if (piece.length > 2 && Math.abs(polyArea(piece)) > 4) pieces.push({ reg: s0.reg, city: s0.id, pts: piece });
      });
    });
    // frontières régionales : arêtes à égale distance de deux villes de régions différentes
    const borders = [];
    pieces.forEach(pc => pc.pts.forEach((p, i) => {
      const q = pc.pts[(i + 1) % pc.pts.length], mx = (p[0] + q[0]) / 2, my = (p[1] + q[1]) / 2;
      const d = cities.map(c => [Math.hypot(c.x - mx, c.y - my), c]).sort((a, b) => a[0] - b[0]);
      if (d.length > 1 && Math.abs(d[0][0] - d[1][0]) < 0.8 && d[0][1].reg !== d[1][1].reg && d[0][1].id === pc.city) borders.push([p, q]);
    }));
    const regLab = {};
    D.REGIONS.forEach(r => { const ps = pieces.filter(p => p.reg === r.id); let A = 0, X = 0, Y = 0; ps.forEach(p => { const a = Math.abs(polyArea(p.pts)), c = polyCentroid(p.pts); A += a; X += c[0] * a; Y += c[1] * a; }); if (A) regLab[r.id] = [X / A, Y / A]; });
    atlasCache = { G, P, W, H, polys, cities, pieces, borders, regLab, city: id => cities.find(c => c.id === id), path: pts => 'M' + pts.map(p => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join('L') + 'Z' };
    return atlasCache;
  }
  const ATLAS_LAYERS = [
    ['politique', 'Opinion', 'opinion', 'Qui vote pour vous ?'],
    ['transports', 'Transports', 'transports', 'Où ça bouchonne ?'],
    ['economie', 'Emplois', 'industrie', 'Où sont les emplois ?'],
    ['energie', 'Énergie', 'energie', 'D’où vient l’électricité ?'],
    ['climat', 'Climat', 'climat', 'Où frappe le climat ?']
  ];
  const REG_TONES = ['var(--atl-land-a)', 'var(--atl-land-b)'];
  function atlasDefault(A) { const x0 = 40, y0 = 90 - 150, w = A.W - 80, h = A.H - 180 + 150 + 110; return { x: x0, y: y0, w, h }; }
  function atlasVB(A) { const v = ui.mapVB; return v && v.w ? v : atlasDefault(A); }
  function atlasRatio(A) { const d = atlasDefault(A); return d.h / d.w; }
  function bcands(build) {
    const T0 = M.BUILD[build.type]; if (!T0) return null;
    const needB = T0.link && build.a && !build.b; if (build.a && !needB) return null;
    const key = build.type + ':' + (needB ? build.a : '');
    if (!ui.bcache || ui.bcache.key !== key || ui.bcache.turn !== S.turn) ui.bcache = { key, turn: S.turn, list: M.buildCands(S, build.type, needB ? build.a : null) };
    return ui.bcache;
  }
  function viewAtlas() {
    const A = atlasGeo(), T = M.territoryStats(S), B = M.buildStats(S), layer = ui.atlasLayer || 'politique', metric = ui.terrMetric || 'vote';
    const L = ATLAS_LAYERS.find(x => x[0] === layer), vb = atlasVB(A), sel = ui.mapSel || null, build = ui.build || null;
    const situ = layer === 'politique' ? regionMetric(metric) : null;
    if (build && build.type) bcands(build);
    const pl = M.poll(S), regIdx = Object.fromEntries(D.REGIONS.map((r, k) => [r.id, k]));
    const tip = (...l) => `data-tip="${esc(l.filter(Boolean).join('|'))}"`;
    let g = `<defs>
      <linearGradient id="atl-sea" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--atl-sea-a)"/><stop offset="1" stop-color="var(--atl-sea-b)"/></linearGradient>
      <radialGradient id="atl-relief-g"><stop offset="0" stop-color="var(--atl-relief)" stop-opacity=".55"/><stop offset=".7" stop-color="var(--atl-relief)" stop-opacity=".18"/><stop offset="1" stop-color="var(--atl-relief)" stop-opacity="0"/></radialGradient>
      <pattern id="atl-hatch" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(35)"><line x1="0" y1="0" x2="0" y2="7" stroke="var(--atl-relief)" stroke-width="1.4"/></pattern>
      <clipPath id="atl-land">${A.polys.map(p => `<path d="${A.path(p)}"/>`).join('')}</clipPath>
      <marker id="atl-arr" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="4" markerHeight="4" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="var(--atl-ink)"/></marker>
    </defs>`;
    g += `<rect x="${-A.W}" y="${-A.H}" width="${A.W * 3}" height="${A.H * 3}" fill="url(#atl-sea)" class="atl-bg" data-action="map-clear"/>`;
    { const gr = []; for (let lon = Math.floor(A.lon0 ?? -10); lon <= (A.lon1 ?? 20); lon += 2) { const [x1, y1] = A.P(lon, 60), [x2, y2] = A.P(lon, 30); gr.push(`M${x1.toFixed(0)},${y1.toFixed(0)}L${x2.toFixed(0)},${y2.toFixed(0)}`); } for (let lat = 32; lat <= 58; lat += 2) { const [x1, y1] = A.P(-15, lat), [x2, y2] = A.P(25, lat); gr.push(`M${x1.toFixed(0)},${y1.toFixed(0)}L${x2.toFixed(0)},${y2.toFixed(0)}`); } g += `<path d="${gr.join('')}" class="atl-grat"/>`; }
    // halo côtier en trois traits, puis les terres
    g += A.polys.map(p => `<path d="${A.path(p)}" class="atl-coast c3"/><path d="${A.path(p)}" class="atl-coast c2"/><path d="${A.path(p)}" class="atl-coast c1"/>`).join('');
    const regCol = id => situ ? situ.col(id) : REG_TONES[regIdx[id] % 2];
    // fiche de région au survol : ce qu'elle pense de vous, et ce qu'elle vous reprocherait le jour du vote
    const reE = M.regionEco(S), uN0 = reE.reduce((a, r) => a + r.u, 0) / reE.length, pN0 = reE.reduce((a, r) => a + r.price, 0) / reE.length, docs0 = S.phys ? (M.physStats(S).docs || null) : null;
    const regTipC = {};
    const regTip = rid => { const k = regIdx[rid], x = reE[k], nd = B.needs.filter(n => n.reg === rid), angry = nd.filter(n => S.turn - n.since >= 8 && n.type !== 'usine' && !M.needUnderway(S, n));
      const runN = B.list.filter(b => b.state === 'run' && (b.A.reg === rid || (b.B && b.B.reg === rid))).length, doneN = B.list.filter(b => b.state === 'done' && (b.A.reg === rid || (b.B && b.B.reg === rid))).length;
      const blame = angry.length ? 'l’abandon : ' + angry[0].text.toLowerCase() : x.u > uN0 + 1.5 ? 'le chômage (' + nf1.format(x.u) + ' %)' : x.price > pN0 * 1.15 ? 'le prix du logement' : nd.length ? nd[0].text.toLowerCase() : null;
      return `data-tip="${esc([D.REGIONS[k].name, (situ && metric !== 'vote' ? situ.val(rid) + ' · ' : '') + 'Vote pour vous ' + pct(pl.byRegion[k]), 'Chômage ' + nf1.format(x.u) + ' %' + (Math.abs(x.u - uN0) > 0.3 ? (x.u > uN0 ? ' (au-dessus de la moyenne)' : ' (sous la moyenne)') : ''), nd.length ? 'Attentes : ' + nd.length + (angry.length ? ', dont ' + angry.length + ' en colère' : '') : 'Pas d’attente particulière', runN || doneN ? 'Vos chantiers : ' + (runN ? runN + ' en cours' : '') + (runN && doneN ? ', ' : '') + (doneN ? doneN + ' inaugurés' : '') : 'Aucun chantier de votre part', blame ? '⚠ Vous reprocherait : ' + blame : '✓ Rien de grave à vous reprocher'].join('|'))}"`; };
    g += A.pieces.map(pc => `<path d="${A.path(pc.pts)}" fill="${regCol(pc.reg)}" class="atl-reg ${sel && sel.t === 'region' && sel.id === pc.reg ? 'sel' : ''}" data-action="map-sel" data-t="region" data-id="${pc.reg}" ${regTipC[pc.reg] || (regTipC[pc.reg] = regTip(pc.reg))}/>`).join('');
    // relief et fleuves
    g += `<g clip-path="url(#atl-land)" class="atl-relief">${(A.G.relief || []).map(([n, lon, lat, rx, ry]) => { const [x, y] = A.P(lon, lat), [x2] = A.P(lon + rx, lat), [, y2] = A.P(lon, lat - ry); return `<ellipse cx="${x.toFixed(0)}" cy="${y.toFixed(0)}" rx="${Math.abs(x2 - x).toFixed(0)}" ry="${Math.abs(y2 - y).toFixed(0)}" fill="url(#atl-relief-g)"/>`; }).join('')}</g>`;
    g += (A.G.rivers || []).map(([n, pts]) => `<path d="M${pts.map(p => A.P(p[0], p[1]).map(v => v.toFixed(1)).join(',')).join('L')}" class="atl-river"><title>${esc(n)}</title></path>`).join('');
    g += A.borders.map(([p, q]) => `<line x1="${p[0].toFixed(1)}" y1="${p[1].toFixed(1)}" x2="${q[0].toFixed(1)}" y2="${q[1].toFixed(1)}" class="atl-border"/>`).join('');
    g += A.polys.map(p => `<path d="${A.path(p)}" class="atl-outline"/>`).join('');
    // noms des régions et des massifs, en filigrane
    g += Object.entries(A.regLab).map(([id, [x, y]]) => `<text x="${x.toFixed(0)}" y="${y.toFixed(0)}" class="atl-reglab">${esc((D.REGIONS[regIdx[id]].short || D.REGIONS[regIdx[id]].name).toUpperCase())}</text>`).join('');
    g += (A.G.relief || []).map(([n, lon, lat]) => { const [x, y] = A.P(lon, lat); return `<text x="${x.toFixed(0)}" y="${(y + 4).toFixed(0)}" class="atl-mtn lod2">${esc(n)}</text>`; }).join('');
    g += A.G.links.map(([nb, lon, lat]) => { const [x, y] = A.P(lon, lat); return `<text x="${x.toFixed(0)}" y="${y.toFixed(0)}" class="atl-nb">${esc(((D.REAL_NB[nb] || {}).name || nb).toUpperCase())}</text>`; }).join('');
    const xy = id => { if (id && id[0] === '@') { const l = A.G.links.find(x => x[0] === id.slice(1)); return l ? A.P(l[1], l[2]) : null; } const c = A.city(id); return c ? [c.x, c.y] : null; };
    const seg = (a, b) => { const p = xy(a), q = xy(b); return p && q ? `M${p[0].toFixed(1)},${p[1].toFixed(1)}L${q[0].toFixed(1)},${q[1].toFixed(1)}` : ''; };
    const particles = (d, n, dur, cls) => Array.from({ length: n }, (_, i) => `<circle class="atl-pt ${cls}" r="2.6"><animateMotion dur="${dur.toFixed(1)}s" begin="${(-i * dur / n).toFixed(2)}s" repeatCount="indefinite" path="${d}"/></circle>`).join('');
    const congOf = id => (T.cong.find(c => c.id === id) || { v: 0.4 }).v;
    const done = B.list.filter(x => x.state === 'done'), run = B.list.filter(x => x.state === 'run');
    // réseaux
    if (layer === 'transports' || layer === 'economie') {
      const cond = T.net ? T.net.cond : 0.72;
      A.G.roads.forEach(([a, b]) => { const d = seg(a, b); if (!d) return; const cg = Math.max(congOf(a), congOf(b)); g += `<path d="${d}" class="atl-case road"/><path d="${d}" class="atl-road ${cond < 0.55 ? 'bad' : cond < 0.66 ? 'worn' : ''}" ${tip('Autoroute ' + A.city(a).name + ' – ' + A.city(b).name, cond < 0.6 ? 'Réseau mal entretenu' : '')}/>`; if (layer === 'transports') g += particles(d, 2, 5 + cg * 9, cg > 0.5 ? 'jam' : cg > 0.42 ? 'busy' : 'road'); });
      A.G.rail.forEach(([a, b]) => { const d = seg(a, b); if (!d) return; g += `<path d="${d}" class="atl-case rail"/><path d="${d}" class="atl-rail" ${tip('Ligne à grande vitesse', A.city(a).name + ' – ' + A.city(b).name)}/>`; if (layer === 'transports') g += particles(d, 1, 3.2, 'rail'); });
      done.filter(x => x.T.link).forEach(x => { const d = seg(x.a, x.b); g += `<path d="${d}" class="atl-${x.type === 'lgv' ? 'rail' : 'road'} built" ${tip(x.T.name + ' ' + x.A.name + ' – ' + x.B.name, 'Mise en service ' + M.quarterLabel(x.end))}/>`; if (layer === 'transports') g += particles(d, 1, 3.4, x.type === 'lgv' ? 'rail' : 'road'); });
      (T.net ? T.net.inc : []).filter(x => x.turn >= S.turn - 4).forEach(x => { const p = xy(x.a), q = xy(x.b); if (!p || !q) return; g += `<g class="atl-inc" transform="translate(${((p[0] + q[0]) / 2).toFixed(1)},${((p[1] + q[1]) / 2).toFixed(1)})" ${tip('Incident sur le réseau', x.text)}><circle r="8"/><path d="M-3.2,-3.2L3.2,3.2M3.2,-3.2L-3.2,3.2"/></g>`; });
      if (layer === 'transports' && T.freight) { const mx = Math.max(...T.freight.rows.map(r => r.v), 1); T.freight.rows.forEach(r => { const c = A.city(r.id); if (!c) return; const dx = c.x - A.W / 2, dy = c.y - A.H / 2, dl = Math.hypot(dx, dy) || 1, ex = c.x + dx / dl * 60, ey = c.y + dy / dl * 60, d = `M${c.x.toFixed(1)},${c.y.toFixed(1)}L${ex.toFixed(1)},${ey.toFixed(1)}`; g += `<path d="${d}" class="atl-sea-route ${T.freight.load > 1 ? 'sat' : ''}" stroke-width="${(1.5 + 4 * r.v / mx).toFixed(1)}" ${tip('Port de ' + r.name, 'Environ ' + mdf(r.v) + ' d’exportations par an', T.freight.load > 1 ? 'Port saturé : les exportations ralentissent' : '')}/>` + particles(d, 2, 4, 'ship'); }); }
    }
    // grands projets nationaux
    if (layer === 'transports' || layer === 'energie' || layer === 'economie') T.proj.forEach(p => {
      if ((layer === 'energie') !== (p.id === 'reacteurs' || p.id === 'stockage')) return;
      const cls = p.state === 'done' ? 'done' : p.state === 'run' ? 'run' : p.state ? 'plan' : 'idea', st = p.state ? PSTATE[p.state] : 'Projet possible';
      const at = `data-action="map-sel" data-t="project" data-id="${p.id}" ${tip(p.name, st + (p.state === 'run' ? ' · ' + Math.round(Math.min(1, p.prog) * 100) + ' %' : ''), 'Cliquer pour décider')}`;
      if (p.geo.line) { const pts = p.geo.line.map(xy).filter(Boolean); if (pts.length < 2) return; const d = 'M' + pts.map(q => q.map(v => v.toFixed(1)).join(',')).join('L'); g += `<path d="${d}" class="atl-proj ${cls} ${sel && sel.id === p.id ? 'sel' : ''}" ${at}/>`; if (p.state === 'run') { const Ln = polyLen(pts); g += `<path d="${d}" class="atl-proj prog" stroke-dasharray="${(Ln * Math.min(1, p.prog)).toFixed(0)} 9999" ${at}/>`; } }
      if (p.geo.ring) { const c = A.city(p.geo.ring); if (c) g += `<circle cx="${c.x}" cy="${c.y}" r="${16 + Math.sqrt(c.pop) * 5}" class="atl-proj ring ${cls}" ${at}/>${p.state === 'run' ? `<circle cx="${c.x}" cy="${c.y}" r="${16 + Math.sqrt(c.pop) * 5}" class="atl-proj ring prog" pathLength="100" stroke-dasharray="${Math.round(Math.min(1, p.prog) * 100)} 100" ${at}/>` : ''}`; }
      if (p.geo.city) { const c = A.city(p.geo.city); if (c) g += `<rect x="${c.x + 8}" y="${c.y - 20}" width="12" height="12" rx="3" class="atl-proj pin ${cls}" ${at}/>`; }
      if (p.geo.sites) p.geo.sites.forEach(n => { const pp = (A.G.plants || []).find(q => q[0] === n); const c = pp ? A.P(pp[1], pp[2]) : null; if (c) g += `<circle cx="${c[0]}" cy="${c[1]}" r="13" class="atl-proj site ${cls}" ${at}/>`; });
    });
    // chantiers lancés sur la carte
    run.forEach(x => { const at = `data-action="map-sel" data-t="build" data-id="${x.id}" ${tip(x.T.name + (x.B ? ' ' + x.A.name + ' – ' + x.B.name : ' de ' + x.A.name), 'Chantier · ' + Math.round(x.prog * 100) + ' %' + (x.delays ? ' · ' + x.delays + ' retard(s)' : ''))}`;
      if (x.T.link) { const d = seg(x.a, x.b); g += `<path d="${d}" class="atl-proj run" ${at}/>`; const pts = [xy(x.a), xy(x.b)]; g += `<path d="${d}" class="atl-proj prog" stroke-dasharray="${(polyLen(pts) * x.prog).toFixed(0)} 9999" ${at}/>`; }
      g += `<g transform="translate(${(x.T.link ? (xy(x.a)[0] + xy(x.b)[0]) / 2 : xy(x.a)[0] + 12).toFixed(1)},${(x.T.link ? (xy(x.a)[1] + xy(x.b)[1]) / 2 : xy(x.a)[1] - 14).toFixed(1)})" class="atl-crane" ${at}><circle r="9"/><path d="M-4,4V-4H4M-4,-4L1,1M0,-4V0"/></g>`; });
    done.filter(x => !x.T.link).forEach(x => { const c = A.city(x.a); g += `<g transform="translate(${(c.x + 12).toFixed(1)},${(c.y - 14).toFixed(1)})" class="atl-done-b" data-action="map-sel" data-t="build" data-id="${x.id}" ${tip(x.T.name + ' de ' + c.name, 'En service depuis ' + M.quarterLabel(x.end))}><rect x="-8" y="-8" width="16" height="16" rx="4"/><text y="4" text-anchor="middle">${{ hopital: '+', universite: 'U', port: '⚓', eolien: '≋', digue: '▲' }[x.type] || '•'}</text></g>`; });
    // énergie
    if (layer === 'energie') {
      const Ph = M.physStats(S), alive = Ph ? Ph.fleet.filter(r => r.size === 1).length : 0; let left = alive; const out = {}; [...(A.G.plants || [])].sort((a, b) => b[4] - a[4]).forEach(p => { const n = Math.min(p[3], left); out[p[0]] = n; left -= n; });
      const big = A.cities.filter(c => c.pop >= 1);
      (A.G.plants || []).forEach(p => { const [x, y] = A.P(p[1], p[2]), n = out[p[0]] ?? p[3], near = [...big].sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y))[0];
        if (n > 0 && near) { const d = `M${x.toFixed(1)},${y.toFixed(1)}L${near.x.toFixed(1)},${near.y.toFixed(1)}`; g += `<path d="${d}" class="atl-line"/>` + particles(d, 2, 2.6, 'elec'); }
        g += `<g transform="translate(${x.toFixed(1)},${y.toFixed(1)})" class="atl-plant ${n === 0 ? 'off' : n < p[3] ? 'part' : ''}" data-action="map-sel" data-t="plant" data-id="${esc(p[0])}" ${tip('Centrale de ' + p[0], n + ' réacteur' + (n > 1 ? 's' : '') + ' en service sur ' + p[3], 'Mise en service vers ' + p[4])}><circle r="${(5 + Math.max(n, 0.5) * 1.6).toFixed(1)}"/><text y="3.5" text-anchor="middle">${n || '×'}</text></g>`; });
      const el = T.elec, ex = el && el.revenue > 0.05, im = el && el.surplus < -0.01;
      A.G.links.forEach(([nb, lon, lat]) => { const [x, y] = A.P(lon, lat), cap = A.cities[0], dx = cap.x - x, dy = cap.y - y, dl = Math.hypot(dx, dy) || 1, ix = x + dx / dl * 70, iy = y + dy / dl * 70; if (!ex && !im) return; const d = ex ? `M${ix.toFixed(1)},${iy.toFixed(1)}L${x.toFixed(1)},${y.toFixed(1)}` : `M${x.toFixed(1)},${y.toFixed(1)}L${ix.toFixed(1)},${iy.toFixed(1)}`; g += `<path d="${d}" class="atl-line link" marker-end="url(#atl-arr)" ${tip(ex ? 'Exportations d’électricité' : 'Importations d’électricité', (D.REAL_NB[nb] || {}).name || nb)}/>` + particles(d, 3, 2.2, 'elec'); });
    }
    // climat
    if (layer === 'climat') (B.zones || []).forEach(z => { const c = A.city(z.city); if (!c) return; const prot = B.protect[z.id], hit = (B.zoneHit[z.id] ?? -99) >= S.turn - 8;
      g += `<g transform="translate(${c.x.toFixed(1)},${c.y.toFixed(1)})" class="atl-zone ${prot ? 'prot' : hit ? 'hit' : ''}" data-action="map-sel" data-t="zone" data-id="${z.id}" ${tip(z.name, 'Risque : ' + z.types.map(t => ({ inondation: 'inondations', canicule: 'canicules', secheresse: 'sécheresses', incendies: 'incendies' })[t]).join(', '), prot ? 'Protégée' : hit ? 'Frappée récemment, sans protection' : 'Non protégée')}><circle r="44" class="halo"/><circle r="22" class="core"/></g>`; });
    // économie : entreprises, implantations, investisseur
    if (layer === 'economie') {
      T.firms.filter(f => !f.dead).forEach((f, i) => { const reg = Object.entries(f.reg || {}).sort((a, b) => b[1] - a[1])[0]; if (!reg) return; const c = A.cities.filter(x => x.reg === reg[0] && !x.minor).sort((a, b) => b.pop - a.pop)[0]; if (!c) return;
        const an = i * 2.4, rr = 22 + (i % 3) * 11, x = c.x + Math.cos(an) * rr, y = c.y + Math.sin(an) * rr, R = Math.min(18, 5 + Math.sqrt((f.jobs || 1000) / 1000) * 1.6);
        g += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${R.toFixed(1)}" fill="${STAGE_COL[f.stage] || 'var(--muted)'}" class="atl-firm ${f.ev ? 'alert' : ''}" data-action="open-firm" data-id="${f.id}" ${tip(f.name, (M.STAGES[f.stage] || '') + ' · ' + nf0.format(f.jobs || 0) + ' emplois', f.ev ? 'Difficultés en cours' : '')}/>`; });
      T.invest.sites.forEach(x => { const c = A.city(x.city); if (c) g += `<path transform="translate(${c.x - 16},${c.y - 30}) scale(1.4)" d="M8,0l2.4,5 5.6,.8-4,3.9.9,5.5-4.9-2.6-4.9,2.6.9-5.5-4-3.9 5.6-.8z" class="atl-site" ${tip(x.kind + ' à ' + c.name, nf0.format(x.jobs) + ' emplois · ' + M.quarterLabel(x.turn))}/>`; });
      if (T.invest.offer) T.invest.offer.cands.forEach(c0 => { const c = A.city(c0.id); if (c) g += `<g transform="translate(${c.x},${c.y})" class="atl-cand ${ui.investCity === c.id ? 'on' : ''}" data-action="invest-city" data-id="${c.id}" ${tip('Site candidat : ' + c.name, 'Chances : ' + pct(c0.odds[1]) + ' avec des aides moyennes')}><circle r="30" class="pulse"/><circle r="18"/></g>`; });
    }
    if (layer === 'politique' && metric === 'migrations') {
      const cen = id => A.cities.filter(c => c.reg === id && !c.minor).sort((a, b) => b.pop - a.pop)[0];
      T.mig.flows.forEach(f => { const a = cen(f.from), b = cen(f.to); if (!a || !b) return; const mx = (a.x + b.x) / 2 + (b.y - a.y) * 0.18, my = (a.y + b.y) / 2 - (b.x - a.x) * 0.18, d = `M${a.x.toFixed(1)},${a.y.toFixed(1)}Q${mx.toFixed(1)},${my.toFixed(1)} ${b.x.toFixed(1)},${b.y.toFixed(1)}`;
        g += `<path d="${d}" class="atl-mig" stroke-width="${(2 + f.n / 18).toFixed(1)}" marker-end="url(#atl-arr)" ${tip(D.REGIONS[regIdx[f.from]].name + ' → ' + D.REGIONS[regIdx[f.to]].name, 'Environ ' + nf0.format(f.n) + ' 000 habitants par an')}/>` + particles(d, 3, 4, 'mig'); });
    }
    // villes : taille selon la population réelle de leur région, halo quand la tension monte
    const re = M.regionEco(S), uNat = re.reduce((a, r) => a + r.u, 0) / re.length;
    const buildPick = build && build.type ? M.BUILD[build.type] : null;
    const eligible = c => !buildPick || (buildPick.port ? c.port : buildPick.zone ? (B.zones || []).some(z => z.city === c.id) : true);
    A.cities.filter(c => !c.minor).forEach((c, i) => {
      const k = regIdx[c.reg], pop = c.pop * ((B.regPop || {})[c.reg] ?? 1), r = 3.2 + Math.sqrt(pop) * 2.4;
      const tense = congOf(c.id) > 0.5 || (re[k] && re[k].u > uNat + 2);
      const lod = i === 0 || c.pop >= 1.5 ? '' : c.pop >= 0.7 ? 'lod2' : 'lod3';
      const isSel = sel && sel.t === 'city' && sel.id === c.id, isBuild = build && (build.a === c.id || build.b === c.id);
      g += `<g class="atl-city ${i === 0 ? 'cap' : ''} ${tense && layer !== 'energie' ? 'tense' : ''} ${isSel || isBuild ? 'sel' : ''} ${buildPick && !eligible(c) ? 'dim' : ''} ${buildPick && eligible(c) ? 'pick' : ''}" transform="translate(${c.x.toFixed(1)},${c.y.toFixed(1)})" data-action="map-sel" data-t="city" data-id="${c.id}" ${tip(c.name, nf1.format(pop) + ' M d’habitants', layer === 'transports' ? 'Transports : ' + Math.round(congOf(c.id) * 100) + (congOf(c.id) > 0.5 ? ' (saturés)' : '') : re[k] ? 'Chômage de la région : ' + nf1.format(re[k].u) + ' %' : '', buildPick ? (eligible(c) ? 'Cliquer pour choisir' : 'Non disponible') : '')}>
        ${tense && layer !== 'energie' ? `<circle r="${(r + 9).toFixed(1)}" class="halo"/>` : ''}<circle r="${r.toFixed(1)}" class="dot"/>
        <text x="${(r + 4).toFixed(1)}" y="4" class="atl-clab ${lod}">${esc(c.name)}</text></g>`;
    });
    if (build && build.type && (!build.a || (M.BUILD[build.type].link && !build.b)) && ui.bcache) ui.bcache.list.forEach((x, i) => { const c = A.city(build.a && M.BUILD[build.type].link ? x.b : x.a); if (c) g += `<g class="atl-rank" transform="translate(${c.x.toFixed(1)},${c.y.toFixed(1)})" data-action="map-sel" data-t="city" data-id="${c.id}"><circle r="15" class="pulse"/><circle r="11"/><text y="4">${i + 1}</text></g>`; });
    if (build && build.a && build.type && M.BUILD[build.type].link && !build.b) { const c = A.city(build.a); if (c) g += `<g class="atl-rank from" transform="translate(${c.x.toFixed(1)},${c.y.toFixed(1)})"><circle r="11"/><text y="4">A</text></g>`; }
    // événements récents et replay
    const recent = T.ev.filter(e => e.turn >= S.turn - 1), rp = ui.replay && ui.replay.items[ui.replay.i];
    recent.forEach((e, i) => { const [x, y] = A.P(e.lon, e.lat); g += `<g class="atl-ev ${e.type === 'crise' || e.type === 'vote-ko' ? 'bad' : 'good'}" transform="translate(${(x - 10 + (i % 3) * 4).toFixed(1)},${(y + 10 + (i % 2) * 4).toFixed(1)})" ${tip(e.place, e.text)}><circle r="12" class="pulse"/><circle r="5"/></g>`; });
    if (rp) { const [x, y] = A.P(rp.lon, rp.lat); g += `<g class="atl-focus" transform="translate(${x.toFixed(1)},${y.toFixed(1)})"><circle r="60"/><circle r="28"/></g>`; }
    // panneaux
    const kpis = atlasKpis(layer, T, B);
    return `<div class="atlas" data-layer="${layer}" style="--u:${(vb.w / A.W).toFixed(3)}">
      <svg class="atlas-svg ${build ? 'building' : ''}" viewBox="${vb.x.toFixed(1)} ${vb.y.toFixed(1)} ${vb.w.toFixed(1)} ${vb.h.toFixed(1)}" data-w="${A.W.toFixed(0)}" data-h="${A.H.toFixed(0)}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Carte du pays">${g}</svg>
      <header class="atl-top"><div class="atl-tabs">${[['carte', 'Carte'], ['regions', 'Régions'], ['population', 'Population']].map(([k, l]) => `<button class="${k === 'carte' ? 'on' : ''}" data-action="pays-tab" data-id="${k}">${l}</button>`).join('')}<button data-action="en-open">${I('energie')} Énergie</button></div>
        <div class="atl-q"><span class="atl-q-ic">${I(L[2])}</span><div><b>${esc(L[3])}</b><div class="atl-kpis">${kpis.map(k => k[3] ? `<button class="atl-kpi-b" data-action="${k[3]}" title="Voir le détail"><small>${esc(k[0])}</small><b class="${k[2] || ''}">${esc(k[1])} ›</b></button>` : `<span><small>${esc(k[0])}</small><b class="${k[2] || ''}">${esc(k[1])}</b></span>`).join('')}</div>
          ${layer === 'politique' ? `<div class="atl-metrics">${[['vote', 'Vote'], ['pouvoir', 'Pouvoir local'], ['chomage', 'Chômage'], ['logement', 'Logement'], ['medecins', 'Médecins'], ['migrations', 'Migrations']].map(([k, l]) => `<button class="${k === metric ? 'on' : ''}" data-action="terr-metric" data-id="${k}">${l}</button>`).join('')}</div>` : ''}</div></div>
        <button class="atl-hot adv-b ${ui.mapPanel === 'advice' ? 'on' : ''}" data-action="map-panel" data-id="advice">${I('target')}<span>Que construire ?</span></button>
        <button class="atl-hot ${ui.mapPanel === 'hot' ? 'on' : ''}" data-action="map-panel" data-id="hot">${I('alert')}<span>Points chauds</span>${(n => n ? `<b>${n}</b>` : '')(M.pendingUnseen(S))}</button></header>
      <nav class="atl-layers">${ATLAS_LAYERS.map(([k, l, ic]) => `<button class="${k === layer ? 'on' : ''}" data-action="atlas-layer" data-id="${k}" title="${esc(ATLAS_LAYERS.find(x => x[0] === k)[3])}">${I(ic)}<span>${l}</span></button>`).join('')}
        <span class="atl-sep"></span><button class="build ${build ? 'on' : ''}" data-action="map-build">${I('infrastructures')}<span>Construire</span><b>${run.length}/${B.max}</b></button></nav>
      <div class="atl-zoom"><button data-action="map-zoom" data-id="in" aria-label="Zoomer">${I('plus')}</button><button data-action="map-zoom" data-id="out" aria-label="Dézoomer">${I('minus')}</button><button data-action="map-zoom" data-id="reset" aria-label="Recentrer">${I('target')}</button></div>
      ${atlasLegend(layer, situ)}
      ${atlasPanel(T, B)}
      ${atlasPoll(pl)}
      ${atlasFeed(T)}
      ${rp ? `<div class="atl-replay"><span class="label">Ce trimestre · ${ui.replay.i + 1} / ${ui.replay.items.length} · ${esc(rp.place)}</span><p>${esc(rp.text)}</p><div><button class="btn sm" data-action="replay-next">Suivant</button><button class="btn sm ghost" data-action="replay-stop">Passer</button></div></div>` : ''}
    </div>`;
  }
  function atlasKpis(layer, T, B) {
    const pl = M.poll(S);
    if (layer === 'transports') { const worst = [...T.cong].sort((a, b) => b.v - a.v)[0]; return [['Ville la plus saturée', worst ? worst.name + ' · ' + Math.round(worst.v * 100) : '—', worst && worst.v > 0.5 ? 'bad' : ''], ['État des réseaux', T.net ? Math.round(T.net.cond * 100) + ' / 100' : '—', T.net && T.net.cond < 0.6 ? 'bad' : ''], ['Charge des ports', T.freight ? Math.round(T.freight.load * 100) + ' %' : '—', T.freight && T.freight.load > 1 ? 'bad' : T.freight && T.freight.load > 0.95 ? 'warn' : '', 'map-ports']]; }
    if (layer === 'energie') { const P = M.physStats(S); return P ? [['Réacteurs en service', String(P.fleet.length)], ['Marge en hiver', (P.margin >= 0 ? '+' : '−') + Math.round(Math.abs(P.margin) * 100) + ' %', P.margin < 0 ? 'bad' : ''], ['Coût de production', nf0.format(P.price.value) + ' €/MWh']] : []; }
    if (layer === 'economie') { const re = M.regionEco(S), w = [...re].sort((a, b) => b.u - a.u)[0]; return [['Chômage le plus haut', D.REGIONS.find(r => r.id === w.id).short + ' · ' + nf1.format(w.u) + ' %', 'bad'], ['Implantations obtenues', String(T.invest.sites.length)], ['Investisseur en attente', T.invest.offer ? 'oui' : 'non', T.invest.offer ? 'good' : '']]; }
    if (layer === 'climat') { const z = B.zones || []; return [['Zones à risque', String(z.length)], ['Protégées', String(z.filter(x => B.protect[x.id]).length)], ['Frappées depuis deux ans', String(z.filter(x => (B.zoneHit[x.id] ?? -99) >= S.turn - 8).length), 'bad']]; }
    const held = M.locStats(S); return [['Intentions de vote', pct(pl.value), pl.value >= 0.5 ? 'good' : 'bad'], ['Régions favorables', pl.byRegion.filter(v => v >= 0.5).length + ' / ' + pl.byRegion.length], ['Régions tenues par votre camp', held ? held.held.n + ' / ' + held.regions.length : '—']];
  }
  function atlasLegend(layer, situ) {
    const items = layer === 'politique' ? situ.legend.map(([c, n]) => [`background:${c}`, n])
      : layer === 'transports' ? [['background:var(--atl-road)', 'Autoroutes'], ['background:var(--atl-rail)', 'Grande vitesse'], ['background:var(--accent)', 'Chantiers et projets'], ['background:#c0392b;border-radius:50%', 'Ville saturée ou en crise']]
      : layer === 'energie' ? [['background:#6d4fd1;border-radius:50%', 'Réacteurs en service'], ['background:#e3a21a', 'Flux d’électricité']]
      : layer === 'economie' ? Object.entries(STAGE_COL).map(([k, c]) => [`background:${c};border-radius:50%`, M.STAGES[k]]).concat([['background:var(--gold)', 'Implantation obtenue']])
      : [['background:#c0392b;border-radius:50%', 'Frappée, sans protection'], ['background:#2f8f5b;border-radius:50%', 'Protégée'], ['background:#b0905a;border-radius:50%', 'Zone à risque']];
    return `<div class="atl-legend">${items.map(([st, n]) => `<span><i style="${st}"></i>${esc(n)}</span>`).join('')}</div>`;
  }
  // les points chauds : ce qui demande votre attention, avec une piste
  // les points chauds : d'abord les décisions qui vous attendent (le même compte que la pastille de l'onglet), puis ce qu'il faut surveiller, par catégorie
  const HOT_CAT = { transports: ['transports', 'Transports et réseaux'], economie: ['industrie', 'Économie et emploi'], climat: ['climat', 'Climat et énergie'], politique: ['ballot', 'Politique locale'] };
  function atlasHot(T, B) {
    const dec = M.paysPending(S).map(p => ({ p, h: p.kind === 'offer' ? { ic: 'industrie', t: 'Un investisseur attend votre réponse', d: T.invest.offer ? T.invest.offer.kind + ', ' + nf0.format(T.invest.offer.jobs) + ' emplois' : p.text, sel: { t: 'offer' }, layer: 'economie' }
      : p.kind === 'project' ? { ic: 'infrastructures', t: (T.proj.find(x => x.id === p.id) || {}).name || 'Grand projet', d: p.text.split(' : ')[1] || p.text, sel: { t: 'project', id: p.id }, layer: 'transports' }
      : { ic: 'map', t: D.REGIONS.find(r => r.id === p.reg).name + ' s’impatiente', d: p.text.split(' : ').slice(1).join(' : ') || p.text, sel: { t: 'region', id: p.reg }, layer: 'politique' } })).map(({ p, h }) => { const fresh = !p.seen || (ui.hotNew && ui.hotNew.has(p.key)); if (fresh && ui.mapPanel === 'hot') { (ui.hotNew = ui.hotNew || new Set()).add(p.key); (S.pendSeen = S.pendSeen || {})[p.key] = S.turn; } return { ...h, fresh }; });
    const watch = [];
    B.needs.filter(n => n.type === 'usine').forEach(n => watch.push({ cat: 'economie', ic: 'industrie', t: D.REGIONS.find(r => r.id === n.reg).name + ' attend une usine', d: 'Rien à faire tout de suite : quand un investisseur se présentera, proposez-lui cette région', sel: { t: 'region', id: n.reg }, focus: n.city }));
    B.needs.filter(n => n.type !== 'usine' && M.needUnderway(S, n)).forEach(n => watch.push({ cat: 'politique', ic: 'check', t: D.REGIONS.find(r => r.id === n.reg).name + ' patiente', d: 'Chantier engagé : ' + n.text.charAt(0).toLowerCase() + n.text.slice(1), sel: { t: 'region', id: n.reg }, focus: n.city }));
    B.needs.filter(n => n.type !== 'usine' && !M.needUnderway(S, n) && S.turn - n.since >= 4 && S.turn - n.since < 8).sort((a, b) => a.since - b.since).slice(0, 3).forEach(n => watch.push({ cat: 'politique', ic: 'map', t: D.REGIONS.find(r => r.id === n.reg).name + ' attend', d: n.text, sel: { t: 'region', id: n.reg }, focus: n.city }));
    const pl = M.poll(S); D.REGIONS.forEach((r, k) => { if (Math.abs(pl.byRegion[k] - 0.5) < 0.025 && r.pop >= 8) watch.push({ cat: 'politique', ic: 'ballot', t: r.name + ' peut basculer', d: 'Un chantier ou une usine là-bas pèserait dans les urnes', sel: { t: 'region', id: r.id }, layer: 'politique' }); });
    const worst = [...T.cong].sort((a, b) => b.v - a.v)[0]; if (worst && worst.v > 0.5) watch.push({ cat: 'transports', ic: 'transports', t: worst.name + ' est saturée', d: 'Une ligne nouvelle ou une autoroute la désatureraient', sel: { t: 'city', id: worst.id }, layer: 'transports', focus: worst.id });
    if (T.freight && T.freight.load > 0.95) watch.push({ cat: 'transports', ic: 'exportations', t: T.freight.load > 1 ? 'Les ports sont saturés' : 'Les ports approchent de la saturation', d: 'Charge ' + Math.round(T.freight.load * 100) + ' % : une extension portuaire libérerait les exportations', sel: { t: 'ports' }, layer: 'transports' });
    if (T.net && T.net.cond < 0.62) watch.push({ cat: 'transports', ic: 'infrastructures', t: 'Les réseaux se dégradent', d: 'Augmentez l’entretien dans Grands travaux', act: 'open-policy', id: 'infrastructures' });
    const re = M.regionEco(S), uN = re.reduce((a, r) => a + r.u, 0) / re.length; re.filter(r => r.u > uN + 2).forEach(r => watch.push({ cat: 'economie', ic: 'emploi', t: 'Chômage élevé : ' + D.REGIONS.find(x => x.id === r.id).name, d: nf1.format(r.u) + ' % : une ligne nouvelle ou une usine y aideraient', sel: { t: 'region', id: r.id }, layer: 'economie' }));
    (B.zones || []).filter(z => (B.zoneHit[z.id] ?? -99) >= S.turn - 8 && !B.protect[z.id]).forEach(z => watch.push({ cat: 'climat', ic: 'climat', t: z.name + ' reste exposée', d: 'Une protection climatique diviserait les dégâts par deux', sel: { t: 'zone', id: z.id }, layer: 'climat', focus: z.city }));
    const Ph = M.physStats(S); if (Ph && Ph.margin < 0.02) watch.push({ cat: 'climat', ic: 'energie', t: 'Risque de coupures cet hiver', d: 'Marge de production ' + (Ph.margin >= 0 ? '+' : '−') + nf0.format(Math.abs(Ph.margin) * 100) + ' % : un parc éolien ou solaire aiderait', layer: 'energie' });
    return { dec, watch };
  }
  function hotItem(h, key) { return `<button data-action="hot-go" data-k="${key}"><span class="ic">${I(h.ic)}</span><span><b>${esc(h.t)}${h.fresh ? ' <em class="hot-new">nouveau</em>' : ''}</b><small>${esc(h.d)}</small></span></button>`; }
  function atlasPoll(pl) {
    const open = !!ui.pollOpen, sh = S.pollShown ?? S.poll, h = S.history, prev = h.length > 1 ? (h[h.length - 2].pollShown ?? h[h.length - 2].poll) : sh;
    return `<div class="atl-poll ${open ? 'open' : ''}"><button data-action="map-poll"><small>Sondages</small><b class="${sh >= 0.5 ? 'good' : 'bad'}">${nf1.format(sh * 100)} %</b><span class="${sh >= prev ? 'good' : 'bad'}">${sh >= prev ? '▲' : '▼'} ${nf1.format(Math.abs(sh - prev) * 100)}</span>${I(open ? 'minus' : 'plus')}</button>
      ${open ? `<div class="atl-poll-b">${D.GROUPS.map(g0 => ({ g0, v: pl.byGroup[g0.id] })).sort((a, b) => a.v - b.v).slice(0, 4).map(x => `<div class="kv"><span>${esc(x.g0.name)}</span><b class="${x.v >= 0.5 ? 'good' : 'bad'}">${pct(x.v)}</b></div>`).join('')}<small class="muted">Les quatre groupes les plus hostiles</small></div>` : ''}</div>`;
  }
  function atlasFeed(T) {
    const ev = T.ev.slice(0, 8); if (!ev.length) return '';
    const fresh = ev.filter(e => e.turn >= S.turn - 1).length, open = !!ui.feedOpen;
    return `<div class="atl-feed ${open ? 'open' : ''}">${open ? `<div class="atl-feed-l">${ev.map(e => `<button class="${e.type === 'crise' || e.type === 'vote-ko' ? 'bad' : 'good'} ${e.turn >= S.turn - 1 ? 'new' : ''}" data-action="map-focus" data-lon="${e.lon}" data-lat="${e.lat}" title="${esc(e.text)}"><small>${esc(M.quarterLabel(e.turn))} · ${esc(e.place)}</small><span>${esc(e.text)}</span></button>`).join('')}</div>` : ''}
      <button class="atl-feed-b" data-action="map-feed">${I('newspaper')}<span>Actualité du pays</span>${fresh ? `<b>${fresh}</b>` : ''}${I(open ? 'minus' : 'plus')}</button></div>`;
  }

  // ------------------------------------------------------------------ conseiller : quoi construire, et pourquoi
  const ptx = v => (v >= 0 ? '+' : '−') + nf1.format(Math.abs(v) * 100) + ' pt';
  function impactBlock(X) {
    if (!X) return '';
    const yrs = nf1.format(X.q / 4);
    return `<div class="imp">
      <div class="imp-row head"><span>Ce que ça rapporte</span><span>Valeur</span></div>
      <div class="imp-row"><span>${I('ballot')} Vote national à l’inauguration</span><b class="${X.nat > 0.0005 ? 'good' : ''}">${ptx(X.nat)}</b></div>
      ${X.regs.map(r => `<div class="imp-row sub"><span>dans ${esc(r.name)} (aujourd’hui ${pct(r.now)})</span><b class="${r.d > 0.0005 ? 'good' : ''}">${ptx(r.d)}</b></div>`).join('')}
      <div class="imp-row"><span>${I('map')} Attentes de région satisfaites</span><b class="${X.needs.length ? 'good' : 'muted'}">${X.needs.length ? X.needs.length + ' · +2 capital chacune' : 'aucune'}</b></div>
      ${X.eco.map(e => `<div class="imp-row sub"><span>${esc(e)}</span><b class="good">${I('check')}</b></div>`).join('')}
      <div class="imp-row head"><span>Ce que ça coûte</span><span></span></div>
      <div class="imp-row"><span>${I('budget')} Coût total</span><b>${mdf(X.cost)}</b></div>
      <div class="imp-row sub"><span>soit par an pendant ${yrs} ans</span><b>${mdf(X.perYear)} · ${X.defPt < 0.1 ? X.defPt.toFixed(2).replace('.', ',') : nf1.format(X.defPt)} pt de déficit</b></div>
      <div class="imp-row"><span>${I('hourglass')} Inauguration</span><b class="${X.intime ? 'good' : 'bad'}">${X.intime ? `avant l’élection (dans ${yrs} ans)` : `après l’élection (dans ${yrs} ans)`}</b></div>
      ${X.hostile ? `<div class="imp-row"><span>${I('alert')} Région hostile traversée</span><b class="bad">retards probables</b></div>` : ''}
    </div>`;
  }
  function advicePanel(wrap) {
    const L = M.buildAdvice(S);
    if (!L.length) return wrap('Conseiller', 'Que construire ?', '<p class="small muted">Aucun chantier ne s’impose pour l’instant : les régions sont servies.</p>');
    const best = Math.max(...L.map(x => x.eff), 0.01);
    return wrap('Que construire ?', 'Conseiller · classé par efficacité', `<p class="small muted">Chaque piste est mesurée sur votre vrai sondage : voix gagnées à l’inauguration, attentes satisfaites, effets sur l’économie, rapportés à leur coût. Les chantiers inaugurés après l’élection comptent pour moitié.</p>
      <div class="adv-list">${L.map((x, i) => `<article class="adv ${i === 0 ? 'top' : ''}">
        <header><span class="adv-ic">${I(BUILD_IC[x.type])}</span><div><b>${esc(x.name)}</b><small>${esc(x.place)}</small></div><span class="adv-score" title="Efficacité relative"><i style="width:${(x.eff / best * 100).toFixed(0)}%"></i></span></header>
        <div class="adv-k"><span><small>Vote national</small><b class="${x.nat > 0.0005 ? 'good' : ''}">${ptx(x.nat)}</b></span><span><small>Coût</small><b>${mdf(x.cost)}</b></span><span><small>Prêt</small><b class="${x.intime ? 'good' : 'bad'}">${x.intime ? 'avant l’élection' : 'après'}</b></span></div>
        ${x.needs.length ? `<p class="adv-why">${I('check')} Répond à : ${esc(x.needs[0].text)}</p>` : x.regs.some(r => Math.abs(r.now - 0.5) < 0.05) ? `<p class="adv-why">${I('ballot')} Région qui peut basculer</p>` : ''}
        <button class="btn sm ${i === 0 ? 'primary' : ''}" data-action="adv-go" data-t="${x.type}" data-a="${x.a}" data-b="${x.b || ''}">Examiner ce chantier</button></article>`).join('')}</div>`);
  }
  // le panneau de droite : il n'existe que quand il a quelque chose à dire
  const BUILD_IC = { lgv: 'transports', autoroute: 'infrastructures', hopital: 'hopital', universite: 'universites', port: 'exportations', eolien: 'renouvelables', digue: 'adaptation' };
  function atlasPanel(T, B) {
    const sel = ui.mapSel, build = ui.build, close = `<button class="atl-x" data-action="map-clear" aria-label="Fermer">${I('close')}</button>`;
    const wrap = (title, kicker, body) => `<aside class="atl-panel"><div class="atl-ph"><div><small>${esc(kicker)}</small><h3>${esc(title)}</h3></div>${close}</div><div class="atl-pb">${body}</div></aside>`;
    if (build) {
      const steps = n => `<div class="bstep">${['Quoi', 'Où', 'Valider'].map((l, i) => `<span class="${i < n ? 'done' : i === n ? 'on' : ''}"><b>${i < n ? '✓' : i + 1}</b>${l}</span>`).join('<i></i>')}</div>`;
      if (!build.type) return wrap('Construire', 'Étape 1 sur 3', `${steps(0)}<div class="atl-blist">${Object.entries(M.BUILD).map(([k, b]) => { const c = b.cost ? b.cost : b.base + b.perKm * 300; return `<button class="atl-bt" data-action="build-type" data-id="${k}"><span class="ic">${I(BUILD_IC[k])}</span><span><b>${esc(b.name)}</b><small>${esc(b.desc)}</small><em class="bt-k">${b.link ? 'environ ' + mdf(c * S.gdp / (S.gdp0 || S.gdp)) + ' pour 300 km' : mdf(c * S.gdp / (S.gdp0 || S.gdp))} · ${nf0.format(b.q(300) / 4)} ans</em></span></button>`; }).join('')}
        <button class="atl-bt en" data-action="en-build" data-id=""><span class="ic">${I('energie')}</span><span><b>Centrales électriques</b><small>Nucléaire, éolien, solaire, gaz, batteries : dans le tableau de bord Énergie.</small></span></button></div>
        <p class="small muted">${plN(B.list.filter(x => x.state === 'run').length, 'chantier')} en cours sur ${B.max} possibles. Ils se paient en argent public, ajouté au déficit chaque année du chantier.</p>`);
      const T0 = M.BUILD[build.type];
      const needB = T0.link && build.a && !build.b, needA = !build.a;
      if (needA || needB) {
        bcands(build);
        const L = ui.bcache.list, best = Math.max(...L.map(x => x.eff), 0.01), A0 = build.a ? M.geoOf().cities.find(c => c.id === build.a) : null;
        return wrap(T0.name, `Étape 2 sur 3 · ${needB ? 'arrivée' : T0.link ? 'départ' : 'emplacement'}`, `${steps(1)}
          <p class="atl-step">${I('target')} ${needB ? `Depuis ${esc(A0.name)} : choisissez l’arrivée sur la carte ou parmi les meilleures destinations.` : T0.link ? 'Choisissez la ville de départ sur la carte, ou une suggestion.' : 'Choisissez l’emplacement : les meilleurs sont numérotés sur la carte.'}</p>
          ${L.length ? `<div class="bc-list">${L.map((x, i) => { const cid = needB ? x.b : x.a, c = M.geoOf().cities.find(q => q.id === cid); return `<button class="bc" data-action="map-sel" data-t="city" data-id="${cid}"><b class="bc-n">${i + 1}</b><span><b>${esc(c ? c.name : cid)}</b><small>${x.needs && x.needs.length ? '✓ répond à une attente · ' : ''}${ptx(x.nat)} de vote · ${mdf(x.cost)}${x.intime ? '' : ' · après l’élection'}</small></span><span class="bc-s"><i style="width:${(x.eff / best * 100).toFixed(0)}%"></i></span></button>`; }).join('')}</div>` : '<p class="small muted">Aucun emplacement utile pour l’instant.</p>'}
          <p class="small muted">${esc(T0.desc)}</p>
          <div class="atl-acts"><button class="btn sm ghost" data-action="build-type" data-id="">Changer de type</button>${needB ? `<button class="btn sm ghost" data-action="build-type" data-id="${build.type}">Autre départ</button>` : ''}</div>`);
      }
      const P = M.buildPreview(S, build.type, build.a, build.b);
      if (!P || P.error) return wrap(T0.name, 'Construire', `${steps(1)}<p class="bad">${esc(P ? P.error : 'Choix impossible.')}</p><button class="btn sm" data-action="build-type" data-id="${build.type}">Recommencer</button>`);
      const X = M.buildImpact(S, build.type, build.a, build.b);
      const regTxt = P.regs.map(r => { const L = M.locStats(S), x = L && L.regions.find(y => y.id === r); return x ? `${x.name} : ${x.stance === 'ami' ? 'amie, cofinance 15 %' : x.stance === 'hostile' ? 'hostile, risque de retards' : 'neutre'}` : ''; });
      return wrap(`${T0.name} ${P.B ? P.A.name + ' – ' + P.B.name : 'de ' + P.A.name}`, 'Étape 3 sur 3 · valider', `${steps(2)}
        ${P.exists ? '<p class="bad small">Ce chantier existe déjà ou est en cours.</p>' : ''}
        ${impactBlock(X)}
        <ul class="clean atl-checks">${regTxt.map(t2 => `<li>${I('map')} ${esc(t2)}</li>`).join('')}</ul>
        <div class="atl-acts"><button class="btn primary" data-action="build-go" ${P.exists ? 'disabled' : ''}>Lancer le chantier · ${mdf(P.cost)}</button><button class="btn sm ghost" data-action="build-type" data-id="${build.type}">Autre emplacement</button></div>`);
    }
    if (ui.mapPanel === 'advice') return advicePanel(wrap);
    if (ui.mapPanel === 'hot') {
      const H = atlasHot(T, B), cats = Object.keys(HOT_CAT).filter(c => H.watch.some(w => w.cat === c));
      return wrap('Points chauds', 'Ce qui demande votre attention', `
        <div class="hot-sec dec"><div class="hot-h">${I('alert')}<b>Décisions à prendre</b><em>${H.dec.length}</em></div>${H.dec.length ? `<div class="atl-hotlist">${H.dec.map((h, i) => hotItem(h, 'dec:' + i)).join('')}</div>` : '<p class="small muted">Aucune décision en attente.</p>'}</div>
        ${cats.map(c => `<div class="hot-sec"><div class="hot-h">${I(HOT_CAT[c][0])}<b>${HOT_CAT[c][1]}</b><em>${H.watch.filter(w => w.cat === c).length}</em></div><div class="atl-hotlist">${H.watch.map((h, i) => h.cat === c ? hotItem(h, 'watch:' + i) : '').join('')}</div></div>`).join('')}
        ${!cats.length ? '<p class="small muted">Rien d’autre à surveiller pour l’instant.</p>' : ''}`);
    }
    if (ui.atlasLayer === 'economie' && T.invest.offer && (!sel || sel.t === 'offer')) return investPanel(T, wrap);
    if (!sel && ui.atlasLayer === 'energie') return energyPanel(wrap);
    if (sel && sel.t === 'ports') return portsPanel(wrap);
    if (!sel) return '';
    const L = M.locStats(S), re = M.regionEco(S), pl = M.poll(S), regIdx = Object.fromEntries(D.REGIONS.map((r, k) => [r.id, k]));
    const regBlock = rid => { const k = regIdx[rid], r = L ? L.regions[k] : null, x = re[k]; const nd = B.needs.filter(n => n.reg === rid);
      return `<div class="atl-facts"><span><small>Vote pour vous</small><b class="${pl.byRegion[k] >= 0.5 ? 'good' : 'bad'}">${pct(pl.byRegion[k])}</b></span><span><small>Chômage</small><b>${nf1.format(x.u)} %</b></span><span><small>Logement</small><b>${nf0.format(x.price)}</b></span><span><small>Population</small><b>${(((B.regPop[rid] ?? 1) - 1) * 100 >= 0 ? '+' : '−') + nf1.format(Math.abs(((B.regPop[rid] ?? 1) - 1) * 100))} %</b></span></div>
        ${r ? `<div class="atl-pres" style="--pc:${r.partyObj.color}"><b>${esc(r.pres)}</b><small>${esc(L.C.title)} · ${esc(r.partyObj.short)}${r.gov ? ' · votre camp' : ''} · ${r.stance === 'ami' ? 'cofinance vos projets' : r.stance === 'hostile' ? 'hostile' : 'neutre'}</small></div>` : ''}
        <div class="label">Ses attentes</div>${nd.length ? `<ul class="clean atl-needs">${nd.map(n => { const uw = M.needUnderway(S, n), us = n.type === 'usine'; return `<li class="${uw ? 'good' : !us && S.turn - n.since >= 8 ? 'bad' : ''}"><span>${esc(n.text)}</span><small>${uw ? 'chantier en cours, la région patiente' : us ? 'attend un investisseur' : S.turn - n.since >= 8 ? 'la colère monte' : S.turn - n.since >= 4 ? 'depuis un an' : 'nouvelle'}</small></li>`; }).join('')}</ul>` : '<p class="small muted">Rien de pressant.</p>'}
        ${(B.regMem[rid] || 0) > 0.005 ? `<p class="small good">${I('ballot')} Vos chantiers lui laissent un bon souvenir : +${nf1.format(B.regMem[rid] * 100)} pt dans les urnes.</p>` : ''}`; };
    if (sel.t === 'region') { const k = regIdx[sel.id]; return wrap(D.REGIONS[k].name, 'Région', regBlock(sel.id) + `<div class="atl-acts"><button class="btn sm" data-action="regplan" data-id="${sel.id}">Plan régional · ${mdf(M.regionalPlanTerms(S, sel.id).cost)}</button><button class="btn sm ghost" data-action="explain-reg" data-id="${sel.id}">Fiche complète</button></div>`); }
    if (sel.t === 'city') {
      const c = M.geoOf().cities.find(x => x.id === sel.id); if (!c) return '';
      const cg = T.cong.find(x => x.id === c.id), firms = T.firms.filter(f => !f.dead && Object.entries(f.reg || {}).sort((a, b) => b[1] - a[1])[0]?.[0] === c.reg).slice(0, 4);
      const bs = B.list.filter(x => x.a === c.id || x.b === c.id);
      return wrap(c.name, D.REGIONS[regIdx[c.reg]].name, `${c.port ? (() => { const pr = (M.portStats(S) || { rows: [] }).rows.find(x => x.id === c.id); return pr ? `<button class="pt-city" data-action="map-ports">${I('exportations')}<span><b>Port : ${nf0.format(pr.load * 100)} % de sa capacité</b><small>${mdf(pr.traffic)} d’exportations par an · voir les ports et comment les agrandir</small></span><em>›</em></button>` : ''; })() : ''}${cg ? `<div class="atl-meter"><span>Transports</span><span class="meter ${cg.v > 0.5 ? 'lv-bad' : cg.v > 0.42 ? 'lv-mid' : 'lv-good'}"><i style="width:${cg.v * 100}%"></i></span><b>${cg.v > 0.5 ? 'saturés' : cg.v > 0.42 ? 'chargés' : 'fluides'}</b></div>` : ''}
        ${regBlock(c.reg)}
        ${firms.length ? `<div class="label">Employeurs du bassin</div><div class="atl-chips">${firms.map(f => `<button class="mini-chip" data-action="open-firm" data-id="${f.id}">${esc(f.name)}</button>`).join('')}</div>` : ''}
        ${bs.length ? `<div class="label">Chantiers</div>${bs.map(x => `<div class="kv"><span>${esc(x.T.name)}${x.B && x.B.id !== c.id ? ' vers ' + esc(x.B.name) : x.B ? ' vers ' + esc(x.A.name) : ''}</span><b>${x.state === 'done' ? 'en service' : Math.round(x.prog * 100) + ' %'}</b></div>`).join('')}` : ''}
        <div class="label">Construire ici</div><div class="atl-chips">${Object.entries(M.BUILD).filter(([k, b]) => !b.port || c.port).filter(([k, b]) => !b.zone || B.zones.some(z => z.city === c.id)).map(([k, b]) => `<button class="mini-chip" data-action="build-here" data-id="${k}" data-c="${c.id}">${I(BUILD_IC[k])} ${esc(b.short)}</button>`).join('')}</div>`);
    }
    if (sel.t === 'project') { const p = T.proj.find(x => x.id === sel.id); if (!p) return ''; return wrap(p.name, p.state ? PSTATE[p.state] : 'Projet possible', `${p.legacy ? `<p class="small muted">Lancé avant votre arrivée${p.delays ? `, déjà ${p.delays} retards et un coût multiplié par ${nf1.format(p.overrun)}` : ''}.</p>` : ''}${projectsBlock(p.host)}`); }
    if (sel.t === 'build') { const x = B.list.find(y => y.id === sel.id); if (!x) return ''; return wrap(`${x.T.name} ${x.B ? x.A.name + ' – ' + x.B.name : 'de ' + x.A.name}`, x.state === 'done' ? 'En service' : 'Chantier', `<div class="atl-meter"><span>Avancement</span><span class="meter lv-good"><i style="width:${Math.min(1, x.prog) * 100}%"></i></span><b>${Math.round(Math.min(1, x.prog) * 100)} %</b></div>
      <div class="atl-facts"><span><small>Coût</small><b>${mdf(x.cost)}</b></span><span><small>Lancé</small><b>${M.quarterLabel(x.start)}</b></span><span><small>${x.state === 'done' ? 'Mis en service' : 'Retards'}</small><b>${x.state === 'done' ? M.quarterLabel(x.end) : x.delays}</b></span></div><p class="small">${esc(x.T.desc)}</p>`); }
    if (sel.t === 'plant') { const Ph = M.physStats(S); const p = (M.geoOf().plants || []).find(q => q[0] === sel.id); if (!p) return ''; return wrap('Centrale de ' + p[0], 'Nucléaire', `<div class="atl-facts"><span><small>Réacteurs</small><b>${p[3]}</b></span><span><small>Mise en service</small><b>vers ${p[4]}</b></span><span><small>Âge</small><b>${+M.quarterLabel(S.turn).split(' ')[1] - p[4]} ans</b></span></div>
      <p class="small">${Ph && Ph.prol ? 'Le programme de prolongation lui donne dix ans de plus.' : 'Sans programme de prolongation, ses réacteurs fermeront à la limite d’âge.'}</p><div class="atl-acts"><button class="btn sm" data-action="open-policy" data-id="nucleaire">${I('nucleaire')} Politique nucléaire</button></div>`); }
    if (sel.t === 'zone') { const z = B.zones.find(y => y.id === sel.id); if (!z) return ''; const prot = B.protect[z.id], hit = B.zoneHit[z.id];
      return wrap(z.name, 'Zone à risque', `<p>${esc(z.types.map(t => ({ inondation: 'Inondations', canicule: 'Canicules', secheresse: 'Sécheresses', incendies: 'Incendies' })[t]).join(' · '))}</p><p class="small">${hit != null ? `Dernière catastrophe : ${M.quarterLabel(hit)}. ` : ''}${prot ? 'Protégée : les dégâts de la prochaine catastrophe seront divisés par deux.' : 'Aucune protection : la prochaine catastrophe frappera de plein fouet.'}</p>${prot ? '' : `<div class="atl-acts"><button class="btn primary" data-action="build-here" data-id="digue" data-c="${z.city}">Construire une protection</button></div>`}`); }
    return '';
  }
  function investPanel(T, wrap) {
    const O = T.invest.offer, aid = ui.investAid ?? 0.5, sel = O.cands.find(c => c.id === ui.investCity) || O.cands[0], ak = aid === 0 ? 0 : aid === 1 ? 2 : 1;
    const bars = [['labor', 'Main-d’œuvre disponible'], ['skill', 'Qualifications'], ['energy', 'Énergie proche'], ['port', 'Port'], ['connect', 'Desserte']].filter(([k]) => O.need[k] || k === 'connect');
    return wrap(O.kind, `Un investisseur cherche un site · réponse avant ${M.quarterLabel(O.expires + 1)}`, `
      <p class="small">${esc(O.name.charAt(0).toUpperCase() + O.name.slice(1))} : ${nf0.format(O.jobs)} emplois. En concurrence avec ${esc(O.rival ? O.rival.name : 'un pays voisin')}.</p>
      <div class="atl-cands">${O.cands.map(c => `<button class="${sel.id === c.id ? 'on' : ''}" data-action="invest-city" data-id="${c.id}"><b>${esc(c.name)}</b><small>${esc(D.REGIONS.find(r => r.id === c.reg).short)}</small><em>${pct(c.odds[ak])}</em></button>`).join('')}</div>
      <div class="atl-duel"><div><small>${esc(sel.name)}</small><b>${Math.round(sel.score * 100)}</b></div><span>face à</span><div><small>${esc(O.rival ? O.rival.name : 'concurrent')}</small><b>${Math.round((O.rival ? O.rival.score : 0.6) * 100)}</b></div></div>
      ${bars.map(([k, l]) => `<div class="atl-meter"><span>${l}</span><span class="meter ${lvlClass(sel.parts[k])}"><i style="width:${sel.parts[k] * 100}%"></i></span><b>${Math.round(sel.parts[k] * 100)}</b></div>`).join('')}
      <div class="atl-meter"><span>Soutien de la région</span><span class="meter ${lvlClass(sel.loc)}"><i style="width:${sel.loc * 100}%"></i></span><b>${Math.round(sel.loc * 100)}</b></div>
      <div class="label">Aides publiques</div><div class="atl-seg">${[[0, 'Aucune'], [0.5, 'Moyennes'], [1, 'Maximales']].map(([v, l], i) => `<button class="${aid === v ? 'on' : ''}" data-action="invest-aid" data-id="${v}">${l}<small>${sel.cost[i] > 0.05 ? mdf(sel.cost[i]) : 'gratuit'}</small></button>`).join('')}</div>
      <p class="small muted">Une université, un port agrandi ou une ligne nouvelle rendent un site plus attractif pour les prochains investisseurs.</p>
      <div class="atl-acts"><button class="btn primary" data-action="invest-go" data-id="${sel.id}">Proposer ${esc(sel.name)} · ${pct(sel.odds[ak])} de chances</button></div>`);
  }
  function viewPays() {
    const tab = ui.paysTab || 'carte';
    if (tab === 'carte') return viewAtlas();
    const tabs = [['carte', 'Carte du pays'], ['regions', 'Régions et collectivités'], ['population', 'Population']];
    return `<div class="page"><div class="seg-row ent-tabs">${tabs.map(([k, l]) => `<button class="seg-b ${k === tab ? 'on' : ''}" data-action="pays-tab" data-id="${k}">${l}</button>`).join('')}</div>
      ${tab === 'regions' ? viewRegions() : demographyPanel()}</div>`;
  }
  // ------------------------------------------------------------------ tableau de bord de l'électricité (en surimpression, 80 % de l'écran)
  const twh = v => nf0.format(Math.round(v)) + ' TWh';
  const gwf = v => (v < 10 ? nf1.format(v) : nf0.format(v)) + ' GW';
  const sgn = (v, f) => (v >= 0 ? '+' : '−') + f(Math.abs(v));
  const qtime = q => q < 8 ? nf0.format(q * 3) + ' mois' : nf0.format(q / 4) + ' ans';
  // prévisions : la marge d'hiver année par année, avec vos chantiers et les fermetures prévues
  function forecastCard() {
    const F = M.gridForecast(S, 12); if (!F.length) return '';
    const W = 1100, H = 200, pad = 30, bw = (W - pad * 2) / F.length, lo = Math.min(-0.15, ...F.map(f => f.margin)), hi = Math.max(0.2, ...F.map(f => f.margin)), Y = v => 18 + (hi - v) / (hi - lo) * (H - 70);
    let g = `<line x1="${pad}" x2="${W - pad}" y1="${Y(0).toFixed(1)}" y2="${Y(0).toFixed(1)}" class="fc-zero"/><line x1="${pad}" x2="${W - pad}" y1="${Y(0.05).toFixed(1)}" y2="${Y(0.05).toFixed(1)}" class="fc-safe"/><text x="${W - pad + 2}" y="${(Y(0.05) + 3).toFixed(1)}" class="fc-ax">5 %</text><text x="${W - pad + 2}" y="${(Y(0) + 3).toFixed(1)}" class="fc-ax">0</text>`;
    F.forEach((f, i) => { const x = pad + i * bw + bw * 0.18, w = bw * 0.64, y0 = Y(0), y1 = Y(f.margin), cls = f.margin < 0 ? 'bad' : f.margin < 0.05 ? 'warn' : 'good';
      g += `<rect x="${x.toFixed(1)}" y="${Math.min(y0, y1).toFixed(1)}" width="${w.toFixed(1)}" height="${Math.max(1, Math.abs(y1 - y0)).toFixed(1)}" rx="2" class="fc-b ${cls}"><title>${f.year} : marge ${Math.round(f.margin * 100)} %, ${Math.round(f.low * 100)} % bas carbone${f.shut ? `, ${plN(f.shut, 'réacteur')} ${f.shut > 1 ? 'fermés' : 'fermé'}` : ''}${f.news.length ? ', mise en service : ' + f.news.join(', ') : ''}</title></rect>`;
      if (i % 2 === 0 || i === F.length - 1) g += `<text x="${(x + w / 2).toFixed(1)}" y="${H - 18}" class="fc-ax" text-anchor="middle">${f.year}</text>`;
      g += `<text x="${(x + w / 2).toFixed(1)}" y="${H - 2}" class="fc-low" text-anchor="middle">${Math.round(f.low * 100)}</text>`;
      if (f.news.length) g += `<text x="${(x + w / 2).toFixed(1)}" y="${(Math.min(y0, y1) - 4).toFixed(1)}" class="fc-new" text-anchor="middle">+</text>`;
      if (f.shut) g += `<text x="${(x + w / 2).toFixed(1)}" y="${Math.min(H - 36, Math.max(y0, y1) + 14).toFixed(1)}" class="fc-shut" text-anchor="middle">−${f.shut}</text>`; });
    const first = F.find(f => f.margin < 0), tight = F.find(f => f.margin < 0.05);
    const msg = first ? `<b class="bad">Coupures probables à partir de ${first.year}</b> avec vos réglages actuels : ${(n => plN(n, 'réacteur') + (n > 1 ? ' fermeront' : ' fermera'))(F.slice(0, F.indexOf(first) + 1).reduce((a, f) => a + f.shut, 0))} d’ici là. Il faut de la puissance pilotable (nucléaire, gaz, hydraulique) ou des batteries, lancée à temps.` : tight ? `<b class="warn">Hiver tendu à partir de ${tight.year}.</b> Anticipez : le nucléaire demande huit ans, le gaz deux, les batteries six mois.` : `<b class="good">Pas de risque de coupure en vue sur douze ans</b> avec vos réglages.`;
    return `<section class="eo-card eo-fc"><div class="eo-h"><h3>Les douze prochaines années</h3><p>Marge en hiver chaque année, avec vos chantiers (<b class="fc-new">+</b>), les réacteurs qui ferment (<b class="fc-shut">−</b> nombre) et la consommation qui monte. En vert sous les années : la part d’électricité bas carbone.</p></div>
      <svg viewBox="0 0 ${W} ${H}" class="fc-svg" role="img" aria-label="Prévisions de la marge d’hiver">${g}</svg><p class="small">${msg}</p></section>`;
  }
  function energyOverlay() {
    const G = M.gridStats(S); if (!G) return '';
    const fig = M.figures(S).find(f => f.id === 'prix_elec'), price = fig ? fig.value : G.retail, price0 = fig && fig.base != null ? fig.base : G.retail0;
    const net = G.exp - G.imp - G.uns;
    const tile = (label, value, sub, tone) => `<div class="eo-tile ${tone || ''}"><small>${label}</small><b>${value}</b><span>${sub}</span></div>`;
    const tiles = `<div class="eo-tiles">
      ${tile('Prix payé par les ménages', nf0.format(price) + ' €/MWh', Math.abs(price - price0) < 1 ? 'comme au début du mandat' : sgn(price - price0, v => nf0.format(v)) + ' depuis le début du mandat', price > price0 + 12 ? 'bad' : price < price0 - 3 ? 'good' : '')}
      ${tile('Passer l’hiver', sgn(G.margin * 100, v => nf0.format(v)) + ' %', G.margin < 0 ? 'coupures probables' : G.margin < 0.05 ? 'marge très juste' : 'marge suffisante', G.margin < 0 ? 'bad' : G.margin < 0.05 ? 'warn' : 'good')}
      ${tile('Électricité bas carbone', nf0.format(G.low * 100) + ' %', nf0.format(G.co2) + ' g de CO₂ par kWh', G.low >= 0.85 ? 'good' : G.low < 0.6 ? 'bad' : '')}
      ${tile(net >= 0 ? 'Vous exportez' : 'Vous importez', twh(Math.abs(net)), net >= 0 ? `${nf1.format(G.expMd)} Md€ de ventes par an` : `${nf1.format(G.impMd)} Md€ d’achats par an`, net >= 0 ? 'good' : 'bad')}
    </div>`;
    const alerts = G.alerts.length ? `<div class="eo-alerts">${G.alerts.map(a => `<div class="eo-alert ${a.level}">${I('alert')}<span><b>${esc(a.title)}</b> ${esc(a.text)}</span></div>`).join('')}</div>` : '';
    // le parc : une ligne par filière, un seul curseur = le rythme de construction
    const yEnd = M.quarterLabel(S.turn).match(/\d{4}/) ? +M.quarterLabel(S.turn).match(/\d{4}/)[0] + 8 : 2035;
    let progInv = 0, progState = 0, progIndem = 0;
    const rows = G.techs.filter(t => t.capNow > 0.05 || t.buildable).map(t => {
      const R = G.rates[t.id], share = t.twh / Math.max(1, G.prodTot + G.imp);
      if (R && R.v > 0) { progInv += R.inv; progState += R.state; }
      if (R && R.v < 0) progIndem += R.indem;
      const by = R && R.v > 0 ? Math.max(0, (8 * 4 - R.q) / 4) * R.v : 0, gone = R && R.v < 0 ? Math.min(t.capNow, -R.v * 8) : 0;
      const status = !R ? '<span class="muted">—</span>'
        : R.v < -0.001 ? `<span class="stop">Fermeture : −${gwf(-R.v)} par an · ${gone >= t.capNow - 0.05 ? `tout fermé en ${M.quarterLabel(S.turn + Math.ceil(t.capNow / -R.v * 4))}` : `−${gwf(gone)} d’ici ${yEnd}`} · indemnités ${mdf(R.indem)}/an</span>`
        : `${R.pipe > 0.05 ? `<span class="run">${gwf(R.pipe)} en chantier</span>` : ''}${R.v > 0 ? `<span class="go">${by > 0.05 ? `+${gwf(by)} en service d’ici ${yEnd}` : `premières mises en service en ${M.quarterLabel(S.turn + 1 + R.q)}`} · ${mdf(R.inv)}/an dont ${mdf(R.state)} pour l’État</span>` : `<span class="muted">${R.max > 0 ? `${qtime(R.q)} de chantier · ${nf1.format(t.capex)} Md€ le GW` : 'ne se construit plus'}${R.min < 0 ? ` · fermeture possible jusqu’à ${gwf(-R.min)}/an` : ''}</span>`}`;
      const lo = R ? R.min : 0, hi = R ? R.max : 0, rng = Math.max(0.1, hi - lo), z = (-lo / rng * 100), vv = R ? R.v : 0;
      const fillA = Math.min(z, (vv - lo) / rng * 100), fillB = Math.max(z, (vv - lo) / rng * 100);
      return `<div class="eo-row" style="--c:${t.color}" title="${esc(t.pro + ' ' + t.con)}">
        <span class="eo-name"><i></i><b>${esc(t.short)}</b><small>${t.firm ? 'pilotable' : t.id === 'bat' ? 'stockage' : 'selon la météo'} · ${t.id === 'bat' ? 'lisse la pointe' : nf0.format(t.cost) + ' €/MWh'}</small></span>
        <span class="eo-now num">${gwf(t.capNow)}</span>
        <span class="eo-sl">${R && rng > 0.1 ? `<span class="eo-bw" style="--z:${z.toFixed(1)}%"><input type="range" class="eo-bi ${vv < 0 ? 'neg' : ''}" id="eo-${t.id}" min="${lo}" max="${hi}" step="${rng > 8 ? 0.5 : 0.1}" value="${vv}" data-action="sl" data-k="grid" data-f="${t.id}" data-fmt="gwy2" style="--a:${fillA.toFixed(1)}%;--b:${fillB.toFixed(1)}%;--c:${t.color}"></span><span class="eo-tg num">${fmtSL('gwy2', vv)}</span>` : ''}</span>
        <span class="eo-st">${status}</span>
        <span class="eo-prod">${t.id === 'bat' ? '' : `<span class="eo-pbar"><i style="width:${Math.min(100, share * 100 * 1.4).toFixed(1)}%"></i></span><small class="num">${nf0.format(share * 100)} %</small>`}</span>
      </div>`;
    }).join('');
    const park = `<section class="eo-card eo-park"><div class="eo-h"><h3>Votre parc électrique</h3><p>Un curseur par filière : <b>à droite, construire</b> (gigawatts par an, chantiers lancés chaque trimestre) ; <b>à gauche, fermer</b> (les plus anciennes installations d’abord, exploitants indemnisés). À zéro, rien ne change : les chantiers lancés vont à leur terme.</p></div>
      <div class="eo-row head"><span>Filière</span><span>Aujourd’hui</span><span>Fermer ◂ · ▸ Construire</span><span>Ce que ça donne</span><span>Part de la production</span></div>${rows}
      <div class="eo-foot">${I('budget')} ${progInv > 0.05 ? `Votre programme : <b>${mdf(progInv)}</b> d’investissement par an, dont <b>${mdf(progState)}</b> pour l’État.` : 'Aucun programme de construction en cours.'}${progIndem > 0.05 ? ` Fermetures : <b>${mdf(progIndem)}</b> d’indemnités par an.` : ''}${G.spend > 0.05 ? ` Chantiers en cours : ${mdf(G.spend)} par an pour l’État.` : ''}</div></section>`;
    // le bilan, l'hiver et le prix
    const sup = [...G.techs.filter(t => t.twh > 0.5).map(t => ({ c: t.color, l: t.short, v: t.twh })), ...(G.imp + G.uns > 0.5 ? [{ c: '#b0b0b8', l: 'Importé', v: G.imp + G.uns, hatch: true }] : [])];
    const use = [{ c: 'var(--ink)', l: 'Consommé', v: G.D }, ...(G.exp > 0.5 ? [{ c: '#8aa0c8', l: 'Exporté', v: G.exp, hatch: true }] : []), ...(G.curt > 0.5 ? [{ c: '#d6dce6', l: 'Perdu', v: G.curt }] : [])];
    const mx = Math.max(sup.reduce((a, x) => a + x.v, 0), use.reduce((a, x) => a + x.v, 0));
    const bar = arr => `<span class="enb-bar">${arr.map(x => `<i class="${x.hatch ? 'hatch' : ''}" style="width:${(x.v / mx * 100).toFixed(2)}%;--c:${x.c}" title="${esc(x.l)} : ${twh(x.v)}">${x.v / mx > 0.09 ? `<span>${esc(x.l)}</span>` : ''}</i>`).join('')}</span>`;
    const fp = G.firmParts.filter(p => p.v > 0.3), fmx = Math.max(G.firm, G.peak) * 1.05;
    const right = `<section class="eo-card"><div class="eo-h"><h3>L’année électrique</h3><p>${twh(G.D)} consommés${Math.abs(G.D - G.D0) >= 1 ? ` (${sgn(G.D - G.D0, twh)} depuis le début : ${esc(G.demandParts.filter(p => Math.abs(p.value) >= 1).sort((a, b) => Math.abs(b.value) - Math.abs(a.value)).slice(0, 2).map(p => p.label.toLowerCase()).join(', '))})` : ''}.</p></div>
        <div class="enb"><div class="enb-row"><span class="enb-l"><b>Produit</b><small>${twh(sup.reduce((a, x) => a + x.v, 0))}</small></span>${bar(sup)}</div><div class="enb-row"><span class="enb-l"><b>Utilisé</b><small>${twh(use.reduce((a, x) => a + x.v, 0))}</small></span>${bar(use)}</div></div>
        <div class="eo-sub">Un soir de janvier sans vent : ${gwf(G.firm)} disponibles pour ${gwf(G.peak)} demandés</div>
        <div class="enp"><span class="enp-bar">${fp.map(p => { const T = M.TECH[p.t]; return `<i style="width:${(p.v / fmx * 100).toFixed(2)}%;--c:${T ? T.color : '#8aa0c8'}" title="${esc(T ? T.short : 'Voisins')} : ${gwf(p.v)}">${p.v / fmx > 0.12 ? `<span>${esc(T ? T.short : 'Voisins')}</span>` : ''}</i>`; }).join('')}</span><span class="enp-peak" style="left:${(G.peak / fmx * 100).toFixed(2)}%"><em>pointe</em></span></div>
      </section>
      <section class="eo-card"><div class="eo-h"><h3>Le prix</h3><p>Production ${nf0.format(G.cost)} €/MWh${G.gc > 110 ? ` (gaz cher : ${nf0.format(G.gc)} €/MWh)` : ''}, plus réseau et taxes. La taxe carbone renchérit le gaz et le charbon.</p></div>
        ${sl('Bouclier tarifaire', G.shield, { k: 'grid', f: 'shield', fmt: 'shield', min: 0, max: 40, step: 5, ends: ['aucun', '40 €/MWh'], hint: G.shield ? `Coûte ${mdf(G.shieldCost)} par an au budget. Les ménages paient moins, l’État paie la différence.` : 'L’État prend en charge une partie de la facture : le prix baisse tout de suite, le déficit monte.' })}</section>`;
    // l'objectif
    const Pl = G.plan, at = Math.min(1, Pl.lowShareAt);
    const best = Pl.opts.filter(o => o.ok).sort((a, b) => a.cost - b.cost).slice(0, 2);
    const goal = `<section class="eo-card"><div class="eo-h"><h3>Votre objectif</h3></div>
      <div class="eo-goal">${sl('Électricité bas carbone visée', Pl.share, { k: 'grid', f: 'goalShare', fmt: 'pct', min: 0.3, max: 1, step: 0.05, ends: ['30 %', '100 %'] })}${sl('Année', Pl.year, { k: 'grid', f: 'goalYear', fmt: 'year', min: 2030, max: 2050, step: 1, ends: ['2030', '2050'] })}</div>
      <div class="eg-track"><span class="eg-bar"><i class="now" style="width:${(G.low * 100).toFixed(1)}%"></i><i class="at" style="width:${(at * 100).toFixed(1)}%"></i><span class="eg-goal" style="left:${(Pl.share * 100).toFixed(1)}%"></span></span>
        <div class="eg-leg"><span><i class="now"></i>Aujourd’hui ${nf0.format(G.low * 100)} %</span><span><i class="at"></i>En ${Pl.year} avec vos réglages : ${nf0.format(at * 100)} %</span><span><i class="g"></i>Objectif ${nf0.format(Pl.share * 100)} %</span></div></div>
      <p class="small">${Pl.onTrack ? `<b class="good">${I('check')} Objectif atteint avec vos réglages.</b>` : `Il manque <b>${twh(Pl.need)}</b>${Pl.closing > 0.5 ? ` (des réacteurs fermeront d’ici là : ${gwf(Pl.closing)})` : ''}. ${best.length ? 'Par exemple, en plus de votre programme : ' + best.map(o => `<b>+${nf1.format(o.rate)} GW/an</b> de ${esc(M.TECH[o.t].short.toLowerCase())} (${mdf(o.cost)} par an)`).join(' ou ') + '.' : '<b class="bad">Plus rien ne peut être prêt à temps : repoussez l’année ou montez les rythmes au maximum.</b>'}`}</p>
      <p class="small muted">Mesures à voter au Parlement : <button class="link" data-action="open-policy" data-id="nucleaire">prolonger les réacteurs, plan de sobriété</button> · <button class="link" data-action="open-policy" data-id="renouvelables">simplifier l’éolien</button>.</p></section>`;
    return `<div class="ov-bg" data-action="ov-close-bg"><div class="ov" role="dialog" aria-modal="true" aria-labelledby="eo-t">
      <header class="ov-h"><div><small>Énergie · ce que vous réglez s’applique en fin de trimestre</small><h2 id="eo-t">L’électricité du pays</h2></div><button class="atl-x" data-action="ov-close" aria-label="Fermer">${I('close')}</button></header>
      <div class="ov-b">${tiles}${alerts}${forecastCard()}<div class="eo-grid">${park}<div class="eo-side">${right}</div></div>${goal}</div></div></div>`;
  }
  // ------------------------------------------------------------------ onglet Pays : la carte vivante
  let geoCache = null;
  function inPoly(x, y, poly) { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [xi, yi] = poly[i], [xj, yj] = poly[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; }
  function geoView() {
    const G = M.geoOf(); if (geoCache && geoCache.G === G) return geoCache;
    const all = [...G.outline, ...G.islands.flat()];
    const lo0 = Math.min(...all.map(p => p[0])), lo1 = Math.max(...all.map(p => p[0])), la0 = Math.min(...all.map(p => p[1])), la1 = Math.max(...all.map(p => p[1]));
    const kx = Math.cos((la0 + la1) / 2 * Math.PI / 180), W0 = 620, sc = W0 / ((lo1 - lo0) * kx), pad = 26;
    const P = (lon, lat) => [pad + (lon - lo0) * kx * sc, pad + (la1 - lat) * sc];
    const polys = [G.outline, ...G.islands].map(poly => poly.map(([a, b]) => P(a, b)));
    const W = W0 + 2 * pad, H = (la1 - la0) * sc + 2 * pad;
    const cities = G.cities.map(c => { const [x, y] = P(c.lon, c.lat); return { ...c, x, y }; });
    const seeds = cities.filter(c => !c.minor);
    const dots = [], step = 11;
    for (let y = pad - 4, r = 0; y < H; y += step * 0.866, r++) for (let x = pad - 4 + (r % 2 ? step / 2 : 0); x < W; x += step) {
      if (!polys.some(pl => inPoly(x, y, pl))) continue;
      let best = null, bd = Infinity; seeds.forEach(c => { const d = Math.hypot(c.x - x, c.y - y) / (1 + 0.08 * Math.log(1 + c.pop)); if (d < bd) { bd = d; best = c; } });
      dots.push({ x, y, reg: best.reg });
    }
    geoCache = { G, P, W, H, polys, cities, dots, city: id => cities.find(c => c.id === id) };
    return geoCache;
  }
  const STAGE_COL = { startup: 'var(--c-services)', eti: 'var(--c-institutions)', champion: 'var(--accent)', multi: 'var(--gold)', foreign: 'var(--muted)' };
  const PSTATE = { etude: 'Étude', debat: 'Débat public', concertation: 'Concertation', financement: 'Financement', run: 'Chantier', done: 'En service' };
  function polyLen(pts) { let l = 0; for (let i = 1; i < pts.length; i++) l += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); return l; }
  function regionMetric(mode) {
    const pl = M.poll(S), re = M.regionEco(S), uNat = M.econStats(S).unemployment * 100, LS = M.locStats(S), PH = M.physStats(S);
    const by = {}; D.REGIONS.forEach((r, k) => { by[r.id] = k; });
    if (mode === 'pouvoir' && LS) return { col: id => LS.regions[by[id]].partyObj.color, val: id => LS.regions[by[id]].partyObj.short, legend: [...new Set(LS.regions.map(x => x.party))].map(pid => [M.party(S, pid).color, M.party(S, pid).short + (pid === S.partyId ? ' (vous)' : '')]) };
    if (mode === 'migrations') { const A = M.territoryStats(S).mig.att, mx = Math.max(...A.map(a => Math.abs(a.a)), 0.1); return { col: id => supportColor(0.5 + 0.45 * (A.find(a => a.id === id).a / mx)), val: id => { const a = A.find(x => x.id === id).a; return a > 0.1 ? 'attire' : a < -0.1 ? 'se vide' : 'stable'; }, legend: [[supportColor(0.1), 'Région qu’on quitte'], [supportColor(0.9), 'Région qui attire']] }; }
    if (mode === 'chomage') return { col: id => supportColor(0.5 - (re[by[id]].u - uNat) / 12), val: id => nf1.format(re[by[id]].u) + ' %', legend: [[supportColor(0.2), 'Chômage au-dessus de la moyenne'], [supportColor(0.8), 'En dessous']] };
    if (mode === 'logement') return { col: id => supportColor(0.5 - (re[by[id]].price - 100) / 60), val: id => nf0.format(re[by[id]].price), legend: [[supportColor(0.2), 'Logements plus chers qu’au départ'], [supportColor(0.8), 'Moins chers']] };
    if (mode === 'medecins' && PH) return { col: id => supportColor(0.5 + (PH.regions[by[id]].density / PH.density0 - 0.85) * 1.6), val: id => nf0.format(PH.regions[by[id]].density), legend: [[supportColor(0.15), 'Désert médical'], [supportColor(0.85), 'Bien doté']] };
    return { col: id => supportColor(pl.byRegion[by[id]]), val: id => pct(pl.byRegion[by[id]]), legend: [[supportColor(0.2), 'Hostile'], [supportColor(0.45), 'Plutôt contre'], [supportColor(0.55), 'Plutôt pour'], [supportColor(0.8), 'Acquise']] };
  }
  function viewTerritoire() {
    const V = geoView(), T = M.territoryStats(S), layer = ui.terrLayer || 'transports', metric = ui.terrMetric || 'vote';
    const situ = layer === 'situation' ? regionMetric(metric) : null;
    let g = `<defs><marker id="tarr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="var(--accent)"/></marker></defs>`;
    g += V.polys.map(pl => `<polygon points="${pl.map(p => p.map(v => v.toFixed(1)).join(',')).join(' ')}" class="terr-land"/>`).join('');
    g += V.dots.map(d => `<circle cx="${d.x.toFixed(1)}" cy="${d.y.toFixed(1)}" r="${situ ? 4.3 : 3.2}" fill="${situ ? situ.col(d.reg) : 'var(--terr-dot)'}" ${situ ? `data-action="explain-reg" data-id="${d.reg}" class="terr-dot-btn"` : ''}/>`).join('');
    const xy = id => { if (id && id[0] === '@') { const L = T.G.links.find(l => l[0] === id.slice(1)); return L ? V.P(L[1], L[2]) : null; } const c = V.city(id); return c ? [c.x, c.y] : null; };
    const line = (a, b, cls) => { const p = xy(a), q = xy(b); return p && q ? `<line x1="${p[0].toFixed(1)}" y1="${p[1].toFixed(1)}" x2="${q[0].toFixed(1)}" y2="${q[1].toFixed(1)}" class="${cls}"/>` : ''; };
    const plantAlive = () => { const P = M.physStats(S); if (!P) return null; const alive = P.fleet.filter(r => r.size === 1).length; let left = alive; const plants = [...(T.G.plants || [])].sort((a, b) => b[4] - a[4]); const out = {}; plants.forEach(p => { const n = Math.min(p[3], left); out[p[0]] = n; left -= n; }); return { out, P }; };
    if (layer === 'transports') {
      const cond = T.net ? T.net.cond : 0.72;
      g += T.G.roads.map(([a, b]) => line(a, b, 'terr-road' + (cond < 0.55 ? ' bad' : cond < 0.66 ? ' worn' : ''))).join('');
      (T.net ? T.net.inc : []).filter(x => x.turn >= S.turn - 4).forEach(x => { const p = xy(x.a), q = xy(x.b); if (!p || !q) return; const mx = (p[0] + q[0]) / 2, my = (p[1] + q[1]) / 2; g += `<g class="terr-inc" transform="translate(${mx.toFixed(1)},${my.toFixed(1)})"><circle r="7"/><path d="M-3,-3 L3,3 M3,-3 L-3,3"/><title>${esc(x.text)}</title></g>`; });
      if (T.freight) { const mx = Math.max(...T.freight.rows.map(r => r.v), 1); T.freight.rows.forEach(r => { const c = V.city(r.id); if (!c) return; const cx0 = V.W / 2, cy0 = V.H / 2, dx = c.x - cx0, dy = c.y - cy0, d = Math.hypot(dx, dy) || 1, ex = c.x + dx / d * 34, ey = c.y + dy / d * 34;
        g += `<line x1="${c.x}" y1="${c.y}" x2="${ex.toFixed(1)}" y2="${ey.toFixed(1)}" class="terr-freight ${T.freight.load > 1 ? 'sat' : ''}" stroke-width="${(1.5 + 5 * r.v / mx).toFixed(1)}" marker-end="url(#tarr)"><title>${esc(r.name)} : environ ${mdf(r.v)} d’exportations par an</title></line>`; }); }
      g += T.G.rail.map(([a, b]) => line(a, b, 'terr-rail')).join('');
      T.cong.forEach(cg => { const c = V.city(cg.id); if (!c) return; g += `<circle cx="${c.x}" cy="${c.y}" r="${9 + Math.sqrt(c.pop) * 5}" class="terr-cong" fill="${supportColor(1 - cg.v * 1.4 + 0.2)}"><title>${esc(cg.name)} : transports ${cg.v > 0.55 ? 'saturés' : cg.v > 0.42 ? 'chargés' : 'fluides'}</title></circle>`; });
    }
    // grands projets
    if (layer === 'transports' || layer === 'energie') T.proj.forEach(p => {
      const geo = p.geo, st = p.state, cls = st === 'done' ? 'done' : st === 'run' ? 'run' : st ? 'plan' : 'idea';
      if ((layer === 'energie') !== (p.id === 'reacteurs' || p.id === 'stockage')) return;
      const act = `data-action="open-policy" data-id="${p.host}"`, tip = `<title>${esc(p.name)} : ${st ? PSTATE[st] + (st === 'run' ? ` (${Math.round(Math.min(1, p.prog) * 100)} %)` : '') : 'projet possible'}</title>`;
      if (geo.line) { const pts = geo.line.map(xy).filter(Boolean); if (pts.length < 2) return; const d = 'M' + pts.map(q => q.map(v => v.toFixed(1)).join(',')).join(' L');
        g += `<path d="${d}" class="terr-proj ${cls}" ${act}>${tip}</path>`;
        if (st === 'run') { const L = polyLen(pts); g += `<path d="${d}" class="terr-proj prog" stroke-dasharray="${(L * Math.min(1, p.prog)).toFixed(1)} ${L.toFixed(1)}" ${act}>${tip}</path>`; } }
      if (geo.ring) { const c = V.city(geo.ring); if (c) { g += `<circle cx="${c.x}" cy="${c.y}" r="${7 + Math.sqrt(c.pop) * 3}" class="terr-proj ring ${cls}" ${act}>${tip}</circle>`; if (st === 'run') g += `<circle cx="${c.x}" cy="${c.y}" r="${7 + Math.sqrt(c.pop) * 3}" class="terr-proj ring prog" pathLength="100" stroke-dasharray="${Math.round(Math.min(1, p.prog) * 100)} 100" ${act}/>`; } }
      if (geo.city) { const c = V.city(geo.city); if (c) g += `<rect x="${c.x + 6}" y="${c.y - 14}" width="9" height="9" rx="2" class="terr-proj pin ${cls}" ${act}>${tip}</rect>`; }
      if (geo.sites) geo.sites.forEach(n => { const pp = (T.G.plants || []).find(q => q[0] === n), c = pp ? V.P(pp[1], pp[2]) : (V.cities.find(x => x.name === n) || {}); const X = pp ? c[0] : c.x, Y = pp ? c[1] : c.y; if (X == null) return; g += `<circle cx="${X}" cy="${Y}" r="9" class="terr-proj site ${cls}" ${act}>${tip}</circle>`; });
    });
    if (layer === 'energie') {
      const PA = plantAlive();
      const big = V.cities.filter(c => c.pop >= 1);
      (T.G.plants || []).forEach(p => { const [x, y] = V.P(p[1], p[2]), n = PA ? PA.out[p[0]] : p[3], near = big.sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y))[0];
        if (n > 0 && near) g += `<line x1="${x}" y1="${y}" x2="${near.x}" y2="${near.y}" class="terr-flow"/>`;
        g += `<circle cx="${x}" cy="${y}" r="${3 + Math.max(n, 0.6) * 1.3}" class="terr-plant ${n === 0 ? 'off' : n < p[3] ? 'part' : ''}"><title>${esc(p[0])} : ${n} réacteur${n > 1 ? 's' : ''} en service sur ${p[3]} (mis en service vers ${p[4]})</title></circle>`; });
      const el = T.elec;
      const ex = el && el.revenue > 0.05, imp = el && el.surplus < -0.01;
      T.G.links.forEach(([nb, lon, lat]) => { const [x, y] = V.P(lon, lat), cap = V.cities[0], dx = cap.x - x, dy = cap.y - y, d = Math.hypot(dx, dy) || 1, ix = x + dx / d * 46, iy = y + dy / d * 46; const name = (D.REAL_NB[nb] || {}).name || nb;
        if (ex || imp) g += `<line x1="${ex ? ix : x}" y1="${ex ? iy : y}" x2="${ex ? x : ix}" y2="${ex ? y : iy}" class="terr-flow link" marker-end="url(#tarr)"/>`;
        g += `<text x="${x}" y="${y - 7}" text-anchor="middle" class="terr-nb">${esc(name)}</text>`; });
    }
    if (layer === 'situation' && metric === 'migrations') {
      const cen = id => V.cities.filter(c => c.reg === id && !c.minor).sort((a, b) => b.pop - a.pop)[0];
      T.mig.flows.forEach(f => { const a = cen(f.from), b = cen(f.to); if (!a || !b) return; const mx = (a.x + b.x) / 2 + (b.y - a.y) * 0.15, my = (a.y + b.y) / 2 - (b.x - a.x) * 0.15;
        g += `<path d="M${a.x},${a.y} Q${mx.toFixed(1)},${my.toFixed(1)} ${b.x},${b.y}" class="terr-mig" stroke-width="${(1.5 + f.n / 25).toFixed(1)}" marker-end="url(#tarr)"><title>${esc(D.REGIONS.find(r => r.id === f.from).name)} → ${esc(D.REGIONS.find(r => r.id === f.to).name)} : environ ${nf0.format(f.n)} 000 habitants par an</title></path>`; });
    }
    if (layer === 'entreprises') {
      const IV = T.invest;
      (IV.sites || []).forEach(x => { const c = V.city(x.city); if (!c) return; g += `<path d="M${c.x - 12},${c.y - 16} l3,6 l6,1 l-4.5,4 l1,6.5 l-5.5,-3 l-5.5,3 l1,-6.5 l-4.5,-4 l6,-1 z" class="terr-site"><title>${esc(x.kind)} à ${esc(c.name)} · ${nf0.format(x.jobs)} emplois · ${M.quarterLabel(x.turn)}</title></path>`; });
      if (IV.offer) IV.offer.cands.forEach(c0 => { const c = V.city(c0.id); if (!c) return; g += `<g class="terr-cand ${ui.investCity === c.id ? 'on' : ''}" transform="translate(${c.x},${c.y})" data-action="invest-city" data-id="${c.id}"><circle r="20" class="pulse"/><circle r="13"/><title>Site candidat : ${esc(c.name)}</title></g>`; });
      T.firms.filter(f => !f.dead).forEach((f, i) => { const reg = Object.entries(f.reg || {}).sort((a, b) => b[1] - a[1])[0]; if (!reg) return; const c = V.cities.filter(x => x.reg === reg[0] && !x.minor).sort((a, b) => b.pop - a.pop)[0]; if (!c) return;
        const a = i * 2.4, rr = 14 + (i % 3) * 8, x = c.x + Math.cos(a) * rr, y = c.y + Math.sin(a) * rr, R = 4.5 + Math.sqrt((f.jobs || 1000) / 1000) * 1.3;
        g += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${Math.min(16, R).toFixed(1)}" fill="${STAGE_COL[f.stage] || 'var(--muted)'}" class="terr-firm ${f.ev ? 'alert' : ''}" data-action="open-firm" data-id="${f.id}"><title>${esc(f.name)} · ${esc(M.STAGES[f.stage] || f.stage)} · ${nf0.format(f.jobs || 0)} emplois</title></circle>`; });
    }
    // villes
    V.cities.filter(c => !c.minor).forEach((c, i) => { const r = 1.8 + Math.sqrt(c.pop) * 1.1;
      g += `<circle cx="${c.x}" cy="${c.y}" r="${r}" class="terr-city ${i === 0 ? 'cap' : ''}"><title>${esc(c.name)} · ${nf1.format(c.pop)} M d’habitants</title></circle>`;
      if (c.port && layer === 'transports') g += `<path d="M${c.x - 9},${c.y + 4} l3,3 l3,-3" class="terr-port"/>`;
      if (c.pop >= 0.9 || i === 0) g += `<text x="${c.x + r + 3}" y="${c.y + 3.5}" class="terr-lab ${i === 0 ? 'cap' : ''}">${esc(c.name)}</text>`; });
    // événements récents
    const recent = T.ev.filter(e => e.turn >= S.turn - 1);
    recent.forEach((e, i) => { const [x, y] = V.P(e.lon, e.lat); g += `<g class="terr-ev ${e.type === 'crise' || e.type === 'vote-ko' ? 'bad' : 'good'}" transform="translate(${(x + (i % 3) * 3).toFixed(1)},${(y - 4 - (i % 2) * 3).toFixed(1)})"><circle r="9" class="pulse"/><circle r="4.5"/><title>${esc(e.text)}</title></g>`; });
    const LAYERS = [['transports', 'Transports'], ['energie', 'Énergie'], ['entreprises', 'Entreprises'], ['situation', 'Situation']];
    const METRICS = [['vote', 'Vote'], ['pouvoir', 'Pouvoir local'], ['chomage', 'Chômage'], ['logement', 'Logement'], ['medecins', 'Médecins'], ['migrations', 'Migrations internes']];
    const legend = layer === 'transports' ? [['terr-l-road', 'Autoroutes'], ['terr-l-rail', 'Lignes à grande vitesse'], ['terr-l-proj', 'Grands projets (pointillés : possibles, en cours, en service)'], ['terr-l-cong', 'Halo : saturation des transports']]
      : layer === 'energie' ? [['terr-l-plant', 'Centrales nucléaires (taille : réacteurs en service)'], ['terr-l-flow', 'Flux d’électricité'], ['terr-l-proj', 'Projets énergétiques']]
      : layer === 'entreprises' ? Object.entries(M.STAGES || {}).filter(([k]) => STAGE_COL[k]).map(([k, n]) => ['', n, STAGE_COL[k]]) : situ.legend.map(([c, n]) => ['', n, c]);
    return `<div class="terr">
      <section class="panel terr-map"><div class="terr-bar"><div class="seg-row">${LAYERS.map(([k, l]) => `<button class="seg-b ${k === layer ? 'on' : ''}" data-action="terr-layer" data-id="${k}">${l}</button>`).join('')}</div>
        ${layer === 'situation' ? `<div class="seg-row sub">${METRICS.map(([k, l]) => `<button class="seg-b ${k === metric ? 'on' : ''}" data-action="terr-metric" data-id="${k}">${l}</button>`).join('')}</div>` : ''}</div>
        <svg class="terr-svg" viewBox="0 0 ${V.W.toFixed(0)} ${V.H.toFixed(0)}" role="img" aria-label="Carte du pays">${g}</svg>
        <div class="legend terr-legend">${legend.map(([cls, n, col]) => `<span><i class="${cls}" ${col ? `style="background:${col}"` : ''}></i>${esc(n)}</span>`).join('')}${recent.length ? '<span><i class="terr-l-ev"></i>Événements du trimestre</span>' : ''}</div>
      </section>
      <aside class="terr-side">${terrSide(layer, T)}</aside>
    </div>`;
  }
  function terrSide(layer, T) {
    const evs = T.ev.slice(0, 6);
    const evBlock = `<section class="panel"><div class="panel-head"><h3>Sur la carte ce trimestre</h3></div>${evs.length ? `<ul class="clean terr-evs">${evs.map(e => `<li class="${e.type === 'crise' || e.type === 'vote-ko' ? 'bad' : 'good'} ${e.turn >= S.turn - 1 ? 'new' : ''}"><small>${esc(M.quarterLabel(e.turn))} · ${esc(e.place)}</small><span>${esc(e.text)}</span></li>`).join('')}</ul>` : '<p class="small muted">Les événements localisés (usines, chantiers, élections locales, grèves, centrales) apparaîtront ici et sur la carte.</p>'}</section>`;
    if (layer === 'transports') {
      const pr = T.proj.filter(p => !['reacteurs', 'stockage'].includes(p.id));
      return `<section class="panel"><div class="panel-head"><h3>Grands projets</h3><p>Cliquez pour ouvrir le dossier : étude, débat public, financement, chantier.</p></div>
        <div class="terr-projs">${pr.map(p => `<button class="terr-pj ${p.state || 'idea'}" data-action="open-policy" data-id="${p.host}"><span><b>${esc(p.name)}</b><small>${p.state ? PSTATE[p.state] : 'Projet possible'}${p.legacy ? ' · lancé avant vous' : ''}${p.state === 'run' && p.delays ? ` · ${p.delays} retard${p.delays > 1 ? 's' : ''}, coût ×${nf1.format(p.overrun)}` : ''}</small></span>${p.state === 'run' ? `<span class="meter lv-good"><i style="width:${Math.min(1, p.prog) * 100}%"></i></span>` : p.state === 'done' ? `<span class="pill good">${I('check')}</span>` : ''}</button>`).join('')}</div></section>
        <section class="panel"><div class="panel-head"><h3>Saturation des transports</h3><p>Elle monte avec la croissance et les prix du logement, baisse avec les infrastructures et les nouvelles lignes.</p></div>
        ${T.cong.sort((a, b) => b.v - a.v).map(c => `<div class="kv"><span>${esc(c.name)}</span><b class="${c.v > 0.55 ? 'bad' : c.v > 0.42 ? 'warn' : 'good'}">${c.v > 0.55 ? 'saturés' : c.v > 0.42 ? 'chargés' : 'fluides'} · ${Math.round(c.v * 100)}</b></div>`).join('')}</section>
        ${T.net ? `<section class="panel"><div class="panel-head"><h3>État des réseaux</h3><p>Routes, rails et ponts s’usent ; sans entretien, les incidents se multiplient.</p></div>
          <div class="ally-rel"><span class="meter ${T.net.cond < 0.55 ? 'lv-bad' : T.net.cond < 0.66 ? 'lv-mid' : 'lv-good'}"><i style="width:${T.net.cond * 100}%"></i></span><b class="num">${Math.round(T.net.cond * 100)}</b></div>
          ${T.net.inc.slice(0, 3).map(x => `<p class="small"><b>${esc(M.quarterLabel(x.turn))}</b> · ${esc(x.text)}</p>`).join('')}
          <div class="fam-acts"><button class="btn sm" data-action="open-policy" data-id="infrastructures">${I('infrastructures')} Grands travaux et entretien</button></div></section>` : ''}
        ${T.freight ? `<section class="panel"><div class="panel-head"><h3>Fret et ports</h3><p>Les ports écoulent l’essentiel des exportations ; saturés, ils les freinent.</p></div>
          <div class="kv"><span>Charge des ports</span><b class="${T.freight.load > 1 ? 'bad' : T.freight.load > 0.95 ? 'warn' : 'good'}">${Math.round(T.freight.load * 100)} %</b></div>
          ${T.freight.rows.sort((a, b) => b.v - a.v).map(r => `<div class="kv"><span>${esc(r.name)}</span><b class="num">${mdf(r.v)}/an</b></div>`).join('')}
          <div class="kv"><span>Fret ferroviaire</span><b class="num">${mdf(T.freight.rail)}/an</b></div></section>` : ''}${evBlock}`;
    }
    if (layer === 'energie') {
      const P = M.physStats(S), el = T.elec;
      return `<section class="panel">${S.phys ? mixBar() : ''}${P ? `<div class="kv"><span>Réacteurs en service</span><b>${P.fleet.length}</b></div><div class="kv"><span>Marge en hiver</span><b class="${P.margin < 0 ? 'bad' : ''}">${P.margin >= 0 ? '+' : '−'}${nf0.format(Math.abs(P.margin) * 100)} %</b></div><div class="kv"><span>Coût de production</span><b>${nf0.format(P.price.value)} €/MWh</b></div>` : ''}
        ${el ? `<div class="kv"><span>Échanges avec les voisins</span><b>${el.revenue > 0.05 ? 'exportateur · ' + mdf(el.revenue) + '/an' : el.surplus < -0.01 ? 'importateur' : 'équilibrés'}</b></div>` : ''}
        <div class="fam-acts"><button class="btn sm" data-action="open-policy" data-id="nucleaire">${I('nucleaire')} Nucléaire</button><button class="btn sm" data-action="open-policy" data-id="renouvelables">${I('renouvelables')} Renouvelables</button></div></section>
        <section class="panel"><div class="panel-head"><h3>Projets énergétiques</h3></div><div class="terr-projs">${T.proj.filter(p => ['reacteurs', 'stockage'].includes(p.id)).map(p => `<button class="terr-pj ${p.state || 'idea'}" data-action="open-policy" data-id="${p.host}"><span><b>${esc(p.name)}</b><small>${p.state ? PSTATE[p.state] : 'Projet possible'}</small></span>${p.state === 'run' ? `<span class="meter lv-good"><i style="width:${Math.min(1, p.prog) * 100}%"></i></span>` : ''}</button>`).join('')}</div></section>${evBlock}`;
    }
    if (layer === 'entreprises') {
      const fs = T.firms.filter(f => !f.dead).sort((a, b) => (b.jobs || 0) - (a.jobs || 0)).slice(0, 8);
      const IV = T.invest, O = IV.offer, aid = ui.investAid ?? 0.5, sel = O ? (O.cands.find(c => c.id === ui.investCity) || O.cands[0]) : null, ak = aid === 0 ? 0 : aid === 1 ? 2 : 1;
      const offer = O ? `<section class="panel invest"><div class="panel-head"><h3>${I('industrie')} Un investisseur cherche un site</h3><p>${esc(O.name.charAt(0).toUpperCase() + O.name.slice(1))} : ${esc(O.art)} ${esc(O.kind.toLowerCase())}, ${nf0.format(O.jobs)} emplois. Réponse attendue avant ${M.quarterLabel(O.expires + 1)}.</p></div>
        <div class="inv-cands">${O.cands.map(c => `<button class="terr-pj ${sel.id === c.id ? 'run' : ''}" data-action="invest-city" data-id="${c.id}"><span><b>${esc(c.name)}</b><small>${esc((D.REGIONS.find(r => r.id === c.reg) || {}).name || '')}</small></span><b class="num">${pct(c.odds[ak])}</b></button>`).join('')}</div>
        <div class="inv-parts">${[['labor', 'Main-d’œuvre disponible'], ['skill', 'Qualifications'], ['energy', 'Énergie'], ['port', 'Port et logistique']].filter(([k]) => O.need[k]).map(([k, l]) => `<div class="fam-m"><span>${l}</span><span class="meter ${lvlClass(sel.parts[k])}"><i style="width:${sel.parts[k] * 100}%"></i></span><b class="num">${Math.round(sel.parts[k] * 100)}</b></div>`).join('')}<div class="fam-m"><span>Soutien de la région</span><span class="meter ${lvlClass(sel.loc)}"><i style="width:${sel.loc * 100}%"></i></span><b class="num">${Math.round(sel.loc * 100)}</b></div></div>
        <div class="seg-row"><span class="small muted">Aides publiques :</span>${[[0, 'aucune'], [0.5, 'moyennes'], [1, 'maximales']].map(([v, l], i) => `<button class="seg-b ${aid === v ? 'on' : ''}" data-action="invest-aid" data-id="${v}">${l}${sel.cost[i] > 0.05 ? ' · ' + mdf(sel.cost[i]) : ''}</button>`).join('')}</div>
        <div class="fam-acts"><button class="btn primary" data-action="invest-go" data-id="${sel.id}" ${S.capital < 2 ? 'disabled' : ''}>Proposer ${esc(sel.name)} · ${pct(sel.odds[ak])} de chances <span class="cost">${I('capital')}2</span></button></div></section>` : '';
      const sites = IV.sites.length ? `<section class="panel"><div class="panel-head"><h3>Implantations obtenues</h3></div>${IV.sites.map(x => `<div class="kv"><span>${esc(x.kind)} · ${esc((M.geoOf().cities.find(c => c.id === x.city) || {}).name || '')}</span><b class="num">${nf0.format(x.jobs)} emplois</b></div>`).join('')}</section>` : '';
      return `${offer}<section class="panel"><div class="panel-head"><h3>Les grands employeurs</h3><p>Chaque point est une entreprise, placée dans son principal bassin d’emploi.</p></div>
        ${fs.map(f => `<button class="terr-pj" data-action="open-firm" data-id="${f.id}"><span><b>${esc(f.name)}</b><small>${esc(M.STAGES[f.stage] || f.stage)} · ${nf0.format(f.jobs || 0)} emplois</small></span>${f.ev ? `<span class="pill bad">${I('alert')}</span>` : ''}</button>`).join('')}
        <div class="fam-acts"><button class="btn sm" data-action="view" data-id="entreprises">Onglet Entreprises</button></div></section>${sites}${evBlock}`;
    }
    return `<section class="panel"><div class="panel-head"><h3>Région par région</h3><p>Cliquez sur la carte pour ouvrir la fiche d’une région.</p></div>
      ${D.REGIONS.map(r => { const m = regionMetric(ui.terrMetric || 'vote'); return `<button class="terr-pj" data-action="explain-reg" data-id="${r.id}"><span><i class="sw" style="background:${m.col(r.id)}"></i><b>${esc(r.name)}</b></span><b class="num">${esc(m.val(r.id))}</b></button>`; }).join('')}</section>${evBlock}`;
  }
  function viewRegions() {
    const pl = M.poll(S);
    const V = M.voters(S.seed);
    const rows = D.REGIONS.map((rg, k) => ({ rg, k, v: pl.byRegion[k], pop: V.regionShare[k], boost: (S.regionTemp || {})[rg.id] || 0 })).sort((a, b) => b.v - a.v);
    const mode = ui.mapMode || 'vote', re = M.regionEco(S), uNat = M.econStats(S).unemployment * 100;
    const LS = M.locStats(S);
    const MODES = { vote: ['Vote', 'part des électeurs prêts à voter pour vous'], ...(LS ? { pouvoir: ['Pouvoir local', `couleur politique du ${LS.C.title.toLowerCase()}`] } : {}), ...(M.physStats(S) ? { medecins: ['Médecins', 'médecins pour 100 000 habitants (rouge : désert médical)'] } : {}), chomage: ['Chômage', 'taux de chômage (vert : sous la moyenne nationale)'], logement: ['Logement', 'prix des logements, 100 au début du mandat'], services: ['Services publics', 'état des services publics, 100 % au départ'] };
    const PH = mode === 'medecins' ? M.physStats(S) : null;
    const vals = mode === 'medecins' ? PH.regions.map(r => r.density) : mode === 'pouvoir' ? D.REGIONS.map((_, k) => k) : mode === 'vote' ? pl.byRegion : re.map(x => mode === 'chomage' ? x.u : mode === 'logement' ? x.price : x.svc);
    const mapOpt = mode === 'medecins' ? { color: v => supportColor(0.5 + (v / PH.density0 - 0.85) * 1.6), fmt: v => nf0.format(v) } : mode === 'pouvoir' ? { color: k => LS.regions[k].partyObj.color, fmt: k => LS.regions[k].partyObj.short } : mode === 'vote' ? {} : mode === 'chomage' ? { color: v => supportColor(0.5 - (v - uNat) / 12), fmt: v => nf1.format(v) + ' %' } : mode === 'logement' ? { color: v => supportColor(0.5 - (v - 100) / 60), fmt: v => nf0.format(v) } : { color: v => supportColor(0.5 + (v - 1) * 2), fmt: v => pct(v) };
    return `<div class="cols">
      <section class="panel"><div class="panel-head"><h3>Le pays, région par région</h3><p>Couleur : ${MODES[mode][1]}. Cliquez sur une région.</p></div>
        <div class="seg-row">${Object.entries(MODES).map(([k, m]) => `<button class="seg-b ${k === mode ? 'on' : ''}" data-action="map-mode" data-id="${k}">${m[0]}</button>`).join('')}</div>
        ${hexMap(vals, mapOpt)}
        ${mode === 'pouvoir' ? `<div class="legend">${[...new Set(LS.regions.map(x => x.party))].map(pid => `<span><i style="background:${M.party(S, pid).color}"></i>${esc(M.party(S, pid).short)}${pid === S.partyId ? ' (vous)' : (S.coalition || []).includes(pid) ? ' (allié)' : ''}</span>`).join('')}</div>` : ''}
        <div class="legend" ${mode === 'pouvoir' || mode === 'medecins' ? 'hidden' : ''}>${(mode === 'vote' ? ['Hostile', 'Plutôt contre', 'Plutôt pour', 'Acquise'] : mode === 'chomage' ? ['Chômage très au-dessus', 'Au-dessus de la moyenne', 'En dessous', 'Très en dessous'] : mode === 'logement' ? ['Très chers', 'Plus chers', 'Moins chers', 'Bien moins chers'] : ['Très dégradés', 'Dégradés', 'Améliorés', 'Nettement améliorés']).map((l, i) => `<span><i style="background:${supportColor([0.3, 0.45, 0.55, 0.7][i])}"></i>${l}</span>`).join('')}</div>
      </section>
      <section class="panel"><div class="panel-head"><h3>Classement des régions</h3></div>
        <div class="reg-rows">${rows.map(x => `<button class="reg-row" data-action="explain-reg" data-id="${x.rg.id}"><span class="sw" style="background:${supportColor(x.v)}"></span><span><b>${esc(x.rg.name)}</b><small>${pct(x.pop)} des électeurs${x.boost > 0.005 ? ' · plan régional en cours' : ''}</small></span><span class="num ${x.v >= 0.5 ? 'good' : 'bad'}">${pct(x.v)}</span></button>`).join('')}</div>
      </section>
    </div>
    ${localPanel()}`;
  }
  function pyramid(ages, ages0) {
    const labels = ['0-19 ans', '20-39 ans', '40-59 ans', '60-79 ans', '80 ans et +'];
    const W = 520, rowH = 34, H = rowH * 5 + 30, cx = W / 2, max = 0.36, sc = (W / 2 - 70) / max;
    let g = '';
    for (let i = 0; i < 5; i++) {
      const y = 10 + (4 - i) * rowH, v = ages[i] / 2, v0 = ages0 ? ages0[i] / 2 : null;
      const col = i >= 3 ? 'var(--c-fiscalite)' : i === 0 ? 'var(--c-ecologie)' : 'var(--c-economie)';
      g += `<rect x="${cx - 34 - v * sc}" y="${y}" width="${v * sc}" height="${rowH - 6}" rx="4" fill="${col}" opacity=".85"/><rect x="${cx + 34}" y="${y}" width="${v * sc}" height="${rowH - 6}" rx="4" fill="${col}" opacity=".6"/>`;
      if (v0 != null) g += `<line x1="${cx - 34 - v0 * sc}" x2="${cx - 34 - v0 * sc}" y1="${y - 2}" y2="${y + rowH - 4}" class="pyr-ref"/><line x1="${cx + 34 + v0 * sc}" x2="${cx + 34 + v0 * sc}" y1="${y - 2}" y2="${y + rowH - 4}" class="pyr-ref"/>`;
      g += `<text x="${cx}" y="${y + rowH / 2 + 1}" text-anchor="middle" class="pyr-lab">${labels[i].replace(' ans', '')}</text><text x="${cx - 40 - v * sc}" y="${y + rowH / 2 + 1}" text-anchor="end" class="pyr-v">${pct(ages[i])}</text>`;
    }
    g += `<text x="${cx - 34}" y="${H - 4}" text-anchor="end" class="pyr-lab">Femmes</text><text x="${cx + 34}" y="${H - 4}" class="pyr-lab">Hommes</text>`;
    return `<svg class="pyramid" viewBox="0 0 ${W} ${H}" role="img" aria-label="Pyramide des âges">${g}</svg>`;
  }
  const CH_COL = { qual: 'var(--c-economie)', unsk: 'var(--c-fiscalite)', hum: 'var(--c-social)' };
  const OR_COL = { proche: 'var(--c-institutions)', sud: 'var(--c-services)', loin: 'var(--c-securite)' };
  function stackRow(label, parts, cols, names, unit) {
    const tot = Object.values(parts).reduce((a, b) => a + b, 0) || 1;
    return `<div class="stk"><div class="stk-top"><span class="label">${label}</span><span class="small muted">${unit(tot)}</span></div>
      <div class="stk-bar">${Object.entries(parts).map(([k, v]) => `<i style="width:${v / tot * 100}%;background:${cols[k]}" title="${esc(names[k])} : ${unit(v)}"></i>`).join('')}</div>
      <div class="stk-leg">${Object.entries(parts).map(([k, v]) => `<span><i style="background:${cols[k]}"></i>${esc(names[k])} <b>${pct(v / tot)}</b></span>`).join('')}</div></div>`;
  }
  function whoArrives() {
    const d = S.demo, f = M.migrationFlows(S);
    const chN = Object.fromEntries(D.CHANNELS.map(c => [c.id, c.name])), orN = Object.fromEntries(D.ORIGINS.map(o => [o.id, o.name]));
    const k = v => nf0.format(v * 1000) + ' 000';
    const orFlow = { proche: 0, sud: 0, loin: 0 };
    D.CHANNELS.forEach(c => { const m = M.originMix(S, c.id); D.ORIGINS.forEach(o => { orFlow[o.id] += f[c.id] * m[o.id]; }); });
    return `<div class="who-arr"><h4>Qui arrive ?</h4>
      ${stackRow('Arrivées de l’année, par profil', f, CH_COL, chN, v => k(v) + ' / an')}
      ${stackRow('Arrivées de l’année, par origine', orFlow, OR_COL, orN, v => k(v) + ' / an')}
      ${stackRow('Encore à intégrer, par origine', d.orig, OR_COL, orN, v => (v).toLocaleString('fr-FR', { maximumFractionDigits: 2 }) + ' M')}
      <div class="orig-cards">${D.ORIGINS.map(o => `<div class="orig-c" style="--oc:${OR_COL[o.id]}"><b>${esc(o.name)}</b><small>${esc(o.desc)}</small><span class="small">Intégration ${o.dist < 0.4 ? 'rapide' : o.dist < 0.8 ? 'moyenne' : 'lente'}</span></div>`).join('')}</div>
      <div class="actions">${['immigration', 'immig_selection', 'asile', 'integration'].map(pid => `<button class="btn sm" data-action="open-policy" data-id="${pid}">${I(pid)} ${esc(M.POL[pid].name)} · ${esc(M.fmtPol(pid, S.pol[pid]))}</button>`).join('')}</div>
    </div>`;
  }
  function demographyPanel() {
    const d = S.demo, hist = d.history;
    const c0 = M.COUNTRY[S.country] || M.COUNTRY.france;
    const tfr = M.fertility(S), mig = M.netMigration(S), old = M.oldShare(S), dep = M.dependency(S);
    return `<div class="cols">
      <section class="panel"><div class="panel-head"><h3>Démographie</h3><p>Barres : aujourd’hui. Traits : au début de votre mandat. La population évolue chaque année.</p></div>
        ${pyramid(d.ages, c0.demo.ages)}
        <div class="kpis">
          <button class="kpi" data-action="open-fig" data-id="population"><div class="label">Population</div><div class="v">${d.pop.toLocaleString('fr-FR', { maximumFractionDigits: 1 })} M</div><div class="small ${toneOf(d.pop - (d.pop0 || d.pop))}">${Math.abs(d.pop - (d.pop0 || d.pop)) < 0.05 ? 'stable' : sign((d.pop - (d.pop0 || d.pop)) * 1000, x => nf0.format(x)) + ' 000 depuis le début'}</div>${hist.length > 1 ? `<div class="small muted">${nf0.format(hist[hist.length - 1].births * 1000)} 000 naissances, ${nf0.format((hist[hist.length - 1].deaths || 0) * 1000)} 000 décès l’an dernier</div>` : ''}</button>
          <button class="kpi" data-action="open-fig" data-id="actifs"><div class="label">En âge de travailler</div><div class="v ${M.laborFactor(S) < 0.99 ? 'bad' : M.laborFactor(S) > 1.01 ? 'good' : ''}">${nf1.format(M.laborFactor(S) * 100)}</div><div class="small muted">100 au début : moins d’actifs, plus de pénuries de bras</div></button>
          <div class="kpi"><div class="label">Enfants par femme</div><div class="v ${tfr >= 2.05 ? 'good' : tfr < 1.6 ? 'bad' : ''}">${tfr.toLocaleString('fr-FR', { maximumFractionDigits: 2 })}</div><div class="small muted">2,05 pour renouveler les générations</div></div>
          <div class="kpi"><div class="label">Plus de 60 ans</div><div class="v">${pct(old)}</div></div>
          <div class="kpi"><div class="label">Retraités pour 100 actifs</div><div class="v ${dep > d.dep0 + 0.02 ? 'bad' : ''}">${nf0.format(dep * 100)}</div></div>
          <div class="kpi"><div class="label">Solde migratoire</div><div class="v">${sign(mig * 1000, x => nf0.format(x))} 000</div><div class="small muted">${nf0.format(M.grossImmigration(S) * 1000)} 000 arrivées, ${nf0.format(M.emigration(S) * 1000)} 000 départs par an</div></div>
        </div>
        <div class="migr">
          <div><div class="label">Arrivées récentes à intégrer</div><b>${(d.newcomers).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} M</b>${(() => { const ix = M.weightedPressure(S) / d.mig0.wp * 100; return `<small>${pct(M.migrantPressure(S), 1)} de la population · pression d’intégration <b>${nf0.format(ix)}</b> (100 au début du mandat) : ${ix > 140 ? 'au-delà de ce que le pays absorbe sans heurts' : ix > 110 ? 'la capacité d’accueil est sollicitée' : 'le pays absorbe sans difficulté'}</small>
            <span class="press-bar"><i style="width:${Math.min(100, ix / 2)}%"></i><b style="left:55%"></b><b class="hi" style="left:70%"></b></span>`; })()}</div>
          <div><div class="label">S’intègrent chaque année</div><b>${pct(M.integrationRate(S))}</b><small>selon l’effort d’intégration, l’emploi, l’école et la cohésion</small></div>
          <div><div class="label">Cohésion sociale</div><b class="${S.ind.cohesion >= 0.55 ? 'good' : S.ind.cohesion < 0.4 ? 'bad' : ''}">${Math.round(S.ind.cohesion * 100)}</b><small><button class="link" data-action="explain-ind" data-id="cohesion">Pourquoi ?</button></small></div>
        </div>
        ${whoArrives()}
      </section>
      <section class="panel"><div class="panel-head"><h3>Ce qui fait bouger la population</h3></div>
        <ul class="clean demo-why">
          <li>${I('natalite')}<span><b>Natalité</b> : portée par les allocations familiales, les crèches, le congé parental, le logement et l’emploi. Indicateur actuel : ${Math.round(S.ind.natalite * 100)}.</span><button class="btn sm" data-action="explain-ind" data-id="natalite">Voir</button></li>
          <li>${I('immigration')}<span><b>Immigration</b> : elle rajeunit la population et apporte de la main-d’œuvre, mais trop d’arrivées sans intégration fragilisent la cohésion. Une économie dynamique attire, une économie atone fait partir les jeunes diplômés.</span><button class="btn sm" data-action="open-policy" data-id="immigration">Voir</button></li>
          <li>${I('integration')}<span><b>Intégration</b> : langue, emploi, logement. Elle transforme les arrivées en atout plutôt qu’en tension.</span><button class="btn sm" data-action="open-policy" data-id="integration">Voir</button></li>
          <li>${I('pensions')}<span><b>Vieillissement</b> : plus de retraités pour moins d’actifs alourdit le coût des pensions et freine la croissance.</span><button class="btn sm" data-action="open-policy" data-id="pensions">Voir</button></li>
          <li>${I('sante')}<span><b>Santé</b> : un bon système de santé allonge la vie… et augmente aussi le nombre de retraités.</span></li>
        </ul>
        ${hist.length >= 1 ? `<div class="label">Part des plus de 60 ans, année après année</div>` + lineChart([{ values: [M.COUNTRY[S.country].demo.ages[3] + M.COUNTRY[S.country].demo.ages[4], ...hist.map(x => x.old)], color: 'var(--c-fiscalite)', area: true }], { min: 0.1, max: 0.45, ticks: [0.1, 0.2, 0.3, 0.4], fmt: v => Math.round(v * 100) + '%', h: 150, label: 'Vieillissement' }) : '<p class="small muted">Le premier bilan démographique arrive à la fin de l’année.</p>'}
      </section>
    </div>`;
  }
  function regionSheet(id) {
    const k = D.REGIONS.findIndex(r => r.id === id);
    const rg = D.REGIONS[k];
    const pl = M.poll(S);
    const V = M.voters(S.seed).list, E = M.effGroups(S);
    const cnt = {}, tot = { n: 0 };
    V.forEach((v, i) => { if (v.region === k) { tot.n++; E[i].forEach(g => { cnt[g] = (cnt[g] || 0) + 1; }); } });
    const nat = M.shares(S);
    const over = Object.entries(cnt).map(([g, c]) => ({ g, r: (c / tot.n) / Math.max(0.01, nat[g]), s: c / tot.n })).sort((a, b) => b.r - a.r).slice(0, 4);
    const hist = S.history.filter(x => x.reg).map(x => x.reg[k]);
    const re = M.regionEco(S)[k], uNat = M.econStats(S).unemployment * 100;
    return `<div class="sheet-head"><span class="sheet-icon">${I('map')}</span><div><div class="label">Région</div><h2>${esc(rg.name)}</h2><p class="small muted">${esc(rg.desc)}</p></div></div>
      <div class="facts"><div><span class="label">Vote pour vous</span><b class="${pl.byRegion[k] >= 0.5 ? 'good' : 'bad'}">${pct(pl.byRegion[k])}</b></div><div><span class="label">Électeurs</span><b>${pct(M.voters(S.seed).regionShare[k])}</b><small>du corps électoral</small></div></div>
      <div class="facts"><div><span class="label">Chômage</span><b class="${re.u > uNat + 1.5 ? 'bad' : re.u < uNat - 1 ? 'good' : ''}">${nf1.format(re.u)} %</b><small class="${toneOf(re.u0 - re.u)}">${Math.abs(re.u - re.u0) < 0.05 ? 'stable' : sign(re.u - re.u0, v => nf1.format(v)) + ' pt'} depuis le début</small></div>
        <div><span class="label">Prix des logements</span><b class="${re.price > 115 ? 'bad' : ''}">${nf0.format(re.price)}</b><small>100 au début du mandat</small></div>
        <div><span class="label">Services publics</span><b class="${re.svc < 0.92 ? 'bad' : re.svc > 1.03 ? 'good' : ''}">${pct(re.svc)}</b><small>${D.REGION_ECO[id].rural > 0.5 ? 'territoire rural : chaque fermeture compte' : 'de leur niveau de départ'}</small></div></div>
      ${(() => { const L = M.locStats(S); if (!L) return ''; const r = L.regions[k], T = M.regionalPlanTerms(S, id), S_ = STANCE_TXT[r.stance]; return `<div class="loc-sheet" style="--pc:${r.partyObj.color}"><div><span class="label">${esc(L.C.title)}</span><b>${esc(r.pres)}</b><small>${esc(r.partyObj.name)}${r.gov ? ' · votre camp' : ''}</small></div><div><span class="label">Relation avec vous</span><b class="${r.rel < 0.4 ? 'bad' : r.rel >= 0.6 ? 'good' : ''}">${Math.round(r.rel * 100)}</b><small class="${S_[1]}">${S_[0]}</small></div><div><span class="label">Budget</span><b>${mdf(r.money.B)}</b><small>dont ${mdf(r.money.transfers)} versés par l’État</small></div><div><span class="label">Prochaine élection</span><b>${M.quarterLabel(r.next)}</b></div></div>`; })()}
      <div><div class="label">Les filières qui la font vivre</div><div class="chips">${re.top.map(t => `<button class="mini-chip" data-action="open-sector" data-id="${t.id}">${esc(t.short)} · ${pct(t.w)} des emplois <b class="${toneOf(t.dr)}">${deltaJobs(t.dr)}</b></button>`).join('')}</div></div>
      ${(() => { const pj = M.projectsStats(S).filter(x => x.g.reg && x.g.reg[id]); return pj.length ? `<div><div class="label">Grands projets qui concernent la région</div><div class="chips">${pj.map(x => `<button class="mini-chip" data-action="open-policy" data-id="${x.g.host}">${I(x.g.icon)}${esc(x.g.name)} · ${x.p ? esc(STAGES[x.p.state] || 'abandonné') : x.prop ? 'proposé' : 'besoin ' + (x.need >= 0.6 ? 'fort' : x.need >= 0.35 ? 'réel' : 'faible')}</button>`).join('')}</div></div>` : ''; })()}
      ${hist.length > 1 ? lineChart([{ values: hist, color: 'var(--accent)', area: true }], { min: 0.2, max: 0.8, ref: 0.5, ticks: [0.2, 0.5, 0.8], fmt: v => Math.round(v * 100) + '%', h: 120 }) : ''}
      ${(() => { const fx = M.regionalPolicyFx(S, id).sort((a, b) => Math.abs(b.weight) - Math.abs(a.weight)); return fx.length ? `<div><div class="label">Les mesures qui comptent ici</div><div class="reg-pol">${fx.map(f => `<button class="mini-chip" data-action="open-policy" data-id="${f.id}">${I(f.id)}${esc(f.name)} <b class="${toneOf(f.value)}">${pts(f.value)}</b><small>${f.weight > 0 ? '↑ aide' : '↑ pénalise'}</small></button>`).join('')}</div></div>` : ''; })()}
      <div><div class="label">Groupes surreprésentés</div><div class="chips">${over.map(o => `<button class="mini-chip" data-action="explain-grp" data-id="${o.g}">${I(o.g)}${esc(M.GRP[o.g].name)} · ${pct(o.s)}</button>`).join('')}</div></div>
      <div class="actions"><button class="btn primary" data-action="regplan" data-id="${rg.id}">${I('coins')} Plan d’investissement régional</button><span class="small muted">${(T => `Coûte ${T.cost} Md€ à l’État${T.txt ? ' (' + T.txt + ')' : ''}, améliore votre image dans la région pendant quelques trimestres. Un plan par région et par an.`)(M.regionalPlanTerms(S, rg.id))}</span></div>`;
  }

  // ------------------------------------------------------------------ grand dessein
  const dFmt = (d, v) => (v >= 0 ? '+' : '−') + nf1.format(Math.abs(v)) + d.unit.replace(/^ /, ' ');
  function desseinBar() {
    const d = M.desseinStatus(S); if (!d) return '';
    const p = d.done ? 1 : Math.max(0, Math.min(1, d.value / d.goal));
    return `<button class="dessein" data-action="open-dessein">${I(d.icon)}<span class="ds-name"><small>Grand dessein</small><b>${esc(d.name)}</b></span>
      <span class="ds-bar"><i style="width:${p * 100}%" class="${p >= 1 ? 'ok' : ''}"></i></span>
      <span class="ds-val small">${d.done ? 'Toutes les étapes jugées' : `<b class="${d.value >= d.goal ? 'good' : ''}">${esc(dFmt(d, d.value))}</b> / objectif ${esc((d.goal >= 0 ? '+' : '−') + nf1.format(Math.abs(d.goal)) + ' ' + d.unit.trim().split(' ')[0])} · ${esc(M.quarterLabel(d.deadline))}`}</span></button>`;
  }
  function desseinSheet() {
    const d = M.desseinStatus(S); if (!d) return '';
    return `<div class="sheet-head"><span class="sheet-icon">${I(d.icon)}</span><div><div class="label">Grand dessein</div><h2>${esc(d.name)}</h2><p class="small muted">${esc(d.desc)}</p></div></div>
      <div class="facts"><div><span class="label">Aujourd’hui</span><b>${esc(dFmt(d, d.value))}</b><small>depuis le début du mandat</small></div>
        ${d.done ? '' : `<div><span class="label">Prochaine étape</span><b>${esc(dFmt(d, d.goal))}</b><small>jugée à l’élection (${esc(M.quarterLabel(d.deadline))})</small></div>`}</div>
      <div><div class="label">Les étapes</div><ul class="clean ds-steps">${d.goals.map((g, k) => { const r = d.results[k]; return `<li><span>Fin du mandat ${k + 1} : ${esc(dFmt(d, g))}</span>${r ? `<b class="${r.ok ? 'good' : 'bad'}">${r.ok ? 'franchie' : 'manquée'} (${esc(dFmt(d, r.value))})</b>` : '<span class="muted">à venir</span>'}</li>`; }).join('')}</ul>
        <p class="small muted">Une étape franchie mobilise ${d.groups.map(g => esc(M.GRP[g].name.toLowerCase())).join(' et ')} le jour du vote et rapporte du capital politique ; manquée, elle entame la confiance. Les historiens jugeront d’abord votre mandat sur ce dessein.</p></div>
      <div><div class="label">Ses mesures clés, 25 % moins chères en capital</div>${polButtons(d.cheap)}</div>`;
  }
  // ------------------------------------------------------------------ acteurs de la société
  const moodWord = m => m > 0.25 ? ['satisfaits', 'good'] : m > 0.05 ? ['plutôt satisfaits', 'good'] : m > -0.05 ? ['réservés', ''] : m > -0.2 ? ['mécontents', 'warn'] : ['furieux', 'bad'];
  function actorsPanel() {
    const as = M.actorStats(S); if (!as.length) return '';
    return `<section class="panel"><div class="panel-head"><h3>Société civile</h3><p>Ils jugent vos réglages, pèsent sur les votes des députés qui les écoutent et passent à l’action quand ils sont à bout, ou quand ils sont satisfaits. Ils sortent renforcés quand ils obtiennent gain de cause.</p></div>
      <div class="actors">${as.map(a => { const w = moodWord(a.m); return `<article class="actor"><div class="ac-head">${I(a.icon)}<b>${esc(a.short)}</b><span class="pill sm ${w[1]}">${w[0]}</span><button class="link" data-action="open-actor" data-id="${a.id}">Détails</button></div>
        <div class="ac-bars"><span class="small muted">Humeur</span><span class="dbar"><i class="${a.m >= 0 ? 'pos' : 'neg'}" style="${a.m >= 0 ? 'left:50%' : 'right:50%'};width:${Math.min(1, Math.abs(a.m)) * 50}%"></i></span><span class="small muted">Force</span><span class="meter"><i style="width:${a.str * 100}%"></i></span></div>
        ${a.act ? `<p class="small ${a.act.kind === 'low' ? 'bad' : 'good'}">${I(a.act.kind === 'low' ? 'alert' : 'star')} ${esc(a.act.name)}</p>` : ''}
        ${a.grief.length ? `<p class="small"><span class="muted">Leur reprochent :</span> ${a.grief.map(g => g.id && M.POL[g.id] ? `<button class="link" data-action="open-policy" data-id="${g.id}">${esc(g.label.toLowerCase())}</button>` : esc(g.label.toLowerCase())).join(', ')}</p>` : ''}
        ${a.likes.length ? `<p class="small"><span class="muted">Apprécient :</span> ${a.likes.map(g => esc(g.label.toLowerCase())).join(', ')}</p>` : ''}</article>`; }).join('')}</div>
      ${S.court ? `<p class="small bad">${I('justice')} Procès climatique : ${S.court.stage === 'instruction' ? 'l’affaire est en cours d’instruction, jugement dans quelques trimestres' : `l’État est condamné : astreinte de ${nf0.format(S.court.fine * 4)} Md€ par an tant que les émissions (${nf0.format(M.emissions(S).value)} Mt) dépassent la trajectoire fixée par le juge (${nf0.format(S.court.path || 0)} Mt, −5 % par an). Deux trimestres sous la trajectoire et la condamnation est levée`}. <button class="link" data-action="open-fig" data-id="climat_emissions">Voir les émissions</button></p>` : ''}</section>`;
  }
  function actorNote(id, to, levDraft) {
    const changed = Math.abs(to - S.pol[id]) > 1e-9 || Object.keys(levDraft || {}).length;
    const ch = Object.entries(levDraft || {}).map(([k, v]) => ({ id: k, from: S.levEff[k], to: v }));
    const rows = D.ACTORS.map(A => {
      const cares = (A.pol && A.pol[id]) || Object.keys(A.lev || {}).some(k => M.LEV[k] && M.LEV[k].host === id);
      if (!cares) return null;
      const st = changed ? M.actorStance(A, id, to - S.pol[id], ch) : 0, x = S.actors[A.id], w = moodWord(x.m);
      const dir = A.pol && A.pol[id] ? (A.pol[id] > 0 ? 'veulent la voir monter' : 'veulent la voir baisser') : 'surveillent ces réglages';
      return `<span><b>${esc(A.short)}</b> (${w[0]}, force ${pct(x.str)}) : ${changed && Math.abs(st) > 0.02 ? `<b class="${st > 0 ? 'good' : 'bad'}">${st > 0 ? 'soutiennent ce texte' : 'combattent ce texte'}</b>` : dir}</span>`;
    }).filter(Boolean);
    return rows.length ? `<div class="nuance ${changed && rows.some(r => r.includes('combattent')) ? 'on' : ''}">${I('participation')}<span><b>Ce qu’en pensent les acteurs</b> : ${rows.join(' · ')}. Leur pression pèse sur le vote des députés qui les écoutent.</span></div>` : '';
  }
  // ------------------------------------------------------------------ préoccupations des électeurs
  const trendArrow = (now, old) => old == null || Math.abs(now - old) < 0.01 ? '' : now > old ? '↗' : '↘';
  function concernsRow() {
    const cs = M.concerns(S); if (!cs.length) return '';
    return `<div class="concerns"><span class="label">Ce qui préoccupe les électeurs</span>${cs.slice(0, 3).map(c => `<button class="cc-pill" data-action="open-concerns" title="${esc(c.why.join(' · ') || 'Sujet de fond')}">${I(c.icon)}<span>${esc(c.name)}</span><b class="num">${pct(c.share)}</b><small class="${c.yearAgo != null && c.share > c.yearAgo + 0.01 ? 'warn' : 'muted'}">${trendArrow(c.share, c.yearAgo)}</small></button>`).join('')}<button class="link small" data-action="open-concerns">Tout voir</button></div>`;
  }
  function concernsSheet() {
    const cs = M.concerns(S), mx = Math.max(...cs.map(c => c.share));
    return `<div class="sheet-head"><span class="sheet-icon">${I('participation')}</span><div><div class="label">Opinion</div><h2>Ce qui préoccupe les électeurs</h2><p class="small muted">On n’est pas jugé sur tout à la fois. Un sujet qui monte pèse plus lourd dans l’humeur de chaque groupe : les mêmes chiffres vous coûtent ou vous rapportent davantage. L’actualité, relayée par les médias, et la situation du pays font monter ou retomber chaque sujet.</p></div></div>
      <div class="cc-list">${cs.map(c => `<div class="cc-row"><div class="cc-top">${I(c.icon)}<b>${esc(c.name)}</b><span class="cc-bar"><i style="width:${c.share / mx * 100}%"></i></span><b class="num">${pct(c.share)}</b><small class="num ${c.yearAgo != null && c.share > c.yearAgo + 0.01 ? 'warn' : 'muted'}">${c.yearAgo != null && Math.abs(c.share - c.yearAgo) >= 0.005 ? sign((c.share - c.yearAgo) * 100, v => nf0.format(v)) + ' pt en un an' : ''}</small></div>
        <div class="cc-sub small">${c.factor > 1.05 ? `<span class="warn">pèse ×${nf1.format(c.factor)} dans le jugement</span>` : c.factor < 0.95 ? `<span class="muted">pèse moins qu’au début du mandat</span>` : ''}${c.why.map(w => `<span>${esc(w)}</span>`).join('')}${c.media.length ? `<span class="muted">relayé par ${c.media.map(m => esc(M.MED[m].name)).join(', ')}</span>` : ''}<span class="muted">surtout pour ${c.groups.map(g => esc(M.GRP[g].name.toLowerCase())).join(', ')}</span></div></div>`).join('')}</div>`;
  }
  // ------------------------------------------------------------------ commerce avec chaque puissance
  function powerTradeLine(pid) {
    const rt = (S.retal || []).filter(x => x.power === pid), ds = M.activeDeals(S).filter(d => M.DEAL[d.id].power === pid);
    const irr = D.RETALIATION[pid] ? M.provocation(S, pid) : 0;
    const bits = [...rt.map(x => `<button class="pw-trade bad link" data-action="open-policy" data-id="protectionnisme">${I('alert')} Taxe votre ${esc(M.TS_NAME[x.sector])}</button>`),
      ...(!rt.length && irr > 0.08 ? [`<button class="pw-trade warn link" data-action="open-policy" data-id="protectionnisme">${I('alert')} Irritée par vos droits de douane</button>`] : []),
      ...ds.map(d => `<button class="pw-trade good link" data-action="open-policy" data-id="${d.host}">${I('link')} ${esc(M.DEAL[d.id].name)}</button>`)];
    return bits.length ? `<div class="pw-trades">${bits.join('')}</div>` : '';
  }
  // ------------------------------------------------------------------ portraits dessinés (vie privée)
  const SKIN = ['#f3d6c3', '#e9bf9f', '#d5a07b', '#b57d57', '#8b5a3c', '#5c3a27'];
  const HAIRC = ['#1d1814', '#3a2a20', '#6a4630', '#a7774a', '#d5b27a', '#9a4628'];
  const EYEC = ['#4a3526', '#5d7d44', '#46739f', '#6b5b45'];
  const CLOTH = ['#1f2a44', '#3b4049', '#5a2e3a', '#2f4a3a'];
  const KIDCLOTH = ['#e07a3f', '#3f8fd1', '#3aa37a', '#c44f7a'];
  let portraitN = 0;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  function hexMix(a, b, t) { const p = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)); const x = p(a), y = p(b); return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join(''); }
  function portrait(L, age, opt = {}) {
    const id = 'pt' + (++portraitN), kid = age < 16, f = L.sex === 'f';
    const sk = SKIN[L.skin] || SKIN[1], skD = hexMix(sk, '#3b2216', 0.28), skL = hexMix(sk, '#ffffff', 0.18);
    const gray = clamp((age - 48) / 22, 0, 0.85);
    const hc = hexMix(HAIRC[L.hc] || HAIRC[1], '#a9a9a9', gray), hcD = hexMix(hc, '#000000', 0.25);
    const baby = age < 3, w = (baby ? 30 : kid ? 27 : 27 + L.face * 1.6) + (f ? 0 : 1.5), cx = 60, cy = kid ? 66 : 64;
    const top = kid ? 30 : 26, chin = kid ? 98 : 103, jaw = f || kid ? 0.55 : 0.68;
    const half = sgn => `${cx + sgn * w * 0.78},${top} ${cx + sgn * w},${top + 14} ${cx + sgn * w},${cy - 8} C${cx + sgn * w},${cy + 12} ${cx + sgn * (w - 3)},${cy + 24} ${cx + sgn * w * jaw},${chin - 7} C${cx + sgn * w * 0.32},${chin - 1} ${cx + sgn * 6},${chin} ${cx},${chin}`;
    const face = `M${cx},${top} C${half(1)} C${cx - 6},${chin} ${cx - w * 0.32},${chin - 1} ${cx - w * jaw},${chin - 7} C${cx - (w - 3)},${cy + 24} ${cx - w},${cy + 12} ${cx - w},${cy - 8} C${cx - w},${top + 14} ${cx - w * 0.78},${top} ${cx},${top} Z`;
    let g = `<defs><radialGradient id="${id}f" cx="45%" cy="40%" r="70%"><stop offset="0" stop-color="${skL}"/><stop offset=".7" stop-color="${sk}"/><stop offset="1" stop-color="${skD}"/></radialGradient>
      <linearGradient id="${id}h" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${hexMix(hc, '#ffffff', 0.12)}"/><stop offset="1" stop-color="${hcD}"/></linearGradient>
      <clipPath id="${id}c"><circle cx="60" cy="70" r="66"/></clipPath></defs>`;
    g += `<g clip-path="url(#${id}c)"><rect width="120" height="140" fill="${opt.bg || 'var(--surface-2)'}"/>`;
    const H = baby ? (f ? 4 : 0) : L.hair % 5;
    // cheveux de derrière (coupes longues)
    if (f && (H === 0 || H === 3)) g += `<path d="M${cx - w - 6},${cy - 14} C${cx - w - 12},${cy + 30} ${cx - w - 6},${cy + 52} ${cx - w + 4},${cy + 60} L${cx + w - 4},${cy + 60} C${cx + w + 6},${cy + 52} ${cx + w + 12},${cy + 30} ${cx + w + 6},${cy - 14} Z" fill="url(#${id}h)"/>`;
    if (f && H === 1) g += `<path d="M${cx - w - 5},${cy - 14} C${cx - w - 8},${cy + 14} ${cx - w - 4},${cy + 26} ${cx - w + 6},${cy + 30} L${cx + w - 6},${cy + 30} C${cx + w + 4},${cy + 26} ${cx + w + 8},${cy + 14} ${cx + w + 5},${cy - 14} Z" fill="url(#${id}h)"/>`;
    if (f && H === 2) g += `<circle cx="${cx}" cy="${top - 4}" r="11" fill="url(#${id}h)"/>`;
    // corps et vêtements
    const cl = kid ? KIDCLOTH[L.clothes % 4] : CLOTH[L.clothes % 4];
    g += `<rect x="${cx - 10}" y="${chin - 14}" width="20" height="30" fill="${skD}"/>`;
    g += `<path d="M6,142 C8,120 26,${chin + 9} 46,${chin + 6} L74,${chin + 6} C94,${chin + 9} 112,120 114,142 Z" fill="${cl}"/>`;
    if (!kid && !f) g += `<path d="M48,${chin + 6} L60,${chin + 24} L72,${chin + 6} Z" fill="#f4f4f2"/><path d="M58,${chin + 10} L62,${chin + 10} L64,${chin + 30} L60,${chin + 35} L56,${chin + 30} Z" fill="${['#8a2b2b', '#2b4d8a', '#3d3d3d', '#6b4a8a'][L.clothes % 4]}"/><path d="M46,${chin + 6} L57,${chin + 30} L50,${chin + 34} Z M74,${chin + 6} L63,${chin + 30} L70,${chin + 34} Z" fill="${hexMix(cl, '#000000', 0.25)}"/>`;
    if (!kid && f) g += `<path d="M49,${chin + 6} L60,${chin + 20} L71,${chin + 6} Z" fill="${skD}"/><path d="M46,${chin + 6} L58,${chin + 26} L52,${chin + 32} Z M74,${chin + 6} L62,${chin + 26} L68,${chin + 32} Z" fill="${hexMix(cl, '#ffffff', 0.15)}"/><circle cx="60" cy="${chin + 18}" r="1.6" fill="#e9d9a8"/>`;
    if (kid) g += `<path d="M50,${chin + 6} Q60,${chin + 13} 70,${chin + 6}" fill="none" stroke="${hexMix(cl, '#000000', 0.25)}" stroke-width="2"/>`;
    // oreilles et visage
    g += `<ellipse cx="${cx - w - 1}" cy="${cy}" rx="4.5" ry="7.5" fill="${sk}"/><ellipse cx="${cx + w + 1}" cy="${cy}" rx="4.5" ry="7.5" fill="${sk}"/>`;
    g += `<path d="${face}" fill="url(#${id}f)"/>`;
    // rides
    if (age > 44 && !kid) { const o = clamp((age - 44) / 30, 0.15, 0.6); g += `<g fill="none" stroke="${skD}" stroke-width="0.9" stroke-linecap="round" opacity="${o}"><path d="M${cx - 12},${top + 12} Q${cx},${top + 10} ${cx + 12},${top + 12}"/><path d="M${cx - 9},${top + 16} Q${cx},${top + 14.5} ${cx + 9},${top + 16}"/><path d="M${cx - 9},${cy + 12} Q${cx - 12},${cy + 19} ${cx - 10},${cy + 25}"/><path d="M${cx + 9},${cy + 12} Q${cx + 12},${cy + 19} ${cx + 10},${cy + 25}"/>${age > 58 ? `<path d="M${cx - 16},${cy + 3} Q${cx - 11},${cy + 6} ${cx - 6},${cy + 3}"/><path d="M${cx + 16},${cy + 3} Q${cx + 11},${cy + 6} ${cx + 6},${cy + 3}"/>` : ''}</g>`; }
    // joues
    if (f || kid) g += `<ellipse cx="${cx - 15}" cy="${cy + 13}" rx="6" ry="3.5" fill="#e07a7a" opacity=".16"/><ellipse cx="${cx + 15}" cy="${cy + 13}" rx="6" ry="3.5" fill="#e07a7a" opacity=".16"/>`;
    // yeux
    const ey = cy - 2, er = kid ? 1.2 : 1;
    [-1, 1].forEach(sg => { const ex = cx + sg * 11;
      g += `<ellipse cx="${ex}" cy="${ey}" rx="${6.4 * er}" ry="${3.5 * er}" fill="#fbfaf6"/><circle cx="${ex}" cy="${ey + 0.3}" r="${2.9 * er}" fill="${EYEC[L.eye] || EYEC[0]}"/><circle cx="${ex}" cy="${ey + 0.3}" r="${1.35 * er}" fill="#141414"/><circle cx="${ex - 0.9}" cy="${ey - 0.8}" r="0.8" fill="#fff"/>`;
      g += `<path d="M${ex - 6.6 * er},${ey} Q${ex},${ey - 5.2 * er} ${ex + 6.6 * er},${ey}" fill="none" stroke="${f ? '#2a1d17' : skD}" stroke-width="${f ? 1.5 : 1.1}"/>`;
      g += `<path d="M${ex - 6 * sg - (sg > 0 ? 0 : 0)},${ey - 8.5} Q${ex},${ey - 11.5} ${ex + 7 * sg},${ey - 9}" fill="none" stroke="${hcD}" stroke-width="${f ? 1.6 : 2.6}" stroke-linecap="round"/>`; });
    // nez et bouche
    const nw = 3 + (L.nose || 0) * 0.9;
    g += `<path d="M${cx - 1},${ey + 4} Q${cx - 3},${ey + 12} ${cx - nw},${ey + 15} Q${cx},${ey + 18} ${cx + nw},${ey + 15}" fill="none" stroke="${skD}" stroke-width="1.2" stroke-linecap="round" opacity=".75"/>`;
    const my = kid ? cy + 22 : cy + 24, lip = hexMix(sk, f ? '#b8414a' : '#9c5048', f ? 0.6 : 0.4);
    g += `<path d="M${cx - 8},${my} Q${cx - 4},${my - 3} ${cx},${my - 1.6} Q${cx + 4},${my - 3} ${cx + 8},${my} Q${cx},${my + 1.2} ${cx - 8},${my} Z" fill="${lip}"/><path d="M${cx - 8},${my} Q${cx},${my + 6} ${cx + 8},${my} Q${cx},${my + 1.6} ${cx - 8},${my} Z" fill="${hexMix(lip, '#ffffff', 0.12)}"/>`;
    // barbe
    if (!f && !kid && L.beard) {
      if (L.beard === 1) g += `<path d="M${cx - w + 2},${cy + 6} C${cx - w + 2},${cy + 28} ${cx - 12},${chin} ${cx},${chin} C${cx + 12},${chin} ${cx + w - 2},${cy + 28} ${cx + w - 2},${cy + 6} C${cx + w - 6},${cy + 20} ${cx + 10},${my - 4} ${cx},${my - 4} C${cx - 10},${my - 4} ${cx - w + 6},${cy + 20} ${cx - w + 2},${cy + 6} Z" fill="${hc}" opacity=".22"/>`;
      if (L.beard === 2) g += `<path d="M${cx - w + 1},${cy + 4} C${cx - w},${cy + 30} ${cx - 14},${chin + 4} ${cx},${chin + 4} C${cx + 14},${chin + 4} ${cx + w},${cy + 30} ${cx + w - 1},${cy + 4} C${cx + w - 6},${cy + 18} ${cx + 12},${my - 5} ${cx},${my - 5} C${cx - 12},${my - 5} ${cx - w + 6},${cy + 18} ${cx - w + 1},${cy + 4} Z M${cx - 9},${my + 0.5} Q${cx},${my + 7} ${cx + 9},${my + 0.5} Q${cx},${my + 3} ${cx - 9},${my + 0.5} Z" fill="url(#${id}h)" fill-rule="evenodd"/>`;
      if (L.beard >= 2) g += `<path d="M${cx - 10},${my - 1.5} Q${cx},${my - 7} ${cx + 10},${my - 1.5} Q${cx},${my - 4} ${cx - 10},${my - 1.5} Z" fill="${hc}"/>`;
    }
    // cheveux de devant
    const cap = (hl, side) => `M${cx - w - 3},${cy - 4} C${cx - w - 5},${top - 2} ${cx - w * 0.5},${top - 10} ${cx},${top - 10} C${cx + w * 0.5},${top - 10} ${cx + w + 5},${top - 2} ${cx + w + 3},${cy - 4} C${cx + w},${cy - 16} ${cx + w * 0.55 + side},${top + hl} ${cx + side},${top + hl - 2} C${cx - w * 0.4 + side},${top + hl} ${cx - w},${cy - 18} ${cx - w - 3},${cy - 4} Z`;
    if (f) {
      if (H === 4) g += `<path d="${cap(10, 6)}" fill="url(#${id}h)"/>`;
      else g += `<path d="${cap(8, H === 3 ? -6 : 5)}" fill="url(#${id}h)"/>` + (H === 0 || H === 3 ? `<path d="M${cx - w - 3},${cy - 6} C${cx - w - 1},${cy + 14} ${cx - w + 3},${cy + 28} ${cx - w + 1},${cy + 40} L${cx - w - 6},${cy + 40} C${cx - w - 9},${cy + 20} ${cx - w - 7},${cy} ${cx - w - 3},${cy - 6} Z M${cx + w + 3},${cy - 6} C${cx + w + 1},${cy + 14} ${cx + w - 3},${cy + 28} ${cx + w - 1},${cy + 40} L${cx + w + 6},${cy + 40} C${cx + w + 9},${cy + 20} ${cx + w + 7},${cy} ${cx + w + 3},${cy - 6} Z" fill="url(#${id}h)"/>` : '');
    } else {
      if (H === 2) g += `<path d="M${cx - w - 3},${cy - 2} C${cx - w - 3},${cy - 16} ${cx - w + 2},${cy - 22} ${cx - w + 6},${cy - 22} L${cx - w + 4},${cy - 4} Z M${cx + w + 3},${cy - 2} C${cx + w + 3},${cy - 16} ${cx + w - 2},${cy - 22} ${cx + w - 6},${cy - 22} L${cx + w - 4},${cy - 4} Z" fill="url(#${id}h)"/><path d="M${cx - 10},${top + 4} Q${cx},${top} ${cx + 10},${top + 4}" stroke="${skL}" stroke-width="3" opacity=".5" fill="none"/>`;
      else if (H === 4) g += `<path d="${cap(6, 0)}" fill="url(#${id}h)"/>` + Array.from({ length: 9 }, (_, i) => `<circle cx="${cx - w + 2 + i * (w * 2 - 4) / 8}" cy="${top - 4 + (i % 2) * 3}" r="5.5" fill="url(#${id}h)"/>`).join('');
      else g += `<path d="${cap(H === 3 ? 13 : H === 1 ? 7 : 8, H === 1 ? -9 : 0)}" fill="url(#${id}h)"/>`;
    }
    if (L.glasses && !kid) g += `<g fill="#ffffff" fill-opacity=".1" stroke="#262626" stroke-width="1.5"><rect x="${cx - 19}" y="${ey - 6}" width="15" height="11" rx="4"/><rect x="${cx + 4}" y="${ey - 6}" width="15" height="11" rx="4"/></g><path d="M${cx - 4},${ey - 1} Q${cx},${ey - 3} ${cx + 4},${ey - 1}" stroke="#262626" stroke-width="1.4" fill="none"/>`;
    g += `</g><circle cx="60" cy="70" r="65" fill="none" stroke="${opt.ring || 'var(--line)'}" stroke-width="${opt.ring ? 4 : 2}"/>`;
    return `<svg class="portrait ${opt.cls || ''}" viewBox="-6 4 132 132" role="img" aria-label="${esc(opt.label || 'Portrait')}">${g}</svg>`;
  }
  // ------------------------------------------------------------------ vue : vie privée
  const LOOK_OPTS = [['skin', 'Teint'], ['hair', 'Coiffure'], ['hc', 'Cheveux'], ['eye', 'Yeux'], ['face', 'Visage'], ['nose', 'Nez'], ['clothes', 'Tenue']];
  function meter3(label, v, inv) { const cls = inv ? (v > 0.7 ? 'lv-bad' : v > 0.45 ? 'lv-mid' : 'lv-good') : lvlClass(v); return `<div class="fam-m"><span>${label}</span><span class="meter ${cls}"><i style="width:${v * 100}%"></i></span><b class="num">${Math.round(v * 100)}</b></div>`; }
  function viewFamille() {
    const F = M.famStats(S); if (!F) return '<div class="page"><section class="panel"><p class="small muted">Vie privée indisponible dans cette partie.</p></section></div>';
    const me = F.me, L = me.look, sp = F.spouse, edit = !!ui.famEdit, f = L.sex === 'f';
    const stressTxt = me.stress > 0.8 ? 'au bord de l’épuisement' : me.stress > 0.6 ? 'sous forte pression' : me.stress > 0.35 ? 'tendu mais solide' : 'serein';
    const hero = `<section class="panel fam-hero">
      <div class="fam-me">${portrait(L, me.age, { cls: 'xl', ring: M.party(S, S.partyId).color, label: me.name })}
        <div><div class="label">${f ? 'La cheffe du gouvernement' : 'Le chef du gouvernement'}</div><h2>${esc(me.name)}</h2>
          <p class="small muted">${me.age} ans · ${esc(M.party(S, S.partyId).name)} · ${stressTxt}</p>
          ${meter3('Stress', me.stress, true)}${meter3('Santé', me.health)}${sp && sp.stage !== 'ex' ? meter3('Harmonie du couple', S.fam.harmony) : ''}
          <div class="fam-acts"><button class="btn sm" data-action="fam-edit">${I('user')} ${edit ? 'Terminer' : 'Modifier mon apparence'}</button></div></div></div>
      ${edit ? `<div class="fam-edit"><div class="seg-row"><button class="seg-b ${!f ? 'on' : ''}" data-action="fam-look" data-id="sex" data-v="m">Homme</button><button class="seg-b ${f ? 'on' : ''}" data-action="fam-look" data-id="sex" data-v="f">Femme</button><button class="seg-b" data-action="fam-rename">Autre prénom</button></div>
        <div class="fam-opts">${LOOK_OPTS.map(([k, l]) => `<button class="chip" data-action="fam-look" data-id="${k}">${l} ›</button>`).join('')}<button class="chip ${L.glasses ? 'on' : ''}" data-action="fam-look" data-id="glasses">Lunettes</button>${!f ? `<button class="chip" data-action="fam-look" data-id="beard">Barbe ›</button>` : ''}</div>
        <p class="small muted">Chaque bouton fait défiler les variantes.</p></div>` : ''}
      <p class="small muted fam-note">Le stress monte avec les crises, les grèves et les mauvais sondages ; trop haut, il use la santé et le couple. Les choix de vie privée pèsent peu sur l’opinion, mais ils comptent.</p>
    </section>`;
    let couple;
    if (!sp || sp.stage === 'ex') {
      couple = `<section class="panel"><div class="panel-head"><h3>${sp ? 'Refaire sa vie' : 'Rencontres'}</h3><p>${sp ? `Depuis votre séparation d’avec ${esc(sp.first)}, la presse guette chacune de vos sorties.` : 'Vous êtes célibataire. Trois personnes croisées récemment vous ont marqué : à vous de choisir avec qui vous afficher.'}</p></div>
        <div class="seg-row"><span class="small muted">Vous cherchez :</span><button class="seg-b ${S.fam.wantSex === 'f' ? 'on' : ''}" data-action="fam-want" data-id="f">une femme</button><button class="seg-b ${S.fam.wantSex === 'm' ? 'on' : ''}" data-action="fam-want" data-id="m">un homme</button></div>
        <div class="suitors">${F.suitors.map((c, k) => `<article class="suitor">${portrait(c.look, c.age, { cls: 'lg', label: c.first })}
          <h4>${esc(c.first)} ${esc(c.last)}</h4><small>${c.age} ans · ${esc(c.jobName)}</small>
          <span class="pill">${esc(c.traitName)}</span>
          <p class="small">${esc(c.jobDesc)} ${esc(c.traitDesc)}</p>
          <button class="btn sm primary" data-action="fam-meet" data-id="${k}" ${S.capital < 1 ? 'disabled' : ''}>Faire connaissance <span class="cost">${I('capital')}1</span></button></article>`).join('')}</div></section>`;
    } else {
      const si = F.spouseInfo;
      couple = `<section class="panel"><div class="panel-head"><h3>${sp.stage === 'marie' ? (sp.sex === 'f' ? 'Votre épouse' : 'Votre époux') : 'Votre couple'}</h3><p>${sp.stage === 'marie' ? `Mariés en ${M.quarterLabel(sp.wedding)}.` : `Ensemble depuis ${M.quarterLabel(sp.since)}.`}</p></div>
        <div class="fam-spouse">${portrait(sp.look, sp.age, { cls: 'lg', label: sp.first })}
          <div><h4>${esc(sp.first)} ${esc(sp.last)}</h4><small>${sp.age} ans · ${esc(si.jobName)} · <b>${esc(si.traitName)}</b></small>
            <p class="small">${esc(si.jobDesc)} ${esc(si.traitDesc)}</p>
            <div class="fam-acts">
              ${sp.stage === 'couple' ? `<button class="btn sm primary" data-action="fam-propose" ${F.canPropose ? '' : 'disabled'} title="${F.canPropose ? '' : 'Possible après deux trimestres ensemble'}">Demander en mariage</button>` : ''}
              <button class="btn sm" data-action="fam-public" ${F.pubWait ? 'disabled' : ''}>Apparaître ensemble en public${F.pubWait ? ` · dans ${F.pubWait} trim.` : ''}</button>
              <label class="small"><input type="checkbox" data-action="fam-toggle" data-id="privacy" ${S.fam.privacy ? 'checked' : ''}> Protéger notre vie privée</label>
              ${sp.stage === 'marie' ? `<label class="small"><input type="checkbox" data-action="fam-toggle" data-id="wantKids" ${S.fam.wantKids ? 'checked' : ''}> Nous voulons un enfant${F.kids.length ? ' de plus' : ''}</label>` : ''}
            </div></div></div></section>`;
    }
    const kids = F.kids.length ? `<section class="panel"><div class="panel-head"><h3>Vos enfants</h3><p>Ils grandissent sous l’œil des caméras : fiertés et frasques font l’actualité.</p></div>
      <div class="kids">${F.kids.map(k => `<article class="kid">${portrait(k.look, k.age, { cls: 'md', label: k.first })}<div><h4>${esc(k.first)}</h4><small>${k.age === 0 ? 'nouveau-né' : k.age + ' an' + (k.age > 1 ? 's' : '')}${k.adopted ? ' · adopté' + (k.sex === 'f' ? 'e' : '') : ''} · ${esc(k.traitName)}</small><p class="small muted">${esc(k.traitDesc)}</p>
        ${k.school ? `<div class="fam-acts"><span class="small"><b>Entrée au collège</b> :</span><button class="btn sm" data-action="fam-school" data-id="${k.id}" data-v="public">Public</button><button class="btn sm" data-action="fam-school" data-id="${k.id}" data-v="prive">Privé</button></div>` : k.schoolChoice ? `<small class="muted">Collège ${k.schoolChoice === 'prive' ? 'privé' : 'public'}</small>` : ''}</div></article>`).join('')}</div></section>` : '';
    const ev = S.fam.events.slice(0, 8);
    return `<div class="page">${hero}
      <div class="fam-actions panel"><div><b>Une soirée en famille</b><small>Le stress baisse, le couple et les enfants vous retrouvent. Une fois par trimestre.</small></div><button class="btn primary" data-action="fam-time" ${F.timeDone || S.capital < 1 ? 'disabled' : ''}>${F.timeDone ? 'Déjà fait ce trimestre' : 'Rentrer tôt ce soir'} <span class="cost">${I('capital')}1</span></button></div>
      ${couple}${kids}
      ${ev.length ? `<section class="panel"><div class="panel-head"><h3>Chronique familiale</h3></div><ul class="clean fam-log">${ev.map(e => `<li class="${e.kind}"><span class="ag-q">${M.quarterLabel(e.turn)}</span><span>${esc(e.text)}</span></li>`).join('')}</ul></section>` : ''}
    </div>`;
  }
  // ------------------------------------------------------------------ vue : Europe et monde
  // ------------------------------------------------------------------ rapports de force
  const PW_COL = { moi: 'var(--accent)', union: '#2a62c9', atlantique: '#3b6fb6', orient: '#c0392b', sud: '#b7791f' };
  const PW_PART = [['market', 'Marché'], ['military', 'Armée'], ['tech', 'Technologie'], ['money', 'Monnaie'], ['critical', 'Indépendance (énergie, matières)'], ['influence', 'Influence diplomatique']];
  function oddsTri(o) {
    const seg = (v, cls, l) => `<i class="${cls}" style="width:${(v * 100).toFixed(1)}%" title="${l} : ${nf0.format(v * 100)} %">${v > 0.14 ? `<span>${nf0.format(v * 100)} %</span>` : ''}</i>`;
    return `<span class="tri">${seg(o.cede, 'c', 'Ils cèdent')}${seg(o.retal, 'r', 'Ils ripostent')}${seg(o.esc, 'e', 'Escalade')}</span>`;
  }
  // ------------------------------------------------------------------ rapports de force : un classement, six tuiles, une fiche par puissance
  const escDots = n => `<span class="esc-d">${[0, 1, 2, 3, 4].map(i => `<i class="${i <= n ? 'on e' + n : ''}"></i>`).join('')}</span>`;
  function rankStrip(W) {
    return `<div class="wr-strip">${W.R.map(r => `<button class="wr ${r.me ? 'me' : ''}" data-action="${r.me ? 'open-pwme' : r.id === 'union' ? 'monde-tab' : 'open-actor'}" data-id="${r.me ? '' : r.id === 'union' ? 'europe' : r.id}" style="--ac:${r.color}">
      <span class="wr-r">${r.rank}</span><span class="wr-n"><b>${esc(r.me ? r.name : r.name.replace('Golfe et pays émergents', 'Golfe et émergents'))}</b><small>${r.idx} pts${r.d ? ` <em class="${r.d > 0 ? 'good' : 'bad'}">${r.d > 0 ? '▲' : '▼'}${Math.abs(r.d)}</em>` : ''}</small></span></button>`).join('')}</div>`;
  }
  function actorTile(a) {
    const relT = a.rel > 0.6 ? 'good' : a.rel > 0.4 ? '' : 'bad';
    const tags = [a.accord ? `<span class="good">${I('handshake')}accord</span>` : '', a.crisis ? `<span class="bad">${I('alert')}crise</span>` : '', a.retal ? `<span class="bad">${I('exportations')}surtaxes subies</span>` : '', a.m.tariff > 0.004 ? `<span>vos droits ${Math.round(a.m.tariff * 100)} %</span>` : '', a.m.sanc > 0.05 ? `<span class="bad">sanctions</span>` : '', a.m.export > 0.05 ? `<span>contrôles</span>` : '', a.m.arms + a.m.tech + a.m.aid > 0.05 ? `<span class="good">coopération</span>` : '', a.coal && a.coal.ok && a.m.via !== 'nation' ? `<span class="good">${a.m.via === 'ue' ? 'avec l’Union' : 'avec les alliés'}</span>` : ''].filter(Boolean).join('');
    const alert = a.offer ? `<p class="at-al offer">${I('handshake')}<span>Offre : ${esc(a.offer.title.toLowerCase())}</span></p>` : a.intent ? `<p class="at-al bad">${I('alert')}<span>${esc(a.intent.text.split(':')[0])}</span></p>` : '';
    return `<button class="at" data-action="open-actor" data-id="${a.id}" style="--ac:${a.color}">
      <div class="at-h"><span class="at-rk">${a.rank}<small>e</small></span><span class="at-n"><b>${esc(a.name)}</b><small>${a.idx} pts de puissance${a.d ? ` · <em class="${a.d > 0 ? 'good' : 'bad'}">${a.d > 0 ? '▲' : '▼'} ${Math.abs(a.d)}</em>` : ''}</small></span></div>
      <div class="at-rel"><small>Relation</small><span class="meter ${relT === 'good' ? 'lv-good' : relT === 'bad' ? 'lv-bad' : 'lv-mid'}"><i style="width:${(a.rel * 100).toFixed(0)}%"></i></span><b class="num">${nf0.format(a.rel * 100)}</b></div>
      <div class="at-esc">${escDots(a.esc)}<small>${esc(a.escName)}</small></div>
      ${tags ? `<div class="at-tags">${tags}</div>` : ''}${alert}</button>`;
  }
  function viewPower() {
    const W = M.wpStats(S), P = M.powerStats(S), me = W.me;
    const net = P.gains.reduce((a, g) => a + g.value, 0);
    const credW = P.cred > 0.65 ? 'redoutée' : P.cred > 0.45 ? 'prise au sérieux' : P.cred > 0.3 ? 'écoutée poliment' : 'ignorée';
    const goal = W.goal;
    return `${P.nego ? negoPanel(P) : ''}<section class="panel pw2-hero"><div class="panel-head"><h3>Le classement des puissances</h3><p>Économie, armée, technologie, monnaie, indépendance et influence. Vos mesures font monter ou descendre les autres, et vous avec. Cliquez sur une puissance pour la gérer.</p></div>
        ${rankStrip(W)}
        <div class="pw2-k">
          <button class="pk" data-action="open-pwme"><small>Votre rang</small><b>${me.rank}<sup>e</sup></b><em>${goal.rank ? `objectif : ${goal.rank}e en ${goal.year}${goal.done ? (goal.done === 'ok' ? ' · atteint' : ' · manqué') : ''}` : 'fixer un objectif →'}</em></button>
          <div class="pk"><small>Votre crédibilité</small><b>${nf0.format(P.cred * 100)}</b><em>${credW}</em></div>
          <div class="pk"><small>Bilan de vos rapports de force</small><b class="${net >= 0 ? 'good' : 'bad'}">${net >= 0 ? '+' : '−'}${mdf(Math.abs(net))}</b><em>par an</em></div>
          <div class="pk"><small>Accords en vigueur</small><b>${P.accords.length}</b><em>${P.crises.length ? `<span class="bad">${P.crises.length} crise${P.crises.length > 1 ? 's' : ''} en cours</span>` : 'aucune crise'}</em></div>
        </div></section>
      <div class="at-grid">${W.actors.map(actorTile).join('')}</div>
      ${pairPanel()}
      <p class="small muted pw2-foot">${I('info')} Les droits de douane changent en fin de trimestre et coûtent du capital ; les autres mesures agissent progressivement. Une puissance frappée prépare sa riposte : elle est annoncée un trimestre à l’avance, le temps de reculer ou de chercher des alliés.</p>`;
  }
  // les puissances entre elles : un réseau de relations qui bouge
  const PAIR_POS = { usa: [90, 130], asie: [320, 38], russie: [560, 48], chine: [470, 138], inde: [560, 226], golfe: [300, 222] };
  function pairPanel() {
    const P = M.pairStats(S), col = v => v > 0.2 ? 'var(--good)' : v < -0.2 ? 'var(--bad)' : 'var(--muted)';
    const edges = P.pairs.map(p => { const [x1, y1] = PAIR_POS[p.a], [x2, y2] = PAIR_POS[p.b]; return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" style="stroke:${col(p.v)}" stroke-width="${(1.2 + 4 * Math.abs(p.v)).toFixed(1)}" stroke-linecap="round" ${Math.abs(p.v) <= 0.2 ? 'stroke-dasharray="4 5"' : ''} opacity=".75"><title>${esc(p.A.name)} — ${esc(p.B.name)} : ${esc(p.word.toLowerCase())}</title></line>`; }).join('');
    const nodes = Object.entries(PAIR_POS).map(([id, [x, y]]) => { const A = M.WPA.find(a => a.id === id); return `<g><circle cx="${x}" cy="${y}" r="21" style="fill:var(--surface);stroke:${A.color}" stroke-width="2.5"/><text x="${x}" y="${y + 4}" text-anchor="middle" font-size="11" font-weight="600" style="fill:var(--ink)">${({ usa: 'US', chine: 'CN', russie: 'RU', golfe: 'GCC', inde: 'IN', asie: 'JP·KR' })[id]}</text><text x="${x}" y="${y + (y > 130 ? 36 : -28)}" text-anchor="middle" font-size="11" style="fill:var(--muted)">${esc(id === 'golfe' ? 'Golfe' : id === 'asie' ? 'Japon-Corée' : A.name)}</text></g>`; }).join('');
    const v = id => P.pairs.find(p => p.id === id).v, notes = [];
    if (P.flood) notes.push(['bad', 'Washington ferme son marché : les produits chinois refluent vers l’Europe, les guerres des prix sont plus fréquentes et plus dures.']);
    if (v('usa-chine') < -0.4) notes.push(['good', 'Des industriels quittent la Chine : attendez-vous à des offres d’implantation. Votre attractivité fera la différence.']);
    if (v('usa-chine') < -0.6) notes.push(['bad', 'Rivalité extrême : le risque d’une crise à Taïwan, et d’une pénurie de puces, grimpe.']);
    if (v('russie-chine') > 0.6) notes.push(['warn', 'Moscou s’appuie sur Pékin : vos sanctions contre la Russie mordent moins.']);
    if (v('golfe-chine') > 0.4) notes.push(['warn', 'Pékin gagne du terrain dans le Golfe : le baril devient plus volatil.']);
    if (v('usa-chine') > -0.2) notes.push(['good', 'Détente sino-américaine : moins de pression chinoise sur vos marchés.']);
    if (!notes.length) notes.push(['', 'Pas de bascule en vue : les grands équilibres tiennent.']);
    const rows = P.pairs.slice().sort((a, b) => Math.abs(b.v) - Math.abs(a.v)).map(p => { const d = p.h.length > 4 ? p.v - p.h[p.h.length - 5] : 0;
      return `<div class="pr-r"><span class="pr-n"><i style="background:${p.A.color}"></i><i style="background:${p.B.color}"></i>${esc(p.id === 'golfe-chine' ? 'Golfe' : p.A.name === 'Japon et Corée du Sud' ? 'Japon-Corée' : p.A.name)} — ${esc(p.B.name === 'Golfe et pays émergents' ? 'Golfe' : p.B.name === 'Japon et Corée du Sud' ? 'Japon-Corée' : p.B.name)}</span><span class="pr-w" style="color:${col(p.v)}">${esc(p.word)}</span>${p.h.length > 1 ? spark(p.h, p.v > 0.2 ? 'good' : p.v < -0.2 ? 'bad' : '') : '<span></span>'}<small class="num ${Math.abs(d) < 0.03 ? 'muted' : ''}">${Math.abs(d) < 0.03 ? 'stable' : (d > 0 ? '▲ se rapprochent' : '▼ s’éloignent')}</small></div>`; }).join('');
    return `<section class="panel pr"><div class="panel-head"><h3>Entre les puissances</h3><p>Leurs relations bougent d’elles-mêmes, et vos choix les déplacent : sanctionner Moscou la pousse vers Pékin, taxer la Chine durcit sa rivalité avec Washington. Chaque bascule ouvre une occasion ou un danger.</p></div>
      <div class="pr-grid"><svg class="pr-net" viewBox="0 0 640 262" role="img" aria-label="Réseau des relations entre puissances">${edges}${nodes}</svg>
        <div class="pr-side"><div class="pr-notes">${notes.map(([t, x]) => `<p class="pr-note ${t}">${esc(x)}</p>`).join('')}</div>
          ${P.reloc ? `<button class="br-i new" data-action="open-reloc"><span class="br-ic">${I('industrie')}</span><span class="br-t"><b>Une usine quitte la Chine</b><small>${esc(P.reloc.what)} · décider avant ${esc(M.quarterLabel(P.reloc.until))}</small></span></button>` : ''}</div></div>
      <div class="pr-list">${rows}</div>
      <div class="legend"><span><i style="background:var(--good)"></i>Alliés ou partenaires</span><span><i style="background:var(--muted)"></i>Méfiance</span><span><i style="background:var(--bad)"></i>Rivaux ou hostiles</span><span class="muted">épaisseur : intensité</span></div></section>`;
  }
  // la fiche d'une puissance
  function actorSheet(id) {
    const W = M.wpStats(S), a = W.actors.find(x => x.id === id); if (!a) return domActorSheet(id);
    const P = M.powerStats(S), p = a.pid ? P.partners.find(x => x.id === a.pid) : null, m = a.m, E = a.E;
    const D = a.D, dmax = Math.max(...D.mine.map(x => x.v), ...D.theirs.map(x => x.v), 1);
    const sl2 = (f, label, o) => sl(label, m[f], { k: 'wp', pid: a.id, f, ...o });
    const fav = D.ratio >= 1.2 ? ['Ils ont plus à perdre que vous : vous pouvez durcir le ton.', 'good'] : D.ratio <= 0.8 ? ['Vous avez plus à perdre qu’eux : la confrontation vous coûterait cher.', 'bad'] : ['Dépendance équilibrée.', ''];
    const ladder = M.ESC.map((n, i) => `<span class="esc-s ${i === a.esc ? 'on e' + i : i < a.esc ? 'past' : ''}"><i></i><small>${esc(n)}</small></span>`).join('');
    return `<div class="sheet-head as-h" style="--ac:${a.color}"><span class="sheet-icon as-rk">${a.rank}<small>e</small></span><div><div class="label">Rapport de force · ${a.idx} points de puissance${a.d ? ` (${a.d > 0 ? '+' : '−'}${Math.abs(a.d)} sur un an)` : ''}</div><h2>${esc(a.name)}</h2><p class="small muted">Ce qu’ils veulent : ${esc(a.wants.join(' ; ').toLowerCase())}.</p></div></div>
      <div class="as-meters"><div><small>Relation</small><span class="meter ${a.rel > 0.6 ? 'lv-good' : a.rel > 0.4 ? 'lv-mid' : 'lv-bad'}"><i style="width:${(a.rel * 100).toFixed(0)}%"></i></span><b>${nf0.format(a.rel * 100)}</b></div>
        <div><small>Confiance</small><span class="meter lv-good"><i style="width:${(a.trust * 100).toFixed(0)}%"></i></span><b>${nf0.format(a.trust * 100)}</b></div>
        <div><small>Rancune</small><span class="meter lv-bad"><i style="width:${(a.grudge * 100).toFixed(0)}%"></i></span><b>${nf0.format(a.grudge * 100)}</b></div></div>
      <div class="esc-l">${ladder}</div>
      ${a.offer ? `<div class="as-offer"><div><small>Leur offre · jusqu’en ${esc(M.quarterLabel(a.offer.until))}</small><b>${esc(a.offer.title)}</b><p class="small">${esc(a.offer.text)}</p></div><div class="actions"><button class="btn primary" data-action="wp-offer" data-id="${a.id}" data-v="1">Accepter</button><button class="btn" data-action="wp-offer" data-id="${a.id}" data-v="0">Décliner</button></div></div>` : ''}
      ${a.intent ? `<div class="nuance on">${I('alert')}<span><b>Leur intention</b> : ${esc(a.intent.text)}</span></div>` : ''}
      <div class="label">Vos échanges, produit par produit</div>
      <div class="fl2">${D.mine.map(x => { const tone = x.sub > 0.15 ? 'good' : ''; return `<button class="fl2-r" data-action="open-flow" data-id="${a.id}" data-i="${x.i}"><span class="fl2-n"><b>${esc(x.what)}</b><small>vous leur achetez${x.crit > 0.75 ? ' · <em class="bad">dépendance critique</em>' : ''}</small></span>
          <span class="fl2-v"><b class="num">${mdf(x.v)}</b><small class="${x.v < x.base * 0.97 ? 'good' : ''}">${x.v < x.base * 0.97 ? '▼ ' + mdf(x.base - x.v) + ' depuis le début' : 'par an'}</small></span>
          <span class="fl2-s"><span class="fl2-bar"><i style="width:${(Math.max(0, x.sub) * 100).toFixed(0)}%"></i></span><small class="${x.sub < -0.02 ? 'bad' : tone}">${x.fil === 'energie' ? (Math.abs(x.sub) < 0.01 ? 'volume stable' : x.sub < 0 ? `volume en hausse de ${nf0.format(-x.sub * 100)} %` : `volume réduit de ${nf0.format(x.sub * 100)} %`) : nf0.format(x.sub * 100) + ' % produit chez vous'}</small></span>
          <span class="fl2-t ${x.t > 0 ? 'on' : ''}">${x.t > 0 ? 'droits ' + Math.round(x.t * 100) + ' %' : 'régler'} ›</span></button>`; }).join('')}
        ${D.theirs.map(x => `<button class="fl2-r ex" data-action="open-flowx" data-id="${a.id}" data-i="${x.i}"><span class="fl2-n"><b>${esc(x.what)}</b><small>ils vous achètent${x.taxed ? ' · <em class="bad">surtaxé</em>' : ''}</small></span><span class="fl2-v"><b class="num">${mdf(x.v)}</b><small class="${x.v > x.base * 1.03 ? 'good' : x.v < x.base * 0.97 ? 'bad' : ''}">${x.v > x.base * 1.03 ? '▲ ' + mdf(x.v - x.base) + ' depuis le début' : x.v < x.base * 0.97 ? '▼ surtaxes ou recul' : 'par an'}</small></span><span class="fl2-s"><small>${x.xs > 0 ? 'soutien à l’export ' + Math.round(x.xs * 100) + ' %' : 'vos ventes'}</small></span><span class="fl2-t ${x.xs > 0 ? 'on good' : ''}">${x.xs > 0 ? 'soutenu' : 'soutenir'} ›</span></button>`).join('')}</div>
      <p class="small ${fav[1]}">${fav[0]} Rapporté à la taille de chacun, leur douleur vaut <b>×${nf1.format(D.ratio)}</b> la vôtre. Ouvrez un produit pour le taxer précisément et voir la courbe des effets.</p>
      <div class="label">Vos mesures</div>
      <div class="seg-row sm wp-via">${Object.entries(M.WP_VIA).map(([v, V]) => `<button class="seg-b ${m.via === v ? 'on' : ''}" data-action="wp-via" data-id="${a.id}" data-v="${v}">${esc(V.name)}${v !== 'nation' ? ` · ${nf0.format(a.coalOdds[v] * 100)} %` : ''}</button>`).join('')}</div>
      <p class="small muted">${m.via === 'nation' ? 'Seul, vos mesures pèsent peu et vous encaissez seul les ripostes.' : `${m.via === 'ue' ? 'Avec l’Union' : 'Avec les alliés'}, l’effet est ×${M.WP_VIA[m.via].k} et la riposte se dilue, si la coalition se forme (chance indiquée).`}${a.coal ? ` Dernière tentative : ${a.coal.ok ? 'coalition formée' : 'refusée'}.` : ''}</p>
      <div class="wp-sl"><div><div class="label sub">Faire pression</div>
        ${sl2('tariff', 'Droits de douane', { fmt: 'pct', min: 0, max: 0.4, step: 0.05, ends: ['aucun', '40 %'] })}
        ${sl2('export', 'Contrôle des exportations de technologies', { fmt: 'pct', min: 0, max: 1, step: 0.1, ends: ['aucun', 'total'] })}
        ${sl2('sanc', 'Sanctions financières', { fmt: 'pct', min: 0, max: 1, step: 0.1, ends: ['aucune', 'lourdes'] })}
        ${sl2('invest', 'Filtrage de leurs investissements', { fmt: 'pct', min: 0, max: 1, step: 0.1, ends: ['ouvert', 'fermé'] })}</div>
        <div><div class="label sub">Coopérer</div>
        ${sl2('aid', 'Aide et coopération', { fmt: 'pct', min: 0, max: 1, step: 0.1, ends: ['aucune', 'forte'] })}
        ${sl2('tech', 'Transferts de technologie', { fmt: 'pct', min: 0, max: 1, step: 0.1, ends: ['aucun', 'larges'] })}
        ${sl2('arms', 'Ventes d’armes et contrats de défense', { fmt: 'pct', min: 0, max: 1, step: 0.1, ends: ['aucune', 'massives'] })}
        ${p && ['orient', 'sud'].includes(a.pid) ? sl('Stocks stratégiques', p.set.stock, { k: 'pw', pid: a.pid, f: 'stock', fmt: 'months', min: 0, max: 12, step: 1, ends: ['aucun', '12 mois'], hint: 'Protègent d’une coupure · ' + mdf(0.12 * p.set.stock) + ' par an' }) : ''}</div></div>
      <div class="wp-fx"><span><small>Leur puissance</small><b class="${a.dThem < 0 ? 'good' : a.dThem > 0 ? 'bad' : ''}">${a.dThem > 0 ? '+' : a.dThem < 0 ? '−' : ''}${nf1.format(Math.abs(a.dThem))} pt/an</b></span>
        <span><small>La vôtre</small><b class="${a.dMe > 0 ? 'good' : a.dMe < 0 ? 'bad' : ''}">${a.dMe > 0 ? '+' : a.dMe < 0 ? '−' : ''}${nf1.format(Math.abs(a.dMe))} pt/an</b></span>
        <span><small>Budget</small><b class="${E.money >= 0 ? 'good' : 'bad'}">${E.money >= 0 ? '+' : '−'}${mdf(Math.abs(E.money))}/an</b></span>
        <span><small>Ventes perdues</small><b class="${E.lostX > 0.1 ? 'bad' : ''}">${E.lostX > 0.1 ? mdf(E.lostX) + '/an' : 'aucune'}</b></span></div>
      ${p && m.tariff > 0.004 ? `<div class="pw-o"><small>Droits de douane à ${Math.round(m.tariff * 100)} % : ce qu’ils feront en fin de trimestre</small>${oddsTri(p.oddsSet)}<div class="tri-leg"><span><i class="c"></i>Ils cèdent</span><span><i class="r"></i>Ils ripostent</span><span><i class="e"></i>Escalade</span></div></div>` : ''}
      ${p ? `<div class="label">Négocier un accord</div>
        <div class="pw-goals"><button class="pw-g ${!p.set.goal ? 'on' : ''}" data-action="pw-goal" data-id="${p.id}" data-g="">Aucune demande</button>${p.goals.map(g => `<button class="pw-g ${p.set.goal === g.id ? 'on' : ''}" data-action="pw-goal" data-id="${p.id}" data-g="${g.id}" title="${esc(g.give)}">${esc(g.name)}</button>`).join('')}</div>
        ${p.set.goal ? (() => { const G = p.goals.find(g => g.id === p.set.goal); return `${G ? `<div class="pw-deal"><b>${esc(G.give)}</b><small>${G.dur ? 'Durée : ' + G.dur / 4 + ' ans · ' : ''}Gagnants : ${esc(G.win)}${G.lose ? ' · Perdants : ' + esc(G.lose) : ''}</small></div>` : ''}
          ${sl('Ton', p.set.firm, { k: 'pw', pid: p.id, f: 'firm', fmt: 'firm', min: 0, max: 1, step: 0.1, ends: ['en partenaire', 'ferme'] })}${sl('Concessions offertes', p.set.conc, { k: 'pw', pid: p.id, f: 'conc', fmt: 'conc', min: 0, max: 1, step: 0.1, ends: ['aucune', 'importantes'], hint: 'Ils pourraient demander : ' + esc(p.ask.join(' ; ').toLowerCase()) + '.' })}
          <div class="pw-acc"><span><small>Ils acceptent en fin de trimestre</small><b class="${p.accept > 0.5 ? 'good' : p.accept > 0.25 ? 'warn' : 'bad'}">${nf0.format(p.accept * 100)} %</b></span><span><small>Ils se braquent</small><b class="${p.brk > 0.1 ? 'bad' : 'muted'}">${nf0.format(p.brk * 100)} %</b></span></div>`; })() : '<p class="small muted">Choisissez ce que vous voulez obtenir : la négociation se joue en fin de trimestre.</p>'}` : ''}
      ${a.mem.length ? `<div class="label">Ce qu’ils retiennent</div><ul class="clean as-mem">${a.mem.slice(0, 6).map(x => `<li class="${x.kind}"><small>${esc(M.quarterLabel(x.turn))}</small>${esc(x.text)}</li>`).join('')}</ul>` : ''}`;
  }
  // un produit : droit de douane ciblé, production nationale, courbe sur trois ans
  function flowSheet(id, i) {
    const W = M.wpStats(S), a = W.actors.find(x => x.id === id); if (!a) return '';
    const x = a.D.mine.find(y => y.i === i); if (!x) return '';
    const F = M.flowForecast(S, id, i), f = F.withT[0], L = F.last, L0 = F.last0, FL = M.FIL.find(y => y.id === x.fil);
    const all = F.imp.concat(F.imp0, F.dom), sc = niceScale(all.concat([0])), mn = Math.max(0, sc.min), tk = sc.ticks.filter(v => v >= 0);
    const chart = lineChart([{ values: F.imp0, color: 'var(--muted)', dash: 1, w: 1.8 }, { values: F.imp, color: 'var(--bad)', w: 2.6 }, { values: F.dom, color: 'var(--good)', w: 2.6 }], { min: mn, max: sc.max, ticks: tk, h: 170, fmt: v => nf0.format(v), xlabels: [0, 4, 8, 12].map(q => ({ i: q, label: M.quarterLabel(S.turn + q).replace(/^T\d /, '') })) });
    return `<div class="sheet-head" style="--ac:${a.color}"><span class="sheet-icon">${I('exportations')}</span><div><div class="label">${esc(a.name)} · ce que vous leur achetez</div><h2>${esc(x.what)}</h2><p class="small muted">${x.fil === 'energie' ? 'Moins de voitures thermiques, de chaudières et de centrales à gaz : moins de pétrole et de gaz à acheter. La valeur suit aussi le prix mondial.' : `Plus votre filière ${FL ? `« ${esc(FL.name.toLowerCase())} »` : 'nationale'} est forte, moins vous importez.`} Un droit de douane ciblé accélère la bascule, mais renchérit ce que vous achetez encore et peut déclencher une riposte.</p></div></div>
      <div class="facts"><div><span class="label">Achats aujourd’hui</span><b>${mdf(f.imp)}</b><small>par an · ${mdf(f.base)} au début</small></div>
        <div><span class="label">Repris par votre filière</span><b class="${f.sub > 0.15 ? 'good' : ''}">${nf0.format(f.sub * 100)} %</b><small>de ce qu’on importait au début</small></div>
        <div><span class="label">Dans 3 ans, avec ce réglage</span><b>${mdf(L.imp)}</b><small>sans droit ni norme : ${mdf(L0.imp)}</small></div></div>
      ${sl('Droit de douane sur ce produit', x.t, { k: 'flow', pid: id, f: String(i), fmt: 'pct', min: 0, max: 0.5, step: 0.05, ends: ['aucun', '50 %'] })}
      ${x.fil !== 'energie' ? `${sl('Normes et quotas sur ce produit', x.n || 0, { k: 'flown', pid: id, f: String(i), fmt: 'norm', min: 0, max: 1, step: 0.1, ends: ['aucune', 'quota strict'] })}
      <div class="fl-cmp"><div><b>Droit de douane</b><small>Rapporte des recettes · renchérit ce que vous achetez · ${esc(a.short)} peut riposter sur vos exportations</small></div><div><b>Normes et quotas</b><small>Aucune recette · presque pas de riposte (contestation à l’OMC) · vos propres entreprises paient la mise aux normes : ${f.ncost > 0.05 ? `<b class="bad">${mdf(f.ncost)}/an</b>, moins de compétitivité` : 'rien pour l’instant'}</small></div></div>` : ''}
      <div class="label">Les trois prochaines années (Md€ par an)</div>${chart}
      <div class="legend"><span><i style="background:var(--bad)"></i>Achats avec votre réglage</span><span><i style="background:var(--muted)"></i>Achats sans droit ni norme</span><span><i style="background:var(--good)"></i>Production rapatriée chez vous</span></div>
      <div class="wp-fx"><span><small>Recettes douanières</small><b class="good">${f.rev > 0.05 ? '+' + mdf(f.rev) : '—'}</b></span><span><small>Surcoût pour les acheteurs</small><b class="${f.extra > 0.05 ? 'bad' : ''}">${f.extra > 0.05 ? mdf(f.extra) + '/an' : 'aucun'}</b></span><span><small>Production rapatriée en 3 ans</small><b class="good">${mdf(L.dom)}/an</b></span><span><small>Acheté ailleurs, plus cher</small><b>${L.diverted > 0.05 ? mdf(L.diverted) : '—'}</b></span></div>
      ${x.t > 0 ? `<div class="nuance on">${I('alert')}<span><b>Riposte</b> : ${esc(a.short)} vous a à l’œil. Relever ce droit en fin de trimestre fera monter la tension et peut provoquer une riposte sur vos exportations (${esc(a.D.theirs.map(t => t.what.toLowerCase()).slice(0, 2).join(', '))}).</span></div>` : ''}
      ${x.fil === 'energie' ? `<p class="small">Pour en acheter moins : <button class="link" data-action="en-open">électricité et centrales</button>, <button class="link" data-action="open-policy" data-id="automobile">voitures électriques</button>, <button class="link" data-action="open-policy" data-id="transports">transports publics</button>, <button class="link" data-action="open-policy" data-id="taxe_carbone">taxe carbone</button>.</p>` : ''}
      ${FL ? `<p class="small">Pour produire davantage chez vous : <button class="link" data-action="open-fil" data-id="${FL.id}">ouvrir la filière ${esc(FL.name.toLowerCase())}</button>. Une filière soutenue et protégée grandit plus vite.</p>` : ''}`;
  }
  // une offre de rachat venue de l'étranger
  function opaSheet() {
    const O = M.opaStats(S); if (!O) return '<p class="small muted">Plus d’offre en cours.</p>';
    const f = M.firmStats(S).find(x => x.id === O.fid) || O.firm, FL = O.fil;
    return `<div class="sheet-head"><span class="sheet-icon">${I('entreprises')}</span><div><div class="label">Offre de rachat · ${esc(O.who[0])}</div><h2>${esc(f.name)}</h2><p class="small muted">${esc(f.desc || '')} ${O.need ? 'L’entreprise manque de capitaux : le repreneur promet d’investir.' : 'L’entreprise va bien : c’est son savoir-faire qui intéresse.'}</p></div></div>
      <div class="facts"><div><span class="label">Prix proposé</span><b>${nf1.format(O.price)} Md€</b><small>par ${esc(O.who[0])}</small></div>
        <div><span class="label">Emplois</span><b>${kJobs(f.jobs)}</b><small>${esc((f.regs || []).slice(0, 2).join(', '))}</small></div>
        <div><span class="label">Filière</span><b>${esc(FL ? FL.name : '')}</b><small>${O.strat > 0.05 ? 'stratégique pour votre puissance' : 'peu stratégique'}</small></div>
        <div><span class="label">Santé</span><b class="${f.h > 0.55 ? 'good' : f.h < 0.4 ? 'bad' : ''}">${Math.round(f.h * 100)} / 100</b><small>${O.left > 1 ? 'réponse avant ' + esc(M.quarterLabel(O.until)) : 'réponse ce trimestre'}</small></div></div>
      <div class="opa-opts">${O.opts.map(o => `<div class="opa-o"><b>${esc(o.name)}</b><ul class="clean">${o.good.map(t => `<li class="good">+ ${esc(t)}</li>`).join('')}${o.bad.map(t => `<li class="bad">− ${esc(t)}</li>`).join('')}</ul><button class="btn ${o.id === 'bloquer' ? '' : 'primary'}" data-action="opa-go" data-id="${o.id}">${esc(o.id === 'autoriser' ? 'Autoriser' : o.id === 'bloquer' ? 'Bloquer' : 'Contre-offre publique')}</button></div>`).join('')}</div>
      <p class="small muted">Sans réponse à l’échéance, le rachat passe. Le filtrage des investissements étrangers (onglet Rapport de force) rend ces offres plus rares.</p>
      ${FL ? `<p class="small"><button class="link" data-action="open-fil" data-id="${FL.id}">Ouvrir la filière ${esc(FL.name.toLowerCase())}</button></p>` : ''}`;
  }
  // une usine qui quitte la Chine cherche un pays d'accueil
  function relocSheet() {
    const R = M.pairStats(S).reloc; if (!R) return '<p class="small muted">Plus d’offre en cours.</p>';
    const FL = M.FIL.find(x => x.id === R.fil);
    return `<div class="sheet-head"><span class="sheet-icon">${I('industrie')}</span><div><div class="label">Une usine quitte la Chine</div><h2>${esc(R.what.charAt(0).toUpperCase() + R.what.slice(1))}</h2><p class="small muted">La rivalité entre Washington et Pékin pousse les industriels à sortir de Chine. Ce groupe hésite entre vous et ${esc(R.rival)}.</p></div></div>
      <div class="facts"><div><span class="label">Emplois</span><b>${nf1.format(R.jobs)} 000</b><small>directs et chez les sous-traitants</small></div>
        <div><span class="label">Aides demandées</span><b class="bad">${nf1.format(R.cost)} Md€</b><small>une fois · plus cher si votre pays est peu attractif</small></div>
        <div><span class="label">Vos chances</span><b class="${R.p > 0.6 ? 'good' : R.p < 0.4 ? 'bad' : ''}">${Math.round(R.p * 100)} %</b><small>attractivité ${Math.round(R.att * 100)} / 100${FL ? ' · filière ' + esc(FL.name.toLowerCase()) : ''}</small></div></div>
      <div class="sheet-actions"><button class="btn primary big" data-action="reloc-go" data-id="oui">Faire une offre (${nf1.format(R.cost)} Md€)</button><button class="btn" data-action="reloc-go" data-id="non">Laisser passer</button></div>
      <p class="small muted">Si vous perdez malgré l’offre, seule une petite partie des aides est dépensée (études, terrains). Si vous gagnez, la filière grandit et la région embauche pendant quatre ans.</p>`;
  }
  // un produit que vous vendez : soutien à l'export, courbe sur trois ans
  function flowXSheet(id, i) {
    const W = M.wpStats(S), a = W.actors.find(x => x.id === id); if (!a) return '';
    const x = a.D.theirs.find(y => y.i === i); if (!x) return '';
    const F = M.flowXForecast(S, id, i), f = F.withX[0], L = F.last, L0 = F.last0, FL = M.FIL.find(y => y.id === x.fil);
    const all = F.x.concat(F.x0), sc = niceScale(all.concat([0])), mn = Math.max(0, sc.min), tk = sc.ticks.filter(v => v >= 0);
    const chart = lineChart([{ values: F.x0, color: 'var(--muted)', dash: 1, w: 1.8 }, { values: F.x, color: 'var(--good)', w: 2.6 }], { min: mn, max: sc.max, ticks: tk, h: 160, fmt: v => nf0.format(v), xlabels: [0, 4, 8, 12].map(q => ({ i: q, label: M.quarterLabel(S.turn + q).replace(/^T\d /, '') })) });
    return `<div class="sheet-head"><span class="sheet-icon">${I('exportations')}</span><div><div class="label">${esc(a.name)} · ce qu’ils vous achètent</div><h2>${esc(x.what)}</h2><p class="small muted">Vos ventes montent avec la force de votre filière ${FL ? `« ${esc(FL.name.toLowerCase())} »` : ''} et baissent sous leurs surtaxes. Un soutien à l’export (assurance-crédit, missions, diplomatie économique) les accélère et aide la filière à grandir.</p></div></div>
      <div class="facts"><div><span class="label">Ventes aujourd’hui</span><b>${mdf(f.x)}</b><small>par an · ${mdf(f.base)} au début</small></div>
        <div><span class="label">Dans 3 ans, avec ce réglage</span><b class="good">${mdf(L.x)}</b><small>sans soutien : ${mdf(L0.x)}</small></div>
        <div><span class="label">Coût du soutien</span><b class="${f.cost > 0.05 ? 'bad' : ''}">${f.cost > 0.05 ? mdf(f.cost) + '/an' : 'aucun'}</b><small>pour ${mdf(f.gain)} de ventes en plus</small></div></div>
      ${sl('Soutien à l’export de ce produit', x.xs || 0, { k: 'flowx', pid: id, f: String(i), fmt: 'pct', min: 0, max: 1, step: 0.1, ends: ['aucun', 'massif'] })}
      <div class="label">Les trois prochaines années (Md€ par an)</div>${chart}
      <div class="legend"><span><i style="background:var(--good)"></i>Ventes avec votre soutien</span><span><i style="background:var(--muted)"></i>Ventes sans soutien</span></div>
      ${x.taxed ? `<div class="nuance on">${I('alert')}<span><b>Surtaxe</b> : ${esc(a.short)} taxe ce produit. Négocier ou lever vos propres mesures fera remonter vos ventes.</span></div>` : ''}
      ${FL ? `<p class="small">Pour vendre davantage : <button class="link" data-action="open-fil" data-id="${FL.id}">ouvrir la filière ${esc(FL.name.toLowerCase())}</button>.</p>` : ''}`;
  }
  // votre puissance : ses moteurs et votre objectif
  function pwMeSheet() {
    const W = M.wpStats(S), me = W.me, g = W.goal, h = S.history.filter(x => x.wr && x.wr.moi != null);
    const tot = W.engines.reduce((a, e) => a + e.pts, 0);
    return `<div class="sheet-head"><span class="sheet-icon as-rk">${me.rank}<small>e</small></span><div><div class="label">Votre puissance · ${me.idx} points</div><h2>${esc(me.name)} dans le monde</h2><p class="small muted">Votre rang dépend de six moteurs. Chacun se nourrit de vos politiques, et vos mesures envers les autres puissances font monter ou descendre leur rang.</p></div></div>
      <div class="pe-list">${W.engines.map(e => `<div class="pe"><span class="pe-n"><b>${esc(e.name)}</b><small>${esc(e.how)}</small></span><span class="pe-b"><i style="width:${Math.min(100, e.v / 1.2 * 100).toFixed(1)}%"></i></span><b class="num">${e.pts}</b>${e.levers.length ? `<span class="pe-l">${e.levers.map(id => `<button class="mini-chip" data-action="open-policy" data-id="${id}">${I(id)}${esc(M.POL[id].name)}</button>`).join('')}</span>` : '<span class="pe-l"><small class="muted">dépend de l’Union</small></span>'}</div>`).join('')}<div class="pe tot"><span class="pe-n"><b>Total</b></span><span></span><b class="num">${tot}</b><span></span></div></div>
      ${h.length > 1 ? `<div class="label">Votre indice, trimestre par trimestre</div>${(() => { const v = h.map(x => x.wr.moi), sc = niceScale(v); return lineChart([{ values: v, color: 'var(--accent)', area: true }], { min: sc.min, max: sc.max, ticks: sc.ticks, h: 100 }); })()}` : ''}
      <div class="label">Votre objectif</div>
      <div class="wp-goal">${sl('Rang visé', g.rank || me.rank, { k: 'wpg', f: 'rank', fmt: 'rank', min: 1, max: 8, step: 1, ends: ['1er', '8e'] })}${sl('Échéance', g.year, { k: 'wpg', f: 'year', fmt: 'year', min: 2028, max: 2038, step: 1, ends: ['2028', '2038'] })}</div>
      <p class="small">${g.rank ? (g.done ? (g.done === 'ok' ? `<b class="good">Objectif atteint.</b>` : `<b class="bad">Objectif manqué.</b>`) : `Atteindre la ${g.rank}e place en ${g.year} : ${me.rank <= g.rank ? '<b class="good">vous y êtes déjà, il faut tenir.</b>' : `il vous manque ${W.R[g.rank - 1].idx - me.idx + 1} points sur ${esc(W.R[g.rank - 1].name)}.`} Réussi, il rapporte du capital politique et de la confiance.`) : 'Fixez un rang et une échéance : réussi, l’objectif rapporte du capital politique et de la confiance.'}</p>`;
  }
  function viewPowerOld() {
    const P = M.powerStats(S), max = Math.max(...P.actors.map(a => a.idx));
    const credW = P.cred > 0.65 ? ['redoutée', 'good'] : P.cred > 0.45 ? ['prise au sérieux', ''] : P.cred > 0.3 ? ['écoutée poliment', 'warn'] : ['ignorée', 'bad'];
    const ranking = `<section class="panel pw-hero"><div class="pw-rank"><div class="panel-head"><h3>Qui pèse combien</h3><p>Marché (hors inflation), armée, technologie, monnaie, indépendance énergétique et en matières critiques, influence diplomatique (votre crédibilité). Les autres puissances grandissent aussi.</p></div>
        ${P.actors.map(a => `<div class="pw-row ${a.me ? 'me' : ''}"><span class="pw-n"><b>${esc(a.name)}</b>${a.me ? '<small>seul</small>' : a.id === 'union' ? '<small>les 27 ensemble</small>' : ''}</span>
          <span class="pw-bar">${PW_PART.map(([k]) => { const v = 100 * P.W[k] * Math.min(1.2, a.c[k] || 0); return `<i class="p-${k}" style="width:${(v / max * 100).toFixed(1)}%" title="${esc(PW_PART.find(x => x[0] === k)[1])} : ${nf0.format(v)}"></i>`; }).join('')}</span><b class="num">${a.idx}</b></div>`).join('')}
        <div class="pw-leg">${PW_PART.map(([k, l]) => `<span><i class="p-${k}"></i>${l}</span>`).join('')}</div>
        <div class="pw-how"><div class="label">Comment peser plus lourd</div><ul class="clean">
          <li><i class="p-military"></i><b>Armée</b> : le budget de la défense (fiche Défense)</li>
          <li><i class="p-tech"></i><b>Technologie</b> : la course à l’IA (recherche, universités, numérique)</li>
          <li><i class="p-critical"></i><b>Indépendance</b> : une électricité bas carbone et des stocks stratégiques</li>
          <li><i class="p-influence"></i><b>Influence</b> : votre crédibilité (rapports de force gagnés) et vos relations</li>
          <li><i class="p-market"></i><b>L’Union</b> : sa cohésion (voter avec vos partenaires, tenir parole) multiplie votre poids</li></ul></div></div>
      <div class="pw-side"><div class="pw-cred ${credW[1]}"><small>Votre crédibilité internationale</small><b>${nf0.format(P.cred * 100)}</b><em>${credW[0]}</em><span class="pw-cbar"><i style="width:${(P.cred * 100).toFixed(0)}%"></i></span><p>Chaque rapport de force gagné la renforce, chaque recul l’érode. Elle pèse dans toutes vos négociations.</p></div>
        ${P.inEU ? `<div class="pw-eu">${I('globe')}<span><b>Dans l’Union, la politique commerciale est européenne.</b> Seul, vous pesez ${P.actors[0].idx} ; avec les Vingt-Sept, ${P.actors[1].idx}. Agir seul fâche Bruxelles ; agir ensemble exige de convaincre le Conseil (aujourd’hui ${nf0.format(P.partners[0].euOk * 100)} % de chances qu’il vous suive).</span></div>` : ''}
        ${P.last ? `<div class="pw-last ${P.last.res === 'lose' ? 'bad' : 'good'}"><small>Dernière négociation</small><b>${esc(M.POW[P.last.pid].name)} : ${P.last.res === 'win' ? 'gagnée' : P.last.res === 'deal' ? 'compromis' : 'perdue'}</b></div>` : ''}</div></section>`;
    const cards = P.partners.map(p => {
      const dm = Math.max(p.D.mine, p.D.theirs * 8), S_ = p.set, A_ = p.app, chg = Math.abs(S_.tariff - A_.tariff) > 0.004;
      const capT = chg ? Math.round(Math.abs(S_.tariff - A_.tariff) / 0.05 * (S_.via === 'ue' ? 1.5 : 1) * 10) / 10 : 0;
      const lev = (f, label, o) => sl(label, S_[f], { k: 'pw', pid: p.id, f, ...o });
      return `<article class="pw-card" style="--pc:${PW_COL[p.id]}">
        <header><b>${esc(p.name)}</b><span class="pill">${p.retal.length ? 'surtaxe sur votre ' + esc(p.retal.join(', ')) : A_.tariff > 0.004 ? 'vos droits de douane : ' + Math.round(A_.tariff * 100) + ' %' : 'échanges normaux'}</span><span class="pw-rel">Relation <b>${nf0.format(p.rel * 100)}</b></span></header>
        <div class="pw-dep"><div class="label">Qui a besoin de qui</div>
          <div class="dep-row"><span>Vous</span><span class="dep-bar"><i class="me" style="width:${Math.min(100, p.D.mine / dm * 100).toFixed(1)}%"></i></span><small>vous leur vendez ${mdf(p.D.sell)}/an, et dépendez de : ${esc(p.A.crit.toLowerCase())}</small></div>
          <div class="dep-row"><span>Eux</span><span class="dep-bar"><i class="them" style="width:${Math.min(100, p.D.theirs * 8 / dm * 100).toFixed(1)}%"></i></span><small>ils vous vendent ${mdf(p.D.buy)}/an, une part ${p.D.theirs * 8 > p.D.mine ? 'importante' : 'faible'} de leur économie</small></div></div>
        ${(() => { const fx = [];
          const dr = p.relT - p.rel; fx.push(`<span class="${dr > 0.01 ? 'good' : dr < -0.01 ? 'bad' : ''}">Relation <b>${nf0.format(p.rel * 100)} → ${nf0.format(p.relT * 100)}</b><small>vers où elle tend : votre politique et ces réglages</small></span>`);
          if (p.credD > 0.0005) fx.push(`<span class="good">Crédibilité <b>+${nf1.format(p.credD * 400)} / an</b><small>votre fermeté se remarque</small></span>`);
          if (S_.invest > 0.01) fx.push(`<span class="good">Rachats par leurs groupes <b>−${nf0.format(p.filt.takeover * 100)} %</b><small>vos jeunes pousses restent chez vous</small></span><span class="bad">Attractivité <b>${nf1.format(p.filt.attract * 100)} pt</b><small>moins d’investisseurs étrangers</small></span>`);
          if (S_.stock > 0) fx.push(`<span class="good">Dépendance <b>−${nf0.format(Math.min(50, S_.stock / 24 * 100))} %</b><small>six mois de réserves tiennent une crise</small></span>`);
          if (A_.tariff > 0.004) fx.push(`<span>Leurs ventes chez vous <b>−${mdf(p.tariffFx.imp)}</b><small>par an</small></span><span class="good">Recettes douanières <b>+${mdf(p.tariffFx.rev)}</b><small>par an</small></span>`);
          const money = S_.aid + S_.def + 0.12 * S_.stock; if (money > 0.05) fx.push(`<span class="bad">Budget <b>−${mdf(money)}</b><small>par an</small></span>`);
          if (S_.dipl > 0) fx.push(`<span>Capital <b>−${Math.round(S_.dipl)} / trimestre</b><small>effort diplomatique</small></span>`);
          return `<div class="pw-fx"><div class="label">Ce que vos réglages changent</div><div class="pw-fxl">${fx.join('')}</div></div>`; })()}
        <div class="pw-acts">
          <div class="pw-act"><div class="label">Droits de douane sur leurs produits</div>
            ${P.inEU ? `<div class="seg-row sm">${[['nation', 'Seul'], ['ue', 'Avec l’Union']].map(([v, l]) => `<button class="seg-b ${S_.via === v ? 'on' : ''}" data-action="pw-via" data-id="${p.id}" data-v="${v}">${l}</button>`).join('')}</div>` : ''}
            ${lev('tariff', 'Niveau visé', { fmt: 'pct', min: 0, max: 0.4, step: 0.05, ends: ['aucun', '40 %'] })}
            <div class="pw-o"><small>Si vous montez à ${Math.round(Math.max(0.05, S_.tariff) * 100)} % ${S_.via === 'ue' ? 'avec l’Union' : 'seul'} :</small>${oddsTri(p.oddsSet)}<div class="tri-leg"><span><i class="c"></i>Ils cèdent</span><span><i class="r"></i>Ils ripostent</span><span><i class="e"></i>Escalade</span></div></div>
            <p class="small ${chg ? 'warn' : 'muted'}">${chg ? `Changement décidé en fin de trimestre · ${capT} capital${S_.via === 'ue' ? ` · ${nf0.format(p.euOk * 100)} % que le Conseil suive` : ' · Bruxelles proteste'}` : `Appliqué : ${Math.round(A_.tariff * 100)} %${A_.tariff > 0.004 ? ' · ils perdent des ventes, vous encaissez des recettes' : ''}`}</p></div>
          <div class="pw-act"><div class="label">Négocier</div>
            <div class="pw-goals"><button class="pw-g ${!S_.goal ? 'on' : ''}" data-action="pw-goal" data-id="${p.id}" data-g="">Aucune demande</button>${p.goals.map(g => `<button class="pw-g ${S_.goal === g.id ? 'on' : ''}" data-action="pw-goal" data-id="${p.id}" data-g="${g.id}" title="${esc(g.give)}">${esc(g.name)}</button>`).join('')}</div>
            ${S_.goal ? (() => { const G = p.goals.find(g => g.id === S_.goal); return G ? `<div class="pw-deal"><b>${esc(G.give)}</b><small>${G.dur ? 'Durée : ' + G.dur / 4 + ' ans · ' : ''}Gagnants : ${esc(G.win)}${G.lose ? ' · Perdants : ' + esc(G.lose) : ''}</small></div>` : ''; })() : ''}
            ${S_.goal ? `${lev('firm', 'Ton', { fmt: 'firm', min: 0, max: 1, step: 0.1, ends: ['en partenaire', 'ferme'], hint: 'La fermeté paie si vous pesez lourd ; sinon elle les braque.' })}
            ${lev('conc', 'Concessions offertes', { fmt: 'conc', min: 0, max: 1, step: 0.1, ends: ['aucune', 'importantes'], hint: 'Ce qu’ils pourraient demander : ' + esc(p.ask.join(' ; ').toLowerCase()) + '.' })}
            <div class="pw-acc"><span><small>Ils acceptent en fin de trimestre</small><b class="${p.accept > 0.5 ? 'good' : p.accept > 0.25 ? 'warn' : 'bad'}">${nf0.format(p.accept * 100)} %</b></span><span><small>Ils se braquent et ripostent</small><b class="${p.brk > 0.1 ? 'bad' : 'muted'}">${nf0.format(p.brk * 100)} %</b></span><span><small>Coût</small><b>${S_.via === 'ue' ? 2 : 1} capital / trim.</b></span></div>` : '<p class="small muted">Choisissez ce que vous leur demandez ; la négociation se poursuit chaque trimestre jusqu’à leur réponse.</p>'}</div>
          <div class="pw-act"><div class="label">Leviers permanents</div>
            ${lev('dipl', 'Effort diplomatique', { fmt: 'dipl', min: 0, max: 3, step: 1, ends: ['aucun', 'offensive'], hint: Math.round(S_.dipl) + ' capital par trimestre · la relation monte' })}
            ${p.id !== 'atlantique' ? lev('invest', 'Filtrage de leurs investissements', { fmt: 'pct', min: 0, max: 1, step: 0.1, ends: ['ouvert', 'fermé'], hint: 'Protège vos entreprises stratégiques ; ils le prennent mal.' }) : lev('def', 'Coopération de défense', { fmt: 'md', min: 0, max: 3, step: 0.5, ends: ['aucune', '3 Md€/an'], hint: 'Achats d’armement et exercices communs : relation et crédibilité.' })}
            ${p.id !== 'atlantique' ? lev('sanc', 'Sanctions', { fmt: 'sanc', min: 0, max: 3, step: 1, ends: ['aucune', 'lourdes'], hint: 'Crédibilité en hausse, relation en baisse.' }) : ''}
            ${p.id === 'sud' ? lev('aid', 'Aide au développement', { fmt: 'md', min: 0, max: 5, step: 0.5, ends: ['aucune', '5 Md€/an'], hint: 'Débouchés et influence.' }) : ''}
            ${p.id !== 'atlantique' ? lev('stock', 'Stocks stratégiques', { fmt: 'months', min: 0, max: 12, step: 1, ends: ['aucun', '12 mois'], hint: 'Moins dépendant de leurs ' + esc(p.A.crit.toLowerCase()) + ' · ' + mdf(0.12 * S_.stock) + '/an' }) : ''}</div>
        </div></article>`;
    }).join('');
    const hist = P.hist.length ? `<section class="panel"><div class="panel-head"><h3>Historique</h3></div><div class="past">${P.hist.map(h => `<div class="pv ${['cede', 'win', 'deal'].includes(h.outcome) ? 'ok' : 'ko'}"><b>${({ cede: 'Ils cèdent', retal: 'Riposte', esc: 'Escalade', eu_no: 'Conseil contre', win: 'Gagnée', deal: 'Compromis', lose: 'Perdue' })[h.outcome] || h.outcome}</b><span>${esc(M.POW[h.pid].name)} · ${h.kind === 'tarif' ? 'droits de douane ' + (h.via === 'ue' ? 'européens' : 'nationaux') : 'négociation'} <small class="muted">· ${esc(M.quarterLabel(h.turn))}</small></span></div>`).join('')}</div></section>` : '';
    const net = P.gains.reduce((a, g) => a + g.value, 0);
    const gainsP = `<section class="panel pw-gains"><div class="panel-head"><h3>Ce que vos rapports de force vous rapportent</h3><p>Chaque année, en milliards d’euros : accords, droits de douane, surtaxes subies, coûts diplomatiques.</p></div>
      ${P.gains.length ? `<div class="pg-list">${P.gains.map(g => `<span class="${g.value >= 0 ? 'good' : 'bad'}"><small>${esc(g.label)}</small><b>${g.value >= 0 ? '+' : '−'}${mdf(Math.abs(g.value))}</b></span>`).join('')}<span class="tot ${net >= 0 ? 'good' : 'bad'}"><small>Bilan net</small><b>${net >= 0 ? '+' : '−'}${mdf(Math.abs(net))}</b></span></div>` : '<p class="small muted">Rien pour l’instant : négociez un accord, imposez des droits de douane ou défendez vos filières.</p>'}
      ${P.accords.length ? `<div class="label">Accords en vigueur</div><div class="pg-acc">${P.accords.map(a => `<div><b>${esc(a.G.name)}</b><small>${esc(a.name)} · encore ${a.left} trimestre${a.left > 1 ? 's' : ''} · ${esc(a.G.give)}</small></div>`).join('')}</div>` : ''}</section>`;
    const crisesP = P.crises.map(c => `<section class="panel pw-crisis"><div class="pc-h">${I('alert')}<div><small>Crise en cours depuis ${c.since} trimestre${c.since > 1 ? 's' : ''}</small><h3>${esc(c.C.name)}</h3></div><span class="pc-p"><small>Chances qu’elle cesse ce trimestre</small><b>${nf0.format((c.p || 0.1) * 100)} %</b></span></div>
      <p>${esc(c.C.text)}</p><p class="small"><b>Ce qui joue en votre faveur</b> : votre poids (${c.pid ? 'face à ' + esc(c.name) : ''}), des stocks stratégiques, une négociation ouverte avec eux, le soutien de l’Union. Réglez-les dans leur carte ci-dessous.</p></section>`).join('');
    return ranking + crisesP + gainsP + `<p class="pw-cost small">${I('info')} Vos réglages coûtent <b>${nf1.format(P.capCost)} capital</b> au prochain trimestre et <b>${mdf(P.money)}</b> par an au budget. Tout se joue à la fin du trimestre.</p>` + `<div class="pw-cards">${cards}</div>` + hist;
  }
  function negoPanel(P) {
    const N = P.nego, name = M.POW[N.pid].name;
    return `<section class="panel nego"><div class="nego-h"><span class="nego-k">Négociation en cours · tour ${N.round}</span><h3>${esc(name)} : ${esc(({ lift: 'lever leurs surtaxes', open: 'ouvrir leur marché', energy: 'un prix de l’énergie garanti', minerals: 'des approvisionnements garantis' })[N.goal])}</h3></div>
      <div class="nego-log">${N.log.map(l => `<div class="nl ${l.who}"><small>${l.who === 'vous' ? 'Vous' : esc(name)}</small><span>${esc(l.text)}</span></div>`).join('')}</div>
      <div class="nego-acts">${N.resp === 'counter' ? `<button class="btn primary" data-action="pw-act" data-id="accept">Accepter le compromis</button>` : ''}<button class="btn" data-action="pw-act" data-id="insist">Maintenir la pression · 2 capital</button><button class="btn ghost" data-action="pw-act" data-id="abandon">Renoncer</button></div>
      <p class="small muted">Maintenir la pression : ils peuvent céder… ou claquer la porte et riposter. Renoncer coûte de la crédibilité.</p></section>`;
  }
  // ------------------------------------------------------------------ l'actualité du monde : des tendances, et vos réponses
  const trFmt = (m, v) => (m.dec === 0 || Math.abs(v) >= 100 ? nf0.format(v) : nf1.format(v)) + m.unit;
  // un mini-graphique : passé, puis prévision avec vos mesures actuelles
  function trendMini(F) { const vals = F.hist.concat(F.now.slice(1)); return spark(vals.length > 1 ? vals : [F.value, F.value], 'flat'); }
  function worldNow() {
    const T = M.trendsStats(S); if (!T.length) return '';
    return `<section class="panel wn"><div class="panel-head"><h3>Le monde en ce moment</h3><p>Des tendances qui durent plusieurs années et pèsent sur vos filières. Chacune se mesure : ouvrez-la pour voir le graphique, les prévisions et ce que vos mesures changent.</p></div>
      <div class="wn-grid">${T.map(x => { const m = M.TREND_M[x.id], F = M.trendForecast(S, x.id), end = F.now[F.now.length - 1], endN = F.none[F.none.length - 1], gain = m.good < 0 ? endN - end : end - endN;
        return `<button class="wn-c" data-action="open-trend" data-id="${x.id}"><div class="wn-h"><small>depuis ${esc(M.quarterLabel(x.at))}</small><b>${esc(x.name)}</b></div>
        <div class="wn-m"><span><small>${esc(m.short)}</small><b class="num">${esc(trFmt(m, F.value))}</b></span>${trendMini(F)}<span><small>dans 3 ans</small><b class="num">${esc(trFmt(m, end))}</b></span></div>
        <p class="wn-eff ${Math.abs(gain) < m.amp * 0.02 ? '' : 'good'}">${Math.abs(gain) < m.amp * 0.02 ? 'Vos mesures n’y changent encore rien.' : `Grâce à vos mesures : ${m.good < 0 ? '−' : '+'}${esc(trFmt(m, Math.abs(gain)))} par rapport à « ne rien faire ».`}</p>
        <div class="wn-fx">${Object.entries(x.fil || {}).map(([f, v]) => `<span class="${v > 0 ? 'good' : 'bad'}">${v > 0 ? '▲' : '▼'} ${esc((M.FIL.find(y => y.id === f) || { name: f }).name)}</span>`).join('')}${x.ia ? '<span class="bad">▼ emplois de bureau</span>' : ''}</div>
        <span class="wn-more">${esc(x.q)} <em>Graphique et réponses →</em></span></button>`; }).join('')}</div></section>`;
  }
  function trendSheet(id) {
    const x = M.trendsStats(S).find(t => t.id === id); if (!x) return '<p class="muted">Cette tendance est terminée.</p>';
    const m = M.TREND_M[id], F = M.trendForecast(S, id), H = F.hist.length ? F.hist : [F.value], o = H.length - 1, n = o + F.now.length;
    const all = H.concat(F.now, F.none, F.all), sc = niceScale(all.concat([m.base]));
    const chart = lineChart([{ values: H, color: 'var(--ink)', w: 2.4, noDot: true }, { values: F.none, offset: o, color: 'var(--bad)', dash: 1, w: 1.8 }, { values: F.all, offset: o, color: 'var(--good)', dash: 1, w: 1.8 }, { values: F.now, offset: o, color: 'var(--accent)', w: 2.6 }],
      { n, min: sc.min, max: sc.max, ticks: sc.ticks, h: 190, fmt: v => trFmt(m, v).replace(m.unit, ''), markers: [{ i: o, label: 'aujourd’hui' }], label: m.name });
    const E = M.euInitStats(S), avail = new Set(E ? E.list.map(p => p.id) : []);
    const resp = F.mit.map(r => { const on = r.x, d = Math.abs(F.none[F.none.length - 1] - (m.base)) * Math.abs(r.w);
      const act = r.act.kind === 'power' ? `data-action="go-power" data-id="${r.act.id}"` : r.act.kind === 'eu' ? `data-action="open-eutext" data-id="${r.act.id}"` : r.act.kind === 'fil' ? `data-action="open-fil" data-id="${r.act.id}"` : `data-action="open-policy" data-id="${r.act.id}"`;
      const st = r.act.kind === 'eu' ? ((S.euLaws || {})[r.act.id] != null ? 'adoptée' : S.euNext === r.act.id ? 'portée au prochain Conseil' : avail.has(r.act.id) ? 'pas encore proposée' : 'votée récemment, pas adoptée') : on > 0.95 ? 'à fond' : on > 0.02 ? `${nf0.format(on * 100)} % de son effet possible` : 'pas utilisée';
      return `<button class="tr-resp ${on > 0.02 ? 'on' : ''}" ${act}><span class="tr-ic">${I(r.act.kind === 'eu' ? 'globe' : r.act.kind === 'fil' ? 'industrie' : r.act.id)}</span><span><b>${esc(r.label)}</b><small>${r.act.kind === 'power' ? 'Rapport de force' : r.act.kind === 'eu' ? 'Union européenne' : r.act.kind === 'fil' ? 'Levier de filière' : 'Loi nationale'} · ${esc(st)}</small></span>
        <span class="tr-g"><small>à plein, dans 3 ans</small><b class="num good">${m.good < 0 ? '−' : '+'}${esc(trFmt(m, d))}</b></span><span class="tr-bar"><i style="width:${(on * 100).toFixed(0)}%"></i></span></button>`; }).join('');
    return `<div class="sheet-head"><span class="sheet-icon">${I('globe')}</span><div><div class="label">Le monde en ce moment · depuis ${esc(M.quarterLabel(x.at))}</div><h2>${esc(x.name)}</h2><p class="small muted">${esc(x.text)}</p></div></div>
      <div class="facts"><div><span class="label">${esc(m.short)}</span><b>${esc(trFmt(m, F.value))}</b><small>aujourd’hui</small></div>
        <div><span class="label">Dans 3 ans, avec vos mesures</span><b class="${m.good * (F.now[F.now.length - 1] - F.none[F.none.length - 1]) > 0.01 ? 'good' : ''}">${esc(trFmt(m, F.now[F.now.length - 1]))}</b><small>sans rien faire : ${esc(trFmt(m, F.none[F.none.length - 1]))}</small></div>
        <div><span class="label">Avec toutes les réponses</span><b class="good">${esc(trFmt(m, F.all[F.all.length - 1]))}</b><small>le mieux possible</small></div></div>
      <div class="label">${esc(m.name)}</div>${chart}
      <div class="legend"><span><i style="background:var(--ink)"></i>Jusqu’ici</span><span><i style="background:var(--accent)"></i>Prévision avec vos mesures</span><span><i style="background:var(--bad)"></i>Sans rien faire</span><span><i style="background:var(--good)"></i>Avec toutes les réponses</span></div>
      <div class="label">${esc(x.q)}</div><div class="tr-resps">${resp}</div>
      <p class="small muted">Chaque réponse réduit${m.good > 0 ? ' (ici : augmente)' : ''} la tendance d’une part ; elles se cumulent. La barre montre la part de son effet que vous utilisez. Ouvrez une réponse pour la régler ou, pour l’Union, pour l’examiner avant de la porter au Conseil.</p>
      ${Object.keys(x.fil || {}).length ? `<div class="label">Ce qu’elle fait à vos filières</div><div class="fl-pols">${Object.entries(x.fil).map(([f, v]) => { const G = M.FIL.find(y => y.id === f); return G ? `<button class="fl-pol" data-action="open-fil" data-id="${f}"><span class="fc-ic">${I(G.icon)}</span><span><b>${esc(G.name)}</b><small>${v > 0 ? 'portée' : 'bousculée'} par cette tendance, d’autant moins que vous y répondez</small></span><b class="num ${v > 0 ? 'good' : 'bad'}">${v > 0 ? '▲' : '▼'}</b></button>` : ''; }).join('')}</div>` : ''}`;
  }
  // un texte européen, examiné avant de le porter au Conseil
  function euTextSheet(id) {
    const P = M.EUP[id]; if (!P) return '';
    const X = M.euInitStats(S), p = X ? X.list.find(q => q.id === id) : null, done = (S.euLaws || {})[id] != null, on = S.euNext === id, f = p ? (p.fB || p.f) : null;
    return `<div class="sheet-head"><span class="sheet-icon">${I('globe')}</span><div><div class="label">Texte européen${done ? ' · adopté' : on ? ' · porté au prochain Conseil' : ''}</div><h2>${esc(P.name)}</h2><p class="small muted">${esc(P.desc || '')}</p></div></div>
      <div class="label">Ses effets chez vous s’il est adopté</div>${lawEffects(P, P.money ? P.money * S.gdp / 2600 : null)}
      ${f ? `<div class="lw-two"><div class="lw-f"><small>Conseil des États (65 % de la population, 15 pays)</small>${oddsBar(f.council)}</div><div class="lw-f"><small>Parlement européen</small>${oddsBar(f.ep)}</div></div><div class="lw-f"><small>Chances d’adoption${on ? ' avec votre effort' : ''}</small>${oddsBar(f.total)}</div>` : ''}
      ${done ? '<p class="notice good">Ce texte est déjà en vigueur.</p>' : !p ? '<p class="notice">Ce texte a été voté récemment sans être adopté : il ne peut pas revenir avant trois ans.</p>'
        : `<p class="small">Le porter vous coûte du capital politique au moment du Conseil de ${esc(M.quarterLabel(X.nextTurn))}, selon l’effort diplomatique que vous réglerez. Vous pourrez encore l’amender ou chercher des alliés le jour du vote.</p>
        <div class="actions"><button class="btn ${on ? '' : 'primary'}" data-action="eu-init" data-id="${on ? '' : id}">${on ? 'Retirer ce texte' : 'Porter ce texte au Conseil de ' + esc(M.quarterLabel(X.nextTurn))}</button>${X.next && !on ? `<small class="muted">Remplacera « ${esc(M.EUP[X.next].name)} ».</small>` : ''}</div>`}`;
  }
  function viewMonde() {
    const tab = ui.mondeTab || 'europe';
    const tabs = [['puissance', 'Rapports de force'], ['europe', 'Union européenne'], ['monde', 'Reste du monde']];
    return `<div class="page">
      ${worldNow()}
      <div class="seg-row ent-tabs">${tabs.map(([k, l]) => `<button class="seg-b ${k === tab ? 'on' : ''}" data-action="monde-tab" data-id="${k}">${l}</button>`).join('')}</div>
      ${tab === 'europe' ? viewEurope() : tab === 'puissance' ? viewPower() : viewWorld()}
    </div>`;
  }
  function natoBar(g) {
    const max = 0.04, x = v => Math.min(100, v / max * 100);
    return `<div class="nato-bar" role="img" aria-label="Défense ${pt1(g.def)} du PIB, objectif ${pt1(g.target)}">
      <i class="fill ${g.gap > 0.004 ? 'bad' : g.gap > 0.001 ? 'warn' : 'good'}" style="width:${x(g.def)}%"></i>
      <b class="mark" style="left:${x(g.target)}%" title="Objectif cette année"></b><b class="mark far" style="left:${x(0.035)}%" title="Objectif 2035"></b></div>
      <div class="nato-scale"><span>0 %</span><span style="left:${x(g.target)}%">${pt1(g.target)} cette année</span><span style="left:${x(0.035)}%">3,5 % en 2035</span></div>`;
  }
  const GAS_TXT = { usa: 'gaz liquéfié des États-Unis', sud: 'Qatar et Algérie', spot: 'marché au jour le jour' };
  function geoPanel() {
    const g = M.geoStats(S); if (!g) return '';
    const warLvl = g.phase === 'treve' ? 'Cessez-le-feu' : g.war > 0.8 ? 'Guerre de haute intensité' : g.war > 0.5 ? 'Guerre ouverte' : 'Front figé';
    return `<section class="panel"><div class="panel-head"><h3>Géopolitique</h3><p>Le monde ne vous attend pas : l’OTAN, la guerre à l’Est, Washington et Pékin pèsent sur vos prix, vos usines et vos exportations.</p></div>
      <div class="geo-grid">
        <article class="geo-card"><div class="eu-k">${I('defense')} Objectif de l’OTAN</div>
          <div class="eu-big num">${pt1(g.def)}<small> du PIB pour la défense</small></div>
          ${natoBar(g)}
          <p class="small ${g.gap > 0.004 ? 'bad' : ''}">${g.gap > 0.004 ? `Il manque ${nf1.format(g.gap * 100)} pt de PIB : Washington menace vos exportations de droits de douane.` : g.gap > 0.001 ? 'Légèrement sous la trajectoire commune.' : 'Vous tenez la trajectoire : Washington et l’Europe de l’Est apprécient.'} La défense compte hors des règles budgétaires européennes jusqu’à 1,5 pt.</p></article>
        <article class="geo-card"><div class="eu-k">${I('swords')} Guerre aux portes de l’Union</div>
          <div class="eu-big">${warLvl}</div>
          <div class="pw-gauge"><span class="meter ${g.war > 0.7 ? 'lv-bad' : g.war > 0.4 ? 'lv-mid' : 'lv-good'}"><i style="width:${g.war * 100}%"></i></span><b class="num">${Math.round(g.war * 100)}</b></div>
          <p class="small">${g.phase === 'treve' ? 'Les armes se taisent : le gaz se détend, la reconstruction ouvre des marchés.' : 'Chaque escalade renchérit le gaz et pousse les budgets de défense. Un cessez-le-feu peut survenir à tout moment.'}</p></article>
        <article class="geo-card"><div class="eu-k">${I('protectionnisme')} États-Unis et Chine</div>
          <div class="kv"><span>Droits de douane américains sur vous</span><b class="${g.usTariffs.length ? 'bad' : 'good'}">${g.usTariffs.length ? g.usTariffs.map(x => esc(M.TS_NAME[x.sector] || x.sector)).join(', ') : 'aucune surtaxe'}</b></div>
          <div class="kv"><span>Représailles chinoises</span><b class="${g.cnTariffs.length ? 'bad' : 'good'}">${g.cnTariffs.length ? g.cnTariffs.map(x => esc(M.TS_NAME[x.sector] || x.sector)).join(', ') : 'aucune'}</b></div>
          <div class="kv"><span>Vos droits sur les voitures importées</span><b class="num">${nf0.format(g.douaneVe)} %</b></div>
          <div class="kv"><span>Terres rares</span><b class="${g.ree ? 'bad' : 'good'}">${g.ree ? `restreintes (${g.ree} trimestre${g.ree > 1 ? 's' : ''})` : 'livrées normalement'}</b></div>
          <p class="small muted">Washington surveille votre défense et la taxe sur le numérique ; Pékin, vos droits sur ses voitures électriques et la relation avec la Chine.</p></article>
        <article class="geo-card"><div class="eu-k">${I('energie')} Approvisionnement en gaz</div>
          <div class="eu-big">${g.gas ? esc(GAS_TXT[g.gas]) : 'pas de contrat'}</div>
          <p class="small">${g.gas === 'spot' ? 'Sans contrat de long terme, chaque choc énergétique frappe 30 % plus fort.' : g.gas ? `Un contrat de long terme amortit les chocs énergétiques (${Math.round((1 - g.gasMult) * 100)} % de moins).` : 'Les énergéticiens attendent que le gouvernement choisisse ses fournisseurs.'}</p></article>
      </div></section>`;
  }
  const AG_IC = { eu: 'flag', nato: 'defense', cop: 'climat', big: 'trophy' };
  function agendaPanel() {
    const g = M.geoStats(S); if (!g) return '';
    const ev = g.events.filter(E => E.state);
    return `<section class="panel"><div class="panel-head"><h3>Agenda international</h3><p>Les rendez-vous des prochains trimestres. ${g.events.length ? 'Votre pays accueille : ' + g.events.map(E => esc(E.name) + ' (' + M.quarterLabel(E.turn) + ')').join(', ') + '.' : ''}</p></div>
      <ol class="agenda">${g.agenda.map(a => `<li class="ag-${a.kind}${a.turn === S.turn ? ' now' : ''}"><span class="ag-q">${a.turn === S.turn ? 'Ce trimestre' : M.quarterLabel(a.turn)}</span><span class="ag-ic">${I(AG_IC[a.kind] || 'calendar')}</span><span><b>${esc(a.title)}</b><small>${esc(a.desc)}</small></span></li>`).join('')}</ol>
      ${ev.length ? `<div class="ag-done">${ev.map(E => `<span class="pill ${E.state === 'succes' ? 'good' : E.state === 'fiasco' ? 'bad' : ''}">${esc(E.short)} : ${E.state === 'succes' ? 'réussite' : E.state === 'fiasco' ? 'fiasco' : E.state === 'tenu' ? 'sommet tenu' : 'bilan mitigé'}</span>`).join('')}</div>` : ''}
    </section>`;
  }
  // ------------------------------------------------------------------ santé, école-emploi, parc électrique
  function mixBar(compact) {
    const mix = M.energyMix(S), m0 = S.phys && S.phys.mix0;
    const lc = mix.reduce((a, x) => a + (['nuc', 'hydro', 'eol', 'sol', 'bio'].includes(x.id) ? x.share : 0), 0);
    const bar = `<div class="mix-bar" role="img" aria-label="Mix électrique">${mix.filter(x => x.share > 0.002).map(x => `<i style="width:${x.share * 100}%;background:${x.color}" title="${esc(x.name)} : ${pct(x.share)}"></i>`).join('')}</div>`;
    if (compact) { const G = M.gridStats(S), fg = M.figures(S).find(f => f.id === 'prix_elec'); return `<button class="mix-mini en" data-action="en-open" title="Ouvrir le tableau de bord de l’énergie"><span class="mix-k">${I('energie')} <b>Énergie</b> · ${pct(lc)} bas carbone · ${fg ? nf0.format(fg.value) + ' €/MWh' : ''} · hiver ${G ? (G.margin >= 0 ? '+' : '−') + nf0.format(Math.abs(G.margin) * 100) + ' %' : ''}${G && G.alerts.length ? ` <em class="bad">${I('alert')} ${G.alerts.length}</em>` : ''}</span>${bar}<span class="mix-go">Gérer le parc électrique ›</span></button>`; }
    const h = S.history.filter(x => x.mix);
    return `<div class="sheet-block"><div class="label">Mix électrique</div>${bar}
      <div class="mix-leg">${mix.filter(x => x.share > 0.002 || (m0 && m0[mix.indexOf(x)] > 0.002)).map((x, i) => { const k = mix.indexOf(x), d = m0 ? x.share - m0[k] : 0; return `<span><i style="background:${x.color}"></i>${esc(x.name)} <b>${pct(x.share)}</b>${Math.abs(d) > 0.005 ? ` <small class="${(x.id === 'gaz' || x.id === 'coal' || x.id === 'imp') === (d > 0) ? 'bad' : 'good'}">${d > 0 ? '+' : '−'}${nf0.format(Math.abs(d) * 100)} pt</small>` : ''}</span>`; }).join('')}</div>
      <div class="kv"><span>Électricité bas carbone (nucléaire et renouvelables)</span><b class="num">${pct(lc)}</b></div>
      ${h.length > 1 ? lineChart([{ values: h.map(x => x.mix.n), color: '#7c5cd6', w: 2 }, { values: h.map(x => x.mix.r), color: '#33a8b5', w: 2 }, { values: h.map(x => x.mix.f), color: '#d9783a', w: 2 }], { min: 0, max: 1, ticks: [0, 0.5, 1], fmt: v => Math.round(v * 100) + ' %', h: 110, label: 'Évolution du mix électrique' }) + '<div class="legend"><span><i style="background:#7c5cd6"></i>Nucléaire</span><span><i style="background:#33a8b5"></i>Renouvelables</span><span><i style="background:#d9783a"></i>Gaz, charbon, importations</span></div>' : ''}
      <p class="small muted">La part du nucléaire est plafonnée par les réacteurs en service ; ce que le nucléaire et les renouvelables ne couvrent pas vient des centrales à gaz et à charbon, puis d’importations coûteuses.</p></div>`;
  }
  function healthBlock() {
    const P = M.physStats(S); if (!P) return '';
    const M0 = M.LEV.medecins.start, max = Math.max(M0 * 1.6, ...P.pipe);
    const yr = M.quarterLabel(S.turn).split(' ')[1] * 1;
    return `<div class="sheet-block"><div class="label">Démographie médicale</div>
      <div class="facts"><div><span class="label">Médecins</span><b>${nf0.format(P.density)}</b><small>pour 100 000 habitants (${nf0.format(P.density0)} au départ)</small></div>
        <div><span class="label">Attente aux urgences</span><b class="${P.urgences > 5 ? 'bad' : ''}">${nf1.format(P.urgences)} h</b><small>en moyenne</small></div>
        <div><span class="label">En désert médical</span><b class="${P.deserts > P.desert0 + 0.01 ? 'bad' : ''}">${pct(P.deserts)}</b><small>de la population</small></div></div>
      <div class="label" style="margin-top:8px">Promotions qui sortiront de formation, année par année <small class="muted">(gris : niveau de départ, vert : plus de médecins formés)</small></div>
      <div class="pipe">${P.pipe.map((v, i) => `<span class="pipe-c ${v > M0 + 1 ? 'up' : v < M0 - 1 ? 'down' : ''}" title="${yr + i + 1} : ${nf0.format(v)} médecins"><i style="height:${Math.round(v / max * 52)}px"></i><small>${String(yr + i + 1).slice(2)}</small></span>`).join('')}</div>
      <p class="small muted">Un médecin met dix ans à se former : les décisions d’aujourd’hui soigneront le pays dans une décennie. À court terme, seuls l’hôpital et l’envoi de jeunes médecins dans les déserts agissent.</p>
      <div class="chips">${P.regions.map(r => `<span class="mini-chip ${r.desert ? 'bad' : ''}">${esc(r.name)} · ${nf0.format(r.density)}${r.desert ? ' · désert' : ''}</span>`).join('')}</div></div>`;
  }
  function eduBlock() {
    const P = M.physStats(S); if (!P) return '';
    const c = P.cohNow, c0 = P.coh0, k = v => nf0.format(v * 1000) + ' 000';
    const seg = [['pro', 'Apprentissage et voie professionnelle', 'var(--c-economie)'], ['sup', 'Études supérieures', 'var(--c-services)'], ['gen', 'Bac général puis emploi', 'var(--c-institutions)'], ['drop', 'Sans diplôme', 'var(--bad)']];
    return `<div class="sheet-block"><div class="label">De l’école à l’emploi</div>
      <p class="small">Chaque année, ${k(c.size)} jeunes quittent la formation initiale. Leur orientation remplit, avec quelques années de délai, les métiers en tension des filières.</p>
      <div class="stk-bar">${seg.map(([id, n, col]) => `<i style="width:${c[id] * 100}%;background:${col}" title="${esc(n)} : ${pct(c[id])}"></i>`).join('')}</div>
      <div class="stk-leg">${seg.map(([id, n, col]) => `<span><i style="background:${col}"></i>${esc(n)} <b>${pct(c[id])}</b>${Math.abs(c[id] - c0[id]) > 0.005 ? ` <small class="${(id === 'drop') === (c[id] > c0[id]) ? 'bad' : 'good'}">${c[id] > c0[id] ? '+' : '−'}${nf0.format(Math.abs(c[id] - c0[id]) * 100)} pt</small>` : ''}</span>`).join('')}</div>
      <div class="kv"><span>Jeunes ni en emploi ni en formation</span><b class="num ${P.neet > 13.5 ? 'bad' : P.neet < 11.5 ? 'good' : ''}">${nf1.format(P.neet)} %</b></div>
      <p class="small muted">L’apprentissage nourrit le bâtiment, l’industrie et l’hôtellerie ; les universités, l’ingénierie, le numérique et le soin. Les décrocheurs pèsent sur le chômage des jeunes.</p></div>`;
  }
  function fleetBlock() {
    const P = M.physStats(S); if (!P) return '';
    const pr = P.price;
    const fleet = P.fleet.length ? `<div class="label" style="margin-top:8px">Réacteurs en service : années avant fermeture</div>
      <div class="fleet">${P.fleet.map(r => `<span class="rx ${r.yearsLeft <= 2 ? 'bad' : r.yearsLeft <= 6 ? 'warn' : ''}" title="${r.age} ans · fermeture ${r.yearsLeft <= 0 ? 'imminente' : 'dans ' + plN(r.yearsLeft, 'an')}${r.size > 1 ? ' · nouveau réacteur' : ''}"><i style="height:${Math.min(100, Math.max(6, r.yearsLeft * 4))}%"></i></span>`).join('')}</div>
      <p class="small muted">${P.closedN ? `${P.closedN} réacteur${P.closedN > 1 ? 's' : ''} fermé${P.closedN > 1 ? 's' : ''} depuis le début du mandat. ` : ''}${P.prol ? 'Programme de prolongation actif : dix ans de plus pour chaque réacteur.' : 'Sans programme de prolongation, chaque réacteur ferme à la limite d’âge.'} De nouveaux réacteurs demandent un grand projet de dix ans.</p>` : '<p class="small muted">Aucun réacteur nucléaire en service : en construire demande un grand projet de dix ans.</p>';
    return `<div class="sheet-block"><div class="label">Le parc électrique</div>
      <div class="facts"><div><span class="label">Capacité nucléaire</span><b>${pct(P.nucCap)}</b><small>de la production possible${P.nucObj > P.nucCap + 0.01 ? ` · votre objectif (${pct(P.nucObj)}) la dépasse` : ''}</small></div>
        <div><span class="label">Marge en hiver</span><b class="${P.margin < 0 ? 'bad' : P.margin < 0.04 ? 'warn' : 'good'}">${P.margin >= 0 ? '+' : '−'}${nf0.format(Math.abs(P.margin) * 100)} %</b><small>${P.margin < 0 ? 'coupures probables par grand froid' : 'au-delà de la pointe de consommation'}</small></div>
        <div><span class="label">Coût de production</span><b>${nf0.format(pr.value)} €/MWh</b><small>${nf0.format(P.price0)} €/MWh au départ</small></div></div>
      <div class="fx-list">${[...pr.parts, ['Réseau et coûts fixes', 18]].filter(p => p[1] > 0.5).map(p => `<div class="fx-row"><span>${esc(p[0])}</span><b class="num">${nf0.format(p[1])} €/MWh</b></div>`).join('')}</div>
      ${fleet}</div>`;
  }
  function viewWorld() {
    const trade = M.tradeRel(S);
    return `${agendaPanel()}${geoPanel()}<section class="panel"><div class="panel-head"><h3>Scène internationale</h3><p>De bonnes relations soutiennent le commerce et la croissance ; une Union fâchée renchérit vos emprunts. Votre position politique et certaines mesures (droits de douane, taxe carbone) pèsent sur elles.</p></div>
        <div class="powers">${D.POWERS.map(p => { const v = S.rel[p.id]; return `<article class="power">
          <div class="pw-head"><span class="pw-ic">${I('globe')}</span><div><b>${esc(p.name)}</b><small>${esc(p.desc)}</small></div></div>
          <div class="pw-gauge"><span class="meter ${lvlClass(v)}"><i style="width:${v * 100}%"></i></span><b class="num">${Math.round(v * 100)}</b></div>
          ${powerTradeLine(p.id)}
          <div class="pw-foot"><span class="small muted">Poids commercial ${pct(p.trade)}</span>${p.id !== 'union' ? `<button class="link small" data-action="monde-tab" data-id="puissance">Régler la relation ›</button>` : ''}</div>
        </article>`; }).join('')}</div>
        <p class="small muted">Indice commercial pondéré : <b>${nf0.format(trade * 100)}</b>. Les crises internationales arrivent comme des arbitrages au fil des trimestres.</p>
      </section>
      ${rankingPanel()}
      ${neighborsPanel()}`;
  }
  const pt1 = v => nf1.format(v * 100) + ' %';
  function euHemi(seats, coal, my) {
    const order = ['gue', 'verts', 'sd', 'renew', 'ppe', 'cre', 'pfe', 'ni'], tot = order.reduce((a, id) => a + seats[id], 0);
    const cx = 130, cy = 124, R = 116, r = 62;
    let a0 = Math.PI, g = '';
    const pt = (a, rad) => `${(cx + rad * Math.cos(a)).toFixed(1)},${(cy - rad * Math.sin(a)).toFixed(1)}`;
    order.forEach(id => {
      const a1 = a0 - Math.PI * seats[id] / tot, G = M.EPG[id], on = coal.includes(id);
      g += `<path d="M${pt(a0, R)} A${R},${R} 0 0 1 ${pt(a1, R)} L${pt(a1, r)} A${r},${r} 0 0 0 ${pt(a0, r)} Z" fill="${G.color}" opacity="${on ? 1 : 0.35}" stroke="var(--surface)" stroke-width="1.5"><title>${esc(G.name)} : ${seats[id]} sièges${on ? ' (majorité de la Commission)' : ''}</title></path>`;
      if (id === my) { const am = (a0 + a1) / 2; g += `<circle cx="${(cx + (R + 9) * Math.cos(am)).toFixed(1)}" cy="${(cy - (R + 9) * Math.sin(am)).toFixed(1)}" r="4" fill="var(--ink)"/>`; }
      a0 = a1;
    });
    g += `<line x1="${cx}" x2="${cx}" y1="${cy - R - 4}" y2="${cy - r + 6}" stroke="var(--ink)" stroke-dasharray="3 3" opacity=".5"/>`;
    g += `<text x="${cx}" y="${cy - 14}" text-anchor="middle" class="hemi-n">${tot}</text><text x="${cx}" y="${cy + 2}" text-anchor="middle" class="hemi-l">sièges · majorité 361</text>`;
    return `<svg class="eu-hemi" viewBox="0 0 260 132" role="img" aria-label="Parlement européen">${g}</svg>
      <div class="legend eu-legend">${order.filter(id => seats[id]).map(id => `<span class="${coal.includes(id) ? 'on' : ''}"><i style="background:${M.EPG[id].color}"></i>${esc(M.EPG[id].short)} <b class="num">${seats[id]}</b>${id === my ? ' · vous' : ''}</span>`).join('')}</div>`;
  }
  function ideoWords(o) {
    const w = [];
    w.push(o.econ < -0.2 ? 'à gauche sur l’économie' : o.econ > 0.2 ? 'à droite sur l’économie' : 'au centre sur l’économie');
    if (o.eco > 0.4) w.push('très engagée pour le climat'); else if (o.eco < 0.1) w.push('prudente sur le climat');
    if (o.social > 0.3) w.push('ferme sur l’immigration'); else if (o.social < -0.2) w.push('libérale sur les mœurs');
    return w.join(', ');
  }
  // ------------------------------------------------------------------ l'Union européenne : le Parlement, le parcours d'un texte, les grands chiffres
  const EU_ORDER = ['gue', 'verts', 'sd', 'renew', 'ppe', 'cre', 'pfe', 'ni'];
  function epAlign(id) { const G = M.EPG[id], me = M.party(S, S.partyId).ideo, d = Math.sqrt((G.ideo.econ - me.econ) ** 2 + (G.ideo.social - me.social) ** 2 + 0.6 * (G.ideo.eco - me.eco) ** 2); return d < 0.45 ? ['proche de vous', 'good'] : d < 0.9 ? ['à convaincre', 'warn'] : ['éloigné', 'bad']; }
  function euPath() {
    const X = M.euInitStats(S), last = (S.euVoted || []).slice(-1)[0], lastOk = last && (S.euLaws || {})[last] != null;
    const cur = X && X.next ? M.EUP[X.next] : null, councilOpen = !!S.euCouncil;
    const steps = [
      { k: 'Proposition', d: 'La Commission choisit les textes. En dépensant du capital, vous pouvez imposer le vôtre.', st: cur || councilOpen ? 'done' : 'now' },
      { k: 'Conseil des États', d: '65 % de la population et 15 États sur 27. Vos alliances pèsent.', st: councilOpen ? 'now' : cur ? 'next' : '' },
      { k: 'Parlement européen', d: '361 voix sur 720. Les groupes votent selon leurs idées et la majorité de la Commission.', st: '' },
      { k: 'En vigueur', d: 'Le texte s’applique chez vous et chez vos voisins.', st: '' }];
    return `<section class="panel eu2-path"><div class="panel-head"><h3>Le parcours d’un texte européen</h3><p>${cur ? `Vous portez <b>« ${esc(cur.name)} »</b> au Conseil de ${esc(M.quarterLabel(X.nextTurn))}.` : councilOpen ? 'Un Conseil de l’Union attend votre position ce trimestre.' : `Prochain Conseil : ${X ? esc(M.quarterLabel(X.nextTurn)) : '—'}. Aucun texte porté par votre pays.`}</p></div>
      <ol class="eu2-steps">${steps.map((x, i) => `<li class="${x.st}"><span class="eu2-n">${i + 1}</span><b>${x.k}</b><small>${x.d}</small></li>`).join('')}</ol>
      <div class="eu2-path-f">${last ? `<span class="${lastOk ? 'good' : 'bad'}">${I(lastOk ? 'check' : 'alert')} Dernier texte voté : « ${esc(M.EUP[last].name)} » ${lastOk ? 'adopté' : 'rejeté'}</span>` : '<span class="muted">Aucun texte encore voté sous votre mandat.</span>'}<button class="btn sm ${cur ? '' : 'primary'}" data-action="go-eu-parl">${cur ? 'Régler votre effort diplomatique' : 'Porter un texte au Conseil'}</button></div></section>`;
  }
  function viewEurope() {
    const e = M.euStats(S); if (!e) return '<section class="panel"><p class="small muted">Institutions européennes indisponibles dans cette partie.</p></section>';
    const com = e.com, tot = EU_ORDER.reduce((a, id) => a + e.ep[id], 0);
    const fin = M.finances(S), line = id => (fin.lines.revenue.find(l => l.id === id) || fin.lines.spending.find(l => l.id === id) || { value: 0 }).value;
    const pac = line('_eu_pac'), coh = line('_eu_coh'), contrib = line('_eu_contrib'), net = pac + coh + line('_eu_def') - contrib;
    const presEnd = e.pres + 1, presState = e.presiding ? 'en cours' : S.turn > presEnd ? 'terminée' : 'à venir';
    const groups = EU_ORDER.map(id => ({ id, color: M.EPG[id].color, seats: e.ep[id], short: M.EPG[id].short, dim: !com.coal.includes(id) && id !== e.myGroup }));
    return `<section class="panel eu2-hero">
        <div class="eu2-hemi">${bigHemi(groups, 'groups', { r: 5, center: `<text x="320" y="292" class="hc-big">${com.seats}</text><text x="320" y="316" class="hc-sub">sièges pour la Commission · 361 requis</text>` })}
          <p class="small muted">Prochaines élections européennes : <b>${esc(M.quarterLabel(e.epNext))}</b>. Vos eurodéputés suivent votre score national.</p></div>
        <div class="eu2-side"><div class="label">Le Parlement européen · ${tot} sièges</div>
          <div class="eu2-groups">${EU_ORDER.filter(id => e.ep[id]).map(id => { const G = M.EPG[id], on = com.coal.includes(id), al = epAlign(id);
            return `<button class="eg ${id === e.myGroup ? 'me' : ''}" data-action="open-epg" data-id="${id}" style="--gc:${G.color}"><span class="eg-sw"></span><span class="eg-n"><b>${esc(G.short)}</b><small>${esc(G.name)}</small></span><span class="eg-s num">${e.ep[id]}</span><span class="eg-t">${id === e.myGroup ? '<em class="me">votre famille</em>' : on ? '<em>majorité</em>' : ''}<small class="${al[1]}">${al[0]}</small></span></button>`; }).join('')}</div></div></section>
      <div class="eu2-k">
        <div class="ek"><small>Commission</small><b>${esc(M.EPG[com.lead].short)}</b><em>${com.coal.map(id => esc(M.EPG[id].short)).join(' + ')} · ${esc(ideoWords(com.ideo))}</em></div>
        <div class="ek"><small>Banque centrale</small><b>${pt1(e.ecb)}</b><em>inflation de la zone ${pt1(e.ezInfl)} · chez vous ${pt1(e.myInfl)}</em></div>
        <div class="ek ${e.presiding ? 'on' : ''}"><small>Présidence du Conseil</small><b>${esc(presState)}</b><em>${esc(M.quarterLabel(e.pres))} – ${esc(M.quarterLabel(presEnd))}</em></div>
        <button class="ek" data-action="open-mff"><small>Votre solde avec l’Union</small><b class="${net >= 0 ? 'good' : 'bad'}">${net >= 0 ? '+' : '−'}${mdf(Math.abs(net))}</b><em>par an · budget 2028-2034 →</em></button>
      </div>
      ${euPath()}
      ${edpPanel(e, { pac, coh, contrib })}
      ${alliancesPanel(e)}
      <section class="panel"><div class="panel-head"><h3>Lois de l’Union en vigueur</h3><p>Adoptées par le Conseil et le Parlement européen, elles s’imposent à votre pays.</p></div>
        ${M.euLawsActive(S).length ? `<div class="eu2-laws">${M.euLawsActive(S).map(P => `<div class="el"><small>${esc(M.quarterLabel(S.euLaws[P.id]))}</small><b>${esc(P.name)}</b><span>${esc(P.desc)}</span>${lawEffects(P, P.money ? P.money * S.gdp / 2600 : null)}</div>`).join('')}</div>` : '<p class="small muted">Aucune loi européenne adoptée depuis le début du mandat.</p>'}</section>`;
  }
  // un groupe du Parlement européen
  function epgSheet(id) {
    const e = M.euStats(S), G = M.EPG[id]; if (!e || !G) return '';
    const on = e.com.coal.includes(id), al = epAlign(id), X = M.euInitStats(S);
    const likes = X ? X.list.map(p => ({ p, a: (p.axis ? (p.axis.econ || 0) * G.ideo.econ + (p.axis.social || 0) * G.ideo.social + (p.axis.eco || 0) * G.ideo.eco : 0) })).sort((a, b) => b.a - a.a) : [];
    return `<div class="sheet-head"><span class="sheet-icon" style="background:${G.color}">${I('parliament')}</span><div><div class="label">Groupe du Parlement européen · ${e.ep[id]} sièges</div><h2>${esc(G.name)}</h2><p class="small muted">${esc(ideoWords(G.ideo).charAt(0).toUpperCase() + ideoWords(G.ideo).slice(1))}.</p></div></div>
      <div class="facts"><div><span class="label">Sièges</span><b>${e.ep[id]}</b><small>sur 720</small></div><div><span class="label">Place</span><b>${id === e.myGroup ? 'votre famille' : on ? 'majorité' : 'opposition'}</b><small>${on ? 'soutient la Commission' : 'hors de la majorité'}</small></div><div><span class="label">Avec vous</span><b class="${al[1]}">${al[0]}</b><small>selon vos idées</small></div></div>
      ${likes.length ? `<div class="label">Les textes qu’ils soutiendraient le plus</div><div class="why">${likes.slice(0, 3).map(x => `<div class="why-row"><span class="why-l">${esc(x.p.name)}</span><b class="good">pour</b></div>`).join('')}</div>
        <div class="label">Ceux qu’ils combattraient</div><div class="why">${likes.slice(-2).map(x => `<div class="why-row"><span class="why-l">${esc(x.p.name)}</span><b class="bad">contre</b></div>`).join('')}</div>` : ''}
      <p class="small muted">Au Parlement européen, les groupes votent selon leurs idées et leur place dans la majorité. Un texte proche de leurs priorités, porté avec un effort diplomatique, les rallie plus facilement.</p>`;
  }
  function viewEuropeOld() {
    const e = M.euStats(S); if (!e) return '<section class="panel"><p class="small muted">Institutions européennes indisponibles dans cette partie.</p></section>';
    const h = S.history.filter(x => x.ezi != null).slice(-20);
    const presEnd = e.pres + 1, presState = e.presiding ? 'en cours' : S.turn > presEnd ? 'terminée' : 'à venir';
    const com = e.com, epDone = e.E.epLast != null;
    const fin = M.finances(S), line = id => (fin.lines.revenue.find(l => l.id === id) || fin.lines.spending.find(l => l.id === id) || { value: 0 }).value;
    const pac = line('_eu_pac'), coh = line('_eu_coh'), contrib = line('_eu_contrib');
    return `
      <div class="eu-grid">
        <section class="panel eu-card"><div class="eu-k">${I('budget')} Banque centrale européenne</div>
          <div class="eu-big num">${pt1(e.ecb)}<small> taux directeur</small></div>
          <div class="kv"><span>Inflation de la zone euro</span><b class="num">${pt1(e.ezInfl)}</b></div>
          <div class="kv"><span>Inflation chez vous</span><b class="num ${e.myInfl > e.ezInfl + 0.005 ? 'bad' : ''}">${pt1(e.myInfl)}</b></div>
          <div class="kv"><span>Vos prix comparés à la zone euro</span><b class="num ${e.relPrice > 0.01 ? 'bad' : e.relPrice < -0.01 ? 'good' : ''}">${Math.abs(e.relPrice) < 0.0005 ? 'identiques' : (e.relPrice >= 0 ? '+' : '−') + nf1.format(Math.abs(e.relPrice) * 100) + ' %'}</b></div>
          ${h.length > 1 ? lineChart([{ values: h.map(x => x.cb), color: 'var(--accent)', w: 2.4 }, { values: h.map(x => x.ezi), color: 'var(--muted)', w: 1.6, dash: true, noDot: true }, { values: h.map(x => x.infl), color: 'var(--warn)', w: 1.6, noDot: true }], { min: 0, max: Math.max(0.06, ...h.map(x => Math.max(x.cb, x.ezi, x.infl))), ticks: [0, 0.03, 0.06], fmt: v => Math.round(v * 100) + ' %', h: 110, label: 'Taux de la BCE et inflation' }) + '<div class="legend"><span><i style="background:var(--accent)"></i>Taux BCE</span><span><i style="background:var(--muted)"></i>Inflation zone euro</span><span><i style="background:var(--warn)"></i>Chez vous</span></div>' : ''}
          <p class="small muted">Un seul taux pour vingt et un pays : votre inflation n’y pèse que pour ${Math.round((D.EU_BIG[S.country] || D.EU_BIG.france).ez * 100)} %. Si vos prix montent plus vite que chez vos voisins, vous perdez en compétitivité sans pouvoir dévaluer.</p>
        </section>
        <section class="panel eu-card"><div class="eu-k">${I('parliament')} Parlement européen</div>
          ${euHemi(e.ep, com.coal, e.myGroup)}
          <p class="small">${epDone ? `Élu en ${M.quarterLabel(e.E.epLast)}.` : `Élu en 2024.`} Prochaines élections : <b>${M.quarterLabel(e.epNext)}</b>. Vos députés européens suivront votre score national.</p>
        </section>
        <section class="panel eu-card"><div class="eu-k">${I('cabinet')} Commission européenne</div>
          <div class="eu-big">${esc(M.EPG[com.lead].short)}<small> à sa tête</small></div>
          <div class="kv"><span>Majorité</span><b>${com.coal.map(id => esc(M.EPG[id].short)).join(' + ')}</b></div>
          <div class="kv"><span>Sièges</span><b class="num">${com.seats} / 720</b></div>
          <p class="small">Orientation : ${esc(ideoWords(com.ideo))}. Elle choisit les textes soumis au Conseil chaque année, de préférence ceux qui plaisent à sa majorité.</p>
        </section>
        <section class="panel eu-card ${e.presiding ? 'eu-on' : ''}"><div class="eu-k">${I('flag')} Présidence tournante</div>
          <div class="eu-big">${M.quarterLabel(e.pres)}<small> – ${M.quarterLabel(presEnd)}</small></div>
          <div class="kv"><span>Votre présidence</span><b class="${e.presiding ? 'good' : ''}">${presState}</b></div>
          <p class="small">Pendant six mois, ${esc(M.countryName())} fixe l’ordre du jour du Conseil : vous choisissez le texte mis aux voix et votre campagne auprès des capitales coûte moitié moins. Un succès grandit votre stature, un échec l’entame.</p>
        </section>
      </div>
      ${edpPanel(e, { pac, coh, contrib })}
      ${alliancesPanel(e)}
      <section class="panel"><div class="panel-head"><h3>Lois de l’Union en vigueur</h3><p>Adoptées par le Conseil et le Parlement européen, elles s’imposent à votre pays.</p></div>
        ${M.euLawsActive(S).length ? `<ul class="clean mech-list">${M.euLawsActive(S).map(P => `<li>${I('check')}<span><b>${esc(P.name)}</b> (adoptée en ${M.quarterLabel(S.euLaws[P.id])}) : ${esc(P.desc)}</span></li>`).join('')}</ul>` : '<p class="small muted">Aucune pour l’instant. Le Conseil de l’Union vote un texte chaque année, au deuxième trimestre.</p>'}
      </section>`;
  }
  function edpPanel(e, f) {
    const P = e.edp, def = e.def, net = f.pac + f.coh - f.contrib;
    const flexAll = [['réforme des retraites', 'Relever l’âge de départ'], ['réforme du marché du travail', 'Assouplir le droit du travail'], ['effort d’investissement public', 'Investir au-delà de la capacité de base'], ['hausse des dépenses de défense', 'Augmenter la défense (exclue du calcul jusqu’à 1,5 pt)']];
    let status;
    if (!P) status = `<div class="edp-state ok">${I('check')}<div><b>Pas de procédure en cours</b><small>${def > 0.03 ? 'Votre déficit dépasse 3 % : l’Union ouvrira une procédure au prochain semestre européen (T3).' : 'Votre déficit respecte la limite de 3 % du PIB.'}</small></div></div>`;
    else {
      const t = P.target ?? P.d0, lvl = P.strikes >= 2 ? 'bad' : P.strikes === 1 ? 'warn' : 'info';
      status = `<div class="edp-state ${lvl}">${I(P.strikes ? 'alert' : 'info')}<div><b>Procédure pour déficit excessif ${P.inherited ? '(ouverte en 2024)' : `(ouverte en ${M.quarterLabel(P.since)})`}</b>
        <small>Objectif cette année : déficit ≤ ${pt1(t)} ${e.defX > 0.0005 ? '(hors défense) ' : ''}· rythme imposé −${nf1.format(P.step * 100)} pt par an · ${P.strikes === 0 ? 'trajectoire respectée' : P.strikes === 1 ? 'mise en demeure : un nouvel écart entraînera des sanctions' : 'sanctions en cours : amende annuelle et fonds de cohésion à moitié suspendus'}</small></div></div>`;
    }
    const path = P && P.path.length > 1 ? `<div class="edp-path">${P.path.slice(1).map(p => `<div class="edp-y ${p.real <= p.target + 0.002 ? 'good' : 'bad'}"><small>Année ${p.y}</small><b class="num">${pt1(p.real)}</b><small>objectif ${pt1(p.target)}</small></div>`).join('')}</div>` : '';
    return `<section class="panel"><div class="panel-head"><h3>Règles budgétaires européennes</h3><p>Le Semestre européen juge votre budget chaque année au troisième trimestre. Un déficit au-delà de 3 % ouvre une procédure : une trajectoire de réduction à tenir, sous peine d’amende et de fonds suspendus.</p></div>
      <div class="cols2">
        <div>${status}
          <div class="kv"><span>Déficit public</span><b class="num ${def > 0.03 ? 'bad' : 'good'}">${pt1(def)} <small class="muted">(limite 3 %)</small></b></div>
          <div class="kv"><span>Dette publique</span><b class="num ${e.debt > 0.9 ? 'bad' : e.debt > 0.6 ? 'warn' : 'good'}">${nf0.format(e.debt * 100)} % <small class="muted">(référence 60 %)</small></b></div>
          ${e.defX > 0.0005 ? `<div class="kv"><span>Défense exclue du calcul</span><b class="num">${nf1.format(e.defX * 100)} pt</b></div>` : ''}
          ${path}
        </div>
        <div><div class="label">Ce qui assouplit la trajectoire</div>
          <ul class="clean flex-list">${flexAll.map(([k, l]) => `<li class="${e.flex.includes(k) ? 'on' : ''}">${I(e.flex.includes(k) ? 'check' : 'minus')}<span>${esc(l)}</span></li>`).join('')}</ul>
          <p class="small muted">Avec au moins une de ces réformes, la Commission accorde un rythme de −0,4 pt par an au lieu de −0,6 pt. Une récession européenne suspend la trajectoire.</p>
          <div class="label" style="margin-top:10px">Argent de l’Union</div>
          <div class="kv"><span>Aides agricoles (PAC)</span><b class="num good">+${mdf(f.pac)}</b></div>
          <div class="kv"><span>Fonds de cohésion${e.fundsSusp ? ' (moitié suspendue)' : ''}</span><b class="num ${e.fundsSusp ? 'bad' : 'good'}">+${mdf(f.coh)}</b></div>
          <div class="kv"><span>Contribution au budget de l’Union</span><b class="num bad">−${mdf(f.contrib)}</b></div>
          <div class="kv total"><span>Solde net par an</span><b class="num ${net >= 0 ? 'good' : ''}">${net >= 0 ? '+' : '−'}${mdf(Math.abs(net))}</b></div>
        </div>
      </div></section>`;
  }
  function favorTxt(v) { return v >= 2 ? 'vous doit beaucoup' : v === 1 ? 'vous doit un service' : v === 0 ? 'rien en suspens' : v === -1 ? 'vous en veut un peu' : 'vous en veut'; }
  function alliancesPanel(e) {
    const me = D.EU_BIG[S.country] || D.EU_BIG.france;
    return `<section class="panel"><div class="panel-head"><h3>Alliances au Conseil</h3><p>Un texte passe avec 15 États sur 27 représentant 65 % de la population. Soutenir un partenaire sur un texte qui compte pour lui crée une dette de reconnaissance ; lors d’un vote, vous pouvez demander son soutien en échange du vôtre au Conseil suivant. Une promesse trahie se paie cher.</p></div>
      <div class="ally-table">
        <div class="ally-row head"><span>Partenaire</span><span>Poids</span><span>Relation</span><span>Mémoire des votes</span></div>
        <div class="ally-row me"><span><b>${esc(M.countryName())} (vous)</b><small>votre gouvernement</small></span><span class="num">${nf1.format(me.pop / 4.49)} % · 1 État</span><span></span><span></span></div>
        ${e.partners.map(p => `<div class="ally-row"><span><b>${esc(p.name)}</b><small>${esc(p.detail ? p.detail : 'gouvernement ' + p.gov)}${p.cares ? ' · tient à ' + esc(p.cares) : ''}</small></span>
          <span class="num">${nf1.format(p.pop / 4.49)} % · ${p.states} État${p.states > 1 ? 's' : ''}</span>
          <span class="ally-rel"><span class="meter ${lvlClass(p.rel)}"><i style="width:${p.rel * 100}%"></i></span><b class="num">${Math.round(p.rel * 100)}</b></span>
          <span class="${p.favor > 0 ? 'good' : p.favor < 0 ? 'bad' : 'muted'}">${favorTxt(p.favor)}${p.pact ? `<small class="pact">${I('alert')} vous lui devez votre vote au prochain Conseil</small>` : ''}${p.frugal >= 1 && e.edp ? '<small class="bad">agacé par votre déficit</small>' : ''}</span></div>`).join('')}
      </div></section>`;
  }

  // ------------------------------------------------------------------ vue : campagne
  function programPanel() {
    const cands = M.programCands(S), st = M.programStats(S), opp = S.opposition && S.opposition.program;
    const on = new Set(st.items.map(i => i.pid));
    const list = [...st.items.filter(i => !cands.some(c => c.pid === i.pid)), ...cands];
    const grpTxt = g => Object.entries(g).filter(([, v]) => Math.abs(v) > 0.01).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, v]) => `<span class="${v > 0 ? 'good' : 'bad'}">${esc(M.GRP[k].name)} ${v > 0 ? '+' : '−'}</span>`).join(' ');
    const credCls = c => c > 0.85 ? 'good' : c > 0.5 ? 'warn' : 'bad';
    return `<section class="panel"><div class="panel-head"><h3>Votre programme</h3><p>Retenez jusqu’à ${st.max} mesures : elles attirent des électeurs dès maintenant, nourrissent le débat télévisé et deviendront votre mandat si vous êtes réélu. La ${esc(M.inst().cdc)} juge leur financement.</p></div>
      <div class="prog-grid">
        <div class="prog-list">${list.length ? list.map(c => { const sel = on.has(c.pid); const iss = c.issue && M.ISSUE[c.issue]; return `<button class="prog-item ${sel ? 'on' : ''}" data-action="prog-toggle" data-id="${c.pid}" aria-pressed="${sel}">
            <span class="pi-check">${I(sel ? 'check' : 'plus')}</span>
            <span class="pi-main"><b>${esc(M.POL[c.pid].name)}</b><small>${esc(M.fmtPol(c.pid, c.from))} → ${esc(M.fmtPol(c.pid, c.to))}${iss ? ' · ' + esc(iss.name) : ''}</small><small class="pi-grp">${grpTxt(c.grp)}</small></span>
            <span class="pi-num"><b class="num ${c.gain > 0.002 ? 'good' : c.gain < -0.002 ? 'bad' : 'muted'}">${Math.abs(c.gain) < 0.0005 ? '≈ 0 pt' : (c.gain >= 0 ? '+' : '−') + nf1.format(Math.abs(c.gain) * 100) + ' pt'}</b><small class="num ${c.money < -0.05 ? 'bad' : c.money > 0.05 ? 'good' : 'muted'}">${Math.abs(c.money) < 0.05 ? 'sans coût' : (c.money < 0 ? 'coûte ' : 'rapporte ') + mdf(Math.abs(c.money)) + '/an'}</small></span></button>`; }).join('') : '<p class="small muted">Votre politique est déjà proche de la ligne de votre parti : peu de mesures nouvelles à proposer.</p>'}</div>
        <div class="prog-side">
          <div class="prog-judge ${st.items.length ? credCls(st.cred) : ''}"><div class="label">Votre programme</div>
            <div class="eu-big num">${st.items.length}<small> / ${st.max} mesures</small></div>
            <div class="kv"><span>Coût net par an</span><b class="num ${st.cost > st.room ? 'bad' : ''}">${st.cost >= 0 ? '' : '−'}${mdf(Math.abs(st.cost))}</b></div>
            <div class="kv"><span>Marge budgétaire jugée réaliste</span><b class="num">${mdf(Math.max(0, st.room))}</b></div>
            <p class="small"><b>${esc(st.verdict)}</b></p></div>
          ${opp ? `<div class="prog-judge opp ${credCls(opp.cred)}"><div class="label">Programme de ${esc(M.party(S, opp.party).short)}</div>
            <ul class="clean opp-items">${opp.items.map(x => `<li>${esc(M.POL[x.pid].name)} <small>${esc(M.fmtPol(x.pid, x.from))} → ${esc(M.fmtPol(x.pid, x.to))}</small></li>`).join('')}</ul>
            <p class="small"><b>${esc(opp.verdict)}</b></p></div>` : ''}
        </div>
      </div></section>`;
  }
  function mandatePanel() {
    const m = M.mandateStatus(S); if (!m.length) return '';
    const kept = m.filter(x => x.kept).length;
    return `<section class="panel"><div class="panel-head"><h3>Le programme de votre mandat</h3><p>Les électeurs vous ont réélu sur ces mesures. Faites-les voter : chaque mesure tenue rassure ceux qu’elle visait à la prochaine élection, chaque mesure oubliée les déçoit.</p></div>
      <div class="mandate-list">${m.map(x => `<div class="mandate-item ${x.kept ? 'kept' : ''}">${I(x.kept ? 'check' : 'hourglass')}<span><b>${esc(M.POL[x.pid].name)}</b><small>${esc(M.fmtPol(x.pid, x.from))} → ${esc(M.fmtPol(x.pid, x.to))} · aujourd’hui ${esc(M.fmtPol(x.pid, S.pol[x.pid]))}</small></span><span class="pill ${x.kept ? 'good' : ''}">${x.kept ? 'tenue' : 'à faire'}</span></div>`).join('')}</div>
      <p class="small muted">${kept} mesure${kept > 1 ? 's' : ''} tenue${kept > 1 ? 's' : ''} sur ${m.length}.</p></section>`;
  }
  function viewCampagne() {
    if (!M.inCampaign(S) || !S.campaign) return `<div class="page"><section class="panel"><h3>Pas de campagne en cours</h3><p class="small muted">La campagne s’ouvre deux trimestres avant l’élection.</p></section></div>`;
    const c = S.campaign, left = c.pts - M.campaignUsed(S);
    const pl = M.poll(S);
    const stepper = (key, label, sub, val) => `<div class="stepper"><span><b>${esc(label)}</b><small>${sub}</small></span><span class="st-ctl"><button class="st-b" data-action="camp" data-id="${key}" data-d="-1" ${!c.alloc[key] ? 'disabled' : ''} aria-label="Retirer">${I('minus')}</button><b class="num">${c.alloc[key] || 0}</b><button class="st-b" data-action="camp" data-id="${key}" data-d="1" ${left <= 0 ? 'disabled' : ''} aria-label="Ajouter">${I('plus')}</button></span></div>`;
    return `<div class="page">
      <section class="camp-hero"><div><div class="label">Campagne électorale</div><h2>Élection dans ${remaining()} trimestre${remaining() > 1 ? 's' : ''}</h2><p class="small">Répartissez vos jours de campagne entre groupes d’électeurs et régions, puis choisissez le thème que vous martèlerez. Les effets s’appliquent à la fin du trimestre.</p></div>
        <div class="camp-pts"><span class="num">${left}</span><small>points restants sur ${c.pts}</small><button class="btn sm" data-action="camp-fund" ${S.capital < 5 ? 'disabled' : ''}>+4 points · ${I('capital')}5</button></div></section>
      ${programPanel()}
      <div class="cols">
        <section class="panel"><div class="panel-head"><h3>Cibler des électeurs</h3><p>Chaque point renforce un peu le groupe ciblé.</p></div>
          <div class="steppers">${D.GROUPS.map(g => stepper('grp:' + g.id, g.name, `${pct(pl.byGroup[g.id])} pour vous`)).join('')}</div>
        </section>
        <div class="stack">
          <section class="panel"><div class="panel-head"><h3>Sillonner les régions</h3></div>
            <div class="steppers">${D.REGIONS.map((rg, k) => stepper('reg:' + rg.id, rg.name, `${pct(pl.byRegion[k])} pour vous`)).join('')}</div>
          </section>
          <section class="panel"><div class="panel-head"><h3>Thème de campagne</h3><p>Parler d’un succès rapporte ; parler d’un échec se retourne contre vous.</p></div>
            <div class="themes">${D.INDICATORS.map(i => { const v = S.ind[i.id]; return `<button class="theme ${c.theme === i.id ? 'on' : ''}" data-action="camp-theme" data-id="${i.id}">${I(i.id)}<span>${esc(i.name)}</span><b class="num ${v >= 0.55 ? 'good' : v < 0.45 ? 'bad' : 'warn'}">${Math.round(v * 100)}</b></button>`; }).join('')}</div>
          </section>
        </div>
      </div>
    </div>`;
  }

  // ------------------------------------------------------------------ vue : succès
  function viewSucces() {
    const all = storedAch();
    const here = S.achievements || {};
    return `<div class="page"><section class="panel"><div class="panel-head"><h3>Succès</h3><span class="pill">${Object.keys(all).length} / ${D.ACHIEVEMENTS.length} débloqués au total</span></div>
      <div class="achs">${D.ACHIEVEMENTS.map(a => { const got = here[a.id] !== undefined, ever = !!all[a.id]; return `<div class="ach ${got ? 'got' : ever ? 'ever' : ''}"><span class="ach-ic">${I(a.icon)}</span><span><b>${esc(a.name)}</b><small>${esc(a.desc)}</small><small class="ach-when">${got ? 'Obtenu dans cette partie, ' + esc(M.quarterLabel(here[a.id])) : ever ? 'Déjà obtenu le ' + esc(all[a.id]) : 'À débloquer'}</small></span></div>`; }).join('')}</div>
    </section></div>`;
  }

  // ------------------------------------------------------------------ modales : coalition, débat, opposition, primaire
  function wrapModal(inner, cls = '') { return `<div class="modal-bg"><div class="modal ${cls}" role="dialog" aria-modal="true">${inner}</div></div>`; }
  function coalitionModal() {
    const mine = S.seats[S.partyId] || 0;
    const alone = mine >= M.MAJORITY;
    return `<div class="paper-top"><span class="kicker">Négociations de coalition</span><span class="pill">${mine} sièges pour ${esc(M.party(S, S.partyId).short)} · ${M.MAJORITY} requis</span></div>
      <h2>${alone ? 'Vous avez la majorité absolue. Une alliance reste possible.' : 'Il vous faut un partenaire pour gouverner.'}</h2>
      <p class="small muted">Chaque partenaire exige des réformes dans les deux ans et un ministère. Une promesse non tenue le mécontente ; trop mécontent, il quitte la majorité.</p>
      <div class="offers">${S.coalitionOffers.map((o, i) => { const p = M.party(S, o.partner); return `<article class="offer" style="--pc:${p.color}">
        <div class="of-head"><span class="of-flag"></span><div><b>${esc(p.name)}</b><small>${esc(p.spectrum)} · ${o.seats} sièges</small></div><span class="pill ${o.total >= M.MAJORITY ? 'good' : 'warn'}">${o.total} sièges ensemble</span></div>
        <div class="label">Exigences</div>
        <ul class="clean demands">${o.demands.map(d => `<li>${I(d.pid)}<span><b>${esc(M.POL[d.pid].name)}</b> ${esc(M.fmtPol(d.pid, d.from))} → ${esc(M.fmtPol(d.pid, d.to))}</span></li>`).join('') || '<li>Aucune exigence de fond</li>'}
          <li>${I('cabinet')}<span>Ministère : <b>${esc(D.MINISTRIES.find(m => m.id === o.ministry).name)}</b></span></li></ul>
        <button class="btn primary" data-action="coalition" data-i="${i}">Conclure l’accord</button>
      </article>`; }).join('')}</div>
      <div class="actions"><button class="btn" data-action="coalition" data-i="-1">${alone ? 'Gouverner seul' : 'Tenter un gouvernement minoritaire'}</button>${alone ? '' : '<span class="small bad">Risqué : chaque loi devra trouver des voix dans l’opposition, et une motion de censure peut tomber vite.</span>'}</div>`;
  }
  const DEB_KIND = { bilan: ['stats', 'Bilan'], mesure: ['laws', 'Programme'], attaque: ['swords', 'Attaque'], ideo: ['mic', 'Conviction'] };
  function debateModal() {
    const d = S.debate;
    const opp = S.opposition;
    const head = `<div class="tv-top"><span class="tv-live">${I('tv')} En direct</span><span>Grand débat télévisé · question ${d.i + 1} / ${d.qs.length}</span></div>
      <div class="tv-duel"><span class="tv-c" style="--pc:${M.party(S, S.partyId).color}">${S.fam ? portrait(S.fam.me.look, S.fam.me.age, { cls: 'tv', ring: M.party(S, S.partyId).color }) : '<span class="avatar">VOUS</span>'}<b>${S.fam ? esc(S.fam.me.first + ' ' + S.fam.me.last) : 'Vous'}</b></span><span class="tv-vs">face à</span><span class="tv-c" style="--pc:${M.party(S, opp.party).color}"><span class="avatar" style="background:${M.party(S, opp.party).color}">${esc(initials(opp.leader))}</span><b>${esc(opp.leader)}</b></span></div>`;
    if (!d.themed) { const q = M.DEB[d.qs[d.i]]; return head + `<h2 class="tv-q">${esc(q.q)}</h2><div class="options">${q.answers.map((a, i) => `<button class="option" data-action="debate" data-i="${i}"><span class="opt-n">${I('mic')}</span><span><b>${esc(a.label)}</b></span></button>`).join('')}</div>`; }
    const q = d.qs[d.i], iss = M.ISSUE[q.issue];
    return head + `<div class="tv-theme">${I(iss.icon)} ${esc(iss.name)} <small>une des premières préoccupations des électeurs</small></div>
      <h2 class="tv-q">${esc(q.q)}</h2>
      <div class="options">${q.answers.map((a, i) => { const K = DEB_KIND[a.kind]; return `<button class="option" data-action="debate" data-i="${i}"><span class="opt-n">${I(K[0])}</span><span><b>${esc(a.label)}</b><span><em class="tv-kind">${K[1]}</em> ${esc(a.hint)}</span></span></button>`; }).join('')}</div>
      <p class="small muted">Votre bilan pèse si les chiffres ont progressé depuis le début du mandat ; une mesure du programme convainc si elle est populaire et bien financée ; attaquer paie quand le programme adverse est mal chiffré.</p>`;
  }
  function debateResultModal(r) {
    const txt = r.verdict === 'won' ? 'Les sondages vous donnent vainqueur du débat.' : r.verdict === 'lost' ? 'Votre adversaire a dominé l’échange.' : 'Match nul selon les commentateurs.';
    return `<div class="tv-top"><span class="tv-live">${I('tv')} Fin du débat</span></div><h2>${txt}</h2>
      <div class="debate-meter"><i style="left:${Math.max(2, Math.min(98, 50 + r.score * 35))}%"></i><span>Adversaire</span><span>Vous</span></div>
      <div class="actions"><button class="btn primary big" data-action="close-modal">Continuer</button></div>`;
  }
  function oppBillModal() {
    const b = S.oppBill, p = M.POL[b.pid], o = S.opposition;
    const pv = M.preview(S, b.pid, b.to);
    return `<div class="paper-top"><span class="kicker">Proposition de loi de l’opposition</span><span class="pill" style="color:${M.party(S, o.party).color}">${esc(M.party(S, o.party).name)}</span></div>
      <h2>${esc(o.leader)} propose de porter « ${esc(p.name)} » de ${esc(M.fmtPol(b.pid, b.from))} à ${esc(M.fmtPol(b.pid, b.to))}</h2>
      <p class="lead">La mesure est populaire : environ ${sign(pv.pollDelta * 100, v => nf1.format(v))} pt dans l’opinion si elle passe. Vos députés attendent une consigne.</p>
      <div class="forecast"><div><div class="label">Effets à terme</div><div class="fx-list">${Object.entries(pv.ind).map(([k, v]) => fxRow(M.IND[k].name, v, 0.12)).join('')}</div></div>
        <div><div class="label">Réactions</div><div class="fx-list">${Object.entries(pv.grp).map(([k, v]) => fxRow(M.GRP[k].name, v, 0.2)).join('')}</div></div></div>
      <div class="options">
        <button class="option" data-action="oppbill" data-id="soutenir"><span class="opt-n">A</span><span><b>Voter avec l’opposition</b><span>La loi passe. Votre parti peut le prendre mal, et l’opposition gagne en crédibilité.</span></span></button>
        <button class="option" data-action="oppbill" data-id="amender"><span class="opt-n">B</span><span><b>La reprendre en l’amendant</b><span>La moitié du changement, à votre nom. Coûte 5 de capital.</span></span></button>
        <button class="option" data-action="oppbill" data-id="rejeter"><span class="opt-n">C</span><span><b>La rejeter</b><span>Les groupes favorables vous en voudront un peu.</span></span></button>
      </div>`;
  }
  function primaryModal(r) {
    return `<div class="paper-top"><span class="kicker">Primaire du parti</span></div>
      <div class="result-big ${r.won ? 'good' : 'bad'}">${nf0.format(r.share * 100)}&#8239;%</div>
      <h2>${r.won ? `Vous battez ${esc(r.rival)} et restez le candidat du parti.` : `${esc(r.rival)} remporte la primaire. Le parti vous retire son investiture.`}</h2>
      <div class="actions"><button class="btn primary big" data-action="close-modal">Continuer</button></div>`;
  }

  // ------------------------------------------------------------------ la une de fin de partie
  function grade(sc) { return sc >= 1800 ? 'A' : sc >= 1300 ? 'B' : sc >= 900 ? 'C' : sc >= 600 ? 'D' : 'E'; }
  function duration(turns) { const y = Math.floor(turns / 4), m = (turns % 4) * 3; return [y ? `${y} an${y > 1 ? 's' : ''}` : '', m ? `${m} mois` : ''].filter(Boolean).join(' et ') || 'quelques semaines'; }
  // le jugement de l'histoire : le pays cinq ans après, et les réformes vues avec le recul
  function historyBlock() {
    if (!ui.verdict || ui.verdict.turn !== S.turn || ui.verdict.seed !== S.seed) { try { ui.verdict = { turn: S.turn, seed: S.seed, v: M.historyVerdict(S) }; } catch (e) { return ''; } }
    const v = ui.verdict.v, a = v.now, z = v.later;
    const row = (lab, x, y, f, good) => `<li><span>${lab}</span><b>${f(x)} → <span class="${(y - x) * good > 0.05 ? 'good' : (y - x) * good < -0.05 ? 'bad' : ''}">${f(y)}</span></b></li>`;
    const p1 = x => nf1.format(x) + ' %', p0 = x => nf0.format(x) + ' %';
    const ref = r => `<li><span><b>${esc(r.name)}</b> ${esc(M.fmtPol(r.pid, r.from))} → ${esc(M.fmtPol(r.pid, r.to))}</span></li>`;
    return `<div class="np-history"><h4>Le jugement de l’histoire</h4><p class="np-verdict">${esc(v.text)}</p>
      <div class="np-cols two"><div class="np-col"><h5>Le pays ${nf0.format(v.years)} ans après votre départ</h5><p class="small">Si vos successeurs ne changent rien.</p>
        <ul class="clean np-list">${row('Croissance', a.growth, z.growth, p1, 1)}${row('Chômage', a.unemp, z.unemp, p1, -1)}${row('Déficit', a.deficit, z.deficit, p1, -1)}${row('Dette', a.debt, z.debt, p0, -1)}</ul></div>
        <div class="np-col"><h5>Vos réformes, avec le recul</h5>
          ${v.brave.length ? `<p class="small">Impopulaires en leur temps, saluées depuis :</p><ul class="clean np-list">${v.brave.map(ref).join('')}</ul>` : ''}
          ${v.bill.length ? `<p class="small">Populaires, mais une lourde ardoise :</p><ul class="clean np-list">${v.bill.map(ref).join('')}</ul>` : ''}
          ${!v.brave.length && !v.bill.length ? '<p class="small">Aucune réforme ne se détache vraiment : ni coup d’audace, ni facilité coûteuse.</p>' : ''}</div></div></div>`;
  }
  function frontPage() {
    const g = S.gameOver, party = M.party(S, S.partyId);
    const h0 = S.history[0], wins = S.elections.filter(e => e.won).length;
    const years = S.turn / 4;
    if (g.reason === 'opp_ousted') { const mp = M.party(S, S.me); return `<div class="np"><div class="np-mast"><span>Édition spéciale</span><b>L’Hémicycle</b><span>${esc(M.quarterLabel(S.turn))}</span></div><h1 class="np-h">Renversé par son propre parti</h1><p class="np-sub">${esc(g.rival)} prend la tête de ${esc(mp.name)} après un congrès houleux. Vous aviez ${pct(g.share, 1)} des intentions de vote.</p><div class="sheet-actions"><button class="btn primary big" data-action="menu">Nouvelle partie</button></div></div>`; }
    const head = g.reason === 'demission' ? (g.share > 0.5 ? 'Une sortie par la grande porte' : 'Le chef du gouvernement jette l’éponge') : g.reason === 'censure' ? 'Le gouvernement renversé' : g.reason === 'primaire' ? 'Désavoué par son propre camp' : g.reason === 'renvoi' ? 'Remercié par l’Élysée' : wins > 0 ? `Fin de règne après ${wins + 1} campagnes` : 'Battu dès la première élection';
    const sub = g.reason === 'demission' ? `${g.leader && g.leader !== 'Vous' ? esc(g.leader) : 'Le chef du gouvernement'} annonce sa démission après ${duration(S.turn)}, crédité de ${pct(g.share)} dans les sondages.` : g.reason === 'censure' ? `Une motion de censure adoptée par ${g.yes} députés met fin à ${duration(S.turn)} de pouvoir.`
      : g.reason === 'primaire' ? `${esc(g.rival)} remporte la primaire et prendra la tête de ${esc(party.name)}.`
      : g.reason === 'renvoi' ? `${esc(g.by)} vous demande votre démission après ${duration(S.turn)} et nomme un nouveau chef de gouvernement.`
      : `Avec ${pct(g.share, 1)} des voix, ${esc(party.name)} cède le pouvoir après ${duration(S.turn)}.`;
    const deltas = D.INDICATORS.map(i => ({ i, d: S.ind[i.id] - h0.ind[i.id] })).sort((a, b) => b.d - a.d);
    const best = deltas.slice(0, 3), worst = deltas.slice(-3).reverse();
    const sc = M.score(S);
    const achs = Object.keys(S.achievements || {});
    const pos = M.govPosition(S);
    return `<div class="np">
      <div class="np-mast"><span>Édition spéciale</span><b>L’Hémicycle</b><span>${esc(M.quarterLabel(S.turn))}</span></div>
      <h1 class="np-h">${esc(head)}</h1>
      <p class="np-sub">${sub}</p>
      <div class="np-cols">
        <div class="np-col">
          <h4>Le bilan en chiffres</h4>
          <ul class="clean np-list">${best.map(x => `<li><span>${esc(x.i.name)}</span><b class="good">${pts(x.d)}</b></li>`).join('')}${worst.map(x => `<li><span>${esc(x.i.name)}</span><b class="${x.d < 0 ? 'bad' : 'good'}">${pts(x.d)}</b></li>`).join('')}</ul>
          <p class="small">Dette : ${pct(h0.debtRatio)} → <b>${pct(S.debt / S.gdp)}</b> du PIB. ${S.stats.billsPassed} lois adoptées, ${S.stats.billsFailed} rejetées${S.stats.forced ? `, ${S.stats.forced} passages en force` : ''}.</p>
        </div>
        <div class="np-col">
          <h4>Ce que vous laissez</h4>
          <ul class="clean np-list">${D.INDICATORS.filter(i => i.stock).map(i => { const d = S.ind[i.id] - h0.ind[i.id]; return `<li><span>${esc(i.name)}</span><b class="${toneOf(d)}">${pts(d)}</b></li>`; }).join('')}<li><span>Note souveraine</span><b>${D.RATINGS[S.macro.rating0]} → ${D.RATINGS[S.macro.rating]}</b></li></ul>
          <h4>Une ligne politique</h4>
          <p class="small">Élu sous la bannière de ${esc(party.name)} (${esc(party.spectrum.toLowerCase())}), le gouvernement a fini par mener une politique classée « ${esc(positionLabel(pos))} ». Cohérence finale : <b>${Math.round(M.coherence(S) * 100)}</b> sur 100.</p>
          <h4>Les sondages</h4>
          ${lineChart([{ values: S.history.map(x => x.pollShown ?? x.poll), color: 'var(--ink)' }], { min: 0.2, max: 0.8, ref: 0.5, ticks: [0.2, 0.5, 0.8], fmt: v => Math.round(v * 100) + '%', h: 110 })}
        </div>
        <div class="np-col">
          <h4>Ce que l’on retiendra</h4>
          ${achs.length ? `<ul class="clean np-ach">${achs.map(id => `<li>${I(M.ACH[id].icon)}<span><b>${esc(M.ACH[id].name)}</b> ${esc(M.ACH[id].desc)}</span></li>`).join('')}</ul>` : '<p class="small">Aucun haut fait notable.</p>'}
          <div class="np-grade"><span>Note des éditorialistes</span><b>${grade(sc)}</b><small>Score ${nf0.format(sc)}</small></div>
        </div>
      </div>
      ${historyBlock()}
      <div class="actions"><button class="btn primary big" data-action="new-game">Nouvelle partie</button><button class="btn" data-action="close-modal">Revoir le pays</button></div>
    </div>`;
  }

  // ------------------------------------------------------------------ vue : journal
  function viewJournal() {
    const ml = S.memoLog || [];
    return `<div class="page">${ml.length ? `<section class="panel"><div class="panel-head"><h3>Notes de cabinet</h3><span class="small muted">Les ${ml.length} dernières notes reçues de vos ministres</span></div>
      <div class="memo-list">${ml.map(m => `<button class="memo-li" data-action="open-memo" data-id="${m.n}"><i class="${esc(m.level)}"></i><b>${esc(m.subject)}</b><small>${esc(M.quarterLabel(m.turn))}</small></button>`).join('')}</div></section>` : ''}<section class="panel"><div class="panel-head"><h3>Journal du gouvernement</h3></div>
      <div class="log">${S.log.map(l => `<div class="log-item ${l.type}"><span class="num small muted">${esc(M.quarterLabel(l.turn))}</span><span class="dot"></span><span>${esc(l.text)}</span></div>`).join('')}</div>
    </section></div>`;
  }

  // ------------------------------------------------------------------ modales (événements)
  function modal() {
    const m = ui.modals[0];
    if (!m && S) {
      if (S.coalitionOffers) return wrapModal(coalitionModal(), 'wide');
      if (S.budgetLaw) return wrapModal(budgetLawModal(), 'wide');
      if (S.ssLaw) return wrapModal(ssLawModal());
      if (S.euCouncil) return wrapModal(euModal(), 'wide');
      if (S.debate) return wrapModal(debateModal(), 'debate');
      if (S.oppBill) return wrapModal(oppBillModal());
      if (S.dilemma) return dilemmaModal();
    }
    if (!m) return '';
    if (m.type === 'oppReport') return wrapModal(oppReportModal(m.report));
    if (m.type === 'oppElection') return wrapModal(oppElectionModal(m.result), 'wide');
    if (m.type === 'gameover') return `<div class="modal-bg"><div class="paper" role="dialog" aria-modal="true">${frontPage()}</div></div>`;
    if (m.type === 'debateResult') return wrapModal(debateResultModal(m.result), 'debate');
    if (m.type === 'primary') return wrapModal(primaryModal(m.result));
    if (m.type === 'natVote') return wrapModal(natVoteModal(m.result));
    if (m.type === 'legVote') return wrapModal(legVoteModal(m.result), 'wide');
    if (m.type === 'euVote') return `<div class="modal-bg seance-bg"><div class="modal seance-m" role="dialog" aria-modal="true">${euVoteModal(m.result)}</div></div>`;
    if (m.type === 'seance') return `<div class="modal-bg seance-bg"><div class="modal seance-m" role="dialog" aria-modal="true">${seanceModal(m)}</div></div>`;
    if (m.type === 'memo') return `<div class="modal-bg memo-bg"><div class="memo-sheet" role="dialog" aria-modal="true" aria-labelledby="memo-t">${memoModal(m.memo, m.archive)}</div></div>`;
    let inner = '';
    if (m.type === 'report') return `<div class="modal-bg"><div class="modal rp-m" role="dialog" aria-modal="true">${reportModal(m.report)}</div></div>`;
    if (m.type === 'election') inner = electionModal(m.result);
    if (m.type === 'epElection') inner = epElectionModal(m.result);
    if (m.type === 'locElection') inner = locElectionModal(m.result);
    if (m.type === 'promises') inner = promisesModal();
    if (m.type === 'gameover') inner = gameOverModal();
    if (m.type === 'menu') inner = menuModal();
    return `<div class="modal-bg"><div class="modal" role="dialog" aria-modal="true">${inner}</div></div>`;
  }
  function dilemmaModal() {
    const d = M.DIL[S.dilemma];
    return `<div class="modal-bg"><div class="modal dilemma" role="dialog" aria-modal="true" aria-labelledby="dl-t">
      <div class="paper-top"><span class="kicker">Arbitrage · ${esc(M.quarterLabel(S.turn))}</span><span class="stamp">Urgent</span></div>
      <h2 id="dl-t">${esc(d.title)}</h2><p class="lead">${esc(d.text)}</p>
      <div class="options">${d.options.map((o, i) => {
        const blocked = o.fx.capital && S.capital + o.fx.capital < 0;
        return `<button class="option" data-action="dilemma" data-i="${i}" ${blocked ? 'disabled' : ''}><span class="opt-n">${String.fromCharCode(65 + i)}</span><span><b>${esc(o.label)}</b><span>${esc(o.hint)}${blocked ? ' · capital insuffisant' : ''}</span></span></button>`;
      }).join('')}</div></div></div>`;
  }
  function reportDetail(r) {
    const hh = S.history, h0 = hh[hh.length - 2], h1 = hh[hh.length - 1];
    const figAll = M.figures(S);
    const moves = h0 && h0.fg ? figAll.filter(f => h0.fg[f.id] != null).map(f => ({ f, d: f.value - h0.fg[f.id], rel: Math.abs(f.value - h0.fg[f.id]) / Math.max(Math.abs(h0.fg[f.id]), 1) })).filter(x => Math.abs(x.d) >= Math.pow(10, -(x.f.dec || 0)) && x.f.good).sort((a, b) => b.rel - a.rel).slice(0, 6) : [];
    return `<div class="paper-top"><span class="kicker">Bilan du trimestre · ${esc(r.label)}</span></div>
      <div class="report-hero"><span class="pop-big ${(S.pollShown ?? S.poll) >= 0.5 ? 'good' : 'bad'}">${nf1.format((S.pollShown ?? S.poll) * 100)}<small>%</small></span><span class="pop-delta ${toneOf(r.deltaPoll)}">${r.deltaPoll >= 0 ? I('arrowUp') : I('arrowDown')}${nf1.format(Math.abs(r.deltaPoll * 100))} pt</span><span class="small muted">dans les sondages</span></div>
      ${r.votes.length ? `<div><div class="label">Votes au Parlement</div><ul class="clean report-list">${r.votes.map(voteLine).join('')}</ul></div>` : ''}${r.votes.some(v => v.navette) ? `<p class="small muted">${I('info')} Navette : ouvrez la fiche du texte pour choisir entre le compromis du Sénat et le dernier mot de l’Assemblée.</p>` : ''}${r.senate ? `<p class="small">${I('parliament')} Sénatoriales : votre parti passe de ${r.senate.before} à ${r.senate.after} sénateurs.</p>` : ''}
      <div class="conj">${M.conjoncture(S).map(t => `<p>${esc(t)}</p>`).join('')}${r.ministers ? `<p>Feuilles de route : ${r.ministers.filter(m => m.met === m.of).length} ministre${r.ministers.filter(m => m.met === m.of).length > 1 ? 's' : ''} sur ${r.ministers.length} ${r.ministers.filter(m => m.met === m.of).length > 1 ? 'ont' : 'a'} tenu tous leurs objectifs.</p>` : ''}</div>
      ${moves.length ? `<div><div class="label">Ce qui a le plus bougé</div><div class="move-grid">${moves.map(x => `<span class="move fm ${figTone(x.f, x.d)}"><span>${esc(x.f.label)}</span><b>${figDeltaFmt(x.f, x.d)}</b></span>`).join('')}</div></div>` : ''}
      ${false ? `<div><div class="label">Ce qui a bougé</div><div class="move-grid">${[].map(([k, v]) => `<span class="move ${toneOf(v)}">${I(k)}<span>${esc(M.IND[k].name)}</span><b>${pts(v)}</b></span>`).join('')}</div></div>` : ''}
      ${r.newSituations.length ? `<div class="sits">${r.newSituations.map(id => `<div class="sit ${M.SIT[id].bad ? 'bad' : 'good'}"><b>${esc(M.SIT[id].name)}</b><span class="small">${esc(M.SIT[id].text)}</span></div>`).join('')}</div>` : ''}
      ${r.resignations && r.resignations.length ? `<div><div class="label">Démissions</div><ul class="clean report-list">${r.resignations.map(x => `<li><span class="pill bad">Démission</span> ${esc(x.name)}, remplacé par ${esc(x.by)}</li>`).join('')}</ul></div>` : ''}
      ${r.split ? `<div class="sit bad"><b>Scission</b><span class="small">${r.split.n} députés quittent votre parti pour ${esc(r.split.to)}. Votre ligne paraît trahie.</span></div>` : ''}
      ${r.coalitionBreak ? `<div class="sit bad"><b>Rupture de coalition</b><span class="small">${esc(r.coalitionBreak)} quitte la majorité. Vous gouvernez désormais en minorité.</span></div>` : ''}
      ${r.attack ? `<div class="attack"><span class="avatar xs" style="background:${M.party(S, r.attack.party).color}">${esc(r.attack.leader.split(' ').map(x => x[0]).join(''))}</span><span><b>${esc(r.attack.leader)}</b>, chef de l’opposition : « ${esc(r.attack.text)} »</span></div>` : ''}
      ${r.headlines ? `<div><div class="label">À la une</div><div class="unes">${r.headlines.map(hl => `<div class="une t${hl.tone}"><small>${esc(M.MED[hl.media].name)}</small><b>${esc(hl.text)}</b></div>`).join('')}</div></div>` : ''}
      ${r.referendum ? `<div class="sit ${r.referendum.won ? 'good' : 'bad'}"><b>Référendum : le ${r.referendum.won ? 'oui' : 'non'} l’emporte (${pct(r.referendum.won ? r.referendum.yes : 1 - r.referendum.yes, 1)})</b><span class="small">${esc(r.referendum.name)} · participation ${pct(r.referendum.turnout)}. ${r.referendum.won ? 'La réforme est adoptée.' : 'Un revers personnel qui affaiblit votre autorité.'}</span></div>` : ''}
      ${r.demo ? `<div class="demo-line">${I('natalite')}<span>Bilan démographique de l’année : <b>${nf0.format(r.demo.births * 1000)} 000</b> naissances, ${r.demo.tfr.toLocaleString('fr-FR')} enfant${r.demo.tfr >= 2 ? 's' : ''} par femme, solde migratoire ${sign(r.demo.mig * 1000, x => nf0.format(x))} 000 (${nf0.format((r.demo.gross || 0) * 1000)} 000 arrivées), population ${r.demo.pop.toLocaleString('fr-FR')} M.</span></div>` : ''}
      ${(r.events || []).map(ev => `<div class="sit ${ev.good || /^(firm_good|champ_win|champ_ok|trade_end|deal_ok|actor_(accord_social|pacte_investissement|elus_allies))$/.test(ev.kind) ? 'good' : /^(firm_info|gp_prop|nb_)/.test(ev.kind) ? 'neutral' : 'bad'}"><b>${esc(ev.title)}</b><span class="small">${esc(ev.text)}${ev.cost > 0.5 ? ` Coût : ${md(ev.cost)}.` : ''}</span>${ev.figs && ev.figs.length ? `<span class="ev-figs">${ev.figs.map(f => `<span class="${f.delta * f.good > 0 ? 'good' : 'bad'}">${esc(f.label)} ${figDeltaFmt(f, f.delta)}</span>`).join('')}</span>` : ''}</div>`).join('')}
      ${r.shock ? `<div class="sit ${r.shock === 'boom' ? 'good' : 'bad'}"><b>${r.shock === 'recession' ? 'Récession mondiale' : r.shock === 'boom' ? 'Reprise mondiale' : r.shock === 'immobilier' ? 'Krach immobilier' : 'Choc énergétique'}</b><span class="small">${r.shock === 'recession' ? 'La demande étrangère s’effondre : relancer maintenant est efficace, mais coûte cher.' : r.shock === 'boom' ? 'Le vent porte l’économie : c’est le moment de réduire les déficits.' : 'Les prix de l’énergie s’envolent : l’inflation va grimper pendant plusieurs trimestres.'}</span></div>` : ''}
      ${r.rating ? `<div class="sit ${r.rating.to > r.rating.from ? 'bad' : 'good'}"><b>Note souveraine : ${D.RATINGS[r.rating.from]} → ${D.RATINGS[r.rating.to]}</b><span class="small">${r.rating.to > r.rating.from ? 'Les agences s’inquiètent : vos emprunts vont coûter plus cher.' : 'Les agences saluent vos efforts : vos emprunts coûteront moins cher.'}</span></div>` : ''}
      ${r.budgetLaw ? `<div class="sit"><b>La loi de finances arrive</b><span class="small">Préparez le budget de l’an prochain : ministère par ministère, coupes ou hausses, puis vote au Parlement.</span></div>` : ''}
      ${r.campaignStart ? `<div class="sit good"><b>La campagne est ouverte</b><span class="small">Deux trimestres pour convaincre : meetings, thèmes, régions. Un débat télévisé vous attend.</span></div>` : ''}
      ${r.censure ? `<p class="small"><b>Motion de censure</b> : ${r.censure.yes} voix pour, ${M.MAJORITY} requises. ${r.censure.passed ? 'Adoptée.' : 'Rejetée, la majorité se ressoude.'}</p>` : ''}
      <div class="actions"><span class="pill cap">${I('capital')} +${nf0.format(r.capitalGain || 0)} capital</span><span class="tool-spacer"></span><button class="btn primary big" data-action="close-modal">Continuer</button></div>`;
  }
  // ------------------------------------------------------------------ notes de cabinet : une feuille à en-tête, comme celles qui arrivent sur le bureau
  const STATE_NAME = { france: 'République française', allemagne: 'République fédérale d’Allemagne', italie: 'République italienne', espagne: 'Royaume d’Espagne' };
  function memoModal(m, archive) {
    const min = (S.cabinet || {})[m.from], MIN = D.MINISTRIES.find(x => x.id === m.from) || { name: '' };
    const lvl = { urgent: 'Urgent', confidentiel: 'Confidentiel', info: 'Pour information' }[m.level] || 'Note';
    const ref = `N° ${M.quarterLabel(m.turn).split(' ')[1]}-${String(m.n || 1).padStart(3, '0')} / ${esc((m.office || '').split(/[\s’']+/).filter(w => w.length > 2 && !/^(des|les|aux|sur|pour|une)$/i.test(w)).map(w => w[0].toUpperCase()).join(''))}`;
    return `<div class="memo-band c-${esc(m.from)}"></div>
      <header class="memo-head">
        <div class="memo-state"><b>${esc(STATE_NAME[S.country] || M.countryName(S))}</b><span>Ministère · ${esc(MIN.name)}</span><span>${esc(m.office || '')}</span></div>
        <div class="memo-meta"><span class="memo-stamp ${esc(m.level)}">${lvl}</span><span>${esc(M.inst().capital)}, ${esc(M.quarterLabel(m.turn))}</span><span class="memo-ref">${ref}</span></div>
      </header>
      <div class="memo-to">Note à l’attention du <b>${esc(M.inst().chef)}</b></div>
      <h2 class="memo-subj" id="memo-t"><span>Objet :</span> ${esc(m.subject)}</h2>
      <div class="memo-body">${(m.lines || []).map(l => `<p>${esc(l)}</p>`).join('')}</div>
      ${m.figs && m.figs.length ? `<div class="memo-figs">${m.figs.map(([k, v, t]) => `<div class="${esc(t || '')}"><span>${esc(k)}</span><b>${esc(v)}</b></div>`).join('')}</div>` : ''}
      ${m.recs && m.recs.length ? `<div class="memo-recs"><div class="memo-h">Options proposées</div><ol>${m.recs.map(r => `<li><button data-action="memo-go" data-a="${esc(r.action)}" data-id="${esc(r.id)}"><span><b>${esc(r.label)}</b>${r.why ? `<small>${esc(r.why)}</small>` : ''}</span><span class="memo-go" aria-hidden="true">→</span></button></li>`).join('')}</ol></div>` : ''}
      <footer class="memo-foot"><div class="memo-sign"><i>${esc(min ? min.name : 'Le directeur de cabinet')}</i><small>${min ? 'Ministre · ' + esc(MIN.name) : esc(m.office || '')}</small></div>
        <button class="btn primary" data-action="close-modal">${archive ? 'Refermer' : 'Pris connaissance'}</button></footer>`;
  }
  // ------------------------------------------------------------------ bilan du trimestre : l'essentiel d'abord, le détail sur demande
  function reportModal(r) {
    const sh = S.pollShown ?? S.poll, hh = S.history, h0 = hh[hh.length - 2];
    const figs = M.figures(S), pick = id => figs.find(f => f.id === id);
    const keys = ['croissance', 'chomage', 'deficit', 'inflation'].map(pick).filter(Boolean);
    const spk = hh.slice(-9).map(x => x.pollShown ?? x.poll);
    // les faits marquants : au plus trois, les plus lourds d'abord
    const facts = [];
    if (r.coalitionBreak) facts.push({ tone: 'bad', ic: 'split', t: 'Rupture de coalition', d: `${r.coalitionBreak} quitte la majorité.` });
    if (r.split) facts.push({ tone: 'bad', ic: 'split', t: 'Scission', d: `${r.split.n} députés quittent votre parti.` });
    if (r.rating) facts.push({ tone: r.rating.to > r.rating.from ? 'bad' : 'good', ic: 'dette', t: `Note souveraine : ${D.RATINGS[r.rating.from]} → ${D.RATINGS[r.rating.to]}`, d: r.rating.to > r.rating.from ? 'Vos emprunts vont coûter plus cher.' : 'Vos emprunts coûteront moins cher.' });
    if (r.censure) facts.push({ tone: r.censure.passed ? 'bad' : 'good', ic: 'parliament', t: 'Motion de censure ' + (r.censure.passed ? 'adoptée' : 'rejetée'), d: `${r.censure.yes} voix, ${M.MAJORITY} requises.` });
    if (r.referendum) facts.push({ tone: r.referendum.won ? 'good' : 'bad', ic: 'participation', t: `Référendum : le ${r.referendum.won ? 'oui' : 'non'} l’emporte`, d: r.referendum.name });
    const evs = (r.events || []).map(ev => ({ ev, bad: !(ev.good || /^(firm_good|champ_win|champ_ok|trade_end|deal_ok|energy_build|build)/.test(ev.kind)), w: (ev.cost || 0) + (/^(big_|trade_war|edp|trend)/.test(ev.kind) ? 5 : 0) + (ev.good ? 1 : 2) })).sort((a, b) => b.w - a.w);
    evs.forEach(x => facts.push({ tone: x.bad ? 'bad' : 'good', ic: /trade/.test(x.ev.kind) ? 'globe' : /trend/.test(x.ev.kind) ? 'globe' : /energy|build/.test(x.ev.kind) ? 'energie' : x.bad ? 'alert' : 'star', t: x.ev.title, d: x.ev.text }));
    (r.newSituations || []).forEach(id => facts.push({ tone: M.SIT[id].bad ? 'bad' : 'good', ic: M.SIT[id].bad ? 'alert' : 'star', t: M.SIT[id].name, d: M.SIT[id].text }));
    const top = facts.slice(0, 3), more = facts.length - top.length;
    const hl = r.headlines && r.headlines[0];
    const passed = (r.votes || []).filter(v => v.passed).length, failed = (r.votes || []).length - passed;
    return `<div class="rp">
      <div class="rp-top"><span class="kicker">Bilan du trimestre</span><span class="rp-date">${esc(r.label)}</span></div>
      <div class="rp-hero"><div><small>Intentions de vote</small><b class="${sh >= 0.5 ? 'good' : 'bad'}">${nf1.format(sh * 100)}<em>%</em></b><span class="${toneOf(r.deltaPoll)}">${r.deltaPoll >= 0 ? '▲' : '▼'} ${nf1.format(Math.abs(r.deltaPoll * 100))} pt ce trimestre</span></div>${spk.length > 2 ? spark(spk, r.deltaPoll >= 0 ? 'up' : 'down') : ''}</div>
      <div class="rp-keys">${keys.map(f => { const d = h0 && h0.fg && h0.fg[f.id] != null ? f.value - h0.fg[f.id] : null; return `<button class="rp-k" data-action="open-fig" data-id="${f.id}"><small>${esc(f.label)}</small><b>${figFmt(f, f.value)}</b><em class="${figTone(f, d)}">${d == null || Math.abs(d) < Math.pow(10, -(f.dec || 0)) / 2 ? 'stable' : figDeltaFmt(f, d)}</em></button>`; }).join('')}</div>
      ${top.length ? `<div class="rp-facts">${top.map(x => `<div class="rp-f ${x.tone}"><span class="ic">${I(x.ic)}</span><div><b>${esc(x.t)}</b><small>${esc(x.d)}</small></div></div>`).join('')}</div>` : '<p class="rp-calm">Un trimestre calme.</p>'}
      ${hl ? `<div class="rp-une"><small>${esc(M.MED[hl.media].name)}</small><b>« ${esc(hl.text)} »</b></div>` : ''}
      <details class="rp-more"><summary>Tout le détail${(r.votes || []).length ? ` · ${passed} texte${passed > 1 ? 's' : ''} adopté${passed > 1 ? 's' : ''}${failed ? `, ${failed} rejeté${failed > 1 ? 's' : ''}` : ''}` : ''}${more > 0 ? ` · ${more} autre${more > 1 ? 's' : ''} fait${more > 1 ? 's' : ''}` : ''}</summary><div class="rp-detail">${reportDetail(r).replace(/<div class="actions">[\s\S]*$/, '')}</div></details>
      <div class="rp-foot"><span class="pill cap">${I('capital')} +${nf0.format(r.capitalGain || 0)} capital</span><button class="btn primary big" data-action="close-modal">Continuer</button></div>
    </div>`;
  }
  // ------------------------------------------------------------------ soirées électorales animées
  // chaque parti arrive l'un après l'autre : son score d'avant en filigrane, le nouveau qui se remplit, l'écart
  function seatBars(rows, opt) {
    const max = opt.max, maj = opt.majority;
    return `<div class="eb-rows" style="--n:${rows.length}">${rows.map((r, i) => { const d = r.after - (r.before ?? r.after);
      return `<div class="eb-row ${r.me ? 'me' : ''} ${r.coal ? 'coal' : ''}" style="--i:${i};--pc:${r.color}">
        <span class="eb-name"><i></i><b>${esc(r.name)}</b>${r.tag ? `<small>${esc(r.tag)}</small>` : ''}</span>
        <span class="eb-track">${r.before != null ? `<span class="eb-ghost" style="width:${(r.before / max * 100).toFixed(1)}%"></span>` : ''}<span class="eb-bar" style="--w:${(r.after / max * 100).toFixed(1)}%"></span>${maj ? `<span class="eb-maj" style="left:${(maj / max * 100).toFixed(1)}%"></span>` : ''}</span>
        <span class="eb-num"><b>${opt.fmt(r.after)}</b>${r.before != null && Math.abs(d) > 1e-9 ? `<em class="${d > 0 ? 'up' : 'down'}">${d > 0 ? '+' : '−'}${opt.fmt(Math.abs(d))}</em>` : r.before != null ? '<em>=</em>' : ''}</span></div>`; }).join('')}</div>`;
  }
  function hemiAnim(rows, total) {
    const n = Math.min(total, 300), dots = []; let k = 0;
    const R = [62, 74, 86, 98, 110], per = R.map(r => Math.round(n * r / R.reduce((a, b) => a + b, 0)));
    per[per.length - 1] += n - per.reduce((a, b) => a + b, 0);
    const pts = []; R.forEach((r, j) => { for (let q = 0; q < per[j]; q++) { const a = Math.PI - Math.PI * (q + 0.5) / per[j]; pts.push([a, 120 + r * Math.cos(a), 118 - r * Math.sin(a)]); } });
    pts.sort((a, b) => b[0] - a[0]);
    const scale = n / total; let acc = 0;
    rows.forEach(r => { const m = Math.round((acc + r.after) * scale) - Math.round(acc * scale); for (let q = 0; q < m && k < pts.length; q++, k++) dots.push(`<circle cx="${pts[k][1].toFixed(1)}" cy="${pts[k][2].toFixed(1)}" r="3.6" fill="${r.color}" style="--d:${(k / pts.length * 1.6).toFixed(2)}s"/>`); acc += r.after; });
    return `<svg class="eb-hemi" viewBox="0 0 240 124" aria-hidden="true">${dots.join('')}</svg>`;
  }
  function electionModal(res) {
    const order = M.activeParties(S).map(p => p.id).sort((a, b) => M.party(S, a).pos - M.party(S, b).pos);
    const total = Object.values(res.seats || {}).reduce((a, b) => a + b, 0) || M.SEATS;
    const rows = order.filter(id => (res.seats || {})[id] || (res.seatsBefore || {})[id]).map(id => ({ name: M.party(S, id).short, color: M.party(S, id).color, after: (res.seats || {})[id] || 0, before: res.seatsBefore ? res.seatsBefore[id] || 0 : null, me: id === S.partyId, tag: id === S.partyId ? 'vous' : '' }));
    const ds = res.shareBefore != null ? res.share - res.shareBefore : null;
    const flips = res.byRegionBefore ? D.REGIONS.map((rg, k) => ({ rg, k, b: res.byRegionBefore[k], a: res.byRegion[k] })).filter(x => (x.b >= 0.5) !== (x.a >= 0.5)) : [];
    return `<div class="paper-top"><span class="kicker">Soirée électorale · ${esc(M.inst().low)} · ${esc(M.quarterLabel(res.turn - 1))}</span></div>
      <div class="eb-head"><div class="result-big ${res.won ? 'good' : 'bad'} eb-count">${nf1.format(res.share * 100)}&#8239;%</div>
        <div><h2>${res.won ? (res.snap ? 'Coup de poker réussi : la dissolution vous donne un nouveau mandat.' : 'Vous êtes reconduit pour un nouveau mandat.') : (res.snap ? 'La dissolution tourne au désastre.' : 'Les électeurs vous ont congédié.')}</h2>
        <p class="small">${ds != null ? `<b class="${ds >= 0 ? 'good' : 'bad'}">${ds >= 0 ? '+' : '−'}${nf1.format(Math.abs(ds) * 100)} pt</b> par rapport à la dernière élection · ` : ''}participation ${pct(res.turnout)}</p></div></div>
      ${res.seats ? `<div class="eb-wrap">${hemiAnim(rows, total)}<div>${seatBars(rows, { max: Math.max(M.MAJORITY * 1.12, ...rows.map(r => Math.max(r.after, r.before || 0)) ) * 1.04, majority: M.MAJORITY, fmt: v => nf0.format(v) })}<p class="small muted eb-legend"><i class="g"></i>avant · <i class="b"></i>après · trait : majorité absolue (${M.MAJORITY} sièges)</p></div></div>` : ''}
      ${res.byRegion ? `<div class="eb-regions"><div class="label">Région par région</div><div class="eb-reg">${D.REGIONS.map((rg, k) => { const a = res.byRegion[k], b = res.byRegionBefore ? res.byRegionBefore[k] : null, flip = b != null && (b >= 0.5) !== (a >= 0.5); return `<span class="${flip ? 'flip' : ''}" style="--i:${k}"><i style="background:${supportColor(a)}"></i>${esc(rg.short || rg.name)} <b class="num">${pct(a)}</b>${b != null ? `<em class="${a >= b ? 'up' : 'down'}">${a >= b ? '+' : '−'}${nf0.format(Math.abs(a - b) * 100)}</em>` : ''}${flip ? `<strong>${a >= 0.5 ? 'gagnée' : 'perdue'}</strong>` : ''}</span>`; }).join('')}</div>${flips.length ? `<p class="small">${flips.length} région${flips.length > 1 ? 's' : ''} ${flips.length > 1 ? 'ont' : 'a'} basculé.</p>` : ''}</div>` : ''}
      ${res.promises.length ? `<div><div class="label">Bilan des promesses</div><ul class="clean report-list">${res.promises.map(p => `<li><span class="pill ${p.kept ? 'good' : 'bad'}">${p.kept ? 'Tenue' : 'Rompue'}</span> ${esc(p.name)}</li>`).join('')}</ul></div>` : ''}
      ${res.dessein ? `<p class="small"><span class="pill ${res.dessein.ok ? 'good' : 'bad'}">${res.dessein.ok ? 'Étape franchie' : 'Étape manquée'}</span> Grand dessein « ${esc(res.dessein.name)} ».</p>` : ''}
      <div class="actions"><button class="btn primary big" data-action="close-modal">${res.won ? 'Préparer le mandat suivant' : 'Voir le bilan'}</button></div>`;
  }
  function epElectionModal(r) {
    const order = ['gue', 'verts', 'sd', 'renew', 'ppe', 'cre', 'pfe', 'ni'];
    const rows = order.map(id => ({ name: M.EPG[id].short, color: M.EPG[id].color, after: r.after[id], before: r.before[id], me: id === r.my, coal: r.coal.includes(id), tag: id === r.my ? 'votre famille' : r.coal.includes(id) ? 'majorité' : '' }));
    const d = r.after[r.my] - r.before[r.my];
    return `<div class="paper-top"><span class="kicker">Soirée électorale · Parlement européen</span></div>
      <div class="eb-head"><div class="result-big ${d >= 0 ? 'good' : 'bad'} eb-count">${d >= 0 ? '+' : '−'}${Math.abs(d)}</div><div><h2>${esc(M.EPG[r.lead].name)} arrive en tête.</h2><p class="small">Votre famille politique (${esc(M.EPG[r.my].short)}) ${d >= 0 ? 'gagne' : 'perd'} ${Math.abs(d)} siège${Math.abs(d) > 1 ? 's' : ''}. La nouvelle Commission s’appuie sur ${r.coal.map(id => esc(M.EPG[id].short)).join(', ')} (${r.seatsCoal} sièges sur 720).</p></div></div>
      <div class="eb-wrap">${hemiAnim(rows, 720)}<div>${seatBars(rows, { max: Math.max(...rows.map(x => Math.max(x.after, x.before))) * 1.08, fmt: v => nf0.format(v) })}<p class="small muted eb-legend"><i class="g"></i>2024 · <i class="b"></i>cette élection</p></div></div>
      <div class="actions"><button class="btn primary big" data-action="close-modal">Continuer</button></div>`;
  }
  function locElectionModal(r) {
    const word = r.word === 'Land' ? 'Länder' : r.word === 'communauté autonome' ? 'communautés autonomes' : 'régions';
    const g = r.rows.filter(x => x.gov && !x.wasGov).length, l = r.rows.filter(x => !x.gov && x.wasGov).length;
    return `<div class="paper-top"><span class="kicker">Soirée électorale · ${r.word === 'communauté autonome' ? 'élections autonomiques' : 'élections régionales'}</span></div>
      <div class="eb-head"><div class="result-big ${g >= l ? 'good' : 'bad'} eb-count">${r.held.n}/${D.REGIONS.length}</div><div><h2>Votre camp dirige ${r.held.n} ${word} sur ${D.REGIONS.length}.</h2><p class="small">${g ? `${g} gagnée${g > 1 ? 's' : ''}` : 'aucun gain'}${l ? `, ${l} perdue${l > 1 ? 's' : ''}` : ''} · ${pct(r.held.pop)} de la population.</p></div></div>
      <div class="eb-locs">${r.rows.map((x, i) => { const pb = M.party(S, x.before), pa = M.party(S, x.after); return `<div class="eb-loc ${x.changed ? 'flip' : ''}" style="--i:${i}"><b>${esc(x.name)}</b><span class="eb-chip" style="--pc:${pb.color}">${esc(pb.short)}</span><span class="eb-arrow">${x.changed ? '→' : '='}</span><span class="eb-chip new" style="--pc:${pa.color}">${esc(pa.short)}</span><small>${esc(x.pres)}</small></div>`; }).join('')}</div>
      <div class="actions"><button class="btn primary big" data-action="close-modal">Continuer</button></div>`;
  }
  function promisesModal() {
    const sel = ui.setup.promises;
    return `<div class="paper-top"><span class="kicker">Nouveau mandat</span></div><h2>Vos engagements pour les quatre ans à venir</h2>
      <p class="small muted">Choisissez jusqu’à trois promesses. Elles motivent dès maintenant les groupes concernés, mais une promesse rompue sera sanctionnée à l’élection.</p>
      <div class="options two">${D.PROMISES.map(p => `<button class="option ${sel.includes(p.id) ? 'picked' : ''}" aria-pressed="${sel.includes(p.id)}" data-action="toggle-promise" data-id="${p.id}"><span class="opt-n">${I(sel.includes(p.id) ? 'check' : 'star')}</span><span><b>${esc(p.name)}</b><span>${esc(p.goal)}</span></span></button>`).join('')}</div>
      <div class="actions"><button class="btn primary big" data-action="confirm-promises">Engager ${sel.length} promesse${sel.length > 1 ? 's' : ''}</button></div>`;
  }
  function menuModal() {
    return `<div class="paper-top"><span class="kicker">Partie</span></div><h2>${esc(M.party(S, S.partyId).name)} · ${esc(M.DIFFICULTY[S.difficulty].label)}</h2>
      <p class="small muted">La partie est enregistrée automatiquement dans ce navigateur à chaque trimestre.</p>
      <div class="kpis"><div class="kpi"><div class="label">Score actuel</div><div class="v">${nf0.format(M.score(S))}</div></div><div class="kpi"><div class="label">Lois adoptées</div><div class="v">${S.stats.billsPassed}</div></div><div class="kpi"><div class="label">Lois rejetées</div><div class="v">${S.stats.billsFailed}</div></div></div>
      <div class="actions"><button class="btn primary" data-action="close-modal">Reprendre</button><button class="btn danger" data-action="new-game">Abandonner et recommencer</button></div>`;
  }

  // ------------------------------------------------------------------ parti sur mesure
  const CUSTOM_COLORS = ['#E07A1F', '#0E8F87', '#B7286E', '#5A3E9E', '#1F64D6', '#2A9450', '#8A6D1E', '#3A3F4B'];
  const AXES = [
    { k: 'econ', name: 'Économie', lo: 'Redistribution, État fort', hi: 'Marché, liberté d’entreprendre' },
    { k: 'social', name: 'Société', lo: 'Progressisme, libertés', hi: 'Autorité, tradition, nation' },
    { k: 'eco', name: 'Écologie', lo: 'Production d’abord', hi: 'Transition écologique' }
  ];
  function axisSliders(ideo, prefix, bounds) {
    return AXES.map(a => {
      const v = ideo[a.k];
      const lo = bounds ? Math.max(-10, Math.round((bounds[a.k] - 0.5) * 10)) : -10, hi = bounds ? Math.min(10, Math.round((bounds[a.k] + 0.5) * 10)) : 10;
      return `<div class="axis"><div class="axis-top"><b>${a.name}</b><span class="num">${v > 0 ? '+' : ''}${nf1.format(v)}</span></div>
        <input type="range" id="${prefix}-${a.k}" min="${lo}" max="${hi}" step="1" value="${Math.round(v * 10)}" data-action="${prefix}" data-axis="${a.k}">
        <div class="axis-ends"><span>${a.lo}</span><span>${a.hi}</span></div></div>`;
    }).join('');
  }
  function miniCompass(ideo, color, others) {
    const W = 200, H = 200, x = e => 100 + e * 88, y = so => 100 - so * 88;
    let g = `<rect x="8" y="8" width="184" height="184" rx="8" class="cmp-bg"/><line x1="100" x2="100" y1="8" y2="192" class="cmp-axis"/><line x1="8" x2="192" y1="100" y2="100" class="cmp-axis"/>`;
    others.forEach(p => { g += `<circle cx="${x(p.ideo.econ)}" cy="${y(p.ideo.social)}" r="6" fill="${p.color}" opacity=".55"/>`; });
    g += `<circle cx="${x(ideo.econ)}" cy="${y(ideo.social)}" r="10" fill="${color}" stroke="#fff" stroke-width="3"/>`;
    return `<svg class="mini-cmp" viewBox="0 0 ${W} ${H}" role="img" aria-label="Position sur l’échiquier">${g}</svg>`;
  }
  function customEditor() {
    const c = ui.setup.custom;
    const pv = M.customPreview(c);
    const goods = Object.values(M.TRAITS).filter(t => t.good), bads = Object.values(M.TRAITS).filter(t => !t.good);
    const nG = c.traits.filter(t => M.TRAITS[t].good).length, nB = c.traits.length - nG;
    const trait = t => `<button class="trait-pick ${t.good ? 'good' : 'bad'} ${c.traits.includes(t.id) ? 'on' : ''}" data-action="custom-trait" data-id="${t.id}">${I(t.good ? 'check' : 'alert')}<span><b>${esc(t.label)}</b><small>${esc(t.text)}</small></span></button>`;
    return `<div class="custom-ed" style="--pc:${c.color}">
      <div class="ce-id">
        <label class="ce-field"><span>Nom du parti</span><input id="c-name" type="text" maxlength="40" value="${esc(c.name)}" data-action="custom-name"></label>
        <label class="ce-field short"><span>Nom court</span><input id="c-short" type="text" maxlength="14" value="${esc(c.short)}" placeholder="${esc(c.name.split(' ').slice(-1)[0])}" data-action="custom-short"></label>
        <div class="ce-field"><span>Couleur</span><div class="swatches">${CUSTOM_COLORS.map(col => `<button class="swatch ${c.color === col ? 'on' : ''}" style="background:${col}" data-action="custom-color" data-id="${col}" aria-label="Couleur ${col}"></button>`).join('')}</div></div>
      </div>
      <div class="ce-main">
        <div class="ce-axes">${axisSliders(c.ideo, 'cideo')}</div>
        <div class="ce-prev">${miniCompass(c.ideo, c.color, D.PARTIES)}<b class="ce-spec">${esc(pv.spectrum)}</b>
          <div class="small">Vos marqueurs : ${Object.entries(pv.doctrine).map(([k, v]) => `<span class="mk-chip">${I(k)}${esc(M.POL[k].name)} → ${esc(M.fmtPol(k, v))}</span>`).join('') || '<span class="muted">aucun, ligne très centrale</span>'}</div></div>
      </div>
      <div class="ce-traits"><div class="ce-tr-col"><h4>Atouts <span class="${nG === 2 ? 'good' : 'warn'}">${nG}/2</span></h4>${goods.map(trait).join('')}</div>
        <div class="ce-tr-col"><h4>Handicaps <span class="${nB === 2 ? 'good' : 'warn'}">${nB}/2</span></h4>${bads.map(trait).join('')}</div></div>
      <p class="small start-hint">Le parti existant le plus proche de votre ligne disparaît : vous occupez sa place sur l’échiquier.</p>
    </div>`;
  }
  function congressSheet() {
    const cur = M.party(S, S.partyId).ideo;
    const ideo = ui.congress || { ...cur };
    const pv = M.congressPreview(S, ideo);
    const done = S.congressTerm === S.term;
    return `<div class="sheet-head"><span class="sheet-icon" style="--zc:${M.party(S, S.partyId).color}">${I('compass')}</span><div><div class="label">Congrès du parti</div><h2>Redéfinir la ligne</h2>
      <p class="small muted">Déplacez la ligne officielle de ${esc(M.party(S, S.partyId).name)} (au plus 0,5 par axe). Vos marqueurs sont recalculés. Un virage brutal fâche les militants et renforce votre rival.</p></div></div>
      <div class="ce-main"><div class="ce-axes">${axisSliders(ideo, 'cong', cur)}</div>
        <div class="ce-prev">${miniCompass(ideo, M.party(S, S.partyId).color, M.activeParties(S).filter(p => p.id !== S.partyId))}<b class="ce-spec">${esc(pv.spectrum)}</b></div></div>
      <div class="facts"><div><span class="label">Cohérence actuelle</span><b>${Math.round(M.coherence(S) * 100)}</b></div><div><span class="label">Après le congrès</span><b class="${pv.coherence >= M.coherence(S) ? 'good' : 'bad'}">${Math.round(pv.coherence * 100)}</b></div>
        <div><span class="label">Discipline</span><b class="bad">${pts(-(0.05 + 0.12 * pv.shift))}</b><small>pts</small></div></div>
      <div><div class="label">Nouveaux marqueurs</div><div class="chips">${Object.entries(pv.doctrine).map(([k, v]) => `<span class="mk-chip">${I(k)}${esc(M.POL[k].name)} → ${esc(M.fmtPol(k, v))}</span>`).join('')}</div></div>
      <div class="sheet-actions"><button class="btn primary big" data-action="congress-go" ${done || S.capital < M.CONGRESS_COST ? 'disabled' : ''}>${I('compass')} Tenir le congrès <span class="cost">${I('capital')}${M.CONGRESS_COST}</span></button>${done ? '<span class="small muted">Déjà tenu pendant ce mandat.</span>' : ''}</div>`;
  }

  // ------------------------------------------------------------------ écran d’accueil
  function startScreen() {
    const st = ui.setup;
    const saved = loadSave();
    const deco = D.POLICIES.slice(0, 28).map((p, i) => `<span class="deco-tk" style="--i:${i}">${I(p.id)}</span>`).join('');
    return `<div class="start"><div class="start-deco" aria-hidden="true">${deco}</div><div class="wrap gutter">
      <div><div class="label">Simulation politique</div><h1>Mandat</h1></div>
      <p class="lede">Prenez la tête du gouvernement de la France, de l’Allemagne, de l’Italie ou de l’Espagne. <b>Chaque loi doit passer le Parlement, chaque euro se finance, et chaque électeur appartient à plusieurs groupes à la fois.</b> Tenez vos promesses, gardez votre majorité, et soyez réélu.</p>
      <div><h3>Votre rôle</h3><div class="choice-grid">
        <button class="choice" aria-pressed="${(st.mode || 'gov') === 'gov'}" data-action="setup-mode" data-id="gov"><b>Gouverner</b><small>Vous dirigez le gouvernement : lois, budget, crises, élection.</small></button>
        <button class="choice" aria-pressed="${st.mode === 'opp'}" data-action="setup-mode" data-id="opp"><b>Mener l’opposition</b><small>Un gouvernement piloté par l’ordinateur. Attaquez-le, proposez vos lois, gagnez l’élection pour prendre le pouvoir.</small></button></div></div>
      <div><h3>Votre ligne politique</h3>
        <div class="spectrum">${[...D.PARTIES].sort((a, b) => a.pos - b.pos).map(p => `<button class="spec-seg ${st.partyId === p.id ? 'on' : ''}" data-action="setup-party" data-id="${p.id}" style="--pc:${p.color}"><span>${esc(p.spectrum)}</span></button>`).join('')}<button class="spec-seg custom ${st.partyId === 'joueur' ? 'on' : ''}" data-action="setup-party" data-id="joueur" style="--pc:${st.custom.color}"><span>${I('plus')} Sur mesure</span></button></div>
        ${st.partyId === 'joueur' ? customEditor() : (() => { const p = M.PARTY[st.partyId]; return `<div class="party-card" style="--pc:${p.color}"><div><b>${esc(p.name)}</b><p>${esc(p.pitch)}</p>
          <p class="pc-doc">Marqueurs : ${Object.keys(p.doctrine).map(k => esc(M.POL[k].name)).join(' · ')}</p></div>
          <ul class="clean pc-traits">${p.traits.map(t => `<li class="${t.good ? 'good' : 'bad'}">${I(t.good ? 'check' : 'alert')}<span><b>${esc(t.label)}</b> ${esc(t.text)}</span></li>`).join('')}</ul></div>`; })()}
        <p class="small start-hint">Aucun parti ne vous ressemble ? Créez le vôtre avec « Sur mesure ». Vous pourrez aussi faire évoluer votre ligne en cours de partie, lors d’un congrès.</p>
      </div>
      <div><h3>Le pays que vous gouvernez</h3><div class="choice-grid countries">${D.COUNTRIES.map(c => `<button class="choice" aria-pressed="${st.country === c.id}" data-action="setup-country" data-id="${c.id}"><b>${esc(c.name)}</b><span class="c-tag">${esc(c.tag)}</span><span>${esc(c.desc)}</span><span class="c-facts">${nf0.format(c.demo.pop)} M d’habitants · PIB ${nf0.format(c.gdp)} Md€ · dette ${Math.round(c.debt * 100)} % · déficit ${nf1.format(c.deficit * 100)} % · ${Math.round((c.demo.ages[3] + c.demo.ages[4]) * 100)} % de plus de 60 ans</span></button>`).join('')}</div></div>
      <div><h3>Situation de départ</h3><div class="choice-grid">${M.SCENARIOS.map(x => `<button class="choice" aria-pressed="${(st.scenario || 'normal') === x.id}" data-action="setup-scen" data-id="${x.id}"><b>${esc(x.name)}</b><span>${esc(x.desc)}</span></button>`).join('')}</div></div>
      <div><h3>Difficulté</h3><div class="choice-grid">${Object.entries(M.DIFFICULTY).map(([id, d]) => `<button class="choice" aria-pressed="${st.difficulty === id}" data-action="setup-diff" data-id="${id}"><b>${esc(d.label)}</b><span>Dette ${d.debt < 1.1 ? 'allégée' : d.debt > 1.1 ? 'alourdie' : 'normale'} · ${d.start} de capital${id === 'difficile' ? ' · électeurs exigeants' : id === 'facile' ? ' · électeurs indulgents' : ''}</span></button>`).join('')}</div></div>
      ${st.mode === 'opp' ? '' : `<div><h3>Votre grand dessein</h3><p class="small start-hint">L’ambition qui marquera votre passage. Une étape à franchir à chaque élection ; ses mesures clés vous coûtent moins de capital politique.</p><div class="choice-grid">${[{ id: '', name: 'Aucun', desc: 'Gouverner au fil des événements.' }, ...D.DESSEINS].map(d => `<button class="choice" aria-pressed="${(st.dessein || '') === d.id}" data-action="setup-dessein" data-id="${d.id}"><b>${esc(d.name)}</b><small>${esc(d.desc)}</small></button>`).join('')}</div></div>
      <div><h3>Promesses de campagne · ${st.promises.length}/3</h3><div class="choice-grid">${D.PROMISES.map(p => `<button class="choice" aria-pressed="${st.promises.includes(p.id)}" data-action="setup-promise" data-id="${p.id}"><b>${esc(p.name)}</b><span>${esc(p.goal)}</span></button>`).join('')}</div></div>`}
      <div class="start-foot">
        <button class="btn-end" data-action="start">${st.mode === 'opp' ? 'Entrer dans l’opposition' : 'Prendre ses fonctions'}</button>
        ${saved && !saved.gameOver ? `<button class="ghost" data-action="resume">Reprendre la partie (${esc(M.quarterLabel(saved.turn))})</button>` : ''}
      </div>
      <div class="features">
        <div><b>Un vrai Parlement</b>Chaque projet est voté. Négociez, ou passez en force à vos risques.</div>
        <div><b>Des effets différés</b>Une école ne forme pas un ingénieur en un trimestre. Le plateau montre où va chaque indicateur.</div>
        <div><b>Tout est relié</b>Survolez une mesure : ce qu’elle influence s’allume en vert ou en rouge.</div>
        <div><b>Des ministres à gérer</b>Compétents ou loyaux, rarement les deux. Remaniez au bon moment.</div>
      </div>
    </div></div>`;
  }

  // ------------------------------------------------------------------ rendu global
  const VIEWS = { opposition: viewOpposition, pays: viewPays, monde: viewMonde, campagne: viewCampagne, succes: viewSucces, ligne: viewLigne, stats: viewStats, plateau: viewPlateau, opinion: viewOpinion, budget: viewBudget, parlement: viewParlement, gouvernement: viewGouvernement, entreprises: viewEntreprises, famille: viewFamille };
  function render() {
    if (ui.view === 'pays') ui.view = 'plateau';
    if (S && S.mode === 'opp' && !NAV_OPP.some(n => n.id === ui.view) && ui.view !== 'succes') ui.view = 'opposition';
    if (S && S.mode !== 'opp' && ui.view === 'opposition') ui.view = 'plateau';
    hideTip();
    const main = app.querySelector('.main');
    const side = app.querySelector('.sidebar');
    const sh0 = app.querySelector('.sheet');
    const keep = { main: main ? main.scrollTop : 0, side: side ? side.scrollTop : 0, win: window.scrollY, sheet: sh0 ? sh0.scrollTop : 0 };
    chartSeq = 0; Object.keys(CHARTS).forEach(k => delete CHARTS[k]);
    if (!S) { document.body.classList.add('at-start'); app.innerHTML = startScreen(); renderToast(); return; }
    document.body.classList.remove('at-start');
    const imm = ui.view === 'pays' && (ui.paysTab || 'carte') === 'carte';
    document.body.classList.toggle('immersive', imm);
    const ov0 = app.querySelector('.ov-b'), ovKeep = ov0 ? ov0.scrollTop : 0, mdl = modal();
    app.innerHTML = M.localize(header() + `<div class="shell">${imm ? '' : sidebar()}<main class="main">${VIEWS[ui.view]()}</main></div>` + sheet() + mdl + (ui.overlay === 'energy' && !mdl ? energyOverlay() : ''));
    { const ov = app.querySelector('.ov-b'); if (ov) ov.scrollTop = ovKeep; }
    if (imm) bindAtlas(); else if (atlasTip) atlasTip.hidden = true;
    bindTilt();
    if (ui.view === 'toile' && ui.webSel) webFocus(ui.webSel);
    const m2 = app.querySelector('.main'); if (m2) m2.scrollTop = keep.main;
    const s2 = app.querySelector('.sidebar'); if (s2) s2.scrollTop = keep.side;
    const sh = app.querySelector('.sheet'); if (sh) sh.scrollTop = keep.sheet;
    window.scrollTo(0, keep.win);
    renderToast();
  }
  // ------------------------------------------------------------------ atlas : zoom, déplacement, info-bulles, replay
  let atlasDragged = false, atlasTip = null;
  function atlasSetVB(svg, vb) {
    const A = atlasGeo(), minW = A.W / 6, w = clamp(vb.w, minW, A.W * 1.2), h = w * atlasRatio(A);
    const x = clamp(vb.x + (vb.w - w) / 2 * (vb.keep ? 0 : 1), -A.W * 0.3, A.W * 1.3 - w), y = clamp(vb.y + (vb.h - h) / 2 * (vb.keep ? 0 : 1), -A.H * 0.3, A.H * 1.3 - h);
    ui.mapVB = { x: vb.keep ? clamp(vb.x, -A.W * 0.3, A.W * 1.3 - w) : x, y: vb.keep ? clamp(vb.y, -A.H * 0.3, A.H * 1.3 - h) : y, w, h };
    if (svg) { svg.setAttribute('viewBox', `${ui.mapVB.x.toFixed(1)} ${ui.mapVB.y.toFixed(1)} ${w.toFixed(1)} ${h.toFixed(1)}`); const at = svg.closest('.atlas'); if (at) { at.style.setProperty('--u', (w / A.W).toFixed(3)); at.dataset.z = w < A.W / 2.6 ? '3' : w < A.W / 1.5 ? '2' : '1'; } }
  }
  function atlasZoomAt(svg, k, cx, cy) {
    const A = atlasGeo(), v = atlasVB(A), nw = clamp(v.w * k, A.W / 6, A.W * 1.2), nh = nw * atlasRatio(A);
    atlasSetVB(svg, { x: cx - (cx - v.x) * nw / v.w, y: cy - (cy - v.y) * nh / v.h, w: nw, h: nh, keep: true });
  }
  function atlasFocus(lon, lat, zoomW) {
    const A = atlasGeo(), [x, y] = A.P(lon, lat), v = atlasVB(A), w = zoomW ? Math.min(v.w, zoomW) : v.w, h = w * atlasRatio(A);
    ui.mapVB = { x: x - w / 2, y: y - h / 2, w, h };
  }
  function svgPoint(svg, e) { const pt = svg.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY; const m = svg.getScreenCTM(); return m ? pt.matrixTransform(m.inverse()) : { x: 0, y: 0 }; }
  function bindAtlas() {
    const svg = app.querySelector('.atlas-svg'); if (!svg) return;
    const A = atlasGeo(), at = svg.closest('.atlas'), v = atlasVB(A);
    const hd = app.querySelector('header.band'); if (hd) document.documentElement.style.setProperty('--hdr', hd.offsetHeight + 'px');
    at.dataset.z = v.w < A.W / 2.6 ? '3' : v.w < A.W / 1.5 ? '2' : '1';
    svg.addEventListener('wheel', e => { e.preventDefault(); const p = svgPoint(svg, e); atlasZoomAt(svg, e.deltaY > 0 ? 1.15 : 1 / 1.15, p.x, p.y); }, { passive: false });
    svg.addEventListener('pointerdown', e => { if (e.button !== 0) return; atlasDrag = { x: e.clientX, y: e.clientY, vb: { ...atlasVB(A) }, moved: false }; });
    // info-bulles
    at.addEventListener('mousemove', e => {
      const el = e.target.closest('[data-tip]');
      if (!el || !at.contains(el)) { if (atlasTip) atlasTip.hidden = true; return; }
      if (!atlasTip) { atlasTip = document.createElement('div'); atlasTip.className = 'atl-tip'; document.body.appendChild(atlasTip); }
      const lines = el.dataset.tip.split('|');
      atlasTip.innerHTML = `<b>${esc(lines[0])}</b>${lines.slice(1).map(l => `<span class="${l[0] === '⚠' ? 'w' : l[0] === '✓' ? 'ok' : ''}">${esc(l)}</span>`).join('')}`;
      atlasTip.hidden = false;
      const w = atlasTip.offsetWidth, h = atlasTip.offsetHeight;
      atlasTip.style.left = Math.min(window.innerWidth - w - 8, e.clientX + 14) + 'px'; atlasTip.style.top = Math.max(8, e.clientY - h - 12) + 'px';
    });
    at.addEventListener('mouseleave', () => { if (atlasTip) atlasTip.hidden = true; });
  }
  let atlasDrag = null;
  window.addEventListener('pointermove', e => {
    const drag = atlasDrag; if (!drag) return; const svg = app.querySelector('.atlas-svg'); if (!svg) { atlasDrag = null; return; }
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) < 5) return;
    drag.moved = true; svg.classList.add('dragging');
    const r = svg.getBoundingClientRect(), k = Math.max(drag.vb.w / r.width, drag.vb.h / r.height);
    atlasSetVB(svg, { x: drag.vb.x - dx * k, y: drag.vb.y - dy * k, w: drag.vb.w, h: drag.vb.h, keep: true });
  });
  window.addEventListener('pointerup', () => { if (atlasDrag && atlasDrag.moved) { atlasDragged = true; setTimeout(() => { atlasDragged = false; }, 0); const svg = app.querySelector('.atlas-svg'); if (svg) svg.classList.remove('dragging'); } atlasDrag = null; });
  document.addEventListener('click', e => { if (atlasDragged) { e.stopPropagation(); e.preventDefault(); atlasDragged = false; } }, true);
  let replayTimer = null;
  function replayStart() {
    const items = (S.mapEv || []).filter(e => e.turn === S.turn - 1).slice(0, 6).reverse();
    if (!items.length) return;
    ui.replay = { items, i: 0 }; atlasFocus(items[0].lon, items[0].lat);
    clearTimeout(replayTimer); replayTimer = setTimeout(replayTick, 3200);
  }
  function replayTick() {
    if (!ui.replay) return;
    if (ui.modals.length || ui.view !== 'pays') { replayTimer = setTimeout(replayTick, 900); return; }
    ui.replay.i++;
    if (ui.replay.i >= ui.replay.items.length) ui.replay = null; else { const it = ui.replay.items[ui.replay.i]; atlasFocus(it.lon, it.lat); }
    render();
    if (ui.replay) replayTimer = setTimeout(replayTick, 3200);
  }
  function renderToast() {
    let el = document.getElementById('toast');
    if (!ui.toast) { if (el) el.remove(); return; }
    if (!el) { el = document.createElement('div'); el.id = 'toast'; el.className = 'toast'; el.setAttribute('role', 'status'); document.body.appendChild(el); }
    el.textContent = ui.toast;
  }

  // ------------------------------------------------------------------ survol : liens et info-bulle
  let tipEl = null, hoverKey = null;
  function clearHighlight() {
    app.classList.remove('focusing');
    app.querySelectorAll('.rel-pos,.rel-neg,.is-hover').forEach(el => el.classList.remove('rel-pos', 'rel-neg', 'is-hover'));
  }
  function hideTip() { if (tipEl) tipEl.hidden = true; clearHighlight(); hoverKey = null; }
  function nodeName(key) {
    const [t, id] = key.split(':');
    return t === 'dos' ? M.DOSSIERS[id].name : t === 'ind' ? ((FIG_BY_IND[id] && (M.FIGS.find(f => f.id === FIG_BY_IND[id]) || {}).label) || M.IND[id].name) : t === 'pol' ? M.POL[id].name : t === 'grp' ? M.GRP[id].name : M.SIT[id].name;
  }
  function showHover(el) {
    const key = el.dataset.key;
    if (!S || key === hoverKey) return;
    clearHighlight();
    hoverKey = key;
    const g = M.graph(S, key);
    app.classList.add('focusing');
    el.classList.add('is-hover');
    [...g.causes, ...g.effects].forEach(c => {
      if (!c.key) return;
      const v = Math.abs(c.value) > 0.002 ? c.value : (c.weight || 0);
      if (Math.abs(v) < 1e-6) return;
      app.querySelectorAll(`[data-key="${c.key}"]`).forEach(x => x.classList.add(v > 0 ? 'rel-pos' : 'rel-neg'));
    });
    if (!tipEl) { tipEl = document.createElement('div'); tipEl.className = 'tip'; tipEl.setAttribute('role', 'tooltip'); document.body.appendChild(tipEl); }
    const [t, id] = key.split(':');
    const val = t === 'pol' ? M.fmtPol(id, S.pol[id])
      : t === 'ind' ? (() => { const f = FIG_BY_IND[id] && M.figures(S).find(x => x.id === FIG_BY_IND[id]); return f ? figFmt(f, f.value) : Math.round(S.ind[id] * 100) + ' / 100'; })()
      : t === 'grp' ? pct(M.poll(S).byGroup[id]) + ' votent pour vous' : t === 'dos' ? 'Dossier du gouvernement · effet immédiat' : 'Situation en cours';
    const top = arr => arr.filter(c => Math.abs(c.value) > 0.002).slice(0, 4).map(c => `<li><span>${esc(c.key && c.key.startsWith('ind:') ? nodeName(c.key) : c.name)}</span><b class="${toneOf(c.value)}">${pts(c.value)}</b></li>`).join('');
    const eff = top(g.effects), cau = top(g.causes);
    const list = (t === 'pol' || t === 'sit' || t === 'dos') ? (eff ? `<div class="label">Influence</div><ul>${eff}</ul>` : '') : (cau ? `<div class="label">Principales causes</div><ul>${cau}</ul>` : '');
    tipEl.innerHTML = `<div class="tip-h">${I(t === 'sit' ? 'alert' : t === 'dos' ? DOS[id].icon : id)}<b>${esc(nodeName(key))}</b></div><div class="tip-v">${esc(val)}</div>${list}
      <div class="tip-foot">Cliquez pour ${t === 'pol' ? 'modifier' : 'en savoir plus'}</div>`;
    tipEl.hidden = false;
    const r = el.getBoundingClientRect();
    const tw = tipEl.offsetWidth, th = tipEl.offsetHeight;
    let x = r.left + r.width / 2 - tw / 2, y = r.top - th - 10;
    if (y < 8) y = r.bottom + 10;
    x = Math.max(8, Math.min(window.innerWidth - tw - 8, x));
    tipEl.style.left = x + 'px'; tipEl.style.top = y + 'px';
  }
  const canHover = window.matchMedia && window.matchMedia('(hover: hover)').matches;
  document.addEventListener('mouseover', e => {
    if (!canHover || !S || ui.sheet || ui.modals.length || S.dilemma || S.coalitionOffers || S.debate || S.oppBill || S.budgetLaw) return;
    const el = e.target.closest('.board [data-key], .sidebar [data-key], .toile [data-key], .sheet .dt-idle [data-key]');
    if (el) { showHover(el); if (el.closest('.toile')) webFocus(el.dataset.key); } else if (hoverKey) { hideTip(); if (ui.view === 'toile') webFocus(ui.webSel || null); }
  });
  window.addEventListener('scroll', () => { if (hoverKey) hideTip(); }, true);

  // ------------------------------------------------------------------ actions
  function newGame() {
    if (ui.setup.partyId === 'joueur') {
      const c = ui.setup.custom;
      const nGood = c.traits.filter(t => M.TRAITS[t].good).length, nBad = c.traits.length - nGood;
      if (nGood !== 2 || nBad !== 2) { toast('Choisissez exactement 2 atouts et 2 handicaps pour votre parti.'); return; }
    }
    S = M.createGame({ country: ui.setup.country, partyId: ui.setup.partyId, custom: ui.setup.partyId === 'joueur' ? ui.setup.custom : null, difficulty: ui.setup.difficulty, scenario: ui.setup.scenario || 'normal', promises: ui.setup.mode === 'opp' ? [] : ui.setup.promises, dessein: ui.setup.mode === 'opp' ? null : (ui.setup.dessein || null), mode: ui.setup.mode === 'opp' ? 'opp' : undefined });
    ui.view = S.mode === 'opp' ? 'opposition' : 'plateau'; ui.modals = []; ui.sheet = null; ui.draft = {};
    save(); render(); window.scrollTo(0, 0);
  }
  function endTurn() {
    if (S.dilemma) { render(); return; }
    const wasOpp = S.mode === 'opp';
    const r = M.endTurn(S);
    if (!r || r.error) { if (r && r.error) toast(r.error); return; }
    ui.draft = {}; ui.sheet = null; ui.hotNew = null; ui.overlay = null;
    if (wasOpp) { ui.modals.push(r.election && r.election.oppMode ? { type: 'oppElection', result: r.election } : { type: 'oppReport', report: r }); if (S.mode !== 'opp') ui.view = 'plateau'; save(); render(); return; }
    { const it = seanceItems(r); if (it.length) { ui.seanceI = 0; ui.modals.push({ type: 'seance', items: it }); } }
    if (r.election) {
      ui.modals.push({ type: 'election', result: r.election });
      if (r.election.won) { ui.setup.promises = []; ui.modals.push({ type: 'promises' }); }
    } else {
      ui.modals.push({ type: 'report', report: r });
    }
    (r.memos || []).forEach(m => ui.modals.push({ type: 'memo', memo: m }));
    if (r.epResult) ui.modals.push({ type: 'epElection', result: r.epResult });
    if (r.locResult && r.locResult.rows.length) ui.modals.push({ type: 'locElection', result: r.locResult });
    if (r.primary) ui.modals.push({ type: 'primary', result: r.primary });
    if (S.gameOver) ui.modals.push({ type: 'gameover' });
    announceAchievements(r.newAchievements);
    if (ui.view === 'pays' && (ui.paysTab || 'carte') === 'carte') replayStart();
    save(); render();
  }
  function storedAch() { try { return JSON.parse(localStorage.getItem(ACH_KEY) || '{}'); } catch (e) { return {}; } }
  function announceAchievements(list) {
    if (!list || !list.length) return;
    const all = storedAch();
    list.forEach(id => { if (!all[id]) all[id] = new Date().toISOString().slice(0, 10); });
    try { localStorage.setItem(ACH_KEY, JSON.stringify(all)); } catch (e) { /* rien */ }
    toast(`Succès débloqué : ${list.map(id => M.ACH[id].name).join(', ')}`);
  }
  function propose(id, opts) {
    const to = ui.draft[id] ?? S.pol[id];
    const res = M.proposeBill(S, id, to, { ...opts, levers: ui.levDraft[id] });
    if (!res.ok) { toast(res.error); return; }
    delete ui.draft[id]; delete ui.levDraft[id];
    ui.sheet = null;
    toast(opts.force ? 'Projet inscrit : il sera adopté sans vote.' : 'Projet inscrit à l’ordre du jour. Vote en fin de trimestre.');
    save(); render();
  }
  function resetMainScroll() { const m = app.querySelector('.main'); if (m) m.scrollTop = 0; }

  document.addEventListener('click', e => {
    const el = e.target.closest('[data-action]');
    if (!el || el.disabled) return;
    const a = el.dataset.action, id = el.dataset.id;
    hideTip();
    switch (a) {
      case 'setup-party': ui.setup.partyId = id; break;
      case 'setup-diff': ui.setup.difficulty = id; break;
      case 'setup-scen': ui.setup.scenario = id; break;
      case 'setup-mode': ui.setup.mode = id; if (id === 'opp' && ui.setup.partyId === 'joueur') ui.setup.partyId = 'progres'; break;
      case 'setup-promise':
      case 'toggle-promise': {
        const p = ui.setup.promises; const i = p.indexOf(id);
        if (i >= 0) p.splice(i, 1); else if (p.length < 3) p.push(id); else toast('Trois promesses au maximum.');
        break;
      }
      case 'confirm-promises': M.setPromises(S, ui.setup.promises); ui.modals.shift(); save(); break;
      case 'start': newGame(); return;
      case 'resume': S = loadSave(); ui.modals = []; if (!S) toast('Sauvegarde illisible.'); break;
      case 'new-game': clearSave(); S = null; ui.modals = []; ui.sheet = null; ui.setup.promises = ['chomage']; window.scrollTo(0, 0); break;
      case 'menu': ui.modals.unshift({ type: 'menu' }); break;
      case 'view': ui.view = id === 'pays' ? 'plateau' : id; ui.sheet = null; resetMainScroll(); break;
      case 'toggle-side': ui.sideOpen = !ui.sideOpen; break;
      case 'open-policy': ui.sheet = { type: 'policy', id }; break;
      case 'reset-draft': delete ui.draft[id]; delete ui.levDraft[id]; break;
      case 'lev-set': { const h = el.dataset.host; (ui.levDraft[h] = ui.levDraft[h] || {})[el.dataset.lid] = +el.dataset.v; break; }
      case 'amend': M.amendSet(S, id, el.dataset.aid, el.dataset.v); save(); break;
      case 'open-crisis': ui.sheet = { type: 'crisis' }; break;
      case 'open-lock': ui.sheet = { type: 'lock' }; break;
      case 'lock-go': { M.lockDecide(S, id === 'oui'); ui.sheet = null; toast(id === 'oui' ? 'Engagement signé.' : 'Vous déclinez.'); save(); break; }
      case 'opp-tab': ui.oppTab = id; break;
      case 'opp-shadow': { const r = M.oppShadowSet(S, id, +el.dataset.i); if (!r.ok) toast(r.error || 'Impossible.'); save(); break; }
      case 'opp-progt': { const [pid, to] = id.split('|'); const r = M.oppProgToggle(S, pid, +to); if (!r.ok) toast(r.error); save(); break; }
      case 'opp-tour': { const r = M.oppTour(S, id); if (!r.ok) toast(r.error); save(); break; }
      case 'opp-meeting': { const r = M.oppMeeting(S); if (!r.ok) toast(r.error); save(); break; }
      case 'opp-amend': { const [pid, k] = id.split('|'); const r = M.oppAmend(S, pid, k); if (!r.ok) toast(r.error); save(); break; }
      case 'opp-inquiry': { const r = M.oppInquiry(S, id); if (!r.ok) toast(r.error); save(); break; }
      case 'opp-congress': { const r = M.oppCongress(S); if (!r.ok) toast(r.error); else if (S.gameOver) ui.modals.push({ type: 'gameover' }); save(); break; }
      case 'nom-pick': { M.nomPick(S, +el.dataset.i); toast('Nomination faite.'); save(); break; }
      case 'nom-fire': { const r = M.nomFire(S, id); if (!r.ok) toast(r.error || 'Impossible.'); save(); break; }
      case 'ctr-send': { const r = M.ctrSend(S); toast(r.ok ? 'Offre remise : réponse à la fin du trimestre.' : (r.error || 'Impossible.')); save(); break; }
      case 'ctr-drop': { M.ctrDrop(S); save(); break; }
      case 'un-set': { M.unSet(S, id); save(); break; }
      case 'rens-op': { const r = M.rensOp(S, id); if (!r.ok) toast(r.error || 'Impossible.'); else toast(S.rens.last ? S.rens.last.text : 'Opération lancée.'); save(); break; }
      case 'ing-resp': { const r = M.ingRespond(S, id); if (!r.ok) toast(r.error || 'Impossible.'); save(); break; }
      case 'ord-bav': { M.ordBav(S, id); save(); break; }
      case 'const-draft': { M.constiDraft(S, id, el.dataset.v); save(); break; }
      case 'const-go': { const r = M.constiSubmit(S, id); toast(!r.ok ? (r.error || 'Impossible.') : r.passed ? 'La révision est adoptée.' : 'La révision est rejetée.'); save(); break; }
      case 'ric': { const r = M.ricStance(S, el.dataset.v); if (!r.ok) toast(r.error || 'Impossible.'); save(); break; }
      case 'polar-debat': { const r = M.polarDebat(S); if (!r.ok) toast(r.error || 'Impossible.'); save(); break; }
      case 'opp-qag': { const r = M.oppQAG(S, id); if (!r.ok) toast(r.error || 'Impossible.'); save(); break; }
      case 'opp-attack': { const r = M.oppAttack(S, id); if (!r.ok) toast(r.error || 'Impossible.'); save(); break; }
      case 'opp-prop': { const [pid, to] = id.split('|'); const r = M.oppPropose(S, pid, +to); toast(r.ok ? 'Proposition déposée : vote à la fin du trimestre.' : r.error); save(); break; }
      case 'opp-stance': { M.oppStance(S, id, el.dataset.v); save(); break; }
      case 'opp-street': { const r = M.oppStreet(S, id); if (!r.ok) toast(r.error || 'Impossible.'); save(); break; }
      case 'opp-censure': { const r = M.oppCensure(S); if (!r.ok) toast(r.error); save(); break; }
      case 'opp-ally': { const r = M.oppAlly(S, id); if (!r.ok) toast(r.error); save(); break; }
      case 'open-stat': ui.sheet = { type: 'stat', id }; break;
      case 'open-fig': ui.sheet = { type: 'fig', id }; break;
      case 'open-theme': ui.sheet = { type: 'theme', id }; break;
      case 'simulate': { const to = ui.draft[id] ?? S.pol[id], lv = ui.levDraft[id] || {}; const base = M.forecast(S, 8), w = M.forecast(S, 8, c => { c.pol[id] = to; Object.entries(lv).forEach(([k, v]) => { c.lev[k] = v; }); });
        const a = base[base.length - 1], b = w[w.length - 1]; ui.sim = { key: id + JSON.stringify([to, lv]), d: { growth: b.growth - a.growth, unemp: b.unemp - a.unemp, deficit: b.deficit - a.deficit, debt: b.debt - a.debt } }; break; }
      case 'eu-stance': ui.euStance = id; ui.euMode = null; break;
      case 'eu-mode': ui.euMode = id; ui.euStance = 'pour'; break;
      case 'eu-postpone': { const r = M.euPostpone(S); if (r && r.error) toast(r.error); else toast('Le texte est renvoyé à l’an prochain.'); ui.euStance = null; ui.euMode = null; save(); break; }
      case 'eu-lobby': ui.euLobby = el.checked; break;
      case 'eu-pick': M.euPick(S, id); break;
      case 'eu-pact': { ui.euPacts = ui.euPacts || []; if (ui.euPacts.includes(id)) ui.euPacts = ui.euPacts.filter(x => x !== id); else if (ui.euPacts.length < 2) ui.euPacts.push(id); else toast('Deux échanges de soutiens au plus par vote.'); break; }
      case 'eu-vote': { const st = ui.euStance || 'pour', md0 = st === 'pour' ? (ui.euVer === 0 ? 'amend' : ui.euVer === 2 ? 'optout' : null) : null; const r = M.euDecide(S, st, ui.euEffort || 0, ui.euPacts || [], md0); if (!r.ok) { toast(r.error || 'Impossible.'); break; } ui.euPacts = []; ui.euVer = null; ui.euStance = null; ui.euEffort = 0; ui.modals.unshift({ type: 'euVote', result: r }); save(); break; }
      case 'gp': { const r = M.projectAction(S, id, el.dataset.op, el.dataset.arg); if (!r.ok) toast(r.error); save(); break; }
      case 'restructure': { const r = M.restructureDebt(S); toast(r.ok ? `Dette restructurée : ${Math.round(r.cut)} Md€ effacés.` : r.error); save(); break; }
      case 'open-eco': ui.sheet = id.startsWith('ind:') ? { type: 'ind', id: id.slice(4) } : { type: 'eco', id }; break;
      case 'emergency': { const r = M.declareEmergency(S); toast(r.ok ? 'État d’urgence déclaré : ordonnances, procédures accélérées, mesures exceptionnelles.' : r.error); save(); break; }
      case 'union-nat': { const r = M.formUnionNat(S); toast(r.ok ? 'Gouvernement d’union nationale formé.' : r.error); save(); break; }
      case 'crisis-measure': { const r = M.crisisMeasure(S, id); toast(r.ok ? 'Mesure d’urgence en place.' : r.error); save(); break; }
      case 'bill-choice': M.billChoice(S, id, el.dataset.v); save(); break;
      case 'propose': propose(id, {}); return;
      case 'propose-nego': propose(id, { negotiate: true }); return;
      case 'propose-force': propose(id, { force: true }); return;
      case 'withdraw': M.withdrawBill(S, id); toast('Projet retiré, capital remboursé.'); save(); break;
      case 'end-turn': endTurn(); return;
      case 'dilemma': { const r = M.resolveDilemma(S, +el.dataset.i); if (r && !r.ok) toast(r.error); save(); break; }
      case 'close-modal': ui.modals.shift(); break;
      case 'seance-next': ui.seanceI = (ui.seanceI || 0) + 1; break;
      case 'seance-end': ui.modals.shift(); ui.seanceI = 0; break;
      case 'memo-go': { ui.modals.shift(); const t = el.dataset.a; if (t === 'view') { ui.view = id === 'pays' ? 'plateau' : id; ui.sheet = null; resetMainScroll(); } else if (t === 'open-policy') ui.sheet = { type: 'policy', id }; else if (t === 'open-sector') ui.sheet = { type: 'sector', id }; break; }
      case 'open-memo': { const m = (S.memoLog || []).find(x => x.n === +id); if (m) ui.modals.unshift({ type: 'memo', memo: m, archive: true }); break; }
      case 'explain-ind': ui.sheet = { type: 'ind', id }; break;
      case 'explain-grp': ui.sheet = { type: 'grp', id }; break;
      case 'explain-sit': ui.sheet = { type: 'sit', id }; break;
      case 'close-sheet': ui.sheet = null; break;
      case 'explore': ui.node = id; ui.view = 'reseau'; ui.sheet = null; resetMainScroll(); break;
      case 'node': ui.node = id; break;
      case 'bud': M.budgetSet(S, id, +el.dataset.d); break;
      case 'bud-vote': { const r = M.budgetVote(S, el.dataset.mode); if (!r.ok) toast(r.error); else toast(r.passed ? `Loi de finances ${r.year} adoptée.` : `Loi de finances rejetée : le budget est reconduit.`); save(); break; }
      case 'setup-country': ui.setup.country = id; break;
      case 'setup-dessein': ui.setup.dessein = id; break;
      case 'open-dessein': ui.sheet = { type: 'dessein', id: 'x' }; break;
      case 'referendum': { const r = M.callReferendum(S, id, ui.draft[id]); if (!r.ok) toast(r.error); else { delete ui.draft[id]; ui.sheet = null; toast('Référendum annoncé : le pays votera à la fin du trimestre.'); save(); } break; }
      case 'ref-cancel': M.cancelReferendum(S); toast('Référendum annulé.'); save(); break;
      case 'fut': ui.sheet = { type: 'future', id }; break;
      case 'dissolve-go': { const r = M.dissolve(S); if (!r.ok) toast(r.error); else { ui.sheet = null; toast('Assemblée dissoute : élections à la fin du trimestre.'); save(); } break; }
      case 'relay-go': { const r = M.handOver(S, id); if (!r.ok) toast(r.error); else { ui.sheet = null; toast(`${S.leader} prend la tête du gouvernement.`); save(); } break; }
      case 'resign-go': { const r = M.resign(S); ui.sheet = null; announceAchievements(S.newAch); ui.modals.push({ type: 'gameover' }); save(); break; }
      case 'custom-trait': { const t = ui.setup.custom.traits; const i = t.indexOf(id); const good = M.TRAITS[id].good; if (i >= 0) t.splice(i, 1); else if (t.filter(x => M.TRAITS[x].good === good).length < 2) t.push(id); else toast(good ? 'Deux atouts au maximum.' : 'Deux handicaps au maximum.'); break; }
      case 'custom-color': ui.setup.custom.color = id; break;
      case 'congress': ui.congress = { ...M.party(S, S.partyId).ideo }; ui.sheet = { type: 'congress' }; break;
      case 'congress-go': { const r = M.holdCongress(S, ui.congress); if (!r.ok) toast(r.error); else { ui.sheet = null; toast('Congrès tenu : nouvelle ligne adoptée.'); save(); } break; }
      case 'coalition': M.acceptCoalition(S, +el.dataset.i); save(); break;
      case 'debate': { const r = M.answerDebate(S, +el.dataset.i); if (r && r.done) { ui.modals.push({ type: 'debateResult', result: r }); announceAchievements(S.newAch); } save(); break; }
      case 'oppbill': { const r = M.resolveOppBill(S, id); if (r && r.error) toast(r.error); save(); break; }
      case 'rival': { const r = M.rivalAction(S, id); if (r && r.error) toast(r.error); save(); break; }
      case 'media': { const r = M.mediaAction(S, el.dataset.kind, id); if (r && r.error) toast(r.error); else toast(el.dataset.kind === 'press' ? 'Conférence de presse donnée.' : 'Entretien publié.'); save(); break; }
      case 'visit': { const r = M.stateVisit(S, id); if (r && r.error) toast(r.error); else toast('Visite d’État effectuée.'); save(); break; }
      case 'regplan': { const r = M.regionalPlan(S, id); if (r && r.error) toast(r.error); else toast('Plan régional lancé.'); save(); break; }
      case 'explain-reg': ui.sheet = { type: 'reg', id }; break;
      case 'open-concerns': ui.sheet = { type: 'concerns', id: 'x' }; break;
      case 'ondam': ui.ondam = +id; break;
      case 'map-mode': ui.mapMode = id; break;
      case 'open-sector': ui.sheet = M.FIL.some(f => f.id === id) ? { type: 'fil', id } : { type: 'sector', id }; break;
      case 'open-fil': ui.sheet = { type: 'fil', id }; break;
      case 'tr-p': ui.trP = id; break;
      case 'web-sel': ui.webSel = id || null; break;
      case 'web-live': ui.webLive = id === '1'; break;
      case 'g-sort': ui.gSort = id; break;
      case 'open-flowx': ui.sheet = { type: 'flowx', id, i: +el.dataset.i }; break;
      case 'open-flow': ui.sheet = { type: 'flow', id, i: +el.dataset.i }; break;
      case 'open-epg': ui.sheet = { type: 'epg', id }; break;
      case 'go-eu-parl': ui.view = 'parlement'; ui.parlTab = 'europe'; ui.sheet = null; resetMainScroll(); break;
      case 'open-actor': ui.sheet = { type: 'actor', id }; break;
      case 'open-pwme': ui.sheet = { type: 'pwme' }; break;
      case 'wp-via': M.wpSet(S, id, 'via', el.dataset.v); save(); break;
      case 'wp-offer': { const r = M.wpOffer(S, id, el.dataset.v === '1'); if (r.ok) toast(el.dataset.v === '1' ? 'Offre acceptée.' : 'Offre déclinée.'); save(); break; }
      case 'open-mff': ui.sheet = { type: 'mff' }; break;
      case 'open-opa': ui.sheet = { type: 'opa' }; break;
      case 'open-crisis': ui.sheet = { type: 'crisis' }; break;
      case 'open-tip': ui.sheet = { type: 'tip', id }; break;
      case 'crisis-go': { const r = M.crisisDecide(S, +id); if (r.ok) { ui.sheet = null; toast('Décision prise.'); save(); } break; }
      case 'open-contract': { const m = S.cabinet[id]; ui.ct = { cat: id, figs: m.contract ? m.contract.figs.slice() : [], amb: m.contract ? m.contract.amb : 1, money: m.contract ? m.contract.money : 0 }; ui.sheet = { type: 'contract', id }; break; }
      case 'ct-fig': { const f = ui.ct.figs; const i = f.indexOf(id); if (i >= 0) f.splice(i, 1); else { f.push(id); if (f.length > 2) f.shift(); } break; }
      case 'ct-amb': ui.ct.amb = +id; break;
      case 'ct-clear': { M.contractSet(S, ui.ct.cat, [], 1, 0); toast('Retour à la feuille de route automatique.'); ui.sheet = null; save(); break; }
      case 'ct-sign': { const r = M.contractSet(S, ui.ct.cat, ui.ct.figs, ui.ct.amb, ui.ct.money); if (r.ok) { toast(ui.ct.figs.length ? 'Contrat signé : il court sur un an.' : 'Retour à la feuille de route automatique.'); ui.sheet = null; save(); } break; }
      case 'open-eg': ui.sheet = { type: 'eg' }; break;
      case 'go-mer': ui.sheet = { type: 'dos', id: 'mer' }; break;
      case 'open-dos': ui.sheet = { type: id === 'eg' ? 'eg' : 'dos', id }; break;
      case 'mer-escort': { M.merSet(S, 'escort', +id); toast(+id ? 'Vos frégates rejoignent l’escorte en mer Rouge.' : 'Les frégates rentrent au port.'); save(); break; }
      case 'open-reloc': ui.sheet = { type: 'reloc' }; break;
      case 'opa-go': { const r = M.opaDecide(S, id); if (r.ok) { ui.sheet = null; toast(id === 'autoriser' ? 'Rachat autorisé.' : id === 'bloquer' ? 'Rachat bloqué.' : 'L’État entre au capital.'); save(); } break; }
      case 'reloc-go': { const r = M.relocDecide(S, id === 'oui'); if (r.ok) { ui.sheet = null; toast(id === 'oui' ? (r.win ? 'L’usine choisit votre pays.' : 'Malgré vos aides, l’usine part ailleurs.') : 'Vous déclinez.'); save(); } break; }
      case 'open-hh': ui.sheet = { type: 'hh', id }; break;
      case 'open-council': ui.sheet = { type: 'council' }; if (S.council) S.council.seen = true; save(); break;
      case 'open-summit': ui.sheet = { type: 'summit' }; break;
      case 'open-cal': ui.sheet = { type: 'cal' }; break;
      case 'open-trend': ui.sheet = { type: 'trend', id }; break;
      case 'open-eutext': ui.sheet = { type: 'eutext', id }; break;
      case 'open-sector-detail': ui.sheet = { type: 'sector', id }; break;
      case 'open-firm': ui.sheet = { type: 'firm', id }; break;
      case 'ent-tab': ui.entTab = id; resetMainScroll(); break;
      case 'bud-span': ui.budSpan = id; break;
      case 'en-build': case 'en-open': ui.overlay = 'energy'; ui.sheet = null; break;
      case 'ov-close': ui.overlay = null; break;
      case 'ov-close-bg': if (e.target !== el) return; ui.overlay = null; break;
      case 'en-n': ui.enN = +id; break;
      case 'en-go': { const r = M.gridBuild(S, id, ui.enN || 1); if (!r.ok) toast(r.error); else { toast('Chantier lancé : mise en service en ' + M.quarterLabel(r.P.ready) + '.'); ui.enBuild = null; } save(); break; }
      case 'en-cancel': M.gridCancel(S, +id); save(); break;
      case 'en-coal': { const r = M.gridCloseCoal(S); toast(r.ok ? 'Fermeture du charbon programmée.' : r.error); save(); break; }
      case 'en-goal': { const g = S.grid.goal; if (id === 'share') M.gridSetGoal(S, Math.round((g.share + +el.dataset.v) * 20) / 20, g.year); else M.gridSetGoal(S, g.share, g.year + +el.dataset.v); save(); break; }
      case 'en-noop': return;
      case 'parl-tab': ui.parlTab = id; resetMainScroll(); break;
      case 'trend-act': { const k = el.dataset.k; if (k === 'eu') ui.sheet = { type: 'eutext', id }; else if (k === 'fil') ui.sheet = { type: 'fil', id }; else if (k === 'ent') { ui.view = 'entreprises'; ui.entTab = id; } else ui.sheet = { type: 'policy', id }; save(); resetMainScroll(); break; }
      case 'go-power': ui.view = 'monde'; ui.mondeTab = 'puissance'; ui.sheet = null; resetMainScroll(); break;
      case 'pw-via': M.pwSet(S, id, 'via', el.dataset.v); save(); break;
      case 'pw-goal': M.pwSet(S, id, 'goal', el.dataset.g || null); save(); break;
      case 'pw-nego': { const r = M.pwNegoOpen(S, id, ui.pwGoal, el.dataset.via, el.dataset.t); if (!r.ok) toast(r.error); ui.pwGoal = null; save(); resetMainScroll(); break; }
      case 'pw-act': { const r = M.pwNegoAct(S, id); if (r && r.error) toast(r.error); save(); break; }
      case 'pw-tariff': { const r = M.pwTariff(S, id, el.dataset.via); if (!r.ok) toast(r.error); else toast(r.outcome === 'cede' ? 'Ils cèdent : rapport de force gagné.' : r.outcome === 'eu_no' ? 'Le Conseil de l’Union ne vous suit pas.' : r.outcome === 'esc' ? 'Escalade : ils étendent leurs surtaxes.' : 'Ils ripostent.'); save(); break; }
      case 'pw-lift': M.pwLift(S, id); save(); break;
      case 'pw-lever': { const r = M.pwLever(S, id, el.dataset.l); toast(r.ok ? 'Mesure prise.' : r.error); save(); break; }
      case 'leg-focus': ui.legFocus = id ? +id : null; break;
      case 'leg-dep': { const r = M.legDeposit(S, id); if (!r.ok) toast(r.error); else { toast('Texte déposé : il passe en commission.'); ui.legFocus = r.T.n; } save(); break; }
      case 'leg-withdraw': M.legWithdraw(S, +el.dataset.n); ui.legFocus = null; save(); break;
      case 'nat-law': { const r = M.natPropose(S, id); if (!r.ok) toast(r.error); else ui.modals.push({ type: 'natVote', result: r }); save(); break; }
      case 'eu-init': { const r = M.euInitiative(S, id); if (!r.ok) toast(r.error || 'Impossible.'); else toast(r.cancelled ? 'Texte retiré de l’ordre du jour.' : 'Texte inscrit au prochain Conseil de l’Union.'); save(); break; }
      case 'go-trade': ui.view = 'entreprises'; ui.entTab = 'commerce'; ui.sheet = null; resetMainScroll(); break;
      case 'monde-tab': ui.mondeTab = id; break;
      case 'open-actor': ui.sheet = { type: 'actor', id }; break;
      case 'pays-tab': ui.paysTab = id; break;
      case 'terr-layer': ui.terrLayer = id; break;
      case 'terr-metric': ui.terrMetric = id; break;
      case 'invest-city': ui.investCity = id; ui.mapSel = { t: 'offer' }; ui.atlasLayer = 'economie'; break;
      case 'atlas-layer': ui.atlasLayer = id; ui.mapSel = null; ui.mapPanel = null; break;
      case 'map-sel': {
        const t0 = el.dataset.t;
        if (ui.build && ui.build.type && t0 === 'city') { const B0 = M.BUILD[ui.build.type]; if (!ui.build.a || (!B0.link && ui.build.a)) ui.build = { type: ui.build.type, a: id }; else if (B0.link && !ui.build.b) ui.build.b = id; else ui.build = { type: ui.build.type, a: id }; break; }
        ui.mapSel = { t: t0, id }; ui.mapPanel = null; break; }
      case 'map-clear': ui.mapSel = null; ui.mapPanel = null; ui.build = null; break;
      case 'map-feed': ui.feedOpen = !ui.feedOpen; break;
      case 'map-panel': ui.mapPanel = ui.mapPanel === id ? null : id; ui.build = null; ui.mapSel = null; ui.hotNew = null; break;
      case 'map-build': ui.build = ui.build ? null : {}; ui.mapPanel = null; ui.mapSel = null; if (ui.build) ui.atlasLayer = ui.atlasLayer === 'politique' ? 'transports' : ui.atlasLayer; break;
      case 'build-type': ui.build = { type: id || null }; if (id === 'digue') ui.atlasLayer = 'climat'; break;
      case 'map-ports': ui.mapSel = { t: 'ports' }; ui.mapPanel = null; ui.build = null; ui.atlasLayer = 'transports'; break;
      case 'build-here': ui.build = { type: id, a: el.dataset.c }; ui.mapSel = null; if (id === 'digue') ui.atlasLayer = 'climat'; break;
      case 'build-go': { const b = ui.build || {}; const r = M.buildLaunch(S, b.type, b.a, b.b); if (r && r.error) toast(r.error); else if (r && r.ok) { toast('Chantier lancé.'); ui.build = null; ui.mapSel = { t: 'build', id: r.id }; } save(); break; }
      case 'map-zoom': { const A = atlasGeo(), v = atlasVB(A); if (id === 'reset') ui.mapVB = null; else { const k = id === 'in' ? 1 / 1.4 : 1.4; atlasZoomAt(null, k, v.x + v.w / 2, v.y + v.h / 2); } break; }
      case 'map-poll': ui.pollOpen = !ui.pollOpen; break;
      case 'map-focus-city': { const c = M.geoOf().cities.find(x => x.id === id); if (c) atlasFocus(c.lon, c.lat, atlasGeo().W / 3); break; }
      case 'map-focus': atlasFocus(+el.dataset.lon, +el.dataset.lat, atlasGeo().W / 2.2); break;
      case 'hot-go': { const HH = atlasHot(M.territoryStats(S), M.buildStats(S)), kk2 = (el.dataset.k || '').split(':'), h = HH[kk2[0]] ? HH[kk2[0]][+kk2[1]] : null; if (!h) break; if (h.act) { ui.sheet = { type: 'policy', id: h.id }; break; } if (h.layer) ui.atlasLayer = h.layer; ui.mapPanel = null; ui.mapSel = h.sel; const fc = h.focus ? M.geoOf().cities.find(c => c.id === h.focus) : h.sel && h.sel.t === 'city' ? M.geoOf().cities.find(c => c.id === h.sel.id) : null; if (fc) atlasFocus(fc.lon, fc.lat, atlasGeo().W / 2); break; }
      case 'guide-done': ui.guideDone = true; try { localStorage.setItem('mandat-guide', '1'); } catch (e) { /* stockage indisponible */ } break;
      case 'adv-go': ui.build = { type: el.dataset.t, a: el.dataset.a, b: el.dataset.b || null }; ui.mapPanel = null; ui.mapSel = null; { const c = M.geoOf().cities.find(x => x.id === el.dataset.a); if (c) atlasFocus(c.lon, c.lat); } break;
      case 'replay-next': clearTimeout(replayTimer); replayTick(); return;
      case 'replay-stop': clearTimeout(replayTimer); ui.replay = null; break;
      case 'invest-aid': ui.investAid = +id; break;
      case 'invest-open': ui.view = 'entreprises'; break;
      case 'invest-go': { const r = M.investChoose(S, id, ui.investAid ?? 0.5); if (r && r.error) toast(r.error); else if (r && r.ok) toast(r.won ? 'L’investisseur a choisi votre site !' : 'L’investisseur est parti ailleurs.'); ui.investCity = null; save(); break; }
      case 'fam-edit': ui.famEdit = !ui.famEdit; break;
      case 'fam-look': M.famSetLook(S, id, el.dataset.v); save(); break;
      case 'fam-rename': M.famRename(S); save(); break;
      case 'fam-want': M.famWant(S, id); save(); break;
      case 'fam-meet': { const r = M.famMeet(S, +id); if (r && r.error) toast(r.error); save(); break; }
      case 'fam-propose': { const r = M.famPropose(S); if (r && r.error) toast(r.error); else if (r && r.ok) toast(r.yes ? 'Elle a dit oui !'.replace('Elle', S.fam.spouse.sex === 'f' ? 'Elle' : 'Il') : 'Pas encore…'); save(); break; }
      case 'fam-time': { const r = M.famTime(S); if (r && r.error) toast(r.error); else toast('Une soirée loin des dossiers : le stress retombe.'); save(); break; }
      case 'fam-public': { const r = M.famPublic(S); if (r && r.error) toast(r.error); save(); break; }
      case 'fam-toggle': M.famToggle(S, id); save(); break;
      case 'fam-school': M.famSchool(S, id, el.dataset.v); save(); break;
      case 'open-mix': ui.overlay = 'energy'; ui.sheet = null; break;
      case 'prog-toggle': { const r = M.programToggle(S, id); if (r && !r.ok && r.error) toast(r.error); save(); break; }
      case 'ss-vote': { const r = M.ssVote(S, ui.ondam ?? 0.025, el.dataset.mode); if (r.error) toast(r.error); else toast(r.passed ? 'Loi de financement de la Sécurité sociale adoptée.' : 'Loi de financement rejetée.'); ui.ondam = 0.025; save(); break; }
      case 'camp': { const r = M.campaignSet(S, id, +el.dataset.d); if (r && r.error) toast(r.error); save(); break; }
      case 'camp-theme': M.campaignTheme(S, id); save(); break;
      case 'camp-fund': { const r = M.campaignFund(S); if (r && r.error) toast(r.error); save(); break; }
      case 'stat-tab': ui.statTab = id; break;
      case 'stat-theme': ui.statTheme = id; break;
      case 'stat-toggle': { const arr = ui[el.dataset.kind]; const i = arr.indexOf(id); if (i >= 0) arr.splice(i, 1); else arr.push(id); break; }
      case 'reshuffle': ui.sheet = { type: 'reshuffle', id }; break;
      case 'appoint': { const r = M.appointMinister(S, el.dataset.cat, id); if (!r.ok) toast(r.error); else { ui.sheet = null; toast('Nomination effectuée.'); save(); } break; }
      default: return;
    }
    render();
  });
  // pendant le glissement : étiquette seulement ; au relâchement : prévisions complètes
  document.addEventListener('input', e => {
    const el = e.target;
    if (el.dataset.action === 'custom-name') { ui.setup.custom.name = el.value || 'Mon parti'; return; }
    if (el.dataset.action === 'custom-short') { ui.setup.custom.short = el.value; return; }
    if (el.dataset.action === 'sl') { const lab = (el.closest('.sl') || el.closest('.eo-sl') || el.parentElement).querySelector('.sl-v, .eo-tg'); if (lab) lab.textContent = fmtSL(el.dataset.fmt, +el.value); if (el.classList.contains('eo-bi')) { const lo = +el.min, rng = +el.max - lo, z = -lo / rng * 100, p = (+el.value - lo) / rng * 100; el.style.setProperty('--a', Math.min(z, p).toFixed(1) + '%'); el.style.setProperty('--b', Math.max(z, p).toFixed(1) + '%'); el.classList.toggle('neg', +el.value < 0); } el.style.setProperty('--fill', ((el.value - el.min) / (el.max - el.min) * 100).toFixed(1) + '%'); return; }
    if (el.dataset.action === 'pdraft') { const lab = el.closest('.lever').querySelector('.lev-val b'); if (lab) lab.textContent = M.fmtNum(+el.value, +el.dataset.step) + el.dataset.unit; return; }
    if (el.dataset.action === 'lev') { const lab = el.closest('.lever').querySelector('.lev-val b'); if (lab) lab.textContent = M.fmtLev(el.dataset.lid, +el.value); return; }
    if (el.dataset.action === 'cideo' || el.dataset.action === 'cong') { const lab = el.parentElement.querySelector('.axis-top .num'); if (lab) lab.textContent = (el.value > 0 ? '+' : '') + nf1.format(el.value / 10); return; }
    if (el.dataset.action !== 'draft') return;
    const lab = app.querySelector('.slider-val');
    if (lab) lab.textContent = (+el.value * 10) + ' %';
  });
  document.addEventListener('change', e => {
    const el = e.target;
    if (el.id === 'node-select') { ui.node = el.value; render(); return; }
    if (el.dataset.action === 'ctr-visite') { M.ctrSet(S, 'visite', el.checked ? 1 : 0); save(); render(); return; }
    if (el.dataset.action === 'fi-us') { M.fiSet(S, 'us', el.checked ? 1 : 0); save(); render(); return; }
    if (el.dataset.action === 'sl') {
      const k = el.dataset.k, f = el.dataset.f, v = +el.value; let r;
      if (k === 'leg') r = M.legSet(S, +el.dataset.n, f, v);
      if (k === 'pw') r = M.pwSet(S, el.dataset.pid, f, v);
      if (k === 'eu') r = M.euInitEffort(S, v);
      if (k === 'fil') r = M.filSet(S, f, v);
      if (k === 'euc') { if (f === 'stance') ui.euStance = v > 0 ? 'pour' : v < 0 ? 'contre' : 'abstention'; if (f === 'ver') ui.euVer = v; if (f === 'effort') ui.euEffort = v; r = { ok: true }; }
      if (k === 'mff') r = M.mffSet(S, f, v);
      if (k === 'wp') r = M.wpSet(S, el.dataset.pid, f, v);
      if (k === 'flow') r = M.flowSet(S, el.dataset.pid, +f, v);
      if (k === 'flown') r = M.flowNSet(S, el.dataset.pid, +f, v);
      if (k === 'ct') { ui.ct.money = v; r = { ok: true }; }
      if (k === 'oppl') r = M.oppSetLine(S, v);
      if (k === 'noir') r = M.noirSet(S, f, v);
      if (k === 'med') r = M.medSet(S, f, v);
      if (k === 'ctr') r = M.ctrSet(S, f, v);
      if (k === 'rens') r = M.rensSet(S, f, v);
      if (k === 'ord') r = M.ordSet(S, f, v);
      if (k === 'fi') r = M.fiSet(S, f, v);
      if (k === 'pat') r = M.patSet(S, f, v);
      if (k === 'eg') r = M.egSet(S, f, v);
      if (k === 'tal') r = M.talSet(S, f, v);
      if (k === 'mer') r = M.merSet(S, f, v);
      if (k === 'flowx') r = M.flowXSet(S, el.dataset.pid, +f, v);
      if (k === 'wpg') { const g = S.wp.goal; r = f === 'rank' ? M.wpSetGoal(S, v, g.year) : M.wpSetGoal(S, g.rank || M.wpStats(S).me.rank, v); }
      if (k === 'pty') r = M.partySet(S, f, v);
      if (k === 'duo') r = M.duoSet(S, f, v);
      if (k === 'cm') r = M.councilSet(S, f, v);
      else if (k === 'sm') r = M.summitSet(S, f, v);
      else if (k === 'grid') { if (f === 'shield') r = M.gridSetShield(S, v); else if (f === 'goalShare') r = M.gridSetGoal(S, v, S.grid.goal.year); else if (f === 'goalYear') r = M.gridSetGoal(S, S.grid.goal.share, v); else r = M.gridSetRate(S, f, v); }
      if (r && r.error) toast(r.error);
      save(); render(); const again = document.getElementById(el.id); if (again) again.focus();
      return;
    }
    if (el.dataset.action === 'pdraft') {
      const id = el.dataset.id; const v = M.snapPol(id, M.polLvl(id, +el.value));
      if (Math.abs(v - S.pol[id]) < 1e-9) delete ui.draft[id]; else ui.draft[id] = v;
      render(); const again = document.getElementById(el.id); if (again) again.focus();
      return;
    }
    if (el.dataset.action === 'lev') {
      const h = el.dataset.host; (ui.levDraft[h] = ui.levDraft[h] || {})[el.dataset.lid] = +el.value; render();
      const again = document.getElementById(el.id); if (again) again.focus();
      return;
    }
    if (el.dataset.action === 'cideo' || el.dataset.action === 'cong') {
      const target = el.dataset.action === 'cideo' ? ui.setup.custom.ideo : ui.congress;
      target[el.dataset.axis] = +el.value / 10; render();
      const again = document.getElementById(el.id); if (again) again.focus();
      return;
    }
    if (el.dataset.action !== 'draft') return;
    const id = el.dataset.id;
    const v = +el.value / 10;
    if (Math.abs(v - S.pol[id]) < 1e-9) delete ui.draft[id]; else ui.draft[id] = v;
    render();
    const again = document.getElementById('r-' + id);
    if (again) again.focus();
  });
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    if (ui.overlay) { ui.overlay = null; render(); }
    else if (ui.sheet) { ui.sheet = null; render(); }
    else if (ui.modals[0] && (ui.modals[0].type === 'menu' || ui.modals[0].type === 'memo')) { ui.modals.shift(); render(); }
  });

  render();
})();
