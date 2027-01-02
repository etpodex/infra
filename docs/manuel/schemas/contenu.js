// Contenu des schémas : les cases, les flèches et le texte de chaque étape.
// Quand : inséré dans la page par construire.py, puis lu par moteur.js à l'ouverture de la doc.
// Dans un texte, `mot` s'affiche comme du code.
//
// Un trajet :  noeuds   = les cases. "ici" = [colonne, ligne] sur grand écran, "tel" = sur téléphone
//              liens    = les flèches, de case en case
//              scenarios = les histoires à dérouler. Une étape : ou (la case), titre, texte,
//                          val (valeurs du bandeau "suivi"), et ko: true si ça bloque ("mot" remplace « bloqué »)
const TRAJETS = {
  clic: {
    noeuds: {
      toi: { genre: 'Toi', nom: 'Ton clic', ici: [1, 1], tel: [1, 1] },
      bouton: { genre: 'Conteneur', nom: 'Bouton', ici: [2, 1], tel: [2, 1] },
      sonnette: { genre: 'systemd', nom: 'Sonnette', ici: [3, 1], tel: [2, 2] },
      sync: { genre: 'Script', nom: 'infra-sync.sh', ici: [4, 1], tel: [1, 2] },
      github: { genre: 'Internet', nom: 'GitHub', ici: [5, 1], tel: [1, 3] },
      install: { genre: 'Script', nom: 'install.sh', ici: [4, 2], tel: [2, 3] },
      ansible: { genre: 'Programme', nom: 'Ansible', ici: [3, 2], tel: [2, 4] },
      docker: { genre: 'Programme', nom: 'Docker', ici: [2, 2], tel: [1, 4] },
      hermes: { genre: 'Conteneur', nom: 'Hermes', ici: [1, 2], tel: [1, 5] },
      debian: { genre: 'Système', nom: 'Debian', ici: [3, 3], tel: [2, 5] },
    },
    liens: ['toi>bouton', 'bouton>sonnette', 'sonnette>sync', 'sync>github', 'github>sync', 'sync>install',
      'install>ansible', 'ansible>docker', 'docker>hermes', 'ansible>debian'],
    scenarios: [
      { nom: 'Une carte change de page', suivi: ['Sur GitHub', 'Sur le disque', 'Dans Hermes, en marche'],
        sujet: 'La ligne homepage.group de stack/hermes/compose.yaml',
        etapes: [
          { ou: 'toi', titre: 'Tu cliques sur « Installer »', texte: 'La nouvelle ligne est déjà sur GitHub. Ton serveur, lui, ne la connaît pas encore.', val: ['Mes applis', 'Administration', 'Administration'] },
          { ou: 'bouton', titre: 'Le bouton écrit un fichier', texte: '`serveur.py` écrit l\'heure dans `/srv/data/bouton/clic`. Il ne sait rien faire d\'autre : ni root, ni Docker, ni mot de passe.' },
          { ou: 'sonnette', titre: 'La sonnette réagit', texte: '`infra-sync.path` surveille ce fichier. Dès qu\'il change, systemd lance le service `infra-sync`, en root.' },
          { ou: 'sync', titre: 'Le script démarre', texte: '`infra-sync.sh` note « en cours » pour la carte du bouton, puis demande à GitHub où en est `main`.' },
          { ou: 'github', titre: 'GitHub répond : il y a du nouveau', texte: 'Le dernier commit de `main` n\'est pas celui qui est installé.' },
          { ou: 'sync', titre: 'Les fichiers sont téléchargés', texte: 'Regarde le suivi : le disque a la nouvelle ligne, mais Hermes tourne encore avec l\'ancienne. Un fichier ne fait rien tout seul.', val: ['Mes applis', 'Mes applis', 'Administration'] },
          { ou: 'install', titre: 'install.sh prépare le terrain', texte: 'Avec `--apply`, il ne pose aucune question. Il vérifie ses outils, puis lance Ansible.' },
          { ou: 'ansible', titre: 'Ansible compare et copie', texte: 'Il copie `stack/` et `apps/` dans `/opt/infra/`, puis demande à Docker d\'appliquer chaque `compose.yaml`.' },
          { ou: 'docker', titre: 'Docker voit la différence', texte: 'Le `compose.yaml` d\'Hermes ne correspond plus au conteneur en marche. Docker le recrée. Les autres ne bougent pas.' },
          { ou: 'hermes', titre: 'Hermes redémarre avec la nouvelle ligne', texte: 'C\'est seulement maintenant que la carte change de page. Le script note enfin la réussite.', val: ['Mes applis', 'Mes applis', 'Mes applis'] },
        ] },
      { nom: 'Rien de nouveau',
        etapes: [
          { ou: 'sync', titre: 'Le script démarre', texte: 'Par exemple parce que tu as tapé `sudo systemctl start infra-sync`. Il demande à GitHub où en est `main`.' },
          { ou: 'github', titre: 'GitHub répond : rien de nouveau', texte: 'Le dernier commit de `main` est celui déjà installé avec succès.' },
          { ou: 'sync', titre: 'Le script s\'arrête là', texte: 'Une condition compare les deux versions, puis `exit 0` termine le script. `install.sh` n\'est jamais lancé.' },
        ] },
      { nom: 'Le Wi-Fi coupe', suivi: ['Version sur le disque', 'Version notée comme installée'],
        sujet: 'Ce que le serveur retient',
        etapes: [
          { ou: 'sync', titre: 'Les nouveaux fichiers sont là', texte: 'Le téléchargement a eu le temps de finir.', val: ['nouvelle', 'ancienne'] },
          { ou: 'install', titre: 'install.sh se lance', texte: 'Jusqu\'ici, tout va bien.' },
          { ou: 'ansible', titre: 'Le Wi-Fi coupe', texte: 'Une tâche a besoin d\'Internet : elle échoue, et Ansible s\'arrête.', ko: true },
          { ou: 'sync', titre: 'La réussite n\'est pas notée', texte: '`set -e` arrête le script avant la ligne qui note la version. La carte du bouton affiche « échec ».', ko: true },
          { ou: 'toi', titre: 'Le Wi-Fi revient, tu cliques sur « Réessayer »', texte: 'Le bouton et la sonnette relancent `infra-sync.sh`.' },
          { ou: 'sync', titre: 'Le script compare les deux versions', texte: 'Le disque est à jour, mais la version notée est l\'ancienne. Il comprend que l\'installation n\'est pas finie, et recommence.' },
          { ou: 'install', titre: 'install.sh repart', texte: 'Ce qui était déjà fait ne sera pas refait : Ansible compare avant d\'agir.' },
          { ou: 'ansible', titre: 'Cette fois, Ansible va au bout', texte: 'La nouvelle version est enfin notée.', val: ['nouvelle', 'nouvelle'] },
        ] },
      { nom: 'Une règle de pare-feu change',
        etapes: [
          { ou: 'sync', titre: 'La nouvelle règle est téléchargée', texte: 'Elle est écrite dans `ansible/serveur/ssh-et-pare-feu.yml`. Le pare-feu, lui, n\'a pas bougé.' },
          { ou: 'install', titre: 'install.sh lance Ansible', texte: 'Le trajet est le même pour tous les changements.' },
          { ou: 'ansible', titre: 'Ansible compare avec le vrai pare-feu', texte: 'Il voit une différence et prépare la correction.' },
          { ou: 'debian', titre: 'Debian applique la règle', texte: 'Docker ne sait pas faire ça. C\'est pour cette raison qu\'il y a Ansible, et pas seulement Docker.' },
          { ou: 'docker', titre: 'Docker n\'a rien à faire', texte: 'Aucun `compose.yaml` n\'a changé : tes applis continuent de tourner sans coupure.' },
        ] },
    ],
  },

  pr: {
    noeuds: {
      branche: { genre: 'Copie de travail', nom: 'Branche', ici: [1, 1], tel: [1, 1] },
      pr: { genre: 'Proposition', nom: 'PR', ici: [2, 1], tel: [2, 1] },
      check: { genre: 'Robot', nom: 'Contrôles', ici: [3, 1], tel: [2, 2] },
      toi: { genre: 'Toi', nom: 'Ta décision', ici: [3, 2], tel: [1, 2] },
      main: { genre: 'Version officielle', nom: 'main', ici: [2, 2], tel: [1, 3] },
      serveur: { genre: 'Chez toi', nom: 'La Surface', ici: [1, 2], tel: [2, 3] },
    },
    liens: ['branche>pr', 'pr>check', 'check>branche', 'check>toi', 'toi>main', 'main>serveur'],
    scenarios: [
      { nom: 'Tout va bien', suivi: ['Dans la branche', 'Dans main', 'Sur le serveur'], sujet: 'Le changement est…',
        etapes: [
          { ou: 'branche', titre: 'On travaille sur une copie', texte: 'Une branche est une copie du code à côté de la version officielle. On peut y faire des erreurs sans rien casser.', val: ['présent', 'absent', 'absent'] },
          { ou: 'pr', titre: 'On propose le changement', texte: 'PR veut dire *pull request* : « voici ce que je veux ajouter à `main`, tu es d\'accord ? ». On y voit chaque ligne modifiée.' },
          { ou: 'check', titre: 'Un robot vérifie', texte: '`check.yml` tourne sur GitHub : mots de passe oubliés, erreurs de syntaxe. Un second contrôle, `accord-ethan`, dit si Hermes peut fusionner ou si la PR t\'attend.' },
          { ou: 'toi', titre: 'Tu décides', texte: 'Tu lis, tu poses des questions, puis tu acceptes ou non. Tu peux confier à Claude les petits changements sans risque.' },
          { ou: 'main', titre: 'Fusionner, c\'est accepter', texte: 'Le changement entre dans `main`, la version officielle. Sur ton serveur, il ne s\'est encore rien passé.', val: ['présent', 'présent', 'absent'] },
          { ou: 'serveur', titre: 'Ton clic l\'installe', texte: 'Le bouton « Synchroniser » récupère `main`. Le deuxième schéma de cette page montre la suite.', val: ['présent', 'présent', 'présent'] },
        ] },
      { nom: 'Un contrôle est rouge',
        etapes: [
          { ou: 'pr', titre: 'Le changement est proposé', texte: 'Imagine qu\'il contienne une faute dans un `compose.yaml`.' },
          { ou: 'check', titre: 'Le robot trouve la faute', texte: 'Le contrôle devient rouge, avec la ligne à corriger dans son journal. Si `main` est protégée, GitHub bloque la fusion. Toi, tu peux passer outre : attends quand même le vert.', ko: true, mot: 'à corriger' },
          { ou: 'branche', titre: 'On corrige dans la branche', texte: 'La PR se met à jour toute seule. `main` et ton serveur n\'ont rien vu.' },
          { ou: 'pr', titre: 'Même PR, nouveau contenu', texte: 'Les contrôles repartent automatiquement.' },
          { ou: 'check', titre: 'Cette fois, c\'est vert', texte: 'La PR peut être relue et acceptée.' },
        ] },
      { nom: 'Tu refuses',
        etapes: [
          { ou: 'check', titre: 'Les contrôles sont verts', texte: 'Vert veut dire « pas de faute connue », pas « bonne idée ».' },
          { ou: 'toi', titre: 'Tu fermes la PR', texte: 'Rien n\'entre dans `main`, donc rien n\'arrive sur ton serveur. La proposition reste lisible sur GitHub.', ko: true, mot: 'refusée' },
        ] },
    ],
  },

  secrets: {
    noeuds: {
      toi: { genre: 'Toi', nom: 'Le clavier', ici: [1, 1], tel: [1, 1] },
      memoire: { genre: 'Mémoire', nom: 'Variable Bash', ici: [2, 1], tel: [2, 1] },
      etc: { genre: 'Fichier', nom: '/etc/infra/', ici: [3, 1], tel: [2, 2] },
      opt: { genre: 'Fichier', nom: '.env', ici: [3, 2], tel: [1, 2] },
      hermes: { genre: 'Conteneur', nom: 'Hermes', ici: [2, 2], tel: [1, 3] },
      github: { genre: 'Public', nom: 'GitHub', ici: [1, 2], tel: [2, 3] },
    },
    liens: ['toi>memoire', 'memoire>etc', 'etc>opt', 'opt>hermes', 'toi>github'],
    scenarios: [
      { nom: 'Première installation',
        etapes: [
          { ou: 'toi', titre: 'Tu tapes le jeton', texte: 'La fonction `demander` pose la question. Avec `read -s`, rien ne s\'affiche pendant que tu tapes.' },
          { ou: 'memoire', titre: 'Il est gardé dans une variable', texte: 'Par exemple `GITHUB_TOKEN`. Elle n\'existe que pendant l\'exécution de `install.sh`, puis elle disparaît.' },
          { ou: 'etc', titre: 'Il est écrit une seule fois pour de bon', texte: 'Dans `/etc/infra/secrets/stack/hermes.env`. Seul root peut le lire. C\'est l\'original.' },
          { ou: 'opt', titre: 'Ansible en fait une copie', texte: 'Dans `/opt/infra/stack/hermes/.env`, à côté du `compose.yaml`, là où Docker va le chercher.' },
          { ou: 'hermes', titre: 'Le conteneur le reçoit au démarrage', texte: 'La ligne `env_file` transforme chaque ligne du fichier en variable, visible par Hermes.' },
        ] },
      { nom: 'Plus tard, à chaque clic',
        etapes: [
          { ou: 'etc', titre: 'Aucune question posée', texte: 'Avec `--apply`, tout part du fichier déjà rempli. C\'est pour ça que tu ne retapes jamais tes jetons.' },
          { ou: 'opt', titre: 'La copie est comparée', texte: 'Ansible ne réécrit le `.env` que s\'il est différent de l\'original.' },
          { ou: 'hermes', titre: 'Rien n\'a changé, rien ne redémarre', texte: 'Si l\'original avait changé, Docker aurait recréé le conteneur.' },
        ] },
      { nom: 'L\'erreur à éviter',
        etapes: [
          { ou: 'toi', titre: 'Tu mets un jeton dans un fichier du dépôt', texte: 'Par exemple dans un `compose.yaml`, « juste pour tester ».' },
          { ou: 'github', titre: 'Il est public dès l\'envoi', texte: 'Le dépôt est public. Le contrôle *gitleaks* de la PR devient rouge, mais c\'est déjà trop tard : l\'effacer ne suffit pas, il faut révoquer le jeton et en créer un autre.', ko: true },
        ] },
    ],
  },

  acces: {
    noeuds: {
      appareil: { genre: 'Dehors', nom: 'Un appareil', ici: [1, 1], tel: [1, 1] },
      box: { genre: 'Réseau', nom: 'La box', ici: [2, 1], tel: [2, 1] },
      tailscale: { genre: 'Réseau privé', nom: 'Tailscale', ici: [1, 2], tel: [1, 2] },
      ufw: { genre: 'Pare-feu', nom: 'ufw', ici: [2, 2], tel: [1, 3] },
      serve: { genre: 'HTTPS', nom: 'tailscale serve', ici: [3, 2], tel: [1, 4] },
      ssh: { genre: 'Terminal', nom: 'SSH', ici: [3, 1], tel: [2, 3] },
      appli: { genre: 'Conteneur', nom: 'Une appli', ici: [4, 2], tel: [2, 4] },
    },
    liens: ['appareil>box', 'appareil>tailscale', 'tailscale>ufw', 'box>ufw', 'ufw>serve', 'ufw>ssh', 'serve>appli', 'box>appli'],
    scenarios: [
      { nom: 'Toi, vers le tableau de bord',
        etapes: [
          { ou: 'appareil', titre: 'Ton PC ou ton téléphone', texte: 'Tailscale y est installé et connecté à ton compte. Peu importe où tu es : chez toi, ou dans un train.' },
          { ou: 'tailscale', titre: 'Un tunnel chiffré', texte: 'Tailscale vérifie l\'identité de l\'appareil, puis relie les deux machines directement.' },
          { ou: 'ufw', titre: 'Le pare-feu laisse passer', texte: 'Une règle autorise ce qui arrive par l\'interface `tailscale0`.' },
          { ou: 'serve', titre: 'L\'adresse HTTPS', texte: '`tailscale serve` reçoit la demande et la transmet au bon port de la machine.' },
          { ou: 'appli', titre: 'L\'appli répond', texte: 'Elle n\'écoute que sur `127.0.0.1`, c\'est-à-dire la machine elle-même. Depuis un autre appareil, il faut donc passer par `tailscale serve`.' },
        ] },
      { nom: 'Toi, en SSH',
        etapes: [
          { ou: 'appareil', titre: 'Tu tapes ssh ethan@vps', texte: 'Même départ : un appareil de ton réseau Tailscale.' },
          { ou: 'tailscale', titre: 'Le même tunnel', texte: 'Une fois le SSH public fermé (réponse `oui` dans `install.sh`), c\'est le seul chemin.' },
          { ou: 'ufw', titre: 'Le pare-feu laisse passer', texte: 'Pour la même raison : ça vient de `tailscale0`.' },
          { ou: 'ssh', titre: 'SSH demande ta clé', texte: 'Une fois ta clé ajoutée et `sudo ./install.sh` relancé (le bouton ne suffit pas), le mot de passe est refusé : il faut le fichier de clé rangé sur ton PC. Deux barrières valent mieux qu\'une : c\'est la défense en profondeur.' },
        ] },
      { nom: 'Quelqu\'un sur ton Wi-Fi',
        etapes: [
          { ou: 'appareil', titre: 'Un appareil sans ton Tailscale', texte: 'Un invité, ou un objet connecté piraté.' },
          { ou: 'box', titre: 'La box le laisse circuler', texte: 'Il est sur le même réseau local que la Surface.' },
          { ou: 'ufw', titre: 'Bloqué par le pare-feu', texte: 'Tout ce qui n\'est pas autorisé est refusé : `policy: deny`. C\'est vrai aussi pour SSH si tu as répondu `oui` à sa fermeture dans `install.sh`.', ko: true },
        ] },
      { nom: 'Quelqu\'un sur Internet',
        etapes: [
          { ou: 'appareil', titre: 'Un inconnu, n\'importe où', texte: 'Des robots essaient toutes les adresses d\'Internet, en permanence.' },
          { ou: 'box', titre: 'Bloqué par la box', texte: 'Elle ne laisse rien entrer, sauf si tu ouvres un port dans ses réglages. Ne le fais pas : Tailscale n\'en a pas besoin.', ko: true },
        ] },
      { nom: 'Le piège du port publié',
        etapes: [
          { ou: 'appareil', titre: 'Le même invité sur ton Wi-Fi', texte: 'Cette fois, une appli contient `ports: ["5000:5000"]`, sans `127.0.0.1` devant.' },
          { ou: 'box', titre: 'Il essaie le port 5000', texte: 'Docker crée ses propres règles réseau, qui passent avant celles d\'ufw.' },
          { ou: 'appli', titre: 'Il entre, sans croiser le pare-feu', texte: 'D\'où la règle du dépôt : tout port publié commence par `127.0.0.1:`. C\'est la première chose à regarder dans une PR.', ko: true },
        ] },
    ],
  },

  tache: {
    noeuds: {
      tel: { genre: 'Toi', nom: 'Ton téléphone', ici: [1, 1], tel: [1, 1] },
      taches: { genre: 'Conteneur', nom: 'Tâches', ici: [2, 1], tel: [2, 1] },
      kanban: { genre: 'Dans Hermes', nom: 'Le tableau', ici: [3, 1], tel: [2, 2] },
      agent: { genre: 'Dans Hermes', nom: 'L\'agent', ici: [3, 2], tel: [1, 2] },
      claude: { genre: 'Internet', nom: 'Claude', ici: [4, 2], tel: [1, 3] },
      relecteur: { genre: 'Dans Hermes', nom: 'La relecture', ici: [2, 2], tel: [2, 3] },
      resultat: { genre: 'Toi', nom: 'Le résultat', ici: [1, 2], tel: [2, 4] },
    },
    liens: ['tel>taches', 'taches>kanban', 'kanban>agent', 'agent>claude', 'claude>agent', 'agent>relecteur', 'relecteur>agent', 'relecteur>resultat', 'agent>tel'],
    scenarios: [
      { nom: 'Une tâche réussie',
        etapes: [
          { ou: 'tel', titre: 'Tu coches une ligne de ta liste', texte: 'Avant, rien ne démarre. Ajoute des détails en touchant la ligne : plus le but est précis, meilleur est le résultat.' },
          { ou: 'taches', titre: 'L\'appli Tâches est une simple page', texte: 'Ce conteneur ne sert que des fichiers. C\'est ton navigateur qui parle à Hermes, avec ta connexion déjà ouverte.' },
          { ou: 'kanban', titre: 'La carte attend son tour', texte: 'Hermes traite une carte à la fois.' },
          { ou: 'agent', titre: 'L\'agent suit une méthode', texte: 'La compétence `dev` lui impose de noter l\'objectif, d\'avancer par étapes et de prouver chaque résultat.' },
          { ou: 'claude', titre: 'Claude réfléchit', texte: 'Le modèle ne tourne pas sur la Surface. Hermes l\'interroge par Internet, avec ton abonnement.' },
          { ou: 'agent', titre: 'L\'agent agit et teste', texte: 'Il travaille dans `/srv/data/hermes/projets/`. Il n\'a pas accès à Docker : il ne peut rien installer lui-même.' },
          { ou: 'relecteur', titre: 'Une relecture automatique', texte: 'Le travail est vérifié avant d\'être déclaré terminé.' },
          { ou: 'resultat', titre: 'Tu lis le résultat', texte: 'Pour changer ton serveur, il faut encore une PR, ton accord, puis ton clic.' },
        ] },
      { nom: 'Il lui manque une information',
        etapes: [
          { ou: 'kanban', titre: 'La carte démarre', texte: 'Le but est flou : « améliore l\'appli ».' },
          { ou: 'agent', titre: 'L\'agent se bloque exprès', texte: 'Plutôt que d\'inventer, il pose une seule question précise.', ko: true },
          { ou: 'tel', titre: 'Tu réponds depuis ton téléphone', texte: 'La carte repart ensuite.' },
        ] },
      { nom: 'La relecture refuse',
        etapes: [
          { ou: 'agent', titre: 'Le travail est rendu', texte: 'L\'agent pense avoir fini.' },
          { ou: 'relecteur', titre: 'Un critère n\'est pas rempli', texte: 'La carte repart en correction, avec la raison.', ko: true },
          { ou: 'agent', titre: 'L\'agent corrige', texte: 'Un aller-retour de plus vaut mieux qu\'une erreur découverte plus tard.' },
          { ou: 'relecteur', titre: 'Cette fois, c\'est bon', texte: 'La carte passe dans les tâches terminées.' },
        ] },
    ],
  },
};

// La carte du serveur : des zones, et dans chacune des éléments à toucher.
// "parle" = les éléments avec lesquels il échange, surlignés quand on le choisit.
const CARTE = [
  { zone: 'Tes appareils', elements: {
    pc: { nom: 'Ton PC', role: 'Là où tu lis, codes et administres.', ou: 'Tailscale + ta clé SSH', quand: 'Quand tu l\'allumes', parle: ['tailscale', 'ssh', 'github'] },
    tel: { nom: 'Ton téléphone', role: 'Pour donner une tâche à Hermes de n\'importe où.', ou: 'Tailscale + l\'appli Tâches', quand: 'Quand tu veux', parle: ['tailscale'] },
  } },
  { zone: 'Internet', elements: {
    github: { nom: 'GitHub', role: 'Garde le code et son historique, et vérifie chaque PR.', ou: '`etpodex/infra`', quand: 'En permanence', parle: ['sync', 'pc', 'hermes'] },
    claude: { nom: 'Claude', role: 'Le modèle d\'IA qu\'Hermes interroge.', ou: 'Ton abonnement', quand: 'Quand Hermes travaille', parle: ['hermes'] },
  } },
  { zone: 'La Surface, sous Debian', elements: {
    ufw: { nom: 'Pare-feu', role: 'Refuse tout ce qui n\'est pas explicitement autorisé.', ou: '`ansible/serveur/ssh-et-pare-feu.yml`', quand: 'En permanence', parle: ['tailscale', 'ssh', 'ansible'] },
    tailscale: { nom: 'Tailscale', role: 'Ton réseau privé, et les adresses HTTPS de tes applis.', ou: '`ansible/acces/adresses-web.yml`', quand: 'En permanence', parle: ['pc', 'tel', 'ufw', 'homepage', 'bouton', 'hermes', 'dozzle', 'doc', 'taches', 'paperclip'] },
    ssh: { nom: 'SSH', role: 'Ton terminal à distance. Par clé seulement, une fois la tienne ajoutée et `sudo ./install.sh` relancé.', ou: '`ansible/serveur/ssh-et-pare-feu.yml`', quand: 'En permanence', parle: ['pc', 'ufw', 'ansible'] },
    sonnette: { nom: 'Sonnette', role: 'Surveille le fichier écrit par le bouton, et lance la synchronisation.', ou: '`ansible/acces/bouton-synchroniser.yml`', quand: 'En permanence', parle: ['bouton', 'sync'] },
    sync: { nom: 'infra-sync.sh', role: 'Télécharge `main`, puis lance `install.sh --apply` s\'il y a du nouveau.', ou: '`scripts/infra-sync.sh`', quand: 'À ton clic', parle: ['sonnette', 'github', 'ansible'] },
    ansible: { nom: 'Ansible', role: 'Compare le serveur au code, et corrige les différences.', ou: '`ansible/installer.yml`', quand: 'Lancé par `install.sh`', parle: ['sync', 'ufw', 'ssh', 'docker'] },
    docker: { nom: 'Docker', role: 'Fait tourner chaque appli dans son conteneur.', ou: '`ansible/conteneurs/installer-docker.yml`', quand: 'En permanence', parle: ['ansible', 'proxy'] },
    donnees: { nom: '/srv/data', role: 'Les tiroirs : ce que les conteneurs doivent garder.', ou: 'Sur le disque, hors de Git', quand: 'Lu et écrit par les conteneurs', parle: ['hermes', 'bouton', 'paperclip', 'atelier'] },
  } },
  { zone: 'Dans Docker, sur la Surface', elements: {
    homepage: { nom: 'Tableau de bord', role: 'Homepage : liste tes applis grâce à leurs labels.', ou: '`stack/dashboard/`', quand: 'En permanence', parle: ['tailscale', 'proxy'] },
    bouton: { nom: 'Bouton', role: 'Montre ce qui attend, et sonne quand tu cliques.', ou: '`stack/dashboard/bouton/`', quand: 'En permanence', parle: ['tailscale', 'donnees', 'sonnette'] },
    dozzle: { nom: 'Logs', role: 'Dozzle : les journaux des conteneurs, en direct.', ou: '`stack/dashboard/`', quand: 'En permanence', parle: ['tailscale', 'proxy'] },
    paperclip: { nom: 'Paperclip', role: 'Le bureau des agents : leurs tâches, leurs consignes, leurs droits. Avec sa base de données à part.', ou: '`stack/paperclip/`', quand: 'En permanence', parle: ['tailscale', 'atelier', 'donnees'] },
    atelier: { nom: 'Atelier', role: 'La pièce isolée où travaillent les agents de Paperclip : ni secrets de Paperclip, ni Internet, sauf 12 sites.', ou: '`stack/paperclip/atelier/`', quand: 'Quand un agent travaille', parle: ['paperclip', 'donnees'] },
    proxy: { nom: 'Filtre Docker', role: 'Laisse lire l\'état de Docker, sans pouvoir lui donner d\'ordre.', ou: '`stack/dashboard/`', quand: 'En permanence', parle: ['docker', 'homepage', 'dozzle'] },
    hermes: { nom: 'Hermes', role: 'Ton agent IA. Isolé des autres applis, sans accès à Docker.', ou: '`stack/hermes/`', quand: 'En permanence', parle: ['tailscale', 'claude', 'github', 'donnees'] },
    taches: { nom: 'Tâches', role: 'Ta todo list : cocher une ligne la confie à Hermes.', ou: '`apps/taches/`', quand: 'En permanence', parle: ['tailscale'] },
    doc: { nom: 'Doc du code', role: 'Tu es ici.', ou: '`apps/doc/`', quand: 'En permanence', parle: ['tailscale'] },
  } },
];

// Le simulateur d'Ansible. "hors" : le code n'en parle pas, donc Ansible ne le voit pas.
const REGLAGES = [
  { nom: 'Connexion SSH par mot de passe', voulu: 'refusée', autre: 'acceptée' },
  { nom: 'Port 22 ouvert sur le Wi-Fi', voulu: 'non', autre: 'oui' },
  { nom: 'Pare-feu', voulu: 'actif', autre: 'arrêté' },
  { nom: 'Fuseau horaire', voulu: 'Europe/Paris', autre: 'UTC' },
  { nom: 'Conteneur Hermes', voulu: 'en marche', autre: 'arrêté' },
  { nom: 'Port 5000 ouvert à la main', voulu: 'non', autre: 'oui', hors: true },
];

// Les 7 étapes d'install.sh, selon la façon de le lancer. "non" devant = étape sautée.
const MODES = [
  { nom: 'La première fois', commande: 'sudo ./install.sh' },
  { nom: 'À ton clic', commande: 'install.sh --apply' },
  { nom: 'Changer une réponse', commande: 'sudo ./install.sh --reconfigure' },
];
const ETAPES = [
  { nom: 'Vérifier le système', modes: ['Es-tu root ? Est-ce bien Debian ou Ubuntu ?', 'Même vérification, en une seconde.', 'Même vérification.'] },
  { nom: 'Installer les outils', modes: ['Installe git, Python et Ansible.', 'Ils sont déjà là : il vérifie seulement les modules d\'Ansible.', 'Ils sont déjà là.'] },
  { nom: 'Connecter Tailscale', modes: ['Affiche un lien pour relier la machine à ton compte.', 'non : le bloc `if [[ "$MODE" == install ]]` est sauté.', 'Déjà connecté : rien à faire.'] },
  { nom: 'Poser les questions', modes: ['Range tes réponses dans `/etc/infra/`.', 'non : même bloc `if`. Il relit les réponses déjà rangées.', 'Repose tout. Attention : appuyer sur Entrée efface le jeton GitHub ou Telegram déjà donné, et rouvre le SSH public. Réponds `oui` à sa fermeture.'] },
  { nom: 'Lancer Ansible', modes: ['Installe tout : 5 à 10 minutes.', 'Compare, puis corrige les différences. C\'est le but du clic.', 'Applique tes nouvelles réponses.'] },
  { nom: 'Connecter Claude', modes: ['Affiche un lien pour relier ton abonnement.', 'non : `exit 0` a déjà terminé le script.', 'Déjà connecté : rien à faire.'] },
  { nom: 'Afficher le résumé', modes: ['Tes adresses, et où trouver le mot de passe.', 'non : le script est déjà terminé.', 'Tes adresses, à nouveau.'] },
];

// La fonction demander, pas à pas. "ligne" = un morceau de la ligne à surligner dans le vrai code.
const FONCTION = [
  { nom: 'Tu tapes une réponse', etapes: [
    { ligne: 'demander() {', texte: 'Bash a déjà lu cette définition. Rien ne s\'est exécuté : il a seulement retenu la recette.', memoire: {} },
    { ligne: 'local var=', texte: 'L\'appel `demander GITHUB_TOKEN "Jeton GitHub du robot" secret` réveille la recette. Les trois mots deviennent `$1`, `$2` et `$3`.', memoire: { var: 'GITHUB_TOKEN', question: 'Jeton GitHub du robot', secret: 'secret', reponse: '' } },
    { ligne: '${!var:-}', texte: '`${!var}` veut dire : la valeur de la variable dont le nom est dans `var`. Donc `GITHUB_TOKEN`. Elle est vide : on continue.' },
    { ligne: '! -t 0', texte: 'Y a-t-il un clavier au bout ? Oui, tu es dans un terminal : on continue.' },
    { ligne: '== secret ]]', texte: 'Le troisième mot est `secret` : on prend la branche qui cache la saisie.' },
    { ligne: 'read -r -s', texte: 'Le script s\'arrête et t\'attend. Tu tapes, puis Entrée.', memoire: { reponse: '••••••' } },
    { ligne: 'printf -v "$var" \'%s\' "$reponse"', texte: 'La réponse est rangée dans la variable nommée par `var`. Une seule fonction peut donc remplir n\'importe quelle variable.', memoire: { GITHUB_TOKEN: '••••••' } },
  ] },
  { nom: 'La réponse est déjà connue', etapes: [
    { ligne: 'local var=', texte: 'Même appel, mais `GITHUB_TOKEN` a déjà été relu dans `hermes.env`.', memoire: { GITHUB_TOKEN: '••••••', var: 'GITHUB_TOKEN' } },
    { ligne: '${!var:-}', texte: 'La variable n\'est pas vide : `return 0` sort de la fonction. La question n\'est pas posée.' },
  ] },
  { nom: 'Personne au clavier', etapes: [
    { ligne: 'local var=', texte: 'Le script est lancé par un programme, sans terminal.', memoire: { var: 'GITHUB_TOKEN', GITHUB_TOKEN: '' } },
    { ligne: '${!var:-}', texte: 'La variable est vide : on continue.' },
    { ligne: '! -t 0', texte: 'Pas de clavier. La variable reste vide et la fonction se termine, au lieu d\'attendre pour toujours.' },
  ] },
];

// « Je modifie ce fichier : qu'est-ce qui bouge ? » Un effet vaut 'recree', 'redemarre',
// 'modifie' ou 'arrete'. Tout ce qui n'est pas cité reste en place.
const CIBLES = {
  debian: 'Debian (SSH, pare-feu)', homepage: 'Tableau de bord', hermes: 'Hermes', taches: 'Tâches',
  doc: 'Doc du code', donnees: 'Tes données (/srv/data)', jetons: 'Tes jetons (/etc/infra)',
};
const EFFETS = { recree: 'recréé', redemarre: 'redémarre', modifie: 'modifié', arrete: 'arrêté et retiré' };
const CHANGEMENTS = [
  { nom: 'Le compose.yaml de Tâches', effets: { taches: 'recree' }, texte: 'Docker voit que le conteneur ne correspond plus au fichier. Il recrée celui-là, et lui seul.' },
  { nom: 'Le SOUL.md d\'Hermes', effets: { hermes: 'redemarre' }, texte: 'Le fichier est copié, puis un *handler*, une tâche lancée seulement en cas de changement, redémarre Hermes. Sa mémoire reste, car elle est dans `/srv/data`.' },
  { nom: 'Un chapitre de la doc', effets: { doc: 'modifie' }, texte: 'On reconstruit la page avec `construire.py`, puis elle est remplacée sur le disque, et le petit serveur web la relit à chaque visite. Aucun redémarrage.' },
  { nom: 'Une règle de pare-feu', effets: { debian: 'modifie' }, texte: '`serveur/ssh-et-pare-feu.yml` corrige le pare-feu. Docker n\'est pas concerné.' },
  { nom: 'Le dossier apps/taches est supprimé', effets: { taches: 'arrete' }, texte: 'Ce qui n\'est plus dans le dépôt ne doit plus tourner. L\'appli est arrêtée, puis ses fichiers sont retirés de `/opt/infra`.' },
  { nom: 'Rien de tout ça, juste le README', effets: {}, texte: 'Ansible fait quand même le tour complet, et trouve tout conforme. Seules les mises à jour des paquets (Debian, Docker, Tailscale) peuvent s\'installer, si certaines sont disponibles.' },
];
