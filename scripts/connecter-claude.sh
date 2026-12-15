#!/usr/bin/env bash
# Connecte Claude Code (ton abonnement Claude) à l'intérieur du conteneur Hermes.
# Quand : appelé par install.sh à la fin de la 1re installation, ou à la main
#         si la connexion a expiré : sudo ./scripts/connecter-claude.sh
# La connexion est rangée dans /srv/data/hermes/claude (volume d'Hermes),
# elle survit donc aux redémarrages et aux mises à jour.
set -euo pipefail
[[ $EUID -eq 0 ]] || { echo "Lance avec sudo"; exit 1; }

# -u 10000 : l'utilisateur "hermes" de l'image officielle, jamais root
docker exec -it -u 10000 \
  -e CLAUDE_CONFIG_DIR=/opt/data/claude -e HOME=/opt/data \
  hermes claude auth login

echo "Vérification :"
docker exec -u 10000 -e CLAUDE_CONFIG_DIR=/opt/data/claude -e HOME=/opt/data \
  hermes claude auth status
