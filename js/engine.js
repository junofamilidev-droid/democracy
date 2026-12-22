/* Mandat — moteur de simulation. Aucune dépendance au DOM : testable sous Node. */
(function (root) {
  'use strict';
  const D = (typeof module !== 'undefined' && module.exports) ? require('./data.js') : root.MANDAT_DATA;
  const GEO = (typeof module !== 'undefined' && module.exports) ? require('./geo.js') : (root.MANDAT_GEO || {});
  const { NAT_LAWS, SECTORS, REGION_ECO, RETALIATION, TRADE_DEALS, ISSUES, ISSUE_EVENTS, ISSUE_MEDIA, ACTORS, DESSEINS, FIRMS, FIRM_NAMES, FOREIGN_NAMES, REG_KEYS, REAL_NB, REAL_WORLD, MAP_ROWS } = D;
  const ACT = Object.fromEntries(ACTORS.map(a => [a.id, a]));
  const DESS = Object.fromEntries(DESSEINS.map(d => [d.id, d]));
  const CH_TRADE = { energie: 'energie', automobile: 'automobile', aeronautique: 'aeronautique', finance: 'finance', numerique: 'numerique', industrie: 'industrie', agriculture: 'agri', pharma: 'pharma', tourisme: 'tourisme' };
  const ISSUE_OF = {}; ISSUES.forEach(i => i.inds.forEach(k => { ISSUE_OF[k] = i.id; }));
  const DEAL = Object.fromEntries(TRADE_DEALS.map(d => [d.id, d]));
  const { INDICATORS, LINKS, POLICIES, GROUPS, PARTIES, PROMISES, SITUATIONS, DILEMMAS, MINISTRIES, FIRST_NAMES, LAST_NAMES, REGIONS, MEDIA, POLLSTERS, POWERS, DEBATE, INTL_DILEMMAS, ACHIEVEMENTS, COUNTRIES, ORIGINS, CHANNELS, LEVERS, SYNERGIES, BUDGET_GROUPS, RATINGS, CRISIS_MEASURES, REG_IND, SVC, INVEST, MOVEMENTS, WORLD, NEIGHBORS, EU_OTHERS, EU_BLOCS, EU_BIG, EP_GROUPS, BIG_EVENTS, EU_PROPOSALS, GRAND_PROJECTS } = D;
  const NB = Object.fromEntries(NEIGHBORS.map(n => [n.id, n])); const EUP = Object.fromEntries(EU_PROPOSALS.map(p => [p.id, p])); const GP = Object.fromEntries(GRAND_PROJECTS.map(p => [p.id, p]));
  const MOV = Object.fromEntries(MOVEMENTS.map(m => [m.id, m]));
  const CM = Object.fromEntries(CRISIS_MEASURES.map(m => [m.id, m]));
  const LEV = Object.fromEntries(LEVERS.map(l => [l.id, l]));
  // les règles constitutionnelles se changent dans le dossier Constitution, pas par une loi ordinaire
  const LEVERS_OF = id => LEVERS.filter(l => l.host === id && !l.consti);
  const ORIG = Object.fromEntries(ORIGINS.map(o => [o.id, o]));
  const COUNTRY = Object.fromEntries(COUNTRIES.map(c => [c.id, c]));
  const ALL_DILEMMAS = [...DILEMMAS, ...INTL_DILEMMAS];

  const VERSION = 22;
  const TERM = 16;           // trimestres par mandat
  const SEATS = 400;
  const MAJORITY = 201;
  const N_VOTERS = 1500;
  const GDP0 = 2600;         // Md€
  const OTHER_REVENUE = 700; // cotisations et recettes diverses (Md€/an, à PIB initial)
  const START_YEAR = 2027;

  const CAP_MAX = 90;
  const DIFFICULTY = {
    facile:    { label: 'Facile',    thr: -0.05, capital: 1.5, debt: 0.95, start: 36 },
    normal:    { label: 'Normal',    thr: 0,     capital: 0,   debt: 1.10, start: 30 },
    difficile: { label: 'Difficile', thr: 0.05,  capital: -1,  debt: 1.30, start: 22 }
  };

  const POL = Object.fromEntries(POLICIES.map(p => [p.id, p]));
  const GRP = Object.fromEntries(GROUPS.map(g => [g.id, g]));
  const IND = Object.fromEntries(INDICATORS.map(i => [i.id, i]));
  const PARTY = Object.fromEntries(PARTIES.map(p => [p.id, p]));
  const SIT = Object.fromEntries(SITUATIONS.map(s => [s.id, s]));
  const PROM = Object.fromEntries(PROMISES.map(p => [p.id, p]));
  const DIL = Object.fromEntries(ALL_DILEMMAS.map(d => [d.id, d]));
  const CATS = D.CATEGORIES.map(c => c.id);
  const POW = Object.fromEntries(POWERS.map(p => [p.id, p]));
  const MED = Object.fromEntries(MEDIA.map(m => [m.id, m]));
  const DEB = Object.fromEntries(DEBATE.map(d => [d.id, d]));
  const ACH = Object.fromEntries(ACHIEVEMENTS.map(a => [a.id, a]));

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
  function rand(s) { if (s.noRandom) return 0.999999; const [v, n] = rng(s.rngState); s.rngState = n; return v; }
  function gauss(s) { if (s.noRandom) return 0; const u = Math.max(1e-9, rand(s)), v = rand(s); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }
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
  const CORE_NO = 0.25, CORE_YES = 0.21;
  function voters(seed) {
    const vk = seed + ':' + (CUR ? CUR.id : 'france');
    if (voterCache[vk]) return voterCache[vk];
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
      if ((age === 'actif' && rand(s) < 0.42) || (age === 'jeune' && rand(s) < 0.12)) g.add('familles');
      if (g.size === 0) g.add('classeMoyenne');
      out.push({ groups: [...g], bias: gauss(s) * 0.24 });
    }
    // chaque pays a ses irréductibles et ses fidèles : seule une moitié des électeurs change vraiment d'avis selon les résultats
    out.slice().sort((x, y) => x.bias - y.bias).forEach((v, i, L) => { const q = i / L.length; if (q < CORE_NO) { v.core = -1; v.bias -= 0.28; } else if (q > 1 - CORE_YES) { v.core = 1; v.bias += 0.22; } });
    // part de la population dans chaque groupe
    const share = Object.fromEntries(GROUPS.map(gr => [gr.id, 0]));
    out.forEach(v => v.groups.forEach(id => share[id]++));
    Object.keys(share).forEach(k => share[k] /= out.length);
    // région et tirages fixes pour l'adhésion dynamique (flux séparé : les groupes de base ne changent pas)
    const s2 = { rngState: seed ^ 0x5bd1e995 };
    out.forEach(v => {
      v.ud = {}; DYN.forEach(g => { v.ud[g] = rand(s2); });
      const w = REGIONS.map(r => r.pop * v.groups.reduce((a, g) => a * (r.bias[g] || 1), 1));
      let x = rand(s2) * w.reduce((a, b) => a + b, 0), k = 0;
      while (k < w.length - 1 && x > w[k]) { x -= w[k]; k++; }
      v.region = k;
    });
    const regionShare = REGIONS.map((r, k) => out.filter(v => v.region === k).length / out.length);
    voterCache[vk] = { list: out, share, baseShare: share, regionShare };
    return voterCache[vk];
  }

  // --------------------------------------------------------------------------- adhésion dynamique aux groupes
  const DYN = ['ecologistes', 'precaires', 'conservateurs', 'entrepreneurs'];
  function memberTargets(s) {
    const d = k => s.ind[k] - (s.indStart ? s.indStart[k] : IND[k].start);
    return {
      ecologistes: clamp(-d('environnement') * 1.8, -0.5, 0.8),
      precaires: clamp(-d('emploi') * 1.4 - d('egalite') * 0.9, -0.5, 0.8),
      conservateurs: clamp(-d('securite') * 1.5, -0.5, 0.8),
      entrepreneurs: clamp(d('economie') * 1.2 + d('innovation') * 0.7, -0.5, 0.8)
    };
  }
  function effGroups(s) {
    const V = voters(s.seed);
    const sh = s.memberShift || {};
    const key = DYN.map(g => Math.round((sh[g] || 0) * 100)).join(',');
    if (V.effKey === key) return V.eff;
    const base = V.baseShare;
    V.eff = V.list.map(v => {
      let gs = v.groups;
      DYN.forEach(g => {
        const x = sh[g] || 0;
        if (Math.abs(x) < 0.005) return;
        const has = gs.includes(g);
        if (x > 0 && !has) { if (v.ud[g] < base[g] * x / Math.max(0.05, 1 - base[g])) gs = [...gs, g]; }
        else if (x < 0 && has) { if (v.ud[g] < -x) gs = gs.filter(k => k !== g); }
      });
      return gs.length ? gs : ['classeMoyenne'];
    });
    V.effKey = key;
    return V.eff;
  }
  // effet des politiques sur chaque région (par rapport au point de départ) + campagnes et plans régionaux
  function regionalPolicyFx(s, regionId) {
    return POLICIES.filter(p => p.reg && p.reg[regionId]).map(p => ({ id: p.id, name: p.name, value: p.reg[regionId] * (s.pol[p.id] - p.start), weight: p.reg[regionId] }));
  }
  function regionalBias(s) {
    const out = {};
    const re = s.calibrated && s.u0 !== undefined ? regionEco(s) : null, uNat = re ? clamp(0.075 + (0.5 - s.ind.emploi) * 0.25, 0.025, 0.3) * 100 : 0;
    const pn = re && s.macro.hp ? housingReal(s) : 100;
    REGIONS.forEach((r, k) => {
      let v = ((s.regionTemp || {})[r.id] || 0) + 0.25 * ((s.regMem || {})[r.id] || 0);
      if (re) { const x = re[k]; v += -0.012 * ((x.u - x.u0) - (uNat - s.u0 * 100)) - 0.0012 * Math.max(0, x.price - pn) + 0.15 * (x.svc - 1); }
      POLICIES.forEach(p => { if (p.reg && p.reg[r.id]) v += p.reg[r.id] * (s.pol[p.id] - p.start); });
      if (s.lev) v += (r.id === 'capitale' ? -0.0002 : 0.0003) * (s.lev.decentralisation || 0);
      if (s.indStart) Object.entries(REG_IND[r.id] || {}).forEach(([k, w]) => { if (!SECTOR_KEYS.includes(k)) v += w * (s.ind[k] - s.indStart[k]); });
      (s.projects || []).forEach(p => { if (p.state === 'done' && GP[p.id].reg[r.id]) v += GP[p.id].reg[r.id] * projectYield(p); });
      out[r.id] = v;
    });
    return out;
  }
  function shares(s) {
    const E = effGroups(s);
    const out = Object.fromEntries(GROUPS.map(g => [g.id, 0]));
    E.forEach(gs => gs.forEach(g => { out[g]++; }));
    Object.keys(out).forEach(k => { out[k] /= E.length; });
    return out;
  }

  // --------------------------------------------------------------------------- finances
  function finances(s) {
    const scale = s.gdp / GDP0;
    const revScale = Math.pow(scale, 1.15);
    const lines = { revenue: [], spending: [] };
    let revenue = 0, spending = 0;
    POLICIES.forEach(p => {
      const lvl = s.pol[p.id];
      if (p.revenue) { const v = p.revenue * lvl * revScale * evasion(p.id, lvl) * (p.id === 'impot_societes' ? profitFactor(s) * fiFactor(s) : 1); revenue += v; lines.revenue.push({ id: p.id, name: p.name, value: v }); }
      if (p.cost) {
        let v = p.cost * lvl * scale * polF(s, p.id);
        if (p.id === 'chomage') v *= clamp(1.5 - s.ind.emploi, 0.6, 1.4);
        if (p.id === 'pensions' && s.demo) v *= oldShare(s) / s.demo.old0;
        if (p.id === 'pensions') v *= pensionsMult(s);
        spending += v; lines.spending.push({ id: p.id, name: p.name, value: v });
        if (s.svc && SVC[p.id]) { const gap = svcFunding(s, p.id) - s.svc[p.id]; if (gap > 0.005) { const r = 0.5 * gap * p.cost * p.start * scale; spending += r; lines.spending.push({ id: '_rebuild_' + p.id, name: 'Remise à niveau : ' + p.name + ' (recrutements, formations)', value: r }); } }
      }
    });
    if (s.crds) { const v = s.crds * 6 * scale; revenue += v; lines.revenue.push({ id: '_crds', name: 'CRDS (remboursement de la dette sociale)', value: v }); }
    { const fr = POL.fraude ? 11 * (s.eff.fraude - POL.fraude.start) * scale : 0; if (Math.abs(fr) > 0.05) { revenue += fr; lines.revenue.push({ id: '_fraude', name: 'Fraude récupérée', value: fr }); } }
    if (s.nb) { const el = elecFlows(s); if (el.revenue > 0.05) { revenue += el.revenue; lines.revenue.push({ id: '_elec', name: 'Ventes d’électricité aux voisins', value: el.revenue }); } }
    { const B = euBig(), k = s.gdp / (s.gdp0 || s.gdp), susp = s.eu && s.eu.fundsSusp, mf = mffNow(s); const pac = mf ? mf.pac : B.pac * k, coh = (mf ? mf.coh : B.coh * k) * (susp ? 0.5 : 1), c = mf ? mf.contrib : B.contrib * k;
      if (mf && mf.def > 0.05) { revenue += mf.def; lines.revenue.push({ id: '_eu_def', name: 'Union : fonds défense et industrie', value: mf.def }); }
      revenue += pac + coh; lines.revenue.push({ id: '_eu_pac', name: 'Union : aides agricoles (PAC)', value: pac }, { id: '_eu_coh', name: 'Union : fonds de cohésion' + (susp ? ' (moitié suspendue)' : ''), value: coh });
      spending += c; lines.spending.push({ id: '_eu_contrib', name: 'Contribution au budget de l’Union', value: c }); }
    { const v = Object.entries((s.pw && s.pw.app) || {}).reduce((a, [pid, x]) => a + (PW_ACT[pid] ? 0.6 * x.tariff * 0.6 * (((CUR && CUR.imp) || 0.33) * GDP0 * scale) * PW_ACT[pid].imp : 0), 0); if (v > 0.05) { revenue += v; lines.revenue.push({ id: '_tarifs', name: 'Droits de douane ciblés', value: v }); } }
    { const v = s.pw ? pwMoney(s) : 0; if (v > 0.05) { spending += v; lines.spending.push({ id: '_pw', name: 'Diplomatie : aide, défense, stocks', value: v }); } }
    { const v = filCost(s); if (v > 0.05) { spending += v; lines.spending.push({ id: '_fil', name: 'Soutien aux filières', value: v }); } }
    { const add = (id, name, v) => { if (v > 0.05) { revenue += v; lines.revenue.push({ id, name, value: v }); } else if (v < -0.05) { spending -= v; lines.spending.push({ id, name, value: -v }); } };
      if (s.fi) { const m = fiMoney(s); add('_pilier2', 'Impôt minimum appliqué aux groupes américains', m.us); add('_antiabus', 'Lutte contre l’optimisation fiscale (contrôleurs, échanges d’informations)', -m.anti); }
      if (s.pat) add('_succ_abat', 'Abattements et donations exonérées (successions)', -patMoney(s));
      { const v = contractMoney(s); if (v > 0.05) add('_contrats', 'Contrats d’objectifs des ministres (moyens)', -v); }
      if (s.tal) add('_talents', 'Accueil de chercheurs et formation des médecins', -talMoney(s));
      if (s.mer) add('_mer', 'La mer : marine, pêche, aires protégées, grands fonds', -merMoney(s));
      zMoneyLines(s, add); }
    { const v = trendCost(s); if (v > 0.05) { spending += v; lines.spending.push({ id: '_crises_monde', name: 'Catastrophes et épidémie : reconstruction, soins', value: v }); } }
    { const v = s.wp ? flowXTotals(s).cost : 0; if (v > 0.05) { spending += v; lines.spending.push({ id: '_export_aid', name: 'Soutien à l’export par produit (assurance-crédit, missions)', value: v }); } }
    { const v = s.wp ? flowTotals(s).rev : 0; if (v > 0.05) { revenue += v; lines.revenue.push({ id: '_tarifs_cibles', name: 'Droits de douane ciblés par produit', value: v }); } }
    { const v = wpMoney(s); if (Math.abs(v) > 0.05) { if (v > 0) { revenue += v; lines.revenue.push({ id: '_wp', name: 'Diplomatie économique : ventes d’armes et de technologie', value: v }); } else { spending -= v; lines.spending.push({ id: '_wp', name: 'Diplomatie économique : aides et ventes perdues', value: -v }); } } }
    { const t = tfxMoney(s); if (t.sp > 0.05) { spending += t.sp; lines.spending.push({ id: '_arb', name: 'Arbitrages et engagements internationaux', value: t.sp }); } if (t.rv > 0.05) { revenue += t.rv; lines.revenue.push({ id: '_arb_r', name: 'Économies et contributions exceptionnelles', value: t.rv }); } }
    { const v = (s.pw && s.pw.accords || []).some(a => a.goal === 'defense' && a.until > s.turn) ? 1.5 * scale : 0; if (v > 0.05) { spending += v; lines.spending.push({ id: '_acc_def', name: 'Accord de défense', value: v }); } }
    { const v = gridSpend(s); if (v > 0.05) { spending += v; lines.spending.push({ id: '_energie', name: 'Chantiers électriques (part publique)', value: v }); } }
    { const v = gridShieldCost(s); if (v > 0.05) { spending += v; lines.spending.push({ id: '_bouclier', name: 'Bouclier tarifaire sur l’électricité', value: v }); } }
    natLawsActive(s).forEach(P => { if (!P.money) return; const v = P.money * scale * ((s.natLawK || {})[P.id] ?? 1); if (v > 0) { revenue += v; lines.revenue.push({ id: '_law_' + P.id, name: P.name, value: v }); } else { spending -= v; lines.spending.push({ id: '_law_' + P.id, name: P.name, value: -v }); } });
    euLawsActive(s).forEach(P => { if (!P.money) return; const v = P.money * scale * euK(s, P.id); if (v > 0) { revenue += v; lines.revenue.push({ id: '_eu_' + P.id, name: 'Union : ' + P.name, value: v }); } else { spending -= v; lines.spending.push({ id: '_eu_' + P.id, name: 'Union : ' + P.name, value: -v }); } });
    { const bs = s.builds ? buildSpend(s) : 0; if (bs > 0.05) { spending += bs; lines.spending.push({ id: '_builds', name: 'Chantiers lancés sur la carte', value: bs }); } }
    { const gp = s.projects ? projectSpend(s) : 0; if (gp > 0.05) { spending += gp; lines.spending.push({ id: '_projets', name: 'Grands projets (chantiers)', value: gp }); }
      const op = s.projects ? projectOperating(s) : 0; if (op > 0.05) { spending += op; lines.spending.push({ id: '_projets_op', name: 'Grands équipements : entretien et loyers', value: op }); } }
    if (s.svc) { const o = overheat(s); if (o > 0.01) { const x = 0.35 * o * investExtra(s); spending += x; lines.spending.push({ id: '_surcout', name: 'Surcoûts des chantiers (entreprises et ouvriers saturés)', value: x }); } }
    if (s.demo && s.demo.stock) {
      const d = s.demo;
      const contrib = (d.intg.qual * 25 + d.intg.unsk * 8 + d.intg.hum * 4 + d.stock.qual * 15) * scale;
      if (contrib > 0.05) { revenue += contrib; lines.revenue.push({ id: '_immig', name: 'Impôts et cotisations des immigrés', value: contrib }); }
      const acc = d.stock.hum * 5 * scale;
      spending += acc; lines.spending.push({ id: '_accueil', name: 'Accueil des familles et réfugiés', value: acc });
    }
    if (s.lev) {
      const byHost = {};
      const add = (h, m) => { byHost[h] = (byHost[h] || 0) + m; };
      LEVERS.forEach(l => {
        if (l.opts) {
          const o = l.opts[s.lev[l.id]], pr = s.levEff[l.id];
          if (s.lev[l.id] && o) add(l.host, ((o.money || 0) * pr - (o.trans || 0) * (1 - pr)) * scale);
          return;
        }
        if (l.moneyShare) { const tc = lines.revenue.find(x => x.id === l.host); if (tc) add(l.host, -tc.value * s.levEff[l.id] / 100); return; }
        if (l.money) add(l.host, l.money * levD(s, l.id) * scale * hostScale(s, l));
      });
      (s.accomp || []).forEach(a => add(a.host, -a.money * scale));
      if (s.macro && s.macro.hp) { const v = s.levEff.mutation * 2.4 * (s.macro.hp / 100) * (s.macro.vol || 1) * scale; revenue += v; lines.revenue.push({ id: '_mutation', name: 'Droits de mutation (immobilier)', value: v }); }
      activeMeasures(s).forEach(m => { const v = m.money * scale; if (v > 0) { revenue += v; lines.revenue.push({ id: '_cm_' + m.id, name: 'Urgence : ' + m.name, value: v }); } else if (v < 0) { spending -= v; lines.spending.push({ id: '_cm_' + m.id, name: 'Urgence : ' + m.name, value: -v }); } });
      Object.entries(byHost).forEach(([h, m]) => {
        if (Math.abs(m) < 0.05) return;
        if (m > 0) { revenue += m; lines.revenue.push({ id: '_lev_' + h, name: 'Réglages : ' + POL[h].name, value: m }); }
        else { spending -= m; lines.spending.push({ id: '_lev_' + h, name: 'Réglages : ' + POL[h].name, value: -m }); }
      });
    }
    if (s.firms && s.firmT0) { const d = firmTotals(s).div; if (d >= 0.05) { revenue += d; lines.revenue.push({ id: '_dividendes', name: 'Dividendes des entreprises publiques', value: d }); } else if (d < -0.05) { spending -= d; lines.spending.push({ id: '_recap', name: 'Pertes des entreprises publiques à combler', value: -d }); } }
    const other = OTHER_REVENUE * revScale - (s.firmT0 ? s.firmT0.div * scale : 0);
    revenue += other; lines.revenue.push({ id: '_autres', name: 'Cotisations & recettes diverses', value: other });
    const base = s.baseSpend * scale;
    spending += base; lines.spending.push({ id: '_base', name: 'Fonctionnement de l’État & Sécurité sociale', value: base });
    const r = rate(s);
    const interest = s.debt * r + (s.levEff && s.macro ? s.debt * (s.levEff.indexee / 100) * (s.macro.infl - 0.02) : 0);
    spending += interest; lines.spending.push({ id: '_interets', name: 'Intérêts de la dette', value: interest });
    lines.revenue.sort((a, b) => b.value - a.value);
    lines.spending.sort((a, b) => b.value - a.value);
    return { revenue, spending, balance: revenue - spending, interest, rate: r, lines };
  }
  // évasion et exil fiscal : au-delà d'un certain taux, chaque hausse rapporte de moins en moins
  const EVASION = { impot_revenu: [0.6, 1.8], impot_societes: [0.55, 2.2], impot_fortune: [0.4, 3], tva: [0.7, 1.5], taxe_carbone: [0.6, 1.2] };
  function evasion(id, lvl) { const e = EVASION[id]; return e ? Math.max(0.3, 1 - e[1] * Math.max(0, lvl - e[0]) ** 2) : 1; }
  function rate(s) { return s.macro && s.macro.effRate !== undefined ? s.macro.effRate : marketRate(s); }
  const RATING_PREMIUM = [0, 0.002, 0.005, 0.01, 0.022, 0.045];
  // taux auquel l'État emprunterait aujourd'hui ; la dette existante s'y ajuste peu à peu
  function marketRate(s) {
    const ratio = s.debt / s.gdp;
    let r = (s.macro ? s.macro.cb : 0.02) + 0.04 * Math.max(0, ratio - 0.9) + 0.2 * Math.max(0, -(s.lastBalance || 0) / s.gdp - 0.035) + (s.macro ? RATING_PREMIUM[s.macro.rating] - RATING_PREMIUM[s.macro.rating0] : 0);
    s.ratePremiums.forEach(p => { r += p.value; });
    if (hasTrait(s, 'markets')) r += 0.008;
    if (hasTrait(s, 'business')) r -= 0.004;
    if (hasTrait(s, 'isolated')) r += 0.003;
    if (s.rel && s.rel.union < 0.35) r += 0.004;
    if (s.levEff && POL.dette) r += 0.0006 * (polVal('dette', s.eff.dette) - 8) - 0.003 * s.levEff.regle_or;
    return Math.max(0.005, r);
  }

  // --------------------------------------------------------------------------- indicateurs
  function indicatorParts(s, includeBase = true) {
    const parts = Object.fromEntries(INDICATORS.map(i => [i.id, []]));
    if (includeBase) INDICATORS.forEach(i => parts[i.id].push({ kind: 'base', label: 'Tendance de fond', value: s.indBase[i.id] }));
    const waste = s.svc ? 1 / (1 + 0.8 * overheat(s)) : 1;
    POLICIES.forEach(p => {
      const bf = (p.cost ? 1 + 0.8 * (polF(s, p.id) - 1) : 1) * (s.effMin0 && p.cost && s.calibrated ? (0.85 + 0.25 * ministryEfficiency(s, p.cat)) / (0.85 + 0.25 * s.effMin0[p.cat]) : 1);
      // service public : c'est l'état réel du service qui produit ses effets, pas le budget voté
      let lvl = s.svc && SVC[p.id] ? p.start * s.svc[p.id] : s.eff[p.id] * bf;
      // investissement : rendements décroissants, et gaspillage quand les chantiers saturent
      if (INVEST.includes(p.id)) { const d = lvl - p.start; if (d > 0) lvl = p.start + d / (1 + 1.8 * d) * waste; }
      Object.entries(p.fx).forEach(([k, w]) => {
        const v = w * lvl;
        if (Math.abs(v) > 1e-6) parts[k].push({ kind: 'policy', id: p.id, label: p.name, value: v });
      });
    });
    POLICIES.forEach(p => {
      if (!p.perverse) return;
      const x = Math.max(0, s.eff[p.id] - p.perverse.from) / (1 - p.perverse.from);
      if (x <= 0) return;
      Object.entries(p.perverse.fx).forEach(([k, w]) => parts[k].push({ kind: 'perverse', id: p.id, label: 'Effet pervers : ' + p.name, value: w * x }));
    });
    LINKS.forEach(l => parts[l.to].push({ kind: 'link', id: l.from, label: IND[l.from].name, value: l.w * (s.ind[l.from] - 0.5) }));
    Object.keys(s.situations).forEach(id => {
      const sit = SIT[id];
      Object.entries(sit.fx || {}).forEach(([k, v]) => parts[k].push({ kind: 'situation', id, label: sit.name, value: v }));
    });
    const ratio = s.debt / s.gdp;
    const defRatio = s.lastBalance / s.gdp;
    if (s.macro) {
      const M_ = s.macro;
      const fi = M_.pdef0 !== undefined ? -(s.lastPrimary ?? s.lastBalance) / s.gdp - M_.pdef0 : -defRatio - M_.def0;
      parts.economie.push({ kind: 'macro', label: fi >= 0 ? 'Relance budgétaire' : 'Rigueur budgétaire', value: clamp((M_.gap < 0 ? 1.4 : 0.6) * fi * 1.5, -0.08, 0.1) });
      parts.economie.push({ kind: 'macro', label: 'Conjoncture mondiale', value: 0.12 * M_.cycle });
      parts.economie.push({ kind: 'macro', label: 'Taux de la BCE', value: -2 * (M_.cb - 0.02) });
      if (s.net) { const dn = s.net.cond - s.net.cond0; if (Math.abs(dn) > 0.01) parts.infrastructures.push({ kind: 'macro', label: 'État des routes, rails et ponts', value: 0.15 * dn }); }
      if (s.exp0) { const fr = freightStats(s); if (fr.load > 1) parts.exportations.push({ kind: 'macro', label: 'Ports et fret saturés', value: -0.1 * (fr.load - 1) }); }
      ((s.invest && s.invest.sites) || []).forEach(x => { const id = IND_OF_SECTOR[x.sector]; if (parts[id]) parts[id].push({ kind: 'macro', label: `${x.kind} (${geoCity(x.city) ? geoCity(x.city).name : ''})`, value: 0.004 * x.jobs / 1000 }); });
      if (s.cong0 !== undefined) { const dc = congestionAvg(s) - s.cong0; if (Math.abs(dc) > 0.01) parts.infrastructures.push({ kind: 'macro', label: dc > 0 ? 'Transports saturés autour des grandes villes' : 'Transports désaturés autour des grandes villes', value: -0.15 * dc }); }
      if (s.phys) {
        const a = docAccess(s); if (Math.abs(a - 1) > 0.005) parts.sante.push({ kind: 'macro', label: 'Médecins en exercice (pour la population)', value: 0.25 * (a - 1) });
        const pr = powerPrice(s).value - (s.phys.price0 ?? 0); if (Math.abs(pr) > 1) parts.energie.push({ kind: 'macro', label: pr > 0 ? 'Production d’électricité plus chère (parc)' : 'Production d’électricité moins chère (parc)', value: -pr / 300 });
      }
      if (s.geo) {
        const G = s.geo, dw = G.war - (G.war0 ?? 0.6);
        if (Math.abs(dw) > 0.02) { parts.energie.push({ kind: 'macro', label: dw > 0 ? 'Guerre à l’Est : gaz plus cher' : 'Apaisement à l’Est : gaz moins cher', value: -0.06 * dw * gasMult(s) }); parts.economie.push({ kind: 'macro', label: dw > 0 ? 'Guerre à l’Est : incertitude' : 'Apaisement à l’Est', value: -0.03 * dw }); }
        if (G.ree > 0) { const k = G.reeStock ? 0.4 : 1; [['industrie', 0.04], ['automobile', 0.06], ['aeronautique', 0.04], ['tech', 0.02]].forEach(([id, v]) => parts[id].push({ kind: 'macro', label: 'Pénurie de terres rares', value: -v * k })); }
        if (G.recon > 0) { parts.industrie.push({ kind: 'macro', label: 'Contrats de reconstruction à l’Est', value: 0.02 }); parts.exportations.push({ kind: 'macro', label: 'Contrats de reconstruction à l’Est', value: 0.03 }); }
      }
      if (s.eu && Math.abs(s.eu.relPrice || 0) > 0.002) parts.competitivite.push({ kind: 'macro', label: 'Prix comparés au reste de la zone euro', value: -1.5 * s.eu.relPrice });
      parts.egalite.push({ kind: 'macro', label: 'Inflation', value: -0.6 * (M_.infl - 0.02) });
      parts.confiance.push({ kind: 'macro', label: 'Inflation', value: -0.5 * Math.max(0, M_.infl - 0.04) });
      parts.pouvoir_achat.push({ kind: 'macro', label: 'Inflation', value: -3 * (M_.infl - 0.02) });
      const fossil = Math.max(0, 1 - s.eff.nucleaire - s.eff.renouvelables);
      if (M_.energy) { const ex = energyExposure(s); parts.energie.push({ kind: 'macro', label: 'Choc pétrolier : transports et chauffage', value: -M_.energy * 4 * ex.oil }); if (ex.elec > 0.005) parts.energie.push({ kind: 'macro', label: 'Choc gazier : électricité produite au gaz et au charbon', value: -M_.energy * 12 * ex.elec }); }
      parts.competitivite.push({ kind: 'macro', label: 'Conjoncture mondiale', value: 0.05 * M_.cycle });
    } else parts.economie.push({ kind: 'macro', label: 'Relance budgétaire', value: clamp(-defRatio * 1.2, -0.06, 0.08) });
    if (s.lev) LEVERS.forEach(l => {
      if (l.opts) {
        const o = l.opts[s.lev[l.id]], pr = s.levEff[l.id];
        if (s.lev[l.id] && o) Object.entries(o.fx || {}).forEach(([k, w]) => parts[k].push({ kind: 'lever', id: l.host, label: o.name + (pr < 1 ? ` (transition ${Math.round(pr * 100)} %)` : ''), value: w * pr }));
        return;
      }
      const d = levD(s, l.id) * hostScale(s, l);
      if (Math.abs(d) < 1e-9) return;
      Object.entries(l.fx || {}).forEach(([k, w]) => parts[k].push({ kind: 'lever', id: l.host, label: l.name, value: w * d }));
    });
    SYNERGIES.forEach(sy => {
      const f = synF(s, sy);
      Object.entries(sy.fx).forEach(([k, w]) => { if (Math.abs(w * f) > 1e-5) parts[k].push({ kind: 'synergy', id: sy.id, label: sy.names[f >= 0 ? 0 : 1], value: w * f }); });
    });
    if (s.macro && s.macro.hp) {
      const hr = housingReal(s) / 100 - 1, bd = s.macro.build / 100 - 1;
      parts.logement.push({ kind: 'macro', label: 'Prix de l’immobilier', value: -0.5 * hr });
      parts.logement.push({ kind: 'macro', label: 'Construction de logements', value: 0.25 * bd });
      parts.economie.push({ kind: 'macro', label: 'Bâtiment et travaux publics', value: 0.08 * bd + 0.03 * hr });
      parts.emploi.push({ kind: 'macro', label: 'Emplois du bâtiment', value: 0.06 * bd });
      parts.environnement.push({ kind: 'macro', label: 'Terres bétonnées', value: -0.03 * bd });
      parts.egalite.push({ kind: 'macro', label: 'Écart propriétaires / locataires', value: -0.1 * hr });
      parts.pouvoir_achat.push({ kind: 'macro', label: 'Loyers et prix des logements', value: -0.15 * hr });
    }
    if (s.calibrated && s.actors) ACTORS.forEach(A => { const x = s.actors[A.id].act; if (x && x.fx) Object.entries(x.fx).forEach(([k, w]) => parts[k] && parts[k].push({ kind: 'macro', label: x.name + ' (' + A.short.toLowerCase() + ')', value: w * s.actors[A.id].str / 0.6 })); });
    if (s.calibrated && s.firmFx) s.firmFx.forEach(x => Object.entries(x.fx).forEach(([k, w]) => parts[k] && parts[k].push({ kind: 'macro', label: x.label, value: w })));
    if (s.calibrated) firmAggParts(s).forEach(([k, label, v]) => parts[k] && parts[k].push({ kind: 'macro', label, value: v }));
    if (s.calibrated && s.legacyIn) LEGACY.forEach(L => { const v = legacyValue(s, L); if (Math.abs(v) > 1e-4) Object.entries(L.fx).forEach(([k, w]) => parts[k] && parts[k].push({ kind: 'macro', label: L.label, value: w * v })); });
    if (s.calibrated) {
      (s.retal || []).forEach(x => { const k = TS_IND[x.sector]; if (parts[k]) parts[k].push({ kind: 'macro', label: 'Représailles : ' + POW[x.power].name, value: -0.6 * powerShare(x.power) * x.level }); });
    }
    if (s.calibrated && s.u0 !== undefined) sectorStats(s).rows.forEach(r => { if (r.ind && r.shortage > 0.002) parts[r.ind].push({ kind: 'macro', label: 'Pénurie de main-d’œuvre', value: -0.25 * r.shortage }); });
    if (s.macro && s.macro.ev !== undefined && s.calibrated) {
      const dev = s.macro.ev - EV0();
      parts.environnement.push({ kind: 'macro', label: 'Voitures électriques sur les routes', value: 0.12 * dev });
      parts.energie.push({ kind: 'macro', label: 'Recharge des voitures électriques', value: -0.04 * dev });
      parts.pouvoir_achat.push({ kind: 'macro', label: 'Voitures électriques (moins chères à l’usage)', value: 0.03 * dev });
      const tr = tradeStats(s);
      parts.economie.push({ kind: 'macro', label: 'Importations (la demande part à l’étranger)', value: -0.25 * tr.leak });
      parts.industrie.push({ kind: 'macro', label: 'Concurrence des importations', value: -0.15 * tr.leak });
      const fossil = Math.max(0, 1 - s.eff.nucleaire - s.eff.renouvelables);
      if (fossil > 0.01 && s.rel) parts.energie.push({ kind: 'macro', label: 'Dépendance au gaz et au pétrole importés (Golfe, Afrique du Nord)', value: -0.4 * fossil * Math.max(0, 0.6 - s.rel.sud) });
    }
    if (s.macro && s.macro.ai !== undefined && s.calibrated) {
      const dev = s.macro.ai - 0.15;
      [['economie', 0.10], ['competitivite', 0.10], ['innovation', 0.06], ['tech', 0.15], ['emploi', -0.12], ['egalite', -0.05]].forEach(([k, w]) => parts[k].push({ kind: 'macro', label: 'Diffusion de l’intelligence artificielle', value: w * dev }));
      parts.environnement.push({ kind: 'macro', label: 'Émissions de CO₂', value: -0.35 * (emissions(s).value / real('co2') - 1) });
    }
    if (s.world && s.calibrated) { const d = (s.rank0 || 0) - myRank(s); if (d) { parts.entreprises.push({ kind: 'macro', label: 'Rang économique mondial', value: 0.015 * d }); parts.confiance.push({ kind: 'macro', label: 'Rang économique mondial', value: 0.01 * d }); } }
    if (s.eff.aide_developpement !== undefined && s.calibrated) parts.cohesion.push({ kind: 'macro', label: 'Aide au développement (moins de départs forcés)', value: 0.02 * (s.eff.aide_developpement - POL.aide_developpement.start) });
    if (s.macro) {
      parts.entreprises.push({ kind: 'macro', label: 'Taux d’intérêt (coût du crédit)', value: -2 * (s.macro.cb - 0.02) });
      parts.exportations.push({ kind: 'macro', label: 'Demande mondiale', value: 0.15 * s.macro.cycle });
      if (s.rel && s.relTrade0 !== undefined) parts.exportations.push({ kind: 'macro', label: 'Relations avec vos partenaires', value: 0.25 * (tradeRel(s) - s.relTrade0) });
    }
    if (s.nb && s.calibrated) {
      parts.exportations.push({ kind: 'macro', label: 'Économie de nos voisins', value: NEIGHBORS.reduce((a, n) => a + n.trade * (s.nb[n.id].eco - s.nb0[n.id].eco), 0) * 1.6 });
      parts.exportations.push({ kind: 'macro', label: 'Relations avec nos voisins', value: NEIGHBORS.reduce((a, n) => a + n.trade * (s.nb[n.id].rel - s.nb0[n.id].rel), 0) * 0.6 });
      const tg = taxGap(s) - (s.taxGap0 || 0);
      if (Math.abs(tg) > 1e-4) { parts.entreprises.push({ kind: 'macro', label: 'Concurrence fiscale des voisins', value: -0.8 * tg }); parts.competitivite.push({ kind: 'macro', label: 'Concurrence fiscale des voisins', value: -0.5 * tg }); }
      const el = elecFlows(s); if (el.vol > 0.005) parts.energie.push({ kind: 'macro', label: 'Ventes d’électricité aux voisins', value: 0.05 * el.vol });
    }
    euLawsActive(s).forEach(P => Object.entries(P.fx || {}).forEach(([k, w]) => parts[k].push({ kind: 'eu', id: P.id, label: 'Union : ' + P.name, value: w * euK(s, P.id) })));
    filIndParts(s, parts); trendIndParts(s, parts); contractParts(s, parts); tipIndParts(s, parts); patIndParts(s, parts); talIndParts(s, parts); merIndParts(s, parts); zIndParts(s, parts); egIndParts(s, parts); aiIndParts(s, parts); tfxParts(s, parts); mffParts(s, parts);
    if (s.wp) { const FT = flowTotals(s); if (FT.ncost > 0.05) { parts.competitivite.push({ kind: 'macro', label: 'Normes et quotas : mise aux normes coûteuse', value: -0.004 * FT.ncost }); parts.entreprises.push({ kind: 'macro', label: 'Normes et quotas : mise aux normes coûteuse', value: -0.002 * FT.ncost }); } if (FT.dom > 0.3) { parts.industrie.push({ kind: 'macro', label: 'Production rapatriée (moins d’importations)', value: 0.0012 * FT.dom }); parts.emploi.push({ kind: 'macro', label: 'Production rapatriée (moins d’importations)', value: 0.0003 * FT.dom }); } }
    if (s.wp) { const lx = WPA.reduce((a, A) => a + wpEffects(s, A.id).lostX, 0); if (lx > 0.3) parts.exportations.push({ kind: 'macro', label: 'Ventes perdues : vos sanctions et contrôles', value: -lx / (((CUR && CUR.exp) || 0.3) * GDP0 * s.gdp / GDP0) * 1.6 }); }
    natLawsActive(s).forEach(P => Object.entries(P.fx || {}).forEach(([k, w]) => parts[k] && parts[k].push({ kind: 'law', id: P.id, label: P.name, value: w * ((s.natLawK || {})[P.id] ?? 1) })));
    (s.projects || []).forEach(p => {
      const g = GP[p.id];
      if (p.state === 'done') Object.entries(g.fx).forEach(([k, w]) => parts[k].push({ kind: 'project', id: p.id, label: 'Grand projet : ' + g.name, value: w * projectYield(p) }));
      else if (p.state === 'run') { parts.emploi.push({ kind: 'project', id: p.id, label: 'Chantier : ' + g.name, value: 0.004 }); parts.economie.push({ kind: 'project', id: p.id, label: 'Chantier : ' + g.name, value: 0.003 }); }
    });
    if (s.svc) Object.entries(SVC).forEach(([id, sv]) => { const st = s.svc[id]; if (st < 0.92) parts[sv.ind].push({ kind: 'service', id, label: `${sv.name} à bout de souffle`, value: -(id === 'justice' ? 0.5 : 0.9) * (0.92 - st) }); });
    Object.entries(s.strikes || {}).forEach(([id, st]) => Object.entries(MOV[id].damage).forEach(([k, w]) => parts[k].push({ kind: 'strike', id, label: MOV[id].title, value: w * st.int })));
    activeMeasures(s).forEach(m => Object.entries(m.fx).forEach(([k, w]) => parts[k].push({ kind: 'crisis', id: m.id, label: 'Urgence : ' + m.name, value: w * m.fade })));
    if (s.emergency) parts.libertes.push({ kind: 'crisis', label: 'État d’urgence économique', value: -0.03 });
    if (s.penEro) { parts.pouvoir_achat.push({ kind: 'macro', label: 'Pensions sous-indexées', value: -1.5 * s.penEro }); parts.egalite.push({ kind: 'macro', label: 'Pensions sous-indexées', value: -0.5 * s.penEro }); }
    parts.economie.push({ kind: 'macro', label: 'Poids de la dette', value: -0.25 * Math.max(0, ratio - 1.0) });
    parts.confiance.push({ kind: 'macro', label: 'Poids de la dette', value: -0.15 * Math.max(0, ratio - 1.2) });
    parts.confiance.push({ kind: 'macro', label: 'Promesses tenues / rompues', value: s.promiseTrust || 0 });
    if (hasTrait(s, 'citizen')) parts.confiance.push({ kind: 'policy', id: 'participation', label: 'Démocratie participative (savoir-faire du parti)', value: 0.06 * s.eff.participation });
    if (s.demo && s.demo.mig0) {
      const d = s.demo, m0 = d.mig0, P = d.pop, sq = v => Math.max(0, v - 1.1 * m0.wp) ** 2;
      const wp = weightedPressure(s), wp0 = m0.wp;
      parts.cohesion.push({ kind: 'macro', label: 'Arrivées récentes à intégrer (selon leur origine)', value: -5 * (wp - wp0) - 250 * (sq(wp) - sq(wp0)) });
      parts.emploi.push({ kind: 'macro', label: 'Arrivées peu qualifiées, familles et réfugiés', value: -1.5 * ((d.stock.unsk + d.stock.hum) - (m0.unsk + m0.hum)) / P });
      parts.economie.push({ kind: 'macro', label: 'Main-d’œuvre issue de l’immigration', value: (2.5 * (d.intg.qual * 1.6 + d.intg.unsk + d.intg.hum * 0.6) + 1.5 * (d.stock.qual - m0.qual) + 0.8 * (d.stock.unsk - m0.unsk)) / P });
      parts.innovation.push({ kind: 'macro', label: 'Talents venus de l’étranger', value: 5 * ((d.stock.qual - m0.qual) + 0.5 * d.intg.qual) / P });
      parts.egalite.push({ kind: 'macro', label: 'Concurrence sur les emplois peu qualifiés', value: -2 * (d.stock.unsk - m0.unsk) / P });
    }
    if (s.demo && s.demo.dep0) parts.economie.push({ kind: 'macro', label: 'Vieillissement de la population', value: -0.6 * (dependency(s) - s.demo.dep0) });
    if (s.rel && s.relTrade0 !== undefined) parts.economie.push({ kind: 'macro', label: 'Relations commerciales', value: 0.12 * (tradeRel(s) - s.relTrade0) });
    if (s.calibrated) {
      parts.economie.push({ kind: 'macro', label: 'Rebond après la crise (les entreprises reconstituent leurs stocks)', value: 0.5 * Math.max(0, 0.45 - s.ind.economie) * (0.6 + s.ind.confiance) });
      parts.emploi.push({ kind: 'macro', label: 'Rebond de l’emploi après la crise', value: 0.2 * Math.max(0, 0.45 - s.ind.emploi) });
    }
    if (s.calibrated && hasTrait(s, 'isolated')) parts.economie.push({ kind: 'macro', label: 'Isolement diplomatique', value: -0.02 });
    // avec le parc électrique, le prix de l'électricité vient d'un seul calcul : coût du parc (gaz compris) et bouclier tarifaire
    if (s.grid && s.grid.share0) {
      parts.energie = parts.energie.filter(p => !((p.kind === 'policy' || p.kind === 'lever') && (p.id === 'nucleaire' || p.id === 'renouvelables')) && !(p.kind === 'synergy' && /gaz importé|décarbonée/.test(p.label)) && !/Production d’électricité|Choc gazier|Ventes d’électricité/.test(p.label));
      const dp = gridRetail(s) - (s.grid.cost0 + 45);
      if (Math.abs(dp) > 0.3) parts.energie.push({ kind: 'macro', label: dp > 0 ? 'Électricité plus chère (coût du parc)' : (s.grid.shield ? 'Électricité moins chère (parc et bouclier tarifaire)' : 'Électricité moins chère (coût du parc)'), value: -dp / 300 });
    }
    return parts;
  }
  // rendements décroissants : plus un indicateur est déjà haut (ou bas), plus il est dur de le pousser encore
  function saturate(x) { return 0.5 + 0.5 * Math.tanh(2 * (x - 0.5)); }
  function unsaturate(y) { const z = clamp(2 * (y - 0.5), -0.98, 0.98); return 0.5 + 0.25 * Math.log((1 + z) / (1 - z)); }
  function targets(s) {
    const parts = indicatorParts(s);
    const t = {};
    INDICATORS.forEach(i => { t[i.id] = clamp(saturate(parts[i.id].reduce((a, p) => a + p.value, 0)), 0.02, 0.98); });
    return { t, parts };
  }

  // --------------------------------------------------------------------------- humeur des groupes
  const IND_SENS = 1.6;
  // les bénéfices des entreprises font l'impôt sur les sociétés
  function profitFactor(s) { if (!s.firms || !s.firmT0 || !s.firmT0.nat) return 1; return clamp(1 + 0.5 * (firmTotals(s).nat / s.firmT0.nat - 1), 0.7, 1.3); }
  function catF(s, cat) { return s.catFactor && s.catFactor[cat] !== undefined ? s.catFactor[cat] : 1; }
  // dépenses de santé : en plus du ministère, l'objectif voté chaque année dans la loi de financement de la Sécurité sociale
  const SS_HEALTH = ['hopital', 'pharma', 'prevention', 'dependance'];
  function polF(s, id) { return catF(s, POL[id].cat) * (SS_HEALTH.includes(id) ? (s.ssF || 1) : 1); }
  const DEBT_SENS = { entrepreneurs: 0.6, conservateurs: 0.45, retraites: 0.3, classeMoyenne: 0.3, ruraux: 0.15 };
  // perdre fait plus mal que gagner ne fait plaisir
  const LOSS = 1.35;
  function polFeel(w, d) { const v = w * d; return v < 0 ? LOSS * v : v; }
  // le niveau auquel les gens se sont faits, par rapport au départ (moitié du chemin en trois ans)
  function habOf(s, p) { return s.hab && s.hab[p.id] != null ? s.hab[p.id] - p.start : 0; }
  function habTurn(s) { s.hab = s.hab || {}; POLICIES.forEach(p => { const h = s.hab[p.id] ?? p.start; s.hab[p.id] = h + (s.pol[p.id] - h) * 0.06; }); }
  function moodParts(s) {
    const parts = Object.fromEntries(GROUPS.map(g => [g.id, []]));
    GROUPS.forEach(g => {
      parts[g.id].push({ kind: 'base', label: 'Humeur de fond', value: s.groupBase[g.id] });
      let hab = 0;
      Object.entries(g.w).forEach(([k, w]) => { const f = issueFactor(s, ISSUE_OF[k]); const i0 = s.indStart ? s.indStart[k] : s.ind[k]; parts[g.id].push({ kind: 'ind', id: k, label: IND[k].name + (f > 1.25 ? ' (sujet brûlant)' : ''), value: w * ((i0 - 0.5) + (s.ind[k] - i0) * f) * IND_SENS }); if (s.expect && s.indStart) { const de = s.expect[k] - s.indStart[k]; hab -= (de > 0 ? 0.75 : 0.35) * w * de * IND_SENS * f; } });
      if (Math.abs(hab) > 1e-4) parts[g.id].push({ kind: 'habit', label: hab < 0 ? 'Habitude : les progrès acquis ne suffisent plus' : 'Résignation : on s’est fait à la dégradation', value: hab });
      { const def = -(s.lastBalance || 0) / s.gdp; if (def > 0.05) parts[g.id].push({ kind: 'debt', label: 'Déficit hors de contrôle', value: -((DEBT_SENS[g.id] || 0) + 0.15) * (5 * (def - 0.05) + 60 * (def - 0.05) ** 2) }); }
      { const rt = (s.macro && s.macro.rating) || 0; if (rt >= 4) parts[g.id].push({ kind: 'debt', label: 'Crise de la dette : le pays au bord du défaut', value: -0.03 * (rt - 3) }); }
      if (DEBT_SENS[g.id]) parts[g.id].push({ kind: 'debt', label: 'Niveau de la dette', value: -DEBT_SENS[g.id] * (hasTrait(s, 'spender') && (g.id === 'entrepreneurs' || g.id === 'retraites') ? 1.3 : 1) * (((s.debtRatio0 ?? s.debt / s.gdp) - 1) + issueFactor(s, 'dette') * (s.debt / s.gdp - (s.debtRatio0 ?? s.debt / s.gdp))) });
    });
    if (s.ssF && Math.abs(s.ssF - 1) > 1e-4) [['retraites', 0.6], ['fonctionnaires', 0.5], ['familles', 0.3]].forEach(([g, w]) => parts[g].push({ kind: 'budget', label: 'Dépenses de santé (loi de financement)', value: w * (s.ssF - 1) * (s.ssF < 1 ? 1.6 : 1) }));
    if (s.calibrated && s.demo) { const wl = walletOf(s); Object.entries(wl).forEach(([g, x]) => { const v = clamp(0.8 * x.pct, -0.35, 0.15); if (Math.abs(v) > 1e-4 && parts[g]) parts[g].push({ kind: 'wallet', label: 'Porte-monnaie', value: v, detail: x.items.filter(i => Math.abs(i.value) > 0.001).sort((a, b) => Math.abs(b.value) - Math.abs(a.value)).slice(0, 4).map(i => ({ label: i.label, value: 0.8 * i.value })) }); }); }
    POLICIES.forEach(p => Object.entries(p.grp).forEach(([gid, w]) => {
      const d = s.pol[p.id] - p.start, v = w * p.start + polFeel(w, d);
      if (Math.abs(v) > 1e-6) parts[gid].push({ kind: 'policy', id: p.id, label: p.name, value: v });
      // on s'habitue : un cadeau devient un dû, une privation finit par s'oublier un peu
      const h = habOf(s, p); if (Math.abs(w * h) > 0.004) parts[gid].push({ kind: 'habit', id: p.id, label: (w * h > 0 ? 'Acquis, on n’y pense plus : ' : 'On s’est fait une raison : ') + p.name.toLowerCase(), value: -(w * h > 0 ? 0.55 : 0.3) * polFeel(w, h) });
    }));
    if (s.catFactor) Object.entries(BUDGET_GROUPS).forEach(([cat, gs]) => {
      const f = catF(s, cat) - 1;
      if (Math.abs(f) < 1e-6) return;
      gs.forEach(g => parts[g].push({ kind: 'budget', label: 'Budget : ' + MINISTRIES.find(m => m.id === cat).name, value: f < 0 ? 0.9 * f : 0.5 * f }));
    });
    if (s.lev) LEVERS.forEach(l => {
      const age = s.turn - (s.levSince[l.id] || 0);
      if (l.opts) {
        const o = l.opts[s.lev[l.id]], pr = s.levEff[l.id];
        if (s.lev[l.id] && o) Object.entries(o.grp || {}).forEach(([g, w]) => parts[g].push({ kind: 'lever', id: l.host, label: o.name, value: w * (0.5 + 0.5 * pr) }));
        return;
      }
      const d = (s.lev[l.id] - l.start) * hostScale(s, l);
      if (Math.abs(d) < 1e-9) return;
      Object.entries(l.grp || {}).forEach(([g, w]) => {
        const v = w * d;
        const fade = v > 0 ? Math.max(0.3, 1 - 0.08 * age) : Math.max(0.5, 1 - 0.04 * age);
        parts[g].push({ kind: 'lever', id: l.host, label: l.name, value: v * fade });
      });
    });
    SYNERGIES.forEach(sy => { const f = synF(s, sy); Object.entries(sy.grp || {}).forEach(([g, w]) => { if (Math.abs(w * f) > 1e-4) parts[g].push({ kind: 'synergy', id: sy.id, label: sy.names[f >= 0 ? 0 : 1], value: w * f }); }); });
    if (s.macro && s.macro.hp) { const hr = housingReal(s) / 100 - 1; [['retraites', 0.12], ['classeMoyenne', 0.04], ['jeunes', -0.18], ['precaires', -0.08], ['familles', -0.06]].forEach(([g, w]) => { if (Math.abs(w * hr) > 1e-4) parts[g].push({ kind: 'macro', label: hr > 0 ? 'Prix de l’immobilier en hausse' : 'Prix de l’immobilier en baisse', value: w * hr }); }); }
    activeMeasures(s).forEach(m => Object.entries(m.grp).forEach(([g, w]) => parts[g].push({ kind: 'crisis', id: m.id, label: 'Urgence : ' + m.name, value: w * m.fade })));
    if (s.crisis && s.crisis.rally > 0.02) GROUPS.forEach(g => parts[g.id].push({ kind: 'crisis', label: 'Union nationale face à la crise', value: 0.03 * s.crisis.rally }));
    if (s.svc) Object.entries(SVC).forEach(([id, sv]) => { const st = s.svc[id]; const v = st < 1 ? -0.3 * (1 - st) : 0.1 * (st - 1); if (Math.abs(v) > 0.002) sv.grp.forEach(g => parts[g].push({ kind: 'service', id, label: `${st < 1 ? 'Dégradation' : 'Amélioration'} du service : ${sv.name}`, value: v })); });
    euLawsActive(s).forEach(P => Object.entries(P.grp || {}).forEach(([g, w]) => parts[g].push({ kind: 'eu', id: P.id, label: 'Union : ' + P.name, value: w * euK(s, P.id) })));
    filMoodParts(s, parts); tfxMood(s, parts); patMood(s, parts); merMood(s, parts); zMood(s, parts); egMood(s, parts); tipMood(s, parts); mffMood(s, parts);
    natLawsActive(s).forEach(P => Object.entries(P.grp || {}).forEach(([g, w]) => parts[g] && parts[g].push({ kind: 'law', id: P.id, label: P.name, value: w * Math.max(0.4, 1 - 0.04 * (s.turn - s.natLaws[P.id])) })));
    Object.entries(s.strikes || {}).forEach(([id, st]) => { const m = MOV[id]; parts[m.group].push({ kind: 'strike', id, label: m.title, value: -0.05 * st.int }); Object.entries(m.annoy).forEach(([g, w]) => parts[g].push({ kind: 'strike', id, label: m.title + ' (usagers excédés)', value: w * st.int })); });
    (s.accomp || []).forEach(a => parts[a.grp].push({ kind: 'accomp', id: a.host, label: 'Accompagnement : ' + POL[a.host].name, value: a.relief }));
    if (s.penEro) { parts.retraites.push({ kind: 'macro', label: 'Pensions sous-indexées', value: -3 * s.penEro }); parts.precaires.push({ kind: 'macro', label: 'Pensions sous-indexées', value: -0.8 * s.penEro }); }
    if (s.demo && s.demo.mig0) {
      const d = s.demo, m0 = d.mig0, P = d.pop;
      parts.ouvriers.push({ kind: 'macro', label: 'Concurrence des travailleurs immigrés peu qualifiés', value: -6 * (d.stock.unsk - m0.unsk) / P });
      parts.entrepreneurs.push({ kind: 'macro', label: 'Main-d’œuvre étrangère disponible', value: 4 * ((d.stock.qual + d.stock.unsk) - (m0.qual + m0.unsk)) / P });
    }
    if (hasTrait(s, 'rural')) parts.ruraux.push({ kind: 'policy', id: 'taxe_carbone', label: 'Taxe carbone (méfiance envers votre parti)', value: -0.15 * s.pol.taxe_carbone });
    Object.keys(s.situations).forEach(id => Object.entries(SIT[id].grp || {}).forEach(([gid, v]) => parts[gid].push({ kind: 'situation', id, label: SIT[id].name, value: v })));
    Object.entries(s.moodTemp).forEach(([gid, v]) => { if (Math.abs(v) > 0.003) parts[gid].push({ kind: 'event', label: 'Événements récents', value: v }); });
    if (s.media) MEDIA.forEach(md => Object.entries(md.audience).forEach(([gid, a]) => parts[gid].push({ kind: 'media', id: md.id, label: 'Médias : ' + md.name, value: 0.05 * a * ((s.media[md.id] || 0) - (s.media0 ? s.media0[md.id] : 0)) })));
    Object.values(s.cabinet || {}).forEach(m => m.sympathy.forEach(gid => parts[gid].push({ kind: 'minister', id: m.id, label: 'Ministre : ' + m.name, value: 0.04 })));
    s.promises.forEach(pid => PROM[pid].groups.forEach(gid => parts[gid].push({ kind: 'promise', id: pid, label: 'Promesse : ' + PROM[pid].name, value: 0.06 })));
    programMoodParts(s, parts);
    famMoodParts(s, parts);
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
    const party = pty(s, s.partyId);
    const pos = govPosition(s);
    const wide = hasTrait(s, 'wide');
    const coh = coherence(s);
    const w = honeymoon(s);
    const mob = 0.10 * (coh - 0.5) * w * (hasTrait(s, 'base') ? 2 : 1);
    const opp = oppAppeal(s);
    return Object.fromEntries(GROUPS.map(g => {
      const label = similarity(g.ideo, party.ideo);
      let a = (wide ? 0.05 : 0.10) * label + (wide ? 0.15 : 0.10) * similarity(g.ideo, pos);
      if (label > 0.12) a += mob;
      a -= Math.max(0, opp[g.id] || 0);
      return [g.id, a];
    }));
  }
  function affinityParts(s, gid) {
    const party = pty(s, s.partyId);
    const pos = govPosition(s);
    const wide = hasTrait(s, 'wide');
    const label = similarity(GRP[gid].ideo, party.ideo);
    const out = [
      { kind: 'party', label: 'Proximité avec votre parti', value: (wide ? 0.05 : 0.10) * label },
      { kind: 'position', label: 'Proximité avec votre politique réelle', value: (wide ? 0.15 : 0.10) * similarity(GRP[gid].ideo, pos) }
    ];
    if (label > 0.12) out.push({ kind: 'base', label: 'Mobilisation de la base (cohérence)', value: 0.10 * (coherence(s) - 0.5) * honeymoon(s) * (hasTrait(s, 'base') ? 2 : 1) });
    const oa = oppAppeal(s)[gid] || 0; if (oa > 0.001) out.push({ kind: 'opp', label: 'Programme de l’opposition', value: -oa });
    return out;
  }

  // --------------------------------------------------------------------------- ligne politique
  function hasTrait(s, id) { const p = pty(s, s.partyId); return !!(p && p.traits && p.traits.some(t => t.id === id)); }
  // --------------------------------------------------------------------------- partis : le vôtre est modifiable
  const TRAITS = (() => { const m = {}; PARTIES.forEach(p => p.traits.forEach(t => { if (!m[t.id]) m[t.id] = { ...t }; })); return m; })();
  TRAITS.unions.text = 'Les grèves éclatent plus difficilement.';
  TRAITS.base.text = 'La cohérence compte double pour mobiliser vos électeurs.';
  TRAITS.isolated.text = 'Croissance −2 pts, coalitions plus étroites, relations diplomatiques fraîches.';
  // les partis bougent : leur idéologie dérive selon votre stratégie (voir pdriftTurn) ; le vôtre ne bouge que par vos choix
  const _pcache = new WeakMap();
  function pty(s, id) {
    if (s && s.myParty && id === s.partyId) return s.myParty;
    const P = PARTY[id]; if (!s || !s.pdrift || !s.pdrift[id] || !P) return P;
    let c = _pcache.get(s); if (!c || c.v !== s.pdriftV) { c = { v: s.pdriftV, m: {} }; _pcache.set(s, c); }
    if (!c.m[id]) { const d = s.pdrift[id]; c.m[id] = { ...P, ideo: { econ: clamp(P.ideo.econ + d.econ, -1, 1), social: clamp(P.ideo.social + d.social, -1, 1), eco: clamp(P.ideo.eco + d.eco, -1, 1) } }; }
    return c.m[id];
  }
  const PAX = ['econ', 'social', 'eco'], PAXN = { econ: ['à gauche sur l’économie', 'à droite sur l’économie'], social: ['vers les libertés', 'vers l’ordre et l’autorité'], eco: ['loin de l’écologie', 'vers l’écologie'] };
  function pdriftTurn(s, report) {
    s.pdrift = s.pdrift || {}; s.pdH = s.pdH || []; s.pdLog = s.pdLog || [];
    const gov = govPosition(s), me = s.mode === 'opp' ? s.me : s.partyId, sz = shares(s), centrist = Math.abs(gov.econ) < 0.35 && Math.abs(gov.social) < 0.35;
    activeParties(s).forEach(P => {
      const id = P.id, B = PARTY[id]; if (!B || id === me || id === s.partyId || (s.coalition || []).includes(id)) return;
      const d = s.pdrift[id] || (s.pdrift[id] = { econ: 0, social: 0, eco: 0 }), cur = pty(s, id).ideo, mv = { econ: 0, social: 0, eco: 0 }, why = [];
      // se démarquer d'un gouvernement qui lui vole ses idées
      if (similarity(cur, gov) > 0.35) { PAX.forEach(k => { mv[k] += 0.015 * Math.sign((cur[k] - gov[k]) || B.ideo[k] || 0); }); why.push('se démarquer de votre politique, trop proche de la sienne'); }
      // capter les déçus qui lui ressemblent
      let tw = 0; const tg = { econ: 0, social: 0, eco: 0 };
      GROUPS.forEach(g => { const m = s.mood[g.id]; if (m < -0.1 && similarity(g.ideo, cur) > 0.05) { const w = (sz[g.id] || 0) * -m; tw += w; PAX.forEach(k => { tg[k] += w * (g.ideo[k] || 0); }); } });
      if (tw > 0.01) { PAX.forEach(k => { mv[k] += 0.022 * (tg[k] / tw - cur[k]); }); const top = GROUPS.filter(g => s.mood[g.id] < -0.1 && similarity(g.ideo, cur) > 0.05).sort((a, b) => s.mood[a.id] - s.mood[b.id])[0]; if (top) why.push(`capter la colère des ${GRP[top.id].name.toLowerCase()}`); }
      // quand vous tenez le centre, les extrêmes se radicalisent
      if (Math.abs(B.pos) >= 2 && polarV(s) > 0.55) { PAX.forEach(k => { mv[k] += 0.02 * (polarV(s) - 0.55) * Math.sign(B.ideo[k] || 0); }); why.push('suivre un pays qui se polarise'); }
      if (centrist && Math.abs(B.pos) >= 2) { PAX.forEach(k => { mv[k] += 0.011 * Math.sign(B.ideo[k] || 0); }); why.push('se radicaliser face à un gouvernement centriste'); }
      PAX.forEach(k => { mv[k] += 0.025 * -d[k]; });
      PAX.forEach(k => {
        const old = d[k]; d[k] = clamp(d[k] + mv[k], -0.6, 0.6);
        const step = x => Math.trunc(x / 0.15);
        if (step(d[k]) !== step(old) && Math.abs(d[k]) > Math.abs(old) && !s.forecast && why.length) {
          const t = `${B.name} se déplace ${PAXN[k][d[k] > 0 ? 1 : 0]} pour ${why[0]}.`;
          s.pdLog.unshift({ turn: s.turn, id, text: t }); s.pdLog = s.pdLog.slice(0, 12); log(s, 'info', t);
        }
      });
    });
    s.pdriftV = (s.pdriftV || 0) + 1;
    if (s.turn % 2 === 0) { s.pdH.push({ t: s.turn, p: Object.fromEntries(activeParties(s).map(P => [P.id, [round(P.ideo.econ, 2), round(P.ideo.social, 2), round(P.ideo.eco, 2)]])), g: [round(gov.econ, 2), round(gov.social, 2)] }); if (s.pdH.length > 24) s.pdH.shift(); }
  }
  function pdriftStats(s) {
    const gov = govPosition(s);
    return { gov, me: s.mode === 'opp' ? s.me : s.partyId, parties: activeParties(s).map(P => ({ id: P.id, name: P.name, short: P.short, color: P.color, ideo: P.ideo, base: PARTY[P.id] ? PARTY[P.id].ideo : P.ideo, drift: (s.pdrift || {})[P.id] || null, trail: (s.pdH || []).map(h => h.p[P.id]).filter(Boolean) })), log: s.pdLog || [], govTrail: (s.pdH || []).map(h => h.g) };
  }
  function activeParties(s) { return (s.parties || PARTIES.map(p => p.id)).map(id => pty(s, id)); }
  function ideoDot(ax, ideo) { return (ax.econ || 0) * ideo.econ + (ax.social || 0) * ideo.social + (ax.eco || 0) * ideo.eco; }
  function autoDoctrine(ideo) {
    // marqueurs : les mesures les plus liées à la ligne, qui demandent un vrai changement,
    // au plus 3 par axe dominant pour refléter toutes les facettes de la ligne
    const out = {}, perAxis = {};
    POLICIES.map(p => {
      const dot = ideoDot(p.axis, ideo);
      const contrib = ['econ', 'social', 'eco'].map(k => [k, Math.abs((p.axis[k] || 0) * ideo[k])]).sort((x, y) => y[1] - x[1])[0][0];
      let lvl = clamp(Math.round((p.start + clamp(0.55 * dot, -0.4, 0.4)) * 10) / 10, 0, 1);
      if (Math.abs(lvl - p.start) < 0.2) lvl = clamp(Math.round((p.start + Math.sign(dot) * 0.2) * 10) / 10, 0, 1);
      return { p, dot, contrib, lvl };
    }).filter(x => Math.abs(x.dot) >= 0.3 && Math.abs(x.lvl - x.p.start) >= 0.15)
      .sort((a, b) => Math.abs(b.dot) * (1 + Math.abs(b.lvl - b.p.start)) - Math.abs(a.dot) * (1 + Math.abs(a.lvl - a.p.start)) || (b.p.pc - a.p.pc))
      .forEach(x => {
        if (Object.keys(out).length >= 7 || (perAxis[x.contrib] || 0) >= 3) return;
        perAxis[x.contrib] = (perAxis[x.contrib] || 0) + 1;
        out[x.p.id] = x.lvl;
      });
    return out;
  }
  function spectrumLabel(ideo) {
    const e = ideo.econ, so = ideo.social, ec = ideo.eco;
    let base = e < -0.65 ? 'Gauche radicale' : e < -0.2 ? 'Gauche' : e < 0.2 ? 'Centre' : e < 0.6 ? 'Droite' : 'Droite libérale';
    const adj = [];
    if (so > 0.6) adj.push(e >= 0.2 ? 'nationale' : 'souverainiste'); else if (so > 0.3) adj.push('conservatrice'); else if (so < -0.6) adj.push('libertaire'); else if (so < -0.3) adj.push('progressiste');
    if (ec > 0.6) adj.push('écologiste'); else if (ec < -0.5) adj.push('productiviste');
    if (base === 'Centre' && adj.length) base = 'Centre';
    return [base, ...adj].join(' ').replace('Droite libérale nationale', 'Droite nationale-libérale');
  }
  function partyPos(ideo) { return clamp(ideo.econ * 2.2 + ideo.social * 0.8, -3, 3); }
  function makeMyParty(opts) {
    if (opts.custom) {
      const c = opts.custom;
      const ideo = { econ: clamp(+c.ideo.econ || 0, -1, 1), social: clamp(+c.ideo.social || 0, -1, 1), eco: clamp(+c.ideo.eco || 0, -1, 1) };
      const name = String(c.name || 'Mon parti').slice(0, 40);
      return { id: 'joueur', custom: true, name, short: String(c.short || name.split(' ').slice(-1)[0]).slice(0, 14), color: c.color || '#E07A1F',
        ideo, pos: partyPos(ideo), spectrum: spectrumLabel(ideo), pitch: 'Un parti fondé sur votre propre ligne politique.',
        doctrine: autoDoctrine(ideo), traits: (c.traits || []).filter(id => TRAITS[id]).slice(0, 4).map(id => ({ ...TRAITS[id] })) };
    }
    const base = PARTY[opts.partyId] || PARTY.centre;
    return JSON.parse(JSON.stringify(base));
  }
  function customPreview(c) { const p = makeMyParty({ custom: c }); return { spectrum: p.spectrum, doctrine: p.doctrine, pos: p.pos }; }
  const CONGRESS_COST = 10;
  function congressPreview(s, ideo) {
    const saved = s.myParty;
    s.myParty = { ...saved, ideo: { ...ideo }, doctrine: autoDoctrine(ideo) };
    const coh = coherence(s);
    const res = { coherence: coh, doctrine: s.myParty.doctrine, spectrum: spectrumLabel(ideo), shift: Math.abs(ideo.econ - saved.ideo.econ) + Math.abs(ideo.social - saved.ideo.social) + Math.abs(ideo.eco - saved.ideo.eco) };
    s.myParty = saved;
    return res;
  }
  function holdCongress(s, ideo) {
    if (s.congressTerm === s.term) return { ok: false, error: 'Un seul congrès par mandat.' };
    if (s.capital < CONGRESS_COST) return { ok: false, error: `Capital politique insuffisant (${CONGRESS_COST} requis).` };
    const cur = s.myParty.ideo;
    const nv = { econ: clamp(ideo.econ, cur.econ - 0.5, cur.econ + 0.5), social: clamp(ideo.social, cur.social - 0.5, cur.social + 0.5), eco: clamp(ideo.eco, cur.eco - 0.5, cur.eco + 0.5) };
    ['econ', 'social', 'eco'].forEach(k => { nv[k] = clamp(Math.round(nv[k] * 10) / 10, -1, 1); });
    const shift = Math.abs(nv.econ - cur.econ) + Math.abs(nv.social - cur.social) + Math.abs(nv.eco - cur.eco);
    s.capital -= CONGRESS_COST;
    const oldIdeo = { ...cur };
    s.myParty.ideo = nv; s.myParty.doctrine = autoDoctrine(nv); s.myParty.spectrum = spectrumLabel(nv); s.myParty.pos = partyPos(nv);
    s.myParty.pitch = `Ligne redéfinie au congrès de ${quarterLabel(s.turn)}.`;
    s.loyalty = clamp(s.loyalty - 0.05 - 0.12 * shift, 0, 1);
    if (s.rival) s.rival.infl = clamp(s.rival.infl + 0.12 * shift, 0, 1);
    if (s.deal) s.deal.satisfaction = clamp(s.deal.satisfaction + 0.3 * (similarity(nv, pty(s, s.deal.partner).ideo) - similarity(oldIdeo, pty(s, s.deal.partner).ideo)), 0, 1);
    s.congressTerm = s.term;
    log(s, 'election', `Congrès du parti : nouvelle ligne « ${s.myParty.spectrum} »${shift > 0.6 ? ', un virage qui laisse des traces chez les militants' : ''}.`);
    s.mood = moods(s).m; s.poll = poll(s).value;
    return { ok: true };
  }
  function honeymoon(s) { return clamp((s.turn - (s.leaderSince || 0) - 3) / 8, 0, 1); }
  function partyIdeal(s, pid, partyId) {
    const party = pty(s, partyId || s.partyId);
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
      if (s.lev) LEVERS.forEach(l => {
        if (l.opts) { const o = l.opts[s.lev[l.id]]; if (o && o.axis) num += 0.4 * (o.axis[k] || 0); return; }
        const a = l.axis[k] || 0; if (a) num += 0.4 * a * (s.lev[l.id] - l.start) / l.span;
      });
      out[k] = clamp(POS_BASE[k] + (den ? 3.5 * num / den : 0), -1, 1);
    });
    return out;
  }
  function poll(s, moodOverride, extra) {
    const V = voters(s.seed);
    const m = moodOverride || s.mood;
    const aff = partyAffinity(s);
    const thr = threshold(s);
    const glob = 0.3 * (s.ind.confiance - (s.indStart ? s.indStart.confiance : 0.45) - 0.05) + 0.027 + 0.015 * (s.crisis ? s.crisis.rally : 0);
    let yes = 0, tot = 0;
    const gYes = {}, gTot = {};
    GROUPS.forEach(g => { gYes[g.id] = 0; gTot[g.id] = 0; });
    const E = effGroups(s);
    const rt = regionalBias(s);
    const rYes = REGIONS.map(() => 0), rTot = REGIONS.map(() => 0);
    for (let i = 0; i < V.list.length; i++) {
      const v = V.list[i], gs = E[i];
      let sum = 0;
      for (const g of gs) sum += m[g] + aff[g] + (extra ? (extra[g] || 0) : 0);
      const score = sum / gs.length + v.bias + glob + (rt[REGIONS[v.region].id] || 0);
      const p = sigmoid((score - thr) / 0.07);
      const turnout = 0.5 + 0.45 * Math.min(1, Math.abs(score - thr) * 3);
      yes += p * turnout; tot += turnout;
      rYes[v.region] += p * turnout; rTot[v.region] += turnout;
      for (const g of gs) { gYes[g] += p; gTot[g] += 1; }
    }
    const byGroup = {};
    GROUPS.forEach(g => { byGroup[g.id] = gTot[g.id] ? gYes[g.id] / gTot[g.id] : 0; });
    const byRegion = REGIONS.map((r, k) => rTot[k] ? rYes[k] / rTot[k] : 0);
    const size = {}; GROUPS.forEach(g => { size[g.id] = gTot[g.id] / V.list.length; });
    return { value: yes / tot, byGroup, byRegion, turnout: tot / V.list.length, size };
  }

  // --------------------------------------------------------------------------- parlement
  function factions(s) {
    return activeParties(s).map(p => ({
      id: p.id, name: p.name, short: p.short, color: p.color, ideo: p.ideo, pos: p.pos, seats: s.seats[p.id] || 0,
      role: p.id === s.partyId ? 'gouvernement' : s.coalition.includes(p.id) ? 'coalition' : 'opposition'
    }));
  }
  // penchant d'un groupe parlementaire pour le texte (>0 : va dans son sens)
  function levAxis(id, from, to, ideo) {
    const l = LEV[id];
    if (l.opts) return 6 * (similarity(l.opts[to].axis || {}, ideo) - similarity(l.opts[from].axis || {}, ideo));
    return similarity(l.axis, ideo) * 6 * (to - from) / l.span;
  }
  function billLean(s, policyId, dPol, ch, ideo) {
    let a = similarity(POL[policyId].axis, ideo) * 10 * dPol;
    ch.forEach(x => { a += levAxis(x.id, x.from, x.to, ideo); });
    return a;
  }
  const AMEND_BONUS = 1.1;
  function factionBase(s, f, opts) {
    let base = f.role === 'gouvernement' ? 3.2 * s.loyalty - 0.6
      : f.role === 'coalition' ? -0.2 + 2.2 * (s.deal ? s.deal.satisfaction : 0.6)
      : -1.3 + (s.coalition.length ? 0 : 1.0 * Math.max(0, similarity(pty(s, f.id).ideo, pty(s, s.partyId).ideo))) - 1.5 * Math.max(0, polarV(s) - 0.42);
    if (opts.negotiate) base += hasTrait(s, 'broker') ? 1.2 : 0.9;
    if (f.role !== 'gouvernement') base += crisisBonus(s);
    (opts.amends || []).forEach(am => { if (am.fid === f.id) base += am.state === 'ok' ? AMEND_BONUS : -0.25; });
    return base;
  }
  // « qui paie ? » : ce que coûte un texte par an (Md€, + = dépense), net des autres textes déposés le même trimestre
  // même calcul que la fiche de la mesure : le solde complet avec et sans le texte
  function billMoney(s, pid, to, ch) {
    const b0 = finances(s).balance, pol = s.pol[pid], eff = s.eff[pid], lev = s.lev, le = s.levEff;
    s.pol[pid] = to; s.eff[pid] = to; s.lev = { ...lev }; s.levEff = { ...le };
    (ch || []).forEach(x => { s.lev[x.id] = x.to; s.levEff[x.id] = LEV[x.id].opts ? 1 : x.to; });
    const b1 = finances(s).balance;
    s.pol[pid] = pol; s.eff[pid] = eff; s.lev = lev; s.levEff = le;
    return b0 - b1;
  }
  function fiscNet(s, pid, to, ch) {
    if (-(s.lastBalance || 0) / s.gdp <= 0.05) return { own: 0, others: 0, net: 0 }; // sous 5 % de déficit, la question ne se pose pas
    const own = billMoney(s, pid, to, ch), others = (s.bills || []).filter(b => b.id !== pid).reduce((a, b) => a + billMoney(s, b.id, b.to, levChanges(s, b.levers)), 0);
    return { own, others, net: own > 0 ? Math.max(0, own + Math.min(0, others)) : own };
  }
  // plus le déficit est lourd, plus les députés rechignent à voter une dépense sans recette en face
  function fiscPenalty(s, net) { const d = -(s.lastBalance || 0) / s.gdp - 0.05; if (net < 0.5 || d <= 0) return 0; return Math.min(3.2, 70 * d) * clamp(net / (0.0025 * s.gdp), 0.3, 1); }
  function billSupport(s, policyId, to, opts = {}) {
    const dPol = to - s.pol[policyId];
    const ch = levChanges(s, opts.levers);
    const fisc = fiscNet(s, policyId, to, ch), pen = fiscPenalty(s, fisc.net);
    const res = { factions: [], yes: 0, sd: 0, prob: 0, fisc: { ...fisc, pen, def: -(s.lastBalance || 0) / s.gdp } };
    factions(s).forEach(f => {
      const a = billLean(s, policyId, dPol, ch, pty(s, f.id).ideo);
      const base = factionBase(s, f, opts) - pen * (f.role === 'gouvernement' ? 0.85 : 1) * (1 + 0.5 * pty(s, f.id).ideo.econ) + lobbying(s, pty(s, f.id).ideo, policyId, dPol, ch);
      let pr = sigmoid(base + 1.3 * a), cur = null;
      if (f.id === s.partyId && s.party) { cur = partyVote(s, policyId, dPol, ch, base); pr = cur.p; }
      if (s.mode === 'opp' && f.id === s.me && s.opp && s.opp.stance[policyId]) pr = { pour: 0.95, contre: 0.03, abstention: 0.1 }[s.opp.stance[policyId]] ?? pr;
      res.factions.push({ ...f, p: pr, a, base, cur });
      res.yes += f.seats * pr;
      res.sd += f.seats * pr * (1 - pr) * 18;
    });
    res.sd = Math.sqrt(Math.max(res.sd, 1));
    res.prob = normCdf((res.yes - (MAJORITY - 0.5)) / res.sd);
    return res;
  }
  // lignes rouges : pour un réglage donné, la valeur à partir de laquelle chaque groupe bascule
  function redLines(s, policyId, to, levers, ctrl, opts = {}) {
    const sup = billSupport(s, policyId, to, { ...opts, levers });
    const p = POL[policyId];
    let cur, lo, hi;
    if (ctrl === 'pol') { cur = polVal(policyId, to); lo = Math.min(p.u[0], p.u[1]); hi = Math.max(p.u[0], p.u[1]); }
    else { const l = LEV[ctrl]; if (l.opts || l.toggle) return []; cur = levers && levers[ctrl] != null ? levSnap(ctrl, levers[ctrl]) : s.lev[ctrl]; lo = l.min; hi = l.max; }
    return sup.factions.filter(f => f.seats > 0).map(f => {
      const ideo = pty(s, f.id).ideo;
      const k = ctrl === 'pol' ? similarity(p.axis, ideo) * 10 / (p.u[1] - p.u[0]) : similarity(LEV[ctrl].axis, ideo) * 6 / LEV[ctrl].span;
      const z = f.base + 1.3 * f.a;
      if (Math.abs(k) < 1e-9) return { ...f, at: null, side: z >= 0 ? 'all' : 'none' };
      const at = cur - z / (1.3 * k);
      const side = k > 0 ? 'above' : 'below';
      if (at <= lo) return { ...f, at: null, side: k > 0 ? 'all' : 'none' };
      if (at >= hi) return { ...f, at: null, side: k > 0 ? 'none' : 'all' };
      return { ...f, at, side };
    });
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
    if (isReversal(s, policyId, to)) mult *= 1.5;
    if (s.dessein && DESS[s.dessein.id].cheap.includes(policyId)) mult *= 0.75;
    // une mesure qui fait peu de perdants coûte peu ; un simple ajustement coûte 1
    const dir = Math.sign(to - from);
    const neg = Object.values(p.grp).reduce((a, w) => a + Math.max(0, -w * dir), 0), all = Object.values(p.grp).reduce((a, w) => a + Math.abs(w), 0) || 1;
    const controversy = 0.35 + 0.9 * neg / all;
    if (d <= 0.051 && !isReversal(s, policyId, to)) return Math.max(1, Math.ceil(p.pc * d * controversy * mult));
    return Math.ceil((p.pc * d * 1.1 * controversy + 1 + (from === 0 ? 3 : 0) + (to === 0 ? 2 : 0)) * mult);
  }
  const FORCE_COST = 12;
  const NEGOTIATE_COST = 4;
  function negotiateCost(s) { return hasTrait(s, 'broker') ? 2 : NEGOTIATE_COST; }

  function allocateSeats(s, share) {
    const others = activeParties(s).filter(p => p.id !== s.partyId);
    others.sort((a, b) => similarity(pty(s, s.partyId).ideo, b.ideo) - similarity(pty(s, s.partyId).ideo, a.ideo));
    const prop = s.lev ? s.lev.proportionnelle / 100 : 0;
    const mine = Math.round(SEATS * clamp(prop * share * 0.88 + (1 - prop) * (share * 0.7 + (share > 0.5 ? 0.08 : 0)), 0.05, 0.85));
    const rest = SEATS - mine;
    const weights = (hasTrait(s, 'isolated') ? [0.15, 0.17, 0.22, 0.24, 0.22] : [0.26, 0.17, 0.2, 0.19, 0.18]).slice(0, others.length);
    const tw = weights.reduce((a, b) => a + b, 0);
    const seats = { [s.partyId]: mine };
    let left = rest;
    others.forEach((p, i) => { const n = i === others.length - 1 ? left : Math.round(rest * weights[i] / tw); seats[p.id] = n; left -= n; });
    s.seats = seats;
    s.coalition = [];
    s.deal = null; s.unionNat = null;
    s.coalitionOffers = makeOffers(s);
    s.coalitionBrokeThisTerm = false;
  }

  // --------------------------------------------------------------------------- coalition
  function makeOffers(s) {
    const others = activeParties(s).filter(p => p.id !== s.partyId)
      .sort((a, b) => similarity(pty(s, s.partyId).ideo, b.ideo) - similarity(pty(s, s.partyId).ideo, a.ideo)).slice(0, 3);
    return others.map((p, rank) => {
      const gaps = POLICIES.map(pol => { const id = partyIdeal(s, pol.id, p.id); return id ? { pid: pol.id, gap: id.level - s.pol[pol.id] } : null; })
        .filter(x => x && Math.abs(x.gap) >= 0.15).sort((a, b) => Math.abs(b.gap) - Math.abs(a.gap)).slice(0, rank === 0 ? 2 : 3);
      const demands = gaps.map(g => ({ pid: g.pid, from: s.pol[g.pid], to: clamp(Math.round((s.pol[g.pid] + Math.sign(g.gap) * Math.min(0.3, Math.abs(g.gap))) * 10) / 10, 0, 1), dir: Math.sign(g.gap), deadline: s.turn + 8, state: 'open' }));
      const ministry = demands.length ? POL[demands[0].pid].cat : 'institutions';
      return { partner: p.id, seats: s.seats[p.id] || 0, demands, ministry, total: (s.seats[s.partyId] || 0) + (s.seats[p.id] || 0) };
    });
  }
  function genPersonFor(s, partyId) {
    const m = genPerson(s, pty(s, partyId).ideo);
    m.party = partyId;
    return m;
  }
  function acceptCoalition(s, index) {
    if (!s.coalitionOffers) return { ok: false };
    const offer = index == null || index < 0 ? null : s.coalitionOffers[index];
    s.coalitionOffers = null;
    if (!offer) {
      s.coalition = []; s.deal = null;
      const alone = (s.seats[s.partyId] || 0) >= MAJORITY;
      log(s, 'info', alone ? 'Vous gouvernez seul, avec la majorité absolue.' : 'Vous formez un gouvernement minoritaire : chaque loi devra trouver des voix dans l’opposition.');
    } else {
      s.coalition = [offer.partner];
      s.deal = { partner: offer.partner, demands: offer.demands.map(d => ({ ...d })), ministry: offer.ministry, satisfaction: 0.7 };
      const old = s.cabinet[offer.ministry];
      const neu = genPersonFor(s, offer.partner);
      neu.loyalty = 0.6; neu.since = s.turn;
      s.cabinet[offer.ministry] = neu;
      if (old && !old.party) s.candidates.push(old);
      log(s, 'info', `Accord de coalition avec ${pty(s, offer.partner).name}. ${neu.name} entre au gouvernement (${MINISTRIES.find(m => m.id === offer.ministry).name}).`);
    }
    updateOpposition(s);
    s.mood = moods(s).m; s.poll = poll(s).value;
    return { ok: true };
  }
  function dealTurn(s, report) {
    const d = s.deal;
    if (!d) return;
    d.demands.forEach(x => {
      if (x.state !== 'open') return;
      const reached = x.dir > 0 ? s.pol[x.pid] >= x.to - 0.02 : s.pol[x.pid] <= x.to + 0.02;
      if (reached) { x.state = 'done'; d.satisfaction = clamp(d.satisfaction + 0.15, 0, 1); log(s, 'vote-ok', `${pty(s, d.partner).short} salue le respect de l’accord : ${POL[x.pid].name}.`); }
      else if (s.turn > x.deadline) { x.state = 'failed'; d.satisfaction = clamp(d.satisfaction - 0.25, 0, 1); log(s, 'crise', `${pty(s, d.partner).short} accuse le gouvernement de trahir l’accord : ${POL[x.pid].name} n’a pas été réformé.`); }
    });
    d.satisfaction = clamp(d.satisfaction - 0.015 * Math.max(0, polarV(s) - 0.5), 0, 1);
    if (s.poll < 0.4 && !(s.crisis && s.crisis.rally > 0.3)) d.satisfaction = clamp(d.satisfaction - 0.02, 0, 1);
    d.satisfaction = clamp(d.satisfaction + (0.6 - d.satisfaction) * 0.02, 0, 1);
    if (d.satisfaction < 0.15) {
      const name = pty(s, d.partner).name;
      const m = s.cabinet[d.ministry];
      if (m && m.party === d.partner) { const k = Math.floor(rand(s) * s.candidates.length); const neu = s.candidates.splice(k, 1)[0]; neu.since = s.turn; s.cabinet[d.ministry] = neu; }
      s.coalition = s.coalition.filter(id => id !== d.partner); s.deal = null; s.coalitionBrokeThisTerm = true;
      report.coalitionBreak = name;
      log(s, 'crise', `${name} quitte la coalition. Vous gouvernez désormais en minorité.`);
      updateOpposition(s);
    }
  }

  // --------------------------------------------------------------------------- opposition
  const ATTACKS = {
    economie: 'Le pays est à l’arrêt et ce gouvernement regarde ailleurs.', emploi: 'Le chômage explose sous ce gouvernement.',
    sante: 'Nos hôpitaux s’effondrent.', education: 'L’école est abandonnée.', securite: 'L’insécurité gagne chaque quartier.',
    environnement: 'Ce gouvernement sacrifie la planète.', egalite: 'Les inégalités n’ont jamais été aussi fortes.',
    innovation: 'Nous décrochons face au reste du monde.', logement: 'Se loger est devenu impossible.',
    libertes: 'Nos libertés reculent jour après jour.', confiance: 'Ce gouvernement ment aux Français.', dette: 'La dette est hors de contrôle.'
  };
  function updateOpposition(s) {
    const opp = activeParties(s).filter(p => p.id !== s.partyId && !s.coalition.includes(p.id)).sort((a, b) => (s.seats[b.id] || 0) - (s.seats[a.id] || 0))[0];
    if (!s.opposition) s.opposition = { names: {}, credibility: 0.5, attacks: [] };
    if (!s.opposition.names[opp.id]) s.opposition.names[opp.id] = genPersonFor(s, opp.id).name;
    s.opposition.party = opp.id;
    s.opposition.leader = s.opposition.names[opp.id];
  }
  function oppTurn(s, report) {
    const o = s.opposition;
    let worst = null, wv = -Infinity; const cands = [];
    if (s.fig0) figures(s).forEach(f => { if (!f.primary || !f.good || s.fig0[f.id] == null || (f.id === 'inflation' && f.value < 3)) return; const z = (s.fig0[f.id] - f.value) * f.good / goalStep(f); cands.push({ f, z }); });
    const recent = o.attacks.slice(0, 2).map(a => a.topic);
    cands.sort((a, b) => b.z - a.z);
    const pick = cands.slice(0, 4).find(c => !recent.includes(c.f.id) && c.z > 0) || cands[0];
    if (pick) { worst = pick.f; wv = pick.z; }
    if (!worst) return;
    const val = fmtFig(worst, worst.value);
    // rien ne s'est dégradé : pas d'attaque sur un chiffre qui s'améliore, l'opposition se rabat sur le procès en immobilisme
    const GEN = ['Ce gouvernement gère, il ne change rien à la vie des gens.', 'Des chiffres qui flattent, mais personne ne voit la différence en fin de mois.', 'Où est le grand projet pour le pays ? Nous n’en voyons aucun.'];
    const text = !(wv > 0) ? GEN[s.turn % GEN.length] : FIG_ATTACK[worst.id] ? FIG_ATTACK[worst.id](val) : `${worst.label} : ${val}. Voilà le bilan de ce gouvernement.`;
    const groups = worst.ind ? GROUPS.filter(g => g.w[worst.ind]).map(g => g.id) : (THEME_GROUPS[worst.theme] || ['classeMoyenne']);
    const strength = (s.riposte === s.turn ? 0.4 : 1) * (0.004 + 0.008 * o.credibility) * (wv > 1 ? 1.3 : wv > 0 ? 1 : 0.5);
    groups.forEach(g => { s.moodTemp[g] = (s.moodTemp[g] || 0) - strength; });
    o.attacks.unshift({ turn: s.turn, topic: worst.id, text }); o.attacks = o.attacks.slice(0, 6);
    report.attack = { leader: o.leader, party: o.party, topic: worst.ind || 'stats', text, fig: worst.id };
  }

  // programme chiffré de l'opposition : refait chaque année, selon sa ligne et ce qui préoccupe les électeurs
  function oppProgram(s) {
    const o = s.opposition, oppId = o.party, sc = s.gdp / GDP0;
    const top = s.sal ? Object.entries(s.sal).sort((a, b) => b[1] - a[1]).slice(0, 3).map(x => x[0]) : [];
    const hot = new Set(ISSUES.filter(i => top.includes(i.id)).flatMap(i => i.inds));
    const pollNow = poll(s).value, cands = [];
    POLICIES.forEach(p => {
      const id = partyIdeal(s, p.id, oppId);
      if (!id || Math.abs(id.level - s.pol[p.id]) < 0.15) return;
      const to = clamp(Math.round((s.pol[p.id] + clamp(id.level - s.pol[p.id], -0.3, 0.3)) * 10) / 10, 0, 1);
      if (Math.abs(to - s.pol[p.id]) < 0.05) return;
      const g = grpImpact(s, p.id, to);
      const m2 = { ...s.mood }; Object.entries(g).forEach(([k, v]) => { m2[k] = clamp(m2[k] + v, -1, 1); });
      const gain = poll(s, m2).value - pollNow;
      const topical = Object.entries(p.fx).some(([k, w]) => hot.has(k) && w * (to - s.pol[p.id]) > 0) ? 0.004 : 0;
      const money = p.cost ? -p.cost * (to - s.pol[p.id]) * sc : p.revenue ? p.revenue * (to - s.pol[p.id]) * Math.pow(sc, 1.15) : 0;
      // vos réformes du mandat : l'opposition promet de les défaire, surtout quand elles sont impopulaires
      const rf = (s.reforms || []).filter(r => r.pid === p.id && r.turn >= (s.termStart || 0) && Math.sign(to - s.pol[p.id]) === Math.sign(r.from - r.to)), pop = rf.reduce((a, r) => a + (r.pop || 0), 0);
      cands.push({ pid: p.id, from: s.pol[p.id], to, grp: g, score: gain + topical + (rf.length ? 0.003 + Math.max(0, -pop) * 0.3 : 0), money, topical: !!topical, revert: rf.length ? { turn: rf[rf.length - 1].turn, pop } : null });
    });
    const items = cands.sort((a, b) => b.score - a.score).slice(0, 5);
    const cost = -items.reduce((a, x) => a + x.money, 0);
    const cred = clamp(1 - Math.max(0, cost - 20) / 60, 0.2, 1);
    return { party: oppId, turn: s.turn, items, cost, cred, verdict: cred > 0.85 ? 'Chiffrage jugé crédible' : cred > 0.5 ? `Financement flou : ${Math.round(cost - 20)} Md€ par an sans recettes en face` : `Programme jugé irréaliste : ${Math.round(cost)} Md€ par an de dépenses non financées` };
  }
  // vos échecs, chiffres à l'appui : l'opposition s'en sert contre vous
  function oppAttacks(s) {
    if (!s.opposition || !s.indStart || s.turn - (s.termStart || 0) < 2) return [];
    const st = s.indStart, E = econStats(s), out = [], f1 = v => (Math.round(v * 10) / 10).toLocaleString('fr-FR'), dI = k => (s.ind[k] ?? 0.5) - (st[k] ?? s.ind[k] ?? 0.5);
    if (s.u0 != null) { const d = (E.unemployment - s.u0) * 100; if (d > 0.3) out.push({ id: 'chomage', w: d / 1.5, text: `Le chômage a monté de ${f1(d)} point${d >= 2 ? 's' : ''} depuis votre arrivée`, grp: { ouvriers: 1, jeunes: 0.6, precaires: 0.6 }, act: { kind: 'policy', id: 'droit_travail' } }); }
    { const r0 = s.debtRatio0 ?? s.debt / s.gdp, d = (s.debt / s.gdp - r0) * 100; if (d > 2) out.push({ id: 'dette', w: d / 6, text: `La dette a gonflé de ${f1(d)} points de PIB : « vous laissez l’ardoise à nos enfants »`, grp: { retraites: 0.6, entrepreneurs: 0.8, conservateurs: 0.6 }, act: { kind: 'view', id: 'budget' } }); }
    if (s.inc0) { const d = incomes(s).poverty - s.inc0.poverty; if (d > 0.4) out.push({ id: 'pauvrete', w: d / 1.5, text: `${f1(d)} point${d >= 2 ? 's' : ''} de pauvreté en plus sous votre mandat`, grp: { precaires: 1, familles: 0.5 }, act: { kind: 'policy', id: 'revenu_base' } }); }
    { const d = dI('pouvoir_achat'); if (d < -0.03) out.push({ id: 'pa', w: -d / 0.08, text: 'Le pouvoir d’achat recule : « la vie est plus chère qu’en arrivant »', grp: { familles: 1, ouvriers: 0.8, retraites: 0.6 }, act: { kind: 'view', id: 'stats' } }); }
    { const d = dI('securite'); if (d < -0.03) out.push({ id: 'secu', w: -d / 0.08, text: 'L’insécurité progresse : « l’État a perdu le contrôle »', grp: { retraites: 1, conservateurs: 1, ruraux: 0.5 }, act: { kind: 'policy', id: 'police' } }); }
    { const d = dI('sante'); if (d < -0.03) out.push({ id: 'sante', w: -d / 0.08, text: 'L’hôpital se dégrade : urgences fermées, déserts médicaux', grp: { retraites: 0.8, ruraux: 0.6, fonctionnaires: 0.4 }, act: { kind: 'policy', id: 'hopital' } }); }
    { const d = dI('logement'); if (d < -0.03) out.push({ id: 'logement', w: -d / 0.08, text: 'Se loger coûte toujours plus cher', grp: { jeunes: 1, familles: 0.6 }, act: { kind: 'policy', id: 'logement_social' } }); }
    if ((E.growth || 0) < -0.002) out.push({ id: 'recession', w: 0.8, text: 'Le pays est en récession : « votre politique a cassé la croissance »', grp: { entrepreneurs: 1, ouvriers: 0.6, jeunes: 0.4 }, act: { kind: 'view', id: 'stats' } });
    (s.reforms || []).filter(r => r.turn >= (s.termStart || 0) && (r.pop || 0) < -0.008 && Math.abs(s.pol[r.pid] - r.to) < 0.05).slice(-2).forEach(r => out.push({ id: 'ref_' + r.pid, w: -r.pop / 0.02, text: `Votre réforme « ${POL[r.pid].name.toLowerCase()} » : « nous l’abrogerons »`, grp: {}, act: { kind: 'policy', id: r.pid } }));
    return out.map(a => ({ ...a, w: clamp(a.w, 0, 1.5), grp: Object.fromEntries(Object.entries(a.grp).filter(([g]) => GROUPS.some(G => G.id === g))) })).sort((a, b) => b.w - a.w).slice(0, 4);
  }
  // ce qui attire chaque groupe vers l'opposition ; les mesures que vous reprenez ne lui rapportent plus rien
  function oppAppeal(s) {
    const pr = s.opposition && s.opposition.program; if (!pr) return {};
    const AT = oppAttacks(s), sev = clamp(AT.reduce((a, x) => a + x.w, 0) / 3, 0, 1);
    const w = clamp((s.turn - (s.termStart || 0)) / Math.max(4, s.electionTurn - (s.termStart || 0)), 0.25, 1) * (0.4 + 0.6 * pr.cred) * 0.45 * (1 + 0.5 * sev);
    const out = {};
    pr.items.forEach(x => { if (oppTaken(s, x)) return; Object.entries(x.grp).forEach(([g, v]) => { out[g] = (out[g] || 0) + v * w; }); });
    AT.forEach(x => Object.entries(x.grp).forEach(([g, v]) => { out[g] = (out[g] || 0) + 0.008 * x.w * v; }));
    Object.keys(out).forEach(g => { out[g] = clamp(out[g], -0.06, 0.06); });
    return out;
  }
  function oppTaken(s, x) { return Math.abs(s.pol[x.pid] - x.to) <= Math.abs(x.from - x.to) / 2 + 1e-9 || !!(s.program && inCampaign(s) && s.program.items.some(i => i.pid === x.pid && Math.sign(i.to - i.from) === Math.sign(x.to - x.from))); }
  function makeOppBill(s) {
    const oppId = s.opposition.party;
    let best = null;
    POLICIES.forEach(p => {
      const id = partyIdeal(s, p.id, oppId);
      if (!id || Math.abs(id.level - s.pol[p.id]) < 0.2) return;
      const to = clamp(Math.round((s.pol[p.id] + Math.sign(id.level - s.pol[p.id]) * 0.2) * 10) / 10, 0, 1);
      const pv = preview(s, p.id, to);
      if (pv.pollDelta > 0.002 && (!best || pv.pollDelta > best.gain)) best = { pid: p.id, to, from: s.pol[p.id], gain: pv.pollDelta };
    });
    return best;
  }
  function resolveOppBill(s, choice) {
    const b = s.oppBill;
    if (!b) return { ok: false };
    const p = POL[b.pid];
    const own = similarity(p.axis, pty(s, s.partyId).ideo) * (b.to - b.from) * 10;
    if (choice === 'amender') {
      if (s.capital < 5) return { ok: false, error: 'Capital politique insuffisant (5 requis).' };
      s.capital -= 5;
      s.pol[b.pid] = clamp(Math.round((b.from + (b.to - b.from) / 2) * 20) / 20, 0, 1);
      s.loyalty = clamp(s.loyalty - 0.02, 0, 1);
      log(s, 'event', `Vous reprenez en l’amendant la proposition de l’opposition : ${p.name}.`);
    } else if (choice === 'soutenir') {
      s.pol[b.pid] = b.to;
      if (own < 0) s.loyalty = clamp(s.loyalty + 0.05 * own, 0, 1);
      s.opposition.credibility = clamp(s.opposition.credibility + 0.1, 0, 1);
      log(s, 'event', `La proposition de l’opposition « ${p.name} » est adoptée avec vos voix.`);
    } else {
      Object.entries(p.grp).forEach(([g, w]) => { const v = w * (b.to - b.from); if (v > 0) s.moodTemp[g] = (s.moodTemp[g] || 0) - v * 0.5; });
      s.opposition.credibility = clamp(s.opposition.credibility - 0.03, 0, 1);
      log(s, 'event', `Votre majorité rejette la proposition de l’opposition : ${p.name}.`);
    }
    s.oppBill = null;
    s.mood = moods(s).m; s.poll = poll(s).value;
    return { ok: true };
  }

  // --------------------------------------------------------------------------- rival interne
  function rivalTurn(s, report, coh, hw) {
    const r = s.rival;
    let d = 0.06 * (0.5 - coh) * hw + 0.05 * (0.45 - s.poll) + 0.02 * (report.votes.filter(v => !v.passed && !v.navette).length) - 0.006;
    if (r.inCabinet) d *= 0.5;
    r.infl = clamp(r.infl + d, 0, 1);
    if (r.infl > 0.6) {
      s.loyalty = clamp(s.loyalty - 0.015, 0, 1);
      if (rand(s) < 0.35) { log(s, 'crise', `${r.name} critique ouvertement votre ligne et rassemble ses soutiens.`); report.rivalNoise = true; }
    }
  }
  function rivalAction(s, kind) {
    const r = s.rival;
    if (kind === 'coopt') {
      if (r.inCabinet) return { ok: false, error: 'Votre rival est déjà au gouvernement.' };
      if (s.capital < 6) return { ok: false, error: 'Capital politique insuffisant (6 requis).' };
      s.capital -= 6;
      const cat = Object.entries(s.cabinet).filter(([, m]) => !m.party).sort((a, b) => a[1].comp - b[1].comp)[0][0];
      const old = s.cabinet[cat];
      const m = genPerson(s); m.name = r.name; m.comp = 0.62; m.loyalty = 0.35; m.rival = true; m.party = undefined; m.since = s.turn;
      s.cabinet[cat] = m; s.candidates.push(old);
      r.inCabinet = true; r.infl = clamp(r.infl - 0.3, 0, 1);
      log(s, 'info', `${r.name} entre au gouvernement (${MINISTRIES.find(x => x.id === cat).name}). Son influence se dilue… pour l’instant.`);
    } else {
      if (s.capital < 8) return { ok: false, error: 'Capital politique insuffisant (8 requis).' };
      s.capital -= 8;
      s.loyalty = clamp(s.loyalty - 0.04, 0, 1);
      if (rand(s) < 0.7) { r.infl = clamp(r.infl - 0.25, 0, 1); log(s, 'info', `Vous recadrez publiquement ${r.name}. Ses soutiens se font discrets.`); return { ok: true, won: true }; }
      r.infl = clamp(r.infl + 0.1, 0, 1); log(s, 'crise', `Votre attaque contre ${r.name} se retourne contre vous.`); return { ok: true, won: false };
    }
    return { ok: true };
  }
  function runPrimary(s) {
    const r = s.rival;
    const coh = coherence(s);
    const p = sigmoid(5 * (s.poll - 0.45) + 4 * (coh - 0.5) - 4 * (r.infl - 0.55) + 0.8);
    const share = clamp(0.5 + (p - 0.5) * 0.5 + gauss(s) * 0.04, 0.05, 0.95);
    const won = share > 0.5;
    if (won) { r.infl = 0.1; s.loyalty = clamp(s.loyalty + 0.1, 0, 1); s.primaryWon = true; log(s, 'election', `Vous remportez la primaire face à ${r.name} avec ${(share * 100).toFixed(0)} % des voix des militants.`); }
    else { s.gameOver = { reason: 'primaire', share, turn: s.turn, rival: r.name }; log(s, 'election', `${r.name} remporte la primaire (${((1 - share) * 100).toFixed(0)} %). Votre parti vous retire son investiture.`); }
    return { won, share, rival: r.name };
  }

  // --------------------------------------------------------------------------- médias et sondages
  function mediaInit(s) {
    s.media = Object.fromEntries(MEDIA.map(m => [m.id, clamp(similarity(m.ideo, pty(s, s.partyId).ideo) * 0.8, -0.8, 0.8)]));
    s.media0 = { ...s.media };
  }
  function mediaTurn(s, report) {
    const pos = govPosition(s);
    MEDIA.forEach(m => {
      const target = clamp(0.8 * similarity(m.ideo, pos) + 0.3 * similarity(m.ideo, pty(s, s.partyId).ideo) + 0.6 * (s.poll - 0.47) + 0.5 * (s.ind.confiance - 0.45), -1, 1);
      s.media[m.id] = clamp(s.media[m.id] + (target - s.media[m.id]) * 0.2 + gauss(s) * (m.volatile ? 0.08 : 0.03), -1, 1);
    });
    report.headlines = headlines(s, report);
    s.headlines = report.headlines;
  }
  function mediaAction(s, kind, id) {
    if (s.mediaActed === s.turn) return { ok: false, error: 'Une seule opération de communication par trimestre.' };
    if (kind === 'press') {
      if (s.capital < 3) return { ok: false, error: 'Capital politique insuffisant (3 requis).' };
      s.capital -= 3; MEDIA.forEach(m => { s.media[m.id] = clamp(s.media[m.id] + 0.1, -1, 1); });
      s.riposte = s.turn;
      log(s, 'info', 'Conférence de presse : vous défendez votre bilan et répondez à l’opposition.');
    } else {
      if (s.capital < 2) return { ok: false, error: 'Capital politique insuffisant (2 requis).' };
      s.capital -= 2; MEDIA.forEach(m => { s.media[m.id] = clamp(s.media[m.id] + (m.id === id ? 0.25 : -0.03), -1, 1); });
      log(s, 'info', `Entretien exclusif accordé à ${MED[id].name}.`);
    }
    s.mediaActed = s.turn;
    s.mood = moods(s).m; s.poll = poll(s).value;
    return { ok: true };
  }
  function headlines(s, report) {
    const ev = [];
    if (report.censure) ev.push({ k: 'censure', passed: report.censure.passed });
    if (report.coalitionBreak) ev.push({ k: 'break', name: report.coalitionBreak });
    if (report.split) ev.push({ k: 'split', n: report.split.n });
    report.newSituations.forEach(id => ev.push({ k: 'sit', id }));
    report.votes.forEach(v => ev.push({ k: v.navette ? 'navette' : v.passed ? 'law' : 'fail', v }));
    if (report.figMove) ev.push({ k: 'fig', m: report.figMove });
    if (report.attack) ev.push({ k: 'attack', a: report.attack });
    (report.events || []).forEach(e => { if (/^firm_/.test(e.kind)) ev.push({ k: 'firm', e }); else if (/^actor_/.test(e.kind)) ev.push({ k: 'actor', e }); else if (!/^(gp_prop|nb_|trade_end|deal_)/.test(e.kind)) ev.push({ k: 'event', e }); });
    if (report.topIssue && ISSUE[report.topIssue]) ev.push({ k: 'issue', id: report.topIssue });
    ev.push({ k: 'poll', d: report.deltaPoll || 0 });
    { const ti = topIssue(s); if (ti && ti !== report.topIssue) ev.push({ k: 'issue2', id: ti }); }
    { const gs = GROUPS.map(g => ({ g, m: (s.mood || {})[g.id] || 0 })).sort((a, b) => Math.abs(b.m) - Math.abs(a.m)); if (gs[0]) ev.push({ k: 'grp', g: gs[0].g, m: gs[0].m }); if (gs[1]) ev.push({ k: 'grp', g: gs[1].g, m: gs[1].m }); }
    const tone = st => st > 0.15 ? 1 : st < -0.15 ? -1 : 0;
    const T = (e, t) => {
      switch (e.k) {
        case 'censure': return e.passed ? 'Le gouvernement renversé' : t >= 0 ? 'Censure rejetée : la majorité tient bon' : 'Censure : le gouvernement sauvé de justesse';
        case 'break': return t > 0 ? `${e.name} claque la porte, l’exécutif garde son sang-froid` : `Coup dur : ${e.name} quitte la majorité`;
        case 'split': return t > 0 ? 'Quelques frondeurs quittent le navire' : `Hémorragie : ${e.n} députés désertent le parti au pouvoir`;
        case 'sit': return t > 0 ? `${SIT[e.id].name} : l’exécutif se mobilise` : t < 0 ? `${SIT[e.id].name} : le gouvernement dépassé` : `${SIT[e.id].name} : le pays inquiet`;
        case 'law': return t > 0 ? `${e.v.name} : une réforme qui tient ses promesses` : t < 0 ? `${e.v.name} : une réforme contestée adoptée${e.v.force ? ' en force' : ''}` : `Le Parlement adopte la réforme « ${e.v.name} »`;
        case 'navette': return t > 0 ? `${e.v.name} : le Sénat freine, le gouvernement promet d’aller au bout` : `Le Sénat bloque « ${e.v.name} »`;
        case 'fail': return t > 0 ? `${e.v.name} : revers parlementaire, le gouvernement garde le cap` : `Camouflet : les députés rejettent « ${e.v.name} »`;
        case 'fig': return e.m.good ? (t >= 0 ? `${e.m.label} : ${e.m.val}, une embellie pour l’exécutif` : `${e.m.label} à ${e.m.val} : le gouvernement s’attribue le mérite`) : (t > 0 ? `${e.m.label} à ${e.m.val} : un trou d’air que l’exécutif minimise` : `${e.m.label} à ${e.m.val} : l’inquiétude grandit`);
        case 'event': return t < 0 ? `${e.e.title} : le gouvernement critiqué` : t > 0 ? `${e.e.title} : l’exécutif en première ligne` : `${e.e.title}`;
        case 'firm': return `${e.e.title} ${e.e.text.split(/[.:;]/)[0].trim().slice(0, 70)}`;
        case 'actor': return t < 0 ? `${e.e.title} : le pays retient son souffle` : t > 0 ? `${e.e.title} : le gouvernement garde son calme` : e.e.title;
        case 'issue': return `${ISSUE[e.id].name} : désormais le premier souci des électeurs`;
        case 'issue2': return `${ISSUE[e.id].name} : ce qui inquiète d’abord les électeurs`;
        case 'grp': return e.m < -0.08 ? `${e.g.name} : la colère monte` : e.m > 0.08 ? `${e.g.name} : un vent d’optimisme` : `${e.g.name} attendent des actes`;
        case 'attack': return t > 0 ? 'L’opposition multiplie les attaques sans proposer d’alternative' : `${e.a.leader} : « ${e.a.text} »`;
        default: return e.d > 0.005 ? (t >= 0 ? 'Sondage : l’exécutif reprend des couleurs' : 'Léger mieux dans les sondages, sans convaincre') : e.d < -0.005 ? (t > 0 ? 'Un passage à vide dans les sondages' : 'Sondage : la cote du gouvernement plonge') : (t > 0 ? 'Une rentrée studieuse pour le gouvernement' : t < 0 ? 'Le gouvernement s’enlise' : 'Un trimestre sans relief');
      }
    };
    // chaque média suit ses sujets de prédilection, et évite de faire la même une que les autres
    const PREF = { quotidien: ['censure', 'law', 'fail', 'actor', 'sit', 'event', 'issue', 'attack', 'navette', 'fig', 'grp'], echo: ['censure', 'firm', 'fig', 'law', 'event', 'fail', 'poll', 'issue2'], tele: ['censure', 'event', 'sit', 'actor', 'attack', 'break', 'split', 'law', 'issue2', 'grp'], reseaux: ['censure', 'issue', 'actor', 'attack', 'event', 'law', 'grp', 'fig'] };
    const used = new Set();
    return MEDIA.map((m, i) => {
      const order = PREF[m.id] || [];
      let e = null;
      for (const k of order) { const c = ev.find(x => x.k === k && !used.has(x)); if (c) { e = c; break; } }
      if (!e) e = ev.find(x => !used.has(x)) || ev[Math.min(ev.length - 1, m.volatile ? 1 : 0)] || ev[0];
      if (e.k !== 'censure') used.add(e);
      const t = tone(s.media[m.id]);
      return { media: m.id, text: T(e, t), tone: t };
    });
  }
  function publishPolls(s) {
    s.polls = POLLSTERS.map(p => ({ name: p.name, value: clamp(s.poll + p.house + gauss(s) * 0.012, 0.02, 0.98) }));
    s.pollShown = s.polls.reduce((a, p) => a + p.value, 0) / s.polls.length;
  }

  // --------------------------------------------------------------------------- campagne et débat
  function turnsLeft(s) { return s.electionTurn - s.turn; }
  function inCampaign(s) { return !s.gameOver && turnsLeft(s) <= 2 && turnsLeft(s) > 0 && !s.snap; }
  function campaignReset(s) { s.campaign = { pts: 10, alloc: {}, theme: null }; }
  function campaignUsed(s) { return Object.values(s.campaign.alloc).reduce((a, b) => a + b, 0); }
  function campaignSet(s, key, delta) {
    if (!inCampaign(s)) return { ok: false };
    const cur = s.campaign.alloc[key] || 0;
    const next = Math.max(0, cur + delta);
    if (delta > 0 && campaignUsed(s) + delta > s.campaign.pts) return { ok: false, error: 'Plus de points de campagne disponibles.' };
    if (next === 0) delete s.campaign.alloc[key]; else s.campaign.alloc[key] = next;
    return { ok: true };
  }
  function campaignTheme(s, id) { if (inCampaign(s)) s.campaign.theme = s.campaign.theme === id ? null : id; return { ok: true }; }
  function campaignFund(s) {
    if (s.capital < 5) return { ok: false, error: 'Capital politique insuffisant (5 requis).' };
    s.capital -= 5; s.campaign.pts += 4; return { ok: true };
  }
  function applyCampaign(s) {
    const c = s.campaign;
    if (!c) return;
    Object.entries(c.alloc).forEach(([key, n]) => {
      const [t, id] = key.split(':');
      if (t === 'grp') s.moodTemp[id] = (s.moodTemp[id] || 0) + 0.014 * n;
      else s.regionTemp[id] = (s.regionTemp[id] || 0) + 0.02 * n;
    });
    if (c.theme) {
      const v = s.ind[c.theme];
      const eff = v >= 0.55 ? 0.05 : v < 0.45 ? -0.04 : 0.01;
      GROUPS.forEach(g => { if (g.w[c.theme]) s.moodTemp[g.id] = (s.moodTemp[g.id] || 0) + eff * g.w[c.theme] * 1.5; });
      log(s, 'info', `Campagne : vous martelez le thème « ${IND[c.theme].name} »${eff < 0 ? ', mais votre bilan sur ce sujet se retourne contre vous' : ''}.`);
    }
    const used = campaignUsed(s);
    if (used) log(s, 'info', `Campagne : ${used} jours de meetings et de déplacements.`);
  }

  // --------------------------------------------------------------------------- scène internationale
  function tradeRel(s) { return POWERS.reduce((a, p) => a + p.trade * s.rel[p.id], 0); }
  function relInit(s) {
    s.rel = Object.fromEntries(POWERS.map(p => [p.id, clamp(0.6 + 0.35 * similarity(p.ideo, pty(s, s.partyId).ideo) - (hasTrait(s, 'isolated') ? 0.15 : 0), 0.1, 0.95)]));
    s.relTrade0 = tradeRel(s);
  }
  function relTarget(s, p) {
    const pos = govPosition(s);
    {
      let t = 0.55 + 0.35 * similarity(p.ideo, pos) - (hasTrait(s, 'isolated') ? 0.15 : 0);
      if (p.id === 'union') t += -0.25 * s.pol.protectionnisme + 0.1 * s.pol.taxe_carbone + 0.08 * s.pol.renouvelables - (s.debt / s.gdp > 1.3 ? 0.1 : 0);
      if (p.id === 'atlantique') t -= 0.2 * s.pol.protectionnisme;
      if (p.id === 'atlantique') t += 0.4 * (s.eff.defense - POL.defense.start);
      if (p.id === 'union' && s.macro && s.macro.ev !== undefined) t -= 0.5 * clamp(emissions(s).value / emissionsTarget(s) - 1, -0.3, 0.3);
      if (p.id === 'sud') t += 0.05 * s.pol.infrastructures + 0.3 * ((s.eff.aide_developpement ?? 0.3) - 0.3);
      if (s.lev) LEVERS.forEach(l => {
        if (l.opts) { const o = l.opts[s.lev[l.id]]; if (s.lev[l.id] && o && o.rel && o.rel[p.id]) t += o.rel[p.id] * s.levEff[l.id]; }
        else if (l.rel && l.rel[p.id]) t += l.rel[p.id] * (s.levEff[l.id] - l.start);
      });
      if ((s.retal || []).some(x => x.power === p.id)) t -= 0.1;
      if (PW_ACT[p.id]) t += pwRelOffset(s, p.id);
      if (s.wp) { const A = WPA.find(x => x.pid === p.id); if (A) { const a = s.wp.a[A.id]; t += -0.25 * a.grudge + 0.2 * (a.trust - 0.5) + 0.04 * wpC(a.m); } }
      return clamp(t, 0.05, 0.95);
    }
  }
  function relTurn(s) {
    POWERS.forEach(p => {
      const t = relTarget(s, p);
      s.rel[p.id] = clamp(s.rel[p.id] + (clamp(t, 0.05, 0.95) - s.rel[p.id]) * 0.08, 0, 1);
    });
  }
  function stateVisit(s, id) {
    if (s.visited === s.turn) return { ok: false, error: 'Une seule visite d’État par trimestre.' };
    if (s.capital < 3) return { ok: false, error: 'Capital politique insuffisant (3 requis).' };
    s.capital -= 3; s.visited = s.turn; s.rel[id] = clamp(s.rel[id] + 0.1, 0, 1);
    log(s, 'info', `Visite d’État : ${POW[id].name}.`);
    return { ok: true };
  }
  function regionalPlanTerms(s, id) {
    const r = s.loc && s.loc.reg[id], st = r ? locStance(r) : 'neutre';
    return st === 'ami' ? { cost: 4, boost: 0.1, st, txt: 'la région cofinance un tiers' } : st === 'hostile' ? { cost: 6, boost: 0.05, st, txt: 'la région refuse de s’associer : effet réduit' } : { cost: 6, boost: 0.08, st, txt: '' };
  }
  function regionalPlan(s, id) {
    const T = regionalPlanTerms(s, id);
    if (s.regPlanAt && s.regPlanAt[id] && s.turn - s.regPlanAt[id] < 4) return { ok: false, error: 'Un plan par région et par an au plus.' };
    (s.regPlanAt = s.regPlanAt || {})[id] = s.turn; s.debt += T.cost;
    s.regionTemp[id] = (s.regionTemp[id] || 0) + T.boost;
    if (s.loc && s.loc.reg[id]) s.loc.reg[id].rel = clamp(s.loc.reg[id].rel + 0.06, 0, 1);
    log(s, 'info', `Plan d’investissement pour la région ${REGIONS.find(r => r.id === id).name} (${T.cost} Md€ pour l’État${T.txt ? ', ' + T.txt : ''}).`);
    s.poll = poll(s).value;
    return { ok: true };
  }

  // --------------------------------------------------------------------------- succès
  function unlock(s, id) {
    if (!s.achievements) s.achievements = {};
    if (s.achievements[id] !== undefined) return false;
    s.achievements[id] = s.turn;
    (s.newAch = s.newAch || []).push(id);
    return true;
  }
  function checkAchievements(s) {
    const c = (id, cond) => { if (cond) unlock(s, id); };
    const wins = s.elections.filter(e => e.won).length;
    c('reelu', wins >= 1); c('trois', wins >= 2);
    c('plein_emploi', s.ind.emploi >= 0.7); c('equilibre', s.lastBalance > 0); c('desendette', s.debt / s.gdp < 0.9);
    c('vert', s.ind.environnement >= 0.72); c('tribun', s.poll >= 0.65); c('reformateur', s.stats.billsPassed >= 20);
    c('diplomate', POWERS.every(p => s.rel[p.id] >= 0.75)); c('mains_propres', s.ind.confiance >= 0.7);
    c('presse', MEDIA.every(m => s.media[m.id] > 0.2)); c('aaa', s.macro && s.macro.rating === 0 && s.macro.rating0 > 0); c('grand_reformateur', (s.stats.reforms || 0) >= 3); c('primaire', !!s.primaryWon); c('rescape', !!s.survivedCensure);
  }

    // --------------------------------------------------------------------------- création
  function createGame(opts = {}) {
    const diff = DIFFICULTY[opts.difficulty] ? opts.difficulty : 'normal';
    const country = applyCountry(opts.country || 'france');
    const seed = (opts.seed ?? Math.floor(Math.random() * 2 ** 31)) >>> 0;
    const s = {
      version: VERSION, seed, rngState: seed, turn: 0, term: 1, difficulty: diff,
      partyId: opts.custom ? 'joueur' : (PARTY[opts.partyId] ? opts.partyId : 'centre'),
      pol: {}, polStart: {}, eff: {}, ind: {}, indBase: {}, groupBase: {}, mood: {}, moodTemp: {},
      gdp: country.gdp, debt: country.gdp * country.debt * DIFFICULTY[diff].debt / 1.10, country: country.id, electionTurn: TERM, termStart: 0, leaderSince: 0, leader: 'Vous', baseSpend: 0, lastBalance: 0, ratePremiums: [],
      capital: DIFFICULTY[diff].start, loyalty: 0.8,
      seats: {}, coalition: [], bills: [], promises: (opts.promises || []).filter(id => PROM[id]).slice(0, 3),
      promiseTrust: 0, situations: {}, history: [], log: [], dilemma: null, recentDilemmas: [],
      gameOver: null, elections: [], stats: { billsPassed: 0, billsFailed: 0, forced: 0 }
    };
    s.myParty = makeMyParty(opts);
    if (opts.custom) {
      const absorbed = [...PARTIES].sort((a, b) => similarity(b.ideo, s.myParty.ideo) - similarity(a.ideo, s.myParty.ideo))[0];
      s.parties = [...PARTIES.filter(p => p.id !== absorbed.id).map(p => p.id), 'joueur'];
      s.absorbed = absorbed.id;
    } else s.parties = PARTIES.map(p => p.id);
    POLICIES.forEach(p => { s.pol[p.id] = p.start; s.polStart[p.id] = p.start; s.eff[p.id] = p.start; });
    INDICATORS.forEach(i => { s.ind[i.id] = country.ind[i.id] ?? i.start; s.indBase[i.id] = 0; });
    s.indStart = { ...s.ind };
    s.demo = { pop: country.demo.pop, ages: [...country.demo.ages] };
    s.demo.old0 = oldShare(s); s.demo.dep0 = dependency(s); s.demo.history = [];
    migrationStocksInit(s);
    s.demo.wa0 = workingAge(s); s.demo.pop0 = s.demo.pop;
    GROUPS.forEach(g => { s.groupBase[g.id] = 0; s.moodTemp[g.id] = 0; });

    // gouvernement : un ministre par domaine, et un vivier de remplaçants
    s.cabinet = {}; s.candidates = []; s.nameUsed = [];
    MINISTRIES.forEach(mi => { s.cabinet[mi.id] = genPerson(s); s.cabinet[mi.id].loyalty = clamp(s.cabinet[mi.id].loyalty + 0.1, 0, 1); });
    for (let i = 0; i < 8; i++) s.candidates.push(genPerson(s));

    s.catFactor = Object.fromEntries(CATS.map(c => [c, 1]));
    s.lev = Object.fromEntries(LEVERS.map(l => [l.id, l.start])); s.levEff = Object.fromEntries(LEVERS.map(l => [l.id, l.opts ? 1 : l.start])); s.levSince = {}; s.accomp = []; s.penEro = 0;
    s.macro = { cycle: country.cycle || 0, infl: 0.02, cb: 0.02, def0: country.deficit, energy: 0, energyTurns: 0, gap: 0, rating: 0, hp: 100, cpi: 1, build: 100, hpMom: 0, vol: 1, crash: 0, growth: 0 };
    s.emergency = null; s.crisis = { level: 0, rally: 0, since: null, peak: 0 };
    s.lastBalance = -country.deficit * s.gdp;
    s.macro.rating = s.macro.rating0 = Math.min(4, ratingTarget(s));
    // le taux moyen payé sur la dette déjà émise : bien plus bas que celui des nouveaux emprunts, qu'il rejoint peu à peu
    s.macro.effRate = Math.min(marketRate(s), real('rate'));
    // budget : déficit initial de 3,5 % du PIB
    const f0 = finances(s);
    s.baseSpend = (f0.revenue - f0.spending + country.deficit * s.gdp) / (s.gdp / GDP0);
    s.lastBalance = finances(s).balance;
    { const f1 = finances(s); s.lastPrimary = f1.balance + f1.interest; s.macro.pdef0 = -s.lastPrimary / s.gdp; }

    // les situations déjà présentes au départ font partie de l'équilibre : en sortir est une victoire
    s.poll = 0.5; s.mood = Object.fromEntries(GROUPS.map(g => [g.id, 0])); s.seats = {}; s.coalition = [];
    SITUATIONS.forEach(sit => { try { if (sit.on(s)) s.situations[sit.id] = 0; } catch (e) { /* situation non évaluable au départ */ } });
    gridInit(s);
    // calibrage : la situation de départ est un équilibre
    const parts = indicatorParts(s, false);
    // un pays qui sort de récession tend à se redresser : son équilibre est au-dessus de son point de départ
    INDICATORS.forEach(i => { s.indBase[i.id] = unsaturate((country.eq || {})[i.id] ?? s.ind[i.id]) - parts[i.id].reduce((a, p) => a + p.value, 0); });
    mediaInit(s);
    const promisesSaved = s.promises; s.promises = [];
    const mp = moodParts(s);
    GROUPS.forEach(g => { s.groupBase[g.id] = g.mood + (country.mood[g.id] || 0) - mp[g.id].reduce((a, p) => a + p.value, 0); });
    s.promises = promisesSaved;
    s.mood = moods(s).m;
    s.mood0 = { ...s.mood };

    // médias avant le calibrage : leur influence initiale fait partie de l'équilibre de départ
    s.memberShift = {}; s.regionTemp = {}; s.achievements = {};
    relInit(s);
    s.rival = { name: genPerson(s).name, infl: 0.15, inCabinet: false };
    partyInit(s);
    s.strikeMod = hasTrait(s, 'unions') ? (s.partyId === 'rupture' ? -0.5 : -0.3) : hasTrait(s, 'unions_hostile') ? 0.25 : 0;
    neighborsInit(s);
    s.gdp0 = s.gdp; worldInit(s);
    s.effMin0 = Object.fromEntries(CATS.map(c => [c, ministryEfficiency(s, c)]));
    s.calibrated = true;
    s.parts0 = partsSnapshot(s);
    s.rv = 2;
    { const i0 = incomes(s); s.inc0 = { poverty: i0.poverty, median: i0.median, s8020: i0.s8020 }; }
    s.fig0 = Object.fromEntries(figures(s).map(f => [f.id, f.value]));
    s.enImp0 = energyImports(s).total / (s.gdp / GDP0);
    s.trade0 = Object.fromEntries(tradeSectors(s).map(r => [r.id, r.bal]));
    { const t0 = tradeStats(s); s.tradeT0 = { x: t0.exports, m: t0.imports, gdp: s.gdp, elec: s.nb ? elecFlows(s).revenue : 0 }; }
    s.u0 = clamp(0.075 + (0.5 - s.ind.emploi) * 0.25, 0.025, 0.3);
    actorsInit(s); firmsInit(s);
    s.em0 = emissions(s).value;
    if (opts.dessein && DESS[opts.dessein]) s.dessein = { id: opts.dessein, results: [] };
    s.sal0 = issueBase(); s.sal = { ...s.sal0 }; s.buzz = {}; s.debtRatio0 = s.debt / s.gdp;
    { s.ssF = 1; s.ssDebt = 150; const acc = ssAccounts(s); s.ss0 = Object.fromEntries(acc.map((c, k) => [c.id, c.spend + SS[k].start])); }
    s.macro.migr0 = s.demo ? netMigration(s) / s.demo.pop : 0;
    s.macro.mort0 = s.macro.cb + 0.012;
    s.macro.growth = (s.ind.economie - 0.45) * 0.12 + 0.012;
    s.macro.ai = 0.15; s.svc = Object.fromEntries(Object.keys(SVC).map(id => [id, 1])); s.strikes = {}; s.strikeCd = {};
    s.projects = []; s.euLaws = {}; s.euVoted = []; s.macro.relOrient0 = s.rel ? s.rel.orient : 0.5; s.macro.relSud0 = s.rel ? s.rel.sud : 0.5; s.events = {};
    s.macro.fossil0 = Math.max(0, 1 - s.eff.nucleaire - s.eff.renouvelables); s.macro.ev = EV0(); s.macro.evImp0 = EV0() * (1 - batteryShare(s));
    crisisUpdate(s, null);
    allocateSeats(s, 0.53);
    senateInit(s);
    updateOpposition(s);
    const pl = poll(s);
    s.poll = pl.value;
    s.share0 = 0.53; s.lastByRegion = pl.byRegion.slice();
    euInit(s); geoInit(s); locInit(s); aiInit(s); physInit(s); filInit(s); s.trends = [{ id: 've_chine', at: 0, k: 1 }]; s.oil = 75; if (opts.family) famInit(s); // vie privée : mise de côté pour l'instant
    geoLegacyInit(s); s.cong0 = congestionAvg(s); s.mapEv = []; netInit(s); s.exp0 = tradeStats(s).exports; s.invest = { offer: null, sites: [], at: -6 }; s.builds = []; s.regMem = {}; s.regPop = {}; s.terrFx = { cong: {}, link: {}, docs: {}, skill: {}, port: 0 };
    publishPolls(s);
    s.headlines = MEDIA.map(m => ({ media: m.id, text: `${pty(s, s.partyId).name} prend les commandes du pays`, tone: 0 }));
    log(s, 'info', `Vous prenez la tête du gouvernement au nom de ${pty(s, s.partyId).name}. Place aux négociations de coalition.`);
    wpInit(s);
    if (opts.scenario && opts.scenario !== 'normal') applyScenario(s, opts.scenario);
    councilGen(s); summitGen(s);
    pushHistory(s, finances(s));
    return s;
  }

  function log(s, type, text) { const tx = localize(text); s.log.unshift({ turn: s.turn, type, text: tx }); if (s.log.length > 200) s.log.pop(); if (s.cong0 !== undefined) mapEventFromLog(s, type, tx); }
  function pushHistory(s, fin) {
    s.history.push({
      turn: s.turn, poll: round(s.poll, 4), debtRatio: round(s.debt / s.gdp, 4), balance: round(fin.balance, 1),
      pollShown: round(s.pollShown ?? s.poll, 4), reg: (() => poll(s).byRegion.map(v => round(v, 3)))(),
      memb: (() => { const sh = shares(s); return Object.fromEntries(DYN.map(g => [g, round(sh[g], 3)])); })(),
      infl: s.macro ? round(s.macro.infl, 4) : 0.02, mix: s.phys ? (() => { const m = energyMix(s); return { n: round(m[0].share, 3), r: round(m[1].share + m[2].share + m[3].share + m[4].share, 3), f: round(m[5].share + m[6].share + m[7].share, 3) }; })() : null, cb: s.macro ? round(s.macro.cb, 4) : 0.02, ezi: s.eu ? round(s.eu.ezInfl, 4) : null, eff: s.macro ? round(s.macro.effRate, 4) : 0.03, rating: s.macro ? s.macro.rating : 2, cycle: s.macro ? round(s.macro.cycle, 3) : 0,
      gdp: round(s.gdp, 1), rev: round(fin.revenue, 1), spend: round(fin.spending, 1), coh: round(coherence(s), 3),
      pos: (() => { const p = govPosition(s); return { econ: round(p.econ, 3), social: round(p.social, 3), eco: round(p.eco, 3) }; })(),
      grp: (() => { const b = poll(s).byGroup; return Object.fromEntries(Object.entries(b).map(([k, v]) => [k, round(v, 3)])); })(), greve: round((s.mood.fonctionnaires || 0) + (s.mood.ouvriers || 0), 3), ind: Object.fromEntries(INDICATORS.map(i => [i.id, round(s.ind[i.id], 4)])),
      ...(() => { const fg = {}, ft = {}; try { figures(s).forEach(f => { fg[f.id] = round(f.value, 3); if (f.target != null) ft[f.id] = round(f.target, 3); }); risksAll(s).forEach(r => { fg['risques.' + r.id] = round(r.risk * 100, 1); }); movementStats(s).forEach(m => { fg['mouvements.' + m.id] = round(Math.min(1, m.tension) * 100, 1); }); } catch (e) { /* chiffres indisponibles avant le calibrage */ } return { fg, ft }; })(),
      fl: Object.fromEntries([...fin.lines.revenue.map(l => [l.id, round(l.value, 2)]), ...fin.lines.spending.map(l => [l.id, round(-l.value, 2)])]),
      pl: Object.fromEntries(POLICIES.map(p => [p.id, round(s.pol[p.id], 4)])),
      ...(() => { try { const ts = tradeStats(s); return { tr: { x: round(ts.exports, 1), m: round(ts.imports, 1), s: Object.fromEntries(tradeSectors(s).map(r => [r.id, round(r.bal, 1)])) }, sj: Object.fromEntries(sectorStats(s).rows.map(r => [r.id, round(r.jobs, 4)])), tp: tradeByPartner(s).map(p => [round(p.x, 1), round(p.m, 1)]), ta: Object.fromEntries(tradeByActor(s).map(p => [p.id, [round(p.x, 1), round(p.m, 1)]])) }; } catch (e) { return {}; } })(),
      ...(s.macro && s.macro.wIdx != null ? { wg: round(s.macro.wageG, 4), rw: round(s.macro.wIdx / s.macro.cpi, 4), hs: { p: round(housingReal(s), 1), r: round(s.macro.rent / s.macro.cpi * 100, 1), b: Math.round(s.macro.build / 100 * 380), m: round(s.macro.malLog ?? 0, 2) } } : {}),
      ...(s.macro && s.macro.wIdx != null ? { hh: households(s).map(h => Math.round(h.rest / (s.macro.cpi / (s.macro.cpi0 || 1)))) } : {}),
      wr: s.wp ? (() => { try { return Object.fromEntries(wpRanking(s).map(r => [r.id, r.idx])); } catch (e) { return null; } })() : null,
      fs: s.fil ? { ...s.fil.size } : null, oil: s.oil != null ? round(s.oil, 1) : null, tm: (s.trends || []).length ? Object.fromEntries(s.trends.filter(t => !t.done && TREND_M[t.id]).map(t => [t.id, round(trendMetric(s, t.id, s.turn - t.at, trendFactor(s, t.id)), 2)])) : null
    });
  }

  // --------------------------------------------------------------------------- ministres
  const RESHUFFLE_COST = 6;
  function genPerson(s, ideoOverride) {
    let name, guard = 0;
    do {
      name = FIRST_NAMES[Math.floor(rand(s) * FIRST_NAMES.length)] + ' ' + LAST_NAMES[Math.floor(rand(s) * LAST_NAMES.length)];
    } while ((s.nameUsed.includes(name) || s.nameUsed.some(n => n.split(' ')[1] === name.split(' ')[1])) && guard++ < 80);
    s.nameUsed.push(name);
    const pi = ideoOverride || pty(s, s.partyId).ideo;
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
      report.votes.filter(v => v.passed && !v.reform && POL[v.id] && POL[v.id].cat === cat).forEach(v => {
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
        s.capital = clamp(s.capital - 3, 0, CAP_MAX);
        m.sympathy.forEach(g => { s.moodTemp[g] = (s.moodTemp[g] || 0) - 0.06; });
        report.resignations.push({ cat, name: m.name, by: neu.name });
        if (m.rival) { s.rival.inCabinet = false; s.rival.infl = clamp(s.rival.infl + 0.2, 0, 1); }
        log(s, 'crise', `${m.name} claque la porte du ministère (${ministry}) et critique publiquement le gouvernement. ${neu.name} assure l’intérim.`);
      }
    });
  }

  // --------------------------------------------------------------------------- projets de loi
  // --------------------------------------------------------------------------- parcours d'un texte
  const AGENDA = 3;
  function agendaMax(s) { return AGENDA - (s.budgetSession ? 1 : 0) + (s.emergency ? 2 : 0); }
  function billSize(s, policyId, to, levers) { return (Math.abs(to - s.pol[policyId]) > 1e-9 ? 1 : 0) + levChanges(s, levers).length; }
  function billSlots(b) { return b.stage === 'cmp' ? 1 : 1 + ((Math.abs(b.to - b.from) > 1e-9 ? 1 : 0) + Object.keys(b.levers || {}).length >= 3 ? 1 : 0); }
  function agendaUsed(s) { return s.bills.reduce((a, b) => a + billSlots(b), 0); }
  function proposeBill(s, policyId, to, opts = {}) {
    if (s.gameOver) return { ok: false, error: 'La partie est terminée.' };
    if (!POL[policyId]) return { ok: false, error: 'Politique inconnue.' };
    to = snapPol(policyId, to);
    // la part de chaque énergie suit le parc : seuls ses réglages (prolongation, sobriété, éolien) se votent
    if (s.grid && (policyId === 'nucleaire' || policyId === 'renouvelables')) to = s.pol[policyId];
    if (s.bills.some(b => b.id === policyId)) return { ok: false, error: 'Un projet sur ce sujet est déjà à l’ordre du jour.' };
    const ch = levChanges(s, opts.levers);
    const base = packageCost(s, policyId, to, opts.levers);
    if (base === 0) return { ok: false, error: 'Aucun changement.' };
    const slots = billSize(s, policyId, to, opts.levers) >= 3 ? 2 : 1;
    if (agendaUsed(s) + slots > agendaMax(s)) return { ok: false, error: `L’ordre du jour du Parlement est complet ce trimestre (${agendaMax(s)} séances${s.budgetSession ? ', budget oblige' : ''}). Retirez un texte ou attendez le trimestre suivant.` };
    const cost = base + (opts.force ? forceCost(s) : 0) + (opts.negotiate ? negotiateCost(s) : 0);
    if (cost > s.capital) return { ok: false, error: `Capital politique insuffisant (${cost} requis).` };
    s.capital -= cost;
    const b = { id: policyId, from: s.pol[policyId], to, cost, force: !!opts.force, negotiate: !!opts.negotiate, levers: Object.fromEntries(ch.map(x => [x.id, x.to])), stage: 'an' };
    b.amends = opts.force ? [] : makeAmends(s, b);
    s.bills.push(b);
    return { ok: true, cost, amends: b.amends.length };
  }
  function withdrawBill(s, policyId) {
    const i = s.bills.findIndex(b => b.id === policyId);
    if (i < 0) return false;
    if (s.bills[i].stage !== 'cmp') s.capital += s.bills[i].cost;
    s.bills.splice(i, 1);
    return true;
  }
  // impact immédiat d'un texte sur l'humeur des groupes
  function grpImpact(s, policyId, to, levers) {
    const p = POL[policyId], a = s.pol[policyId] - p.start, z = to - p.start;
    const grp = Object.fromEntries(Object.entries(p.grp).map(([k, w]) => [k, polFeel(w, z) - polFeel(w, a)]));
    levChanges(s, levers).forEach(x => {
      const l = LEV[x.id];
      const g = l.opts ? diffObj((l.opts[x.to] || {}).grp, (l.opts[x.from] || {}).grp) : Object.fromEntries(Object.entries(l.grp || {}).map(([k, w]) => [k, w * (x.to - x.from) * hostScale(s, l)]));
      Object.entries(g).forEach(([k, v]) => { grp[k] = (grp[k] || 0) + v; });
    });
    return grp;
  }
  function diffObj(a, b) { const o = {}; Object.entries(a || {}).forEach(([k, v]) => { o[k] = (o[k] || 0) + v; }); Object.entries(b || {}).forEach(([k, v]) => { o[k] = (o[k] || 0) - v; }); return o; }
  // amendements : les groupes hésitants proposent de quoi voter le texte
  function makeAmends(s, b) {
    const p = POL[b.id];
    const ctrls = [];
    if (Math.abs(b.to - b.from) > 1e-9) ctrls.push({ ctrl: 'pol', from: b.from, to: b.to });
    levChanges(s, b.levers).forEach(x => { if (!LEV[x.id].opts && !LEV[x.id].toggle) ctrls.push({ ctrl: x.id, from: x.from, to: x.to }); });
    const sup = billSupport(s, b.id, b.to, { levers: b.levers, negotiate: b.negotiate });
    const impact = grpImpact(s, b.id, b.to, b.levers);
    const out = [];
    sup.factions.filter(f => f.role !== 'gouvernement' && f.p > 0.06 && f.p < 0.9 && f.seats >= 12).sort((x, y) => y.seats * (1 - Math.abs(x.p - 0.5)) - x.seats * (1 - Math.abs(y.p - 0.5))).forEach(f => {
      if (out.length >= 3) return;
      const ideo = pty(s, f.id).ideo;
      let worst = null, wv = -0.05;
      ctrls.forEach(c => { if (out.some(a => a.ctrl === c.ctrl)) return; const lean = c.ctrl === 'pol' ? similarity(p.axis, ideo) * 10 * (c.to - c.from) : levAxis(c.ctrl, c.from, c.to, ideo); if (lean < wv) { wv = lean; worst = c; } });
      if (worst) {
        const mid = worst.from + (worst.to - worst.from) * 0.5;
        const half = worst.ctrl === 'pol' ? snapPol(b.id, mid) : levSnap(worst.ctrl, mid);
        if (Math.abs(half - worst.to) > 1e-9 && Math.abs(half - worst.from) > 1e-9) { out.push({ id: 'a' + out.length, fid: f.id, kind: 'recul', ctrl: worst.ctrl, to: half, state: 'open' }); return; }
      }
      const hurt = Object.entries(impact).filter(([g, v]) => v < -0.04 && !out.some(a => a.grp === g)).sort((x, y) => similarity(GRP[y[0]].ideo, ideo) - similarity(GRP[x[0]].ideo, ideo))[0];
      if (hurt) out.push({ id: 'a' + out.length, fid: f.id, kind: 'accomp', grp: hurt[0], money: round(Math.min(8, 1 + 30 * -hurt[1]), 1), relief: round(-hurt[1] * 0.45, 3), state: 'open' });
    });
    return out;
  }
  function amendText(s, b, am) {
    if (am.kind === 'accomp') return `Accompagnement des ${GRP[am.grp].name.toLowerCase()} : ${String(am.money).replace('.', ',')} Md€ par an pour amortir le choc`;
    if (am.ctrl === 'pol') return `${POL[b.id].u[4]} : ${fmtPol(b.id, am.to)} au lieu de ${fmtPol(b.id, b.to)}`;
    return `${LEV[am.ctrl].name} : ${fmtLev(am.ctrl, am.to)} au lieu de ${fmtLev(am.ctrl, b.levers[am.ctrl])}`;
  }
  function amendSet(s, policyId, aid, state) {
    const b = s.bills.find(x => x.id === policyId);
    const am = b && (b.amends || []).find(a => a.id === aid);
    if (!am || b.stage !== 'an') return { ok: false };
    am.state = am.state === state ? 'open' : state;
    return { ok: true };
  }
  // version du texte une fois les amendements acceptés
  function billEff(s, b) {
    let to = b.to; const levers = { ...b.levers };
    (b.amends || []).forEach(am => { if (am.state !== 'ok' || am.kind !== 'recul') return; if (am.ctrl === 'pol') to = am.to; else levers[am.ctrl] = am.to; });
    return { to, levers };
  }
  function billOdds(s, b) { const v = billEff(s, b); return billSupport(s, b.id, v.to, { levers: v.levers, negotiate: b.negotiate, amends: b.amends }); }
  // Sénat : plus rural, plus modéré, renouvelé par moitié tous les trois ans
  const SENATE = 348, SENATE_MAJ = 175;
  function senateInit(s) {
    const ps = activeParties(s);
    const w = ps.map(p => Math.max(0.25, 1.4 - 0.35 * Math.abs(p.pos - 0.8)) * (p.id === s.partyId ? 1.25 : 1));
    const tw = w.reduce((a, b) => a + b, 0);
    let left = SENATE; s.senate = {};
    ps.forEach((p, i) => { const n = i === ps.length - 1 ? left : Math.round(SENATE * w[i] / tw); s.senate[p.id] = n; left -= n; });
  }
  function senateRenew(s, report) {
    if (!s.senate) return senateInit(s);
    if (s.loc && locCfg().upper >= 1) return upperFromRegions(s);
    const ps = activeParties(s);
    const up = s.loc ? locCfg().upper : 0, held = s.loc ? locHeld(s).pop : 0;
    const mineNew = Math.round(SENATE * clamp((1 - up) * s.poll * 0.75 + up * held * 0.7, 0.08, 0.6));
    const others = ps.filter(p => p.id !== s.partyId);
    const half = {}; half[s.partyId] = Math.round(0.5 * (s.senate[s.partyId] || 0) + 0.5 * mineNew);
    const restOld = others.reduce((a, p) => a + (s.senate[p.id] || 0), 0) || 1;
    let left = SENATE - half[s.partyId];
    others.forEach((p, i) => { const n = i === others.length - 1 ? left : Math.round((SENATE - half[s.partyId]) * (s.senate[p.id] || 0) / restOld); half[p.id] = n; left -= n; });
    const before = s.senate[s.partyId] || 0;
    s.senate = half;
    log(s, 'election', `Élections sénatoriales : votre parti passe de ${before} à ${half[s.partyId]} sénateurs sur ${SENATE}.`);
    if (report) report.senate = { before, after: half[s.partyId] };
  }
  function senateSupport(s, policyId, to, levers) {
    if (!s.senate) senateInit(s);
    const dPol = to - s.pol[policyId], ch = levChanges(s, levers);
    const rural = grpImpact(s, policyId, to, levers).ruraux || 0;
    const res = { factions: [], yes: 0, sd: 0, prob: 0 };
    activeParties(s).forEach(p => {
      const seats = s.senate[p.id] || 0;
      const role = p.id === s.partyId ? 'gouvernement' : s.coalition.includes(p.id) ? 'coalition' : 'opposition';
      const base = (role === 'gouvernement' ? 2 : role === 'coalition' ? 1.1 : -0.3 + 1.2 * Math.max(0, similarity(p.ideo, pty(s, s.partyId).ideo))) + actorSenate(s) + lobbying(s, p.ideo, policyId, dPol, ch, true);
      const a = billLean(s, policyId, dPol, ch, p.ideo) + 4 * rural;
      const pr = sigmoid(base + 0.9 * a);
      res.factions.push({ id: p.id, name: p.name, short: p.short, color: p.color, seats, p: pr, role });
      res.yes += seats * pr; res.sd += seats * pr * (1 - pr) * 6;
    });
    res.sd = Math.sqrt(Math.max(res.sd, 1));
    res.prob = normCdf((res.yes - (SENATE_MAJ - 0.5)) / res.sd);
    return res;
  }
  // Conseil constitutionnel
  function ccRisk(s, policyId, from, to) {
    const p = POL[policyId]; let r = 0; const why = [];
    if (Math.abs(to - from) < 1e-9) return { p: 0, why };
    if (p.cc) {
      if (p.cc.above !== undefined && to > p.cc.above + 1e-9 && to > from) { r += 0.6; why.push(p.cc.text); }
      if (p.cc.below !== undefined && to < p.cc.below - 1e-9 && to < from) { r += 0.6; why.push(p.cc.text); }
    }
    const lib = (p.fx.libertes || 0) * (to - from);
    if (lib < 0) { r += Math.min(0.4, -lib * 4) + (hasTrait(s, 'courts') ? 0.3 : 0); why.push('la mesure restreint les libertés publiques'); }
    return { p: clamp(r, 0, 0.9), why };
  }
  function compromise(s, b, v) {
    const to = snapPol(b.id, v.to - (v.to - b.from) / 3);
    const levers = {};
    Object.entries(v.levers).forEach(([id, x]) => { const l = LEV[id]; levers[id] = (l.opts || l.toggle) ? x : levSnap(id, x - (x - s.lev[id]) / 3); });
    return { to, levers };
  }
  function billChoice(s, policyId, choice) {
    const b = s.bills.find(x => x.id === policyId);
    if (!b || b.stage !== 'cmp') return { ok: false };
    b.choice = choice === 'cmp' ? 'cmp' : 'last';
    return { ok: true };
  }
  // adoption définitive : contrôle de constitutionnalité, puis application
  function applyBill(s, b, v, report, info) {
    const p = POL[b.id];
    const levCh = levChanges(s, v.levers);
    let to = v.to;
    const censored = [];
    const risk = ccRisk(s, b.id, s.pol[b.id], to);
    if (risk.p > 0 && rand(s) < risk.p) { censored.push(`${p.u[4]} (${risk.why[0]})`); to = s.pol[b.id]; }
    if (to !== s.pol[b.id]) polarBump(s, b, to);
    if (censored.length) log(s, 'vote-ko', `Le Conseil constitutionnel censure une partie de la loi « ${p.name} » : ${censored.join(' ; ')}.`);
    lockBreaks(s, b.id, to, v.levers).forEach(L => lockBreak(s, L));
    if (b.compens) { Object.entries(grpImpact(s, b.id, to, v.levers)).forEach(([k, d]) => { if (d < 0) s.moodTemp[k] = (s.moodTemp[k] || 0) - 0.5 * d; }); s.debt += 1.5 * (s.gdp / GDP0); }
    if (s.deal) { const aP = similarity(p.axis, pty(s, s.deal.partner).ideo) * (to - b.from) * 10; if (aP < -0.4) s.deal.satisfaction = clamp(s.deal.satisfaction + 0.05 * aP, 0, 1); }
    if (Math.abs(to - s.pol[b.id]) > 1e-9 && isReversal(s, b.id, to)) {
      s.ind.confiance = clamp(s.ind.confiance - 0.02, 0, 1);
      if (s.rival) s.rival.infl = clamp(s.rival.infl + 0.03, 0, 1);
      log(s, 'crise', `Volte-face sur « ${p.name} » : vous défaites ce que vous veniez de voter. La presse ironise.`);
    }
    if (!s.forecast && (Math.abs(to - b.from) > 1e-9 || levCh.length)) {
      const g = grpImpact(s, b.id, to, v.levers), m2 = { ...s.mood }; Object.entries(g).forEach(([k, d]) => { m2[k] = clamp(m2[k] + d, -1, 1); });
      (s.reforms = s.reforms || []).push({ pid: b.id, from: b.from, to, levers: levCh.map(x => ({ id: x.id, from: x.from, to: x.to })), turn: s.turn, pop: poll(s, m2).value - poll(s).value });
    }
    levCh.forEach(x => {
      const l = LEV[x.id];
      if (levReversal(s, x.id, x.to)) { s.ind.confiance = clamp(s.ind.confiance - 0.02, 0, 1); if (s.rival) s.rival.infl = clamp(s.rival.infl + 0.03, 0, 1); }
      (s.lastMove = s.lastMove || {})['lev:' + x.id] = { turn: s.turn, dir: Math.sign(x.to - x.from) };
      s.lev[x.id] = x.to; s.levSince[x.id] = s.turn;
      if (l.opts) { s.levEff[x.id] = x.to ? 0 : 1; if (x.from && x.to === 0) { s.ind.confiance = clamp(s.ind.confiance - 0.02, 0, 1); log(s, 'crise', `Refonte abandonnée : « ${l.opts[x.from].name} ». Des années de préparation pour rien.`); } }
    });
    const once = onceMoney(s, levCh);
    if (Math.abs(once) > 0.05) {
      s.debt -= once;
      log(s, once > 0 ? 'bonus' : 'info', once > 0 ? `Privatisations : la cession rapporte ${round(once, 1)} Md€, affectés au remboursement de la dette.` : `Nationalisations : le rachat coûte ${round(-once, 1)} Md€, financés par l’emprunt.`);
    }
    (b.amends || []).forEach(am => { if (am.state === 'ok' && am.kind === 'accomp') s.accomp.push({ host: b.id, grp: am.grp, money: am.money, relief: am.relief }); });
    if (levCh.length) s.stats.reforms = (s.stats.reforms || 0) + 1;
    if (Math.abs(to - b.from) > 1e-9) (s.lastMove = s.lastMove || {})[b.id] = { turn: s.turn, dir: Math.sign(to - b.from) };
    s.pol[b.id] = to;
    s.stats.billsPassed++;
    if (info.mineA < 0) s.loyalty = clamp(s.loyalty + 0.03 * info.mineA, 0, 1);
    else s.loyalty = clamp(s.loyalty + 0.01, 0, 1);
    const what = [Math.abs(to - b.from) > 1e-9 ? `${p.u[4].toLowerCase()} ${fmtPol(b.id, b.from)} → ${fmtPol(b.id, to)}` : '', ...levCh.map(x => `${LEV[x.id].name.toLowerCase()} ${fmtLev(x.id, x.from)} → ${fmtLev(x.id, x.to)}`)].filter(Boolean).join(', ');
    const how = b.force ? 'adoptée sans vote, en passant en force' : info.stage === 'cmp' ? 'adoptée dans la version de compromis du Sénat' : info.stage === 'dernier' ? `adoptée en lecture définitive par l’Assemblée (${info.yes} voix)` : `adoptée par ${info.yes} voix à l’Assemblée${info.senYes != null ? ` et ${info.senYes} au Sénat` : ''}`;
    log(s, 'vote-ok', `${p.name} (${what || 'rien ne change'}) : ${how}.`);
    report.votes.push({ rows: !b.force && info.yes != null && b._sup ? splitRows(b._sup, info.yes) : null, id: b.id, name: p.name, from: b.from, to, passed: true, yes: info.yes, senYes: info.senYes, force: b.force, stage: info.stage, amended: (b.amends || []).some(a => a.state === 'ok'), censored: censored.length ? censored : null,
      levers: levCh.map(x => ({ id: x.id, name: LEV[x.id].name, from: x.from, to: x.to })) });
  }
  // la répartition d'un vote groupe par groupe, cohérente avec le total
  function splitRows(sup, yes) {
    const exp = sup.factions.map(f => f.seats * f.p), tot = exp.reduce((a, b) => a + b, 0) || 1;
    const rows = sup.factions.map((f, i) => ({ id: f.id, name: f.name, short: f.short, color: f.color, seats: f.seats, role: f.role, yes: Math.min(f.seats, Math.floor(exp[i] / tot * yes)) }));
    let left = yes - rows.reduce((a, r) => a + r.yes, 0);
    rows.map((r, i) => ({ r, room: r.seats - r.yes, w: exp[i] })).sort((a, b) => b.w - a.w).forEach(x => { const k = Math.min(left, x.room); x.r.yes += k; left -= k; });
    rows.forEach(r => { r.no = r.seats - r.yes; });
    return rows;
  }
  function failBill(s, b, report, yes, why) {
    const p = POL[b.id];
    s.stats.billsFailed++;
    s.loyalty = clamp(s.loyalty - 0.02, 0, 1);
    log(s, 'vote-ko', `${p.name} : texte rejeté ${why} (${yes} voix sur ${SEATS}).`);
    report.votes.push({ rows: b._sup ? splitRows(b._sup, yes) : null, id: b.id, name: p.name, from: b.from, to: b.to, passed: false, yes, levers: levChanges(s, b.levers).map(x => ({ id: x.id, name: LEV[x.id].name, from: x.from, to: x.to })) });
  }
  function resolveBills(s, report) {
    const later = [];
    s.bills.forEach(b => {
      const p = POL[b.id];
      if (b.stage === 'cmp') {
        if (b.choice === 'cmp') { applyBill(s, b, b.cmp, report, { stage: 'cmp', mineA: 0 }); return; }
        const v = billEff(s, b);
        const sup = billSupport(s, b.id, v.to, { levers: v.levers, negotiate: b.negotiate, amends: b.amends }); b._sup = sup;
        const yes = Math.round(clamp(sup.yes + gauss(s) * sup.sd, 0, SEATS));
        if (yes >= MAJORITY) applyBill(s, b, v, report, { yes, stage: 'dernier', mineA: sup.factions.find(f => f.role === 'gouvernement').a });
        else failBill(s, b, report, yes, 'en lecture définitive');
        return;
      }
      const v = billEff(s, b);
      const sup = billSupport(s, b.id, v.to, { levers: v.levers, negotiate: b.negotiate, amends: b.amends }); b._sup = sup;
      const mineA = sup.factions.find(f => f.role === 'gouvernement').a;
      let yes = null;
      if (b.force) {
        s.ind.confiance = clamp(s.ind.confiance - 0.03, 0, 1);
        s.loyalty = clamp(s.loyalty - 0.06, 0, 1);
        s.stats.forced++;
        s.forcedRecently = 3;
      } else {
        yes = Math.round(clamp(sup.yes + gauss(s) * sup.sd, 0, SEATS));
        if (yes < MAJORITY) { failBill(s, b, report, yes, 'par l’Assemblée'); return; }
      }
      if (hasTrait(s, 'markets') && ['impot_fortune', 'impot_societes', 'nationalisations'].includes(b.id) && v.to > b.from) {
        s.ind.economie = clamp(s.ind.economie - 0.04 * (v.to - b.from) * 5, 0.01, 0.99);
        log(s, 'crise', `Fuite des capitaux après la loi « ${p.name} » : la croissance accuse le coup.`);
      }
      let senYes = null;
      if (!b.force && !s.emergency) {
        const sen = senateSupport(s, b.id, v.to, v.levers);
        senYes = Math.round(clamp(sen.yes + gauss(s) * sen.sd, 0, SENATE));
        if (senYes < SENATE_MAJ) {
          b.stage = 'cmp'; b.cmp = compromise(s, b, v); b.choice = 'last'; b.anYes = yes; b.senYes = senYes;
          later.push(b);
          log(s, 'info', `${p.name} : adoptée par l’Assemblée (${yes} voix) mais rejetée par le Sénat (${senYes} sur ${SENATE}). Navette : compromis ou dernier mot à l’Assemblée au prochain trimestre.`);
          report.votes.push({ id: b.id, name: p.name, from: b.from, to: v.to, passed: false, navette: true, yes, senYes, levers: levChanges(s, v.levers).map(x => ({ id: x.id, name: LEV[x.id].name, from: x.from, to: x.to })) });
          return;
        }
      }
      applyBill(s, b, v, report, { yes, senYes, stage: 'an', mineA });
    });
    s.bills = later;
  }

  // --------------------------------------------------------------------------- dilemmes
  // dilemmes d'un même sujet : un seul à la fois, puis une pause (les agriculteurs ne reviennent pas chaque trimestre)
  const DIL_FAMILY = { agriculteurs: 'agri', saisonniers: 'agri', libre_echange: 'agri', mvt_agriculteurs: 'agri', scandale: 'scandale', inondations: 'climat', rapport_climat: 'climat', sommet_climat: 'climat', conference_salariale: 'prix', choc_petrolier: 'prix', banque_centrale: 'prix' };
  function markFamily(s, id) { if (DIL_FAMILY[id]) (s.dilFam = s.dilFam || {})[DIL_FAMILY[id]] = s.turn; }
  function pickDilemma(s) {
    const fam = s.dilFam || {};
    const famOk = d => !DIL_FAMILY[d.id] || fam[DIL_FAMILY[d.id]] === undefined || s.turn - fam[DIL_FAMILY[d.id]] >= 6;
    const pool = ALL_DILEMMAS.filter(d => !d.forced && !s.recentDilemmas.includes(d.id) && famOk(d) && (!d.cond || d.cond(s)));
    if (!pool.length) return null;
    return pool[Math.floor(rand(s) * pool.length)].id;
  }
  function applyEffects(s, fx) {
    if (!fx) return;
    if (fx.money) s.debt -= fx.money;
    if (fx.capital) s.capital = clamp(s.capital + fx.capital, 0, CAP_MAX);
    if (fx.loyalty) s.loyalty = clamp(s.loyalty + fx.loyalty, 0, 1);
    if (fx.rate) s.ratePremiums.push({ value: fx.rate.value, turns: fx.rate.turns });
    Object.entries(fx.ind || {}).forEach(([k, v]) => { s.ind[k] = clamp(s.ind[k] + v, 0.01, 0.99); });
    Object.entries(fx.grp || {}).forEach(([k, v]) => { s.moodTemp[k] = (s.moodTemp[k] || 0) + v; });
    Object.entries(fx.rel || {}).forEach(([k, v]) => { s.rel[k] = clamp(s.rel[k] + v, 0, 1); });
    if (fx.mig && s.demo && s.demo.stock) addMigrants(s, fx.mig.origin, fx.mig.channel, fx.mig.n);
    Object.entries(fx.pol || {}).forEach(([k, v]) => { s.pol[k] = clamp(Math.round((s.pol[k] + v) * 10) / 10, 0, 1); });
    Object.entries(fx.lev || {}).forEach(([k, v]) => { const l = LEV[k]; if (!l) return; s.lev[k] = clamp(s.lev[k] + v, l.min, l.max); s.levSince[k] = s.turn; });
    if (fx.champ && s.firms) { const c = s.firms.find(f => f.id === fx.champ.id && !f.dead); if (c) { if (fx.champ.h) c.h = clamp(c.h + fx.champ.h, 0.02, 0.98); if (fx.champ.owner === 'etat') c.owner = 'etat'; else if (fx.champ.owner) { c.stage = 'foreign'; c.origin = fx.champ.owner; } } }
    if (fx.ss) { if (fx.ss.ondam) s.ssF = clamp((s.ssF || 1) * (1 + fx.ss.ondam), 0.85, 1.2); if (fx.ss.crds) { s.crds = (s.crds || 0) + fx.ss.crds; s.crdsAt = s.turn; } }
    if (fx.geo) geoApply(s, fx.geo);
    if (fx.macro && s.macro) { if (fx.macro.infl) s.macro.infl = clamp(s.macro.infl + fx.macro.infl, -0.01, 0.15); if (fx.macro.cb) s.macro.cb = clamp(s.macro.cb + fx.macro.cb, 0, 0.12); }
  }
  function resolveDilemma(s, optionIndex) {
    if (!s.dilemma) return null;
    const d = DIL[s.dilemma];
    const opt = d.options[optionIndex];
    if (!opt) return null;
    if (opt.fx.capital && s.capital + opt.fx.capital < 0) return { ok: false, error: 'Capital politique insuffisant.' };
    applyEffects(s, opt.fx);
    if (d.movement && s.strikes && s.strikes[d.movement]) {
      if (opt.fx.strike === 'end') { delete s.strikes[d.movement]; (s.strikeCd = s.strikeCd || {})[d.movement] = s.turn; }
      else s.strikes[d.movement].hold = true;
    }
    log(s, 'event', `${d.title} : ${opt.label.toLowerCase()}.`);
    s.dilemma = null;
    s.mood = moods(s).m;
    s.poll = poll(s).value;
    return { ok: true };
  }

  // --------------------------------------------------------------------------- élections
  function promiseTarget(s, P) { const v0 = (s.fig0 || {})[P.fig]; if (v0 == null) return null; return P.ratio ? v0 * P.ratio : v0 + P.delta; }
  function promiseStatus(s) {
    const F = s.promises.some(id => PROM[id].fig) ? Object.fromEntries(figures(s).map(f => [f.id, f])) : {};
    return s.promises.map(id => {
      const P = PROM[id];
      if (!P.fig) return { id, name: P.name, goal: P.goal, kept: !!P.check(s), progress: clamp(P.progress(s), 0, 1) };
      const f = F[P.fig], t = promiseTarget(s, P), v0 = s.fig0[P.fig];
      if (!f || t == null) return { id, name: P.name, goal: P.goal, kept: false, progress: 0 };
      const down = t < v0;
      const kept = down ? f.value <= t : f.value >= t;
      return { id, name: P.name, goal: `${f.label} ${down ? 'sous' : 'au-dessus de'} ${fmtFig(f, t)} (aujourd’hui ${fmtFig(f, f.value)})`, kept, progress: clamp((f.value - v0) / (t - v0), 0, 1), fig: P.fig };
    });
  }
  function runElection(s) {
    if (coherence(s) >= 0.8) unlock(s, 'fidele');
    const snap = !!s.snap;
    s.snap = false;
    const status = promiseStatus(s);
    const extra = {};
    status.forEach(p => PROM[p.id].groups.forEach(g => { extra[g] = (extra[g] || 0) + (p.kept ? 0.04 : -0.08); }));
    const dess = desseinMilestone(s, extra);
    // le mandat précédent : les mesures promises ont-elles été faites ?
    const mand = mandateStatus(s);
    mand.forEach(m => Object.entries(m.grp || {}).forEach(([g, v]) => { if (v > 0.005) extra[g] = (extra[g] || 0) + (m.kept ? 0.03 : -0.05); }));
    const prog = programStats(s);
    // campagne : léger bruit
    const swing = gauss(s) * 0.015 - (snap ? 0.015 : 0);
    const res = poll(s, null, extra);
    const share = clamp(res.value + swing, 0.02, 0.98);
    const won = share > 0.5;
    const result = { turn: s.turn, term: s.term, share, turnout: res.turnout, won, promises: status, snap, dessein: dess, mandate: mand, program: prog };
    s.mandate = won && prog.items.length ? { items: prog.items.map(i => ({ pid: i.pid, from: i.from, to: i.to, grp: i.grp, issue: i.issue, money: i.money })), turn: s.turn, cred: prog.cred } : null;
    s.program = null; s.termInd = { ...s.ind }; s.termDebt = s.debt / s.gdp;
    s.elections.push({ turn: s.turn, share: round(share, 4), won });
    // conséquences des promesses
    let trust = 0;
    status.forEach(p => { trust += p.kept ? 0.03 : -0.04; });
    s.promiseTrust = clamp((s.promiseTrust || 0) * 0.5 + trust, -0.12, 0.09);
    s.promises = [];
    result.byRegion = res.byRegion;
    result.seatsBefore = { ...s.seats }; result.byRegionBefore = s.lastByRegion || null;
    const prevE = s.elections.length > 1 ? s.elections[s.elections.length - 2] : null; result.shareBefore = prevE ? prevE.share : (s.share0 ?? null);
    s.lastByRegion = res.byRegion.slice();
    if (won) {
      if (s.coalitionHad && !s.coalitionBrokeThisTerm) unlock(s, 'coalition');
      if (snap) unlock(s, 'dissolution');
      s.termStart = s.turn; s.electionTurn = s.turn + termLen(s);
      allocateSeats(s, share);
      updateOpposition(s);
      result.seats = { ...s.seats };
      s.term++;
      if (s.opposition) { const op = s.opposition.party; s.opposition.names[op] = genPersonFor(s, op).name; s.opposition.leader = s.opposition.names[op]; s.opposition.credibility = clamp(s.opposition.credibility + 0.25, 0, 0.9); log(s, 'election', `L’opposition se donne un nouveau chef : ${s.opposition.leader}, qui promet de « tourner la page ».`); }
      s.capital = clamp(s.capital + 10, 0, CAP_MAX);
      s.loyalty = clamp(s.loyalty + 0.15, 0, 1);
      log(s, 'election', `Réélection avec ${(share * 100).toFixed(1)} % des voix. Début du mandat n° ${s.term}.`);
    } else {
      s.gameOver = { reason: 'election', share, turn: s.turn };
      allocateSeats(s, share); s.coalitionOffers = null; result.seats = { ...s.seats };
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
      if (f.role === 'opposition') yes += f.seats * clamp(0.97 - 0.7 * Math.max(0, similarity(pty(s, f.id).ideo, pty(s, s.partyId).ideo)) * (s.coalition.length ? 0 : 1), 0, 1) * (1 - 0.45 * (s.crisis ? s.crisis.rally : 0));
      else if (f.role === 'coalition') yes += f.seats * clamp(0.9 - s.loyalty - s.poll * 0.5, 0, 1);
      else yes += f.seats * clamp((0.45 - s.loyalty) * 0.8, 0, 0.5);
    });
    yes = Math.round(clamp(yes + gauss(s) * 8, 0, SEATS));
    return { yes, passed: yes >= MAJORITY };
  }

  // --------------------------------------------------------------------------- tour
  function endTurn(s) {
    if (s.gameOver) return null;
    if (s.coalitionOffers) return { error: 'Concluez d’abord les négociations de coalition.' };
    if (s.debate) return { error: 'Le débat télévisé n’est pas terminé.' };
    if (s.oppBill) return { error: 'Répondez d’abord à la proposition de l’opposition.' };
    if (s.dilemma) return { error: 'Une décision attend votre arbitrage.' };
    if (s.budgetLaw) return { error: 'La loi de finances doit être votée.' };
    if (s.euCouncil) return { error: 'Le Conseil de l’Union attend votre position.' };
    if (s.ssLaw) ssVote(s, 0.025, 'vote');
    s.newAch = [];
    if (inCampaign(s)) applyCampaign(s);
    if (s.coalition.length) s.coalitionHad = true;
    const report = { turn: s.turn, label: quarterLabel(s.turn), votes: [], resignations: [], newSituations: [], endedSituations: [], election: null, censure: null, dilemma: null };
    const before = { poll: s.poll, ind: { ...s.ind } };

    if (s.crisisCall) crisisDecide(s, (CRESP[s.crisisCall.id] || []).length - 1, true);
    if (s.referendum) report.referendum = resolveReferendum(s);
    councilResolve(s, report); summitResolve(s, report); mffResolve(s, report);
    resolveBills(s, report);
    oppTurnPlayer(s, report); habTurn(s);
    LEVERS.forEach(l => {
      if (l.opts) { const o = l.opts[s.lev[l.id]]; s.levEff[l.id] = s.lev[l.id] ? Math.min(1, s.levEff[l.id] + 1 / (4 * (o.years || 1))) : 1; return; }
      s.levEff[l.id] += (s.lev[l.id] - s.levEff[l.id]) * Math.min(1, l.lag); if (Math.abs(s.lev[l.id] - s.levEff[l.id]) < l.step * 0.02) s.levEff[l.id] = s.lev[l.id];
    });
    // pensions sous-indexées : la perte de pouvoir d'achat s'accumule et ne se rattrape pas
    s.penEro = clamp((s.penEro || 0) + (1 - s.levEff.indexation / 100) * Math.max(0, s.macro.infl) / 4 * (1 - (s.penEro || 0)), 0, 0.5);

    // effets progressifs des mesures
    POLICIES.forEach(p => { const mc = s.cabinet[p.cat] ? 0.6 + 0.8 * s.cabinet[p.cat].comp : 1; s.eff[p.id] += (s.pol[p.id] - s.eff[p.id]) * Math.min(1, p.lag * mc); if (Math.abs(s.pol[p.id] - s.eff[p.id]) < 0.002) s.eff[p.id] = s.pol[p.id]; });
    if (s.phys) physTurn(s, report);

    // budget du trimestre
    const fin = finances(s);
    s.debt -= fin.balance / 4;
    s.lastBalance = fin.balance; s.lastPrimary = fin.balance + fin.interest;
    if (s.lev.regle_or && fin.balance / s.gdp < -0.03) {
      s.capital = clamp(s.capital - 1, 0, CAP_MAX); s.ind.confiance = clamp(s.ind.confiance - 0.002, 0, 1);
      if (!s.goldLog || s.turn - s.goldLog >= 4) { s.goldLog = s.turn; log(s, 'crise', 'Règle d’or violée : le déficit dépasse 3 % du PIB. Le Conseil constitutionnel et la Cour des comptes vous rappellent à l’ordre : un point de capital par trimestre tant que cela dure.'); }
    }
    macroTurn(s, report);
    const GE = growthEngine(s, true), realQ = GE.total / 4 + gauss(s) * 0.002;
    s.gdp *= 1 + s.macro.infl / 4 + realQ; s.pLvl = (s.pLvl || 1) * (1 + s.macro.infl / 4);
    s.macro.growth = 0.75 * (s.macro.growth || 0) + 0.25 * realQ * 4 + 0.25 * 0.012;

    // indicateurs
    const { t } = targets(s);
    INDICATORS.forEach(i => {
      const speed = i.stock ? (t[i.id] > s.ind[i.id] ? i.stock[0] : i.stock[1]) : 0.3;
      s.ind[i.id] = clamp(s.ind[i.id] + (t[i.id] - s.ind[i.id]) * speed + gauss(s) * 0.006, 0.01, 0.99);
    });

    // situations
    SITUATIONS.forEach(sit => {
      if (!s.situations[sit.id] && sit.on(s)) { s.situations[sit.id] = s.turn; report.newSituations.push(sit.id); log(s, sit.bad ? 'crise' : 'bonus', `${sit.name} : ${sit.text}`); }
      else if (s.situations[sit.id] !== undefined && sit.off(s)) { delete s.situations[sit.id]; report.endedSituations.push(sit.id); log(s, 'info', `Fin de la situation : ${sit.name}.`); }
    });

    // humeurs temporaires et primes de taux
    Object.keys(s.moodTemp).forEach(k => { s.moodTemp[k] *= 0.8; if (Math.abs(s.moodTemp[k]) < 0.004) s.moodTemp[k] = 0; });
    Object.keys(s.regionTemp).forEach(k => { s.regionTemp[k] *= 0.8; if (Math.abs(s.regionTemp[k]) < 0.004) s.regionTemp[k] = 0; });
    const mt = memberTargets(s);
    DYN.forEach(g => { s.memberShift[g] = (s.memberShift[g] || 0) + (mt[g] - (s.memberShift[g] || 0)) * 0.15; });
    relTurn(s);
    pdriftTurn(s, report);
    oppTurn(s, report);
    if (s.opposition && (!s.opposition.program || s.opposition.program.party !== s.opposition.party || s.turn % 4 === 1)) { s.opposition.program = oppProgram(s); }
    s.ratePremiums = s.ratePremiums.map(p => ({ ...p, turns: p.turns - 1 })).filter(p => p.turns > 0);
    if (s.opposition && !s.forecast) { const seen = s.opposition.att = s.opposition.att || {}; oppAttacks(s).filter(a => a.w > 0.45 && !seen[a.id]).slice(0, 1).forEach(a => { seen[a.id] = s.turn; log(s, 'crise', `L’opposition (${(pty(s, s.opposition.party) || {}).name || 'opposition'}) vous attaque : ${a.text.charAt(0).toLowerCase() + a.text.slice(1)}.`); }); Object.keys(seen).forEach(k => { if (s.turn - seen[k] > 12) delete seen[k]; }); }

    s.mood = moods(s).m;
    s.poll = poll(s).value;

    crisisUpdate(s, report);
    servicesTurn(s, report);
    s.polRef = s.polRef || {}; POLICIES.forEach(p => { const r = s.polRef[p.id] ?? p.start; s.polRef[p.id] = r + (s.pol[p.id] - r) * 0.06; });
    movementsTurn(s, report);
    neighborsTurn(s, report);
    tradeTurn(s, report);
    ssTurn(s, report);
    worldTurn(s, report);
    projectsTurn(s, report);
    actorsTurn(s, report);
    firmsTurn(s, report); champTurn(s, report);
    expectTurn(s);
    bigCrisisTurn(s, report);
    concernsTurn(s, report);
    s.legacyIn = [...(s.legacyIn || []), Object.fromEntries(LEGACY.map(L => [L.id, L.input(s)]))].slice(-32);
    // capital et fidélité
    const coh = coherence(s), hw = honeymoon(s);
    const cp = [['Base du trimestre', 6.5], ['Popularité', 10 * (s.poll - 0.4)], ['Confiance dans les institutions', 6 * (s.ind.confiance - 0.5)], ['Difficulté', DIFFICULTY[s.difficulty].capital], ['Fidélité à votre ligne', 3 * (coh - 0.5) * hw], ['Union face à la crise', 7 * (s.crisis ? s.crisis.rally : 0)],
      ['Situations du pays', Object.keys(s.situations).reduce((a, id) => a + (SIT[id].capital || 0), 0)], ['Grèves en cours', -2 * Object.keys(s.strikes || {}).length]];
    let gain = cp.reduce((a, x) => a + x[1], 0);
    if (gain < 3) cp.push(['Minimum garanti', 3 - gain]);
    gain = Math.max(3, gain);
    s.capParts = cp.filter(x => Math.abs(x[1]) >= 0.05).map(x => [x[0], round(x[1], 1)]);
    s.capital = clamp(s.capital + gain, 0, CAP_MAX);
    report.capitalGain = gain;
    updateCabinet(s, report);
    if (!s.forecast) ministersTurn(s, report);
    // l'Union surveille le déficit et les émissions
    if (!s.forecast && s.turn % 4 === 2) {
      const def = -fin.balance / s.gdp * 100, em = emissions(s).value, tgt = emissionsTarget(s);
      edpReview(s, fin, report);
      natoReview(s, report);
      if (em > tgt * 1.05) { s.rel.union = clamp(s.rel.union - 0.03, 0, 1); log(s, 'crise', `L’Union rappelle le pays à l’ordre : ${Math.round(em)} Mt de CO₂ contre un objectif de ${Math.round(tgt)} Mt.`); }
    }
    dealTurn(s, report);
    rivalTurn(s, report, coh, hw); partyTurn(s, report);
    const pollW = hasTrait(s, 'soft') ? 1.3 : 0.8;
    const curSat = s.party ? s.party.cur.reduce((a, c) => a + c.w * c.sat, 0) : 0.55;
    s.loyalty = clamp(s.loyalty + ((0.55 + pollW * (s.poll - 0.45) + 0.4 * (coh - 0.5) * hw + 0.5 * (curSat - 0.55)) - s.loyalty) * 0.08, 0, 1);
    // scission : des députés quittent un parti qui renie sa ligne
    if (hw > 0.5 && coh < 0.3 && s.loyalty < 0.55 && rand(s) < 0.15) {
      const n = Math.round((s.seats[s.partyId] || 0) * 0.12);
      const dest = activeParties(s).filter(p => p.id !== s.partyId && !s.coalition.includes(p.id))
        .sort((a, b) => similarity(pty(s, s.partyId).ideo, b.ideo) - similarity(pty(s, s.partyId).ideo, a.ideo))[0];
      if (n > 0 && dest) {
        s.seats[s.partyId] -= n; s.seats[dest.id] = (s.seats[dest.id] || 0) + n;
        s.loyalty = clamp(s.loyalty - 0.05, 0, 1);
        report.split = { n, to: dest.name };
        log(s, 'crise', `Scission : ${n} députés quittent ${pty(s, s.partyId).name} pour rejoindre ${dest.name}, en dénonçant l’abandon de la ligne du parti.`);
      }
    }

    s.turn++;
    if (s.turn % 4 === 0) demographyYear(s, report);
    if (s.turn % 4 === 1) ratingReview(s, report);
    s.budgetSession = false;
    if (s.turn % 12 === 0) senateRenew(s, report);
    if (s.turn % 4 === 3 && !s.gameOver) { s.budgetSession = true; s.budgetLaw = { draft: { ...s.catFactor }, req: budgetRequests(s), year: START_YEAR + Math.floor(s.turn / 4) + 1 }; report.budgetLaw = true; }
    if (s.turn % 4 === 1 && !s.gameOver) { const left = EU_PROPOSALS.filter(p => !(s.euLaws || {})[p.id] && s.turn - ((s.euVotedAt || {})[p.id] ?? -99) >= 12); if (left.length) { s.euCouncil = s.euNext && left.some(p => p.id === s.euNext) ? (() => { const ef = Math.min(s.euNextEffort ?? 3, s.capital); s.capital -= ef; return { pid: s.euNext, mine: true, boost: ef }; })() : s.eu && euPresiding(s) && left.length > 1 ? { pres: true, pick: euAgenda(s, left) } : { pid: euCommissionPick(s, left) }; s.euNext = null; report.euCouncil = true; } }
    if (s.eu && !s.forecast && !s.gameOver) euTurn(s, report);
    if (s.geo && !s.forecast && !s.gameOver) geoTurn(s, report);
    if (s.loc && !s.forecast && !s.gameOver) locTurn(s, report);
    if (!s.forecast && !s.gameOver) legTurn(s, report);
    if (!s.forecast && !s.gameOver) pwTurn(s, report);
    if (!s.gameOver) { filTurn(s, report); trendsTurn(s, report); oilTurn(s); worldCalTurn(s, report); councilGen(s); summitGen(s); mffTurn(s, report); wpTurn(s, report); mkTurn(s, report); pairTurn(s, report); tipsTurn(s, report); locksTurn(s, report); fiTurn(s); patTurn(s); egTurn(s, report); talTurn(s, report); merTurn(s, report); zTurn(s, report); }
    if (!s.forecast && !s.gameOver) crisesTurn(s, report);
    if (s.ai && !s.gameOver) aiTurn(s, report);
    { // les entreprises s'adaptent aux pénuries : salaires, formation interne, automatisation
      const a0 = s.labAdapt || 0, st = sectorStats(s), raw = a0 < 1 ? st.tight / (1 - a0) : st.tight;
      s.labAdapt = raw > 0.15 ? Math.min(0.6, a0 + 0.035) : Math.max(0, a0 - 0.02);
      if (!s.forecast && a0 < 0.3 && s.labAdapt >= 0.3) log(s, 'info', 'Marché du travail : face aux pénuries, les entreprises augmentent les salaires, forment en interne et automatisent. Les tensions commencent à se résorber.');
    }
    if (s.net && !s.gameOver) { netTurn(s, report); buildsTurn(s, report); if (!s.forecast) { investTurn(s, report); needsTurn(s); if (s.turn % 4 === 0) migrationsYear(s); } }
    if (s.fam && !s.forecast && !s.gameOver) famTurn(s, report);
    report.deltaPoll = s.poll - before.poll;
    if (!s.forecast) {
      const last = s.history[s.history.length - 1];
      if (last && last.fg) { let best = null, bz = 0.6; figures(s).forEach(f => { if (!f.primary || !f.good || last.fg[f.id] == null) return; const z = Math.abs(f.value - last.fg[f.id]) / goalStep(f); if (z > bz) { bz = z; best = f; } });
        if (best) report.figMove = { id: best.id, label: best.label, val: fmtFig(best, best.value), good: (best.value - last.fg[best.id]) * best.good > 0 }; }
      publishPolls(s); mediaTurn(s, report); pushHistory(s, fin);
    }
    report.deltaPoll = s.poll - before.poll;
    report.deltaInd = Object.fromEntries(INDICATORS.map(i => [i.id, s.ind[i.id] - before.ind[i.id]]));

    // élection
    if (s.turn >= s.electionTurn && !s.forecast) {
      report.election = s.mode === 'opp' ? oppElection(s) : runElection(s);
      if (s.gameOver) { checkAchievements(s); report.newAchievements = s.newAch; return report; }
    }
    // primaire interne, un an avant l'élection
    if (turnsLeft(s) === 4 && s.rival.infl >= 0.5 && s.mode !== 'opp') {
      report.primary = runPrimary(s);
      if (s.gameOver) { checkAchievements(s); report.newAchievements = s.newAch; return report; }
    }
    if (turnsLeft(s) === 2 && !s.snap) { campaignReset(s); report.campaignStart = true; log(s, 'election', 'La campagne électorale est ouverte : six mois pour convaincre.'); }
    else if (inCampaign(s)) campaignReset(s);
    if (turnsLeft(s) === 1 && !s.snap) { startDebate(s); report.debate = true; }

    // motion de censure
    if (s.forcedRecently) s.forcedRecently--;
    const govSeats = (s.seats[s.partyId] || 0) + s.coalition.reduce((a, id) => a + (s.seats[id] || 0), 0);
    const risk = (s.loyalty < 0.35 && s.poll < 0.38) || (s.forcedRecently && s.loyalty < 0.45) || (govSeats < MAJORITY && s.poll < 0.4);
    if (!report.election && risk && !s.emergency && rand(s) < 0.45 * (1 - 0.8 * (s.crisis ? s.crisis.rally : 0))) {
      const c = censureVote(s);
      report.censure = c;
      if (c.passed) {
        s.gameOver = { reason: 'censure', yes: c.yes, turn: s.turn };
        log(s, 'crise', `Motion de censure adoptée par ${c.yes} voix. Le gouvernement est renversé.`);
        return report;
      }
      s.capital = clamp(s.capital + 4, 0, CAP_MAX);
      s.loyalty = clamp(s.loyalty + 0.08, 0, 1);
      s.survivedCensure = true;
      log(s, 'info', `Motion de censure rejetée (${c.yes} voix sur ${MAJORITY} nécessaires). La majorité fait bloc.`);
    }

    // proposition de l'opposition
    if (!report.election && !s.debate && s.turn % 5 === 2) {
      const b = makeOppBill(s);
      if (b) { s.oppBill = b; report.oppBill = true; }
    }
    // plan d'urgence imposé par les marchés
    if (s.emergencyPending && !s.debate) { s.dilemma = 'plan_urgence'; s.emergencyPending = false; report.dilemma = 'plan_urgence'; }
    // dilemme
    if (!report.election && !s.debate && !s.oppBill && !s.dilemma && rand(s) < 0.45) {
      const id = pickDilemma(s);
      if (id) {
        s.dilemma = id; report.dilemma = id; markFamily(s, id);
        s.recentDilemmas.push(id); if (s.recentDilemmas.length > 10) s.recentDilemmas.shift();
      }
    }
    checkAchievements(s);
    report.newAchievements = s.newAch;
    return report;
  }

  // --------------------------------------------------------------------------- prévisions
  function preview(s, policyId, to, levers) {
    const p = POL[policyId];
    const d = to - s.pol[policyId];
    const ch = levChanges(s, levers);
    const ind = Object.fromEntries(Object.entries(p.fx).map(([k, w]) => [k, w * d]));
    ch.forEach(x => { const l = LEV[x.id];
      const fx = l.opts ? diffObj((l.opts[x.to] || {}).fx, (l.opts[x.from] || {}).fx) : Object.fromEntries(Object.entries(l.fx || {}).map(([k, w]) => [k, w * (x.to - x.from) * hostScale(s, l)]));
      Object.entries(fx).forEach(([k, v]) => { ind[k] = (ind[k] || 0) + v; }); });
    const grp = grpImpact(s, policyId, to, levers);
    // interactions avec les autres mesures, une fois la réforme appliquée
    const savedPol = s.pol[policyId], savedEff = s.eff[policyId], savedLE = { ...s.levEff }, savedLev = { ...s.lev }, savedEro = s.penEro;
    const syn0 = SYNERGIES.map(sy => synF(s, sy));
    const b0 = finances(s).balance;
    s.pol[policyId] = to; s.eff[policyId] = to;
    ch.forEach(x => { s.lev[x.id] = x.to; s.levEff[x.id] = LEV[x.id].opts ? (x.to ? 1 : 1) : x.to; });
    const syn = [];
    SYNERGIES.forEach((sy, i) => { const f1 = synF(s, sy), df = f1 - syn0[i]; if (Math.abs(df) < 1e-4) return; syn.push({ id: sy.id, from: syn0[i], to: f1 }); Object.entries(sy.fx).forEach(([k, w]) => { ind[k] = (ind[k] || 0) + w * df; }); });
    if (ch.some(x => x.id === 'indexation') && s.macro) s.penEro = (s.penEro || 0) + (1 - s.lev.indexation / 100) * Math.max(0.01, s.macro.infl);
    const b1 = finances(s).balance;
    // pendant la transition d'une refonte : le surcoût du double régime
    ch.forEach(x => { if (LEV[x.id].opts) s.levEff[x.id] = 0; });
    const bT = ch.some(x => LEV[x.id].opts) ? finances(s).balance : b1;
    s.pol[policyId] = savedPol; s.eff[policyId] = savedEff; s.levEff = savedLE; s.lev = savedLev; s.penEro = savedEro;
    const m2 = { ...s.mood };
    Object.entries(grp).forEach(([k, v]) => { m2[k] = clamp(m2[k] + v, -1, 1); });
    const pollAfter = poll(s, m2).value;
    return { ind, grp, syn, once: onceMoney(s, ch), money: b1 - b0, moneyTransition: bT - b0, pollDelta: pollAfter - s.poll, cost: packageCost(s, policyId, to, levers),
      support: billSupport(s, policyId, to, { levers }), senate: senateSupport(s, policyId, to, levers), cc: ccRisk(s, policyId, s.pol[policyId], to),
      slots: billSize(s, policyId, to, levers) >= 3 ? 2 : 1 };
  }

  function score(s) {
    const h = s.history;
    const avgPoll = h.reduce((a, x) => a + x.poll, 0) / h.length;
    const indAvg = INDICATORS.reduce((a, i) => a + s.ind[i.id], 0) / INDICATORS.length;
    const wins = s.elections.filter(e => e.won).length;
    return Math.round(Object.keys(s.achievements || {}).length * 60 + s.turn * 10 + wins * 250 + avgPoll * 400 + indAvg * 600 - Math.max(0, s.debt / s.gdp - 1) * 300);
  }

  // score individuel d'un échantillon d'électeurs (pour la mosaïque « le pays »)
  function voterSample(s, n = 300) {
    const V = voters(s.seed).list;
    const aff = partyAffinity(s);
    const thr = threshold(s);
    const glob = 0.3 * (s.ind.confiance - (s.indStart ? s.indStart.confiance : 0.45) - 0.05) + 0.027 + 0.015 * (s.crisis ? s.crisis.rally : 0);
    const out = [];
    const step = V.length / n;
    const E = effGroups(s);
    const rt = regionalBias(s);
    for (let i = 0; i < n; i++) {
      const idx = Math.floor(i * step);
      const v = V[idx], gs = E[idx];
      let sum = 0;
      for (const g of gs) sum += s.mood[g] + aff[g];
      out.push({ idx, groups: gs, region: v.region, score: sum / gs.length + v.bias + glob - thr + (rt[REGIONS[v.region].id] || 0) });
    }
    return out;
  }

  // popularité d’une politique : part des électeurs qui la soutiennent / la rejettent
  function policyPopularity(s, id) {
    const p = POL[id];
    let pro = 0, con = 0;
    const V = effGroups(s);
    for (const gs of V) {
      let x = 0;
      for (const g of gs) x += p.grp[g] || 0;
      x /= gs.length;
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
      ip[id].filter(p => p.kind !== 'base').forEach(p => causes.push({ key: p.kind === 'policy' || p.kind === 'perverse' ? 'pol:' + p.id : p.kind === 'link' ? 'ind:' + p.id : p.kind === 'situation' ? 'sit:' + p.id : p.kind === 'dos' ? 'dos:' + p.id : null, name: p.label, value: p.value }));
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
      mp[id].filter(p => p.kind !== 'base').forEach(p => causes.push({ key: p.kind === 'policy' ? 'pol:' + p.id : p.kind === 'ind' ? 'ind:' + p.id : p.kind === 'situation' ? 'sit:' + p.id : p.kind === 'dos' ? 'dos:' + p.id : null, name: p.label, value: p.value }));
      effects.push({ key: null, name: 'Intentions de vote', value: s.mood[id] * 0.1, weight: 1 });
    } else if (type === 'sit') {
      const x = SIT[id];
      node = { key, type, name: x.name, value: s.situations[id] !== undefined ? 1 : 0, desc: x.text, active: s.situations[id] !== undefined };
      if (x.watch && IND[x.watch.key]) causes.push({ key: 'ind:' + x.watch.key, name: IND[x.watch.key].name, value: (s.ind[x.watch.key] - 0.5) * (x.bad ? 1 : 1) });
      Object.entries(x.fx || {}).forEach(([k, v]) => effects.push({ key: 'ind:' + k, name: IND[k].name, value: node.active ? v : 0, weight: v }));
      Object.entries(x.grp || {}).forEach(([k, v]) => effects.push({ key: 'grp:' + k, name: GRP[k].name, value: node.active ? v : 0, weight: v }));
    }
    else if (type === 'dos') {
      const D_ = DOSSIERS[id]; node = { key, type, name: D_.name, value: 0, desc: D_.desc };
      // ce que le dossier touche, tel que le moteur l'applique ; et ses liens structurels, même quand l'effet est encore nul
      Object.entries(ip).forEach(([k, arr]) => arr.filter(p => p.kind === 'dos' && p.id === id).forEach(p => effects.push({ key: 'ind:' + k, name: IND[k].name, value: p.value, weight: p.value })));
      Object.entries(mp).forEach(([k, arr]) => arr.filter(p => p.kind === 'dos' && p.id === id).forEach(p => effects.push({ key: 'grp:' + k, name: GRP[k].name, value: p.value, weight: p.value })));
      (D_.links || []).forEach(([k, w]) => { if (!effects.some(e => e.key === k)) { const [t, x] = k.split(':'); effects.push({ key: k, name: t === 'ind' ? IND[x].name : GRP[x].name, value: 0, weight: w }); } });
      const money = dosMoney(s, id); if (Math.abs(money) > 0.05) effects.push({ key: null, name: money > 0 ? 'Recettes publiques' : 'Dépenses publiques', value: money / 100, money });
    }
    const ord = (a, b) => Math.abs(b.value) - Math.abs(a.value) || Math.abs(b.weight || 0) - Math.abs(a.weight || 0);
    causes.sort(ord); effects.sort(ord);
    return { node, causes, effects };
  }


  // =========================================================================== Q8 · des choix qui ferment des portes
  // un engagement apporte tout de suite ; il verrouille des mesures pendant des années ; le rompre coûte cher
  const ENGAGE = {
    aide_ue: { name: 'Programme d’aide européen', icon: 'globe', dur: 16,
      pitch: 'Les marchés vous lâchent. Bruxelles et la Banque centrale proposent un filet : des prêts à taux bas et un rachat de votre dette, en échange d’un programme surveillé.',
      gain: ['Taux d’emprunt −2 points pendant quatre ans', 'Dette allégée de 3 points de PIB'],
      when: s => (s.tip && s.tip.dette && s.tip.dette.on) || ((s.macro && s.macro.rating) || 0) >= 4,
      rules: s => [{ pid: 'tva', min: s.pol.tva, why: 'pas de baisse de TVA' }, { pid: 'fonction_publique', max: s.pol.fonction_publique, why: 'pas de hausse des effectifs publics' }, { lev: 'age', min: s.lev.age, why: 'pas de retour sur l’âge de départ' }],
      apply: s => { s.ratePremiums.push({ value: -0.02, turns: 16 }); s.debt -= 0.03 * s.gdp; if (s.rel) s.rel.union = clamp(s.rel.union + 0.05, 0, 1); },
      brk: { capital: -6, rate: [0.03, 8], rel: { union: -0.12 }, text: 'Bruxelles suspend l’aide : les taux repartent à la hausse.' } },
    pacte_social: { name: 'Pacte social avec les syndicats', icon: 'droit_travail', dur: 8,
      pitch: 'Les syndicats proposent de suspendre les grèves et de modérer les salaires, si vous ne touchez ni au droit du travail ni au salaire minimum pendant deux ans.',
      gain: ['Fin immédiate des grèves', 'Ouvriers et agents publics apaisés', 'Salaires plus modérés : moins d’inflation'],
      when: s => Object.keys(s.strikes || {}).length > 0 || (s.actors && s.actors.syndicats && s.actors.syndicats.m < -0.35),
      rules: s => [{ pid: 'droit_travail', min: s.pol.droit_travail, why: 'pas d’assouplissement du droit du travail' }, { pid: 'salaire_minimum', min: s.pol.salaire_minimum, why: 'pas de baisse du salaire minimum' }],
      apply: s => { s.strikeCd = s.strikeCd || {}; Object.keys(s.strikes || {}).forEach(k => { s.strikeCd[k] = s.turn; }); s.strikes = {}; s.moodTemp.ouvriers = (s.moodTemp.ouvriers || 0) + 0.03; s.moodTemp.fonctionnaires = (s.moodTemp.fonctionnaires || 0) + 0.02; if (s.macro) s.macro.wageG = Math.max(0.01, (s.macro.wageG ?? 0.025) - 0.005); },
      brk: { capital: -4, grp: { ouvriers: -0.08, fonctionnaires: -0.05 }, text: 'Trahison, crient les syndicats : la rue gronde.' } },
    libre_echange: { name: 'Accord de libre-échange avec l’Inde', icon: 'exportations', dur: 16,
      pitch: 'New Delhi propose d’ouvrir son marché à vos avions, vos vins et vos machines, si vous renoncez à relever vos droits de douane pendant quatre ans.',
      gain: ['Exportations en hausse pendant quatre ans', 'Entreprises exportatrices confortées', 'Agriculture un peu exposée'],
      when: s => s.turn >= 4 && sideRand(s, 1201) < 0.06,
      rules: s => [{ pid: 'protectionnisme', max: s.pol.protectionnisme, why: 'pas de hausse des droits de douane' }],
      apply: s => { tfxAdd(s, 'Accord de libre-échange avec l’Inde', { fx: { exportations: 0.02, entreprises: 0.01, agriculture: -0.008 }, grp: { entrepreneurs: 0.02, ruraux: -0.02 } }, 16); if (s.rel) s.rel.sud = clamp(s.rel.sud + 0.05, 0, 1); },
      brk: { capital: -3, rel: { sud: -0.15 }, fx: { exportations: -0.02 }, text: 'New Delhi dénonce l’accord et ferme ses marchés.' } },
    defense_us: { name: 'Contrat de défense avec Washington', icon: 'defense', dur: 12,
      pitch: 'Washington propose de geler ses surtaxes si vous achetez du matériel américain et tenez votre effort de défense pendant trois ans.',
      gain: ['Relation avec les États-Unis réchauffée', 'Les surtaxes américaines retombent'],
      when: s => (s.trends || []).some(t => t.id === 'tarifs_us' && !t.done) || (s.rel && s.rel.atlantique < 0.42),
      rules: s => [{ pid: 'defense', min: s.pol.defense, why: 'pas de baisse du budget des armées' }],
      apply: s => { if (s.rel) s.rel.atlantique = clamp(s.rel.atlantique + 0.1, 0, 1); (s.trends || []).forEach(t => { if (t.id === 'tarifs_us') t.done = true; }); tfxAdd(s, 'Achats d’armement américain', { fx: { aeronautique: -0.006 } }, 12); },
      brk: { capital: -3, rel: { atlantique: -0.15 }, text: 'Washington rétablit ses surtaxes et vous accuse de duplicité.' } },
    relance_verte: { name: 'Plan de relance européen', icon: 'renouvelables', dur: 12,
      pitch: 'L’Union propose des milliards pour relancer l’économie, à condition de ne pas revenir sur vos engagements climatiques pendant trois ans.',
      gain: ['8 Md€ par an de subventions européennes pendant trois ans', 'Un coup de pouce à la croissance'],
      when: s => s.situations && (s.situations.recession !== undefined || s.ind.economie < 0.38),
      rules: s => [{ pid: 'taxe_carbone', min: s.pol.taxe_carbone, why: 'pas de baisse de la taxe carbone' }, { pid: 'normes_env', min: s.pol.normes_env, why: 'pas d’allègement des normes environnementales' }],
      apply: s => { tfxAdd(s, 'Plan de relance européen', { money: -8, fx: { economie: 0.01, environnement: 0.005 } }, 12); },
      brk: { capital: -4, money: 10, rel: { union: -0.08 }, text: 'Bruxelles exige le remboursement des fonds versés.' } }
  };
  function lockRules(s, L) { return L.rules || []; }
  // une loi qui ferait sauter un engagement
  function lockBreaks(s, pid, to, levers) {
    return (s.locks || []).filter(L => L.until > s.turn && L.rules.some(r => (r.pid === pid && ((r.min != null && to < r.min - 1e-9) || (r.max != null && to > r.max + 1e-9))) || (r.lev && levers && levers[r.lev] != null && ((r.min != null && levers[r.lev] < r.min - 1e-9) || (r.max != null && levers[r.lev] > r.max + 1e-9)))));
  }
  function lockBreak(s, L) {
    const E = ENGAGE[L.id], B = E.brk;
    if (B.capital) s.capital = clamp(s.capital + B.capital, 0, CAP_MAX);
    if (B.rate) s.ratePremiums.push({ value: B.rate[0], turns: B.rate[1] });
    Object.entries(B.rel || {}).forEach(([k, v]) => { if (s.rel && s.rel[k] != null) s.rel[k] = clamp(s.rel[k] + v, 0, 1); });
    Object.entries(B.grp || {}).forEach(([k, v]) => { s.moodTemp[k] = (s.moodTemp[k] || 0) + v; });
    Object.entries(B.fx || {}).forEach(([k, v]) => { if (s.ind[k] != null) s.ind[k] = clamp(s.ind[k] + v, 0.01, 0.99); });
    if (B.money) s.debt += B.money * (s.gdp / GDP0);
    s.ind.confiance = clamp(s.ind.confiance - 0.02, 0.01, 0.99);
    s.locks = s.locks.filter(x => x !== L); (s.lockLog = s.lockLog || []).unshift({ turn: s.turn, id: L.id, broken: true });
    log(s, 'crise', `Rupture d’engagement : ${E.name.toLowerCase()}. ${B.text}`);
  }
  function locksTurn(s, report) {
    s.locks = (s.locks || []).filter(L => { if (L.until > s.turn) return true; if (!s.forecast) log(s, 'bonus', `Fin d’engagement : ${ENGAGE[L.id].name.toLowerCase()}. Vous retrouvez votre liberté.`); return false; });
    if (s.lockOffer && s.turn > s.lockOffer.until) { s.lockOffer = null; }
    if (s.lockOffer || s.forecast) return; s.lockCd = s.lockCd || {};
    const cand = Object.keys(ENGAGE).filter(id => !(s.locks || []).some(L => L.id === id) && s.turn - (s.lockCd[id] ?? -99) >= 12 && ENGAGE[id].when(s));
    if (!cand.length) return;
    const id = cand[Math.floor(sideRand(s, 1210) * cand.length)];
    s.lockOffer = { id, at: s.turn, until: s.turn + 1 }; s.lockCd[id] = s.turn;
    log(s, 'event', `Proposition d’engagement : ${ENGAGE[id].name.toLowerCase()}.`);
    (report.events = report.events || []).push({ kind: 'world', title: `On vous propose : ${ENGAGE[id].name.toLowerCase()}`, text: ENGAGE[id].pitch, cost: 0 });
  }
  function lockDecide(s, yes) {
    const O = s.lockOffer; if (!O) return { ok: false }; const E = ENGAGE[O.id]; s.lockOffer = null;
    if (!yes) { log(s, 'info', `Vous déclinez : ${E.name.toLowerCase()}.`); return { ok: true }; }
    E.apply(s); (s.locks = s.locks || []).push({ id: O.id, at: s.turn, until: s.turn + E.dur, rules: E.rules(s) });
    log(s, 'event', `Engagement signé : ${E.name.toLowerCase()}, jusqu’en ${quarterLabel(s.turn + E.dur)}.`);
    return { ok: true };
  }
  function locksStats(s) {
    const live = (s.locks || []).filter(L => L.until > s.turn).map(L => ({ ...L, name: ENGAGE[L.id].name, icon: ENGAGE[L.id].icon, brk: ENGAGE[L.id].brk, rules: L.rules.map(r => ({ ...r, label: r.pid ? POL[r.pid].name : LEV[r.lev].name, cur: r.pid ? fmtPol(r.pid, r.min ?? r.max) : fmtLev(r.lev, r.min ?? r.max) })) }));
    const O = s.lockOffer ? { ...s.lockOffer, ...ENGAGE[s.lockOffer.id], rules: ENGAGE[s.lockOffer.id].rules(s).map(r => ({ ...r, label: r.pid ? POL[r.pid].name : LEV[r.lev].name, cur: r.pid ? fmtPol(r.pid, r.min ?? r.max) : fmtLev(r.lev, r.min ?? r.max) })) } : null;
    return { live, offer: O, log: s.lockLog || [] };
  }
  function locksOn(s, pid) { return (s.locks || []).filter(L => L.until > s.turn && L.rules.some(r => r.pid === pid || (r.lev && LEV[r.lev] && LEV[r.lev].host === pid))).map(L => ({ id: L.id, name: ENGAGE[L.id].name, until: L.until, why: L.rules.filter(r => r.pid === pid || (r.lev && LEV[r.lev].host === pid)).map(r => r.why), brk: ENGAGE[L.id].brk.text })); }

  // =========================================================================== K14 · jouer l'opposition
  // le gouvernement est piloté par l'ordinateur ; vous menez un parti d'opposition jusqu'à l'élection
  const OPP_AP = 3, OPP_AP_MAX = 6;
  function oppGovFor(me) { return me === 'centre' ? 'ordre' : 'centre'; }
  function oppModeInit(s, me) {
    s.mode = 'opp'; s.me = me;
    s.opp = { ap: OPP_AP, mom: {}, gm: {}, stance: {}, prop: null, street: null, ally: null, censureT: -99, attackT: {}, h: [], log: [], results: [] };
    // vous êtes la première force d'opposition
    const others = activeParties(s).filter(p => p.id !== s.partyId && !(s.coalition || []).includes(p.id)).sort((a, b) => (s.seats[b.id] || 0) - (s.seats[a.id] || 0));
    if (others.length && others[0].id !== me && s.seats[me] != null) { const t = s.seats[others[0].id]; s.seats[others[0].id] = s.seats[me]; s.seats[me] = t; }
    oppFixLeader(s); oppExtraInit(s); aiGovern(s); oppRecord(s);
  }
  function oppFixLeader(s) { if (!s.opposition) updateOpposition(s); s.opposition.party = s.me; s.opposition.names[s.me] = 'Vous'; s.opposition.leader = 'Vous'; }
  // les voix des partis d'opposition, groupe par groupe : proximité d'idées, élan du parti, et votre travail auprès de chaque groupe
  function oppShares(s) {
    const pl = poll(s), sz = pl.size || {}, O = s.opp || {}, mom = O.mom || {}, gm = O.gm || {};
    const parties = activeParties(s).filter(p => p.id !== s.partyId && !(s.coalition || []).includes(p.id));
    const out = Object.fromEntries(parties.map(p => [p.id, 0])), byG = {}; let tot = 0;
    GROUPS.forEach(g => { const z = sz[g.id] || 0; if (!z) return; const ng = 1 - pl.byGroup[g.id];
      const w = parties.map(p => Math.exp(2.4 * similarity(g.ideo, p.ideo) + 1.5 * (s.seats[p.id] || 0) / SEATS + (mom[p.id] || 0) + (p.id === s.me ? 0.15 + (gm[g.id] || 0) + 3 * (O.progG ? (O.progG[g.id] || 0) * oppProgWeight(s) : 0) : 0))), W = w.reduce((a, b) => a + b, 0);
      parties.forEach((p, i) => { out[p.id] += z * ng * w[i] / W; if (p.id === s.me) byG[g.id] = ng * w[i] / W; }); tot += z; });
    Object.keys(out).forEach(k => { out[k] /= tot; });
    return { gov: pl.value, govParty: s.partyId, coalition: (s.coalition || []).slice(), parties: out, mine: byG, govByGroup: pl.byGroup };
  }
  function oppRecord(s) { const S_ = oppShares(s), O = s.opp; O.h.push({ t: s.turn, me: round(S_.parties[s.me] || 0, 4), gov: round(S_.gov, 4) }); if (O.h.length > 48) O.h.shift(); O.best = Math.max(O.best || 0, S_.parties[s.me] || 0); }
  function oppLog(s, tone, text) { s.opp.log.unshift({ turn: s.turn, tone, text }); s.opp.log = s.opp.log.slice(0, 14); log(s, tone === 'bad' ? 'crise' : tone === 'good' ? 'bonus' : 'info', text); }
  function oppSpend(s, n) { if (!s.opp || s.opp.ap < n) return false; s.opp.ap -= n; return true; }
  // attaquer le gouvernement sur un échec réel : plus l'échec est net, plus l'attaque porte ; une attaque sans fondement se retourne contre vous
  function oppAttackList(s) {
    const L = oppAttacks(s).slice();
    if (s.mode === 'opp') {
      // ses réformes impopulaires
      (s.reforms || []).filter(r => r.turn >= (s.termStart || 0) && (r.pop || 0) < -0.003 && !L.some(a => a.id === 'ref_' + r.pid)).slice(-3).forEach(r => { const g = Object.fromEntries(Object.entries(POL[r.pid].grp).map(([k, w]) => [k, -w * (r.to - r.from)]).filter(([, v]) => v > 0.01)); L.push({ id: 'ref_' + r.pid, w: clamp(-r.pop / 0.015, 0.2, 1.3), text: `« ${POL[r.pid].name} » : une réforme que le pays n’a pas demandée`, grp: g }); });
      // les groupes qu'il délaisse
      const pl = poll(s); GROUPS.filter(g => pl.byGroup[g.id] < 0.47).sort((a, b) => pl.byGroup[a.id] - pl.byGroup[b.id]).slice(0, 2).forEach(g => L.push({ id: 'oubli_' + g.id, w: clamp((0.5 - pl.byGroup[g.id]) * 6, 0.2, 1.2), text: `Les ${g.name.toLowerCase()} sont les grands oubliés de ce gouvernement`, grp: { [g.id]: 1 } }));
      // la dépense publique, si elle dérape
      const f = finances(s); if (-f.balance / s.gdp > 0.045 && !L.some(a => a.id === 'dette')) L.push({ id: 'deficit', w: clamp((-f.balance / s.gdp - 0.04) * 25, 0.2, 1.2), text: `Un déficit à ${(-f.balance / s.gdp * 100).toFixed(1).replace('.', ',')} % du PIB : l’argent public coule à flots`, grp: { retraites: 0.6, entrepreneurs: 0.8, conservateurs: 0.6 } });
    }
    return L.map(a => ({ ...a, fresh: s.turn - ((s.opp && s.opp.attackT[a.id]) ?? -99) > 2 }));
  }
  function oppAttack(s, id) {
    const A = oppAttackList(s).find(a => a.id === id); if (!A) return { ok: false, error: 'Cette attaque n’a plus de prise.' };
    if (!oppSpend(s, 1)) return { ok: false, error: 'Plus de points d’action ce trimestre.' };
    const k = (A.fresh ? 1 : 0.45) * shadowK(s, attCat(id)) * oppHotK(s, id) * (0.75 + 0.5 * oppLine(s)), O = s.opp; O.attackT[id] = s.turn; if (A.w * k >= 0.8) O.bigHit = { id, turn: s.turn };
    Object.entries(A.grp || {}).forEach(([g, v]) => { s.moodTemp[g] = (s.moodTemp[g] || 0) - 0.012 * A.w * v * k; O.gm[g] = (O.gm[g] || 0) + 0.3 * A.w * v * k; });
    if (A.w < 0.25) { O.mom[s.me] = (O.mom[s.me] || 0) - 0.04; oppLog(s, 'bad', `Votre attaque (« ${A.text} ») tombe à plat : les chiffres ne vous donnent pas vraiment raison.`); }
    else oppLog(s, 'good', `Vous attaquez le gouvernement : « ${A.text} ».${oppHotK(s, id) > 1 ? ' C’est LE sujet du moment : l’attaque porte double.' : ''}${A.fresh ? '' : ' Le thème s’use à force d’être répété.'}`);
    return { ok: true };
  }
  // proposer une loi : la majorité la rejette souvent, mais une idée populaire peut passer ou être reprise
  function oppPropCands(s) {
    const me = s.me, pollNow = poll(s).value, sh = oppShares(s);
    return POLICIES.map(p => {
      if (s.grid && (p.id === 'nucleaire' || p.id === 'renouvelables')) return null;
      const id = partyIdeal(s, p.id, me); if (!id || Math.abs(id.level - s.pol[p.id]) < 0.15) return null;
      const to = clamp(Math.round((s.pol[p.id] + clamp(id.level - s.pol[p.id], -0.3, 0.3)) * 10) / 10, 0, 1);
      const g = grpImpact(s, p.id, to), mine = Object.entries(g).reduce((a, [k, v]) => a + v * (sh.mine[k] || 0), 0);
      const yes = oppPropVotes(s, p.id, to);
      return { pid: p.id, to, from: s.pol[p.id], grp: g, appeal: mine, odds: yes.p, doctrine: id.doctrine };
    }).filter(Boolean).sort((a, b) => (b.appeal + 0.02 * b.odds) - (a.appeal + 0.02 * a.odds)).slice(0, 8);
  }
  function oppPropVotes(s, pid, to) {
    const dPol = to - s.pol[pid], m2 = { ...s.mood }; Object.entries(grpImpact(s, pid, to)).forEach(([k, v]) => { m2[k] = clamp(m2[k] + v, -1, 1); });
    const gain = poll(s, m2).value - poll(s).value; let yes = 0, sd = 0;
    factions(s).forEach(f => { const a = billLean(s, pid, dPol, [], pty(s, f.id).ideo);
      const pr = f.id === s.me ? 0.97 : f.role === 'gouvernement' ? sigmoid(-1.4 - 0.8 * (oppLine(s) - 0.5) + 60 * gain + 1.2 * a) : f.role === 'coalition' ? sigmoid(-0.8 + 30 * gain + 1.3 * a) : sigmoid(-0.2 + 1.6 * a);
      yes += f.seats * pr; sd += f.seats * pr * (1 - pr) * 18; });
    sd = Math.sqrt(Math.max(1, sd)); return { yes, p: normCdf((yes - (MAJORITY - 0.5)) / sd), gain };
  }
  function oppPropose(s, pid, to) {
    if (s.opp.prop) return { ok: false, error: 'Une proposition est déjà déposée ce trimestre.' };
    if (!oppSpend(s, 2)) return { ok: false, error: 'Il faut 2 points d’action.' };
    s.opp.prop = { pid, to: snapPol(pid, to), from: s.pol[pid] }; return { ok: true };
  }
  function oppStance(s, pid, st) { s.opp.stance[pid] = st; return { ok: true }; }
  // descendre dans la rue avec un mouvement : la tension monte, le gouvernement trinque, une partie du pays s'agace
  const OPP_STREET = ['syndicats', 'agriculteurs', 'carburant', 'enseignants', 'soignants', 'cheminots'];
  function oppStreet(s, mov) {
    if (!OPP_STREET.includes(mov)) return { ok: false }; if (s.opp.street && s.opp.street.until > s.turn) return { ok: false, error: 'Vous êtes déjà dans la rue.' };
    if (!oppSpend(s, 2)) return { ok: false, error: 'Il faut 2 points d’action.' };
    const M_ = (MOVEMENTS || []).find(m => m.id === mov), O = s.opp; O.street = { mov, until: s.turn + 2 };
    if (M_) O.gm[M_.group] = (O.gm[M_.group] || 0) + 0.12;
    ['retraites', 'entrepreneurs'].forEach(g => { O.gm[g] = (O.gm[g] || 0) - 0.04; });
    oppLog(s, 'info', `Vous appelez à manifester aux côtés des ${M_ ? M_.name.toLowerCase() : 'mécontents'}.`); return { ok: true };
  }
  function oppStreetBoost(s, id) { const st = s.opp && s.mode === 'opp' && s.opp.street; return st && st.until > s.turn && st.mov === id ? 0.45 : 0; }
  // la motion de censure : un vrai coup de poker
  function oppCensureOdds(s) { const govSeats = (s.seats[s.partyId] || 0) + (s.coalition || []).reduce((a, id) => a + (s.seats[id] || 0), 0); return { govSeats, ready: s.turn - s.opp.censureT >= 4, need: MAJORITY }; }
  function oppCensure(s) {
    const C = oppCensureOdds(s); if (!C.ready) return { ok: false, error: 'Une motion par an au plus.' };
    if (!oppSpend(s, 3)) return { ok: false, error: 'Il faut 3 points d’action.' };
    s.opp.censureT = s.turn; const v = censureVote(s);
    if (v.passed) { s.electionTurn = s.turn + 1; s.opp.early = true; s.opp.mom[s.me] = (s.opp.mom[s.me] || 0) + 0.1; oppLog(s, 'good', `Motion de censure adoptée par ${v.yes} voix : le gouvernement tombe, élections anticipées à la fin du trimestre prochain.`); }
    else { s.opp.mom[s.me] = (s.opp.mom[s.me] || 0) - 0.05; GROUPS.forEach(g => { s.moodTemp[g.id] = (s.moodTemp[g.id] || 0) + 0.008; }); oppLog(s, 'bad', `Motion de censure rejetée (${v.yes} voix sur ${MAJORITY} nécessaires) : le gouvernement en sort renforcé.`); }
    return { ok: true, passed: v.passed, yes: v.yes };
  }
  function oppAlly(s, pid) {
    if (s.opp.ally) return { ok: false, error: 'Vous avez déjà un allié.' }; const P = pty(s, pid); if (!P || pid === s.partyId) return { ok: false };
    if (!oppSpend(s, 1)) return { ok: false, error: 'Plus de points d’action.' };
    const p = clamp(0.3 + similarity(pty(s, s.me).ideo, P.ideo), 0.05, 0.9);
    if (rand(s) < p) { s.opp.ally = pid; oppLog(s, 'good', `${P.name} accepte une alliance pour le second tour : ses électeurs se reporteront sur vous.`); return { ok: true, yes: true }; }
    oppLog(s, 'bad', `${P.name} refuse votre main tendue.`); return { ok: true, yes: false };
  }
  // l'ordinateur gouverne : il tranche ce qui attend une décision et dépose ses lois
  function aiDilemmaPick(s) { const D_ = DIL[s.dilemma]; if (!D_ || !D_.options) return 0; let best = 0, bv = -1e9; D_.options.forEach((o, i) => { const fx = o.fx || {}; const v = Object.values(fx.grp || {}).reduce((a, b) => a + b, 0) + 2 * Object.values(fx.ind || {}).reduce((a, b) => a + b, 0) - 0.01 * Math.max(0, -(fx.money || 0)); if (v > bv) { bv = v; best = i; } }); return best; }
  function aiGovern(s) {
    if (s.mode !== 'opp' || s.gameOver) return;
    for (let k = 0; k < 10; k++) {
      if (s.coalitionOffers) { const r = acceptCoalition(s, 0); if (!r || r.ok === false || s.coalitionOffers) s.coalitionOffers = null; continue; }
      if (s.budgetLaw) { budgetVote(s, 'vote'); if (s.budgetLaw) s.budgetLaw = null; continue; }
      if (s.ssLaw) { ssVote(s, 0.025, 'vote'); if (s.ssLaw) s.ssLaw = null; continue; }
      if (s.euCouncil) { if (!s.euCouncil.pid && s.euCouncil.pick) euPick(s, s.euCouncil.pick[0]); euDecide(s, 'pour', 0, [], null); if (s.euCouncil) s.euCouncil = null; continue; }
      if (s.debate) { answerDebate(s, 0); continue; }
      if (s.oppBill) { resolveOppBill(s, 'rejeter'); if (s.oppBill) s.oppBill = null; continue; }
      if (s.dilemma) { resolveDilemma(s, aiDilemmaPick(s)); if (s.dilemma) s.dilemma = null; continue; }
      break;
    }
    if (s.opa) opaDecide(s, s.opa.strat > 0.04 ? 'bloquer' : 'autoriser');
    if (s.wp && s.wp.reloc) relocDecide(s, attractiveness(s) > 0.5);
    if (s.crisisCall) { const C = CRESP[s.crisisCall.id] || []; let bi = 0, bv = -1e9; C.forEach((o, i) => { const v = Object.values(o.grp || {}).reduce((a, b) => a + b, 0) + 2 * Object.values(o.fx || {}).reduce((a, b) => a + b, 0) - 0.01 * (o.money || 0) - 0.05 * (o.chain || []).reduce((a, c) => a + c[1], 0); if (v > bv) { bv = v; bi = i; } }); crisisDecide(s, bi); }
    aiZ(s);
    if (s.lockOffer) lockDecide(s, s.lockOffer.id !== 'libre_echange' || aiStyle(s).name !== 'dépensier');
    aiBills(s);
  }
  // le style du gouvernement : gestionnaire, dépensier ou réformateur ; il change avec chaque nouveau gouvernement
  const AI_STYLE = { gestionnaire: { name: 'gestionnaire', target: 0.025, doc: 0.004, desc: 'tient les comptes, réforme peu, rassure les marchés' }, depensier: { name: 'dépensier', target: 0.042, doc: 0.003, desc: 'achète la paix sociale à crédit, ralentit quand les marchés grondent' }, reformateur: { name: 'réformateur', target: 0.032, doc: 0.01, desc: 'applique sa doctrine, quitte à heurter' } };
  function aiStyle(s) { if (!s.aig || s.aig.gov !== s.partyId) { const k = Object.keys(AI_STYLE)[Math.floor(sideRand(s, 1500 + s.turn) * 3)]; s.aig = { gov: s.partyId, style: k, focus: null, steal: null, since: s.turn }; } return AI_STYLE[s.aig.style]; }
  function aiBills(s) {
    if (s.bills.length >= 2) return;
    const gov = s.partyId, pollNow = poll(s).value, cands = [], f = finances(s), St = aiStyle(s), def = -f.balance / s.gdp, rt = (s.macro && s.macro.rating) || 0;
    const tl = s.electionTurn - s.turn, crisis = def > St.target + 0.015 || rt >= 3 || (s.tip && s.tip.dette && s.tip.dette.on), room = def < St.target - 0.005 || (tl <= 4 && !crisis);
    const mw = crisis ? 0.0012 : room ? 0.00015 : 0.0005, sc = s.gdp / GDP0;
    // vos idées populaires : il les reprend à son compte
    if (s.aig.steal && s.pol[s.aig.steal.pid] !== s.aig.steal.to && !s.bills.some(b => b.id === s.aig.steal.pid)) { const r = proposeBill(s, s.aig.steal.pid, s.aig.steal.to); if (r.ok && s.mode === 'opp') oppStolen(s, s.aig.steal.pid); s.aig.steal = null; if (s.bills.length >= 2) return; }
    POLICIES.forEach((p, n) => {
      if (s.grid && (p.id === 'nucleaire' || p.id === 'renouvelables')) return; if (s.bills.some(b => b.id === p.id)) return;
      const id = partyIdeal(s, p.id, gov); if (!id) return; const gap = id.level - s.pol[p.id]; if (Math.abs(gap) < 0.15) return;
      const to = clamp(Math.round((s.pol[p.id] + clamp(gap, -0.2, 0.2)) * 10) / 10, 0, 1);
      if (lockBreaks(s, p.id, to).length) return;
      const g = grpImpact(s, p.id, to), m2 = { ...s.mood }; Object.entries(g).forEach(([k, v]) => { m2[k] = clamp(m2[k] + v, -1, 1); });
      const money = (p.cost ? -p.cost * (to - s.pol[p.id]) : p.revenue ? p.revenue * (to - s.pol[p.id]) : 0) * sc;
      cands.push({ pid: p.id, to, score: poll(s, m2).value - pollNow + (id.doctrine ? St.doc : 0) + mw * Math.min(money, 0) + (crisis ? 0.0008 * Math.max(money, 0) : 0) + (s.aig.focus && p.cat === s.aig.focus ? 0.004 : 0) + 0.002 * sideRand(s, 400 + n) });
    });
    // quand son programme est fait, il cherche des mesures qui plaisent (sans contredire sa ligne)
    if (cands.filter(c => c.score > -0.012).length < 2) POLICIES.forEach((p, n) => {
      if ((s.grid && (p.id === 'nucleaire' || p.id === 'renouvelables')) || s.bills.some(b => b.id === p.id) || cands.some(c => c.pid === p.id)) return;
      if (sideRand(s, 600 + n) > 0.35) return;
      const id = partyIdeal(s, p.id, gov);
      [-0.1, 0.1].forEach(d => { const to = clamp(Math.round((s.pol[p.id] + d) * 10) / 10, 0, 1); if (Math.abs(to - s.pol[p.id]) < 0.05) return; if (id && Math.sign(id.level - s.pol[p.id]) === -Math.sign(d) && Math.abs(id.level - s.pol[p.id]) > 0.05) return; if (lockBreaks(s, p.id, to).length) return;
        const g = grpImpact(s, p.id, to), m2 = { ...s.mood }; Object.entries(g).forEach(([k, v]) => { m2[k] = clamp(m2[k] + v, -1, 1); });
        const money = (p.cost ? -p.cost * (to - s.pol[p.id]) : p.revenue ? p.revenue * (to - s.pol[p.id]) : 0) * sc;
        const gain = poll(s, m2).value - pollNow, sco = gain - 0.002 + mw * Math.min(money, 0) + (s.aig.focus && p.cat === s.aig.focus ? 0.004 : 0); if (gain > 0.0005 && (money >= 0 || !crisis)) cands.push({ pid: p.id, to, score: sco }); });
    });
    // la rigueur, quand les comptes dérapent : économies qui fâchent le moins
    if (crisis) POLICIES.forEach((p, n) => {
      if ((!p.cost && !p.revenue) || s.bills.some(b => b.id === p.id) || cands.some(c => c.pid === p.id)) return;
      const to = clamp(Math.round((s.pol[p.id] + (p.cost ? -0.1 : 0.1)) * 10) / 10, 0, 1); if (Math.abs(to - s.pol[p.id]) < 0.05 || lockBreaks(s, p.id, to).length) return;
      const money = (p.cost ? -p.cost * (to - s.pol[p.id]) : p.revenue * (to - s.pol[p.id])) * sc; if (money < 3) return;
      const g = grpImpact(s, p.id, to), m2 = { ...s.mood }; Object.entries(g).forEach(([k, v]) => { m2[k] = clamp(m2[k] + v, -1, 1); });
      cands.push({ pid: p.id, to, score: poll(s, m2).value - pollNow + 0.0012 * money + 0.001 * sideRand(s, 700 + n), rigueur: true });
    });
    cands.sort((a, b) => b.score - a.score).slice(0, 2 - s.bills.length).forEach(c => { if (c.score > -0.012) { const r = proposeBill(s, c.pid, c.to); if (r.ok && c.rigueur && s.mode === 'opp' && !s.aig.rigLog) { s.aig.rigLog = s.turn; oppLog(s, 'info', 'Le gouvernement annonce un plan de rigueur : les marchés l’y obligent.'); } } });
    if (s.aig.rigLog && s.turn - s.aig.rigLog > 6) s.aig.rigLog = null;
  }
  // après le trimestre : votre proposition, vos votes, vos élans
  function oppTurnPlayer(s, report) {
    if (s.mode !== 'opp') return; const O = s.opp, me = s.me;
    // votre proposition de loi
    if (O.prop) { const P_ = O.prop, V = oppPropVotes(s, P_.pid, P_.to), pass = rand(s) < V.p, g = grpImpact(s, P_.pid, P_.to);
      if (pass) { s.pol[P_.pid] = P_.to; Object.entries(g).forEach(([k, v]) => { if (v > 0) O.gm[k] = (O.gm[k] || 0) + 4 * v; }); O.mom[me] = (O.mom[me] || 0) + 0.06; oppLog(s, 'good', `Votre proposition est adoptée : ${POL[P_.pid].name}, ${fmtPol(P_.pid, P_.from)} → ${fmtPol(P_.pid, P_.to)}.`); }
      else { Object.entries(g).forEach(([k, v]) => { if (v > 0) O.gm[k] = (O.gm[k] || 0) + 2 * v; }); oppLog(s, 'info', `Votre proposition sur ${POL[P_.pid].name.toLowerCase()} est rejetée (${Math.round(V.yes)} voix), mais elle vous fait connaître.`); if (V.gain > 0.003 && s.aig && !lockBreaks(s, P_.pid, P_.to).length && sideRand(s, 1900 + s.turn) < 0.6) s.aig.steal = { pid: P_.pid, to: P_.to }; }
      O.results.unshift({ turn: s.turn, pid: P_.pid, pass }); O.results = O.results.slice(0, 10); O.prop = null; }
    // vos votes sur les textes du gouvernement
    (report.votes || []).forEach(v => { const st = O.stance[v.id]; if (!st || !POL[v.id]) return; const d = (v.to ?? s.pol[v.id]) - (v.from ?? s.pol[v.id]);
      Object.entries(POL[v.id].grp).forEach(([k, w]) => { const imp = w * d; O.gm[k] = (O.gm[k] || 0) + (st === 'pour' ? 0.3 : st === 'contre' ? -0.3 : 0) * imp; });
      const a = similarity(POL[v.id].axis, pty(s, me).ideo) * Math.sign(d);
      if ((st === 'pour' && a < -0.15) || (st === 'contre' && a > 0.15)) { O.mom[me] = (O.mom[me] || 0) - 0.03; O.base = clamp((O.base ?? 0.6) - 0.04, 0, 1); oppLog(s, 'bad', `Votre vote sur « ${POL[v.id].name} » déroute vos électeurs : il contredit votre ligne.`); }
      delete O.stance[v.id]; });
    // l'élan retombe, les autres partis vivent leur vie
    Object.keys(O.gm).forEach(k => { O.gm[k] *= 0.9; }); Object.keys(O.mom).forEach(k => { O.mom[k] *= 0.9; });
    activeParties(s).forEach((p, n) => { if (p.id !== me && p.id !== s.partyId) O.mom[p.id] = (O.mom[p.id] || 0) + (sideRand(s, 500 + n) - 0.5) * 0.06 + (s.pdrift && s.pdrift[p.id] && Math.abs(PARTY[p.id].pos) >= 2 ? 0.004 : 0); });
    O.ap = Math.min(OPP_AP_MAX, O.ap + OPP_AP);
    { const L = oppLine(s); O.base = clamp((O.base ?? 0.6) + 0.01 * (L - 0.5), 0, 1); }
    oppRivalsTurn(s); oppGovRiposte(s); oppMidterm(s, report);
    oppExtraTurn(s);
    oppFixLeader(s); oppRecord(s);
  }
  // l'élection : premier tour entre tous, second tour entre le gouvernement et la première force d'opposition
  function oppElection(s) {
    const O = s.opp, sh = oppShares(s), swing = gauss(s) * 0.015, gov = clamp(sh.gov + swing, 0.05, 0.9), k = (1 - gov) / Math.max(0.01, 1 - sh.gov);
    const ranked = Object.entries(sh.parties).map(([id, v]) => ({ id, name: pty(s, id).name, color: pty(s, id).color, v: v * k })).sort((a, b) => b.v - a.v);
    const top = ranked[0], others = Math.max(0, 1 - gov - top.v), ally = O.ally && top.id === s.me ? (ranked.find(r => r.id === O.ally) || { v: 0 }).v : 0;
    const opp2 = top.v + 0.55 * others + 0.25 * ally, gov2 = gov + 0.45 * others - 0.25 * ally, govWins = gov2 >= opp2, prevGov = s.partyId;
    const result = { oppMode: true, turn: s.turn, gov, govParty: prevGov, govName: pty(s, prevGov).name, ranked, top: top.id, r2: { gov: gov2 / (gov2 + opp2), opp: opp2 / (gov2 + opp2) }, govWins, won: !govWins && top.id === s.me, mine: (ranked.find(r => r.id === s.me) || { v: 0 }).v, early: !!O.early };
    s.elections.push({ turn: s.turn, share: round(result.mine, 4), won: result.won, opp: true });
    O.early = false; s.termStart = s.turn; s.electionTurn = s.turn + termLen(s); s.bills = []; s.program = null; s.promises = []; s.indStart = { ...s.ind };
    if (govWins) { allocateSeats(s, result.r2.gov); s.term++; if (O.shadow) O.base = clamp(O.base - 0.12, 0, 1); oppLog(s, 'bad', `Le gouvernement est reconduit avec ${Math.round(result.r2.gov * 100)} % au second tour. Vous obtenez ${Math.round(result.mine * 100)} % au premier.`); }
    else if (top.id === s.me) {
      // vous gagnez : vous gouvernez désormais
      s.partyId = s.me; s.myParty = makeMyParty({ partyId: s.me }); s.mode = null; allocateSeats(s, result.r2.opp); updateOpposition(s);
      MINISTRIES.forEach(mi => { s.cabinet[mi.id] = genPerson(s); s.cabinet[mi.id].loyalty = clamp(s.cabinet[mi.id].loyalty + 0.1, 0, 1); });
      s.capital = Math.max(s.capital, 30); s.loyalty = 0.8; s.term++; s.leader = 'Vous'; s.leaderSince = s.turn;
      log(s, 'election', `Victoire ! ${pty(s, s.me).name} remporte l’élection avec ${Math.round(result.r2.opp * 100)} % au second tour. Vous formez le gouvernement.`);
    } else {
      s.partyId = top.id; s.myParty = makeMyParty({ partyId: top.id }); allocateSeats(s, result.r2.opp); updateOpposition(s); oppFixLeader(s);
      MINISTRIES.forEach(mi => { s.cabinet[mi.id] = genPerson(s); });
      oppLog(s, 'bad', `${pty(s, top.id).name} l’emporte et forme le gouvernement. Vous restez dans l’opposition.`);
      s.term++;
    }
    return result;
  }
  // un gouvernement qui tombe (censure, démission, primaire) : élections anticipées plutôt que fin de partie
  function oppAfterTurn(s, report) {
    if (s.mode !== 'opp') return;
    if (s.gameOver && !['election', 'opp_ousted'].includes(s.gameOver.reason)) { const why = { censure: 'renversé par une motion de censure', demission: 'démissionnaire', renvoi: 'renvoyé', primaire: 'désavoué par son parti' }[s.gameOver.reason] || 'tombé'; s.gameOver = null; s.electionTurn = s.turn + 1; s.opp.early = true; oppLog(s, 'good', `Le gouvernement est ${why} : élections anticipées à la fin du trimestre prochain.`); }
    aiGovern(s);
  }

  // ---- l'opposition en profondeur : contre-gouvernement, programme, trésorerie, amendements, enquêtes, militants
  const ATT_CAT = { deficit: 'fiscalite', chomage: 'economie', dette: 'fiscalite', pauvrete: 'social', pa: 'economie', secu: 'securite', sante: 'services', logement: 'social', recession: 'economie' };
  const attCat = id => ATT_CAT[id] || (id.startsWith('ref_') && POL[id.slice(4)] ? POL[id.slice(4)].cat : id.startsWith('oubli_') ? 'social' : 'economie');
  function oppExtraInit(s) {
    const O = s.opp; if (!O || O.shadow) return;
    O.shadow = Object.fromEntries(MINISTRIES.map(mi => [mi.id, genPerson(s)]));
    O.pool = [genPerson(s), genPerson(s), genPerson(s)];
    O.prog = []; O.progChanges = 0; O.progG = {}; O.cash = 6; O.base = 0.6; O.inquiry = null; O.challenge = null; O.amend = {};
  }
  function shadowK(s, cat) { const p = s.opp && s.opp.shadow && s.opp.shadow[cat]; return p ? 0.7 + 0.6 * p.comp : 1; }
  function oppShadowSet(s, cat, i) {
    oppExtraInit(s); const O = s.opp, c = O.pool[i]; if (!c || !O.shadow[cat]) return { ok: false };
    if (!oppSpend(s, 1)) return { ok: false, error: 'Plus de points d’action.' };
    const old = O.shadow[cat]; O.shadow[cat] = c; O.pool[i] = genPerson(s);
    oppLog(s, 'info', `${c.name} devient votre porte-parole ${MINISTRIES.find(m => m.id === cat).name.toLowerCase().replace(/^(le |la |l’)?/, 'pour ')} à la place de ${old.name}.`);
    return { ok: true };
  }
  // le programme alternatif : chiffré, jugé, de plus en plus écouté à l'approche de l'élection
  function oppProgCost(s) { const sc = s.gdp / GDP0; return -(s.opp.prog || []).reduce((a, x) => { const p = POL[x.pid]; return a + (p.cost ? -p.cost * (x.to - x.from) * sc : p.revenue ? p.revenue * (x.to - x.from) * sc : 0); }, 0); }
  function oppProgCred(s) { const c = oppProgCost(s), O = s.opp; return clamp(1 - Math.max(0, c - 20) / 60, 0.2, 1) * (1 - 0.06 * Math.max(0, (O.progChanges || 0) - 4)); }
  function oppProgCalc(s) { const O = s.opp, g = {}; (O.prog || []).forEach(x => Object.entries(grpImpact(s, x.pid, x.to)).forEach(([k, v]) => { g[k] = (g[k] || 0) + v; })); O.progG = g; }
  function oppProgWeight(s) { return (0.3 + 0.7 * clamp(1 - (s.electionTurn - s.turn) / Math.max(4, s.electionTurn - (s.termStart || 0)), 0, 1)) * oppProgCred(s); }
  function oppProgToggle(s, pid, to) {
    oppExtraInit(s); const O = s.opp, i = O.prog.findIndex(x => x.pid === pid);
    if (i >= 0) O.prog.splice(i, 1); else { if (O.prog.length >= 6) return { ok: false, error: 'Six mesures au plus : un programme trop long n’est pas crédible.' }; O.prog.push({ pid, to: snapPol(pid, to), from: s.pol[pid], at: s.turn }); }
    O.progChanges = (O.progChanges || 0) + 1; oppProgCalc(s); return { ok: true };
  }
  // la trésorerie du parti : dons et dotation selon vos sièges
  function oppIncome(s) { return 1 + 0.012 * (s.seats[s.me] || 0) + 1.5 * ((s.opp && s.opp.base) ?? 0.6); }
  function oppTour(s, g) { oppExtraInit(s); const O = s.opp; if (O.cash < 2) return { ok: false, error: 'Caisses vides : 2 M€ nécessaires.' }; if (!GRP[g]) return { ok: false };
    O.cash -= 2; O.gm[g] = (O.gm[g] || 0) + 0.12; oppLog(s, 'info', `Tournée de terrain auprès des ${GRP[g].name.toLowerCase()}.`); return { ok: true }; }
  function oppMeeting(s) { oppExtraInit(s); const O = s.opp; if (O.cash < 4) return { ok: false, error: 'Caisses vides : 4 M€ nécessaires.' };
    O.cash -= 4; O.mom[s.me] = (O.mom[s.me] || 0) + 0.06; O.base = clamp(O.base + 0.03, 0, 1); oppLog(s, 'good', 'Grand meeting national : salle comble, militants galvanisés.'); return { ok: true }; }
  // amender un texte du gouvernement : s'il a besoin de vos voix ou si l'idée est bonne, il l'accepte
  function oppAmend(s, pid, kind) {
    oppExtraInit(s); const O = s.opp, b = s.bills.find(x => x.id === pid); if (!b || O.amend[pid]) return { ok: false, error: 'Déjà amendé.' };
    if (!oppSpend(s, 1)) return { ok: false, error: 'Plus de points d’action.' };
    const sup = billSupport(s, b.id, b.to, { levers: b.levers }), imp = grpImpact(s, b.id, b.to), hurt = Object.entries(imp).filter(([, v]) => v < 0);
    const accept = sup.prob < 0.65 || sideRand(s, 1300 + s.turn) < 0.4 - 0.3 * oppLine(s);
    O.amend[pid] = { kind, accepted: accept, turn: s.turn };
    if (accept) {
      if (kind === 'adoucir') b.to = snapPol(b.id, (b.from + b.to) / 2);
      else { b.compens = true; }
      O.stance[pid] = 'pour'; hurt.forEach(([k, v]) => { O.gm[k] = (O.gm[k] || 0) - 0.4 * v; });
      oppLog(s, 'good', `Le gouvernement accepte votre amendement sur « ${POL[pid].name} » ${kind === 'adoucir' ? '(réforme adoucie)' : '(compensations pour les perdants)'} : vous votez le texte.`);
    } else { hurt.forEach(([k, v]) => { O.gm[k] = (O.gm[k] || 0) - 0.15 * v; }); oppLog(s, 'info', `La majorité rejette votre amendement sur « ${POL[pid].name} », mais vous avez défendu ceux qu’il pénalise.`); }
    return { ok: true, accepted: accept };
  }
  // la commission d'enquête : un rapport accablant si les faits sont là, un pétard mouillé sinon
  function oppInquiryReady(s) { const oppSeats = activeParties(s).filter(p => p.id !== s.partyId && !(s.coalition || []).includes(p.id)).reduce((a, p) => a + (s.seats[p.id] || 0), 0); return { ok: oppSeats >= SEATS / 5 && !(s.opp && s.opp.inquiry), oppSeats }; }
  function oppInquiry(s, id) {
    oppExtraInit(s); const R_ = oppInquiryReady(s); if (!R_.ok) return { ok: false, error: 'Une commission à la fois, et il faut un cinquième des députés.' };
    const A = oppAttackList(s).find(a => a.id === id); if (!A) return { ok: false };
    if (!oppSpend(s, 2)) return { ok: false, error: 'Il faut 2 points d’action.' };
    s.opp.inquiry = { id, text: A.text, w: A.w, until: s.turn + 2, cat: attCat(id) }; oppLog(s, 'info', `Vous obtenez une commission d’enquête : « ${A.text} ». Rapport dans six mois.`); return { ok: true };
  }
  // la contestation interne : vos militants vous jugent sur vos résultats et votre cohérence
  function oppCongress(s) {
    oppExtraInit(s); const O = s.opp; if (!O.challenge) return { ok: false };
    if (O.cash < 3 || O.ap < 2) return { ok: false, error: 'Il faut 2 points d’action et 3 M€.' };
    O.ap -= 2; O.cash -= 3; return oppCongressVote(s, 0.25);
  }
  function oppCongressVote(s, bonus) {
    const O = s.opp, p = clamp(O.base + bonus, 0.05, 0.95), won = rand(s) < p, ch = O.challenge; O.challenge = null;
    if (won) { O.base = Math.max(O.base, 0.55); O.mom[s.me] = (O.mom[s.me] || 0) + 0.03; oppLog(s, 'good', `Le congrès vous reconduit face à ${ch.name} : votre autorité sort renforcée.`); return { ok: true, won }; }
    s.gameOver = { reason: 'opp_ousted', rival: ch.name, share: (oppShares(s).parties[s.me] || 0), turn: s.turn };
    oppLog(s, 'bad', `${ch.name} vous renverse : le parti change de chef.`); return { ok: true, won };
  }
  function oppExtraTurn(s) {
    oppExtraInit(s); const O = s.opp, sh = oppShares(s).parties[s.me] || 0;
    O.cash = Math.min(30, O.cash + oppIncome(s));
    // les porte-parole : gaffes et coups d'éclat
    MINISTRIES.forEach((mi, n) => { const p = O.shadow[mi.id]; if (!p) return; const r = sideRand(s, 1400 + n);
      if (r < 0.03 * (1 - p.comp)) { O.mom[s.me] = (O.mom[s.me] || 0) - 0.03; oppLog(s, 'bad', `${p.name}, votre porte-parole (${mi.name.toLowerCase()}), commet une gaffe en direct.`); }
      else if (r > 1 - 0.025 * p.comp) { O.mom[s.me] = (O.mom[s.me] || 0) + 0.03; oppLog(s, 'good', `${p.name}, votre porte-parole (${mi.name.toLowerCase()}), brille dans un débat télévisé.`); } });
    // la commission d'enquête rend son rapport
    if (O.inquiry && s.turn >= O.inquiry.until) { const Q = O.inquiry, k = shadowK(s, Q.cat); O.inquiry = null;
      if (Q.w * k >= 0.5) { GROUPS.forEach(g => { s.moodTemp[g.id] = (s.moodTemp[g.id] || 0) - 0.015; }); s.ind.confiance = clamp(s.ind.confiance - 0.01, 0.01, 0.99); O.mom[s.me] = (O.mom[s.me] || 0) + 0.07; (s.riskMod = s.riskMod || []).push({ id: 'scandale', v: 0.12, until: s.turn + 8, label: 'Commission d’enquête de l’opposition' }); oppLog(s, 'good', `Rapport accablant de la commission d’enquête : « ${Q.text} ». Le gouvernement est sur la défensive.`); }
      else { O.mom[s.me] = (O.mom[s.me] || 0) - 0.04; oppLog(s, 'bad', 'Le rapport de votre commission d’enquête fait pschitt : rien de bien nouveau.'); } }
    // la base militante
    const h = O.h, past = h.length > 4 ? h[h.length - 5].me : sh;
    O.base = clamp(O.base + (sh > past + 0.003 ? 0.012 : sh < past - 0.003 ? -0.018 : 0) + 0.004 * (O.prog || []).filter(x => (PARTY[s.me].doctrine || {})[x.pid] != null).length + 0.006 * (0.6 - O.base), 0, 1);
    if (!O.challenge && O.base < 0.3) { O.challenge = { name: genPerson(s).name, until: s.turn + 4 }; oppLog(s, 'bad', `${O.challenge.name} conteste votre leadership et réclame un congrès. Vos militants doutent.`); }
    else if (O.challenge && O.base > 0.45) { oppLog(s, 'good', `${O.challenge.name} renonce à vous défier : la base est rassurée.`); O.challenge = null; }
    else if (O.challenge && s.turn >= O.challenge.until) oppCongressVote(s, 0.1);
    oppProgCalc(s);
    Object.keys(O.amend || {}).forEach(k => { if (!s.bills.some(b => b.id === k)) delete O.amend[k]; });
  }
  function oppStats(s) {
    if (s.mode !== 'opp') return null; const O = s.opp, sh = oppShares(s);
    const ranked = Object.entries(sh.parties).map(([id, v]) => ({ id, name: pty(s, id).name, short: pty(s, id).short, color: pty(s, id).color, v, seats: s.seats[id] || 0, me: id === s.me, ally: id === O.ally })).sort((a, b) => b.v - a.v);
    const govSeats = (s.seats[s.partyId] || 0) + (s.coalition || []).reduce((a, id) => a + (s.seats[id] || 0), 0);
    oppExtraInit(s);
    return { shadow: O.shadow, pool: O.pool, prog: (O.prog || []).map(x => ({ ...x, name: POL[x.pid].name })), progCost: oppProgCost(s), progCred: oppProgCred(s), progW: oppProgWeight(s), cash: O.cash, income: oppIncome(s), base: O.base, challenge: O.challenge, inquiry: O.inquiry, inquiryReady: oppInquiryReady(s), amend: O.amend || {}, me: s.me, meP: pty(s, s.me), gov: s.partyId, govP: pty(s, s.partyId), coalition: s.coalition || [], govShare: sh.gov, govSeats, ranked, mine: sh.mine, ap: O.ap, apMax: OPP_AP_MAX, h: O.h, log: O.log, ally: O.ally, street: O.street && O.street.until > s.turn ? O.street : null, prop: O.prop, stance: O.stance, results: O.results, censure: oppCensureOdds(s), turnsLeft: s.electionTurn - s.turn, rank: ranked.findIndex(r => r.id === s.me) + 1, line: oppLine(s), qag: O.qag && O.qag.turn === s.turn ? O.qag : null, qagLast: O.qag || null, hot: oppHot(s), aiStyle: aiStyle(s), aiFocus: s.aig && s.aig.focus, deficit: -finances(s).balance / s.gdp, rating: (s.macro && s.macro.rating) || 0, midterm: s.termStart + 8, midDone: O.midT === s.termStart + 8 };
  }


  // ---- l'opposition, plus de mécanique : ligne, questions au gouvernement, rivaux, ripostes, sujet du moment, mi-mandat
  const ATT_ISSUE = { chomage: 'emploi', recession: 'emploi', dette: 'dette', deficit: 'dette', pauvrete: 'pouvoir_achat', pa: 'pouvoir_achat', secu: 'securite', sante: 'sante', logement: 'logement' };
  function attIssue(id) { if (ATT_ISSUE[id]) return ATT_ISSUE[id]; if (id.startsWith('ref_') && POL[id.slice(4)]) return issueOfPolicy(POL[id.slice(4)]); return null; }
  function oppHot(s) { return topIssue(s); }
  function oppHotK(s, id) { const h = oppHot(s); return h && attIssue(id) === h ? 1.4 : 1; }
  // la ligne : constructive (crédible, amendements écoutés) ou frontale (mobilise la base, effraie le centre)
  function oppLine(s) { return (s.opp && s.opp.line) ?? 0.5; }
  function oppSetLine(s, v) { s.opp.line = clamp(+v, 0, 1); return { ok: true }; }
  // le gouvernement vous vole une idée populaire
  function oppStolen(s, pid) { const O = s.opp; Object.entries(grpImpact(s, pid, s.pol[pid])).forEach(([k, v]) => { if (v > 0) O.gm[k] = (O.gm[k] || 0) - 0.1; }); oppLog(s, 'bad', `Le gouvernement reprend à son compte votre proposition sur ${POL[pid].name.toLowerCase()} : il en récolte le mérite.`); }
  // les questions au gouvernement : un duel par trimestre, gratuit
  function oppQAGOdds(s, A) { const cat = attCat(A.id), mn = s.cabinet[cat] || { comp: 0.5, name: 'Le ministre' }, sh = s.opp.shadow ? s.opp.shadow[cat] : null;
    return { p: clamp(0.3 + 0.35 * A.w * oppHotK(s, A.id) + 0.4 * ((sh ? sh.comp : 0.5) - mn.comp) + 0.1 * oppLine(s), 0.08, 0.92), mn, sh, cat }; }
  function oppQAG(s, id) {
    const O = s.opp; if (O.qag && O.qag.turn === s.turn) return { ok: false, error: 'Une question par trimestre.' };
    const A = oppAttackList(s).find(a => a.id === id); if (!A) return { ok: false };
    const { p, mn } = oppQAGOdds(s, A), win = sideRand(s, 1600 + s.turn) < p;
    if (win) { Object.entries(A.grp || {}).forEach(([g, v]) => { O.gm[g] = (O.gm[g] || 0) + 0.12 * A.w * v; s.moodTemp[g] = (s.moodTemp[g] || 0) - 0.006 * v; }); O.mom[s.me] = (O.mom[s.me] || 0) + 0.02; }
    else O.mom[s.me] = (O.mom[s.me] || 0) - 0.02;
    O.qag = { turn: s.turn, id, text: A.text, win, minister: mn.name, p };
    oppLog(s, win ? 'good' : 'bad', win ? `Questions au gouvernement : ${mn.name} reste sans voix face à votre question (« ${A.text} »). La séquence tourne en boucle.` : `Questions au gouvernement : ${mn.name} retourne habilement votre question (« ${A.text} »).`);
    return { ok: true, win };
  }
  // les rivaux de l'opposition ne restent pas inertes
  function oppRivalsTurn(s) {
    const O = s.opp, me = pty(s, s.me), mine = oppShares(s).mine;
    activeParties(s).filter(p => p.id !== s.me && p.id !== s.partyId && !(s.coalition || []).includes(p.id) && p.id !== O.ally).forEach((P, n) => {
      const r = sideRand(s, 1700 + n), close = similarity(P.ideo, me.ideo);
      if (close > 0.15 && r < 0.3) { const shared = GROUPS.filter(g => similarity(g.ideo, P.ideo) > 0.15 && (mine[g.id] || 0) > 0.08).sort((a, b) => (mine[b.id] || 0) - (mine[a.id] || 0)).slice(0, 2);
        if (!shared.length) return; shared.forEach(g => { O.gm[g.id] = (O.gm[g.id] || 0) - 0.05; }); O.mom[P.id] = (O.mom[P.id] || 0) + 0.02;
        oppLog(s, 'bad', `${P.name} vous dispute ${shared.map(g => 'les ' + GRP[g.id].name.toLowerCase()).join(' et ')} : « ${oppLine(s) < 0.4 ? 'une opposition complaisante, qui vote avec le pouvoir' : 'une opposition de posture, sans solutions'} ».`); }
      else if (r < 0.55) { O.mom[P.id] = (O.mom[P.id] || 0) + 0.015; GROUPS.filter(g => similarity(g.ideo, P.ideo) > 0.2).forEach(g => { s.moodTemp[g.id] = (s.moodTemp[g.id] || 0) - 0.003; }); }
    });
  }
  // le gouvernement riposte
  function oppGovRiposte(s) {
    const O = s.opp, cred = oppProgCred(s);
    if ((O.prog || []).length >= 3 && cred < 0.6 && sideRand(s, 1800 + s.turn) < 0.5) { O.mom[s.me] = (O.mom[s.me] || 0) - 0.04; oppLog(s, 'bad', `Le gouvernement chiffre votre programme : « ${Math.round(oppProgCost(s))} milliards non financés, c’est la faillite assurée ». L’argument porte.`); }
    if (O.bigHit && O.bigHit.turn >= s.turn - 1 && s.aig) { s.aig.focus = attCat(O.bigHit.id); if (O.bigHit.turn === s.turn) oppLog(s, 'info', `Touché, le gouvernement réoriente son action : ses prochains textes porteront sur ${(MINISTRIES.find(m => m.id === s.aig.focus) || { name: 'ce sujet' }).name.toLowerCase()}.`); }
    if (oppLine(s) > 0.75 && sideRand(s, 1810 + s.turn) < 0.3) { ['classeMoyenne', 'retraites'].forEach(g => { O.gm[g] = (O.gm[g] || 0) - 0.04; }); oppLog(s, 'bad', 'Le gouvernement vous dépeint en opposition irresponsable : les modérés prennent peur.'); }
  }
  // les élections de mi-mandat : un test grandeur nature
  function oppMidterm(s, report) {
    const O = s.opp; if (s.turn !== s.termStart + 8 || O.midT === s.turn) return; O.midT = s.turn;
    const sh = oppShares(s), mine = sh.parties[s.me] || 0, last = (s.elections.filter(e => e.opp).slice(-1)[0] || {}).share ?? (O.h[0] || { me: mine }).me, d = mine - last;
    const ranked = Object.entries(sh.parties).sort((a, b) => b[1] - a[1]), first = ranked[0][0] === s.me;
    if (d > 0.01 || first) { O.cash += 5; O.base = clamp(O.base + 0.08, 0, 1); O.mom[s.me] = (O.mom[s.me] || 0) + 0.05; } else if (d < -0.01) { O.base = clamp(O.base - 0.1, 0, 1); O.mom[s.me] = (O.mom[s.me] || 0) - 0.04; }
    const t = `Élections locales de mi-mandat : vos listes font ${(mine * 100).toFixed(1).replace('.', ',')} %${first ? ', en tête de l’opposition' : ''} (${d >= 0 ? '+' : '−'}${Math.abs(d * 100).toFixed(1).replace('.', ',')} pt depuis l’élection). Le gouvernement est à ${(sh.gov * 100).toFixed(0)} %.`;
    oppLog(s, d > 0.01 || first ? 'good' : d < -0.01 ? 'bad' : 'info', t); report.oppMidterm = { mine, d, first, gov: sh.gov, ranked: ranked.map(([id, v]) => ({ id, name: pty(s, id).name, color: pty(s, id).color, v })) };
  }

  // --------------------------------------------------------------------------- points de bascule : des dynamiques qui s'emballent au-delà d'un seuil
  // tension 0 → 1 ; au-delà de 1 pendant deux trimestres, ça bascule ; ça ne se calme que sous 0,55 (effet de cliquet)
  const TIPS = [
    { id: 'spirale', name: 'Spirale prix-salaires', icon: 'pouvoir_achat', levers: ['salaire_minimum', 'tva', 'aides_entreprises'],
      what: 'Les prix montent, les salaires courent derrière, les entreprises remontent leurs prix : l’inflation s’auto-entretient et la banque centrale serre la vis.',
      parts: s => [['Inflation', (s.macro.infl - 0.03) / 0.025], ['Hausses de salaires', ((s.macro.wageG ?? 0.025) - 0.03) / 0.025], ['Chômage bas (pénuries de bras)', Math.max(0, 0.065 - unemp(s)) * 12], ['Salaire minimum relevé', 1.2 * Math.max(0, pe(s, 'salaire_minimum'))]],
      ind: { pouvoir_achat: -0.03, confiance: -0.015, competitivite: -0.015 }, infl: 0.012 },
    { id: 'bulle', name: 'Bulle immobilière', icon: 'logement', levers: ['urbanisme', 'logement_social', 'finance'],
      what: 'Les prix des logements décrochent des revenus. Quand la bulle crève, les prix chutent, les chantiers s’arrêtent et les banques encaissent les pertes.',
      parts: s => [['Prix des logements (hors inflation)', (housingReal(s) / 100 - 1.1) / 0.12], ['Crédit bon marché', Math.max(0, 0.03 - (s.macro.cb ?? 0.02)) * 15], ['Réglementation bancaire souple', -0.8 * pe(s, 'finance')], ['Construction insuffisante', -0.6 * pe(s, 'urbanisme')]],
      ind: { economie: -0.025, emploi: -0.012, finance: -0.04, confiance: -0.01 }, hp: -0.045 },
    { id: 'dette', name: 'Défiance des marchés', icon: 'dette', levers: ['dette', 'fonction_publique', 'tva'],
      what: 'Les investisseurs doutent de votre capacité à rembourser : les taux s’envolent, la charge de la dette explose, ce qui creuse encore le déficit.',
      parts: s => { const f = finances(s), r0 = (s.tip && s.tip._d0) ?? s.debt / s.gdp; return [['Dette en hausse depuis le début du mandat', (s.debt / s.gdp - r0) / 0.2], ['Niveau de la dette', Math.max(0, s.debt / s.gdp - 1.25) / 0.6], ['Déficit', Math.max(0, -f.balance / s.gdp - 0.055) / 0.03], ['Note des agences', Math.max(0, ((s.macro && s.macro.rating) || 0) - 3) * 0.3], ['Croissance faible', Math.max(0, 0.4 - s.ind.economie) * 2]]; },
      ind: { finance: -0.03, confiance: -0.02, economie: -0.01 }, rate: 0.01 },
    { id: 'banques', name: 'Panique bancaire', icon: 'finance', levers: ['finance'],
      what: 'Les déposants retirent leur argent, les banques ne se prêtent plus : le crédit se tarit et l’État doit renflouer.',
      parts: s => [['Solidité des banques', (0.42 - s.ind.finance) / 0.12], ['Krach immobilier en cours', s.tip && s.tip.bulle && s.tip.bulle.on ? 0.45 : 0], ['Défiance des marchés', s.tip && s.tip.dette && s.tip.dette.on ? 0.35 : 0]],
      ind: { economie: -0.03, entreprises: -0.04, confiance: -0.02 }, rescue: 0.02 },
    { id: 'deserts', name: 'Déserts médicaux', icon: 'hopital', levers: ['hopital', 'prevention'],
      what: 'Les médecins partent des zones sous-dotées, ceux qui restent s’épuisent et partent à leur tour : des territoires entiers se vident de soignants.',
      parts: s => [['Délais pour voir un médecin', (rdvDelay(s) - 38) / 22], ['État de l’hôpital', (1 - (s.svc ? s.svc.hopital : 1)) * 3], ['Médecins partis ou arrivés', s.tal ? -4 * (s.tal.st.medecins / s.tal.st0.medecins - 1) : 0]],
      ind: { sante: -0.03, cohesion: -0.01 }, grp: { ruraux: -0.03, retraites: -0.02 } }
  ];
  const TIPM = Object.fromEntries(TIPS.map(t => [t.id, t]));
  function tipStress(s, T) { const parts = T.parts(s).filter(p => Math.abs(p[1]) > 0.01).map(([label, value]) => ({ label, value })); return { parts, v: clamp(parts.reduce((a, p) => a + p.value, 0), 0, 1.5) }; }
  function tipsTurn(s, report) {
    s.tip = s.tip || {}; if (s.tip._d0 == null) s.tip._d0 = s.debt / s.gdp;
    const ev = (title, text, good) => { if (s.forecast) return; log(s, good ? 'bonus' : 'crise', `${title}. ${text}`); (report.events = report.events || []).push({ kind: good ? 'trade_end' : 'world', title, text, cost: 0, good }); };
    TIPS.forEach(T => {
      const x = s.tip[T.id] || (s.tip[T.id] = { over: 0, on: false, h: [] }), st = tipStress(s, T).v;
      x.h.push(Math.round(st * 100) / 100); if (x.h.length > 24) x.h.shift();
      if (!x.on) {
        x.over = st >= 1 ? x.over + 1 : 0;
        if (st >= 0.7 && !x.warned) { x.warned = s.turn; if (!s.forecast) log(s, 'info', `Signal d’alerte : ${T.name.toLowerCase()} (tension ${Math.round(st * 100)} %).`); }
        if (st < 0.5) x.warned = 0;
        if (x.over >= 2) { x.on = true; x.since = s.turn; x.over = 0;
          if (T.rescue) s.debt += T.rescue * s.gdp;
          ev(`Point de bascule : ${T.name.toLowerCase()}`, T.what); }
      } else {
        // l'emballement : effets qui se nourrissent
        if (T.hp && s.macro.hp) s.macro.hp *= 1 + T.hp;
        if (T.rate) s.ratePremiums.push({ value: T.rate, turns: 1 });
        if (st < 0.55 && s.turn - x.since >= 3) { x.on = false; x.end = s.turn; ev(`Fin de l’emballement : ${T.name.toLowerCase()}`, 'La tension est retombée : la situation se stabilise.', true); }
      }
    });
  }
  function tipLive(s) { return TIPS.filter(T => s.tip && s.tip[T.id] && s.tip[T.id].on); }
  function tipIndParts(s, parts) { tipLive(s).forEach(T => Object.entries(T.ind || {}).forEach(([k, v]) => { if (parts[k]) parts[k].push({ kind: 'trend', label: 'Emballement : ' + T.name.toLowerCase(), value: v }); })); }
  function tipMood(s, parts) { tipLive(s).forEach(T => Object.entries(T.grp || {}).forEach(([k, v]) => { if (parts[k]) parts[k].push({ kind: 'trend', label: 'Emballement : ' + T.name.toLowerCase(), value: v }); })); }
  function tipInfl(s) { return tipLive(s).reduce((a, T) => a + (T.infl || 0), 0); }
  function tipsStats(s) { return TIPS.map(T => { const x = (s.tip || {})[T.id] || { h: [] }, S_ = tipStress(s, T); return { id: T.id, name: T.name, icon: T.icon, what: T.what, levers: T.levers, stress: S_.v, parts: S_.parts, on: !!x.on, since: x.since, over: x.over || 0, h: x.h || [], ind: T.ind }; }); }

  // --------------------------------------------------------------------------- la toile des causes : tout le pays en un réseau
  // nœuds : mesures, dossiers, chiffres, situations, groupes ; liens : sens (w) et effet actuel (v), montée en charge des lois (ramp)
  function web(s) {
    const ip = indicatorParts(s), mp = moodParts(s), pl = poll(s), nodes = [], edges = [], N = {};
    const add = n => { N[n.key] = n; nodes.push(n); return n; };
    const edge = (a, b, w, v, extra) => { if (!N[a] || !N[b] || Math.abs(w) < 1e-6) return; edges.push({ a, b, w, v: v ?? 0, ...(extra || {}) }); };
    POLICIES.forEach(p => {
      const d = s.pol[p.id] - p.start, de = s.eff[p.id] - p.start, ramp = Math.abs(d) > 0.02 ? clamp(de / d, 0, 1) : 1;
      add({ key: 'pol:' + p.id, type: 'pol', id: p.id, cat: p.cat, name: p.name, lvl: s.pol[p.id], ramp, moving: Math.abs(d) > 0.02 && ramp < 0.97, queued: s.bills.some(b => b.id === p.id) });
    });
    Object.entries(DOSSIERS).forEach(([id, D_]) => add({ key: 'dos:' + id, type: 'dos', id, cat: D_.cat, name: D_.name, ramp: 1 }));
    INDICATORS.forEach(i => add({ key: 'ind:' + i.id, type: 'ind', id: i.id, name: i.name, value: s.ind[i.id], start: (s.indStart || {})[i.id] ?? s.ind[i.id] }));
    SITUATIONS.forEach(x => { const on = s.situations[x.id] !== undefined, m = String(x.on || '').match(/s\.ind\.(\w+)/); add({ key: 'sit:' + x.id, type: 'sit', id: x.id, name: x.name, bad: !!x.bad, active: on, watch: x.watch ? x.watch.key : m ? m[1] : null }); });
    GROUPS.forEach(g => add({ key: 'grp:' + g.id, type: 'grp', id: g.id, name: g.name, vote: pl.byGroup[g.id], size: pl.size ? pl.size[g.id] : 0.1, mood: s.mood[g.id] }));
    POLICIES.forEach(p => {
      const n = N['pol:' + p.id];
      Object.entries(p.fx).forEach(([k, w]) => edge(n.key, 'ind:' + k, w, w * (s.eff[p.id] - p.start), { ramp: n.ramp }));
      Object.entries(p.grp).forEach(([k, w]) => edge(n.key, 'grp:' + k, w, w * (s.pol[p.id] - p.start), { ramp: 1 }));
    });
    Object.entries(DOSSIERS).forEach(([id, D_]) => {
      const done = new Set();
      Object.entries(ip).forEach(([k, arr]) => { const v = arr.filter(p => p.kind === 'dos' && p.id === id).reduce((a, p) => a + p.value, 0); if (Math.abs(v) > 1e-5) { edge('dos:' + id, 'ind:' + k, v, v); done.add('ind:' + k); } });
      Object.entries(mp).forEach(([k, arr]) => { const v = arr.filter(p => p.kind === 'dos' && p.id === id).reduce((a, p) => a + p.value, 0); if (Math.abs(v) > 1e-5) { edge('dos:' + id, 'grp:' + k, v, v); done.add('grp:' + k); } });
      (D_.links || []).forEach(([k, w]) => { if (!done.has(k)) edge('dos:' + id, k, w, 0); });
    });
    LINKS.forEach(l => edge('ind:' + l.from, 'ind:' + l.to, l.w, l.w * (s.ind[l.from] - 0.5)));
    GROUPS.forEach(g => Object.entries(g.w).forEach(([k, w]) => edge('ind:' + k, 'grp:' + g.id, w, w * (s.ind[k] - 0.5) * IND_SENS)));
    SITUATIONS.forEach(x => {
      const n = N['sit:' + x.id];
      if (n.watch && N['ind:' + n.watch]) edge('ind:' + n.watch, n.key, x.bad ? -0.05 : 0.05, n.active ? (x.bad ? -0.05 : 0.05) : 0, { trigger: true });
      Object.entries(x.fx || {}).forEach(([k, v]) => edge(n.key, 'ind:' + k, v, n.active ? v : 0));
      Object.entries(x.grp || {}).forEach(([k, v]) => edge(n.key, 'grp:' + k, v, n.active ? v : 0));
    });
    // importance : la somme des liens, pour la taille des nœuds
    edges.forEach(e => { const w = Math.abs(e.w); N[e.a].imp = (N[e.a].imp || 0) + w; N[e.b].imp = (N[e.b].imp || 0) + w; });
    return { nodes, edges };
  }

  // --------------------------------------------------------------------------- démographie
  function oldShare(s) { return s.demo.ages[3] + s.demo.ages[4]; }
  function dependency(s) { const a = s.demo.ages; return (a[3] + a[4]) / (a[1] + a[2]); }
  // la fécondité part du niveau réel du pays et répond fortement à la politique familiale, au logement et au pouvoir d'achat
  function fertility(s) { const n0 = (s.indStart && s.indStart.natalite != null) ? s.indStart.natalite : s.ind.natalite; return Math.max(0.8, real('fert') + 2.6 * (s.ind.natalite - n0)) + (s.demo && s.demo.stock ? 2 * (s.demo.stock.hum * 1.5 + s.demo.stock.unsk) / s.demo.pop : 0); }
  function grossImmigration(s) { const f = migrationFlows(s); return f.qual + f.unsk + f.hum; }
  // flux annuels par filière (millions) : le contrôle fixe le volume, la sélection le profil, l'asile la part humanitaire
  function migrationFlows(s) {
    const sel = s.pol.immig_selection ?? 0.3, asy = s.pol.asile ?? 0.5;
    const vol = Math.max(0.02, 0.08 + 0.4 * Math.pow(1 - s.pol.immigration, 1.2) + 0.15 * (s.ind.economie - 0.5)) * (1 - 0.15 * sel);
    let q = 0.2 + 0.45 * sel, u = 0.35 - 0.15 * sel, h = Math.max(0.1, 1 - q - u);
    const t = q + u + h; q /= t; u /= t; h /= t;
    const redirect = (1 + (s.nbMigr || 0)) * (1 - 0.3 * ((s.eff && s.eff.aide_developpement !== undefined ? s.eff.aide_developpement : 0.3) - 0.3));
    const hum = (vol * h + 0.08 * asy * (1.2 - 0.4 * s.pol.immigration)) * (s.euLaws && s.euLaws.repartition_asile ? 0.9 : 1);
    return { qual: vol * q * redirect, unsk: vol * u * redirect + 0.02 * ((s.levEff && s.levEff.metiers_tension) || 0), hum: hum * redirect };
  }
  // origine de chaque filière
  function originMix(s, ch) {
    const relU = s.rel ? s.rel.union : 0.6, relS = s.rel ? s.rel.sud : 0.6;
    const m = ch === 'qual' ? { proche: 0.45 + 0.3 * (relU - 0.6), sud: 0.35 + 0.2 * (relS - 0.6), loin: 0.2 }
      : ch === 'unsk' ? { proche: 0.2 + 0.2 * (relU - 0.6), sud: 0.55 + 0.2 * (relS - 0.6), loin: 0.25 }
      : { proche: 0.05, sud: 0.35, loin: 0.6 };
    const t = m.proche + m.sud + m.loin;
    return { proche: m.proche / t, sud: m.sud / t, loin: m.loin / t };
  }
  const CH_SPEED = { qual: 1.6, unsk: 1.0, hum: 0.7 };
  const origSpeed = id => 1.3 - 0.6 * ORIG[id].dist;
  function weightedPressure(s) { const o = s.demo.orig; return ORIGINS.reduce((a, x) => a + o[x.id] * (0.4 + 0.8 * x.dist), 0) / s.demo.pop; }
  function migrationStocksInit(s) {
    const f = migrationFlows(s), R = integrationRate(s);
    const d = s.demo;
    d.stock = {}; d.orig = { proche: 0, sud: 0, loin: 0 }; d.intg = { qual: 0, unsk: 0, hum: 0 };
    CHANNELS.forEach(c => {
      const mix = originMix(s, c.id);
      const speed = ORIGINS.reduce((a, o) => a + mix[o.id] * origSpeed(o.id), 0);
      d.stock[c.id] = f[c.id] / Math.min(0.9, R * CH_SPEED[c.id] * speed);
      ORIGINS.forEach(o => { d.orig[o.id] += d.stock[c.id] * mix[o.id]; });
    });
    d.newcomers = d.stock.qual + d.stock.unsk + d.stock.hum;
    d.mig0 = { ...d.stock, wp: weightedPressure(s) };
  }
  function addMigrants(s, origin, channel, n) {
    const d = s.demo;
    d.stock[channel] += n; d.orig[origin] += n; d.newcomers += n; d.pop += n;
    const a = d.ages.map(x => x * (d.pop - n)); a[1] += n; d.ages = a.map(x => x / d.pop);
  }
  function emigration(s) { return Math.max(0.05, 0.15 + 0.15 * (0.5 - s.ind.economie) + 0.1 * (0.45 - s.ind.confiance)); }
  function netMigration(s) { return grossImmigration(s) - emigration(s); }
  function integrationRate(s) { return clamp(0.06 + 0.25 * s.eff.integration + 0.12 * (s.ind.emploi - 0.5) + 0.08 * (s.ind.education - 0.5) + 0.05 * (s.ind.cohesion - 0.5), 0.02, 0.45); }
  function migrantPressure(s) { return s.demo.newcomers / s.demo.pop; }
  // population en âge de travailler : 20-59 ans, plus les 60-79 ans qui travaillent encore selon l'âge de départ
  function workingAge(s) { const d = s.demo; if (!d) return 1; const a = d.ages; const ret = s.levEff && s.levEff.age !== undefined ? s.levEff.age : LEV.age.start; return d.pop * (a[1] + a[2] + a[3] * clamp((ret - 60) / 45, 0, 0.35)); }
  // la croissance réelle, moteur par moteur (par an) : l'économie, la population active, la productivité, et l'élan d'un miracle économique
  function growthEngine(s, step) {
    const M_ = s.macro, st = s.indStart || {}, lf = laborFactor(s);
    M_.lfH = M_.lfH || []; if (step) { M_.lfH.push(lf); if (M_.lfH.length > 5) M_.lfH.shift(); }
    const lfG = M_.lfH.length >= 2 ? (lf / M_.lfH[0] - 1) * 4 / (M_.lfH.length - (step ? 1 : 0) || 1) : 0;
    let prodAI = 0; try { if (s.ai && s.ai.x0) prodAI = aiTier(s).prod - s.ai.x0.prod; } catch (e) { prodAI = 0; }
    const parts = [
      { id: 'eco', label: 'Santé de l’économie (demande, investissement, confiance)', value: (s.ind.economie - 0.425) * 0.12 },
      { id: 'pop', label: 'Population active (naissances, immigration, âge de départ)', value: 0.8 * Math.max(0, lfG + 0.004) + 0.4 * Math.min(0, lfG + 0.008) },
      { id: 'prod', label: 'Productivité (IA, innovation, technologie)', value: Math.min(0.035, 0.6 * prodAI + 0.03 * ((s.ind.innovation ?? 0.5) - (st.innovation ?? s.ind.innovation ?? 0.5)) + 0.02 * ((s.ind.tech ?? 0.5) - (st.tech ?? s.ind.tech ?? 0.5))) },
      { id: 'boom', label: 'Élan d’un miracle économique (investisseurs et talents affluent)', value: M_.boom || 0 }
    ];
    // plus l'économie s'est déjà enrichie, plus il est dur de croître vite
    { const real = s.gdp / (s.pLvl || 1) / (s.gdp0 || s.gdp); if (real > 1.05) parts.push({ id: 'conv', label: 'Rendements décroissants (une économie déjà riche croît moins vite)', value: -0.016 * Math.log(real) }); }
    const total = parts.reduce((a, p) => a + p.value, 0);
    // l'élan s'auto-entretient quand la croissance réelle reste forte, retombe sinon
    if (step) { const g = M_.growth || 0; M_.boom = g > 0.035 ? clamp((M_.boom || 0) + 0.0025, 0, 0.03) : (M_.boom || 0) * 0.85; }
    return { parts, total };
  }
  function laborFactor(s) { return s.demo && s.demo.wa0 ? workingAge(s) / s.demo.wa0 : 1; }
  function demographyYear(s, report) {
    const d = s.demo;
    const n = d.ages.map(a => a * d.pop);
    const mort = [0.0004, 0.0008, 0.0035, 0.015, 0.085].map(m => m * (1.3 - 0.6 * s.ind.sante));
    const births = (n[1] / 2) * fertility(s) / 20;
    const deaths = n.reduce((a, x, i) => a + x * mort[i], 0);
    const next = n.map((x, i) => x * (1 - mort[i]));
    const moved = next.map(x => x / 20);
    for (let i = 4; i >= 0; i--) { if (i < 4) { next[i] -= moved[i]; next[i + 1] += moved[i]; } }
    next[0] += births;
    next[1] += netMigration(s);
    const f = migrationFlows(s), R = integrationRate(s);
    const gross = f.qual + f.unsk + f.hum;
    // intégration par filière (vitesse moyenne selon les origines du stock)
    const origAvg = ORIGINS.reduce((a, o) => a + (d.orig[o.id] / Math.max(1e-6, d.newcomers)) * origSpeed(o.id), 0);
    let integTot = 0;
    CHANNELS.forEach(c => {
      const done = d.stock[c.id] * Math.min(0.9, R * CH_SPEED[c.id] * origAvg);
      d.stock[c.id] = Math.max(0, d.stock[c.id] - done + f[c.id]);
      d.intg[c.id] += done; integTot += done;
    });
    // origines : chaque stock s'intègre à son rythme, les flux arrivent selon la filière
    const chAvg = CHANNELS.reduce((a, c) => a + (d.stock[c.id] / Math.max(1e-6, d.newcomers)) * CH_SPEED[c.id], 0);
    ORIGINS.forEach(o => {
      const inflow = CHANNELS.reduce((a, c) => a + f[c.id] * originMix(s, c.id)[o.id], 0);
      d.orig[o.id] = Math.max(0, d.orig[o.id] * (1 - Math.min(0.9, R * origSpeed(o.id) * chAvg)) + inflow);
    });
    // on garde les deux décompositions cohérentes
    const tot = d.stock.qual + d.stock.unsk + d.stock.hum, to = d.orig.proche + d.orig.sud + d.orig.loin;
    if (to > 0) ORIGINS.forEach(o => { d.orig[o.id] *= tot / to; });
    d.newcomers = tot;
    d.integrated = (d.integrated || 0) + integTot;
    const pop = next.reduce((a, b) => a + b, 0);
    d.pop = pop; d.ages = next.map(x => x / pop);
    d.history.push({ turn: s.turn, deaths: round(deaths, 3), pop: round(pop, 2), old: round(oldShare(s), 4), tfr: round(fertility(s), 2), births: round(births, 3), mig: round(netMigration(s), 3), gross: round(gross, 3), newcomers: round(d.newcomers, 3), press: round(migrantPressure(s), 4), wp: round(weightedPressure(s), 4), stock: { qual: round(d.stock.qual, 3), unsk: round(d.stock.unsk, 3), hum: round(d.stock.hum, 3) }, orig: { proche: round(d.orig.proche, 3), sud: round(d.orig.sud, 3), loin: round(d.orig.loin, 3) } });
    if (report) report.demo = d.history[d.history.length - 1];
  }

  // --------------------------------------------------------------------------- référendum
  function referendumCost(s) { return (s.pol.participation >= 0.5 || hasTrait(s, 'citizen')) ? 5 : 8; }
  function referendumForecast(s, pid, to) {
    const p = POL[pid];
    const from = s.pol[pid];
    const V = voters(s.seed).list, E = effGroups(s);
    const aff = partyAffinity(s), thr = threshold(s), glob = 0.3 * (s.ind.confiance - (s.indStart ? s.indStart.confiance : 0.45) - 0.05) + 0.027;
    let yes = 0, tot = 0;
    const RB = regionalBias(s);
    for (let i = 0; i < V.length; i++) {
      const gs = E[i];
      let x = 0, sc = 0;
      for (const g of gs) { x += (p.grp[g] || 0); sc += s.mood[g] + aff[g]; }
      x = x / gs.length * (to - from) * 3;
      sc = sc / gs.length + V[i].bias + glob - thr + (RB[REGIONS[V[i].region].id] || 0);
      const py = sigmoid((x + 0.3 * sc) / 0.06);
      const t = 0.45 + 0.4 * Math.min(1, Math.abs(x) * 4 + Math.abs(sc));
      yes += py * t; tot += t;
    }
    return { yes: yes / tot, turnout: tot / V.length };
  }
  function callReferendum(s, pid, to) {
    if (s.referendum) return { ok: false, error: 'Un référendum est déjà prévu.' };
    if (s.lastReferendum !== undefined && s.turn - s.lastReferendum < 4) return { ok: false, error: 'Un seul référendum par an.' };
    if (s.bills.some(b => b.id === pid)) return { ok: false, error: 'Un projet de loi sur ce sujet est déjà à l’ordre du jour.' };
    to = clamp(Math.round(to * 10) / 10, 0, 1);
    if (Math.abs(to - s.pol[pid]) < 1e-9) return { ok: false, error: 'Aucun changement.' };
    const cost = referendumCost(s);
    if (s.capital < cost) return { ok: false, error: `Capital politique insuffisant (${cost} requis).` };
    s.capital -= cost;
    s.referendum = { pid, from: s.pol[pid], to, cost };
    s.lastReferendum = s.turn;
    log(s, 'election', `Vous annoncez un référendum : ${POL[pid].name} (${Math.round(s.pol[pid] * 100)} → ${Math.round(to * 100)} %).`);
    return { ok: true };
  }
  function cancelReferendum(s) {
    if (!s.referendum) return false;
    s.capital += s.referendum.cost; s.referendum = null; s.lastReferendum = undefined;
    return true;
  }
  function resolveReferendum(s) {
    const r = s.referendum;
    const f = referendumForecast(s, r.pid, r.to);
    const yes = clamp(f.yes + gauss(s) * 0.03, 0.02, 0.98);
    const won = yes > 0.5;
    const p = POL[r.pid];
    if (won) {
      s.pol[r.pid] = r.to;
      s.ind.confiance = clamp(s.ind.confiance + 0.03, 0, 1);
      s.capital = clamp(s.capital + 5, 0, CAP_MAX);
      GROUPS.forEach(g => { s.moodTemp[g.id] = (s.moodTemp[g.id] || 0) + 0.02; });
      s.stats.billsPassed++;
      unlock(s, 'referendum');
      log(s, 'vote-ok', `Référendum : le oui l’emporte avec ${(yes * 100).toFixed(1)} % (${p.name}).`);
    } else {
      s.loyalty = clamp(s.loyalty - 0.06, 0, 1);
      s.ind.confiance = clamp(s.ind.confiance - 0.02, 0, 1);
      GROUPS.forEach(g => { s.moodTemp[g.id] = (s.moodTemp[g.id] || 0) - 0.03; });
      if (s.rival) s.rival.infl = clamp(s.rival.infl + 0.1, 0, 1);
      log(s, 'vote-ko', `Référendum : le non l’emporte avec ${((1 - yes) * 100).toFixed(1)} %. Un désaveu personnel (${p.name}).`);
    }
    s.referendum = null;
    return { pid: r.pid, name: p.name, from: r.from, to: r.to, yes, won, turnout: f.turnout };
  }

  // --------------------------------------------------------------------------- fins de mandat
  function canDissolve(s) { return !s.gameOver && !s.snap && s.turn - s.termStart >= 4 && turnsLeft(s) > 2; }
  function dissolve(s) {
    if (!canDissolve(s)) return { ok: false, error: 'Dissolution impossible maintenant (au moins un an après une élection, hors campagne).' };
    if (s.capital < 6) return { ok: false, error: 'Capital politique insuffisant (6 requis).' };
    s.capital -= 6; s.snap = true; s.electionTurn = s.turn + 1;
    log(s, 'election', 'Vous dissolvez l’Assemblée : des élections anticipées auront lieu à la fin du trimestre.');
    return { ok: true };
  }
  function resign(s) {
    if (s.gameOver) return { ok: false };
    const shown = s.pollShown ?? s.poll;
    s.newAch = [];
    if (shown > 0.5) unlock(s, 'sortie');
    s.gameOver = { reason: 'demission', share: shown, turn: s.turn, leader: s.leader };
    log(s, 'election', `${s.leader === 'Vous' ? 'Vous annoncez' : s.leader + ' annonce'} votre démission. Une page se tourne.`);
    return { ok: true, achievements: s.newAch };
  }
  function successors(s) {
    const list = Object.entries(s.cabinet).filter(([, m]) => !m.party).map(([cat, m]) => ({ id: 'min:' + cat, name: m.name, comp: m.comp, loyalty: m.loyalty, kind: 'Ministre : ' + MINISTRIES.find(x => x.id === cat).name }));
    if (s.rival && !s.rival.inCabinet) list.push({ id: 'rival', name: s.rival.name, comp: 0.6, loyalty: 0.3, kind: 'Votre rival dans le parti' });
    return list;
  }
  function handOver(s, sid) {
    if (s.relayTerm === s.term) return { ok: false, error: 'Un seul passage de relais par mandat.' };
    if (inCampaign(s)) return { ok: false, error: 'Trop tard : la campagne a commencé.' };
    const c = successors(s).find(x => x.id === sid);
    if (!c) return { ok: false, error: 'Successeur introuvable.' };
    const prev = s.leader;
    s.leader = c.name; s.leaderSince = s.turn; s.relayTerm = s.term;
    (s.leaders = s.leaders || [{ name: 'Vous', from: 0 }]).push({ name: c.name, from: s.turn });
    GROUPS.forEach(g => { s.moodTemp[g.id] = (s.moodTemp[g.id] || 0) + 0.04; });
    s.loyalty = clamp(s.loyalty + 0.1, 0, 1);
    if (sid === 'rival') { s.rival = { name: genPerson(s).name, infl: 0.1, inCabinet: false }; }
    else {
      const cat = sid.split(':')[1];
      const k = Math.floor(rand(s) * s.candidates.length);
      const neu = s.candidates.splice(k, 1)[0]; neu.since = s.turn; s.cabinet[cat] = neu;
      if (s.rival) s.rival.infl = clamp(s.rival.infl + 0.05, 0, 1);
    }
    log(s, 'election', `${prev === 'Vous' ? 'Vous passez' : prev + ' passe'} le relais : ${c.name} prend la tête du gouvernement.`);
    s.mood = moods(s).m; s.poll = poll(s).value;
    return { ok: true };
  }

  // --------------------------------------------------------------------------- macroéconomie
  function ratingTarget(s) {
    const ratio = s.debt / s.gdp, def = -s.lastBalance / s.gdp, M_ = s.macro;
    const v = (ratio - 0.7) / 0.25 + Math.max(0, def - 0.03) * 30 - (s.ind.economie - (s.indStart ? s.indStart.economie : 0.5)) * 3 + (M_ ? Math.max(0, M_.infl - 0.05) * 20 : 0) - (s.ind.confiance - (s.indStart ? s.indStart.confiance : 0.45)) * 2;
    return clamp(Math.round(v - (s.euLaws && s.euLaws.regles_dette ? 0.5 : 0)), 0, 5);
  }
  function macroTurn(s, report) {
    const M_ = s.macro;
    const r = rand(s);
    if (r < 0.035) { M_.cycle -= 0.4; report.shock = 'recession'; log(s, 'crise', 'Récession mondiale : les commandes s’effondrent partout, vos exportations aussi.'); }
    else if (r < 0.06) { M_.cycle += 0.25; report.shock = 'boom'; log(s, 'bonus', 'Reprise mondiale : la demande étrangère repart en flèche.'); }
    else if (r < 0.085) { M_.energy = 0.025 * gasMult(s); M_.energyTurns = 6; report.shock = 'energie'; log(s, 'crise', 'Choc énergétique : le prix du gaz et du pétrole s’envole.'); }
    M_.cycle = clamp(0.85 * M_.cycle + gauss(s) * 0.05, -1, 1);
    const fi = M_.pdef0 !== undefined ? -(s.lastPrimary ?? s.lastBalance) / s.gdp - M_.pdef0 : -s.lastBalance / s.gdp - M_.def0;
    // une économie plus forte durablement relève aussi sa capacité de production : seule l'accélération récente fait monter les prix
    M_.ecoTrend = (M_.ecoTrend ?? s.indStart.economie) + (s.ind.economie - (M_.ecoTrend ?? s.indStart.economie)) * 0.12;
    M_.gap = clamp(0.5 * M_.cycle + 3 * fi - 4 * (M_.cb - 0.02) + 0.8 * (s.ind.economie - M_.ecoTrend), -1, 1);
    wagesInit(s);
    const target = inflParts(s).reduce((a, p) => a + p.value, 0);
    M_.infl = clamp(M_.infl + 0.25 * (target - M_.infl), -0.01, 0.15);
    if (M_.energyTurns > 0 && --M_.energyTurns === 0) M_.energy = 0;
    wagesTurn(s, report);
    // le BTP embauche et s'équipe : un effort d'investissement durable finit par être absorbé
    { const base = capBase(s); M_.capAdj = (M_.capAdj || 0) + (clamp(investExtra(s) / base - 1, 0, 1.5) - (M_.capAdj || 0)) * 0.08;
      const use = investExtra(s) / investCapacity(s);
      if (use > 1 && !M_.satOn) { M_.satOn = true; log(s, 'crise', `Chantiers saturés : vos investissements demandent ${Math.round(use * 100)} % de ce que les entreprises et les ouvriers peuvent faire. Les prix des marchés flambent, une partie de l’argent est perdue et l’inflation monte.`); (report.events = report.events || []).push({ kind: 'saturation', title: 'Chantiers saturés', text: `Les investissements publics dépassent la capacité du bâtiment et des travaux publics (${Math.round(use * 100)} %). Former, faire venir des ouvriers, industrialiser ou étaler les projets permet d’en sortir.`, cost: 0 }); }
      else if (use < 0.95 && M_.satOn) { M_.satOn = false; log(s, 'info', 'Les chantiers ne sont plus saturés : les prix des marchés publics se normalisent.'); } }
    // la BCE fixe un seul taux pour toute la zone euro : votre inflation n'y pèse qu'à hauteur de votre poids économique
    let cbT;
    const E = s.eu;
    if (E) {
      const w = euBig().ez;
      E.oInfl = clamp(E.oInfl + 0.25 * (0.02 + 0.03 * M_.cycle + 0.8 * M_.energy - E.oInfl) + gauss(s) * 0.001, -0.01, 0.12);
      E.ezInfl = w * M_.infl + (1 - w) * E.oInfl;
      E.relPrice = clamp((E.relPrice || 0) * 0.98 + (M_.infl - E.ezInfl) / 4, -0.15, 0.15);
      cbT = Math.max(0, 0.02 + 1.5 * (E.ezInfl - 0.02) + 0.04 * (w * M_.gap + (1 - w) * 0.6 * M_.cycle));
    } else cbT = Math.max(0, 0.02 + 1.5 * (M_.infl - 0.02) + 0.04 * M_.gap);
    const cbOld = M_.cb;
    M_.cb = clamp(M_.cb + 0.3 * (cbT - M_.cb), 0, 0.12);
    const ezTxt = E ? ` (inflation de la zone euro : ${(E.ezInfl * 100).toFixed(1).replace('.', ',')} %)` : '';
    if (M_.cb - cbOld > 0.004) log(s, 'info', `La BCE relève son taux directeur à ${(M_.cb * 100).toFixed(1).replace('.', ',')} %${ezTxt}.`);
    else if (cbOld - M_.cb > 0.004) log(s, 'info', `La BCE baisse son taux directeur à ${(M_.cb * 100).toFixed(1).replace('.', ',')} %${ezTxt}.`);
    M_.effRate = M_.effRate + (marketRate(s) - M_.effRate) * clamp(0.25 / polVal('dette', s.eff.dette), 0.015, 0.4);
    housingTurn(s, report);
    eventsTurn(s, report);
    if (!s.forecast) memoWatch(s, report);
    if (M_.rating >= 4 && !s.dilemma && !s.emergency && !activeMeasures(s).some(m => m.id === 'bce') && rand(s) < (M_.rating === 5 ? 0.4 : 0.08)) { s.emergencyPending = true; report.auctionFail = true; log(s, 'crise', 'Adjudication ratée : les investisseurs boudent la dette du pays.'); }
  }
  const SS_LAW_ON = false;
  function ratingReview(s, report) {
    if (s.emergency) return;
    if (s.ratingLock && s.turn < s.ratingLock) return;
    if (activeMeasures(s).some(m => m.id === 'bce') && ratingTarget(s) > s.macro.rating) return;
    const M_ = s.macro, t = ratingTarget(s);
    if (t === M_.rating) return;
    const from = M_.rating;
    M_.rating += Math.sign(t - M_.rating);
    report.rating = { from, to: M_.rating };
    memoRating(s, report, from, M_.rating);
    const why = `dette à ${Math.round(s.debt / s.gdp * 100)} % du PIB, déficit à ${(-s.lastBalance / s.gdp * 100).toFixed(1).replace('.', ',')} %, croissance à ${((M_.growth || 0) * 100).toFixed(1).replace('.', ',')} %`;
    if (M_.rating > from) { s.ind.confiance = clamp(s.ind.confiance - 0.02, 0, 1); log(s, 'crise', `Les agences dégradent la note du pays : ${RATINGS[from]} → ${RATINGS[M_.rating]} (${why}).`); }
    else log(s, 'bonus', `Les agences relèvent la note du pays : ${RATINGS[from]} → ${RATINGS[M_.rating]} (${why}).`);
  }
  function pensionsMult(s) {
    let m = 1;
    if (s.lev) LEVERS.forEach(l => {
      if (l.opts) { const o = l.opts[s.lev[l.id]]; if (s.lev[l.id] && o && o.pensions) m *= 1 + o.pensions * s.levEff[l.id]; return; }
      if (l.pensions) m *= 1 + l.pensions * levD(s, l.id);
    });
    m *= 1 - (s.penEro || 0);
    return Math.max(0.5, m);
    return m;
  }

  // --------------------------------------------------------------------------- loi de finances
  function budgetSet(s, cat, delta) {
    if (!s.budgetLaw) return { ok: false };
    s.budgetLaw.draft[cat] = clamp(Math.round((s.budgetLaw.draft[cat] + delta) * 100) / 100, 0.8, 1.2);
    return { ok: true };
  }
  function budgetSupport(s, draft) {
    const avg = CATS.reduce((a, c) => a + draft[c], 0) / CATS.length;
    const res = { factions: [], yes: 0, sd: 0, prob: 0 };
    factions(s).forEach(f => {
      const ideo = pty(s, f.id).ideo;
      let base = f.role === 'gouvernement' ? 3.2 * s.loyalty - 0.6
        : f.role === 'coalition' ? -0.2 + 2.2 * (s.deal ? s.deal.satisfaction : 0.6) - (s.deal ? 12 * Math.max(0, 1 - draft[s.deal.ministry]) : 0)
        : -1.5 + (s.coalition.length ? 0 : 1.0 * Math.max(0, similarity(ideo, pty(s, s.partyId).ideo)));
      base += (avg - 1) * (-ideo.econ) * 8;
      const pr = sigmoid(base);
      res.factions.push({ ...f, p: pr });
      res.yes += f.seats * pr; res.sd += f.seats * pr * (1 - pr) * 18;
    });
    res.sd = Math.sqrt(Math.max(res.sd, 1));
    res.prob = normCdf((res.yes - (MAJORITY - 0.5)) / res.sd);
    return res;
  }
  function budgetPreview(s) {
    const draft = s.budgetLaw.draft, saved = s.catFactor;
    const b0 = finances(s).balance;
    s.catFactor = draft; const b1 = finances(s).balance; s.catFactor = saved;
    return { balanceNow: b0, balanceNew: b1, support: budgetSupport(s, draft) };
  }
  function budgetVote(s, mode) {
    const L = s.budgetLaw;
    if (!L) return { ok: false };
    const sup = budgetSupport(s, L.draft);
    let passed, yes = null;
    if (mode === 'force') {
      if (s.capital < forceCost(s)) return { ok: false, error: `Capital politique insuffisant (${forceCost(s)} requis).` };
      s.capital -= forceCost(s); passed = true;
      s.ind.confiance = clamp(s.ind.confiance - 0.03, 0, 1); s.loyalty = clamp(s.loyalty - 0.06, 0, 1); s.forcedRecently = 3; s.stats.forced++;
    } else {
      yes = Math.round(clamp(sup.yes + gauss(s) * sup.sd, 0, SEATS)); passed = yes >= MAJORITY;
    }
    if (passed) {
      if (s.deal) s.deal.satisfaction = clamp(s.deal.satisfaction - 1.2 * Math.max(0, 1 - L.draft[s.deal.ministry]) + 0.6 * Math.max(0, L.draft[s.deal.ministry] - 1), 0, 1);
      s.catFactor = { ...L.draft };
      Object.entries(L.req || {}).forEach(([cat, req]) => {
        const m = s.cabinet[cat]; if (!m) return;
        const gap = req - L.draft[cat];
        if (gap > 0.02) { m.loyalty = clamp(m.loyalty - gap * 2, 0, 1); if (gap >= 0.1) log(s, 'crise', `${m.name} (${MINISTRIES.find(x => x.id === cat).name}) dénonce publiquement un budget « insuffisant pour faire tourner le ministère ».`); }
        else m.loyalty = clamp(m.loyalty + 0.04, 0, 1);
      });
      const worst = CATS.filter(c => c !== 'fiscalite').map(c => ({ c, e: ministryEfficiency(s, c) })).sort((a, b) => a.e - b.e)[0];
      if (worst && worst.e < 0.5) { s.ind.confiance = clamp(s.ind.confiance - 0.01, 0, 1); log(s, 'crise', `Rapport de la Cour des comptes : le ministère ${MINISTRIES.find(x => x.id === worst.c).name.toLowerCase()} est épinglé, à peine ${Math.round(worst.e * 100)} % de l’argent y serait bien employé.`); }
      log(s, 'vote-ok', `Loi de finances ${L.year} adoptée${mode === 'force' ? ' sans vote' : ` par ${yes} voix`}.`);
    } else {
      s.capital = clamp(s.capital - 4, 0, CAP_MAX); s.loyalty = clamp(s.loyalty - 0.03, 0, 1); s.ind.confiance = clamp(s.ind.confiance - 0.02, 0, 1);
      log(s, 'vote-ko', `Loi de finances ${L.year} rejetée (${yes} voix) : le budget de l’an dernier est reconduit. Un camouflet.`);
    }
    s.budgetLaw = null;
    // la loi de financement de la Sécurité sociale est mise de côté pour l'instant
    if (s.ss0 && SS_LAW_ON) s.ssLaw = { year: L.year };
    s.mood = moods(s).m; s.poll = poll(s).value;
    return { ok: true, passed, yes, year: L.year };
  }

  // --------------------------------------------------------------------------- sous-curseurs
  // --------------------------------------------------------------------------- privatisations et nationalisations
  function salePrice(s) { return clamp(0.55 + 0.9 * s.ind.economie, 0.6, 1.3) * (s.gdp / GDP0); }
  function onceMoney(s, ch) { return ch.reduce((a, x) => a + (LEV[x.id].once ? -LEV[x.id].once * (x.to - x.from) * salePrice(s) : 0), 0); }

  // --------------------------------------------------------------------------- marché immobilier
  function housingReal(s) { return s.macro.hp / s.macro.cpi; }
  function levHousing(s, key) { return LEVERS.reduce((a, l) => a + (l.housing && l.housing[key] ? l.housing[key] * (s.levEff[l.id] - l.start) : 0), 0); }
  function crisisBuild(s) { return activeMeasures(s).reduce((a, m) => a + (m.build || 0) * m.fade, 0); }
  // chaque force qui pèse sur la demande et l'offre de logements, pour l'expliquer au joueur
  function levHousingParts(s, key) { return LEVERS.filter(l => l.housing && l.housing[key] && Math.abs(s.levEff[l.id] - l.start) > 1e-9).map(l => ({ label: l.name, value: l.housing[key] * (s.levEff[l.id] - l.start) })); }
  function housingDemandParts(s) {
    const M_ = s.macro, mort = M_.cb + 0.012;
    const migr = s.demo ? netMigration(s) / s.demo.pop : 0;
    const st = s.indStart || {};
    return [
      { label: 'Revenus et croissance', value: 0.9 * Math.tanh(1.6 * (s.ind.economie - (st.economie ?? 0.48))) },
      { label: 'Emploi', value: 1.0 * (s.ind.emploi - (st.emploi ?? 0.5)) },
      { label: 'Taux du crédit immobilier', value: -5 * (mort - (M_.mort0 ?? 0.032)) },
      { label: 'Arrivées de population', value: 15 * (migr - (M_.migr0 || 0)) },
      ...levHousingParts(s, 'demand'),
      { label: 'Prix déjà élevés : moins d’acheteurs', value: -0.9 * (housingReal(s) / 100 - 1) },
      { label: 'Crise du crédit après le krach', value: M_.crash > 0 ? -0.08 : 0 }
    ].filter(p => Math.abs(p.value) > 1e-4);
  }
  function housingDemand(s) { return 1 + housingDemandParts(s).reduce((a, p) => a + p.value, 0); }
  function housingBuildParts(s) {
    const M_ = s.macro, mort = M_.cb + 0.012;
    return [
      { label: 'Logement social', value: 0.6 * (s.eff.logement_social - POL.logement_social.start) },
      { label: 'Permis de construire', value: 0.6 * (s.eff.urbanisme - POL.urbanisme.start) },
      { label: 'Prix de vente (construire rapporte)', value: 0.6 * (housingReal(s) / 100 - 1) },
      { label: 'Taux du crédit', value: -3 * (mort - (M_.mort0 ?? 0.032)) },
      { label: 'Normes environnementales', value: -0.15 * (s.eff.normes_env - POL.normes_env.start) },
      ...levHousingParts(s, 'build'),
      { label: 'Mesures d’urgence', value: crisisBuild(s) }
    ].filter(p => Math.abs(p.value) > 1e-4);
  }
  function housingBuildTarget(s) { return 1 + housingBuildParts(s).reduce((a, p) => a + p.value, 0); }
  function housingTurn(s, report) {
    const M_ = s.macro;
    M_.cpi *= 1 + M_.infl / 4;
    const demand = housingDemand(s);
    M_.build += (housingBuildTarget(s) * 100 - M_.build) * 0.2;
    const supply = M_.build / 100 + levHousing(s, 'supply');
    M_.vol = clamp(0.5 + 0.5 * demand, 0.6, 1.3);
    const realG = 0.025 * (demand - supply) - 0.012 * (housingReal(s) / 100 - 1) + 0.25 * M_.hpMom;
    M_.hpMom = realG;
    M_.hp *= 1 + M_.infl / 4 + realG;
    if (M_.crash > 0) M_.crash--;
    const real = housingReal(s);
    if (real > 122 && M_.cb > (M_.cbPrev || 0.02) + 0.002 && rand(s) < 0.2) {
      M_.hp *= 0.84; M_.hpMom = -0.02; M_.cycle -= 0.25; M_.crash = 6;
      s.ind.economie = clamp(s.ind.economie - 0.04, 0.01, 0.99); s.ind.confiance = clamp(s.ind.confiance - 0.02, 0.01, 0.99);
      if (report) report.shock = 'immobilier';
      log(s, 'crise', 'Krach immobilier : la hausse des taux fait éclater la bulle. Les prix chutent, les chantiers s’arrêtent, les banques resserrent le crédit.');
    }
    M_.cbPrev = M_.cb;
    M_.ev = (M_.ev ?? EV0()) + (evTarget(s) - (M_.ev ?? EV0())) * 0.15;
    M_.ai = (M_.ai ?? 0.15) + (aiTarget(s) - (M_.ai ?? 0.15)) * 0.1;
  }
  function housingStats(s) {
    const M_ = s.macro, demand = housingDemand(s), supply = M_.build / 100 + levHousing(s, 'supply');
    // prix vers lequel le marché tend si rien ne change (demande freinée par les prix, retour à la normale)
    const d0 = demand + 0.9 * (housingReal(s) / 100 - 1);
    const eq = 100 * (1 + 0.025 * (d0 - supply) / (0.0225 + 0.012 + 0.015));
    return { priceReal: housingReal(s), eq, build: Math.round(M_.build / 100 * real('logements')) * 1000, mortgage: M_.cb + 0.012, demand, supply, crash: M_.crash, mom: M_.hpMom,
      demandParts: housingDemandParts(s), supplyParts: [{ label: 'Construction', value: M_.build / 100 - 1 }, ...levHousingParts(s, 'supply')], buildParts: housingBuildParts(s) };
  }

  // --------------------------------------------------------------------------- voitures électriques
  function batteryShare(s) { return clamp(0.25 + 0.09 * (s.levEff ? s.levEff.gigafactories : 1), 0, 0.95); }
  function evTargetParts(s) {
    const st = s.indStart || {};
    return [
      ...LEVERS.filter(l => l.ev && Math.abs(s.levEff[l.id] - l.start) > 1e-9).map(l => ({ label: l.name, value: l.ev * (s.levEff[l.id] - l.start) })),
      { label: 'Prix du carburant (taxe carbone)', value: 0.5 * (s.eff.taxe_carbone - POL.taxe_carbone.start) },
      { label: 'Normes d’émissions', value: 0.6 * (s.eff.normes_env - POL.normes_env.start) },
      { label: 'Prix de l’électricité', value: 0.3 * (s.ind.energie - (st.energie ?? 0.55)) },
      { label: 'Pouvoir d’achat (une électrique coûte cher)', value: 0.2 * (s.ind.pouvoir_achat - (st.pouvoir_achat ?? 0.45)) },
      { label: 'Tendance mondiale (batteries moins chères)', value: 0.004 * s.turn }
    ].filter(p => Math.abs(p.value) > 1e-4);
  }
  function evTarget(s) { return clamp(EV0() + evTargetParts(s).reduce((a, p) => a + p.value, 0), 0.02, 0.98); }

  // --------------------------------------------------------------------------- commerce extérieur
  // gaz (chauffage, industrie, centrales) et pétrole (voitures, camions) : ce que coûte la dépendance aux hydrocarbures
  function energyImports(s) {
    const sc = s.gdp / GDP0, M_ = s.macro || {};
    const surplus = s.nb ? elecFlows(s).surplus : s.eff.nucleaire + s.eff.renouvelables - 1;
    const price = 1 + 25 * (M_.energy || 0);
    let gasF = clamp(1 - 0.85 * surplus, 0.1, 2) * (projectDone(s, 'renovation') ? 0.85 : 1);
    // avec le parc électrique : le gaz des centrales suit leur production réelle, celui du chauffage la rénovation et la sobriété
    if (s.grid && s.grid.share0) { const G = gridState(s); if (s.grid.gas0 == null) s.grid.gas0 = Math.max(1, G.gen.gaz + 0.5 * (G.gen.coal || 0)); const heat = (projectDone(s, 'renovation') ? 0.85 : 1) * (1 - 0.12 * ((s.levEff && s.levEff.sobriete) || 0)) * (1 - 0.15 * pe(s, 'taxe_carbone')) * (1 - 0.2 * pe(s, 'normes_env')) * Math.max(0.6, 1 - 0.012 * s.turn / 4); gasF = clamp(0.65 * heat + 0.35 * (G.gen.gaz + 0.5 * (G.gen.coal || 0)) / s.grid.gas0, 0.1, 2); }
    const ev = M_.ev ?? EV0();
    const oilF = clamp((1 - 0.75 * (ev - EV0()) / 0.82) * (1 - 0.15 * pe(s, 'transports')) * (1 - 0.1 * pe(s, 'taxe_carbone')), 0.15, 1.5);
    const gas = 45 * gasF * price * sc, oil = 65 * oilF * price * sc * ((s.oil ?? 75) / 75);
    return { gas, oil, total: gas + oil, gasF, oilF, price };
  }
  function tradeParts(s) {
    const M_ = s.macro, st = s.indStart || {};
    const fossil = Math.max(0, 1 - s.eff.nucleaire - s.eff.renouvelables);
    const acc = (() => { const l = LEV.accords; const v = s.lev.accords, pr = s.levEff.accords; return v === 1 ? 0.04 * pr : v === 2 ? -0.05 * pr : 0; })();
    const cap = batteryShare(s), ev = M_.ev ?? EV0();
    return {
      demand: [
        { label: 'Demande intérieure (croissance)', value: 0.35 * clamp(s.ind.economie - (st.economie ?? 0.48), -0.3, 0.3) },
        { label: 'Consommation des ménages', value: 0.2 * clamp(s.ind.pouvoir_achat - (st.pouvoir_achat ?? 0.45), -0.3, 0.3) }
      ].filter(p => Math.abs(p.value) > 1e-4),
      leak: [
        { label: 'Gaz et pétrole importés', value: (energyImports(s).total / (s.gdp / GDP0) - (s.enImp0 ?? 110)) / (((CUR && CUR.imp) || 0.33) * GDP0) },
        { label: 'Voitures électriques importées', value: 0.25 * (ev * (1 - cap) - (M_.evImp0 ?? EV0() * 0.66)) },
        { label: 'Droits de douane', value: -0.5 * (s.eff.protectionnisme - POL.protectionnisme.start) },
        // les voitures pèsent environ 7 % des importations : on ne peut pas en économiser davantage
        { label: 'Voitures importées taxées', value: -0.05 * (Math.exp(-LEV.douane_ve.start / 40) - Math.exp(-s.levEff.douane_ve / 40)) },
        { label: 'Industrie nationale', value: -0.3 * (s.ind.industrie - (st.industrie ?? 0.4)) },
        { label: 'Filière automobile nationale', value: -0.2 * (s.ind.automobile - (st.automobile ?? 0.42)) },
        { label: 'Préférence nationale', value: -0.02 * s.levEff.made_in },
        { label: 'Accords de libre-échange', value: acc }
      ].filter(p => Math.abs(p.value) > 1e-4)
    };
  }
  function tradeStats(s) {
    const scale = s.gdp / GDP0, st = s.indStart || {};
    const tp = tradeParts(s);
    const xt = tradeExtras(s);
    const EXP = (CUR && CUR.exp) || 0.3, IMP = (CUR && CUR.imp) || 0.33;
    const exp = EXP * GDP0 * scale * (1 + 1.6 * (s.ind.exportations - (st.exportations ?? 0.47))) + (s.nb ? elecFlows(s).revenue : 0) + xt.expT;
    const imp = IMP * GDP0 * scale * (1 + [...tp.demand, ...tp.leak].reduce((a, p) => a + p.value, 0)) + xt.impT;
    return { exports: exp, imports: imp, balance: exp - imp, parts: tp, leak: tp.leak.reduce((a, p) => a + p.value, 0) };
  }
  // le commerce extérieur secteur par secteur : même total que le modèle agrégé, réparti selon la force de chaque filière
  const TRADE_SECT = [
    { id: 'aeronautique', name: 'Aéronautique et spatial', ind: 'aeronautique', e: 70, i: 25, k: 2 },
    { id: 'automobile', name: 'Automobile', ind: 'automobile', e: 55, i: 70, k: 2, leak: { 'Voitures électriques importées': 1, 'Filière automobile nationale': 1, 'Voitures importées taxées': 1 } },
    { id: 'agri', name: 'Agriculture et agroalimentaire', ind: 'agriculture', e: 75, i: 62, k: 1.8, leak: { 'Accords de libre-échange': 0.3 } },
    { id: 'pharma', name: 'Médicaments', ind: 'medicaments', e: 40, i: 35, k: 2 },
    { id: 'industrie', name: 'Luxe, chimie, machines et autres biens', ind: 'industrie', e: 265, i: 360, k: 1.5, leak: { 'Droits de douane': 1, 'Industrie nationale': 1, 'Préférence nationale': 1, 'Accords de libre-échange': 0.7 } },
    { id: 'energie', name: 'Énergie', ind: 'energie', e: 15, i: 110, k: 0.5, leak: { 'Gaz et pétrole importés': 1 }, note: 'Exportations : électricité et carburants raffinés. Importations : gaz et pétrole.' },
    { id: 'numerique', name: 'Numérique et services aux entreprises', ind: 'tech', e: 145, i: 120, k: 1.5 },
    { id: 'tourisme', name: 'Tourisme', ind: 'tourisme', e: 65, i: 48, k: 1.6, note: 'Exportations : ce que dépensent les touristes étrangers. Importations : les voyages des habitants à l’étranger.' },
    { id: 'finance', name: 'Banque et assurance', ind: 'finance', e: 50, i: 28, k: 1.2 }
  ];
  function tradeSectors(s) {
    const sc = s.gdp / GDP0, st = s.indStart || {}, t = tradeStats(s);
    const el = s.nb ? elecFlows(s).revenue : 0;
    const w = TRADE_SECT.map(x => Math.max(0.2, 1 + x.k * (s.ind[x.ind] - (st[x.ind] ?? IND[x.ind].start))) * x.e * ((CUR && CUR.trade && CUR.trade[x.id]) || 1));
    const IMP = (CUR && CUR.imp) || 0.33;
    const xt = tradeExtras(s);
    const W = w.reduce((a, b) => a + b, 0), base = t.exports - el - xt.expT;
    const D = t.parts.demand.reduce((a, p) => a + p.value, 0), big = IMP * GDP0 * sc;
    const rows = TRADE_SECT.map((x, k) => {
      const exp = base * w[k] / W + (x.id === 'energie' ? el : 0) + (xt.exp[x.id] || 0) - (xt.loss[x.id] || 0);
      const imp = x.i * IMP / 0.33 * sc * (1 + D) + big * t.parts.leak.reduce((a, p) => a + (x.leak && x.leak[p.label] ? x.leak[p.label] * p.value : 0), 0) + (xt.imp[x.id] || 0);
      return { id: x.id, name: x.name, ind: x.ind, note: x.note, exp, imp, bal: exp - imp, elec: x.id === 'energie' ? el : 0, taxed: (s.retal || []).filter(r => r.sector === x.id).map(r => r.power), deals: activeDeals(s).filter(d => DEAL[d.id].give.sector === x.id || DEAL[d.id].get.sector === x.id).map(d => d.id) };
    });
    // les postes d'importation non affectés (demande intérieure) restent proportionnels ; le reste de l'écart va à l'industrie
    const gap = t.imports - rows.reduce((a, r) => a + r.imp, 0);
    const ind = rows.find(r => r.id === 'industrie'); ind.imp += gap; ind.bal = ind.exp - ind.imp;
    return rows.map(r => ({ ...r, bal0: s.trade0 ? s.trade0[r.id] : null }));
  }

  // pourquoi le solde a bougé depuis le début du mandat : chaque cause en Md€ par an, à taille d'économie d'aujourd'hui
  const POW_AVEC = { atlantique: 'les États-Unis', orient: 'la Chine', sud: 'les pays émergents', union: 'l’Union' }, POW_DE = { atlantique: 'des États-Unis', orient: 'de la Chine', sud: 'des pays émergents', union: 'de l’Union' };
  function tradeDrivers(s) {
    const T0 = s.tradeT0, t = tradeStats(s), sc = s.gdp / GDP0, st = s.indStart || {};
    if (!T0) return null;
    const k = s.gdp / T0.gdp, start = (T0.x - T0.m) * k, now = t.balance;
    const EXP = (CUR && CUR.exp) || 0.3, IMP = (CUR && CUR.imp) || 0.33, big = IMP * GDP0 * sc, xt = tradeExtras(s);
    const rows = [];
    const add = (label, value, kind, act) => { if (Math.abs(value) >= 0.05) rows.push({ label, value, kind, act }); };
    add('Compétitivité de vos exportateurs', EXP * GDP0 * sc * 1.6 * (s.ind.exportations - (st.exportations ?? 0.47)), 'exp', { action: 'open-eco', id: 'ind:exportations' });
    const LEVER_OF = { 'Gaz et pétrole importés': { action: 'open-policy', id: 'renouvelables' }, 'Voitures électriques importées': { action: 'open-policy', id: 'protectionnisme' }, 'Droits de douane': { action: 'open-policy', id: 'protectionnisme' }, 'Industrie nationale': { action: 'open-sector', id: 'industrie' }, 'Filière automobile nationale': { action: 'open-sector', id: 'automobile' }, 'Préférence nationale': { action: 'open-policy', id: 'protectionnisme' }, 'Accords de libre-échange': { action: 'open-policy', id: 'protectionnisme' }, 'Demande intérieure (croissance)': null, 'Consommation des ménages': null };
    t.parts.demand.forEach(p => add((p.label === 'Consommation des ménages' ? (p.value > 0 ? 'Ménages plus aisés' : 'Ménages moins aisés') : (p.value > 0 ? 'Économie plus dynamique' : 'Économie au ralenti')) + (p.value > 0 ? ' : plus d’achats à l’étranger' : ' : moins d’achats à l’étranger'), -big * p.value, 'demand', LEVER_OF[p.label]));
    t.parts.leak.forEach(p => add(p.label, -big * p.value, 'imp', LEVER_OF[p.label]));
    activeDeals(s).forEach(d => { const D_ = DEAL[d.id]; add('Accord avec ' + POW_AVEC[D_.power] + ' : ventes', D_.get.exp * sc * d.ramp, 'deal', { action: 'open-policy', id: d.host }); add('Accord avec ' + POW_AVEC[D_.power] + ' : achats', -D_.give.imp * sc * d.ramp, 'deal', { action: 'open-policy', id: d.host }); });
    (s.retal || []).forEach(x => { const base = (TRADE_SECT.find(q => q.id === x.sector) || { e: 0 }).e * sc; add('Surtaxe ' + POW_DE[x.power] + ' sur votre ' + TS_NAME[x.sector], -base * powerShare(x.power) * x.level, 'retal', { action: 'open-policy', id: 'protectionnisme' }); });
    if (s.nb) add('Ventes d’électricité aux voisins', elecFlows(s).revenue - T0.elec * k, 'exp', { action: 'en-open', id: '' });
    Object.entries((s.pw && s.pw.app) || {}).forEach(([pid, x]) => { if (PW_ACT[pid] && x.tariff > 0.004) add(`Vos droits de douane sur ${POW_AVEC[pid].replace(/^(les|la|l’) ?/, '')} : moins d’achats chez eux`, 0.4 * x.tariff * (((CUR && CUR.imp) || 0.33) * GDP0 * sc) * PW_ACT[pid].imp, 'imp', { action: 'go-power', id: '' }); });
    const known = rows.reduce((a, r) => a + r.value, 0), rest = now - start - known;
    if (Math.abs(rest) >= 0.5) rows.push({ label: 'Prix mondiaux, demande étrangère et autres', value: rest, kind: 'world' });
    rows.sort((a, b) => b.value - a.value);
    return { start, now, rows, cover: t.exports / t.imports, cover0: T0.x / T0.m, gdpPct: now / s.gdp, gdpPct0: (T0.x - T0.m) / T0.gdp };
  }
  // ventes et achats par partenaire : le marché unique, les États-Unis, la Chine, les pays émergents
  const IMP_SHARE = { union: 0.58, atlantique: 0.07, orient: 0.1, sud: 0.25 }, EXP_SHARE = { union: 0.55, atlantique: 0.09, orient: 0.05, sud: 0.31 };
  function tradeByPartner(s) {
    const t = tradeStats(s), sc = s.gdp / GDP0, deals = activeDeals(s), IMP = (CUR && CUR.imp) || 0.33, big = IMP * GDP0 * sc;
    const loss = {}, gain = {}, dimp = {}; POWERS.forEach(P => { loss[P.id] = 0; gain[P.id] = 0; dimp[P.id] = 0; });
    (s.retal || []).forEach(x => { loss[x.power] += (TRADE_SECT.find(q => q.id === x.sector) || { e: 0 }).e * sc * powerShare(x.power) * x.level; });
    deals.forEach(d => { const D_ = DEAL[d.id]; gain[D_.power] += D_.get.exp * sc * d.ramp; dimp[D_.power] += D_.give.imp * sc * d.ramp; });
    const L = Object.values(loss).reduce((a, b) => a + b, 0), G = Object.values(gain).reduce((a, b) => a + b, 0);
    const W = POWERS.reduce((a, q) => a + powerShare(q.id), 0);
    // achats : l'énergie vient surtout des pays émergents et des États-Unis, les voitures électriques de Chine ; vos droits de douane détournent les achats
    const en = energyImports(s), ev = (s.macro && s.macro.ev) ?? EV0(), cn = (s.trends || []).find(x => x.id === 've_chine' && !x.done);
    const car = 45 * sc * ev * (cn ? trendMetric(s, 've_chine', s.turn - cn.at, trendFactor(s, 've_chine')) : 8) / 100 * 3;
    const tar = {}; Object.keys(PW_ACT).forEach(pid => { tar[pid] = s.pw && s.pw.app && s.pw.app[pid] ? 0.4 * s.pw.app[pid].tariff * big * PW_ACT[pid].imp : 0; });
    const EN = { sud: 0.6, atlantique: 0.25, union: 0.15, orient: 0 };
    const D = Object.values(dimp).reduce((a, b) => a + b, 0), Tt = Object.values(tar).reduce((a, b) => a + b, 0);
    const rest = t.imports - en.total - car - D + Tt;
    return POWERS.map(P => ({ id: P.id, name: P.name,
      x: (t.exports + L - G) * EXP_SHARE[P.id] + gain[P.id] - loss[P.id],
      m: Math.max(0, rest * IMP_SHARE[P.id] + en.total * EN[P.id] + (P.id === 'orient' ? car : 0) + dimp[P.id] - (tar[P.id] || 0)),
      parts: { energie: en.total * EN[P.id], voitures: P.id === 'orient' ? car : 0, surtaxes: -loss[P.id], accords: gain[P.id], vosDroits: -(tar[P.id] || 0) } }));
  }
  // chaque pays, pas seulement les blocs : le commerce d'un bloc est réparti entre ses pays selon ce que vous leur vendez et leur achetez produit par produit
  const TR_BLOC = { usa: 'atlantique', ru: 'atlantique', chine: 'orient', asie: 'orient', golfe: 'sud', russie: 'sud', inde: 'sud', afrique: 'sud', latam: 'sud' };
  function tradeByActor(s) {
    const TP = tradeByPartner(s), B = Object.fromEntries(TP.map(p => [p.id, p])); wpInit(s);
    const wx = {}, wm = {}; WPA.forEach(A => { wx[A.id] = 0.5; wm[A.id] = 0.5; });
    flowXAll(s).forEach(f => { wx[f.id] += f.x; }); flowAll(s).forEach(f => { wm[f.id] += f.imp; });
    const sx = {}, sm = {}; WPA.forEach(A => { const b = TR_BLOC[A.id] || 'sud'; sx[b] = (sx[b] || 0) + wx[A.id]; sm[b] = (sm[b] || 0) + wm[A.id]; });
    const out = [{ id: 'union', name: 'Union européenne', x: B.union.x, m: B.union.m, parts: B.union.parts, color: 'var(--accent)' }];
    WPA.forEach(A => { const b = TR_BLOC[A.id] || 'sud', P = B[b]; if (!P) return; const fx = wx[A.id] / sx[b], fm = wm[A.id] / sm[b];
      out.push({ id: A.id, name: A.name, bloc: b, x: P.x * fx, m: P.m * fm, parts: Object.fromEntries(Object.entries(P.parts).map(([k, v]) => [k, k === 'energie' ? v * fm : k === 'voitures' ? (A.id === 'chine' ? v : 0) : v * (v < 0 ? fm : fx)])) }); });
    return out;
  }
  // les grands partenaires : poids dans vos ventes, relation, surtaxes et accords
  function tradePartners(s) {
    const t = tradeStats(s), deals = activeDeals(s);
    return POWERS.map(P => {
      const share = EXP_SHARE[P.id] ?? powerShare(P.id) / POWERS.reduce((a, q) => a + powerShare(q.id), 0);
      const lev = LEVERS.filter(l => l.deal && DEAL[l.deal].power === P.id);
      return { id: P.id, name: P.name, share, sales: t.exports * share, rel: s.rel ? s.rel[P.id] : 0.5, prov: P.id === 'union' ? 0 : provocation(s, P.id),
        retal: (s.retal || []).filter(x => x.power === P.id).map(x => ({ sector: x.sector, name: TS_NAME[x.sector], since: x.since })),
        deals: deals.filter(d => DEAL[d.id].power === P.id).map(d => ({ id: d.id, ramp: d.ramp, label: DEAL[d.id].get.label, host: d.host })),
        offers: lev.filter(l => !deals.some(d => d.lever === l.id)).map(l => ({ id: l.deal, host: l.host, label: DEAL[l.deal].get.label, give: DEAL[l.deal].give.label })),
        why: RETALIATION[P.id] ? RETALIATION[P.id].why : null };
    });
  }

  // --------------------------------------------------------------------------- revenus des ménages, par dixième de la population
  // niveau de vie mensuel moyen de chaque dixième (du plus modeste au plus aisé), en euros d'aujourd'hui
  const DEC0 = [870, 1250, 1480, 1700, 1920, 2150, 2430, 2780, 3330, 5800], DEC_BASE = DEC0.slice();
  // qui paie et qui reçoit : part de chaque dixième dans un impôt ou une prestation
  const INC = {
    prog: [0, 0, 0.005, 0.015, 0.03, 0.05, 0.08, 0.12, 0.2, 0.5],
    conso: [0.05, 0.065, 0.075, 0.085, 0.09, 0.1, 0.11, 0.12, 0.135, 0.17],
    carbone: [0.07, 0.085, 0.095, 0.1, 0.105, 0.105, 0.11, 0.11, 0.11, 0.11],
    patrimoine: [0, 0, 0, 0, 0.005, 0.01, 0.02, 0.045, 0.12, 0.8],
    tranches: [0, 0, 0, 0, 0, 0.01, 0.03, 0.08, 0.2, 0.68],
    niches: [0, 0, 0, 0.01, 0.03, 0.06, 0.1, 0.15, 0.25, 0.4],
    salaires: [0.02, 0.05, 0.08, 0.1, 0.11, 0.12, 0.13, 0.13, 0.13, 0.13],
    sante: [0.11, 0.11, 0.1, 0.1, 0.1, 0.1, 0.1, 0.1, 0.09, 0.09],
    vice: [0.14, 0.13, 0.12, 0.11, 0.1, 0.1, 0.09, 0.08, 0.07, 0.06],
    chomage: [0.22, 0.18, 0.14, 0.11, 0.09, 0.08, 0.06, 0.05, 0.04, 0.03],
    pensions: [0.04, 0.07, 0.09, 0.1, 0.11, 0.11, 0.12, 0.12, 0.12, 0.12],
    egal: [0.1, 0.1, 0.1, 0.1, 0.1, 0.1, 0.1, 0.1, 0.1, 0.1],
    familles: [0.15, 0.14, 0.12, 0.11, 0.1, 0.09, 0.08, 0.08, 0.07, 0.06],
    grandage: [0.14, 0.13, 0.12, 0.11, 0.1, 0.1, 0.09, 0.08, 0.07, 0.06],
    etudiants: [0.25, 0.2, 0.15, 0.12, 0.1, 0.07, 0.05, 0.03, 0.02, 0.01],
    hlm: [0.22, 0.2, 0.16, 0.13, 0.1, 0.08, 0.05, 0.03, 0.02, 0.01],
    minima: [0.6, 0.3, 0.1, 0, 0, 0, 0, 0, 0, 0],
    vieux: [0.5, 0.35, 0.15, 0, 0, 0, 0, 0, 0, 0],
    cheque: [0.16, 0.15, 0.13, 0.12, 0.1, 0.09, 0.08, 0.07, 0.05, 0.05],
    heures: [0.03, 0.08, 0.12, 0.14, 0.14, 0.13, 0.12, 0.1, 0.08, 0.06]
  };
  // impôts (payés) et prestations (reçues) qui touchent directement le porte-monnaie ; tg : groupes visés en priorité
  const INC_POL = {
    impot_revenu: { v: 'prog' }, tva: { v: 'conso' }, taxe_carbone: { v: 'carbone' }, impot_fortune: { v: 'patrimoine' }, protectionnisme: { v: 'conso' },
    chomage: { v: 'chomage', tg: ['precaires', 'ouvriers', 'jeunes'] }, pensions: { v: 'pensions', tg: ['retraites'] }, revenu_base: { v: 'egal' },
    allocations_familiales: { v: 'familles', tg: ['familles'] }, dependance: { v: 'grandage', tg: ['retraites', 'familles'] }, bourses: { v: 'etudiants', tg: ['jeunes'] },
    conge_parental: { v: 'egal', tg: ['familles'] }, logement_social: { v: 'hlm', tg: ['precaires', 'jeunes', 'familles'] }
  };
  const INC_LEV = {
    tranches: { v: 'tranches' }, capital: { v: 'patrimoine' }, niches: { v: 'niches' }, taux_reduit: { v: 'conso' }, cotisations: { v: 'salaires' }, successions: { v: 'patrimoine' },
    franchises: { v: 'sante' }, tabac: { v: 'vice' }, taxe_sucre: { v: 'vice' }, heures_sup: { v: 'heures' },
    prime_naissance: { v: 'familles', tg: ['familles'] }, avantage_enfant: { v: 'niches', tg: ['familles'] },
    rsa: { v: 'minima', tg: ['precaires'] }, min_vieillesse: { v: 'vieux', tg: ['retraites', 'precaires'] }, duree_chomage: { v: 'chomage', tg: ['precaires', 'ouvriers'] }
  };
  const SMIC_SHARE = [0.18, 0.3, 0.28, 0.18, 0.1, 0.05, 0.02, 0, 0, 0];
  const RENT = [300, 320, 330, 340, 350, 360, 370, 380, 400, 450], RENTERS = [0.6, 0.55, 0.5, 0.45, 0.4, 0.35, 0.3, 0.25, 0.2, 0.15];
  const PENSION_SHARE = [0.2, 0.3, 0.35, 0.35, 0.33, 0.3, 0.28, 0.25, 0.22, 0.15];
  const JOBLOSS = [0.25, 0.2, 0.15, 0.12, 0.09, 0.07, 0.05, 0.04, 0.02, 0.01];
  const DEC_GROUPS = {
    ouvriers: [0.05, 0.15, 0.2, 0.2, 0.17, 0.12, 0.07, 0.03, 0.01, 0], classeMoyenne: [0, 0, 0.03, 0.1, 0.17, 0.2, 0.2, 0.15, 0.1, 0.05],
    entrepreneurs: [0.03, 0.03, 0.03, 0.04, 0.05, 0.07, 0.1, 0.15, 0.2, 0.3], retraites: [0.05, 0.08, 0.11, 0.12, 0.12, 0.12, 0.11, 0.1, 0.1, 0.09],
    jeunes: [0.18, 0.16, 0.13, 0.11, 0.1, 0.09, 0.08, 0.06, 0.05, 0.04], ecologistes: [0.06, 0.07, 0.08, 0.09, 0.1, 0.11, 0.12, 0.12, 0.12, 0.13],
    conservateurs: [0.07, 0.08, 0.09, 0.1, 0.1, 0.1, 0.11, 0.11, 0.12, 0.12], progressistes: [0.1, 0.09, 0.09, 0.1, 0.1, 0.1, 0.1, 0.11, 0.11, 0.1],
    fonctionnaires: [0, 0.02, 0.06, 0.12, 0.17, 0.2, 0.18, 0.13, 0.08, 0.04], ruraux: [0.11, 0.12, 0.12, 0.12, 0.11, 0.1, 0.09, 0.09, 0.08, 0.06],
    familles: [0.12, 0.12, 0.11, 0.11, 0.1, 0.1, 0.09, 0.09, 0.08, 0.08], precaires: [0.45, 0.3, 0.15, 0.07, 0.03, 0, 0, 0, 0, 0]
  };
  // effet direct des impôts et prestations, en €/mois par personne et par dixième. pol/lev : valeurs à utiliser (aperçu d'une réforme)
  function incomePolicyParts(s, pol, lev) {
    const sc = s.gdp / GDP0, revScale = Math.pow(sc, 1.15), people = (s.demo ? s.demo.pop : 66) * 1e6 / 10;
    const toEur = md => md * 1e9 / (people * 12);
    pol = pol || s.pol; lev = lev || s.levEff;
    const out = [];
    const add = (id, label, kind, vec, md, tg) => { if (Math.abs(md) < 1e-4) return; out.push({ id, label, kind, tg, v: INC[vec].map(w => toEur(md) * w) }); };
    Object.entries(INC_POL).forEach(([id, c]) => {
      const p = POL[id]; if (!p) return;
      const L = pol[id];
      if (p.revenue) add(id, p.name, 'policy', c.v, -(p.revenue * (L * evasion(id, L) - p.start * evasion(id, p.start)) * revScale), c.tg);
      else add(id, p.name, 'policy', c.v, p.cost * (L * catF(s, p.cat) - p.start) * sc, c.tg);
    });
    if (lev) Object.entries(INC_LEV).forEach(([id, c]) => {
      const l = LEV[id]; if (!l || lev[id] === undefined) return;
      add('lev:' + id, l.name, 'lever', c.v, -(l.money || 0) * (lev[id] - l.start) * sc * hostScale(s, l), c.tg);
    });
    if (lev && LEV.cheque && lev.cheque) { const carb = POL.taxe_carbone.revenue * pol.taxe_carbone * revScale * evasion('taxe_carbone', pol.taxe_carbone); add('lev:cheque', LEV.cheque.name, 'lever', 'cheque', carb * lev.cheque / 100, ['ruraux', 'precaires']); }
    if (s.crds) add('_crds', 'CRDS', 'policy', 'salaires', -s.crds * 6 * sc);
    { const d = polVal('salaire_minimum', pol.salaire_minimum) - polVal('salaire_minimum', POL.salaire_minimum.start); if (Math.abs(d) > 0.5) out.push({ id: 'salaire_minimum', label: POL.salaire_minimum.name, kind: 'policy', tg: ['ouvriers', 'precaires', 'jeunes'], v: SMIC_SHARE.map(w => d * w) }); }
    { const d = pol.loyers - POL.loyers.start; if (Math.abs(d) > 1e-3) out.push({ id: 'loyers', label: POL.loyers.name, kind: 'policy', tg: ['jeunes', 'precaires'], v: RENT.map((r, k) => d * 0.15 * r * RENTERS[k]) }); }
    return out;
  }
  // ce que la conjoncture fait aux revenus : salaires, chômage, loyers, pensions mal indexées
  function incomeMacroParts(s) {
    const st = s.indStart || {}, out = [];
    const g = 0.4 * (s.ind.economie - (st.economie ?? 0.48));
    if (Math.abs(g) > 1e-4) out.push({ id: '_salaires', label: 'Salaires et revenus d’activité', kind: 'macro', v: DEC_BASE.map(b => b * g * 0.75) });
    const du = -0.25 * (s.ind.emploi - (st.emploi ?? 0.5));
    if (Math.abs(du) > 1e-4) out.push({ id: '_chomage', label: du > 0 ? 'Chômage en hausse' : 'Chômage en baisse', kind: 'macro', tg: ['precaires', 'ouvriers', 'jeunes'], v: JOBLOSS.map(w => -du * 0.45 * 10 * w * 600) });
    if (s.macro && s.macro.hp) { const hr = housingReal(s) / 100 - 1; if (Math.abs(hr) > 1e-3) out.push({ id: '_loyers', label: hr > 0 ? 'Loyers plus chers' : 'Loyers moins chers', kind: 'macro', tg: ['jeunes', 'precaires', 'familles'], v: RENT.map((r, k) => -hr * 0.5 * r * RENTERS[k]) }); }
    if (s.penEro > 1e-3) out.push({ id: '_penero', label: 'Pensions rognées par l’inflation', kind: 'macro', tg: ['retraites'], v: DEC_BASE.map((b, k) => -s.penEro * PENSION_SHARE[k] * b) });
    return out;
  }
  function incomes(s) {
    const parts = [...incomePolicyParts(s), ...incomeMacroParts(s)];
    const now = DEC_BASE.map((b, k) => Math.max(b * 0.35, b + parts.reduce((a, p) => a + p.v[k], 0)));
    const s8020 = (now[8] + now[9]) / (now[0] + now[1]);
    return { base: DEC_BASE, now, parts, median: decAt(now, 0.5), poverty: povertyOf(now), s8020 };
  }
  // revenu au rang q (0 à 1) : interpolation entre les dixièmes
  function decAt(v, q) { const x = q * 10 - 0.5; if (x <= 0) return v[0] - (v[1] - v[0]) * -x; const k = Math.min(8, Math.floor(x)); return v[k] + (v[k + 1] - v[k]) * (x - k); }
  // part de la population sous 60 % du revenu médian
  function povertyOf(v) {
    const line = 0.6 * decAt(v, 0.5);
    if (v[0] - (v[1] - v[0]) * 0.5 >= line) return 0;
    for (let k = -1; k < 9; k++) {
      const a = k < 0 ? v[0] - (v[1] - v[0]) * 0.5 : v[k], b = k < 0 ? v[0] : v[k + 1], qa = k < 0 ? 0 : k / 10 + 0.05, qb = k < 0 ? 0.05 : qa + 0.1;
      if (b >= line) return 100 * (qa + (qb - qa) * (line - a) / Math.max(1e-9, b - a));
    }
    return 100;
  }
  // ce que chaque groupe voit sur sa feuille de paie et ses allocations, en % de son revenu
  function walletOf(s, parts) {
    parts = parts || incomes(s).parts;
    return Object.fromEntries(Object.entries(DEC_GROUPS).map(([g, w]) => {
      const W = w.reduce((a, b) => a + b, 0), B = w.reduce((a, x, k) => a + x * DEC_BASE[k], 0) / W;
      const items = parts.map(p => { const f = p.tg ? (p.tg.includes(g) ? 2.5 : 0.35) : 1; return { label: p.label, id: p.id, value: w.reduce((a, x, k) => a + x * p.v[k], 0) / W * f / B }; });
      return [g, { pct: items.reduce((a, x) => a + x.value, 0), items }];
    }));
  }
  // aperçu : effet direct d'une réforme sur le niveau de vie de chaque dixième, en €/mois
  function incomeImpact(s, pid, to, levChangesIn) {
    const pol = { ...s.pol }, lev = { ...s.levEff };
    if (pid && to !== undefined && to !== null) pol[pid] = to;
    Object.entries(levChangesIn || {}).forEach(([k, v]) => { lev[k] = v; });
    const a = incomePolicyParts(s), b = incomePolicyParts(s, pol, lev);
    const sum = arr => DEC_BASE.map((_, k) => arr.reduce((x, p) => x + p.v[k], 0));
    const A = sum(a), B = sum(b);
    return DEC_BASE.map((_, k) => B[k] - A[k]);
  }


  // --------------------------------------------------------------------------- pays gouverné : données propres à chaque pays
  let CUR = null;
  const BASE = { gp: Object.fromEntries(GRAND_PROJECTS.map(g => [g.id, [g.name, g.desc]])), pol: Object.fromEntries(POLICIES.map(p => [p.id, p.start])), lev: Object.fromEntries(LEVERS.map(l => [l.id, l.start])),
    reg: REGIONS.map(r => ({ name: r.name, desc: r.desc, pop: r.pop, bias: { ...r.bias } })), regEco: JSON.parse(JSON.stringify(REGION_ECO)),
    sec: SECTORS.map(x => ({ jobs: x.jobs, reg: [...x.reg] })), firms: Object.fromEntries(FIRMS.map(f => [f.id, [f.name, f.desc]])) };
  const NB_SLOTS = ['rhenanie', 'iberie', 'transalpie', 'albion'];
  // les vrais ordres de grandeur de chaque pays (Eurostat, OCDE, instituts nationaux, 2023-2025) : ce que les chiffres affichés valent au départ
  const REAL = {
    france: { libertes: 70, tele: 25, cyber: 400, rate: 0.0205, industrie: 11, innovation: 2.2, competitivite: 3, tech: 6, automobile: 1.5, aeronautique: 60, tourisme: 100, mobilite: 25, effort_logement: 23, esperance: 83, eleves: 478, sentiment: 52, pollution: 40, reseaux: 50, confiance: 34, cohesion: 50,
      creations: 1000, faillites: 60, logements: 330, vacants: 490, ecart_fh: 14, obesite: 17, fumeurs: 23, ruptures: 4000, cambriolages: 220, detenus: 80000, co2: 370, ev: 0.18, fert: 1.53, rdv: 30, med: 2035, ineg: 1 },
    allemagne: { libertes: 76, tele: 24, cyber: 500, rate: 0.0125, industrie: 20, innovation: 3.1, competitivite: 7, tech: 5, automobile: 4.1, aeronautique: 52, tourisme: 37, mobilite: 20, effort_logement: 25, esperance: 81.2, eleves: 482, sentiment: 60, pollution: 25, reseaux: 45, confiance: 45, cohesion: 52,
      creations: 590, faillites: 22, logements: 250, vacants: 1300, ecart_fh: 18, obesite: 19, fumeurs: 20, ruptures: 500, cambriolages: 80, detenus: 59000, co2: 650, ev: 0.19, fert: 1.28, rdv: 25, med: 2250, ineg: 0.99 },
    italie: { libertes: 68, tele: 13, cyber: 300, rate: 0.029, industrie: 17, innovation: 1.4, competitivite: 2.8, tech: 4, automobile: 0.6, aeronautique: 18, tourisme: 58, mobilite: 13, effort_logement: 17, esperance: 83.4, eleves: 477, sentiment: 48, pollution: 60, reseaux: 45, confiance: 33, cohesion: 47,
      creations: 320, faillites: 10, logements: 95, vacants: 420, ecart_fh: 9, obesite: 12, fumeurs: 20, ruptures: 3500, cambriolages: 150, detenus: 62000, co2: 385, ev: 0.05, fert: 1.07, rdv: 45, med: 1750, ineg: 1.13 },
    espagne: { libertes: 73, tele: 15, cyber: 220, rate: 0.023, industrie: 12, innovation: 1.45, competitivite: 1.9, tech: 4.5, automobile: 2.4, aeronautique: 14, tourisme: 94, mobilite: 27, effort_logement: 19, esperance: 83.8, eleves: 477, sentiment: 62, pollution: 35, reseaux: 58, confiance: 36, cohesion: 45,
      creations: 330, faillites: 9, logements: 100, vacants: 150, ecart_fh: 9, obesite: 16, fumeurs: 20, ruptures: 900, cambriolages: 90, detenus: 59500, co2: 275, ev: 0.07, fert: 0.96, rdv: 35, med: 1650, ineg: 1.14 }
  };
  const real = k => (REAL[(CUR || COUNTRY.france).id] || REAL.france)[k];
  const EV0 = () => real('ev');
  // des quantités : l'effet d'une mesure est proportionnel à la taille du secteur ; le reste est en points
  const FIG_QTY = ['competitivite', 'automobile', 'aeronautique', 'tourisme'];
  // un chiffre dont les causes sont exprimées pour la France, ramené à la taille du pays
  function realStat(k, base, parts) { const v = real(k), q = v / base; return stat(v, parts.map(([l, x]) => [l, x * q])); }
  function applyCountry(id) {
    const C = COUNTRY[id] || COUNTRY.france;
    if (CUR && CUR.id === C.id) return C;
    CUR = C;
    POLICIES.forEach(p => { p.start = BASE.pol[p.id]; });
    Object.entries(C.pol || {}).forEach(([k, v]) => { if (POL[k]) POL[k].start = clamp(polLvl(k, v), 0, 1); });
    LEVERS.forEach(l => { l.start = BASE.lev[l.id]; });
    const RR = REAL[C.id] || REAL.france;
    FIGS.forEach(g => { if (g.a == null || RR[g.id] == null) return; g.a0 = g.a0 ?? g.a; g.b0 = g.b0 ?? g.b; g.a = RR[g.id]; g.b = FIG_QTY.includes(g.id) ? g.b0 * g.a / g.a0 : g.b0; });
    DEC0.forEach((b, k) => { DEC_BASE[k] = Math.round(RR.med * Math.pow(b / 2035, RR.ineg)); });
    Object.entries(C.lev || {}).forEach(([k, v]) => { const l = LEVERS.find(x => x.id === k); if (l) l.start = clamp(v, l.min, l.max); });
    const tot = C.regions.reduce((a, r) => a + r[3], 0);
    REGIONS.forEach((r, k) => { const b = BASE.reg[k], i = REG_KEYS.indexOf(r.id), x = C.regions[i]; r.name = x ? x[0] : b.name; r.short = x ? x[1] : b.name; r.desc = x ? x[2] : b.desc; r.pop = x ? x[3] / tot : b.pop; r.bias = { ...b.bias };
      REGION_ECO[r.id] = x ? { u0: x[4], hp: x[5], rural: x[6] } : { ...BASE.regEco[r.id] }; });
    SECTORS.forEach((x, k) => { x.jobs = (C.jobs && C.jobs[x.id]) ?? BASE.sec[k].jobs; x.reg = (C.secReg && C.secReg[x.id]) ? [...C.secReg[x.id]] : [...BASE.sec[k].reg]; });
    GRAND_PROJECTS.forEach(g => { const o = (GEO[C.id] && GEO[C.id].gp || {})[g.id]; g.name = o ? o[0] : BASE.gp[g.id][0]; g.desc = o ? o[1] : BASE.gp[g.id][1]; });
    FIRMS.forEach(f => { const o = C.firms && C.firms[f.id]; f.name = o ? o[0] : BASE.firms[f.id][0]; f.desc = o ? o[1] : BASE.firms[f.id][1]; });
    const others = ['france', 'allemagne', 'italie', 'espagne'].filter(x => x !== C.id);
    [...others, 'royaumeuni'].forEach((rid, k) => { const n = NEIGHBORS.find(x => x.id === NB_SLOTS[k]), R = REAL_NB[rid]; Object.assign(n, { realId: rid, name: R.name, union: R.union, trade: R.trade, eco: R.eco, elec: R.elec, migr: R.migr, tax: R.tax, euw: R.euw, ideo: { ...R.ideo }, desc: R.desc, gdp: R.gdp }); });
    if (C.map) { MAP_ROWS.length = 0; C.map.forEach(r => MAP_ROWS.push(r)); }
    WORLD.length = 0; REAL_WORLD.forEach(w => WORLD.push({ ...w })); NEIGHBORS.forEach(n => WORLD.push({ id: n.id, name: n.name, gdp: n.gdp, nb: true }));
    EU_OTHERS.euw = clamp(1 - C.eu - NEIGHBORS.filter(n => n.union).reduce((a, n) => a + n.euw, 0), 0.2, 0.6);
    return C;
  }
  // noms des institutions du pays gouverné
  function inst() { return (CUR || COUNTRY.france).inst; }
  function localize(text) {
    const I_ = inst(); if (!I_ || (CUR || {}).id === 'france') return text;
    return String(text).replace(/Assemblée nationale/g, I_.low).replace(/Sénat/g, I_.high).replace(/sénateurs/g, 'membres du ' + I_.high).replace(/Conseil constitutionnel/g, I_.cc).replace(/Cour des comptes/g, I_.cdc);
  }
  function countryName() { return (CUR || COUNTRY.france).name; }
  // --------------------------------------------------------------------------- filières et régions
  const SECTOR_KEYS = ['emploi', 'industrie', 'automobile', 'agriculture', 'aeronautique', 'tourisme'];
  // ce que les entreprises de chaque filière voudraient employer, avant de savoir si elles trouvent les bras
  function sectorDemand(s) {
    const st = s.indStart || {}, sc = s.gdp / GDP0;
    const pubIds = ['hopital', 'ecoles', 'universites', 'police', 'justice', 'fonction_publique', 'transports'];
    const pubW = pubIds.reduce((a, id) => a + POL[id].cost * POL[id].start, 0);
    const pub = pubIds.reduce((a, id) => a + POL[id].cost * POL[id].start * ((s.eff[id] * polF(s, id)) / POL[id].start - 1), 0) / pubW;
    const bd = s.macro && s.macro.build ? s.macro.build / 100 - 1 : 0;
    return SECTORS.map(x => {
      let g;
      if (x.ind) g = x.el * (s.ind[x.ind] - (st[x.ind] ?? IND[x.ind].start));
      else if (x.id === 'btp') g = 0.5 * bd + 0.15 * investExtra(s) / (35 * sc) + 0.2 * (s.ind.economie - (st.economie ?? 0.48));
      else if (x.id === 'public') g = 0.8 * pub - 0.12 * pe(s, 'numerique') - 0.004 * Math.max(0, lv(s, 'externalisation'));
      else g = 0;
      return { x, g };
    });
  }
  // qui forme et fait venir les bras dont chaque filière a besoin
  // qui forme et fait venir les bras dont chaque filière a besoin : chaque levier, chiffré
  const SKILL_NAME = { btp: 'ouvriers du bâtiment', saison: 'saisonniers et employés', ingenieur: 'ingénieurs et chercheurs', tech: 'techniciens et ouvriers qualifiés', public: 'soignants, enseignants, agents', divers: 'employés' };
  function skillReliefParts(s, skill) {
    const lv = id => (s.levEff && s.levEff[id] !== undefined && LEV[id]) ? s.levEff[id] - LEV[id].start : 0;
    const P = [['Apprentissage et emploi', 'apprentissage', 0.5 * pe(s, 'apprentissage')], ['Formation des demandeurs d’emploi', 'droit_travail', 0.012 * lv('formation')],
      ['Aide à l’embauche des seniors', 'apprentissage', 0.04 * lv('seniors')], ['Heures supplémentaires défiscalisées', 'temps_travail', 0.06 * lv('heures_sup')],
      ['Contrôle de l’immigration', 'immigration', -0.3 * pe(s, 'immigration')], ['Crèches : les parents peuvent travailler', 'creches', 0.3 * pe(s, 'creches')], ['Âge de départ à la retraite', 'pensions', 0.04 * lv('age')], ['Immigration choisie', 'immig_selection', (skill === 'ingenieur' ? 0.5 : 0.2) * pe(s, 'immig_selection')]];
    if (s.phys) P.push(['Jeunes formés ces dernières années', 'apprentissage', cohortRelief(s, skill)]);
    if (skill === 'btp') P.push(['Former aux métiers du bâtiment', 'apprentissage', 0.25 * lv('formation_btp')], ['Titres de séjour métiers en tension', 'apprentissage', 0.3 * lv('metiers_tension')]);
    if (skill === 'saison') P.push(['Titres de séjour métiers en tension', 'apprentissage', 0.4 * lv('metiers_tension')]);
    if (skill === 'ingenieur') P.push(['Universités', 'universites', 0.5 * pe(s, 'universites')], ['Recherche publique', 'recherche', 0.2 * pe(s, 'recherche')]);
    if (skill === 'tech') P.push(['Universités', 'universites', 0.3 * pe(s, 'universites')], ['Écoles', 'ecoles', 0.2 * pe(s, 'ecoles')]);
    if (skill === 'public') { P.length = 0; P.push(['Universités', 'universites', 0.4 * pe(s, 'universites')], ['Titres de séjour métiers en tension', 'apprentissage', 0.2 * lv('metiers_tension')], ['Salaires des fonctionnaires', 'fonction_publique', 0.3 * pe(s, 'fonction_publique')]); }
    return P.map(([label, pid, value]) => ({ label, pid, value }));
  }
  function skillRelief(s, skill) { return clamp(skillReliefParts(s, skill).reduce((a, p) => a + p.value, 0), -0.3, 0.8); }
  function skillLevers(skill) { return [...new Set(['apprentissage', 'creches', 'immig_selection', 'immigration', 'droit_travail', ...(skill === 'ingenieur' ? ['universites', 'recherche'] : skill === 'tech' ? ['universites', 'ecoles'] : skill === 'public' ? ['universites', 'fonction_publique'] : skill === 'saison' ? [] : skill === 'btp' ? [] : ['temps_travail'])])]; }
  function sectorStats(s) {
    const u = clamp(0.075 + (0.5 - s.ind.emploi) * 0.25, 0.025, 0.3);
    const lfF = laborFactor(s);
    // plus d'actifs (naissances d'hier, immigration, départ plus tardif) : les pénuries reculent
    const tight = clamp((0.072 - u) / 0.03 - 4 * (lfF - 1), 0, 1.5) * (1 - (s.labAdapt || 0));
    const j0 = SECTORS.reduce((a, x) => a + x.jobs, 0);
    const lf = j0 / (1 - (s.u0 ?? 0.075)) * lfF;
    const total = lf * (1 - u);
    const dem = sectorDemand(s);
    const st = s.indStart || {}, eco = 0.4 * (s.ind.economie - (st.economie ?? 0.48));
    const rows = dem.map(({ x, g }) => {
      const short = x.id === 'services' ? 0.02 * tight : 0.5 * Math.max(0, g) * tight * (1 - skillRelief(s, x.skill));
      return { id: x.id, name: x.name, short: x.short || x.name, ind: x.ind, g, skill: x.skill, relief: skillRelief(s, x.skill), shortage: short, jobs: x.jobs * Math.max(0.3, 1 + g - 0.5 * short), jobs0: x.jobs, wage: x.wage * (1 + eco) * (1 + 1.5 * short), wage0: x.wage, reg: x.reg };
    });
    const sv = rows.find(r => r.id === 'services');
    sv.jobs = Math.max(sv.jobs0 * 0.6, total - rows.filter(r => r !== sv).reduce((a, r) => a + r.jobs, 0));
    rows.forEach(r => { r.level = r.shortage < 0.02 ? 'facile' : r.shortage < 0.065 ? 'tendu' : 'penurie'; });
    return { rows, u, tight, total, lf, lfF };
  }
  function regionEco(s, ss) {
    ss = ss || sectorStats(s);
    const nat0 = SECTORS.reduce((a, x) => a + x.jobs, 0), natNow = ss.rows.reduce((a, r) => a + r.jobs, 0);
    const sj = sitesJobsByRegion(s), jr = REGIONS.map((r0, k) => ss.rows.reduce((a, r) => a + r.jobs * r.reg[k], 0) + (sj[r0.id] || 0));
    const jr0 = REGIONS.map((_, k) => SECTORS.reduce((a, x) => a + x.jobs * x.reg[k], 0));
    const lf0 = REGIONS.map((r, k) => jr0[k] / (1 - REGION_ECO[r.id].u0 / 100)), L0 = lf0.reduce((a, b) => a + b, 0);
    const pn = s.macro && s.macro.hp ? housingReal(s) / 100 : 100;
    const svIds = ['hopital', 'ecoles', 'transports', 'fonction_publique'];
    const svAvg = s.svc ? svIds.reduce((a, id) => a + (s.svc[id] ?? 1), 0) / svIds.length : 1;
    return REGIONS.map((r, k) => {
      const E = REGION_ECO[r.id], lf = lf0[k] / L0 * ss.lf;
      const u = clamp(1 - jr[k] / lf - ((s.terrFx && s.terrFx.link[r.id]) || 0) / 100, 0.02, 0.35), u0 = 1 - jr0[k] / (lf0[k] / L0 * (nat0 / (1 - (s.u0 ?? 0.075))));
      const growth = jr[k] / jr0[k] - natNow / nat0;
      const top = ss.rows.filter(x => x.id !== 'services' && x.id !== 'public').map(x => ({ id: x.id, short: x.short, w: x.jobs0 * x.reg[k] / jr0[k], d: x.jobs - x.jobs0, dr: (x.jobs - x.jobs0) * x.reg[k] })).sort((a, b) => b.w - a.w).slice(0, 3);
      return { id: r.id, u: u * 100, u0: u0 * 100, jobs: jr[k], jobsD: jr[k] - jr0[k], price: 100 + (pn - 100) * E.hp + 60 * growth + 40 * (((s.regPop || {})[r.id] ?? 1) - 1), svc: 1 + (svAvg - 1) * (1 + 0.8 * E.rural), top };
    });
  }






  // --------------------------------------------------------------------------- les entreprises du pays
  const STAGES = { startup: 'Jeune pousse', eti: 'Entreprise en croissance', champion: 'Champion national', multi: 'Multinationale', foreign: 'Filiale étrangère' };
  const SEC_IND = Object.fromEntries(SECTORS.map(x => [x.id, x.ind]));
  function sectorDelta(s, sector) {
    const st = s.indStart || {}, k = SEC_IND[sector];
    if (k) return s.ind[k] - (st[k] ?? IND[k].start);
    if (sector === 'btp') return 0.5 * ((s.macro.build || 100) / 100 - 1);
    return s.ind.economie - (st.economie ?? 0.48);
  }
  const avgShortage = s => { const r = sectorStats(s).rows; return r.reduce((a, x) => a + x.shortage * x.jobs, 0) / r.reduce((a, x) => a + x.jobs, 0); };
  // ce qui décide un groupe étranger à s'installer, ou à partir
  function attractParts(s) {
    const M_ = s.macro || {};
    return [['Impôt sur les sociétés', -0.8 * pe(s, 'impot_societes')], ['Prix de l’énergie', -(4 * (M_.energy || 0) * energyExposure(s).all * 1.6 + 0.6 * Math.max(0, -dI(s, 'energie')))], ['Compétitivité', 1.2 * dI(s, 'competitivite')],
      ['Infrastructures', 0.5 * dI(s, 'infrastructures')], ['Main-d’œuvre formée', 0.5 * dI(s, 'education') - 1.5 * avgShortage(s)], ['Stabilité politique', 0.4 * dI(s, 'confiance') - 0.1 * (s.crisis ? clamp(s.crisis.level, 0, 1) : 0)],
      ['Droit du travail', -0.3 * pe(s, 'droit_travail')], ['Droits de douane (produire sur place pour vendre ici)', 0.25 * pe(s, 'protectionnisme')], ...nbCopyParts(s), ['Votre rang dans la course à l’IA', s.ai && s.ai.x0 ? aiTier(s).tier.attract - (s.ai.x0.attract ?? aiTier(s).tier.attract) : 0], ['Filtrage des investissements étrangers', s.pw && s.pw.set ? -0.05 * Object.entries(s.pw.set).reduce((a, [pid_, x]) => a + x.invest * (PW_ACT[pid_] ? PW_ACT[pid_].imp * 3 : 0), 0) : 0], ['Note souveraine', -0.03 * Math.max(0, (M_.rating || 0) - (M_.rating0 ?? 0))]]
      .filter(p => Math.abs(p[1]) > 0.003).map(([label, value]) => ({ label, value }));
  }
  function attractiveness(s) { return clamp(0.55 + attractParts(s).reduce((a, p) => a + p.value, 0), 0, 1); }
  // ce qui permet aux jeunes pousses de naître, de lever des fonds et de grandir
  function financeParts(s) {
    return [['Banques et investisseurs', 1.2 * dI(s, 'finance')], ['Soutien aux jeunes pousses', 0.6 * pe(s, 'startups')], ['Recherche publique', 0.4 * pe(s, 'recherche')],
      ['Crédit d’impôt recherche', LEV.cir && s.levEff ? 0.05 * (s.levEff.cir - LEV.cir.start) : 0], ['Taux d’intérêt', -4 * ((s.macro ? s.macro.cb : 0.02) - 0.02)], ['Universités', 0.3 * pe(s, 'universites')]]
      .filter(p => Math.abs(p[1]) > 0.003).map(([label, value]) => ({ label, value }));
  }
  function financing(s) { return clamp(0.5 + financeParts(s).reduce((a, p) => a + p.value, 0), 0, 1); }
  function firmParts(s, f) {
    const st = s.indStart || {}, out = [], M_ = s.macro || {};
    const k = { startup: 1, eti: 1.5, champion: 1.5, multi: 0.7, foreign: 1 }[f.stage];
    out.push(['Santé de la filière', k * sectorDelta(s, f.sector)]);
    out.push(['Impôt sur les sociétés', (f.stage === 'multi' ? -0.3 : -0.6) * pe(s, 'impot_societes')]);
    Object.entries(f.policies || {}).forEach(([id, w]) => out.push([POL[id].name, w * pe(s, id)]));
    Object.entries(f.levers || {}).forEach(([id, w]) => { const l = LEV[id]; if (l && s.levEff) out.push([l.name, w * (s.levEff[id] - l.start)]); });
    if (f.energy) out.push(['Prix de l’énergie', -f.energy * (8 * (M_.energy || 0) * energyExposure(s).all * 1.6 + 0.8 * Math.max(0, -(s.ind.energie - (st.energie ?? 0.5))))]);
    if (f.debt) out.push(['Dette publique dans son bilan', -1.5 * Math.max(0, s.debt / s.gdp - (s.debtRatio0 ?? s.debt / s.gdp)) - 0.08 * Math.max(0, (M_.rating || 0) - (M_.rating0 ?? 0))]);
    const tr = CH_TRADE[f.sector];
    if (tr && f.stage !== 'foreign') { if ((s.retal || []).some(x => x.sector === tr)) out.push(['Représailles commerciales', f.stage === 'multi' ? -0.2 : -0.15]); activeDeals(s).forEach(d => { const D_ = DEAL[d.id]; if (D_.get.sector === tr) out.push([D_.name, 0.12 * d.ramp]); if (D_.give.sector === tr) out.push([D_.name, -0.12 * d.ramp]); }); }
    const sr = sectorStats(s).rows.find(x => x.id === f.sector); if (sr && sr.shortage > 0.002) out.push(['Pénurie de main-d’œuvre', (f.stage === 'startup' ? -2 : -1.2) * sr.shortage]);
    if (f.stage === 'startup') out.push(['Accès au financement', 0.8 * (financing(s) - 0.5)]);
    if ((f.stage === 'startup' || f.stage === 'eti') && s.firms) { const big = s.firms.filter(x => !x.dead && x !== f && x.sector === f.sector && (x.stage === 'champion' || x.stage === 'multi')); if (big.length) out.push(['Donneurs d’ordre de la filière', 0.3 * (big.reduce((a, x) => a + x.h, 0) / big.length - 0.55)]); }
    if (f.stage === 'multi' || f.world) out.push(['Demande mondiale', 0.15 * (M_.cycle || 0)]);
    if (f.stage === 'foreign') { out.push(['Attractivité du pays', 0.8 * (attractiveness(s) - 0.5)]); if (s.rel && f.origin) out.push(['Relations avec son pays', 0.3 * (s.rel[f.origin] - 0.6)]); if ((s.retal || []).some(x => x.power === f.origin)) out.push(['Guerre commerciale avec son pays', -0.15]); }
    out.push(...firmFilParts(s, f));
    return out.filter(p => Math.abs(p[1]) > 0.003).map(([label, value]) => ({ label, value }));
  }
  function firmsInit(s) {
    s.firms = FIRMS.map(F => ({ ...F, owner: null, h: 0.55, up: 0, down: 0, born: 0, ev: null, cd: -99, hist: [], dead: null }));
    s.firmNews = []; s.firmHist = []; s.firmUid = 0;
    s.firm0 = firmCounts(s);
    s.firmT0 = firmTotals(s);
  }
  function firmCounts(s) {
    const al = (s.firms || []).filter(f => !f.dead), n = st => al.filter(f => f.stage === st).length;
    return { startup: n('startup'), eti: n('eti'), champion: n('champion'), multi: n('multi'), foreign: n('foreign'), foreignJobs: al.filter(f => f.stage === 'foreign').reduce((a, f) => a + f.jobs, 0), jobs: al.reduce((a, f) => a + f.jobs, 0) };
  }
  function firmRegion(s, f, v) { Object.entries(f.reg).forEach(([r, w]) => { s.regionTemp[r] = (s.regionTemp[r] || 0) + v * w * 2; }); }
  const regNames = f => Object.keys(f.reg).sort((a, b) => f.reg[b] - f.reg[a]).map(r => REGIONS.find(x => x.id === r).name);
  function pickWeighted(s, items) { const t = items.reduce((a, x) => a + Math.max(0, x[1]), 0); let r = rand(s) * t; return (items.find(x => (r -= Math.max(0, x[1])) <= 0) || items[0])[0]; }
  function newFirmName(s, sector) { const n = FIRM_NAMES[sector] || FIRM_NAMES.industrie; const a = n[0][Math.floor(rand(s) * n[0].length)], b = n[1][Math.floor(rand(s) * n[1].length)]; return a + b; }
  function firmsTurn(s, report) {
    if (!s.firms) firmsInit(s);
    const ev = (kind, title, text) => (report.events = report.events || []).push({ kind, title, text, cost: 0 });
    const news = (f, tone, text, big) => { s.firmNews.unshift({ turn: s.turn, id: f.id, name: f.name, tone, text }); s.firmNews = s.firmNews.slice(0, 16); log(s, tone === 'bad' ? 'crise' : tone === 'good' ? 'bonus' : 'info', `${f.name} : ${text}`); if (big) ev('firm_' + tone, f.name, text); };
    s.firmFx = (s.firmFx || []).filter(x => x.until > s.turn);
    const fx = (label, o, turns) => s.firmFx.push({ label, fx: o, until: s.turn + turns });
    const attr = attractiveness(s), fin = financing(s);
    s.firms.filter(f => !f.dead).forEach(f => {
      const target = clamp(0.55 + firmParts(s, f).reduce((a, p) => a + p.value, 0) + (f.owner === 'etat' ? 0.05 : 0), 0.02, 0.98);
      f.h = clamp(f.h + (target - f.h) * 0.2 + gauss(s) * (f.stage === 'startup' ? 0.05 : 0.02), 0.02, 0.98);
      f.jobs = Math.max(0.05, f.jobs * (1 + (f.h - 0.5) * { startup: 0.12, eti: 0.05, champion: 0.02, multi: 0.02, foreign: 0.03 }[f.stage]));
      f.up = f.h > 0.62 ? f.up + 1 : 0; f.down = f.h < 0.3 ? f.down + 1 : 0;
      f.hist = [...f.hist, Math.round(f.h * 100) / 100].slice(-24);
      { const ac = firmAccounts(s, f); f.hj = [...(f.hj || []), Math.round(f.jobs * 100) / 100].slice(-24); f.hc = [...(f.hc || []), Math.round(ac.ca * 100) / 100].slice(-24); f.hr = [...(f.hr || []), Math.round(ac.res * 100) / 100].slice(-24); f.ht = [...(f.ht || []), s.turn].slice(-24); }
      if ((f.stage === 'startup' || f.stage === 'eti') && !f.licorne && firmAccounts(s, f).licorne) { f.licorne = true; news(f, 'good', 'devient une licorne : sa valeur dépasse le milliard d’euros.', true); }
      const regs = regNames(f), stateOwned = (f.state && s.levEff[f.state] >= 50) || f.owner === 'etat', big = f.stage === 'champion' || f.stage === 'multi';
      // projets en cours : plan social ou délocalisation, tranchés au bout d'un an
      if (f.ev) {
        if (s.turn < f.ev.until) return;
        if (f.h >= 0.45) { news(f, 'good', `renonce à ${f.ev.kind === 'plan_social' ? 'son plan social' : 'délocaliser'} : la situation s’est redressée.`, true); firmRegion(s, f, 0.02); }
        else { const lost = f.jobs * (f.ev.kind === 'plan_social' ? 0.1 : 0.15); f.jobs -= lost; fx(`${f.name} : emplois supprimés`, { [SEC_IND[f.sector] || 'economie']: -0.02, emploi: -0.004 }, 12); firmRegion(s, f, -0.03); if (s.actors) s.actors.syndicats.m -= 0.1;
          news(f, 'bad', `${f.ev.kind === 'plan_social' ? 'supprime' : 'délocalise'} ${nfmt(lost)} emplois (${regs.slice(0, 2).join(', ')}).`, true); }
        f.ev = null; f.cd = s.turn; return;
      }
      if (s.turn - f.cd < 4) return;
      if (f.stage === 'startup') {
        if (f.down >= 2) { f.dead = s.turn; news(f, 'bad', 'fait faillite : la jeune pousse n’a pas trouvé ses clients ni ses financements.'); return; }
        const flt = pid_ => (s.pw && s.pw.set && s.pw.set[pid_] ? s.pw.set[pid_].invest : 0);
        if (f.up >= 3 && fin < 0.42 && rand(s) < 0.3 * (1 - 0.8 * (0.6 * flt('atlantique') + 0.2 * flt('orient')) - 0.2 * 0)) { const o = pickWeighted(s, [['atlantique', 0.6 * (1 - 0.9 * flt('atlantique'))], ['orient', 0.2 * (1 - 0.9 * flt('orient'))], ['union', 0.2]]); f.stage = 'foreign'; f.origin = o; f.cd = s.turn; fx(`${f.name} rachetée`, { innovation: -0.006 }, 8);
          news(f, 'bad', `prometteuse mais à court de financement, elle est rachetée par ${({ atlantique: 'un géant américain', orient: 'un géant chinois', union: 'un groupe européen', sud: 'un fonds du Golfe' })[o] || 'un groupe étranger'}.`, true); return; }
        if (f.up >= 4 && fin >= 0.42 && f.jobs < 1.5) { f.jobs *= 1.6; f.cd = s.turn; f.up = 0; news(f, 'good', `lève des centaines de millions d’euros et accélère son développement.`); }
        if (f.jobs >= 1.5) { f.stage = 'eti'; f.cd = s.turn; news(f, 'good', 'n’est plus une jeune pousse : elle devient une entreprise en croissance.', true); }
        return;
      }
      if (f.stage === 'foreign') {
        if ((f.down >= 2 || (attr < 0.38 && f.h < 0.45)) && rand(s) < 0.3) { f.dead = s.turn; fx(`Départ de ${f.name}`, { emploi: -0.004, economie: -0.003 }, 10); firmRegion(s, f, -0.025);
          news(f, 'bad', `ferme ses sites et quitte le pays : ${nfmt(f.jobs)} emplois perdus (${regs.slice(0, 2).join(', ')}).`, true); return; }
        if (f.up >= 4 && rand(s) < 0.4) { f.jobs *= 1.3; f.cd = s.turn; f.up = 0; firmRegion(s, f, 0.015); news(f, 'good', `agrandit ses sites et embauche (${regs[0]}).`); }
        return;
      }
      if (f.stage === 'eti') {
        if (f.down >= 4) { f.dead = s.turn; fx(`Faillite de ${f.name}`, { emploi: -0.003, [SEC_IND[f.sector] || 'economie']: -0.01 }, 8); firmRegion(s, f, -0.02); news(f, 'bad', `fait faillite : ${nfmt(f.jobs)} emplois disparaissent.`, true); return; }
        if (f.jobs >= 20 && f.up >= 4) { f.stage = 'champion'; f.cd = s.turn; f.up = 0; news(f, 'good', 'devient un champion national : un leader dans sa filière, qui exporte et entraîne ses sous-traitants.', true); return; }
      }
      if (f.stage === 'champion' && f.up >= 6 && f.h > 0.7 && rand(s) < 0.4) { f.stage = 'multi'; f.cd = s.turn; f.up = 0; fx(`${f.name} à la conquête du monde`, { exportations: 0.01 }, 12);
        news(f, 'good', 'part à la conquête du monde : implantations à l’étranger, exportations en hausse, mais une partie des futurs emplois sera créée hors du pays.', true); return; }
      if ((big || f.stage === 'eti') && f.h < 0.33 && !stateOwned) { f.ev = { kind: 'plan_social', since: s.turn, until: s.turn + 4 }; firmRegion(s, f, -0.015);
        news(f, 'bad', `annonce un plan social (${regs.slice(0, 2).join(', ')}). Il reste un an pour redresser sa situation.`, true); return; }
      if (big && f.h < 0.48 && !stateOwned && pe(s, 'impot_societes') + (f.energy ? 4 * (s.macro.energy || 0) : 0) + (f.stage === 'multi' ? 0.05 : 0) > 0.08 && rand(s) < 0.25) { f.ev = { kind: 'delocalisation', since: s.turn, until: s.turn + 4 };
        news(f, 'bad', 'menace de délocaliser une partie de sa production, en dénonçant la fiscalité et le coût de l’énergie. Décision dans un an.', true); return; }
      if (f.stage === 'multi' && f.h > 0.62 && attr > 0.58 && (pe(s, 'protectionnisme') > 0.05 || (s.levEff.made_in || 0) > 0.3) && rand(s) < 0.15) { f.cd = s.turn; f.jobs *= 1.1; firmRegion(s, f, 0.025); fx(`${f.name} relocalise`, { industrie: 0.01, emploi: 0.002 }, 8);
        news(f, 'good', `rapatrie une partie de sa production dans le pays (${regs[0]}) : le pays est redevenu attractif et ses marchés sont mieux protégés.`, true); return; }
      if (big && f.h > 0.72 && rand(s) < 0.3) { f.cd = s.turn; fx(`${f.name} : contrats géants`, { [SEC_IND[f.sector] || 'economie']: 0.02, exportations: 0.01 }, 6); firmRegion(s, f, 0.03);
        news(f, 'good', `décroche des contrats géants et embauche (${regs.slice(0, 2).join(', ')}).`, true); }
    });
    // naissances : jeunes pousses selon le financement et le dynamisme des entreprises
    const alive = s.firms.filter(f => !f.dead);
    if (alive.filter(f => f.stage === 'startup').length < 6 && rand(s) < clamp(0.25 + 1.5 * (fin - 0.5) + 1.0 * dI(s, 'entreprises'), 0.05, 0.6)) {
      const sec = pickWeighted(s, ['numerique', 'pharma', 'energie', 'automobile', 'agriculture', 'aeronautique', 'finance', 'industrie'].map(x => [x, 0.4 + 3 * Math.max(-0.1, sectorDelta(s, x)) + (x === 'numerique' ? 0.5 * pe(s, 'tech') + 0.2 : 0) + (x === 'pharma' ? 0.5 * pe(s, 'pharma') : 0) + (x === 'energie' ? 0.4 * pe(s, 'renouvelables') : 0)]));
      const reg = pickWeighted(s, REGIONS.map(r => [r.id, r.pop * (r.id === 'capitale' ? 2 : 1)]));
      const f = { id: 'f' + (++s.firmUid), young: true, name: newFirmName(s, sec), sector: sec, stage: 'startup', jobs: 0.15 + rand(s) * 0.3, desc: `Jeune pousse née en ${quarterLabel(s.turn)}.`, reg: { [reg]: 1 }, owner: null, h: 0.5 + rand(s) * 0.15, up: 0, down: 0, born: s.turn, ev: null, cd: s.turn, hist: [], dead: null };
      s.firms.push(f); news(f, 'info', `naît dans la filière ${secLabel(sec)} (${REGIONS.find(r => r.id === reg).name}).`);
    }
    // implantations étrangères : un pays attractif attire les usines et les centres de recherche
    if (rand(s) < clamp((attr - 0.52) * 0.8, 0, 0.35)) {
      const o = pickWeighted(s, ['atlantique', 'orient', 'union', 'sud'].map(p => [p, (s.rel ? s.rel[p] : 0.5) * (POW[p] ? POW[p].trade + 0.1 : 0.2)]));
      const sec = pickWeighted(s, ['automobile', 'numerique', 'pharma', 'industrie', 'energie', 'aeronautique'].map(x => [x, 0.5 + 2 * Math.max(-0.1, sectorDelta(s, x)) + (x === 'automobile' ? 0.6 * pe(s, 'protectionnisme') : 0)]));
      const reg = pickWeighted(s, REGIONS.map(r => [r.id, r.pop * (1 + (REGION_ECO[r.id].u0 > 8 ? 0.5 : 0))]));
      const names = FOREIGN_NAMES[o] || ['Globex'];
      const f = { id: 'f' + (++s.firmUid), name: names[Math.floor(rand(s) * names.length)] + ' ' + ({ automobile: 'Motors', numerique: 'Digital', pharma: 'Pharma', industrie: 'Industries', energie: 'Energy', aeronautique: 'Aero' }[sec]), sector: sec, stage: 'foreign', origin: o, jobs: 2 + rand(s) * 5, desc: `Site ouvert en ${quarterLabel(s.turn)} par un groupe de ${POW[o].name}.`, reg: { [reg]: 1 }, owner: null, h: 0.6, up: 0, down: 0, born: s.turn, ev: null, cd: s.turn, hist: [], dead: null };
      s.firms.push(f); fx(`Implantation de ${f.name}`, { emploi: 0.003, economie: 0.002 }, 8); firmRegion(s, f, 0.025);
      news(f, 'good', `s’implante : ${nfmt(f.jobs)} emplois (${REGIONS.find(r => r.id === reg).name}).`, true);
    }
    s.firms = s.firms.filter(f => !f.dead || s.turn - f.dead < 8);
    { const T = firmTotals(s); s.firmHist = [...(s.firmHist || []), { turn: s.turn, attr, fin, inv: T.inv, res: T.res, licornes: T.licornes, ...firmCounts(s) }].slice(-40); }
  }
  const secLabel = id => { const x = SECTORS.find(y => y.id === id); return x ? (x.short || x.name).toLowerCase() : id; };
  const nfmt = k => k >= 1 ? Math.round(k) + ' 000' : Math.round(k * 1000) + '';

  // comptes de chaque entreprise : chiffre d'affaires, résultat, investissement, export, valeur
  const PROD = { energie: 400, automobile: 350, aeronautique: 300, finance: 250, industrie: 280, agriculture: 300, pharma: 400, numerique: 250, btp: 150, tourisme: 90, public: 100, services: 100 };
  const EXPORT_SHARE = { startup: 0.1, eti: 0.25, champion: 0.45, multi: 0.7, foreign: 0.4 };
  function firmAccounts(s, f) {
    const ca = f.jobs * (PROD[f.sector] || 200) / 1000 * (0.8 + 0.4 * f.h) * (f.stage === 'multi' ? 2.5 : 1);
    const margin = f.stage === 'startup' ? clamp(-0.4 + 0.5 * f.h, -0.4, 0.1) : clamp(-0.1 + 0.3 * f.h, -0.12, 0.2);
    const res = ca * margin;
    const inv = ca * (0.03 + 0.1 * Math.max(0, f.h - 0.3)) + (f.stage === 'startup' ? f.jobs * 0.08 * (0.5 + financing(s)) : 0);
    const young = f.stage === 'startup' || (f.stage === 'eti' && (f.young || f.born > 0));
    const valo = young ? Math.max(0, ca * 3 * (1 + 3 * (f.h - 0.5)) * (0.5 + financing(s)) + (f.stage === 'startup' ? f.jobs * 0.4 : 0)) : null;
    const state = (f.state && s.levEff && s.levEff[f.state] >= 50) ? s.levEff[f.state] / 100 : f.owner === 'etat' ? 0.5 : 0;
    return { ca, margin, res, inv, exp: EXPORT_SHARE[f.stage], valo, licorne: valo != null && valo >= 1, state };
  }
  function firmTotals(s) {
    const al = (s.firms || []).filter(f => !f.dead), a = al.map(f => ({ f, x: firmAccounts(s, f) }));
    const sum = k => a.reduce((t, y) => t + y.x[k], 0);
    const div = a.reduce((t, y) => t + (y.x.state ? y.x.res * y.x.state * (y.x.res > 0 ? 0.5 : 1) : 0), 0);
    return { ca: sum('ca'), res: sum('res'), profits: a.reduce((t, y) => t + Math.max(0, y.x.res), 0), inv: sum('inv'), licornes: a.filter(y => y.x.licorne).length, div, nat: a.filter(y => y.f.stage !== 'foreign').reduce((t, y) => t + Math.max(0, y.x.res), 0) };
  }
  // ce que le tissu d'entreprises change au pays, durablement
  function firmAggParts(s) {
    if (!s.firms || !s.firm0) return [];
    const c = firmCounts(s), c0 = s.firm0, out = [];
    const big = (c.champion + c.multi) - (c0.champion + c0.multi);
    if (big) { out.push(['exportations', 'Champions nationaux', 0.012 * big]); out.push(['innovation', 'Champions nationaux', 0.008 * big]); }
    const fj = c.foreignJobs / Math.max(1, c0.foreignJobs) - 1;
    if (Math.abs(fj) > 0.01) { out.push(['emploi', 'Entreprises étrangères implantées', 0.03 * fj]); out.push(['competitivite', 'Entreprises étrangères implantées', 0.02 * fj]); }
    const st = c.startup + c.eti - c0.startup - c0.eti;
    if (st) { out.push(['innovation', 'Jeunes pousses et entreprises en croissance', 0.004 * st]); out.push(['entreprises', 'Jeunes pousses et entreprises en croissance', 0.005 * st]); }
    if (s.firmT0) { const T = firmTotals(s), di = T.inv / Math.max(1, s.firmT0.inv) - 1; if (Math.abs(di) > 0.01) { out.push(['economie', 'Investissement des entreprises', 0.05 * clamp(di, -0.6, 0.6)]); out.push(['innovation', 'Investissement des entreprises', 0.03 * clamp(di, -0.6, 0.6)]); }
      const dl = T.licornes - s.firmT0.licornes; if (dl) out.push(['innovation', 'Licornes', 0.006 * dl]); }
    return out;
  }
  function firmStats(s) {
    if (!s.firms) return [];
    return s.firms.map(f => ({ ...f, acc: firmAccounts(s, f), stageName: STAGES[f.stage], owner: f.owner || ((f.state && s.levEff[f.state] >= 50) ? 'etat' : null), parts: f.dead ? [] : firmParts(s, f).sort((a, b) => Math.abs(b.value) - Math.abs(a.value)), regs: regNames(f) }));
  }
  function firmEconomy(s) {
    return { attr: attractiveness(s), attrParts: attractParts(s), fin: financing(s), finParts: financeParts(s), counts: firmCounts(s), counts0: s.firm0, hist: s.firmHist || [], news: s.firmNews || [], tot: firmTotals(s), tot0: s.firmT0, isF: profitFactor(s) };
  }
  // --------------------------------------------------------------------------- grand dessein
  const INDUSTRY = ['industrie', 'automobile', 'aeronautique', 'pharma', 'energie'];
  function desseinValue(s, id) {
    const D_ = DESS[id]; if (!D_ || !s.u0) return 0;
    if (D_.metric === 'industryJobs') { const r = sectorStats(s).rows.filter(x => INDUSTRY.includes(x.id)); return (r.reduce((a, x) => a + x.jobs, 0) / r.reduce((a, x) => a + x.jobs0, 0) - 1) * 100; }
    if (D_.metric === 'emissionsCut') return (1 - emissions(s).value / (s.em0 || emissions(s).value)) * 100;
    if (D_.metric === 'unemploymentCut') return (s.u0 - econStats(s).unemployment) * 100;
    if (D_.metric === 'debtCut') return ((s.debtRatio0 ?? s.debt / s.gdp) - s.debt / s.gdp) * 100;
    if (D_.metric === 'povertyCut') return (s.inc0 ? s.inc0.poverty : 14) - incomes(s).poverty;
    return 0;
  }
  function desseinStatus(s) {
    if (!s.dessein) return null;
    const D_ = DESS[s.dessein.id], k = s.dessein.results.length;
    return { ...D_, value: desseinValue(s, D_.id), goal: D_.goals[Math.min(k, D_.goals.length - 1)], step: k, done: k >= D_.goals.length, deadline: s.electionTurn, results: s.dessein.results };
  }
  // à chaque élection, l'étape du grand dessein est jugée : tenue, elle mobilise ; manquée, elle se paie
  function desseinMilestone(s, extra) {
    const st = desseinStatus(s); if (!st || st.done) return null;
    const ok = st.value >= st.goal - 1e-9;
    s.dessein.results.push({ turn: s.turn, goal: st.goal, value: st.value, ok });
    st.groups.forEach(g => { extra[g] = (extra[g] || 0) + (ok ? 0.04 : -0.03); });
    if (ok) { s.capital = clamp(s.capital + 8, 0, CAP_MAX); s.ind.confiance = clamp(s.ind.confiance + 0.02, 0, 1); }
    else s.ind.confiance = clamp(s.ind.confiance - 0.015, 0, 1);
    log(s, ok ? 'bonus' : 'crise', `Grand dessein « ${st.name} » : ${ok ? 'étape franchie' : 'étape manquée'} (${round(st.value, 1)}${st.unit} pour un objectif de ${st.goal}).`);
    return { name: st.name, unit: st.unit, goal: st.goal, value: st.value, ok };
  }
  // --------------------------------------------------------------------------- acteurs de la société
  function ruralSvc(s) { const re = regionEco(s); const r = REGIONS.map((x, k) => [REGION_ECO[x.id].rural, re[k].svc]).filter(x => x[0] > 0.5); return r.reduce((a, x) => a + x[1], 0) / Math.max(1, r.length); }
  function emRatio(s) { return emissions(s).value / emissionsTarget(s); }
  // ce que chaque acteur pense de votre politique, chiffré
  function actorParts(s, A) {
    const st = s.indStart || {}, out = [];
    Object.entries(A.pol || {}).forEach(([id, w]) => { const ref = (s.polRef || {})[id] ?? POL[id].start, v = w * (0.35 * (s.pol[id] - POL[id].start) + 0.65 * (s.pol[id] - ref)) * 2.5; if (Math.abs(v) > 0.005) out.push({ label: POL[id].name, id, value: v }); });
    Object.entries(A.lev || {}).forEach(([id, w]) => { const l = LEV[id]; if (!l || !s.levEff) return; const v = w * (s.levEff[id] - l.start); if (Math.abs(v) > 0.005) out.push({ label: l.name, id: l.host, value: v }); });
    Object.entries(A.ind || {}).forEach(([k, w]) => { const v = w * (s.ind[k] - (st[k] ?? IND[k].start)) * 1.8; if (Math.abs(v) > 0.005) out.push({ label: IND[k].name, ind: k, value: v }); });
    if (A.emissions && s.emRatio0) { const v = -A.emissions * (emRatio(s) - s.emRatio0); if (Math.abs(v) > 0.005) out.push({ label: 'Émissions au regard de la trajectoire', value: v }); }
    if (A.rural && s.u0 !== undefined) { const v = A.rural * (ruralSvc(s) - 1); if (Math.abs(v) > 0.005) out.push({ label: 'Services publics des territoires ruraux', value: v }); }
    return out;
  }
  function actorSat(s, A) { return clamp(actorParts(s, A).reduce((a, p) => a + p.value, 0), -1, 1); }
  function actorsInit(s) { s.actors = Object.fromEntries(ACTORS.map(A => [A.id, { m: 0, str: A.str, cd: -99, act: null }])); s.emRatio0 = emRatio(s); }
  // pression d'un acteur sur un texte : ce qu'il gagne ou perd, en direction et en force
  function actorStance(A, policyId, dPol, ch) {
    let v = (A.pol && A.pol[policyId] || 0) * dPol * 2.5;
    (ch || []).forEach(x => { const w = A.lev && A.lev[x.id]; if (w) v += w * (x.to - x.from); });
    return clamp(v, -1, 1);
  }
  function lobbying(s, ideo, policyId, dPol, ch, senate) {
    if (!s.actors) return 0;
    return ACTORS.reduce((a, A) => { const st = actorStance(A, policyId, dPol, ch); if (!st) return a; const al = senate && A.senate ? 0.5 : Math.max(0, similarity(ideo, A.ally)); return a + st * s.actors[A.id].str * al * 2; }, 0);
  }
  function actorMvt(s, movement) {
    if (!s.actors) return 0;
    return ACTORS.reduce((a, A) => { const x = s.actors[A.id].act; if (!x || !x.mvt) return a; if (A.id === 'agricole' && movement !== 'agriculteurs') return a; if (A.id === 'syndicats' && movement === 'agriculteurs') return a; return a + x.mvt * s.actors[A.id].str; }, 0);
  }
  function actorSenate(s) { if (!s.actors) return 0; return ACTORS.reduce((a, A) => { const x = s.actors[A.id].act; return a + (x && x.senate ? x.senate * s.actors[A.id].str * 2 : 0); }, 0); }
  function actorsTurn(s, report) {
    if (!s.actors) actorsInit(s);
    const ev = (kind, title, text) => (report.events = report.events || []).push({ kind, title, text, cost: 0 });
    ACTORS.forEach(A => {
      const st = s.actors[A.id], sat = actorSat(s, A);
      st.m += (sat - st.m) * 0.35;
      st.str = clamp(st.str + (A.str - st.str) * 0.02, 0.15, 1);
      if (st.act && s.turn >= st.act.until && A.id !== 'ong') {
        if (st.act.kind === 'low') {
          if (sat >= st.act.sat0 + 0.08) { st.str = clamp(st.str + 0.12, 0.15, 1); log(s, 'crise', `${A.name} obtiennent gain de cause et sortent renforcés.`); }
          else { st.str = clamp(st.str - 0.06, 0.15, 1); log(s, 'info', `${A.name} : le mouvement s’essouffle sans avoir obtenu ce qu’ils voulaient.`); }
        }
        st.act = null; st.cd = s.turn;
      }
      if (st.act || s.turn - st.cd < 6) return;
      if (A.low && st.m < -0.2 && (A.id !== 'ong' || emRatio(s) > 1.03) && rand(s) < clamp((-st.m - 0.15) * st.str * 1.5, 0, 0.5)) {
        st.act = { kind: 'low', id: A.low.id, name: A.low.name, since: s.turn, until: s.turn + Math.max(1, A.low.turns), sat0: sat, fx: A.low.fx, mvt: A.low.mvt, senate: A.low.senate };
        if (A.low.region) REGIONS.forEach(r => { if (REGION_ECO[r.id].rural > 0.5) s.regionTemp[r.id] = (s.regionTemp[r.id] || 0) + A.low.region * 2; });
        if (A.id === 'ong') { s.court = { stage: 'instruction', since: s.turn }; st.act.until = s.turn + 999; }
        log(s, 'crise', `${A.low.name} : ${A.low.text}`); ev('actor_' + A.low.id, A.low.name, A.low.text);
      } else if (A.high && st.m > 0.25 && rand(s) < 0.3) {
        st.act = { kind: 'high', id: A.high.id, name: A.high.name, since: s.turn, until: s.turn + A.high.turns, sat0: sat, fx: A.high.fx, mvt: A.high.mvt, senate: A.high.senate };
        log(s, 'bonus', `${A.high.name} : ${A.high.text}`); ev('actor_' + A.high.id, A.high.name, A.high.text);
      }
    });
    // le procès climatique : instruction, jugement, astreinte jusqu'au retour sur la trajectoire
    const c = s.court;
    if (c) {
      const r = emRatio(s), sc = s.gdp / GDP0;
      if (c.stage === 'instruction' && s.turn - c.since >= 4) {
        if (r > 1) { c.stage = 'condamne'; c.until = s.turn + 12; c.fine = 1.5; c.em = emissions(s).value; c.since = s.turn; log(s, 'crise', 'Le tribunal condamne l’État pour inaction climatique : il doit revenir sur sa trajectoire d’émissions, sous astreinte.'); ev('actor_condamnation', 'L’État condamné pour inaction climatique', 'Tant que les émissions dépassent la trajectoire votée, l’État paie une astreinte chaque trimestre.'); s.ind.confiance = clamp(s.ind.confiance - 0.015, 0, 1); }
        else { log(s, 'bonus', 'Le tribunal juge que l’État respecte sa trajectoire climatique : les ONG sont déboutées.'); s.court = null; s.actors.ong.act = null; s.actors.ong.cd = s.turn; s.actors.ong.str = clamp(s.actors.ong.str - 0.08, 0.15, 1); }
      } else if (c.stage === 'condamne') {
        // le juge fixe une trajectoire de redressement : −3 % d'emblée, puis −5 % par an à partir du niveau du jugement
        const path = (c.em || emissions(s).value) * 0.97 * Math.pow(0.95, (s.turn - (c.since || s.turn)) / 4), ok = r <= 1 || emissions(s).value <= path;
        c.path = path; c.okq = ok ? (c.okq || 0) + 1 : 0;
        if (c.okq >= 2) { log(s, 'bonus', 'Les émissions suivent la trajectoire fixée par le juge depuis six mois : la condamnation est levée.'); (report.events = report.events || []).push({ kind: 'actor_court_ok', title: 'Condamnation climatique levée', text: 'L’État a respecté la trajectoire de baisse des émissions imposée par le tribunal.', cost: 0 }); s.court = null; s.actors.ong.act = null; s.actors.ong.cd = s.turn; s.actors.ong.str = clamp(s.actors.ong.str - 0.05, 0.15, 1); }
        else if (!ok) { s.debt += c.fine * sc; s.ind.confiance = clamp(s.ind.confiance - 0.003, 0, 1); if (s.turn >= c.until && c.fine < 6) { c.fine *= 2; c.until = s.turn + 8; log(s, 'crise', `Le juge double l’astreinte climatique : ${round(c.fine * 4, 0)} Md€ par an tant que la trajectoire n’est pas tenue.`); } }
      }
    }
  }
  function actorStats(s) {
    if (!s.actors) return [];
    return ACTORS.map(A => { const st = s.actors[A.id], parts = actorParts(s, A).sort((a, b) => a.value - b.value);
      return { id: A.id, name: A.name, short: A.short, icon: A.icon, m: st.m, str: st.str, act: st.act, grief: parts.filter(p => p.value < -0.02).slice(0, 3), likes: parts.filter(p => p.value > 0.02).reverse().slice(0, 2),
        wants: Object.entries(A.pol || {}).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).slice(0, 4).map(([id, w]) => ({ id, up: w > 0 })) }; });
  }

  // --------------------------------------------------------------------------- le temps qui use : exigences croissantes et grandes crises
  // les électeurs s'habituent aux progrès (leur exigence monte), et ne pardonnent pas les reculs
  function expectTurn(s) {
    if (!s.expect) s.expect = { ...s.indStart };
    if (s.turn < 4) return;
    INDICATORS.forEach(i => { const k = i.id, e = s.expect[k] ?? s.ind[k]; s.expect[k] = e + (s.ind[k] - e) * (s.ind[k] > e ? 0.07 : 0.04); });
  }
  const BIG_CRISES = [
    { id: 'krach', title: 'Krach financier mondial', text: 'Les bourses s’effondrent, les banques ne se prêtent plus entre elles. L’économie mondiale entre en récession.', w: s => 1 + 3 * Math.max(0, 0.5 - s.ind.finance), apply: (s, k) => { s.macro.cycle -= 0.55 * k; s.ind.finance = clamp(s.ind.finance - 0.05 * k, 0.01, 0.99); s.ind.confiance = clamp(s.ind.confiance - 0.03 * k, 0.01, 0.99); } },
    { id: 'energie_guerre', title: 'Guerre et choc énergétique', text: 'Une guerre aux portes de l’Union fait flamber le gaz et le pétrole pour de longs mois.', w: s => 1 + 3 * Math.max(0, 1 - s.eff.nucleaire - s.eff.renouvelables + 0.2) + 2 * Math.max(0, 0.5 - (s.rel ? s.rel.orient : 0.5)), apply: (s, k) => { s.macro.energy = Math.max(s.macro.energy || 0, 0.035 * k); s.macro.energyTurns = 8; s.ind.securite = clamp(s.ind.securite - 0.02, 0.01, 0.99); } },
    { id: 'dette_crise', title: 'Crise de la dette en Europe', text: 'Les marchés doutent des pays les plus endettés : les taux s’envolent, les agences dégradent à tour de bras.', w: s => Math.max(0, (s.debt / s.gdp - 0.9) * 6), apply: (s, k) => { s.ratePremiums.push({ value: 0.012 * k, turns: 8 }); s.ind.confiance = clamp(s.ind.confiance - 0.02 * k, 0.01, 0.99); } },
    { id: 'migrations', title: 'Exode depuis le Sud', text: 'Guerres et sécheresses jettent des centaines de milliers de personnes sur les routes vers l’Europe.', w: s => 1 + 2 * Math.max(0, 0.55 - (s.rel ? s.rel.sud : 0.5)), apply: (s, k) => { if (s.demo && s.demo.stock) addMigrants(s, 'sud', 'hum', 0.15 * k); s.ind.cohesion = clamp(s.ind.cohesion - 0.03 * k, 0.01, 0.99); } },
    { id: 'rupture_ia', title: 'Rupture de l’intelligence artificielle', text: 'Une nouvelle génération d’IA remplace des millions d’emplois de bureau en quelques mois, et enrichit ceux qui la maîtrisent.', w: s => 1, apply: (s, k) => { s.macro.ai = Math.min(0.9, (s.macro.ai ?? 0.15) + 0.12 * k); s.ind.emploi = clamp(s.ind.emploi - 0.03 * k, 0.01, 0.99); s.ind.egalite = clamp(s.ind.egalite - 0.02 * k, 0.01, 0.99); } }
  ];
  function bigCrisisTurn(s, report) {
    if (s.forecast || s.noRandom) return;
    if (s.bigNext === undefined) s.bigNext = 10 + Math.floor(rand(s) * 7);
    if (s.turn === s.bigNext - 2 && !s.bigWarn) { s.bigWarn = true; log(s, 'crise', 'Les économistes et les services de renseignement s’inquiètent : une crise majeure menace dans les prochains mois. Les pays solides la traverseront mieux.'); (report.events = report.events || []).push({ kind: 'big_warn', title: 'Nuages à l’horizon', text: 'Une crise majeure menace dans les prochains mois. Dette, dépendance au gaz, banques fragiles, relations tendues : chaque faiblesse sera exploitée.', cost: 0 }); memo(s, report, { from: 'economie', office: 'Cellule de prospective', level: 'confidentiel', subject: 'Une crise majeure se prépare', lines: ['Les signaux s’accumulent : économistes, banques centrales et services de renseignement anticipent un choc majeur dans les six prochains mois.', 'Nous ignorons encore sa nature exacte. Les pays qui l’aborderont avec une dette maîtrisée, une énergie sûre, des banques solides et de bonnes relations avec leurs partenaires en souffriront beaucoup moins.'], figs: [['Dette publique', Math.round(s.debt / s.gdp * 100) + ' % du PIB', s.debt / s.gdp > 1 ? 'bad' : ''], ['Croissance', fpM(s.macro.growth || 0), (s.macro.growth || 0) < 0.008 ? 'bad' : '']], recs: [{ label: 'Préparer le budget', action: 'view', id: 'budget', why: 'Se ménager des marges avant le choc.' }, { label: 'Voir les risques', action: 'view', id: 'pays', why: 'Points chauds du pays.' }] }); }
    if (s.turn < s.bigNext) return;
    const k = Math.min(2, 1 + 0.08 * s.turn / 4);
    const C = pickWeighted(s, BIG_CRISES.map(c => [c, c.w(s)]));
    C.apply(s, k);
    s.bigNext = s.turn + 12 + Math.floor(rand(s) * 7); s.bigWarn = false; s.bigLast = { id: C.id, turn: s.turn };
    log(s, 'crise', `${C.title} : ${lcw(C.text)}`);
    memo(s, report, { from: 'economie', office: 'Cellule interministérielle de crise', level: 'urgent', subject: C.title, lines: [C.text, k > 1.2 ? 'Le monde est plus instable qu’au début de votre mandat : le choc est plus violent.' : 'Le choc touchera l’activité, l’emploi et les comptes publics dans les trimestres qui viennent.', 'Le pays attend de l’exécutif qu’il protège les plus exposés sans perdre le contrôle des finances.'], figs: [['Intensité du choc', k > 1.4 ? 'très forte' : k > 1.15 ? 'forte' : 'sérieuse', 'bad']], recs: [{ label: 'Mesures de crise', action: 'view', id: 'plateau', why: 'Plan d’urgence, union nationale, mesures exceptionnelles.' }] });
    (report.events = report.events || []).push({ kind: 'big_' + C.id, title: C.title, text: C.text + (k > 1.2 ? ' Le monde est plus instable qu’au début de votre mandat : le choc est plus violent.' : ''), cost: 0 });
  }
  // --------------------------------------------------------------------------- le temps long : ce qui n'arrive qu'au mandat suivant
  const LEGACY = [
    { id: 'edu', label: 'Générations mieux formées (choix d’il y a trois à sept ans)', from: 12, to: 28, input: s => pe(s, 'ecoles') + 0.8 * pe(s, 'universites') + 0.5 * pe(s, 'creches'), fx: { competitivite: 0.12, innovation: 0.1, emploi: 0.05, mobilite: 0.08 } },
    { id: 'rd', label: 'Découvertes issues de la recherche d’il y a deux à cinq ans', from: 8, to: 20, input: s => pe(s, 'recherche') + 0.5 * pe(s, 'startups'), fx: { innovation: 0.12, tech: 0.08, medicaments: 0.06 } },
    { id: 'adapt', label: 'Ouvrages d’adaptation au climat entrés en service', from: 6, to: 16, input: s => pe(s, 'adaptation'), fx: { climat: 0.15, agriculture: 0.03 } }
  ];
  function legacyValue(s, L) {
    const h = s.legacyIn || []; let sum = 0;
    for (let k = L.from; k <= L.to; k++) { const x = h[h.length - k]; if (x) sum += x[L.id] || 0; }
    return sum / (L.to - L.from + 1);
  }
  // le regard des historiens : chaque réforme jugée sur ses effets durables, pas sur sa popularité du moment
  function reformEffect(s, r) {
    const p = POL[r.pid], d = r.to - r.from, sc = s.gdp / GDP0;
    let v = Object.entries(p.fx).reduce((a, [k, w]) => a + w * d, 0);
    (r.levers || []).forEach(x => { const l = LEV[x.id]; if (!l || l.opts) return; v += Object.values(l.fx || {}).reduce((a, w) => a + w * (x.to - x.from), 0); v += 0.003 * (l.money || 0) * (x.to - x.from) * sc; });
    v += 0.003 * (p.cost ? -p.cost * d * sc : p.revenue ? p.revenue * d * sc : 0);
    // ce qui ne se voit qu'après des années : écoles, recherche, adaptation
    const LW = { ecoles: ['edu', 1], universites: ['edu', 0.8], creches: ['edu', 0.5], recherche: ['rd', 1], startups: ['rd', 0.5], adaptation: ['adapt', 1] }[r.pid];
    if (LW) { const L = LEGACY.find(x => x.id === LW[0]); v += 1.5 * LW[1] * d * Object.values(L.fx).reduce((a, b) => a + b, 0); }
    return v;
  }
  function historyVerdict(s) {
    const merged = {};
    (s.reforms || []).forEach(r => { const k = r.pid; if (!merged[k]) merged[k] = { ...r, levers: [...(r.levers || [])] }; else { merged[k].to = r.to; merged[k].pop += r.pop; merged[k].levers.push(...(r.levers || [])); } });
    const list = Object.values(merged).map(r => ({ pid: r.pid, name: POL[r.pid].name, from: r.from, to: r.to, pop: r.pop, effect: reformEffect(s, r), turn: r.turn })).filter(r => Math.abs(r.effect) > 0.004 || Math.abs(r.pop) > 0.002);
    const brave = list.filter(r => r.pop < -0.001 && r.effect > 0.01).sort((a, b) => b.effect - a.effect).slice(0, 3);
    const bill = list.filter(r => r.pop > 0.001 && r.effect < -0.01).sort((a, b) => a.effect - b.effect).slice(0, 2);
    const fc = forecast(s, 20), a = fc[0], z = fc[fc.length - 1];
    const indD = INDICATORS.reduce((x, i) => x + s.ind[i.id] - (s.indStart ? s.indStart[i.id] : i.start), 0) / INDICATORS.length;
    const debtD = s.debt / s.gdp - (s.debtRatio0 ?? s.debt / s.gdp);
    const ds = desseinStatus(s), dOk = ds ? ds.results.filter(r => r.ok).length : 0, dKo = ds ? ds.results.filter(r => !r.ok).length : 0;
    const score = indD * 10 - debtD * 2 + (z.growth - 1.2) * 0.3 - (z.unemp - 7.5) * 0.15 + brave.length * 0.15 - bill.length * 0.15 + 0.3 * dOk - 0.2 * dKo;
    const text = score > 0.6 ? 'Les historiens retiennent un mandat qui a transformé le pays : beaucoup de ses choix ne se sont révélés payants qu’après son départ.'
      : score > 0.15 ? 'Un bilan honorable : le pays sort plus solide qu’il n’était, même si tout n’a pas été réglé.'
      : score > -0.3 ? 'Un mandat de gestion : peu de ruptures, peu de dégâts, et des problèmes de fond transmis aux successeurs.'
      : 'Les historiens sont sévères : le pays a reculé, et l’ardoise laissée pèse encore des années plus tard.';
    const dText = ds ? (dOk && !dKo ? `Son grand dessein, « ${ds.name.toLowerCase()} », restera attaché à son nom : ${round(ds.value, 1)}${ds.unit} au moment de son départ.` : dOk ? `Son grand dessein, « ${ds.name.toLowerCase()} », n’a été tenu qu’en partie (${round(ds.value, 1)}${ds.unit}).` : `Son grand dessein, « ${ds.name.toLowerCase()} », est resté un slogan (${round(ds.value, 1)}${ds.unit}).`) : '';
    return { brave, bill, now: a, later: z, years: (fc.length - 1) / 4, text: dText ? dText + ' ' + text : text, score };
  }
  // --------------------------------------------------------------------------- préoccupations des électeurs
  // plus un sujet préoccupe, plus il pèse dans le jugement des électeurs
  function issueFactor(s, id) { if (!id || !s.sal || !s.sal0) return 1; return clamp(1 + 3.5 * (s.sal[id] - s.sal0[id]), 0.6, 2.2); }
  function issuePulls(s) {
    const st = s.indStart || {}, M_ = s.macro || {}, d = k => Math.max(0, (st[k] ?? 0.5) - s.ind[k]);
    const u = clamp(0.075 + (0.5 - s.ind.emploi) * 0.25, 0.025, 0.3);
    return {
      pouvoir_achat: [['Inflation', 4 * Math.max(0, (M_.infl || 0.02) - 0.025)], ['Pouvoir d’achat en recul', 1.5 * d('pouvoir_achat')]],
      emploi: [['Chômage en hausse', 3 * Math.max(0, u - (s.u0 ?? 0.075))], ['Économie en recul', 1.0 * d('economie')]],
      securite: [['Insécurité en hausse', 1.5 * d('securite')]],
      sante: [['Hôpital dégradé', s.svc ? 1.2 * Math.max(0, 1 - s.svc.hopital) : 0], ['Santé publique en recul', 1.0 * d('sante')]],
      environnement: [['Environnement dégradé', 1.0 * d('environnement')]],
      immigration: [['Cohésion fragilisée', 1.2 * d('cohesion')]],
      dette: [['Dette en hausse', 0.5 * Math.max(0, s.debt / s.gdp - (s.debtRatio0 ?? s.debt / s.gdp))], ['Note dégradée', 0.04 * Math.max(0, (M_.rating || 0) - (M_.rating0 ?? M_.rating ?? 0))]],
      logement: [['Logements trop chers', M_.hp ? 0.004 * Math.max(0, housingReal(s) - 100) : 0]],
      education: [['École en recul', 1.0 * d('education')]],
      inegalites: [['Inégalités en hausse', 1.2 * d('egalite')]]
    };
  }
  function issueBase() { const t = ISSUES.reduce((a, i) => a + i.base, 0); return Object.fromEntries(ISSUES.map(i => [i.id, i.base / t])); }
  function concernsTurn(s, report) {
    if (!s.sal) { s.sal0 = issueBase(); s.sal = { ...s.sal0 }; s.buzz = {}; }
    const buzz = s.buzz;
    Object.keys(buzz).forEach(k => { buzz[k].v *= 0.6; if (buzz[k].v < 0.01) delete buzz[k]; });
    const kinds = [...(report.events || []).map(e => [e.kind, e.title]), ...(report.newSituations || []).map(id => ['sit_' + id, SIT[id] ? SIT[id].name : id])];
    kinds.forEach(([kd, title]) => Object.entries(ISSUE_EVENTS[kd] || {}).forEach(([iss, v]) => {
      const amp = 1 + 0.3 * MEDIA.filter(m => (ISSUE_MEDIA[m.id] || []).includes(iss)).length;
      buzz[iss] = { v: (buzz[iss] ? buzz[iss].v : 0) + v * amp, why: title || kd, media: MEDIA.filter(m => (ISSUE_MEDIA[m.id] || []).includes(iss)).map(m => m.id) };
    }));
    const pulls = issuePulls(s), base = s.sal0;
    const tgt = Object.fromEntries(ISSUES.map(i => [i.id, base[i.id] + pulls[i.id].reduce((a, p) => a + p[1], 0) + (buzz[i.id] ? buzz[i.id].v : 0)]));
    const T = Object.values(tgt).reduce((a, b) => a + b, 0);
    const prevTop = topIssue(s);
    ISSUES.forEach(i => { s.sal[i.id] += (tgt[i.id] / T - s.sal[i.id]) * 0.35; });
    const S_ = Object.values(s.sal).reduce((a, b) => a + b, 0); ISSUES.forEach(i => { s.sal[i.id] /= S_; });
    s.salHist = [...(s.salHist || []), { ...s.sal }].slice(-8);
    const top = topIssue(s);
    if (top !== prevTop) { log(s, 'info', `Ce qui préoccupe le plus les électeurs désormais : ${ISSUE[top].name.toLowerCase()}.`); report.topIssue = top; }
  }
  const ISSUE = Object.fromEntries(ISSUES.map(i => [i.id, i]));
  function topIssue(s) { return s.sal ? Object.entries(s.sal).sort((a, b) => b[1] - a[1])[0][0] : null; }
  function concerns(s) {
    if (!s.sal) return [];
    const pulls = issuePulls(s), old = s.salHist && s.salHist.length >= 5 ? s.salHist[s.salHist.length - 5] : null;
    return ISSUES.map(i => ({ ...i, share: s.sal[i.id], share0: s.sal0[i.id], yearAgo: old ? old[i.id] : null, factor: issueFactor(s, i.id),
      why: [...pulls[i.id].filter(p => p[1] > 0.004).map(p => p[0]), ...(s.buzz && s.buzz[i.id] ? [s.buzz[i.id].why] : [])],
      media: s.buzz && s.buzz[i.id] ? s.buzz[i.id].media : [],
      groups: GROUPS.map(g => ({ id: g.id, w: i.id === 'dette' ? (DEBT_SENS[g.id] || 0) : i.inds.reduce((a, k) => a + (g.w[k] || 0), 0) })).filter(x => x.w > 0.05).sort((a, b) => b.w - a.w).slice(0, 4).map(x => x.id) }))
      .sort((a, b) => b.share - a.share);
  }
  // --------------------------------------------------------------------------- guerres commerciales et accords par filière
  const TS_IND = { agri: 'agriculture', pharma: 'medicaments', numerique: 'tech', aeronautique: 'aeronautique', automobile: 'automobile', industrie: 'industrie', energie: 'energie', finance: 'finance', tourisme: 'tourisme' };
  const TS_NAME = { agri: 'agriculture', pharma: 'médicaments', numerique: 'numérique', aeronautique: 'aéronautique', automobile: 'automobile', industrie: 'luxe et industrie', energie: 'énergie', finance: 'banque et assurance', tourisme: 'tourisme' };
  const powerShare = id => 1.5 * (POW[id] ? POW[id].trade : 0.1);
  // ce qui, chez vous, irrite chaque puissance au point de riposter
  function provocation(s, pid) {
    let v = 1.0 * (s.pol.protectionnisme - POL.protectionnisme.start);
    if (pid === 'atlantique' && s.geo) v += 12 * Math.max(0, natoGap(s) - 0.003) + (s.euLaws && s.euLaws.taxe_numerique ? 0.06 : 0) - (s.geo.gas === 'usa' ? 0.04 : 0);
    if (pid === 'atlantique') v += 0.04 * Math.max(-3, (s.levEff.taxe_numerique ?? LEV.taxe_numerique.start) - LEV.taxe_numerique.start) + 0.002 * ((s.levEff.douane_ve ?? 10) - 10) + (s.lev.accords === 2 ? 0.1 : 0);
    if (pid === 'orient') v += 0.005 * ((s.levEff.douane_ve ?? 10) - 10);
    if (pid === 'sud') v += (s.lev.accords === 2 ? 0.15 : 0);
    v += 0.08 * (s.levEff.made_in || 0);
    v -= 0.15 * activeDeals(s).filter(d => DEAL[d.id].power === pid).reduce((a, d) => a + d.ramp, 0);
    if (s.pw && s.pw.app && s.pw.app[pid] && !s.pw.app[pid].won) v += 0.5 * s.pw.app[pid].tariff;
    return v;
  }
  const dealRamp = d => d.ramp;
  function activeDeals(s) { return LEVERS.filter(l => l.deal && s.levEff && s.levEff[l.id] > 0.01).map(l => ({ id: l.deal, lever: l.id, host: l.host, ramp: clamp(s.levEff[l.id], 0, 1), state: 'actif' })); }
  // Md€ en plus ou en moins par filière : accords et représailles
  function tradeExtras(s) {
    const sc = s.gdp / GDP0, exp = {}, imp = {}, loss = {};
    activeDeals(s).forEach(d => { const D_ = DEAL[d.id], r = dealRamp(d); exp[D_.get.sector] = (exp[D_.get.sector] || 0) + D_.get.exp * sc * r; imp[D_.give.sector] = (imp[D_.give.sector] || 0) + D_.give.imp * sc * r; });
    (s.retal || []).forEach(x => { const base = (TRADE_SECT.find(t => t.id === x.sector) || { e: 0 }).e * sc; loss[x.sector] = (loss[x.sector] || 0) + base * powerShare(x.power) * x.level; });
    const sum = o => Object.values(o).reduce((a, b) => a + b, 0);
    if (s.grid && s.grid.share0) { const G = gridState(s); imp.energie = (imp.energie || 0) + G.impMd; }
    (s.pwOpen || []).forEach(o => { if (o.until == null || o.until > s.turn) exp[o.sector] = (exp[o.sector] || 0) + o.exp * sc; });
    (s.pw && s.pw.accords || []).filter(a => a.goal === 'marches' && a.until > s.turn).forEach(a => { exp.industrie = (exp.industrie || 0) + 5 * a.k * sc; });
    Object.entries(filExports(s)).forEach(([k, v]) => { exp[k] = (exp[k] || 0) + v; });
    if (s.wp) { Object.entries(flowTotals(s).imp).forEach(([k, v]) => { imp[k] = (imp[k] || 0) + v; }); Object.entries(flowXTotals(s).exp).forEach(([k, v]) => { exp[k] = (exp[k] || 0) + v; }); }
    Object.entries((s.pw && s.pw.app) || {}).forEach(([pid, x]) => { const A = PW_ACT[pid]; if (A && x.tariff > 0) imp.industrie = (imp.industrie || 0) - 0.4 * x.tariff * (((CUR && CUR.imp) || 0.33) * GDP0 * sc) * A.imp; });
    return { exp, imp, loss, expT: sum(exp) - sum(loss), impT: sum(imp) };
  }
  // --------------------------------------------------------------------------- notes de cabinet : quand quelque chose de grave arrive, un ministre vous écrit
  // { from: ministère, office, level (urgent | confidentiel | info), subject, lines, figs: [[libellé, valeur, ton]], recs: [{ label, action, id, why }] }
  function memo(s, report, m) {
    if (s.forecast || !report) return;
    report.memos = report.memos || [];
    if (report.memos.length >= 2 || report.memos.some(x => x.subject === m.subject)) return;
    const n = (s.memoN = (s.memoN || 0) + 1), x = { n, turn: s.turn, ...m };
    report.memos.push(x); s.memoLog = [x, ...(s.memoLog || [])].slice(0, 16);
  }
  const fmdM = v => (Math.abs(v) < 10 ? v.toFixed(1).replace('.', ',') : Math.round(v).toLocaleString('fr-FR')) + '\u00a0Md€';
  const fpM = v => (v * 100).toFixed(1).replace('.', ',') + ' %';
  const SEC_OF_TRADE = { agri: 'agriculture', industrie: 'industrie', automobile: 'automobile', aeronautique: 'aeronautique', pharma: 'pharma', energie: 'energie', numerique: 'numerique', tourisme: 'tourisme', finance: 'finance' };
  const POW_ART = { atlantique: ['Les États-Unis', 1], orient: ['La Chine', 0], sud: ['Les pays émergents', 1], union: ['L’Union européenne', 0] };
  function memoTrade(s, report, pid, sector, kind) {
    const [Nm, pl] = POW_ART[pid] || [POW[pid].name, 0], P = POW[pid], sc = s.gdp / GDP0, base = (TRADE_SECT.find(t => t.id === sector) || { e: 0 }).e * sc, share = powerShare(pid), loss = base * share * 0.25;
    const row = tradeSectors(s).find(r => r.id === sector), srow = sectorStats(s).rows.find(r => r.id === SEC_OF_TRADE[sector]);
    const jobs = srow && row && row.exp > 0 ? srow.jobs * 1e6 * clamp(loss / row.exp, 0, 1) * 0.5 : 0;
    const dealLev = LEVERS.find(l => l.deal && DEAL[l.deal].power === pid), hasDeal = activeDeals(s).some(d => DEAL[d.id].power === pid);
    if (kind === 'lift') return memo(s, report, { from: 'economie', office: 'Direction générale du Trésor', level: 'info', subject: `${Nm} ${pl ? 'lèvent leurs' : 'lève ses'} surtaxes`,
      lines: [`${Nm} ${pl ? 'renoncent' : 'renonce'} aux surtaxes qui frappaient notre filière ${TS_NAME[sector]}. Les commandes devraient reprendre dès le trimestre prochain.`, `Il serait opportun de consolider cette détente par un accord durable, avant qu’un nouvel incident ne relance la tension.`],
      figs: [['Ventes retrouvées', '+' + fmdM(loss) + ' par an', 'good'], ['Relation avec ' + P.name, Math.round(s.rel[pid] * 100) + ' / 100', '']],
      recs: dealLev && !hasDeal ? [{ label: 'Préparer un accord commercial', action: 'open-policy', id: dealLev.host, why: DEAL[dealLev.deal].get.label }] : [] });
    memo(s, report, { from: 'economie', office: 'Direction générale du Trésor', level: 'urgent', subject: kind === 'up' ? `Escalade commerciale : ${Nm.charAt(0).toLowerCase() + Nm.slice(1)} frappe${pl ? 'nt' : ''} une deuxième filière` : `${Nm} surtaxe${pl ? 'nt' : ''} nos exportations`,
      lines: [`${Nm} ${pl ? 'imposent' : 'impose'} une surtaxe de 25 % sur notre filière ${TS_NAME[sector]}, en réponse à nos propres mesures (${RETALIATION[pid].why}).`,
        `Nos exportateurs perdent leur compétitivité sur ce marché. Les premières annulations de commandes sont attendues dans les semaines qui viennent ; les régions qui vivent de cette filière seront les premières touchées.`,
        `Trois voies s’offrent à vous : négocier, riposter, ou amortir le choc. Une riposte expose à l’escalade ; retirer la mesure qui les a fâchés est le plus sûr moyen d’obtenir la levée.`],
      figs: [['Ventes perdues', '−' + fmdM(loss) + ' par an', 'bad'], ['Emplois menacés', '≈ ' + (Math.round(jobs / 1000) || 1).toLocaleString('fr-FR') + ' 000', 'bad'], [`Poids de ${P.name} dans nos ventes`, Math.round(share * 100) + ' %', ''], ['Relation', Math.round(s.rel[pid] * 100) + ' / 100', s.rel[pid] < 0.45 ? 'bad' : '']],
      recs: [...(dealLev ? [{ label: hasDeal ? 'Revoir l’accord commercial en vigueur' : 'Négocier un accord commercial', action: 'open-policy', id: dealLev.host, why: 'Un accord apaise la relation et ouvre de nouveaux débouchés.' }] : []),
        { label: 'Revoir notre protection commerciale', action: 'open-policy', id: 'protectionnisme', why: 'Baisser nos propres droits de douane calme le jeu ; les monter riposte.' },
        { label: 'Voir la filière touchée', action: 'open-sector', id: SEC_OF_TRADE[sector] || 'industrie', why: 'Emplois, régions et soutiens possibles.' }] });
  }
  const RISK_MEMO = {
    attentat: { from: 'securite', office: 'Direction générale de la sécurité intérieure', subject: 'Attentat sur le territoire national', lines: ['Un attentat a frappé le pays. Les services de secours sont mobilisés, la vigilance est portée au niveau maximal.', 'Les premiers éléments de l’enquête désignent un réseau suivi depuis plusieurs mois. Le pays attend une réponse ferme, sans renoncer à l’État de droit.'] },
    emeutes: { from: 'securite', office: 'Direction générale de la police nationale', subject: 'Violences urbaines dans plusieurs agglomérations', lines: ['Plusieurs nuits de violences touchent des quartiers populaires ; des bâtiments publics ont été incendiés.', 'La présence policière ramènera le calme à court terme. Les causes profondes, elles, tiennent à l’emploi des jeunes, au logement et à l’école.'], recs: ['police', 'apprentissage', 'logement_social'] },
    cyber: { from: 'institutions', office: 'Agence nationale de la sécurité des systèmes d’information', subject: 'Cyberattaque majeure contre des services publics', lines: ['Des hôpitaux et des administrations sont paralysés par une attaque informatique, attribuée à un groupe soutenu par un État étranger.', 'La remise en état prendra des semaines. Sans protection renforcée des systèmes publics, d’autres attaques suivront.'] },
    banque: { from: 'fiscalite', office: 'Direction générale du Trésor', subject: 'Crise bancaire : un établissement vacille', lines: ['Un grand établissement bancaire ne parvient plus à se refinancer. Le risque de contagion au reste du système est réel.', 'L’État devra peut-être garantir les dépôts. La confiance des marchés dans nos comptes publics sera scrutée.'] },
    blackout: { from: 'ecologie', office: 'Gestionnaire du réseau électrique', subject: 'Délestages sur le réseau électrique', lines: ['La production ne suffit plus à couvrir la demande de pointe : des coupures tournantes ont été organisées.', 'Tant que la marge de production restera négative, chaque vague de froid fera courir le même risque.'] },
    fuite_capitaux: { from: 'fiscalite', office: 'Direction générale du Trésor', subject: 'Sorties massives de capitaux', lines: ['Les investisseurs retirent leurs placements du pays à un rythme inédit depuis des années.', 'Nos taux d’emprunt montent. Un signal clair sur la trajectoire des finances publiques s’impose.'] }
  };
  function memoRisk(s, report, id) {
    const T = RISK_MEMO[id], r = risksAll(s).find(x => x.id === id); if (!T || !r) return;
    const recs = (T.recs || r.levers || []).filter(p => POL[p]).slice(0, 3).map(p => ({ label: POL[p].name, action: 'open-policy', id: p, why: 'Aujourd’hui : ' + fmtPol(p, s.pol[p]) }));
    memo(s, report, { from: T.from, office: T.office, level: 'urgent', subject: T.subject, lines: T.lines,
      figs: [['Risque que cela se reproduise', pctM(r.risk), r.risk > 0.4 ? 'bad' : ''], ...r.parts.slice(0, 2).map(p => [p.label, (p.value >= 0 ? '+' : '−') + Math.round(Math.abs(p.value) * 100) + ' pts', p.value > 0 ? 'bad' : 'good'])], recs });
  }
  const pctM = v => Math.round(v * 100) + ' %';
  // une menace qui monte : le service compétent vous prévient avant qu'elle ne se réalise
  const WATCH = {
    attentat: { at: 0.5, from: 'securite', office: 'Direction générale de la sécurité intérieure', level: 'confidentiel', subject: 'Des groupes violents se structurent',
      lines: ['Nos services observent la structuration de plusieurs groupes violents, en lien avec des réseaux à l’étranger. Des projets d’action ont été détectés ces dernières semaines.', 'La probabilité d’un passage à l’acte dans les prochains mois est jugée élevée. Les moyens du renseignement intérieur ne permettent plus de suivre tous les profils.'], recs: ['surveillance', 'police', 'reinsertion'] },
    emeutes: { at: 0.55, from: 'securite', office: 'Renseignement territorial', level: 'confidentiel', subject: 'Tensions explosives dans les quartiers',
      lines: ['Les remontées des préfectures signalent une tension inhabituelle dans plusieurs quartiers : chômage des jeunes, incidents avec les forces de l’ordre, rumeurs de mobilisation.', 'Un incident local pourrait suffire à déclencher des violences dans plusieurs villes.'], recs: ['apprentissage', 'police', 'logement_social'] },
    blackout: { at: 0.45, from: 'ecologie', office: 'Gestionnaire du réseau électrique', level: 'urgent', subject: 'Risque de coupures cet hiver',
      lines: ['Nos prévisions montrent que la production ne couvrira pas la demande en cas de grand froid. Des délestages sont possibles.', 'Prolonger des réacteurs, accélérer les renouvelables ou sécuriser des importations réduirait le risque.'], recs: ['nucleaire', 'renouvelables'] },
    fuite_capitaux: { at: 0.45, from: 'fiscalite', office: 'Agence de financement de l’État', level: 'confidentiel', subject: 'Les marchés doutent de notre signature',
      lines: ['Les investisseurs réduisent leurs positions sur notre dette. Les écarts de taux avec nos voisins se creusent depuis plusieurs semaines.', 'Si rien ne change, une dégradation de la note et une hausse brutale de la charge de la dette sont à craindre.'] }
  };
  function memoWatch(s, report) {
    s.memoAt = s.memoAt || {};
    risksAll(s).forEach(r => {
      const W = WATCH[r.id]; if (!W || r.risk < W.at) return;
      if (s.memoAt[r.id] !== undefined && s.turn - s.memoAt[r.id] < 12) return;
      s.memoAt[r.id] = s.turn;
      const recs = (W.recs || r.levers || []).filter(p => POL[p]).slice(0, 3).map(p => ({ label: POL[p].name, action: 'open-policy', id: p, why: 'Aujourd’hui : ' + fmtPol(p, s.pol[p]) }));
      memo(s, report, { ...W,
        figs: [['Probabilité dans l’année', pctM(r.risk), 'bad'], ...r.parts.filter(p => p.value > 0).sort((a, b) => b.value - a.value).slice(0, 2).map(p => [p.label, '+' + Math.round(p.value * 100) + ' pts', 'bad'])], recs });
    });
  }
  function memoRating(s, report, from, to) {
    const down = to > from;
    memo(s, report, { from: 'fiscalite', office: 'Direction générale du Trésor', level: down ? 'urgent' : 'info', subject: down ? `Dégradation de la note souveraine : ${RATINGS[from]} → ${RATINGS[to]}` : `Relèvement de la note souveraine : ${RATINGS[from]} → ${RATINGS[to]}`,
      lines: down ? ['Les agences de notation viennent d’abaisser la note de notre dette. Les investisseurs exigeront des taux plus élevés à chaque nouvel emprunt.', 'Chaque cran perdu renchérit la charge de la dette pour des années. Un signal crédible sur le déficit est nécessaire pour stopper la glissade.']
        : ['Les agences saluent la trajectoire de nos finances publiques. Nos emprunts coûteront moins cher.', 'Ce crédit retrouvé élargit nos marges de manœuvre budgétaires.'],
      figs: [['Dette publique', Math.round(s.debt / s.gdp * 100) + ' % du PIB', s.debt / s.gdp > 1 ? 'bad' : ''], ['Déficit', fpM(-s.lastBalance / s.gdp), -s.lastBalance / s.gdp > 0.03 ? 'bad' : 'good'], ['Taux d’emprunt à dix ans', fpM(marketRate(s)), '']],
      recs: down ? [{ label: 'Ouvrir le budget', action: 'view', id: 'budget', why: 'Dépenses, recettes et trajectoire.' }] : [] });
  }
  function tradeTurn(s, report) {
    s.retal = s.retal || [];
    const ev = (kind, title, text) => (report.events = report.events || []).push({ kind, title, text, cost: 0 });
    Object.keys(RETALIATION).forEach(pid => {
      const prov = provocation(s, pid), cur = s.retal.filter(x => x.power === pid), P = POW[pid];
      if (cur.length) {
        if (prov < 0.08 && rand(s) < 0.35) { s.retal = s.retal.filter(x => x.power !== pid); memoTrade(s, report, pid, cur[0].sector, 'lift'); log(s, 'bonus', `${P.name} lève ses sanctions commerciales.`); ev('trade_end', 'Fin des représailles', `${P.name} lève ses droits de douane sur vos produits.`); }
        else if (prov > (cur[0].prov || 0) + 0.12 && cur.length < 2) {
          const sec = RETALIATION[pid].sectors.find(x => !cur.some(c => c.sector === x));
          if (sec) { s.retal.push({ power: pid, sector: sec, level: 0.25, since: s.turn, prov }); log(s, 'crise', `Escalade : ${P.name} frappe aussi votre filière ${TS_NAME[sec]}.`); memoTrade(s, report, pid, sec, 'up'); ev('trade_war', 'Escalade commerciale', `${P.name} taxe désormais aussi votre ${TS_NAME[sec]}.`); }
        }
        return;
      }
      if (prov > 0.12 && (!s.retalCd || !s.retalCd[pid] || s.turn - s.retalCd[pid] >= 4)) {
        const p = clamp(0.5 * (prov - 0.1) + 0.4 * (0.55 - s.rel[pid]), 0, 0.4);
        if (rand(s) < p) {
          const sec = RETALIATION[pid].sectors[0];
          s.retal.push({ power: pid, sector: sec, level: 0.25, since: s.turn, prov });
          (s.retalCd = s.retalCd || {})[pid] = s.turn;
          log(s, 'crise', `Représailles : ${P.name} répond à vos mesures (${RETALIATION[pid].why}) en taxant votre filière ${TS_NAME[sec]}.`); memoTrade(s, report, pid, sec, 'new');
          ev('trade_war', 'Guerre commerciale', `${P.name} impose 25 % de droits de douane sur votre ${TS_NAME[sec]}. Les usines et les régions qui en vivent vont le sentir.`);
        }
      }
    });
  }

  // --------------------------------------------------------------------------- rapports de force : qui peut imposer quoi à qui
  // la puissance d'un acteur : son marché, son armée, sa technologie, sa monnaie, ses matières critiques
  const PW_W = { market: 0.3, military: 0.2, tech: 0.15, money: 0.1, critical: 0.15, influence: 0.1 };
  const PW_ACT = {
    atlantique: { wid: 'usa', influence: 0.9, gdp: 26000, military: 1, tech: 1, money: 1, critical: 0.5, imp: 0.12, needs: 'Ils vous achètent avions, luxe et vins ; vous leur achetez gaz liquéfié, logiciels et armes.', crit: 'Gaz liquéfié, puces, logiciels' },
    orient: { wid: 'chine', influence: 0.7, gdp: 17500, military: 0.7, tech: 0.75, money: 0.4, critical: 0.95, imp: 0.2, needs: 'Ils vous achètent avions et cosmétiques ; vous leur achetez batteries, panneaux solaires, électronique.', crit: 'Terres rares, batteries, panneaux solaires' },
    sud: { influence: 0.4, gdp: 9000, military: 0.35, tech: 0.25, money: 0.2, critical: 0.6, imp: 0.13, needs: 'Ils vous achètent équipements et céréales ; vous leur achetez pétrole, gaz et matières premières.', crit: 'Pétrole, gaz, minerais' }
  };
  const EU_GDP = 17500;
  function pwInit(s) { if (!s.pw) s.pw = { cred: 0.5, nego: null, tariffs: {}, measures: [], hist: [], set: {}, app: {} }; s.pw.set = s.pw.set || {}; s.pw.app = s.pw.app || {}; Object.keys(PW_ACT).forEach(pid => { s.pw.set[pid] = s.pw.set[pid] || { tariff: 0, via: 'nation', invest: 0, sanc: 0, aid: 0, def: 0, stock: 0, dipl: 0, goal: null, firm: 0.5, conc: 0.3 }; s.pw.app[pid] = s.pw.app[pid] || { tariff: 0, via: 'nation' }; }); }
  // les curseurs : ce que vous voulez ; la fin du trimestre tranche
  const PW_RANGE = { tariff: [0, 0.4], invest: [0, 1], sanc: [0, 3], aid: [0, 5], def: [0, 3], stock: [0, 12], dipl: [0, 3], firm: [0, 1], conc: [0, 1] };
  function pwSet(s, pid, key, v) {
    pwInit(s); const S_ = s.pw.set[pid]; if (!S_) return { ok: false };
    if (key === 'via') S_.via = v === 'ue' ? 'ue' : 'nation';
    else if (key === 'goal') S_.goal = v && PW_GOALS[v] && PW_GOALS[v].ok(s, pid) ? v : null;
    else if (PW_RANGE[key]) S_[key] = clamp(+v, PW_RANGE[key][0], PW_RANGE[key][1]);
    return { ok: true };
  }
  function pwAccept(s, pid) {
    const S_ = s.pw.set[pid]; if (!S_ || !S_.goal) return 0;
    const { L } = pwLeverage(s, pid, S_.via);
    return clamp(0.05 + 0.3 * (L * (0.8 + 0.5 * S_.firm) - 0.45) + 0.45 * S_.conc + 0.08 * (s.rel[pid] - 0.5) * (1 - S_.firm), 0.02, 0.88);
  }
  function pwBreak(s, pid) { const S_ = s.pw.set[pid]; if (!S_ || !S_.goal) return 0; const { L } = pwLeverage(s, pid, S_.via); return clamp(0.3 * S_.firm * (1.2 - L), 0, 0.4); }
  // ce que coûtent les curseurs chaque trimestre (capital) et chaque année (budget)
  function pwCapCost(s) { pwInit(s); return Object.keys(PW_ACT).reduce((a, pid) => { const S_ = s.pw.set[pid], A_ = s.pw.app[pid]; return a + S_.dipl + (S_.goal ? (S_.via === 'ue' ? 2 : 1) : 0) + (Math.abs(S_.tariff - A_.tariff) > 0.004 ? Math.ceil(Math.abs(S_.tariff - A_.tariff) / 0.05 * 0.5 * (S_.via === 'ue' ? 1.5 : 1)) : 0) + 0.5 * S_.sanc * (S_.sanc > 0 ? 1 : 0) * 0; }, 0); }
  function pwMoney(s) { pwInit(s); return Object.keys(PW_ACT).reduce((a, pid) => { const S_ = s.pw.set[pid]; return a + S_.aid + S_.def + 0.12 * S_.stock; }, 0) * (s.gdp / GDP0); }
  function pwRelOffset(s, pid) { const S_ = s.pw && s.pw.set && s.pw.set[pid], A_ = s.pw && s.pw.app && s.pw.app[pid]; if (!S_) return 0; return -0.6 * (A_ ? A_.tariff : 0) - 0.08 * S_.invest - 0.06 * S_.sanc + 0.03 * S_.aid + 0.04 * S_.def + 0.05 * S_.dipl; }
  function pwTurn(s, report) {
    pwInit(s);
    let cap = s.capital;
    Object.keys(PW_ACT).forEach(pid => {
      const S_ = s.pw.set[pid], A_ = s.pw.app[pid], N = POW[pid].name;
      // diplomatie
      const d = Math.min(S_.dipl, cap); cap -= d;
      // droits de douane : le changement se joue maintenant
      const delta = S_.tariff - A_.tariff;
      if (Math.abs(delta) > 0.004) {
        const need = Math.ceil(Math.abs(delta) / 0.05 * 0.5 * (S_.via === 'ue' ? 1.5 : 1));
        const ev = (kind, title, text, good) => (report.events = report.events || []).push({ kind, title, text, cost: 0, good });
        if (cap < need) { S_.tariff = A_.tariff; log(s, 'info', `Pas assez de capital politique pour changer vos droits de douane sur ${N}.`); ev('pw_cap', `Droits de douane sur ${N} : rien n’a changé`, `Il fallait ${need} de capital politique, vous n’en aviez que ${Math.floor(cap)}.`); }
        else if (delta > 0 && S_.via === 'ue' && rand(s) > pwEUok(s)) { cap -= need / 2; S_.tariff = A_.tariff; s.pw.cred = clamp(s.pw.cred - 0.04, 0, 1); log(s, 'vote-ko', `Le Conseil de l’Union refuse de vous suivre contre ${N}.`); ev('trade_war', 'Le Conseil de l’Union ne vous suit pas', `Pas de droits de douane européens contre ${N}. Votre crédibilité en pâtit.`); s.pw.hist.unshift({ turn: s.turn, pid, kind: 'tarif', via: 'ue', outcome: 'eu_no' }); }
        else {
          cap -= need; A_.tariff = S_.tariff; A_.via = S_.via;
          if (S_.via === 'nation' && s.eu && delta > 0) s.rel.union = clamp(s.rel.union - 0.25 * delta, 0, 1);
          if (delta > 0) {
            const O = pwOdds(s, pid, S_.via, A_.tariff), r = rand(s), out = r < O.cede ? 'cede' : r < O.cede + O.retal ? 'retal' : 'esc';
            if (out === 'cede') { s.retal = (s.retal || []).filter(x => x.power !== pid); s.pw.cred = clamp(s.pw.cred + 0.08, 0, 1); A_.won = true; log(s, 'bonus', `Rapport de force gagné : ${N} plie et lève ses mesures contre vos produits.`); ev('trade_end', `${N} plie`, `Vos droits de douane de ${Math.round(A_.tariff * 100)} % ont porté : ils lèvent leurs mesures contre vos produits. Crédibilité en hausse.`, true); }
            else { A_.won = false; const sects = RETALIATION[pid].sectors.filter(x => !(s.retal || []).some(c => c.power === pid && c.sector === x)).slice(0, out === 'esc' ? 2 : 1); sects.forEach(sec => (s.retal = s.retal || []).push({ power: pid, sector: sec, level: 0.25, since: s.turn, prov: provocation(s, pid) + 0.3 })); s.pw.cred = clamp(s.pw.cred - (out === 'esc' ? 0.05 : 0.02), 0, 1); if (sects.length) { log(s, 'crise', `${N} ${out === 'esc' ? 'riposte durement' : 'riposte'} : surtaxe sur votre ${sects.map(x => TS_NAME[x]).join(' et ')}.`); memoTrade(s, report, pid, sects[0], out === 'esc' ? 'up' : 'new'); } ev('trade_war', `Droits de douane de ${Math.round(A_.tariff * 100)} % sur ${N}`, `En place. ${sects.length ? `Ils ${out === 'esc' ? 'ripostent durement' : 'ripostent'} : surtaxe sur votre ${sects.map(x => TS_NAME[x]).join(' et ')}.` : 'Ils protestent sans riposter pour l’instant.'} Leurs ventes chez vous reculent, vos recettes douanières montent.`); }
            s.pw.hist.unshift({ turn: s.turn, pid, kind: 'tarif', via: S_.via, outcome: out, level: A_.tariff });
          } else { if (A_.tariff < 0.01 && rand(s) < 0.5) s.retal = (s.retal || []).filter(x => x.power !== pid); log(s, 'info', `Vous baissez vos droits de douane sur ${N} (${Math.round(A_.tariff * 100)} %).`); ev('trade_end', `Droits de douane sur ${N} : ${Math.round(A_.tariff * 100)} %`, 'Vous baissez vos droits de douane ; la relation s’améliore.', true); }
        }
      }
      // négociation : chaque trimestre, ils répondent selon votre fermeté et vos concessions
      if (S_.goal) {
        const c = S_.via === 'ue' ? 2 : 1;
        if (cap < c) { S_.goal = null; return; } cap -= c;
        const p = pwAccept(s, pid), r = rand(s);
        if (r < p) { const N_ = { pid, goal: S_.goal, via: S_.via, log: [], ask: PW_ASK[pid][Math.floor(rand(s) * PW_ASK[pid].length)] }; s.pw.nego = N_; if (S_.conc > 0.15) { pwConcede(s, N_); } pwNegoEnd(s, S_.conc > 0.5 ? 'deal' : 'win', 1); s.pw.cred = clamp(s.pw.cred - 0.04 * S_.conc, 0, 1); S_.goal = null; }
        else if (r < p + pwBreak(s, pid)) { const sec = RETALIATION[pid].sectors.find(x => !(s.retal || []).some(c2 => c2.power === pid && c2.sector === x)); if (sec) (s.retal = s.retal || []).push({ power: pid, sector: sec, level: 0.25, since: s.turn, prov: provocation(s, pid) + 0.3 }); s.pw.cred = clamp(s.pw.cred - 0.04, 0, 1); log(s, 'crise', `${N} se raidit face à votre fermeté${sec ? ' et taxe votre ' + TS_NAME[sec] : ''}.`); s.pw.hist.unshift({ turn: s.turn, pid, kind: 'nego', goal: S_.goal, outcome: 'lose' }); }
      }
      s.pw.cred = clamp(s.pw.cred + 0.004 * S_.sanc + 0.003 * S_.def - 0.002, 0.05, 0.95);
    });
    s.capital = clamp(cap, 0, CAP_MAX);
    // les stocks stratégiques réduisent la dépendance
    s.pw.measures = (s.pw.measures || []).filter(m => m.id !== 'stocks_cur');
    Object.keys(PW_ACT).forEach(pid => { const st = s.pw.set[pid].stock; if (st > 0) s.pw.measures.push({ pid, id: 'stocks_cur', at: s.turn, dep: st / 24 }); });
  }
  // la puissance de votre pays, seul, ou adossé à l'Union
  // les économies du monde grandissent ; la vôtre se compte hors inflation
  function pwWorldGrowth(s) { const R_ = s.world ? worldRanking(s).filter(r => !r.me) : []; return R_.length ? R_.reduce((a, r) => a + r.gdp / r.base, 0) / R_.length : 1; }
  function pwGdp(s, pid) { const A = PW_ACT[pid]; if (A.wid && s.world && s.world[A.wid]) return s.world[A.wid]; return A.gdp * pwWorldGrowth(s); }
  function pwSelf(s, withEU) {
    const nucl = (CUR || COUNTRY.france).id === 'france' ? 0.35 : 0.12, ai = aiStats(s).me.v / 100, myReal = s.gdp / (s.pLvl || 1), us = pwGdp(s, 'atlantique');
    const stocks = s.pw && s.pw.set ? Object.values(s.pw.set).reduce((a, x) => a + x.stock, 0) / 36 : 0;
    // chaque moteur a de vrais leviers et des rendements décroissants, plus de plafond rigide
    const st = s.indStart || {}, dI = k => (s.ind[k] ?? 0.5) - (st[k] ?? s.ind[k] ?? 0.5), rating = s.macro ? (s.macro.rating || 0) : 2;
    const aidE = POL.aide_developpement ? s.eff.aide_developpement - POL.aide_developpement.start : 0;
    const me = { market: myReal / us,
      military: softCap(0.12 + 6 * defensePct(s) + nucl),
      tech: softCap(0.08 + 0.75 * ai + 0.5 * dI('innovation') + 0.3 * dI('tech')),
      money: softCap((s.eu ? 0.22 : 0.15) + 0.6 * dI('finance') + 0.05 * (3 - rating) + 0.3 * Math.max(-0.3, 0.9 - s.debt / s.gdp) * 0.3),
      critical: softCap(0.12 + 0.2 * (s.grid ? gridState(s).low : 0.5) + 0.15 * stocks),
      influence: softCap(0.15 + 0.6 * (s.pw ? s.pw.cred : 0.5) + 0.15 * ((s.rel ? Object.values(s.rel).reduce((a, b, _, arr) => a + b / arr.length, 0) : 0.5) - 0.5) + 0.4 * aidE + 0.3 * dI('tourisme')) };
    const fp = filPower(s), acc = id => (s.pw && s.pw.accords || []).some(a => a.goal === id && a.until > s.turn);
    if (s.wp && s.wp.meD) Object.entries(s.wp.meD).forEach(([k, v]) => { me[k] = clamp((me[k] || 0) + v, 0, 1.2); });
    { const mp = merPower(s); fp.critical += mp.critical; fp.military += mp.military; fp.influence += mp.influence; }
    me.critical = softCap(me.critical + fp.critical); me.tech = softCap(me.tech + fp.tech); me.military = softCap(me.military + fp.military + (acc('defense') ? 0.08 : 0)); me.influence = softCap(me.influence + fp.influence); me.money = softCap(me.money + (fp.money || 0));
    if (!withEU) return me;
    // l'Union : vous plus les vingt-six autres ; sa voix porte d'autant plus qu'elle est unie
    const E = s.eu, coh = E ? Object.values(E.blocRel || {}).reduce((a, b, _, arr) => a + b / arr.length, 0) : 0.5;
    const others = (EU_GDP - (s.gdp0 || s.gdp)) * pwWorldGrowth(s);
    const usAi = aiStats(s).R.find(r => r.id === 'usa').v;
    return { market: (others + myReal) / us, military: clamp(0.3 + 1.0 * (me.military - 0.45) + 0.45 * (coh - 0.5), 0.15, 1), tech: clamp(0.35 + 0.6 * ai * 100 / usAi, 0, 1.1), money: clamp(0.5 + 0.4 * (coh - 0.4), 0.3, 0.9), critical: clamp(0.18 + 0.6 * me.critical, 0, 1), influence: clamp(0.2 + 0.45 * coh + 0.35 * (s.pw ? s.pw.cred : 0.5) + 0.1 * (s.rel ? s.rel.union - 0.5 : 0), 0, 1) };
  }
  function pwIndex(c) { return Math.round(100 * Object.entries(PW_W).reduce((a, [k, w]) => a + w * Math.min(1.4, c[k] || 0), 0)); }
  // au-delà de 0,9, chaque gain coûte plus cher, sans mur
  function softCap(x, cap = 1.4) { x = Math.max(0, x); return x < 0.9 ? x : 0.9 + (cap - 0.9) * (1 - Math.exp(-(x - 0.9) / (cap - 0.9))); }
  function pwOf(pid, s) { const A = PW_ACT[pid], us = s ? pwGdp(s, 'atlantique') : 26000; return { market: (s ? pwGdp(s, pid) : A.gdp) / us, military: A.military, tech: A.tech, money: A.money, critical: A.critical, influence: A.influence }; }
  // qui a besoin de qui : ce que chacun perdrait en cas de rupture, rapporté à sa taille
  function pwDep(s, pid) {
    const t = tradeStats(s), A = PW_ACT[pid], share = powerShare(pid) / POWERS.reduce((a, q) => a + powerShare(q.id), 0);
    const sell = t.exports * share, buy = t.imports * A.imp;
    const cut = (s.pw ? s.pw.measures : []).filter(m => m.pid === pid && m.dep).reduce((a, m) => a + m.dep, 0);
    const mine = ((sell / s.gdp) + 0.6 * A.critical * A.imp) * (1 - clamp(cut, 0, 0.5)); // ce que vous perdriez
    const theirs = buy / (pwGdp(s, pid) * 1.1); // ce qu'ils perdraient (en part de leur économie)
    return { sell, buy, mine, theirs };
  }
  // le rapport de force pour une mesure : national ou européen
  function pwLeverage(s, pid, via) {
    const me = pwIndex(pwSelf(s, via === 'ue')), them = pwIndex(pwOf(pid, s)), D = pwDep(s, pid);
    const depRatio = via === 'ue' ? clamp((D.theirs * 9) / Math.max(0.005, D.mine * 0.35), 0.2, 2) : clamp((D.theirs * 1.2) / Math.max(0.005, D.mine), 0.1, 3);
    const L = (me / them) * Math.sqrt(depRatio) * (0.75 + 0.5 * (s.pw ? s.pw.cred : 0.5)) * (0.8 + 0.4 * (s.rel ? 1 - s.rel[pid] : 0.5));
    return { me, them, L, D };
  }
  // ce qui se passe si vous imposez des droits de douane : ils cèdent, ils ripostent, ils escaladent
  function pwOdds(s, pid, via, level = 0.25) {
    const { L } = pwLeverage(s, pid, via);
    const cede = clamp(0.08 + 0.45 * (L - 0.35), 0.02, 0.6);
    const esc = clamp(0.35 - 0.35 * L + 0.4 * level, 0.03, 0.7) * (1 - cede);
    return { cede, retal: Math.max(0, 1 - cede - esc), esc, L };
  }
  // l'Union suit-elle ? (pour une mesure européenne)
  function pwEUok(s) { const E = s.eu; if (!E) return 0; const avg = Object.values(E.blocRel || {}).reduce((a, b, _, arr) => a + b / arr.length, 0); return clamp(0.15 + 0.9 * (avg - 0.35) + 0.4 * (s.rel.union - 0.5), 0.05, 0.9); }
  function pwTariff(s, pid, via) {
    pwInit(s);
    if (!PW_ACT[pid]) return { ok: false, error: 'Partenaire inconnu.' };
    if (s.pw.tariffs[pid]) return { ok: false, error: 'Des droits de douane frappent déjà ce pays : levez-les avant.' };
    const cost = via === 'ue' ? 6 : 4; if (s.capital < cost) return { ok: false, error: `Capital politique insuffisant (${cost} requis).` };
    s.capital -= cost;
    if (via === 'ue' && rand(s) > pwEUok(s)) { s.pw.cred = clamp(s.pw.cred - 0.04, 0, 1); log(s, 'vote-ko', `Le Conseil de l’Union refuse de vous suivre : pas de droits de douane européens contre ${POW[pid].name}.`); return { ok: true, eu: false, outcome: 'eu_no' }; }
    const O = pwOdds(s, pid, via), r = rand(s);
    const outcome = r < O.cede ? 'cede' : r < O.cede + O.retal ? 'retal' : 'esc';
    s.pw.tariffs[pid] = { via, at: s.turn, level: 0.25 };
    s.rel[pid] = clamp(s.rel[pid] - (outcome === 'cede' ? 0.04 : 0.1), 0, 1);
    if (via === 'nation' && s.eu) { s.rel.union = clamp(s.rel.union - 0.06, 0, 1); }
    const N = POW[pid].name;
    if (outcome === 'cede') { s.retal = (s.retal || []).filter(x => x.power !== pid); s.pw.cred = clamp(s.pw.cred + 0.1, 0, 1); s.pw.tariffs[pid].won = true; log(s, 'bonus', `Rapport de force gagné : ${N} plie et lève ses mesures contre vos produits. Vos droits de douane ont porté.`); }
    else {
      const sects = RETALIATION[pid].sectors, cur = (s.retal || []).filter(x => x.power === pid);
      const add = outcome === 'esc' ? sects.filter(x => !cur.some(c => c.sector === x)).slice(0, 2) : sects.filter(x => !cur.some(c => c.sector === x)).slice(0, 1);
      add.forEach(sec => (s.retal = s.retal || []).push({ power: pid, sector: sec, level: 0.25, since: s.turn, prov: provocation(s, pid) + 0.3 }));
      s.pw.cred = clamp(s.pw.cred - (outcome === 'esc' ? 0.06 : 0.02), 0, 1);
      log(s, 'crise', `${N} ${outcome === 'esc' ? 'riposte durement et étend ses surtaxes' : 'riposte'} : ${add.map(x => TS_NAME[x]).join(', ') || 'menaces'}.`);
    }
    s.pw.hist.unshift({ turn: s.turn, pid, kind: 'tarif', via, outcome });
    return { ok: true, outcome, O };
  }
  function pwLift(s, pid) { pwInit(s); if (!s.pw.tariffs[pid]) return { ok: false }; delete s.pw.tariffs[pid]; s.rel[pid] = clamp(s.rel[pid] + 0.04, 0, 1); log(s, 'info', `Vous levez vos droits de douane sur ${POW[pid].name}.`); return { ok: true }; }
  // les autres leviers de puissance
  const PW_LEVERS = [
    { id: 'invest_ctrl', name: 'Filtrer leurs investissements', desc: 'Interdire leurs rachats d’entreprises stratégiques.', pc: 3, for: ['orient', 'atlantique', 'sud'], rel: -0.05, cred: 0.03, fx: { confiance: 0.005 } },
    { id: 'sanctions', name: 'Sanctions ciblées', desc: 'Gel d’avoirs et interdictions de visa visant leurs dirigeants.', pc: 5, for: ['orient', 'sud'], rel: -0.12, cred: 0.05, union: 0.03 },
    { id: 'aide', name: 'Aide au développement', desc: '2 Md€ pour leurs infrastructures : des débouchés et de l’influence.', pc: 2, money: 2, for: ['sud'], rel: 0.1, cred: 0.02 },
    { id: 'defense', name: 'Accord de défense', desc: 'Achats d’armement et exercices communs.', pc: 4, money: 1.5, for: ['atlantique'], rel: 0.1, cred: 0.01 },
    { id: 'stocks', name: 'Stocks stratégiques', desc: 'Six mois de réserves de terres rares et de composants : moins dépendant d’eux.', pc: 2, money: 1.2, for: ['orient', 'sud'], rel: 0, cred: 0.02, dep: 0.2 }
  ];
  function pwLever(s, pid, lid) {
    pwInit(s); const L = PW_LEVERS.find(x => x.id === lid); if (!L || !L.for.includes(pid)) return { ok: false, error: 'Levier indisponible.' };
    if (s.pw.measures.some(m => m.pid === pid && m.id === lid && s.turn - m.at < 8)) return { ok: false, error: 'Déjà utilisé récemment.' };
    if (s.capital < L.pc) return { ok: false, error: `Capital politique insuffisant (${L.pc} requis).` };
    s.capital -= L.pc; if (L.money) s.debt += L.money * s.gdp / GDP0;
    s.rel[pid] = clamp(s.rel[pid] + L.rel, 0, 1); if (L.union && s.rel.union !== undefined) s.rel.union = clamp(s.rel.union + L.union, 0, 1);
    s.pw.cred = clamp(s.pw.cred + L.cred, 0, 1); s.pw.measures.push({ pid, id: lid, at: s.turn, dep: L.dep || 0 });
    Object.entries(L.fx || {}).forEach(([k, v]) => { s.ind[k] = clamp(s.ind[k] + v, 0, 1); });
    log(s, 'info', `${L.name} : ${POW[pid].name}.`);
    return { ok: true };
  }
  // la négociation en plusieurs tours
  const PW_GOALS = {
    lift: { name: 'Lever leurs surtaxes sur nos produits', ok: (s, pid) => (s.retal || []).some(x => x.power === pid), give: 'Ils lèvent leurs droits de douane.', dur: 0, win: 'vos exportateurs', lose: '' },
    open: { name: 'Accord commercial : ouvrir leur marché', ok: () => true, give: 'Vos exportations vers eux progressent pendant trois ans.', dur: 12, win: 'vos exportateurs', lose: 'les filières exposées à leur concurrence' },
    energy: { name: 'Accord énergétique : gaz et pétrole à prix garanti', ok: (s, pid) => pid !== 'orient', give: 'Gaz et pétrole 12 % moins chers pendant trois ans.', dur: 12, win: 'ménages et industrie', lose: 'les écologistes, qui y voient une dépendance' },
    minerals: { name: 'Accord sur les terres rares et composants', ok: (s, pid) => pid === 'orient', give: 'Vos usines sécurisent leurs approvisionnements pendant trois ans.', dur: 12, win: 'batteries, puces, automobile', lose: 'votre image sur les droits de l’homme' },
    defense: { name: 'Accord de défense et de technologie militaire', ok: (s, pid) => pid === 'atlantique', give: 'Matériels, renseignement et transferts : votre armée pèse plus lourd pendant quatre ans.', dur: 16, win: 'les armées', lose: 'l’industrie européenne de défense' },
    tech: { name: 'Accord technologique : recherche et IA', ok: (s, pid) => pid !== 'sud', give: 'Chercheurs, puces et modèles partagés : votre IA progresse plus vite pendant trois ans.', dur: 12, win: 'chercheurs et numérique', lose: 'votre souveraineté numérique' },
    marches: { name: 'Accord sur les marchés publics', ok: (s, pid) => pid === 'sud', give: 'Trains, centrales et équipements vendus chez eux pendant quatre ans.', dur: 16, win: 'industrie et BTP', lose: 'les agriculteurs, qui craignent leurs importations' }
  };
  const PW_ASK = { atlantique: ['Acheter leurs avions de combat plutôt qu’européens', 'Supprimer votre taxe sur les géants du numérique', 'Ouvrir votre marché au bœuf et au soja américains'], orient: ['Lever vos surtaxes sur leurs voitures électriques', 'Laisser leurs groupes racheter une entreprise du port', 'Taire vos critiques sur les droits de l’homme'], sud: ['Ouvrir votre marché agricole à leurs produits', 'Assouplir vos visas pour leurs étudiants', 'Financer une ligne de chemin de fer chez eux'] };
  function pwNegoOpen(s, pid, goal, via, tone) {
    pwInit(s);
    if (s.pw.nego) return { ok: false, error: 'Une négociation est déjà en cours.' };
    const G = PW_GOALS[goal]; if (!G || !G.ok(s, pid)) return { ok: false, error: 'Objectif indisponible.' };
    const cost = via === 'ue' ? 4 : 2; if (s.capital < cost) return { ok: false, error: `Capital politique insuffisant (${cost} requis).` };
    s.capital -= cost;
    const { L } = pwLeverage(s, pid, via), k = L * (tone === 'ferme' ? 1.15 : 0.95) + (tone === 'cordial' ? 0.1 * s.rel[pid] : 0);
    const r = rand(s), pCede = clamp(0.05 + 0.35 * (k - 0.4), 0.03, 0.65), pRef = clamp(0.4 - 0.4 * k + (tone === 'ferme' ? 0.1 : 0), 0.05, 0.6);
    const resp = r < pCede ? 'cede' : r < pCede + pRef ? 'refuse' : 'counter';
    const ask = PW_ASK[pid][Math.floor(rand(s) * PW_ASK[pid].length)];
    s.pw.nego = { pid, goal, via, tone, round: 1, resp, ask, k, at: s.turn, log: [{ who: 'vous', text: `${tone === 'ferme' ? 'Exigence' : 'Proposition'} : ${G.name.toLowerCase()}${via === 'ue' ? ', au nom de l’Union' : ''}.` }, { who: 'eux', text: resp === 'cede' ? 'Ils acceptent.' : resp === 'refuse' ? 'Ils refusent net.' : `Ils acceptent à moitié, en échange de : ${ask.toLowerCase()}.` }] };
    if (resp === 'cede') pwNegoEnd(s, 'win', 1);
    return { ok: true, resp };
  }
  function pwNegoAct(s, act) {
    const N = s.pw && s.pw.nego; if (!N) return { ok: false };
    if (act === 'accept' && N.resp === 'counter') { pwConcede(s, N); pwNegoEnd(s, 'deal', 0.5); return { ok: true }; }
    if (act === 'abandon') { pwNegoEnd(s, 'lose', 0); return { ok: true }; }
    if (act === 'insist') {
      if (s.capital < 2) return { ok: false, error: 'Capital politique insuffisant (2 requis).' };
      s.capital -= 2; N.round++;
      const r = rand(s), p = clamp(0.1 + 0.35 * (N.k - 0.5), 0.04, 0.6);
      if (r < p) { N.log.push({ who: 'vous', text: 'Vous maintenez la pression.' }, { who: 'eux', text: 'Ils cèdent finalement.' }); pwNegoEnd(s, 'win', 1); }
      else { N.log.push({ who: 'vous', text: 'Vous maintenez la pression.' }, { who: 'eux', text: 'Ils claquent la porte et ripostent.' }); const sec = RETALIATION[N.pid].sectors.find(x => !(s.retal || []).some(c => c.power === N.pid && c.sector === x)); if (sec) (s.retal = s.retal || []).push({ power: N.pid, sector: sec, level: 0.25, since: s.turn, prov: provocation(s, N.pid) + 0.3 }); s.rel[N.pid] = clamp(s.rel[N.pid] - 0.08, 0, 1); pwNegoEnd(s, 'lose', 0); }
      return { ok: true };
    }
    return { ok: false };
  }
  function pwConcede(s, N) {
    // ce que coûte la contrepartie
    if (N.pid === 'atlantique') { s.moodTemp.ruraux = (s.moodTemp.ruraux || 0) - 0.03; s.ind.industrie = clamp(s.ind.industrie - 0.005, 0, 1); }
    if (N.pid === 'orient') { s.ind.automobile = clamp(s.ind.automobile - 0.01, 0, 1); s.moodTemp.progressistes = (s.moodTemp.progressistes || 0) - 0.02; }
    if (N.pid === 'sud') { s.moodTemp.ruraux = (s.moodTemp.ruraux || 0) - 0.02; s.debt += 1 * s.gdp / GDP0; }
    N.log.push({ who: 'vous', text: `Vous acceptez : ${N.ask.toLowerCase()}.` });
  }
  function pwNegoEnd(s, res, k) {
    const N = s.pw.nego, P = POW[N.pid].name;
    if (k > 0) {
      if (N.goal === 'lift') { const cur = (s.retal || []).filter(x => x.power === N.pid); (s.retal = (s.retal || []).filter(x => x.power !== N.pid || (k < 1 && x !== cur[0]))); }
      if (N.goal === 'open') { const sec = { atlantique: 'aeronautique', orient: 'industrie', sud: 'agri' }[N.pid]; (s.pwOpen = s.pwOpen || []).push({ until: s.turn + 12, pid: N.pid, sector: sec, exp: 6 * k, at: s.turn }); }
      if (N.goal === 'energy') s.pwGas = { until: s.turn + 12, k: 1 - 0.12 * k };
      if (N.goal === 'minerals') s.pw.measures.push({ pid: N.pid, id: 'minerals', at: s.turn, dep: 0.25 * k });
      if (PW_GOALS[N.goal].dur) (s.pw.accords = s.pw.accords || []).push({ pid: N.pid, goal: N.goal, at: s.turn, until: s.turn + PW_GOALS[N.goal].dur, k });
      s.rel[N.pid] = clamp(s.rel[N.pid] + 0.03, 0, 1);
    }
    s.pw.cred = clamp(s.pw.cred + (res === 'win' ? 0.08 : res === 'deal' ? 0.02 : -0.08), 0, 1);
    log(s, res === 'lose' ? 'crise' : 'bonus', res === 'win' ? `Négociation gagnée avec ${P} : ${PW_GOALS[N.goal].give}` : res === 'deal' ? `Compromis avec ${P} : ${PW_GOALS[N.goal].give.replace(/\.$/, '')}, à moitié, contre une concession.` : `Négociation perdue avec ${P}. Votre crédibilité en souffre.`);
    s.pw.hist.unshift({ turn: s.turn, pid: N.pid, kind: 'nego', goal: N.goal, outcome: res });
    s.pw.last = { ...N, res }; s.pw.nego = null;
  }
  // ce que vos rapports de force vous rapportent, en Md€ par an
  function pwGains(s) {
    const sc = s.gdp / GDP0, IMP = ((CUR && CUR.imp) || 0.33) * GDP0 * sc, out = [];
    const open = (s.pwOpen || []).filter(o => o.until == null || o.until > s.turn).reduce((a, o) => a + o.exp * sc, 0) + (s.pw.accords || []).filter(a => a.goal === 'marches' && a.until > s.turn).reduce((a, x) => a + 5 * x.k * sc, 0);
    if (open > 0.05) out.push({ label: 'Exportations obtenues par vos accords', value: open });
    if (s.pwGas && s.turn < s.pwGas.until) out.push({ label: 'Gaz et pétrole moins chers', value: energyImports(s).total * (1 / s.pwGas.k - 1) * 0.6 });
    const tr = Object.entries(s.pw.app || {}).reduce((a, [pid, x]) => a + (PW_ACT[pid] ? 0.6 * x.tariff * 0.6 * IMP * PW_ACT[pid].imp : 0), 0);
    if (tr > 0.05) out.push({ label: 'Recettes de vos droits de douane', value: tr });
    const loss = (s.retal || []).reduce((a, x) => a + (TRADE_SECT.find(q => q.id === x.sector) || { e: 0 }).e * sc * powerShare(x.power) * x.level, 0);
    if (loss > 0.05) out.push({ label: 'Ventes perdues par les surtaxes subies', value: -loss });
    const aid = pwMoney(s); if (aid > 0.05) out.push({ label: 'Aide, défense et stocks (coût)', value: -aid });
    return out;
  }
  function powerStats(s) {
    pwInit(s);
    const meC = pwSelf(s, false), euC = pwSelf(s, true);
    const actors = [{ id: 'moi', name: countryName(), c: meC, me: true }, { id: 'union', name: 'L’Union européenne', c: euC }, ...Object.keys(PW_ACT).map(pid => ({ id: pid, name: POW[pid].name, c: pwOf(pid, s) }))].map(a => ({ ...a, idx: pwIndex(a.c) }));
    const partners = Object.keys(PW_ACT).map(pid => {
      const A = PW_ACT[pid], D = pwDep(s, pid), nat = pwOdds(s, pid, 'nation'), ue = pwOdds(s, pid, 'ue');
      return { id: pid, name: POW[pid].name, A, D, rel: s.rel[pid], nat, ue, euOk: pwEUok(s), tariff: s.pw.tariffs[pid] || null, retal: (s.retal || []).filter(x => x.power === pid).map(x => TS_NAME[x.sector]),
        relT: relTarget(s, POW[pid]), credD: 0.004 * s.pw.set[pid].sanc + 0.003 * s.pw.set[pid].def, filt: { takeover: 0.8 * PW_ACT[pid].imp * 0 + 0.9 * s.pw.set[pid].invest, attract: -0.05 * s.pw.set[pid].invest * PW_ACT[pid].imp * 3 }, tariffFx: { imp: 0.4 * s.pw.app[pid].tariff * (((CUR && CUR.imp) || 0.33) * GDP0 * s.gdp / GDP0) * PW_ACT[pid].imp, rev: 0.6 * s.pw.app[pid].tariff * 0.6 * (((CUR && CUR.imp) || 0.33) * GDP0 * s.gdp / GDP0) * PW_ACT[pid].imp }, set: s.pw.set[pid], app: s.pw.app[pid], accept: pwAccept(s, pid), brk: pwBreak(s, pid), oddsSet: pwOdds(s, pid, s.pw.set[pid].via, Math.max(0.05, s.pw.set[pid].tariff)), ask: PW_ASK[pid],
        goals: Object.entries(PW_GOALS).filter(([gid, G]) => G.ok(s, pid) && !(s.pw.accords || []).some(a => a.pid === pid && a.goal === gid && a.until > s.turn)).map(([id, G]) => ({ id, name: G.name, give: G.give, win: G.win, lose: G.lose, dur: G.dur })), levers: PW_LEVERS.filter(L => L.for.includes(pid)).map(L => ({ ...L, used: s.pw.measures.some(m => m.pid === pid && m.id === L.id && s.turn - m.at < 8) })) };
    });
    return { actors, partners, cred: s.pw.cred, nego: s.pw.nego, last: s.pw.last, hist: s.pw.hist.slice(0, 8), W: PW_W, inEU: !!s.eu, capCost: pwCapCost(s), money: pwMoney(s), gains: pwGains(s), accords: (s.pw.accords || []).filter(a => a.until > s.turn).map(a => ({ ...a, G: PW_GOALS[a.goal], name: POW[a.pid].name, left: a.until - s.turn })), crises: (s.pw.crises || []).filter(c => !c.done).map(c => ({ ...c, C: CRISIS[c.id], name: POW[c.pid].name, since: s.turn - c.at })) };
  }
  // --------------------------------------------------------------------------- prix et salaires : la boucle prix-salaires, les négociations annuelles
  function wagesInit(s) { const M_ = s.macro; if (!M_ || M_.wIdx != null) return; M_.cpi0 = M_.cpi; M_.penIdx = 1; M_.wIdx = 1; M_.wageG = 0.025; M_.inflE = 0.02; M_.rent = 1; M_.rentS = 1; M_.rentG = 0.02; M_.malLog = null; }
  const unemp = s => clamp(0.075 + (0.5 - s.ind.emploi) * 0.25, 0.025, 0.3);
  function wageParts(s) {
    const M_ = s.macro, st = s.indStart || {};
    return [
      { label: 'Rattrapage de l’inflation passée', value: 0.8 * (M_.inflE ?? 0.02) },
      { label: unemp(s) < 0.07 ? 'Les entreprises peinent à recruter' : 'Le chômage pèse sur les salaires', value: 0.5 * (0.075 - unemp(s)) },
      { label: 'Gains de productivité', value: 0.008 + 0.03 * (s.ind.innovation - (st.innovation ?? s.ind.innovation)) },
      { label: 'Salaire minimum', value: 0.03 * (s.pol.salaire_minimum - POL.salaire_minimum.start) }
    ].filter(p => Math.abs(p.value) > 1e-4);
  }
  function wageTarget(s) { return clamp(wageParts(s).reduce((a, p) => a + p.value, 0), -0.01, 0.12); }
  // l'inflation, poste par poste : ce que pèse chaque cause dans la hausse des prix visée
  function inflParts(s) {
    const M_ = s.macro;
    const dry = (s.trends || []).filter(t => t.id === 'secheresses' && !t.done).reduce((a, t) => a + trendK(s, t), 0);
    return [
      { id: 'socle', label: 'Socle (objectif de la banque centrale)', value: 0.02 },
      { id: 'demande', label: M_.gap >= 0 ? 'Demande forte (économie en surchauffe)' : 'Demande faible (économie au ralenti)', value: 0.05 * M_.gap },
      { id: 'energie', label: 'Énergie (gaz, pétrole, électricité)', value: M_.energy * energyExposure(s).all * 1.6 + 0.004 * ((s.oil ?? 75) / 75 - 1) },
      { id: 'alim', label: 'Alimentation (récoltes)', value: 0.006 * dry },
      { id: 'salaires', label: 'Salaires au-delà de la productivité', value: 0.3 * ((M_.wageG ?? 0.025) - 0.028) },
      { id: 'chantiers', label: 'Chantiers saturés', value: 0.02 * Math.tanh(overheat(s) / 1.5) },
      { id: 'douane', label: 'Droits de douane', value: 0.03 * (s.pol.protectionnisme - POL.protectionnisme.start) + (s.wp ? flowTotals(s).extra / (0.55 * s.gdp) : 0) },
      { id: 'smic', label: 'Salaire minimum', value: 0.015 * (s.pol.salaire_minimum - POL.salaire_minimum.start) },
      { id: 'rayon', label: 'Négociations commerciales (prix en rayon)', value: egInfl(s) },
      { id: 'fret', label: 'Fret maritime détourné (mer Rouge)', value: merInfl(s) },
      { id: 'spirale', label: 'Spirale prix-salaires', value: tipInfl(s) }
    ].filter(p => Math.abs(p.value) > 2e-4);
  }
  function wagesTurn(s, report) {
    wagesInit(s); const M_ = s.macro;
    M_.inflE += 0.25 * (M_.infl - M_.inflE);
    M_.wageG += 0.3 * (wageTarget(s) - M_.wageG);
    M_.wIdx *= 1 + M_.wageG / 4; M_.penIdx = (M_.penIdx || 1) * (1 + Math.max(0, M_.infl) * ((s.levEff && s.levEff.indexation) ?? 100) / 100 / 4);
    // les négociations annuelles : chaque début d'année
    if (s.turn % 4 === 0 && s.turn > 0 && !s.forecast) {
      const real = M_.wageG - M_.infl, txt = `Négociations annuelles : les salaires augmentent de ${(M_.wageG * 100).toFixed(1).replace('.', ',')} % pour une inflation de ${(M_.infl * 100).toFixed(1).replace('.', ',')} %. ${real > 0.004 ? 'Le pouvoir d’achat progresse.' : real < -0.004 ? 'Le pouvoir d’achat recule : les syndicats grondent.' : 'Le pouvoir d’achat stagne.'}`;
      log(s, real < -0.004 ? 'crise' : 'info', txt); (report.events = report.events || []).push({ kind: 'nao', title: 'Négociations salariales', text: txt, cost: 0, good: real > 0 });
      if (real < -0.01) { s.moodTemp.ouvriers = (s.moodTemp.ouvriers || 0) - 0.02; s.moodTemp.fonctionnaires = (s.moodTemp.fonctionnaires || 0) - 0.015; }
    }
    // les loyers : l'inflation, la pénurie de logements, l'encadrement
    const H = housingStats(s), hpG = (M_.hpMom || 0) * 4;
    M_.rentG = clamp(0.55 * M_.infl + 0.03 * (H.demand - H.supply) + 0.15 * hpG - 0.04 * Math.max(0, s.eff.loyers - POL.loyers.start) * 2.5, -0.02, 0.12);
    M_.rent *= 1 + M_.rentG / 4; M_.rentS *= 1 + Math.min(0.035, Math.max(0, M_.infl)) / 4;
    // les mal-logés : loyers trop chers, pénurie, logement social
    const base = malLogBase(s); if (M_.malLog == null) M_.malLog = base;
    const tgt = base * clamp(1 + 1.5 * (M_.rent / M_.cpi - 1) + 0.8 * Math.max(0, H.demand - H.supply) - 0.8 * (s.eff.logement_social - POL.logement_social.start) - 0.4 * (unemp(s) < 0.06 ? 0.075 - unemp(s) : 0) * 10 + 1.5 * (unemp(s) - 0.075), 0.5, 2);
    M_.malLog += 0.12 * (tgt - M_.malLog);
  }
  function malLogBase(s) { return 4.1 * ((s.demo && s.demo.pop) || COUNTRY_POP()) / 68; }
  const COUNTRY_POP = () => ((CUR || COUNTRY.france).pop) || 68;
  function priceStats(s) {
    wagesInit(s); const M_ = s.macro, H = s.history;
    const tgt = inflParts(s), wp = wageParts(s);
    return { infl: M_.infl, inflE: M_.inflE, target: tgt.reduce((a, p) => a + p.value, 0), parts: tgt, wageG: M_.wageG, wageT: wageTarget(s), wageParts: wp, real: M_.wIdx / M_.cpi, wIdx: M_.wIdx, cpi: M_.cpi, u: unemp(s),
      hist: H.filter(h => h.wg != null).map(h => ({ infl: h.infl, wg: h.wg, real: h.rw })) };
  }
  function housingDash(s) {
    wagesInit(s); const M_ = s.macro, h = housingStats(s), Hh = s.history.filter(x => x.hs);
    const msParts = [
      { label: 'Loyers trop chers', value: 1.5 * (M_.rent / M_.cpi - 1) },
      { label: 'Pénurie de logements', value: 0.8 * Math.max(0, h.demand - h.supply) },
      { label: 'Logement social', value: -0.8 * (s.eff.logement_social - POL.logement_social.start) },
      { label: 'Chômage', value: 1.5 * (unemp(s) - 0.075) }
    ].filter(p => Math.abs(p.value) > 0.002).map(p => ({ ...p, value: p.value * malLogBase(s) }));
    return { ...h, rentReal: M_.rent / M_.cpi * 100, rentG: M_.rentG, rentS: M_.rentS / M_.cpi * 100, malLog: M_.malLog ?? malLogBase(s), malLog0: malLogBase(s), msParts, effort: 0.27 * (M_.rent / M_.cpi) / ((M_.wIdx || 1) / M_.cpi),
      hist: Hh.map(x => x.hs) };
  }
  // --------------------------------------------------------------------------- quatre ménages suivis tout le mandat : leur budget du mois
  const HH_NAMES = {
    france: [['Sandrine', 'près de Valenciennes'], ['Gérard', 'dans la Creuse'], ['Inès', 'à Paris'], ['Nadia', 'à Marseille']],
    allemagne: [['Sabine', 'à Gelsenkirchen'], ['Günter', 'dans le Brandebourg'], ['Lena', 'à Munich'], ['Aylin', 'à Berlin']],
    italie: [['Rosa', 'près de Turin'], ['Giuseppe', 'en Basilicate'], ['Giulia', 'à Milan'], ['Fatima', 'à Naples']],
    espagne: [['Carmen', 'près de Valence'], ['Manuel', 'en Estrémadure'], ['Lucía', 'à Madrid'], ['Nadia', 'à Barcelone']]
  };
  const HH_LEVEL = { france: 1, allemagne: 1.06, italie: 0.86, espagne: 0.84 };
  const HH = [
    { id: 'ouvriere', age: 44, job: 'ouvrière dans l’agroalimentaire, en couple, deux enfants', group: 'ouvriers', lines: [
      ['salaires', 'Salaires du couple', 2900, c => 0.6 * c.smic + 0.4 * c.w], ['af', 'Allocations familiales', 150, c => c.af],
      ['loyer', 'Loyer (logement social)', -620, c => c.rentS], ['energie', 'Électricité et chauffage', -140, c => c.elec], ['carbu', 'Carburant (deux voitures)', -290, c => c.fuel],
      ['alim', 'Courses alimentaires', -750, c => c.food], ['impots', 'Impôts', -90, c => c.ir], ['autres', 'Assurances, téléphone, vêtements', -700, c => c.cons]] },
    { id: 'retraite', age: 73, job: 'ancien artisan à la retraite, propriétaire de sa maison', group: 'retraites', lines: [
      ['pension', 'Pension de retraite', 1450, c => c.pen], ['chauffage', 'Chauffage et électricité', -170, c => 0.5 * c.elec + 0.5 * c.fuel], ['carbu', 'Carburant', -125, c => c.fuel],
      ['alim', 'Courses alimentaires', -380, c => c.food], ['sante', 'Mutuelle et reste à charge', -140, c => c.sante], ['fonc', 'Taxe foncière', -80, c => c.cpi], ['autres', 'Autres dépenses', -350, c => c.cons]] },
    { id: 'cadre', age: 29, job: 'ingénieure, locataire dans la capitale', group: 'classeMoyenne', lines: [
      ['salaire', 'Salaire net', 3200, c => c.w], ['ir', 'Impôt sur le revenu', -280, c => c.ir], ['loyer', 'Loyer', -1250, c => c.rent], ['transport', 'Transports en commun', -90, c => c.tc],
      ['energie', 'Électricité', -55, c => c.elec], ['alim', 'Courses alimentaires', -420, c => c.food], ['autres', 'Sorties, téléphone, vêtements', -700, c => c.cons]] },
    { id: 'mere', age: 35, job: 'aide-soignante, seule avec un enfant, locataire', group: 'precaires', lines: [
      ['salaire', 'Salaire net', 1700, c => 0.5 * c.smic + 0.5 * c.w], ['aides', 'Prime d’activité et aides au logement', 330, c => c.aides],
      ['loyer', 'Loyer', -780, c => c.rent], ['garde', 'Garde d’enfant', -150, c => c.garde], ['energie', 'Électricité', -85, c => c.elec], ['carbu', 'Carburant', -125, c => c.fuel],
      ['alim', 'Courses alimentaires', -450, c => c.food], ['autres', 'Autres dépenses', -350, c => c.cons]] }
  ];
  function hhCtx(s) {
    wagesInit(s); const M_ = s.macro, e = (id) => s.eff[id] - POL[id].start;
    const cpi = M_.cpi / (M_.cpi0 || 1), dry = (s.trends || []).filter(t => t.id === 'secheresses' && !t.done).reduce((a, t) => a + trendK(s, t), 0);
    const tva = 1 + 0.5 * e('tva');
    return { cpi, w: M_.wIdx, smic: M_.wIdx * (1 + 0.35 * e('salaire_minimum')), pen: (M_.penIdx || 1) * (1 + 0.3 * e('pensions')),
      rent: M_.rent, rentS: M_.rentS * (1 - 0.15 * e('logement_social')), elec: s.grid && s.grid.share0 ? gridRetail(s) / (s.grid.cost0 + 45) : cpi,
      fuel: 0.45 * cpi + 0.55 * (s.oil ?? 75) / 75 + 0.35 * e('taxe_carbone') - 0.15 * (s.levEff && s.levEff.cheque ? s.levEff.cheque / 100 : 0) * e('taxe_carbone'),
      food: cpi * (1 + 0.12 * dry) * tva, cons: cpi * tva, ir: 1 + 1.6 * e('impot_revenu'), af: cpi * (1 + 1.2 * e('allocations_familiales')), aides: cpi * (1 + 0.8 * e('revenu_base') + 0.6 * e('logement_social')),
      sante: cpi * (1 - 0.4 * e('hopital')), tc: cpi * (1 - 0.6 * e('transports')), garde: cpi * (1 - 0.7 * e('creches')) };
  }
  function households(s) {
    const c = hhCtx(s), k = HH_LEVEL[(CUR || COUNTRY.france).id] || 1, names = HH_NAMES[(CUR || COUNTRY.france).id] || HH_NAMES.france;
    if (!s.hh0) s.hh0 = HH.map(P => Object.fromEntries(P.lines.map(([id, , b]) => [id, Math.round(b * k)])));
    return HH.map((P, i) => {
      const lines = P.lines.map(([id, label, b, f]) => { const v = Math.round(b * k * f(c)), v0 = s.hh0[i][id] ?? v; return { id, label, v, v0, d: v - v0 }; });
      const rest = lines.reduce((a, l) => a + l.v, 0), rest0 = lines.reduce((a, l) => a + l.v0, 0);
      const real = rest / c.cpi - rest0;
      const hist = s.history.filter(h => h.hh).map(h => h.hh[i]);
      return { id: P.id, name: names[i][0], where: names[i][1], age: P.age, job: P.job, group: P.group, lines, rest, rest0, real, realPct: real / Math.max(50, rest0), hist,
        inc: lines.filter(l => l.v > 0).reduce((a, l) => a + l.v, 0), exp: -lines.filter(l => l.v < 0).reduce((a, l) => a + l.v, 0) };
    });
  }
  // --------------------------------------------------------------------------- le budget européen 2028-2034 : sept ans d'argent commun, négociés à l'unanimité
  const MFF0 = { taille: 1.12, pac: 0.31, coh: 0.30, def: 0.08 };   // cadre actuel : % du revenu national, parts du budget
  const MFF_PREF = {   // ce que veulent les autres
    frugaux: { taille: 1.0, pac: 0.26, coh: 0.24, def: 0.14, w: 0.3 }, est: { taille: 1.25, pac: 0.3, coh: 0.36, def: 0.18, w: 0.3 }, sud: { taille: 1.25, pac: 0.28, coh: 0.36, def: 0.1, w: 0.2 }, commission: { taille: 1.26, pac: 0.24, coh: 0.26, def: 0.16, w: 0.2 } };
  const MFF_TURNS = [3, 4, 5];
  // un tirage à part, qui ne décale pas le hasard du reste de la partie
  function sideRand(s, salt) { let h = ((s.seed || 1) ^ (s.turn * 2654435761) ^ (salt * 40503)) >>> 0; h = Math.imul(h ^ (h >>> 16), 2246822507) >>> 0; h = Math.imul(h ^ (h >>> 13), 3266489909) >>> 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
  function mffInit(s) { if (!s.eu || s.mff) return; const B = euBig(); s.mff = { state: 'wait', round: 0, set: { taille: MFF0.taille, pac: MFF0.pac, coh: MFF0.coh, def: MFF0.def, rabais: B.frugal ? 0.6 : 0, ferme: 0.3 }, deal: null }; }
  function mffConsensus() { const k = ['taille', 'pac', 'coh', 'def'], W = Object.values(MFF_PREF).reduce((a, p) => a + p.w, 0); return Object.fromEntries(k.map(x => [x, Object.values(MFF_PREF).reduce((a, p) => a + p[x] * p.w, 0) / W])); }
  // le solde net d'un cadre : contribution contre PAC, cohésion, défense et industrie (Md€ par an)
  function mffMoney(s, d, rabais = 0) {
    const B = euBig(), k = s.gdp / (s.gdp0 || s.gdp), t = d.taille / MFF0.taille;
    const contrib = B.contrib * t * (1 - 0.12 * rabais) * k, pac = B.pac * t * d.pac / MFF0.pac * k, coh = B.coh * t * d.coh / MFF0.coh * k, def = 1.5 * B.ez / 0.2 * t * d.def / MFF0.def * k;
    return { contrib, pac, coh, def, net: pac + coh + def - contrib };
  }
  function mffWeight(s) { const cred = (s.pw && s.pw.cred) ?? 0.5, B = euBig(); return clamp(0.18 + 0.4 * B.ez + 0.2 * (cred - 0.5), 0.1, 0.45); }
  function mffPreview(s) {
    const M_ = s.mff; if (!M_) return null;
    const C = mffConsensus(), v = M_.set, w = mffWeight(s) * (0.6 + 0.8 * v.ferme), k = ['taille', 'pac', 'coh', 'def'];
    const deal = Object.fromEntries(k.map(x => [x, C[x] + (v[x] - C[x]) * w]));
    const dist = Math.sqrt(k.reduce((a, x) => a + ((v[x] - C[x]) / (x === 'taille' ? 0.3 : 0.15)) ** 2, 0) / 4);
    const avgRel = Object.values((s.eu && s.eu.blocRel) || { a: 0.5 }).reduce((a, b, _, arr) => a + b / arr.length, 0);
    const p = clamp(0.92 - 0.55 * v.ferme * dist - 0.25 * v.rabais * (1 - euBig().frugal * 0.5) + 0.3 * (avgRel - 0.5) + 0.1 * M_.round, 0.08, 0.97);
    const rab = v.rabais * w * 1.4;
    return { C, deal, p, w, rab, now: mffMoney(s, MFF0), mine: mffMoney(s, v, v.rabais), dealM: mffMoney(s, deal, rab), cons: mffMoney(s, C, 0) };
  }
  function mffSet(s, k, v) { if (!s.mff || s.mff.state !== 'open') return { ok: false }; const R = { taille: [0.9, 1.4], pac: [0.15, 0.4], coh: [0.15, 0.4], def: [0.03, 0.3], rabais: [0, 1], ferme: [0, 1] }[k]; if (!R) return { ok: false }; s.mff.set[k] = clamp(+v, R[0], R[1]); return { ok: true }; }
  function mffTurn(s, report) {
    if (!s.eu) return; mffInit(s); const M_ = s.mff;
    // s'ouvre un trimestre avant le premier sommet
    if (M_.state === 'wait' && s.turn >= MFF_TURNS[0] - 1) M_.state = 'open';
  }
  function mffResolve(s, report) {
    const M_ = s.mff; if (!M_ || M_.state !== 'open' || !MFF_TURNS.includes(s.turn)) return;
    const P = mffPreview(s); M_.round++;
    if (sideRand(s, 77) < P.p) {
      M_.deal = { ...P.deal, rabais: P.rab, at: s.turn }; M_.state = 'done';
      const d = P.dealM.net - P.now.net, txt = `Conseil européen : accord sur le budget 2028-2034 (${(P.deal.taille).toFixed(2).replace('.', ',')} % du revenu national). Votre solde avec l’Union ${d >= 0 ? 's’améliore' : 'se dégrade'} de ${Math.abs(d).toFixed(1).replace('.', ',')} Md€ par an.`;
      if (!s.forecast) { log(s, d >= 0 ? 'bonus' : 'info', txt); (report.events = report.events || []).push({ kind: 'mff', title: 'Budget européen adopté', text: txt, cost: 0, good: d >= 0 }); }
      if (s.pw) s.pw.cred = clamp(s.pw.cred + 0.02, 0, 1);
    } else {
      const last = M_.round >= MFF_TURNS.length;
      if (s.eu && s.eu.blocRel) Object.keys(s.eu.blocRel).forEach(b => { s.eu.blocRel[b] = clamp(s.eu.blocRel[b] - 0.03 * M_.set.ferme, 0, 1); });
      if (last) { M_.deal = { ...MFF0, rabais: 0, at: s.turn, rollover: true }; M_.state = 'done'; }
      const txt = last ? 'Conseil européen : pas d’accord sur le budget 2028-2034. Le budget actuel est reconduit d’année en année, sans moyens nouveaux.' : 'Conseil européen : pas d’accord sur le budget 2028-2034. Les chefs d’État se retrouveront au prochain trimestre.';
      if (!s.forecast) { log(s, 'crise', txt); (report.events = report.events || []).push({ kind: 'mff', title: 'Budget européen : blocage', text: txt, cost: 0, good: false }); }
    }
  }
  // l'argent du cadre en vigueur à partir de 2028
  function mffNow(s) { const M_ = s.mff; if (!M_ || !M_.deal || s.turn < 4) return null; return mffMoney(s, M_.deal, M_.deal.rabais || 0); }
  function mffParts(s, parts) {
    const M_ = s.mff; if (!M_ || !M_.deal || s.turn < 4) return; const d = M_.deal, t = d.taille / MFF0.taille;
    const pac = t * d.pac / MFF0.pac - 1, coh = t * d.coh / MFF0.coh - 1, def = t * d.def / MFF0.def - 1;
    if (Math.abs(pac) > 0.02) parts.agriculture.push({ kind: 'eu', label: 'Budget européen : politique agricole', value: 0.04 * pac });
    if (Math.abs(coh) > 0.02) parts.cohesion.push({ kind: 'eu', label: 'Budget européen : fonds de cohésion', value: 0.03 * coh });
    if (Math.abs(def) > 0.02) parts.industrie.push({ kind: 'eu', label: 'Budget européen : défense et industrie', value: 0.01 * def });
  }
  function mffMood(s, parts) { const M_ = s.mff; if (!M_ || !M_.deal || s.turn < 4) return; const pac = (M_.deal.taille / MFF0.taille) * M_.deal.pac / MFF0.pac - 1; if (Math.abs(pac) > 0.02) parts.ruraux.push({ kind: 'eu', label: 'Budget européen : politique agricole', value: 0.04 * pac }); }
  function mffStats(s) { const M_ = s.mff; if (!M_) return null; return { ...M_, P: M_.state === 'open' ? mffPreview(s) : null, next: MFF_TURNS.find(t => t >= s.turn), now: mffNow(s), base: mffMoney(s, MFF0) }; }
  // --------------------------------------------------------------------------- votre parti : trois courants, des frondeurs, un rival qui prépare sa candidature
  const COURANTS = [
    { id: 'gauche', name: 'L’aile sociale', off: { econ: -0.45, social: -0.15, eco: 0.1 }, wants: 'plus de protection, de services publics et de salaires' },
    { id: 'centre', name: 'Les légitimistes', off: { econ: 0, social: 0, eco: 0 }, wants: 'la stabilité, la discipline et des sondages qui remontent' },
    { id: 'droite', name: 'L’aile réformatrice', off: { econ: 0.45, social: 0.2, eco: -0.1 }, wants: 'des réformes, moins de dépenses et d’impôts, plus d’ordre' }
  ];
  function partyInit(s) {
    if (s.party) return;
    // tirages propres au parti : ils ne doivent pas décaler le hasard du reste de la partie
    let h = (s.seed || 1) * 2654435761 >>> 0; const r = () => { h = (h * 1103515245 + 12345) >>> 0; return (h >>> 8) / 16777216; };
    const w = [0.25 + 0.12 * r(), 0.35 + 0.1 * r(), 0.25 + 0.12 * r()], t = w[0] + w[1] + w[2];
    const rivalC = r() < 0.5 ? 'gauche' : 'droite';
    const FN = ['Claire', 'Julien', 'Sophie', 'Marc', 'Léa', 'Thomas', 'Camille', 'Hugo', 'Nora', 'Olivier'], LN = ['Lambert', 'Moreau', 'Garnier', 'Roux', 'Fontaine', 'Mercier', 'Blanc', 'Chevalier', 'Perrin', 'Morel'];
    const used = new Set(); const nm = () => { let n; do { n = FN[Math.floor(r() * FN.length)] + ' ' + LN[Math.floor(r() * LN.length)]; } while (used.has(n)); used.add(n); return n; };
    s.party = { cur: COURANTS.map((C, i) => ({ id: C.id, w: w[i] / t, sat: 0.55, gage: 0, leader: C.id === rivalC && s.rival ? s.rival.name : nm(), rival: C.id === rivalC })), last: null };
    if (s.rival) s.rival.courant = rivalC;
  }
  function courantIdeo(s, C) { const b = (pty(s, s.partyId) || { ideo: { econ: 0, social: 0, eco: 0 } }).ideo; return { econ: clamp(b.econ + C.off.econ, -1, 1), social: clamp(b.social + C.off.social, -1, 1), eco: clamp(b.eco + C.off.eco, -1, 1) }; }
  function courantTarget(s, c) {
    const C = COURANTS.find(x => x.id === c.id), g = govPosition(s);
    const parts = [
      { label: 'Votre politique va dans son sens', value: 3 * similarity(C.off, g) },
      { label: s.poll > 0.42 ? 'Les sondages rassurent' : 'Les sondages inquiètent', value: (c.id === 'centre' ? 1.2 : 0.7) * (s.poll - 0.42) },
      { label: 'Gages et postes accordés', value: 0.18 * c.gage },
      { label: 'Fidélité au chef', value: c.id === 'centre' ? 0.06 : 0 },
      { label: 'Son chef prépare sa candidature', value: c.rival && s.rival ? -0.12 * s.rival.infl : 0 }
    ].filter(p => Math.abs(p.value) > 0.004);
    return { parts, v: clamp(0.5 + parts.reduce((a, p) => a + p.value, 0), 0.05, 0.95) };
  }
  function partyTurn(s, report) {
    partyInit(s); const P = s.party;
    let cost = 0;
    P.cur.forEach(c => {
      const T = courantTarget(s, c); const before = c.sat; c.sat += 0.18 * (T.v - c.sat); cost += c.gage * 1.5;
      if (!s.forecast) {
        if (before >= 0.32 && c.sat < 0.32) { log(s, 'crise', `${COURANTS.find(x => x.id === c.id).name} (${c.leader}) publie une tribune contre votre politique : ses députés menacent de voter contre vos textes.`); (report.events = report.events || []).push({ kind: 'fronde', title: 'Fronde dans votre parti', text: `${COURANTS.find(x => x.id === c.id).name}, menée par ${c.leader}, réclame ${COURANTS.find(x => x.id === c.id).wants}.`, cost: 0 }); }
        if (before < 0.6 && c.sat >= 0.6) log(s, 'bonus', `${COURANTS.find(x => x.id === c.id).name} se range derrière vous.`);
      }
    });
    s.capital = clamp(s.capital - Math.round(cost) / 4, 0, CAP_MAX);
    // le rival grandit quand son courant est mécontent
    const rc = P.cur.find(c => c.rival); if (rc && s.rival) s.rival.infl = clamp(s.rival.infl + 0.04 * (0.45 - rc.sat), 0, 1);
  }
  function partySet(s, id, v) { partyInit(s); const c = s.party.cur.find(x => x.id === id); if (!c) return { ok: false }; c.gage = clamp(+v, 0, 2); return { ok: true }; }
  // dans un vote : la part de vos députés qui vous suit, courant par courant
  function partyVote(s, policyId, dPol, ch, base) {
    partyInit(s); const seats = s.seats[s.partyId] || 0;
    const rows = s.party.cur.map(c => { const C = COURANTS.find(x => x.id === c.id), a = billLean(s, policyId, dPol, ch, courantIdeo(s, C)), p = sigmoid(base + 1.3 * a + 2.4 * (c.sat - 0.5)); return { id: c.id, name: C.name, seats: Math.round(seats * c.w), p }; });
    const yes = rows.reduce((a, r) => a + r.seats * r.p, 0), tot = rows.reduce((a, r) => a + r.seats, 0) || 1;
    return { rows, p: yes / tot, frondeurs: Math.round(rows.reduce((a, r) => a + r.seats * (1 - r.p), 0)) };
  }
  function partyStats(s) {
    partyInit(s); const seats = s.seats[s.partyId] || 0;
    return { cur: s.party.cur.map(c => { const C = COURANTS.find(x => x.id === c.id), T = courantTarget(s, c); return { ...c, name: C.name, wants: C.wants, seats: Math.round(seats * c.w), target: T.v, parts: T.parts, frond: Math.round(seats * c.w * Math.max(0, 0.5 - c.sat) * 1.2) }; }),
      cost: s.party.cur.reduce((a, c) => a + c.gage * 1.5, 0), rival: s.rival, seats };
  }
  // --------------------------------------------------------------------------- le duo au sommet : celui avec qui vous gouvernez (ou cohabitez)
  const DUO_KIND = {
    president: { title: 'Président de la République', titleF: 'Présidente de la République', short: 'le Président', shortF: 'la Présidente', powers: ['Peut vous désavouer publiquement', 'Pèse sur les votes de son camp', 'Dans votre camp, peut vous remplacer si vous devenez un fardeau'] },
    cohab: { title: 'Président de la République (cohabitation)', titleF: 'Présidente de la République (cohabitation)', short: 'le Président', shortF: 'la Présidente', powers: ['Ne peut pas vous renvoyer', 'Vous désavoue volontiers', 'Garde la main sur la défense et la diplomatie'] },
    vice: { title: 'Vice-chancelier', titleF: 'Vice-chancelière', short: 'le vice-chancelier', shortF: 'la vice-chancelière', powers: ['Dirige le partenaire de coalition', 'Peut faire sortir son parti du gouvernement', 'Pèse sur les votes de ses députés'] },
    vicees: { title: 'Vice-président du gouvernement', titleF: 'Vice-présidente du gouvernement', short: 'le vice-président', shortF: 'la vice-présidente', powers: ['Dirige le partenaire de coalition', 'Peut faire sortir son parti du gouvernement', 'Pèse sur les votes de ses députés'] },
    arbitre: { title: 'Président de la République', titleF: 'Présidente de la République', short: 'le Président', shortF: 'la Présidente', powers: ['Arbitre au-dessus des partis', 'Peut refuser de signer un texte jugé contraire à la Constitution', 'En cas de crise, choisit le chef du gouvernement'] },
    roi: { title: 'Le Roi', short: 'le Roi', powers: ['Chef de l’État, au-dessus des partis', 'Son estime rassure les institutions', 'Désigne le candidat à l’investiture'] }
  };
  const FEM = new Set(['Catherine', 'Isabelle', 'Ursula', 'Katrin', 'Paola', 'Lucia', 'Elena', 'Marta']);
  const duoTitle = D_ => { const K = DUO_KIND[D_.kind]; return D_.fem ? { title: K.titleF || K.title, short: K.shortF || K.short } : { title: K.title, short: K.short }; };
  function duoInit(s) {
    if (s.duo) return;
    const c = (CUR || COUNTRY.france).id, part = s.coalition && s.coalition[0];
    let kind, party, name;
    let h = ((s.seed || 1) * 7919) >>> 0; const r = () => { h = (h * 1103515245 + 12345) >>> 0; return (h >>> 8) / 16777216; };
    if (c === 'france') { const cohab = s.scenario === 'minoritaire' ? r() < 0.6 : r() < 0.15; kind = cohab ? 'cohab' : 'president'; party = cohab ? (activeParties(s).filter(p => p.id !== s.partyId && !(s.coalition || []).includes(p.id)).sort((a, b) => (s.seats[b.id] || 0) - (s.seats[a.id] || 0))[0] || {}).id : s.partyId; }
    else if (c === 'allemagne' || c === 'espagne') { if (part) { kind = c === 'allemagne' ? 'vice' : 'vicees'; party = part; } else { kind = c === 'espagne' ? 'roi' : 'arbitre'; party = null; } }
    else { kind = 'arbitre'; party = null; }
    const FN = { france: ['Philippe', 'Catherine', 'Bernard', 'Isabelle', 'Laurent'], allemagne: ['Matthias', 'Ursula', 'Frank', 'Katrin', 'Stefan'], italie: ['Giorgio', 'Paola', 'Sergio', 'Lucia', 'Marco'], espagne: ['Javier', 'Elena', 'Pedro', 'Marta', 'Luis'] }[c] || ['Philippe'];
    const LN = { france: ['Delmas', 'Vasseur', 'Aubert', 'Lacroix', 'Renaud'], allemagne: ['Hartmann', 'Brandt', 'Vogel', 'Krüger', 'Albrecht'], italie: ['Bellini', 'Ferraro', 'Conti', 'Moretti', 'Galli'], espagne: ['Navarro', 'Ortega', 'Castillo', 'Romero', 'Iglesias'] }[c] || ['Delmas'];
    const fi = Math.floor(r() * FN.length); name = kind === 'roi' ? 'Le Roi' : FN[fi] + ' ' + LN[Math.floor(r() * LN.length)];
    const fem = kind !== 'roi' && FEM.has(FN[fi]);
    const ideo = party ? pty(s, party).ideo : { econ: 0.05, social: 0.05, eco: 0.1 };
    // son agenda : deux mesures qu'il veut voir bouger, dans le sens de ses idées
    const ag = POLICIES.filter(p => p.axis && !['nucleaire', 'renouvelables'].includes(p.id)).map(p => ({ id: p.id, d: similarity(p.axis, ideo) - 0.25 * similarity(p.axis, pty(s, s.partyId).ideo) })).sort((a, b) => Math.abs(b.d) - Math.abs(a.d)).slice(0, 8);
    const pick = (kind === 'arbitre' || kind === 'roi') ? [{ id: 'justice', d: 1 }, { id: 'anticorruption', d: 1 }].filter(x => POL[x.id]).map(x => ({ id: x.id, dir: 1, from: s.pol[x.id] })) : [ag[Math.floor(r() * 3)], ag[3 + Math.floor(r() * 5)]].filter((x, i, a) => x && a.findIndex(y => y.id === x.id) === i).map(x => ({ id: x.id, dir: x.d >= 0 ? 1 : -1, from: s.pol[x.id] }));
    s.duo = { kind, party, name, fem, ideo, rel: kind === 'cohab' ? 0.35 : kind === 'president' ? 0.62 : 0.55, ambition: kind === 'roi' || kind === 'arbitre' ? 0.1 : 0.3 + 0.5 * r(), pop: 0.45 + 0.1 * r(), agenda: pick, meet: { concede: 0, spot: 0 }, log: [] };
  }
  function duoParts(s) {
    const D_ = s.duo, k = D_.kind, g = govPosition(s), neutral = k === 'roi' || k === 'arbitre';
    const ag = D_.agenda.reduce((a, x) => a + x.dir * (s.pol[x.id] - x.from), 0);
    return [
      { label: 'Vous suivez ses priorités', value: 0.4 * ag },
      { label: neutral ? 'Respect des institutions' : 'Votre politique et ses idées', value: neutral ? 0.08 * (s.ind.libertes - (s.indStart.libertes ?? 0.5)) * 4 - 0.1 * ((s.stats && s.stats.forced) || 0) / Math.max(1, s.turn / 4) : 2 * similarity(D_.ideo, g) },
      { label: s.poll > 0.4 ? 'Vos sondages le rassurent' : 'Vos sondages l’inquiètent', value: (k === 'cohab' ? -0.3 : 0.6) * (s.poll - 0.4) },
      { label: 'Place laissée à ses priorités', value: 0.12 * D_.meet.concede },
      { label: 'Lumière partagée', value: 0.1 * D_.meet.spot },
      { label: 'Son ambition', value: -0.08 * D_.ambition * (k === 'cohab' || k === 'vice' || k === 'vicees' ? 1 : 0.3) }
    ].filter(p => Math.abs(p.value) > 0.004);
  }
  function duoTarget(s) { const base = s.duo.kind === 'cohab' ? 0.35 : 0.55; return clamp(base + duoParts(s).reduce((a, p) => a + p.value, 0), 0.03, 0.97); }
  function duoTurn(s, report) {
    duoInit(s); const D_ = s.duo, K = duoTitle(D_);
    // le partenaire de coalition, c'est l'accord de coalition qui le tient
    if ((D_.kind === 'vice' || D_.kind === 'vicees') && !(s.coalition || []).includes(D_.party)) { D_.kind = (CUR || COUNTRY.france).id === 'espagne' ? 'roi' : 'arbitre'; D_.name = D_.kind === 'roi' ? 'Le Roi' : D_.name; D_.party = null; if (!s.forecast) log(s, 'info', `${K.title} quitte le gouvernement avec son parti.`); }
    const before = D_.rel;
    D_.rel = clamp(D_.rel + 0.2 * (duoTarget(s) - D_.rel), 0, 1);
    if (s.deal && (D_.kind === 'vice' || D_.kind === 'vicees')) s.deal.satisfaction = clamp(s.deal.satisfaction + 0.04 * (D_.rel - 0.5), 0, 1);
    D_.pop = clamp(D_.pop + 0.05 * (0.45 - D_.pop) + 0.02 * D_.meet.spot + (sideRand(s, 15) - 0.5) * 0.02, 0.1, 0.9);
    if (D_.meet.spot > 0) GROUPS.forEach(gp => { s.moodTemp[gp.id] = (s.moodTemp[gp.id] || 0) - 0.003 * D_.meet.spot; });
    s.capital = clamp(s.capital - 0.25 * D_.meet.concede, 0, CAP_MAX);
    if (s.forecast) return;
    const say = (t, kind, txt) => { D_.log.unshift({ turn: s.turn, kind, text: txt }); D_.log = D_.log.slice(0, 8); log(s, kind === 'bad' ? 'crise' : kind === 'good' ? 'bonus' : 'info', txt); };
    // ses gestes
    if (D_.rel < 0.3 && D_.kind !== 'roi' && sideRand(s, 11) < 0.3) {
      say(s.turn, 'bad', `${capFirst(K.short)} (${D_.name}) prend publiquement ses distances avec votre politique.`);
      s.ind.confiance = clamp(s.ind.confiance - 0.008, 0, 1); s.loyalty = clamp(s.loyalty - 0.02, 0, 1);
      (report.events = report.events || []).push({ kind: 'duo', title: `${capFirst(K.short)} vous désavoue`, text: `${D_.name} critique votre action devant les caméras. La majorité s’interroge.`, cost: 0 });
    } else if (D_.rel > 0.72 && sideRand(s, 12) < 0.2) {
      say(s.turn, 'good', `${capFirst(K.short)} (${D_.name}) salue votre action : « le gouvernement est sur la bonne voie ».`);
      s.capital = clamp(s.capital + 2, 0, CAP_MAX);
    }
    if (D_.kind === 'arbitre' && D_.rel < 0.25 && ((s.stats && s.stats.forced) || 0) > 1 && sideRand(s, 13) < 0.25) { say(s.turn, 'bad', `${D_.name} rappelle le gouvernement au respect du Parlement et menace de ne plus signer les textes passés en force.`); s.capital = clamp(s.capital - 3, 0, CAP_MAX); }
    // le renvoi : un président de votre camp lâche un chef de gouvernement devenu un fardeau
    if (D_.kind === 'president' && D_.rel < 0.15 && s.poll < 0.3 && s.turn > 4 && sideRand(s, 14) < 0.35) {
      say(s.turn, 'bad', `${D_.name} vous demande votre démission et nomme un nouveau chef de gouvernement.`);
      s.gameOver = { reason: 'renvoi', share: s.poll, turn: s.turn, by: D_.name };
    } else if (D_.kind === 'president' && D_.rel < 0.25 && s.poll < 0.33 && before >= 0.25) {
      say(s.turn, 'bad', `L’Élysée fait savoir que la patience de ${D_.name} a des limites. Un remaniement de Premier ministre circule dans la presse.`);
      (report.events = report.events || []).push({ kind: 'duo', title: 'Menace de renvoi', text: `${D_.name} pourrait vous remplacer si votre relation et vos sondages ne se redressent pas.`, cost: 0 });
    }
  }
  // son poids dans les votes : il pousse ou freine les députés de son camp
  function duoVoteBonus(s, f) {
    const D_ = s.duo; if (!D_ || !D_.party || D_.party !== f.id) return 0;
    return D_.kind === 'cohab' ? -0.3 + 0.6 * D_.rel : 0.8 * (D_.rel - 0.5);
  }
  function duoSet(s, k, v) { duoInit(s); if (!(k in s.duo.meet)) return { ok: false }; s.duo.meet[k] = clamp(+v, 0, 1); return { ok: true }; }
  function duoStats(s) {
    if (s.coalitionOffers && !s.duo) return null;
    duoInit(s); const D_ = s.duo;
    return { ...D_, K: { ...DUO_KIND[D_.kind], ...duoTitle(D_) }, partyObj: D_.party ? pty(s, D_.party) : null, target: duoTarget(s), parts: duoParts(s), agenda: D_.agenda.map(x => ({ ...x, name: POL[x.id].name, now: s.pol[x.id], moved: x.dir * (s.pol[x.id] - x.from) })) };
  }
  // --------------------------------------------------------------------------- rapports de force : six puissances qui ont une stratégie, une mémoire et un rang qui bouge
  // base : composantes de puissance (comme pwSelf) ; g : croissance ; dep : qui dépend de qui (Md€ par an, pour un pays de la taille de la France)
  const WPA = [
    { id: 'usa', pid: 'atlantique', name: 'États-Unis', short: 'Washington', color: '#3b5bdb', base: { military: 1, tech: 1, money: 1, critical: 0.5, influence: 0.9 }, g: 0.02,
      wants: ['Que l’Europe achète ses armes et son gaz', 'Contenir la Chine, y compris chez ses alliés'], friends: ['ru'], foes: ['chine', 'russie'],
      dep: { mine: [['Logiciels et nuage', 'cyber', 25, 0.7], ['Gaz liquéfié', 'energie', 8, 0.6, 'gas'], ['Armes et composants', 'defense', 6, 0.5], ['Puces de pointe', 'puces', 5, 0.8], ['Médicaments et biotech', 'biotech', 8, 0.4], ['Pièces d’avion et moteurs', 'aeronautique', 4, 0.3], ['Dispositifs médicaux et imagerie', 'medtech', 6, 0.4]], theirs: [['Avions et moteurs', 'aeronautique', 18], ['Luxe et cosmétiques', 'luxe', 12], ['Vins, fromages et spiritueux', 'agrofood', 7], ['Médicaments', 'pharma', 10], ['Machines et robots', 'robot', 6], ['Services financiers et gestion d’actifs', 'place', 6], ['Voitures haut de gamme', 'automobile', 3]] },
      retal: 'Washington taxe votre luxe et vos vins', offers: ['f35', 'gnl'] },
    { id: 'chine', pid: 'orient', name: 'Chine', short: 'Pékin', color: '#d9480f', base: { military: 0.7, tech: 0.75, money: 0.4, critical: 0.95, influence: 0.7 }, g: 0.04,
      wants: ['Écouler ses voitures, panneaux et batteries', 'Garder l’accès à vos technologies'], friends: ['russie'], foes: ['usa', 'inde'],
      dep: { mine: [['Électronique et puces', 'puces', 40, 0.5], ['Batteries et panneaux', 'batteries', 15, 0.8], ['Terres rares et gallium', 'batteries', 4, 0.95], ['Voitures électriques', 'automobile', 8, 0.3], ['Textile, jouets, électroménager', 'industrie', 14, 0.2], ['Machines, robots et équipements', 'robot', 8, 0.3], ['Principes actifs des médicaments', 'pharma', 5, 0.85], ['Dispositifs médicaux', 'medtech', 4, 0.3]], theirs: [['Avions', 'aeronautique', 12], ['Cosmétiques et luxe', 'luxe', 10], ['Machines de pointe', 'industrie', 8], ['Vins, lait et alimentation', 'agrofood', 5], ['Voitures et pièces', 'automobile', 3], ['Centrales nucléaires et ingénierie', 'nucleaire_ex', 2]] },
      retal: 'Pékin taxe votre cognac, votre porc et vos avions', offers: ['usine_bat', 'airbus'] },
    { id: 'golfe', pid: 'sud', name: 'Golfe et pays émergents', short: 'Riyad', color: '#2b8a3e', base: { military: 0.35, tech: 0.25, money: 0.2, critical: 0.6, influence: 0.4 }, g: 0.03,
      wants: ['Des contrats d’armement et de nucléaire civil', 'Placer ses fonds souverains'], friends: [], foes: [],
      dep: { mine: [['Pétrole', 'energie', 25, 0.8, 'oil'], ['Gaz', 'energie', 10, 0.7, 'gas'], ['Engrais', 'agriculture', 3, 0.5], ['Plastiques et chimie', 'industrie', 4, 0.3], ['Cuivre et minerais', 'batteries', 3, 0.6]], theirs: [['Trains, métros et équipements', 'ferro', 12], ['Céréales', 'agriculture', 6], ['Armes', 'defense', 5], ['Luxe', 'luxe', 4], ['Centrales nucléaires', 'nucleaire_ex', 4], ['Gestion d’actifs et banques', 'place', 3]] },
      retal: 'Le Golfe réduit ses livraisons de pétrole', offers: ['fonds', 'rafale'] },
    { id: 'russie', name: 'Russie', short: 'Moscou', color: '#5f3dc4', base: { military: 0.75, tech: 0.3, money: 0.1, critical: 0.7, influence: 0.35 }, gdp: 2000, g: 0.005,
      wants: ['Diviser les Européens', 'Faire lever les sanctions'], friends: ['chine'], foes: ['usa', 'ru'],
      dep: { mine: [['Uranium enrichi', 'energie', 1.5, 0.9, 'ura'], ['Engrais', 'agriculture', 2, 0.5], ['Métaux (nickel, titane)', 'aeronautique', 2, 0.6]], theirs: [['Machines', 'robot', 3], ['Médicaments', 'pharma', 2], ['Luxe', 'luxe', 1]] },
      retal: 'Moscou lance des cyberattaques et coupe ses livraisons d’engrais', offers: ['gaz_ru'], hostile0: 0.9 },
    { id: 'inde', name: 'Inde', short: 'New Delhi', color: '#e8590c', base: { military: 0.45, tech: 0.35, money: 0.15, critical: 0.3, influence: 0.45 }, gdp: 3800, g: 0.065,
      wants: ['Des transferts de technologie', 'Diversifier ses fournisseurs d’armes'], friends: [], foes: ['chine'],
      dep: { mine: [['Médicaments génériques', 'pharma', 6, 0.6], ['Services informatiques', 'numerique', 5, 0.3], ['Textile', 'industrie', 3, 0.2], ['Acier', 'industrie', 2, 0.3]], theirs: [['Avions et armes', 'aeronautique', 6], ['Machines et robots', 'robot', 5], ['Centrales nucléaires', 'nucleaire_ex', 3], ['Métros et trains', 'ferro', 2]] },
      retal: 'New Delhi gèle ses commandes d’armement', offers: ['rafale_in'] },
    { id: 'ru', name: 'Royaume-Uni', short: 'Londres', color: '#1971c2', base: { military: 0.4, tech: 0.5, money: 0.45, critical: 0.15, influence: 0.5 }, gdp: 3300, g: 0.012,
      wants: ['Retrouver l’accès au marché unique', 'Peser sur la défense européenne'], friends: ['usa'], foes: ['russie'],
      dep: { mine: [['Services financiers', 'place', 10, 0.4], ['Pétrole de la mer du Nord', 'energie', 4, 0.3, 'oil'], ['Médicaments', 'pharma', 4, 0.3], ['Voitures', 'automobile', 3, 0.2]], theirs: [['Vins, fromages et alimentation', 'agrofood', 8], ['Voitures et pièces', 'automobile', 6], ['Avions', 'aeronautique', 4], ['Luxe', 'luxe', 4], ['Cybersécurité et logiciels', 'cyber', 2]] },
      retal: 'Londres freine l’accès de vos banques à la City', offers: ['defense_ru'] }
  ];
  WPA.push(
    { id: 'asie', name: 'Japon et Corée du Sud', short: 'Tokyo et Séoul', color: '#c2255c', base: { military: 0.4, tech: 0.9, money: 0.6, critical: 0.2, influence: 0.5 }, gdp: 5600, g: 0.012,
      wants: ['Sécuriser leurs chaînes de puces et de batteries', 'Des partenaires face à la Chine'], friends: ['usa'], foes: ['chine'],
      dep: { mine: [['Puces mémoire et écrans', 'puces', 10, 0.6], ['Voitures et pièces', 'automobile', 6, 0.2], ['Robots et machines-outils', 'robot', 5, 0.4], ['Batteries', 'batteries', 4, 0.4]], theirs: [['Luxe et cosmétiques', 'luxe', 6], ['Vins et fromages', 'agrofood', 4], ['Avions', 'aeronautique', 4], ['Médicaments', 'pharma', 3], ['Centrales nucléaires', 'nucleaire_ex', 1]] },
      retal: 'Tokyo et Séoul gèlent leurs projets d’usines chez vous', offers: ['puces_jp'] },
    { id: 'afrique', name: 'Afrique', short: 'Les capitales africaines', color: '#e67700', base: { military: 0.2, tech: 0.1, money: 0.1, critical: 0.6, influence: 0.3 }, gdp: 3000, g: 0.045,
      wants: ['Des investissements et des formations', 'Transformer ses minerais sur place'], friends: [], foes: [],
      dep: { mine: [['Cacao, café et fruits', 'agriculture', 4, 0.3], ['Uranium, cobalt et minerais', 'batteries', 3, 0.7], ['Pétrole et gaz', 'energie', 6, 0.5, 'oil']], theirs: [['Céréales et alimentation', 'agrofood', 5], ['Trains, ports et équipements', 'ferro', 4], ['Médicaments', 'pharma', 4], ['Banques et assurances', 'place', 2], ['Centrales électriques', 'nucleaire_ex', 2]] },
      retal: 'Plusieurs capitales africaines se tournent vers Pékin et Moscou', offers: ['minerais_af'] },
    { id: 'latam', name: 'Amérique latine', short: 'Brasília', color: '#0ca678', base: { military: 0.25, tech: 0.2, money: 0.15, critical: 0.55, influence: 0.3 }, gdp: 5000, g: 0.025,
      wants: ['Exporter son agriculture en Europe', 'Valoriser son lithium et son cuivre'], friends: [], foes: [],
      dep: { mine: [['Lithium et cuivre', 'batteries', 3, 0.7], ['Soja et viande', 'agriculture', 5, 0.3], ['Pétrole', 'energie', 3, 0.3, 'oil']], theirs: [['Avions', 'aeronautique', 4], ['Machines et robots', 'robot', 3], ['Vins et fromages', 'agrofood', 2], ['Trains et métros', 'ferro', 2]] },
      retal: 'Le Mercosur suspend vos marchés publics', offers: ['mercosur'] }
  );
  const WPAM = Object.fromEntries(WPA.map(a => [a.id, a]));
  const ESC = ['Coopération', 'Relation normale', 'Frictions', 'Guerre commerciale', 'Sanctions'];
  const WP_VIA = { nation: { name: 'Seul', k: 1 }, ue: { name: 'Avec l’Union', k: 3 }, allies: { name: 'Avec les alliés (G7)', k: 2.5 } };
  // ce que l'acteur vous propose quand la relation le permet
  const WP_OFFERS = {
    f35: { who: 'usa', title: 'Acheter des avions de combat américains', text: 'Washington propose un contrat d’avions de combat : la relation s’améliore et l’OTAN applaudit, mais votre industrie de défense perd une commande.', yes: s => { wpRel(s, 'usa', 0.08); wpTrust(s, 'usa', 0.1); if (s.fil) s.fil.size.defense = clamp((s.fil.size.defense || 1) * 0.95, 0.4, 12); tfxAdd(s, 'Avions de combat américains', { money: 3 }, 16); } },
    gnl: { who: 'usa', title: 'Gaz liquéfié américain à long terme', text: 'Un contrat de gaz sur dix ans : sécurité d’approvisionnement contre un prix plus élevé.', yes: s => { wpRel(s, 'usa', 0.05); s.pw.measures.push({ pid: 'sud', id: 'gnl_us', at: s.turn, dep: 0.15 }); tfxAdd(s, 'Contrat de gaz américain', { money: 1, fx: { energie: -0.005 } }, 20); } },
    usine_bat: { who: 'chine', title: 'Une usine chinoise de batteries chez vous', text: 'Un géant chinois s’installe (3 000 emplois) si vous baissez vos droits sur ses voitures électriques. Washington grince.', yes: s => { if (s.fil) s.fil.size.batteries = clamp((s.fil.size.batteries || 1) * 1.25, 0.4, 12); wpSet(s, 'chine', 'tariff', 0); wpRel(s, 'chine', 0.08); wpRel(s, 'usa', -0.04); tfxAdd(s, 'Usine chinoise de batteries', { fx: { emploi: 0.003, industrie: 0.006 } }, 24); } },
    airbus: { who: 'chine', title: 'Une commande géante d’avions', text: 'Pékin commande 150 avions à l’industrie européenne, en échange d’une visite d’État sans critique sur les droits de l’homme.', yes: s => { wpRel(s, 'chine', 0.06); tfxAdd(s, 'Commande chinoise d’avions', { fx: { aeronautique: 0.02, exportations: 0.006 } }, 12); s.moodTemp.progressistes = (s.moodTemp.progressistes || 0) - 0.02; } },
    fonds: { who: 'golfe', title: 'Un fonds souverain investit chez vous', text: 'Un fonds du Golfe place 10 Md€ dans vos infrastructures et vos entreprises.', yes: s => { wpRel(s, 'golfe', 0.06); tfxAdd(s, 'Investissement d’un fonds du Golfe', { fx: { entreprises: 0.01, infrastructures: 0.006 } }, 16); s.moodTemp.progressistes = (s.moodTemp.progressistes || 0) - 0.01; } },
    rafale: { who: 'golfe', title: 'Un contrat d’avions de combat', text: 'Le Golfe commande des avions de combat à votre industrie. Les ONG protestent.', yes: s => { wpRel(s, 'golfe', 0.06); if (s.fil) s.fil.size.defense = clamp((s.fil.size.defense || 1) * 1.08, 0.4, 12); tfxAdd(s, 'Contrat d’armement dans le Golfe', { money: -2, fx: { aeronautique: 0.01 } }, 12); s.moodTemp.progressistes = (s.moodTemp.progressistes || 0) - 0.015; } },
    gaz_ru: { who: 'russie', title: 'Du gaz russe à bas prix', text: 'Moscou propose du gaz bon marché si vous assouplissez vos sanctions. Vos alliés y verraient une trahison.', yes: s => { wpSet(s, 'russie', 'sanc', 0); wpRel(s, 'russie', 0.1); wpRel(s, 'usa', -0.08); wpTrust(s, 'ru', -0.1); if (s.eu) Object.keys(s.eu.blocRel).forEach(b => { s.eu.blocRel[b] = clamp(s.eu.blocRel[b] - 0.06, 0, 1); }); tfxAdd(s, 'Gaz russe', { fx: { energie: 0.02, pouvoir_achat: 0.004 } }, 12); } },
    rafale_in: { who: 'inde', title: 'Une commande indienne contre de la technologie', text: 'New Delhi commande avions et sous-marins si vous transférez une partie de la technologie.', yes: s => { wpSet(s, 'inde', 'tech', Math.max(0.5, wpM(s, 'inde').tech)); wpRel(s, 'inde', 0.08); if (s.fil) s.fil.size.defense = clamp((s.fil.size.defense || 1) * 1.1, 0.4, 12); tfxAdd(s, 'Commande indienne', { money: -3, fx: { aeronautique: 0.012 } }, 16); } },
    puces_jp: { who: 'asie', title: 'Une usine de puces japonaise chez vous', text: 'Un géant japonais construit une usine de puces mémoire, si l’État en finance une partie.', yes: s => { if (s.fil) s.fil.size.puces = clamp((s.fil.size.puces || 1) * 1.2, 0.4, 12); tfxAdd(s, 'Usine japonaise de puces', { money: 1.5, fx: { emploi: 0.002, tech: 0.008 } }, 16); wpRel(s, 'asie', 0.06); } },
    minerais_af: { who: 'afrique', title: 'Un partenariat minier contre de la formation', text: 'Des pays africains garantissent cobalt et uranium si vous financez écoles d’ingénieurs et raffineries sur place.', yes: s => { wpRel(s, 'afrique', 0.08); tfxAdd(s, 'Partenariat minier africain', { money: 1 }, 16); s.pw.measures.push({ pid: 'orient', id: 'minerais_af', at: s.turn, dep: 0.12 }); if (s.fil) s.fil.size.batteries = clamp((s.fil.size.batteries || 1) * 1.08, 0.4, 12); } },
    mercosur: { who: 'latam', title: 'L’accord avec le Mercosur', text: 'Vos voitures, machines et vins entrent sans droits ; leur bœuf et leur soja aussi. Les agriculteurs protestent.', yes: s => { wpRel(s, 'latam', 0.08); tfxAdd(s, 'Accord avec le Mercosur', { fx: { exportations: 0.008, industrie: 0.004, agriculture: -0.01 }, grp: { ruraux: -0.03, entrepreneurs: 0.01 } }, 24); } },
    defense_ru: { who: 'ru', title: 'Un traité de défense avec Londres', text: 'Un partenariat de défense et d’industrie d’armement : dissuasion commune, programmes partagés.', yes: s => { wpRel(s, 'ru', 0.08); tfxAdd(s, 'Traité de défense avec Londres', { fx: { securite: 0.006 } }, 24); } }
  };
  function wpInit(s) {
    if (s.wp) { WPA.forEach(A => { if (!s.wp.a[A.id]) wpNew(s, A); }); return; }
    s.wp = { a: {}, goal: { rank: null, year: START_YEAR + 6 }, log: [] };
    WPA.forEach(A => wpNew(s, A));
    s.wp.meD = {};
  }
  function wpNew(s, A) {
    { s.wp.a[A.id] = { d: {}, trust: 0.5, grudge: A.hostile0 ? 0.6 : 0, m: { tariff: 0, export: 0, sanc: A.hostile0 ? 0.6 : 0, invest: 0, aid: 0, tech: 0, arms: 0, via: A.hostile0 ? 'ue' : 'nation' }, rel: A.pid ? null : (A.hostile0 ? 0.15 : 0.55), gdp: A.gdp || null, H: 0, intent: null, offer: null, mem: [], coal: A.hostile0 ? { via: 'ue', ok: true, at: 0 } : null }; s.wp.a[A.id].H = wpH(s.wp.a[A.id].m); s.wp.a[A.id].esc = wpEsc(s.wp.a[A.id].m); }
  }
  const wpM = (s, id) => { wpInit(s); return s.wp.a[id].m; };
  function wpRelOf(s, id) { const A = WPAM[id]; return A.pid ? s.rel[A.pid] : s.wp.a[id].rel; }
  function wpRel(s, id, d) { const A = WPAM[id]; if (A.pid) s.rel[A.pid] = clamp(s.rel[A.pid] + d, 0, 1); else s.wp.a[id].rel = clamp(s.wp.a[id].rel + d, 0, 1); }
  function wpTrust(s, id, d) { wpInit(s); s.wp.a[id].trust = clamp(s.wp.a[id].trust + d, 0, 1); }
  function wpSet(s, id, k, v) {
    wpInit(s); pwInit(s); const a = s.wp.a[id], A = WPAM[id]; if (!a) return { ok: false };
    if (k === 'via') { a.m.via = WP_VIA[v] ? v : 'nation'; if (A.pid) pwSet(s, A.pid, 'via', v === 'ue' ? 'ue' : 'nation'); return { ok: true }; }
    if (!(k in a.m)) return { ok: false };
    a.m[k] = clamp(+v, 0, k === 'tariff' ? 0.4 : 1);
    if (A.pid) { if (k === 'tariff') pwSet(s, A.pid, 'tariff', a.m.tariff); if (k === 'invest') pwSet(s, A.pid, 'invest', a.m.invest); if (k === 'sanc') pwSet(s, A.pid, 'sanc', Math.round(a.m.sanc * 3)); if (k === 'aid') pwSet(s, A.pid, 'aid', a.m.aid * 4); }
    return { ok: true };
  }
  // hostilité et coopération : l'échelle d'escalade
  function wpH(m) { return m.tariff / 0.4 + (m.stw || 0) / 0.3 + m.export + 1.5 * m.sanc + 0.5 * m.invest + 0.8 * (m.dst || 0); }
  function wpC(m) { return m.aid + m.tech + m.arms; }
  function wpEsc(m) { const H = wpH(m), C = wpC(m); return m.sanc > 0.4 || H >= 2 ? 4 : H >= 1 ? 3 : H >= 0.35 ? 2 : C > 0.3 && H < 0.15 ? 0 : 1; }
  // les composantes de puissance d'un acteur : sa base, sa croissance, et ce que vos mesures lui font
  function wpComp(s, id) {
    wpInit(s); const A = WPAM[id], a = s.wp.a[id], us = pwGdp(s, 'atlantique');
    const market = A.pid ? pwGdp(s, A.pid) / us : (a.gdp || A.gdp) / us;
    const c = { market, ...A.base }; Object.entries(a.d).forEach(([k, v]) => { c[k] = clamp((c[k] || 0) + v, 0, 1.3); });
    return c;
  }
  // qui dépend de qui (P2), à l'échelle de votre économie
  function wpDeps(s, id) {
    const A = WPAM[id], k = s.gdp / 2600, them = A.pid ? pwGdp(s, A.pid) : (s.wp.a[id].gdp || A.gdp);
    const mine = A.dep.mine.map(([what, fil, v, crit], i) => { const f = flowCalc(s, id, i); return { what, fil, v: f.imp, base: f.base, sub: f.sub, t: f.t, n: f.n, crit, i }; });
    const retS = new Set((s.retal || []).filter(x => x.power === A.pid).map(x => x.sector));
    const theirs = A.dep.theirs.map(([what, fil], i) => { const f = flowXCalc(s, id, i); return { what, fil, v: f.x, base: f.base, xs: f.xs, i, taxed: retS.has(FLOW_TS[fil]) }; });
    const myPain = mine.reduce((a, x) => a + x.v * (0.5 + x.crit), 0) / s.gdp, theirPain = theirs.reduce((a, x) => a + x.v, 0) / them;
    return { mine, theirs, myPain, theirPain, ratio: clamp((theirPain / Math.max(1e-5, myPain)) * 8, 0.05, 5) };
  }
  // coalitions (P4) : l'Union ou les alliés suivent-ils ?
  function wpCoalOdds(s, id, via) {
    if (via === 'ue') return pwEUok(s) * (id === 'russie' ? 1.3 : 1);
    if (via === 'allies') return clamp(0.25 + 0.5 * (s.rel.atlantique - 0.4) + (WPAM[id].foes.includes('usa') || WPAM.usa.foes.includes(id) ? 0.25 : -0.2) + 0.2 * ((s.pw && s.pw.cred) - 0.5), 0.03, 0.9);
    return 1;
  }
  function wpK(s, id) { const a = s.wp.a[id], v = a.m.via; return v === 'nation' ? 1 : a.coal && a.coal.via === v && a.coal.ok ? WP_VIA[v].k : 1; }
  // l'effet de vos mesures, par an : sur leur puissance, sur la vôtre, sur votre budget
  function wpEffects(s, id, mOverride) {
    const a = s.wp.a[id], m = mOverride || a.m, k = mOverride ? (m.via === 'nation' ? 1 : WP_VIA[m.via].k) : wpK(s, id), D = wpDeps(s, id), exp = clamp(D.theirPain * 40, 0.2, 2);
    const them = { market: -0.004 * (m.tariff / 0.25) * k * exp - 0.003 * m.sanc * k + 0.003 * m.aid, tech: -0.006 * m.export * k - 0.002 * m.invest * k + 0.006 * m.tech, money: -0.006 * m.sanc * k, military: 0.006 * m.arms, influence: -0.002 * m.sanc * k + 0.002 * m.aid };
    const sc = s.gdp / 2600, lostX = D.theirs.reduce((x, t) => x + t.v, 0) * (0.3 * m.tariff / 0.25 * (0.5 + 0.5 * (a.esc || 0) / 4) + 0.25 * m.export + 0.5 * m.sanc);
    const money = -4 * m.aid * sc + 1.5 * m.tech * sc + 3 * m.arms * sc - 0.25 * lostX;
    const me = { influence: 0.004 * m.aid + 0.002 * m.arms - 0.001 * m.sanc * (m.via === 'nation' ? 1 : 0), tech: -0.0015 * m.tech, military: 0 };
    return { them, me, money, lostX, k };
  }
  function wpIdxDelta(fx) { return Math.round(100 * Object.entries(fx).reduce((a, [k2, v]) => a + (PW_W[k2] || 0) * v, 0) * 4 * 10) / 10; }
  function wpTurn(s, report) {
    wpInit(s); if (s.forecast) return;
    const W = s.wp;
    WPA.forEach(A => {
      if (A.pid && s.pw && s.pw.set[A.pid]) W.a[A.id].m.tariff = s.pw.set[A.pid].tariff;
      const a = W.a[A.id], m = a.m, H = wpH(m), C = wpC(m), say = (kind, text) => { a.mem.unshift({ turn: s.turn, kind, text }); a.mem = a.mem.slice(0, 10); };
      // la croissance propre des acteurs hors du modèle commercial
      if (!A.pid) a.gdp = (a.gdp || A.gdp) * (1 + (A.g + 0.02 + 0.01 * s.macro.cycle) / 4);
      // coalition : on vérifie une fois, au moment où l'on durcit le ton
      if (m.via !== 'nation' && H > 0.2 && (!a.coal || a.coal.via !== m.via || (!a.coal.ok && s.turn - a.coal.at >= 4))) { const ok = sideRand(s, 31 + WPA.indexOf(A)) < wpCoalOdds(s, A.id, m.via); a.coal = { via: m.via, ok, at: s.turn }; say(ok ? 'good' : 'bad', ok ? `${WP_VIA[m.via].name.replace('Avec', 'Avec')} : la riposte commune est décidée.` : `${m.via === 'ue' ? 'L’Union' : 'Vos alliés'} refuse${m.via === 'ue' ? '' : 'nt'} de vous suivre : vous agissez seul.`); if (!ok && s.pw) s.pw.cred = clamp(s.pw.cred - 0.03, 0, 1); }
      // vos mesures font bouger leur puissance, lentement
      const E = wpEffects(s, A.id);
      Object.entries(E.them).forEach(([k2, v]) => { a.d[k2] = clamp((a.d[k2] || 0) * 0.985 + v, -0.4, 0.4); });
      // mémoire : les coups se paient, la confiance se gagne lentement et se perd vite
      const dH = H - a.H; a.H = H;
      a.grudge = clamp(a.grudge * 0.96 + Math.max(0, dH) * 0.35 * (1 / Math.sqrt(E.k)), 0, 1);
      a.trust = clamp(a.trust + 0.02 * C - 0.04 * H - 0.25 * Math.max(0, dH) + 0.004, 0, 1);
      const prevEsc = a.esc || 0; a.esc = wpEsc(m);
      // alliances : frapper un acteur fâche ses amis, l'aider fâche ses ennemis
      A.friends.forEach(f => { if (Math.max(0, dH) > 0.05) wpTrust(s, f, -0.05 * dH); });
      A.foes.forEach(f => { if (C > 0.3 && WPAM[f]) wpTrust(s, f, -0.01 * C); });
      // la relation suit la confiance et la rancune
      if (!A.pid) a.rel = clamp(a.rel + 0.15 * (clamp(0.5 + 0.5 * (a.trust - 0.5) - 0.6 * a.grudge + 0.1 * C, 0.03, 0.97) - a.rel), 0, 1);
      // leur stratégie (P1) : préparer une riposte, presser, ou proposer
      if (a.intent && a.intent.due === s.turn) {
        const I_ = a.intent; a.intent = null;
        if (I_.kind === 'retal' && H >= I_.H - 0.05) {
          const k2 = E.k;
          if (A.pid && sideRand(s, 41 + WPA.indexOf(A)) < 0.85 / Math.sqrt(k2)) { const sec = (RETALIATION[A.pid] || { sectors: [] }).sectors.find(x => !(s.retal || []).some(c => c.power === A.pid && c.sector === x)); if (sec) (s.retal = s.retal || []).push({ power: A.pid, sector: sec, level: 0.25, since: s.turn, prov: provocation(s, A.pid) + 0.3 }); }
          if (!A.pid) tfxAdd(s, A.retal, { fx: A.id === 'russie' ? { energie: -0.02, securite: -0.01, agriculture: -0.01 } : A.id === 'inde' ? { aeronautique: -0.015 } : { finance: -0.015 } }, 8);
          say('bad', `${A.retal}.`); log(s, 'crise', `${A.name} riposte : ${A.retal.charAt(0).toLowerCase() + A.retal.slice(1)}.`);
          (report.events = report.events || []).push({ kind: 'wp_retal', title: `${A.name} riposte`, text: `${A.retal}. ${k2 > 1 ? 'La riposte commune en limite la portée.' : 'Seul, vous encaissez le coup.'}`, cost: 0 });
        } else if (I_.kind === 'retal') { say('good', `${A.short} renonce à riposter : vous avez desserré l’étau.`); }
      }
      if (!a.intent && dH > 0.08) { a.intent = { kind: 'retal', due: s.turn + 1, H, text: `${A.short} prépare sa riposte : ${A.retal.charAt(0).toLowerCase() + A.retal.slice(1)}. Baisser vos mesures ce trimestre peut l’éviter.` }; say('warn', a.intent.text); }
      // pression : aider leurs rivaux
      if (A.id === 'usa' && (W.a.chine.m.tech > 0.3 || W.a.russie.m.sanc < 0.3) && !a.intent && sideRand(s, 51) < 0.25) { a.intent = { kind: 'press', due: s.turn + 1, H, text: `Washington menace de sanctionner vos entreprises qui travaillent avec ${W.a.chine.m.tech > 0.3 ? 'Pékin' : 'Moscou'}.` }; say('warn', a.intent.text); wpRel(s, 'usa', -0.02); }
      // offres (quand la relation le permet)
      if (a.offer && s.turn > a.offer.until) { a.offer = null; a.offerAt = s.turn; }
      const rel = wpRelOf(s, A.id);
      if (!a.offer && s.turn - (a.offerAt ?? -99) >= 8 && rel > 0.5 && a.grudge < 0.3 && sideRand(s, 61 + WPA.indexOf(A)) < 0.12) { const o = A.offers[Math.floor(sideRand(s, 71) * A.offers.length)]; if (o && !(a.done || []).includes(o)) { a.offer = { id: o, until: s.turn + 2 }; say('offer', `Offre : ${WP_OFFERS[o].title.toLowerCase()}.`); } }
      if (prevEsc !== a.esc) say(a.esc > prevEsc ? 'bad' : 'good', `La relation passe au cran « ${ESC[a.esc].toLowerCase()} ».`);
    });
    // vos propres gains de puissance (aide, armes, transferts) s'accumulent lentement
    W.meD = W.meD || {}; const tot = {}; WPA.forEach(A => { const E = wpEffects(s, A.id); Object.entries(E.me).forEach(([k2, v]) => { tot[k2] = (tot[k2] || 0) + v; }); if (s.fil && W.a[A.id].m.arms > 0) s.fil.size.defense = clamp((s.fil.size.defense || 1) * (1 + 0.004 * W.a[A.id].m.arms), 0.4, 12); });
    Object.keys(PW_W).forEach(k2 => { W.meD[k2] = clamp((W.meD[k2] || 0) * 0.985 + (tot[k2] || 0), -0.3, 0.3); });
    // l'objectif de rang (P6)
    const g = W.goal; if (g.rank && START_YEAR + Math.floor(s.turn / 4) >= g.year && !g.done) { const r = wpRanking(s).find(x => x.me).rank; g.done = r <= g.rank ? 'ok' : 'ko'; if (g.done === 'ok') { s.capital = clamp(s.capital + 6, 0, CAP_MAX); s.ind.confiance = clamp(s.ind.confiance + 0.02, 0, 1); log(s, 'bonus', `Objectif atteint : le pays est ${r}e puissance du classement.`); } else log(s, 'crise', `Objectif manqué : le pays n’est que ${r}e puissance du classement.`); }
  }
  // --------------------------------------------------------------------------- les échanges produit par produit : produire chez soi, taxer un secteur précis
  // ce que vous achetez à une puissance baisse quand votre propre filière devient capable de le produire ; un droit ciblé accélère la bascule, au prix de prix plus hauts
  const FLOW_TS = { numerique: 'numerique', puces: 'numerique', batteries: 'automobile', energie: 'energie', defense: 'aeronautique', aeronautique: 'aeronautique', pharma: 'pharma', agriculture: 'agri', luxe: 'industrie', industrie: 'industrie', finance: 'finance', automobile: 'automobile', biotech: 'pharma' };
  const FLOW_IND = { numerique: 'tech', pharma: 'medicaments', agriculture: 'agriculture', finance: 'finance', aeronautique: 'aeronautique', industrie: 'industrie', automobile: 'automobile' };
  // part que votre production nationale a reprise depuis le début du mandat (0 = rien, 1 = tout)
  function flowSub(s, fil, sizeOverride, kind) {
    if (fil === 'energie') {
      // en volume : voitures électriques, transports, rénovation, centrales à gaz fermées ; l'uranium suit le parc nucléaire
      const E = energyImports(s); s.wp.e0 = s.wp.e0 || { oilF: E.oilF, gasF: E.gasF };
      if (kind === 'ura') return 0;
      return kind === 'gas' ? clamp(1 - E.gasF / s.wp.e0.gasF, -0.5, 0.9) : clamp(1 - E.oilF / s.wp.e0.oilF, -0.5, 0.9);
    }
    const F = FILM[fil];
    if (F && F.fresh) {
      s.wp.sov0 = s.wp.sov0 || {}; if (s.wp.sov0[fil] == null) s.wp.sov0[fil] = filSov(s, fil);
      const sov = sizeOverride != null ? clamp(0.08 + 0.18 * (sizeOverride - 1) + F.levers.reduce((a, l) => a + (l.sov || 0) * filLv(s, l.id), 0), 0.05, 0.9) : filSov(s, fil), s0 = s.wp.sov0[fil];
      return clamp((sov - s0) / Math.max(0.1, 1 - s0), 0, 0.9);
    }
    const ind = FLOW_IND[fil]; if (!ind) return 0;
    return clamp(1.5 * ((s.ind[ind] ?? 0.5) - ((s.indStart || {})[ind] ?? s.ind[ind] ?? 0.5)), 0, 0.7);
  }
  function flowTariffs(s, id) { wpInit(s); const a = s.wp.a[id]; a.st = a.st || {}; return a.st; }
  // un flux : ce que vous achetez aujourd'hui, ce que vous auriez acheté sans rien faire
  function flowNorms(s, id) { wpInit(s); const a = s.wp.a[id]; a.nm = a.nm || {}; return a.nm; }
  function flowCalc(s, id, i, tOverride, subOverride, nOverride) {
    const A = WPAM[id], [what, fil, v0, crit, kind] = A.dep.mine[i], k = s.gdp / 2600;
    const n = nOverride != null ? nOverride : (fil === 'energie' ? 0 : (flowNorms(s, id)[i] || 0));
    const t = tOverride != null ? tOverride : (flowTariffs(s, id)[i] || 0), sub = subOverride != null ? subOverride : flowSub(s, fil, null, kind);
    // énergie : la valeur suit aussi le prix (baril, gaz) ; l'uranium suit la taille du parc nucléaire
    let pf = 1; if (fil === 'energie') { const E = energyImports(s); pf = kind === 'ura' ? (s.grid ? gridCap(s, 'nuc') / Math.max(1, (s.grid.cap0.nuc || 1)) : 1) : E.price * (kind === 'oil' ? (s.oil ?? 75) / 75 : 1); }
    const base = v0 * k * pf, afterSub = base * (1 - (fil === 'energie' ? 1 : 0.85) * sub);
    // le droit ciblé fait baisser les achats : une partie est produite chez vous, le reste vient d'ailleurs, plus cher
    const drop = afterSub * clamp(1.4 * t, 0, 0.85), domShare = clamp(0.25 + sub + (FILM[fil] && FILM[fil].fresh ? 0.15 : 0), 0, 0.9);
    // normes et quotas : moins d'achats sans recette douanière ni vraie riposte, mais vos propres producteurs paient la mise aux normes
    const rem = afterSub - drop, dropN = rem * 0.5 * n;
    const imp = rem - dropN, dom = base * 0.85 * sub + (drop + dropN) * domShare, diverted = (drop + dropN) * (1 - domShare);
    const ncost = base * 0.06 * n;
    return { id, i, key: id + ':' + i, what, fil, crit, kind, t, n, sub, base, imp, dom, diverted, rev: imp * t, ncost, extra: imp * t * 0.9 + drop * (1 - domShare) * t * 0.5 + dropN * 0.3, ts: FLOW_TS[fil] || 'industrie' };
  }
  function flowAll(s) { wpInit(s); const out = []; WPA.forEach(A => A.dep.mine.forEach((_, i) => out.push(flowCalc(s, A.id, i)))); return out; }
  // effets cumulés sur l'économie : achats en moins, recettes, surcoût pour les ménages, production rapatriée
  function flowTotals(s) {
    const F = flowAll(s), imp = {}; let rev = 0, extra = 0, dom = 0, dImp = 0, ncost = 0;
    F.forEach(f => { rev += f.rev; extra += f.extra; ncost += f.ncost; if (f.fil === 'energie') return; const d = f.imp + f.diverted - f.base; imp[f.ts] = (imp[f.ts] || 0) + d; dImp += d; dom += f.dom; });
    return { imp, rev, extra, dImp, dom, ncost, F };
  }
  // vos ventes, produit par produit : la force de votre filière, leurs surtaxes, votre soutien à l'export
  function flowXCalc(s, id, i, xsOverride, sizeOverride) {
    const A = WPAM[id], [what, fil, v0] = A.dep.theirs[i], k = s.gdp / 2600, F = FILM[fil];
    const xs = xsOverride != null ? xsOverride : ((s.wp.a[id].xs || {})[i] || 0);
    const ind = FLOW_IND[fil] || (F && F.ind);
    const str = F && F.fresh ? 1 + 0.6 * ((sizeOverride ?? filSize(s, fil)) - 1) : 1 + 1.5 * (ind ? (s.ind[ind] ?? 0.5) - ((s.indStart || {})[ind] ?? s.ind[ind] ?? 0.5) : 0);
    const ret = (s.retal || []).some(x => x.power === A.pid && x.sector === FLOW_TS[fil]) ? 0.75 : 1;
    const wk = 1 - 0.12 * mkWarK(s, fil), base = v0 * k, x = base * Math.max(0.3, str) * ret * wk * (1 + 0.3 * xs), x0 = base * Math.max(0.3, str) * ret * wk;
    return { id, i, what, fil, xs, base, x, x0, gain: x - x0, cost: 0.06 * base * xs, ts: FLOW_TS[fil] || 'industrie', str };
  }
  function flowXSet(s, id, i, v) { wpInit(s); const a = s.wp.a[id]; if (!a || !WPAM[id].dep.theirs[i]) return { ok: false }; (a.xs = a.xs || {})[i] = clamp(+v, 0, 1); return { ok: true }; }
  function flowXAll(s) { wpInit(s); const out = []; WPA.forEach(A => A.dep.theirs.forEach((_, i) => out.push(flowXCalc(s, A.id, i)))); return out; }
  function flowXTotals(s) { const F = flowXAll(s), exp = {}; let cost = 0, gain = 0; F.forEach(f => { exp[f.ts] = (exp[f.ts] || 0) + f.gain; cost += f.cost; gain += f.gain; }); return { exp, cost, gain, F }; }
  function flowXSupport(s, fil) { if (!s.wp) return 0; let w = 0, n = 0; WPA.forEach(A => A.dep.theirs.forEach((x, i) => { if (x[1] === fil) { w += (((s.wp.a[A.id] || {}).xs || {})[i] || 0) * x[2]; n += x[2]; } })); return n ? w / n : 0; }
  function flowXForecast(s, id, i, xsOverride) {
    const fil = WPAM[id].dep.theirs[i][1], F = FILM[fil], xs = xsOverride != null ? xsOverride : (((s.wp.a[id].xs || {})[i]) || 0);
    const g0 = F && F.fresh ? filGrowthParts(s, fil).filter(p => p.kind !== 'xsup').reduce((a, p) => a + p.value, 0) : 0;
    const run = v => Array.from({ length: 13 }, (_, q) => flowXCalc(s, id, i, v, F && F.fresh ? filSize(s, fil) * Math.pow(1 + g0 + 0.08 * v, q / 4) : null));
    const withX = run(xs), without = run(0);
    return { withX, without, x: withX.map(f => f.x), x0: without.map(f => f.x), last: withX[12], last0: without[12] };
  }
  function flowSet(s, id, i, v) {
    wpInit(s); const A = WPAM[id]; if (!A || !A.dep.mine[i]) return { ok: false };
    const st = flowTariffs(s, id); st[i] = clamp(+v, 0, 0.5); flowStw(s, id);
    return { ok: true };
  }
  // le poids de vos droits ciblés compte dans l'escalade ; les normes beaucoup moins (on les conteste devant l'OMC plutôt que de riposter)
  function flowStw(s, id) { const A = WPAM[id], st = flowTariffs(s, id), nm = flowNorms(s, id), tot = A.dep.mine.reduce((a, x) => a + x[2], 0); s.wp.a[id].m.stw = A.dep.mine.reduce((a, x, j) => a + ((st[j] || 0) + 0.06 * (nm[j] || 0)) * x[2], 0) / tot; }
  function flowNSet(s, id, i, v) { wpInit(s); const A = WPAM[id]; if (!A || !A.dep.mine[i] || A.dep.mine[i][1] === 'energie') return { ok: false }; flowNorms(s, id)[i] = clamp(+v, 0, 1); flowStw(s, id); return { ok: true }; }
  // la protection d'une filière naissante l'aide à grandir
  function flowProtect(s, fil) { if (!s.wp) return 0; let w = 0, n = 0; WPA.forEach(A => A.dep.mine.forEach((x, i) => { if (x[1] === fil) { w += (((s.wp.a[A.id].st || {})[i] || 0) + 0.25 * ((s.wp.a[A.id].nm || {})[i] || 0)) * x[2]; n += x[2]; } })); return n ? w / n : 0; }
  // trois ans devant : avec vos droits, sans droits, et ce que produit le pays
  function flowForecast(s, id, i, tOverride, nOverride) {
    const A = WPAM[id], fil = A.dep.mine[i][1], F = FILM[fil], t = tOverride != null ? tOverride : (flowTariffs(s, id)[i] || 0), nn = nOverride != null ? nOverride : (fil === 'energie' ? 0 : (flowNorms(s, id)[i] || 0));
    const g0 = F && F.fresh ? filGrowthParts(s, fil).filter(p => p.kind !== 'protect').reduce((a, p) => a + p.value, 0) : 0;
    const sub0 = flowSub(s, fil, null, A.dep.mine[i][4]), run = (tt, n) => Array.from({ length: 13 }, (_, q) => {
      let sub; const pr = tt + 0.25 * n;
      if (F && F.fresh) { const g = g0 + 0.25 * pr; sub = flowSub(s, fil, filSize(s, fil) * Math.pow(1 + g, q / 4)); }
      else sub = fil === 'energie' ? sub0 : clamp(sub0 + 0.03 * pr * q / 4, 0, 0.7);
      return flowCalc(s, id, i, tt, sub, n);
    });
    const withT = run(t, nn), without = run(0, 0);
    return { withT, without, imp: withT.map(x => x.imp), imp0: without.map(x => x.imp), dom: withT.map(x => x.dom), dom0: without.map(x => x.dom), last: withT[12], last0: without[12] };
  }
  function wpOffer(s, id, yes) {
    wpInit(s); const a = s.wp.a[id]; if (!a || !a.offer) return { ok: false };
    const O = WP_OFFERS[a.offer.id];
    if (yes) { O.yes(s); (a.done = a.done || []).push(a.offer.id); a.mem.unshift({ turn: s.turn, kind: 'good', text: `Vous acceptez : ${O.title.toLowerCase()}.` }); wpTrust(s, id, 0.08); log(s, 'bonus', `${WPAM[id].name} : ${O.title.toLowerCase()}.`); }
    else { a.mem.unshift({ turn: s.turn, kind: 'info', text: `Vous déclinez : ${O.title.toLowerCase()}.` }); wpRel(s, id, -0.02); }
    a.offer = null; a.offerAt = s.turn; return { ok: true };
  }
  // le classement : vous, l'Union et les six
  function wpRanking(s) {
    wpInit(s);
    const rows = [{ id: 'moi', name: countryName(), c: pwSelf(s, false), me: true, color: 'var(--accent)' }, { id: 'union', name: 'Union européenne', c: pwSelf(s, true), color: '#1c7ed6' }, ...WPA.map(A => ({ id: A.id, name: A.name, c: wpComp(s, A.id), color: A.color }))];
    rows.forEach(r => { r.idx = pwIndex(r.c); }); rows.sort((x, y) => y.idx - x.idx); rows.forEach((r, i) => { r.rank = i + 1; });
    const prev = s.history.filter(h => h.wr).slice(-5)[0];
    rows.forEach(r => { r.d = prev && prev.wr[r.id] != null ? r.idx - prev.wr[r.id] : 0; });
    return rows;
  }
  // ce qui fait votre puissance (P6), composante par composante, avec les leviers
  function wpEngines(s) {
    const c = pwSelf(s, false);
    const L = { market: ['Économie', 'La taille de votre économie, hors inflation.', ['impot_societes', 'recherche', 'infrastructures']], military: ['Défense', 'Budget des armées, dissuasion, industrie de défense.', ['defense']], tech: ['Technologie', 'Votre rang dans la course à l’IA, l’innovation, les puces et les filières de pointe.', ['tech', 'recherche', 'universites']],
      money: ['Monnaie et finance', 'L’euro, votre place financière, la note de votre dette.', ['finance', 'dette']], critical: ['Indépendance', 'Électricité bas carbone, stocks stratégiques, batteries et minerais.', ['nucleaire', 'renouvelables']], influence: ['Influence', 'Crédibilité, relations, aide au développement, rayonnement.', ['aide_developpement', 'culture', 'tourisme']] };
    return Object.entries(PW_W).map(([k, w]) => ({ k, name: L[k][0], how: L[k][1], levers: L[k][2], v: c[k], pts: Math.round(100 * w * Math.min(1.2, c[k])) }));
  }
  function wpStats(s) {
    wpInit(s); pwInit(s); const R = wpRanking(s), me = R.find(r => r.me);
    return { R, me, goal: s.wp.goal, engines: wpEngines(s),
      actors: WPA.map(A => { const a = s.wp.a[A.id], r = R.find(x => x.id === A.id), D = wpDeps(s, A.id), E = wpEffects(s, A.id);
        return { ...A, rank: r.rank, idx: r.idx, d: r.d, c: r.c, rel: wpRelOf(s, A.id), trust: a.trust, grudge: a.grudge, esc: a.esc || wpEsc(a.m), escName: ESC[a.esc || wpEsc(a.m)], m: a.m, intent: a.intent, offer: a.offer ? { ...a.offer, ...WP_OFFERS[a.offer.id] } : null, mem: a.mem, coal: a.coal, D, E,
          dThem: wpIdxDelta(E.them), dMe: wpIdxDelta(E.me), coalOdds: Object.fromEntries(Object.keys(WP_VIA).map(v => [v, wpCoalOdds(s, A.id, v)])),
          retal: (s.retal || []).filter(x => x.power === A.pid).length, accord: A.pid ? (s.pw.accords || []).some(x => x.pid === A.pid && x.until > s.turn) : false, crisis: A.pid ? (s.pw.crises || []).some(c => c.pid === A.pid && !c.done) : false }; }) };
  }
  function wpSetGoal(s, rank, year) { wpInit(s); s.wp.goal = { rank: rank ? clamp(Math.round(rank), 1, 8) : null, year: clamp(Math.round(year), START_YEAR + 1, START_YEAR + 12) }; return { ok: true }; }
  // l'argent de la diplomatie économique
  function wpMoney(s) { if (!s.wp) return 0; return WPA.reduce((a, A) => a + (A.pid ? wpEffects(s, A.id).money + 4 * s.wp.a[A.id].m.aid * s.gdp / 2600 : wpEffects(s, A.id).money), 0); }
  // --------------------------------------------------------------------------- effets temporaires d'un arbitrage, d'un sommet ou d'un événement mondial
  function tfxAdd(s, label, o, turns) { (s.arbFx = s.arbFx || []).push({ label, fx: o.fx || {}, grp: o.grp || {}, money: o.money || 0, until: s.turn + turns }); }
  function tfxLive(s) { return (s.arbFx || []).filter(a => a.until > s.turn); }
  function tfxParts(s, parts) { tfxLive(s).forEach(a => Object.entries(a.fx).forEach(([k, w]) => { if (parts[k] && Math.abs(w) > 1e-5) parts[k].push({ kind: 'arb', label: a.label, value: w }); })); }
  function tfxMood(s, parts) { tfxLive(s).forEach(a => Object.entries(a.grp).forEach(([k, w]) => { if (parts[k] && Math.abs(w) > 1e-5) parts[k].push({ kind: 'arb', label: a.label, value: w }); })); }
  function tfxMoney(s) { const sc = s.gdp / (s.gdp0 || s.gdp); let sp = 0, rv = 0; tfxLive(s).forEach(a => { if (a.money > 0) sp += a.money * sc; else rv -= a.money * sc; }); return { sp, rv }; }

  // --------------------------------------------------------------------------- le Conseil des ministres : chaque trimestre, deux ou trois arbitrages réglés au curseur
  // v : la valeur du curseur (0 = ne rien faire) ; fx(s, v) : argent (Md€/an, + = dépense), effets sur les indicateurs et les groupes, durée en trimestres
  const ARB = [
    { id: 'urgences', cat: 'services', title: 'Les urgences craquent', text: 'Fermetures de nuit, patients sur des brancards : les soignants demandent une rallonge pour passer l’été.', max: 3, step: 0.5, unit: ' Md€', w: s => 1 + 3 * Math.max(0, 0.95 - ((s.svc && s.svc.hopital) ?? 1)), fx: (s, v) => ({ money: v, fx: { sante: 0.012 * v }, grp: { retraites: 0.01 * v, fonctionnaires: 0.006 * v }, dur: 4 }), none: 'Pas de rallonge : les fermetures de nuit continuent.' },
    { id: 'point', cat: 'institutions', title: 'Le point d’indice des fonctionnaires', text: 'Les syndicats réclament un rattrapage de l’inflation pour les agents publics.', max: 4, step: 0.5, unit: ' %', w: s => 1 + 20 * Math.max(0, (s.macro && s.macro.infl || 0) - 0.02), fx: (s, v) => ({ money: 2.3 * v, fx: { pouvoir_achat: 0.003 * v }, grp: { fonctionnaires: 0.018 * v, entrepreneurs: -0.004 * v }, dur: 16 }), none: 'Gel du point : les agents perdent du pouvoir d’achat.' },
    { id: 'carburant', cat: 'ecologie', title: 'Le prix à la pompe s’envole', text: 'Les automobilistes des campagnes et les artisans ne suivent plus. Faut-il une remise à la pompe ?', max: 5, step: 0.5, unit: ' Md€', w: s => (s.macro && s.macro.energy > 0 ? 6 : 0) + (s.oil > 95 ? 4 : 0), fx: (s, v) => ({ money: v, fx: { pouvoir_achat: 0.004 * v, environnement: -0.002 * v, climat: -0.002 * v }, grp: { ruraux: 0.012 * v, classeMoyenne: 0.006 * v, ecologistes: -0.008 * v }, dur: 4 }), none: 'Aucune remise : la colère monte dans les campagnes.' },
    { id: 'agri', cat: 'economie', title: 'Les agriculteurs bloquent les routes', text: 'Normes, prix trop bas, sécheresse : les tracteurs convergent vers la capitale.', max: 2.5, step: 0.5, unit: ' Md€', w: s => 1 + ((s.trends || []).some(t => t.id === 'secheresses' && !t.done) ? 3 : 0), fx: (s, v) => ({ money: v, fx: { agriculture: 0.012 * v }, grp: { ruraux: 0.02 * v, ecologistes: -0.004 * v }, dur: 4 }), none: 'Fermeté : les blocages durent quelques semaines.' },
    { id: 'police', cat: 'securite', title: 'Renforts de police dans les quartiers', text: 'Après plusieurs nuits de violences, le ministre de l’Intérieur demande des moyens.', max: 2, step: 0.25, unit: ' Md€', w: s => 1 + 4 * Math.max(0, 0.5 - (s.ind.securite ?? 0.5)), fx: (s, v) => ({ money: v, fx: { securite: 0.015 * v, libertes: -0.004 * v }, grp: { conservateurs: 0.012 * v, retraites: 0.006 * v, progressistes: -0.006 * v }, dur: 8 }), none: 'Pas de renforts : la tension reste vive.' },
    { id: 'rabot', cat: 'fiscalite', title: 'Un coup de rabot sur les ministères', text: 'Bercy propose de geler une partie des crédits de fonctionnement pour tenir le déficit.', max: 6, step: 1, unit: ' Md€ d’économies', w: s => 1 + 30 * Math.max(0, -(s.lastBalance || 0) / s.gdp - 0.03), fx: (s, v) => ({ money: -v, fx: { sante: -0.002 * v, education: -0.002 * v, confiance: 0.001 * v }, grp: { fonctionnaires: -0.01 * v, entrepreneurs: 0.004 * v }, dur: 4 }), none: 'Pas de gel : le déficit suit sa pente.' },
    { id: 'superprofits', cat: 'fiscalite', title: 'Taxer les superprofits ?', text: 'Énergéticiens et banques affichent des bénéfices records. L’opposition réclame une contribution exceptionnelle.', max: 8, step: 1, unit: ' Md€', w: s => 0.6 + (s.macro && s.macro.energy > 0 ? 3 : 0) + 20 * Math.max(0, -(s.lastBalance || 0) / s.gdp - 0.04), fx: (s, v) => ({ money: -v, fx: { entreprises: -0.003 * v, egalite: 0.002 * v, finance: -0.002 * v }, grp: { entrepreneurs: -0.012 * v, precaires: 0.006 * v, ouvriers: 0.005 * v }, dur: 4 }), none: 'Pas de contribution : les entreprises respirent, la gauche s’indigne.' },
    { id: 'ukraine', cat: 'institutions', title: 'Une nouvelle aide militaire à l’Est', text: 'Le front recule. Les alliés comptent sur vous pour des munitions et des systèmes de défense aérienne.', max: 5, step: 0.5, unit: ' Md€', w: s => (s.geo && s.geo.war > 0.3 ? 2 + 3 * s.geo.war : 0), fx: (s, v) => ({ money: v, fx: { securite: 0.002 * v }, grp: { progressistes: 0.004 * v, ouvriers: -0.004 * v }, dur: 4, rel: { union: 0.012 * v, atlantique: 0.01 * v }, feed: { defense: v } }), none: 'Pas d’aide supplémentaire : vos alliés s’en souviendront.' },
    { id: 'rentree', cat: 'services', title: 'Il manque des professeurs à la rentrée', text: 'Des milliers de classes sans enseignant en septembre. Recruter des contractuels en urgence ?', max: 1.5, step: 0.25, unit: ' Md€', w: s => 1 + 3 * Math.max(0, 0.5 - (s.ind.education ?? 0.5)), fx: (s, v) => ({ money: v, fx: { education: 0.016 * v }, grp: { familles: 0.016 * v, fonctionnaires: 0.006 * v }, dur: 4 }), none: 'Rien : des classes restent sans professeur.' },
    { id: 'logement', cat: 'social', title: 'Les loyers étranglent les jeunes', text: 'Étudiants et jeunes actifs consacrent la moitié de leur revenu au logement. Une aide d’urgence ?', max: 2, step: 0.25, unit: ' Md€', w: s => 1 + 3 * Math.max(0, 0.45 - (s.ind.logement ?? 0.45)), fx: (s, v) => ({ money: v, fx: { logement: 0.008 * v, pouvoir_achat: 0.002 * v }, grp: { jeunes: 0.02 * v, precaires: 0.008 * v }, dur: 4 }), none: 'Rien : la précarité étudiante fait la une.' },
    { id: 'usine', cat: 'economie', title: 'Une usine menace de fermer', text: 'Un grand employeur annonce un plan social. Le ministre de l’Industrie propose d’aider un repreneur.', max: 1.5, step: 0.25, unit: ' Md€', w: s => (typeof firmStats === 'function' && firmStats(s).some(f => f.ev && !f.dead) ? 5 : 0.4), fx: (s, v) => ({ money: v, fx: { industrie: 0.01 * v, emploi: 0.003 * v }, grp: { ouvriers: 0.02 * v, entrepreneurs: -0.004 * v }, dur: 4 }), none: 'L’État laisse faire : les salariés manifestent.' },
    { id: 'canicule', cat: 'ecologie', title: 'Un plan canicule pour l’été', text: 'Les prévisions annoncent un été record. Climatiser écoles et Ehpad, ouvrir des îlots de fraîcheur ?', max: 1.5, step: 0.25, unit: ' Md€', w: s => (s.turn % 4 === 1 ? 2.5 : 0.2), fx: (s, v) => ({ money: v, fx: { sante: 0.006 * v, climat: 0.004 * v }, grp: { retraites: 0.014 * v, familles: 0.006 * v }, dur: 4 }), none: 'Rien de plus que les mesures habituelles.' },
    { id: 'cheque', cat: 'social', title: 'Un chèque contre la vie chère ?', text: 'Les prix de l’alimentation ont bondi. Les associations demandent un coup de pouce pour les ménages modestes.', max: 4, step: 0.5, unit: ' Md€', w: s => 0.5 + 25 * Math.max(0, (s.macro && s.macro.infl || 0) - 0.025), fx: (s, v) => ({ money: v, fx: { pouvoir_achat: 0.004 * v, egalite: 0.003 * v }, grp: { precaires: 0.016 * v, familles: 0.008 * v, entrepreneurs: -0.003 * v }, dur: 2 }), none: 'Pas de chèque : les banques alimentaires débordent.' },
    { id: 'feux', cat: 'securite', title: 'La saison des feux s’annonce terrible', text: 'Forêts sèches, pompiers à bout : la Sécurité civile demande des avions bombardiers d’eau et des renforts.', max: 1.5, step: 0.25, unit: ' Md€', w: s => (s.turn % 4 === 1 ? 1.5 : 0.1) + ((s.trends || []).some(t => t.id === 'secheresses' && !t.done) ? 2 : 0), fx: (s, v) => ({ money: v, fx: { environnement: 0.006 * v, securite: 0.004 * v }, grp: { ruraux: 0.012 * v, retraites: 0.004 * v }, dur: 4 }), none: 'Pas de renforts : les incendies feront des ravages.' },
    { id: 'medecins', cat: 'services', title: 'Les déserts médicaux s’étendent', text: 'Des millions d’habitants sans médecin traitant. Faut-il payer des médecins pour s’installer dans les campagnes ?', max: 1.5, step: 0.25, unit: ' Md€', w: s => 0.6 + 3 * Math.max(0, 0.5 - (s.ind.sante ?? 0.5)), fx: (s, v) => ({ money: v, fx: { sante: 0.01 * v, cohesion: 0.004 * v }, grp: { ruraux: 0.016 * v, retraites: 0.008 * v }, dur: 12 }), none: 'Rien : les cabinets ferment un à un.' },
    { id: 'prisons', cat: 'securite', title: 'Prisons surpeuplées', text: 'Deux détenus par place dans certaines maisons d’arrêt. Le garde des Sceaux réclame des places et des surveillants.', max: 2, step: 0.25, unit: ' Md€', w: s => 0.5 + 2 * Math.max(0, 0.5 - (s.ind.securite ?? 0.5)), fx: (s, v) => ({ money: v, fx: { securite: 0.008 * v, libertes: 0.002 * v }, grp: { conservateurs: 0.01 * v, fonctionnaires: 0.004 * v }, dur: 12 }), none: 'Rien : la surpopulation empire.' }
  ];
  const ARBM = Object.fromEntries(ARB.map(a => [a.id, a]));
  function councilGen(s) {
    if (s.forecast || s.gameOver) return;
    const used = s.arbUsed || {}, pool = ARB.filter(a => s.turn - (used[a.id] ?? -99) >= 5).map(a => ({ a, w: Math.max(0, a.w(s)) * (0.6 + rand(s) * 0.8) })).filter(x => x.w > 0.05).sort((x, y) => y.w - x.w);
    const pick = pool.slice(0, rand(s) < 0.5 ? 2 : 3).map(x => x.a.id);
    s.council = pick.length ? { turn: s.turn, items: pick, set: Object.fromEntries(pick.map(id => [id, 0])), seen: false } : null;
  }
  function councilSet(s, id, v) { if (!s.council || !ARBM[id] || !(id in s.council.set)) return { ok: false }; s.council.set[id] = clamp(+v, 0, ARBM[id].max); return { ok: true }; }
  function councilPreview(s, id, v) {
    const A = ARBM[id], o = A.fx(s, v), sc = s.gdp / (s.gdp0 || s.gdp);
    return { money: (o.money || 0) * sc, dur: o.dur, fx: o.fx || {}, grp: o.grp || {}, rel: o.rel || {} };
  }
  function councilResolve(s, report) {
    const C = s.council; if (!C || C.turn !== s.turn) return;
    s.arbUsed = s.arbUsed || {};
    const done = [];
    C.items.forEach(id => {
      const A = ARBM[id], v = C.set[id] || 0; s.arbUsed[id] = s.turn;
      if (v <= 0) { done.push({ id, title: A.title, v: 0, text: A.none }); if (!s.forecast) log(s, 'info', `Conseil des ministres · ${A.title} : ${lcw(A.none)}`); return; }
      const o = A.fx(s, v);
      tfxAdd(s, A.title, o, o.dur);
      Object.entries(o.rel || {}).forEach(([p, w]) => { if (s.rel && s.rel[p] != null) s.rel[p] = clamp(s.rel[p] + w, 0, 1); });
      if (o.feed && o.feed.defense && s.fil) s.fil.size.defense = clamp((s.fil.size.defense || 1) * (1 + 0.01 * o.feed.defense), 0.4, 12);
      done.push({ id, title: A.title, v });
      if (!s.forecast) log(s, 'info', `Conseil des ministres · ${A.title} : ${String(Math.round(v * 100) / 100).replace('.', ',')}${A.unit}.`);
    });
    report.council = done; s.council = null;
  }
  function councilStats(s) {
    const C = s.council; if (!C) return null;
    return { turn: C.turn, items: C.items.map(id => { const A = ARBM[id], v = C.set[id] || 0, m = s.cabinet && s.cabinet[A.cat]; return { ...A, v, minister: m ? { name: m.name, cat: A.cat } : null, now: councilPreview(s, id, v), full: councilPreview(s, id, A.max) }; }) };
  }

  // --------------------------------------------------------------------------- les sommets : G7 au printemps, OTAN en été, COP à l'automne ; vos engagements sont suivis
  const SUMMITS = {
    g7: { q: 1, name: 'Sommet du G7', place: ['Kananaskis', 'Évian', 'Hiroshima', 'Apulie', 'Biarritz', 'Elmau'], text: 'Les sept grandes démocraties industrielles fixent leur ligne commune : Chine, commerce, aide au développement.',
      sl: [{ k: 'chine', name: 'Votre ligne face à la Chine', min: -1, max: 1, step: 0.25, ends: ['coopérer', 'fermeté'], start: 0 }, { k: 'aide', name: 'Aide au développement promise', min: 0, max: 4, step: 0.5, ends: ['rien de plus', '4 Md€/an'], start: 0, unit: ' Md€/an' }] },
    otan: { q: 2, name: 'Sommet de l’OTAN', place: ['La Haye', 'Ankara', 'Tirana', 'Varsovie', 'Vilnius'], text: 'Les alliés fixent l’effort de défense. Washington pousse vers 3,5 % du PIB et compte les retardataires.',
      sl: [{ k: 'promesse', name: 'Effort de défense promis pour 2030', min: 2, max: 3.5, step: 0.1, ends: ['2 %', '3,5 % du PIB'], start: 2.5, unit: ' % du PIB' }, { k: 'euro', name: 'Vos achats d’armes', min: -1, max: 1, step: 0.25, ends: ['américains', 'européens'], start: 0 }] },
    cop: { q: 3, name: 'Conférence des Nations unies sur le climat (COP)', place: ['Belém', 'Antalya', 'Addis-Abeba', 'Séoul', 'Lima'], text: 'Chaque pays annonce ses objectifs. Les pays du Sud demandent des financements, les ONG comptent les promesses tenues.',
      sl: [{ k: 'objectif', name: 'Baisse des émissions promise d’ici 2035', min: 30, max: 70, step: 5, ends: ['30 %', '70 %'], start: 45, unit: ' %' }, { k: 'fonds', name: 'Fonds climat pour les pays du Sud', min: 0, max: 3, step: 0.5, ends: ['rien', '3 Md€/an'], start: 0, unit: ' Md€/an' }] }
  };
  function summitGen(s) {
    if (s.forecast || s.gameOver || !s.rel) return;
    const id = Object.keys(SUMMITS).find(k => SUMMITS[k].q === s.turn % 4);
    if (!id) { s.summit = null; return; }
    const S_ = SUMMITS[id];
    const set = Object.fromEntries(S_.sl.map(x => [x.k, x.start]));
    if (id === 'otan') set.promesse = Math.round(Math.max(2, Math.min(3.5, defensePct(s) * 100)) * 10) / 10;
    if (id === 'cop' && s.promCop) set.objectif = s.promCop.v;
    s.summit = { id, turn: s.turn, set, place: S_.place[Math.floor(s.turn / 4) % S_.place.length] };
  }
  function summitSet(s, k, v) { if (!s.summit) return { ok: false }; const x = SUMMITS[s.summit.id].sl.find(y => y.k === k); if (!x) return { ok: false }; s.summit.set[k] = clamp(+v, x.min, x.max); return { ok: true }; }
  // ce que vos partenaires attendent, et vos chances d'un communiqué qui vous ressemble
  function summitPreview(s) {
    const U = s.summit; if (!U) return null;
    const v = U.set, cred = (s.pw && s.pw.cred) ?? 0.5, out = { lines: [], money: 0, rel: {}, grp: {}, fx: {} };
    const add = (o, k, w) => { o[k] = (o[k] || 0) + w; };
    if (U.id === 'g7') {
      add(out.rel, 'atlantique', 0.04 * v.chine); add(out.rel, 'orient', -0.05 * v.chine); add(out.rel, 'sud', 0.01 * v.aide);
      add(out.grp, 'progressistes', 0.004 * v.aide); add(out.grp, 'conservateurs', 0.006 * v.chine);
      out.money = v.aide; out.p = clamp(0.55 + 0.15 * v.chine + 0.25 * (cred - 0.5) + 0.03 * v.aide, 0.1, 0.95);
      out.lines.push(v.chine > 0.3 ? 'Washington applaudit, Pékin menace vos exportations de luxe et d’avions.' : v.chine < -0.3 ? 'Pékin apprécie ; Washington vous trouve trop conciliant.' : 'Une ligne d’équilibre : personne ne vous en veut vraiment.');
      if (v.aide > 0) out.lines.push(`L’aide au développement améliore vos relations avec les pays du Sud et votre influence.`);
    } else if (U.id === 'otan') {
      const t = natoTarget(s), d = defensePct(s) * 100, gapP = v.promesse - t * 100;
      add(out.rel, 'atlantique', 0.03 * gapP + 0.02 * -v.euro); add(out.rel, 'union', 0.02 * v.euro); add(out.grp, 'conservateurs', 0.01 * (v.promesse - 2.5)); add(out.grp, 'progressistes', -0.008 * (v.promesse - 2.5));
      out.p = clamp(0.5 + 0.35 * gapP - 0.1 * v.euro + 0.2 * (cred - 0.5), 0.1, 0.95);
      out.lines.push(`Vous dépensez aujourd’hui ${d.toFixed(1).replace('.', ',')} % du PIB. Promettre ${v.promesse.toFixed(1).replace('.', ',')} % d’ici 2030 vous engage : chaque sommet vérifiera la trajectoire.`);
      out.lines.push(v.euro > 0.3 ? 'Acheter européen nourrit votre industrie de défense, au risque d’agacer Washington.' : v.euro < -0.3 ? 'Acheter américain rassure Washington mais ne fait pas tourner vos usines.' : 'Des achats équilibrés.');
      out.feed = Math.max(0, v.euro);
    } else {
      add(out.rel, 'sud', 0.02 * v.fonds); add(out.grp, 'ecologistes', 0.0015 * (v.objectif - 45) + 0.006 * v.fonds); add(out.grp, 'ouvriers', -0.0006 * Math.max(0, v.objectif - 50)); add(out.grp, 'ruraux', -0.0006 * Math.max(0, v.objectif - 50));
      out.money = v.fonds; out.p = clamp(0.35 + 0.012 * (v.objectif - 45) + 0.08 * v.fonds + 0.2 * (cred - 0.5), 0.05, 0.95);
      out.lines.push(`Promettre −${v.objectif} % d’émissions en 2035 vous engage : la COP suivante comparera vos émissions à cette trajectoire.`);
      if (v.fonds > 0) out.lines.push('Le fonds climat rallie les pays du Sud à un accord ambitieux.');
    }
    // vos engagements passés, jugés ce jour-là
    out.check = summitCheck(s, U.id);
    return out;
  }
  // une promesse tenue ou trahie
  function summitCheck(s, id) {
    if (id === 'otan' && s.promNato) { const yrs = Math.max(0.25, (s.turn - s.promNato.at) / 4), lim = 2030 - (START_YEAR + Math.floor(s.promNato.at / 4)), need = s.promNato.d0 + (s.promNato.v - s.promNato.d0) * Math.min(1, yrs / Math.max(1, lim)), d = defensePct(s) * 100; return { kept: d >= need - 0.05, text: `Promesse : ${s.promNato.v.toFixed(1).replace('.', ',')} % en 2030. Trajectoire attendue aujourd’hui ${need.toFixed(1).replace('.', ',')} %, vous êtes à ${d.toFixed(1).replace('.', ',')} %.` }; }
    if (id === 'cop' && s.promCop) { const e = emissions(s).value, yrs = (s.turn - s.promCop.at) / 4, need = s.promCop.e0 * (1 - s.promCop.v / 100 * Math.min(1, yrs / Math.max(1, 2035 - (START_YEAR + Math.floor(s.promCop.at / 4))))); return { kept: e <= need * 1.02, text: `Promesse : −${s.promCop.v} % en 2035. Trajectoire attendue ${Math.round(need)} Mt, vous émettez ${Math.round(e)} Mt.` }; }
    return null;
  }
  function summitResolve(s, report) {
    const U = s.summit; if (!U || U.turn !== s.turn) return;
    const P = summitPreview(s), S_ = SUMMITS[U.id], ok = rand(s) < P.p;
    Object.entries(P.rel).forEach(([p, w]) => { if (s.rel[p] != null) s.rel[p] = clamp(s.rel[p] + w * (ok ? 1 : 0.5), 0, 1); });
    tfxAdd(s, S_.name, { grp: P.grp, money: P.money }, U.id === 'otan' ? 4 : 16);
    if (s.pw) s.pw.cred = clamp((s.pw.cred ?? 0.5) + (ok ? 0.03 : -0.02), 0, 1);
    let chk = '';
    if (P.check) { if (s.pw) s.pw.cred = clamp(s.pw.cred + (P.check.kept ? 0.03 : -0.05), 0, 1); if (!P.check.kept) { tfxAdd(s, 'Promesse non tenue : ' + S_.name, { grp: U.id === 'cop' ? { ecologistes: -0.03, jeunes: -0.015 } : { conservateurs: -0.015 } }, 6); if (U.id === 'otan') s.rel.atlantique = clamp(s.rel.atlantique - 0.04, 0, 1); } chk = P.check.kept ? ' Votre engagement précédent est tenu.' : ' Votre engagement précédent n’est pas tenu : votre crédibilité en souffre.'; }
    if (U.id === 'otan') { s.promNato = { v: U.set.promesse, at: s.turn, d0: defensePct(s) * 100 }; if (P.feed && s.fil) s.fil.size.defense = clamp((s.fil.size.defense || 1) * (1 + 0.04 * P.feed), 0.4, 12); }
    if (U.id === 'cop') s.promCop = { v: U.set.objectif, at: s.turn, e0: (s.promCop && s.promCop.e0) || emissions(s).value };
    const txt = `${S_.name} à ${U.place} : ${ok ? 'le communiqué final reprend vos positions' : 'vos positions sont peu reprises dans le communiqué final'}.${chk}`;
    if (!s.forecast) { log(s, ok ? 'bonus' : 'info', txt); (report.events = report.events || []).push({ kind: 'summit', title: S_.name, text: txt + ' ' + P.lines[0], cost: 0, good: ok }); }
    report.summit = { id: U.id, ok }; s.summit = null;
  }
  function summitStats(s) { const U = s.summit; if (!U) return null; return { ...U, S: SUMMITS[U.id], P: summitPreview(s) }; }

  // --------------------------------------------------------------------------- le calendrier du monde : des rendez-vous réels, annoncés à l'avance
  const WORLD_CAL = [
    { id: 'us2028', y: 2028, q: 4, name: 'Élection présidentielle américaine', text: 'Le choix des Américains pèse sur les droits de douane, l’OTAN et les subventions industrielles.',
      out: [{ p: 0.5, name: 'Un président protectionniste l’emporte', text: 'Droits de douane relevés, pression sur les dépenses militaires, plan de subventions prolongé.', rel: { atlantique: -0.08 }, trend: 'tarifs_us', oil: -5 },
        { p: 0.5, name: 'Un président multilatéraliste l’emporte', text: 'Retour au dialogue transatlantique : les tensions commerciales retombent.', rel: { atlantique: 0.06 }, endTrend: 'ira' }] },
    { id: 'de2029', y: 2029, q: 3, not: 'allemagne', name: 'Élections fédérales allemandes', text: 'Berlin pèse sur la dette commune, l’industrie et la ligne européenne.',
      out: [{ p: 0.55, name: 'Une coalition proeuropéenne à Berlin', text: 'Berlin accepte davantage d’investissements communs.', rel: { union: 0.05 } }, { p: 0.45, name: 'Berlin se replie sur la rigueur', text: 'Pas de nouvelle dette commune : les plans européens patinent.', rel: { union: -0.03 } }] },
    { id: 'fr2027', y: 2027, q: 2, not: 'france', name: 'Élection présidentielle française', text: 'Le deuxième pays de l’Union choisit son président.',
      out: [{ p: 0.5, name: 'Paris reste proeuropéen', text: 'L’axe des capitales fondatrices tient.', rel: { union: 0.03 } }, { p: 0.5, name: 'Paris se tourne vers la souveraineté nationale', text: 'Paris freine les textes européens.', rel: { union: -0.04 } }] },
    { id: 'it2027', y: 2027, q: 4, not: 'italie', name: 'Élections législatives italiennes', text: 'Rome choisit sa majorité.', out: [{ p: 0.6, name: 'Rome reconduit sa majorité', text: 'Continuité à Rome.', rel: {} }, { p: 0.4, name: 'Alternance à Rome', text: 'Rome réclame plus de souplesse budgétaire.', rel: { union: -0.02 } }] },
    { id: 'cn2027', y: 2027, q: 4, name: 'Congrès du Parti communiste chinois', text: 'Pékin fixe ses priorités pour cinq ans : exportations, Taïwan, technologies.',
      out: [{ p: 0.6, name: 'Pékin accélère sur les exportations', text: 'Surcapacités : voitures, panneaux et acier inondent les marchés.', rel: { orient: -0.02 }, boostTrend: 've_chine' }, { p: 0.4, name: 'Pékin mise sur la consommation intérieure', text: 'Moins de pression sur vos industriels.', rel: { orient: 0.03 } }] },
    { id: 'opep', every: 4, q: 2, name: 'Réunion de l’OPEP+', text: 'Les pays producteurs décident de leurs quotas : le prix du baril en dépend.',
      out: [{ p: 0.4, name: 'L’OPEP+ réduit sa production', text: 'Le baril grimpe.', oil: 18 }, { p: 0.35, name: 'L’OPEP+ maintient ses quotas', text: 'Le baril reste stable.', oil: 0 }, { p: 0.25, name: 'L’OPEP+ ouvre les vannes', text: 'Le baril recule.', oil: -14 }] },
    { id: 'us2030', y: 2030, q: 4, name: 'Élections américaines de mi-mandat', text: 'Le Congrès peut freiner ou relancer la politique de la Maison-Blanche.', out: [{ p: 0.5, name: 'L’opposition prend le Congrès', text: 'La Maison-Blanche est freinée.', rel: { atlantique: 0.02 } }, { p: 0.5, name: 'La majorité présidentielle tient', text: 'La ligne américaine ne change pas.', rel: {} }] },
    { id: 'tw2028', y: 2028, q: 2, name: 'Grandes manœuvres chinoises autour de Taïwan', text: 'Pékin teste la détermination américaine. Si la rivalité sino-américaine est au plus haut, la démonstration peut tourner au blocus.', pair: 'usa-chine',
      out: [{ p: 0.8, name: 'Les manœuvres restent des manœuvres', text: 'Tension passagère : les marchés se calment.', rel: { orient: -0.01 } }, { p: 0.2, name: 'Pékin impose un blocus', text: 'Les puces taïwanaises ne sortent plus.', trend: 'taiwan' }] },
    { id: 'cop2028', y: 2028, q: 4, name: 'Conférence mondiale sur le climat', text: 'Chaque été bat des records : la conférence dira si le monde accélère.',
      out: [{ p: 0.35, name: 'Un été meurtrier précède la conférence', text: 'Inondations et canicule : le pays mesure le coût du réchauffement.', trend: 'choc_climat' }, { p: 0.65, name: 'Engagements renouvelés', text: 'Peu de changements concrets.' }] },
    { id: 'ia2029', y: 2029, q: 1, name: 'Sommet mondial sur l’intelligence artificielle', text: 'Les laboratoires présentent leurs nouveaux systèmes ; certains parlent d’intelligence générale.',
      out: [{ p: 0.45, name: 'Annonce d’une IA de niveau humain', text: 'La course s’emballe : capitaux et talents affluent vers les pays prêts.', trend: 'agi' }, { p: 0.55, name: 'Pas de percée décisive', text: 'Les progrès continuent à pas réguliers.' }] },
    { id: 'oms2030', y: 2030, q: 1, name: 'Alerte de l’Organisation mondiale de la santé', text: 'Un nouveau virus respiratoire circule en Asie. Contenu ou pandémie ?',
      out: [{ p: 0.3, name: 'Le virus se répand', text: 'Pandémie déclarée : hôpitaux sous tension.', trend: 'pandemie' }, { p: 0.7, name: 'L’épidémie est contenue', text: 'Fausse alerte, cette fois.' }] },
    { id: 'eu2029', y: 2029, q: 2, name: 'Élections européennes', text: 'Le Parlement européen est renouvelé : la Commission en découle.', info: 1 }
  ];
  const calTurn = (y, q) => (y - START_YEAR) * 4 + (q - 1);
  function worldCal(s, ahead = 8) {
    const out = [];
    WORLD_CAL.forEach(E => {
      if (E.not && (CUR || COUNTRY.france).id === E.not) return;
      if (E.every) { for (let t = s.turn; t <= s.turn + ahead; t++) if (t % 4 === E.q - 1 && t > 0) out.push({ ...E, turn: t }); return; }
      const t = calTurn(E.y, E.q); if (t >= s.turn && t <= s.turn + ahead) out.push({ ...E, turn: t });
    });
    return out.sort((a, b) => a.turn - b.turn);
  }
  // le prix du baril : une marche au hasard autour de 75 $, que les crises font bondir
  function oilTurn(s) {
    if (s.oil == null) s.oil = 75;
    const shock = s.macro && s.macro.energy > 0 ? 1 : 0;
    s.oil = clamp(s.oil + 0.15 * (75 + 45 * shock - s.oil) + gauss(s) * 4, 45, 160);
  }
  function worldCalTurn(s, report) {
    if (s.forecast) return;
    s.calDone = s.calDone || {};
    WORLD_CAL.forEach(E => {
      if (E.info || (E.not && (CUR || COUNTRY.france).id === E.not)) return;
      const due = E.every ? (s.turn % 4 === E.q - 1 && s.turn > 0) : s.turn === calTurn(E.y, E.q);
      const key = E.id + (E.every ? ':' + s.turn : '');
      if (!due || s.calDone[key]) return;
      let r = rand(s), O = E.out[E.out.length - 1];
      if (E.pair && s.wp && s.wp.pair) { const v = s.wp.pair[E.pair]; r = r * clamp(1 - 1.2 * (v + 0.45), 0.35, 1.6); }
      for (const o of E.out) { if (r < o.p) { O = o; break; } r -= o.p; }
      s.calDone[key] = O.name;
      Object.entries(O.rel || {}).forEach(([p, w]) => { if (s.rel[p] != null) s.rel[p] = clamp(s.rel[p] + w, 0, 1); });
      if (O.oil) s.oil = clamp((s.oil ?? 75) + O.oil, 45, 160);
      if (O.trend && TREND[O.trend] && !(s.trends || []).some(t => t.id === O.trend)) s.trends.push({ id: O.trend, at: s.turn, k: 1 });
      if (O.endTrend) (s.trends || []).forEach(t => { if (t.id === O.endTrend) t.done = true; });
      if (O.boostTrend) (s.trends || []).forEach(t => { if (t.id === O.boostTrend && !t.done) t.at = Math.max(t.at - 4, t.at - (TREND[t.id].dur - (s.turn - t.at)) + 8); });
      (s.calLog = s.calLog || []).unshift({ id: E.id, turn: s.turn, name: E.name, res: O.name, text: O.text });
      log(s, 'event', `${E.name} : ${O.name.charAt(0).toLowerCase() + O.name.slice(1)}. ${O.text}`);
      (report.events = report.events || []).push({ kind: 'world', title: E.name, text: `${O.name}. ${O.text}`, cost: 0 });
    });
  }
  function worldCalStats(s) { return { next: worldCal(s, 8).filter(E => !(s.calDone || {})[E.id + (E.every ? ':' + E.turn : '')]).slice(0, 5), past: (s.calLog || []).slice(0, 6), oil: s.oil ?? 75, oilHist: s.history.filter(h => h.oil != null).map(h => h.oil) }; }

  // --------------------------------------------------------------------------- scénarios de départ
  const SCENARIOS = [
    { id: 'normal', name: 'Le pays tel qu’il est', desc: 'Les chiffres réels du pays au début du mandat.' },
    { id: 'minoritaire', name: 'Gouvernement minoritaire', desc: 'Votre camp a perdu des sièges : chaque loi se négocie, la censure guette.' },
    { id: 'dette', name: 'Crise de la dette', desc: 'Dette alourdie de 12 points, taux d’intérêt en hausse : les agences de notation et les marchés vous attendent au tournant. Le plus difficile.' },
    { id: 'petrole', name: 'Choc pétrolier', desc: 'Le baril à 125 $, l’essence et le chauffage s’envolent, l’inflation repart.' },
    { id: 'recession', name: 'Récession', desc: 'L’économie se contracte, le chômage monte, les recettes fondent.' },
    { id: 'colere', name: 'Pays en colère', desc: 'Défiance record, syndicats et agriculteurs dans la rue dès le premier jour.' }
  ];
  function applyScenario(s, id) {
    s.scenario = SCENARIOS.some(x => x.id === id) ? id : 'normal';
    const M_ = s.macro;
    if (id === 'minoritaire') {
      const me = s.partyId, lost = Math.round((s.seats[me] || 0) * 0.18), others = Object.keys(s.seats).filter(p => p !== me && !(s.coalition || []).includes(p));
      if (lost > 0 && others.length) { s.seats[me] -= lost; others.forEach((p, i) => { s.seats[p] += Math.floor(lost / others.length) + (i < lost % others.length ? 1 : 0); }); }
      s.loyalty = clamp(s.loyalty - 0.1, 0, 1); s.capital = Math.max(0, s.capital - 2);
    }
    if (id === 'dette') { s.debt += 0.12 * s.gdp; s.ratePremiums = (s.ratePremiums || []).concat([{ value: 0.005, turns: 6 }]); }
    if (id === 'petrole') { if (M_) { M_.energy = 0.025; M_.energyTurns = 8; } s.oil = 125; }
    if (id === 'recession') { if (M_) M_.cycle = -0.8; s.ind.economie = clamp(s.ind.economie - 0.06, 0, 1); s.ind.emploi = clamp(s.ind.emploi - 0.04, 0, 1); s.ind.confiance = clamp(s.ind.confiance - 0.03, 0, 1); }
    if (id === 'colere') { s.ind.confiance = clamp(s.ind.confiance - 0.08, 0, 1); ['ouvriers', 'ruraux', 'fonctionnaires', 'precaires', 'classeMoyenne'].forEach(g => { s.moodTemp[g] = (s.moodTemp[g] || 0) - 0.08; }); }
    if (id !== 'normal') { s.mood = moods(s).m; s.poll = poll(s).value; log(s, 'crise', `Scénario : ${SCENARIOS.find(x => x.id === id).name}. ${SCENARIOS.find(x => x.id === id).desc}`); }
  }
  // --------------------------------------------------------------------------- filières : leviers propres, chaîne de valeur, cycle de vie, nouvelles filières
  // stage : émergente, croissance, mature, déclin ; world : croissance mondiale (%/an) ; deps : ce dont la filière a besoin (filière nationale ou fournisseur étranger)
  const FIL = [
    { id: 'automobile', name: 'Automobile', ind: 'automobile', icon: 'automobile', stage: 'declin', world: -0.5, deps: [{ f: 'batteries', w: 0.5 }, { f: 'puces', w: 0.3 }, { ext: 'orient', what: 'batteries et lithium', w: 0.4 }],
      pols: ['automobile', 'protectionnisme'], levers: [{ id: 'auto_conv', name: 'Conversion des usines à l’électrique', max: 4, unit: ' Md€/an', cost: 1, fx: 0.012, feed: { batteries: 0.015 }, grp: { ouvriers: 0.01 } }, { id: 'auto_reconv', name: 'Reconversion des sous-traitants', max: 2, unit: ' Md€/an', cost: 1, fx: 0.008, grp: { ouvriers: 0.015 } }] },
    { id: 'aeronautique', name: 'Aéronautique', ind: 'aeronautique', icon: 'aeronautique', stage: 'croissance', world: 3, deps: [{ f: 'puces', w: 0.25 }, { ext: 'atlantique', what: 'moteurs et composants', w: 0.3 }],
      pols: ['defense', 'recherche'], levers: [{ id: 'aero_rd', name: 'Recherche sur l’avion décarboné', max: 3, unit: ' Md€/an', cost: 1, fx: 0.01 }, { id: 'aero_cmd', name: 'Commandes militaires', max: 4, unit: ' Md€/an', cost: 1, fx: 0.008, feed: { defense: 0.015 } }] },
    { id: 'agriculture', name: 'Agriculture et agroalimentaire', ind: 'agriculture', icon: 'agriculture', stage: 'mature', world: 1, deps: [{ ext: 'sud', what: 'engrais et énergie', w: 0.3 }],
      pols: ['agriculture', 'adaptation'], levers: [{ id: 'agri_aides', name: 'Aides à l’installation des jeunes agriculteurs', max: 3, unit: ' Md€/an', cost: 1, fx: 0.008, grp: { ruraux: 0.02 } }, { id: 'agri_prix', name: 'Prix planchers garantis', max: 3, unit: ' Md€/an', cost: 1, fx: 0.01, grp: { ruraux: 0.03, classeMoyenne: -0.01 } }, { id: 'agri_eau', name: 'Irrigation et adaptation au climat', max: 2, unit: ' Md€/an', cost: 1, fx: 0.008 }] },
    { id: 'pharma', name: 'Médicaments', ind: 'medicaments', icon: 'pharma', stage: 'croissance', world: 4, deps: [{ f: 'biotech', w: 0.3 }, { ext: 'orient', what: 'principes actifs', w: 0.5 }],
      pols: ['pharma'], levers: [{ id: 'pharma_reloc', name: 'Relocaliser les principes actifs', max: 3, unit: ' Md€/an', cost: 1, fx: 0.012 }, { id: 'pharma_essais', name: 'Essais cliniques accélérés', max: 2, unit: ' Md€/an', cost: 1, fx: 0.008, feed: { biotech: 0.02 } }] },
    { id: 'industrie', name: 'Chimie, machines et biens d’équipement', ind: 'industrie', icon: 'industrie', stage: 'mature', world: 1.5, deps: [{ ext: 'orient', what: 'composants électroniques', w: 0.25 }, { ext: 'sud', what: 'matières premières', w: 0.25 }],
      pols: ['aides_entreprises', 'protectionnisme'], levers: [{ id: 'ind_energie', name: 'Électricité à prix garanti pour l’industrie', max: 4, unit: ' Md€/an', cost: 1, fx: 0.01 }, { id: 'ind_robot', name: 'Robotisation des PME', max: 3, unit: ' Md€/an', cost: 1, fx: 0.009, feed: { robot: 0.02 } }] },
    { id: 'numerique', name: 'Numérique et logiciels', ind: 'tech', icon: 'tech', stage: 'croissance', world: 6, deps: [{ f: 'puces', w: 0.4 }, { ext: 'atlantique', what: 'nuage et logiciels', w: 0.4 }],
      pols: ['tech', 'startups'], levers: [{ id: 'num_calcul', name: 'Supercalculateurs et centres de données', max: 3, unit: ' Md€/an', cost: 1, fx: 0.01 }, { id: 'num_talents', name: 'Formation de développeurs', max: 2, unit: ' Md€/an', cost: 1, fx: 0.008 }] },
    // nouvelles filières : petites au départ, rapides si on les soutient
    { id: 'batteries', name: 'Batteries et lithium', icon: 'energie', fresh: 1, jobs: 12, exp: 1, stage: 'emergente', world: 18, deps: [{ ext: 'orient', what: 'lithium raffiné et cathodes', w: 0.6 }], power: { critical: 0.12 },
      pols: ['automobile'], levers: [{ id: 'bat_usines', name: 'Gigafactories', max: 4, unit: ' Md€/an', cost: 1, g: 0.035 }, { id: 'bat_mines', name: 'Mines et raffinage de lithium en Europe', max: 2, unit: ' Md€/an', cost: 1, g: 0.02, sov: 0.15 }] },
    { id: 'puces', name: 'Semi-conducteurs', icon: 'tech', fresh: 1, jobs: 25, exp: 4, stage: 'croissance', world: 9, deps: [{ ext: 'atlantique', what: 'machines de gravure', w: 0.4 }, { ext: 'orient', what: 'terres rares et gallium', w: 0.3 }], power: { tech: 0.08, critical: 0.08 },
      pols: ['recherche', 'tech'], levers: [{ id: 'puce_fabs', name: 'Usines de puces (avec les industriels)', max: 5, unit: ' Md€/an', cost: 1, g: 0.03 }, { id: 'puce_rd', name: 'Recherche et conception', max: 2, unit: ' Md€/an', cost: 1, g: 0.02 }] },
    { id: 'hydrogene', name: 'Hydrogène', icon: 'renouvelables', fresh: 1, jobs: 6, exp: 0.3, stage: 'emergente', world: 12, deps: [], power: { critical: 0.04 },
      pols: ['renouvelables'], levers: [{ id: 'h2_electro', name: 'Électrolyseurs', max: 3, unit: ' Md€/an', cost: 1, g: 0.03 }] },
    { id: 'spatial', name: 'Spatial', icon: 'aeronautique', fresh: 1, jobs: 30, exp: 3, stage: 'croissance', world: 7, deps: [{ f: 'puces', w: 0.3 }], power: { military: 0.06, tech: 0.03 },
      pols: ['recherche', 'defense'], levers: [{ id: 'esp_lanceurs', name: 'Lanceurs et constellations', max: 3, unit: ' Md€/an', cost: 1, g: 0.025 }] },
    { id: 'defense', name: 'Défense et armement', icon: 'defense', fresh: 1, jobs: 200, exp: 12, stage: 'croissance', world: 5, deps: [{ f: 'puces', w: 0.3 }, { ext: 'atlantique', what: 'composants sensibles', w: 0.2 }], power: { military: 0.12 },
      pols: ['defense'], levers: [{ id: 'def_munitions', name: 'Munitions et drones', max: 4, unit: ' Md€/an', cost: 1, g: 0.02 }, { id: 'def_export', name: 'Soutien à l’export d’armement', max: 2, unit: ' Md€/an', cost: 1, g: 0.015, grp: { progressistes: -0.01 } }] },
    { id: 'biotech', name: 'Santé et biotechnologies', icon: 'medicaments', fresh: 1, jobs: 45, exp: 5, stage: 'croissance', world: 8, deps: [], power: { tech: 0.03 },
      pols: ['pharma', 'recherche'], levers: [{ id: 'bio_fonds', name: 'Fonds d’amorçage biotech', max: 3, unit: ' Md€/an', cost: 1, g: 0.03 }] },
    { id: 'luxe', name: 'Luxe et mode', icon: 'entreprises', fresh: 1, jobs: 220, exp: 70, stage: 'mature', world: 4, deps: [{ ext: 'orient', what: 'clients chinois', w: 0.4 }], power: { influence: 0.04 },
      pols: ['tourisme'], levers: [{ id: 'luxe_savoir', name: 'Écoles des métiers d’art', max: 1, unit: ' Md€/an', cost: 1, g: 0.012 }] },
    { id: 'culture', name: 'Jeux vidéo, cinéma et culture', icon: 'culture', fresh: 1, jobs: 90, exp: 6, stage: 'croissance', world: 6, deps: [], power: { influence: 0.05 },
      pols: ['culture'], levers: [{ id: 'cult_credit', name: 'Crédits d’impôt à la création', max: 2, unit: ' Md€/an', cost: 1, g: 0.025, grp: { jeunes: 0.01 } }] },
    { id: 'nucleaire_ex', name: 'Nucléaire civil (réacteurs, combustible, démantèlement)', icon: 'nucleaire', fresh: 1, jobs: 220, exp: 6, stage: 'croissance', world: 5, deps: [{ ext: 'sud', what: 'uranium (Kazakhstan, Niger, Namibie)', w: 0.2 }], power: { critical: 0.05, influence: 0.04 }, pols: ['nucleaire', 'recherche'],
      levers: [{ id: 'nuc_export', name: 'Diplomatie des contrats de réacteurs', max: 3, unit: ' Md€/an', cost: 1, g: 0.03 }, { id: 'nuc_smr', name: 'Petits réacteurs : prototype et série', max: 3, unit: ' Md€/an', cost: 1, g: 0.03 }] },
    { id: 'ferro', name: 'Ferroviaire et métros', icon: 'transports', fresh: 1, jobs: 85, exp: 5, stage: 'mature', world: 4, deps: [{ f: 'puces', w: 0.15 }], power: { influence: 0.02 }, pols: ['transports', 'infrastructures'],
      levers: [{ id: 'fer_cmd', name: 'Commandes nationales de trains et de métros', max: 3, unit: ' Md€/an', cost: 1, g: 0.025, grp: { ouvriers: 0.006 } }, { id: 'fer_export', name: 'Soutien aux grands contrats à l’export', max: 2, unit: ' Md€/an', cost: 1, g: 0.02 }] },
    { id: 'agrofood', name: 'Agroalimentaire de pointe (vins, fromages, protéines nouvelles)', icon: 'agriculture', fresh: 1, jobs: 400, exp: 25, stage: 'mature', world: 3, deps: [{ ext: 'sud', what: 'engrais', w: 0.2 }], power: { influence: 0.03 }, pols: ['agriculture'],
      levers: [{ id: 'agro_label', name: 'Appellations et marques à l’export', max: 2, unit: ' Md€/an', cost: 1, g: 0.015, grp: { ruraux: 0.006 } }, { id: 'agro_prot', name: 'Protéines nouvelles et fermentation', max: 2, unit: ' Md€/an', cost: 1, g: 0.03 }] },
    { id: 'robot', name: 'Robotique et machines-outils', icon: 'industrie', fresh: 1, jobs: 60, exp: 6, stage: 'croissance', world: 8, deps: [{ f: 'puces', w: 0.35 }, { ext: 'orient', what: 'moteurs et composants', w: 0.25 }], power: { tech: 0.04 }, pols: ['aides_entreprises', 'recherche'],
      levers: [{ id: 'rob_fonds', name: 'Fonds pour la robotique', max: 3, unit: ' Md€/an', cost: 1, g: 0.03 }] },
    { id: 'cyber', name: 'Cybersécurité et nuage souverain', icon: 'tech', fresh: 1, jobs: 40, exp: 2, stage: 'emergente', world: 12, deps: [{ f: 'puces', w: 0.3 }], power: { tech: 0.04, critical: 0.03 }, pols: ['tech', 'surveillance'],
      levers: [{ id: 'cyb_cloud', name: 'Commande publique de nuage souverain', max: 3, unit: ' Md€/an', cost: 1, g: 0.035 }, { id: 'cyb_def', name: 'Cyberdéfense', max: 2, unit: ' Md€/an', cost: 1, g: 0.02 }] },
    { id: 'medtech', name: 'Santé numérique et dispositifs médicaux', icon: 'medicaments', fresh: 1, jobs: 90, exp: 8, stage: 'croissance', world: 7, deps: [{ f: 'puces', w: 0.2 }], power: { tech: 0.02 }, pols: ['hopital', 'pharma'],
      levers: [{ id: 'med_dm', name: 'Achats hospitaliers et essais de dispositifs', max: 2, unit: ' Md€/an', cost: 1, g: 0.025 }, { id: 'med_ia', name: 'Diagnostic par l’IA', max: 2, unit: ' Md€/an', cost: 1, g: 0.03 }] },
    { id: 'place', name: 'Place financière (banques, assurances, gestion d’actifs)', icon: 'finance', fresh: 1, jobs: 120, exp: 30, stage: 'mature', world: 4, deps: [], power: { money: 0.15, influence: 0.03 }, pols: ['finance', 'impot_societes', 'impot_revenu'],
      levers: [{ id: 'pl_impat', name: 'Régime fiscal des cadres et fonds venus de l’étranger', max: 2, unit: ' Md€/an', cost: 1, g: 0.025, grp: { progressistes: -0.006, entrepreneurs: 0.006 } }, { id: 'pl_fintech', name: 'Fonds pour les fintech', max: 2, unit: ' Md€/an', cost: 1, g: 0.025 }, { id: 'pl_bourse', name: 'Bourse et marchés de capitaux', max: 2, unit: ' Md€/an', cost: 1, g: 0.02 }] }
  ];
  const FILM = Object.fromEntries(FIL.map(f => [f.id, f]));
  const STAGE_K = { emergente: 1.4, croissance: 1.15, mature: 0.8, declin: 0.55 };
  const STAGE_N = { emergente: 'émergente', croissance: 'en croissance', mature: 'mature', declin: 'en déclin' };
  // taille de chaque filière : mesurée par son indicateur (anciennes) ou suivie pas à pas (nouvelles)
  function filInit(s) {
    if (!s.fil) s.fil = { lv: {}, size: {}, hist: [] };
    FIL.filter(f => f.fresh).forEach(f => { if (s.fil.size[f.id] == null) s.fil.size[f.id] = 1; });
  }
  function filLv(s, lid) { return (s.fil && s.fil.lv[lid]) || 0; }
  function filSet(s, lid, v) { filInit(s); const L = FIL.flatMap(f => f.levers).find(l => l.id === lid); if (!L) return { ok: false }; s.fil.lv[lid] = clamp(+v, 0, L.max); return { ok: true }; }
  function filCost(s) { return s.fil ? FIL.reduce((a, f) => a + f.levers.reduce((b, l) => b + filLv(s, l.id) * l.cost, 0), 0) * (s.gdp / (s.gdp0 || s.gdp)) : 0; }
  // souveraineté d'une chaîne : la part produite chez vous du maillon amont
  function filSov(s, id) { const F = FILM[id]; if (!F || !F.fresh) return 0.5; const sz = (s.fil && s.fil.size[id]) || 1; return clamp(0.08 + 0.18 * (sz - 1) + F.levers.reduce((a, l) => a + (l.sov || 0) * filLv(s, l.id), 0), 0.05, 0.9); }
  // tension avec un fournisseur étranger : crise ouverte, surtaxes, mauvaise relation
  function filTension(s, pid) { const cr = (s.pw && s.pw.crises || []).some(c => c.pid === pid && !c.done) ? 1 : 0; const rt = (s.retal || []).some(x => x.power === pid) ? 0.35 : 0; const rel = s.rel ? Math.max(0, 0.45 - s.rel[pid]) * 1.5 : 0; const st = s.pw && s.pw.set && s.pw.set[pid] ? s.pw.set[pid].stock / 24 : 0; const acc = (s.pw && s.pw.accords || []).some(a => a.pid === pid && a.goal === 'minerals' && a.until > s.turn) ? 0.5 : 0; return clamp((cr + rt + rel) * (1 - st) * (1 - acc), 0, 1.3); }
  function filChain(s, id) {
    const F = FILM[id]; if (!F) return [];
    return F.deps.map(d => d.f ? { kind: 'f', id: d.f, name: FILM[d.f].name, w: d.w, sov: filSov(s, d.f), risk: d.w * (1 - filSov(s, d.f)) * 0.4 } : { kind: 'ext', pid: d.ext, name: POW[d.ext].name, what: d.what, w: d.w, tension: filTension(s, d.ext), risk: d.w * filTension(s, d.ext) });
  }
  function filRisk(s, id) { return filChain(s, id).reduce((a, d) => a + d.risk, 0); }
  function filTrend(s, id) { return (s.trends || []).filter(t => !t.done).reduce((a, t) => a + ((TREND[t.id].fil || {})[id] || 0) * trendK(s, t), 0); }
  function filStage(s, F) {
    // le cycle de vie est celui du marché mondial : il ne dépend pas de vos choix
    return F.stage === 'emergente' && (s.turn || 0) >= 16 ? 'croissance' : F.stage;
  }
  function filSize(s, id) { return (s.fil && s.fil.size[id]) || 1; }
  // les leviers des filières existantes jouent sur leur indicateur ; le cycle de vie module leur efficacité
  function filIndParts(s, parts) {
    if (!s.fil || !s.calibrated) return;
    FIL.filter(f => f.ind).forEach(F => {
      const k = STAGE_K[filStage(s, F)];
      F.levers.forEach(l => { const v = filLv(s, l.id); if (v > 0) parts[F.ind].push({ kind: 'fil', label: l.name, value: l.fx * Math.sqrt(v) * k * 1.6 }); });
      const r = filRisk(s, F.id) - (s.fil.risk0 ? s.fil.risk0[F.id] || 0 : 0); if (Math.abs(r) > 0.01) parts[F.ind].push({ kind: 'fil', label: r > 0 ? 'Chaîne d’approvisionnement fragilisée' : 'Chaîne d’approvisionnement sécurisée', value: -0.1 * r });
      const tr = filTrend(s, F.id); if (Math.abs(tr) > 0.002) parts[F.ind].push({ kind: 'trend', label: 'Tendance mondiale', value: tr });
      { const wk = mkWarK(s, F.id); if (wk > 0) parts[F.ind].push({ kind: 'trend', label: 'Guerre des prix chinoise', value: -0.012 * wk }); }
    });
    // les nouvelles filières créent des emplois et de l'innovation
    const jobs = FIL.filter(f => f.fresh).reduce((a, F) => a + F.jobs * (filSize(s, F.id) - 1), 0);
    if (Math.abs(jobs) > 1) parts.emploi.push({ kind: 'fil', label: 'Nouvelles filières', value: jobs / 1000 * 0.12 });
    const inn = (filSize(s, 'puces') - 1) * 0.02 + (filSize(s, 'biotech') - 1) * 0.015 + (filSize(s, 'batteries') - 1) * 0.01;
    if (Math.abs(inn) > 0.002) parts.innovation.push({ kind: 'fil', label: 'Filières de pointe', value: inn });
  }
  function filMoodParts(s, parts) { if (!s.fil) return; FIL.forEach(F => F.levers.forEach(l => { const v = filLv(s, l.id); if (v > 0 && l.grp) Object.entries(l.grp).forEach(([g, w]) => parts[g] && parts[g].push({ kind: 'fil', label: l.name, value: w * Math.sqrt(v) })); })); }
  // les exportations des nouvelles filières passent par la filière commerciale la plus proche
  const FIL_TRADE = { batteries: 'automobile', puces: 'numerique', hydrogene: 'energie', spatial: 'aeronautique', defense: 'aeronautique', biotech: 'pharma', luxe: 'industrie', culture: 'tourisme', nucleaire_ex: 'industrie', ferro: 'industrie', agrofood: 'agri', robot: 'industrie', cyber: 'numerique', medtech: 'pharma', place: 'finance' };
  function filExports(s) { const sc = s.gdp / GDP0, out = {}; FIL.filter(f => f.fresh).forEach(F => { const d = F.exp * (filSize(s, F.id) - 1) * sc; if (Math.abs(d) > 0.01) out[FIL_TRADE[F.id]] = (out[FIL_TRADE[F.id]] || 0) + d; }); return out; }
  function filTurn(s, report) {
    filInit(s);
    if (!s.fil.risk0) s.fil.risk0 = Object.fromEntries(FIL.map(F => [F.id, filRisk(s, F.id)]));
    FIL.filter(f => f.fresh).forEach(F => {
      const g = filGrowthParts(s, F.id).reduce((a, p) => a + p.value, 0) / 4;
      s.fil.size[F.id] = clamp(s.fil.size[F.id] * (1 + g), 0.4, 12);
    });
    if (s.turn % 4 === 0) { s.fil.hist.push({ turn: s.turn, size: { ...s.fil.size } }); if (s.fil.hist.length > 20) s.fil.hist.shift(); }
  }
  function filStats(s) {
    filInit(s); const ss = sectorStats(s), sc = s.gdp / GDP0;
    return FIL.map(F => {
      const row = F.ind ? ss.rows.find(r => r.ind === F.ind || r.id === F.id) : null, sz = filSize(s, F.id);
      const jobs = F.fresh ? F.jobs * sz : row ? row.jobs * 1000 : 0, jobs0 = F.fresh ? F.jobs : row ? row.jobs0 * 1000 : 0;
      return { ...F, stageNow: filStage(s, F), stageName: STAGE_N[filStage(s, F)], jobs, jobs0, size: sz, exp: F.fresh ? F.exp * sz * sc : null, chain: filChain(s, F.id), risk: filRisk(s, F.id), trend: filTrend(s, F.id),
        lv: F.levers.map(l => ({ ...l, v: filLv(s, l.id) })), spend: F.levers.reduce((a, l) => a + filLv(s, l.id) * l.cost, 0) * (s.gdp / (s.gdp0 || s.gdp)), hist: (s.fil.hist || []).map(h => h.size[F.id]).filter(v => v != null) };
    });
  }
  // croissance annuelle d'une filière neuve, cause par cause (en fraction par an)
  function filFeed(s, id) { const lvF = FIL.reduce((a, G) => a + G.levers.reduce((b, l) => b + ((l.feed || {})[id] || 0) * Math.sqrt(filLv(s, l.id)), 0), 0); return lvF + (id === 'batteries' && s.levEff ? 0.012 * Math.sqrt(Math.max(0, (s.levEff.gigafactories ?? 1) - 1)) : 0); }
  function filGrowthParts(s, id) {
    const F = FILM[id]; if (!F || !F.fresh) return [];
    const k = STAGE_K[filStage(s, F)], out = [];
    out.push({ label: 'Croissance du marché mondial', value: (F.world / 100) * 0.6, kind: 'world' });
    F.levers.forEach(l => { const v = filLv(s, l.id); if (v > 0) out.push({ label: l.name, value: l.g * Math.sqrt(v) * k * 2, kind: 'lever', lid: l.id }); });
    const fd = filFeed(s, id); if (fd > 0.0005) out.push({ label: 'Commandes des autres filières', value: fd * k * 2, kind: 'feed' });
    const r = filRisk(s, id); if (r > 0.005) out.push({ label: 'Approvisionnement fragile', value: -r * 0.08, kind: 'chain' });
    { const pr = flowProtect(s, id); if (pr > 0.004) out.push({ label: 'Protection douanière ciblée', value: 0.25 * pr, kind: 'protect' }); }
    { const xs = flowXSupport(s, id); if (xs > 0.004) out.push({ label: 'Soutien à l’export', value: 0.08 * xs, kind: 'xsup' }); }
    { const tl = talFil(s, id); if (Math.abs(tl) > 0.001) out.push({ label: 'Talents arrivés ou partis', value: tl, kind: 'tal' }); }
    const tr = filTrend(s, id); if (Math.abs(tr) > 0.001) out.push({ label: 'Actualité mondiale', value: tr * 2, kind: 'trend' });
    { const wk = mkWarK(s, id); if (wk > 0) out.push({ label: 'Guerre des prix chinoise', value: -0.05 * wk, kind: 'war' }); }
    const pe_ = k => POL[k] ? s.eff[k] - POL[k].start : 0, dI = k => (s.ind[k] ?? 0.5) - ((s.indStart || {})[k] ?? s.ind[k] ?? 0.5);
    if (id === 'place') out.push(...[{ label: 'Réglementation bancaire (plus stricte : plus sûre, moins attractive)', value: -0.06 * pe_('finance'), kind: 'pol' }, { label: 'Solidité des banques', value: 0.06 * dI('finance'), kind: 'pol' }, { label: 'Impôt sur les sociétés', value: -0.05 * pe_('impot_societes'), kind: 'pol' }, { label: 'Fiscalité des hauts revenus et du patrimoine', value: -0.04 * pe_('impot_revenu') - 0.03 * pe_('impot_fortune'), kind: 'pol' }, { label: 'Note de la dette et confiance', value: 0.01 * (2 - ((s.macro && s.macro.rating) || 2)) + 0.03 * dI('confiance'), kind: 'pol' }, { label: 'Union européenne des marchés de capitaux', value: (s.euLaws || {}).marches_capitaux != null ? 0.02 : 0, kind: 'eu' }].filter(p => Math.abs(p.value) > 0.001));
    if (id === 'ferro') { const v = 0.04 * pe_('infrastructures') + 0.03 * pe_('transports'); if (Math.abs(v) > 0.001) out.push({ label: 'Grands travaux et transports publics', value: v, kind: 'pol' }); }
    if (id === 'nucleaire_ex' && s.grid) { const v = 0.02 * Math.max(0, gridRate(s, 'nuc')) + 0.03 * Math.max(0, gridRate(s, 'smr')); if (v > 0.001) out.push({ label: 'Vos propres chantiers nucléaires (vitrine et savoir-faire)', value: v, kind: 'pol' }); }
    if (id === 'cyber') { const v = 0.03 * pe_('tech') + 0.02 * pe_('surveillance'); if (Math.abs(v) > 0.001) out.push({ label: 'Numérique et renseignement', value: v, kind: 'pol' }); }
    if (id === 'medtech') { const v = 0.03 * pe_('hopital') + 0.03 * pe_('pharma'); if (Math.abs(v) > 0.001) out.push({ label: 'Hôpital et politique du médicament', value: v, kind: 'pol' }); }
    return out;
  }
  // effet d'un levier à un niveau donné : sur la filière, en emplois, sur les autres filières
  function filLeverFx(s, lid, v) {
    const F = FIL.find(f => f.levers.some(l => l.id === lid)); if (!F) return null;
    const L = F.levers.find(l => l.id === lid), k = STAGE_K[filStage(s, F)], q = Math.sqrt(Math.max(0, v));
    const out = { cost: v * L.cost * (s.gdp / (s.gdp0 || s.gdp)), feeds: [], grp: L.grp || null, sov: L.sov ? L.sov * v : 0 };
    if (F.ind) { const sec = SECTORS.find(x => x.ind === F.ind); out.ind = L.fx * q * k * 1.6; out.jobs = sec ? out.ind * sec.jobs * sec.el * 1e6 : 0; }
    else { out.growth = L.g * q * k * 2; out.jobs = F.jobs * 1000 * filSize(s, F.id) * (Math.pow(1 + out.growth, 4) - 1); }
    Object.entries(L.feed || {}).forEach(([fid, w]) => { const G = FILM[fid]; out.feeds.push({ id: fid, name: G.name, growth: w * q * STAGE_K[filStage(s, G)] * 2 }); });
    return out;
  }
  function filPower(s) { const out = { critical: 0, tech: 0, military: 0, influence: 0, money: 0 }; if (!s.fil) return out; FIL.filter(f => f.fresh && f.power).forEach(F => { const g = clamp((filSize(s, F.id) - 1) / 3, -0.3, 1); Object.entries(F.power).forEach(([k, w]) => { out[k] += w * g; }); }); return out; }

  // --------------------------------------------------------------------------- parts de marché mondiales : vous face à la Chine, aux États-Unis, au Japon et à la Corée
  // [vous (pays de référence), Chine, États-Unis, Japon-Corée] en % du marché mondial de la filière
  const nfd = v => (Math.round(v * 10) / 10).toLocaleString('fr-FR');
  const MS0 = { automobile: [3, 32, 12, 20], aeronautique: [14, 3, 45, 3], agriculture: [4, 8, 11, 3], pharma: [5, 6, 25, 7], industrie: [3.5, 22, 13, 12], numerique: [2, 12, 45, 10], batteries: [0.5, 75, 6, 15], puces: [1, 15, 12, 25], hydrogene: [6, 40, 10, 10], spatial: [8, 15, 55, 5], defense: [10, 5, 42, 4], biotech: [3, 10, 45, 6], luxe: [30, 2, 10, 5], culture: [4, 10, 40, 12], nucleaire_ex: [12, 20, 10, 15], ferro: [12, 45, 3, 8], agrofood: [8, 5, 12, 3], robot: [2, 25, 10, 35], cyber: [3, 8, 50, 5], medtech: [3, 10, 42, 10], place: [4, 15, 45, 10] };
  const MS_RIV = [{ id: 'chine', name: 'Chine', color: '#d9480f' }, { id: 'usa', name: 'États-Unis', color: '#3b5bdb' }, { id: 'asie', name: 'Japon-Corée', color: '#0c8599' }];
  const PRICE_WAR = { ferro: 'Pékin casse les prix des trains', batteries: 'Pékin brade ses batteries', automobile: 'Les voitures chinoises à prix cassés', hydrogene: 'Électrolyseurs chinois à moitié prix', robot: 'Robots chinois à prix cassés', nucleaire_ex: 'La Chine propose des réacteurs à prix d’ami', industrie: 'Acier et machines chinois bradés', puces: 'Pékin inonde le marché de puces d’ancienne génération', pharma: 'Principes actifs chinois bradés', medtech: 'Matériel médical chinois à prix cassés', spatial: 'Lancements chinois à prix cassés', hydro: '', agriculture: 'Produits agricoles chinois subventionnés' };
  function mkInit(s) { if (!s.mk) s.mk = { r: {}, war: [], h: [], rank: {} }; Object.keys(MS0).forEach(f => { if (!s.mk.r[f]) s.mk.r[f] = MS0[f].slice(1); }); }
  function mkWar(s, fil) { return ((s.mk && s.mk.war) || []).find(w => w.fil === fil && w.until > s.turn); }
  // une guerre des prix pèse moins si vous taxez ou normez les produits de la filière (droit anti-dumping)
  function mkWarK(s, fil) { const w = mkWar(s, fil); if (!w) return 0; return clamp(1 - 3 * flowProtect(s, fil), 0.3, 1) * (s.wp && s.wp.pairFx && s.wp.pairFx.flood ? 1.25 : 1); }
  function mkYou(s, fil) {
    const F = FILM[fil]; if (!F || !MS0[fil]) return 0;
    const b = MS0[fil][0] * clamp((s.gdp0 || GDP0) / GDP0, 0.3, 2.5), ind = F.ind || FLOW_IND[fil];
    const str = F.fresh ? filSize(s, fil) : 1 + 1.5 * ((s.ind[ind] ?? 0.5) - ((s.indStart || {})[ind] ?? s.ind[ind] ?? 0.5));
    return clamp(b * Math.max(0.2, str) * (1 + 0.25 * flowXSupport(s, fil)) * (1 - 0.15 * mkWarK(s, fil)), 0.05, 70);
  }
  function mkShares(s, fil) {
    mkInit(s); const you = mkYou(s, fil), r = s.mk.r[fil], sum = r.reduce((a, v) => a + v, 0), k = you + sum > 96 ? (96 - you) / sum : 1;
    return [you, ...r.map(v => v * k)];
  }
  function mkTurn(s, report) {
    mkInit(s); const ev = (title, text, good) => (report.events = report.events || []).push({ kind: good ? 'trade_end' : 'trade_war', title, text, cost: 0, good });
    const flood = s.wp && s.wp.pairFx && s.wp.pairFx.flood ? 1.5 : 1;
    Object.keys(MS0).forEach(fil => {
      const F = FILM[fil], st = F ? filStage(s, F) : 'mature', r = s.mk.r[fil], war = mkWar(s, fil);
      r[0] *= 1 + ({ emergente: 0.007, croissance: 0.006, mature: 0.003, declin: 0.001 }[st] || 0.003) + (war ? 0.015 : 0);
      r[1] *= 1 + (['batteries', 'puces', 'hydrogene'].includes(fil) && (s.trends || []).some(t => t.id === 'ira' && !t.done) ? 0.005 : 0.0005);
      r[2] *= 1 - (r[0] > 20 ? 0.002 : 0);
      if ((s.trends || []).some(t => t.id === 'taiwan' && !t.done) && ['puces', 'numerique', 'robot'].includes(fil)) { r[0] *= 0.99; r[2] *= 0.985; }
      const sum = r.reduce((a, v) => a + v, 0); if (sum > 92) r.forEach((v, i) => { r[i] = v * 92 / sum; });
    });
    // guerres des prix : Pékin vend à perte sur un marché où vous êtes présent
    s.mk.war = s.mk.war.filter(w => { if (w.until > s.turn) return true; if (!s.forecast) log(s, 'info', `Fin de la guerre des prix : ${PRICE_WAR[w.fil].charAt(0).toLowerCase() + PRICE_WAR[w.fil].slice(1)}.`); return false; });
    if (s.turn >= 3 && s.mk.war.length < 2 && sideRand(s, 811) < 0.07 * flood) {
      const c = Object.keys(PRICE_WAR).filter(f => PRICE_WAR[f] && MS0[f] && s.mk.r[f][0] >= 10 && !mkWar(s, f) && FILM[f]).map(f => [f, s.mk.r[f][0] * Math.sqrt(mkYou(s, f))]);
      if (c.length) { const tot = c.reduce((a, x) => a + x[1], 0); let r = sideRand(s, 812) * tot; const fil = (c.find(x => (r -= x[1]) <= 0) || c[0])[0];
        s.mk.war.push({ fil, at: s.turn, until: s.turn + 6 + Math.floor(sideRand(s, 813) * 4) });
        if (!s.forecast) { const t = `Pékin subventionne ses exportateurs et vend à perte : votre filière « ${FILM[fil].name.toLowerCase()} » perd des marchés pendant un an et demi. Un droit anti-dumping ou des normes sur les produits de la filière limitent les dégâts.`; log(s, 'crise', `${PRICE_WAR[fil]}. ${t}`); ev(PRICE_WAR[fil], t); } }
    }
    // historique et dépassements
    const v = {}; Object.keys(MS0).forEach(f => { v[f] = mkShares(s, f).map(x => Math.round(x * 10) / 10); });
    s.mk.h.push({ t: s.turn, v }); if (s.mk.h.length > 40) s.mk.h.shift();
    const prev = s.mk.h.length > 1 ? s.mk.h[s.mk.h.length - 2].v : null;
    if (!s.forecast) Object.keys(MS0).forEach(f => { const sh = v[f], rk = 1 + sh.slice(1).filter(x => x > sh[0]).length, old = s.mk.rank[f];
      if (old && rk < old && prev && prev[f]) { const bi = MS_RIV.findIndex((R, i) => prev[f][i + 1] > prev[f][0] && sh[i + 1] <= sh[0]), beat = bi >= 0 ? MS_RIV[bi] : null;
        log(s, 'bonus', `Filière « ${FILM[f].name.toLowerCase()} » : vous passez ${rk === 1 ? 'en tête du marché mondial' : `au ${rk}e rang mondial`}${beat ? `, devant ${beat.name === 'Chine' ? 'la Chine' : beat.name === 'États-Unis' ? 'les États-Unis' : 'le Japon et la Corée'}` : ''}.`); }
      s.mk.rank[f] = rk; });
  }
  function mkStats(s, fil) {
    mkInit(s); if (!MS0[fil]) return null; const sh = mkShares(s, fil), w = mkWar(s, fil);
    const hist = { you: [], chine: [], usa: [], asie: [] }; s.mk.h.forEach(h => { const x = h.v[fil]; if (!x) return; hist.you.push(x[0]); hist.chine.push(x[1]); hist.usa.push(x[2]); hist.asie.push(x[3]); });
    return { fil, you: sh[0], riv: MS_RIV.map((R, i) => ({ ...R, v: sh[i + 1] })), other: Math.max(0, 100 - sh.reduce((a, v) => a + v, 0)), rank: 1 + sh.slice(1).filter(x => x > sh[0]).length, hist,
      war: w ? { title: PRICE_WAR[fil], until: w.until, k: mkWarK(s, fil), protect: flowProtect(s, fil), flows: WPAM.chine.dep.mine.map((x, i) => ({ what: x[0], fil: x[1], i })).filter(x => x.fil === fil) } : null };
  }

  // --------------------------------------------------------------------------- chaîne de valeur : de la matière première au client étranger
  function filValueChain(s, id) {
    const F = FILM[id]; if (!F) return null; wpInit(s);
    const up = filChain(s, id), weak = up.slice().sort((a, b) => b.risk - a.risk)[0] || null;
    const down = FIL.filter(G => G.deps.some(d => d.f === id)).map(G => { const d = G.deps.find(x => x.f === id); return { id: G.id, name: G.name, w: d.w, risk: d.w * (1 - filSov(s, id)) * 0.4, growth: G.fresh ? filGrowthParts(s, G.id).reduce((a, p) => a + p.value, 0) : null }; });
    const imp = flowAll(s).filter(f => f.fil === id).map(f => ({ id: f.id, i: f.i, what: f.what, v: f.imp, name: WPAM[f.id].name, color: WPAM[f.id].color }));
    const cl = flowXAll(s).filter(f => f.fil === id).map(f => ({ id: f.id, i: f.i, what: f.what, v: f.x, name: WPAM[f.id].name, color: WPAM[f.id].color })).sort((a, b) => b.v - a.v);
    const sov = F.fresh ? filSov(s, id) : null;
    // ce que coûterait une rupture du maillon faible, à vous et en aval
    const cut = weak ? { own: -(weak.kind === 'f' ? weak.w * 0.4 : weak.w) * 0.08 * 4, down: down.map(d => ({ name: d.name, v: -d.w * 0.4 * 0.08 * 2 })) } : null;
    return { id, name: F.name, up, weak: weak && weak.risk > 0.02 ? weak : null, down, imp, cl, sov, cut };
  }

  // --------------------------------------------------------------------------- champions nationaux : contrats à l'export, offres de rachat venues de l'étranger
  const CONTRACTS = {
    ferro: [['le métro de Riyad', 'golfe', 4], ['une ligne à grande vitesse en Inde', 'inde', 6], ['des trains de banlieue au Texas', 'usa', 3], ['le tramway de Casablanca', 'afrique', 1.5]],
    nucleaire_ex: [['deux réacteurs en Inde', 'inde', 12], ['la maintenance d’un parc nucléaire au Royaume-Uni', 'ru', 5], ['un réacteur aux Émirats', 'golfe', 9]],
    aeronautique: [['120 avions pour une compagnie indienne', 'inde', 15], ['une flotte long-courrier pour le Golfe', 'golfe', 10], ['des hélicoptères pour le Brésil', 'latam', 3]],
    defense: [['des avions de combat pour l’Inde', 'inde', 8], ['des sous-marins pour le Brésil', 'latam', 5], ['des frégates pour le Golfe', 'golfe', 4]],
    spatial: [['des satellites de télécommunications pour le Golfe', 'golfe', 2], ['une constellation pour le Japon', 'asie', 2.5]],
    automobile: [['une usine de voitures électriques au Maroc', 'afrique', 1.5], ['des bus électriques pour Santiago', 'latam', 1]],
    pharma: [['des vaccins pour l’Afrique', 'afrique', 2], ['un médicament contre le cancer aux États-Unis', 'usa', 3]],
    numerique: [['le nuage d’une administration asiatique', 'asie', 1.5], ['des logiciels pour les banques du Golfe', 'golfe', 1]],
    luxe: [['l’ouverture de 40 boutiques en Chine', 'chine', 2], ['un grand magasin à Dubaï', 'golfe', 1]],
    agrofood: [['du vin et du fromage pour l’Inde (accord de libre-échange)', 'inde', 1.2], ['des céréales pour l’Afrique du Nord', 'afrique', 2]],
    robot: [['l’équipement d’usines automobiles au Mexique', 'latam', 1]],
    medtech: [['l’imagerie médicale de 200 hôpitaux indiens', 'inde', 1.2]],
    cyber: [['la cybersécurité d’un opérateur du Golfe', 'golfe', 0.8]],
    hydrogene: [['des électrolyseurs pour le Chili', 'latam', 1.5]],
    batteries: [['des batteries pour un constructeur japonais', 'asie', 2]],
    place: [['l’introduction en Bourse d’un géant indien', 'inde', 0.8]],
    industrie: [['une usine de dessalement en Arabie', 'golfe', 1.5]],
    biotech: [['une licence de thérapie génique aux États-Unis', 'usa', 1.5]]
  };
  // qui convoite quoi
  const BIDDERS = { chine: ['batteries', 'robot', 'industrie', 'automobile', 'medtech', 'nucleaire_ex', 'puces', 'ferro'], usa: ['numerique', 'cyber', 'biotech', 'puces', 'spatial', 'defense', 'pharma', 'aeronautique'], golfe: ['luxe', 'place', 'agrofood', 'agriculture', 'culture'], asie: ['robot', 'puces', 'batteries', 'automobile', 'medtech'] };
  const BID_PID = { chine: 'orient', usa: 'atlantique', golfe: 'sud', asie: 'orient' };
  const BID_W = { chine: ['un groupe chinois', 'Pékin', 'la Chine'], usa: ['un géant américain', 'Washington', 'les États-Unis'], golfe: ['un fonds souverain du Golfe', 'Riyad', 'le Golfe'], asie: ['un groupe japonais', 'Tokyo', 'le Japon'] };
  function firmFilParts(s, f) {
    const out = [], F = f.fil && FILM[f.fil]; if (!F) return out;
    if (F.fresh) { const g = filGrowthParts(s, f.fil).reduce((a, p) => a + p.value, 0); out.push([`Croissance de sa filière (${F.name.toLowerCase()})`, clamp(2.5 * (g - 0.02), -0.2, 0.2)]); }
    if (MS0[f.fil]) { const y0 = MS0[f.fil][0] * clamp((s.gdp0 || GDP0) / GDP0, 0.3, 2.5), y = mkYou(s, f.fil); out.push(['Parts de marché mondiales', clamp(0.35 * (y / y0 - 1), -0.15, 0.15)]); }
    const k = mkWarK(s, f.fil); if (k > 0) out.push(['Guerre des prix chinoise', -0.12 * k]);
    return out;
  }
  function champTurn(s, report) {
    if (!s.firms || s.forecast) return; wpInit(s);
    const ev = (kind, title, text) => (report.events = report.events || []).push({ kind, title, text, cost: 0 });
    s.firms.filter(f => !f.dead && f.fil && ['champion', 'eti', 'multi'].includes(f.stage) && f.h > 0.58).forEach((f, n) => {
      const C = CONTRACTS[f.fil]; if (!C || s.turn - (f.ctr || -99) < 6) return;
      const xs = flowXSupport(s, f.fil), p = 0.035 * (1 + 2 * xs) * (f.stage === 'eti' ? 0.6 : 1) * (1 + 2 * (f.h - 0.6));
      if (sideRand(s, 900 + n) >= p) return;
      const [what, aid, v0] = C[Math.floor(sideRand(s, 950 + n) * C.length)], a = s.wp.a[aid];
      if (a && (a.m.sanc > 0.3 || a.trust < 0.25)) return;
      const v = v0 * clamp((s.gdp0 || GDP0) / GDP0, 0.4, 2);
      f.ctr = s.turn; f.h = clamp(f.h + 0.06, 0, 0.98); f.jobs *= 1.03; if (a) a.trust = clamp(a.trust + 0.02, 0, 1);
      tfxAdd(s, `${f.name} : ${what}`, { fx: { exportations: 0.0025 * v, emploi: 0.0004 * v, [SEC_IND[f.sector] || 'economie']: 0.002 * v } }, 8);
      if (FILM[f.fil] && FILM[f.fil].fresh) s.fil.size[f.fil] = clamp(s.fil.size[f.fil] * (1 + 0.006 * v), 0.4, 12);
      const t = `remporte ${what} : ${nfd(v)} Md€ de commandes et des emplois à la clé (${regNames(f)[0]}).`;
      s.firmNews.unshift({ turn: s.turn, id: f.id, name: f.name, tone: 'good', text: t }); s.firmNews = s.firmNews.slice(0, 16); log(s, 'bonus', `${f.name} ${t}`); ev('firm_good', f.name, t);
    });
    // une offre de rachat : à vous de l'autoriser ou de la bloquer
    if (s.opa && s.turn >= s.opa.until) opaDecide(s, 'autoriser', true);
    if (s.opa || s.turn < 2) return;
    const cand = s.firms.filter(f => !f.dead && f.fil && ['startup', 'eti', 'champion'].includes(f.stage) && !f.owner && !(f.state && s.levEff[f.state] >= 50) && s.turn - (f.opaT || -99) > 12);
    // plus d'offres quand vos entreprises perdent en compétitivité : elles deviennent des proies
    if (!cand.length || sideRand(s, 970) > 0.06 * (1 + 4 * Math.max(0, 0.5 - (s.ind.competitivite ?? 0.5)))) return;
    const wts = cand.map(f => Math.max(0.05, 1.3 - f.h) * (f.stage === 'champion' ? 1.5 : 1) * (f.bidder ? 1.5 : 1)), tw = wts.reduce((a, v) => a + v, 0);
    let rr = sideRand(s, 971) * tw; const f = cand[Math.max(0, wts.findIndex(w => (rr -= w) <= 0))];
    const by = f.bidder ? [f.bidder] : Object.keys(BIDDERS).filter(b => BIDDERS[b].includes(f.fil));
    if (!by.length) return;
    const b = by[Math.floor(sideRand(s, 972) * by.length)], filt = s.pw && s.pw.set && s.pw.set[BID_PID[b]] ? s.pw.set[BID_PID[b]].invest : 0;
    if (sideRand(s, 973) < 0.7 * filt) return;
    const acc = firmAccounts(s, f), price = Math.max(0.3, Math.round((acc.ca || f.jobs * 0.2) * (1.2 + 0.8 * (1 - f.h)) * 10) / 10);
    const F = FILM[f.fil], strat = F && F.power ? Object.values(F.power).reduce((a, v) => a + v, 0) : 0.02;
    s.opa = { fid: f.id, by: b, price, at: s.turn, until: s.turn + 2, strat, need: f.h < 0.45 };
    f.opaT = s.turn;
    const t = `${BID_W[b][0].charAt(0).toUpperCase() + BID_W[b][0].slice(1)} propose ${nfd(price)} Md€ pour racheter ${f.name} (${F.name.toLowerCase()}). ${f.h < 0.45 ? 'L’entreprise manque de capitaux : le repreneur promet d’investir.' : 'L’entreprise va bien : c’est son savoir-faire qui intéresse.'} À vous d’autoriser, de bloquer ou de contre-proposer une offre publique.`;
    log(s, 'event', `Offre de rachat sur ${f.name}. ${t}`); ev('firm_warn', `Offre de rachat sur ${f.name}`, t);
  }
  function opaStats(s) {
    if (!s.opa) return null; const o = s.opa, f = (s.firms || []).find(x => x.id === o.fid); if (!f) return null;
    const F = FILM[f.fil], a = WPAM[o.by];
    return { ...o, firm: f, fil: F, bidder: a, who: BID_W[o.by], left: o.until - s.turn, cost: Math.round(o.price * 0.35 * 10) / 10,
      opts: [
        { id: 'autoriser', name: 'Autoriser le rachat', good: [`Relation avec ${BID_W[o.by][2]} améliorée`, o.need ? 'Capitaux frais : l’entreprise se redresse' : 'Investissements promis', 'Le pays paraît ouvert aux investisseurs'], bad: [`Le savoir-faire passe sous contrôle de ${BID_W[o.by][1]}`, `Filière ${F.name.toLowerCase()} : un peu de souveraineté perdue`, 'Les souverainistes et les ouvriers protestent'] },
        { id: 'bloquer', name: 'Bloquer au nom de l’intérêt national', good: ['L’entreprise reste nationale', 'Les ouvriers et les conservateurs applaudissent'], bad: [`Relation avec ${BID_W[o.by][2]} dégradée, rancune durable`, o.need ? 'Sans capitaux, l’entreprise s’affaiblit' : 'Les investisseurs étrangers hésitent', 'Attractivité du pays en baisse'] },
        { id: 'contre', name: `Contre-offre publique (${nfd(Math.round(o.price * 0.35 * 10) / 10)} Md€ pour une minorité de blocage)`, good: ['L’État entre au capital : l’entreprise est protégée', 'Capitaux frais'], bad: ['Coût pour le budget', `Relation avec ${BID_W[o.by][2]} un peu dégradée`] }] };
  }
  function opaDecide(s, choice, auto) {
    const o = s.opa; if (!o) return { ok: false }; const f = (s.firms || []).find(x => x.id === o.fid); s.opa = null; if (!f) return { ok: false };
    wpInit(s); const a = s.wp.a[o.by], A = WPAM[o.by], F = FILM[f.fil];
    if (choice === 'autoriser') {
      f.stage = 'foreign'; f.origin = BID_PID[o.by]; f.h = clamp(f.h + (o.need ? 0.15 : 0.05), 0, 0.98); if (a) a.trust = clamp(a.trust + 0.05, 0, 1);
      if (F && F.fresh) s.fil.size[f.fil] = clamp(s.fil.size[f.fil] * (1 - 0.04 - 0.3 * o.strat), 0.4, 12);
      tfxAdd(s, `Rachat de ${f.name} par ${BID_W[o.by][0]}`, { fx: { entreprises: 0.01 }, grp: { conservateurs: -0.02, ouvriers: -0.015 } }, 8);
      log(s, auto ? 'crise' : 'info', `${auto ? 'Faute de décision, le rachat passe' : 'Vous autorisez le rachat'} : ${f.name} appartient désormais à ${BID_W[o.by][0]}.`);
    } else if (choice === 'bloquer') {
      if (a) { a.trust = clamp(a.trust - 0.06, 0, 1); a.grudge = clamp((a.grudge || 0) + 0.1, 0, 1); }
      if (o.need) f.h = clamp(f.h - 0.06, 0.02, 0.98);
      tfxAdd(s, `Rachat de ${f.name} bloqué`, { fx: { entreprises: -0.008 }, grp: { conservateurs: 0.02, ouvriers: 0.015, entrepreneurs: -0.01 } }, 8);
      log(s, 'info', `Vous bloquez le rachat de ${f.name} par ${BID_W[o.by][0]} au nom de l’intérêt national.`);
    } else if (choice === 'contre') {
      const c = o.price * 0.35; f.owner = 'etat'; f.h = clamp(f.h + 0.08, 0, 0.98); if (a) a.trust = clamp(a.trust - 0.03, 0, 1);
      tfxAdd(s, `Entrée de l’État au capital de ${f.name}`, { money: 4 * c, grp: { conservateurs: 0.015, entrepreneurs: -0.005 } }, 1);
      log(s, 'info', `L’État prend une minorité de blocage dans ${f.name} pour ${nfd(c)} Md€ : le rachat par ${BID_W[o.by][0]} est écarté.`);
    }
    return { ok: true };
  }

  // --------------------------------------------------------------------------- les puissances entre elles : leurs relations bougent et ouvrent des occasions
  const PAIRS = [
    { id: 'usa-chine', a: 'usa', b: 'chine', v0: -0.45, drift: -0.004 }, { id: 'russie-chine', a: 'russie', b: 'chine', v0: 0.45, drift: 0.004 }, { id: 'golfe-chine', a: 'golfe', b: 'chine', v0: 0.2, drift: 0.003 },
    { id: 'usa-golfe', a: 'usa', b: 'golfe', v0: 0.4, drift: -0.001 }, { id: 'usa-inde', a: 'usa', b: 'inde', v0: 0.3, drift: 0.002 }, { id: 'chine-inde', a: 'chine', b: 'inde', v0: -0.3, drift: 0 },
    { id: 'usa-russie', a: 'usa', b: 'russie', v0: -0.7, drift: 0.002 }, { id: 'asie-chine', a: 'asie', b: 'chine', v0: -0.3, drift: -0.002 }, { id: 'usa-asie', a: 'usa', b: 'asie', v0: 0.6, drift: 0 }
  ];
  const PAIRM = Object.fromEntries(PAIRS.map(p => [p.id, p]));
  const RELOC = [['robot', 'des usines de robots industriels', 'le Vietnam', 'au Vietnam'], ['puces', 'une usine d’assemblage de puces', 'la Malaisie', 'en Malaisie'], ['batteries', 'une usine de cathodes pour batteries', 'la Hongrie', 'en Hongrie'], ['medtech', 'des usines de matériel médical', 'le Mexique', 'au Mexique'], ['pharma', 'la production de principes actifs', 'l’Inde', 'en Inde'], ['industrie', 'des usines de composants électroniques', 'la Pologne', 'en Pologne']];
  function pairInit(s) { wpInit(s); if (!s.wp.pair) s.wp.pair = Object.fromEntries(PAIRS.map(p => [p.id, p.v0])); if (!s.wp.ph) s.wp.ph = {}; if (!s.wp.pairFx) s.wp.pairFx = {}; if (!s.wp.pev) s.wp.pev = {}; }
  function pairTurn(s, report) {
    pairInit(s); const P = s.wp.pair, ev = (title, text, good) => (report.events = report.events || []).push({ kind: 'world', title, text, cost: 0, good });
    // vos propres choix déplacent les lignes : sanctionner Moscou la jette dans les bras de Pékin, taxer la Chine avec Washington durcit leur rivalité
    const my = id => (s.wp.a[id] || { m: {} }).m;
    PAIRS.forEach((p, n) => {
      let d = p.drift + (sideRand(s, 700 + n) - 0.5) * 0.08 + (p.v0 - P[p.id]) * 0.02;
      if (p.id === 'russie-chine') d += 0.01 * (my('russie').sanc || 0);
      if (p.id === 'usa-chine') d -= 0.006 * ((my('chine').tariff || 0) + (my('chine').stw || 0)) / 0.4;
      if (p.id === 'golfe-chine') d += 0.008 * Math.max(0, (my('golfe').sanc || 0));
      P[p.id] = clamp(P[p.id] + d, -1, 1);
      (s.wp.ph[p.id] = s.wp.ph[p.id] || []).push(Math.round(P[p.id] * 100) / 100); if (s.wp.ph[p.id].length > 32) s.wp.ph[p.id].shift();
    });
    // les conséquences
    s.wp.pairFx.flood = P['usa-chine'] < -0.6;
    if (s.forecast) return;
    const once = (id, cond, fn) => { if (cond && !s.wp.pev[id]) { s.wp.pev[id] = s.turn; fn(); } else if (!cond && s.wp.pev[id] && s.turn - s.wp.pev[id] > 8) delete s.wp.pev[id]; };
    once('flood', P['usa-chine'] < -0.6, () => { const t = 'Washington ferme son marché aux produits chinois : voitures, acier et panneaux solaires refluent vers l’Europe. Les guerres des prix deviennent plus fréquentes et plus dures.'; log(s, 'crise', 'Les produits chinois se détournent vers l’Europe. ' + t); ev('Les produits chinois se détournent vers l’Europe', t); });
    once('alliance', P['russie-chine'] > 0.75, () => { const t = 'Moscou et Pékin signent un traité énergétique et militaire : le gaz russe part vers l’Est, la Russie dépend moins de l’Europe. Vos sanctions mordent moins, la Chine sécurise son énergie.'; s.oil = clamp((s.oil ?? 75) + 4, 45, 160); log(s, 'event', 'Alliance sino-russe. ' + t); ev('Moscou et Pékin s’allient', t); });
    once('yuan', P['golfe-chine'] > 0.55, () => { const t = 'Riyad accepte d’être payé en yuans pour une partie de son pétrole : le dollar perd du terrain, le baril devient plus volatil, et Pékin gagne de l’influence au Golfe.'; s.oil = clamp((s.oil ?? 75) + 5, 45, 160); log(s, 'event', 'Le pétrole en yuans. ' + t); ev('Le Golfe vend son pétrole en yuans', t); });
    once('treve', P['usa-chine'] > -0.15, () => { const t = 'Washington et Pékin concluent une trêve commerciale : les produits chinois repartent vers l’Amérique, la pression sur vos industriels retombe.'; (s.mk && s.mk.war || []).forEach(w => { w.until = Math.min(w.until, s.turn + 2); }); log(s, 'bonus', 'Trêve sino-américaine. ' + t); ev('Trêve commerciale entre Washington et Pékin', t, true); });
    // Taïwan : quand la rivalité sino-américaine devient extrême, la crise éclate
    if (P['usa-chine'] < -0.72 && !(s.trends || []).some(t => t.id === 'taiwan') && sideRand(s, 760) < 0.25) { (s.trends = s.trends || []).push({ id: 'taiwan', at: s.turn, k: 1 }); const t = 'Blocus naval autour de Taïwan : les usines de puces les plus avancées du monde sont coupées. Automobile, électronique et défense manquent de composants.'; log(s, 'crise', 'Crise dans le détroit de Taïwan. ' + t); ev('Crise dans le détroit de Taïwan', t); }
    // délocalisations hors de Chine : une usine cherche un pays d'accueil
    if (!s.wp.reloc && P['usa-chine'] < -0.4 && s.turn >= 2 && sideRand(s, 780) < 0.09 + 0.12 * Math.max(0, -0.4 - P['usa-chine'])) {
      const [fil, what, rival, rivalIn] = RELOC[Math.floor(sideRand(s, 781) * RELOC.length)], sc = clamp((s.gdp0 || GDP0) / GDP0, 0.4, 2);
      const att = attractiveness(s), cost = Math.round((1.2 + 1.6 * (1 - att)) * sc * 10) / 10, jobs = Math.round((3 + 6 * sideRand(s, 782)) * 10) / 10;
      s.wp.reloc = { fil, what, rival, rivalIn, cost, jobs, at: s.turn, until: s.turn + 2, att };
      const t = `Un groupe ${['américain', 'japonais', 'coréen', 'européen'][Math.floor(sideRand(s, 783) * 4)]} quitte la Chine et cherche où installer ${what} : ${nfd(jobs)} 000 emplois. ${rival.charAt(0).toUpperCase() + rival.slice(1)} est sur les rangs. Il vous demande ${nfd(cost)} Md€ d’aides.`;
      log(s, 'event', 'Une usine quitte la Chine. ' + t); ev('Une usine quitte la Chine et cherche un pays', t, true);
    }
    if (s.wp.reloc && s.turn >= s.wp.reloc.until) relocDecide(s, false, true);
  }
  function relocDecide(s, yes, auto) {
    const R = s.wp && s.wp.reloc; if (!R) return { ok: false }; s.wp.reloc = null;
    // vos chances : l'attractivité, la filière déjà présente
    const F = FILM[R.fil], p = yes ? clamp(0.55 + 0.6 * (R.att - 0.5) + (F && F.fresh ? 0.1 * (filSize(s, R.fil) - 1) : 0), 0.25, 0.95) : 0;
    const win = yes && sideRand(s, 790) < p;
    if (yes) tfxAdd(s, `Aides à l’implantation : ${R.what}`, { money: 4 * R.cost * (win ? 1 : 0.15) }, 1);
    if (win) {
      if (F && F.fresh) s.fil.size[R.fil] = clamp(s.fil.size[R.fil] * 1.12, 0.4, 12);
      tfxAdd(s, `Implantation : ${R.what}`, { fx: { emploi: 0.0006 * R.jobs, industrie: 0.003 * R.jobs / 3, [F && F.ind ? F.ind : 'innovation']: 0.004 }, grp: { ouvriers: 0.015 } }, 16);
      log(s, 'bonus', `Victoire : ${R.what} s’installe chez vous, ${nfd(R.jobs)} 000 emplois à la clé.`);
    } else log(s, 'info', `${yes ? 'Malgré vos aides, ' : auto ? 'Faute de réponse, ' : 'Vous déclinez : '}${R.what} ${yes ? 'partent' : 'partent'} finalement ${R.rivalIn || 'ailleurs'}.`);
    return { ok: true, win };
  }
  function pairStats(s) {
    pairInit(s); const P = s.wp.pair;
    return { pairs: PAIRS.map(p => ({ ...p, v: P[p.id], h: s.wp.ph[p.id] || [], A: WPAM[p.a], B: WPAM[p.b], word: P[p.id] > 0.55 ? 'Alliés' : P[p.id] > 0.2 ? 'Partenaires' : P[p.id] > -0.2 ? 'Méfiance' : P[p.id] > -0.6 ? 'Rivaux' : 'Hostiles' })),
      reloc: s.wp.reloc ? { ...s.wp.reloc, p: clamp(0.55 + 0.6 * (s.wp.reloc.att - 0.5) + (FILM[s.wp.reloc.fil] && FILM[s.wp.reloc.fil].fresh ? 0.1 * (filSize(s, s.wp.reloc.fil) - 1) : 0), 0.25, 0.95) } : null,
      flood: !!s.wp.pairFx.flood, ev: s.wp.pev };
  }

  // =========================================================================== Z · l'État en profondeur
  // fraude et travail au noir, polarisation, voisins qui réagissent, nominations, médias, contrats d'État, ONU,
  // renseignement, ingérences étrangères, maintien de l'ordre, révision de la Constitution
  const zsc = s => s.gdp / (s.gdp0 || s.gdp);
  const zR = (s, salt) => sideRand(s, salt);
  function zEv(s, report, title, text, good, tone) { if (s.forecast) return; log(s, tone || (good ? 'bonus' : 'event'), title + '. ' + text); if (report) (report.events = report.events || []).push({ kind: 'world', title, text, cost: 0, good }); }
  function zName(s, salt) { const f = FIRST_NAMES[Math.floor(zR(s, salt) * FIRST_NAMES.length)], l = LAST_NAMES[Math.floor(zR(s, salt + 1) * LAST_NAMES.length)]; return f + ' ' + l; }
  const zPart = (label, value, id) => ({ kind: 'dos', id, label, value });
  const zSum = P => P.reduce((a, p) => a + p.value, 0);

  // --------------------------------------------------------------------------- V10 · fraude et travail au noir
  const NOIR0 = { france: 0.11, allemagne: 0.1, italie: 0.19, espagne: 0.16 };
  function noirInit(s) { if (s.noir) return; const b = NOIR0[(CUR || COUNTRY.france).id] ?? 0.12; s.noir = { inf: b, inf0: b, ctrl: 0, simpl: 0, cash: 0, burden0: null, burden: null, u0: unemp(s), c0: s.ind.confiance, h: [] }; }
  // ce qui pousse l'activité vers le noir (en points de PIB)
  function noirParts(s) {
    noirInit(s); const N = s.noir, b = (N.burden ?? N.burden0 ?? 0) - (N.burden0 ?? 0), fr = POL.fraude ? s.eff.fraude - POL.fraude.start : 0;
    return [['Poids des prélèvements', 0.25 * b], ['Droit du travail et normes', 0.03 * pe(s, 'droit_travail')], ['Chômage', 0.25 * (unemp(s) - N.u0)], ['Confiance dans l’État', -0.04 * (s.ind.confiance - N.c0)],
      ['Contrôles fiscaux et sociaux', -0.015 * N.ctrl], ['Statuts simplifiés (micro-entreprise, chèque emploi)', -0.012 * N.simpl], ['Plafond des paiements en espèces', -0.008 * N.cash], ['Lutte contre la fraude (loi)', -0.04 * fr],
      ['Directeur du Trésor', -0.01 * (nomComp(s, 'tresor') - 0.6)], ['Polarisation et défiance', 0.03 * Math.max(0, polarV(s) - 0.42)]]
      .filter(p => Math.abs(p[1]) > 0.0005).map(([label, value]) => ({ label, value }));
  }
  function noirTarget(s) { noirInit(s); return clamp(s.noir.inf0 + zSum(noirParts(s)), 0.03, 0.35); }
  function noirMoney(s) {
    if (!s.noir) return { lost: 0, rec: 0, cost: 0, net: 0 }; const N = s.noir, sc = zsc(s);
    const lost = -(N.inf - N.inf0) * 0.3 * s.gdp, rec = N.ctrl * 3 * (1 - 0.35 * N.ctrl) * sc, cost = (2.5 * N.ctrl + 2 * N.simpl) * sc;
    return { lost, rec, cost, net: lost + rec - cost };
  }
  function noirSet(s, f, v) { noirInit(s); if (!['ctrl', 'simpl', 'cash'].includes(f)) return { ok: false }; s.noir[f] = clamp(+v, 0, 1); return { ok: true }; }
  function noirTurn(s) {
    noirInit(s); const N = s.noir, f = finances(s); N.burden = f.revenue / s.gdp; if (N.burden0 == null) N.burden0 = N.burden;
    N.inf = clamp(N.inf + (noirTarget(s) - N.inf) * 0.15, 0.03, 0.35);
    if (s.turn % 2 === 0) { N.h.push({ t: s.turn, v: round(N.inf, 4) }); if (N.h.length > 40) N.h.shift(); }
  }
  function noirIndParts(s, parts) {
    if (!s.noir) return; const N = s.noir, d = N.inf - N.inf0;
    if (Math.abs(d) > 0.002) { parts.entreprises.push(zPart('Concurrence déloyale du travail au noir', -0.4 * d, 'noir')); parts.confiance.push(zPart('Fraude et travail au noir', -0.3 * d, 'noir')); parts.egalite.push(zPart('Travailleurs sans protection sociale', -0.25 * d, 'noir')); }
    if (N.ctrl > 0.02) parts.entreprises.push(zPart('Contrôles fiscaux et sociaux', -0.006 * N.ctrl, 'noir'));
    if (N.simpl > 0.02) parts.entreprises.push(zPart('Statuts simplifiés', 0.006 * N.simpl, 'noir'));
  }
  function noirMood(s, parts) {
    if (!s.noir) return; const N = s.noir, d = N.inf - N.inf0, add = (g, l, v) => { if (parts[g] && Math.abs(v) > 1e-4) parts[g].push(zPart(l, v, 'noir')); };
    add('classeMoyenne', 'Fraude impunie (ceux qui paient pour les autres)', -0.3 * Math.max(0, d)); add('classeMoyenne', 'Justice fiscale', 0.02 * N.ctrl);
    add('entrepreneurs', 'Contrôles fiscaux et sociaux', -0.03 * N.ctrl); add('entrepreneurs', 'Statuts simplifiés', 0.03 * N.simpl);
    add('precaires', 'Chasse au travail non déclaré', -0.02 * N.ctrl - 0.03 * N.cash); add('precaires', 'Statuts simplifiés', 0.02 * N.simpl);
    add('retraites', 'Plafond des paiements en espèces', -0.02 * N.cash); add('ruraux', 'Plafond des paiements en espèces', -0.015 * N.cash);
  }
  function noirStats(s) { noirInit(s); return { ...s.noir, target: noirTarget(s), parts: noirParts(s), money: noirMoney(s) }; }

  // --------------------------------------------------------------------------- V11 · la polarisation
  function polarV(s) { return s.polar ? s.polar.v : 0.42; }
  function polarInit(s) { if (!s.polar) s.polar = { v: 0.42, shock: 0, debatT: -99, h: [], sd0: null }; }
  function polarParts(s) {
    polarInit(s); const P = s.polar, m = GROUPS.map(g => s.mood[g.id] || 0), avg = m.reduce((a, b) => a + b, 0) / m.length, sd = Math.sqrt(m.reduce((a, b) => a + (b - avg) ** 2, 0) / m.length);
    const nS = Object.keys(s.strikes || {}).length, I = ingLive(s); if (P.sd0 == null) P.sd0 = sd;
    const st = s.indStart || {}, dI_ = k => (st[k] ?? s.ind[k]) - s.ind[k];
    return [['Écart d’humeur entre les groupes', 1.2 * Math.sign(sd - P.sd0) * Math.max(0, Math.abs(sd - P.sd0) - 0.02)], ['Inégalités qui se creusent', 0.5 * dI_('egalite')], ['Réformes brutales ou passées en force', P.shock], ['Mouvements sociaux en cours', 0.03 * nS],
      ['Réseaux sociaux peu régulés', 0.08 * (0.35 - medV(s, 'reg'))], ['Ingérence étrangère en cours', I ? (I.kind === 'reseaux' || I.kind === 'colere' ? 0.08 : 0.04) * ingK(s) : 0], ['Pression du pouvoir sur la presse', 0.1 * medV(s, 'press')],
      ['Cohésion sociale qui se délite', 0.4 * dI_('cohesion')], ['Opposition frontale', s.mode === 'opp' && s.opp ? 0.05 * ((s.opp.line ?? 0.5) - 0.5) : 0], ['Référendum d’initiative citoyenne', s.lev && s.lev.ric ? -0.02 : 0]]
      .filter(p => Math.abs(p[1]) > 0.003).map(([label, value]) => ({ label, value }));
  }
  function polarTarget(s) { return clamp(0.42 + zSum(polarParts(s)), 0.05, 0.95); }
  // une réforme qui fait beaucoup de perdants, ou passée en force, clive
  function polarBump(s, b, to) {
    polarInit(s); const g = grpImpact(s, b.id, to), neg = Object.values(g).filter(v => v < 0).reduce((a, v) => a - v, 0);
    let k = Math.min(0.06, neg * 0.8) * (b.negotiate ? 0.5 : 1) + (b.force ? 0.04 : 0); s.polar.shock = clamp(s.polar.shock + k, 0, 0.25);
  }
  function polarTurn(s, report) {
    polarInit(s); const P = s.polar, old = P.v; P.v = clamp(P.v + (polarTarget(s) - P.v) * 0.2, 0.05, 0.95); P.shock *= 0.8;
    if (old < 0.6 && P.v >= 0.6) zEv(s, report, 'Le pays se fracture', 'Chaque camp se replie sur ses certitudes : les compromis deviennent impossibles au Parlement, les partis se radicalisent, la rue s’échauffe.', false, 'crise');
    if (s.turn % 2 === 0) { P.h.push({ t: s.turn, v: round(P.v, 3) }); if (P.h.length > 40) P.h.shift(); }
  }
  function polarDebat(s) {
    polarInit(s); if (s.turn - s.polar.debatT < 8) return { ok: false, error: 'Un grand débat national par mandat suffit : attendez.' }; if (s.capital < 4) return { ok: false, error: 'Capital politique insuffisant (4 requis).' };
    s.capital -= 4; s.polar.debatT = s.turn; s.polar.v = clamp(s.polar.v - 0.05, 0.05, 0.95); s.polar.shock *= 0.5; GROUPS.forEach(g => { s.moodTemp[g.id] = (s.moodTemp[g.id] || 0) + 0.01; });
    log(s, 'bonus', 'Grand débat national : réunions publiques dans tout le pays, cahiers de doléances. Les esprits s’apaisent un peu ; on attend de vous des suites.'); return { ok: true };
  }
  function polarIndParts(s, parts) { const d = polarV(s) - 0.42; if (Math.abs(d) < 0.02) return; parts.confiance.push(zPart('Polarisation de la société', -0.1 * d, 'polar')); parts.cohesion.push(zPart('Polarisation de la société', -0.15 * d, 'polar')); }
  function polarMood(s, parts) {
    const d = polarV(s) - 0.42; if (Math.abs(d) < 0.02) return; const gov = govPosition(s);
    GROUPS.forEach(g => { const v = 0.08 * d * (similarity(g.ideo, gov) - 0.1); if (parts[g.id] && Math.abs(v) > 1e-4) parts[g.id].push(zPart(v > 0 ? 'Polarisation : votre camp fait bloc' : 'Polarisation : l’autre camp vous rejette', v, 'polar')); });
  }
  function polarStats(s) { polarInit(s); return { v: s.polar.v, target: polarTarget(s), parts: polarParts(s), h: s.polar.h, debatReady: s.turn - s.polar.debatT >= 8 }; }

  // --------------------------------------------------------------------------- V12 · des voisins qui réagissent
  const COPYABLE = { startups: 1, apprentissage: 1, recherche: 1, aides_entreprises: 1, droit_travail: -1, universites: 1 };
  function nbReactTurn(s, report) {
    if (!s.nb || s.turn % 4 !== 2) return; s.nbCopy = s.nbCopy || {}; s.nbTaxLog = s.nbTaxLog || [];
    const my = polVal('impot_societes', s.pol.impot_societes) / 100;
    NEIGHBORS.filter(n => n.union).forEach((n, k) => { const x = s.nb[n.id];
      if (my < x.tax - 0.02 && zR(s, 2000 + k) < 0.5) { const old = x.tax; x.tax = Math.max(0.15, round(x.tax - 0.01, 3)); s.nbTaxLog.unshift({ turn: s.turn, name: x.name || n.name, from: old, to: x.tax }); s.nbTaxLog = s.nbTaxLog.slice(0, 8);
        zEv(s, report, `${n.name} baisse son impôt sur les sociétés`, `Pour ne pas perdre ses entreprises face à vous, il passe à ${Math.round(x.tax * 1000) / 10} %. Votre avantage fiscal se réduit.`, false); }
      if (my < x.tax - 0.05) { x.rel = clamp(x.rel - 0.02, 0, 1); if (zR(s, 2010 + k) < 0.3) log(s, 'info', `${n.name} dénonce votre « dumping fiscal » à Bruxelles.`); }
    });
    s.nbHeld = s.nbHeld || {};
    Object.entries(COPYABLE).forEach(([pid, dir], k) => { if (!POL[pid]) return; const d = (s.pol[pid] - POL[pid].start) * dir;
      if (d >= 0.15) { s.nbHeld[pid] = s.nbHeld[pid] ?? s.turn; } else { delete s.nbHeld[pid]; return; }
      if (s.nbCopy[pid] || s.turn - s.nbHeld[pid] < 8 || zR(s, 2020 + k) > 0.3) return;
      const n = NEIGHBORS.filter(x => x.union)[Math.floor(zR(s, 2030 + k) * NEIGHBORS.filter(x => x.union).length)]; if (!n) return;
      s.nbCopy[pid] = { turn: s.turn, by: (s.nb[n.id] && s.nb[n.id].name) || n.name }; if (s.wp && s.wp.meD) s.wp.meD.influence = (s.wp.meD.influence || 0) + 0.01;
      zEv(s, report, `${n.name} copie votre réforme`, `Il adopte à son tour « ${POL[pid].name.toLowerCase()} ». Votre modèle inspire, mais l’avantage qu’il vous donnait pour attirer les entreprises s’érode.`, true);
    });
  }
  function nbCopyParts(s) { return Object.entries(s.nbCopy || {}).slice(0, 4).map(([pid, c]) => [`${c.by} a copié : ${POL[pid].name.toLowerCase()}`, -0.012]); }

  // --------------------------------------------------------------------------- W1 · les nominations
  const NOM = [
    { id: 'bc', name: 'Gouverneur de la Banque centrale', short: 'Banque centrale', icon: 'finance', dur: 24, what: 'Supervise les banques et siège au conseil de la BCE. Indépendant, il rassure les marchés ; aux ordres, il les inquiète.' },
    { id: 'tresor', name: 'Directeur du Trésor', short: 'Trésor', icon: 'budget', dur: 16, what: 'Prévisions, collecte de l’impôt, relations avec les marchés.' },
    { id: 'energie', name: 'PDG de l’énergéticien public', short: 'Énergie', icon: 'energie', dur: 20, what: 'Centrales, réseau, chantiers nucléaires, prix de l’électricité.' },
    { id: 'rail', name: 'PDG de la compagnie ferroviaire', short: 'Rail', icon: 'mobilite', dur: 20, what: 'Trains du quotidien et grandes lignes, dialogue avec les cheminots.' },
    { id: 'media', name: 'Président de l’audiovisuel public', short: 'Audiovisuel', icon: 'tv', dur: 20, what: 'Radios et télévisions publiques. Un proche du pouvoir abîme la liberté de la presse.' },
    { id: 'police', name: 'Directeur général de la police', short: 'Police', icon: 'police', dur: 16, what: 'Maintien de l’ordre, enquêtes, déontologie : un bon directeur limite les bavures.' },
    { id: 'rens', name: 'Directeur du renseignement intérieur', short: 'Renseignement', icon: 'surveillance', dur: 16, what: 'Antiterrorisme, contre-espionnage, ingérences étrangères.' }
  ];
  const NOMM = Object.fromEntries(NOM.map(n => [n.id, n]));
  const NOM_KIND = { fidele: 'Un fidèle', techno: 'Un haut fonctionnaire reconnu', ouverture: 'Une personnalité d’ouverture', interim: 'Un intérimaire' };
  function nomInit(s) {
    if (s.nom) return; s.nom = { h: {}, open: null, log: [] };
    NOM.forEach((N, k) => { s.nom.h[N.id] = { name: zName(s, 2100 + 3 * k), kind: 'techno', comp: round(0.5 + 0.3 * zR(s, 2150 + k), 2), loyal: round(0.3 + 0.2 * zR(s, 2160 + k), 2), since: -8, until: 3 + Math.floor(zR(s, 2170 + k) * (N.dur - 3)), by: 'votre prédécesseur' }; });
  }
  function nomComp(s, id) { return s.nom && s.nom.h[id] ? s.nom.h[id].comp : 0.6; }
  function nomLoyal(s, id) { return s.nom && s.nom.h[id] ? s.nom.h[id].loyal : 0.4; }
  function nomCands(s, id) {
    const near = activeParties(s).filter(p => p.id !== s.partyId && !(s.coalition || []).includes(p.id)).sort((a, b) => similarity(b.ideo, pty(s, s.partyId).ideo) - similarity(a.ideo, pty(s, s.partyId).ideo))[0];
    const r = k => zR(s, 2200 + 7 * NOM.findIndex(n => n.id === id) + k);
    return [{ kind: 'fidele', name: zName(s, 2300 + s.turn), comp: round(0.35 + 0.25 * r(1), 2), loyal: round(0.85 + 0.1 * r(2), 2), party: s.partyId },
      { kind: 'techno', name: zName(s, 2310 + s.turn), comp: round(0.72 + 0.2 * r(3), 2), loyal: round(0.3 + 0.15 * r(4), 2) },
      { kind: 'ouverture', name: zName(s, 2320 + s.turn), comp: round(0.55 + 0.25 * r(5), 2), loyal: round(0.45 + 0.1 * r(6), 2), party: near ? near.id : null }];
  }
  function nomTurn(s, report) {
    nomInit(s); const S_ = s.nom;
    if (S_.open && s.turn >= S_.open.until) nomPick(s, -1);
    if (!S_.open) { const N = NOM.find(n => s.turn >= S_.h[n.id].until); if (N) { S_.open = { id: N.id, cands: nomCands(s, N.id), until: s.turn + 2, why: S_.h[N.id].fired ? 'limogé' : 'fin de mandat' };
      if (!s.forecast) log(s, 'info', `${N.name} : le mandat de ${S_.h[N.id].name} s’achève. À vous de nommer son successeur.`); } }
  }
  function nomPick(s, i) {
    nomInit(s); const S_ = s.nom, O = S_.open; if (!O) return { ok: false }; const N = NOMM[O.id];
    const c = i >= 0 ? O.cands[i] : { kind: 'interim', name: zName(s, 2400 + s.turn), comp: 0.62, loyal: 0.4 }; if (!c) return { ok: false };
    S_.h[O.id] = { ...c, since: s.turn, until: s.turn + N.dur, by: s.mode === 'opp' ? pty(s, s.partyId).short : 'vous' }; S_.open = null;
    let t = `${c.name} est nommé${c.kind === 'fidele' ? ', un proche du pouvoir' : c.kind === 'techno' ? ', un haut fonctionnaire respecté' : c.kind === 'ouverture' ? ', venu d’un autre bord' : ' par intérim'} : ${N.name.toLowerCase()}.`;
    if (c.kind === 'fidele' && ['bc', 'media', 'police', 'rens'].includes(O.id)) { s.ind.confiance = clamp(s.ind.confiance - 0.01, 0.01, 0.99); t += ' L’opposition dénonce une nomination de copinage.'; if (O.id === 'bc') s.ratePremiums.push({ value: 0.002, turns: 8 }); }
    if (c.kind === 'ouverture') { s.ind.cohesion = clamp(s.ind.cohesion + 0.005, 0.01, 0.99); s.loyalty = clamp((s.loyalty ?? 0.7) - 0.02, 0, 1); t += ' Votre parti grince, le pays apprécie le geste.'; }
    if (c.kind === 'techno' && O.id === 'bc') s.ratePremiums.push({ value: -0.001, turns: 8 });
    if (!s.forecast) { log(s, 'info', t); S_.log.unshift({ turn: s.turn, text: t }); S_.log = S_.log.slice(0, 10); }
    return { ok: true };
  }
  function nomFire(s, id) {
    nomInit(s); const H = s.nom.h[id], N = NOMM[id]; if (!H || s.nom.open) return { ok: false, error: 'Une nomination est déjà en cours.' }; if (s.capital < 4) return { ok: false, error: 'Capital politique insuffisant (4 requis).' };
    s.capital -= 4; H.until = s.turn; H.fired = true;
    if (H.loyal < 0.5) { s.ind.confiance = clamp(s.ind.confiance - 0.015, 0.01, 0.99); if (id === 'bc') s.ratePremiums.push({ value: 0.004, turns: 8 }); log(s, 'crise', `Vous limogez ${H.name} (${N.name.toLowerCase()}) : tollé dans la presse et chez les experts, qui y voient une mise au pas.`); }
    else log(s, 'info', `Vous remplacez ${H.name} (${N.name.toLowerCase()}).`);
    s.nom.open = { id, cands: nomCands(s, id), until: s.turn + 2, why: 'limogé' }; return { ok: true };
  }
  function nomIndParts(s, parts) {
    if (!s.nom) return; const c = id => nomComp(s, id) - 0.6, l = id => nomLoyal(s, id);
    const add = (k, lab, v) => { if (parts[k] && Math.abs(v) > 2e-4) parts[k].push(zPart(lab, v, 'nom')); };
    add('finance', 'Gouverneur de la Banque centrale', 0.04 * c('bc') - 0.02 * Math.max(0, l('bc') - 0.6));
    add('energie', 'PDG de l’énergéticien public', 0.03 * c('energie')); add('mobilite', 'PDG de la compagnie ferroviaire', 0.03 * c('rail'));
    add('securite', 'Directeur général de la police', 0.02 * c('police')); add('confiance', 'Indépendance des grandes nominations', -0.02 * (['bc', 'media', 'police', 'rens'].reduce((a, id) => a + l(id), 0) / 4 - 0.45));
  }
  function nomStats(s) { nomInit(s); return { list: NOM.map(N => ({ ...N, h: s.nom.h[N.id] })), open: s.nom.open ? { ...s.nom.open, N: NOMM[s.nom.open.id] } : null, log: s.nom.log }; }

  // --------------------------------------------------------------------------- X10 · médias publics et liberté de la presse
  const FREE0 = { france: 76, allemagne: 83, italie: 69, espagne: 75 };
  function medInit(s) { if (s.med) return; const f = FREE0[(CUR || COUNTRY.france).id] ?? 75; s.med = { budget: 0, reg: 0.35, press: 0, free: f, free0: f, h: [] }; }
  function medV(s, k) { return s.med ? s.med[k] : (k === 'reg' ? 0.35 : 0); }
  function medParts(s) {
    medInit(s); const M_ = s.med;
    return [['Pression du pouvoir sur les rédactions', -25 * M_.press], ['Président de l’audiovisuel public', -14 * (nomLoyal(s, 'media') - 0.45)], ['Régulation excessive des contenus', -12 * Math.max(0, M_.reg - 0.65)],
      ['Moyens de l’audiovisuel public', 6 * M_.budget], ['Indépendance du parquet', s.consti && s.consti.parquet ? 2 : 0]].filter(p => Math.abs(p[1]) > 0.1).map(([label, value]) => ({ label, value }));
  }
  function medTarget(s) { return clamp(s.med.free0 + zSum(medParts(s)), 20, 98); }
  function medSet(s, f, v) { medInit(s); if (f === 'budget') s.med.budget = clamp(+v, -0.3, 0.3); else if (f === 'reg' || f === 'press') s.med[f] = clamp(+v, 0, 1); else return { ok: false }; return { ok: true }; }
  function medMoney(s) { return s.med ? 4 * s.med.budget * zsc(s) : 0; }
  function medTurn(s, report) {
    medInit(s); const M_ = s.med, old = M_.free; M_.free = clamp(M_.free + (medTarget(s) - M_.free) * 0.15, 20, 98);
    if (s.turn % 4 === 1) { if (M_.free < 65 && s.rel) { s.rel.union = clamp(s.rel.union - 0.03, 0, 1); zEv(s, report, 'Bruxelles s’inquiète pour la presse', `Le rapport annuel sur l’État de droit vous donne ${Math.round(M_.free)} sur 100 pour la liberté de la presse. Vos partenaires européens s’en émeuvent.`, false); }
      if (M_.reg > 0.6 && s.wp) wpRel(s, 'usa', -0.01); }
    if (M_.press > 0.25 && zR(s, 2500) < 0.04 * M_.press * (M_.free / 70) * 4) { s.capital = Math.max(0, s.capital - 5); s.ind.confiance = clamp(s.ind.confiance - 0.03, 0.01, 0.99); M_.press = Math.max(0, M_.press - 0.3);
      zEv(s, report, 'Révélations : le pouvoir fait pression sur les rédactions', 'Des journalistes publient les SMS d’un conseiller exigeant le retrait d’une enquête. Scandale : vous devez relâcher la pression.', false, 'crise'); }
    if (s.turn % 2 === 0) { M_.h.push({ t: s.turn, v: Math.round(M_.free) }); if (M_.h.length > 40) M_.h.shift(); }
  }
  function medIndParts(s, parts) {
    if (!s.med) return; const M_ = s.med, d = M_.free - M_.free0, add = (k, l, v) => { if (parts[k] && Math.abs(v) > 2e-4) parts[k].push(zPart(l, v, 'medias')); };
    add('libertes', 'Liberté de la presse', 0.004 * d); add('confiance', 'Liberté de la presse', 0.002 * d); add('confiance', 'Pression sur les rédactions', -0.02 * M_.press);
    add('cohesion', 'Lutte contre la désinformation en ligne', 0.04 * (M_.reg - 0.35)); add('tech', 'Contraintes sur les plateformes', -0.025 * Math.max(0, M_.reg - 0.5)); add('education', 'Audiovisuel public (culture, information)', 0.02 * M_.budget);
  }
  function medMood(s, parts) {
    if (!s.med) return; const M_ = s.med, add = (g, l, v) => { if (parts[g] && Math.abs(v) > 1e-4) parts[g].push(zPart(l, v, 'medias')); };
    GROUPS.forEach(g => add(g.id, 'Couverture médiatique complaisante', 0.025 * M_.press));
    add('progressistes', 'Pressions sur la presse', -0.07 * M_.press); add('jeunes', 'Pressions sur la presse', -0.03 * M_.press);
    add('retraites', 'Audiovisuel public', 0.03 * M_.budget); add('entrepreneurs', 'Audiovisuel public', -0.02 * M_.budget);
    add('progressistes', 'Régulation des réseaux sociaux', 0.03 * (M_.reg - 0.35)); add('conservateurs', 'Régulation des réseaux sociaux (« censure »)', -0.025 * (M_.reg - 0.35)); add('jeunes', 'Régulation des réseaux sociaux', -0.02 * (M_.reg - 0.35));
  }
  function medStats(s) { medInit(s); return { ...s.med, target: medTarget(s), parts: medParts(s), money: medMoney(s), head: s.nom ? s.nom.h.media : null }; }

  // --------------------------------------------------------------------------- X1 · les contrats d'État à État
  const CTR = [
    { id: 'chasseurs', what: 'des avions de combat', fil: 'defense', ind: 'aeronautique', val: [8, 16], jobs: [6, 12], clients: ['inde', 'golfe', 'asie'], rivals: ['les États-Unis', 'la Suède', 'la Corée du Sud'] },
    { id: 'nucleaire', what: 'deux réacteurs nucléaires', fil: 'industrie', ind: 'industrie', val: [15, 30], jobs: [8, 15], clients: ['golfe', 'inde', 'asie', 'afrique'], rivals: ['la Corée du Sud', 'la Russie', 'la Chine'] },
    { id: 'tgv', what: 'une ligne à grande vitesse', fil: 'industrie', ind: 'industrie', val: [5, 12], jobs: [3, 6], clients: ['golfe', 'latam', 'asie'], rivals: ['la Chine', 'le Japon', 'l’Allemagne'] },
    { id: 'sousmarins', what: 'des sous-marins', fil: 'defense', ind: 'industrie', val: [10, 30], jobs: [5, 10], clients: ['inde', 'asie', 'latam'], rivals: ['l’Allemagne', 'les États-Unis', 'la Corée du Sud'] },
    { id: 'satellites', what: 'une constellation de satellites', fil: 'spatial', ind: 'aeronautique', val: [2, 5], jobs: [1, 3], clients: ['golfe', 'afrique', 'inde'], rivals: ['les États-Unis', 'la Chine'] },
    { id: 'ble', what: 'du blé et des semences sur cinq ans', fil: 'agriculture', ind: 'agriculture', val: [3, 6], jobs: [2, 4], clients: ['afrique', 'golfe', 'chine'], rivals: ['la Russie', 'l’Ukraine', 'les États-Unis'] },
    { id: 'hopitaux', what: 'des hôpitaux clés en main et des vaccins', fil: 'pharma', ind: 'medicaments', val: [2, 5], jobs: [1, 3], clients: ['afrique', 'latam', 'golfe'], rivals: ['la Chine', 'l’Inde', 'les États-Unis'] },
    { id: 'metro', what: 'un métro automatique', fil: 'industrie', ind: 'industrie', val: [3, 8], jobs: [2, 4], clients: ['inde', 'latam', 'afrique', 'golfe'], rivals: ['la Chine', 'le Japon', 'l’Espagne'] }
  ];
  const aRival = r => r.startsWith('les ') ? 'aux ' + r.slice(4) : r.startsWith('le ') ? 'au ' + r.slice(3) : 'à ' + r;
  const CTR_CL = { inde: 'l’Inde', golfe: 'les Émirats arabes unis', asie: 'le Japon', afrique: 'l’Égypte', latam: 'le Brésil', chine: 'la Chine' };
  const zCap = t => t.charAt(0).toUpperCase() + t.slice(1), zDe = t => t.startsWith('les ') ? 'des ' + t.slice(4) : t.startsWith('le ') ? 'du ' + t.slice(3) : 'de ' + t;
  const CTR_HR = { golfe: 1, chine: 1, russie: 1, afrique: 0.5 };
  const CTR_RIVAL_POW = { 'les États-Unis': 'usa', 'la Chine': 'chine', 'la Russie': 'russie' };
  function ctrInit(s) { if (!s.ctr) s.ctr = { offer: null, later: [], log: [], won: 0, lost: 0 }; }
  function ctrOdds(s, O) {
    O = O || (s.ctr && s.ctr.offer); if (!O) return null; const T = CTR.find(c => c.id === O.tpl), st = O.set, rel = s.wp ? wpRelOf(s, O.client) : 0.5;
    const parts = [['Relations avec le client', 0.5 * (rel - 0.5)], ['Qualité de votre industrie', 0.5 * ((s.ind[T.ind] ?? 0.5) - 0.5)], [`Face ${aRival(O.rival)}`, -0.08],
      ['Prix proposé', -0.7 * st.prix], ['Transfert de technologie', 0.25 * st.transfert], ['Production sur place', 0.2 * st.local], ['Conditions sur les droits humains', -0.25 * st.cond * O.hr],
      ['Visite du chef de l’État', st.visite ? 0.1 : 0], ['Renseignement économique', 0.1 * (rensCap(s) - 0.45)], ...(T.fil === 'defense' && s.levEff && s.levEff.armes != null ? [['Votre loi sur les exportations d’armes', 0.2 * (s.levEff.armes - 50) / 50]] : [])].filter(p => Math.abs(p[1]) > 0.002).map(([label, value]) => ({ label, value }));
    return { p: clamp(0.45 + zSum(parts), 0.03, 0.95), parts };
  }
  function ctrGains(s, O) { const k = (1 + O.set.prix) * O.val, loc = 1 - 0.5 * O.set.local; return { val: k, jobs: O.jobs * loc, state: 0.04 * k }; }
  function ctrGen(s, report) {
    ctrInit(s); const C = s.ctr; if (C.offer || s.turn < 2 || zR(s, 2600) > 0.2) return;
    // la loi sur les exportations d'armes décide de ce que vous pouvez vendre
    const arms = s.levEff && s.levEff.armes != null ? s.levEff.armes : 50, L = CTR.filter(c => c.fil !== 'defense' || arms >= 20), T = L[Math.floor(zR(s, 2601) * L.length)], cl = T.clients.filter(id => WPAM[id] && (!s.wp || wpRelOf(s, id) >= 0.3)); if (!cl.length) return;
    const client = cl[Math.floor(zR(s, 2602) * cl.length)], r = zR(s, 2603);
    C.offer = { tpl: T.id, what: T.what, fil: T.fil, client, clientName: CTR_CL[client] || WPAM[client].name, val: Math.round(T.val[0] + r * (T.val[1] - T.val[0])), jobs: Math.round(T.jobs[0] + r * (T.jobs[1] - T.jobs[0])), rival: T.rivals[Math.floor(zR(s, 2604) * T.rivals.length)], hr: CTR_HR[client] || 0, until: s.turn + 2, sent: false, set: { prix: 0, transfert: 0, local: 0, cond: 0, visite: 0 } };
    if (!s.forecast) log(s, 'info', `Appel d’offres : ${zCap(C.offer.clientName)} veut acheter ${T.what} (${C.offer.val} Md€). ${C.offer.rival[0].toUpperCase() + C.offer.rival.slice(1)} est sur les rangs.`);
  }
  function ctrSet(s, f, v) { ctrInit(s); const O = s.ctr.offer; if (!O || O.sent) return { ok: false }; if (f === 'prix') O.set.prix = clamp(+v, -0.3, 0.2); else if (['transfert', 'local', 'cond'].includes(f)) O.set[f] = clamp(+v, 0, 1); else if (f === 'visite') O.set.visite = +v ? 1 : 0; else return { ok: false }; return { ok: true }; }
  function ctrSend(s) {
    ctrInit(s); const O = s.ctr.offer; if (!O || O.sent) return { ok: false };
    if (O.set.visite) { if (s.capital < 3) return { ok: false, error: 'La visite d’État coûte 3 de capital politique.' }; s.capital -= 3; }
    O.sent = true; return { ok: true };
  }
  function ctrDrop(s) { ctrInit(s); if (!s.ctr.offer) return { ok: false }; log(s, 'info', `Vous ne répondez pas à l’appel d’offres ${zDe(s.ctr.offer.clientName)}.`); s.ctr.offer = null; return { ok: true }; }
  function ctrTurn(s, report) {
    ctrInit(s); const C = s.ctr, O = C.offer;
    C.later.filter(L => L.at === s.turn).forEach(L => { if (s.fil) s.fil.size[L.fil] = clamp((s.fil.size[L.fil] || 1) * (1 - 0.04 * L.k), 0.4, 12); tfxAdd(s, `${zCap(L.client)} produit désormais lui-même`, { fx: { exportations: -0.003 * L.k } }, 12);
      zEv(s, report, `${zCap(L.client)} n’a plus besoin de vous`, `Grâce à la technologie transférée il y a trois ans, il fabrique lui-même et concurrence votre industrie à l’export.`, false); });
    C.later = C.later.filter(L => L.at > s.turn);
    if (O && O.sent) {
      const P = ctrOdds(s, O), win = zR(s, 2610) < P.p, G = ctrGains(s, O), T = CTR.find(c => c.id === O.tpl); C.offer = null;
      if (win) { C.won++;
        if (s.fil) s.fil.size[O.fil] = clamp((s.fil.size[O.fil] || 1) * (1 + 0.02 * G.val / 10 * (1 - 0.5 * O.set.local)), 0.4, 12);
        tfxAdd(s, `Contrat : ${O.what} pour ${O.clientName}`, { fx: { exportations: 0.004 * G.val / 10, [T.ind]: 0.006 * G.val / 10, emploi: 0.002 * G.jobs / 5 }, money: -G.state }, 12);
        if (s.wp) { wpRel(s, O.client, 0.05); const rp = CTR_RIVAL_POW[O.rival]; if (rp) wpTrust(s, rp, -0.03); }
        if (O.set.transfert > 0.2) C.later.push({ at: s.turn + 12, fil: O.fil, k: O.set.transfert, client: O.clientName });
        const rg = REGIONS[Math.floor(zR(s, 2611) * REGIONS.length)];
        let t = `Vous remportez le contrat : ${O.what} pour ${O.clientName}, ${Math.round(G.val)} Md€. Environ ${Math.round(G.jobs * 1000).toLocaleString('fr-FR')} emplois pendant des années, notamment en ${rg ? rg.name : 'région'}.`;
        if (O.hr && O.set.cond < 0.5) { s.moodTemp.progressistes = (s.moodTemp.progressistes || 0) - 0.02 * O.hr; s.moodTemp.ecologistes = (s.moodTemp.ecologistes || 0) - 0.01 * O.hr; if (s.rel) s.rel.union = clamp(s.rel.union - 0.01, 0, 1); t += ' Les ONG dénoncent un contrat signé sans un mot sur les droits humains.'; }
        else if (O.hr) { s.moodTemp.progressistes = (s.moodTemp.progressistes || 0) + 0.01; t += ' Les conditions sur les droits humains sont saluées.'; }
        zEv(s, report, 'Contrat remporté', t, true);
      } else { C.lost++; zEv(s, report, 'Contrat perdu', `${zCap(O.clientName)} choisit ${O.rival} pour ${O.what}.${O.set.prix > 0.05 ? ' Votre offre était trop chère.' : O.set.cond * O.hr > 0.5 ? ' Vos conditions sur les droits humains ont pesé.' : ''}`, false); }
      C.log.unshift({ turn: s.turn, text: `${O.what} · ${O.clientName} : ${win ? 'gagné' : 'perdu face ' + aRival(O.rival)}`, win }); C.log = C.log.slice(0, 8);
    } else if (O && s.turn >= O.until) { log(s, 'info', `Sans offre de votre part, ${O.clientName} achète ${O.what} ${aRival(O.rival)}.`); C.offer = null; }
    ctrGen(s, report);
  }
  function ctrStats(s) { ctrInit(s); const O = s.ctr.offer; return { ...s.ctr, offer: O ? { ...O, faceA: 'face ' + aRival(O.rival), odds: ctrOdds(s, O), gains: ctrGains(s, O), rel: s.wp ? wpRelOf(s, O.client) : 0.5 } : null }; }

  // --------------------------------------------------------------------------- X2 · l'ONU
  const UN_W = { usa: 1, union: 27, ru: 1, russie: 1, chine: 1, inde: 1, golfe: 12, afrique: 54, latam: 33, asie: 2 };
  const UN_NAME = { usa: 'États-Unis', union: 'vos partenaires européens', ru: 'Royaume-Uni', russie: 'Russie', chine: 'Chine', inde: 'Inde', golfe: 'Golfe', afrique: 'Afrique', latam: 'Amérique latine', asie: 'Japon et Corée' };
  const UNR = [
    { id: 'ukraine', cs: true, name: 'Exiger le retrait des troupes russes d’Ukraine', text: 'Un projet de résolution condamne l’agression et exige un retrait immédiat.', pos: { usa: 1, union: 1, ru: 1, asie: 1, russie: -1, chine: 0, inde: 0, golfe: 0, afrique: 0, latam: 0 }, grp: { conservateurs: 0.01, progressistes: 0.01 } },
    { id: 'cessez', cs: true, name: 'Un cessez-le-feu humanitaire au Proche-Orient', text: 'Arrêt des combats, accès de l’aide humanitaire, libération des otages.', pos: { usa: -1, union: 0, ru: 0, asie: 0, russie: 1, chine: 1, inde: 0, golfe: 1, afrique: 1, latam: 1 }, grp: { progressistes: 0.02, jeunes: 0.015, conservateurs: -0.01 } },
    { id: 'ecocide', name: 'Reconnaître l’écocide comme crime international', text: 'Les destructions massives de l’environnement jugées comme des crimes.', pos: { usa: -1, union: 1, ru: 0, asie: 0, russie: -1, chine: -1, inde: -1, golfe: -1, afrique: 1, latam: 1 }, grp: { ecologistes: 0.02, entrepreneurs: -0.01, ruraux: -0.005 } },
    { id: 'xinjiang', name: 'Condamner la répression au Xinjiang', text: 'Une résolution sur les camps d’internement et le travail forcé.', pos: { usa: 1, union: 1, ru: 1, asie: 1, russie: -1, chine: -1, inde: 0, golfe: -1, afrique: -1, latam: 0 }, grp: { progressistes: 0.015, conservateurs: 0.005 } },
    { id: 'cs_reforme', name: 'Élargir le Conseil de sécurité', text: 'Des sièges permanents pour l’Inde, le Brésil et l’Afrique.', pos: { usa: 0, union: 0, ru: 1, asie: 0, russie: 0, chine: -1, inde: 1, golfe: 0, afrique: 1, latam: 1 }, grp: {} },
    { id: 'armes_auto', name: 'Interdire les armes autonomes', text: 'Pas de robots tueurs sans contrôle humain.', pos: { usa: -1, union: 1, ru: -1, asie: 0, russie: -1, chine: 0, inde: -1, golfe: 0, afrique: 1, latam: 1 }, grp: { progressistes: 0.015, ecologistes: 0.01 } },
    { id: 'milliardaires', name: 'Un impôt mondial sur les milliardaires', text: '2 % par an sur les plus grandes fortunes de la planète.', pos: { usa: -1, union: 0, ru: -1, asie: 0, russie: 0, chine: 0, inde: 0, golfe: -1, afrique: 1, latam: 1 }, grp: { ouvriers: 0.015, precaires: 0.015, entrepreneurs: -0.02 } },
    { id: 'nucleaire_mil', cs: true, name: 'Sanctionner un programme nucléaire militaire', text: 'Embargo et gel des avoirs contre un régime qui enrichit de l’uranium.', pos: { usa: 1, union: 1, ru: 1, asie: 1, russie: -1, chine: -1, inde: 0, golfe: 1, afrique: 0, latam: 0 }, grp: { conservateurs: 0.01 } },
    { id: 'migrations', name: 'Un pacte mondial pour des migrations sûres', text: 'Coopération pour des voies légales et le retour des déboutés.', pos: { usa: -1, union: 0, ru: 0, asie: 0, russie: 0, chine: 0, inde: 1, golfe: 0, afrique: 1, latam: 1 }, grp: { progressistes: 0.015, conservateurs: -0.02, ruraux: -0.005 } }
  ];
  function unInit(s) { if (!s.un) s.un = { open: null, next: 3, done: [], log: [], line: [] }; }
  const unVeto = s => (CUR || COUNTRY.france).id === 'france';
  function unTurn(s, report) {
    unInit(s); const U = s.un;
    if (U.open && s.turn >= U.open.until) unVote(s, U.open.v || 'abst', true);
    if (!U.open && s.turn >= U.next) { const left = UNR.filter(r => !U.done.includes(r.id)); if (!left.length) U.done = [];
      const pool = left.length ? left : UNR, R = pool[Math.floor(zR(s, 2700) * pool.length)]; U.open = { id: R.id, until: s.turn + 1, v: null }; U.next = s.turn + 3 + Math.floor(zR(s, 2701) * 2); }
  }
  // la position de chacun, et ce que votre vote ferait
  function unPreview(s, v) {
    unInit(s); const O = s.un.open; if (!O) return null; const R = UNR.find(r => r.id === O.id), x = v === 'pour' ? 1 : v === 'contre' || v === 'veto' ? -1 : 0, me = (CUR || COUNTRY.france).id;
    const rel = Object.entries(R.pos).filter(([a]) => a !== 'union').map(([a, p]) => ({ a, name: UN_NAME[a], d: (v === 'veto' ? 2 : 1) * 0.025 * x * p })).filter(r => Math.abs(r.d) > 0.001);
    let yes = 0, no = 0; Object.entries(R.pos).forEach(([a, p]) => { if (a === 'union') { const u = UN_W.union - 1; if (p > 0) yes += u; else if (p < 0) no += u; } else { if (p > 0) yes += UN_W[a]; else if (p < 0) no += UN_W[a]; } });
    if (x > 0) yes += 1; else if (x < 0) no += 1;
    const p5veto = R.cs && ['usa', 'chine', 'russie', 'ru'].some(a => R.pos[a] < 0);
    const passes = v === 'veto' ? false : R.cs ? (!p5veto && yes > no) : yes > no;
    return { R, rel, union: x * R.pos.union * 0.03 - (R.pos.union === 1 && x < 0 ? 0.03 : 0), yes, no, passes, p5veto, grp: Object.fromEntries(Object.entries(R.grp).map(([g, w]) => [g, w * x])) };
  }
  function unVote(s, v, auto) {
    unInit(s); const U = s.un, O = U.open; if (!O) return { ok: false }; if (v === 'veto' && !(UNR.find(r => r.id === O.id).cs && unVeto(s))) return { ok: false, error: 'Pas de droit de veto ici.' };
    const P = unPreview(s, v); U.open = null; U.done.push(O.id);
    P.rel.forEach(r => { if (s.wp && WPAM[r.a]) wpRel(s, r.a, r.d); });
    if (s.rel) s.rel.union = clamp(s.rel.union + P.union, 0, 1);
    Object.entries(P.grp).forEach(([g, w]) => { s.moodTemp[g] = (s.moodTemp[g] || 0) + w; });
    if (s.wp && s.wp.meD) s.wp.meD.influence = (s.wp.meD.influence || 0) + (v === 'veto' ? 0.008 : (v === 'pour') === P.passes ? 0.004 : -0.002);
    const lab = { pour: 'pour', contre: 'contre', abst: 'abstention', veto: 'veto' }[v];
    const t = `ONU, « ${P.R.name} » : vous votez ${lab}${auto ? ' (faute de consigne)' : ''}. La résolution est ${P.passes ? 'adoptée' : P.p5veto || v === 'veto' ? 'bloquée par un veto' : 'rejetée'} (${P.yes} pour, ${P.no} contre).`;
    if (!s.forecast) { log(s, 'info', t); U.log.unshift({ turn: s.turn, text: t }); U.log = U.log.slice(0, 8); }
    return { ok: true };
  }
  function unSet(s, v) { unInit(s); if (!s.un.open) return { ok: false }; s.un.open.v = v; return { ok: true }; }
  function unStats(s) { unInit(s); const O = s.un.open; return { open: O ? { ...O, R: UNR.find(r => r.id === O.id), prev: ['pour', 'abst', 'contre', 'veto'].map(v => ({ v, P: unPreview(s, v) })) } : null, veto: unVeto(s), log: s.un.log, next: s.un.next }; }

  // --------------------------------------------------------------------------- X5 · le renseignement
  function rensInit(s) { if (!s.rens) s.rens = { budget: 0, bEff: 0, tech: 0.3, ctrl: 0.5, note: null, opT: -1, last: null, log: [] }; }
  function rensCap(s) { if (!s.rens) return 0.45; const R_ = s.rens; return clamp(0.35 + 0.35 * (POL.surveillance ? pe(s, 'surveillance') : 0) + 0.2 * R_.bEff + 0.2 * R_.tech - 0.08 * R_.ctrl + 0.25 * (nomComp(s, 'rens') - 0.6), 0.1, 0.95); }
  function rensSet(s, f, v) { rensInit(s); if (f === 'budget') s.rens.budget = clamp(+v, 0, 1.5); else if (f === 'tech' || f === 'ctrl') s.rens[f] = clamp(+v, 0, 1); else return { ok: false }; return { ok: true }; }
  function rensMoney(s) { return s.rens ? s.rens.budget * zsc(s) : 0; }
  function rensExpo(s, base) { const R_ = s.rens; return clamp((base + 0.15 * R_.tech) * (1 - 0.6 * R_.ctrl) * (0.4 + medV(s, 'free') / 100) * (s.consti && s.consti.parquet ? 1.2 : 1), 0, 0.6); }
  const RENS_OPS = {
    reseau: { name: 'Démanteler un réseau terroriste', cost: 2, expo: 0.02 },
    contre: { name: 'Contre-espionnage', cost: 1, expo: 0.02 },
    surv: { name: 'Surveiller les mouvements radicaux', cost: 1, expo: 0.08 }
  };
  function rensOp(s, id) {
    rensInit(s); const R_ = s.rens, O = RENS_OPS[id]; if (!O) return { ok: false }; if (R_.opT === s.turn) return { ok: false, error: 'Une opération par trimestre.' }; if (s.capital < O.cost) return { ok: false, error: `Capital politique insuffisant (${O.cost} requis).` };
    s.capital -= O.cost; R_.opT = s.turn; const cap = rensCap(s), ok = zR(s, 2800) < cap; let t;
    const mod = (rid, v, label) => (s.riskMod = s.riskMod || []).push({ id: rid, v, until: s.turn + 8, label });
    if (id === 'reseau') { if (ok) { mod('attentat', -0.2, 'Réseau démantelé par le renseignement'); t = 'Coup de filet antiterroriste : une cellule est démantelée, des armes saisies. Un projet d’attentat est déjoué.'; } else t = 'L’opération antiterroriste ne donne rien : les suspects s’étaient évanouis.'; }
    if (id === 'contre') { mod('cyber', -0.1, 'Contre-espionnage'); const I = s.ing && s.ing.cur; if (I && !I.det && zR(s, 2801) < 0.4 + 0.5 * cap) { I.det = true; t = `Le contre-espionnage met au jour une opération d’ingérence ${WPAM[I.who] ? ingDe(I.who) : 'd’une puissance étrangère'}.`; } else t = 'Le contre-espionnage renforce la protection des administrations. Rien d’anormal détecté.'; }
    if (id === 'surv') { mod('emeutes', -0.15, 'Surveillance des groupes radicaux'); t = 'Les services surveillent les groupes radicaux : les risques de violences reculent.'; }
    if (zR(s, 2802) < rensExpo(s, O.expo)) { s.capital = Math.max(0, s.capital - 4); s.ind.libertes = clamp(s.ind.libertes - 0.03, 0.01, 0.99); s.ind.confiance = clamp(s.ind.confiance - 0.02, 0.01, 0.99); s.moodTemp.progressistes = (s.moodTemp.progressistes || 0) - 0.04; polarInit(s); s.polar.v = clamp(s.polar.v + 0.03, 0.05, 0.95);
      t += ` Mais la presse révèle l’opération : ${id === 'surv' ? 'des militants syndicaux et écologistes étaient écoutés' : 'des écoutes sans contrôle d’un juge'}. Scandale.`; log(s, 'crise', t); }
    else log(s, ok || id !== 'reseau' ? 'bonus' : 'info', t);
    R_.last = { turn: s.turn, id, text: t }; R_.log.unshift({ turn: s.turn, text: t }); R_.log = R_.log.slice(0, 8); return { ok: true };
  }
  // la note du trimestre : la menace principale, avec une fiabilité qui dépend des moyens
  function rensTurn(s) {
    rensInit(s); const R_ = s.rens; R_.bEff += (R_.budget - R_.bEff) * 0.15; const cap = rensCap(s);
    const th = [];
    risksAll(s).filter(r => ['attentat', 'cyber', 'emeutes'].includes(r.id)).forEach(r => th.push({ kind: r.id, w: r.risk, text: r.id === 'attentat' ? 'Des individus radicalisés préparent peut-être une action violente.' : r.id === 'cyber' ? 'Des groupes de pirates sondent les hôpitaux et les réseaux électriques.' : 'Des appels à l’émeute circulent dans plusieurs quartiers.' }));
    if (s.ing && s.ing.cur && !s.ing.cur.det) th.push({ kind: 'ing', w: 0.5, text: 'Des comptes coordonnés depuis l’étranger amplifient certains débats.' });
    movementStats(s).filter(m => !m.strike && m.tension > 0.45).forEach(m => th.push({ kind: 'mvt', w: m.tension * 0.7, text: `${m.name} : la base se radicalise, une grève dure se prépare.` }));
    th.sort((a, b) => b.w - a.w); const real = th[0], fake = zR(s, 2810) > 0.5 + 0.5 * cap;
    R_.note = real ? (fake ? { kind: 'faux', text: 'Une piste jugée sérieuse : un groupuscule préparerait des sabotages.', rel: cap, fake: true } : { kind: real.kind, text: real.text, rel: cap, w: real.w }) : null;
    if (R_.note && R_.note.kind === 'ing' && zR(s, 2811) < 0.3 * cap && s.ing.cur) s.ing.cur.det = true;
  }
  function rensIndParts(s, parts) {
    if (!s.rens) return; const R_ = s.rens, c = rensCap(s) - 0.45, add = (k, l, v) => { if (parts[k] && Math.abs(v) > 2e-4) parts[k].push(zPart(l, v, 'rens')); };
    add('securite', 'Capacités du renseignement', 0.04 * c); add('libertes', 'Techniques de renseignement intrusives', -0.05 * (R_.tech - 0.3)); add('libertes', 'Contrôle parlementaire des services', 0.02 * (R_.ctrl - 0.5));
  }
  function rensMood(s, parts) {
    if (!s.rens) return; const d = s.rens.tech - 0.3, add = (g, l, v) => { if (parts[g] && Math.abs(v) > 1e-4) parts[g].push(zPart(l, v, 'rens')); };
    add('progressistes', 'Surveillance de masse', -0.05 * d); add('jeunes', 'Surveillance de masse', -0.02 * d); add('conservateurs', 'Renseignement renforcé', 0.03 * d);
  }
  function rensStats(s) { rensInit(s); return { ...s.rens, cap: rensCap(s), ops: RENS_OPS, opDone: s.rens.opT === s.turn, money: rensMoney(s), expo: Object.fromEntries(Object.keys(RENS_OPS).map(k => [k, rensExpo(s, RENS_OPS[k].expo)])), head: s.nom ? s.nom.h.rens : null }; }

  // --------------------------------------------------------------------------- X6 · les ingérences étrangères
  const ING_LA = { russie: 'la Russie', chine: 'la Chine' }, ingLa = id => ING_LA[id] || WPAM[id].name, ingDe = id => { const x = ingLa(id); return x.startsWith('la ') ? 'de ' + x : x.startsWith('le ') ? 'du ' + x.slice(3) : 'de ' + x; };
  const ING_KIND = { reseaux: 'Des milliers de faux comptes amplifient les sujets qui divisent', parti: 'Un parti reçoit des financements et un soutien médiatique venus de l’étranger', fuite: 'Des messages internes de votre gouvernement, piratés, sont publiés', colere: 'Des comptes coordonnés attisent une colère sociale' };
  function ingInit(s) { if (!s.ing) s.ing = { cur: null, deter: 0, log: [], cd: 0 }; }
  function ingLive(s) { return s.ing && s.ing.cur && !s.ing.cur.ended ? s.ing.cur : null; }
  function ingK(s) { return clamp(1.3 - 0.6 * medV(s, 'reg') - 0.4 * medV(s, 'budget'), 0.4, 1.5) * (s.ing && s.ing.cur && s.ing.cur.half ? 0.5 : 1); }
  function ingTarget(s) { const gov = govPosition(s); return activeParties(s).filter(p => p.id !== s.partyId && !(s.coalition || []).includes(p.id)).sort((a, b) => (b.ideo.social - gov.social) ** 2 + (b.ideo.econ - gov.econ) ** 2 - (a.ideo.social - gov.social) ** 2 - (a.ideo.econ - gov.econ) ** 2)[0]; }
  function ingTurn(s, report) {
    ingInit(s); const G = s.ing; G.deter *= 0.97; const I = G.cur;
    if (!I && s.turn >= G.cd && s.turn >= 3) {
      const soon = s.electionTurn - s.turn <= 4 ? 0.06 : 0, hostile = s.wp ? Math.max(0, 0.4 - wpRelOf(s, 'russie')) * 0.1 : 0.02;
      const p = clamp(0.015 + soon + 0.05 * (polarV(s) - 0.42) + 0.04 * (0.35 - medV(s, 'reg')) + hostile - 0.04 * G.deter, 0.005, 0.2);
      if (zR(s, 2900) < p) { const who = zR(s, 2901) < 0.65 ? 'russie' : 'chine', ks = Object.keys(ING_KIND), kind = ks[Math.floor(zR(s, 2902) * ks.length)], T = ingTarget(s);
        const mv = movementStats(s).sort((a, b) => b.tension - a.tension)[0];
        G.cur = { who, kind, since: s.turn, det: false, dmg: 0, party: T ? T.id : null, mov: mv ? mv.id : null, dur: 6 + Math.floor(zR(s, 2903) * 5) };
        if (kind === 'fuite') { s.capital = Math.max(0, s.capital - 3); s.ind.confiance = clamp(s.ind.confiance - 0.01, 0.01, 0.99); zEv(s, report, 'Fuite massive de courriels', 'Des milliers de messages internes de votre équipe, piratés, inondent les réseaux sociaux. D’où viennent-ils ? Personne ne le sait encore.', false, 'crise'); }
      }
      return;
    }
    if (!I) return;
    I.dmg++; const k = ingK(s);
    if (I.kind === 'parti' && I.party) { GROUPS.filter(g => similarity(g.ideo, pty(s, I.party).ideo) > 0.2).forEach(g => { s.moodTemp[g.id] = (s.moodTemp[g.id] || 0) - 0.003 * k; }); if (s.mode === 'opp' && s.opp) s.opp.mom[I.party] = (s.opp.mom[I.party] || 0) + 0.01 * k; }
    if (I.kind !== 'parti') s.ind.confiance = clamp(s.ind.confiance - 0.003 * k, 0.01, 0.99);
    if (!I.det && zR(s, 2910) < 0.05 + 0.3 * rensCap(s) + 0.1 * medV(s, 'reg')) { I.det = true; if (!s.forecast) log(s, 'crise', `Vos services détectent une opération d’ingérence ${ingDe(I.who)} : ${ING_KIND[I.kind].toLowerCase()}.`); }
    if (I.dmg >= I.dur) { G.cur = null; G.cd = s.turn + 6;
      if (!I.det && zR(s, 2911) < 0.5) zEv(s, report, 'Une ingérence révélée après coup', `Une enquête de presse établit que ${ingLa(I.who)} a mené pendant des mois une campagne contre vous. Vos services n’avaient rien vu.`, false);
      else if (I.resp === 'discret' && zR(s, 2912) < 0.3 + 0.004 * medV(s, 'free')) { s.ind.confiance = clamp(s.ind.confiance - 0.03, 0.01, 0.99); zEv(s, report, '« Le gouvernement savait »', `La presse révèle que vous aviez détecté l’ingérence ${ingDe(I.who)} sans rien dire.`, false, 'crise'); }
    }
  }
  function ingRespond(s, r) {
    ingInit(s); const I = s.ing.cur; if (!I || !I.det || I.resp) return { ok: false }; const W = WPAM[I.who], late = I.dmg > 5;
    if (r === 'sanctions' && (!s.rel || s.rel.union < 0.4)) return { ok: false, error: 'Vos partenaires européens ne vous suivront pas : relations trop froides.' };
    I.resp = r;
    if (r === 'denoncer') { I.ended = true; s.ing.cur = null; s.ing.cd = s.turn + 6; wpRel(s, I.who, -0.03); s.ing.deter += 0.1; polarInit(s); s.polar.v = clamp(s.polar.v - 0.02, 0.05, 0.95); s.ind.confiance = clamp(s.ind.confiance + (late ? -0.005 : 0.01), 0.01, 0.99);
      log(s, 'info', `Vous dénoncez publiquement l’ingérence ${ingDe(I.who)}, preuves à l’appui.${late ? ' On vous reproche d’avoir tardé.' : ' L’opinion fait bloc.'}`); }
    if (r === 'expulser') { s.ing.cur = null; s.ing.cd = s.turn + 8; wpRel(s, I.who, -0.08); s.ing.deter += 0.3; s.moodTemp.conservateurs = (s.moodTemp.conservateurs || 0) + 0.01; (s.riskMod = s.riskMod || []).push({ id: 'cyber', v: 0.1, until: s.turn + 6, label: `Représailles ${ingDe(I.who)}` });
      log(s, 'info', `Vous expulsez des diplomates ${ingDe(I.who)}. ${W.short} promet des représailles : vos réseaux informatiques sont en alerte.`); }
    if (r === 'sanctions') { s.ing.cur = null; s.ing.cd = s.turn + 10; wpRel(s, I.who, -0.1); s.ing.deter += 0.5; s.rel.union = clamp(s.rel.union + 0.02, 0, 1); const m = wpM(s, I.who); m.sanc = clamp((m.sanc || 0) + 0.2, 0, 1);
      log(s, 'info', `Avec vos partenaires européens, vous sanctionnez les responsables de l’opération ${ingDe(I.who)}.`); }
    if (r === 'discret') { I.half = true; I.dur = Math.min(I.dur, I.dmg + 4); log(s, 'info', `Vous choisissez la discrétion : les services neutralisent ce qu’ils peuvent, sans incident diplomatique.`); }
    s.ing.log.unshift({ turn: s.turn, text: `${W.name} · ${ING_KIND[I.kind].toLowerCase()} · réponse : ${{ denoncer: 'dénonciation publique', expulser: 'expulsion de diplomates', sanctions: 'sanctions européennes', discret: 'discrétion' }[r]}` }); s.ing.log = s.ing.log.slice(0, 8);
    return { ok: true };
  }
  function ingStats(s) { ingInit(s); const I = s.ing.cur; return { cur: I && I.det ? { ...I, W: WPAM[I.who], de: ingDe(I.who), la: ingLa(I.who), text: ING_KIND[I.kind], party: I.party ? pty(s, I.party).name : null } : null, hidden: !!(I && !I.det), deter: s.ing.deter, log: s.ing.log, k: ingK(s), unionOk: !!(s.rel && s.rel.union >= 0.4) }; }

  // --------------------------------------------------------------------------- X9 · le maintien de l'ordre
  function ordInit(s) { if (!s.ordre) s.ordre = { doct: 0.5, moyens: 0, form: 0, bav: null, log: [] }; }
  function ordV(s, k) { return s.ordre ? s.ordre[k] : (k === 'doct' ? 0.5 : 0); }
  function ordSet(s, f, v) { ordInit(s); if (!['doct', 'moyens', 'form'].includes(f)) return { ok: false }; s.ordre[f] = clamp(+v, 0, 1); return { ok: true }; }
  function ordMoney(s) { return s.ordre ? (0.8 * s.ordre.moyens + 0.5 * s.ordre.form) * zsc(s) : 0; }
  // fermeté : les grèves s'essoufflent plus vite… sauf bavure
  function ordHold(s) { return 0.2 * (ordV(s, 'doct') - 0.5) + 0.06 * ordV(s, 'moyens'); }
  function ordBavP(s) { const n = Object.keys(s.strikes || {}).length; return (0.025 + 0.18 * Math.max(0, ordV(s, 'doct') - 0.3)) * (1 - 0.6 * ordV(s, 'form')) * (1 - 0.6 * (nomComp(s, 'police') - 0.6)) * (n ? 1 : 0.35); }
  function ordTurn(s, report) {
    ordInit(s); const O = s.ordre;
    if (O.bav && O.bav.open && s.turn > O.bav.turn) ordBav(s, 'enquete', true);
    if (!(O.bav && O.bav.open) && zR(s, 3000) < ordBavP(s)) {
      O.bav = { turn: s.turn, open: true }; tfxAdd(s, 'Bavure policière', { fx: { libertes: -0.015, confiance: -0.015 }, grp: { jeunes: -0.03, progressistes: -0.03 } }, 6);
      polarInit(s); s.polar.v = clamp(s.polar.v + 0.04, 0.05, 0.95); Object.values(s.strikes || {}).forEach(st => { st.int = clamp(st.int + 0.2, 0.3, 1.5); });
      (s.riskMod = s.riskMod || []).push({ id: 'emeutes', v: 0.15, until: s.turn + 6, label: 'Colère après une bavure policière' });
      zEv(s, report, 'Bavure lors d’une manifestation', 'Une vidéo montre un manifestant grièvement blessé par un projectile de la police. Elle fait le tour des réseaux sociaux. Que faites-vous ?', false, 'crise');
    }
  }
  function ordBav(s, r, auto) {
    ordInit(s); const B = s.ordre.bav; if (!B || !B.open) return { ok: false }; B.open = false; B.resp = r;
    if (r === 'enquete') { s.moodTemp.jeunes = (s.moodTemp.jeunes || 0) + 0.02; s.moodTemp.progressistes = (s.moodTemp.progressistes || 0) + 0.02; s.moodTemp.conservateurs = (s.moodTemp.conservateurs || 0) - 0.015; s.ind.securite = clamp(s.ind.securite - 0.005, 0.01, 0.99);
      log(s, 'info', `${auto ? 'Faute de consigne, l’inspection est saisie' : 'Vous saisissez l’inspection et suspendez les policiers en cause'} : les syndicats policiers grondent, la colère retombe un peu.`); }
    else { s.moodTemp.conservateurs = (s.moodTemp.conservateurs || 0) + 0.02; s.moodTemp.retraites = (s.moodTemp.retraites || 0) + 0.01; s.moodTemp.jeunes = (s.moodTemp.jeunes || 0) - 0.02; polarInit(s); s.polar.v = clamp(s.polar.v + 0.03, 0.05, 0.95);
      log(s, 'info', 'Vous défendez les forces de l’ordre : « elles ont fait face à des violences inacceptables ». Votre camp applaudit, l’autre s’indigne.'); }
    s.ordre.log.unshift({ turn: s.turn, text: `Bavure · ${r === 'enquete' ? 'enquête et suspension' : 'soutien aux policiers'}` }); s.ordre.log = s.ordre.log.slice(0, 6); return { ok: true };
  }
  function ordIndParts(s, parts) {
    if (!s.ordre) return; const O = s.ordre, add = (k, l, v) => { if (parts[k] && Math.abs(v) > 2e-4) parts[k].push(zPart(l, v, 'ordre')); };
    add('securite', 'Effectifs de maintien de l’ordre', 0.03 * O.moyens); add('securite', 'Doctrine de fermeté', 0.02 * (O.doct - 0.5)); add('libertes', 'Fermeté face aux manifestants', -0.04 * Math.max(0, O.doct - 0.5)); add('libertes', 'Formation et caméras-piétons', 0.01 * O.form);
  }
  function ordMood(s, parts) {
    if (!s.ordre) return; const O = s.ordre, d = O.doct - 0.5, add = (g, l, v) => { if (parts[g] && Math.abs(v) > 1e-4) parts[g].push(zPart(l, v, 'ordre')); };
    add('conservateurs', 'Maintien de l’ordre', 0.04 * d); add('retraites', 'Maintien de l’ordre', 0.02 * d); add('jeunes', 'Maintien de l’ordre', -0.04 * d); add('progressistes', 'Maintien de l’ordre', -0.05 * d); add('fonctionnaires', 'Renforts pour les forces de l’ordre', 0.01 * O.moyens);
  }
  function ordStats(s) { ordInit(s); return { ...s.ordre, bavP: ordBavP(s), hold: ordHold(s), money: ordMoney(s), strikes: Object.keys(s.strikes || {}).length, head: s.nom ? s.nom.h.police : null }; }

  // --------------------------------------------------------------------------- X11 · réviser la Constitution
  const CONSTI = {
    term: { name: 'Durée du mandat (dès la prochaine élection)', opts: [[16, '4 ans'], [20, '5 ans'], [24, '6 ans']], pop: v => v === 16 ? 0.15 : v === 24 ? -0.35 : 0, lean: (P, v) => (v - 16) / 8 * 0.2 * (P.big ? 1 : -1) },
    prop: { name: 'Part de proportionnelle aux législatives', opts: [[0, 'aucune'], [25, '25 %'], [50, '50 %'], [100, 'intégrale']], pop: v => 0.3 * v / 100, lean: (P, v) => (P.big ? -0.9 : 0.9) * v / 100 },
    ric: { name: 'Référendum d’initiative citoyenne', opts: [[0, 'non'], [1, 'oui']], pop: v => 0.45 * v, lean: (P, v) => v * (Math.abs(P.pos) >= 2 ? 0.8 : -0.6) },
    urg: { name: 'Limiter le passage en force des lois', opts: [[0, 'non'], [1, 'oui']], pop: v => 0.3 * v, lean: (P, v) => v * (P.gov ? -1 : 0.6) },
    parquet: { name: 'Indépendance du parquet', opts: [[0, 'non'], [1, 'oui']], pop: v => 0.2 * v, lean: (P, v) => v * (P.ideo.social < 0 ? 0.5 : -0.2) },
    regle: { name: 'Règle d’or budgétaire (déficit structurel limité)', opts: [[0, 'non'], [1, 'oui']], pop: v => 0.1 * v, lean: (P, v) => v * (P.ideo.econ > 0 ? 0.7 : -0.7) }
  };
  function constiInit(s) { if (s.consti && s.lev) { if (s.consti.ric) { s.lev.ric = 1; s.consti.ric = 0; } if (s.consti.regle) { s.lev.regle_or = 1; s.consti.regle = 0; } } if (!s.consti) s.consti = { term: TERM, ric: 0, urg: 0, parquet: 0, regle: 0, draft: {}, used: -99, ricOpen: null, ricNext: 0, log: [] }; }
  const CONSTI_LEV = { prop: 'proportionnelle', ric: 'ric', regle: 'regle_or' };
  function constiCur(s, k) { constiInit(s); return CONSTI_LEV[k] ? (s.lev ? s.lev[CONSTI_LEV[k]] : 0) : s.consti[k]; }
  function constiDraft(s, k, v) { constiInit(s); if (!CONSTI[k]) return { ok: false }; v = +v; if (v === constiCur(s, k)) delete s.consti.draft[k]; else s.consti.draft[k] = v; return { ok: true }; }
  function constiItems(s) { constiInit(s); return Object.entries(s.consti.draft).map(([k, v]) => ({ k, v, C: CONSTI[k], from: constiCur(s, k) })); }
  function constiPop(s) { const it = constiItems(s); return it.length ? it.reduce((a, x) => a + x.C.pop(x.v) - x.C.pop(x.from), 0) / it.length : 0; }
  // majorité requise : trois cinquièmes, sauf en Allemagne (deux tiers du Bundestag et du Bundesrat)
  function constiMaj() { return (CUR || COUNTRY.france).id === 'allemagne' ? { k: 2 / 3, name: 'deux tiers' } : { k: 0.6, name: 'trois cinquièmes' }; }
  function constiCongress(s) {
    const it = constiItems(s); let yes = 0, sd = 0; const pol = polarV(s);
    const rows = factions(s).map(f => { const P0 = pty(s, f.id), P = { ...P0, big: f.seats > SEATS * 0.22, pos: (PARTY[f.id] || {}).pos || 0, gov: f.role !== 'opposition' };
      const lean = it.reduce((a, x) => a + x.C.lean(P, x.v) - x.C.lean(P, x.from), 0), base = f.role === 'gouvernement' ? 2 : f.role === 'coalition' ? 0.8 : -0.6;
      const p = sigmoid(base + 2 * lean - 2.5 * Math.max(0, pol - 0.42)); yes += f.seats * p; sd += f.seats * p * (1 - p) * 18; return { id: f.id, name: f.name, color: f.color, seats: f.seats, p }; });
    const need = Math.ceil(SEATS * constiMaj().k); return { rows, yes, need, p: it.length ? normCdf((yes - need) / Math.sqrt(Math.max(1, sd))) : 0 };
  }
  function constiRefOdds(s) { return constiItems(s).length ? clamp(sigmoid(1.2 * constiPop(s) * 3 + 5 * ((s.poll ?? 0.45) - 0.45) - 2 * Math.max(0, polarV(s) - 0.42)), 0.05, 0.95) : 0; }
  function constiReady(s) { constiInit(s); return s.consti.used !== s.termStart; }
  function constiApply(s) { constiItems(s).forEach(x => { const l = CONSTI_LEV[x.k]; if (l) { s.lev[l] = x.v; if (s.levEff) s.levEff[l] = x.v; } else s.consti[x.k] = x.v; }); }
  function constiSubmit(s, how) {
    constiInit(s); const it = constiItems(s); if (!it.length) return { ok: false, error: 'Votre projet de révision est vide.' }; if (!constiReady(s)) return { ok: false, error: 'Une révision par mandat.' };
    const cost = how === 'referendum' ? 8 : 5; if (s.capital < cost) return { ok: false, error: `Capital politique insuffisant (${cost} requis).` };
    s.capital -= cost; s.consti.used = s.termStart; const names = it.map(x => `${x.C.name.toLowerCase()} : ${x.C.opts.find(o => o[0] === x.v)[1]}`).join(' ; ');
    let ok, t;
    if (how === 'referendum') { const p = constiRefOdds(s); ok = zR(s, 3100) < p;
      if (ok) { constiApply(s); s.capital += 4; t = `Le peuple approuve la révision de la Constitution (${names}).`; }
      else { s.ind.confiance = clamp(s.ind.confiance - 0.02, 0.01, 0.99); polarInit(s); s.polar.v = clamp(s.polar.v + 0.04, 0.05, 0.95); s.capital = Math.max(0, s.capital - 6); t = `Le référendum constitutionnel est rejeté : un désaveu personnel plus qu’un vote sur le texte.`; } }
    else { const C = constiCongress(s); ok = zR(s, 3101) < C.p; if (ok) { constiApply(s); t = `Le Parlement adopte la révision de la Constitution à la majorité des ${constiMaj().name} (${names}).`; } else t = `Le Parlement rejette la révision : ${Math.round(C.yes)} voix, il en fallait ${C.need}.`; }
    log(s, ok ? 'bonus' : 'crise', t); s.consti.log.unshift({ turn: s.turn, text: t, ok }); s.consti.log = s.consti.log.slice(0, 6); s.consti.draft = {}; return { ok: true, passed: ok };
  }
  // le référendum d'initiative citoyenne : une demande populaire s'impose à l'agenda
  function ricTurn(s, report) {
    constiInit(s); const C = s.consti;
    if (C.ricOpen && s.turn >= C.ricOpen.until) ricResolve(s);
    if (!s.lev.ric || C.ricOpen || s.turn < C.ricNext || zR(s, 3200) > 0.25) return;
    const pollNow = poll(s).value; let best = null;
    POLICIES.forEach((p, n) => { if (zR(s, 3210 + n) > 0.4) return; [-0.1, 0.1].forEach(d => { const to = clamp(Math.round((s.pol[p.id] + d) * 10) / 10, 0, 1); if (Math.abs(to - s.pol[p.id]) < 0.05) return; const g = grpImpact(s, p.id, to), m2 = { ...s.mood }; Object.entries(g).forEach(([k, v]) => { m2[k] = clamp(m2[k] + v, -1, 1); }); const gain = poll(s, m2).value - pollNow; if (!best || gain > best.gain) best = { pid: p.id, to, gain }; }); });
    if (best && best.gain > 0.001) { C.ricOpen = { ...best, from: s.pol[best.pid], until: s.turn + 2, stance: 0 }; C.ricNext = s.turn + 8; zEv(s, report, 'Référendum d’initiative citoyenne', `Un million de signatures : les citoyens exigent un vote sur « ${POL[best.pid].name} » (${fmtPol(best.pid, s.pol[best.pid])} → ${fmtPol(best.pid, best.to)}). Le scrutin aura lieu dans six mois.`, true); }
  }
  function ricOdds(s) { const O = s.consti && s.consti.ricOpen; if (!O) return 0; return clamp(0.5 + 25 * O.gain + 0.12 * O.stance, 0.05, 0.95); }
  function ricStance(s, v) { constiInit(s); const O = s.consti.ricOpen; if (!O) return { ok: false }; v = Math.sign(+v); if (v && s.capital < 2) return { ok: false, error: 'Capital politique insuffisant (2 requis).' }; if (v && !O.stance) s.capital -= 2; O.stance = v; return { ok: true }; }
  function ricResolve(s) {
    const O = s.consti.ricOpen; s.consti.ricOpen = null; const yes = zR(s, 3220) < ricOdds(s);
    if (yes) s.pol[O.pid] = O.to;
    if (O.stance && (O.stance > 0) !== yes) { s.capital = Math.max(0, s.capital - 3); s.ind.confiance = clamp(s.ind.confiance - 0.01, 0.01, 0.99); }
    const t = `Référendum d’initiative citoyenne sur « ${POL[O.pid].name} » : ${yes ? 'le oui l’emporte, la mesure s’applique' : 'le non l’emporte'}.${O.stance ? ((O.stance > 0) === yes ? ' Vous aviez fait le bon choix.' : ' Vous aviez fait campagne pour l’autre camp : désaveu.') : ''}`;
    log(s, yes ? 'bonus' : 'info', t); s.consti.log.unshift({ turn: s.turn, text: t, ok: yes }); s.consti.log = s.consti.log.slice(0, 6);
  }
  function constiIndParts(s, parts) {
    if (!s.consti) return; const C = s.consti, add = (k, l, v) => { if (parts[k] && Math.abs(v) > 2e-4) parts[k].push(zPart(l, v, 'const')); };
    if (C.urg) { add('confiance', 'Passage en force limité', 0.015); add('libertes', 'Passage en force limité', 0.01); }
    if (C.parquet) { add('confiance', 'Parquet indépendant', 0.02); add('libertes', 'Parquet indépendant', 0.015); }
  }
  function termLen(s) { return (s.consti && s.consti.term) || TERM; }
  function forceCost(s) { return FORCE_COST * (s.consti && s.consti.urg ? 2 : 1); }
  function constiStats(s) { constiInit(s); return { cur: Object.fromEntries(Object.keys(CONSTI).map(k => [k, constiCur(s, k)])), defs: CONSTI, draft: s.consti.draft, items: constiItems(s), pop: constiPop(s), congress: constiCongress(s), maj: constiMaj().name, ref: constiRefOdds(s), ready: constiReady(s), ricOpen: s.consti.ricOpen ? { ...s.consti.ricOpen, odds: ricOdds(s), name: POL[s.consti.ricOpen.pid].name } : null, log: s.consti.log, forceCost: forceCost(s) }; }

  // --------------------------------------------------------------------------- branchements
  function zTurn(s, report) {
    noirTurn(s); polarTurn(s, report); nbReactTurn(s, report); nomTurn(s, report); medTurn(s, report); ctrTurn(s, report); unTurn(s, report); rensTurn(s); ingTurn(s, report); ordTurn(s, report); ricTurn(s, report);
  }
  // plusieurs effets d'un même dossier sur une même cible n'en font qu'un, au nom du dossier
  function zMerge(parts) { Object.keys(parts).forEach(k => { const arr = parts[k], seen = {}; for (let i = arr.length - 1; i >= 0; i--) { const p = arr[i]; if (p.kind !== 'dos' || !ZIDS.includes(p.id)) continue; if (seen[p.id]) { seen[p.id].value += p.value; seen[p.id].label = DOSSIERS[p.id].name; arr.splice(i, 1); } else seen[p.id] = p; } }); }
  const ZIDS = ['noir', 'polar', 'nom', 'medias', 'rens', 'ordre', 'const'];
  function zIndParts(s, parts) { noirIndParts(s, parts); polarIndParts(s, parts); nomIndParts(s, parts); medIndParts(s, parts); rensIndParts(s, parts); ordIndParts(s, parts); constiIndParts(s, parts); zMerge(parts); }
  function zMood(s, parts) { noirMood(s, parts); polarMood(s, parts); medMood(s, parts); rensMood(s, parts); ordMood(s, parts); zMerge(parts); }
  function zMoneyLines(s, add) {
    if (s.noir) { const m = noirMoney(s); add('_noir', 'Économie souterraine : recettes perdues ou retrouvées', m.lost); add('_ctrl', 'Contrôles fiscaux : redressements', m.rec); add('_ctrl_cost', 'Contrôleurs et statuts simplifiés', -m.cost); }
    add('_medias', 'Audiovisuel public (variation)', -medMoney(s)); add('_rens', 'Renseignement (moyens supplémentaires)', -rensMoney(s)); add('_ordre', 'Maintien de l’ordre : effectifs et formation', -ordMoney(s));
  }
  function zRiskParts(s, id) {
    const out = [];
    if (id === 'attentat') out.push(['Capacités du renseignement', -0.25 * (rensCap(s) - 0.45)]);
    if (id === 'cyber') out.push(['Contre-espionnage et cybersécurité', -0.15 * (rensCap(s) - 0.45)]);
    if (id === 'emeutes') { out.push(['Polarisation de la société', 0.5 * (polarV(s) - 0.42)]); out.push(['Effectifs de maintien de l’ordre', -0.06 * ordV(s, 'moyens')]); out.push(['Tensions entre police et population', 0.1 * Math.max(0, ordV(s, 'doct') - 0.6) * (1 - ordV(s, 'form'))]); }
    if (id === 'scandale') { out.push(['Presse libre et curieuse', ((s.med ? s.med.free : 75) - 75) / 250]); if (s.consti && s.consti.parquet) out.push(['Parquet indépendant', 0.05]); }
    if (id === 'blackout') out.push(['PDG de l’énergéticien public', -0.1 * (nomComp(s, 'energie') - 0.6)]);
    if (id === 'fuite_capitaux') out.push(['Indépendance de la Banque centrale', 0.1 * (nomLoyal(s, 'bc') - 0.5)]);
    return out.filter(p => Math.abs(p[1]) > 0.002);
  }
  // l'ordinateur au gouvernement (mode opposition) règle ces dossiers à sa façon
  function aiZ(s) {
    const St = s.aig ? s.aig.style : 'gestionnaire';
    if (s.nom && s.nom.open) nomPick(s, St === 'depensier' ? 0 : St === 'reformateur' ? 2 : 1);
    if (s.ctr && s.ctr.offer && !s.ctr.offer.sent) { const O = s.ctr.offer; O.set.prix = -0.05; O.set.transfert = 0.3; O.set.local = 0.2; ctrSend(s); }
    if (s.un && s.un.open) { const P = unPreview(s, 'pour'); unSet(s, P && P.R.pos.union > 0 ? 'pour' : 'abst'); }
    if (s.ing && s.ing.cur && s.ing.cur.det && !s.ing.cur.resp) ingRespond(s, 'denoncer');
    if (s.ordre && s.ordre.bav && s.ordre.bav.open) ordBav(s, St === 'gestionnaire' ? 'soutien' : 'enquete');
  }

  // les dossiers du gouvernement : chacun a ses liens structurels avec les chiffres et les groupes (pour la toile des causes)
  const DOSSIERS = {
    fi: { name: 'Fiscalité internationale', cat: 'fiscalite', desc: 'Bénéfices déclarés ailleurs, taxe sur le numérique, impôt minimum.', links: [['ind:entreprises', -0.004], ['ind:competitivite', -0.003], ['grp:entrepreneurs', -0.01], ['grp:progressistes', 0.008]] },
    pat: { name: 'Patrimoine et héritage', cat: 'fiscalite', desc: 'Concentration du patrimoine, jeunes propriétaires, héritages.', links: [['ind:egalite', 0.01], ['ind:mobilite', 0.008], ['ind:logement', 0.006], ['grp:jeunes', 0.01], ['grp:retraites', -0.006]] },
    eg: { name: 'Prix des courses', cat: 'economie', desc: 'Négociations annuelles entre distributeurs, industriels et agriculteurs.', links: [['ind:agriculture', 0.01], ['ind:pouvoir_achat', -0.008], ['ind:entreprises', 0.004], ['grp:ruraux', 0.01], ['grp:precaires', -0.008], ['grp:familles', -0.006]] },
    tal: { name: 'Talents', cat: 'economie', desc: 'Chercheurs, médecins et ingénieurs qui arrivent ou partent.', links: [['ind:innovation', 0.01], ['ind:sante', 0.01], ['ind:tech', 0.01], ['ind:competitivite', 0.005]] },
    noir: { name: 'Fraude et travail au noir', cat: 'fiscalite', desc: 'L’économie souterraine, les contrôles, les statuts simplifiés.', links: [['ind:entreprises', -0.004], ['ind:confiance', -0.004], ['ind:egalite', -0.003], ['grp:classeMoyenne', -0.006], ['grp:entrepreneurs', -0.004], ['grp:precaires', -0.004]] },
    polar: { name: 'Polarisation', cat: 'institutions', desc: 'Un pays qui se fracture : compromis impossibles, radicalisation, colères.', links: [['ind:confiance', -0.006], ['ind:cohesion', -0.008], ['grp:progressistes', -0.004], ['grp:conservateurs', -0.004]] },
    nom: { name: 'Nominations', cat: 'institutions', desc: 'Banque centrale, Trésor, entreprises publiques, audiovisuel, police, renseignement.', links: [['ind:finance', 0.004], ['ind:energie', 0.003], ['ind:mobilite', 0.003], ['ind:securite', 0.002], ['ind:confiance', 0.003]] },
    medias: { name: 'Médias et presse', cat: 'institutions', desc: 'Audiovisuel public, régulation des plateformes, liberté de la presse.', links: [['ind:libertes', 0.006], ['ind:confiance', 0.004], ['ind:cohesion', 0.003], ['ind:tech', -0.002], ['grp:progressistes', 0.004], ['grp:retraites', 0.003]] },
    const: { name: 'Constitution', cat: 'institutions', desc: 'Durée du mandat, proportionnelle, référendum d’initiative citoyenne, passage en force, parquet, règle d’or.', links: [['ind:confiance', 0.006], ['ind:libertes', 0.005], ['ind:finance', 0.002]] },
    contrats: { name: 'Grands contrats', cat: 'economie', desc: 'Avions, réacteurs, trains, sous-marins vendus à l’étranger, d’État à État.', links: [['ind:exportations', 0.006], ['ind:industrie', 0.005], ['ind:emploi', 0.003], ['grp:progressistes', -0.003]] },
    onu: { name: 'Votes à l’ONU', cat: 'securite', desc: 'Résolutions de l’Assemblée générale et du Conseil de sécurité.', links: [['grp:progressistes', 0.004], ['grp:conservateurs', 0.003]] },
    rens: { name: 'Renseignement', cat: 'securite', desc: 'Notes des services, opérations, ingérences étrangères.', links: [['ind:securite', 0.006], ['ind:libertes', -0.004], ['grp:progressistes', -0.003], ['grp:conservateurs', 0.003]] },
    ordre: { name: 'Maintien de l’ordre', cat: 'securite', desc: 'Doctrine face aux manifestations, effectifs, formation, bavures.', links: [['ind:securite', 0.005], ['ind:libertes', -0.004], ['grp:jeunes', -0.004], ['grp:conservateurs', 0.004]] },
    mer: { name: 'La mer', cat: 'securite', desc: 'Pêche, marine, éolien en mer, grands fonds, routes maritimes.', links: [['ind:environnement', 0.008], ['ind:exportations', -0.006], ['ind:agriculture', 0.004], ['grp:ruraux', 0.006], ['grp:ecologistes', 0.006]] }
  };
  function dosMoney(s, id) {
    if (id === 'fi' && s.fi) { const m = fiMoney(s), fin = finances(s), isL = fin.lines.revenue.find(x => x.id === 'impot_societes'); return m.us - m.anti + 0.25 * (fiDst(s) - s.fi.dst0) * s.gdp / GDP0 + (isL ? isL.value * (1 - 1 / fiFactor(s)) : 0); }
    if (id === 'pat' && s.pat) return -patMoney(s);
    if (id === 'tal' && s.tal) return -talMoney(s);
    if (id === 'mer' && s.mer) return -merMoney(s);
    if (id === 'noir' && s.noir) return noirMoney(s).net;
    if (id === 'medias') return -medMoney(s);
    if (id === 'rens') return -rensMoney(s);
    if (id === 'ordre') return -ordMoney(s);
    return 0;
  }
  // =========================================================================== H4 · fiscalité internationale
  // taux réellement payés par les grands groupes dans les juridictions accommodantes
  const HAVENS = [{ name: 'Irlande', r: 0.15 }, { name: 'Suisse (canton de Zoug)', r: 0.118 }, { name: 'Luxembourg', r: 0.17 }, { name: 'Bermudes', r: 0 }];
  const FI0 = { france: { dst: 3 }, allemagne: { dst: 0 }, italie: { dst: 3 }, espagne: { dst: 3 } };
  function fiInit(s) {
    if (s.fi) return; const d = LEV.taxe_numerique ? LEV.taxe_numerique.start : 3;
    s.fi = { dst0: d, anti: 0, us: 0 }; s.fi.sh0 = fiShare(s);
  }
  function fiRate(s) { return polVal('impot_societes', s.pol.impot_societes) / 100; }
  // part des bénéfices déclarés ailleurs : l'écart avec les paradis (que l'impôt minimum de 15 % réduit) et avec les voisins
  function fiShare(s) {
    const F = s.fi, hav = F.us ? 0.15 : 0.12, gap = Math.max(0, fiRate(s) - hav), nb = Math.max(0, taxGap(s));
    return clamp((0.55 * gap + 0.6 * nb) * (1 - 0.5 * F.anti), 0, 0.4);
  }
  // facteur appliqué à la recette de l'impôt sur les sociétés, 1 au début de la partie
  function fiFactor(s) { if (!s.fi) return 1; return (1 - fiShare(s)) / (1 - s.fi.sh0); }
  function fiMoney(s) {
    if (!s.fi) return { dst: 0, us: 0, anti: 0 }; const sc = s.gdp / GDP0;
    return { dst: 0.25 * fiDst(s) * sc, us: s.fi.us ? 1.6 * sc : 0, anti: 0.5 * s.fi.anti * sc };
  }
  // Washington juge vos taxes sur ses géants du numérique : leur hausse compte dans l'escalade
  function fiDst(s) { return s.levEff && s.levEff.taxe_numerique != null ? s.levEff.taxe_numerique : 3; }
  function fiIrritation(s) { if (!s.fi) return 0; return Math.max(0, fiDst(s) - s.fi.dst0) / 6 + 0.45 * s.fi.us; }
  function fiTurn(s) { fiInit(s); if (s.wp && s.wp.a && s.wp.a.usa) s.wp.a.usa.m.dst = fiIrritation(s); }
  function fiSet(s, f, v) {
    fiInit(s); if (f === 'anti') s.fi.anti = clamp(+v, 0, 1); else if (f === 'us') s.fi.us = +v ? 1 : 0; else return { ok: false };
    if (s.wp && s.wp.a && s.wp.a.usa) s.wp.a.usa.m.dst = fiIrritation(s);
    return { ok: true };
  }
  function fiStats(s) {
    fiInit(s); const sh = fiShare(s), fin = finances(s), isL = fin.lines.revenue.find(x => x.id === 'impot_societes'), is = isL ? isL.value : 0;
    const nbs = NEIGHBORS.map(n => ({ name: (s.nb && s.nb[n.id] && s.nb[n.id].name) || n.name, r: s.nb ? s.nb[n.id].tax : n.tax }));
    const usa = s.wp && s.wp.a && s.wp.a.usa ? s.wp.a.usa : null;
    return { rate: fiRate(s), share: sh, share0: s.fi.sh0, is, lost: is * sh / (1 - sh), nbs, havens: HAVENS.map(h => ({ ...h, r: s.fi.us && h.r < 0.15 ? 0.15 : h.r })), dst: fiDst(s), dst0: s.fi.dst0, anti: s.fi.anti, us: s.fi.us, money: fiMoney(s), irr: fiIrritation(s), usTrust: usa ? usa.trust : null, usEsc: usa ? usa.esc : null };
  }

  // =========================================================================== H5 · patrimoine et héritage
  const PAT0 = { france: { abat: 100, top: 0.47, own: 0.58, ownY: 0.34, gap: 5.5 }, allemagne: { abat: 400, top: 0.56, own: 0.47, ownY: 0.18, gap: 6 }, italie: { abat: 1000, top: 0.48, own: 0.72, ownY: 0.42, gap: 4.5 }, espagne: { abat: 400, top: 0.5, own: 0.75, ownY: 0.36, gap: 4 } };
  function patInit(s) {
    if (s.pat) return; const P = PAT0[(CUR || COUNTRY.france).id] || PAT0.france;
    const a0 = LEV.abattement ? LEV.abattement.start : P.abat;
    s.pat = { abat0: a0, top: P.top, top0: P.top, own: P.own, ownY: P.ownY, ownY0: P.ownY, gap0: P.gap, eff0: 0, h: [] }; s.pat.eff0 = patEff(s);
  }
  const patExempt = a => a / (a + 300); // part des héritages sous l'abattement
  function patEff(s) { const mx = (s.levEff && s.levEff.successions != null ? s.levEff.successions : 45) / 100; return mx * 0.14 * (1 - patExempt(patAbat(s))); }
  function patAbat(s) { return s.levEff && s.levEff.abattement != null ? s.levEff.abattement : s.pat.abat0; }
  function patDon(s) { return s.levEff && s.levEff.donation_jeunes != null ? s.levEff.donation_jeunes : 0; }
  function patFlow(s) { return 0.12 * s.gdp * (1 + 0.004 * s.turn); } // héritages et donations par an : ils montent avec le vieillissement
  function patTargets(s) {
    const P = s.pat, hp = s.macro && s.macro.hp ? housingReal(s) / 100 : 1, lv = id => s.levEff && s.levEff[id] != null ? s.levEff[id] - LEV[id].start : 0;
    const parts = [
      { label: 'Prix de l’immobilier', top: 0.06 * (hp - 1), y: -0.3 * (hp - 1) },
      { label: 'Impôt sur les successions', top: -0.9 * (patEff(s) - P.eff0), y: 0 },
      { label: 'Abattement sur les héritages', top: 0.03 * (patExempt(patAbat(s)) - patExempt(P.abat0)), y: 0.02 * (patExempt(patAbat(s)) - patExempt(P.abat0)) },
      { label: 'Donations exonérées pour un premier achat', top: 0.004 * patDon(s) / 100, y: 0.06 * patDon(s) / 200 },
      { label: 'Impôt sur la fortune', top: -0.05 * pe(s, 'impot_fortune'), y: 0 },
      { label: 'Taxation des revenus du capital', top: -0.0015 * lv('capital'), y: 0 },
      { label: 'Logement social', top: 0, y: 0.06 * pe(s, 'logement_social') },
      { label: 'Croissance des salaires', top: 0, y: 0.6 * (((s.macro && s.macro.wIdx) || 1) / ((s.macro && s.macro.cpi) || 1) - 1) }
    ].filter(p => Math.abs(p.top) > 1e-4 || Math.abs(p.y) > 1e-4);
    return { parts, top: clamp(P.top0 + parts.reduce((a, p) => a + p.top, 0), 0.3, 0.75), ownY: clamp(P.ownY0 + parts.reduce((a, p) => a + p.y, 0), 0.08, 0.7) };
  }
  function patTurn(s) {
    patInit(s); const P = s.pat, T = patTargets(s);
    P.top += (T.top - P.top) * 0.08; P.ownY += (T.ownY - P.ownY) * 0.12;
    P.h.push({ t: s.turn, top: Math.round(P.top * 1000) / 1000, y: Math.round(P.ownY * 1000) / 1000 }); if (P.h.length > 40) P.h.shift();
  }
  function patGap(s) { const P = s.pat, hp = s.macro && s.macro.hp ? housingReal(s) / 100 : 1; return P.gap0 * (1 + 0.8 * (hp - 1)) * (P.ownY0 / P.ownY) * (1 + 1.5 * (P.top - P.top0)); }
  // abattement plus élevé, donations exonérées : la recette des successions baisse
  function patMoney(s) { if (!s.pat) return 0; const P = s.pat, fl = patFlow(s), mx = (s.levEff && s.levEff.successions != null ? s.levEff.successions : 45) / 100; return fl * mx * 0.14 * ((patExempt(patAbat(s)) - patExempt(P.abat0)) + 0.25 * patDon(s) / 200); }
  function patIndParts(s, parts) { if (!s.pat) return; const P = s.pat, d = P.top - P.top0, y = P.ownY - P.ownY0; if (Math.abs(d) > 0.002) { parts.egalite.push({ kind: 'dos', id: 'pat', label: 'Concentration du patrimoine', value: -0.6 * d }); if (parts.mobilite) parts.mobilite.push({ kind: 'dos', id: 'pat', label: 'Concentration du patrimoine', value: -0.4 * d }); } if (Math.abs(y) > 0.005 && parts.logement) parts.logement.push({ kind: 'dos', id: 'pat', label: 'Jeunes propriétaires', value: 0.2 * y }); }
  function patMood(s, parts) {
    if (!s.pat) return; const P = s.pat, y = P.ownY - P.ownY0;
    if (Math.abs(y) > 0.005 && parts.jeunes) parts.jeunes.push({ kind: 'dos', id: 'pat', label: 'Accès à la propriété', value: 0.5 * y });
  }
  // une seule mesure de la concentration des patrimoines : celle du dossier
  function patFig(s) { patInit(s); const T = patTargets(s); return { value: s.pat.top * 100, base: s.pat.top0 * 100, target: T.top * 100, targetLabel: 'tend vers', parts: T.parts.filter(p => Math.abs(p.top) > 5e-4).map(p => ({ label: p.label, value: p.top * 100 })) }; }
  function patStats(s) {
    patInit(s); const P = s.pat, T = patTargets(s), fl = patFlow(s);
    return { ...P, abat: patAbat(s), don: patDon(s), flow: fl, taxed: fl * patEff(s), eff: patEff(s), money: patMoney(s), gap: patGap(s), parts: T.parts, tTop: T.top, tY: T.ownY, succ: s.levEff && s.levEff.successions != null ? s.levEff.successions : 45, wealth: 5.5 * s.gdp * (s.macro && s.macro.hp ? housingReal(s) / 100 : 1) };
  }

  // =========================================================================== H6 · négociations commerciales annuelles (distributeurs, industriels, agriculteurs)
  function egInit(s) { if (!s.eg) s.eg = { open: false, set: { plancher: 0.3, marges: 0.2, promo: 0.3 }, last: null, h: [] }; }
  function egCalc(s, set) {
    const X = set || s.eg.set, oil = ((s.oil ?? 75) / 75 - 1);
    const farm = 5 * X.plancher + 1.5 * X.marges + 1 * X.promo - 2.2 - 1.5 * oil;            // revenu agricole, % sur un an
    const food = 2.2 * X.plancher - 2 * X.marges + 0.8 * X.promo + 0.4 + 2 * oil;             // prix en rayon, % sur un an
    const pme = 2 * X.marges + 1.2 * X.promo - 1.8 * X.plancher + 0.3;                        // marges des industriels de l'agroalimentaire
    const dist = -3 * X.marges - 1.8 * X.promo - 0.6 * X.plancher + 1.5;                      // marges de la grande distribution
    const sat = { agri: clamp(0.5 + farm / 6, 0, 1), indus: clamp(0.5 + pme / 4, 0, 1), dist: clamp(0.5 + dist / 4, 0, 1), conso: clamp(0.5 - (food - 1.5) / 5, 0, 1) };
    const risk = { agri: clamp((0.42 - sat.agri) * 2.5, 0, 1), dist: clamp((0.35 - sat.dist) * 3, 0, 1) };
    return { farm, food: food + (risk.dist > 0.5 ? 1 : 0), pme, dist, sat, risk };
  }
  function egSet(s, f, v) { egInit(s); if (!(f in s.eg.set)) return { ok: false }; s.eg.set[f] = clamp(+v, 0, 1); return { ok: true }; }
  function egTurn(s, report) {
    egInit(s); const E = s.eg;
    if (E.open && E.open < s.turn) {
      const R = egCalc(s); E.open = false; E.last = { ...R, set: { ...E.set }, turn: s.turn, until: s.turn + 4 }; E.h.push({ t: s.turn, farm: Math.round(R.farm * 10) / 10, food: Math.round(R.food * 10) / 10 });
      if (FILM.agrofood && s.fil) s.fil.size.agrofood = clamp(s.fil.size.agrofood * (1 + 0.003 * R.pme), 0.4, 12);
      if (!s.forecast) { const t = `Revenu agricole ${R.farm >= 0 ? '+' : '−'}${Math.abs(R.farm).toFixed(1).replace('.', ',')} %, prix des courses ${R.food >= 0 ? '+' : '−'}${Math.abs(R.food).toFixed(1).replace('.', ',')} % sur l’année.${R.risk.agri > 0.4 ? ' Les agriculteurs s’estiment floués : la colère gronde.' : ''}${R.risk.dist > 0.5 ? ' Les distributeurs répercutent sur les étiquettes.' : ''}`; log(s, R.risk.agri > 0.4 ? 'crise' : 'info', 'Négociations commerciales closes. ' + t); (report.events = report.events || []).push({ kind: 'world', title: 'Négociations commerciales closes', text: t, cost: 0 }); }
    }
    // chaque année, au premier trimestre : industriels et distributeurs doivent signer avant le 1er mars
    if (s.turn % 4 === 0 && s.turn > 0 && !E.open && (!E.last || E.last.turn < s.turn)) E.open = s.turn;
  }
  // l'accord de l'année pèse pendant douze mois sur l'agriculture, le pouvoir d'achat et l'humeur
  function egLive(s) { const L = s.eg && s.eg.last; return L && L.until > s.turn ? L : null; }
  function egIndParts(s, parts) { const L = egLive(s); if (!L) return; [['agriculture', 0.004 * L.farm], ['pouvoir_achat', -0.0025 * L.food], ['entreprises', 0.0015 * L.pme]].forEach(([k, v]) => { if (Math.abs(v) > 1e-4 && parts[k]) parts[k].push({ kind: 'dos', id: 'eg', label: 'Négociations commerciales de l’année', value: v }); }); }
  function egMood(s, parts) { const L = egLive(s); if (!L) return; [['ruraux', 0.008 * L.farm], ['precaires', -0.006 * L.food], ['familles', -0.004 * L.food], ['retraites', -0.002 * L.food]].forEach(([k, v]) => { if (Math.abs(v) > 1e-4 && parts[k]) parts[k].push({ kind: 'dos', id: 'eg', label: 'Prix des courses négociés', value: v }); }); }
  function egInfl(s) { const L = s.eg && s.eg.last; return L && L.until > s.turn ? 0.15 * (L.food - 0.4) / 100 : 0; }
  function egAngry(s) { const L = s.eg && s.eg.last; return L && L.until > s.turn ? L.risk.agri : 0; }
  function egStats(s) { egInit(s); return { open: s.eg.open, set: s.eg.set, R: egCalc(s), last: s.eg.last, h: s.eg.h, due: s.eg.open ? s.eg.open : null }; }

  // =========================================================================== H8 · talents : chercheurs, médecins, ingénieurs
  const TAL = [
    { id: 'chercheurs', name: 'Chercheurs', stock: 310, base: 0.012, ind: 'innovation', w: 0.15, word: 'labos' },
    { id: 'medecins', name: 'Médecins', stock: 230, base: 0.006, ind: 'sante', w: 0.18, word: 'hôpitaux' },
    { id: 'ingenieurs', name: 'Ingénieurs et informaticiens', stock: 1100, base: 0.01, ind: 'tech', w: 0.12, word: 'entreprises' }
  ];
  const TALM = Object.fromEntries(TAL.map(t => [t.id, t]));
  function talInit(s) {
    if (s.tal) return; const k = clamp((s.gdp0 || GDP0) / GDP0, 0.4, 2.5);
    s.tal = { st: Object.fromEntries(TAL.map(t => [t.id, t.stock * k])), st0: Object.fromEntries(TAL.map(t => [t.id, t.stock * k])), prog: 0, med: 0, us: null, h: [] };
    s.tal.attr0 = attractiveness(s);
    s.tal.p0 = Object.fromEntries(TAL.map(t => [t.id, talParts(s, t.id).reduce((a, p) => a + p.value, 0)]));
  }
  // ce qui les fait partir ou venir : salaires et moyens, impôts, qualité des universités, accueil des étrangers
  function talParts(s, id) {
    const lvf = lid => { const L = FIL.flatMap(f => f.levers).find(l => l.id === lid); return L ? filLv(s, lid) / L.max : 0; }, T = s.tal, us = T.us && T.us.until > s.turn;
    const P = [{ label: 'Impôt sur le revenu', value: -0.03 * pe(s, 'impot_revenu') }, { label: 'Immigration choisie', value: 0.02 * pe(s, 'immig_selection') }];
    if (id === 'chercheurs') P.push({ label: 'Moyens de la recherche publique', value: 0.06 * pe(s, 'recherche') }, { label: 'Universités', value: 0.04 * pe(s, 'universites') }, { label: 'Programme d’accueil de chercheurs', value: 0.025 * Math.sqrt(T.prog) * (us ? 2.5 : 1) }, { label: 'Régime fiscal des impatriés', value: 0.01 * lvf('pl_impat') });
    if (id === 'medecins') P.push({ label: 'Hôpital public', value: 0.05 * pe(s, 'hopital') }, { label: 'Formation et installation des médecins', value: 0.02 * Math.sqrt(T.med) });
    if (id === 'ingenieurs') P.push({ label: 'Numérique et IA', value: 0.04 * pe(s, 'tech') }, { label: 'Attractivité des entreprises', value: 0.04 * (attractiveness(s) - (T.attr0 ?? attractiveness(s))) }, { label: 'Startups', value: 0.02 * pe(s, 'startups') }, { label: 'Régime fiscal des impatriés', value: 0.01 * lvf('pl_impat') });
    if (us && id === 'chercheurs') P.push({ label: 'Coupes dans la recherche américaine', value: 0.006 });
    return P.filter(p => Math.abs(p.value) > 1e-4);
  }
  // solde annuel en fraction du stock (au départ : léger exode, surtout des chercheurs)
  function talNet(s, id) { return talParts(s, id).reduce((a, p) => a + p.value, 0) - ((s.tal.p0 || {})[id] || 0); }
  function talTurn(s, report) {
    talInit(s); const T = s.tal;
    TAL.forEach(t => { const g = talNet(s, t.id) / 4 + (t.id === 'medecins' ? 0.004 * Math.sqrt(T.med) / 4 : 0); T.st[t.id] = Math.max(t.stock * 0.3, T.st[t.id] * (1 + g)); });
    T.h.push({ t: s.turn, v: Object.fromEntries(TAL.map(t => [t.id, Math.round(T.st[t.id] / T.st0[t.id] * 1000) / 1000])) }); if (T.h.length > 40) T.h.shift();
    // une fenêtre : Washington sabre ses budgets de recherche, des milliers de chercheurs cherchent un pays
    if (!T.usDone && s.turn >= 3 && sideRand(s, 860) < 0.08) { T.usDone = s.turn; T.us = { at: s.turn, until: s.turn + 6 }; if (!s.forecast) { const t = 'Washington taille dans les budgets des universités et des agences scientifiques : des milliers de chercheurs américains cherchent un pays d’accueil pendant un an et demi. Un programme d’accueil rapporte deux fois et demie plus.'; log(s, 'event', 'Fuite des chercheurs américains. ' + t); (report.events = report.events || []).push({ kind: 'world', title: 'Des chercheurs américains cherchent un pays', text: t, cost: 0, good: true }); } }
  }
  function talSet(s, f, v) { talInit(s); if (f === 'prog') s.tal.prog = clamp(+v, 0, 3); else if (f === 'med') s.tal.med = clamp(+v, 0, 2); else return { ok: false }; return { ok: true }; }
  function talMoney(s) { if (!s.tal) return 0; return (s.tal.prog + s.tal.med) * (s.gdp / (s.gdp0 || s.gdp)); }
  function talIndParts(s, parts) {
    if (!s.tal) return; TAL.forEach(t => { const r = s.tal.st[t.id] / s.tal.st0[t.id] - 1; if (Math.abs(r) > 0.002 && parts[t.ind]) parts[t.ind].push({ kind: 'dos', id: 'tal', label: `${t.name} : arrivées et départs`, value: t.w * r }); });
    const ri = s.tal.st.ingenieurs / s.tal.st0.ingenieurs - 1; if (Math.abs(ri) > 0.002) parts.competitivite.push({ kind: 'dos', id: 'tal', label: 'Ingénieurs : arrivées et départs', value: 0.05 * ri });
  }
  function talFil(s, id) { if (!s.tal) return 0; const rc = s.tal.st.chercheurs / s.tal.st0.chercheurs - 1, ri = s.tal.st.ingenieurs / s.tal.st0.ingenieurs - 1; return ({ biotech: 0.08 * rc, medtech: 0.05 * rc, puces: 0.05 * ri, cyber: 0.06 * ri, robot: 0.04 * ri, spatial: 0.04 * rc })[id] || 0; }
  function talStats(s) {
    talInit(s); const T = s.tal;
    return { prog: T.prog, med: T.med, us: T.us && T.us.until > s.turn ? T.us : null, money: talMoney(s),
      list: TAL.map(t => ({ ...t, st: T.st[t.id], st0: T.st0[t.id], net: talNet(s, t.id), flow: talNet(s, t.id) * T.st[t.id], parts: talParts(s, t.id), hist: T.h.map(h => h.v[t.id]) })) };
  }

  // =========================================================================== H12 · la mer : pêche, marine, éolien en mer, grands fonds, routes maritimes
  const MER0 = { france: { zee: 10.2, fleet: 6000, fish: 13, navy: 19, amp: 0.33, ports: 'Le Havre, Marseille' }, allemagne: { zee: 0.057, fleet: 1300, fish: 1.5, navy: 11, amp: 0.45, ports: 'Hambourg, Bremerhaven' }, italie: { zee: 0.54, fleet: 11900, fish: 25, navy: 18, amp: 0.1, ports: 'Gênes, Trieste' }, espagne: { zee: 1.04, fleet: 8800, fish: 30, navy: 13, amp: 0.12, ports: 'Algésiras, Valence' } };
  function merInit(s) { if (s.mer) return; const m = MER0[(CUR || COUNTRY.france).id] || MER0.france; s.mer = { ...m, quota: 1, stock: 0.7, navyX: 0, peche: 0, ampS: m.amp, fonds: 0, red: null, escort: 0, h: [] }; }
  function merSet(s, f, v) { merInit(s); const M_ = s.mer; if (f === 'navyX') M_.navyX = clamp(+v, 0, 4); else if (f === 'peche') M_.peche = clamp(+v, 0, 1.5); else if (f === 'ampS') M_.ampS = clamp(+v, 0, 0.6); else if (f === 'fonds') M_.fonds = clamp(Math.round(+v), 0, 2); else if (f === 'escort') M_.escort = clamp(Math.round(+v), 0, 1); else return { ok: false }; return { ok: true }; }
  function merShips(s) { const M_ = s.mer; return M_.navy * (1 + 0.04 * (s.turn / 4) * M_.navyX / 4) * (0.75 + 0.25 * clamp(defensePct(s) / 0.02, 0.5, 1.6)); }
  function merPower(s) {
    if (!s.mer) return { military: 0, influence: 0, critical: 0 }; const M_ = s.mer;
    return { military: 0.03 * (merShips(s) / M_.navy - 1) + (M_.escort && M_.red ? 0.02 : 0), influence: 0.01 * Math.log10(1 + M_.zee * 10) * (M_.escort && M_.red ? 2 : 1) - 0.004 * Math.log10(1 + M_.zee * 10), critical: M_.fonds * 0.025 * Math.min(1, M_.zee / 2) };
  }
  function merTurn(s, report) {
    merInit(s); const M_ = s.mer, ev = (title, text, good) => { if (s.forecast) return; log(s, good ? 'bonus' : 'event', title + '. ' + text); (report.events = report.events || []).push({ kind: 'world', title, text, cost: 0, good }); };
    // les stocks de poissons se reconstituent dans les aires protégées et s'épuisent quand on pêche trop
    M_.stock = clamp(M_.stock + 0.01 * (M_.ampS - 0.2) - 0.006 * (M_.peche) + 0.003 * (0.7 - M_.stock), 0.3, 1);
    // décembre : le Conseil des ministres de la pêche fixe les quotas de l'année suivante
    if (s.turn % 4 === 3) { const old = M_.quota; M_.quota = clamp(M_.quota * (1 + 0.25 * (M_.stock - 0.68)) + 0.03 * ((s.rel ? s.rel.union : 0.6) - 0.6), 0.6, 1.4); ev('Quotas de pêche fixés à Bruxelles', `Vos pêcheurs pourront prélever ${M_.quota >= old ? 'davantage' : 'moins'} l’an prochain (${Math.round(M_.quota * 100)} % de la référence). ${M_.stock < 0.6 ? 'Les stocks sont en mauvais état : les scientifiques réclament des baisses.' : 'Les stocks tiennent.'}`, M_.quota >= old); }
    // la mer Rouge : des attaques détournent le fret par le cap de Bonne-Espérance
    if (!M_.red && s.turn >= 2 && sideRand(s, 880) < 0.05) { M_.red = { at: s.turn, until: s.turn + 8 }; ev('Attaques en mer Rouge', 'Des navires marchands sont visés au large du Yémen : les armateurs contournent l’Afrique. Fret plus cher, délais plus longs, inflation en hausse. Une escorte navale européenne se monte : y participer coûte, mais écourte la crise et grandit votre influence.'); }
    if (M_.red) { if (M_.escort) M_.red.until -= sideRand(s, 881) < 0.35 * Math.min(1.5, merShips(s) / 15) ? 1 : 0; if (s.turn >= M_.red.until) { M_.red = null; M_.escort = 0; ev('La mer Rouge rouvre', 'Les armateurs reprennent la route de Suez : le fret redevient bon marché.', true); } }
    M_.h.push({ t: s.turn, q: Math.round(M_.quota * 100) / 100, st: Math.round(M_.stock * 100) / 100, sh: Math.round(merShips(s) * 10) / 10 }); if (M_.h.length > 40) M_.h.shift();
  }
  function merInfl(s) { return s.mer && s.mer.red ? 0.0025 : 0; }
  function merMoney(s) { if (!s.mer) return 0; const sc = s.gdp / (s.gdp0 || s.gdp), M_ = s.mer; return (M_.navyX + M_.peche + (M_.escort && M_.red ? 0.8 : 0) + 0.3 * Math.max(0, M_.ampS - M_.amp)) * sc - (M_.fonds === 2 ? 0.6 * Math.min(1, M_.zee / 2) * sc : 0); }
  function merIndParts(s, parts) {
    if (!s.mer) return; const M_ = s.mer;
    if (M_.red) { parts.exportations.push({ kind: 'dos', id: 'mer', label: 'Mer Rouge : fret détourné', value: -0.01 }); if (parts.industrie) parts.industrie.push({ kind: 'dos', id: 'mer', label: 'Mer Rouge : délais d’approvisionnement', value: -0.006 }); }
    const da = M_.ampS - M_.amp; if (Math.abs(da) > 0.01) parts.environnement.push({ kind: 'dos', id: 'mer', label: 'Aires marines protégées', value: 0.05 * da });
    if (M_.fonds) parts.environnement.push({ kind: 'dos', id: 'mer', label: 'Exploitation des grands fonds marins', value: -0.012 * M_.fonds * Math.min(1, M_.zee / 2) });
    const fishInc = (M_.quota - 1) + 0.25 * M_.peche; if (Math.abs(fishInc) > 0.01 && parts.agriculture) parts.agriculture.push({ kind: 'dos', id: 'mer', label: 'Pêche : quotas et modernisation', value: 0.01 * fishInc * Math.min(1, M_.fish / 15) });
  }
  function merMood(s, parts) {
    if (!s.mer) return; const M_ = s.mer, w = Math.min(1, M_.fish / 15), fi = (M_.quota - 1) + 0.25 * M_.peche - 0.4 * Math.max(0, M_.ampS - M_.amp);
    if (Math.abs(fi) > 0.01 && parts.ruraux) parts.ruraux.push({ kind: 'dos', id: 'mer', label: 'Pêcheurs', value: 0.02 * fi * w });
    if (M_.fonds && parts.ecologistes) parts.ecologistes.push({ kind: 'dos', id: 'mer', label: 'Grands fonds marins', value: -0.03 * M_.fonds * Math.min(1, M_.zee / 2) });
    if (M_.ampS - M_.amp > 0.02 && parts.ecologistes) parts.ecologistes.push({ kind: 'dos', id: 'mer', label: 'Aires marines protégées', value: 0.05 * (M_.ampS - M_.amp) });
  }
  function merStats(s) {
    merInit(s); const M_ = s.mer, off = s.grid ? gridCap(s, 'off') : 0, P = merPower(s);
    const score = clamp(0.25 * Math.min(1, Math.log10(1 + M_.zee * 10) / 2) + 0.3 * Math.min(1, merShips(s) / 25) + 0.15 * Math.min(1, off / 20) + 0.15 * M_.stock + 0.15 * (M_.red && M_.escort ? 1 : 0.5), 0, 1);
    return { ...M_, ships: merShips(s), off, power: P, score, money: merMoney(s), infl: merInfl(s), fishInc: (M_.quota - 1) + 0.25 * M_.peche - 0.4 * Math.max(0, M_.ampS - M_.amp) };
  }

  // --------------------------------------------------------------------------- l'actualité du monde : des tendances qui durent, et la question qu'elles posent
  const TRENDS = [
    { id: 've_chine', name: 'Les voitures électriques chinoises inondent l’Europe', text: 'Moins chères de 30 %, produites à la chaîne, elles prennent des parts de marché à vos constructeurs mois après mois.', dur: 24, start: 0,
      fil: { automobile: -0.05, batteries: -0.01 }, q: 'Protéger le marché européen, ou bâtir vos propres batteries ?', resp: [{ kind: 'eu', id: 'surtaxe_ve', label: 'Surtaxe européenne sur les voitures chinoises' }, { kind: 'fil', id: 'automobile', label: 'Soutenir l’automobile et les batteries' }, { kind: 'policy', id: 'automobile', label: 'Droits de douane nationaux sur les voitures' }] },
    { id: 'ia_gen', name: 'L’IA générative bouleverse les emplois de bureau', text: 'Comptabilité, service client, traduction, assistance juridique : des millions de tâches s’automatisent. Les pays en avance captent les gains.', dur: 28, start: 4,
      fil: { numerique: 0.02 }, ia: 1, q: 'Accélérer et former, ou freiner et protéger ?', resp: [{ kind: 'ent', id: 'ia', label: 'Voir la course à l’IA' }, { kind: 'policy', id: 'apprentissage', label: 'Former et reconvertir' }, { kind: 'eu', id: 'ai_act', label: 'Règlement européen sur l’IA' }] },
    { id: 'rearmement', name: 'L’Europe se réarme', text: 'La guerre à l’Est et le doute sur l’allié américain poussent les Européens à remplir leurs arsenaux. Les commandes affluent chez les industriels.', dur: 24, start: 8,
      fil: { defense: 0.02, spatial: 0.01, aeronautique: 0.01 }, q: 'Saisir les commandes, au prix du budget ?', resp: [{ kind: 'fil', id: 'defense', label: 'Soutenir la défense' }, { kind: 'policy', id: 'defense', label: 'Budget des armées' }, { kind: 'eu', id: 'rearm', label: 'Plan européen de réarmement' }] },
    { id: 'secheresses', name: 'Sécheresses à répétition', text: 'Étés brûlants, nappes au plus bas : récoltes en berne et centrales hydrauliques au ralenti.', dur: 16, start: 12,
      fil: { agriculture: -0.04 }, q: 'Adapter l’agriculture et partager l’eau ?', resp: [{ kind: 'fil', id: 'agriculture', label: 'Irrigation et adaptation' }, { kind: 'policy', id: 'adaptation', label: 'Adaptation au climat' }, { kind: 'eu', id: 'eau', label: 'Plan européen de l’eau' }] },
    { id: 'ira', name: 'L’Amérique subventionne ses usines', text: 'Des centaines de milliards de crédits d’impôt attirent batteries, puces et hydrogène outre-Atlantique. Des projets européens partent.', dur: 20, start: 16,
      fil: { batteries: -0.02, puces: -0.015, hydrogene: -0.02, industrie: -0.02 }, q: 'Répondre par un plan industriel européen ?', resp: [{ kind: 'eu', id: 'plan_industriel', label: 'Plan industriel européen' }, { kind: 'fil', id: 'batteries', label: 'Soutenir les batteries' }, { kind: 'fil', id: 'puces', label: 'Soutenir les puces' }] },
    { id: 'tarifs_us', name: 'Washington relève ses droits de douane', text: 'La nouvelle administration américaine taxe l’acier, l’automobile, le luxe et le vin européens.', dur: 16, start: 999,
      fil: { aeronautique: -0.015, luxe: -0.015, agriculture: -0.01, industrie: -0.012 }, q: 'Négocier, riposter, ou trouver d’autres marchés ?', resp: [{ kind: 'power', id: 'atlantique', label: 'Négocier avec Washington' }] },
    { id: 'pharma_penurie', name: 'Pénuries de médicaments', text: 'Amoxicilline, paracétamol, anticancéreux : les ruptures se multiplient, faute de production en Europe.', dur: 12, start: 20,
      fil: { pharma: -0.03 }, q: 'Relocaliser les médicaments essentiels ?', resp: [{ kind: 'fil', id: 'pharma', label: 'Relocaliser les principes actifs' }, { kind: 'policy', id: 'pharma', label: 'Politique du médicament' }] },
    { id: 'agi', name: 'Une intelligence artificielle générale en vue', text: 'Les grands laboratoires américains et chinois annoncent des systèmes capables de mener seuls des travaux de recherche. Les pays équipés en calcul et en talents captent des gains de productivité inédits ; les autres décrochent.', dur: 24, start: 999,
      fil: { numerique: 0.03, cyber: 0.02, puces: 0.03, robot: 0.02, biotech: 0.015 }, q: 'Investir massivement dans le calcul et les talents, ou encadrer d’abord ?', resp: [{ kind: 'fil', id: 'numerique', label: 'Calcul et talents du numérique' }, { kind: 'ent', id: 'ia', label: 'Voir la course à l’IA' }, { kind: 'policy', id: 'tech', label: 'Numérique et encadrement de l’IA' }] },
    { id: 'choc_climat', name: 'Un choc climatique majeur', text: 'Crues centennales, canicule meurtrière, incendies : en une saison, des milliards de dégâts. Les assureurs se retirent des zones exposées et l’État paie la reconstruction.', dur: 12, start: 999,
      fil: { agriculture: -0.03, agrofood: -0.02, luxe: -0.005 }, q: 'Reconstruire à l’identique, ou adapter le pays ?', resp: [{ kind: 'policy', id: 'adaptation', label: 'Adaptation au climat' }, { kind: 'fil', id: 'agriculture', label: 'Irrigation et adaptation agricole' }, { kind: 'eu', id: 'eau', label: 'Plan européen de l’eau' }] },
    { id: 'taiwan', name: 'Crise dans le détroit de Taïwan', text: 'Blocus naval chinois autour de Taïwan : les usines qui fabriquent les puces les plus avancées du monde ne livrent plus. L’automobile, l’électronique, la défense et l’informatique manquent de composants.', dur: 10, start: 999,
      fil: { puces: -0.04, numerique: -0.03, automobile: -0.03, robot: -0.02, medtech: -0.02, defense: -0.01 }, q: 'Produire vos propres puces et constituer des stocks ?', resp: [{ kind: 'fil', id: 'puces', label: 'Usines de puces' }, { kind: 'power', id: 'orient', label: 'Stocks stratégiques et relation avec Pékin' }, { kind: 'eu', id: 'plan_industriel', label: 'Plan industriel européen' }] },
    { id: 'pandemie', name: 'Une nouvelle pandémie', text: 'Un virus respiratoire se répand plus vite que prévu. Les hôpitaux se remplissent, les frontières se ferment à demi, les chaînes d’approvisionnement se grippent.', dur: 8, start: 999,
      fil: { pharma: 0.02, medtech: 0.03, biotech: 0.03, culture: -0.02, luxe: -0.03, aeronautique: -0.03 }, q: 'Tenir l’hôpital et produire masques, tests et vaccins chez vous ?', resp: [{ kind: 'policy', id: 'hopital', label: 'Hôpital public' }, { kind: 'fil', id: 'pharma', label: 'Relocaliser les médicaments' }, { kind: 'fil', id: 'medtech', label: 'Dispositifs médicaux' }] }
  ];
  // ce que chaque tendance mesure, et ce qui l'atténue (w > 0) ou l'amplifie (w < 0) : x entre 0 et 1
  const euOn = id => s => (s.euLaws || {})[id] != null ? 1 : 0;
  const levX = (id, a, b) => s => s.levEff && s.levEff[id] != null ? clamp((s.levEff[id] - a) / (b - a), 0, 1) : 0;
  const polX = (id, span) => s => clamp((s.eff[id] - POL[id].start) / span, 0, 1);
  const filX = lid => s => { const L = FIL.flatMap(f => f.levers).find(l => l.id === lid); return L ? filLv(s, lid) / L.max : 0; };
  const TREND_M = {
    ve_chine: { name: 'Part des marques chinoises dans les voitures électriques vendues en Europe', short: 'Part de marché chinoise', unit: ' %', base: 8, amp: 24, good: -1, mit: [
      { label: 'Surtaxe européenne sur les voitures chinoises', w: 0.5, x: euOn('surtaxe_ve'), act: { kind: 'eu', id: 'surtaxe_ve' } },
      { label: 'Droits de douane nationaux sur les voitures (au-delà de 10 %)', w: 0.3, x: levX('douane_ve', 10, 50), act: { kind: 'policy', id: 'automobile' } },
      { label: 'Conversion des usines à l’électrique', w: 0.2, x: filX('auto_conv'), act: { kind: 'fil', id: 'automobile' } },
      { label: 'Usines de batteries soutenues', w: 0.15, x: levX('gigafactories', 1, 6), act: { kind: 'policy', id: 'automobile' } }] },
    ia_gen: { name: 'Emplois de bureau supprimés et non reclassés', short: 'Emplois non reclassés', unit: ' 000', base: 0, amp: 420, good: -1, dec: 0, mit: [
      { label: 'Reconversion des métiers menacés par l’IA', w: 0.45, x: levX('reconversion', 0.5, 4), act: { kind: 'policy', id: 'tech' } },
      { label: 'Formation des chômeurs et des seniors', w: 0.25, x: levX('formation', 2, 10), act: { kind: 'policy', id: 'droit_travail' } },
      { label: 'Encadrement de l’IA (au-delà de 30 %)', w: 0.15, x: levX('regul_ia', 30, 80), act: { kind: 'policy', id: 'tech' } }] },
    rearmement: { name: 'Commandes d’armement captées par vos industriels', short: 'Commandes captées', unit: ' Md€/an', base: 2, amp: 9, good: 1, mit: [
      { label: 'Munitions et drones', w: -0.5, x: filX('def_munitions'), act: { kind: 'fil', id: 'defense' } },
      { label: 'Budget des armées', w: -0.4, x: polX('defense', 0.3), act: { kind: 'policy', id: 'defense' } },
      { label: 'Plan européen de réarmement', w: -0.3, x: euOn('rearm'), act: { kind: 'eu', id: 'rearm' } }] },
    secheresses: { name: 'Récoltes perdues par rapport à une année normale', short: 'Récoltes perdues', unit: ' %', base: 0, amp: 18, good: -1, mit: [
      { label: 'Irrigation et adaptation au climat', w: 0.45, x: filX('agri_eau'), act: { kind: 'fil', id: 'agriculture' } },
      { label: 'Adaptation au climat', w: 0.3, x: polX('adaptation', 0.4), act: { kind: 'policy', id: 'adaptation' } },
      { label: 'Plan européen de résilience de l’eau', w: 0.2, x: euOn('eau'), act: { kind: 'eu', id: 'eau' } }] },
    ira: { name: 'Investissements industriels partis aux États-Unis', short: 'Investissements partis', unit: ' Md€/an', base: 0, amp: 14, good: -1, mit: [
      { label: 'Plan industriel européen', w: 0.45, x: euOn('plan_industriel'), act: { kind: 'eu', id: 'plan_industriel' } },
      { label: 'Gigafactories', w: 0.15, x: filX('bat_usines'), act: { kind: 'fil', id: 'batteries' } },
      { label: 'Usines de puces', w: 0.15, x: filX('puce_fabs'), act: { kind: 'fil', id: 'puces' } },
      { label: 'Aides aux entreprises', w: 0.2, x: polX('aides_entreprises', 0.3), act: { kind: 'policy', id: 'aides_entreprises' } }] },
    tarifs_us: { name: 'Droits de douane américains moyens sur vos produits', short: 'Droits américains', unit: ' %', base: 2.5, amp: 15, good: -1, mit: [
      { label: 'Accord d’ouverture des marchés avec Washington', w: 0.55, x: s => (s.pw && s.pw.accords || []).some(a => a.pid === 'atlantique' && (a.goal === 'open' || a.goal === 'lift') && a.until > s.turn) ? 1 : 0, act: { kind: 'power', id: 'atlantique' } },
      { label: 'Vos droits de douane de rétorsion', w: 0.2, x: s => clamp(((s.pw && s.pw.app && s.pw.app.atlantique && s.pw.app.atlantique.tariff) || 0) / 0.25, 0, 1), act: { kind: 'power', id: 'atlantique' } },
      { label: 'Effort de défense au niveau promis à l’OTAN', w: 0.15, x: s => s.geo ? clamp(1 - natoGap(s) / 0.006, 0, 1) : 0, act: { kind: 'policy', id: 'defense' } }] },
    pharma_penurie: { name: 'Médicaments en rupture de stock', short: 'Ruptures', unit: ' références', base: 700, amp: 3800, good: -1, dec: 0, mit: [
      { label: 'Relocaliser les principes actifs', w: 0.5, x: filX('pharma_reloc'), act: { kind: 'fil', id: 'pharma' } },
      { label: 'Médicaments et biotech', w: 0.3, x: polX('pharma', 0.3), act: { kind: 'policy', id: 'pharma' } }] },
    agi: { name: 'Gains de productivité captés par votre économie', short: 'Gains captés', unit: ' %', base: 0, amp: 5, good: 1, dec: 1, mit: [
      { label: 'Supercalculateurs et centres de données', w: -0.5, x: filX('num_calcul'), act: { kind: 'fil', id: 'numerique' } },
      { label: 'Talents du numérique', w: -0.35, x: filX('num_talents'), act: { kind: 'fil', id: 'numerique' } },
      { label: 'Usines de puces', w: -0.2, x: filX('puce_fabs'), act: { kind: 'fil', id: 'puces' } },
      { label: 'Encadrement strict de l’IA (au-delà de 30 %)', w: 0.3, x: levX('regul_ia', 30, 80), act: { kind: 'policy', id: 'tech' } }] },
    choc_climat: { name: 'Dégâts des catastrophes climatiques', short: 'Dégâts', unit: ' Md€/an', base: 2, amp: 16, good: -1, mit: [
      { label: 'Adaptation au climat', w: 0.45, x: polX('adaptation', 0.4), act: { kind: 'policy', id: 'adaptation' } },
      { label: 'Irrigation et adaptation agricole', w: 0.15, x: filX('agri_eau'), act: { kind: 'fil', id: 'agriculture' } },
      { label: 'Plan européen de résilience de l’eau', w: 0.2, x: euOn('eau'), act: { kind: 'eu', id: 'eau' } }] },
    taiwan: { name: 'Puces électroniques qui manquent à vos usines', short: 'Puces manquantes', unit: ' %', base: 0, amp: 35, good: -1, mit: [
      { label: 'Usines de puces chez vous', w: 0.45, x: filX('puce_fabs'), act: { kind: 'fil', id: 'puces' } },
      { label: 'Stocks stratégiques (Asie)', w: 0.25, x: s => s.pw && s.pw.set && s.pw.set.orient ? clamp(s.pw.set.orient.stock / 24, 0, 1) : 0, act: { kind: 'power', id: 'orient' } },
      { label: 'Plan industriel européen', w: 0.2, x: euOn('plan_industriel'), act: { kind: 'eu', id: 'plan_industriel' } }] },
    pandemie: { name: 'Lits de réanimation occupés', short: 'Réanimation', unit: ' %', base: 55, amp: 45, good: -1, mit: [
      { label: 'Moyens de l’hôpital public', w: 0.4, x: polX('hopital', 0.3), act: { kind: 'policy', id: 'hopital' } },
      { label: 'Production nationale de médicaments', w: 0.2, x: filX('pharma_reloc'), act: { kind: 'fil', id: 'pharma' } },
      { label: 'Dispositifs médicaux', w: 0.15, x: filX('med_dm'), act: { kind: 'fil', id: 'medtech' } },
      { label: 'Fonds pour les biotechnologies', w: 0.15, x: filX('bio_fonds'), act: { kind: 'fil', id: 'biotech' } }] }
  };
  const TREND = Object.fromEntries(TRENDS.map(t => [t.id, { ...t, m: TREND_M[t.id] }]));
  // facteur d'intensité : 1 sans réponse, < 1 si vos mesures l'atténuent, > 1 si elles l'amplifient (tendance favorable)
  function trendFactor(s, id, mode) { const M_ = TREND_M[id]; if (!M_) return 1; return M_.mit.reduce((a, m) => a * (1 - m.w * (mode === 'none' ? 0 : mode === 'all' ? 1 : m.x(s))), 1); }
  const trendShape = (age, dur) => clamp((age + 1) / (0.55 * dur), 0, 1);
  function trendMetric(s, id, age, f) { const M_ = TREND_M[id], T = TREND[id]; return M_.base + M_.amp * trendShape(age, T.dur) * f; }
  function trendK(s, t) { const age = s.turn - t.at, d = TREND[t.id].dur; return clamp(Math.min(age + 2, d - age) / 6, 0.2, 1) * trendFactor(s, t.id); }
  // prévisions sur trois ans : sans rien faire, avec vos mesures actuelles, avec toutes les réponses
  function trendForecast(s, id, Y = 12) {
    const t = (s.trends || []).find(x => x.id === id); if (!t) return null;
    // les mesures jouent progressivement : chaque scénario part d'aujourd'hui et s'écarte en un an
    const age = s.turn - t.at, f0 = trendFactor(s, id), run = f => Array.from({ length: Y + 1 }, (_, i) => trendMetric(s, id, age + i, f0 + (f - f0) * Math.min(1, i / 4)));
    const hist = s.history.filter(h => h.tm && h.tm[id] != null).map(h => h.tm[id]);
    return { hist, now: run(trendFactor(s, id)), none: run(trendFactor(s, id, 'none')), all: run(trendFactor(s, id, 'all')), value: trendMetric(s, id, age, trendFactor(s, id)),
      mit: TREND_M[id].mit.map(m => ({ label: m.label, w: m.w, x: m.x(s), act: m.act, gain: TREND_M[id].amp * trendShape(age + 8, TREND[id].dur) * m.w * 1 })) };
  }
  function trendsTurn(s, report) {
    s.trends = s.trends || [];
    TRENDS.forEach(T => { if (!s.trends.some(t => t.id === T.id) && s.turn >= T.start && (T.start === 0 || rand(s) < 0.25)) { s.trends.push({ id: T.id, at: s.turn, k: 1 }); if (!s.forecast && s.turn > 0) { log(s, 'info', `Le monde change : ${T.name.charAt(0).toLowerCase() + T.name.slice(1)}.`); (report.events = report.events || []).push({ kind: 'trend', title: T.name, text: T.text + ' ' + T.q, cost: 0 }); } } });
    // les grandes ruptures : rares, tirées à part pour ne pas déranger le reste du monde
    [['agi', 18, 0.06], ['choc_climat', 8, 0.035], ['pandemie', 10, 0.012]].forEach(([id, from, p], n) => { if (s.turn >= from && !s.trends.some(t => t.id === id) && sideRand(s, 730 + n) < p) { s.trends.push({ id, at: s.turn, k: 1 }); if (!s.forecast) { log(s, 'crise', `Le monde change : ${TREND[id].name.charAt(0).toLowerCase() + TREND[id].name.slice(1)}. ${TREND[id].text}`); (report.events = report.events || []).push({ kind: 'world', title: TREND[id].name, text: TREND[id].text, cost: 0 }); } } });
    s.trends.forEach(t => { if (!t.done && s.turn - t.at >= TREND[t.id].dur) { t.done = true; if (!s.forecast) log(s, 'info', `Fin d’une tendance : ${TREND[t.id].name.toLowerCase()}.`); } });

  }
  // les ruptures pèsent aussi sur l'économie et les services, pas seulement sur les filières
  const TREND_IND = { agi: { innovation: 0.035, economie: 0.012, emploi: -0.008, competitivite: 0.01 }, choc_climat: { agriculture: -0.03, logement: -0.01, environnement: -0.02, infrastructures: -0.015 }, taiwan: { industrie: -0.02, automobile: -0.035, tech: -0.025, exportations: -0.015 }, pandemie: { sante: -0.05, economie: -0.02, emploi: -0.012, tourisme: -0.04, pouvoir_achat: -0.008 } };
  function trendIndParts(s, parts) { (s.trends || []).filter(t => !t.done && TREND_IND[t.id]).forEach(t => { const k = trendK(s, t); Object.entries(TREND_IND[t.id]).forEach(([i, w]) => { if (parts[i]) parts[i].push({ kind: 'trend', label: TREND[t.id].name, value: w * k }); }); }); }
  function trendCost(s) { const sc = s.gdp / GDP0; return (s.trends || []).filter(t => !t.done && (t.id === 'choc_climat' || t.id === 'pandemie')).reduce((a, t) => { const v = trendMetric(s, t.id, s.turn - t.at, trendFactor(s, t.id)); return a + (t.id === 'choc_climat' ? 0.45 * v : 0.12 * Math.max(0, v - 50)) * sc; }, 0); }
  function trendsStats(s) { return (s.trends || []).filter(t => !t.done).map(t => ({ ...TREND[t.id], at: t.at, k: trendK(s, t), euDone: TREND[t.id].resp.some(r => r.kind === 'eu' && (s.euLaws || {})[r.id]), factor: trendFactor(s, t.id), value: trendMetric(s, t.id, s.turn - t.at, trendFactor(s, t.id)), age: s.turn - t.at })); }

  // --------------------------------------------------------------------------- crises de puissance : une coupure qui exige une réponse
  const CRISES = [
    { id: 'terres_rares', pid: 'orient', name: 'La Chine coupe les terres rares', text: 'Pékin suspend ses exportations de terres rares et de gallium vers l’Europe. Batteries, puces, défense et automobile manquent de composants.' },
    { id: 'acier', pid: 'atlantique', name: 'Les États-Unis taxent l’acier et l’aluminium européens', text: 'Washington impose 25 % sur l’acier et l’aluminium européens. Vos industriels perdent un marché.' },
    { id: 'petrole', pid: 'sud', name: 'Les pays du Golfe réduisent leur production', text: 'L’OPEP coupe sa production : le baril s’envole, l’essence et le chauffage aussi.' }
  ];
  const CRISIS = Object.fromEntries(CRISES.map(c => [c.id, c]));
  function crisesTurn(s, report) {
    pwInit(s); s.pw.crises = s.pw.crises || [];
    const ev = (title, text, good) => (report.events = report.events || []).push({ kind: good ? 'trade_end' : 'trade_war', title, text, cost: 0, good });
    // les crises en cours : chaque trimestre, une chance qu'elle se dénoue, selon votre poids
    s.pw.crises.filter(c => !c.done).forEach(c => {
      const C = CRISIS[c.id], O = pwLeverage(s, c.pid, s.eu ? 'ue' : 'nation'), stock = s.pw.set[c.pid] ? s.pw.set[c.pid].stock / 24 : 0;
      const p = clamp(0.08 + 0.18 * (O.L - 0.6) + 0.25 * stock + (s.pw.set[c.pid] && s.pw.set[c.pid].goal ? 0.12 : 0), 0.04, 0.6);
      c.p = p;
      if (rand(s) < p || s.turn - c.at >= 10) { c.done = true; if (c.id === 'acier') s.retal = (s.retal || []).filter(x => !(x.power === 'atlantique' && x.crisis)); if (c.id === 'petrole' && s.macro.energy) s.macro.energy *= 0.5; s.pw.cred = clamp(s.pw.cred + 0.03, 0, 1); log(s, 'bonus', `Fin de crise : ${C.name.toLowerCase()} n’est plus d’actualité.`); ev(`Crise terminée : ${C.name}`, 'La pression a payé : la situation revient à la normale.', true); }
    });
    // de nouvelles crises, plus probables quand la relation est mauvaise
    if (s.turn >= 3 && !s.pw.crises.some(c => !c.done)) CRISES.forEach(C => {
      if (s.pw.crises.some(c => c.id === C.id && s.turn - c.at < 16)) return;
      const p = clamp(0.012 + 0.1 * Math.max(0, 0.5 - s.rel[C.pid]) + ((s.retal || []).some(x => x.power === C.pid) ? 0.02 : 0), 0, 0.08);
      if (rand(s) < p) {
        s.pw.crises.push({ id: C.id, pid: C.pid, at: s.turn });
        if (C.id === 'acier') (s.retal = s.retal || []).push({ power: 'atlantique', sector: 'industrie', level: 0.25, since: s.turn, prov: 0.3, crisis: true });
        if (C.id === 'petrole') { s.macro.energy = Math.max(s.macro.energy || 0, 0.015); s.macro.energyTurns = Math.max(s.macro.energyTurns || 0, 8); s.oil = Math.max(s.oil ?? 75, 112); }
        log(s, 'crise', `${C.name}. ${C.text}`);
        ev(C.name, C.text + ' Votre poids décide de ce que vous pourrez obtenir : stocks, négociation, Union.');
        memo(s, report, { from: 'economie', office: 'Secrétariat général de la défense et de la sécurité nationale', level: 'urgent', subject: C.name, lines: [C.text, 'Nos stocks, notre poids dans la négociation et le soutien de l’Union détermineront la durée de la crise.'], figs: [['Votre rapport de force', nf0x(pwLeverage(s, C.pid, s.eu ? 'ue' : 'nation').L * 100) + ' / 100', '']], recs: [{ label: 'Rapports de force', action: 'go-power', id: '', why: 'Stocks, négociation, droits de douane.' }] });
      }
    });
  }
  function nf0x(v) { return Math.round(v).toString(); }

  // --------------------------------------------------------------------------- le classement de l'IA sert à quelque chose
  function aiTier(s) {
    const A = aiStats(s), r = A.me.rank, us = A.R.find(x => x.id === 'usa').v;
    const tiers = [{ max: 2, name: 'Puissance de l’IA', growth: 0.02, attract: 0.05, champions: 1 }, { max: 5, name: 'Dans le peloton de tête', growth: 0.012, attract: 0.03 }, { max: 8, name: 'Suiveur', growth: 0, attract: 0 }, { max: 99, name: 'Décroché', growth: -0.01, attract: -0.02, drain: 0.15 }];
    const T = tiers.find(t => r <= t.max);
    const train = clamp(0.5 + pe(s, 'apprentissage') + 0.8 * pe(s, 'universites') + 0.3 * pe(s, 'numerique'), 0, 1.2);
    const world = Math.max(0, us / 100 - 1), wave = (s.trends || []).some(t => t.id === 'ia_gen' && !t.done) ? 1.6 : 1;
    const office = -0.03 * world * wave * (1.15 - train);   // emplois de bureau automatisés
    const prod = 0.03 * clamp(A.me.v / 100 - 0.3, -0.3, 1.5);   // productivité gagnée par l'IA chez vous
    return { rank: r, tier: T, tiers, office, prod, train, world };
  }
  function aiIndParts(s, parts) {
    if (!s.ai || !s.calibrated || !s.ai.rank0) return;
    const X = aiTier(s), X0 = s.ai.x0 || (s.ai.x0 = { growth: X.tier.growth, office: X.office, prod: X.prod, attract: X.tier.attract });
    const g = X.tier.growth - X0.growth; if (Math.abs(g) > 0.001) parts.economie.push({ kind: 'ai', label: 'Votre rang dans la course à l’IA', value: g });
    const o = X.office - X0.office; if (Math.abs(o) > 0.001) parts.emploi.push({ kind: 'ai', label: 'Emplois de bureau automatisés par l’IA', value: o });
    const p = X.prod - X0.prod; if (Math.abs(p) > 0.001) parts.competitivite.push({ kind: 'ai', label: 'Productivité apportée par l’IA', value: p });
  }
  // --------------------------------------------------------------------------- Sécurité sociale : trois caisses, leurs comptes, leur dette
  const SS = [
    { id: 'retraites', name: 'Retraites', hosts: ['pensions'], lines: ['pensions'], start: -6, alert: 0.006 },
    { id: 'maladie', name: 'Maladie et autonomie', hosts: ['hopital', 'pharma', 'prevention', 'dependance'], lines: ['hopital', 'pharma', 'prevention', 'dependance', '_rebuild_hopital'], start: -8, alert: 0.004 },
    { id: 'chomage', name: 'Assurance chômage', hosts: ['chomage'], lines: ['chomage'], start: 2, alert: 0.002 }
  ];
  function ssAccounts(s, fin) {
    fin = fin || finances(s);
    const get = (arr, id) => (arr.find(l => l.id === id) || { value: 0 }).value;
    const st = s.indStart || {}, w = (s.gdp0 ? s.gdp / s.gdp0 : 1) * (1 + 0.8 * (s.ind.emploi - (st.emploi ?? 0.5)));
    return SS.map(c => {
      let spend = c.lines.reduce((a, id) => a + get(fin.lines.spending, id), 0), rev = 0;
      c.hosts.forEach(h => { spend += get(fin.lines.spending, '_lev_' + h); rev += get(fin.lines.revenue, '_lev_' + h); });
      const base = s.ss0 ? s.ss0[c.id] : spend + c.start;
      rev += base * w;
      return { id: c.id, name: c.name, rev, spend, bal: rev - spend, alert: -c.alert * s.gdp, hist: (s.ssHist || []).map(h => h[c.id]) };
    });
  }
  function ssTurn(s, report) {
    if (!s.ss0) return;
    const acc = ssAccounts(s);
    const crdsRev = (s.crds || 0) * 6 * s.gdp / GDP0;
    s.ssDebt = Math.max(0, (s.ssDebt ?? 150) - acc.reduce((a, c) => a + c.bal, 0) / 4 - crdsRev / 4);
    s.ssHist = [...(s.ssHist || []), Object.fromEntries(acc.map(c => [c.id, c.bal]))].slice(-8);
    s.ssStreak = s.ssStreak || {}; s.ssCd = s.ssCd || {};
    acc.forEach(c => { s.ssStreak[c.id] = c.bal < c.alert ? (s.ssStreak[c.id] || 0) + 1 : 0; });
    // la loi impose de financer toute nouvelle dette sociale : au-delà d'un seuil, la CRDS monte d'office
    if (s.ssDebt > 230 && (s.crds || 0) < 3 && (!s.crdsAt || s.turn - s.crdsAt >= 8)) {
      s.crds = (s.crds || 0) + 0.5; s.crdsAt = s.turn;
      log(s, 'crise', `La dette sociale dépasse ${Math.round(s.ssDebt)} Md€ : la loi impose de la financer. La CRDS augmente d’un demi-point sur toutes les feuilles de paie.`);
      (report.events = report.events || []).push({ kind: 'crds', title: 'Hausse de la CRDS', text: `La dette accumulée par les caisses de Sécurité sociale (${Math.round(s.ssDebt)} Md€) doit être remboursée : un demi-point de CRDS en plus, prélevé sur tous les revenus.`, cost: 0 });
    }
    if (!s.dilemma) {
      const c = acc.find(x => s.ssStreak[x.id] >= 4 && (!s.ssCd[x.id] || s.turn - s.ssCd[x.id] >= 12));
      if (c) { s.dilemma = 'ss_' + c.id; s.ssCd[c.id] = s.turn; report.dilemma = s.dilemma; s.ssStreak[c.id] = 0; }
    }
  }
  function ssSupport(s, ondam) {
    let yes = 0;
    factions(s).forEach(f => {
      const io = pty(s, f.id).ideo, dir = ondam > 0.026 ? -io.econ : ondam < 0.024 ? io.econ : 0;
      const p = f.role === 'gouvernement' ? clamp(0.6 + 0.4 * s.loyalty, 0, 0.97) : f.role === 'coalition' ? clamp(0.6 + 0.3 * (s.deal ? s.deal.satisfaction : 0.6) + 0.2 * dir, 0, 0.95) : clamp(0.22 + 0.3 * dir, 0.02, 0.7);
      yes += f.seats * p;
    });
    return { yes, prob: clamp(normCdf((yes - MAJORITY) / 14), 0.02, 0.98) };
  }
  function ssVote(s, ondam, mode) {
    const L = s.ssLaw; if (!L) return { ok: false };
    let passed;
    if (mode === 'force') { if (s.capital < forceCost(s)) return { ok: false, error: `Capital politique insuffisant (${forceCost(s)} requis).` }; s.capital -= forceCost(s); passed = true; s.loyalty = clamp(s.loyalty - 0.04, 0, 1); }
    else passed = rand(s) < ssSupport(s, ondam).prob;
    if (passed) {
      s.ssF = clamp((s.ssF || 1) * (1 + (ondam - 0.025)), 0.85, 1.2);
      log(s, 'vote-ok', `Loi de financement de la Sécurité sociale ${L.year} adoptée : dépenses de santé ${ondam > 0.026 ? 'en nette hausse' : ondam < 0.024 ? 'tenues serré' : 'au rythme habituel'}.`);
    } else { s.capital = clamp(s.capital - 2, 0, CAP_MAX); log(s, 'vote-ko', `Loi de financement de la Sécurité sociale ${L.year} rejetée : les dépenses de santé suivent leur pente habituelle.`); }
    s.ssLaw = null;
    return { ok: true, passed };
  }
  function businessStats(s) {
    const st = s.indStart || {};
    return { creations: Math.round(real('creations') * 1000 * Math.max(0.3, 1 + 2.5 * (s.ind.entreprises - (st.entreprises ?? 0.48))) / 1000) * 1000,
      failures: Math.round(real('faillites') * 1000 * Math.max(0.4, 1 + 3 * ((st.economie ?? 0.48) - s.ind.economie) + 12 * (s.macro.cb - 0.02)) / 100) * 100 };
  }
  function econStats(s) {
    return { growth: s.macro.growth || 0, unemployment: clamp(0.075 + (0.5 - s.ind.emploi) * 0.25, 0.025, 0.3), infl: s.macro.infl, housing: housingStats(s), trade: tradeStats(s), business: businessStats(s), ev: s.macro.ev ?? EV0(), evTarget: evTarget(s), evParts: evTargetParts(s), battery: batteryShare(s) };
  }

  // --------------------------------------------------------------------------- services publics : un état réel qui s'use et se reconstruit lentement
  // ce qui fait tourner un service : son budget, mais aussi la modernisation et le relais du privé
  const SVC_SUBST = {
    hopital: s => [['Hospitalisation privée', 0.008 * lv(s, 'cliniques')], ['Démarches et dossiers en ligne', 0.25 * pe(s, 'numerique')], ['Prévention', 0.2 * pe(s, 'prevention')]],
    ecoles: s => [['Écoles privées sous contrat', 0.012 * lv(s, 'prive_ecole')], ['Outils numériques', 0.15 * pe(s, 'numerique')]],
    universites: s => [['Outils numériques', 0.15 * pe(s, 'numerique')]],
    police: s => [['Vidéoprotection et renseignement', 0.2 * pe(s, 'surveillance')], ['Outils numériques', 0.1 * pe(s, 'numerique')]],
    justice: s => [['Justice numérique', 0.25 * pe(s, 'numerique')], ['Peines alternatives', 0.15 * pe(s, 'reinsertion')]],
    transports: s => [['Opérateurs privés', 0.004 * Math.max(0, -lv(s, 'etat_rail'))], ['Plan vélo', 0.03 * lv(s, 'velo')]],
    fonction_publique: s => [['Démarches en ligne', 0.6 * pe(s, 'numerique')], ['Missions confiées au privé', 0.012 * lv(s, 'externalisation')], ['Fusion des agences', 0.0015 * lv(s, 'agences')], ['Décentralisation', 0.001 * lv(s, 'decentralisation')]]
  };
  function svcSubst(s, id) { return SVC_SUBST[id] ? SVC_SUBST[id](s).filter(p => Math.abs(p[1]) > 0.002).map(([label, value]) => ({ label, value })) : []; }
  function svcFunding(s, id) { const p = POL[id]; const base = (p.cost ? s.eff[id] * polF(s, id) : s.eff[id]) / p.start; return base + svcSubst(s, id).reduce((a, x) => a + x.value, 0); }
  function servicesTurn(s, report) {
    if (!s.svc) return;
    Object.entries(SVC).forEach(([id, sv]) => {
      const f = svcFunding(s, id); let st = s.svc[id];
      const gap = f - st;
      // sous-financé, il tient d'abord sur ses réserves, puis s'effondre ; mieux financé, il faut des années pour recruter et former
      if (gap < 0) st += gap * (st < 0.85 ? 0.18 : 0.09);
      else st += gap * 0.06;
      st = clamp(st, 0.4, 1.6);
      const cd = s.svcCrash || (s.svcCrash = {});
      if (st < 0.82 && gap < 0 && (!cd[id] || s.turn - cd[id] >= 8) && rand(s) < 0.3) {
        st = clamp(st - 0.08, 0.4, 1.6); cd[id] = s.turn;
        sv.grp.forEach(g => { s.moodTemp[g] = (s.moodTemp[g] || 0) - 0.08; });
        log(s, 'crise', `Effondrement du service public (${sv.name}) : ${sv.crash}`);
        (report.events = report.events || []).push({ kind: 'svc_' + id, title: `${sv.name} : effondrement`, text: sv.crash, cost: 0 });
      }
      s.svc[id] = st;
      (s.svcFund = s.svcFund || {})[id] = f;
      const fr = (s.svcFundRef = s.svcFundRef || {})[id] ?? 1; s.svcFundRef[id] = fr + (f - fr) * 0.06;
    });
  }
  function svcStats(s) { return Object.entries(SVC).map(([id, sv]) => ({ id, name: sv.name, state: s.svc ? s.svc[id] : 1, funding: s.svc ? svcFunding(s, id) : 1 })); }
  // --------------------------------------------------------------------------- capacité d'absorption de l'investissement
  // part de chaque investissement qui passe par des chantiers (le reste : salaires, aides, équipements)
  const CHANTIER = { infrastructures: 1, renouvelables: 1, logement_social: 1, adaptation: 1, automobile: 0.4, tech: 0.3, recherche: 0.2, pharma: 0.2, agriculture: 0.2, aides_entreprises: 0, startups: 0, apprentissage: 0 };
  function investExtra(s) { const sc = s.gdp / GDP0; return (s.builds ? buildSpend(s) : 0) + INVEST.reduce((a, id) => a + Math.max(0, s.pol[id] - POL[id].start) * (POL[id].cost || 0) * sc * (CHANTIER[id] ?? 0.5), 0) + (s.projects ? projectSpend(s) : 0); }
  // ce qui rend les chantiers plus capables : former, faire venir des ouvriers, industrialiser, alléger les procédures
  function capBoostParts(s) {
    const out = [['Apprentissage', 0.25 * pe(s, 'apprentissage')]];
    LEVERS.forEach(l => {
      if (l.opts) { const o = l.opts[s.lev[l.id]]; if (s.lev[l.id] && o && o.cap) out.push([o.name, o.cap * s.levEff[l.id]]); return; }
      if (l.cap) out.push([l.name, l.cap * (s.levEff[l.id] - l.start)]);
    });
    return out.filter(p => Math.abs(p[1]) > 1e-4);
  }
  function capBase(s) { const boost = capBoostParts(s).reduce((a, p) => a + p[1], 0); return 35 * (s.gdp / GDP0) * clamp(1 + 1.5 * (0.5 - s.ind.emploi), 0.7, 1.5) * Math.max(0.5, 1 + boost); }
  function investCapacity(s) { return capBase(s) * (1 + ((s.macro && s.macro.capAdj) || 0)); }
  // décomposition exacte de la capacité, en Md€/an
  function capacityParts(s) {
    const sc = s.gdp / GDP0, base = 35 * sc, empF = clamp(1 + 1.5 * (0.5 - s.ind.emploi), 0.7, 1.5);
    const bp = capBoostParts(s), boost = Math.max(0.5, 1 + bp.reduce((a, p) => a + p[1], 0)) - 1, adj = (s.macro && s.macro.capAdj) || 0;
    const empV = base * (empF - 1), afterEmp = base * empF;
    const out = [{ label: 'Capacité normale du secteur', value: base }, { label: empF < 1 ? 'Peu de chômeurs : main-d’œuvre rare' : 'Chômeurs disponibles pour les chantiers', value: empV }];
    const totB = bp.reduce((a, p) => a + p[1], 0) || 1;
    bp.forEach(([label, v]) => out.push({ label, value: afterEmp * boost * v / totB }));
    out.push({ label: 'Le secteur a embauché et s’est équipé', value: afterEmp * (1 + boost) * adj });
    return out.filter(p => Math.abs(p.value) > 0.05);
  }
  function investItems(s) { const sc = s.gdp / GDP0; return [...INVEST.map(id => ({ id, label: POL[id].name, value: Math.max(0, s.pol[id] - POL[id].start) * (POL[id].cost || 0) * sc * (CHANTIER[id] ?? 0.5) })), { id: '_projets', label: 'Grands projets', value: s.projects ? projectSpend(s) : 0 }].filter(x => x.value > 0.05); }
  function overheat(s) { return Math.max(0, investExtra(s) / investCapacity(s) - 1); }
  // --------------------------------------------------------------------------- mouvements sociaux
  function movementTension(s, m) {
    const calm = s.strikeCd && s.strikeCd[m.id] !== undefined ? clamp(1 - (s.turn - s.strikeCd[m.id]) / 12, 0, 1) * 0.5 : 0; // après un conflit, le mouvement souffle
    return clamp((m.tension(s) + oppStreetBoost(s, m.id)) * (1 + (s.strikeMod || 0) + actorMvt(s, m.id) + 0.5 * (polarV(s) - 0.42) + 0.1 * (ordV(s, 'doct') - 0.5) - (m.id === 'cheminots' ? 0.3 * (nomComp(s, 'rail') - 0.6) : 0) + (s.ing && s.ing.cur && s.ing.cur.kind === 'colere' && s.ing.cur.mov === m.id ? 0.25 * ingK(s) : 0)) * (1 - 0.5 * (s.crisis ? s.crisis.rally : 0)) * (1 - calm), 0, 2);
  }
  function movementsTurn(s, report) {
    s.strikes = s.strikes || {}; s.strikeCd = s.strikeCd || {};
    MOVEMENTS.forEach(m => {
      const t = movementTension(s, m), st = s.strikes[m.id];
      if (st) {
        st.q++;
        if (st.hold) {
          // tenir bon : le mouvement s'essouffle… sauf si la colère reste forte
          if (rand(s) < 0.25 + 0.12 * st.q - 0.3 * Math.max(0, t - 0.7) + ordHold(s)) { delete s.strikes[m.id]; s.strikeCd[m.id] = s.turn; log(s, 'info', `${m.title} : le mouvement s’essouffle, le gouvernement a tenu.`); if (s.rival) s.rival.infl = clamp(s.rival.infl - 0.02, 0, 1); }
          else { st.int = clamp(st.int + (t > 0.8 ? 0.15 : -0.1), 0.3, 1.5); if (s.rival) s.rival.infl = clamp(s.rival.infl + 0.02, 0, 1); }
        }
        return;
      }
      if (s.strikeCd[m.id] !== undefined && s.turn - s.strikeCd[m.id] < 6) return;
      if (t > 0.5 && rand(s) < (t - 0.5) * 0.7) {
        s.strikes[m.id] = { q: 0, int: clamp(t, 0.5, 1.2), hold: false };
        log(s, 'crise', `${m.title} : ${lcw(m.text)}`);
        (report.events = report.events || []).push({ kind: 'mvt_' + m.id, title: m.title, text: m.text, cost: 0 }); markFamily(s, 'mvt_' + m.id);
        if (!s.dilemma) { s.dilemma = 'mvt_' + m.id; report.dilemma = s.dilemma; }
        else (s.strikeQueue = s.strikeQueue || []).push(m.id);
      }
    });
    // une grève en attente de réponse revient sur la table
    if (!s.dilemma && s.strikeQueue && s.strikeQueue.length) { const id = s.strikeQueue.shift(); if (s.strikes[id] && !s.strikes[id].hold) s.dilemma = 'mvt_' + id; }
  }
  function movementStats(s) { return MOVEMENTS.map(m => ({ id: m.id, name: m.name, title: m.title, tension: movementTension(s, m), strike: s.strikes ? s.strikes[m.id] : null })); }

  // --------------------------------------------------------------------------- risques : des événements qui naissent de la situation
  function youthUnemp(s) { return 17 + (econStats(s).unemployment * 100 - 7.5) * 2.2 - 6 * pe(s, 'apprentissage') + 5 * pe(s, 'salaire_minimum'); }
  function rdvDelay(s) { return 30 - 0.003 * lv(s, 'medecins') - 6 * lv(s, 'internat') - 20 * pe(s, 'hopital') + 40 * (oldShare(s) - (s.demo.old0 || oldShare(s))) + 40 * (1 - (s.svc ? s.svc.hopital : 1)); }
  function fossilShare(s) { return Math.max(0, 1 - s.eff.nucleaire - s.eff.renouvelables); }
  function taxGap(s) { const avg = NEIGHBORS.reduce((a, n) => a + (s.nb ? s.nb[n.id].tax : n.tax), 0) / NEIGHBORS.length; return polVal('impot_societes', s.pol.impot_societes) / 100 - avg; }
  const RISKS = [
    { id: 'emeutes', name: 'Émeutes urbaines', warn: 'Tensions dans les quartiers populaires', icon: 'securite', cd: 8, levers: ['police', 'apprentissage', 'logement_social'],
      text: 'après un fait divers, des nuits de violences embrasent les quartiers : voitures brûlées, commissariats attaqués.', fx: { securite: -0.05, cohesion: -0.04, confiance: -0.02, tourisme: -0.02 }, cost: 1,
      parts: s => [['Chômage des jeunes', (youthUnemp(s) - 17) * 0.025], ['Cohésion sociale', (0.5 - s.ind.cohesion) * 2], ['Égalité', (0.45 - s.ind.egalite) * 1.5], ['Confiance', (0.4 - s.ind.confiance)], ['Logement', (0.38 - s.ind.logement)], ['Police de proximité', -0.12 * lv(s, 'proximite')], ['Tension de fond', 0.15]] },
    { id: 'exode_soignants', name: 'Exode des soignants', warn: 'Les démissions se multiplient à l’hôpital', icon: 'hopital', cd: 8, levers: ['hopital'],
      text: 'des milliers d’infirmières et de médecins quittent l’hôpital public pour le privé ou l’étranger.', fx: { sante: -0.03 }, svc: { hopital: -0.06 },
      parts: s => [['État de l’hôpital', (1 - (s.svc ? s.svc.hopital : 1)) * 2.5], ['Délais pour voir un médecin', (rdvDelay(s) - 30) / 80], ['Colère des agents publics', Math.max(0, -(s.mood.fonctionnaires || 0)) * 0.5], ['Tension de fond', 0.1]] },
    { id: 'faillites', name: 'Vague de faillites', warn: 'La trésorerie des entreprises se tend', icon: 'entreprises', cd: 8, levers: ['aides_entreprises', 'finance', 'startups'],
      text: 'les défaillances d’entreprises s’enchaînent : sous-traitants, commerces, restaurants.', fx: { entreprises: -0.05, emploi: -0.03, economie: -0.02 },
      parts: s => [['Taux d’intérêt', (s.macro.cb - 0.02) * 8], ['Croissance', (0.45 - s.ind.economie) * 2], ['Solidité des banques', (0.5 - s.ind.finance) * 1.5], ['Tension de fond', 0.1]] },
    { id: 'fuite_cerveaux', name: 'Fuite des cerveaux', warn: 'Chercheurs et ingénieurs regardent ailleurs', icon: 'innovation', cd: 8, levers: ['universites', 'recherche', 'impot_revenu'],
      text: 'les meilleurs chercheurs et ingénieurs partent pour le Royaume-Uni ou les États-Unis.', fx: { innovation: -0.03, tech: -0.03, entreprises: -0.02 },
      parts: s => [['Décrochage dans la course à l’IA', s.ai && s.ai.rank0 ? (aiTier(s).tier.drain || 0) : 0], ['Innovation', (0.45 - s.ind.innovation) * 1.5], ['État des universités', (1 - (s.svc ? s.svc.universites : 1)) * 1.5], ['Impôt sur les hauts revenus', Math.max(0, s.pol.impot_revenu - 0.6) * 2], ['Numérique et IA', (0.45 - s.ind.tech)], ['Tension de fond', 0.1]] },
    { id: 'blackout', name: 'Coupures d’électricité', warn: 'Le réseau électrique sera juste cet hiver', icon: 'energie', cd: 4, season: 0, levers: ['nucleaire', 'renouvelables', 'adaptation'],
      text: 'une vague de froid et une production insuffisante : coupures tournantes dans plusieurs régions.', fx: { economie: -0.03, confiance: -0.04, industrie: -0.02, sante: -0.01 },
      parts: s => s.grid ? [['Marge de puissance en hiver', clamp((0.08 - gridState(s).margin) * 4, -0.3, 1)], ['Tension de fond', 0.05]] : [['Énergie abordable et sûre', (0.5 - s.ind.energie) * 2.5], ['Production d’électricité insuffisante', fossilShare(s) * 2], ['Dépendance au gaz de l’Orient', fossilShare(s) * Math.max(0, 0.6 - s.rel.orient) * 2], ['Stockage d’énergie', projectDone(s, 'stockage') ? -0.15 : 0], ['Marge de capacité en hiver', s.phys ? (s.phys.margin0 - winterMargin(s)) * 4 : 0], ['Tension de fond', 0.1]] },
    { id: 'fermetures', name: 'Fermetures d’usines en série', warn: 'Des plans sociaux se préparent dans l’industrie', icon: 'industrie', cd: 8, levers: ['aides_entreprises', 'automobile', 'protectionnisme'],
      text: 'trois grands groupes annoncent la fermeture de sites : des milliers d’emplois menacés dans le Nord et l’Est.', fx: { industrie: -0.04, emploi: -0.02 }, regTemp: { nord: -0.03, est: -0.03 },
      parts: s => [['Industrie', (0.4 - s.ind.industrie) * 2], ['Compétitivité', (0.45 - s.ind.competitivite) * 2], ['Prix de l’énergie', (0.55 - s.ind.energie) * 1.5], ['Automobile', (0.42 - s.ind.automobile)], ['Économie de nos voisins', s.nb ? -NEIGHBORS.reduce((a, n) => a + n.trade * (s.nb[n.id].eco - n.eco), 0) * 3 : 0], ['Tension de fond', 0.12]] },
    { id: 'flambee_alim', name: 'Flambée des prix alimentaires', warn: 'Récoltes et stocks en baisse', icon: 'agriculture', cd: 8, levers: ['agriculture', 'protectionnisme', 'adaptation'],
      text: 'les prix de l’alimentation bondissent de 10 % en quelques mois.', fx: { pouvoir_achat: -0.04 }, infl: 0.006,
      parts: s => [['Agriculture', (0.48 - s.ind.agriculture) * 2.5], ['Sécheresse récente', s.events && s.events.secheresse !== undefined && s.turn - s.events.secheresse <= 3 ? 0.25 : 0], ['Accords commerciaux suspendus', s.lev.accords === 2 ? 0.15 : 0], ['Tension de fond', 0.1]] },
    { id: 'scandale', name: 'Scandale politico-financier', warn: 'Des journalistes enquêtent sur des marchés publics', icon: 'anticorruption', cd: 12, low: 0.2, levers: ['anticorruption'],
      text: 'une enquête révèle des marchés truqués et des commissions occultes autour de proches du pouvoir.', fx: { confiance: -0.05 }, capital: -6, rival: 0.05,
      parts: s => [['Contrôles anticorruption', (0.35 - s.eff.anticorruption) * 1.5], ['Dépenses qui gonflent trop vite', overheat(s) * 0.5], ['Grands projets en cours', 0.04 * projectsRunning(s).length], ['Procédures de marchés allégées', (() => { const o = LEV.procedures && LEV.procedures.opts[s.lev.procedures]; return o && o.scand ? o.scand * s.levEff.procedures : 0; })()], ['Ministres peu loyaux', Object.values(s.cabinet).reduce((a, m) => a + Math.max(0, 0.5 - m.loyalty), 0) / Object.keys(s.cabinet).length * 0.6], ['Usure du pouvoir', Math.min(0.12, 0.006 * (s.turn - (s.leaderSince || 0)))], ['Ménage fait après le dernier scandale', s.events && s.events.scandale !== undefined ? -0.25 * clamp(1 - (s.turn - s.events.scandale) / 16, 0, 1) : 0], ['Tension de fond', 0.1]] },
    { id: 'fuite_capitaux', name: 'Fuite des capitaux', warn: 'Grandes fortunes et sièges sociaux tentés par le départ', icon: 'impot_fortune', cd: 8, levers: ['impot_fortune', 'impot_societes'],
      text: 'plusieurs grandes fortunes et deux sièges sociaux partent pour Londres et Francfort.', fx: { economie: -0.02, finance: -0.04, entreprises: -0.03 }, cost: 3,
      parts: s => [['Impôt sur la fortune', Math.max(0, s.eff.impot_fortune - 0.3) * 1.2], ['Impôt sur les sociétés', Math.max(0, s.pol.impot_societes - 0.55) * 1.5], ['Concurrence fiscale des voisins', Math.max(0, taxGap(s)) * 3], ['Note de la dette', s.macro.rating >= 3 ? 0.15 : 0], ['Tension de fond', 0.08]] },
    { id: 'banque', name: 'Crise bancaire', warn: 'Des banques fragilisées', icon: 'finance', cd: 12, levers: ['finance', 'urbanisme'], cycle: -0.15,
      text: 'une grande banque vacille, le crédit se tarit, l’État doit la renflouer.', fx: { economie: -0.06, entreprises: -0.08, confiance: -0.04, finance: -0.12 }, cost: s => 80 * (1.2 - s.ind.finance),
      parts: s => [['Solidité des banques', Math.max(0, 0.5 - s.ind.finance) * 2], ['Banque Hexagone fragilisée', s.firms ? (f => f && !f.dead && f.stage !== 'foreign' ? Math.max(0, 0.4 - f.h) * 1.2 : 0)(s.firms.find(x => x.id === 'hexabank')) : 0], ['Bulle immobilière', Math.max(0, housingReal(s) / 100 - 1) * 1.2], ['Remontée des taux', s.macro.cb > (s.macro.cbPrev || 0.02) + 0.004 ? 0.15 : 0], ['Tension de fond', 0.05]] },
    { id: 'attentat', name: 'Attentat', warn: 'La menace terroriste est élevée', icon: 'surveillance', cd: 6, bg: 0.004, levers: ['surveillance', 'defense'], rally: 0.02,
      text: 'une attaque terroriste endeuille le pays. Le pays fait bloc, mais demande des comptes.', fx: { securite: -0.04, cohesion: -0.02, tourisme: -0.06 },
      parts: s => [['Renseignement', -0.6 * pe(s, 'surveillance')], ['Cohésion sociale', -0.5 * dI(s, 'cohesion')], ['Soldats engagés à l’étranger', 0.02 * lv(s, 'opex')], ['Tensions au Moyen-Orient et au Sahel', -0.3 * (s.rel.sud - (s.macro.relSud0 ?? 0.5))], ['Défense', -0.15 * pe(s, 'defense')], ['Menace de fond', 0.38]] },
    { id: 'cyber', name: 'Cyberattaque majeure', warn: 'Des systèmes publics vulnérables', icon: 'tech', cd: 4, bg: 0.004, levers: ['surveillance', 'numerique', 'tech'],
      text: 'un rançongiciel paralyse des hôpitaux et des administrations.', fx: { economie: -0.01, sante: -0.015, confiance: -0.01 }, cost: 1,
      parts: s => [['Cyberdéfense, cloud, satellites', -0.6 * cyberShield(s)], ['Sécurité des systèmes de l’État (État numérique)', -0.5 * pe(s, 'numerique')], ['Diffusion de l’IA et du numérique', 0.6 * ((s.macro.ai ?? 0.15) - 0.15) + 0.15 * dI(s, 'tech')], ['Menace de fond', 0.27]] },
    { id: 'territoires', side: 1101, name: 'Colère des territoires oubliés', warn: 'Les villes moyennes et les campagnes se sentent abandonnées', icon: 'ruraux', cd: 14, levers: ['transports', 'hopital', 'taxe_carbone'],
      text: 'ronds-points occupés, préfectures assiégées : les territoires dénoncent fermetures de services, carburant hors de prix et mépris de la capitale.', fx: { confiance: -0.02, cohesion: -0.015 },
      parts: s => [['Carburant cher', Math.max(0, (s.oil ?? 75) - 85) / 60 + 0.6 * Math.max(0, pe(s, 'taxe_carbone'))], ['Délais pour voir un médecin', Math.max(0, rdvDelay(s) - 32) / 40], ['Services publics dégradés', (1 - (s.svc ? Math.min(s.svc.hopital, s.svc.ecoles || 1) : 1)) * 2], ['Colère des ruraux', Math.max(0, -(s.mood.ruraux || 0)) * 0.8], ['Pouvoir d’achat', Math.max(0, 0.45 - s.ind.pouvoir_achat) * 1.5]] },
    { id: 'revolte_fiscale', side: 1102, name: 'Révolte fiscale', warn: 'Le ras-le-bol fiscal monte chez les classes moyennes', icon: 'impot_revenu', cd: 16, levers: ['impot_revenu', 'tva', 'fonction_publique'],
      text: 'pétitions géantes, manifestations de contribuables : les classes moyennes refusent de payer davantage pour des services qui se dégradent.', fx: { confiance: -0.025, economie: -0.005 },
      parts: s => { const pr = finances(s).revenue / s.gdp, p0 = s.fig0 && s.fig0.prelevements != null ? s.fig0.prelevements / 100 : pr; return [['Hausse des prélèvements', Math.max(0, pr - p0) * 12], ['Pouvoir d’achat', Math.max(0, 0.45 - s.ind.pouvoir_achat) * 1.5], ['Services publics dégradés', (1 - (s.svc ? s.svc.hopital : 1)) * 1.5], ['Humeur des classes moyennes', Math.max(0, -(s.mood.classeMoyenne || 0)) * 0.8]]; } }
  ];
  const RISK = Object.fromEntries(RISKS.map(r => [r.id, r]));
  // cellule de crise : chaque crise appelle une réponse ; chaque réponse a des suites (elle change le risque d'autres crises)
  const CRESP = {
    emeutes: [{ l: 'Fermeté : renforts de police et couvre-feu', fx: { securite: 0.02, cohesion: -0.02, libertes: -0.015 }, grp: { conservateurs: 0.04, retraites: 0.03, jeunes: -0.04, progressistes: -0.04 }, chain: [['emeutes', -0.12, 6], ['attentat', 0.03, 6]] },
      { l: 'Apaisement : plan d’urgence pour les quartiers', money: 3, fx: { cohesion: 0.02, egalite: 0.005 }, grp: { jeunes: 0.03, precaires: 0.03, conservateurs: -0.03 }, chain: [['emeutes', -0.25, 10]] },
      { l: 'Laisser passer l’orage', fx: { confiance: -0.02 }, grp: { conservateurs: -0.03 }, chain: [['emeutes', 0.15, 6]] }],
    exode_soignants: [{ l: 'Primes et recrutements d’urgence', money: 2.5, fx: { sante: 0.01 }, grp: { fonctionnaires: 0.04, retraites: 0.02 }, chain: [['exode_soignants', -0.3, 10]] },
      { l: 'Réquisitions et heures supplémentaires obligatoires', fx: { sante: 0.005 }, grp: { fonctionnaires: -0.05 }, chain: [['exode_soignants', 0.12, 8]] },
      { l: 'Ne rien changer', fx: { sante: -0.01 }, grp: { retraites: -0.03 }, chain: [['exode_soignants', 0.1, 6], ['territoires', 0.08, 8]] }],
    faillites: [{ l: 'Prêts garantis par l’État', money: 4, fx: { entreprises: 0.02 }, grp: { entrepreneurs: 0.04 }, chain: [['faillites', -0.2, 8], ['banque', 0.05, 8]] },
      { l: 'Report des charges sociales', money: 1.5, fx: { entreprises: 0.01 }, grp: { entrepreneurs: 0.02 }, chain: [['faillites', -0.1, 6]] },
      { l: 'Laisser le marché faire le tri', fx: { emploi: -0.01 }, grp: { ouvriers: -0.03, entrepreneurs: -0.02 }, chain: [['banque', 0.1, 8], ['fermetures', 0.08, 8]] }],
    fuite_cerveaux: [{ l: 'Chaires d’excellence et salaires alignés', money: 1, fx: { innovation: 0.01 }, grp: { progressistes: 0.02 }, chain: [['fuite_cerveaux', -0.25, 12]] },
      { l: 'Campagne de retour des expatriés', money: 0.3, fx: { innovation: 0.004 }, chain: [['fuite_cerveaux', -0.1, 8]] },
      { l: 'Ne rien faire', fx: { tech: -0.01 }, chain: [['fuite_cerveaux', 0.1, 8]] }],
    blackout: [{ l: 'Appel national à la sobriété', fx: { economie: -0.005 }, grp: { ecologistes: 0.02, entrepreneurs: -0.02 }, chain: [['blackout', -0.2, 4]] },
      { l: 'Acheter de l’électricité à prix d’or', money: 2, fx: { energie: 0.01 }, chain: [['blackout', -0.12, 4]] },
      { l: 'Délester par roulement', fx: { confiance: -0.02, industrie: -0.01 }, grp: { ruraux: -0.03 }, chain: [['blackout', 0.05, 4], ['territoires', 0.06, 6]] }],
    fermetures: [{ l: 'Entrée de l’État au capital', money: 3, fx: { industrie: 0.01 }, grp: { ouvriers: 0.04, entrepreneurs: -0.03 }, chain: [['fermetures', -0.2, 10]] },
      { l: 'Plan de reconversion des salariés', money: 1, fx: { emploi: 0.005 }, grp: { ouvriers: 0.01 }, chain: [['fermetures', -0.05, 6]] },
      { l: 'Laisser fermer', fx: { industrie: -0.01 }, grp: { ouvriers: -0.05 }, chain: [['territoires', 0.12, 8], ['emeutes', 0.04, 6]] }],
    flambee_alim: [{ l: 'Chèque alimentaire aux plus modestes', money: 3, fx: { pouvoir_achat: 0.015 }, grp: { precaires: 0.04, familles: 0.02 } },
      { l: 'Bloquer les prix en rayon', fx: { pouvoir_achat: 0.01, agriculture: -0.02 }, grp: { familles: 0.03, ruraux: -0.04 }, chain: [['territoires', 0.1, 8]] },
      { l: 'Laisser les prix s’ajuster', fx: { pouvoir_achat: -0.01 }, grp: { precaires: -0.04, familles: -0.03 }, chain: [['revolte_fiscale', 0.05, 6]] }],
    scandale: [{ l: 'Exiger la démission des mis en cause', fx: { confiance: 0.02 }, capital: -2, chain: [['scandale', -0.15, 12]] },
      { l: 'Commission d’enquête indépendante', fx: { confiance: 0.01 }, chain: [['scandale', -0.08, 8]] },
      { l: 'Nier et attaquer la presse', fx: { confiance: -0.02, libertes: -0.01 }, grp: { progressistes: -0.04 }, chain: [['scandale', 0.2, 8]] }],
    fuite_capitaux: [{ l: 'Concession fiscale aux grandes fortunes', fx: { finance: 0.01 }, grp: { entrepreneurs: 0.04, progressistes: -0.04, ouvriers: -0.02 }, chain: [['fuite_capitaux', -0.25, 10]] },
      { l: 'Taxe de sortie sur les exilés fiscaux', fx: { egalite: 0.005 }, grp: { progressistes: 0.03, entrepreneurs: -0.04 }, chain: [['fuite_capitaux', 0.05, 6]] },
      { l: 'Ne rien faire', fx: { entreprises: -0.01 }, chain: [['fuite_capitaux', 0.08, 6]] }],
    banque: [{ l: 'Renflouer sans conditions', money: 10, fx: { finance: 0.04, confiance: 0.005 }, grp: { ouvriers: -0.03, progressistes: -0.02 }, chain: [['banque', -0.25, 12]] },
      { l: 'Nationaliser temporairement', money: 6, fx: { finance: 0.03 }, grp: { entrepreneurs: -0.04, ouvriers: 0.02 }, chain: [['banque', -0.2, 12]] },
      { l: 'Laisser faillir', fx: { economie: -0.03, finance: -0.03 }, grp: { retraites: -0.05 }, chain: [['faillites', 0.2, 8]] }],
    attentat: [{ l: 'Appel à l’union nationale', fx: { cohesion: 0.02 }, grp: { progressistes: 0.02, conservateurs: 0.02 } },
      { l: 'Lois d’exception', fx: { securite: 0.02, libertes: -0.03 }, grp: { conservateurs: 0.05, progressistes: -0.05 }, chain: [['attentat', -0.1, 8]] },
      { l: 'Réponse mesurée, renseignement renforcé', money: 0.5, fx: { securite: 0.01 }, chain: [['attentat', -0.06, 8]] }],
    cyber: [{ l: 'Plan d’urgence de cyberdéfense', money: 1, fx: { tech: 0.005 }, chain: [['cyber', -0.3, 8]] },
      { l: 'Payer la rançon en secret', money: 0.2, fx: { confiance: -0.01 }, chain: [['cyber', 0.15, 6]] },
      { l: 'Ne rien changer', chain: [['cyber', 0.1, 6]] }],
    territoires: [{ l: 'Chèque carburant et transport', money: 2, fx: { pouvoir_achat: 0.01 }, grp: { ruraux: 0.05, ecologistes: -0.03 }, chain: [['territoires', -0.15, 8]] },
      { l: 'Rouvrir des services publics de proximité', money: 3, fx: { cohesion: 0.02 }, grp: { ruraux: 0.04, retraites: 0.02 }, chain: [['territoires', -0.3, 12]] },
      { l: 'Fermeté face aux blocages', fx: { securite: 0.01, confiance: -0.02 }, grp: { conservateurs: 0.02, ruraux: -0.05 }, chain: [['territoires', 0.1, 6], ['emeutes', 0.05, 6]] }],
    revolte_fiscale: [{ l: 'Geler les hausses d’impôts', fx: { pouvoir_achat: 0.005 }, grp: { classeMoyenne: 0.05 }, chain: [['revolte_fiscale', -0.3, 12]] },
      { l: 'Grand débat national sur les dépenses', fx: { confiance: 0.01 }, grp: { classeMoyenne: 0.02 }, chain: [['revolte_fiscale', -0.12, 8]] },
      { l: 'Maintenir le cap', fx: { confiance: -0.02 }, grp: { classeMoyenne: -0.04 }, chain: [['revolte_fiscale', 0.1, 6], ['fuite_capitaux', 0.05, 6]] }]
  };
  function riskMods(s, id) { return (s.riskMod || []).filter(m => m.id === id && m.until > s.turn); }
  function crisisDecide(s, idx, auto) {
    const C = s.crisisCall; if (!C) return { ok: false }; const O = (CRESP[C.id] || [])[idx]; s.crisisCall = null; if (!O) return { ok: false };
    Object.entries(O.fx || {}).forEach(([k, v]) => { if (s.ind[k] != null) s.ind[k] = clamp(s.ind[k] + v, 0.01, 0.99); });
    Object.entries(O.grp || {}).forEach(([g, v]) => { s.moodTemp[g] = (s.moodTemp[g] || 0) + v; });
    if (O.money) s.debt += O.money * (s.gdp / GDP0);
    if (O.capital) s.capital = clamp(s.capital + O.capital, 0, CAP_MAX);
    (O.chain || []).forEach(([id, v, t]) => { (s.riskMod = s.riskMod || []).push({ id, v, until: s.turn + t, label: `${RISK[C.id].name} : ${O.l.charAt(0).toLowerCase() + O.l.slice(1)}` }); });
    s.riskMod = (s.riskMod || []).filter(m => m.until > s.turn);
    (s.crisisLog = s.crisisLog || []).unshift({ turn: s.turn, id: C.id, choice: O.l, auto: !!auto }); s.crisisLog = s.crisisLog.slice(0, 12);
    log(s, auto ? 'crise' : 'info', `${RISK[C.id].name} : ${auto ? 'faute de décision, ' : ''}${O.l.charAt(0).toLowerCase() + O.l.slice(1)}.`);
    return { ok: true };
  }
  function crisisStats(s) {
    const C = s.crisisCall; if (!C) return null; const R = RISK[C.id];
    return { ...C, name: R.name, icon: R.icon, text: R.text, levers: R.levers, opts: (CRESP[C.id] || []).map((O, i) => ({ i, label: O.l, money: O.money ? O.money * (s.gdp / GDP0) : 0, fx: fxToFigs(s, O.fx || {}), grp: Object.entries(O.grp || {}).map(([g, v]) => ({ id: g, name: GRP[g] ? GRP[g].name : g, v })), capital: O.capital || 0, chain: (O.chain || []).map(([id, v, t]) => ({ id, name: RISK[id].name, v, t })) })) };
  }
  function riskOf(s, R) {
    const parts = R.parts(s).concat(zRiskParts(s, R.id)).concat(riskMods(s, R.id).map(m => ['Suite : ' + m.label, m.v])).filter(p => Math.abs(p[1]) > 1e-4).map(([label, value]) => ({ label, value }));
    const risk = clamp(parts.reduce((a, p) => a + p.value, 0), 0, 1);
    const p = Math.max(R.bg || 0, R.low !== undefined ? clamp(0.25 * (risk - R.low), 0, 0.15) : risk >= 0.45 ? Math.min(0.25, 0.5 * (risk - 0.4)) : 0);
    return { id: R.id, name: R.name, warn: R.warn, icon: R.icon, risk, p, parts, levers: R.levers, level: risk >= 0.5 ? 'alerte' : risk >= 0.35 ? 'signal' : 'calme' };
  }
  function risksAll(s) { return RISKS.map(R => riskOf(s, R)); }
  // ce que produirait l'événement, traduit dans les chiffres du pays
  function fxToFigs(s, fx) {
    return Object.entries(fx || {}).map(([k, v]) => { const f = FIGS.find(x => x.ind === k && x.b); return f ? { id: f.id, label: f.label, unit: f.unit, dec: f.dec, good: f.good, delta: v * f.b } : null; }).filter(Boolean);
  }
  function riskImpact(s, id) { const R = RISK[id]; const fx = typeof R.fx === 'function' ? R.fx(s) : R.fx; return { figs: fxToFigs(s, fx), cost: typeof R.cost === 'function' ? R.cost(s) : (R.cost || 0), extra: [R.capital ? `${R.capital} de capital politique` : '', R.svc ? 'services publics affaiblis' : '', R.infl ? 'inflation en hausse' : '', R.cycle ? 'récession' : ''].filter(Boolean) }; }

  // --------------------------------------------------------------------------- pays voisins
  function govLabel(ideo) {
    if (ideo.social > 0.55) return ideo.econ > 0.2 ? 'droite nationaliste' : 'populiste';
    if (ideo.eco > 0.6) return 'écologiste';
    return ideo.econ < -0.35 ? 'gauche' : ideo.econ < -0.1 ? 'centre gauche' : ideo.econ < 0.15 ? 'centre' : ideo.econ < 0.4 ? 'centre droit' : 'droite libérale';
  }
  function neighborsInit(s) {
    s.nb = {};
    const pos = govPosition(s);
    NEIGHBORS.forEach(n => { s.nb[n.id] = { eco: n.eco, ideo: { ...n.ideo }, gov: govLabel(n.ideo), nextElec: 4 + Math.floor(rand(s) * 14), rel: clamp(0.5 + 0.35 * similarity(n.ideo, pos), 0.1, 0.9), migr: n.migr, tax: n.tax, shock: 0 }; });
    s.nb0 = JSON.parse(JSON.stringify(s.nb)); s.taxGap0 = taxGap(s);
  }
  function neighborsTurn(s, report) {
    if (!s.nb) return;
    const pos = govPosition(s);
    NEIGHBORS.forEach(n => {
      const x = s.nb[n.id];
      x.shock *= 0.75;
      const r = rand(s);
      if (r < 0.025) { x.shock -= 0.08; log(s, 'info', `${n.name} entre en récession : vos exportations vers ce pays reculent.`); }
      else if (r < 0.04) { x.shock += 0.05; log(s, 'bonus', `${n.name} connaît une forte reprise : ses commandes repartent.`); }
      x.eco = clamp(x.eco + (n.eco + 0.12 * s.macro.cycle + x.shock - x.eco) * 0.25, 0.1, 0.9);
      if (s.turn >= x.nextElec) {
        const lose = x.eco < n.eco - 0.02 ? 0.7 : 0.35;
        if (rand(s) < lose) {
          const pop = rand(s) < 0.25;
          x.ideo = pop ? { econ: clamp(x.ideo.econ + gauss(s) * 0.3, -1, 1), social: 0.7, eco: -0.2 } : { econ: clamp(-Math.sign(x.ideo.econ || 0.1) * (0.15 + 0.4 * rand(s)), -1, 1), social: clamp(gauss(s) * 0.3, -0.8, 0.5), eco: clamp(0.3 + gauss(s) * 0.3, -0.5, 0.9) };
          x.gov = govLabel(x.ideo);
          x.migr = clamp(0.3 + 0.5 * Math.max(0, x.ideo.social) + 0.1 * rand(s), 0.2, 0.95);
          x.tax = clamp(n.tax - 0.06 * x.ideo.econ, 0.15, 0.4);
          log(s, 'election', `Élections en ${n.name} : un gouvernement ${x.gov} prend le pouvoir.${pop ? ' Il promet de fermer les frontières.' : ''}`);
          (report.events = report.events || []).push({ kind: 'nb_' + n.id, title: `Alternance en ${n.name}`, text: `Un gouvernement ${x.gov} prend le pouvoir.`, cost: 0, good: true });
        } else log(s, 'election', `Élections en ${n.name} : le gouvernement ${x.gov} est reconduit.`);
        x.nextElec = s.turn + 16 + Math.floor(rand(s) * 4);
      }
      const t = clamp(0.5 + 0.35 * similarity(x.ideo, pos) - (n.union && s.rel.union < 0.35 ? 0.05 : 0) + (s.eu ? 0.03 * (s.eu.favor[n.id] || 0) - ((EU_BIG[n.realId] || {}).frugal || 0) * (s.eu.edp ? 0.08 : 0) : 0), 0.05, 0.95);
      x.rel = clamp(x.rel + (t - x.rel) * 0.08, 0, 1);
    });
    // des voisins qui ferment leurs frontières détournent les arrivées vers nous
    s.nbMigr = NEIGHBORS.reduce((a, n) => a + (s.nb[n.id].migr - s.nb0[n.id].migr) * (n.id === 'albion' ? 0.25 : 0.4), 0);
  }
  function elecFlows(s) {
    if (s.grid && s.grid.share0) { const G = gridState(s); return { surplus: (G.prodTot - G.D) / G.D, need: 0, vol: G.exp / G.D, revenue: G.expMd, imp: G.impMd, G }; }
    const sc = s.gdp / GDP0;
    const surplus = s.eff.nucleaire + s.eff.renouvelables - 1 + 0.05 * (s.levEff.prolongation || 0) + (projectDone(s, 'reacteurs') ? 0.08 : 0) + (projectDone(s, 'stockage') ? 0.03 : 0);
    // les voisins achètent ce qui leur manque, et davantage si votre électricité est abondante et bon marché
    const need = NEIGHBORS.reduce((a, n) => a + Math.max(0, -(n.elec) + 0.1 * ((s.nb ? s.nb[n.id].eco : n.eco) - n.eco)), 0) + 0.12 * clamp(surplus, 0, 1);
    const vol = clamp(Math.min(surplus, need), 0, 0.3);
    return { surplus, need, vol, revenue: 120 * vol * sc };
  }
  function neighborStats(s) {
    return NEIGHBORS.map(n => ({ ...n, st: s.nb ? s.nb[n.id] : null, st0: s.nb0 ? s.nb0[n.id] : null }));
  }

  // --------------------------------------------------------------------------- puissances économiques
  function worldInit(s) { s.world = Object.fromEntries(WORLD.map(w => [w.id, w.gdp])); s.rank0 = worldRanking(s).find(r => r.me).rank; s.clubRank = (CUR && CUR.g7) ? Math.max(7, s.rank0) : 7; s.inClub = s.rank0 <= s.clubRank; }
  function worldTurn(s, report) {
    if (!s.world) return worldInit(s);
    WORLD.forEach(w => {
      let g;
      if (w.nb) { const n = s.nb ? s.nb[w.nbId || w.id] : null; const N = NEIGHBORS.find(x => x.id === (w.nbId || w.id)); g = 0.012 + (n ? (n.eco - N.eco) * 0.12 : 0); }
      else g = w.g + 0.01 * s.macro.cycle - (w.id === 'chine' ? Math.min(0.018, 0.0004 * s.turn) : w.id === 'inde' ? Math.min(0.015, 0.0003 * s.turn) : 0);
      { const A = s.wp && WPA.find(x => (x.pid && PW_ACT[x.pid] && PW_ACT[x.pid].wid === w.id) || x.id === w.id || (x.id === 'ru' && (w.id === 'royaumeuni' || w.id === 'albion'))); if (A) { const E = wpEffects(s, A.id), c = wpComp(s, A.id); g += clamp(E.them.market * 4 / Math.max(0.05, c.market), -0.03, 0.02); } }
      s.world[w.id] *= 1 + (g + 0.02) / 4; (s.worldG = s.worldG || {})[w.id] = g + 0.02;
    });
    const me = worldRanking(s).find(r => r.me), club = me.rank <= (s.clubRank || 7);
    if (club !== s.inClub && !s.forecast) {
      s.inClub = club;
      if (club) { s.ind.confiance = clamp(s.ind.confiance + 0.02, 0, 1); log(s, 'bonus', `Le pays rejoint le club des sept premières puissances économiques (${me.rank}e mondial).`); (report.events = report.events || []).push({ kind: 'club_in', title: 'Club des grandes puissances', text: `Le pays remonte au ${me.rank}e rang mondial.`, cost: 0, good: true }); }
      else { s.ind.confiance = clamp(s.ind.confiance - 0.03, 0, 1); if (s.rival) s.rival.infl = clamp(s.rival.infl + 0.05, 0, 1); log(s, 'crise', `Déclassement : le pays sort du club des sept premières puissances économiques (${me.rank}e mondial). L’opposition parle de déclin.`); (report.events = report.events || []).push({ kind: 'club_out', title: 'Déclassement', text: `Le pays tombe au ${me.rank}e rang mondial et perd sa place au sommet des grandes puissances.`, cost: 0 }); }
    }
    // sommet annuel des grandes puissances
    if (club && s.turn % 4 === 0 && !s.forecast) { s.capital = clamp(s.capital + 2, 0, CAP_MAX); POWERS.forEach(p => { s.rel[p.id] = clamp(s.rel[p.id] + 0.02, 0, 1); }); log(s, 'bonus', 'Sommet des grandes puissances : votre voix compte, vos relations s’améliorent.'); }
  }
  function worldRanking(s) {
    const list = WORLD.map(w => ({ id: w.id, name: w.name, gdp: s.world ? s.world[w.id] : w.gdp, base: w.gdp }));
    list.push({ id: 'moi', name: countryName(), gdp: s.gdp, base: s.gdp0 || s.gdp, me: true });
    return list.sort((a, b) => b.gdp - a.gdp).map((x, i) => ({ ...x, rank: i + 1, growth: x.gdp / x.base - 1 }));
  }
  // rattraper le pays juste devant : l'écart, les rythmes, le temps qu'il faudrait
  function worldCatch(s) {
    const R = worldRanking(s), me = R.find(r => r.me), up = R[me.rank - 2]; if (!up) return null;
    const h = s.history.filter(x => x.gdp), back = h.length >= 5 ? h[h.length - 5].gdp : h.length ? h[0].gdp : s.gdp, span = h.length >= 5 ? 1 : Math.max(0.25, h.length / 4);
    const myG = Math.pow(s.gdp / back, 1 / span) - 1, theirG = (s.worldG || {})[up.id] ?? 0.04;
    const years = myG > theirG ? Math.log(up.gdp / s.gdp) / Math.log((1 + myG) / (1 + theirG)) : null;
    return { up, gap: up.gdp - s.gdp, myG, theirG, years };
  }
  function myRank(s) { return worldRanking(s).find(r => r.me).rank; }

  // --------------------------------------------------------------------------- votre programme, chiffré et jugé
  // pendant la campagne, vous retenez jusqu'à cinq mesures ; la Cour des comptes juge leur financement ;
  // réélu, le programme devient le mandat : le tenir ou non pèse à l'élection suivante
  const PROG_MAX = 5;
  function issueOfPolicy(p) {
    const fx = p.fx || {}; let best = null, bw = 0.001;
    ISSUES.forEach(I_ => { const w = I_.inds.reduce((a, k) => a + Math.abs(fx[k] || 0), 0); if (w > bw) { bw = w; best = I_.id; } });
    return best || (p.revenue ? 'dette' : null);
  }
  let progCache = null;
  function programCands(s) {
    const key = s.turn + ':' + s.partyId + ':' + POLICIES.map(p => s.pol[p.id]).join(',');
    if (progCache && progCache.key === key) return progCache.v;
    const sc = s.gdp / GDP0, pollNow = poll(s).value, out = [];
    POLICIES.forEach(p => {
      const id = partyIdeal(s, p.id, s.partyId);
      if (!id || Math.abs(id.level - s.pol[p.id]) < 0.1) return;
      const to = clamp(Math.round((s.pol[p.id] + clamp(id.level - s.pol[p.id], -0.3, 0.3)) * 10) / 10, 0, 1);
      if (Math.abs(to - s.pol[p.id]) < 0.05) return;
      const g = grpImpact(s, p.id, to);
      const m2 = { ...s.mood }; Object.entries(g).forEach(([k, v]) => { m2[k] = clamp(m2[k] + v, -1, 1); });
      const gain = poll(s, m2).value - pollNow;
      const money = p.cost ? -p.cost * (to - s.pol[p.id]) * sc : p.revenue ? p.revenue * (to - s.pol[p.id]) * Math.pow(sc, 1.15) : 0;
      out.push({ pid: p.id, from: s.pol[p.id], to, grp: g, gain, money, issue: issueOfPolicy(p) });
    });
    const v = out.sort((a, b) => b.gain - a.gain).slice(0, 10);
    progCache = { key, v };
    return v;
  }
  function programToggle(s, pid) {
    if (!inCampaign(s)) return { ok: false, error: 'Le programme se construit pendant la campagne.' };
    s.program = s.program || { items: [] };
    if (s.program.items.some(i => i.pid === pid)) s.program.items = s.program.items.filter(i => i.pid !== pid);
    else {
      if (s.program.items.length >= PROG_MAX) return { ok: false, error: `Cinq mesures au plus : un programme lisible convainc davantage.` };
      const c = programCands(s).find(x => x.pid === pid); if (!c) return { ok: false };
      s.program.items.push({ ...c });
    }
    s.mood = moods(s).m; s.poll = poll(s).value;
    return { ok: true };
  }
  function programJudge(s, items) {
    const sc = s.gdp / GDP0, cost = -items.reduce((a, x) => a + x.money, 0);
    const def = -(s.lastBalance || 0) / s.gdp;
    const room = Math.max(0, sc * (15 - 600 * Math.max(0, def - 0.03)));
    const cred = clamp(1 - Math.max(0, cost - room) / (40 * sc), 0.1, 1);
    const cdc = inst().cdc;
    const verdict = !items.length ? 'Aucune mesure retenue' : cred > 0.85 ? `${cdc} : chiffrage crédible` : cred > 0.5 ? `${cdc} : ${Math.round(cost - room)} Md€ par an sans financement` : `${cdc} : programme irréaliste, ${Math.round(cost - room)} Md€ par an non financés`;
    return { cost, room, cred, verdict };
  }
  function programStats(s) {
    const items = (s.program && s.program.items) || [];
    return { items, ...programJudge(s, items), max: PROG_MAX };
  }
  function mandateStatus(s) {
    return ((s.mandate && s.mandate.items) || []).map(i => ({ ...i, kept: Math.abs(s.pol[i.pid] - i.to) <= Math.abs(i.to - i.from) / 2 + 1e-9 }));
  }
  function programMoodParts(s, parts) {
    if (!s.program || !s.program.items.length || !inCampaign(s)) return;
    const J = programJudge(s, s.program.items), k = 0.45 * (0.4 + 0.6 * J.cred);
    s.program.items.forEach(i => Object.entries(i.grp).forEach(([gid, v]) => { if (parts[gid]) parts[gid].push({ kind: 'program', id: i.pid, label: 'Votre programme : ' + POL[i.pid].name, value: v * k }); }));
    if (J.cred < 0.6) ['entrepreneurs', 'retraites', 'classeMoyenne'].forEach(gid => { if (parts[gid]) parts[gid].push({ kind: 'program', label: 'Programme jugé mal financé', value: -0.05 * (0.6 - J.cred) / 0.5 }); });
  }
  // débats thématiques : les grandes préoccupations des électeurs, votre bilan, votre programme et celui d'en face
  const ISSUE_Q = {
    pouvoir_achat: '« Des millions de ménages n’arrivent plus à boucler leurs fins de mois. Que leur proposez-vous ? »',
    emploi: '« Fermetures d’usines, chômage des jeunes : quelle est votre réponse ? »',
    securite: '« L’insécurité est la première inquiétude de nombreux électeurs. Que ferez-vous ? »',
    sante: '« Déserts médicaux, urgences saturées : comment soigner tout le monde ? »',
    environnement: '« Sécheresses, canicules, inondations : faut-il accélérer la transition, quitte à demander des efforts ? »',
    immigration: '« Faut-il réduire l’immigration, et comment réussir l’intégration ? »',
    dette: '« La dette atteint des sommets. Allez-vous augmenter les impôts ou couper dans les dépenses ? »',
    logement: '« Se loger coûte de plus en plus cher. Que comptez-vous faire ? »',
    education: '« Le niveau scolaire baisse et les enseignants manquent. Comment redresser l’école ? »',
    inegalites: '« Les écarts de richesse se creusent. Faut-il les réduire, et comment ? »'
  };
  const DEB_OF = { environnement: 'climat', sante: 'services', education: 'services', emploi: 'pouvoir_achat', inegalites: 'pouvoir_achat', logement: 'services' };
  function issueTrend(s, I_) {
    const ref = s.termInd || s.indStart;
    if (!I_.inds.length) return -((s.debt / s.gdp) - (s.termDebt ?? s.debtRatio0 ?? s.debt / s.gdp)) * 1.5;
    return I_.inds.reduce((a, k) => a + (s.ind[k] - (ref[k] ?? s.ind[k])), 0) / I_.inds.length;
  }
  function startDebate(s) {
    const top = Object.entries(s.sal || {}).filter(([id]) => ISSUE[id]).sort((a, b) => b[1] - a[1]).map(x => x[0]).slice(0, 3);
    while (top.length < 3) { const id = ISSUES.find(i => !top.includes(i.id)).id; top.push(id); }
    const pr = programStats(s), opp = s.opposition && s.opposition.program, me = pty(s, s.partyId).ideo, gov = govPosition(s);
    const qs = top.map(iid => {
      const I_ = ISSUE[iid], ans = [], tr = issueTrend(s, I_);
      ans.push({ kind: 'bilan', label: 'Défendre votre bilan', hint: tr > 0.01 ? 'les chiffres vous donnent raison' : tr < -0.01 ? 'les chiffres se sont dégradés' : 'des chiffres stables', base: clamp(tr * 12, -0.8, 0.8) });
      const mine = pr.items.find(x => x.issue === iid);
      if (mine) ans.push({ kind: 'mesure', pid: mine.pid, label: `Présenter votre mesure : ${POL[mine.pid].name}, ${fmtPol(mine.pid, mine.from)} → ${fmtPol(mine.pid, mine.to)}`, hint: pr.cred > 0.85 ? 'chiffrée et jugée crédible' : 'son financement est contesté', base: 0.3 + 6 * mine.gain + 0.6 * (pr.cred - 0.6) });
      if (opp) { const theirs = opp.items.find(x => issueOfPolicy(POL[x.pid]) === iid); ans.push({ kind: 'attaque', label: theirs ? `Attaquer leur proposition : ${POL[theirs.pid].name}` : 'Attaquer le programme adverse', hint: opp.cred < 0.5 ? 'jugé irréaliste par les experts' : opp.cred < 0.85 ? 'financement flou' : 'leur chiffrage est solide', base: 0.8 * (0.7 - opp.cred) + (theirs ? 0.1 : -0.05) }); }
      const Dq = DEB[iid] || DEB[DEB_OF[iid]];
      if (Dq) { const a = [...Dq.answers].sort((x, y) => similarity(y.ideo, me) - similarity(x.ideo, me))[0]; ans.push({ kind: 'ideo', label: a.label, ideo: a.ideo, hint: 'un discours de conviction', base: 0.6 * similarity(a.ideo, me) + 0.4 * similarity(a.ideo, gov) }); }
      return { issue: iid, q: ISSUE_Q[iid] || `« ${I_.name} : que proposez-vous ? »`, answers: ans };
    });
    s.debate = { themed: true, qs, i: 0, score: 0, answers: [] };
  }
  function answerDebate(s, k) {
    const d = s.debate;
    if (!d) return null;
    const q = d.qs[d.i], a = q && q.answers[k];
    if (!a) return null;
    const perf = a.base + gauss(s) * 0.15;
    if (a.kind === 'ideo') GROUPS.forEach(g => { s.moodTemp[g.id] = (s.moodTemp[g.id] || 0) + 0.045 * similarity(g.ideo, a.ideo); });
    else if (a.kind === 'mesure') { const it = (s.program ? s.program.items : []).find(x => x.pid === a.pid); if (it) Object.entries(it.grp).forEach(([gid, v]) => { s.moodTemp[gid] = (s.moodTemp[gid] || 0) + 0.4 * v; }); }
    else if (a.kind === 'bilan') { const inds = ISSUE[q.issue].inds; GROUPS.forEach(g => { const w = inds.reduce((x, id) => x + (g.w[id] || 0), 0); if (w) s.moodTemp[g.id] = (s.moodTemp[g.id] || 0) + 0.04 * perf * w; }); }
    d.score += perf;
    d.answers.push({ q: q.issue, a: k, perf, kind: a.kind });
    d.i++;
    if (d.i >= d.qs.length) {
      const verdict = d.score > 0.6 ? 'won' : d.score < 0 ? 'lost' : 'draw';
      const bonus = verdict === 'won' ? 0.035 : verdict === 'lost' ? -0.035 : 0;
      if (bonus) GROUPS.forEach(g => { s.moodTemp[g.id] = (s.moodTemp[g.id] || 0) + bonus; });
      s.debateResult = { score: d.score, verdict, turn: s.turn, answers: d.answers };
      log(s, 'event', verdict === 'won' ? 'Débat télévisé : les sondages vous donnent vainqueur.' : verdict === 'lost' ? 'Débat télévisé : votre adversaire a dominé l’échange.' : 'Débat télévisé : match nul selon les commentateurs.');
      if (verdict === 'won' && d.score > 0.9) unlock(s, 'debatteur');
      s.debate = null;
      s.mood = moods(s).m; s.poll = poll(s).value;
      return { done: true, verdict, score: d.score };
    }
    return { done: false, perf };
  }

  // --------------------------------------------------------------------------- collectivités locales
  // chaque région (ou Land, ou communauté autonome) a son président, sa couleur politique et son budget ;
  // amie, elle cofinance vos plans et vos grands projets ; hostile, elle les freine. En Allemagne, les Länder forment le Bundesrat.
  const LOC = {
    france: { title: 'Président de région', word: 'région', budget: 36, transfer: 0.35, elec: [4], cycle: 24, upper: 0.5 },
    allemagne: { title: 'Ministre-président', word: 'Land', budget: 420, transfer: 0.15, elec: null, cycle: 20, upper: 1 },
    italie: { title: 'Président de région', word: 'région', budget: 165, transfer: 0.5, elec: null, cycle: 20, upper: 0 },
    espagne: { title: 'Président de communauté', word: 'communauté autonome', budget: 210, transfer: 0.3, elec: [1, 17], cycle: 16, upper: 0.2 }
  };
  function locCfg() { return LOC[(CUR || COUNTRY.france).id] || LOC.france; }
  function regPopShare() { const tot = REGIONS.reduce((a, r) => a + r.pop, 0); return REGIONS.map(r => r.pop / tot); }
  function govParties(s) { return [s.partyId, ...(s.coalition || [])]; }
  function locPickOpp(s, k) {
    const opp = activeParties(s).filter(p => !govParties(s).includes(p.id));
    if (!opp.length) return s.partyId;
    const main = s.opposition && s.opposition.party;
    if (main && rand(s) < 0.45) return main;
    const rural = (REGION_ECO[REGIONS[k].id] || {}).rural || 0.3;
    return opp.sort((a, b) => (b.ideo.social * (rural - 0.4) + gauss(s) * 0.3) - (a.ideo.social * (rural - 0.4) + gauss(s) * 0.3))[0].id;
  }
  function locInit(s) {
    const C = locCfg(), pl = poll(s), sh = regPopShare();
    s.loc = { reg: {}, dot0: 0 };
    REGIONS.forEach((rg, k) => {
      const mine = pl.byRegion[k] + gauss(s) * 0.05 > 0.5;
      const party = mine ? (s.coalition && s.coalition.length && rand(s) < 0.3 ? s.coalition[0] : s.partyId) : locPickOpp(s, k);
      const next = C.elec ? (C.elec.find(t => t >= 1) ?? C.cycle) : 1 + Math.floor(rand(s) * 19);
      s.loc.reg[rg.id] = { party, name: genPersonFor(s, party).name, rel: 0.5, next, since: -1, budget0: C.budget * sh[k] };
    });
    locRelUpdate(s, 1);
    if (C.upper >= 1) upperFromRegions(s);
  }
  function locStance(r) { return r.rel >= 0.6 ? 'ami' : r.rel < 0.4 ? 'hostile' : 'neutre'; }
  function locRelUpdate(s, speed = 0.15) {
    const pos = govPosition(s), dot = s.levEff && s.levEff.dotations !== undefined ? s.levEff.dotations : 0;
    REGIONS.forEach((rg, k) => {
      const r = s.loc.reg[rg.id], p = pty(s, r.party);
      const gov = govParties(s).includes(r.party);
      const t = clamp(0.5 + (gov ? 0.22 : 0) + 0.3 * similarity(p.ideo, pos) + 0.012 * dot + 0.4 * ((s.regionTemp || {})[rg.id] || 0), 0.05, 0.95);
      r.rel = clamp(r.rel + (t - r.rel) * speed, 0, 1);
    });
  }
  function locBudget(s, id) {
    const C = locCfg(), r = s.loc.reg[id], sc = s.gdp / (s.gdp0 || s.gdp), dot = s.levEff && s.levEff.dotations !== undefined ? s.levEff.dotations : 0;
    const B = r.budget0 * sc, transfers = B * C.transfer * (1 + dot / 100);
    const own = B * (1 - C.transfer) * (1 + 0.6 * (s.ind.economie - ((s.indStart || {}).economie ?? s.ind.economie)));
    const spend = B * (1 + 0.004 * s.turn);
    return { B, transfers, own, spend, bal: transfers + own - spend };
  }
  function locElection(s, id, report, quiet) {
    const k = REGIONS.findIndex(r => r.id === id), r = s.loc.reg[id], pl = poll(s);
    const gov = govParties(s).includes(r.party), sup = pl.byRegion[k] + (gov ? 0.03 : -0.03) + gauss(s) * 0.03;
    const before = r.party;
    if (gov && sup < 0.48) r.party = locPickOpp(s, k);
    else if (!gov && sup > 0.53) r.party = s.coalition && s.coalition.length && rand(s) < 0.3 ? s.coalition[0] : s.partyId;
    const changed = r.party !== before;
    if (changed) { r.name = genPersonFor(s, r.party).name; r.since = s.turn; r.rel = govParties(s).includes(r.party) ? 0.65 : 0.35; }
    r.next = s.turn + locCfg().cycle;
    if (!quiet) log(s, changed ? (govParties(s).includes(r.party) ? 'bonus' : 'crise') : 'election', `${capFirst(locCfg().word)} ${REGIONS[k].name} : ${changed ? `${pty(s, r.party).name} l’emporte, ${r.name} devient ${locCfg().title.toLowerCase()}.` : `${pty(s, r.party).name} conserve la ${locCfg().word === 'Land' ? 'direction du Land' : 'présidence'}.`}`);
    return { id, changed, gain: changed && govParties(s).includes(r.party), loss: changed && !govParties(s).includes(r.party) };
  }
  const capFirst = t => t.charAt(0).toUpperCase() + t.slice(1);
  function locTurn(s, report) {
    if (!s.loc) return;
    locRelUpdate(s);
    const due = REGIONS.filter(rg => s.loc.reg[rg.id].next === s.turn).map(rg => rg.id);
    if (due.length) {
      const beforeP = Object.fromEntries(due.map(id => [id, s.loc.reg[id].party]));
      const res = due.map(id => locElection(s, id, report, due.length > 2));
      report.locResult = { rows: due.map(id => ({ id, name: REGIONS.find(r => r.id === id).name, before: beforeP[id], after: s.loc.reg[id].party, pres: s.loc.reg[id].name, gov: govParties(s).includes(s.loc.reg[id].party), wasGov: govParties(s).includes(beforeP[id]), changed: beforeP[id] !== s.loc.reg[id].party })), word: locCfg().word, held: locHeld(s) };
      const C = locCfg(), held = locHeld(s);
      if (due.length > 2) {
        const g = res.filter(x => x.gain).length, l = res.filter(x => x.loss).length;
        const txt = `Votre camp détient désormais ${held.n} ${C.word === 'Land' ? 'Länder' : 'régions'} sur ${REGIONS.length} (${g ? `+${g}` : 'aucun gain'}${l ? `, −${l}` : ''}).`;
        log(s, l > g ? 'crise' : 'election', `Élections ${C.word === 'communauté autonome' ? 'autonomiques' : 'régionales'} : ${txt}`);
        (report.events = report.events || []).push({ kind: 'loc_elec', title: `Élections ${C.word === 'communauté autonome' ? 'autonomiques' : 'régionales'}`, text: txt, cost: 0, good: g >= l });
        s.capital = clamp(s.capital + 2 * (g - l), 0, CAP_MAX);
      }
      if (C.upper >= 1) upperFromRegions(s);
    }
    // les présidents hostiles se font entendre quand l'État serre les dotations
    const dot = s.levEff && s.levEff.dotations !== undefined ? s.levEff.dotations : 0;
    if (dot < -4 && rand(s) < 0.2) { const h = REGIONS.filter(rg => locStance(s.loc.reg[rg.id]) === 'hostile'); if (h.length) { const rg = h[Math.floor(rand(s) * h.length)], r = s.loc.reg[rg.id]; log(s, 'crise', `${r.name}, ${locCfg().title.toLowerCase()} (${rg.name}), dénonce « l’asphyxie des territoires » après la baisse des dotations.`); } }
  }
  function locHeld(s) {
    const sh = regPopShare(); let n = 0, pop = 0;
    REGIONS.forEach((rg, k) => { if (govParties(s).includes(s.loc.reg[rg.id].party)) { n++; pop += sh[k]; } });
    return { n, pop };
  }
  // Bundesrat : la chambre haute est faite des gouvernements des Länder, pondérés par leur population
  function upperFromRegions(s) {
    const sh = regPopShare(), w = {};
    REGIONS.forEach((rg, k) => { const p = s.loc.reg[rg.id].party; w[p] = (w[p] || 0) + sh[k]; });
    const ids = Object.keys(w); let left = SENATE; s.senate = {};
    activeParties(s).forEach(p => { s.senate[p.id] = 0; });
    ids.forEach((id, i) => { const n = i === ids.length - 1 ? left : Math.round(SENATE * w[id]); s.senate[id] = n; left -= n; });
  }
  // part que les régions amies financent d'un plan ou d'un projet, et frein des régions hostiles
  function locCofin(s, ids) {
    if (!s.loc || !ids || !ids.length) return { cofin: 0, block: 0 };
    let f = 0, h = 0; ids.forEach(id => { const r = s.loc.reg[id]; if (!r) return; const st = locStance(r); if (st === 'ami') f++; if (st === 'hostile') h++; });
    return { cofin: 0.15 * f / ids.length, block: h / ids.length };
  }
  function locStats(s) {
    if (!s.loc) return null;
    const C = locCfg(), sh = regPopShare();
    return { C, held: locHeld(s), regions: REGIONS.map((rg, k) => { const r = s.loc.reg[rg.id]; return { ...r, id: rg.id, pres: r.name, name: rg.name, short: rg.short, k, pop: sh[k], partyObj: pty(s, r.party), gov: govParties(s).includes(r.party), stance: locStance(r), money: locBudget(s, rg.id) }; }) };
  }

  // --------------------------------------------------------------------------- santé, école-emploi, énergie physique
  // des stocks qui se construisent lentement : médecins (dix ans de formation), cohortes de jeunes, centrales électriques
  const PHYS = {
    france: { docs: 318, life: 52, fleet: { n: 57, ages: [[44, 49, 14], [37, 44, 32], [27, 36, 10], [3, 3, 1]] }, close: null },
    allemagne: { docs: 450, fleet: null },
    italie: { docs: 410, fleet: null },
    espagne: { docs: 450, fleet: { n: 7, ages: [[39, 46, 7]] }, close: [2027, 2028, 2030, 2030, 2032, 2035, 2035] }
  };
  // répartition des renouvelables au départ (hydraulique, éolien, solaire, biomasse) et part du charbon dans le thermique
  const MIX0 = { france: { hydro: 0.45, eol: 0.3, sol: 0.17, bio: 0.08, coal: 0.03 }, allemagne: { hydro: 0.07, eol: 0.55, sol: 0.28, bio: 0.1, coal: 0.5 }, italie: { hydro: 0.38, eol: 0.15, sol: 0.3, bio: 0.17, coal: 0.08 }, espagne: { hydro: 0.2, eol: 0.45, sol: 0.3, bio: 0.05, coal: 0.04 } };
  const MIX_SRC = [['nuc', 'Nucléaire', '#7c5cd6'], ['hydro', 'Hydraulique', '#2f7fd1'], ['eol', 'Éolien', '#33a8b5'], ['sol', 'Solaire', '#e3b11a'], ['bio', 'Biomasse', '#6f9a3a'], ['gaz', 'Gaz', '#d9783a'], ['coal', 'Charbon', '#5b5550'], ['imp', 'Importations', '#b0b0b8']];
  function energyMix(s) {
    if (s.grid) { const G = gridState(s), tot = Math.max(1, G.prodTot + G.imp + G.uns), v = { nuc: G.gen.nuc + (G.gen.smr || 0), hydro: G.gen.hydro, eol: G.gen.eol + (G.gen.off || 0), sol: G.gen.sol, bio: G.gen.bio, gaz: G.gen.gaz, coal: G.gen.coal, imp: G.imp + G.uns }; return MIX_SRC.map(([id, name, color]) => ({ id, name, color, share: (v[id] || 0) / tot })); }
    const C = MIX0[(CUR || COUNTRY.france).id] || MIX0.france, P = s.phys;
    const nuc = s.eff.nucleaire, ren = s.eff.renouvelables, ren0 = P ? P.ren0 : ren;
    const hydro = Math.min(ren, ren0 * C.hydro), rest = Math.max(0, ren - hydro), rest0 = Math.max(0.001, ren0 * (1 - C.hydro));
    // la croissance des renouvelables passe surtout par le solaire et l'éolien
    const grow = Math.max(0, rest - rest0), base = Math.min(rest, rest0);
    const nh = C.eol + C.sol + C.bio;
    const eol = base * C.eol / nh + grow * 0.5, sol = base * C.sol / nh + grow * 0.48, bio = base * C.bio / nh + grow * 0.02;
    const need = Math.max(0, 1 - nuc - ren), imp = P ? Math.max(0, need - P.gasCap) : 0, th = need - imp;
    const coal = th * C.coal * (P ? clamp(1 - 0.04 * s.turn, 0.3, 1) : 1);
    const v = { nuc, hydro, eol, sol, bio, gaz: th - coal, coal, imp };
    return MIX_SRC.map(([id, name, color]) => ({ id, name, color, share: v[id] }));
  }
  // --------------------------------------------------------------------------- le parc électrique : puissance installée, production, besoins, échanges
  // chaque filière : facteur de charge (cf), contribution à la pointe d'hiver (credit), CO2 en g/kWh,
  // coût de production du parc existant et d'un projet neuf (€/MWh), investissement (Md€ par GW), unité de chantier, délai (trimestres), part payée par l'État
  const TECH = {
    nuc: { name: 'Nucléaire', short: 'Nucléaire', color: '#7c5cd6', cf: 0.72, credit: 0.9, co2: 6, lcoe: 60, lcoeNew: 100, capex: 6.5, unit: 1.6, unitName: 'réacteur EPR2 (1,6 GW)', q: 32, state: 0.8, max: 6, firm: 1, grp: { ecologistes: -0.03, conservateurs: 0.02 }, pro: 'Pilotable, très peu de CO₂, coût stable sur 60 ans.', con: 'Dix ans de chantier, gros investissement, déchets.' },
    smr: { name: 'Petits réacteurs modulaires', short: 'Petits réacteurs', color: '#a08ae6', cf: 0.8, credit: 0.9, co2: 6, lcoe: 115, lcoeNew: 115, capex: 8, unit: 0.34, unitName: 'petit réacteur (0,34 GW)', q: 20, state: 0.7, max: 6, firm: 1, grp: { ecologistes: -0.02, entrepreneurs: 0.01 }, pro: 'Pilotable, plus rapide qu’un grand réacteur, s’installe près des usines.', con: 'Technologie jeune : cher au mégawattheure.' },
    hydro: { name: 'Hydraulique et stockage (STEP)', short: 'Hydraulique', color: '#2f7fd1', cf: 0.25, cfNew: 0.1, credit: 0.75, creditNew: 0.9, co2: 6, lcoe: 40, lcoeNew: 90, capex: 2.2, unit: 1, unitName: 'station de pompage (1 GW)', q: 16, state: 0.6, max: 3, firm: 1, grp: { ruraux: -0.01 }, pro: 'Stocke l’électricité des jours de vent pour la pointe du soir.', con: 'Peu de sites encore disponibles.' },
    eol: { name: 'Éolien terrestre', short: 'Éolien', color: '#33a8b5', cf: 0.23, credit: 0.1, co2: 11, lcoe: 62, lcoeNew: 62, capex: 1.4, unit: 1, unitName: 'programme de 250 éoliennes (1 GW)', q: 6, state: 0.2, max: 6, grp: { ruraux: -0.02, ecologistes: 0.02 }, pro: 'Bon marché, rapide à construire.', con: 'Produit quand il y a du vent ; les riverains protestent.' },
    off: { name: 'Éolien en mer', short: 'Éolien en mer', color: '#1f8a9a', cf: 0.4, credit: 0.15, co2: 12, lcoe: 85, lcoeNew: 85, capex: 3.2, unit: 1, unitName: 'parc en mer (1 GW)', q: 14, state: 0.3, max: 4, grp: { ecologistes: 0.01 }, pro: 'Vent régulier, gros volumes, loin des habitations.', con: 'Cher, cinq ans de chantier, pêcheurs mécontents.' },
    sol: { name: 'Solaire', short: 'Solaire', color: '#e3b11a', cf: 0.13, credit: 0, co2: 30, lcoe: 48, lcoeNew: 45, capex: 0.7, unit: 2, unitName: 'programme solaire (2 GW)', q: 3, state: 0.15, max: 8, grp: { ecologistes: 0.02 }, pro: 'Le moins cher, construit en un an.', con: 'Rien la nuit ni les soirs d’hiver : ne sert pas à la pointe.' },
    bio: { name: 'Biomasse', short: 'Biomasse', color: '#6f9a3a', cf: 0.5, credit: 0.8, co2: 50, lcoe: 110, lcoeNew: 110, capex: 3, unit: 0.3, unitName: 'centrale biomasse (0,3 GW)', q: 6, state: 0.3, max: 3, firm: 1, grp: { ruraux: 0.01 }, pro: 'Pilotable, valorise le bois et les déchets agricoles.', con: 'Ressource limitée, cher.' },
    gaz: { name: 'Centrales à gaz', short: 'Gaz', color: '#d9783a', cf: 0.6, credit: 0.95, co2: 370, lcoe: 0, capex: 0.9, unit: 0.8, unitName: 'centrale à cycle combiné (0,8 GW)', q: 8, state: 0.2, max: 4, firm: 1, grp: { ecologistes: -0.03 }, pro: 'Pilotable, assure la pointe, rapide à démarrer.', con: 'Émet du CO₂, prix du gaz importé imprévisible.' },
    coal: { name: 'Charbon', short: 'Charbon', color: '#5b5550', cf: 0.45, credit: 0.9, co2: 950, lcoe: 0, capex: 0, unit: 1, q: 0, state: 0, max: 0, firm: 1, pro: 'Pilotable.', con: 'Le plus polluant ; sa fermeture est attendue.' },
    bat: { name: 'Batteries', short: 'Batteries', color: '#4fb38a', cf: 0, credit: 0.55, co2: 0, lcoe: 0, capex: 0.5, unit: 1, unitName: 'parc de batteries (1 GW, 2 h)', q: 2, state: 0.3, max: 6, grp: {}, pro: 'Lisse la pointe du soir en quelques mois.', con: 'Ne produit rien : stocke deux heures seulement.' }
  };
  const TECH_ORDER = ['nuc', 'smr', 'hydro', 'eol', 'off', 'sol', 'bio', 'gaz', 'coal', 'bat'];
  const LOWC = ['nuc', 'smr', 'hydro', 'eol', 'off', 'sol', 'bio'];
  // situation de départ (GW installés, besoins en TWh, pointe en GW par TWh, interconnexions en GW, part importable)
  const GRID0 = {
    france: { D: 450, peak: 0.2, icap: 15, imp: 0.04, cap: { nuc: 63, hydro: 25.7, eol: 22, off: 1.5, sol: 20, bio: 2.2, gaz: 12.5, coal: 1.8, bat: 1 }, cf: { sol: 0.13 } },
    allemagne: { D: 520, peak: 0.155, icap: 20, imp: 0.06, cap: { hydro: 10, eol: 63, off: 9, sol: 95, bio: 9, gaz: 36, coal: 34, bat: 3 }, cf: { sol: 0.1, eol: 0.22 } },
    italie: { D: 300, peak: 0.18, icap: 9, imp: 0.16, cap: { hydro: 23, eol: 12.5, sol: 35, bio: 4, gaz: 50, coal: 4, bat: 2 }, cf: { sol: 0.16, eol: 0.21 } },
    espagne: { D: 250, peak: 0.16, icap: 4, imp: 0.04, cap: { nuc: 7.1, hydro: 20, eol: 31, sol: 35, bio: 1, gaz: 26, coal: 0.5, bat: 1 }, cf: { sol: 0.19, nuc: 0.8, hydro: 0.17 } }
  };
  function gridCfg() { return GRID0[(CUR || COUNTRY.france).id] || GRID0.france; }
  function nucUnitGW() { const C = gridCfg(), n = (physCfg().fleet || { n: 0 }).n; return n ? (C.cap.nuc || 0) / n : 1; }
  function gridInit(s) {
    const C = gridCfg();
    s.grid = { cap0: { ...C.cap }, add: {}, closed: {}, builds: [], goal: { share: null, year: START_YEAR + 10 }, n: 0 };
    const G = gridState(s);
    s.grid.D0 = G.D; s.grid.share0 = { nuc: G.share.nuc, ren: G.share.ren }; s.grid.eff0 = { nuc: s.eff.nucleaire, ren: s.eff.renouvelables };
    s.grid.cost0 = G.cost; s.grid.margin0 = G.margin; s.grid.co20 = G.co2; s.grid.low0 = G.low;
    s.grid.goal.share = Math.min(0.98, Math.round((G.low + 0.12) * 20) / 20);
  }
  function gridCap(s, t) {
    const g = s.grid; if (!g) return 0;
    let c;
    if (t === 'nuc' && physCfg().fleet && s.phys) c = s.phys.fleet.filter(r => !r.off).length * nucUnitGW();
    else c = g.cap0[t] || 0;
    return Math.max(0, c + (g.add[t] || 0) - (g.closed[t] || 0));
  }
  function gridDemand(s) {
    const g = s.grid, C = gridCfg(), D0 = (g && g.D0) || C.D, st = s.indStart || {};
    const popR = s.demo && s.demo.pop0 ? s.demo.pop / s.demo.pop0 : 1, yrs = s.turn / 4, ev = (s.macro && s.macro.ev) ?? EV0();
    const dc = ((s.invest && s.invest.sites) || []).filter(x => /données|puces/.test(x.kind)).length;
    const parts = [
      ['Population', D0 * (popR - 1)],
      ['Industrie', D0 * 0.35 * ((s.ind.industrie ?? 0.4) - (st.industrie ?? s.ind.industrie ?? 0.4))],
      ['Voitures électriques', D0 * 0.22 * Math.max(0, ev - EV0()) / 0.82],
      ['Pompes à chaleur et électrification', D0 * 0.006 * yrs],
      ['Centres de données et usines de puces', dc * 3],
      ['Économies d’énergie', -D0 * (0.003 * yrs + 0.04 * ((s.levEff && s.levEff.sobriete) || 0))]
    ];
    const D = D0 + parts.reduce((a, p) => a + p[1], 0) + ((g && g._dOff) || 0);
    return { D, peak: D * C.peak, parts: parts.filter(p => Math.abs(p[1]) >= 0.5).map(([label, value]) => ({ label, value })) };
  }
  // l'exposition au gaz et au pétrole : le pétrole des transports et du chauffage, le gaz et le charbon de l'électricité
  function energyExposure(s) {
    const ev = (s.macro && s.macro.ev) ?? EV0(), oil = clamp(0.5 * (1 - 0.75 * (ev - EV0()) / 0.82) * (1 - 0.15 * pe(s, 'transports')), 0.1, 0.6);
    let elec = Math.max(0, 1 - s.eff.nucleaire - s.eff.renouvelables);
    if (s.grid && s.grid.share0) { const G = gridState(s); elec = ((G.gen.gaz || 0) + (G.gen.coal || 0) + G.imp * 0.5) / Math.max(1, G.prodTot + G.imp); }
    return { oil, elec, all: clamp(oil + elec, 0.1, 1) };
  }
  function ets(s) { return 70 + 100 * (((s.pol && s.pol.taxe_carbone) ?? 0.3) - 0.3); }
  function gasCost(s) { return (80 + 2000 * ((s.macro && s.macro.energy) || 0)) * gasMult(s) + 0.37 * ets(s); }
  function techCost(s, t) {
    const T = TECH[t], g = s.grid;
    if (t === 'gaz') return gasCost(s);
    if (t === 'coal') return 22 + 0.95 * ets(s);
    const old = Math.max(0, gridCap(s, t) - (g.add[t] || 0)), neu = g.add[t] || 0;
    return old + neu > 0 ? (old * T.lcoe + neu * (T.lcoeNew || T.lcoe)) / (old + neu) : (T.lcoeNew || T.lcoe);
  }
  function techCf(s, t) { const C = gridCfg(), T = TECH[t]; const base = (C.cf || {})[t] ?? T.cf; if (t === 'hydro' && T.cfNew) { const c = gridCap(s, t), n = s.grid.add.hydro || 0; return c > 0 ? ((c - n) * base + n * T.cfNew) / c : base; } return base; }
  // l'année électrique : on produit d'abord avec ce qui ne se pilote pas (vent, soleil, eau, atome), puis on complète au moins cher
  // des milliers d'appels par trimestre : tant que les entrées exactes n'ont pas bougé, on rend le même résultat (en lecture seule)
  const gridMemo = new WeakMap(), GK = new Float64Array(40);
  function gridKey(s) {
    const g = s.grid; let k = 0;
    for (let i = 0; i < TECH_ORDER.length; i++) { const t = TECH_ORDER[i]; GK[k++] = g.cap0[t] || 0; GK[k++] = g.add[t] || 0; GK[k++] = g.closed[t] || 0; }
    let on = -1; if (s.phys && s.phys.fleet) { on = 0; for (const r of s.phys.fleet) if (!r.off) on++; }
    const st = s.indStart; GK[k++] = on; GK[k++] = g.D0 || 0; GK[k++] = s.demo && s.demo.pop0 ? s.demo.pop / s.demo.pop0 : 1; GK[k++] = s.turn;
    GK[k++] = (s.ind.industrie ?? 0.4) - ((st && st.industrie) ?? s.ind.industrie ?? 0.4); GK[k++] = (s.macro && s.macro.ev) ?? EV0(); GK[k++] = s.invest && s.invest.sites ? s.invest.sites.length : 0;
    GK[k++] = (s.levEff && s.levEff.sobriete) || 0; GK[k++] = g._dOff || 0; GK[k++] = gasCost(s) * 7 + ets(s);
    return k;
  }
  function gridState(s) {
    const g = s.grid; if (!g) return null;
    const n = gridKey(s), m = gridMemo.get(s);
    if (m && m.cur === CUR && m.sites === (s.invest && s.invest.sites)) { let same = true; for (let i = 0; i < n; i++) if (m.k[i] !== GK[i]) { same = false; break; } if (same) return m.v; }
    const k = GK.slice(0, n), v = gridCompute(s); gridMemo.set(s, { k, v, cur: CUR, sites: s.invest && s.invest.sites }); return v;
  }
  function gridCompute(s) {
    const g = s.grid; if (!g) return null;
    const C = gridCfg(), dm = gridDemand(s), D = dm.D, H = 8.76;
    const cap = Object.fromEntries(TECH_ORDER.map(t => [t, gridCap(s, t)]));
    const gen = {}; let base = 0;
    ['nuc', 'smr', 'hydro', 'eol', 'off', 'sol', 'bio'].forEach(t => { gen[t] = cap[t] * techCf(s, t) * H; base += gen[t]; });
    const gc = gasCost(s), impP = 0.92 * gc + 6, expP = 0.8 * gc;
    const xMax = C.icap * H * 0.75, iMax = Math.min(xMax, C.imp * D);
    let exp = 0, imp = 0, uns = 0, curt = 0;
    // un minimum de gaz sert toujours à suivre la pointe
    gen.gaz = Math.min(cap.gaz * H * 0.6, 0.025 * D); gen.coal = 0;
    let res = D - base - gen.gaz;
    if (res < 0) {
      exp = Math.min(-res, xMax); let left = -res - exp;
      // le surplus non exportable : on module le nucléaire, puis on écrête
      const mod = Math.min(left, gen.nuc * 0.15); gen.nuc -= mod; left -= mod; curt = mod;
      ['sol', 'eol'].forEach(t => { const c = Math.min(left, gen[t] * 0.3); gen[t] -= c; left -= c; curt += c; });
    } else {
      const tiers = [['coal', cap.coal * H * TECH.coal.cf, techCost(s, 'coal')], ['gaz', cap.gaz * H * 0.6 - gen.gaz, gc], ['imp', iMax, impP]].sort((a, b) => a[2] - b[2]);
      tiers.forEach(([t, max, c]) => { const v = Math.min(res, Math.max(0, max)); res -= v; if (t === 'imp') imp += v; else gen[t] += v; });
      if (res > 0) { const v = Math.min(res, Math.max(0, xMax - imp)); imp += v; res -= v; uns = Math.max(0, res); }
    }
    const prodTot = TECH_ORDER.reduce((a, t) => a + (gen[t] || 0), 0);
    const costs = Object.fromEntries(TECH_ORDER.map(t => [t, t === 'bat' ? 0 : techCost(s, t)]));
    const spend = TECH_ORDER.reduce((a, t) => a + (gen[t] || 0) * costs[t], 0) + imp * impP + uns * 260;
    const cost = spend / Math.max(1, prodTot + imp + uns);
    const co2 = (TECH_ORDER.reduce((a, t) => a + (gen[t] || 0) * TECH[t].co2, 0) + imp * 250) / Math.max(1, prodTot + imp) ;
    const lowGen = LOWC.reduce((a, t) => a + (gen[t] || 0), 0), low = Math.min(1, lowGen / Math.max(1, prodTot + imp));
    // pointe d'hiver : la puissance sur laquelle on peut compter un soir de janvier sans vent
    const credit = t => t === 'hydro' ? (cap.hydro - (g.add.hydro || 0)) * TECH.hydro.credit + (g.add.hydro || 0) * TECH.hydro.creditNew : cap[t] * TECH[t].credit;
    const firmParts = TECH_ORDER.map(t => ({ t, v: credit(t) })).concat([{ t: 'icap', v: C.icap * 0.5 }]);
    const firm = firmParts.reduce((a, p) => a + p.v, 0), margin = firm / dm.peak - 1;
    const tot = Math.max(1, prodTot + imp + uns), share = { nuc: ((gen.nuc || 0) + (gen.smr || 0)) / tot, ren: ['hydro', 'eol', 'off', 'sol', 'bio'].reduce((a, t) => a + gen[t], 0) / tot };
    return { D, peak: dm.peak, demandParts: dm.parts, cap, gen, costs, exp, imp, uns, curt, impP, expP, gc, cost, co2, low, firm, firmParts, margin, share, prodTot, xMax, iMax,
      expMd: exp * expP / 1000, impMd: (imp * impP + uns * 260) / 1000 };
  }
  // l'ancien modèle (parts en %) suit le parc : la partie du jeu qui en dépend reste cohérente
  function gridSync(s) {
    const g = s.grid; if (!g || !g.share0) return;
    const G = gridState(s);
    s.eff.nucleaire = clamp(g.eff0.nuc + G.share.nuc - g.share0.nuc, 0, 1); s.pol.nucleaire = s.eff.nucleaire;
    s.eff.renouvelables = clamp(g.eff0.ren + G.share.ren - g.share0.ren, 0, 1); s.pol.renouvelables = s.eff.renouvelables;
  }
  function gridBuildCost(s, t, n) { const T = TECH[t]; return T.capex * T.unit * n * (s.gdp / (s.gdp0 || s.gdp)); }
  function gridBuildQ(s, t) { const T = TECH[t]; let q = T.q; if (t === 'eol') q = Math.round(q * (1 - 0.3 * ((s.levEff && s.levEff.eolien) || 0))); return Math.max(2, q); }
  function gridRunning(s, t) { return (s.grid.builds || []).filter(b => b.state === 'run' && (!t || b.tech === t)).reduce((a, b) => a + b.n, 0); }
  function gridBuildPreview(s, t, n = 1) {
    const T = TECH[t]; if (!T || !T.q) return null;
    const cost = gridBuildCost(s, t, n), q = gridBuildQ(s, t), gw = T.unit * n, twh = gw * (t === 'hydro' ? T.cfNew : techCf(s, t)) * 8.76;
    const ready = s.turn + q, inTime = ready <= (s.electionTurn ?? s.turn + 16);
    const left = T.max - gridRunning(s, t);
    return { t, n, gw, twh, cost, stateCost: cost * T.state, perYear: cost * T.state / (q / 4), q, ready, inTime, left, firm: gw * (t === 'hydro' ? T.creditNew : T.credit), co2: T.co2, lcoe: T.lcoeNew || T.lcoe };
  }
  // ce que change un chantier une fois en service, toutes choses égales par ailleurs
  function gridImpact(s, t, n = 1) {
    const g = s.grid, before = gridState(s), gw = TECH[t].unit * n;
    g.add[t] = (g.add[t] || 0) + gw; let after; try { after = gridState(s); } finally { g.add[t] -= gw; if (Math.abs(g.add[t]) < 1e-9) delete g.add[t]; }
    return { dWaste: after.curt - before.curt, dCost: after.cost - before.cost, dLow: after.low - before.low, dMargin: after.margin - before.margin, dExp: after.exp - before.exp, dImp: after.imp - before.imp, dCo2: after.co2 - before.co2, dGas: after.gen.gaz - before.gen.gaz, dCoal: after.gen.coal - before.gen.coal };
  }
  function gridBuild(s, t, n = 1) {
    const P = gridBuildPreview(s, t, n); if (!P) return { ok: false, error: 'Filière inconnue.' };
    if (n > P.left) return { ok: false, error: `Les industriels ne peuvent pas mener plus de ${TECH[t].max} chantiers de ce type à la fois.` };
    const T = TECH[t];
    s.grid.builds.push({ id: ++s.grid.n, tech: t, n, gw: P.gw, cost: P.cost, state0: T.state, q: P.q, prog: 0, start: s.turn, state: 'run' });
    Object.entries(T.grp || {}).forEach(([gid, w]) => { s.moodTemp[gid] = (s.moodTemp[gid] || 0) + w * Math.sqrt(n); });
    log(s, 'info', `Énergie : lancement de ${n > 1 ? n + ' × ' : ''}${T.unitName} (${nfx(P.gw)} GW). Mise en service prévue en ${quarterLabel(P.ready)}.`);
    return { ok: true, P };
  }
  function nfx(v) { return (Math.round(v * 10) / 10).toString().replace('.', ','); }
  function gridCancel(s, id) {
    const b = (s.grid.builds || []).find(x => x.id === id && x.state === 'run'); if (!b) return { ok: false };
    b.state = 'cancel'; log(s, 'info', `Énergie : chantier abandonné (${TECH[b.tech].name}). Les sommes engagées sont perdues.`);
    return { ok: true };
  }
  function gridCloseCoal(s) {
    const c = gridCap(s, 'coal'); if (c < 0.05) return { ok: false, error: 'Il n’y a plus de charbon.' };
    if (s.grid.coalOff) return { ok: false, error: 'La fermeture est déjà programmée.' };
    s.grid.coalOff = { at: s.turn, gw: c };
    s.moodTemp.ouvriers = (s.moodTemp.ouvriers || 0) - 0.03; s.moodTemp.ecologistes = (s.moodTemp.ecologistes || 0) + 0.04;
    s.debt += 0.4 * c * (s.gdp / (s.gdp0 || s.gdp));
    log(s, 'info', `Énergie : fermeture des centrales à charbon programmée (${nfx(c)} GW) d’ici un an. Indemnisation des exploitants et reconversion des salariés.`);
    return { ok: true };
  }
  // les curseurs du parc : la puissance visée par filière ; le jeu lance ou arrête les chantiers en fin de trimestre
  const CLOSABLE = ['coal', 'gaz', 'nuc', 'bio'];
  function gridPlanned(s, t) { return gridCap(s, t) + (s.grid.builds || []).filter(b => b.state === 'run' && b.tech === t).reduce((a, b) => a + b.gw, 0); }
  function gridRange(s, t) {
    const T = TECH[t], cap = gridCap(s, t), plan = gridPlanned(s, t);
    const min = CLOSABLE.includes(t) ? 0 : cap, max = T.q ? Math.max(plan, cap + T.unit * T.max * 2) : cap;
    return { min: Math.floor(min * 10) / 10, max: Math.ceil(max * 10) / 10, step: T.unit >= 1 ? T.unit / 2 : T.unit, cap, plan };
  }
  // le plus simple : un rythme de construction par filière, en GW par an ; les chantiers partent chaque trimestre et arrivent après leur délai
  function gridRateMax(s, t) { const T = TECH[t]; return T && T.q ? Math.round(T.max * T.unit / (gridBuildQ(s, t) / 4) * 10) / 10 : 0; }
  function gridRate(s, t) { return (s.grid && s.grid.rate && s.grid.rate[t]) || 0; }
  // fermer : jusqu'où et à quel rythme (GW par an), selon la filière
  const CLOSE_PACE = { nuc: 1 / 6, smr: 1 / 3, gaz: 1 / 2, coal: 1, bio: 1 / 2, hydro: 1 / 10, eol: 1 / 5, off: 1 / 5, sol: 1 / 5, bat: 1 / 2 };
  function gridCloseMax(s, t) { const c = gridCap(s, t); if (c < 0.05) return 0; const v = t === 'nuc' && physCfg().fleet ? Math.max(2 * nucUnitGW(), c * CLOSE_PACE.nuc) : c * (CLOSE_PACE[t] || 0.2); return Math.round(Math.min(c, v) * 10) / 10; }
  function gridSetRate(s, t, v) { if (!s.grid || !TECH[t]) return { ok: false }; (s.grid.rate = s.grid.rate || {})[t] = clamp(+v, -gridCloseMax(s, t), TECH[t].q ? gridRateMax(s, t) : 0); return { ok: true }; }
  // ce que coûte un rythme : investissement par an, part de l'État par an
  function gridRateCost(s, t, v) { const T = TECH[t], k = s.gdp / (s.gdp0 || s.gdp); if (v < 0) return { inv: 0, state: 0, indem: -v * (t === 'nuc' ? 0.6 : t === 'coal' || t === 'gaz' ? 0.3 : 0.15) * k }; return { inv: v * T.capex * k, state: v * T.capex * T.state * k, indem: 0 }; }
  function gridSetTarget(s, t, v) {
    if (!s.grid || !TECH[t]) return { ok: false };
    const R_ = gridRange(s, t); (s.grid.target = s.grid.target || {})[t] = clamp(+v, R_.min, R_.max);
    return { ok: true };
  }
  // prix payé par les ménages : coût de production + réseau et taxes (45 €/MWh) − bouclier
  function gridRetail(s) { return gridState(s).cost + 45 - ((s.grid && s.grid.shield) || 0); }
  function gridSetShield(s, v) { if (!s.grid) return { ok: false }; s.grid.shield = clamp(+v, 0, 40); return { ok: true }; }
  function gridApplyTargets(s) {
    const g = s.grid, tg = g.target || {};
    Object.keys(tg).forEach(t => {
      const T = TECH[t]; let plan = gridPlanned(s, t), gap = tg[t] - plan;
      if (gap > 0.25 * T.unit && T.q) {
        const n = Math.min(Math.ceil(gap / T.unit - 0.25), T.max - gridRunning(s, t));
        if (n > 0) gridBuild(s, t, n);
      } else if (gap < -0.25 * T.unit) {
        // d'abord abandonner les chantiers les plus récents, puis fermer des centrales
        const run = (g.builds || []).filter(b => b.state === 'run' && b.tech === t).sort((a, b) => b.start - a.start);
        for (const b of run) { if (gridPlanned(s, t) - b.gw < tg[t] - 0.25 * T.unit) break; b.state = 'cancel'; log(s, 'info', `Énergie : chantier abandonné (${T.name}).`); }
        const cap = gridCap(s, t), over = cap - tg[t];
        if (over > 0.25 * T.unit && CLOSABLE.includes(t)) {
          if (t === 'nuc' && s.phys && physCfg().fleet) { const u = nucUnitGW(), k = Math.round(over / u); s.phys.fleet.filter(r => !r.off).sort((a, b) => b.age - a.age).slice(0, k).forEach(r => { r.off = true; }); s.phys.closed = (s.phys.closed || 0) + k; s.moodTemp.ecologistes = (s.moodTemp.ecologistes || 0) + 0.02 * k; s.moodTemp.ouvriers = (s.moodTemp.ouvriers || 0) - 0.01 * k; }
          else g.closed[t] = (g.closed[t] || 0) + over;
          s.debt += 0.3 * over * (s.gdp / (s.gdp0 || s.gdp));
          if (t === 'coal') { s.moodTemp.ecologistes = (s.moodTemp.ecologistes || 0) + 0.03; s.moodTemp.ouvriers = (s.moodTemp.ouvriers || 0) - 0.02; }
          log(s, 'info', `Énergie : fermeture de ${nfx(over)} GW (${T.name}). Indemnisation des exploitants.`);
        }
      }
    });
  }
  function gridSetGoal(s, share, year) { s.grid.goal = { share: clamp(share, 0.3, 1), year: clamp(year, START_YEAR + 3, START_YEAR + 25) }; return { ok: true }; }
  // ce qu'il faut construire pour atteindre l'objectif : la projection tient compte des fermetures et des chantiers en cours
  function gridPlan(s) {
    const g = s.grid; if (!g) return null;
    const G = gridState(s), yr = START_YEAR + Math.floor(s.turn / 4), goalT = (g.goal.year - START_YEAR) * 4, dt = Math.max(1, goalT - s.turn);
    const F = s.phys ? physStats(s) : null, H = 8.76;
    const closing = F ? F.fleet.filter(r => r.yearsLeft <= (g.goal.year - yr)).length * nucUnitGW() : 0;
    const running = (g.builds || []).filter(b => b.state === 'run' && b.start + b.q <= goalT);
    const cfOf = t => t === 'hydro' ? TECH.hydro.cfNew : techCf(s, t);
    const progTwh = Object.entries(g.rate || {}).filter(([t]) => LOWC.includes(t)).reduce((a, [t, v]) => a + (v >= 0 ? Math.max(0, goalT - s.turn - gridBuildQ(s, t)) / 4 * v : -Math.min(gridCap(s, t), -v * Math.max(0, goalT - s.turn) / 4)) * cfOf(t) * H, 0);
    const addTwh = running.filter(b => LOWC.includes(b.tech)).reduce((a, b) => a + b.gw * cfOf(b.tech) * H, 0) + progTwh;
    const growth = (gridDemand(s).D - g.D0) / Math.max(1, s.turn / 4 || 1), Dg = G.D + Math.max(0.004 * g.D0, s.turn >= 4 ? growth : 0.004 * g.D0) * (dt / 4);
    const lowNow = LOWC.reduce((a, t) => a + (G.gen[t] || 0), 0);
    const lowAt = lowNow - closing * techCf(s, 'nuc') * H + addTwh;
    const need = Math.max(0, g.goal.share * Dg - lowAt);
    // le rythme supplémentaire qu'il faudrait, filière par filière
    const opts = ['sol', 'eol', 'off', 'nuc', 'smr'].map(t => {
      const T = TECH[t], q = gridBuildQ(s, t), yrs = Math.max(0, (goalT - s.turn - q) / 4), gwNeed = need / (techCf(s, t) * H), rate = yrs > 0 ? gwNeed / yrs : Infinity;
      return { t, gw: gwNeed, rate, q, ok: yrs > 0.24 && gridRate(s, t) + rate <= gridRateMax(s, t) + 1e-9, cost: gridRateCost(s, t, rate).inv, firm: gwNeed * T.credit };
    }).filter(o => o.gw > 0.05);
    return { year: g.goal.year, share: g.goal.share, Dg, lowAt, lowShareAt: lowAt / Dg, need, closing, onTrack: need < 1, opts };
  }
  // ce qui vous attend : la même année électrique, projetée année après année avec vos chantiers et les fermetures prévues
  function gridForecast(s, Y = 12) {
    const g = s.grid; if (!g) return [];
    const F = s.phys ? physStats(s) : null, keepAdd = { ...g.add }, keepClosed = { ...g.closed }, unitN = nucUnitGW();
    const plan = (g.builds || []).filter(b => b.state === 'run').map(b => ({ t: b.tech, gw: b.gw, at: b.start + b.q }));
    // ce que votre programme va lancer, trimestre après trimestre
    Object.entries(g.rate || {}).forEach(([t_, v]) => { const T = TECH[t_]; if (!T || !T.q || v <= 0) return; const q = gridBuildQ(s, t_); for (let i = 1; i <= Y * 4; i++) plan.push({ t: t_, gw: v / 4, at: s.turn + i + q, prog: 1 }); });
    const closeT = {}; Object.entries(g.rate || {}).forEach(([t_, v]) => { if (v < -0.001) closeT[t_] = -v; });
    const growth = 0.007 * g.D0, out = [];
    try {
      for (let y = 0; y <= Y; y++) {
        const turn = s.turn + 4 * y;
        g.add = { ...keepAdd }; plan.filter(p => p.at <= turn).forEach(p => { g.add[p.t] = (g.add[p.t] || 0) + p.gw; });
        g.closed = { ...keepClosed };
        if (F) g.closed.nuc = (g.closed.nuc || 0) + F.fleet.filter(r => r.yearsLeft <= y).length * unitN;
        if (y >= 1) Object.entries(closeT).forEach(([t_, v]) => { g.closed[t_] = (g.closed[t_] || 0) + Math.max(0, Math.min(gridCap(s, t_), v * y)); });
        if (g.coalOff && !g.coalOff.done && y >= 1) g.closed.coal = (g.cap0.coal || 0);
        g._dOff = growth * y;
        const G = gridState(s);
        out.push({ year: START_YEAR + Math.floor(turn / 4), margin: G.margin, low: G.low, cost: G.cost, net: G.exp - G.imp - G.uns, D: G.D, peak: G.peak, firm: G.firm, news: [...new Set(plan.filter(p => p.at > turn - 4 && p.at <= turn).map(p => TECH[p.t].short))], shut: F && y > 0 ? F.fleet.filter(r => r.yearsLeft <= y && r.yearsLeft > y - 1).length : 0 });
      }
    } finally { g.add = keepAdd; g.closed = keepClosed; delete g._dOff; }
    return out;
  }
  function gridTurn(s, report) {
    const g = s.grid; if (!g) return;
    // le programme de construction : chaque trimestre, un quart du rythme annuel part en chantier
    Object.entries(g.rate || {}).forEach(([t, v]) => { if (v > 0.001 && TECH[t] && TECH[t].q) { const T = TECH[t], gw = v / 4, q = gridBuildQ(s, t); g.builds.push({ id: ++g.n, tech: t, n: gw / T.unit, gw, cost: gridBuildCost(s, t, gw / T.unit), state0: T.state, q, prog: 0, start: s.turn, state: 'run', prog_: 1 }); Object.entries(T.grp || {}).forEach(([gid, w]) => { s.moodTemp[gid] = (s.moodTemp[gid] || 0) + w * 0.15 * Math.sqrt(v / Math.max(0.1, gridRateMax(s, t))); }); } });
    // le programme de fermeture : chaque trimestre, un quart du rythme annuel ferme ; les exploitants sont indemnisés
    Object.entries(g.rate || {}).forEach(([t, v]) => {
      if (v >= -0.001) return; const cap = gridCap(s, t); if (cap < 0.05) { g.rate[t] = 0; return; }
      let gw = Math.min(cap, -v / 4), shut = 0;
      if (t === 'nuc' && s.phys && physCfg().fleet) { g.closeAcc = g.closeAcc || {}; g.closeAcc.nuc = (g.closeAcc.nuc || 0) + gw; const u = nucUnitGW(); while (g.closeAcc.nuc >= u - 1e-6) { const r = s.phys.fleet.filter(x => !x.off).sort((a, b) => b.age - a.age)[0]; if (!r) break; r.off = true; s.phys.closed = (s.phys.closed || 0) + 1; g.closeAcc.nuc -= u; shut += u; } gw = shut; }
      else g.closed[t] = (g.closed[t] || 0) + gw;
      if (gw <= 0) return;
      s.debt += gridRateCost(s, t, -gw * 4).indem / 4;
      if (t === 'nuc') { s.moodTemp.ecologistes = (s.moodTemp.ecologistes || 0) + 0.01 * gw; s.moodTemp.ouvriers = (s.moodTemp.ouvriers || 0) - 0.006 * gw; }
      if (t === 'coal' || t === 'gaz') { s.moodTemp.ecologistes = (s.moodTemp.ecologistes || 0) + 0.006 * gw; s.moodTemp.ouvriers = (s.moodTemp.ouvriers || 0) - 0.004 * gw; }
      if (!s.forecast) log(s, 'info', `Énergie : ${TECH[t].name.toLowerCase()} : ${nfx(gw)} GW fermés ce trimestre${t === 'nuc' ? ` (${Math.round(shut / nucUnitGW())} réacteur${shut / nucUnitGW() >= 2 ? 's' : ''})` : ''}. Exploitants indemnisés.`);
      if (gridCap(s, t) < 0.05) { g.rate[t] = 0; if (!s.forecast) log(s, 'bonus', `Énergie : la dernière installation (${TECH[t].name.toLowerCase()}) a fermé.`); }
    });
    const done = {};
    (g.builds || []).forEach(b => {
      if (b.state !== 'run') return;
      b.prog += 1 / b.q;
      if (b.prog >= 1 - 1e-9) {
        b.state = 'done'; b.end = s.turn; g.add[b.tech] = (g.add[b.tech] || 0) + b.gw;
        if (b.prog_) { done[b.tech] = (done[b.tech] || 0) + b.gw; return; }
        if (!s.forecast) { const txt = `${TECH[b.tech].name} : ${b.n > 1 ? b.n + ' × ' : ''}${TECH[b.tech].unitName} mis en service (+${nfx(b.gw)} GW).`; log(s, 'bonus', txt); (report.events = report.events || []).push({ kind: 'energy_build', title: 'Mise en service', text: txt, cost: 0, good: true }); }
      }
    });
    // les chantiers du programme terminés : un seul message par filière, et une annonce les années rondes
    if (!s.forecast) Object.entries(done).forEach(([t, gw]) => { log(s, 'bonus', `${TECH[t].name} : +${nfx(gw)} GW mis en service ce trimestre.`); });
    g.builds = (g.builds || []).filter(b => b.state === 'run' || s.turn - (b.end ?? b.start) < 8);
    if (g.coalOff && s.turn - g.coalOff.at >= 4 && !g.coalOff.done) { g.closed.coal = (g.cap0.coal || 0) + (g.add.coal || 0); g.coalOff.done = true; if (!s.forecast) log(s, 'bonus', 'Énergie : la dernière centrale à charbon a fermé.'); }
    gridSync(s);
    // bilan annuel de l'objectif
    if (!s.forecast && s.turn % 4 === 2) { const P = gridPlan(s); g.track = P.onTrack; }
  }
  // le budget : la part publique des chantiers, étalée sur leur durée
  function gridSpend(s) { return s.grid ? (s.grid.builds || []).filter(b => b.state === 'run').reduce((a, b) => a + b.cost * b.state0 / (b.q / 4), 0) : 0; }
  function gridShieldCost(s) { return s.grid && s.grid.shield ? gridState(s).D * s.grid.shield / 1000 * (s.gdp / (s.gdp0 || s.gdp)) : 0; }
  // trois alertes, pas plus
  function gridAlerts(s) {
    const g = s.grid; if (!g) return [];
    const G = gridState(s), P = gridPlan(s), out = [];
    if (G.margin < 0.04) out.push({ id: 'pointe', level: G.margin < 0 ? 'bad' : 'warn', title: G.margin < 0 ? 'Coupures probables cet hiver' : 'Hiver tendu', text: `Il manque ${nfx(Math.max(0, (0.05 - G.margin) * G.peak))} GW pour passer la pointe avec 5 % de marge.`, fix: 'bat', fixText: 'Le plus rapide : des batteries (3 trimestres) ou une centrale à gaz (3 ans).' });
    if (G.cost > g.cost0 * 1.2) out.push({ id: 'prix', level: G.cost > g.cost0 * 1.4 ? 'bad' : 'warn', title: 'L’électricité coûte de plus en plus cher', text: `${Math.round(G.cost)} €/MWh contre ${Math.round(g.cost0)} au départ : ${G.gen.gaz > 0.1 * G.D ? 'trop de gaz importé' : G.imp > 0.08 * G.D ? 'trop d’importations' : 'des centrales neuves plus chères'}.`, fix: 'sol', fixText: 'Le moins cher : le solaire et l’éolien terrestre.' });
    if (P && !P.onTrack) { const best = P.opts.filter(o => o.ok).sort((a, b) => a.cost - b.cost)[0], late = !best || best.q >= ((P.year - START_YEAR) * 4 - s.turn) - 2; if (late) out.push({ id: 'objectif', level: best ? 'warn' : 'bad', title: best ? `Objectif ${Math.round(P.share * 100)} % bas carbone en ${P.year} : dernier moment pour agir` : `Objectif ${Math.round(P.share * 100)} % bas carbone en ${P.year} hors d’atteinte`, text: `Il manque ${Math.round(P.need)} TWh. ${best ? `Seule option encore à temps : ${TECH[best.t].short.toLowerCase()}.` : 'Plus rien ne peut être construit à temps : repoussez l’échéance ou baissez l’objectif.'}`, fix: best ? best.t : null, fixText: '' }); }
    return out;
  }
  function gridStats(s) {
    const g = s.grid; if (!g) return null;
    const G = gridState(s);
    return { ...G, techs: TECH_ORDER.map(t => ({ id: t, ...TECH[t], capNow: G.cap[t], twh: G.gen[t] || 0, cost: G.costs[t], cf: techCf(s, t), running: gridRunning(s, t), buildable: !!TECH[t].q })),
      builds: (g.builds || []).filter(b => b.state === 'run').map(b => ({ ...b, T: TECH[b.tech], left: Math.max(0, Math.ceil((1 - b.prog) * b.q)) })), done: (g.builds || []).filter(b => b.state === 'done'),
      goal: g.goal, plan: gridPlan(s), alerts: gridAlerts(s), shield: g.shield || 0, shieldCost: gridShieldCost(s), retail: G.cost + 45 - (g.shield || 0), retail0: g.cost0 + 45, ranges: Object.fromEntries(TECH_ORDER.map(t => [t, { ...gridRange(s, t), target: (g.target || {})[t] ?? gridPlanned(s, t) }])), rates: Object.fromEntries(TECH_ORDER.filter(t => TECH[t].q || gridCap(s, t) > 0.05).map(t => [t, { v: gridRate(s, t), max: TECH[t].q ? gridRateMax(s, t) : 0, min: -gridCloseMax(s, t), q: TECH[t].q ? gridBuildQ(s, t) : 0, ...gridRateCost(s, t, gridRate(s, t)), pipe: gridPlanned(s, t) - gridCap(s, t) }])), cost0: g.cost0, margin0: g.margin0, co20: g.co20, low0: g.low0, D0: g.D0, spend: gridSpend(s), coalOff: g.coalOff, icap: gridCfg().icap, ets: ets(s) };
  }
  function physCfg() { return PHYS[(CUR || COUNTRY.france).id] || PHYS.france; }
  function physInit(s) {
    const C = physCfg(), M0 = LEV.medecins ? LEV.medecins.start : 9000;
    const fleet = [];
    if (C.fleet) C.fleet.ages.forEach(([a, b, n]) => { for (let i = 0; i < n; i++) fleet.push({ age: Math.round(a + (b - a) * (n > 1 ? i / (n - 1) : 0)), size: 1, close: null }); });
    if (C.close) fleet.sort((x, y) => y.age - x.age).forEach((r, i) => { r.close = C.close[i] ?? null; });
    const nuc0 = s.eff.nucleaire;
    s.phys = { D: 1, pipe: Array(10).fill(M0), coh: [], fleet, unit: fleet.length ? nuc0 / fleet.length : 0.012, nuc0, ren0: s.eff.renouvelables, gasCap: Math.max(0.12, 1 - nuc0 - s.eff.renouvelables) + 0.08, closed: 0, built: 0 };
    s.phys.mix0 = null; s.phys.coh.push(cohortNow(s));
    s.phys.coh0 = { ...s.phys.coh[0] };
    s.phys.mix0 = energyMix(s).map(x => x.share); s.phys.raw0 = rawMargin(s); s.phys.margin0 = winterMargin(s); s.phys.price0 = powerPrice(s).value; s.phys.desert0 = desertShare(s);
  }
  // --- médecins
  function docAccess(s) {
    const P = s.phys; if (!P) return 1;
    const popI = s.demo && s.demo.pop0 ? s.demo.pop / s.demo.pop0 : 1, dem = 1 + 2 * (oldShare(s) - ((s.demo && s.demo.old0) || oldShare(s)));
    return P.D / popI / dem;
  }
  function docDensity(s) { const P = s.phys; const popI = s.demo && s.demo.pop0 ? s.demo.pop / s.demo.pop0 : 1; return physCfg().docs * (P ? P.D : 1) / popI; }
  function regionDocs(s) {
    const nat = docDensity(s), nat0 = physCfg().docs, intern = s.levEff && s.levEff.internat ? s.levEff.internat : 0;
    return REGIONS.map((rg, k) => {
      const rural = (REGION_ECO[rg.id] || {}).rural || 0.3, cap = rg.id === 'capitale';
      const f = (cap ? 1.32 : 1.18 - 0.55 * rural + 0.18 * intern * rural) + ((s.terrFx && s.terrFx.docs[rg.id]) || 0);
      const d = nat * f;
      return { id: rg.id, name: rg.name, k, density: d, desert: d < 0.85 * nat0 };
    });
  }
  function desertShare(s) { const sh = regPopShare(); return regionDocs(s).reduce((a, r) => a + (r.desert ? sh[r.k] : 0), 0); }
  function urgencesWait(s) { return clamp(3.5 + 6 * (1 - (s.svc ? s.svc.hopital : 1)) + 10 * (oldShare(s) - ((s.demo && s.demo.old0) || oldShare(s))) - 3 * (docAccess(s) - 1) - 2.5 * pe(s, 'hopital'), 1, 14); }
  // --- de l'école à l'emploi : chaque année, une cohorte quitte la formation initiale
  function cohortNow(s) {
    let pro = 0.3 + 0.35 * pe(s, 'apprentissage') + 0.02 * (LEV.formation_btp ? lv(s, 'formation_btp') : 0);
    let sup = 0.46 + 0.3 * pe(s, 'universites') + 0.15 * pe(s, 'ecoles');
    let drop = clamp(0.12 - 0.25 * dI(s, 'education') - 0.12 * pe(s, 'ecoles') + 0.1 * dI(s, 'egalite') * -1, 0.04, 0.25);
    pro = clamp(pro, 0.12, 0.5); sup = clamp(sup, 0.25, 0.65);
    const tot = pro + sup + drop, rest = Math.max(0.05, 1 - tot);
    const n = pro + sup + drop + rest;
    const size = (s.demo ? s.demo.pop * 0.0118 : 0.8);
    return { pro: pro / n, sup: sup / n, drop: drop / n, gen: rest / n, size };
  }
  function cohortAvg(s, k, n = 3) { const c = (s.phys && s.phys.coh) || []; const l = c.slice(-n); return l.length ? l.reduce((a, x) => a + x[k], 0) / l.length : 0; }
  function neetRate(s) { const P = s.phys; if (!P) return 12.5; return clamp(12.5 + 45 * (cohortAvg(s, 'drop') - P.coh0.drop) - 30 * dI(s, 'emploi') - 6 * (cohortAvg(s, 'pro') - P.coh0.pro), 4, 30); }
  function cohortRelief(s, skill) {
    const P = s.phys; if (!P || !P.coh0) return 0;
    const dp = cohortAvg(s, 'pro') - P.coh0.pro, ds = cohortAvg(s, 'sup') - P.coh0.sup, dd = cohortAvg(s, 'drop') - P.coh0.drop;
    if (skill === 'btp' || skill === 'saison' || skill === 'industrie' || skill === 'manuel') return 1.2 * dp - 0.6 * dd;
    if (skill === 'ingenieur' || skill === 'tech' || skill === 'soin' || skill === 'public') return 1.0 * ds - 0.3 * dd;
    return 0.5 * (dp + ds) - 0.5 * dd;
  }
  // --- parc électrique : réacteurs qui vieillissent, capacité gaz limitée, marge en hiver, prix issu du parc
  function nucCapacity(s) { const P = s.phys; if (!P) return 1; return P.fleet.filter(r => !r.off).reduce((a, r) => a + r.size, 0) * P.unit; }
  function nucClamp(s) { if (!s.phys) return; const cap = nucCapacity(s); if (s.eff.nucleaire > cap) s.eff.nucleaire = cap; }
  function winterMargin(s) { if (s.grid) return gridState(s).margin; const P = s.phys; return P && P.raw0 !== undefined ? 0.08 + rawMargin(s) - P.raw0 : 0.08; }
  function rawMargin(s) {
    const P = s.phys; if (!P) return 0.1;
    const nuc = s.eff.nucleaire, ren = s.eff.renouvelables, need = Math.max(0, 1 - nuc - ren);
    const firm = 0.88 * nuc + 0.22 * ren + 0.95 * Math.min(need + 0.1, P.gasCap) + 0.06 + (projectDone(s, 'stockage') ? 0.04 : 0);
    const peak = 1 + 0.45 * ((s.macro && s.macro.ev || EV0()) - EV0()) + 0.1 * Math.max(0, ren - 0.5) * 0;
    return firm - peak * (0.95 - 0.15 * ren);
  }
  function powerPrice(s) {
    if (s.grid) { const G = gridState(s), tot = Math.max(1, G.prodTot + G.imp + G.uns); return { value: G.cost - (s.grid.shield || 0), parts: [...TECH_ORDER.filter(x => (G.gen[x] || 0) > 0.5).map(x => [TECH[x].short, G.gen[x] * G.costs[x] / tot]), ['Importations', (G.imp * G.impP + G.uns * 260) / tot]] }; }
    const P = s.phys, nuc = s.eff.nucleaire, ren = s.eff.renouvelables, need = Math.max(0, 1 - nuc - ren);
    const gasP = (105 + 2200 * ((s.macro && s.macro.energy) || 0)) * gasMult(s) + 0.6 * ((s.pol.taxe_carbone ?? 0.3) * 100);
    const short = P ? Math.max(0, need - P.gasCap) : 0;
    const parts = [['Nucléaire', nuc * 58], ['Renouvelables', ren * 62 + 25 * Math.max(0, ren - 0.45)], ['Centrales à gaz', Math.min(need, P ? P.gasCap : need) * gasP], ['Importations d’urgence', short * 260]];
    const value = parts.reduce((a, p) => a + p[1], 0) + 18;
    return { value, parts };
  }
  function physTurn(s, report) {
    const P = s.phys; if (!P) return;
    const quiet = !!s.forecast;
    if (s.turn % 4 === 0) {
      // une promotion de médecins sort de dix ans d'études ; les plus âgés partent à la retraite
      const grad = P.pipe.shift(); P.pipe.push(s.lev.medecins ?? grad);
      const r = s.turn < 16 ? 0.045 : 0.038;
      P.D = P.D * (1 - r) + 0.039 * grad / (LEV.medecins ? LEV.medecins.start : 9000);
      P.coh.push(cohortNow(s)); if (P.coh.length > 12) P.coh.shift();
      // les réacteurs vieillissent ; à 50 ans (60 avec la prolongation) ou à la date légale, ils ferment
      const prol = s.levEff && s.levEff.prolongation > 0.5, year = START_YEAR + Math.floor(s.turn / 4);
      P.fleet.forEach(rx => {
        if (rx.off) return; rx.age++;
        const life = physCfg().life || 50, due = rx.close ? (prol ? rx.age >= 60 : year >= rx.close) : rx.age >= (prol ? life + 10 : life);
        if (due) { rx.off = true; P.closed++; if (!quiet) log(s, 'crise', `Fermeture d’un réacteur nucléaire arrivé en fin de vie (${rx.age} ans). Le parc perd ${fr1(P.unit * rx.size * 100)} % de la production d’électricité.`); }
      });
    }
    if (projectDone(s, 'reacteurs') && !P.newBuilt) { P.newBuilt = true; for (let i = 0; i < 6; i++) P.fleet.push({ age: 0, size: 1.3, close: null }); P.built += 6; if (!quiet) log(s, 'bonus', 'Six nouveaux réacteurs entrent en service : la capacité nucléaire du pays augmente.'); }
    if (s.grid) gridTurn(s, report); else nucClamp(s);
    const m = winterMargin(s);
    if (!quiet && s.turn % 4 === 3 && m < (P.margin0 ?? 0.1) - 0.06) { log(s, 'crise', `Hiver tendu : la marge de production d’électricité n’est plus que de ${Math.round(m * 100)} %, des coupures sont possibles en cas de vague de froid.`); }
  }
  const fr1 = v => v.toFixed(1).replace('.', ',');
  function physStats(s) {
    const P = s.phys; if (!P) return null;
    const prol = s.levEff && s.levEff.prolongation > 0.5, year = START_YEAR + Math.floor(s.turn / 4);
    const life = physCfg().life || 50, closing = P.fleet.filter(r => !r.off).map(r => ({ ...r, yearsLeft: r.close ? (prol ? 60 - r.age : r.close - year) : (prol ? life + 10 : life) - r.age })).sort((a, b) => a.yearsLeft - b.yearsLeft);
    return { D: P.D, pipe: P.pipe, density: docDensity(s), density0: physCfg().docs, access: docAccess(s), regions: regionDocs(s), deserts: desertShare(s), desert0: P.desert0, urgences: urgencesWait(s),
      coh: P.coh, coh0: P.coh0, cohNow: cohortNow(s), neet: neetRate(s),
      fleet: closing, closedN: P.closed, builtN: P.built, unit: P.unit, nucCap: nucCapacity(s), nucObj: s.pol.nucleaire, nucEff: s.eff.nucleaire, margin: winterMargin(s), margin0: P.margin0, price: powerPrice(s), price0: P.price0, gasCap: P.gasCap, prol };
  }

  // --------------------------------------------------------------------------- vie privée : vous, votre couple, vos enfants
  // une couche légère : stress et santé, harmonie du couple, naissances, petits événements ; effets discrets sur l'opinion
  const F_FIRST = ['Claire', 'Sophie', 'Inès', 'Nadia', 'Camille', 'Élise', 'Léa', 'Hélène', 'Sarah', 'Julia', 'Manon', 'Chloé', 'Amira', 'Laura', 'Anna', 'Lucie', 'Émilie', 'Margaux', 'Valentina', 'Elena', 'Carmen', 'Lena', 'Sofia', 'Alice'];
  const M_FIRST = ['Thomas', 'Julien', 'Hugo', 'Bruno', 'Olivier', 'Paul', 'Karim', 'Antoine', 'Marc', 'Lucas', 'Matteo', 'Pablo', 'Jonas', 'Louis', 'Adrien', 'Samuel', 'Nicolas', 'Léo', 'Rafael', 'Simon', 'Mathis', 'Noé'];
  const PJOBS = [
    { id: 'medecin', f: 'Médecin hospitalière', m: 'Médecin hospitalier', grp: { retraites: 0.01 }, desc: 'Connaît l’hôpital de l’intérieur et ne mâche pas ses mots sur les urgences.' },
    { id: 'entreprise', f: 'Cheffe d’entreprise', m: 'Chef d’entreprise', grp: { entrepreneurs: 0.012 }, conflict: 0.05, desc: 'Une réussite qui rassure les milieux d’affaires… et intéresse les journalistes d’investigation.' },
    { id: 'prof', f: 'Professeure des écoles', m: 'Professeur des écoles', grp: { fonctionnaires: 0.012, familles: 0.005 }, desc: 'Une vie loin des ors du pouvoir, appréciée des enseignants.' },
    { id: 'artiste', f: 'Comédienne', m: 'Comédien', grp: { jeunes: 0.01, progressistes: 0.006 }, glam: 0.02, desc: 'Un visage connu du grand public : chaque apparition fait la une des magazines.' },
    { id: 'avocat', f: 'Avocate', m: 'Avocat', grp: { classeMoyenne: 0.006 }, conflict: 0.02, desc: 'Plaide aux assises ; certains clients pourraient vous embarrasser.' },
    { id: 'agri', f: 'Agricultrice', m: 'Agriculteur', grp: { ruraux: 0.014 }, desc: 'Une exploitation en zone rurale : un lien précieux avec les campagnes.' },
    { id: 'asso', f: 'Militante associative', m: 'Militant associatif', grp: { ecologistes: 0.01, precaires: 0.006 }, desc: 'Un engagement de toujours pour le climat et contre la pauvreté ; parfois plus à gauche que vous.' },
    { id: 'chercheur', f: 'Chercheuse', m: 'Chercheur', grp: { progressistes: 0.006, jeunes: 0.004 }, desc: 'Une sommité de la physique, plus à l’aise dans son laboratoire que sous les projecteurs.' }
  ];
  const PTRAITS = [
    { id: 'discret', f: 'Discrète', m: 'Discret', desc: 'Fuit les caméras : les apparitions publiques lui pèsent.', pub: 0.4, harm: 0.01 },
    { id: 'charisme', f: 'Charismatique', m: 'Charismatique', desc: 'Les foules l’adorent : un atout en campagne.', pub: 1.6, harm: 0 },
    { id: 'ambition', f: 'Ambitieuse', m: 'Ambitieux', desc: 'Rêve d’un rôle public ; peut vous faire de l’ombre.', pub: 1.2, harm: -0.01, scandal: 0.03 },
    { id: 'tendre', f: 'Attentionnée', m: 'Attentionné', desc: 'Votre meilleur soutien dans les tempêtes : le stress pèse moins.', pub: 1, harm: 0.02, calm: 0.02 },
    { id: 'franc', f: 'Franc-parler', m: 'Franc-parler', desc: 'Dit tout haut ce qu’il ou elle pense, parfois devant les micros.', pub: 1.1, harm: 0, scandal: 0.02 }
  ];
  const KTRAITS = [
    { id: 'studieux', name: 'Studieux', desc: 'Premier de la classe.' }, { id: 'rebelle', name: 'Rebelle', desc: 'Conteste tout, surtout vous.' },
    { id: 'sportif', name: 'Sportif', desc: 'Passionné de compétition.' }, { id: 'artiste', name: 'Artiste', desc: 'Musique, dessin, théâtre.' }, { id: 'politique', name: 'Passionné de politique', desc: 'Suit tous vos débats.' }
  ];
  const PJ = Object.fromEntries(PJOBS.map(j => [j.id, j])), PT = Object.fromEntries(PTRAITS.map(t => [t.id, t])), KT = Object.fromEntries(KTRAITS.map(t => [t.id, t]));
  const pick = (s, a) => a[Math.floor(rand(s) * a.length)];
  function famLook(s, sex, base) {
    const skin = base && rand(s) < 0.7 ? clamp(base.skin + Math.round(gauss(s) * 0.6), 0, 5) : Math.floor(rand(s) * 6);
    return { sex, skin, hair: Math.floor(rand(s) * 5), hc: Math.floor(rand(s) * 6), eye: Math.floor(rand(s) * 4), face: Math.floor(rand(s) * 3), nose: Math.floor(rand(s) * 3), glasses: rand(s) < 0.25, beard: sex === 'm' && rand(s) < 0.35 ? 1 + Math.floor(rand(s) * 3) : 0, clothes: Math.floor(rand(s) * 4) };
  }
  function famName(s, sex) { return pick(s, sex === 'f' ? F_FIRST : M_FIRST); }
  function famInit(s) {
    const sex = rand(s) < 0.5 ? 'm' : 'f';
    s.fam = { me: { first: famName(s, sex), age: 52, look: famLook(s, sex), stress: 0.3, health: 0.9 }, spouse: null, suitors: [], kids: [], harmony: 0.6, famTurn: -9, pubTurn: -9, privacy: false, wantKids: false, events: [], wantSex: sex === 'm' ? 'f' : 'm' };
    s.fam.me.last = (s.leaderLast = s.leaderLast || pick(s, LAST_NAMES));
    famSuitors(s);
  }
  function famSuitors(s) {
    const F = s.fam, sex = F.wantSex;
    F.suitors = [0, 1, 2].map(() => {
      const age = clamp(Math.round(F.me.age - 8 + gauss(s) * 7), 32, 66);
      const job = pick(s, PJOBS), tr = pick(s, PTRAITS);
      let last = pick(s, LAST_NAMES); if (last === F.me.last) last = pick(s, LAST_NAMES.filter(x => x !== F.me.last));
      return { first: famName(s, sex), last, sex, age, look: famLook(s, sex), job: job.id, trait: tr.id };
    });
  }
  function famEv(s, text, kind = 'info') { s.fam.events.unshift({ turn: s.turn, text, kind }); if (s.fam.events.length > 30) s.fam.events.pop(); log(s, kind === 'bad' ? 'crise' : kind === 'good' ? 'bonus' : 'info', text); }
  function famLabel(p, k) { return (k === 'job' ? PJ[p.job] : PT[p.trait])[p.sex]; }
  // choix et actions du joueur
  function famSetLook(s, key, val) {
    const L = s.fam.me.look;
    if (key === 'sex') { L.sex = val === 'f' ? 'f' : 'm'; if (L.sex === 'f') L.beard = 0; s.fam.me.first = famName(s, L.sex); return { ok: true }; }
    const max = { skin: 6, hair: 5, hc: 6, eye: 4, face: 3, nose: 3, beard: 4, clothes: 4 };
    if (key === 'glasses') { L.glasses = !L.glasses; return { ok: true }; }
    if (!max[key]) return { ok: false };
    if (key === 'beard' && L.sex === 'f') return { ok: false };
    L[key] = (L[key] + 1) % max[key]; return { ok: true };
  }
  function famRename(s) { s.fam.me.first = famName(s, s.fam.me.look.sex); return { ok: true }; }
  function famWant(s, sex) { if (s.fam.spouse) return { ok: false }; s.fam.wantSex = sex === 'f' ? 'f' : 'm'; famSuitors(s); return { ok: true }; }
  function famMeet(s, k) {
    const F = s.fam, c = F.suitors[k];
    if (!c || F.spouse) return { ok: false };
    if (s.capital < 1) return { ok: false, error: 'Capital politique insuffisant (1 requis).' };
    s.capital -= 1;
    F.spouse = { ...c, stage: 'couple', since: s.turn };
    F.suitors = []; F.harmony = 0.65;
    famEv(s, `Vous vous affichez avec ${c.first} ${c.last}, ${famLabel(c, 'job').toLowerCase()}. La presse people s’emballe.`);
    return { ok: true };
  }
  function famPropose(s) {
    const F = s.fam, p = F.spouse;
    if (!p || p.stage !== 'couple' || s.turn - p.since < 2) return { ok: false, error: 'Laissez à votre relation le temps de mûrir (deux trimestres).' };
    const yes = F.harmony > 0.45 || rand(s) < 0.5;
    if (!yes) { F.harmony = clamp(F.harmony - 0.1, 0, 1); famEv(s, `${p.first} vous demande d’attendre encore un peu avant de se marier.`); return { ok: true, yes }; }
    p.stage = 'marie'; p.wedding = s.turn; F.harmony = clamp(F.harmony + 0.15, 0, 1);
    s.capital = clamp(s.capital + 2, 0, CAP_MAX);
    ['familles', 'conservateurs', 'retraites'].forEach(g => { s.moodTemp[g] = (s.moodTemp[g] || 0) + 0.015; });
    famEv(s, `Mariage avec ${p.first} ${p.last} : une cérémonie simple, des images qui font le tour du pays.`, 'good');
    s.mood = moods(s).m; s.poll = poll(s).value;
    return { ok: true, yes };
  }
  function famTime(s) {
    const F = s.fam;
    if (F.famTurn === s.turn) return { ok: false, error: 'Déjà fait ce trimestre.' };
    if (s.capital < 1) return { ok: false, error: 'Capital politique insuffisant (1 requis).' };
    s.capital -= 1; F.famTurn = s.turn;
    F.me.stress = clamp(F.me.stress - 0.1, 0, 1); F.harmony = clamp(F.harmony + 0.07, 0, 1);
    F.kids.forEach(k => { k.bond = clamp((k.bond ?? 0.6) + 0.06, 0, 1); });
    return { ok: true };
  }
  function famPublic(s) {
    const F = s.fam, p = F.spouse;
    if (!p) return { ok: false, error: 'Vous n’avez personne à vos côtés.' };
    if (s.turn - F.pubTurn < 2) return { ok: false, error: 'Une apparition tous les deux trimestres au plus : au-delà, cela sent la mise en scène.' };
    F.pubTurn = s.turn;
    const T = PT[p.trait], J = PJ[p.job], k = (T.pub || 1) * (F.privacy ? 0.6 : 1) * (0.6 + 0.8 * F.harmony);
    Object.entries(J.grp).forEach(([g, v]) => { s.moodTemp[g] = (s.moodTemp[g] || 0) + 1.5 * v * k; });
    if (F.kids.some(x => x.age < 18)) { s.moodTemp.familles = (s.moodTemp.familles || 0) + 0.012 * k; }
    if (T.id === 'discret') F.harmony = clamp(F.harmony - 0.05, 0, 1);
    s.capital = clamp(s.capital + 1, 0, CAP_MAX);
    famEv(s, `Apparition publique avec ${p.first}${F.kids.length ? ' et les enfants' : ''} : ${k > 1.1 ? 'les photos font sensation' : k < 0.7 ? 'l’exercice paraît un peu forcé' : 'une image rassurante'}.`);
    s.mood = moods(s).m; s.poll = poll(s).value;
    return { ok: true };
  }
  function famToggle(s, key) { if (key === 'privacy' || key === 'wantKids') { s.fam[key] = !s.fam[key]; return { ok: true }; } return { ok: false }; }
  function famSchool(s, kid, choice) {
    const F = s.fam, k = F.kids.find(x => x.id === kid); if (!k || !k.school) return { ok: false };
    k.school = null; k.schoolChoice = choice;
    if (choice === 'prive') { s.moodTemp.fonctionnaires = (s.moodTemp.fonctionnaires || 0) - 0.015; s.moodTemp.conservateurs = (s.moodTemp.conservateurs || 0) + 0.008; famEv(s, `${k.first} entre au collège privé. Les syndicats enseignants dénoncent « un aveu d’échec de l’école publique ».`); }
    else { s.moodTemp.fonctionnaires = (s.moodTemp.fonctionnaires || 0) + 0.01; famEv(s, `${k.first} entre au collège public du quartier : un geste salué par les enseignants.`); }
    s.mood = moods(s).m; s.poll = poll(s).value;
    return { ok: true };
  }
  // le temps passe : âge, stress, couple, naissances, adolescence
  function famTurn(s, report) {
    const F = s.fam; if (!F) return;
    const ev = (title, text, good) => (report.events = report.events || []).push({ kind: 'fam', title, text, cost: 0, good });
    const crisis = s.crisis ? s.crisis.level || 0 : 0, sp = F.spouse && F.spouse.stage !== 'ex' ? F.spouse : null;
    const calm = sp ? (PT[sp.trait].calm || 0) : 0;
    F.me.stress = clamp(F.me.stress + 0.055 + 0.05 * crisis + (s.poll < 0.35 ? 0.03 : 0) + 0.02 * Object.keys(s.strikes || {}).length - 0.04 - 0.03 * (sp ? F.harmony : 0) - calm + 0.03 * (0.35 - F.me.stress), 0.05, 1);
    if (sp) {
      F.harmony = clamp(F.harmony - 0.035 - (F.me.stress > 0.7 ? 0.03 : 0) + (PT[sp.trait].harm || 0), 0, 1);
      if (rand(s) < (PT[sp.trait].scandal || 0) + (PJ[sp.job].conflict || 0) * (F.privacy ? 0.4 : 1) * 0.5) {
        const conflict = PJ[sp.job].conflict && rand(s) < 0.5;
        ['classeMoyenne', 'conservateurs'].forEach(g => { s.moodTemp[g] = (s.moodTemp[g] || 0) - 0.012; });
        F.harmony = clamp(F.harmony - 0.05, 0, 1);
        famEv(s, conflict ? `Une enquête de presse pointe un possible conflit d’intérêts lié à l’activité de ${sp.first}. L’opposition demande des explications.` : `${sp.first} critique publiquement une de vos réformes dans une interview. Les éditorialistes se régalent.`, 'bad');
      }
      if (F.harmony < 0.15 && rand(s) < 0.35) {
        sp.stage = 'ex'; F.spouse = { ...sp, stage: 'ex', until: s.turn };
        s.capital = clamp(s.capital - 3, 0, CAP_MAX); ['familles', 'conservateurs'].forEach(g => { s.moodTemp[g] = (s.moodTemp[g] || 0) - 0.02; });
        famEv(s, `Séparation : ${sp.first} quitte la résidence officielle. Les magazines en font leur couverture pendant des semaines.`, 'bad');
        ev('Séparation', `${sp.first} et vous annoncez votre séparation. Le pays découvre les coulisses d’une vie de pouvoir.`, false);
      }
    }
    // burn-out
    if (F.me.stress > 0.85 && rand(s) < 0.25) {
      F.me.health = clamp(F.me.health - 0.1, 0, 1); F.me.stress = 0.55; s.capital = clamp(s.capital - 5, 0, CAP_MAX);
      famEv(s, 'Malaise lors d’un déplacement : vos médecins vous imposent une semaine de repos. L’opposition s’interroge sur votre capacité à gouverner.', 'bad');
      ev('Alerte de santé', 'Épuisé, vous faites un malaise en public. Une semaine de repos forcé.', false);
    }
    if (s.turn % 4 === 0) {
      F.me.age++; if (F.spouse) F.spouse.age++;
      F.me.health = clamp(F.me.health - 0.005 * Math.max(0, F.me.age - 55) - 0.04 * Math.max(0, F.me.stress - 0.6), 0.2, 1);
      F.kids.forEach(k => {
        k.age++;
        if (k.age === 11 && !k.schoolChoice) k.school = true;
        if (k.age >= 14 && k.age <= 19 && rand(s) < (k.trait === 'rebelle' ? 0.35 : 0.1)) {
          const bad = k.trait === 'rebelle' || rand(s) < 0.4;
          if (bad) { ['conservateurs', 'retraites'].forEach(g => { s.moodTemp[g] = (s.moodTemp[g] || 0) - 0.008; }); famEv(s, `${k.first}, ${k.age} ans, est photographié${k.sex === 'f' ? 'e' : ''} dans une manifestation contre votre gouvernement. Les réseaux sociaux s’enflamment.`, 'bad'); }
          else { s.moodTemp.jeunes = (s.moodTemp.jeunes || 0) + 0.01; famEv(s, `${k.first} ${k.trait === 'sportif' ? 'remporte un championnat national junior' : k.trait === 'artiste' ? 'monte sur scène au festival de son lycée' : k.trait === 'politique' ? 'prend la parole avec aplomb dans un débat de jeunes' : 'obtient son bac avec mention très bien'} : un joli moment de fierté.`, 'good'); }
        }
      });
      // naissances et adoptions
      if (F.wantKids && F.spouse && F.spouse.stage === 'marie' && F.kids.length < 4) {
        const young = F.spouse.sex === 'f' ? F.spouse.age < 44 : F.me.look.sex === 'f' && F.me.age < 44;
        const p = young ? 0.45 : 0.25;
        if (rand(s) < p) {
          const sex = rand(s) < 0.5 ? 'f' : 'm';
          const kid = { id: 'k' + (F.kids.length + 1) + s.turn, first: famName(s, sex), sex, age: 0, look: famLook(s, sex, rand(s) < 0.5 ? F.me.look : F.spouse.look), trait: pick(s, KTRAITS).id, bond: 0.7, adopted: !young };
          kid.look.beard = 0; kid.look.glasses = false;
          F.kids.push(kid);
          ['familles', 'retraites'].forEach(g => { s.moodTemp[g] = (s.moodTemp[g] || 0) + 0.015; });
          s.capital = clamp(s.capital + 1, 0, CAP_MAX); F.harmony = clamp(F.harmony + 0.1, 0, 1);
          const txt = young ? `Naissance de ${kid.first} : le pays se réjouit, les messages affluent.` : `Vous adoptez ${kid.first} : un long parcours qui s’achève, salué avec émotion.`;
          famEv(s, txt, 'good'); ev(young ? 'Naissance' : 'Adoption', txt, true);
        }
      }
    }
  }
  function famMoodParts(s, parts) {
    const F = s.fam; if (!F || !F.spouse || F.spouse.stage === 'ex') return;
    const sp = F.spouse, k = sp.stage === 'marie' ? 1 : 0.5;
    if (F.harmony > 0.5) parts.familles.push({ kind: 'family', label: 'Votre vie de famille', value: 0.012 * k });
    Object.entries(PJ[sp.job].grp).forEach(([g, v]) => { if (parts[g]) parts[g].push({ kind: 'family', label: `${sp.first}, ${famLabel(sp, 'job').toLowerCase()}`, value: v * k * (F.privacy ? 0.5 : 1) }); });
  }
  function famStats(s) {
    const F = s.fam; if (!F) return null;
    return { F, me: { ...F.me, name: F.me.first + ' ' + F.me.last }, spouse: F.spouse, suitors: F.suitors.map(c => ({ ...c, jobName: famLabel(c, 'job'), traitName: famLabel(c, 'trait'), jobDesc: PJ[c.job].desc, traitDesc: PT[c.trait].desc })),
      spouseInfo: F.spouse ? { jobName: famLabel(F.spouse, 'job'), traitName: famLabel(F.spouse, 'trait'), jobDesc: PJ[F.spouse.job].desc, traitDesc: PT[F.spouse.trait].desc } : null,
      kids: F.kids.map(k => ({ ...k, traitName: KT[k.trait].name, traitDesc: KT[k.trait].desc })), canPropose: !!(F.spouse && F.spouse.stage === 'couple' && s.turn - F.spouse.since >= 2), timeDone: F.famTurn === s.turn, pubWait: Math.max(0, 2 - (s.turn - F.pubTurn)) };
  }

  // --------------------------------------------------------------------------- territoire : la carte vivante du pays
  // villes, réseaux, centrales, grands projets placés sur la carte ; saturation des transports ; événements localisés
  function geoOf() { return GEO[(CUR || COUNTRY.france).id] || GEO.france; }
  function geoCity(id) { return geoOf().cities.find(c => c.id === id); }
  // les grands projets déjà lancés au début du mandat (avec leurs retards et leurs surcoûts)
  // les grands projets sont mis de côté pour l'instant : trop lourds à gérer
  const GP_ON = false;
  function geoLegacyInit(s) {
    if (!GP_ON) return;
    (geoOf().legacy || []).forEach(L => {
      if (!GP[L.id] || (s.projects || []).some(p => p.id === L.id)) return;
      (s.projects = s.projects || []).push({ id: L.id, state: 'run', variant: 0, need0: projectNeed(s, L.id).need, at: -12, until: 0, prog: L.prog, overrun: L.overrun, delays: L.delays, funding: 'etat', start: -12, legacy: true, pace: L.pace || 1 });
    });
  }
  // saturation des transports autour des grandes villes (0 : fluide, 1 : thrombose)
  function congestion(s) {
    const G = geoOf(), cap = geoCity(G.cities[0].id), st = s.indStart || {};
    const metroP = (s.projects || []).find(p => p.id === 'metro' && p.state !== 'abandoned');
    const re = regionEco(s);
    return G.cities.filter(c => c.pop >= 0.9).map(c => {
      const k = REGIONS.findIndex(r => r.id === c.reg), hp = re[k] ? re[k].price / 100 : 1;
      let v = 0.32 + 0.07 * Math.log(1 + c.pop) + 0.45 * ((s.ind.economie ?? 0.45) - (st.economie ?? 0.45)) - 0.55 * ((s.ind.infrastructures ?? 0.5) - (st.infrastructures ?? 0.5)) + 0.25 * (hp - 1);
      const P = G.projects && G.projects.metro;
      v += 0.4 * (((s.regPop || {})[c.reg] ?? 1) - 1) - ((s.terrFx && s.terrFx.cong[c.id]) || 0);
      if (P && P.ring === c.id && metroP) v -= metroP.state === 'done' ? 0.18 : 0.18 * (metroP.prog || 0) * 0.5;
      if (s.levEff && s.levEff.teletravail !== undefined && LEV.teletravail) v -= 0.05 * (s.levEff.teletravail - LEV.teletravail.start);
      return { id: c.id, name: c.name, v: clamp(v, 0.05, 1) };
    });
  }
  function congestionAvg(s) { const l = congestion(s); return l.length ? l.reduce((a, x) => a + x.v, 0) / l.length : 0.5; }
  // la carte retient les événements qui ont un lieu : une ville ou une région nommée dans le journal
  function mapEventFromLog(s, type, text) {
    if (!s || !s.turn && s.turn !== 0) return;
    if (!['crise', 'bonus', 'election', 'event', 'vote-ok', 'vote-ko'].includes(type)) return;
    const G = geoOf(); let where = null;
    let best = Infinity;
    G.cities.forEach(c => { const i = c.minor ? -1 : text.indexOf(c.name); if (i >= 0 && i < best) { best = i; where = { lon: c.lon, lat: c.lat, place: c.name }; } });
    REGIONS.forEach(r => { const i = r.name ? text.indexOf(r.name) : -1; if (i >= 0 && i < best) { const cs = G.cities.filter(c => c.reg === r.id && !c.minor).sort((a, b) => b.pop - a.pop); if (cs[0]) { best = i; where = { lon: cs[0].lon, lat: cs[0].lat, place: r.name }; } } });
    if (!where) for (const p of (G.plants || [])) { if (text.includes(p[0])) { where = { lon: p[1], lat: p[2], place: p[0] }; break; } }
    if (!where) return;
    (s.mapEv = s.mapEv || []).unshift({ turn: s.turn, type, text, ...where });
    if (s.mapEv.length > 40) s.mapEv.length = 40;
  }
  // --- entretien des réseaux : routes, rails et ponts vieillissent ; sans entretien, les incidents se multiplient
  function netInit(s) { s.net = { cond: 0.72, cond0: 0.72, inc: [] }; }
  function netTarget(s) { return clamp(0.72 + 1.2 * pe(s, 'infrastructures') + 0.6 * pe(s, 'transports') + (LEV.entretien ? 0.035 * lv(s, 'entretien') : 0), 0.2, 0.98); }
  function netTurn(s, report) {
    const N = s.net; if (!N) return;
    N.cond = clamp(N.cond + (netTarget(s) - N.cond) * 0.06, 0.1, 1);
    const p = 0.03 + 0.5 * Math.max(0, 0.7 - N.cond);
    if (!s.forecast && rand(s) < p) {
      const G = geoOf(), seg = G.roads[Math.floor(rand(s) * G.roads.length)], a = geoCity(seg[0]), b = geoCity(seg[1]);
      const kinds = [['Un pont fermé d’urgence', 'entre'], ['Une ligne ferroviaire coupée après un éboulement', 'entre'], ['Un viaduc interdit aux poids lourds', 'entre'], ['Un tunnel fermé pour travaux urgents', 'entre']];
      const k = kinds[Math.floor(rand(s) * kinds.length)];
      const txt = `${k[0]} ${k[1]} ${a.name} et ${b.name} : détours, retards, colère des élus locaux.`;
      N.inc.unshift({ turn: s.turn, a: a.id, b: b.id, text: txt }); if (N.inc.length > 12) N.inc.length = 12;
      s.ind.infrastructures = clamp(s.ind.infrastructures - 0.006, 0.01, 0.99);
      s.regionTemp[a.reg] = (s.regionTemp[a.reg] || 0) - 0.012;
      log(s, 'crise', txt);
    }
  }
  // --- fret : les ports exportent, le fret ferroviaire relie l'arrière-pays ; un port saturé freine les exportations
  function freightStats(s) {
    const G = geoOf(), t = tradeStats(s), ports = G.cities.filter(c => c.port);
    const pDone = projectDone(s, 'port'), cDone = projectDone(s, 'canal');
    const cap = 1 + (pDone ? 0.18 : 0) + (cDone ? 0.08 : 0) + ((s.terrFx && s.terrFx.port) || 0) + 0.25 * (s.ind.infrastructures - ((s.indStart || {}).infrastructures ?? 0.5));
    const load = (t.exports / (s.pLvl || 1) / (s.exp0 || t.exports)) / cap * 0.88;
    const tot = ports.reduce((a, c) => a + c.pop * c.port, 0) || 1;
    const sea = 0.55 * t.exports;
    return { load, cap, exports: t.exports, rows: ports.map(c => ({ id: c.id, name: c.name, v: sea * c.pop * c.port / tot })), rail: 0.1 * t.exports * (cDone ? 1.3 : 1) * (0.7 + 0.6 * (s.net ? s.net.cond : 0.72)) };
  }
  // --- les ports un par un : trafic, capacité, ce qui l'augmente, et ce que coûte la saturation
  function portStats(s) {
    if (!s.exp0) return null;
    const G = geoOf(), F = freightStats(s), ports = G.cities.filter(c => c.port), t = tradeStats(s);
    const sea = 0.55 * t.exports, sea0 = 0.55 * s.exp0 * (s.pLvl || 1);
    const pDone = projectDone(s, 'port'), cDone = projectDone(s, 'canal');
    const infra = 0.25 * (s.ind.infrastructures - ((s.indStart || {}).infrastructures ?? 0.5));
    const ext = id => (s.builds || []).filter(x => x.type === 'port' && x.a === id);
    const tot = ports.reduce((a, c) => a + c.pop * c.port, 0) || 1, base = sea0 / 0.88;
    const big = [...ports].sort((a, b) => b.pop * b.port - a.pop * a.port)[0];
    const parts = [
      { label: 'Capacité d’origine des quais', value: 1, how: null },
      ...(pDone ? [{ label: 'Grand port à conteneurs (grand projet)', value: 0.18 }] : []),
      ...(cDone ? [{ label: 'Canal à grand gabarit', value: 0.08 }] : []),
      ...((s.builds || []).filter(x => x.type === 'port' && x.state === 'done').map(x => ({ label: 'Extension du port de ' + geoCity(x.a).name, value: 0.12 }))),
      ...(Math.abs(infra) > 0.005 ? [{ label: infra > 0 ? 'Réseaux mieux entretenus (grues, dragage, accès)' : 'Réseaux mal entretenus (accès, dragage en retard)', value: infra }] : [])
    ];
    const rows = ports.map(c => {
      const sh = c.pop * c.port / tot, e = ext(c.id), done = e.filter(x => x.state === 'done').length;
      const cap = base * sh * (1 + infra) + base * (0.12 * done + (pDone && c.id === big.id ? 0.18 : 0) + (cDone && c.id === big.id ? 0.08 : 0));
      const traffic = sea * sh;
      return { id: c.id, name: c.name, reg: c.reg, traffic, cap, load: traffic / cap, done, run: e.filter(x => x.state === 'run').map(x => ({ left: Math.max(0, Math.ceil((1 - x.prog) * x.q)) })) };
    }).sort((a, b) => b.traffic - a.traffic);
    // ce que coûte la saturation : moins de compétitivité à l'export
    const EXP = (CUR && CUR.exp) || 0.3, sc = s.gdp / GDP0;
    const lossNow = F.load > 1 ? EXP * GDP0 * sc * 1.6 * 0.1 * (F.load - 1) : 0;
    // au rythme des quatre derniers trimestres, quand la saturation arrive-t-elle ?
    const h = s.history.filter(x => x.tr), g = h.length >= 5 ? Math.pow(h[h.length - 1].tr.x / h[h.length - 5].tr.x, 1) - 1 : 0.012;
    const yrs = F.load >= 1 ? 0 : g > 0.001 ? Math.log(1 / F.load) / Math.log(1 + g) : null;
    const extCost = BUILD.port.cost * s.gdp / (s.gdp0 || s.gdp);
    return { load: F.load, cap: F.cap, capMd: sea / F.load, traffic: sea, share: 0.55, parts, rows, lossNow, growth: g, yrs, rail: F.rail,
      ext: { cost: extCost, years: BUILD.port.q() / 4, gain: 0.12, gainMd: base * 0.12, slots: MAX_BUILDS - (s.builds || []).filter(x => x.state === 'run').length },
      gp: (s.projects || []).find(p => p.id === 'port') || null, gpDone: pDone };
  }
  // --- migrations entre régions : on part des régions sans emploi ou trop chères vers celles qui embauchent
  function internalMigration(s) {
    const re = regionEco(s), uNat = re.reduce((a, r) => a + r.u, 0) / re.length, pNat = re.reduce((a, r) => a + r.price, 0) / re.length;
    const att = re.map((r, k) => ({ k, id: r.id, a: -0.35 * (r.u - uNat) - 0.012 * (r.price - pNat) + 2.5 * (r.svc - 1) + 0.15 * ((s.regionTemp || {})[r.id] || 0) * 10 }));
    const pop = s.demo ? s.demo.pop : 66;
    const flows = [];
    att.forEach(x => att.forEach(y => { const d = y.a - x.a; if (d > 0.15) flows.push({ from: x.id, to: y.id, n: Math.round(d * pop * 0.6) }); }));
    return { att, flows: flows.sort((a, b) => b.n - a.n).slice(0, 5) };
  }
  // --- implantations : un investisseur cherche un site ; vous choisissez la région et l'aide
  const INVESTORS = [
    { name: 'un fabricant de batteries asiatique', sector: 'automobile', jobs: 3000, art: 'une', kind: 'Gigafactory de batteries', need: { energy: 0.45, port: 0.2, labor: 0.35 } },
    { name: 'un géant américain des semi-conducteurs', sector: 'numerique', jobs: 2500, art: 'une', kind: 'Usine de puces électroniques', need: { energy: 0.4, skill: 0.4, labor: 0.2 } },
    { name: 'un laboratoire pharmaceutique européen', sector: 'pharma', jobs: 1200, art: 'une', kind: 'Usine de médicaments', need: { skill: 0.5, labor: 0.3, port: 0.2 } },
    { name: 'un constructeur aéronautique', sector: 'aeronautique', jobs: 2000, art: 'une', kind: 'Chaîne d’assemblage', need: { skill: 0.45, port: 0.25, labor: 0.3 } },
    { name: 'un hébergeur de données', sector: 'numerique', jobs: 600, art: 'un', kind: 'Centre de données géant', need: { energy: 0.7, skill: 0.3 } },
    { name: 'un groupe de l’hydrogène vert', sector: 'energie', jobs: 900, art: 'un', kind: 'Électrolyseur et usine d’acier vert', need: { energy: 0.6, port: 0.3, labor: 0.1 } }
  ];
  const IND_OF_SECTOR = { automobile: 'automobile', numerique: 'tech', pharma: 'medicaments', aeronautique: 'aeronautique', energie: 'industrie' };
  function siteScore(s, inv, c) {
    const re = regionEco(s), k = REGIONS.findIndex(r => r.id === c.reg), r = re[k], G = geoOf();
    const plants = (G.plants || []).filter(p => Math.hypot(p[1] - c.lon, p[2] - c.lat) < 1.6).length;
    const energy = clamp(0.35 + 0.15 * plants + 0.4 * (s.ind.energie - 0.5), 0, 1);
    const labor = clamp((r.u - 4) / 8, 0, 1), skill = clamp(0.3 + 0.12 * Math.log(1 + c.pop) + 0.5 * (s.ind.education - 0.5) + ((s.terrFx && s.terrFx.skill[c.reg]) || 0), 0, 1), port = c.port ? clamp(0.85 + ((s.builds || []).some(x => x.type === 'port' && x.state === 'done' && x.a === c.id) ? 0.15 : 0), 0, 1) : 0.2;
    const linked = G.rail.some(e => e.includes(c.id)) || (s.builds || []).some(x => (x.type === 'lgv' || x.type === 'autoroute') && x.state === 'done' && (x.a === c.id || x.b === c.id));
    const loc = s.loc && s.loc.reg[c.reg] ? s.loc.reg[c.reg].rel : 0.5;
    const parts = { energy, labor, skill, port };
    parts.connect = linked ? 1 : 0.35;
    const fit = Object.entries(inv.need).reduce((a, [k2, w]) => a + w * parts[k2], 0);
    return { parts, loc, score: clamp(0.6 * fit + 0.25 * loc + 0.15 * parts.connect, 0, 1) };
  }
  function investTurn(s, report) {
    const I_ = s.invest = s.invest || { offer: null, sites: [], at: -4 };
    if (I_.offer && s.turn > I_.offer.expires) {
      const nb = NEIGHBORS.filter(n => n.union)[Math.floor(rand(s) * 3)];
      log(s, 'crise', `${capFirst(I_.offer.kind.toLowerCase())} : faute de réponse, ${I_.offer.name} s’installe en ${nb ? nb.name : 'Europe de l’Est'}.`);
      I_.offer = null; I_.at = s.turn;
    }
    if (!I_.offer && s.turn - I_.at >= 5 && s.turn >= 2 && !s.forecast) {
      const attr = firmEconomy(s).attr;
      if (s.turn - I_.at >= 9 || rand(s) < 0.25 + 0.6 * Math.max(0, attr - 0.4)) {
        const inv = INVESTORS[Math.floor(rand(s) * INVESTORS.length)], G = geoOf();
        const cands = G.cities.filter(c => !c.minor).map(c => ({ c, sc: siteScore(s, inv, c).score + rand(s) * 0.15 })).sort((a, b) => b.sc - a.sc);
        const pick = []; cands.forEach(x => { if (pick.length < 3 && !pick.some(p => p.reg === x.c.reg)) pick.push(x.c); });
        const rv = geoOf().rivals || ['un pays voisin'];
        I_.offer = { ...inv, expires: s.turn + 2, cands: pick.map(c => c.id), rival: { name: rv[Math.floor(rand(s) * rv.length)], score: clamp(0.58 + gauss(s) * 0.06, 0.4, 0.75) } };
        // sans l'onglet Pays, le meilleur site est proposé d'office : l'attractivité du pays décide
        if (!PAYS_ON) { const best = pick.map(c => c.id).sort((a, b) => investOdds(s, b, 0) - investOdds(s, a, 0))[0]; investChoose(s, best, 0); return; }
        log(s, 'event', `${capFirst(inv.name)} cherche un site pour ${inv.art} ${inv.kind.toLowerCase()} (${nf(inv.jobs)} emplois). Trois sites sont en lice : ${pick.map(c => c.name).join(', ')}.`);
        (report.events = report.events || []).push({ kind: 'invest', title: 'Un investisseur cherche un site', text: `${capFirst(inv.name)} : ${inv.art} ${inv.kind.toLowerCase()}, ${nf(inv.jobs)} emplois. Choisissez le site sur la carte.`, cost: 0, good: true });
      }
    }
  }
  const nf = v => Math.round(v).toLocaleString('fr-FR').replace(/ | /g, ' ');
  function investOdds(s, cityId, aid) {
    const I_ = s.invest; if (!I_ || !I_.offer) return 0;
    const c = geoCity(cityId); const sc = siteScore(s, I_.offer, c);
    const rv = I_.offer.rival ? I_.offer.rival.score : 0.62;
    return clamp(sigmoid(7 * (sc.score - rv) + 1.8 * aid + 1.5 * (firmEconomy(s).attr - 0.45)), 0.05, 0.97);
  }
  function investChoose(s, cityId, aid) {
    const I_ = s.invest; if (!I_ || !I_.offer || !I_.offer.cands.includes(cityId)) return { ok: false };
    const O = I_.offer, c = geoCity(cityId), p = investOdds(s, cityId, aid), sc = s.gdp / GDP0;
    const cost = aid * O.jobs / 1000 * 0.35 * sc;
    I_.offer = null; I_.at = s.turn;
    if (rand(s) < p) {
      s.debt += cost;
      I_.sites.push({ kind: O.kind, sector: O.sector, jobs: O.jobs, city: c.id, reg: c.reg, turn: s.turn, aid: cost });
      s.regionTemp[c.reg] = (s.regionTemp[c.reg] || 0) + 0.04;
      if (s.loc && s.loc.reg[c.reg]) s.loc.reg[c.reg].rel = clamp(s.loc.reg[c.reg].rel + 0.08, 0, 1);
      s.capital = clamp(s.capital + 3, 0, CAP_MAX);
      log(s, 'bonus', `${O.kind} à ${c.name} : ${O.name} choisit votre pays, ${nf(O.jobs)} emplois à la clé${cost > 0.05 ? ` (${cost.toFixed(1).replace('.', ',')} Md€ d’aides)` : ''}.`);
      s.mood = moods(s).m; s.poll = poll(s).value;
      return { ok: true, won: true };
    }
    log(s, 'crise', `${O.kind} : ${O.name} préfère finalement ${O.rival ? O.rival.name : 'un pays voisin'} à ${c.name}.`);
    return { ok: true, won: false };
  }
  function sitesJobsByRegion(s) { const out = {}; ((s.invest && s.invest.sites) || []).forEach(x => { out[x.reg] = (out[x.reg] || 0) + x.jobs / 1e6; }); return out; }
  function investStats(s) {
    const I_ = s.invest || { offer: null, sites: [] };
    return { offer: I_.offer ? { ...I_.offer, cands: I_.offer.cands.map(id => { const c = geoCity(id), sc = siteScore(s, I_.offer, c); return { ...c, ...sc, odds: [0, 0.5, 1].map(a => investOdds(s, id, a)), cost: [0, 0.5, 1].map(a => a * I_.offer.jobs / 1000 * 0.35 * s.gdp / GDP0) }; }) } : null, sites: I_.sites };
  }
  // --------------------------------------------------------------------------- construire sur la carte
  // lignes, autoroutes, hôpitaux, universités, ports, parcs d'énergie et protections climatiques choisis ville par ville ;
  // les régions s'en souviennent dans les urnes, expriment leurs attentes, et la géographie économique se déforme
  const BUILD = {
    lgv: { name: 'Ligne à grande vitesse', short: 'LGV', link: 1, perKm: 0.025, base: 0.6, q: km => 10 + Math.round(km / 40), cap: 3, desc: 'Rapproche deux bassins d’emploi : désature les axes, fait baisser le chômage du plus fragile, diffuse les prix du logement.' },
    autoroute: { name: 'Autoroute', short: 'Autoroute', link: 1, perKm: 0.012, base: 0.2, q: km => 6 + Math.round(km / 60), cap: 2, desc: 'Désenclave les territoires ruraux et désature un peu les villes ; les écologistes s’y opposent.' },
    hopital: { name: 'Hôpital', short: 'Hôpital', cost: 0.9, q: () => 10, cap: 2, desc: 'Fait reculer le désert médical de la région, raccourcit l’attente aux urgences.' },
    universite: { name: 'Université', short: 'Université', cost: 1.2, q: () => 12, cap: 2, desc: 'Forme les ingénieurs et chercheurs que les investisseurs cherchent ; la région devient plus attractive.' },
    port: { name: 'Extension portuaire', short: 'Port', cost: 2.0, q: () => 12, cap: 2, port: 1, desc: 'Désature le fret, soutient les exportations, attire l’industrie lourde.' },
    digue: { name: 'Protection climatique', short: 'Protection', cost: 1.5, q: () => 8, cap: 2, zone: 1, desc: 'Digues, réserves d’eau ou coupe-feux selon le risque : les dégâts de la prochaine catastrophe sont divisés par deux.' }
  };
  const MAX_BUILDS = 5;
  function kmBetween(a, b) { const R = 6371, t = Math.PI / 180, dLa = (b.lat - a.lat) * t, dLo = (b.lon - a.lon) * t; const h = Math.sin(dLa / 2) ** 2 + Math.cos(a.lat * t) * Math.cos(b.lat * t) * Math.sin(dLo / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(h)) * 1.2; }
  function regStance(s, reg) { return s.loc && s.loc.reg[reg] ? locStance(s.loc.reg[reg]) : 'neutre'; }
  // ce chantier existe-t-il déjà (réseau réel, terminé ou en cours), dans un sens ou dans l'autre ?
  function buildExists(s, type, a, b) {
    const same = (x, y) => (x[0] === a && x[1] === b) || (x[0] === b && x[1] === a);
    const mine = (s.builds || []).filter(x => x.type === type && x.state !== 'cancel');
    if (BUILD[type] && BUILD[type].link) {
      if (mine.some(x => same([x.a, x.b]))) return true;
      if (type === 'lgv' && geoOf().rail.some(same)) return true;
      if (type === 'autoroute' && (geoOf().roads || []).some(same)) return true;
      return false;
    }
    if (type === 'hopital' || type === 'universite') return mine.some(x => x.a === a);
    if (type === 'port') return mine.some(x => x.a === a && x.state === 'run');
    if (type === 'digue') { const z = (geoOf().zones || []).find(z => z.city === a); return mine.some(x => x.a === a) || !!(z && (s.protect || {})[z.id]); }
    return false;
  }
  function buildPreview(s, type, a, b) {
    const B = BUILD[type], A = geoCity(a), Bc = b ? geoCity(b) : null, sc = s.gdp / GDP0;
    if (!B || !A || (B.link && !Bc)) return null;
    if (B.port && !A.port) return { error: 'Il faut une ville portuaire.' };
    if (B.link && a === b) return { error: 'Choisissez deux villes différentes.' };
    const km = B.link ? Math.round(kmBetween(A, Bc)) : 0;
    const raw = B.link ? B.base + B.perKm * km : B.cost, regs = [...new Set([A.reg, ...(Bc ? [Bc.reg] : [])])];
    const stances = regs.map(r => regStance(s, r)), friendly = stances.filter(x => x === 'ami').length / regs.length, hostile = stances.filter(x => x === 'hostile').length / regs.length;
    const cost = raw * sc * (1 - 0.15 * friendly);
    const q = B.q(km);
    const exists = buildExists(s, type, a, b);
    const zone = B.zone ? (geoOf().zones || []).find(z => z.city === a) : null;
    if (B.zone && !zone) return { error: 'Aucune zone à risque identifiée autour de cette ville.' };
    return { type, a, b, A, B: Bc, km, cost, perYear: cost / (q / 4), q, regs, hostile, friendly, exists, zone, risk: clamp(0.04 + 0.12 * hostile + (type === 'autoroute' ? 0.05 : 0), 0, 0.4), capital: B.cap };
  }
  function buildLaunch(s, type, a, b) {
    const P = buildPreview(s, type, a, b);
    if (!P || P.error) return { ok: false, error: P ? P.error : 'Choix incomplet.' };
    if (P.exists) return { ok: false, error: 'Cette liaison existe déjà.' };
    if ((s.builds || []).filter(x => x.state === 'run').length >= MAX_BUILDS) return { ok: false, error: `Cinq chantiers à la fois au plus : les entreprises du bâtiment ne suivraient pas.` };
    s.builds = s.builds || [];
    const id = 'b' + (s.buildN = (s.buildN || 0) + 1);
    s.builds.push({ id, type, a, b: b || null, km: P.km, cost: P.cost, q: P.q, prog: 0, start: s.turn, state: 'run', delays: 0, regs: P.regs, zone: P.zone ? P.zone.id : null });
    if (type === 'autoroute') s.moodTemp.ecologistes = (s.moodTemp.ecologistes || 0) - 0.02;
    log(s, 'info', `Chantier lancé : ${BUILD[type].name.toLowerCase()} ${P.B ? `entre ${P.A.name} et ${P.B.name}` : `à ${P.A.name}`} (${P.cost.toFixed(1).replace('.', ',')} Md€, ${Math.round(P.q / 4 * 10) / 10} ans).`);
    s.regionTemp[P.A.reg] = (s.regionTemp[P.A.reg] || 0) + 0.02;
    return { ok: true, id };
  }
  function buildSpend(s) { return (s.builds || []).filter(x => x.state === 'run').reduce((a, x) => a + x.cost / (x.q / 4), 0); }
  function buildsTurn(s, report) {
    (s.builds || []).filter(x => x.state === 'run').forEach(x => {
      const P = { hostile: x.regs.filter(r => regStance(s, r) === 'hostile').length / x.regs.length };
      const pDelay = 0.04 + 0.3 * overheat(s) + 0.12 * P.hostile + (s.net ? 0.1 * Math.max(0, 0.6 - s.net.cond) : 0);
      if (rand(s) < pDelay) { x.delays++; x.cost *= 1.03; if (!s.forecast && x.delays % 2 === 1) { const A = geoCity(x.a), Bc = x.b ? geoCity(x.b) : null; log(s, 'crise', `${BUILD[x.type].name} ${Bc ? `${A.name}–${Bc.name}` : `de ${A.name}`} : retard sur le chantier${P.hostile ? ', la région traîne des pieds' : overheat(s) > 0.1 ? ', les entreprises du bâtiment sont débordées' : ''}.`); } }
      else x.prog += 1 / x.q;
      if (x.prog >= 1) buildDone(s, x, report);
    });
  }
  function buildDone(s, x, report) {
    x.state = 'done'; x.end = s.turn;
    const A = geoCity(x.a), Bc = x.b ? geoCity(x.b) : null, T = BUILD[x.type];
    const mem = (r, v) => { s.regMem = s.regMem || {}; s.regMem[r] = (s.regMem[r] || 0) + v / (1 + 15 * (s.regMem[r] || 0)); };
    const L = s.terrFx = s.terrFx || { cong: {}, link: {}, docs: {}, skill: {}, port: 0 };
    if (x.type === 'lgv' || x.type === 'autoroute') {
      const k = x.type === 'lgv' ? 1 : 0.5;
      [A, Bc].forEach(c => { L.cong[c.id] = (L.cong[c.id] || 0) + 0.05 * k; mem(c.reg, 0.03 * k); });
      // le bassin le plus fragile profite le plus de la liaison
      const re = regionEco(s), ka = REGIONS.findIndex(r => r.id === A.reg), kb = REGIONS.findIndex(r => r.id === Bc.reg);
      if (ka >= 0 && kb >= 0 && ka !== kb) { const weak = re[ka].u > re[kb].u ? A.reg : Bc.reg; L.link[weak] = (L.link[weak] || 0) + 0.5 * k; }
      s.ind.infrastructures = clamp(s.ind.infrastructures + 0.006 * k, 0.01, 0.99);
      if (x.type === 'autoroute') s.moodTemp.ruraux = (s.moodTemp.ruraux || 0) + 0.015;
    }
    if (x.type === 'hopital') { L.docs[A.reg] = (L.docs[A.reg] || 0) + 0.12; mem(A.reg, 0.035); s.ind.sante = clamp(s.ind.sante + 0.003, 0.01, 0.99); }
    if (x.type === 'universite') { L.skill[A.reg] = (L.skill[A.reg] || 0) + 0.12; mem(A.reg, 0.025); s.ind.innovation = clamp(s.ind.innovation + 0.004, 0.01, 0.99); }
    if (x.type === 'port') { L.port += 0.12; mem(A.reg, 0.025); s.ind.exportations = clamp(s.ind.exportations + 0.005, 0.01, 0.99); }
    if (x.type === 'eolien') { s.pol.renouvelables = clamp(s.pol.renouvelables + 0.02, 0, 1); s.eff.renouvelables = clamp(s.eff.renouvelables + 0.02, 0, 1); mem(A.reg, 0.01); }
    if (x.type === 'digue') { (s.protect = s.protect || {})[x.zone] = true; mem(A.reg, 0.02); }
    s.capital = clamp(s.capital + 1, 0, CAP_MAX);
    const txt = `${T.name} ${Bc ? `${A.name}–${Bc.name}` : `de ${A.name}`} mis${T.name.startsWith('Ligne') || T.name.startsWith('Autoroute') || T.name.startsWith('Extension') || T.name.startsWith('Protection') || T.name.startsWith('Université') ? 'e' : ''} en service.`;
    if (!s.forecast) { log(s, 'bonus', txt + ' Les habitants s’en souviendront dans les urnes.'); (report.events = report.events || []).push({ kind: 'build', title: 'Inauguration', text: txt, cost: 0, good: true }); }
    needsCheck(s);
  }
  // les attentes des régions : deux au plus, chiffrées, vérifiées chaque trimestre
  function regionNeeds(s) {
    const G = geoOf(), re = regionEco(s), uNat = re.reduce((a, r) => a + r.u, 0) / re.length, cong = congestion(s), out = [];
    const docs = typeof regionDocs === 'function' && s.phys ? regionDocs(s) : [];
    const railTo = new Set(); const cap = G.cities[0].id;
    const edges = [...G.rail, ...(s.builds || []).filter(x => x.type === 'lgv' && x.state === 'done').map(x => [x.a, x.b])];
    const seen = new Set([cap]), stack = [cap]; while (stack.length) { const c = stack.pop(); edges.forEach(([a, b]) => { const n = a === c ? b : b === c ? a : null; if (n && !seen.has(n)) { seen.add(n); stack.push(n); } }); }
    REGIONS.forEach((r, k) => {
      const main = G.cities.filter(c => c.reg === r.id && !c.minor).sort((a, b) => b.pop - a.pop)[0]; if (!main) return;
      const list = [];
      const d = docs[k]; if (d && d.desert) list.push({ type: 'hopital', city: main.id, text: `Un hôpital à ${main.name} : la région manque de médecins` });
      const cg = cong.find(c => G.cities.find(x => x.id === c.id && x.reg === r.id) && c.v > 0.47); if (cg) list.push({ type: 'lien', city: cg.id, text: `Désaturer ${cg.name} : une nouvelle ligne ou autoroute` });
      if (re[k].u > uNat + 1.2) list.push({ type: 'usine', city: main.id, text: `Des emplois : attirer une usine dans la région (chômage ${re[k].u.toFixed(1).replace('.', ',')} %)` });
      if (main.id !== cap && !seen.has(main.id) && main.pop >= 0.4) list.push({ type: 'lgv', city: main.id, text: `Relier ${main.name} à la capitale en grande vitesse` });
      const z = (G.zones || []).find(z => z.reg === r.id && (s.zoneHit || {})[z.id] >= s.turn - 8 && !(s.protect || {})[z.id]); if (z) list.push({ type: 'digue', city: z.city, text: `Protéger ${z.name} après la dernière catastrophe` });
      list.slice(0, 2).forEach(n => { const key = r.id + ':' + n.type; out.push({ ...n, reg: r.id, key, since: (s.needSince || {})[key] ?? s.turn }); });
    });
    return out;
  }
  function needMet(s, n) {
    const done = (s.builds || []).filter(x => x.state === 'done' && x.end >= n.since);
    if (n.type === 'hopital') return done.some(x => x.type === 'hopital' && geoCity(x.a).reg === n.reg);
    if (n.type === 'lien') return done.some(x => (x.type === 'lgv' || x.type === 'autoroute') && (x.a === n.city || x.b === n.city));
    if (n.type === 'lgv') return done.some(x => x.type === 'lgv' && (x.a === n.city || x.b === n.city));
    if (n.type === 'digue') return done.some(x => x.type === 'digue' && x.a === n.city);
    if (n.type === 'usine') return ((s.invest && s.invest.sites) || []).some(x => x.reg === n.reg && x.turn >= n.since);
    return false;
  }
  // un chantier déjà engagé répond à l'attente : la région patiente
  function needUnderway(s, n) {
    const run = (s.builds || []).filter(x => x.state === 'run');
    if (n.type === 'hopital') return run.some(x => x.type === 'hopital' && geoCity(x.a).reg === n.reg);
    if (n.type === 'lien') return run.some(x => (x.type === 'lgv' || x.type === 'autoroute') && (x.a === n.city || x.b === n.city));
    if (n.type === 'lgv') return run.some(x => x.type === 'lgv' && (x.a === n.city || x.b === n.city));
    if (n.type === 'digue') return run.some(x => x.type === 'digue' && x.a === n.city);
    return false;
  }
  function needsCheck(s) {
    s.needSince = s.needSince || {}; s.needDone = s.needDone || {};
    regionNeeds(s).forEach(n => {
      if (s.needSince[n.key] === undefined) s.needSince[n.key] = s.turn;
      if (needMet(s, n) && !s.needDone[n.key]) {
        s.needDone[n.key] = s.turn; delete s.needSince[n.key];
        if (s.loc && s.loc.reg[n.reg]) s.loc.reg[n.reg].rel = clamp(s.loc.reg[n.reg].rel + 0.1, 0, 1);
        (s.regMem = s.regMem || {})[n.reg] = (s.regMem[n.reg] || 0) + 0.03; s.capital = clamp(s.capital + 2, 0, CAP_MAX);
        if (!s.forecast) log(s, 'bonus', `${REGIONS.find(r => r.id === n.reg).name} : attente satisfaite (${n.text.split(' :')[0].charAt(0).toLowerCase() + n.text.split(' :')[0].slice(1)}). Le président de région salue l’effort.`);
      }
    });
  }
  const PAYS_ON = false; // l'onglet Pays (carte, chantiers régionaux) est mis de côté : ses attentes ne pénalisent plus
  function needsTurn(s) {
    needsCheck(s);
    if (!PAYS_ON) { Object.keys(s.regMem || {}).forEach(r => { s.regMem[r] *= 0.97; }); return; }
    regionNeeds(s).forEach(n => {
      const age = s.turn - n.since;
      if (needUnderway(s, n) || n.type === 'usine') return;
      if (age >= 8) { s.regionTemp[n.reg] = (s.regionTemp[n.reg] || 0) - 0.004; if (!s.forecast && age % 6 === 0 && s.loc && s.loc.reg[n.reg]) log(s, 'crise', `${s.loc.reg[n.reg].name} (${REGIONS.find(r => r.id === n.reg).name}) dénonce « l’abandon de nos territoires » : ${n.text.charAt(0).toLowerCase() + n.text.slice(1)}.`); }
    });
    // la mémoire électorale des chantiers s'efface lentement
    Object.keys(s.regMem || {}).forEach(r => { s.regMem[r] *= 0.97; });
  }
  // population des régions : les migrations internes s'appliquent chaque année
  function migrationsYear(s) {
    const M_ = internalMigration(s), pop = s.demo ? s.demo.pop : 66;
    s.regPop = s.regPop || {};
    M_.flows.forEach(f => { const d = f.n / 1000 / pop; s.regPop[f.from] = (s.regPop[f.from] ?? 1) - d * 2; s.regPop[f.to] = (s.regPop[f.to] ?? 1) + d * 2; });
    Object.keys(s.regPop).forEach(r => { s.regPop[r] = clamp(s.regPop[r], 0.85, 1.15); });
  }
  // risques climatiques localisés
  function climateZone(s, kind) {
    const Z = (geoOf().zones || []).filter(z => z.types.includes(kind)); if (!Z.length) return null;
    return Z[Math.floor(rand(s) * Z.length)];
  }
  function buildStats(s) {
    return { list: (s.builds || []).map(x => ({ ...x, T: BUILD[x.type], A: geoCity(x.a), B: x.b ? geoCity(x.b) : null })), max: MAX_BUILDS, needs: regionNeeds(s), regMem: s.regMem || {}, regPop: s.regPop || {}, protect: s.protect || {}, zoneHit: s.zoneHit || {}, zones: geoOf().zones || [] };
  }
  // --------------------------------------------------------------------------- conseiller territorial
  // pour chaque chantier possible : ce qu'il rapporte dans les urnes (mesuré sur le vrai sondage), à l'économie,
  // aux attentes des régions, ce qu'il coûte, et s'il sera inauguré avant l'élection
  function buildImpact(s, type, a, b) {
    const P = buildPreview(s, type, a, b); if (!P || P.error) return null;
    const A = geoCity(a), Bc = b ? geoCity(b) : null, T = BUILD[type], k = type === 'lgv' ? 1 : 0.5;
    const memAdd = {};
    if (T.link) [A, Bc].forEach(c => { memAdd[c.reg] = (memAdd[c.reg] || 0) + 0.03 * k; });
    else memAdd[A.reg] = { hopital: 0.035, universite: 0.025, port: 0.025, eolien: 0.01, digue: 0.02 }[type] || 0.02;
    // effet électoral mesuré : on ajoute le souvenir du chantier et on refait le sondage
    const before = poll(s), save = { ...(s.regMem || {}) };
    s.regMem = { ...save }; Object.entries(memAdd).forEach(([r, v]) => { s.regMem[r] = (s.regMem[r] || 0) + v / (1 + 15 * (s.regMem[r] || 0)); });
    const after = poll(s); s.regMem = save;
    const regs = Object.keys(memAdd).map(r => { const kk = REGIONS.findIndex(x => x.id === r); return { id: r, name: REGIONS[kk].name, d: after.byRegion[kk] - before.byRegion[kk], now: before.byRegion[kk] }; });
    const needs = regionNeeds(s).filter(n => (n.type === type && (n.city === a || n.city === b || (type === 'hopital' && n.reg === A.reg))) || (n.type === 'lien' && T.link && (n.city === a || n.city === b)) || (n.type === 'lgv' && type === 'lgv' && (n.city === a || n.city === b)));
    const eco = [];
    if (T.link) {
      const re = regionEco(s), ka = REGIONS.findIndex(r => r.id === A.reg), kb = REGIONS.findIndex(r => r.id === Bc.reg);
      if (ka !== kb) { const weak = re[ka].u > re[kb].u ? ka : kb; eco.push(`Chômage ${REGIONS[weak].name} −${(0.5 * k).toFixed(2).replace('.', ',')} pt`); }
      eco.push(`Transports désaturés à ${A.name} et ${Bc.name}`);
    }
    if (type === 'hopital') eco.push('+12 % de médecins dans la région, attente aux urgences réduite');
    if (type === 'universite') eco.push('Qualifications de la région +12 : plus attractive pour les investisseurs');
    if (type === 'port') eco.push('Capacité des ports +8 % : exportations soutenues');
    if (type === 'eolien') eco.push('+2 points de renouvelables dans le mix électrique');
    if (type === 'digue') eco.push(`Dégâts divisés par deux lors de la prochaine catastrophe (${P.zone ? P.zone.name : ''})`);
    const nat = after.value - before.value, left = turnsLeft(s), intime = P.q <= left;
    const eff = (Math.max(0, nat) * 100 * (intime ? 1 : 0.5) + 0.6 * needs.length + 0.15 * eco.length) / Math.max(0.5, P.cost) * 10;
    return { type, a, b, name: T.name, place: Bc ? `${A.name} – ${Bc.name}` : A.name, cost: P.cost, perYear: P.perYear, q: P.q, km: P.km, nat, regs, needs, eco, intime, left, eff, defPt: P.perYear / s.gdp * 100, exists: P.exists, hostile: P.hostile };
  }
  function buildAdvice(s) {
    const G = geoOf(), cap = G.cities[0], cands = [], seen = new Set(), add = (t, a, b) => { const key = t + a + (b || ''); if (seen.has(key)) return; seen.add(key); if (buildExists(s, t, a, b) || (b && a === b)) return; const I_ = buildImpact(s, t, a, b); if (I_) cands.push(I_); };
    const running = new Set((s.builds || []).filter(x => x.state === 'run').map(x => x.type + x.a + (x.b || '')));
    const big = G.cities.filter(c => !c.minor && c.pop >= 0.4);
    const nearest = (c, pool) => pool.filter(x => x.id !== c.id).sort((x, y) => Math.hypot(x.lon - c.lon, x.lat - c.lat) - Math.hypot(y.lon - c.lon, y.lat - c.lat))[0];
    regionNeeds(s).forEach(n => {
      if (n.type === 'hopital') add('hopital', n.city);
      if (n.type === 'digue') add('digue', n.city);
      if (n.type === 'lgv') { const c = geoCity(n.city); add('lgv', n.city, cap.id); const nb = nearest(c, big.filter(x => x.pop >= 1)); if (nb) add('lgv', n.city, nb.id); }
      if (n.type === 'lien') { const c = geoCity(n.city), nb = nearest(c, big); if (nb) { add('lgv', c.id, nb.id); add('autoroute', c.id, nb.id); } }
    });
    const pl = poll(s);
    REGIONS.forEach((r, k) => { if (Math.abs(pl.byRegion[k] - 0.5) < 0.05) { const c = G.cities.filter(x => x.reg === r.id && !x.minor).sort((x, y) => y.pop - x.pop)[0]; if (c) { add('hopital', c.id); add('universite', c.id); } } });
    const fr = s.exp0 ? freightStats(s) : null; if (fr && fr.load > 0.95) { const p = G.cities.filter(c => c.port).sort((x, y) => y.pop - x.pop)[0]; if (p) add('port', p.id); }
    (G.zones || []).filter(z => !(s.protect || {})[z.id]).forEach(z => add('digue', z.city));
    return cands.filter(c => !running.has(c.type + c.a + (c.b || ''))).sort((x, y) => y.eff - x.eff).slice(0, 6);
  }
  // les meilleurs emplacements pour un type de chantier (et, pour une liaison, les meilleures destinations depuis a)
  function buildCands(s, type, a) {
    const G = geoOf(), T = BUILD[type]; if (!T) return [];
    const zones = G.zones || [];
    let pool;
    if (T.link && a) { const A = geoCity(a); pool = G.cities.filter(c => !c.minor && c.id !== a && kmBetween(A, c) < 700).map(c => [a, c.id]); }
    else if (T.link) pool = G.cities.filter(c => !c.minor && c.pop >= 0.3).map(c => [c.id, null]);
    else pool = G.cities.filter(c => (!c.minor || c.port) && (T.port ? c.port : T.zone ? zones.some(z => z.city === c.id) : true)).map(c => [c.id, null]);
    const out = [];
    pool.forEach(([x, y]) => {
      if (T.link && !y) { const nb = buildAdvice(s).filter(v => v.type === type && (v.a === x || v.b === x)); if (nb.length) out.push({ ...nb[0], a: x, b: null, from: true }); return; }
      if (buildExists(s, type, x, y)) return;
      const I_ = buildImpact(s, type, x, y); if (I_) out.push(I_);
    });
    return out.sort((p, q) => q.eff - p.eff).slice(0, 6);
  }
  // ce qui attend une décision de votre part dans l'onglet Pays
  function pendingMarkSeen(s) { s.pendSeen = s.pendSeen || {}; paysPending(s).forEach(x => { s.pendSeen[x.key] = s.turn; }); }
  function pendingUnseen(s) { return paysPending(s).filter(x => !x.seen).length; }
  function paysPending(s) {
    const out = [];
    if (!PAYS_ON) return out;
    if (s.invest && s.invest.offer) out.push({ kind: 'offer', key: 'offer:' + s.invest.offer.kind + ':' + (s.invest.at ?? 0), text: `Un investisseur attend votre réponse : ${s.invest.offer.kind.toLowerCase()}` });
    (s.projects || []).filter(p => p.state === 'debat' || p.state === 'financement').forEach(p => out.push({ kind: 'project', id: p.id, key: 'proj:' + p.id + ':' + p.state, text: `${GP[p.id].name} : ${p.state === 'debat' ? 'concerter ou passer outre' : 'choisir le financement'}` }));
    // une usine ne se décrète pas : l'attente reste en veille jusqu'à ce qu'un investisseur se présente
    regionNeeds(s).filter(n => s.turn - n.since >= 8 && n.type !== 'usine' && !needUnderway(s, n)).forEach(n => out.push({ kind: 'need', reg: n.reg, key: 'need:' + n.key + ':' + n.since, text: `${REGIONS.find(r => r.id === n.reg).name} s’impatiente : ${n.text.charAt(0).toLowerCase() + n.text.slice(1)}` }));
    out.forEach(x => { x.seen = !!(s.pendSeen || {})[x.key]; });
    return out;
  }
  // --------------------------------------------------------------------------- loi de financement de la Sécurité sociale : ce que change chaque choix
  function ssPreview(s, ondam) {
    const f = finances(s), base = f.lines.spending.filter(l => SS_HEALTH.includes(l.id)).reduce((a, l) => a + l.value, 0);
    const F0 = s.ssF || 1, F1 = clamp(F0 * (1 + (ondam - 0.025)), 0.85, 1.2);
    const moodOf = F => ({ retraites: 0.6, fonctionnaires: 0.5, familles: 0.3 });
    const grp = Object.fromEntries(Object.entries(moodOf()).map(([g, w]) => [g, w * (F1 - 1) * (F1 < 1 ? 1.6 : 1) - w * (F0 - 1) * (F0 < 1 ? 1.6 : 1)]));
    const sup = ssSupport(s, ondam);
    return { money: base * (F1 / F0 - 1), hop: (F1 / F0 - 1), grp, prob: sup.prob, yes: sup.yes, base };
  }
  // --------------------------------------------------------------------------- la course à l'intelligence artificielle
  // un indice de 0 à 100 : puissance de calcul, talents, recherche, champions, diffusion dans les entreprises
  const AI_BASE = { usa: 100, chine: 62, royaumeuni: 36, france: 30, allemagne: 29, coree: 27, canada: 25, japon: 23, inde: 20, italie: 15, espagne: 15, emirats: 18 };
  const AI_NAME = { usa: 'États-Unis', chine: 'Chine', royaumeuni: 'Royaume-Uni', france: 'France', allemagne: 'Allemagne', coree: 'Corée du Sud', canada: 'Canada', japon: 'Japon', inde: 'Inde', italie: 'Italie', espagne: 'Espagne', emirats: 'Émirats arabes unis' };
  const AI_GROW = { usa: 3.2, chine: 4.6, royaumeuni: 1.6, coree: 1.8, canada: 1.3, japon: 1.2, inde: 2.4, emirats: 2.2, france: 1.4, allemagne: 1.4, italie: 1.0, espagne: 1.1 };
  function aiParts(s) {
    const st = s.indStart || {}, d = k => (s.ind[k] ?? 0.5) - (st[k] ?? s.ind[k] ?? 0.5);
    const num = s.firms ? s.firms.find(f => f.id === 'numeris') : null, qx = s.firms ? s.firms.find(f => f.id === 'quantix') : null;
    const dc = ((s.invest && s.invest.sites) || []).filter(x => /données|puces/.test(x.kind)).length;
    const ph = s.phys ? (s.phys.price0 - powerPrice(s).value) : 0;
    return [
      { id: 'calcul', name: 'Puissance de calcul', icon: 'energie', v: 6 * dc + 0.12 * ph + (projectDone(s, 'stockage') ? 2 : 0) + (projectDone(s, 'reacteurs') ? 2 : 0), how: 'Électricité bon marché, centres de données attirés sur la carte', pol: 'nucleaire' },
      { id: 'talents', name: 'Talents', icon: 'universites', v: 22 * pe(s, 'universites') + 12 * d('education') + (LEV.immig_selection ? 0.08 * lv(s, 'immig_selection') : 0), how: 'Universités, école, immigration choisie', pol: 'universites' },
      { id: 'recherche', name: 'Recherche', icon: 'recherche', v: 26 * pe(s, 'recherche') + 30 * d('innovation'), how: 'Budget de la recherche publique, innovation', pol: 'recherche' },
      { id: 'champions', name: 'Champions nationaux', icon: 'tech', v: (num && !num.dead ? (num.stage === 'champion' ? 4 : num.stage === 'multi' ? 7 : 0) + 6 * ((num.h ?? 0.5) - 0.5) : -4) + (qx && !qx.dead ? 3 * ((qx.h ?? 0.5) - 0.5) : 0), how: 'Faire grandir les jeunes pousses du numérique', pol: 'numerique' },
      { id: 'adoption', name: 'Diffusion dans les entreprises', icon: 'entreprises', v: 60 * (((s.macro && s.macro.ai) ?? 0.15) - 0.15) + 25 * d('tech'), how: 'État numérique, aides à l’équipement des entreprises', pol: 'numerique' }
    ];
  }
  function aiMine(s) { const id = (CUR || COUNTRY.france).id; return clamp((AI_BASE[id] ?? 20) * (s.ai ? s.ai.mult : 1) + aiParts(s).reduce((a, p) => a + p.v, 0) + ((s.ai && s.ai.acc) || 0), 1, 250); }
  function aiInit(s) { s.ai = { w: { ...AI_BASE }, mult: 1, hist: [], rank0: null }; s.ai.rank0 = aiRanking(s).find(r => r.me).rank; }
  function aiRanking(s) {
    const me = (CUR || COUNTRY.france).id;
    return Object.keys(AI_BASE).map(id => ({ id, name: AI_NAME[id], v: id === me ? aiMine(s) : (s.ai ? s.ai.w[id] : AI_BASE[id]), me: id === me, eu: ['france', 'allemagne', 'italie', 'espagne'].includes(id) }))
      .sort((a, b) => b.v - a.v).map((x, i) => ({ ...x, rank: i + 1 }));
  }
  function aiTurn(s, report) {
    const A = s.ai; if (!A) return;
    const me = (CUR || COUNTRY.france).id, before = aiRanking(s);
    Object.keys(A.w).forEach(id => { if (id === me) return; const nb = NEIGHBORS.find(n => n.realId === id); const eco = nb && s.nb ? (s.nb[nb.id].eco - nb.eco) : 0; A.w[id] = clamp(A.w[id] + (AI_GROW[id] + 6 * eco + gauss(s) * 0.6) / 4, 1, 250); });
    A.mult *= 1 + (AI_GROW[me] ?? 1.2) / 4 / 100;
    // vos investissements se cumulent : chaque année d'effort fait monter le niveau, comme chez les autres
    if ((s.pw && s.pw.accords || []).some(a => a.goal === 'tech' && a.until > s.turn)) A.acc = (A.acc || 0) + 0.8;
    A.acc = (A.acc || 0) + Math.max(-0.5, 0.18 * aiParts(s).reduce((a, p) => a + p.v, 0) + (AI_GROW[me] ?? 1.2) * 0.5) / 4;
    if (s.turn % 4 === 0) { A.hist.push({ turn: s.turn, v: Object.fromEntries(aiRanking(s).map(r => [r.id, round(r.v, 1)])) }); if (A.hist.length > 24) A.hist.shift(); }
    const after = aiRanking(s), r0 = before.find(r => r.me).rank, r1 = after.find(r => r.me).rank;
    if (!s.forecast && r1 !== r0) {
      const other = r1 < r0 ? before[r1 - 1] : after[r0 - 1];
      log(s, r1 < r0 ? 'bonus' : 'crise', r1 < r0 ? `Course à l’IA : votre pays dépasse ${other.name} et passe au ${r1}e rang mondial.` : `Course à l’IA : ${other.name} vous dépasse, votre pays recule au ${r1}e rang mondial.`);
    }
  }
  function aiStats(s) {
    const R = aiRanking(s), me = R.find(r => r.me), euR = R.filter(r => r.eu);
    return { R, me, euRank: euR.findIndex(r => r.me) + 1, parts: aiParts(s), hist: (s.ai && s.ai.hist) || [], rank0: s.ai ? s.ai.rank0 : me.rank, base: AI_BASE[(CUR || COUNTRY.france).id] ?? 20 };
  }
  function territoryStats(s) {
    const G = geoOf();
    const proj = Object.entries(GP_ON ? G.projects || {} : {}).filter(([id]) => GP[id]).map(([id, geo]) => { const p = projectActive(s, id); return { id, geo, name: GP[id].name, host: GP[id].host, state: p ? p.state : null, prog: p ? p.prog || 0 : 0, legacy: p && p.legacy, delays: p ? p.delays : 0, overrun: p ? p.overrun : 1 }; });
    return { G, net: s.net, freight: s.exp0 ? freightStats(s) : null, mig: internalMigration(s), invest: investStats(s), cong: congestion(s), cong0: s.cong0 ?? null, proj, ev: (s.mapEv || []).slice(0, 25), elec: s.nb ? elecFlows(s) : null, firms: firmStats(s) };
  }

  // --------------------------------------------------------------------------- géopolitique et grands rendez-vous
  // objectif de l'OTAN : 2 % du PIB en 2027, 3,5 % en 2035 ; guerre aux portes de l'Union ; terres rares chinoises ; gaz ; grands événements
  const GAS_MULT = { usa: 0.8, sud: 0.85, spot: 1.3 };
  function gasMult(s) { return ((s.geo && GAS_MULT[s.geo.gas]) || 1) * (s.pwGas && s.turn < s.pwGas.until ? s.pwGas.k : 1); }
  function defensePct(s) { return POL.defense ? POL.defense.cost * s.pol.defense / GDP0 : 0.02; }
  function natoTarget(s, turn = s.turn) { return 0.02 + 0.015 * clamp(turn / 32, 0, 1); }
  function natoGap(s) { return natoTarget(s) - defensePct(s); }
  function bigEvents() { return BIG_EVENTS[(CUR || COUNTRY.france).id] || []; }
  function geoInit(s) { s.geo = { war: 0.6, war0: 0.6, phase: 'guerre', ree: 0, reeAt: -99, gas: null, recon: 0, queue: [], ready: {}, done: {} }; }
  function geoQueue(s, id, report) {
    if (!s.dilemma) { s.dilemma = id; report.dilemma = id; }
    else if (!s.geo.queue.includes(id)) s.geo.queue.push(id);
  }
  function geoApply(s, g) {
    const G = s.geo; if (!G) return;
    if (g.ree !== undefined) { G.ree = g.ree; G.reeStock = !!g.reeStock; }
    if (g.gas) G.gas = g.gas;
    if (g.war) G.war = clamp(G.war + g.war, 0, 1);
    if (g.recon) G.recon = g.recon;
    if (g.ready !== undefined) G.ready[G.pendingEvent || 'x'] = g.ready;
    if (g.bloc && s.eu) Object.entries(g.bloc).forEach(([k, v]) => { if (s.eu.blocRel[k] !== undefined) s.eu.blocRel[k] = clamp(s.eu.blocRel[k] + v, 0, 1); });
    if (g.untariff) { const n = (s.retal || []).filter(x => x.power === g.untariff).length; s.retal = (s.retal || []).filter(x => x.power !== g.untariff); if (n) log(s, 'bonus', `${POW[g.untariff].name} lève ses droits de douane sur vos produits à l’issue du sommet.`); }
  }
  function natoReview(s, report) {
    if (!s.geo) return;
    const gap = natoGap(s), d = defensePct(s), t = natoTarget(s);
    s.geo.natoGap = gap;
    const f = x => (x * 100).toFixed(1).replace('.', ',');
    if (gap <= 0.001) {
      s.rel.atlantique = clamp(s.rel.atlantique + 0.03, 0, 1); if (s.eu) s.eu.blocRel.est = clamp(s.eu.blocRel.est + 0.03, 0, 1);
      log(s, 'bonus', `Sommet de l’OTAN : avec ${f(d)} % du PIB pour la défense, vous tenez la trajectoire (${f(t)} % cette année). Washington et l’Europe de l’Est saluent l’effort.`);
    } else if (gap > 0.004) {
      s.rel.atlantique = clamp(s.rel.atlantique - (0.02 + 3 * gap), 0, 1);
      log(s, 'crise', `Sommet de l’OTAN : ${f(d)} % du PIB pour la défense, loin de l’objectif de ${f(t)} %. Washington menace de droits de douane les alliés « qui ne paient pas ».`);
      (report.events = report.events || []).push({ kind: 'nato', title: 'Pression de l’OTAN', text: `Votre effort de défense (${f(d)} % du PIB) est en dessous de la trajectoire commune (${f(t)} %, puis 3,5 % en 2035). Les États-Unis menacent vos exportations.`, cost: 0 });
    } else log(s, 'info', `Sommet de l’OTAN : ${f(d)} % du PIB pour la défense, un peu sous l’objectif de ${f(t)} %.`);
  }
  function geoTurn(s, report) {
    const G = s.geo; if (!G) return;
    const M_ = s.macro;
    // la guerre à l'Est : intensité, escalades, trêve
    if (G.phase === 'guerre') {
      G.war = clamp(G.war + gauss(s) * 0.04 + (0.6 - G.war) * 0.05, 0.3, 1);
      const r = rand(s);
      if (r < 0.03) { G.war = clamp(G.war + 0.2, 0, 1); M_.energy = Math.max(M_.energy, 0.012 * gasMult(s)); M_.energyTurns = Math.max(M_.energyTurns, 3); log(s, 'crise', 'Escalade à l’Est : bombardements sur les infrastructures énergétiques, le prix du gaz remonte.'); (report.events = report.events || []).push({ kind: 'war_up', title: 'Escalade aux portes de l’Union', text: 'Le conflit s’intensifie : énergie plus chère, inquiétude des pays de l’Est, pression sur les budgets de défense.', cost: 0 }); }
      else if (s.turn >= 4 && r < 0.055) { G.phase = 'treve'; G.war = 0.2; M_.energy *= 0.5; log(s, 'bonus', 'Cessez-le-feu à l’Est : les armes se taisent, les prix de l’énergie se détendent.'); geoQueue(s, 'cessez_le_feu', report); }
    } else {
      G.war = clamp(G.war + (0.1 - G.war) * 0.2 + gauss(s) * 0.02, 0, 0.5);
      if (rand(s) < 0.02) { G.phase = 'guerre'; G.war = 0.55; log(s, 'crise', 'Le cessez-le-feu vole en éclats : les combats reprennent à l’Est.'); }
    }
    if (G.recon > 0) G.recon--;
    // terres rares : Pékin serre la vis quand la relation se dégrade ou quand l'Europe taxe ses voitures électriques
    if (G.ree > 0) { if (--G.ree === 0) log(s, 'bonus', 'Les livraisons de terres rares reprennent : les usines retrouvent leurs aimants.'); }
    else if (s.turn >= 3 && s.turn - G.reeAt >= 8) {
      const p = 0.02 + (s.rel.orient < 0.4 ? 0.03 : 0) + 0.0015 * Math.max(0, (s.lev.douane_ve ?? 10) - 10);
      if (rand(s) < p) { G.reeAt = s.turn; G.ree = 4; log(s, 'crise', 'La Chine restreint ses exportations de terres rares : l’industrie manque d’aimants et de métaux critiques.'); geoQueue(s, 'terres_rares', report); }
    }
    if (s.turn === 5 && !G.gas) geoQueue(s, 'contrat_gaz', report);
    // grands rendez-vous du pays
    bigEvents().forEach(E => {
      if (E.kind === 'sport' && s.turn === E.turn - 4) { G.pendingEvent = E.id; geoQueue(s, 'prep_jeux', report); log(s, 'info', `${E.name} : il reste un an pour se préparer.`); }
      if (E.kind === 'g7' && s.turn === E.turn) { geoQueue(s, 'sommet_g7', report); G.done[E.id] = 'tenu'; }
      if (E.kind === 'sport' && s.turn === E.turn && !G.done[E.id]) {
        const st = s.indStart || {}, ready = G.ready[E.id] ?? 0;
        const score = 0.3 + ready + 0.5 * (s.ind.securite - (st.securite ?? 0.5)) + 0.5 * (s.ind.infrastructures - (st.infrastructures ?? 0.5)) - 0.12 * Object.keys(s.strikes || {}).length - (overheat(s) > 0.05 ? 0.1 : 0) + gauss(s) * 0.08;
        G.done[E.id] = score >= 0.45 ? 'succes' : score < 0.25 ? 'fiasco' : 'mitige';
        if (G.done[E.id] === 'succes') { s.capital = clamp(s.capital + 5, 0, CAP_MAX); s.ind.confiance = clamp(s.ind.confiance + 0.03, 0, 1); s.ind.tourisme = clamp(s.ind.tourisme + 0.04, 0, 1); GROUPS.forEach(g => { s.moodTemp[g.id] = (s.moodTemp[g.id] || 0) + 0.02; }); POWERS.forEach(p => { s.rel[p.id] = clamp(s.rel[p.id] + 0.02, 0, 1); }); }
        if (G.done[E.id] === 'fiasco') { s.capital = clamp(s.capital - 4, 0, CAP_MAX); s.ind.confiance = clamp(s.ind.confiance - 0.03, 0, 1); s.ind.tourisme = clamp(s.ind.tourisme - 0.02, 0, 1); }
        const txt = G.done[E.id] === 'succes' ? 'Une réussite saluée dans le monde entier : fierté nationale, touristes, image du pays au plus haut.' : G.done[E.id] === 'fiasco' ? 'Transports saturés, incidents de sécurité, grèves : la presse étrangère se moque, le pays est humilié.' : 'Un bilan en demi-teinte : de belles images, mais des retards et des polémiques.';
        log(s, G.done[E.id] === 'fiasco' ? 'crise' : G.done[E.id] === 'succes' ? 'bonus' : 'info', `${E.name} : ${txt}`);
        (report.events = report.events || []).push({ kind: 'big_' + E.id, title: E.name, text: txt, cost: 0, good: G.done[E.id] !== 'fiasco' });
      }
    });
    if (!s.dilemma && G.queue.length) { s.dilemma = G.queue.shift(); report.dilemma = s.dilemma; }
  }
  // l'agenda international : ce qui arrive, avec les dates
  function geoAgenda(s) {
    const out = [];
    const add = (turn, title, desc, kind) => { if (turn >= s.turn) out.push({ turn, title, desc, kind }); };
    for (let k = 0; k < 6; k++) { const t = s.turn + k; if (t % 4 === 1) add(t, 'Conseil de l’Union', 'Un texte de la Commission mis aux voix', 'eu'); if (t % 4 === 2) { add(t, 'Sommet de l’OTAN', `Objectif : ${(natoTarget(s, t) * 100).toFixed(1).replace('.', ',')} % du PIB pour la défense`, 'nato'); add(t, 'Semestre européen', 'La Commission juge votre déficit', 'eu'); } if (t % 4 === 3) add(t, 'Conférence mondiale sur le climat', 'Engagements de réduction des émissions', 'cop'); }
    for (let k = 0; k < 6; k++) { const t = s.turn + k; if (t % 4 === 1) add(t, 'Sommet du G7', 'Ligne face à la Chine, aide au développement', 'big'); if (t % 4 === 3) add(t, 'COP sur le climat', 'Vos objectifs climat, jugés à la COP suivante', 'big'); }
    worldCal(s, 6).filter(E => !E.info).forEach(E => add(E.turn, E.name, E.text, 'big'));
    if (s.eu) { add(s.eu.epNext, 'Élections européennes', 'Le Parlement européen est renouvelé', 'eu'); add(s.eu.pres, 'Présidence du Conseil de l’Union', 'Six mois pour fixer l’ordre du jour européen', 'eu'); }
    bigEvents().forEach(E => { if (E.kind === 'sport') add(E.turn - 4, 'Préparation : ' + E.short, 'Décider de l’ampleur de la préparation', 'big'); add(E.turn, E.name, E.desc, 'big'); });
    return out.sort((a, b) => a.turn - b.turn).slice(0, 8);
  }
  function geoStats(s) {
    const G = s.geo; if (!G) return null;
    return { G, def: defensePct(s), target: natoTarget(s), target35: 0.035, gap: natoGap(s), war: G.war, phase: G.phase, ree: G.ree, gas: G.gas, gasMult: gasMult(s), usTariffs: (s.retal || []).filter(x => x.power === 'atlantique'), cnTariffs: (s.retal || []).filter(x => x.power === 'orient'), douaneVe: s.lev.douane_ve ?? 10, events: bigEvents().map(E => ({ ...E, state: G.done[E.id] || null, ready: G.ready[E.id] })), agenda: geoAgenda(s) };
  }

  // --------------------------------------------------------------------------- Union européenne
  // BCE commune, Parlement élu à mi-mandat, Commission issue de sa majorité, présidence tournante,
  // procédure pour déficit excessif et alliances au Conseil (soutiens échangés, mémoire des votes)
  const EPG = Object.fromEntries(EP_GROUPS.map(g => [g.id, g]));
  const BLOC = Object.fromEntries(EU_BLOCS.map(b => [b.id, b]));
  function euBig() { return EU_BIG[(CUR || COUNTRY.france).id] || EU_BIG.france; }
  function ideoDist(a, b) { return (a.econ - b.econ) ** 2 + (a.social - b.social) ** 2 + 0.6 * (a.eco - b.eco) ** 2; }
  function nearestGroup(pos) { return EP_GROUPS.filter(g => g.id !== 'ni').sort((a, b) => ideoDist(a.ideo, pos) - ideoDist(b.ideo, pos))[0].id; }
  function wIdeo(ids, seats) { const n = ids.reduce((a, id) => a + seats[id], 0) || 1; return ['econ', 'social', 'eco'].reduce((o, k) => (o[k] = ids.reduce((a, id) => a + EPG[id].ideo[k] * seats[id], 0) / n, o), {}); }
  function euInit(s) {
    const pos = govPosition(s);
    s.eu = { oInfl: 0.02, ezInfl: 0.02, relPrice: 0, ep: Object.fromEntries(EP_GROUPS.map(g => [g.id, g.seats])), epNext: 9, epHist: [],
      blocRel: Object.fromEntries(EU_BLOCS.map(b => [b.id, clamp(0.5 + 0.3 * similarity(b.ideo, pos), 0.2, 0.8)])),
      favor: {}, pacts: [], edp: null, edpHist: [], fundsSusp: false, pres: 12, poll0: s.poll, myGroup: nearestGroup(pos) };
    euCommission(s);
    // la France et l'Italie sont sous procédure pour déficit excessif depuis 2024, avec un plan budgétaire sur sept ans
    const d = -(s.lastBalance || 0) / s.gdp - defenseExtra(s);
    if (CUR && (CUR.id === 'france' || CUR.id === 'italie') && d > 0.03) s.eu.edp = { since: -11, d0: d, step: 0.005, flex: ['plan budgétaire sur sept ans'], years: 0, strikes: 0, path: [{ y: 0, target: d, real: d }], inherited: true };
  }
  function euCommission(s) {
    const ep = s.eu.ep;
    const lead = EP_GROUPS.filter(g => g.id !== 'ni').sort((a, b) => ep[b.id] - ep[a.id])[0];
    // la coalition la plus cohérente qui dépasse 380 sièges (marge contre les défections), avec un cordon sanitaire autour des souverainistes
    const others = EP_GROUPS.filter(g => g.id !== lead.id && g.id !== 'ni').map(g => g.id);
    let best = null;
    for (let mask = 0; mask < (1 << others.length); mask++) {
      const coal = [lead.id, ...others.filter((_, i) => (mask >> i) & 1)], n = coal.reduce((a, id) => a + ep[id], 0);
      if (n < 380) continue;
      const c = wIdeo(coal, ep), spread = coal.reduce((a, id) => a + ep[id] * ideoDist(EPG[id].ideo, c), 0) / n;
      const score = spread + 0.08 * (coal.length - 1) + (lead.id !== 'pfe' && coal.includes('pfe') ? 0.5 : 0);
      if (!best || score < best.score) best = { coal, n, score };
    }
    if (!best) best = { coal: [lead.id, ...others], n: others.reduce((a, id) => a + ep[id], ep[lead.id]) };
    s.eu.com = { lead: lead.id, coal: best.coal, seats: best.n, ideo: wIdeo(best.coal, ep) };
  }
  function epIdeo(s) { return wIdeo(EP_GROUPS.map(g => g.id), s.eu.ep); }
  function euPresiding(s) { return !!s.eu && s.turn >= s.eu.pres && s.turn <= s.eu.pres + 1; }
  function euCommissionPick(s, left) {
    const hot = new Set((s.trends || []).filter(t => !t.done).flatMap(t => TREND[t.id].resp.filter(r => r.kind === 'eu').map(r => r.id)));
    const ws = left.map(p => Math.exp(4 * similarity(p.axis, s.eu ? s.eu.com.ideo : EU_OTHERS.ideo)) * (hot.has(p.id) ? 5 : 1));
    let r = rand(s) * ws.reduce((a, b) => a + b, 0);
    for (let i = 0; i < left.length; i++) { r -= ws[i]; if (r <= 0) return left[i].id; }
    return left[left.length - 1].id;
  }
  function euAgenda(s, left) { return [...left].sort((a, b) => similarity(b.axis, s.eu.com.ideo) - similarity(a.axis, s.eu.com.ideo)).slice(0, 3).map(p => p.id); }
  function euPick(s, id) { if (!s.euCouncil || !s.euCouncil.pick || !s.euCouncil.pick.includes(id)) return false; s.euCouncil.pid = id; return true; }
  // partenaires au Conseil : les trois autres grands pays et trois blocs d'États
  function euPartners(s) {
    const E = s.eu;
    return [...NEIGHBORS.filter(n => n.union).map(n => { const B = EU_BIG[n.realId] || { pop: 40 }; return { id: n.id, name: n.name, pop: B.pop, states: 1, ideo: s.nb ? s.nb[n.id].ideo : n.ideo, rel: s.nb ? s.nb[n.id].rel : 0.5, gov: s.nb ? s.nb[n.id].gov : '', frugal: B.frugal || 0, big: true }; }),
      ...EU_BLOCS.map(b => ({ id: b.id, name: b.name, detail: b.detail, pop: b.pop, states: b.states, ideo: b.ideo, rel: E ? E.blocRel[b.id] : 0.5, gov: 'divers gouvernements', frugal: b.frugal, cares: b.cares }))]
      .map(p => ({ ...p, favor: E ? E.favor[p.id] || 0 : 0, pact: E ? E.pacts.find(q => q.id === p.id) : null }));
  }
  function euMembers(s) {
    const B = euBig();
    return [{ id: 'moi', name: countryName() + ' (vous)', pop: B.pop, states: 1, ideo: govPosition(s), me: true }, ...euPartners(s)];
  }
  // position spontanée d'un partenaire sur un texte (sans vous)
  function euLean(P, m) { return sigmoid(7 * similarity(P.axis, m.ideo)); }
  function euPactOk(s, m) { return m.rel >= 0.4 && m.favor >= -1 && !m.pact; }
  function euForecast(s, stance, lobby, pacts, mode) {
    const P = EUP[s.euCouncil.pid];
    const dir = stance === 'pour' ? 1 : stance === 'contre' ? -1 : 0;
    const asked = (pacts || []).filter(Boolean);
    const rows = euMembers(s).map(m => {
      if (m.me) return { ...m, p: stance === 'pour' ? 1 : 0, lean: null };
      const lean = euLean(P, m);
      const z = 7 * similarity(P.axis, m.ideo) + 2 * (m.rel - 0.5) * dir + (lobby === true ? 1.2 : 0.5 * Math.sqrt(+lobby || 0)) * dir + 0.35 * Math.sqrt((s.euCouncil && s.euCouncil.boost) || 0) * dir + 0.5 * m.favor * dir + (mode === 'amend' ? 0.9 : 0) + (mode === 'optout' ? -0.3 : 0);
      let p = sigmoid(z);
      const pact = dir && asked.includes(m.id) && euPactOk(s, m);
      if (pact) p = dir > 0 ? Math.max(p, 0.92) : Math.min(p, 0.08);
      return { ...m, p, lean, pactNow: pact };
    });
    const totPop = rows.reduce((a, r) => a + r.pop, 0), totSt = rows.reduce((a, r) => a + r.states, 0);
    let prob = 0; const n = rows.length;
    for (let mask = 0; mask < (1 << n); mask++) { let w = 0, st = 0, pr = 1; rows.forEach((r, i) => { const v = (mask >> i) & 1; pr *= v ? r.p : 1 - r.p; if (v) { w += r.pop; st += r.states; } }); if (w / totPop >= 0.65 - 1e-9 && st >= 15) prob += pr; }
    const ep = s.eu ? sigmoid(8 * similarity(P.axis, epIdeo(s)) + 1 + (mode === 'amend' ? 0.7 : 0)) : 1;
    const yes = rows.reduce((a, r) => a + r.pop * r.p, 0) / totPop, yesSt = rows.reduce((a, r) => a + r.states * r.p, 0);
    return { rows, yes, yesSt, totSt, prob, ep, total: prob * ep };
  }
  function euDecide(s, stance, lobby, pacts, mode) {
    if (mode === 'amend' || mode === 'optout') stance = 'pour';
    const lobbyCost = lobby === true ? (euPresiding(s) ? 2 : 4) : Math.round(+lobby || 0);
    if (mode === 'amend' && s.capital < 3 + lobbyCost) return { ok: false, error: 'Capital politique insuffisant pour amender le texte (3 requis).' };
    if (mode === 'optout' && s.rel.union < 0.35) return { ok: false, error: 'Relation avec l’Union trop dégradée pour obtenir une dérogation.' };
    if (mode === 'amend') s.capital -= 3;
    if (!s.euCouncil || !s.euCouncil.pid) return { ok: false };
    if (lobbyCost && s.capital < lobbyCost) return { ok: false, error: `Capital politique insuffisant (${lobbyCost} requis).` };
    s.capital -= lobbyCost;
    const E = s.eu, P = EUP[s.euCouncil.pid], f = euForecast(s, stance, lobby, pacts, mode);
    const kk = mode === 'amend' ? 0.5 : mode === 'optout' ? 0.3 : 1;
    let pop = 0, st = 0, tot = 0;
    const votes = [];
    f.rows.forEach(r => { tot += r.pop; const v = r.me ? stance === 'pour' : rand(s) < r.p; r.v = v; if (v) { pop += r.pop; st += r.states; } if (!r.me) votes.push(`${r.name} ${v ? 'pour' : 'contre'}`); });
    const council = pop / tot >= 0.65 && st >= 15;
    const epShare = clamp(0.5 + (f.ep - 0.5) * 0.35 + (rand(s) - 0.5) * 0.06, 0.2, 0.8);
    const parl = council && (!E || rand(s) < f.ep);
    const adopted = council && parl;
    s.euVoted = s.euVoted || []; s.euVoted.push(P.id); (s.euVotedAt = s.euVotedAt || {})[P.id] = s.turn;
    if (adopted) {
      (s.euLaws = s.euLaws || {})[P.id] = s.turn; (s.euLawK = s.euLawK || {})[P.id] = kk;
      Object.entries(P.rel || {}).forEach(([k, v]) => { s.rel[k] = clamp(s.rel[k] + v * kk, 0, 1); });
      if (P.rate) s.ratePremiums.push({ value: P.rate * kk, turns: 999 });
    }
    if (E) {
      const side = r => r.lean > 0.5 ? 'pour' : 'contre';
      // les engagements pris au vote précédent sont dus maintenant
      E.pacts.filter(q => q.from < s.turn).forEach(q => {
        const r = f.rows.find(x => x.id === q.id); if (!r) return;
        if (stance === side(r)) { setRel(s, r.id, 0.05); E.favor[r.id] = clamp((E.favor[r.id] || 0) + 1, -3, 3); log(s, 'bonus', `Vous tenez parole : vous votez comme ${r.name}, qui vous avait soutenu au Conseil précédent.`); }
        else if (stance === 'abstention') { setRel(s, r.id, -0.03); log(s, 'info', `Vous vous abstenez au lieu de soutenir ${r.name} comme promis : la confiance s’effrite.`); }
        else { setRel(s, r.id, -0.15); E.favor[r.id] = -3; log(s, 'crise', `Parole trahie : vous aviez promis votre soutien à ${r.name}, vous votez contre. Ses diplomates s’en souviendront.`); }
      });
      E.pacts = E.pacts.filter(q => q.from >= s.turn);
      f.rows.filter(r => r.pactNow).forEach(r => { E.pacts.push({ id: r.id, from: s.turn }); log(s, 'info', `${r.name} vote avec vous, en échange de votre soutien au prochain Conseil.`); });
      // la mémoire des votes : soutenir un partenaire sur un texte qui compte pour lui crée une dette de reconnaissance
      if (stance !== 'abstention') f.rows.forEach(r => { if (r.me || r.pactNow || Math.abs(r.lean - 0.5) < 0.2) return; const same = stance === side(r); E.favor[r.id] = clamp((E.favor[r.id] || 0) + (same ? 1 : -1), -3, 3); setRel(s, r.id, same ? 0.015 : -0.015); });
      if (s.euCouncil.pres) {
        if (adopted) { s.capital = clamp(s.capital + 4, 0, CAP_MAX); s.ind.confiance = clamp(s.ind.confiance + 0.02, 0, 1); s.rel.union = clamp(s.rel.union + 0.05, 0, 1); log(s, 'bonus', `Présidence réussie : le texte que vous avez porté est adopté. Votre stature européenne grandit.`); }
        else { s.capital = clamp(s.capital - 2, 0, CAP_MAX); log(s, 'crise', 'Échec de la présidence : le texte que vous avez mis à l’ordre du jour est rejeté.'); }
      }
    }
    const withMajority = (stance === 'pour') === council;
    if (stance !== 'abstention') s.rel.union = clamp(s.rel.union + (withMajority ? 0.03 : -0.03), 0, 1);
    if (mode === 'optout') s.rel.union = clamp(s.rel.union - 0.04, 0, 1);
    if (mode === 'amend') s.rel.union = clamp(s.rel.union + 0.01, 0, 1);
    const why = (adopted ? 'adoptée' : !council ? 'rejetée par le Conseil' : 'rejetée par le Parlement européen') + (mode === 'amend' ? ' (version allégée que vous avez proposée)' : mode === 'optout' ? ' (avec une dérogation pour votre pays)' : '');
    log(s, adopted ? 'vote-ok' : 'vote-ko', `Conseil de l’Union : la proposition « ${P.name} » est ${why} (${Math.round(pop / tot * 100)} % de la population, ${st} États sur 27). Votes : ${votes.join(', ')}.`);
    s.euCouncil = null;
    s.mood = moods(s).m; s.poll = poll(s).value;
    return { ok: true, adopted, council, parl, share: pop / tot, states: st, name: P.name, prob: f.total, stance, mode, epShare: parl ? Math.max(0.505, epShare) : council ? Math.min(0.495, epShare) : epShare, rows: f.rows.map(r => ({ id: r.id, name: r.name, pop: r.pop / tot, states: r.states, v: r.v, me: !!r.me, pact: !!r.pactNow })) };
  }
  function setRel(s, id, d) {
    if (s.nb && s.nb[id]) s.nb[id].rel = clamp(s.nb[id].rel + d, 0, 1);
    else if (s.eu && s.eu.blocRel[id] !== undefined) s.eu.blocRel[id] = clamp(s.eu.blocRel[id] + d, 0, 1);
  }
  // --------------------------------------------------------------------------- propositions de loi : un texte, une séance, un vote
  const NATL = Object.fromEntries(NAT_LAWS.map(l => [l.id, l]));
  function natLawsActive(s) { return Object.keys(s.natLaws || {}).map(id => NATL[id]).filter(Boolean); }
  function natLawSupport(s, id) {
    const L = NATL[id], res = { factions: [], yes: 0, sd: 0 };
    factions(s).forEach(f => {
      // projection de l'idéologie du groupe sur l'axe du texte : de −1 (contre par conviction) à +1 (pour)
      const ax = L.axis, n = Math.hypot(ax.econ || 0, ax.social || 0, ax.eco || 0) || 1, id_ = pty(s, f.id).ideo;
      const a = ((ax.econ || 0) * (id_.econ || 0) + (ax.social || 0) * (id_.social || 0) + (ax.eco || 0) * (id_.eco || 0)) / n;
      const p = sigmoid(0.45 * factionBase(s, f, {}) - 0.35 + 3.2 * a);
      res.factions.push({ ...f, p, a }); res.yes += f.seats * p; res.sd += f.seats * p * (1 - p) * 18;
    });
    res.sd = Math.sqrt(Math.max(res.sd, 1)); res.prob = normCdf((res.yes - (MAJORITY - 0.5)) / res.sd);
    return res;
  }
  function natLawStats(s) {
    const used = s.natLast === s.turn;
    return NAT_LAWS.map(L => {
      const done = (s.natLaws || {})[L.id] !== undefined, tried = (s.natTried || {})[L.id];
      const cd = tried !== undefined ? Math.max(0, tried + 8 - s.turn) : 0;
      const sup = done || cd ? null : natLawSupport(s, L.id);
      return { ...L, done, at: done ? s.natLaws[L.id] : null, cd, sup, cost: L.pc, money: L.money * s.gdp / GDP0, used };
    });
  }
  function natPropose(s, id) {
    const L = NATL[id]; if (!L) return { ok: false, error: 'Texte inconnu.' };
    if ((s.natLaws || {})[id] !== undefined) return { ok: false, error: 'Cette loi est déjà votée.' };
    if (s.natLast === s.turn) return { ok: false, error: 'Une seule proposition de loi par trimestre : la séance est déjà prise.' };
    const tried = (s.natTried || {})[id]; if (tried !== undefined && s.turn - tried < 8) return { ok: false, error: 'Rejetée récemment : attendez deux ans avant de la redéposer.' };
    if (s.capital < L.pc) return { ok: false, error: `Capital politique insuffisant (${L.pc} requis).` };
    s.capital -= L.pc; s.natLast = s.turn;
    const sup = natLawSupport(s, id);
    const rows = sup.factions.map(f => { const y = Math.round(f.seats * clamp(f.p + (rand(s) - 0.5) * 0.16, 0, 1)); return { id: f.id, name: f.name, short: f.short, color: f.color, seats: f.seats, role: f.role, yes: y, no: f.seats - y }; });
    const yes = rows.reduce((a, r) => a + r.yes, 0), adopted = yes >= MAJORITY;
    if (adopted) {
      (s.natLaws = s.natLaws || {})[id] = s.turn;
      Object.entries(L.grp || {}).forEach(([g, w]) => { s.moodTemp[g] = (s.moodTemp[g] || 0) + w * 0.5; });
      log(s, 'vote-ok', `Proposition de loi adoptée : ${L.name} (${yes} voix pour, ${MAJORITY} requises).`);
    } else {
      (s.natTried = s.natTried || {})[id] = s.turn; s.loyalty = clamp(s.loyalty - 0.02, 0, 1);
      log(s, 'vote-ko', `Proposition de loi rejetée : ${L.name} (${yes} voix pour, ${MAJORITY} requises).`);
    }
    return { ok: true, id, name: L.name, adopted, yes, no: SEATS - yes, need: MAJORITY, rows, prob: sup.prob };
  }
  // --------------------------------------------------------------------------- le parcours d'une loi : dépôt, commission, séance, Sénat, Conseil constitutionnel
  // les présidents de groupe : un visage, une humeur, une exigence
  function legInit(s) {
    if (s.leg) return;
    s.leg = { texts: [], n: 0, pres: {}, nextOpp: s.turn + 3 };
    legPresSync(s);
  }
  function legPresSync(s) {
    const L = s.leg; if (!L) return;
    factions(s).forEach(f => {
      if (!L.pres[f.id]) { const p = genPerson(s); L.pres[f.id] = { name: p.name, mood: clamp(0.5 + 0.5 * similarity(pty(s, f.id).ideo, pty(s, s.partyId).ideo), 0.1, 0.9), deals: 0 }; }
    });
  }
  function textLean(s, law, fid) {
    const ax = law.axis, n = Math.hypot(ax.econ || 0, ax.social || 0, ax.eco || 0) || 1, id_ = pty(s, fid).ideo;
    return ((ax.econ || 0) * (id_.econ || 0) + (ax.social || 0) * (id_.social || 0) + (ax.eco || 0) * (id_.eco || 0)) / n;
  }
  // ce que veulent les groupes : les uns atténuer le texte, les autres aller plus loin
  function legWishes(s, T) {
    const law = NATL[T.law], fs = factions(s).filter(f => f.seats >= 15 && f.id !== s.partyId).map(f => ({ f, a: textLean(s, law, f.id) })).sort((x, y) => x.a - y.a);
    return { soft: fs.filter(x => x.a < 0.1).map(x => pty(s, x.f.id).short), hard: fs.filter(x => x.a > 0.25).map(x => pty(s, x.f.id).short) };
  }
  // trois curseurs par texte : sa portée, ses garde-fous, le capital mis pour convaincre (et, pour le texte d'un autre, votre consigne)
  function legSupport(s, T) {
    const law = NATL[T.law], res = { factions: [], yes: 0, sd: 0 };
    const sc = T.scope || 0, gd = T.guard || 0, lb = T.lobby || 0, st = T.stance || 0;
    factions(s).forEach(f => {
      const lean = textLean(s, law, f.id);
      let z = 0.45 * factionBase(s, f, {}) - 0.35 + 3.2 * lean;
      z += 1.8 * sc * lean;                       // plus loin : ses partisans adorent, ses adversaires se braquent
      z += gd * (Math.abs(lean) < 0.35 ? 0.9 : 0.3); // des garde-fous rassurent le centre
      if (T.by !== s.partyId && f.role !== 'opposition') z += st >= 0 ? 1.5 * st : 2.4 * st;
      if (T.by !== s.partyId && f.id === T.by) z += 2.5;
      const P = s.leg.pres[f.id]; if (P) z += 0.8 * (P.mood - 0.5);
      if (f.role !== 'gouvernement') z += 0.45 * Math.sqrt(lb) * (P ? 0.6 + P.mood : 1);
      const p = sigmoid(z);
      res.factions.push({ ...f, p, lean }); res.yes += f.seats * p; res.sd += f.seats * p * (1 - p) * 18;
    });
    res.sd = Math.sqrt(Math.max(res.sd, 1)); res.prob = normCdf((res.yes - (MAJORITY - 0.5)) / res.sd);
    return res;
  }
  function legK(T) { return clamp(1 + 0.4 * (T.scope || 0) - 0.12 * (T.guard || 0), 0.5, 1.5); }
  function legCC(s, T) { const law = NATL[T.law]; const lib = (law.fx || {}).libertes || 0; return clamp((lib < 0 ? 0.3 : 0.05) + 0.12 * Math.max(0, T.scope || 0) - 0.25 * (T.guard || 0), 0, 0.6); }
  function legSet(s, n, key, v) {
    const T = (s.leg.texts || []).find(x => x.n === n); if (!T || !['commission', 'seance'].includes(T.stage)) return { ok: false };
    if (key === 'scope' || key === 'guard') { if (T.by !== s.partyId || T.stage !== 'commission') return { ok: false, error: 'La portée se règle en commission, sur vos textes.' }; T[key] = key === 'scope' ? clamp(v, -1, 1) : clamp(v, 0, 1); T.scopeSeen = true; }
    else if (key === 'lobby') T.lobby = clamp(Math.round(v), 0, 8);
    else if (key === 'stance') { if (T.by === s.partyId) return { ok: false }; T.stance = clamp(v, -1, 1); T.stanceSet = true; }
    return { ok: true };
  }
  function legDeposit(s, id) {
    legInit(s);
    const L = NATL[id]; if (!L) return { ok: false, error: 'Texte inconnu.' };
    if ((s.natLaws || {})[id] !== undefined) return { ok: false, error: 'Cette loi est déjà votée.' };
    if (s.leg.texts.some(x => x.law === id && !['done', 'rejected'].includes(x.stage))) return { ok: false, error: 'Ce texte est déjà en discussion.' };
    if (s.leg.texts.filter(x => x.by === s.partyId && ['commission', 'seance', 'senat'].includes(x.stage)).length >= 2) return { ok: false, error: 'Deux textes de votre gouvernement sont déjà en discussion : attendez qu’ils soient votés.' };
    const tried = (s.natTried || {})[id]; if (tried !== undefined && s.turn - tried < 8) return { ok: false, error: 'Rejeté récemment : attendez deux ans avant de le redéposer.' };
    if (s.capital < L.pc) return { ok: false, error: `Capital politique insuffisant (${L.pc} requis).` };
    s.capital -= L.pc;
    const T = { n: ++s.leg.n, law: id, by: s.partyId, stage: 'commission', at: s.turn, scope: 0, guard: 0, lobby: 0 };
    s.leg.texts.push(T);
    log(s, 'info', `Proposition de loi déposée : ${L.name}. En commission ce trimestre (réglez sa portée), vote en séance au trimestre prochain.`);
    return { ok: true, T };
  }
  function legWithdraw(s, n) { const T = (s.leg.texts || []).find(x => x.n === n); if (!T || T.by !== s.partyId || !['commission', 'seance'].includes(T.stage)) return { ok: false }; T.stage = 'withdrawn'; log(s, 'info', `Texte retiré : ${NATL[T.law].name}.`); return { ok: true }; }
  // un vote en séance : siège par siège, pour l'animation
  function legVote(s, T) {
    const sup = legSupport(s, T);
    const rows = sup.factions.map(f => { const y = Math.round(f.seats * clamp(f.p + (rand(s) - 0.5) * 0.14, 0, 1)); return { id: f.id, name: f.name, short: f.short, color: f.color, seats: f.seats, role: f.role, yes: y, no: f.seats - y }; });
    const yes = rows.reduce((a, r) => a + r.yes, 0);
    return { yes, no: SEATS - yes, need: MAJORITY, rows, prob: sup.prob, adopted: yes >= MAJORITY };
  }
  function legTurn(s, report) {
    legInit(s); legPresSync(s);
    const L = s.leg;
    // humeur des présidents de groupe : elle suit leurs convictions et vos choix
    factions(s).forEach(f => { const P = L.pres[f.id]; if (!P) return; const t = clamp(0.45 + 1.4 * similarity(pty(s, f.id).ideo, govPosition(s)) + (f.role === 'coalition' && s.deal ? 0.3 * (s.deal.satisfaction - 0.5) : 0), 0.05, 0.95); P.mood = clamp(P.mood + (t - P.mood) * 0.15, 0, 1); });
    L.texts.forEach(T => {
      if (T.stage === 'commission' && T.at < s.turn) { T.stage = 'seance'; T.voteAt = s.turn + 1; const law = NATL[T.law]; factions(s).forEach(f => { const P = L.pres[f.id]; if (P) P.mood = clamp(P.mood + 0.05 * (T.scope || 0) * Math.sign(textLean(s, law, f.id)) + 0.03 * (T.guard || 0), 0, 1); }); return; }
      if (T.stage === 'seance' && s.turn >= T.voteAt) {
        const lb = Math.min(T.lobby || 0, s.capital); T.lobby = lb; s.capital -= lb;
        const V = legVote(s, T), law = NATL[T.law];
        T.vote = V; T.seanceTurn = s.turn;
        if (!V.adopted) { T.stage = 'rejected'; if (T.by === s.partyId) { (s.natTried = s.natTried || {})[T.law] = s.turn; s.loyalty = clamp(s.loyalty - 0.02, 0, 1); } if (!s.forecast) log(s, 'vote-ko', `${M_INST().low} : « ${law.name} » rejetée (${V.yes} voix pour, ${V.need} requises).`); }
        else {
          T.stage = 'adopted';
          // le Sénat, puis le Conseil constitutionnel
          const sen = s.senate ? senateLawOk(s, T) : true;
          const cc = rand(s) < legCC(s, T);
          let k = legK(T); if (cc) k *= 0.6;
          T.senate = sen; T.cc = cc;
          (s.natLaws = s.natLaws || {})[T.law] = s.turn; (s.natLawK = s.natLawK || {})[T.law] = k;
          Object.entries(law.grp || {}).forEach(([g, w]) => { s.moodTemp[g] = (s.moodTemp[g] || 0) + w * 0.5 * k; });
          if (T.by !== s.partyId) { const o = s.opposition && s.opposition.party === T.by; if (o) s.opposition.credibility = clamp(s.opposition.credibility + 0.05, 0, 1); if (s.deal && s.deal.partner === T.by) s.deal.satisfaction = clamp(s.deal.satisfaction + 0.08, 0, 1); }
          if (!s.forecast) log(s, 'vote-ok', `« ${law.name} » adoptée (${V.yes} voix)${sen ? '' : ', malgré l’opposition du Sénat (dernier mot à l’Assemblée)'}${cc ? ' ; le Conseil constitutionnel en censure une partie' : ''}.`);
          T.stage = 'done';
        }
        if (!s.forecast) (report.legVotes = report.legVotes || []).push({ n: T.n, name: law.name, by: T.by, mine: T.by === s.partyId, stance: T.stance, ...V, senate: T.senate, cc: T.cc });
        if (T.by !== s.partyId) { const P = L.pres[T.by], st = T.stance || 0; if (P) P.mood = clamp(P.mood + 0.1 * st, 0, 1); if (s.deal && s.deal.partner === T.by && st < 0) s.deal.satisfaction = clamp(s.deal.satisfaction + 0.1 * st, 0, 1); }
      }
    });
    // les autres groupes déposent aussi leurs textes
    if (s.turn >= L.nextOpp) {
      L.nextOpp = s.turn + 4 + Math.floor(rand(s) * 3);
      const busy = new Set(L.texts.filter(x => !['done', 'rejected', 'withdrawn'].includes(x.stage) || s.turn - x.at < 16).map(x => x.law));
      const cands = factions(s).filter(f => f.role !== 'gouvernement' && f.seats >= 20).flatMap(f => NAT_LAWS.filter(l => !(s.natLaws || {})[l.id] && !busy.has(l.id) && textLean(s, l, f.id) > 0.3).map(l => ({ f, l, w: textLean(s, l, f.id) * f.seats })));
      if (cands.length) {
        const pick = cands.sort((a, b) => b.w - a.w)[Math.floor(rand(s) * Math.min(3, cands.length))];
        const T = { n: ++L.n, law: pick.l.id, by: pick.f.id, stage: 'commission', at: s.turn, stance: 0, lobby: 0 }; L.texts.push(T);
        if (!s.forecast) { log(s, 'info', `${pty(s, pick.f.id).name} dépose une proposition de loi : ${pick.l.name}. Vous devez prendre position avant le vote du trimestre prochain.`); report.legNew = (report.legNew || 0) + 1; }
      }
    }
    // ne garder que l'histoire récente
    if (L.texts.length > 30) L.texts = L.texts.slice(-30);
  }
  function senateLawOk(s, T) {
    const sen = s.senate || {}, tot = Object.values(sen).reduce((a, b) => a + b, 0) || 1, law = NATL[T.law];
    let yes = 0; Object.entries(sen).forEach(([pid, n]) => { const mine = pid === s.partyId || (s.coalition || []).includes(pid); yes += n * sigmoid((mine ? 1 : -0.6) + 3 * textLean(s, law, pid)); });
    return yes / tot >= 0.5;
  }
  function M_INST() { return inst(); }
  function legStats(s) {
    legInit(s);
    const L = s.leg, live = L.texts.filter(T => ['commission', 'seance'].includes(T.stage));
    return {
      live: live.map(T => ({ ...T, L: NATL[T.law], sup: legSupport(s, T), k: legK(T), cc: legCC(s, T), wish: legWishes(s, T), byName: pty(s, T.by).name, byShort: pty(s, T.by).short, mine: T.by === s.partyId })),
      past: L.texts.filter(T => ['done', 'rejected'].includes(T.stage)).slice(-8).reverse().map(T => ({ ...T, L: NATL[T.law], byShort: pty(s, T.by).short, mine: T.by === s.partyId })),
      pres: factions(s).map(f => ({ ...f, P: L.pres[f.id] || { name: '—', mood: 0.5, deals: 0 }, threat: (L.pres[f.id] || {}).mood < 0.22 && f.role !== 'gouvernement' && f.seats >= 40 })),
      avail: NAT_LAWS.filter(l => !(s.natLaws || {})[l.id] && !L.texts.some(T => T.law === l.id && ['commission', 'seance'].includes(T.stage))).map(l => { const tried = (s.natTried || {})[l.id]; const cd = tried !== undefined ? Math.max(0, tried + 8 - s.turn) : 0; const T = { law: l.id, by: s.partyId }; return { ...l, cd, sup: cd ? null : legSupport(s, T), money: l.money * s.gdp / GDP0 }; }),
      done: Object.keys(s.natLaws || {}).map(id => ({ ...NATL[id], at: s.natLaws[id], k: (s.natLawK || {})[id] ?? 1 })),
      busy: live.filter(T => T.by === s.partyId).length
    };
  }
  // le calendrier parlementaire des quatre trimestres à venir
  function legCalendar(s) {
    legInit(s);
    const out = [];
    for (let k = 0; k < 5; k++) {
      const t = s.turn + k, ev = [];
      if (t % 4 === 3) ev.push({ kind: 'budget', title: 'Loi de finances', desc: 'Le budget de l’an prochain, puis la Sécurité sociale' });
      if (t % 4 === 1 && s.eu) ev.push({ kind: 'eu', title: 'Conseil de l’Union', desc: s.euNext ? 'Votre texte : ' + EUP[s.euNext].name : 'Un texte européen mis aux voix' });
      (s.leg.texts || []).forEach(T => { const law = NATL[T.law]; if (T.stage === 'commission' && k === 0) ev.push({ kind: 'commission', title: 'Commission : ' + law.name, desc: T.by === s.partyId ? 'Amendements à trancher' : 'Texte de ' + pty(s, T.by).short + ' : prenez position' }); if ((T.stage === 'commission' && k === 1) || (T.stage === 'seance' && k === 0)) ev.push({ kind: 'seance', title: 'Vote en séance : ' + law.name, desc: T.by === s.partyId ? 'Votre texte' : 'Texte de ' + pty(s, T.by).short }); });
      s.bills.forEach(b => { if (k === 0) ev.push({ kind: 'reforme', title: 'Réforme : ' + POL[b.id].name, desc: 'Votée en fin de trimestre' }); });
      if (s.electionTurn === t) ev.push({ kind: 'election', title: 'Élections législatives', desc: 'Le pays renouvelle son Assemblée' });
      if (s.eu && s.eu.epNext === t) ev.push({ kind: 'eu', title: 'Élections européennes', desc: 'Le Parlement européen est renouvelé' });
      out.push({ turn: t, label: quarterLabel(t), ev });
    }
    return out;
  }
  // --------------------------------------------------------------------------- porter un texte au Conseil de l'Union
  function euInitPreview(s, pid) {
    const keep = s.euCouncil; s.euCouncil = { pid };
    let f; try { f = euForecast(s, 'pour', false, [], null); } finally { s.euCouncil = keep; }
    return { council: f.prob, ep: f.ep, total: f.total, yes: f.yes };
  }
  function euInitPreviewB(s, pid, boost) {
    const keep = s.euCouncil; s.euCouncil = { pid, boost };
    let f; try { f = euForecast(s, 'pour', false, [], null); } finally { s.euCouncil = keep; }
    return { council: f.prob, ep: f.ep, total: f.total };
  }
  function euInitStats(s) {
    if (!s.eu) return null;
    const left = EU_PROPOSALS.filter(p => !(s.euLaws || {})[p.id] && s.turn - ((s.euVotedAt || {})[p.id] ?? -99) >= 12);
    const next = s.turn + ((1 - s.turn % 4) + 4) % 4 || 4;
    return { next: s.euNext || null, effort: s.euNextEffort ?? 3, nextTurn: next, list: left.map(p => ({ ...p, f: euInitPreview(s, p.id), fB: s.euNext === p.id ? euInitPreviewB(s, p.id, s.euNextEffort ?? 3) : null })).sort((a, b) => b.f.total - a.f.total), laws: euLawsActive(s) };
  }
  function euInitiative(s, pid) {
    if (!s.eu) return { ok: false };
    if (!pid) { s.euNext = null; return { ok: true, cancelled: true }; }
    if (!EUP[pid]) return { ok: false, error: 'Texte inconnu.' };
    s.euNext = s.euNext === pid ? null : pid; s.euNextEffort = s.euNextEffort ?? 3;
    return { ok: true, cancelled: !s.euNext };
  }
  function euInitEffort(s, v) { s.euNextEffort = clamp(Math.round(v), 0, 10); return { ok: true }; }

  function euLawsActive(s) { return Object.keys(s.euLaws || {}).map(id => EUP[id]); }
  function euK(s, id) { return (s.euLawK || {})[id] ?? 1; }
  function euPostpone(s) {
    if (!s.euCouncil || !s.euCouncil.pid) return { ok: false };
    if (s.capital < 2) return { ok: false, error: 'Capital politique insuffisant (2 requis).' };
    s.capital -= 2; s.rel.union = clamp(s.rel.union - 0.03, 0, 1);
    log(s, 'info', `Conseil de l’Union : à votre demande, « ${EUP[s.euCouncil.pid].name} » est renvoyé à l’an prochain. Vos partenaires s’agacent.`);
    s.euCouncil = null; return { ok: true };
  }
  // élections européennes : votre famille politique profite ou pâtit de votre popularité
  function euElection(s, report) {
    const E = s.eu, B = euBig(), my = E.myGroup = nearestGroup(govPosition(s));
    const raw = { ...E.ep };
    // vos députés européens suivent votre score national, avec l'usure habituelle du parti au pouvoir à mi-mandat
    const swing = B.mep * 0.8 * (0.92 * s.poll - (E.pollRef ?? E.poll0 ?? 0.45)); E.pollRef = 0.92 * s.poll;
    raw[my] += swing;
    NEIGHBORS.filter(n => n.union && s.nb).forEach(n => { raw[nearestGroup(s.nb[n.id].ideo)] += 4; });
    EP_GROUPS.forEach(g => { raw[g.id] = Math.max(5, raw[g.id] + gauss(s) * 0.05 * g.seats); });
    const tot = Object.values(raw).reduce((a, b) => a + b, 0);
    const exact = EP_GROUPS.map(g => ({ id: g.id, x: raw[g.id] * 720 / tot }));
    const seats = Object.fromEntries(exact.map(e => [e.id, Math.floor(e.x)]));
    let rest = 720 - Object.values(seats).reduce((a, b) => a + b, 0);
    exact.sort((a, b) => (b.x % 1) - (a.x % 1)).forEach(e => { if (rest > 0) { seats[e.id]++; rest--; } });
    const d = seats[my] - E.ep[my];
    const before = { ...E.ep };
    E.epHist.push({ turn: s.turn, seats: { ...E.ep } });
    E.ep = seats; E.epLast = s.turn;
    euCommission(s);
    const C = E.com;
    s.capital = clamp(s.capital + clamp(Math.round(d / 3), -4, 4), 0, CAP_MAX);
    const txt = `${EPG[C.lead].name} arrive en tête (${seats[C.lead]} sièges). La nouvelle Commission s’appuie sur ${C.coal.map(id => EPG[id].short).join(', ')} (${C.seats} sièges sur 720). Votre famille politique (${EPG[my].short}) ${d >= 0 ? 'gagne' : 'perd'} ${Math.abs(d)} siège${Math.abs(d) > 1 ? 's' : ''}.`;
    log(s, 'election', 'Élections européennes : ' + txt);
    (report.events = report.events || []).push({ kind: 'ep_election', title: 'Élections européennes', text: txt, cost: 0, good: d >= 0 });
    report.epResult = { before, after: { ...seats }, my, coal: C.coal, lead: C.lead, seatsCoal: C.seats };
  }
  // flexibilité : réformes, investissements et défense ouvrent une trajectoire plus longue
  function edpFlex(s) {
    const out = [];
    if (s.lev && LEV.age && s.lev.age > LEV.age.start) out.push('réforme des retraites');
    if (POL.droit_travail && s.pol.droit_travail < POL.droit_travail.start - 0.05) out.push('réforme du marché du travail');
    if (s.svc && investExtra(s) > capBase(s) * 1.1) out.push('effort d’investissement public');
    if (defenseExtra(s) > 0.002) out.push('hausse des dépenses de défense');
    return out;
  }
  function defenseExtra(s) { return POL.defense ? clamp(POL.defense.cost * (s.pol.defense - POL.defense.start) * (s.gdp / GDP0) / s.gdp, 0, 0.015) : 0; }
  function edpReview(s, fin, report) {
    const E = s.eu; if (!E) return;
    const def = -fin.balance / s.gdp, adj = def - defenseExtra(s);
    const escape = s.macro.cycle < -0.45;
    if (!E.edp) {
      if (def > 0.032 && !escape) {
        const flex = edpFlex(s), step = flex.length ? 0.004 : 0.006, years = Math.max(1, Math.ceil((adj - 0.03) / step));
        E.edp = { since: s.turn, d0: adj, step, flex, years: 0, strikes: 0, path: [{ y: 0, target: adj, real: adj }] };
        s.rel.union = clamp(s.rel.union - 0.03, 0, 1); s.ratePremiums.push({ value: 0.001, turns: 8 });
        const txt = `Déficit de ${(def * 100).toFixed(1).replace('.', ',')} % du PIB, au-delà des 3 % autorisés. Trajectoire imposée : −${(step * 100).toFixed(1).replace('.', ',')} pt par an pendant ${years} an${years > 1 ? 's' : ''}${flex.length ? ` (rythme allégé grâce à : ${flex.join(', ')})` : ''}.`;
        log(s, 'crise', 'L’Union ouvre une procédure pour déficit excessif. ' + txt);
        memo(s, report, { from: 'fiscalite', office: 'Secrétariat général des affaires européennes', level: 'urgent', subject: 'Bruxelles ouvre une procédure pour déficit excessif', lines: [`Notre déficit atteint ${fpM(def)} du PIB, au-delà des 3 % autorisés par les traités. La Commission nous impose une trajectoire de retour.`, `Chaque année, elle vérifiera que nous tenons le rythme. Un premier écart vaut mise en demeure, un second une amende et la suspension de fonds européens.`, flex.length ? `Nos réformes nous valent un rythme allégé (${flex.join(', ')}).` : `Engager des réformes structurelles, investir ou renforcer la défense nous vaudrait un rythme plus souple.`], figs: [['Déficit', fpM(def), 'bad'], ['Effort demandé', '−' + (step * 100).toFixed(1).replace('.', ',') + ' pt par an', ''], ['Durée', years + ' an' + (years > 1 ? 's' : ''), '']], recs: [{ label: 'Ouvrir le budget', action: 'view', id: 'budget', why: 'Ramener le déficit vers la trajectoire.' }, { label: 'Suivre la procédure', action: 'view', id: 'monde', why: 'Trajectoire, échéances, sanctions possibles.' }] });
        (report.events = report.events || []).push({ kind: 'edp_open', title: 'Procédure pour déficit excessif', text: txt, cost: 0 });
      }
      return;
    }
    const P = E.edp; P.years++;
    const target = Math.max(0.03, P.d0 - P.step * P.years);
    P.path.push({ y: P.years, target, real: adj }); P.target = target;
    if (escape) { log(s, 'info', 'Récession européenne : la Commission active la clause dérogatoire générale, la trajectoire est suspendue cette année.'); P.d0 += P.step; return; }
    if (def <= 0.03) {
      E.edpHist.push({ since: P.since, until: s.turn }); E.edp = null; E.fundsSusp = false;
      s.rel.union = clamp(s.rel.union + 0.05, 0, 1); s.capital = clamp(s.capital + 2, 0, CAP_MAX); s.ratePremiums.push({ value: -0.001, turns: 8 });
      log(s, 'bonus', `La Commission clôt la procédure pour déficit excessif : le déficit est revenu à ${(def * 100).toFixed(1).replace('.', ',')} % du PIB.`);
      (report.events = report.events || []).push({ kind: 'edp_close', title: 'Procédure close', text: 'Le déficit est repassé sous 3 % : l’Union lève la procédure, les marchés apprécient.', cost: 0, good: true });
      return;
    }
    if (adj <= target + 0.002) { P.strikes = 0; E.fundsSusp = false; log(s, 'info', `Semestre européen : trajectoire respectée (${(adj * 100).toFixed(1).replace('.', ',')} % pour un objectif de ${(target * 100).toFixed(1).replace('.', ',')} %).`); return; }
    P.strikes++;
    s.rel.union = clamp(s.rel.union - (P.strikes === 1 ? 0.04 : 0.06), 0, 1);
    if (P.strikes === 1) {
      s.ratePremiums.push({ value: 0.0015, turns: 8 });
      const txt = `Le déficit (${(adj * 100).toFixed(1).replace('.', ',')} %) dépasse la trajectoire promise (${(target * 100).toFixed(1).replace('.', ',')} %). La Commission vous met en demeure : un nouvel écart l’an prochain entraînera une amende et la suspension de fonds européens.`;
      log(s, 'crise', 'Mise en demeure de l’Union. ' + txt);
      memo(s, report, { from: 'fiscalite', office: 'Secrétariat général des affaires européennes', level: 'urgent', subject: 'Mise en demeure de la Commission européenne', lines: [`Notre déficit (${fpM(adj)}) dépasse la trajectoire promise (${fpM(target)}).`, 'Un nouvel écart l’an prochain entraînera une amende et la suspension de la moitié des fonds de cohésion. Les marchés l’ont déjà intégré dans nos taux.'], figs: [['Écart à la trajectoire', '+' + ((adj - target) * 100).toFixed(1).replace('.', ',') + ' pt', 'bad'], ['Amende possible', fmdM(0.001 * s.gdp), 'bad']], recs: [{ label: 'Ouvrir le budget', action: 'view', id: 'budget', why: 'Il faut réduire le déficit avant la prochaine revue.' }] });
      (report.events = report.events || []).push({ kind: 'edp_warn', title: 'Mise en demeure', text: txt, cost: 0 });
    } else {
      const fine = 0.001 * s.gdp; s.debt += fine; E.fundsSusp = true; s.ratePremiums.push({ value: 0.002, turns: 8 });
      P.fines = (P.fines || 0) + fine;
      const txt = `Deuxième écart consécutif : amende de ${fine.toFixed(1).replace('.', ',')} Md€ et suspension de la moitié des fonds de cohésion tant que la trajectoire n’est pas respectée.`;
      log(s, 'crise', 'Sanctions de l’Union. ' + txt);
      memo(s, report, { from: 'fiscalite', office: 'Secrétariat général des affaires européennes', level: 'urgent', subject: 'Sanctions européennes', lines: [txt, 'Nos partenaires nous regardent désormais avec méfiance, et les marchés exigent une prime de risque plus élevée sur notre dette.'], figs: [['Amende', fmdM(fine), 'bad'], ['Relation avec l’Union', Math.round(s.rel.union * 100) + ' / 100', 'bad']], recs: [{ label: 'Ouvrir le budget', action: 'view', id: 'budget', why: 'Revenir sur la trajectoire lève les sanctions.' }] });
      (report.events = report.events || []).push({ kind: 'edp_fine', title: 'Sanctions européennes', text: txt, cost: fine });
    }
  }
  function euTurn(s, report) {
    const E = s.eu, pos = govPosition(s);
    EU_BLOCS.forEach(b => { const t = clamp(0.5 + 0.3 * similarity(b.ideo, pos) - b.frugal * (E.edp ? 0.08 : 0) - (s.rel.union < 0.35 ? 0.05 : 0) + 0.03 * (E.favor[b.id] || 0), 0.05, 0.95); E.blocRel[b.id] = clamp(E.blocRel[b.id] + (t - E.blocRel[b.id]) * 0.08, 0, 1); });
    if (s.turn === E.epNext) { euElection(s, report); E.epNext += 20; }
    if (s.turn === E.pres) { log(s, 'bonus', `${countryName()} prend pour six mois la présidence tournante du Conseil de l’Union : vous fixerez l’ordre du jour et présiderez les sommets.`); (report.events = report.events || []).push({ kind: 'eu_pres', title: 'Présidence du Conseil de l’Union', text: 'Pendant six mois, vous choisissez le texte mis aux voix et votre campagne auprès des capitales coûte moitié moins. Un texte adopté renforcera votre stature.', cost: 0, good: true }); }
  }
  function euStats(s) {
    const E = s.eu; if (!E) return null;
    const def = -(s.lastBalance || 0) / s.gdp;
    return { E, ecb: s.macro.cb, ezInfl: E.ezInfl, myInfl: s.macro.infl, relPrice: E.relPrice, ep: E.ep, com: E.com, epNext: E.epNext, pres: E.pres, presiding: euPresiding(s), myGroup: E.myGroup || nearestGroup(govPosition(s)),
      edp: E.edp, def, debt: s.debt / s.gdp, flex: edpFlex(s), defX: defenseExtra(s), fundsSusp: E.fundsSusp, partners: euPartners(s), epIdeo: epIdeo(s) };
  }

  // --------------------------------------------------------------------------- grands projets
  // un projet vit des étapes : proposition, étude, débat public, financement, chantier, mise en service
  function projectsRunning(s) { return (s.projects || []).filter(p => p.state === 'run'); }
  function projectDone(s, id) { return (s.projects || []).some(p => p.id === id && p.state === 'done'); }
  function projectActive(s, id) { return (s.projects || []).find(p => p.id === id && p.state !== 'abandoned'); }
  const VAR = [{ cost: 1, fx: 1, q: 1, risk: 1 }, { cost: 0.5, fx: 0.55, q: 0.7, risk: 0.6 }];
  function pCost(p) { return GP[p.id].cost * VAR[p.variant || 0].cost; }
  function pQ(p) { return Math.round(GP[p.id].q * VAR[p.variant || 0].q); }
  // ce que rapporte un équipement : selon le besoin qu'il comble au moment où on le décide
  function projectYield(p) { return VAR[p.variant || 0].fx * (0.35 + 1.3 * (p.need0 ?? 0.5)); }
  function projectSpend(s) { const sc = s.gdp / GDP0; return projectsRunning(s).reduce((a, p) => a + (p.funding === 'ppp' ? 0 : pCost(p) * p.overrun / (pQ(p) / 4) * (p.funding === 'ue' ? 0.7 : 1) * (1 - locCofin(s, Object.keys(GP[p.id].reg || {})).cofin)) * sc, 0); }
  function projectOperating(s) {
    const sc = s.gdp / GDP0;
    return (s.projects || []).filter(p => p.state === 'done').reduce((a, p) => a + pCost(p) * p.overrun * (0.03 + (p.funding === 'ppp' && s.turn - p.end < 60 ? 0.09 : 0)) * sc, 0);
  }
  // le besoin : mesuré sur les chiffres du pays
  const NEED = {
    tgv: s => [['Réseaux de transport en mauvais état', (0.55 - s.ind.infrastructures) * 3], ['Tourisme à soutenir', (0.55 - s.ind.tourisme) * 1.5], ['Régions du Sud-Ouest qui décrochent', Math.max(0, -(regionalBias(s).sud || 0)) * 3], ['Demande de déplacements', 0.2]],
    reacteurs: s => [['Électricité produite au gaz', Math.max(0, 1 - s.eff.nucleaire - s.eff.renouvelables) * 3], ['Électricité chère', (0.55 - s.ind.energie) * 3], ['Parc nucléaire vieillissant', 0.25 + 0.01 * s.turn], ['Programme de prolongation', (s.levEff.prolongation || 0) * -0.1]],
    canal: s => [['Exportations à relancer', (0.47 - s.ind.exportations) * 3], ['Industrie du Nord en difficulté', (0.4 - s.ind.industrie) * 2.5], ['Fret routier saturé', 0.2]],
    metro: s => [['Logement trop cher dans la capitale', (0.4 - s.ind.logement) * 2.5], ['Réseaux saturés', (0.55 - s.ind.infrastructures) * 2.5], ['Pollution', (0.42 - s.ind.environnement) * 2], ['Croissance de la capitale', 0.2]],
    campus: s => [['Innovation en retard', (0.47 - s.ind.innovation) * 3], ['Numérique et IA en retard', (0.47 - s.ind.tech) * 2], ['Fuite des cerveaux', riskOf(s, RISK.fuite_cerveaux).risk * 0.5], ['Base', 0.1]],
    renovation: s => [['Émissions au-dessus de l’objectif', Math.max(0, emissions(s).value / emissionsTarget(s) - 1) * 4], ['Factures d’énergie trop lourdes', (0.47 - s.ind.pouvoir_achat) * 2 + (0.55 - s.ind.energie) * 1.5], ['Passoires thermiques', 0.25]],
    stockage: s => [['Part des renouvelables à absorber', Math.max(0, s.eff.renouvelables - 0.3) * 3], ['Risque de coupures', riskOf(s, RISK.blackout).risk], ['Base', 0.1]],
    hopitaux: s => [['Délais pour voir un médecin', (rdvDelay(s) - 26) / 25], ['Hôpital à bout de souffle', (1 - (s.svc ? s.svc.hopital : 1)) * 2.5], ['Déserts médicaux ruraux', Math.max(0, -(s.mood.ruraux || 0)) * 0.5]],
    port: s => [['Exportations à relancer', (0.47 - s.ind.exportations) * 3], ['Balance commerciale', Math.max(0, -tradeStats(s).balance - 60) / 200], ['Concurrence des ports voisins', 0.15]]
  };
  function projectNeed(s, id) { const parts = NEED[id](s).filter(p => Math.abs(p[1]) > 0.005).map(([label, value]) => ({ label, value })); return { need: clamp(parts.reduce((a, p) => a + p.value, 0), 0, 1), parts }; }
  function proposer(s, g) {
    const reg = Object.keys(g.reg || {});
    if (reg.length && rand(s) < 0.5) return `La région ${REGIONS.find(r => r.id === reg[0]).name}`;
    if (['renovation', 'stockage'].includes(g.id) && s.rel.union > 0.55 && rand(s) < 0.5) return 'L’Union';
    const m = s.cabinet[POL[g.host].cat]; return m ? `${m.name}, ${MINISTRIES.find(x => x.id === POL[g.host].cat).name.toLowerCase()}` : 'Le gouvernement';
  }
  // opposition locale : les projets lourds pour l'environnement mobilisent
  function localOpposition(s, p) { const g = GP[p.id]; return clamp(0.15 + 0.5 * g.risk * VAR[p.variant || 0].risk + 0.4 * Math.max(0, (s.mood.ecologistes || 0) < 0 ? -(s.mood.ecologistes) : 0) - (p.concert ? 0.3 : 0), 0, 1); }
  function projectAction(s, id, action, arg) {
    const g = GP[id]; let p = projectActive(s, id);
    if (action === 'etude') {
      if (p) return { ok: false, error: 'Projet déjà engagé.' };
      if (s.capital < 2) return { ok: false, error: 'Capital politique insuffisant (2 requis).' };
      s.capital -= 2;
      const nd = projectNeed(s, id).need;
      (s.projects = s.projects || []).push({ id, state: 'etude', variant: +arg || 0, need0: nd, at: s.turn, until: s.turn + 2, prog: 0, overrun: 1, delays: 0, by: (s.gpProp || {})[id] ? s.gpProp[id].by : null });
      if (s.gpProp) delete s.gpProp[id];
      log(s, 'info', `Étude lancée : ${g.name} (${g.variants[+arg || 0].toLowerCase()}).`);
      return { ok: true };
    }
    if (!p) return { ok: false, error: 'Aucun projet en cours.' };
    if (action === 'concerter' && p.state === 'debat') { if (s.capital < 2) return { ok: false, error: 'Capital politique insuffisant (2 requis).' }; s.capital -= 2; p.concert = true; p.state = 'concertation'; p.until = s.turn + 2; log(s, 'info', `${g.name} : grande concertation avec les riverains et les associations.`); return { ok: true }; }
    if (action === 'outre' && p.state === 'debat') {
      p.state = 'financement'; p.forced = true;
      if (rand(s) < localOpposition(s, p)) { p.zad = true; s.moodTemp.ecologistes = (s.moodTemp.ecologistes || 0) - 0.08; s.moodTemp.jeunes = (s.moodTemp.jeunes || 0) - 0.03; log(s, 'crise', `${g.name} : passé en force, le projet déclenche l’occupation du site par des opposants.`); }
      return { ok: true };
    }
    if (action === 'financer' && p.state === 'financement') {
      if (s.capital < g.pc) return { ok: false, error: `Capital politique insuffisant (${g.pc} requis).` };
      if (arg === 'ue' && s.rel.union < 0.5) return { ok: false, error: 'L’Union ne cofinance que les pays avec qui elle entretient de bonnes relations.' };
      s.capital -= g.pc; p.funding = arg || 'etat'; p.state = 'run'; p.start = s.turn;
      log(s, 'info', `${g.name} : chantier lancé (${p.funding === 'ppp' ? 'partenariat public-privé' : p.funding === 'ue' ? 'cofinancé par l’Union' : 'financé par l’État'}).`);
      return { ok: true };
    }
    if (action === 'abandon') { p.state = 'abandoned'; p.end = s.turn; s.ind.confiance = clamp(s.ind.confiance - (p.prog > 0 ? 0.02 : 0.005), 0, 1); if (p.prog > 0) s.capital = clamp(s.capital - 2, 0, CAP_MAX); log(s, p.prog > 0 ? 'crise' : 'info', `Projet abandonné : ${g.name}.`); return { ok: true }; }
    return { ok: false, error: 'Action impossible à ce stade.' };
  }
  function projectsTurn(s, report) {
    if (!GP_ON) return;
    s.gpProp = s.gpProp || {};
    (s.projects || []).forEach(p => {
      const g = GP[p.id];
      if (p.state === 'etude' && s.turn >= p.until) { p.state = 'debat'; log(s, 'info', `${g.name} : l’étude est rendue, le débat public s’ouvre. Opposition locale estimée : ${Math.round(localOpposition(s, p) * 100)} %.`); }
      if (p.state === 'concertation' && s.turn >= p.until) { p.state = 'financement'; log(s, 'info', `${g.name} : la concertation est close, reste à décider du financement.`); }
    });
    projectsRunning(s).forEach(p => {
      const g = GP[p.id];
      const pDelay = 0.04 + 0.35 * overheat(s) + 0.15 * Math.max(0, 1 - (s.svc ? s.svc.fonction_publique : 1)) + 0.06 * g.risk * VAR[p.variant || 0].risk + (p.zad ? 0.15 : 0) - (p.concert ? 0.03 : 0) + (p.funding === 'ppp' ? -0.02 : 0) + 0.08 * locCofin(s, Object.keys(g.reg || {})).block;
      if (rand(s) < pDelay) {
        p.delays++; p.overrun *= 1.04;
        const why = p.zad && rand(s) < 0.5 ? 'les opposants occupent toujours le site' : rand(s) < 0.4 * g.risk ? 'un recours d’associations suspend le chantier' : overheat(s) > 0.1 ? 'les entreprises du bâtiment sont débordées' : 'des difficultés techniques imprévues';
        if (p.delays % 2 === 1) log(s, 'crise', `${g.name} : nouveau retard, ${why}.`);
      } else p.prog += (p.pace || 1) / pQ(p);
      if (s.eff.anticorruption < 0.3 && rand(s) < 0.03) { p.overrun *= 1.1; log(s, 'crise', `${g.name} : soupçons de surfacturation, le coût dérape.`); }
      if (p.prog >= 1) {
        p.state = 'done'; p.end = s.turn;
        s.capital = clamp(s.capital + 4, 0, CAP_MAX);
        log(s, 'bonus', `Inauguration : ${g.name}${p.delays ? ` (avec ${p.delays} trimestre${p.delays > 1 ? 's' : ''} de retard, coût final ${Math.round(pCost(p) * p.overrun)} Md€)` : ', dans les temps'}.`);
        (report.events = report.events || []).push({ kind: 'gp_' + p.id, title: 'Inauguration', text: g.name, cost: 0, good: true });
      }
    });
    // des acteurs proposent un projet quand le besoin se fait sentir
    GRAND_PROJECTS.forEach(g => {
      if (projectActive(s, g.id) || (s.projects || []).some(p => p.id === g.id && p.state === 'done')) return;
      if (s.grid && (g.id === 'reacteurs' || g.id === 'stockage')) return;
      const pr = s.gpProp[g.id];
      if (pr && s.turn - pr.turn > 8) delete s.gpProp[g.id];
      if (s.gpProp[g.id]) return;
      const nd = projectNeed(s, g.id);
      if (nd.need >= 0.5 && rand(s) < 0.35) {
        const by = proposer(s, g);
        s.gpProp[g.id] = { by, turn: s.turn, need: nd.need };
        log(s, 'info', `${by} propose un grand projet : ${g.name.toLowerCase()}. ${nd.parts.sort((a, b) => b.value - a.value)[0].label}.`);
        (report.events = report.events || []).push({ kind: 'gp_prop_' + g.id, title: 'Proposition de grand projet', text: `${by} propose : ${g.name}.`, cost: 0, good: true });
      }
    });
  }
  function projectsStats(s, host) {
    if (!GP_ON) return [];
    return GRAND_PROJECTS.filter(g => !host || g.host === host).map(g => { const p = (s.projects || []).slice().reverse().find(x => x.id === g.id && x.state !== 'abandoned') || null; const nd = projectNeed(s, g.id);
      return { g, p, need: nd.need, needParts: nd.parts, prop: (s.gpProp || {})[g.id] || null, opposition: p && ['debat', 'concertation'].includes(p.state) ? localOpposition(s, p) : null, cost: p ? pCost(p) * p.overrun : g.cost, q: p ? pQ(p) : g.q, yieldF: p ? projectYield(p) : null }; });
  }

  // --------------------------------------------------------------------------- budget : chaque ministre défend son enveloppe, la Cour des comptes juge
  function ministryEfficiency(s, cat) {
    const m = s.cabinet[cat];
    const svcs = Object.keys(SVC).filter(id => POL[id].cat === cat);
    const svcGap = svcs.length && s.svc ? svcs.reduce((a, id) => a + Math.max(0, 1 - s.svc[id]), 0) / svcs.length : 0;
    const inv = ['economie', 'ecologie'].includes(cat) ? overheat(s) : 0;
    return clamp(0.6 + 0.5 * ((m ? m.comp : 0.6) - 0.6) - 0.5 * inv - 0.4 * svcGap + 0.4 * (s.eff.anticorruption - 0.3) - 0.3 * Math.max(0, catF(s, cat) - 1.1), 0.2, 1);
  }
  function budgetRequests(s) {
    const out = {};
    CATS.filter(c => c !== 'fiscalite').forEach(cat => {
      const m = s.cabinet[cat];
      const svcs = Object.keys(SVC).filter(id => POL[id].cat === cat);
      const gap = svcs.length && s.svc ? svcs.reduce((a, id) => a + Math.max(0, 1 - s.svc[id]), 0) / svcs.length : 0;
      out[cat] = clamp(Math.round((catF(s, cat) + 0.01 + 0.6 * gap + 0.08 * ((m ? m.comp : 0.5) - 0.5) - 0.05 * (m ? m.ideo.econ : 0) + 0.02 * (m ? m.loyalty < 0.5 : 0)) * 100) / 100, 0.8, 1.2);
    });
    return out;
  }

  // --------------------------------------------------------------------------- chiffres réels : une seule vérité, par thème
  const THEME_NAMES = Object.fromEntries(D.CATEGORIES.map(c => [c.id, c.name]));
  function partsSnapshot(s) {
    const P = indicatorParts(s, false), out = {};
    INDICATORS.forEach(i => { const m = {}; P[i.id].forEach(p => { if (p.kind === 'base') return; const k = p.kind + '|' + p.label; m[k] = (m[k] || 0) + p.value; }); out[i.id] = m; });
    return out;
  }
  // ce qui a fait bouger un indicateur depuis le début du mandat, converti dans l'unité du chiffre
  function indDeltaParts(s, ind, b, all) {
    const P = (all || indicatorParts(s, false))[ind], base = (s.parts0 || {})[ind] || {};
    const x = P.reduce((a, p) => a + p.value, 0) + s.indBase[ind];
    const dsat = 1 - Math.pow(Math.tanh(2 * (x - 0.5)), 2);
    const now = {}, meta = {};
    P.forEach(p => { if (p.kind === 'base') return; const k = p.kind + '|' + p.label; now[k] = (now[k] || 0) + p.value; meta[k] = p; });
    const keys = new Set([...Object.keys(now), ...Object.keys(base)]);
    const out = [];
    keys.forEach(k => {
      const d = (now[k] || 0) - (base[k] || 0);
      if (Math.abs(d) < 1e-5) return;
      const m = meta[k] || { kind: k.split('|')[0], label: k.split('|').slice(1).join('|') };
      out.push({ label: m.label, value: d * b * dsat, kind: m.kind, link: m.kind === 'link' ? m.id : null, pid: ['policy', 'lever'].includes(m.kind) ? m.id : null, dos: m.kind === 'dos' ? m.id : null });
    });
    return out;
  }
  const FIGS = [
    // Budget et fiscalité
    { id: 'deficit', theme: 'fiscalite', primary: 1, label: 'Déficit public', unit: ' % du PIB', dec: 1, good: -1, value: s => -finances(s).balance / s.gdp * 100, parts: s => deficitExplain(s, 4).parts.map(p => ({ label: p.label, value: -p.value / s.gdp * 100 })), partsTitle: 'Ce qui l’a fait bouger depuis un an', levers: [], desc: 'Dépenses moins recettes, rapporté à la richesse produite. Au-delà de 3 %, l’Union et les marchés s’inquiètent.' },
    { id: 'dette', theme: 'fiscalite', primary: 2, label: 'Dette publique', unit: ' % du PIB', dec: 0, good: -1, value: s => s.debt / s.gdp * 100, parts: s => debtParts(s), partsTitle: 'Ce qui l’a fait bouger depuis un an', levers: [], desc: 'Le stock de dette, qui grossit avec chaque déficit et se dilue quand le PIB croît.' },
    { id: 'taux', theme: 'fiscalite', primary: 3, label: 'Taux d’emprunt de l’État', unit: ' %', dec: 1, good: -1, value: s => marketRate(s) * 100, parts: s => rateParts(s), partsTitle: 'Ce qui le compose', levers: ['dette'], desc: 'Le taux auquel l’État emprunte aujourd’hui. La dette existante s’y ajuste peu à peu, selon sa durée.' },
    { id: 'prelevements', theme: 'fiscalite', primary: 4, label: 'Prélèvements obligatoires', unit: ' % du PIB', dec: 1, good: 0, value: s => finances(s).revenue / s.gdp * 100, parts: s => [], levers: ['impot_revenu', 'tva', 'impot_societes'], desc: 'Impôts et cotisations rapportés au PIB.' },
    { ks: 'dette.interets', theme: 'fiscalite' }, { ks: 'dette.maturite', theme: 'fiscalite' }, { ks: 'dette.etrangers', theme: 'fiscalite' },
    { id: 'credit', theme: 'fiscalite', ind: 'finance', a: 4, b: 20, label: 'Crédit aux entreprises', unit: ' %/an', dec: 1, good: 1, levers: ['finance'], desc: 'Progression des prêts accordés par les banques.' },
    // Économie et travail
    { id: 'croissance', theme: 'economie', primary: 1, ind: 'economie', b: 12, label: 'Croissance du PIB', unit: ' %/an', dec: 1, good: 1, value: s => (s.macro.growth || 0) * 100, engines: true, levers: [], desc: 'La richesse produite en plus chaque année. Elle fait rentrer les impôts, crée des emplois et dilue la dette.' },
    { id: 'chomage', theme: 'economie', primary: 2, ind: 'emploi', b: -25, label: 'Taux de chômage', unit: ' %', dec: 1, good: -1, value: s => econStats(s).unemployment * 100, levers: ['apprentissage', 'droit_travail', 'chomage'], desc: 'Part des actifs sans emploi.' },
    { id: 'inflation', theme: 'economie', primary: 3, label: 'Inflation', unit: ' %', dec: 1, good: -1, value: s => s.macro.infl * 100, parts: s => inflationParts(s), partsTitle: 'Vers quoi elle tend, et pourquoi', levers: [], desc: 'La hausse des prix sur un an. La banque centrale vise 2 % et monte ses taux au-delà.' },
    { id: 'balance', theme: 'economie', primary: 4, label: 'Balance commerciale', unit: ' Md€', dec: 0, good: 1, value: s => tradeStats(s).balance, parts: s => { const t = tradeStats(s), sc = ((CUR && CUR.imp) || 0.33) * GDP0 * s.gdp / GDP0; return [...t.parts.demand, ...t.parts.leak].map(p => ({ label: (p.value < 0 ? 'Moins d’achats à l’étranger : ' : 'Plus d’achats à l’étranger : ') + p.label.charAt(0).toLowerCase() + p.label.slice(1), value: -p.value * sc })); }, partsTitle: 'Ce qui a fait bouger vos achats à l’étranger depuis le début du mandat (en Md€ sur le solde)', levers: ['protectionnisme', 'automobile'], desc: 'Exportations moins importations. Le détail complet (exportations, filières, partenaires) est dans Entreprises › Commerce extérieur.' },
    { id: 'rang', theme: 'economie', label: 'Rang économique mondial', unit: 'e', dec: 0, good: -1, value: s => s.world ? myRank(s) : 6, base: null, parts: s => [], levers: [], desc: 'Classement des puissances par la richesse produite. Dans les sept premières, le pays siège au sommet des grandes puissances ; il pèse plus à l’Union et attire davantage les investisseurs.' },
    { ks: 'travail.chomage_jeunes', theme: 'economie' }, { ks: 'travail.chomage_seniors', theme: 'economie' }, { ks: 'travail.vacants', theme: 'economie' },
    { id: 'exportations', theme: 'economie', ind: 'exportations', b: 1248, label: 'Exportations', unit: ' Md€/an', dec: 0, good: 1, value: s => tradeStats(s).exports, levers: ['protectionnisme', 'aides_entreprises'] },
    { id: 'competitivite', theme: 'economie', ind: 'competitivite', a: 3.0, b: 4, label: 'Part de marché mondiale', unit: ' %', dec: 2, good: 1, levers: ['impot_societes', 'aides_entreprises'] },
    { id: 'industrie', theme: 'economie', ind: 'industrie', a: 11, b: 20, label: 'Poids de l’industrie', unit: ' % du PIB', dec: 1, good: 1, levers: ['aides_entreprises', 'nationalisations'] },
    { id: 'innovation', theme: 'economie', ind: 'innovation', a: 2.2, b: 3, label: 'Dépenses de recherche', unit: ' % du PIB', dec: 1, good: 1, levers: ['recherche', 'universites'] },
    { id: 'entreprises', theme: 'economie', ind: 'entreprises', b: 2500, label: 'Créations d’entreprises', unit: ' 000/an', dec: 0, good: 1, value: s => businessStats(s).creations / 1000, levers: ['startups'] },
    { id: 'defaillances', theme: 'economie', label: 'Défaillances d’entreprises', unit: ' 000/an', dec: 1, good: -1, value: s => businessStats(s).failures / 1000, base: null, parts: s => [{ label: 'Croissance', value: -3 * real('faillites') * dI(s, 'economie') }, { label: 'Taux d’intérêt', value: 12 * real('faillites') * (s.macro.cb - 0.02) }].filter(p => Math.abs(p.value) > 0.05), levers: ['finance'] },
    { ks: 'travail.ia', theme: 'economie' },
    { id: 'tech', theme: 'economie', ind: 'tech', a: 6, b: 10, label: 'Économie numérique', unit: ' % du PIB', dec: 1, good: 1, levers: ['tech'] },
    { id: 'automobile', theme: 'economie', ind: 'automobile', a: 1.5, b: 4, label: 'Voitures produites', unit: ' millions/an', dec: 2, good: 1, levers: ['automobile'] },
    { id: 'aeronautique', theme: 'economie', ind: 'aeronautique', a: 60, b: 120, label: 'Ventes aéronautiques et de défense', unit: ' Md€/an', dec: 0, good: 1, levers: ['defense', 'recherche'] },
    { id: 'tourisme', theme: 'economie', ind: 'tourisme', a: 90, b: 150, label: 'Touristes étrangers', unit: ' millions/an', dec: 0, good: 1, levers: ['tourisme'] },
    { id: 'agriculture', theme: 'economie', ind: 'agriculture', a: 100, b: 200, label: 'Revenu agricole', unit: ' (indice)', dec: 0, good: 1, levers: ['agriculture'] },
    { ks: 'travail.teletravail', theme: 'economie' },
    // Social et logement
    { ks: 'inegalites.pauvrete', theme: 'social', primary: 1 }, { ks: 'inegalites.niveau_vie', theme: 'social' }, { ks: 'inegalites.ecart_revenus', theme: 'social' },
    { id: 'pouvoir_achat', theme: 'social', primary: 2, ind: 'pouvoir_achat', a: 100, b: 80, label: 'Pouvoir d’achat', unit: ' (indice)', dec: 1, good: 1, levers: ['salaire_minimum', 'tva'], desc: '100 au début du mandat : ce qui reste aux ménages une fois payés prix, loyers, énergie et impôts.' },
    { id: 'prix_logement', theme: 'social', primary: 3, label: 'Prix des logements', unit: ' (indice)', dec: 0, good: -1, value: s => housingReal(s), base: 100, parts: s => { const h = housingStats(s); return [...h.demandParts.map(p => ({ label: 'Demande : ' + p.label.toLowerCase(), value: p.value * 93 })), { label: 'Offre : construction', value: -(h.supply - 1) * 93 }]; }, partsTitle: 'Ce qui pousse les prix (effet à terme)', target: s => housingStats(s).eq, levers: ['urbanisme', 'logement_social', 'loyers'], desc: 'Prix réels, inflation déduite, 100 au début du mandat.' },
    { id: 'population', theme: 'social', label: 'Population', unit: ' millions', dec: 1, good: 0, value: s => s.demo ? s.demo.pop : 60, base: null,
      parts: s => { const h = (s.demo && s.demo.history) || []; const nat = h.reduce((a, x) => a + (x.births || 0) - (x.deaths || 0), 0), mig = h.reduce((a, x) => a + (x.mig || 0), 0); return [{ label: 'Naissances moins décès, depuis le début', value: nat }, { label: 'Solde migratoire, depuis le début', value: mig }]; },
      partsTitle: 'D’où vient la variation', levers: ['allocations_familiales', 'creches', 'immigration', 'immig_selection'], desc: 'Habitants du pays, recensés chaque année. Les actifs de demain sont les enfants d’aujourd’hui et les immigrés qui s’installent ; ils déterminent les bras disponibles pour les entreprises.' },
    { id: 'actifs', theme: 'social', label: 'Population en âge de travailler', unit: ' (indice)', dec: 1, good: 1, value: s => laborFactor(s) * 100, base: 100,
      parts: s => [], levers: ['pensions', 'immigration', 'allocations_familiales', 'creches'], desc: '20 à 59 ans, plus les seniors qui travaillent encore selon l’âge de départ. 100 au début du mandat : plus il y a d’actifs, moins les entreprises manquent de bras.' },
    { id: 'fecondite', theme: 'social', primary: 4, ind: 'natalite', b: 1.5, label: 'Enfants par femme', unit: '', dec: 2, good: 1, value: s => fertility(s), levers: ['creches', 'allocations_familiales', 'conge_parental'] },
    { id: 'construction', theme: 'social', label: 'Logements construits', unit: ' 000/an', dec: 0, good: 1, value: s => housingStats(s).build / 1000, base: null, parts: s => housingStats(s).buildParts.map(p => ({ label: p.label, value: p.value * real('logements') })), partsTitle: 'Ce qui fait construire (effet à terme)', levers: ['urbanisme', 'logement_social'] },
    { id: 'effort_logement', theme: 'social', ind: 'logement', a: 23, b: -20, label: 'Part du revenu consacrée au logement', unit: ' %', dec: 1, good: -1, levers: ['loyers', 'logement_social'] },
    { ks: 'inegalites.ecart_fh', theme: 'social' }, { ks: 'inegalites.patrimoine', theme: 'social' },
    { id: 'mobilite', theme: 'social', ind: 'mobilite', a: 25, b: 60, label: 'Enfants d’ouvriers diplômés du supérieur', unit: ' %', dec: 0, good: 1, levers: ['ecoles', 'creches', 'universites'] },
    // Santé et éducation
    { id: 'esperance', theme: 'services', primary: 1, ind: 'sante', a: 82.3, b: 8, label: 'Espérance de vie', unit: ' ans', dec: 1, good: 1, levers: ['hopital', 'prevention'] },
    { ks: 'sante.rdv', theme: 'services', primary: 2 },
    { id: 'eleves', theme: 'services', primary: 3, ind: 'education', a: 500, b: 200, label: 'Niveau des élèves', unit: ' points', dec: 0, good: 1, levers: ['ecoles', 'universites'], desc: 'Score moyen aux évaluations internationales.' },
    { ks: 'services.hopital', theme: 'services', primary: 4, label: 'État de l’hôpital' },
    { ks: 'services.ecoles', theme: 'services', label: 'État de l’école' }, { ks: 'services.universites', theme: 'services', label: 'État des universités' },
    { ks: 'sante.obesite', theme: 'services' }, { ks: 'sante.fumeurs', theme: 'services' }, { ks: 'sante.ruptures', theme: 'services' }, { ks: 'sante.pandemie', theme: 'services' },
    // Sécurité et justice
    { id: 'sentiment', theme: 'securite', primary: 1, ind: 'securite', a: 52, b: 100, label: 'Se sentent en sécurité', unit: ' %', dec: 0, good: 1, levers: ['police', 'justice'] },
    { ks: 'securite.cambriolages', theme: 'securite', primary: 2 }, { ks: 'securite.violences', theme: 'securite', primary: 3 }, { ks: 'securite.prisons_x', theme: 'securite', primary: 4 },
    { ks: 'securite.trafic', theme: 'securite' }, { ks: 'securite.terrorisme', theme: 'securite' }, { ks: 'securite.cyber', theme: 'securite' },
    { ks: 'services.police', theme: 'securite', label: 'État de la police' }, { ks: 'services.justice', theme: 'securite', label: 'État de la justice' }, { ks: 'secteurs.defense_pib', theme: 'securite' },
    // Énergie et climat
    { ks: 'climat.emissions', theme: 'ecologie', primary: 1 },
    { id: 'prix_elec', theme: 'ecologie', primary: 2, ind: 'energie', a: 120, b: -300, gridValue: s => gridRetail(s), gridParts: s => [{ label: 'Coût de production des centrales', value: gridState(s).cost - s.grid.cost0 }, { label: 'Bouclier tarifaire', value: -(s.grid.shield || 0) }].filter(p => Math.abs(p.value) > 0.3), label: 'Prix de l’électricité', unit: ' €/MWh', dec: 0, good: -1, levers: ['nucleaire', 'renouvelables'] },
    { id: 've', theme: 'ecologie', primary: 3, label: 'Voitures électriques vendues', unit: ' %', dec: 0, good: 1, value: s => (s.macro.ev ?? EV0()) * 100, base: null, target: s => evTarget(s) * 100, parts: s => evTargetParts(s).map(p => ({ label: p.label, value: p.value * 100 })), partsTitle: 'Ce qui fait passer à l’électrique', levers: ['automobile', 'taxe_carbone'] },
    { id: 'pollution', theme: 'ecologie', primary: 4, ind: 'environnement', a: 40, b: -100, label: 'Jours de pollution', unit: ' /an', dec: 0, good: -1, levers: ['normes_env', 'transports'] },
    { ks: 'climat.risque_clim', theme: 'ecologie' }, { ks: 'climat.resilience', theme: 'ecologie' },
    { id: 'reseaux', theme: 'ecologie', ind: 'infrastructures', a: 50, b: 100, label: 'Routes et réseaux en bon état', unit: ' %', dec: 0, good: 1, levers: ['infrastructures', 'transports'] },
    { ks: 'services.transports', theme: 'ecologie', label: 'État des transports publics' },
    { id: 'ventes_elec', theme: 'ecologie', label: 'Électricité vendue aux voisins', unit: ' Md€/an', dec: 1, good: 1, value: s => elecFlows(s).revenue, base: 0, parts: s => [], levers: ['nucleaire', 'renouvelables'] },
    // État et institutions
    { id: 'confiance', theme: 'institutions', primary: 1, ind: 'confiance', a: 40, b: 100, label: 'Confiance dans les institutions', unit: ' %', dec: 0, good: 1, levers: ['anticorruption', 'participation'] },
    { id: 'libertes', theme: 'institutions', primary: 2, ind: 'libertes', a: 60, b: 100, label: 'Indice des libertés', unit: '/100', dec: 0, good: 1, levers: ['surveillance'] },
    { id: 'cohesion', theme: 'institutions', primary: 3, ind: 'cohesion', a: 50, b: 100, label: 'Sentiment d’appartenance', unit: ' %', dec: 0, good: 1, levers: ['integration'] },
    { ks: 'services.fonction_publique', theme: 'institutions', primary: 4, label: 'État de l’administration' },
    { ks: 'secteurs.absorption', theme: 'institutions' }
  ];
  function fmtFig(f, v) { const d = f.dec || 0; return Number(v).toLocaleString('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d }).replace(/\u202f/g, '\u00a0').replace(/^-/, '−') + f.unit; }
  function goalStep(f) {
    if (f.id === 'dette') return 1.5; if (f.id === 'deficit') return 0.4;
    const def = FIGS.find(x => x.id === f.id);
    if (def && def.ind && def.b) return Math.max(Math.abs(def.b) * 0.015, Math.pow(10, -(f.dec || 0)));
    return Math.max(Math.abs(f.value) * 0.03, Math.pow(10, -(f.dec || 0)));
  }
  // deux chiffres qui s'affichent pareil : une décimale de plus pour voir l'écart
  // après deux-points, en français, pas de majuscule, sauf pour un nom propre
  const lcw = t => /^(Le|La|Les|L’|Un|Une|Des|Du|Rien|Pas|Aucun|Aucune|Écoles|Ce|Cette|Ces|Vos|Votre|Nos|Notre|Plus|Moins|Tout|Toutes|Tous)\b/.test(t) ? t.charAt(0).toLowerCase() + t.slice(1) : t;
  function fmtGap(g, a, b) { let G = g; for (let k = 0; k < 2 && fmtFig(G, a) === fmtFig(G, b); k++) G = { ...G, dec: (G.dec || 0) + 1 }; return `${fmtFig(G, a)} au lieu de ${fmtFig(G, b)}`; }
  const NO_GOAL = ['inflation', 'balance', 'taux', 'prelevements'];
  // feuille de route : chaque ministre reçoit deux objectifs chiffrés pour l'année
  function assignGoals(s, cat, m) {
    if (m.contract) return contractGoals(s, cat, m);
    const F = figures(s, cat).filter(f => f.good && f.primary && !NO_GOAL.includes(f.id));
    const picks = F.map(f => ({ f, r: rand(s) })).sort((a, b) => a.r - b.r).slice(0, 2).map(x => x.f);
    m.goals = picks.map(f => ({ fig: f.id, label: f.label, from: f.value, target: f.value + f.good * goalStep(f), dir: f.good, deadline: s.turn + 4, unit: f.unit, dec: f.dec }));
  }
  // contrat d'objectifs : vous choisissez les chiffres, l'ambition et les moyens ; il se renouvelle chaque année
  const CONTRACT_AMB = [0.5, 1, 1.6, 2.4];
  function contractGoals(s, cat, m) {
    const C = m.contract, F = Object.fromEntries(figures(s, cat).map(f => [f.id, f]));
    m.goals = C.figs.filter(id => F[id]).map(id => { const f = F[id]; return { fig: f.id, label: f.label, from: f.value, target: f.value + f.good * goalStep(f) * C.amb, dir: f.good, deadline: s.turn + 4, unit: f.unit, dec: f.dec }; });
    if (!m.goals.length) { m.contract = null; assignGoals(s, cat, m); }
  }
  function contractChoices(s, cat) { return figures(s, cat).filter(f => f.good && f.primary && !NO_GOAL.includes(f.id)).map(f => ({ id: f.id, label: f.label, value: f.value, unit: f.unit, dec: f.dec, step: goalStep(f), good: f.good })); }
  function contractSet(s, cat, figs, amb, money) {
    const m = s.cabinet[cat]; if (!m) return { ok: false };
    if (!figs || !figs.length) { m.contract = null; m.goals = []; assignGoals(s, cat, m); return { ok: true }; }
    const a = clamp(+amb || 1, 0.5, 2.4);
    const FF = Object.fromEntries(figures(s, cat).map(f => [f.id, f])), sel = figs.slice(0, 2);
    m.contract = { figs: sel, inds: sel.map(id => FF[id] && FF[id].ind ? [FF[id].ind, Math.sign((FF[id].good || 1) * (FF[id].b || 1))] : null).filter(Boolean), amb: a, money: clamp(+money || 0, 0, 6), at: s.turn, hist: (m.contract && m.contract.hist) || [] };
    contractGoals(s, cat, m);
    // un ministre à qui l'on fixe un cap trop haut sans moyens le prend mal
    if (a >= 1.6 && m.contract.money < a) m.loyalty = clamp(m.loyalty - 0.04, 0, 1);
    return { ok: true };
  }
  function contractMoney(s) { return Object.values(s.cabinet || {}).reduce((a, m) => a + (m.contract ? m.contract.money : 0), 0) * (s.gdp / (s.gdp0 || s.gdp)); }
  // les moyens du contrat font avancer les chiffres visés et accélèrent la mise en œuvre du ministère
  function contractParts(s, parts) {
    Object.values(s.cabinet || {}).forEach(m => { if (!m.contract || !m.contract.money) return;
      (m.contract.inds || []).forEach(([ind, sg]) => { if (parts[ind]) parts[ind].push({ kind: 'macro', label: `Moyens du contrat : ${m.name}`, value: 0.006 * Math.sqrt(m.contract.money) * sg }); }); });
  }
  function ministersTurn(s, report) {
    Object.entries(s.cabinet).forEach(([cat, m]) => {
      if (!m.goals || !m.goals.length) { assignGoals(s, cat, m); return; }
      if (s.turn < m.goals[0].deadline) return;
      const F = Object.fromEntries(figures(s, cat).map(f => [f.id, f]));
      let met = 0;
      m.goals.forEach(g => { const f = F[g.fig]; g.final = f ? f.value : g.from; g.met = !!f && (g.dir > 0 ? f.value >= g.target - 1e-9 : f.value <= g.target + 1e-9); if (g.met) met++; });
      const n = m.goals.length;
      m.record = [...(m.record || []), { turn: s.turn, met, of: n, goals: m.goals.map(g => ({ label: g.label, met: g.met })) }].slice(-4);
      const amb = m.contract ? m.contract.amb : 1;
      m.loyalty = clamp(m.loyalty + 0.05 * met * amb - 0.03 * (n - met) * amb, 0, 1);
      const mi = MINISTRIES.find(x => x.id === cat).name;
      if (m.contract) { m.contract.hist = [...(m.contract.hist || []), { turn: s.turn, met, of: n }].slice(-6); if (met < n) s.capital = clamp(s.capital - Math.round(amb), 0, CAP_MAX); }
      if (met === n) { s.capital = clamp(s.capital + Math.round(2 * amb), 0, CAP_MAX); m.comp = clamp(m.comp + 0.02 * amb, 0, 1); log(s, 'bonus', `${m.name} (${mi}) tient sa feuille de route : ${m.goals.map(g => `${g.label.toLowerCase()} ${fmtFig(g, g.final)}`).join(', ')}.`); }
      else if (met === 0) { s.ind.confiance = clamp(s.ind.confiance - 0.005, 0, 1); log(s, 'crise', `${m.name} (${mi}) manque ses objectifs : ${m.goals.map(g => `${g.label.toLowerCase()} ${fmtGap(g, g.final, g.target)}`).join(', ')}.`); }
      (report.ministers = report.ministers || []).push({ cat, name: m.name, met, of: n });
      assignGoals(s, cat, m);
    });
  }
  // ce que l'opposition attaque : le chiffre qui s'est le plus dégradé
  const FIG_ATTACK = {
    chomage: v => `${v} de chômage : ce gouvernement a renoncé à l’emploi.`, deficit: v => `Un déficit à ${v} : le pays vit à crédit.`, dette: v => `${v} de dette : on envoie la facture à nos enfants.`,
    inflation: v => `${v} d’inflation : les fins de mois sont devenues impossibles.`, sante_rdv: v => `${v} pour voir un médecin : nos hôpitaux s’effondrent.`, securite_cambriolages: v => `${v} cambriolages : l’insécurité gagne chaque quartier.`,
    climat_emissions: v => `${v} de CO₂ : ce gouvernement sacrifie le climat.`, inegalites_pauvrete: v => `${v} de pauvreté : la honte de ce gouvernement.`, pouvoir_achat: v => `Le pouvoir d’achat recule : les Français s’appauvrissent.`,
    croissance: v => `${v} de croissance : le pays est à l’arrêt.`, prix_logement: v => `Se loger est devenu impossible.`, eleves: v => `${v} aux évaluations : l’école décroche.`, sentiment: v => `Seuls ${v} des habitants se sentent en sécurité.`,
    confiance: v => `${v} de confiance : ce gouvernement ment aux Français.`, prix_elec: v => `${v} le mégawattheure : l’énergie devient un luxe.`
  };
  const THEME_GROUPS = { fiscalite: ['entrepreneurs', 'retraites', 'conservateurs'], economie: ['ouvriers', 'entrepreneurs'], social: ['precaires', 'familles'], services: ['retraites', 'familles'], securite: ['conservateurs', 'retraites'], ecologie: ['ecologistes', 'jeunes'], institutions: ['classeMoyenne'] };
  function figBase(s, f) { return f.a !== undefined ? f.a : null; }
  function figures(s, theme) {
    let IP = null, TG = null; const ks = {}; keyStats(s).forEach(sec => sec.items.forEach(it => { ks[sec.id + '.' + it.id] = it; }));
    const out = [];
    FIGS.forEach(f => {
      if (theme && f.theme !== theme) return;
      if (f.ks) { const it = ks[f.ks]; if (!it) return; out.push({ ...it, id: f.ks.replace('.', '_'), label: f.label || it.label, theme: f.theme, primary: f.primary || 0 }); return; }
      let value, parts = [], target = null, base = f.base ?? null, partsTitle = f.partsTitle || 'Ce qui l’a fait bouger depuis le début du mandat';
      const st = s.indStart || {};
      if (f.ind) {
        value = f.value ? f.value(s) : f.a + f.b * (s.ind[f.ind] - (st[f.ind] ?? IND[f.ind].start));
        base = f.value ? null : f.a;
        parts = indDeltaParts(s, f.ind, f.b, IP || (IP = indicatorParts(s, false)));
        const t = (TG || (TG = targets(s).t))[f.ind];
        target = f.value ? value + f.b * (t - s.ind[f.ind]) : f.a + f.b * (t - (st[f.ind] ?? IND[f.ind].start));
        if (f.gridValue && s.grid && s.grid.share0) { value = f.gridValue(s); parts = f.gridParts(s); target = null; base = s.grid.cost0 + 45; }
        if (f.engines) parts = growthEngines(s);
      } else { value = f.value(s); parts = f.parts ? f.parts(s) : []; if (f.target) target = f.target(s); }
      out.push({ id: f.id, theme: f.theme, primary: f.primary || 0, label: f.label, unit: f.unit, dec: f.dec, good: f.good, value, base, target, targetLabel: 'tend vers', parts, partsTitle, ind: f.ind || null, levers: f.levers || [], desc: f.desc || (f.ind ? IND[f.ind].desc : '') });
    });
    return out;
  }
  // la croissance décomposée en moteurs
  const ENGINE_OF_LINK = { pouvoir_achat: 'Consommation des ménages', confiance: 'Consommation des ménages', exportations: 'Commerce extérieur', competitivite: 'Commerce extérieur', tourisme: 'Commerce extérieur', innovation: 'Productivité', education: 'Productivité', infrastructures: 'Productivité', tech: 'Productivité', entreprises: 'Investissement', finance: 'Investissement', industrie: 'Investissement' };
  function engineOf(p) {
    if (p.kind === 'link') return ENGINE_OF_LINK[p.link] || 'Autres facteurs';
    if (['policy', 'lever', 'synergy'].includes(p.kind)) return 'Vos mesures';
    if (['strike', 'situation', 'event', 'crisis'].includes(p.kind)) return 'Crises et conflits';
    if (p.kind === 'project') return 'Investissement';
    if (p.kind === 'eu') return 'Vos mesures';
    const l = p.label;
    if (/Relance|Rigueur|Poids de la dette|Mesures/.test(l)) return 'Dépense publique';
    if (/Conjoncture|Relations|Importations|voisins/.test(l)) return 'Commerce extérieur';
    if (/banque centrale|Taux|Bâtiment|Chantier/.test(l)) return 'Investissement';
    if (/Vieillissement|Main-d|intelligence|Rebond/.test(l)) return 'Productivité';
    return 'Autres facteurs';
  }
  function growthEngines(s) {
    const parts = indDeltaParts(s, 'economie', 12), g = {};
    parts.forEach(p => { const e = engineOf(p); (g[e] = g[e] || { label: e, value: 0, detail: [] }).value += p.value; g[e].detail.push(p); });
    return Object.values(g).filter(x => Math.abs(x.value) > 0.005).map(x => ({ ...x, detail: x.detail.sort((a, b) => Math.abs(b.value) - Math.abs(a.value)).slice(0, 4) }));
  }
  function inflationParts(s) {
    const M_ = s.macro;
    return [{ label: 'Cible de la banque centrale', value: 2 }, { label: 'Économie en surchauffe ou en sous-régime', value: 5 * M_.gap }, { label: 'Prix de l’énergie', value: M_.energy * 100 }, { label: 'Chantiers saturés', value: 2 * Math.tanh(overheat(s) / 1.5) },
      { label: 'Droits de douane', value: 3 * pe(s, 'protectionnisme') }, { label: 'Salaire minimum', value: 1.5 * pe(s, 'salaire_minimum') }].filter(p => Math.abs(p.value) > 0.02);
  }
  function rateParts(s) {
    const ratio = s.debt / s.gdp, M_ = s.macro;
    return [{ label: 'Taux de la banque centrale', value: M_.cb * 100 }, { label: 'Niveau de la dette', value: 4 * Math.max(0, ratio - 0.9) }, { label: 'Déficit trop lourd', value: 20 * Math.max(0, -(s.lastBalance || 0) / s.gdp - 0.035) },
      { label: 'Note des agences', value: (RATING_PREMIUM[M_.rating] - RATING_PREMIUM[M_.rating0]) * 100 }, { label: 'Durée de la dette', value: 0.06 * (polVal('dette', s.eff.dette) - 8) }, { label: 'Règle d’or', value: -0.3 * s.levEff.regle_or },
      { label: 'Primes et crises', value: s.ratePremiums.reduce((a, p) => a + p.value, 0) * 100 }].filter(p => Math.abs(p.value) > 0.01);
  }
  function histAt(s, back) { const h = s.history; return h.length ? h[Math.max(0, h.length - 1 - back)] : null; }
  // pourquoi le solde budgétaire a bougé : lignes comparées sur la période, réparties par cause
  function deficitExplain(s, back) {
    const then = histAt(s, back); const fin = finances(s);
    if (!then || !then.fl) return { delta: 0, parts: [], lines: [] };
    const now = Object.fromEntries([...fin.lines.revenue.map(l => [l.id, l.value]), ...fin.lines.spending.map(l => [l.id, -l.value])]);
    const ratio = s.gdp / then.gdp;
    const g = { growth: 0, policy: 0, interest: 0, social: 0, other: 0 }, lines = [];
    new Set([...Object.keys(now), ...Object.keys(then.fl)]).forEach(id => {
      const v = now[id] || 0, v0 = then.fl[id] || 0, d = v - v0;
      if (Math.abs(d) < 0.01) return;
      let growth = 0, policy = 0, other = 0;
      if (POL[id]) {
        const L = s.pol[id], L0 = then.pl ? then.pl[id] : L;
        const r = POL[id].revenue ? Math.pow(ratio, 1.15) : ratio;
        growth = v0 * (r - 1);
        policy = L0 > 1e-6 ? v0 * r * (L / L0 - 1) : v;
        other = d - growth - policy;
        g.growth += growth; g.policy += policy; if (['chomage', 'pensions'].includes(id)) g.social += other; else g.other += other;
      } else if (id === '_interets') { g.interest += d; }
      else if (id === '_autres' || id === '_base') { g.growth += d; growth = d; }
      else if (/^_lev_|^_eu_|^_rebuild_|^_projets|^_surcout|^_cm_/.test(id)) { g.policy += d; policy = d; }
      else { g.other += d; other = d; }
      lines.push({ id, d, growth, policy, other });
    });
    const parts = [{ label: 'Croissance et inflation (recettes et dépenses suivent le PIB)', value: g.growth }, { label: 'Vos mesures', value: g.policy }, { label: 'Intérêts de la dette', value: g.interest }, { label: 'Chômage et vieillissement', value: g.social }, { label: 'Autres', value: g.other }].filter(p => Math.abs(p.value) > 0.05);
    return { delta: fin.balance - Object.values(then.fl).reduce((a, b) => a + b, 0), parts, lines, back };
  }
  function debtParts(s) {
    const then = histAt(s, 4); if (!then) return [];
    const dNow = s.debt / s.gdp, dThen = then.debtRatio;
    const avgDef = s.history.slice(-4).reduce((a, h) => a - (h.balance || 0), 0) / 4;
    const defEff = avgDef / s.gdp;
    return [{ label: 'Déficits de l’année', value: defEff * 100 }, { label: 'Croissance et inflation (la dette pèse moins lourd)', value: (dNow - dThen - defEff) * 100 }].filter(p => Math.abs(p.value) > 0.05);
  }
  // prévisions du ministère des Finances : on fait tourner le pays sans aléas
  function forecast(s, n = 8, mod) {
    const c = JSON.parse(JSON.stringify({ ...s, history: s.history.slice(-5), log: [] }));
    c.noRandom = true; c.forecast = true; c.electionTurn = 1e9; c.gameOver = null;
    const clear = () => ['budgetLaw', 'euCouncil', 'oppBill', 'dilemma', 'debate', 'coalitionOffers', 'referendum'].forEach(k => { c[k] = null; });
    clear(); if (mod) mod(c);
    const out = [{ turn: c.turn, growth: (c.macro.growth || 0) * 100, deficit: -finances(c).balance / c.gdp * 100, debt: c.debt / c.gdp * 100, unemp: econStats(c).unemployment * 100, infl: c.macro.infl * 100 }];
    for (let i = 0; i < n; i++) {
      const r = endTurn(c); if (!r || r.error) break; clear(); c.gameOver = null;
      const f = finances(c);
      out.push({ turn: c.turn, growth: (c.macro.growth || 0) * 100, deficit: -f.balance / c.gdp * 100, debt: c.debt / c.gdp * 100, unemp: econStats(c).unemployment * 100, infl: c.macro.infl * 100 });
    }
    return out;
  }
  // note de conjoncture du trimestre
  function conjoncture(s) {
    const out = [], h1 = histAt(s, 1);
    const eng = growthEngines(s).filter(e => e.label !== 'Autres facteurs').sort((a, b) => Math.abs(b.value) - Math.abs(a.value));
    const g = (s.macro.growth || 0) * 100, g1 = h1 && h1.fg ? h1.fg.croissance : g;
    const ART = { 'Consommation des ménages': 'la consommation des ménages', 'Commerce extérieur': 'le commerce extérieur', 'Investissement': 'l’investissement', 'Productivité': 'la productivité', 'Dépense publique': 'la dépense publique', 'Vos mesures': 'vos mesures', 'Crises et conflits': 'les crises et conflits' };
    const nm = e => ART[e.label] || e.label.toLowerCase();
    let t = `La croissance ${g > g1 + 0.05 ? 'accélère' : g < g1 - 0.05 ? 'ralentit' : 'se maintient'} à ${g.toFixed(1).replace('.', ',')} % par an`;
    if (eng[0]) t += eng[0].value > 0 ? `, portée par ${nm(eng[0])}` : `, freinée par ${nm(eng[0])}`;
    if (eng[1] && Math.sign(eng[1].value) !== Math.sign(eng[0].value)) t += eng[1].value > 0 ? `, même si ${nm(eng[1])} la soutient` : `, malgré ${nm(eng[1])} qui pèse`;
    out.push(t + '.');
    const u = econStats(s).unemployment * 100, u1 = h1 && h1.fg ? h1.fg.chomage : u;
    out.push(`Le chômage ${u > u1 + 0.05 ? 'remonte' : u < u1 - 0.05 ? 'recule' : 'est stable'} à ${u.toFixed(1).replace('.', ',')} %.`);
    const dx = deficitExplain(s, 1);
    if (dx.parts.length) { const top = dx.parts.slice().sort((a, b) => Math.abs(b.value) - Math.abs(a.value))[0]; out.push(`Le solde public ${dx.delta >= 0 ? 's’améliore' : 'se dégrade'} de ${Math.abs(dx.delta).toFixed(0)} Md€ en rythme annuel (${top.value >= 0 ? 'surtout grâce' : 'surtout à cause'} ${(top.value < 0 ? s_ => s_.replace(/^à la /, 'de la ').replace(/^à l’/, 'de l’').replace(/^aux /, 'des ').replace(/^au /, 'du ').replace(/^à d’/, 'd’').replace(/^à /, 'de ') : s_ => s_)(({ 'Croissance et inflation (recettes et dépenses suivent le PIB)': 'à la croissance et à l’inflation', 'Vos mesures': 'à vos mesures', 'Intérêts de la dette': 'aux intérêts de la dette', 'Chômage et vieillissement': 'au chômage et au vieillissement', 'Autres': 'à d’autres recettes et dépenses (Union, entreprises publiques, événements)' })[top.label] || 'à : ' + top.label.toLowerCase())}).`); }
    return out;
  }

  // --------------------------------------------------------------------------- outils communs aux chiffres clés
  const pe = (s, id) => s.eff[id] - POL[id].start;
  const lv = (s, id) => s.levEff[id] - LEV[id].start;
  const dI = (s, k) => s.ind[k] - (s.indStart ? s.indStart[k] : IND[k].start);
  function stat(base, parts) { const ps = parts.filter(p => Math.abs(p[1]) > 1e-6).map(([label, value]) => ({ label, value })); return { value: base + ps.reduce((a, p) => a + p.value, 0), parts: ps, base }; }

  // --------------------------------------------------------------------------- intelligence artificielle
  function aiTargetParts(s) {
    return [['Diffusion mondiale de l’IA', 0.012 * s.turn], ['Plan numérique et IA', 0.25 * pe(s, 'tech')], ['Encadrement de l’IA', LEV.regul_ia.ai * lv(s, 'regul_ia')],
      ['Niveau d’éducation', 0.3 * dI(s, 'education')], ['Création d’entreprises', 0.2 * dI(s, 'entreprises')]].filter(p => Math.abs(p[1]) > 1e-5).map(([label, value]) => ({ label, value }));
  }
  function aiTarget(s) { return clamp(0.15 + aiTargetParts(s).reduce((a, p) => a + p.value, 0), 0.02, 0.9); }

  // --------------------------------------------------------------------------- climat
  function emissions(s) {
    const M_ = s.macro, fossil = Math.max(0, 1 - s.eff.nucleaire - s.eff.renouvelables);
    const r = stat(0, [
      ['Électricité au gaz et au charbon', 0.6 * (fossil - (M_.fossil0 || 0))], ['Voitures électriques', -0.3 * ((M_.ev ?? EV0()) - EV0())], ['Taxe carbone', -0.25 * pe(s, 'taxe_carbone')],
      ['Normes environnementales', -0.25 * pe(s, 'normes_env')], ['Transports publics', -0.12 * pe(s, 'transports')], ['Sobriété énergétique', -0.012 * lv(s, 'sobriete')],
      ['Activité industrielle', 0.25 * dI(s, 'industrie')], ['Croissance', 0.3 * dI(s, 'economie')], ['Constructions neuves', 0.05 * (M_.build / 100 - 1)],
      ['Réduction des pesticides', -0.0005 * lv(s, 'pesticides')], ['Télétravail', -0.02 * lv(s, 'teletravail')], ['Efforts déjà engagés', -0.02 * s.turn / 4]
    ]);
    const c0 = real('co2'); return { value: c0 * (1 + r.value), parts: r.parts.map(p => ({ label: p.label, value: c0 * p.value })), base: c0 };
  }
  function emissionsTarget(s) { return real('co2') * Math.pow(1 - 0.045, s.turn / 4); }

  // --------------------------------------------------------------------------- risques
  function waterShield(s) { return clamp(((s.levEff && s.levEff.eau) || 0.5) - 0.5, 0, 3.5) / 3.5; }
  function cyberShield(s) { return clamp(LEVERS.reduce((a, l) => a + (l.cyber ? l.cyber * (s.levEff[l.id] - l.start) : 0), 0), -0.5, 0.85); }
  function preparedness(s) { return clamp(40 + 6 * lv(s, 'stocks') + 60 * pe(s, 'pharma') + 30 * pe(s, 'hopital') + 20 * pe(s, 'prevention') + 20 * dI(s, 'medicaments'), 5, 95); }
  function terrorIndex(s) { return clamp(50 * (1 - 1.2 * pe(s, 'surveillance') - 1.0 * dI(s, 'cohesion') + 0.04 * lv(s, 'opex') - 0.6 * ((s.rel ? s.rel.sud : 0.5) - (s.macro.relSud0 ?? 0.5)) - 0.3 * pe(s, 'defense')), 5, 100); }
  function bankRisk(s) { const M_ = s.macro; return clamp(0.004 + 0.08 * Math.max(0, 0.45 - s.ind.finance) + (housingReal(s) > 118 ? 0.015 : 0) + (M_.cb > (M_.cbPrev || 0.02) + 0.004 ? 0.01 : 0), 0, 0.3); }
  function climateRisk(s) { return clamp(0.3 + 0.02 * s.turn / 4 + 0.8 * (IND.climat.start - s.ind.climat), 0.1, 0.7); }
  function eventsTurn(s, report) {
    const E = s.events || (s.events = {}), M_ = s.macro, scale = s.gdp / GDP0;
    const ok = (k, cd) => !E[k] || s.turn - E[k] >= cd;
    let zoneTag = '';
    const hit = (k, title, text, fx, cost) => {
      E[k] = s.turn;
      Object.entries(fx).forEach(([i, v]) => { s.ind[i] = clamp(s.ind[i] + v, 0.01, 0.99); });
      if (cost) s.debt += cost * scale;
      log(s, 'crise', `${title}${zoneTag} : ${text}`);
      (report.events = report.events || []).push({ kind: k, title: title + zoneTag, text, cost: cost ? cost * scale : 0, figs: fxToFigs(s, fx) });
    };
    // climat : une saison d'événements extrêmes par an, de plus en plus fréquents
    if (s.turn % 4 === 2 && rand(s) < climateRisk(s)) {
      let k = (1 - 0.75 * s.ind.climat) * (1 + 0.04 * s.turn / 4);
      const kinds = [
        ['canicule', 0.3, () => hit('canicule', 'Canicule', 'des semaines au-delà de 40 °C : hôpitaux saturés, récoltes brûlées, centrales ralenties.', { sante: -0.03 * k, agriculture: -0.015 * k, energie: -0.015 * k, tourisme: -0.01 * k }, 1 * k)],
        ['secheresse', 0.25, () => hit('secheresse', 'Sécheresse', 'les nappes sont à sec, l’irrigation est interdite, les rivières ne refroidissent plus les centrales.', { agriculture: -0.05 * k * (1 - 0.5 * waterShield(s)), energie: -0.02 * k, environnement: -0.01 * k }, 2 * k)],
        ['inondation', 0.25, () => hit('inondation', 'Inondations', 'des vallées entières sous l’eau, des routes et des ponts emportés.', { infrastructures: -0.04 * k, logement: -0.015 * k, agriculture: -0.01 * k }, 4 * k)],
        ['incendies', 0.2, () => hit('incendies', 'Méga-feux', 'des dizaines de milliers d’hectares de forêt partent en fumée.', { environnement: -0.025 * k, tourisme: -0.03 * k }, 1.5 * k)]
      ].filter(([id]) => ok(id, 12)); // le même fléau ne revient pas deux étés de suite
      const tot = kinds.reduce((a, x) => a + x[1], 0);
      let r = rand(s) * tot;
      const pick = kinds.find(x => (r -= x[1]) <= 0);
      if (pick) {
        const z = s.cong0 !== undefined ? climateZone(s, pick[0]) : null;
        if (z) { (s.zoneHit = s.zoneHit || {})[z.id] = s.turn; zoneTag = ` (${z.name})`; if ((s.protect || {})[z.id]) { k *= 0.45; zoneTag += ', les protections construites limitent les dégâts'; } s.regionTemp[z.reg] = (s.regionTemp[z.reg] || 0) - 0.02; }
        pick[2](); zoneTag = '';
      }
    }
    if (ok('pandemie', 24) && rand(s) < 0.006) {
      const sev = 1 - 0.75 * preparedness(s) / 100;
      hit('pandemie', 'Pandémie', `un nouveau virus se répand. Préparation du pays : ${Math.round(preparedness(s))} %.`, { economie: -0.10 * sev, emploi: -0.06 * sev, sante: -0.07 * sev, tourisme: -0.12 * sev, confiance: -0.02 }, 100 * sev);
      M_.cycle -= 0.2 * sev;
    }
    // événements nés de la situation : leur probabilité suit le risque, signalé à l'avance
    risksAll(s).forEach(r => {
      const R = RISK[r.id];
      if (R.season !== undefined && s.turn % 4 !== R.season) return;
      if (!ok(r.id, R.cd || 8)) return;
      if ((R.side ? sideRand(s, R.side) : rand(s)) < r.p) {
        const fx = typeof R.fx === 'function' ? R.fx(s) : R.fx;
        hit(r.id, R.name, R.text, fx, typeof R.cost === 'function' ? R.cost(s) : (R.cost || 0));
        memoRisk(s, report, r.id);
        if (CRESP[r.id] && !s.crisisCall && !s.forecast) s.crisisCall = { id: r.id, turn: s.turn, causes: r.parts.slice().sort((a, b) => b.value - a.value).filter(p => p.value > 0.02).slice(0, 4) };
        if (R.svc && s.svc) Object.entries(R.svc).forEach(([k, v]) => { s.svc[k] = clamp(s.svc[k] + v, 0.4, 1.6); });
        if (R.regTemp) Object.entries(R.regTemp).forEach(([k, v]) => { s.regionTemp[k] = (s.regionTemp[k] || 0) + v; });
        if (R.infl) M_.infl = clamp(M_.infl + R.infl, -0.01, 0.15);
        if (R.capital) s.capital = clamp(s.capital + R.capital, 0, CAP_MAX);
        if (R.rival && s.rival) s.rival.infl = clamp(s.rival.infl + R.rival, 0, 1);
        if (R.cycle) M_.cycle += R.cycle;
        if (R.rally) GROUPS.forEach(g => { s.moodTemp[g.id] = (s.moodTemp[g.id] || 0) + R.rally; });
      }
    });
  }
  function keyStatsCache(s) { return { cyber: cyberAttacks(s) }; }
  function cyberAttacks(s) { return clamp(400 * (1 + 2 * ((s.macro.ai ?? 0.15) - 0.15) + 0.5 * dI(s, 'tech')) * (1 - cyberShield(s)) * (1 - clamp(pe(s, 'numerique'), -0.3, 0.5)), 20, 2000); }
  // restructurer la dette : le dernier recours
  function canRestructure(s) {
    if (s.restructured) return { ok: false, why: 'La dette a déjà été restructurée.' };
    if (s.macro.rating < 4) return { ok: false, why: 'Seulement quand les marchés ne prêtent presque plus (note BB ou pire).' };
    return { ok: true };
  }
  function restructureDebt(s) {
    const c = canRestructure(s); if (!c.ok) return { ok: false, error: c.why };
    const cut = s.debt * 0.25;
    s.debt -= cut; s.restructured = s.turn; s.macro.rating = 5; s.ratingLock = s.turn + 12;
    s.ratePremiums.push({ value: 0.02, turns: 12 });
    s.rel.union = clamp(s.rel.union - 0.2, 0, 1); s.rel.atlantique = clamp(s.rel.atlantique - 0.1, 0, 1);
    s.ind.finance = clamp(s.ind.finance - 0.15, 0.01, 0.99); s.ind.confiance = clamp(s.ind.confiance - 0.05, 0.01, 0.99);
    [['retraites', -0.15], ['classeMoyenne', -0.1], ['entrepreneurs', -0.1]].forEach(([g, v]) => { s.moodTemp[g] = (s.moodTemp[g] || 0) + v; });
    log(s, 'crise', `Restructuration de la dette : ${Math.round(cut)} Md€ effacés aux dépens des créanciers. Les banques et les épargnants encaissent, les marchés vous ferment la porte pour trois ans.`);
    return { ok: true, cut };
  }

  // --------------------------------------------------------------------------- chiffres clés d'un vrai pays
  function keyStats(s) {
    const e = econStats(s), U = e.unemployment * 100, fin = finances(s), sc = s.gdp / GDP0;
    const inc = incomes(s), inc0 = s.inc0 || { poverty: 14, median: 2035, s8020: 4.31 };
    // pauvreté : chaque cause pesée en la retirant du calcul
    const povOf = parts => povertyOf(DEC_BASE.map((b, k) => Math.max(b * 0.35, b + parts.reduce((a, p) => a + p.v[k], 0))));
    const pauv = { value: inc.poverty, base: inc0.poverty, parts: inc.parts.map((p, k) => ({ label: p.label, value: inc.poverty - povOf(inc.parts.filter((_, j) => j !== k)) })).filter(p => Math.abs(p.value) > 0.05) };
    const medParts = inc.parts.map(p => ({ label: p.label, value: (p.v[4] + p.v[5]) / 2 })).filter(p => Math.abs(p.value) > 0.5);
    const obes = realStat('obesite', 17, [['Taxe sur les boissons sucrées', -0.06 * lv(s, 'taxe_sucre')], ['Prévention', -6 * pe(s, 'prevention')], ['Pauvreté', 0.3 * (pauv.value - pauv.base)]]);
    const smok = realStat('fumeurs', 25, [['Prix du tabac', -0.9 * lv(s, 'tabac')], ['Prévention', -4 * pe(s, 'prevention')]]);
    const prisoners = real('detenus') * (1 + 0.8 * pe(s, 'severite_penale') - 0.6 * pe(s, 'reinsertion') - 0.4 * dI(s, 'securite'));
    const em = emissions(s), dbt = { mat: polVal('dette', s.eff.dette), foreign: clamp(0.52 - 0.03 * s.macro.rating + 0.1 * (s.rel.union - 0.5), 0.2, 0.7) };
    const sections = [
      { id: 'travail', name: 'Travail', items: [
        { id: 'chomage_jeunes', label: 'Chômage des jeunes', unit: ' %', dec: 1, good: -1, ...stat(17, [['Chômage général', (U - 7.5) * 2.2], ['Apprentissage', -6 * pe(s, 'apprentissage')], ['Salaire minimum', 5 * pe(s, 'salaire_minimum')], ['Micro-entreprise', -1 * lv(s, 'micro')], ['Service militaire', s.lev.service === 2 ? -2 * s.levEff.service : 0]]), levers: ['apprentissage', 'salaire_minimum', 'startups'], desc: 'Part des moins de 25 ans actifs sans emploi.' },
        { id: 'chomage_seniors', label: 'Chômage des seniors', unit: ' %', dec: 1, good: -1, ...stat(7.5, [['Chômage général', (U - 7.5) * 0.9], ['Âge légal de départ', 0.6 * lv(s, 'age')], ['Aide à l’embauche des seniors', -0.8 * lv(s, 'seniors')], ['Formation', -0.15 * lv(s, 'formation')]]), levers: ['apprentissage', 'pensions', 'droit_travail'], desc: 'Part des 55-64 ans actifs sans emploi.' },
        { id: 'vacants', label: 'Emplois non pourvus', unit: ' 000', dec: 0, good: -1, ...stat(real('vacants'), [['Pénuries dans les filières', sectorStats(s).rows.reduce((a, r) => a + r.shortage * r.jobs * 600, 0)], ['Croissance', 400 * dI(s, 'economie')], ['Apprentissage', -150 * pe(s, 'apprentissage')], ['Titres de séjour métiers en tension', -40 * lv(s, 'metiers_tension')], ['Formation', -8 * lv(s, 'formation')], ['Intelligence artificielle', -300 * ((s.macro.ai ?? 0.15) - 0.15)]]), levers: ['apprentissage', 'droit_travail', 'immigration'], desc: 'Postes que les entreprises n’arrivent pas à pourvoir : bâtiment, soin, restauration, numérique.' },
        ...(s.phys ? [{ id: 'neet', label: 'Jeunes ni en emploi ni en formation', unit: ' %', dec: 1, good: -1, value: neetRate(s), base: 12.5, parts: [{ label: 'Décrocheurs sortis sans diplôme', value: 45 * (cohortAvg(s, 'drop') - s.phys.coh0.drop) }, { label: 'Emploi', value: -30 * dI(s, 'emploi') }, { label: 'Voie professionnelle et apprentissage', value: -6 * (cohortAvg(s, 'pro') - s.phys.coh0.pro) }].filter(p => Math.abs(p.value) > 0.05), levers: ['apprentissage', 'ecoles'], desc: 'Part des 15-29 ans sans emploi, ni études, ni formation.' }] : []),
        { id: 'teletravail', label: 'Salariés en télétravail', unit: ' %', dec: 0, good: 0, ...stat(real('tele'), [['Droit au télétravail', 10 * lv(s, 'teletravail')], ['Numérique', 30 * dI(s, 'tech')], ['Fibre', 0.2 * lv(s, 'fibre')]]), levers: ['droit_travail', 'tech'], desc: 'Part des salariés qui télétravaillent au moins un jour par semaine.' },
        { id: 'ia', label: 'Entreprises utilisant l’IA', unit: ' %', dec: 0, good: 0, value: (s.macro.ai ?? 0.15) * 100, base: 15, parts: aiTargetParts(s).map(p => ({ label: p.label, value: p.value * 100 })), target: aiTarget(s) * 100, targetLabel: 'tend vers', levers: ['tech'], desc: 'L’IA fait gagner en productivité et supprime des tâches. Sans reconversion, elle crée du chômage.' }
      ] },
      { id: 'inegalites', name: 'Inégalités', items: [
        { id: 'pauvrete', label: 'Taux de pauvreté', unit: ' %', dec: 1, good: -1, ...pauv, deciles: true, levers: ['chomage', 'pensions', 'salaire_minimum', 'logement_social'], desc: 'Part de la population qui vit avec moins de 60 % du revenu médian, calculée à partir des revenus de chaque dixième de la population après impôts et prestations.' },
        { id: 'niveau_vie', label: 'Niveau de vie médian', unit: ' €/mois', dec: 0, good: 1, value: inc.median, base: inc0.median, parts: medParts, deciles: true, levers: ['impot_revenu', 'tva', 'salaire_minimum', 'pensions'], desc: 'Revenu mensuel par personne après impôts et prestations, inflation déduite : la moitié de la population vit avec plus, l’autre moitié avec moins.' },
        { id: 'ecart_revenus', label: 'Écart entre les plus aisés et les plus modestes', unit: '', dec: 2, good: -1, value: inc.s8020, base: inc0.s8020, parts: inc.parts.map((p, k) => { const o = inc.parts.filter((_, j) => j !== k); const v = DEC_BASE.map((b, d) => Math.max(b * 0.35, b + o.reduce((a, x) => a + x.v[d], 0))); return { label: p.label, value: inc.s8020 - (v[8] + v[9]) / (v[0] + v[1]) }; }).filter(p => Math.abs(p.value) > 0.005), deciles: true, levers: ['impot_revenu', 'impot_fortune', 'chomage'], desc: 'Revenu des 20 % les plus aisés divisé par celui des 20 % les plus modestes, après impôts et prestations.' },
        { id: 'ecart_fh', label: 'Écart de salaire femmes-hommes', unit: ' %', dec: 1, good: -1, ...realStat('ecart_fh', 15, [['Sanctions contre l’inégalité', -4 * lv(s, 'egalite_salariale')], ['Crèches', -6 * pe(s, 'creches')], ['Congé de naissance', -3 * pe(s, 'conge_parental')], ['Semaine de quatre jours', -1 * lv(s, 'semaine4')]]), levers: ['droit_travail', 'creches', 'conge_parental'], desc: 'À temps de travail égal.' },
        { id: 'patrimoine', label: 'Patrimoine détenu par les 10 % les plus riches', unit: ' %', dec: 0, good: -1, ...patFig(s), levers: ['impot_fortune', 'impot_revenu'], desc: 'Concentration de la richesse.' },
        { id: 'mobilite_x', label: 'Enfants d’ouvriers diplômés du supérieur', unit: ' %', dec: 0, good: 1, ...stat(real('mobilite'), [['Mobilité sociale', 60 * dI(s, 'mobilite')]]), levers: ['ecoles', 'creches', 'universites'], desc: 'Mesure de la mobilité sociale : elle se construit sur une génération.' }
      ] },
      { id: 'sante', name: 'Santé', items: [
        { id: 'esperance', label: 'Espérance de vie', unit: ' ans', dec: 1, good: 1, ...stat(real('esperance'), [['Santé publique', 8 * dI(s, 'sante')], ['Égalité', 3 * dI(s, 'egalite')], ['Environnement', 2 * dI(s, 'environnement')], ['Tabac', -0.12 * (smok.value - smok.base)], ['Obésité', -0.08 * (obes.value - obes.base)]]), levers: ['hopital', 'prevention'], desc: 'À la naissance.' },
        { id: 'obesite', label: 'Obésité', unit: ' %', dec: 1, good: -1, ...obes, levers: ['prevention'], desc: 'Part des adultes obèses.' },
        { id: 'fumeurs', label: 'Fumeurs quotidiens', unit: ' %', dec: 1, good: -1, ...smok, levers: ['prevention'], desc: 'Part des adultes qui fument chaque jour.' },
        { id: 'rdv', label: 'Délai pour voir un médecin', unit: ' jours', dec: 0, good: -1, ...realStat('rdv', 30, [['Médecins en exercice', -40 * (docAccess(s) - 1)], ['Jeunes médecins dans les déserts', -6 * lv(s, 'internat')], ['Hôpital public', -20 * pe(s, 'hopital')], ['Vieillissement', 40 * (oldShare(s) - (s.demo.old0 || oldShare(s)))]]), levers: ['hopital'], desc: 'Délai moyen pour un rendez-vous chez un spécialiste.' },
        ...(s.phys ? [{ id: 'medecins_densite', label: 'Médecins pour 100 000 habitants', unit: '', dec: 0, good: 1, value: docDensity(s), base: physCfg().docs, parts: [{ label: 'Promotions sorties de formation (dix ans de délai)', value: physCfg().docs * (s.phys.D - 1) }, { label: 'Population', value: docDensity(s) - physCfg().docs * s.phys.D }].filter(p => Math.abs(p.value) > 0.5), levers: ['hopital'], desc: 'Les médecins formés aujourd’hui n’exerceront que dans dix ans.' },
          { id: 'urgences', label: 'Attente aux urgences', unit: ' h', dec: 1, good: -1, value: urgencesWait(s), base: 3.5, parts: [{ label: 'Hôpital public', value: 6 * (1 - (s.svc ? s.svc.hopital : 1)) - 2.5 * pe(s, 'hopital') }, { label: 'Vieillissement', value: 10 * (oldShare(s) - ((s.demo && s.demo.old0) || oldShare(s))) }, { label: 'Médecins de ville', value: -3 * (docAccess(s) - 1) }].filter(p => Math.abs(p.value) > 0.05), levers: ['hopital'], desc: 'Temps moyen passé aux urgences.' },
          { id: 'deserts', label: 'Population en désert médical', unit: ' %', dec: 0, good: -1, value: desertShare(s) * 100, base: s.phys.desert0 * 100, parts: [], levers: ['hopital'], desc: 'Habitants des régions où la densité de médecins est très inférieure à la moyenne.' }] : []),
        { id: 'ruptures', label: 'Ruptures de médicaments', unit: ' /an', dec: 0, good: -1, ...realStat('ruptures', 3000, [['Production nationale', -4000 * pe(s, 'pharma')], ['Baisse imposée des prix', 60 * lv(s, 'prix_medic')], ['Stocks stratégiques', -400 * lv(s, 'stocks')]]), levers: ['pharma'], desc: 'Médicaments introuvables en pharmacie au moins une semaine.' },
        { id: 'pandemie', label: 'Préparation à une pandémie', unit: ' %', dec: 0, good: 1, value: preparedness(s), base: 40, parts: [{ label: 'Stocks stratégiques', value: 6 * lv(s, 'stocks') }, { label: 'Production de médicaments', value: 60 * pe(s, 'pharma') }, { label: 'Hôpital public', value: 30 * pe(s, 'hopital') }, { label: 'Prévention', value: 20 * pe(s, 'prevention') }].filter(p => Math.abs(p.value) > 0.01), levers: ['pharma', 'hopital', 'prevention'], desc: 'Plus elle est haute, moins une pandémie fait de dégâts.' }
      ] },
      { id: 'securite', name: 'Sécurité', items: [
        { id: 'cambriolages', label: 'Cambriolages', unit: ' 000/an', dec: 0, good: -1, ...realStat('cambriolages', 220, [['Sécurité générale', -400 * dI(s, 'securite')], ['Police de proximité', -15 * lv(s, 'proximite')], ['Emploi', -150 * dI(s, 'emploi')]]), levers: ['police'], desc: 'Vols dans les logements.' },
        { id: 'violences', label: 'Violences (indice)', unit: '', dec: 0, good: -1, ...stat(100, [['Cohésion sociale', -80 * dI(s, 'cohesion')], ['Égalité', -60 * dI(s, 'egalite')], ['Policiers et gendarmes', -40 * pe(s, 'police')], ['Justice', -40 * pe(s, 'justice')]]), levers: ['police', 'justice', 'reinsertion'], desc: 'Coups et blessures, 100 au début du mandat.' },
        { id: 'trafic', label: 'Trafic de drogue (indice)', unit: '', dec: 0, good: -1, ...stat(100, [['Cannabis', s.lev.cannabis === 2 ? -35 * s.levEff.cannabis : s.lev.cannabis === 1 ? -5 * s.levEff.cannabis : 0], ['Policiers et gendarmes', -40 * pe(s, 'police')], ['Justice', -30 * pe(s, 'justice')], ['Emploi', -60 * dI(s, 'emploi')]]), levers: ['severite_penale', 'police'], desc: 'Points de deal et règlements de comptes, 100 au début du mandat.' },
        { id: 'terrorisme', label: 'Menace terroriste (indice)', unit: '', dec: 0, good: -1, value: terrorIndex(s), base: 50, parts: [{ label: 'Renseignement', value: -60 * pe(s, 'surveillance') }, { label: 'Cohésion sociale', value: -50 * dI(s, 'cohesion') }, { label: 'Soldats engagés à l’étranger', value: 2 * lv(s, 'opex') }, { label: 'Tensions au Moyen-Orient et au Sahel', value: -30 * (s.rel.sud - (s.macro.relSud0 ?? 0.5)) }, { label: 'Défense', value: -15 * pe(s, 'defense') }].filter(p => Math.abs(p.value) > 0.05), levers: ['surveillance', 'defense'], desc: 'Plus elle est haute, plus un attentat est probable.' },
        { id: 'cyber', label: 'Cyberattaques graves', unit: ' /an', dec: 0, good: -1, value: cyberAttacks(s) * real('cyber') / 400, base: real('cyber'), parts: [{ label: 'Protection (cyberdéfense, cloud, satellites)', value: -400 * cyberShield(s) }, { label: 'Diffusion de l’IA et du numérique', value: 400 * (2 * ((s.macro.ai ?? 0.15) - 0.15) + 0.5 * dI(s, 'tech')) }].filter(p => Math.abs(p.value) > 0.5), levers: ['surveillance', 'tech'], desc: 'Rançongiciels contre les hôpitaux, les administrations et les entreprises.' },
        { id: 'prisons_x', label: 'Occupation des prisons', unit: ' %', dec: 0, good: -1, value: prisoners / s.levEff.prisons * 100, base: real('detenus') / LEV.prisons.start * 100, parts: [{ label: 'Sévérité pénale', value: 90 * pe(s, 'severite_penale') }, { label: 'Peines alternatives', value: -68 * pe(s, 'reinsertion') }, { label: 'Places de prison', value: -(s.levEff.prisons - 62000) / 620 }].filter(p => Math.abs(p.value) > 0.3), levers: ['severite_penale', 'reinsertion'], desc: 'Au-delà de 100 %, la surpopulation nourrit la récidive.' }
      ] },
      { id: 'climat', name: 'Climat', items: [
        { id: 'emissions', label: 'Émissions de CO₂', unit: ' Mt/an', dec: 0, good: -1, ...em, target: emissionsTarget(s), targetLabel: 'objectif de l’Union', levers: ['taxe_carbone', 'normes_env', 'transports', 'nucleaire', 'renouvelables', 'automobile'], desc: `Objectif de l’Union cette année : ${Math.round(emissionsTarget(s))} Mt. S’en écarter fâche Bruxelles et les écologistes.` },
        { id: 'risque_clim', label: 'Risque d’événement extrême cette année', unit: ' %', dec: 0, good: -1, value: climateRisk(s) * 100, base: 35, parts: [{ label: 'Réchauffement mondial', value: climateRisk(s) * 100 - 35 }].filter(p => p.value > 0.1), levers: ['adaptation'], desc: 'Canicules, sécheresses, inondations, incendies. On ne peut pas l’empêcher seul : on peut en limiter les dégâts par l’adaptation.' },
        { id: 'resilience', label: 'Dégâts évités grâce à l’adaptation', unit: ' %', dec: 0, good: 1, value: 75 * s.ind.climat, base: 75 * (s.indStart ? s.indStart.climat : 0.38), parts: [{ label: 'Résilience climatique', value: 75 * dI(s, 'climat') }].filter(p => Math.abs(p.value) > 0.1), levers: ['adaptation', 'infrastructures'], desc: 'Part des dégâts d’un événement extrême que le pays parvient à éviter.' },
        ...(s.phys ? [{ id: 'prix_gros', label: 'Coût de l’électricité produite', unit: ' €/MWh', dec: 0, good: -1, value: powerPrice(s).value, base: s.phys.price0, parts: powerPrice(s).parts.map(([label, value]) => ({ label, value })).filter(p => p.value > 0.5), levers: ['nucleaire', 'renouvelables'], desc: 'Coût moyen de production selon le parc : nucléaire, renouvelables, gaz et importations.' },
          { id: 'marge_hiver', label: 'Marge de production en hiver', unit: ' %', dec: 0, good: 1, value: winterMargin(s) * 100, base: s.phys.margin0 * 100, parts: [], levers: ['nucleaire', 'renouvelables'], desc: 'Capacité disponible au-delà de la pointe de consommation d’un hiver froid. Sous zéro, coupures tournantes.' },
          ...(s.phys.fleet.length ? [{ id: 'reacteurs', label: 'Réacteurs nucléaires en service', unit: '', dec: 0, good: 1, value: s.phys.fleet.filter(r => !r.off).length, base: physCfg().fleet ? physCfg().fleet.n : 0, parts: [], levers: ['nucleaire'], desc: 'Un réacteur ferme à 50 ans, ou à 60 ans avec un programme de prolongation.' }] : [])] : []),
      ] },
      { id: 'dette', name: 'Dette publique', items: [
        { id: 'interets', label: 'Charge d’intérêts', unit: ' Md€/an', dec: 0, good: -1, value: fin.interest, base: null, parts: [{ label: 'Surcoût de la dette indexée (inflation)', value: s.debt * (s.levEff.indexee / 100) * (s.macro.infl - 0.02) }].filter(p => Math.abs(p.value) > 0.05), levers: ['dette'], desc: `Ce que coûte la dette chaque année. Taux moyen payé : ${(fin.rate * 100).toFixed(1).replace('.', ',')} %, taux auquel l’État emprunte aujourd’hui : ${(marketRate(s) * 100).toFixed(1).replace('.', ',')} %.` },
        { id: 'maturite', label: 'Durée moyenne de la dette', unit: ' ans', dec: 1, good: 0, value: dbt.mat, base: 8, parts: [], levers: ['dette'], desc: 'Longue : on paie un peu plus cher, mais une hausse des taux met des années à se répercuter. Courte : moins cher aujourd’hui, très exposé demain.' },
        { id: 'etrangers', label: 'Dette détenue à l’étranger', unit: ' %', dec: 0, good: 0, value: dbt.foreign * 100, base: null, parts: [], levers: [], desc: 'Les investisseurs étrangers fuient quand la note baisse : la dette doit alors être placée auprès des épargnants du pays.' }
      ] },
      { id: 'risques', name: 'Risques et signaux faibles', items: risksAll(s).map(r => ({ id: r.id, label: r.name, unit: ' %', dec: 0, good: -1, value: r.risk * 100, base: null, parts: r.parts.map(p => ({ label: p.label, value: p.value * 100 })), levers: r.levers,
        desc: `${r.warn}. ${RISK[r.id].low !== undefined ? `Le danger devient réel dès ${Math.round(RISK[r.id].low * 100)} %` : 'Au-delà de 45 %, l’événement devient probable'} ; chaque point de plus augmente les chances${RISK[r.id].bg ? ', qui ne tombent jamais tout à fait à zéro' : ''}. Ce trimestre : ${r.p < 0.01 ? (r.p > 0 ? 'moins de 1 %' : 'aucune chance') : Math.round(r.p * 100) + ' %'}.` })) },
      { id: 'services', name: 'État des services publics', items: svcStats(s).map(x => ({ id: x.id, label: x.name, unit: ' %', dec: 0, good: 1, value: x.state * 100, base: 100, target: x.funding * 100, targetLabel: 'financé pour',
        parts: [{ label: 'Budget voté (le service s’en rapproche lentement)', value: (x.funding - 1) * 100 }].filter(p => Math.abs(p.value) > 0.5), levers: [x.id], desc: 'État réel du service (personnel, équipements), 100 au départ. Sous-financé, il tient quelques trimestres sur ses réserves, puis se dégrade de plus en plus vite. Le reconstruire prend des années et coûte des recrutements.' })) },
      { id: 'mouvements', name: 'Tensions sociales', items: movementStats(s).map(x => ({ id: x.id, label: x.name + (x.strike ? ' (en grève)' : ''), unit: ' %', dec: 0, good: -1, value: x.tension * 100, base: null, parts: [], levers: [], desc: `Au-delà de 50 %, une mobilisation devient probable : ${MOV[x.id].title.toLowerCase()}.` })) },
      { id: 'secteurs', name: 'Secteurs', items: [
        { id: 'absorption', label: 'Chantiers : capacité utilisée', unit: ' %', dec: 0, good: -1, value: investExtra(s) / investCapacity(s) * 100, base: 0, parts: investItems(s).map(x => ({ label: x.label, value: x.value / investCapacity(s) * 100 })), partsTitle: 'Ce qui occupe les chantiers', levers: ['apprentissage', 'urbanisme', 'infrastructures', 'immigration'], desc: `Vos investissements en plus de ceux du début du mandat (${Math.round(investExtra(s))} Md€/an) rapportés à ce que le bâtiment et les travaux publics peuvent absorber (${Math.round(investCapacity(s))} Md€/an). Au-delà de 100 %, les coûts flambent, une partie de l’argent est gaspillée et l’inflation monte. Pour augmenter la capacité : former aux métiers du bâtiment et ouvrir des titres de séjour (Apprentissage), industrialiser la construction (Urbanisme), alléger les procédures (Infrastructures), ou tenir dans la durée : le secteur finit par embaucher.` },
        { id: 'capacite', label: 'Capacité des chantiers', unit: ' Md€/an', dec: 0, good: 1, value: investCapacity(s), base: 35, parts: capacityParts(s).slice(1), levers: ['apprentissage', 'urbanisme', 'infrastructures'], desc: 'Investissements supplémentaires que les entreprises et les ouvriers peuvent absorber sans flambée des prix. Elle baisse quand le chômage est bas (moins de bras disponibles) et monte quand on forme, qu’on fait venir des ouvriers, qu’on industrialise ou qu’on allège les procédures.' },
        { id: 'touristes', label: 'Touristes étrangers', unit: ' millions/an', dec: 0, good: 1, ...realStat('tourisme', 90, [['Tourisme', 150 * dI(s, 'tourisme')]]), levers: ['tourisme'], desc: `Recettes : ${Math.round(tradeSectors(s).find(r => r.id === 'tourisme').exp)} Md€ par an dépensés par les visiteurs étrangers.` },
        { id: 'fibre_x', label: 'Foyers raccordables à la fibre', unit: ' %', dec: 0, good: 1, value: s.levEff.fibre, base: 80, parts: [], levers: ['tech'], desc: 'Condition du télétravail et des services en ligne partout.' },
        { id: 'defense_pib', label: 'Budget de la défense', unit: ' % du PIB', dec: 1, good: 0, value: polVal('defense', s.eff.defense), base: polVal('defense', POL.defense.start), parts: [], levers: ['defense'], desc: 'L’Alliance atlantique attend au moins 2 % ; en dessous, vos alliés s’agacent.' }
      ] }
    ];
    return sections;
  }

  // --------------------------------------------------------------------------- gestion de crise
  function crisisLevel(s) {
    const M_ = s.macro; let c = 0; const why = [];
    const add = (v, t) => { if (v > 0.02) { c += v; why.push({ text: t, v }); } };
    add(3 * Math.max(0, 0.45 - s.ind.economie), 'Économie en berne');
    add(3 * Math.max(0, 0.45 - s.ind.emploi), 'Chômage de masse');
    add(0.8 * Math.max(0, -M_.gap), 'Récession');
    add(M_.energy ? 0.25 : 0, 'Choc énergétique');
    add(M_.rating >= 4 ? 0.25 : M_.rating === 3 ? 0.1 : 0, 'Dette sous la pression des marchés');
    add(0.12 * Object.keys(s.situations).filter(id => SIT[id].bad).length, 'Situations graves');
    add(M_.crash > 0 ? 0.3 : 0, 'Krach immobilier');
    add(2 * Math.max(0, 0.3 - s.ind.confiance), 'Colère sociale');
    return { level: clamp(c, 0, 1), why: why.sort((a, b) => b.v - a.v) };
  }
  function crisisUpdate(s, report) {
    const C = s.crisis || (s.crisis = { level: 0, rally: 0, since: null, peak: 0 });
    const { level } = crisisLevel(s);
    if (level >= 0.3) {
      if (C.since == null || level > C.peak + 0.1) { C.since = s.turn; C.peak = level; if (report && C.level < 0.3) log(s, 'crise', 'Le pays entre en crise : l’opinion et le Parlement attendent des mesures fortes et vous laissent plus de latitude.'); }
      const fatigue = clamp(1 - 0.07 * (s.turn - C.since), 0.15, 1);
      C.rally = level * fatigue;
    } else { C.since = null; C.peak = 0; C.rally = 0; }
    C.level = level;
    if (s.unionNat && (s.turn >= s.unionNat.until || level < 0.2)) {
      s.coalition = s.coalition.filter(id => !s.unionNat.members.includes(id));
      log(s, 'info', `Fin du gouvernement d’union nationale : ${s.unionNat.members.map(id => pty(s, id).name).join(' et ')} retournent dans l’opposition.`);
      s.unionNat = null; updateOpposition(s);
    }
    // fin de l'état d'urgence : on juge le résultat
    const E = s.emergency;
    if (E) {
      E.measures = E.measures.filter(m => s.turn - m.at < CM[m.id].turns);
      if (s.turn >= E.until) {
        const ok = level <= E.level0 * 0.7;
        if (ok) { s.ind.confiance = clamp(s.ind.confiance + 0.03, 0, 1); s.capital = clamp(s.capital + 5, 0, CAP_MAX); log(s, 'bonus', 'Fin de l’état d’urgence : la crise reflue, on salue votre sang-froid.'); }
        else { s.ind.confiance = clamp(s.ind.confiance - 0.04, 0, 1); s.loyalty = clamp(s.loyalty - 0.05, 0, 1); if (s.rival) s.rival.infl = clamp(s.rival.infl + 0.08, 0, 1); log(s, 'crise', 'Fin de l’état d’urgence sans sortie de crise : les pouvoirs exceptionnels n’ont pas suffi, on vous le reproche.'); }
        s.lingering = E.measures; s.emergency = null;
        if (report) report.emergencyEnd = ok ? 'ok' : 'ko';
      }
    } else if (s.lingering) s.lingering = s.lingering.filter(m => s.turn - m.at < CM[m.id].turns);
  }
  // gouvernement d'union nationale : les partis modérés entrent au gouvernement le temps de la crise
  function canUnionNat(s) {
    if (s.unionNat) return { ok: false, why: 'Un gouvernement d’union nationale est déjà en place.' };
    if ((s.crisis ? s.crisis.level : 0) < 0.5) return { ok: false, why: 'Seule une crise grave peut convaincre l’opposition de vous rejoindre.' };
    if (s.unionNatTerm === s.term) return { ok: false, why: 'Une seule fois par mandat.' };
    if (s.capital < 6) return { ok: false, why: 'Capital politique insuffisant (6 requis).' };
    return { ok: true, members: unionCandidates(s) };
  }
  function unionCandidates(s) {
    const me = pty(s, s.partyId);
    return activeParties(s).filter(p => p.id !== s.partyId && !s.coalition.includes(p.id) && Math.abs(p.pos) <= 2.2)
      .sort((a, b) => similarity(b.ideo, me.ideo) - similarity(a.ideo, me.ideo)).slice(0, 2);
  }
  function formUnionNat(s) {
    const c = canUnionNat(s); if (!c.ok) return { ok: false, error: c.why };
    const members = c.members.map(p => p.id);
    if (!members.length) return { ok: false, error: 'Aucun parti modéré n’accepte.' };
    s.capital -= 6; s.loyalty = clamp(s.loyalty - 0.05, 0, 1);
    s.coalition = [...s.coalition, ...members];
    s.unionNat = { members, until: s.turn + 8 }; s.unionNatTerm = s.term;
    log(s, 'crise', `Gouvernement d’union nationale : ${members.map(id => pty(s, id).name).join(' et ')} rejoignent la majorité le temps de la crise.`);
    updateOpposition(s);
    return { ok: true, members };
  }
  function crisisBonus(s) { return (s.crisis ? 0.9 * s.crisis.rally : 0) + (s.emergency ? 0.6 : 0); }
  function canDeclareEmergency(s) {
    if (s.emergency) return { ok: false, why: 'L’état d’urgence est déjà en vigueur.' };
    if ((s.crisis ? s.crisis.level : 0) < 0.4) return { ok: false, why: 'La situation ne justifie pas de pouvoirs exceptionnels (il faut une crise sévère).' };
    if (s.emergencyTerm === s.term) return { ok: false, why: 'Une seule fois par mandat.' };
    return { ok: true };
  }
  function declareEmergency(s) {
    const c = canDeclareEmergency(s); if (!c.ok) return { ok: false, error: c.why };
    s.emergency = { since: s.turn, until: s.turn + 4, level0: s.crisis.level, measures: [] };
    s.emergencyTerm = s.term;
    s.capital = clamp(s.capital + 12, 0, CAP_MAX);
    log(s, 'crise', 'État d’urgence économique et sociale : gouvernement par ordonnances pendant un an, procédures accélérées, mesures exceptionnelles.');
    return { ok: true };
  }
  function crisisMeasure(s, id) {
    const m = CM[id];
    if (!s.emergency || !m) return { ok: false, error: 'Réservé à l’état d’urgence.' };
    if (s.emergency.measures.some(x => x.id === id)) return { ok: false, error: 'Déjà en place.' };
    s.emergency.measures.push({ id, at: s.turn });
    if (m.infl) s.macro.infl = clamp(s.macro.infl + m.infl, -0.01, 0.15);
    if (m.rate) { s.ratePremiums.push({ value: m.rate, turns: m.turns }); s.macro.effRate = Math.max(0.005, s.macro.effRate + m.rate * 0.5); }
    log(s, 'info', `Mesure d’urgence : ${m.name}.`);
    s.mood = moods(s).m; s.poll = poll(s).value;
    return { ok: true };
  }
  function activeMeasures(s) {
    const list = [...((s.emergency && s.emergency.measures) || []), ...(s.lingering || [])];
    return list.map(x => { const m = CM[x.id]; const age = s.turn - x.at; const fade = age >= m.turns - 2 ? 0.5 : 1; return { ...m, at: x.at, left: m.turns - age, fade }; }).filter(m => m.left > 0);
  }

  function levD(s, id) { const l = LEV[id]; return l.opts ? 0 : s.levEff[id] - l.start; }
  function hostScale(s, l) { if (!l.scaleHost) return 1; const st = POL[l.host].start; return st ? s.eff[l.host] / st : 1; }
  function synF(s, sy) { return clamp(sy.f(s), -1, 1); }
  function levSnap(id, v) { const l = LEV[id]; return clamp(Math.round((v - l.start) / l.step) * l.step + l.start, l.min, l.max); }
  function levChanges(s, levers) { return Object.entries(levers || {}).filter(([id]) => LEV[id]).map(([id, v]) => ({ id, from: s.lev[id], to: levSnap(id, v) })).filter(c => Math.abs(c.to - c.from) > 1e-9); }
  function levReversal(s, id, to) { const m = s.lastMove && s.lastMove['lev:' + id]; return !!(m && s.turn - m.turn <= 8 && Math.sign(to - s.lev[id]) === -m.dir); }
  function packageCost(s, id, to, levers) {
    const ch = levChanges(s, levers);
    let c = Math.abs(to - s.pol[id]) > 1e-9 ? billCost(s, id, to) : (ch.length ? 1 : 0);
    ch.forEach(x => { const l = LEV[x.id]; const dir = Math.sign(x.to - x.from); const neg = Object.values(l.grp || {}).reduce((a, w) => a + Math.max(0, -w * dir), 0), all = Object.values(l.grp || {}).reduce((a, w) => a + Math.abs(w), 0) || 1;
      c += Math.max(1, Math.ceil(l.pc * (l.opts ? 1 : Math.abs(x.to - x.from) / l.span) * (0.35 + 0.9 * neg / all) * (levReversal(s, x.id, x.to) ? 1.5 : 1))); });
    return s.emergency ? Math.max(1, Math.ceil(c * 0.6)) : c;
  }
  // unités réelles
  function decimals(step) { const t = String(step); return t.includes('.') ? t.split('.')[1].length : 0; }
  function fmtNum(v, step) { const d = decimals(step); return Number(v).toLocaleString('fr-FR', { minimumFractionDigits: 0, maximumFractionDigits: d }).replace(/ /g, ' '); }
  function polVal(id, lvl) { const u = POL[id].u; const v = u[0] + lvl * (u[1] - u[0]); return Math.round(v / u[2]) * u[2]; }
  function polLvl(id, v) { const u = POL[id].u; return clamp((v - u[0]) / (u[1] - u[0]), 0, 1); }
  function snapPol(id, lvl) { return Math.round(polLvl(id, polVal(id, clamp(lvl, 0, 1))) * 1e6) / 1e6; }
  function fmtPol(id, lvl) { const u = POL[id].u; return fmtNum(polVal(id, lvl), u[2]) + u[3]; }
  function fmtLev(id, v) { const l = LEV[id]; if (l.opts) return (l.opts[v] || l.opts[0]).name; if (l.toggle) return v ? 'oui' : 'non'; if (l.year) return String(v); if (l.unit === ' 000 €') return v <= 0 ? 'aucun' : v >= 1000 ? fmtNum(v / 1000, 0.1) + ' M€' : fmtNum(v, l.step) + ' 000 €'; return (l.signed && v > 0 ? '+' : '') + fmtNum(v, l.step) + (l.unit || ''); }
  function synergiesOf(s, policyId) { return SYNERGIES.filter(sy => sy.pols.includes(policyId)).map(sy => ({ ...sy, value: synF(s, sy) })); }
  function isReversal(s, pid, to) {
    const m = s.lastMove && s.lastMove[pid];
    return !!(m && s.turn - m.turn <= 8 && Math.sign(to - s.pol[pid]) === -m.dir && Math.abs(to - s.pol[pid]) > 1e-9);
  }

  function serialize(s) { return JSON.stringify(s); }
  function deserialize(str) {
    const s = JSON.parse(str);
    if (!s || s.version !== VERSION) return null;
    applyCountry(s.country);
    LEVERS.forEach(l => { if (s.lev && s.lev[l.id] == null) { s.lev[l.id] = l.start; if (s.levEff) s.levEff[l.id] = l.start; } });
    // partie commencée avant les vrais chiffres par pays : les points de départ sont recalés sur aujourd'hui
    if (!s.rv && s.turn > 0 && s.macro) { s.rv = 1; if (s.country !== 'france' && s.macro.ev != null) { s.macro.ev = clamp(s.macro.ev - 0.18 + EV0(), 0.02, 0.98); s.macro.evImp0 = EV0() * 0.66; } if (s.inc0) { const st = s.indStart, x = incomes({ ...s, ind: { ...st }, pol: { ...(s.polStart || s.pol) } }); s.inc0 = { ...s.inc0, poverty: x.poverty, median: x.median, s8020: x.s8020 }; } if (s.fig0) s.fig0 = Object.fromEntries(figures(s).map(f => [f.id, f.value])); }
    // la dette ancienne coûte moins cher que les nouveaux emprunts ; les électeurs se sont faits aux lois déjà en place
    if ((s.rv || 0) < 2 && s.macro) { s.rv = 2; if (s.macro.effRate > real('rate')) s.macro.effRate = real('rate') + 0.4 * (s.macro.effRate - real('rate')); if (!s.hab && s.pol && s.turn > 0) s.hab = Object.fromEntries(POLICIES.map(p => [p.id, p.start + ((s.pol[p.id] ?? p.start) - p.start) * 0.4])); }
    return s;
  }

  // le mode opposition : un gouvernement piloté par l'ordinateur
  function createGameAny(opts = {}) {
    if (opts.mode !== 'opp') return createGame(opts);
    const me = PARTY[opts.partyId] ? opts.partyId : 'progres', s = createGame({ ...opts, partyId: oppGovFor(me), custom: null });
    oppModeInit(s, me); return s;
  }
  function endTurnAny(s) { const r = endTurn(s); if (s && s.mode === 'opp' && r && !r.error) oppAfterTurn(s, r); return r; }
  const API = {
    VERSION, TERM, SEATS, MAJORITY, GDP0, DIFFICULTY, FORCE_COST, NEGOTIATE_COST,
    data: D, POL, GRP, IND, PARTY, SIT, PROM, DIL,
    createGame: createGameAny, endTurn: endTurnAny, aiGovern, noirStats, noirSet, polarStats, polarDebat, nomStats, nomPick, nomFire, medStats, medSet, ctrStats, ctrSet, ctrSend, ctrDrop, unStats, unSet, unVote, rensStats, rensSet, rensOp, ingStats, ingRespond, ordStats, ordSet, ordBav, constiStats, constiDraft, constiSubmit, ricStance, forceCost, termLen, nbCopyParts, CONSTI, NOM, oppQAG, oppQAGOdds, oppSetLine, oppHot, oppHotK, attIssue, oppShadowSet, oppProgToggle, oppTour, oppMeeting, oppAmend, oppInquiry, oppCongress, oppStats, oppAttackList, oppAttack, oppPropCands, oppPropose, oppStance, oppStreet, oppCensure, oppAlly, OPP_STREET, oppShares, proposeBill, withdrawBill, billSupport, billCost, resolveDilemma, setPromises,
    finances, targets, moods, poll, voters, factions, preview, promiseStatus, quarterLabel, score, threshold,
    locksStats, lockDecide, locksOn, lockBreaks, crisisDecide, crisisStats, tipsStats, pdriftStats, contractSet, contractChoices, CONTRACT_AMB, web, DOSSIERS, fiStats, fiSet, patStats, egStats, egSet, egCalc, talStats, talSet, merStats, merSet, TAL, oppAttacks, mkStats, filValueChain, opaStats, opaDecide, pairStats, relocDecide, MS_RIV, flowNSet, tradeByActor, serialize, deserialize, CAP_MAX, flowXSet, flowXForecast, flowXAll, growthEngine, worldCatch, flowAll, flowSet, flowForecast, flowCalc, flowTotals, wpStats, wpSet, wpOffer, wpSetGoal, wpEffects, WPA, ESC, WP_VIA, duoStats, duoSet, DUO_KIND, partyStats, partySet, mffStats, mffSet, households, priceStats, housingDash, councilStats, councilSet, summitStats, summitSet, worldCalStats, SCENARIOS, applyScenario, gridSetRate, gridRateCost, gridRateMax, tradeByPartner, trendForecast, TREND_M, filGrowthParts, filLeverFx, applyCountry, inst, localize, countryName, laborFactor, workingAge, skillReliefParts, skillLevers, SKILL_NAME, firmStats, firmEconomy, STAGES, desseinStatus, DESS, actorStats, actorStance, actorParts, ACT, emRatio, energyImports, historyVerdict, oppTaken, oppAppeal, concerns, topIssue, ISSUE, ssAccounts, ssSupport, ssVote, polF, provocation, activeDeals, DEAL, TS_NAME, sectorStats, regionEco, incomes, incomeImpact, walletOf, DEC_BASE, tradeSectors, tradeDrivers, tradePartners, TRADE_SECT, capacityParts, investItems, similarity, evasion, marketRate, ratingTarget, budgetSet, budgetPreview, budgetVote, budgetSupport, isReversal, pensionsMult, catF, CATS, LEV, LEVERS_OF, levChanges, levReversal, packageCost, fmtLev, levSnap, fmtPol, polVal, polLvl, snapPol, econStats, housingStats, tradeStats, keyStats, worldRanking, myRank, riskImpact, figures, FIGS, THEME_NAMES, growthEngines, deficitExplain, forecast, conjoncture, risksAll, neighborStats, elecFlows, taxGap, euForecast, euDecide, euLawsActive, euStats, euPick, euPactOk, euPresiding, EPG, BLOC, edpFlex, geoStats, defensePct, natoTarget, programCands, programToggle, programStats, mandateStatus, PROG_MAX, locStats, regionalPlanTerms, physStats, energyMix, territoryStats, congestion, geoOf, investChoose, investOdds, buildPreview, buildLaunch, buildStats, BUILD, regionNeeds, internalMigration, buildImpact, buildAdvice, buildCands, portStats, gridStats, gridForecast, gridSetTarget, gridSetShield, gridBuild, gridBuildPreview, gridImpact, gridCancel, gridCloseCoal, gridSetGoal, gridPlan, gridState, TECH, TECH_ORDER, paysPending, pendingMarkSeen, pendingUnseen, needUnderway, ssPreview, aiStats, euPostpone, euK, natLawStats, natPropose, powerStats, pwSet, filStats, filSet, FIL, aiTier, trendsStats, TREND, pwTariff, pwLift, pwLever, pwNegoOpen, pwNegoAct, pwOdds, pwLeverage, natLawsActive, NATL, legStats, legDeposit, legSet, legWithdraw, legCalendar, legSupport, euInitStats, euInitiative, euInitPreview, euInitEffort, famStats, famSetLook, famRename, famWant, famMeet, famPropose, famTime, famPublic, famToggle, famSchool, EUP, GP, projectAction, projectsStats, projectNeed, projectYield, VAR, projectsRunning, projectSpend, ministryEfficiency, NB, svcStats, svcFunding, svcSubst, movementStats, overheat, investExtra, investCapacity, SVC, INVEST, MOV, emissions, canRestructure, restructureDebt, businessStats, crisisLevel, canUnionNat, formUnionNat, canDeclareEmergency, declareEmergency, crisisMeasure, activeMeasures, onceMoney, CM, fmtNum, redLines, amendText, amendSet, billEff, billOdds, billChoice, senateSupport, ccRisk, agendaMax, agendaUsed, billSlots, synergiesOf, synF, AGENDA, SENATE, SENATE_MAJ, migrationFlows, originMix, weightedPressure, regionalPolicyFx, regionalBias, ORIG, saturate, grossImmigration, emigration, integrationRate, migrantPressure, COUNTRY, turnsLeft, oldShare, dependency, fertility, netMigration, referendumCost, referendumForecast, callReferendum, cancelReferendum, canDissolve, dissolve, resign, successors, handOver, party: pty, activeParties, TRAITS, autoDoctrine, spectrumLabel, customPreview, congressPreview, holdCongress, CONGRESS_COST, voterSample, shares, effGroups, DYN, acceptCoalition, resolveOppBill, rivalAction, mediaAction, inCampaign, campaignSet, campaignTheme, campaignFund, campaignUsed, answerDebate, stateVisit, regionalPlan, tradeRel, POW, MED, DEB, ACH, coherence, govPosition, partyIdeal, hasTrait, honeymoon, affinityParts, negotiateCost, graph, policyPopularity, appointMinister, RESHUFFLE_COST
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else root.MANDAT = API;
})(typeof window !== 'undefined' ? window : globalThis);
