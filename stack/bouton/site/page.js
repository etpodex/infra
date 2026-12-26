// Page du bouton : montre ce qui attend sur GitHub, puis demande la synchronisation.
// Quand : chargée par index.html à chaque ouverture.
// Les textes venus de GitHub passent par textContent : ils s'affichent, sans jamais s'exécuter.
'use strict';

const DEPOT = 'etpodex/infra';
const LIMITE = 30 * 60;      // au-delà de 30 minutes, systemd a arrêté la synchronisation
const $ = id => document.getElementById(id);
let demande = 0;             // heure du dernier clic, 0 si aucun clic n'attend de réponse
let nouveautes = null;       // réponse de GitHub, null si inconnue
let versionComparee = '';

const maintenant = () => Date.now() / 1000;

// Demande à GitHub ce que main contient de plus que la version installée
async function comparer(version) {
  versionComparee = version;
  nouveautes = null;
  if (!/^[0-9a-f]{40}$/.test(version)) return;
  try {
    const r = await fetch(`https://api.github.com/repos/${DEPOT}/compare/${version}...main`);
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
  $('liste').replaceChildren(...commits.slice(0, 5).map(c => {
    const li = document.createElement('li');
    li.textContent = c.commit.message.split('\n')[0];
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
  if (relireGithub || s.version !== versionComparee) await comparer(s.version);
  afficherListe();

  const enCours = s.etat === 'en-cours' && maintenant() - s.date < LIMITE;
  if (demande && s.date >= demande - 5) demande = 0;       // le serveur a réagi au clic
  if (enCours) return afficher('Synchronisation en cours. Compte quelques minutes.', 'En cours…', false);
  if (demande && maintenant() - demande < 60) return afficher('Demande envoyée…', 'En cours…', false);
  if (demande) return afficher("Le serveur n'a pas réagi. En SSH : systemctl status infra-sync.path", 'Réessayer', true);
  if (s.etat === 'echec' || s.etat === 'en-cours') {
    return afficher('Échec de la dernière synchronisation. En SSH : sudo journalctl -u infra-sync -n 50', 'Réessayer', true);
  }
  if (!nouveautes) return afficher('Impossible de comparer avec GitHub pour le moment.', 'Synchroniser', true);
  const n = nouveautes.ahead_by;
  if (!n) return afficher(`À jour (version ${s.version.slice(0, 7)}).`, 'Rien à installer', false);
  afficher('Des changements attendent ton accord :', 'Installer ces changements', true);
}

$('lancer').addEventListener('click', async () => {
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
