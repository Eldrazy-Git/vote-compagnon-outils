'use strict';
/* Durées et combustible. Aucun affichage ici. Les durées sont en vingtièmes de seconde (ticks). */

/** Durée de cuisson d'un objet dans l'appareil. */
const dureeObjet = (a) => Math.ceil(a.temps / (a.vitesse || 1));
/** Durée d'un combustible dans l'appareil, arrondie en dessous comme dans le jeu. */
const dureeCombustible = (a, c) => Math.floor(c.duree / a.vitesse);

/** Objets par appareil, du plus chargé au moins chargé : [{ appareils, objets }]. */
function repartition(nombre, appareils) {
  const base = Math.floor(nombre / appareils), reste = nombre % appareils;
  return [{ appareils: reste, objets: base + 1 }, { appareils: appareils - reste, objets: base }].filter((g) => g.appareils && g.objets);
}

/** Durée habituelle : celle de l'appareil le plus chargé. */
function duree(a, nombre, appareils) {
  const max = Math.ceil(nombre / appareils);
  return a.places ? Math.ceil(max / a.places) * a.temps : max * dureeObjet(a);
}

/**
 * Un appareil qui cuit [objets] objets à la suite, comme AbstractFurnaceBlockEntity.
 * À chaque nouveau combustible, le jeu recalcule la cuisson en cours et l'arrondit au-dessus : elle peut gagner un tick.
 */
function cuire(a, c, objets) {
  const t = dureeObjet(a), d = dureeCombustible(a, c);
  let reste = objets, fait = 0, combustible = 0, ticks = 0, feu = 0;
  while (reste) {
    combustible++;
    feu = d;
    if (fait) fait = Math.ceil(Math.fround(Math.fround(fait / t) * t));
    while (reste && feu) {
      const manque = Math.max(1, t - fait);
      if (feu < manque) { fait += feu; ticks += feu; feu = 0; } else { feu -= manque; ticks += manque; fait = 0; reste--; }
    }
  }
  return { combustible, ticks, feu };
}

/** Combustible pour chaque appareil et en tout ; perte : ce qui brûle pour rien, en nombre d'objets qu'on aurait pu cuire. */
function besoin(a, c, nombre, appareils) {
  let total = 0, brule = 0, ticks = 0;
  const groupes = repartition(nombre, appareils).map((g) => {
    const r = cuire(a, c, g.objets);
    total += r.combustible * g.appareils;
    brule += r.feu * g.appareils;
    ticks = Math.max(ticks, r.ticks);
    return { appareils: g.appareils, objets: g.objets, combustible: r.combustible };
  });
  return { combustible: c, groupes, total, ticks, perte: brule / dureeObjet(a) };
}

/** Du plus économique au moins économique : la plus petite perte, puis le moins d'objets à brûler. */
function comparer(a, combustibles, nombre, appareils) {
  return combustibles.map((c) => besoin(a, c, nombre, appareils)).sort((x, y) => x.perte - y.perte || x.total - y.total);
}
