# Paperclip, le bureau des agents

Une image pour le situer : Paperclip est un **bureau**. Chaque agent y a une fiche de poste (ses consignes), un badge (ses droits) et une pile de dossiers (ses tâches). Toi, tu es le patron : tu confies un dossier, l'agent le traite, tu valides.

```text
toi → Tailscale (port 8445) → conteneur paperclip → conteneur paperclip-base
                              (interface, agents)   (comptes, tâches, droits)
```

Tes dix choix et les limites connues sont dans l'ADR 0007 (`docs/adr/0007-paperclip.md`).

## Avant le premier clic sur « Synchroniser »

L'image pèse environ **5 Go à télécharger** et 11 Go sur le disque. Le clic s'arrête au bout de 30 minutes : télécharge-la donc avant, tranquillement. Si ça coupe, relance la même commande.

```bash
df -h /        # colonne « Avail » : il faut au moins 25 Go libres
sudo docker pull ghcr.io/paperclipai/paperclip:2026.1221.0@sha256:44a97d91f39f463c365e251a331a5a0f31e69c098ecebaeda621f3494bb52470
```

## Première ouverture

1. Ouvre `https://<serveur>:8445` et crée ton compte. L'adresse e-mail sert seulement d'identifiant, rien n'est envoyé.
2. Clique sur **Claim this instance** : tu deviens l'administrateur.
3. Donne un nom à ton organisation. À l'étape suivante, « Create your first agent », arrête-toi là et ouvre à nouveau `https://<serveur>:8445` : aucune IA n'est nécessaire. Un agent « General » apparaît, en pause. Il ne fait rien tant que tu ne termines pas son réglage.
4. Sur le serveur, crée le faux agent : `sudo docker exec -it paperclip node /outils/recherche.mjs creer`. Ouvre le lien affiché et accepte.
5. Dans Paperclip : **New task**, un titre, et confie-la à Recherche. Sa réponse arrive en quelques secondes, et la tâche revient dans ton **Inbox**. À toi de la passer à « Done ».
6. Demande ensuite la fermeture des inscriptions : c'est une ligne à changer, par une PR.

## stack/paperclip/compose.yaml

**Rôle global** : décrit les deux conteneurs. **Quand** : lu à chaque passage d'Ansible, par `conteneurs/lancer.yml`.

### Lignes 1 à 57 : paperclip

@@ stack/paperclip/compose.yaml 1 57

- `2026.1221.0@sha256:…` : la version, puis l'**empreinte**, un code calculé sur le contenu de l'image. Si quelqu'un remplaçait l'image derrière ce numéro, Docker la refuserait.
- `user: "1000:1000"` et `cap_drop: [ALL]` : le programme n'est jamais root et n'a aucun droit spécial. C'est le **moindre privilège**.
- `HOST: 0.0.0.0` veut dire « écoute sur toutes les adresses **du conteneur** ». C'est la ligne `ports`, avec `127.0.0.1:`, qui garde la porte fermée côté Wi-Fi.
- `PAPERCLIP_PUBLIC_URL` : Paperclip refuse une page venue d'une autre adresse. Cela bloque un site piégé qui voudrait agir avec ta session.
- `depends_on` avec `service_healthy` : attend que la base réponde vraiment, pas seulement qu'elle soit lancée.
- `healthcheck` : Docker interroge Paperclip toutes les 30 secondes. **À savoir** : juste après une sauvegarde, `docker ps` affiche « unhealthy » jusqu'au contrôle suivant, car il vient d'être figé.
- **Mettre à jour** : change le numéro et l'empreinte, donnée par `docker buildx imagetools inspect ghcr.io/paperclipai/paperclip:<version>`.

### Lignes 59 à 88 : la base et les réseaux

@@ stack/paperclip/compose.yaml 59 88

- Deux réseaux : `base` relie Paperclip à PostgreSQL, sans sortie vers Internet (`internal: true`). `sortie` sert à Paperclip seul. Un autre conteneur ne peut joindre ni l'un ni l'autre.
- `user: "70:70"` : le compte `postgres` de l'image `alpine`. Le dossier `/srv/data/paperclip-base` lui appartient.
- **Vérifier** : `sudo docker exec paperclip-base psql -U paperclip -c '\dt'` liste les tables.

## stack/paperclip/outils/recherche.mjs

**Rôle global** : un faux agent, pour apprendre l'interface sans IA ni abonnement. **Quand** : avec `creer`, par toi, une seule fois. Avec `repondre`, par Paperclip, à chaque tâche confiée à Recherche.

### Parler à Paperclip

@@ stack/paperclip/outils/recherche.mjs 1 31

- `api` est une **définition de fonction** : elle envoie une demande à Paperclip et rend sa réponse. Elle est appelée partout dans la suite.
- `authorization: Bearer …` présente la clé, comme un badge devant un lecteur.

### Créer l'agent

@@ stack/paperclip/outils/recherche.mjs 33 62

- `demanderUneCle` affiche un lien. Tu acceptes dans ton navigateur, déjà connecté : le script reçoit une clé temporaire, jamais ton mot de passe.
- `heartbeat` désactivé : l'agent ne se réveille pas seul. `wakeOnDemand` : il se réveille quand tu lui confies une tâche.
- Les trois `PATCH` ferment ce que Paperclip laisse ouvert par défaut : embaucher, distribuer du travail, modifier ou commenter les autres tâches, régler les autres agents.
- `finally` s'exécute même après une erreur : la clé est révoquée dans tous les cas.

### Répondre à une tâche

@@ stack/paperclip/outils/recherche.mjs 64 86

- `process.env` contient ce que Paperclip donne au programme : sa clé, son numéro d'agent, le numéro du lancement.
- `in_review` veut dire « à valider ». Paperclip refuse ce statut si personne n'est chargé de valider, d'où `assigneeUserId`.
- La dernière partie choisit la fonction selon le mot écrit après le nom du fichier, `creer` ou `repondre`.
