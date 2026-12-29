# L'atelier : l'image de Paperclip, avec en plus une porte d'entrée SSH. Construite par Ansible sur le serveur.
# Partir de la même image ne prend presque pas de place en plus, et elle contient déjà les outils des IA.
# À changer en même temps que la version dans compose.yaml.
FROM ghcr.io/paperclipai/paperclip:2026.1221.0@sha256:44a97d91f39f463c365e251a331a5a0f31e69c098ecebaeda621f3494bb52470
USER root
RUN apt-get update \
 && apt-get install -y --no-install-recommends openssh-server \
 && rm -rf /var/lib/apt/lists/* /etc/ssh/ssh_host_*
# Dans l'image, et non montée : si ce fichier change, le conteneur est refait avec
COPY sshd_config /etc/ssh/atelier.conf
USER node
