#!/usr/bin/env bash
# infra-sync : le serveur va chercher lui-même les changements sur GitHub (GitOps "pull").
# Quand : lancé toutes les 5 minutes par le timer systemd infra-sync.timer
#         (installé par le rôle Ansible "autosync").
#
# Pourquoi "pull" plutôt que "push" depuis GitHub Actions :
#   - aucun accès entrant au serveur, aucune clé SSH ni secret dans GitHub ;
#   - le serveur n'applique QUE la branche main (protégée par revue de PR).
set -euo pipefail

REPO_DIR="${1:?usage : infra-sync.sh <dossier du dépôt>}"
cd "$REPO_DIR"

# Le service tourne en root, mais le dépôt appartient à l'administrateur :
# git est lancé sous SON nom, pour ne pas créer de fichiers appartenant à root
# dans son dossier (moindre privilège).
proprietaire="$(stat -c %U "$REPO_DIR")"
git_() { runuser -u "$proprietaire" -- git "$@"; }

# Dernière version appliquée AVEC SUCCÈS. Sans cette mémoire, un déploiement raté
# (réseau coupé, par exemple) ne serait jamais réessayé avant le commit suivant.
ETAT=/var/lib/infra-sync/applique

git_ fetch --quiet origin main
local_rev="$(git_ rev-parse HEAD)"
distant_rev="$(git_ rev-parse origin/main)"
applique="$(cat "$ETAT" 2>/dev/null || true)"

if [[ "$applique" == "$distant_rev" && "$local_rev" == "$distant_rev" ]]; then
  exit 0   # rien de nouveau, et la dernière application a réussi
fi

if [[ "$local_rev" != "$distant_rev" ]]; then
  echo "Nouveau commit sur main : ${local_rev:0:7} -> ${distant_rev:0:7}"
  # --ff-only : refuse si quelqu'un a modifié des fichiers à la main sur le serveur
  # (règle GitOps : le serveur ne doit pas diverger du dépôt)
  git_ merge --ff-only origin/main
  git_ log --oneline "${local_rev}..${distant_rev}"
else
  echo "Version ${local_rev:0:7} pas encore appliquée avec succès : nouvel essai"
fi

# Applique la version (sans poser de questions). En cas d'échec, "set -e" arrête le
# script ici : l'état n'est pas noté, donc on réessaie dans 5 minutes.
"$REPO_DIR/install.sh" --apply

mkdir -p "$(dirname "$ETAT")"
git_ rev-parse HEAD > "$ETAT"
