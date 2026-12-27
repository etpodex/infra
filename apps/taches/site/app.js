// Appli « Tâches » : ta todo list, et le suivi de ce qu'Hermes en fait.
// La liste « À faire » est la colonne « triage » du tableau Kanban d'Hermes : rien n'y démarre
// seul. Cocher une ligne la passe en « ready », et Hermes la prend dans la minute.
// Quand : chargée par index.html à chaque ouverture de la page.
// Sécurité : les textes viennent d'un agent IA. Ils sont toujours placés avec textContent,
// jamais innerHTML : un texte piégé s'affiche, il ne s'exécute pas.
'use strict';

const API = '/api/plugins/kanban';
const $ = (selecteur, parent = document) => parent.querySelector(selecteur);

// Les colonnes d'Hermes, regroupées selon ce qu'elles veulent dire pour toi.
const GROUPES = [
  { nom: 'Hermes attend ta réponse', colonnes: ['blocked'] },
  { nom: 'À faire', colonnes: ['triage'] },
  { nom: 'En cours', colonnes: ['running', 'review'] },
  { nom: 'En attente', colonnes: ['ready', 'todo', 'scheduled'] },
  { nom: 'Terminées', colonnes: ['done'] },
];
const STATUTS = {
  triage: 'Dans ta liste, rien ne démarre', todo: 'Attend une autre tâche', scheduled: 'Programmée',
  ready: 'Prête, Hermes la prendra à son tour', running: 'Hermes y travaille',
  review: 'En relecture', blocked: 'Hermes attend ta réponse', done: 'Terminée et relue',
  archived: 'Retirée',
};
const MAX_TERMINEES = 15;
// Hermes range en « triage » une carte bloquée deux fois : elle attend une réponse, ce n'est pas
// une ligne de la liste.
const attend = t => t.status === 'blocked' || (t.status === 'triage' && t.block_recurrences >= 2);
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
// Une ligne à faire : la case lance Hermes, le texte ouvre la modification.
function ligne(tache) {
  const l = element('div', 'ligne');
  const zone = element('label', 'case');
  const coche = element('input');
  coche.type = 'checkbox';
  coche.id = 'case-' + tache.id;
  coche.setAttribute('aria-label', `Confier à Hermes : ${tache.title}`);
  coche.addEventListener('change', () => confier(tache, coche));
  zone.append(coche);
  const texte = element('button', 'intitule');
  texte.id = 'texte-' + tache.id;
  texte.append(element('strong', '', tache.title));
  if (tache.body) texte.append(element('span', '', tache.body));
  texte.addEventListener('click', () => modifier(tache.id));
  l.append(zone, texte);
  return l;
}

const changer = (id, corps) => appeler('/tasks/' + encodeURIComponent(id), 'PATCH', corps);

async function confier(tache, coche) {
  coche.disabled = true;
  try {
    // « assignee » : sans agent désigné, la tâche attendrait pour toujours.
    await changer(tache.id, { status: 'ready', assignee: 'default' });
    annoncer(`« ${tache.title} » est confiée à Hermes.`, () => changer(tache.id, { status: 'triage' }));
    await rafraichir();
  } catch (e) {
    coche.checked = false;
    coche.disabled = false;
    await rafraichir();   // réponse perdue en route ? le tableau dit si la tâche est partie
    signaler($('#etat'), e);
  }
}

// Un message en bas de l'écran, avec un bouton pour revenir en arrière.
// Il reste affiché jusqu'à ton choix : pas de délai pour se corriger.
function annoncer(texte, annuler) {
  const a = $('#annonce');
  const [non, oui] = a.querySelectorAll('button');
  const cacher = () => { a.hidden = true; $('#listes').focus({ preventScroll: true }); };
  $('span', a).textContent = texte;
  oui.onclick = cacher;
  non.onclick = async () => {
    cacher();
    try { await annuler(); await rafraichir(); } catch (e) { signaler($('#etat'), e); }
  };
  a.hidden = false;
  oui.focus({ preventScroll: true });   // la case cochée a disparu : le clavier continue ici
}

function carte(tache) {
  const c = element('button', 'carte' + (attend(tache) ? ' attend' : ''));
  c.append(element('strong', '', tache.title));
  const debut = tache.current_run_started_at || tache.started_at;
  let ligne = STATUTS[attend(tache) ? 'blocked' : tache.status];
  if (tache.status === 'running' && debut) ligne += `, commencé ${ilYA(debut)}`;
  if ((tache.status === 'done' || attend(tache)) && tache.latest_summary) ligne = tache.latest_summary;
  c.append(element('span', '', ligne));
  c.addEventListener('click', () => ouvrir(tache.id));
  return c;
}

let appui = false;
addEventListener('pointerdown', () => { appui = true; });
['pointerup', 'pointercancel'].forEach(e => addEventListener(e, () => { appui = false; }));

async function rafraichir() {
  const etat = $('#etat');
  try {
    const tableau = await appeler('/board');
    if (appui) return;   // ne pas décaler la liste sous le doigt
    const par = Object.fromEntries(tableau.columns.map(c => [c.name, c.tasks]));
    par.blocked = [...par.blocked, ...par.triage.filter(attend)];
    par.triage = par.triage.filter(t => !attend(t));
    const blocs = [];
    for (const groupe of GROUPES) {
      const taches = groupe.colonnes.flatMap(c => par[c] || []);
      const aFaire = groupe.colonnes[0] === 'triage';
      if (!taches.length && !aFaire) continue;
      const bloc = element('section');
      bloc.append(element('h3', '', `${groupe.nom} (${taches.length})`));
      const visibles = groupe.nom === 'Terminées' ? taches.slice(0, MAX_TERMINEES) : taches;
      bloc.append(...visibles.map(aFaire ? ligne : carte));
      if (!taches.length) bloc.append(element('p', 'vide', 'Rien à faire. Ajoute une ligne en bas, ou demande à Hermes de le faire.'));
      blocs.push(bloc);
    }
    const choisi = document.activeElement.id;   // la liste est refaite : garder la place du clavier
    $('#listes').replaceChildren(...blocs);
    if (choisi) document.getElementById(choisi)?.focus({ preventScroll: true });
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
    blocked: [enPause ? ['Relancer', 'ready', false] : ['Répondre et relancer', 'ready', true]],
    done: [['Demander une correction', 'ready', true]],
    ready: [['Remettre dans la liste', 'triage', false]],
    running: [['Mettre en pause', 'blocked', false]],
  }[statut] || [];
}

async function ouvrir(id) {
  let d;
  try { d = await appeler('/tasks/' + encodeURIComponent(id)); } catch (e) { return signaler($('#etat'), e); }
  const t = d.task;
  $('#d-titre').textContent = t.title;
  $('#d-statut').textContent = STATUTS[attend(t) ? 'blocked' : t.status] || t.status;
  const contenu = [];
  const bloc = (titre, texte) => texte && contenu.push(element('h3', '', titre), element('p', 'texte', texte));
  const resume = t.latest_summary || t.result;
  bloc(attend(t) ? 'Ce que dit Hermes' : 'Résultat', resume);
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
  const boutons = boutonsPour(attend(t) ? 'blocked' : t.status, resume === PAUSE).map(([texte, statut, obligatoire], i) =>
    action(texte, i ? 'second' : 'principal', async () => {
      const message = champ.value.trim();
      if (obligatoire && !message) { champ.focus(); throw new Error("Écris d'abord ton message à Hermes."); }
      await envoyerMessage(id, champ);
      await appeler('/tasks/' + encodeURIComponent(id), 'PATCH',
        statut === 'blocked' ? { status: statut, block_reason: PAUSE } : { status: statut });
    }));
  // Un message sans changer l'état : lu par l'agent à son prochain passage.
  if (t.status !== 'done' && !attend(t)) {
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
  zone.scrollIntoView({ block: 'nearest' });   // sinon invisible en bas d'une longue liste
}

// ---------- Ajouter et modifier ----------
$('#ajouter').addEventListener('submit', async evenement => {
  evenement.preventDefault();
  const f = evenement.currentTarget;
  const titre = f.titre.value.trim();
  if (!titre) return;
  const bouton = $('button', f);
  bouton.disabled = true;
  try {
    await appeler('/tasks', 'POST', { title: titre, assignee: 'default', triage: true });
    f.reset();
    await rafraichir();
  } catch (e) {
    signaler($('#etat'), e);
  } finally {
    bouton.disabled = false;
  }
});

let modifiee;   // la tâche ouverte dans la fenêtre « Modifier »
async function modifier(id) {
  try { modifiee = (await appeler('/tasks/' + encodeURIComponent(id))).task; } catch (e) { return signaler($('#etat'), e); }
  const f = $('#formulaire');
  f.titre.value = modifiee.title;
  f.details.defaultValue = modifiee.body || '';
  f.details.value = f.details.defaultValue;
  $('.erreur', f).hidden = true;
  $('#modifier').showModal();
}

$('#formulaire').addEventListener('submit', async evenement => {
  evenement.preventDefault();
  const f = evenement.currentTarget;
  const { id } = modifiee;
  const choix = evenement.submitter?.value;
  const boutons = [...f.querySelectorAll('button')];
  boutons.forEach(b => { b.disabled = true; });
  try {
    if (choix === 'retirer') {
      await changer(id, { status: 'archived' });
      annoncer(`« ${modifiee.title} » est retirée.`, () => changer(id, { status: 'triage' }));
    } else {
      const title = f.titre.value.trim();
      if (!title) throw new Error('Écris ce qu\'il y a à faire.');
      // Seulement ce que tu as changé : Hermes a pu modifier le reste entre-temps.
      const corps = {};
      if (title !== modifiee.title) corps.title = title;
      if (f.details.value !== f.details.defaultValue) corps.body = f.details.value.trim();
      if (Object.keys(corps).length) await changer(id, corps);
      if (choix === 'lancer') {
        await changer(id, { status: 'ready', assignee: 'default' });
        annoncer(`« ${title} » est confiée à Hermes.`, () => changer(id, { status: 'triage' }));
      }
    }
    $('#modifier').close();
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
