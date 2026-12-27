#!/usr/bin/env bash
# infra-sync : le serveur va chercher lui-même les changements sur GitHub (GitOps "pull").
# Quand : à chaque clic sur « Synchroniser » dans le tableau de bord. Le bouton écrit un
#         fichier, surveillé par infra-sync.path (ansible/10-bouton-synchroniser.yml).
#         À la main : sudo systemctl start infra-sync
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
# (réseau coupé, par exemple) passerait pour installé, et recliquer ne ferait rien.
SUIVI=/var/lib/infra-sync
ETAT=$SUIVI/applique
mkdir -p "$SUIVI"

# Écrit l'état et l'heure, lus par la page du bouton.
noter() { echo "$1 $(date +%s)" > "$SUIVI/etat"; }
noter en-cours
# "trap ... EXIT" : exécuté à la fin du script, même coupé ou en erreur. On part du principe
# que c'est un échec : seul un script arrivé au bout écrit "reussi".
resultat=echec
trap 'noter "$resultat"' EXIT

git_ fetch --quiet origin main
local_rev="$(git_ rev-parse HEAD)"
distant_rev="$(git_ rev-parse origin/main)"
applique="$(cat "$ETAT" 2>/dev/null || true)"

if [[ "$applique" == "$distant_rev" && "$local_rev" == "$distant_rev" ]]; then
  resultat=reussi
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
# script ici : la version n'est pas notée, donc un nouveau clic réessaie.
"$REPO_DIR/install.sh" --apply

git_ rev-parse HEAD > "$ETAT"
resultat=reussi
