# Commencer ici

Cette doc montre le vrai code du dépôt, bloc par bloc, avec l'explication juste en dessous. Suis les chapitres : c'est l'ordre dans lequel le code s'exécute.

| Chapitre | Ce que tu sauras faire après |
| --- | --- |
| Comprendre en schémas | Raconter ce qui se passe quand tu cliques sur « Installer » |
| install.sh | Suivre l'installation du début à la fin, et lire du Bash sérieux |
| Scripts | Expliquer comment le serveur se met à jour |
| Ansible, les bases | Savoir où une variable est définie, et laquelle gagne |
| Rôles base et homelab | Expliquer le durcissement SSH et le pare-feu |
| Rôles tailscale, docker, synchro | Lire un service systemd et ce qui le déclenche |
| Rôle stack | Prédire ce qu'une PR va changer sur le serveur |
| Hermes | Lire un Dockerfile et un conteneur durci |
| Autres conteneurs | Ajouter une appli toi-même |
| GitHub Actions | Comprendre le check vert ou rouge |
| Secrets et règles | Savoir ce qui ne doit jamais entrer dans Git |
| Maîtriser | Relire une PR, éviter les pièges, faire les exercices |
| Carte du dépôt et des applis | Retrouver un fichier, une appli ou son adresse |

**Méthode conseillée** : lis le bloc de code, essaie de deviner ce qu'il fait, puis seulement après lis l'explication.

**Tu préfères voir ?** Le chapitre suivant explique tout avec [onze schémas à manipuler](#schema-carte).

## Qui remplace quoi ?

Plusieurs outils utilisent des symboles qui se ressemblent. Les confondre est l'erreur la plus fréquente.

| Écriture | Remplacée par | Où |
| --- | --- | --- |
| `$VAR` ou `${VAR}` | Bash, à l'exécution | `install.sh`, `scripts/` |
| `$(commande)` | Bash, par le résultat de la commande | `install.sh`, `scripts/` |
| `${VAR:-défaut}` | Docker Compose, au lancement (Bash connaît aussi cette écriture) | `compose.yaml` |
| `{{ variable }}` | Ansible (langage Jinja) | `ansible/`, `config.yaml` |
| `${{ valeur }}` | GitHub Actions, avant l'exécution | `.github/workflows/` |

## Bash en 8 symboles

| Symbole | Sens |
| --- | --- |
| `a && b` | b seulement si a réussit |
| `a \|\| b` | b seulement si a échoue |
| `a \| b` | la sortie de a devient l'entrée de b |
| `> fichier` | écrit la sortie dans un fichier, en l'écrasant |
| `2>/dev/null` | jette les messages d'erreur |
| `[[ -f x ]]` | x est-il un fichier existant ? |
| `[[ -z "$x" ]]` / `[[ -n "$x" ]]` | x est-elle vide ? / non vide ? |
| `"$x"` | les guillemets gardent la valeur entière, même avec des espaces |

Une commande Bash réussit quand son **code de retour** vaut 0. Tout autre nombre est un échec.

## Une fonction : la définir, puis l'appeler

```bash
# 1. Définition : Bash mémorise la recette, rien ne s'exécute
saluer() {
  echo "Bonjour $1"     # $1 = le premier mot placé après le nom de la fonction
}

# 2. Appels : la recette s'exécute à chaque ligne
saluer Ethan            # affiche : Bonjour Ethan
saluer Hermes           # affiche : Bonjour Hermes
```

Pour repérer une définition, cherche `nom() {`. Un appel n'a ni parenthèses ni accolade : le nom, puis les arguments.

## YAML en 5 règles

1. L'**indentation** (des espaces, jamais de tabulation) crée la hiérarchie.
2. `clé: valeur` est un dictionnaire, un `-` commence un élément de liste.
3. `[a, b]` et `{ clé: valeur }` sont les mêmes choses sur une seule ligne.
4. `|` garde les retours à la ligne, `>` les remplace par des espaces.
5. Une valeur ambiguë se met entre guillemets : `"0644"`, `"{{ x }}"`, `"true"`.

## Une tâche Ansible type

```yaml
- name: Ce que tu verras dans le journal
  ansible.builtin.copy:            # le module : l'outil utilisé
    dest: /etc/exemple.conf        # ses paramètres : l'état voulu
    content: "bonjour"
    mode: "0644"
  when: server_type == 'homelab'   # condition : sinon la tâche est sautée
  loop: [a, b]                     # répéter, la valeur est dans "item"
  register: resultat               # garder le résultat dans une variable
  changed_when: false              # corriger ce qu'Ansible déclare comme changement
  failed_when: false               # corriger ce qu'Ansible considère comme un échec
  notify: Nom du handler           # à lancer plus tard, seulement si changement
```

## Image, conteneur, volume

- L'**image** est le moule : figée et reproductible.
- Le **conteneur** est l'objet sorti du moule : on peut le jeter et le refaire.
- Le **volume** est le tiroir où l'on range ce qui doit survivre, ici dans `/srv/data`.
