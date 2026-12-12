# DELTA OPPORTUNITIES — production

Plateforme d'opportunités et de compétences (Vercel + Neon). Aucun mode démonstration : `/` ouvre directement l'application.

## Fichiers
- `index.html` + `prod.js` : application (navigateur)
- `api/index.js` : API unique (Vercel Functions + Neon) ; tables et super administrateur créés au premier appel
- `sw.js`, `manifest.webmanifest`, `assets/` : installation sur téléphone (PWA)
- `vercel.json`, `package.json`, `.env.example`

## Comptes
Super administrateur (créé depuis les variables Vercel), Organisation, Candidat. Toute inscription (500 FCFA, selfie, numéro Orange Money / MTN MoMo) est validée par le super administrateur dans l'onglet **Demandes**, après vérification du transfert réel dans son compte marchand.

## Variables d'environnement (Vercel)
`DATABASE_URL`, `SESSION_SECRET` (32+ caractères), `SUPER_ADMIN_EMAIL`, `SUPER_ADMIN_PASSWORD` (8+). `ORANGE_MONEY_RECEIVER` et `MTN_MONEY_RECEIVER` sont facultatives : les numéros se modifient ensuite dans l'application (super administrateur > Paramètres et exports).

## Fonctions (toutes internes à la plateforme)
- **Mots de passe** : changement par chaque utilisateur (🔑) ; « Mot de passe oublié ? » transmet une demande au super administrateur, qui génère un mot de passe temporaire à communiquer à l'utilisateur (changement obligatoire à la première connexion).
- **Protection de connexion** : 5 échecs = identifiant bloqué 15 minutes ; déblocage possible dans Comptes.
- **Messagerie interne** : super administrateur ↔ tous ; organisation ↔ candidats ayant postulé ; candidat ↔ organisations où il a postulé.
- **Validité des comptes** : durée réglable (12 mois par défaut), renouvellement par le super administrateur ; un compte expiré ne garde que la messagerie.
- **Signalements d'annonces** par les candidats, traités dans l'onglet Signalements.
- **Alertes candidat** (mot-clé, type, pays) : notification à chaque nouvelle annonce correspondante.
- **Documents candidat** (PDF, PNG, JPEG, Word ; 1 Mo, 10 fichiers) joints aux candidatures.
- **Statistiques par annonce** (vues, candidatures, favoris) pour les organisations.
- **Exports CSV** (comptes, revenus, annonces, candidatures) et sauvegarde JSON ; **journal** des actions du super administrateur.

## Limites actuelles
Paiement non automatique ; pas d'envoi d'e-mail/SMS (volontaire : tout reste dans la plateforme). Les documents sont stockés dans la base Neon (surveillez l'espace utilisé). Les comptes créés avant la fonction de validité n'expirent pas (renouvelables depuis Comptes).

## Extension V5 — écosystème complet (talents, entreprises, organisations, formateurs)
Tout ce qui précède est conservé ; `api/ext.js` (serveur) et `ext.js` (navigateur) s'y ajoutent. Les nouvelles tables se créent seules au premier appel.

- **7 rôles** : Super administrateur, Administrateur (demandes, comptes, annonces, signalements ; pas de paramètres ni paiements), Candidat, Entreprise, Organisation, Formateur, Évaluateur. Admin, formateur et évaluateur sont créés par le super administrateur (onglet **Équipe**, mot de passe temporaire à changer à la première connexion) ; entreprise, organisation et candidat s'inscrivent comme avant (validation par le super administrateur).
- **Candidat** : recommandations (correspondance compétences/offres en %), lacunes + formations et tests conseillés, tests, formations avec progression (la compétence monte de niveau), CV imprimable/PDF, entretiens, carrière après recrutement, classement.
- **Entreprise** : classement automatique des candidats (poids compétences/tests/profil réglables), étapes de recrutement, entretiens planifiés, recherche de talents, tests techniques et comportementaux, collaborateurs recrutés, évaluations de performance avec besoins en formation.
- **Organisation et entreprise** : réseau de partenaires, fournisseurs, prestataires et financements (publier, rechercher, « je suis intéressé »).
- **Formateur / Évaluateur** : formations, exercices, examens (QCM), résultats, suivi des apprenants.
- **Tableaux de bord** par rôle, notifications automatiques.

Limites : tests en QCM uniquement ; pas de paiement ni d'e-mail automatiques ; messagerie des nouveaux rôles limitée au super administrateur.

## Extension V6
- **Super administrateur** : onglet **Conversations** (historique de toutes les conversations de tous les utilisateurs, recherche, lecture ; chaque consultation est journalisée) et **Journal étendu** + sauvegarde JSON.
- **Messagerie** ouverte aux administrateurs (tous), formateurs (leurs apprenants), évaluateurs (candidats évalués) et candidats (leurs formateurs/évaluateurs).
- **Tests** avec durée limitée (compte à rebours, contrôle serveur) ; **attestations** délivrées par formateur/évaluateur avec code vérifiable.
- **Graphiques** dans chaque tableau de bord ; **fiche candidat** (profil, tests, candidatures, documents joints, notes internes) ; **notation des entretiens** ; **objectifs de carrière** avec rappel de retard.
- **Journal** de toutes les actions d'écriture des nouveaux modules (visible super administrateur et administrateur) ; **pagination** (25 par page) ; sauvegarde JSON.
Non inclus : questions ouvertes corrigées à la main, modèles d'annonces, dossiers de financement, stockage externe des fichiers (service tiers), traduction anglaise complète.

## V6.1
Le super administrateur dispose de toutes les fonctions d'évaluateur : création de tests, examens et exercices, résultats de tous les candidats, classement, délivrance d'attestations (avec code vérifiable). Les comptes administrateur et évaluateur deviennent facultatifs.

## V7
- **Rôles masqués** : administrateur, formateur et évaluateur n'apparaissent pas sur le portail tant que le super administrateur ne les a pas créés/autorisés (onglet Équipe). En attendant, le super administrateur exerce leurs fonctions (tests, résultats, classement, attestations, formations, apprenants).
- **Géolocalisation obligatoire** à la connexion (et en session, ping toutes les 5 min) pour tous sauf le super administrateur, qui consulte les positions et l'historique de chaque utilisateur (onglet Géolocalisation).
- **Pays** : choix du pays avec drapeau et indicatif à l'inscription.
- **Comptes multiples** : un même numéro peut avoir un compte de chaque type (candidat, organisation, entreprise, …) après acceptation par le super administrateur ; un second compte du même type est refusé et signalé au super administrateur. À la connexion, la carte de rôle choisie détermine le compte.
- **Gestion des comptes** (super administrateur) : activer, suspendre, supprimer, initialiser (le numéro redevient neuf).
- **Notifications push** : à activer par l'utilisateur ; alerte avec le logo même application fermée, un clic ouvre le portail. Nécessite les variables VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT (générer : `npx web-push generate-vapid-keys`) ; sur iPhone, installer d'abord l'application sur l'écran d'accueil.
- **Analyses** : nouvel onglet de graphiques (histogrammes, courbes, anneaux) pour chaque rôle, en plus du Pilotage.
Non inclus : e-mail/SMS externes (exclus), questions ouvertes, modèles d'annonces, dossiers de financement, stockage externe des fichiers, traduction anglaise complète.

## V8
- **Sonnerie** : le destinataire d'un message entend une sonnerie (et vibration) ; fonctionne aussi via la notification push quand l'application est ouverte. Le son s'active après le premier clic de l'utilisateur (règle des navigateurs).
- **Inscription sans paiement immédiat** : « Votre demande est soumise au traitement du super administrateur, veuillez vous connecter ultérieurement. »
- **Approbation** : en acceptant, le super administrateur saisit le **montant de l'abonnement**. À sa connexion (numéro + mot de passe), l'utilisateur voit « Félicitations ! Votre demande a été approuvée » avec le montant exact → OK → vérification de la création du compte → saisie du numéro, de l'e-mail et du mot de passe → Se connecter → (géolocalisation demandée si absente) → espace avec message de bienvenue.

## V9
- **Publications du super administrateur** (onglet Publications) : recrutement, information, bourse, document, autre ; texte, photo, lien (documents, bourses, formulaires…), choix de l'audience (candidats, organisations, entreprises). Notification et push envoyés à l'audience.
- **Actualités** (onglet des candidats et des organisations/entreprises) : lecture des publications et bouton « Écrire au super administrateur » ouvrant la messagerie.
- **Moyens de paiement** : en plus d'Orange Money et MTN Mobile Money, liste déroulante (Wave, Moov Money, Airtel Money, M-Pesa, Western Union, PayPal, virement, etc.) avec numéro et titulaire ; visibles dans l'écran d'approbation et dans Actualités.

## V10
- **Messagerie ouverte à tous** : tout utilisateur actif peut écrire à n'importe quel autre (recherche par nom dans Messages).
- **Photos de profil** : chaque utilisateur choisit, change ou supprime sa photo (onglet Ma photo) ; elle s'affiche dans les conversations et les listes. Sans photo : initiales.
- **Messages vocaux** : bouton 🎤 dans une conversation (60 s max), lecture par le destinataire dans son espace ; sonnerie et notification comme pour un message.
- **Super administrateur** : historique détaillé de toutes les conversations (filtre par utilisateur, recherche dans le contenu, nombre de messages et de vocaux, dates, lu/non lu, lecture des vocaux), chaque consultation journalisée.

## V11
- **Inscription** : champ « Frais d'inscription à payer : 500 FCFA », équivalent automatique dans la devise du pays choisi (taux du jour via open.er-api.com, taux indicatifs de secours), choix d'une autre devise et mini-convertisseur. L'équivalent s'affiche aussi dans l'écran « Félicitations ».
- **Mots de passe** : œil pour afficher/masquer chaque champ (mot de passe et confirmation).
- **Saisie propre** : plus de suggestions/enregistrement de mots de passe du navigateur (autocomplete désactivé, champs masqués par style plutôt que par type password, gestionnaires de mots de passe ignorés).
- **Ouverture des espaces** : correction du type « entreprise » à la création du compte (onglets Entreprise corrects), vérification « Espace prêt » dans l'écran d'approbation, guide d'accueil dans le tableau de bord (photo, notifications, premières actions par rôle).

## V12
- **Connexion à chaque ouverture** : la session n'est plus mémorisée ; à chaque ouverture (ou rechargement) de l'application, l'utilisateur ressaisit téléphone ou e-mail + mot de passe puis appuie sur « Se connecter » ; la géolocalisation est demandée (sauf super administrateur), puis l'espace s'ouvre.
- **« Identifiants incorrects »** (en rouge) pour des identifiants faux **ou** un compte non encore autorisé par le super administrateur.
- **Suppression de l'historique** (super administrateur, onglets Conversations et Journal étendu) : messages (texte et vocaux), notifications, géolocalisation, journaux, ou tout, avec confirmation ; définitif.
- **Plus de suggestions d'utilisateurs** : la messagerie n'affiche aucune liste d'utilisateurs ; un destinataire ne s'affiche qu'après une recherche par nom (2 lettres minimum).
- **Plus de suggestion de mot de passe enregistré** (fenêtre Google/Chrome) sur les écrans de connexion : champs non reconnus comme identifiant/mot de passe par le navigateur.
