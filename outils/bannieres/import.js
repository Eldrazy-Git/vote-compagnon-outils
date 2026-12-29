'use strict';
/* Bannières venues d'ailleurs, sans affichage : un code ou un lien NeedCoolerShoes, une commande /give ou /setblock.
   Anciens codes des motifs : BannerPatternFormatFix, Minecraft Java 26.3. Lettres : éditeur de needcoolershoes.com. */

const Import = (() => {
  const SITE = 'https://needcoolershoes.com';
  const TEINTES = ['white', 'orange', 'magenta', 'light_blue', 'yellow', 'lime', 'pink', 'gray', 'light_gray', 'cyan', 'purple', 'blue', 'brown', 'green', 'red', 'black'];
  const ANCIENS = {
    bl: 'square_bottom_left', br: 'square_bottom_right', tl: 'square_top_left', tr: 'square_top_right', bs: 'stripe_bottom', ts: 'stripe_top',
    ls: 'stripe_left', rs: 'stripe_right', cs: 'stripe_center', ms: 'stripe_middle', drs: 'stripe_downright', dls: 'stripe_downleft', ss: 'small_stripes',
    cr: 'cross', sc: 'straight_cross', bt: 'triangle_bottom', tt: 'triangle_top', bts: 'triangles_bottom', tts: 'triangles_top', ld: 'diagonal_left',
    rd: 'diagonal_up_right', lud: 'diagonal_up_left', rud: 'diagonal_right', mc: 'circle', mr: 'rhombus', vh: 'half_vertical', hh: 'half_horizontal',
    vhr: 'half_vertical_right', hhb: 'half_horizontal_bottom', bo: 'border', cbo: 'curly_border', gra: 'gradient', gru: 'gradient_up', bri: 'bricks',
    glb: 'globe', cre: 'creeper', sku: 'skull', flo: 'flower', moj: 'mojang', pig: 'piglin'
  };
  const LETTRES_COULEUR = {
    a: 'black', b: 'red', c: 'green', d: 'brown', e: 'blue', f: 'purple', g: 'cyan', h: 'light_gray', i: 'gray', j: 'pink', k: 'lime', l: 'yellow',
    m: 'light_blue', n: 'magenta', o: 'orange', p: 'white'
  };
  const LETTRES_MOTIF = {
    b: 'bl', c: 'bo', d: 'br', e: 'bri', f: 'bs', g: 'bt', h: 'bts', i: 'cbo', j: 'cr', k: 'cre', l: 'cs', m: 'dls', n: 'drs', o: 'flo', p: 'gra', q: 'hh',
    r: 'ld', s: 'ls', t: 'mc', u: 'moj', v: 'mr', w: 'ms', x: 'rd', y: 'rs', z: 'sc', A: 'sku', B: 'ss', C: 'tl', D: 'tr', E: 'ts', F: 'tt', G: 'tts',
    H: 'vh', I: 'lud', J: 'rud', K: 'gru', L: 'hhb', M: 'vhr', N: 'glb', O: 'pig'
  };

  /** Deux lettres par calque, couleur puis motif ; le premier calque est le fond. null si le code est faux. */
  function lireCode(code) {
    if (!/^([a-p][a-zA-Q])+$/.test(code) || code[1] !== 'a') return null;
    const calques = code.match(/../g), motifs = calques.slice(1).map((x) => ({
      m: x[1] === 'P' ? 'flow' : x[1] === 'Q' ? 'guster' : ANCIENS[LETTRES_MOTIF[x[1]]], c: LETTRES_COULEUR[x[0]]
    }));
    return motifs.every((x) => x.m) ? { fond: LETTRES_COULEUR[code[0]], motifs } : null;
  }

  function lireCommande(texte) {
    const t = texte.toLowerCase().replace(/\\?["']/g, '').replace(/minecraft:/g, '').replace(/\s+/g, ' ');
    // Jusqu'à la version 1.12, les couleurs étaient numérotées à l'envers
    const nommee = /\b([a-z_]+?)_(?:wall_)?banner\b(?!_)/.exec(t), nom = nommee && nommee[1] !== 'standing' && nommee[1] !== 'wall' ? nommee[1] : null;
    const envers = !nom && !/base_color/.test(t);
    const teinte = (x) => (/^\d+$/.test(x) ? TEINTES[envers ? 15 - Number(x) : Number(x)] : TEINTES.indexOf(x) < 0 ? undefined : x);
    const base = nom || (/base_color[=:] ?([a-z_]+)/.exec(t) || /\bbase: ?(\d+)/.exec(t) || /\bbanner 1 (\d+)/.exec(t) || [])[1];
    const fond = base && teinte(base);
    if (!fond) return null;
    const motifs = [], blocs = t.match(/\{[^{}]*\bpattern ?:[^{}]*\}/g) || [];
    for (let i = 0; i < blocs.length; i++) {
      const m = /\bpattern ?: ?([a-z_]+)/.exec(blocs[i]), c = /\bcolor ?: ?([a-z_0-9]+)/.exec(blocs[i]);
      if (!m || !c || !teinte(c[1])) return null;
      motifs.push({ m: ANCIENS.hasOwnProperty(m[1]) ? ANCIENS[m[1]] : m[1], c: teinte(c[1]) });
    }
    return { fond, motifs };
  }

  /** Renvoie { fond, motifs }, ou null si rien n'est reconnu. */
  function lire(texte) {
    const t = texte.trim(), lien = /needcoolershoes\.com\/banner\/?\?=?([A-Za-z]+)/.exec(t);
    return lireCode(lien ? lien[1] : t) || lireCommande(t);
  }

  const adresse = (page) => SITE + '/gallery/banners' + (page > 1 ? '/' + page : '');

  /** Bannières et nombre de pages d'une page de la galerie. Le document est lu sans être affiché : rien ne s'y exécute. */
  function lireGalerie(html) {
    const d = new DOMParser().parseFromString(html, 'text/html'), bannieres = [];
    d.querySelectorAll('ncrs-banner-preview[banner]').forEach((e) => {
      const b = lireCode(e.getAttribute('banner'));
      if (!b) return;
      let carte = e;
      while (carte.parentElement && !carte.querySelector('a[href^="/banners/"]')) carte = carte.parentElement;
      const texte = (s) => Array.from(carte.querySelectorAll(s)).map((x) => x.textContent.trim()).filter(Boolean)[0] || '';
      b.nom = texte('a[href^="/banners/"]').slice(0, 40);
      b.auteur = texte('a[href^="/@"]').slice(0, 40);
      bannieres.push(b);
    });
    let pages = 1;
    d.querySelectorAll('a[href^="/gallery/banners/"]').forEach((a) => {
      const n = /^\/gallery\/banners\/(\d+)$/.exec(a.getAttribute('href'));
      if (n) pages = Math.max(pages, Number(n[1]));
    });
    return { bannieres, pages };
  }
  return { lire, lireCode, lireGalerie, adresse };
})();
