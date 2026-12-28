# Carte du dépôt et des applis

Le plan d'ensemble : où est rangé chaque fichier, et ce qui tourne sur le serveur.

## L'arborescence

```text
infra/
├── install.sh           installation du serveur
├── README.md
├── AGENTS.md            règles communes à tous les agents
├── CLAUDE.md            les mêmes, plus celles propres à Claude
├── .github/pull_request_template.md
├── .github/verifier-hermes.py  ce qu'Hermes peut fusionner
├── .github/workflows/   vérifications
│   └── check.yml
├── ansible/             configuration du serveur
│   ├── installer.yml    la liste des étapes : commence ici
│   ├── reglages.yml     ce que tu peux changer
│   ├── redemarrages.yml
│   ├── modules.yml
│   ├── serveur/         la machine : système, pare-feu, veille, sauvegarde, Claude
│   ├── conteneurs/      Docker : installer, copier, lancer
│   ├── hermes/          l'agent : configuration, extensions
│   └── acces/           adresses web et bouton « Synchroniser »
├── stack/               services de base
│   ├── dashboard/       le tableau de bord, avec son bouton « Synchroniser »
│   ├── claude/          Claude sur le serveur : file de tâches, consignes, limites, fiches de méthode
│   ├── hermes/
│   └── paperclip/       le bureau des agents, sa base et le faux agent
├── apps/                tes applis (un dossier chacune)
│   ├── doc/
│   ├── taches/
│   └── modele.yaml      à copier pour créer une appli, jamais lancé
├── scripts/             mise à jour, sauvegarde, connexion Claude, désinstallation
├── tailscale/           règles d'accès au réseau privé
└── docs/                les textes de cette doc
    ├── adr/             décisions d'architecture
    └── manuel/
```

## Tes applis (dossier apps)

| Conteneur | À quoi il sert | Adresse privée |
| --- | --- | --- |
| `doc-du-code` | Cette page | `https://<serveur>:8444` |
| `taches` | Ta todo list : cocher une ligne la confie à Claude ou à Hermes | `https://<serveur>:8443/taches/` |

## Les services de base (dossier stack)

| Conteneur | À quoi il sert | Adresse privée |
| --- | --- | --- |
| `bouton-synchroniser` | Installer ce qui attend dans `main` | dans Homepage |
| `tableau-de-bord` | Homepage, en deux pages : les applis, et le code | `https://<serveur>` |
| `hermes` | L'agent (interface web) | `https://<serveur>:8443` |
| `paperclip` | Le bureau des agents : tâches, consignes et droits de chacun | `https://<serveur>:8445` |
| `paperclip-base` | La base de données de Paperclip | aucune |
| `journaux` | Dozzle : les journaux des conteneurs | `https://<serveur>:10000` |
| `filtre-docker` | Accès à Docker en lecture seule | aucune |
