# Les portes

Par où on entre sur le serveur, et ce que chaque conteneur peut joindre.

```text
Internet       ✕ pare-feu
Wi-Fi          ✕ pare-feu
Tes appareils  ✓ par Tailscale
```

Une exception : SSH reste ouvert tant que tu n'as pas répondu `oui` à sa fermeture, dans `install.sh`.

[Voir qui peut entrer, en schéma](#schema-acces)

## Les adresses privées

**Tailscale** est un réseau privé entre tes appareils. Il faut en faire partie pour toutes ces adresses.

| Adresse | Ce qui répond | Mot de passe en plus |
| --- | --- | --- |
| `https://<serveur>` | Le tableau de bord, et le bouton à `/sync` | ✕ Non |
| `https://<serveur>:8443` | Hermes | ✓ Oui, compte `admin` |
| `https://<serveur>:8443/taches/` | Tâches | ◐ Celui d'Hermes, pour ses tâches |
| `https://<serveur>:8443/claude` | La file de Claude, utilisée par Tâches | ✕ Non : tes appareils Tailscale suffisent |
| `https://<serveur>:8444` | Cette doc | ✕ Non |
| `https://<serveur>:8445` | Paperclip | ✓ Oui, ton compte |
| `https://<serveur>:8446` | TOEIC | ✕ Non : tes appareils Tailscale lisent et modifient ta progression |
| `https://<serveur>:10000` | Les journaux | ✕ Non |
| `ssh <toi>@<serveur>` | Une session sur le serveur | ✓ Oui, ta clé SSH (ou ton mot de passe, tant que tu n'as pas ajouté de clé) |

La liste est dans [adresses-web.yml](#code:ansible/acces/adresses-web.yml).

## Le pare-feu

| Ce qui arrive | Réponse |
| --- | --- |
| Depuis Tailscale | ✓ Accepté |
| Le port 41641, pour que Tailscale se connecte en direct | ✓ Accepté |
| SSH hors de Tailscale | ◐ Selon ta réponse à `install.sh` |
| Tout le reste | ✕ Refusé |

**À savoir** : Docker passe à côté du pare-feu. C'est pour cela que chaque port de conteneur commence par `127.0.0.1:` : il n'existe que pour le serveur lui-même.

## Qui peut parler à qui

Deux conteneurs ne se voient que s'ils partagent un **réseau**. C'est comme des pièces : sans porte commune, pas de discussion.

| Réseau | Qui est dedans | Accès à Internet |
| --- | --- | --- |
| `socket` | `filtre-docker`, `tableau-de-bord`, `journaux` | ✕ Non |
| `admin` | `tableau-de-bord`, `journaux` | ✓ Oui |
| `hermes` | `hermes` | ✓ Oui |
| `apps` | `taches`, `doc-du-code`, `toeic` et tes applis | ✓ Oui |
| Celui du bouton | `bouton-synchroniser` | ✓ Oui |
| `sortie` | `paperclip` | ✓ Oui |
| `atelier` | `paperclip`, `paperclip-atelier`, `paperclip-passerelle` | ✕ Non |
| `internet` | `paperclip-passerelle`, `paperclip-notes`, `paperclip-pr` | ✓ Oui |
| `base` | `paperclip`, `paperclip-base` | ✕ Non |

## Vérifier toi-même

```bash
sudo ufw status verbose                   # les règles du pare-feu
sudo ss -tlnp                             # les portes ouvertes : tout doit être en 127.0.0.1, sauf SSH et Tailscale
tailscale serve status                    # les adresses privées
sudo docker network inspect hermes        # qui est dans un réseau
```
