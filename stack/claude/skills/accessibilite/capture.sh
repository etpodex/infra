#!/bin/bash
# Prend une page en photo en 3 tailles (PC, téléphone, 320 px). Lancé par Claude, à la main.
# Usage : bash capture.sh <réseau-docker> <url> <dossier-sortie> [attente-ms]
# Exemple : bash capture.sh apps http://doc-du-code:8080/ /home/claude/travail/x/captures
# Chrome (sans fenêtre) et Node tournent chacun dans un conteneur verrouillé, effacé à la fin.
set -euo pipefail
reseau=$1 url=$2 sortie=$3 attente=${4:-6000}
CHROME=chromedp/headless-shell:160.0.8195.45
NODE=node:22.12.0-alpine
VERROU=(--read-only --cap-drop ALL --security-opt no-new-privileges)
nom=capture-chrome-$$
node=capture-node-$$

# « host » ouvrirait le port de pilotage de Chrome (sans mot de passe) sur toutes les adresses du serveur.
case $(sudo docker network inspect -f "{{.Driver}}" "$reseau") in host|null) echo "Réseau « $reseau » refusé : donne un réseau Docker de la page." >&2; exit 1;; esac

mkdir -p "$sortie"
trap 'sudo docker rm -f "$nom" "$node" >/dev/null 2>&1 || true' EXIT
sudo docker run -d --name "$nom" --network "$reseau" "${VERROU[@]}" --user 65534 -e HOME=/tmp --tmpfs /tmp "$CHROME" >/dev/null
ip=$(sudo docker inspect -f "{{(index .NetworkSettings.Networks \"$reseau\").IPAddress}}" "$nom")
# Chrome refuse d'être piloté par un nom de conteneur : on le vise par son adresse IP.
# Node écrit les images sous le compte qui lance le script : le dossier de sortie reste privé.
timeout -k 10 180 sudo docker run --rm --init --name "$node" --network "$reseau" "${VERROU[@]}" --user "$(id -u):$(id -g)" \
  -v "$(dirname "$(readlink -f "$0")")/capture.mjs:/capture.mjs:ro" -v "$(readlink -f "$sortie"):/sortie" \
  "$NODE" node /capture.mjs "$ip:9222" "$url" /sortie "$attente"
