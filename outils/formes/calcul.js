'use strict';

/*
 * Calcul des formes, sans rien d'affichage.
 * Un bloc fait partie de la forme si son centre est à l'intérieur. Les positions sont mesurées
 * depuis le centre de la forme : au milieu d'un bloc si la dimension est impaire, entre deux si elle est paire.
 * x : largeur, z : profondeur, y : hauteur (couche 0 en bas).
 */

const MARGE = 1e-9;              // absorbe les arrondis, pour garder des formes symétriques
const RAYON_MINI = .75;          // une pointe garde toujours son bloc central (ou ses 2 ou 4 blocs)

const carre = (n) => n * n;
/** Au milieu de la forme : 1 bloc de large si la dimension est impaire, 2 si elle est paire. */
const auMilieu = (n) => Math.abs(n) <= .5;
const dansEllipse = (x, z, rx, rz) => carre(x / rx) + carre(z / rz) <= 1 + MARGE;

/** Côté plat en bas sans rotation. */
function dansPolygone(x, z, cotes, rayon, rotation) {
  const bord = rayon * Math.cos(Math.PI / cotes) + MARGE;
  for (let i = 0; i < cotes; i++) {
    const a = Math.PI / 2 + rotation + i * 2 * Math.PI / cotes;
    if (x * Math.cos(a) + z * Math.sin(a) > bord) return false;
  }
  return true;
}

/** Une branche vers le haut sans rotation. [creux] : rayon des creux, en part du rayon des pointes. */
function dansEtoile(x, z, branches, rayon, creux, rotation) {
  const secteur = 2 * Math.PI / branches, angle = Math.atan2(z, x) + Math.PI / 2 - rotation;
  const branche = Math.round(angle / secteur) * secteur, a = Math.abs(angle - branche);   // chaque branche est symétrique
  const d = Math.sqrt(x * x + z * z), px = d * Math.cos(a), pz = d * Math.sin(a);
  // L'arête centrale est toujours pleine : une pointe fine reste attachée
  const axe = Math.max(Math.abs(Math.cos(branche + rotation)), Math.abs(Math.sin(branche + rotation)));
  if (pz <= axe / 2 + MARGE && px <= rayon - .5 + MARGE) return true;
  const cx = rayon * creux * Math.cos(secteur / 2), cz = rayon * creux * Math.sin(secteur / 2);
  return (rayon - px) * cz - pz * (rayon - cx) >= -MARGE;
}

/** Dimensions et règle de chaque forme. dans(x, y, z) : y est le numéro de couche. */
const REGLES = {
  cercle: ({ d }) => ({ l: d, p: d, h: 1, dans: (x, y, z) => dansEllipse(x, z, d / 2, d / 2) }),
  ellipse: ({ l, p }) => ({ l, p, h: 1, dans: (x, y, z) => auMilieu(x) || auMilieu(z) || dansEllipse(x, z, l / 2, p / 2) }),
  polygone: ({ n, d, r }) => ({ l: d, p: d, h: 1, dans: (x, y, z) => dansPolygone(x, z, n, d / 2, r * Math.PI / 180) }),
  etoile: ({ n, d, c, r }) => ({ l: d, p: d, h: 1, dans: (x, y, z) => dansEtoile(x, z, n, d / 2, c / 100, r * Math.PI / 180) }),
  sphere: ({ d }) => REGLES.ellipsoide({ l: d, p: d, h: d }),
  ellipsoide: ({ l, p, h }) => ({
    // Les trois axes sont toujours pleins : une pointe très fine atteint quand même la dimension demandée
    l, p, h, dans: (x, y, z) => {
      const v = y + .5 - h / 2;
      return auMilieu(x) + auMilieu(z) + auMilieu(v) >= 2 || carre(x * 2 / l) + carre(z * 2 / p) + carre(v * 2 / h) <= 1 + MARGE;
    }
  }),
  // Le haut d'un ellipsoïde : un dôme de diamètre 11 et de hauteur 6 est la moitié d'une sphère de 11
  dome: ({ d, h }) => {
    const entier = d % 2 ? 2 * h - 1 : 2 * h, e = REGLES.ellipsoide({ l: d, p: d, h: entier });
    return { l: d, p: d, h, dans: (x, y, z) => e.dans(x, y + entier - h, z) };
  },
  cylindre: ({ d, h }) => ({ l: d, p: d, h, dans: (x, y, z) => dansEllipse(x, z, d / 2, d / 2) }),
  cone: ({ d, h }) => ({
    l: d, p: d, h, dans: (x, y, z) => { const r = Math.max(d / 2 * (h - y) / h, Math.min(RAYON_MINI, d / 2)); return dansEllipse(x, z, r, r); }
  }),
  pyramide: ({ l, p, h }) => ({
    l, p, h, dans: (x, y, z) => {
      const part = (h - y) / h;
      return Math.abs(x) <= Math.max(l / 2 * part, RAYON_MINI) + MARGE && Math.abs(z) <= Math.max(p / 2 * part, RAYON_MINI) + MARGE;
    }
  }),
  // e : épaisseur de l'anneau, d : diamètre extérieur
  tore: ({ d, e }) => ({
    l: d, p: d, h: e, dans: (x, y, z) => carre(Math.sqrt(x * x + z * z) - (d - e) / 2) + carre(y + .5 - e / 2) <= carre(e / 2) + MARGE
  })
};

const PLATES = ['cercle', 'ellipse', 'polygone', 'etoile'];
/** Faces plates, qu'une forme creuse peut laisser ouvertes. */
const FACES = { dome: { bas: true }, cone: { bas: true }, pyramide: { bas: true }, cylindre: { bas: true, haut: true } };

/**
 * Renvoie { l, p, h, blocs, parCouche, total }. blocs[(y * p + z) * l + x] vaut 1 pour un bloc à poser.
 * [creuse] : ne garde que les blocs à [epaisseur] ou moins de l'extérieur.
 * [ouverte] : les faces plates d'une forme creuse ne sont pas bouchées.
 */
function calculer(forme, dimensions, creuse, epaisseur, ouverte) {
  const { l, p, h, dans } = REGLES[forme](dimensions);
  let blocs = new Uint8Array(l * p * h);
  for (let y = 0, i = 0; y < h; y++) for (let z = 0; z < p; z++) for (let x = 0; x < l; x++, i++) {
    if (dans(x + .5 - l / 2, y, z + .5 - p / 2)) blocs[i] = 1;
  }
  if (creuse) {
    // Une forme plate n'a ni dessus ni dessous
    const faces = PLATES.includes(forme) ? { bas: true, haut: true } : (ouverte && FACES[forme]) || {};
    blocs = evider(blocs, l, p, h, epaisseur, faces);
  }
  const parCouche = [];
  let total = 0;
  for (let y = 0; y < h; y++) {
    let n = 0;
    for (let i = y * l * p; i < (y + 1) * l * p; i++) n += blocs[i];
    parCouche.push(n);
    total += n;
  }
  return { l, p, h, blocs, parCouche, total };
}

/**
 * Garde les blocs dont un vide est à [e] ou moins (distance en ligne droite). Avec 1, chaque bloc
 * gardé touche le vide par une face : la paroi est la plus fine possible, sans trou.
 * La distance est cherchée un axe après l'autre, ce qui reste rapide pour de grandes formes.
 */
function evider(plein, l, p, h, e, ouvertures) {
  const loin = carre(e + 1), surface = l * p;
  const enX = new Uint16Array(plein.length), enZ = new Uint16Array(plein.length), reste = new Uint8Array(plein.length);
  for (let i = 0; i < plein.length; i += l) {
    let d = 0;
    for (let x = 0; x < l; x++) { d = plein[i + x] ? Math.min(d + 1, e + 1) : 0; enX[i + x] = d; }
    d = 0;
    for (let x = l - 1; x >= 0; x--) { d = plein[i + x] ? Math.min(d + 1, e + 1) : 0; enX[i + x] = carre(Math.min(d, enX[i + x])); }
  }
  for (let y = 0, i = 0; y < h; y++) for (let z = 0; z < p; z++) for (let x = 0; x < l; x++, i++) {
    if (!plein[i]) continue;
    let m = enX[i];
    for (let k = 1; k <= e && k * k < m; k++) {
      m = Math.min(m, k * k + (z >= k ? enX[i - k * l] : 0), k * k + (z + k < p ? enX[i + k * l] : 0));
    }
    enZ[i] = m;
  }
  for (let y = 0, i = 0; y < h; y++) for (let s = 0; s < surface; s++, i++) {
    if (!plein[i]) continue;
    let m = enZ[i];
    for (let k = 1; k <= e && k * k < m; k++) {
      const dessous = y >= k ? enZ[i - k * surface] : ouvertures.bas ? loin : 0;
      const dessus = y + k < h ? enZ[i + k * surface] : ouvertures.haut ? loin : 0;
      m = Math.min(m, k * k + dessous, k * k + dessus);
    }
    if (m <= e * e) reste[i] = 1;
  }
  return reste;
}
