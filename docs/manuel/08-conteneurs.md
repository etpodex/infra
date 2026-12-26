# Tableau de bord, TSDProxy, Traefik et applis

**En schéma** : [conteneur et volume](#schema-conteneur).

## stack/dashboard/compose.yaml

**Rôle global** : trois conteneurs d'observation. **Quand** : premier projet lancé par le rôle `stack`.

### Lignes 1 à 20 : socket-proxy

@@ stack/dashboard/compose.yaml 1 20

- `/var/run/docker.sock` est la porte de commande de Docker. Qui la contrôle contrôle le serveur.
- Le proxy ouvre des familles de requêtes avec `1` et les ferme avec `0`. `POST: 0` interdit toute modification.
- Le `:ro` du volume ne suffit pas : il protège le **fichier** socket, pas les ordres qui passent dedans. C'est `POST: 0` qui protège.
- `privileged: true` est un gros droit, accepté ici car l'image le demande. En échange, son réseau est coupé d'Internet.

### Lignes 22 à 42 : Homepage

@@ stack/dashboard/compose.yaml 22 42

- `depends_on` règle l'ordre de démarrage, sans attendre que l'autre soit vraiment prêt.
- `HOMEPAGE_ALLOWED_HOSTS` : la page refuse un nom d'hôte inconnu. Une adresse absente de cette liste donne une erreur.
- `${SERVER_FQDN:-vps.example.ts.net}` : la valeur de `common.env`, ou un exemple si elle manque.
- Deux réseaux : `socket` pour lire Docker, `admin` pour être joint.

### Lignes 44 à 69 : Dozzle

@@ stack/dashboard/compose.yaml 44 69

- `tcp://socket-proxy:2375` : Docker fournit un DNS interne, le nom du conteneur sert d'adresse.
- Les `labels` ne changent rien au conteneur. Ce sont des étiquettes que Homepage et TSDProxy viennent lire.

## stack/bouton/

**Rôle global** : le bouton « Synchroniser » et la page qui montre ce qui attend dans `main`. **Quand** : le conteneur tourne en permanence, juste après le tableau de bord.

### compose.yaml

@@ stack/bouton/compose.yaml 1 36

- Deux volumes, deux sens : `/sonnette` est écrit par le bouton, `/suivi` est seulement lu (`:ro`). S'ils ne faisaient qu'un, un bouton piraté pourrait piéger les fichiers que root écrit.
- `homepage.widget.type: iframe` affiche la page du bouton **dans** la carte du tableau de bord.

### Dockerfile

@@ stack/bouton/Dockerfile 1 7

### serveur.py

@@ stack/bouton/serveur.py 1 70

- `lire` et `etat` sont des **définitions de fonctions**, `Bouton` une **définition de classe**. Rien ne s'exécute avant la dernière ligne, qui démarre le serveur.
- `do_GET` est appelée quand le navigateur **demande** quelque chose, `do_POST` quand il **envoie** une action, donc le clic.
- `Sec-Fetch-Site` est ajouté par le navigateur, et une page web ne peut pas le falsifier.
- Les trois fichiers de `site/`, non repris ici, sont exécutés par ton navigateur : `index.html` contient les éléments, `style.css` leur apparence, et `page.js` compare ta version à `main` sur GitHub puis choisit quoi afficher.

## stack/dashboard/homepage/

**Rôle global** : l'apparence et les sources du tableau de bord. **Quand** : lus par le conteneur `homepage`.

`settings.yaml` : titre, langue, thème et disposition. Les noms sous `layout` doivent correspondre aux `homepage.group` des labels, et `tab` range chaque groupe sur une page.

@@ stack/dashboard/homepage/settings.yaml 1 24

`docker.yaml` : où trouver la liste des conteneurs. `local` est un nom libre.

@@ stack/dashboard/homepage/docker.yaml 1 5

`services.yaml` : une liste vide (`[]`), car les applis se déclarent par leurs labels.

@@ stack/dashboard/homepage/services.yaml 1 3

`widgets.yaml` : processeur, mémoire et disque en haut de page.

@@ stack/dashboard/homepage/widgets.yaml 1 5

`bookmarks.yaml` : des liens simples. L'imbrication est groupe, puis nom, puis adresse.

@@ stack/dashboard/homepage/bookmarks.yaml 1 14

## apps/hello/compose.yaml

**Rôle global** : l'appli de test, et le modèle à copier. **Quand** : lancée par le rôle `stack`, après le socle.

@@ apps/hello/compose.yaml 1 28

- Pas de `container_name` : Compose invente `hello-hello-1` (projet, service, numéro).
- `read_only: true` : un attaquant ne peut pas écrire de fichier dans le conteneur.
- `tsdproxy.port.1: "443/https:80/http"` se lit « reçoit en HTTPS sur 443, transmet en HTTP au port 80 ».
- **Chez toi, la carte Hello mène à une adresse qui n'existe pas** : `https://hello.…` est créée par TSDProxy, qui est arrêté faute de clé. Le conteneur, lui, tourne bien.

## apps/doc/compose.yaml

**Rôle global** : la doc que tu es en train de lire. **Quand** : lancée par le rôle `stack`, comme toutes les applis.

@@ apps/doc/compose.yaml 1 27

- `busybox` est une image minuscule qui contient un petit serveur web. La page est un simple fichier, donc rien de plus n'est nécessaire.
- `127.0.0.1:8081:8080` se lit « adresse du serveur, port du serveur, port du conteneur ». C'est `tailscale serve` qui la publie ensuite en HTTPS sur le port 8444.
- La page est fabriquée par `docs/manuel/construire.py`, à partir des fichiers `.md` voisins.

## apps/taches/

**Rôle global** : l'appli de téléphone qui affiche le tableau de tâches d'Hermes. **Quand** : le conteneur est lancé par le rôle `stack` ; les fichiers de `site/` sont exécutés par le navigateur du téléphone à chaque ouverture.

@@ apps/taches/compose.yaml 1 30

- Le conteneur ne fait que distribuer des fichiers. Il ne connaît aucun mot de passe et ne parle pas à Hermes.

Le cœur de `site/app.js` est la **définition de la fonction** `appeler`, utilisée par toutes les autres pour parler à Hermes :

@@ apps/taches/site/app.js 27 45

- `fetch` envoie la demande. Le navigateur joint le **cookie de session** d'Hermes, parce que la page a la même adresse : c'est la règle de la **même origine**.
- Code 401 : tu n'es pas connecté, la page t'envoie vers la connexion d'Hermes.
- Les textes écrits par l'agent sont affichés avec `textContent`, jamais comme du HTML. C'est la protection contre l'injection de script (**XSS**).

## stack/tsdproxy/

**Rôle global** : donner une adresse Tailscale à chaque appli. **Quand** : seulement si une clé `tag:apps` a été fournie. Arrêté chez toi.

@@ stack/tsdproxy/compose.yaml 1 23

- Il rejoint **tous** les réseaux, car il doit pouvoir joindre chaque conteneur. C'est donc un point sensible.

@@ stack/tsdproxy/tsdproxy.yaml 1 25

- `host` : il découvre les conteneurs en passant par socket-proxy, comme Homepage.
- `authKeyFile: /data/authkey` est le fichier écrit par le rôle `stack` dans `/srv/data/tsdproxy/`. Les commentaires qui parlent du `.env` sont imprécis : c'est ce fichier qui compte.

## stack/traefik/compose.yaml

**Rôle global** : rendre une appli publique sur Internet. **Quand** : seulement si `public_apps: true`. Arrêté chez toi.

@@ stack/traefik/compose.yaml 1 29

- `command` est une liste d'options données au programme.
- Tout ce qui arrive sur le port 80 est redirigé vers 443, donc vers HTTPS.
- Ici `ports: "80:80"` n'a **pas** de `127.0.0.1` : le but est justement d'être visible de l'extérieur.
- `acme.tlschallenge` : Let's Encrypt vérifie que tu contrôles le nom, puis délivre le certificat.
