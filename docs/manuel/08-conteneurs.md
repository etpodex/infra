# Tableau de bord, bouton et applis

**En schéma** : [conteneur et volume](#schema-conteneur).

## stack/dashboard/compose.yaml

**Rôle global** : le tableau de bord, en quatre conteneurs. **Quand** : premier projet lancé par Ansible.

Chaque service porte le même nom que son conteneur (`container_name`). Sans cette ligne, Compose invente « dossier-service-numéro », par exemple `doc-doc-1`.

### Lignes 1 à 20 : filtre-docker

@@ stack/dashboard/compose.yaml 1 20

- `/var/run/docker.sock` est la porte de commande de Docker. Qui la contrôle contrôle le serveur.
- Le proxy ouvre des familles de requêtes avec `1` et les ferme avec `0`. `POST: 0` interdit toute modification.
- Le `:ro` du volume ne suffit pas : il protège le **fichier** socket, pas les ordres qui passent dedans. C'est `POST: 0` qui protège.
- `privileged: true` est un gros droit, accepté ici car l'image le demande. En échange, son réseau est coupé d'Internet.

### Lignes 22 à 37 : tableau-de-bord (Homepage)

@@ stack/dashboard/compose.yaml 22 37

- `depends_on` règle l'ordre de démarrage, sans attendre que l'autre soit vraiment prêt.
- `HOMEPAGE_ALLOWED_HOSTS` : la page refuse un nom d'hôte inconnu. Une adresse absente de cette liste donne une erreur.
- `${SERVER_FQDN:-vps.example.ts.net}` : la valeur de `common.env`, ou un exemple si elle manque.
- Deux réseaux : `socket` pour lire Docker, `admin` pour être joint.

### Lignes 39 à 57 : journaux (Dozzle)

@@ stack/dashboard/compose.yaml 39 57

- `tcp://filtre-docker:2375` : Docker fournit un DNS interne, le nom du conteneur sert d'adresse.
- Les `labels` ne changent rien au conteneur. Ce sont des étiquettes que Homepage vient lire.

### Lignes 59 à 93 : bouton-synchroniser et les réseaux

@@ stack/dashboard/compose.yaml 59 93

- `build: ./bouton` : l'image est construite sur le serveur, à partir du dossier `bouton/`.
- Deux volumes, deux sens : `/sonnette` est écrit par le bouton, `/suivi` est seulement lu (`:ro`). S'ils ne faisaient qu'un, un bouton piraté pourrait piéger les fichiers que root écrit.
- `homepage.widget.type: iframe` affiche la page du bouton **dans** la carte du tableau de bord. Sans `homepage.href`, la carte n'ouvre rien d'autre.

## stack/dashboard/bouton/

**Rôle global** : le code du bouton « Synchroniser », qui montre ce qui attend dans `main`. **Quand** : le conteneur tourne en permanence, avec le reste du tableau de bord.

### Dockerfile

@@ stack/dashboard/bouton/Dockerfile 1 7

### serveur.py

@@ stack/dashboard/bouton/serveur.py 1 70

- `lire` et `etat` sont des **définitions de fonctions**, `Bouton` une **définition de classe**. Rien ne s'exécute avant la dernière ligne, qui démarre le serveur.
- `do_GET` est appelée quand le navigateur **demande** quelque chose, `do_POST` quand il **envoie** une action, donc le clic.
- `Sec-Fetch-Site` est ajouté par le navigateur, et une page web ne peut pas le falsifier.
- Les trois fichiers de `site/`, non repris ici, sont exécutés par ton navigateur : `index.html` contient les éléments, `style.css` leur apparence, et `page.js` compare ta version à `main` sur GitHub puis choisit quoi afficher.

## stack/dashboard/homepage/

**Rôle global** : l'apparence et les sources du tableau de bord. **Quand** : lus par le conteneur `tableau-de-bord`.

`settings.yaml` : titre, langue, thème et disposition. Les noms sous `layout` doivent correspondre aux `homepage.group` des labels, et `tab` range chaque groupe sur une page. Sans `tab`, le groupe serait sur les deux, en double : chaque groupe en a donc un.

@@ stack/dashboard/homepage/settings.yaml 1 32

- `title` est le nom de l'onglet du navigateur. Le même nom s'affiche en grand grâce au widget `greeting` de `widgets.yaml`.
- `header: false` cache le titre d'un groupe, quand il répéterait le nom de la page ou de la carte.
- **À savoir** : Homepage garde la page prête d'avance. Après un changement de ces fichiers, clique sur ↻ en bas de la page pour la voir à jour.

`docker.yaml` : où trouver la liste des conteneurs. `local` est un nom libre.

@@ stack/dashboard/homepage/docker.yaml 1 5

`services.yaml` : une liste vide (`[]`), car les applis se déclarent par leurs labels.

@@ stack/dashboard/homepage/services.yaml 1 3

`widgets.yaml` : le nom « Nexus », puis processeur, mémoire, disque, température du processeur et durée d'allumage en haut de page, puis la date et l'heure. La date et l'heure viennent du navigateur, pas du serveur.

@@ stack/dashboard/homepage/widgets.yaml 1 18

`bookmarks.yaml` : des liens simples. L'imbrication est groupe, puis nom, puis adresse.

@@ stack/dashboard/homepage/bookmarks.yaml 1 14

`custom.css` : le style « néon », chargé par ton navigateur en plus de celui de Homepage. Chaque règle choisit des éléments de la page (avant l'accolade), puis leur donne une apparence.

@@ stack/dashboard/homepage/custom.css 1 102

- `:root` définit les couleurs une seule fois, sous un nom (`--cyan`). Les règles suivantes les reprennent avec `var(--cyan)`.
- `!important` est nécessaire pour passer devant les couleurs prévues par Homepage.
- L'onglet ouvert est souligné : on le reconnaît même sans voir les couleurs.
- **Vérifier** : ouvre la page, puis appuie sur Tab. Chaque lien choisi est entouré d'un trait cyan.
- **À savoir** : les noms comme `.service-card` viennent de Homepage v1.4.0. Une nouvelle version peut les changer : regarde alors la page avant de fusionner.

## apps/modele.yaml

**Rôle global** : le modèle à copier pour créer une appli. **Quand** : jamais lancé. Ansible ne cherche que les fichiers nommés `compose.yaml`, dans un dossier d'`apps/`.

@@ apps/modele.yaml 1 26

- `read_only: true` : un attaquant ne peut pas écrire de fichier dans le conteneur.
- La carte n'a pas de lien, car le modèle n'a pas d'adresse. Les deux dernières lignes de commentaire disent comment lui en donner une.

## apps/doc/compose.yaml

**Rôle global** : la doc que tu es en train de lire. **Quand** : lancée par Ansible, comme toutes les applis.

@@ apps/doc/compose.yaml 1 28

- `busybox` est une image minuscule qui contient un petit serveur web. La page est un simple fichier, donc rien de plus n'est nécessaire.
- `127.0.0.1:8081:8080` se lit « adresse du serveur, port du serveur, port du conteneur ». C'est `tailscale serve` qui la publie ensuite en HTTPS sur le port 8444.
- La page est fabriquée par `docs/manuel/construire.py`, à partir des fichiers `.md` voisins.

## apps/taches/

**Rôle global** : ta todo list. Cocher une ligne la confie à Claude ou à Hermes. **Quand** : le conteneur est lancé par Ansible ; les fichiers de `site/` sont exécutés par le navigateur du téléphone à chaque ouverture.

@@ apps/taches/compose.yaml 1 31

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
