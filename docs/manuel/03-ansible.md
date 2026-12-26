# Ansible : les fichiers de base

**En schéma** : [comparer puis corriger](#schema-ansible), [ce qui bouge et ce qui reste](#schema-effets).

Ces fichiers disent à Ansible **où** travailler, **avec quels réglages** et **dans quel ordre**. Le travail lui-même est dans les rôles, aux chapitres suivants.

## ansible/ansible.cfg

**Rôle global** : les réglages du programme Ansible. **Quand** : lu à chaque lancement (`install.sh` indique son chemin avec `ANSIBLE_CONFIG`).

@@ ansible/ansible.cfg 1 17

- Format INI : des `[sections]` et des `clé = valeur`.
- `inventory` est la valeur par défaut. Chez toi, `install.sh` la remplace avec `-i inventory-local.yml`.
- `result_format = yaml` rend les erreurs lisibles, au lieu d'un gros bloc JSON.
- `host_key_checking = false` : accepte un serveur inconnu sans demander. C'est un compromis pour le mode `ci`. Sans effet chez toi, puisqu'il n'y a pas de SSH.
- `[ssh_connection]` ne sert qu'en mode `ci` : `ControlMaster` garde une seule connexion SSH ouverte pour toutes les tâches.

## ansible/inventory-local.yml

**Rôle global** : dire « la machine à configurer, c'est celle-ci ». **Quand** : à chaque exécution chez toi.

@@ ansible/inventory-local.yml 1 10

- `all:` est le groupe qui contient toutes les machines, `hosts:` les liste, `vps:` est notre seule machine.
- `ansible_connection: local` : exécuter directement, sans SSH.
- `ansible_user` ne sert pas à se connecter ici, mais le rôle `base` le lit pour écrire `AllowUsers`. S'il était faux, tu perdrais ton accès SSH.
- `| default('root')` est un **filtre Jinja** : valeur de secours si la variable n'existe pas.

## ansible/inventory.yml

**Rôle global** : le même serveur, joint à distance. **Quand** : mode `ci` seulement.

@@ ansible/inventory.yml 1 11

- `lookup('ansible.builtin.env', 'VPS_HOST')` lit une variable d'environnement de la machine qui **lance** Ansible.
- `default('deploy', true)` : le `true` applique aussi la valeur de secours quand le texte est **vide**, pas seulement absent.

## ansible/requirements.yml

**Rôle global** : la liste des modules à télécharger. **Quand** : étape 2 de `install.sh`, avant tout playbook.

@@ ansible/requirements.yml 1 7

- Une **collection** est un paquet de modules. `ansible.builtin` est fourni d'office, le reste se déclare ici.
- Aucune version n'est figée. C'est simple, mais une mise à jour majeure pourrait un jour changer un comportement.

## ansible/site.yml

**Rôle global** : le playbook principal, la recette complète. **Quand** : étape 5 de `install.sh`.

@@ ansible/site.yml 1 17

- Le `-` commence un élément de liste. Ce fichier contient **un seul** *play*, c'est-à-dire « telles machines reçoivent tels rôles ».
- `hosts: vps` désigne la machine de l'inventaire, `become: true` passe root.
- Un rôle s'écrit `- base`, ou `- role: homelab` quand on ajoute une condition `when:`.
- Dans un `when:`, on écrit la variable **sans** `{{ }}` : Ansible attend déjà une expression.
- L'ordre est une dépendance : sans `docker`, le rôle `stack` ne peut rien lancer.

## ansible/bootstrap.yml

**Rôle global** : la toute première installation d'un VPS loué. **Quand** : mode `ci`, une seule fois. Jamais chez toi.

@@ ansible/bootstrap.yml 1 31

- `vars:` définit des variables pour ce play. Elles passent avant les `defaults` des rôles.
- `post_tasks:` s'exécute **après** les rôles. L'ordre est vital : on vérifie Tailscale, puis on ferme le port 22.
- `register: ts_status` garde le résultat de la commande dans une variable.
- `changed_when: false` : lire un état ne modifie rien, donc on ne le compte pas comme un changement.
- `(ts_status.stdout | from_json).BackendState` transforme le texte JSON en objet et lit un champ.

## ansible/group_vars/all.yml

**Rôle global** : le tableau de bord des réglages. **Quand** : lu automatiquement à chaque exécution, grâce à son nom : `group_vars/<groupe>.yml`, ici le groupe `all`.

### Lignes 1 à 23 : identité, type, mode

@@ ansible/group_vars/all.yml 1 23

- `server_type` et `infra_mode` valent `vps` et `ci` ici, mais `homelab` et `local` chez toi, car `/etc/infra/local-vars.yml` passe avant.
- C'est un choix sain : le dépôt garde une valeur générique, chaque serveur garde ses particularités.

### Lignes 24 à 47 : SSH, swap, applis publiques, dossiers, services

@@ ansible/group_vars/all.yml 24 47

- `ssh_password_auth: false` : le défaut est la valeur **sûre**. On doit faire un effort pour ouvrir, pas pour fermer (*secure by default*).
- `stack_services` est une **liste**. Le rôle `stack` boucle dessus, dans cet ordre.

### Lignes 48 à 66 : réseau, ECC, gardien et dev

@@ ansible/group_vars/all.yml 48 66

- `server_fqdn` est construit à partir de deux autres variables. Les guillemets sont obligatoires : en YAML, une valeur qui commence par `{` serait prise pour un dictionnaire.
- `hermes_gardien` et `hermes_dev` sont des interrupteurs : `false` retire la compétence du serveur au déploiement suivant.

## Qui gagne quand une variable est définie deux fois ?

Du plus faible au plus fort, pour ce dépôt :

1. `roles/<rôle>/defaults/main.yml`
2. `group_vars/all.yml`
3. `vars:` dans le playbook (`bootstrap.yml`)
4. `set_fact` et `register`, pendant l'exécution
5. `-e @/etc/infra/local-vars.yml` : gagne toujours

Exemple : `base_ssh_public_open` vaut `false` dans les `defaults`. Si tu réponds « non » à la fermeture du port, `local-vars.yml` contient `true`, et c'est `true` qui s'applique.
