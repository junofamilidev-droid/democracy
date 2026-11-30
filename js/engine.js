/* Mandat — moteur de simulation. Aucune dépendance au DOM : testable sous Node. */
(function (root) {
  'use strict';
  const D = (typeof module !== 'undefined' && module.exports) ? require('./data.js') : root.MANDAT_DATA;
  const { INDICATORS, LINKS, POLICIES, GROUPS, PARTIES, PROMISES, SITUATIONS, DILEMMAS, MINISTRIES, FIRST_NAMES, LAST_NAMES } = D;

  const VERSION = 3;
  const TERM = 16;           // trimestres par mandat
  const SEATS = 400;
  const MAJORITY = 201;
  const N_VOTERS = 1500;
  const GDP0 = 2600;         // Md€
  const OTHER_REVENUE = 700; // cotisations et recettes diverses (Md€/an, à PIB initial)
  const START_YEAR = 2027;

  const DIFFICULTY = {
    facile:    { label: 'Facile',    thr: -0.05, capital: 1.5, debt: 0.95, start: 26 },
    normal:    { label: 'Normal',    thr: 0,     capital: 0,   debt: 1.10, start: 20 },
    difficile: { label: 'Difficile', thr: 0.05,  capital: -1,  debt: 1.30, start: 14 }
  };

  const POL = Object.fromEntries(POLICIES.map(p => [p.id, p]));
  const GRP = Object.fromEntries(GROUPS.map(g => [g.id, g]));
  const IND = Object.fromEntries(INDICATORS.map(i => [i.id, i]));
  const PARTY = Object.fromEntries(PARTIES.map(p => [p.id, p]));
  const SIT = Object.fromEntries(SITUATIONS.map(s => [s.id, s]));
  const PROM = Object.fromEntries(PROMISES.map(p => [p.id, p]));
  const DIL = Object.fromEntries(DILEMMAS.map(d => [d.id, d]));

  // --------------------------------------------------------------------------- utilitaires
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const sigmoid = x => 1 / (1 + Math.exp(-x));
  const round = (v, d = 2) => Math.round(v * 10 ** d) / 10 ** d;

  function rng(state) { // mulberry32, renvoie [valeur, nouvel état]
    let t = (state + 0x6D2B79F5) | 0;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
    return [((r ^ (r >>> 14)) >>> 0) / 4294967296, t];
  }
  function rand(s) { const [v, n] = rng(s.rngState); s.rngState = n; return v; }
  function gauss(s) { const u = Math.max(1e-9, rand(s)), v = rand(s); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }
  function normCdf(x) { // approximation d’Abramowitz-Stegun
    const t = 1 / (1 + 0.2316419 * Math.abs(x));
    const d = 0.3989423 * Math.exp(-x * x / 2);
    const p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
    return x > 0 ? 1 - p : p;
  }
  function similarity(a, b) {
    return ((a.econ || 0) * (b.econ || 0) + (a.social || 0) * (b.social || 0) + (a.eco || 0) * (b.eco || 0)) / 2;
  }
  function quarterLabel(turn) {
    return `T${(turn % 4) + 1} ${START_YEAR + Math.floor(turn / 4)}`;
  }

  // --------------------------------------------------------------------------- électeurs
  const voterCache = {};
  function voters(seed) {
    if (voterCache[seed]) return voterCache[seed];
    const s = { rngState: seed ^ 0x9e3779b9 };
    const out = [];
    for (let i = 0; i < N_VOTERS; i++) {
      const g = new Set();
      const r = rand(s);
      const age = r < 0.2 ? 'jeune' : r < 0.44 ? 'retraite' : 'actif';
      if (age === 'jeune') g.add('jeunes');
      if (age === 'retraite') g.add('retraites');
      let job = null;
      if (age !== 'retraite') {
        const j = rand(s);
        job = j < 0.09 ? 'entrepreneurs' : j < 0.32 ? 'fonctionnaires' : j < 0.62 ? 'ouvriers' : 'autre';
        if (age === 'jeune' && job === 'entrepreneurs' && rand(s) < 0.6) job = 'ouvriers';
        if (job !== 'autre') g.add(job);
      }
      const cm = { entrepreneurs: 0.5, fonctionnaires: 0.6, ouvriers: 0.12, autre: 0.85 };
      const pCm = age === 'retraite' ? 0.5 : (age === 'jeune' ? 0.35 : cm[job]);
      if (rand(s) < pCm) g.add('classeMoyenne');
      const pPre = job === 'entrepreneurs' ? 0 : job === 'ouvriers' ? 0.28 : age === 'jeune' ? 0.22 : 0.08;
      if (rand(s) < pPre) { g.add('precaires'); g.delete('classeMoyenne'); }
      if (rand(s) < 0.22) g.add('ruraux');
      const pCons = age === 'retraite' ? 0.45 : age === 'jeune' ? 0.15 : 0.28;
      const pProg = age === 'jeune' ? 0.42 : age === 'retraite' ? 0.18 : 0.28;
      const id = rand(s);
      const ruralBoost = g.has('ruraux') ? 0.12 : 0;
      if (id < pCons + ruralBoost) g.add('conservateurs');
      else if (id < pCons + ruralBoost + pProg) g.add('progressistes');
      const pEco = (age === 'jeune' ? 0.22 : 0.09) + (g.has('progressistes') ? 0.12 : 0) - (g.has('conservateurs') ? 0.06 : 0);
      if (rand(s) < pEco) g.add('ecologistes');
      if (g.size === 0) g.add('classeMoyenne');
      out.push({ groups: [...g], bias: gauss(s) * 0.24 });
    }
    // part de la population dans chaque groupe
    const share = Object.fromEntries(GROUPS.map(gr => [gr.id, 0]));
    out.forEach(v => v.groups.forEach(id => share[id]++));
    Object.keys(share).forEach(k => share[k] /= out.length);
    voterCache[seed] = { list: out, share };
    return voterCache[seed];
  }

  // --------------------------------------------------------------------------- finances
  function finances(s) {
    const scale = s.gdp / GDP0;
    const revScale = Math.pow(scale, 1.15);
    const lines = { revenue: [], spending: [] };
    let revenue = 0, spending = 0;
    POLICIES.forEach(p => {
      const lvl = s.pol[p.id];
      if (p.revenue) { const v = p.revenue * lvl * revScale; revenue += v; lines.revenue.push({ id: p.id, name: p.name, value: v }); }
      if (p.cost) {
        let v = p.cost * lvl * scale;
        if (p.id === 'chomage') v *= clamp(1.5 - s.ind.emploi, 0.6, 1.4);
        spending += v; lines.spending.push({ id: p.id, name: p.name, value: v });
      }
    });
    const other = OTHER_REVENUE * revScale;
    revenue += other; lines.revenue.push({ id: '_autres', name: 'Cotisations & recettes diverses', value: other });
    const base = s.baseSpend * scale;
    spending += base; lines.spending.push({ id: '_base', name: 'Fonctionnement de l’État & Sécurité sociale', value: base });
    const r = rate(s);
    const interest = s.debt * r;
    spending += interest; lines.spending.push({ id: '_interets', name: 'Intérêts de la dette', value: interest });
    lines.revenue.sort((a, b) => b.value - a.value);
    lines.spending.sort((a, b) => b.value - a.value);
    return { revenue, spending, balance: revenue - spending, interest, rate: r, lines };
  }
  function rate(s) {
    const ratio = s.debt / s.gdp;
    let r = 0.02 + 0.04 * Math.max(0, ratio - 0.9);
    s.ratePremiums.forEach(p => { r += p.value; });
    if (s.situations.crise_dette) r += SIT.crise_dette.rate;
    if (hasTrait(s, 'markets')) r += 0.008;
    if (hasTrait(s, 'business')) r -= 0.004;
    if (hasTrait(s, 'isolated')) r += 0.003;
    return Math.max(0.005, r);
  }

  // --------------------------------------------------------------------------- indicateurs
  function indicatorParts(s, includeBase = true) {
    const parts = Object.fromEntries(INDICATORS.map(i => [i.id, []]));
    if (includeBase) INDICATORS.forEach(i => parts[i.id].push({ kind: 'base', label: 'Tendance de fond', value: s.indBase[i.id] }));
    POLICIES.forEach(p => {
      Object.entries(p.fx).forEach(([k, w]) => {
        const v = w * s.eff[p.id];
        if (Math.abs(v) > 1e-6) parts[k].push({ kind: 'policy', id: p.id, label: p.name, value: v });
      });
    });
    LINKS.forEach(l => parts[l.to].push({ kind: 'link', id: l.from, label: IND[l.from].name, value: l.w * (s.ind[l.from] - 0.5) }));
    Object.keys(s.situations).forEach(id => {
      const sit = SIT[id];
      Object.entries(sit.fx || {}).forEach(([k, v]) => parts[k].push({ kind: 'situation', id, label: sit.name, value: v }));
    });
    const ratio = s.debt / s.gdp;
    const defRatio = s.lastBalance / s.gdp;
    parts.economie.push({ kind: 'macro', label: 'Relance budgétaire', value: clamp(-defRatio * 1.2, -0.06, 0.08) });
    parts.economie.push({ kind: 'macro', label: 'Poids de la dette', value: -0.25 * Math.max(0, ratio - 1.0) });
    parts.confiance.push({ kind: 'macro', label: 'Poids de la dette', value: -0.15 * Math.max(0, ratio - 1.2) });
    parts.confiance.push({ kind: 'macro', label: 'Promesses tenues / rompues', value: s.promiseTrust || 0 });
    if (hasTrait(s, 'citizen')) parts.confiance.push({ kind: 'policy', id: 'participation', label: 'Démocratie participative (savoir-faire du parti)', value: 0.06 * s.eff.participation });
    if (s.calibrated && hasTrait(s, 'isolated')) parts.economie.push({ kind: 'macro', label: 'Isolement diplomatique', value: -0.02 });
    return parts;
  }
  function targets(s) {
    const parts = indicatorParts(s);
    const t = {};
    INDICATORS.forEach(i => { t[i.id] = clamp(parts[i.id].reduce((a, p) => a + p.value, 0), 0.02, 0.98); });
    return { t, parts };
  }

  // --------------------------------------------------------------------------- humeur des groupes
  const IND_SENS = 1.6;
  const DEBT_SENS = { entrepreneurs: 0.6, conservateurs: 0.45, retraites: 0.3, classeMoyenne: 0.3, ruraux: 0.15 };
  function moodParts(s) {
    const parts = Object.fromEntries(GROUPS.map(g => [g.id, []]));
    GROUPS.forEach(g => {
      parts[g.id].push({ kind: 'base', label: 'Humeur de fond', value: s.groupBase[g.id] });
      Object.entries(g.w).forEach(([k, w]) => parts[g.id].push({ kind: 'ind', id: k, label: IND[k].name, value: w * (s.ind[k] - 0.5) * IND_SENS }));
      if (DEBT_SENS[g.id]) parts[g.id].push({ kind: 'debt', label: 'Niveau de la dette', value: -DEBT_SENS[g.id] * (hasTrait(s, 'spender') && (g.id === 'entrepreneurs' || g.id === 'retraites') ? 1.3 : 1) * (s.debt / s.gdp - 1) });
    });
    POLICIES.forEach(p => Object.entries(p.grp).forEach(([gid, w]) => {
      const v = w * s.pol[p.id];
      if (Math.abs(v) > 1e-6) parts[gid].push({ kind: 'policy', id: p.id, label: p.name, value: v });
    }));
    if (hasTrait(s, 'rural')) parts.ruraux.push({ kind: 'policy', id: 'taxe_carbone', label: 'Taxe carbone (méfiance envers votre parti)', value: -0.15 * s.pol.taxe_carbone });
    Object.keys(s.situations).forEach(id => Object.entries(SIT[id].grp || {}).forEach(([gid, v]) => parts[gid].push({ kind: 'situation', id, label: SIT[id].name, value: v })));
    Object.entries(s.moodTemp).forEach(([gid, v]) => { if (Math.abs(v) > 0.003) parts[gid].push({ kind: 'event', label: 'Événements récents', value: v }); });
    Object.values(s.cabinet || {}).forEach(m => m.sympathy.forEach(gid => parts[gid].push({ kind: 'minister', id: m.id, label: 'Ministre : ' + m.name, value: 0.04 })));
    s.promises.forEach(pid => PROM[pid].groups.forEach(gid => parts[gid].push({ kind: 'promise', id: pid, label: 'Promesse : ' + PROM[pid].name, value: 0.06 })));
    return parts;
  }
  function moods(s) {
    const parts = moodParts(s);
    const m = {};
    GROUPS.forEach(g => { m[g.id] = clamp(parts[g.id].reduce((a, p) => a + p.value, 0), -1, 1); });
    return { m, parts };
  }

  // --------------------------------------------------------------------------- sondages
  function threshold(s) {
    return DIFFICULTY[s.difficulty].thr + Math.min(0.06, 0.0025 * s.turn);
  }
  // affinité de chaque groupe : étiquette du parti + politique réellement menée + mobilisation de la base
  function partyAffinity(s) {
    const party = PARTY[s.partyId];
    const pos = govPosition(s);
    const wide = hasTrait(s, 'wide');
    const coh = coherence(s);
    const w = honeymoon(s);
    const mob = 0.10 * (coh - 0.5) * w * (hasTrait(s, 'base') ? 2 : 1);
    return Object.fromEntries(GROUPS.map(g => {
      const label = similarity(g.ideo, party.ideo);
      let a = (wide ? 0.05 : 0.10) * label + (wide ? 0.15 : 0.10) * similarity(g.ideo, pos);
      if (label > 0.12) a += mob;
      return [g.id, a];
    }));
  }
  function affinityParts(s, gid) {
    const party = PARTY[s.partyId];
    const pos = govPosition(s);
    const wide = hasTrait(s, 'wide');
    const label = similarity(GRP[gid].ideo, party.ideo);
    const out = [
      { kind: 'party', label: 'Proximité avec votre parti', value: (wide ? 0.05 : 0.10) * label },
      { kind: 'position', label: 'Proximité avec votre politique réelle', value: (wide ? 0.15 : 0.10) * similarity(GRP[gid].ideo, pos) }
    ];
    if (label > 0.12) out.push({ kind: 'base', label: 'Mobilisation de la base (cohérence)', value: 0.10 * (coherence(s) - 0.5) * honeymoon(s) * (hasTrait(s, 'base') ? 2 : 1) });
    return out;
  }

  // --------------------------------------------------------------------------- ligne politique
  function hasTrait(s, id) { const p = PARTY[s.partyId]; return !!(p && p.traits && p.traits.some(t => t.id === id)); }
  function honeymoon(s) { return clamp((s.turn - 3) / 8, 0, 1); }
  function partyIdeal(s, pid, partyId) {
    const party = PARTY[partyId || s.partyId];
    if (party.doctrine && party.doctrine[pid] !== undefined) return { level: party.doctrine[pid], doctrine: true };
    const ax = POL[pid].axis;
    const dot = (ax.econ || 0) * party.ideo.econ + (ax.social || 0) * party.ideo.social + (ax.eco || 0) * party.ideo.eco;
    if (Math.abs(dot) < 0.2) return null;
    return { level: clamp(Math.round((POL[pid].start + 0.4 * dot) * 10) / 10, 0, 1), doctrine: false };
  }
  function coherence(s, partyId) {
    let err = 0, wt = 0;
    POLICIES.forEach(p => {
      const id = partyIdeal(s, p.id, partyId);
      if (!id) return;
      const w = id.doctrine ? 3 : 1;
      err += w * Math.abs(s.pol[p.id] - id.level); wt += w;
    });
    return wt ? clamp(1 - (err / wt) / 0.5, 0, 1) : 0.5;
  }
  const POS_BASE = { econ: 0.05, social: 0, eco: 0.1 };
  function govPosition(s) {
    const out = {};
    ['econ', 'social', 'eco'].forEach(k => {
      let num = 0, den = 0;
      POLICIES.forEach(p => { const a = p.axis[k] || 0; if (!a) return; num += a * (s.pol[p.id] - p.start); den += Math.abs(a); });
      out[k] = clamp(POS_BASE[k] + (den ? 3.5 * num / den : 0), -1, 1);
    });
    return out;
  }
  function poll(s, moodOverride, extra) {
    const V = voters(s.seed);
    const m = moodOverride || s.mood;
    const aff = partyAffinity(s);
    const thr = threshold(s);
    const glob = 0.3 * (s.ind.confiance - 0.5) + 0.012;
    let yes = 0, tot = 0;
    const gYes = {}, gTot = {};
    GROUPS.forEach(g => { gYes[g.id] = 0; gTot[g.id] = 0; });
    for (const v of V.list) {
      let sum = 0;
      for (const g of v.groups) sum += m[g] + aff[g] + (extra ? (extra[g] || 0) : 0);
      const score = sum / v.groups.length + v.bias + glob;
      const p = sigmoid((score - thr) / 0.07);
      const turnout = 0.5 + 0.45 * Math.min(1, Math.abs(score - thr) * 3);
      yes += p * turnout; tot += turnout;
      for (const g of v.groups) { gYes[g] += p; gTot[g] += 1; }
    }
    const byGroup = {};
    GROUPS.forEach(g => { byGroup[g.id] = gTot[g.id] ? gYes[g.id] / gTot[g.id] : 0; });
    return { value: yes / tot, byGroup, turnout: tot / V.list.length };
  }

  // --------------------------------------------------------------------------- parlement
  function factions(s) {
    return PARTIES.map(p => ({
      id: p.id, name: p.name, short: p.short, color: p.color, seats: s.seats[p.id] || 0,
      role: p.id === s.partyId ? 'gouvernement' : s.coalition.includes(p.id) ? 'coalition' : 'opposition'
    }));
  }
  function billSupport(s, policyId, to, opts = {}) {
    const p = POL[policyId];
    const delta = to - s.pol[policyId];
    const res = { factions: [], yes: 0, sd: 0, prob: 0 };
    factions(s).forEach(f => {
      const a = similarity(p.axis, PARTY[f.id].ideo) * 2 * delta * 5; // >0 : va dans leur sens
      let base = f.role === 'gouvernement' ? 3.2 * s.loyalty - 0.6 : f.role === 'coalition' ? 0.9 + 1.2 * (s.loyalty - 0.5) : -1.3;
      if (opts.negotiate) base += hasTrait(s, 'broker') ? 1.2 : 0.9;
      const pr = sigmoid(base + 1.3 * a);
      res.factions.push({ ...f, p: pr, a });
      res.yes += f.seats * pr;
      res.sd += f.seats * pr * (1 - pr) * 18;
    });
    res.sd = Math.sqrt(Math.max(res.sd, 1));
    res.prob = normCdf((res.yes - (MAJORITY - 0.5)) / res.sd);
    return res;
  }
  function billCost(s, policyId, to) {
    const p = POL[policyId];
    const from = s.pol[policyId];
    const d = Math.abs(to - from);
    if (d < 1e-9) return 0;
    const m = s.cabinet && s.cabinet[p.cat];
    let mult = m ? 1.2 - 0.4 * m.comp : 1;
    if (hasTrait(s, 'services') && (p.cat === 'services' || p.cat === 'social')) mult *= 0.75;
    if (hasTrait(s, 'green') && p.cat === 'ecologie') mult *= 0.6;
    if (hasTrait(s, 'business') && (p.cat === 'economie' || p.cat === 'fiscalite')) mult *= 0.75;
    if (hasTrait(s, 'order') && p.cat === 'securite') mult *= 0.75;
    return Math.ceil((p.pc * d * 1.1 + 1 + (from === 0 ? 3 : 0) + (to === 0 ? 2 : 0)) * mult);
  }
  const FORCE_COST = 12;
  const NEGOTIATE_COST = 4;
  function negotiateCost(s) { return hasTrait(s, 'broker') ? 2 : NEGOTIATE_COST; }

  function allocateSeats(s, share) {
    const others = PARTIES.filter(p => p.id !== s.partyId);
    others.sort((a, b) => similarity(PARTY[s.partyId].ideo, b.ideo) - similarity(PARTY[s.partyId].ideo, a.ideo));
    const partner = others[0];
    const mine = Math.round(SEATS * clamp(share * 0.78 + (share > 0.5 ? 0.13 : 0), 0.05, 0.85));
    const partnerSeats = Math.round(SEATS * (hasTrait(s, 'isolated') ? 0.08 : 0.12));
    const rest = SEATS - mine - partnerSeats;
    const seats = { [s.partyId]: mine, [partner.id]: partnerSeats };
    const opp = others.slice(1).reverse(); // du plus opposé au plus proche
    const weights = [0.34, 0.27, 0.22, 0.17].slice(0, opp.length);
    const tw = weights.reduce((a, b) => a + b, 0);
    let left = rest;
    opp.forEach((p, i) => { const n = i === opp.length - 1 ? left : Math.round(rest * weights[i] / tw); seats[p.id] = n; left -= n; });
    s.seats = seats;
    s.coalition = [partner.id];
  }

  // --------------------------------------------------------------------------- création
  function createGame(opts = {}) {
    const diff = DIFFICULTY[opts.difficulty] ? opts.difficulty : 'normal';
    const seed = (opts.seed ?? Math.floor(Math.random() * 2 ** 31)) >>> 0;
    const s = {
      version: VERSION, seed, rngState: seed, turn: 0, term: 1, difficulty: diff,
      partyId: PARTY[opts.partyId] ? opts.partyId : 'centre',
      pol: {}, polStart: {}, eff: {}, ind: {}, indBase: {}, groupBase: {}, mood: {}, moodTemp: {},
      gdp: GDP0, debt: GDP0 * DIFFICULTY[diff].debt, baseSpend: 0, lastBalance: 0, ratePremiums: [],
      capital: DIFFICULTY[diff].start, loyalty: 0.8,
      seats: {}, coalition: [], bills: [], promises: (opts.promises || []).filter(id => PROM[id]).slice(0, 3),
      promiseTrust: 0, situations: {}, history: [], log: [], dilemma: null, recentDilemmas: [],
      gameOver: null, elections: [], stats: { billsPassed: 0, billsFailed: 0, forced: 0 }
    };
    POLICIES.forEach(p => { s.pol[p.id] = p.start; s.polStart[p.id] = p.start; s.eff[p.id] = p.start; });
    INDICATORS.forEach(i => { s.ind[i.id] = i.start; s.indBase[i.id] = 0; });
    GROUPS.forEach(g => { s.groupBase[g.id] = 0; s.moodTemp[g.id] = 0; });

    // gouvernement : un ministre par domaine, et un vivier de remplaçants
    s.cabinet = {}; s.candidates = []; s.nameUsed = [];
    MINISTRIES.forEach(mi => { s.cabinet[mi.id] = genPerson(s); s.cabinet[mi.id].loyalty = clamp(s.cabinet[mi.id].loyalty + 0.1, 0, 1); });
    for (let i = 0; i < 8; i++) s.candidates.push(genPerson(s));

    // budget : déficit initial de 3,5 % du PIB
    const f0 = finances(s);
    s.baseSpend = f0.revenue - (f0.spending - s.baseSpend * (s.gdp / GDP0)) + 0.035 * s.gdp;
    s.lastBalance = finances(s).balance;

    // calibrage : la situation de départ est un équilibre
    const parts = indicatorParts(s, false);
    INDICATORS.forEach(i => { s.indBase[i.id] = i.start - parts[i.id].reduce((a, p) => a + p.value, 0); });
    const promisesSaved = s.promises; s.promises = [];
    const mp = moodParts(s);
    GROUPS.forEach(g => { s.groupBase[g.id] = g.mood - mp[g.id].reduce((a, p) => a + p.value, 0); });
    s.promises = promisesSaved;
    s.mood = moods(s).m;

    s.strikeMod = hasTrait(s, 'unions') ? (s.partyId === 'rupture' ? -0.5 : -0.3) : hasTrait(s, 'unions_hostile') ? 0.25 : 0;
    s.calibrated = true;
    allocateSeats(s, 0.53);
    const pl = poll(s);
    s.poll = pl.value;
    log(s, 'info', `Vous prenez la tête du gouvernement. ${PARTY[s.partyId].name} et ${PARTY[s.coalition[0]].name} forment la majorité.`);
    pushHistory(s, finances(s));
    return s;
  }

  function log(s, type, text) { s.log.unshift({ turn: s.turn, type, text }); if (s.log.length > 200) s.log.pop(); }
  function pushHistory(s, fin) {
    s.history.push({
      turn: s.turn, poll: round(s.poll, 4), debtRatio: round(s.debt / s.gdp, 4), balance: round(fin.balance, 1),
      gdp: round(s.gdp, 1), rev: round(fin.revenue, 1), spend: round(fin.spending, 1), coh: round(coherence(s), 3),
      pos: (() => { const p = govPosition(s); return { econ: round(p.econ, 3), social: round(p.social, 3), eco: round(p.eco, 3) }; })(),
      grp: (() => { const b = poll(s).byGroup; return Object.fromEntries(Object.entries(b).map(([k, v]) => [k, round(v, 3)])); })(), greve: round((s.mood.fonctionnaires || 0) + (s.mood.ouvriers || 0), 3), ind: Object.fromEntries(INDICATORS.map(i => [i.id, round(s.ind[i.id], 4)]))
    });
  }

  // --------------------------------------------------------------------------- ministres
  const RESHUFFLE_COST = 6;
  function genPerson(s) {
    let name, guard = 0;
    do {
      name = FIRST_NAMES[Math.floor(rand(s) * FIRST_NAMES.length)] + ' ' + LAST_NAMES[Math.floor(rand(s) * LAST_NAMES.length)];
    } while ((s.nameUsed.includes(name) || s.nameUsed.some(n => n.split(' ')[1] === name.split(' ')[1])) && guard++ < 80);
    s.nameUsed.push(name);
    const pi = PARTY[s.partyId].ideo;
    const ideo = { econ: clamp(pi.econ + gauss(s) * 0.35, -1, 1), social: clamp(pi.social + gauss(s) * 0.35, -1, 1), eco: clamp(pi.eco + gauss(s) * 0.35, -1, 1) };
    const ranked = GROUPS.map(g => ({ id: g.id, v: similarity(g.ideo, ideo) + rand(s) * 0.5 })).sort((a, b) => b.v - a.v);
    const sympathy = ranked.slice(0, rand(s) < 0.5 ? 1 : 2).map(g => g.id);
    return { id: 'p' + s.nameUsed.length, name, comp: round(0.3 + 0.6 * rand(s), 2), loyalty: round(0.5 + 0.35 * rand(s), 2), ideo, sympathy, since: s.turn };
  }
  function appointMinister(s, cat, candidateId) {
    if (s.gameOver) return { ok: false, error: 'La partie est terminée.' };
    const i = s.candidates.findIndex(c => c.id === candidateId);
    if (i < 0 || !s.cabinet[cat]) return { ok: false, error: 'Nomination impossible.' };
    if (s.capital < RESHUFFLE_COST) return { ok: false, error: `Capital politique insuffisant (${RESHUFFLE_COST} requis).` };
    s.capital -= RESHUFFLE_COST;
    const old = s.cabinet[cat];
    const neu = s.candidates.splice(i, 1)[0];
    neu.since = s.turn; neu.loyalty = clamp(neu.loyalty + 0.15, 0, 1);
    s.cabinet[cat] = neu;
    old.sympathy.forEach(g => { s.moodTemp[g] = (s.moodTemp[g] || 0) - 0.05; });
    old.loyalty = clamp(old.loyalty - 0.3, 0, 1);
    s.candidates.push(old);
    log(s, 'info', `Remaniement : ${neu.name} remplace ${old.name} (${MINISTRIES.find(m => m.id === cat).name}).`);
    s.mood = moods(s).m; s.poll = poll(s).value;
    return { ok: true };
  }
  function updateCabinet(s, report) {
    Object.entries(s.cabinet).forEach(([cat, m]) => {
      m.loyalty = clamp(m.loyalty + ((0.55 + 0.6 * (s.poll - 0.45)) - m.loyalty) * 0.05, 0, 1);
      report.votes.filter(v => v.passed && POL[v.id].cat === cat).forEach(v => {
        const a = similarity(POL[v.id].axis, m.ideo) * Math.sign(v.to - v.from);
        m.loyalty = clamp(m.loyalty + 0.08 * a, 0, 1);
      });
      if (m.loyalty < 0.25 && rand(s) < 0.4) {
        const ministry = MINISTRIES.find(x => x.id === cat).name;
        const k = Math.floor(rand(s) * s.candidates.length);
        const neu = s.candidates.splice(k, 1)[0];
        neu.since = s.turn;
        s.cabinet[cat] = neu;
        s.candidates.push(genPerson(s));
        s.ind.confiance = clamp(s.ind.confiance - 0.03, 0, 1);
        s.capital = clamp(s.capital - 3, 0, 60);
        m.sympathy.forEach(g => { s.moodTemp[g] = (s.moodTemp[g] || 0) - 0.06; });
        report.resignations.push({ cat, name: m.name, by: neu.name });
        log(s, 'crise', `${m.name} claque la porte du ministère (${ministry}) et critique publiquement le gouvernement. ${neu.name} assure l’intérim.`);
      }
    });
  }

  // --------------------------------------------------------------------------- projets de loi
  function proposeBill(s, policyId, to, opts = {}) {
    if (s.gameOver) return { ok: false, error: 'La partie est terminée.' };
    to = clamp(Math.round(to * 10) / 10, 0, 1);
    if (!POL[policyId]) return { ok: false, error: 'Politique inconnue.' };
    if (s.bills.some(b => b.id === policyId)) return { ok: false, error: 'Un projet sur ce sujet est déjà à l’ordre du jour.' };
    const cost = billCost(s, policyId, to) + (opts.force ? FORCE_COST : 0) + (opts.negotiate ? negotiateCost(s) : 0);
    if (cost === 0) return { ok: false, error: 'Aucun changement.' };
    if (cost > s.capital) return { ok: false, error: `Capital politique insuffisant (${cost} requis).` };
    s.capital -= cost;
    s.bills.push({ id: policyId, from: s.pol[policyId], to, cost, force: !!opts.force, negotiate: !!opts.negotiate });
    return { ok: true, cost };
  }
  function withdrawBill(s, policyId) {
    const i = s.bills.findIndex(b => b.id === policyId);
    if (i < 0) return false;
    s.capital += s.bills[i].cost;
    s.bills.splice(i, 1);
    return true;
  }
  function resolveBills(s, report) {
    s.bills.forEach(b => {
      const p = POL[b.id];
      const sup = billSupport(s, b.id, b.to, { negotiate: b.negotiate });
      let passed, yes;
      if (b.force) {
        passed = true; yes = null;
        s.ind.confiance = clamp(s.ind.confiance - 0.03, 0, 1);
        s.loyalty = clamp(s.loyalty - 0.06, 0, 1);
        s.stats.forced++;
        s.forcedRecently = 3;
      } else {
        yes = Math.round(clamp(sup.yes + gauss(s) * sup.sd, 0, SEATS));
        passed = yes >= MAJORITY;
      }
      const mine = sup.factions.find(f => f.role === 'gouvernement');
      let censored = false;
      if (passed && hasTrait(s, 'courts') && (p.fx.libertes || 0) * (b.to - b.from) < 0 && rand(s) < 0.35) {
        passed = false; censored = true;
        log(s, 'vote-ko', `${p.name} : la Cour constitutionnelle censure la loi, jugée contraire aux libertés fondamentales.`);
      }
      if (passed && hasTrait(s, 'markets') && ['impot_fortune', 'impot_societes', 'nationalisations'].includes(b.id) && b.to > b.from) {
        s.ind.economie = clamp(s.ind.economie - 0.04 * (b.to - b.from) * 5, 0.01, 0.99);
        log(s, 'crise', `Fuite des capitaux après la loi « ${p.name} » : la croissance accuse le coup.`);
      }
      if (censored) {
        s.stats.billsFailed++;
        report.votes.push({ id: b.id, name: p.name, from: b.from, to: b.to, passed: false, yes, force: b.force, censored: true });
        return;
      }
      if (passed) {
        s.pol[b.id] = b.to;
        s.stats.billsPassed++;
        if (mine.a < 0) s.loyalty = clamp(s.loyalty + 0.03 * mine.a, 0, 1); // trahir son camp coûte
        else s.loyalty = clamp(s.loyalty + 0.01, 0, 1);
      } else {
        s.stats.billsFailed++;
        s.loyalty = clamp(s.loyalty - 0.02, 0, 1);
      }
      const dir = b.to > b.from ? 'hausse' : 'baisse';
      const txt = b.force
        ? `${p.name} (${dir} à ${Math.round(b.to * 100)} %) : adoptée sans vote, en passant en force.`
        : `${p.name} (${dir} à ${Math.round(b.to * 100)} %) : ${passed ? 'adoptée' : 'rejetée'} par ${yes} voix sur ${SEATS}.`;
      log(s, passed ? 'vote-ok' : 'vote-ko', txt);
      report.votes.push({ id: b.id, name: p.name, from: b.from, to: b.to, passed, yes, force: b.force });
    });
    s.bills = [];
  }

  // --------------------------------------------------------------------------- dilemmes
  function pickDilemma(s) {
    const pool = DILEMMAS.filter(d => !s.recentDilemmas.includes(d.id) && (!d.cond || d.cond(s)));
    if (!pool.length) return null;
    return pool[Math.floor(rand(s) * pool.length)].id;
  }
  function applyEffects(s, fx) {
    if (!fx) return;
    if (fx.money) s.debt -= fx.money;
    if (fx.capital) s.capital = clamp(s.capital + fx.capital, 0, 60);
    if (fx.loyalty) s.loyalty = clamp(s.loyalty + fx.loyalty, 0, 1);
    if (fx.rate) s.ratePremiums.push({ value: fx.rate.value, turns: fx.rate.turns });
    Object.entries(fx.ind || {}).forEach(([k, v]) => { s.ind[k] = clamp(s.ind[k] + v, 0.01, 0.99); });
    Object.entries(fx.grp || {}).forEach(([k, v]) => { s.moodTemp[k] = (s.moodTemp[k] || 0) + v; });
  }
  function resolveDilemma(s, optionIndex) {
    if (!s.dilemma) return null;
    const d = DIL[s.dilemma];
    const opt = d.options[optionIndex];
    if (!opt) return null;
    if (opt.fx.capital && s.capital + opt.fx.capital < 0) return { ok: false, error: 'Capital politique insuffisant.' };
    applyEffects(s, opt.fx);
    log(s, 'event', `${d.title} : ${opt.label.toLowerCase()}.`);
    s.dilemma = null;
    s.mood = moods(s).m;
    s.poll = poll(s).value;
    return { ok: true };
  }

  // --------------------------------------------------------------------------- élections
  function promiseStatus(s) {
    return s.promises.map(id => ({ id, name: PROM[id].name, goal: PROM[id].goal, kept: !!PROM[id].check(s), progress: clamp(PROM[id].progress(s), 0, 1) }));
  }
  function runElection(s) {
    const status = promiseStatus(s);
    const extra = {};
    status.forEach(p => PROM[p.id].groups.forEach(g => { extra[g] = (extra[g] || 0) + (p.kept ? 0.04 : -0.08); }));
    // campagne : léger bruit
    const swing = gauss(s) * 0.015;
    const res = poll(s, null, extra);
    const share = clamp(res.value + swing, 0.02, 0.98);
    const won = share > 0.5;
    const result = { turn: s.turn, term: s.term, share, turnout: res.turnout, won, promises: status };
    s.elections.push({ turn: s.turn, share: round(share, 4), won });
    // conséquences des promesses
    let trust = 0;
    status.forEach(p => { trust += p.kept ? 0.03 : -0.04; });
    s.promiseTrust = clamp((s.promiseTrust || 0) * 0.5 + trust, -0.12, 0.09);
    s.promises = [];
    if (won) {
      allocateSeats(s, share);
      result.seats = { ...s.seats };
      s.term++;
      s.capital = clamp(s.capital + 10, 0, 60);
      s.loyalty = clamp(s.loyalty + 0.15, 0, 1);
      log(s, 'election', `Réélection avec ${(share * 100).toFixed(1)} % des voix. Début du mandat n° ${s.term}.`);
    } else {
      s.gameOver = { reason: 'election', share, turn: s.turn };
      log(s, 'election', `Défaite électorale : ${(share * 100).toFixed(1)} % des voix.`);
    }
    return result;
  }
  function setPromises(s, ids) {
    s.promises = ids.filter(id => PROM[id]).slice(0, 3);
    s.mood = moods(s).m;
    s.poll = poll(s).value;
  }

  // --------------------------------------------------------------------------- censure
  function censureVote(s) {
    let yes = 0;
    factions(s).forEach(f => {
      if (f.role === 'opposition') yes += f.seats * 0.97;
      else if (f.role === 'coalition') yes += f.seats * clamp(0.9 - s.loyalty - s.poll * 0.5, 0, 1);
      else yes += f.seats * clamp((0.45 - s.loyalty) * 0.8, 0, 0.5);
    });
    yes = Math.round(clamp(yes + gauss(s) * 8, 0, SEATS));
    return { yes, passed: yes >= MAJORITY };
  }

  // --------------------------------------------------------------------------- tour
  function endTurn(s) {
    if (s.gameOver) return null;
    if (s.dilemma) return { error: 'Une décision attend votre arbitrage.' };
    const report = { turn: s.turn, label: quarterLabel(s.turn), votes: [], resignations: [], newSituations: [], endedSituations: [], election: null, censure: null, dilemma: null };
    const before = { poll: s.poll, ind: { ...s.ind } };

    resolveBills(s, report);

    // effets progressifs des mesures
    POLICIES.forEach(p => { const mc = s.cabinet[p.cat] ? 0.6 + 0.8 * s.cabinet[p.cat].comp : 1; s.eff[p.id] += (s.pol[p.id] - s.eff[p.id]) * Math.min(1, p.lag * mc); if (Math.abs(s.pol[p.id] - s.eff[p.id]) < 0.002) s.eff[p.id] = s.pol[p.id]; });

    // budget du trimestre
    const fin = finances(s);
    s.debt -= fin.balance / 4;
    s.lastBalance = fin.balance;
    s.gdp *= 1 + 0.005 + (s.ind.economie - 0.45) * 0.03 + gauss(s) * 0.002;

    // indicateurs
    const { t } = targets(s);
    INDICATORS.forEach(i => {
      s.ind[i.id] = clamp(s.ind[i.id] + (t[i.id] - s.ind[i.id]) * 0.3 + gauss(s) * 0.006, 0.01, 0.99);
    });

    // situations
    SITUATIONS.forEach(sit => {
      if (!s.situations[sit.id] && sit.on(s)) { s.situations[sit.id] = s.turn; report.newSituations.push(sit.id); log(s, sit.bad ? 'crise' : 'bonus', `${sit.name} : ${sit.text}`); }
      else if (s.situations[sit.id] !== undefined && sit.off(s)) { delete s.situations[sit.id]; report.endedSituations.push(sit.id); log(s, 'info', `Fin de la situation : ${sit.name}.`); }
    });

    // humeurs temporaires et primes de taux
    Object.keys(s.moodTemp).forEach(k => { s.moodTemp[k] *= 0.8; if (Math.abs(s.moodTemp[k]) < 0.004) s.moodTemp[k] = 0; });
    s.ratePremiums = s.ratePremiums.map(p => ({ ...p, turns: p.turns - 1 })).filter(p => p.turns > 0);

    s.mood = moods(s).m;
    s.poll = poll(s).value;

    // capital et fidélité
    const coh = coherence(s), hw = honeymoon(s);
    let gain = 3 + 10 * (s.poll - 0.4) + 6 * (s.ind.confiance - 0.5) + DIFFICULTY[s.difficulty].capital + 3 * (coh - 0.5) * hw;
    Object.keys(s.situations).forEach(id => { gain += SIT[id].capital || 0; });
    gain = Math.max(1, gain);
    s.capital = clamp(s.capital + gain, 0, 60);
    report.capitalGain = gain;
    updateCabinet(s, report);
    const pollW = hasTrait(s, 'soft') ? 1.3 : 0.8;
    s.loyalty = clamp(s.loyalty + ((0.55 + pollW * (s.poll - 0.45) + 0.4 * (coh - 0.5) * hw) - s.loyalty) * 0.08, 0, 1);
    // scission : des députés quittent un parti qui renie sa ligne
    if (hw > 0.5 && coh < 0.3 && s.loyalty < 0.55 && rand(s) < 0.15) {
      const n = Math.round((s.seats[s.partyId] || 0) * 0.12);
      const dest = PARTIES.filter(p => p.id !== s.partyId && !s.coalition.includes(p.id))
        .sort((a, b) => similarity(PARTY[s.partyId].ideo, b.ideo) - similarity(PARTY[s.partyId].ideo, a.ideo))[0];
      if (n > 0 && dest) {
        s.seats[s.partyId] -= n; s.seats[dest.id] = (s.seats[dest.id] || 0) + n;
        s.loyalty = clamp(s.loyalty - 0.05, 0, 1);
        report.split = { n, to: dest.name };
        log(s, 'crise', `Scission : ${n} députés quittent ${PARTY[s.partyId].name} pour rejoindre ${dest.name}, en dénonçant l’abandon de la ligne du parti.`);
      }
    }

    s.turn++;
    pushHistory(s, fin);
    report.deltaPoll = s.poll - before.poll;
    report.deltaInd = Object.fromEntries(INDICATORS.map(i => [i.id, s.ind[i.id] - before.ind[i.id]]));

    // élection
    if (s.turn % TERM === 0) {
      report.election = runElection(s);
      if (s.gameOver) return report;
    }

    // motion de censure
    if (s.forcedRecently) s.forcedRecently--;
    const risk = (s.loyalty < 0.35 && s.poll < 0.38) || (s.forcedRecently && s.loyalty < 0.45);
    if (!report.election && risk && rand(s) < 0.45) {
      const c = censureVote(s);
      report.censure = c;
      if (c.passed) {
        s.gameOver = { reason: 'censure', yes: c.yes, turn: s.turn };
        log(s, 'crise', `Motion de censure adoptée par ${c.yes} voix. Le gouvernement est renversé.`);
        return report;
      }
      s.capital = clamp(s.capital + 4, 0, 60);
      s.loyalty = clamp(s.loyalty + 0.08, 0, 1);
      log(s, 'info', `Motion de censure rejetée (${c.yes} voix sur ${MAJORITY} nécessaires). La majorité fait bloc.`);
    }

    // dilemme
    if (rand(s) < 0.45) {
      const id = pickDilemma(s);
      if (id) {
        s.dilemma = id; report.dilemma = id;
        s.recentDilemmas.push(id); if (s.recentDilemmas.length > 8) s.recentDilemmas.shift();
      }
    }
    return report;
  }

  // --------------------------------------------------------------------------- prévisions
  function preview(s, policyId, to) {
    const p = POL[policyId];
    const d = to - s.pol[policyId];
    const ind = Object.fromEntries(Object.entries(p.fx).map(([k, w]) => [k, w * d]));
    const grp = Object.fromEntries(Object.entries(p.grp).map(([k, w]) => [k, w * d]));
    const money = (p.revenue ? p.revenue * d : 0) - (p.cost ? p.cost * d : 0);
    // sondage immédiat estimé (réaction aux annonces)
    const m2 = { ...s.mood };
    Object.entries(grp).forEach(([k, v]) => { m2[k] = clamp(m2[k] + v, -1, 1); });
    const pollAfter = poll(s, m2).value;
    return { ind, grp, money: money * (s.gdp / GDP0), pollDelta: pollAfter - s.poll, cost: billCost(s, policyId, to), support: billSupport(s, policyId, to) };
  }

  function score(s) {
    const h = s.history;
    const avgPoll = h.reduce((a, x) => a + x.poll, 0) / h.length;
    const indAvg = INDICATORS.reduce((a, i) => a + s.ind[i.id], 0) / INDICATORS.length;
    const wins = s.elections.filter(e => e.won).length;
    return Math.round(s.turn * 10 + wins * 250 + avgPoll * 400 + indAvg * 600 - Math.max(0, s.debt / s.gdp - 1) * 300);
  }

  // score individuel d'un échantillon d'électeurs (pour la mosaïque « le pays »)
  function voterSample(s, n = 300) {
    const V = voters(s.seed).list;
    const aff = partyAffinity(s);
    const thr = threshold(s);
    const glob = 0.3 * (s.ind.confiance - 0.5) + 0.012;
    const out = [];
    const step = V.length / n;
    for (let i = 0; i < n; i++) {
      const v = V[Math.floor(i * step)];
      let sum = 0;
      for (const g of v.groups) sum += s.mood[g] + aff[g];
      out.push({ groups: v.groups, score: sum / v.groups.length + v.bias + glob - thr });
    }
    return out;
  }

  // popularité d’une politique : part des électeurs qui la soutiennent / la rejettent
  function policyPopularity(s, id) {
    const p = POL[id];
    let pro = 0, con = 0;
    const V = voters(s.seed).list;
    for (const v of V) {
      let x = 0;
      for (const g of v.groups) x += p.grp[g] || 0;
      x /= v.groups.length;
      if (x > 0.02) pro++; else if (x < -0.02) con++;
    }
    return { pro: pro / V.length, con: con / V.length };
  }

  // réseau de causes et d’effets autour d’un élément (type:id)
  function graph(s, key) {
    const [type, id] = key.split(':');
    const causes = [], effects = [];
    let node = null;
    const ip = indicatorParts(s);
    const mp = moodParts(s);
    if (type === 'ind') {
      node = { key, type, name: IND[id].name, value: s.ind[id], desc: IND[id].desc };
      ip[id].filter(p => p.kind !== 'base').forEach(p => causes.push({ key: p.kind === 'policy' ? 'pol:' + p.id : p.kind === 'link' ? 'ind:' + p.id : p.kind === 'situation' ? 'sit:' + p.id : null, name: p.label, value: p.value }));
      LINKS.filter(l => l.from === id).forEach(l => effects.push({ key: 'ind:' + l.to, name: IND[l.to].name, value: l.w * (s.ind[id] - 0.5), weight: l.w }));
      GROUPS.filter(g => g.w[id]).forEach(g => effects.push({ key: 'grp:' + g.id, name: g.name, value: g.w[id] * (s.ind[id] - 0.5) * IND_SENS, weight: g.w[id] }));
      SITUATIONS.filter(x => x.watch && x.watch.key === id).forEach(x => effects.push({ key: 'sit:' + x.id, name: x.name, value: s.situations[x.id] !== undefined ? (x.bad ? -0.05 : 0.05) : 0, weight: x.bad ? -0.01 : 0.01, trigger: true }));
    } else if (type === 'pol') {
      const p = POL[id];
      const m = s.cabinet[p.cat];
      node = { key, type, name: p.name, value: s.pol[id], desc: p.desc };
      if (m) causes.push({ key: null, name: `Ministre : ${m.name}`, value: (m.comp - 0.5) * 0.2, note: `compétence ${Math.round(m.comp * 100)} % · mise en œuvre ×${(0.6 + 0.8 * m.comp).toFixed(1).replace('.', ',')}` });
      Object.entries(p.fx).forEach(([k, w]) => effects.push({ key: 'ind:' + k, name: IND[k].name, value: w * s.eff[id], final: w * s.pol[id], weight: w }));
      Object.entries(p.grp).forEach(([k, w]) => effects.push({ key: 'grp:' + k, name: GRP[k].name, value: w * s.pol[id], weight: w }));
    } else if (type === 'grp') {
      node = { key, type, name: GRP[id].name, value: (s.mood[id] + 1) / 2, desc: 'Humeur du groupe (0 = furieux, 100 = enthousiaste).' };
      mp[id].filter(p => p.kind !== 'base').forEach(p => causes.push({ key: p.kind === 'policy' ? 'pol:' + p.id : p.kind === 'ind' ? 'ind:' + p.id : p.kind === 'situation' ? 'sit:' + p.id : null, name: p.label, value: p.value }));
      effects.push({ key: null, name: 'Intentions de vote', value: s.mood[id] * 0.1, weight: 1 });
    } else if (type === 'sit') {
      const x = SIT[id];
      node = { key, type, name: x.name, value: s.situations[id] !== undefined ? 1 : 0, desc: x.text, active: s.situations[id] !== undefined };
      if (x.watch && IND[x.watch.key]) causes.push({ key: 'ind:' + x.watch.key, name: IND[x.watch.key].name, value: (s.ind[x.watch.key] - 0.5) * (x.bad ? 1 : 1) });
      Object.entries(x.fx || {}).forEach(([k, v]) => effects.push({ key: 'ind:' + k, name: IND[k].name, value: node.active ? v : 0, weight: v }));
      Object.entries(x.grp || {}).forEach(([k, v]) => effects.push({ key: 'grp:' + k, name: GRP[k].name, value: node.active ? v : 0, weight: v }));
    }
    const ord = (a, b) => Math.abs(b.value) - Math.abs(a.value) || Math.abs(b.weight || 0) - Math.abs(a.weight || 0);
    causes.sort(ord); effects.sort(ord);
    return { node, causes, effects };
  }

  function serialize(s) { return JSON.stringify(s); }
  function deserialize(str) {
    const s = JSON.parse(str);
    if (!s || s.version !== VERSION) return null;
    return s;
  }

  const API = {
    VERSION, TERM, SEATS, MAJORITY, GDP0, DIFFICULTY, FORCE_COST, NEGOTIATE_COST,
    data: D, POL, GRP, IND, PARTY, SIT, PROM, DIL,
    createGame, endTurn, proposeBill, withdrawBill, billSupport, billCost, resolveDilemma, setPromises,
    finances, targets, moods, poll, voters, factions, preview, promiseStatus, quarterLabel, score, threshold,
    serialize, deserialize, similarity, voterSample, coherence, govPosition, partyIdeal, hasTrait, honeymoon, affinityParts, negotiateCost, graph, policyPopularity, appointMinister, RESHUFFLE_COST
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else root.MANDAT = API;
})(typeof window !== 'undefined' ? window : globalThis);
