'use strict';
/* Lecture des répartitions. Aucun affichage ici. Une zone : { biomes, noms, mini, maxi, depuis, parts }. */

const SURFACE = 62;               // niveau de la mer : au-dessus, il n'y a de la roche que dans le relief
const PRESQUE = 0.95;             // part du maximum jugée « presque aussi bonne »

/** Blocs de minerai pour 100 000 blocs à la hauteur [y]. */
const part = (zone, y) => zone.parts[y - zone.depuis] || 0;

/** Meilleure hauteur jusqu'à [plafond], avec les hauteurs voisines presque aussi bonnes ; null s'il n'y a rien. */
function meilleure(zone, plafond) {
  let y = null;
  zone.parts.forEach((p, i) => { if (zone.depuis + i <= plafond && p > 0 && (y === null || p > part(zone, y))) y = zone.depuis + i; });
  if (y === null) return null;
  const seuil = part(zone, y) * PRESQUE;
  let de = y, a = y;
  while (part(zone, de - 1) >= seuil) de--;
  while (a < plafond && part(zone, a + 1) >= seuil) a++;
  return { y, de, a, part: part(zone, y) };
}

/** Zone d'un minerai dans un biome ; sans biome, ou s'il n'a rien de particulier, la zone générale. */
function zoneDe(minerai, biome) {
  return minerai.zones.find((z) => z.biomes.indexOf(biome) >= 0) || minerai.zones.find((z) => !z.biomes.length) || null;
}

/** Minerais présents à la hauteur [y], du plus fréquent au plus rare. */
function classement(minerais, monde, biome, y) {
  return minerais.filter((m) => m.monde === monde).map((m) => {
    const z = zoneDe(m, biome);
    return { minerai: m, part: z ? part(z, y) : 0 };
  }).filter((x) => x.part > 0).sort((a, b) => b.part - a.part);
}

/** Les groupes de biomes particuliers d'une dimension : [{ biomes, noms }]. */
function particuliers(minerais, monde) {
  const vus = {}, liste = [];
  minerais.filter((m) => m.monde === monde).forEach((m) => m.zones.forEach((z) => {
    const cle = z.biomes.join();
    if (!cle || vus[cle]) return;
    vus[cle] = true;
    liste.push({ biomes: z.biomes, noms: z.noms });
  }));
  return liste;
}
