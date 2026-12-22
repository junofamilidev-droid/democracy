# Mandat

Simulation politique au tour par tour, en français, jouable dans le navigateur.
Vous dirigez le gouvernement d’une république fictive : ajustez 33 politiques publiques,
faites voter vos lois, tenez le budget et vos promesses, puis gagnez l’élection tous les 16 trimestres.

## Jouer

Ouvrez `index.html` dans un navigateur. Aucune installation ni serveur requis.
La partie est sauvegardée automatiquement dans le navigateur.

## Interface

**Soirées électorales animées** : législatives, européennes et régionales. Les partis arrivent un à un, l’hémicycle
se remplit, chaque barre montre le score d’avant en pointillés et le nouveau qui se remplit, avec l’écart ; les
régions qui basculent sont signalées. Un guide de démarrage en quatre points s’affiche au début de la première
partie.


L’écran principal est un **plateau** : chaque ministère est un îlot coloré rempli de jetons ronds
(les politiques, avec un anneau qui montre leur niveau), le pays est une rangée de cadrans, et l’opinion
reste visible dans une colonne à gauche. Survoler un élément allume en vert ou en rouge tout ce qu’il
influence ; cliquer ouvre une fiche pour agir.

Trois onglets principaux : le **Plateau**, les **Entreprises** et le **Pays**. Les autres (ligne politique,
statistiques, opinion, budget, parlement, gouvernement, Europe et monde) restent en retrait dans la barre.

L’onglet **Pays** ouvre sur un **atlas plein écran** : le contour réel du pays, ses régions en aplats, reliefs,
fleuves, grandes villes et pays voisins. On zoome à la molette, on se déplace en glissant ; les villes moyennes
apparaissent en zoomant. Les sondages restent dans un petit encart repliable.
- **Cinq couches, cinq questions** : « Qui vote pour vous ? » (vote, pouvoir local, chômage, logement, médecins,
  migrations), « Où ça bouchonne ? », « Où sont les emplois ? », « D’où vient l’électricité ? », « Où frappe le
  climat ? ». Chacune affiche ses trois chiffres clés et sa légende.
- **Tout est cliquable** : une ville, une région (vote, président, budget, attentes), un grand projet (les
  décisions du dossier), un chantier, une centrale, une zone à risque, une entreprise. Une info-bulle explique
  chaque élément au survol.
- **Construire** : ligne à grande vitesse ou autoroute entre deux villes, hôpital, université, extension portuaire,
  parc éolien ou solaire, protection climatique. On clique sur la ou les villes ; le jeu chiffre le coût, la durée,
  la position des régions traversées et les attentes satisfaites. Cinq chantiers au plus à la fois.
- **La géographie électorale** : un chantier inauguré laisse un souvenir dans les urnes de la région, qui s’efface
  lentement. Chaque région exprime deux attentes concrètes (un hôpital, une ligne, une usine, une protection) ;
  satisfaites, elles rapportent du capital et l’estime de son président ; ignorées plus de deux ans, la colère
  monte.
- **Une économie de réseau** : une ligne nouvelle fait baisser le chômage du bassin le plus fragile ; les habitants
  migrent réellement entre régions, ce qui déplace les prix du logement et la saturation des transports.
- **Les investisseurs** comparent votre site à une région étrangère concurrente (Catalogne, Lombardie…) ; universités,
  ports et lignes nouvelles rendent vos villes plus attractives.
- **Le climat frappe des lieux précis** : crues de la Seine ou du Rhône, méga-feux des Landes, DANA de Valence,
  sécheresse andalouse… Une protection construite divise les dégâts par deux.
- **« Que construire ? »** : un conseiller classe les chantiers possibles par efficacité. Pour chacun : les voix
  gagnées à l’inauguration (mesurées sur le vrai sondage, au niveau national et dans chaque région), les attentes
  satisfaites, les effets économiques, le coût total et annuel (en points de déficit) et la date d’inauguration,
  avant ou après l’élection. Les mêmes données s’affichent avant de lancer n’importe quel chantier.
- **De l’argent, pas de capital** : dans l’onglet Pays, chantiers, plans régionaux et aides aux investisseurs se
  paient en milliards, ajoutés au déficit. Un plan régional par région et par an.
- **Une pastille** sur l’onglet Pays compte les décisions qui vous attendent (investisseur, grand projet à trancher,
  région qui s’impatiente) ; un bandeau les rappelle sur le plateau.
- **Vivante** : les flux circulent sur les routes, les rails, les lignes électriques et les routes maritimes ;
  les villes grossissent ou maigrissent ; un halo signale celles qui souffrent. À chaque fin de trimestre, la carte
  rejoue les événements localisés. Les **points chauds** listent ce qui demande votre attention, avec une piste.
- **Notes de cabinet** : quand quelque chose de grave arrive (droits de douane contre vos exportations,
  levée de sanctions, groupes violents repérés par le renseignement, attentat, émeutes, cyberattaque,
  risque de coupures, dégradation de la note, procédure européenne, crise mondiale), le ministre concerné
  vous adresse une note sur papier à en-tête : objet, contexte, chiffres clés, options numérotées qui
  ouvrent directement le bon réglage. Les seize dernières se relisent en tête du Journal.
- **Commerce extérieur** (onglet Entreprises) : le solde et sa part du PIB, ventes et achats, taux de
  couverture, courbe trimestrielle ; une cascade « pourquoi votre solde a bougé » qui chiffre chaque cause
  en Md€ (compétitivité, énergie importée, accords, surtaxes, demande intérieure…) avec un bouton pour agir ;
  un graphique en papillon filière par filière (achats à gauche, ventes à droite, solde, évolution, surtaxes
  et accords) ; les partenaires avec leur poids, la relation, les tensions et les accords à négocier.
- **Séance animée** : à la fin du trimestre, chaque scrutin (réformes et propositions de loi) passe à l’écran,
  sur fond sombre : les sièges basculent un à un, les compteurs « pour » et « contre » montent, la barre
  avance vers la majorité, puis le verdict tombe ; le détail groupe par groupe suit.
- **Conseil de l’Union** : votre vote, la version du texte (allégée, intégrale, avec dérogation) et votre
  effort diplomatique se règlent sur des curseurs ; la table du Conseil montre chaque État à la taille de sa
  population et sa probabilité de voter pour ; le vote est animé (États qui basculent, jauges de population,
  d’États et du Parlement européen, verdict).
- **Énergie** : un tableau de bord qui s’ouvre par-dessus l’écran (depuis la tuile Énergie du plateau ou la
  carte). Quatre chiffres (prix payé, hiver, bas carbone, échanges), puis une ligne par filière avec un
  curseur de puissance visée : les chantiers sont lancés ou les centrales fermées en fin de trimestre, avec
  leurs délais. Le bilan de l’année, la pointe d’hiver, un bouclier tarifaire pour agir tout de suite sur le
  prix, et l’objectif bas carbone réglé par curseurs. Les anciennes jauges nucléaire et renouvelables ont
  disparu du plateau.
- **Grands projets** : mis de côté pour l’instant.
- **Prévisions électriques** : la marge d’hiver et la part bas carbone des douze prochaines années, avec vos
  chantiers et les fermetures de réacteurs, pour anticiper ; délais de construction raccourcis (solaire neuf
  mois, batteries six mois, éolien dix-huit mois, gaz deux ans, nucléaire huit ans).
- **Choc énergétique** proportionné à votre exposition réelle : le pétrole des transports et du chauffage,
  et le gaz ou le charbon de votre électricité. Le **bouclier tarifaire** agit tout de suite sur le prix payé.
- La **loi de financement de la Sécurité sociale** est mise de côté pour l’instant.
- **Parlement** (avant Ligne politique) : un **hémicycle vivant**, siège par siège, coloré par groupe ou par
  intention de vote sur un texte ; les **présidents de groupe** (nom, humeur, négociation, menace de censure) ;
  le **parcours des lois** : dépôt, commission où chaque groupe propose un amendement (atténuer, durcir,
  que vous dosez avec des curseurs (portée du texte, garde-fous, capital pour convaincre), vote en séance au trimestre suivant (animé siège par
  siège), Sénat, Conseil constitutionnel (censure partielle possible) ; les **autres groupes déposent leurs
  propres textes** et vous réglez votre consigne sur un curseur (contre, liberté de vote, pour) ; un **calendrier
  parlementaire** sur cinq trimestres. *Parlement européen* : même hémicycle, familles politiques,
  Commission, et la possibilité de porter un texte au Conseil de l’Union.
- **Énergie** (Pays › Énergie) : un vrai parc électrique par filière (nucléaire, petits réacteurs,
  hydraulique et stockage, éolien terrestre et en mer, solaire, biomasse, gaz, charbon, batteries) avec puissance
  installée, production, besoins du pays (population, industrie, voitures électriques, électrification,
  centres de données, sobriété), échanges avec les voisins, pointe d’hiver, coût et CO₂ de chaque filière.
  On construit avec des délais réalistes (solaire 1 an, éolien 2 ans, gaz 3 ans, nucléaire 10 ans), en voyant
  avant de lancer le coût, la part publique, la date de mise en service et les effets. On fixe un objectif bas
  carbone et une année : le jeu calcule ce qu’il manque. Trois alertes au plus : coupures, prix, objectif.
- **Carte** : conseiller qui ne propose plus ce qui existe ; construction guidée en trois étapes avec les
  meilleurs emplacements numérotés sur la carte ; fiche de région au survol (vote, chômage, attentes,
  chantiers, ce qu’elle vous reprocherait) ; réseau dessiné comme une vraie carte ; actualité repliable.
- **Rapports de force** (Europe et monde) : un indice de puissance (marché, armée, technologie, monnaie,
  matières critiques) pour votre pays seul, l’Union, les États-Unis, la Chine et les pays émergents ; pour
  chaque partenaire, qui a besoin de qui ; tout se règle par **curseurs**, tranchés en fin de trimestre : niveau de droits de douane
  (seul ou avec l’Union, avec les chances qu’il cède, riposte ou escalade), effort diplomatique, filtrage des
  investissements, sanctions, aide au développement, coopération de défense, stocks stratégiques ; et une
  **négociation continue** : vous choisissez une demande, réglez votre ton et vos concessions, et voyez les
  chances qu’ils acceptent ou se braquent à la fin du trimestre. Les résultats font monter ou baisser votre
  crédibilité internationale.
- **Budget** repensé autour du solde : le solde, sa part du PIB, la règle des 3 % et la dette ; recettes et
  dépenses côte à côte à la même échelle (l’emprunt hachuré) ; une cascade « pourquoi le solde a bougé »
  sur un an ou depuis le début du mandat ; puis le détail des mesures, la conjoncture, les prévisions, les
  marchés et le budget ligne par ligne.
- **Ports** : charge, capacité port par port, ce qui fait la capacité, délai avant saturation, perte à
  l’export quand ils saturent, et les trois façons de l’augmenter (agrandir un port, grand port à
  conteneurs, entretien des réseaux). Accessible depuis la couche Transports et chaque ville portuaire.
- **Alertes de l’onglet Pays** : une attente déjà couverte par un chantier en cours ne compte plus (la
  région patiente) ; « attirer une usine » reste en veille jusqu’à l’arrivée d’un investisseur ; la
  pastille ne compte que les alertes pas encore vues.
- **Filières** : une fiche par filière avec emplois, courbe, évolution, salaire, solde extérieur et
  entreprises suivies ; les filières tournées vers le marché intérieur sont regroupées à part.

## Ce que le jeu ajoute au genre

- **Un Parlement qui vote.** Chaque changement devient un projet de loi voté en fin de trimestre.
  Les chances d’adoption dépendent de l’idéologie de chaque groupe parlementaire et de la discipline
  de votre parti. Vous pouvez négocier (plus de voix) ou passer en force (adoption garantie, mais
  confiance et discipline en baisse, risque de motion de censure).
- **Des effets différés et visibles.** Une mesure agit progressivement (l’école lentement, la fiscalité vite).
  Chaque indicateur affiche sa cible : on voit où va le pays avant d’y être.
- **Tout est expliqué.** Cliquez sur un indicateur ou un groupe d’électeurs pour voir chaque cause chiffrée.
- **Des électeurs multi-appartenance.** 1 500 électeurs simulés, chacun membre de plusieurs groupes
  (jeune *et* précaire *et* écologiste…). Les mécontents et les enthousiastes votent davantage.
- **Réactions immédiates contre bénéfices futurs.** Les électeurs réagissent à l’annonce d’une loi,
  mais ses effets arrivent plus tard : réformer tôt dans le mandat est un vrai choix stratégique.
- **Un gouvernement de ministres** : compétence (vitesse d’application des lois, coût politique),
  loyauté (risque de démission fracassante) et groupes de sympathie. Remaniement possible.
- **Un explorateur de causes et d’effets** : partez de n’importe quel indicateur, politique, groupe ou
  situation et remontez la chaîne, avec l’intensité actuelle de chaque lien.
- **Historique des situations** avec leurs seuils de déclenchement et de sortie.
- **Fiche de politique** : popularité de la mesure chez les électeurs, effet actuel et effet final.
- **Promesses de campagne** qui rapportent des soutiens dès le départ et sont jugées à l’élection.
- **Budget crédible** : recettes liées au PIB, taux d’emprunt qui montent avec la dette, crise de la dette.
- **Arbitrages** (grèves, scandales, épidémies, crises énergétiques…) et **situations** qui se déclenchent
  quand un indicateur franchit un seuil (récession, crise du logement, essor technologique…).
- **Cinq pays de départ** : démocratie européenne classique, pays riche et vieillissant, pays émergent jeune,
  pays en crise, pays fracturé. Économie, dette, indicateurs, humeur et pyramide des âges différents.
- **Démographie** : natalité (allocations familiales, crèches, congé parental, logement, emploi), pyramide des âges
  qui vieillit année après année, solde migratoire, retraites qui coûtent plus cher quand la population vieillit.
  Nouveau groupe d’électeurs : les familles.
- **Des réglages en vraies unités** : chaque mesure se règle dans son unité réelle (taux de TVA en %, pension moyenne
  en €/mois, policiers et gendarmes, élèves par classe, part du nucléaire…). Une vingtaine de mesures ont des réglages
  supplémentaires (âge légal, durée de cotisation, revalorisation des pensions, taux réduit de TVA, chèque carbone,
  médecins formés, quota de logements sociaux…), combinables librement et votés en un seul projet de loi. Les refontes
  (retraite par points, capitalisation partielle) demandent des années de transition et un double financement.
- **Un vrai parcours parlementaire** : sur chaque curseur, des repères montrent où chaque groupe bascule (lignes
  rouges). Après le dépôt, les groupes hésitants proposent des amendements (recul partiel, accompagnement chiffré
  des perdants) à accepter ou refuser. L’ordre du jour est limité à trois textes par trimestre. Le Sénat peut
  imposer une navette : compromis ou dernier mot à l’Assemblée. Le Conseil constitutionnel censure les mesures
  confiscatoires ou liberticides.
- **Des indicateurs qui interagissent** : 29 indicateurs, dont pouvoir d’achat, énergie, compétitivité, industrie et
  agriculture, reliés entre eux. Certaines mesures se renforcent ou se gênent : taxe carbone et transports publics,
  police et justice, crèches et congé parental, mix électrique, âge de départ et formation des seniors, etc.
- **Gestion de crise** : la gravité de la crise se mesure (récession, chômage, dette, krach, colère). Dans une crise
  grave, le pays se serre derrière le gouvernement : plus de capital, une opposition plus conciliante, moins de risque
  de censure. Le joueur peut déclarer l’état d’urgence économique et sociale (ordonnances, lois moins chères, note
  gelée, mesures d’urgence : bouclier tarifaire, chômage partiel, prêts garantis, relance, appel à la banque centrale…)
  et former un gouvernement d’union nationale. Un an plus tard, on juge le résultat.
- **Privatiser ou nationaliser** : énergie, rail, autoroutes, aéroports, banque publique, poste, part du privé à
  l’hôpital, à l’école et dans l’administration. Une cession rapporte une fois (selon la conjoncture) et prive de
  dividendes ; un rachat coûte une fois et redonne la main sur les prix.
- **Un marché immobilier** : les prix suivent la demande (revenus, emploi, taux, arrivées, aides à l’achat) et l’offre
  (permis, logement social, zéro artificialisation, logements vacants ou touristiques). Le bâtiment fait vivre
  l’emploi, la hausse des prix enrichit les propriétaires et fâche les jeunes, une bulle peut éclater quand les taux montent.
- **Une économie réelle** : croissance, chômage, inflation, prix immobiliers et construction affichés en chiffres ; chaque
  indicateur explique ce qu’il entraîne ; les régions réagissent à ce qui les touche (industrie, agriculture, logement).
- **Commerce extérieur, automobile, entreprises** : exportations, importations et balance commerciale chiffrées ;
  accords de libre-échange, soutien à l’export, préférence nationale. Filière automobile avec bonus électrique, date
  de fin du thermique, droits de douane sur les voitures importées et usines de batteries (sans elles, la voiture
  électrique s’importe). Création d’entreprises et startups : capital-risque public, crédit d’impôt recherche,
  simplification, micro-entreprise, visa talents, droit à l’échec ; défaillances qui montent avec les taux.
- **Nouveaux secteurs** : tourisme (grands événements, taxe de séjour, visas, quotas), numérique et IA (fibre, taxe sur
  les géants du numérique, cloud souverain, encadrement et reconversion), défense (budget, armes, spatial, service
  national, opérations extérieures), médicaments (relocalisation, prix, stocks, biotech), banques (fonds propres, taxe
  sur les transactions, livret, séparation des activités), apprentissage et emploi, adaptation au climat, gestion de la dette
  (durée, dette indexée, règle d’or, restructuration en dernier recours).
- **Événements qui découlent de vos choix** : canicules, sécheresses, inondations et méga-feux de plus en plus fréquents
  (atténués par l’adaptation), pandémies (selon la préparation), crises bancaires (selon la solidité des banques et la bulle
  immobilière), attentats (selon le renseignement et la cohésion), cyberattaques (selon la cyberdéfense).
- **Choix de société** : fin de vie, cannabis, vote à 16 ans, signes religieux, uniforme à l’école. Et une conférence
  salariale quand l’inflation rogne les salaires.
- **Des services publics qui s’usent** : hôpital, école, universités, police, justice, transports et administration ont un
  état réel distinct de leur budget. Sous-financés, ils tiennent un temps sur leurs réserves, puis se dégradent de plus en
  plus vite jusqu’à l’effondrement ; les reconstruire prend des années et coûte des recrutements.
- **Des investissements qui saturent** : rendements décroissants, capacité limitée des entreprises et des ouvriers
  (au-delà : surcoûts, gaspillage, inflation), et un déficit trop lourd qui fait monter les taux.
- **Des mouvements sociaux** : soignants, enseignants, cheminots, agents publics, agriculteurs, automobilistes et
  syndicats accumulent de la tension selon vos choix. Une grève bloque le pays tant qu’elle dure : céder, négocier ou
  tenir bon, avec ses conséquences.
- **Des événements qui naissent de la situation** : émeutes, exode des soignants, faillites, fuite des cerveaux,
  coupures d’électricité, fermetures d’usines, flambée alimentaire, scandale, fuite des capitaux, crise bancaire, attentat,
  cyberattaque. Chacun a un risque calculé à partir de vos choix, annoncé par des signaux faibles puis des alertes ;
  les dilemmes ne surgissent que si la situation s’y prête.
- **Des pays voisins simulés** : Rhénanie, Ibérie, Transalpie et Albion ont leur économie, leurs récessions, leurs élections
  et leurs gouvernements. Flux réels : exportations, électricité vendue, migrants détournés par leurs frontières,
  concurrence fiscale.
- **Les institutions européennes** (onglet « Europe et monde ») : la BCE fixe un seul taux pour toute la zone euro,
  d’après l’inflation de tous les pays membres ; si vos prix montent plus vite que chez vos voisins, vous perdez en
  compétitivité sans pouvoir dévaluer. Le Parlement européen (720 sièges) est élu en 2029, à mi-mandat : vos députés
  européens suivent votre score national. La Commission naît de sa majorité et choisit chaque année le texte soumis au
  Conseil. Pendant votre présidence tournante (premier semestre 2030), c’est vous qui fixez l’ordre du jour.
- **Le Conseil de l’Union** : un texte passe avec 15 États sur 27 représentant 65 % de la population, puis doit être
  approuvé par le Parlement européen. Vous votez face à l’Allemagne, l’Italie, l’Espagne (ou la France) et à trois blocs
  d’États (pays frugaux, Europe centrale et orientale, Benelux et Méditerranée).
- **Une trentaine de textes européens** (Mercosur, réarmement, pacte migratoire, IA, euro numérique, union des marchés
  de capitaux…) ; un texte rejeté peut revenir trois ans plus tard.
- **Six choix au Conseil** : voter pour, contre, s’abstenir, proposer une version allégée (effets divisés par deux,
  plus de chances d’adoption), voter pour avec une dérogation pour votre pays (30 % des effets, relation avec l’Union
  dégradée), ou demander un report d’un an. Chaque choix affiche ce qu’il change pour vous.
- **Les alliances** : soutenir un partenaire sur un texte qui compte pour lui crée une dette de reconnaissance qu’il
  rendra plus tard ; lors d’un vote, vous pouvez échanger vos soutiens : il vote avec vous, vous devrez voter comme lui
  au Conseil suivant. Une promesse trahie ruine la relation.
- **La procédure pour déficit excessif** : au-delà de 3 % du PIB, l’Union impose une trajectoire de réduction (−0,6 pt
  par an, −0,4 pt avec des réformes des retraites ou du travail, un effort d’investissement ou de défense). Un écart
  vaut une mise en demeure, deux une amende et la suspension de la moitié des fonds de cohésion. La France et l’Italie
  commencent sous procédure, comme en réalité depuis 2024. La PAC, les fonds de cohésion et la contribution au budget
  de l’Union apparaissent dans vos comptes.
- **La géopolitique** : l’objectif de l’OTAN (2 % du PIB en 2027, 3,5 % en 2035) est jugé à chaque sommet ;
  en dessous, Washington menace vos exportations de droits de douane, comme pour la taxe sur le numérique. La guerre
  à l’Est renchérit le gaz, connaît des escalades et peut s’achever par un cessez-le-feu (troupes de réassurance ou
  contrats de reconstruction). Pékin restreint ses terres rares quand la relation se dégrade ou quand vous taxez ses
  voitures électriques : usines automobiles et aéronautiques à l’arrêt. Le contrat gazier choisi (gaz américain,
  Qatar et Algérie, ou marché au jour le jour) amortit ou amplifie les chocs énergétiques.
- **Les grands rendez-vous** : Jeux olympiques d’hiver 2030 dans les Alpes (France), sommet du G7 sous présidence
  allemande (2029) ou italienne (2031), Coupe du monde 2030 (Espagne). On décide un an avant de l’ampleur de la
  préparation ; sécurité, infrastructures, grèves et chantiers saturés font la réussite ou le fiasco. Un agenda
  international annonce les échéances.
- **Votre programme, chiffré et jugé** : pendant la campagne, retenez jusqu’à cinq mesures. Elles attirent des
  électeurs, privent l’opposition des thèmes que vous lui prenez, et la Cour des comptes juge leur financement face à
  celui du programme adverse. Réélu, le programme devient votre mandat : chaque mesure tenue rassure ceux qu’elle
  visait, chaque mesure oubliée les déçoit à l’élection suivante.
- **Des débats télévisés thématiques** : les questions portent sur les trois premières préoccupations des
  électeurs. Défendre son bilan paie si les chiffres ont progressé, présenter une mesure du programme convainc si elle
  est populaire et bien financée, attaquer réussit quand le programme d’en face est mal chiffré.
- **Les collectivités locales** : chaque région (Land, communauté autonome) a son président, sa couleur politique,
  son budget et ses élections (régionales de 2028 en France, autonomiques de 2027 et 2031 en Espagne, échelonnées en
  Allemagne et en Italie). Une région amie cofinance vos plans régionaux et vos grands projets, une région hostile
  les retarde. Les dotations aux collectivités se règlent sur le plateau. En Allemagne, les gouvernements des
  Länder forment le Bundesrat ; en France, les élus locaux pèsent sur le Sénat.
- **La santé en profondeur** : les médecins formés aujourd’hui n’exercent que dans dix ans ; la densité de médecins
  baisse d’abord avec les départs à la retraite. Déserts médicaux par région (mode « Médecins » de la carte), attente
  aux urgences et délais de rendez-vous en découlent. À court terme, seuls l’hôpital et l’envoi de jeunes médecins
  dans les déserts agissent.
- **De l’école à l’emploi** : chaque année, une cohorte de jeunes quitte la formation (apprentissage, études
  supérieures, bac général, décrocheurs). Avec quelques années de délai, elle remplit ou non les métiers en tension des
  filières ; les décrocheurs font monter la part de jeunes ni en emploi ni en formation.
- **L’énergie physique** : chaque réacteur vieillit et ferme à la limite d’âge (ou dix ans plus tard avec un
  programme de prolongation) ; en Espagne, le calendrier légal de fermeture 2027-2035 s’applique. On ne produit pas plus
  de nucléaire que le parc ne le permet : de nouveaux réacteurs demandent un grand projet de dix ans. La marge de
  production en hiver fait le risque de coupures, et le coût de l’électricité découle du parc (nucléaire,
  renouvelables, gaz, importations d’urgence).
- **Le mix électrique** : nucléaire, hydraulique, éolien, solaire, biomasse, gaz, charbon et importations, avec son
  évolution depuis le début du mandat. Un résumé figure sur le plateau (domaine Écologie), le détail dans les fiches
  Nucléaire et Renouvelables.
- **Les acteurs de la société civile** ont chacun leur fiche : ce qui fait leur humeur, comment les apaiser, ce
  qu’ils font quand ils sont à bout ou satisfaits. Leur colère s’estompe avec le temps : une réforme pèse surtout
  les premières années.
- **Les pénuries de main-d’œuvre** se résorbent quand elles durent : les entreprises augmentent les salaires,
  forment en interne et automatisent.
- **Un tableau de bord de l’énergie** (couche Énergie de la carte) : approvisionnement, prix, climat, parc nucléaire,
  et les actions possibles avec leur coût et leur délai.
- **La course à l’IA** (onglet Entreprises) : un indice compare votre pays aux États-Unis, à la Chine, au Royaume-Uni,
  à vos voisins européens et aux autres puissances ; il dépend de l’électricité et des centres de données, des
  talents, de la recherche, de vos champions du numérique et de la diffusion dans les entreprises. Chaque pilier
  indique où agir ; les dépassements font l’actualité.
- **Budget défendu par les ministres** : chacun réclame son enveloppe, la Cour des comptes juge l’efficacité de chaque ministère.
- **Une seule vérité : des chiffres réels**. Le plateau montre, pour chaque domaine, ses chiffres essentiels (déficit,
  chômage, croissance, pauvreté, espérance de vie, émissions, confiance…) juste au-dessus des mesures qui agissent dessus.
  Chaque chiffre a sa fiche : évolution, tendance, causes chiffrées dans son unité depuis le début du mandat, chaîne de
  causes cliquable (le chômage remonte à la croissance, qui remonte aux exportations, qui remontent aux voisins).
- **Une économie lisible** : croissance décomposée en moteurs (consommation, investissement, dépense publique, commerce,
  productivité, vos mesures) ; budget ligne par ligne avec ce qui a changé en un an et pourquoi ; prévisions du ministère
  des Finances sur deux ans ; note de conjoncture chaque trimestre ; simulation d’un projet de loi sur deux ans.
- **Des chiffres qui font gagner ou perdre** : promesses de campagne chiffrées, feuille de route annuelle de chaque
  ministre, attaques de l’opposition et titres de presse sur les chiffres qui bougent, Union et agences de notation qui
  surveillent les leurs, électeurs qui jugent sur ce qu’ils vivent.
- **Des grands projets qui naissent d’un besoin** : le besoin se mesure sur les chiffres du pays ; ministres, régions ou
  l’Union proposent un projet ; il passe par l’étude (deux variantes), le débat public (concerter ou passer outre), le
  financement (État, Union, partenariat public-privé), le chantier puis la mise en service. Il rapporte selon le besoin
  comblé et coûte son entretien. Les projets se gèrent dans la fiche de la politique concernée.
- **Classement des puissances économiques** : votre PIB face à celui des voisins et des grandes puissances, qui
  croissent chacune à leur rythme. Dans les sept premières, le pays siège au sommet annuel des grandes puissances ; son rang
  pèse sur son poids au Conseil de l’Union, l’attrait pour les investisseurs et la fierté nationale ; en sortir est un déclassement.
- **Un vrai budget** : loi de finances annuelle ministère par ministère, votée au Parlement ; cycle économique mondial
  (récessions, reprises, chocs énergétiques) ; inflation qui grignote le pouvoir d’achat ; banque centrale indépendante ;
  note souveraine revue chaque année ; plan d’urgence imposé si les marchés ferment la porte.
- **Le long terme** : éducation, environnement, innovation, confiance et un nouvel indicateur d’infrastructures sont
  des stocks qui se construisent lentement et se dégradent plus vite. Revenir sur une mesure qu’on vient de voter
  coûte cher (volte-face).
- **De la nuance** : rendements décroissants (plus un indicateur est haut, plus il est dur à pousser),
  effets pervers au-delà d’un seuil (encadrement des loyers trop strict, salaire minimum trop haut, guerre
  commerciale…), évasion fiscale qui rogne les recettes des impôts trop lourds. L’immigration agit par cascade :
  arrivées, intégration, cohésion sociale, main-d’œuvre, vieillissement.
- **Une immigration à plusieurs visages** : trois filières (travail qualifié, peu qualifié, famille et asile) et
  trois origines plus ou moins proches par la langue et les repères. Le contrôle fixe le volume, l’immigration
  choisie le profil, le droit d’asile la part humanitaire, l’intégration la vitesse d’absorption. Chaque profil
  a ses effets : innovation et recettes, pénuries comblées mais bas salaires sous pression, coût d’accueil, natalité.
- **Effets régionaux** : une même mesure aide certaines régions et en pénalise d’autres (taxe carbone et campagnes,
  encadrement des loyers et métropoles, protectionnisme et bassins industriels…), visible sur une carte dans chaque fiche.
- **Référendums** : soumettre une réforme au peuple plutôt qu’au Parlement. Les électeurs votent sur la mesure… et sur vous.
- **Fins de mandat au choix** : dissolution et élections anticipées, passage de relais à un successeur, démission.
- **Un parti sur mesure** : réglez votre position sur trois axes (économie, société, écologie), choisissez
  nom, couleur, deux atouts et deux handicaps. Votre doctrine est calculée à partir de votre ligne : une droite
  nationale-libérale, une gauche souverainiste ou un centre écologiste sont possibles. Le parti existant le plus
  proche vous cède sa place.
- **Le congrès du parti**, une fois par mandat, pour déplacer votre ligne officielle (au prix de la discipline
  et d’un rival renforcé).
- **Une ligne politique à incarner** : six partis de l’extrême gauche à l’extrême droite, chacun avec
  sa doctrine (mesures-marqueurs), ses atouts et ses handicaps (syndicats alliés, défiance des marchés,
  contre-pouvoirs vigilants, isolement diplomatique…). La **cohérence** entre votre action et votre ligne
  mobilise ou démobilise votre base, tient vos députés, et peut provoquer une scission. Votre **position réelle**
  sur l’échiquier, calculée à partir de vos politiques, décide aussi quels électeurs vous suivent.
- **Coalitions négociées** : au début et après chaque élection, trois partenaires possibles posent leurs
  exigences (réformes à tenir en deux ans, un ministère). Un partenaire déçu quitte la majorité.
- **Un rival dans votre parti**, dont l’influence grandit quand vous trahissez la ligne : il peut vous
  défier lors d’une primaire. Cooptez-le ou recadrez-le.
- **Une opposition incarnée** : son chef attaque chaque trimestre votre point faible et dépose des
  propositions de loi populaires que vous devez soutenir, amender ou rejeter.
- **Une vraie campagne** : les deux derniers trimestres, répartissez vos meetings entre groupes et régions,
  choisissez un thème, puis affrontez votre adversaire lors d’un débat télévisé.
- **Un pays qui change** : la taille des groupes évolue (la pollution crée des écologistes, le chômage
  des précaires).
- **Médias et sondages imparfaits** : quatre médias aux lignes éditoriales différentes, des unes à chaque
  trimestre, trois instituts de sondage qui se trompent de ±2 points.
- **Huit régions** sur une carte en hexagones, chacune avec sa sociologie, ses résultats et ses plans d’investissement.
- **Scène internationale** : quatre puissances, des relations qui pèsent sur le commerce et les taux,
  des crises diplomatiques à arbitrer.
- **Succès et une de journal** : seize succès conservés d’une partie à l’autre, et un bilan final façon
  édition spéciale.
- **Statistiques interactives** : courbes de chaque indicateur avec prévision, soutien par groupe dans le temps,
  budget et dette, boussole politique avec la trajectoire de votre gouvernement.
- **Réformer sans casser** : une coupe dans un service public compensée par des substituts (cliniques privées,
  numérique, externalisation, privatisation du rail…) ne provoque plus de grèves à répétition ; les syndicats
  jugent l’écart de financement réel et s’habituent au nouveau niveau avec le temps.
- **Capital politique proportionné** : le coût d’une réforme dépend de son ampleur et de la part de la société
  qui y est hostile ; les petits ajustements coûtent 1 point.
- **Conseil européen prévisible** : la probabilité affichée est calculée sur les mêmes votes que ceux du scrutin,
  pays par pays.
- **Capacité des chantiers** : les investissements publics butent sur ce que le bâtiment peut absorber. On l’élargit
  en formant aux métiers du bâtiment, en ouvrant des titres de séjour, en industrialisant la construction ou en
  allégeant les procédures (plus de favoritisme possible) ; une alerte prévient quand les chantiers saturent.
- **Comptes lisibles** : ce qui rapporte et ce qui coûte depuis le début du mandat, et les échanges avec l’étranger
  filière par filière (aéronautique, automobile, énergie, tourisme…).
- **Qui gagne, qui perd** : le niveau de vie de chaque dixième de la population, de l’effet d’une réforme en euros
  par mois jusqu’à la pauvreté et aux inégalités ; chaque groupe réagit aussi à son porte-monnaie.
- **Filières et régions vivantes** : emplois par filière cohérents avec le chômage, pénuries de main-d’œuvre en
  plein emploi, chômage, prix des logements et services publics propres à chaque région, qui votent en conséquence.
- **Guerres commerciales et accords** : vos droits de douane provoquent des représailles ciblées sur vos filières ;
  des accords s’échangent filière contre filière et doivent être ratifiés.
- **Sécurité sociale** : trois caisses aux comptes séparés, dette sociale, CRDS qui monte d’office, alertes à
  trancher et loi de financement votée chaque année.
- **Ce qui préoccupe les électeurs** : dix sujets qui montent avec la situation et l’actualité relayée par les
  médias ; on est jugé d’abord sur ce qui inquiète.
- **Une opposition qui propose** : un programme chiffré, jugé par la Cour des comptes, de plus en plus attractif
  à l’approche de l’élection, et qu’on peut désamorcer en reprenant ses mesures.
- **Le temps long** : écoles, recherche et adaptation ne paient qu’au mandat suivant ; en fin de partie, les
  historiens jugent le pays cinq ans après votre départ et vos réformes avec le recul.
- **Société civile** : syndicats, patronat, syndicat agricole, ONG et élus locaux jugent vos réglages, pèsent sur
  les votes et agissent seuls (grèves, grève de l’investissement, blocages, fronde des maires, procès climatique).
- **Grand dessein** : une ambition choisie au départ, jugée étape par étape à chaque élection.
- **Onglet Entreprises** : un tissu vivant de jeunes pousses, d’entreprises en croissance, de champions nationaux,
  de multinationales et de groupes étrangers. Elles naissent, grandissent, deviennent des champions, conquièrent le
  monde, ou font faillite, délocalisent, se font racheter, selon l’attractivité du pays, le financement et vos choix.
- **Le temps qui use** : les électeurs s’habituent aux progrès et ne pardonnent pas les reculs ; une grande
  crise (krach, guerre et choc énergétique, crise de la dette, exode, rupture de l’IA) frappe tous les trois à
  quatre ans, là où le pays est fragile, et l’opposition se renouvelle après chaque élection.
- **De vrais pays** : gouvernez la France, l’Allemagne, l’Italie ou l’Espagne, chacun avec ses chiffres (PIB, dette,
  déficit, démographie, chômage, mix électrique, fiscalité, âge de départ), ses régions, ses filières, ses
  entreprises et ses institutions (Assemblée nationale, Bundestag, Chambre des députés, Congrès des députés…).
  Les voisins, l’Union européenne, les États-Unis, la Chine et les pays émergents sont ceux du monde réel ;
  les partis et les personnalités restent fictifs.
- **Vingt et une filières vivantes** (dont nucléaire civil, ferroviaire, agroalimentaire de pointe, robotique, cybersécurité, santé numérique et place financière) : automobile, aéronautique, agriculture, pharmacie, industrie, numérique, mais
  aussi batteries, semi-conducteurs, hydrogène, spatial, défense, biotechnologies, luxe et culture/jeu vidéo.
  Chacune a ses curseurs propres (bonus écologique, fonds souverain, commandes publiques…), un cycle de vie
  (émergente, en croissance, mature, en déclin), des dépendances amont (une rupture de puces ou de terres rares
  freine l’aval) et un poids dans le rapport de force. Les filières neuves partent petites et grandissent vite
  si on les soutient.
- **Le monde en ce moment** : des tendances réelles (voitures électriques chinoises, IA générative, réarmement,
  sécheresses, subventions américaines, pénuries de médicaments), chacune mesurée (part de marché chinoise,
  emplois non reclassés, récoltes perdues…), avec un graphique, des prévisions sur trois ans (sans rien faire,
  avec vos mesures, avec toutes les réponses) et des réponses européennes à examiner avant de les porter au Conseil.
- **Une fiche par filière** qui distingue le marché mondial et la santé chez vous (emplois, courbe, causes), chiffre
  l’effet de chaque curseur et réunit les lois du Parlement qui la concernent.
- **Commerce par pays** : ventes, achats, solde et courbe avec l’Union et chacune des neuf puissances (États-Unis, Chine, Golfe, Russie, Inde, Royaume-Uni, Japon-Corée, Afrique, Amérique latine), en vignettes cliquables.
- **Normes et quotas** : en plus des droits de douane, un curseur par produit importé. Moins d’achats sans recette ni vraie riposte, mais vos propres entreprises paient la mise aux normes (compétitivité en baisse).
- **Parts de marché mondiales** : pour chaque filière, votre part face à la Chine, aux États-Unis et au Japon-Corée, en barre et en courbe. Des guerres des prix (« Pékin casse les prix des trains ») freinent la filière et vos ventes ; un droit anti-dumping ou des normes en absorbent jusqu’à 70 %.
- **Chaîne de valeur** : de la matière première au client étranger (amont, filière, filières clientes, acheteurs par pays), avec le maillon faible en rouge et l’onde de choc s’il casse.
- **Champions et rachats** : chaque entreprise est reliée à sa filière (sept nouvelles : Railia, Arsenal du Nord, Orbis, Robotec, Médica, Cyberis, H2 Vallée). En bonne santé, elles décrochent des contrats à l’export (métro de Riyad, réacteurs en Inde…). Des groupes étrangers lancent des offres de rachat : autoriser, bloquer ou contre-offre publique.
- **Entre les puissances** : un réseau des relations (États-Unis–Chine, Russie–Chine, Golfe–Chine…) qui bouge d’elles-mêmes et sous l’effet de vos choix. Bascules : produits chinois détournés vers l’Europe, alliance sino-russe, pétrole en yuans, trêve, et usines qui quittent la Chine en cherchant un pays d’accueil.
- **Grandes ruptures** : intelligence artificielle générale, choc climatique majeur, crise de Taïwan, pandémie, annoncées au calendrier (manœuvres autour de Taïwan, sommet de l’IA, COP, alerte de l’OMS), chacune avec ses chiffres, ses réponses et ses prévisions.
- **Une opposition qui vous attaque** : elle reprend vos échecs chiffres à l’appui (« le chômage a monté de 1 point depuis votre arrivée ») et promet de défaire vos réformes impopulaires.
- **Dossiers du Plateau** : des réglages du gouvernement à effet immédiat, posés en tuiles rondes dans la zone de leur domaine. Au survol, ils allument les chiffres et les groupes qu’ils touchent ; l’explication d’un chiffre renvoie au dossier qui le fait bouger ; chaque fiche commence par « ce que ce dossier touche ». Taxe sur le numérique, abattement sur les héritages et donations pour un premier achat sont des réglages de loi, votés au Parlement.
- **Mener l’opposition** (nouveau mode, au choix sur l’écran de départ) : un gouvernement piloté par l’ordinateur légifère, vote son budget et gère les crises. Vous dirigez un parti d’opposition, en quatre onglets et une vue Parlement :
  - **Agir** (points d’action) : attaquer ses échecs chiffrés, ses réformes impopulaires ou les groupes qu’il délaisse ; commission d’enquête (rapport accablant ou pétard mouillé) ; proposition de loi ; manifestations ; motion de censure ; alliance pour le second tour ; tournées et meetings payés par la trésorerie du parti.
  - **Contre-gouvernement** : un porte-parole par domaine, dont la compétence renforce vos attaques ; gaffes et coups d’éclat.
  - **Programme** : six mesures au plus, chiffrées et jugées ; leur poids grandit à l’approche de l’élection.
  - **Parlement** : l’hémicycle, les textes du gouvernement avec leurs chances, votre vote et vos amendements (adoucir, compenser les perdants), vos propositions passées.
  - **Militants** : ils jugent vos résultats et votre cohérence ; s’ils décrochent, un rival conteste votre leadership et un congrès tranche.
  - **Le duel** (en tête de l’onglet Agir) : le gouvernement a un style (gestionnaire, dépensier ou réformateur) qui fixe son déficit cible ; quand les comptes dérapent ou que la note baisse, il passe à la rigueur. Le déficit et la note de la dette, le sujet du moment (les attaques qui le touchent portent 1,4 fois plus), la date des élections de mi-mandat.
  - **Votre ligne** (curseur constructive ↔ frontale) : force des attaques, chances de vos amendements et propositions, humeur des militants, et la riposte du pouvoir (« opposition irresponsable ») ou de vos rivaux (« opposition complaisante »).
  - **Questions au gouvernement** : une par trimestre, gratuite ; un duel entre votre porte-parole et le ministre concerné, avec ses chances affichées.
  - **Un adversaire qui riposte** : il reprend à son compte vos propositions populaires rejetées, chiffre votre programme s’il est mal financé, réoriente ses textes là où vous l’avez touché ; les autres partis d’opposition vous disputent vos électeurs.
  - **Mi-mandat** : des élections locales testent votre parti (trésorerie, militants, élan).
  Élection à deux tours ; si vous gagnez, la partie continue : vous gouvernez.
- **L’État en profondeur** (neuf nouveaux dossiers sur le Plateau, avec leurs décisions dans « À décider ») :
  - **Fraude et travail au noir** (Fiscalité) : l’économie souterraine grossit avec les prélèvements, les normes, le chômage, la défiance et la polarisation ; elle recule avec les contrôles, les statuts simplifiés, le plafond des paiements en espèces. Recettes perdues ou retrouvées, colère des honnêtes contribuables.
  - **Polarisation** (Institutions) : une jauge qui monte avec les réformes brutales ou passées en force, les inégalités, les réseaux sociaux non régulés, les ingérences. Un pays fracturé vote contre tout, use vos alliances, radicalise les partis, multiplie grèves et émeutes. Grand débat national pour apaiser.
  - **Vos voisins réagissent** (Fiscalité internationale) : ils baissent leur impôt sur les sociétés quand vous baissez le vôtre et copient vos réformes qui marchent, ce qui rogne votre attractivité.
  - **Nominations** : gouverneur de la Banque centrale, directeur du Trésor, patrons de l’énergie et du rail, audiovisuel public, police, renseignement. Un fidèle, un haut fonctionnaire ou une personnalité d’ouverture ; compétence et indépendance comptent, et ils restent après les élections.
  - **Médias et presse** : budget de l’audiovisuel public, régulation des réseaux sociaux, pression sur les rédactions ; indice de liberté de la presse, Bruxelles qui s’inquiète, scandales.
  - **Grands contrats d’État à État** (Économie) : avions, réacteurs, trains, sous-marins, blé ; prix, transfert de technologie, production sur place, droits humains, visite du chef de l’État ; emplois, filières, relations, et un client qui devient parfois concurrent.
  - **Votes à l’ONU** (Sécurité) : résolutions de l’Assemblée générale et du Conseil de sécurité (veto pour la France) ; chaque vote rapproche d’un camp et éloigne d’un autre.
  - **Renseignement et ingérences** : note des services (fiabilité variable), opérations à risque de scandale, techniques intrusives contre libertés ; ingérences russes ou chinoises détectées ou non, et quatre ripostes.
  - **Maintien de l’ordre** : doctrine de la désescalade à la fermeté, effectifs, formation ; durée des grèves, bavures et leurs suites.
  - **Constitution** : durée du mandat, proportionnelle, référendum d’initiative citoyenne (des scrutins réclamés par les citoyens), limitation du passage en force, parquet indépendant, règle d’or ; adoption par le Parlement (trois cinquièmes, deux tiers en Allemagne) ou par référendum. Ces règles ne se changent plus par une loi ordinaire.
- **« Qui paie ? »** : au-delà de 5 % de déficit, les députés refusent de plus en plus les dépenses non financées. Déposer une recette ou une économie le même trimestre lève l’objection.
- **L’opinion s’habitue** : un acquis finit par ne plus rapporter de voix, une dégradation par être en partie acceptée, et une perte pèse plus qu’un gain équivalent. Une part des électeurs reste fidèle ou hostile quoi qu’il arrive.
- **Dette ancienne et dette nouvelle** : la dette déjà émise coûte moins cher que les nouveaux emprunts ; une hausse des taux se paie donc peu à peu.
- **Des chiffres propres à chaque pays** : industrie, tourisme, voitures, logements, CO₂, revenus, pauvreté, fécondité, prisons, cambriolages… partent des ordres de grandeur réels de la France, de l’Allemagne, de l’Italie ou de l’Espagne (table `REAL` du moteur).
- **Le déficit se paie dans les urnes** (dans les deux modes) : au-delà de 5 % du PIB, tous les groupes le sanctionnent (d’autant plus qu’ils sont sensibles à la dette), et une note dégradée au bord du défaut pèse sur l’humeur générale.
- **Engagements** : selon la situation, on vous propose de signer une aide européenne, un pacte social, un accord de libre-échange, un contrat de défense ou un plan de relance. Bénéfice immédiat, mais des mesures verrouillées pendant des années (cadenas sur le Plateau, bandeau dans la fiche) ; une loi contraire rompt l’engagement et coûte cher.
- **Contrats d’objectifs** (Gouvernement) : pour chaque ministre, un ou deux chiffres visés, un niveau d’ambition et un budget. Tenu, le contrat rapporte du capital ; manqué, il en coûte ; un cap trop haut sans moyens froisse le ministre.
- **Les partis bougent** (Ligne politique) : les autres partis se repositionnent selon votre politique (se démarquer, capter les groupes en colère, se radicaliser quand vous tenez le centre), avec leurs trajectoires sur une carte de l’échiquier. Votes, censure, coalitions et programmes en tiennent compte.
- **Points de bascule** : spirale prix-salaires, bulle immobilière, défiance des marchés, panique bancaire, déserts médicaux. Une jauge de tension, des signaux d’alerte, puis un emballement qui s’auto-entretient jusqu’à ce que la tension retombe nettement.
- **Cellules de crise** : chaque crise appelle une réponse parmi trois, avec ses coûts, ses gagnants et ses perdants, et ses suites (elle rend d’autres crises plus ou moins probables). Deux crises composées en plus : colère des territoires oubliés, révolte fiscale.
- **Groupes d’électeurs triables** : par vote, par taille (millions d’électeurs) ou par nom.
- **Fiscalité internationale** (dossier du Plateau, zone Fiscalité) : votre impôt sur les sociétés face aux voisins et aux paradis fiscaux, la part des bénéfices déclarée ailleurs et l’impôt perdu. Taxe sur les géants du numérique (par la loi), lutte contre l’optimisation, impôt minimum appliqué ou non aux groupes américains ; Washington s’en irrite et peut monter dans l’escalade.
- **Patrimoine et héritage** (dossier du Plateau, zone Fiscalité) : part détenue par les 10 % les plus riches, jeunes propriétaires, écart entre générations, héritages transmis et taxés ; abattement par enfant et donations exonérées pour un premier achat, réglés par la loi.
- **Le prix des courses** (dossier du Plateau, zone Économie) : chaque premier trimestre, négociations entre distributeurs, industriels et agriculteurs. Prix plancher, encadrement des marges et des promotions fixent le revenu agricole, le prix en rayon et l’humeur de chacun (colère agricole possible).
- **Talents** (dossier du Plateau, zone Économie) : chercheurs, médecins et ingénieurs qui arrivent ou partent selon les moyens, les impôts, les universités et l’accueil. Programme d’accueil de chercheurs (plus efficace quand Washington coupe dans sa recherche), formation des médecins.
- **La mer** (dossier du Plateau, zone Sécurité) : puissance maritime (zone économique, marine, éolien en mer, stocks de poissons, routes), quotas de pêche fixés chaque décembre, aires protégées, grands fonds, et la mer Rouge qui se ferme : escorter ou non.
- **Électricité** : un curseur à double sens par filière, construire (GW par an) ou fermer (les plus anciennes d’abord, exploitants indemnisés), nucléaire, gaz, charbon, éolien, solaire, hydraulique compris, et un prix unique, du parc au ressenti des électeurs.
- **Rapports de force** : un classement de huit puissances (vous, l’Union, États-Unis, Chine, Golfe et émergents, Russie, Inde, Royaume-Uni) qui bouge en direct, une tuile par puissance (rang, relation, cran d’escalade, alertes) et une fiche de gestion : qui dépend de qui, filière par filière ; droits de douane, contrôle des exportations, sanctions, filtrage, aide, transferts de technologie et ventes d’armes, seul, avec l’Union ou avec les alliés ; leur effet sur leur rang et le vôtre. Chaque puissance a ses objectifs, annonce ses ripostes un trimestre à l’avance, fait des offres, se souvient des coups et des promesses. Votre propre puissance se lit moteur par moteur, sans plafond rigide (rendements décroissants), avec un objectif de rang. Onze puissances, dont le Japon et la Corée, l’Afrique et l’Amérique latine. Les échanges se gèrent produit par produit, dans les deux sens (droits ciblés sur vos achats, soutien à l’export sur vos ventes, chacun avec sa courbe à trois ans) : ce que vous achetez baisse quand votre filière devient capable de le produire, et un droit de douane ciblé sur un produit précis s’accompagne d’une courbe à trois ans (achats avec et sans droit, production rapatriée, recettes, surcoût).
- **L’Union européenne** : un hémicycle et des fiches par groupe politique, le parcours d’un texte de la Commission à son entrée en vigueur, les grands chiffres en un coup d’œil.
- **Course à l’IA** : votre rang ouvre des paliers (productivité, attractivité, technologie européenne) ; l’IA
  automatise des emplois de bureau, la formation amortit le choc.
- **Ce trimestre** : en tête du plateau, un seul tableau réunit ce qui attend votre décision, ce qu’il faut surveiller (avec le niveau de risque) et l’actualité du monde chiffrée. L’onglet Pays (carte et chantiers régionaux) est mis de côté pour l’instant ; les investisseurs choisissent seuls le meilleur site.
- **Conseil des ministres** : chaque trimestre, deux ou trois arbitrages soumis par vos ministres (urgences, point d’indice, remise carburant, superprofits, aide militaire…), réglés au curseur avec leur coût et leurs effets.
- **Sommets** : G7 au printemps, OTAN en été, COP à l’automne, réglés au curseur ; vos promesses (défense, climat) sont vérifiées au sommet suivant et pèsent sur votre crédibilité.
- **Calendrier du monde** : élection américaine de 2028, élections chez les voisins, congrès chinois, réunions de l’OPEP+, annoncés à l’avance avec leurs issues possibles ; le prix du baril fluctue et pèse sur la facture pétrolière.
- **Situations de départ** : le pays tel qu’il est, gouvernement minoritaire, crise de la dette, choc pétrolier, récession ou pays en colère.
- **Votre parti** : trois courants (aile sociale, légitimistes, aile réformatrice) avec leur poids en députés, leur satisfaction et ses causes. Mécontents, ils fournissent des frondeurs qui votent contre vos textes ; leur chef peut être votre rival à l’investiture. Des gages au curseur, payés en capital politique.
- **Le quotidien** : quatre ménages suivis tout le mandat (ouvrière, retraité, jeune cadre, mère seule), leur budget poste par poste et leur reste à vivre ; prix et salaires avec négociations annuelles et boucle prix-salaires ; le logement avec prix, loyers, mises en chantier et mal-logés.
- **Budget européen 2028-2034** : taille, agriculture, cohésion, défense et industrie, rabais et fermeté au curseur ; votre solde net, les chances d’accord, le veto et ses effets pendant sept ans.
- **Bilan du trimestre** épuré : sondage, quatre chiffres clés, trois faits, la une, et le détail sur demande.
- Six partis jouables, trois niveaux de difficulté, mobile et thème sombre.

## Structure

| Fichier | Rôle |
| --- | --- |
| `js/data.js` | Contenu : indicateurs, politiques, groupes, partis, promesses, situations, arbitrages |
| `js/engine.js` | Moteur de simulation, sans DOM (testable avec Node) |
| `js/ui.js` | Interface |
| `js/icons.js` | Icônes [Lucide](https://lucide.dev) (licence ISC), générées par `tools/build-icons.js` |
| `css/style.css` | Styles |
| `tools/simulate.js` | Simulation sans interface pour l’équilibrage : `node tools/simulate.js smart` |
| `tools/build-artifact.js` | Génère `dist/mandat.html`, une version en un seul fichier |

Pour ajouter une politique, un arbitrage ou une situation, il suffit d’éditer `js/data.js` :
l’état de départ est recalibré automatiquement pour rester un équilibre.
