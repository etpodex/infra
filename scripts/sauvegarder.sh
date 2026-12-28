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
# Pour Paperclip, sa base de données demande des étapes en plus : docs/adr/0007-paperclip.md.
set -euo pipefail

COPIES=/var/backups/infra
GARDER=20   # les plus récentes...
JOURS=7     # ...et la première copie de chacun des derniers jours

mkdir -p "$COPIES"
chmod 700 "$COPIES"   # elles contiennent les secrets : root seulement
brouillon="$COPIES/.en-cours"
derniere="$(find "$COPIES" -mindepth 1 -maxdepth 1 -type d -name '2*' | sort | tail -n 1)"

# Hermes et Paperclip sont figés pendant la copie, sinon elle serait à moitié écrite.
# "trap ... EXIT" les réveille quoi qu'il arrive.
trap 'for c in hermes paperclip; do docker unpause "$c" >/dev/null 2>&1 || true; done; rm -rf "$brouillon"' EXIT
for c in hermes paperclip; do docker pause "$c" >/dev/null 2>&1 || true; done

# La base de Paperclip s'exporte dans un seul fichier. Copier son dossier pendant qu'elle tourne
# donnerait une base cassée : il est donc exclu de la copie, plus bas.
# En panne, elle n'empêche pas de sauvegarder le reste : le dernier bon export est gardé.
export_base=/srv/data/paperclip-base.dump
if docker inspect paperclip-base >/dev/null 2>&1; then
  # Après un allumage du PC, la base met quelques secondes à répondre
  timeout 60 sh -c 'until docker exec paperclip-base pg_isready -q -h 127.0.0.1 -U paperclip 2>/dev/null; do sleep 2; done' || true
  if (umask 077; docker exec paperclip-base pg_dump -U paperclip -Fc --lock-wait-timeout=60s paperclip > "$export_base.tmp"); then
    mv "$export_base.tmp" "$export_base"
  else
    rm -f "$export_base.tmp"
    echo "ATTENTION : base de Paperclip pas exportée. Dernier export : $(date -r "$export_base" '+%d/%m/%Y %H:%M' 2>/dev/null || echo aucun)" >&2
  fi
fi

rm -rf "$brouillon"
mkdir "$brouillon"
rsync -aR --numeric-ids --exclude=node_modules --exclude=.cache --exclude=/srv/data/paperclip-base/ \
  ${derniere:+--link-dest="$derniere"} /srv/data /etc/infra "$brouillon/" || [[ $? -eq 24 ]]   # 24 : un fichier temporaire a disparu pendant la copie
mv "$brouillon" "$COPIES/$(date +%Y-%m-%d_%H%M%S)"

# Effacer celles qui ne sont ni parmi les plus récentes, ni la première de leur jour
toutes="$(find "$COPIES" -mindepth 1 -maxdepth 1 -type d -name '2*' | sort)"
gardees="$( (tail -n "$GARDER" <<< "$toutes"; awk -F_ '!vu[$1]++' <<< "$toutes" | tail -n "$JOURS") | sort -u)"
comm -23 <(echo "$toutes") <(echo "$gardees") | xargs -r rm -rf
