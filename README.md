# BUSINESS CENTER API — version 2

## Contenu
- `src/server.js` : serveur Express complet.
- `db/schema.sql` : structure PostgreSQL de base compatible avec les routes incluses.
- `package.json` : dépendances et commandes.
- `.env.example` : variables à configurer.

## Installation
1. Installer Node.js 20 ou supérieur.
2. Dans le dossier du projet : `npm install`
3. Créer une base PostgreSQL et exécuter `db/schema.sql`.
4. Copier `.env.example` vers `.env` et renseigner les vraies valeurs.
5. Démarrer : `npm start`

## Déploiement Render
- Runtime : Node
- Build command : `npm install`
- Start command : `npm start`
- Ajouter les variables d'environnement dans Render.
- `DATABASE_URL` : URL PostgreSQL Render.
- `JWT_SECRET` : chaîne secrète aléatoire d'au moins 32 caractères.
- `FRONTEND_ORIGIN` : URL exacte du frontend.
- Ne jamais téléverser `.env` ou publier les clés.

## Routes principales
- `GET /api/health`
- `POST /api/auth/register`
- `POST /api/auth/login`
- `GET /api/auth/me`
- `GET /api/products`
- `POST /api/products` (vendeur/admin)
- `PATCH /api/products/:id` (propriétaire/admin)
- `POST /api/orders`
- `GET /api/orders/mine`
- `GET /api/payments/checkout/:orderId`
- `POST /api/yala/chat`
- `GET /api/whatsapp/webhook` (vérification Meta)
- `POST /api/whatsapp/webhook`
- `GET /api/admin/overview` (admin)

## Points importants avant production
- La commission appliquée lors de la création d'une commande est de 40 % plateforme / 60 % vendeur.
- Le lien Chariow est une destination de paiement externe. Une redirection ou une commande créée ne prouve jamais qu'un paiement est réussi. Ne passez une commande à `paid` qu'après une notification fournisseur authentifiée et vérifiée.
- Le webhook WhatsApp reçoit les événements Meta et valide la signature si `META_APP_SECRET` est configuré. Le traitement automatique et l'envoi de réponse WhatsApp doivent être finalisés avec les identifiants Meta valides.
- YALA AI nécessite `OPENAI_API_KEY`. Le point d'accès web répond avec l'API OpenAI, mais la liaison conversationnelle complète WhatsApp (appel YALA puis envoi Graph API) doit être raccordée au compte Meta.
- Ce paquet ne contient aucune clé secrète ni identifiant de compte.
- Tester les flux dans un environnement de préproduction avant toute mise en production.
