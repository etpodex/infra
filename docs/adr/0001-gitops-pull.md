# ADR 0001 : le serveur vient chercher ses changements sur GitHub

- **Statut** : Approuvé
- **Date** : 2026-12-23
- **Fichiers concernés** : `install.sh`, `scripts/infra-sync.sh`, `ansible/roles/autosync/`

## Contexte

Le serveur doit pouvoir être reconstruit depuis Git et se mettre à jour sans intervention.
Il est à la maison, derrière une box, sans adresse publique.

## Options envisagées

1. **GitHub pousse** (`deploy.yml`) : immédiat, mais il faut une clé SSH, une clé de chiffrement et
   un accès au réseau privé dans GitHub.
2. **Le serveur tire** (`infra-sync`) : aucun accès entrant ni secret dans GitHub, avec jusqu'à
   5 minutes d'attente.

## Décision

Option 2. Un minuteur compare `main` toutes les 5 minutes et applique avec `install.sh --apply`.
L'option 1 reste dans le dépôt, désactivée tant que `DEPLOY_MODE` ne vaut pas `ci`.

## Conséquences

- **Positives** : rien à ouvrir, et une seule façon de modifier le serveur.
- **Négatives** : tout ce qui entre dans `main` s'exécute en root, donc `main` doit être protégée.
  Une version cassée est réessayée sans fin et sans alerte.
