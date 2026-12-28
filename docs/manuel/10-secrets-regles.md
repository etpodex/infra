# Secrets, règles et fichiers de réglage

**En schéma** : [le chemin d'un jeton](#schema-secrets).

## AGENTS.md

**Rôle global** : les règles communes à tout agent qui modifie le dépôt. **Quand** : lu par Hermes et par Claude avant de travailler. Jamais exécuté.

@@ AGENTS.md 1 77

- Un seul fichier pour tous : deux copies finiraient par se contredire.
- Une **ADR** est une fiche qui garde une décision et sa raison, comme un compte rendu de chantier. Elles sont dans `docs/adr/`.
- La relecture se fait « sans contexte » car l'auteur relit ce qu'il **voulait** écrire, pas ce qu'il a écrit.

## CLAUDE.md

**Rôle global** : ce que Claude lit en ouvrant le dépôt. **Quand** : au début de chaque session de Claude Code.

@@ CLAUDE.md 1 9

- `@AGENTS.md` insère le contenu de l'autre fichier. Seules les différences propres à Claude sont écrites ici.

## .gitignore

**Rôle global** : les fichiers que Git ne doit jamais ajouter. **Quand** : à chaque `git add` et `git status`.

@@ .gitignore 1 8

- `*.key` vaut pour tous les dossiers. `*.env` vaut pour tous les fichiers de secrets, comme `hermes.env`.
- `.gitignore` n'agit pas sur un fichier déjà suivi. Un secret poussé une fois reste dans l'historique : il faut alors le **révoquer**, pas seulement le supprimer.

## .yamllint

**Rôle global** : les règles de style YAML. **Quand** : par `check.yml`.

@@ .yamllint 1 4

## tailscale/policy.hujson

**Rôle global** : qui peut joindre quoi dans le réseau privé. **Quand** : seulement si tu le colles à la main dans la console Tailscale. **Ce n'est pas encore fait.**

@@ tailscale/policy.hujson 1 16

- HuJSON est du JSON qui accepte les commentaires.
- `"dst": ["*:*"]` se lit « toutes les machines, tous les ports ».
- Il n'existe pas de règle « refuser » : ce qui n'est pas écrit est interdit.

### La clé API Tailscale : il n'y en a pas

Une clé API (elle commence par `tskey-api-`) permet à un programme de piloter ton réseau Tailscale. Elle peut tout faire : supprimer un appareil, changer les règles d'accès. Elle dure 90 jours au plus.

- **À quoi elle servait** : une clé a été créée le 23/12/2026 pour une carte Tailscale de Homepage (les appareils et la date où leur accès expire). Cette carte n'en a plus besoin.
- **Où elle est rangée** : nulle part. ethan a choisi de n'avoir **aucune clé API Tailscale sur le serveur** : si Homepage était piraté, elle permettrait de couper l'accès au serveur. Cette clé est à révoquer dans la console Tailscale, page Settings → Keys.
- **À la place** : un programme qui veut la liste des appareils lit `tailscale status --json`. Le serveur sait déjà ce qu'il y a dedans, sans clé.
- **À ne pas confondre** : la clé d'inscription (`tskey-auth-`, demandée une seule fois par `install.sh`) et la clé de machine, qui prouve que le serveur fait partie du réseau. Ni l'une ni l'autre n'est une clé API.

## README.md et docs/serveur-maison.md

**Rôle global** : la documentation. **Quand** : lue par des humains, jamais exécutée. Je ne les reprends pas ligne par ligne, ce sont déjà des explications.

| Fichier | Où | Contenu |
| --- | --- | --- |
| README.md | « Installation en une commande » | Installation et commandes utiles |
| README.md | « Les fichiers, et quand ils servent » | Table des fichiers |
| docs/serveur-maison.md | 87 à 137 | Double démarrage et installation de Debian |
| docs/serveur-maison.md | 194 à 208 | Revenir à Windows |
