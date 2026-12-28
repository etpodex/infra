#!/usr/bin/env python3
"""Fabrique la doc du code : docs/manuel/*.md -> apps/doc/site/index.html

Quand : à la main, après avoir changé un fichier .md ou le code expliqué.
Usage : python3 docs/manuel/construire.py     (il faut pandoc)

Les schémas interactifs viennent de docs/manuel/schemas/ : contenu.js (les textes),
moteur.js (le dessin) et style.css.

Une ligne "@@ fichier début fin" dans un .md est remplacée par ces lignes du vrai
fichier. Le script signale les lignes de code qu'aucun chapitre ne montre : c'est
souvent le signe que les numéros sont à mettre à jour.
"""
import html
import re
import subprocess
from pathlib import Path

ICI = Path(__file__).resolve().parent
DEPOT = ICI.parent.parent
SORTIE = DEPOT / "apps/doc/site/index.html"
LANGAGES = {".sh": "bash", ".yml": "yaml", ".yaml": "yaml", ".j2": "ini", ".cfg": "ini", ".js": "javascript", ".py": "python",
            ".md": "markdown", ".hujson": "javascript"}
# Textes et modèles volontairement résumés, ou fichiers de la doc elle-même
IGNORES = ("README.md", "docs/", "apps/doc/site/", "apps/taches/site/", "apps/taches/nginx.conf", "stack/dashboard/bouton/site/",
           "stack/claude/skills/")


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


def main():
    montrees, menu, corps = {}, [], []
    for n, fichier in enumerate(sorted(ICI.glob("[0-9]*.md"))):
        page = pandoc(inserer_code(fichier.read_text(encoding="utf-8"), montrees),
                      f"--id-prefix=c{n}-", "--wrap=none")
        # pandoc préfixe aussi les liens vers les schémas et vers les autres chapitres (« c7-… ») : on l'enlève
        page = re.sub(rf'href="#c{n}-(schema-|c\d+-)', r'href="#\1', page)
        titre = re.search(r"<h1[^>]*>(.*?)</h1>", page, re.S)[1]
        titre = html.escape(html.unescape(re.sub(r"<[^>]+>", "", titre)))
        sous = "".join(f'<li><a href="#{i}">{re.sub(r"<[^>]+>", "", t)}</a></li>'
                       for i, t in re.findall(r'<h2[^>]*id="([^"]+)"[^>]*>(.*?)</h2>', page, re.S))
        menu.append(f'<li><a href="#chap{n}">{titre}</a><ul>{sous}</ul></li>')
        corps.append(f'<section id="chap{n}" data-titre="{titre}">{page}</section>')

    modele = (ICI / "modele.html").read_text(encoding="utf-8")
    schemas = {f: (ICI / "schemas" / f).read_text(encoding="utf-8") for f in ("style.css", "contenu.js", "moteur.js")}
    modele = (modele.replace("/*SCHEMAS-STYLE*/", schemas["style.css"])
                    .replace("/*SCHEMAS-CODE*/", schemas["contenu.js"] + schemas["moteur.js"]))
    SORTIE.parent.mkdir(parents=True, exist_ok=True)
    SORTIE.write_text(modele.replace("<!--MENU-->", "".join(menu))
                            .replace("<!--CORPS-->", "\n".join(corps)), encoding="utf-8")
    print(f"Écrit : {SORTIE.relative_to(DEPOT)}")

    suivis = subprocess.run(["git", "-C", str(DEPOT), "ls-files", "-co", "--exclude-standard"],
                            capture_output=True, text=True, check=True).stdout.split()
    for chemin in suivis:
        if chemin.startswith(IGNORES):
            continue
        absentes = [i for i, ligne in enumerate(lignes(chemin), 1)
                    if ligne.strip() and i not in montrees.get(chemin, ())]
        if absentes:
            print(f"Non expliqué : {chemin}, lignes {absentes}")


if __name__ == "__main__":
    main()
