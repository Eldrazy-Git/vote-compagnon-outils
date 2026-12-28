'use strict';
/* Chemins de préparation et quantités. Aucun affichage ici.
   [recettes] est le contenu de /catalogue/recettes.json. */

const DEPART = 'potion.water';
const FIOLES = 3;                 // l'alambic a trois places
/* Ingrédients plus longs à trouver : à longueur égale, une recette qui s'en passe est proposée d'abord. Choix de l'outil. */
const RARES = ['rabbit_foot', 'glistering_melon_slice', 'ghast_tear', 'phantom_membrane', 'turtle_helmet', 'magma_cream'];

/** Recettes d'alambic de [id] : [{ de, ingredients }]. */
function preparations(recettes, id) {
  return (recettes.hasOwnProperty(id) ? recettes[id] : [])
    .filter((r) => r.type === 'alambic' && r.grille && r.grille[0] && r.grille[3])
    .map((r) => ({ de: r.grille[0][0], ingredients: r.grille[3] }));
}

/** Nombre d'étapes depuis la fiole d'eau, pour chaque potion qu'on peut préparer. */
function distances(recettes) {
  const suites = {}, d = {};
  Object.keys(recettes).forEach((id) => preparations(recettes, id).forEach((p) => { (suites[p.de] = suites[p.de] || []).push(id); }));
  d[DEPART] = 0;
  const file = [DEPART];
  for (let i = 0; i < file.length; i++) {
    (suites[file[i]] || []).forEach((id) => { if (!d.hasOwnProperty(id)) { d[id] = d[file[i]] + 1; file.push(id); } });
  }
  return d;
}

/** Plus l'ordre est grand, plus il ressemble à l'usage : poudre à canon et souffle à la fin, redstone et lumière juste avant. */
function usage(chemin) {
  return chemin.reduce((s, e, i) => {
    const x = e.ingredients[0];
    return s + i * (x === 'gunpowder' || x === 'dragon_breath' ? 10 : x === 'redstone' || x === 'glowstone_dust' ? 1 : 0);
  }, 0);
}

/**
 * Les recettes les plus courtes de [id], une par ensemble d'ingrédients.
 * Une recette est la liste de ses étapes : { ingredients, donne }.
 */
function chemins(recettes, d, id) {
  if (!d.hasOwnProperty(id)) return [];
  const parIngredients = {};
  (function remonter(x, suite) {
    if (x === DEPART) {
      const cle = suite.map((e) => e.ingredients[0]).sort().join(' ');
      if (!parIngredients[cle] || usage(suite) > usage(parIngredients[cle])) parIngredients[cle] = suite;
      return;
    }
    preparations(recettes, x).forEach((p) => { if (d[p.de] === d[x] - 1) remonter(p.de, [{ ingredients: p.ingredients, donne: x }].concat(suite)); });
  })(id, []);
  const rares = (c) => c.filter((e) => RARES.indexOf(e.ingredients[0]) >= 0).length;
  return Object.keys(parIngredients).sort().map((k) => parIngredients[k]).sort((a, b) => rares(a) - rares(b));
}

/** Tout ce qu'il faut pour obtenir au moins [quantite] potions avec un seul alambic. */
function besoins(chemin, quantite) {
  const tours = Math.ceil(quantite / FIOLES), ingredients = [];
  chemin.forEach((e) => {
    const deja = ingredients.find((x) => x.ids[0] === e.ingredients[0]);
    if (deja) deja.nombre += tours; else ingredients.push({ ids: e.ingredients, nombre: tours });
  });
  const cuissons = tours * chemin.length;
  return { tours, fioles: tours * FIOLES, ingredients, blaze: Math.ceil(cuissons / UTILISATIONS), secondes: cuissons * TEMPS / 20 };
}

/** Effets d'une potion : [{ nom, niveau, secondes }] ; secondes vaut 0 pour un effet immédiat. */
function effets(genre, sorte) {
  return (EFFETS.hasOwnProperty(genre) ? EFFETS[genre] : []).map((e) => ({
    nom: e[0], niveau: e[2] + 1,
    secondes: e[1] === 1 ? 0 : Math.floor(Math.floor(e[1] * (sorte === 'lingering_potion' ? PART_PERSISTANTE : 1)) / 20),
  }));
}
