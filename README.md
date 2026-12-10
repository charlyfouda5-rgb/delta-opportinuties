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
