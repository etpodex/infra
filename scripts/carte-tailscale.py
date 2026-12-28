#!/usr/bin/env python3
"""Écrit la liste des appareils Tailscale pour la carte « Réseau Tailscale » de Homepage.

Lancé chaque minute par carte-tailscale.timer (ansible/serveur/carte-tailscale.yml), sans droit :
« tailscale status » lit seulement ce que le serveur sait déjà, sans clé API.
Écrit /var/lib/carte-tailscale/appareils.json, que Homepage lit (homepage/services.yaml).
Seulement le nom, en ligne ou non, et la fin de l'accès : ni adresse, ni clé.
"""
import json
import os
import re
import subprocess
import sys
from datetime import datetime, timezone

DOSSIER = sys.argv[1] if len(sys.argv) > 1 else "/var/lib/carte-tailscale"
MOIS = ["janv.", "févr.", "mars", "avril", "mai", "juin",
        "juil.", "août", "sept.", "oct.", "nov.", "déc."]


def date(texte):
    """« 2027-06-21T22:45:31Z » -> datetime, ou None si Tailscale ne donne pas de date."""
    if not texte or texte.startswith("0001-"):
        return None
    # Sans les fractions de seconde : Python 3.10 n'en accepte que certaines longueurs
    return datetime.fromisoformat(re.sub(r"\.\d+", "", texte).replace("Z", "+00:00"))


def jour(d):
    d = d.astimezone()                           # heure du serveur (Europe/Paris)
    return f"{d.day} {MOIS[d.month - 1]} {d.year}"


def appareil(a, maintenant):
    # Le nom, puis l'état en mots : jamais la couleur seule
    if a.get("Online"):
        etat = "en ligne"
    elif date(a.get("LastSeen")):
        vu = date(a["LastSeen"]).astimezone()
        aujourdhui = vu.date() == maintenant.astimezone().date()
        etat = f"vu à {vu:%H:%M}" if aujourdhui else f"vu le {jour(vu)}"
    else:
        etat = "hors ligne"
    fin = date(a.get("KeyExpiry"))
    if a.get("Expired") or (fin and fin <= maintenant):
        acces = "⚠ accès expiré"
    elif fin is None:
        acces = "accès sans fin"                 # expiration désactivée dans la console
    else:
        reste = (fin - maintenant).days
        if reste < 1:
            acces = "⚠ expire aujourd'hui"
        else:
            acces = f"⚠ expire dans {reste} j" if reste < 30 else f"expire le {jour(fin)}"
    # Un iPhone se nomme souvent « localhost » : on prend alors son nom dans le réseau
    nom = a.get("HostName") or ""
    if nom in ("", "localhost"):
        nom = (a.get("DNSName") or "?").split(".")[0]
    return {"nom": f"{nom} · {etat}", "acces": acces}


def main():
    sortie = subprocess.run(["tailscale", "status", "--json"], capture_output=True,
                            text=True, timeout=30, check=True).stdout
    etat = json.loads(sortie)
    maintenant = datetime.now(timezone.utc)
    # Tailscale arrêté ou déconnecté : « Self » ou « Peer » peuvent valoir null
    pairs = sorted((etat.get("Peer") or {}).values(), key=lambda a: (a.get("HostName") or "").lower())
    moi = [etat["Self"]] if etat.get("Self") else []
    appareils = [appareil(a, maintenant) for a in [*moi, *pairs]]   # le serveur d'abord
    # Si Tailscale ne répond plus, le fichier n'est plus réécrit : cette heure le montre
    appareils.append({"nom": "Mis à jour", "acces": maintenant.astimezone().strftime("%H:%M")})
    # Écrire à côté puis renommer : Homepage ne lit jamais un fichier à moitié écrit
    temporaire = os.path.join(DOSSIER, ".appareils.json")
    with open(temporaire, "w", encoding="utf-8") as f:
        json.dump({"appareils": appareils}, f, ensure_ascii=False)
    os.chmod(temporaire, 0o644)
    os.replace(temporaire, os.path.join(DOSSIER, "appareils.json"))


if __name__ == "__main__":
    main()
