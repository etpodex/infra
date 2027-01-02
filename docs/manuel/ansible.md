# Ansible, en clair

**Ansible, c'est quoi ?** Tu décris le serveur que tu veux, et il corrige ce qui est différent. Comme un état des lieux : il compare chaque pièce à la fiche, répare ce qui ne correspond pas, et ne touche pas au reste.

**Quand ça tourne ?** À la première installation, puis à chaque clic sur « Installer ». C'est `install.sh` qui le lance.

**En schéma** : [comparer puis corriger](#schema-ansible), [ce qui bouge et ce qui reste](#schema-effets).

## Le dossier ansible/

À la racine, quatre fichiers :

| Fichier | Ce qu'il fait |
| --- | --- |
| `installer.yml` | **Commence ici.** La liste des étapes, dans l'ordre |
| `reglages.yml` | Les réglages que tu peux changer |
| `redemarrages.yml` | Les redémarrages, seulement si nécessaire |
| `modules.yml` | Les modules à télécharger |

Puis un dossier par sujet :

| Dossier | Fichier | Ce qu'il fait | Ordre |
| --- | --- | --- | --- |
| **`serveur/`** la machine | `systeme.yml` | Mises à jour, outils, heure, journaux | 1 |
| | `ssh-et-pare-feu.yml` | Qui a le droit d'entrer | 2 |
| | `pc-toujours-allume.yml` | Pas de veille, même écran fermé | 3 |
| | `sauvegarde.yml` | Une copie des données chaque nuit | 8 |
| | `carte-tailscale.yml` | La liste des appareils Tailscale, pour le tableau de bord | 9 |
| | `claude.yml` | Installe Claude, qui réalise tes tâches cochées | 15 |
| **`conteneurs/`** Docker et tes applis | `installer-docker.yml` | Installe Docker et crée les réseaux | 4 |
| | `secrets-paperclip.yml` | Tire au sort les mots de passe de Paperclip | 5 |
| | `cles-atelier.yml` | Fabrique les clés de l'atelier des agents | 6 |
| | `copier-les-fichiers.yml` | Copie le dépôt et les secrets à leur place | 7 |
| | `lancer.yml` | Lance ce qui a changé | 11 |
| **`hermes/`** l'agent IA | `configurer.yml` | Configuration et compétences d'Hermes | 10 |
| | `extensions.yml` | Ce qui s'installe dans Hermes une fois lancé | 12 |
| **`acces/`** comment tu y accèdes | `adresses-web.yml` | Une adresse HTTPS par appli | 13 |
| | `bouton-synchroniser.yml` | Relie le bouton au serveur | 14 |

Pourquoi `hermes/` passe entre deux fichiers de `conteneurs/` ? Hermes lit sa configuration au démarrage : elle doit être en place avant de lancer son conteneur, et ses extensions s'installent après. De même, `serveur/carte-tailscale.yml` écrit son fichier avant le démarrage du tableau de bord, qui ne sert que les fichiers déjà présents à ce moment-là. La suite de ce chapitre suit l'ordre d'exécution.

## Je veux changer quelque chose

| Je veux… | J'ouvre |
| --- | --- |
| Ajouter une appli | `apps/<nom>/compose.yaml`, rien à faire dans Ansible |
| Lui donner une adresse | `acces/adresses-web.yml`, une ligne dans la liste |
| Retirer le gardien, ne pas installer ECC, réduire les droits de Claude | `reglages.yml` |
| Installer un outil sur le serveur | `serveur/systeme.yml`, une ligne dans la liste |
| Ouvrir un port | `serveur/ssh-et-pare-feu.yml`, à éviter : Tailscale suffit |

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

Le premier clic écrit le fichier et redémarre les journaux. Au clic suivant, le fichier est déjà bon : Ansible affiche `ok` et passe à la suite. C'est l'**idempotence** : relancer ne refait que ce qui manque.

Les autres mots que tu croiseras :

| Mot | Sens |
| --- | --- |
| `state: present` | Doit être là. `absent` : ne doit pas être là |
| `loop` | Refaire la tâche pour chaque élément d'une liste, appelé `item` |
| `when` | Seulement si c'est vrai |
| `register` | Garder le résultat sous un nom, pour s'en servir juste après |
| `{{ nom }}` | Remplacé par la valeur du réglage |
| `ignore_errors` | Si ça rate, continuer quand même |

## Comment lire la suite

Sous chaque bloc de code, tu trouves :

- **Effet** : ce qui change réellement sur le serveur ;
- **À la main** : la commande qui ferait la même chose ;
- **Vérifier** : une commande qui ne modifie rien, pour voir le résultat chez toi ;
- **À savoir** : une limite, un piège ou une valeur par défaut utile.

## ansible/installer.yml, le point de départ

### La cible et les droits

@@ ansible/installer.yml 1 7

- **Effet** : ouvre un *play*, c'est-à-dire « telles tâches sur telle machine ». `connection: local` exécute tout directement, sans passer par SSH. `become: true` fait exécuter chaque tâche par root, avec `sudo`.
- **À la main** : `sudo ./install.sh --apply`, qui lance `ansible-playbook` sur ce fichier.
- **À savoir** : avant la première tâche, Ansible inspecte la machine (*Gathering Facts*). C'est là qu'il apprend que c'est une Debian 13, ce que `conteneurs/installer-docker.yml` utilise pour choisir le bon dépôt Docker.

### La liste des étapes

@@ ansible/installer.yml 9 55

- **Effet** : `import_tasks` insère les tâches de chaque fichier à cet endroit, au chargement. Ansible voit donc une seule longue liste, exécutée de haut en bas.
- `serveur/pc-toujours-allume.yml` dépend de `server_type`. `install.sh` l'a trouvé avec `systemd-detect-virt` : `homelab` sur un vrai PC, `vps` dans une machine virtuelle.
- **À savoir** : à la première tâche en échec, tout s'arrête et les étapes suivantes ne sont pas faites. La version n'est pas notée comme installée, donc un nouveau clic repart du début.
- **Vérifier** : `sudo journalctl -u infra-sync -n 40 --no-pager` montre le déroulé du dernier clic.

### Les redémarrages

@@ ansible/installer.yml 57 59

- **Effet** : charge `redemarrages.yml` sans rien lancer. Ces tâches attendent qu'un `notify` les appelle.

## ansible/reglages.yml

@@ ansible/reglages.yml 1 32

- **Effet** : crée des variables en mémoire, le temps de l'exécution. Rien n'est écrit sur le serveur.

| Réglage | Où il sert | Si tu le changes |
| --- | --- | --- |
| `nom_du_serveur` | `serveur/systeme.yml` | Le nom Linux change, mais pas l'adresse Tailscale, fixée par `install.sh` |
| `fuseau_horaire` | `serveur/systeme.yml` | L'heure affichée dans les journaux change |
| `swap_en_mo` | `serveur/systeme.yml` | Aucun effet si `/swapfile` existe déjà |
| `services_de_base` | `conteneurs/lancer.yml` | Un nom retiré n'est plus lancé ni mis à jour, mais son conteneur actuel continue de tourner tant que son dossier est dans `stack/` |
| `cache_de_construction_max` | `conteneurs/lancer.yml` | Plus petit : plus de place libre, mais des reconstructions plus lentes. `GB` et `MB` sont acceptés, par exemple `2GB` |
| `hermes_competences` | les deux fichiers de `hermes/` | La compétence est ajoutée ou retirée, avec son rapport planifié pour le gardien |
| `hermes_ecc` | `hermes/extensions.yml` | `false` empêche l'installation, sans désinstaller |
| `claude_sur_le_serveur` | `serveur/claude.yml` | `false` arrête son service, sans désinstaller |
| `claude_administrateur` | `serveur/claude.yml` | `false` lui retire `sudo` : il ne peut plus que coder dans son dossier |

- `playbook_dir` est fourni par Ansible : le dossier de `installer.yml`. `dirname` remonte d'un cran, donc `depot` vaut `/home/ethan/infra`.
- `hermes_uid` : Linux compare des **numéros** d'utilisateur, pas des noms. Un dossier du serveur qui appartient à 10000 est accessible à l'utilisateur 10000 du conteneur.

## ansible/serveur/systeme.yml

### Mises à jour

@@ ansible/serveur/systeme.yml 1 6

- **Effet** : télécharge la liste des versions disponibles, puis met à jour tous les paquets installés, y compris Docker et Tailscale. `safe` peut ajouter une dépendance, mais ne supprime jamais un paquet.
- **À la main** : `sudo apt-get update && sudo apt-get upgrade --with-new-pkgs`
- **Vérifier** : `apt list --upgradable`
- **À savoir** : un nouveau noyau Linux est installé, mais il ne sert qu'après un redémarrage du PC. Personne ne le fait à ta place.

### Outils

@@ ansible/serveur/systeme.yml 8 21

- **Effet** : installe les paquets absents. Ceux qui sont déjà là ne bougent pas.
- **À la main** : `sudo apt-get install dbus ufw fail2ban …`
- `fail2ban` lit le journal de SSH. Avec ses valeurs d'origine, 5 échecs en 10 minutes bloquent l'adresse IP pendant 10 minutes.
- `auditd` écrit dans `/var/log/audit/audit.log`. Nous n'ajoutons aucune règle : il note surtout les connexions et les authentifications.
- **Vérifier** : `sudo fail2ban-client status sshd`

### D-Bus et l'heure

@@ ansible/serveur/systeme.yml 23 28

- **Effet** : `started` lance le service maintenant, `enabled` le relance à chaque démarrage. Ce sont deux réglages séparés.
- D-Bus est le canal par lequel les programmes système se parlent. `hostnamectl` et `timedatectl`, utilisés juste après, passent par lui.
- `systemd-timesyncd` interroge un serveur de temps (protocole **NTP**). Une horloge fausse fait échouer le HTTPS, car un certificat a une date de début et de fin. Chez toi, Windows peut la décaler : il écrit l'heure locale dans l'horloge du PC, Linux y lit de l'UTC.
- **À la main** : `sudo systemctl enable --now dbus systemd-timesyncd`
- **Vérifier** : `timedatectl`, ligne « System clock synchronized: yes »

### Nom et fuseau horaire

@@ ansible/serveur/systeme.yml 30 36

- **Effet** : écrit `vps` dans `/etc/hostname`, et fait pointer `/etc/localtime` vers `Europe/Paris`.
- **À la main** : `sudo hostnamectl set-hostname vps`, puis `sudo timedatectl set-timezone Europe/Paris`
- **À savoir** : le noyau compte toujours en UTC. Le fuseau change l'affichage et l'heure des tâches planifiées du système.

### Correctifs automatiques

@@ ansible/serveur/systeme.yml 38 44

- **Effet** : active deux minuteurs de Debian. `apt-daily.timer` télécharge les listes, `apt-daily-upgrade.timer` installe les correctifs, vers 6 h. Le `"1"` veut dire « tous les jours ».
- Avec les réglages d'origine, seuls les paquets de **Debian** sont concernés. Docker et Tailscale viennent d'autres dépôts : ils attendent la prochaine nouveauté que tu installes, ou un `sudo ./install.sh --apply`.
- **Utilité** : une faille connue de Debian est corrigée même si tu ne cliques pas pendant un mois.
- **Vérifier** : `sudo tail /var/log/unattended-upgrades/unattended-upgrades.log`

### Taille des journaux

@@ ansible/serveur/systeme.yml 46 59

- **Effet** : ajoute un petit fichier que `journald` lit en plus de sa configuration. Au-delà de 500 Mo dans `/var/log/journal`, les entrées les plus anciennes sont effacées.
- Le dossier en `.d` évite de modifier le fichier de Debian, qui pourrait être remplacé par une mise à jour. Le préfixe `10-` fixe l'ordre de lecture.
- **À savoir** : sans limite, `journald` peut prendre 10 % du disque, plafonnés à 4 Go. Les journaux des conteneurs sont à part, voir `conteneurs/installer-docker.yml`.
- **Vérifier** : `journalctl --disk-usage`

### Mémoire de secours

@@ ansible/serveur/systeme.yml 61 77

- **Effet** : réserve un fichier de 2 Go (`fallocate`), le prépare (`mkswap`), puis l'active (`swapon`). Quand la RAM est pleine, le noyau y déplace les données les moins utilisées.
- **Utilité** : sans swap, une RAM pleine déclenche plus vite l'*OOM killer*, qui tue un programme pour sauver le système.
- `chmod 600` est une protection : le swap contient des morceaux de mémoire, donc parfois des mots de passe.
- La seconde tâche ajoute une ligne dans `/etc/fstab`, le fichier lu au démarrage pour monter les disques. Elle n'active rien elle-même.
- **Vérifier** : `sudo swapon --show`

## ansible/serveur/ssh-et-pare-feu.yml

### SSH

@@ ansible/serveur/ssh-et-pare-feu.yml 1 14

- **Effet** : écrit les règles de connexion, les teste avec `sshd -t`, puis demande à SSH de les relire. Tes connexions ouvertes ne sont pas coupées.

| Ligne | Conséquence |
| --- | --- |
| `PasswordAuthentication` | `no` si ton compte avait une clé SSH au dernier `sudo ./install.sh` : deviner un mot de passe devient inutile. Sinon `yes`, pour ne pas t'enfermer dehors |
| `KbdInteractiveAuthentication no` | Ferme l'autre chemin par lequel un mot de passe peut être demandé |
| `PermitRootLogin no` | Il faut entrer avec ton compte, puis `sudo` : on sait qui a fait quoi |
| `AllowUsers ethan` | Tout autre compte est refusé, même avec une clé valide |
| `MaxAuthTries 3` | La connexion est coupée après 3 essais. Un PC qui propose trop de clés peut donc être refusé |
| `X11Forwarding no` | Pas d'affichage graphique à distance, inutile ici |

- **À savoir** : SSH garde la **première** valeur lue. Debian charge ce dossier au début de `/etc/ssh/sshd_config`, donc nos lignes l'emportent.
- **Vérifier** : `sudo sshd -T | grep -Ei 'passwordauth|allowusers|permitroot'` affiche la configuration réellement appliquée.

### L'ancien compte deploy

@@ ansible/serveur/ssh-et-pare-feu.yml 16 27

- **Effet** : retire d'abord son droit `sudo` sans mot de passe, puis le compte lui-même. Son dossier `/home/deploy` reste sur le disque.
- **Utilité** : un compte administrateur que personne n'utilise est une porte de trop (*Least Privilege*).
- **À la main** : `sudo rm /etc/sudoers.d/deploy`, puis `sudo userdel deploy`
- **Vérifier** : `id deploy` répond « no such user »

### Pare-feu : ce qui a le droit d'entrer

@@ ansible/serveur/ssh-et-pare-feu.yml 29 46

- **Règle 1** : `tailscale0` est la carte réseau virtuelle de Tailscale. Un paquet qui en sort a été déchiffré par Tailscale, donc il vient d'un appareil de ton réseau.
- **Règle 2** : le port UDP 41641 reçoit le trafic chiffré **WireGuard**. S'il était fermé, la connexion pourrait passer par un relais de Tailscale, plus lent.
- **Règle 3** : `delete` vaut l'inverse de `base_ssh_public_open`. Port à fermer : la règle est retirée. Port à ouvrir : elle est ajoutée.
- **À la main** : `sudo ufw allow in on tailscale0`, `sudo ufw allow 41641/udp`. Pour fermer SSH hors de Tailscale : `sudo ufw delete allow 22/tcp`, seulement après avoir vérifié que SSH marche par Tailscale

### Pare-feu : le reste est refusé

@@ ansible/serveur/ssh-et-pare-feu.yml 48 52

- **Effet** : active ufw, maintenant et à chaque démarrage. Toute connexion **entrante** sans règle est ignorée.
- Les connexions **sortantes** restent permises, et leurs réponses aussi : le pare-feu se souvient de ce que le serveur a demandé (*stateful*).
- **À la main** : `sudo ufw default deny incoming`, puis `sudo ufw enable`
- **À savoir** : Docker redirige le trafic de ses ports publiés **avant** les règles d'ufw. Un `ports: ["8080:80"]` serait donc visible depuis ton Wi-Fi, malgré le `deny`. Avec `127.0.0.1:8080:80`, seul le serveur lui-même peut le joindre.
- **Vérifier** : `sudo ufw status verbose`

## ansible/serveur/pc-toujours-allume.yml

### Veille

@@ ansible/serveur/pc-toujours-allume.yml 1 6

- **Effet** : relie ces quatre unités à `/dev/null`, le « fichier vide ». systemd ne peut plus les démarrer, même si un programme le demande.
- **À la main** : `sudo systemctl mask sleep.target suspend.target hibernate.target hybrid-sleep.target`
- **Utilité** : un PC en veille coupe le réseau, donc tes applis et SSH.
- **Vérifier** : `systemctl is-enabled sleep.target` répond « masked »

### Écran fermé, écran éteint

@@ ansible/serveur/pc-toujours-allume.yml 8 34

- **Capot** : `systemd-logind` reçoit les événements du capot et des touches. `ignore` lui dit de ne rien faire, que le PC soit sur batterie, sur secteur ou sur une station d'accueil.
- Le bouton d'alimentation n'est pas dans la liste : il éteint toujours le PC proprement.
- **Écran** : `consoleblank=60` est une option donnée au noyau par GRUB, le programme de démarrage. L'écran texte devient noir après 60 secondes sans frappe.
- `$GRUB_CMDLINE_LINUX_DEFAULT` est repris au début de la ligne : on ajoute notre option aux anciennes, sans les effacer.
- **À savoir** : `update-grub` réécrit `/boot/grub/grub.cfg`. L'effet sur l'écran n'arrive qu'au prochain démarrage.
- **Vérifier** : `cat /sys/module/kernel/parameters/consoleblank` affiche 60

### Santé du matériel

@@ ansible/serveur/pc-toujours-allume.yml 36 54

- `smartmontools` lit les compteurs **SMART** du disque : usure, erreurs, température. Son service les relit toutes les 30 minutes environ et note les anomalies dans le journal.
- **À savoir** : il essaie d'envoyer un e-mail à root, mais aucun serveur d'e-mail n'est installé. Tu ne seras donc pas prévenu : il faut aller voir.
- `fstrim.timer` indique au SSD, une fois par semaine, les blocs libérés par les fichiers effacés. Le SSD garde ainsi sa vitesse d'écriture.
- **Vérifier** : `sudo smartctl -H /dev/nvme0` pour le disque, `sensors` pour les températures, `systemctl list-timers fstrim.timer` pour le prochain passage

## ansible/conteneurs/installer-docker.yml

### Le dépôt de Docker

@@ ansible/conteneurs/installer-docker.yml 1 9

- **Effet** : crée `/etc/apt/sources.list.d/docker.sources` et range la clé publique de Docker dans `/etc/apt/keyrings/`.
- Chez toi, `distribution` vaut `debian` et `distribution_release` vaut `trixie`, le nom de Debian 13. L'adresse est donc calculée pour ton système.
- **Utilité** : la clé vérifie la **signature** des paquets. Quelqu'un qui modifierait un paquet en route serait refusé par apt.
- **Vérifier** : `cat /etc/apt/sources.list.d/docker.sources`

### L'installation

@@ ansible/conteneurs/installer-docker.yml 11 21

- `docker-ce` est le service `dockerd`, qui reçoit les ordres. `docker-ce-cli` est la commande `docker`. `containerd.io` gère l'exécution des conteneurs. `docker-compose-plugin` ajoute `docker compose`. `docker-buildx-plugin` ajoute `docker buildx`, l'outil qui construit les images et gère leur cache.
- `update_cache` relit les dépôts juste avant, car celui de Docker vient d'être ajouté.
- **Vérifier** : `docker --version` et `docker compose version`

### Les réglages de Docker

@@ ansible/conteneurs/installer-docker.yml 23 40

| Réglage | Effet |
| --- | --- |
| `max-size`, `max-file` | 3 fichiers de 10 Mo, donc 30 Mo de journaux au plus par conteneur |
| `no-new-privileges` | Un programme du conteneur ne peut pas gagner de droits en lançant un exécutable *setuid*, comme `sudo` |
| `live-restore` | Les conteneurs continuent de tourner pendant que `dockerd` redémarre |

- **À savoir** : la limite des journaux ne vaut que pour les conteneurs créés **après** ce réglage. `live-restore` couvre les petites mises à jour de Docker, pas les changements de version majeure.
- **Vérifier** : `sudo docker info`

### Les réseaux

@@ ansible/conteneurs/installer-docker.yml 42 54

- **Effet** : crée quatre commutateurs virtuels (*bridges*), chacun avec sa plage d'adresses. Docker bloque le trafic de l'un à l'autre. C'est de la **segmentation**, comme des VLAN.
- Dans un même réseau, Docker fournit un DNS : Homepage joint le proxy en écrivant simplement `filtre-docker`.
- `internal: true` : le réseau `socket` n'a pas de sortie vers Internet. Il mène à l'API de Docker, qui équivaut à un accès root.
- **À la main** : `sudo docker network create apps`, et `sudo docker network create --internal socket`
- **Vérifier** : `sudo docker network inspect apps` montre les conteneurs qui y sont branchés

## ansible/conteneurs/secrets-paperclip.yml

**Rôle global** : créer les mots de passe dont Paperclip a besoin, sans te les demander. **Quand** : à chaque passage d'Ansible, mais il n'agit que la première fois.

@@ ansible/conteneurs/secrets-paperclip.yml 1 28

- `openssl rand -hex 32` tire au sort 64 caractères. Tu n'as jamais à les connaître.
- `umask 077` : le fichier naît lisible par root seulement. Le nom en `.tmp`, puis `mv` : un fichier à moitié écrit ne passe jamais pour le vrai.
- `creates` : si `paperclip.env` existe, la tâche est sautée. **À savoir** : ne l'efface pas. La base garde l'ancien mot de passe, et Paperclip ne pourrait plus l'ouvrir.
- `DATABASE_URL` se lit « type://compte:mot de passe@conteneur:port/base ».
- **Vérifier** : `sudo ls -l /etc/infra/secrets/stack/paperclip.env`

## ansible/conteneurs/cles-atelier.yml

**Rôle global** : fabriquer les clés qui relient Paperclip à l'atelier de ses agents. **Quand** : à chaque passage d'Ansible, mais il n'agit que la première fois.

@@ ansible/conteneurs/cles-atelier.yml 1 29

- `ssh-keygen` fabrique une **paire** : une moitié privée, qui ouvre, et une moitié publique, qui reconnaît la première. Comme une clé et sa serrure.
- Deux paires : l'une pour que Paperclip entre dans l'atelier, l'autre pour que l'atelier prouve son identité.
- `known_hosts` est la liste des machines connues : Paperclip refuse de parler à une autre.
- `creates` : si le dossier existe, la tâche est sautée. **À savoir** : ne l'efface pas. Paperclip garde une copie de la première clé, il faudrait la lui redonner.
- La seconde tâche prépare deux dossiers vides, un par clé GitHub : les notes et les PR. Elle est à part, car `creates` saute la première sur un serveur déjà installé.
- **Vérifier** : `sudo ls -lR /etc/infra/secrets/paperclip`

## ansible/conteneurs/copier-les-fichiers.yml

### Les dossiers

@@ ansible/conteneurs/copier-les-fichiers.yml 1 25

- **Effet** : crée les dossiers absents et corrige le propriétaire ou les droits s'ils ont changé.
- Lire les droits : trois chiffres pour le propriétaire, le groupe, les autres. 7 = tout, 5 = lire et entrer, 0 = rien. `0750` ferme donc le dossier aux autres utilisateurs.
- `65534` est l'utilisateur `nobody`, sans aucun pouvoir. Le bouton tourne sous ce compte.
- `/srv/data/bouton` et `/var/lib/infra-sync` sont séparés exprès : le bouton écrit dans l'un, root dans l'autre. Un bouton piraté ne peut pas falsifier ce que root écrit.
- **À la main**, pour une ligne : `sudo install -d -o 10000 -g 10000 -m 0700 /srv/data/hermes`
- **Vérifier** : `sudo ls -ln /srv/data`

### Arrêter ce qui a été supprimé

@@ ansible/conteneurs/copier-les-fichiers.yml 27 42

- **Effet** : pour chaque service et chaque appli installés, cherche son double dans le dépôt. `/opt/infra/apps/taches/compose.yaml` devient `/home/ethan/infra/apps/taches/compose.yaml`. Si ce fichier n'existe pas, son conteneur est arrêté.
- `register` garde la liste trouvée. `depth: 2` limite la recherche à `stack/<nom>/` et `apps/<nom>/`.
- **À la main** : `sudo docker compose --project-directory /opt/infra/apps/taches down`, qui supprime le conteneur.
- **À savoir** : ses données dans `/srv/data` et son secret restent. C'est voulu : on ne détruit pas tes données sur une erreur de fusion.

### Copier le dépôt

@@ ansible/conteneurs/copier-les-fichiers.yml 44 50

- **Effet** : `rsync` compare la taille et la date de chaque fichier, envoie seulement les différences, et supprime ce qui n'est plus dans Git.
- **Utilité** : le dépôt dans `~/infra` appartient à ton compte. `/opt/infra` est fermé aux autres par root, car il contient les secrets.
- **À la main** : `sudo rsync -a --delete --filter=-p_.env ~/infra/apps/ /opt/infra/apps/`
- `--filter=-p_.env` : ne copie ni n'efface les `.env`, car ce sont les secrets. Le `_` remplace l'espace entre la règle `-p` et le nom `.env` : Ansible couperait l'option à l'espace. Le `p` (pour *perishable*, « périssable ») annule cette règle dans un dossier retiré du dépôt : si `apps/meteo/` disparaît de ton clone `~/infra`, tout `/opt/infra/apps/meteo/` est effacé, son `.env` compris. Un fichier ignoré par Git, laissé dans `~/infra/apps/meteo/`, garde ce dossier : efface-le aussi. Avec un simple `--exclude=.env`, ce `.env` empêchait d'effacer le dossier, et la tâche suivante y remettait le secret.
- **À savoir** : le `/` final de la source veut dire « le contenu du dossier ». Une modification faite à la main dans `/opt/infra` est écrasée au prochain passage.

### Les secrets

@@ ansible/conteneurs/copier-les-fichiers.yml 52 70

- **Effet** : copie chaque secret en `.env` à côté du `compose.yaml` qui en a besoin. Le mode `0600` le rend lisible par root seulement.
- `splitext | first` enlève l'extension : `…/apps/meteo.env` devient `…/apps/meteo`, le dossier de destination.
- `remote_src: true` précise que le fichier source est déjà sur le serveur. Ici, Ansible tourne sur ce même serveur : la ligne rend surtout l'intention claire.
- `when` est une condition : le secret est copié seulement si le dossier contient un `compose.yaml`, donc un conteneur à lancer. Exemple : un fichier `/etc/infra/secrets/stack/claude.env` ne serait pas copié, car `stack/claude/` ne contient que les fiches de Claude. Le vrai jeton de Claude, `/etc/infra/secrets/claude.env`, n'est pas concerné : cette tâche ne lit que `stack/` et `apps/`. Un secret n'a rien à faire dans un dossier qu'aucun conteneur ne lit.
- Le conteneur ne reçoit ces valeurs, en variables d'environnement, que si son `compose.yaml` contient `env_file: [{ path: .env, required: false }]`.
- **Vérifier** : `sudo ls -l /opt/infra/stack/hermes/.env` montre les droits sans afficher le contenu

### Retirer un secret supprimé

@@ ansible/conteneurs/copier-les-fichiers.yml 72 91

- **Effet** : cherche chaque `.env` dans `/opt/infra/stack/<nom>/` et `/opt/infra/apps/<nom>/`, puis l'efface si son secret n'est plus dans `/etc/infra/secrets`. Sans cela, la vieille copie resterait pour toujours, car `rsync` ne touche pas aux `.env`.
- Le calcul inverse celui de la tâche d'avant : `/opt/infra/stack/dashboard/.env` donne le dossier `/opt/infra/stack/dashboard`, puis `/etc/infra/secrets/stack/dashboard` et enfin `…/dashboard.env`.
- `is not file` est vrai quand ce fichier n'existe pas : seul ce `.env`-là est effacé.
- **À savoir** : au lancement des conteneurs, Compose voit que la configuration a changé et recrée le conteneur, qui perd ces variables. Un `.env` posé à la main dans `/opt/infra`, sans secret dans `/etc/infra/secrets`, est effacé aussi.
- **À la main** : `sudo rm /opt/infra/stack/dashboard/.env`
- **Vérifier** : `sudo ls -a /opt/infra/stack/dashboard` ne montre plus de `.env`

### L'adresse du serveur

@@ ansible/conteneurs/copier-les-fichiers.yml 93 98

- **Effet** : écrit une ligne, par exemple `SERVER_FQDN=vps.<ton-réseau>.ts.net`. Compose l'utilise pour remplacer `${SERVER_FQDN}` dans les fichiers, comme les liens du tableau de bord.
- **Utilité** : ton adresse privée n'est pas écrite dans ces fichiers, qui sont publics.

## ansible/serveur/sauvegarde.yml

### Le service

@@ ansible/serveur/sauvegarde.yml 1 18

- **Effet** : crée une unité systemd qui lance le script expliqué dans [Les scripts](#code:scripts/sauvegarder.sh), en root.
- `ExecStopPost` s'exécute à la fin, même si la copie a échoué ou a été tuée. Le `-` devant ignore son erreur quand le conteneur n'était pas figé.
- **À la main** : `sudo systemctl start sauvegarde`
- **Vérifier** : `sudo ls /var/backups/infra`

### Chaque nuit

@@ ansible/serveur/sauvegarde.yml 20 36

- **Effet** : un `.timer` est le réveil de systemd. Il lance le `.service` du même nom.
- `Persistent=true` : si le PC était sous Windows ou éteint à 3 h, la copie se fait au démarrage suivant de Debian.
- **Vérifier** : `systemctl list-timers sauvegarde.timer`

### Installer et démarrer

@@ ansible/serveur/sauvegarde.yml 37 51

- **Effet** : copie le script dans un dossier qui appartient à root, puis met le réveil en route.
- **Utilité de la copie** : un programme lancé en root ne doit pas pouvoir être modifié par un compte qui ne l'est pas.

## ansible/serveur/carte-tailscale.yml

**Rôle global** : chaque minute, écrire la liste des appareils Tailscale pour la carte « Réseau Tailscale » du tableau de bord. Aucune clé API : `tailscale status` lit ce que le serveur sait déjà.

### Le script et le service

@@ ansible/serveur/carte-tailscale.yml 1 36

- **Effet** : copie le script expliqué dans [Les scripts](#code:scripts/carte-tailscale.py), puis crée le service qui le lance.
- `DynamicUser=yes` : systemd invente un utilisateur pour la durée du lancement, puis l'oublie. Il n'a aucun droit sur le reste du serveur.
- `StateDirectory=carte-tailscale` : le seul dossier où il peut écrire, `/var/lib/carte-tailscale`. Systemd le crée et le garde d'une fois sur l'autre.
- `ProtectSystem=strict` et `ProtectHome=yes` : tout le reste du disque est en lecture seule, et les dossiers personnels sont cachés.
- `RestrictAddressFamilies=AF_UNIX` : pas d'accès au réseau. Il ne parle qu'à Tailscale, par son fichier local `/var/run/tailscale/tailscaled.sock`.
- **À la main** : `sudo systemctl start carte-tailscale`
- **Vérifier** : `sudo cat /var/lib/carte-tailscale/appareils.json`

### Chaque minute

@@ ansible/serveur/carte-tailscale.yml 38 52

- **Effet** : `OnCalendar=minutely` lance le service au début de chaque minute. `AccuracySec=5s` : systemd peut décaler ce départ de 5 secondes au plus.
- **Vérifier** : `systemctl list-timers carte-tailscale.timer`

### Démarrer

@@ ansible/serveur/carte-tailscale.yml 54 70

- **Effet** : applique les changements de systemd, écrit la liste une première fois, puis met le réveil en route.
- `failed_when: false` : même si Tailscale ne répond pas à ce moment-là, l'installation continue. La carte affichera alors une erreur, et le réveil réessaiera une minute plus tard.
- **À savoir** : si le fichier n'existait pas au démarrage du tableau de bord, la carte affiche une erreur. Redémarre-le : `docker restart tableau-de-bord`.

## ansible/hermes/configurer.yml

### Configuration et règles

@@ ansible/hermes/configurer.yml 1 10

- **Effet** : lit chaque modèle, remplace les `{{ … }}`, puis écrit le résultat dans `/srv/data/hermes`. Dans `config.yaml`, `{{ server_fqdn }}` devient ainsi ta vraie adresse.
- `/srv/data/hermes` sur le serveur est `/opt/data` dans le conteneur : c'est le même dossier, partagé par un volume.
- **À savoir** : si tu modifies `config.yaml` directement sur le serveur, ton changement est écrasé à la prochaine installation. Il faut passer par Git.
- **Vérifier** : `sudo grep public_url /srv/data/hermes/config.yaml`

### Compétences

@@ ansible/hermes/configurer.yml 12 26

- **Effet** : copie le dossier `dev` ou `gardien` dans les compétences d'Hermes. Chacun contient un `SKILL.md`, un mode d'emploi que le modèle lit.
- `directory_mode` règle les dossiers créés, `mode` les fichiers. Un dossier a besoin du droit « entrer » en plus, d'où `0700` et non `0600`.
- `difference` soustrait deux listes : `[dev, gardien]` moins ce que tu as gardé. Le résultat est ce qu'il faut effacer.
- **À savoir** : les autres compétences, créées par Hermes lui-même, ne sont pas touchées.
- **Vérifier** : `sudo ls /srv/data/hermes/skills`

## ansible/conteneurs/lancer.yml

### Les services de base

@@ ansible/conteneurs/lancer.yml 1 8

- **Effet** : pour chaque service, Compose compare le conteneur en marche à son `compose.yaml`. Identique : rien. Différent (image, variable, port, étiquette) : l'ancien est supprimé, un nouveau est créé.
- `build: always` relance la construction de l'image. Docker réutilise chaque étape inchangée du `Dockerfile`, donc c'est presque instantané.
- `remove_orphans` supprime le conteneur d'un service retiré du `compose.yaml`.
- **À la main** : `sudo docker compose --project-directory /opt/infra/stack/hermes --env-file /opt/infra/common.env up -d --build --remove-orphans`
- **Vérifier** : `sudo docker ps`, colonne « CREATED » pour voir ce qui a été recréé

### Le cache de construction

@@ ansible/conteneurs/lancer.yml 10 15

- **Effet** : le **cache de construction**, ce sont les étapes d'images déjà construites, gardées pour aller plus vite la fois suivante. Sans limite, il grossit à chaque construction. Cette tâche efface les morceaux les plus anciens jusqu'à repasser sous `cache_de_construction_max` (`5GB`, dans `reglages.yml`). Docker compte 1 GB = 1024 × 1024 × 1024 octets, donc la limite fait environ 5,4 milliards d'octets.
- Rien d'utile n'est perdu : une étape effacée est simplement refaite à la prochaine construction, un peu plus lentement.
- `--force` évite la question « Are you sure? », à laquelle personne ne répondrait.
- `changed_when` : la commande finit par `Total: 0B` quand elle n'a rien effacé. Ansible affiche alors « ok », sinon « changed ».
- **À la main** : `sudo docker buildx prune --force --max-used-space 5GB`
- **Vérifier** : `sudo docker buildx du`, dernière ligne `Total`
- **À savoir** : chaque morceau est gardé ou effacé en entier. Le cache peut donc finir nettement sous la limite.

### Les redémarrages en attente

@@ ansible/conteneurs/lancer.yml 17 18

- **Effet** : exécute tout de suite les redémarrages demandés depuis le début, au lieu d'attendre la fin.
- **Utilité** : `hermes/extensions.yml` parle à Hermes. Il doit avoir relu sa configuration avant.

### Tes applis

@@ ansible/conteneurs/lancer.yml 20 36

- **Effet** : cherche chaque `apps/<nom>/compose.yaml` et le lance. C'est pour cela qu'ajouter un dossier dans Git suffit à installer une appli.
- `pull: missing` télécharge l'image seulement si le serveur ne l'a pas. Pour mettre à jour une appli, il faut donc changer le numéro de version dans son `compose.yaml`.
- **À savoir** : si une seule appli échoue, les autres sont quand même lancées, puis l'installation s'arrête en erreur.

## ansible/hermes/extensions.yml

### Le plugin Claude

@@ ansible/hermes/extensions.yml 1 8

- **Effet** : lance la commande `hermes plugins install` **dans** le conteneur. Le plugin permet à Hermes d'utiliser ton abonnement Claude, par le programme Claude Code, sans clé d'API payante.
- Il est rangé dans `/srv/data/hermes/plugins`, donc il survit quand le conteneur est recréé.
- `creates` avec `*` : si un dossier de ce nom existe, la commande n'est pas lancée.
- `failed_when` redéfinit l'échec : un code d'erreur, **sauf** si le message dit que le plugin est déjà là. Un code de retour de 0 veut dire « réussi ».
- **À savoir** : ici, un échec arrête l'installation. C'est voulu : sans ce plugin, Hermes ne peut pas répondre.

### Le rapport du gardien

@@ ansible/hermes/extensions.yml 10 29

- **Effet** : lit les tâches planifiées d'Hermes, puis ajoute le rapport s'il manque, ou le retire si tu as enlevé `gardien` des réglages.
- `0 8 * * *` est une date **cron** : minute 0, heure 8, puis chaque jour du mois, chaque mois, chaque jour de la semaine.
- `-u 10000` exécute la commande sous le compte `hermes`. En root, les fichiers créés pourraient lui être interdits.
- `--deliver local` garde le rapport dans `/srv/data/hermes/cron/output/`, sans l'envoyer sur Telegram.
- `argv` donne la commande mot par mot : les espaces et les `*` sont transmis tels quels.
- `changed_when: false` : lire une liste ne modifie rien, donc Ansible ne doit pas le compter comme un changement.
- **Vérifier** : `sudo docker exec -u 10000 hermes hermes cron list`

### ECC

@@ ansible/hermes/extensions.yml 31 47

- **Effet** : ajoute le catalogue `affaan-m/ECC` à Claude Code, puis installe le plugin `ecc`, seulement s'il est absent.
- Les deux `-e` indiquent où Claude Code range ses fichiers. `/opt/data/claude` est dans le volume, donc ta connexion et tes plugins sont conservés.
- `sh -c '… && …'` : la seconde commande ne part que si la première a réussi.
- **À savoir** : ECC ne sert que si tu lances `claude` toi-même. Quand Hermes répond, son plugin lance Claude Code sans ses propres plugins.

## ansible/acces/adresses-web.yml

### Démarrer Tailscale

@@ ansible/acces/adresses-web.yml 1 6

- **Effet** : garantit que `tailscaled` tourne, maintenant et au prochain démarrage. C'est `install.sh` qui l'a installé et connecté à ton compte.
- **Vérifier** : `tailscale status`

### Les adresses

@@ ansible/acces/adresses-web.yml 8 26

- **Effet** : fait de Tailscale un *reverse proxy*. Il reçoit la requête en HTTPS, la déchiffre, puis la transmet en HTTP au port local.

```text
ton téléphone → https://<serveur>:8444 → Tailscale → 127.0.0.1:8081 → conteneur doc
               chiffré                   déchiffre   interne au serveur
```

- Tailscale obtient et renouvelle le certificat HTTPS tout seul. Rien n'est ouvert sur Internet : seul un appareil de ton réseau Tailscale peut se connecter.
- `--bg` enregistre le réglage : il survit à un redémarrage. `timeout 30` abandonne après 30 secondes, car la commande attendrait sans fin si HTTPS n'était pas activé dans ton compte.
- `chemin` range deux applis sous la même adresse, comme `/sync`. Pour le navigateur, c'est alors le **même site** : l'appli Tâches réutilise ton cookie de connexion à Hermes.
- **Ajouter une appli** : `- { appli: Notes, adresse: 8447, conteneur: 8086 }`, avec `ports: ["127.0.0.1:8086:80"]` dans son `compose.yaml` si elle écoute sur le port 80.
- **À savoir** : effacer une ligne ne retire pas l'adresse du serveur. Il faut aussi lancer `sudo tailscale serve --https=8447 off`.
- **Vérifier** : `tailscale serve status`

### Le message d'aide

@@ ansible/acces/adresses-web.yml 28 33

- **Effet** : affiche un conseil dans le journal si au moins une adresse a échoué. `rc` est le code de retour de chaque commande, et `rejectattr` écarte celles qui valent 0.
- **À savoir** : la tâche d'avant ne s'arrête jamais en erreur (`failed_when: false`). Tes conteneurs tournent donc même si une adresse manque.

## ansible/acces/bouton-synchroniser.yml

### Le service

@@ ansible/acces/bouton-synchroniser.yml 1 19

- **Effet** : crée une **unité systemd**, c'est-à-dire la fiche d'un programme que systemd sait lancer et surveiller.

| Ligne | Effet |
| --- | --- |
| `After`, `Wants` | Attend le réseau et Docker. `After` donne l'ordre, `Wants` demande de démarrer l'autre |
| `StartLimitIntervalSec=0` | Retire la limite de systemd : 5 lancements en 10 secondes |
| `Type=oneshot` | Le programme fait son travail puis se termine, ce n'est pas un service permanent |
| `ExecStart` | La commande lancée, suivie de son argument : le dossier du dépôt |
| `TimeoutStartSec=30min` | Coupe une installation bloquée depuis 30 minutes |

- Aucun `User=` : il tourne en **root**, nécessaire pour installer des paquets et régler le pare-feu.
- **À la main** : `sudo systemctl start infra-sync` fait la même chose que ton clic
- **Vérifier** : `systemctl status infra-sync`

### Le déclencheur

@@ ansible/acces/bouton-synchroniser.yml 21 34

- **Effet** : le noyau prévient systemd quand un programme a fini d'écrire dans `clic`. systemd lance alors le `.service` du même nom.
- **Utilité** : le conteneur du bouton n'a ni root, ni Docker, ni accès au serveur. Il peut seulement écrire ce fichier, et systemd n'en lit jamais le contenu. Un bouton piraté pourrait donc déclencher une installation de `main`, rien d'autre.
- `WantedBy=paths.target` : la surveillance reprend à chaque démarrage du PC.

### L'activation

@@ ansible/acces/bouton-synchroniser.yml 36 43

- **Effet** : fait relire ses fichiers à systemd (`daemon-reload`), puis commence la surveillance. Sans cette relecture, il garderait l'ancienne version d'une unité modifiée.
- **À la main** : `sudo systemctl daemon-reload && sudo systemctl enable --now infra-sync.path`
- **Vérifier** : `systemctl is-active infra-sync.path` répond « active »

## ansible/serveur/claude.yml

### Installer Claude Code

@@ ansible/serveur/claude.yml 1 17

- **Effet** : ajoute le dépôt d'Anthropic à `apt`, puis installe la commande `claude` et deux outils pour elle : `gh` (les PR GitHub) et `pandoc` (ce manuel). `signed_by` : `apt` refuse un paquet qui n'est pas signé avec cette clé.
- **À savoir** : le canal `stable` a environ une semaine de retard sur la dernière version, pour éviter les gros défauts. Les mises à jour arrivent avec celles du système, à chaque clic.
- **Vérifier** : `claude --version`

### Son compte et ses dossiers

@@ ansible/serveur/claude.yml 19 33

- **Effet** : crée l'utilisateur Linux `claude`. Un mot de passe `!` n'est le résultat d'aucune saisie possible, et SSH n'accepte que ton compte : personne ne peut se connecter sous ce nom.
- `0700` : lui seul, et root, lisent son dossier. Ta connexion Claude y est rangée.

### Ses droits

@@ ansible/serveur/claude.yml 35 41

- **Effet** : écrit une règle `sudo`. Elle se lit « le compte claude, sur toute machine, peut agir comme root, sans mot de passe, pour : tout ». Avec `claude_administrateur: false`, « tout » devient une seule commande, lancer la sauvegarde.
- `validate` fait vérifier le fichier par `visudo` avant de le poser. Une faute ici bloquerait `sudo` pour toi aussi.
- **Vérifier** : `sudo -l -U claude`

### Ses fichiers

@@ ansible/serveur/claude.yml 43 60

- **Effet** : pose les trois fichiers de `stack/claude/`, expliqués dans [Claude sur le serveur](#claude). Ils appartiennent à root.

@@ ansible/serveur/claude.yml 62 67

- **Effet** : copie tout le dossier `stack/claude/skills/`. Aucun redémarrage : Claude relit ses fiches au début de chaque tâche.
- **À savoir** : une fiche ajoutée ou modifiée arrive au prochain clic. Une fiche supprimée du dépôt reste sur le serveur : efface aussi son dossier.
- **Vérifier** : `sudo ls /home/claude/.claude/skills`

### Son service

@@ ansible/serveur/claude.yml 69 94

- **Effet** : garde `taches.py` en marche en permanence, sous le compte `claude`.
- `ConditionPathExists=!…` : le `!` veut dire « n'existe pas ». Tant que `/etc/infra/claude-coupe` est là, le service ne démarre pas, même après un clic sur « Installer ».
- `EnvironmentFile=-…` : lit un secret s'il existe. Le `-` évite une erreur s'il manque.
- `Restart=always` : relancé 5 secondes après un plantage.

@@ ansible/serveur/claude.yml 96 103

- **Effet** : applique les changements, puis démarre ou arrête selon `reglages.yml`.
- **Vérifier** : `systemctl status claude-taches`

## ansible/redemarrages.yml

@@ ansible/redemarrages.yml 1 39

- **Effet** : ces tâches s'appellent des *handlers*. Un `notify` les met en attente, elles s'exécutent au prochain `flush_handlers` (il y en a un dans `serveur/sauvegarde.yml`, `serveur/carte-tailscale.yml`, `conteneurs/lancer.yml`, `acces/bouton-synchroniser.yml` et `serveur/claude.yml`) ou à la fin, dans l'ordre de ce fichier.
- Trois demandes du même redémarrage n'en font qu'un.

| Redémarrage | À la main | Ce que tu perds pendant ce temps |
| --- | --- | --- |
| SSH | `sudo systemctl reload ssh` | Rien, les connexions ouvertes restent |
| Journaux | `sudo systemctl restart systemd-journald` | Rien de visible |
| Écran et veille | `sudo systemctl restart systemd-logind` | Rien de visible |
| Menu de démarrage | `sudo update-grub` | Rien, l'effet vient au prochain démarrage |
| Docker | `sudo systemctl restart docker` | Les conteneurs continuent (`live-restore`), mais les adresses web peuvent couper quelques secondes |
| Hermes | `sudo docker restart hermes` | Hermes ne répond plus quelques instants, la tâche en cours reprend après |
| systemd | `sudo systemctl daemon-reload` | Rien |
| File de Claude | `sudo systemctl restart claude-taches` | La tâche en cours s'arrête et attend que tu la relances |

- **À savoir** : si l'installation échoue avant un `flush_handlers`, les redémarrages en attente sont perdus. Au clic suivant, le fichier est déjà bon, donc rien ne les redemande.

## ansible/modules.yml

@@ ansible/modules.yml 1 5

- **Effet** : `install.sh` télécharge ces trois **collections** depuis Ansible Galaxy, le catalogue officiel. Les modules `ansible.builtin.…` sont fournis d'office.
- **À la main** : `sudo /opt/infra-tools/venv/bin/ansible-galaxy collection install -r ~/infra/ansible/modules.yml`
- **À savoir** : aucune version n'est imposée. Une machine neuve prend donc la dernière, alors que ton serveur garde celle qu'il a déjà.
