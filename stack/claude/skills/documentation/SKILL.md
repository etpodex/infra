---
name: documentation
description: Méthode pour écrire ou mettre à jour une doc, un README, une ADR, un commentaire de code ou une explication pour ethan. À lire aussi après tout changement de code expliqué dans docs/manuel.
---

# Documentation

Le but : ethan comprend sans aide. Il apprend, et il lit souvent sur son téléphone.

## 1. Expliquer à ethan

- **Dans cet ordre** : le nom du fichier, son rôle global, le moment où il est lancé, puis le contenu.
- Dis d'abord la nature d'un bloc (définition de fonction, appel, boucle, condition), puis ce qu'il fait.
- Un mot technique est expliqué la première fois. Un exemple concret suivi de bout en bout vaut mieux
  qu'un tableau abstrait.
- Phrases courtes. Le résultat d'abord. Ne répète pas ce que le code dit déjà.

## 2. Où écrire

| Quoi | Où |
| --- | --- |
| Expliquer du code | `docs/manuel/` |
| Garder une décision et sa raison | `docs/adr/`, à partir de `0000-modele.md` |
| Se servir du serveur | `README.md` |
| Un « pourquoi » qui ne se devine pas | un commentaire, une ligne |

## 3. Mettre à jour le manuel

- Dans `docs/manuel/*.md`, une ligne `@@ fichier début fin` affiche le vrai code : corrige ses numéros.
- Fichier ajouté, renommé ou retiré : sa ligne dans `fichiers.md` (ce qu'il fait, quand il sert).
- Droit, clé, port ou réseau changé : `droits.md`, `cles.md` ou `portes.md`.
- Nouvelle page : ajoute-la dans `ONGLETS`, en haut de `construire.py`. Lien vers un code : `#code:chemin/du/fichier`.
- Sous un bloc : **Effet**, **À la main**, **Vérifier**, **À savoir**. Seulement ceux qui sont utiles.
- Lance `python3 docs/manuel/construire.py`. Il signale les lignes de code que rien n'explique, les fichiers
  absents de `fichiers.md`, et refuse un lien mort.

## 4. Vérifier

- Chaque commande écrite a été lancée, chaque lien ouvert, chaque chemin existe.
- Aucun secret, aucune donnée personnelle : le dépôt est public.

## Ajouts d'ethan

<!-- Écris ici tes propres règles, une par ligne. Elles passent avant le reste de cette fiche. -->
