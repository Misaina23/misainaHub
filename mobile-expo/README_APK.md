# MisainaHUB Mobile Employé & Sécurité (React Native Expo APK)

Application mobile compagnon réservée aux **collaborateurs**, **agents de sécurité / accueil**, **équipes terrain ONG**, **agents d'établissements publics** et **clients/partenaires**, connectée en temps réel à la passerelle API `/api/v1/*` de MisainaHUB.

## Différence Plateforme Web ERP vs APK Mobile

| Fonctionnalité | Plateforme Web ERP | APK Mobile Expo |
|---|---|---|
| Comptabilité PCG 2005, Stocks multi-entrepôts, Big Data IA, Matrice RBAC | Oui (Direction & Admin) | Non (volontairement allégé) |
| **Espace Spécial Sécurité** (Caméra scan Badge / QR Pass Entrée-Sortie) | Matricule / Manuel | **Caméra temps réel (`expo-camera`) + Scan instantané** |
| **Espace Spécial QR Code Employé** (en cas d’oubli du badge physique) | — | **QR Pass dynamique quotidien chiffré `MHQR:...`** |
| **Vie RH & Demandes de Congés** (soumission, statut, paie IRSA, contrats) | Gestion complète RH | **Demande 1-clic, suivi statut, fiche de paie mobile** |
| **Échange de Documents entre Collègues & Téléchargement Admin** | Coffre & Visa Direction | **Partage pair-à-pair, accusé réception, PDF/Imprimable & Signature employé** |
| **Espace Réunions & Notifications** | Audit & Agenda | **Convocations, RSVP, lien visio & notifications push/boîte** |
| **Espace Spécial Adaptatif** (`ONG`, `Public`, `Entreprise`, `Client`) | Tous modules | **Interface simplifiée ciblée terrain / agent / client** |

## Lancer en développement (Expo Go)

```bash
cd mobile-expo
npm install
npx expo start
```

## Générer l'APK Android (EAS Build)

```bash
cd mobile-expo
npm install -g eas-cli
eas login
eas build -p android --profile preview
```

Le profil `preview` dans `eas.json` est déjà configuré avec `"buildType": "apk"` pour produire directement un fichier `.apk` installable sur Android.
