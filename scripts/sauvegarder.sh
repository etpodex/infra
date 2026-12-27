#!/usr/bin/env bash
# Copie les données et les secrets du serveur dans /var/backups/infra/<date>.
# Quand : chaque nuit à 3 h (sauvegarde.timer) et avant chaque nouvelle tâche de Claude.
#         À la main : sudo systemctl start sauvegarde
#
# Chaque copie a l'air complète, mais un fichier inchangé n'est pas recopié : il est partagé avec
# la copie précédente (--link-dest). Les copies sont sur le même disque : elles protègent d'une
# erreur, pas d'une panne du disque.
#
# Remettre un dossier comme avant, exemple avec une appli :
#   sudo docker stop meteo
#   sudo rsync -a --delete /var/backups/infra/<date>/srv/data/meteo/ /srv/data/meteo/
#   sudo docker start meteo
set -euo pipefail

COPIES=/var/backups/infra
GARDER=20

mkdir -p "$COPIES"
chmod 700 "$COPIES"   # elles contiennent les secrets : root seulement
brouillon="$COPIES/.en-cours"
derniere="$(find "$COPIES" -mindepth 1 -maxdepth 1 -type d -name '2*' | sort | tail -n 1)"

# Hermes est figé pendant la copie, sinon sa base de données serait copiée à moitié écrite.
# "trap ... EXIT" le réveille quoi qu'il arrive.
trap 'docker unpause hermes >/dev/null 2>&1 || true; rm -rf "$brouillon"' EXIT
docker pause hermes >/dev/null 2>&1 || true

rm -rf "$brouillon"
mkdir "$brouillon"
rsync -aR --numeric-ids --exclude=node_modules --exclude=.cache \
  ${derniere:+--link-dest="$derniere"} /srv/data /etc/infra "$brouillon/"
mv "$brouillon" "$COPIES/$(date +%Y-%m-%d_%H%M%S)"

# Ne garder que les plus récentes
find "$COPIES" -mindepth 1 -maxdepth 1 -type d -name '2*' | sort | head -n "-$GARDER" | xargs -r rm -rf
