# GitHub Actions, ligne par ligne

**En schéma** : [le chemin d'une PR](#schema-pr).

Le vocabulaire : un **workflow** (un fichier) contient des **jobs** (une machine jetable chacun), qui contiennent des **steps** (étapes). Une étape utilise soit `uses:` (une action toute faite), soit `run:` (des commandes).

## .github/workflows/check.yml

**Rôle global** : contrôler une pull request. **Quand** : à chaque PR et à chaque nouveau commit dessus. C'est le seul workflow qui travaille vraiment chez toi.

### Lignes 1 à 20 : déclencheur et droits

@@ .github/workflows/check.yml 1 20

- `on: pull_request` est l'événement déclencheur. `types` ajoute `edited` : corriger la description de la PR relance le contrôle.
- `permissions: contents: read` : le jeton automatique de GitHub ne peut que lire.
- `actions/checkout@v4` télécharge le dépôt. `fetch-depth: 0` prend tout l'historique, nécessaire pour comparer avec `main`.

### Lignes 22 à 35 : les zones réservées

@@ .github/workflows/check.yml 22 35

- `if:` au niveau d'une étape : sautée si l'auteur de la PR est `etpodex`.
- `HEAD^1 HEAD` : GitHub teste la **fusion** de la PR avec `main`. `HEAD^1` est `main`, `HEAD` est le résultat, donc la différence contient seulement la PR.
- `--no-renames` montre aussi l'ancien nom d'un fichier déplacé. Sinon, sortir un fichier de `stack/` passerait inaperçu.
- `^` ancre le motif au début du chemin, `\.` désigne un vrai point.
- `|| true` : `grep` renvoie 1 quand il ne trouve rien, ce qui est ici le cas normal.
- `::error::` affiche une annotation rouge dans l'interface de GitHub.
- **Ce qui n'est pas dans la liste** : `apps/`, `docs/` et `README.md`. Hermes peut donc proposer une appli, et rien ne vérifie qu'elle est sans danger. Ta relecture reste la vraie barrière.

### Lignes 37 à 60 : le statut ADR

@@ .github/workflows/check.yml 37 60

- Cette étape s'applique à **toutes** les PR, y compris les tiennes.
- `perl -0pe` lit tout le texte d'un coup et retire les commentaires `<!-- … -->` du modèle de PR.
- `${{ … }}` est remplacé par GitHub **avant** l'exécution. Passer la description par `env:` au lieu de l'écrire dans le script évite l'injection de commandes.
- `<<<` envoie le contenu d'une variable à une commande, comme si on le tapait au clavier.
- `sort -u` retire les doublons. Il doit rester exactement un statut.
- Les deux dernières conditions comparent l'annonce et les fichiers : la fiche annoncée doit être modifiée, et « pas d'impact » interdit d'en toucher une.
- Le contrôle voit que le statut est **présent**, pas qu'il est **juste**.

### Lignes 62 à 77 : secrets et scripts

@@ .github/workflows/check.yml 62 77

- La boucle ne regarde que `*.env`. Les fichiers `.env.example` se terminent autrement, ils sont donc ignorés.
- `{ …; exit 1; }` après `||` : message, puis échec du job.
- `gitleaks` cherche des formes connues de jetons. `--redact` les masque dans le journal, sinon le contrôle créerait lui-même une fuite.
- `shellcheck` repère par exemple une variable sans guillemets.

### Lignes 79 à 99 : YAML, Ansible, Compose

@@ .github/workflows/check.yml 79 99

- `pipx` installe un outil Python dans son propre environnement. `inject` ajoute `ansible-lint` à côté d'Ansible.
- `docker compose config --quiet` lit et valide sans rien démarrer.
- Ce qui n'est **pas** vérifié : que les images existent, que le conteneur démarre, ni que l'appli est sûre. Une PR verte n'est pas une PR sans danger.

**Un check rouge empêche-t-il de fusionner ?** Non, pas aujourd'hui. Il faut protéger `main` et cocher « Require status checks » en choisissant `check`.

## .github/pull_request_template.md

**Rôle global** : le texte qui remplit d'avance la description d'une PR. **Quand** : à l'ouverture d'une PR sur le site de GitHub. Un agent qui passe par l'API doit le recopier lui-même.

@@ .github/pull_request_template.md 1 20

## .github/workflows/deploy.yml

**Rôle global** : le déploiement poussé par GitHub. **Quand** : déclenché à chaque push sur `main`, mais son job est **sauté** tant que `DEPLOY_MODE` ne vaut pas `ci`.

### Lignes 1 à 31 : conditions

@@ .github/workflows/deploy.yml 1 31

- Trois déclencheurs : `push`, `workflow_dispatch` (le bouton) et `workflow_call` (appel par un autre workflow).
- `concurrency` met les déploiements en file. `cancel-in-progress: false` : on ne coupe jamais un déploiement en cours.
- `vars.` lit une variable visible, `secrets.` lit un secret masqué dans les journaux.

### Lignes 33 à 53 : réseau et outils

@@ .github/workflows/deploy.yml 33 53

- La machine de GitHub rejoint **ton** réseau Tailscale, le temps du job, avec l'étiquette `tag:ci`.
- `install -m 755` copie un fichier et règle ses droits en une commande.

### Lignes 55 à 83 : clés, exécution, nettoyage

@@ .github/workflows/deploy.yml 55 83

- `ssh-keygen -y` recalcule la clé publique à partir de la clé privée.
- Écrire dans `$GITHUB_ENV` transmet une variable aux étapes **suivantes**. Un simple `export` serait oublié.
- `if: always()` : effacer les clés même après un échec.

## .github/workflows/bootstrap.yml

**Rôle global** : installer un VPS depuis zéro. **Quand** : à la main, en tapant `oui`. Inutile chez toi.

@@ .github/workflows/bootstrap.yml 1 60

- `inputs.confirmation` est le texte saisi dans le formulaire du bouton.
- `needs: bootstrap` : le second job attend la réussite du premier.
- `uses: ./.github/workflows/deploy.yml` réutilise un workflow entier, et `secrets: inherit` lui transmet les secrets.
- Le job `deploy` garde sa propre condition : sans `DEPLOY_MODE=ci`, il serait sauté.

## .github/workflows/tailscale-acl.yml

**Rôle global** : appliquer les règles du réseau privé. **Quand** : si `policy.hujson` change **et** si `TAILSCALE_GITOPS` vaut `true`. Inactif chez toi.

@@ .github/workflows/tailscale-acl.yml 1 31

- `paths:` limite le déclenchement à un fichier.
- `A && 'test' || 'apply'` est le *if* de GitHub : sur une PR on teste, sinon on applique.
