# MisainaHUB Mobile Employé

Application compagnon Expo destinée aux comptes employés associés à un dossier RH et aux comptes clients explicitement créés par leur organisation. À la connexion, la passerelle vérifie le lien avec le dossier employé ou le rôle client ; les autres rôles ne peuvent pas ouvrir de session mobile.

L’application comprend uniquement :

- **RH et congés** : consulter ses informations RH, déposer une demande et, si le rôle le permet, traiter les demandes autorisées.
- **Documents** : consulter les documents qui concernent l’employé, partager un document avec un collègue, en accuser réception ou signer les documents qui lui sont destinés.
- **Espace client** : consulter les factures et offres de logement/transport, soumettre une demande et déclarer un paiement pour vérification.

Les autres modules ERP — ventes de l’organisation, CRM, stocks, projets, finance, Big Data, entraide et administration — restent accessibles uniquement depuis l’interface web selon les permissions du compte. Les clients ne voient que leur espace privé. La passerelle refuse aussi les routes hors périmètre lorsqu’une session mobile est utilisée.

## Lancer en développement (Expo Go)

```bash
cd mobile
npm install
npx expo start
```

Configurez l’URL de la passerelle API dans l’écran de connexion ; aucune URL de développement ou de production n’est intégrée par défaut.

## Générer l’APK Android (EAS Build)

```bash
cd mobile
npm install -g eas-cli
eas login
eas build -p android --profile preview
```

Le profil `preview` dans `eas.json` produit un APK Android installable.
