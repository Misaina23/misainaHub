import { PLATFORM_PLANS } from '../../../shared/platformPlans.ts';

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
    moduleCount: 6,
    summary: 'Dossiers employés, contrats, congés, présences, éléments de paie calculés selon les informations saisies et historique RH.',
    modules: ['Dossiers employés', 'Calcul indicatif de paie', 'Congés & soldes', 'Pointage et présences', 'Contrats et matériel affecté', 'Formations'],
    moduleGroup: 'RH & Paie',
  },
  {
    id: 'ventes-crm',
    number: '02',
    name: 'Ventes, CRM & Facturation',
    moduleCount: 6,
    summary: 'Pipeline prospects, devis, factures en Ariary avec TVA 20%, déclaration de paiements clients et suivi des demandes.',
    modules: ['Pipeline prospects', 'Devis proforma', 'Facturation Ariary (TVA)', 'Déclaration et validation des paiements', 'Rapprochement de relevé CSV', 'Demandes clients inscrits'],
    moduleGroup: 'Ventes & CRM',
  },
  {
    id: 'achats-stocks',
    number: '03',
    name: 'Achats, Fournisseurs & Stocks',
    moduleCount: 7,
    summary: 'Catalogue SKU sur trois dépôts, commandes fournisseurs, réceptions partielles tracées et rapprochement exact des factures avant création d’une dépense engagée.',
    modules: ['Catalogue SKU sur trois dépôts', 'Alertes de stock bas', 'Bons de commande fournisseurs', 'Réceptions partielles et mouvements tracés', 'Coûts d’achat par ligne', 'Rapprochement exact facture / commande reçue', 'Création d’une dépense engagée après rapprochement'],
    moduleGroup: 'Achats & Stocks',
  },
  {
    id: 'finance-compta',
    number: '04',
    name: 'Finance, Subventions & Juridique',
    moduleCount: 6,
    summary: 'Suivi opérationnel des financements et dépenses en Ariary, exports CSV, budgets par bailleur/projet, registre de contrats, journal d’audit et échéances NIF/STAT.',
    modules: ['Financements reçus et engagés', 'Dépenses par bailleur et projet', 'Export CSV des données enregistrées', 'Registre des contrats et renouvellements', 'Échéances NIF / STAT', 'Journal d’audit'],
    moduleGroup: 'Finance',
  },
  {
    id: 'projets-kanban',
    number: '05',
    name: 'Projets, MEAL & Kanban',
    moduleCount: 6,
    summary: 'Projets MEAL, activités Kanban, saisie du temps passé, jalons/livrables, suivi budgétaire et estimation du net connu à partir des données saisies.',
    modules: ['Projets et activités MEAL', 'Tableau Kanban terrain', 'Temps passé et coût horaire indicatif', 'Jalons et dates de livraison', 'Budget et dépenses liées', 'Rapports d’avancement'],
    moduleGroup: 'Projets & MEAL',
  },
  {
    id: 'juridique',
    number: '06',
    name: 'Juridique & Conformité',
    moduleCount: 4,
    summary: 'Registre des contrats et conventions, suivi de leur statut, échéances NIF/STAT saisies par l’organisation et journal d’audit.',
    modules: ['Registre des contrats', 'Statut et dates des contrats', 'Échéances NIF / STAT saisies manuellement', 'Journal d’audit des modifications'],
    moduleGroup: 'Finance & Juridique',
  },
  {
    id: 'pilotage-bi',
    number: '07',
    name: 'Big Data, Pilotage & Prévisions BI',
    moduleCount: 6,
    summary: 'Indicateurs calculés sur vos factures, effectifs, stocks et engagements, scénario de flux connus à 90 jours et analyses de fichiers Excel/CSV.',
    modules: ['Factures réglées et créances', 'Masse salariale & engagements', 'Scénario de flux connus à 90 jours', 'Alertes factures en retard et seuils de stock', 'Tableaux croisés et graphiques', 'Import, contrôle qualité et export Excel/CSV'],
    moduleGroup: 'Big Data & BI',
  },
  {
    id: 'offres-messagerie',
    number: '08',
    name: 'Notifications & Documents',
    moduleCount: 4,
    summary: 'Notifications internes et échanges documentaires rattachés aux activités de l’organisation.',
    modules: ['Notifications d’activité', 'Échange de documents', 'Circuits de visa', 'Demandes via espace client'],
    moduleGroup: 'Ventes & CRM',
  },
  {
    id: 'programme-jeunesse',
    number: '09',
    name: 'Formations & Entraide',
    moduleCount: 4,
    summary: 'Organisation de formations, inscriptions, présence et programmes de dons/dotations liés aux projets.',
    modules: ['Catalogue de formations', 'Inscriptions et présence', 'Programmes de dons et dotations', 'Lien avec projets et indicateurs MEAL'],
    moduleGroup: 'Entraide & Formation',
  },
  {
    id: 'gouvernance-donnees',
    number: '10',
    name: 'Gouvernance & Qualité données',
    moduleCount: 4,
    summary: 'Contrôle des accès par rôle, journalisation des actions et isolation des espaces organisationnels.',
    modules: ['Permissions par rôle et action', 'Journal d’audit', 'Isolation par organisation', 'Contrôles de cohérence ciblés'],
    moduleGroup: 'Gouvernance des données',
  },
  {
    id: 'admin-rbac',
    number: '11',
    name: 'Administration, RBAC & Audit',
    moduleCount: 6,
    summary: 'Contrôle d’accès granulaire par rôle et action, sessions avec expiration et journalisation des actions consignées.',
    modules: ['Matrice rôles & permissions', 'Journal d’audit horodaté', 'Sessions avec expiration', 'Cloisonnement multi-entreprises', 'Contrôles par ressource/action', 'État de santé API'],
    moduleGroup: 'Administration & RBAC',
  },
  {
    id: 'locations-transport',
    number: '12',
    name: 'Locations & Transport',
    moduleCount: 5,
    summary: 'Catalogue privé de logements et véhicules, disponibilité, contrats de location et demandes de clients inscrits, sans réservation publique.',
    modules: ['Logements et chambres', 'Motos et voitures', 'Tarifs jour / mois / trajet', 'Disponibilités', 'Contrats et demandes clients'],
    moduleGroup: 'Ventes & CRM',
  },
];

export const TARGET_PROFILES = [
  {
    title: 'TPE & Commerces',
    description: 'Prospects, devis proforma, factures en Ariary et paiements clients déclarés dans votre espace.',
    scope: 'CRM · Devis · Facturation',
  },
  {
    title: 'PME Structurées',
    description: 'Dossiers RH, demandes de congés, calcul de paie indicatif et suivi des équipes.',
    scope: 'Paie · RH · Équipe',
  },
  {
    title: 'Startups & Agences',
    description: 'Projets MEAL, tableau Kanban, saisie du temps passé et jalons de livraison.',
    scope: 'Projets · CRM · Équipe',
  },
  {
    title: 'ONG & Associations',
    description: 'Suivi de projets, indicateurs, rapports MEAL, financements, dépenses et échéances administratives.',
    scope: 'Projets · MEAL · Financements',
  },
  {
    title: 'Indépendants & Cabinets',
    description: 'Prospects, devis, factures et déclarations de paiements clients dans un espace web.',
    scope: 'CRM · Devis · Facturation',
  },
];

export const COMPARISON_ROWS = [
  {
    without: 'Fichiers Excel envoyés par e-mail avec versions contradictoires',
    withMhub: 'Modules ERP réunis dans un même espace de travail',
  },
  {
    without: 'Paie CNaPS, OSTIE et barème IRSA recalculés manuellement chaque mois',
    withMhub: 'Calcul indicatif des bulletins à partir des informations saisies',
  },
  {
    without: 'Factures et paiements suivis dans des fichiers séparés',
    withMhub: 'Factures, paiements déclarés et statuts suivis dans le module Ventes',
  },
  {
    without: 'Congés et achats validés sur papier ou messagerie sans historique',
    withMhub: 'Demandes et validations suivies avec journal d’audit',
  },
  {
    without: 'Tout le monde accède à tout, ou personne n’a les chiffres à jour',
    withMhub: 'Contrôle d’accès RBAC par rôle et tableaux de bord instantanés',
  },
];

export const PRICING_PLANS = PLATFORM_PLANS;

export const FAQ_ITEMS = [
  {
    q: 'Qu’est-ce que MisainaHUB et pourquoi est-il adapté à Madagascar ?',
    a: 'MisainaHUB est un espace ERP modulaire pour suivre les dossiers RH, calculer des éléments de paie à partir des informations saisies, gérer des factures en Ariary, des stocks, des projets MEAL, des financements et des documents. Les paiements Mobile Money déclarés par les clients nécessitent une validation par l’organisation ; le rapprochement de relevé se fait par import CSV.',
  },
  {
    q: 'Comment fonctionne l’architecture modulaire de MisainaHUB ?',
    a: 'Les domaines métier sont exécutés dans un gateway monolithique modulaire. Le gateway conserve actuellement les données dans un fichier JSON local, persistant via le volume Docker en environnement Compose. PostgreSQL, Redis et les services séparés présents dans le dépôt ne sont pas utilisés par le gateway.',
  },
  {
    q: 'Quels moyens de paiement sont acceptés pour l’abonnement et les factures clients ?',
    a: 'Le paiement d’abonnement est actuellement en phase d’intégration MVola sandbox et reste en attente de vérification par le propriétaire MisainaHUB. Les autres moyens de paiement peuvent être utilisés pour les opérations de facturation de votre organisation.',
  },
  {
    q: 'Comment mes données RH et financières sont-elles sécurisées ?',
    a: 'Chaque organisation dispose d’un cloisonnement strict des données, d’un contrôle d’accès granulaire par rôle (RBAC) sur chaque ressource et d’un journal d’audit horodaté enregistrant toutes les opérations critiques.',
  },
];
