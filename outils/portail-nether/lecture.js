'use strict';
/* Lecture d'une seed écrite avec la police de Minecraft, sur une photo ou une capture. Tout se passe dans l'outil.
   Dessins des chiffres : textures/font/ascii.png de Minecraft Java 26.3, 5 pixels de large et 7 de haut. */

const Lecture = (() => {
  const DESSINS = {
    0: '.###.#...##..###.#.###..##...#.###.', 1: '..#...##....#....#....#....#..#####', 2: '.###.#...#....#..##..#...#...######',
    3: '.###.#...#....#..##.....##...#.###.', 4: '...##..#.#.#..##...######....#....#', 5: '######....####.....#....##...#.###.',
    6: '..##..#...#....####.#...##...#.###.', 7: '######...#....#...#...#....#....#..', 8: '.###.#...##...#.###.#...##...#.###.',
    9: '.###.#...##...#.####....#...#..##..'
  };
  const MODELES = Object.keys(DESSINS).map((c) => ({ c, points: DESSINS[c].split('').map((x) => (x === '#' ? 1 : 0)) }));
  const SEUIL = 0.72, LONGUEUR = 20;

  /** Taches de pixels allumés qui se touchent, y compris en diagonale : { x0, y0, x1, y1, n }. */
  function taches(allume, l, h) {
    const vu = new Uint8Array(l * h), pile = [], liste = [];
    for (let d = 0; d < l * h; d++) {
      if (!allume[d] || vu[d]) continue;
      const t = { x0: l, y0: h, x1: 0, y1: 0, n: 0 };
      vu[d] = 1;
      pile.push(d);
      while (pile.length) {
        const i = pile.pop(), x = i % l, y = (i - x) / l;
        t.n++;
        if (x < t.x0) t.x0 = x;
        if (x > t.x1) t.x1 = x;
        if (y < t.y0) t.y0 = y;
        if (y > t.y1) t.y1 = y;
        for (let b = Math.max(0, y - 1); b <= Math.min(h - 1, y + 1); b++) for (let a = Math.max(0, x - 1); a <= Math.min(l - 1, x + 1); a++) {
          const j = b * l + a;
          if (allume[j] && !vu[j]) { vu[j] = 1; pile.push(j); }
        }
      }
      liste.push(t);
    }
    return liste;
  }

  /** Le chiffre le plus ressemblant dans un cadre : { c, note } ; note de 0 à 1. */
  function reconnaitre(allume, l, x0, y0, x1, y1) {
    const cases = [];
    for (let j = 0; j < 7; j++) for (let i = 0; i < 5; i++) {
      const xa = x0 + (x1 - x0) * i / 5, xb = x0 + (x1 - x0) * (i + 1) / 5, ya = y0 + (y1 - y0) * j / 7, yb = y0 + (y1 - y0) * (j + 1) / 7;
      let s = 0, n = 0;
      for (let y = Math.floor(ya); y < Math.max(Math.floor(ya) + 1, Math.round(yb)); y++) for (let x = Math.floor(xa); x < Math.max(Math.floor(xa) + 1, Math.round(xb)); x++) { s += allume[y * l + x]; n++; }
      cases.push(s / n);
    }
    let meilleur = { c: '', note: 0 };
    MODELES.forEach((m) => {
      const note = 1 - m.points.reduce((s, p, i) => s + Math.abs(p - cases[i]), 0) / 35;
      if (note > meilleur.note) meilleur = { c: m.c, note };
    });
    return meilleur;
  }

  /** La meilleure suite de chiffres d'une image déjà séparée en allumé et éteint. */
  function lireImage(allume, l, h) {
    const toutes = taches(allume, l, h).filter((t) => t.n >= 4);
    let meilleure = { texte: '', note: 0 };
    // Chaque hauteur de tache est essayée comme hauteur d'un chiffre
    const hauteurs = toutes.map((t) => t.y1 - t.y0 + 1).filter((x) => x >= 7).sort((a, b) => a - b).filter((x, i, a) => !i || x > a[i - 1] * 1.08);
    hauteurs.slice(-12).forEach((haut) => {
      const u = haut / 7, signes = [];
      toutes.forEach((t) => {
        const large = t.x1 - t.x0 + 1, hh = t.y1 - t.y0 + 1, milieu = (t.y0 + t.y1 + 1) / 2;
        if (Math.abs(hh - haut) <= u * 0.9) {
          // Des chiffres collés par le flou : 5, 11, 17… pixels du jeu de large
          const n = Math.max(1, Math.round((large / u + 1) / 6));
          if (Math.abs(large / u - (6 * n - 1)) > 0.9 + n * 0.25) return;
          for (let k = 0; k < n; k++) {
            const pas = (large + u) / n, x0 = t.x0 + k * pas, r = reconnaitre(allume, l, x0, t.y0, Math.min(t.x1 + 1, x0 + pas - u), t.y1 + 1);
            if (r.note >= SEUIL) signes.push({ x: x0, fin: x0 + 5 * u, y: milieu, c: r.c, note: r.note });
          }
        } else if (hh <= u * 2 && Math.abs(large / u - 5) <= 1.2) signes.push({ x: t.x0, fin: t.x0 + 5 * u, y: milieu, c: '-', note: 0.8 });
      });
      signes.sort((a, b) => a.x - b.x);
      // Suites de signes voisins sur la même ligne
      signes.forEach((s) => {
        let avant = null;
        signes.forEach((a) => {
          const ecart = s.x - a.fin;
          if (s.c !== '-' && ecart > -u * 0.8 && ecart < u * 2.4 && Math.abs(s.y - a.y) < u * 1.6 && (!avant || a.total > avant.total)) avant = a;
        });
        s.avant = avant;
        s.total = (avant ? avant.total : 0) + (s.c === '-' ? 0.05 : s.note - 0.6);
      });
      signes.forEach((s) => {
        if (s.total <= meilleure.note || s.c === '-') return;
        const suite = [];
        for (let x = s; x; x = x.avant) suite.unshift(x);
        if (suite.length > LONGUEUR) return;
        // Nombre collé au bord, ou signe voisin non lu : il manque peut-être un chiffre
        const debut = suite[0].x, fin = s.fin;
        const manque = fin + u * 2 > l || debut < u * 2 || toutes.some((t) => {
          const large = t.x1 - t.x0 + 1, hh = t.y1 - t.y0 + 1, voisin = (t.x1 >= fin + u * .5 && t.x0 < fin + u * 2.4) || (t.x0 < debut - u * .5 && t.x1 > debut - u * 2.4);
          if (!voisin || large > u * 12 || hh > u * 9 || Math.abs((t.y0 + t.y1 + 1) / 2 - s.y) > u * 3) return false;
          return (hh >= u * 5 && large >= u * 3.6) || (hh >= u * 1.5 && (t.x0 === 0 || t.x1 === l - 1));
        });
        meilleure = { texte: suite.map((x) => x.c).join(''), note: s.total, sur: Math.min.apply(null, suite.map((x) => x.note)), manque };
      });
    });
    return meilleure;
  }

  /** Lit [gris] (0 à 255, [l] × [h]). Renvoie { texte, sur, manque } ; sur : ressemblance du chiffre le moins net, de 0 à 1 ; manque : un signe voisin n'a pas été lu. */
  function lire(gris, l, h) {
    // Somme des pixels au-dessus et à gauche : la moyenne d'un carré se lit en quatre valeurs
    const somme = new Float64Array((l + 1) * (h + 1));
    for (let y = 0; y < h; y++) for (let x = 0, s = 0; x < l; x++) { s += gris[y * l + x]; somme[(y + 1) * (l + 1) + x + 1] = somme[y * (l + 1) + x + 1] + s; }
    const tries = Array.from(gris).sort((a, b) => a - b), bas = tries[Math.floor(tries.length * 0.02)], haut = tries[Math.floor(tries.length * 0.98)], etendue = Math.max(1, haut - bas);
    const allume = new Uint8Array(l * h);
    let meilleure = { texte: '', note: 0, sur: 0 };
    const essayer = (test) => {
      for (let i = 0; i < l * h; i++) allume[i] = test(i) ? 1 : 0;
      const r = lireImage(allume, l, h);
      if (r.note > meilleure.note) meilleure = r;
    };
    [1, -1].forEach((sens) => {
      [0.35, 0.45, 0.55, 0.65, 0.75].forEach((part) => {
        const limite = sens > 0 ? bas + etendue * part : haut - etendue * part;
        essayer((i) => (gris[i] - limite) * sens > 0);
      });
      // Éclairage inégal : comparaison avec la moyenne autour de chaque pixel
      const rayon = Math.max(6, Math.round(h / 3));
      [0.08, 0.2].forEach((part) => essayer((i) => {
        const x = i % l, y = (i - x) / l, xa = Math.max(0, x - rayon), xb = Math.min(l, x + rayon + 1), ya = Math.max(0, y - rayon), yb = Math.min(h, y + rayon + 1);
        const m = (somme[yb * (l + 1) + xb] - somme[ya * (l + 1) + xb] - somme[yb * (l + 1) + xa] + somme[ya * (l + 1) + xa]) / ((xb - xa) * (yb - ya));
        return (gris[i] - m) * sens > etendue * part;
      }));
    });
    return { texte: meilleure.texte, sur: meilleure.sur || 0, manque: !!meilleure.manque };
  }
  return { lire };
})();
