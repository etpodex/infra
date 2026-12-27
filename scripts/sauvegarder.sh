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
#   sudo rsync -a --delete --exclude=node_modules --exclude=.cache \
#     /var/backups/infra/<date>/srv/data/meteo/ /srv/data/meteo/
#   sudo docker start meteo
set -euo pipefail

COPIES=/var/backups/infra
GARDER=20   # les plus récentes...
JOURS=7     # ...et la première copie de chacun des derniers jours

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
  ${derniere:+--link-dest="$derniere"} /srv/data /etc/infra "$brouillon/" || [[ $? -eq 24 ]]   # 24 : un fichier temporaire a disparu pendant la copie
mv "$brouillon" "$COPIES/$(date +%Y-%m-%d_%H%M%S)"

# Effacer celles qui ne sont ni parmi les plus récentes, ni la première de leur jour
toutes="$(find "$COPIES" -mindepth 1 -maxdepth 1 -type d -name '2*' | sort)"
gardees="$( (tail -n "$GARDER" <<< "$toutes"; awk -F_ '!vu[$1]++' <<< "$toutes" | tail -n "$JOURS") | sort -u)"
comm -23 <(echo "$toutes") <(echo "$gardees") | xargs -r rm -rf
