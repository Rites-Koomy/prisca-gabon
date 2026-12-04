# Vidéos de Prisca à générer dans Flow

Dans Flow, ajoute la vidéo actuelle de Prisca (ou une image extraite) comme référence, puis colle le **bloc commun** suivi du prompt de l'état voulu. Exporte chaque vidéo en **9:16 vertical**, puis dépose-la dans `public/assets/` avec **exactement** le nom indiqué. La page la prend automatiquement ; tant qu'un fichier manque, elle utilise la vidéo actuelle (`prisca.mp4`).

## Bloc commun (à coller à chaque fois)

Même femme que sur la référence, visage identique : jeune femme gabonaise, cheveux afro courts naturels, sourire chaleureux. Même tenue exacte : robe portefeuille cache-cœur en wax vert émeraude, or et crème, manches trois-quarts, volant drapé sur la hanche, badge nominatif blanc sur la poitrine, montre connectée au poignet gauche, escarpins verts. Même fond de studio beige uni, même lumière douce et chaude. Plan en pied, vertical 9:16, caméra fixe, aucun zoom, aucun mouvement de caméra, aucune coupe. Pas de téléphone. Pas de texte à l'écran. Durée 8 secondes. La vidéo doit boucler parfaitement : la première et la dernière image montrent exactement la même posture. Gestes naturels, posés et élégants, attitude d'assistante de direction professionnelle.

## 1. Accueil de la salle → `prisca-accueil.mp4`

Elle se tient bien droite face à la caméra, regarde la salle avec un sourire accueillant, fait un léger signe de tête de bienvenue et un geste d'ouverture lent de la main droite paume vers le haut, puis revient mains jointes devant elle.

## 2. Elle parle au public → `prisca-parle.mp4`

Elle s'adresse directement à la caméra comme à une assemblée, bouche en mouvement naturel comme si elle parlait, avec de petits gestes des deux mains pour appuyer son propos, regard franc et assuré, puis retour à la posture de départ.

## 3. Écoute attentive → `prisca-ecoute.mp4`

Elle tient une tablette fine contre sa poitrine avec le bras gauche, la tête légèrement inclinée, et écoute avec attention : petits hochements de tête approbateurs, regard qui passe doucement de gauche à droite comme si elle suivait plusieurs intervenants autour d'une table.

## 4. Prise de notes → `prisca-notes.mp4`

Elle tient la tablette à hauteur de taille dans la main gauche et prend des notes du bout de l'index droit, concentrée, lève brièvement les yeux vers la salle puis reprend ses notes.

## 5. Rédaction du compte-rendu → `prisca-redaction.mp4`

Elle tape rapidement et avec assurance sur la tablette tenue à deux mains, concentrée, un léger sourire de satisfaction, la lumière de l'écran éclaire doucement son visage.

## 6. Envoi → `prisca-envoi.mp4`

Elle appuie d'un geste net de l'index sur la tablette comme pour valider un envoi, relève la tête vers la caméra avec un sourire satisfait et un petit hochement de tête.

## 7. Conclusion → `prisca-conclusion.mp4`

Tablette tenue contre elle, mains jointes, elle regarde la salle avec un sourire chaleureux et incline légèrement la tête en signe de remerciement.

## Conseils

- Génère 2 ou 3 essais par état et garde celui où le visage est le plus fidèle.
- Si la boucle saute, demande « même posture au début et à la fin » ou raccourcis à 6 secondes.
- `prisca-notes.mp4` est un bonus : la page ne l'utilise pas encore (Claude Code peut l'ajouter, par exemple en alternance avec l'écoute).
