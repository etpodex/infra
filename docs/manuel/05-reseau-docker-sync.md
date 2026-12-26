# Rôles tailscale, docker et synchro

**En schéma** : [le trajet d'un clic](#schema-clic), [qui peut entrer](#schema-acces).

## ansible/roles/tailscale/defaults/main.yml

**Rôle global** : une seule variable, la clé d'enregistrement, vide par défaut. **Quand** : avec le rôle. Seul `bootstrap.yml` lui donne une valeur.

@@ ansible/roles/tailscale/defaults/main.yml 1 2

## ansible/roles/tailscale/tasks/main.yml

**Rôle global** : installer Tailscale et garantir que le serveur est connecté. **Quand** : après `base` et `homelab`.

### Lignes 1 à 26 : installer sans conflit

@@ ansible/roles/tailscale/tasks/main.yml 1 26

- `stat` examine un fichier sans y toucher. `register` garde le résultat, utilisé juste après par `when: not tailscale_list.stat.exists`.
- Chez toi, `install.sh` a déjà ajouté le dépôt : la 2e tâche apparaît donc en `skipping` dans le journal.
- `ansible_facts` contient ce qu'Ansible a appris de la machine au début (la tâche *Gathering Facts*). `| lower` met en minuscules : `Debian` devient `debian`, comme dans l'URL.
- `signed_by` donne la clé GPG : apt refuse un paquet qui n'est pas signé par Tailscale.

### Lignes 28 à 51 : démarrer et connecter

@@ ansible/roles/tailscale/tasks/main.yml 28 51

- `failed_when: false` sur la lecture d'état : un Tailscale arrêté n'est pas une erreur ici, c'est une information.
- Le `when: >` teste deux cas : la commande a échoué, **ou** l'état n'est pas `Running`. Python s'arrête au premier `or` vrai, donc on ne lit jamais un JSON vide.
- `--advertise-tags=tag:vps` donne une étiquette. Ton serveur s'est connecté avec `install.sh`, qui ne la met pas.
- `no_log: true` masque toute la tâche, car la clé est dans la commande.

## ansible/roles/docker/tasks/main.yml

**Rôle global** : installer Docker depuis son dépôt officiel et le régler. **Quand** : après `tailscale`.

### Lignes 1 à 22 : installer

@@ ansible/roles/docker/tasks/main.yml 1 22

- `deb822_repository` crée un fichier `docker.sources`, le format moderne des dépôts apt.
- `docker-ce` est le moteur, `docker-ce-cli` la commande, `containerd.io` ce qui exécute vraiment les conteneurs, `docker-compose-plugin` la commande `docker compose`.
- Les deux paquets `python3-…` servent aux modules Ansible, pas à Docker (PR #5).

### Lignes 24 à 44 : régler et démarrer

@@ ansible/roles/docker/tasks/main.yml 24 44

- 10 Mo × 3 fichiers = 30 Mo de logs au maximum **par conteneur**.
- `no-new-privileges` : un programme du conteneur ne peut pas gagner de droits en route.
- `live-restore` : les conteneurs survivent au redémarrage du démon Docker.
- Le dernier commentaire est essentiel : le groupe `docker` équivaut à root. Il suffirait de monter le disque du serveur dans un conteneur.

## ansible/roles/docker/handlers/main.yml

**Rôle global** : redémarrer Docker si `daemon.json` a changé. **Quand** : au moment où Ansible vide la liste des handlers, donc après le lancement des conteneurs.

@@ ansible/roles/docker/handlers/main.yml 1 4

## ansible/roles/synchro/

**Rôle global** : installer ce qui lance la synchronisation quand tu cliques. **Quand** : dernier rôle, seulement si `infra_mode == 'local'`.

Le trajet d'un clic :

```text
bouton → écrit /srv/data/bouton/clic → infra-sync.path le voit → infra-sync.service → infra-sync.sh
(conteneur, sans droit)                (systemd, root)
```

Comme une sonnette : elle prévient, mais ne dit pas quoi faire. Un bouton piraté pourrait seulement sonner.

### handlers/main.yml

@@ ansible/roles/synchro/handlers/main.yml 1 3

- `daemon_reload` : systemd garde ses fichiers en mémoire, il faut lui demander de les relire.

### tasks/main.yml

@@ ansible/roles/synchro/tasks/main.yml 1 55

- `template` remplace les `{{ }}` du modèle, `copy` écrit le texte de la tâche.
- `PathChanged` réagit quand un programme a fini d'écrire dans le fichier. systemd n'en lit pas le contenu.
- Le fichier `.path` et le fichier `.service` ont le même nom : c'est ce qui les relie.
- `flush_handlers` fait tourner les handlers **maintenant** : systemd doit connaître la sonnette avant de l'activer.
- Les trois dernières tâches retirent l'ancien minuteur, qui installait tout seul toutes les 5 minutes.

### templates/infra-sync.service.j2

@@ ansible/roles/synchro/templates/infra-sync.service.j2 1 13

- `Type=oneshot` : le programme fait son travail et se termine. Ce n'est pas un service permanent.
- `After` règle l'**ordre**, `Wants` demande que l'autre unité soit lancée. L'un sans l'autre ne suffit pas.
- `{{ infra_repo_dir }}` apparaît deux fois : le chemin du script, puis son argument `$1`.
- `StartLimitIntervalSec=0` : systemd bloque un service relancé trop souvent. On l'autorise ici, sinon des clics répétés casseraient le bouton.
- Pas de `User=` : le service tourne en root, nécessaire pour Ansible.
