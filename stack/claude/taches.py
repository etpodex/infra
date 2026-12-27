"""Claude sur le serveur : la file des tâches que tu lui confies.

Quand : tourne en permanence (service systemd « claude-taches »), sous le compte Linux « claude ».
Rôle : garder les lignes confiées à Claude, et lancer celles que tu as cochées, une à la fois.
Il parle à l'appli Tâches avec les mêmes mots que le tableau d'Hermes : « triage » (dans la
liste, rien ne démarre), « ready » (cochée), « running », « blocked » (question), « done ».

Les lignes ne passent pas par Hermes : il lit le web, et un texte piégé pourrait sinon lui
faire lancer Claude, qui est administrateur (docs/adr/0006).
"""
import json
import os
import re
import secrets
import signal
import subprocess
import threading
import time
import uuid
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

MAISON = Path.home()
FICHIER = MAISON / "taches.json"
ONGLETS = MAISON / "onglets.json"   # le nom affiché de chaque onglet de l'appli
TRAVAIL = MAISON / "travail"
CONNEXION = MAISON / ".claude/.credentials.json"   # écrit par « claude auth login »
SAUVEGARDE = ["sudo", "-n", "/usr/bin/systemctl", "start", "sauvegarde.service"]
DELAI_POUR_ANNULER = 10          # secondes entre la case cochée et le départ
DUREE_MAX = 2 * 3600
PAUSE_SI_LIMITE = 15 * 60        # abonnement épuisé : nouvel essai après 15 minutes
TERMINEES_GARDEES = 50

# La forme de réponse exigée de Claude
REPONSE = json.dumps({
    "type": "object",
    "properties": {
        "etat": {"enum": ["fini", "question"]},
        "message": {"type": "string"},
        "idees": {"type": "array", "maxItems": 5, "items": {"type": "string", "maxLength": 120}},
    },
    "required": ["etat", "message", "idees"],
})

verrou = threading.RLock()
reveil = threading.Event()
processus = None                 # le « claude » en cours
taches = {}
onglets = {}


class Refus(Exception):
    """Demande impossible : le message est affiché dans l'appli."""


def charger():
    if FICHIER.exists():
        taches.update(json.loads(FICHIER.read_text()))
    if ONGLETS.exists():
        onglets.update(json.loads(ONGLETS.read_text()))
    for t in taches.values():
        if t["status"] == "running":
            t.update(status="blocked", latest_summary="Interrompue par un redémarrage. "
                     "Relance-la pour que Claude reprenne où il en était.")
    enregistrer()


def enregistrer():
    finies = sorted((t for t in taches.values() if t["status"] in ("done", "archived")),
                    key=lambda t: t["updated_at"], reverse=True)
    for t in finies[TERMINEES_GARDEES:]:
        del taches[t["id"]]
    ecrire(FICHIER, taches)


def ecrire(fichier, contenu):
    brouillon = fichier.with_suffix(".tmp")   # une coupure de courant ne laisse pas un fichier à moitié écrit
    brouillon.write_text(json.dumps(contenu, ensure_ascii=False, indent=1))
    brouillon.replace(fichier)


def changer(t, **valeurs):
    t.update(valeurs, updated_at=int(time.time()))
    enregistrer()


def texte(corps, nom, maximum):
    valeur = corps.get(nom, "")
    if not isinstance(valeur, str) or len(valeur) > maximum:
        raise Refus(f"« {nom} » doit être un texte de {maximum} caractères au plus")
    return valeur.strip()


# ---------- Ce que l'appli peut demander ----------
def ajouter(corps, auteur="toi"):
    titre = texte(corps, "title", 120)
    if not titre:
        raise Refus("il manque un titre")
    maintenant = int(time.time())
    t = {"id": "c_" + secrets.token_hex(4), "title": titre, "body": texte(corps, "body", 20000),
         "tenant": texte(corps, "tenant", 200), "status": "triage", "auteur": auteur, "comments": [], "lus": 0, "session": None,
         "latest_summary": "", "started_at": None, "created_at": maintenant}
    taches[t["id"]] = t
    changer(t)
    return t


def commenter(t, message, auteur="toi"):
    if message:
        t["comments"].append({"author": auteur, "body": message, "created_at": int(time.time())})
        changer(t)


def nommer_onglet(corps):
    """Crée ou renomme un onglet. Sans nom : l'oublie."""
    cle, nom = texte(corps, "cle", 200), texte(corps, "nom", 40)
    if nom:
        if cle not in onglets and len(onglets) >= 50:
            raise Refus("50 onglets au plus")
        onglets[cle] = nom
    else:
        onglets.pop(cle, None)
    ecrire(ONGLETS, onglets)


# Depuis chaque état, ceux que tu peux demander
PASSAGES = {"triage": {"ready", "archived"}, "ready": {"triage", "archived"},
            "running": {"blocked", "triage"}, "blocked": {"ready", "archived"},
            "done": {"ready", "archived"}, "archived": {"triage"}}


def modifier(t, corps):
    if "title" in corps or "body" in corps or "tenant" in corps:
        if t["status"] != "triage":
            raise Refus("cette tâche est déjà partie")
        titre = texte(corps, "title", 120) if "title" in corps else t["title"]
        if not titre:
            raise Refus("il manque un titre")
        changer(t, title=titre, body=texte(corps, "body", 20000) if "body" in corps else t["body"],
                tenant=texte(corps, "tenant", 200) if "tenant" in corps else t.get("tenant", ""))
    voulu = corps.get("status")
    if voulu and voulu != t["status"]:
        if voulu not in PASSAGES[t["status"]]:
            raise Refus("la tâche a changé d'état entre-temps")
        if t["status"] == "running":
            arreter()
        if voulu == "triage":                      # de retour dans la liste : on repart de zéro
            t.update(session=None, lus=0)
        changer(t, status=voulu, pret_a=int(time.time()),
                latest_summary=texte(corps, "block_reason", 500))
        reveil.set()


def tuer(p, force):
    try:
        os.killpg(p.pid, force)
    except (ProcessLookupError, PermissionError):
        pass    # déjà fini, ou commande lancée en root : elle va au bout


def arreter():
    if processus and processus.poll() is None:
        tuer(processus, signal.SIGTERM)
        threading.Timer(15, tuer, (processus, signal.SIGKILL)).start()


# ---------- L'exécution ----------
def consigne(t):
    """Première fois : la demande entière. Ensuite : seulement tes nouveaux messages."""
    nouveaux = [c["body"] for c in t["comments"][t["lus"]:] if c["author"] == "toi"]
    if t["session"]:
        return "\n\n".join(nouveaux) or "Reprends la tâche où tu en étais."
    return "\n\n".join([t["title"], t["body"], *nouveaux]).strip()


def lancer(t):
    """Lance Claude et attend sa réponse."""
    global processus
    commande = ["claude", "-p", "--output-format", "json", "--json-schema", REPONSE,
                "--permission-mode", "auto",       # un contrôle juge chaque action
                "--permission-prompts", "none"]    # personne devant l'écran : refuser, ne pas attendre
    with verrou:
        if t["status"] != "running":               # arrêtée pendant la sauvegarde
            return None
        demande = consigne(t)
        if t["session"]:
            commande += ["--resume", t["session"]]
        else:                                      # connu d'avance : une tâche arrêtée pourra reprendre
            t["session"] = str(uuid.uuid4())
            commande += ["--session-id", t["session"]]
        changer(t, lus=len(t["comments"]))
        processus = subprocess.Popen(commande, cwd=TRAVAIL, text=True, start_new_session=True,
                                     stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.PIPE)
    try:
        sortie, erreurs = processus.communicate(demande, timeout=DUREE_MAX)
    except subprocess.TimeoutExpired:
        arreter()
        processus.communicate()
        return {"is_error": True, "result": "Arrêtée après 2 heures. Découpe la tâche, ou relance-la."}
    try:
        return json.loads(sortie)
    except json.JSONDecodeError:
        return {"is_error": True, "result": (erreurs or sortie).strip()[-1000:] or "Claude s'est arrêté sans réponse."}


def realiser(t):
    """Une tâche, de la sauvegarde au résultat. Rend le nombre de secondes à attendre ensuite."""
    if not t["session"]:
        copie = subprocess.run(SAUVEGARDE, capture_output=True, text=True)
        if copie.returncode:
            with verrou:
                if t["status"] == "running":
                    changer(t, status="blocked", latest_summary="Rien n'a été fait : la sauvegarde a échoué. "
                            "Détails : sudo journalctl -u sauvegarde -n 30")
            return 0
    resultat = lancer(t)
    with verrou:
        if resultat is None or t["status"] != "running":   # tu l'as arrêtée
            return 0
        brut = str(resultat.get("result") or "")
        if resultat.get("is_error"):
            if resultat.get("api_error_status") == 429 or re.search(r"hit your .*limit|usage limit", brut, re.I):
                changer(t, status="ready", latest_summary="Limite de ton abonnement atteinte. "
                        "Claude réessaie tout seul toutes les 15 minutes.")
                return PAUSE_SI_LIMITE
            if "No conversation found" in brut:    # arrêtée avant d'avoir commencé : tout redire
                changer(t, status="ready", session=None, lus=0)
                return 0
            if "/login" in brut:
                brut = "Claude n'est plus connecté à ton abonnement. Sur le serveur : " \
                       "sudo ./scripts/claude-serveur.sh connecter, puis relance la tâche."
            changer(t, status="blocked", latest_summary=brut or "Claude s'est arrêté sur une erreur.")
            return 0
        reponse = resultat.get("structured_output") or {"etat": "question", "message": brut, "idees": []}
        message = reponse["message"].strip() or "Claude n'a rien écrit."
        refus = [str(r.get("tool_input", {}).get("command") or r.get("tool_name"))[:200]
                 for r in resultat.get("permission_denials") or []]
        if refus:
            message += "\n\nActions refusées par le contrôle automatique :\n" + "\n".join(f"- {r}" for r in refus[:5])
        non_lu = any(c["author"] == "toi" for c in t["comments"][t["lus"]:])
        commenter(t, message, "claude")
        if non_lu:      # tu as écrit pendant qu'il travaillait : il reprend avec ton message
            changer(t, status="ready", latest_summary=message)
        else:
            changer(t, status="done" if reponse["etat"] == "fini" else "blocked", latest_summary=message)
        for idee in reponse["idees"][:5]:
            if idee.strip():
                ajouter({"title": idee.strip()[:120], "tenant": t.get("tenant", "")}, auteur="claude")
    return 0


def travailler():
    try:
        boucle()
    except BaseException as e:     # disque plein, par exemple : systemd relance le programme
        print(f"La file s'est arrêtée : {e!r}", flush=True)
        os._exit(1)


def boucle():
    attente = 0
    while True:
        reveil.wait(timeout=attente or 5)
        reveil.clear()
        attente = 0
        if not CONNEXION.exists():
            continue
        with verrou:
            pretes = [t for t in taches.values() if t["status"] == "ready"
                      and time.time() - t["pret_a"] >= DELAI_POUR_ANNULER]
            if not pretes:
                continue
            t = min(pretes, key=lambda x: x["pret_a"])
            changer(t, status="running", started_at=int(time.time()), latest_summary="")
        try:
            attente = realiser(t)
        except Exception as e:                     # une erreur ici ne doit pas arrêter la file
            print(f"Erreur sur {t['id']} : {e!r}", flush=True)
            with verrou:
                changer(t, status="blocked", latest_summary=f"Claude n'a pas pu démarrer : {e}")


# ---------- Le serveur web ----------
class Appli(BaseHTTPRequestHandler):
    timeout = 10    # une connexion muette est coupée après 10 secondes

    def repondre(self, code, contenu):
        corps = json.dumps(contenu, ensure_ascii=False).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(corps)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(corps)

    def traiter(self, action, avec_corps=True):
        # Tailscale ajoute ce nom à chaque demande venue d'un de tes appareils, et efface celui
        # qu'un visiteur aurait écrit lui-même.
        if not self.headers.get("Tailscale-User-Login"):
            return self.repondre(403, {"detail": "accès par Tailscale seulement"})
        try:
            recu = [self.corps()] if avec_corps else []
            with verrou:
                contenu = action(*recu)
            self.repondre(200, contenu or {})
        except Refus as r:
            self.repondre(409, {"detail": str(r)})
        except KeyError:
            self.repondre(404, {"detail": "tâche introuvable"})

    def corps(self):
        # Un autre site ouvert dans ton navigateur ne peut pas envoyer ce type de contenu ici (CSRF).
        if self.headers.get_content_type() != "application/json" \
                or self.headers.get("Sec-Fetch-Site", "same-origin") != "same-origin":
            raise Refus("demande venue d'un autre site")
        taille = int(self.headers.get("Content-Length") or 0)
        if taille > 200_000:
            raise Refus("texte trop long")
        try:
            corps = json.loads(self.rfile.read(taille))
        except ValueError:
            corps = None
        if not isinstance(corps, dict):
            raise Refus("demande illisible")
        return corps

    def do_GET(self):
        morceaux = self.path.strip("/").split("/")
        if morceaux == ["tasks"]:
            self.traiter(lambda: {"connecte": CONNEXION.exists(), "onglets": dict(onglets), "tasks": [
                {k: v for k, v in t.items() if k != "comments"} for t in
                sorted(taches.values(), key=lambda t: t["created_at"]) if t["status"] != "archived"]}, avec_corps=False)
        elif morceaux[0] == "tasks" and len(morceaux) == 2:
            self.traiter(lambda: {"task": taches[morceaux[1]], "comments": taches[morceaux[1]]["comments"],
                                  "attachments": []}, avec_corps=False)
        else:
            self.repondre(404, {})

    def do_POST(self):
        morceaux = self.path.strip("/").split("/")
        if morceaux == ["tasks"]:
            self.traiter(lambda corps: {"task": ajouter(corps)})
        elif morceaux == ["onglets"]:
            self.traiter(nommer_onglet)
        elif morceaux[0] == "tasks" and len(morceaux) == 3 and morceaux[2] == "comments":
            self.traiter(lambda corps: commenter(taches[morceaux[1]], texte(corps, "body", 20000)))
        else:
            self.repondre(404, {})

    def do_PATCH(self):
        morceaux = self.path.strip("/").split("/")
        if morceaux[0] == "tasks" and len(morceaux) == 2:
            self.traiter(lambda corps: modifier(taches[morceaux[1]], corps))
        else:
            self.repondre(404, {})

    def log_message(self, *_):
        pass    # l'appli demande la liste toutes les 10 secondes : inutile de le noter


if __name__ == "__main__":
    charger()
    threading.Thread(target=travailler, daemon=True).start()
    ThreadingHTTPServer(("127.0.0.1", 8084), Appli).serve_forever()
