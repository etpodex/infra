---
name: accessibilite
description: Méthode pour les interfaces (page web, appli, tableau de bord, schéma). À lire avant de créer ou de modifier ce qu'ethan voit à l'écran, sur téléphone ou sur PC. Couvre contraste, daltonisme, clavier et esthétique.
---

# Accessibilité et interface

Le but : lisible et utilisable par tous, joli dès la première version. Référence : WCAG 2.2, niveau AA.

## 1. Règles

- **Contraste** : 4,5 pour 1 pour le texte, 3 pour 1 pour un grand titre, une icône ou le bord d'un champ.
  Calcule-le, en thème clair et en thème sombre.
- **Daltonisme** : jamais une information donnée par la couleur seule. Ajoute un mot ou une icône.
  Évite d'opposer rouge et vert.
- **Clavier** : tout se fait avec Tab, Entrée et Échap. L'élément choisi est entouré, et le reste après une mise à jour.
- **Doigt** : boutons d'environ 44 px, jamais moins de 24 px.
- **Mots** : un vrai texte sur chaque bouton. Une icône seule a un `aria-label`.
- **États** : prévois vide, en chargement, erreur et injoignable. Une erreur dit quoi faire.

## 2. Même style partout

- Reprends les couleurs, espacements et arrondis déjà utilisés dans `apps/taches/site/style.css`.
- Peu d'éléments à l'écran, une seule action principale, des phrases courtes en français simple.

## 3. Vérifier

- Regarde la page en vrai : téléphone, PC, 320 px de large, clair et sombre. Pas de défilement horizontal.
- Fais tout le parcours au clavier, sans souris.
- Regarde-la en niveaux de gris : comprend-on encore tout ?
- Si tu n'as pas pu l'ouvrir dans un navigateur, dis-le.

## 4. Prendre des captures

- Seule méthode : `bash ~/.claude/skills/accessibilite/capture.sh <réseau> <url> <dossier>`. Elle donne
  `pc.png`, `tel.png` et `etroit.png`, et signale une page plus large que l'écran. Regarde les images.
- `<réseau>` : un réseau Docker de la page visée (`sudo docker inspect <conteneur>`). Le premier lancement
  télécharge l'image Chrome (833 Mo) : garde-la ensuite.
- Jamais Chromium sur le serveur lui-même, ni l'image Playwright (3,4 Go) : ethan les a fait retirer.
- Homepage refuse un nom inconnu (« Host validation failed ») : vise une adresse qu'il accepte.

## Ajouts d'ethan

<!-- Écris ici tes propres règles, une par ligne. Elles passent avant le reste de cette fiche. -->
