# ADR 0007 : Paperclip gère les agents, dans son propre conteneur

- **Statut** : Proposé pour un point (29 décembre 2026 : le faux agent « Recherche » est retiré). Le reste est approuvé
- **Date** : 2026-12-28, modifiée le 2026-12-29
- **Fichiers concernés** : `stack/paperclip/`, `ansible/conteneurs/secrets-paperclip.yml`, `ansible/conteneurs/cles-atelier.yml`, `ansible/conteneurs/copier-les-fichiers.yml`, `ansible/acces/adresses-web.yml`, `ansible/reglages.yml`, `ansible/serveur/sauvegarde.yml`, `scripts/sauvegarder.sh`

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
| IA | Aucune au départ |
| Premier agent | Aucun. Un faux agent, « Recherche », a servi à essayer, puis a été retiré : trop de code pour peu d'usage |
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

## Conséquences

- **Positives** : un seul endroit pour suivre les agents, et l'IA se choisit plus tard, agent par agent.
- **Négatives** : environ 11 Go sur le disque, 700 Mo de mémoire au repos, et un deuxième tableau de
  tâches à côté de Tâches.
- **Les agents sont isolés.** Par défaut, Paperclip lance ses agents chez lui, où ils peuvent lire le mot
  de passe de la base et la clé des secrets, donc contourner leurs droits. Ici, il les lance par SSH dans
  l'atelier (`paperclip-atelier`) : aucun secret de Paperclip, ni base, ni Internet, ni accès au serveur,
  et un seul dossier où écrire. L'agent n'y reçoit que sa propre clé, valable pour sa tâche.
- **Ce que l'isolation ne fait pas** : un agent créé à la main avec le lieu « Local » retourne chez
  Paperclip. Tous les agents partagent le même atelier. La fonction « Environments » de Paperclip, qui
  fait de l'atelier le lieu par défaut, est encore expérimentale.
- **Une vraie IA** devra joindre son fournisseur : il faudra ouvrir une sortie à l'atelier, et essayer.
  Le trajet a été essayé avec le faux agent, pas avec une vraie IA.
- **L'atelier se règle à la main**, une fois, avec `stack/paperclip/outils/regler-atelier.mjs`. Un agent créé avant travaillerait
  chez Paperclip, à côté des secrets.
- **La « confiance basse » (*Low-trust*) ne marche pas ici** : elle exige un bac à sable en ligne, pas un atelier SSH. ethan ferme
  donc les droits d'un agent à sa création (`docs/manuel/paperclip.md`). L'interface n'en propose que trois : embaucher,
  créer des skills, distribuer du travail. Il peut encore lire et modifier les tâches des autres agents : à régler par
  du code avant d'en avoir un deuxième.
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
