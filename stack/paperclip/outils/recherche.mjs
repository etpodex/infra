// Recherche, un FAUX agent pour apprendre Paperclip sans IA. Il ne cherche rien : il répond un
// texte fixe à la tâche que tu lui donnes, puis te la rend à valider. Deux usages :
//   creer    : à la main, une fois, après la création de ton compte et de ton organisation :
//                sudo docker exec -it paperclip node /outils/recherche.mjs creer
//   repondre : lancé par Paperclip quand tu lui confies une tâche. Il entre dans l'atelier par SSH
//              et le lance là-bas, dans un conteneur sans secrets, sans base et sans Internet.

import { readFileSync } from 'node:fs';

// Appelle Paperclip et rend sa réponse. Une erreur arrête tout, avec son explication.
async function api(cle, methode, chemin, corps) {
  const reponse = await fetch(`http://paperclip:3100/api${chemin}`, {
    method: methode,
    headers: { 'content-type': 'application/json', ...(cle && { authorization: `Bearer ${cle}` }),
      ...(process.env.PAPERCLIP_RUN_ID && { 'x-paperclip-run-id': process.env.PAPERCLIP_RUN_ID }) },
    body: corps && JSON.stringify(corps),
  });
  const texte = await reponse.text();
  if (!reponse.ok) throw new Error(`${methode} ${chemin} : ${reponse.status} ${texte}`);
  return texte ? JSON.parse(texte) : null;
}

// Demande une clé temporaire. Tu l'acceptes dans ton navigateur : ce script ne voit jamais ton mot de passe.
async function demanderUneCle() {
  const demande = await api(null, 'POST', '/cli-auth/challenges', {
    command: 'Créer l’agent Recherche', requestedAccess: 'instance_admin_required' });
  console.log(`Ouvre ce lien et accepte :\n\n  ${demande.approvalUrl}\n\nJ'attends...`);
  while (Date.now() < Date.parse(demande.expiresAt)) {
    await new Promise((suite) => setTimeout(suite, 2000));
    const { status } = await api(null, 'GET', `${demande.pollPath}?token=${demande.token}`);
    if (status === 'approved') return demande.boardApiToken;
    if (status !== 'pending') break;
  }
  throw new Error('Demande refusée ou expirée. Relance la commande.');
}

// Fait de l'atelier le lieu de travail de tous les agents, y compris ceux que tu créeras plus tard.
// Sans ce réglage, Paperclip les lance chez lui, à côté de ses secrets.
async function choisirLAtelier(cle, organisation) {
  await api(cle, 'PATCH', '/instance/settings/experimental', { enableEnvironments: true });
  const lieux = await api(cle, 'GET', `/companies/${organisation.id}/environments`);
  const atelier = lieux.find((l) => l.name === 'Atelier') ?? await api(cle, 'POST', `/companies/${organisation.id}/environments`, {
    name: 'Atelier',
    driver: 'ssh',
    config: { host: 'atelier', port: 2222, username: 'node', remoteWorkspacePath: '/travail',
      privateKey: readFileSync('/cles/cle', 'utf8'), knownHosts: readFileSync('/cles/known_hosts', 'utf8').trim(),
      useHostAuth: true },   // la connexion à une IA se fera dans l'atelier, pas chez Paperclip
  });
  await api(cle, 'PATCH', '/instance/settings', { defaultEnvironmentId: atelier.id });
  return lieux.find((l) => l.driver === 'local')?.id;
}

// Comment le lancer : jamais chez Paperclip, toujours dans l'atelier.
const ATELIER = { command: 'ssh', timeoutSec: 60,
  args: ['-F', '/outils/ssh_config', 'atelier', 'node /outils/recherche.mjs repondre'] };

async function creer() {
  const cle = await demanderUneCle();
  try {
    const [organisation] = await api(cle, 'GET', '/companies');
    if (!organisation) throw new Error("Crée d'abord ton organisation dans Paperclip.");
    const chezPaperclip = await choisirLAtelier(cle, organisation);
    const agents = await api(cle, 'GET', `/companies/${organisation.id}/agents`);
    // S'il existe déjà, on ne le recrée pas, mais on referme ses droits : relancer répare un essai coupé
    const agent = agents.find((a) => a.name === 'Recherche') ?? await api(cle, 'POST', `/companies/${organisation.id}/agents`, {
      name: 'Recherche',
      role: 'researcher',
      capabilities: 'Faux agent, sans IA. Répond un texte fixe, pour apprendre Paperclip.',
      adapterType: 'process',   // un simple programme, pas une IA
      adapterConfig: ATELIER,
      // Un simple programme doit partir de chez Paperclip. Ici, il ne fait qu'ouvrir la porte de l'atelier.
      defaultEnvironmentId: chezPaperclip,
      runtimeConfig: { heartbeat: { enabled: false, wakeOnDemand: true } },   // jamais seul, sur ton ordre
      permissions: { canCreateAgents: false, canCreateSkills: false },
    });
    // Le minimum : ni embaucher, ni distribuer du travail, ni toucher aux autres agents
    await api(cle, 'PATCH', `/agents/${agent.id}/permissions`,
      { canCreateAgents: false, canCreateSkills: false, canAssignTasks: false });
    await api(cle, 'PATCH', `/agents/${agent.id}/interaction-permissions`, {
      canAssignTasksToAgents: false, canMentionAgents: false, canCommentOnOtherTasks: false,
      canEditOtherTasks: false, canConfigureOtherAgents: false,
    });
    await api(cle, 'PATCH', `/agents/${agent.id}/permission-grants`,
      { permissionKey: 'agents:configure', enabled: false });
    console.log("Recherche est prêt. Crée une tâche dans Paperclip et confie-la-lui.");
  } finally {
    await api(cle, 'POST', '/cli-auth/revoke-current');   // la clé ne sert plus à rien
  }
}

async function repondre() {
  // Donnés par Paperclip à chaque lancement. La clé ne vaut que pour cet agent.
  const { PAPERCLIP_API_KEY: cle, PAPERCLIP_COMPANY_ID: organisation, PAPERCLIP_AGENT_ID: moi,
    PAPERCLIP_RUN_ID: lancement } = process.env;
  const taches = await api(cle, 'GET',
    `/companies/${organisation}/issues?assigneeAgentId=${moi}&status=in_progress`);
  const tache = taches.find((t) => t.executionRunId === lancement);   // un lancement = une tâche
  if (!tache) return console.log('Aucune tâche : rien à faire.');

  // La réponse d'abord : une fois la tâche rendue, il n'a plus le droit d'y écrire
  await api(cle, 'POST', `/issues/${tache.id}/comments`, {
    body: `J'ai bien reçu « ${tache.title} ». Je suis un faux agent : je n'ai rien cherché. À toi de valider.`,
  });
  await api(cle, 'PATCH', `/issues/${tache.id}`, {
    status: 'in_review',                      // « à valider »
    assigneeUserId: tache.createdByUserId,    // rendue à celui qui l'a créée : toi
    assigneeAgentId: null,
  });
}

const usage = { creer, repondre }[process.argv[2]];
if (!usage) throw new Error('Usage : recherche.mjs creer | repondre');
await usage().catch((erreur) => { console.error(erreur.message); process.exit(1); });
