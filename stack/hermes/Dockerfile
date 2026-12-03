# Image d'Hermes + Claude Code.
# Construite SUR le VPS par le rôle Ansible "stack" (docker compose build).
# Pourquoi une image maison : le plugin "Claude Subscription DirectSDK" pilote le
# vrai CLI Claude Code, qui doit donc être installé à côté d'Hermes.

# [À VÉRIFIER] figer la version d'Hermes (0.21.4 minimum pour le plugin DirectSDK)
ARG HERMES_VERSION=stable
FROM nousresearch/hermes-agent:${HERMES_VERSION}

# [À VÉRIFIER] figer la version de Claude Code testée
ARG CLAUDE_CODE_VERSION=latest

USER root

# Node.js (requis par Claude Code), git (pour cloner et pousser le dépôt infra)
# [À VÉRIFIER] l'image de base est-elle bien Debian/Ubuntu (apt-get) ?
RUN apt-get update \
 && apt-get install -y --no-install-recommends nodejs npm git ca-certificates \
 && rm -rf /var/lib/apt/lists/*

# Claude Code, le CLI officiel d'Anthropic, non modifié
RUN npm install -g "@anthropic-ai/claude-code@${CLAUDE_CODE_VERSION}" \
 && npm cache clean --force

# On redonne la main à l'utilisateur non root de l'image d'origine.
# [À VÉRIFIER] nom ou UID de cet utilisateur (docker run --rm nousresearch/hermes-agent id)
USER 1000
