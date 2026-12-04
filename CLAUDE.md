# Prisca — consignes pour Claude Code

Tu reprends un projet démarré par Claude (session claude.ai) pour Rites. Lis ce fichier en entier avant de toucher au code. Rites n'est pas développeur : explique simplement, en français, et fais toi-même les manipulations techniques quand c'est possible.

## Le but

Prisca Biyogo est une « assistante de direction IA » vendue par Timmy (Libreville, Gabon, zone OHADA ; fiche : https://timmy.africa/workers/prisca-biyogo). Elle n'existait pas encore : ce projet est sa **démo en direct**, devant ~30 des plus grands chefs d'entreprise du Gabon, lors d'une réunion du patronat, **en présentiel au Gabon**. Rites est en France : une personne sur place manipule l'ordinateur relié au grand écran.

Scénario de la démo (quelques minutes, il faut un effet « waouh ») :
1. Écran d'accueil : Prisca (orbe animé qui réagit au son), QR code « Scannez pour recevoir le compte-rendu ». Les invités s'inscrivent sur leur téléphone (prénom, nom, entreprise, fonction, email) et apparaissent en direct.
2. L'opérateur appuie sur **Espace** : Prisca salue la salle à voix haute, puis écoute. Transcription en direct, voix distinguées (« Intervenant 1, 2… »), cartes « Décision / Action / Échéance / Montant » qui apparaissent.
3. **Entrée** : la séance est close, Claude rédige le compte-rendu décisionnel qui s'écrit sous les yeux du public (synthèse, décisions, arbitrages, matrice d'actions qui/quoi/quand, points en suspens, prochaine séance).
4. Compte à rebours de 8 s (Échap pour annuler), puis envoi d'un email personnalisé à chaque participant, tuiles qui passent au vert une à une. Écran final avec les chiffres, Prisca conclut à voix haute.

## Architecture

Un seul **Cloudflare Worker** avec assets statiques. Pas de framework, pas d'étape de build.

```
public/index.html        écran de démo (grand écran) + panneau opérateur (touche R)
public/inscription.html  formulaire mobile des invités (lien du QR code : /inscription?s=<session>)
src/worker.js            routes /api/*, clés côté serveur uniquement
wrangler.toml            config Cloudflare (assets, KV PRISCA_KV, Durable Object RELAY pour les micros relais, variables)
public/assets/           vidéo de Prisca (prisca.mp4 + vidéos d'état optionnelles), logo Timmy
docs/prompts-flow.md     prompts pour générer les vidéos d'état dans Google Flow
tests/                   mock de l'API Anthropic + test de bout en bout Playwright (mode simulation)
```

Routes (`src/worker.js`) :
| Route | Accès | Rôle |
|---|---|---|
| `GET /api/session-info?s=` | public | titre de la séance pour le formulaire |
| `POST /api/guests` | public | inscription d'un invité (KV, TTL 3 jours) |
| `GET /api/status` | code | état des clés (affiché par « Tout vérifier ») |
| `POST /api/session` | code | crée une séance d'inscription (id court) |
| `GET /api/guests?session=` | code | liste des inscrits (sondée toutes les 4 s) |
| `POST /api/redact` | code | Claude (Messages API, streaming SSE → texte brut) |
| `POST /api/send` | code | un email par participant, via Resend ou Brevo |
| `POST /api/tts` | code | voix ElevenLabs ; 204 si pas de clé → voix du navigateur |
| `POST /api/stt-token` | code | jeton Deepgram temporaire (60 s) pour le WebSocket du navigateur |
| `POST /api/history`, `GET /api/history[?id=]` | code | historique des séances (KV `h:<id>`, 1 an) : titre, date, participants, compte-rendu HTML, envois |

« code » = en-tête `x-demo-code` égal au secret `DEMO_CODE`.

Points clés du front (`public/index.html`, JS sans dépendance externe ; QR code dessiné en SVG avec `public/assets/qrcode.js`, qrcode-generator MIT, servi localement) :
- **Sources sonores multiples** : chaque micro coché dans les réglages est ouvert avec `getUserMedia`. Par défaut, mixage en une piste (micros dans la même salle, sinon les mêmes paroles seraient transcrites plusieurs fois). Option « Sources isolées » : `ChannelMergerNode` → Deepgram `multichannel=true` (un canal par source, utile pour une table de mixage multi-pistes ou une visio).
- **Transcription** : AudioWorklet → PCM 16 bits 16 kHz → WebSocket `wss://api.deepgram.com/v1/listen` (nova-3, `language=fr`, `diarize=true`, résultats intermédiaires). Authentification navigateur : sous-protocole `['bearer', jwt]`. Repli automatique sur `webkitSpeechRecognition` (Chrome, sans distinction des voix) si Deepgram échoue.
- Pendant que Prisca parle, l'audio envoyé est mis à zéro (sinon elle se transcrit elle-même).
- **Format de sortie de Claude** : des lignes `CLE: champ || champ` (voir `FORMAT` dans le worker), parsées au fil du flux pour afficher le document progressivement. Ne passe pas à du JSON : l'affichage progressif en dépend.
- **Enregistrement** : `MediaRecorder` sur le mix, téléchargeable en .webm (réglages).
- **Lien de configuration** : « Copier le lien tout prêt » encode la séance, les participants, le code et l'id d'inscription dans `#cfg=` ; Rites peut tout préparer depuis la France et envoyer le lien à l'opérateur.
- **Vidéos d'état** : `VID` donne, pour chaque état, une liste de fichiers `/assets/prisca-<nom>.mp4` essayés dans l'ordre (HEAD) ; sinon `prisca.mp4`. Présents : `prisca-accueil` (accueil, parole, conclusion), `prisca-ecoute`, `prisca-redaction` (rédaction et envoi). Ajouter `prisca-parle`, `prisca-envoi` ou `prisca-conclusion` suffit pour qu'ils soient pris. Fondu enchaîné avec léger travelling (scale) entre deux balises `<video>`. Les vidéos sources de Rites sont dans `Medias/` (non déployé) ; les versions en ligne sont réencodées en 720x1280, sans son, et bouclées sans saut (la dernière seconde se fond dans la première). Le halo du cadre et les barres sous la vidéo suivent le niveau sonore.
- **Arrivée** : vue `vDoors` (portes de la salle dessinées en CSS, titre de la séance sur le linteau, bouton « Entrer en salle », aussi Espace/Entrée). Entrer = ouvrir les portes puis la vue d'accueil avec le QR ; réutilise la séance d'inscription existante (`fSession`) sinon en crée une. « Nouvelle séance » (réglages) efface la séance et revient aux portes. Le panneau de réglages s'ouvre à gauche pour ne jamais masquer le QR. Barre de commandes et roue ⚙ (`#bSet`) dans l'en-tête, atténuées pendant la séance (`body.live`).
- **Portes verrouillées et texte neutre** : tant que le code d'accès et l'intitulé ne sont pas saisis, les portes affichent « Salle de séance · En préparation » et le bouton devient « Paramétrer la réunion » (ouvre les réglages). Ensuite le linteau reprend l'organisateur (réglage PDF), l'intitulé, la date et le lieu. Les boutons « Écouter » et « Clore et rédiger » n'apparaissent qu'une fois en salle (`body.atdoors`). Rien de spécifique à un client n'est écrit en dur : les participants ne doivent pas deviner une démo faite sur mesure.
- **Nouvelle réunion** : « Entrer en salle » appelle `newMeeting()` (nouvel id de séance `mid`, nouvelle session d'inscription, participants vidés), sauf juste après un lien `#cfg=` (`cfgFromLink`). Le compte-rendu est archivé (`archive()`) dès qu'il est rédigé puis après l'envoi ; consultable dans Réglages → Historique (iframe sandbox). Les simulations sont archivées avec le préfixe « (simulation) ».
- **PDF** : `public/assets/cr-pdf.js` (`window.crPdf(o, meta)`) avec jsPDF 2.5.2 + jspdf-autotable 3.8.4 servis localement (MIT). Généré une fois dans le navigateur, joint à chaque email (`attachment` → Resend `attachments` / Brevo `attachment`, 2 Mo max) avec un email court ; si la génération échoue, l'email complet en HTML part comme avant. Téléchargeable depuis Réglages (Plan B) et depuis l'historique (`crData` stocké avec la séance). Polices standard : `safe()` remplace les caractères hors WinAnsi.
- **Micros relais** (`public/relais.html`, Réglages → Micros relais) : 2 ou 3 téléphones de l'équipe posés dans la salle (jamais ceux des participants). « Afficher le QR des micros relais » crée une salle (`POST /api/relay-room`, clé KV `relay:<id>`, 2 jours) ; chaque téléphone scanne le QR, appuie sur « Lancer l'enregistrement » (Wake Lock pour garder l'écran allumé), transcrit **lui-même** son son avec Deepgram (jeton via `POST /api/relay/token`, vérifie la salle) et envoie le texte (`fin`), son niveau (`lvl`) et son état à un Durable Object `RelayRoom` (`/api/relay/ws`, hibernation WebSocket). La page principale se connecte en `role=host` (code dans l'adresse, les WebSockets n'ont pas d'en-tête) et reçoit le texte ; elle diffuse `state {on}` pour que les téléphones n'envoient du son que pendant l'écoute, jamais quand Prisca parle. Seul du texte arrive sur l'ordinateur de la salle (connexion ménagée).
- **Doublons entre micros** : `ingest(src,k,t,conf)` compare chaque segment aux 15 dernières secondes (mots de plus de 2 lettres, recouvrement ≥ 60 %). On garde la version la mieux reconnue (confiance Deepgram), avec un avantage de 0,05 au micro principal (la référence) ; un texte de relais attend 2,5 s pour laisser le micro principal arriver d'abord. Le réglage affiche par téléphone : voyant, niveau sonore, phrases ajoutées, doublons écartés. Test : `node tests/relay-smoke.cjs` (Deepgram simulé).
- **Civilité** : champ obligatoire M. / Mme sur `/inscription` (`civ`), saisi aussi dans « Autres participants » (« M. Prénom Nom <email> »). Emails : « Bonjour Monsieur Nom » (prénom seul sans civilité) ; compte-rendu et liste : « M. Prénom Nom ».
- **PDF « flyer »** : Réglages → Compte-rendu PDF. En-tête = organisateur (logo réduit à 600 px dans le navigateur, nom, adresse, contact) ; pied de page de chaque page = bandeau Timmy (logo, présentation de Prisca, nom du contact Timmy, téléphone, email, site, QR code cliquable vers le site). Stocké dans KV (`/api/brand`, clé `brand`) pour être partagé entre le Mac de Rites et l'ordinateur de la salle, avec copie locale. Sans organisateur renseigné, l'ancien en-tête Timmy est utilisé. Test : `node tests/brand-smoke.cjs logo.png`.
- **Version Word pour le secrétaire de séance** : champ « Email du secrétaire de séance » (`fSec`, réglages Séance). Après l'envoi aux participants, `sendSecretary()` lui envoie un email avec le compte-rendu en Word (.docx, modifiable, même en-tête organisateur et même pied de page Timmy) et en PDF. Word généré dans le navigateur par `public/assets/cr-docx.js` (`window.crDocx`) avec docx 9.5.1 (MIT, `docx.iife.min.js`, chargé seulement au besoin). `/api/send` accepte `attachments` (2 fichiers, .pdf/.docx, 2 Mo en tout). Boutons « Télécharger en Word » (Plan B) et « Word » (historique). Champ vide : rien ne change.
- **Longues séances (4-5 h et plus)** : la transcription part entière à Claude (Opus 5.5, 1 M de jetons) jusqu'à 1 200 000 caractères (≈ 12-15 h de parole) ; au-delà `fitTranscript()` garde le début et toute la fin. Deepgram se reconnecte sans limite (`dgReconnect`, 1 s à 15 s). Enregistrement audio à 32 kbit/s (≈ 15 Mo/h en mémoire). Verrou d'écran repris au retour sur l'onglet. Transcription sauvegardée au fil de l'eau (`pr_tx`) avec l'indicateur `pr_live` : après un rechargement ou une panne, Réglages → « Reprendre la séance interrompue » (test : `tests/resume-smoke.cjs`). Téléphones relais : à brancher sur secteur.
- Raccourcis : Espace écouter/pause · Entrée clore et rédiger · S envoyer · Échap annuler l'envoi · R réglages · F plein écran.

Modèle Claude : `claude-opus-5-5` (variable `MODEL`), `effort: low` pour la vitesse, `fallbacks: "default"` avec la bêta `server-side-fallback-2026-07-01` (repli automatique sans cette option si l'API renvoie 400). Ne descends pas de modèle sans l'accord de Rites.

## Ce qui est vérifié, et ce qui ne l'est pas

Vérifié en local (`wrangler dev` + mock Anthropic + Playwright) : pages, inscription KV, statut, flux de rédaction, parsing progressif, envoi (mocké), écrans de bout en bout en mode simulation. Micros relais : vérifiés avec Deepgram simulé (Playwright) ; à essayer avec de vrais téléphones et la clé Deepgram avant la démo. Le Durable Object `RelayRoom` (classe SQLite, offre gratuite) est créé au premier déploiement par la migration `v1` de wrangler.toml.

**Pas encore vérifié avec les vrais services** (à faire en priorité) :
1. Deepgram en direct : jeton `/v1/auth/grant`, connexion WebSocket avec `['bearer', token]`, qualité du français et de la diarisation, `multichannel`. Si le sous-protocole est refusé, vérifier la doc « Using the Sec-WebSocket-Protocol » de Deepgram.
2. Appel Anthropic réel (clé, modèle, `output_config.effort`, `fallbacks`).
3. Envoi réel Resend ou Brevo depuis `MAIL_FROM` (domaine vérifié !).
4. ElevenLabs : choisir une voix féminine française (`ELEVENLABS_VOICE_ID`), la voix par défaut est anglaise.
5. Le QR code est généré localement (plus de CDN) ; le panneau de réglages se ferme à l ouverture des inscriptions pour ne pas le masquer.

## Mise en route (à faire avec Rites)

```bash
npm install
npx wrangler login                              # ouvre le navigateur, Rites se connecte à Cloudflare
npx wrangler kv namespace create PRISCA_KV      # copier l'id dans wrangler.toml
npx wrangler secret put ANTHROPIC_API_KEY
npx wrangler secret put DEMO_CODE
npx wrangler secret put RESEND_API_KEY          # ou BREVO_API_KEY
npx wrangler secret put DEEPGRAM_API_KEY
npx wrangler secret put ELEVENLABS_API_KEY      # facultatif (+ ELEVENLABS_VOICE_ID en variable)
npx wrangler deploy
```
Ne jamais écrire une clé dans un fichier suivi par git. En local : `.dev.vars` (ignoré par git), modèle dans `.dev.vars.example`.

Domaine de la démo : **prisca-timmy.app** (Rites n'a pas accès au DNS de timmy.africa). Le Worker y est rattaché comme domaine personnalisé (Workers → prisca → Settings → Domains & Routes → Add → Custom domain). Les emails partent de `prisca@prisca-timmy.app` (variable `MAIL_FROM`) via Resend, domaine vérifié par l'intégration Cloudflare en un clic. Les liens d'inscription (QR code) utilisent l'adresse de la page ouverte : ouvrir la démo sur https://prisca-timmy.app pour que le QR pointe vers ce domaine.

Git : dépôt **privé** sur GitHub (`prisca`), puis éventuellement Cloudflare Workers Builds (Workers → prisca → Settings → Builds → connecter le dépôt) pour déployer à chaque push.

Test local :
```bash
node tests/mock-anthropic.mjs &                 # faux Claude sur le port 8799
printf 'ANTHROPIC_API_KEY=test\nDEMO_CODE=1234\nANTHROPIC_BASE_URL=http://127.0.0.1:8799\n' > .dev.vars
npm run dev                                     # http://localhost:8787
node tests/ui-smoke.cjs                         # parcours complet en simulation (Playwright)
```

## Pistes d'amélioration (par ordre de valeur pour la démo)

1. Répétition réelle sur le Mac de Rites avec toutes les clés, puis sur l'ordinateur du Gabon.
2. Voix française naturelle et phrases d'accueil / de conclusion soignées.
3. Intégrer les vidéos d'état générées par Rites dans Flow (`docs/prompts-flow.md`), les compresser (`ffmpeg -crf 24 -movflags +faststart`, sans audio).
4. Associer les « Intervenant N » aux noms des inscrits (l'opérateur renomme d'un clic, ou Claude déduit des prénoms prononcés) et les afficher dans la transcription.
5. Résilience réseau : reconnexion Deepgram déjà gérée ; ajouter une file d'attente si `/api/send` échoue (renvoi automatique).
6. (Fait) Pièce jointe PDF du compte-rendu dans l'email.

## Règles

- La démo est en direct devant des dirigeants : toute nouveauté doit garder les plans B qui marchent (simulation, collage de texte, repli transcription navigateur, envoi manuel avec S).
- Ne jamais afficher de contenu inventé comme s'il était capté en direct : la simulation est un mode de répétition, signalé « (simulation) ».
- Textes visibles en français soigné. Échapper toute donnée externe avant de l'insérer en HTML (fonction `esc`).
