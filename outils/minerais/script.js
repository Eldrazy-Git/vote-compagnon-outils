'use strict';

const $ = (id) => document.getElementById(id);
const MINERAI = {};
MINERAIS.forEach((m) => { MINERAI[m.id] = m; });

/* ---------- État, gardé d'une fois sur l'autre ---------- */

function lire() {
  try { return JSON.parse(localStorage.getItem('etat')) || {}; } catch (e) { return {}; }
}
const etat = lire();              // { onglet, minerai, zone, monde, y, biome }
if (!MINERAI.hasOwnProperty(etat.minerai)) etat.minerai = 'diamant';
if (!MINERAI[etat.minerai].zones[etat.zone]) etat.zone = 0;
if (!MONDES.hasOwnProperty(etat.monde)) etat.monde = 'surface';
if (!Number.isInteger(etat.y)) etat.y = -59;
function noter() {
  try { localStorage.setItem('etat', JSON.stringify(etat)); } catch (e) { /* mémoire pleine : on continue sans garder */ }
}

/* ---------- Petits éléments ---------- */

function creer(balise, classe, texte) {
  const e = document.createElement(balise);
  if (classe) e.className = classe;
  if (texte) e.textContent = texte;
  return e;
}
function dessiner(balise, attributs, texte) {
  const e = document.createElementNS('http://www.w3.org/2000/svg', balise);
  Object.keys(attributs).forEach((k) => e.setAttribute(k, attributs[k]));
  if (texte) e.textContent = texte;
  return e;
}
function vignette(id) {
  const i = creer('img');
  i.alt = '';
  i.onerror = () => i.remove();
  i.src = '/catalogue/images/' + id + '.png';
  return i;
}
/** -59 s'écrit avec un vrai signe moins, et jamais coupé. */
const h = (y) => (y < 0 ? '\u2212' : '') + Math.abs(y);
const enListe = (noms, mot) => noms.length < 2 ? noms.join('') : noms.slice(0, -1).join(', ') + ' ' + mot + ' ' + noms[noms.length - 1];
const milliers = (n) => String(n).replace(/\B(?=(\d{3})+$)/g, '\u202f');
/** 242 pour 100 000 devient « 1 bloc sur 410 ». */
function frequence(p) {
  const n = 100000 / p, pas = n >= 10000 ? 1000 : n >= 1000 ? 100 : n >= 100 ? 10 : 1;
  return '1\u00a0bloc sur\u00a0' + milliers(Math.round(n / pas) * pas);
}

/* ---------- Par minerai ---------- */

const zone = () => MINERAI[etat.minerai].zones[etat.zone];

function ligne(titre, texte, classe, aide) {
  $('fiche').appendChild(creer('dt', '', titre));
  const dd = creer('dd', classe, texte);
  if (aide) { const d = creer('dd'); d.appendChild(creer('small', '', aide)); $('fiche').appendChild(dd); $('fiche').appendChild(d); } else $('fiche').appendChild(dd);
}
const autour = (b) => b.de === b.a ? '' : 'Presque aussi bien de ' + h(b.de) + ' à ' + h(b.a) + '. ';

function afficherMinerai() {
  const m = MINERAI[etat.minerai], z = zone(), nether = m.monde === 'nether';
  $('choix').value = m.id;
  $('image').textContent = '';
  $('image').appendChild(vignette(m.bloc));
  Catalogue.lier($('image'), m.bloc);
  $('bloc-zone').hidden = m.zones.length < 2;
  $('zone').textContent = '';
  m.zones.forEach((x, i) => {
    const o = creer('option', '', x.noms.length ? enListe(x.noms, 'ou') : 'Tous les autres biomes');
    o.value = i;
    $('zone').appendChild(o);
  });
  $('zone').value = etat.zone;

  $('fiche').textContent = '';
  const haut = meilleure(z, Infinity), bas = meilleure(z, SURFACE);
  const texte = (b) => autour(b) + frequence(b.part) + '.';
  if (haut.a - haut.de > 40) ligne('Meilleure hauteur', 'De Y\u00a0' + h(haut.de) + ' à ' + h(haut.a), 'fort', 'Aussi fréquent sur toutes ces hauteurs. ' + frequence(haut.part) + '.');
  else if (nether || haut.y <= SURFACE) ligne('Meilleure hauteur', 'Y\u00a0' + h(haut.y), 'fort', texte(haut));
  else {
    ligne('Meilleure hauteur sous terre', 'Y\u00a0' + h(bas.y), 'fort', texte(bas));
    ligne('Encore mieux, dans les montagnes assez hautes', 'Y\u00a0' + h(haut.y), 'fort', texte(haut));
  }
  ligne('Hauteurs minimale et maximale', 'Y\u00a0' + h(z.mini) + ' à ' + h(z.maxi));
  const speciales = m.zones.filter((x) => x.noms.length), general = m.zones.some((x) => !x.noms.length);
  ligne('Biome', !speciales.length ? (nether ? 'Tous les biomes du Nether' : 'Tous')
    : (general ? 'Partout, mais plus fréquent ici\u00a0: ' : 'Seulement ici\u00a0: ') + speciales.map((x) => enListe(x.noms, 'et')).join(' ; '));
  ligne('Pioche nécessaire', 'En ' + enListe(m.pioches, 'ou'));

  const g = GRANDS_FILONS.find((x) => x.id === m.id);
  $('grand-filon').textContent = g ? 'En plus, de grands filons rares et très riches existent de Y\u00a0' + h(g.mini) + ' à ' + h(g.maxi) + '. Ils ne sont pas comptés ici.' : '';
  const l = $('lecture');
  l.min = MONDES[m.monde].bas;
  l.max = MONDES[m.monde].haut;
  tracer(m, z);
  lireA(nether || haut.y <= SURFACE ? haut.y : bas.y);
}

/** La hauteur est verticale, comme dans le jeu. */
const HAUT = 200, MARGE = 9;
let versY = null, repere = null;
function tracer(m, z) {
  const boite = $('graphique'), monde = MONDES[m.monde], large = Math.max(200, boite.clientWidth - 16);
  // Un peu de place autour du minerai, sans sortir du monde
  const min = Math.max(monde.bas, z.mini - 16), max = Math.min(monde.haut, z.maxi + 16), max1 = Math.max.apply(null, z.parts);
  const py = (y) => MARGE + (max - y) / (max - min) * (HAUT - 2 * MARGE);
  versY = (p) => Math.max(min, Math.min(max, Math.round(max - (p - MARGE) / (HAUT - 2 * MARGE) * (max - min))));
  const svg = dessiner('svg', { viewBox: '0 0 ' + large + ' ' + HAUT, role: 'img', 'aria-label': 'Répartition : ' + m.nom + ', le plus fréquent à Y ' + meilleure(z, Infinity).y });
  // Place des nombres : elle dépend de la taille de texte choisie sur le téléphone
  const essai = dessiner('text', {}, '\u2212888');
  svg.appendChild(essai);
  boite.textContent = '';
  boite.appendChild(svg);
  const GAUCHE = Math.ceil(essai.getBBox().width) + 8;
  essai.remove();
  const pas = [8, 16, 32, 64].find((p) => (max - min) / p <= 5) || 64;
  for (let y = Math.ceil(min / pas) * pas; y <= max; y += pas) {
    svg.appendChild(dessiner('line', { class: 'grille', x1: GAUCHE, x2: large, y1: py(y), y2: py(y) }));
    svg.appendChild(dessiner('text', { x: GAUCHE - 6, y: py(y) + 5, 'text-anchor': 'end' }, h(y)));
  }
  let d = 'M' + GAUCHE + ' ' + py(z.depuis);
  z.parts.forEach((p, i) => { d += 'L' + (GAUCHE + p / max1 * (large - GAUCHE)).toFixed(1) + ' ' + py(z.depuis + i).toFixed(1); });
  svg.appendChild(dessiner('path', { class: 'aire', d: d + 'L' + GAUCHE + ' ' + py(z.depuis + z.parts.length - 1) + 'Z' }));
  repere = dessiner('line', { class: 'repere', x1: GAUCHE, x2: large });
  repere.placer = (y) => { ['y1', 'y2'].forEach((a) => repere.setAttribute(a, py(Math.max(min, Math.min(max, y))))); };
  svg.appendChild(repere);
  const toucher = (e) => { const r = svg.getBoundingClientRect(); lireA(versY((e.clientY - r.top) / r.height * HAUT)); };
  svg.onclick = toucher;
  svg.onpointermove = (e) => { if (e.pointerType === 'mouse' && e.buttons) toucher(e); };
  boite.textContent = '';
  boite.appendChild(svg);
}
function lireA(y) {
  const p = part(zone(), y);
  $('lecture').value = y;
  repere.placer(y);
  if (document.activeElement !== $('valeur-y')) $('valeur-y').value = y;
  $('valeur').textContent = p ? frequence(p) : 'Aucun à cette hauteur';
}

/** Un champ où écrire une hauteur. Du texte : certains claviers numériques n'ont pas le signe moins. */
function champHauteur(e, monde, actuelle, quand) {
  const montrer = (bon) => e.setAttribute('aria-invalid', String(!bon));
  e.onfocus = () => e.select();
  e.oninput = () => {
    const t = e.value.trim().replace('\u2212', '-'), n = Number(t), bon = /^-?\d+$/.test(t) && n >= monde().bas && n <= monde().haut;
    montrer(bon);
    if (bon) quand(n);
  };
  e.onblur = () => { e.value = actuelle(); montrer(true); };
  e.onkeydown = (x) => { if (x.key === 'Enter') e.blur(); };
}

/* ---------- Par hauteur ---------- */

function afficherHauteur() {
  const monde = MONDES[etat.monde];
  etat.y = Math.max(monde.bas, Math.min(monde.haut, etat.y));
  ['surface', 'nether'].forEach((m) => $(m).setAttribute('aria-pressed', String(m === etat.monde)));
  $('aide-y').textContent = 'De ' + h(monde.bas) + ' à ' + h(monde.haut) + '.';
  $('curseur-y').min = monde.bas;
  $('curseur-y').max = monde.haut;
  $('curseur-y').value = etat.y;
  if (document.activeElement !== $('y')) $('y').value = etat.y;
  $('biome').textContent = '';
  const autre = creer('option', '', 'Un autre biome');
  autre.value = '';
  $('biome').appendChild(autre);
  const groupes = particuliers(MINERAIS, etat.monde);
  groupes.forEach((g) => {
    const o = creer('option', '', enListe(g.noms, 'ou'));
    o.value = g.biomes[0];
    $('biome').appendChild(o);
  });
  if (!groupes.some((g) => g.biomes[0] === etat.biome)) etat.biome = '';
  $('biome').value = etat.biome;

  const liste = classement(MINERAIS, etat.monde, etat.biome, etat.y);
  $('avis').textContent = !liste.length ? 'Aucun minerai à cette hauteur.'
    : etat.monde === 'surface' && etat.y > SURFACE ? 'À cette hauteur, il n\'y a de la roche que dans les collines et les montagnes.' : 'Du plus fréquent au plus rare.';
  $('classement').textContent = '';
  liste.forEach((x) => {
    const li = creer('li', 'carte'), v = creer('span', 'vignette'), t = creer('div'), b = creer('span', 'barre'), plein = creer('span');
    v.appendChild(vignette(x.minerai.bloc));
    t.appendChild(creer('strong', '', x.minerai.nom));
    const m = meilleure(zoneDe(x.minerai, etat.biome), Infinity);
    t.appendChild(creer('small', '', frequence(x.part) + (x.part >= m.part * PRESQUE ? '. C\'est sa meilleure hauteur.' : '. Meilleur à Y\u00a0' + h(m.y) + '.')));
    plein.style.width = 100 * x.part / liste[0].part + '%';
    b.appendChild(plein);
    t.appendChild(b);
    li.appendChild(v);
    li.appendChild(t);
    Catalogue.lier(li, x.minerai.bloc);
    $('classement').appendChild(li);
  });
  noter();
}

/* ---------- Démarrage ---------- */

function onglet(nom) {
  etat.onglet = nom;
  ['minerai', 'hauteur'].forEach((o) => {
    $(o).hidden = o !== nom;
    $('onglet-' + o).setAttribute('aria-pressed', String(o === nom));
  });
  noter();
  if (nom === 'minerai') afficherMinerai(); else afficherHauteur();
}
function demarrer() {
  ['surface', 'nether'].forEach((monde) => {
    const g = document.createElement('optgroup');
    g.label = monde === 'surface' ? 'Surface' : 'Nether';
    MINERAIS.filter((m) => m.monde === monde).forEach((m) => { const o = creer('option', '', m.nom); o.value = m.id; g.appendChild(o); });
    $('choix').appendChild(g);
    $(monde).onclick = () => { etat.monde = monde; afficherHauteur(); };
  });
  $('onglet-minerai').onclick = () => onglet('minerai');
  $('onglet-hauteur').onclick = () => onglet('hauteur');
  $('choix').onchange = () => { etat.minerai = $('choix').value; etat.zone = 0; noter(); afficherMinerai(); };
  $('zone').onchange = () => { etat.zone = Number($('zone').value); noter(); afficherMinerai(); };
  $('lecture').oninput = () => lireA(Number($('lecture').value));
  $('curseur-y').oninput = () => { etat.y = Number($('curseur-y').value); afficherHauteur(); };
  champHauteur($('valeur-y'), () => MONDES[MINERAI[etat.minerai].monde], () => $('lecture').value, lireA);
  champHauteur($('y'), () => MONDES[etat.monde], () => etat.y, (n) => { etat.y = n; afficherHauteur(); });
  $('biome').onchange = () => { etat.biome = $('biome').value; afficherHauteur(); };
  let largeur = innerWidth;
  addEventListener('resize', () => { if (innerWidth !== largeur) { largeur = innerWidth; if (etat.onglet === 'minerai') afficherMinerai(); } });
  $('version').textContent = VERSION_JEU;
  onglet(etat.onglet === 'hauteur' ? 'hauteur' : 'minerai');
}
// Le catalogue ne sert qu'aux noms anglais et aux fiches : sans lui, l'outil marche quand même
Catalogue.items().catch(() => {}).then(() => {
  if (Catalogue.anglais()) MINERAIS.forEach((m) => { m.nom = Catalogue.nom(m.bloc, m.nom); });
  demarrer();
});
