// Page du bouton : montre ce qui attend sur GitHub, puis demande la synchronisation.
// Quand : chargée par index.html à chaque ouverture.
// Les textes venus de GitHub passent par textContent : ils s'affichent, sans jamais s'exécuter.
'use strict';

const DEPOT = 'etpodex/infra';
const LIMITE = 30 * 60;      // au-delà de 30 minutes, systemd a arrêté la synchronisation
const $ = id => document.getElementById(id);
let demande = 0;             // heure du dernier clic, 0 si aucun clic n'attend de réponse
let dateAuClic = 0;          // date de l'état au moment du clic : si elle change, le serveur a réagi
let dernier = { version: '', date: 0 };   // dernier état reçu du serveur
let liste = 'Des changements attendent ton accord :';
let nouveautes = null;       // réponse de GitHub, null si inconnue
let versionComparee = '';
let compareA = 0;            // heure de la dernière réponse de GitHub

const maintenant = () => Date.now() / 1000;
// Dernier commit affiché, vide si GitHub n'a pas répondu
const tete = () => nouveautes ? nouveautes.commits.at(-1)?.sha || 'rien' : '';

// Demande à GitHub ce que main contient de plus que la version installée
async function comparer(version) {
  versionComparee = version;
  compareA = maintenant();
  nouveautes = null;
  if (!/^[0-9a-f]{40}$/.test(version)) return;
  try {
    const r = await fetch(`https://api.github.com/repos/${DEPOT}/compare/${version}...main`, { cache: 'no-store' });
    if (r.ok) nouveautes = await r.json();
  } catch { /* pas d'Internet : le bouton reste utilisable */ }
}

function afficher(texte, bouton, actif) {
  if ($('etat').textContent !== texte) $('etat').textContent = texte;
  $('lancer').textContent = bouton;
  $('lancer').disabled = !actif;
}

function afficherListe() {
  // Les commits de fusion répètent ce que disent les autres : on les saute
  const commits = (nouveautes?.commits || []).filter(c => c.parents.length === 1).reverse();
  const lignes = commits.slice(0, 5).map(c => c.commit.message.split('\n')[0]);
  if (commits.length > 5) lignes.push(`et ${commits.length - 5} de plus, à voir dans le code`);
  $('liste').replaceChildren(...lignes.map(texte => {
    const li = document.createElement('li');
    li.textContent = texte;
    return li;
  }));
  $('diff').hidden = !nouveautes?.ahead_by;
  if (nouveautes) $('diff').href = `https://github.com/${DEPOT}/compare/${versionComparee}...main`;
}

async function rafraichir(relireGithub) {
  let s;
  try {
    const r = await fetch('/sync/etat');
    if (!r.ok) throw new Error();
    s = await r.json();
  } catch {
    return afficher('Serveur injoignable. Il redémarre peut-être ce bouton : attends une minute.', 'Synchroniser', false);
  }
  dernier = s;
  if (relireGithub || s.version !== versionComparee || maintenant() - compareA > 300) await comparer(s.version);
  afficherListe();

  const enCours = s.etat === 'en-cours' && maintenant() - s.date < LIMITE;
  if (demande && s.date !== dateAuClic) demande = 0;       // le serveur a réagi au clic
  if (enCours) return afficher('Synchronisation en cours. Compte quelques minutes.', 'En cours…', false);
  if (demande && maintenant() - demande < 60) return afficher('Demande envoyée…', 'En cours…', false);
  if (demande) return afficher("Le serveur n'a pas réagi. En SSH : systemctl status infra-sync.path", 'Réessayer', true);
  if (s.etat === 'echec' || s.etat === 'en-cours') {
    const avis = !nouveautes ? ' Comparaison avec GitHub impossible pour le moment.'
      : liste.startsWith('La liste') ? ' ' + liste : '';
    return afficher('Échec de la dernière synchronisation. En SSH : sudo journalctl -u infra-sync -n 50.' + avis, 'Réessayer', true);
  }
  if (!s.version) return afficher('Première synchronisation : elle installe la dernière version de main, sans effacer tes données.', 'Synchroniser', true);
  if (!nouveautes) return afficher('Impossible de comparer avec GitHub pour le moment.', 'Synchroniser', true);
  const n = nouveautes.ahead_by;
  if (!n) return afficher(`À jour (version ${s.version.slice(0, 7)}).`, 'Rien à installer', false);
  afficher(liste, 'Installer ces changements', true);
}

$('lancer').addEventListener('click', async () => {
  afficher('Vérification…', 'En cours…', false);
  // main a pu bouger depuis l'affichage : on n'installe que ce que tu as sous les yeux
  const vue = tete();
  await comparer(dernier.version);
  if (tete() !== vue) {
    liste = 'La liste vient de changer, relis-la avant de cliquer :';
    return rafraichir(false);
  }
  liste = 'Des changements attendent ton accord :';
  dateAuClic = dernier.date;
  demande = maintenant();
  afficher('Demande envoyée…', 'En cours…', false);
  try {
    const r = await fetch('/sync/lancer', { method: 'POST' });
    if (!r.ok) throw new Error();
  } catch {
    demande = 0;
    afficher("La demande n'est pas partie. Réessaie.", 'Réessayer', true);
  }
});

// Suit l'avancement toutes les 5 secondes, seulement si la page est visible
setInterval(() => { if (!document.hidden) rafraichir(false); }, 5000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) rafraichir(true); });
rafraichir(true);
