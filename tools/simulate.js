// Simulation sans interface : vérifie la stabilité et l'équilibrage du moteur.
const M = require('../js/engine.js');
const strategy = process.argv[2] || 'idle';
for (const party of ['rupture','progres','vert','centre','ordre','ligue']) {
  const s = M.createGame({ partyId: party, seed: 42, promises: ['chomage','hopital'] });
  M.acceptCoalition(s, 0);
  const p0 = s.poll;
  let fin0 = M.finances(s);
  for (let i = 0; i < 32 && !s.gameOver; i++) {
    if ((strategy === 'smart' || strategy === 'doctrine') && s.bills.length === 0) {
      const plan = strategy === 'doctrine' ? Object.entries(M.PARTY[party].doctrine) : [['recherche',0.8],['ecoles',0.7],['anticorruption',0.8],['logement_social',0.7],['hopital',0.7]];
      for (const [id,to] of plan) {
        if (strategy === 'doctrine' && s.pol[id] > to) { M.proposeBill(s, id, Math.max(to, s.pol[id]-0.2)); continue; }
        if (s.pol[id] < to) M.proposeBill(s, id, Math.min(to, s.pol[id]+0.2));
      }
    }
    M.endTurn(s);
    const settle = () => { if (s.budgetLaw) M.budgetVote(s, 'vote'); if (s.euCouncil) M.euDecide(s, 'pour', false); if (s.coalitionOffers) M.acceptCoalition(s, 0); while (s.debate) M.answerDebate(s, 0); if (s.oppBill) M.resolveOppBill(s, 'rejeter'); };
    settle();
    if (s.dilemma) { for (let k = 0; k < 3 && s.dilemma; k++) M.resolveDilemma(s, k); }
  }
  const f = M.finances(s);
  console.log(party.padEnd(7), 'poll0', (p0*100).toFixed(1), 'deficit0', fin0.balance.toFixed(0),
    '| turn', s.turn, 'poll', (s.poll*100).toFixed(1), 'debt%', (s.debt/s.gdp*100).toFixed(0), 'bal', f.balance.toFixed(0),
    'cap', s.capital.toFixed(0), 'note', M.data.RATINGS[s.macro.rating], 'infl', (s.macro.infl*100).toFixed(1), 'coh', M.coherence(s).toFixed(2), 'loy', s.loyalty.toFixed(2), 'over', JSON.stringify(s.gameOver), 'elections', JSON.stringify(s.elections), 'ach', Object.keys(s.achievements).join(','), 'rival', s.rival.infl.toFixed(2), 'deal', s.deal ? s.deal.satisfaction.toFixed(2) : '-');
  console.log('   ind', Object.entries(s.ind).map(([k,v])=>k.slice(0,5)+':'+v.toFixed(2)).join(' '));
  console.log('   sit', Object.keys(s.situations).join(','), 'groups', Object.entries(M.poll(s).byGroup).map(([k,v])=>k.slice(0,5)+':'+(v*100).toFixed(0)).join(' '));
}
