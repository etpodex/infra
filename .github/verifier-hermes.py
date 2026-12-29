#!/usr/bin/env python3
"""Dit si Hermes peut fusionner une PR lui-même, ou si elle attend ethan.

Quand : lancé par check.yml (contrôle « accord-ethan ») sur les PR qui ne viennent pas d'ethan.
Résultat : code 0 si Hermes peut fusionner, code 1 avec les raisons sinon.
Compare HEAD^1 (main) et HEAD (main avec la PR). C'est la version de main qui est lancée :
une PR ne peut donc pas modifier le contrôle qui la juge.
"""
import json
import re
import subprocess
import sys
from pathlib import Path

DEPOT = Path.cwd()

# Hermes fusionne ce qui est dans LIBRE et pas dans RESERVE. Un nouveau dossier est donc réservé d'office.
LIBRE = re.compile(r"(apps/[^/]+/.+|docs/.+\.(md|html|css|js|svg|png|jpe?g|webp)|README\.md)")
RESERVE = re.compile(
    r"apps/taches/.*"                    # même adresse qu'Hermes et Claude admin : sa page peut leur donner des ordres
    r"|docs/adr/.*"                      # les décisions d'ethan
    r"|docs/manuel/construire\.py"       # lancé par Claude, qui est administrateur du serveur
    r"|(.*/)?(AGENTS|CLAUDE)(\.[^/]+)?\.md|(.*/)?\.claude/.*",   # consignes lues par les agents
    re.IGNORECASE,
)

# Tout réglage absent de ces listes demande l'accord d'ethan (privileged, devices, cap_add, pid...).
REGLAGES = {"name", "services", "networks", "volumes"}
SERVICE = {
    "build", "cap_drop", "command", "container_name", "cpus", "depends_on", "entrypoint", "environment",
    "expose", "healthcheck", "hostname", "image", "init", "labels", "mem_limit", "networks",
    "pids_limit", "ports", "read_only", "restart", "security_opt", "shm_size", "stop_grace_period",
    "tmpfs", "user", "volumes", "working_dir",
}
CONSTRUCTION = {"args", "context", "dockerfile", "target"}
PORTS_DEJA_A = {"doc": {"8081"}}   # applis qui ont déjà une adresse Tailscale
VARIABLES_PERMISES = ("labels", "environment")   # ailleurs, une variable vaudrait autre chose sur le serveur


def git(*args):
    return subprocess.run(["git", "-c", "core.quotePath=off", *args], check=True, capture_output=True, text=True).stdout


def lire_compose(dossier):
    """La configuration telle que Docker la comprend."""
    r = subprocess.run(["docker", "compose", "config", "--format", "json", "--no-interpolate", "--no-env-resolution"],
                       cwd=dossier, capture_output=True, text=True)
    return (json.loads(r.stdout), "") if r.returncode == 0 else (None, r.stderr.strip())


def ports_reserves():
    """Les ports déjà publiés par Tailscale : une autre appli pourrait y prendre la place d'un service."""
    texte = git("show", "HEAD^1:ansible/acces/adresses-web.yml")
    return set(re.findall(r"conteneur:\s*(\d+)", texte))


def conteneurs_des_autres(nom):
    return {n for f in DEPOT.glob("*/*/compose.yaml") if f.parent != DEPOT / "apps" / nom
            for n in re.findall(r"container_name:\s*([\w.-]+)", f.read_text())}


def controler_appli(nom):
    dossier = DEPOT / "apps" / nom
    if not dossier.exists():
        return   # appli retirée
    # Avec un tiret aussi : paperclip-base et paperclip-atelier ont leurs dossiers dans /srv/data
    if any(nom == s or nom.startswith(f"{s}-") for s in ("bouton", "claude", *(d.name for d in (DEPOT / "stack").iterdir()))):
        yield f"le nom « {nom} » est celui d'un service du serveur"
    if any(f.is_symlink() for f in [dossier, *dossier.rglob("*")]):
        yield "un lien symbolique peut mener hors du dossier de l'appli"
    if not (dossier / "compose.yaml").is_file():
        yield "compose.yaml est absent"
        return
    if any(re.match(r"(docker-)?compose.*\.ya?ml$", f.name) for f in dossier.iterdir() if f.name != "compose.yaml"):
        yield "un seul fichier compose est permis"
    # extends et include lisent un autre fichier, qui peut changer plus tard ou différer sur le serveur.
    # « ! » et la barre oblique inverse permettraient d'écrire ces mots autrement.
    if re.search(r"extends|include|!|\\", (dossier / "compose.yaml").read_text()):
        yield "« extends », « include », « ! » ou une barre oblique inverse dans compose.yaml"
    config, erreur = lire_compose(dossier)
    if config is None:
        yield f"compose.yaml est refusé par Docker : {erreur}"
        return

    for cle in config.keys() - REGLAGES:
        yield f"réglage « {cle} »"
    if config.get("name") != nom:
        yield "« name » doit être le nom du dossier"
    for reseau in (config.get("networks") or {}).values():
        if reseau.get("name") != "apps" or not reseau.get("external"):
            yield "un autre réseau que « apps »"
    for volume in (config.get("volumes") or {}).values():
        if set(volume or {}) - {"name"} or not (volume or {}).get("name", "").startswith(f"{nom}_"):
            yield "un volume avec des réglages particuliers"

    interdits = ports_reserves() - PORTS_DEJA_A.get(nom, set())
    for service, s in config["services"].items():
        for cle in s.keys() - SERVICE:
            if s[cle] is not None:
                yield f"{service} : réglage « {cle} »"
        if "$" in json.dumps({c: v for c, v in s.items() if c not in VARIABLES_PERMISES}).replace("$$", ""):
            yield f"{service} : une variable hors de « labels » et « environment »"
        if set(s.get("networks") or {}) != {"apps"}:
            yield f"{service} : doit être sur le réseau « apps » seulement"
        for option in s.get("security_opt") or []:
            if option != "no-new-privileges:true":
                yield f"{service} : security_opt « {option} »"
        for port in s.get("ports") or []:
            if port.get("host_ip") != "127.0.0.1" or not str(port.get("published", "")).isdigit():
                yield f"{service} : un port doit commencer par 127.0.0.1 et avoir un numéro fixe"
            elif str(int(port["published"])) in interdits:
                yield f"{service} : le port {port['published']} est déjà celui d'une adresse Tailscale"
        for v in s.get("volumes") or []:
            source = v.get("source", "")
            dans_le_depot = Path(source).is_relative_to(dossier) and ".." not in Path(source).parts
            if v["type"] == "bind" and dans_le_depot and not v.get("read_only"):
                yield f"{service} : un dossier du dépôt se monte en lecture seule (:ro)"
            elif v["type"] == "bind" and not dans_le_depot and source != f"/srv/data/{nom}":
                yield f"{service} : le dossier « {source} » du serveur (permis : ./… ou /srv/data/{nom})"
            elif v["type"] not in ("bind", "volume", "tmpfs"):
                yield f"{service} : volume de type « {v['type']} »"
        construction = s.get("build") or {}
        for cle in construction.keys() - CONSTRUCTION:
            yield f"{service} : réglage de construction « {cle} »"
        if construction and not Path(construction.get("context", "/")).is_relative_to(dossier):
            yield f"{service} : construction depuis un autre dossier"
        # Sinon l'image construite pourrait prendre le nom de celle d'un autre service.
        if construction and not re.fullmatch(rf"local/{re.escape(nom)}(:[\w.-]+)?", s.get("image", f"local/{nom}")):
            yield f"{service} : une image construite ici doit s'appeler local/{nom}"
        conteneur = s.get("container_name", nom)
        if not conteneur.startswith(nom) or conteneur in conteneurs_des_autres(nom):
            yield f"{service} : container_name doit commencer par « {nom} » et être libre"
        recette = Path(construction.get("dockerfile", "Dockerfile"))
        if recette.is_absolute() or ".." in recette.parts:
            yield f"{service} : Dockerfile hors du dossier de l'appli"
        for label, valeur in (s.get("labels") or {}).items():
            if label.endswith("href") and not str(valeur).startswith("https://"):
                yield f"{service} : {label} doit commencer par https://"


def main():
    # --no-renames : un fichier déplacé hors d'une zone reste visible sous son ancien nom.
    # -z : sinon un nom avec un guillemet ou un retour à la ligne serait écrit autrement.
    fichiers = [f for f in git("diff", "--no-renames", "--name-only", "-z", "HEAD^1", "HEAD").split("\0") if f]
    raisons = [f"zone réservée : {f}" for f in fichiers if not LIBRE.fullmatch(f) or RESERVE.fullmatch(f)]
    raisons += [f"« $ » dans un nom de fichier : {f}" for f in fichiers if "$" in f]
    for nom in sorted({f.split("/")[1] for f in fichiers if re.match(r"apps/[^/]+/", f)}):
        raisons += [f"apps/{nom} : {r}" for r in controler_appli(nom)]

    if not raisons:
        print("Hermes peut fusionner cette PR, après le oui d'ethan.")
        return 0
    print("::error::Cette PR attend ethan : lui seul peut la fusionner. Les raisons sont dans le journal.")
    print("\n".join(f"- {r!r}" for r in raisons))   # !r : un nom piégé ne peut pas écrire une fausse ligne
    return 1


if __name__ == "__main__":
    sys.exit(main())
