# Claude sur le serveur

Le trajet d'une tâche, du téléphone au résultat :

```text
tu coches → appli Tâches → Tailscale → taches.py → sauvegarde → claude → résultat dans l'appli
            (navigateur)               (file)                   (sudo)
```

**Exemple suivi de bout en bout** : tu ajoutes « Installer un serveur de fichiers » pour Claude. La ligne est écrite dans `/home/claude/taches.json`, à l'état `triage`. Tu coches : elle passe à `ready`. Dix secondes plus tard, le temps d'annuler, `taches.py` sauvegarde les données puis lance `claude` avec ton texte. Claude travaille, chaque action est jugée avant d'être exécutée. À la fin, il répond « fini » ou pose une question, et sa réponse s'affiche dans l'appli.

Pourquoi une file à part, et pas le tableau d'Hermes ? Voir l'ADR 0006 : Hermes lit le web, Claude est administrateur. Le premier ne doit pas pouvoir commander le second.

## stack/claude/taches.py

**Rôle global** : garder les lignes confiées à Claude, et lancer celles que tu coches. **Quand** : en permanence, par le service `claude-taches`. **Lancé par** : le compte `claude`.

### Réglages et forme de la réponse

@@ stack/claude/taches.py 1 51

- `REPONSE` est un **schéma JSON** : un formulaire que Claude doit remplir. Le programme sait donc toujours s'il a fini ou s'il attend une réponse, sans deviner dans le texte.
- `verrou` : la page web et l'exécution tournent en même temps. Le verrou évite que les deux modifient la liste au même instant.

### Lire et écrire la file

@@ stack/claude/taches.py 52 93

- Une tâche encore `running` au démarrage a été coupée net : elle attend que tu la relances, car la refaire toute seule pourrait répéter une action.

### Ce que l'appli peut demander

@@ stack/claude/taches.py 94 166

- `tenant` : l'onglet de la ligne dans l'appli, vide pour « Principale ». Les idées proposées par Claude arrivent dans l'onglet de la tâche qui les a fait naître.
- `nommer_onglet` garde le nom affiché de chaque onglet dans `onglets.json`, pour que tous tes appareils voient le même.
- `PASSAGES` est la liste des changements permis. Tout le reste est refusé : on ne peut pas modifier le texte d'une tâche déjà partie.
- `SIGTERM` demande poliment l'arrêt, `SIGKILL` l'impose 15 secondes après. Une commande déjà lancée avec `sudo` va jusqu'au bout.

### Lancer Claude

@@ stack/claude/taches.py 167 205

- `-p` : Claude reçoit une demande, travaille, répond et s'arrête, sans fenêtre.
- `--permission-mode auto` : un second modèle juge chaque action. `--permission-prompts none` : ce qui demanderait ton accord est refusé, au lieu d'attendre pour toujours.
- `--session-id` puis `--resume` : quand tu réponds à une question, Claude retrouve toute la conversation.

### Une tâche, puis la suivante

@@ stack/claude/taches.py 206 282

- Limite de l'abonnement atteinte : la tâche reprend sa place, et un nouvel essai a lieu toutes les 15 minutes.
- Un message envoyé pendant qu'il travaille est lu dès qu'il a fini : la tâche reprend toute seule.
- Les actions refusées par le contrôle sont ajoutées au résultat. Pour en autoriser une, réponds en la nommant clairement : « oui, redémarre le serveur ».
- **Vérifier** : `sudo ./scripts/claude-serveur.sh journal`

### Le serveur web

@@ stack/claude/taches.py 283 364

- `127.0.0.1` : invisible du Wi-Fi et des conteneurs. Seul `tailscale serve` y accède.
- `Tailscale-User-Login` : Tailscale ajoute ton nom à chaque demande. Sans lui, refus.
- `Sec-Fetch-Site` et le type JSON bloquent une page web piégée qui essaierait de cocher à ta place (attaque **CSRF**).

## stack/claude/managed-settings.json

**Rôle global** : les limites de Claude, lues par le contrôle automatique. **Quand** : au début de chaque tâche. Installé dans `/etc/claude-code/`.

@@ stack/claude/managed-settings.json 1 33

- `environment` décrit ton serveur, pour que le contrôle sache ce qui est normal ici. `$defaults` garde les règles d'origine.
- `allow` : permis. `soft_deny` : refusé, sauf si ta demande le dit clairement. `hard_deny` : refusé même si tu le demandes.
- Écrit en anglais, comme les règles d'origine auxquelles elles s'ajoutent.
- **Vérifier** : `sudo -iu claude claude auto-mode config`

## stack/claude/CLAUDE.md

**Rôle global** : les consignes de travail de Claude sur ton serveur. **Quand** : lu au début de chaque tâche.

@@ stack/claude/CLAUDE.md 1 70

- Une consigne oriente, elle ne bloque pas. Ce qui bloque, ce sont les droits du compte et le contrôle automatique.

## stack/claude/skills/

**Rôle global** : les fiches de méthode de Claude (des *skills*). Une consigne de `CLAUDE.md` est toujours lue. Une fiche ne s'ouvre que si le sujet s'y prête. **Quand** : au début de chaque tâche, Claude voit le nom et la description des fiches, puis ouvre celles qui servent. Installées dans `/home/claude/.claude/skills/`.

| Fichier | Quand Claude l'ouvre |
| --- | --- |
| `securite/SKILL.md` | Un secret, un droit, un port, une image à ajouter |
| `architecture/SKILL.md` | Un nouveau service, un choix entre plusieurs solutions |
| `accessibilite/SKILL.md` | Tout ce qui s'affiche à l'écran |
| `accessibilite/capture.sh` | Pour prendre une page en photo, en 3 tailles (voir plus bas) |
| `documentation/SKILL.md` | Une doc, une ADR, une explication |
| `relecture/SKILL.md` | Avant d'annoncer « fini » |

- En haut, entre les deux `---`, la `description` décide **quand** la fiche s'ouvre. Le reste dit **comment** travailler.
- **Compléter une fiche** : écris une ligne pour Claude dans l'appli Tâches, par exemple « Ajoute à la fiche securite : toujours vérifier la date de la dernière version d'une image ». Il ouvre une PR, et la règle s'applique après ton clic sur « Installer ».
- **À la main** : la section « Ajouts d'ethan », en bas de chaque fiche, est faite pour toi. Modifie-la dans le dépôt (`stack/claude/skills/`), pas sur le serveur : le prochain clic effacerait ton ajout.
- **Captures d'écran** : `capture.sh` lance deux petits conteneurs verrouillés, effacés à la fin. Le premier contient Chrome sans fenêtre (image `chromedp/headless-shell`, 833 Mo, quatre fois moins lourde que l'ancienne image Playwright). Le second, Node, lui dit quelle page ouvrir et à quelle taille, avec `capture.mjs`, sans rien installer. Rien n'est installé sur le serveur lui-même. Pour récupérer la place : `sudo docker rmi chromedp/headless-shell:160.0.8195.45`.
- Elles sont publiques, comme tout le dépôt : n'y mets ni secret ni donnée personnelle.
