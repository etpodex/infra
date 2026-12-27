# ADR 0002 : les secrets restent sur le serveur, hors de Git

- **Statut** : Approuvé
- **Date** : 2026-12-23
- **Fichiers concernés** : `install.sh`, `ansible/conteneurs/copier-les-fichiers.yml`, `.github/workflows/check.yml`

## Contexte

Le dépôt est public. Les services ont besoin de jetons et de mots de passe.

## Options envisagées

1. **Secrets chiffrés dans Git** (SOPS) : versionnés, mais une clé de déchiffrement à protéger
   dans GitHub.
2. **Secrets sur le serveur seulement** : simples, mais à ressaisir après une réinstallation.

## Décision

Option 2. Ils sont dans `/etc/infra/secrets/<stack|apps>/<nom>.env`, en mode 600 : `install.sh` écrit
ceux du socle, ethan ajoute à la main ceux des applis, avant de fusionner leur PR. Celui de Claude
est dans `/etc/infra/secrets/claude.env` (ADR 0006). Ansible les copie en `.env` à côté du `compose.yaml` déployé. `check.yml` refuse tout fichier `.env` dans Git.

## Conséquences

- **Positives** : aucun secret à voler dans GitHub.
- **Négatives** : ils sont en clair pour root, sur un disque non chiffré, et leur seule
  sauvegarde, `/var/backups/infra`, est sur le même disque (ADR 0006).
