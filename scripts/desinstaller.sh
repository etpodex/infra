#!/usr/bin/env bash
# Arrête et supprime les conteneurs du serveur, SANS effacer les données (/srv/data)
# ni les secrets (/etc/infra). Utile pour repartir de zéro sur un même serveur.
# Quand : à la main seulement, sudo ./scripts/desinstaller.sh
set -euo pipefail
[[ $EUID -eq 0 ]] || { echo "Lance avec sudo"; exit 1; }
read -r -p "Arrêter tous les conteneurs du serveur d'agents ? (oui/non) : " ok
[[ "$ok" == oui ]] || exit 0

systemctl disable --now infra-sync.path claude-taches sauvegarde.timer carte-tailscale.timer 2>/dev/null || true
for dossier in /opt/infra/apps/* /opt/infra/stack/*; do
  if [[ -f "$dossier/compose.yaml" ]]; then
    docker compose --project-directory "$dossier" down || true
  fi
done
tailscale serve reset 2>/dev/null || true
echo "Conteneurs arrêtés. Données conservées dans /srv/data, secrets dans /etc/infra."
