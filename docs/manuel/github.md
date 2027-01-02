# GitHub Actions, ligne par ligne

**En schéma** : [le chemin d'une PR](#schema-pr).

Le vocabulaire : un **workflow** (un fichier) contient des **jobs** (une machine jetable chacun), qui contiennent des **steps** (étapes). Une étape utilise soit `uses:` (une action toute faite), soit `run:` (des commandes).

## .github/workflows/check.yml

**Rôle global** : contrôler une pull request. **Quand** : à chaque PR et à chaque nouveau commit dessus. C'est le seul workflow du dépôt.

### Lignes 1 à 13 : déclencheur et droits

@@ .github/workflows/check.yml 1 13

- `on: pull_request` est l'événement déclencheur. `types` ajoute `edited` : corriger la description de la PR relance le contrôle.
- `branches: [main]` : seules les PR vers `main` comptent. Sinon, une PR vers une fausse branche donnerait un vert trompeur au même commit.
- `permissions: contents: read` : le jeton automatique de GitHub ne peut que lire.

### Lignes 14 à 42 : cette PR attend-elle ethan ?

@@ .github/workflows/check.yml 14 42

- Une branche `paperclip/` vient des agents de la gauntlet loop : ce contrôle y échoue toujours, pour que toi seul puisses fusionner.
- **Nature du bloc** : un job à part, `accord-ethan`. Son résultat ne dit pas si la PR est bonne, mais **qui** peut la fusionner. Vert : Hermes, après ton oui. Rouge : toi seul.
- `actions/checkout@v4` télécharge le dépôt. `fetch-depth: 0` prend tout l'historique, nécessaire pour comparer avec `main`.
- `if:` : l'étape est sautée pour une PR de Claude (branche `claude/…`, ouverte avec ton compte), si le dernier geste vient de ton compte. Une branche à toi avec un autre nom passe donc le contrôle : s'il est rouge, tu peux passer outre.
- `git show HEAD^1:…` sort la version de `main` du script. Sinon, une PR pourrait modifier le contrôle qui la juge.

### Lignes 43 à 51 : le job qui vérifie la qualité

@@ .github/workflows/check.yml 43 51

- Les deux jobs tournent en même temps, chacun sur sa machine jetable.

### Lignes 52 à 75 : le statut ADR

@@ .github/workflows/check.yml 52 75

- Cette étape s'applique à **toutes** les PR, y compris les tiennes.
- `perl -0pe` lit tout le texte d'un coup et retire les commentaires `<!-- … -->` du modèle de PR.
- `${{ … }}` est remplacé par GitHub **avant** l'exécution. Passer la description par `env:` au lieu de l'écrire dans le script évite l'injection de commandes.
- `<<<` envoie le contenu d'une variable à une commande, comme si on le tapait au clavier.
- `sort -u` retire les doublons. Il doit rester exactement un statut.
- Les deux dernières conditions comparent l'annonce et les fichiers : la fiche annoncée doit être modifiée, et « pas d'impact » interdit d'en toucher une.
- Le contrôle voit que le statut est **présent**, pas qu'il est **juste**.

### Lignes 77 à 93 : secrets et scripts

@@ .github/workflows/check.yml 77 93

- `git ls-files` liste les fichiers suivis par Git. Si l'un d'eux finit par `.env`, le job échoue : les secrets restent sur le serveur.
- `gitleaks` cherche des formes connues de jetons. `--redact` les masque dans le journal, sinon le contrôle créerait lui-même une fuite.
- `shellcheck` repère par exemple une variable sans guillemets.

### Lignes 95 à 115 : YAML, Ansible, Compose

@@ .github/workflows/check.yml 95 115

- `pipx` installe un outil Python dans son propre environnement. `inject` ajoute `ansible-lint` à côté d'Ansible.
- `docker compose config --quiet` lit et valide sans rien démarrer.
- Ce qui n'est **pas** vérifié : que les images existent, que le conteneur démarre, ni que l'appli est sûre. Une PR verte n'est pas une PR sans danger.

### Lignes 117 à 137 : l'appli TOEIC

@@ .github/workflows/check.yml 117 137

- Si le code ou les questions changent, la version doit changer aussi. L'appli l'affiche en bas de l'accueil : tu sais si la mise à jour est passée.
- Le serveur distribue `apps/toeic/site/` sans le fabriquer. Cette étape refabrique l'appli à partir de `source/` et refuse la PR si le résultat diffère : on ne peut pas cacher autre chose dans les fichiers compressés, illisibles à l'œil.
- `npm ci` installe les versions exactes de `package-lock.json`. `--ignore-scripts` empêche un paquet piégé de lancer une commande pendant son installation.
- `git status --porcelain` liste les fichiers modifiés ou nouveaux. Vide : tout correspond.

**Un check rouge empêche-t-il de fusionner ?** Seulement quand `main` est protégée, avec `check` et `accord-ethan` obligatoires (étapes dans `README.md`). Toi, tu peux passer outre.

## .github/verifier-hermes.py

**Rôle global** : décider si Hermes peut fusionner une PR lui-même (ADR 0004). **Quand** : par le job `accord-ethan`, sauf pour les PR de Claude.

### Lignes 1 à 39 : les listes

@@ .github/verifier-hermes.py 1 39

- `LIBRE` et `RESERVE` sont des motifs de chemins. Tout ce qui n'est pas dans `LIBRE` t'attend : un nouveau dossier est donc protégé sans rien changer ici.
- `SERVICE` liste les réglages permis dans un `compose.yaml`. C'est une **liste blanche** : on nomme ce qui est autorisé, le reste est refusé. `privileged` ou `cap_add` n'y sont pas, donc ils t'attendent.
- `apps/taches/` est réservée : sa page a la même adresse que Claude admin et pourrait lui donner des ordres.

### Lignes 40 à 61 : lire la configuration

@@ .github/verifier-hermes.py 40 61

- `lire_compose` demande à Docker sa propre lecture du fichier. Un raccourci YAML ne peut donc rien lui cacher.
- `--no-interpolate` garde les `${VARIABLE}` telles quelles : leur valeur sur GitHub peut différer de celle du serveur.
- `ports_reserves` lit les ports déjà reliés à une adresse Tailscale : une appli qui en prendrait un se ferait passer pour un autre service.

### Lignes 62 à 140 : contrôler une appli

@@ .github/verifier-hermes.py 62 140

- `extends`, `include` et un second fichier compose sont refusés : ils iraient lire un autre fichier, qui pourrait changer plus tard.
- `yield` renvoie une raison, puis continue : tu vois tous les problèmes d'un coup.
- Un dossier du dépôt se monte en lecture seule. Pour écrire, l'appli a `/srv/data/<nom>` ou un volume Docker.
- Une image construite ici s'appelle `local/<nom>` : sinon elle pourrait remplacer celle d'un autre service.

### Lignes 141 à 159 : le verdict

@@ .github/verifier-hermes.py 141 159

- `--no-renames` montre aussi l'ancien nom d'un fichier déplacé. Sinon, sortir un fichier de `stack/` passerait inaperçu.
- Code 1 = rouge. C'est le seul langage que GitHub Actions comprend : 0 réussi, le reste échoué.

## .github/pull_request_template.md

**Rôle global** : le texte qui remplit d'avance la description d'une PR. **Quand** : à l'ouverture d'une PR sur le site de GitHub. Un agent qui passe par l'API doit le recopier lui-même.

@@ .github/pull_request_template.md 1 20
