#!/usr/bin/env python3
"""Comme « outils.py servir », mais avec le vrai catalogue de l'application.

  python scripts/essai_complet.py [port] [clair] [anglais]

Lit ../vote-compagnon sans rien y modifier. « clair » : essai avec un thème clair. « anglais » : comme si le catalogue était en anglais.
"""
import functools, http.server, json, re, sys
from urllib.parse import urlsplit

sys.dont_write_bytecode = True   # pas de dossier __pycache__ dans le projet
import outils

APPLI = outils.RACINE.parent / "vote-compagnon" / "app" / "src" / "main"
COMMUN = APPLI / "assets" / "common"
CONVERSION = APPLI / "java" / "fr" / "lacitadelle" / "votecompagnon" / "tools" / "ToolCatalogue.kt"
ID = re.compile(r"minecraft:([a-z0-9_]+)(?:\[(?:minecraft:)?([a-z0-9_]+)(?:=\d+)?]|#([a-z0-9_]+))?")
CUISSONS = {"smelting": "four", "blasting": "haut_fourneau", "smoking": "fumoir", "campfire_cooking": "feu_de_camp"}
CLAIR = (":root{color-scheme:light;--fond:#f3ead6;--carte:#fffaf0;--relief:#e6d9bd;--ligne:#cdbd98;--case:#ddd0b2;"
         "--texte:#2b2215;--discret:#665a45;--accent:#7a5518;--sur-accent:#fff8e8;--valide:#2f7a2f}")


def lire(fichier):
    f = COMMUN / fichier
    return json.loads(f.read_text("utf-8")) if f.is_file() else None


def public(i):
    """minecraft:potion[minecraft:swiftness] devient potion.swiftness, comme dans l'application."""
    m = ID.fullmatch(i)
    return m and ".".join(x for x in (m[1], m[2] or m[3]) if x)


@functools.lru_cache(None)
def groupe(nom):
    j = lire(f"vanilla/tags/item/{nom.split(':')[-1]}.json")
    return tuple(resoudre(j["values"])) if j else ()


def resoudre(v):
    if isinstance(v, str):
        return list(groupe(v[1:])) if v.startswith("#") else [v]
    if isinstance(v, list):
        return [y for x in v for y in resoudre(x)]
    return (list(groupe(v["tag"])) if "tag" in v else resoudre(v.get("item") or v.get("id") or v.get("items"))) if isinstance(v, dict) else []


def recette(j):
    ingredient = lambda v: list(dict.fromkeys(filter(None, map(public, resoudre(v)))))
    sorte, grille = j["type"].split(":")[-1], [None] * 9
    if sorte == "brewing":
        grille[:4] = [ingredient(j["ingredient"])] * 3 + [ingredient(j["reagent"])]
        return {"type": "alambic", "libre": False, "quantite": 3, "grille": grille}
    if sorte in CUISSONS:
        grille[0] = ingredient(j["ingredient"])
        return {"type": CUISSONS[sorte], "libre": False, "quantite": j["result"].get("count", 1), "grille": grille}
    if sorte == "crafting_shaped":
        for y, ligne in enumerate(j["pattern"]):
            for x, c in enumerate(ligne):
                if c != " ":
                    grille[y * 3 + x] = ingredient(j["key"][c])
        return {"type": "table", "libre": False, "quantite": j["result"].get("count", 1), "grille": grille}
    if sorte == "crafting_shapeless":
        for i, v in enumerate(j["ingredients"]):
            grille[i] = ingredient(v)
        return {"type": "table", "libre": True, "quantite": j["result"].get("count", 1), "grille": grille}
    if sorte == "stonecutting":
        grille[0] = ingredient(j["ingredient"])
        return {"type": "tailleur_de_pierre", "libre": False, "quantite": j["result"].get("count", 1), "grille": grille}
    return None


def catalogue():
    noms = dict(re.findall(r'"(minecraft:\w+)" to "([^"]+)"', CONVERSION.read_text("utf-8")))
    source = {public(k): v for k, v in lire("index/items.min.json").items() if public(k)}
    items = [{"id": i, "nom": v.get("fr") or v.get("en") or i, "nom_en": v.get("en") or v.get("fr") or i, "categorie": noms.get((v.get("categories") or [None])[0], "Divers"),
              "pile": v.get("stackSize", 64), "durabilite": v.get("maxDurability"), "image": f"/catalogue/images/{i}.png"} for i, v in source.items()]
    recettes = {}
    for k, fichiers in lire("index/recipes_index.min.json").items():
        liste = [r for r in (recette(j) for j in (lire(f["file"]) for f in fichiers) if j) if r]
        if liste and public(k):
            recettes[public(k)] = liste
    return items, recettes, {i: v.get("icon") for i, v in source.items()}


def main():
    arguments = sys.argv[1:]
    clair = "clair" in arguments
    anglais = "anglais" in arguments
    port = int(next((a for a in arguments if a.isdigit()), 8000))
    if not COMMUN.is_dir():
        sys.exit(f"Application introuvable : {COMMUN}")
    print("Lecture du catalogue…", flush=True)
    items, recettes, icones = catalogue()
    fixes = {"/catalogue/items.json": items, "/catalogue/recettes.json": recettes}
    if anglais:
        fixes["/catalogue/infos.json"] = {"api": 1, "minecraft": "26.3", "langue": "en", "ouvrir": True, "choixLangue": True, "photo": True}
    fixes = {k: json.dumps(v, ensure_ascii=False).encode() for k, v in fixes.items()}

    class Serveur(outils.Serveur):
        def do_GET(self):
            chemin = urlsplit(self.path).path
            if chemin in fixes:
                return self.envoyer(fixes[chemin], "application/json")
            image = re.fullmatch(r"/catalogue/images/([a-z0-9_.]+)\.png", chemin)
            if image:
                f = COMMUN / "textures" / "minecraft" / f"Invicon_{icones.get(image[1]) or icones.get(image[1].split('.')[0])}.webp"
                return self.envoyer(f.read_bytes(), "image/webp") if f.is_file() else self.send_error(404)
            if clair and chemin == "/theme.css":
                return self.envoyer(((outils.DEV / "theme.css").read_text("utf-8") + CLAIR).encode(), "text/css")
            return super().do_GET()

    print(f"http://127.0.0.1:{port}/   (Ctrl+C pour arrêter)", flush=True)
    http.server.ThreadingHTTPServer(("127.0.0.1", port), Serveur).serve_forever()


if __name__ == "__main__":
    main()
