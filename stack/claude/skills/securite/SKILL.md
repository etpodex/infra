---
name: securite
description: Méthode de sécurité du serveur. À lire avant de toucher à un secret, un droit, un port, un compte, une exposition réseau, ou d'ajouter une image, un paquet ou une dépendance, et pour tout audit de sécurité.
---

# Sécurité

Le but : si une pièce est piratée, le reste tient.

## 1. Avant de changer

- Qui pourra accéder à ce que tu ajoutes : ethan seul (Tailscale), un autre conteneur, Internet ?
- Que gagne un attaquant s'il prend cette pièce ? Si la réponse est « root » ou « un secret », cherche une autre façon.
- Un accès public, un droit en plus ou un nouveau rangement de secrets demande une ADR et l'accord d'ethan.

## 2. Pendant

- **Secrets** : dans `/etc/infra/secrets`, droits 600, jamais dans Git, une commande, un journal ou ta réponse.
  Pour vérifier qu'un secret existe, compte (`grep -c`), n'affiche pas.
- **Conteneur** : pars de `apps/modele.yaml`. Garde `read_only`, `cap_drop: [ALL]` et `no-new-privileges`.
  Si l'appli refuse de démarrer, rends seulement le droit qui manque et dis lequel.
- **Réseau** : port publié sur `127.0.0.1`, puis adresse privée par Tailscale. Docker contourne `ufw` :
  un port sur `0.0.0.0` est ouvert même si le pare-feu dit non.
- **Provenance** : éditeur officiel, version précise. Jamais `curl … | bash` sans avoir lu le script.
- **Code** : une donnée reçue est vérifiée à l'entrée, jamais collée dans une commande, du SQL ou du HTML.

## 3. Vérifier

- `sudo ss -tlnp` : aucun nouveau port sur `0.0.0.0` ou `[::]`.
- `sudo docker inspect <nom>` : ni `Privileged`, ni `docker.sock`, ni dossier système monté.
- Essaie l'accès interdit et constate le refus. Une protection non essayée n'est pas une protection.
- `git diff` : ni secret, ni adresse IP publique, ni donnée personnelle.

## Ajouts d'ethan

<!-- Écris ici tes propres règles, une par ligne. Elles passent avant le reste de cette fiche. -->
