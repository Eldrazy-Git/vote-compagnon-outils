'use strict';
/* Couleurs, palettes et teinture du cuir. Aucun affichage ici.
   Une couleur est [rouge, vert, bleu] de 0 à 255. Les écarts se mesurent dans l'espace OKLab, proche de ce que voit l'œil
   (formules publiées par Björn Ottosson). */

const LINEAIRE = [];
for (let i = 0; i < 256; i++) LINEAIRE[i] = i / 255 <= 0.04045 ? i / 255 / 12.92 : Math.pow((i / 255 + 0.055) / 1.055, 2.4);
const depuisLineaire = (x) => 255 * (x <= 0.0031308 ? 12.92 * x : 1.055 * Math.pow(x, 1 / 2.4) - 0.055);

/** Couleur en lumière linéaire (0 à 1) vers OKLab [clarté, a, b]. */
function labLineaire(r, v, b) {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * v + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * v + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * v + 0.6299787005 * b);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}
const versLab = (c) => labLineaire(LINEAIRE[c[0]], LINEAIRE[c[1]], LINEAIRE[c[2]]);

const ecart = (a, b) => Math.sqrt((a[0] - b[0]) * (a[0] - b[0]) + (a[1] - b[1]) * (a[1] - b[1]) + (a[2] - b[2]) * (a[2] - b[2]));

const enHexa = (c) => '#' + c.map((x) => (x < 16 ? '0' : '') + x.toString(16)).join('').toUpperCase();
function depuisHexa(t) {
  const m = /^\s*#?([0-9a-f]{6})\s*$/i.exec(t);
  return m && [0, 2, 4].map((i) => parseInt(m[1].substr(i, 2), 16));
}

/** Teinte (0 à 360), saturation et luminosité (0 à 100), pour les trois curseurs. */
function versTsl(c) {
  const r = c[0] / 255, v = c[1] / 255, b = c[2] / 255, max = Math.max(r, v, b), min = Math.min(r, v, b), d = max - min, l = (max + min) / 2;
  const t = !d ? 0 : max === r ? ((v - b) / d + 6) % 6 : max === v ? (b - r) / d + 2 : (r - v) / d + 4;
  return [t * 60, d ? 100 * d / (1 - Math.abs(2 * l - 1)) : 0, 100 * l];
}
function depuisTsl(t, s, l) {
  const a = s / 100 * Math.min(l / 100, 1 - l / 100);
  return [0, 8, 4].map((n) => {
    const k = (n + t / 30) % 12;
    return Math.round(255 * (l / 100 - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))));
  });
}

/* ---------- Couleur d'une image du catalogue ---------- */

/* Les cubes y sont dessinés en relief : le jeu assombrit chaque face. On rend sa vraie clarté à chacune.
   Rapports mesurés entre ces images et les textures du jeu : dessus 0,95, gauche 0,65, droite 0,40. */
const DESSUS = 0.95, GAUCHE = 0.65, DROITE = 0.4, MOYENNE = (DESSUS + GAUCHE + DROITE) / 3;

/** Couleur moyenne des pixels visibles, puis leur variété (0 : bloc uni) en millièmes. [pixels] : rouge, vert, bleu, opacité ; image carrée de [cote] pixels. */
function couleurImage(pixels, cote, forme) {
  let r = 0, v = 0, b = 0, poids = 0, carres = 0;
  const somme = [0, 0, 0];
  for (let y = 0, i = 0; y < cote; y++) {
    for (let x = 0; x < cote; x++, i += 4) {
      const p = pixels[i + 3];
      if (p < 26) continue;                       // transparent
      let f = 1;
      if (forme === 'relief') f = MOYENNE;
      if (forme === 'plein') {
        const u = (x + 0.5) * 256 / cote - 128, w = (y + 0.5) * 256 / cote - 65;
        f = Math.abs(u) / 113 + Math.abs(w) / 63 <= 1 ? DESSUS : u < 0 ? GAUCHE : DROITE;
      }
      const c = [0, 1, 2].map((k) => LINEAIRE[Math.min(255, Math.round(pixels[i + k] / f))]), l = labLineaire(c[0], c[1], c[2]);
      r += p * c[0];
      v += p * c[1];
      b += p * c[2];
      poids += p;
      for (let k = 0; k < 3; k++) { somme[k] += p * l[k]; carres += p * l[k] * l[k]; }
    }
  }
  if (!poids) return null;
  const variete = Math.sqrt(Math.max(0, carres / poids - somme.reduce((t, x) => t + x * x / poids / poids, 0)));
  return [r, v, b].map((x) => Math.round(depuisLineaire(x / poids))).concat(Math.round(variete * 1000));
}

/* ---------- Blocs proches, palettes, dégradé. Un bloc : { id, lab, variete } ---------- */

/** Les blocs du plus proche au plus éloigné de la couleur [lab]. */
function proches(blocs, lab, sauf) {
  return blocs.filter((b) => b.id !== sauf).map((b) => ({ bloc: b, ecart: ecart(b.lab, lab) })).sort((a, b) => a.ecart - b.ecart);
}

const POIDS_VARIETE = 0.5;    // dans une palette, un bloc uni passe avant un bloc bariolé de même couleur moyenne

/** Un bloc différent pour chaque couleur visée : les couples les plus proches sont servis d'abord. [permis] : filtre de blocs par couleur visée. */
function repartir(blocs, cibles, pris, permis) {
  const couples = [], resultat = cibles.map(() => null), utilises = {};
  pris.forEach((id) => { utilises[id] = true; });
  const note = (p) => p.ecart + POIDS_VARIETE * (p.bloc.variete || 0);
  cibles.forEach((c, i) => proches(permis ? blocs.filter(permis(c)) : blocs, c).sort((a, b) => note(a) - note(b)).slice(0, cibles.length + pris.length)
    .forEach((p) => couples.push({ i, p })));
  couples.sort((a, b) => note(a.p) - note(b.p)).forEach((c) => {
    if (resultat[c.i] || utilises[c.p.bloc.id]) return;
    resultat[c.i] = c.p.bloc;
    utilises[c.p.bloc.id] = true;
  });
  return resultat.filter(Boolean);
}

const GRIS = 0.03;    // en dessous, la couleur est trop grise pour avoir une teinte
const tourner = (lab, degres, clarte) => {
  const c = Math.cos(degres * Math.PI / 180), s = Math.sin(degres * Math.PI / 180);
  return [Math.max(0.12, Math.min(0.98, lab[0] + (clarte || 0))), lab[1] * c - lab[2] * s, lab[1] * s + lab[2] * c];
};

const vivacite = (lab) => Math.hypot(lab[1], lab[2]);
/** Écart entre deux teintes, de 0 à 180 degrés. */
function ecartTeinte(a, b) {
  const d = Math.abs(Math.atan2(a[2], a[1]) - Math.atan2(b[2], b[1])) * 180 / Math.PI;
  return d > 180 ? 360 - d : d;
}
/**
 * Une autre teinte doit se voir : une couleur terne est ravivée avant d'être tournée, et les blocs gris ou d'une autre
 * teinte sont écartés. Sans cela, le bloc « le plus proche » de la couleur opposée est souvent un gris ou un ton voisin du départ.
 */
const VIVE = 0.1, TEINTE_PROCHE = 30;
const raviver = (lab) => { const k = Math.max(1, VIVE / vivacite(lab)); return [lab[0], lab[1] * k, lab[2] * k]; };
const memeTeinte = (cible) => (b) => vivacite(b.lab) >= 0.05 && ecartTeinte(b.lab, cible) <= TEINTE_PROCHE;

/** Palettes autour d'une couleur. [depart] : bloc de départ, ou null si l'on part d'une couleur. */
function palettes(blocs, lab, depart) {
  const premier = depart || (proches(blocs, lab)[0] || {}).bloc;
  if (!premier) return [];
  const liste = [{ nom: 'Ton sur ton', aide: 'La même couleur, du plus foncé au plus clair.', cibles: [-0.24, -0.12, 0.12, 0.24].map((c) => tourner(lab, 0, c)), trier: true }];
  if (vivacite(lab) >= GRIS) {
    const vif = raviver(lab);
    liste.push({ nom: 'Couleurs voisines', aide: 'Un ensemble doux, sans contraste.', cibles: [-60, -30, 30, 60].map((d) => tourner(lab, d)) });
    liste.push({ nom: 'Couleur opposée', aide: 'Un contraste fort, pour faire ressortir un détail.', cibles: [0, -0.16, 0.16].map((c) => tourner(vif, 180, c)), permis: memeTeinte });
    liste.push({ nom: 'Trois couleurs', aide: 'Trois couleurs réparties également.', cibles: [tourner(vif, 120), tourner(vif, 240)], permis: memeTeinte });
  }
  return liste.map((p) => {
    const choisis = [premier].concat(repartir(blocs, p.cibles, [premier.id], p.permis));
    if (p.trier) choisis.sort((a, b) => a.lab[0] - b.lab[0]);
    return { nom: p.nom, aide: p.aide, blocs: choisis };
  });
}

/** [nombre] blocs différents, de [a] à [b] compris. Un bout est un bloc, ou { lab } pour une couleur : le bloc le plus proche la remplace. */
function degrade(blocs, a, b, nombre) {
  const cibles = [], debut = a.id ? 1 : 0, fin = b.id ? nombre - 1 : nombre;
  for (let i = debut; i < fin; i++) cibles.push(a.lab.map((x, k) => x + (b.lab[k] - x) * i / (nombre - 1)));
  const milieu = repartir(blocs, cibles, [a.id, b.id].filter(Boolean));
  return (a.id ? [a] : []).concat(milieu, b.id ? [b] : []);
}

/* ---------- Teinture du cuir ---------- */

const MAX_COLORANTS = 8;                          // l'établi a 9 cases, dont une pour l'objet

/** Couleur obtenue en mettant tous les colorants d'un coup sur un cuir jamais teint : DyedItemColor.applyDyes. */
function teindre(colorants) {
  const n = colorants.length;
  let r = 0, v = 0, b = 0, force = 0;
  colorants.forEach((c) => { r += c[0]; v += c[1]; b += c[2]; force += Math.max(c[0], c[1], c[2]); });
  return melange(r, v, b, force, n);
}
const f32 = Math.fround;                          // le jeu calcule en nombres à virgule courts
function melange(r, v, b, force, n) {
  r = r / n | 0; v = v / n | 0; b = b / n | 0;
  const moyenne = f32(force / n), max = Math.max(r, v, b);
  return [f32(f32(r * moyenne) / max) | 0, f32(f32(v * moyenne) / max) | 0, f32(f32(b * moyenne) / max) | 0];
}

/**
 * Essaie tous les mélanges de 1 à 8 colorants (735 470) et garde le plus proche ; à égalité, le moins de colorants.
 * Le travail est coupé en morceaux : appeler [avancer] jusqu'à ce que [fini] soit vrai.
 */
function rechercheCuir(couleurs, voulue) {
  const lab = versLab(voulue), nombre = couleurs.length, choix = [];
  const etat = { fini: false, part: 0, ecart: Infinity, choix: null, couleur: null, essais: 0 };
  function essayer(debut, r, v, b, force) {
    const n = choix.length;
    if (n) {
      const c = melange(r, v, b, force, n), l = versLab(c), e = ecart(l, lab);
      etat.essais++;
      if (e < etat.ecart - 1e-9 || (e < etat.ecart + 1e-9 && n < etat.choix.length)) { etat.ecart = e; etat.choix = choix.slice(); etat.couleur = c; }
    }
    if (n === MAX_COLORANTS) return;
    for (let i = debut; i < nombre; i++) {
      const c = couleurs[i];
      choix.push(i);
      essayer(i, r + c[0], v + c[1], b + c[2], force + Math.max(c[0], c[1], c[2]));
      choix.pop();
    }
  }
  // Un morceau par couple de premiers colorants, plus un pour chaque colorant seul
  const morceaux = [];
  for (let i = 0; i < nombre; i++) { morceaux.push([i]); for (let j = i; j < nombre; j++) morceaux.push([i, j]); }
  let fait = 0;
  etat.avancer = () => {
    const m = morceaux[fait++];
    let r = 0, v = 0, b = 0, force = 0;
    m.forEach((i) => { const c = couleurs[i]; choix.push(i); r += c[0]; v += c[1]; b += c[2]; force += Math.max(c[0], c[1], c[2]); });
    if (m.length === 1) {
      const c = melange(r, v, b, force, 1), e = ecart(versLab(c), lab);
      etat.essais++;
      if (e < etat.ecart + 1e-9) { etat.ecart = e; etat.choix = choix.slice(); etat.couleur = c; }
    } else essayer(m[1], r, v, b, force);
    choix.length = 0;
    etat.part = fait / morceaux.length;
    etat.fini = fait === morceaux.length;
  };
  return etat;
}
