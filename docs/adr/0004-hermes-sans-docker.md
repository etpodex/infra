# ADR 0004 : Hermes propose, il ne déploie pas

- **Statut** : Approuvé (modifie la version approuvée du 2026-12-03, où Hermes ne fusionnait jamais)
- **Date** : 2026-12-28
- **Fichiers concernés** : `stack/hermes/`, `.github/workflows/check.yml`, `.github/verifier-hermes.py`

## Contexte

Hermes lit le web et exécute des commandes. Un texte piégé peut chercher à le détourner. L'accès à
Docker lui donnerait l'équivalent de root sur le serveur.

ethan veut aussi tout demander depuis Hermes, fusions comprises, sans passer par Claude Code.

## Options envisagées

1. **Donner Docker à Hermes** : il agit seul et vite, mais une erreur ou un détournement touche tout.
2. **Passer par une pull request, sans jamais fusionner** : chaque changement est relu, mais ethan fait
   chaque fusion lui-même.
3. **Passer par une pull request, et fusionner les applis et la doc** : seul ce qui touche au système
   attend ethan.

## Décision

Option 3. Hermes n'a pas de socket Docker. Il travaille sur une branche et ouvre une PR, avec un compte
robot dont le jeton n'a pas le droit `workflow`. Il peut proposer un changement partout dans le dépôt.

- **Applis et doc** : il fusionne après le « oui » d'ethan pour cette PR.
- **Tout le reste** (système, services du socle, règles, ADR, appli Tâches) : ethan fusionne lui-même.
- **Une appli qui demande un droit dangereux** (`privileged`, dossier du serveur, port ouvert...) attend
  aussi ethan.

Le contrôle `accord-ethan` applique ces limites. Il devient rouge quand la PR attend ethan, et la
protection de `main` empêche alors le compte robot de fusionner.

## Conséquences

- **Positives** : ethan pilote presque tout depuis Hermes. Rien ne s'installe sans son clic sur
  « Synchroniser ».
- **Négatives** : le « oui » pour une appli est une consigne donnée à Hermes, pas un blocage. Détourné, il
  pourrait fusionner une appli sans droit dangereux, ou une PR ouverte par Claude et encore en attente.
  Rien n'arriverait sur le serveur avant le clic : ethan regarde donc la liste des changements avant de cliquer.
- **Condition** : tout repose sur la protection de `main`. À activer **avant** de créer le jeton d'Hermes.
