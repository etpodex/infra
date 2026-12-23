# Image d'Hermes + Claude Code.
# Construite SUR le serveur par le rôle Ansible "stack" (docker compose build).
# Pourquoi une image maison : le plugin "Claude Subscription DirectSDK" pilote le
# vrai CLI Claude Code, qui doit donc être installé à côté d'Hermes.
#
# Image officielle (doc Docker d'Hermes, déc. 2026) : Debian 13, Python, Node.js
# déjà inclus ; supervision par s6-overlay (/init) qui démarre en root puis passe
# les programmes sous l'utilisateur "hermes" (UID 10000).

# [À VÉRIFIER] figer une version précise (X.Y.Z) une fois le 1er déploiement validé
ARG HERMES_VERSION=stable
FROM nousresearch/hermes-agent:${HERMES_VERSION}

# Claude Code, le CLI officiel d'Anthropic, non modifié.
# Sonnet 5.5 demande Claude Code >= 2.1.284 : "latest" convient.
ARG CLAUDE_CODE_VERSION=latest

USER root

# git : pour cloner le dépôt infra et ouvrir des PR.
# Le dossier des commandes npm globales n'est pas dans le PATH de l'image
# ("claude: executable file not found") : on expose "claude" dans /usr/bin,
# visible par root comme par l'utilisateur hermes, puis on vérifie qu'il répond.
# Claude Code télécharge son vrai programme via un paquet "optionnel" par plateforme
# (@anthropic-ai/claude-code-linux-x64) que l'image n'installait pas : on force
# --include=optional, sinon il ne reste qu'un fichier provisoire ("exec format error").
# npm 12 bloque par défaut les scripts d'installation : --allow-scripts autorise
# UNIQUEMENT celui de Claude Code (moindre privilège), qui copie le vrai programme.
RUN apt-get update \
 && apt-get install -y --no-install-recommends git ca-certificates \
 && rm -rf /var/lib/apt/lists/* \
 && npm install -g --include=optional --allow-scripts=@anthropic-ai/claude-code "@anthropic-ai/claude-code@${CLAUDE_CODE_VERSION}" \
 && npm cache clean --force \
 && ln -sf "$(npm prefix -g)/bin/claude" /usr/bin/claude \
 && claude --version

# On NE change PAS d'utilisateur ici : s6 (/init) doit démarrer en root pour
# passer ensuite Hermes sous l'utilisateur hermes. Hermes ne tourne donc pas en root.
