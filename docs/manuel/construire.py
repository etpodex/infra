#!/usr/bin/env python3
"""Fabrique la doc du code : docs/manuel/*.md -> apps/doc/site/index.html

Quand : à la main, après avoir changé un fichier .md ou le code expliqué.
Usage : python3 docs/manuel/construire.py     (il faut pandoc)

Les schémas interactifs viennent de docs/manuel/schemas/ : contenu.js (les textes),
moteur.js (le dessin) et style.css.

Une ligne "@@ fichier début fin" dans un .md est remplacée par ces lignes du vrai
fichier. Le script signale les lignes de code qu'aucun chapitre ne montre : c'est
souvent le signe que les numéros sont à mettre à jour, et les fichiers absents de
fichiers.md.

Liens : #droits mène à la page droits.md, #code:install.sh au code expliqué d'install.sh.
"""
import html
import re
import subprocess
from pathlib import Path
from urllib.parse import unquote

ICI = Path(__file__).resolve().parent
DEPOT = ICI.parent.parent
SORTIE = DEPOT / "apps/doc/site/index.html"
# Les onglets du haut, et les pages de chacun, dans l'ordre
ONGLETS = {
    "Accueil": ["accueil", "nouveautes"],
    "Fichiers": ["fichiers", "install", "scripts", "ansible", "conteneurs", "hermes", "claude", "paperclip", "github", "regles"],
    "Droits et clés": ["droits", "cles", "portes"],
    "Apprendre": ["schemas", "bases", "maitrise"],
}
LANGAGES = {".sh": "bash", ".yml": "yaml", ".yaml": "yaml", ".j2": "ini", ".cfg": "ini", ".js": "javascript", ".mjs": "javascript", ".py": "python",
            ".md": "markdown", ".hujson": "javascript"}
# Textes et modèles volontairement résumés, ou fichiers de la doc elle-même
IGNORES = ("README.md", "docs/", "apps/doc/site/", "apps/taches/site/", "apps/taches/nginx.conf",
           "apps/toeic/site/", "apps/toeic/source/", "apps/toeic/nginx.conf", "stack/dashboard/bouton/site/",
           "stack/claude/skills/", "stack/paperclip/outils/roles/", "stack/paperclip/atelier/Accueil.md",
           "stack/paperclip/atelier/Tableau.base")


def langage(chemin):
    if chemin.endswith("Dockerfile"):
        return "dockerfile"
    return LANGAGES.get(Path(chemin).suffix, "")


def lignes(chemin):
    return (DEPOT / chemin).read_text(encoding="utf-8").splitlines()


def inserer_code(texte, montrees):
    """Remplace chaque ligne "@@ fichier début fin" par un bloc de code."""
    def bloc(m):
        chemin, debut, fin = m[1], int(m[2]), int(m[3])
        contenu = lignes(chemin)
        if fin > len(contenu):
            raise SystemExit(f"{chemin} n'a que {len(contenu)} lignes, {fin} demandée")
        montrees.setdefault(chemin, set()).update(range(debut, fin + 1))
        code = "\n".join(contenu[debut - 1:fin]).strip("\n")
        return f"\n*{chemin}, lignes {debut} à {fin}*\n\n````{langage(chemin)}\n{code}\n````\n"
    return re.sub(r"^@@ (\S+) (\d+) (\d+)$", bloc, texte, flags=re.M)


def pandoc(texte, *options):
    return subprocess.run(["pandoc", "-f", "gfm-tex_math_dollars", "-t", "html5", *options],
                          input=texte, capture_output=True, text=True, check=True).stdout


def sans_balises(texte):
    return html.unescape(re.sub(r"<[^>]+>", "", texte))


def habiller_tableau(m):
    """Ajoute à chaque case le nom de sa colonne (affiché sur téléphone) et son état : ✓, ◐ ou ✕."""
    colonnes = [html.escape(sans_balises(t), quote=True) for t in re.findall(r"<th(?:\s[^>]*)?>(.*?)</th>", m[0], re.S)]

    def ligne(rangee):
        numero = iter(range(len(colonnes)))

        def case(c):
            etat = {"✓": "oui", "◐": "limite", "✕": "non"}.get(c[1].strip()[:1], "")
            return f'<td data-titre="{colonnes[next(numero)]}"' + (f' class="{etat}"' if etat else "") + f">{c[1]}</td>"
        return re.sub(r"<td[^>]*>(.*?)</td>", case, rangee[0], flags=re.S)
    return re.sub(r"<tr[^>]*>.*?</tr>", ligne, m[0], flags=re.S)


def construire_page(nom, montrees):
    page = pandoc(inserer_code((ICI / f"{nom}.md").read_text(encoding="utf-8"), montrees), f"--id-prefix={nom}-", "--wrap=none")
    # pandoc préfixe aussi les liens internes (« droits-cles ») : on l'enlève
    page = page.replace(f'href="#{nom}-', 'href="#')
    page = re.sub(r'<a href="#cb\d+-\d+"[^>]*></a>', "", page)   # une ancre par ligne de code, inutile ici
    # Espace insécable avant « : ? ! ; » » et après « « », hors du code : jamais un signe seul en début de ligne
    page = "".join(m if m.startswith("<") else re.sub(r" (?=[:?!;»])|(?<=«) ", "\u00a0", m)
                   for m in re.split(r"(<(?:pre|code|div)\b.*?</(?:pre|code|div)>|<[^>]+>)", page, flags=re.S))
    page = re.sub(r"<table.*?</table>", habiller_tableau, page, flags=re.S)
    # « Rôle global … Quand … » devient une fiche, mise en valeur sous le titre du fichier
    return re.sub(r"<p>(<strong>Rôle global</strong>.*?)</p>", r'<p class="fiche">\1</p>', page, flags=re.S)


def adresses_du_code(pages):
    """Pour chaque fichier montré, le titre au-dessus de son premier bloc : {"install.sh": "install-préparation"}"""
    adresses = {}
    for page in pages.values():
        titre = None
        for m in re.finditer(r'<h[12][^>]*id="([^"]+)"|<p><em>(\S+), lignes \d+ à \d+</em></p>', page):
            if m[1]:
                titre = m[1]
            else:
                adresses.setdefault(m[2], titre)
    return adresses


def relier(pages):
    """Mène chaque lien « code:… » et chaque nom de fichiers.md au code expliqué. Refuse un lien mort."""
    code = adresses_du_code(pages)

    def nom_de_fichier(m):
        # Un dossier mène à son premier fichier expliqué, par exemple stack/claude/skills/
        but = code.get(m[1]) or next((a for f, a in code.items() if m[1].endswith("/") and f.startswith(m[1])), None)
        return f'<td data-titre="Fichier"><a href="#{but}"><code>{m[1]}</code></a></td>' if but else m[0]
    pages["fichiers"] = re.sub(r'<td data-titre="Fichier"><code>([^<]+)</code></td>', nom_de_fichier, pages["fichiers"])

    ids = set(pages) | {i for page in pages.values() for i in re.findall(r'id="([^"]+)"', page)}
    for nom, page in pages.items():
        page = re.sub(r'href="#code:([^"]+)"', lambda m: f'href="#{code.get(m[1], "introuvable:" + m[1])}"', page)
        morts = [a for a in re.findall(r'href="#([^"]+)"', page) if unquote(a) not in ids]
        if morts:
            raise SystemExit(f"{nom}.md : liens sans destination : {morts}")
        pages[nom] = page


def main():
    oubliees = {f.stem for f in ICI.glob("*.md")} ^ {nom for noms in ONGLETS.values() for nom in noms}
    if oubliees:
        raise SystemExit(f"Pages absentes de ONGLETS, ou sans fichier : {sorted(oubliees)}")
    montrees = {}
    pages = {nom: construire_page(nom, montrees) for noms in ONGLETS.values() for nom in noms}
    relier(pages)

    onglets, menu, corps = [], [], []
    for onglet, noms in ONGLETS.items():
        onglets.append(f'<a href="#{noms[0]}">{onglet}</a>')
        for nom in noms:
            page = pages[nom]
            titre = html.escape(sans_balises(re.search(r"<h1[^>]*>(.*?)</h1>", page, re.S)[1]))
            sous = "".join(f'<li><a href="#{i}">{html.escape(sans_balises(t))}</a></li>'
                           for i, t in re.findall(r'<h2[^>]*id="([^"]+)"[^>]*>(.*?)</h2>', page, re.S))
            menu.append(f'<li><a href="#{nom}">{titre}</a><ul>{sous}</ul></li>')
            corps.append(f'<section id="{nom}" data-titre="{titre}" data-onglet="{onglet}">{page}</section>')

    modele = (ICI / "modele.html").read_text(encoding="utf-8")
    schemas = {f: (ICI / "schemas" / f).read_text(encoding="utf-8") for f in ("style.css", "contenu.js", "moteur.js")}
    modele = (modele.replace("/*SCHEMAS-STYLE*/", schemas["style.css"])
                    .replace("/*SCHEMAS-CODE*/", schemas["contenu.js"] + schemas["moteur.js"]))
    SORTIE.parent.mkdir(parents=True, exist_ok=True)
    SORTIE.write_text(modele.replace("<!--ONGLETS-->", "".join(onglets))
                            .replace("<!--MENU-->", "".join(menu))
                            .replace("<!--CORPS-->", "\n".join(corps)), encoding="utf-8")
    print(f"Écrit : {SORTIE.relative_to(DEPOT)}")

    suivis = subprocess.run(["git", "-C", str(DEPOT), "ls-files", "-co", "--exclude-standard"],
                            capture_output=True, text=True, check=True).stdout.split()
    suivis = [chemin for chemin in suivis if (DEPOT / chemin).exists()]   # un fichier supprimé reste suivi jusqu'au commit
    listes = set(re.findall(r"^\| `([^`]+)` \|", (ICI / "fichiers.md").read_text(encoding="utf-8"), re.M))
    dossiers = tuple(f for f in listes if f.endswith("/"))
    for chemin in suivis:
        if chemin not in listes and not chemin.startswith(dossiers):
            print(f"Absent de fichiers.md : {chemin}")
        if chemin.startswith(IGNORES):
            continue
        absentes = [i for i, ligne in enumerate(lignes(chemin), 1)
                    if ligne.strip() and i not in montrees.get(chemin, ())]
        if absentes:
            print(f"Non expliqué : {chemin}, lignes {absentes}")
    for f in listes:
        if not (DEPOT / f).exists():
            print(f"Dans fichiers.md mais plus dans le dépôt : {f}")


if __name__ == "__main__":
    main()
