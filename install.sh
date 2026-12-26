#!/usr/bin/env bash
# =============================================================================
# install.sh : installe TOUT le serveur d'agents IA en une commande.
#
#   git clone https://github.com/etpodex/infra.git
#   cd infra
#   sudo ./install.sh
#
# Quand le lancer :
#   - une fois, sur un VPS ou un PC (voir docs/serveur-maison.md) sous Debian 12/13
#     ou Ubuntu 22.04/24.04 tout neuf ;
#   - ensuite, plus besoin : le bouton « Synchroniser » du tableau de bord va chercher
#     sur GitHub ce qui a été fusionné dans main, et l'applique (service "infra-sync").
#   - le relancer à la main ne casse rien (tout est idempotent).
#
# Ce que fait le script, dans l'ordre :
#   1. vérifie le système (root, Debian/Ubuntu) ;
#   2. installe les outils : git, Python, Ansible (dans un environnement isolé) ;
#   3. connecte le serveur au réseau privé Tailscale ;
#   4. te pose quelques questions (jetons Telegram, GitHub...) et les range
#      dans /etc/infra/ (lisible par root seulement, JAMAIS dans Git) ;
#   5. lance Ansible (ansible/site.yml) : sécurité, Docker, Hermes, tableau de bord ;
#   6. connecte Claude Code (ton abonnement) à Hermes ;
#   7. affiche les adresses de ton tableau de bord.
#
# Options :
#   --apply         n'applique que l'étape 5 avec les réponses déjà enregistrées
#                   (c'est ce qu'utilise le service infra-sync)
#   --reconfigure   repose les questions même si elles ont déjà des réponses
#
# Mode sans questions : on peut fournir les réponses par variables d'environnement
# (TS_AUTHKEY, TSDPROXY_AUTHKEY, TELEGRAM_BOT_TOKEN, TELEGRAM_ALLOWED_USERS,
#  GITHUB_TOKEN, CLOSE_PUBLIC_SSH=oui|non), utile pour un test automatisé.
# =============================================================================
set -euo pipefail

# ---------- Constantes ----------
REPO_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"   # dossier du dépôt cloné
CONF_DIR=/etc/infra                                         # réponses + secrets locaux
SECRETS_DIR="$CONF_DIR/secrets"                             # un .env par service
VARS_FILE="$CONF_DIR/local-vars.yml"                        # réglages lus par Ansible
VENV=/opt/infra-tools/venv                                  # Ansible isolé du système

MODE=install
RECONFIGURE=false
for arg in "$@"; do
  case "$arg" in
    --apply) MODE=apply ;;
    --reconfigure) RECONFIGURE=true ;;
    -h|--help) sed -n '2,33p' "$0"; exit 0 ;;
    *) echo "Option inconnue : $arg (voir --help)"; exit 1 ;;
  esac
done

# ---------- Petites fonctions d'affichage ----------
etape() { printf '\n\033[1;34m==> %s\033[0m\n' "$*"; }
info()  { printf '    %s\n' "$*"; }
alerte(){ printf '\033[1;33m/!\\ %s\033[0m\n' "$*"; }
erreur(){ printf '\033[1;31mERREUR : %s\033[0m\n' "$*" >&2; exit 1; }

# Pose une question si on est dans un terminal, sinon prend la variable d'env.
# Usage : demander NOM_VARIABLE "Question" [secret]
demander() {
  local var="$1" question="$2" secret="${3:-}" reponse=""
  if [[ -n "${!var:-}" ]]; then return 0; fi          # déjà fourni par l'environnement
  if [[ ! -t 0 ]]; then printf -v "$var" '%s' ""; return 0; fi
  if [[ "$secret" == secret ]]; then
    read -r -s -p "    $question : " reponse; echo   # -s : n'affiche pas ce qu'on tape
  else
    read -r -p "    $question : " reponse
  fi
  printf -v "$var" '%s' "$reponse"
}

# Lit une valeur KEY=valeur dans un fichier .env existant (pour ne pas reposer la question)
lire_env() {
  if [[ -f "$1" ]]; then sed -n "s/^$2=//p" "$1" | head -n1; fi
}

# =============================================================================
# 1. Vérifications
# =============================================================================
etape "1/7 Vérification du système"
[[ $EUID -eq 0 ]] || erreur "lance le script avec sudo : sudo ./install.sh"
# shellcheck source=/dev/null
. /etc/os-release
case "${ID:-}" in
  debian|ubuntu) info "Système : $PRETTY_NAME" ;;
  *) erreur "système non pris en charge ($PRETTY_NAME). Il faut Debian ou Ubuntu." ;;
esac
# L'utilisateur humain qui a lancé sudo : il doit garder son accès SSH
ADMIN_USER="${SUDO_USER:-root}"
info "Utilisateur administrateur : $ADMIN_USER"

# --- Type de machine : VPS loué ou vrai PC à la maison ? ---
# systemd-detect-virt répond "kvm", "vmware"... dans une machine virtuelle (VPS),
# et "none" (code de retour 1) sur un vrai ordinateur.
if systemd-detect-virt -q; then
  SERVER_TYPE=vps
else
  SERVER_TYPE=homelab
  info "Vrai ordinateur détecté : réglages « serveur maison » activés"
  info "(pas de mise en veille, écran fermé ignoré, surveillance des disques)."
fi

# =============================================================================
# 2. Outils : git, Python, Ansible
# =============================================================================
etape "2/7 Installation des outils (git, Python, Ansible)"
if [[ ! -x "$VENV/bin/ansible-playbook" ]]; then
  export DEBIAN_FRONTEND=noninteractive
  apt-get update -qq
  apt-get install -y -qq git python3 python3-venv rsync curl ca-certificates jq openssl >/dev/null
  # Ansible dans un environnement Python à part : ne touche pas au Python du système
  python3 -m venv "$VENV"
  "$VENV/bin/pip" install -q --upgrade pip
  # ansible-core 2.18 demande Python >= 3.11 ; Ubuntu 22.04 n'a que 3.10 -> 2.17
  if python3 -c 'import sys; sys.exit(sys.version_info < (3, 11))'; then
    "$VENV/bin/pip" install -q "ansible-core==2.18.*"
  else
    "$VENV/bin/pip" install -q "ansible-core==2.17.*"
  fi
fi
# Collections Ansible (ufw, docker, ...) : installées ou mises à jour si requirements.yml change
"$VENV/bin/ansible-galaxy" collection install -r "$REPO_DIR/ansible/requirements.yml" >/dev/null
info "Ansible prêt : $("$VENV/bin/ansible" --version | head -n1)"

mkdir -p "$SECRETS_DIR/stack" "$SECRETS_DIR/apps"
chmod 700 "$CONF_DIR" "$SECRETS_DIR"   # Need to know : root seulement

if [[ "$MODE" == install ]]; then
  # ===========================================================================
  # 3. Tailscale : le réseau privé (Zero Trust)
  # ===========================================================================
  etape "3/7 Réseau privé Tailscale"
  if ! command -v tailscale >/dev/null; then
    # Script officiel de Tailscale : ajoute leur dépôt apt signé puis installe le paquet
    curl -fsSL https://tailscale.com/install.sh | sh >/dev/null
  fi
  systemctl enable --now tailscaled >/dev/null

  if [[ "$(tailscale status --json 2>/dev/null | jq -r .BackendState)" != Running ]]; then
    info "Le serveur n'est pas encore dans ton réseau Tailscale."
    info "Option A : colle une clé d'enregistrement (console Tailscale > Settings > Keys)."
    info "Option B : laisse vide, un lien s'affichera, ouvre-le sur ton PC pour approuver."
    demander TS_AUTHKEY "Clé Tailscale (tskey-auth-..., vide = lien)" secret
    if [[ -n "${TS_AUTHKEY:-}" ]]; then
      tailscale up --authkey="$TS_AUTHKEY" --hostname=vps --ssh=false
    else
      tailscale up --hostname=vps --ssh=false
    fi
  fi
  TAILNET_DOMAIN="$(tailscale status --json | jq -r '.MagicDNSSuffix // empty')"
  [[ -n "$TAILNET_DOMAIN" ]] || erreur "impossible de lire le nom du réseau Tailscale (MagicDNS activé ?)"
  # Nom complet du serveur dans le réseau (ex. vps.tail1234.ts.net), sans le point final
  SERVER_FQDN="$(tailscale status --json | jq -r '.Self.DNSName' | sed 's/\.$//')"
  info "Réseau Tailscale : $TAILNET_DOMAIN (serveur : $SERVER_FQDN)"
  alerte "Dans la console Tailscale, onglet DNS : active MagicDNS et « HTTPS Certificates »."

  # ===========================================================================
  # 4. Questions et secrets (rangés dans /etc/infra, jamais dans Git)
  # ===========================================================================
  etape "4/7 Réglages et secrets"
  HERMES_ENV="$SECRETS_DIR/stack/hermes.env"
  TSD_ENV="$SECRETS_DIR/stack/tsdproxy.env"

  # On garde les réponses précédentes, sauf si --reconfigure
  if [[ "$RECONFIGURE" == false ]]; then
    : "${TELEGRAM_BOT_TOKEN:=$(lire_env "$HERMES_ENV" TELEGRAM_BOT_TOKEN)}"
    : "${TELEGRAM_ALLOWED_USERS:=$(lire_env "$HERMES_ENV" TELEGRAM_ALLOWED_USERS)}"
    : "${GITHUB_TOKEN:=$(lire_env "$HERMES_ENV" GITHUB_TOKEN)}"
    : "${TSDPROXY_AUTHKEY:=$(lire_env "$TSD_ENV" TSDPROXY_AUTHKEY)}"
  fi
  DASH_PASSWORD="$(lire_env "$HERMES_ENV" HERMES_DASHBOARD_BASIC_AUTH_PASSWORD)"
  DASH_SECRET="$(lire_env "$HERMES_ENV" HERMES_DASHBOARD_BASIC_AUTH_SECRET)"

  info "Tout est facultatif : Entrée pour passer, relance avec --reconfigure pour changer."
  info "Telegram : crée un bot avec @BotFather, ton identifiant est donné par @userinfobot."
  demander TELEGRAM_BOT_TOKEN "Jeton du bot Telegram" secret
  demander TELEGRAM_ALLOWED_USERS "Ton identifiant Telegram (chiffres)"
  info "GitHub : jeton du compte robot d'Hermes, scope « repo » seulement (voir README)."
  demander GITHUB_TOKEN "Jeton GitHub du robot" secret
  info "TSDProxy : clé Tailscale réutilisable, étiquette tag:apps. Donne une adresse"
  info "https://<appli>.$TAILNET_DOMAIN à chaque appli. Sans elle, seul le serveur a une adresse."
  demander TSDPROXY_AUTHKEY "Clé Tailscale pour les applis (vide = plus tard)" secret

  # Mot de passe du tableau de bord d'Hermes : généré une fois, aléatoire
  [[ -n "$DASH_PASSWORD" ]] || DASH_PASSWORD="$(openssl rand -base64 18 | tr -d '/+=')"
  [[ -n "$DASH_SECRET" ]]   || DASH_SECRET="$(openssl rand -hex 32)"

  # Écriture des secrets : umask 077 = fichiers créés en 600 (root seul)
  (
    umask 077
    cat > "$HERMES_ENV" <<EOF
# Secrets d'Hermes, écrits par install.sh. Ne jamais committer ce fichier.
TELEGRAM_BOT_TOKEN=${TELEGRAM_BOT_TOKEN:-}
TELEGRAM_ALLOWED_USERS=${TELEGRAM_ALLOWED_USERS:-}
GITHUB_TOKEN=${GITHUB_TOKEN:-}
HERMES_DASHBOARD_BASIC_AUTH_USERNAME=admin
HERMES_DASHBOARD_BASIC_AUTH_PASSWORD=$DASH_PASSWORD
HERMES_DASHBOARD_BASIC_AUTH_SECRET=$DASH_SECRET
EOF
    if [[ -n "${TSDPROXY_AUTHKEY:-}" ]]; then
      printf 'TSDPROXY_AUTHKEY=%s\n' "$TSDPROXY_AUTHKEY" > "$TSD_ENV"
    fi
  )

  # --- Accès SSH : ne jamais s'enfermer dehors ---
  ADMIN_HOME="$(getent passwd "$ADMIN_USER" | cut -d: -f6)"
  SSH_PASSWORD_AUTH=false
  if [[ ! -s "$ADMIN_HOME/.ssh/authorized_keys" ]]; then
    SSH_PASSWORD_AUTH=true
    alerte "$ADMIN_USER n'a pas de clé SSH : la connexion par mot de passe reste autorisée."
    alerte "Ajoute ta clé (ssh-copy-id) puis relance : elle sera alors désactivée."
  fi

  CLOSE_PUBLIC_SSH="${CLOSE_PUBLIC_SSH:-}"
  if [[ -z "$CLOSE_PUBLIC_SSH" && -f "$VARS_FILE" && "$RECONFIGURE" == false ]]; then
    grep -q '^base_ssh_public_open: false' "$VARS_FILE" && CLOSE_PUBLIC_SSH=oui || CLOSE_PUBLIC_SSH=non
  fi
  if [[ -z "$CLOSE_PUBLIC_SSH" ]]; then
    if [[ "$SERVER_TYPE" == homelab ]]; then
      info "À la maison, « public » veut dire : depuis ton réseau local (la box ne laisse"
      info "rien entrer depuis Internet). Le fermer reste plus sûr (Zero Trust)."
    fi
    info "Fermer le SSH public = on ne peut plus se connecter que par Tailscale"
    info "(ssh $ADMIN_USER@$SERVER_FQDN depuis ton PC connecté à Tailscale). Plus sûr."
    info "Conseil : réponds « non » la première fois, teste ssh $ADMIN_USER@$SERVER_FQDN, puis relance."
    demander CLOSE_PUBLIC_SSH "Fermer le port SSH public ? (oui/non)"
  fi
  [[ "$CLOSE_PUBLIC_SSH" == oui ]] && SSH_OPEN=false || SSH_OPEN=true

  # Réglages locaux, lus par Ansible avec -e @fichier (ils écrasent group_vars)
  cat > "$VARS_FILE" <<EOF
# Écrit par install.sh le $(date '+%F %T'). Réglages propres à CE serveur.
infra_mode: local
server_type: $SERVER_TYPE
infra_repo_dir: $REPO_DIR
infra_admin_user: $ADMIN_USER
tailnet_domain: $TAILNET_DOMAIN
server_fqdn: $SERVER_FQDN
base_ssh_public_open: $SSH_OPEN
ssh_password_auth: $SSH_PASSWORD_AUTH
EOF
  chmod 600 "$VARS_FILE"
fi

[[ -f "$VARS_FILE" ]] || erreur "pas encore installé : lance d'abord sudo ./install.sh"

# =============================================================================
# 5. Ansible : l'état voulu du serveur (le même playbook que le pipeline GitHub)
# =============================================================================
etape "5/7 Application de la configuration (Ansible, 5 à 10 minutes la 1re fois)"
cd "$REPO_DIR/ansible"
ANSIBLE_CONFIG="$REPO_DIR/ansible/ansible.cfg" \
  "$VENV/bin/ansible-playbook" -i inventory-local.yml site.yml -e "@$VARS_FILE"

[[ "$MODE" == apply ]] && exit 0

# =============================================================================
# 6. Connexion de Claude Code (abonnement) dans le conteneur d'Hermes
# =============================================================================
etape "6/7 Connexion de Claude à Hermes"
# Commande lancée dans le conteneur, en tant qu'utilisateur hermes (UID 10000)
# Usage : claude_dans_hermes [-it] <arguments de claude...>
claude_dans_hermes() {
  local opts=()
  if [[ "${1:-}" == -it ]]; then opts=(-it); shift; fi   # -it = terminal interactif (pour le login)
  docker exec "${opts[@]}" -u 10000 -e CLAUDE_CONFIG_DIR=/opt/data/claude -e HOME=/opt/data hermes claude "$@"
}
if claude_dans_hermes auth status >/dev/null 2>&1; then
  info "Claude est déjà connecté."
elif [[ -t 0 ]]; then
  info "Un lien va s'afficher : ouvre-le sur ton PC, connecte-toi avec ton compte Claude,"
  info "puis recopie ici le code affiché."
  claude_dans_hermes -it auth login || alerte "Connexion non terminée. Pour réessayer : sudo ./scripts/connecter-claude.sh"
else
  alerte "Pas de terminal : connecte Claude plus tard avec sudo ./scripts/connecter-claude.sh"
fi

# =============================================================================
# 7. Résumé
# =============================================================================
etape "7/7 C'est prêt"
SERVER_FQDN="$(sed -n 's/^server_fqdn: //p' "$VARS_FILE")"
cat <<EOF

    Depuis un appareil connecté à ton réseau Tailscale :

      Tableau de bord (toutes les applis) : https://$SERVER_FQDN
      Hermes (interface web)              : https://$SERVER_FQDN:8443
      Logs des conteneurs (Dozzle)        : https://$SERVER_FQDN:10000

    Identifiant de l'interface d'Hermes : admin
    Mot de passe : sudo grep PASSWORD $SECRETS_DIR/stack/hermes.env

    Mises à jour : fusionne une PR dans main sur GitHub, puis clique sur « Synchroniser »
    dans le tableau de bord (journal : journalctl -u infra-sync).

EOF
