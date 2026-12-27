// Appli « Tâches » : ta todo list, et le suivi de ce que Claude et Hermes en font.
// Chaque ligne appartient à l'une des deux IA. Celles d'Hermes sont dans son tableau Kanban, celles
// de Claude dans stack/claude/taches.py, qui répond avec les mêmes mots. « À faire » est l'état
// « triage » : rien n'y démarre seul. Cocher une ligne la passe en « ready », et l'IA la prend.
// Les onglets séparent plusieurs todo lists. L'onglet d'une ligne est son champ « tenant », prévu
// par le tableau d'Hermes et repris par taches.py. Ce champ ne change plus ensuite : renommer un onglet
// change seulement le nom affiché, gardé par taches.py. Tous tes appareils voient les mêmes onglets.
// Quand : chargée par index.html à chaque ouverture de la page.
// Sécurité : les textes viennent d'un agent IA. Ils sont toujours placés avec textContent,
// jamais innerHTML : un texte piégé s'affiche, il ne s'exécute pas.
'use strict';

const IAS = {
  claude: { nom: 'Claude', api: '/claude' },
  hermes: { nom: 'Hermes', api: '/api/plugins/kanban' },
};
const $ = (selecteur, parent = document) => parent.querySelector(selecteur);

// Les colonnes d'Hermes, regroupées selon ce qu'elles veulent dire pour toi.
const GROUPES = [
  { nom: 'On attend ta réponse', colonnes: ['blocked'] },
  { nom: 'À faire', colonnes: ['triage'] },
  { nom: 'En cours', colonnes: ['running', 'review'] },
  { nom: 'En attente', colonnes: ['ready', 'todo', 'scheduled'] },
  { nom: 'Terminées', colonnes: ['done'] },
];
const statut = (etat, ia) => ({
  triage: 'Dans ta liste, rien ne démarre', todo: 'Attend une autre tâche', scheduled: 'Programmée',
  ready: `Prête, ${ia} la prendra à son tour`, running: `${ia} y travaille`,
  review: 'En relecture', blocked: `${ia} attend ta réponse`, done: 'Terminée',
  archived: 'Retirée',
}[etat] || etat);
const MAX_TERMINEES = 15;
// Hermes range en « triage » une carte bloquée deux fois : elle attend une réponse, ce n'est pas
// une ligne de la liste.
const attend = t => t.status === 'blocked' || (t.status === 'triage' && t.block_recurrences >= 2);
const PAUSE = "Mis en pause depuis le téléphone. L'agent s'arrête en 2 minutes environ.";

// Appelle une IA. Pour Hermes, le navigateur joint tout seul le cookie de connexion (même adresse).
// Pour Claude, Tailscale ajoute ton nom.
async function appeler(ia, chemin, methode = 'GET', corps) {
  const { nom, api } = IAS[ia];
  const reponse = await fetch(api + chemin, {
    method: methode,
    headers: corps ? { 'Content-Type': 'application/json' } : {},
    body: corps ? JSON.stringify(corps) : undefined,
  });
  if (ia === 'hermes' && reponse.status === 401) {   // pas connecté : page de connexion d'Hermes, puis retour ici
    location.href = '/login?next=' + encodeURIComponent('/taches/');
    throw new Error('Connexion à Hermes nécessaire.');
  }
  const donnees = await reponse.json().catch(() => ({}));
  if (reponse.status >= 500) throw new Error(`${nom} ne répond pas. Il redémarre peut-être : réessaie dans une minute.`);
  if (!reponse.ok) {
    const detail = typeof donnees.detail === 'string' ? ` (${donnees.detail})` : '';
    throw new Error(`${nom} a refusé la demande${detail}.`);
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
// Une ligne à faire : la case lance l'IA, le texte ouvre la modification.
function ligne(tache) {
  const l = element('div', 'ligne');
  const zone = element('label', 'case');
  const coche = element('input');
  coche.type = 'checkbox';
  coche.id = 'case-' + tache.id;
  coche.setAttribute('aria-label', `Confier à ${IAS[tache.ia].nom} : ${tache.title}`);
  coche.addEventListener('change', () => confier(tache, coche));
  zone.append(coche);
  const texte = element('button', 'intitule');
  texte.id = 'texte-' + tache.id;
  texte.append(element('strong', '', tache.title));
  if (tache.body) texte.append(element('span', '', tache.body));
  texte.addEventListener('click', () => modifier(tache));
  l.append(zone, texte, element('span', 'ia', IAS[tache.ia].nom));
  return l;
}

const adresse = tache => '/tasks/' + encodeURIComponent(tache.id);
const changer = (tache, corps) => appeler(tache.ia, adresse(tache), 'PATCH', corps);
// « assignee » : sans agent désigné, une tâche d'Hermes attendrait pour toujours. Claude l'ignore.
const lancer = tache => changer(tache, { status: 'ready', assignee: 'default' });
// Sans onglet, « tenant » n'est pas envoyé : la ligne va dans « Principale ».
const creer = (ia, title, body, tenant) =>
  appeler(ia, '/tasks', 'POST', { title, body: body || '', assignee: 'default', triage: true, ...(tenant ? { tenant } : {}) });

async function confier(tache, coche) {
  coche.disabled = true;
  try {
    await lancer(tache);
    annoncer(`« ${tache.title} » est confiée à ${IAS[tache.ia].nom}.`, () => changer(tache, { status: 'triage' }));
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
  c.append(element('span', 'ia', IAS[tache.ia].nom), element('strong', '', tache.title));
  const debut = tache.current_run_started_at || tache.started_at;
  let ligne = statut(attend(tache) ? 'blocked' : tache.status, IAS[tache.ia].nom);
  if (tache.status === 'running' && debut) ligne += `, commencé ${ilYA(debut)}`;
  if ((tache.status === 'done' || (tache.ia === 'claude' && tache.status === 'ready') || attend(tache)) && tache.latest_summary) ligne = tache.latest_summary;
  c.append(element('span', '', ligne));
  c.addEventListener('click', () => ouvrir(tache));
  return c;
}

let appui = false;
addEventListener('pointerdown', () => { appui = true; });
['pointerup', 'pointercancel'].forEach(e => addEventListener(e, () => { appui = false; }));

// Les tâches d'une IA, ou un message si elle ne répond pas : l'autre reste utilisable.
async function lire(ia) {
  const { nom } = IAS[ia];
  try {
    const recu = await appeler(ia, ia === 'hermes' ? '/board' : '/tasks');
    if (recu.onglets) noms = recu.onglets;
    const taches = recu.tasks || recu.columns.flatMap(c => c.tasks);
    const absent = recu.connecte === false && 'Claude n\'est pas encore connecté : sudo ./scripts/claude-serveur.sh connecter';
    return { lu: true, taches: taches.map(t => ({ ...t, ia })), absent };
  } catch (e) {
    // fetch échoue avec TypeError quand le serveur est injoignable
    return { taches: [], injoignable: e instanceof TypeError, absent: e instanceof TypeError ? `${nom} est injoignable.` : e.message };
  }
}

// ---------- Les onglets ----------
const PRINCIPALE = 'Principale';
const ongletDe = t => t.tenant || '';                 // "" : l'onglet « Principale »
let noms = {};                                        // onglet -> nom affiché, donné par taches.py
const nomOnglet = o => noms[o] || o || PRINCIPALE;
const nommer = (cle, nom) => appeler('claude', '/onglets', 'POST', { cle, nom });
let onglet = localStorage.getItem('onglet') || '';
let onglets = [''];                                   // la liste affichée, refaite à chaque lecture
let complet = false;                                  // les deux IA ont répondu à la dernière lecture
let derniere = [];                                    // les tâches lues en dernier, pour les onglets

function listerOnglets(toutes) {
  const cles = new Set([...toutes.map(ongletDe), ...Object.keys(noms)]);
  cles.delete('');
  return ['', ...[...cles].sort((a, b) => nomOnglet(a).localeCompare(nomOnglet(b), 'fr', { sensitivity: 'base' }))];
}

function choisirOnglet(o, avecFocus) {
  onglet = o;
  localStorage.setItem('onglet', o);
  afficher();
  if (avecFocus) document.getElementById(idOnglet(o))?.focus();
}
const idOnglet = o => o ? 'onglet-n-' + encodeURIComponent(o) : 'onglet-principale';

function dessinerOnglets(toutes) {
  const barre = $('#onglets [role=tablist]');
  barre.replaceChildren(...onglets.map(o => {
    const b = element('button', 'onglet');
    b.type = 'button';
    b.id = idOnglet(o);
    b.setAttribute('role', 'tab');
    b.setAttribute('aria-selected', String(o === onglet));
    b.tabIndex = o === onglet ? 0 : -1;               // flèches gauche et droite entre les onglets
    b.append(element('span', '', nomOnglet(o)));
    const ici = toutes.filter(t => ongletDe(t) === o);
    const aFaire = ici.filter(t => t.status === 'triage' && !attend(t)).length;
    if (aFaire) b.append(element('span', 'nombre', String(aFaire)));
    if (ici.some(attend)) {                           // une question d'une IA : visible depuis tous les onglets
      const q = element('span', 'question', '?');
      q.title = 'Une IA attend ta réponse';
      b.append(q);
    }
    b.setAttribute('aria-label', `${nomOnglet(o)}, ${aFaire} à faire${ici.some(attend) ? ', une IA attend ta réponse' : ''}`);
    b.addEventListener('click', () => choisirOnglet(o));
    return b;
  }));
  $('#listes').setAttribute('aria-labelledby', idOnglet(onglet));
  if (montre !== onglet) {                            // onglet choisi hors de l'écran : la barre défile jusqu'à lui
    document.getElementById(idOnglet(onglet))?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    montre = onglet;
  }
}
let montre;

$('#onglets [role=tablist]').addEventListener('keydown', e => {
  const i = onglets.indexOf(onglet);
  const vers = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: onglets.length - 1 }[e.key];
  if (vers === undefined) return;
  e.preventDefault();
  choisirOnglet(onglets[(vers + onglets.length) % onglets.length], true);
});

const fenetreOnglet = $('#nom-onglet');
let renomme;                                          // l'onglet à renommer, ou null pour en créer un
function demanderNom(o) {
  renomme = o;
  const f = $('form', fenetreOnglet);
  $('h2', f).textContent = o === null ? 'Nouvel onglet' : `Renommer « ${nomOnglet(o)} »`;
  $('.principal', f).textContent = o === null ? 'Créer' : 'Renommer';
  f.nom.value = o === null ? '' : nomOnglet(o);
  $('.erreur', f).hidden = true;
  fenetreOnglet.showModal();
  f.nom.select();
}
$('#nouvel-onglet').addEventListener('click', () => demanderNom(null));
$('#renommer-onglet').addEventListener('click', () => demanderNom(onglet));
$('form', fenetreOnglet).addEventListener('submit', async e => {
  e.preventDefault();
  const f = e.currentTarget;
  const bouton = $('.principal', f);
  const cible = renomme;
  const nom = f.nom.value.trim().replace(/\s+/g, ' ');
  bouton.disabled = true;
  try {
    if (!nom) throw new Error("Donne un nom à l'onglet.");
    const pareil = onglets.find(o => o !== cible && nomOnglet(o).localeCompare(nom, 'fr', { sensitivity: 'base' }) === 0);
    if (pareil !== undefined && cible !== null) throw new Error('Un autre onglet porte déjà ce nom.');
    let o = cible ?? pareil;                          // créer un nom déjà pris : on va simplement dans cet onglet
    if (pareil === undefined) {
      // Un ancien onglet renommé a pu garder ce mot comme clé : en prendre une autre.
      o ??= onglets.includes(nom) ? `${nom} ${Date.now().toString(36)}` : nom;
      await nommer(o, nom);
      noms[o] = nom;
    }
    fenetreOnglet.close();
    choisirOnglet(o);
    if (cible === null) $('#ajouter').titre.focus({ preventScroll: true });
  } catch (erreur) {
    signaler($('.erreur', f), erreur);
  } finally {
    bouton.disabled = false;
  }
});

// Supprimer un onglet : seulement quand plus rien n'y est en cours. Les tâches terminées sont retirées.
async function supprimerOnglet() {
  const finies = derniere.filter(t => ongletDe(t) === onglet);
  if (finies.some(t => t.status !== 'done')) return;
  if (!confirm(`Supprimer l'onglet « ${nomOnglet(onglet)} »${finies.length ? ` et ses ${finies.length} tâches terminées` : ''} ?`)) return;
  try {
    for (const t of finies) await changer(t, { status: 'archived' });
    await nommer(onglet, '');
    delete noms[onglet];
    onglet = '';
    localStorage.setItem('onglet', '');
    await rafraichir();
  } catch (e) {
    await rafraichir();
    signaler($('#etat'), e);
  }
}

async function rafraichir() {
  const etat = $('#etat');
  const lus = await Promise.all(Object.keys(IAS).map(lire));
  if (appui) return;   // ne pas décaler la liste sous le doigt
  if (lus.every(l => l.injoignable)) {   // garder la liste affichée
    etat.textContent = 'Serveur injoignable. Vérifie que Tailscale est activé sur ce téléphone.';
    etat.className = 'erreur';
    return;
  }
  complet = lus.every(l => l.lu);
  derniere = lus.flatMap(l => l.taches);
  afficher();
  const actives = Object.keys(IAS).filter(ia => derniere.some(t => t.ia === ia && ['running', 'review'].includes(t.status)));
  const absents = lus.map(l => l.absent).filter(Boolean);
  etat.textContent = absents.join(' ') || (actives.map(ia => `${IAS[ia].nom} travaille.`).join(' ') || 'Rien en cours.');
  etat.className = absents.length ? 'erreur' : '';
}

// Dessine les onglets et la liste de l'onglet choisi, avec les tâches déjà lues.
function afficher() {
  onglets = listerOnglets(derniere);
  if (!onglets.includes(onglet)) onglet = '';        // onglet supprimé depuis un autre appareil
  const choisi = document.activeElement.id;          // la liste est refaite : garder la place du clavier
  dessinerOnglets(derniere);
  $('#renommer-onglet').setAttribute('aria-label', `Renommer l'onglet « ${nomOnglet(onglet)} »`);
  $('#ajouter').titre.placeholder = `Ajouter à « ${nomOnglet(onglet)} »…`;
  const toutes = derniere.filter(t => ongletDe(t) === onglet);
  const blocs = [];
  for (const groupe of GROUPES) {
    const aFaire = groupe.colonnes[0] === 'triage';
    const taches = toutes.filter(t => groupe.colonnes.includes(attend(t) ? 'blocked' : t.status));
    if (aFaire) taches.sort((a, b) => a.created_at - b.created_at);
    if (groupe.nom === 'Terminées') taches.sort((a, b) => fin(b) - fin(a));
    if (!taches.length && !aFaire) continue;
    const bloc = element('section');
    bloc.append(element('h3', '', `${groupe.nom} (${taches.length})`));
    const visibles = groupe.nom === 'Terminées' ? taches.slice(0, MAX_TERMINEES) : taches;
    bloc.append(...visibles.map(aFaire ? ligne : carte));
    if (!taches.length) bloc.append(element('p', 'vide', 'Rien à faire. Ajoute une ligne en bas.'));
    blocs.push(bloc);
  }
  if (onglet && complet && toutes.every(t => t.status === 'done')) {
    const b = element('button', 'discret', `Supprimer l'onglet « ${nomOnglet(onglet)} »`);
    b.type = 'button';
    b.id = 'supprimer-onglet';
    b.addEventListener('click', supprimerOnglet);
    blocs.push(b);
  }
  $('#listes').replaceChildren(...blocs);
  if (choisi) document.getElementById(choisi)?.focus({ preventScroll: true });
}
const fin = t => t.completed_at || t.updated_at || t.created_at;

// ---------- Le détail ----------
function boutonsPour(etat, enPause) {
  // [texte, statut visé, message obligatoire ?]
  return {
    blocked: [enPause ? ['Relancer', 'ready', false] : ['Répondre et relancer', 'ready', true]],
    done: [['Demander une correction', 'ready', true]],
    ready: [['Remettre dans la liste', 'triage', false]],
    running: [['Mettre en pause', 'blocked', false]],
  }[etat] || [];
}

async function ouvrir(tache) {
  const { nom } = IAS[tache.ia];
  let d;
  try { d = await appeler(tache.ia, adresse(tache)); } catch (e) { return signaler($('#etat'), e); }
  const t = d.task;
  $('#d-titre').textContent = t.title;
  $('#d-statut').textContent = statut(attend(t) ? 'blocked' : t.status, nom);
  $('#d-pour').textContent = `Ton message à ${nom}`;
  const contenu = [];
  const bloc = (titre, texte) => texte && contenu.push(element('h3', '', titre), element('p', 'texte', texte));
  const resume = t.latest_summary || t.result;
  bloc(attend(t) ? `Ce que dit ${nom}` : 'Résultat', resume);
  if (d.attachments.length) {
    contenu.push(element('h3', '', 'Fichiers'));
    for (const f of d.attachments) {
      const lien = element('a', '', f.filename || 'fichier');
      lien.href = `${IAS[tache.ia].api}/attachments/${encodeURIComponent(f.id)}`;
      lien.download = f.filename || '';
      contenu.push(lien);
    }
  }
  bloc('Demande', t.body);
  const messages = d.comments.filter(c => c.body !== resume);   // déjà affiché plus haut
  if (messages.length) {
    contenu.push(element('h3', '', 'Messages'));
    for (const c of messages) {
      const m = element('div', 'message');
      m.append(element('small', '', `${['default', 'claude'].includes(c.author) ? nom : 'Toi'}, ${ilYA(c.created_at)}`), element('p', 'texte', c.body));
      contenu.push(m);
    }
  }
  $('#d-contenu').replaceChildren(...contenu);

  const boite = $('#detail');
  $('.erreur', boite).hidden = true;
  const champ = $('#d-reponse textarea');
  champ.value = '';
  const boutons = boutonsPour(attend(t) ? 'blocked' : t.status, resume === PAUSE).map(([texte, etat, obligatoire], i) =>
    action(texte, i ? 'second' : 'principal', async () => {
      const message = champ.value.trim();
      if (obligatoire && !message) { champ.focus(); throw new Error(`Écris d'abord ton message à ${nom}.`); }
      await envoyerMessage(tache, champ);
      await changer(tache, etat === 'blocked' ? { status: etat, block_reason: PAUSE } : { status: etat });
    }));
  // Un message sans changer l'état : lu par l'agent à son prochain passage.
  if (t.status !== 'done' && !attend(t)) {
    boutons.push(action('Ajouter un message', 'second', async () => {
      if (!champ.value.trim()) { champ.focus(); throw new Error(`Écris d'abord ton message à ${nom}.`); }
      await envoyerMessage(tache, champ);
    }));
  }
  if (t.status !== 'running') {
    boutons.push(action('Retirer de la liste', 'discret', async () => {
      await changer(tache, { status: 'archived' });
    }));
  }
  $('#d-actions').replaceChildren(...boutons);
  if (!boite.open) boite.showModal();
}

// Le champ est vidé dès que le message est parti : un second essai ne l'envoie pas en double.
async function envoyerMessage(tache, champ) {
  const message = champ.value.trim();
  if (!message) return;
  await appeler(tache.ia, adresse(tache) + '/comments', 'POST', { body: message });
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
    await creer(f.ia.value, titre, '', onglet);
    f.titre.value = '';
    await rafraichir();
  } catch (e) {
    signaler($('#etat'), e);
  } finally {
    bouton.disabled = false;
  }
});

// L'IA choisie en bas de l'écran est retenue sur cet appareil.
const choixIA = $('#ajouter').ia;
choixIA.value = localStorage.getItem('ia') === 'hermes' ? 'hermes' : 'claude';
$('#ajouter').addEventListener('change', () => localStorage.setItem('ia', choixIA.value));

let modifiee;   // la tâche ouverte dans la fenêtre « Modifier »
async function modifier(tache) {
  try { modifiee = { ...(await appeler(tache.ia, adresse(tache))).task, ia: tache.ia }; } catch (e) { return signaler($('#etat'), e); }
  const f = $('#formulaire');
  f.titre.value = modifiee.title;
  f.ia.value = modifiee.ia;
  f.details.defaultValue = modifiee.body || '';
  f.details.value = f.details.defaultValue;
  // L'onglet de la ligne, même s'il vient d'apparaître sur un autre appareil : sinon elle partirait dans « Principale ».
  const choix = onglets.includes(ongletDe(modifiee)) ? onglets : [...onglets, ongletDe(modifiee)];
  f.onglet.replaceChildren(...choix.map(o => new Option(nomOnglet(o), o)));
  f.onglet.value = ongletDe(modifiee);
  $('.erreur', f).hidden = true;
  $('#modifier').showModal();
}

$('#formulaire').addEventListener('submit', async evenement => {
  evenement.preventDefault();
  const f = evenement.currentTarget;
  let tache = modifiee;
  const choix = evenement.submitter?.value;
  const boutons = [...f.querySelectorAll('button')];
  boutons.forEach(b => { b.disabled = true; });
  try {
    if (choix === 'retirer') {
      await changer(tache, { status: 'archived' });
      annoncer(`« ${tache.title} » est retirée.`, () => changer(tache, { status: 'triage' }));
    } else {
      const title = f.titre.value.trim();
      if (!title) throw new Error('Écris ce qu\'il y a à faire.');
      const details = f.details.value.trim();
      const vers = f.onglet.value;
      // Changer d'IA, ou d'onglet chez Hermes (son tableau ne le permet pas) : nouvelle ligne, l'ancienne est retirée.
      if (f.ia.value !== tache.ia || (vers !== ongletDe(tache) && tache.ia === 'hermes')) {
        const neuve = { ...(await creer(f.ia.value, title, details, vers)).task, ia: f.ia.value };
        await changer(tache, { status: 'archived' });
        modifiee = tache = neuve;
      } else {
        // Seulement ce que tu as changé : l'IA a pu modifier le reste entre-temps.
        const corps = {};
        if (title !== tache.title) corps.title = title;
        if (f.details.value !== f.details.defaultValue) corps.body = details;
        if (vers !== ongletDe(tache)) corps.tenant = vers;
        if (Object.keys(corps).length) await changer(tache, corps);
      }
      if (choix === 'lancer') {
        await lancer(tache);
        annoncer(`« ${title} » est confiée à ${IAS[tache.ia].nom}.`, () => changer(tache, { status: 'triage' }));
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
