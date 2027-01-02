// La gauntlet loop : un travail repris en boucle jusqu'à ce que trois juges exigeants valident.
// Ce programme est l'ARBITRE. Ce n'est pas une IA : il suit toujours les mêmes règles. Deux usages :
//   creer    : à la main, une fois. Relancé, il répare ce qui manque sans toucher à tes réglages :
//                sudo ./scripts/paperclip.sh agents
//   arbitrer : lancé par Paperclip, dans l'atelier, quand tu confies une tâche à l'Arbitre, puis
//              chaque fois que ses agents ont fini. Il regarde où en est la boucle et confie la suite.

import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, readlinkSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { api, choisirLAtelier, dansLAtelier, demanderUneCle, limiterLesDroits } from './commun.mjs';

// ---------- Réglages ----------
const TOURS = 4;                        // limite si la tâche n'en donne pas : l'abonnement est partagé
const ESSAIS = 2;                       // un agent qui rend un travail inutilisable a droit à un second essai
const MODELE = 'claude-sonnet-5-5';     // à la création. Ensuite, change-le agent par agent dans Paperclip
const AGENTS = {
  'Éclaireur': { role: 'researcher', fiche: 'eclaireur', fait: 'Cherche les faits et la référence, écrit les critères.' },
  'Artisan': { role: 'engineer', fiche: 'artisan', fait: 'Écrit le code, ses tests et sa documentation.' },
  'Juge objectif': { role: 'qa', fiche: 'juge-objectif', fait: 'La demande est-elle remplie ?' },
  'Juge qualité': { role: 'qa', fiche: 'juge-qualite', fait: 'Est-ce aussi bon que la référence ?' },
  'Juge épreuve': { role: 'qa', fiche: 'juge-epreuve', fait: 'Qu’est-ce qui casse ?' },
};
const JUGES = Object.keys(AGENTS).filter((nom) => nom.startsWith('Juge'));
const COFFRE = '/obsidian';             // envoyé vers ton dépôt de notes par le conteneur paperclip-notes
const PROJETS = '/travail/projets';
const PUBLIER = '/publier';             // lu par le conteneur paperclip-pr, qui ouvre la PR
const IGNORES = new Set(['.git', 'node_modules', '__pycache__', '.venv', '.pytest_cache']);

// ---------- creer ----------
async function creer() {
  const cle = await demanderUneCle('Créer les agents de la gauntlet loop');
  try {
    const [organisation] = await api(cle, 'GET', '/companies');
    if (!organisation) throw new Error("Crée d'abord ton organisation dans Paperclip.");
    const chezPaperclip = await choisirLAtelier(cle, organisation);
    const existants = await api(cle, 'GET', `/companies/${organisation.id}/agents`);
    const crees = [];
    const preparer = async (nom, reglages, droits) => {
      const agent = existants.find((a) => a.name === nom)
        ?? await api(cle, 'POST', `/companies/${organisation.id}/agents`, {
          name: nom, permissions: { canCreateAgents: false, canCreateSkills: false },
          runtimeConfig: { heartbeat: { enabled: false, wakeOnDemand: true } }, ...reglages });
      await limiterLesDroits(cle, agent, droits);
      // Paperclip essaie chaque IA avant de l'activer. Un essai raté, faute de connexion, se refait ici.
      if (existants.includes(agent) && agent.lifecycleState === 'verifying') await api(cle, 'POST', `/agents/${agent.id}/lifecycle/retry`);
      crees.push(agent.id);
    };
    for (const [nom, { role, fiche, fait }] of Object.entries(AGENTS)) {
      await preparer(nom, { role, capabilities: fait, adapterType: 'claude_local',
        runner: 'legacy',   // lance la commande « claude » de l'atelier, au lieu du moteur de Paperclip
        // Aucune permission demandée : la protection, c'est l'atelier. Un juge n'a pas les outils pour
        // modifier un fichier, et s'il y arrive autrement, son avis est annulé (voir « empreinte »).
        adapterConfig: { engine: 'cli', model: MODELE, timeoutSec: 5400,
          ...(fiche.startsWith('juge') && { extraArgs: ['--disallowedTools', 'Edit,Write,NotebookEdit'] }) } }, { previent: true });
    }
    await preparer('Arbitre', { role: 'pm', capabilities: 'Confie-lui un objectif : il fait travailler les autres jusqu’à l’accord des trois juges.',
      adapterType: 'process', adapterConfig: dansLAtelier('node /outils/gauntlet.mjs arbitrer'),
      defaultEnvironmentId: chezPaperclip }, { distribue: true });
    console.log('Agents créés. Paperclip les essaie, une minute au plus...');
    let agents;
    for (let i = 0; i < 30; i += 1) {
      await new Promise((suite) => setTimeout(suite, 2000));
      agents = (await api(cle, 'GET', `/companies/${organisation.id}/agents`)).filter((a) => crees.includes(a.id));
      if (agents.every((a) => a.lifecycleState !== 'verifying' || a.lifecycleError)) break;
    }
    for (const a of agents) console.log(a.status === 'paused' ? `✕ ${a.name} : ${a.lifecycleError ?? 'en pause'}` : `✓ ${a.name}`);
    if (agents.some((a) => a.status === 'paused')) {
      throw new Error('Claude est-il connecté dans l’atelier ? Lance « sudo ./scripts/paperclip.sh connecter », puis recommence.');
    }
    console.log("\nC'est prêt. Crée une tâche dans Paperclip et confie-la à Arbitre.");
  } finally {
    await api(cle, 'POST', '/cli-auth/revoke-current');
  }
}

// ---------- Les fichiers ----------
const present = (chemin) => { try { return lstatSync(chemin); } catch { return null; } };   // même un lien cassé

// Sur un dépôt existant, le travail est la différence entre le départ de la copie et le dernier commit.
// Les juges la lisent avec la même commande : la PR contient donc exactement ce qu'ils ont vu.
const GIT = ['-c', 'core.fsmonitor=false', '-c', 'core.quotePath=false'];
const DIFFERENCE = 'git diff $(git merge-base origin/HEAD HEAD) HEAD';
function difference(projet) {
  if (!present(join(projet, '.git'))) return Buffer.alloc(0);
  const git = (...args) => execFileSync('git', ['-C', projet, ...GIT, ...args], { maxBuffer: 64 * 1024 * 1024 });
  let depart;
  try { depart = git('merge-base', 'origin/HEAD', 'HEAD').toString().trim(); } catch { return Buffer.alloc(0); }   // l'historique a été refait
  return git('diff', '--binary', '--full-index', '--no-ext-diff', '--no-textconv', depart, 'HEAD');
}

// L'empreinte change dès qu'un octet du travail, de sa doc ou des critères change.
// Un avis ne vaut donc que pour la version que le juge a vue.
function empreinte(chemins) {
  const h = createHash('sha256');
  let fichiers = 0;
  const ajouter = (chemin, racine) => {
    const nom = relative(racine, chemin);
    if (nom.split('/').some((partie) => IGNORES.has(partie))) return;
    const genre = lstatSync(chemin);
    if (genre.isDirectory()) return readdirSync(chemin).sort().forEach((n) => ajouter(join(chemin, n), racine));
    if (!genre.isFile() && !genre.isSymbolicLink()) return;
    fichiers += 1;
    h.update(`${nom}\0`).update(genre.isFile() ? readFileSync(chemin) : readlinkSync(chemin));
  };
  const { projet, ...notes } = chemins;
  if (chemins.depot) {
    const travail = difference(projet);
    if (!travail.length) return null;   // aucun commit
    h.update(travail);
  }
  if (existsSync(join(projet, '.git'))) {   // ce que Git suit, plus les nouveaux fichiers, sans ce qu'il ignore
    // fsmonitor : un programme que le projet pourrait faire lancer par Git
    const noms = execFileSync('git', ['-C', projet, '-c', 'core.fsmonitor=false', 'ls-files', '-zco', '--exclude-standard'],
      { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
    for (const nom of [...new Set(noms.split('\0'))].sort()) {
      // Un fichier effacé, mais que Git suit encore, n'existe plus sur le disque
      if (nom && present(join(projet, nom))) ajouter(join(projet, nom), projet);
    }
  } else if (existsSync(projet)) ajouter(projet, projet);
  if (!fichiers) return null;   // rien à juger
  for (const note of [notes.objectif, notes.documentation, notes.pr]) if (existsSync(note)) ajouter(note, COFFRE);
  return h.digest('hex').slice(0, 16);
}

const mots = (texte) => texte.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
const nomSimple = (texte) => mots(texte).slice(0, 50).replace(/-$/, '') || 'projet';

// « dépôt: » ou « projet: », seul sur sa ligne, même recopié en citation ou avec son adresse complète
const DEPOT = /^[\s>*`-]*d[ée]p[oô]t\s*:[\s`]*(?:https:\/\/github\.com\/)?([\w-]+\/[\w.-]*[\w-])[\s`/.]*$/im;
const PROJET = /^[\s>*`-]*projet\s*:\s*([^`\n]+)`?.*$/im;

// mes-applis.md : ce qui vaut toujours, plus les applis nommées dans la demande
function reperes(tache) {
  const demande = `-${mots(`${tache.title} ${tache.description ?? ''}`)}-`;
  const parties = readFileSync(new URL('./mes-applis.md', import.meta.url), 'utf8').split(/^## /m).slice(1);
  return parties.filter((partie) => {
    const noms = partie.split('\n')[0].split(',').map(mots).filter(Boolean);
    if (noms.includes('toujours')) return true;
    return !PROJET.test(tache.description ?? '') && noms.some((nom) => demande.includes(`-${nom}-`));
  }).map((partie) => `## ${partie.trim()}`).join('\n\n');
}

// Tout se déduit de la tâche : relancer l'arbitre retombe toujours sur les mêmes dossiers
function lieux(tache, messages) {
  const numero = tache.identifier ?? tache.id.slice(0, 8);
  // Le dernier message qui dit où travailler gagne. Un dépôt passe avant un projet.
  const choix = messages.findLast((m) => DEPOT.test(m) || PROJET.test(m)) ?? '';
  const depot = choix.match(DEPOT)?.[1];
  // Un dépôt : une copie neuve par tâche, pour partir de la dernière version de main
  const projet = depot ? nomSimple(`${depot.split('/')[1]} ${numero}`)
    : nomSimple(choix.match(PROJET)?.[1] ?? tache.title);
  const boucle = `${tache.createdAt.slice(0, 10)} ${nomSimple(tache.title)} ${numero}`;
  const dossier = join(COFFRE, 'Boucles', boucle);
  return { projet: join(PROJETS, projet), nomProjet: projet, boucle, dossier, numero: nomSimple(numero),
    depot, pr: depot && join(dossier, 'PR.md'),
    question: join(dossier, 'Question.md'), objectif: join(dossier, 'Objectif.md'), recherche: join(dossier, 'Recherche.md'),
    documentation: join(COFFRE, 'Projets', `${projet}.md`) };
}

// ---------- Lire ce qu'un agent a rendu ----------
const VERDICT = /^[^\p{L}\n]*VERDICT[^\p{L}\n]*(VALID[EÉ]|REFUS[ÉE])[^\p{L}\n]*$/gimu;
function lireVerdict(texte) {
  const mots = [...texte.normalize('NFC').matchAll(VERDICT)].map((m) => m[1].toUpperCase());
  return mots.length ? mots.every((m) => m.startsWith('VALID')) : null;   // null : illisible
}
function criteresPrets(objectif) {
  if (!existsSync(objectif)) return false;
  const texte = readFileSync(objectif, 'utf8');
  return ['## Objectif', '## Barre', '## Critères'].every((t) => texte.includes(t)) && /^- \[ \] \S/m.test(texte);
}

// ---------- arbitrer ----------
async function arbitrer() {
  const { PAPERCLIP_API_KEY: cle, PAPERCLIP_COMPANY_ID: organisation, PAPERCLIP_AGENT_ID: moi,
    PAPERCLIP_RUN_ID: lancement } = process.env;
  const miennes = await api(cle, 'GET', `/companies/${organisation}/issues?assigneeAgentId=${moi}&status=in_progress`);
  const resume = miennes.find((t) => t.executionRunId === lancement);
  if (!resume) return console.log('Aucune tâche : rien à faire.');
  const tache = await api(cle, 'GET', `/issues/${resume.id}`);
  const commentaires = async (id) => (await api(cle, 'GET', `/issues/${id}/comments?order=asc`));
  const dits = await commentaires(tache.id);
  // Les critères figés (étape 1). Après eux, le dépôt ne change plus : la boucle perdrait son travail.
  const FIGES = '**Critères figés**\n\n';
  const gel = dits.findIndex((c) => c.authorAgentId === moi && c.body.startsWith(FIGES));
  const figes = dits[gel]?.body.slice(FIGES.length);
  const agents = await api(cle, 'GET', `/companies/${organisation}/agents`);
  const enfants = (await api(cle, 'GET', `/companies/${organisation}/issues?parentId=${tache.id}`))
    .filter((e) => e.createdByAgentId === moi)   // une étape inventée par un autre agent ne compte pas
    .map((e) => ({ ...e, etape: e.title.split(' : ')[0], fini: ['done', 'cancelled'].includes(e.status) }));

  // Les repères sont recopiés une fois, au départ : changer la fiche ne dérange pas une boucle en cours
  const REPERES = '**Repères, tirés de mes-applis.md**\n\n';
  let repere = dits.find((c) => c.authorAgentId === moi && c.body.startsWith(REPERES))?.body.slice(REPERES.length);
  if (!repere && !enfants.length) {
    repere = reperes(tache);
    if (repere) await api(cle, 'POST', `/issues/${tache.id}/comments`, { body: REPERES + repere });
  }
  const reponses = dits.slice(0, gel < 0 ? undefined : gel).filter((c) => c.authorUserId).map((c) => c.body);
  const ou = lieux(tache, [repere ?? '', tache.description ?? '', ...reponses]);

  // Confie des étapes, puis attend : Paperclip relance l'arbitre quand toutes sont finies
  const confier = async (etapes) => {
    const lancees = [];
    for (const { etape, agent: nom, texte } of etapes) {
      const agent = agents.find((a) => a.name === nom);
      if (!agent) return rendre(`Il manque l'agent « ${nom} ». Relance \`sudo ./scripts/paperclip.sh agents\` sur le serveur.`);
      const fiche = readFileSync(new URL(`./roles/${AGENTS[nom].fiche}.md`, import.meta.url), 'utf8');
      const enfant = await api(cle, 'POST', `/companies/${organisation}/issues`, {
        title: `${etape} : ${tache.title}`.slice(0, 200), description: `${fiche}\n---\n\n${texte}`,
        parentId: tache.id, assigneeAgentId: agent.id, status: 'todo',
        idempotencyKey: `gauntlet:${tache.id}:${etape}`, allowDuplicate: true });
      lancees.push(enfant.id);
    }
    await api(cle, 'PATCH', `/issues/${tache.id}`, { status: 'blocked', blockedByIssueIds: lancees,
      comment: `Confié : ${etapes.map((e) => e.etape).join(', ')}.` });
  };
  // Rend la tâche à celui qui l'a créée : toi. C'est toi qui la passes à « Done ».
  const rendre = async (texte) => {
    await api(cle, 'POST', `/issues/${tache.id}/comments`, { body: texte });
    await api(cle, 'PATCH', `/issues/${tache.id}`, { status: 'in_review', blockedByIssueIds: [],
      assigneeUserId: tache.createdByUserId, assigneeAgentId: null });
  };
  const essais = (etape) => enfants.filter((e) => e.etape === etape || e.etape.startsWith(`${etape}, essai `));
  // Le premier essai, puis « , essai 2 ». Au-delà, c'est à toi de regarder.
  const nomEssai = (etape) => { const n = essais(etape).length; return n ? `${etape}, essai ${n + 1}` : etape; };

  if (enfants.some((e) => !e.fini)) {   // réveillé par un commentaire : les agents travaillent encore
    return api(cle, 'PATCH', `/issues/${tache.id}`, { status: 'blocked',
      blockedByIssueIds: enfants.filter((e) => !e.fini).map((e) => e.id) });
  }

  // Tes messages comptent : « 2 tours » après un arrêt en ajoute deux
  const ajouts = dits.filter((c) => c.authorUserId).map((c) => Number(c.body.match(/(\d+)\s*tours?\b/i)?.[1] ?? 0));
  const limite = Number(tache.description?.match(/(\d+)\s*tours?\b/i)?.[1] ?? TOURS) + ajouts.reduce((a, b) => a + b, 0);
  // Une appli d'un autre dépôt que celui que tu as choisi ne concerne pas cette demande
  const utiles = (repere ?? '').split(/^## /m).slice(1).filter((p) => !DEPOT.test(p) || p.match(DEPOT)[1] === ou.depot);
  const contexte = utiles.length ? `## Ce qui vaut pour cette demande\n\n${utiles.map((p) => `### ${p.trim()}`).join('\n\n')}\n\n` : '';
  const precisions = dits.filter((c) => c.authorUserId).map((c) => `> ${c.body.replaceAll('\n', '\n> ')}`).join('\n\n');
  const chemins = [`- Critères : \`${ou.objectif}\``, `- Projet : \`${ou.projet}\``,
    `- Documentation : \`${ou.documentation}\``,
    ...(ou.depot ? [`- Texte de la PR : \`${ou.pr}\``,
      `- Ce projet est une copie du dépôt \`${ou.depot}\`. Ses règles (\`AGENTS.md\`, \`CLAUDE.md\`, \`CONTRIBUTING.md\`) s'appliquent. Le travail à rendre et à juger est : \`${DIFFERENCE}\``] : [])].join('\n');

  // 1. Les critères. L'éclaireur les écrit une fois, puis ils ne bougent plus.
  for (const d of [ou.dossier, ou.projet, join(COFFRE, 'Projets')]) mkdirSync(d, { recursive: true });
  if (ou.depot && !existsSync(join(ou.projet, '.git'))) {
    try {
      execFileSync('git', ['clone', '-q', `https://github.com/${ou.depot}.git`, ou.projet], { stdio: 'pipe', timeout: 45000 });
    } catch (erreur) {
      return rendre(`**Impossible de copier \`${ou.depot}\`.** Vérifie son nom. L'atelier n'a aucune clé GitHub : le dépôt doit être public.\n\n${String(erreur.stderr ?? erreur.message).slice(0, 500)}`);
    }
  }
  // Dès qu'ils sont prêts, l'arbitre les recopie dans un commentaire, qu'aucun autre agent ne peut modifier.
  // C'est cette copie qui compte : elle est remise en place si quelqu'un a touché au fichier.
  const vue = empreinte(ou);   // ce que les juges ont eu sous les yeux
  if (figes) writeFileSync(ou.objectif, `${figes}\n`);
  if (!figes && existsSync(ou.question)) {   // l'éclaireur ne devine pas : il demande
    const question = readFileSync(ou.question, 'utf8').trim();
    for (const note of [ou.question, ou.objectif]) rmSync(note, { force: true });   // ta réponse peut tout changer
    await rendre(`**J'ai besoin d'une précision avant de commencer.**\n\n${question}\n\nRéponds ici, puis rends-moi la tâche : *Assignee* sur **Arbitre**, *Status* sur **Todo**.`);
    return;
  }
  if (!criteresPrets(ou.objectif)) {
    const faits = essais('Cadrage').length;
    if (faits >= ESSAIS + ajouts.length) {
      return rendre(`**Les critères ne sont pas prêts** après ${faits} essais. Lis la réponse de l'éclaireur, précise ta demande ici, puis rends-moi la tâche.`);
    }
    return confier([{ etape: nomEssai('Cadrage'), agent: 'Éclaireur',
      texte: `## La demande d'ethan\n\n**${tache.title}**\n\n${tache.description ?? ''}\n\n${precisions}\n\n${contexte}## Où écrire\n\n- Critères : \`${ou.objectif}\`\n- Recherche : \`${ou.recherche}\`\n- Question, si tu en as une : \`${ou.question}\`\n- Projet, à lire seulement : \`${ou.projet}\`${ou.depot ? `. C'est une copie du dépôt \`${ou.depot}\` : lis aussi ses règles (\`AGENTS.md\`, \`CLAUDE.md\`, \`CONTRIBUTING.md\`)` : vue ? '' : '. **Ce dossier est vide : tout serait créé de zéro**'}` }]);
  }

  // 2. Où en est-on ? Le dernier tour se lit dans les tâches déjà confiées.
  const tour = Math.max(0, ...enfants.map((e) => Number(e.etape.match(/^Tour (\d+)/)?.[1] ?? 0)));
  const produire = (numero, reproches) => confier([{ etape: nomEssai(`Tour ${numero}, artisan`), agent: 'Artisan',
    texte: `## Le travail\n\n${chemins}\n- Recherche : \`${ou.recherche}\`\n- Nom du projet : \`${ou.nomProjet}\`\n\n${contexte}${precisions && `## Ce qu'ethan a ajouté\n\n${precisions}\n\n`}${reproches ?? 'Premier tour : aucun reproche.'}` }]);
  if (!figes) await api(cle, 'POST', `/issues/${tache.id}/comments`, { body: FIGES + readFileSync(ou.objectif, 'utf8').trim() });
  if (!tour) return produire(1);

  const actuelle = empreinte(ou);
  if (!actuelle && essais(`Tour ${tour}, artisan`).length < ESSAIS + ajouts.length) {
    return produire(tour, ou.depot ? 'Aucun commit par rapport au départ de la copie : rien n’a été rendu. Ne refais pas `git init`.'
      : 'Le dossier du projet est resté vide : rien n’a été rendu.');
  }
  if (!actuelle) return rendre(`**Rien n'a été produit** au tour ${tour} : \`${ou.projet}\` ${ou.depot ? 'ne contient aucun nouveau commit' : 'est vide'}. Lis la réponse de l'artisan.`);

  // 3. Les avis rendus sur cette version exacte
  const avis = {};
  for (const juge of JUGES) {
    for (const e of essais(`Tour ${tour}, ${juge.toLowerCase()}`).filter((x) => x.status === 'done')) {
      const { description } = await api(cle, 'GET', `/issues/${e.id}`);   // la liste coupe les longs textes
      if (vue !== actuelle || !description.includes(`Version jugée : ${actuelle}`)) continue;
      const rendu = (await commentaires(e.id)).filter((c) => c.authorAgentId === e.assigneeAgentId && lireVerdict(c.body) !== null).at(-1);
      if (rendu) avis[juge] = { valide: lireVerdict(rendu.body), texte: rendu.body };
    }
  }
  const manquants = JUGES.filter((j) => !avis[j]);
  if (manquants.length) {
    const epuise = manquants.find((j) => essais(`Tour ${tour}, ${j.toLowerCase()}`).length >= ESSAIS + ajouts.length);
    if (epuise) return rendre(`**${epuise} n'a pas rendu d'avis valable** au tour ${tour}, ou le travail a changé pendant sa lecture. Lis sa tâche, puis rends-moi celle-ci avec un message.`);
    return confier(manquants.map((j) => ({ etape: nomEssai(`Tour ${tour}, ${j.toLowerCase()}`), agent: j,
      texte: `## À juger\n\n${chemins}\n\nVersion jugée : ${actuelle}` })));
  }

  // 4. La décision. Chaque avis devient une note du coffre.
  mkdirSync(join(ou.dossier, 'Verdicts'), { recursive: true });
  for (const [juge, { valide, texte }] of Object.entries(avis)) {
    const mot = valide ? 'validé' : 'refusé';
    writeFileSync(join(ou.dossier, 'Verdicts', `Tour ${tour} - ${juge}.md`),
      `---\ntype: verdict\ntour: ${tour}\njuge: ${juge}\nverdict: ${mot}\n---\n`
      + `> [!${valide ? 'success' : 'failure'}] ${juge} : ${mot}, tour ${tour}\n> Boucle : [[Boucles/${ou.boucle}/Suivi|${tache.title}]]\n\n${texte}\n`);
  }
  // Un message de toi, arrivé après le début de ce tour, en demande un de plus, même si tout est validé
  const debut = essais(`Tour ${tour}, artisan`).map((e) => e.createdAt).sort()[0];
  const relance = dits.some((c) => c.authorUserId && c.createdAt > debut);
  const refus = Object.entries(avis).filter(([, a]) => !a.valide);
  const suivre = (statut) => writeFileSync(join(ou.dossier, 'Suivi.md'),
    `---\ntype: boucle\nobjectif: ${JSON.stringify(tache.title)}\nstatut: ${statut}\ntour: ${tour}\nlimite: ${limite}\n---\n`
    + `- [[Boucles/${ou.boucle}/Objectif|Objectif et critères]]\n- [[Boucles/${ou.boucle}/Recherche|Recherche]]\n- [[Projets/${ou.nomProjet}|Documentation du projet]]\n\n## Avis des juges\n\n`
    + readdirSync(join(ou.dossier, 'Verdicts')).sort((a, b) => a.localeCompare(b, 'fr', { numeric: true })).map((n) => `- [[Boucles/${ou.boucle}/Verdicts/${n.slice(0, -3)}|${n.slice(0, -3)}]] : ${/^verdict: (.*)$/m.exec(readFileSync(join(ou.dossier, 'Verdicts', n), 'utf8'))?.[1]}`).join('\n') + '\n');
  if (!refus.length && !relance) {
    suivre('validé');
    if (ou.depot) {
      // Écrit à côté, puis renommé : le conteneur des PR ne lit jamais un fichier à moitié écrit
      const fichier = join(PUBLIER, `${ou.numero}.json`);
      writeFileSync(`${fichier}.tmp`, JSON.stringify({ depot: ou.depot, branche: `paperclip/${ou.numero}`, titre: tache.title.replace(/\s+/g, ' ').slice(0, 200),
        description: existsSync(ou.pr) ? readFileSync(ou.pr, 'utf8') : '', patch: difference(ou.projet).toString('base64') }));
      renameSync(`${fichier}.tmp`, fichier);
      return rendre(`**Validé par les trois juges, au tour ${tour}.** Sa PR s'ouvre dans la minute : https://github.com/${ou.depot}/pulls\n\nÀ toi de la lire, puis de la fusionner. Une remarque : écris-la ici et rends-moi la tâche, la même PR sera mise à jour.\n\nRien ne s'ouvre ? La raison est dans \`sudo docker logs paperclip-pr\`.`);
    }
    return rendre(`**Validé par les trois juges, au tour ${tour}.** À toi de relire, puis de passer la tâche à « Done ».\n\n- Projet : \`${ou.projet}\` dans l'atelier\n- Documentation : \`Projets/${ou.nomProjet}.md\` dans Obsidian`);
  }
  if (tour >= limite && !relance) {
    suivre('arrêté');
    return rendre(`**Pas validé.** La limite (${limite}) est atteinte, et ${refus.map(([j]) => j).join(', ')} refuse encore.\n\nPour continuer, écris par exemple « 2 tours » ici, puis rends-moi la tâche.\n\n${refus.map(([j, a]) => `### ${j}\n\n${a.texte}`).join('\n\n')}`);
  }
  suivre('en cours');
  return produire(tour + 1, !refus.length ? 'Les juges avaient validé. Fais ce qu’ethan a ajouté.' : `## Les reproches à corriger\n\n${refus.map(([j, a]) => `### ${j}\n\n${a.texte}`).join('\n\n')}`);
}

const usage = { creer, arbitrer }[process.argv[2]];
if (!usage) throw new Error('Usage : gauntlet.mjs creer | arbitrer');
await usage().catch((erreur) => { console.error(erreur.message); process.exit(1); });
