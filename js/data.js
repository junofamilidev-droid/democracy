/* Mandat — données du jeu (indicateurs, politiques, groupes, partis, événements). */
(function (root) {
  'use strict';

  // ---------------------------------------------------------------------------
  // Indicateurs nationaux (0 = catastrophique, 1 = excellent)
  // ---------------------------------------------------------------------------
  const INDICATORS = [
    { id: 'economie',      name: 'Croissance',        short: 'Croiss.',  start: 0.48, desc: "Dynamisme de l'activité économique. Fait grossir le PIB et donc les recettes." },
    { id: 'emploi',        name: 'Emploi',            short: 'Emploi',   start: 0.50, desc: "Accès à un travail stable. L'inverse du chômage." },
    { id: 'sante',         name: 'Santé publique',    short: 'Santé',    start: 0.52, desc: "État de santé de la population et qualité de l'accès aux soins." },
    { id: 'education',     name: 'Éducation',         short: 'Éduc.',    start: 0.50, stock: [0.06, 0.09], desc: "Niveau scolaire et qualification de la population. Agit lentement." },
    { id: 'securite',      name: 'Sécurité',          short: 'Sécu.',    start: 0.48, desc: "Faible criminalité et sentiment de sécurité." },
    { id: 'environnement', name: 'Environnement',     short: 'Envir.',   start: 0.40, stock: [0.07, 0.10], desc: "Qualité de l'air, émissions, biodiversité." },
    { id: 'egalite',       name: 'Égalité',           short: 'Égal.',    start: 0.45, desc: "Écart de revenus et de patrimoine. Plus c'est haut, plus la société est égalitaire." },
    { id: 'innovation',    name: 'Innovation',        short: 'Innov.',   start: 0.45, stock: [0.09, 0.12], desc: "Recherche, technologies, entreprises nouvelles." },
    { id: 'logement',      name: 'Logement',          short: 'Logem.',   start: 0.38, desc: "Accès à un logement abordable." },
    { id: 'libertes',      name: 'Libertés',          short: 'Libert.',  start: 0.60, desc: "Libertés publiques et vie privée." },
    { id: 'confiance',     name: 'Confiance',         short: 'Conf.',    start: 0.40, stock: [0.12, 0.18], desc: "Confiance des citoyens dans les institutions. Rapporte du capital politique." },
    { id: 'infrastructures', name: 'Infrastructures', short: 'Infra.',   start: 0.50, stock: [0.05, 0.08], desc: "État des routes, réseaux, ponts, réseaux d'eau et d'énergie. Se dégrade sans entretien, met des années à se reconstruire." },
    { id: 'cohesion',      name: 'Cohésion sociale',  short: 'Cohés.',   start: 0.50, desc: "Sentiment d'appartenance commune, intégration des nouveaux arrivants, apaisement entre groupes. Une cohésion faible nourrit l'insécurité et la défiance." },
    { id: 'natalite',      name: 'Natalité',          short: 'Natal.',   start: 0.42, desc: "Envie et possibilité d'avoir des enfants. Agit lentement sur la population active et le poids des retraites." },
    { id: 'pouvoir_achat', name: 'Pouvoir d’achat',   short: 'Achat',    start: 0.45, desc: "Ce qui reste aux ménages une fois payés les prix, les loyers, l'énergie et les impôts. L'inflation le ronge." },
    { id: 'energie',       name: 'Énergie abordable', short: 'Énergie',  start: 0.55, desc: "Prix et sécurité de l'approvisionnement. Dépend du mix électrique : sans nucléaire ni renouvelables, il faut importer du gaz." },
    { id: 'competitivite', name: 'Compétitivité',     short: 'Compét.',  start: 0.45, desc: "Capacité des entreprises à vendre face à la concurrence étrangère : coûts, qualifications, innovation, énergie." },
    { id: 'industrie',     name: 'Industrie',         short: 'Indus.',   start: 0.40, stock: [0.05, 0.08], desc: "Usines et emplois industriels. Disparaît vite, revient lentement. Fait vivre les villes moyennes." },
    { id: 'agriculture',   name: 'Agriculture',       short: 'Agri.',    start: 0.48, stock: [0.08, 0.10], desc: "Revenu des agriculteurs et souveraineté alimentaire." },
    { id: 'exportations',  name: 'Exportations',      short: 'Export.',  start: 0.47, desc: "Ce que le pays vend à l'étranger : avions, voitures, vins, services. Tire la croissance et l'industrie ; dépend de la compétitivité et des relations commerciales." },
    { id: 'automobile',    name: 'Automobile',        short: 'Auto',     start: 0.42, stock: [0.06, 0.09], desc: "Production et emplois de la filière automobile, en pleine bascule vers l'électrique. Une usine fermée ne rouvre pas." },
    { id: 'entreprises',   name: 'Création d’entreprises', short: 'Créat.', start: 0.48, desc: "Nombre et vitalité des entreprises qui naissent, dont les startups. Nourrit l'innovation et l'emploi de demain." },
    { id: 'tourisme',      name: 'Tourisme',          short: 'Tour.',    start: 0.55, desc: "Visiteurs étrangers et recettes touristiques. Sensible à la sécurité, aux paysages, aux transports, aux grèves et au climat." },
    { id: 'tech',          name: 'Numérique et IA',   short: 'Num.',     start: 0.45, stock: [0.08, 0.10], desc: "Réseaux, entreprises du numérique, diffusion de l'intelligence artificielle. Gains de productivité… et emplois bousculés." },
    { id: 'aeronautique',  name: 'Aéronautique et défense', short: 'Aéro.', start: 0.55, stock: [0.05, 0.08], desc: "Avions, satellites, armement : une industrie de pointe qui exporte, liée aux commandes de l'État et aux alliances." },
    { id: 'medicaments',   name: 'Médicaments',       short: 'Médic.',   start: 0.42, stock: [0.06, 0.09], desc: "Production nationale de médicaments et biotechnologies. Protège contre les pénuries et les pandémies." },
    { id: 'finance',       name: 'Solidité financière', short: 'Banques', start: 0.55, desc: "Santé des banques et du crédit. Trop fragile, une crise bancaire menace ; trop bridée, le crédit se raréfie." },
    { id: 'climat',        name: 'Résilience climatique', short: 'Climat', start: 0.38, stock: [0.05, 0.07], desc: "Capacité du pays à encaisser canicules, sécheresses, inondations et incendies : digues, forêts, gestion de l'eau, villes adaptées." },
    { id: 'mobilite',      name: 'Mobilité sociale',  short: 'Mobil.',   start: 0.42, stock: [0.05, 0.07], desc: "Chances pour un enfant de milieu modeste de s'élever. Se construit à l'école et dans la petite enfance ; se mesure sur une génération." }
  ];

  // Liens entre indicateurs : cible[to] += w * (valeur[from] - 0.5)
  const LINKS = [
    { from: 'economie',   to: 'emploi',     w: 0.55 },
    { from: 'innovation', to: 'economie',   w: 0.25 },
    { from: 'education',  to: 'economie',   w: 0.15 },
    { from: 'education',  to: 'innovation', w: 0.35 },
    { from: 'emploi',     to: 'securite',   w: 0.20 },
    { from: 'egalite',    to: 'securite',   w: 0.15 },
    { from: 'emploi',     to: 'egalite',    w: 0.20 },
    { from: 'environnement', to: 'sante',   w: 0.18 },
    { from: 'egalite',    to: 'sante',      w: 0.10 },
    { from: 'securite',   to: 'confiance',  w: 0.15 },
    { from: 'egalite',    to: 'confiance',  w: 0.10 },
    { from: 'emploi',     to: 'confiance',  w: 0.10 },
    { from: 'infrastructures', to: 'economie', w: 0.20 },
    { from: 'infrastructures', to: 'sante', w: 0.05 },
    { from: 'cohesion',   to: 'securite',   w: 0.15 },
    { from: 'cohesion',   to: 'confiance',  w: 0.12 },
    { from: 'egalite',    to: 'cohesion',   w: 0.15 },
    { from: 'emploi',     to: 'cohesion',   w: 0.10 },
    { from: 'education',  to: 'cohesion',   w: 0.08 },
    { from: 'logement',   to: 'natalite',   w: 0.20 },
    { from: 'emploi',     to: 'natalite',   w: 0.15 },
    { from: 'confiance',  to: 'natalite',   w: 0.08 },
    { from: 'energie',    to: 'pouvoir_achat', w: 0.15 },
    { from: 'energie',    to: 'industrie',  w: 0.20 },
    { from: 'energie',    to: 'competitivite', w: 0.15 },
    { from: 'competitivite', to: 'economie', w: 0.15 },
    { from: 'competitivite', to: 'emploi',  w: 0.08 },
    { from: 'competitivite', to: 'industrie', w: 0.20 },
    { from: 'innovation', to: 'competitivite', w: 0.15 },
    { from: 'education',  to: 'competitivite', w: 0.10 },
    { from: 'infrastructures', to: 'competitivite', w: 0.10 },
    { from: 'industrie',  to: 'emploi',     w: 0.10 },
    { from: 'industrie',  to: 'innovation', w: 0.08 },
    { from: 'industrie',  to: 'cohesion',   w: 0.06 },
    { from: 'emploi',     to: 'pouvoir_achat', w: 0.15 },
    { from: 'pouvoir_achat', to: 'confiance', w: 0.12 },
    { from: 'pouvoir_achat', to: 'natalite', w: 0.08 },
    { from: 'pouvoir_achat', to: 'economie', w: 0.08 },
    { from: 'agriculture', to: 'cohesion',  w: 0.05 },
    { from: 'agriculture', to: 'sante',     w: 0.03 },
    { from: 'confiance',  to: 'economie',   w: 0.08 },
    { from: 'economie',   to: 'pouvoir_achat', w: 0.10 },
    { from: 'emploi',     to: 'sante',      w: 0.04 },
    { from: 'logement',   to: 'cohesion',   w: 0.05 },
    { from: 'competitivite', to: 'exportations', w: 0.35 },
    { from: 'industrie',  to: 'exportations', w: 0.15 },
    { from: 'automobile', to: 'exportations', w: 0.12 },
    { from: 'agriculture', to: 'exportations', w: 0.06 },
    { from: 'exportations', to: 'economie', w: 0.10 },
    { from: 'exportations', to: 'industrie', w: 0.10 },
    { from: 'exportations', to: 'emploi',   w: 0.05 },
    { from: 'automobile', to: 'industrie',  w: 0.15 },
    { from: 'automobile', to: 'emploi',     w: 0.05 },
    { from: 'energie',    to: 'automobile', w: 0.10 },
    { from: 'innovation', to: 'automobile', w: 0.08 },
    { from: 'entreprises', to: 'innovation', w: 0.10 },
    { from: 'entreprises', to: 'emploi',    w: 0.08 },
    { from: 'entreprises', to: 'competitivite', w: 0.08 },
    { from: 'entreprises', to: 'economie',  w: 0.06 },
    { from: 'education',  to: 'entreprises', w: 0.08 },
    { from: 'confiance',  to: 'entreprises', w: 0.10 },
    { from: 'innovation', to: 'entreprises', w: 0.10 },
    { from: 'securite',   to: 'tourisme',   w: 0.20 },
    { from: 'environnement', to: 'tourisme', w: 0.15 },
    { from: 'infrastructures', to: 'tourisme', w: 0.10 },
    { from: 'tourisme',   to: 'economie',   w: 0.05 },
    { from: 'tourisme',   to: 'emploi',     w: 0.05 },
    { from: 'tourisme',   to: 'exportations', w: 0.08 },
    { from: 'agriculture', to: 'industrie', w: 0.04 },
    { from: 'tech', to: 'finance', w: 0.05 },
    { from: 'pouvoir_achat', to: 'tourisme', w: 0.06 },
    { from: 'education',  to: 'tech',       w: 0.15 },
    { from: 'innovation', to: 'tech',       w: 0.15 },
    { from: 'tech',       to: 'competitivite', w: 0.10 },
    { from: 'tech',       to: 'entreprises', w: 0.08 },
    { from: 'innovation', to: 'aeronautique', w: 0.15 },
    { from: 'industrie',  to: 'aeronautique', w: 0.10 },
    { from: 'aeronautique', to: 'exportations', w: 0.12 },
    { from: 'aeronautique', to: 'industrie', w: 0.06 },
    { from: 'innovation', to: 'medicaments', w: 0.10 },
    { from: 'industrie',  to: 'medicaments', w: 0.05 },
    { from: 'medicaments', to: 'sante',     w: 0.06 },
    { from: 'medicaments', to: 'exportations', w: 0.04 },
    { from: 'economie',   to: 'finance',    w: 0.10 },
    { from: 'confiance',  to: 'finance',    w: 0.05 },
    { from: 'finance',    to: 'entreprises', w: 0.10 },
    { from: 'finance',    to: 'economie',   w: 0.04 },
    { from: 'climat',     to: 'agriculture', w: 0.05 },
    { from: 'climat',     to: 'sante',      w: 0.03 },
    { from: 'climat',     to: 'tourisme',   w: 0.04 },
    { from: 'education',  to: 'mobilite',   w: 0.25 },
    { from: 'egalite',    to: 'mobilite',   w: 0.15 },
    { from: 'logement',   to: 'mobilite',   w: 0.08 },
    { from: 'mobilite',   to: 'cohesion',   w: 0.08 },
    { from: 'mobilite',   to: 'confiance',  w: 0.05 }
  ];

  // ---------------------------------------------------------------------------
  // Catégories et politiques
  //  level : 0..1 (0 = inexistant). revenue / cost : Md€ par an à level = 1.
  //  pc    : capital politique pour un changement de 100 %.
  //  lag   : vitesse à laquelle la mesure produit son plein effet (par trimestre).
  //  axis  : ce que représente une hausse (econ: -1 gauche / +1 droite,
  //          social: -1 progressiste / +1 conservateur, eco: +1 écologiste).
  //  fx    : effet sur les indicateurs à level = 1. grp : effet direct sur l'humeur des groupes.
  // ---------------------------------------------------------------------------
  const CATEGORIES = [
    { id: 'fiscalite',  name: 'Fiscalité' },
    { id: 'economie',   name: 'Économie & travail' },
    { id: 'social',     name: 'Protection sociale' },
    { id: 'services',   name: 'Santé & éducation' },
    { id: 'securite',   name: 'Sécurité & justice' },
    { id: 'ecologie',   name: 'Écologie & énergie' },
    { id: 'institutions', name: 'Institutions & État' }
  ];

  const POLICIES = [
    // Fiscalité
    { id: 'impot_revenu', cat: 'fiscalite', name: 'Impôt sur le revenu', start: 0.5, revenue: 300, pc: 14, lag: 0.6,
      axis: { econ: -1 }, desc: 'Impôt progressif sur les revenus des ménages.',
      fx: { egalite: 0.15, economie: -0.08 },
      grp: { classeMoyenne: -0.30, entrepreneurs: -0.20, progressistes: 0.12, conservateurs: -0.12, precaires: 0.05 } },
    { id: 'impot_societes', cat: 'fiscalite', name: 'Impôt sur les sociétés', start: 0.5, revenue: 120, pc: 10, lag: 0.5,
      axis: { econ: -1 }, desc: 'Taxe sur les bénéfices des entreprises.',
      fx: { economie: -0.07, innovation: -0.04, emploi: -0.025, egalite: 0.04 },
      grp: { entrepreneurs: -0.45, progressistes: 0.08, ouvriers: 0.05 } },
    { id: 'tva', cat: 'fiscalite', name: 'TVA', start: 0.6, revenue: 330, pc: 12, lag: 0.7,
      axis: { econ: 0.3 }, desc: 'Taxe sur la consommation. Rapporte beaucoup, pèse sur les petits revenus.',
      fx: { economie: -0.06, egalite: -0.10 },
      grp: { precaires: -0.28, classeMoyenne: -0.15, retraites: -0.10, ouvriers: -0.10 } },
    { id: 'taxe_carbone', cat: 'fiscalite', name: 'Taxe carbone', start: 0.2, revenue: 60, pc: 12, lag: 0.4,
      axis: { eco: 1, econ: -0.2 }, desc: 'Prix sur les émissions de CO₂ : carburants, chauffage, industrie.',
      fx: { environnement: 0.20, economie: -0.05, egalite: -0.03 },
      grp: { ecologistes: 0.40, ruraux: -0.45, ouvriers: -0.15, entrepreneurs: -0.10 } },
    { id: 'impot_fortune', cat: 'fiscalite', name: 'Impôt sur la fortune', start: 0.2, revenue: 25, pc: 10, lag: 0.5,
      axis: { econ: -1 }, desc: 'Taxe annuelle sur les grands patrimoines.',
      fx: { egalite: 0.08, economie: -0.04, innovation: -0.02 },
      grp: { entrepreneurs: -0.30, progressistes: 0.25, ouvriers: 0.10, conservateurs: -0.10, precaires: 0.05 } },

    { id: 'protectionnisme', cat: 'fiscalite', name: 'Droits de douane', start: 0.2, revenue: 15, pc: 10, lag: 0.5,
      axis: { econ: -0.2, social: 0.6 }, desc: 'Taxes sur les importations pour protéger la production nationale.',
      fx: { emploi: 0.03, economie: -0.06, innovation: -0.03, egalite: -0.01 },
      perverse: { from: 0.5, fx: { economie: -0.10, emploi: -0.04 }, text: 'Au-delà, vos partenaires répliquent : guerre commerciale et exportations en chute.' },
      grp: { ouvriers: 0.20, ruraux: 0.25, conservateurs: 0.15, entrepreneurs: -0.25, classeMoyenne: -0.05 } },

    // Économie & travail
    { id: 'salaire_minimum', cat: 'economie', name: 'Salaire minimum', start: 0.5, cost: 0, pc: 12, lag: 0.5,
      axis: { econ: -1 }, desc: 'Niveau du salaire plancher légal.',
      fx: { egalite: 0.12, emploi: -0.08, sante: 0.02 },
      perverse: { from: 0.7, fx: { emploi: -0.10, egalite: -0.03 }, text: 'Trop élevé, il pousse vers le travail au noir et ferme la porte aux moins qualifiés.' },
      grp: { ouvriers: 0.35, precaires: 0.25, jeunes: 0.10, entrepreneurs: -0.30 } },
    { id: 'droit_travail', cat: 'economie', name: 'Droit du travail', start: 0.6, cost: 0, pc: 12, lag: 0.4,
      axis: { econ: -1 }, desc: 'Encadrement des licenciements, des contrats et des horaires.',
      fx: { emploi: -0.06, egalite: 0.06, sante: 0.02 },
      grp: { ouvriers: 0.30, fonctionnaires: 0.05, entrepreneurs: -0.35 } },
    { id: 'temps_travail', cat: 'economie', name: 'Réduction du temps de travail', start: 0.0, cost: 10, pc: 14, lag: 0.3,
      axis: { econ: -1, social: -0.3 }, desc: 'Passage progressif à une semaine de travail plus courte.',
      fx: { emploi: 0.04, economie: -0.10, sante: 0.04, egalite: 0.03 },
      grp: { ouvriers: 0.25, fonctionnaires: 0.20, jeunes: 0.10, entrepreneurs: -0.40, conservateurs: -0.15 } },
    { id: 'aides_entreprises', cat: 'economie', name: 'Aides aux entreprises', start: 0.4, cost: 45, pc: 8, lag: 0.5,
      axis: { econ: 1 }, desc: 'Allègements de charges et subventions à l’investissement.',
      fx: { economie: 0.08, emploi: 0.06, innovation: 0.03 },
      grp: { entrepreneurs: 0.35, progressistes: -0.08 } },
    { id: 'recherche', cat: 'economie', name: 'Recherche publique', start: 0.4, cost: 30, pc: 6, lag: 0.15,
      axis: { econ: -0.2 }, desc: 'Laboratoires, crédits de recherche, transfert de technologie.',
      fx: { innovation: 0.25, economie: 0.04 },
      grp: { entrepreneurs: 0.08, jeunes: 0.10, progressistes: 0.05 } },
    { id: 'infrastructures', cat: 'economie', name: 'Grands travaux', start: 0.4, cost: 50, pc: 8, lag: 0.3,
      axis: { econ: -0.3 }, desc: 'Routes, réseaux, ponts, fibre : investissement public.',
      fx: { infrastructures: 0.30, emploi: 0.05, environnement: -0.03 },
      grp: { ruraux: 0.20, ouvriers: 0.15 } },
    { id: 'agriculture', cat: 'economie', name: 'Soutien agricole', start: 0.5, cost: 15, pc: 8, lag: 0.5,
      axis: { social: 0.3 }, desc: 'Aides directes aux exploitations agricoles.',
      fx: { environnement: -0.05, emploi: 0.01 },
      grp: { ruraux: 0.40, ecologistes: -0.10 } },

    { id: 'nationalisations', cat: 'economie', name: 'Entreprises publiques', start: 0.2, cost: 20, pc: 14, lag: 0.3,
      axis: { econ: -1 }, desc: 'Ce que l’État possède : industrie, énergie, rail, autoroutes, banque, poste. Privatiser rapporte une fois et prive de dividendes ; nationaliser coûte une fois et donne la main sur les prix.',
      fx: { emploi: 0.05, economie: -0.05, egalite: 0.05, innovation: -0.03 },
      grp: { ouvriers: 0.25, fonctionnaires: 0.15, progressistes: 0.10, entrepreneurs: -0.40, classeMoyenne: -0.05 } },
    { id: 'automobile', cat: 'economie', name: 'Filière automobile', start: 0.25, cost: 6, pc: 8, lag: 0.3,
      axis: { econ: -0.3, eco: -0.2 }, desc: 'Aides aux constructeurs et sous-traitants, bonus à l’achat, fin des moteurs thermiques, usines de batteries, droits de douane sur les voitures importées.',
      fx: { automobile: 0.15, industrie: 0.04, emploi: 0.02 },
      grp: { ouvriers: 0.10, entrepreneurs: 0.05, ecologistes: -0.05 } },
    { id: 'startups', cat: 'economie', name: 'Création d’entreprise et startups', start: 0.2, cost: 10, pc: 6, lag: 0.25,
      axis: { econ: 0.4 }, desc: 'Fonds publics de capital-risque, crédit d’impôt recherche, simplification, statut de micro-entrepreneur, visas pour les fondateurs étrangers.',
      fx: { entreprises: 0.15, innovation: 0.05 },
      grp: { entrepreneurs: 0.15, jeunes: 0.06 } },
    { id: 'tourisme', cat: 'economie', name: 'Tourisme', start: 0.3, cost: 3, pc: 5, lag: 0.4,
      axis: { econ: 0.2 }, desc: 'Promotion du pays à l’étranger, accueil, grands événements, taxe de séjour, régulation des sites saturés.',
      fx: { tourisme: 0.15, emploi: 0.01 }, grp: { entrepreneurs: 0.05, ruraux: 0.03 } },
    { id: 'tech', cat: 'economie', name: 'Numérique et IA', start: 0.2, cost: 10, pc: 7, lag: 0.25,
      axis: { econ: 0.2 }, desc: 'Fibre, cloud, intelligence artificielle, taxe sur les géants du numérique, reconversion des métiers bousculés.',
      fx: { tech: 0.15, innovation: 0.04, competitivite: 0.02 }, grp: { jeunes: 0.06, entrepreneurs: 0.06 } },
    { id: 'apprentissage', cat: 'economie', name: 'Apprentissage et emploi', start: 0.5, cost: 12, pc: 7, lag: 0.3,
      axis: { econ: 0.1 }, desc: 'Aides à l’apprentissage, métiers en tension, emploi des seniors, télétravail, travail détaché.',
      fx: { emploi: 0.05, education: 0.03, entreprises: 0.02, mobilite: 0.04 }, grp: { jeunes: 0.10, entrepreneurs: 0.05 } },

    // Protection sociale
    { id: 'chomage', cat: 'social', name: 'Allocations chômage', start: 0.5, cost: 45, pc: 10, lag: 0.6,
      axis: { econ: -1 }, desc: 'Montant et durée de l’indemnisation des chômeurs.',
      fx: { egalite: 0.10, emploi: -0.04, securite: 0.03 },
      perverse: { from: 0.75, fx: { emploi: -0.06 }, text: 'Des allocations très longues retardent le retour à l’emploi.' },
      grp: { precaires: 0.40, ouvriers: 0.15, classeMoyenne: -0.05, conservateurs: -0.10 } },
    { id: 'pensions', cat: 'social', name: 'Retraites', start: 0.6, cost: 330, pc: 16, lag: 0.7,
      axis: { econ: -0.5 }, desc: 'Le système de retraite : montant des pensions, âge de départ, durée et taux de cotisation, revalorisation, et même son architecture.',
      fx: { egalite: 0.04, economie: -0.03, sante: 0.02 },
      grp: { retraites: 0.60, jeunes: -0.10 } },
    { id: 'revenu_base', cat: 'social', name: 'Revenu de base', start: 0.0, cost: 250, pc: 16, lag: 0.4,
      axis: { econ: -1, social: -0.5 }, desc: 'Versement mensuel inconditionnel à chaque adulte.',
      fx: { egalite: 0.25, emploi: -0.06, sante: 0.04, securite: 0.04 },
      perverse: { from: 0.6, fx: { emploi: -0.08, economie: -0.04 }, text: 'Trop généreux, il dissuade une partie des actifs de travailler.' },
      grp: { precaires: 0.50, jeunes: 0.30, progressistes: 0.25, conservateurs: -0.35, classeMoyenne: -0.10, entrepreneurs: -0.15 } },
    { id: 'logement_social', cat: 'social', name: 'Logement social', start: 0.4, cost: 25, pc: 8, lag: 0.15,
      axis: { econ: -0.6 }, desc: 'Construction et rénovation de logements à loyer modéré.',
      fx: { logement: 0.22, egalite: 0.06, emploi: 0.02 },
      grp: { precaires: 0.30, jeunes: 0.20, conservateurs: -0.05 } },
    { id: 'loyers', cat: 'social', name: 'Encadrement des loyers', start: 0.2, cost: 0, pc: 10, lag: 0.5,
      axis: { econ: -0.8 }, desc: 'Plafonnement des loyers dans les zones tendues.',
      fx: { logement: 0.10, economie: -0.03 },
      perverse: { from: 0.5, fx: { logement: -0.25 }, text: 'Trop strict, il décourage les propriétaires : l’offre de logements se raréfie.' },
      grp: { jeunes: 0.25, precaires: 0.10, classeMoyenne: 0.05, entrepreneurs: -0.15, conservateurs: -0.15 } },

    { id: 'urbanisme', cat: 'social', name: 'Urbanisme et construction', start: 0.3, cost: 0, pc: 10, lag: 0.25,
      axis: { econ: 0.4, eco: -0.4 }, desc: 'Permis de construire, terrains constructibles, densification : ce qui permet de construire… ou l’empêche. Agit sur le marché immobilier.',
      fx: { environnement: -0.06, agriculture: -0.03 },
      grp: { jeunes: 0.10, entrepreneurs: 0.10, ruraux: -0.08, conservateurs: -0.05, ecologistes: -0.12 } },
    { id: 'integration', cat: 'social', name: 'Intégration des nouveaux arrivants', start: 0.3, cost: 8, pc: 8, lag: 0.25,
      axis: { social: -0.4, econ: -0.2 }, desc: 'Cours de langue, accompagnement vers l’emploi, mixité dans le logement. Accélère l’intégration des immigrés.',
      fx: { cohesion: 0.10, emploi: 0.02 },
      grp: { progressistes: 0.15, conservateurs: -0.05, entrepreneurs: 0.03 } },
    { id: 'allocations_familiales', cat: 'social', name: 'Allocations familiales', start: 0.4, cost: 35, pc: 8, lag: 0.3,
      axis: { econ: -0.4, social: 0.3 }, desc: 'Aides versées aux familles selon le nombre d’enfants.',
      fx: { natalite: 0.32, egalite: 0.05 },
      grp: { familles: 0.40, precaires: 0.10, conservateurs: 0.08, entrepreneurs: -0.05 } },
    { id: 'creches', cat: 'social', name: 'Crèches et garde d’enfants', start: 0.3, cost: 15, pc: 6, lag: 0.2,
      axis: { econ: -0.4, social: -0.3 }, desc: 'Places en crèche, assistantes maternelles, garde périscolaire.',
      fx: { natalite: 0.22, emploi: 0.04, egalite: 0.03 },
      grp: { familles: 0.30, jeunes: 0.10, classeMoyenne: 0.08 } },
    { id: 'dependance', cat: 'social', name: 'Grand âge et dépendance', start: 0.35, cost: 40, pc: 7, lag: 0.3,
      axis: { econ: -0.4 }, desc: 'Maisons de retraite, aides à domicile, soutien aux aidants : la société qui vieillit a besoin de bras.',
      fx: { sante: 0.04, emploi: 0.03, egalite: 0.02, cohesion: 0.02 }, grp: { retraites: 0.20, familles: 0.06, fonctionnaires: 0.04, entrepreneurs: -0.03 } },
    { id: 'bourses', cat: 'social', name: 'Bourses et aides aux jeunes', start: 0.3, cost: 12, pc: 5, lag: 0.3,
      axis: { econ: -0.5 }, desc: 'Bourses étudiantes, logement étudiant, aide à l’insertion des 18-25 ans.',
      fx: { mobilite: 0.08, education: 0.03, pouvoir_achat: 0.01 }, grp: { jeunes: 0.18, precaires: 0.05, familles: 0.04 } },
    { id: 'conge_parental', cat: 'social', name: 'Congé parental', start: 0.3, cost: 8, pc: 8, lag: 0.4,
      axis: { econ: -0.5, social: -0.2 }, desc: 'Durée et indemnisation du congé à la naissance, pour les deux parents.',
      fx: { natalite: 0.18, sante: 0.02, economie: -0.02 },
      grp: { familles: 0.30, jeunes: 0.10, progressistes: 0.08, entrepreneurs: -0.15 } },

    // Santé & éducation
    { id: 'hopital', cat: 'services', name: 'Hôpital public', start: 0.5, cost: 120, pc: 8, lag: 0.3,
      axis: { econ: -0.5 }, desc: 'Lits, soignants, équipements des hôpitaux publics.',
      fx: { sante: 0.25, emploi: 0.02 },
      grp: { retraites: 0.25, fonctionnaires: 0.20, precaires: 0.10, ruraux: 0.10 } },
    { id: 'pharma', cat: 'services', name: 'Médicaments et biotech', start: 0.3, cost: 8, pc: 6, lag: 0.15,
      axis: { econ: -0.2 }, desc: 'Relocaliser la production de médicaments, réguler leur prix, constituer des stocks, financer la biotech et les essais cliniques.',
      fx: { medicaments: 0.20, sante: 0.02, industrie: 0.02 }, grp: { retraites: 0.05, ouvriers: 0.03 } },
    { id: 'prevention', cat: 'services', name: 'Prévention & santé mentale', start: 0.2, cost: 10, pc: 6, lag: 0.2,
      axis: { social: -0.3 }, desc: 'Dépistage, sport, addictions, psychologues.',
      fx: { sante: 0.08, securite: 0.02 },
      grp: { jeunes: 0.10, progressistes: 0.05 } },
    { id: 'ecoles', cat: 'services', name: 'Écoles', start: 0.5, cost: 80, pc: 8, lag: 0.12,
      axis: { econ: -0.4 }, desc: 'Enseignants, classes, rémunérations dans le primaire et le secondaire.',
      fx: { education: 0.25, egalite: 0.05, cohesion: 0.04 },
      grp: { fonctionnaires: 0.25, jeunes: 0.15, classeMoyenne: 0.10, familles: 0.15 } },
    { id: 'universites', cat: 'services', name: 'Universités', start: 0.4, cost: 30, pc: 6, lag: 0.12,
      axis: { econ: -0.3 }, desc: 'Moyens de l’enseignement supérieur et bourses.',
      fx: { education: 0.12, innovation: 0.10 },
      grp: { jeunes: 0.30, progressistes: 0.05 } },

    // Sécurité & justice
    { id: 'culture', cat: 'services', name: 'Culture et patrimoine', start: 0.4, cost: 10, pc: 4, lag: 0.3,
      axis: { econ: -0.3, social: -0.1 }, desc: 'Musées, spectacle vivant, cinéma, monuments, sport amateur : ce qui rassemble et attire.',
      fx: { cohesion: 0.04, tourisme: 0.06, confiance: 0.02, education: 0.01 }, grp: { progressistes: 0.08, jeunes: 0.04, ruraux: 0.02 } },
    { id: 'police', cat: 'securite', name: 'Effectifs de police', start: 0.5, cost: 25, pc: 8, lag: 0.4,
      axis: { social: 1 }, desc: 'Nombre et équipement des forces de l’ordre.',
      fx: { securite: 0.20, libertes: -0.06 },
      perverse: { from: 0.8, fx: { libertes: -0.08, cohesion: -0.06 }, text: 'Une présence policière massive tend les quartiers et multiplie les bavures.' },
      grp: { conservateurs: 0.35, retraites: 0.15, progressistes: -0.10, jeunes: -0.10 } },
    { id: 'surveillance', cat: 'securite', name: 'Surveillance & renseignement', start: 0.3, cost: 8, pc: 10, lag: 0.5,
      axis: { social: 1 }, desc: 'Caméras, écoutes, fichiers, reconnaissance faciale.',
      fx: { securite: 0.10, libertes: -0.20, confiance: -0.03 },
      perverse: { from: 0.6, fx: { confiance: -0.12, cohesion: -0.05 }, text: 'Une surveillance omniprésente installe la défiance envers l’État.' },
      grp: { conservateurs: 0.20, retraites: 0.05, progressistes: -0.30, jeunes: -0.15 } },
    { id: 'justice', cat: 'securite', name: 'Moyens de la justice', start: 0.4, cost: 10, pc: 6, lag: 0.3,
      axis: { social: -0.1 }, desc: 'Magistrats, greffiers, délais de jugement.',
      fx: { securite: 0.08, confiance: 0.08, libertes: 0.03 },
      grp: { fonctionnaires: 0.05 } },
    { id: 'reinsertion', cat: 'securite', name: 'Peines alternatives', start: 0.3, cost: 5, pc: 10, lag: 0.15,
      axis: { social: -1 }, desc: 'Travaux d’intérêt général, réinsertion, accompagnement des sortants.',
      fx: { securite: 0.06, libertes: 0.04 },
      grp: { progressistes: 0.20, conservateurs: -0.25 } },

    { id: 'immigration', cat: 'securite', name: 'Contrôle de l’immigration', start: 0.5, cost: 6, pc: 12, lag: 0.4,
      axis: { social: 1 }, desc: 'Visas, régularisations, contrôles aux frontières. Plus c’est haut, plus c’est restrictif. Agit surtout sur les arrivées, donc sur la démographie, la main-d’œuvre et la cohésion.',
      fx: { economie: -0.04, libertes: -0.05 },
      perverse: { from: 0.8, fx: { economie: -0.05, libertes: -0.05 }, text: 'Frontières quasi fermées : pénuries de main-d’œuvre et contrôles intrusifs.' },
      grp: { conservateurs: 0.35, ruraux: 0.15, retraites: 0.10, progressistes: -0.35, jeunes: -0.10, entrepreneurs: -0.10 } },
    { id: 'immig_selection', cat: 'securite', name: 'Immigration choisie', start: 0.3, cost: 4, pc: 10, lag: 0.4,
      axis: { econ: 0.4, social: 0.3 }, desc: 'Visas « talents », quotas par métier en tension, critères de diplôme et de langue. Change le profil des arrivants plutôt que leur nombre.',
      fx: { innovation: 0.03 },
      grp: { entrepreneurs: 0.20, conservateurs: 0.08, progressistes: -0.10, ouvriers: 0.05 } },
    { id: 'asile', cat: 'securite', name: 'Droit d’asile', start: 0.5, cost: 6, pc: 10, lag: 0.5,
      axis: { social: -0.8, econ: -0.2 }, desc: 'Accueil des personnes qui fuient guerres et persécutions : délais d’examen, hébergement, taux d’acceptation.',
      fx: { libertes: 0.04 },
      grp: { progressistes: 0.25, conservateurs: -0.20, ruraux: -0.05 } },
    { id: 'severite_penale', cat: 'securite', name: 'Sévérité pénale', start: 0.5, cost: 6, pc: 10, lag: 0.4,
      axis: { social: 1 }, desc: 'Peines planchers, détention provisoire, durée des peines.',
      fx: { securite: 0.08, libertes: -0.08 },
      perverse: { from: 0.75, fx: { securite: -0.06 }, text: 'Prisons surpeuplées : elles deviennent des écoles du crime.' },
      grp: { conservateurs: 0.30, retraites: 0.10, progressistes: -0.25, jeunes: -0.05 } },

    // Écologie & énergie
    { id: 'defense', cat: 'securite', name: 'Défense', start: 0.4, cost: 130, pc: 10, lag: 0.2,
      axis: { social: 0.5, econ: 0.1 }, desc: 'Armées, équipements, programme spatial, exportations d’armes, service national, opérations extérieures.',
      fx: { securite: 0.06, aeronautique: 0.20, industrie: 0.04, innovation: 0.03 }, grp: { conservateurs: 0.25, retraites: 0.06, progressistes: -0.10, ouvriers: 0.05 } },
    { id: 'renouvelables', cat: 'ecologie', name: 'Énergies renouvelables', start: 0.3, cost: 25, pc: 8, lag: 0.2,
      axis: { eco: 1 }, desc: 'Éolien, solaire, réseaux de chaleur.',
      fx: { environnement: 0.20, innovation: 0.05, emploi: 0.02 },
      grp: { ecologistes: 0.40, ruraux: -0.05 } },
    { id: 'nucleaire', cat: 'ecologie', name: 'Nucléaire', start: 0.7, cost: 15, pc: 12, lag: 0.2,
      axis: { eco: -0.6, social: 0.2 }, desc: 'Entretien et construction de réacteurs.',
      fx: { environnement: 0.08, economie: 0.04 },
      grp: { ecologistes: -0.35, conservateurs: 0.10 } },
    { id: 'transports', cat: 'ecologie', name: 'Transports publics', start: 0.5, cost: 30, pc: 6, lag: 0.25,
      axis: { eco: 0.6, econ: -0.3 }, desc: 'Trains, tramways, bus, tarifs réduits.',
      fx: { environnement: 0.10, egalite: 0.04, economie: 0.02 },
      grp: { jeunes: 0.15, ecologistes: 0.15, precaires: 0.10 } },
    { id: 'normes_env', cat: 'ecologie', name: 'Normes environnementales', start: 0.4, cost: 0, pc: 10, lag: 0.4,
      axis: { eco: 1, econ: -0.3 }, desc: 'Obligations imposées à l’industrie et à l’agriculture.',
      fx: { environnement: 0.15, economie: -0.06, sante: 0.03 },
      grp: { ecologistes: 0.30, entrepreneurs: -0.25, ruraux: -0.15, ouvriers: -0.05 } },

    // Institutions & État
    { id: 'adaptation', cat: 'ecologie', name: 'Adaptation au climat', start: 0.2, cost: 10, pc: 5, lag: 0.15,
      axis: { eco: 0.4 }, desc: 'Se préparer à un climat qui change : digues, forêts, gestion de l’eau, villes plus fraîches, alertes.',
      fx: { climat: 0.25, infrastructures: 0.02 }, grp: { ruraux: 0.05, retraites: 0.02, ecologistes: 0.04 } },
    { id: 'anticorruption', cat: 'institutions', name: 'Transparence & anticorruption', start: 0.3, cost: 3, pc: 8, lag: 0.3,
      axis: { social: -0.2 }, desc: 'Autorité indépendante, déclarations de patrimoine, lobbying encadré.',
      fx: { confiance: 0.12 },
      grp: { progressistes: 0.10, classeMoyenne: 0.05 } },
    { id: 'fraude', cat: 'institutions', name: 'Lutte contre la fraude', start: 0.3, cost: 3, pc: 6, lag: 0.25,
      axis: { econ: -0.4 }, desc: 'Contrôleurs du fisc et des prestations, croisement des données, coopération internationale : chaque euro investi en rapporte plusieurs.',
      fx: { confiance: 0.04, egalite: 0.03, libertes: -0.01 }, grp: { progressistes: 0.06, ouvriers: 0.04, entrepreneurs: -0.08, conservateurs: 0.02 } },
    { id: 'aide_developpement', cat: 'institutions', name: 'Aide au développement', start: 0.3, cost: 25, pc: 5, lag: 0.15,
      axis: { econ: -0.3, social: -0.4 }, desc: 'Écoles, santé, agriculture dans les pays pauvres : des alliés, un rayonnement, et sur le long terme moins de départs forcés.',
      fx: { confiance: 0.01 }, grp: { progressistes: 0.08, conservateurs: -0.06, ruraux: -0.02 } },
    { id: 'participation', cat: 'institutions', name: 'Démocratie participative', start: 0.1, cost: 2, pc: 8, lag: 0.3,
      axis: { social: -0.5 }, desc: 'Conventions tirées au sort, budgets participatifs. Le référendum d’initiative citoyenne et la proportionnelle se règlent dans le dossier Constitution.',
      fx: { confiance: 0.12, libertes: 0.05, cohesion: 0.04 },
      grp: { jeunes: 0.15, ecologistes: 0.10, conservateurs: -0.05 } },
    { id: 'fonction_publique', cat: 'institutions', name: 'Fonction publique et État', start: 0.6, cost: 150, pc: 12, lag: 0.5,
      axis: { econ: -0.8 }, desc: 'Effectifs et salaires des agents de l’État.',
      fx: { sante: 0.04, education: 0.04, confiance: 0.03, economie: -0.02, emploi: 0.14 },
      grp: { fonctionnaires: 0.55, entrepreneurs: -0.15, conservateurs: -0.10 } },
    { id: 'finance', cat: 'institutions', name: 'Banques et finance', start: 0.375, cost: 0, pc: 8, lag: 0.3,
      axis: { econ: -0.6 }, desc: 'Fonds propres exigés des banques, taxe sur les transactions, épargne réglementée, séparation des activités.',
      fx: { finance: 0.25, economie: -0.04, entreprises: -0.03 }, grp: { entrepreneurs: -0.08, progressistes: 0.05 } },
    { id: 'dette', cat: 'institutions', name: 'Gestion de la dette', start: 0.46, cost: 0, pc: 4, lag: 0.15,
      axis: {}, desc: 'Durée des emprunts, dette indexée sur l’inflation, règle d’or budgétaire. Des choix techniques qui pèsent lourd quand les taux bougent.',
      fx: {}, grp: {} },
    { id: 'numerique', cat: 'institutions', name: 'État numérique', start: 0.3, cost: 6, pc: 6, lag: 0.3,
      axis: { econ: 0.2 }, desc: 'Démarches en ligne, données ouvertes, cybersécurité.',
      fx: { innovation: 0.06, confiance: 0.04, economie: 0.02, libertes: -0.02 },
      grp: { jeunes: 0.05, entrepreneurs: 0.05, retraites: -0.05 } }
  ];

  // ---------------------------------------------------------------------------
  // Groupes d’électeurs. Un électeur appartient à plusieurs groupes.
  //  w    : sensibilité aux indicateurs. mood : humeur de départ (-1..1).
  //  ideo : position idéologique (sert aux affinités partisanes).
  // ---------------------------------------------------------------------------
  const GROUPS = [
    { id: 'ouvriers', name: 'Ouvriers & employés', mood: 0.00, w: { automobile: 0.1, pouvoir_achat: 0.3, industrie: 0.2, emploi: 0.5, egalite: 0.3, economie: 0.2 }, ideo: { econ: -0.6, social: 0.1, eco: 0 } },
    { id: 'classeMoyenne', name: 'Classes moyennes', mood: 0.05, w: { pouvoir_achat: 0.2, economie: 0.3, logement: 0.25, education: 0.2, securite: 0.15, sante: 0.15 }, ideo: { econ: 0.1, social: 0, eco: 0.1 } },
    { id: 'entrepreneurs', name: 'Entrepreneurs', mood: 0.00, w: { tech: 0.08, finance: 0.08, entreprises: 0.2, exportations: 0.1, competitivite: 0.25, energie: 0.1, economie: 0.55, innovation: 0.25, emploi: 0.1, infrastructures: 0.1 }, ideo: { econ: 0.9, social: 0.1, eco: -0.2 } },
    { id: 'retraites', name: 'Retraités', mood: 0.10, w: { pouvoir_achat: 0.35, sante: 0.5, securite: 0.3, cohesion: 0.15 }, ideo: { econ: 0.1, social: 0.4, eco: 0 } },
    { id: 'jeunes', name: 'Jeunes', mood: -0.10, w: { tech: 0.08, mobilite: 0.08, climat: 0.08, entreprises: 0.05, pouvoir_achat: 0.1, logement: 0.35, emploi: 0.3, education: 0.25, environnement: 0.25, libertes: 0.2 }, ideo: { econ: -0.3, social: -0.6, eco: 0.5 } },
    { id: 'ecologistes', name: 'Écologistes', mood: -0.15, w: { climat: 0.3, environnement: 0.9 }, ideo: { econ: -0.3, social: -0.4, eco: 1 } },
    { id: 'conservateurs', name: 'Conservateurs', mood: 0.00, w: { aeronautique: 0.05, securite: 0.45, economie: 0.15, cohesion: 0.35 }, ideo: { econ: 0.5, social: 0.9, eco: -0.3 } },
    { id: 'progressistes', name: 'Progressistes', mood: 0.00, w: { mobilite: 0.1, egalite: 0.4, libertes: 0.35, environnement: 0.15, cohesion: 0.1 }, ideo: { econ: -0.6, social: -0.9, eco: 0.4 } },
    { id: 'fonctionnaires', name: 'Agents publics', mood: 0.05, w: { confiance: 0.2, education: 0.2, sante: 0.2 }, ideo: { econ: -0.5, social: -0.2, eco: 0.2 } },
    { id: 'ruraux', name: 'Ruraux', mood: -0.05, w: { climat: 0.1, agriculture: 0.3, industrie: 0.1, energie: 0.1, economie: 0.15, sante: 0.25, emploi: 0.2, cohesion: 0.15, infrastructures: 0.2 }, ideo: { econ: 0.2, social: 0.5, eco: -0.3 } },
    { id: 'familles', name: 'Familles', mood: 0.00, w: { mobilite: 0.1, pouvoir_achat: 0.2, natalite: 0.25, logement: 0.3, education: 0.3, sante: 0.2, securite: 0.1 }, ideo: { econ: -0.1, social: 0.3, eco: 0.1 } },
    { id: 'precaires', name: 'Précaires', mood: -0.15, w: { mobilite: 0.12, pouvoir_achat: 0.35, egalite: 0.45, emploi: 0.35, logement: 0.35 }, ideo: { econ: -0.9, social: 0, eco: 0 } }
  ];

  // ---------------------------------------------------------------------------
  // Partis (le joueur en dirige un ; les autres siègent au Parlement)
  // ---------------------------------------------------------------------------
  // pos : place sur l'échiquier (-3 extrême gauche … +3 extrême droite)
  // doctrine : mesures-marqueurs et niveau attendu par la base du parti
  // traits : atouts et handicaps propres à la ligne politique
  const PARTIES = [
    { id: 'rupture', name: 'La Rupture', short: 'Rupture', pos: -3, spectrum: 'Extrême gauche', color: '#A3203A',
      ideo: { econ: -1, social: -0.7, eco: 0.5 },
      pitch: 'Gauche radicale. Rompre avec le système économique, redistribuer massivement.',
      doctrine: { impot_fortune: 0.9, nationalisations: 0.8, revenu_base: 0.4, salaire_minimum: 0.85, temps_travail: 0.7, aides_entreprises: 0.1, droit_travail: 0.9 },
      traits: [
        { id: 'base', label: 'Base militante très mobilisée', good: true, text: 'La cohérence compte double pour la mobilisation de vos électeurs.' },
        { id: 'unions', label: 'Syndicats alliés', good: true, text: 'Les grèves éclatent beaucoup plus difficilement.' },
        { id: 'markets', label: 'Défiance des marchés', good: false, text: 'Taux d’emprunt +0,8 pt. Taxer le capital provoque des fuites de capitaux.' },
        { id: 'isolated', label: 'Majorité fragile', good: false, text: 'Peu d’alliés possibles : votre coalition est plus étroite.' }
      ] },
    { id: 'progres', name: 'Alliance du Progrès', short: 'Progrès', pos: -2, spectrum: 'Gauche', color: '#D94A64',
      ideo: { econ: -0.6, social: -0.6, eco: 0.3 },
      pitch: 'Gauche sociale-démocrate. Services publics, protection sociale, réformes graduelles.',
      doctrine: { hopital: 0.75, ecoles: 0.75, logement_social: 0.7, chomage: 0.65, impot_revenu: 0.6, salaire_minimum: 0.65 },
      traits: [
        { id: 'unions', label: 'Dialogue avec les syndicats', good: true, text: 'Les grèves éclatent plus difficilement.' },
        { id: 'services', label: 'Culture du service public', good: true, text: 'Lois de santé, d’éducation et de solidarité 25 % moins chères.' },
        { id: 'spender', label: 'Réputation dépensière', good: false, text: 'Entrepreneurs et retraités jugent la dette plus sévèrement.' }
      ] },
    { id: 'vert', name: 'Pôle Vivant', short: 'Vivant', pos: -1, spectrum: 'Écologie', color: '#2FA36B',
      ideo: { econ: -0.3, social: -0.4, eco: 1.0 },
      pitch: 'Écologie politique. Transition rapide, sobriété, démocratie participative.',
      doctrine: { taxe_carbone: 0.7, renouvelables: 0.85, nucleaire: 0.2, normes_env: 0.8, transports: 0.8, participation: 0.6 },
      traits: [
        { id: 'green', label: 'Expertise écologique', good: true, text: 'Lois d’écologie et d’énergie 40 % moins chères.' },
        { id: 'citizen', label: 'Démocratie participative', good: true, text: 'Les mesures de participation rapportent plus de confiance.' },
        { id: 'rural', label: 'Méfiance des campagnes', good: false, text: 'Les ruraux réagissent plus mal aux taxes écologiques.' }
      ] },
    { id: 'centre', name: 'Mouvement Commun', short: 'Commun', pos: 0, spectrum: 'Centre', color: '#E5A53A',
      ideo: { econ: 0.15, social: -0.15, eco: 0.2 },
      pitch: 'Centre pragmatique. Compromis, réformes ciblées, gestion rigoureuse.',
      doctrine: { aides_entreprises: 0.55, numerique: 0.7, recherche: 0.65, anticorruption: 0.6 },
      traits: [
        { id: 'broker', label: 'Faiseur de compromis', good: true, text: 'Négocier coûte 2 de capital au lieu de 4 et rapporte plus de voix.' },
        { id: 'wide', label: 'Électorat large', good: true, text: 'Votre position compte plus que votre étiquette chez les électeurs.' },
        { id: 'soft', label: 'Base peu fidèle', good: false, text: 'Votre parti se démobilise vite quand la popularité baisse.' }
      ] },
    { id: 'ordre', name: 'Union Républicaine', short: 'Union', pos: 2, spectrum: 'Droite', color: '#3B6FD8',
      ideo: { econ: 0.6, social: 0.5, eco: -0.2 },
      pitch: 'Droite libérale et conservatrice. Baisse des impôts, ordre, liberté d’entreprendre.',
      doctrine: { impot_societes: 0.3, impot_fortune: 0, aides_entreprises: 0.65, police: 0.7, fonction_publique: 0.45, severite_penale: 0.65 },
      traits: [
        { id: 'business', label: 'Confiance des milieux d’affaires', good: true, text: 'Taux d’emprunt −0,4 pt. Lois économiques et fiscales 25 % moins chères.' },
        { id: 'order', label: 'Crédibilité sur la sécurité', good: true, text: 'Lois de sécurité et de justice 25 % moins chères.' },
        { id: 'unions_hostile', label: 'Syndicats hostiles', good: false, text: 'Les grèves éclatent plus facilement.' }
      ] },
    { id: 'ligue', name: 'Ligue Souveraine', short: 'Ligue', pos: 3, spectrum: 'Extrême droite', color: '#5A3E9E',
      ideo: { econ: 0.1, social: 1, eco: -0.4 },
      pitch: 'Droite nationale. Souveraineté, contrôle des frontières, autorité de l’État.',
      doctrine: { immigration: 0.9, police: 0.85, severite_penale: 0.9, protectionnisme: 0.7, surveillance: 0.7, reinsertion: 0.1 },
      traits: [
        { id: 'base', label: 'Base militante très mobilisée', good: true, text: 'La cohérence compte double pour la mobilisation de vos électeurs.' },
        { id: 'order', label: 'Crédibilité sur la sécurité', good: true, text: 'Lois de sécurité et de justice 25 % moins chères.' },
        { id: 'courts', label: 'Contre-pouvoirs vigilants', good: false, text: 'Une loi qui restreint les libertés a 35 % de risque d’être censurée par la Cour.' },
        { id: 'isolated', label: 'Isolement diplomatique', good: false, text: 'Croissance −2 pts. Coalition plus étroite.' }
      ] }
  ];

  // ---------------------------------------------------------------------------
  // Promesses de campagne
  // ---------------------------------------------------------------------------
  // promesses chiffrées : un chiffre réel à atteindre, fixé par rapport à son niveau au début du mandat
  const PROMISES = [
    { id: 'chomage', name: 'Faire reculer le chômage', goal: 'Chômage en baisse de 1,5 point', fig: 'chomage', delta: -1.5, groups: ['ouvriers', 'precaires', 'jeunes'] },
    { id: 'dette', name: 'Assainir les comptes', goal: 'Dette en baisse de 4 points de PIB', fig: 'dette', delta: -4, groups: ['entrepreneurs', 'retraites', 'conservateurs'] },
    { id: 'climat', name: 'Réussir la transition écologique', goal: 'Émissions de CO₂ en baisse de 15 %', fig: 'climat_emissions', ratio: 0.85, groups: ['ecologistes', 'jeunes'] },
    { id: 'securite', name: 'Rétablir la sécurité', goal: 'Cambriolages en baisse de 15 %', fig: 'securite_cambriolages', ratio: 0.85, groups: ['conservateurs', 'retraites', 'ruraux'] },
    { id: 'impots', name: 'Aucune hausse d’impôts', goal: 'Aucun impôt au-dessus de son niveau initial', groups: ['classeMoyenne', 'entrepreneurs'],
      check: s => ['impot_revenu', 'impot_societes', 'tva', 'taxe_carbone', 'impot_fortune'].every(id => s.pol[id] <= s.polStart[id] + 1e-9),
      progress: s => ['impot_revenu', 'impot_societes', 'tva', 'taxe_carbone', 'impot_fortune'].every(id => s.pol[id] <= s.polStart[id] + 1e-9) ? 1 : 0 },
    { id: 'hopital', name: 'Sauver l’hôpital', goal: 'Huit jours de moins pour voir un médecin', fig: 'sante_rdv', delta: -8, groups: ['retraites', 'fonctionnaires', 'ruraux'] },
    { id: 'logement', name: 'Un toit pour chacun', goal: 'Logement : 2 points de revenu en moins', fig: 'effort_logement', delta: -2, groups: ['jeunes', 'precaires', 'classeMoyenne'] },
    { id: 'natalite', name: 'Relancer la natalité', goal: '0,12 enfant de plus par femme', fig: 'fecondite', delta: 0.12, groups: ['familles', 'conservateurs'] },
    { id: 'justice', name: 'Justice sociale', goal: 'Pauvreté en baisse de 1,5 point', fig: 'inegalites_pauvrete', delta: -1.5, groups: ['progressistes', 'ouvriers', 'precaires'] },
    { id: 'pouvoir', name: 'Rendre du pouvoir d’achat', goal: 'Pouvoir d’achat en hausse de 4 %', fig: 'pouvoir_achat', delta: 4, groups: ['retraites', 'ouvriers', 'classeMoyenne'] }
  ];

  // ---------------------------------------------------------------------------
  // Situations : apparaissent quand un seuil est franchi, disparaissent avec hystérésis.
  // ---------------------------------------------------------------------------
  const SITUATIONS = [
    { id: 'recession', name: 'Récession', bad: true, on: s => s.ind.economie < 0.30, off: s => s.ind.economie > 0.36,
      text: "L'activité se contracte. Les faillites se multiplient.", fx: { emploi: -0.06, confiance: -0.04 }, grp: { entrepreneurs: -0.15, ouvriers: -0.08, classeMoyenne: -0.06 } },
    { id: 'chomage_masse', name: 'Chômage de masse', bad: true, on: s => s.ind.emploi < 0.30, off: s => s.ind.emploi > 0.36,
      text: 'Une part croissante de la population est sans emploi.', fx: { securite: -0.05, sante: -0.03 }, grp: { ouvriers: -0.15, precaires: -0.15, jeunes: -0.10 } },
    { id: 'crise_logement', name: 'Crise du logement', bad: true, on: s => s.ind.logement < 0.28, off: s => s.ind.logement > 0.34,
      text: 'Les loyers explosent, les files d’attente s’allongent.', fx: { egalite: -0.03 }, grp: { jeunes: -0.20, precaires: -0.15, classeMoyenne: -0.05 } },
    { id: 'insecurite', name: 'Vague d’insécurité', bad: true, on: s => s.ind.securite < 0.30, off: s => s.ind.securite > 0.36,
      text: 'Les faits divers font la une chaque soir.', fx: { confiance: -0.04, economie: -0.02 }, grp: { conservateurs: -0.20, retraites: -0.15, ruraux: -0.05 } },
    { id: 'deserts_medicaux', name: 'Déserts médicaux', bad: true, on: s => s.ind.sante < 0.32, off: s => s.ind.sante > 0.38,
      text: 'Urgences fermées, délais de rendez-vous interminables.', fx: { confiance: -0.03 }, grp: { retraites: -0.25, ruraux: -0.20, fonctionnaires: -0.05 } },
    { id: 'pollution', name: 'Pics de pollution', bad: true, on: s => s.ind.environnement < 0.25, off: s => s.ind.environnement > 0.31,
      text: 'Alertes à la pollution à répétition dans les grandes villes.', fx: { sante: -0.05 }, grp: { ecologistes: -0.30, jeunes: -0.08 } },
    { id: 'crise_dette', name: 'Crise de la dette', bad: true, on: s => (s.macro ? s.macro.rating >= 4 : s.debt / s.gdp > 1.55), off: s => (s.macro ? s.macro.rating <= 3 : s.debt / s.gdp < 1.45),
      text: 'Les marchés doutent. Les taux d’emprunt s’envolent.', fx: { economie: -0.06, confiance: -0.05 }, grp: { entrepreneurs: -0.15, retraites: -0.10 }, rate: 0.015 },
    { id: 'defiance', name: 'Défiance généralisée', bad: true, on: s => s.ind.confiance < 0.25, off: s => s.ind.confiance > 0.31,
      text: 'Abstention record, complotisme, rejet des élus.', fx: { securite: -0.02 }, grp: { classeMoyenne: -0.05, jeunes: -0.05 }, capital: -2 },
    { id: 'greve', name: 'Mouvement de grève', bad: true, on: s => s.mood.fonctionnaires + s.mood.ouvriers < -0.8 + (s.strikeMod || 0), off: s => s.mood.fonctionnaires + s.mood.ouvriers > -0.6 + (s.strikeMod || 0),
      text: 'Transports et écoles paralysés.', fx: { economie: -0.04 }, grp: { classeMoyenne: -0.06 }, capital: -2 },
    { id: 'tensions', name: 'Tensions communautaires', bad: true, on: s => s.ind.cohesion < 0.30, off: s => s.ind.cohesion > 0.36,
      text: 'Quartiers sous tension, discours de rejet, affrontements sporadiques.', fx: { securite: -0.04, confiance: -0.03 }, grp: { conservateurs: -0.15, progressistes: -0.08, retraites: -0.05 } },
    { id: 'creuset', name: 'Creuset réussi', bad: false, on: s => s.ind.cohesion > 0.70, off: s => s.ind.cohesion < 0.64,
      text: 'L’intégration fonctionne : le pays se reconnaît dans sa diversité.', fx: { confiance: 0.03, economie: 0.01 }, grp: { progressistes: 0.08, classeMoyenne: 0.04 } },
    { id: 'hiver_demo', name: 'Hiver démographique', bad: true, on: s => s.ind.natalite < 0.28, off: s => s.ind.natalite > 0.34,
      text: 'Les maternités ferment, les écoles se vident.', fx: { economie: -0.02, confiance: -0.02 }, grp: { familles: -0.15, conservateurs: -0.08, retraites: -0.05 } },
    { id: 'baby_boom', name: 'Baby-boom', bad: false, on: s => s.ind.natalite > 0.64, off: s => s.ind.natalite < 0.58,
      text: 'Les naissances repartent nettement à la hausse.', fx: { confiance: 0.02 }, grp: { familles: 0.12, conservateurs: 0.05 } },
    { id: 'inflation', name: 'Flambée des prix', bad: true, on: s => s.macro && s.macro.infl > 0.055, off: s => s.macro && s.macro.infl < 0.04,
      text: 'Les prix s’envolent, les fins de mois deviennent difficiles.', fx: { confiance: -0.03 }, grp: { retraites: -0.08, precaires: -0.1, classeMoyenne: -0.05 } },
    { id: 'routes', name: 'Réseaux à bout de souffle', bad: true, on: s => s.ind.infrastructures < 0.32, off: s => s.ind.infrastructures > 0.38,
      text: 'Ponts fermés, trains en retard, coupures : le pays paie des années de sous-investissement.', fx: { economie: -0.03, confiance: -0.02 }, grp: { ruraux: -0.12, entrepreneurs: -0.08 } },
    { id: 'boom_tech', name: 'Essor technologique', bad: false, on: s => s.ind.innovation > 0.70, off: s => s.ind.innovation < 0.64,
      text: 'Les jeunes pousses se multiplient et attirent les capitaux.', fx: { economie: 0.05, emploi: 0.02 }, grp: { entrepreneurs: 0.10, jeunes: 0.05 } },
    { id: 'age_or', name: 'Âge d’or', bad: false, on: s => s.ind.economie > 0.70 && s.ind.emploi > 0.65, off: s => s.ind.economie < 0.62 || s.ind.emploi < 0.58,
      text: 'Le pays connaît le plein emploi et une prospérité partagée.', fx: { confiance: 0.05 }, grp: { classeMoyenne: 0.08, ouvriers: 0.08, entrepreneurs: 0.05 } },
    { id: 'pays_vert', name: 'Modèle écologique', bad: false, on: s => s.ind.environnement > 0.72, off: s => s.ind.environnement < 0.66,
      text: 'Le pays est cité en exemple pour sa transition.', fx: { sante: 0.04, confiance: 0.02 }, grp: { ecologistes: 0.15, jeunes: 0.08 } }
  ];

  // ---------------------------------------------------------------------------
  // Dilemmes : décisions ponctuelles. Effets possibles :
  //  ind (choc immédiat), grp (humeur temporaire), money (Md€, + = recette),
  //  capital, loyalty, rate (prime de taux temporaire)
  // ---------------------------------------------------------------------------
  const DILEMMAS = [
    { id: 'conference_salariale', title: 'Conférence salariale', text: 'L’inflation a rongé les fiches de paie. Les syndicats exigent un coup de pouce général aux salaires ; le patronat menace de geler les embauches.',
      cond: s => s.macro && s.macro.infl > 0.028,
      options: [
        { label: 'Hausse générale négociée', hint: 'Pouvoir d’achat +, compétitivité −', fx: { ind: { pouvoir_achat: 0.04, competitivite: -0.02 }, macro: { infl: 0.004 }, grp: { ouvriers: 0.10, classeMoyenne: 0.05, entrepreneurs: -0.08 } } },
        { label: 'Prime défiscalisée', hint: '−4 Md€', fx: { money: -4, ind: { pouvoir_achat: 0.02 }, grp: { ouvriers: 0.04, entrepreneurs: 0.02 } } },
        { label: 'Refuser', hint: 'Risque de grève', fx: { ind: { economie: -0.015, confiance: -0.02 }, grp: { ouvriers: -0.12, fonctionnaires: -0.06, entrepreneurs: 0.05 } } }
      ] },
    { id: 'greve_transports', title: 'Grève des cheminots', text: 'Les syndicats du rail réclament une revalorisation salariale. Le trafic est interrompu depuis cinq jours.',
      cond: s => (s.svc ? s.svc.transports < 0.98 : true) || (s.mood && s.mood.fonctionnaires < -0.05),
      options: [
        { label: 'Accorder la hausse', hint: '−6 Md€', fx: { money: -6, grp: { ouvriers: 0.15, fonctionnaires: 0.20, entrepreneurs: -0.08 } } },
        { label: 'Tenir bon', hint: 'Bras de fer', fx: { ind: { economie: -0.02 }, grp: { fonctionnaires: -0.25, ouvriers: -0.10, conservateurs: 0.12 } } },
        { label: 'Nommer un médiateur', hint: '−5 capital', fx: { capital: -5, grp: { fonctionnaires: 0.05 } } }
      ] },
    { id: 'scandale', title: 'Un ministre dans la tourmente', text: 'La presse révèle qu’un de vos ministres a attribué un marché public à une entreprise de son beau-frère.',
      cond: s => (s.eff.anticorruption < 0.25 || Object.values(s.cabinet || {}).some(m => m.loyalty < 0.35)) && !(s.events && s.events.scandale !== undefined && s.turn - s.events.scandale < 12),
      options: [
        { label: 'Le limoger sur-le-champ', hint: '−4 capital, fidélité −', fx: { capital: -4, loyalty: -0.05, ind: { confiance: 0.02 } } },
        { label: 'Le soutenir publiquement', hint: 'Confiance −', fx: { ind: { confiance: -0.06 }, loyalty: 0.04, grp: { progressistes: -0.08, classeMoyenne: -0.05 } } }
      ] },
    { id: 'usine', title: 'Une usine contre des exonérations', text: 'Un constructeur de batteries propose d’implanter une usine de 3 000 emplois, à condition d’être exonéré d’impôts pendant dix ans.',
      cond: s => s.ind.industrie < 0.47 || s.ind.automobile < 0.45,
      options: [
        { label: 'Accepter', hint: '−3 Md€, emplois', fx: { money: -3, ind: { emploi: 0.02, innovation: 0.01 }, grp: { ouvriers: 0.10, ruraux: 0.08, progressistes: -0.08 } } },
        { label: 'Refuser', hint: 'Principe d’équité', fx: { grp: { entrepreneurs: -0.10, progressistes: 0.05 } } }
      ] },
    { id: 'epidemie', title: 'Épidémie hivernale', text: 'Un virus respiratoire sature les urgences. Les médecins demandent des mesures fortes.',
      cond: s => s.turn % 4 === 0 && (s.svc ? s.svc.hopital < 1.02 : true),
      options: [
        { label: 'Restrictions sanitaires', hint: 'Croissance −, libertés −', fx: { ind: { economie: -0.03, sante: 0.03, libertes: -0.04 }, grp: { retraites: 0.12, jeunes: -0.15, entrepreneurs: -0.10 } } },
        { label: 'Campagne de vaccination', hint: '−8 Md€', fx: { money: -8, ind: { sante: 0.03 }, grp: { retraites: 0.10 } } },
        { label: 'Laisser passer', hint: 'Risqué', fx: { ind: { sante: -0.06 }, grp: { retraites: -0.20, fonctionnaires: -0.10 } } }
      ] },
    { id: 'inondations', title: 'Inondations dans le Sud', text: 'Des crues historiques ont dévasté plusieurs vallées. Des milliers de sinistrés attendent l’aide de l’État.',
      cond: s => s.ind.climat < 0.45,
      options: [
        { label: 'Plan d’aide massif', hint: '−12 Md€', fx: { money: -12, grp: { ruraux: 0.25, classeMoyenne: 0.05 }, ind: { confiance: 0.02 } } },
        { label: 'Aide minimale', hint: '−2 Md€', fx: { money: -2, grp: { ruraux: -0.30 }, ind: { confiance: -0.02 } } }
      ] },
    { id: 'fuite_donnees', title: 'Fuite de données', text: 'Les données de santé de deux millions de citoyens ont été dérobées sur un serveur ministériel.',
      cond: s => !s.levEff || s.levEff.cyber < 1,
      options: [
        { label: 'Enquête indépendante', hint: '−3 capital', fx: { capital: -3, ind: { confiance: 0.02 } } },
        { label: 'Minimiser l’affaire', hint: 'Confiance −', fx: { ind: { confiance: -0.05, libertes: -0.02 }, grp: { jeunes: -0.08 } } }
      ] },
    { id: 'jeux', title: 'Candidature aux Jeux', text: 'Le comité sportif national veut que le pays se porte candidat pour accueillir les Jeux dans huit ans.',
      cond: s => s.ind.economie > 0.45 && (!s.lev || s.lev.evenement === 0),
      options: [
        { label: 'Candidater', hint: '−10 Md€, fierté', fx: { money: -10, ind: { economie: 0.02, confiance: 0.02 }, grp: { classeMoyenne: 0.08, jeunes: 0.08, ecologistes: -0.12 } } },
        { label: 'Décliner', hint: 'Prudence', fx: { grp: { ecologistes: 0.05, classeMoyenne: -0.03 } } }
      ] },
    { id: 'lanceur', title: 'Un lanceur d’alerte', text: 'Un agent du renseignement révèle que des journalistes ont été écoutés illégalement.',
      cond: s => s.eff.surveillance > 0.3 || s.eff.anticorruption < 0.4,
      options: [
        { label: 'Le protéger', hint: 'Libertés +', fx: { ind: { libertes: 0.04, confiance: 0.02 }, grp: { progressistes: 0.15, jeunes: 0.08, conservateurs: -0.12 } } },
        { label: 'Le poursuivre', hint: 'Autorité', fx: { ind: { libertes: -0.04 }, grp: { conservateurs: 0.10, progressistes: -0.20, jeunes: -0.10 } } }
      ] },
    { id: 'etudiants', title: 'Mobilisation étudiante', text: 'Des milliers d’étudiants occupent les universités contre la précarité.',
      cond: s => s.eff.universites < 0.42 || (s.mood && s.mood.jeunes < -0.1),
      options: [
        { label: 'Ouvrir le dialogue', hint: '−3 capital, −2 Md€', fx: { capital: -3, money: -2, grp: { jeunes: 0.18, progressistes: 0.05 } } },
        { label: 'Faire évacuer', hint: 'Fermeté', fx: { grp: { jeunes: -0.25, progressistes: -0.10, conservateurs: 0.12 }, ind: { libertes: -0.02 } } }
      ] },
    { id: 'energie', title: 'Flambée des prix de l’énergie', text: 'Le prix du gaz a triplé en trois mois. Les factures de chauffage s’envolent.',
      cond: s => (s.macro && s.macro.energy > 0) || s.eff.nucleaire + s.eff.renouvelables < 0.98,
      options: [
        { label: 'Bouclier tarifaire général', hint: '−18 Md€', fx: { money: -18, ind: { environnement: -0.02 }, grp: { classeMoyenne: 0.10, ouvriers: 0.10, ruraux: 0.12, retraites: 0.08 } } },
        { label: 'Chèque énergie ciblé', hint: '−6 Md€', fx: { money: -6, grp: { precaires: 0.20, ouvriers: 0.05, classeMoyenne: -0.05 } } },
        { label: 'Ne rien faire', hint: 'Colère', fx: { grp: { ouvriers: -0.18, ruraux: -0.22, classeMoyenne: -0.10, precaires: -0.20 }, ind: { economie: -0.02 } } }
      ] },
    { id: 'rachat', title: 'Rachat d’un fleuron', text: 'Un fonds étranger veut racheter le leader national de l’intelligence artificielle.',
      cond: () => false, // remplacé par les offres de rachat des filières (moteur : champTurn)
      options: [
        { label: 'Bloquer le rachat', hint: 'Souveraineté', fx: { grp: { conservateurs: 0.10, ouvriers: 0.05, entrepreneurs: -0.10 }, ind: { innovation: 0.01 } } },
        { label: 'Laisser faire', hint: 'Capitaux frais', fx: { ind: { economie: 0.01, innovation: -0.02 }, grp: { entrepreneurs: 0.08, conservateurs: -0.08 } } }
      ] },
    { id: 'agriculteurs', title: 'Colère agricole', text: 'Les tracteurs bloquent les autoroutes. Les agriculteurs dénoncent les normes et les prix trop bas.',
      cond: s => s.ind.agriculture < (s.indStart ? s.indStart.agriculture : 0.48) - 0.03 && !(s.strikes && s.strikes.agriculteurs),
      options: [
        { label: 'Assouplir les normes', hint: 'Environnement −', fx: { ind: { environnement: -0.03 }, grp: { ruraux: 0.25, ecologistes: -0.20 } } },
        { label: 'Aide d’urgence', hint: '−4 Md€', fx: { money: -4, grp: { ruraux: 0.15 } } },
        { label: 'Ne pas céder', hint: 'Fermeté', fx: { grp: { ruraux: -0.25, ecologistes: 0.05 } } }
      ] },
    { id: 'rapport_climat', title: 'Rapport climatique alarmant', text: 'Le conseil scientifique publie un rapport accablant sur le retard du pays.',
      cond: s => s.ind.environnement < 0.45,
      options: [
        { label: 'Plan d’urgence climat', hint: '−7 Md€', fx: { money: -7, ind: { environnement: 0.03 }, grp: { ecologistes: 0.25, jeunes: 0.10 } } },
        { label: 'Communiquer sans agir', hint: 'Gratuit', fx: { grp: { ecologistes: -0.15, jeunes: -0.05 }, ind: { confiance: -0.02 } } }
      ] },
    { id: 'notation', title: 'Avertissement des agences', text: 'Une agence de notation menace de dégrader la note du pays si rien n’est fait contre la dette.',
      cond: s => s.debt / s.gdp > 1.15,
      options: [
        { label: 'Plan de rigueur immédiat', hint: '+15 Md€, colère', fx: { money: 15, grp: { fonctionnaires: -0.20, ouvriers: -0.10, precaires: -0.10, entrepreneurs: 0.10 } } },
        { label: 'Ignorer la menace', hint: 'Taux +0,8 pt', fx: { rate: { value: 0.008, turns: 8 }, grp: { entrepreneurs: -0.05 } } }
      ] },
    { id: 'cyberattaque', title: 'Cyberattaque contre les hôpitaux', text: 'Un groupe criminel a chiffré les systèmes de quinze hôpitaux et réclame une rançon.',
      cond: s => !s.levEff || s.levEff.cyber < 1,
      options: [
        { label: 'Payer la rançon', hint: '−1 Md€, discret', fx: { money: -1, ind: { confiance: -0.03 } } },
        { label: 'Refuser et reconstruire', hint: 'Santé −', fx: { ind: { sante: -0.03, innovation: 0.01 }, grp: { retraites: -0.05, conservateurs: 0.05 } } }
      ] },
    { id: 'convention', title: 'Convention citoyenne', text: 'Une convention de 150 citoyens tirés au sort vous remet ses propositions et attend une réponse.',
      cond: s => s.pol.participation >= 0.3,
      options: [
        { label: 'Les reprendre sans filtre', hint: 'Confiance +, capital −', fx: { capital: -6, ind: { confiance: 0.05, environnement: 0.02 }, grp: { jeunes: 0.10, ecologistes: 0.10, entrepreneurs: -0.08 } } },
        { label: 'En retenir une partie', hint: 'Compromis', fx: { ind: { confiance: 0.01 } } },
        { label: 'Les enterrer', hint: 'Confiance −', fx: { ind: { confiance: -0.05 }, grp: { jeunes: -0.10 } } }
      ] },
    { id: 'excedent', title: 'Recettes imprévues', text: 'La croissance a gonflé les recettes : 8 Md€ de plus que prévu. Que faire de cette cagnotte ?',
      cond: s => s.ind.economie > 0.55,
      options: [
        { label: 'Rembourser la dette', hint: '+8 Md€', fx: { money: 8, grp: { entrepreneurs: 0.05 } } },
        { label: 'Prime pour les ménages', hint: 'Popularité', fx: { grp: { classeMoyenne: 0.10, ouvriers: 0.08, precaires: 0.08 } } }
      ] }
  ];

  // Indicateur suivi par chaque situation, avec ses seuils de déclenchement et de fin
  const WATCH = {
    recession: { key: 'economie', on: 0.30, off: 0.36 }, chomage_masse: { key: 'emploi', on: 0.30, off: 0.36 },
    crise_logement: { key: 'logement', on: 0.28, off: 0.34 }, insecurite: { key: 'securite', on: 0.30, off: 0.36 },
    deserts_medicaux: { key: 'sante', on: 0.32, off: 0.38 }, pollution: { key: 'environnement', on: 0.25, off: 0.31 },
    crise_dette: { key: 'debtRatio', on: 1.55, off: 1.45 }, inflation: { key: 'infl', on: 0.055, off: 0.04 }, routes: { key: 'infrastructures', on: 0.32, off: 0.38 }, defiance: { key: 'confiance', on: 0.25, off: 0.31 },
    greve: { key: 'greve', on: -0.8, off: -0.6 }, hiver_demo: { key: 'natalite', on: 0.28, off: 0.34 }, tensions: { key: 'cohesion', on: 0.30, off: 0.36 }, creuset: { key: 'cohesion', on: 0.70, off: 0.64 }, baby_boom: { key: 'natalite', on: 0.64, off: 0.58 }, boom_tech: { key: 'innovation', on: 0.70, off: 0.64 },
    age_or: { key: 'economie', on: 0.70, off: 0.62 }, pays_vert: { key: 'environnement', on: 0.72, off: 0.66 }
  };
  SITUATIONS.forEach(s => { s.watch = WATCH[s.id]; });

  // ---------------------------------------------------------------------------
  // Ministères (un par catégorie de politiques) et réservoir de noms fictifs
  // ---------------------------------------------------------------------------
  const MINISTRIES = [
    { id: 'fiscalite', name: 'Comptes publics' },
    { id: 'economie', name: 'Économie & Travail' },
    { id: 'social', name: 'Solidarités' },
    { id: 'services', name: 'Santé & Éducation' },
    { id: 'securite', name: 'Intérieur & Justice' },
    { id: 'ecologie', name: 'Transition écologique' },
    { id: 'institutions', name: 'Réforme de l’État' }
  ];
  const FIRST_NAMES = ['Claire', 'Malik', 'Sophie', 'Thomas', 'Inès', 'Julien', 'Nadia', 'Hugo', 'Camille', 'Yanis', 'Élise', 'Bruno', 'Léa', 'Karim', 'Hélène', 'Olivier', 'Sarah', 'Paul', 'Aïcha', 'Marc', 'Lucie', 'Antoine', 'Mathilde', 'Rémi', 'Fatou', 'Guillaume', 'Agathe', 'Samir', 'Jeanne', 'Victor'];
  const LAST_NAMES = ['Arnaud', 'Benali', 'Carpentier', 'Delmas', 'Esposito', 'Fournel', 'Garnier', 'Hamidi', 'Joly', 'Kervella', 'Lemaire', 'Morvan', 'Nguyen', 'Ollivier', 'Perrin', 'Quéré', 'Roussel', 'Sadoun', 'Tessier', 'Vidal', 'Weber', 'Barthe', 'Collin', 'Dumont', 'Faure', 'Gauthier', 'Lacombe', 'Marchand', 'Picard', 'Royer'];


  // ---------------------------------------------------------------------------
  // Régions : la carte est un pavage d'hexagones (une lettre = une région)
  // ---------------------------------------------------------------------------
  const MAP_ROWS = [
    '...NNN...',
    '..NNNCEE.',
    '.OOCCCEE.',
    'OOOCCVEEE',
    'LOOVVVMEE',
    'LLOVVVMM.',
    '.LSSSVMM.',
    '..SSSSM..'
  ];
  const REGIONS = [
    { id: 'capitale', letter: 'C', name: 'Région capitale', pop: 0.20, desc: 'Métropole jeune et diplômée, sièges des grandes entreprises.', bias: { progressistes: 1.6, jeunes: 1.5, entrepreneurs: 1.4, fonctionnaires: 1.3, ruraux: 0.1, conservateurs: 0.7 } },
    { id: 'nord', letter: 'N', name: 'Nord industriel', pop: 0.13, desc: 'Vieux bassin ouvrier frappé par les fermetures d’usines.', bias: { ouvriers: 1.7, precaires: 1.6, ruraux: 0.8, entrepreneurs: 0.7 } },
    { id: 'est', letter: 'E', name: 'Plaines de l’Est', pop: 0.12, desc: 'Industrie, frontière, inquiétudes sur la sécurité.', bias: { ouvriers: 1.3, conservateurs: 1.4, ruraux: 1.3 } },
    { id: 'ouest', letter: 'O', name: 'Bocage de l’Ouest', pop: 0.13, desc: 'Classes moyennes, villes moyennes, tradition de modération.', bias: { classeMoyenne: 1.3, retraites: 1.2, ecologistes: 1.2, familles: 1.25 } },
    { id: 'vallee', letter: 'V', name: 'Vallée centrale', pop: 0.10, desc: 'Cœur agricole du pays, villages et bourgs.', bias: { ruraux: 2.2, retraites: 1.3, conservateurs: 1.3, jeunes: 0.7 } },
    { id: 'littoral', letter: 'L', name: 'Littoral', pop: 0.10, desc: 'Côtes touristiques et ports, très sensibles à l’environnement.', bias: { ecologistes: 1.6, retraites: 1.3, jeunes: 1.1 } },
    { id: 'sud', letter: 'S', name: 'Midi', pop: 0.14, desc: 'Soleil, retraités, chômage élevé dans les quartiers.', bias: { retraites: 1.5, conservateurs: 1.5, precaires: 1.2 } },
    { id: 'montagnes', letter: 'M', name: 'Montagnes', pop: 0.08, desc: 'Territoire isolé, services publics qui ferment.', bias: { ruraux: 1.8, conservateurs: 1.3, ecologistes: 1.2 } }
  ];

  // ---------------------------------------------------------------------------
  // Médias : chacun a une orientation et une audience
  // ---------------------------------------------------------------------------
  const MEDIA = [
    { id: 'quotidien', name: 'Le Quotidien', kind: 'Presse de centre gauche', ideo: { econ: -0.5, social: -0.5, eco: 0.3 }, audience: { progressistes: 0.5, fonctionnaires: 0.4, jeunes: 0.2, classeMoyenne: 0.2 } },
    { id: 'echo', name: 'L’Écho des affaires', kind: 'Presse économique libérale', ideo: { econ: 0.7, social: 0.3, eco: -0.1 }, audience: { entrepreneurs: 0.6, retraites: 0.3, conservateurs: 0.3, classeMoyenne: 0.2 } },
    { id: 'tele', name: 'Info 24', kind: 'Chaîne d’information continue', ideo: { econ: 0.1, social: 0.5, eco: -0.2 }, audience: { retraites: 0.5, ruraux: 0.4, ouvriers: 0.4, classeMoyenne: 0.3, conservateurs: 0.3, familles: 0.3 } },
    { id: 'reseaux', name: 'Réseaux sociaux', kind: 'Plateformes, influenceurs', ideo: { econ: -0.2, social: -0.3, eco: 0.4 }, audience: { jeunes: 0.7, precaires: 0.4, ecologistes: 0.4 }, volatile: true }
  ];
  const POLLSTERS = [
    { name: 'Institut Opinia', house: 0.01 },
    { name: 'Vox Populi', house: -0.012 },
    { name: 'Baromètre Cerise', house: 0.003 }
  ];

  // ---------------------------------------------------------------------------
  // Scène internationale
  // ---------------------------------------------------------------------------
  const POWERS = [
    { id: 'union', name: 'Union européenne', desc: 'Votre premier partenaire commercial et politique : marché unique, euro, règles budgétaires et climatiques communes.', ideo: { econ: 0.1, social: -0.3, eco: 0.5 }, trade: 0.5 },
    { id: 'atlantique', name: 'États-Unis', desc: 'Première puissance mondiale, alliée militaire au sein de l’OTAN, tentée par le protectionnisme.', ideo: { econ: 0.7, social: 0.1, eco: -0.2 }, trade: 0.25 },
    { id: 'orient', name: 'Chine', desc: 'Atelier du monde et régime autoritaire : voitures électriques, batteries, terres rares.', ideo: { econ: 0.2, social: 0.9, eco: -0.5 }, trade: 0.15 },
    { id: 'sud', name: 'Pays émergents', desc: 'Inde, Brésil, monarchies du Golfe, Afrique : marchés en forte croissance et fournisseurs de gaz et de pétrole.', ideo: { econ: -0.3, social: 0.1, eco: 0.1 }, trade: 0.10 }
  ];

  // ---------------------------------------------------------------------------
  // Débat télévisé : 3 questions tirées au sort, chaque réponse a une couleur politique
  // ---------------------------------------------------------------------------
  const DEBATE = [
    { id: 'pouvoir_achat', q: '« Les Français n’arrivent plus à boucler leurs fins de mois. Que proposez-vous ? »', answers: [
      { label: 'Augmenter les salaires et taxer les plus riches', ideo: { econ: -0.9, social: -0.2, eco: 0 } },
      { label: 'Baisser les charges pour que le travail paie mieux', ideo: { econ: 0.5, social: 0, eco: 0 } },
      { label: 'Protéger nos emplois de la concurrence étrangère', ideo: { econ: -0.1, social: 0.8, eco: -0.2 } }] },
    { id: 'securite', q: '« L’insécurité progresse dans les quartiers. Votre réponse ? »', answers: [
      { label: 'Plus de policiers et des peines plus lourdes', ideo: { econ: 0.3, social: 0.9, eco: 0 } },
      { label: 'Prévention, éducation et police de proximité', ideo: { econ: -0.4, social: -0.6, eco: 0 } },
      { label: 'Des moyens pour la justice, sans démagogie', ideo: { econ: 0.1, social: 0, eco: 0 } }] },
    { id: 'climat', q: '« Le climat se dérègle. Faut-il accélérer la transition, quitte à demander des efforts ? »', answers: [
      { label: 'Oui, c’est l’urgence absolue de notre temps', ideo: { econ: -0.3, social: -0.4, eco: 1 } },
      { label: 'Oui, mais sans punir ceux qui roulent en voiture', ideo: { econ: 0.2, social: 0.2, eco: 0.3 } },
      { label: 'Non, l’écologie punitive tue nos emplois', ideo: { econ: 0.4, social: 0.6, eco: -0.8 } }] },
    { id: 'dette', q: '« La dette atteint des sommets. Faut-il faire des économies ? »', answers: [
      { label: 'Oui, l’État doit se serrer la ceinture', ideo: { econ: 0.8, social: 0.2, eco: 0 } },
      { label: 'Non, il faut investir pour l’avenir', ideo: { econ: -0.6, social: -0.2, eco: 0.3 } },
      { label: 'Il faut d’abord lutter contre la fraude et le gaspillage', ideo: { econ: 0.2, social: 0.5, eco: 0 } }] },
    { id: 'immigration', q: '« Faut-il réduire l’immigration ? »', answers: [
      { label: 'Oui, drastiquement : c’est une question de souveraineté', ideo: { econ: 0, social: 1, eco: 0 } },
      { label: 'Il faut mieux l’organiser et mieux intégrer', ideo: { econ: 0.1, social: 0, eco: 0 } },
      { label: 'Non, l’accueil est une richesse et un devoir', ideo: { econ: -0.4, social: -0.9, eco: 0.2 } }] },
    { id: 'services', q: '« Hôpitaux saturés, écoles sans professeurs. Comment sauver les services publics ? »', answers: [
      { label: 'Un plan massif d’investissement public', ideo: { econ: -0.8, social: -0.3, eco: 0 } },
      { label: 'Les réformer et ouvrir au privé là où c’est plus efficace', ideo: { econ: 0.8, social: 0.1, eco: 0 } },
      { label: 'Réorganiser sans dépenser plus', ideo: { econ: 0.3, social: 0, eco: 0 } }] }
  ];

  // ---------------------------------------------------------------------------
  // Arbitrages internationaux (s'ajoutent aux dilemmes). Effet « rel » : relations diplomatiques.
  // ---------------------------------------------------------------------------
  const INTL_DILEMMAS = [
    // géopolitique : déclenchés par la situation (terres rares, gaz, cessez-le-feu) ou par le calendrier (grands rendez-vous)
    { id: 'terres_rares', forced: true, intl: true, title: 'Pékin restreint ses terres rares', text: 'La Chine soumet à licence ses exportations de terres rares et d’aimants. Vos usines automobiles, aéronautiques et électroniques n’ont que quelques semaines de stocks.',
      options: [
        { label: 'Négocier avec Pékin', hint: 'Chine +, États-Unis −, droits sur les voitures électriques abaissés', fx: { rel: { orient: 0.08, atlantique: -0.04 }, lev: { douane_ve: -10 }, geo: { ree: 2 }, grp: { ouvriers: 0.02, conservateurs: -0.04 } } },
        { label: 'Stocks stratégiques et recyclage', hint: '−3 Md€, pénurie courte', fx: { money: -3, geo: { ree: 2, reeStock: true }, grp: { entrepreneurs: 0.03 } } },
        { label: 'Riposte européenne commune', hint: 'Union +, Chine −, pénurie longue', fx: { rel: { orient: -0.08, union: 0.05 }, geo: { ree: 6 }, grp: { conservateurs: 0.04, ouvriers: -0.03 } } }] },
    { id: 'contrat_gaz', forced: true, intl: true, title: 'Contrat gazier de long terme', text: 'Le gaz russe ne reviendra pas. Vos énergéticiens doivent sécuriser l’approvisionnement des dix prochaines années : le gouvernement doit choisir ses fournisseurs.',
      options: [
        { label: 'Gaz naturel liquéfié des États-Unis', hint: 'États-Unis +, prix stable, écologistes −', fx: { rel: { atlantique: 0.06 }, geo: { gas: 'usa' }, grp: { ecologistes: -0.05 } } },
        { label: 'Qatar et Algérie', hint: 'Pays émergents +, moins cher', fx: { rel: { sud: 0.06 }, geo: { gas: 'sud' }, money: 1, grp: { progressistes: -0.03 } } },
        { label: 'Rester sur le marché au jour le jour', hint: 'Aucun engagement, chocs plus violents', fx: { geo: { gas: 'spot' }, grp: { ecologistes: 0.03 } } }] },
    { id: 'cessez_le_feu', forced: true, intl: true, title: 'Cessez-le-feu à l’Est', text: 'Après des années de guerre, un cessez-le-feu est signé aux portes de l’Union. Il faut décider de votre rôle dans la reconstruction et dans les garanties de sécurité.',
      options: [
        { label: 'Envoyer des troupes de réassurance', hint: 'Défense, Europe de l’Est +, conservateurs partagés', fx: { money: -2, rel: { union: 0.06 }, geo: { bloc: { est: 0.08 }, war: -0.05 }, grp: { progressistes: 0.03, conservateurs: 0.02, jeunes: -0.03 } } },
        { label: 'Miser sur les contrats de reconstruction', hint: 'Bâtiment et industrie +', fx: { geo: { recon: 8 }, ind: { industrie: 0.01 }, grp: { entrepreneurs: 0.05, ouvriers: 0.02 } } },
        { label: 'Rester en retrait', hint: 'Économies, Europe de l’Est −', fx: { geo: { bloc: { est: -0.08 } }, grp: { conservateurs: 0.02, progressistes: -0.04 } } }] },
    { id: 'prep_jeux', forced: true, intl: true, title: 'Préparer les grands rendez-vous', text: 'Dans un an, les regards du monde entier seront tournés vers le pays. Sites, transports, sécurité : il faut décider de l’ampleur de la préparation.',
      options: [
        { label: 'Une préparation ambitieuse', hint: '−6 Md€, réussite plus probable', fx: { money: -6, geo: { ready: 0.35 }, ind: { infrastructures: 0.01 }, grp: { ecologistes: -0.04 } } },
        { label: 'Sobre, sur des sites existants', hint: '−2 Md€, écologistes +', fx: { money: -2, geo: { ready: 0.2 }, grp: { ecologistes: 0.04 } } },
        { label: 'Le strict minimum', hint: 'Aucun coût, risque de fiasco', fx: { geo: { ready: 0 }, grp: { entrepreneurs: -0.02 } } }] },
    { id: 'sommet_g7', forced: true, intl: true, title: 'Vous accueillez le sommet du G7', text: 'Les dirigeants des sept grandes démocraties industrielles se retrouvent chez vous. En tant qu’hôte, vous fixez la priorité du sommet.',
      options: [
        { label: 'Défense et soutien à l’Est', hint: 'États-Unis +, Europe de l’Est +, Chine −', fx: { capital: 3, rel: { atlantique: 0.08, union: 0.04, orient: -0.03 }, geo: { bloc: { est: 0.05 } }, grp: { conservateurs: 0.03 } } },
        { label: 'Désamorcer la guerre commerciale', hint: 'Droits de douane américains levés', fx: { capital: 3, rel: { atlantique: 0.05 }, geo: { untariff: 'atlantique' }, grp: { entrepreneurs: 0.05 } } },
        { label: 'Climat et pays du Sud', hint: 'Pays émergents +, écologistes +', fx: { capital: 3, rel: { sud: 0.1, atlantique: -0.03 }, grp: { ecologistes: 0.06, jeunes: 0.03 } } },
        { label: 'Encadrer l’intelligence artificielle', hint: 'Innovation +, tous partenaires +', fx: { capital: 3, rel: { atlantique: 0.02, union: 0.02, orient: 0.02, sud: 0.02 }, ind: { tech: 0.01 }, grp: { progressistes: 0.03 } } }] },
    { id: 'pacte_budgetaire', intl: true, title: 'Pacte budgétaire continental', text: 'L’Union européenne demande à chaque membre de s’engager à réduire son déficit sous 3 % du PIB.',
      options: [
        { label: 'Signer le pacte', hint: 'Union +, rigueur', fx: { rel: { union: 0.15 }, money: 10, grp: { fonctionnaires: -0.12, entrepreneurs: 0.08 } } },
        { label: 'Refuser de signer', hint: 'Union −', fx: { rel: { union: -0.15 }, grp: { conservateurs: 0.05, progressistes: 0.03 } } }] },
    { id: 'sanctions', intl: true, title: 'Sanctions contre la Chine', text: 'Les États-Unis demandent à leurs alliés de sanctionner la Chine, accusée de soutenir militairement la Russie. Pékin menace de couper ses exportations de terres rares.',
      options: [
        { label: 'Appliquer les sanctions', hint: 'Alliés +, énergie plus chère', fx: { rel: { orient: -0.3, union: 0.1, atlantique: 0.1 }, ind: { economie: -0.02 }, grp: { ruraux: -0.05, progressistes: 0.08 } } },
        { label: 'Rester neutre', hint: 'Alliés −', fx: { rel: { orient: 0.1, union: -0.15, atlantique: -0.15 }, grp: { progressistes: -0.1 } } }] },
    { id: 'libre_echange', intl: true, title: 'Accord de libre-échange', text: 'Les États-Unis proposent un vaste accord commercial. Vos agriculteurs s’y opposent.',
      options: [
        { label: 'Signer l’accord', hint: 'Croissance +, ruraux −', fx: { rel: { atlantique: 0.15 }, ind: { economie: 0.02 }, grp: { ruraux: -0.2, entrepreneurs: 0.12, ecologistes: -0.08 } } },
        { label: 'Refuser', hint: 'Ruraux +', fx: { rel: { atlantique: -0.12 }, grp: { ruraux: 0.12, entrepreneurs: -0.08 } } }] },
    { id: 'refugies', intl: true, title: 'Afflux de réfugiés', text: 'Une guerre a jeté des centaines de milliers de personnes sur les routes. L’Union demande à chaque pays d’en accueillir une part.',
      options: [
        { label: 'Accueillir notre part', hint: 'Union +, 80 000 arrivées', fx: { rel: { union: 0.12 }, money: -3, mig: { origin: 'loin', channel: 'hum', n: 0.08 }, grp: { progressistes: 0.15, conservateurs: -0.2, ruraux: -0.05 } } },
        { label: 'Fermer les frontières', hint: 'Union −, conservateurs +', fx: { rel: { union: -0.15 }, ind: { libertes: -0.02 }, grp: { conservateurs: 0.15, progressistes: -0.2 } } }] },
    { id: 'ss_retraites', forced: true, title: 'Les caisses de retraite dans le rouge', text: 'Le Conseil d’orientation des retraites tire la sonnette d’alarme : le déficit se creuse depuis un an, avec le vieillissement il ne se résorbera pas seul.',
      options: [
        { label: 'Relever les cotisations', hint: '+0,5 pt sur les salaires', fx: { lev: { cotisations: 0.5 }, grp: { entrepreneurs: -0.06, ouvriers: -0.03, classeMoyenne: -0.03 } } },
        { label: 'Sous-indexer les pensions', hint: 'Pensions rognées par l’inflation', fx: { lev: { indexation: -20 }, grp: { retraites: -0.12 } } },
        { label: 'Laisser filer la dette sociale', hint: 'Les marchés s’inquiètent', fx: { ind: { confiance: -0.015 }, rate: { value: 0.002, turns: 6 }, grp: { entrepreneurs: -0.03 } } }
      ] },
    { id: 'ss_maladie', forced: true, title: 'Comité d’alerte sur les dépenses de santé', text: 'Les dépenses d’assurance maladie dérapent nettement au-delà de l’objectif voté. Le comité d’alerte exige des mesures de redressement.',
      options: [
        { label: 'Augmenter les franchises médicales', hint: '+50 €/an par patient', fx: { lev: { franchises: 50 }, grp: { precaires: -0.06, retraites: -0.05 } } },
        { label: 'Freiner les dépenses de l’hôpital', hint: '−2 % pour la santé', fx: { ss: { ondam: -0.02 }, grp: { fonctionnaires: -0.06, retraites: -0.04 } } },
        { label: 'Laisser filer', hint: 'Dette sociale', fx: { ind: { confiance: -0.01 }, rate: { value: 0.0015, turns: 6 } } }
      ] },
    { id: 'ss_chomage', forced: true, title: 'L’assurance chômage en déficit', text: 'Les syndicats et le patronat, qui gèrent l’assurance chômage, menacent de durcir eux-mêmes les règles d’indemnisation si les comptes ne se redressent pas.',
      options: [
        { label: 'Laisser les partenaires sociaux durcir', hint: 'Indemnisation plus courte', fx: { lev: { duree_chomage: -3 }, grp: { precaires: -0.08, ouvriers: -0.03 } } },
        { label: 'L’État renfloue la caisse', hint: '−6 Md€', fx: { money: -6, grp: { entrepreneurs: -0.02 } } },
        { label: 'Reprendre la main par décret', hint: 'Les syndicats se braquent', fx: { lev: { duree_chomage: -6 }, capital: -4, grp: { precaires: -0.06, ouvriers: -0.06, entrepreneurs: 0.04 } } }
      ] },
    { id: 'rachat_numeris', forced: true, title: 'Numéris convoitée', text: 'Un géant du numérique des États-Unis propose de racheter Numéris, la pépite nationale de l’intelligence artificielle. Ses dirigeants sont tentés, les ingénieurs inquiets.',
      options: [
        { label: 'Bloquer au nom de la souveraineté', hint: 'Relations atlantiques −', fx: { rel: { atlantique: -0.06 }, champ: { id: 'numeris', fil: 'numerique', h: -0.05 }, grp: { conservateurs: 0.05, entrepreneurs: -0.04 } } },
        { label: 'Laisser faire', hint: 'Capitaux frais, savoir-faire qui part', fx: { champ: { id: 'numeris', h: 0.15, owner: 'atlantique' }, ind: { tech: -0.02, innovation: -0.01 }, grp: { entrepreneurs: 0.04, conservateurs: -0.05 } } },
        { label: 'Entrer au capital avec un fonds public', hint: '−3 Md€', fx: { money: -3, champ: { id: 'numeris', h: 0.15, owner: 'etat' }, grp: { entrepreneurs: -0.02, ouvriers: 0.02 } } }
      ] },
    { id: 'rachat_aerostral', forced: true, title: 'OPA sur Aérostral', text: 'Affaibli, Aérostral fait l’objet d’une offre d’un consortium de la Chine. Les syndicats redoutent des transferts de production.',
      options: [
        { label: 'Bloquer l’offre', hint: 'Relations avec l’Orient −', fx: { rel: { orient: -0.08 }, grp: { conservateurs: 0.05, ouvriers: 0.03 } } },
        { label: 'Laisser faire', hint: 'L’entreprise est sauvée, sa technologie part', fx: { champ: { id: 'aerostral', fil: 'aeronautique', h: 0.2, owner: 'orient' }, rel: { orient: 0.05, atlantique: -0.05 }, ind: { aeronautique: -0.02 }, grp: { conservateurs: -0.06, ouvriers: -0.03 } } },
        { label: 'Recapitaliser par l’État', hint: '−5 Md€', fx: { money: -5, champ: { id: 'aerostral', h: 0.2, owner: 'etat' }, grp: { ouvriers: 0.04, entrepreneurs: -0.03 } } }
      ] },
    { id: 'plan_urgence', forced: true, title: 'Les marchés ferment la porte', text: 'L’adjudication de dette d’hier a échoué : les investisseurs exigent des garanties immédiates. Sans plan d’urgence, l’État ne pourra plus payer ses fonctionnaires dans trois mois.',
      options: [
        { label: 'Plan de rigueur sur les dépenses', hint: 'Pensions, fonction publique, hôpital −', fx: { pol: { pensions: -0.1, fonction_publique: -0.1, hopital: -0.05 }, grp: { retraites: -0.15, fonctionnaires: -0.2 }, ind: { confiance: -0.02 }, rate: { value: -0.01, turns: 6 } } },
        { label: 'Hausse d’impôts massive', hint: 'TVA et impôt sur le revenu +', fx: { pol: { tva: 0.1, impot_revenu: 0.1 }, grp: { classeMoyenne: -0.15, precaires: -0.1, entrepreneurs: -0.08 }, rate: { value: -0.008, turns: 6 } } },
        { label: 'Appeler l’Union européenne à l’aide', hint: 'Prêt d’urgence, réformes imposées', fx: { rel: { union: 0.1 }, pol: { pensions: -0.1, droit_travail: -0.1 }, ind: { confiance: -0.05 }, rate: { value: -0.02, turns: 10 }, grp: { ouvriers: -0.15, conservateurs: -0.08 } } }] },
    { id: 'choc_petrolier', intl: true, title: 'Choc pétrolier', text: 'Le prix du baril a doublé en un mois. L’inflation menace, les transporteurs bloquent les dépôts.',
      options: [
        { label: 'Baisser les taxes sur le carburant', hint: '−8 Md€, inflation contenue', fx: { money: -8, macro: { infl: -0.01 }, grp: { ruraux: 0.12, ecologistes: -0.1 } } },
        { label: 'Laisser les prix monter', hint: 'Inflation +', fx: { macro: { infl: 0.015 }, grp: { ruraux: -0.12, ouvriers: -0.08 } } }] },
    { id: 'banque_centrale', intl: true, title: 'La banque centrale hausse le ton', text: 'Le gouverneur de la banque centrale critique publiquement vos déficits et laisse entendre une hausse des taux.',
      cond: s => s.macro && s.macro.infl > 0.035,
      options: [
        { label: 'Promettre un retour à l’équilibre', hint: 'Taux plus calmes, rigueur attendue', fx: { macro: { cb: -0.005 }, grp: { entrepreneurs: 0.05, fonctionnaires: -0.05 } } },
        { label: 'Contester son indépendance', hint: 'Défiance des marchés', fx: { rate: { value: 0.006, turns: 6 }, ind: { confiance: -0.02 }, grp: { ouvriers: 0.05 } } }] },
    { id: 'penurie_soignants', intl: true, title: 'Pénurie de soignants', text: 'Les hôpitaux manquent de 40 000 infirmiers et médecins. Les fédérations hospitalières demandent d’ouvrir des visas aux soignants étrangers.',
      options: [
        { label: 'Ouvrir des visas « soignants »', hint: '+30 000 arrivées qualifiées', fx: { mig: { origin: 'sud', channel: 'qual', n: 0.03 }, ind: { sante: 0.02 }, grp: { retraites: 0.08, fonctionnaires: 0.05, conservateurs: -0.05 } } },
        { label: 'Former plutôt que recruter', hint: '−4 Md€, effet lent', fx: { money: -4, grp: { fonctionnaires: 0.08, retraites: -0.05 } } }] },
    { id: 'fuite_cerveaux', intl: true, title: 'La fuite des cerveaux', text: 'Une étude révèle que 30 % des jeunes ingénieurs partent travailler à l’étranger après leurs études.',
      options: [
        { label: 'Plan de retour des talents', hint: '−3 Md€', fx: { money: -3, ind: { innovation: 0.02 }, grp: { jeunes: 0.08, entrepreneurs: 0.05 } } },
        { label: 'Attirer des talents étrangers', hint: '+20 000 arrivées qualifiées', fx: { mig: { origin: 'proche', channel: 'qual', n: 0.02 }, ind: { innovation: 0.02 }, grp: { entrepreneurs: 0.1, conservateurs: -0.05 } } },
        { label: 'Laisser faire', hint: 'Innovation −', fx: { ind: { innovation: -0.02 }, grp: { jeunes: -0.05 } } }] },
    { id: 'saisonniers', intl: true, title: 'Récoltes en péril', text: 'Faute de saisonniers, les fruits pourrissent sur pied. Les agriculteurs réclament des travailleurs étrangers.',
      cond: s => s.ind.emploi > 0.52 || s.ind.agriculture < (s.indStart ? s.indStart.agriculture : 0.48) - 0.02,
      options: [
        { label: 'Visas saisonniers massifs', hint: '+40 000 arrivées peu qualifiées', fx: { mig: { origin: 'sud', channel: 'unsk', n: 0.04 }, grp: { ruraux: 0.12, entrepreneurs: 0.05, ouvriers: -0.05 } } },
        { label: 'Mobiliser les chômeurs', hint: 'Difficile', fx: { ind: { emploi: 0.01 }, grp: { ruraux: -0.12, conservateurs: 0.05 } } }] },
    { id: 'aide_militaire', intl: true, title: 'Demande d’aide militaire', text: 'Un pays allié attaqué vous demande des armes et des munitions.',
      options: [
        { label: 'Envoyer une aide massive', hint: '−5 Md€, alliés +', fx: { money: -5, rel: { union: 0.1, atlantique: 0.12, orient: -0.2 }, grp: { progressistes: 0.05, conservateurs: 0.05 } } },
        { label: 'Aide humanitaire seulement', hint: 'Prudence', fx: { money: -1, rel: { atlantique: -0.05 } } }] },
    { id: 'sommet_climat', intl: true, title: 'Sommet mondial sur le climat', text: 'Les grandes puissances négocient de nouveaux objectifs de réduction des émissions.',
      options: [
        { label: 'Porter un engagement ambitieux', hint: 'Union +, écologistes +', fx: { rel: { union: 0.1, sud: 0.05 }, grp: { ecologistes: 0.2, jeunes: 0.08, entrepreneurs: -0.08 } } },
        { label: 'Engagement minimal', hint: 'Écologistes −', fx: { rel: { union: -0.05 }, grp: { ecologistes: -0.15 } } }] },
    { id: 'contrat_sud', intl: true, title: 'Grand contrat avec les pays émergents', text: 'Les pays émergents veulent acheter vos trains à grande vitesse, contre des transferts de technologie.',
      options: [
        { label: 'Accepter les transferts', hint: 'Emplois +, innovation −', fx: { rel: { sud: 0.15 }, ind: { emploi: 0.01, innovation: -0.01 }, grp: { ouvriers: 0.08 } } },
        { label: 'Refuser', hint: 'Sud −', fx: { rel: { sud: -0.1 } } }] }
  ];

  // ---------------------------------------------------------------------------
  // Succès
  // ---------------------------------------------------------------------------
  const ACHIEVEMENTS = [
    { id: 'reelu', name: 'Reconduit', desc: 'Gagner une élection.', icon: 'ballot' },
    { id: 'trois', name: 'Inamovible', desc: 'Gagner deux élections d’affilée.', icon: 'crown' },
    { id: 'plein_emploi', name: 'Plein emploi', desc: 'Atteindre 70 en emploi.', icon: 'emploi' },
    { id: 'equilibre', name: 'Budget à l’équilibre', desc: 'Afficher un solde positif.', icon: 'budget' },
    { id: 'desendette', name: 'Désendetté', desc: 'Ramener la dette sous 90 % du PIB.', icon: 'piggy' },
    { id: 'vert', name: 'Pays modèle', desc: 'Atteindre 72 en environnement.', icon: 'environnement' },
    { id: 'fidele', name: 'Fidèle à ses idées', desc: 'Aborder une élection avec 80 de cohérence.', icon: 'compass' },
    { id: 'tribun', name: 'Tribun', desc: 'Dépasser 65 % d’intentions de vote.', icon: 'megaphone' },
    { id: 'rescape', name: 'Rescapé', desc: 'Survivre à une motion de censure.', icon: 'shield' },
    { id: 'coalition', name: 'Alliance solide', desc: 'Finir un mandat sans perdre son partenaire.', icon: 'handshake' },
    { id: 'reformateur', name: 'Réformateur', desc: 'Faire adopter 20 lois.', icon: 'laws' },
    { id: 'diplomate', name: 'Diplomate', desc: 'Avoir de bonnes relations (75) avec toutes les puissances.', icon: 'globe' },
    { id: 'debatteur', name: 'Débatteur', desc: 'Remporter nettement le débat télévisé.', icon: 'megaphone' },
    { id: 'primaire', name: 'Patron du parti', desc: 'Battre son rival interne.', icon: 'swords' },
    { id: 'mains_propres', name: 'Mains propres', desc: 'Atteindre 70 en confiance.', icon: 'handshake' },
    { id: 'baby_boom', name: 'Baby-boom', desc: 'Déclencher un baby-boom.', icon: 'natalite' },
    { id: 'referendum', name: 'Le peuple a parlé', desc: 'Gagner un référendum.', icon: 'participation' },
    { id: 'dissolution', name: 'Coup de poker', desc: 'Gagner une élection anticipée.', icon: 'justice' },
    { id: 'sortie', name: 'Sortie par la grande porte', desc: 'Quitter le pouvoir de vous-même avec plus de 50 % dans les sondages.', icon: 'door' },
    { id: 'aaa', name: 'Signature en or', desc: 'Obtenir la note AAA.', icon: 'budget' },
    { id: 'grand_reformateur', name: 'Grand réformateur', desc: 'Faire adopter trois grandes réformes.', icon: 'laws' },
    { id: 'presse', name: 'Chouchou des médias', desc: 'Avoir tous les médias favorables en même temps.', icon: 'journal' }
  ];


  // ---------------------------------------------------------------------------
  // Pays de départ
  //  ind : valeurs de départ des indicateurs (les autres gardent leur défaut)
  //  demo : parts de la population par tranche d'âge (0-19, 20-39, 40-59, 60-79, 80+), population en millions
  // ---------------------------------------------------------------------------
  // Pays jouables : données réelles arrondies (PIB en Md€, dette et déficit en part du PIB), régions, filières, institutions
  // Les régions occupent les huit cases de la carte ; leurs rôles (capitale, bassin industriel, terres agricoles…) restent les mêmes d'un pays à l'autre
  const REG_KEYS = ['capitale', 'nord', 'est', 'ouest', 'vallee', 'littoral', 'sud', 'montagnes'];
  const COUNTRIES = [
    { id: 'france', map: ['....NN....', '...NNCEE..', '.OOOCCEEE.', 'OOOOVVVEE.', '.OOVVVMMM.', '..LLVVMMM.', '..LLSSSMM.', '..LSSSSSM.', '....SS....'], name: 'France', the: 'la France', of: 'de la France', tag: 'Déficits et nucléaire', flag: 'FR', desc: 'Deuxième économie de l’Union : nucléaire, luxe, aéronautique et tourisme. Une dette élevée, des déficits chroniques, une société fracturée.',
      gdp: 2900, debt: 1.13, deficit: 0.055, ind: { confiance: 0.34, logement: 0.36 }, mood: { ruraux: -0.04 }, demo: { pop: 68, ages: [0.23, 0.23, 0.25, 0.21, 0.08] },
      inst: { low: 'Assemblée nationale', high: 'Sénat', cc: 'Conseil constitutionnel', cdc: 'Cour des comptes', chef: 'Premier ministre', capital: 'Paris' },
      pol: {}, lev: { age: 64 }, exp: 0.32, imp: 0.35, eu: 0.15, g7: true,
      regions: [['Île-de-France', 'IDF', 'Paris et sa région : sièges des grandes entreprises, jeunesse diplômée, loyers hors de prix.', 0.18, 6.8, 1.5, 0.05], ['Hauts-de-France', 'Hauts-de-France', 'Vieux bassin ouvrier frappé par les fermetures d’usines.', 0.09, 9.6, 0.6, 0.3], ['Grand Est', 'Grand Est', 'Industrie, frontière allemande, inquiétudes sur la sécurité.', 0.08, 7.6, 0.8, 0.35], ['Bretagne et Pays de la Loire', 'Ouest', 'Classes moyennes, villes moyennes, tradition de modération.', 0.13, 6.0, 1, 0.4], ['Centre et Bourgogne', 'Centre', 'Cœur agricole du pays, villages et bourgs.', 0.09, 7.0, 0.6, 0.7], ['Nouvelle-Aquitaine', 'Aquitaine', 'Côte atlantique, vignobles et retraités, très sensibles à l’environnement.', 0.09, 7.3, 1.2, 0.4], ['Occitanie et Provence', 'Sud', 'Soleil, aéronautique à Toulouse, chômage élevé dans les quartiers.', 0.2, 9.5, 1.2, 0.3], ['Auvergne et Alpes', 'Alpes', 'Massifs, stations de ski, territoires isolés où les services publics ferment.', 0.14, 6.5, 0.8, 0.7]],
      firms: {} },
    { id: 'allemagne', map: ['...LL....', '..LLL.CC.', '.OOOOCCC.', 'NNOOOEEE.', 'NNNVVEEE.', '.NVVVEEM.', '..SVVMMM.', '..SSSMMM.', '..SSSMMM.', '...SS.MM.'], name: 'Allemagne', the: 'l’Allemagne', of: 'de l’Allemagne', tag: 'Industrie et rigueur', flag: 'DE', desc: 'Première économie de l’Union : automobile, machines, chimie. Peu de dette mais une énergie chère depuis la sortie du nucléaire, une industrie bousculée et une population vieillissante.',
      gdp: 4300, debt: 0.63, deficit: 0.025, ind: { industrie: 0.55, automobile: 0.6, exportations: 0.6, competitivite: 0.55, energie: 0.38, natalite: 0.32, innovation: 0.55, infrastructures: 0.42, tech: 0.4, emploi: 0.55, economie: 0.44, confiance: 0.4 }, mood: { retraites: 0.03 }, demo: { pop: 84, ages: [0.19, 0.23, 0.27, 0.24, 0.07] },
      inst: { low: 'Bundestag', high: 'Bundesrat', cc: 'Cour constitutionnelle fédérale', cdc: 'Cour fédérale des comptes', chef: 'Chancelier', capital: 'Berlin' },
      pol: { nucleaire: 0, renouvelables: 55, tva: 19, impot_societes: 30, taxe_carbone: 55, salaire_minimum: 1600, pensions: 1450, impot_fortune: 0 }, lev: { age: 67, prisons: 72000, proportionnelle: 100, regle_or: 1, etat_energie: 10, taxe_numerique: 0, abattement: 400 }, exp: 0.45, imp: 0.4, eu: 0.19, g7: true,
      regions: [['Berlin et Brandebourg', 'Berlin', 'La capitale jeune et créative : jeunes pousses, administrations, loyers qui flambent.', 0.09, 8.5, 1.5, 0.2], ['Rhénanie-du-Nord–Westphalie', 'Ruhr', 'L’ancien cœur du charbon et de l’acier, en reconversion difficile.', 0.22, 7.5, 0.8, 0.2], ['Saxe et Thuringe', 'Saxe', 'L’ex-RDA : industrie relancée, défiance envers Berlin, vote protestataire.', 0.1, 6.5, 0.6, 0.45], ['Basse-Saxe et Brême', 'Basse-Saxe', 'Terre de l’automobile autour de Wolfsbourg, agriculture intensive.', 0.11, 5.8, 0.8, 0.45], ['Hesse et Rhénanie-Palatinat', 'Hesse', 'Francfort et sa place financière, vignobles de la Moselle.', 0.12, 5.3, 1.2, 0.35], ['Hambourg et Schleswig-Holstein', 'Hambourg', 'Le grand port, l’aéronautique, l’éolien en mer.', 0.06, 6.8, 1.3, 0.3], ['Bade-Wurtemberg', 'Bade-Wurt.', 'Les géants de l’automobile et de la machine-outil, presque au plein emploi.', 0.14, 4.0, 1.3, 0.3], ['Bavière', 'Bavière', 'Prospère et conservatrice : Munich, les Alpes, l’industrie de pointe.', 0.16, 3.7, 1.4, 0.45]],
      jobs: { agriculture: 0.55, industrie: 5.0, automobile: 0.8, aeronautique: 0.12, pharma: 0.15, energie: 0.3, btp: 2.5, tourisme: 2.4, numerique: 1.4, finance: 1.0, public: 5.2, services: 25.6 },
      secReg: { automobile: [0.02, 0.1, 0.1, 0.25, 0.06, 0.02, 0.27, 0.18], aeronautique: [0.05, 0.03, 0.04, 0.05, 0.04, 0.5, 0.09, 0.2], industrie: [0.04, 0.25, 0.12, 0.09, 0.1, 0.05, 0.18, 0.17], finance: [0.1, 0.18, 0.05, 0.07, 0.38, 0.08, 0.07, 0.07], numerique: [0.25, 0.15, 0.05, 0.05, 0.1, 0.1, 0.1, 0.2], tourisme: [0.12, 0.15, 0.08, 0.08, 0.08, 0.14, 0.13, 0.22], agriculture: [0.04, 0.1, 0.15, 0.25, 0.12, 0.1, 0.1, 0.14], energie: [0.08, 0.3, 0.15, 0.1, 0.07, 0.12, 0.08, 0.1], pharma: [0.15, 0.15, 0.05, 0.05, 0.25, 0.05, 0.15, 0.15] },
      trade: { automobile: 4, industrie: 1.3, aeronautique: 0.5, tourisme: 0.5, agri: 0.6 },
      firms: { voltia: ['Rheinstrom', 'Producteur d’électricité au charbon, au gaz et à l’éolien, en pleine transition.'], mecanor: ['Autowerk', 'Constructeur automobile géant, usines en Basse-Saxe et en Bade-Wurtemberg.'], hexabank: ['Hansebank', 'Grande banque de Francfort, exposée à l’industrie.'], luxea: ['Sportwerk', 'Articles de sport et mode, présents dans le monde entier.'], agrimonde: ['Agrarwerk', 'Géant de l’agroalimentaire et de la chimie agricole.'], numeris: ['Datenwerk', 'Éditeur de logiciels d’entreprise et d’intelligence artificielle.'], forges: ['Ruhrstahl', 'Aciers de la Ruhr, gros consommateur d’énergie.'], pharmavie: ['Pharmawerk', 'Laboratoire de médicaments et de vaccins.'], batir: ['Baukonzern', 'Groupe de construction et de travaux publics.'], rhein: ['Euro Chimie', 'Sites chimiques d’un groupe d’un autre pays de l’Union.'] } },
    { id: 'italie', map: ['NNOOOEE..', 'NNOOOEEE.', '.NVVVVE..', '..VVVV...', '...VCC...', '....CCSS.', '.L...SSSS', '.L...MMS.', '.L....M..', '...LLLM..', '....LL...'], name: 'Italie', the: 'l’Italie', of: 'de l’Italie', tag: 'Dette et stagnation', flag: 'IT', desc: 'Troisième économie de l’Union : PME exportatrices du Nord, luxe, tourisme et agroalimentaire. Une dette écrasante, une croissance faible, un Sud qui décroche et la natalité la plus basse d’Europe.',
      gdp: 2100, debt: 1.37, deficit: 0.034, ind: { economie: 0.42, emploi: 0.46, tourisme: 0.65, industrie: 0.5, agriculture: 0.55, natalite: 0.22, confiance: 0.3, egalite: 0.4, innovation: 0.42, education: 0.45 }, mood: { jeunes: -0.04 }, demo: { pop: 59, ages: [0.17, 0.21, 0.28, 0.25, 0.09] },
      inst: { low: 'Chambre des députés', high: 'Sénat', cc: 'Cour constitutionnelle', cdc: 'Cour des comptes', chef: 'Président du Conseil', capital: 'Rome' },
      pol: { nucleaire: 0, renouvelables: 45, tva: 22, impot_societes: 24, impot_revenu: 43, taxe_carbone: 30, salaire_minimum: 1150, pensions: 1600, impot_fortune: 0.2, defense: 1.5 }, lev: { age: 67, prisons: 51000, proportionnelle: 50, etat_energie: 30, abattement: 1000 }, exp: 0.33, imp: 0.31, eu: 0.13, g7: true,
      regions: [['Latium', 'Rome', 'Rome : ministères, tourisme, une administration tentaculaire.', 0.1, 8.0, 1.4, 0.15], ['Piémont et Ligurie', 'Piémont', 'Turin et Gênes : l’automobile et les chantiers navals d’hier.', 0.1, 6.5, 0.8, 0.3], ['Vénétie et Frioul', 'Vénétie', 'Des milliers de PME exportatrices, une méfiance envers Rome.', 0.1, 4.2, 0.9, 0.4], ['Lombardie', 'Lombardie', 'Milan, la finance et la mode : le moteur économique du pays.', 0.17, 4.5, 1.4, 0.2], ['Émilie-Romagne et Toscane', 'Émilie', 'Agroalimentaire, moteurs de luxe, villes d’art.', 0.14, 5.0, 1.1, 0.45], ['Sicile et Sardaigne', 'Îles', 'Îles touristiques, chômage massif, exode des jeunes.', 0.14, 14.0, 0.8, 0.5], ['Campanie et Pouilles', 'Naples', 'Le Mezzogiorno : Naples, l’aéronautique, un chômage des jeunes record.', 0.17, 15.0, 0.9, 0.35], ['Abruzzes, Calabre et Basilicate', 'Calabre', 'Villages qui se vident, séismes, services publics qui ferment.', 0.08, 12.0, 0.7, 0.8]],
      jobs: { agriculture: 0.9, industrie: 3.2, automobile: 0.27, aeronautique: 0.1, pharma: 0.07, energie: 0.15, btp: 1.5, tourisme: 2.8, numerique: 0.6, finance: 0.55, public: 3.2, services: 10.2 },
      secReg: { automobile: [0.03, 0.4, 0.08, 0.1, 0.15, 0.02, 0.1, 0.12], aeronautique: [0.15, 0.3, 0.05, 0.25, 0.05, 0.02, 0.18, 0], finance: [0.2, 0.08, 0.08, 0.5, 0.08, 0.02, 0.03, 0.01], industrie: [0.05, 0.15, 0.25, 0.25, 0.15, 0.03, 0.08, 0.04], tourisme: [0.18, 0.08, 0.15, 0.1, 0.18, 0.15, 0.12, 0.04], agriculture: [0.05, 0.08, 0.12, 0.12, 0.2, 0.18, 0.15, 0.1], numerique: [0.2, 0.08, 0.1, 0.45, 0.08, 0.03, 0.05, 0.01], pharma: [0.3, 0.05, 0.1, 0.35, 0.15, 0.02, 0.02, 0.01] },
      trade: { industrie: 1.4, tourisme: 1.4, aeronautique: 0.4, automobile: 0.5, agri: 1.2 },
      firms: { voltia: ['Energia Italiana', 'Grand groupe d’électricité et de gaz, l’État au capital.'], mecanor: ['Torino Motori', 'Constructeur automobile historique de Turin.'], aerostral: ['Aerospazio', 'Hélicoptères, défense et espace, entre Turin, Varèse et Naples.'], hexabank: ['Banca Italica', 'Grande banque milanaise, gavée de dette publique.'], luxea: ['Moda Milano', 'Maison de luxe et de prêt-à-porter milanaise.'], agrimonde: ['Gusto Italia', 'Pâtes, café, chocolat : l’agroalimentaire qui exporte.'], numeris: ['Algoritmo', 'Jeune champion milanais de l’intelligence artificielle.'], forges: ['Acciaierie del Nord', 'Aciéries du Nord, grosses consommatrices d’énergie.'], pharmavie: ['Farmavita', 'Laboratoire de médicaments génériques et de vaccins.'], batir: ['Costruzioni Unite', 'Groupe de construction et de grands chantiers.'] } },
    { id: 'espagne', map: ['OONNNMME.', 'OOONNMMEE', 'OOOOMMMEE', 'VVOCCMMLE', 'VVVCCVLL.', 'VVVVVVLL.', 'SSSSSSL..', '.SSSSSS..'], name: 'Espagne', the: 'l’Espagne', of: 'de l’Espagne', tag: 'Croissance et chômage', flag: 'ES', desc: 'Quatrième économie de l’Union : tourisme, agriculture, automobile et solaire. Une croissance vive mais un chômage encore massif, une crise du logement et des régions qui veulent plus d’autonomie.',
      gdp: 1500, debt: 1.02, deficit: 0.032, ind: { economie: 0.56, emploi: 0.34, tourisme: 0.7, agriculture: 0.55, logement: 0.3, natalite: 0.24, renouvelables: 0.5, cohesion: 0.42, competitivite: 0.48 }, mood: { jeunes: -0.05, precaires: -0.03 }, demo: { pop: 48.6, ages: [0.19, 0.24, 0.31, 0.2, 0.06] },
      inst: { low: 'Congrès des députés', high: 'Sénat', cc: 'Tribunal constitutionnel', cdc: 'Cour des comptes', chef: 'Président du gouvernement', capital: 'Madrid' },
      pol: { nucleaire: 20, renouvelables: 55, tva: 21, impot_revenu: 47, taxe_carbone: 30, salaire_minimum: 1150, pensions: 1300, impot_fortune: 1.0, defense: 1.3 }, lev: { age: 66, prisons: 75000, proportionnelle: 100, etat_energie: 5, abattement: 400 }, exp: 0.36, imp: 0.34, eu: 0.11, g7: false,
      regions: [['Madrid', 'Madrid', 'La capitale : sièges sociaux, finance, une croissance sans fin.', 0.15, 9.5, 1.5, 0.1], ['Asturies et Pays basque', 'Pays basque', 'Mines et sidérurgie d’hier, industrie basque de pointe aujourd’hui.', 0.08, 8.0, 0.9, 0.3], ['Catalogne', 'Catalogne', 'Barcelone, l’industrie, le tourisme et la tentation de l’indépendance.', 0.17, 9.0, 1.3, 0.25], ['Galice et Castille-et-León', 'Galice', 'Terres vieillissantes, pêche, usines automobiles de Vigo et Valladolid.', 0.1, 9.5, 0.7, 0.55], ['Castille-La Manche et Estrémadure', 'Meseta', 'La Meseta agricole, villages dépeuplés : l’Espagne vide.', 0.08, 15.0, 0.6, 0.8], ['Valence et Baléares', 'Valence', 'Plages, tourisme de masse, agrumes et logements hors de prix.', 0.14, 12.0, 1.3, 0.3], ['Andalousie', 'Andalousie', 'Soleil, tourisme et agriculture sous serre, le chômage le plus élevé du pays.', 0.18, 17.0, 1.0, 0.4], ['Aragon, Navarre et La Rioja', 'Aragon', 'Industrie et vignobles, villages des Pyrénées qui se vident.', 0.1, 7.5, 0.8, 0.6]],
      jobs: { agriculture: 0.8, industrie: 1.9, automobile: 0.3, aeronautique: 0.05, pharma: 0.06, energie: 0.1, btp: 1.4, tourisme: 3.0, numerique: 0.6, finance: 0.4, public: 3.3, services: 9.6 },
      secReg: { automobile: [0.08, 0.1, 0.3, 0.2, 0.04, 0.08, 0.05, 0.15], aeronautique: [0.4, 0.05, 0.1, 0.02, 0.02, 0.01, 0.4, 0], tourisme: [0.08, 0.05, 0.22, 0.05, 0.03, 0.3, 0.25, 0.02], agriculture: [0.02, 0.06, 0.1, 0.15, 0.22, 0.15, 0.25, 0.05], finance: [0.45, 0.15, 0.2, 0.04, 0.02, 0.07, 0.05, 0.02], industrie: [0.12, 0.2, 0.28, 0.1, 0.05, 0.12, 0.08, 0.05], numerique: [0.45, 0.08, 0.3, 0.03, 0.01, 0.08, 0.04, 0.01], energie: [0.15, 0.15, 0.15, 0.15, 0.15, 0.08, 0.12, 0.05] },
      trade: { tourisme: 2, agri: 1.4, automobile: 1.3, aeronautique: 0.3, industrie: 0.8 },
      firms: { voltia: ['Ibérica Energía', 'Géant de l’électricité, champion mondial de l’éolien et du solaire.'], mecanor: ['Motores Ibéricos', 'Constructeur automobile, usines en Catalogne et en Navarre.'], aerostral: ['Aeroespacial Hispania', 'Avions militaires et satellites, entre Madrid et Séville.'], hexabank: ['Banco Hispano', 'Première banque du pays, présente en Amérique latine.'], luxea: ['Moda Ibérica', 'Géant mondial du prêt-à-porter.'], agrimonde: ['Huerta Global', 'Fruits, légumes et huile d’olive pour toute l’Europe.'], numeris: ['Algoritmia', 'Jeune pépite barcelonaise de l’intelligence artificielle.'], forges: ['Aceros del Norte', 'Aciéries du Pays basque.'], pharmavie: ['Farmacia Vida', 'Laboratoire de médicaments et de plasma sanguin.'], batir: ['Construcciones Unidas', 'Bâtisseur d’autoroutes et d’aéroports dans le monde entier.'] } }
  ];
  // Les voisins, vus depuis le pays que vous gouvernez
  const REAL_NB = {
    france: { name: 'France', union: true, trade: 0.17, eco: 0.5, elec: 0.12, migr: 0.5, tax: 0.3, euw: 0.15, gdp: 2900, ideo: { econ: 0, social: 0, eco: 0.2 }, desc: 'Deuxième économie de l’Union : nucléaire exportateur d’électricité, luxe, aéronautique. Une dette élevée et des déficits chroniques.' },
    allemagne: { name: 'Allemagne', union: true, trade: 0.2, eco: 0.52, elec: -0.1, migr: 0.5, tax: 0.3, euw: 0.19, gdp: 4300, ideo: { econ: 0.3, social: 0, eco: 0.3 }, desc: 'Première économie de l’Union, puissance industrielle exportatrice attachée à la rigueur. Sans nucléaire, elle importe de l’électricité.' },
    italie: { name: 'Italie', union: true, trade: 0.1, eco: 0.44, elec: -0.06, migr: 0.6, tax: 0.27, euw: 0.13, gdp: 2100, ideo: { econ: 0.1, social: 0.4, eco: 0 }, desc: 'Très endettée, aux gouvernements changeants, porte d’entrée des migrations par la Méditerranée.' },
    espagne: { name: 'Espagne', union: true, trade: 0.08, eco: 0.5, elec: 0.03, migr: 0.4, tax: 0.25, euw: 0.11, gdp: 1500, ideo: { econ: -0.2, social: -0.2, eco: 0.4 }, desc: 'Croissance vive : tourisme, agriculture et solaire en plein essor, chômage encore élevé.' },
    royaumeuni: { name: 'Royaume-Uni', union: false, trade: 0.07, eco: 0.5, elec: -0.03, migr: 0.7, tax: 0.25, euw: 0, gdp: 3200, ideo: { econ: 0.6, social: 0.2, eco: 0 }, desc: 'Sorti de l’Union : la place financière de Londres, des migrants qui tentent la traversée de la Manche, des accords commerciaux à renégocier.' }
  };
  const REAL_WORLD = [
    { id: 'usa', name: 'États-Unis', gdp: 26000, g: 0.02 }, { id: 'chine', name: 'Chine', gdp: 17000, g: 0.042 }, { id: 'japon', name: 'Japon', gdp: 3900, g: 0.008 }, { id: 'inde', name: 'Inde', gdp: 3600, g: 0.062 },
    { id: 'bresil', name: 'Brésil', gdp: 2000, g: 0.022 }, { id: 'canada', name: 'Canada', gdp: 1950, g: 0.017 }, { id: 'russie', name: 'Russie', gdp: 1900, g: 0.012 }, { id: 'mexique', name: 'Mexique', gdp: 1700, g: 0.02 },
    { id: 'coree', name: 'Corée du Sud', gdp: 1600, g: 0.022 }, { id: 'australie', name: 'Australie', gdp: 1600, g: 0.022 }, { id: 'paysbas', name: 'Pays-Bas', gdp: 1050, g: 0.015 }
  ];


  // ---------------------------------------------------------------------------
  // Immigration : filières et origines
  //  dist : écart de langue et de repères avec le pays — plus il est grand, plus l'intégration demande de temps
  // ---------------------------------------------------------------------------
  const ORIGINS = [
    { id: 'proche', name: 'Union européenne', dist: 0.2, desc: 'Pays voisins, langues proches, diplômes reconnus, libre circulation.' },
    { id: 'sud', name: 'Pays du Sud', dist: 0.6, desc: 'Liens historiques et linguistiques, migration surtout économique et familiale.' },
    { id: 'loin', name: 'Pays lointains et zones de conflit', dist: 1.0, desc: 'Réfugiés et migrants venus de loin : langue et repères à acquérir, intégration plus longue.' }
  ];
  const CHANNELS = [
    { id: 'qual', name: 'Travail qualifié', desc: 'Ingénieurs, soignants, chercheurs. S’intègrent vite, soutiennent innovation et recettes fiscales.' },
    { id: 'unsk', name: 'Travail peu qualifié', desc: 'Bâtiment, agriculture, services. Comblent des pénuries, mais pèsent sur les bas salaires.' },
    { id: 'hum', name: 'Famille et asile', desc: 'Regroupement familial et réfugiés. Coûtent au départ, s’intègrent lentement, rajeunissent la population.' }
  ];

  // ---------------------------------------------------------------------------
  // Effets régionaux des politiques (par niveau de 100 %) : la même mesure ne touche pas tout le pays de la même façon
  // ---------------------------------------------------------------------------
  const REG_FX = {
    taxe_carbone: { vallee: -0.12, montagnes: -0.10, est: -0.05, capitale: 0.04 },
    transports: { capitale: 0.06, littoral: 0.03, vallee: -0.02, montagnes: -0.02 },
    agriculture: { vallee: 0.14, montagnes: 0.06, ouest: 0.05, capitale: -0.03 },
    hopital: { montagnes: 0.07, vallee: 0.06, nord: 0.03 },
    infrastructures: { montagnes: 0.07, vallee: 0.05, nord: 0.04 },
    renouvelables: { littoral: -0.04, vallee: -0.03, capitale: 0.03 },
    normes_env: { vallee: -0.07, nord: -0.05, littoral: 0.05 },
    aides_entreprises: { nord: 0.05, est: 0.04, capitale: 0.02 },
    protectionnisme: { nord: 0.09, est: 0.06, vallee: 0.04, capitale: -0.06 },
    logement_social: { capitale: 0.07, sud: 0.03 },
    loyers: { capitale: 0.09, littoral: 0.03, sud: 0.03 },
    nationalisations: { nord: 0.07, est: 0.03 },
    universites: { capitale: 0.05, ouest: 0.02 },
    recherche: { capitale: 0.05 },
    numerique: { capitale: 0.03, montagnes: -0.03, vallee: -0.02 },
    immigration: { est: 0.05, sud: 0.04, capitale: -0.05 },
    police: { sud: 0.04, est: 0.03, capitale: -0.02 },
    fonction_publique: { montagnes: 0.05, vallee: 0.04, nord: 0.02 },
    nucleaire: { est: 0.04, vallee: 0.02, littoral: -0.02 },
    ecoles: { montagnes: 0.03, vallee: 0.03 },
    asile: { capitale: 0.03, est: -0.04, sud: -0.03 }
  };
  POLICIES.forEach(p => { p.reg = REG_FX[p.id] || null; });


  // ---------------------------------------------------------------------------
  // Chaque mesure se règle dans une vraie unité : [valeur au niveau 0, valeur au niveau 1, pas, unité, libellé]
  // ---------------------------------------------------------------------------
  const UNITS = {
    impot_revenu: [0, 90, 1, ' %', 'Taux de la tranche supérieure'],
    impot_societes: [0, 50, 0.5, ' %', 'Taux de l’impôt sur les bénéfices'],
    tva: [0, 100 / 3, 0.5, ' %', 'Taux normal de TVA'],
    taxe_carbone: [0, 225, 5, ' €/t', 'Prix de la tonne de CO₂'],
    impot_fortune: [0, 2.5, 0.05, ' %', 'Taux annuel sur les grands patrimoines'],
    protectionnisme: [0, 20, 0.5, ' %', 'Droit de douane moyen'],
    salaire_minimum: [0, 2800, 25, ' € net', 'Salaire minimum mensuel'],
    droit_travail: [0, 0.5, 0.025, ' mois/an', 'Indemnité légale de licenciement (par année d’ancienneté)'],
    temps_travail: [35, 28, 0.5, ' h', 'Durée légale du travail par semaine'],
    aides_entreprises: [0, 45, 1, ' Md€/an', 'Aides et allègements de charges'],
    recherche: [0, 30, 0.5, ' Md€/an', 'Budget de la recherche publique'],
    infrastructures: [0, 50, 1, ' Md€/an', 'Investissement public'],
    agriculture: [0, 15, 0.5, ' Md€/an', 'Aides agricoles'],
    nationalisations: [0, 50, 1, ' %', 'Part de l’industrie détenue par l’État'],
    chomage: [0, 100, 1, ' %', 'Taux de remplacement du salaire'],
    pensions: [0, 2500, 25, ' €/mois', 'Pension moyenne'],
    revenu_base: [0, 400, 10, ' €/mois', 'Montant versé à chaque adulte'],
    logement_social: [0, 250000, 5000, ' logements/an', 'Logements sociaux construits'],
    loyers: [0, 100, 5, ' %', 'Part des loyers encadrés'],
    integration: [0, 1000, 25, ' h', 'Cours de langue et de citoyenneté par arrivant'],
    allocations_familiales: [0, 350, 5, ' €/mois', 'Allocation par enfant'],
    creches: [40, 100, 1, ' places', 'Places pour 100 enfants de moins de 3 ans'],
    conge_parental: [10, 70, 1, ' semaines', 'Congé de naissance indemnisé'],
    hopital: [0, 120, 1, ' Md€/an', 'Budget de l’hôpital public'],
    prevention: [0, 10, 0.25, ' Md€/an', 'Budget de la prévention et de la santé mentale'],
    ecoles: [32, 16, 0.5, ' élèves', 'Élèves par classe'],
    universites: [0, 25, 0.5, ' k€', 'Dépense par étudiant et par an'],
    police: [0, 500000, 5000, ' agents', 'Policiers et gendarmes'],
    surveillance: [0, 40000, 500, ' agents', 'Agents du renseignement'],
    justice: [0, 25, 0.5, ' juges', 'Magistrats pour 100 000 habitants'],
    reinsertion: [0, 100, 5, ' %', 'Part des peines alternatives à la prison'],
    immigration: [0, 100, 5, ' %', 'Expulsions effectivement exécutées'],
    immig_selection: [0, 100, 5, ' %', 'Part des visas de travail attribués sur critères'],
    asile: [0, 80, 1, ' %', 'Taux d’acceptation des demandes d’asile'],
    severite_penale: [0, 24, 0.5, ' mois', 'Durée moyenne des peines de prison'],
    renouvelables: [0, 100, 1, ' %', 'Part des renouvelables dans l’électricité'],
    nucleaire: [0, 100, 1, ' %', 'Part du nucléaire dans l’électricité'],
    transports: [0, 30, 0.5, ' Md€/an', 'Budget des transports publics'],
    normes_env: [180, 0, 5, ' g CO₂/km', 'Émissions autorisées des voitures neuves'],
    anticorruption: [0, 3, 0.05, ' Md€/an', 'Budget des autorités de contrôle'],
    participation: [0, 10, 1, ' /an', 'Conventions citoyennes par an'],
    fonction_publique: [0, 9.5, 0.05, ' M', 'Agents publics (millions)'],
    urbanisme: [70000, 1000000, 10000, ' permis/an', 'Permis de construire délivrés'],
    automobile: [0, 6, 0.1, ' Md€/an', 'Aides à la filière automobile'],
    tourisme: [0, 3, 0.1, ' Md€/an', 'Promotion et accueil touristique'],
    tech: [0, 10, 0.1, ' Md€/an', 'Plan numérique et IA'],
    apprentissage: [200000, 1200000, 10000, ' apprentis', 'Apprentis formés'],
    pharma: [10, 90, 1, ' %', 'Médicaments essentiels produits dans le pays'],
    defense: [0, 5, 0.05, ' % du PIB', 'Budget de la défense'],
    adaptation: [0, 10, 0.1, ' Md€/an', 'Adaptation au climat'],
    finance: [4, 20, 0.5, ' %', 'Fonds propres exigés des banques'],
    dette: [2, 15, 0.5, ' ans', 'Durée moyenne de la dette'],
    startups: [0, 10, 0.1, ' Md€/an', 'Fonds public de capital-risque'],
    dependance: [0, 1000000, 10000, ' places', 'Places en établissement et à domicile'],
    bourses: [0, 100, 1, ' %', 'Étudiants boursiers'],
    culture: [0, 25, 0.5, ' Md€/an', 'Budget de la culture'],
    fraude: [0, 60000, 1000, ' agents', 'Contrôleurs du fisc et des prestations'],
    aide_developpement: [0, 1, 0.01, ' % du revenu national', 'Aide au développement'],
    numerique: [0, 100, 1, ' %', 'Démarches faisables en ligne']
  };
  // effets des mesures sur les nouveaux indicateurs (par niveau, comme fx)
  const EXTRA_FX = {
    impot_revenu: { pouvoir_achat: -0.06 }, tva: { pouvoir_achat: -0.15 }, taxe_carbone: { pouvoir_achat: -0.10, energie: -0.10, competitivite: -0.04, industrie: -0.05, agriculture: -0.04 },
    salaire_minimum: { pouvoir_achat: 0.15, competitivite: -0.08 }, chomage: { pouvoir_achat: 0.04 }, pensions: { pouvoir_achat: 0.06 }, revenu_base: { pouvoir_achat: 0.20 },
    logement_social: { pouvoir_achat: 0.03 }, loyers: { pouvoir_achat: 0.10 }, allocations_familiales: { pouvoir_achat: 0.08 }, transports: { pouvoir_achat: 0.03 },
    protectionnisme: { pouvoir_achat: -0.06, competitivite: -0.04, industrie: 0.12, agriculture: 0.08 }, normes_env: { pouvoir_achat: -0.04, energie: -0.03, competitivite: -0.06, industrie: -0.05, agriculture: -0.06 },
    temps_travail: { pouvoir_achat: -0.02, competitivite: -0.10 }, nucleaire: { energie: 0.25 }, renouvelables: { energie: 0.05 }, nationalisations: { energie: 0.03, industrie: 0.10 },
    infrastructures: { energie: 0.04 }, impot_societes: { competitivite: -0.10, industrie: -0.05 }, droit_travail: { competitivite: -0.08 }, aides_entreprises: { competitivite: 0.15, industrie: 0.08 },
    recherche: { competitivite: 0.06, industrie: 0.03 }, numerique: { competitivite: 0.05 }, universites: { competitivite: 0.04 }, agriculture: { agriculture: 0.25 }
  };
  const EXTRA_FX2 = {
    impot_societes: { exportations: -0.03, entreprises: -0.07 }, aides_entreprises: { exportations: 0.04, automobile: 0.04, entreprises: 0.06 }, protectionnisme: { exportations: -0.15, automobile: 0.08 },
    salaire_minimum: { exportations: -0.03, automobile: -0.02, entreprises: -0.03 }, recherche: { exportations: 0.02, entreprises: 0.05 }, normes_env: { automobile: -0.12 }, taxe_carbone: { automobile: -0.06 },
    nationalisations: { automobile: 0.03 }, droit_travail: { automobile: -0.03, entreprises: -0.08 }, universites: { entreprises: 0.04 }, numerique: { entreprises: 0.06 },
    impot_fortune: { entreprises: -0.04 }, revenu_base: { entreprises: 0.03 }, temps_travail: { entreprises: -0.03 }
  };
  const EXTRA_FX3 = {
    transports: { tourisme: 0.04 }, infrastructures: { tourisme: 0.03, climat: 0.05 }, protectionnisme: { tourisme: -0.02 }, police: { tourisme: 0.02 },
    numerique: { tech: 0.10 }, universites: { tech: 0.06, mobilite: 0.05 }, recherche: { tech: 0.04, aeronautique: 0.04, medicaments: 0.04 }, startups: { tech: 0.05 },
    aides_entreprises: { aeronautique: 0.03 }, nationalisations: { aeronautique: 0.02 }, impot_societes: { medicaments: -0.04 },
    normes_env: { climat: 0.05 }, renouvelables: { climat: 0.02 }, urbanisme: { climat: -0.05 }, agriculture: { climat: 0.03 },
    ecoles: { mobilite: 0.10 }, creches: { mobilite: 0.06 }, allocations_familiales: { mobilite: 0.03 }, logement_social: { mobilite: 0.04 }, impot_fortune: { mobilite: 0.03 }
  };
  // risques de censure par le Conseil constitutionnel (niveau au-delà / en deçà duquel la loi est fragile)
  const CC_RISK = {
    impot_revenu: { above: 0.84, text: 'un taux supérieur à 75 % est jugé confiscatoire' },
    impot_fortune: { above: 0.8, text: 'un impôt sur le capital au-delà de 2 % par an est jugé confiscatoire' },
    asile: { below: 0.12, text: 'le droit d’asile figure dans le préambule de la Constitution' },
    surveillance: { above: 0.75, text: 'une surveillance de masse porte atteinte à la vie privée' },
    severite_penale: { above: 0.85, text: 'des peines aussi lourdes heurtent le principe de proportionnalité' },
    immigration: { above: 0.9, text: 'des expulsions systématiques négligent le droit à la vie familiale' }
  };

  // ---------------------------------------------------------------------------
  // Réglages supplémentaires de certaines mesures. Les effets sont donnés par unité de la valeur.
  //  money : Md€/an (+ = économie ou recette). pensions : variation relative du coût des pensions.
  //  span : ampleur d'un « grand » changement (vote et capital). pc : capital pour un span.
  //  opts : réglage à choix (refonte) ; years : durée de la transition ; trans : surcoût annuel du double régime.
  //  scaleHost : les effets suivent le niveau de la mesure principale.
  // ---------------------------------------------------------------------------
  const LEVERS = [
    // Retraites
    { id: 'age', host: 'pensions', name: 'Âge légal de départ', min: 60, max: 67, step: 1, start: 62, unit: ' ans', span: 3, pc: 10, lag: 0.3, axis: { econ: 0.8 },
      desc: 'Chaque année de plus fait travailler les seniors plus longtemps et allège la facture des pensions.',
      pensions: -0.035, fx: { emploi: 0.006, economie: 0.005 }, grp: { ouvriers: -0.10, fonctionnaires: -0.07, classeMoyenne: -0.06, familles: -0.03, precaires: -0.04, retraites: -0.02, progressistes: -0.03, entrepreneurs: 0.03, jeunes: -0.01 } },
    { id: 'duree', host: 'pensions', name: 'Durée de cotisation pour le taux plein', min: 40, max: 45, step: 0.5, start: 43, unit: ' ans', span: 2, pc: 7, lag: 0.3, axis: { econ: 0.6 },
      desc: 'Plus longue, elle réduit les pensions des carrières incomplètes, souvent les femmes et les précaires.',
      pensions: -0.015, fx: { egalite: -0.006 }, grp: { ouvriers: -0.03, precaires: -0.03, progressistes: -0.02, entrepreneurs: 0.015 } },
    { id: 'cotisations', host: 'pensions', name: 'Cotisations retraite', min: -3, max: 3, step: 0.5, start: 0, unit: ' pt', signed: true, span: 3, pc: 9, lag: 0.5, axis: { econ: -0.6 },
      desc: 'Plus de cotisations financent les pensions mais pèsent sur les salaires et les entreprises.',
      money: 9, fx: { economie: -0.01, emploi: -0.007, competitivite: -0.012, pouvoir_achat: -0.008 }, grp: { entrepreneurs: -0.06, ouvriers: -0.03, classeMoyenne: -0.03, retraites: 0.02 } },
    { id: 'indexation', host: 'pensions', name: 'Revalorisation (part de l’inflation)', min: 0, max: 100, step: 10, start: 100, unit: ' %', span: 50, pc: 10, lag: 1, axis: { econ: -0.5 },
      desc: 'Sous 100 %, les pensions perdent chaque année du pouvoir d’achat. L’économie grandit avec l’inflation et la perte ne se rattrape pas.',
      erosion: true, grp: { retraites: 0.002 } },
    { id: 'regime', host: 'pensions', name: 'Architecture du système', min: 0, max: 2, step: 1, start: 0, span: 1, pc: 14, lag: 1, axis: {},
      desc: 'Une refonte structurelle : plusieurs années de transition avec deux systèmes à financer en même temps. Elle peut être abandonnée en route.',
      opts: [
        { name: 'Régimes actuels', desc: 'Une quarantaine de caisses aux règles différentes.' },
        { name: 'Régime universel par points', desc: 'Une seule caisse, des droits en points : plus lisible et pilotable. Les régimes spéciaux disparaissent.', years: 6, trans: 5,
          pensions: -0.04, fx: { egalite: 0.03, confiance: 0.02 }, grp: { fonctionnaires: -0.25, retraites: -0.06, jeunes: 0.06, entrepreneurs: 0.04 }, axis: { econ: 0.2, social: -0.2 } },
        { name: 'Capitalisation partielle', desc: 'Une part des cotisations placée en fonds de pension : rendement de marché, risque de marché. Il faut payer les retraités actuels et épargner pour les futurs.', years: 8, trans: 14,
          pensions: -0.08, fx: { economie: 0.03, innovation: 0.02, egalite: -0.04 }, grp: { entrepreneurs: 0.15, ouvriers: -0.10, retraites: -0.05, progressistes: -0.08, fonctionnaires: -0.08 }, axis: { econ: 0.9 } }
      ] },
    // Allocations chômage
    { id: 'duree_chomage', host: 'chomage', name: 'Durée maximale d’indemnisation', min: 6, max: 36, step: 3, start: 18, unit: ' mois', span: 12, pc: 7, lag: 0.5, axis: { econ: -0.5 },
      desc: 'Plus courte, elle pousse à reprendre un emploi vite, quitte à en accepter un moins bon.',
      money: -0.8, fx: { emploi: -0.0025, egalite: 0.0015, pouvoir_achat: 0.001 }, grp: { precaires: 0.006, ouvriers: 0.003, entrepreneurs: -0.003 } },
    // Droit du travail
    { id: 'indemnites', host: 'droit_travail', name: 'Barème plafonné aux prud’hommes', toggle: true, min: 0, max: 1, step: 1, start: 0, span: 1, pc: 9, lag: 0.4, axis: { econ: 0.9 },
      desc: 'Licencier coûte moins cher et devient prévisible : les entreprises embauchent plus facilement.',
      fx: { emploi: 0.025, economie: 0.015, egalite: -0.025, cohesion: -0.01, competitivite: 0.02 }, grp: { entrepreneurs: 0.15, ouvriers: -0.15, progressistes: -0.05 } },
    { id: 'formation', host: 'droit_travail', name: 'Formation des chômeurs et des seniors', min: 0, max: 15, step: 1, start: 2, unit: ' Md€/an', span: 8, pc: 6, lag: 0.15, axis: { econ: -0.4 },
      desc: 'Reconversion, apprentissage, accompagnement : lent mais durable.',
      money: -1, fx: { education: 0.002, emploi: 0.0013, innovation: 0.001, competitivite: 0.001 }, grp: { ouvriers: 0.003, jeunes: 0.003, precaires: 0.004 } },
    // Impôt sur le revenu
    { id: 'tranches', host: 'impot_revenu', name: 'Nombre de tranches', min: 1, max: 9, step: 1, start: 5, unit: ' tranches', span: 4, pc: 10, lag: 0.5, axis: { econ: -0.9 },
      desc: 'Une seule tranche, c’est un impôt à taux unique. Beaucoup de tranches, un impôt très progressif.',
      money: 2.5, fx: { egalite: 0.01, economie: -0.004 }, grp: { classeMoyenne: -0.015, entrepreneurs: -0.025, precaires: 0.012, progressistes: 0.02 } },
    { id: 'taxe_numerique', host: 'impot_societes', name: 'Taxe sur les géants du numérique', min: 0, max: 8, step: 0.5, start: 3, unit: ' %', span: 3, pc: 6, lag: 0.5, axis: { econ: -0.3 },
      desc: 'Un pourcentage du chiffre d’affaires des grandes plateformes réalisé dans le pays. Washington y voit une attaque contre ses entreprises.',
      money: 0.25, rel: { atlantique: -0.012 }, fx: { tech: -0.001 }, grp: { entrepreneurs: -0.003, progressistes: 0.004, ouvriers: 0.002 } },
    { id: 'capital', host: 'impot_revenu', name: 'Taux sur les revenus du capital', min: 12, max: 60, step: 1, start: 30, unit: ' %', span: 15, pc: 8, lag: 0.5, axis: { econ: -0.8 },
      desc: 'Dividendes, intérêts, plus-values. Bas, il attire l’épargne et les investisseurs ; haut, il rapproche l’impôt du capital de celui du travail.',
      money: 0.4, fx: { egalite: 0.0012, economie: -0.0008, innovation: -0.0005 }, grp: { entrepreneurs: -0.006, progressistes: 0.002, ouvriers: 0.001 } },
    { id: 'niches', host: 'impot_revenu', name: 'Niches fiscales supprimées', min: 0, max: 100, step: 10, start: 0, unit: ' %', span: 50, pc: 8, lag: 0.4, axis: { econ: -0.2 },
      desc: 'Moins d’exceptions, une base plus large, mais chaque niche a ses défenseurs.',
      money: 0.2, fx: { confiance: 0.0003, economie: -0.0001 }, grp: { entrepreneurs: -0.0018, classeMoyenne: -0.0014, ruraux: -0.0008, retraites: -0.0008, familles: -0.0006, progressistes: 0.0005 } },
    // TVA
    { id: 'taux_reduit', host: 'tva', name: 'Taux réduit (alimentation, énergie)', min: 0, max: 10, step: 0.5, start: 5.5, unit: ' %', span: 3, pc: 7, lag: 0.7, axis: { econ: 0.3 },
      desc: 'Chaque point rapporte gros, mais touche d’abord les ménages modestes qui consomment tout leur revenu.',
      money: 4, fx: { egalite: -0.004, pouvoir_achat: -0.008 }, grp: { precaires: -0.015, retraites: -0.008, familles: -0.008 } },
    // Taxe carbone
    { id: 'cheque', host: 'taxe_carbone', name: 'Recettes reversées aux ménages', min: 0, max: 100, step: 10, start: 0, unit: ' %', span: 50, pc: 5, lag: 0.7, axis: { econ: -0.3 }, scaleHost: true,
      desc: 'Un chèque égal pour tous : les ménages modestes et ruraux récupèrent plus que ce qu’ils paient, l’incitation à moins polluer demeure.',
      moneyShare: true, fx: { pouvoir_achat: 0.0006, egalite: 0.0003 }, grp: { ruraux: 0.003, precaires: 0.002, ouvriers: 0.0015, ecologistes: 0.0005 } },
    // Transports
    { id: 'gratuite', host: 'transports', name: 'Gratuité des transports locaux', toggle: true, min: 0, max: 1, step: 1, start: 0, span: 1, pc: 8, lag: 0.5, axis: { econ: -0.6, eco: 0.6 },
      desc: 'Bus et trams gratuits : moins de voitures en ville, un coût pour les collectivités et peu d’effet là où il n’y a pas de bus.',
      money: -8, fx: { environnement: 0.015, pouvoir_achat: 0.012, egalite: 0.005 }, grp: { jeunes: 0.06, precaires: 0.05, ecologistes: 0.04, ruraux: -0.02, entrepreneurs: -0.02 } },
    // Hôpital
    { id: 'medecins', host: 'hopital', name: 'Médecins formés par an', min: 6000, max: 16000, step: 500, start: 9000, unit: ' internes', span: 3000, pc: 6, lag: 0.04, axis: { econ: -0.2 },
      desc: 'Il faut dix ans pour former un médecin : c’est la mesure la plus lente du jeu, et la seule qui règle les déserts médicaux.',
      money: -0.0004, fx: { sante: 0.000008 }, grp: { ruraux: 0.000006, retraites: 0.000003 } },
    // Énergie
    { id: 'prolongation', host: 'nucleaire', name: 'Prolonger les centrales à 60 ans', toggle: true, min: 0, max: 1, step: 1, start: 0, span: 1, pc: 6, lag: 0.3, axis: { eco: -0.3 },
      desc: 'Repousser la fermeture des réacteurs : de l’électricité bon marché plus longtemps, un risque que les écologistes contestent.',
      money: 3, fx: { energie: 0.03 }, grp: { ecologistes: -0.05, entrepreneurs: 0.02 } },
    { id: 'sobriete', host: 'nucleaire', name: 'Plan de sobriété énergétique', min: 0, max: 10, step: 1, start: 0, unit: ' Md€/an', span: 5, pc: 6, lag: 0.3, axis: { eco: 0.8 },
      desc: 'Isolation, chauffage, transports : moins consommer plutôt que produire plus.',
      money: -1, fx: { environnement: 0.012, economie: -0.003, energie: 0.006, pouvoir_achat: 0.002 }, grp: { ecologistes: 0.03, ruraux: -0.015, classeMoyenne: -0.008 } },
    { id: 'eolien', host: 'renouvelables', name: 'Simplifier l’implantation des éoliennes', toggle: true, min: 0, max: 1, step: 1, start: 0, span: 1, pc: 6, lag: 0.3, axis: { eco: 0.5 },
      desc: 'Moins de recours, des chantiers plus rapides… au pied de villages qui n’en veulent pas.',
      money: 1, fx: { energie: 0.012, environnement: 0.01 }, grp: { ruraux: -0.07, ecologistes: 0.03 } },
    // Agriculture
    { id: 'pesticides', host: 'agriculture', name: 'Réduction des pesticides', min: 0, max: 100, step: 10, start: 0, unit: ' %', span: 50, pc: 7, lag: 0.3, axis: { eco: 0.8 },
      desc: 'Moins de pesticides : de l’eau et une santé préservées, des rendements en baisse que les aides doivent compenser.',
      fx: { environnement: 0.0005, sante: 0.0002, agriculture: -0.0008 }, grp: { ruraux: -0.0015, ecologistes: 0.002, progressistes: 0.0005 } },
    // Logement social
    { id: 'quota', host: 'logement_social', name: 'Quota de logements sociaux par commune', min: 0, max: 40, step: 5, start: 25, unit: ' %', span: 10, pc: 6, lag: 0.15, axis: { econ: -0.4, social: -0.2 },
      desc: 'Obliger toutes les communes à construire : la mixité imposée aux quartiers aisés.',
      fx: { logement: 0.002, cohesion: 0.001 }, grp: { precaires: 0.003, conservateurs: -0.004, classeMoyenne: -0.001 } },
    // Fonction publique et État
    { id: 'decentralisation', host: 'fonction_publique', name: 'Décentralisation', min: 0, max: 100, step: 10, start: 0, unit: ' %', span: 50, pc: 6, lag: 0.3, axis: { social: -0.2 },
      desc: 'Transférer compétences et budgets aux régions : plus de proximité, une transition qui coûte.',
      money: -0.04, fx: { confiance: 0.0003, infrastructures: 0.0003 }, grp: { ruraux: 0.0012, fonctionnaires: -0.0005 } },
    { id: 'agences', host: 'fonction_publique', name: 'Fusion des agences et administrations', min: 0, max: 100, step: 10, start: 0, unit: ' %', span: 50, pc: 7, lag: 0.3, axis: { econ: 0.6 },
      desc: 'Moins de structures : des économies, et des services parfois désorganisés.',
      money: 0.12, fx: { confiance: -0.0002, sante: -0.0001, education: -0.0001 }, grp: { fonctionnaires: -0.003, entrepreneurs: 0.001, conservateurs: 0.0005 } },
    // Démocratie
    { id: 'proportionnelle', host: 'participation', consti: true, name: 'Part de proportionnelle aux législatives', min: 0, max: 100, step: 25, start: 0, unit: ' %', span: 50, pc: 8, lag: 1, axis: { social: -0.3 },
      desc: 'Une Assemblée plus fidèle aux votes, mais des majorités plus difficiles. S’applique à la prochaine élection.',
      fx: { confiance: 0.0005 }, grp: { jeunes: 0.0008, ecologistes: 0.001, progressistes: 0.0005 } },
    { id: 'ric', host: 'participation', consti: true, name: 'Référendum d’initiative citoyenne', toggle: true, min: 0, max: 1, step: 1, start: 0, span: 1, pc: 8, lag: 1, axis: { social: 0.1 },
      desc: 'Un million de signatures et la question est posée au pays, que cela vous arrange ou non.',
      fx: { confiance: 0.03 }, grp: { jeunes: 0.04, conservateurs: 0.03, ruraux: 0.03, entrepreneurs: -0.03 } },
    // École
    { id: 'salaires_profs', host: 'ecoles', name: 'Salaire des enseignants', min: -10, max: 30, step: 5, start: 0, unit: ' %', signed: true, span: 20, pc: 6, lag: 0.1, axis: { econ: -0.5 },
      desc: 'Mieux payer pour recruter et garder les professeurs.',
      money: -0.5, fx: { education: 0.0025 }, grp: { fonctionnaires: 0.008, familles: 0.003 } },
    { id: 'autonomie', host: 'ecoles', name: 'Autonomie des établissements', min: 0, max: 100, step: 10, start: 0, unit: ' %', span: 50, pc: 6, lag: 0.2, axis: { econ: 0.6 },
      desc: 'Les chefs d’établissement recrutent et organisent : plus d’agilité, plus d’écarts entre écoles.',
      money: 0.03, fx: { education: 0.0003, egalite: -0.0003 }, grp: { fonctionnaires: -0.0015, classeMoyenne: 0.0008, entrepreneurs: 0.0005 } },
    { id: 'fondamentaux', host: 'ecoles', name: 'Heures de français et de maths', min: -2, max: 4, step: 1, start: 0, unit: ' h/semaine', signed: true, span: 3, pc: 5, lag: 0.15, axis: { social: 0.5 },
      desc: 'Plus d’heures sur les fondamentaux, au détriment d’autres enseignements.',
      money: -0.5, fx: { education: 0.008, cohesion: 0.004 }, grp: { conservateurs: 0.02, familles: 0.015, progressistes: -0.008 } }
,
    // Entreprises publiques : privatiser ou nationaliser, secteur par secteur
    //  once : Md€ par point de participation (prix de cession ou de rachat, selon la conjoncture)
    { id: 'etat_energie', host: 'nationalisations', name: 'Part de l’État dans l’énergie', min: 0, max: 100, step: 5, start: 85, unit: ' %', span: 40, pc: 9, lag: 0.3, axis: { econ: -0.8 }, once: 0.7,
      desc: 'Électricité et gaz. Public : l’État fixe les tarifs et touche les dividendes. Privé : plus d’investissement, des prix de marché.',
      money: 0.04, fx: { energie: 0.0012, pouvoir_achat: 0.0006, competitivite: -0.0002, innovation: -0.0002 }, grp: { fonctionnaires: 0.001, ouvriers: 0.0008, entrepreneurs: -0.0008 } },
    { id: 'etat_rail', host: 'nationalisations', name: 'Part de l’État dans le rail', min: 0, max: 100, step: 5, start: 100, unit: ' %', span: 40, pc: 8, lag: 0.3, axis: { econ: -0.7 }, once: 0.25,
      desc: 'Public : les petites lignes survivent, l’État comble les pertes. Privé : les lignes rentables prospèrent, les autres ferment.',
      money: -0.03, fx: { infrastructures: 0.0008, environnement: 0.0003, cohesion: 0.0003, competitivite: -0.0002 }, grp: { ruraux: 0.0015, fonctionnaires: 0.001, entrepreneurs: -0.0005 } },
    { id: 'etat_autoroutes', host: 'nationalisations', name: 'Autoroutes publiques', min: 0, max: 100, step: 5, start: 0, unit: ' %', span: 40, pc: 7, lag: 0.4, axis: { econ: -0.6 }, once: 0.45,
      desc: 'Racheter les concessions coûte cher, mais les péages reviennent à l’État… et peuvent baisser.',
      money: 0.025, fx: { pouvoir_achat: 0.0002, infrastructures: 0.0002 }, grp: { ruraux: 0.001, entrepreneurs: -0.0005 } },
    { id: 'etat_aeroports', host: 'nationalisations', name: 'Aéroports et ports publics', min: 0, max: 100, step: 5, start: 50, unit: ' %', span: 40, pc: 6, lag: 0.4, axis: { econ: -0.5 }, once: 0.15,
      desc: 'Des infrastructures stratégiques et rentables : une cession rapporte vite, mais on perd la main sur un point d’entrée du pays.',
      money: 0.008, fx: { securite: 0.0001, competitivite: -0.0001 }, grp: { conservateurs: 0.0006, entrepreneurs: -0.0004 } },
    { id: 'etat_banque', host: 'nationalisations', name: 'Poids de la banque publique', min: 0, max: 100, step: 5, start: 20, unit: ' %', span: 40, pc: 7, lag: 0.3, axis: { econ: -0.6 }, once: 0.3,
      desc: 'Part du crédit aux entreprises distribué par une banque publique : elle finance l’industrie et les PME que les banques privées négligent, au prix de quelques mauvais paris.',
      money: 0.006, fx: { industrie: 0.0008, economie: 0.0002, innovation: 0.0002, competitivite: -0.0001 }, grp: { entrepreneurs: 0.0004, ouvriers: 0.0004 } },
    { id: 'etat_poste', host: 'nationalisations', name: 'Poste et télécoms publics', min: 0, max: 100, step: 5, start: 30, unit: ' %', span: 40, pc: 6, lag: 0.3, axis: { econ: -0.5 }, once: 0.12,
      desc: 'Public : des bureaux de poste et du réseau jusque dans les villages. Privé : de l’efficacité là où c’est rentable.',
      money: 0.004, fx: { cohesion: 0.0003, innovation: -0.0001 }, grp: { ruraux: 0.001, retraites: 0.0005 } },
    // Services publics confiés au privé
    { id: 'cliniques', host: 'hopital', name: 'Part de l’hospitalisation privée', min: 15, max: 65, step: 5, start: 35, unit: ' %', span: 20, pc: 7, lag: 0.25, axis: { econ: 0.7 },
      desc: 'Confier plus de soins aux cliniques : moins cher pour l’État, mais des dépassements d’honoraires et des déserts là où ce n’est pas rentable.',
      money: 0.4, fx: { egalite: -0.0015, confiance: -0.0003, sante: -0.0002 }, grp: { fonctionnaires: -0.003, entrepreneurs: 0.002, retraites: -0.001, ruraux: -0.001 } },
    { id: 'prive_ecole', host: 'ecoles', name: 'Élèves dans le privé sous contrat', min: 5, max: 40, step: 1, start: 17, unit: ' %', span: 10, pc: 6, lag: 0.2, axis: { econ: 0.5, social: 0.4 },
      desc: 'Financer davantage le privé : moins cher par élève, apprécié des familles, mais un tri social entre établissements.',
      money: 0.3, fx: { education: 0.0004, egalite: -0.0015, cohesion: -0.0008 }, grp: { conservateurs: 0.003, familles: 0.001, fonctionnaires: -0.003, progressistes: -0.002 } },
    { id: 'externalisation', host: 'fonction_publique', name: 'Missions confiées au privé', min: 0, max: 50, step: 5, start: 10, unit: ' %', span: 20, pc: 7, lag: 0.3, axis: { econ: 0.7 },
      desc: 'Cabinets de conseil, prestataires, partenariats public-privé : des économies à court terme, une perte de savoir-faire à long terme.',
      money: 0.4, fx: { confiance: -0.0004, infrastructures: 0.0002 }, grp: { fonctionnaires: -0.004, entrepreneurs: 0.002 } },
    // Immobilier
    { id: 'zan', host: 'urbanisme', name: 'Zéro artificialisation nette', toggle: true, min: 0, max: 1, step: 1, start: 1, span: 1, pc: 8, lag: 0.3, axis: { eco: 0.8 },
      desc: 'Interdit de grignoter de nouvelles terres : la nature et les champs sont protégés, mais on construit beaucoup moins.',
      housing: { build: -0.12 }, fx: { environnement: 0.02, agriculture: 0.015 }, grp: { ecologistes: 0.06, ruraux: -0.04, entrepreneurs: -0.03 } },
    { id: 'hors_site', host: 'urbanisme', name: 'Construction industrialisée (préfabrication)', min: 0, max: 2, step: 0.25, start: 0, unit: ' Md€/an', span: 1, pc: 4, lag: 0.2, axis: { econ: 0.1 },
      desc: 'Des usines qui fabriquent murs, salles de bain et modules prêts à poser : chantiers deux fois plus rapides, moins d’ouvriers nécessaires, une filière industrielle qui naît.',
      money: -1, cap: 0.08, housing: { build: 0.03 }, fx: { industrie: 0.003, environnement: 0.002 }, grp: { entrepreneurs: 0.004 } },
    { id: 'ptz', host: 'urbanisme', name: 'Prêt à taux zéro (premier achat)', min: 0, max: 5, step: 0.5, start: 1, unit: ' Md€/an', span: 2, pc: 5, lag: 0.5, axis: { econ: -0.2 },
      desc: 'Aide les primo-accédants à acheter… et fait monter les prix si l’on ne construit pas davantage.',
      money: -1, housing: { demand: 0.03 }, grp: { jeunes: 0.012, familles: 0.012 } },
    { id: 'pinel', host: 'urbanisme', name: 'Avantage fiscal à l’investissement locatif', min: 0, max: 5, step: 0.5, start: 1.5, unit: ' Md€/an', span: 2, pc: 5, lag: 0.4, axis: { econ: 0.4 },
      desc: 'Réductions d’impôt pour qui achète un logement à louer : des chantiers en plus, et un cadeau aux contribuables aisés.',
      money: -1, housing: { build: 0.035, demand: 0.01 }, fx: { egalite: -0.002 }, grp: { classeMoyenne: 0.005, entrepreneurs: 0.004, progressistes: -0.004 } },
    { id: 'mutation', host: 'impot_fortune', name: 'Droits de mutation (frais de notaire)', min: 0, max: 10, step: 0.2, start: 5.8, unit: ' %', span: 3, pc: 6, lag: 0.7, axis: { econ: -0.3 },
      desc: 'Taxe à chaque vente. Rapporte selon les prix et le nombre de ventes ; trop haute, elle fige le marché et freine les déménagements pour un emploi.',
      mutation: true, housing: { demand: -0.02 }, fx: { emploi: -0.002, logement: -0.003 }, grp: { classeMoyenne: -0.006, retraites: -0.003 } },
    { id: 'vacance', host: 'impot_fortune', name: 'Taxe sur les logements vacants', min: 0, max: 60, step: 5, start: 17, unit: ' %', span: 20, pc: 5, lag: 0.4, axis: { econ: -0.4 },
      desc: 'Pousse les propriétaires à louer ou vendre les logements vides.',
      money: 0.03, housing: { supply: 0.0012 }, grp: { retraites: -0.0006, classeMoyenne: -0.0004, precaires: 0.0005 } },
    { id: 'meubles', host: 'loyers', name: 'Nuitées touristiques autorisées par an', min: 30, max: 365, step: 15, start: 120, unit: ' nuits', span: 90, pc: 5, lag: 0.4, axis: { econ: 0.4 },
      desc: 'Limiter les locations touristiques remet des logements sur le marché à l’année, au détriment du tourisme et des propriétaires.',
      housing: { supply: -0.0004 }, fx: { economie: 0.00004 }, grp: { jeunes: -0.0002, entrepreneurs: 0.0001, retraites: 0.0001 } }
,
    // Automobile
    //  ev : effet sur la part de voitures électriques dans les ventes (par unité)
    { id: 'bonus_ve', host: 'automobile', name: 'Bonus à l’achat d’une voiture électrique', min: 0, max: 10000, step: 500, start: 4000, unit: ' €', span: 3000, pc: 6, lag: 0.5, axis: { eco: 0.5, econ: -0.2 },
      desc: 'Fait basculer les acheteurs vers l’électrique. Si les voitures électriques sont importées, le bonus finance l’industrie étrangère.',
      money: -0.0004, ev: 0.00003, grp: { ecologistes: 0.000004, classeMoyenne: 0.000002 } },
    { id: 'fin_thermique', host: 'automobile', name: 'Fin de la vente des voitures thermiques', min: 2030, max: 2050, step: 5, start: 2035, year: true, span: 10, pc: 8, lag: 1, axis: { eco: -0.6 },
      desc: 'Plus tôt : moins de pollution et une filière forcée de se transformer. Plus tard : un répit pour les usines et les campagnes, mais un retard qui se paie.',
      ev: -0.012, fx: { environnement: -0.0015, automobile: 0.002 }, grp: { ruraux: 0.004, ecologistes: -0.006, ouvriers: 0.002 } },
    { id: 'douane_ve', host: 'automobile', name: 'Droits de douane sur les voitures importées', min: 0, max: 100, step: 5, start: 10, unit: ' %', span: 30, pc: 7, lag: 0.5, axis: { econ: -0.3, social: 0.3 },
      desc: 'Protège les constructeurs nationaux de la concurrence bon marché… et renchérit les voitures. Les pays visés répliquent sur vos exportations.',
      rel: { orient: -0.004, atlantique: -0.001 }, fx: { automobile: 0.0012, pouvoir_achat: -0.0004, exportations: -0.0004 }, grp: { ouvriers: 0.0008, ecologistes: -0.0005, entrepreneurs: -0.0008, classeMoyenne: -0.0008, ruraux: -0.0008, familles: -0.0005 } },
    { id: 'gigafactories', host: 'automobile', name: 'Usines de batteries soutenues', min: 0, max: 8, step: 1, start: 1, unit: ' usines', span: 3, pc: 6, lag: 0.08, axis: { econ: -0.3, eco: 0.3 },
      desc: 'Fabriquer les batteries ici : la voiture électrique devient une chance pour l’industrie au lieu d’une importation. Des années de chantier.',
      money: -0.8, battery: 0.09, fx: { automobile: 0.015, industrie: 0.008, emploi: 0.003 }, grp: { ouvriers: 0.01 } },
    // Entreprises et startups
    { id: 'micro', host: 'startups', name: 'Statut de micro-entrepreneur', toggle: true, min: 0, max: 1, step: 1, start: 1, span: 1, pc: 6, lag: 0.5, axis: { econ: 0.4 },
      desc: 'Créer son activité en quelques clics, avec des charges réduites. Une porte d’entrée pour beaucoup… et parfois du salariat déguisé.',
      fx: { entreprises: 0.04, egalite: -0.005 }, grp: { jeunes: 0.04, precaires: 0.02, entrepreneurs: 0.02 } },
    { id: 'cir', host: 'startups', name: 'Crédit d’impôt recherche', min: 0, max: 12, step: 0.5, start: 7, unit: ' Md€/an', span: 4, pc: 6, lag: 0.3, axis: { econ: 0.5 },
      desc: 'Rembourse une partie des dépenses de recherche des entreprises. Efficace pour l’innovation, parfois détourné en optimisation fiscale.',
      money: -1, fx: { innovation: 0.004, entreprises: 0.002, competitivite: 0.002 }, grp: { entrepreneurs: 0.006 } },
    { id: 'simplification', host: 'startups', name: 'Simplification administrative', min: 0, max: 100, step: 10, start: 0, unit: ' %', span: 50, pc: 6, lag: 0.3, axis: { econ: 0.5 },
      desc: 'Moins de formulaires, des délais garantis, le « silence vaut accord ». Les entreprises respirent, les contrôles s’allègent.',
      money: 0.01, fx: { entreprises: 0.0008, confiance: 0.0002, competitivite: 0.0003 }, grp: { entrepreneurs: 0.0015, fonctionnaires: -0.0005 } },
    { id: 'visa_talents', host: 'startups', name: 'Visa pour les fondateurs et talents étrangers', toggle: true, min: 0, max: 1, step: 1, start: 0, span: 1, pc: 6, lag: 0.4, axis: { social: -0.4 },
      desc: 'Attirer ingénieurs et fondateurs du monde entier. Les startups en profitent ; une partie de l’opinion s’en méfie.',
      fx: { entreprises: 0.02, innovation: 0.015 }, grp: { conservateurs: -0.02, entrepreneurs: 0.03, jeunes: 0.01 } },
    { id: 'seconde_chance', host: 'startups', name: 'Droit à l’échec simplifié', toggle: true, min: 0, max: 1, step: 1, start: 0, span: 1, pc: 5, lag: 0.4, axis: { econ: 0.2 },
      desc: 'Une faillite honnête ne ferme plus l’accès au crédit : on ose davantage créer.',
      fx: { entreprises: 0.015 }, grp: { entrepreneurs: 0.02, jeunes: 0.01 } },
    // Commerce extérieur
    { id: 'accords', host: 'protectionnisme', name: 'Accords de libre-échange', min: 0, max: 2, step: 1, start: 0, span: 1, pc: 10, lag: 1, axis: {},
      desc: 'Ouvrir ou fermer les frontières commerciales : chaque choix fait des gagnants et des perdants, et engage vos partenaires.',
      opts: [
        { name: 'Accords actuels', desc: 'Les échanges continuent selon les traités en vigueur.' },
        { name: 'Nouveaux accords de libre-échange', desc: 'Des marchés s’ouvrent pour l’industrie et les services ; l’agriculture affronte une concurrence féroce.', years: 2, trans: 0,
          fx: { exportations: 0.06, agriculture: -0.05, pouvoir_achat: 0.02, industrie: -0.02 }, grp: { ruraux: -0.10, entrepreneurs: 0.08, ecologistes: -0.05 }, axis: { econ: 0.7 }, rel: { sud: 0.1, atlantique: 0.05 } },
        { name: 'Suspendre les accords', desc: 'Protéger les producteurs nationaux : moins de concurrence, moins de débouchés, des partenaires fâchés.', years: 1, trans: 0,
          fx: { exportations: -0.08, agriculture: 0.04, industrie: 0.02, pouvoir_achat: -0.03 }, grp: { ruraux: 0.06, ouvriers: 0.03, entrepreneurs: -0.10 }, axis: { econ: -0.4, social: 0.5 }, rel: { union: -0.12, sud: -0.08 } }
      ] },
    { id: 'export_aid', host: 'protectionnisme', name: 'Soutien à l’export', min: 0, max: 5, step: 0.5, start: 0.5, unit: ' Md€/an', span: 2, pc: 5, lag: 0.4, axis: { econ: 0.2 },
      desc: 'Assurance-crédit, salons, réseau commercial à l’étranger : aider les PME à vendre au-delà des frontières.',
      money: -1, fx: { exportations: 0.008 }, grp: { entrepreneurs: 0.008 } },
    { id: 'made_in', host: 'protectionnisme', name: 'Préférence nationale dans la commande publique', toggle: true, min: 0, max: 1, step: 1, start: 0, span: 1, pc: 7, lag: 0.4, axis: { econ: -0.3, social: 0.4 },
      desc: 'L’État achète d’abord national : un débouché sûr pour l’industrie, des achats plus chers et une entorse aux règles de l’Union.',
      money: -2, rel: { union: -0.05 }, fx: { industrie: 0.02, automobile: 0.01, exportations: -0.01 }, grp: { ouvriers: 0.04, conservateurs: 0.03, entrepreneurs: -0.01 } }
,
    // Tourisme
    { id: 'taxe_sejour', host: 'tourisme', name: 'Taxe de séjour', min: 0, max: 10, step: 0.5, start: 1.5, unit: ' €/nuit', span: 3, pc: 4, lag: 0.6, axis: { econ: -0.2 },
      desc: 'Rapporte aux communes et à l’État, mais renchérit le séjour : au-delà de quelques euros, les touristes vont ailleurs.',
      money: 0.6, fx: { tourisme: -0.005 }, grp: { entrepreneurs: -0.004 } },
    { id: 'visas_tour', host: 'tourisme', name: 'Visas facilités pour les touristes', toggle: true, min: 0, max: 1, step: 1, start: 0, span: 1, pc: 5, lag: 0.5, axis: { social: -0.3 },
      desc: 'Des visas en ligne en quelques jours pour les visiteurs des pays émergents : plus de touristes, des contrôles allégés.',
      fx: { tourisme: 0.03, securite: -0.004 }, rel: { sud: 0.04 }, grp: { entrepreneurs: 0.02, conservateurs: -0.02 } },
    { id: 'quotas_sites', host: 'tourisme', name: 'Quotas sur les sites saturés', toggle: true, min: 0, max: 1, step: 1, start: 0, span: 1, pc: 4, lag: 0.5, axis: { eco: 0.4 },
      desc: 'Réservation obligatoire, jauges, interdiction des paquebots géants : les lieux respirent, les recettes baissent un peu.',
      fx: { environnement: 0.008, tourisme: -0.01, cohesion: 0.004 }, grp: { ecologistes: 0.03, entrepreneurs: -0.02 } },
    { id: 'evenement', host: 'tourisme', name: 'Grand événement international', min: 0, max: 2, step: 1, start: 0, span: 1, pc: 10, lag: 1, axis: {},
      desc: 'Une vitrine pour le pays et un héritage d’infrastructures, au prix d’années de chantier et de dépassements de budget.',
      opts: [
        { name: 'Aucun', desc: 'Pas de candidature.' },
        { name: 'Exposition universelle', desc: 'Six mois de visiteurs du monde entier et un nouveau quartier.', years: 3, trans: 3, fx: { tourisme: 0.06, infrastructures: 0.02, confiance: 0.01 }, grp: { entrepreneurs: 0.03 } },
        { name: 'Jeux olympiques', desc: 'La plus grande vitrine du monde : transports, logements, stades… et une facture qui grimpe toujours.', years: 4, trans: 7, fx: { tourisme: 0.10, infrastructures: 0.04, confiance: 0.02, cohesion: 0.02 }, grp: { jeunes: 0.04, entrepreneurs: 0.04, ecologistes: -0.03 } }
      ] },
    // Numérique et IA
    { id: 'fibre', host: 'tech', name: 'Couverture en fibre optique', min: 60, max: 100, step: 5, start: 80, unit: ' %', span: 15, pc: 5, lag: 0.15, axis: { econ: -0.1 },
      desc: 'Jusqu’au dernier hameau : télétravail, entreprises et services publics en ligne partout.',
      money: -0.15, fx: { tech: 0.002, cohesion: 0.0004 }, grp: { ruraux: 0.0015 } },
    { id: 'entretien', host: 'infrastructures', name: 'Entretien des routes, rails et ponts', min: -2, max: 6, step: 0.5, start: 0, unit: ' Md€/an', span: 2, pc: 3, lag: 0.4, axis: { econ: -0.1 },
      desc: 'Des milliards de plus (ou de moins) chaque année pour entretenir les réseaux. Sans entretien, ponts fermés et lignes coupées se multiplient sur la carte.',
      money: -1, fx: { infrastructures: 0.003 }, grp: { ruraux: 0.004 } },
    { id: 'dotations', host: 'infrastructures', name: 'Dotations aux collectivités', min: -20, max: 20, step: 2, start: 0, unit: ' %', span: 10, pc: 5, lag: 0.5, axis: { econ: -0.2 },
      desc: 'L’argent que l’État verse chaque année aux régions et aux communes. Le couper soulage votre budget, mais les présidents de région le font payer : services locaux, cofinancements et relations en pâtissent.',
      money: -0.45, fx: { infrastructures: 0.0012, cohesion: 0.0006 }, grp: { ruraux: 0.003, fonctionnaires: 0.002 } },
    { id: 'cloud', host: 'tech', name: 'Cloud souverain obligatoire pour l’État', toggle: true, min: 0, max: 1, step: 1, start: 0, span: 1, pc: 5, lag: 0.3, axis: { social: 0.2 },
      desc: 'Les données publiques hébergées par des entreprises nationales : plus sûr, plus cher, une filière qui se développe.',
      money: -1, cyber: 0.15, rel: { atlantique: -0.03 }, fx: { tech: 0.012 }, grp: { conservateurs: 0.01 } },
    { id: 'regul_ia', host: 'tech', name: 'Encadrement de l’intelligence artificielle', min: 0, max: 100, step: 10, start: 30, unit: ' %', span: 40, pc: 6, lag: 0.5, axis: { econ: -0.4, social: -0.1 },
      desc: 'Plus d’encadrement protège les emplois, les données et les libertés, mais ralentit la diffusion de l’IA et ses gains de productivité.',
      ai: -0.002, fx: { libertes: 0.0003 }, grp: { progressistes: 0.001, entrepreneurs: -0.0015 } },
    { id: 'reconversion', host: 'tech', name: 'Reconversion des métiers menacés par l’IA', min: 0, max: 5, step: 0.5, start: 0.5, unit: ' Md€/an', span: 2, pc: 5, lag: 0.3, axis: { econ: -0.3 },
      desc: 'Former comptables, secrétaires, traducteurs, développeurs… avant que l’IA ne les remplace.',
      money: -1, fx: { education: 0.002 }, grp: { classeMoyenne: 0.006, ouvriers: 0.003 } },
    { id: 'procedures', host: 'infrastructures', name: 'Procédures des chantiers publics', min: 0, max: 2, step: 1, start: 0, span: 1, pc: 7, lag: 0.6,
      desc: 'Appels d’offres, études d’impact, recours : des garde-fous qui ralentissent tout. Les alléger accélère les chantiers, au prix de l’environnement et du risque de favoritisme.',
      opts: [
        { name: 'Procédures normales', desc: 'Études d’impact complètes, mise en concurrence classique, recours possibles à chaque étape.' },
        { name: 'Procédures accélérées', desc: 'Délais de recours raccourcis, études mutualisées, marchés groupés : les chantiers démarrent plus vite.', cap: 0.1, scand: 0.05, fx: { environnement: -0.008 }, grp: { entrepreneurs: 0.04, ecologistes: -0.05 }, axis: { econ: 0.3, eco: -0.3 } },
        { name: 'Régime dérogatoire', desc: 'Comme pour les grands événements : dérogations aux normes, gré à gré, recours quasi impossibles. Tout va très vite, les contre-pouvoirs aussi.', cap: 0.22, scand: 0.14, fx: { environnement: -0.02, libertes: -0.01 }, grp: { entrepreneurs: 0.06, ecologistes: -0.12, progressistes: -0.06 }, axis: { econ: 0.5, eco: -0.6, social: 0.3 } }
      ] },
    // Apprentissage et emploi
    { id: 'metiers_tension', host: 'apprentissage', name: 'Titre de séjour pour les métiers en tension', toggle: true, min: 0, max: 1, step: 1, start: 0, span: 1, pc: 7, lag: 0.5, axis: { social: -0.4, econ: 0.3 },
      desc: 'Régulariser et faire venir des travailleurs dans le bâtiment, la restauration, le soin : les postes se pourvoient, le débat sur l’immigration s’enflamme.',
      cap: 0.12, fx: { emploi: 0.008, economie: 0.008, cohesion: -0.006 }, grp: { conservateurs: -0.04, entrepreneurs: 0.04 } },
    { id: 'formation_btp', host: 'apprentissage', name: 'Former aux métiers du bâtiment', min: 0, max: 2, step: 0.25, start: 0, unit: ' Md€/an', span: 1, pc: 4, lag: 0.12, axis: { econ: -0.1 },
      desc: 'Maçons, électriciens, conducteurs d’engins : des écoles et des primes pour les jeunes et les reconversions. Il faut deux à trois ans avant que les chantiers en profitent.',
      money: -1, cap: 0.12, fx: { emploi: 0.003 }, grp: { ouvriers: 0.004, jeunes: 0.003 } },
    { id: 'seniors', host: 'apprentissage', name: 'Aide à l’embauche des seniors', min: 0, max: 3, step: 0.5, start: 0, unit: ' Md€/an', span: 1.5, pc: 4, lag: 0.4, axis: { econ: -0.2 },
      desc: 'Une prime pour recruter les plus de 55 ans, souvent écartés malgré le recul de l’âge de départ.',
      money: -1, fx: { emploi: 0.005 }, grp: { classeMoyenne: 0.004, ouvriers: 0.004 } },
    { id: 'teletravail', host: 'droit_travail', name: 'Droit au télétravail', toggle: true, min: 0, max: 1, step: 1, start: 0, span: 1, pc: 5, lag: 0.4, axis: { econ: -0.2, social: -0.2 },
      desc: 'Deux jours par semaine pour qui le demande : moins de trajets, des centres-villes de bureaux plus vides, un exode vers les villes moyennes.',
      fx: { environnement: 0.004, pouvoir_achat: 0.004, logement: 0.004 }, grp: { classeMoyenne: 0.04, jeunes: 0.03, entrepreneurs: -0.02 } },
    { id: 'detaches', host: 'droit_travail', name: 'Encadrement strict du travail détaché', toggle: true, min: 0, max: 1, step: 1, start: 0, span: 1, pc: 5, lag: 0.4, axis: { econ: -0.4, social: 0.3 },
      desc: 'Mêmes salaires et mêmes cotisations pour les travailleurs envoyés par des entreprises étrangères : fin du dumping, chantiers plus chers.',
      rel: { union: -0.03 }, fx: { emploi: 0.004, competitivite: -0.004 }, grp: { ouvriers: 0.04, entrepreneurs: -0.02 } },
    { id: 'egalite_salariale', host: 'droit_travail', name: 'Sanctions contre l’inégalité salariale femmes-hommes', toggle: true, min: 0, max: 1, step: 1, start: 0, span: 1, pc: 5, lag: 0.3, axis: { social: -0.4 },
      desc: 'Amendes pour les entreprises qui paient moins les femmes à poste égal.',
      fx: { egalite: 0.012, entreprises: -0.004 }, grp: { progressistes: 0.04, familles: 0.02, entrepreneurs: -0.02 } },
    { id: 'semaine4', host: 'temps_travail', name: 'Semaine de quatre jours possible', toggle: true, min: 0, max: 1, step: 1, start: 0, span: 1, pc: 6, lag: 0.4, axis: { econ: -0.3 },
      desc: 'Le même temps de travail en quatre jours, si l’entreprise et les salariés le veulent : plus de bien-être, une organisation à revoir.',
      fx: { sante: 0.006, competitivite: -0.003, natalite: 0.004 }, grp: { jeunes: 0.04, classeMoyenne: 0.03, entrepreneurs: -0.02 } },
    // Inégalités
    { id: 'abattement', host: 'impot_fortune', name: 'Abattement par enfant sur les héritages', min: 0, max: 1500, step: 25, start: 100, unit: ' 000 €', span: 200, pc: 6, lag: 0.6, axis: { econ: 0.5 },
      desc: 'La part d’un héritage transmise sans impôt à chaque enfant. Plus haut, il soulage les familles aisées et concentre le patrimoine.',
      fx: {}, grp: { retraites: 0.00008, conservateurs: 0.00006, progressistes: -0.00006 } },
    { id: 'donation_jeunes', host: 'impot_fortune', name: 'Donations exonérées pour un premier achat', min: 0, max: 300, step: 25, start: 0, unit: ' 000 €', span: 100, pc: 5, lag: 0.5, axis: { econ: 0.2 },
      desc: 'Parents et grands-parents peuvent aider un jeune à acheter son logement sans impôt, jusqu’à ce montant.',
      fx: {}, grp: { familles: 0.00012, jeunes: 0.0001 } },
    { id: 'successions', host: 'impot_fortune', name: 'Taux maximal sur les successions', min: 0, max: 60, step: 5, start: 45, unit: ' %', span: 20, pc: 7, lag: 0.6, axis: { econ: -0.8 },
      desc: 'L’impôt le plus impopulaire et le plus efficace contre les inégalités de naissance.',
      money: 0.3, fx: { egalite: 0.001, mobilite: 0.0012 }, grp: { classeMoyenne: -0.002, retraites: -0.002, entrepreneurs: -0.002, progressistes: 0.002 } },
    { id: 'min_vieillesse', host: 'pensions', name: 'Minimum vieillesse', min: 800, max: 1400, step: 25, start: 1000, unit: ' €/mois', span: 200, pc: 6, lag: 0.6, axis: { econ: -0.6 },
      desc: 'Le revenu garanti des retraités les plus pauvres, souvent des femmes aux carrières hachées.',
      money: -0.008, fx: { egalite: 0.00006 }, grp: { retraites: 0.0002, precaires: 0.0001 } },
    { id: 'rsa', host: 'chomage', name: 'Revenu minimum (RSA)', min: 400, max: 900, step: 25, start: 600, unit: ' €/mois', span: 150, pc: 6, lag: 0.6, axis: { econ: -0.7 },
      desc: 'Le filet de dernier recours. Plus haut, il réduit la pauvreté ; trop proche du salaire minimum, il décourage la reprise d’emploi.',
      money: -0.025, fx: { egalite: 0.0002, emploi: -0.00005, pouvoir_achat: 0.00005 }, grp: { precaires: 0.0004, conservateurs: -0.0001 } },
    // Santé
    // Natalité : des leviers directs, qui mettent vingt ans à donner des actifs, mais qui soutiennent tout de suite la confiance des familles
    { id: 'prime_naissance', host: 'allocations_familiales', name: 'Prime à la naissance', min: 0, max: 4, step: 0.5, start: 0.5, unit: ' Md€/an', span: 2, pc: 4, lag: 0.4, axis: { social: 0.2 },
      desc: 'Une somme versée à chaque naissance, plus forte à partir du deuxième enfant : un coup de pouce aux projets d’enfant, surtout chez les ménages modestes.',
      money: -1, fx: { natalite: 0.014, pouvoir_achat: 0.002 }, grp: { familles: 0.012, conservateurs: 0.004, jeunes: 0.003 } },
    { id: 'avantage_enfant', host: 'allocations_familiales', name: 'Avantage fiscal par enfant', min: 0, max: 6, step: 0.5, start: 2, unit: ' Md€/an', span: 2, pc: 5, lag: 0.4, axis: { econ: 0.2, social: 0.3 },
      desc: 'Moins d’impôt sur le revenu pour chaque enfant à charge : il profite surtout aux familles aisées et moyennes.',
      money: -1, fx: { natalite: 0.008, egalite: -0.003 }, grp: { familles: 0.01, classeMoyenne: 0.005, progressistes: -0.003 } },
    { id: 'fertilite', host: 'prevention', name: 'Aide à la fertilité (PMA, préservation)', min: 0, max: 1.5, step: 0.25, start: 0.25, unit: ' Md€/an', span: 0.5, pc: 5, lag: 0.3, axis: { social: -0.2 },
      desc: 'Remboursement des parcours de procréation assistée et de la préservation de la fertilité : des naissances qui n’auraient pas eu lieu.',
      money: -1, fx: { natalite: 0.03, sante: 0.004 }, grp: { familles: 0.01, progressistes: 0.008, conservateurs: -0.004 } },
    { id: 'logement_familles', host: 'logement_social', name: 'Grands logements pour les familles', min: 0, max: 3, step: 0.5, start: 0, unit: ' Md€/an', span: 1, pc: 4, lag: 0.25, axis: { econ: -0.1 },
      desc: 'Des logements sociaux de quatre pièces et plus : sans chambre pour un enfant de plus, le projet attend.',
      money: -1, fx: { natalite: 0.01, logement: 0.006 }, grp: { familles: 0.012, precaires: 0.004 } },
    { id: 'tabac', host: 'prevention', name: 'Prix du paquet de cigarettes', min: 8, max: 20, step: 0.5, start: 12, unit: ' €', span: 4, pc: 4, lag: 0.6, axis: { social: -0.1 },
      desc: 'Chaque euro de plus fait arrêter des fumeurs… et prospérer la contrebande.',
      money: 0.5, fx: { sante: 0.003, securite: -0.0008 }, grp: { precaires: -0.003, ouvriers: -0.002 } },
    { id: 'taxe_sucre', host: 'prevention', name: 'Taxe sur les boissons sucrées', min: 0, max: 40, step: 2, start: 4, unit: ' c/L', span: 15, pc: 4, lag: 0.5, axis: { social: -0.1 },
      desc: 'Pousse les industriels à réduire le sucre ; touche d’abord les ménages modestes.',
      money: 0.05, fx: { sante: 0.0004 }, grp: { precaires: -0.0005 } },
    { id: 'internat', host: 'hopital', name: 'Jeunes médecins envoyés dans les déserts médicaux', toggle: true, min: 0, max: 1, step: 1, start: 0, span: 1, pc: 6, lag: 0.4, axis: { social: 0.2 },
      desc: 'Une année obligatoire là où l’on manque de médecins : les campagnes respirent, les internes protestent.',
      money: -0.3, fx: { sante: 0.008 }, grp: { ruraux: 0.05, retraites: 0.02, jeunes: -0.02 } },
    { id: 'franchises', host: 'hopital', name: 'Franchises médicales', min: 0, max: 200, step: 10, start: 50, unit: ' €/an', span: 50, pc: 5, lag: 0.6, axis: { econ: 0.5 },
      desc: 'Le reste à payer par patient : responsabilise et rapporte, mais certains renoncent aux soins.',
      money: 0.04, fx: { sante: -0.00008, egalite: -0.00008 }, grp: { precaires: -0.0003, retraites: -0.0002 } },
    // Médicaments
    { id: 'prix_medic', host: 'pharma', name: 'Baisse imposée du prix des médicaments', min: 0, max: 30, step: 2, start: 10, unit: ' %', span: 10, pc: 5, lag: 0.5, axis: { econ: -0.4 },
      desc: 'La Sécurité sociale économise, mais les laboratoires délaissent un marché peu rentable : les pénuries s’aggravent.',
      money: 0.5, fx: { medicaments: -0.003 }, grp: { retraites: 0.001 } },
    { id: 'stocks', host: 'pharma', name: 'Stocks stratégiques', min: 0, max: 6, step: 0.5, start: 2, unit: ' mois', span: 2, pc: 4, lag: 0.3, axis: {},
      desc: 'Masques, vaccins, antibiotiques, médicaments essentiels : de quoi tenir lors d’une crise.',
      money: -0.3, grp: { retraites: 0.003 } },
    { id: 'biotech', host: 'pharma', name: 'Fonds biotech et essais cliniques', min: 0, max: 3, step: 0.5, start: 0.5, unit: ' Md€/an', span: 1, pc: 4, lag: 0.25, axis: { econ: 0.2 },
      desc: 'Financer les jeunes pousses de la santé et accélérer les essais cliniques.',
      money: -1, fx: { medicaments: 0.012, innovation: 0.004, entreprises: 0.003 }, grp: { entrepreneurs: 0.006 } },
    // Défense
    { id: 'armes', host: 'defense', name: 'Exportations d’armes autorisées', min: 0, max: 100, step: 10, start: 50, unit: ' %', span: 40, pc: 6, lag: 0.4, axis: { social: 0.3, econ: 0.2 },
      desc: 'Plus de licences : des usines qui tournent et des alliés armés… parfois au service de régimes douteux.',
      rel: { sud: 0.001, orient: 0.0005 }, fx: { aeronautique: 0.0018, exportations: 0.0005 }, grp: { ouvriers: 0.0008, progressistes: -0.002 } },
    { id: 'spatial', host: 'defense', name: 'Programme spatial', min: 0, max: 6, step: 0.5, start: 2.5, unit: ' Md€/an', span: 2, pc: 5, lag: 0.2, axis: { econ: -0.1 },
      desc: 'Lanceurs, satellites, constellation souveraine : de la recherche de pointe et de l’indépendance.',
      money: -1, cyber: 0.02, fx: { innovation: 0.004, aeronautique: 0.006, tech: 0.002 }, grp: { jeunes: 0.003 } },
    { id: 'service', host: 'defense', name: 'Service national', min: 0, max: 2, step: 1, start: 0, span: 1, pc: 9, lag: 1, axis: {},
      desc: 'Brasser la jeunesse sous l’uniforme : cohésion et réserve militaire, au prix d’un an de la vie des jeunes.',
      opts: [
        { name: 'Pas de service', desc: 'Armée de métier uniquement.' },
        { name: 'Service volontaire', desc: 'Quelques mois proposés aux jeunes qui le souhaitent.', years: 1, trans: 1, money: -1, fx: { cohesion: 0.02, securite: 0.005 }, grp: { conservateurs: 0.04, jeunes: 0.01 }, axis: { social: 0.3 } },
        { name: 'Service militaire obligatoire', desc: 'Toute une classe d’âge sous les drapeaux pendant un an.', years: 2, trans: 3, money: -4, fx: { cohesion: 0.05, securite: 0.02, emploi: -0.005 }, grp: { conservateurs: 0.10, jeunes: -0.10, progressistes: -0.05 }, axis: { social: 0.8 } }
      ] },
    { id: 'opex', host: 'defense', name: 'Soldats engagés à l’étranger', min: 0, max: 10, step: 1, start: 3, unit: ' 000', span: 4, pc: 6, lag: 0.5, axis: { social: 0.3 },
      desc: 'Lutter contre le terrorisme à sa source et tenir ses alliances, au risque d’être ciblé en retour.',
      money: -0.4, rel: { atlantique: 0.01, union: 0.004 }, grp: { conservateurs: 0.003, progressistes: -0.004 } },
    { id: 'cyber', host: 'surveillance', name: 'Cyberdéfense', min: 0, max: 3, step: 0.25, start: 0.5, unit: ' Md€/an', span: 1, pc: 4, lag: 0.3, axis: {},
      desc: 'Protéger hôpitaux, administrations et entreprises contre les rançongiciels et l’espionnage.',
      money: -1, cyber: 0.25, grp: { entrepreneurs: 0.004 } },
    // Sécurité
    { id: 'prisons', host: 'severite_penale', name: 'Places de prison', min: 50000, max: 100000, step: 2000, start: 62000, unit: ' places', span: 10000, pc: 5, lag: 0.08, axis: { social: 0.5 },
      desc: 'Construire des prisons prend des années. Sans places, des peines plus lourdes entassent les détenus et nourrissent la récidive.',
      money: -0.00012, grp: { conservateurs: 0.000003 } },
    { id: 'proximite', host: 'police', name: 'Police de proximité', toggle: true, min: 0, max: 1, step: 1, start: 0, span: 1, pc: 5, lag: 0.3, axis: { social: -0.2 },
      desc: 'Des policiers qui connaissent le quartier : moins de cambriolages et de tensions, plus de confiance.',
      money: -1, fx: { securite: 0.012, confiance: 0.008, cohesion: 0.005 }, grp: { retraites: 0.02, progressistes: 0.02 } },
    // Banques et finance
    { id: 'ttf', host: 'finance', name: 'Taxe sur les transactions financières', min: 0, max: 1, step: 0.05, start: 0.3, unit: ' %', span: 0.4, pc: 5, lag: 0.6, axis: { econ: -0.6 },
      desc: 'Une taxe sur chaque achat d’action : rapporte et freine la spéculation, mais une partie des transactions part à l’étranger.',
      money: 6, fx: { finance: 0.02, entreprises: -0.02 }, grp: { progressistes: 0.03, entrepreneurs: -0.03 } },
    { id: 'livret', host: 'finance', name: 'Taux du livret d’épargne populaire', min: 0, max: 6, step: 0.25, start: 2.5, unit: ' %', span: 2, pc: 4, lag: 0.8, axis: { econ: -0.2 },
      desc: 'Rémunère l’épargne des ménages… et finance le logement social, qui devient plus cher quand le taux monte.',
      housing: { build: -0.015 }, fx: { pouvoir_achat: 0.004, economie: -0.003 }, grp: { retraites: 0.02, classeMoyenne: 0.012, conservateurs: 0.006, familles: 0.006 } },
    { id: 'separation', host: 'finance', name: 'Séparer banques de dépôt et d’affaires', toggle: true, min: 0, max: 1, step: 1, start: 0, span: 1, pc: 7, lag: 0.3, axis: { econ: -0.6 },
      desc: 'L’épargne des ménages à l’abri des paris des salles de marché : moins de risque, un peu moins de crédit.',
      fx: { finance: 0.05, economie: -0.008 }, grp: { progressistes: 0.05, entrepreneurs: -0.03 } },
    { id: 'impatries', host: 'finance', name: 'Avantages fiscaux pour les financiers étrangers', toggle: true, min: 0, max: 1, step: 1, start: 0, span: 1, pc: 5, lag: 0.4, axis: { econ: 0.7 },
      desc: 'Attirer banques et fonds après les crises des places voisines : des emplois très qualifiés, une image de paradis fiscal.',
      money: -0.5, fx: { entreprises: 0.01, economie: 0.006, egalite: -0.005 }, grp: { entrepreneurs: 0.03, progressistes: -0.03 } },
    // Dette
    { id: 'indexee', host: 'dette', name: 'Part de la dette indexée sur l’inflation', min: 0, max: 30, step: 2, start: 10, unit: ' %', span: 10, pc: 3, lag: 0.15, axis: {},
      desc: 'Moins chère quand l’inflation est basse, très chère quand elle flambe.', grp: {} },
    { id: 'regle_or', host: 'dette', consti: true, name: 'Règle d’or budgétaire', toggle: true, min: 0, max: 1, step: 1, start: 0, span: 1, pc: 8, lag: 1, axis: { econ: 0.5 },
      desc: 'Interdire un déficit au-delà de 3 % du PIB : les marchés et l’Union sont rassurés, mais chaque dépassement vous coûte en crédibilité.',
      rel: { union: 0.05 }, fx: { confiance: 0.01 }, grp: { entrepreneurs: 0.03, conservateurs: 0.02, progressistes: -0.02 } },
    // Adaptation
    { id: 'eau', host: 'adaptation', name: 'Retenues d’eau et réseaux', min: 0, max: 4, step: 0.5, start: 0.5, unit: ' Md€/an', span: 1.5, pc: 4, lag: 0.2, axis: { eco: -0.2 },
      desc: 'Bassines pour l’irrigation, réparation des fuites, réutilisation des eaux usées : l’agriculture tient les sécheresses, les écologistes contestent les bassines.',
      money: -1, fx: { agriculture: 0.008, climat: 0.01 }, grp: { ruraux: 0.01, ecologistes: -0.006 } },
    { id: 'forets', host: 'adaptation', name: 'Forêts et prévention des incendies', min: 0, max: 3, step: 0.25, start: 0.3, unit: ' Md€/an', span: 1, pc: 4, lag: 0.15, axis: { eco: 0.4 },
      desc: 'Pompiers, débroussaillage, replantation d’essences résistantes.',
      money: -1, fx: { climat: 0.012, environnement: 0.005 }, grp: { ruraux: 0.006, ecologistes: 0.006 } },
    { id: 'digues', host: 'adaptation', name: 'Digues et zones inondables inconstructibles', toggle: true, min: 0, max: 1, step: 1, start: 0, span: 1, pc: 6, lag: 0.2, axis: { eco: 0.3 },
      desc: 'Protéger les côtes et les vallées, et interdire de construire là où l’eau reviendra.',
      money: -1.5, housing: { build: -0.02 }, fx: { climat: 0.03 }, grp: { ruraux: 0.01, entrepreneurs: -0.01 } },
    // Choix de société
    { id: 'fin_de_vie', host: 'hopital', name: 'Fin de vie', min: 0, max: 1, step: 1, start: 0, span: 1, pc: 8, lag: 1, axis: {}, society: true,
      desc: 'Une question de conscience qui divise chaque camp.',
      opts: [
        { name: 'Soins palliatifs seulement', desc: 'L’aide active à mourir reste interdite.' },
        { name: 'Aide à mourir encadrée', desc: 'Pour les malades incurables qui le demandent, sous contrôle médical.', years: 1, trans: 0, fx: { libertes: 0.02 }, grp: { progressistes: 0.08, conservateurs: -0.08, retraites: 0.01 }, axis: { social: -0.6 } }
      ] },
    { id: 'cannabis', host: 'severite_penale', name: 'Cannabis', min: 0, max: 2, step: 1, start: 0, span: 1, pc: 8, lag: 1, axis: {}, society: true,
      desc: 'La prohibition nourrit les trafics ; la légalisation banalise un produit nocif.',
      opts: [
        { name: 'Interdiction et amendes', desc: 'Le régime actuel.' },
        { name: 'Dépénalisation de l’usage', desc: 'Plus de poursuites pour les consommateurs ; la vente reste interdite.', years: 1, trans: 0, fx: { libertes: 0.01 }, grp: { jeunes: 0.04, progressistes: 0.03, conservateurs: -0.05 }, axis: { social: -0.4 } },
        { name: 'Légalisation encadrée', desc: 'Vente par des boutiques agréées, taxée et contrôlée : le trafic recule, la consommation un peu moins.', years: 1, trans: 0, money: 2, fx: { libertes: 0.02, securite: 0.01, sante: -0.005 }, grp: { jeunes: 0.08, progressistes: 0.05, conservateurs: -0.10, retraites: -0.04 }, axis: { social: -0.7 } }
      ] },
    { id: 'vote16', host: 'participation', name: 'Droit de vote à 16 ans', toggle: true, min: 0, max: 1, step: 1, start: 0, span: 1, pc: 7, lag: 1, axis: { social: -0.3 }, society: true,
      desc: 'Faire entrer les lycéens dans la vie démocratique.',
      fx: { confiance: 0.005 }, grp: { jeunes: 0.05, conservateurs: -0.03 } },
    { id: 'laicite', host: 'ecoles', name: 'Signes religieux', min: 0, max: 2, step: 1, start: 0, span: 1, pc: 8, lag: 1, axis: {}, society: true,
      desc: 'Jusqu’où la neutralité religieuse doit-elle s’étendre ?',
      opts: [
        { name: 'Règles actuelles', desc: 'Interdits à l’école et pour les agents publics.' },
        { name: 'Les interdire aussi à l’université', desc: 'Une laïcité étendue aux étudiants majeurs.', years: 1, trans: 0, fx: { cohesion: 0.01, libertes: -0.02 }, grp: { conservateurs: 0.06, progressistes: -0.05 }, axis: { social: 0.6 } },
        { name: 'Les autoriser aux lycéens majeurs', desc: 'Une laïcité assouplie.', years: 1, trans: 0, fx: { cohesion: -0.01, libertes: 0.02 }, grp: { progressistes: 0.04, conservateurs: -0.07 }, axis: { social: -0.5 } }
      ] },
    { id: 'uniforme', host: 'ecoles', name: 'Uniforme à l’école', toggle: true, min: 0, max: 1, step: 1, start: 0, span: 1, pc: 5, lag: 0.5, axis: { social: 0.5 }, society: true,
      desc: 'Effacer les marques et les différences de milieu… ou une nostalgie coûteuse.',
      money: -0.5, fx: { cohesion: 0.006, education: 0.002 }, grp: { conservateurs: 0.04, familles: 0.01, progressistes: -0.02 } }
,
    // Nouvelles mesures
    { id: 'heures_sup', host: 'temps_travail', name: 'Heures supplémentaires défiscalisées', toggle: true, min: 0, max: 1, step: 1, start: 0, span: 1, pc: 5, lag: 0.5, axis: { econ: 0.5 },
      desc: 'Travailler plus pour gagner plus, sans impôt ni cotisations : du pouvoir d’achat, moins d’embauches.',
      money: -3, fx: { pouvoir_achat: 0.015, emploi: -0.004 }, grp: { ouvriers: 0.05, classeMoyenne: 0.03, entrepreneurs: 0.03 } },
    { id: 'aidants', host: 'dependance', name: 'Congé indemnisé pour les aidants', toggle: true, min: 0, max: 1, step: 1, start: 0, span: 1, pc: 4, lag: 0.5, axis: { econ: -0.3 },
      desc: 'Trois mois rémunérés pour s’occuper d’un parent dépendant.', money: -1.5, fx: { egalite: 0.005, cohesion: 0.005 }, grp: { familles: 0.04, retraites: 0.03 } },
    { id: 'pass_culture', host: 'culture', name: 'Pass culture pour les jeunes', toggle: true, min: 0, max: 1, step: 1, start: 0, span: 1, pc: 3, lag: 0.5, axis: { econ: -0.2 },
      desc: 'Un crédit de 300 € à 18 ans pour les livres, spectacles et musées.', money: -0.3, fx: { cohesion: 0.004, mobilite: 0.003 }, grp: { jeunes: 0.04 } },
    { id: 'velo', host: 'transports', name: 'Plan vélo et mobilités douces', min: 0, max: 3, step: 0.25, start: 0.25, unit: ' Md€/an', span: 1, pc: 3, lag: 0.3, axis: { eco: 0.6 },
      desc: 'Pistes cyclables, primes au vélo électrique : moins de voitures en ville, peu d’effet à la campagne.', money: -1, fx: { environnement: 0.006, sante: 0.003, pouvoir_achat: 0.002 }, grp: { ecologistes: 0.01, jeunes: 0.006, ruraux: -0.004 } },
    { id: 'fraude_sociale', host: 'fraude', name: 'Priorité aux contrôles des prestations sociales', min: 0, max: 100, step: 10, start: 30, unit: ' %', span: 40, pc: 4, lag: 0.4, axis: { econ: 0.5, social: 0.3 },
      desc: 'La part des contrôles consacrée aux allocations plutôt qu’à la fraude fiscale : rapporte moins, plaît à droite.', money: -0.02, fx: { egalite: -0.0002 }, grp: { conservateurs: 0.001, precaires: -0.001, progressistes: -0.001 } }
  ];

  // ---------------------------------------------------------------------------
  // Interactions entre mesures : la valeur f(s) est positive quand la combinaison fonctionne,
  // négative quand elle grince. Les effets (fx sur les indicateurs, grp sur les groupes) sont multipliés par f.
  // ---------------------------------------------------------------------------
  const pos = v => Math.max(0, v);
  const SYNERGIES = [
    { id: 'carbone_transports', pols: ['taxe_carbone', 'transports'], names: ['Taxe carbone avec des alternatives', 'Taxe carbone sans alternative'],
      desc: 'Taxer le carburant là où il n’y a ni bus ni train, c’est taxer sans changer les comportements. Avec de bons transports publics, la même taxe réduit vraiment les émissions et fâche moins.',
      f: s => (s.eff.transports - 0.45) * s.eff.taxe_carbone * 6, fx: { environnement: 0.10, pouvoir_achat: 0.06 }, grp: { ruraux: 0.10 } },
    { id: 'police_justice', pols: ['police', 'justice'], names: ['Police et justice au même rythme', 'Police sans juges'],
      desc: 'Sans magistrats, les interpellations n’aboutissent pas : les policiers se découragent et les délinquants récidivent. La justice est le goulot d’étranglement de la sécurité.',
      f: s => s.eff.police * (s.eff.justice - 0.42) * 5, fx: { securite: 0.10, confiance: 0.04 }, grp: { conservateurs: 0.05 } },
    { id: 'recherche_universites', pols: ['recherche', 'universites'], names: ['Recherche et universités se renforcent', 'Recherche et universités à la peine'],
      desc: 'Des laboratoires sans étudiants bien formés, ou des universités sans recherche, ne produisent pas grand-chose : c’est le plus faible des deux qui fixe le rythme.',
      f: s => (Math.min(s.eff.recherche, s.eff.universites) - 0.4) * 2.5, fx: { innovation: 0.20, competitivite: 0.06 }, grp: { jeunes: 0.04 } },
    { id: 'famille_complete', pols: ['creches', 'conge_parental', 'allocations_familiales'], names: ['Politique familiale complète', 'Garde d’enfants : le maillon faible'],
      desc: 'L’argent ne suffit pas : sans place en crèche ni congé décent, les parents renoncent au deuxième enfant ou à leur emploi.',
      f: s => (Math.min(s.eff.creches, s.eff.conge_parental) - 0.3) * 3, fx: { natalite: 0.15, emploi: 0.012, egalite: 0.03 }, grp: { familles: 0.08 } },
    { id: 'smic_competitivite', pols: ['salaire_minimum'], names: ['Salaire minimum porté par la productivité', 'Salaire minimum trop lourd pour l’économie'],
      desc: 'Un salaire minimum élevé passe bien quand les entreprises sont productives (qualifications, innovation, énergie bon marché). Sinon, il détruit les emplois les moins qualifiés.',
      f: s => -(s.eff.salaire_minimum - 0.5) * (0.5 - s.ind.competitivite) * 8, fx: { emploi: 0.12, industrie: 0.06 }, grp: {} },
    { id: 'mix_electrique', pols: ['nucleaire', 'renouvelables'], names: ['Électricité décarbonée et exportée', 'Il faut du gaz importé pour boucler le mix'],
      desc: 'Nucléaire et renouvelables doivent couvrir ensemble toute la demande. Ce qui manque est produit au gaz importé : cher, polluant, et dangereux en cas de choc énergétique.',
      f: s => clamp01b(0.4 * pos(s.eff.nucleaire + s.eff.renouvelables - 1) - 3 * pos(1 - s.eff.nucleaire - s.eff.renouvelables)), fx: { energie: 0.15, environnement: 0.10, competitivite: 0.04 }, grp: { ecologistes: 0.05 } },
    { id: 'numerique_etat', pols: ['numerique', 'fonction_publique'], names: ['Des services publics modernisés', 'Moins d’agents sans outils : les guichets saturent'],
      desc: 'On peut réduire les effectifs si les démarches passent en ligne. Sans cela, les files d’attente s’allongent et les usagers perdent confiance.',
      f: s => (s.eff.numerique - 0.3) - pos(0.6 - s.eff.fonction_publique) * 1.5, fx: { confiance: 0.08, sante: 0.02, education: 0.02 }, grp: { ruraux: 0.04, retraites: 0.03 } },
    { id: 'loyers_construction', pols: ['loyers', 'logement_social'], names: ['Encadrer et construire à la fois', 'Encadrer sans construire : l’offre se raréfie'],
      desc: 'Encadrer les loyers protège les locataires en place, mais si l’on ne construit pas, les propriétaires retirent leurs biens et les nouveaux venus ne trouvent plus rien.',
      f: s => -(s.eff.loyers - 0.2) * (0.45 - s.eff.logement_social) * 6, fx: { logement: 0.12 }, grp: { jeunes: 0.05 } },
    { id: 'seniors', pols: ['pensions', 'droit_travail'], names: ['Seniors formés et maintenus en emploi', 'Reculer l’âge sans former les seniors'],
      desc: 'Reculer l’âge de départ ne fait travailler les seniors que s’ils trouvent un emploi. Sans formation, ils passent leurs dernières années au chômage.',
      f: s => s.levEff ? pos(s.levEff.age - 62) * (s.levEff.formation - 5) * 0.06 : 0, fx: { emploi: 0.03, egalite: 0.02 }, grp: { ouvriers: 0.04 } },
    { id: 'immigration_competences', pols: ['immig_selection', 'universites'], names: ['Talents attirés et formés', 'Des diplômes que l’économie n’utilise pas'],
      desc: 'Attirer des talents marche quand universités et entreprises peuvent les accueillir. Sinon, ils repartent.',
      f: s => (s.eff.immig_selection - 0.3) * (s.eff.universites - 0.3) * 6, fx: { innovation: 0.08, competitivite: 0.05 }, grp: { entrepreneurs: 0.04 } }
  ];
  SYNERGIES.push({ id: 've_batteries', pols: ['automobile'], names: ['Voiture électrique fabriquée ici', 'Voiture électrique importée'],
    desc: 'Pousser l’électrique sans usines de batteries, c’est remplacer des voitures fabriquées ici par des voitures importées. Avec des batteries produites sur place, la transition devient une renaissance industrielle.',
    f: s => s.macro && s.macro.ev !== undefined ? clamp01b((s.macro.ev - 0.18) * ((s.levEff ? s.levEff.gigafactories : 1) - 2.5) * 1.2) : 0, fx: { automobile: 0.12, industrie: 0.04 }, grp: { ouvriers: 0.04 } });
  SYNERGIES.push({ id: 'startups_capital', pols: ['startups', 'universites'], names: ['Des diplômés qui créent leur entreprise', 'Des startups sans talents formés'],
    desc: 'L’argent public pour les startups ne sert que s’il y a des ingénieurs et des chercheurs à embaucher.',
    f: s => (s.eff.startups - 0.2) * (s.eff.universites - 0.35) * 8, fx: { entreprises: 0.08, innovation: 0.05 }, grp: { jeunes: 0.03 } });
  SYNERGIES.push({ id: 'ia_reconversion', pols: ['tech'], names: ['L’IA crée plus d’emplois qu’elle n’en détruit', 'L’IA remplace des emplois sans reconversion'],
    desc: 'L’intelligence artificielle fait gagner en productivité, mais supprime des tâches. Avec un effort de reconversion, les salariés passent aux nouveaux métiers ; sans, ils pointent au chômage.',
    f: s => s.macro && s.macro.ai !== undefined && s.levEff ? clamp01b((s.macro.ai - 0.15) * (s.levEff.reconversion - 2) * 1.2) : 0, fx: { emploi: 0.10, egalite: 0.04 }, grp: { classeMoyenne: 0.05 } });
  SYNERGIES.push({ id: 'livret_logement', pols: ['finance', 'logement_social'], names: ['Logement social financé à bon compte', 'Un livret cher renchérit le logement social'],
    desc: 'Le logement social est financé par l’épargne des livrets : plus leur taux est élevé, plus construire coûte cher aux bailleurs.',
    f: s => s.levEff ? -(s.levEff.livret - 2.5) * s.eff.logement_social * 0.8 : 0, fx: { logement: 0.06 }, grp: {} });
  SYNERGIES.push({ id: 'tourisme_greves', pols: ['tourisme', 'transports'], names: ['Des transports qui amènent les touristes', 'Touristes bloqués par des transports défaillants'],
    desc: 'Un touriste qui arrive par le train ou l’avion a besoin de transports fiables jusqu’à sa destination.',
    f: s => (s.eff.transports - 0.45) * (s.eff.tourisme + 0.3) * 3, fx: { tourisme: 0.08 }, grp: {} });
  function clamp01b(v) { return Math.max(-1, Math.min(1, v)); }

  // ---------------------------------------------------------------------------
  // Gestion de crise : mesures d'urgence possibles pendant l'état d'urgence économique et sociale
  //  money : Md€/an tant qu'elles durent ; turns : durée en trimestres
  // ---------------------------------------------------------------------------
  const CRISIS_MEASURES = [
    { id: 'bouclier', name: 'Bouclier tarifaire', icon: 'energie', money: -15, turns: 6, desc: 'L’État bloque les prix de l’électricité et du gaz. Cher, mais immédiat.',
      fx: { pouvoir_achat: 0.08, energie: 0.06 }, grp: { retraites: 0.05, precaires: 0.05, ruraux: 0.04 }, infl: -0.012 },
    { id: 'chomage_partiel', name: 'Chômage partiel massif', icon: 'emploi', money: -20, turns: 6, desc: 'L’État paie les salaires plutôt que de laisser les entreprises licencier.',
      fx: { emploi: 0.09, industrie: 0.03, cohesion: 0.02 }, grp: { ouvriers: 0.07, classeMoyenne: 0.03 } },
    { id: 'pge', name: 'Prêts garantis aux entreprises', icon: 'aides_entreprises', money: -5, turns: 6, desc: 'Des crédits garantis par l’État pour éviter les faillites en chaîne. Une partie ne sera jamais remboursée.',
      fx: { economie: 0.06, competitivite: 0.03, industrie: 0.02 }, grp: { entrepreneurs: 0.09 } },
    { id: 'relance', name: 'Plan de relance par les chantiers', icon: 'infrastructures', money: -25, turns: 6, desc: 'Rénovation, rail, réseaux : l’argent public relance l’activité et laisse des infrastructures.',
      fx: { economie: 0.07, emploi: 0.04, infrastructures: 0.03 }, grp: { ouvriers: 0.04, entrepreneurs: 0.03 }, build: 0.12 },
    { id: 'gel_loyers', name: 'Gel des loyers et des expulsions', icon: 'loyers', money: 0, turns: 6, desc: 'Personne ne perd son toit pendant la crise. Les propriétaires grincent et certains chantiers s’arrêtent.',
      fx: { pouvoir_achat: 0.03, cohesion: 0.03 }, grp: { precaires: 0.07, jeunes: 0.04, retraites: -0.02, entrepreneurs: -0.03 }, build: -0.05 },
    { id: 'bce', name: 'Appel à la banque centrale et à l’Union', icon: 'earth', money: 0, turns: 12, desc: 'La banque centrale rachète votre dette et l’Union garantit vos emprunts : les taux redescendent et les marchés se calment. En échange, Bruxelles surveille vos comptes.',
      fx: { confiance: -0.01 }, grp: { conservateurs: -0.04, ruraux: -0.02, entrepreneurs: 0.04 }, rate: -0.02 },
    { id: 'solidarite', name: 'Contribution exceptionnelle des plus aisés', icon: 'impot_fortune', money: 14, turns: 8, desc: 'Une taxe temporaire sur les hauts revenus et les grandes entreprises pour partager l’effort.',
      fx: { egalite: 0.04, confiance: 0.02, economie: -0.01 }, grp: { entrepreneurs: -0.10, progressistes: 0.06, ouvriers: 0.04, precaires: 0.03 } }
  ];
  // Sensibilité des régions à l'état du pays : une région industrielle suit l'industrie, une région agricole l'agriculture
  // Acteurs de la société : ce qu'ils veulent (pol : sens souhaité de chaque mesure), qui les écoute au Parlement, ce qu'ils font
  const ACTORS = [
    { id: 'syndicats', name: 'Les syndicats de salariés', short: 'Syndicats', icon: 'emploi', ally: { econ: -0.8 }, str: 0.6,
      pol: { pensions: 1, salaire_minimum: 1, droit_travail: 1, chomage: 0.8, temps_travail: 0.6, fonction_publique: 0.5, impot_societes: 0.3, impot_fortune: 0.3 }, lev: { duree_chomage: 0.03, indexation: 0.01 }, ind: { emploi: 1, pouvoir_achat: 0.8 },
      low: { id: 'greve_generale', name: 'Grève interprofessionnelle', text: 'Les syndicats appellent à une journée de grève dans tout le pays, et menacent de recommencer.', fx: { economie: -0.015 }, mvt: 0.3, turns: 3 },
      high: { id: 'accord_social', name: 'Climat social apaisé', text: 'Les syndicats saluent vos choix : les conflits sociaux s’apaisent.', mvt: -0.3, turns: 6 } },
    { id: 'patronat', name: 'Le patronat', short: 'Patronat', icon: 'entreprises', ally: { econ: 0.8 }, str: 0.6,
      pol: { impot_societes: -1, droit_travail: -0.8, temps_travail: -1, salaire_minimum: -0.5, normes_env: -0.5, aides_entreprises: 0.6, nationalisations: -0.6, impot_fortune: -0.4 }, lev: { cotisations: -0.08 }, ind: { economie: 1, competitivite: 0.8 },
      low: { id: 'greve_investissement', name: 'Grève de l’investissement', text: 'Les grands patrons gèlent leurs projets d’investissement « tant que la visibilité ne sera pas rétablie ».', fx: { entreprises: -0.03, economie: -0.015, emploi: -0.01 }, turns: 6 },
      high: { id: 'pacte_investissement', name: 'Pacte d’investissement', text: 'Le patronat annonce un plan d’investissement et d’embauches, confiant dans votre politique.', fx: { economie: 0.012, emploi: 0.01, entreprises: 0.02 }, turns: 6 } },
    { id: 'agricole', name: 'Le syndicat agricole', short: 'Syndicat agricole', icon: 'agriculture', ally: { social: 0.5, econ: 0.3 }, str: 0.5,
      pol: { agriculture: 1, normes_env: -1, taxe_carbone: -0.6, protectionnisme: 0.5 }, lev: { pesticides: -0.01, deal_atl_agri: -0.5, deal_sud_agri: -0.5 }, ind: { agriculture: 1.2 },
      low: { id: 'blocages', name: 'Blocages agricoles', text: 'Tracteurs sur les autoroutes, préfectures assiégées : le syndicat agricole fait plier les élus locaux.', fx: { economie: -0.005, securite: -0.01 }, mvt: 0.3, turns: 3 } },
    { id: 'ong', name: 'Les ONG environnementales', short: 'ONG', icon: 'environnement', ally: { eco: 0.9 }, str: 0.5,
      pol: { normes_env: 1, taxe_carbone: 0.8, renouvelables: 0.8, transports: 0.5 }, ind: { environnement: 1, climat: 0.6 }, emissions: 2,
      low: { id: 'proces', name: 'L’État attaqué en justice', text: 'Des ONG assignent l’État pour inaction climatique : le tribunal examinera si la trajectoire d’émissions est respectée.', turns: 0 } },
    { id: 'elus', name: 'Les maires et élus locaux', short: 'Élus locaux', icon: 'participation', ally: { social: 0.3 }, senate: true, str: 0.5,
      pol: { fonction_publique: 0.6, transports: 0.4, hopital: 0.6, ecoles: 0.5 }, lev: { decentralisation: 0.004, dotations: 0.012 }, rural: 2.5,
      low: { id: 'fronde', name: 'Fronde des maires', text: 'Des milliers de maires dénoncent l’abandon des territoires. Les sénateurs, qu’ils élisent, font bloc.', senate: -0.9, region: -0.02, turns: 6 },
      high: { id: 'elus_allies', name: 'Les élus locaux vous soutiennent', text: 'L’association des maires salue l’attention portée aux territoires. Le Sénat se montre conciliant.', senate: 0.4, turns: 6 } }
  ];
  // Grand dessein : l'ambition du mandat, avec des étapes à chaque élection
  const DESSEINS = [
    { id: 'industrie', name: 'Réindustrialiser le pays', icon: 'industrie', desc: 'Faire revenir les usines : emplois industriels, exportations, régions ouvrières.', metric: 'industryJobs', unit: ' % d’emplois industriels', goals: [8, 18], good: 1, cheap: ['aides_entreprises', 'protectionnisme', 'automobile', 'apprentissage'], groups: ['ouvriers', 'ruraux'] },
    { id: 'climat', name: 'Atteindre la neutralité carbone', icon: 'environnement', desc: 'Faire chuter les émissions : énergie, transports, logement, industrie.', metric: 'emissionsCut', unit: ' % d’émissions en moins', goals: [18, 40], good: 1, cheap: ['renouvelables', 'transports', 'taxe_carbone', 'normes_env'], groups: ['ecologistes', 'jeunes'] },
    { id: 'emploi', name: 'Le plein emploi', icon: 'emploi', desc: 'Ramener le chômage au plus bas : formation, création d’entreprises, croissance.', metric: 'unemploymentCut', unit: ' pt de chômage en moins', goals: [1.5, 3], good: 1, cheap: ['apprentissage', 'startups', 'droit_travail'], groups: ['jeunes', 'precaires'] },
    { id: 'dette', name: 'Désendetter le pays', icon: 'budget', desc: 'Réduire la dette rapportée à la richesse : budget tenu, croissance, réformes.', metric: 'debtCut', unit: ' pt de dette en moins', goals: [4, 12], good: 1, cheap: ['fonction_publique', 'fraude', 'numerique'], groups: ['entrepreneurs', 'retraites'] },
    { id: 'pauvrete', name: 'Faire reculer la pauvreté', icon: 'egalite', desc: 'Moins de pauvres, moins d’écarts : minima sociaux, logement, école, emploi.', metric: 'povertyCut', unit: ' pt de pauvreté en moins', goals: [1, 2.5], good: 1, cheap: ['logement_social', 'chomage', 'creches', 'salaire_minimum'], groups: ['precaires', 'progressistes'] }
  ];
  // Entreprises : le tissu de départ. stage : jeune pousse, croissance (ETI), champion national, multinationale, filiale étrangère
  // reg : poids de chaque région dans ses emplois ; policies / levers : mesures qui l'aident ; energy : sensibilité au prix de l'énergie
  const FIRMS = [
    { id: 'voltia', fil: 'nucleaire_ex', name: 'Voltia', sector: 'energie', stage: 'champion', jobs: 160, state: 'etat_energie', desc: 'Électricien historique, parc nucléaire et barrages.', reg: { est: 0.25, vallee: 0.25, nord: 0.15, capitale: 0.15, montagnes: 0.2 }, policies: { nucleaire: 0.6, renouvelables: 0.2 } },
    { id: 'mecanor', fil: 'automobile', name: 'Mécanor', sector: 'automobile', stage: 'champion', jobs: 120, desc: 'Constructeur automobile, usines dans le Nord et l’Est.', reg: { nord: 0.45, est: 0.4, ouest: 0.15 }, policies: { automobile: 0.6 }, energy: 0.6, levers: { gigafactories: 0.03, bonus_ve: 0.0002 } },
    { id: 'aerostral', name: 'Aérostral', sector: 'aeronautique', stage: 'champion', jobs: 100, desc: 'Avionneur et motoriste, cœur de l’industrie aéronautique.', reg: { sud: 0.6, capitale: 0.2, ouest: 0.2 }, policies: { recherche: 0.4, defense: 0.3 }, bidder: 'chine' },
    { id: 'hexabank', fil: 'place', name: 'Banque Hexagone', sector: 'finance', stage: 'champion', jobs: 80, state: 'etat_banque', desc: 'Première banque du pays, très exposée à la dette publique.', reg: { capitale: 0.6, ouest: 0.2, sud: 0.2 }, debt: 1 },
    { id: 'luxea', fil: 'luxe', name: 'Luxéa', sector: 'industrie', stage: 'multi', jobs: 60, desc: 'Maison de luxe et de cosmétiques, présente dans le monde entier.', reg: { capitale: 0.5, ouest: 0.2, littoral: 0.3 }, world: 1 },
    { id: 'agrimonde', fil: 'agrofood', name: 'Agrimonde', sector: 'agriculture', stage: 'multi', jobs: 70, desc: 'Géant de l’agroalimentaire : laiterie, céréales, vins.', reg: { vallee: 0.4, ouest: 0.35, nord: 0.25 }, policies: { agriculture: 0.4 }, world: 1 },
    { id: 'numeris', young: true, name: 'Numéris', sector: 'numerique', stage: 'eti', jobs: 30, desc: 'Pépite du logiciel et de l’intelligence artificielle, convoitée à l’étranger.', reg: { capitale: 0.7, sud: 0.3 }, policies: { tech: 0.6, startups: 0.4 }, bidder: 'usa' },
    { id: 'forges', fil: 'industrie', name: 'Forges de l’Est', sector: 'industrie', stage: 'eti', jobs: 14, desc: 'Aciers spéciaux et pièces forgées, grosse consommatrice d’énergie.', reg: { est: 0.7, nord: 0.3 }, energy: 1 },
    { id: 'pharmavie', fil: 'pharma', name: 'Pharmavie', sector: 'pharma', stage: 'eti', jobs: 12, desc: 'Laboratoire de médicaments génériques et de vaccins.', reg: { capitale: 0.4, est: 0.3, sud: 0.3 }, policies: { pharma: 0.6 } },
    { id: 'batir', name: 'Bâtir Ensemble', sector: 'btp', stage: 'eti', jobs: 25, desc: 'Groupe de construction et de travaux publics.', reg: { capitale: 0.3, sud: 0.25, ouest: 0.25, littoral: 0.2 }, policies: { infrastructures: 0.5, logement_social: 0.4 } },
    { id: 'helios', fil: 'batteries', name: 'Hélios Batteries', sector: 'automobile', stage: 'startup', jobs: 1.2, desc: 'Jeune pousse des batteries pour voitures électriques.', reg: { nord: 0.7, est: 0.3 }, policies: { automobile: 0.4 }, levers: { gigafactories: 0.04 } },
    { id: 'quantix', fil: 'numerique', name: 'Quantix', sector: 'numerique', stage: 'startup', jobs: 0.4, desc: 'Calcul quantique et intelligence artificielle.', reg: { capitale: 0.8, sud: 0.2 }, policies: { recherche: 0.6, tech: 0.3 } },
    { id: 'bionova', fil: 'biotech', name: 'BioNova', sector: 'pharma', stage: 'startup', jobs: 0.3, desc: 'Biotechnologies contre les cancers.', reg: { capitale: 0.5, sud: 0.5 }, policies: { recherche: 0.5, pharma: 0.4 }, levers: { biotech: 0.08 } },
    { id: 'railia', fil: 'ferro', name: 'Railia', sector: 'industrie', stage: 'champion', jobs: 35, desc: 'Trains à grande vitesse, métros et signalisation, vendus dans le monde entier.', reg: { est: 0.4, nord: 0.3, ouest: 0.3 }, policies: { infrastructures: 0.4, transports: 0.3 } },
    { id: 'arsenal', fil: 'defense', name: 'Arsenal du Nord', sector: 'industrie', stage: 'champion', jobs: 40, desc: 'Blindés, artillerie, munitions et sous-marins.', reg: { nord: 0.3, est: 0.4, ouest: 0.3 }, policies: { defense: 0.6 } },
    { id: 'orbis', fil: 'spatial', name: 'Orbis', sector: 'aeronautique', stage: 'eti', jobs: 9, desc: 'Lanceurs et satellites de télécommunications.', reg: { sud: 0.7, capitale: 0.3 }, policies: { recherche: 0.3 } },
    { id: 'robotec', fil: 'robot', name: 'Robotec', sector: 'industrie', stage: 'eti', jobs: 4, desc: 'Robots industriels et machines-outils, convoité par les géants asiatiques.', reg: { est: 0.5, vallee: 0.5 } },
    { id: 'medica', fil: 'medtech', name: 'Médica Systèmes', sector: 'pharma', stage: 'eti', jobs: 6, desc: 'Imagerie médicale et dispositifs connectés.', reg: { capitale: 0.4, sud: 0.3, ouest: 0.3 }, policies: { hopital: 0.3 } },
    { id: 'cyberis', fil: 'cyber', young: true, name: 'Cyberis', sector: 'numerique', stage: 'startup', jobs: 0.8, desc: 'Cybersécurité et nuage souverain.', reg: { capitale: 0.6, ouest: 0.4 }, policies: { tech: 0.4 } },
    { id: 'h2vallee', fil: 'hydrogene', name: 'H2 Vallée', sector: 'energie', stage: 'startup', jobs: 0.6, desc: 'Électrolyseurs et hydrogène vert.', reg: { vallee: 0.6, sud: 0.4 } },
    { id: 'atlcloud', fil: 'numerique', name: 'Atlantica Cloud', sector: 'numerique', stage: 'foreign', origin: 'atlantique', jobs: 8, desc: 'Centres de données d’un géant américain du numérique.', reg: { capitale: 0.6, nord: 0.4 } },
    { id: 'dragon', fil: 'automobile', name: 'Dragon Motors', sector: 'automobile', stage: 'foreign', origin: 'orient', jobs: 6, desc: 'Usine de voitures électriques d’un constructeur chinois.', reg: { nord: 0.6, est: 0.4 } },
    { id: 'rhein', fil: 'industrie', name: 'Rheinchemie', sector: 'industrie', stage: 'foreign', origin: 'union', jobs: 10, desc: 'Sites chimiques d’un groupe de l’Union européenne.', reg: { est: 0.6, vallee: 0.4 }, energy: 0.8 }
  ];
  // pour baptiser les entreprises qui naissent en cours de partie
  const FIRM_NAMES = {
    numerique: [['Data', 'Cyber', 'Algo', 'Neuro', 'Pixel', 'Logi'], ['nova', 'mind', 'tech', 'flow', 'sens', 'lab']],
    pharma: [['Bio', 'Gen', 'Cell', 'Medi', 'Immu', 'Thera'], ['vie', 'nova', 'cure', 'pharm', 'gen', 'lab']],
    energie: [['Sol', 'Hydro', 'Eol', 'Atom', 'Volt', 'Therm'], ['ia', 'gen', 'watt', 'is', 'tek', 'ar']],
    automobile: [['Électr', 'Moto', 'Auto', 'Batt', 'Roul', 'Mobi'], ['ia', 'lis', 'gen', 'ix', 'on', 'eo']],
    aeronautique: [['Aéro', 'Astr', 'Orbi', 'Ciel', 'Avi', 'Spat'], ['nov', 'al', 'is', 'ys', 'ia', 'tek']],
    industrie: [['Indu', 'Méca', 'Fab', 'Robo', 'Chimi', 'Mat'], ['ris', 'tek', 'nov', 'ia', 'lux', 'is']],
    agriculture: [['Agri', 'Terr', 'Vert', 'Bio', 'Graine', 'Ferm'], ['tech', 'is', 'avenir', 'nov', 'ia', 'lab']],
    finance: [['Fin', 'Pay', 'Crédi', 'Assu', 'Bank', 'Cap'], ['tek', 'nova', 'lis', 'ix', 'ia', 'up']],
    tourisme: [['Voya', 'Séjour', 'Rivi', 'Escal', 'Hôtel', 'Côt'], ['go', 'ia', 'is', 'up', 'nov', 'eo']]
  };
  const FOREIGN_NAMES = { atlantique: ['Atlantica', 'Westcore', 'Libertas', 'Pioneer'], orient: ['Dragon', 'Empire', 'Jade', 'Orient'], union: ['Rhein', 'Kontinental', 'Alpen', 'Nord'], sud: ['Sul', 'Mercado', 'Andes', 'Sahel'] };
  // Préoccupations des électeurs : les sujets sur lesquels on vous juge, et ce qui les fait monter
  const ISSUES = [
    { id: 'pouvoir_achat', name: 'Pouvoir d’achat', inds: ['pouvoir_achat'], base: 0.2, icon: 'pouvoir_achat' },
    { id: 'emploi', name: 'Emploi', inds: ['emploi', 'economie'], base: 0.13, icon: 'emploi' },
    { id: 'securite', name: 'Sécurité', inds: ['securite'], base: 0.1, icon: 'securite' },
    { id: 'sante', name: 'Santé', inds: ['sante'], base: 0.1, icon: 'sante' },
    { id: 'environnement', name: 'Climat et environnement', inds: ['environnement', 'climat'], base: 0.09, icon: 'environnement' },
    { id: 'immigration', name: 'Immigration', inds: ['cohesion'], base: 0.08, icon: 'cohesion' },
    { id: 'dette', name: 'Dette et impôts', inds: [], base: 0.08, icon: 'budget' },
    { id: 'logement', name: 'Logement', inds: ['logement'], base: 0.07, icon: 'logement' },
    { id: 'education', name: 'École', inds: ['education'], base: 0.06, icon: 'education' },
    { id: 'inegalites', name: 'Inégalités', inds: ['egalite'], base: 0.06, icon: 'egalite' }
  ];
  // ce qu'un événement fait monter dans l'opinion ; les médias amplifient leurs sujets de prédilection
  const ISSUE_EVENTS = {
    attentat: { securite: 0.35 }, emeutes: { securite: 0.25, immigration: 0.1 }, flambee_alim: { pouvoir_achat: 0.2 }, faillites: { emploi: 0.2 }, fermetures: { emploi: 0.25 },
    exode_soignants: { sante: 0.2 }, blackout: { pouvoir_achat: 0.1, environnement: 0.05 }, banque: { dette: 0.15, emploi: 0.1 }, fuite_capitaux: { dette: 0.2 }, fuite_cerveaux: { education: 0.1 },
    canicule: { environnement: 0.15, sante: 0.05 }, secheresse: { environnement: 0.15 }, inondation: { environnement: 0.15 }, incendies: { environnement: 0.15 }, pandemie: { sante: 0.4 },
    crds: { dette: 0.1 }, big_krach: { emploi: 0.3, dette: 0.1 }, big_energie_guerre: { pouvoir_achat: 0.3, securite: 0.1 }, big_dette_crise: { dette: 0.4 }, big_migrations: { immigration: 0.4 }, big_rupture_ia: { emploi: 0.35, inegalites: 0.1 }, trade_war: { emploi: 0.1 }, mvt_soignants: { sante: 0.15 }, mvt_enseignants: { education: 0.15 }, mvt_carburant: { pouvoir_achat: 0.15 }, mvt_agents: { dette: 0.05 },
    sit_inflation: { pouvoir_achat: 0.15 }, sit_crise_logement: { logement: 0.2 }, sit_insecurite: { securite: 0.15 }, sit_chomage_masse: { emploi: 0.2 }, sit_crise_dette: { dette: 0.25 }, sit_tensions: { immigration: 0.15 }, sit_pollution: { environnement: 0.15 }
  };
  const ISSUE_MEDIA = { tele: ['securite', 'immigration'], reseaux: ['environnement', 'inegalites'], echo: ['dette', 'emploi'], quotidien: ['sante', 'inegalites'] };
  // Commerce : qui riposte sur quelles filières, et les accords qu'on peut négocier filière contre filière
  const RETALIATION = {
    atlantique: { sectors: ['aeronautique', 'industrie', 'agri'], why: 'droits de douane, taxe sur les géants du numérique' },
    orient: { sectors: ['industrie', 'automobile', 'aeronautique'], why: 'droits de douane, surtaxe sur ses voitures électriques' },
    sud: { sectors: ['agri', 'industrie'], why: 'droits de douane, accords suspendus' }
  };
  const TRADE_DEALS = [
    { id: 'atl_agri', host: 'agriculture', short: 'agriculture contre aéronautique', power: 'atlantique', name: 'Accord transatlantique', give: { sector: 'agri', label: 'Ouvrir votre marché agricole (bœuf, céréales, soja)', imp: 9 }, get: { sector: 'aeronautique', label: 'Commandes d’avions et fin de leurs taxes sur le luxe', exp: 11 },
      ind: { agriculture: -0.04, aeronautique: 0.03, industrie: 0.01, environnement: -0.008 }, grp: { ruraux: -0.12, ecologistes: -0.06, entrepreneurs: 0.06 }, rel: { atlantique: 0.1 } },
    { id: 'atl_num', host: 'tech', short: 'données contre automobile', power: 'atlantique', name: 'Accord sur le numérique', give: { sector: 'numerique', label: 'Libre circulation des données et des plateformes américaines', imp: 7 }, get: { sector: 'automobile', label: 'Fin de leurs droits de douane sur vos voitures', exp: 6 },
      ind: { tech: -0.03, automobile: 0.03, libertes: -0.01 }, grp: { progressistes: -0.06, ouvriers: 0.04, entrepreneurs: 0.02 }, rel: { atlantique: 0.08 } },
    { id: 'ori_auto', host: 'automobile', short: 'voitures électriques contre gaz', power: 'orient', name: 'Partenariat avec la Chine', give: { sector: 'automobile', label: 'Ouvrir votre marché à ses voitures électriques', imp: 8 }, get: { sector: 'energie', label: 'Gaz à prix garanti et débouchés pour le luxe', exp: 7 },
      ind: { automobile: -0.05, energie: 0.03, industrie: 0.01, pouvoir_achat: 0.01 }, grp: { ouvriers: -0.07, conservateurs: -0.04, entrepreneurs: 0.03 }, rel: { orient: 0.12, atlantique: -0.05, union: -0.03 } },
    { id: 'sud_agri', host: 'agriculture', short: 'agriculture contre équipements', power: 'sud', name: 'Accord avec les pays émergents', give: { sector: 'agri', label: 'Ouvrir votre marché agricole (sucre, volaille, viande)', imp: 6 }, get: { sector: 'industrie', label: 'Contrats d’équipements, de trains et de centrales', exp: 9 },
      ind: { agriculture: -0.04, industrie: 0.03, environnement: -0.01 }, grp: { ruraux: -0.1, ecologistes: -0.05, ouvriers: 0.03, entrepreneurs: 0.04 }, rel: { sud: 0.12 } },
    { id: 'sud_pharma', host: 'pharma', short: 'licences contre débouchés agricoles', power: 'sud', name: 'Accord sur la santé', give: { sector: 'pharma', label: 'Licences sur vos médicaments pour qu’ils y produisent des génériques', imp: 3 }, get: { sector: 'agri', label: 'Débouchés pour vos céréales, vins et produits laitiers', exp: 6 },
      ind: { medicaments: -0.03, agriculture: 0.03 }, grp: { ruraux: 0.07, entrepreneurs: -0.03, progressistes: 0.03 }, rel: { sud: 0.1 } },
    { id: 'uni_marches', host: 'infrastructures', short: 'marchés publics contre banques', power: 'union', name: 'Union des marchés de capitaux', give: { sector: 'industrie', label: 'Ouvrir vos marchés publics aux entreprises de l’Union', imp: 5 }, get: { sector: 'finance', label: 'Vos banques et assureurs partout dans l’Union', exp: 6 },
      ind: { finance: 0.03, industrie: -0.01 }, grp: { ouvriers: -0.04, entrepreneurs: 0.04 }, rel: { union: 0.08 } }
  ];
  // Filières : emplois (millions), salaire net moyen (€/mois), indicateur qui les porte, et répartition des emplois entre régions
  // ordre des régions : capitale, nord, est, ouest, vallee, littoral, sud, montagnes
  const SECTORS = [
    { id: 'agriculture', name: 'Agriculture', jobs: 0.75, wage: 1600, ind: 'agriculture', el: 0.8, reg: [0.02, 0.12, 0.12, 0.2, 0.3, 0.08, 0.1, 0.06], skill: 'saison' },
    { id: 'industrie', name: 'Industrie (chimie, luxe, agroalimentaire, machines)', short: 'Industrie', jobs: 2.1, wage: 2500, ind: 'industrie', el: 1.2, reg: [0.1, 0.22, 0.22, 0.14, 0.08, 0.06, 0.12, 0.06], skill: 'tech' },
    { id: 'automobile', name: 'Automobile', jobs: 0.35, wage: 2600, ind: 'automobile', el: 1.4, reg: [0.08, 0.3, 0.32, 0.14, 0.04, 0.02, 0.06, 0.04], skill: 'tech' },
    { id: 'aeronautique', name: 'Aéronautique et spatial', short: 'Aéronautique', jobs: 0.3, wage: 3300, ind: 'aeronautique', el: 1.2, reg: [0.2, 0.03, 0.05, 0.12, 0.02, 0.08, 0.48, 0.02], skill: 'ingenieur' },
    { id: 'pharma', name: 'Médicaments et biotechnologies', short: 'Médicaments', jobs: 0.1, wage: 3400, ind: 'medicaments', el: 1.2, reg: [0.35, 0.08, 0.15, 0.08, 0.06, 0.04, 0.16, 0.08], skill: 'ingenieur' },
    { id: 'energie', name: 'Énergie', jobs: 0.25, wage: 3200, ind: 'energie', el: 0.6, reg: [0.15, 0.12, 0.18, 0.12, 0.15, 0.1, 0.1, 0.08], skill: 'tech' },
    { id: 'btp', name: 'Bâtiment et travaux publics', short: 'Bâtiment', jobs: 1.6, wage: 2200, el: 1, reg: [0.2, 0.12, 0.11, 0.14, 0.1, 0.1, 0.15, 0.08], skill: 'btp' },
    { id: 'tourisme', name: 'Tourisme, hôtellerie, restauration', short: 'Tourisme', jobs: 3.3, wage: 1700, ind: 'tourisme', el: 0.9, reg: [0.2, 0.06, 0.07, 0.1, 0.05, 0.22, 0.2, 0.1], skill: 'saison' },
    { id: 'numerique', name: 'Numérique', jobs: 1.0, wage: 3600, ind: 'tech', el: 1.3, reg: [0.55, 0.05, 0.06, 0.1, 0.02, 0.04, 0.15, 0.03], skill: 'ingenieur' },
    { id: 'finance', name: 'Banque et assurance', short: 'Finance', jobs: 0.85, wage: 3500, ind: 'finance', el: 0.8, reg: [0.55, 0.07, 0.07, 0.1, 0.03, 0.05, 0.1, 0.03], skill: 'ingenieur' },
    { id: 'public', name: 'Services publics (écoles, hôpitaux, administrations)', short: 'Services publics', jobs: 5.6, wage: 2300, el: 1, reg: [0.18, 0.13, 0.12, 0.13, 0.1, 0.1, 0.14, 0.1], skill: 'public' },
    { id: 'services', name: 'Commerce et autres services', short: 'Commerce et services', jobs: 13.5, wage: 2100, el: 1, reg: [0.24, 0.12, 0.11, 0.13, 0.09, 0.1, 0.14, 0.07], skill: 'divers' }
  ];
  // économie de chaque région : chômage de départ (%), sensibilité des prix du logement, part rurale (services publics plus fragiles)
  const REGION_ECO = {
    capitale: { u0: 6.5, hp: 1.5, rural: 0.05 }, nord: { u0: 10, hp: 0.6, rural: 0.3 }, est: { u0: 8, hp: 0.8, rural: 0.35 }, ouest: { u0: 6, hp: 1, rural: 0.4 },
    vallee: { u0: 6.5, hp: 0.6, rural: 0.75 }, littoral: { u0: 7.5, hp: 1.3, rural: 0.35 }, sud: { u0: 10.5, hp: 1.1, rural: 0.3 }, montagnes: { u0: 7, hp: 0.7, rural: 0.8 }
  };
  const REG_IND = {
    capitale: { logement: 0.25, competitivite: 0.10, innovation: 0.08, entreprises: 0.12 }, nord: { industrie: 0.30, emploi: 0.20, automobile: 0.10 }, est: { industrie: 0.20, securite: 0.12, energie: 0.08, automobile: 0.15 },
    ouest: { agriculture: 0.12, education: 0.06, logement: 0.06 }, vallee: { agriculture: 0.35, infrastructures: 0.08 }, littoral: { environnement: 0.20, logement: 0.10, tourisme: 0.20, climat: 0.08 },
    sud: { emploi: 0.18, securite: 0.12, logement: 0.08, aeronautique: 0.12, tourisme: 0.10, climat: 0.10 }, montagnes: { infrastructures: 0.18, sante: 0.12, tourisme: 0.12, climat: 0.08 }
  };
  // Mécanismes en chaîne, expliqués au joueur dans la fiche de chaque indicateur
  const MECHANISMS = {
    economie: ['Recettes : la croissance gonfle le PIB, donc les impôts et les cotisations, et fait baisser la dette en proportion.', 'Inflation : une économie en surchauffe fait monter les prix, puis la banque centrale remonte ses taux.', 'Immobilier : la demande de logements suit les revenus ; les prix montent avec la croissance.', 'Émigration : quand l’économie stagne, les jeunes diplômés partent.', 'Notation : les agences regardent la dette rapportée au PIB.'],
    emploi: ['Allocations chômage : leur coût augmente avec le chômage.', 'Immobilier : sans emploi stable, on n’achète pas.', 'Précarité : le chômage fait basculer des électeurs vers les précaires.', 'Délinquance et santé se dégradent avec le chômage.'],
    confiance: ['Consommation : des ménages confiants dépensent, ce qui soutient la croissance.', 'Capital politique : la confiance en rapporte chaque trimestre.', 'Émigration : la défiance pousse au départ.'],
    logement: ['Natalité : sans logement abordable, on retarde les enfants.', 'Cohésion : la crise du logement oppose propriétaires et locataires.'],
    energie: ['Industrie et compétitivité : une énergie chère ferme des usines.', 'Pouvoir d’achat : chauffage et carburant pèsent sur les ménages.', 'Inflation : un choc énergétique se répercute sur tous les prix.'],
    industrie: ['Emploi dans les régions industrielles, qui votent en conséquence.', 'Innovation : la recherche privée vit dans l’industrie.'],
    pouvoir_achat: ['Consommation : il soutient la croissance.', 'Natalité et confiance en dépendent.'],
    competitivite: ['Exportations : elles tirent la croissance, l’emploi et l’industrie.'],
    exportations: ['Croissance et emploi : chaque contrat à l’étranger fait tourner les usines.', 'Balance commerciale : exporter moins qu’on importe, c’est s’endetter auprès du reste du monde.'],
    automobile: ['Industrie et emploi dans le Nord et l’Est, qui votent en conséquence.', 'Exportations : la voiture reste un gros poste de ventes à l’étranger.', 'Importations : une voiture électrique importée creuse le déficit commercial.'],
    entreprises: ['Innovation et compétitivité : les startups d’aujourd’hui sont les grandes entreprises de demain.', 'Emploi : les jeunes entreprises créent l’essentiel des nouveaux postes.', 'Défaillances : quand les taux montent, les jeunes entreprises tombent les premières.']
  };

  POLICIES.forEach(p => { if (EXTRA_FX[p.id]) Object.assign(p.fx, EXTRA_FX[p.id]); if (EXTRA_FX2[p.id]) Object.assign(p.fx, EXTRA_FX2[p.id]); if (EXTRA_FX3[p.id]) Object.entries(EXTRA_FX3[p.id]).forEach(([k, v]) => { p.fx[k] = (p.fx[k] || 0) + v; }); if (UNITS[p.id]) p.u = UNITS[p.id]; if (CC_RISK[p.id]) p.cc = CC_RISK[p.id]; });

  // Ministères (catégories) et groupes qui ressentent les coupes de la loi de finances
  const BUDGET_GROUPS = {
    services: ['fonctionnaires', 'retraites', 'familles'], social: ['precaires', 'retraites', 'familles'], securite: ['conservateurs', 'retraites'],
    ecologie: ['ecologistes', 'jeunes'], economie: ['entrepreneurs', 'ruraux'], institutions: ['fonctionnaires'], fiscalite: []
  };
  const RATINGS = ['AAA', 'AA', 'A', 'BBB', 'BB', 'B'];

  // ---------------------------------------------------------------------------
  // Services publics : un budget, et un état réel (personnel, équipements) qui s'use ou se reconstruit lentement
  // ---------------------------------------------------------------------------
  const SVC = {
    hopital: { name: 'Hôpital', ind: 'sante', grp: ['retraites', 'familles', 'ruraux'], crash: 'les urgences ferment la nuit dans des dizaines de villes, les soignants démissionnent en masse.' },
    ecoles: { name: 'École', ind: 'education', grp: ['familles', 'classeMoyenne'], crash: 'des classes sans professeur, des remplaçants introuvables, des écoles de village qui ferment.' },
    universites: { name: 'Universités', ind: 'education', grp: ['jeunes'], crash: 'amphis bondés, laboratoires à l’abandon, les meilleurs étudiants partent à l’étranger.' },
    police: { name: 'Police', ind: 'securite', grp: ['retraites', 'conservateurs'], crash: 'des commissariats fermés la nuit, des plaintes qui ne sont plus traitées.' },
    justice: { name: 'Justice', ind: 'securite', grp: ['conservateurs', 'classeMoyenne'], crash: 'des procès renvoyés de plusieurs années, des prévenus relâchés faute de juges.' },
    transports: { name: 'Transports publics', ind: 'infrastructures', grp: ['ruraux', 'jeunes', 'classeMoyenne'], crash: 'trains supprimés, lignes fermées, pannes en série.' },
    fonction_publique: { name: 'Administration', ind: 'confiance', grp: ['ruraux', 'retraites'], crash: 'guichets fermés, préfectures débordées, plus personne au téléphone.' }
  };
  // Investissements : rendements décroissants et capacité d'absorption limitée
  const INVEST = ['recherche', 'infrastructures', 'aides_entreprises', 'tech', 'startups', 'renouvelables', 'apprentissage', 'automobile', 'pharma', 'adaptation', 'logement_social', 'agriculture'];

  // ---------------------------------------------------------------------------
  // Mouvements sociaux : chaque catégorie peut bloquer le pays si on la pousse à bout
  //  tension(s) : 0 = calme, au-delà de 0,5 une grève devient possible ; damage : effets par trimestre de grève
  // ---------------------------------------------------------------------------
  const P0 = id => POLICIES.find(p => p.id === id).start;
  // niveau auquel la profession s'est habituée : il suit lentement le niveau réel
  const REF = (s, id) => (s.polRef && s.polRef[id] !== undefined ? s.polRef[id] : P0(id));
  // baisse des moyens réellement ressentie : budget + relais (numérique, privé), par rapport à ce à quoi on s'est habitué
  const CUT = (s, id) => s.svcFund && s.svcFund[id] !== undefined ? P0(id) * pos0((s.svcFundRef ? s.svcFundRef[id] : 1) - s.svcFund[id]) : pos0(REF(s, id) - s.pol[id]);
  const lv0 = (s, id) => s.levEff ? s.levEff[id] - (LEVERS.find(l => l.id === id) || { start: 0 }).start : 0;
  const pos0 = v => Math.max(0, v);
  const svcGap = (s, id) => pos0(0.98 - ((s.svc || {})[id] ?? 1));
  const moodDrop = (s, g) => pos0((s.mood0 ? s.mood0[g] : 0) - (s.mood ? s.mood[g] : 0) - 0.08);
  const MOVEMENTS = [
    { id: 'soignants', name: 'Soignants', group: 'fonctionnaires', icon: 'hopital', title: 'Grève des soignants',
      text: 'Infirmières et médecins hospitaliers débrayent : urgences en service minimum, opérations reportées. Ils réclament des postes et des moyens.',
      tension: s => 3 * svcGap(s, 'hopital') + 1.5 * CUT(s, 'hopital') + 0.5 * moodDrop(s, 'fonctionnaires'),
      damage: { sante: -0.04, confiance: -0.01 }, annoy: { retraites: -0.03 }, concede: { money: -3, pol: { hopital: 0.1 } } },
    { id: 'enseignants', name: 'Enseignants', group: 'fonctionnaires', icon: 'ecoles', title: 'Grève des enseignants',
      text: 'Écoles et collèges fermés à l’appel des syndicats : postes supprimés, salaires gelés, classes surchargées.',
      tension: s => 3 * svcGap(s, 'ecoles') + 1.5 * CUT(s, 'ecoles') + 0.02 * pos0(-lv0(s, 'salaires_profs')) + 1.2 * moodDrop(s, 'fonctionnaires'),
      damage: { education: -0.02 }, annoy: { familles: -0.05, classeMoyenne: -0.02 }, concede: { money: -2, pol: { ecoles: 0.1 } } },
    { id: 'cheminots', name: 'Cheminots', group: 'ouvriers', icon: 'transports', title: 'Grève des transports',
      text: 'Trains, métros et bus à l’arrêt. Les usagers marchent, les entreprises comptent les pertes.',
      tension: s => 3 * svcGap(s, 'transports') + 1.5 * CUT(s, 'transports') + 0.012 * pos0(-lv0(s, 'etat_rail')) + 0.8 * moodDrop(s, 'ouvriers'),
      damage: { economie: -0.03, tourisme: -0.05, pouvoir_achat: -0.01 }, annoy: { classeMoyenne: -0.04, entrepreneurs: -0.04 }, concede: { money: -2, pol: { transports: 0.1 } } },
    { id: 'agents', name: 'Agents publics', group: 'fonctionnaires', icon: 'fonction_publique', title: 'Fonction publique en grève',
      text: 'Préfectures, impôts, mairies : les agents publics protestent contre les suppressions de postes et le recours au privé.',
      tension: s => 3 * svcGap(s, 'fonction_publique') + 2 * CUT(s, 'fonction_publique') + 0.004 * pos0(lv0(s, 'externalisation')) + 1.2 * moodDrop(s, 'fonctionnaires'),
      damage: { confiance: -0.02, economie: -0.01 }, annoy: { ruraux: -0.02, retraites: -0.02 }, concede: { money: -3, pol: { fonction_publique: 0.1 } } },
    { id: 'agriculteurs', name: 'Agriculteurs', group: 'ruraux', icon: 'agriculture', title: 'Colère agricole',
      text: 'Tracteurs sur les autoroutes, préfectures couvertes de fumier : les agriculteurs dénoncent normes, revenus et concurrence étrangère.',
      tension: s => 4 * pos0((s.indStart ? s.indStart.agriculture : 0.48) - s.ind.agriculture) + 0.005 * pos0(lv0(s, 'pesticides')) + (s.lev && s.lev.accords === 1 ? 0.35 : 0) + 1.5 * pos0(s.pol.normes_env - P0('normes_env')) + 1.2 * moodDrop(s, 'ruraux') + 0.8 * ((s.eg && s.eg.last && s.eg.last.until > s.turn) ? s.eg.last.risk.agri : 0),
      damage: { economie: -0.01, securite: -0.015, confiance: -0.01 }, annoy: { entrepreneurs: -0.02 }, concede: { money: -3, pol: { agriculture: 0.1 } } },
    { id: 'carburant', name: 'Automobilistes', group: 'ruraux', icon: 'taxe_carbone', title: 'Révolte contre le prix du carburant',
      text: 'Ronds-points occupés chaque samedi, manifestations qui dégénèrent : la France des voitures se soulève contre la vie chère.',
      tension: s => 2.5 * pos0(s.pol.taxe_carbone - P0('taxe_carbone')) * (1 - 0.008 * ((s.lev && s.lev.cheque) || 0)) + 4 * pos0((s.indStart ? s.indStart.pouvoir_achat : 0.45) - s.ind.pouvoir_achat) + 1.2 * moodDrop(s, 'ruraux') + 0.8 * moodDrop(s, 'precaires'),
      damage: { economie: -0.025, securite: -0.02, confiance: -0.03 }, annoy: { classeMoyenne: -0.02, entrepreneurs: -0.03 }, concede: { money: -4, pol: { taxe_carbone: -0.1 } } },
    { id: 'syndicats', name: 'Syndicats', group: 'ouvriers', icon: 'droit_travail', title: 'Grève générale',
      text: 'Les syndicats unis appellent à la grève reconductible : raffineries, ports et usines à l’arrêt.',
      tension: s => 0.18 * pos0(lv0(s, 'age')) + 0.15 * pos0(lv0(s, 'duree')) + 0.4 * pos0(lv0(s, 'indemnites')) + 1.5 * pos0(REF(s, 'droit_travail') - s.pol.droit_travail) + 1.5 * pos0(REF(s, 'chomage') - s.pol.chomage) + 1.2 * moodDrop(s, 'ouvriers'),
      damage: { economie: -0.05, industrie: -0.03, exportations: -0.02, energie: -0.02 }, annoy: { entrepreneurs: -0.06, classeMoyenne: -0.03 }, concede: { money: -5, pol: { salaire_minimum: 0.1 } } }
  ];
  // chaque accord est un réglage de la filière qu'il ouvre : il passe au Parlement comme une loi, et ses effets montent en un an
  const POWER_NAMES = { union: 'l’Union', atlantique: 'les États-Unis', orient: 'la Chine', sud: 'les pays émergents' };
  TRADE_DEALS.forEach(d => LEVERS.push({ id: 'deal_' + d.id, host: d.host, deal: d.id, name: `Accord avec ${POWER_NAMES[d.power]} : ${d.short}`, toggle: true, min: 0, max: 1, step: 1, start: 0, span: 1, pc: 8, lag: 0.25, axis: { econ: 0.4 },
    desc: `Vous cédez : ${d.give.label.charAt(0).toLowerCase() + d.give.label.slice(1)}. Vous obtenez : ${d.get.label.charAt(0).toLowerCase() + d.get.label.slice(1)}. Un accord en vigueur apaise aussi les tensions commerciales avec ce partenaire.`,
    fx: d.ind, grp: d.grp, rel: d.rel }));
  MOVEMENTS.forEach(m => DILEMMAS.push({ id: 'mvt_' + m.id, forced: true, title: m.title, text: m.text, movement: m.id,
    options: [
      { label: 'Céder', hint: `${m.concede.money} Md€ et une concession durable`, fx: { money: m.concede.money, pol: m.concede.pol, grp: { [m.group]: 0.12 }, strike: 'end' } },
      { label: 'Négocier', hint: '−4 capital, la moitié du coût', fx: { capital: -4, money: m.concede.money / 2, grp: { [m.group]: 0.04 }, strike: 'end' } },
      { label: 'Tenir bon', hint: 'Le mouvement continue, il peut s’essouffler… ou s’étendre', fx: { grp: { [m.group]: -0.08, conservateurs: 0.04 }, strike: 'hold' } }
    ] }));


  // ---------------------------------------------------------------------------
  // Pays voisins simulés : leur économie, leur gouvernement, leurs élections, et les flux qui nous relient
  //  trade : poids dans nos exportations ; elec : besoin (−) ou surplus (+) d'électricité ; migr : sévérité migratoire ; tax : impôt sur les sociétés
  // ---------------------------------------------------------------------------
  const NEIGHBORS = [
    { id: 'rhenanie', name: 'Rhénanie', union: true, trade: 0.18, eco: 0.55, elec: -0.10, migr: 0.5, tax: 0.30, euw: 0.28, ideo: { econ: 0.3, social: 0, eco: 0.3 },
      desc: 'Puissance industrielle voisine, première cliente de nos usines, attachée à la rigueur budgétaire. Sans nucléaire, elle importe de l’électricité.' },
    { id: 'iberie', name: 'Ibérie', union: true, trade: 0.08, eco: 0.48, elec: 0.03, migr: 0.4, tax: 0.25, euw: 0.13, ideo: { econ: -0.2, social: -0.2, eco: 0.4 },
      desc: 'Voisin du Sud : tourisme, agriculture et solaire en plein essor. Une porte d’entrée des migrations africaines.' },
    { id: 'transalpie', name: 'Transalpie', union: true, trade: 0.09, eco: 0.44, elec: -0.05, migr: 0.6, tax: 0.27, euw: 0.17, ideo: { econ: 0.1, social: 0.4, eco: 0 },
      desc: 'Voisin très endetté, aux gouvernements instables. Ses crises de dette secouent toute l’Union.' },
    { id: 'albion', name: 'Albion', union: false, trade: 0.07, eco: 0.50, elec: -0.03, migr: 0.7, tax: 0.25, euw: 0, ideo: { econ: 0.6, social: 0.2, eco: 0 },
      desc: 'Île voisine sortie de l’Union : grande place financière, migrants bloqués à la frontière, accords commerciaux à renégocier.' }
  ];
  // Puissances économiques mondiales (PIB en Md€ au début du mandat, croissance tendancielle)
  // Puissances économiques mondiales : rempli au lancement avec les données réelles (REAL_WORLD) et les voisins du pays gouverné
  const WORLD = [];
  const EU_OTHERS = { name: 'Autres membres', euw: 0.20, ideo: { econ: 0.1, social: 0.1, eco: 0.3 } };
  // ---------------------------------------------------------------------------
  // Institutions de l'Union : blocs d'États au Conseil, poids des grands pays, groupes du Parlement européen
  //  states : nombre d'États (majorité qualifiée : 15 États sur 27 et 65 % de la population) ; pop en millions ;
  //  ez : part du PIB de la zone euro ; cares : sujets qui comptent pour eux ; frugal : sensibilité aux déficits des autres
  // ---------------------------------------------------------------------------
  const EU_BLOCS = [
    { id: 'frugaux', name: 'Pays frugaux', detail: 'Pays-Bas, Autriche, Suède, Danemark, Finlande, Irlande, Luxembourg', states: 7, pop: 55, ideo: { econ: 0.45, social: -0.2, eco: 0.55 }, frugal: 1, cares: 'la discipline budgétaire et le climat' },
    { id: 'est', name: 'Europe centrale et orientale', detail: 'Pologne, Tchéquie, Roumanie, Hongrie, Slovaquie, Bulgarie, pays baltes', states: 9, pop: 94, ideo: { econ: 0.15, social: 0.55, eco: -0.35 }, frugal: 0.3, cares: 'la défense face à la Russie et les fonds de cohésion' },
    { id: 'sud', name: 'Benelux et Méditerranée', detail: 'Belgique, Portugal, Grèce, Croatie, Slovénie, Chypre, Malte', states: 7, pop: 40, ideo: { econ: -0.25, social: -0.1, eco: 0.3 }, frugal: 0, cares: 'la solidarité budgétaire et les migrations' }
  ];
  // grands pays : population (millions), part du PIB de la zone euro, députés européens, fonds reçus et contribution (Md€ par an)
  const EU_BIG = {
    france: { pop: 68.5, ez: 0.20, mep: 81, pac: 9, coh: 6, contrib: 24, frugal: 0 },
    allemagne: { pop: 84, ez: 0.29, mep: 96, pac: 6, coh: 5, contrib: 33, frugal: 1 },
    italie: { pop: 59, ez: 0.15, mep: 76, pac: 6, coh: 8, contrib: 18, frugal: 0 },
    espagne: { pop: 48.5, ez: 0.11, mep: 61, pac: 6, coh: 8, contrib: 13, frugal: 0 }
  };
  // grands rendez-vous propres à chaque pays (trimestre du jeu, 0 = T1 2027)
  const BIG_EVENTS = {
    france: [{ id: 'jo', turn: 12, name: 'Jeux olympiques d’hiver dans les Alpes', short: 'JO d’hiver', kind: 'sport', desc: 'Les Jeux d’hiver de 2030 dans les Alpes françaises et à Nice.' }],
    allemagne: [{ id: 'g7', turn: 9, name: 'Sommet du G7 sous présidence allemande', short: 'G7', kind: 'g7', desc: 'L’Allemagne préside le G7 en 2029 et accueille ses dirigeants.' }],
    italie: [{ id: 'g7', turn: 17, name: 'Sommet du G7 sous présidence italienne', short: 'G7', kind: 'g7', desc: 'L’Italie préside le G7 en 2031 et accueille ses dirigeants.' }],
    espagne: [{ id: 'mondial', turn: 14, name: 'Coupe du monde de football 2030', short: 'Mondial', kind: 'sport', desc: 'L’Espagne co-organise la Coupe du monde 2030 avec le Portugal et le Maroc.' }]
  };
  // Parlement européen : 720 sièges, composition de départ
  const EP_GROUPS = [
    { id: 'gue', name: 'La Gauche', short: 'Gauche', seats: 46, color: '#b3261e', ideo: { econ: -0.8, social: -0.4, eco: 0.5 } },
    { id: 'verts', name: 'Verts', short: 'Verts', seats: 53, color: '#3a8a3f', ideo: { econ: -0.4, social: -0.6, eco: 0.95 } },
    { id: 'sd', name: 'Socialistes et démocrates', short: 'S&D', seats: 136, color: '#d9534f', ideo: { econ: -0.45, social: -0.3, eco: 0.4 } },
    { id: 'renew', name: 'Libéraux et centristes', short: 'Renew', seats: 77, color: '#e3a21a', ideo: { econ: 0.3, social: -0.4, eco: 0.3 } },
    { id: 'ppe', name: 'Parti populaire européen', short: 'PPE', seats: 188, color: '#3b6fb6', ideo: { econ: 0.35, social: 0.2, eco: 0.1 } },
    { id: 'cre', name: 'Conservateurs et réformistes', short: 'CRE', seats: 78, color: '#2a4a7f', ideo: { econ: 0.45, social: 0.6, eco: -0.3 } },
    { id: 'pfe', name: 'Patriotes et souverainistes', short: 'Patriotes', seats: 109, color: '#4b3a6b', ideo: { econ: 0.1, social: 0.85, eco: -0.5 } },
    { id: 'ni', name: 'Non-inscrits', short: 'NI', seats: 33, color: '#8a8a8a', ideo: { econ: 0, social: 0.4, eco: -0.2 } }
  ];
  // ---------------------------------------------------------------------------
  // Conseil de l'Union : chaque année, une proposition est mise aux voix ; adoptée, elle s'impose à tous
  //  axis : orientation de la proposition (les gouvernements proches votent pour) ; fx/grp : effets permanents si adoptée
  // ---------------------------------------------------------------------------
  const EU_PROPOSALS = [
    { id: 'taxe_frontiere', name: 'Taxe carbone aux frontières de l’Union', axis: { eco: 0.8, econ: -0.2 },
      desc: 'Les importations polluantes paient le prix du carbone : l’industrie de l’Union est protégée, les pays exportateurs protestent.',
      fx: { industrie: 0.03, environnement: 0.02, exportations: -0.02 }, rel: { orient: -0.05, sud: -0.04 }, grp: { ouvriers: 0.03, ecologistes: 0.04 } },
    { id: 'regles_dette', name: 'Assouplir les règles de déficit', axis: { econ: -0.7 },
      desc: 'Plus de latitude pour investir et dépenser, au risque d’inquiéter les marchés et les pays du Nord.',
      fx: {}, rate: 0.002, ratingEase: true, grp: { fonctionnaires: 0.03, entrepreneurs: -0.02 } },
    { id: 'defense_commune', name: 'Fonds européen de défense', axis: { social: 0.3, econ: 0.1 },
      desc: 'Acheter des armes européennes ensemble : de grosses commandes pour l’aéronautique, une contribution au budget commun.',
      fx: { aeronautique: 0.04, securite: 0.02 }, money: -2, rel: { atlantique: -0.03 }, grp: { conservateurs: 0.03, progressistes: -0.02 } },
    { id: 'repartition_asile', name: 'Répartition obligatoire des demandeurs d’asile', axis: { social: -0.7 },
      desc: 'Chaque pays accueille sa part des réfugiés : les pays d’arrivée sont soulagés, les autres doivent ouvrir des places.',
      fx: { cohesion: -0.01 }, migrFactor: 0.08, grp: { conservateurs: -0.05, progressistes: 0.04 } },
    { id: 'budget_ue', name: 'Augmenter le budget de l’Union', axis: { econ: -0.4, eco: 0.2 },
      desc: 'Plus de fonds régionaux et agricoles, financés par une contribution nationale plus lourde.',
      fx: { infrastructures: 0.02, agriculture: 0.02 }, money: -4, grp: { ruraux: 0.03, entrepreneurs: -0.01 } },
    { id: 'emprunt_commun', name: 'Grand emprunt commun pour la transition', axis: { econ: -0.5, eco: 0.6 },
      desc: 'L’Union emprunte ensemble et redistribue pour les énergies propres : des subventions pour vous, une dette commune qui fâche les pays frugaux.',
      fx: { energie: 0.02, climat: 0.02 }, money: 6, rate: -0.002, grp: { ecologistes: 0.04, conservateurs: -0.02 } },
    { id: 'pac_reforme', name: 'Réduire les aides agricoles de l’Union', axis: { econ: 0.5, eco: 0.2 },
      desc: 'Moins de subventions aux grandes exploitations pour financer la recherche et le numérique.',
      fx: { agriculture: -0.04, innovation: 0.02 }, money: 1, grp: { ruraux: -0.07, entrepreneurs: 0.02 } },
    { id: 'smic_europeen', name: 'Salaire minimum européen', axis: { econ: -0.6 },
      desc: 'Un plancher salarial dans toute l’Union : fin d’une partie du dumping social, des coûts en hausse chez les voisins à bas salaires.',
      fx: { competitivite: 0.02, industrie: 0.01 }, grp: { ouvriers: 0.04, entrepreneurs: -0.02 } },
    { id: 'thermique_2035', name: 'Repousser la fin des voitures thermiques prévue en 2035', axis: { eco: -0.6, econ: 0.3 },
      desc: 'Les constructeurs réclament du temps face à la concurrence chinoise ; les écologistes crient à la trahison du climat.',
      fx: { automobile: 0.03, environnement: -0.02, climat: -0.01 }, grp: { ouvriers: 0.02, ecologistes: -0.05 } },
    { id: 'pacte_migration', name: 'Pacte sur la migration : tri aux frontières extérieures', axis: { social: 0.6 },
      desc: 'Des centres d’examen rapide aux frontières de l’Union et des retours accélérés vers les pays d’origine.',
      fx: { cohesion: 0.01, libertes: -0.01 }, grp: { conservateurs: 0.04, progressistes: -0.04 } },
    { id: 'rearm', name: 'Plan de réarmement européen financé par des prêts communs', axis: { social: 0.3, econ: -0.2 },
      desc: 'Des centaines de milliards prêtés aux États pour réarmer face à la Russie, de préférence auprès d’industriels européens.',
      fx: { aeronautique: 0.04, securite: 0.02 }, money: 2, rel: { atlantique: 0.04 }, grp: { conservateurs: 0.03, ecologistes: -0.02 } },
    { id: 'marches_capitaux', name: 'Union des marchés de capitaux', axis: { econ: 0.6 },
      desc: 'Un seul marché financier européen pour que l’épargne finance les entreprises de l’Union plutôt que celles des États-Unis.',
      fx: { finance: 0.03, entreprises: 0.02 }, grp: { entrepreneurs: 0.03 } },
    { id: 'ai_act', name: 'Assouplir le règlement européen sur l’intelligence artificielle', axis: { econ: 0.5, social: 0.1 },
      desc: 'Moins d’obligations pour les modèles d’IA afin de rattraper les Américains, au prix de garde-fous allégés.',
      fx: { tech: 0.03, libertes: -0.01 }, grp: { entrepreneurs: 0.02, progressistes: -0.02 } },
    { id: 'achats_energie', name: 'Achats communs de gaz et prix de l’électricité plafonnés', axis: { econ: -0.4 },
      desc: 'L’Union négocie le gaz pour tous et découple le prix de l’électricité de celui du gaz.',
      fx: { energie: 0.03, pouvoir_achat: 0.01 }, grp: { classeMoyenne: 0.02, entrepreneurs: -0.01 } },
    { id: 'elargissement', name: 'Ouvrir l’adhésion de l’Ukraine et de la Moldavie', axis: { social: -0.3, econ: 0.1 },
      desc: 'Un signal historique face à la Russie, mais des agriculteurs ukrainiens très compétitifs et un budget à partager.',
      fx: { agriculture: -0.03, exportations: 0.01 }, money: -2, rel: { union: 0.04 }, grp: { ruraux: -0.04, progressistes: 0.03 } },
    { id: 'euro_numerique', name: 'Lancer l’euro numérique', axis: { econ: -0.2 },
      desc: 'Une monnaie numérique publique pour ne plus dépendre des cartes de paiement américaines.',
      fx: { finance: 0.01, tech: 0.01 }, rel: { atlantique: -0.02 }, grp: { progressistes: 0.01 } },
    { id: 'ttf', name: 'Taxe européenne sur les transactions financières', axis: { econ: -0.7 },
      desc: 'Une petite taxe sur chaque transaction boursière, pour financer le budget de l’Union.',
      fx: { finance: -0.02 }, money: 3, grp: { progressistes: 0.03, entrepreneurs: -0.03 } },
    { id: 'mercosur', name: 'Ratifier l’accord commercial avec le Mercosur', axis: { econ: 0.6, eco: -0.3 },
      desc: 'Voitures et machines européennes contre bœuf et soja sud-américains : l’industrie applaudit, les éleveurs bloquent les routes.',
      fx: { exportations: 0.03, agriculture: -0.04, automobile: 0.02 }, rel: { sud: 0.06 }, grp: { ruraux: -0.07, entrepreneurs: 0.03 } },
    { id: 'omnibus', name: 'Alléger les normes vertes imposées aux entreprises', axis: { econ: 0.5, eco: -0.5 },
      desc: 'Moins de rapports de durabilité et de devoir de vigilance : les PME respirent, les ONG dénoncent un recul.',
      fx: { competitivite: 0.02, environnement: -0.02 }, grp: { entrepreneurs: 0.03, ecologistes: -0.04 } },
    { id: 'unanimite', name: 'Fin de l’unanimité en politique étrangère', axis: { social: -0.4 },
      desc: 'Plus aucun pays ne pourrait bloquer seul les sanctions ou l’aide militaire : l’Union gagne en poids, les États en perdent.',
      rel: { union: 0.06, orient: -0.02 }, grp: { conservateurs: -0.03, progressistes: 0.02 } },
    { id: 'eau', name: 'Plan européen de résilience de l’eau', axis: { eco: 0.6 },
      desc: 'Réserves, réutilisation des eaux usées et sobriété : des fonds européens, une contribution nationale.',
      fx: { climat: 0.02, agriculture: 0.01 }, money: -1, grp: { ecologistes: 0.03, ruraux: 0.01 } },
    { id: 'surtaxe_ve', name: 'Surtaxe européenne sur les voitures électriques chinoises', axis: { econ: -0.3, eco: -0.1 }, desc: 'Jusqu’à 35 % de droits sur les voitures électriques fabriquées en Chine : les constructeurs européens respirent, les prix montent, Pékin menace de riposter.', fx: { automobile: 0.03, pouvoir_achat: -0.005 }, rel: { orient: -0.06 }, grp: { ouvriers: 0.03, classeMoyenne: -0.01 } },
    { id: 'plan_industriel', name: 'Plan industriel européen', axis: { econ: -0.4 }, desc: 'Subventions européennes aux batteries, aux puces et à l’hydrogène pour répondre aux crédits d’impôt américains.', fx: { industrie: 0.02, innovation: 0.01 }, money: -2, grp: { ouvriers: 0.02, entrepreneurs: 0.01 } },
    { id: 'puces', name: 'Deuxième plan européen pour les semi-conducteurs', axis: { econ: -0.2 },
      desc: 'Des subventions communes pour bâtir des usines de puces en Europe et réduire la dépendance à l’Asie.',
      fx: { tech: 0.02, industrie: 0.02 }, money: 2, grp: { ouvriers: 0.01 } },
    { id: 'taxe_numerique', name: 'Taxe européenne sur les géants du numérique', axis: { econ: -0.5 },
      desc: 'Une taxe commune plutôt que des taxes nationales : plus de poids face aux plateformes, une États-Unis furieuse.',
      fx: {}, money: 3, rel: { atlantique: -0.06 }, grp: { progressistes: 0.03 } }
  ];
  // ---------------------------------------------------------------------------
  // Grands projets : chantiers pluriannuels, avec retards, dépassements, recours… et un héritage durable
  //  cost : Md€ (au PIB de départ) ; q : trimestres prévus ; fx : effets permanents à la livraison ; reg : régions gagnantes
  //  risk : sensibilité aux recours et aux retards
  // ---------------------------------------------------------------------------
  const GRAND_PROJECTS = [
    { id: 'tgv', host: 'transports', variants: ['Ligne nouvelle à grande vitesse', 'Modernisation des lignes existantes'], name: 'Ligne à grande vitesse Sud-Ouest', icon: 'transports', cost: 14, q: 20, pc: 6, risk: 0.5, reg: { sud: 0.03, ouest: 0.02 },
      desc: 'Mettre les grandes villes du Sud-Ouest à trois heures de la capitale.', fx: { infrastructures: 0.04, tourisme: 0.02, environnement: 0.01 } },
    { id: 'reacteurs', host: 'nucleaire', variants: ['Réacteurs de grande puissance', 'Petits réacteurs modulaires'], name: 'Deux nouveaux réacteurs nucléaires', icon: 'nucleaire', cost: 26, q: 32, pc: 8, risk: 0.8, reg: { est: 0.02 },
      desc: 'De l’électricité décarbonée pour soixante ans… après un chantier réputé pour ses retards.', fx: { energie: 0.06, environnement: 0.02, industrie: 0.02 } },
    { id: 'canal', host: 'infrastructures', variants: ['Canal à grand gabarit', 'Mise au gabarit partielle'], name: 'Canal à grand gabarit du Nord', icon: 'exportations', cost: 6, q: 16, pc: 4, risk: 0.4, reg: { nord: 0.04 },
      desc: 'Relier les ports du Nord aux grands fleuves européens : des péniches à la place des camions.', fx: { exportations: 0.02, infrastructures: 0.02, industrie: 0.01 } },
    { id: 'metro', host: 'transports', variants: ['Quatre lignes nouvelles', 'Deux lignes prioritaires'], name: 'Métro automatique de la capitale', icon: 'infrastructures', cost: 30, q: 24, pc: 7, risk: 0.5, reg: { capitale: 0.05 },
      desc: 'Deux cents kilomètres de lignes nouvelles autour de la capitale.', fx: { infrastructures: 0.03, logement: 0.02, environnement: 0.02, emploi: 0.01 } },
    { id: 'campus', host: 'universites', variants: ['Campus unique d’excellence', 'Réseau de pôles régionaux'], name: 'Campus d’excellence et cité de l’IA', icon: 'tech', cost: 5, q: 12, pc: 4, risk: 0.2, reg: { capitale: 0.01, sud: 0.01 },
      desc: 'Laboratoires, écoles et startups réunis sur un même site.', fx: { innovation: 0.03, tech: 0.03, entreprises: 0.02 } },
    { id: 'renovation', host: 'logement_social', variants: ['Rénovation globale des logements', 'Gestes simples : combles et chaudières'], name: 'Rénovation thermique de 5 millions de logements', icon: 'logement_social', cost: 20, q: 20, pc: 6, risk: 0.3, reg: {},
      desc: 'Isoler les passoires thermiques : factures en baisse, emplois dans le bâtiment, émissions en recul.', fx: { environnement: 0.03, pouvoir_achat: 0.02, energie: 0.02, logement: 0.01 } },
    { id: 'stockage', host: 'renouvelables', variants: ['Stations de pompage et batteries', 'Filière hydrogène'], name: 'Stockage d’énergie et réseaux intelligents', icon: 'renouvelables', cost: 8, q: 12, pc: 4, risk: 0.3, reg: {},
      desc: 'Batteries géantes, stations de pompage et compteurs intelligents pour absorber les renouvelables.', fx: { energie: 0.03, climat: 0.01 } },
    { id: 'hopitaux', host: 'hopital', variants: ['Cent hôpitaux neufs', 'Rénovation et centres de santé'], name: 'Cent hôpitaux de proximité', icon: 'hopital', cost: 10, q: 16, pc: 5, risk: 0.3, reg: { vallee: 0.02, montagnes: 0.03 },
      desc: 'Des hôpitaux neufs dans les villes moyennes et les campagnes.', fx: { sante: 0.03, cohesion: 0.01 } },
    { id: 'port', host: 'infrastructures', variants: ['Terminal géant', 'Extension du port existant'], name: 'Grand port à conteneurs', icon: 'exportations', cost: 7, q: 16, pc: 4, risk: 0.5, reg: { littoral: 0.03 },
      desc: 'Un terminal géant pour reprendre du trafic aux ports voisins.', fx: { exportations: 0.03, industrie: 0.01, environnement: -0.01 } }
  ];

  // Regroupement des indicateurs sur le plateau, par grande thématique
  const IND_GROUPS = [
    { name: 'Économie', ids: ['economie', 'emploi', 'pouvoir_achat', 'competitivite', 'exportations', 'entreprises', 'finance'] },
    { name: 'Énergie et environnement', ids: ['energie', 'environnement', 'climat'] },
    { name: 'Industrie et secteurs', ids: ['industrie', 'innovation', 'tech', 'automobile', 'aeronautique', 'medicaments', 'agriculture', 'tourisme'] },
    { name: 'Services publics', ids: ['sante', 'education', 'infrastructures', 'natalite'] },
    { name: 'Société', ids: ['logement', 'securite', 'cohesion', 'egalite', 'mobilite', 'confiance', 'libertes'] }
  ];
  // propositions de loi : des textes ponctuels, votés en une séance, qui changent durablement le pays
  const NAT_LAWS = [
    { id: 'moralisation', name: 'Loi de moralisation de la vie publique', icon: 'anticorruption', axis: { social: -0.15 }, pc: 6, money: 0, fx: { confiance: 0.03, libertes: 0.005 }, grp: { progressistes: 0.03, classeMoyenne: 0.02 }, desc: 'Interdiction des emplois familiaux, contrôle des frais des élus, peines d’inéligibilité. Populaire, mais les élus traînent des pieds.' },
    { id: 'prog_militaire', name: 'Loi de programmation militaire', icon: 'defense', axis: { social: 0.5, econ: 0.15 }, pc: 7, money: -8, fx: { securite: 0.02, industrie: 0.01, aeronautique: 0.02 }, grp: { conservateurs: 0.04, progressistes: -0.02 }, desc: 'Sept ans de crédits garantis pour les armées : munitions, drones, frégates. L’industrie de défense embauche.' },
    { id: 'urgence_logement', name: 'Loi d’urgence pour le logement', icon: 'logement', axis: { econ: -0.4 }, pc: 7, money: -6, fx: { logement: 0.04, cohesion: 0.01 }, grp: { jeunes: 0.04, precaires: 0.03, familles: 0.02 }, desc: 'Réquisition des bureaux vides, permis accélérés, prêts bonifiés pour les primo-accédants.' },
    { id: 'simplification', name: 'Loi de simplification administrative', icon: 'refonte', axis: { econ: 0.5, eco: -0.2 }, pc: 6, money: 2, fx: { competitivite: 0.02, entreprises: 0.03, environnement: -0.01 }, grp: { entrepreneurs: 0.05, fonctionnaires: -0.02, ecologistes: -0.02 }, desc: 'Moins de formulaires, des délais d’autorisation divisés par deux, des normes allégées. Les associations environnementales crient au recul.' },
    { id: 'fin_de_vie', name: 'Loi sur la fin de vie', icon: 'libertes', axis: { social: -0.8 }, pc: 6, money: 0, fx: { libertes: 0.03 }, grp: { progressistes: 0.05, conservateurs: -0.05 }, desc: 'Une aide à mourir encadrée pour les malades incurables. Une réforme de société qui divise profondément.' },
    { id: 'climat_resilience', name: 'Loi climat et résilience', icon: 'climat', axis: { eco: 0.8 }, pc: 7, money: -3, fx: { environnement: 0.03, climat: 0.02, agriculture: -0.01, automobile: -0.01 }, grp: { ecologistes: 0.05, ruraux: -0.03 }, desc: 'Zéro artificialisation des sols, fin des passoires thermiques à la location, publicité des énergies fossiles interdite.' },
    { id: 'fraude', name: 'Loi contre la fraude fiscale et sociale', icon: 'fraude', axis: { social: 0.15, econ: -0.1 }, pc: 5, money: 6, fx: { confiance: 0.01, egalite: 0.005 }, grp: { classeMoyenne: 0.03, precaires: -0.02 }, desc: 'Croisement des fichiers, contrôles renforcés, sanctions alourdies pour les montages offshore et les fraudes aux prestations.' },
    { id: 'partage_valeur', name: 'Loi sur le partage de la valeur', icon: 'participation', axis: { econ: -0.5 }, pc: 6, money: 0, fx: { pouvoir_achat: 0.02, egalite: 0.01, competitivite: -0.01 }, grp: { ouvriers: 0.04, entrepreneurs: -0.03 }, desc: 'Intéressement obligatoire dès dix salariés, une part des superprofits reversée aux salariés.' },
    { id: 'souverainete', name: 'Loi de souveraineté industrielle', icon: 'industrie', axis: { econ: -0.2, social: 0.3 }, pc: 7, money: -5, fx: { industrie: 0.03, medicaments: 0.02, emploi: 0.01 }, grp: { ouvriers: 0.03, ruraux: 0.01, entrepreneurs: 0.01 }, desc: 'Relocaliser médicaments et composants critiques : prêts publics, commandes garanties, contrôle des rachats étrangers.' },
    { id: 'deserts_medicaux', name: 'Loi contre les déserts médicaux', icon: 'hopital', axis: { econ: -0.3 }, pc: 6, money: -2, fx: { sante: 0.03 }, grp: { ruraux: 0.05, retraites: 0.02 }, desc: 'Les jeunes médecins doivent exercer deux ans là où il en manque. Les syndicats de médecins protestent.' },
    { id: 'securite_quotidien', name: 'Loi pour la sécurité du quotidien', icon: 'police', axis: { social: 0.7 }, pc: 6, money: -3, fx: { securite: 0.03, libertes: -0.02 }, grp: { conservateurs: 0.04, retraites: 0.03, progressistes: -0.03 }, desc: 'Amendes forfaitaires, polices municipales armées, vidéoprotection étendue.' },
    { id: 'ethique_numerique', name: 'Loi sur l’éthique du numérique', icon: 'numerique', axis: { social: -0.2, econ: -0.2 }, pc: 5, money: 1, fx: { libertes: 0.02, tech: -0.005, confiance: 0.01 }, grp: { jeunes: 0.03, familles: 0.02 }, desc: 'Majorité numérique à quinze ans, transparence des algorithmes, amendes pour les plateformes qui laissent prospérer la haine en ligne.' }
  ];
  const DATA = { NAT_LAWS, REG_KEYS, REAL_NB, REAL_WORLD, ACTORS, DESSEINS, FIRMS, FIRM_NAMES, FOREIGN_NAMES, ISSUES, ISSUE_EVENTS, ISSUE_MEDIA, RETALIATION, TRADE_DEALS, SECTORS, REGION_ECO, WORLD, NEIGHBORS, EU_OTHERS, EU_BLOCS, EU_BIG, EP_GROUPS, BIG_EVENTS, EU_PROPOSALS, GRAND_PROJECTS, SVC, INVEST, MOVEMENTS, IND_GROUPS, LEVERS, SYNERGIES, EXTRA_FX3, UNITS, CRISIS_MEASURES, REG_IND, MECHANISMS, BUDGET_GROUPS, RATINGS, ORIGINS, CHANNELS, COUNTRIES, MAP_ROWS, REGIONS, MEDIA, POLLSTERS, POWERS, DEBATE, INTL_DILEMMAS, ACHIEVEMENTS, MINISTRIES, FIRST_NAMES, LAST_NAMES, INDICATORS, LINKS, CATEGORIES, POLICIES, GROUPS, PARTIES, PROMISES, SITUATIONS, DILEMMAS };
  if (typeof module !== 'undefined' && module.exports) module.exports = DATA;
  else root.MANDAT_DATA = DATA;
})(typeof window !== 'undefined' ? window : globalThis);
