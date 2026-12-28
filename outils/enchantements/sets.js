'use strict';
/* Sets « tout enchanté » d'un objet, calculés à partir de donnees.js : aucun affichage ici. */

/* Quand deux enchantements s'excluent, le premier de cette liste donne le set proposé en premier. Choix de l'outil. */
const PREFERES = ['sharpness', 'density', 'protection', 'depth_strider', 'fortune', 'loyalty', 'mending', 'multishot',
  'smite', 'breach', 'silk_touch', 'riptide', 'infinity', 'piercing', 'fire_protection', 'blast_protection', 'projectile_protection', 'frost_walker', 'bane_of_arthropods'];

/**
 * Toutes les façons de porter le plus d'enchantements possible : on ne peut plus rien ajouter à un set sans conflit.
 * Renvoie [{ ids, propres }] ; propres : ce qui distingue ce set des autres du même objet.
 */
function setsComplets(objet, enchantement) {
  const ids = objet.enchantements.filter((id) => !enchantement[id].malediction), trouves = [];
  const gene = (id, l) => enchantement[id].exclus.some((x) => l.indexOf(x) >= 0);
  (function suite(i, l) {
    if (i === ids.length) {
      if (l.length && ids.every((id) => l.indexOf(id) >= 0 || gene(id, l))) trouves.push(l);
      return;
    }
    if (!gene(ids[i], l)) suite(i + 1, l.concat(ids[i]));
    if (gene(ids[i], ids)) suite(i + 1, l);
  })(0, []);
  const rang = (id) => { const r = PREFERES.indexOf(id); return r < 0 ? PREFERES.length : r; };
  return trouves.map((l) => ({ ids: l, propres: l.filter((id) => !trouves.every((t) => t.indexOf(id) >= 0)).sort((a, b) => rang(a) - rang(b)) }))
    .sort((a, b) => a.propres.reduce((s, x, i) => s || rang(x) - rang(b.propres[i]), 0));
}
