# Boutique WhatsApp

Site e-commerce simple pour un commercant qui veut publier des produits, gerer les categories et recevoir les commandes sur WhatsApp.

## Fonctionnalites

- Catalogue client avec recherche, categories et filtre "en stock".
- Page detail produit.
- Panier avec modification des quantites.
- Commande WhatsApp avec message pre-rempli.
- Espace commercant protege par mot de passe.
- Gestion des produits, categories, stock, visibilite et produits mis en avant.
- Parametres boutique : nom, slogan, description, devise, numero WhatsApp.
- Sauvegarde locale via `localStorage`.
- Synchronisation Supabase optionnelle pour une mise en ligne multi-appareils.
- Connexion commercant locale pour demo, ou Supabase Auth pour la production.

## Lancer le site

Ouvrir `index.html` dans un navigateur.

## Connexion commercant

Mot de passe de demo : `admin123`

Le mot de passe est modifiable dans `Commercant > Parametres`.

## Hebergement gratuit conseille

Cette version peut etre hebergee gratuitement sur Vercel, Netlify ou Render Static Sites.

Consultez `DEPLOYMENT.md` pour les etapes completes.

Pour une version connectee au cloud, la prochaine etape recommandee est Supabase :

- table `shop_settings`
- table `categories`
- table `products`
- stockage des images dans Supabase Storage
- authentification du commercant avec Supabase Auth

Le fichier `supabase-schema.sql` contient le schema et les policies RLS a executer dans Supabase.

## Note importante

Le mode local reste disponible pour tester rapidement. Pour une vraie mise en production multi-appareils, configurez Supabase puis connectez-vous avec un utilisateur Supabase Auth.
