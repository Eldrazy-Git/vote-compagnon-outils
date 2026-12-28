'use strict';

/*
 * Ordre de fusion à l'enclume, sans rien d'affichage. Règles d'AnvilMenu.createResult :
 *   coût = pénalité de gauche + pénalité de droite + valeur des enchantements de droite
 *   valeur d'un enchantement sur un livre = max(1, moitié de « cout » arrondie en dessous) x niveau
 *   pénalité = 2^travaux - 1 ; le résultat a un travail de plus que le plus travaillé des deux
 *   en survie, une étape de 40 niveaux ou plus est refusée : « Trop cher ! »
 */

const TROP_CHER = 40;
const penalite = (travaux) => Math.pow(2, travaux) - 1;
const valeur = (enchantement, niveau) => Math.max(1, Math.floor(enchantement.cout / 2)) * niveau;

/**
 * [valeurs] : valeur de chaque livre. Renvoie { total, possible, etapes }, au total de niveaux le plus bas.
 * Une étape : { gauche, droite, cout }. gauche et droite : { objet, livres: [indices], etape } où [etape] est
 * l'indice de l'étape qui a produit la pièce, ou -1 si elle est d'origine.
 * possible est faux si aucun ordre n'évite « Trop cher ! » : c'est alors le moins cher, étapes refusées comprises.
 */
function meilleurOrdre(valeurs) {
  if (!valeurs.length) return { total: 0, possible: true, etapes: [] };
  const permis = chercher(valeurs, TROP_CHER);
  return Object.assign({ possible: Boolean(permis) }, permis || chercher(valeurs, Infinity));
}

/**
 * Essaie tous les regroupements. Un ensemble de pièces est un nombre binaire : bit 0 pour l'objet, puis un par livre.
 * Pour chaque ensemble, on garde le moins cher selon le nombre de travaux, car il pèse sur les étapes suivantes.
 */
function chercher(valeurs, limite) {
  const tout = (1 << (valeurs.length + 1)) - 1, somme = [0], choix = [[]];
  for (let e = 1; e <= tout; e++) {
    const bit = e & -e;
    somme[e] = somme[e ^ bit] + (bit === 1 ? 0 : valeurs[Math.log2(bit) - 1]);
    if (bit === e) { choix[e] = [{ travaux: 0, total: 0 }]; continue; }
    const parTravaux = [];
    for (let d = (e - 1) & e; d; d = (d - 1) & e) {
      if (d & 1) continue;                       // l'objet est toujours à gauche
      const g = e ^ d;
      choix[g].forEach((a) => choix[d].forEach((b) => {
        const cout = penalite(a.travaux) + penalite(b.travaux) + somme[d], total = a.total + b.total + cout;
        const travaux = Math.max(a.travaux, b.travaux) + 1, connu = parTravaux[travaux];
        if (cout < limite && (!connu || total < connu.total)) parTravaux[travaux] = { travaux, total, cout, g, d, a, b };
      }));
    }
    // Plus de travaux ne vaut la peine que si c'est moins cher
    let bas = Infinity;
    choix[e] = parTravaux.filter((c) => { if (c.total >= bas) return false; bas = c.total; return true; });
  }
  if (!choix[tout].length) return null;

  const etapes = [];
  const piece = (ensemble, c) => {
    const p = { objet: Boolean(ensemble & 1), livres: valeurs.map((v, i) => i).filter((i) => ensemble & (2 << i)), etape: -1 };
    if (c.a) {
      const gauche = piece(c.g, c.a), droite = piece(c.d, c.b);
      p.etape = etapes.push({ gauche, droite, cout: c.cout }) - 1;
    }
    return p;
  };
  const fin = choix[tout].reduce((x, y) => (y.total < x.total ? y : x));
  piece(tout, fin);
  return { total: fin.total, etapes };
}
