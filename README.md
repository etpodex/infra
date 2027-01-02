# infra : le serveur d'agents IA, décrit dans Git

Ce dépôt décrit **tout** le serveur : système, sécurité, conteneurs, agent Hermes,
applications. On ne se connecte jamais au serveur pour le modifier : on modifie
ce dépôt, et un bouton du tableau de bord applique les changements (principe **GitOps**).

## Installation en une commande

> **Pas de VPS ? Ton ancien PC fait l'affaire.** Le guide
> [docs/serveur-maison.md](docs/serveur-maison.md) explique comment le réinstaller
> (Debian 13 sans interface graphique) avant de lancer la même commande.

Sur un VPS **Debian 12/13 ou Ubuntu 22.04/24.04** tout neuf, connecté en SSH :

```bash
git clone https://github.com/etpodex/infra.git   # récupère le plan du serveur
cd infra
sudo ./install.sh                                # installe et configure TOUT
```

Le script pose quelques questions (toutes facultatives, Entrée pour passer), puis
installe : pare-feu, Docker, Tailscale, **Hermes + Claude Code** (avec **ECC**),
le tableau de bord **Homepage**, les logs **Dozzle**, et le bouton de synchronisation.
À la fin, il affiche un lien pour connecter ton abonnement Claude, et les adresses
du tableau de bord.

**Avant de lancer**, prépare (5 minutes) :

| Quoi | Où | Obligatoire ? |
| --- | --- | --- |
| Compte Tailscale gratuit, avec **MagicDNS** et **HTTPS Certificates** activés | [console Tailscale](https://login.tailscale.com/admin) > DNS | Oui (sinon pas d'accès au tableau de bord) |
| Tailscale installé sur ton PC | [tailscale.com/download](https://tailscale.com/download) | Oui, pour ouvrir les adresses |
| Bot Telegram + ton identifiant | @BotFather et @userinfobot | Non (pour parler à Hermes) |
| Jeton GitHub du compte robot d'Hermes | « Compte robot GitHub » plus bas | Non (pour qu'Hermes ouvre des PR) |

**Ensuite, tout se passe dans le tableau de bord** : la carte « Synchroniser » montre ce
qui a été fusionné dans `main` et pas encore installé. Rien ne s'installe sans ton clic
(`journalctl -u infra-sync` pour voir le détail).

> Analogie : GitHub garde le plan de la maison. Le bouton donne le feu vert à l'artisan.

Commandes utiles sur le serveur :

| Commande | Rôle |
| --- | --- |
| `sudo ./install.sh --reconfigure` | Changer un jeton ou une réponse |
| `sudo systemctl start infra-sync` | Synchroniser sans le bouton (s'il est en panne, par exemple) |
| `sudo ./install.sh --apply` | Réappliquer la version déjà téléchargée |
| `sudo ./scripts/connecter-claude.sh` | Reconnecter Claude si la connexion a expiré |
| `sudo ./scripts/desinstaller.sh` | Arrêter les conteneurs (données et secrets conservés) |

Où sont les choses sur le serveur : secrets et réponses dans `/etc/infra/` (root seul,
**jamais dans Git**), données des conteneurs dans `/srv/data/`, copie déployée dans `/opt/infra/`.

**Sécurité de ce mode** : rien n'est ouvert sur Internet (sauf SSH si tu choisis de le
garder), aucun secret dans GitHub. Ton clic applique tout ce qui est dans `main` :
la **protection de `main`** (voir « Compte robot GitHub ») empêche le compte d'Hermes d'y pousser
directement, ou de fusionner ce qui touche au système.

Document de conception complet : *Architecture du serveur d'agents IA autonomes* (Claude Docs).

---

## Ce qui tourne sur le serveur

| Service | Rôle | Adresse (privée, via Tailscale) |
| --- | --- | --- |
| **Hermes** | Agent IA permanent, sur l'abonnement Claude Pro, avec ECC | `https://vps.<ton-réseau>.ts.net:8443` |
| **Homepage** | Tableau de bord, en deux pages : tes applis (`/#applis`) et le code (`/#code`) | `https://vps.<ton-réseau>.ts.net` |
| **Synchroniser** | Le bouton qui installe ce qui attend dans `main` | Dans Homepage, en haut des deux pages |
| **Tâches** | Ta todo list : cocher une ligne la confie à Claude ou à Hermes | `https://vps.<ton-réseau>.ts.net:8443/taches/` |
| **TOEIC** | Réviser le Reading : séance du jour, erreurs, examens blancs ([mode d'emploi](apps/toeic/source/README.md)) | `https://vps.<ton-réseau>.ts.net:8446` |
| **Claude** | Réalise les tâches cochées pour lui, en administrateur | Dans l'appli Tâches |
| **Paperclip** | Le bureau des agents : tâches, consignes et droits de chacun | `https://vps.<ton-réseau>.ts.net:8445` |
| **Dozzle** | Logs en direct des conteneurs | `https://vps.<ton-réseau>.ts.net:10000` |
| **filtre-docker** | Accès limité à Docker pour les tableaux de bord : ni commandes, ni mots de passe | (interne) |

## Les fichiers, et quand ils servent

| Fichier | Rôle | Quand il est utilisé |
| --- | --- | --- |
| `AGENTS.md` | **Les règles** de tout agent qui modifie ce dépôt (`CLAUDE.md` les reprend pour Claude) | Lu avant chaque modification |
| `docs/adr/` | Les décisions d'architecture et leurs raisons | Lu avant un changement, complété quand une décision change |
| `install.sh` | **Installation en une commande** sur le serveur | Une fois, à la main ; puis par `infra-sync` (`--apply`) |
| `scripts/infra-sync.sh` | Récupère `main` sur GitHub et relance l'installation si ça a changé | À chaque clic sur « Synchroniser » |
| `scripts/connecter-claude.sh` | Connecte ton compte Claude dans le conteneur d'Hermes | Fin de `install.sh`, ou à la main |
| `scripts/claude-serveur.sh` | Connecte, coupe ou remet Claude sur le serveur | À la main |
| `scripts/paperclip.sh` | Connecte Claude aux agents de Paperclip, les crée, règle l'envoi des notes et des PR | À la main, une fois |
| `scripts/sauvegarder.sh` | Copie les données et les secrets dans `/var/backups/infra` | Chaque nuit, et avant chaque nouvelle tâche de Claude |
| `stack/claude/` | La file des tâches de Claude, ses consignes et ses limites | En permanence |
| `ansible/installer.yml` | **La liste des étapes** de l'installation, dans l'ordre. Les étapes sont rangées dans `serveur/`, `conteneurs/`, `hermes/` et `acces/` | Par `install.sh` |
| `ansible/reglages.yml` | **Les réglages** que tu peux changer | À chaque exécution d'Ansible |
| `docs/serveur-maison.md` | Guide : réinstaller un ancien PC en serveur | Avant `install.sh`, sur un PC à la maison |
| `stack/dashboard/bouton/` | Le bouton « Synchroniser » du tableau de bord | En permanence |
| `.github/workflows/check.yml` | Vérifie une PR **sans aucun secret** (syntaxe, secrets en clair, statut ADR) | À chaque pull request |
| `.github/verifier-hermes.py` | Dit si Hermes peut fusionner la PR, ou si elle t'attend | Par `check.yml`, sauf sur les PR de Claude |
| `stack/<service>/compose.yaml` | Un service de base | Lancé par Ansible (`conteneurs/lancer.yml`) |
| `stack/paperclip/atelier/` | L'atelier : le conteneur isolé où travaillent les agents de Paperclip, sa sortie vers Internet, l'envoi des notes et l'ouverture des PR | En permanence |
| `stack/paperclip/outils/recherche.mjs` | Le faux agent « Recherche », pour apprendre Paperclip | Une fois à la main (`creer`), puis par Paperclip à chaque tâche |
| `stack/paperclip/outils/gauntlet.mjs` | La gauntlet loop : un travail repris jusqu'à l'accord de trois juges ([mode d'emploi](docs/manuel/paperclip.md)) | Une fois à la main (`creer`), puis par Paperclip |
| `apps/<nom>/compose.yaml` | **Une appli = un dossier.** Ajouter un dossier = déployer une appli | Lancé par Ansible (`conteneurs/lancer.yml`) |
| `stack/hermes/config.yaml` | Configuration d'Hermes (modèle Claude, préparation multi-IA) | Copié sur le serveur puis lu au démarrage d'Hermes |
| `stack/hermes/SOUL.md` | Les règles de travail d'Hermes | Lu par Hermes |
| `tailscale/policy.hujson` | Qui a le droit de joindre quoi dans le réseau privé | Jamais lancé : à coller à la main dans la console Tailscale |

---

## Compte robot GitHub pour Hermes (facultatif)

Pour qu'Hermes ouvre des PR, et fusionne les applis et la doc après ton oui
([ADR 0004](docs/adr/0004-hermes-sans-docker.md)). L'ordre compte : la protection d'abord.

1. **Protéger `main`** : *Settings > Rules > Rulesets > New branch ruleset*, état *Active*, cible *Default branch*.
   - *Bypass list* : *Repository admin*, avec *For pull requests only*. Toi seul pourras passer outre.
   - *Restrict deletions* et *Block force pushes*.
   - *Require a pull request before merging*, avec 0 approbation.
   - *Require status checks to pass* : `check` et `accord-ethan`, source *GitHub Actions*, avec
     *Require branches to be up to date before merging*.
2. **Protéger les branches de Claude** : un second ruleset, cible `claude/**`, même *Bypass list* mais avec
   *Always allow*, et *Restrict creations*, *Restrict updates*, *Restrict deletions*. Hermes ne pourra rien
   ajouter à une PR de Claude.
3. Créer un second compte GitHub (ex. `etpodex-hermes`), l'inviter en **collaborateur** (droit *Write*) sur ce dépôt.
4. Avec ce compte : *Settings > Developer settings > Personal access tokens (classic)*, cocher **uniquement `repo`**
   (surtout pas `workflow` : sans lui, GitHub refuse toute modification de `.github/workflows/`).
5. Donner le jeton au serveur : `sudo ./install.sh`.

**`accord-ethan` rouge sur une PR d'Hermes** : elle touche au système. Lis-la, puis fusionne-la toi-même sur le
site de GitHub, en cochant la case qui permet de passer outre. Vérifie que `check`, lui, est vert.

---

## Au quotidien

1. Tu demandes à Hermes (Telegram) : « installe-moi un Vaultwarden ».
2. Hermes crée `apps/vaultwarden/compose.yaml` sur une branche et ouvre une PR.
3. `check.yml` vérifie la PR.
4. Hermes te donne le lien. Tu lui dis oui, il fusionne.
5. Tu cliques sur « Synchroniser » : l'appli apparaît dans Homepage.

## Donner des tâches depuis le téléphone

L'appli **Tâches** (`apps/taches/`) est ta todo list. Tu écris une ligne : rien ne démarre. Tu
**coches** la case : elle est réalisée pendant ton absence. Touche le texte d'une ligne pour la
préciser ou changer d'IA.

| Pour | Choisis | Comment |
| --- | --- | --- |
| Installer, configurer, réparer, coder pour le serveur | **Claude** | Administrateur du serveur, une sauvegarde avant chaque tâche |
| Chercher, comparer, rédiger, le quotidien | **Hermes** | Sans accès au serveur, relu par un second passage |

**Pour Claude, une seule fois** : `sudo ./scripts/claude-serveur.sh connecter`, puis ouvre le lien affiché.
Pour qu'il ouvre des PR (facultatif), lance `sudo ./scripts/claude-serveur.sh github`
et colle ta clé quand il la demande. La clé : *fine-grained*, limitée à ce dépôt, droits
*Contents* et *Pull requests*.
Pour l'arrêter : `sudo ./scripts/claude-serveur.sh couper`.

Tu peux aussi demander à Hermes, dans son chat : « ajoute à ma liste : comparer trois disques ».
Ses lignes sont la colonne « Triage » de son tableau de tâches (Kanban). Celles de Claude sont dans
`/home/claude/taches.json`, où Hermes ne peut rien écrire.

**Première fois**, sur le téléphone :

1. Installe **Tailscale**, connecte-toi au même compte et active-le.
2. Ouvre `https://vps.<ton-réseau>.ts.net:8443/taches/` et connecte-toi avec l'identifiant d'Hermes.
3. Menu du navigateur > **Ajouter à l'écran d'accueil**.

| Dans l'appli | Ce que cela veut dire | Colonne d'Hermes |
| --- | --- | --- |
| **À faire** | Ta liste, rien ne démarre | Triage |
| **On attend ta réponse** | Réponds, puis relance | Blocked |
| **En cours** | La tâche est réalisée, ou relue par Hermes | Running, Review |
| **En attente** | Prise à son tour, une à la fois par IA | Ready, Todo, Scheduled |
| **Terminées** | Réalisées | Done |

L'appli n'envoie pas de notification : il faut l'ouvrir pour voir les réponses.

La méthode imposée à Hermes est dans `stack/hermes/skills/dev/SKILL.md`. Le code produit est
dans `/srv/data/hermes/projets/` sur le serveur. Enlever `dev` de `ansible/reglages.yml` retire la méthode.

## Sécurité, en résumé

- **Zero Trust** : aucun port d'administration sur Internet, tout passe par Tailscale.
- **Moindre privilège** : Hermes n'a ni socket Docker, ni droit sur les workflows.
- **Défense en profondeur** : pare-feu UFW + règles Tailscale + réseaux Docker séparés + conteneurs sans privilèges.
- **Need to know** : chaque secret n'est lisible que par root et par le service qui s'en sert.
- **Traçabilité** : chaque changement est un commit ; `git revert` annule n'importe quelle action.

## Ce qui est installé dans Hermes

- **Claude Code** (CLI officiel) et le plugin Hermes **Claude Subscription DirectSDK** :
  Hermes utilise ton abonnement Claude Pro, sans clé d'API.
- **ECC** (*Everything Claude Code*) : agents, skills et commandes en plus pour Claude Code,
  installé comme plugin. C'est du code tiers : mets `hermes_ecc: false` dans
  `ansible/reglages.yml` pour ne pas l'installer.

## À vérifier au premier déploiement

Les points marqués `[À VÉRIFIER]` dans les fichiers n'ont pas pu être testés sans serveur :
versions exactes des images, nom des clés de configuration Hermes (`webapp`),
commandes `claude plugin` pour ECC.
