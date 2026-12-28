#!/usr/bin/env python3
"""Régénère donnees.js de l'outil « minerais » depuis les fichiers de Minecraft.

  python scripts/minerais.py <client.jar> <fr_fr.json>

Le jeu pose chaque filon à une hauteur tirée au hasard, puis lui donne une forme. Le script calcule le tirage exactement
et simule la forme (OreFeature et ScatteredOreFeature), en supposant de la pierre partout sauf la bedrock.
"""
import json, math, random, re, sys, zipfile
from pathlib import Path

SORTIE = Path(__file__).resolve().parent.parent / "outils" / "minerais" / "donnees.js"
FORMES = 1500                   # filons simulés pour chaque taille
# identifiant, nom, blocs (le premier sert d'image)
MINERAIS = [("charbon", "Charbon", "coal_ore"), ("cuivre", "Cuivre", "copper_ore"), ("fer", "Fer", "iron_ore"), ("or", "Or", "gold_ore"),
            ("lapis", "Lapis-lazuli", "lapis_ore"), ("redstone", "Redstone", "redstone_ore"), ("diamant", "Diamant", "diamond_ore"), ("emeraude", "Émeraude", "emerald_ore"),
            ("quartz", "Quartz du Nether", "nether_quartz_ore"), ("or_nether", "Or du Nether", "nether_gold_ore"), ("debris", "Débris antiques", "ancient_debris")]
MATERIAUX = [("wooden", "bois"), ("stone", "pierre"), ("copper", "cuivre"), ("iron", "fer"), ("gold", "or"), ("diamond", "diamant"), ("netherite", "netherite")]


def forme_filon(taille, alea):
    """Hauteurs, par rapport au point de départ, des blocs d'un filon (OreFeature.doPlace)."""
    angle, ecart = alea.random() * math.pi, taille / 8
    x0, x1, z0, z1 = math.sin(angle) * ecart, -math.sin(angle) * ecart, math.cos(angle) * ecart, -math.cos(angle) * ecart
    y0, y1 = alea.randrange(3) - 2, alea.randrange(3) - 2
    boules = []
    for i in range(taille):
        p = i / taille
        r = ((math.sin(math.pi * p) + 1) * alea.random() * taille / 16 + 1) / 2
        boules.append((x0 + (x1 - x0) * p, y0 + (y1 - y0) * p, z0 + (z1 - z0) * p, r))
    blocs, e = set(), math.floor
    for x, y, z, r in boules:
        for a in range(e(x - r), e(x + r) + 1):
            for b in range(e(y - r), e(y + r) + 1):
                for c in range(e(z - r), e(z + r) + 1):
                    if ((a + .5 - x) / r) ** 2 + ((b + .5 - y) / r) ** 2 + ((c + .5 - z) / r) ** 2 < 1:
                        blocs.add((a, b, c))
    return [b for _, b, _ in blocs]


def forme_eparse(taille, alea):
    """Même chose pour les débris antiques (ScatteredOreFeature)."""
    saut = lambda d: math.floor((alea.random() - alea.random()) * d + .5)
    return [b for _, b, _ in {(saut(min(i, 7)), saut(min(i, 7)), saut(min(i, 7))) for i in range(alea.randrange(taille + 1))}]


def main():
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    jar, fr = zipfile.ZipFile(sys.argv[1]), json.loads(Path(sys.argv[2]).read_text("utf-8"))
    version = json.loads(jar.read("version.json"))["id"]
    lire = lambda f: json.loads(jar.read(f"data/minecraft/{f}.json"))
    court = lambda s: s.replace("minecraft:", "")
    noms = jar.namelist()
    alea, profils = random.Random(26), {}

    def profil(genre, taille):
        """Nombre moyen de blocs d'un filon à chaque décalage de hauteur."""
        if (genre, taille) not in profils:
            p = {}
            for _ in range(FORMES * (10 if genre == "scattered_ore" else 1)):
                for y in (forme_eparse if genre == "scattered_ore" else forme_filon)(taille, alea):
                    p[y] = p.get(y, 0) + 1
            profils[genre, taille] = {y: n / FORMES / (10 if genre == "scattered_ore" else 1) for y, n in p.items()}
        return profils[genre, taille]

    def nombre(v):
        return v if isinstance(v, int) else (v["min_inclusive"] + v["max_inclusive"]) / 2 if court(v["type"]) == "uniform" else sys.exit(f"Nombre inconnu : {v}")

    def filons(nom, bas, haut):
        """Un type de filon : les blocs qu'il pose, sa hauteur minimale et maximale, et ses blocs par couche et par chunk."""
        place = lire("worldgen/placed_feature/" + nom)
        f = place["feature"] if isinstance(place["feature"], dict) else lire("worldgen/feature/" + court(place["feature"]))
        genre = court(f["type"])
        if genre not in ("ore", "scattered_ore"):
            return None
        par_chunk, hauteur = 1, None
        for e in place["placement"]:
            t = court(e["type"])
            if t == "count":
                par_chunk *= nombre(e["count"])
            elif t == "rarity_filter":
                par_chunk /= e["chance"]
            elif t == "height_range":
                hauteur = e["height"]
            elif t not in ("in_square", "biome"):
                sys.exit(f"{nom} : règle de placement inconnue ({t})")
        y = lambda a: a["absolute"] if "absolute" in a else bas + a["above_bottom"] if "above_bottom" in a else haut - a["below_top"]
        mini, maxi, tirage = y(hauteur["min_inclusive"]), y(hauteur["max_inclusive"]), {}
        etendue, plateau = maxi - mini, hauteur.get("plateau", 0)
        if court(hauteur["type"]) == "uniform" or plateau >= etendue:
            tirage = {h: 1 / (etendue + 1) for h in range(mini, maxi + 1)}
        elif court(hauteur["type"]) == "trapezoid":
            a = (etendue - plateau) // 2
            b = etendue - a
            for i in range(a + 1):
                for j in range(b + 1):
                    tirage[mini + i + j] = tirage.get(mini + i + j, 0) + 1 / (a + 1) / (b + 1)
        else:
            sys.exit(f"{nom} : tirage de hauteur inconnu")
        couches = {}
        for h, p in tirage.items():
            for d, n in profil(genre, f["size"]).items():
                if bas <= h + d <= haut:
                    couches[h + d] = couches.get(h + d, 0) + p * n * par_chunk
        poses = {court(c["state"] if isinstance(c["state"], str) else c["state"]["Name"]) for c in f["targets"]}
        return {"blocs": poses, "mini": max(mini, bas), "maxi": min(maxi, haut), "couches": couches}

    # Dimensions et biomes
    mondes = {"surface": "overworld", "nether": "nether"}
    bornes = {}
    for m, n in mondes.items():
        b = lire("worldgen/noise_settings/" + n)["noise"]
        bornes[m] = (b["min_y"], b["min_y"] + b["height"] - 1)
    biomes = {}
    for n in noms:
        m = re.fullmatch(r"data/minecraft/worldgen/biome/(\w+)\.json", n)
        if m:
            biomes[m[1]] = {court(f) for etape in json.loads(jar.read(n))["features"] for f in ([etape] if isinstance(etape, str) else etape)}
    tags = {t: lire(f"tags/block/{t}")["values"] for t in ["incorrect_for_wooden_tool"] + [f"incorrect_for_{m}_tool" for m, _ in MATERIAUX]}

    def interdits(t):
        r = set()
        for v in tags.get(t) or lire("tags/block/" + t)["values"]:
            r |= interdits(court(v)[1:]) if v.startswith("#") else {court(v)}
        return r
    refus = {m: interdits(f"incorrect_for_{m}_tool") for m, _ in MATERIAUX}

    # Seuls les filons cités par un biome existent ; chaque filon est calculé dans la dimension de ses blocs
    cites = {f for l in biomes.values() for f in l if re.search(r"^ore_", f)}
    nether = {"nether_quartz_ore", "nether_gold_ore", "ancient_debris"}
    fiches = {}
    for f in sorted(cites):
        essai = filons(f, *bornes["surface"])
        if essai:
            fiches[f] = filons(f, *bornes["nether"]) if essai["blocs"] & nether else essai

    def bedrock(monde, y):
        """Part de pierre restante près de la bedrock : 5 couches en bas, et en haut dans le Nether."""
        bas, haut = bornes[monde]
        reste = min(1, (y - bas) / 5)
        return min(reste, (haut - y) / 5, 1) if monde == "nether" else reste

    sortie = []
    for ident, nom, bloc in MINERAIS:
        monde = "nether" if bloc in nether else "surface"
        groupes = {}
        for b, l in biomes.items():
            cle = tuple(sorted(f for f in l if f in fiches and bloc in fiches[f]["blocs"]))
            if cle:
                groupes.setdefault(cle, []).append(b)
        zones = []
        total = sum(len(g) for g in groupes.values())
        for cle, g in sorted(groupes.items(), key=lambda x: -len(x[1])):
            somme = {}
            for f in cle:
                for y, n in fiches[f]["couches"].items():
                    somme[y] = somme.get(y, 0) + n
            v = {y: round(n * bedrock(monde, y) / 256 * 1e5) for y, n in somme.items()}
            ys = [y for y, n in v.items() if n > 0]
            commun = len(g) > total / 2 and len(g) > 10 or monde == "nether" and len(g) > 1
            zones.append({"biomes": [] if commun else sorted(g), "noms": [] if commun else sorted(fr["biome.minecraft." + b] for b in g),
                          "mini": min(fiches[f]["mini"] for f in cle), "maxi": max(fiches[f]["maxi"] for f in cle),
                          "depuis": min(ys), "parts": [v.get(y, 0) for y in range(min(ys), max(ys) + 1)]})
        bonnes = [n for m, n in MATERIAUX if bloc not in refus[m]]
        sortie.append({"id": ident, "nom": nom, "bloc": bloc, "monde": monde, "pioches": bonnes, "zones": zones})
        print(ident, cle and [(z["noms"][:2], z["mini"], z["maxi"], z["depuis"] + max(range(len(z["parts"])), key=lambda i: z["parts"][i]), max(z["parts"])) for z in zones], bonnes)

    # Grands filons de cuivre et de fer
    grands = []
    for ident, n in (("cuivre", "copper"), ("fer", "iron")):
        d = lire(f"worldgen/density_function/overworld/ore_vein/{n}_density")
        if d["input"] != "minecraft:y":
            sys.exit("Les grands filons ont changé")
        grands.append({"id": ident, "mini": int(d["min_inclusive"]), "maxi": int(d["max_exclusive"]) - 1})

    js = lambda v: json.dumps(v, ensure_ascii=False)
    SORTIE.write_text(
        f"/* Fichier produit par scripts/minerais.py : ne pas modifier à la main.\n   Source : fichiers et code de Minecraft Java {version}. */\n'use strict';\n\n"
        f"const VERSION_JEU = {js(version)};\nconst MONDES = {js({m: {'bas': b, 'haut': h} for m, (b, h) in bornes.items()})};\n\n"
        "/* parts : nombre de blocs de minerai pour 100 000 blocs, une valeur par hauteur à partir de « depuis ».\n   Une zone sans biome vaut partout ailleurs dans la même dimension. */\nconst MINERAIS = [\n"
        + "".join(f"  {js(m)},\n" for m in sortie) + f"];\n\n/* Grands filons, rares et très riches, en plus des filons habituels. */\nconst GRANDS_FILONS = {js(grands)};\n", "utf-8", newline="\n")


if __name__ == "__main__":
    main()
