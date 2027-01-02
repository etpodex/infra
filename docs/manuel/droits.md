# Qui peut faire quoi

Un **droit**, c'est une porte qu'un programme peut ouvrir. La règle du serveur : chacun n'a que les portes dont il a besoin. C'est le **moindre privilège**.

## En un tableau

*Root* est le compte qui peut tout faire sur le serveur. Commander Docker revient presque au même.

| Qui | Être root | Commander Docker | Aller sur Internet | Modifier le dépôt GitHub |
| --- | --- | --- | --- | --- |
| **Toi** | ✓ Oui, avec `sudo` | ✓ Oui, avec `sudo` | ✓ Oui | ✓ Oui, fusion comprise |
| **Claude** (serveur) | ✓ Oui, avec `sudo` | ✓ Oui, avec `sudo` | ✓ Oui | ◐ Propose, ne fusionne pas |
| **Hermes** | ✕ Non | ✕ Non | ✓ Oui | ◐ Propose ; fusionne applis et doc après ton oui |
| **Paperclip** | ✕ Non | ✕ Non | ✓ Oui | ✕ Non |
| **Atelier** (ses agents) | ✕ Non | ✕ Non | ◐ 12 sites, par la passerelle | ✕ Non |
| **Notes** (`paperclip-notes`) | ✕ Non | ✕ Non | ✓ Oui | ✕ Non, seulement ton dépôt de notes |
| **PR** (`paperclip-pr`) | ✕ Non | ✕ Non | ✓ Oui | ◐ Propose ; il a ta clé, mais son programme ne fusionne pas |
| **Base de Paperclip** | ✕ Non | ✕ Non | ✕ Non | ✕ Non |
| **Bouton Synchroniser** | ✕ Non | ✕ Non | ✓ Oui, sans s'en servir | ✕ Non |
| **Filtre Docker** | ◐ Privilégié dans sa boîte | ◐ Lecture seule | ✕ Non | ✕ Non |
| **Tableau de bord, journaux** | ✕ Non | ◐ Liste, journaux et consommation, par le filtre | ✓ Oui | ✕ Non |
| **Tâches, Doc, TOEIC** | ✕ Non | ✕ Non | ✓ Oui, sans s'en servir | ✕ Non |
| **Contrôles GitHub** | ✕ Non | ✕ Non | ✓ Oui, chez GitHub | ✕ Lecture seule |

Hermes et Claude ne touchent à GitHub que si tu leur as donné une clé : voir [les clés](#cles).

## Mur ou consigne ?

Toutes les limites ne se valent pas. Un **mur** tient même si l'agent est piégé par un texte malveillant. Une **consigne** marche tant qu'il obéit.

| Limite | Nature | Pourquoi |
| --- | --- | --- |
| Hermes ne commande pas Docker | ✓ Mur | Docker n'est pas dans sa boîte |
| L'atelier ne voit ni les secrets de Paperclip, ni sa base, ni la clé de tes notes | ✓ Mur | Autre conteneur, réseau fermé |
| L'atelier n'atteint que 12 sites | ✓ Mur | La [passerelle](#code:stack/paperclip/atelier/passerelle.mjs) est sa seule sortie. Mais GitHub en fait partie : un agent piégé pourrait y envoyer ce qu'il lit |
| Un agent de la boucle ne pousse ni ne fusionne rien sur GitHub | ✓ Mur | La clé est dans un autre conteneur, qui n'ouvre que des PR |
| Une PR de la boucle a l'accord des juges | ◐ Consigne | Un agent piégé pourrait déposer un travail non validé. Lis avant de fusionner |
| Un juge ne modifie pas le travail | ◐ Contrôlé par l'Arbitre | Il a un terminal. Si un fichier change, les avis sont annulés |
| Le tableau de bord et les journaux ne lisent ni les variables, ni les fichiers des conteneurs, donc pas leurs mots de passe | ✓ Mur | Le [filtre](#code:stack/dashboard/filtre-docker/demandes-permises.cfg) refuse ces demandes |
| Le bouton ne sait que « sonner » | ✓ Mur | Un seul dossier où écrire, sans secret |
| Hermes ne fusionne pas ce qui touche au système | ✓ Mur, si `main` est protégée | GitHub bloque la fusion quand `accord-ethan` est rouge. À activer une fois (`README.md`) |
| Hermes attend ton oui pour une appli | ◐ Consigne | Rien ne vérifie que tu as dit oui |
| Claude ne fusionne pas ses PR | ◐ Consigne contrôlée | Une IA juge chaque action, GitHub ne l'interdit pas |
| Claude ne touche ni aux sauvegardes ni au pare-feu | ◐ Consigne contrôlée | Une IA juge chaque action, mais il a `sudo` |
| Les droits d'un agent dans Paperclip | ◐ Contrôlés par Paperclip | Ils valent pour ses demandes à Paperclip. Le mur, c'est l'atelier |

## Chacun en détail

### Toi

- **Peut** : tout. Ton compte est le seul autorisé en SSH.
- **Tes clés** : ta clé SSH, ton compte Tailscale, ton compte GitHub.
- **Tes appareils comptent aussi** : ton téléphone déverrouillé suffit pour cliquer sur « Synchroniser » ou confier une tâche à Claude.

### Claude, sur le serveur

- **Peut** : installer, réparer, lire les journaux, ouvrir une PR. Il a `sudo`, pour pouvoir dépanner.
- **Ne doit pas** : fusionner, ouvrir le serveur à Internet, toucher aux sauvegardes ou à ses propres limites.
- **Quand** : seulement quand tu coches une ligne dans Tâches. Une sauvegarde passe avant.
- **Le couper tout de suite** : `sudo ./scripts/claude-serveur.sh couper`
- **Lui retirer `sudo`** : `claude_administrateur: false` dans [reglages.yml](#code:ansible/reglages.yml).
- **Où c'est écrit** : [claude.yml](#code:ansible/serveur/claude.yml) et [managed-settings.json](#code:stack/claude/managed-settings.json).

### Hermes

- **Peut** : lire le web, écrire dans `/srv/data/hermes`, proposer une PR.
- **Ne peut pas** : voir les autres conteneurs, les fichiers du serveur, ni installer quoi que ce soit lui-même.
- **Où c'est écrit** : [compose.yaml](#code:stack/hermes/compose.yaml) et [verifier-hermes.py](#code:.github/verifier-hermes.py).

### Paperclip et ses agents

- **Paperclip** garde les comptes, les tâches et les droits. Il a une clé pour entrer dans l'atelier.
- **Un agent** travaille dans l'**atelier**. Il reçoit une clé pour la tâche en cours, et ne peut joindre que Paperclip et la passerelle.
- **Recherche**, le premier agent, peut répondre à sa tâche et te la rendre. Il peut aussi lire les autres tâches et créer un skill.
- **Arbitre** est le seul qui peut confier une tâche à un autre agent. Ce n'est pas une IA.
- **Éclaireur, Artisan et les juges** lisent et écrivent dans l'atelier, et peuvent y lire la connexion Claude.
- **Ils ne peuvent pas** : embaucher, distribuer du travail, modifier les autres tâches ou les autres agents.
- **Où c'est écrit** : [compose.yaml](#code:stack/paperclip/compose.yaml) et [commun.mjs](#code:stack/paperclip/outils/commun.mjs).

### Le bouton « Synchroniser »

- **Peut** : écrire un fichier dans `/srv/data/bouton`. C'est tout.
- **Ensuite** : le serveur voit ce fichier et lance lui-même l'installation, en root. Le bouton ne choisit pas ce qui est installé : c'est toujours `main`.

## Qui voit quels dossiers

| Dossier du serveur | Ce qu'il contient | Qui y a accès |
| --- | --- | --- |
| `/etc/infra` | Tes réponses à `install.sh` et tous les secrets | root seulement |
| `/opt/infra` | La copie du dépôt qui tourne | root seulement |
| `/var/backups/infra` | Les sauvegardes, secrets compris | root seulement |
| `/srv/data/hermes` | Mémoire, réglages et connexion Claude d'Hermes | Hermes |
| `/srv/data/paperclip` | Consignes, skills et fichiers de Paperclip | Paperclip |
| `/srv/data/paperclip-atelier` | Les projets et la connexion Claude des agents | L'atelier |
| `/srv/data/paperclip-notes` | Les notes des agents | L'atelier, et `paperclip-notes` en lecture |
| `/srv/data/paperclip-pr` | Le code validé, en attente de PR | L'atelier, et `paperclip-pr` en lecture |
| `/srv/data/paperclip-base` | La base de données | La base de Paperclip |
| `/srv/data/toeic` | Ta progression au TOEIC | L'appli TOEIC |
| `/srv/data/bouton` | Le fichier « clic » | Le bouton |
| `/home/claude` | Ses tâches, son travail, sa connexion | Claude |
| Ton dossier `infra` | Le dépôt, d'où part l'installation | Toi |

Root voit tout, donc toi et Claude aussi avec `sudo`.
