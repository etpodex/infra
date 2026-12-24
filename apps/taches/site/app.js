// Appli « Tâches » : affiche et pilote le tableau Kanban d'Hermes depuis un téléphone.
// Quand : chargée par index.html à chaque ouverture de la page.
// Sécurité : les textes viennent d'un agent IA. Ils sont toujours placés avec textContent,
// jamais innerHTML : un texte piégé s'affiche, il ne s'exécute pas.
'use strict';

const API = '/api/plugins/kanban';
const $ = (selecteur, parent = document) => parent.querySelector(selecteur);

// Les colonnes d'Hermes, regroupées selon ce qu'elles veulent dire pour toi.
const GROUPES = [
  { nom: 'Hermes attend ta réponse', colonnes: ['blocked'] },
  { nom: 'En cours', colonnes: ['running', 'review'] },
  { nom: 'En attente', colonnes: ['ready', 'todo', 'scheduled'] },
  { nom: 'Brouillons', colonnes: ['triage'] },
  { nom: 'Terminées', colonnes: ['done'] },
];
const STATUTS = {
  triage: 'Brouillon, rien ne démarre', todo: 'Attend une autre tâche', scheduled: 'Programmée',
  ready: 'Prête, Hermes la prendra à son tour', running: 'Hermes y travaille',
  review: 'En relecture', blocked: 'Hermes attend ta réponse', done: 'Terminée et relue',
  archived: 'Retirée',
};
const MAX_TERMINEES = 15;
const PAUSE = "Mis en pause depuis le téléphone. L'agent s'arrête en 2 minutes environ.";

// Appelle Hermes. Le navigateur joint tout seul le cookie de connexion (même adresse).
async function appeler(chemin, methode = 'GET', corps) {
  const reponse = await fetch(API + chemin, {
    method: methode,
    headers: corps ? { 'Content-Type': 'application/json' } : {},
    body: corps ? JSON.stringify(corps) : undefined,
  });
  if (reponse.status === 401) {   // pas connecté : page de connexion d'Hermes, puis retour ici
    location.href = '/login?next=' + encodeURIComponent('/taches/');
    throw new Error('Connexion à Hermes nécessaire.');
  }
  const donnees = await reponse.json().catch(() => ({}));
  if (reponse.status >= 500) throw new Error('Hermes ne répond pas. Il redémarre peut-être : réessaie dans une minute.');
  if (!reponse.ok) {
    const detail = typeof donnees.detail === 'string' ? ` (${donnees.detail})` : '';
    throw new Error(`Hermes a refusé la demande${detail}.`);
  }
  return donnees;
}

function element(balise, classe, texte) {
  const e = document.createElement(balise);
  if (classe) e.className = classe;
  if (texte) e.textContent = texte;
  return e;
}

function ilYA(secondes) {
  const minutes = Math.floor((Date.now() / 1000 - secondes) / 60);
  if (minutes < 1) return "à l'instant";
  if (minutes < 60) return `il y a ${minutes} min`;
  if (minutes < 1440) return `il y a ${Math.floor(minutes / 60)} h`;
  return `il y a ${Math.floor(minutes / 1440)} j`;
}

// ---------- La liste ----------
function carte(tache) {
  const c = element('button', 'carte' + (tache.status === 'blocked' ? ' attend' : ''));
  c.append(element('strong', '', tache.title));
  const debut = tache.current_run_started_at || tache.started_at;
  let ligne = STATUTS[tache.status];
  if (tache.status === 'running' && debut) ligne += `, commencé ${ilYA(debut)}`;
  if (['done', 'blocked'].includes(tache.status) && tache.latest_summary) ligne = tache.latest_summary;
  c.append(element('span', '', ligne));
  c.addEventListener('click', () => ouvrir(tache.id));
  return c;
}

async function rafraichir() {
  const etat = $('#etat');
  try {
    const tableau = await appeler('/board');
    const par = Object.fromEntries(tableau.columns.map(c => [c.name, c.tasks]));
    const blocs = [];
    for (const groupe of GROUPES) {
      const taches = groupe.colonnes.flatMap(c => par[c] || []);
      if (!taches.length) continue;
      const bloc = element('section');
      bloc.append(element('h3', '', `${groupe.nom} (${taches.length})`));
      const visibles = groupe.nom === 'Terminées' ? taches.slice(0, MAX_TERMINEES) : taches;
      bloc.append(...visibles.map(carte));
      blocs.push(bloc);
    }
    if (!blocs.length) {
      blocs.push(element('p', 'vide', 'Aucune tâche. Ajoute la première : Hermes la prendra dans la minute.'));
    }
    $('#listes').replaceChildren(...blocs);
    const actives = (par.running || []).length + (par.review || []).length;
    etat.textContent = actives ? 'Hermes travaille.' : 'Hermes est libre.';
    etat.className = '';
  } catch (erreur) {
    // fetch échoue avec TypeError quand le serveur est injoignable
    etat.textContent = erreur instanceof TypeError
      ? 'Serveur injoignable. Vérifie que Tailscale est activé sur ce téléphone.' : erreur.message;
    etat.className = 'erreur';
  }
}

// ---------- Le détail ----------
function boutonsPour(statut, enPause) {
  // [texte, statut visé, message obligatoire ?]
  return {
    triage: [['Lancer', 'ready', false]],
    blocked: [enPause ? ['Relancer', 'ready', false] : ['Répondre et relancer', 'ready', true]],
    done: [['Demander une correction', 'ready', true]],
    ready: [['Repasser en brouillon', 'triage', false]],
    running: [['Mettre en pause', 'blocked', false]],
  }[statut] || [];
}

async function ouvrir(id) {
  let d;
  try { d = await appeler('/tasks/' + encodeURIComponent(id)); } catch (e) { return signaler($('#etat'), e); }
  const t = d.task;
  $('#d-titre').textContent = t.title;
  $('#d-statut').textContent = STATUTS[t.status] || t.status;
  const contenu = [];
  const bloc = (titre, texte) => texte && contenu.push(element('h3', '', titre), element('p', 'texte', texte));
  const resume = t.latest_summary || t.result;
  bloc(t.status === 'blocked' ? 'Ce que dit Hermes' : 'Résultat', resume);
  if (d.attachments.length) {
    contenu.push(element('h3', '', 'Fichiers'));
    for (const f of d.attachments) {
      const lien = element('a', '', f.filename || 'fichier');
      lien.href = `${API}/attachments/${encodeURIComponent(f.id)}`;
      lien.download = f.filename || '';
      contenu.push(lien);
    }
  }
  bloc('Demande', t.body);
  if (d.comments.length) {
    contenu.push(element('h3', '', 'Messages'));
    for (const c of d.comments) {
      const m = element('div', 'message');
      m.append(element('small', '', `${c.author === 'default' ? 'Hermes' : 'Toi'}, ${ilYA(c.created_at)}`), element('p', 'texte', c.body));
      contenu.push(m);
    }
  }
  $('#d-contenu').replaceChildren(...contenu);

  const boite = $('#detail');
  $('.erreur', boite).hidden = true;
  const champ = $('#d-reponse textarea');
  champ.value = '';
  const boutons = boutonsPour(t.status, resume === PAUSE).map(([texte, statut, obligatoire], i) =>
    action(texte, i ? 'second' : 'principal', async () => {
      const message = champ.value.trim();
      if (obligatoire && !message) { champ.focus(); throw new Error("Écris d'abord ton message à Hermes."); }
      await envoyerMessage(id, champ);
      await appeler('/tasks/' + encodeURIComponent(id), 'PATCH',
        statut === 'blocked' ? { status: statut, block_reason: PAUSE } : { status: statut });
    }));
  // Un message sans changer l'état : lu par l'agent à son prochain passage.
  if (!['blocked', 'done'].includes(t.status)) {
    boutons.push(action('Ajouter un message', 'second', async () => {
      if (!champ.value.trim()) { champ.focus(); throw new Error("Écris d'abord ton message à Hermes."); }
      await envoyerMessage(id, champ);
    }));
  }
  if (t.status !== 'running') {
    boutons.push(action('Retirer de la liste', 'discret', async () => {
      await appeler('/tasks/' + encodeURIComponent(id), 'PATCH', { status: 'archived' });
    }));
  }
  $('#d-actions').replaceChildren(...boutons);
  if (!boite.open) boite.showModal();
}

// Le champ est vidé dès que le message est parti : un second essai ne l'envoie pas en double.
async function envoyerMessage(id, champ) {
  const message = champ.value.trim();
  if (!message) return;
  await appeler(`/tasks/${encodeURIComponent(id)}/comments`, 'POST', { body: message });
  champ.value = '';
}

function action(texte, classe, faire) {
  const b = element('button', classe, texte);
  b.type = 'button';
  b.addEventListener('click', async () => {
    const tous = [...$('#d-actions').children];
    tous.forEach(x => { x.disabled = true; });
    try {
      await faire();
      $('#detail').close();
      await rafraichir();
    } catch (e) {
      signaler($('#detail .erreur'), e);
    } finally {
      tous.forEach(x => { x.disabled = false; });
    }
  });
  return b;
}

function signaler(zone, erreur) {
  zone.textContent = erreur instanceof TypeError
    ? 'Serveur injoignable. Vérifie que Tailscale est activé, puis réessaie.' : erreur.message;
  zone.classList.add('erreur');
  zone.hidden = false;
}

// ---------- Nouvelle tâche ----------
$('#ajouter').addEventListener('click', () => $('#nouvelle').showModal());

$('#formulaire').addEventListener('submit', async evenement => {
  evenement.preventDefault();
  const f = evenement.currentTarget;
  const brouillon = evenement.submitter?.value === 'brouillon';
  const reussi = f.reussi.value.trim();
  const boutons = [...f.querySelectorAll('button')];
  boutons.forEach(b => { b.disabled = true; });
  try {
    await appeler('/tasks', 'POST', {
      title: f.titre.value.trim(),
      body: `But : ${f.but.value.trim()}` + (reussi ? `\n\nC'est réussi si : ${reussi}` : ''),
      assignee: 'default',        // l'agent principal d'Hermes
      triage: brouillon,          // true : reste en brouillon, rien ne démarre
    });
    f.reset();
    $('.erreur', f).hidden = true;
    $('#nouvelle').close();
    await rafraichir();
  } catch (e) {
    signaler($('.erreur', f), e);
  } finally {
    boutons.forEach(b => { b.disabled = false; });
  }
});

document.querySelectorAll('[data-fermer]').forEach(b =>
  b.addEventListener('click', () => b.closest('dialog').close()));

// Mise à jour toutes les 10 secondes, seulement si la page est visible (batterie).
setInterval(() => { if (!document.hidden) rafraichir(); }, 10000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) rafraichir(); });
rafraichir();
