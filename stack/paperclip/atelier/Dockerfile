# L'atelier : l'image de Paperclip, avec en plus une porte d'entrée SSH. Construite par Ansible sur le serveur.
# Partir de la même image ne prend presque pas de place en plus, et elle contient déjà les outils des IA.
# La passerelle, l'envoi des notes et l'ouverture des PR s'en servent aussi : quatre conteneurs, une seule image.
# À changer en même temps que la version dans compose.yaml.
FROM ghcr.io/paperclipai/paperclip:2026.1221.0@sha256:44a97d91f39f463c365e251a331a5a0f31e69c098ecebaeda621f3494bb52470
USER root
RUN apt-get update \
 && apt-get install -y --no-install-recommends openssh-server git \
 && rm -rf /var/lib/apt/lists/* /etc/ssh/ssh_host_*
# Dans l'image, et non montés : si un de ces fichiers change, les conteneurs sont refaits avec
COPY sshd_config /etc/ssh/atelier.conf
COPY passerelle.mjs envoyer-notes.sh ouvrir-pr.mjs Accueil.md Tableau.base /opt/coffre/
USER node
