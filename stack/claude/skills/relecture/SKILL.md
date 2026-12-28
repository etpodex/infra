---
name: relecture
description: Méthode pour relire un changement avant de le rendre. À lire avant d'annoncer « fini » pour du code, une configuration ou un script, et par l'agent qui relit un git diff.
---

# Relecture

Le but : trouver ce qui casse avant ethan. Celui qui a écrit le code voit ce qu'il voulait faire, pas ce
qu'il a fait.

## 1. Qui relit

- **Changement du dépôt** : suis la section 5 d'`AGENTS.md` (un agent sans contexte, deux passages au plus).
- **Changement sur le serveur seulement** : relis toi-même avec la liste ci-dessous. Demande un agent
  seulement si une erreur peut perdre des données ou couper l'accès : l'abonnement est partagé avec Hermes.

## 2. Quoi chercher

- **La demande** : relis la ligne d'ethan mot à mot. Tout y est, et rien de plus ?
- **Les cas limites** : vide, deux fois de suite, texte étrange, fichier absent, réseau coupé, redémarrage.
- **Les voisins** : cherche tout ce qui utilise ce que tu as changé (`grep -rn`).
- **La sécurité** : secret, droit ou port en plus. Au moindre doute, ouvre la fiche `securite`.
- **Les données** : quelque chose peut-il être effacé ou écrasé ? La sauvegarde le contient-elle ?

## 3. Écrire un constat

- Une gravité : `BLOQUANT` (fuite, perte, panne), `MAJEUR` (ne marche pas dans un cas courant), `MINEUR`.
- Un scénario concret : « si…, alors… ». Sans scénario, ce n'est pas un constat.
- Le correctif le plus petit. « Aucun constat » est une bonne réponse.

## 4. Vérifier

- Relance l'essai qui prouve chaque correction. N'affaiblis jamais un test pour qu'il passe.
- Écris ce que tu n'as pas pu vérifier.

## Ajouts d'ethan

<!-- Écris ici tes propres règles, une par ligne. Elles passent avant le reste de cette fiche. -->
