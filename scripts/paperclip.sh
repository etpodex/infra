#!/usr/bin/env bash
# Les commandes pour régler les agents de Paperclip (docs/adr/0007).
# Quand : à la main, une fois, dans cet ordre, avec sudo ./scripts/paperclip.sh <commande>
#   connecter   relie ton abonnement Claude à l'atelier des agents
#   agents      crée les agents de la gauntlet loop, ou refait leur essai
#   notes       enregistre ton dépôt de notes et sa clé GitHub, sans l'afficher, puis fait un envoi
#   pr          enregistre le dépôt où la boucle peut ouvrir des PR, et sa clé GitHub
set -euo pipefail
[[ $EUID -eq 0 ]] || { echo "Lance avec sudo"; exit 1; }

# Demande un dépôt et sa clé, puis les range là où seul le conteneur concerné les lit
enregistrer_la_cle() {
  local dossier=/etc/infra/secrets/paperclip/$1 exemple=$2 depot cle
  read -rp "Le dépôt, par exemple $exemple : " depot
  [[ "$depot" =~ ^[A-Za-z0-9-]+/[A-Za-z0-9._-]+$ ]] || { echo "Il faut la forme compte/depot. Rien n'a été changé."; exit 1; }
  read -rsp "Colle sa clé GitHub, puis Entrée (rien ne s'affiche) : " cle; echo
  [[ "$cle" == github_pat_* ]] || { echo "Une clé commence par github_pat_. Rien n'a été changé."; exit 1; }
  (umask 077; echo "$depot" > "$dossier/depot"; echo "$cle" > "$dossier/jeton")
  chown --reference="$dossier" "$dossier/depot" "$dossier/jeton"
}

case "${1:-}" in
  connecter)
    # « SetEnv » est la ligne de la porte SSH qui règle les agents : Claude se connecte avec les mêmes réglages
    dans_l_atelier() {
      # shellcheck disable=SC2016
      docker exec -it paperclip-atelier sh -c 'env $(sed -n "s/^SetEnv //p" /etc/ssh/atelier.conf) claude "$@"' sh "$@"
    }
    dans_l_atelier --version
    dans_l_atelier auth login
    dans_l_atelier auth status
    ;;
  agents)
    docker exec -it paperclip node /outils/gauntlet.mjs creer
    ;;
  notes)
    enregistrer_la_cle notes etpodex/notes
    docker exec paperclip-notes /opt/coffre/envoyer-notes.sh un-passage
    echo "C'est prêt : les notes partiront toutes les minutes."
    ;;
  pr)
    enregistrer_la_cle pr etpodex/infra
    docker exec paperclip-pr node /opt/coffre/ouvrir-pr.mjs un-passage
    echo "C'est prêt : une boucle validée ouvrira sa PR dans la minute."
    ;;
  *)
    sed -n '4,7p' "$0"
    exit 1
    ;;
esac
