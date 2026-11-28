# BUSINESS CENTER — API v2 (socle connecté PostgreSQL)

Ce dossier est un socle de développement. Il n'est pas encore déployé et ne constitue pas une plateforme prête à encaisser de vrais paiements.

## Prérequis
- Node.js 20+
- PostgreSQL 14+
- Une base vide nommée `business_center`

## Installation
1. Créer la base PostgreSQL `business_center`.
2. Exécuter `db/schema.sql` dans cette base.
3. Copier `.env.example` vers `.env` et renseigner `DATABASE_URL`, `JWT_SECRET` (32 caractères aléatoires minimum) et `FRONTEND_ORIGIN`.
4. `npm install`
5. `npm run dev` (développement) ou `npm start`.
6. Tester `GET http://localhost:4000/api/health` : le résultat doit indiquer `database: connected`.

## Routes incluses
- `POST /api/auth/register`, `POST /api/auth/login`
- `GET /api/products`
- `POST /api/vendor/apply`
- `GET /api/vendor/dashboard`, `GET /api/vendor/products`, `POST /api/vendor/products`
- `GET /api/admin/dashboard`, `GET /api/admin/review-queue`
- `POST /api/admin/vendors/:id/approve`, `POST /api/admin/products/:id/approve`

Les routes privées utilisent `Authorization: Bearer <token>`. L'administrateur ne peut pas être créé par inscription publique : créer son compte via une procédure d'administration sécurisée, puis attribuer `role='admin'` en base. Ne jamais exposer les identifiants SQL ou le secret JWT dans le navigateur.

## Important avant production
- Configurer vérification e-mail/téléphone et récupération de compte.
- Créer une interface de gestion des rôles admin, MFA et audit renforcé.
- Ajouter stockage objet privé, analyse antivirus et téléchargements signés.
- Intégrer un prestataire de paiement avec webhooks signés et idempotents. Aucun paiement réel n'est actif dans ce socle.
- Compléter commandes, remboursements, retraits, rapprochement et ledger financier avant de manipuler de l'argent.
- Définir contractuellement l'assiette de commission 60/40 (frais, taxes, coupons, remboursements).
- Ajouter tests automatisés, sauvegardes, supervision, HTTPS, WAF et revue de sécurité.
