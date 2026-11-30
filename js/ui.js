/* Mandat — interface. Rendu par chaînes HTML + délégation d’événements. */
(function () {
  'use strict';
  const M = window.MANDAT;
  const D = M.data;
  const SAVE_KEY = 'mandat-save-v1';

  // ------------------------------------------------------------------ état d’interface
  let S = null;
  const ui = {
    view: 'tableau', node: 'ind:economie', cat: 'all', open: null, draft: {}, drawer: null, modals: [],
    setup: { partyId: 'centre', difficulty: 'normal', promises: ['chomage'] }, toast: null
  };

  // ------------------------------------------------------------------ utilitaires
  const app = document.getElementById('app');
  const nf0 = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 });
  const nf1 = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const pct = (v, d = 0) => (d ? nf1 : nf0).format(v * 100) + ' %';
  const md = v => nf0.format(v) + ' Md€';
  const sign = (v, f) => (v > 0 ? '+' : v < 0 ? '−' : '±') + f(Math.abs(v));
  const lvlClass = v => v < 0.35 ? 'lv-bad' : v < 0.55 ? 'lv-mid' : 'lv-good';
  const toneOf = v => v > 0.004 ? 'good' : v < -0.004 ? 'bad' : 'muted';
  const remaining = () => M.TERM - (S.turn % M.TERM);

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
    const n = Math.max(2, ...series.map(s => s.values.length));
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
      const pts = s.values.map((v, i) => `${x(i).toFixed(1)},${y(Math.max(min, Math.min(max, v))).toFixed(1)}`);
      if (s.area) g += `<path d="M${pts[0]} L${pts.join(' L')} L${x(s.values.length - 1)},${y(min)} L${x(0)},${y(min)} Z" fill="${s.color}" opacity=".12"/>`;
      g += `<polyline points="${pts.join(' ')}" fill="none" stroke="${s.color}" stroke-width="${s.w || 2.2}" stroke-linejoin="round" stroke-linecap="round"/>`;
      const last = s.values.length - 1;
      g += `<circle cx="${x(last)}" cy="${y(s.values[last])}" r="4" fill="${s.color}"/>`;
    });
    return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(opt.label || 'Graphique')}">${g}</svg>`;
  }

  function sparkline(values, color) {
    const W = 120, H = 26;
    if (values.length < 2) return '';
    const mn = Math.min(...values) - 0.02, mx = Math.max(...values) + 0.02;
    const pts = values.map((v, i) => `${(i / (values.length - 1) * W).toFixed(1)},${(H - (v - mn) / (mx - mn) * H).toFixed(1)}`).join(' ');
    return `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" style="width:100%;height:22px;display:block" aria-hidden="true"><polyline points="${pts}" fill="none" stroke="${color}" stroke-width="1.6" vector-effect="non-scaling-stroke"/></svg>`;
  }

  function hemicycle(factions) {
    const rows = 9, R0 = 120, R1 = 280, cx = 300, cy = 300;
    const radii = Array.from({ length: rows }, (_, i) => R0 + (R1 - R0) * i / (rows - 1));
    const total = M.SEATS;
    const sumR = radii.reduce((a, r) => a + r, 0);
    let counts = radii.map(r => Math.round(total * r / sumR));
    counts[rows - 1] += total - counts.reduce((a, c) => a + c, 0);
    const seats = [];
    radii.forEach((r, i) => {
      for (let k = 0; k < counts[i]; k++) {
        const a = Math.PI - Math.PI * (k / (counts[i] - 1));
        seats.push({ a, x: cx + r * Math.cos(a), y: cy - r * Math.sin(a) });
      }
    });
    seats.sort((p, q) => q.a - p.a);
    const order = [...factions].sort((a, b) => (M.PARTY[a.id].ideo.econ + M.PARTY[a.id].ideo.social * 0.3) - (M.PARTY[b.id].ideo.econ + M.PARTY[b.id].ideo.social * 0.3));
    let idx = 0, g = '';
    order.forEach(f => {
      for (let k = 0; k < f.seats && idx < seats.length; k++, idx++) {
        const s = seats[idx];
        g += `<circle cx="${s.x.toFixed(1)}" cy="${s.y.toFixed(1)}" r="6.2" fill="${f.color}" ${f.role === 'opposition' ? 'opacity=".55"' : ''}/>`;
      }
    });
    const gov = factions.filter(f => f.role !== 'opposition').reduce((a, f) => a + f.seats, 0);
    g += `<text x="${cx}" y="${cy - 30}" text-anchor="middle" font-size="54" font-weight="800">${gov}</text>`;
    g += `<text x="${cx}" y="${cy - 6}" text-anchor="middle" font-size="15" fill="var(--muted)" style="fill:var(--muted)">sièges de la majorité · ${M.MAJORITY} requis</text>`;
    return `<svg class="hemi" viewBox="0 0 600 310" role="img" aria-label="Composition du Parlement">${g}</svg>`;
  }

  // ------------------------------------------------------------------ rendu : bandeau
  function header() {
    const fin = M.finances(S);
    const h = S.history;
    const prev = h.length > 1 ? h[h.length - 2].poll : S.poll;
    const dp = S.poll - prev;
    const ratio = S.debt / S.gdp;
    return `
    <header class="band"><div class="wrap gutter band-inner">
      <div class="brand"><b>Mandat</b><span>${esc(M.quarterLabel(S.turn))} · mandat ${S.term}</span></div>
      <div class="ticker">
        <div class="tick hero"><span class="k">Intentions de vote</span><span class="v ${dp > 0.002 ? 'up' : dp < -0.002 ? 'down' : ''}">${pct(S.poll, 1)}<small>${Math.abs(dp) > 0.0005 ? sign(dp * 100, v => nf1.format(v)) : ''}</small></span></div>
        <div class="tick"><span class="k">Capital politique</span><span class="v">${nf0.format(S.capital)}</span></div>
        <div class="tick"><span class="k">Solde budgétaire</span><span class="v ${fin.balance < 0 ? 'down' : 'up'}">${sign(fin.balance, md)}</span></div>
        <div class="tick"><span class="k">Dette / PIB</span><span class="v ${ratio > 1.3 ? 'down' : ''}">${pct(ratio)}</span></div>
        <div class="tick"><span class="k">Élection dans</span><span class="v">${remaining()}<small>trim.</small></span></div>
      </div>
      <div class="band-actions">
        <button class="icon-btn" data-action="menu" aria-label="Menu de la partie">Partie</button>
        <button class="btn-end" data-action="end-turn" ${S.gameOver ? 'disabled' : ''}>Fin du trimestre</button>
      </div>
    </div></header>`;
  }

  const TABS = [
    { id: 'tableau', name: 'Tableau de bord' },
    { id: 'lois', name: 'Lois' },
    { id: 'opinion', name: 'Opinion' },
    { id: 'budget', name: 'Budget' },
    { id: 'parlement', name: 'Parlement' },
    { id: 'gouvernement', name: 'Gouvernement' },
    { id: 'reseau', name: 'Causes & effets' },
    { id: 'journal', name: 'Journal' }
  ];
  function tabs() {
    return `<nav class="tabs" aria-label="Sections"><div class="wrap gutter tabs-inner" role="tablist">${TABS.map(t =>
      `<button class="tab" role="tab" aria-selected="${ui.view === t.id}" data-action="view" data-id="${t.id}">${t.name}${t.id === 'lois' && S.bills.length ? `<span class="pill accent">${S.bills.length}</span>` : ''}</button>`).join('')}</div></nav>`;
  }

  // ------------------------------------------------------------------ vue : tableau de bord
  function viewTableau() {
    const { t } = M.targets(S);
    const h = S.history;
    const marks = S.elections.map(e => ({ i: h.findIndex(x => x.turn === e.turn), label: 'Élection' })).filter(m => m.i >= 0);
    const xl = h.map((x, i) => ({ i, label: x.turn % 4 === 0 ? String(2027 + x.turn / 4) : '' })).filter(l => l.label);
    const sits = Object.keys(S.situations).map(id => M.SIT[id]);
    const prom = M.promiseStatus(S);
    const sample = M.voterSample(S, 300);
    const col = sc => sc > 0.15 ? 'var(--good)' : sc > 0 ? 'color-mix(in srgb, var(--good) 45%, var(--line))' : sc > -0.15 ? 'color-mix(in srgb, var(--bad) 45%, var(--line))' : 'var(--bad)';
    const supporters = sample.filter(v => v.score > 0).length;

    return `<div class="view">
      <div class="cols">
        <section class="panel">
          <div class="hero-poll">
            <div><div class="label">Intentions de vote</div><div class="big">${nf1.format(S.poll * 100)}<small>%</small></div></div>
            <div class="small muted">Il faut plus de 50 % des suffrages exprimés à l’élection, dans ${remaining()} trimestre${remaining() > 1 ? 's' : ''}. La ligne pointillée marque la majorité.</div>
          </div>
          <div style="margin-top:12px">${lineChart([{ values: h.map(x => x.poll), color: 'var(--accent)', area: true }], { min: 0.2, max: 0.8, ref: 0.5, ticks: [0.2, 0.35, 0.5, 0.65, 0.8], fmt: v => Math.round(v * 100) + '%', markers: marks, xlabels: xl, label: 'Évolution des intentions de vote' })}</div>
        </section>
        <section class="panel">
          <div class="panel-head"><h3>Le pays en 300 citoyens</h3><span class="pill">${supporters} vous soutiennent</span></div>
          <div class="mosaic" aria-label="Chaque point est un électeur, coloré selon son opinion">${sample.map(v => `<i style="background:${col(v.score)}" title="${esc(v.groups.map(g => M.GRP[g].name).join(', '))}"></i>`).join('')}</div>
          <div class="legend"><span><i style="background:var(--good)"></i>Convaincu</span><span><i style="background:color-mix(in srgb, var(--good) 45%, var(--line))"></i>Plutôt pour</span><span><i style="background:color-mix(in srgb, var(--bad) 45%, var(--line))"></i>Plutôt contre</span><span><i style="background:var(--bad)"></i>Hostile</span></div>
        </section>
      </div>

      <section class="panel">
        <div class="panel-head"><h3>Indicateurs nationaux</h3><p>Le repère bleu indique où l’indicateur se dirige avec vos politiques actuelles. Cliquez pour voir pourquoi.</p></div>
        <div class="ind-grid">${D.INDICATORS.map(i => {
          const v = S.ind[i.id], tg = t[i.id], d = tg - v;
          const arrow = d > 0.01 ? '▲ en hausse' : d < -0.01 ? '▼ en baisse' : '■ stable';
          return `<button class="ind" data-action="explain-ind" data-id="${i.id}">
            <div class="top"><span class="name">${esc(i.name)}</span><span class="val">${Math.round(v * 100)}</span></div>
            <div class="meter ${lvlClass(v)}"><i style="width:${v * 100}%"></i><b style="left:calc(${tg * 100}% - 1px)"></b></div>
            ${sparkline(h.map(x => x.ind[i.id]), 'var(--muted)')}
            <span class="trend ${d > 0.01 ? 'good' : d < -0.01 ? 'bad' : 'muted'}">${arrow}</span>
          </button>`;
        }).join('')}</div>
      </section>

      <div class="cols">
        <section class="panel">
          <div class="panel-head"><h3>Situations en cours</h3></div>
          ${sits.length ? `<div class="sits">${sits.map(s => `<button class="sit ${s.bad ? 'bad' : 'good'}" data-action="explain-sit" data-id="${s.id}"><b>${esc(s.name)}</b><span class="small">${esc(s.text)}</span><span class="small link">Voir l’évolution</span></button>`).join('')}</div>`
            : '<p class="muted small">Aucune crise ni embellie notable. Les situations apparaissent quand un indicateur franchit un seuil critique.</p>'}
        </section>
        <section class="panel">
          <div class="panel-head"><h3>Promesses de campagne</h3><span class="small muted">Jugées à l’élection</span></div>
          ${prom.length ? prom.map(p => `<div class="promise"><div class="row"><b class="small">${esc(p.name)}</b><span class="pill ${p.kept ? 'good' : 'warn'}">${p.kept ? 'Tenue' : 'À tenir'}</span></div>
            <div class="meter ${p.kept ? 'lv-good' : 'lv-mid'}"><i style="width:${p.progress * 100}%"></i></div><span class="small muted">${esc(p.goal)}</span></div>`).join('')
            : '<p class="muted small">Aucune promesse en cours. Une promesse tenue rassure ses électeurs, une promesse rompue les détourne de vous.</p>'}
        </section>
      </div>
    </div>`;
  }

  // ------------------------------------------------------------------ vue : lois
  function viewLois() {
    const cats = [{ id: 'all', name: 'Toutes' }, ...D.CATEGORIES];
    const list = D.POLICIES.filter(p => ui.cat === 'all' || p.cat === ui.cat);
    return `<div class="view">
      ${S.bills.length ? `<section class="panel"><div class="panel-head"><h3>Ordre du jour du Parlement</h3><p>Votés à la fin du trimestre. Retirer un projet rembourse son capital.</p></div>
        <div class="agenda">${S.bills.map(b => {
          const sup = M.billSupport(S, b.id, b.to, { negotiate: b.negotiate });
          return `<div class="agenda-item"><div><b>${esc(M.POL[b.id].name)}</b> <span class="num small">${Math.round(b.from * 100)} → ${Math.round(b.to * 100)} %</span><br>
            <span class="small muted">${b.force ? 'Passage en force : adoption garantie' : `Chances d’adoption : <b>${pct(sup.prob)}</b>${b.negotiate ? ' · négociée' : ''}`}</span></div>
            <button class="btn sm" data-action="withdraw" data-id="${b.id}">Retirer</button></div>`;
        }).join('')}</div></section>` : ''}
      <section class="panel">
        <div class="panel-head"><h3>Politiques publiques</h3><span class="pill cap">Capital disponible : ${nf0.format(S.capital)}</span></div>
        <div class="filters" style="margin-bottom:14px">${cats.map(c => `<button class="chip" aria-pressed="${ui.cat === c.id}" data-action="cat" data-id="${c.id}">${esc(c.name)}</button>`).join('')}</div>
        <div class="policy-list">${list.map(policyCard).join('')}</div>
      </section>
    </div>`;
  }

  function policyCard(p) {
    const lvl = S.pol[p.id], eff = S.eff[p.id];
    const open = ui.open === p.id;
    const queued = S.bills.find(b => b.id === p.id);
    const money = lvl === 0 ? '<span class="muted">inactif</span>' : p.revenue ? `<span class="good">+${md(p.revenue * lvl * S.gdp / M.GDP0)}</span>` : p.cost ? `<span>−${md(p.cost * lvl * S.gdp / M.GDP0)}</span>` : '<span class="muted">sans coût</span>';
    const inProgress = Math.abs(lvl - eff) > 0.01;
    return `<article class="policy ${open ? 'open' : ''} ${queued ? 'queued' : ''}">
      <button class="policy-row" data-action="open" data-id="${p.id}" aria-expanded="${open}">
        <span class="t"><b>${esc(p.name)} ${queued ? '<span class="pill accent">au vote</span>' : ''}</b><span>${esc(p.desc)}</span></span>
        <span class="lvl"><span class="meter"><i style="width:${eff * 100}%"></i><b style="left:calc(${lvl * 100}% - 1px)"></b></span>
          <small><span>${lvl === 0 ? 'Inexistant' : 'Niveau ' + Math.round(lvl * 100) + ' %'}</span><span>${inProgress ? 'effet ' + Math.round(eff * 100) + ' %' : ''}</span></small></span>
        <span class="money">${money}<br><span class="muted">par an</span></span>
      </button>
      ${open ? editor(p) : ''}
    </article>`;
  }

  function editor(p) {
    const cur = S.pol[p.id];
    const queued = S.bills.find(b => b.id === p.id);
    if (queued) return `<div class="editor"><p class="small">Un projet de loi sur ce sujet est déjà inscrit à l’ordre du jour (${Math.round(queued.from * 100)} → ${Math.round(queued.to * 100)} %). Retirez-le pour le modifier.</p></div>`;
    const to = ui.draft[p.id] ?? cur;
    const changed = Math.abs(to - cur) > 1e-9;
    let fc = '';
    if (changed) {
      const pv = M.preview(S, p.id, to);
      const indRows = Object.entries(pv.ind).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]));
      const grpRows = Object.entries(pv.grp).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]));
      const fxRow = (label, v, scale) => {
        const w = Math.min(50, Math.abs(v) / scale * 50);
        return `<div class="fx"><span>${esc(label)}</span><span class="bar2"><i style="${v >= 0 ? `left:50%;width:${w}%;background:var(--good)` : `right:50%;width:${w}%;background:var(--bad)`}"></i></span><span class="num ${toneOf(v)}">${sign(v * 100, x => nf0.format(x))}</span></div>`;
      };
      const sup = pv.support;
      const strip = sup.factions.map(f => `<i style="width:${f.seats * f.p / M.SEATS * 100}%;background:${f.color}" title="${esc(f.name)}"></i>`).join('');
      const negoCost = pv.cost + M.NEGOTIATE_COST, forceCost = pv.cost + M.FORCE_COST;
      fc = `<div class="forecast">
        <div><div class="label">Effets à terme</div><div class="fx-list">${indRows.map(([k, v]) => fxRow(M.IND[k].name, v, 0.12)).join('') || '<span class="small muted">Aucun effet direct</span>'}</div>
          <p class="small muted" style="margin-top:6px">${p.lag < 0.25 ? 'Effet lent : plusieurs années.' : p.lag < 0.5 ? 'Effet en quelques trimestres.' : 'Effet rapide.'}</p></div>
        <div><div class="label">Réactions immédiates</div><div class="fx-list">${grpRows.map(([k, v]) => fxRow(M.GRP[k].name, v, 0.2)).join('') || '<span class="small muted">Indifférence générale</span>'}</div>
          <p class="small" style="margin-top:6px">Sondage estimé : <b class="${toneOf(pv.pollDelta)}">${sign(pv.pollDelta * 100, v => nf1.format(v))} pt</b></p></div>
        <div class="vote-box"><div class="label">Parlement</div>
          <div class="vote-strip">${strip}</div>
          <p class="small">Voix attendues : <b class="num">${nf0.format(sup.yes)}</b> / ${M.MAJORITY} requises<br>Chances d’adoption : <b>${pct(sup.prob)}</b></p>
          <p class="small">Budget : <b class="${toneOf(pv.money)}">${sign(pv.money, md)}</b> par an</p>
        </div>
      </div>
      <div class="actions">
        <button class="btn primary" data-action="propose" data-id="${p.id}" ${pv.cost > S.capital ? 'disabled' : ''}>Déposer le projet · ${pv.cost} capital</button>
        <button class="btn" data-action="propose-nego" data-id="${p.id}" ${negoCost > S.capital ? 'disabled' : ''} title="Concessions aux groupes parlementaires : plus de chances d’adoption">Négocier · ${negoCost}</button>
        <button class="btn danger" data-action="propose-force" data-id="${p.id}" ${forceCost > S.capital ? 'disabled' : ''} title="Adoption sans vote. Abîme la confiance et la fidélité de votre parti, et peut provoquer une motion de censure.">Passer en force · ${forceCost}</button>
        <button class="link" data-action="reset-draft" data-id="${p.id}">Annuler</button>
      </div>`;
    }
    const m = S.cabinet[p.cat];
    const pop = M.policyPopularity(S, p.id);
    const fxNow = Object.entries(p.fx).map(([k, w]) => ({ k, now: w * S.eff[p.id], fin: w * cur }));
    const info = `<div class="pol-info">
      <div><div class="label">Ministre</div><p class="small"><b>${esc(m.name)}</b> · compétence ${pct(m.comp)}<br><span class="muted">${m.comp > 0.6 ? 'Applique vite et négocie à bas prix.' : m.comp < 0.45 ? 'Mesures lentes à produire leurs effets, lois plus chères.' : 'Ministre correct.'}</span></p></div>
      <div><div class="label">Avis des électeurs</div>
        <div class="vote-strip opinion-strip"><i style="width:${pop.pro * 100}%;background:var(--good)"></i><i style="width:${(1 - pop.pro - pop.con) * 100}%;background:var(--line)"></i><i style="width:${pop.con * 100}%;background:var(--bad)"></i></div>
        <p class="small"><span class="good">${pct(pop.pro)} favorables</span> · <span class="bad">${pct(pop.con)} opposés</span></p></div>
      <div><div class="label">Effet actuel → effet final</div><div class="fx-list">${fxNow.map(f => `<div class="fx fx-now"><span>${esc(M.IND[f.k].name)}</span><span class="num ${toneOf(f.now)}">${sign(f.now * 100, x => nf0.format(x))}</span><span class="num ${toneOf(f.fin)}">→ ${sign(f.fin * 100, x => nf0.format(x))}</span></div>`).join('')}</div>
        <button class="link" data-action="explore" data-id="pol:${p.id}" style="margin-top:6px">Voir dans le réseau</button></div>
    </div>`;
    return `<div class="editor">
      ${info}
      <div><label class="label" for="r-${p.id}">Nouveau niveau</label>
        <div class="slider-row"><span class="small muted">Actuel ${Math.round(cur * 100)} %</span>
          <input type="range" id="r-${p.id}" min="0" max="10" step="1" value="${Math.round(to * 10)}" data-action="draft" data-id="${p.id}">
          <span class="num">${Math.round(to * 100)} %</span></div>
        <div class="steps"><span>Supprimé</span><span>Maximal</span></div></div>
      ${fc || '<p class="small muted">Déplacez le curseur pour préparer un projet de loi et voir ses effets prévus.</p>'}
    </div>`;
  }

  // ------------------------------------------------------------------ vue : opinion
  function viewOpinion() {
    const pl = M.poll(S);
    const share = M.voters(S.seed).share;
    const rows = D.GROUPS.map(g => ({ g, a: pl.byGroup[g.id], s: share[g.id], m: S.mood[g.id] })).sort((a, b) => b.a - a.a);
    return `<div class="view"><section class="panel">
      <div class="panel-head"><h3>Groupes d’électeurs</h3><p>Chaque citoyen appartient à plusieurs groupes. Barre = part du groupe prête à voter pour vous. Cliquez pour comprendre.</p></div>
      <div class="group label" style="pointer-events:none"><span>Groupe</span><span class="share">Pop.</span><span>Soutien</span><span style="text-align:right">Humeur</span></div>
      <div class="groups">${rows.map(r => `<button class="group" data-action="explain-grp" data-id="${r.g.id}">
        <span class="n">${esc(r.g.name)}</span><span class="share num small muted">${pct(r.s)}</span>
        <span class="appr"><i style="width:${r.a * 100}%;background:${r.a >= 0.5 ? 'var(--good)' : 'var(--bad)'}"></i></span>
        <span class="num small ${r.m > 0.02 ? 'good' : r.m < -0.02 ? 'bad' : 'muted'}" style="text-align:right">${pct(r.a)}</span>
      </button>`).join('')}</div>
      <p class="small muted" style="margin-top:12px">Participation estimée : ${pct(pl.turnout)}. Les électeurs mécontents ou enthousiastes votent davantage que les indifférents. L’usure du pouvoir rend chaque trimestre un peu plus exigeant.</p>
    </section></div>`;
  }

  // ------------------------------------------------------------------ vue : budget
  const PALETTE = ['#1D3DCC', '#3D8BD9', '#2FA36B', '#E5A53A', '#D94A64', '#7B5BD6', '#2BB3B1', '#9AA3B2'];
  function viewBudget() {
    const fin = M.finances(S);
    const top = (lines, n) => { const a = lines.slice(0, n); const rest = lines.slice(n).reduce((s, l) => s + l.value, 0); if (rest > 0) a.push({ name: 'Autres', value: rest }); return a; };
    const rev = top(fin.lines.revenue, 6), sp = top(fin.lines.spending, 7);
    const maxT = Math.max(fin.revenue, fin.spending);
    const bar = (items, total) => `<div class="stackbar" style="width:${total / maxT * 100}%">${items.map((l, i) => `<i style="width:${l.value / total * 100}%;background:${PALETTE[i % PALETTE.length]}" title="${esc(l.name)} : ${md(l.value)}"></i>`).join('')}</div>`;
    const lines = items => `<div class="lines">${items.map((l, i) => `<div class="line"><span><i style="display:inline-block;width:9px;height:9px;border-radius:2px;background:${PALETTE[i % PALETTE.length]};margin-right:6px"></i>${esc(l.name)}</span><span class="num">${md(l.value)}</span></div>`).join('')}</div>`;
    const h = S.history;
    return `<div class="view">
      <div class="kpis">
        <div class="kpi"><div class="label">Recettes / an</div><div class="v">${md(fin.revenue)}</div></div>
        <div class="kpi"><div class="label">Dépenses / an</div><div class="v">${md(fin.spending)}</div></div>
        <div class="kpi"><div class="label">Solde</div><div class="v ${fin.balance < 0 ? 'bad' : 'good'}">${sign(fin.balance, md)}</div><div class="small muted">${pct(fin.balance / S.gdp, 1)} du PIB</div></div>
        <div class="kpi"><div class="label">Dette publique</div><div class="v">${md(S.debt)}</div><div class="small muted">${pct(S.debt / S.gdp)} du PIB</div></div>
        <div class="kpi"><div class="label">Taux d’emprunt</div><div class="v">${nf1.format(fin.rate * 100)}&#8239;%</div><div class="small muted">${md(fin.interest)} d’intérêts</div></div>
        <div class="kpi"><div class="label">PIB</div><div class="v">${md(S.gdp)}</div></div>
      </div>
      <div class="cols">
        <section class="panel"><div class="panel-head"><h3>Recettes et dépenses</h3><p>Montants annuels au rythme actuel.</p></div>
          <div class="budget-bars"><div><div class="label">Recettes</div>${bar(rev, fin.revenue)}</div><div><div class="label">Dépenses</div>${bar(sp, fin.spending)}</div></div>
          <div class="cols" style="margin-top:16px"><div><h4 class="label" style="margin-bottom:6px">Recettes</h4>${lines(rev)}</div><div><h4 class="label" style="margin-bottom:6px">Dépenses</h4>${lines(sp)}</div></div>
        </section>
        <section class="panel"><div class="panel-head"><h3>Dette / PIB</h3></div>
          ${lineChart([{ values: h.map(x => x.debtRatio), color: 'var(--bad)', area: true }], { min: 0.6, max: 1.8, ref: 1.55, ticks: [0.6, 1, 1.4, 1.8], fmt: v => Math.round(v * 100) + '%', label: 'Dette sur PIB' })}
          <p class="small muted" style="margin-top:8px">Au-delà de 90 %, chaque point de dette renchérit vos emprunts. Au-delà de 155 % (pointillés), les marchés paniquent. Les entrepreneurs, conservateurs et retraités surveillent la dette de près.</p>
        </section>
      </div>
    </div>`;
  }

  // ------------------------------------------------------------------ vue : parlement
  function viewParlement() {
    const fs = M.factions(S);
    const roleName = { gouvernement: 'Votre parti', coalition: 'Partenaire de coalition', opposition: 'Opposition' };
    const loy = S.loyalty;
    return `<div class="view"><div class="cols">
      <section class="panel"><div class="panel-head"><h3>Assemblée nationale</h3><span class="small muted">${M.SEATS} sièges</span></div>
        ${hemicycle(fs)}
        <div class="factions" style="margin-top:12px">${fs.map(f => `<div class="faction"><span class="sw" style="background:${f.color}"></span><span><b>${esc(f.name)}</b><br><span class="small muted">${roleName[f.role]}</span></span><span class="num">${f.seats}</span><span class="pill ${f.role === 'opposition' ? '' : 'accent'}">${f.role === 'opposition' ? 'contre' : 'majorité'}</span></div>`).join('')}</div>
      </section>
      <div class="stack">
        <section class="panel"><div class="panel-head"><h3>Discipline de votre parti</h3><span class="pill ${loy > 0.6 ? 'good' : loy > 0.4 ? 'warn' : 'bad'}">${pct(loy)}</span></div>
          <div class="meter ${loy > 0.6 ? 'lv-good' : loy > 0.4 ? 'lv-mid' : 'lv-bad'}"><i style="width:${loy * 100}%"></i></div>
          <p class="small muted" style="margin-top:10px">Vos députés vous suivent tant que vous êtes populaire et fidèle à la ligne du parti. Les lois contraires à votre idéologie, les échecs et les passages en force les éloignent. Si la discipline et la popularité s’effondrent ensemble, l’opposition déposera une motion de censure.</p>
        </section>
        <section class="panel"><div class="panel-head"><h3>Projets en attente</h3></div>
          ${S.bills.length ? S.bills.map(b => { const sup = M.billSupport(S, b.id, b.to, { negotiate: b.negotiate }); return `<div class="line"><span>${esc(M.POL[b.id].name)}</span><span class="num">${b.force ? 'forcé' : pct(sup.prob)}</span></div>`; }).join('') : '<p class="small muted">Aucun projet inscrit. Préparez-en un dans l’onglet Lois.</p>'}
        </section>
      </div>
    </div></div>`;
  }

  // ------------------------------------------------------------------ vue : gouvernement
  const initials = n => n.split(' ').map(x => x[0]).join('');
  const AV = ['#1D3DCC', '#2FA36B', '#D94A64', '#E5A53A', '#7B5BD6', '#2BB3B1', '#C0603A'];
  function avatar(m) {
    const h = [...m.name].reduce((a, c) => a + c.charCodeAt(0), 0);
    return `<span class="avatar" style="background:${AV[h % AV.length]}" aria-hidden="true">${esc(initials(m.name))}</span>`;
  }
  function gauge(label, v) {
    return `<div class="gauge"><span class="small muted">${label}</span><span class="meter ${lvlClass(v)}"><i style="width:${v * 100}%"></i></span><span class="num small">${Math.round(v * 100)}</span></div>`;
  }
  function viewGouvernement() {
    return `<div class="view"><section class="panel">
      <div class="panel-head"><h3>Le gouvernement</h3><p>Un ministre compétent applique plus vite les lois de son domaine et les fait voter à moindre coût. Un ministre déloyal peut démissionner avec fracas.</p></div>
      <div class="cabinet">${D.MINISTRIES.map(mi => {
        const m = S.cabinet[mi.id];
        return `<article class="minister">
          <div class="who">${avatar(m)}<div><div class="label">${esc(mi.name)}</div><b>${esc(m.name)}</b><div class="small muted">En poste depuis ${esc(M.quarterLabel(m.since))}</div></div></div>
          ${gauge('Compétence', m.comp)}${gauge('Loyauté', m.loyalty)}
          <p class="small"><span class="muted">Proche des :</span> ${m.sympathy.map(g => esc(M.GRP[g].name)).join(', ')}</p>
          <button class="btn sm" data-action="reshuffle" data-id="${mi.id}">Remplacer · ${M.RESHUFFLE_COST} capital</button>
        </article>`;
      }).join('')}</div>
    </section></div>`;
  }
  function reshuffleDrawer(cat) {
    const mi = D.MINISTRIES.find(x => x.id === cat);
    const cur = S.cabinet[cat];
    const list = [...S.candidates].sort((a, b) => b.comp - a.comp);
    return `<div><div class="label">Remaniement</div><h2>${esc(mi.name)}</h2></div>
      <p class="small">Remplacer <b>${esc(cur.name)}</b> (compétence ${pct(cur.comp)}, loyauté ${pct(cur.loyalty)}) fâchera un peu les groupes qui lui sont proches : ${cur.sympathy.map(g => esc(M.GRP[g].name)).join(', ')}.</p>
      <div class="cand-list">${list.map(c => `<div class="cand">${avatar(c)}<div style="min-width:0"><b>${esc(c.name)}</b>${gauge('Compétence', c.comp)}${gauge('Loyauté', Math.min(1, c.loyalty + 0.15))}<p class="small muted">Proche des ${c.sympathy.map(g => esc(M.GRP[g].name)).join(', ')}</p></div>
        <button class="btn sm primary" data-action="appoint" data-cat="${cat}" data-id="${c.id}" ${S.capital < M.RESHUFFLE_COST ? 'disabled' : ''}>Nommer</button></div>`).join('')}</div>`;
  }

  // ------------------------------------------------------------------ vue : réseau de causes
  function nodeLabel(key) {
    const [t, id] = key.split(':');
    return t === 'ind' ? M.IND[id].name : t === 'pol' ? M.POL[id].name : t === 'grp' ? M.GRP[id].name : M.SIT[id].name;
  }
  const TYPE_NAME = { ind: 'Indicateur', pol: 'Politique', grp: 'Groupe d’électeurs', sit: 'Situation' };
  function viewReseau() {
    const g = M.graph(S, ui.node);
    const [t] = ui.node.split(':');
    const max = Math.max(0.05, ...g.causes.map(c => Math.abs(c.value)), ...g.effects.map(c => Math.abs(c.value)));
    const item = (c, side) => {
      const w = Math.min(100, Math.abs(c.value) / max * 100);
      const tone = c.value > 0.002 ? 'good' : c.value < -0.002 ? 'bad' : 'muted';
      const pot = c.weight != null && Math.abs(c.value) < 0.002 ? `<span class="edge-note">${c.trigger ? (c.weight < 0 ? 'se déclenche si l’indicateur chute' : 'se déclenche si l’indicateur monte') : 'force ' + Math.round(Math.abs(c.weight) * 100) + (c.weight > 0 ? ' (+)' : ' (−)')}</span>` : '';
      const fin = c.final != null && Math.abs(c.final - c.value) > 0.003 ? `<span class="edge-note">final ${sign(c.final * 100, x => nf0.format(x))}</span>` : '';
      const tag = c.key ? 'button' : 'div';
      return `<${tag} class="edge ${side} ${tone}" ${c.key ? `data-action="node" data-id="${c.key}"` : ''}>
        <span class="edge-name">${esc(c.name)}</span>
        <span class="edge-bar"><i style="width:${w}%"></i></span>
        <span class="num small ${tone}">${sign(c.value * 100, x => nf0.format(x))}</span>${pot}${fin}${c.note ? `<span class="edge-note">${esc(c.note)}</span>` : ''}
      </${tag}>`;
    };
    const opts = [
      ['Indicateurs', D.INDICATORS.map(i => ['ind:' + i.id, i.name])],
      ['Politiques', D.POLICIES.map(p => ['pol:' + p.id, p.name])],
      ['Groupes', D.GROUPS.map(p => ['grp:' + p.id, p.name])],
      ['Situations', D.SITUATIONS.map(p => ['sit:' + p.id, p.name])]
    ];
    const val = t === 'sit' ? (g.node.active ? 'En cours' : 'Inactive') : t === 'grp' ? sign(S.mood[ui.node.split(':')[1]] * 100, x => nf0.format(x)) : Math.round(g.node.value * 100) + (t === 'pol' ? ' %' : '');
    return `<div class="view"><section class="panel">
      <div class="panel-head"><h3>Causes & effets</h3>
        <label class="small">Aller à <select id="node-select">${opts.map(([lab, list]) => `<optgroup label="${lab}">${list.map(([k, n]) => `<option value="${k}" ${k === ui.node ? 'selected' : ''}>${esc(n)}</option>`).join('')}</optgroup>`).join('')}</select></label></div>
      <p class="small muted" style="margin-bottom:14px">Valeurs en points, au trimestre actuel. Cliquez sur une cause ou un effet pour remonter la chaîne.</p>
      <div class="network">
        <div class="side"><div class="label">Causes</div>${g.causes.map(c => item(c, 'in')).join('') || '<p class="small muted">Aucune cause modélisée.</p>'}</div>
        <div class="core"><div class="label">${TYPE_NAME[t]}</div><h2>${esc(g.node.name)}</h2><div class="core-val">${val}</div><p class="small muted">${esc(g.node.desc)}</p>
          ${t === 'pol' ? `<button class="btn sm" data-action="goto-policy" data-id="${ui.node.split(':')[1]}">Modifier cette politique</button>` : ''}
          ${t === 'sit' ? `<button class="btn sm" data-action="explain-sit" data-id="${ui.node.split(':')[1]}">Voir l’évolution</button>` : ''}</div>
        <div class="side"><div class="label">Effets</div>${g.effects.map(c => item(c, 'out')).join('') || '<p class="small muted">Aucun effet direct.</p>'}</div>
      </div>
    </section></div>`;
  }

  // ------------------------------------------------------------------ situation : historique et seuils
  function sitDrawer(id) {
    const x = M.SIT[id];
    const w = x.watch;
    const h = S.history;
    let chart = '';
    if (w) {
      const vals = h.map(r => w.key === 'debtRatio' ? r.debtRatio : w.key === 'greve' ? (r.greve ?? 0) : r.ind[w.key]);
      const lo = Math.min(w.on, w.off, ...vals), hi = Math.max(w.on, w.off, ...vals);
      const pad = (hi - lo) * 0.25 + 0.02;
      const min = lo - pad, max = hi + pad;
      const thrLine = (v, color) => ({ values: vals.map(() => v), color, w: 1.4 });
      chart = lineChart([thrLine(w.on, 'var(--bad)'), thrLine(w.off, 'var(--good)'), { values: vals, color: 'var(--accent)', area: false }],
        { min, max, ticks: [min, (min + max) / 2, max], fmt: v => w.key === 'greve' ? nf1.format(v) : Math.round(v * 100) + '%', h: 200, label: 'Historique' });
    }
    const label = w ? (w.key === 'debtRatio' ? 'Dette / PIB' : w.key === 'greve' ? 'Humeur cumulée des agents publics et ouvriers' : M.IND[w.key].name) : '';
    const active = S.situations[id] !== undefined;
    return `<div><div class="label">Situation · ${active ? 'en cours' : 'inactive'}</div><h2>${esc(x.name)}</h2></div>
      <p class="small">${esc(x.text)}</p>
      ${w ? `<div><h3 style="margin-bottom:6px">${esc(label)}</h3>${chart}
        <div class="legend"><span><i style="background:var(--accent)"></i>Valeur</span><span><i style="background:var(--bad)"></i>Seuil de déclenchement</span><span><i style="background:var(--good)"></i>Seuil de sortie</span></div></div>` : ''}
      <button class="btn" data-action="explore" data-id="sit:${id}">Voir ses causes et effets</button>`;
  }

  // ------------------------------------------------------------------ vue : journal
  function viewJournal() {
    return `<div class="view"><section class="panel"><div class="panel-head"><h3>Journal du gouvernement</h3></div>
      <div class="log">${S.log.map(l => `<div class="log-item ${l.type}"><span class="num small muted">${esc(M.quarterLabel(l.turn))}</span><span class="dot"></span><span>${esc(l.text)}</span></div>`).join('')}</div>
    </section></div>`;
  }

  // ------------------------------------------------------------------ tiroir d’explication
  function partsList(parts, scale) {
    const rows = parts.filter(p => p.kind !== 'base' && Math.abs(p.value) > 0.002).sort((a, b) => b.value - a.value);
    const base = parts.find(p => p.kind === 'base');
    return `<div class="parts">${rows.map(p => {
      const w = Math.min(50, Math.abs(p.value) / scale * 50);
      return `<div class="part"><span title="${esc(p.label)}">${esc(p.label)}</span><span class="bar2"><i style="${p.value >= 0 ? `left:50%;width:${w}%;background:var(--good)` : `right:50%;width:${w}%;background:var(--bad)`}"></i></span><span class="num small ${toneOf(p.value)}" style="text-align:right">${sign(p.value * 100, x => nf0.format(x))}</span></div>`;
    }).join('')}</div>${base ? `<p class="small muted">Tendance de fond du pays : ${nf0.format(base.value * 100)} pts.</p>` : ''}`;
  }
  function drawer() {
    if (!ui.drawer) return '';
    let body = '';
    if (ui.drawer.type === 'sit') {
      body = sitDrawer(ui.drawer.id);
    } else if (ui.drawer.type === 'reshuffle') {
      body = reshuffleDrawer(ui.drawer.id);
    } else if (ui.drawer.type === 'ind') {
      const i = M.IND[ui.drawer.id];
      const { t, parts } = M.targets(S);
      body = `<div><div class="label">Indicateur</div><h2>${esc(i.name)}</h2></div>
        <p class="small">${esc(i.desc)}</p>
        <div class="kpis"><div class="kpi"><div class="label">Aujourd’hui</div><div class="v">${Math.round(S.ind[i.id] * 100)}</div></div><div class="kpi"><div class="label">Se dirige vers</div><div class="v ${t[i.id] > S.ind[i.id] ? 'good' : 'bad'}">${Math.round(t[i.id] * 100)}</div></div></div>
        <div><h3 style="margin-bottom:8px">Ce qui le fait bouger</h3>${partsList(parts[i.id], 0.15)}</div>
        <button class="btn" data-action="explore" data-id="ind:${i.id}">Explorer ses causes et effets</button>
        <p class="small muted">Les indicateurs rejoignent leur cible d’environ 30 % de l’écart par trimestre. Une mesure récemment votée n’agit pas tout de suite à plein régime.</p>`;
    } else {
      const g = M.GRP[ui.drawer.id];
      const { parts } = M.moods(S);
      const pl = M.poll(S);
      const pol = D.POLICIES.filter(p => p.grp[g.id]).sort((a, b) => b.grp[g.id] - a.grp[g.id]);
      body = `<div><div class="label">Groupe d’électeurs</div><h2>${esc(g.name)}</h2></div>
        <div class="kpis"><div class="kpi"><div class="label">Soutien</div><div class="v">${pct(pl.byGroup[g.id])}</div></div><div class="kpi"><div class="label">Population</div><div class="v">${pct(M.voters(S.seed).share[g.id])}</div></div></div>
        <div><h3 style="margin-bottom:8px">Ce qui forge son humeur</h3>${partsList(parts[g.id], 0.3)}</div>
        <div><h3 style="margin-bottom:8px">Ses attentes</h3><p class="small"><b>Aime :</b> ${pol.filter(p => p.grp[g.id] > 0).map(p => esc(p.name)).join(', ') || '—'}</p><p class="small" style="margin-top:4px"><b>Rejette :</b> ${pol.filter(p => p.grp[g.id] < 0).map(p => esc(p.name)).join(', ') || '—'}</p>
        <p class="small" style="margin-top:4px"><b>Surveille :</b> ${Object.keys(g.w).map(k => esc(M.IND[k].name)).join(', ')}</p></div>
        <button class="btn" data-action="explore" data-id="grp:${g.id}">Explorer dans le réseau</button>`;
    }
    return `<div class="drawer-bg" data-action="close-drawer"></div><aside class="drawer" role="dialog" aria-modal="true" aria-label="Explications"><button class="btn sm close" data-action="close-drawer">Fermer</button>${body}</aside>`;
  }

  // ------------------------------------------------------------------ modales
  function modal() {
    const m = ui.modals[0];
    if (!m && S && S.dilemma) return dilemmaModal();
    if (!m) return '';
    let inner = '';
    if (m.type === 'report') inner = reportModal(m.report);
    if (m.type === 'election') inner = electionModal(m.result);
    if (m.type === 'promises') inner = promisesModal();
    if (m.type === 'gameover') inner = gameOverModal();
    if (m.type === 'menu') inner = menuModal();
    return `<div class="modal-bg"><div class="modal" role="dialog" aria-modal="true">${inner}</div></div>`;
  }
  function dilemmaModal() {
    const d = M.DIL[S.dilemma];
    return `<div class="modal-bg"><div class="modal" role="dialog" aria-modal="true" aria-labelledby="dl-t">
      <div class="kicker">Arbitrage · ${esc(M.quarterLabel(S.turn))}</div><h2 id="dl-t">${esc(d.title)}</h2><p>${esc(d.text)}</p>
      <div class="options">${d.options.map((o, i) => {
        const blocked = o.fx.capital && S.capital + o.fx.capital < 0;
        return `<button class="option" data-action="dilemma" data-i="${i}" ${blocked ? 'disabled' : ''}><b>${esc(o.label)}</b><span>${esc(o.hint)}${blocked ? ' · capital insuffisant' : ''}</span></button>`;
      }).join('')}</div></div></div>`;
  }
  function reportModal(r) {
    const moves = Object.entries(r.deltaInd).filter(([, v]) => Math.abs(v) >= 0.01).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).slice(0, 5);
    return `<div class="kicker">Bilan · ${esc(r.label)}</div><h2>Intentions de vote : ${pct(S.poll, 1)} <span class="${toneOf(r.deltaPoll)}" style="font-size:1.1rem">${sign(r.deltaPoll * 100, v => nf1.format(v))} pt</span></h2>
      ${r.votes.length ? `<div><div class="label" style="margin-bottom:6px">Votes au Parlement</div><ul class="clean report-list">${r.votes.map(v => `<li><span class="pill ${v.passed ? 'good' : 'bad'}">${v.passed ? 'Adoptée' : 'Rejetée'}</span> ${esc(v.name)} <span class="num small muted">${Math.round(v.from * 100)} → ${Math.round(v.to * 100)} %${v.yes != null ? ` · ${v.yes} voix` : ' · en force'}</span></li>`).join('')}</ul></div>` : ''}
      ${moves.length ? `<div><div class="label" style="margin-bottom:6px">Ce qui a bougé</div><ul class="clean report-list">${moves.map(([k, v]) => `<li>${esc(M.IND[k].name)} <b class="${toneOf(v)}">${sign(v * 100, x => nf0.format(x))}</b></li>`).join('')}</ul></div>` : ''}
      ${r.newSituations.length ? `<div class="sits">${r.newSituations.map(id => `<div class="sit ${M.SIT[id].bad ? 'bad' : 'good'}"><b>${esc(M.SIT[id].name)}</b><span class="small">${esc(M.SIT[id].text)}</span></div>`).join('')}</div>` : ''}
      ${r.censure ? `<p class="small"><b>Motion de censure</b> : ${r.censure.yes} voix pour, ${M.MAJORITY} requises. ${r.censure.passed ? 'Adoptée.' : 'Rejetée de justesse, la majorité se ressoude.'}</p>` : ''}
      ${r.resignations && r.resignations.length ? `<div><div class="label" style="margin-bottom:6px">Démissions</div><ul class="clean report-list">${r.resignations.map(x => `<li><span class="pill bad">Démission</span> ${esc(x.name)}, remplacé par ${esc(x.by)}</li>`).join('')}</ul></div>` : ''}
      <p class="small muted">Capital politique : +${nf0.format(r.capitalGain || 0)} ce trimestre.</p>
      <div class="actions"><button class="btn primary" data-action="close-modal">Continuer</button></div>`;
  }
  function electionModal(res) {
    return `<div class="kicker">Soirée électorale · ${esc(M.quarterLabel(res.turn - 1))}</div>
      <div class="result-big ${res.won ? 'good' : 'bad'}">${nf1.format(res.share * 100)}&#8239;%</div>
      <h2>${res.won ? 'Vous êtes reconduit pour un nouveau mandat.' : 'Les électeurs vous ont congédié.'}</h2>
      <p class="small muted">Participation : ${pct(res.turnout)}.</p>
      ${res.promises.length ? `<div><div class="label" style="margin-bottom:6px">Bilan des promesses</div><ul class="clean report-list">${res.promises.map(p => `<li><span class="pill ${p.kept ? 'good' : 'bad'}">${p.kept ? 'Tenue' : 'Rompue'}</span> ${esc(p.name)}</li>`).join('')}</ul></div>` : ''}
      ${res.won && res.seats ? `<p class="small">Nouvelle Assemblée : ${M.factions(S).map(f => `${esc(f.short)} ${f.seats}`).join(' · ')}</p>` : ''}
      <div class="actions"><button class="btn primary" data-action="close-modal">${res.won ? 'Préparer le mandat suivant' : 'Voir le bilan'}</button></div>`;
  }
  function promisesModal() {
    const sel = ui.setup.promises;
    return `<div class="kicker">Nouveau mandat</div><h2>Vos engagements pour les quatre ans à venir</h2>
      <p class="small muted">Choisissez jusqu’à trois promesses. Elles motivent dès maintenant les groupes concernés, mais une promesse rompue sera sanctionnée à l’élection.</p>
      <div class="options">${D.PROMISES.map(p => `<button class="option" aria-pressed="${sel.includes(p.id)}" data-action="toggle-promise" data-id="${p.id}" style="${sel.includes(p.id) ? 'border-color:var(--accent);background:var(--accent-soft)' : ''}"><b>${esc(p.name)}</b><span>${esc(p.goal)} · ${p.groups.map(g => esc(M.GRP[g].name)).join(', ')}</span></button>`).join('')}</div>
      <div class="actions"><button class="btn primary" data-action="confirm-promises">Engager ${sel.length} promesse${sel.length > 1 ? 's' : ''}</button></div>`;
  }
  function gameOverModal() {
    const g = S.gameOver;
    const terms = S.elections.filter(e => e.won).length;
    const why = g.reason === 'censure' ? `Votre gouvernement a été renversé par une motion de censure (${g.yes} voix).` : `Vous avez perdu l’élection avec ${pct(g.share, 1)} des voix.`;
    return `<div class="kicker">Fin de partie</div><h2>${esc(why)}</h2>
      <div class="kpis"><div class="kpi"><div class="label">Temps au pouvoir</div><div class="v">${(S.turn / 4).toLocaleString('fr-FR')} ans</div></div><div class="kpi"><div class="label">Réélections</div><div class="v">${terms}</div></div><div class="kpi"><div class="label">Lois adoptées</div><div class="v">${S.stats.billsPassed}</div></div><div class="kpi"><div class="label">Score</div><div class="v">${nf0.format(M.score(S))}</div></div></div>
      <div class="actions"><button class="btn primary" data-action="new-game">Nouvelle partie</button><button class="btn" data-action="close-modal">Revoir le pays</button></div>`;
  }
  function menuModal() {
    return `<div class="kicker">Partie</div><h2>${esc(M.PARTY[S.partyId].name)} · ${esc(M.DIFFICULTY[S.difficulty].label)}</h2>
      <p class="small muted">La partie est enregistrée automatiquement dans ce navigateur à chaque trimestre.</p>
      <div class="kpis"><div class="kpi"><div class="label">Score actuel</div><div class="v">${nf0.format(M.score(S))}</div></div><div class="kpi"><div class="label">Lois adoptées</div><div class="v">${S.stats.billsPassed}</div></div><div class="kpi"><div class="label">Lois rejetées</div><div class="v">${S.stats.billsFailed}</div></div></div>
      <div class="actions"><button class="btn primary" data-action="close-modal">Reprendre</button><button class="btn danger" data-action="new-game">Abandonner et recommencer</button></div>`;
  }

  // ------------------------------------------------------------------ écran d’accueil
  function startScreen() {
    const st = ui.setup;
    const saved = loadSave();
    return `<div class="start"><div class="wrap gutter">
      <div><div class="label" style="color:var(--band-muted)">Simulation politique</div><h1>Mandat</h1></div>
      <p class="lede">Vous dirigez le gouvernement d’une république de 60 millions d’habitants. <b>Chaque loi doit passer le Parlement, chaque euro se finance, et chaque électeur appartient à plusieurs groupes à la fois.</b> Tenez vos promesses, gardez votre majorité, et soyez réélu.</p>
      <div><h3>Votre parti</h3><div class="choice-grid">${D.PARTIES.map(p => `<button class="choice" aria-pressed="${st.partyId === p.id}" data-action="setup-party" data-id="${p.id}"><b><i style="background:${p.color}"></i>${esc(p.name)}</b><span>${esc(p.pitch)}</span></button>`).join('')}</div></div>
      <div><h3>Difficulté</h3><div class="choice-grid">${Object.entries(M.DIFFICULTY).map(([id, d]) => `<button class="choice" aria-pressed="${st.difficulty === id}" data-action="setup-diff" data-id="${id}"><b>${esc(d.label)}</b><span>Dette initiale ${Math.round(d.debt * 100)} % du PIB · ${d.start} de capital${id === 'difficile' ? ' · électeurs exigeants' : id === 'facile' ? ' · électeurs indulgents' : ''}</span></button>`).join('')}</div></div>
      <div><h3>Promesses de campagne · ${st.promises.length}/3</h3><div class="choice-grid">${D.PROMISES.map(p => `<button class="choice" aria-pressed="${st.promises.includes(p.id)}" data-action="setup-promise" data-id="${p.id}"><b>${esc(p.name)}</b><span>${esc(p.goal)}</span></button>`).join('')}</div></div>
      <div class="start-foot">
        <button class="btn-end" data-action="start">Prendre ses fonctions</button>
        ${saved && !saved.gameOver ? `<button class="ghost" data-action="resume">Reprendre la partie (${esc(M.quarterLabel(saved.turn))})</button>` : ''}
      </div>
      <div class="features">
        <div><b>Un vrai Parlement</b>Chaque projet est voté. Négociez, ou passez en force à vos risques.</div>
        <div><b>Des effets différés</b>Une école ne forme pas un ingénieur en un trimestre. Le jeu montre où va chaque indicateur.</div>
        <div><b>Tout est expliqué</b>Cliquez sur un indicateur ou un groupe : chaque cause est chiffrée.</div>
        <div><b>Des promesses qui engagent</b>Elles rapportent des soutiens tout de suite, et se paient à l’élection.</div>
      </div>
    </div></div>`;
  }

  // ------------------------------------------------------------------ rendu global
  const VIEWS = { gouvernement: viewGouvernement, reseau: viewReseau, tableau: viewTableau, lois: viewLois, opinion: viewOpinion, budget: viewBudget, parlement: viewParlement, journal: viewJournal };
  function render() {
    const scrollY = window.scrollY;
    if (!S) { app.innerHTML = startScreen(); renderToast(); return; }
    app.innerHTML = header() + tabs() + `<main class="wrap gutter">${VIEWS[ui.view]()}</main>` + drawer() + modal();
    const band = app.querySelector('.band');
    if (band) document.documentElement.style.setProperty('--band-h', band.offsetHeight + 'px');
    window.scrollTo(0, scrollY);
    renderToast();
  }
  function renderToast() {
    let el = document.getElementById('toast');
    if (!ui.toast) { if (el) el.remove(); return; }
    if (!el) { el = document.createElement('div'); el.id = 'toast'; el.className = 'toast'; el.setAttribute('role', 'status'); document.body.appendChild(el); }
    el.textContent = ui.toast;
  }

  // ------------------------------------------------------------------ actions
  function newGame() {
    S = M.createGame({ partyId: ui.setup.partyId, difficulty: ui.setup.difficulty, promises: ui.setup.promises });
    ui.view = 'tableau'; ui.modals = []; ui.drawer = null; ui.draft = {}; ui.open = null;
    save(); render(); window.scrollTo(0, 0);
  }
  function endTurn() {
    if (S.dilemma) { render(); return; }
    const r = M.endTurn(S);
    if (!r || r.error) { if (r && r.error) toast(r.error); return; }
    ui.draft = {};
    if (r.election) {
      ui.modals.push({ type: 'election', result: r.election });
      if (r.election.won) { ui.setup.promises = []; ui.modals.push({ type: 'promises' }); }
    } else {
      ui.modals.push({ type: 'report', report: r });
    }
    if (S.gameOver) ui.modals.push({ type: 'gameover' });
    save(); render();
  }
  function propose(id, opts) {
    const to = ui.draft[id];
    if (to == null) return;
    const res = M.proposeBill(S, id, to, opts);
    if (!res.ok) { toast(res.error); return; }
    delete ui.draft[id];
    toast(opts.force ? 'Projet inscrit : il sera adopté sans vote.' : 'Projet inscrit à l’ordre du jour.');
    save(); render();
  }

  document.addEventListener('click', e => {
    const el = e.target.closest('[data-action]');
    if (!el || el.disabled) return;
    const a = el.dataset.action, id = el.dataset.id;
    switch (a) {
      case 'setup-party': ui.setup.partyId = id; break;
      case 'setup-diff': ui.setup.difficulty = id; break;
      case 'setup-promise':
      case 'toggle-promise': {
        const p = ui.setup.promises; const i = p.indexOf(id);
        if (i >= 0) p.splice(i, 1); else if (p.length < 3) p.push(id); else toast('Trois promesses au maximum.');
        break;
      }
      case 'confirm-promises': M.setPromises(S, ui.setup.promises); ui.modals.shift(); save(); break;
      case 'start': newGame(); return;
      case 'resume': S = loadSave(); ui.modals = []; if (!S) toast('Sauvegarde illisible.'); break;
      case 'new-game': clearSave(); S = null; ui.modals = []; ui.drawer = null; ui.setup.promises = ['chomage']; window.scrollTo(0, 0); break;
      case 'menu': ui.modals.unshift({ type: 'menu' }); break;
      case 'view': ui.view = id; ui.drawer = null; window.scrollTo(0, 0); break;
      case 'cat': ui.cat = id; break;
      case 'open': ui.open = ui.open === id ? null : id; break;
      case 'reset-draft': delete ui.draft[id]; break;
      case 'propose': propose(id, {}); return;
      case 'propose-nego': propose(id, { negotiate: true }); return;
      case 'propose-force': propose(id, { force: true }); return;
      case 'withdraw': M.withdrawBill(S, id); save(); break;
      case 'end-turn': endTurn(); return;
      case 'dilemma': { const r = M.resolveDilemma(S, +el.dataset.i); if (r && !r.ok) toast(r.error); save(); break; }
      case 'close-modal': ui.modals.shift(); break;
      case 'explain-ind': ui.drawer = { type: 'ind', id }; break;
      case 'explain-grp': ui.drawer = { type: 'grp', id }; break;
      case 'close-drawer': ui.drawer = null; break;
      case 'explain-sit': ui.drawer = { type: 'sit', id }; break;
      case 'explore': ui.node = id; ui.view = 'reseau'; ui.drawer = null; ui.open = ui.open; window.scrollTo(0, 0); break;
      case 'node': ui.node = id; break;
      case 'goto-policy': ui.view = 'lois'; ui.cat = 'all'; ui.open = id; render(); { const el2 = document.querySelector(`[data-action=open][data-id="${id}"]`); if (el2) el2.scrollIntoView({ block: 'center' }); } return;
      case 'reshuffle': ui.drawer = { type: 'reshuffle', id }; break;
      case 'appoint': { const r = M.appointMinister(S, el.dataset.cat, id); if (!r.ok) toast(r.error); else { ui.drawer = null; toast('Nomination effectuée.'); save(); } break; }
      default: return;
    }
    render();
  });
  // pendant le glissement : on met juste à jour l'étiquette ; au relâchement : prévisions complètes
  document.addEventListener('input', e => {
    const el = e.target;
    if (el.dataset.action !== 'draft') return;
    const lab = el.parentElement.querySelector('.num');
    if (lab) lab.textContent = (+el.value * 10) + '\u202f%';
  });
  document.addEventListener('change', e => {
    const el = e.target;
    if (el.id === 'node-select') { ui.node = el.value; render(); return; }
    if (el.dataset.action !== 'draft') return;
    const id = el.dataset.id;
    const v = +el.value / 10;
    if (Math.abs(v - S.pol[id]) < 1e-9) delete ui.draft[id]; else ui.draft[id] = v;
    render();
    const again = document.getElementById('r-' + id);
    if (again) again.focus();
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && ui.drawer) { ui.drawer = null; render(); }
  });
  window.addEventListener('resize', () => {
    const band = document.querySelector('.band');
    if (band) document.documentElement.style.setProperty('--band-h', band.offsetHeight + 'px');
  });

  render();
})();
