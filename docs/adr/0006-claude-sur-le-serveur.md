# ADR 0006 : Claude administre le serveur, quand ethan coche

- **Statut** : Approuvé
- **Date** : 2026-12-27
- **Fichiers concernés** : `stack/claude/`, `ansible/serveur/claude.yml`, `ansible/serveur/sauvegarde.yml`, `ansible/reglages.yml`, `scripts/claude-serveur.sh`, `scripts/sauvegarder.sh`, `apps/taches/`

## Contexte

ethan construit son serveur. Il veut noter des tâches depuis son téléphone, choisir le moment où elles
partent, et qu'elles soient réalisées en son absence, y compris sur le système. Hermes ne le peut pas :
il n'a ni root ni Docker, et c'est voulu (ADR 0004). Claude, dans une conversation, n'a accès qu'à GitHub.

## Options envisagées

1. **Donner plus de droits à Hermes** : il lit le web en continu et démarre seul des tâches planifiées.
2. **Claude Code sur le serveur, sans droits** : sûr, mais ne peut ni installer ni réparer.
3. **Claude Code avec `sudo` et un contrôle automatique** : presque tout, avec un filtre.
4. **Claude Code avec `sudo`, sans contrôle** : rien n'arrête une erreur.

## Décision

Option 3, choisie par ethan le 27 décembre pour la phase de construction.

- **Rien ne part sans une case cochée.** Les lignes de Claude sont dans sa propre file, hors
  d'atteinte d'Hermes. Sinon un texte piégé lu par Hermes pourrait faire agir un administrateur, et
  l'ADR 0004 ne servirait plus à rien.
- **Chaque action est jugée** par le mode « auto » de Claude Code, avec les limites de
  `managed-settings.json`. Ce qui est refusé est montré à ethan, qui décide.
- **Une sauvegarde précède chaque nouvelle tâche.** Si elle échoue, la tâche ne démarre pas.
- **Les changements durables passent par Git**, comme les autres. Claude ne fusionne pas.
- **Compte à part** : `claude`, sans mot de passe ni SSH. Ses commandes `sudo` sont dans le journal.

Pour resserrer plus tard : `claude_administrateur: false` retire `sudo` (option 2),
`claude_sur_le_serveur: false` arrête le service. Pour couper tout de suite : `claude-serveur.sh couper`.

## Conséquences

- **Positives** : tout se pilote depuis une seule liste, et le serveur est enfin sauvegardé.
- **Négatives** : le contrôle automatique est un modèle, il peut se tromper. Avec `sudo`, Claude peut
  techniquement tout modifier, y compris ses limites et les sauvegardes : elles sont une consigne
  filtrée, pas un mur. Les sauvegardes sont sur le même disque. L'abonnement est partagé avec Hermes.
- **À surveiller** : les raccourcis pris pendant la construction sont notés dans la liste privée d'ethan, à
  reprendre avant de la terminer.
