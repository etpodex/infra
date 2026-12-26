# ADR 0004 : Hermes propose, il ne déploie pas

- **Statut** : Approuvé
- **Date** : 2026-12-03
- **Fichiers concernés** : `stack/hermes/`, `.github/workflows/check.yml`

## Contexte

Hermes lit le web et exécute des commandes. Un texte piégé peut chercher à le détourner. L'accès à
Docker lui donnerait l'équivalent de root sur le serveur.

## Options envisagées

1. **Donner Docker à Hermes** : il agit seul et vite, mais une erreur ou un détournement touche tout.
2. **Passer par une pull request** : plus lent, mais chaque changement est visible et relu.

## Décision

Option 2. Hermes n'a pas de socket Docker. Il travaille sur une branche et ouvre une PR, avec un compte
robot dont le jeton n'a pas le droit `workflow`. Il ne fusionne jamais. `check.yml` refuse ses
changements dans les zones réservées, dont ses propres règles.

## Conséquences

- **Positives** : un détournement d'Hermes ne suffit pas à modifier le serveur.
- **Négatives** : il faut une relecture humaine. La protection n'est réelle que si `main` est protégée ;
  à faire **avant** de créer son jeton.
