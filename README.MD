# StockLedger

Application de gestion de boutique : caisse, catalogue, ventes, dépenses et
tableau de bord.

## Architecture actuelle

| Couche | Technologie |
|---|---|
| Interface | HTML, CSS et JavaScript natif (ES modules) |
| Authentification et base de données | Supabase Auth et PostgreSQL |
| Ancien backend | Django/DRF dans `backend/` (non utilisé par le frontend Supabase) |

Le frontend utilise directement Supabase. L’accès aux données est limité par
les politiques Row Level Security définies dans `supabase/schema.sql`. Le
backend Django et ses configurations Render sont conservés comme ancien code;
ils ne sont pas un prérequis au nouveau parcours d’authentification.

## Démarrage local

1. Appliquer le schéma `supabase/schema.sql` dans le SQL Editor du projet
   Supabase.
2. Configurer les URL autorisées dans **Authentication → URL Configuration**.
   Ajouter l’URL locale de redirection et le domaine de production réel.
3. Servir le dossier `frontend/` avec un serveur HTTP local; ne pas ouvrir les
   fichiers HTML directement avec `file://`.
4. Ouvrir `login.html` ou `register.html` sur le serveur local.

Les étapes détaillées, y compris Google OAuth et la migration Firebase, sont
dans [`supabase/README.md`](supabase/README.md).

## Sécurité

`frontend/supabase-client.js` contient l’URL du projet et sa clé publishable,
qui est destinée à être utilisée dans le navigateur. La clé publishable ne
remplace pas les politiques RLS. Ne jamais placer une clé `service_role`, une
clé privée Google/Firebase ou un mot de passe PostgreSQL dans le frontend, le
dépôt Git ou un message.

## Fonctionnalités

- Espace boutique avec rôles administrateur et caissier.
- Catalogue et seuils d’alerte de stock.
- Caisse et synchronisation des ventes hors ligne.
- Historique des ventes, dépenses, tableau de bord et export CSV.
- Connexion e-mail/mot de passe et Google OAuth (après configuration du
  fournisseur dans Supabase).
- Récupération du mot de passe par e-mail.
