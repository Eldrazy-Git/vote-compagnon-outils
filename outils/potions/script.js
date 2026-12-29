'use strict';

const $ = (id) => document.getElementById(id);
const FORMES = [['potion', 'À boire'], ['splash_potion', 'Jetable'], ['lingering_potion', 'Persistante']];
const VERSIONS = [['', 'Normale'], ['long_', 'Prolongée'], ['strong_', 'Renforcée']];
/* Dessin d'une étape : cases du catalogue, ou menu de l'alambic de Minecraft (alambic.png). */
const AFFICHAGES = [['application', 'Application'], ['jeu', 'Minecraft']];
const ROMAINS = ['', 'I', 'II', 'III', 'IV', 'V', 'VI'];

/* ---------- État, gardé d'une fois sur l'autre ---------- */

function lire() {
  try { return JSON.parse(localStorage.getItem('etat')) || {}; } catch (e) { return {}; }
}
const etat = lire();              // { potion, forme, version, quantite, recette, affichage }
if (!FORMES.some((f) => f[0] === etat.forme)) etat.forme = 'potion';
if (!VERSIONS.some((v) => v[0] === etat.version)) etat.version = '';
if (!AFFICHAGES.some((a) => a[0] === etat.affichage)) etat.affichage = 'application';
if (!(Number.isInteger(etat.quantite) && etat.quantite >= 1 && etat.quantite <= 999)) etat.quantite = 3;
function noter() {
  try { localStorage.setItem('etat', JSON.stringify(etat)); } catch (e) { /* mémoire pleine : on continue sans garder */ }
}

/* ---------- Catalogue ---------- */

let RECETTES = {}, D = {}, NOMS = {};
const identifiant = (forme, version, potion) => forme + '.' + version + potion;
const existe = (forme, version, potion) => D[identifiant(forme, version, potion)] > 0;
const nom = (id) => NOMS.hasOwnProperty(id) ? NOMS[id] : id;

function charger() {
  $('panne').hidden = $('reessayer').hidden = true;
  const json = (f) => fetch('/catalogue/' + f).then((r) => { if (!r.ok) throw new Error(f); return r.json(); });
  Promise.all([json('recettes.json'), Catalogue.items()]).then((r) => {
    if (Catalogue.anglais()) Object.keys(EFFETS).forEach((p) => EFFETS[p].forEach((e) => { e[0] = ANGLAIS[e[0]] || e[0]; }));
    RECETTES = r[0];
    NOMS = {};
    r[1].forEach((i) => { NOMS[i.id] = i.nom; });
    D = distances(RECETTES);
    const potions = Object.keys(EFFETS).filter((p) => !/^(long|strong)_/.test(p) && FORMES.some((f) => existe(f[0], '', p)));
    if (!potions.length) throw new Error('aucune potion');
    remplir(potions);
    $('outil').hidden = false;
    afficher();
  }).catch((e) => {
    $('outil').hidden = true;
    $('panne').textContent = e.message === 'aucune potion' ? 'Ce catalogue ne contient aucune recette de potion.' : 'Le catalogue ne répond pas : les recettes sont indisponibles.';
    $('panne').hidden = $('reessayer').hidden = false;
  });
}
function remplir(potions) {
  const groupe = (titre, liste) => {
    const g = document.createElement('optgroup');
    g.label = titre;
    liste.sort((a, b) => nom('potion.' + a).localeCompare(nom('potion.' + b), 'fr')).forEach((p) => {
      const o = creer('option', '', nom('potion.' + p));
      o.value = p;
      g.appendChild(o);
    });
    $('potion').appendChild(g);
  };
  $('potion').textContent = '';
  groupe('Avec un effet', potions.filter((p) => EFFETS[p].length));
  groupe('Sans effet', potions.filter((p) => !EFFETS[p].length));
  if (potions.indexOf(etat.potion) < 0) etat.potion = potions.indexOf('swiftness') < 0 ? potions[0] : 'swiftness';
}

/* ---------- Affichage ---------- */

function creer(balise, classe, texte) {
  const e = document.createElement(balise);
  if (classe) e.className = classe;
  if (texte) e.textContent = texte;
  return e;
}
/** Image du catalogue ; pour une potion absente, celle de la potion de base. */
function vignette(id) {
  const v = creer('span', 'vignette'), i = creer('img'), reste = [id, id.split('.')[0]];
  i.alt = '';
  i.onerror = () => { if (reste.length) i.src = '/catalogue/images/' + reste.shift() + '.png'; else i.remove(); };
  i.onerror();
  v.appendChild(i);
  return v;
}
function ligne(balise, classe, id, titre, texte) {
  const e = creer(balise, classe), t = creer('div');
  e.appendChild(vignette(id));
  if (titre) t.appendChild(creer('small', '', titre));
  t.appendChild(creer('strong', '', texte));
  e.appendChild(t);
  return Catalogue.lier(e, id);
}
/** Toucher une case ouvre la fiche de l'objet qu'elle montre à cet instant. */
function lierTous(b, ids) {
  Catalogue.lier(b, ids[0]);
  return Catalogue.tourner(b, ids, (id) => Catalogue.lier(b, id));
}
/** Une case de l'alambic, posée à la place qu'elle a dans le jeu (positions en pixels du jeu). */
function caseAlambic(ids, x, y, titre) {
  const id = ids[0];
  const b = creer('button', 'case');
  b.type = 'button';
  b.style.left = 100 * (x - 13) / 114 + '%';
  b.style.top = 100 * (y - 12) / 69 + '%';
  b.appendChild(vignette(id));
  b.setAttribute('aria-label', titre + ' : ' + noms(ids));
  return lierTous(b, ids);
}
/** Le menu de l'alambic, rempli pour une étape. */
function alambic(base, ingredients) {
  const cadre = creer('div', 'alambic'), dessin = creer('div', 'menu');
  dessin.appendChild(caseAlambic(['blaze_powder'], 17, 17, 'Combustible'));
  dessin.appendChild(caseAlambic(ingredients, 79, 17, 'Ingrédient'));
  [[56, 51], [79, 58], [102, 51]].forEach((p, i) => dessin.appendChild(caseAlambic([base], p[0], p[1], 'Fiole ' + (i + 1))));
  cadre.appendChild(dessin);
  return cadre;
}
/** Une case arrondie, comme dans les recettes du catalogue. */
function caseRecette(ids, titre, nombre) {
  const id = ids[0];
  const b = creer('button', 'case-recette');
  b.type = 'button';
  b.appendChild(vignette(id));
  if (nombre > 1) b.appendChild(creer('b', '', String(nombre)));
  b.setAttribute('aria-label', titre + ' : ' + (nombre > 1 ? nombre + ' × ' : '') + noms(ids));
  return lierTous(b, ids);
}
/** Une étape dans le style de l'application : ingrédient et fioles, alambic, résultat. */
function recette(base, ingredients, donne) {
  const cadre = creer('div', 'recette'), entree = creer('div', 'entree');
  const fleche = () => { const f = creer('span', 'vers', '→'); f.setAttribute('aria-hidden', 'true'); return f; };
  entree.appendChild(caseRecette(ingredients, 'Ingrédient', 1));
  entree.appendChild(caseRecette([base], 'Fioles', FIOLES));
  [entree, fleche(), caseRecette(['brewing_stand'], 'Appareil', 1), fleche(), caseRecette([donne], 'Résultat', FIOLES)].forEach((e) => cadre.appendChild(e));
  cadre.lastChild.classList.add('obtenu');
  return cadre;
}
const minutes = (s) => Math.floor(s / 60) + ':' + (s % 60 < 10 ? '0' : '') + s % 60;
function temps(s) {
  const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), r = s % 60;
  return [h && h + '\u00a0h', m && m + '\u00a0min', r && r + '\u00a0s'].filter(Boolean).join(' ');
}
const pluriel = (n, un, des) => n + '\u00a0' + (n > 1 ? des : un);
/** Les ingrédients acceptés, le plus souvent un seul. */
const noms = (ids) => ids.map(nom).join(' ou ');

function boutons(boite, liste, actuel, possible, quand) {
  const e = $(boite);
  e.textContent = '';
  liste.forEach((x) => {
    const b = creer('button', '', x[1]);
    b.type = 'button';
    b.disabled = !possible(x[0]);
    b.setAttribute('aria-pressed', String(x[0] === actuel));
    b.onclick = () => { quand(x[0]); etat.recette = 0; noter(); afficher(); [].forEach.call(e.children, (c) => { if (c.getAttribute('aria-pressed') === 'true') Page.focus(c); }); };
    e.appendChild(b);
  });
}

function afficher() {
  // Une version ou un type absent pour cette potion : on prend le premier qui existe
  if (!FORMES.some((f) => existe(f[0], etat.version, etat.potion))) etat.version = '';
  if (!existe(etat.forme, etat.version, etat.potion)) etat.forme = FORMES.filter((f) => existe(f[0], etat.version, etat.potion))[0][0];
  const genre = etat.version + etat.potion, id = identifiant(etat.forme, etat.version, etat.potion);
  $('potion').value = etat.potion;
  if (document.activeElement !== $('quantite')) $('quantite').value = etat.quantite;
  boutons('formes', FORMES, etat.forme, (f) => existe(f, etat.version, etat.potion), (f) => { etat.forme = f; });
  boutons('versions', VERSIONS, etat.version, (v) => existe(etat.forme, v, etat.potion), (v) => { etat.version = v; });

  $('image').textContent = '';
  $('image').appendChild(vignette(id));
  Catalogue.lier($('image'), id);
  $('nom').textContent = nom(id);
  $('effets').textContent = '';
  const liste = effets(genre, etat.forme);
  liste.forEach((e) => $('effets').appendChild(creer('li', '',
    e.nom + (e.niveau > 1 ? ' ' + ROMAINS[e.niveau] : '') + (e.secondes ? '\u00a0: ' + minutes(e.secondes) : '\u00a0: immédiat'))));
  if (!liste.length) $('effets').appendChild(creer('li', '', 'Aucun effet'));
  const dure = liste.some((e) => e.secondes);
  $('note').textContent = !liste.length ? ''
    : etat.forme === 'splash_potion' ? (dure ? 'Durée au point d\'impact : elle diminue avec la distance.' : 'Effet au point d\'impact : il diminue avec la distance.')
      : etat.forme === 'lingering_potion' ? (dure ? 'Durée reçue en passant dans le nuage.' : 'Dans le nuage, l\'effet est deux fois plus faible que celui de la potion à boire.') : '';

  const recettes = chemins(RECETTES, D, id);
  if (!(etat.recette > 0 && etat.recette < recettes.length)) etat.recette = 0;
  $('autres').hidden = recettes.length < 2;
  $('recette').textContent = '';
  recettes.forEach((c, i) => {
    // Seulement ce qui change d'une recette à l'autre
    const propres = c.filter((e) => !recettes.every((r) => r.some((x) => x.ingredients[0] === e.ingredients[0])));
    const o = creer('option', '', 'Avec ' + (propres.length ? propres : c).map((e) => noms(e.ingredients)).join(', '));
    o.value = i;
    $('recette').appendChild(o);
  });
  $('recette').value = etat.recette;

  const chemin = recettes[etat.recette], b = besoins(chemin, etat.quantite);
  $('tours').textContent = pluriel(b.tours, 'préparation', 'préparations') + ' de ' + FIOLES + ' fioles, soit ' + pluriel(b.fioles, 'potion', 'potions') + '.';
  $('besoins').textContent = '';
  $('besoins').appendChild(ligne('li', '', DEPART, '', b.fioles + ' × ' + nom(DEPART)));
  b.ingredients.forEach((x) => $('besoins').appendChild(ligne('li', '', x.ids[0], '', x.nombre + ' × ' + noms(x.ids))));
  Array.from($('besoins').children).slice(1).forEach((li, i) => lierTous(li, b.ingredients[i].ids));
  const aussi = b.ingredients.some((x) => x.ids[0] === 'blaze_powder');
  $('besoins').appendChild(ligne('li', '', 'blaze_powder', aussi ? 'En plus, comme combustible' : 'Comme combustible', b.blaze + ' × ' + nom('blaze_powder')));
  $('duree').textContent = 'Une poudre de blaze suffit pour ' + UTILISATIONS + ' étapes d\'alambic. Avec un seul alambic, comptez ' + temps(b.secondes) + '.';

  $('affichages').textContent = '';
  AFFICHAGES.forEach((x, i) => {
    const b = creer('button', '', x[1]);
    b.type = 'button';
    b.setAttribute('aria-pressed', String(x[0] === etat.affichage));
    b.onclick = () => { etat.affichage = x[0]; noter(); afficher(); Page.focus($('affichages').children[i]); };
    $('affichages').appendChild(b);
  });
  $('etapes').textContent = '';
  let avant = DEPART;
  chemin.forEach((e, i) => {
    const li = creer('li', 'carte');
    li.appendChild(creer('div', 'tete', 'Étape ' + (i + 1)));
    const jeu = etat.affichage === 'jeu';
    li.appendChild(jeu ? alambic(avant, e.ingredients) : recette(avant, e.ingredients, e.donne));
    const legende = creer('p', 'legende');
    legende.appendChild(creer('strong', '', noms(e.ingredients)));
    legende.appendChild(creer('span', '', ' sur ' + FIOLES + ' × ' + nom(avant)));
    li.appendChild(legende);
    const titre = i === chemin.length - 1 ? 'Résultat final' : 'Vous obtenez';
    if (jeu) {
      li.appendChild(creer('div', 'fleche'));
      li.appendChild(ligne('div', 'etape donne', e.donne, titre, nom(e.donne)));
    } else {
      const fin = creer('p', 'legende', titre + '\u00a0: ');
      fin.appendChild(creer('strong', 'gagne', FIOLES + ' × ' + nom(e.donne)));
      li.appendChild(fin);
    }
    $('etapes').appendChild(li);
    avant = e.donne;
  });
}

$('potion').onchange = () => { etat.potion = $('potion').value; etat.recette = 0; noter(); afficher(); };
$('recette').onchange = () => { etat.recette = Number($('recette').value); noter(); afficher(); };
$('quantite').oninput = () => {
  const n = Number($('quantite').value), bon = Number.isInteger(n) && n >= 1 && n <= 999;
  $('quantite').setAttribute('aria-invalid', String(!bon));
  if (bon) { etat.quantite = n; noter(); afficher(); }
};
$('quantite').onblur = () => { $('quantite').value = etat.quantite; $('quantite').setAttribute('aria-invalid', 'false'); };
$('reessayer').onclick = charger;
$('version').textContent = VERSION_JEU;
charger();
