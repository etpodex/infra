# Paperclip, le bureau des agents

Une image pour le situer : Paperclip est un **bureau**. Chaque agent y a une fiche de poste (ses consignes), un badge (ses droits) et une pile de dossiers (ses tâches). Toi, tu es le patron : tu confies un dossier, l'agent le traite, tu valides.

```text
toi, par Tailscale (port 8445)
 └─ paperclip            le bureau
     ├─ paperclip-base     la base
     └─ paperclip-atelier  les agents
```

## Pourquoi un atelier à part ?

Le bureau garde les mots de passe et les dossiers de tout le monde. Un agent qui y travaillerait pourrait fouiller les tiroirs. Il travaille donc dans une autre pièce, l'**atelier**, où il n'y a rien à prendre :

| Depuis l'atelier | Résultat de l'essai |
| --- | --- |
| Lire les secrets de Paperclip | ✕ Absents |
| Joindre la base de données | ✕ Introuvable |
| Aller sur Internet | ✕ Coupé |
| Joindre le serveur | ✕ Coupé |
| Modifier un programme de l'atelier | ✕ Lecture seule |
| Écrire dans `/travail` | ✓ Oui |
| Parler à Paperclip, avec sa clé | ✓ Oui |

- **Une vraie IA aura besoin d'Internet.** Ce sera un réglage à ouvrir à ce moment-là, et ta décision.
- **Un seul atelier pour tous** : deux agents verraient les fichiers l'un de l'autre.

Tes dix choix et les limites connues sont dans l'ADR 0007 (`docs/adr/0007-paperclip.md`).

## Avant le premier clic sur « Synchroniser »

Une **image Docker**, c'est un programme livré avec tout ce qu'il lui faut. Celle de Paperclip est grosse, car elle contient aussi les outils de plusieurs IA : environ **5 Go à télécharger**, 11 Go sur le disque. L'atelier réutilise la même, donc presque rien en plus. Le clic s'arrête au bout de 30 minutes : télécharge-la donc avant, tranquillement. Si ça coupe, relance la même commande.

```bash
df -h /        # colonne « Avail » : il faut au moins 25 Go libres
sudo docker pull ghcr.io/paperclipai/paperclip:2026.1221.0@sha256:44a97d91f39f463c365e251a331a5a0f31e69c098ecebaeda621f3494bb52470
```

## Première ouverture

1. Ouvre `https://<serveur>:8445` et crée ton compte. L'adresse e-mail sert seulement d'identifiant, rien n'est envoyé.
2. Clique sur **Claim this instance** : tu deviens l'administrateur.
3. Donne un nom à ton organisation. À l'étape suivante, « Create your first agent », arrête-toi là et ouvre à nouveau `https://<serveur>:8445` : aucune IA n'est nécessaire. Un agent « General » apparaît, en pause. Il ne fait rien tant que tu ne termines pas son réglage.
4. **Avant de créer un agent**, règle l'atelier, sur le serveur : `sudo docker exec -it paperclip node /outils/regler-atelier.mjs`. Ouvre le lien affiché et accepte. Sans cette étape, les agents travailleraient dans le bureau, à côté des secrets.
5. Demande ensuite la fermeture des inscriptions : c'est une ligne à changer, par une PR.

## Créer un agent

- **Lieu de travail** : laisse celui par défaut, l'atelier. Avec « Local », il irait dans le bureau, à côté des secrets.
- **Droits** : dans ses réglages, coupe les trois interrupteurs : **Can create new agents**, **Can create/import skills** et **Can assign tasks**.
- **Rythme** : coupe **Heartbeat on interval**, pour qu'il ne travaille que sur ton ordre.
- **Limite** : il peut lire les tâches des autres agents, les commenter et les modifier. L'interface de cette version n'a pas de réglage pour cela, il faut passer par du code. Sans effet avec un seul agent.
- **Tu as déjà créé « Recherche »** (l'ancien faux agent) ? Supprime-le dans Paperclip avec **Terminate**, et ne le réutilise pas : il travaille dans le bureau, pas dans l'atelier.

## stack/paperclip/compose.yaml

**Rôle global** : décrit les trois conteneurs. **Quand** : lu à chaque passage d'Ansible, par `conteneurs/lancer.yml`.

### Le bureau : paperclip

@@ stack/paperclip/compose.yaml 1 60

- `2026.1221.0@sha256:…` : la version, puis l'**empreinte**, un code calculé sur le contenu de l'image. Si quelqu'un remplaçait l'image derrière ce numéro, Docker la refuserait.
- `user: "1000:1000"` et `cap_drop: [ALL]` : le programme n'est jamais root et n'a aucun droit spécial. C'est le **moindre privilège**.
- `HOST: 0.0.0.0` veut dire « écoute sur toutes les adresses **du conteneur** ». C'est la ligne `ports`, avec `127.0.0.1:`, qui garde la porte fermée côté Wi-Fi.
- `PAPERCLIP_PUBLIC_URL` et `PAPERCLIP_ALLOWED_HOSTNAMES` : les deux seuls noms sous lesquels Paperclip accepte d'être appelé. Le premier est pour toi, le second pour l'atelier.
- `depends_on` avec `service_healthy` : attend que la base réponde vraiment, pas seulement qu'elle soit lancée.
- `healthcheck` : Docker interroge Paperclip toutes les 30 secondes. **À savoir** : juste après une sauvegarde, `docker ps` affiche « unhealthy » jusqu'au contrôle suivant, car il vient d'être figé.
- **Mettre à jour** : change le numéro et l'empreinte, ici **et** dans `atelier/Dockerfile`. L'empreinte est donnée par `docker buildx imagetools inspect ghcr.io/paperclipai/paperclip:<version>`.

### La pièce des agents : atelier

@@ stack/paperclip/compose.yaml 62 80

- Pas de ligne `env_file` : c'est ce qui le prive des secrets de Paperclip.
- `entrypoint` : au lieu de Paperclip, il lance `sshd`, un programme qui attend qu'on frappe à la porte avec la bonne clé.
- `read_only: true` : tout est en lecture seule, sauf `/travail` et `/tmp`.
- **Vérifier** : `sudo docker logs paperclip-atelier` montre chaque entrée, avec « Accepted publickey ».

### La base et les réseaux

@@ stack/paperclip/compose.yaml 81 114

- Trois réseaux : `base` relie Paperclip à PostgreSQL, `atelier` le relie à ses agents, `sortie` lui donne Internet. Seul Paperclip est dans les trois : l'atelier ne voit donc jamais la base.
- `internal: true` coupe Internet. `isolated` retire aussi l'adresse du serveur dans ce réseau : l'atelier ne peut même pas frapper à sa porte.
- `user: "70:70"` : le compte `postgres` de l'image `alpine`. Le dossier `/srv/data/paperclip-base` lui appartient.
- **Vérifier** : `sudo docker exec paperclip-base psql -U paperclip -c '\dt'` liste les tables.

## stack/paperclip/atelier/Dockerfile

**Rôle global** : la recette de l'image de l'atelier. **Quand** : par Ansible, seulement si elle a changé.

@@ stack/paperclip/atelier/Dockerfile 1 11

- `FROM` part de l'image de Paperclip : Docker ne garde qu'une copie des 11 Go communs.
- `rm … ssh_host_*` efface les clés créées par l'installation : une clé rangée dans une image serait la même partout. Les vraies viennent du serveur.
- `USER node` : après l'installation, plus rien ne tourne en root.

## stack/paperclip/atelier/sshd_config

**Rôle global** : les règles de la porte de l'atelier. **Quand** : lu au démarrage de l'atelier.

@@ stack/paperclip/atelier/sshd_config 1 16

- `AcceptEnv` : les quatre seules valeurs que Paperclip peut faire entrer. Ses mots de passe n'y sont pas.
- `DisableForwarding` interdit les **tunnels** : personne ne peut se servir de la porte pour atteindre un autre réseau.

## stack/paperclip/outils/regler-atelier.mjs

**Rôle global** : le réglage qui envoie tous les agents dans l'atelier. **Quand** : par toi, une seule fois, avant de créer un agent. Le relancer ne casse rien.

### Parler à Paperclip

@@ stack/paperclip/outils/regler-atelier.mjs 1 33

- `api` est une **définition de fonction** : elle envoie une demande à Paperclip et rend sa réponse. Elle est appelée partout dans la suite.
- `authorization: Bearer …` présente la clé, comme un badge devant un lecteur.
- `demanderUneCle` affiche un lien. Tu acceptes dans ton navigateur, déjà connecté : le script reçoit une clé temporaire, jamais ton mot de passe.

### Choisir l'atelier

@@ stack/paperclip/outils/regler-atelier.mjs 34 61

- `defaultEnvironmentId` est le lieu de travail par défaut. Un agent créé plus tard ira donc dans l'atelier, sauf si tu choisis « Local » dans ses réglages.
- `finally` s'exécute même après une erreur : la clé est révoquée dans tous les cas.
