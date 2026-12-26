@AGENTS.md

# En plus, pour Claude

- Relecture (section 5) : un seul sous-agent, contexte vierge, deux passages au plus. L'abonnement
  Claude est partagé avec Hermes.
- ethan autorise la fusion de tes PR `[PAS D'IMPACT ADR]` quand `check.yml` est vert et que la
  relecture ne laisse aucun `BLOQUANT` ni `MAJEUR`. Fusionne le commit relu et lui seul (paramètre
  `sha` de l'API) : un commit ajouté entre-temps ne passerait par aucune relecture. Les deux autres statuts attendent son accord.
