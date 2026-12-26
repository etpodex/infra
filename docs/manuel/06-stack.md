# Rôle stack : lancer les conteneurs

C'est le rôle le plus long, et celui qui réalise la promesse du dépôt : **ce qui est dans Git tourne, ce qui n'y est plus s'arrête**.

## ansible/roles/stack/defaults/main.yml

**Rôle global** : deux constantes du rôle. **Quand** : avant ses tâches.

@@ ansible/roles/stack/defaults/main.yml 1 6

- L'UID 10000 vient de l'image d'Hermes. Linux ne compare que des **numéros** : un dossier du serveur appartenant à 10000 est accessible à l'utilisateur 10000 du conteneur, même si ce nom n'existe pas sur le serveur.

## ansible/roles/stack/tasks/main.yml

**Rôle global** : copier les projets Compose, poser les secrets, tout démarrer et publier les adresses. **Quand** : après `docker`, à chaque exécution.

### Lignes 1 à 30 : dossiers et réseaux

@@ ansible/roles/stack/tasks/main.yml 1 30

- `loop` + `item` : quatre dossiers avec une seule tâche.
- `mode: "0750"` : root fait tout, le groupe lit, les autres n'entrent pas.
- Pour les réseaux, chaque `item` est un petit dictionnaire, lu avec `item.name`.
- `internal: true` coupe l'accès à Internet. Le réseau `socket` est ainsi, car il mène à l'API de Docker.
- Deux conteneurs ne se voient que s'ils partagent un réseau. C'est la **segmentation**, comme des VLAN.

### Lignes 32 à 63 : arrêter les applis supprimées

@@ ansible/roles/stack/tasks/main.yml 32 63

- On compare deux listes : ce qui est **sur le serveur** et ce qui est **dans le dépôt**.
- `playbook_dir` est le dossier de `site.yml`. `/../apps` remonte d'un cran.
- `delegate_to: localhost` : exécuter sur la machine qui lance Ansible. Chez toi, c'est la même. En mode `ci`, c'est la machine de GitHub. `become: false` : pas besoin de root pour lire.
- La chaîne de filtres se lit de gauche à droite : liste de fichiers, puis leurs chemins (`map(attribute='path')`), puis leur dossier (`dirname`), puis le dernier nom (`basename`). `/…/apps/hello/compose.yaml` devient `hello`.
- `state: absent` équivaut à `docker compose down`.
- L'arrêt a lieu **avant** la copie : après, le `compose.yaml` de l'appli aurait disparu et Docker ne saurait plus quoi arrêter.

### Lignes 65 à 72 : copier

@@ ansible/roles/stack/tasks/main.yml 65 72

- `synchronize` utilise `rsync` : seules les différences sont copiées.
- La barre `/` à la fin de `src` compte : « le contenu du dossier », pas « le dossier ».
- `--exclude=.env` protège les secrets de l'écrasement **et** de la suppression.
- **À surveiller**, d'après ma lecture et sans l'avoir testé : si tu supprimes une appli qui avait un `.env`, son dossier reste sur le serveur avec ce seul fichier. Au passage suivant, la tâche d'arrêt pourrait échouer faute de `compose.yaml`. Remède : supprimer le dossier à la main.

### Lignes 74 à 119 : les secrets

@@ ansible/roles/stack/tasks/main.yml 74 119

- Deux chemins selon `infra_mode`, pour le même résultat : un `.env` en 0600 à côté du `compose.yaml`.
- La destination est calculée : `/etc/infra/secrets/stack/hermes.env` donne `/opt/infra/stack/hermes/.env`. `splitext | first` enlève l'extension.
- `remote_src: true` : le fichier source est déjà sur le serveur.
- `loop_control: label` choisit ce qui s'affiche à chaque tour. Sans lui, Ansible afficherait tout l'objet.
- En mode `ci`, le secret est déchiffré **en mémoire** par `lookup(…sops…)` et `no_log` cache la tâche.

### Lignes 121 à 169 : TSDProxy, avec ou sans clé

@@ ansible/roles/stack/tasks/main.yml 121 169

- `shell` au lieu de `command` : on a besoin de `|`, de `>` et de `if`.
- Le script écrit d'abord un fichier `.new`, le compare (`cmp -s`), et ne remplace que s'il diffère. Il affiche alors `changed`, que `changed_when` recherche. C'est ainsi qu'on rend un script idempotent **et** honnête dans le journal.
- `size > 1` : un fichier vide ou ne contenant qu'un retour à la ligne ne compte pas comme une clé.
- `set_fact` crée des variables pendant l'exécution. `difference(['tsdproxy'])` retire un élément de la liste.
- Chez toi : pas de clé, donc `stack_services_on` vaut `[dashboard, bouton, hermes]`.

### Lignes 171 à 187 : les variables communes

@@ ansible/roles/stack/tasks/main.yml 171 187

- `common.env` nourrit les `${…}` de tous les `compose.yaml`. Il n'y a aucun secret, d'où le mode 0644.
- `~` colle deux textes en Jinja. `stack_urls` est un dictionnaire choisi selon la présence de TSDProxy.

### Lignes 189 à 242 : la configuration d'Hermes

@@ ansible/roles/stack/tasks/main.yml 189 242

- `template` remplace les `{{ }}` de `config.yaml`. Avec `copy`, Hermes recevrait les accolades telles quelles.
- Le propriétaire est l'UID 10000 : Hermes doit pouvoir lire et écrire dans son dossier.
- `notify` demande le redémarrage d'Hermes si l'un des fichiers a changé, car il lit `config.yaml` à son démarrage. Le redémarrage lui-même est décrit dans `handlers/main.yml`, plus bas.
- `hermes_dev` est un interrupteur : il installe ou retire la compétence `dev`. Le dossier `projets/`, où Hermes range son code, n'est jamais supprimé.

### Lignes 244 à 295 : le lancement

@@ ansible/roles/stack/tasks/main.yml 244 295

- Les deux premiers dossiers servent au bouton « Synchroniser » : root écrit dans l'un, le bouton dans l'autre. Chacun reste chez soi.
- `docker_compose_v2` avec `state: present` équivaut à `docker compose up -d`. Compose ne recrée que les conteneurs dont la définition, l'image ou le `.env` a changé.
- `build: always` relance la construction à chaque fois, mais le cache la rend rapide si rien n'a bougé.
- `meta: flush_handlers` exécute tout de suite les redémarrages demandés, au lieu d'attendre la fin du playbook.
- `remove_orphans` supprime les conteneurs d'un service retiré du `compose.yaml`.
- `state: "{{ 'present' if public_apps else 'absent' }}"` : le même interrupteur que pour les ports 80 et 443 du pare-feu.
- `pull: missing` : télécharger l'image seulement si elle manque.

### Lignes 297 à 314 : le plugin Claude d'Hermes

@@ ansible/roles/stack/tasks/main.yml 297 314

- `find` cherche le dossier du plugin, et `matched` compte les résultats. Zéro : on installe.
- `rc` est le code de retour. `failed_when` : échec seulement si le code est mauvais **et** que le message n'est pas « already exists ».

### Lignes 316 à 367 : l'agent gardien

@@ ansible/roles/stack/tasks/main.yml 316 367

- Deux moitiés opposées : `when: hermes_gardien` installe, `when: not hermes_gardien` retire.
- `argv` donne la commande mot par mot. C'est plus sûr pour les espaces et les étoiles de `0 8 * * *`.
- `0 8 * * *` est une date **cron** : minute 0, heure 8, tous les jours.
- `'gardien' not in …stdout` : on ne crée la tâche que si elle n'existe pas déjà. C'est l'idempotence.
- `failed_when: false`, puis un message `debug` : un agent facultatif prévient, mais ne bloque pas le déploiement.

### Lignes 369 à 387 : ECC

@@ ansible/roles/stack/tasks/main.yml 369 387

- Lister, puis installer si le nom est absent. `(… | default(''))` évite une erreur si la tâche précédente a été sautée.
- Avec `failed_when: false`, un échec serait **silencieux**. Pour vérifier : `sudo docker exec -u 10000 -e CLAUDE_CONFIG_DIR=/opt/data/claude -e HOME=/opt/data hermes claude plugin list`.
- ECC ne sert que si on lance `claude` directement : le plugin DirectSDK coupe les plugins de Claude Code quand Hermes répond.

### Lignes 389 à 414 : publier les adresses

@@ ansible/roles/stack/tasks/main.yml 389 414

- `tailscale serve` est un *reverse proxy* : il reçoit en HTTPS et transmet à un port local.
- `--set-path=/taches` range l'appli Tâches sous la même adresse qu'Hermes. Pour le navigateur, c'est donc le même site : elle profite de ta connexion.
- `--bg` rend le réglage permanent. `timeout 30` évite un blocage si HTTPS n'est pas activé dans la console.
- Une boucle avec `register` range un résultat par tour dans `.results`. `selectattr('rc', 'ne', 0)` garde ceux qui ont échoué, et le message ne s'affiche que s'il y en a.

## ansible/roles/stack/handlers/main.yml

**Rôle global** : redémarrer Hermes. **Quand** : seulement si la tâche « Installer la configuration d'Hermes » a changé un fichier.

@@ ansible/roles/stack/handlers/main.yml 1 6

- Un **handler** est une tâche en attente : elle ne s'exécute que si une autre tâche l'appelle par son nom avec `notify`.
