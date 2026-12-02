export interface BusinessDomain {
  id: string;
  number: string;
  name: string;
  moduleCount: number;
  summary: string;
  modules: string[];
  moduleGroup: string;
}

export const BUSINESS_DOMAINS: BusinessDomain[] = [
  {
    id: 'rh-paie',
    number: '01',
    name: 'Ressources humaines & Paie',
    moduleCount: 18,
    summary: 'Dossiers employés, contrats, congés, pointage, notes de frais et calcul automatique CNaPS, OSTIE, FMFP et IRSA.',
    modules: ['Dossiers employés', 'Bulletins IRSA / CNaPS / OSTIE', 'Congés & Soldes', 'Pointage biométrique', 'Notes de frais', 'Formations & Évaluations'],
    moduleGroup: 'RH & Paie',
  },
  {
    id: 'ventes-crm',
    number: '02',
    name: 'Ventes, CRM & Facturation',
    moduleCount: 20,
    summary: 'Pipeline commercial, devis, bons de livraison, factures en Ariary avec TVA 20% et encaissements Mobile Money.',
    modules: ['Pipeline prospects', 'Devis & Bons de commande', 'Facturation Ariary (TVA)', 'MVola · Orange · Airtel Money', 'Relances automatiques', 'Support client'],
    moduleGroup: 'Ventes & CRM',
  },
  {
    id: 'achats-stocks',
    number: '03',
    name: 'Achats, Fournisseurs & Stocks',
    moduleCount: 15,
    summary: 'Demandes d’achat, devis fournisseurs, réceptions, rapprochement factures et suivi multi-entrepôts en temps réel.',
    modules: ['Catalogue SKU multi-dépôts', 'Alertes seuils critiques', 'Commandes fournisseurs', 'Bons de réception', 'Valorisation CUMP / FIFO', 'Inventaires tournants'],
    moduleGroup: 'Achats & Stocks',
  },
  {
    id: 'finance-compta',
    number: '04',
    name: 'Finance & Comptabilité PCG 2005',
    moduleCount: 11,
    summary: 'Plan Comptable Général 2005 Madagascar, journaux auxiliaires, trésorerie multi-banques, actifs et clôture d’exercice.',
    modules: ['Écritures auto ventes/achats', 'Trésorerie banques & caisses', 'Rapprochement Mobile Money', 'Immobilisations', 'Balance & Grand Livre', 'Déclarations TVA / IR'],
    moduleGroup: 'Finance',
  },
  {
    id: 'projets-kanban',
    number: '05',
    name: 'Projets, Sprints & Kanban',
    moduleCount: 9,
    summary: 'Tableaux Kanban, backlog agile, suivi du temps passé, jalons clients et rentabilité par mission.',
    modules: ['Tableaux Kanban collaboratifs', 'Sprints & Backlog', 'Feuilles de temps', 'Jalons & Livrables', 'Charge des équipes', 'Rapports d’avancement'],
    moduleGroup: 'Projets & MEAL',
  },
  {
    id: 'juridique',
    number: '06',
    name: 'Juridique & Conformité',
    moduleCount: 9,
    summary: 'Suivi des contrats commerciaux, échéances NIF/STAT, contentieux, propriété intellectuelle et gouvernance.',
    modules: ['Registre des contrats', 'Alertes de renouvellement', 'Dossiers contentieux', 'Conformité NIF / STAT / RCS', 'Procès-verbaux CA', 'Propriété intellectuelle'],
    moduleGroup: 'Finance & Juridique',
  },
  {
    id: 'pilotage-bi',
    number: '07',
    name: 'Big Data, Pilotage & Prévisions BI',
    moduleCount: 6,
    summary: 'Pipelines CDC temps réel, lakehouse analytique, prévisions de trésorerie 90 jours en Ariary et détection automatique d’anomalies.',
    modules: ['Pipelines CDC bigdata_svc', 'Prévisions cash-flow 90j', 'Simulations embauche IRSA', 'Analyse marges par produit', 'Export comptable PDF/CSV', 'Alertes anomalies'],
    moduleGroup: 'Big Data & BI',
  },
  {
    id: 'logistique-parc',
    number: '08',
    name: 'Logistique & Parc véhicules',
    moduleCount: 5,
    summary: 'Gestion des matériels, prêts internes, suivi kilométrique, entretiens préventifs et dotations carburant.',
    modules: ['Parc automobile & motos', 'Carnets d’entretien', 'Suivi carburant & vignettes', 'Prêts matériel IT', 'Moyens généraux'],
    moduleGroup: 'Logistique',
  },
  {
    id: 'offres-messagerie',
    number: '09',
    name: 'Offres & Messagerie interne',
    moduleCount: 6,
    summary: 'Fiches produits/services unifiées, catalogues tarifaires B2B/B2C et messagerie contextuelle liée aux dossiers.',
    modules: ['Grilles tarifaires MGA', 'Messagerie par facture/projet', 'Modèles e-mails & SMS', 'Notifications validations', 'Partage de devis en ligne', 'Portail client'],
    moduleGroup: 'Ventes & CRM',
  },
  {
    id: 'programme-jeunesse',
    number: '10',
    name: 'Programme Jeunesse & Talents',
    moduleCount: 15,
    summary: 'Gestion des stagiaires, micro-tâches, portefeuilles de primes, retraits Mobile Money et réseau d’ambassadeurs.',
    modules: ['Vivier jeunes talents', 'Missions & Micro-tâches', 'Portefeuilles rémunération', 'Retraits MVola validés', 'Suivi ambassadeurs', 'Certificats de stage'],
    moduleGroup: 'RH & Paie',
  },
  {
    id: 'gouvernance-donnees',
    number: '11',
    name: 'Gouvernance & Qualité données',
    moduleCount: 9,
    summary: 'Contrôles des accès RH, cohérence des données métier et journalisation des actions dans l’espace.',
    modules: ['Gestion des accès RH', 'Contrôle doublons NIF/SKU', 'Journalisation des actions', 'Stockage JSON local', 'Cloisonnement par organisation', 'Export local'],
    moduleGroup: 'Gouvernance des données',
  },
  {
    id: 'admin-rbac',
    number: '12',
    name: 'Administration, RBAC & Audit',
    moduleCount: 8,
    summary: 'Contrôle d’accès granulaire par rôle et action, sessions sécurisées et journal d’audit complet sur chaque écriture.',
    modules: ['Matrice rôles & permissions', 'Journal d’audit horodaté', 'Sessions avec expiration', 'Cloisonnement multi-entreprises', 'Contrôles par ressource/action', 'État de santé API'],
    moduleGroup: 'Administration & RBAC',
  },
  {
    id: 'locations-transport',
    number: '13',
    name: 'Locations & Transport',
    moduleCount: 1,
    summary: 'Catalogue privé de logements et véhicules, disponibilité, contrats de location et demandes de clients inscrits, sans réservation publique.',
    modules: ['Logements et chambres', 'Motos et voitures', 'Tarifs jour / mois / trajet', 'Disponibilités', 'Contrats et demandes clients'],
    moduleGroup: 'Ventes & CRM',
  },
];

export const TARGET_PROFILES = [
  {
    title: 'TPE & Commerces',
    description: 'Devis, factures en Ariary, caisse et trésorerie : remplacez les cahiers papier et classeurs Excel dispersés.',
    scope: 'Ventes · Stock · Trésorerie',
  },
  {
    title: 'PME Structurées',
    description: 'Paie conforme CNaPS/OSTIE/IRSA, RH, achats et comptabilité PCG 2005 réunis dans un ERP modulaire.',
    scope: 'Paie · RH · Achats · Comptabilité',
  },
  {
    title: 'Startups & Agences',
    description: 'Projets Kanban, sprints, suivi du temps et CRM commercial avec droits granulaires dès le premier recrutement.',
    scope: 'Projets · CRM · Équipe',
  },
  {
    title: 'ONG & Associations',
    description: 'Suivi rigoureux des projets bailleurs, dépenses justifiées, équipes terrain en régions et conformité juridique.',
    scope: 'Projets · Notes de frais · Conformité',
  },
  {
    title: 'Indépendants & Cabinets',
    description: 'Clients, missions facturables, temps passé et encaissements Mobile Money depuis l’interface web.',
    scope: 'Clients · Temps · Facturation',
  },
];

export const COMPARISON_ROWS = [
  {
    without: 'Fichiers Excel envoyés par e-mail avec versions contradictoires',
    withMhub: 'Modules ERP réunis dans un même espace de travail',
  },
  {
    without: 'Paie CNaPS, OSTIE et barème IRSA recalculés manuellement chaque mois',
    withMhub: 'Bulletins de paie et déclarations CNaPS/OSTIE/IRSA calculés en un clic',
  },
  {
    without: 'Factures ressaisies deux fois entre la vente et la comptabilité',
    withMhub: 'Écritures PCG 2005 générées automatiquement dès la validation',
  },
  {
    without: 'Congés et achats validés sur papier ou messagerie sans historique',
    withMhub: 'Circuits d’approbation structurés avec notifications et journal d’audit',
  },
  {
    without: 'Tout le monde accède à tout, ou personne n’a les chiffres à jour',
    withMhub: 'Contrôle d’accès RBAC par rôle et tableaux de bord instantanés',
  },
];

export const PRICING_PLANS = [
  {
    id: 'gratuit' as const,
    name: 'Gratuit',
    audience: 'Pour démarrer : ventes, équipe et projets de base',
    monthlyMga: 0,
    annualMga: 0,
    limitLabel: 'Jusqu’à 3 membres',
    highlighted: false,
    cta: 'Commencer gratuitement',
    features: [
      'Clients, devis et facturation Ariary',
      'RH de base : employés, congés, pointage',
      'Projets Kanban et suivi des tâches',
      'Encaissements MVola, Orange & Airtel Money',
    ],
  },
  {
    id: 'pro' as const,
    name: 'Pro',
    audience: 'Pour les équipes : achats, comptabilité, paie et CRM',
    monthlyMga: 49_000,
    annualMga: 39_200,
    limitLabel: 'Jusqu’à 25 membres',
    highlighted: true,
    cta: 'Essayer 7 jours gratuits',
    features: [
      'Tout le plan Gratuit inclus',
      'Paie malgache complète (CNaPS, OSTIE, IRSA)',
      'Achats, fournisseurs et stocks multi-entrepôts',
      'Comptabilité PCG 2005 et rapprochement bancaire',
    ],
  },
  {
    id: 'premium' as const,
    name: 'Premium',
    audience: 'Pour les structures établies : juridique, qualité et BI',
    monthlyMga: 129_000,
    annualMga: 103_200,
    limitLabel: 'Membres illimités',
    highlighted: false,
    cta: 'Activer l’essai Premium',
    features: [
      'Tout le plan Pro inclus',
      'Département juridique, contrats et conformité',
      'Gouvernance des données et audit étendu',
      'Aide à la décision, prévisions et Docker privé',
    ],
  },
];

export const FAQ_ITEMS = [
  {
    q: 'Qu’est-ce que MisainaHUB et pourquoi est-il adapté à Madagascar ?',
    a: 'MisainaHUB est un progiciel de gestion intégré (ERP) modulaire qui réunit paie, RH, facturation en Ariary, comptabilité PCG 2005, achats, stocks, CRM, Big Data, signature de documents et entraide. Les taux CNaPS (1%/13%), OSTIE (1%/5%), FMFP (1%), le barème progressif IRSA et les paiements Mobile Money sont intégrés nativement.',
  },
  {
    q: 'Comment fonctionne l’architecture modulaire de MisainaHUB ?',
    a: 'Les domaines métier sont exécutés dans un gateway monolithique modulaire. Le gateway conserve actuellement les données dans un fichier JSON local, persistant via le volume Docker en environnement Compose. PostgreSQL, Redis et les services séparés présents dans le dépôt ne sont pas utilisés par le gateway.',
  },
  {
    q: 'Quels moyens de paiement sont acceptés pour l’abonnement et les factures clients ?',
    a: 'Vous pouvez régler et encaisser par MVola, Orange Money, Airtel Money, virement bancaire local ou espèces. Aucune carte bancaire internationale n’est requise pour démarrer l’essai Premium de 7 jours.',
  },
  {
    q: 'Comment mes données RH et financières sont-elles sécurisées ?',
    a: 'Chaque organisation dispose d’un cloisonnement strict des données, d’un contrôle d’accès granulaire par rôle (RBAC) sur chaque ressource et d’un journal d’audit horodaté enregistrant toutes les opérations critiques.',
  },
];
