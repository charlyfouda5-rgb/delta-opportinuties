# Mise en ligne : GitHub → Neon → Vercel

1. **GitHub** : dépôt privé ; envoyer le contenu de ce dossier à la racine (jamais de fichier `.env`).
2. **Neon** : créer un projet, copier la chaîne de connexion (`sslmode=require`) = `DATABASE_URL`. Ne rien taper dans le SQL Editor : les tables se créent seules.
3. **Vercel** : importer le dépôt, Root Directory vide, Preset **Other**, aucune commande de build. Ajouter les 6 variables (voir README), puis Deploy. Après modification d'une variable : Redeploy.
4. **Vérifier** : ouvrir l'adresse Vercel, se connecter avec `SUPER_ADMIN_EMAIL` / `SUPER_ADMIN_PASSWORD`. Utiliser HTTPS (caméra du selfie).

## Notifications push (V7)
1. En local : `npx web-push generate-vapid-keys`.
2. Dans Vercel > Settings > Environment Variables : VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT (mailto:votre-adresse).
3. Redéployer (le paquet `web-push` s'installe via package.json).
