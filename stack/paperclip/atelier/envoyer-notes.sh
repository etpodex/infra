#!/usr/bin/env bash
# Envoie les notes des agents vers ton dépôt GitHub privé, qu'Obsidian lit sur ton PC.
# Lancé en permanence dans le conteneur paperclip-notes : un passage par minute. Les agents n'ont accès ni
# à ce conteneur, ni à sa clé GitHub. Tant que « sudo ./scripts/paperclip.sh notes » n'est pas fait, il attend.
set -euo pipefail

if [[ "${1:-}" != un-passage ]]; then
  while true; do
    [[ ! -s /cles/jeton ]] || "$0" un-passage || echo "Envoi raté, nouvel essai dans une minute."
    sleep 60
  done
fi

depot="https://github.com/$(cat /cles/depot).git"
copie=/tmp/coffre
exec 9> /tmp/verrou; flock 9   # un seul passage à la fois
export GIT_TERMINAL_PROMPT=0
# La clé est lue au moment de s'en servir : elle n'est écrite ni dans l'adresse, ni dans la copie
# shellcheck disable=SC2016
cle='!f() { echo username=x-access-token; echo "password=$(cat /cles/jeton)"; }; f'
depuis_github() { git -c credential.helper="$cle" "$@"; }

[[ -d "$copie/.git" ]] || git init -q -b main "$copie"
cd "$copie"
# Repartir de ce qui est sur GitHub, avec ce que tu as écrit depuis. Un dépôt tout neuf n'a pas encore de « main ».
if [[ -n "$(depuis_github ls-remote --heads "$depot" main)" ]]; then
  depuis_github fetch -q --depth 1 "$depot" main
  git reset -q --hard FETCH_HEAD
fi

# Copier seulement des notes et des images : ni lien, ni fichier caché, ni gros fichier
(cd /obsidian && find . -type f -size -5M \( -path './Boucles/*' -o -path './Projets/*' \) -not -path '*/.*/*' \
  -not -name '.*' \( -name '*.md' -o -name '*.canvas' -o -name '*.png' -o -name '*.svg' \) -print0 || echo "Un dossier de notes est illisible." >&2) \
  | while IFS= read -r -d '' note; do
      { mkdir -p "$(dirname "$note")" && cp -T --no-dereference --remove-destination "/obsidian/$note" "$note"; } \
        || { echo "Note ignorée : $note"; continue; }
      # Un agent a pu remplacer la note par un lien entre-temps : le garder ferait écrire ailleurs au prochain passage
      [[ ! -L "$note" ]] || rm "$note"
    done
# La page d'accueil et son tableau : posés une fois, ensuite ils sont à toi
for page in Accueil.md Tableau.base; do [[ -e "$page" ]] || cp "/opt/coffre/$page" .; done

git add -A
if ! git diff --cached --quiet; then
  git -c user.name=paperclip-notes -c user.email=paperclip-notes@localhost commit -q -m "Notes des agents"
  depuis_github push -q "$depot" HEAD:main
  echo "Notes envoyées."
fi
