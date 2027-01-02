// Ce que les scripts d'agents partagent : parler à Paperclip et choisir l'atelier.
// Jamais lancé seul : recherche.mjs et gauntlet.mjs s'en servent.

import { readFileSync } from 'node:fs';

// Appelle Paperclip et rend sa réponse. Une erreur arrête tout, avec son explication.
export async function api(cle, methode, chemin, corps) {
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
export async function demanderUneCle(pourquoi) {
  const demande = await api(null, 'POST', '/cli-auth/challenges', {
    command: pourquoi, requestedAccess: 'instance_admin_required' });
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
export async function choisirLAtelier(cle, organisation) {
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

// Comment lancer un simple programme : jamais chez Paperclip, toujours dans l'atelier.
export const dansLAtelier = (commande) => ({ command: 'ssh', timeoutSec: 60,
  args: ['-F', '/outils/ssh_config', 'atelier', commande] });

// Le minimum : ni embaucher, ni toucher aux autres agents. Deux droits s'ouvrent au besoin :
//   distribue : confier des tâches à d'autres
//   previent  : réveiller, en finissant sa tâche, l'agent qui la lui a confiée. Paperclip utilise pour
//               cela l'interrupteur « canAssignTasksToAgents ». Le mode « protected » garde la porte
//               fermée : un agent protégé ne reçoit de tâche que de toi ou d'un agent qui distribue.
export async function limiterLesDroits(cle, agent, { distribue = false, previent = false } = {}) {
  await api(cle, 'PATCH', `/agents/${agent.id}/permissions`, { canCreateAgents: false, canCreateSkills: false,
    canAssignTasks: distribue, authorizationPolicy: { assignmentPolicy: { mode: 'protected' } } });
  await api(cle, 'PATCH', `/agents/${agent.id}/interaction-permissions`, {
    canAssignTasksToAgents: distribue || previent, canMentionAgents: false, canCommentOnOtherTasks: false,
    canEditOtherTasks: false, canConfigureOtherAgents: false,
  });
  await api(cle, 'PATCH', `/agents/${agent.id}/permission-grants`,
    { permissionKey: 'agents:configure', enabled: false });
}
