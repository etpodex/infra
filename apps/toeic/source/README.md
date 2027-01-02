# Appli TOEIC

Révise la partie Reading du TOEIC (Part 5, 6 et 7) et le vocabulaire. Aucun compte :
ta progression est dans ton navigateur (IndexedDB) et sur ton serveur, pour la retrouver partout. Les questions sont inventées pour l'appli.

## Modifier l'appli

Il faut Node 22. Le serveur, lui, ne construit rien : il distribue le dossier `../site/`, rangé dans Git.

```bash
cd apps/toeic/source
npm ci          # installe les outils aux versions exactes de package-lock.json
npm run dev     # ouvre l'appli sur ton PC, et la recharge à chaque modification
npm test        # lance les tests automatiques
npm version minor --no-git-tag-version   # augmente la version affichée dans l'appli
npm run build   # vérifie les types, puis refabrique ../site/
```

Après une modification, commite aussi `../site/`. Le contrôle `check` de GitHub refuse une PR où il ne
correspond plus au code, ou si la version n'a pas changé.

## Les fichiers

| Fichier | Rôle | Quand il est exécuté ou lu |
| --- | --- | --- |
| `../compose.yaml` | Décrit le conteneur | À chaque « Synchroniser » |
| `../nginx.conf` | Règle le petit serveur web | Au démarrage du conteneur |
| `../site/` | L'appli fabriquée, à ne pas modifier à la main | À chaque ouverture de l'appli |
| `package.json`, `package-lock.json` | Les outils et leurs versions | Par `npm` |
| `vite.config.ts` | Fabrication, mode hors ligne, règle de sécurité CSP | Par `npm run dev` et `npm run build` |
| `tsconfig.json` | Sévérité de la vérification des types | Par `npm run build` |
| `index.html` | La page vide où l'appli s'affiche | À chaque ouverture |
| `public/` | Les icônes | À l'installation sur le téléphone |
| `src/main.tsx` | Charge la progression, puis affiche l'appli | À chaque ouverture, en premier |
| `src/App.tsx` | Choisit l'écran et affiche le menu | À chaque changement d'écran |
| `src/style.css` | Les couleurs, en clair et en sombre | À chaque ouverture |

### `src/contenu/` : les données, séparées du code

| Fichier | Contenu |
| --- | --- |
| `part5.json` | 240 questions, rangées par compétence et par règle |
| `part6.json` | 8 textes à trous, 32 questions |
| `part7.json` | 30 groupes de documents, 108 questions (deux examens complets) |
| `vocabulaire.json` | 300 mots en 7 thèmes |
| `lecons.json` | Un cours par compétence : idée, mots de grammaire, règles, pièges, méthode, exemple guidé |

### `src/logique/` : les règles, sans affichage

| Fichier | Rôle | Quand |
| --- | --- | --- |
| `types.ts` | La forme de toutes les données | Lu par tous les autres |
| `magasin.ts` | L'état en mémoire, enregistré à chaque changement, puis synchronisé | À l'ouverture, puis à chaque action |
| `stockage.ts` | Lit et écrit dans IndexedDB | Appelé par `magasin.ts` |
| `serveur.ts` | Lit et écrit `progression.json` sur le serveur | À chaque synchronisation |
| `fusion.ts` | Réunit la progression de deux appareils | À chaque synchronisation |
| `actions.ts` | Répondre, avancer, terminer, replanifier | À chaque clic |
| `revisions.ts` | Les dates J+1, J+3, J+7, J+16, J+35 | Après chaque réponse |
| `composer.ts` | Choisit les questions d'une séance ou d'un examen | Au lancement d'une séance |
| `catalogue.ts` | Retrouve une question, fabrique celles de vocabulaire | À chaque question |
| `statistiques.ts` | Point faible, précision, estimation du score | Accueil et Progrès |
| `valider.ts` | Vérifie les fichiers importés, rejette les doublons | À chaque import |
| `dates.ts` | Calculs sur les jours | Appelé par les autres |

### `src/ecrans/` et `src/composants/` : l'affichage

| Fichier | Écran ou pièce |
| --- | --- |
| `ecrans/Demarrage.tsx` | Les questions du premier lancement |
| `ecrans/Accueil.tsx` | Le bouton « Continuer » et la semaine |
| `ecrans/Serie.tsx` | L'écran où l'on répond, pour les séances et les examens |
| `ecrans/Bilan.tsx` | Le résultat et les erreurs expliquées |
| `ecrans/Libre.tsx`, `ecrans/Lecon.tsx` | Le choix d'un exercice, et la leçon avant |
| `ecrans/Examen.tsx` | La préparation d'un examen blanc |
| `ecrans/Carnet.tsx` | Les erreurs et leur prochaine date |
| `ecrans/Progres.tsx` | Estimation, Listening, précision et temps |
| `ecrans/Reglages.tsx` | Profil, sauvegarde, import, remise à zéro |
| `composants/base.tsx` | Boutons, cartes, fenêtres |
| `composants/Question.tsx` | Une question, ses choix et sa correction |
| `composants/Document.tsx` | Un texte à lire, ses trous et sa traduction |
| `composants/ProfilForm.tsx` | Le formulaire du profil |
| `composants/Fichiers.tsx` | Les boutons d'import et d'export |
| `composants/Version.tsx` | La version de l'appli, et le bouton quand le serveur en a une plus récente |

### `src/tests/` : lancés par `npm test` et par GitHub

| Fichier | Ce qu'il vérifie |
| --- | --- |
| `revisions.test.ts` | Les dates, le retour à J+1, le report après une absence |
| `seances.test.ts` | Composition, reprise, chronomètre de l'examen, estimation |
| `fichiers.test.ts` | Contenu fourni, import, sauvegarde et restauration |
| `magasin.test.ts` | Aucune perte si le navigateur refuse de lire ou d'écrire |
| `fusion.test.ts` | Qui gagne quand deux appareils ont changé la même chose |
| `synchro.test.ts` | Deux appareils et un serveur simulés : hors ligne, envois croisés, panne |

## Ajouter des questions

Réglages, puis « Importer des questions ». Un fichier peut contenir `questions` (Part 5), `textes` (Part 6 et 7)
et `vocabulaire`. Un format faux est refusé avec l'endroit du problème. Un doublon est écarté, le reste est gardé.
Les fichiers de `src/contenu/` ont exactement cette forme : copie l'un d'eux comme modèle.

```json
{
  "format": 1,
  "nom": "Mes questions",
  "questions": [
    {
      "id": "perso-temps-01",
      "part": 5,
      "competence": "temps",
      "regle": "temps.preterit",
      "difficulte": 1,
      "texte": "Ms. Kent ------- the contract yesterday.",
      "choix": ["signs", "signed", "has signed", "will sign"],
      "reponse": 1,
      "explications": {
        "regle": "Un moment passé et terminé demande le prétérit.",
        "indice": "yesterday",
        "choix": ["Présent.", "Le fait est daté.", "Interdit avec une date passée.", "Futur."],
        "traduction": "Mme Kent a signé le contrat hier."
      }
    }
  ]
}
```

- `reponse` est la position de la bonne réponse, de 0 à 3. `explications.choix` suit l'ordre de `choix`.
- `regle` relie les phrases qui testent la même chose. Une erreur revient avec une autre phrase de la même règle :
  prévois-en au moins deux.
- Les valeurs possibles de `competence`, `genre` et `theme` sont dans `src/logique/types.ts`.

## La synchronisation

Quand : à l'ouverture, au retour sur l'appli, au retour du réseau, et 3 secondes après une réponse.

1. L'appli lit `donnees/progression.json` sur le serveur et le vérifie comme un fichier importé.
2. Elle le réunit avec la progression de l'appareil. Une réponse ou un résultat n'est jamais supprimé.
3. Elle enregistre le tout ici, puis le renvoie s'il y a du nouveau.

Sans réseau, l'appli continue et réessaie plus tard. Un fichier illisible n'est jamais remplacé. « Tout effacer »
et « Restaurer » s'appliquent à tous les appareils déjà synchronisés. Les réponses et les
résultats faits ailleurs après ce moment sont gardés.

Avec `npm run dev`, il n'y a pas de serveur de données : la synchronisation affiche un problème, c'est normal.

## À savoir

- La Part 7 fournie contient 108 questions, soit deux examens exactement. Dès le troisième examen complet, elles sont
  donc déjà vues : l'appli le signale.
- L'estimation du score est **non officielle** : ETS ne publie pas son barème.
- Le fichier du serveur a la forme d'une sauvegarde exportée : il peut être restauré depuis les réglages.
