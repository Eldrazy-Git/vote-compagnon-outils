#!/usr/bin/env python3
"""Vérifie, publie et teste les outils. Python 3.9 ou plus, sans dépendance.

  python scripts/outils.py verifier            contrôle tous les outils
  python scripts/outils.py publier [dossier]   crée index.json et un ZIP par outil (défaut : public)
  python scripts/outils.py servir [port]       ouvre les outils dans le navigateur, avec un faux catalogue
"""
import base64, hashlib, http.server, json, re, struct, sys, zipfile
from pathlib import Path
from urllib.parse import urlsplit

RACINE = Path(__file__).resolve().parent.parent
OUTILS, DEV = RACINE / "outils", RACINE / "dev"
API = 1                                   # version du catalogue servie par l'application
TAILLE_MAX, FICHIERS_MAX = 5 * 1024 * 1024, 200
TYPES = {".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".mjs": "text/javascript", ".json": "application/json",
         ".png": "image/png", ".webp": "image/webp", ".jpg": "image/jpeg", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".txt": "text/plain", ".md": "text/plain"}
CHAMPS = {"$schema": str, "id": str, "nom": str, "version": str, "auteur": str, "description": str, "icone": str, "api": int, "publie": bool, "retire": bool, "remplace": int, "internet": list}
REQUIS = ("id", "nom", "version", "auteur", "description", "api", "publie")
DOMAINE = re.compile(r"([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}")
# Code chargé depuis Internet ou fabriqué à la volée : refusé. Tout le code doit être dans le dossier relu.
INTERDITS = [
    (re.compile(r"<script[^>]+src\s*=\s*[\"']?\s*(https?:)?//", re.I), "script chargé depuis Internet"),
    (re.compile(r"<link[^>]+href\s*=\s*[\"']?\s*(https?:)?//", re.I), "feuille de style chargée depuis Internet"),
    (re.compile(r"\b(import\s*\(?|from)\s*[\"'](https?:)?//", re.I), "module chargé depuis Internet"),
    (re.compile(r"@import\s+(url\()?\s*[\"']?(https?:)?//", re.I), "style chargé depuis Internet"),
    (re.compile(r"\beval\s*\(|\bnew\s+Function\s*\("), "eval ou new Function"),
    (re.compile(r"serviceWorker\s*\.\s*register"), "service worker"),
    (re.compile(r"<(iframe|frame|object|embed)\b|createElement(NS)?\([^)]*[\"'`](iframe|frame|object|embed|link)[\"'`]", re.I), "iframe, object, embed ou link créé par le code"),
    (re.compile(r"RTCPeerConnection|WebTransport\b"), "WebRTC ou WebTransport"),
    (re.compile(r"\b(preconnect|dns-prefetch)\b", re.I), "préconnexion à une adresse"),
    (re.compile(r"javascript:|<[a-z][^>]*\son[a-z]+\s*=\s*[\"']", re.I), "javascript: ou onclick=\"…\" (utilisez addEventListener)"),
    (re.compile(r"document\s*\.\s*write"), "document.write"),
    (re.compile(r"type\s*=\s*[\"']?password", re.I), "champ de mot de passe"),
]
APPELS = re.compile(r"\b(?:https?|wss?)://([A-Za-z0-9.-]+)")


def dossiers():
    return sorted(d for d in OUTILS.iterdir() if d.is_dir()) if OUTILS.is_dir() else []


def fichiers(d):
    return sorted((f for f in d.rglob("*") if f.is_file() or f.is_symlink()), key=lambda f: f.relative_to(d).as_posix())


def taille_png(f):
    b = f.read_bytes()[:24]
    return struct.unpack(">II", b[16:24]) if b[:8] == b"\x89PNG\r\n\x1a\n" else None


def verifier(d):
    """Renvoie (fiche, erreurs)."""
    err = []
    try:
        fiche = json.loads((d / "tool.json").read_text("utf-8"))
        if not isinstance(fiche, dict):
            raise ValueError("doit être un objet")
    except FileNotFoundError:
        return None, ["tool.json est absent"]
    except ValueError as e:
        return None, [f"tool.json est illisible : {e}"]
    for c in REQUIS:
        if c not in fiche:
            err.append(f"tool.json : « {c} » manque")
    for c, v in fiche.items():
        if c not in CHAMPS:
            err.append(f"tool.json : « {c} » est inconnu")
        elif type(v) is not CHAMPS[c]:
            err.append(f"tool.json : « {c} » a le mauvais type")
    if err:
        return None, err
    if fiche["id"] != d.name or not re.fullmatch(r"[a-z0-9]+(-[a-z0-9]+)*", fiche["id"]) or len(fiche["id"]) > 40:
        err.append("« id » doit être le nom du dossier, en minuscules, chiffres et tirets")
    if not re.fullmatch(r"\d+\.\d+\.\d+", fiche["version"]):
        err.append("« version » doit ressembler à 1.0.0")
    for c, lo, hi in (("nom", 2, 28), ("auteur", 1, 40), ("description", 10, 140)):
        if not lo <= len(fiche[c].strip()) <= hi:
            err.append(f"« {c} » doit faire entre {lo} et {hi} caractères")
    if not 1 <= fiche["api"] <= API:
        err.append(f"« api » doit être compris entre 1 et {API}")
    if fiche.get("remplace", 1) < 1:
        err.append("« remplace » doit être un numéro de version de l'application (version code)")
    net = fiche.get("internet", [])
    permis = set()
    if len(net) > 3:
        err.append("« internet » : trois domaines au maximum")
    for n in net:
        if not isinstance(n, dict) or set(n) != {"domaine", "raison"} or not all(isinstance(v, str) for v in n.values()):
            err.append("« internet » : chaque entrée contient « domaine » et « raison »")
        elif not DOMAINE.fullmatch(n["domaine"]):
            err.append(f"« internet » : domaine refusé, « {n['domaine']} » (ni https://, ni *, ni adresse IP)")
        elif not 5 <= len(n["raison"].strip()) <= 60:
            err.append("« internet » : la raison doit faire entre 5 et 60 caractères")
        else:
            permis.add(n["domaine"])
    icone = d / fiche.get("icone", "icone.png")
    if not re.fullmatch(r"[A-Za-z0-9_-]+\.(png|webp)", icone.name) or not icone.is_file():
        err.append(f"icône absente : {icone.name}")
    elif icone.suffix == ".png" and taille_png(icone) != (192, 192):
        err.append("l'icône PNG doit faire 192 × 192 pixels")
    if not (d / "index.html").is_file():
        err.append("index.html est absent")
    liste, total = fichiers(d), 0
    if len(liste) > FICHIERS_MAX:
        err.append(f"plus de {FICHIERS_MAX} fichiers")
    for f in liste:
        nom = f.relative_to(d).as_posix()
        if f.is_symlink():
            err.append(f"{nom} : les liens symboliques sont refusés")
            continue
        if not re.fullmatch(r"[A-Za-z0-9_][A-Za-z0-9_./-]*", nom) or ".." in nom:
            err.append(f"{nom} : nom de fichier refusé")
        if f.suffix.lower() not in TYPES:
            err.append(f"{nom} : type de fichier refusé")
            continue
        total += f.stat().st_size
        if f.suffix.lower() in (".html", ".css", ".js", ".mjs", ".svg"):
            try:
                texte = f.read_text("utf-8")
            except UnicodeDecodeError:
                err.append(f"{nom} : doit être en UTF-8")
                continue
            if f.suffix.lower() == ".svg" and re.search(r"<script", texte, re.I):
                err.append(f"{nom} : script dans un SVG, refusé")
            for motif, quoi in INTERDITS:
                if motif.search(texte):
                    err.append(f"{nom} : {quoi}, refusé")
            if f.suffix.lower() in (".js", ".mjs"):
                for hote in sorted(set(APPELS.findall(texte)) - permis - {"www.w3.org"}):
                    err.append(f"{nom} : « {hote} » n'est pas déclaré dans « internet »")
    if total > TAILLE_MAX:
        err.append(f"{total / 1048576:.1f} Mo : la limite est de {TAILLE_MAX // 1048576} Mo")
    return fiche, err


def tout_verifier():
    fiches, ko = [], 0
    for d in dossiers():
        fiche, err = verifier(d)
        print(("KO  " if err else "ok  ") + d.name)
        for e in err:
            print("      - " + e)
        ko += bool(err)
        if not err:
            fiches.append((d, fiche))
    if ko:
        sys.exit(f"\n{ko} outil(s) à corriger")
    return fiches


def lit_catalogue(d):
    """L'outil demande items, recettes ou images : l'application télécharge alors le catalogue avec lui."""
    motif = re.compile(r"/catalogue/(?!infos\.json|ouvrir)")
    return any(motif.search(f.read_text("utf-8")) for f in fichiers(d) if f.suffix.lower() in (".html", ".css", ".js", ".mjs"))


def publier(sortie):
    sortie.mkdir(parents=True, exist_ok=True)
    index = []
    for d, f in tout_verifier():
        if not f["publie"] and not f.get("retire"):
            continue
        base = {"id": f["id"], "nom": f["nom"], "version": f["version"], "auteur": f["auteur"], "description": f["description"], "api": f["api"], "internet": f.get("internet", []), "retire": f.get("retire", False)}
        if "remplace" in f:
            base["remplace"] = f["remplace"]
        if not base["retire"]:
            zip_, icone = f"{f['id']}-{f['version']}.zip", f"{f['id']}-{f['version']}{Path(f.get('icone', 'icone.png')).suffix}"
            with zipfile.ZipFile(sortie / zip_, "w", zipfile.ZIP_DEFLATED, compresslevel=9) as z:
                for x in fichiers(d):   # date fixe : le même contenu donne toujours la même empreinte
                    i = zipfile.ZipInfo(x.relative_to(d).as_posix(), (2020, 1, 1, 0, 0, 0))
                    i.compress_type, i.external_attr = zipfile.ZIP_DEFLATED, 0o644 << 16
                    z.writestr(i, x.read_bytes())
            octets = (sortie / zip_).read_bytes()
            (sortie / icone).write_bytes((d / f.get("icone", "icone.png")).read_bytes())
            base.update(zip=zip_, taille=len(octets), sha256=hashlib.sha256(octets).hexdigest(), icone=icone, catalogue=lit_catalogue(d))
        index.append(base)
    (sortie / "index.json").write_text(json.dumps({"format": 1, "outils": index}, ensure_ascii=False, indent=2) + "\n", "utf-8")
    print(f"\n{len(index)} outil(s) dans {sortie / 'index.json'}")


def politique(fiche, page=""):
    """La même règle que dans l'application."""
    hotes = "".join(" https://" + n["domaine"] for n in fiche.get("internet", []))
    scripts = "".join(" 'sha256-" + base64.b64encode(hashlib.sha256(s.encode()).digest()).decode() + "'"
                      for s in re.findall(r"<script(?:\s[^>]*)?>(.*?)</script", page.replace("\r\n", "\n"), re.I | re.S) if s.strip())
    return (f"default-src 'none'; script-src 'self'{scripts}; style-src 'self' 'unsafe-inline'; font-src 'self'; media-src 'self'; "
            f"img-src 'self' data: blob:{hotes}; connect-src 'self'{hotes}; frame-src 'none'; worker-src 'none'; object-src 'none'; form-action 'none'; base-uri 'none'")


class Serveur(http.server.BaseHTTPRequestHandler):
    def envoyer(self, corps, type_, entetes=()):
        self.send_response(200)
        self.send_header("Content-Type", type_ + ("; charset=utf-8" if type_.startswith("text") or "json" in type_ else ""))
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Cache-Control", "no-store")
        for k, v in entetes:
            self.send_header(k, v)
        self.end_headers()
        self.wfile.write(corps)

    def do_GET(self):
        chemin, parties = urlsplit(self.path).path, [p for p in urlsplit(self.path).path.split("/") if p]
        if not parties:
            liens = "".join(f'<li><a href="/{d.name}/">{d.name}</a></li>' for d in dossiers())
            return self.envoyer(f"<!doctype html><meta name=viewport content='width=device-width'><h1>Outils</h1><ul>{liens}</ul>".encode(), "text/html")
        if parties[:2] == ["catalogue", "ouvrir"]:
            return self.envoyer("<!doctype html><meta charset=utf-8><meta name=viewport content='width=device-width'><p>Dans l'application, la fiche de l'objet s'ouvre ici dans le catalogue. <a href='javascript:history.back()'>Retour à l'outil</a>".encode(), "text/html")
        if parties[0] in ("catalogue", "theme.css"):
            base, reste = DEV, ("theme.css" if parties[0] == "theme.css" else "/".join(parties[1:]))
        else:
            base, reste = OUTILS / parties[0], "/".join(parties[1:]) or "index.html"
            if base not in dossiers():
                return self.send_error(404)
            if len(parties) == 1 and not chemin.endswith("/"):
                self.send_response(301); self.send_header("Location", chemin + "/"); self.end_headers(); return None
        f = (base / reste).resolve()
        if not f.is_file() or base.resolve() not in f.parents or f.suffix not in TYPES:
            return self.send_error(404)
        entetes = []
        if f.suffix == ".html":
            fiche, _ = verifier(base)
            entetes = [("Content-Security-Policy", politique(fiche or {}, f.read_text("utf-8")))]
        return self.envoyer(f.read_bytes(), TYPES[f.suffix], entetes)

    def log_message(self, *a):
        pass


def main():
    cmd, arg = (sys.argv[1:] + ["", ""])[:2]
    if cmd == "verifier":
        tout_verifier()
    elif cmd == "publier":
        publier(Path(arg) if arg else RACINE / "public")
    elif cmd == "servir":
        port = int(arg or 8000)
        print(f"http://localhost:{port}/   (Ctrl+C pour arrêter)")
        http.server.ThreadingHTTPServer(("127.0.0.1", port), Serveur).serve_forever()
    else:
        sys.exit(__doc__)


if __name__ == "__main__":
    main()
