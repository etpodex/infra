# ADR 0007 : Paperclip gère les agents, dans son propre conteneur

- **Statut** : Proposé pour le dépôt trouvé par `mes-applis.md`. Le reste est approuvé (29 décembre 2026 ; gauntlet loop, Obsidian et PR de la boucle le 2 janvier 2027)
- **Date** : 2026-12-28
- **Fichiers concernés** : `stack/paperclip/`, `ansible/conteneurs/secrets-paperclip.yml`, `ansible/conteneurs/cles-atelier.yml`, `ansible/conteneurs/copier-les-fichiers.yml`, `ansible/acces/adresses-web.yml`, `ansible/reglages.yml`, `ansible/serveur/sauvegarde.yml`, `scripts/sauvegarder.sh`, `scripts/paperclip.sh`, `.github/workflows/check.yml`

## Contexte

ethan veut plusieurs agents, de n'importe quelle IA, avec pour chacun des tâches, des consignes et des
droits, sans tout coder lui-même. Il veut aussi décider de chaque réglage, et avancer lentement.

## Options envisagées

1. **Tout ajouter à Hermes et à Tâches** : du code à écrire et à entretenir, et une seule IA.
2. **Paperclip** : projet libre (licence MIT) qui fait déjà tout cela, avec beaucoup d'IA différentes.
3. **Attendre le futur serveur** : rien à apprendre d'ici là.

## Décision

Option 2, réglée par ethan le 28 décembre, un choix à la fois :

| Sujet | Choix |
| --- | --- |
| Machine | Le serveur actuel, puis déménagement sur le futur |
| Base de données | PostgreSQL à part, joignable seulement par Paperclip, coupée d'Internet |
| Accès | Tailscale, sur sa propre adresse (port 8445), et un compte |
| Sauvegarde | Avec celle de chaque nuit |
| IA | Aucune au départ : un faux agent, pour apprendre |
| Premier agent | « Recherche » |
| Droits | Le minimum : faire sa tâche et répondre |
| Skills | Aucun |
| Rythme | Sur l'ordre d'ethan, qui valide chaque résultat |
| Hermes et Tâches | Rien ne change |
| Isolation (29 décembre) | Les agents travaillent dans un conteneur à part, l'« atelier » |

Les protections qui vont avec : pas de root, aucun droit Linux en plus, ni socket Docker, ni dossier du
serveur, mémoire limitée, image figée par son empreinte, statistiques coupées. Les secrets sont tirés au
sort sur le serveur, comme le veut l'ADR 0002, mais par Ansible et non par `install.sh` : le bouton
« Synchroniser » ne pose pas de questions. Une fois le compte d'ethan créé, une petite PR passe
`PAPERCLIP_AUTH_DISABLE_SIGN_UP` à `"true"` : plus personne ne peut s'inscrire.

### Mise à jour du 2 janvier 2027 : la gauntlet loop

ethan veut qu'un agent reprenne son travail tant que des juges très exigeants ne l'ont pas validé. C'est
pour du code, sur le serveur, avec des agents dans Paperclip et la documentation dans Obsidian.

| Sujet | Choix |
| --- | --- |
| Les agents | Un éclaireur, un artisan et trois juges, sur l'abonnement Claude |
| Qui décide | L'Arbitre, un programme et non une IA : il exige l'accord des trois juges sur la même version. La relecture intégrée à Paperclip se contente d'un accord par étape |
| Limite | 4 tours par défaut, puis ethan reprend la main. Il valide aussi chaque réussite |
| Internet | L'atelier reste coupé. Une passerelle, `paperclip-passerelle`, ouvre 12 sites : Claude, GitHub, npm et PyPI |
| Obsidian | Un dépôt GitHub privé. Un conteneur à part, `paperclip-notes`, y copie les notes : lui seul a la clé |
| Publier | Un conteneur à part, `paperclip-pr`, ouvre une PR avec le travail validé. Lui seul a la clé, limitée au dépôt `infra`, sans le droit `workflow`. ethan seul fusionne |

Écarté : la boucle dans Claude du serveur, qui a `sudo` (ADR 0006), et un accès libre à Internet.

## Conséquences

- **Positives** : un seul endroit pour suivre les agents, et l'IA se choisit plus tard, agent par agent.
- **Négatives** : environ 11 Go sur le disque, 700 Mo de mémoire au repos, et un deuxième tableau de
  tâches à côté de Tâches.
- **Une vraie IA travaille dans l'atelier.** Elle y est lancée sans demander de permission : le mur, c'est
  l'atelier. La connexion Claude s'y trouve (`/srv/data/paperclip-atelier/.claude`), donc chaque agent peut
  la lire, et il pourrait l'envoyer vers un des sites ouverts, GitHub par exemple. En cas de doute, la couper chez Claude.
- **Tous les programmes de l'atelier ont le même compte Linux**, Arbitre compris. Un agent piégé pourrait donc
  lui voler sa clé, valable le temps d'un lancement, et confier des tâches. Accepté : tout reste dans l'atelier.
- **La boucle consomme l'abonnement partagé** avec Hermes et Claude du serveur : au moins cinq agents au
  premier tour, quatre à chaque tour suivant.
- **Les juges n'ont pas les outils pour modifier un fichier**, mais gardent le terminal pour lancer les tests. Un avis
  ne compte que si le travail n'a pas changé depuis : l'Arbitre compare une empreinte.
- **Le code validé reste dans l'atelier** (`/srv/data/paperclip-atelier/projets`), sauf si la tâche nomme le dépôt,
  ou une appli de `stack/paperclip/outils/mes-applis.md`. Nommer l'appli suffit donc pour qu'une PR publique s'ouvre après
  l'accord des juges. Le dépôt retenu est écrit dans le premier commentaire de la tâche.
- **Une PR de la boucle n'est qu'une proposition.** L'accord des juges n'est pas un mur : un agent piégé pourrait
  déposer un travail non validé. Les murs sont la clé hors de sa portée, les contrôles de `check.yml` et la lecture d'ethan :
  `accord-ethan` est toujours rouge sur une branche `paperclip/`, donc Hermes ne peut pas la fusionner.
- **La clé des PR est celle du compte d'ethan**, qui peut passer outre la protection de `main` par une PR. Le programme ne
  fusionne jamais, mais qui volerait cette clé le pourrait. Le compte robot prévu pour Hermes (ADR 0004) ferait mieux, une fois créé.
- **Une PR est publique dès son ouverture**, avant toute lecture. Un filtre refuse ce qui ressemble à une clé.
- **Les agents sont isolés.** Par défaut, Paperclip lance ses agents chez lui, où ils peuvent lire le mot
  de passe de la base et la clé des secrets, donc contourner leurs droits. Ici, il les lance par SSH dans
  l'atelier (`paperclip-atelier`) : aucun secret de Paperclip, ni base, ni accès au serveur,
  et un seul dossier où écrire. L'agent n'y reçoit que sa propre clé, valable pour sa tâche.
- **Ce que l'isolation ne fait pas** : un agent créé à la main avec le lieu « Local » retourne chez
  Paperclip. Tous les agents partagent le même atelier. La fonction « Environments » de Paperclip, qui
  fait de l'atelier le lieu par défaut, est encore expérimentale.
- **Pas encore essayé** : une vraie IA dans Paperclip. Toute la boucle a été essayée avec le vrai programme
  Claude Code et de fausses réponses.
- **La « confiance basse » (*Low-trust*) ne marche pas ici** : elle exige un bac à sable en ligne, pas un atelier SSH. Les droits
  de Recherche sont donc fermés un par un. Il peut encore créer un skill et lire les autres tâches.
- **Base de Paperclip en panne** : la sauvegarde copie quand même tout le reste, garde son dernier bon
  export et l'écrit dans le journal. Les tâches de Claude démarrent donc aussi (nuance à l'ADR 0006) :
  sinon, il ne pourrait pas la réparer.
- **À surveiller** : Paperclip a eu une faille grave en 2026 (CVE-2026-41679). Suivre ses versions, et ne
  jamais l'ouvrir hors de Tailscale.

## Revenir à une sauvegarde

Remplace `<date>` par un dossier de `/var/backups/infra`. Ce qui a été fait depuis est perdu.

```bash
copie=/var/backups/infra/<date>
sudo docker stop paperclip
# 1. Les fichiers : consignes, skills, clé des secrets
sudo rsync -a --delete --exclude=node_modules --exclude=.cache "$copie/srv/data/paperclip/" \
  /srv/data/paperclip/
# 2. La base : on efface l'actuelle, on en crée une vide, on y remet la copie
sudo docker exec paperclip-base dropdb -U paperclip --force paperclip
sudo docker exec paperclip-base createdb -U paperclip paperclip
sudo cat "$copie/srv/data/paperclip-base.dump" \
  | sudo docker exec -i paperclip-base pg_restore -U paperclip -d paperclip --exit-on-error
sudo docker start paperclip
```

Sur une machine neuve, remets d'abord `/etc/infra/secrets/stack/paperclip.env` et le dossier
`/etc/infra/secrets/paperclip`, avant la première installation : la base est créée avec le mot de passe
du premier, et Paperclip a gardé une copie de la clé du second.
