// Extrait les icônes Lucide (licence ISC) utilisées par le jeu dans js/icons.js
// Usage : node tools/build-icons.js <dossier lucide-static/icons>
const fs = require('fs'), path = require('path');
const dir = process.argv[2];
const MAP = {
  // indicateurs
  economie: 'trending-up', emploi: 'briefcase', sante: 'heart-pulse', education: 'graduation-cap', securite: 'shield-check',
  environnement: 'trees', egalite: 'scale', innovation: 'cpu', logement: 'house', libertes: 'bird', confiance: 'handshake',
  // politiques
  impot_revenu: 'receipt', impot_societes: 'building-2', tva: 'shopping-cart', taxe_carbone: 'cloud', nationalisations: 'factory', protectionnisme: 'container', immigration: 'plane-landing', severite_penale: 'lock', impot_fortune: 'gem',
  salaire_minimum: 'banknote', droit_travail: 'hard-hat', temps_travail: 'clock', aides_entreprises: 'store', recherche: 'flask-conical',
  infrastructures: 'construction', agriculture: 'wheat', chomage: 'life-buoy', pensions: 'piggy-bank', revenu_base: 'hand-coins',
  logement_social: 'building', loyers: 'key-round', hopital: 'hospital', prevention: 'brain', ecoles: 'school', universites: 'library',
  police: 'siren', surveillance: 'cctv', justice: 'gavel', reinsertion: 'refresh-cw', renouvelables: 'wind', nucleaire: 'atom',
  transports: 'train-front', normes_env: 'leaf', anticorruption: 'search-check', participation: 'vote', fonction_publique: 'landmark', numerique: 'monitor-smartphone',
  // groupes
  ouvriers: 'wrench', classeMoyenne: 'users', entrepreneurs: 'chart-no-axes-combined', retraites: 'armchair', jeunes: 'backpack',
  ecologistes: 'sprout', conservateurs: 'flag', progressistes: 'rainbow', fonctionnaires: 'id-card', ruraux: 'tractor', precaires: 'hand-helping',
  // interface
  dashboard: 'layout-dashboard', laws: 'scroll-text', opinion: 'users-round', budget: 'wallet', parliament: 'columns-3',
  cabinet: 'briefcase-business', network: 'network', journal: 'newspaper', capital: 'zap', alert: 'triangle-alert', star: 'sparkles',
  close: 'x', arrowUp: 'arrow-up', arrowDown: 'arrow-down', info: 'info', check: 'check', ballot: 'square-check-big', menu: 'menu', compass: 'compass', stats: 'chart-spline', megaphone: 'megaphone', split: 'split', shield: 'shield', target: 'target', crown: 'crown', piggy: 'piggy-bank', globe: 'globe', swords: 'swords', laws: 'scroll-text', map: 'map', mic: 'mic', tv: 'tv', newspaper: 'newspaper', trophy: 'trophy', flag: 'flag', handshake: 'handshake', plane: 'plane', user: 'user-round', userx: 'user-x', plus: 'plus', minus: 'minus', coins: 'coins', smartphone: 'smartphone', natalite: 'baby', familles: 'users-round', allocations_familiales: 'hand-heart', creches: 'blocks', conge_parental: 'calendar-heart', door: 'door-open', logout: 'log-out', relay: 'user-round-check', earth: 'earth', hourglass: 'hourglass', person: 'person-standing', cohesion: 'heart-handshake', integration: 'languages', immig_selection: 'badge-check', asile: 'shield-plus', urbanisme: 'hammer', exportations: 'ship', automobile: 'car', entreprises: 'rocket', startups: 'rocket', culture: 'drama', aide_developpement: 'hand-coins', dependance: 'accessibility', bourses: 'book-open', fraude: 'scan-search', classement: 'trophy', tourisme: 'tree-palm', tech: 'bot', aeronautique: 'plane-takeoff', medicaments: 'pill', pharma: 'pill', finance: 'chart-candlestick', climat: 'thermometer-sun', adaptation: 'umbrella', mobilite: 'footprints', dette: 'receipt-euro', apprentissage: 'book-open-check', defense: 'shield-half', gauge: 'gauge', societe: 'scale-3d', cannabis: 'cannabis', crise: 'siren', pouvoir_achat: 'shopping-basket', energie: 'plug-zap', competitivite: 'globe-2', industrie: 'factory', link: 'link-2', calendar: 'calendar-days', refonte: 'git-merge'
};
const out = {};
for (const [k, name] of Object.entries(MAP)) {
  const f = path.join(dir, name + '.svg');
  if (!fs.existsSync(f)) { console.error('manquant', name); process.exitCode = 1; continue; }
  const svg = fs.readFileSync(f, 'utf8');
  out[k] = svg.slice(svg.indexOf('>', svg.indexOf('<svg')) + 1, svg.lastIndexOf('</svg>')).replace(/\s+/g, ' ').trim();
}
const js = `/* Icônes Lucide (https://lucide.dev), licence ISC. Généré par tools/build-icons.js. */
(function (root) {
  const P = ${JSON.stringify(out, null, 0).replace(/","/g, '",\n    "')};
  function icon(name, cls) {
    const p = P[name] || P.info;
    return '<svg class="ico ' + (cls || '') + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + p + '</svg>';
  }
  root.MANDAT_ICON = icon;
})(typeof window !== 'undefined' ? window : globalThis);
`;
fs.writeFileSync(path.join(__dirname, '../js/icons.js'), js);
console.log(Object.keys(out).length, 'icônes');
