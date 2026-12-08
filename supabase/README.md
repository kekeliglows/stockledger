# Configuration Supabase de StockLedger

## 1. Créer les tables et activer les protections

Dans le tableau de bord Supabase, ouvrez **SQL Editor**, collez le contenu de
`schema.sql`, puis exécutez-le. Le script crée les tables, les politiques RLS,
le profil/boutique initial pour les nouveaux comptes et la fonction
transactionnelle de création des ventes.

Appliquez le schéma avant d’importer des utilisateurs ou d’autoriser les
inscriptions. Le trigger ne crée pas rétroactivement les profils d’utilisateurs
Auth déjà présents; ceux-ci nécessitent une étape de rapprochement contrôlée.

Vérifiez que RLS est activée sur chaque table applicative. N’ajoutez pas de
politique publique qui autorise `anon` à lire ou modifier les données. Ne
désactivez pas RLS pour contourner une erreur d’accès.

## 2. Régler les URL d’authentification

Dans **Authentication → URL Configuration** :

- définissez **Site URL** sur l’URL de production du frontend;
- ajoutez les URL exactes de développement et de production dans
  **Redirect URLs**;
- autorisez également `reset-password.html?mode=update` sur ces origines.

Les inscriptions, connexions Google et liens de récupération redirigent vers
les pages HTML du frontend. Utilisez un serveur HTTP local et HTTPS en
production.

## 3. Connexion Google

Dans **Authentication → Providers → Google**, activez le fournisseur et
configurez les identifiants OAuth dans Google Cloud. Ajoutez l’URL de rappel
OAuth affichée par Supabase à la configuration Google. Ces identifiants sont
des secrets : gardez-les dans les réglages de fournisseur, jamais dans le
dépôt. La connexion Google ne fonctionnera pas tant que cette configuration
n’est pas terminée.

## 4. Comptes Firebase existants

Cette migration n’est pas exécutée automatiquement par le frontend ou le
schéma. Les sessions Firebase ne sont pas réutilisables par Supabase. Avant
de basculer le site :

1. Faites une sauvegarde des utilisateurs Firebase et des données métier.
2. Suivez la procédure officielle Supabase de migration depuis Firebase Auth
   et vérifiez que les hachages de mot de passe sont compatibles avec la
   méthode d’import choisie. N’exportez ni ne transmettez des mots de passe en
   clair.
3. Si un mot de passe ne peut pas être importé, demandez à l’utilisateur de
   réinitialiser son mot de passe depuis `reset-password.html`.
4. Vérifiez les utilisateurs importés, les rôles et les données de chaque
   boutique avant de rendre le nouveau frontend accessible.

Le trigger de ce schéma crée un nouveau profil administrateur et une boutique
pour chaque utilisateur Auth inséré. Il ne migre pas les anciennes boutiques,
les rôles caissier, le catalogue, les ventes, les dépenses ni les relations
d’équipe. Il ne fait volontairement pas confiance aux métadonnées publiques
pour attribuer un ancien UID Firebase. Si vous migrez des comptes caissier ou
des données, faites le rapprochement dans une étape administrative contrôlée,
avec une sauvegarde et des identifiants privés conservés uniquement dans
l’environnement local sécurisé. Ne déployez pas l’import sans valider les
rôles : les nouveaux comptes reçoivent le rôle administrateur par défaut.

La clé publishable configurée dans le client ne permet pas de réaliser ces
opérations administratives. N’utilisez jamais la clé `service_role` dans le
frontend ou dans Git.

## Vérifications avant production

- Confirmer que le SQL a été appliqué sans erreur et que les politiques RLS
  sont actives.
- Tester inscription, confirmation d’adresse e-mail, connexion et
  réinitialisation de mot de passe.
- Tester Google seulement après configuration du fournisseur.
- Tester la création d’un produit et d’une dépense, une vente avec stock
  suffisant et une vente avec stock insuffisant.
- Vérifier qu’un utilisateur d’une boutique ne peut pas lire les données
  d’une autre boutique.
- Sauvegarder et migrer les anciennes données métier séparément; le schéma
  neuf est vide.
