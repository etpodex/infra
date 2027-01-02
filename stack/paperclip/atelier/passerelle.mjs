// La passerelle : la seule sortie des agents vers Internet, et seulement vers les sites ci-dessous.
// Lancée en permanence dans le conteneur paperclip-passerelle. L'atelier la trouve grâce à HTTPS_PROXY
// (sshd_config). Les échanges restent chiffrés : elle voit le nom du site, jamais le contenu.

import http from 'node:http';
import net from 'node:net';

const SITES = new Set([
  // Claude : les réponses, puis la connexion à ton abonnement
  'api.anthropic.com', 'platform.claude.com', 'claude.ai',
  // Le code et sa documentation
  'github.com', 'api.github.com', 'codeload.github.com', 'raw.githubusercontent.com',
  'objects.githubusercontent.com', 'release-assets.githubusercontent.com',
  // Les bibliothèques JavaScript, puis Python
  'registry.npmjs.org', 'pypi.org', 'files.pythonhosted.org',
]);

// Une demande non chiffrée (http://) est toujours refusée
const passerelle = http.createServer((demande, reponse) => reponse.writeHead(403).end());

// « CONNECT site:443 » : ce que les programmes envoient pour ouvrir un tunnel chiffré
passerelle.on('connect', (demande, agent, debut) => {
  agent.on('error', () => agent.destroy());
  const site = demande.url.toLowerCase().replace(/:443$/, '');   // un autre port reste dans le nom, donc refusé
  if (!SITES.has(site)) {
    console.log(`Refusé : ${JSON.stringify(demande.url.slice(0, 200))}`);
    return agent.end('HTTP/1.1 403 Forbidden\r\n\r\n');
  }
  const internet = net.connect(443, site, () => {
    agent.write('HTTP/1.1 200 Connection Established\r\n\r\n');
    internet.write(debut);
    internet.pipe(agent).pipe(internet);
  });
  internet.on('error', (erreur) => { console.log(`${site} : ${erreur.message}`); agent.destroy(); });
  agent.on('close', () => internet.destroy());
  internet.on('close', () => agent.destroy());
});

passerelle.listen(3128, () => console.log(`Passerelle ouverte vers ${SITES.size} sites`));
