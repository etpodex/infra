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
| Jeton GitHub du compte robot d'Hermes | étape 5 plus bas | Non (pour qu'Hermes ouvre des PR) |
| Clé Tailscale `tag:apps` réutilisable | étape 3 plus bas | Non (une adresse par appli) |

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
active la **protection de branche** sur `main` (*Settings > Branches* : PR obligatoire,
1 approbation) pour que le compte robot d'Hermes ne puisse jamais y pousser directement.

> Analogie : ce dépôt est le plan de la maison, GitHub Actions est l'entreprise
> de construction. Si la maison brûle, on reconstruit la même avec le même plan.

Document de conception complet : *Architecture du serveur d'agents IA autonomes* (Claude Docs).

---

## Ce qui tourne sur le serveur

| Service | Rôle | Adresse (privée, via Tailscale) |
| --- | --- | --- |
| **Hermes** | Agent IA permanent, sur l'abonnement Claude Pro, avec ECC | `https://vps.<ton-réseau>.ts.net:8443` |
| **Homepage** | Tableau de bord, en deux pages : tes applis (`/#applis`) et le code (`/#code`) | `https://vps.<ton-réseau>.ts.net` |
| **Synchroniser** | Le bouton qui installe ce qui attend dans `main` | `https://vps.<ton-réseau>.ts.net/sync/` |
| **Tâches** | Donner du travail à Hermes depuis le téléphone | `https://vps.<ton-réseau>.ts.net:8443/taches/` |
| **Dozzle** | Logs en direct des conteneurs | `https://vps.<ton-réseau>.ts.net:10000` |
| **TSDProxy** | Si tu as donné la clé `tag:apps` : une adresse par appli (`https://hermes.…`, `https://home.…`, `https://hello.…`) | (interne) |
| **socket-proxy** | Accès en lecture seule à Docker pour les tableaux de bord | (interne) |
| **Traefik** | Seulement si `public_apps: true` : applis publiques via `sslip.io` | ports 80/443 |

## Les fichiers, et quand ils servent

| Fichier | Rôle | Quand il est utilisé |
| --- | --- | --- |
| `AGENTS.md` | **Les règles** de tout agent qui modifie ce dépôt (`CLAUDE.md` les reprend pour Claude) | Lu avant chaque modification |
| `docs/adr/` | Les décisions d'architecture et leurs raisons | Lu avant un changement, complété quand une décision change |
| `install.sh` | **Installation en une commande** sur le serveur | Une fois, à la main ; puis par `infra-sync` (`--apply`) |
| `scripts/infra-sync.sh` | Récupère `main` sur GitHub et relance l'installation si ça a changé | À chaque clic sur « Synchroniser » |
| `scripts/connecter-claude.sh` | Connecte ton compte Claude dans le conteneur d'Hermes | Fin de `install.sh`, ou à la main |
| `ansible/inventory-local.yml` | Dit à Ansible de configurer la machine sur laquelle il tourne | Par `install.sh` |
| `ansible/roles/homelab/` | Réglages d'un vrai PC (pas de veille, santé des disques, TRIM) | Si `server_type: homelab` (détecté par `install.sh`) |
| `docs/serveur-maison.md` | Guide : réinstaller un ancien PC en serveur | Avant `install.sh`, sur un PC à la maison |
| `stack/bouton/` | Le bouton « Synchroniser » du tableau de bord | En permanence, à `https://<serveur>/sync/` |
| `ansible/roles/synchro/` | Installe le service `infra-sync` et la sonnette qui le lance | Par `install.sh` (mode `local`) |
| `.github/workflows/bootstrap.yml` | Première installation du VPS (passe par l'IP publique, puis la ferme) | Une fois, à la main (bouton *Run workflow*) |
| `.github/workflows/deploy.yml` | Autre méthode : GitHub applique le dépôt sur le serveur via Tailscale | À chaque fusion dans `main`, **si** la variable `DEPLOY_MODE=ci` existe |
| `.github/workflows/check.yml` | Vérifie une PR **sans aucun secret** (syntaxe, secrets en clair, zones réservées, statut ADR) | À chaque pull request |
| `.github/workflows/tailscale-acl.yml` | Applique les règles d'accès du réseau privé | Quand `tailscale/policy.hujson` change |
| `ansible/site.yml` | L'état voulu du serveur (rôles base, tailscale, docker, stack) | Lancé par `deploy.yml` |
| `ansible/bootstrap.yml` | Création de l'utilisateur `deploy` et entrée dans Tailscale | Lancé par `bootstrap.yml` |
| `ansible/group_vars/all.yml` | **Les réglages** : nom du réseau Tailscale, applis publiques ou non… | À chaque exécution d'Ansible |
| `stack/<service>/compose.yaml` | Un service du socle | Lancé par le rôle `stack` |
| `apps/<nom>/compose.yaml` | **Une appli = un dossier.** Ajouter un dossier = déployer une appli | Lancé par le rôle `stack` |
| `stack/hermes/config.yaml` | Configuration d'Hermes (modèle Claude, préparation multi-IA) | Copié sur le serveur puis lu au démarrage d'Hermes |
| `stack/hermes/SOUL.md` | Les règles de travail d'Hermes | Lu par Hermes |
| `secrets/<stack\|apps>/<nom>.env` | Secrets **chiffrés** avec SOPS | Déchiffrés par `deploy.yml`, installés en `.env` (root seul) |
| `tailscale/policy.hujson` | Qui a le droit de joindre quoi dans le réseau privé | Lancé par `tailscale-acl.yml` |

---

## Autre méthode : tout piloter depuis GitHub Actions (mode « ci »)

Plus long à préparer (environ 45 minutes), utile si tu veux que GitHub pousse les
changements au serveur au lieu que le serveur vienne les chercher. Il faut alors créer
la variable de dépôt `DEPLOY_MODE` = `ci` (*Settings > Secrets and variables > Actions > Variables*).
Les étapes 3 et 5 servent aussi à la méthode `install.sh` (clé `tag:apps`, compte robot).

### 1. Sur ton PC : deux clés

```bash
# Clé SSH dédiée au pipeline (sans phrase de passe : c'est un robot qui l'utilise)
ssh-keygen -t ed25519 -N "" -C "deploy-infra" -f ~/.ssh/deploy-infra

# Clé de chiffrement des secrets (outil "age")
# Installer age et sops : https://github.com/FiloSottile/age et https://github.com/getsops/sops
age-keygen -o ~/age-infra.txt
# La ligne "# public key: age1..." = clé PUBLIQUE -> à mettre dans .sops.yaml
# La ligne "AGE-SECRET-KEY-..."    = clé PRIVÉE   -> secret GitHub SOPS_AGE_KEY, + gestionnaire de mots de passe
```

### 2. Commander le VPS chez OVHcloud

- Offre **VPS-2**, image **Debian 12**, datacenter en France.
- Dans le champ **clé SSH**, coller le contenu de `~/.ssh/deploy-infra.pub`.
- Noter l'**IP** du VPS et le **nom d'utilisateur** indiqué (en général `debian`).

### 3. Compte Tailscale (gratuit)

Dans la [console Tailscale](https://login.tailscale.com/admin) :

1. Onglet **Access controls** : coller le contenu de `tailscale/policy.hujson` (première fois seulement ; ensuite c'est GitOps).
2. **Settings > Keys** : créer une clé d'enregistrement *réutilisable : non*, *étiquette : `tag:vps`* → secret `TS_AUTHKEY`.
3. Créer une seconde clé, *réutilisable : oui*, *étiquette : `tag:apps`* → pour TSDProxy (étape 6).
4. **Settings > OAuth clients** : un client avec le droit `auth_keys` en écriture et l'étiquette `tag:ci` → secrets `TS_OAUTH_CLIENT_ID` et `TS_OAUTH_SECRET`.
5. *(Optionnel)* un second client OAuth avec le droit `policy_file` → secrets `TS_ACL_OAUTH_CLIENT_ID` et `TS_ACL_OAUTH_SECRET`.
6. Onglet **DNS** : activer MagicDNS et HTTPS, noter le nom du réseau (`xxxx.ts.net`) → `tailnet_domain` dans `ansible/group_vars/all.yml`.

### 4. Secrets GitHub du dépôt

*Settings > Secrets and variables > Actions > New repository secret* :

| Secret | Valeur |
| --- | --- |
| `VPS_IP` | IP publique du VPS |
| `VPS_BOOTSTRAP_USER` | Utilisateur fourni par OVHcloud (ex. `debian`) |
| `DEPLOY_SSH_KEY` | Contenu de `~/.ssh/deploy-infra` (la clé **privée**) |
| `SOPS_AGE_KEY` | La ligne `AGE-SECRET-KEY-...` |
| `TS_AUTHKEY` | Clé Tailscale `tag:vps` |
| `TS_OAUTH_CLIENT_ID` / `TS_OAUTH_SECRET` | Client OAuth `tag:ci` |

### 5. Compte robot GitHub pour Hermes

Pour que les actions d'Hermes soient tracées à part, et qu'il ne puisse pas déployer :

1. Créer un second compte GitHub (ex. `etpodex-hermes`), l'inviter en **collaborateur** (droit *Write*) sur ce dépôt.
2. Avec ce compte : *Settings > Developer settings > Personal access tokens (classic)*, cocher **uniquement `repo`**
   (surtout pas `workflow` : sans lui, GitHub refuse toute modification de `.github/workflows/`).

### 6. Secrets chiffrés

```bash
# Secrets d'Hermes
cp secrets/stack/hermes.env.example secrets/stack/hermes.env
nano secrets/stack/hermes.env            # bot Telegram, ton ID Telegram, jeton du compte robot
./scripts/chiffrer-secret.sh secrets/stack/hermes.env

# Clé Tailscale de TSDProxy (clé "tag:apps" de l'étape 3)
cp secrets/stack/tsdproxy.env.example secrets/stack/tsdproxy.env
nano secrets/stack/tsdproxy.env
./scripts/chiffrer-secret.sh secrets/stack/tsdproxy.env

git add secrets .sops.yaml ansible/group_vars/all.yml
git commit -m "Secrets et réglages initiaux" && git push
```

### 7. Lancer le pipeline

1. Onglet **Actions > bootstrap > Run workflow**, taper `oui`.
   Le VPS est sécurisé, rejoint Tailscale, puis le SSH public est **fermé**.
2. Le déploiement complet s'enchaîne tout seul (5 à 10 minutes).
3. **Connecter Claude, une seule fois** (le login demande un navigateur) :

   ```bash
   ssh -i ~/.ssh/deploy-infra deploy@vps            # via Tailscale
   sudo docker exec -it hermes claude auth login    # suivre le lien affiché
   ```

4. Ouvrir `https://home.<ton-réseau>.ts.net` : l'appli **Hello** doit apparaître.

---

## Au quotidien

1. Tu demandes à Hermes (Telegram) : « installe-moi un Vaultwarden ».
2. Hermes crée `apps/vaultwarden/compose.yaml` sur une branche et ouvre une PR.
3. `check.yml` vérifie la PR.
4. Tu relis, tu fusionnes : tu cliques sur « Synchroniser », l'appli apparaît dans Homepage.

## Donner des tâches depuis le téléphone

L'appli **Tâches** (`apps/taches/`) affiche le tableau de tâches (Kanban) d'Hermes. Tu écris
une tâche, il la réalise pendant ton absence, puis un second passage, avec une mémoire
neuve, la relit avant de la terminer.

**Première fois**, sur le téléphone :

1. Installe **Tailscale**, connecte-toi au même compte et active-le.
2. Ouvre `https://vps.<ton-réseau>.ts.net:8443/taches/` et connecte-toi avec l'identifiant d'Hermes.
3. Menu du navigateur > **Ajouter à l'écran d'accueil**.

| Dans l'appli | Ce que cela veut dire | Colonne d'Hermes |
| --- | --- | --- |
| **Hermes attend ta réponse** | Réponds, puis relance | Blocked |
| **En cours** | Hermes réalise la tâche, ou la relit | Running, Review |
| **En attente** | Hermes la prendra à son tour, une à la fois | Ready, Todo, Scheduled |
| **Brouillons** | Rien ne démarre | Triage |
| **Terminées** | Réalisées et relues | Done |

L'appli n'envoie pas de notification : il faut l'ouvrir pour voir les réponses. Elle ne
fonctionne pas avec TSDProxy, qui donne une autre adresse à Hermes.

La méthode imposée à Hermes est dans `stack/hermes/skills/dev/SKILL.md`. Le code produit est
dans `/srv/data/hermes/projets/` sur le serveur. `hermes_dev: false` retire la méthode.

## Sécurité, en résumé

- **Zero Trust** : aucun port d'administration sur Internet, tout passe par Tailscale.
- **Moindre privilège** : Hermes n'a ni socket Docker, ni droit sur les workflows, ni clé de déchiffrement.
- **Défense en profondeur** : pare-feu UFW + règles Tailscale + réseaux Docker séparés + conteneurs sans privilèges.
- **Need to know** : chaque secret n'est déchiffré que là où il sert.
- **Traçabilité** : chaque changement est un commit ; `git revert` annule n'importe quelle action.

## Ce qui est installé dans Hermes

- **Claude Code** (CLI officiel) et le plugin Hermes **Claude Subscription DirectSDK** :
  Hermes utilise ton abonnement Claude Pro, sans clé d'API.
- **ECC** (*Everything Claude Code*) : agents, skills et commandes en plus pour Claude Code,
  installé comme plugin. C'est du code tiers : mets `hermes_ecc: false` dans
  `ansible/group_vars/all.yml` pour ne pas l'installer.

## À vérifier au premier déploiement

Les points marqués `[À VÉRIFIER]` dans les fichiers n'ont pas pu être testés sans serveur :
versions exactes des images, nom des clés de configuration Hermes (`webapp`),
syntaxe TSDProxy, commandes `claude plugin` pour ECC.
