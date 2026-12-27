# ADR 0001 : le serveur vient chercher ses changements sur GitHub

- **Statut** : Proposé pour un point (27 décembre 2026 : le bouton passe en haut à droite de la page Code, et la liste des changements s'ouvre au clic, avant le bouton « Installer »). Le reste est approuvé (26 décembre 2026 : un bouton remplace le minuteur ; 27 décembre : l'option 1 est retirée du dépôt, le code du bouton rejoint `stack/dashboard/`, et sa carte remplace la page plein écran)
- **Date** : 2026-12-23, modifiée le 2026-12-27
- **Fichiers concernés** : `install.sh`, `scripts/infra-sync.sh`, `ansible/10-bouton-synchroniser.yml`, `stack/dashboard/bouton/`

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

Option 2, avec un bouton. Une ligne en haut à droite de la page Code dit combien de
changements sont fusionnés et pas encore installés. Elle s'ouvre sur leur liste, et le bouton « Installer »
est dessous : on ne peut pas installer sans avoir ouvert la liste. Au clic sur « Installer », le
conteneur `bouton` écrit un fichier ; `infra-sync.path` (systemd) le voit et lance `infra-sync.sh`, qui
applique `main` avec `install.sh --apply`. Le conteneur n'a ni root, ni Docker, ni secret : il peut
sonner, pas choisir ce qui s'installe.

L'option 1 n'a jamais servi et compliquait tout Ansible. Elle est supprimée (`bootstrap.yml`, `deploy.yml`,
compte `deploy`, secrets chiffrés). L'historique Git la garde.

## Conséquences

- **Positives** : rien à ouvrir, une seule façon de modifier le serveur, et un accord humain avant
  chaque installation.
- **Négatives** : tout ce qui entre dans `main` s'exécute en root, donc `main` doit être protégée.
  Un correctif de sécurité attend le clic. Tout appareil du réseau Tailscale peut cliquer, mais le clic
  n'installe que `main`.
