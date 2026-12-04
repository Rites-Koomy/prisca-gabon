# Prisca Biyogo, secrétaire de séance

Démo en direct de Prisca, l'assistante de direction IA de Timmy : elle écoute une réunion, distingue les voix, rédige le compte-rendu décisionnel et l'envoie à chaque participant.

## 1. Les comptes et clés à créer

| Service | Pour quoi | Où |
|---|---|---|
| Anthropic (Claude) | rédiger le compte-rendu | console.anthropic.com → ajouter 10 € de crédit → API Keys |
| Deepgram | transcrire et distinguer les voix | console.deepgram.com → crédit offert à l'inscription → API Keys (rôle Member minimum) |
| Resend **ou** Brevo | envoyer les emails | resend.com (domaine prisca-timmy.app à vérifier) ou brevo.com (adresse d'envoi à confirmer) |
| ElevenLabs (facultatif) | voix naturelle | elevenlabs.io → choisir une voix féminine française → API Keys |
| Cloudflare | héberger la page | ton compte existant |
| GitHub | sauvegarder le code | github.com → nouveau dépôt **privé** « prisca » |

Ne colle jamais une clé dans un fichier ni dans une discussion : Claude Code te demandera de la taper dans le terminal (`npx wrangler secret put …`).

## 2. Mettre en ligne avec Claude Code

Ouvre ce dossier dans VS Code, lance Claude Code et écris :

> Lis CLAUDE.md, puis aide-moi à mettre Prisca en ligne sur Cloudflare et à sauvegarder le code sur GitHub.

## Vidéos de Prisca

Les vidéos sont dans `public/assets/`. Pour en générer de nouvelles (accueil, écoute, rédaction, envoi…), suivre `docs/prompts-flow.md` et respecter les noms de fichiers.

## 3. Sur place, au Gabon

- Ordinateur avec **Google Chrome**, branché, relié au grand écran et à la sono (pour la voix de Prisca).
- Son : idéalement une sortie de la table de mixage de la salle vers l'ordinateur (câble jack + adaptateur USB son). Sinon un micro de conférence USB au centre de la table (Jabra Speak, Anker PowerConf). Plusieurs micros possibles : cochez-les dans les réglages.
- Partage de connexion 4G en secours.

## 4. Déroulé pour la personne aux commandes

1. Ouvrir le lien envoyé par Rites (il contient déjà la séance et les réglages). Touche **F** pour le plein écran.
2. Touche **R** → « Tout vérifier » : tout doit être vert. Parler : la barre doit bouger. Accepter le micro si Chrome le demande.
3. « Ouvrir les inscriptions » : le QR code s'affiche, les invités s'inscrivent avec leur téléphone.
4. **Espace** : Prisca salue la salle et écoute. Espace à nouveau = pause.
5. **Entrée** à la fin : Prisca rédige. L'envoi part seul après 8 secondes (**Échap** pour annuler, **S** pour envoyer à la main).

Plan B (touche R) : « Simulation » pour répéter, « Coller une transcription » si le son ne passe pas, enregistrement audio téléchargeable après la séance.
