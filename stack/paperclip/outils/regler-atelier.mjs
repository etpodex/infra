// Fait travailler tous les agents dans l'atelier, un conteneur sans secrets, sans base et sans Internet.
// Quand : à la main, une fois, après la création de ton compte et de ton organisation :
//   sudo docker exec -it paperclip node /outils/regler-atelier.mjs
// Le relancer ne casse rien.

import { readFileSync } from 'node:fs';

// Appelle Paperclip et rend sa réponse. Une erreur arrête tout, avec son explication.
async function api(cle, methode, chemin, corps) {
  const reponse = await fetch(`http://paperclip:3100/api${chemin}`, {
    method: methode,
    headers: { 'content-type': 'application/json', ...(cle && { authorization: `Bearer ${cle}` }) },
    body: corps && JSON.stringify(corps),
  });
  const texte = await reponse.text();
  if (!reponse.ok) throw new Error(`${methode} ${chemin} : ${reponse.status} ${texte}`);
  return texte ? JSON.parse(texte) : null;
}

// Demande une clé temporaire. Tu l'acceptes dans ton navigateur : ce script ne voit jamais ton mot de passe.
async function demanderUneCle() {
  const demande = await api(null, 'POST', '/cli-auth/challenges', {
    command: 'Régler l’atelier', requestedAccess: 'instance_admin_required' });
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
}

async function regler() {
  const cle = await demanderUneCle();
  try {
    const [organisation] = await api(cle, 'GET', '/companies');
    if (!organisation) throw new Error("Crée d'abord ton organisation dans Paperclip.");
    await choisirLAtelier(cle, organisation);
    console.log("C'est réglé : les agents travailleront dans l'atelier.");
  } finally {
    await api(cle, 'POST', '/cli-auth/revoke-current');   // la clé ne sert plus à rien
  }
}

await regler().catch((erreur) => { console.error(erreur.message); process.exit(1); });
