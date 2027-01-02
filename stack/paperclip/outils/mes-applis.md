<!-- Ce que tu n'as plus besoin de répéter dans tes demandes à la gauntlet loop.
Lu par l'Arbitre (gauntlet.mjs) au début de chaque boucle. Un titre = les mots à reconnaître dans ta
demande, séparés par des virgules : choisis-les précis. Ce fichier est public : ni secret, ni donnée personnelle. -->

## Toujours

- Explique et documente en français simple.
- Si l'appli existe déjà, améliore-la au lieu d'en refaire une à côté.
- Reste petit : si la demande ne dit pas combien, choisis une quantité que les juges peuvent relire en entier.

## toeic

dépôt: etpodex/infra

- L'appli de révision du TOEIC est dans `apps/toeic/source`. Son mode d'emploi est `README.md`, dans ce dossier.
- Les questions, le vocabulaire et les cours sont dans `src/contenu`. Garde leur format.
- Une question ajoutée n'a qu'une seule bonne réponse possible, et n'existe pas déjà.
- Chaque changement augmente la version, une fois par PR : `npm version minor --no-git-tag-version`, avant la fabrication.
- `npm ci`, `npm test` et `npm run build` réussissent. `apps/toeic/site`, refabriqué, fait partie du travail.

## appli tâches, appli de tâches, appli todo, ma todo, ma todolist

dépôt: etpodex/infra

- L'appli « Tâches », ma todo list, est dans `apps/taches`. Ses pages sont dans `apps/taches/site`.
- Elle sert surtout sur téléphone.
