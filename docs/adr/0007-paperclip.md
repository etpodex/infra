# ADR 0007 : Paperclip gère les agents, dans son propre conteneur

- **Statut** : Proposé
- **Date** : 2026-12-28
- **Fichiers concernés** : `stack/paperclip/`, `ansible/conteneurs/secrets-paperclip.yml`, `ansible/conteneurs/copier-les-fichiers.yml`, `ansible/acces/adresses-web.yml`, `ansible/reglages.yml`, `ansible/serveur/sauvegarde.yml`, `scripts/sauvegarder.sh`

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

Les protections qui vont avec : pas de root, aucun droit Linux en plus, ni socket Docker, ni dossier du
serveur, mémoire limitée, image figée par son empreinte, statistiques coupées. Les secrets sont tirés au
sort sur le serveur, comme le veut l'ADR 0002, mais par Ansible et non par `install.sh` : le bouton
« Synchroniser » ne pose pas de questions. Une fois le compte d'ethan créé, une petite PR passe
`PAPERCLIP_AUTH_DISABLE_SIGN_UP` à `"true"` : plus personne ne peut s'inscrire.

## Conséquences

- **Positives** : un seul endroit pour suivre les agents, et l'IA se choisit plus tard, agent par agent.
- **Négatives** : environ 11 Go sur le disque, 700 Mo de mémoire au repos, et un deuxième tableau de
  tâches à côté de Tâches.
- **Les droits de Paperclip sont une consigne filtrée, pas un mur.** Ses agents tournent dans son
  conteneur, sous le même compte que lui : un agent qui lance des commandes peut y lire le mot de passe
  de la base et la clé des secrets, donc contourner ses droits. Le vrai mur est le conteneur.
  Sans importance pour le faux agent, dont le code est dans ce dépôt. **À régler avant d'y brancher une vraie IA.**
- **La « confiance basse » (*Low-trust*) ne marche pas ici** : elle exige un bac à sable distant. Les droits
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

Sur une machine neuve, remets d'abord `/etc/infra/secrets/stack/paperclip.env`, avant la première
installation : la base est créée avec le mot de passe qu'il contient.
