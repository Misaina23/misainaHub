# MisainaHUB

Plateforme ERP modulaire pour entreprises, ONG et associations à Madagascar. L’interface web expose les modules ERP selon les droits du compte : RH, ventes/CRM, stocks, projets/MEAL, finance, documents, entraide, Big Data et permissions.

L’application Expo distingue deux profils : les employés liés à leur dossier RH accèdent aux fonctions RH personnelles et Documents ; les comptes clients créés par leur organisation accèdent uniquement à leur portail client (offres disponibles, demandes, locations et factures qui leur sont rattachées). Le gateway limite les données mobiles au profil correspondant.

## Architecture actuelle

- `frontend/` : interface React. `frontend/src/App.tsx` relie la page d’accueil, la connexion/création d’espace et l’ERP complet.
- `mobile/` : application React Native avec parcours employé RH/Documents et parcours client isolé.
- `backend/gateway/` : monolithe modulaire qui exécute actuellement les routes métier.
- `backend/shared/store.ts` : stockage JSON local du gateway, avec écriture atomique.
- `backend/database/` et `backend/services/` : schémas PostgreSQL et conteneurs de services préparatoires ; ils ne sont pas encore la source de données du gateway.

Le module **Big Data & BI** combine un profilage statistique hors ligne, l’agent Gemini facultatif, un tableau de bord KPI, des tableaux croisés configurables, des visualisations et une fiche de gouvernance/qualité. L’export Excel produit des feuilles distinctes pour les données nettoyées, le tableau croisé, le tableau de bord, la gouvernance et les données de graphiques ; les en-têtes originaux sont conservés dans la feuille nettoyée.

Le gateway doit fonctionner avec **une seule instance** : le stockage JSON local ne gère pas les écritures concurrentes entre plusieurs instances. Docker persiste le fichier dans le volume `misainahub_data`. Prévoir des sauvegardes de ce volume ; pour un déploiement multi-instance, migrer d’abord le stockage vers PostgreSQL.

## Démarrage local

```bash
npm install
npm run dev
```

Le serveur unifié sert l’interface et l’API sur le port `3000`.

## Administration de MisainaHUB

L’espace propriétaire **MisainaHUB** est initialisé depuis `SUPER_ADMIN_EMAIL`, `SUPER_ADMIN_NAME` et `SUPER_ADMIN_PASSWORD`. Connecte-toi au formulaire habituel de l’entreprise : cet espace a tous les modules ERP et contient l’entrée **Gestion de la plateforme** dans son menu. Elle permet de valider/refuser/suspendre les organisations et de gérer leurs offres, paiements et modules sans ouvrir leurs données métier.

Les nouveaux espaces entreprise/ONG restent en attente jusqu’à leur validation. Suspendre, refuser ou archiver révoque immédiatement leurs sessions ouvertes ; l’archivage conserve les données et peut être réactivé.

### Offres, paiement MVola et échéances

Les forfaits sont mensuels : Essentiel à 50 000 Ar, Pro à 85 000 Ar et Premium à 125 000 Ar. Les membres sont illimités et les domaines métier, dont Locations & Transport et Big Data BI, sont sélectionnables sans supplément. Les niveaux de forfait différencient l’accompagnement, pas l’accès aux domaines. L’essai et l’offre gratuits ne sont plus proposés aux nouvelles inscriptions.

Le parcours d’inscription initie un paiement **MVola sandbox** côté serveur. Les clés `MVOLA_CONSUMER_KEY` et `MVOLA_CONSUMER_SECRET` doivent être configurées uniquement dans l’environnement backend. Le sandbox utilise le numéro payeur `0343500003` et le compte marchand `0343500004`; il ne permet pas l’encaissement réel. `MVOLA_CALLBACK_URL` peut pointer vers `https://<backend>/api/v1/platform/mvola/callback` après enregistrement de l’URL HTTPS dans le portail MVola. Le propriétaire peut aussi vérifier l’état depuis la gestion de la plateforme. Une transaction n’est marquée payée qu’après vérification du statut et des détails auprès de l’API sandbox (montant, devise, référence et numéros); l’activation de l’espace reste soumise à l’approbation du propriétaire. Le gateway utilise le `fetch` natif de Node 22 plutôt que le paquet communautaire `mvola` 1.2.0, dont les dépendances incluent une version vulnérable d’Axios.

Les échéances actives dans les 30 jours ou déjà dépassées génèrent au plus une notification par organisation et par mois, enregistrée dans le stockage persistant et visible uniquement dans l’espace propriétaire. Pour le déploiement Render, définir les identifiants MVola et l’URL HTTPS de callback dans les variables d’environnement du service backend. Ne pas envoyer les secrets dans le frontend ni les committer.

Lors du chargement d’un ancien stockage JSON, l’offre `gratuit` est migrée vers `essentiel`; tout montant nul ou absent est remplacé par le prix catalogue du forfait. Les essais des organisations clientes deviennent « en attente ». Modules et dates d’échéance sont conservés; les organisations restent actives pendant la migration, sans prélèvement ni suspension automatique.

Configurer `SUPER_ADMIN_EMAIL` et `SUPER_ADMIN_PASSWORD` (8 caractères minimum, secret fort et unique) dans l’environnement local ou le fichier `.env` de Compose. `SUPER_ADMIN_NAME`, `PLATFORM_ORGANIZATION_NAME` et `PLATFORM_ORGANIZATION_CITY` sont configurables ; ils ont des valeurs par défaut. Ne jamais committer `.env`. Le compte propriétaire de MisainaHUB est créé une seule fois : changer les variables de mot de passe après création ne réinitialise pas le hash déjà enregistré dans le stockage.

## Démarrage Docker

```bash
docker compose up --build -d
```

Le frontend est accessible sur le port `80` et le gateway sur le port `3000`. Les services PostgreSQL/Redis et les services métier séparés de Compose sont préparatoires ; les données ERP du gateway sont stockées dans `misainahub_data`.

## Déploiement séparé (Vercel + Render)

Le dépôt peut être relié à deux services distincts :

1. **Frontend sur Vercel** : importer le dépôt en gardant le répertoire racine comme répertoire du projet. La configuration `vercel.json` lance `npm run build` et publie `dist/`. Définir la variable `VITE_API_URL` avec l’URL publique HTTPS du service backend Render, sans slash final.
2. **Backend sur Render** : créer un Blueprint depuis `render.yaml`. Le service utilise `backend/` comme répertoire racine, expose `/health` et monte un disque persistant pour les données JSON. Définir `FRONTEND_ORIGIN` avec le domaine HTTPS Vercel (plusieurs origines sont séparées par des virgules), ainsi que `SUPER_ADMIN_EMAIL` et un `SUPER_ADMIN_PASSWORD` fort. `GEMINI_API_KEY` est facultative.

Le disque persistant Render et le service Render correspondant sont payants. Sans disque persistant, les données JSON locales ne doivent pas être considérées comme durables. Garder `.data/`, `node_modules/` et `dist/` hors du dépôt : les dépendances et le build sont installés/générés par la plateforme.

## Application mobile Expo

```bash
cd mobile
npm install
npx expo start
```

L’URL de la passerelle doit être configurée dans l’écran de connexion. Il n’y a volontairement pas d’URL Cloud de développement définie par défaut.
