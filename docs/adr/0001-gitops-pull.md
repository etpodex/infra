# ADR 0001 : le serveur vient chercher ses changements sur GitHub

- **Statut** : Approuvé (mise à jour du 26 décembre 2026 : un bouton remplace le minuteur)
- **Date** : 2026-12-23, modifiée le 2026-12-26
- **Fichiers concernés** : `install.sh`, `scripts/infra-sync.sh`, `ansible/roles/synchro/`, `stack/bouton/`

## Contexte

Le serveur doit pouvoir être reconstruit depuis Git et se mettre à jour sans tout refaire à la main.
Il est à la maison, derrière une box, sans adresse publique.

## Options envisagées

1. **GitHub pousse** (`deploy.yml`) : immédiat, mais il faut une clé SSH, une clé de chiffrement et
   un accès au réseau privé dans GitHub.
2. **Le serveur tire** (`infra-sync`) : aucun accès entrant ni secret dans GitHub.

Pour déclencher l'option 2 :

- **Un minuteur** (toutes les 5 minutes, du 23 au 26 décembre) : rien à faire, mais du code jamais relu
  s'installe seul.
- **Un bouton** sur le tableau de bord : ethan voit ce qui va changer et décide du moment.

## Décision

Option 2, avec un bouton. La page montre les changements fusionnés et pas encore installés. Au clic, le
conteneur `bouton` écrit un fichier ; `infra-sync.path` (systemd) le voit et lance `infra-sync.sh`, qui
applique `main` avec `install.sh --apply`. Le conteneur n'a ni root, ni Docker, ni secret : il peut
sonner, pas choisir ce qui s'installe.

L'option 1 reste dans le dépôt, désactivée tant que `DEPLOY_MODE` ne vaut pas `ci`.

## Conséquences

- **Positives** : rien à ouvrir, une seule façon de modifier le serveur, et un accord humain avant
  chaque installation.
- **Négatives** : tout ce qui entre dans `main` s'exécute en root, donc `main` doit être protégée.
  Un correctif de sécurité attend le clic. Tout appareil du réseau Tailscale peut cliquer, mais le clic
  n'installe que `main`.
