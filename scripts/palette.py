#!/usr/bin/env python3
"""Régénère donnees.js et armure.png de l'outil « palette » depuis les fichiers de Minecraft. Demande Pillow.

  python scripts/palette.py <client.jar> <fr_fr.json> <DyeColor.java>

DyeColor.java : code décompilé de la même version, car les couleurs du cuir n'existent que dans le code.
"""
import io, json, re, sys, zipfile
from pathlib import Path
from PIL import Image

SORTIE = Path(__file__).resolve().parent.parent / "outils" / "palette" / "donnees.js"


def main():
    if len(sys.argv) != 4:
        sys.exit(__doc__)
    jar, fr = zipfile.ZipFile(sys.argv[1]), json.loads(Path(sys.argv[2]).read_text("utf-8"))
    version = json.loads(jar.read("version.json"))["id"]
    noms = set(jar.namelist())
    lire = lambda f: json.loads(jar.read(f"assets/minecraft/{f}.json"))
    court = lambda s: s.replace("minecraft:", "")

    def modeles(v):
        """Tous les modèles cités par la définition d'un item."""
        if isinstance(v, dict):
            if court(str(v.get("type"))) == "special":
                return ["special"]
            if isinstance(v.get("model"), str):
                return [court(v["model"])]
            return [m for x in v.values() for m in modeles(x)]
        return [m for x in v for m in modeles(x)] if isinstance(v, list) else []

    def forme(m):
        """« plein » : cube entier ; « plat » : dessin sans relief ; « relief » : le reste."""
        while True:
            if m in ("item/generated", "builtin/generated", "item/handheld"):
                return "plat"
            if m == "special" or f"assets/minecraft/models/{m}.json" not in noms:
                return "relief"
            j = lire("models/" + m)
            if "elements" in j:
                return "plein" if any(e["from"] == [0, 0, 0] and e["to"] == [16, 16, 16] for e in j["elements"]) else "relief"
            if "parent" not in j:
                return "relief"
            m = court(j["parent"])

    listes = {"plein": [], "relief": [], "plat": []}
    for n in sorted(noms):
        m = re.fullmatch(r"assets/minecraft/items/(\w+)\.json", n)
        # Un bloc : l'item a un bloc du même nom. Les blocs infestés et cirés ont l'image d'un autre bloc.
        if not m or f"assets/minecraft/blockstates/{m[1]}.json" not in noms or m[1] == "air" or m[1].startswith(("infested_", "waxed_")):
            continue
        trouves = modeles(lire("items/" + m[1]))
        listes[forme(trouves[0]) if trouves else "relief"].append(m[1])

    couleurs = re.findall(r'^\s*[A-Z_]+\(\d+, "(\w+)", (\d+),', Path(sys.argv[3]).read_text("utf-8"), re.M)
    if len(couleurs) != 16:
        sys.exit(f"16 colorants attendus, {len(couleurs)} trouvés dans DyeColor.java")
    colorants = [{"id": c + "_dye", "nom": fr[f"item.minecraft.{c}_dye"], "rvb": [int(v) >> 16, int(v) >> 8 & 255, int(v) & 255]} for c, v in couleurs]

    js = lambda v: json.dumps(v, ensure_ascii=False)
    SORTIE.write_text(
        f"/* Fichier produit par scripts/palette.py : ne pas modifier à la main.\n   Source : fichiers et code de Minecraft Java {version}. */\n'use strict';\n\n"
        f"const VERSION_JEU = {js(version)};\n\n/* Blocs selon leur image : cube entier, autre objet en relief, dessin plat. */\nconst BLOCS = {{\n"
        + "".join(f"  {k}: {js(' '.join(v))}.split(' '),\n" for k, v in listes.items())
        + "};\n\n/* Couleur que chaque colorant donne au cuir. */\nconst COLORANTS = [\n" + "".join(f"  {js(c)},\n" for c in colorants) + "];\n", "utf-8", newline="\n")
    # armure.png : casque, plastron, jambières et bottes ; en haut la partie teinte, en bas la partie qui ne l'est pas
    planche = Image.new("RGBA", (64, 32))
    for i, piece in enumerate(("helmet", "chestplate", "leggings", "boots")):
        for k, suffixe in enumerate(("", "_overlay")):
            planche.paste(Image.open(io.BytesIO(jar.read(f"assets/minecraft/textures/item/leather_{piece}{suffixe}.png"))).convert("RGBA"), (16 * i, 16 * k))
    planche.save(SORTIE.parent / "armure.png", optimize=True)
    print({k: len(v) for k, v in listes.items()})


if __name__ == "__main__":
    main()
