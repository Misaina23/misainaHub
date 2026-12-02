# MisainaHUB

Plateforme ERP modulaire pour entreprises, ONG et associations à Madagascar. L’interface web expose les modules ERP selon les droits du compte : RH, ventes/CRM, stocks, projets/MEAL, finance, documents, entraide, Big Data et permissions.

L’application Expo est un espace compagnon **réservé aux comptes liés à un dossier employé**. Elle ne contient que les fonctions RH personnelles et Documents. Le gateway refuse les sessions mobiles sur les autres routes API et renvoie des données RH/documents limitées à l’employé ou à son rôle RH autorisé.

## Architecture actuelle

- `frontend/` : interface React. `frontend/src/App.tsx` relie la page d’accueil, la connexion/création d’espace et l’ERP complet.
- `mobile-expo/` : application React Native réservée aux employés liés à leur dossier RH.
- `backend/gateway/` : monolithe modulaire qui exécute actuellement les routes métier.
- `backend/shared/store.ts` : stockage JSON local du gateway, avec écriture atomique.
- `backend/database/` et `backend/services/` : schémas PostgreSQL et conteneurs de services préparatoires ; ils ne sont pas encore la source de données du gateway.

Le gateway doit fonctionner avec **une seule instance** : le stockage JSON local ne gère pas les écritures concurrentes entre plusieurs instances. Docker persiste le fichier dans le volume `misainahub_data`. Prévoir des sauvegardes de ce volume ; pour un déploiement multi-instance, migrer d’abord le stockage vers PostgreSQL.

## Démarrage local

```bash
npm install
npm run dev
```

Le serveur unifié sert l’interface et l’API sur le port `3000`.

## Démarrage Docker

```bash
docker compose up --build -d
```

Le frontend est accessible sur le port `80` et le gateway sur le port `3000`. Les services PostgreSQL/Redis et les services métier séparés de Compose sont préparatoires ; les données ERP du gateway sont stockées dans `misainahub_data`.

## Application mobile Expo

```bash
cd mobile-expo
npm install
npx expo start
```

L’URL de la passerelle doit être configurée dans l’écran de connexion. Il n’y a volontairement pas d’URL Cloud de développement définie par défaut.
