# Tableau de bord, bouton et applis

**En schéma** : [conteneur et volume](#schema-conteneur).

## stack/dashboard/compose.yaml

**Rôle global** : le tableau de bord, en quatre conteneurs. **Quand** : premier projet lancé par Ansible.

### Lignes 1 à 20 : socket-proxy

@@ stack/dashboard/compose.yaml 1 20

- `/var/run/docker.sock` est la porte de commande de Docker. Qui la contrôle contrôle le serveur.
- Le proxy ouvre des familles de requêtes avec `1` et les ferme avec `0`. `POST: 0` interdit toute modification.
- Le `:ro` du volume ne suffit pas : il protège le **fichier** socket, pas les ordres qui passent dedans. C'est `POST: 0` qui protège.
- `privileged: true` est un gros droit, accepté ici car l'image le demande. En échange, son réseau est coupé d'Internet.

### Lignes 22 à 37 : Homepage

@@ stack/dashboard/compose.yaml 22 37

- `depends_on` règle l'ordre de démarrage, sans attendre que l'autre soit vraiment prêt.
- `HOMEPAGE_ALLOWED_HOSTS` : la page refuse un nom d'hôte inconnu. Une adresse absente de cette liste donne une erreur.
- `${SERVER_FQDN:-vps.example.ts.net}` : la valeur de `common.env`, ou un exemple si elle manque.
- Deux réseaux : `socket` pour lire Docker, `admin` pour être joint.

### Lignes 39 à 57 : Dozzle

@@ stack/dashboard/compose.yaml 39 57

- `tcp://socket-proxy:2375` : Docker fournit un DNS interne, le nom du conteneur sert d'adresse.
- Les `labels` ne changent rien au conteneur. Ce sont des étiquettes que Homepage vient lire.

### Lignes 59 à 92 : le bouton et les réseaux

@@ stack/dashboard/compose.yaml 59 92

- `build: ./bouton` : l'image est construite sur le serveur, à partir du dossier `bouton/`.
- Deux volumes, deux sens : `/sonnette` est écrit par le bouton, `/suivi` est seulement lu (`:ro`). S'ils ne faisaient qu'un, un bouton piraté pourrait piéger les fichiers que root écrit.
- `homepage.widget.type: iframe` affiche la page du bouton **dans** le tableau de bord. `homepage.id` lui donne un nom, que `custom.css` utilise pour le placer en haut à droite.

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

**Rôle global** : l'apparence et les sources du tableau de bord. **Quand** : lus par le conteneur `homepage`.

`settings.yaml` : titre, langue, thème et disposition. Les noms sous `layout` doivent correspondre aux `homepage.group` des labels, et `tab` range chaque groupe sur une page.

@@ stack/dashboard/homepage/settings.yaml 1 28

`custom.css` : ce que Homepage ne sait pas régler lui-même, ici la place du bouton « Synchroniser ». `@media (min-width: 1024px)` limite une règle aux écrans larges.

@@ stack/dashboard/homepage/custom.css 1 12

`docker.yaml` : où trouver la liste des conteneurs. `local` est un nom libre.

@@ stack/dashboard/homepage/docker.yaml 1 5

`services.yaml` : une liste vide (`[]`), car les applis se déclarent par leurs labels.

@@ stack/dashboard/homepage/services.yaml 1 3

`widgets.yaml` : processeur, mémoire et disque en haut de page.

@@ stack/dashboard/homepage/widgets.yaml 1 5

`bookmarks.yaml` : des liens simples. L'imbrication est groupe, puis nom, puis adresse.

@@ stack/dashboard/homepage/bookmarks.yaml 1 14

## apps/hello/compose.yaml

**Rôle global** : l'appli de test, et le modèle à copier. **Quand** : lancée par Ansible, après les services de base.

@@ apps/hello/compose.yaml 1 25

- Pas de `container_name` : Compose invente `hello-hello-1` (projet, service, numéro).
- `read_only: true` : un attaquant ne peut pas écrire de fichier dans le conteneur.
- La carte Hello n'a pas de lien : l'appli n'a pas d'adresse. Les deux dernières lignes de commentaire disent comment lui en donner une.

## apps/doc/compose.yaml

**Rôle global** : la doc que tu es en train de lire. **Quand** : lancée par Ansible, comme toutes les applis.

@@ apps/doc/compose.yaml 1 27

- `busybox` est une image minuscule qui contient un petit serveur web. La page est un simple fichier, donc rien de plus n'est nécessaire.
- `127.0.0.1:8081:8080` se lit « adresse du serveur, port du serveur, port du conteneur ». C'est `tailscale serve` qui la publie ensuite en HTTPS sur le port 8444.
- La page est fabriquée par `docs/manuel/construire.py`, à partir des fichiers `.md` voisins.

## apps/taches/

**Rôle global** : l'appli de téléphone qui affiche le tableau de tâches d'Hermes. **Quand** : le conteneur est lancé par Ansible ; les fichiers de `site/` sont exécutés par le navigateur du téléphone à chaque ouverture.

@@ apps/taches/compose.yaml 1 30

- Le conteneur ne fait que distribuer des fichiers. Il ne connaît aucun mot de passe et ne parle pas à Hermes.

Le cœur de `site/app.js` est la **définition de la fonction** `appeler`, utilisée par toutes les autres pour parler à Hermes :

@@ apps/taches/site/app.js 27 45

- `fetch` envoie la demande. Le navigateur joint le **cookie de session** d'Hermes, parce que la page a la même adresse : c'est la règle de la **même origine**.
- Code 401 : tu n'es pas connecté, la page t'envoie vers la connexion d'Hermes.
- Les textes écrits par l'agent sont affichés avec `textContent`, jamais comme du HTML. C'est la protection contre l'injection de script (**XSS**).
