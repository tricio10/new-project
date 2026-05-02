# Mise en ligne gratuite

## 1. Creer la base Supabase

1. Creer un compte sur Supabase.
2. Creer un nouveau projet.
3. Ouvrir `SQL Editor`.
4. Coller puis executer le contenu de `supabase-schema.sql`.
5. Aller dans `Authentication > Users`.
6. Creer l'utilisateur admin du commercant avec email + mot de passe.
7. Aller dans `Project Settings > API`.
8. Copier :
   - `Project URL`
   - `anon public key`

## 2. Configurer le site

Deux options :

### Option A depuis l'interface

1. Ouvrir le site.
2. Aller dans `Commercant > Parametres`.
3. Coller l'URL Supabase et la cle publique anon.
4. Enregistrer.
5. Cliquer sur `Synchroniser maintenant`.

### Option B avant hebergement

Modifier `config.js` :

```js
window.SHOP_CONFIG = {
  supabaseUrl: "https://votre-projet.supabase.co",
  supabaseAnonKey: "votre-cle-anon",
};
```

## 3. Publier gratuitement

### Netlify

1. Aller sur Netlify.
2. Creer un nouveau site.
3. Glisser-deposer le dossier du projet, ou connecter un depot GitHub.
4. Le site est statique, il n'y a pas de commande de build.

### Vercel

1. Aller sur Vercel.
2. Importer le dossier depuis GitHub.
3. Framework : `Other`.
4. Build command : laisser vide.
5. Output directory : `.`.

## 4. Connexion commercant en ligne

Sur la page `Commercant`, renseigner :

- Email Supabase admin.
- Mot de passe Supabase admin.

Les clients n'ont pas besoin de compte.

## Note de securite

Le mot de passe local `admin123` sert seulement pour tester sans Supabase. En production, utilisez la connexion Supabase Auth avec les policies du fichier SQL.
