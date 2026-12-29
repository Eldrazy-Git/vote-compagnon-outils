'use strict';
/* Chunks à slimes, sans affichage.
   Java : code du jeu 26.3 (Slime.checkSlimeSpawnRules, WorldgenRandom.seedSlimeChunk, WorldOptions.parseSeed). La règle ne change
   pas d'une version à l'autre : mêmes constantes dans 1.21.5, 1.21.11, 26.2 et 26.3, et une seule règle pour toutes les versions
   dans la bibliothèque cubiomes (finders.h, isSlimeChunk).
   Bedrock : la seed ne compte pas. Règle retrouvée dans le code du jeu par @protolambda et @jocopa3 (MCPE 0.15.0),
   la même que dans la bibliothèque rbedrock. */

const Slimes = (() => {
  const SEL = 987234911n, MULT = 0x5DEECE66Dn, MASQUE = (1n << 48n) - 1n;

  /** La seed telle que le jeu la comprend : un nombre entier, sinon le code du texte. null si le champ est vide. */
  function lireSeed(texte) {
    // « Seed: [123] » recopié du jeu, ou un vrai signe moins : on garde le nombre
    const copie = /^(?:(?:seed|graine)\s*:)?\s*\[?\s*([+\-\u2212]?\d+)\s*\]?$/i.exec(texte.trim()), t = copie ? copie[1].replace('\u2212', '-') : texte.trim();
    if (!t) return null;
    if (/^[+-]?\d+$/.test(t)) {
      const n = BigInt(t.replace('+', ''));
      if (n === BigInt.asIntN(64, n)) return n;
    }
    let code = 0;
    for (let i = 0; i < t.length; i++) code = (Math.imul(code, 31) + t.charCodeAt(i)) | 0;
    return BigInt(code);
  }

  /** Bedrock : premier nombre du Mersenne Twister (MT19937) lancé avec la position du chunk, divisible par 10. */
  const mt = new Uint32Array(398);
  function estUnBedrock(x, z) {
    mt[0] = Math.imul(x, 0x1f1f1f1f) ^ z;
    for (let i = 1; i < 398; i++) mt[i] = Math.imul(1812433253, mt[i - 1] ^ (mt[i - 1] >>> 30)) + i;
    const y = (mt[0] & 0x80000000) | (mt[1] & 0x7fffffff);
    let n = mt[397] ^ (y >>> 1) ^ (y & 1 ? 0x9908b0df : 0);
    n ^= n >>> 11;
    n ^= (n << 7) & 0x9d2c5680;
    n ^= (n << 15) & 0xefc60000;
    n ^= n >>> 18;
    return (n >>> 0) % 10 === 0;
  }

  /** Java : vrai si le chunk ([x], [z]) fait apparaître des slimes. Les débordements sur 32 bits sont ceux du jeu. */
  function estUnJava(seed, x, z) {
    const base = seed + BigInt(Math.imul(Math.imul(x, x), 4987142)) + BigInt(Math.imul(x, 5947611))
      + BigInt(Math.imul(z, z)) * 4392871n + BigInt(Math.imul(z, 389711));
    let etat = ((base ^ SEL) ^ MULT) & MASQUE;
    for (;;) {                      // java.util.Random.nextInt(10)
      etat = (etat * MULT + 11n) & MASQUE;
      const bits = Number(etat >> 17n), valeur = bits % 10;
      if (bits - valeur + 9 <= 0x7FFFFFFF) return valeur === 0;
    }
  }

  const estUn = (edition, seed, x, z) => (edition === 'bedrock' ? estUnBedrock(x, z) : estUnJava(seed, x, z));

  /** Les [nombre] chunks à slimes les plus proches du bloc ([bx], [bz]) : { x, z, distance } en blocs, jusqu'au milieu du chunk. */
  function proches(edition, seed, bx, bz, nombre) {
    const cx = Math.floor(bx / 16), cz = Math.floor(bz / 16), trouves = [];
    for (let r = 0; r < 60; r++) {
      for (let x = cx - r; x <= cx + r; x++) for (let z = cz - r; z <= cz + r; z++) {
        if (Math.max(Math.abs(x - cx), Math.abs(z - cz)) !== r || !estUn(edition, seed, x, z)) continue;
        trouves.push({ x, z, distance: Math.hypot(x * 16 + 8 - bx, z * 16 + 8 - bz) });
      }
      trouves.sort((a, b) => a.distance - b.distance);
      // Au-delà de cet anneau, tout est à plus de r × 16 blocs environ
      if (trouves.length >= nombre && trouves[nombre - 1].distance <= r * 16 - 8) break;
    }
    return trouves.slice(0, nombre);
  }
  return { lireSeed, estUn, proches };
})();
