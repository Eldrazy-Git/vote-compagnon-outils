#!/usr/bin/env python3
"""Régénère donnees.js de l'outil « cuisson » depuis les fichiers de Minecraft.

  python scripts/cuisson.py <client.jar> <rapport components/item>

Le rapport est produit par le serveur du jeu : java -DbundlerMainClass=net.minecraft.data.Main -jar server.jar --reports
Les objets à cuire et leurs appareils viennent du catalogue de l'application.
"""
import json, re, sys, zipfile
from pathlib import Path

SORTIE = Path(__file__).resolve().parent.parent / "outils" / "cuisson" / "donnees.js"
# Familles de combustibles du jeu : nom affiché, item qui sert d'image, proposée d'office
FAMILLES = {"coal": ("Charbon ou charbon de bois", "coal", True), "coal_block": ("Bloc de charbon", "coal_block", True), "lava_bucket": ("Seau de lave", "lava_bucket", True),
            "blaze_rod": ("Bâton de Blaze", "blaze_rod", True), "dried_kelp_block": ("Bloc de varech séché", "dried_kelp_block", True), "wood_blocks": ("Planches, bûches et autres blocs en bois", "oak_planks", True),
            "wood_slabs": ("Dalles en bois", "oak_slab", False), "wood_items_extra_small": ("Boutons et bols en bois", "oak_button", False), "bamboo": ("Bambou ou échafaudage", "bamboo", True),
            "wood_items_large": ("Outils, portes et panneaux en bois", "oak_door", False), "wood_items_small": ("Arc, arbalète et canne à pêche", "bow", False), "boats": ("Bateaux et radeaux", "oak_boat", False),
            "hanging_signs": ("Panneaux suspendus", "oak_hanging_sign", False), "dry_plants": ("Bâtons, pousses et plantes sèches", "stick", True), "roots": ("Racines", "mangrove_roots", False),
            "wool": ("Laine et escaliers en laine", "white_wool", False), "wool_slabs": ("Dalles en laine et coussins", "white_wool_slab", False), "wool_carpets": ("Tapis", "white_carpet", False)}


def main():
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    jar = zipfile.ZipFile(sys.argv[1])
    version = json.loads(jar.read("version.json"))["id"]
    lire = lambda f: json.loads(jar.read(f"data/minecraft/{f}.json"))
    court = lambda s: s.replace("minecraft:", "")
    alternative = lambda v: (v["on_false"], v["on_true"]) if court(v["type"]) == "conditional" and court(v["condition"]) == "block/fast_cooking" else sys.exit("Règle de vitesse inconnue")

    normal, rapide = (lire("context_float_provider/" + court(x)) for x in alternative(lire("context_float_provider/cooking/speed_default")))
    familles = {}
    for f in sorted(Path(sys.argv[2]).glob("*.json")):
        c = json.loads(f.read_text("utf-8"))["components"].get("minecraft:cooking_fuel")
        if c:
            if court(c["speed_multiplier"]) != "cooking/speed_default":
                sys.exit(f"{f.stem} ne cuit pas à la vitesse habituelle : l'outil doit être revu")
            familles.setdefault(court(c["burn_time"]), []).append(f.stem)
    sortie = []
    for cle, items in familles.items():
        nom = cle.replace("cooking/time_", "")
        d = lire("context_int_provider/" + cle)
        diviseurs = [lire("context_int_provider/" + court(x)) for x in alternative(d["right"])]
        if nom not in FAMILLES or court(d["type"]) != "div" or diviseurs != [normal, rapide] or FAMILLES[nom][1] not in items:
            sys.exit(f"Combustible à revoir : {nom} {items}")
        sortie.append({"id": nom, "nom": FAMILLES[nom][0], "image": FAMILLES[nom][1], "duree": d["left"], "courant": FAMILLES[nom][2], "items": items})
    sortie.sort(key=lambda x: -x["duree"])

    temps = {}
    for n in jar.namelist():
        if re.fullmatch(r"data/minecraft/recipe/\w+\.json", n):
            r = json.loads(jar.read(n))
            if "cookingtime" in r or court(r["type"]) in ("smelting", "blasting", "smoking", "campfire_cooking"):
                temps.setdefault(court(r["type"]), set()).add(r.get("cookingtime"))
    if any(len(t) != 1 or None in t for t in temps.values()) or len(temps) != 4:
        sys.exit(f"Les durées de cuisson ne sont plus les mêmes pour toutes les recettes : {temps}")
    t = {k: v.pop() for k, v in temps.items()}

    js = lambda v: json.dumps(v, ensure_ascii=False)
    SORTIE.write_text(
        f"/* Fichier produit par scripts/cuisson.py : ne pas modifier à la main.\n   Source : fichiers de Minecraft Java {version}. Durées en vingtièmes de seconde. */\n'use strict';\n\n"
        f"const VERSION_JEU = {js(version)};\n\n/* temps : durée d'une recette ; vitesse : le haut fourneau et le fumoir cuisent plus vite, et brûlent leur combustible d'autant plus vite. */\nconst APPAREILS = {{\n"
        f"  four: {{ temps: {t['smelting']}, vitesse: {normal:g} }},\n  haut_fourneau: {{ temps: {t['blasting']}, vitesse: {rapide:g} }},\n"
        f"  fumoir: {{ temps: {t['smoking']}, vitesse: {rapide:g} }},\n  feu_de_camp: {{ temps: {t['campfire_cooking']}, places: 4 }},\n}};\n\nconst COMBUSTIBLES = [\n"
        + "".join(f"  {js(x)},\n" for x in sortie) + "];\n", "utf-8", newline="\n")
    for x in sortie:
        print(x["id"], x["duree"], len(x["items"]), x["items"][:6])


if __name__ == "__main__":
    main()
