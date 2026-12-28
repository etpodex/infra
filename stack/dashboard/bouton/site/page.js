// Bouton « Synchroniser » : montre ce qui attend sur GitHub, puis demande la synchronisation.
// Quand : chargée par index.html à chaque ouverture.
// Les textes venus de GitHub passent par textContent : ils s'affichent, sans jamais s'exécuter.
'use strict';

const DEPOT = 'etpodex/infra';
const LIMITE = 30 * 60;      // au-delà de 30 minutes, systemd a arrêté la synchronisation
const PLACE = 3;             // changements listés sous la ligne, la suite est sur GitHub
const $ = id => document.getElementById(id);
let demande = 0;             // heure du dernier clic, 0 si aucun clic n'attend de réponse
let dateAuClic = 0;          // date de l'état au moment du clic : si elle change, le serveur a réagi
let dernier = { version: '', date: 0 };   // dernier état reçu du serveur
let aBouge = false;          // main a changé entre l'affichage et le clic
let nouveautes = null;       // réponse de GitHub, null si inconnue
let listeAffichee;           // réponse de GitHub déjà mise en liste
let ouvert = false;          // liste des changements dépliée sous la ligne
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

// Règle tout le panneau d'un coup. "genre" choisit l'icône : ok, nouveau, alerte ou attente.
// Sans "bouton", le bouton disparaît : il n'est là que s'il sert à quelque chose.
function afficher(genre, titre, detail = '', { bouton = '', commande = '', barre = false } = {}) {
  $('panneau').dataset.genre = genre;
  ecrire('titre', titre);
  ecrire('detail', detail);
  ecrire('commande', commande);
  ecrire('lancer', bouton);
  $('barre').hidden = !barre;
}

// N'écrit que si le texte change, sinon un lecteur d'écran le relirait toutes les 5 secondes
function ecrire(id, texte) {
  if ($(id).textContent !== texte) $(id).textContent = texte;
  $(id).hidden = !texte;
}

function ilYA(date) {
  const min = Math.max(0, Math.round((maintenant() - date) / 60));
  if (min < 1) return "à l'instant";
  if (min < 60) return `il y a ${min} min`;
  if (min < 48 * 60) return `il y a ${Math.round(min / 60)} h`;
  return `il y a ${Math.round(min / 1440)} jours`;
}

// La liste reste repliée : la ligne n'affiche que « Voir les N changements »
function afficherListe() {
  // Les commits de fusion répètent ce que disent les autres : on les saute
  const commits = (nouveautes?.commits || []).filter(c => c.parents.length === 1).reverse();
  if (!nouveautes?.ahead_by) ouvert = false;
  const n = commits.length;
  ecrire('voir', !nouveautes?.ahead_by ? '' : ouvert ? 'Masquer la liste'
    : n > 1 ? `Voir les ${n} changements` : n ? 'Voir le changement' : 'Voir sur GitHub');
  $('voir').setAttribute('aria-expanded', ouvert);
  $('changements').hidden = !ouvert;
  if (listeAffichee === nouveautes) return;      // déjà à l'écran : on n'y touche pas
  listeAffichee = nouveautes;
  if (!nouveautes) return;
  $('liste').replaceChildren(...commits.slice(0, PLACE).map(c => {
    const li = document.createElement('li');
    li.textContent = c.commit.message.split('\n')[0];
    return li;
  }));
  const reste = commits.length - PLACE;
  ecrire('reste', reste > 0 ? `et ${reste} de plus` : '');
  $('diff').href = `https://github.com/${DEPOT}/compare/${versionComparee}...main`;
}

async function rafraichir(relireGithub) {
  let s;
  try {
    const r = await fetch('/sync/etat');
    if (!r.ok) throw new Error();
    s = await r.json();
  } catch {
    return afficher('attente', 'Serveur injoignable', 'Il redémarre peut-être ce bouton. Attends une minute.');
  }
  dernier = s;
  if (relireGithub || s.version !== versionComparee || maintenant() - compareA > 300) await comparer(s.version);
  afficherListe();

  const enCours = s.etat === 'en-cours' && maintenant() - s.date < LIMITE;
  if (demande && s.date !== dateAuClic) demande = 0;       // le serveur a réagi au clic
  if (enCours) return afficher('attente', 'Installation en cours', `Commencée ${ilYA(s.date)}. Compte quelques minutes.`, { barre: true });
  if (demande && maintenant() - demande < 60) return afficher('attente', 'Demande envoyée', 'Le serveur va démarrer.', { barre: true });
  if (demande) {
    return afficher('alerte', "Le serveur n'a pas réagi", 'Pour voir pourquoi, tape en SSH la commande ci-dessous.',
      { commande: 'systemctl status infra-sync.path', bouton: 'Réessayer' });
  }
  if (s.etat === 'echec' || s.etat === 'en-cours') {
    const avis = !nouveautes ? 'GitHub ne répond pas : liste des changements indisponible. ' : aBouge ? 'La liste vient de changer, relis-la. ' : '';
    return afficher('alerte', 'La dernière installation a échoué', avis + 'Pour voir pourquoi, tape en SSH la commande ci-dessous.',
      { commande: 'sudo journalctl -u infra-sync -n 50', bouton: 'Réessayer' });
  }
  if (!s.version) {
    return afficher('nouveau', 'Première synchronisation', 'Installe la dernière version de main, sans effacer tes données.', { bouton: 'Synchroniser' });
  }
  const installee = `Version ${s.version.slice(0, 7)}`;
  if (!nouveautes) {
    return afficher('attente', 'GitHub ne répond pas', `${installee}. Impossible de voir ce qui a changé.`, { bouton: 'Synchroniser quand même' });
  }
  if (!nouveautes.ahead_by) {
    return afficher('ok', 'Tout est à jour', s.date ? `${installee}, synchronisée ${ilYA(s.date)}` : installee);
  }
  if (aBouge) return afficher('nouveau', 'La liste vient de changer', 'Relis-la avant de cliquer.', { bouton: 'Installer' });
  afficher('nouveau', 'Des changements sont prêts', "Rien ne s'installe sans ton clic.", { bouton: 'Installer' });
}

$('lancer').addEventListener('click', async () => {
  $('etat').focus();         // le bouton va disparaître : le clavier garde sa place
  afficher('attente', 'Vérification…', '', { barre: true });
  // main a pu bouger depuis l'affichage : on n'installe que ce que tu as sous les yeux
  const vue = tete();
  await comparer(dernier.version);
  aBouge = tete() !== vue;
  if (aBouge) {
    ouvert = true;           // la liste a changé : on la montre, pour qu'elle soit relue
    return rafraichir(false);
  }
  dateAuClic = dernier.date;
  demande = maintenant();
  afficher('attente', 'Demande envoyée', 'Le serveur va démarrer.', { barre: true });
  try {
    const r = await fetch('/sync/lancer', { method: 'POST' });
    if (!r.ok) throw new Error();
  } catch {
    demande = 0;
    afficher('alerte', "La demande n'est pas partie", 'Vérifie ta connexion Tailscale.', { bouton: 'Réessayer' });
  }
});

// Déplie ou replie la liste. Échap la replie et rend le clavier au lien.
$('voir').addEventListener('click', () => { ouvert = !ouvert; afficherListe(); });
document.addEventListener('keydown', e => {
  if (e.key !== 'Escape' || !ouvert) return;
  ouvert = false;
  afficherListe();
  $('voir').focus();
});

// Ouverte hors du tableau de bord (un ancien favori, par exemple) : elle y renvoie
if (window.self === window.top) location.replace('/');

// La page donne sa hauteur à son cadre, pour ne laisser ni vide ni barre de défilement
const cadre = window.frameElement;
if (cadre) new ResizeObserver(() => { cadre.style.height = `${document.body.offsetHeight}px`; }).observe(document.body);

// Suit l'avancement toutes les 5 secondes, seulement si la page est visible
setInterval(() => { if (!document.hidden) rafraichir(false); }, 5000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) rafraichir(true); });
rafraichir(true);
