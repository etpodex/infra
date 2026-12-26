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
├── .github/workflows/   vérifications et déploiement
│   ├── bootstrap.yml
│   ├── check.yml
│   ├── deploy.yml
│   └── tailscale-acl.yml
├── ansible/             configuration du serveur
│   ├── site.yml
│   ├── bootstrap.yml
│   ├── group_vars/
│   └── roles/
│       ├── base/
│       ├── homelab/
│       ├── tailscale/
│       ├── docker/
│       ├── synchro/     service de synchronisation
│       └── stack/       lance les conteneurs
├── stack/               services de base
│   ├── bouton/          le bouton « Synchroniser »
│   ├── dashboard/
│   ├── hermes/
│   ├── traefik/
│   └── tsdproxy/
├── apps/                tes applis (un dossier chacune)
│   ├── doc/
│   ├── hello/
│   └── taches/
├── scripts/             mise à jour, secrets, désinstallation
├── secrets/             exemples et secrets chiffrés
├── tailscale/           règles d'accès au réseau privé
└── docs/                les textes de cette doc
    ├── adr/             décisions d'architecture
    └── manuel/
```

## Tes applis (dossier apps)

| Appli | À quoi elle sert | Adresse privée |
| --- | --- | --- |
| Doc du code | Cette page | `https://<serveur>:8444` |
| Tâches | Donner du travail à Hermes depuis le téléphone | `https://<serveur>:8443/taches/` |
| Hello | Appli de test, modèle à copier | `https://hello.<réseau>.ts.net` (avec TSDProxy) |

## Les services de base (dossier stack)

| Service | À quoi il sert | Adresse privée sans TSDProxy |
| --- | --- | --- |
| Bouton | Installer ce qui attend dans `main` | `https://<serveur>/sync/` |
| Homepage | Tableau de bord en deux pages : les applis, et le code | `https://<serveur>` |
| Hermes | L'agent (interface web) | `https://<serveur>:8443` |
| Dozzle | Journaux des conteneurs | `https://<serveur>:10000` |
| socket-proxy | Accès à Docker en lecture seule | aucune |
| TSDProxy | Une adresse privée par appli | aucune |
| Traefik | Applis publiques seulement | aucune |

Avec TSDProxy, Homepage, Hermes et Dozzle sont aussi joignables par `home`, `hermes` et `logs` suivis de `.<réseau>.ts.net`.
