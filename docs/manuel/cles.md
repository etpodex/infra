# Les clés

Une **clé** (ou jeton, ou mot de passe) prouve qui tu es. Celui qui la possède a tes droits : aucune n'est dans GitHub, car le dépôt est public. Ici, tu trouves où elles sont et comment les changer, jamais leur valeur.

[Voir le chemin d'un jeton en schéma](#schema-secrets)

## Tes clés à toi

| Clé | Ce qu'elle ouvre | Où elle est | La changer |
| --- | --- | --- | --- |
| Clé SSH | Une session sur le serveur | Privée : sur ton PC. Publique : dans `~/.ssh/authorized_keys` sur le serveur | `ssh-keygen` puis `ssh-copy-id` |
| Compte Tailscale | Ton réseau privé, donc toutes les adresses | Chez Tailscale | Dans ta console Tailscale |
| Compte GitHub | Le dépôt, donc ce qui s'installe | Chez GitHub | Dans tes réglages GitHub |
| Mot de passe d'Hermes | Son interface web, compte `admin` | `/etc/infra/secrets/stack/hermes.env` | Effacer sa ligne, puis `sudo ./install.sh` |
| Compte Paperclip | Le bureau des agents | Dans la base de Paperclip | Dans Paperclip |

## Les clés des agents

| Clé | Ce qu'elle ouvre | Où elle est | La changer |
| --- | --- | --- | --- |
| Connexion Claude d'Hermes | Ton abonnement Claude | `/srv/data/hermes/claude` | `sudo ./scripts/connecter-claude.sh` |
| Connexion Claude du serveur | Ton abonnement Claude | `/home/claude/.claude` | `sudo ./scripts/claude-serveur.sh connecter` |
| Connexion Claude des agents de Paperclip | Ton abonnement Claude | `/srv/data/paperclip-atelier/.claude` | `sudo ./scripts/paperclip.sh connecter` |
| `jeton` des notes | Ton dépôt de notes, et lui seul | `/etc/infra/secrets/paperclip/notes` | `sudo ./scripts/paperclip.sh notes` |
| `jeton` des PR, facultatif | Le dépôt `infra` : pousser une branche, ouvrir une PR | `/etc/infra/secrets/paperclip/pr` | `sudo ./scripts/paperclip.sh pr` |
| `GITHUB_TOKEN` de Claude, facultatif | Ouvrir une PR | `/etc/infra/secrets/claude.env` | `sudo ./scripts/claude-serveur.sh github` |
| `GITHUB_TOKEN` d'Hermes, facultatif | Ouvrir une PR avec le compte robot | `/etc/infra/secrets/stack/hermes.env` | `sudo ./install.sh --reconfigure` |
| `TELEGRAM_BOT_TOKEN`, facultatif | Parler à Hermes par Telegram | `/etc/infra/secrets/stack/hermes.env` | `sudo ./install.sh --reconfigure` |

**Attention** : `--reconfigure` repose toutes les questions. Une réponse vide efface l'ancien jeton.

## Les clés internes

Personne ne les tape : le serveur les tire au sort et s'en sert seul.

| Clé | Ce qu'elle ouvre | Où elle est | Qui s'en sert |
| --- | --- | --- | --- |
| `POSTGRES_PASSWORD` et `DATABASE_URL` | La base de Paperclip | `/etc/infra/secrets/stack/paperclip.env` | Paperclip et sa base |
| `BETTER_AUTH_SECRET` | Signe les connexions à Paperclip | Même fichier | Paperclip |
| `PAPERCLIP_AGENT_JWT_SECRET` | Signe la clé donnée à un agent pour une tâche | Même fichier | Paperclip |
| `PAPERCLIP_TOOL_ACTION_SIGNING_SECRET` | Signe les actions des outils | Même fichier | Paperclip |
| `master.key` | Chiffre les secrets que tu ranges dans Paperclip | `/srv/data/paperclip` | Paperclip |
| `cle` | La porte de l'atelier | `/etc/infra/secrets/paperclip/bureau`, et une copie dans les réglages de Paperclip | Paperclip |
| `hote` | Prouve que l'atelier est le vrai | `/etc/infra/secrets/paperclip/atelier` | L'atelier |
| `HERMES_DASHBOARD_BASIC_AUTH_SECRET` | Signe la connexion à l'interface d'Hermes | `/etc/infra/secrets/stack/hermes.env` | Hermes |
| Clé de machine Tailscale | Prouve que le serveur fait partie du réseau | Gérée par Tailscale | Le serveur |

**Changer `cle`** : il faut la remplacer aux deux endroits, sinon Paperclip garde l'ancienne pour le lieu « Atelier ».

La base reçoit tout le fichier `paperclip.env`, car il n'y en a qu'un par dossier de `stack/`. Elle ne se sert que du mot de passe.

## Une clé, du début à la fin

1. Tu la colles dans le terminal du serveur, quand `install.sh` la demande. Rien ne s'affiche.
2. Elle est écrite dans `/etc/infra/secrets`, lisible par root seulement.
3. Ansible en donne une copie au service qui en a besoin.
4. Chaque nuit, elle est sauvegardée avec le reste dans `/var/backups/infra`.

Jamais dans une conversation, une PR ou une commande : une commande reste dans l'historique.

## Si une clé a fuité

1. **Coupe-la à la source** : chez GitHub, Telegram, Claude ou Tailscale. L'effacer du serveur ne suffit pas.
2. **Crée la nouvelle** et donne-la avec la commande de la colonne « La changer ».
3. **Regarde** ce qui a été fait avec : PR ouvertes, appareils connectés, `sudo ./scripts/claude-serveur.sh journal`.

Une clé publiée dans Git y reste, même effacée ensuite : seule la coupure à la source protège.
