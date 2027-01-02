// Ouvre une PR avec le travail validé par la gauntlet loop. Toi seul la fusionnes.
// Lancé en permanence dans le conteneur paperclip-pr : un passage par minute. Lui seul a la clé GitHub.
// Les agents ne peuvent que déposer un fichier dans /publier. Tout y est donc suspect : ce programme le
// vérifie, ne lance jamais son contenu, et ne touche qu'à des branches « paperclip/ ».
// Tant que « sudo ./scripts/paperclip.sh pr » n'est pas fait, il attend.

import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { closeSync, constants, existsSync, fstatSync, openSync, readdirSync, readFileSync } from 'node:fs';

const COPIE = `/tmp/copie-${process.pid}`;   // une par programme : celui lancé à la main ne gêne pas l'autre
const PR_OUVERTES = 5;       // au-delà, il attend que tu en fermes
// Le dépôt est public : une clé publiée par erreur serait perdue
const SECRET = /sk-ant-[\w-]{20}|github_pat_\w{20}|gh[pousr]_\w{20}|-----BEGIN [A-Z ]*PRIVATE KEY-----\s*[\w+/=]{20}/;
const suivi = new Map();     // pour chaque fichier déposé : ses échecs, et quand réessayer

class Refus extends Error {}   // inutile de réessayer
const exiger = (condition, raison) => { if (!condition) throw new Refus(raison); };

const git = (args, options = {}) => execFileSync('git', ['-C', COPIE,
  // La clé est lue au moment de s'en servir : elle n'est écrite ni dans l'adresse, ni dans la copie
  '-c', 'credential.helper=!f() { echo username=x-access-token; echo "password=$(cat /cles/jeton)"; }; f', ...args],
{ encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, stdio: ['pipe', 'pipe', 'pipe'], ...options }).trim();

async function github(methode, chemin, corps) {
  const reponse = await fetch(`https://api.github.com${chemin}`, { method: methode, body: corps && JSON.stringify(corps),
    headers: { authorization: `Bearer ${readFileSync('/cles/jeton', 'utf8').trim()}`, accept: 'application/vnd.github+json' } });
  const texte = await reponse.text();
  if (!reponse.ok) throw new Error(`GitHub : ${reponse.status} ${texte.slice(0, 300)}`);
  return JSON.parse(texte);
}

// O_NOFOLLOW : un lien posé par un agent vers la clé GitHub n'est pas suivi
function lire(fichier) {
  const acces = openSync(fichier, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    const { size } = fstatSync(acces);
    exiger(fstatSync(acces).isFile() && size < 10 * 1024 * 1024, 'fichier trop gros ou illisible');
    return readFileSync(acces, 'utf8');
  } finally { closeSync(acces); }
}

async function ouvrir(texte, marque) {
  const depot = readFileSync('/cles/depot', 'utf8').trim();
  let demande;
  try { demande = JSON.parse(texte); } catch { throw new Refus('ce n’est pas du JSON'); }
  const { branche, titre, description, patch } = demande ?? {};
  exiger(demande?.depot === depot, `cette clé ne sert que pour ${depot}`);
  exiger(/^paperclip\/[a-z0-9-]{1,40}$/.test(branche), 'nom de branche interdit');
  exiger([titre, description, patch].every((t) => typeof t === 'string') && /^[^\r\n]{1,200}$/.test(titre)
    && description.length < 60000, 'titre ou description invalide');
  const contenu = Buffer.from(patch, 'base64');
  exiger(!SECRET.test(`${titre}\n${description}\n${contenu.toString('latin1')}`), 'le texte ressemble à une clé secrète, rien n’est publié');

  const existantes = await github('GET', `/repos/${depot}/pulls?state=all&head=${depot.split('/')[0]}:${branche}`);
  const pr = existantes.find((p) => p.state === 'open');
  exiger(pr || !existantes.length, 'sa PR est déjà fermée ou fusionnée, crée une nouvelle tâche');
  if (!pr) {
    const ouvertes = (await github('GET', `/repos/${depot}/pulls?state=open&per_page=100`)).filter((p) => p.head.ref.startsWith('paperclip/'));
    if (ouvertes.length >= PR_OUVERTES) throw new Error(`déjà ${PR_OUVERTES} PR ouvertes, ferme ou fusionne-en une`);
  }

  if (!existsSync(COPIE)) execFileSync('git', ['init', '-q', '--bare', COPIE]);
  git(['fetch', '-q', '--prune', `https://github.com/${depot}.git`, '+refs/heads/main:refs/heads/main', '+refs/heads/paperclip/*:refs/heads/paperclip/*']);
  const pointe = git(['for-each-ref', '--format=%(objectname)', `refs/heads/${branche}`]);
  const pousse = pointe && git(['log', '-50', '--format=%B', pointe]).includes(marque);
  if (pousse && pr) return;   // déjà fait, avant un redémarrage
  if (!pousse) {
    // Ce que tu as corrigé toi-même sur la branche ne doit pas disparaître
    const faits = pointe ? git(['log', '--no-merges', '--format=%H%n%B%x00', `main..${pointe}`]).split('\0').filter((c) => c.trim()) : [];
    exiger(faits.every((c) => c.includes('\nBoucle: ')), 'tu as modifié cette PR à la main. Termine-la ainsi, ou ferme-la et crée une nouvelle tâche');
    // Tout se passe dans l'index de Git : aucun fichier des agents n'est posé sur le disque, ni lancé
    git(['read-tree', 'main']);
    try { git(['apply', '--cached', '--3way', '-'], { input: contenu }); } catch { throw new Refus('le travail ne s’applique plus sur main, qui a changé entre-temps'); }
    const changes = git(['diff', '--cached', '--raw', 'main']).split('\n').filter(Boolean);
    exiger(changes.length, 'aucun changement par rapport à main');
    exiger(changes.every((l) => ['100644', '100755', '000000'].includes(l.split(' ')[1])), 'lien ou sous-dépôt interdit');
    const parents = [...new Set([pointe || git(['rev-parse', 'main']), git(['rev-parse', 'main'])])].flatMap((p) => ['-p', p]);
    const commit = git(['-c', 'user.name=paperclip-pr', '-c', 'user.email=paperclip-pr@localhost', 'commit-tree', git(['write-tree']), ...parents],
      { input: `${titre}\n\n${marque}\n` });
    git(['push', '-q', `https://github.com/${depot}.git`, `${commit}:refs/heads/${branche}`]);
  }
  // « @nom » préviendrait un inconnu : un caractère invisible l'en empêche
  const body = `${description.replaceAll('@', '@\u200b').trim()}\n\n---\nProposé par la gauntlet loop de Paperclip, après l'accord annoncé de ses trois juges.\n`;
  const { html_url: lien } = pr ? await github('PATCH', `/repos/${depot}/pulls/${pr.number}`, { body })
    : await github('POST', `/repos/${depot}/pulls`, { title: titre, head: branche, base: 'main', body });
  console.log(`PR ${pr ? 'mise à jour' : 'ouverte'} : ${lien}`);
}

async function passage() {
  for (const nom of readdirSync('/publier').filter((n) => /^[a-z0-9-]{1,40}\.json$/.test(n))) {
    let cle = nom;
    try {
      const texte = lire(`/publier/${nom}`);
      const marque = `Boucle: ${createHash('sha256').update(texte).digest('hex')}`;
      cle = `${nom} ${marque}`;
      if (Date.now() < (suivi.get(cle)?.reprise ?? 0)) continue;
      await ouvrir(texte, marque);
      suivi.set(cle, { reprise: Infinity });
    } catch (erreur) {
      const { rates = 0, dit } = suivi.get(cle) ?? {};
      const raison = String(erreur.stderr || erreur.message).trim().slice(0, 400);
      if (raison !== dit) console.log(`${nom} ${erreur instanceof Refus ? 'refusé' : 'en attente'} : ${raison}`);
      // Un refus est définitif. Le reste se retente après 1, 2, 4... minutes, puis toutes les heures
      suivi.set(cle, { rates: rates + 1, dit: raison, reprise: erreur instanceof Refus ? Infinity : Date.now() + Math.min(2 ** rates, 60) * 60000 - 5000 });
    }
  }
}

if (!existsSync('/cles/jeton')) console.log('Aucune clé. Pour ouvrir des PR : sudo ./scripts/paperclip.sh pr');
do {
  if (existsSync('/cles/jeton')) await passage().catch((erreur) => console.log(erreur.message));
  if (process.argv[2] === 'un-passage') break;
  await new Promise((suite) => setTimeout(suite, 60000));
} while (true);
