# Ansible, en clair

**Ansible, c'est quoi ?** Tu décris le serveur que tu veux, et il corrige ce qui est différent. Comme un état des lieux : il compare chaque pièce à la fiche, répare ce qui ne correspond pas, et ne touche pas au reste.

**Quand ça tourne ?** À la première installation, puis à chaque clic sur « Installer ». C'est `install.sh` qui le lance.

**En schéma** : [comparer puis corriger](#schema-ansible), [ce qui bouge et ce qui reste](#schema-effets).

## Le dossier ansible/

| Fichier | Ce qu'il fait |
| --- | --- |
| `installer.yml` | **Commence ici.** La liste des étapes, dans l'ordre |
| `reglages.yml` | Les réglages que tu peux changer |
| `01-systeme.yml` | Mises à jour, outils, heure, journaux |
| `02-ssh-et-pare-feu.yml` | Qui a le droit d'entrer |
| `03-pc-toujours-allume.yml` | Pas de veille, même écran fermé |
| `04-docker.yml` | Installe Docker et crée les réseaux |
| `05-copier-les-fichiers.yml` | Copie le dépôt et les secrets à leur place |
| `06-regler-hermes.yml` | Configuration et compétences d'Hermes |
| `07-lancer-les-conteneurs.yml` | Lance ce qui a changé |
| `08-extensions-hermes.yml` | Ce qui s'installe dans Hermes une fois lancé |
| `09-adresses-web.yml` | Une adresse HTTPS par appli |
| `10-bouton-synchroniser.yml` | Relie le bouton au serveur |
| `redemarrages.yml` | Les redémarrages, seulement si nécessaire |
| `modules.yml` | Les modules à télécharger |

## Je veux changer quelque chose

| Je veux… | J'ouvre |
| --- | --- |
| Ajouter une appli | `apps/<nom>/compose.yaml`, rien à faire dans Ansible |
| Lui donner une adresse | `09-adresses-web.yml`, une ligne dans la liste |
| Retirer le gardien, ne pas installer ECC | `reglages.yml` |
| Installer un outil sur le serveur | `01-systeme.yml`, une ligne dans la liste |
| Ouvrir un port | `02-ssh-et-pare-feu.yml`, à éviter : Tailscale suffit |

## Lire une tâche

Tout Ansible est fait de blocs comme celui-ci. On les appelle des **tâches**.

```yaml
- name: Limiter les journaux à 500 Mo        # la phrase affichée pendant l'installation
  ansible.builtin.copy:                      # l'outil utilisé : ici, écrire un fichier
    dest: /etc/systemd/journald.conf.d/10-taille.conf   # où
    content: |                               # quoi
      [Journal]
      SystemMaxUse=500M
    mode: "0644"                             # qui peut le lire
  notify: Redémarrer les journaux            # si le fichier a changé, prévenir ce redémarrage
```

Le premier clic écrit le fichier et redémarre les journaux. Au clic suivant, le fichier est déjà bon : Ansible affiche `ok` et passe à la suite.

Les autres mots que tu croiseras :

| Mot | Sens |
| --- | --- |
| `state: present` | Doit être là. `absent` : ne doit pas être là |
| `loop` | Refaire la tâche pour chaque élément d'une liste, appelé `item` |
| `when` | Seulement si c'est vrai |
| `register` | Garder le résultat sous un nom, pour s'en servir juste après |
| `{{ nom }}` | Remplacé par la valeur du réglage |
| `ignore_errors` | Si ça rate, continuer quand même |

## installer.yml, le point de départ

@@ ansible/installer.yml 1 43

- **Nature** : une liste. Chaque `import_tasks` insère le contenu d'un fichier.
- `hosts: localhost` : le serveur s'installe lui-même.
- L'ordre compte : sans Docker, impossible de lancer les conteneurs.

## reglages.yml

@@ ansible/reglages.yml 1 22

- **Nature** : des noms et leurs valeurs, rien ne s'exécute.
- Si un réglage est aussi dans `/etc/infra/local-vars.yml`, c'est la valeur du serveur qui gagne.

## 01-systeme.yml

@@ ansible/01-systeme.yml 1 77

- Le swap est un morceau de disque qui sert de mémoire quand la RAM est pleine.
- `creates: /swapfile` : le fichier existe déjà, donc la tâche est sautée. Changer `swap_en_mo` après coup n'a pas d'effet.

## 02-ssh-et-pare-feu.yml

@@ ansible/02-ssh-et-pare-feu.yml 1 52

- `AllowUsers` : une liste d'invités. Seul ton compte peut se connecter en SSH.
- `validate` teste le fichier avant de le poser. S'il est faux, l'ancien reste en place.
- Le pare-feu refuse tout, sauf ce qui arrive par Tailscale.
- **À savoir** : Docker contourne ce pare-feu. C'est pour cela que chaque port d'appli commence par `127.0.0.1:`.

## 03-pc-toujours-allume.yml

@@ ansible/03-pc-toujours-allume.yml 1 54

- `masked: true` : plus personne ne peut lancer la veille, même par erreur.

## 04-docker.yml

@@ ansible/04-docker.yml 1 53

- `signed_by` : le serveur refuse un paquet qui n'est pas signé par Docker.
- Un réseau par usage : si une appli est piratée, elle ne voit pas Hermes.

## 05-copier-les-fichiers.yml

@@ ansible/05-copier-les-fichiers.yml 1 71

- Le premier bloc est un tableau : un dossier, son propriétaire (`a`) et ses droits. `0700` veut dire « lui seul ».
- Une appli supprimée est arrêtée **avant** la copie. Après, son fichier n'existe plus et Docker ne saurait plus quoi arrêter.
- Les secrets viennent de `/etc/infra/secrets/`, jamais de Git.

## 06-regler-hermes.yml

@@ ansible/06-regler-hermes.yml 1 26

- Hermes lit sa configuration au démarrage : si elle change, il redémarre.

## 07-lancer-les-conteneurs.yml

@@ ansible/07-lancer-les-conteneurs.yml 1 29

- `docker_compose_v2` fait la même chose que `docker compose up -d`.
- Les redémarrages attendent normalement la fin. `flush_handlers` les fait tout de suite, car l'étape 8 a besoin d'un Hermes à jour.

## 08-extensions-hermes.yml

@@ ansible/08-extensions-hermes.yml 1 47

- `docker exec hermes …` : lancer une commande **dans** le conteneur d'Hermes.
- Le gardien et ECC suivent le même schéma : lire ce qui est déjà là, puis ajouter seulement s'il manque.

## 09-adresses-web.yml

@@ ansible/09-adresses-web.yml 1 30

- Une ligne = une adresse. `{ appli: Doc du code, adresse: 8444, conteneur: 8081 }` veut dire : `https://<serveur>:8444` mène au port 8081 du serveur.
- `chemin` ajoute un bout à la fin de l'adresse, comme `/sync`. Sans lui, c'est `/`.

## 10-bouton-synchroniser.yml

@@ ansible/10-bouton-synchroniser.yml 1 43

- Comme une sonnette : le bouton sonne, le serveur ouvre. Le bouton ne choisit pas ce qui est installé.
- Le `.path` surveille le fichier, le `.service` fait le travail. Ils vont ensemble car ils portent le même nom.

## redemarrages.yml

@@ ansible/redemarrages.yml 1 33

- **Nature** : des tâches en attente. Ansible les appelle des *handlers*.
- Demandé trois fois, un redémarrage n'est fait qu'une fois.

## modules.yml

@@ ansible/modules.yml 1 5
