# Comprendre en schémas

Onze schémas à manipuler. Chacun répond à une question. Clique sur les cases, change d'histoire, avance étape par étape : rien ici ne touche à ton serveur.

## Qui est où ?

Touche un élément : tu vois son rôle, son fichier, et avec qui il échange.

<div class="schema" id="schema-carte" data-schema="carte"></div>

## Que se passe-t-il quand je clique sur « Installer » ?

Suis une seule ligne de code, de GitHub jusqu'au conteneur en marche. Regarde le suivi sous le schéma : c'est lui qui montre pourquoi télécharger les fichiers ne suffit pas.

<div class="schema" id="schema-clic" data-schema="trajet:clic"></div>

## Qu'est-ce qui bouge, qu'est-ce qui reste ?

Ansible refait le tour complet du serveur à chaque installation, mais il ne modifie que les différences.

<div class="schema" id="schema-effets" data-schema="effets"></div>

## Pourquoi relancer Ansible ne casse rien ?

Joue au serveur déréglé, puis laisse Ansible comparer et corriger.

<div class="schema" id="schema-ansible" data-schema="ansible"></div>

## Quelles étapes d'install.sh s'exécutent ?

Le même script sert à installer et à mettre à jour. L'option change tout.

<div class="schema" id="schema-install" data-schema="install"></div>

## C'est quoi, une PR ?

Le chemin d'un changement, de l'idée jusqu'à ton serveur.

<div class="schema" id="schema-pr" data-schema="trajet:pr"></div>

## Que perd-on quand un conteneur est recréé ?

Un conteneur se jette et se refait. Ce qui doit survivre va dans un volume.

<div class="schema" id="schema-conteneur" data-schema="conteneur"></div>

## Où vont mes jetons et mes mots de passe ?

De ton clavier jusqu'à Hermes, sans jamais passer par Git.

<div class="schema" id="schema-secrets" data-schema="trajet:secrets"></div>

## Qui peut entrer sur mon serveur ?

Choisis qui essaie d'entrer, et vois où il est arrêté.

<div class="schema" id="schema-acces" data-schema="trajet:acces"></div>

## Que fait Hermes d'une tâche ?

Du message tapé sur ton téléphone jusqu'au résultat.

<div class="schema" id="schema-tache" data-schema="trajet:tache"></div>

## Comment s'exécute une fonction Bash ?

C'est le vrai code de `demander`, dans `install.sh`. Avance ligne par ligne et regarde la mémoire se remplir.

<div class="schema" id="schema-fonction" data-schema="fonction">

@@ install.sh 62 73

</div>
