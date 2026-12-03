#!/usr/bin/env bash
# Chiffre un fichier de secrets avec SOPS, sur place, avant de le committer.
# Usage : ./scripts/chiffrer-secret.sh secrets/stack/hermes.env
# Prérequis sur ton PC : sops et age installés (voir README).
set -euo pipefail

fichier="${1:?Indique le fichier à chiffrer, ex. secrets/stack/hermes.env}"

# Refuser de chiffrer deux fois le même fichier
if grep -q '^sops_' "$fichier"; then
  echo "Déjà chiffré : $fichier"
  exit 0
fi

# Chiffre en place selon les règles de .sops.yaml (clé publique age)
sops --encrypt --in-place "$fichier"
echo "Chiffré : $fichier. Tu peux le committer."
