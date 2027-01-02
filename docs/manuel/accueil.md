# Accueil

Tout ton serveur, expliqué. Choisis ce que tu cherches :

- [**Fichiers** Ce que fait chaque fichier, quand il est lancé, et son code expliqué](#fichiers)
- [**Droits et clés** Qui a le droit de faire quoi, où sont les clés, par où on entre](#droits)
- [**Apprendre** Les schémas à manipuler, les bases, les pièges et les exercices](#schemas)

## Comment ça marche, en cinq étapes

1. Un changement est proposé sur GitHub, dans une **PR** : une demande de modification que tu peux lire avant d'accepter.
2. Tu la fusionnes : elle entre dans la branche `main`, la version officielle.
3. Tu cliques sur **Synchroniser**, dans le tableau de bord.
4. Le serveur télécharge `main`, puis **Ansible** compare le serveur à ce qui est écrit et corrige les différences.
5. Les **conteneurs** qui ont changé redémarrent. Les autres ne bougent pas.

La règle qui en découle : **le dépôt décrit le serveur**. Un réglage fait à la main sera remplacé à la prochaine installation.

[Voir le trajet d'un clic en schéma](#schema-clic)

## Ce qui tourne

Chaque ligne est un conteneur : un programme enfermé dans sa boîte, avec seulement ce dont il a besoin.

| Conteneur | À quoi il sert | Adresse privée |
| --- | --- | --- |
| `tableau-de-bord` | La page d'accueil du serveur | `https://<serveur>` |
| `bouton-synchroniser` | Installer ce qui attend dans `main` | dans le tableau de bord |
| `taches` | Ta todo list : cocher une ligne la confie à Claude ou à Hermes | `https://<serveur>:8443/taches/` |
| `toeic` | Réviser le Reading du TOEIC. Ta progression te suit sur chaque appareil | `https://<serveur>:8446` |
| `hermes` | L'agent permanent, qui répond et propose des PR | `https://<serveur>:8443` |
| `paperclip` | Le bureau des agents : tâches, consignes et droits de chacun | `https://<serveur>:8445` |
| `paperclip-atelier` | La pièce isolée où travaillent les agents de Paperclip | aucune |
| `paperclip-passerelle` | La seule sortie des agents vers Internet, limitée à 12 sites | aucune |
| `paperclip-notes` | Envoie les notes des agents vers ton dépôt privé, pour Obsidian | aucune |
| `paperclip-pr` | Ouvre une PR avec le code validé par les juges | aucune |
| `paperclip-base` | La base de données de Paperclip | aucune |
| `doc-du-code` | Cette page | `https://<serveur>:8444` |
| `journaux` | Les journaux de tous les conteneurs | `https://<serveur>:10000` |
| `filtre-docker` | Laisse lire l'essentiel de Docker : ni commandes, ni mots de passe | aucune |

**Claude**, lui, n'est pas un conteneur : c'est un service installé directement sur le serveur.

## Je veux…

| Je veux… | J'ouvre |
| --- | --- |
| Savoir à quoi sert un fichier | [Tous les fichiers](#fichiers) |
| Savoir ce qu'un agent peut faire | [Qui peut faire quoi](#droits) |
| Changer ou couper une clé | [Les clés](#cles) |
| Savoir qui peut entrer | [Les portes](#portes) |
| Voir ce qui a changé | [Nouveautés](#nouveautes) |
| Ajouter une appli | [Le modèle d'appli](#code:apps/modele.yaml) |
