#!/usr/bin/env python3
"""Régénère donnees.js de l'outil « enchantements » depuis les fichiers de Minecraft.

  python scripts/enchantements.py <client.jar> <fr_fr.json>

À relancer à chaque version du jeu. Si un objet enchantable n'entre dans aucun groupe, ou si les objets
d'un groupe n'acceptent pas les mêmes enchantements, le script s'arrête : complétez OBJETS.
"""
import json, re, sys, zipfile
from pathlib import Path

SORTIE = Path(__file__).resolve().parent.parent / "outils" / "enchantements" / "donnees.js"
# identifiant, nom affiché, objet ou groupe (#) du jeu, item du catalogue qui sert d'image
OBJETS = [
    ("epee", "Épée", "#swords", "diamond_sword"), ("lance", "Lance", "#spears", "diamond_spear"), ("hache", "Hache", "#axes", "diamond_axe"), ("masse", "Masse", "mace", "mace"),
    ("trident", "Trident", "trident", "trident"), ("arc", "Arc", "bow", "bow"), ("arbalete", "Arbalète", "crossbow", "crossbow"), ("bouclier", "Bouclier", "shield", "shield"),
    ("casque", "Casque", "#head_armor", "diamond_helmet"), ("plastron", "Plastron", "#chest_armor", "diamond_chestplate"), ("jambieres", "Jambières", "#leg_armor", "diamond_leggings"),
    ("bottes", "Bottes", "#foot_armor", "diamond_boots"), ("elytres", "Élytres", "elytra", "elytra"),
    ("pioche", "Pioche", "#pickaxes", "diamond_pickaxe"), ("pelle", "Pelle", "#shovels", "diamond_shovel"), ("houe", "Houe", "#hoes", "diamond_hoe"),
    ("canne", None, "fishing_rod", "fishing_rod"), ("cisailles", None, "shears", "shears"), ("briquet", None, "flint_and_steel", "flint_and_steel"), ("pinceau", None, "brush", "brush"),
    ("carotte", None, "carrot_on_a_stick", "carrot_on_a_stick"), ("champignon", None, "warped_fungus_on_a_stick", "warped_fungus_on_a_stick"),
    ("boussole", None, "compass", "compass"), ("citrouille", None, "carved_pumpkin", "carved_pumpkin"), ("tete", "Tête ou crâne", "#skulls", "player_head")]


def main():
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    jar, fr = zipfile.ZipFile(sys.argv[1]), json.loads(Path(sys.argv[2]).read_text("utf-8"))
    version = json.loads(jar.read("version.json"))["id"]
    en = json.loads(jar.read("assets/minecraft/lang/en_us.json"))
    lire = lambda f: json.loads(jar.read(f"data/minecraft/{f}.json"))

    def contenu(v, sorte):
        """Un nom, un groupe (#nom) ou une liste : l'ensemble des identifiants."""
        if isinstance(v, list):
            return set().union(*(contenu(x, sorte) for x in v)) if v else set()
        v = v.replace("minecraft:", "")
        return contenu(lire(f"tags/{sorte}/{v[1:]}")["values"], sorte) if v[0] == "#" else {v}

    ids = sorted(m[1] for n in jar.namelist() for m in [re.fullmatch(r"data/minecraft/enchantment/(\w+)\.json", n)] if m)
    ench = {i: lire("enchantment/" + i) for i in ids}
    accepte = {i: contenu(e["supported_items"], "item") for i, e in ench.items()}
    exclus = {i: contenu(e.get("exclusive_set", []), "enchantment") for i, e in ench.items()}
    maledictions = contenu("#curse", "enchantment")

    objets, vus = [], set()
    for id_, nom, groupe, image in OBJETS:
        items = contenu(groupe, "item")
        listes = {tuple(i for i in ids if x in accepte[i]) for x in items}
        if len(listes) != 1:
            sys.exit(f"« {id_} » : les objets du groupe n'acceptent pas les mêmes enchantements")
        vus |= items
        objets.append({"id": id_, "nom": nom or fr["item.minecraft." + groupe] if "item.minecraft." + groupe in fr else nom or fr["block.minecraft." + groupe], "nom_en": (en.get("item.minecraft." + image) or en["block.minecraft." + image]).replace("Diamond ", ""), "image": image, "enchantements": list(listes.pop())})
    if vus != set().union(*accepte.values()):
        sys.exit(f"Objets sans groupe : {sorted(set().union(*accepte.values()) ^ vus)}")

    liste = [{"id": i, "nom": fr["enchantment.minecraft." + i], "nom_en": en["enchantment.minecraft." + i], "max": e["max_level"], "cout": e["anvil_cost"],
              "exclus": [k for k in ids if k != i and (k in exclus[i] or i in exclus[k])], **({"malediction": True} if i in maledictions else {})} for i, e in ench.items()]
    lignes = lambda l: "[\n" + ",\n".join("  " + json.dumps(x, ensure_ascii=False) for x in l) + "\n]"
    SORTIE.write_text(
        "// Fichier produit par scripts/enchantements.py : ne pas modifier à la main.\n"
        f"// Source : fichiers de Minecraft Java {version} (data/minecraft/enchantment, tags d'items et d'enchantements).\n"
        "// max : niveau maximal ; cout : « anvil_cost » du jeu ; exclus : enchantements incompatibles, dans les deux sens.\n"
        f"const VERSION_JEU = '{version}';\nconst ENCHANTEMENTS = {lignes(liste)};\nconst OBJETS = {lignes(objets)};\n", "utf-8", newline="\n")
    print(f"{version} : {len(liste)} enchantements, {len(objets)} objets, au plus {max(len(o['enchantements']) for o in objets)} par objet")


if __name__ == "__main__":
    main()
