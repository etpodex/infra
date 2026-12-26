# Image du bouton de synchronisation : Python et quatre fichiers, rien d'autre à installer.
# Construite sur le serveur par le rôle "stack". Les fichiers sont copiés dans l'image :
# s'ils changent, l'image change, donc le conteneur est recréé.
FROM python:3.13.18-alpine
COPY serveur.py /app/
COPY site/ /app/site/
CMD ["python", "-u", "/app/serveur.py"]
