# Outils Vote Compagnon

<!-- toolkit:projets-lies (section tenue à jour par Toolkit : ne pas la modifier à la main) -->
## Projets liés

« Outils Vote Compagnon » est lié à d'autres projets de l'utilisateur (même dossier `projets/`).
Avant une modification qui touche ce qu'ils partagent (format ou nom de fichiers, données,
API, ressources, versions…), lis le projet concerné et vérifie l'impact sur lui. Tu peux
lire leurs fichiers avec les chemins relatifs ci-dessous. Ne modifie un autre projet que si
l'utilisateur le demande ; sinon, dis-lui précisément ce qu'il faudra y changer, et dans
quel projet. Si tu découvres un lien qui n'est pas listé ici, signale-le-lui : les liens se
déclarent dans Toolkit (panneau du projet > « Projets liés »).

### Liens directs

- **Vote Compagnon** (`../vote-compagnon/`, application Android) — Application Android de rappels de vote pour les joueurs Minecraft : chacun ajoute ses propres sites de vote. Contient aussi un catalogue des items du jeu et des listes d'items.
  - Lien (déclaré par ce projet) : L'application télécharge index.json et les outils depuis ce dépôt ; le format et les règles de sécurité doivent rester identiques des deux côtés.

### Liens indirects (par l'intermédiaire d'autres projets)

- **Catalogue_tools** (`../catalogue-tools/`, script) — Utilitaire permettant la mise à jours des indexes, images et fichiers de recettes pour le Catalogue de l'application Vote Compagnon. — via Vote Compagnon
- **Policy** (`../policy/`, autre) — Politique de confidentialité publique de l'application Vote Compagnon, en français et en anglais (GitHub Pages). Son adresse est indiquée dans la fiche Play Store. — via Vote Compagnon
- **Seasonal_event** (`../seasonal-event/`, autre) — Contenu du décor saisonnier de l'application La Citadelle - Vote Compagnon : dates des événements, thèmes visuels et textures. L'application le télécharge depuis GitHub, sans mise à jour Play Store. — via Vote Compagnon
- **creative-tab-dumper** (`../creative-tab-dumper/`, projet Java (Gradle)) — Mod Fabric (Minecraft 26.3) qui exporte en JSON les items vanilla, leurs variantes, leurs onglets créatifs, leur taille de pile et leur durabilité, pour le catalogue de Catalogue_tools. — via Vote Compagnon → Catalogue_tools
<!-- /toolkit:projets-lies -->
