"""Bouton de synchronisation : un tout petit serveur web.

Quand : tourne en permanence dans le conteneur "bouton-synchroniser".
Rôle : servir la page, dire où en est la synchronisation, et « sonner » quand on clique.
Il ne lance rien lui-même : il écrit un fichier, surveillé par infra-sync.path (systemd).
"""
import json
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

SITE = Path("/app/site")
SUIVI = Path("/suivi")              # écrit par infra-sync.sh, lu ici
SONNETTE = Path("/sonnette/clic")   # écrit ici, surveillé par systemd
PAGES = {"/": ("index.html", "text/html"), "/page.js": ("page.js", "text/javascript"),
         "/style.css": ("style.css", "text/css")}


def lire(nom):
    """Contenu d'un fichier de suivi, ou un texte vide s'il n'existe pas encore."""
    try:
        return (SUIVI / nom).read_text().strip()
    except OSError:
        return ""


def etat():
    """Version installée, puis état ("en-cours", "reussi", "echec") et sa date."""
    mot, _, date = lire("etat").partition(" ")
    return {"version": lire("applique"), "etat": mot, "date": int(date) if date.isdigit() else 0}


class Bouton(BaseHTTPRequestHandler):
    timeout = 10    # une connexion muette est coupée après 10 secondes

    def repondre(self, code, contenu, genre="application/json"):
        self.send_response(code)
        self.send_header("Content-Type", f"{genre}; charset=utf-8")
        self.send_header("Content-Length", str(len(contenu)))
        self.send_header("Cache-Control", "no-store")
        # La page ne parle qu'à ce serveur et à GitHub, et seul le tableau de bord peut l'afficher
        self.send_header("Content-Security-Policy",
                         "default-src 'none'; script-src 'self'; style-src 'self'; "
                         "connect-src 'self' https://api.github.com; frame-ancestors 'self'; "
                         "base-uri 'none'; form-action 'none'")
        self.end_headers()
        self.wfile.write(contenu)

    def do_GET(self):
        if self.path == "/etat":
            self.repondre(200, json.dumps(etat()).encode())
        elif self.path in PAGES:
            fichier, genre = PAGES[self.path]
            self.repondre(200, (SITE / fichier).read_bytes(), genre)
        else:
            self.repondre(404, b"{}")

    def do_POST(self):
        # Le navigateur indique d'où vient le clic. Un autre site ne peut donc pas
        # appuyer sur le bouton à ta place (attaque CSRF).
        if self.path != "/lancer" or self.headers.get("Sec-Fetch-Site") != "same-origin":
            self.repondre(403, b"{}")
            return
        SONNETTE.write_text(f"{int(time.time())}\n")
        print("Synchronisation demandée")
        self.repondre(202, b"{}")


if __name__ == "__main__":
    ThreadingHTTPServer(("0.0.0.0", 8080), Bouton).serve_forever()
