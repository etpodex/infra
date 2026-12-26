# Transformer un ancien PC en serveur

Ce guide remplace le VPS loué par **ton ancien PC**, chez toi. Le reste du dépôt
ne change pas : c'est le même `install.sh`, les mêmes conteneurs, le même GitOps.

> Analogie : un VPS, c'est un appartement meublé (l'hébergeur s'occupe de la
> chaudière). Ton PC, c'est ta maison : gratuit, mais c'est toi qui gères
> l'électricité, la panne de courant et le disque qui vieillit.

## VPS ou PC à la maison ?

| | VPS (OVHcloud VPS-2) | Ancien PC |
| --- | --- | --- |
| Prix | ≈ 8,65 €/mois | 0 € + électricité (voir ci-dessous) |
| Puissance | 4 vCores / 8 Go | souvent plus (RAM, disque) |
| Disponibilité | 99,9 %, électricité secourue | coupures de courant, box qui redémarre |
| Accès depuis l'extérieur | IP publique | **aucune ouverture de port** : Tailscale traverse la box |
| Sécurité physique | datacenter | n'importe qui chez toi peut le toucher |

**Électricité** (≈ 0,20 €/kWh, tarif bleu 2026) : un PC fixe qui consomme 40 W au repos
coûte ≈ 40 W × 730 h = 29 kWh ≈ **6 €/mois** ; un portable à 10 W ≈ **1,50 €/mois**.
Un wattmètre à prise (≈ 10 €) donne le chiffre réel.

**Pourquoi rien n'est exposé sur Internet** : la box fait du NAT (elle refuse tout ce
qui arrive de l'extérieur et qu'elle n'a pas demandé). Tailscale crée un tunnel
chiffré *sortant* vers tes appareils : on n'ouvre **aucun port** sur la box.
C'est du **Zero Trust** : seuls tes appareils, authentifiés, voient le serveur.

## Prérequis matériels

- **Processeur 64 bits** (x86-64 ou ARM64), **4 Go de RAM minimum** (8 Go conseillés :
  Hermes + Claude Code + tableau de bord en utilisent ≈ 2 à 3 Go).
- **Disque** : 64 Go minimum, SSD fortement conseillé (un vieux disque dur est lent et
  fragile ; `smartd` surveille sa santé une fois installé).
- **Câble Ethernet** vers la box : le Wi-Fi marche, mais coupe plus souvent.
- Une **clé USB de 4 Go ou plus** (elle sera effacée).

## Étape 0 : sauvegarder

La réinstallation **efface tout le disque**. Copie avant ce que tu veux garder
(documents, photos, mots de passe du navigateur, clés de licence).

## Étape 1 : créer la clé USB d'installation (sur ton PC Windows)

1. Télécharge l'image **Debian 13 « netinst » amd64** sur
   [debian.org/download](https://www.debian.org/download) (≈ 800 Mo, version 13.8 en décembre 2026).
2. Vérifie qu'elle n'a pas été modifiée : dans PowerShell,
   `Get-FileHash .\debian-13.*-amd64-netinst.iso -Algorithm SHA256`, puis compare
   avec le fichier `SHA256SUMS` du même dossier sur debian.org.
3. Écris-la sur la clé avec [Rufus](https://rufus.ie) : choisir la clé, l'ISO, mode
   **DD** si Rufus le demande, puis *Démarrer*.

## Étape 2 : régler le BIOS/UEFI de l'ancien PC

Au démarrage, touche **F2**, **Suppr**, **F10** ou **Échap** selon la marque. Réglages à chercher :

| Réglage | Valeur | Pourquoi |
| --- | --- | --- |
| *Restore on AC Power Loss* / *After Power Failure* | **Power On** | redémarre tout seul après une coupure de courant |
| *Boot order* | clé USB d'abord (le temps de l'installation) | |
| *Secure Boot* | peut rester activé | Debian est signé |
| *Virtualization (VT-x / AMD-V)* | activé | utile plus tard pour certaines applis |
| *Wake on LAN* | activé (facultatif) | rallumer le PC à distance |

Sur un **portable** : laisse-le branché en permanence. La batterie sert d'onduleur
(elle tient pendant les micro-coupures). Si le BIOS propose une limite de charge (60 à 80 %),
active-la : une batterie toujours à 100 % gonfle avec le temps.

### Cas particulier : Microsoft Surface (ex. Surface Laptop 4)

- **Entrer dans l'UEFI** : PC éteint, maintenir **Volume +** puis appuyer sur le bouton
  d'alimentation. **Démarrer sur la clé USB** : maintenir **Volume -** au démarrage.
- **Secure Boot** : dans *Security*, choisir **« Microsoft & 3rd party CA »**, sinon Debian
  ne démarre pas.
- **Limite de batterie** : dans *Boot configuration*, activer **Battery Limit** (charge
  bloquée à 50 %). Indispensable pour un portable branché 24 h/24. Mets d'abord le
  firmware à jour via Windows Update : les anciennes versions ignoraient ce réglage.
- **Pas de réglage « Power On after AC loss »** sur Surface : après une coupure, la
  batterie tient. Si elle se vide complètement, il faudra appuyer sur le bouton.
- **Clavier intégré** : il passe par une puce Surface que le noyau ne charge pas toujours
  au tout début du démarrage. Teste-le dans le menu de l'installeur : s'il ne répond pas,
  il faut un **clavier USB** le temps de l'installation. Une fois Debian installé, il
  fonctionne. Pas de chiffrement LUKS sans clavier USB branché en permanence.
- **Pas de port Ethernet** : un **adaptateur USB-C ou USB-A vers Ethernet** (≈ 15 €) est
  conseillé. Le Wi-Fi Intel fonctionne aussi (l'installeur Debian 13 inclut son firmware).

## Variante : garder Windows à côté (double démarrage)

Le PC propose alors un menu au démarrage : Debian (le serveur, choix par défaut) ou
Windows. **Pendant que tu es sous Windows, le serveur est éteint.**

À faire sous Windows, **avant** l'installation :

1. **Sauvegarder la clé de récupération BitLocker** : sur [account.microsoft.com/devices/recoverykey](https://account.microsoft.com/devices/recoverykey)
   ou dans *Paramètres > Confidentialité et sécurité > Chiffrement de l'appareil*.
   Sans elle, Windows peut refuser de redémarrer après la modification du disque.
2. **Suspendre BitLocker** (PowerShell administrateur) : `manage-bde -protectors -disable C: -RebootCount 3`.
   Sur **Windows Famille**, cette commande n'existe pas : ouvrir *Paramètres > Confidentialité
   et sécurité > Chiffrement de l'appareil* et le **désactiver** (attendre la fin du
   déchiffrement), puis le réactiver une fois Debian installé.
3. **Désactiver le démarrage rapide** : *Panneau de configuration > Options d'alimentation >
   Choisir l'action des boutons*, décocher *Activer le démarrage rapide*. Sinon Windows
   laisse le disque « verrouillé » en s'éteignant.
4. **Faire de la place** : *Gestion des disques* (`diskmgmt.msc`), clic droit sur `C:` >
   *Réduire le volume*. Libérer au moins **150 Go** pour Debian (plus si beaucoup d'applis).

Pendant l'installation de Debian, au partitionnement, choisir **« Assisté - utiliser le
plus grand espace disponible »** : Debian s'installe dans l'espace libéré, sans toucher à
Windows. GRUB détecte Windows et l'ajoute au menu.

Après une coupure de courant ou une mise à jour, le PC redémarre sur **Debian** (choix
par défaut après 5 secondes) : le serveur revient tout seul.

## Étape 3 : installer Debian (≈ 20 minutes)

Démarre sur la clé, choisis **Install** (pas *Graphical install*, c'est pareil mais plus lent).

| Écran | Réponse |
| --- | --- |
| Langue / pays / clavier | Français / France / Français |
| Nom de machine | `vps` (le nom utilisé partout dans le dépôt, même à la maison) |
| Domaine | laisser vide |
| Mot de passe **root** | **laisser vide** : sudo est alors donné à ton utilisateur (moindre privilège, pas de compte root utilisable) |
| Utilisateur | ton prénom, avec un **mot de passe long** (gestionnaire de mots de passe) |
| Partitionnement | *Assisté - utiliser un disque entier*, puis *Tout dans une seule partition* |
| Miroir | France, `deb.debian.org` |
| **Sélection des logiciels** | **décocher** *environnement de bureau* et *GNOME* ; **cocher** *serveur SSH* et *utilitaires usuels du système* |
| GRUB | oui, sur le disque principal |

Pas d'interface graphique : un serveur n'en a pas besoin, et chaque logiciel en moins
est une faille en moins (**réduction de la surface d'attaque**).

**Chiffrement du disque (LUKS)** : l'installeur le propose (*Assisté - LVM chiffré*).
Il protège les données si on vole le PC, **mais** il faut taper la phrase de passe à
chaque démarrage : après une coupure de courant, le serveur reste bloqué jusqu'à ce que
tu sois devant. Sans chiffrement, les secrets restent protégés par les droits Unix
(`/etc/infra`, root seul). Choisis selon ton risque (PC dans ta chambre ou en colocation ?).

## Étape 4 : première connexion depuis ton PC Windows

Retire la clé USB, laisse le PC redémarrer, puis note son adresse IP locale (affichée
dans l'interface de ta box, ou en te connectant directement sur le serveur avec `ip -br a`).

```powershell
# Sur ton PC Windows (PowerShell). Créer une clé SSH si tu n'en as pas déjà une :
ssh-keygen -t ed25519 -C "ethan-pc"

# Copier ta clé PUBLIQUE sur le serveur (remplace 192.168.1.50 et ton-user)
type $env:USERPROFILE\.ssh\id_ed25519.pub | ssh ton-user@192.168.1.50 "mkdir -p ~/.ssh && cat >> ~/.ssh/authorized_keys && chmod 600 ~/.ssh/authorized_keys"

# Se connecter : la clé est utilisée, plus de mot de passe
ssh ton-user@192.168.1.50
```

Conseil : dans la box, donne une **IP fixe (bail DHCP statique)** au serveur pour qu'elle
ne change pas. Ce n'est utile qu'en secours : au quotidien tu passeras par Tailscale.

## Étape 5 : tout installer en une commande

Sur le serveur (connecté en SSH) :

```bash
sudo apt-get install -y git                      # git n'est pas installé par défaut
git clone https://github.com/etpodex/infra.git   # récupère le plan du serveur
cd infra
sudo ./install.sh                                # installe tout (voir README)
```

`install.sh` détecte tout seul qu'il tourne sur un **vrai PC** (`systemd-detect-virt`)
et active le rôle Ansible `homelab` en plus du reste :

| Réglage du rôle `homelab` | Pourquoi |
| --- | --- |
| veille et hibernation interdites | un serveur qui s'endort ne répond plus |
| fermer l'écran d'un portable ne fait rien | on peut le ranger écran fermé |
| écran éteint après 1 minute | économie d'énergie |
| `smartd` surveille les disques | prévient avant qu'un vieux disque lâche |
| `sensors` (températures) | `sensors` pour voir si le PC chauffe |
| TRIM hebdomadaire | garde un SSD rapide |

À la question « fermer le port SSH public ? », réponds **non** la première fois, vérifie
que `ssh ton-user@vps.<ton-réseau>.ts.net` marche via Tailscale, puis relance
`sudo ./install.sh --reconfigure` et réponds **oui**.

## Au quotidien

- Mettre à jour : fusionne une PR dans `main`, puis clique sur « Synchroniser » dans le
  tableau de bord (`journalctl -u infra-sync` pour le détail).
- Santé du disque : `sudo smartctl -H /dev/sda` (ou `/dev/nvme0`).
- Température : `sensors`.
- Après une coupure de courant : le PC redémarre seul (réglage BIOS), Docker relance
  les conteneurs, Tailscale se reconnecte. Rien à faire.

## Revenir à Windows un jour

Installer Debian n'abîme pas le PC : on peut toujours tout effacer et remettre Windows.

- **Licence Windows** : elle est enregistrée dans la carte mère (licence numérique) et se
  réactive toute seule après réinstallation.
- **Image de récupération du fabricant** : à télécharger **avant** d'effacer Windows, ou
  plus tard depuis un autre PC. Pour une Surface :
  [support.microsoft.com/surfacerecoveryimage](https://support.microsoft.com/surfacerecoveryimage)
  (demande le numéro de série, visible sous le PC ou dans *Paramètres > Système > À propos*).
  Elle contient Windows **et** les pilotes Surface. Les instructions pour la copier sur une
  clé USB de 16 Go sont sur la même page.
- Avant de rendre ou revendre le PC : lancer `sudo ./scripts/desinstaller.sh`, retirer
  la machine de la console Tailscale, puis réinstaller Windows depuis l'image.

## Pour aller plus loin

- **Sauvegardes** : le dossier `/srv/data` contient les données des applis. Un disque
  chez soi n'est pas une sauvegarde (règle **3-2-1** : 3 copies, 2 supports, 1 hors de chez soi).
- **Onduleur** (≈ 60 €) pour un PC fixe, si les coupures sont fréquentes.
- **Installation sans écran ni clavier** (fichier *preseed* Debian) : possible plus tard
  pour rendre aussi l'étape 3 automatique.
