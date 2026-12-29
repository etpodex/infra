# Le filtre Docker : l'image officielle, avec notre liste de demandes permises à la place de la sienne.
# Construite par Ansible, quand l'un des deux fichiers de ce dossier a changé.
# L'éditeur ne publie plus de numéro de version : « 3.4 » est reconstruite chaque semaine.
# L'empreinte (sha256) fige une image précise, vérifiée le 28/12/2026. Mise à jour : la changer.
FROM ghcr.io/tecnativa/docker-socket-proxy:3.4@sha256:4b1720d61e834edd1045a6ea10ed1695d86a61b9e84ea4a4fd07069298cc8fd2
COPY demandes-permises.cfg /usr/local/etc/haproxy/haproxy.cfg.template
