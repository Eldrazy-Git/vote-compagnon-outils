"""Icônes des outils en pixel art : python scripts/icones.py [identifiant…]

Chaque dessin fait 16 × 16 pixels, comme une texture du jeu, posé au centre d'une grille de 24 et
agrandi 8 fois (192 × 192). Un caractère par pixel, du fond au dessin :
    .  fond    -  25 %    =  50 %    +  75 %    #  dessin
Seuls ces mélanges de #2E3E59 et #DCC47C sont permis : l'application les remplace par les couleurs
du thème (ToolIcon.kt). Demande Pillow.
"""
import sys
from pathlib import Path

from PIL import Image

RACINE = Path(__file__).resolve().parent.parent
FOND, DESSIN = (0x2E, 0x3E, 0x59), (0xDC, 0xC4, 0x7C)
TEINTES = ".-=+#"
GRILLE, MARGE, ECHELLE = 24, 4, 8
COIN = (5, 3, 2, 1, 1)  # pixels vides au bout de chaque ligne, du bord vers l'intérieur

DESSINS = {
    "outils/bannieres": """
        ================
        ++++++++++++++++
        ..###########+..
        ..###########+..
        ..#####--####+..
        ..####----###+..
        ..###------##+..
        ..###------##+..
        ..####----###+..
        ..#####--####+..
        ..###########+..
        ..###########+..
        ..###########+..
        ..#####..####+..
        ..####....###+..
        ..+++......+++..
    """,
    "outils/calcul-craft": """
        ++++++++++++++++
        +....+....+....+
        +.##.+.##.+.##.+
        +.#+.+.#+.+.#+.+
        +....+....+....+
        ++++++++++++++++
        +....+....+....+
        +....+.##.+....+
        +....+.#+.+....+
        +....+....+....+
        ++++++++++++++++
        +....+....+....+
        +....+.##.+....+
        +....+.#+.+....+
        +....+....+....+
        ================
    """,
    "outils/cuisson": """
        ################
        #++++++++++++++=
        #+............+=
        #+.----------.+=
        #++++++++++++++=
        #==============-
        ################
        #++++++++++++++=
        #++...#......++=
        #+....##..#...+=
        #+...###.##...+=
        #+..##+####...+=
        #+..#+=+#+##..+=
        #+..#=-=+=+#..+=
        #++++++++++++++=
        ================
    """,
    "outils/enchantements": """
        ............+...
        .....+.....+#+..
        .....#......+...
        ...+###+........
        .....#..........
        .....+..........
        ################
        .+#############+
        ..=++++++++++++=
        .....=####+=....
        ......+##+......
        ......+##+......
        .....+####+.....
        ...##########...
        ..+##########+..
        ..============..
    """,
    "outils/formes": """
        .......##.......
        .....######.....
        ...##########...
        .##############.
        .==##########--.
        .====######----.
        .======##------.
        .=======-------.
        .=======-------.
        .=======-------.
        .=======-------.
        .=======-------.
        .=======-------.
        ...=====-----...
        .....===---.....
        .......=-.......
    """,
    "outils/minerais": """
        ----=-----==----
        --##+----------=
        -####+-----##---
        -+##+=----###+--
        --++=------++=--
        =------=--------
        ---------##+----
        --==----####+---
        -------+###+=--=
        --------+++=----
        -##+------------
        -###+---==---##-
        -+#+=-------###+
        --==--------+#+=
        ----------=--==-
        =---==----------
    """,
    "outils/palette": """
        .....######.....
        ...##########...
        ..####--######..
        .####----####+#.
        .####----###--#.
        #==###--###----#
        ====#######----#
        ====########--##
        #==############+
        ##########++++=.
        ####..###+......
        .###...##+......
        .###..####+.....
        ..#########+....
        ...########+....
        .....+++++=.....
    """,
    "outils/portail-nether": """
        ..+##+##+##+##..
        ..############..
        ..+##=--==-+##..
        ..###-==--=###..
        ..###=-==--##+..
        ..+##-=--=-###..
        ..###=-==-=###..
        ..###-=-+=-+##..
        ..+##--=+-=###..
        ..###==-=-=##+..
        ..###-==--=###..
        ..+##-==-=-+##..
        ..###=---==###..
        ..###-=-=--##+..
        ..############..
        ..##+##+##+##+..
    """,
    "outils/potions": """
        ......====......
        .....=++++=.....
        .....######.....
        ......#..+......
        ......#..+......
        ......#..+......
        .....#....+.....
        ...##......++...
        ..#.........-+..
        ..#==++======+..
        .#++##++++#+++#.
        .#+#+++++++++=#.
        .#+++++#+++++=#.
        ..#++++++++==#..
        ...##======##...
        .....######.....
    """,
    "modele": """
        ................
        ................
        ....##....##....
        ...##+....+##...
        ..##+......+##..
        .##+........+##.
        ##+..........+##
        #+............+#
        ##............##
        +##..........##+
        .+##........##+.
        ..+##......##+..
        ...+##....##+...
        ....++....++....
        ................
        ................
    """,
}


def icone(dossier: str, dessin: str) -> Image.Image:
    lignes = dessin.split()
    if len(lignes) != 16 or any(len(l) != 16 or set(l) - set(TEINTES) for l in lignes):
        raise SystemExit(f"{dossier} : il faut 16 lignes de 16 caractères parmi {TEINTES} "
                         f"(longueurs : {[len(l) for l in lignes]})")
    image = Image.new("RGBA", (GRILLE, GRILLE), FOND + (255,))
    for y, vides in enumerate(COIN):
        for x in range(vides):
            for px in (x, GRILLE - 1 - x):
                for py in (y, GRILLE - 1 - y):
                    image.putpixel((px, py), FOND + (0,))
    for y, ligne in enumerate(lignes):
        for x, signe in enumerate(ligne):
            part = TEINTES.index(signe) / (len(TEINTES) - 1)
            couleur = tuple(round(f + part * (d - f)) for f, d in zip(FOND, DESSIN))
            image.putpixel((x + MARGE, y + MARGE), couleur + (255,))
    return image.resize((GRILLE * ECHELLE,) * 2, Image.Resampling.NEAREST)


def main() -> None:
    voulus = sys.argv[1:]
    inconnus = set(voulus) - {Path(d).name for d in DESSINS}
    if inconnus:
        raise SystemExit(f"Dessin inconnu : {', '.join(sorted(inconnus))}")
    for dossier, dessin in DESSINS.items():
        if not voulus or Path(dossier).name in voulus:
            icone(dossier, dessin).save(RACINE / dossier / "icone.png", optimize=True)
            print(f"{dossier}/icone.png")


if __name__ == "__main__":
    main()
