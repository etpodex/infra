# Tableau de bord, bouton et applis

**En schéma** : [conteneur et volume](#schema-conteneur).

## stack/dashboard/compose.yaml

**Rôle global** : le tableau de bord, en quatre conteneurs. **Quand** : premier projet lancé par Ansible.

Chaque service porte le même nom que son conteneur (`container_name`). Sans cette ligne, Compose invente « dossier-service-numéro », par exemple `doc-doc-1`.

### Lignes 1 à 17 : filtre-docker

@@ stack/dashboard/compose.yaml 1 17

- `/var/run/docker.sock` est la porte de commande de Docker. Qui la contrôle contrôle le serveur.
- Le `:ro` du volume ne suffit pas : il protège le **fichier** socket, pas les ordres qui passent dedans. C'est la liste du filtre qui protège.
- `privileged: true` est un gros droit, accepté ici car l'image le demande. En échange, son réseau est coupé d'Internet.

### Lignes 19 à 36 : tableau-de-bord (Homepage)

@@ stack/dashboard/compose.yaml 19 36

- `depends_on` règle l'ordre de démarrage, sans attendre que l'autre soit vraiment prêt.
- `HOMEPAGE_ALLOWED_HOSTS` : la page refuse un nom d'hôte inconnu. Une adresse absente de cette liste donne une erreur.
- `${SERVER_FQDN:-vps.example.ts.net}` : la valeur de `common.env`, ou un exemple si elle manque.
- Deux réseaux : `socket` pour lire Docker, `admin` pour être joint.
- `/var/lib/carte-tailscale` est monté en lecture seule (`:ro`) dans `/app/public/tailscale`. Homepage sert ce qui s'y trouve à l'adresse `/tailscale/…`, et va lui-même y lire la liste des appareils (voir `services.yaml`).

### Lignes 38 à 57 : journaux (Dozzle)

@@ stack/dashboard/compose.yaml 38 57

- `tcp://filtre-docker:2375` : Docker fournit un DNS interne, le nom du conteneur sert d'adresse.
- `DOZZLE_DISABLE_SETUP_WIZARD` : depuis la version 11, Dozzle ouvre un assistant de réglage au premier lancement. Ici, rien n'est gardé dans `/data` : il reviendrait à chaque recréation du conteneur. Le filtre refuse de toute façon les actions (arrêter, redémarrer).
- Les `labels` ne changent rien au conteneur. Ce sont des étiquettes que Homepage vient lire.

### Lignes 59 à 93 : bouton-synchroniser et les réseaux

@@ stack/dashboard/compose.yaml 59 93

- `build: ./bouton` : l'image est construite sur le serveur, à partir du dossier `bouton/`.
- Deux volumes, deux sens : `/sonnette` est écrit par le bouton, `/suivi` est seulement lu (`:ro`). S'ils ne faisaient qu'un, un bouton piraté pourrait piéger les fichiers que root écrit.
- `homepage.widget.type: iframe` affiche la page du bouton **dans** la carte du tableau de bord. Sans `homepage.href`, la carte n'ouvre rien d'autre. `homepage/custom.css` en fait une ligne, en haut à droite.

## stack/dashboard/filtre-docker/

**Rôle global** : un gardien entre Docker et les deux pages qui le lisent. **Quand** : en permanence. L'image est refaite si l'un des deux fichiers change.

### demandes-permises.cfg

@@ stack/dashboard/filtre-docker/demandes-permises.cfg 1 39

- Le filtre lit les règles **de haut en bas** et s'arrête à la première qui correspond. `http-request deny`, à la fin, refuse tout ce qui n'a pas été permis avant.
- `^` et `$` marquent le début et la fin de l'adresse : `/containers/json` est permis, `/containers/paperclip/json` ne l'est pas. La première est la liste, la seconde la fiche complète, mots de passe compris.
- **À savoir** : sans ces fiches, Dozzle n'affiche plus depuis quand un conteneur tourne, ni son état de santé, ni sa fiche détaillée, et il note des « 403 » dans ses propres journaux. C'est normal. La liste, les journaux et la consommation marchent.
- **À savoir** : si `filtre-docker` redémarre, recharge la page des journaux si elle était ouverte.
- **À savoir** : le contenu des journaux, les labels et la commande de lancement d'un conteneur restent lisibles. N'y mets donc jamais un mot de passe : sa place est dans un fichier `.env`.

### Dockerfile

@@ stack/dashboard/filtre-docker/Dockerfile 1 6

- **Mettre à jour** : prends l'empreinte du moment avec `docker buildx imagetools inspect ghcr.io/tecnativa/docker-socket-proxy:3.4` (ligne `Digest`), puis remplace-la.

## stack/dashboard/bouton/

**Rôle global** : le code du bouton « Synchroniser », qui montre ce qui attend dans `main`. **Quand** : le conteneur tourne en permanence, avec le reste du tableau de bord.

### Dockerfile

@@ stack/dashboard/bouton/Dockerfile 1 7

### serveur.py

@@ stack/dashboard/bouton/serveur.py 1 70

- `lire` et `etat` sont des **définitions de fonctions**, `Bouton` une **définition de classe**. Rien ne s'exécute avant la dernière ligne, qui démarre le serveur.
- `do_GET` est appelée quand le navigateur **demande** quelque chose, `do_POST` quand il **envoie** une action, donc le clic.
- `Sec-Fetch-Site` est ajouté par le navigateur, et une page web ne peut pas le falsifier.
- Les trois fichiers de `site/`, non repris ici, sont exécutés par ton navigateur : `index.html` contient les éléments, `style.css` leur apparence, et `page.js` compare ta version à `main` sur GitHub puis choisit quoi afficher. La liste des changements reste repliée : « Voir les N changements » la déplie, Échap la replie.

## stack/dashboard/homepage/

**Rôle global** : l'apparence et les sources du tableau de bord. **Quand** : lus par le conteneur `tableau-de-bord`.

`settings.yaml` : titre, langue, thème et disposition. Les noms sous `layout` doivent correspondre aux `homepage.group` des labels, et `tab` range chaque groupe sur une page. Sans `tab`, le groupe est sur les deux : c'est voulu pour le bouton « Synchroniser ».

@@ stack/dashboard/homepage/settings.yaml 1 35

- `title` est le nom de l'onglet du navigateur. Le même nom s'affiche en grand grâce au widget `greeting` de `widgets.yaml`.
- `header: false` cache le titre d'un groupe, quand il répéterait le nom de la page ou de la carte.
- **À savoir** : Homepage garde la page prête d'avance. Après un changement de ces fichiers, clique sur ↻ en bas de la page pour la voir à jour.

`docker.yaml` : où trouver la liste des conteneurs. `local` est un nom libre.

@@ stack/dashboard/homepage/docker.yaml 1 5

`services.yaml` : les cartes qui ne sont pas des conteneurs. Les applis, elles, se déclarent par leurs labels. Ici, une seule carte, « Réseau Tailscale » : une ligne par appareil, avec son état et la date où son accès expire.

@@ stack/dashboard/homepage/services.yaml 1 19

- `customapi` : un widget de Homepage qui lit un fichier JSON à une adresse. Ici, c'est Homepage lui-même qui sert le fichier écrit par `scripts/carte-tailscale.py`.
- `display: dynamic-list` : une ligne par élément de la liste `appareils`, avec `nom` à gauche et `acces` à droite.
- **Vérifier** : la dernière ligne, « Mis à jour », donne une heure de moins d'une minute.

`widgets.yaml` : le nom « Nexus », puis processeur, mémoire, disque, température du processeur et durée d'allumage en haut de page, puis la date et l'heure. La date et l'heure viennent du navigateur, pas du serveur.

@@ stack/dashboard/homepage/widgets.yaml 1 18

`bookmarks.yaml` : des liens simples. L'imbrication est groupe, puis nom, puis adresse.

@@ stack/dashboard/homepage/bookmarks.yaml 1 14

`custom.css` : le style « néon », chargé par ton navigateur en plus de celui de Homepage. Chaque règle choisit des éléments de la page (avant l'accolade), puis leur donne une apparence.

@@ stack/dashboard/homepage/custom.css 1 123

- `:root` définit les couleurs une seule fois, sous un nom (`--cyan`). Les règles suivantes les reprennent avec `var(--cyan)`.
- `!important` est nécessaire pour passer devant les couleurs prévues par Homepage.
- L'onglet ouvert est souligné : on le reconnaît même sans voir les couleurs.
- **Vérifier** : ouvre la page, puis appuie sur Tab. Chaque lien choisi est entouré d'un trait cyan.
- **À savoir** : les noms comme `.service-card` viennent de Homepage v2.11.0. Une nouvelle version peut les changer : regarde alors la page avant de fusionner.

La fin du fichier place le bouton « Synchroniser » : une ligne, en haut à droite sur un écran large, en haut de la page sur un téléphone.

- `li.service[data-name="Synchroniser"]` : la carte, retrouvée par son nom (`homepage.name`). Renommer la carte casserait ces règles.
- `:has(...)` : « le groupe qui contient cette carte ». Homepage ne donne pas de nom aux groupes.
- `@media (min-width: 1024px)` : seulement sur un écran large. Le bouton y a sa propre ligne, au-dessus des indicateurs et de l'heure (`margin-top` lui réserve la place).
- `position: absolute` : la ligne sort du flux de la page. Elle passe par-dessus ce qui est dessous, d'où le fond opaque pour la liste dépliée.

## apps/modele.yaml

**Rôle global** : le modèle à copier pour créer une appli. **Quand** : jamais lancé. Ansible ne cherche que les fichiers nommés `compose.yaml`, dans un dossier d'`apps/`.

@@ apps/modele.yaml 1 26

- `read_only: true` : un attaquant ne peut pas écrire de fichier dans le conteneur.
- La carte n'a pas de lien, car le modèle n'a pas d'adresse. Les deux dernières lignes de commentaire disent comment lui en donner une.

## apps/doc/compose.yaml

**Rôle global** : la doc que tu es en train de lire. **Quand** : lancée par Ansible, comme toutes les applis.

@@ apps/doc/compose.yaml 1 30

- `nginx` est un serveur web : il envoie au navigateur les fichiers de `site/`. L'étiquette `alpine-slim` désigne sa version la plus légère.
- `tmpfs: [/tmp]` : un dossier gardé en mémoire vive. Le reste du conteneur est en lecture seule.
- `127.0.0.1:8081:8080` se lit « adresse du serveur, port du serveur, port du conteneur ». C'est `tailscale serve` qui la publie ensuite en HTTPS sur le port 8444.
- La page est fabriquée par `docs/manuel/construire.py`, à partir des fichiers `.md` voisins.

`apps/doc/nginx.conf` (et sa copie pour Tâches) règle ce serveur web. **Quand** : lu au démarrage du conteneur.

@@ apps/doc/nginx.conf 1 23

- Un navigateur garde une copie des fichiers, son **cache**, pour aller plus vite. Sans consigne, il décide seul combien de temps : ton téléphone peut alors mélanger une page récente et un ancien programme.
- `Cache-Control: no-cache` ne veut pas dire « ne garde rien », mais « demande-moi d'abord si ça a changé ». Si non, nginx répond `304` et rien n'est retéléchargé.
- **Vérifier** : `curl -sI http://127.0.0.1:8081/ | grep -i cache` affiche `Cache-Control: no-cache`.

## apps/toeic/

**Rôle global** : réviser le Reading du TOEIC. **Quand** : le conteneur est lancé par Ansible ; l'appli, elle, tourne dans ton navigateur.

@@ apps/toeic/compose.yaml 1 34

- Le conteneur distribue les fichiers de `site/`, comme la doc, et garde un seul fichier : ta progression.
- **Deux dossiers** : `source/` contient le code que l'on modifie, `site/` le résultat fabriqué par `npm run build`. Le serveur n'a donc besoin ni de Node ni d'Internet pour cette appli.
- **Tes réponses** sont d'abord écrites dans la base IndexedDB de ton navigateur, puis envoyées dans `/srv/data/toeic/progression.json`. Ce fichier est donc dans la sauvegarde de chaque nuit.

`apps/toeic/nginx.conf` règle son serveur web. **Quand** : lu au démarrage du conteneur.

@@ apps/toeic/nginx.conf 23 31

- `PUT` est la demande « remplace ce fichier ». Elle n'est acceptée qu'à une seule adresse : impossible de modifier les pages de l'appli ou d'écrire ailleurs.
- **Deux appareils à la fois** : le serveur ne réfléchit pas, il range. C'est l'appli qui lit le fichier, le réunit avec ses propres réponses, puis le renvoie (`source/src/logique/fusion.ts`). Comme Git, elle compare avec le dernier point commun pour savoir qui a changé quoi.
- **Qui peut lire ou remplacer ce fichier** : tes appareils Tailscale, comme pour la doc, et les autres conteneurs du réseau `apps` (Tâches, Doc et tes applis). Hermes et Paperclip n'y sont pas. Il n'y a pas de mot de passe. L'appli vérifie tout ce qu'elle reçoit avant de l'utiliser.
- **Vérifier** : `sudo ls -l /srv/data/toeic`
- **Hors ligne** : un *service worker*, un petit programme gardé par le navigateur, sert une copie de l'appli quand le réseau manque.
- **À savoir** : après une mise à jour, la nouvelle version apparaît à l'ouverture suivante.

## apps/taches/

**Rôle global** : ta todo list. Cocher une ligne la confie à Claude ou à Hermes. **Quand** : le conteneur est lancé par Ansible ; les fichiers de `site/` sont exécutés par le navigateur du téléphone à chaque ouverture.

@@ apps/taches/compose.yaml 1 33

- Le conteneur ne fait que distribuer des fichiers. Il ne connaît aucun mot de passe et ne parle à aucune IA : c'est ton navigateur qui le fait.

Le cœur de `site/app.js` est la **définition de la fonction** `appeler`, utilisée par toutes les autres pour parler à l'une des deux IA :

@@ apps/taches/site/app.js 39 59

- `ia` vaut `claude` ou `hermes`. `IAS[ia]` donne l'adresse à appeler.
- `fetch` envoie la demande. Pour Hermes, le navigateur joint le **cookie de session** d'Hermes, parce que la page a la même adresse : c'est la règle de la **même origine**.
- Code 401 : tu n'es pas connecté, la page t'envoie vers la connexion d'Hermes.

Cocher une case appelle `confier` :

@@ apps/taches/site/app.js 96 116

- `changer` envoie un `PATCH`, c'est-à-dire « modifie seulement ces champs ». La ligne passe de l'état `triage` à `ready`. Claude démarre 10 secondes après, Hermes dans la minute.
- Chaque ligne n'existe qu'à un endroit : le tableau d'Hermes (`/srv/data/hermes`) ou la file de Claude (`/home/claude/taches.json`). Changer d'IA crée la ligne d'un côté et la retire de l'autre.
- **Onglets** : chaque ligne garde le nom de son onglet dans le champ `tenant`, prévu par le tableau d'Hermes et repris par `taches.py`. Ce champ est une clé qui ne change plus : le nom affiché est rangé à part, dans `/home/claude/onglets.json`. Renommer un onglet ne touche donc à aucune ligne, et marche même si une tâche y est en cours. Hermes ne permet pas de changer le `tenant` d'une ligne : la déplacer crée une nouvelle ligne et retire l'ancienne, comme pour un changement d'IA.
- En cas d'échec, `catch` décoche la case : l'écran ne dit jamais qu'une tâche est partie si elle ne l'est pas.
- « Annuler » remet la ligne dans la liste, même si l'IA vient de commencer.

Une protection vaut pour toute la page :

- Les textes écrits par l'agent sont affichés avec `textContent`, jamais comme du HTML. C'est la protection contre l'injection de script (**XSS**).
