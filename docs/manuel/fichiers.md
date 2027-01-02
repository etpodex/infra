# Tous les fichiers

Une ligne par fichier : **ce qu'il fait** et **quand il sert**. Touche un nom souligné pour lire son code expliqué.

<div id="filtre-fichiers"></div>

## À la racine

| Fichier | Ce qu'il fait | Quand |
| --- | --- | --- |
| `install.sh` | Installe tout le serveur en une commande | Une fois à la main, puis à chaque « Synchroniser » |
| `AGENTS.md` | Les règles communes à tous les agents qui modifient le dépôt | Lu avant chaque modification |
| `CLAUDE.md` | Les mêmes, plus celles propres à Claude | Lu par Claude au début de son travail |
| `README.md` | Présente le projet et les commandes utiles | Lu par des humains |
| `.gitignore` | Les fichiers que Git ne doit jamais ajouter, dont les secrets | À chaque `git add` |
| `.yamllint` | Les règles d'écriture des fichiers YAML | À chaque PR |

## ansible/ : ce que le serveur doit être

Lu à chaque « Synchroniser ». `installer.yml` donne l'ordre, chaque étape est un fichier.

| Fichier | Ce qu'il fait | Quand |
| --- | --- | --- |
| `ansible/installer.yml` | La liste des étapes, dans l'ordre | En premier, lancé par `install.sh` |
| `ansible/reglages.yml` | Les réglages que tu peux changer | Avant la première étape |
| `ansible/redemarrages.yml` | Les redémarrages | Seulement si un réglage a changé |
| `ansible/modules.yml` | Les modules à télécharger pour Ansible | Avant Ansible, par `install.sh` |
| `ansible/serveur/systeme.yml` | Mises à jour, outils, heure, journaux | Étape 1 |
| `ansible/serveur/ssh-et-pare-feu.yml` | Qui a le droit d'entrer sur le serveur | Étape 2 |
| `ansible/serveur/pc-toujours-allume.yml` | Pas de veille, même écran fermé | Étape 3 |
| `ansible/conteneurs/installer-docker.yml` | Installe Docker et crée les réseaux | Étape 4 |
| `ansible/conteneurs/secrets-paperclip.yml` | Tire au sort les mots de passe de Paperclip | Étape 5, une seule fois |
| `ansible/conteneurs/cles-atelier.yml` | Fabrique les clés entre Paperclip et l'atelier, et prépare la place des clés GitHub | Étape 6 |
| `ansible/conteneurs/copier-les-fichiers.yml` | Met le dépôt et les secrets à leur place | Étape 7 |
| `ansible/serveur/sauvegarde.yml` | Programme la copie de chaque nuit | Étape 8 |
| `ansible/serveur/carte-tailscale.yml` | Programme la liste des appareils du tableau de bord | Étape 9 |
| `ansible/hermes/configurer.yml` | Donne à Hermes sa configuration et ses compétences | Étape 10 |
| `ansible/conteneurs/lancer.yml` | Lance les conteneurs qui ont changé | Étape 11 |
| `ansible/hermes/extensions.yml` | Ajoute à Hermes ce qui s'installe une fois lancé | Étape 12 |
| `ansible/acces/adresses-web.yml` | Donne une adresse HTTPS privée à chaque appli | Étape 13 |
| `ansible/acces/bouton-synchroniser.yml` | Relie le bouton au serveur | Étape 14 |
| `ansible/serveur/claude.yml` | Installe Claude, son compte et ses droits | Étape 15 |

## scripts/ : les petits programmes

| Fichier | Ce qu'il fait | Quand |
| --- | --- | --- |
| `scripts/infra-sync.sh` | Compare le serveur à `main` et installe les nouveautés | À chaque clic sur « Synchroniser » |
| `scripts/sauvegarder.sh` | Copie les données et les secrets | Chaque nuit à 3 h, et avant chaque tâche de Claude |
| `scripts/carte-tailscale.py` | Écrit la liste de tes appareils | Chaque minute |
| `scripts/connecter-claude.sh` | Relie ton abonnement Claude à Hermes | À la main, quand la connexion expire |
| `scripts/claude-serveur.sh` | Connecte, coupe ou remet Claude | À la main |
| `scripts/paperclip.sh` | Connecte Claude à l'atelier, crée les agents, règle l'envoi des notes et des PR | À la main, une fois |
| `scripts/desinstaller.sh` | Arrête tous les conteneurs, garde les données | À la main |

## stack/ : les services de base

| Fichier | Ce qu'il fait | Quand |
| --- | --- | --- |
| `stack/dashboard/compose.yaml` | Décrit le tableau de bord, le bouton, les journaux et le filtre Docker | À chaque « Synchroniser » |
| `stack/dashboard/filtre-docker/Dockerfile` | La recette de l'image du filtre Docker | Quand elle a changé |
| `stack/dashboard/filtre-docker/demandes-permises.cfg` | La liste de ce qu'on peut demander à Docker, sans les mots de passe | En permanence |
| `stack/dashboard/homepage/` | L'apparence et le contenu du tableau de bord | À l'ouverture de la page |
| `stack/dashboard/bouton/Dockerfile` | La recette de l'image du bouton | Quand elle a changé |
| `stack/dashboard/bouton/serveur.py` | Écrit le fichier qui déclenche l'installation | En permanence |
| `stack/dashboard/bouton/site/` | Le bouton que tu vois | À l'ouverture de la page |
| `stack/hermes/Dockerfile` | La recette de l'image d'Hermes : il y ajoute Claude Code | Quand elle a changé |
| `stack/hermes/compose.yaml` | Décrit le conteneur d'Hermes et ses limites | À chaque « Synchroniser » |
| `stack/hermes/config.yaml` | Les réglages d'Hermes | Au démarrage d'Hermes |
| `stack/hermes/SOUL.md` | Les consignes d'Hermes | À chaque conversation |
| `stack/hermes/skills/dev/SKILL.md` | Sa méthode pour développer | Quand il réalise une tâche |
| `stack/hermes/skills/gardien/SKILL.md` | Sa méthode de veille, en lecture seule | Chaque matin à 8 h |
| `stack/claude/taches.py` | Garde la file des tâches de Claude et les lance une par une | En permanence |
| `stack/claude/CLAUDE.md` | Les consignes de Claude sur le serveur | Au début de chaque tâche |
| `stack/claude/managed-settings.json` | Ses limites : ce qu'il ne doit jamais faire | À chaque action de Claude |
| `stack/claude/skills/` | Ses cinq fiches de méthode | Quand le sujet correspond |
| `stack/paperclip/compose.yaml` | Décrit Paperclip, l'atelier, la passerelle, l'envoi des notes, l'ouverture des PR et la base | À chaque « Synchroniser » |
| `stack/paperclip/atelier/Dockerfile` | La recette de l'image de l'atelier | Quand elle a changé |
| `stack/paperclip/atelier/sshd_config` | La porte de l'atelier : une seule clé l'ouvre | Au démarrage de l'atelier |
| `stack/paperclip/atelier/passerelle.mjs` | La seule sortie des agents vers Internet, avec la liste des sites | En permanence |
| `stack/paperclip/atelier/envoyer-notes.sh` | Envoie les notes vers ton dépôt privé | Chaque minute |
| `stack/paperclip/atelier/ouvrir-pr.mjs` | Ouvre une PR avec le code validé | Chaque minute |
| `stack/paperclip/atelier/Accueil.md` | La première page de ton coffre Obsidian | Copiée une fois dans ton dépôt de notes |
| `stack/paperclip/atelier/Tableau.base` | Le tableau des boucles, dans cette page | Copié une fois dans ton dépôt de notes |
| `stack/paperclip/outils/ssh_config` | Le chemin de Paperclip vers l'atelier | À chaque lancement de Recherche ou d'Arbitre |
| `stack/paperclip/outils/commun.mjs` | Ce que les deux scripts suivants partagent : parler à Paperclip, limiter les droits | Jamais seul |
| `stack/paperclip/outils/gauntlet.mjs` | Crée les agents de la gauntlet loop, puis joue l'Arbitre | Une fois à la main, puis à chaque étape d'une boucle |
| `stack/paperclip/outils/roles/` | Les consignes de l'éclaireur, de l'artisan et des trois juges | Données à l'agent avec chaque tâche |
| `stack/paperclip/outils/mes-applis.md` | Ce que tu n'as pas à répéter dans tes demandes : tes applis et tes règles | Au début de chaque boucle |
| `stack/paperclip/outils/recherche.mjs` | Crée le faux agent « Recherche », puis répond à sa place | Une fois à la main, puis à chaque tâche confiée |

## apps/ : tes applis

Un dossier par appli. En ajouter un suffit pour l'installer.

| Fichier | Ce qu'il fait | Quand |
| --- | --- | --- |
| `apps/modele.yaml` | Le modèle à copier pour créer une appli | Jamais lancé |
| `apps/taches/compose.yaml` | Décrit le conteneur de la todo list | À chaque « Synchroniser » |
| `apps/taches/nginx.conf` | Règle son petit serveur web | Au démarrage du conteneur |
| `apps/taches/site/` | La todo list que tu vois | À l'ouverture de l'appli |
| `apps/toeic/compose.yaml` | Décrit le conteneur de l'appli TOEIC | À chaque « Synchroniser » |
| `apps/toeic/nginx.conf` | Règle son petit serveur web, et la seule adresse où ta progression peut être écrite | Au démarrage du conteneur |
| `apps/toeic/source/` | Le code de l'appli et ses questions (détail dans son README) | À la main, pour fabriquer `site/` |
| `apps/toeic/site/` | L'appli fabriquée, que tu vois | À l'ouverture de l'appli |
| `apps/doc/compose.yaml` | Décrit le conteneur de cette doc | À chaque « Synchroniser » |
| `apps/doc/nginx.conf` | Règle son petit serveur web | Au démarrage du conteneur |
| `apps/doc/site/index.html` | Cette page, fabriquée à partir de `docs/manuel/` | À l'ouverture de la doc |

## .github/ : les contrôles sur GitHub

| Fichier | Ce qu'il fait | Quand |
| --- | --- | --- |
| `.github/workflows/check.yml` | Vérifie chaque PR, sans aucun secret | À chaque PR |
| `.github/verifier-hermes.py` | Dit si Hermes peut fusionner, ou si la PR t'attend | À chaque PR d'Hermes |
| `.github/pull_request_template.md` | Le modèle de texte d'une PR | À l'ouverture d'une PR |

## tailscale/ et docs/

| Fichier | Ce qu'il fait | Quand |
| --- | --- | --- |
| `tailscale/policy.hujson` | Les règles d'accès du réseau privé | Jamais lancé : à coller à la main chez Tailscale |
| `docs/adr/` | Les décisions d'architecture et leurs raisons | Lu avant un changement important |
| `docs/serveur-maison.md` | Le guide pour transformer un PC en serveur | Avant `install.sh` |
| `docs/lexique.md` | Dix mots techniques du dépôt, expliqués | Quand un mot te bloque |
| `docs/manuel/` | Les textes de cette doc | Lus par `construire.py` |
| `docs/manuel/construire.py` | Fabrique cette page | À la main, après un changement |
