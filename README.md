# Outils de MC - Vote Compagnon

Un dossier par outil. Après chaque fusion dans `main`, les outils publiés apparaissent dans la bibliothèque de l'application.

## Mise en service (une seule fois)

1. Créez un dépôt GitHub **public** et envoyez-y ces fichiers.
2. **Settings › Pages** : choisissez la source **GitHub Actions**.
3. **Settings › Rules** : protégez `main`. Exigez une pull request, votre approbation (« Code Owners ») et la vérification `verifier`.
4. Activez la double authentification sur votre compte.

L'adresse lue par l'application est `https://eldrazy-git.github.io/vote-compagnon-outils/index.json`. Elle est fixée dans le code (`tools/ToolLibrary.kt`) : ne renommez pas ce dépôt.

## Créer un outil

1. Copiez `modele/` dans `outils/mon-outil/`. Le nom du dossier est l'identifiant : minuscules, chiffres et tirets.
2. Remplissez `tool.json` et remplacez `icone.png` (192 × 192). N'y mettez que deux couleurs, `#2E3E59` pour le fond et `#DCC47C` pour le dessin : l'application les remplace par celles du thème.
3. Testez : `python scripts/outils.py servir`, puis ouvrez http://localhost:8000.
4. Vérifiez : `python scripts/outils.py verifier`.
5. Ouvrez une pull request.

| Champ de `tool.json` | Rôle |
|---|---|
| `version` | À augmenter à chaque changement, sinon l'application ne propose pas la mise à jour |
| `publie` | `false` : reste dans le dépôt, invisible dans l'application |
| `retire` | `true` : désactivé chez tous ceux qui l'ont installé |
| `remplace` | Version code de l'application à partir duquel son catalogue fait le travail de l'outil : il n'est plus proposé, et l'application suggère de le désinstaller. Les versions plus anciennes le proposent toujours |
| `api` | Version du catalogue attendue (actuellement 1) |
| `internet` | Domaines contactés, avec la raison affichée à l'utilisateur. Vide : aucun accès |

Pas besoin de déclarer que l'outil lit le catalogue : `publier` le voit dans son code (une adresse `/catalogue/` autre que `infos.json` ou `ouvrir`) et l'écrit dans `index.json` (`catalogue`). L'application télécharge alors le catalogue avec l'outil, après avoir prévenu l'utilisateur.

### Téléphones anciens

L'application fonctionne dès Android 10, avec un moteur web parfois jamais mis à jour (Chrome 74). Un outil ne doit donc pas utiliser `?.`, `??`, `replaceAll`, `replaceChildren`, `.at()`, ni en CSS `inset`, `aspect-ratio` ou `gap` dans un `display: flex` (`gap` marche dans un `display: grid`).

## Ce qu'un outil peut lire

| Adresse | Contenu |
|---|---|
| `/catalogue/infos.json` | `api`, `minecraft`, `langue`, `ouvrir`, `choixLangue`, `photo` |
| `/catalogue/items.json` | Liste : `id`, `nom`, `nom_en`, `categorie`, `pile`, `durabilite` (ou `null`), `image` |
| `/catalogue/recettes.json` | Par `id` : liste de recettes, avec `type`, `libre`, `quantite` et `grille` |
| `/catalogue/images/<id>.png` | Image de l'item |
| `/theme.css` | Couleurs et police du thème choisi par l'utilisateur |

`grille` contient 9 cases, de gauche à droite puis de haut en bas. Une case vaut `null` ou la liste des items acceptés.

Les variantes d'un item ont un `id` avec un point : `potion.swiftness`, `enchanted_book.mending`. L'image peut être au format WebP malgré son nom en `.png` : utilisez-la dans une balise `img`. Un item sans image donne une erreur 404.

| `type` | Cases de `grille` |
|---|---|
| `table` | L'établi. `libre` à `true` : l'ordre ne compte pas |
| `four`, `haut_fourneau`, `fumoir`, `feu_de_camp`, `tailleur_de_pierre` | 0 : l'ingrédient |
| `forge` | 0 : modèle, 1 : objet, 2 : matériau |
| `alambic` | 0 à 2 : fioles, 3 : ingrédient |

Les recettes de l'établi viennent en premier. Celles dont le résultat dépend de l'objet (teinture, réparation, feux d'artifice, motifs d'armure…) sont absentes.

`langue` vaut `fr` ou `en`, selon le tri choisi dans l'onglet Catalogue. Elle peut changer pendant que l'outil est ouvert : relisez `infos.json` quand la page redevient visible.

Si `ouvrir` vaut `true`, un lien `<a href="/catalogue/ouvrir/<id>">` ouvre la fiche de l'item dans le catalogue de l'application ; Retour ramène à l'outil, dans l'état où il était. L'utilisateur doit toucher le lien lui-même, sans `?` ni `#` dans l'adresse. `ouvrir` est absent des versions plus anciennes : n'affichez pas le lien.

Pour afficher les noms dans cette langue et ouvrir la fiche d'un objet au toucher, copiez `fiche.js` et `fiche.css` d'un outil existant (mode d'emploi en haut de `fiche.js`).

Si `choixLangue` vaut `true`, l'application propose le choix de la langue dans les détails de l'outil (menu ⋮) : n'ajoutez pas de bouton de langue dans la page. `fiche.js` s'en occupe.

Si `photo` vaut `true`, un `<input type="file" accept="image/*">` laisse l'utilisateur prendre ou choisir une image. Seuls les outils sans accès à Internet y ont droit. Sinon, cachez le bouton.

Copiez aussi `base.css` (après `/theme.css`) et `base.js` (avant vos scripts) : coches et curseurs aux couleurs du thème, pas de flash au toucher, et `Page.haut()` ou `Page.montrer(element)` pour un défilement doux.

`localStorage` fonctionne. Il est propre à chaque outil et effacé à la désinstallation.

## Ce qui est refusé

- Le code chargé depuis Internet, `eval`, les iframes et les service workers. Les bibliothèques vont dans le dossier.
- Un domaine non déclaré, `http://`, une adresse IP.
- Un champ de mot de passe.
- `onclick="…"`, `javascript:` et `document.write` : utilisez `addEventListener` et `textContent`.
- Un cadre ou une balise `<link>` créés par le code, une préconnexion, un script dans un SVG.
- WebRTC, les cookies, la position, la caméra en direct, le micro, les téléchargements et le choix de fichier (sauf une image, voir `photo`) : l'application les bloque.
- Plus de 5 Mo ou de 200 fichiers.

La vérification automatique attrape les erreurs courantes. **Elle ne remplace pas la relecture du code.**

## Avant d'accepter une pull request

- Lisez tout le code. Refusez ce qui est compressé ou illisible.
- Vérifiez à quoi sert chaque domaine et quelles données partent.
- Lancez l'outil avec `servir`.
- Refusez les changements dans `scripts/` ou `.github/` venant de quelqu'un d'autre, sauf si vous les comprenez.
