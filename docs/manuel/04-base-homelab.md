# Rôles base et homelab

## ansible/roles/base/defaults/main.yml

**Rôle global** : les réglages par défaut du rôle `base`. **Quand** : lus avant ses tâches.

@@ ansible/roles/base/defaults/main.yml 1 14

- `base_packages` est une liste, passée d'un coup au module `apt`.
- Préfixer les variables par le nom du rôle (`base_…`) évite que deux rôles se marchent dessus.

## ansible/roles/base/handlers/main.yml

**Rôle global** : les redémarrages à faire **seulement si** quelque chose a changé. **Quand** : à la fin du play, si une tâche les a appelés avec `notify`.

@@ ansible/roles/base/handlers/main.yml 1 10

- `reloaded` relit la configuration sans couper les connexions SSH en cours. `restarted` arrête puis relance.
- Un handler appelé trois fois ne s'exécute qu'une fois.
- Les handlers attendent la fin de **tous** les rôles, sauf si une tâche `flush_handlers` les force. Si le play échoue avant, ils ne tournent pas.

## ansible/roles/base/tasks/main.yml

**Rôle global** : le socle système (paquets, SSH, swap, pare-feu). **Quand** : premier rôle, à chaque exécution.

### Lignes 1 à 13 : paquets

@@ ansible/roles/base/tasks/main.yml 1 13

- Anatomie d'une tâche : `name` (ce que tu lis dans le journal), le **module** (`ansible.builtin.apt`), puis ses paramètres.
- `cache_valid_time: 3600` : pas de nouveau `apt update` si le dernier a moins d'une heure.
- `upgrade: safe` met à jour sans supprimer de paquets.
- `state: present` veut dire « doit être installé », et non « installe ». Toute la philosophie d'Ansible est là.

### Lignes 15 à 35 : D-Bus, nom, heure

@@ ansible/roles/base/tasks/main.yml 15 35

- D-Bus est le bus par lequel les programmes système se parlent. `hostname` et `timezone` en ont besoin, d'où l'ordre (PR #4).
- `systemd-timesyncd` demande l'heure exacte à Internet (protocole **NTP**). Une horloge juste compte aussi pour la sécurité : certificats, connexions et journaux en dépendent.
- `started` = en marche maintenant, `enabled` = aussi au prochain démarrage. Ce sont deux choses différentes.

### Lignes 37 à 58 : mises à jour et journaux

@@ ansible/roles/base/tasks/main.yml 37 58

- `copy` avec `content:` écrit un fichier dont le texte est dans la tâche. Le `|` garde les retours à la ligne.
- `mode: "0644"` : lecture pour tous, écriture pour root. Les guillemets comptent, sinon YAML peut lire un nombre et se tromper.
- Les dossiers en `.d` (`journald.conf.d`) permettent d'ajouter **son** fichier sans modifier celui de Debian. Le préfixe `10-` règle l'ordre de lecture.
- `notify` doit reprendre **exactement** le nom du handler.

### Lignes 60 à 80 : l'utilisateur `deploy`

@@ ansible/roles/base/tasks/main.yml 60 80

- `append: true` **ajoute** le groupe `sudo`. Sans lui, l'utilisateur perdrait ses autres groupes.
- La clé n'est posée que si `DEPLOY_SSH_PUBKEY` existe, donc en mode `ci`. `exclusive: true` efface toute autre clé.
- `validate: visudo -cf %s` teste une copie temporaire (`%s`) avant de remplacer le vrai fichier. Un sudoers cassé bloquerait `sudo` pour tout le monde.
- **À savoir** : chez toi, ce compte est créé alors qu'il ne sert à rien. Sans clé ni mot de passe, personne ne peut s'y connecter, mais un compte sudo inutile reste une surface à réduire un jour (*Least Privilege*).

### Lignes 82 à 97 : durcir SSH

@@ ansible/roles/base/tasks/main.yml 82 97

- `{{ 'yes' if ssh_password_auth else 'no' }}` est un *if* en une ligne, calculé avant l'écriture.
- `KbdInteractiveAuthentication no` ferme l'autre chemin par lequel un mot de passe pourrait passer.
- `AllowUsers` est une **liste blanche**. La ligne construit `[deploy, ethan]`, retire les doublons (`unique`) et colle avec des espaces (`join`).
- Dans SSH, la **première** valeur lue gagne. Debian charge `sshd_config.d/` au début de son fichier principal, donc nos réglages l'emportent.
- `sshd -t` vérifie la syntaxe avant la pose. Il ne vérifie pas que tu as une clé valide.

### Lignes 99 à 113 : le swap

@@ ansible/roles/base/tasks/main.yml 99 113

- Aucun module ne crée un swap, on utilise donc `command`. Le `>` replie plusieurs lignes en une seule.
- `sh -c '…'` est nécessaire car `command` ne comprend pas `&&`.
- `creates: /swapfile` rend la commande idempotente : si le fichier existe, on saute.
- La 2e tâche écrit la ligne dans `/etc/fstab`, pour retrouver le swap après un redémarrage.
- Changer `swap_size_mb` plus tard n'aura **aucun effet**, justement à cause de `creates`. Il faudrait supprimer le fichier d'abord.

### Lignes 115 à 147 : le pare-feu

@@ ansible/roles/base/tasks/main.yml 115 147

- ufw est une surcouche simple du pare-feu du noyau.
- Règle 1 : tout ce qui entre par la carte virtuelle `tailscale0` est accepté. Ces paquets viennent forcément d'un appareil de ton réseau.
- Règle 2 : UDP 41641 permet à deux appareils de se parler en direct, sans relais.
- `delete: "{{ not base_ssh_public_open }}"` : même tâche pour ouvrir ou fermer. Si le port ne doit pas être ouvert, la règle est supprimée.
- `loop` répète la tâche, `item` contient la valeur du tour : `"80"` puis `"443"`.
- `policy: deny` arrive **en dernier** : on autorise Tailscale avant de tout refuser.

**Piège important** : Docker écrit ses propres règles et **contourne ufw**. Un conteneur avec `ports: ["8080:80"]` serait joignable depuis ton Wi-Fi malgré le `deny`. C'est pour cela que tous les ports du dépôt commencent par `127.0.0.1:`. Vérifie toujours ce point avant de fusionner une appli.

## ansible/roles/homelab/defaults/main.yml et handlers/main.yml

**Rôle global** : la liste des outils matériels, et les deux redémarrages propres à ce rôle. **Quand** : avec le rôle `homelab`.

@@ ansible/roles/homelab/defaults/main.yml 1 7
@@ ansible/roles/homelab/handlers/main.yml 1 9

- `update-grub` relit les réglages et réécrit le menu de démarrage. `changed_when: true` : une commande ne sait pas dire si elle a changé quelque chose, on le déclare.
- L'effet sur l'écran n'arrive qu'au **prochain démarrage**, car c'est une option du noyau.

## ansible/roles/homelab/tasks/main.yml

**Rôle global** : empêcher un vrai PC de se comporter comme un PC de bureau. **Quand** : deuxième rôle, si `server_type == 'homelab'`.

### Lignes 1 à 38 : ne jamais dormir

@@ ansible/roles/homelab/tasks/main.yml 1 38

- `masked: true` relie l'unité à `/dev/null`. C'est plus fort que `disabled` : même un autre programme ne peut plus la démarrer.
- Une *target* systemd est un état du système (« en veille »), pas un programme.
- `logind` gère les sessions, le capot et les boutons. `HandlePowerKey` n'est pas cité : le bouton d'alimentation garde donc son effet normal, une extinction propre.

### Lignes 40 à 53 : éteindre l'écran

@@ ansible/roles/homelab/tasks/main.yml 40 53

- `consoleblank=60` est une option passée au noyau par GRUB.
- La ligne reprend `$GRUB_CMDLINE_LINUX_DEFAULT` avant d'ajouter la sienne : on complète, on n'écrase pas.

### Lignes 55 à 74 : surveiller le matériel

@@ ansible/roles/homelab/tasks/main.yml 55 74

- `failed_when: false` : cette tâche ne peut jamais échouer. À réserver à ce qui est vraiment facultatif, car cela cache aussi les vraies erreurs.
- `fstrim.timer` prévient chaque semaine le SSD des blocs libérés, ce qui garde ses performances.
