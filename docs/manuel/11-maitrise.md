# Devenir maître du code

Lire ne suffit pas : on maîtrise un code quand on sait prédire ce qu'il va faire. Ce chapitre réunit les pièges trouvés dans le dépôt, puis des exercices.

## Suivre une exécution complète

Voici ce qui se passe quand tu fusionnes une PR qui ajoute `apps/notes/compose.yaml` :

1. Tu cliques sur « Synchroniser ». Le bouton écrit un fichier, `infra-sync.path` le voit et lance `infra-sync.service`, donc `infra-sync.sh`.
2. `git fetch` trouve un nouveau SHA, puis `git merge --ff-only` met `~/infra` à jour.
3. `install.sh --apply` vérifie le système, puis lance `ansible-playbook`.
4. Les fichiers de `serveur/` et `conteneurs/installer-docker.yml` répondent presque partout `ok` : rien à changer.
5. `conteneurs/copier-les-fichiers.yml` copie le dossier `notes`, puis `conteneurs/lancer.yml` lance son conteneur.
6. Homepage lit les labels du nouveau conteneur, et la carte apparaît.
7. `acces/bouton-synchroniser.yml` vérifie le bouton, puis `infra-sync.sh` note la réussite. Fin.

## Lire le journal d'Ansible

| Mot | Sens |
| --- | --- |
| ok | Déjà conforme, rien n'a été fait |
| changed | Ansible a modifié quelque chose |
| skipping | La condition `when` est fausse |
| failed | Erreur, l'exécution s'arrête |
| ignored | Erreur, mais on continue |

La dernière ligne, `PLAY RECAP`, donne les totaux. Un `changed` qui revient à **chaque** passage signale une tâche mal écrite.

## Les sept pièges du dépôt

| Piège | Conséquence | Que faire |
| --- | --- | --- |
| `--reconfigure` puis Entrée | Efface les jetons déjà donnés | `sudo ./install.sh` sans option pour ajouter un jeton |
| Réponse autre que `oui` au port SSH | Le port 22 se rouvre sur le Wi-Fi | Taper exactement `oui` |
| Docker contourne ufw | Un port sans `127.0.0.1` est visible sur le Wi-Fi | Vérifier `ports:` dans chaque PR |
| `config.yaml` ou `SOUL.md` modifié | Hermes redémarre et interrompt la carte en cours, qui est reprise ensuite | Synchroniser quand aucune carte ne tourne |
| `latest` et cache Docker | Claude Code ne se met pas à jour seul | Fixer une version dans le `Dockerfile` |
| `accord-ethan` ne juge pas le programme d'une appli | Une image malveillante passe si ses réglages sont sages | Relire avec les 5 questions ci-dessous |
| `main` non protégée | Un check rouge n'empêche rien | L'activer avant de donner un jeton à Hermes (`README.md`) |

## Relire une PR d'Hermes en 5 questions

1. Y a-t-il un `ports:` ? Si oui, commence-t-il par `127.0.0.1:` ?
2. Y a-t-il un volume dangereux : `/var/run/docker.sock`, `/`, `/etc` ou `/srv/data/hermes` ?
3. Voit-on `privileged: true`, `network_mode: host` ou un `cap_add` ?
4. L'image vient-elle d'une source connue, avec une version précise ?
5. Un autre dossier que `apps/<nom>/` est-il modifié ?

Un seul « oui » inquiétant suffit pour refuser. Un conteneur avec le socket Docker, c'est root sur ton serveur.

## Exercices

**Niveau 1 : lire**

1. Quelles étapes de `install.sh` sont sautées avec `--apply` ?
2. Où est écrit `server_type`, et pourquoi pas dans `ansible/reglages.yml` ?
3. Où est rangée la connexion Claude, vue du serveur et vue du conteneur ?

**Niveau 2 : prédire**

4. Tu ajoutes un commentaire dans `stack/hermes/SOUL.md`. Le conteneur Hermes est-il recréé ?
5. Tu supprimes `apps/taches/` dans une PR. Quelles tâches agissent, et dans quel ordre ?
6. Tu passes `swap_en_mo` à 4096. Que se passe-t-il ?

**Niveau 3 : agir**

7. Écris `apps/demo/compose.yaml` à partir de `apps/modele.yaml`, avec 32 Mo de RAM et un autre nom sur le tableau de bord.
8. Une PR annonce `[NOUVEL ADR-0006]` sans ajouter de fichier dans `docs/adr/`. Que fait `check.yml` ?
9. Dans `infra-sync.sh`, que se passerait-il si on écrivait le fichier `ETAT` **avant** de lancer `install.sh` ?

Pour t'entraîner sans rien casser, ces commandes ne modifient rien :

```bash
cd ~/infra
git log --oneline -10                     # les 10 derniers changements
git log --stat --no-merges -3             # les fichiers touchés par les 3 derniers commits
bash -n install.sh                        # vérifie la syntaxe sans exécuter
sudo docker compose --env-file /opt/infra/common.env \
  -f /opt/infra/apps/doc/compose.yaml config   # le fichier après remplacement des ${...}
systemctl cat infra-sync.service          # le service écrit par Ansible
```

## Réponses

1. Les étapes 3, 4, 6 et 7. Restent la 1, la 2 et la 5.
2. Dans `/etc/infra/local-vars.yml`. `install.sh` le détecte sur la machine : c'est propre à ton serveur, pas au dépôt.
3. `/srv/data/hermes/claude` sur le serveur, `/opt/data/claude` dans le conteneur. C'est le même dossier, grâce au volume.
4. Non. Le fichier est copié dans `/srv/data/hermes/`, mais ni l'image ni le `compose.yaml` ne changent.
5. Dans `conteneurs/copier-les-fichiers.yml` : « Lister les services et les applis installés », « Arrêter ce qui a été supprimé du dépôt », puis la copie avec `delete: true` efface le dossier.
6. Rien : `creates: /swapfile` fait sauter la tâche, car le fichier existe déjà.
7. Copier le fichier dans `apps/demo/compose.yaml`, puis changer le nom du service, `container_name`, `mem_limit: 32m` et `homepage.name`.
8. L'étape « Statut ADR » échoue : elle cherche un fichier `docs/adr/0006-…` parmi ceux que la PR modifie.
9. Un déploiement raté serait noté comme réussi, donc jamais réessayé. C'était le défaut corrigé par la PR 10.
