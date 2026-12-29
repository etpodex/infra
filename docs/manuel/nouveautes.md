# Nouveautés

Ce qui a été ajouté les **27 et 28 décembre 2026**, du plus visible au plus technique. Tout n'arrive sur le serveur qu'après ton clic sur « Installer ».

## En dix secondes

- **Claude travaille sur le serveur** : tu coches une ligne dans Tâches, il la fait.
- **Le tableau de bord s'appelle Nexus** : style néon, deux pages, et une carte de tes appareils.
- **Le serveur se nettoie seul** : ce que tu retires du dépôt disparaît aussi du serveur.

## Cette doc, refaite

- **Fichiers** : une ligne par fichier, avec ce qu'il fait et quand il sert. Un clic mène à son code expliqué.
- **Droits et clés** : qui peut faire quoi, où sont les clés et comment les changer, par où on entre.
- **Apprendre** : les schémas, les bases et les exercices.

## Ce que tu vois

| Nouveau | Où | Ce que ça change pour toi |
| --- | --- | --- |
| Deux pages | Tableau de bord | « Applis » pour tous les jours, « Code » pour l'administration et GitHub |
| Style néon « Nexus » | Tableau de bord | Le bouton « Installer » est en haut à droite sur PC, sous les onglets sur téléphone |
| Température, durée d'allumage, heure | Tableau de bord, en haut | L'état du PC d'un coup d'œil |
| Carte « Réseau Tailscale » | Page Applis | Quels appareils sont en ligne, et quand leur accès expire |
| Todo list | Appli Tâches | Écrire une ligne ne lance rien. La cocher la confie à Claude ou à Hermes |
| Onglets | Appli Tâches | Plusieurs listes, que tu peux renommer |
| Onze schémas à manipuler | Cette doc | [Comprendre en schémas](#schemas) sans lire de code |

## Claude sur le serveur

- **Avant chaque nouvelle tâche** : une sauvegarde. Si elle échoue, rien ne démarre.
- **Au moindre doute** : il te pose ses questions au lieu de choisir à ta place.
- **Tes règles** : cinq fiches de méthode (sécurité, architecture, accessibilité, documentation, relecture), que tu peux compléter.
- **Ta liste reste à toi** : il n'y ajoute plus de lignes. Hermes n'en ajoute que si tu le demandes.
- **Captures d'écran** : il peut photographier une page en trois tailles pour vérifier son travail.

Le détail : [Claude sur le serveur](#claude).

## Ménage et sécurité

| Nouveau | Pourquoi |
| --- | --- |
| Une appli retirée du dépôt voit son dossier effacé du serveur | Rien d'inutile ne traîne. Ses données dans `/srv/data` et son secret dans `/etc/infra/secrets` restent |
| Un secret supprimé voit aussi sa copie effacée | Un secret oublié est un risque |
| Un secret n'est copié que vers un service qui a un `compose.yaml` | *Need to Know* : seul celui qui en a besoin le reçoit |
| Le cache de construction de Docker est limité à 5 Go | Le disque ne se remplit plus en silence |
| `filtre-docker` refuse les demandes qui montrent un mot de passe | Le tableau de bord et les journaux ne voient que ce qu'ils affichent |
| `filtre-docker` est figé par son empreinte | L'image ne peut plus changer sans que tu le décides |
| Dozzle passe en v11, Homepage en v2.11 | Versions récentes. N'active pas « Dozzle Cloud » : tes journaux partiraient sur Internet |

## Le code, plus simple à lire

- **Ansible** : `installer.yml` donne l'ordre, et les étapes sont rangées dans quatre dossiers (`serveur/`, `conteneurs/`, `hermes/`, `acces/`).
- **Conteneurs** : des noms qui disent leur rôle, comme `tableau-de-bord` ou `journaux`.
- **Doc Ansible** : sous chaque bloc, son effet, la commande à la main et comment vérifier.
- **Retiré** : le déploiement par GitHub, Traefik et le workflow Tailscale, qui ne servaient pas.
