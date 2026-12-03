# infra : le serveur d'agents IA, décrit dans Git

Ce dépôt décrit **tout** le serveur : système, sécurité, conteneurs, agent Hermes,
applications. On ne se connecte jamais au serveur pour le modifier : on modifie
ce dépôt, et GitHub Actions applique les changements (principe **GitOps**).

> Analogie : ce dépôt est le plan de la maison, GitHub Actions est l'entreprise
> de construction. Si la maison brûle, on reconstruit la même avec le même plan.

Document de conception complet : *Architecture du serveur d'agents IA autonomes* (Claude Docs).

---

## Ce qui tourne sur le serveur

| Service | Rôle | Adresse (privée, via Tailscale) |
| --- | --- | --- |
| **Hermes** | Agent IA permanent, sur l'abonnement Claude Pro | `https://hermes.<ton-réseau>.ts.net` |
| **Homepage** | Tableau de bord de toutes les applis | `https://home.<ton-réseau>.ts.net` |
| **Dozzle** | Logs en direct des conteneurs | `https://logs.<ton-réseau>.ts.net` |
| **TSDProxy** | Donne une adresse `.ts.net` en HTTPS à chaque appli | (interne) |
| **socket-proxy** | Accès en lecture seule à Docker pour les tableaux de bord | (interne) |
| **Traefik** | Seulement si `public_apps: true` : applis publiques via `sslip.io` | ports 80/443 |

## Les fichiers, et quand ils servent

| Fichier | Rôle | Quand il est utilisé |
| --- | --- | --- |
| `.github/workflows/bootstrap.yml` | Première installation du VPS (passe par l'IP publique, puis la ferme) | Une fois, à la main (bouton *Run workflow*) |
| `.github/workflows/deploy.yml` | Applique tout le dépôt sur le serveur, via Tailscale | À chaque fusion dans `main` |
| `.github/workflows/check.yml` | Vérifie une PR **sans aucun secret** (syntaxe, secrets en clair, zones réservées) | À chaque pull request |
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

## Mise en place (une seule fois, environ 45 minutes)

Ces étapes créent des comptes et des clés : un robot ne peut pas les faire à ta place.
Tout le reste est automatique.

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
4. Tu relis, tu fusionnes : `deploy.yml` déploie, l'appli apparaît dans Homepage.

## Sécurité, en résumé

- **Zero Trust** : aucun port d'administration sur Internet, tout passe par Tailscale.
- **Moindre privilège** : Hermes n'a ni socket Docker, ni droit sur les workflows, ni clé de déchiffrement.
- **Défense en profondeur** : pare-feu UFW + règles Tailscale + réseaux Docker séparés + conteneurs sans privilèges.
- **Need to know** : chaque secret n'est déchiffré que là où il sert.
- **Traçabilité** : chaque changement est un commit ; `git revert` annule n'importe quelle action.

## À vérifier au premier déploiement

Les points marqués `[À VÉRIFIER]` dans les fichiers n'ont pas pu être testés sans serveur :
versions exactes des images, utilisateur interne de l'image Hermes, nom des clés de
configuration Hermes, syntaxe TSDProxy, variable `CLAUDE_CONFIG_DIR`.
