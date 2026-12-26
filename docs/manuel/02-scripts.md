# Les scripts, ligne par ligne

**En schéma** : [le trajet d'un clic](#schema-clic).

Quatre petits programmes dans `scripts/`. Trois tournent sur le serveur, un sur ton PC.

## scripts/infra-sync.sh

**Rôle global** : comparer le serveur à la branche `main` et appliquer les nouveautés. C'est le cœur du GitOps. **Quand** : à chaque clic sur « Synchroniser » dans le tableau de bord, par `infra-sync.path`. **Lancé par** : root, via systemd.

### Lignes 1 à 13 : arguments et dossier

@@ scripts/infra-sync.sh 1 13

- `${1:?message}` : le 1er argument est **obligatoire**. S'il manque, Bash affiche le message et s'arrête.
- C'est le service systemd qui fournit cet argument (voir le chapitre sur le rôle `synchro`).

### Lignes 15 à 19 : git sous ton nom

**Nature du bloc : une variable, puis la définition d'une fonction.** `git_` ne fait rien ici. Elle est appelée plus bas à la place de `git`.

@@ scripts/infra-sync.sh 15 19

- `stat -c %U` donne le propriétaire du dossier, `ethan`.
- `git_()` est une fonction qui remplace `git`. `runuser -u ethan --` exécute la commande sous ton identité.
- Pourquoi : si root créait des fichiers dans `~/infra`, tu ne pourrais plus les modifier. Git refuse aussi, par sécurité, de travailler en root dans un dépôt appartenant à quelqu'un d'autre.

### Lignes 21 à 33 : retenir où on en est

**Nature du bloc : des variables, la définition de la fonction `noter`, un appel, puis un `trap`.**

@@ scripts/infra-sync.sh 21 33

- `ETAT` est un petit fichier qui retient le dernier commit appliqué **avec succès**.
- `noter en-cours` est un **appel** : il écrit l'état et l'heure dans un fichier que le bouton affiche.
- `trap '…' EXIT` prépare une commande pour **la fin** du script. Elle s'exécute même après une erreur ou une coupure. `resultat` vaut `echec` dès le départ et ne passe à `reussi` qu'à la toute fin : en cas de doute, on annonce un échec.

### Lignes 35 à 43 : y a-t-il du travail ?

@@ scripts/infra-sync.sh 35 43

- `|| true` : si `ETAT` n'existe pas encore, on continue avec une valeur vide.
- `fetch` **télécharge** sans rien modifier dans tes fichiers.
- `rev-parse` donne l'identifiant (SHA) d'un commit. `HEAD` = ici, `origin/main` = GitHub.
- Les trois identiques : `exit 0`. Il n'y a rien à installer.

### Lignes 45 à 53 : récupérer la nouvelle version

@@ scripts/infra-sync.sh 45 53

- `${local_rev:0:7}` garde les 7 premiers caractères du SHA.
- `--ff-only` (*fast-forward only*) : avancer en ligne droite ou refuser. Si tu as fait un commit sur le serveur, la synchro s'arrête au lieu d'inventer une fusion.
- Le `else` sert après un échec : le code est déjà à jour, mais il n'a pas encore été appliqué.

### Lignes 55 à 60 : appliquer, puis noter la réussite

@@ scripts/infra-sync.sh 55 60

- L'**ordre** est toute l'astuce : on n'écrit le SHA qu'après la réussite de `install.sh`. En cas d'échec, `set -e` arrête le script avant, et le clic suivant réessaie.
- Avant la PR 10, le script comparait seulement `HEAD` à GitHub. Un déploiement raté n'était alors jamais réessayé.

## scripts/connecter-claude.sh

**Rôle global** : connecter ton abonnement Claude dans le conteneur Hermes. **Quand** : à la main, quand la connexion a expiré. `install.sh` fait la même chose à son étape 6, avec sa propre fonction.

@@ scripts/connecter-claude.sh 1 17

- `[[ $EUID -eq 0 ]] || { …; exit 1; }` : les accolades groupent deux commandes après le `||`.
- Le `\` en fin de ligne continue la commande sur la ligne suivante.
- `docker exec` lance une commande dans un conteneur **déjà démarré**. `-i` garde l'entrée ouverte, `-t` crée un terminal : il faut les deux pour coller le code.
- `CLAUDE_CONFIG_DIR=/opt/data/claude` range la connexion dans le volume, soit `/srv/data/hermes/claude` sur le serveur. Sans cela, elle disparaîtrait à la prochaine reconstruction du conteneur.
- La 2e commande n'a pas `-it` : elle ne fait qu'afficher un état.

## scripts/desinstaller.sh

**Rôle global** : arrêter et supprimer les conteneurs en gardant données et secrets. **Quand** : à la main uniquement.

@@ scripts/desinstaller.sh 1 17

- La réponse doit être exactement `oui`. Toute autre réponse quitte sans rien faire.
- La sonnette est coupée **en premier**. Sinon, `infra-sync` pourrait relancer ce que tu viens d'arrêter.
- `2>/dev/null || true` : ignore l'erreur si la sonnette n'existe pas. Sans `|| true`, `set -e` arrêterait le script.
- La boucle `for dossier in /opt/infra/apps/* …` parcourt chaque projet. `docker compose down` supprime conteneurs et réseaux du projet, pas les dossiers de `/srv/data`.
- `tailscale serve reset` retire les adresses HTTPS. Le serveur reste dans ton réseau Tailscale, donc SSH continue de marcher.

## scripts/chiffrer-secret.sh

**Rôle global** : chiffrer un fichier de secrets avant de le mettre dans Git. **Quand** : à la main, sur ton PC, en mode `ci` seulement. Tu ne t'en sers pas aujourd'hui.

@@ scripts/chiffrer-secret.sh 1 17

- `grep -q '^sops_'` cherche la signature de SOPS sans rien afficher. Déjà chiffré ? On sort avec succès, sans chiffrer deux fois.
- `--in-place` remplace le fichier en clair par sa version chiffrée. La clé utilisée vient de `.sops.yaml`.
