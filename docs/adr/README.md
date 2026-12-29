# Décisions d'architecture (ADR)

Une ADR est une fiche courte : le problème, les options, le choix et ses conséquences. Elle évite
de défaire dans six mois une décision dont on a oublié la raison.

**Quand la lire** : avant de modifier le dépôt. **Quand en écrire une** : voir
[AGENTS.md](../../AGENTS.md), section 2. Copie [0000-modele.md](0000-modele.md) et prends le numéro suivant.

| ID | Décision | Statut |
| --- | --- | --- |
| [0001](0001-gitops-pull.md) | Le serveur vient chercher ses changements sur GitHub, quand ethan clique | Approuvé |
| [0002](0002-secrets-hors-git.md) | Les secrets restent sur le serveur, hors de Git | Approuvé |
| [0003](0003-acces-tailscale.md) | Aucun accès public : tout passe par Tailscale | Approuvé |
| [0004](0004-hermes-sans-docker.md) | Hermes propose, il ne déploie pas | Approuvé |
| [0005](0005-regles-des-agents.md) | Mêmes règles pour tous les agents | Approuvé |
| [0006](0006-claude-sur-le-serveur.md) | Claude administre le serveur, quand ethan coche | Approuvé |
| [0007](0007-paperclip.md) | Paperclip gère les agents, dans son propre conteneur | Approuvé, une mise à jour proposée |

**Statuts** : Proposé, Approuvé, Remplacé par ADR-XXXX, Abandonné. Seul ethan fait passer une ADR
à « Approuvé ». Les ADR 0001 à 0004 décrivent après coup des choix déjà en service.
