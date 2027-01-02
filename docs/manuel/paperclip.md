# Paperclip, le bureau des agents

Une image pour le situer : Paperclip est un **bureau**. Chaque agent y a une fiche de poste (ses consignes), un badge (ses droits) et une pile de dossiers (ses tâches). Toi, tu es le patron : tu confies un dossier, l'agent le traite, tu valides.

```text
toi, par Tailscale (port 8445)
 └─ paperclip               le bureau
     ├─ paperclip-base        la base
     └─ paperclip-atelier     les agents
         ├─ paperclip-passerelle  leur seule sortie, vers 12 sites
         ├─ leurs notes ─ paperclip-notes ─ ton dépôt privé ─ Obsidian
         └─ leur code ─── paperclip-pr ──── une PR, que toi seul fusionnes
```

## Pourquoi un atelier à part ?

Le bureau garde les mots de passe et les dossiers de tout le monde. Un agent qui y travaillerait pourrait fouiller les tiroirs. Il travaille donc dans une autre pièce, l'**atelier**, où il n'y a rien à prendre :

| Depuis l'atelier | Résultat de l'essai |
| --- | --- |
| Lire les secrets de Paperclip | ✕ Absents |
| Joindre la base de données | ✕ Introuvable |
| Aller sur Internet | ◐ 12 sites, par la passerelle |
| Joindre le serveur | ✕ Coupé |
| Modifier un programme de l'atelier | ✕ Lecture seule |
| Écrire dans `/travail`, `/obsidian` et `/publier` | ✓ Oui |
| Écrire sur GitHub avec ta clé | ✕ Elle n'y est pas |
| Parler à Paperclip, avec sa clé | ✓ Oui |

- **Une vraie IA a besoin d'Internet.** Elle sort par la passerelle, qui refuse tout le reste.
- **Un seul atelier pour tous** : les agents voient les fichiers les uns des autres, et la connexion Claude.

Tes choix et les limites connues sont dans l'ADR 0007 (`docs/adr/0007-paperclip.md`).

## La gauntlet loop

Une **gauntlet loop**, c'est une épreuve en boucle : un agent travaille, des juges très exigeants le contrôlent, et il recommence tant qu'ils ne sont pas tous d'accord. Comme un chantier qui ne se livre pas avant la signature de trois contrôleurs.

```text
ta tâche ─ Arbitre
            1. Éclaireur   cherche les faits, écrit les critères
            2. Artisan     écrit le code, les tests, la documentation
            3. trois juges, en même temps, sans se voir
                 un refus     retour à 2, avec les reproches
                 trois accords  la tâche te revient, à valider
```

| Agent | Ce qu'il fait |
| --- | --- |
| Arbitre | Un programme, pas une IA. Il confie chaque étape et compte les avis |
| Éclaireur (*findout*) | Cherche les faits et la **barre** : un vrai projet à égaler |
| Artisan | Écrit le code et sa documentation |
| Juge objectif | La demande est-elle remplie ? |
| Juge qualité | Est-ce aussi bon que la barre ? |
| Juge épreuve | Qu'est-ce qui casse ? Il lance le code |

### La préparer, une seule fois

Après un clic sur « Synchroniser », sur le serveur, dans le dossier du dépôt :

1. `sudo ./scripts/paperclip.sh connecter` : ouvre le lien affiché, puis colle le code.
2. `sudo ./scripts/paperclip.sh agents` : ouvre le lien et accepte. Chaque agent doit afficher ✓.
3. Sur GitHub, crée un dépôt **privé**, par exemple `notes`. Puis, dans *Settings > Developer settings > Fine-grained tokens*, crée une clé limitée à ce seul dépôt, avec le seul droit **Contents : Read and write**.
4. `sudo ./scripts/paperclip.sh notes` : donne le nom du dépôt, puis la clé.
5. Sur ton PC, `git clone` ce dépôt, puis dans Obsidian : **Ouvrir un dossier comme coffre**. L'extension *Git* d'Obsidian peut ensuite récupérer les nouveautés toute seule.

### La lancer

Dans Paperclip : **New task**, ton objectif, et confie-la à **Arbitre**. Une phrase suffit : « Plus de questions dans mon appli TOEIC ».

**Ce que tu n'as pas à répéter** est dans la fiche `stack/paperclip/outils/mes-applis.md` : où est chaque appli, ses règles, comment la vérifier. L'Arbitre y prend la partie « Toujours », plus les applis que ta demande nomme, par exemple « mon appli TOEIC » ou « mon appli Tâches ». Il te montre ce qu'il a retenu dans le premier commentaire. Une appli ou une règle en plus : modifie la fiche par une PR, puis « Synchroniser ».

Dans la description, trois réglages possibles :

- `3 tours` : la limite. Sans rien dire, c'est 4.
- `projet: mon-outil` : pour reprendre un projet existant de l'atelier.
- `dépôt: etpodex/infra` : pour travailler sur ton dépôt, donc sur tes applis, et recevoir une **PR**. Inutile pour une appli de ta fiche. Une fois les critères écrits, il ne change plus : crée une nouvelle tâche.

Pour une appli absente de la fiche, dis **où** est le travail. Dis toujours **combien** tu en veux, si ça compte.

**Commence petit**, avec « 2 tours ». Chaque tour lance quatre agents sur ton abonnement, partagé avec Hermes et Claude du serveur.

| La tâche te revient | Ce que tu fais |
| --- | --- |
| J'ai besoin d'une précision | Tu réponds en commentaire, puis tu la rends à Arbitre. Rien n'a encore été codé |
| Validée | Tu relis, puis tu la passes à « Done ». Ou tu écris ce qui te manque et tu la rends à Arbitre : un tour de plus |
| Pas validée, limite atteinte | Tu écris ta remarque, ou « 2 tours », en commentaire, puis tu la rends à Arbitre. Ou tu t'arrêtes là |
| Critères pas prêts, ou avis illisible | Tu lis la tâche de l'agent, tu précises en commentaire, puis tu la rends à Arbitre |

- **Le code** est sur le serveur, dans `/srv/data/paperclip-atelier/projets`. Il n'en sort que par une PR, si tu as donné un dépôt ou nommé une appli de ta fiche.
- **La documentation** arrive dans Obsidian : `Projets` pour chaque projet, `Boucles` pour le suivi et les avis.
- **Arrêter tout de suite** : mets Arbitre et l'agent en cours en pause, dans Paperclip.

### Recevoir une PR

Avec `dépôt:`, ou une appli de ta fiche, l'Arbitre fait une copie neuve de ton dépôt. Les juges lisent seulement ce qui change. Après leur accord, un conteneur à part ouvre la PR. Tu la lis, tu la fusionnes, puis tu cliques sur « Synchroniser ». Aucun agent ne touche au serveur.

**À préparer une fois** : sur GitHub, dans *Settings > Developer settings > Fine-grained tokens*, crée une clé limitée au dépôt `infra`, avec les seuls droits **Contents : Read and write** et **Pull requests : Read and write**. Puis lance `sudo ./scripts/paperclip.sh pr`.

- **Une remarque sur la PR ?** Écris-la dans la tâche Paperclip et rends-la à Arbitre : la même PR sera mise à jour.
- **`accord-ethan` est toujours rouge** sur ces PR, exprès : seul toi peux les fusionner, en cochant la case qui permet de passer outre. `check`, lui, doit être vert.
- **Tu l'as modifiée à la main ?** La boucle n'y touche plus, pour ne pas effacer ton travail. Exception : une retouche faite en réglant un conflit de fusion n'est pas repérée.
- **Rien ne s'ouvre ?** `sudo docker logs paperclip-pr` donne la raison. Après une attente, `sudo docker restart paperclip-pr` relance tout de suite.
- **Lis vraiment la PR.** Les juges sont des IA : ils peuvent se tromper, ou se faire piéger par un texte. Ta lecture est le dernier contrôle avant que du code tourne en root sur ton serveur.

## Avant le premier clic sur « Synchroniser »

Une **image Docker**, c'est un programme livré avec tout ce qu'il lui faut. Celle de Paperclip est grosse, car elle contient aussi les outils de plusieurs IA : environ **5 Go à télécharger**, 11 Go sur le disque. L'atelier réutilise la même, donc presque rien en plus. Le clic s'arrête au bout de 30 minutes : télécharge-la donc avant, tranquillement. Si ça coupe, relance la même commande.

```bash
df -h /        # colonne « Avail » : il faut au moins 25 Go libres
sudo docker pull ghcr.io/paperclipai/paperclip:2026.1221.0@sha256:44a97d91f39f463c365e251a331a5a0f31e69c098ecebaeda621f3494bb52470
```

## Première ouverture

1. Les inscriptions sont fermées. Sur une base vide, passe d'abord `PAPERCLIP_AUTH_DISABLE_SIGN_UP` à `"false"`, par une PR. Ouvre ensuite `https://<serveur>:8445` et crée ton compte. L'adresse e-mail sert seulement d'identifiant, rien n'est envoyé.
2. Clique sur **Claim this instance** : tu deviens l'administrateur.
3. Donne un nom à ton organisation. À l'étape suivante, « Create your first agent », arrête-toi là et ouvre à nouveau `https://<serveur>:8445` : aucune IA n'est nécessaire. Un agent « General » apparaît, en pause. Il ne fait rien tant que tu ne termines pas son réglage.
4. Sur le serveur, crée le faux agent : `sudo docker exec -it paperclip node /outils/recherche.mjs creer`. Ouvre le lien affiché et accepte. Il fait aussi de l'atelier le lieu de travail de tous les agents.
5. Dans Paperclip : **New task**, un titre, et confie-la à Recherche. Sa réponse arrive en quelques secondes, et la tâche revient dans ton **Inbox**. À toi de la passer à « Done ».
6. Remets ce réglage à `"true"`, par une PR : plus personne ne pourra s'inscrire.

## stack/paperclip/compose.yaml

**Rôle global** : décrit les six conteneurs. **Quand** : lu à chaque passage d'Ansible, par `conteneurs/lancer.yml`.

### Le bureau : paperclip

@@ stack/paperclip/compose.yaml 1 61

- `2026.1221.0@sha256:…` : la version, puis l'**empreinte**, un code calculé sur le contenu de l'image. Si quelqu'un remplaçait l'image derrière ce numéro, Docker la refuserait.
- `user: "1000:1000"` et `cap_drop: [ALL]` : le programme n'est jamais root et n'a aucun droit spécial. C'est le **moindre privilège**.
- `HOST: 0.0.0.0` veut dire « écoute sur toutes les adresses **du conteneur** ». C'est la ligne `ports`, avec `127.0.0.1:`, qui garde la porte fermée côté Wi-Fi.
- `PAPERCLIP_PUBLIC_URL` et `PAPERCLIP_ALLOWED_HOSTNAMES` : les deux seuls noms sous lesquels Paperclip accepte d'être appelé. Le premier est pour toi, le second pour l'atelier.
- `depends_on` avec `service_healthy` : attend que la base réponde vraiment, pas seulement qu'elle soit lancée.
- `healthcheck` : Docker interroge Paperclip toutes les 30 secondes. **À savoir** : juste après une sauvegarde, `docker ps` affiche « unhealthy » jusqu'au contrôle suivant, car il vient d'être figé.
- **Mettre à jour** : change le numéro et l'empreinte, ici **et** dans `atelier/Dockerfile`. L'empreinte est donnée par `docker buildx imagetools inspect ghcr.io/paperclipai/paperclip:<version>`.

### La pièce des agents : atelier

@@ stack/paperclip/compose.yaml 63 85

- Pas de ligne `env_file` : c'est ce qui le prive des secrets de Paperclip.
- `entrypoint` : au lieu de Paperclip, il lance `sshd`, un programme qui attend qu'on frappe à la porte avec la bonne clé.
- `read_only: true` : tout est en lecture seule, sauf `/travail`, `/obsidian`, `/publier` et `/tmp`.
- **Vérifier** : `sudo docker logs paperclip-atelier` montre chaque entrée, avec « Accepted publickey ».

### La sortie vers Internet : passerelle

@@ stack/paperclip/compose.yaml 87 101

- Elle est dans deux réseaux, `atelier` et `internet` : c'est la seule porte entre les deux.

### Le chemin vers Obsidian : notes

@@ stack/paperclip/compose.yaml 103 123

- Ce conteneur voit les notes en lecture seule (`:ro`) et la clé GitHub. Les agents, eux, ne voient pas la clé. C'est le **Need to Know**.
- **Vérifier** : `sudo docker logs paperclip-notes`

### Le chemin vers tes PR : pr

@@ stack/paperclip/compose.yaml 125 144

- Même principe que les notes : il lit ce que les agents déposent, et lui seul a la clé.

### La base et les réseaux

@@ stack/paperclip/compose.yaml 146 180

- Quatre réseaux : `base` relie Paperclip à PostgreSQL, `atelier` le relie à ses agents, `sortie` lui donne Internet, et `internet` sert à la passerelle, aux notes et aux PR. L'atelier ne voit donc jamais la base.
- `internal: true` coupe Internet. `isolated` retire aussi l'adresse du serveur dans ce réseau : l'atelier ne peut même pas frapper à sa porte.
- `user: "70:70"` : le compte `postgres` de l'image `alpine`. Le dossier `/srv/data/paperclip-base` lui appartient.
- **Vérifier** : `sudo docker exec paperclip-base psql -U paperclip -c '\dt'` liste les tables.

## stack/paperclip/atelier/Dockerfile

**Rôle global** : la recette de l'image de l'atelier. **Quand** : par Ansible, seulement si elle a changé.

@@ stack/paperclip/atelier/Dockerfile 1 13

- `FROM` part de l'image de Paperclip : Docker ne garde qu'une copie des 11 Go communs.
- `rm … ssh_host_*` efface les clés créées par l'installation : une clé rangée dans une image serait la même partout. Les vraies viennent du serveur.
- `COPY` : la passerelle, l'envoi des notes et l'ouverture des PR sont dans la même image. Un agent peut lire ces programmes, pas les modifier.
- `USER node` : après l'installation, plus rien ne tourne en root.

## stack/paperclip/atelier/sshd_config

**Rôle global** : les règles de la porte de l'atelier. **Quand** : lu au démarrage de l'atelier.

@@ stack/paperclip/atelier/sshd_config 1 18

- `AcceptEnv` : les quatre seules valeurs que Paperclip peut faire entrer. Ses mots de passe n'y sont pas.
- `DisableForwarding` interdit les **tunnels** : personne ne peut se servir de la porte pour atteindre un autre réseau.

- `SetEnv` donne à chaque agent ses réglages. `HTTPS_PROXY` est l'adresse de la passerelle : `claude`, `git`, `npm` et `pip` la lisent tous.

## stack/paperclip/atelier/passerelle.mjs

**Rôle global** : ne laisser sortir les agents que vers une liste de sites. **Quand** : en permanence, dans `paperclip-passerelle`.

@@ stack/paperclip/atelier/passerelle.mjs 1 39

- **L'idée** : un agent dit « CONNECT github.com:443 ». Si le nom est dans `SITES`, la passerelle relie les deux bouts. Sinon, elle répond 403, « interdit ».
- Elle ne déchiffre rien : elle est comme un standard téléphonique, qui connaît le numéro mais n'écoute pas.
- **Ajouter un site** : une ligne dans `SITES`, par une PR. Chaque site ouvert est aussi un endroit où un agent piégé pourrait envoyer des données.
- **Vérifier** : `sudo docker logs paperclip-passerelle` montre chaque refus.

## stack/paperclip/atelier/envoyer-notes.sh

**Rôle global** : copier les notes des agents dans ton dépôt privé. **Quand** : chaque minute, dans `paperclip-notes`.

@@ stack/paperclip/atelier/envoyer-notes.sh 1 48

- La première partie est une **boucle sans fin** : elle relance ce même fichier avec le mot `un-passage`, puis attend une minute.
- `git reset` repart toujours de GitHub : ce que tu as écrit entre-temps est gardé.
- `find` ne prend que de vrais fichiers de notes. Un lien posé par un agent vers un fichier secret ne serait pas suivi.
- Une note effacée par un agent reste dans ton dépôt. Si un dossier prend le nom d'une note déjà envoyée, il est ignoré, et le journal le dit.

## stack/paperclip/atelier/ouvrir-pr.mjs

**Rôle global** : ouvrir une PR avec le travail validé. **Quand** : chaque minute, dans `paperclip-pr`.

### Les outils

@@ stack/paperclip/atelier/ouvrir-pr.mjs 1 42

- `SECRET` est une **expression régulière** : elle reconnaît la forme d'une clé. Elle arrête une erreur, pas un agent malin qui déguiserait la clé.
- `class Refus` sépare deux cas : un refus est définitif, une panne se retente, de plus en plus rarement.

### Vérifier, puis publier

@@ stack/paperclip/atelier/ouvrir-pr.mjs 43 115

- Un **patch** est un fichier qui décrit seulement les différences. `git apply --cached` l'applique dans la mémoire de Git : rien n'est lancé.
- Un seul dépôt, des branches `paperclip/` seulement, aucun lien symbolique : tout le reste est refusé. Au-delà de cinq PR ouvertes, il attend.
- Il n'écrase jamais l'historique : une mise à jour est un commit de plus.

## stack/paperclip/outils/ssh_config

**Rôle global** : l'autre côté de la porte, le chemin de Paperclip vers l'atelier. **Quand** : lu à chaque lancement de Recherche ou d'Arbitre.

@@ stack/paperclip/outils/ssh_config 1 10

- `StrictHostKeyChecking yes` : si l'atelier ne présente pas la bonne clé, Paperclip refuse d'entrer.

## stack/paperclip/outils/commun.mjs

**Rôle global** : les fonctions dont les deux scripts suivants ont besoin. **Quand** : jamais seul, ils l'appellent.

### Parler à Paperclip

@@ stack/paperclip/outils/commun.mjs 1 31

- `api` est une **définition de fonction** : elle envoie une demande à Paperclip et rend sa réponse. Elle est appelée partout dans la suite.
- `export` la rend utilisable depuis un autre fichier.
- `authorization: Bearer …` présente la clé, comme un badge devant un lecteur.
- `demanderUneCle` affiche un lien. Tu acceptes dans ton navigateur, déjà connecté : le script reçoit une clé temporaire, jamais ton mot de passe.

### Choisir l'atelier

@@ stack/paperclip/outils/commun.mjs 33 51

- `defaultEnvironmentId` est le lieu de travail par défaut. Un agent créé plus tard ira donc dans l'atelier, sauf si tu choisis « Local » dans ses réglages.
- `dansLAtelier` prépare la commande d'un simple programme : `ssh`, puis ce qu'il faut lancer de l'autre côté.

### Limiter les droits

@@ stack/paperclip/outils/commun.mjs 53 67

- Les trois `PATCH` ferment ce que Paperclip laisse ouvert par défaut : embaucher, distribuer du travail, modifier ou commenter les autres tâches, régler les autres agents.
- **Essayé** avec la clé de l'Artisan : créer une tâche pour un juge, commenter la sienne, la modifier et embaucher sont refusés.

## stack/paperclip/outils/gauntlet.mjs

**Rôle global** : l'Arbitre de la gauntlet loop. **Quand** : avec `creer`, par toi, une fois. Avec `arbitrer`, par Paperclip, au début d'une boucle puis chaque fois qu'une étape est finie.

### Les réglages

@@ stack/paperclip/outils/gauntlet.mjs 1 30

- `TOURS` est le réglage que tu pourrais vouloir changer. `MODELE` ne sert qu'à la création : ensuite, l'IA se choisit dans Paperclip.

### Créer les agents

@@ stack/paperclip/outils/gauntlet.mjs 31 77

- `runner: 'legacy'` lance la commande `claude` de l'atelier, connectée à ton abonnement.
- `--disallowedTools` retire aux juges les outils qui modifient un fichier.
- Paperclip dit bonjour à chaque IA avant de l'activer. Un ✕ veut presque toujours dire que Claude n'est pas connecté.

### Retrouver les fichiers, lire les réponses

@@ stack/paperclip/outils/gauntlet.mjs 78 174

- `empreinte` calcule un **hash** : un code qui change dès qu'un seul caractère change. C'est le scellé posé sur le travail avant de le montrer aux juges.
- `difference` ne sert que pour un dépôt. Elle donne exactement ce que les juges ont lu : c'est cela, et rien d'autre, qui part dans la PR.
- `reperes` cherche dans `mes-applis.md` les titres que ta demande cite, sans tenir compte des accents ni des majuscules. Un `projet:` dans la description désactive cette recherche.
- `lireVerdict` cherche la ligne `VERDICT:`. Un avis sans verdict clair ne compte pas.

### Faire avancer la boucle

**Nature du bloc : la définition de la fonction `arbitrer`.** Elle est relancée à chaque étape et ne retient rien : elle relit les tâches déjà confiées pour savoir où elle en est.

@@ stack/paperclip/outils/gauntlet.mjs 175 246

- `confier` crée une tâche par agent, puis met la tienne en attente (`blocked`) jusqu'à ce qu'elles soient finies.
- `repere` : l'extrait de ta fiche est recopié dans un commentaire au départ. La modifier ne change donc pas une boucle déjà lancée.
- `idempotencyKey` : la même étape demandée deux fois ne crée qu'une tâche.
- `createdByAgentId === moi` : une fausse étape créée par un autre agent est ignorée.

@@ stack/paperclip/outils/gauntlet.mjs 247 288

- Les critères sont écrits avant le code, puis recopiés dans un commentaire que seul l'Arbitre peut écrire. Si l'Artisan les adoucit dans le fichier, la copie les remet.
- `ou.question` : l'Éclaireur a un doute. L'Arbitre te rend la tâche avec sa question, puis relance l'Éclaireur avec ta réponse.

@@ stack/paperclip/outils/gauntlet.mjs 289 306

- Un avis rendu sur une autre version est ignoré, et le juge recommence, une fois au plus.

@@ stack/paperclip/outils/gauntlet.mjs 307 345

- Les avis deviennent des notes, puis vient la décision : validé, arrêté, ou un tour de plus avec les reproches.

## stack/paperclip/outils/mes-applis.md

**Rôle global** : ta fiche de contexte, ce que tu n'as plus à répéter. **Quand** : lue par l'Arbitre, au début de chaque boucle.

@@ stack/paperclip/outils/mes-applis.md 1 26

- Un titre `##` contient les mots qui font reconnaître l'appli, séparés par des virgules. La partie « Toujours » sert à chaque demande.
- `dépôt:` dit où est le code. Les lignes suivantes deviennent des exigences, que les juges vérifient.

## stack/paperclip/outils/recherche.mjs

**Rôle global** : un faux agent, pour apprendre l'interface sans IA ni abonnement. **Quand** : avec `creer`, par toi, une seule fois. Avec `repondre`, par Paperclip, à chaque tâche confiée à Recherche.

### Créer l'agent

@@ stack/paperclip/outils/recherche.mjs 1 35

- `heartbeat` désactivé : l'agent ne se réveille pas seul. `wakeOnDemand` : il se réveille quand tu lui confies une tâche.
- `finally` s'exécute même après une erreur : la clé est révoquée dans tous les cas.

### Répondre à une tâche

@@ stack/paperclip/outils/recherche.mjs 36 58

- `process.env` contient ce que Paperclip donne au programme : sa clé, son numéro d'agent, le numéro du lancement.
- `in_review` veut dire « à valider ». Paperclip refuse ce statut si personne n'est chargé de valider, d'où `assigneeUserId`.
- La dernière partie choisit la fonction selon le mot écrit après le nom du fichier, `creer` ou `repondre`.
