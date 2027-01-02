# Les scripts, ligne par ligne

**En schéma** : [le trajet d'un clic](#schema-clic).

Sept petits programmes dans `scripts/`. Ils tournent sur le serveur.

## scripts/infra-sync.sh

**Rôle global** : comparer le serveur à la branche `main` et appliquer les nouveautés. C'est le cœur du GitOps. **Quand** : à chaque clic sur « Synchroniser » dans le tableau de bord, par `infra-sync.path`. **Lancé par** : root, via systemd.

### Lignes 1 à 13 : arguments et dossier

@@ scripts/infra-sync.sh 1 13

- `${1:?message}` : le 1er argument est **obligatoire**. S'il manque, Bash affiche le message et s'arrête.
- C'est le service systemd qui fournit cet argument (`ansible/acces/bouton-synchroniser.yml`).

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

## scripts/claude-serveur.sh

**Rôle global** : gérer Claude sur le serveur, à ne pas confondre avec `connecter-claude.sh`, qui concerne le conteneur d'Hermes. **Quand** : à la main uniquement.

@@ scripts/claude-serveur.sh 1 47

- `case … esac` : un aiguillage. Bash compare le premier argument à chaque étiquette et n'exécute que le bloc correspondant. `*)` attrape tout le reste.
- `sudo -iu claude` ouvre une session du compte `claude`, puis lance la commande `claude`. D'où le mot écrit deux fois.
- `github` demande la clé **après** le lancement. Écrite dans la commande, elle resterait dans l'historique du terminal et dans le journal de `sudo`. `read -s` n'affiche rien, `umask 077` et `chmod 600` réservent le fichier à root.
- `couper` crée d'abord le fichier qui interdit le démarrage, puis arrête le service. Dans l'autre ordre, le service pourrait repartir entre les deux.
- `systemctl stop` arrête aussi les programmes lancés par Claude, même en root : systemd les garde dans un même groupe. Un conteneur qu'il a démarré continue, car il dépend de Docker.

## scripts/paperclip.sh

**Rôle global** : les quatre réglages à faire à la main pour les agents de Paperclip. **Quand** : une fois, dans l'ordre du fichier.

@@ scripts/paperclip.sh 1 50

- `connecter` lance la vraie commande `claude` dans l'atelier. `sed` y relit la ligne `SetEnv` de la porte SSH : Claude a donc les mêmes réglages que les agents, écrits à un seul endroit.
- `=~` compare la réponse à un modèle. Une réponse mal écrite s'arrête avant de changer quoi que ce soit.
- `chown --reference` donne les fichiers au propriétaire du dossier, le compte du conteneur qui lira la clé.

## scripts/sauvegarder.sh

**Rôle global** : garder les 20 dernières copies des données et des secrets, plus la première de chacun des 7 derniers jours. **Quand** : chaque nuit à 3 h, et avant chaque nouvelle tâche de Claude. **Lancé par** : root, via `sauvegarde.service`.

@@ scripts/sauvegarder.sh 1 56

- `rsync --link-dest` compare avec la copie précédente. Un fichier identique n'est pas recopié : les deux copies pointent vers le même contenu sur le disque (un **lien physique**). Ces copies prennent donc à peine plus de place qu'une.
- `docker pause` fige Hermes et Paperclip sans les arrêter, le temps de la copie. `trap … EXIT` les réveille à la fin, même en cas d'erreur.
- `pg_dump` demande à PostgreSQL d'écrire toute la base de Paperclip dans un seul fichier, `paperclip-base.dump`. C'est une photo nette, alors que copier les fichiers d'une base en marche donnerait une photo floue, inutilisable. Si la base est en panne, le reste est copié quand même, et une ligne « ATTENTION » apparaît dans `journalctl -u sauvegarde`.
- La copie se fait dans `.en-cours`, renommé à la fin : un dossier daté est toujours complet.
- `${derniere:+…}` : n'ajoute l'option que si une copie précédente existe.
- **À savoir** : même disque, donc aucune protection contre une panne ou un vol. Une copie ailleurs reste à prévoir.
- **Remettre des données** : les commandes sont en haut du script. Pour Paperclip, elles sont dans l'ADR 0007.

## scripts/carte-tailscale.py

**Rôle global** : écrire la liste des appareils Tailscale, avec leur état et la date où leur accès expire. **Quand** : chaque minute. **Lancé par** : `carte-tailscale.service`, sous un utilisateur jetable sans aucun droit.

@@ scripts/carte-tailscale.py 1 82

- **Exemple suivi de bout en bout** : pour ton téléphone, `tailscale status --json` donne `"HostName": "telephone"`, `"Online": true` et `"KeyExpiry": "2027-06-22T12:00:00Z"`. `appareil()` en fait `{"nom": "telephone · en ligne", "acces": "expire le 22 juin 2027"}`. Homepage affiche « telephone · en ligne » à gauche et la date à droite.
- Un appareil hors ligne affiche « vu à 02:40 » s'il a été vu aujourd'hui, sinon « vu le 27 déc. 2026 ».
- `date()` : Tailscale écrit `0001-01-01…` quand il n'a pas de date. La fonction rend alors `None`, c'est-à-dire « rien ».
- Moins de 30 jours avant la fin, la ligne devient « ⚠ expire dans 12 j ». Le symbole et les mots le disent, pas seulement une couleur.
- La dernière ligne, « Mis à jour », donne l'heure de l'écriture. Si Tailscale ne répond plus, le script s'arrête en erreur sans toucher au fichier, et cette heure cesse d'avancer.
- `os.replace` à la fin : le fichier est écrit à côté, puis renommé. Homepage ne lit jamais un fichier à moitié écrit.
- **À savoir** : le fichier ne contient ni adresse ni clé. On le lit depuis le réseau Tailscale, à `/tailscale/appareils.json`, comme le reste du tableau de bord.

## scripts/desinstaller.sh

**Rôle global** : arrêter et supprimer les conteneurs en gardant données et secrets. **Quand** : à la main uniquement.

@@ scripts/desinstaller.sh 1 17

- La réponse doit être exactement `oui`. Toute autre réponse quitte sans rien faire.
- La sonnette, Claude et la sauvegarde de nuit sont coupés **en premier**. Sinon, `infra-sync` pourrait relancer ce que tu viens d'arrêter.
- `2>/dev/null || true` : ignore l'erreur si la sonnette n'existe pas. Sans `|| true`, `set -e` arrêterait le script.
- La boucle `for dossier in /opt/infra/apps/* …` parcourt chaque projet. `docker compose down` supprime conteneurs et réseaux du projet, pas les dossiers de `/srv/data`.
- `tailscale serve reset` retire les adresses HTTPS. Le serveur reste dans ton réseau Tailscale, donc SSH continue de marcher.
