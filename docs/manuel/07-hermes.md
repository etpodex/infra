# Hermes : image, conteneur, configuration

**En schéma** : [le chemin d'une tâche](#schema-tache).

## stack/hermes/Dockerfile

**Rôle global** : la recette de l'image `local/hermes:latest`, soit Hermes plus Claude Code. **Quand** : lue par `docker compose build`, à chaque passage d'Ansible.

### Lignes 1 à 18 : partir d'une base

@@ stack/hermes/Dockerfile 1 18

- Une image est un empilement de **couches**. `FROM` choisit la première.
- `ARG` est une variable qui n'existe que pendant la construction. Placé avant `FROM`, il peut servir dans `FROM`.
- `stable` et `latest` sont des étiquettes **mobiles** : deux constructions à un mois d'écart peuvent donner deux images différentes.

### Lignes 20 à 38 : ajouter git et Claude Code

@@ stack/hermes/Dockerfile 20 38

- Un seul `RUN` pour tout : chaque `RUN` crée une couche. Effacer les listes apt dans une couche **suivante** n'allégerait rien.
- `&&` arrête la construction à la première erreur.
- `--include=optional` : le vrai programme est dans un paquet dit optionnel, un par type de machine (PR #6).
- `--allow-scripts=…` : npm 12 bloque les scripts d'installation. On n'autorise que celui-ci (PR #7).
- `ln -sf` crée un lien dans `/usr/bin`, un dossier que tout le monde a dans son `PATH`.
- `claude --version` sert de **test**. Une image cassée n'est jamais produite, et l'ancienne continue de tourner.

**Piège du cache** : Docker réutilise la couche tant que la ligne `RUN` et la base n'ont pas changé. `latest` n'est donc **pas** réévalué à chaque passage. Pour mettre à jour Claude Code, écris une version précise dans `CLAUDE_CODE_VERSION`, via une PR.

## stack/hermes/compose.yaml

**Rôle global** : comment faire tourner cette image. **Quand** : à chaque passage d'Ansible.

### Lignes 1 à 22 : image, secrets, données

@@ stack/hermes/compose.yaml 1 22

- `build: .` : construire avec le `Dockerfile` du même dossier. `image:` donne le nom du résultat.
- `env_file` avec `required: false` : le conteneur démarre même sans secrets.
- `environment` ajoute des variables non secrètes, visibles dans Git.
- `volumes` : `dossier du serveur:dossier du conteneur`. Le conteneur est jetable, `/srv/data/hermes` ne l'est pas.

### Lignes 23 à 48 : réseau, limites, privilèges

@@ stack/hermes/compose.yaml 23 48

- `ports: "adresse:port serveur:port conteneur"`. Sans `127.0.0.1`, le port serait ouvert sur ton Wi-Fi, malgré ufw.
- `dns` fixe les serveurs qui transforment un nom (`api.anthropic.com`) en adresse IP. Sans cette ligne, Docker recopie ceux du Wi-Fi au démarrage du conteneur et les garde, même si tu changes de réseau. Contrepartie : un réseau qui interdit les DNS extérieurs bloquerait Hermes.
- `pids_limit` protège d'un programme qui se multiplie sans fin (*fork bomb*).
- Les **capabilities** découpent le pouvoir de root en morceaux. On les retire toutes, puis on en rend cinq :
    - `CHOWN` : changer le propriétaire d'un fichier ;
    - `SETUID` et `SETGID` : devenir un autre utilisateur, pour passer de root à `hermes` ;
    - `DAC_OVERRIDE` : passer outre les droits des fichiers ;
    - `FOWNER` : agir comme propriétaire d'un fichier.
- `external: true` : le réseau existe déjà, créé par Ansible. Compose ne doit ni le créer ni le supprimer.

## stack/hermes/config.yaml

**Rôle global** : les réglages d'Hermes. **Quand** : transformé par Ansible, copié dans `/srv/data/hermes/`, puis lu au démarrage d'Hermes.

@@ stack/hermes/config.yaml 1 60

- `provider` désigne qui répond : ici le plugin qui pilote le programme Claude Code. `default: sonnet` est le modèle.
- `stale_timeout_seconds: 900` : d'après son nom, le délai avant de considérer une réponse comme bloquée, soit 15 minutes.
- `auxiliary` prépare l'étape multi-IA : les tâches internes pourraient passer par un modèle moins cher.
- `host: 0.0.0.0` écoute partout **dans** le conteneur. Le filtrage se fait au niveau de `ports:`.
- `public_url` est l'adresse d'Hermes dans ton réseau privé. Ansible remplace `{{ server_fqdn }}`.
- `trusted_proxies: 172.16.0.0/12` est la plage d'adresses habituelle des réseaux Docker.
- `terminal: local` : les commandes d'Hermes s'exécutent dans son conteneur, donc sans accès à Docker.
- `kanban` règle le tableau de tâches : une carte à la fois, relecture automatique, et rien ne part de la colonne « triage » sans toi.
- `skills.auto_load` charge la compétence `dev` dans chaque session, sans la choisir sur la carte.
- Les mentions `[À VÉRIFIER]` marquent des noms de clés écrits d'après la documentation, sans test préalable.

## stack/hermes/SOUL.md

**Rôle global** : les consignes permanentes données à l'agent. **Quand** : copié avec `config.yaml`, lu par Hermes.

@@ stack/hermes/SOUL.md 1 87

- Ce n'est pas du code, mais un texte lu par un modèle. Il **oriente**, il ne **bloque** pas.
- Compare chaque règle à sa vraie barrière technique :

| Consigne | Ce qui l'impose vraiment |
| --- | --- |
| Ne lance pas de conteneur | Aucun socket Docker dans son conteneur |
| Ne fusionne pas ce qui touche au système | Le contrôle `accord-ethan` et la protection de `main` |
| Attend ton « oui » pour fusionner une appli | **Rien** : la vraie barrière est ton clic sur « Synchroniser » |
| Annonce un statut ADR | `check.yml` met la PR en échec s'il manque |
| Ne pousse pas sur `main` | La protection de `main`, à activer avant de créer son jeton |
| N'ajoute une ligne que si tu le demandes | **Rien** : il a la commande pour le faire |
| Ajoute à la liste sans lancer | **Rien** : un oubli de `--triage` démarrerait la tâche |
| Pas de port ouvert | Le contrôle `accord-ethan` |
| Pas de version `latest` | **Rien** : c'est ta relecture |

- La section « La todo list d'ethan » lui donne les commandes exactes pour lire et modifier ta liste. `--triage` range la ligne sans la lancer.
- La section « Prudence » vise l'**injection de prompt** : une page web qui contiendrait de faux ordres.

## stack/hermes/skills/dev/SKILL.md

**Rôle global** : la méthode imposée à Hermes pour développer une carte du tableau de tâches. **Quand** : chargée au début de chaque session, appliquée seulement aux cartes de développement.

@@ stack/hermes/skills/dev/SKILL.md 1 86

- `OBJECTIF.md` garde le but final **dans un fichier** : chaque nouvel agent le relit, même s'il n'a aucun souvenir des cartes précédentes.
- Celui qui réalise ne valide pas lui-même son travail. C'est la **séparation des rôles**, comme une PR relue par quelqu'un d'autre.
- C'est une consigne, pas une barrière technique. Les vraies barrières restent l'absence d'accès à Docker, `check.yml` et ta relecture des PR.

## stack/hermes/skills/gardien/SKILL.md

**Rôle global** : la compétence de l'agent « gardien », qui rédige un rapport sur les versions des applis. **Quand** : lue par Hermes tous les jours à 8 h, ou quand tu lui demandes le rapport.

@@ stack/hermes/skills/gardien/SKILL.md 1 32

- L'en-tête entre `---` est lu en premier : `description` permet à Hermes de savoir quand utiliser la compétence.
- Le reste est un mode d'emploi : étapes, format du résultat, interdits.
- « N'invente jamais une version » est utile : un modèle préfère souvent répondre quelque chose plutôt que rien.
