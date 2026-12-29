'use strict';
/* Chunks à slimes de Minecraft Java 26.3, sans affichage.
   Source : code du jeu. Slime.checkSlimeSpawnRules, WorldgenRandom.seedSlimeChunk et WorldOptions.parseSeed. */

const Slimes = (() => {
  const SEL = 987234911n, MULT = 0x5DEECE66Dn, MASQUE = (1n << 48n) - 1n;

  /** La seed telle que le jeu la comprend : un nombre entier, sinon le code du texte. null si le champ est vide. */
  function lireSeed(texte) {
    const t = texte.trim();
    if (!t) return null;
    if (/^[+-]?\d+$/.test(t)) {
      const n = BigInt(t.replace('+', ''));
      if (n === BigInt.asIntN(64, n)) return n;
    }
    let code = 0;
    for (let i = 0; i < t.length; i++) code = (Math.imul(code, 31) + t.charCodeAt(i)) | 0;
    return BigInt(code);
  }

  /** Vrai si le chunk ([x], [z]) fait apparaître des slimes. Les débordements sur 32 bits sont ceux du jeu. */
  function estUn(seed, x, z) {
    const base = seed + BigInt(Math.imul(Math.imul(x, x), 4987142)) + BigInt(Math.imul(x, 5947611))
      + BigInt(Math.imul(z, z)) * 4392871n + BigInt(Math.imul(z, 389711));
    let etat = ((base ^ SEL) ^ MULT) & MASQUE;
    for (;;) {                      // java.util.Random.nextInt(10)
      etat = (etat * MULT + 11n) & MASQUE;
      const bits = Number(etat >> 17n), valeur = bits % 10;
      if (bits - valeur + 9 <= 0x7FFFFFFF) return valeur === 0;
    }
  }

  /** Les [nombre] chunks à slimes les plus proches du bloc ([bx], [bz]) : { x, z, distance } en blocs, jusqu'au milieu du chunk. */
  function proches(seed, bx, bz, nombre) {
    const cx = Math.floor(bx / 16), cz = Math.floor(bz / 16), trouves = [];
    for (let r = 0; r < 60; r++) {
      for (let x = cx - r; x <= cx + r; x++) for (let z = cz - r; z <= cz + r; z++) {
        if (Math.max(Math.abs(x - cx), Math.abs(z - cz)) !== r || !estUn(seed, x, z)) continue;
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
