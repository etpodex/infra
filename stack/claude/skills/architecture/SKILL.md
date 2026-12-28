---
name: architecture
description: Méthode d'architecture du serveur. À lire avant d'ajouter ou de remplacer un service, une appli, un dossier ou un outil, de réorganiser le code, ou quand plusieurs solutions sont possibles.
---

# Architecture

Le but : un serveur qu'ethan comprend seul et peut reconstruire depuis Git.

## 1. Avant de choisir

- Lis `docs/adr/README.md` : la question est peut-être déjà tranchée.
- Cherche ce qui existe déjà dans le dépôt et sur le serveur. Réutiliser passe avant ajouter.
- Relève les versions réellement installées, puis lis la documentation officielle de ces versions.
- Compare deux ou trois options sur : ce qu'ethan devra entretenir, la mémoire et le disque, la sécurité,
  la facilité à revenir en arrière. Conseille-en une.

## 2. Où ranger

| Quoi | Où |
| --- | --- |
| Une appli | `apps/<nom>/compose.yaml`, copiée de `apps/modele.yaml` |
| Un service de base | `stack/<nom>/`, avec une ADR |
| Un réglage du système | une tâche dans `ansible/`, appelée par `installer.yml` |
| Une donnée | `/srv/data/<nom>` : c'est ce qui est sauvegardé |
| Un secret | `/etc/infra/secrets` |

## 3. Construire solide

- **Rejouable** : relancer l'installation deux fois donne le même serveur, sans rien casser.
- **Pannes prévues** : redémarrage du serveur, réseau coupé, disque plein, service voisin absent.
- **Retour en arrière** : dis comment annuler avant de commencer.
- Une seule source pour chaque information. Une copie finit par mentir.

## 4. Vérifier

- Relance le service et regarde ses journaux, pas seulement son état « démarré ».
- Compare la mémoire et le disque avant et après (`free -h`, `df -h`).
- Le changement durable est dans une PR, pas seulement sur le serveur.

## Ajouts d'ethan

<!-- Écris ici tes propres règles, une par ligne. Elles passent avant le reste de cette fiche. -->
