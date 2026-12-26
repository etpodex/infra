# Secrets, règles et fichiers de réglage

**En schéma** : [le chemin d'un jeton](#schema-secrets).

## AGENTS.md

**Rôle global** : les règles communes à tout agent qui modifie le dépôt. **Quand** : lu par Hermes et par Claude avant de travailler. Jamais exécuté.

@@ AGENTS.md 1 72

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

**Rôle global** : qui peut joindre quoi dans le réseau privé. **Quand** : par `tailscale-acl.yml`, donc **pas appliqué aujourd'hui**.

@@ tailscale/policy.hujson 1 26

- HuJSON est du JSON qui accepte les commentaires.
- `"dst": ["tag:vps:22"]` se lit « machine étiquetée vps, port 22 ». `*:*` signifie toutes les machines, tous les ports.
- Il n'existe pas de règle « refuser » : ce qui n'est pas écrit est interdit.
- `tests` est un test unitaire de sécurité. Si une modification donnait trop de droits à `tag:ci`, elle serait refusée.

## README.md et docs/serveur-maison.md

**Rôle global** : la documentation. **Quand** : lue par des humains, jamais exécutée. Je ne les reprends pas ligne par ligne, ce sont déjà des explications.

| Fichier | Où | Contenu |
| --- | --- | --- |
| README.md | « Installation en une commande » | Installation et commandes utiles |
| README.md | « Les fichiers, et quand ils servent » | Table des fichiers |
| docs/serveur-maison.md | 87 à 137 | Double démarrage et installation de Debian |
| docs/serveur-maison.md | 194 à 208 | Revenir à Windows |
