// Moteur des schémas : dessine chaque <div class="schema" data-schema="..."> de la page.
// Quand : inséré par construire.py après contenu.js, exécuté à l'ouverture de la doc.
// Aucune bibliothèque : des cases HTML, et des flèches SVG tracées entre elles.
const dessins = {};
const calme = matchMedia('(prefers-reduced-motion: reduce)');

// Crée un élément. Le texte passe par texteRiche, jamais par innerHTML.
function el(balise, classe, contenu, ...enfants) {
  const e = document.createElement(balise);
  if (classe) e.className = classe;
  if (contenu) texteRiche(e, contenu);
  e.append(...enfants);
  return e;
}
// `mot` devient du code, *mot* de l'italique
function texteRiche(e, t) {
  e.replaceChildren(...t.split(/(`[^`]+`|\*[^*]+\*)/).filter(Boolean).map(m => {
    if (!/^(`.+`|\*.+\*)$/.test(m)) return m;
    const x = document.createElement(m[0] === '`' ? 'code' : 'em');
    x.textContent = m.slice(1, -1);
    return x;
  }));
}
function bouton(texte, clic, classe) {
  const b = el('button', classe, texte);
  b.type = 'button';
  b.addEventListener('click', clic);
  return b;
}
// Une rangée de choix : un seul est actif à la fois
function choix(noms, titre, choisir) {
  const bs = noms.map((n, i) => bouton(n, () => activer(i)));
  const activer = i => { bs.forEach((b, j) => b.setAttribute('aria-pressed', i === j)); choisir(i); };
  const r = el('div', 'choix', '', ...bs);
  r.setAttribute('role', 'group');
  r.setAttribute('aria-label', titre);
  return [r, activer];
}
// Le texte qui change : un lecteur d'écran l'annonce
function legende() {
  const l = el('div', 'legende');
  l.setAttribute('aria-live', 'polite');
  return l;
}

// ---------- Un trajet, étape par étape ----------
dessins.trajet = (hote, nom) => {
  const t = TRAJETS[nom];
  let scenario, n = 0, minuteur;
  const scene = el('div', 'scene'), suivi = el('div', 'suivi'), texte = legende(), compteur = el('span', 'compteur');
  const cases = {};
  for (const [id, c] of Object.entries(t.noeuds)) {
    const b = cases[id] = bouton('', () => {
      const i = scenario.etapes.findIndex((e, k) => e.ou === id && k > n);
      const j = i < 0 ? scenario.etapes.findIndex(e => e.ou === id) : i;
      if (j >= 0) { arreter(); aller(j); }
    }, 'case');
    b.append(el('small', '', c.genre), el('strong', '', c.nom), el('span', 'marque'));
    b.style.cssText = `--c:${c.ici[0]};--l:${c.ici[1]};--ct:${c.tel[0]};--lt:${c.tel[1]}`;
  }
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('aria-hidden', 'true');
  scene.append(svg, ...Object.values(cases));
  scene.style.setProperty('--colonnes', Math.max(...Object.values(t.noeuds).map(c => c.ici[0])));

  // Une flèche part du bord d'une case et arrive au bord de l'autre
  function chemin(a, b, decale) {
    const A = cases[a], B = cases[b];
    const ax = A.offsetLeft + A.offsetWidth / 2, ay = A.offsetTop + A.offsetHeight / 2;
    const bx = B.offsetLeft + B.offsetWidth / 2, by = B.offsetTop + B.offsetHeight / 2;
    const d = decale ? 7 : 0;      // aller et retour : deux flèches côte à côte
    if (Math.abs(ay - by) < 8) {
      const s = Math.sign(bx - ax);
      const y = ay + s * d;
      return `M${ax + s * (A.offsetWidth / 2 + 3)} ${y}L${bx - s * (B.offsetWidth / 2 + 8)} ${y}`;
    }
    const s = Math.sign(by - ay), y1 = ay + s * (A.offsetHeight / 2 + 3), y2 = by - s * (B.offsetHeight / 2 + 8);
    if (Math.abs(ax - bx) < 8) return `M${ax + s * d} ${y1}L${bx + s * d} ${y2}`;
    const m = (y1 + y2) / 2;
    return `M${ax + s * d} ${y1}C${ax + s * d} ${m + s * 12} ${bx + s * d} ${m - s * 12} ${bx + s * d} ${y2}`;
  }
  function trait(d, classe) {
    const p = document.createElementNS(svg.namespaceURI, 'path');
    p.setAttribute('d', d);
    p.setAttribute('class', classe);
    svg.append(p);
    return p;
  }
  function tracer(anime) {
    if (!scene.offsetWidth) return;      // chapitre caché : rien à mesurer
    svg.replaceChildren();
    const pris = scenario.etapes.slice(1, n + 1).map((e, i) => `${scenario.etapes[i].ou}>${e.ou}`);
    // seulement les flèches de l'histoire choisie : les autres embrouillent
    const paires = new Set(scenario.etapes.slice(1).map((e, i) => `${scenario.etapes[i].ou}>${e.ou}`));
    const fils = t.liens.filter(l => paires.has(l));
    let actif;
    for (const l of fils) {
      const [a, b] = l.split('>'), ici = l === pris.at(-1);
      const loin = Math.abs(t.noeuds[a].ici[0] - t.noeuds[b].ici[0]) > 1;
      const p = trait(chemin(a, b, loin || fils.includes(`${b}>${a}`)), 'fil' + (pris.includes(l) ? ' pris' : '') + (ici ? ' actif' : ''));
      // la pointe : un petit triangle dans le sens de l'arrivée
      const L = p.getTotalLength(), f = p.getPointAtLength(L), g = p.getPointAtLength(L - 2);
      const r = Math.atan2(f.y - g.y, f.x - g.x) * 180 / Math.PI;
      const w = trait('M6 0L-3 -5L-3 5Z', 'pointe' + (pris.includes(l) ? ' pris' : ''));
      w.setAttribute('transform', `translate(${f.x} ${f.y}) rotate(${r})`);
      if (ici) actif = p;
    }
    if (anime && actif && !calme.matches) {
      const rond = document.createElementNS(svg.namespaceURI, 'circle'), L = actif.getTotalLength(), t0 = performance.now();
      rond.setAttribute('r', 6);
      svg.append(rond);
      const avancer = t => {
        const k = Math.min(1, (t - t0) / 600), p = actif.getPointAtLength(L * k);
        rond.setAttribute('cx', p.x); rond.setAttribute('cy', p.y);
        if (k < 1 && rond.isConnected) requestAnimationFrame(avancer); else rond.remove();
      };
      requestAnimationFrame(avancer);
    }
  }

  function aller(i) {
    n = Math.max(0, Math.min(i, scenario.etapes.length - 1));
    const e = scenario.etapes[n], vus = scenario.etapes.slice(0, n).map(x => x.ou);
    const utiles = new Set(scenario.etapes.map(x => x.ou));
    for (const [id, c] of Object.entries(cases)) {
      const etat = id === e.ou ? (e.ko ? 'ko' : 'actif') : vus.includes(id) ? 'vu' : '';
      c.dataset.etat = etat;
      c.disabled = !utiles.has(id);
      c.querySelector('.marque').textContent = { ko: `✕ ${e.mot || 'bloqué'}`, actif: '● ici', vu: '✓ passé' }[etat] || '';
    }
    texte.replaceChildren(el('h4', '', e.titre), el('p', '', e.texte));
    compteur.textContent = `${n + 1} / ${scenario.etapes.length}`;
    avant.disabled = !n;
    apres.disabled = n === scenario.etapes.length - 1;
    if (scenario.suivi) {
      const val = k => scenario.etapes.slice(0, k + 1).findLast(x => x.val)?.val || [];
      suivi.replaceChildren(el('p', '', scenario.sujet), ...scenario.suivi.map((s, k) => {
        const neuf = n > 0 && val(n)[k] !== val(n - 1)[k];
        return el('div', neuf ? 'neuf' : '', '', el('small', '', s), el('strong', '', val(n)[k]), el('span', '', neuf ? 'vient de changer' : ''));
      }));
    }
    suivi.hidden = !scenario.suivi;
    tracer(true);
  }

  function arreter() { clearTimeout(minuteur); minuteur = 0; lecture.textContent = '▶ Lecture'; }
  function jouer() {
    if (n === scenario.etapes.length - 1) aller(0);
    lecture.textContent = '❚❚ Pause';
    const suite = () => {
      const e = scenario.etapes[n];
      minuteur = setTimeout(() => {
        if (!scene.offsetWidth || n === scenario.etapes.length - 1) return arreter();
        aller(n + 1);
        suite();
      }, 1500 + (e.titre.length + e.texte.length) * 35);   // le temps de lire
    };
    suite();
  }
  const avant = bouton('← Avant', () => { arreter(); aller(n - 1); });
  const apres = bouton('Étape suivante →', () => { arreter(); aller(n + 1); }, 'fort');
  const lecture = bouton('▶ Lecture', () => minuteur ? arreter() : jouer());
  const [rangee, activer] = choix(t.scenarios.map(s => s.nom), 'Choisir une histoire', i => { arreter(); scenario = t.scenarios[i]; aller(0); });
  hote.append(rangee, scene, suivi, texte, el('div', 'commandes', '', avant, apres, lecture, compteur));

  // La même chose en texte : pour la recherche, l'impression et les lecteurs d'écran
  const d = el('details', '', '', el('summary', '', 'Lire toutes les étapes'));
  for (const s of t.scenarios) {
    d.append(el('h4', '', s.nom), el('ol', '', '', ...s.etapes.map(e => el('li', '', '', el('strong', '', e.titre + '. '), el('span', '', e.texte)))));
  }
  hote.append(d);
  activer(0);
  // Redessine quand la largeur change, ou quand le chapitre s'affiche
  new ResizeObserver(() => {
    if (scene.offsetWidth) scene.classList.toggle('etroit', hote.clientWidth < 620);
    tracer(false);
  }).observe(hote);
};

// ---------- La carte du serveur ----------
dessins.carte = hote => {
  const infos = legende(), tous = {}, donnees = {};
  const plan = el('div', 'plan', '', ...CARTE.map(z => el('div', 'zone', '', el('h4', '', z.zone),
    el('div', 'pieces', '', ...Object.entries(z.elements).map(([id, e]) => {
      donnees[id] = e;
      return tous[id] = bouton('', () => montrer(id), 'case');
    })))));
  function montrer(id) {
    const e = donnees[id];
    for (const [k, b] of Object.entries(tous)) {
      const etat = k === id ? 'actif' : e.parle.includes(k) ? 'lie' : '';
      b.dataset.etat = etat;
      b.setAttribute('aria-pressed', k === id);
      b.querySelector('.marque').textContent = { actif: '● choisi', lie: '↔ relié' }[etat] || '';
    }
    infos.replaceChildren(el('h4', '', e.nom), el('p', '', e.role), el('dl', '', '',
      el('dt', '', 'Où'), el('dd', '', e.ou), el('dt', '', 'Quand'), el('dd', '', e.quand),
      el('dt', '', 'Échange avec'), el('dd', '', e.parle.map(k => donnees[k].nom).join(', ') || 'Personne')));
  }
  for (const [id, b] of Object.entries(tous)) b.append(el('strong', '', donnees[id].nom), el('span', 'marque'));
  hote.append(infos, plan);
  montrer('sync');
};

// ---------- Ansible : comparer, puis corriger ----------
dessins.ansible = hote => {
  const lignes = REGLAGES.map(r => ({ ...r, reel: r.voulu }));
  const bilan = legende(), corps = el('tbody');
  const lancer = bouton('Lancer Ansible', async () => {
    const boutons = corps.querySelectorAll('button');
    lancer.disabled = true;
    boutons.forEach(b => { b.disabled = true; });
    let change = 0;
    for (const l of lignes) { l.avis.textContent = ''; l.tr.dataset.etat = ''; }
    for (const l of lignes) {
      l.tr.dataset.etat = 'actif';
      if (!calme.matches) await new Promise(f => setTimeout(f, 450));
      if (l.hors) { l.tr.dataset.etat = ''; l.avis.textContent = 'pas dans le code : pas vu'; continue; }
      const faux = l.reel !== l.voulu;
      if (faux) { change++; l.reel = l.voulu; l.valeur.textContent = l.reel; }
      l.tr.dataset.etat = faux ? 'neuf' : 'vu';
      l.avis.textContent = faux ? '✎ changed : corrigé' : '✓ ok : déjà bon';
    }
    const reste = lignes.some(l => l.hors && l.reel !== l.voulu);
    bilan.replaceChildren(el('p', '', `\`PLAY RECAP : ok=5 changed=${change}\``), el('p', '',
      (change ? `${change} réglage${change > 1 ? 's' : ''} sur 5 remis en place. Relance : tout sera « ok ».` : 'Tout était conforme : rien n\'a été touché. C\'est l\'idempotence.')
      + (reste ? ' Le port 5000, lui, est toujours ouvert : Ansible ne corrige que ce que le code décrit.' : '')));
    for (const l of lignes) l.raz();
    boutons.forEach(b => { b.disabled = false; });
    lancer.disabled = false;
  }, 'fort');
  for (const l of lignes) {
    l.valeur = el('strong', '', l.reel);
    l.avis = el('span', 'avis');
    const b = bouton('Dérégler', () => {
      l.reel = l.reel === l.voulu ? l.autre : l.voulu;
      l.valeur.textContent = l.reel;
      l.tr.dataset.etat = l.reel === l.voulu ? '' : 'ko';
      l.avis.textContent = l.reel === l.voulu ? '' : 'différent du code';
      l.raz();
    });
    l.raz = () => {
      b.textContent = l.reel === l.voulu ? 'Dérégler' : 'Remettre';
      b.setAttribute('aria-label', `${b.textContent} : ${l.nom}`);
    };
    l.raz();
    l.tr = el('tr', '', '', el('th', '', l.nom), el('td', '', l.hors ? 'rien' : l.voulu), el('td', '', '', l.valeur), el('td', '', '', l.avis), el('td', '', '', b));
    ['Le code veut', 'Le serveur a', 'Ansible dit', ''].forEach((t, i) => { l.tr.children[i + 1].dataset.titre = t; });
    corps.append(l.tr);
  }
  const tete = el('thead', '', '', el('tr', '', '', ...['Réglage', 'Le code veut', 'Le serveur a', 'Ansible dit', ''].map(t => el('th', '', t))));
  bilan.append(el('p', '', 'Dérègle une ou deux lignes, puis lance Ansible. Lance-le ensuite une deuxième fois.'));
  hote.append(el('table', 'reglages', '', tete, corps), el('div', 'commandes', '', lancer), bilan);
};

// ---------- install.sh : les étapes selon l'option ----------
dessins.install = hote => {
  const liste = el('ol', 'etapes'), commande = el('p', 'commande');
  const [rangee, activer] = choix(MODES.map(m => m.nom), 'Choisir comment install.sh est lancé', i => {
    texteRiche(commande, `\`${MODES[i].commande}\``);
    liste.replaceChildren(...ETAPES.map(e => {
      const saute = e.modes[i].startsWith('non : ');
      const li = el('li', saute ? 'saute' : '', '', el('strong', '', e.nom), el('span', 'marque', saute ? '⤼ sautée' : '✓ faite'),
        el('p', '', e.modes[i].replace(/^non : (.)/, (_, c) => c.toUpperCase())));
      return li;
    }));
  });
  hote.append(rangee, commande, liste);
  activer(0);
};

// ---------- Ce qui bouge, ce qui reste ----------
dessins.effets = hote => {
  const texte = legende(), grille = el('div', 'pieces cibles');
  const cases = Object.fromEntries(Object.entries(CIBLES).map(([id, nom]) => [id, el('div', 'case', '', el('strong', '', nom), el('span', 'marque'))]));
  grille.append(...Object.values(cases));
  const [rangee, activer] = choix(CHANGEMENTS.map(c => c.nom), 'Choisir ce que tu modifies', i => {
    const c = CHANGEMENTS[i];
    for (const [id, e] of Object.entries(cases)) {
      const effet = c.effets[id];
      e.dataset.etat = effet ? (effet === 'arrete' ? 'ko' : 'neuf') : '';
      e.querySelector('.marque').textContent = effet ? `✎ ${EFFETS[effet]}` : '✓ reste';
    }
    texte.replaceChildren(el('p', '', c.texte));
  });
  hote.append(el('p', 'consigne', 'Dans Git, je modifie…'), rangee, grille, texte);
  activer(0);
};

// ---------- Un conteneur se jette, un volume se garde ----------
dessins.conteneur = hote => {
  let dedans, volume, numero = 1;
  const boite = el('div', 'boite'), tiroir = el('div', 'boite tiroir'), texte = legende();
  const dire = t => texte.replaceChildren(el('p', '', t));
  const remplir = (e, titre, sous, fichiers) => e.replaceChildren(el('h4', '', titre), el('p', '', sous),
    el('ul', '', '', ...fichiers.map(f => el('li', '', f))));
  function montrer() {
    remplir(boite, `Conteneur Hermes n° ${numero}`, 'Fabriqué à partir de l\'image', ['`programme` (vient de l\'image)', ...dedans]);
    remplir(tiroir, 'Volume /srv/data/hermes', 'Sur le disque de la Surface', volume);
  }
  function vider() { dedans = []; volume = ['`mémoire`', '`connexion Claude`']; }
  hote.append(el('div', 'duo', '', boite, tiroir), el('div', 'commandes', '',
    bouton('Écrire dans le conteneur', () => { dedans.push(`\`note-${dedans.length + 1}.txt\``); montrer(); dire('La note est rangée dans le conteneur lui-même. Elle semble en sécurité… pour l\'instant.'); }),
    bouton('Écrire dans le volume', () => { volume.push(`\`note-${volume.length - 1}.txt\``); montrer(); dire('La note est rangée dans `/opt/data`, vu du conteneur. C\'est le même dossier que `/srv/data/hermes`, vu de la Surface.'); }),
    bouton('Recréer le conteneur', () => {
      const perdu = dedans.length;
      dedans = []; numero++; montrer();
      dire((perdu ? `${perdu} note${perdu > 1 ? 's perdues' : ' perdue'} : l'ancien conteneur a été jeté avec son contenu. ` : 'L\'ancien conteneur est jeté, un neuf le remplace. ') + 'Le volume, lui, n\'a pas bougé. C\'est ce qui se passe quand tu changes un `compose.yaml`.');
    }, 'fort')), texte);
  vider(); montrer();
  dire('Écris une note de chaque côté, puis recrée le conteneur.');
};

// ---------- La fonction demander, sur le vrai code ----------
dessins.fonction = hote => {
  const code = hote.querySelector('pre code'), lignes = [...code.children];
  let etapes, n = 0;
  const texte = legende(), memoire = el('div', 'memoire'), compteur = el('span', 'compteur');
  function aller(i) {
    n = i;
    const e = etapes[n];
    lignes.forEach(l => l.classList.toggle('lue', l.textContent.includes(e.ligne)));
    texte.replaceChildren(el('p', '', e.texte));
    const vars = Object.assign({}, ...etapes.slice(0, n + 1).map(x => x.memoire || {}));
    memoire.replaceChildren(el('h4', '', 'En mémoire'), ...(Object.keys(vars).length
      ? Object.entries(vars).map(([k, v]) => {
        const neuf = n > 0 && (e.memoire || {})[k] !== undefined;
        return el('div', neuf ? 'neuf' : '', '', el('code', '', k), el('strong', '', v || '(vide)'), el('span', '', neuf ? 'vient de changer' : ''));
      })
      : [el('p', '', 'Rien pour l\'instant.')]));
    compteur.textContent = `${n + 1} / ${etapes.length}`;
    avant.disabled = !n;
    apres.disabled = n === etapes.length - 1;
  }
  const avant = bouton('← Avant', () => aller(n - 1)), apres = bouton('Ligne suivante →', () => aller(n + 1), 'fort');
  const [rangee, activer] = choix(FONCTION.map(s => s.nom), 'Choisir un cas', i => { etapes = FONCTION[i].etapes; aller(0); });
  hote.prepend(rangee);
  hote.append(memoire, texte, el('div', 'commandes', '', avant, apres, compteur));
  activer(0);
};

for (const h of document.querySelectorAll('.schema')) {
  const [genre, nom] = h.dataset.schema.split(':');
  dessins[genre](h, nom);
}
