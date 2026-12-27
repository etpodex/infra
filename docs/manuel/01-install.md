# install.sh, ligne par ligne

**En schéma** : [les étapes selon l'option](#schema-install), [la fonction `demander` pas à pas](#schema-fonction).

**Rôle global** : transformer une Debian ou une Ubuntu neuve en serveur complet, avec une seule commande. **Quand** : à la main la première fois, puis par `infra-sync` avec `--apply` à chaque nouveau commit sur `main`. **Lancé par** : root (`sudo`), sur le serveur.

L'idée à garder en tête : `install.sh` ne configure presque rien lui-même. Il prépare le terrain (outils, réseau, réponses), puis laisse Ansible faire le vrai travail à l'étape 5.

| Lignes | Partie | Avec `--apply` ? |
| --- | --- | --- |
| 1 à 78 | Réglages et petites fonctions | oui |
| 83 à 104 | 1. Vérifier le système | oui |
| 109 à 129 | 2. Installer Ansible | oui |
| 131 à 158 | 3. Tailscale | non |
| 160 à 235 | 4. Questions et secrets | non |
| 237 à 248 | 5. Lancer Ansible | oui, puis le script s'arrête |
| 250 à 269 | 6. Connecter Claude | non |
| 271 à 290 | 7. Résumé | non |

## Préparation

### Lignes 1 à 35 : shebang, aide, mode strict

@@ install.sh 1 35

- `#!/usr/bin/env bash` (le « shebang ») dit au système quel programme lit ce fichier. `env` cherche `bash` dans le `PATH`.
- Les lignes 2 à 34 sont des commentaires, mais pas seulement : la ligne 50 les affiche quand tu tapes `--help`. La doc et le code ne peuvent donc pas se contredire.
- `set -euo pipefail` est la ligne la plus importante du script :
    - `-e` : arrêt dès qu'une commande échoue ;
    - `-u` : arrêt si on lit une variable jamais définie (c'est ce qui a révélé le bug `SERVER_TYPE`) ;
    - `-o pipefail` : dans `a | b`, l'échec de `a` compte aussi. Sans cela, seul `b` serait regardé.

### Lignes 37 à 42 : les constantes

@@ install.sh 37 42

- `${BASH_SOURCE[0]}` est le chemin du script. `dirname` garde le dossier, `cd … && pwd` le transforme en chemin absolu. Résultat : le script marche quel que soit l'endroit d'où tu le lances.
- `$( … )` exécute une commande et la remplace par ce qu'elle affiche.
- `/etc/infra` est **hors du dépôt**, exprès : un `git add` malheureux ne peut pas publier tes secrets.
- `VENV` est un environnement Python séparé. Ansible y vit sans toucher au Python de Debian.

### Lignes 44 à 53 : lire les options

@@ install.sh 44 53

- `"$@"` représente tous les arguments, chacun gardé intact même s'il contient des espaces.
- `case … esac` compare l'argument à des motifs. `;;` termine un cas, `*)` attrape tout le reste.
- `sed -n '2,33p' "$0"` affiche les lignes 2 à 33 du script lui-même (`$0`).
- Une option inconnue donne `exit 1`. Tout code différent de 0 signifie « échec ».

### Lignes 55 à 59 : les fonctions d'affichage

**Nature du bloc : définition de 4 fonctions.** Rien ne s'affiche ici, Bash les mémorise seulement. Elles sont appelées dans tout le script : `etape` au début de chacune des 7 étapes, `info` pour un message normal, `alerte` pour un avertissement, `erreur` pour tout arrêter.

@@ install.sh 55 59

- `\033[1;34m` est un code couleur du terminal (gras, bleu) et `\033[0m` revient à la normale.
- `printf '%s' "$*"` sépare le format du texte. Un `%` dans le message ne casse donc rien.
- `erreur` écrit sur `>&2`, la sortie d'erreur, puis quitte. On l'utilise avec `||` : « fais ceci, **sinon** erreur ».

### Lignes 61 à 73 : `demander`, poser une question

**Nature du bloc : définition d'une fonction.** Aucune question n'est posée ici, Bash mémorise seulement la recette. La fonction est appelée 5 fois plus loin, une fois par paramètre et sans boucle : lignes 146, 177, 178, 180 et 221. Exemple d'appel :

```bash
demander GITHUB_TOKEN "Jeton GitHub du robot" secret
#        $1 : la case  $2 : la question        $3 : cacher la frappe
```

Le code de la fonction :

@@ install.sh 61 73

- `local` limite les variables à la fonction. `${3:-}` veut dire « le 3e argument, ou vide s'il manque », ce qui évite l'arrêt causé par `set -u`.
- `${!var}` est une **indirection** : si `var` contient `GITHUB_TOKEN`, on lit la valeur de `GITHUB_TOKEN`.
- Première sortie rapide : la variable a déjà une valeur, donc on ne pose pas la question.
- `[[ ! -t 0 ]]` teste si l'entrée n'est **pas** un terminal, par exemple quand un robot lance le script. Dans ce cas, réponse vide au lieu d'attendre sans fin.
- `read -s` cache la frappe, pour les jetons. `-r` empêche `\` d'être interprété.
- `printf -v "$var"` écrit la réponse dans la variable dont le **nom** est dans `var`. C'est l'inverse de `${!var}`.

### Lignes 75 à 78 : `lire_env`, relire un ancien secret

**Nature du bloc : définition d'une fonction.** Elle est appelée à l'étape 4, lignes 168 à 173, une fois par ancienne réponse à retrouver. Exemple d'appel : `lire_env "$HERMES_ENV" GITHUB_TOKEN`, où `$1` est le fichier et `$2` le nom à chercher.

@@ install.sh 75 78

- `-f` : le fichier existe-t-il ?
- `sed -n "s/^$2=//p"` cherche la ligne qui commence par `CLE=`, enlève ce début et affiche le reste.
- `head -n1` ne garde que la première occurrence.

## Étape 1 : vérifier le système

### Lignes 80 à 93 : root, distribution, administrateur

@@ install.sh 80 93

- `$EUID` est l'identifiant de l'utilisateur effectif. 0 = root.
- `. /etc/os-release` (le point) **charge** ce fichier dans le script. On récupère ainsi `$ID` (`debian`) et `$PRETTY_NAME`.
- `$SUDO_USER` contient le nom de la personne qui a tapé `sudo`, donc `ethan`. Sans lui, le script croirait que l'administrateur est root.

### Lignes 95 à 104 : VPS ou vrai PC ?

@@ install.sh 95 104

- `systemd-detect-virt -q` ne dit rien (`-q`), mais répond par son code de retour : 0 dans une machine virtuelle, autre chose sur un vrai PC.
- `if commande; then` teste justement ce code de retour. Une commande dans un `if` ne déclenche pas `set -e`.
- Ce bloc est **avant** l'étape 4 qui utilise `SERVER_TYPE`. Il était mal placé à l'origine, c'est la correction de la PR #4.

## Étape 2 : installer Ansible

### Lignes 106 à 123 : le venv

@@ install.sh 106 123

- `[[ ! -x … ]]` : seulement si `ansible-playbook` n'est pas déjà exécutable. Voilà l'**idempotence** écrite à la main : la 2e fois, tout ce bloc est sauté.
- `DEBIAN_FRONTEND=noninteractive` interdit à apt d'ouvrir des écrans de questions.
- `-qq` et `>/dev/null` cachent le bavardage, mais les erreurs restent visibles (elles passent par `stderr`).
- Le petit programme Python sort avec 0 si la version est assez récente. `sys.version_info < (3, 11)` vaut `False`, soit 0, soit succès.
- `ansible-core==2.18.*` : on accepte les correctifs 2.18.x, jamais un saut vers 2.19.

### Lignes 124 à 129 : collections et dossiers

@@ install.sh 124 129

- `ansible-galaxy` installe les modules supplémentaires listés dans `ansible/modules.yml`. Cette ligne tourne aussi avec `--apply`.
- `mkdir -p` crée les dossiers parents et ne se plaint pas s'ils existent.
- `chmod 700` : root peut lire, écrire et entrer. Les autres, rien. C'est le **Need to Know**.

## Étape 3 : Tailscale (installation seulement)

### Lignes 131 à 140 : installer le service

@@ install.sh 131 140

- Le `if` de la ligne 131 englobe les étapes 3 et 4, jusqu'à la ligne 235. Avec `--apply`, on saute tout.
- `command -v tailscale` vérifie que la commande existe.
- `curl … | sh` exécute un script venu d'Internet. C'est la méthode officielle de Tailscale, mais retiens le réflexe : on ne fait ça qu'avec une source de confiance, en HTTPS. `-f` fait échouer curl sur une erreur 404 au lieu d'exécuter une page d'erreur.
- `systemctl enable --now` : démarre maintenant **et** à chaque démarrage.

### Lignes 142 à 152 : rejoindre le réseau

@@ install.sh 142 152

- `jq -r .BackendState` extrait un champ du JSON. `-r` enlève les guillemets.
- On ne se connecte que si l'état n'est pas `Running` : encore l'idempotence.
- `--hostname=vps` choisit le nom dans le réseau. `--ssh=false` n'active pas le SSH géré par Tailscale : on garde le SSH classique, avec tes clés.

### Lignes 153 à 158 : retenir les noms

@@ install.sh 153 158

- `// empty` en jq : « si le champ est absent, n'affiche rien ». La ligne 154 transforme ce vide en erreur claire.
- `sed 's/\.$//'` retire le point final des noms DNS complets (`vps.tail….ts.net.`).

## Étape 4 : questions et secrets (installation seulement)

### Lignes 160 à 173 : retrouver les anciennes réponses

@@ install.sh 160 173

- `: "${VAR:=valeur}"` est un idiome Bash. `:` ne fait rien, mais `:=` affecte la valeur si `VAR` est vide.
- Conséquence sans `--reconfigure` : les jetons déjà donnés sont relus, et `demander` ne pose que les questions restées **vides**.
- **Piège** : avec `--reconfigure`, les anciens jetons ne sont **pas** relus. Appuyer sur Entrée les **efface**. Pour ajouter un seul jeton, lance plutôt `sudo ./install.sh` sans option.

### Lignes 175 à 184 : les questions

@@ install.sh 175 184

- Le mot `secret` en 3e argument active la frappe cachée.
- `[[ -n "$X" ]] || X=…` : « si X est rempli, ne fais rien, sinon génère-le ». Ton mot de passe d'interface est donc créé une fois et gardé ensuite, même avec `--reconfigure`.
- `openssl rand -base64 18` tire 18 octets au hasard. `tr -d '/+='` enlève les caractères pénibles à recopier.

### Lignes 186 à 198 : écrire les secrets

@@ install.sh 186 198

- Les parenthèses `( … )` ouvrent un **sous-shell** : le `umask 077` ne vaut qu'à l'intérieur.
- `umask 077` retire tous les droits au groupe et aux autres. Le fichier **naît** en 600, sans instant où il serait lisible.
- `cat > fichier <<EOF … EOF` est un *heredoc* : tout le texte est écrit dans le fichier, variables remplacées.

### Lignes 200 à 223 : ne pas s'enfermer dehors

@@ install.sh 200 223

- `getent passwd … | cut -d: -f6` donne le dossier personnel (6e champ, séparé par `:`).
- `-s` : le fichier existe **et** n'est pas vide. Sans clé SSH, le mot de passe reste permis. Dès qu'une clé est là, il est coupé.
- Le script vérifie qu'une clé existe, pas que **tu** possèdes la bonne. C'est ce qui t'est arrivé avec les deux profils Windows.
- Ligne 210 : sans `--reconfigure`, on relit l'ancien choix dans `local-vars.yml`.
- **Piège** : seule la réponse exacte `oui` ferme le port. Entrée, `Oui` ou `o` le rouvrent.

### Lignes 225 à 235 : écrire `local-vars.yml`

@@ install.sh 225 235

- C'est le **pont** entre Bash et Ansible : chaque ligne devient une variable Ansible.
- `$(date '+%F %T')` met la date dans l'en-tête, pratique pour savoir quand la config a changé.

## Étapes 5 à 7

### Lignes 237 à 248 : lancer Ansible

@@ install.sh 237 248

- Le test de la ligne 237 protège `--apply` : sans `local-vars.yml`, rien n'a encore été installé.
- `ANSIBLE_…=… commande` règle Ansible pour cette seule commande.
- `--inventory localhost,` : la machine à configurer est celle-ci. La virgule dit « voici la liste », et non un nom de fichier.
- `--extra-vars "@fichier"` charge tes réponses avec la **priorité maximale**.
- `[[ … ]] && exit 0` : en mode `--apply`, le travail est terminé ici.

### Lignes 250 à 269 : connecter Claude

**Nature du bloc : définition d'une fonction, puis une condition qui l'utilise.** `claude_dans_hermes` est définie aux lignes 256 à 260. Le `if` juste en dessous l'appelle ligne 261 pour savoir si Claude est connecté, et ligne 266 pour lancer la connexion.

@@ install.sh 250 269

- `opts=()` est un **tableau** vide. `"${opts[@]}"` se déplie en zéro ou plusieurs arguments propres.
- `shift` retire le premier argument : `-it` part vers `docker exec`, le reste va à `claude`. Mélanger les deux était le bug de la PR #5 (`No such container: auth`).
- `-u 10000` : l'utilisateur `hermes`, pas root. `-e` passe une variable d'environnement au conteneur.
- La logique : déjà connecté ? Sinon, y a-t-il un humain devant (`-t 0`) ? Sinon, message pour plus tard.
- `|| alerte` : un login raté ne fait pas échouer toute l'installation.

### Lignes 271 à 290 : le résumé

@@ install.sh 271 290

- `SERVER_FQDN` est relu depuis le fichier avec `sed`, puis inséré dans le texte du heredoc.
- Le mot de passe n'est **pas** affiché, seulement la commande pour le lire. Il ne traîne donc pas dans l'historique du terminal.
