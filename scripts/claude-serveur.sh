#!/usr/bin/env bash
# Les commandes pour gérer Claude sur le serveur (docs/adr/0006).
# Quand : à la main, avec sudo ./scripts/claude-serveur.sh <commande>
#   connecter   relie ton abonnement Claude, une seule fois
#   github      enregistre ta clé GitHub, sans l'afficher ni la garder dans l'historique
#   couper      arrête Claude tout de suite, et l'empêche de repartir
#   remettre    le contraire de « couper »
#   journal     ce qu'il a lancé avec sudo, et les erreurs du service
set -euo pipefail
[[ $EUID -eq 0 ]] || { echo "Lance avec sudo"; exit 1; }

COUPE=/etc/infra/claude-coupe   # tant que ce fichier existe, le service refuse de démarrer

case "${1:-}" in
  connecter)
    # -i : dans la session du compte « claude », pour que la connexion soit rangée chez lui
    sudo -iu claude claude auth login
    sudo -iu claude claude auth status
    ;;
  github)
    # La clé se colle à la question, jamais dans la commande : sudo note chaque commande dans le journal
    echo "Si Claude travaille, sa tâche sera interrompue : tu la relanceras dans Tâches."
    read -rsp "Colle ta clé GitHub, puis Entrée (rien ne s'affiche) : " cle; echo
    [[ "$cle" == github_pat_* ]] || { echo "Une clé commence par github_pat_. Rien n'a été changé."; exit 1; }
    (umask 077; echo "GITHUB_TOKEN=$cle" > /etc/infra/secrets/claude.env)
    chmod 600 /etc/infra/secrets/claude.env   # si le fichier existait déjà avec d'autres droits
    systemctl try-restart claude-taches   # le relance seulement s'il tournait
    echo "Clé enregistrée. Claude peut ouvrir des PR."
    ;;
  couper)
    touch "$COUPE"
    systemctl stop claude-taches   # arrête aussi tout ce que Claude a lancé
    echo "Claude est coupé. Pour le remettre : sudo ./scripts/claude-serveur.sh remettre"
    ;;
  remettre)
    rm -f "$COUPE"
    systemctl start claude-taches
    echo "Claude attend tes tâches."
    ;;
  journal)
    journalctl -u claude-taches -n 100 --no-pager
    ;;
  *)
    sed -n '4,8p' "$0"
    exit 1
    ;;
esac
