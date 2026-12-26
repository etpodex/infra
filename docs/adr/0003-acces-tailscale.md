# ADR 0003 : aucun accès public, tout passe par Tailscale

- **Statut** : Approuvé
- **Date** : 2026-12-24
- **Fichiers concernés** : `ansible/roles/base/`, `ansible/roles/tailscale/`, `ansible/roles/stack/`, `tailscale/policy.hujson`

## Contexte

Les tableaux de bord et SSH doivent être joignables de partout, sans nom de domaine et sans
exposer le serveur à Internet.

## Options envisagées

1. **Ouvrir des ports et utiliser Traefik** : accessible à tous, donc attaquable par tous.
2. **Réseau privé Tailscale** : réservé aux appareils inscrits, avec HTTPS fourni.

## Décision

Option 2. Le pare-feu refuse tout sauf Tailscale, SSH n'accepte que des clés, et tout port
de conteneur publié l'est sur `127.0.0.1`. `tailscale serve` lui donne une adresse HTTPS privée. Traefik reste
éteint (`public_apps: false`) : l'allumer demande une nouvelle ADR.

Deux exceptions, le temps de l'installation : `install.sh` laisse le port 22 ouvert tant qu'on ne répond
pas `oui` à sa fermeture, et garde le mot de passe SSH tant qu'on ne le relance pas après avoir ajouté
une clé.

## Conséquences

- **Positives** : aucun port à ouvrir sur la box.
- **Négatives** : dépendance à Tailscale et au compte qui le gère. Tant que `policy.hujson` n'est pas
  appliqué, les machines du réseau se parlent dans les deux sens.
