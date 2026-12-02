# MisainaHUB Mobile Employé

Application compagnon Expo réservée aux comptes employés associés à un dossier RH dans l’espace de leur organisation. À la connexion, la passerelle vérifie ce lien ; un compte sans dossier employé ne peut pas ouvrir de session mobile.

L’application comprend uniquement :

- **RH et congés** : consulter ses informations RH, déposer une demande et, si le rôle le permet, traiter les demandes autorisées.
- **Documents** : consulter les documents qui concernent l’employé, partager un document avec un collègue, en accuser réception ou signer les documents qui lui sont destinés.

Les autres modules ERP — ventes, CRM, stocks, projets, finance, Big Data, entraide et administration — restent accessibles uniquement depuis l’interface web selon les permissions du compte. Le gateway refuse aussi les routes hors périmètre lorsqu’une session mobile est utilisée.

## Lancer en développement (Expo Go)

```bash
cd mobile-expo
npm install
npx expo start
```

Configurez l’URL de la passerelle API dans l’écran de connexion ; aucune URL de développement ou de production n’est intégrée par défaut.

## Générer l’APK Android (EAS Build)

```bash
cd mobile-expo
npm install -g eas-cli
eas login
eas build -p android --profile preview
```

Le profil `preview` dans `eas.json` produit un APK Android installable.
