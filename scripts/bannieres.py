#!/usr/bin/env python3
"""Régénère donnees.js, motifs.png et interface.png de l'outil « bannieres » depuis les fichiers de Minecraft. Demande Pillow.

  python scripts/bannieres.py <client.jar> <fr_fr.json>

À relancer quand une version du jeu ajoute ou change un motif. Si un motif est inconnu ici,
le script s'arrête : ajoutez-lui un nom simple dans NOMS (et une origine dans OBJETS).
"""
import io, json, re, sys, zipfile
from pathlib import Path
from PIL import Image

SORTIE = Path(__file__).resolve().parent.parent / "outils" / "bannieres"
VERSION = "26.3"
# Couleurs : DyeColor.textureDiffuseColor, dans l'ordre du jeu
COULEURS = {"white": 16383998, "light_gray": 10329495, "gray": 4673362, "black": 1908001, "brown": 8606770, "red": 11546150, "orange": 16351261, "yellow": 16701501,
            "lime": 8439583, "green": 6192150, "cyan": 1481884, "light_blue": 3847130, "blue": 3949738, "purple": 8991416, "magenta": 13061821, "pink": 15961002}
NOMS = {
    "square_bottom_left": "Carré en bas à gauche", "square_bottom_right": "Carré en bas à droite", "square_top_left": "Carré en haut à gauche", "square_top_right": "Carré en haut à droite",
    "stripe_bottom": "Bande du bas", "stripe_top": "Bande du haut", "stripe_left": "Bande de gauche", "stripe_right": "Bande de droite",
    "stripe_center": "Bande verticale au centre", "stripe_middle": "Bande horizontale au centre", "stripe_downright": "Diagonale descendante", "stripe_downleft": "Diagonale montante",
    "small_stripes": "Rayures verticales", "cross": "Croix en X", "straight_cross": "Croix droite", "triangle_bottom": "Triangle du bas", "triangle_top": "Triangle du haut",
    "triangles_bottom": "Dents du bas", "triangles_top": "Dents du haut", "diagonal_left": "Moitié en haut à gauche", "diagonal_up_right": "Moitié en bas à droite",
    "diagonal_up_left": "Moitié en bas à gauche", "diagonal_right": "Moitié en haut à droite", "circle": "Rond", "rhombus": "Losange", "half_vertical": "Moitié gauche",
    "half_horizontal": "Moitié haute", "half_vertical_right": "Moitié droite", "half_horizontal_bottom": "Moitié basse", "border": "Bordure", "gradient": "Dégradé depuis le haut",
    "gradient_up": "Dégradé depuis le bas", "creeper": "Creeper", "skull": "Crâne", "flower": "Fleur", "mojang": "Symbole", "globe": "Globe", "piglin": "Groin", "flow": "Tourbillon",
    "guster": "Rafaleur", "curly_border": "Bordure cannelée", "bricks": "Briques"}
# Objets « Motif » : où les trouver (recettes, tables de butin et échanges du jeu)
OBJETS = {
    "flower": "Établi : Papier et Marguerite", "creeper": "Établi : Papier et Tête de Creeper", "skull": "Établi : Papier et Crâne de Wither squelette",
    "mojang": "Établi : Papier et Pomme dorée enchantée", "bordure_indented": "Établi : Papier et Lianes", "field_masoned": "Établi : Papier et Briques (le bloc)",
    "globe": "Acheté à un villageois Cartographe de niveau Maître", "piglin": "Dans des coffres des vestiges d'un bastion",
    "guster": "Dans des coffres-forts des chambres des épreuves", "flow": "Dans des coffres-forts funestes des chambres des épreuves"}


def glyphes(jar):
    """Lettres de la police du jeu : {caractère: (image, largeur)}."""
    res = {}
    for f in json.loads(jar.read("assets/minecraft/font/include/default.json"))["providers"]:
        if f["type"] != "bitmap":
            continue
        planche = Image.open(io.BytesIO(jar.read("assets/minecraft/textures/" + f["file"].split(":")[1]))).convert("RGBA").getchannel("A")
        l, h = planche.width // len(f["chars"][0]), planche.height // len(f["chars"])
        for y, ligne in enumerate(f["chars"]):
            for x, c in enumerate(ligne):
                lettre = planche.crop((x * l, y * h, x * l + l, y * h + h))
                boite = lettre.getbbox()
                if boite and c not in res:
                    res[c] = (lettre, boite[2], 7 - f["ascent"])
    return res


def interface(jar, fr):
    """interface.png : le métier à tisser puis l'établi (176 x 166), et dessous les petites images du métier."""
    lire = lambda n: Image.open(io.BytesIO(jar.read(f"assets/minecraft/textures/gui/{n}.png"))).convert("RGBA")
    police, image = glyphes(jar), Image.new("RGBA", (352, 182))
    # Position des titres : LoomScreen et CraftingScreen
    for x0, fond, titre, tx, ty in ((0, "loom", "container.loom", 8, 4), (176, "crafting_table", "container.crafting", 29, 6)):
        image.paste(lire("container/" + fond).crop((0, 0, 176, 166)), (x0, 0))
        for texte, x, y in ((fr[titre], tx, ty), (fr["container.inventory"], 8, 72)):
            for c in texte:
                if c == " ":
                    x += 4
                    continue
                lettre, largeur, decalage = police[c]
                image.paste((64, 64, 64, 255), (x0 + x, y + decalage), lettre)
                x += largeur + 1
    x = 0
    for n in ("loom/pattern", "loom/pattern_selected", "loom/scroller", "loom/scroller_disabled", "slot/banner_pattern"):
        image.paste(lire("sprites/container/" + n), (x, 166))
        x += 16
    image.save(SORTIE / "interface.png", optimize=True)


def main():
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    jar, fr = zipfile.ZipFile(sys.argv[1]), json.loads(Path(sys.argv[2]).read_text("utf-8"))
    en = json.loads(jar.read("assets/minecraft/lang/en_us.json"))
    tags = "data/minecraft/tags/banner_pattern/"
    valeurs = lambda f: [v.split(":")[1] for v in json.loads(jar.read(f))["values"]]
    libres = valeurs(tags + "no_item_required.json")
    objets = {o: valeurs(f"{tags}pattern_item/{o}.json") for o in OBJETS}
    motifs = [(m, None) for m in libres] + [(m, o) for o, l in objets.items() for m in l]
    tous = {re.sub(r".*/|\.json", "", f) for f in jar.namelist() if re.fullmatch(r"data/minecraft/banner_pattern/\w+\.json", f)} - {"base"}
    if tous != {m for m, _ in motifs} or tous != set(NOMS):
        sys.exit(f"Motifs à revoir : {sorted(tous ^ set(NOMS)) or sorted(tous ^ {m for m, _ in motifs})}")

    # Nom affiché dans le jeu : « Croix {c} » et le mot de chaque couleur (« de gueules », « d'azur »…)
    titre = fr["block.minecraft.banner.creeper.red"].split(" de gueules")[0] + " "
    mots = {c: fr["block.minecraft.banner.creeper." + c].replace(titre, "") for c in COULEURS}
    anglais = {c: en["color.minecraft." + c] for c in COULEURS}
    couleurs = [{"id": c, "nom": fr["color.minecraft." + c], "hex": f"#{v:06x}", "jeu": mots[c], "jeu_en": anglais[c], "banniere": fr[f"block.minecraft.{c}_banner"],
                 "teinture": fr[f"item.minecraft.{c}_dye"], "laine": fr[f"block.minecraft.{c}_wool"]} for c, v in COULEURS.items()]
    liste = []
    for m, o in motifs:
        jeu = fr[f"block.minecraft.banner.{m}.red"].replace(mots["red"], "{c}")
        for c in COULEURS:
            assert jeu.replace("{c}", mots[c]) == fr[f"block.minecraft.banner.{m}.{c}"], (m, c)
        jeu_en = en[f"block.minecraft.banner.{m}.red"].replace(anglais["red"], "{c}", 1)
        for c in COULEURS:
            assert jeu_en.replace("{c}", anglais[c]) == en[f"block.minecraft.banner.{m}.{c}"], (m, c)
        fiche = {"id": m, "nom": NOMS[m], "jeu": jeu, "jeu_en": jeu_en}
        if o:
            nom = f"item.minecraft.{o}_banner_pattern"
            fiche["objet"] = {"id": o + "_banner_pattern", "nom": fr.get(nom + ".new", fr[nom]), "origine": OBJETS[o]}
        liste.append(fiche)
    lignes = lambda l: "[\n" + ",\n".join("  " + json.dumps(x, ensure_ascii=False) for x in l) + "\n]"
    (SORTIE / "donnees.js").write_text(
        "// Fichier produit par scripts/bannieres.py depuis Minecraft Java " + VERSION + " : ne pas modifier à la main.\n"
        "// Les motifs sans « objet » sont dans l'ordre du métier à tisser (4 par ligne).\n"
        "// motifs.png : une case de 20 x 40 par motif, dans le même ordre, après la case 0 (le tissu).\n"
        f"const VERSION_JEU = '{VERSION}';\nconst COULEURS = {lignes(couleurs)};\nconst MOTIFS = {lignes(liste)};\n", "utf-8", newline="\n")

    planche = Image.new("LA", (20 * (len(motifs) + 1), 40))
    for i, m in enumerate(["base"] + [m for m, _ in motifs]):
        image = Image.open(io.BytesIO(jar.read(f"assets/minecraft/textures/entity/banner/{m}.png"))).convert("RGBA").convert("LA")
        planche.paste(image.crop((1, 1, 21, 41)), (20 * i, 0))   # face avant du drapeau (BannerFlagModel)
    planche.save(SORTIE / "motifs.png", optimize=True)
    interface(jar, fr)
    print(f"{len(liste)} motifs, {len(couleurs)} couleurs")


if __name__ == "__main__":
    main()
