#!/usr/bin/env python3
"""Régénère donnees.js et alambic.png de l'outil « potions » depuis les fichiers de Minecraft. Demande Pillow.

  python scripts/potions.py <client.jar> <fr_fr.json> <Potions.java> <BrewingStandBlockEntity.java> <rapport components/item>

Les fichiers .java sont le code décompilé de la même version : les effets et leur durée n'existent que dans le code.
Le rapport est produit par le serveur du jeu : java -DbundlerMainClass=net.minecraft.data.Main -jar server.jar --reports
Les recettes, elles, viennent du catalogue de l'application.
"""
import io, json, re, sys, zipfile
from pathlib import Path
from PIL import Image

SORTIE = Path(__file__).resolve().parent.parent / "outils" / "potions" / "donnees.js"


def main():
    if len(sys.argv) != 6:
        sys.exit(__doc__)
    jar, fr = zipfile.ZipFile(sys.argv[1]), json.loads(Path(sys.argv[2]).read_text("utf-8"))
    version = json.loads(jar.read("version.json"))["id"]
    en = json.loads(jar.read("assets/minecraft/lang/en_us.json"))
    code, alambic = (Path(p).read_text("utf-8") for p in sys.argv[3:5])
    composant = lambda i, c: json.loads((Path(sys.argv[5]) / f"{i}.json").read_text("utf-8"))["components"]["minecraft:" + c]
    fournisseur = lambda sorte, nom: json.loads(jar.read(f"data/minecraft/{sorte}/{nom.replace('minecraft:', '')}.json"))

    potions, anglais = {}, {}
    for bloc in re.split(r"public static final Holder<Potion> ", code)[1:]:
        nom = re.match(r"(\w+)", bloc)[1].lower()
        effets = re.findall(r"new MobEffectInstance\(MobEffects\.(\w+), (\d+)(?:, (\d+))?\)", bloc)
        if len(effets) != bloc.count("new MobEffectInstance("):
            sys.exit(f"Effet illisible pour {nom} : le code a changé")
        potions[nom] = [[fr["effect.minecraft." + e.lower()], int(d), int(a or 0)] for e, d, a in effets]
        anglais.update({fr["effect.minecraft." + e.lower()]: en["effect.minecraft." + e.lower()] for e, _, _ in effets})
    # Effets immédiats : le jeu leur donne une durée de 1
    temps = re.search(r"Math\.ceil\((\d+)\.0F / speedMutliplier\)", alambic)
    carburant = composant("blaze_powder", "brewing_fuel")
    if not temps or fournisseur("context_float_provider", carburant["speed_multiplier"]) != 1.0:
        sys.exit("La durée d'une préparation a changé")

    js = lambda v: json.dumps(v, ensure_ascii=False)
    SORTIE.write_text(
        f"/* Fichier produit par scripts/potions.py : ne pas modifier à la main.\n   Source : fichiers et code de Minecraft Java {version}. */\n'use strict';\n\n"
        f"const VERSION_JEU = {js(version)};\nconst TEMPS = {int(temps[1])};              // durée d'une préparation, en vingtièmes de seconde\n"
        f"const UTILISATIONS = {fournisseur('context_int_provider', carburant['uses'])};        // préparations par poudre de blaze\n"
        f"const PART_PERSISTANTE = {composant('lingering_potion', 'potion_duration_scale')};  // durée d'une potion persistante, par rapport à la potion normale\n\n"
        "/* Effets : nom, durée en vingtièmes de seconde (1 : immédiat), niveau moins 1. */\nconst EFFETS = {\n"
        + "".join(f"  {k}: {js(v)},\n" for k, v in potions.items()) + "};\n\n/* Nom anglais de chaque effet. */\nconst ANGLAIS = " + js(anglais) + ";\n", "utf-8", newline="\n")
    # alambic.png : le haut du menu du jeu, sans l'inventaire (positions de BrewingStandMenu)
    Image.open(io.BytesIO(jar.read("assets/minecraft/textures/gui/container/brewing_stand.png"))).convert("RGBA").crop((12, 11, 126, 80)).save(SORTIE.parent / "alambic.png", optimize=True)
    print(len(potions), "potions")


if __name__ == "__main__":
    main()
