# ADR 0005 : mêmes règles pour tous les agents

- **Statut** : Approuvé
- **Date** : 2026-12-26
- **Fichiers concernés** : `AGENTS.md`, `CLAUDE.md`, `docs/adr/`, `stack/hermes/SOUL.md`, `stack/hermes/skills/dev/SKILL.md`, `.github/`

## Contexte

Hermes et Claude modifient le même serveur, avec des consignes différentes et sans trace commune des
décisions. ethan a demandé d'appliquer partout les règles d'un autre projet : ne rien supposer, annoncer
l'impact sur l'architecture, faire relire par un agent sans contexte.

## Options envisagées

1. **Copier les règles pour chaque agent** : les copies finissent par se contredire.
2. **Un seul fichier, `AGENTS.md`** : Hermes et Claude le lisent, leurs fichiers propres n'ajoutent que
   leurs différences.

## Décision

Option 2, avec trois adaptations au serveur :

- une PR avec impact peut être préparée, mais elle attend l'accord d'ethan pour être fusionnée
  (sur une carte, Hermes demande même avant de coder : ethan n'est pas là pour l'arrêter) ;
- un seul relecteur au lieu de cinq agents spécialisés, car l'abonnement Claude est partagé ;
- `check.yml` contrôle le statut ADR et réserve `stack/`, `tailscale/` et les fichiers de règles.

## Conséquences

- **Positives** : les décisions sont écrites, et un oubli se voit dans la PR.
- **Négatives** : chaque PR demande un peu plus de temps et de jetons. Le contrôle vérifie que le statut
  est présent, pas qu'il est juste. Il ne bloque la fusion que si `main` est protégée.
