'use strict';

const $ = (id) => document.getElementById(id);
const MESURE = 1;                 // à augmenter si le calcul de couleurImage change : tout est alors remesuré
const COTE = 64, ENSEMBLE = 6;    // taille de lecture des images, et nombre lues en même temps
const PAR_PAGE = 12;

/* ---------- État, gardé d'une fois sur l'autre ---------- */

function lire(cle) {
  try { return JSON.parse(localStorage.getItem(cle)) || {}; } catch (e) { return {}; }
}
function garder(cle, valeur) {
  try { localStorage.setItem(cle, JSON.stringify(valeur)); } catch (e) { /* mémoire pleine : on continue sans garder */ }
}
const etat = lire('etat');        // { onglet, depart, couleur, bloc, tous, a, b, nombre, cuir }
const couleurValide = (c) => Array.isArray(c) && c.length === 3 && c.every((x) => Number.isInteger(x) && x >= 0 && x <= 255);
if (!couleurValide(etat.couleur)) etat.couleur = [122, 153, 79];
if (!couleurValide(etat.cuir)) etat.cuir = [70, 130, 160];
if (!(etat.nombre >= 3 && etat.nombre <= 12)) etat.nombre = 5;
const noter = () => garder('etat', etat);

/* ---------- Petits éléments ---------- */

function creer(balise, classe, texte) {
  const e = document.createElement(balise);
  if (classe) e.className = classe;
  if (texte) e.textContent = texte;
  return e;
}
function vignette(id) {
  const v = creer('span', 'vignette'), i = creer('img');
  i.alt = '';
  i.loading = 'lazy';
  i.onerror = () => i.remove();
  i.src = '/catalogue/images/' + id + '.png';
  v.appendChild(i);
  return v;
}
const vider = (e) => { e.textContent = ''; return e; };
const sansAccent = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/œ/g, 'oe');

/** Trois curseurs et un code, pour choisir une couleur. Renvoie la fonction qui change la couleur affichée. */
function reglage(boite, prefixe, quand) {
  const pastille = creer('span', 'pastille'), etiquette = creer('label', '', 'Code de la couleur'), code = creer('input');
  code.type = 'text';
  code.id = prefixe + '-code';
  code.maxLength = 7;
  code.autocomplete = 'off';
  etiquette.htmlFor = code.id;
  boite.appendChild(pastille);
  const curseurs = [['Teinte', 360], ['Saturation', 100], ['Luminosité', 100]].map((c) => {
    const l = creer('label', 'curseur', c[0]), i = creer('input');
    i.type = 'range';
    i.min = 0;
    i.max = c[1];
    i.oninput = () => {
      const v = depuisTsl(Number(curseurs[0].value), Number(curseurs[1].value), Number(curseurs[2].value));
      peindre(v);
      quand(v);
    };
    l.appendChild(i);
    boite.appendChild(l);
    return i;
  });
  boite.appendChild(etiquette);
  boite.appendChild(code);
  code.oninput = () => {
    const v = depuisHexa(code.value);
    code.setAttribute('aria-invalid', String(!v));
    if (v) { placer(v); pastille.style.background = enHexa(v); quand(v); }
  };
  code.onchange = () => { if (!depuisHexa(code.value)) { code.value = enHexa(actuelle); code.setAttribute('aria-invalid', 'false'); } };
  let actuelle;
  function placer(v) { actuelle = v; versTsl(v).forEach((x, i) => { curseurs[i].value = Math.round(x); }); }
  function peindre(v) { actuelle = v; pastille.style.background = code.value = enHexa(v); code.setAttribute('aria-invalid', 'false'); }
  return (v) => { placer(v); peindre(v); };
}

/** Attend la fin des réglages avant de recalculer. */
function retarder(f, delai) {
  let m;
  return () => { clearTimeout(m); m = setTimeout(f, delai); };
}

/* ---------- Lecture des couleurs ---------- */

const BLOC = {};                  // id → { id, nom, forme, rvb, lab }
let mesures = [];                 // les blocs dont la couleur est connue

function charger() {
  $('panne').hidden = $('reessayer').hidden = true;
  $('chargement').hidden = false;
  const json = (f) => fetch('/catalogue/' + f).then((r) => { if (!r.ok) throw new Error(f); return r.json(); });
  Promise.all([Catalogue.items(), json('infos.json').catch(() => ({}))]).then((r) => {
    const forme = {};
    Object.keys(BLOCS).forEach((f) => BLOCS[f].forEach((id) => { forme[id] = f; }));
    const liste = r[0].filter((i) => forme[i.id] && i.categorie !== 'Opérateur');
    const version = [MESURE, VERSION_JEU, r[1].minecraft].join(' ');
    const memoire = lire('couleurs'), connues = memoire.version === version && memoire.blocs || {};
    mesures = [];
    const reste = [];
    liste.forEach((i) => {
      const b = BLOC[i.id] = { id: i.id, nom: i.nom, forme: forme[i.id] };
      if (mesureValide(connues[i.id])) poser(b, connues[i.id]); else reste.push(b);
    });
    // Les cubes pleins d'abord ; gardé au fur et à mesure, pour reprendre si l'outil est fermé avant la fin
    reste.sort((a, b) => (b.forme === 'plein') - (a.forme === 'plein'));
    const enregistrer = () => {
      const blocs = {};
      mesures.forEach((b) => { blocs[b.id] = b.rvb.concat(Math.round(b.variete * 1000)); });
      garder('couleurs', { version, blocs });
    };
    return mesurer(reste, liste.length, enregistrer).then(() => {
      if (!mesures.length) throw new Error('aucune image');
      mesures.sort((a, b) => a.nom.localeCompare(b.nom, 'fr'));
      $('chargement').hidden = true;
      $('outil-blocs').hidden = false;
      preparer();
    });
  }).catch(() => {
    $('chargement').hidden = true;
    $('panne').textContent = 'Le catalogue ne répond pas : les couleurs des blocs sont indisponibles. L\'onglet « Armure en cuir » fonctionne quand même.';
    $('panne').hidden = $('reessayer').hidden = false;
  });
}
const mesureValide = (m) => Array.isArray(m) && m.length === 4 && couleurValide(m.slice(0, 3)) && m[3] >= 0;
function poser(b, m) {
  b.rvb = m.slice(0, 3);
  b.lab = versLab(b.rvb);
  b.variete = m[3] / 1000;
  mesures.push(b);
}
function mesurer(reste, total, enregistrer) {
  const toile = creer('canvas');
  toile.width = toile.height = COTE;
  const dessin = toile.getContext('2d', { willReadFrequently: true });
  let suivant = 0, faits = 0;
  const montrer = () => {
    const n = total - reste.length + faits;
    $('barre').value = total ? n / total : 0;
    $('avancement').textContent = 'Lecture des couleurs : ' + n + ' blocs sur ' + total;
  };
  montrer();
  const une = () => {
    if (suivant >= reste.length) return Promise.resolve();
    const b = reste[suivant++];
    return new Promise((suite) => {
      const i = new Image();
      i.onload = () => {
        dessin.clearRect(0, 0, COTE, COTE);
        dessin.drawImage(i, 0, 0, COTE, COTE);
        const c = couleurImage(dessin.getImageData(0, 0, COTE, COTE).data, COTE, b.forme);
        if (c) poser(b, c);
        suite();
      };
      i.onerror = () => suite();  // image absente : le bloc n'est pas proposé
      i.src = '/catalogue/images/' + b.id + '.png';
    }).then(() => { faits++; if (faits % 10 === 0) montrer(); if (faits % 100 === 0 || faits === reste.length) enregistrer(); return une(); });
  };
  const files = [];
  for (let k = 0; k < ENSEMBLE; k++) files.push(une());
  return Promise.all(files);
}

/* ---------- Onglet Blocs ---------- */

let montres = PAR_PAGE;
const proposes = () => etat.tous ? mesures : mesures.filter((b) => b.forme === 'plein');
const mesure = (id) => typeof id === 'string' && BLOC.hasOwnProperty(id) && BLOC[id].lab ? BLOC[id] : null;

function preparer() {
  const secours = (id, rang) => mesure(id) || mesure(['stone', 'white_concrete'][rang]) || mesures[Math.min(rang, mesures.length - 1)];
  etat.bloc = secours(etat.bloc, 0).id;
  etat.a = secours(etat.a, 0).id;
  etat.b = secours(etat.b, 1).id;
  $('tous').checked = Boolean(etat.tous);
  $('nombre').value = etat.nombre;
  afficherBlocs();
  afficherDegrade();
}

/** Ce qu'on peut faire d'un bloc depuis sa fiche. */
const actions = (id) => [
  { texte: 'Voir les blocs proches de celui-ci', faire: () => { onglet('blocs'); partirDe(id); scrollTo(0, 0); $('bloc-depart').focus(); } },
  { texte: 'Faire un dégradé depuis ce bloc', faire: () => { etat.a = id; onglet('degrade'); afficherDegrade(); scrollTo(0, 0); $('degrade-b').focus(); } },
];
/** Une case de la grille : toucher un bloc ouvre sa fiche. */
function caseBloc(b, note) {
  const li = creer('li'), bouton = creer('button');
  bouton.type = 'button';
  bouton.appendChild(vignette(b.id));
  bouton.appendChild(creer('span', '', b.nom));
  if (note) bouton.appendChild(creer('small', '', note));
  Catalogue.lier(bouton, b.id, actions(b.id));
  li.appendChild(bouton);
  return li;
}
const qualite = (e) => e < 0.02 ? 'presque identique' : e < 0.05 ? 'très proche' : e < 0.1 ? 'proche' : 'éloigné';

function partirDe(id) {
  etat.depart = 'bloc';
  etat.bloc = id;
  montres = PAR_PAGE;
  noter();
  afficherBlocs();
}

function afficherBlocs() {
  const parBloc = etat.depart === 'bloc', depart = parBloc ? BLOC[etat.bloc] : null;
  $('par-couleur').setAttribute('aria-pressed', String(!parBloc));
  $('par-bloc').setAttribute('aria-pressed', String(parBloc));
  $('reglage-blocs').hidden = parBloc;
  $('bloc-depart').hidden = !parBloc;
  if (parBloc) boutonBloc($('bloc-depart'), depart, 'Changer de bloc');
  const lab = parBloc ? depart.lab : versLab(etat.couleur), blocs = proposes();
  const liste = proches(blocs, lab, parBloc ? depart.id : null);
  vider($('proches'));
  liste.slice(0, montres).forEach((p) => $('proches').appendChild(caseBloc(p.bloc, qualite(p.ecart))));
  $('plus').hidden = liste.length <= montres;
  $('plus').textContent = 'Voir plus de blocs (' + Math.min(montres, liste.length) + ' sur ' + liste.length + ')';
  vider($('palettes'));
  palettes(blocs, lab, depart).forEach((p) => {
    const carte = creer('div', 'carte'), g = creer('ul', 'grille');
    carte.appendChild(creer('h3', '', p.nom));
    carte.appendChild(creer('p', 'discret', p.aide));
    p.blocs.forEach((b) => g.appendChild(caseBloc(b)));
    carte.appendChild(g);
    $('palettes').appendChild(carte);
  });
  if (Math.hypot(lab[1], lab[2]) < GRIS) $('palettes').appendChild(creer('p', 'discret', 'Cette couleur est presque grise : elle n\'a pas de couleur voisine ni opposée. Partez d\'une couleur plus vive pour voir d\'autres palettes.'));
}

function boutonBloc(bouton, b, titre) {
  const texte = creer('span', '', b.nom);
  texte.insertBefore(creer('small', '', titre), texte.firstChild);
  vider(bouton).appendChild(vignette(b.id));
  bouton.appendChild(texte);
}
function afficherDegrade() {
  const a = BLOC[etat.a], b = BLOC[etat.b];
  boutonBloc($('degrade-a'), a, 'Du bloc');
  boutonBloc($('degrade-b'), b, 'Au bloc');
  vider($('degrade'));
  const meme = a === b, liste = meme ? [] : degrade(proposes(), a, b, etat.nombre);
  liste.forEach((x) => $('degrade').appendChild(caseBloc(x)));
  // Le dégradé côte à côte, comme sur un mur
  vider($('mur')).hidden = meme;
  liste.forEach((x) => $('mur').appendChild(vignette(x.id)));
  $('note-degrade').textContent = meme ? 'Choisissez deux blocs différents.'
    : liste.length < etat.nombre ? 'Il n\'y a pas assez de blocs différents pour en montrer ' + etat.nombre + '.' : '';
}

/* ---------- Choix d'un bloc ---------- */

let choisi = null;
function choisirBloc(quand) {
  choisi = quand;
  $('recherche').value = '';
  $('choisir').showModal();
  filtrer();
  $('choisir').scrollTop = 0;
}
function filtrer() {
  const mots = sansAccent($('recherche').value).split(/\s+/).filter(Boolean);
  const liste = mesures.filter((b) => { const n = sansAccent(b.nom); return mots.every((m) => n.indexOf(m) >= 0); });
  $('trouves').textContent = liste.length ? liste.length + (liste.length > 1 ? ' blocs' : ' bloc') : 'Aucun bloc ne porte ce nom.';
  const morceau = document.createDocumentFragment();
  liste.forEach((b) => {
    const li = creer('li'), bouton = creer('button', 'choix-bloc');
    bouton.type = 'button';
    bouton.appendChild(vignette(b.id));
    bouton.appendChild(creer('span', '', b.nom));
    bouton.onclick = () => { $('choisir').close(); choisi(b.id); };
    li.appendChild(bouton);
    morceau.appendChild(li);
  });
  vider($('liste-blocs')).appendChild(morceau);
}
$('recherche').oninput = retarder(filtrer, 150);
$('fermer').onclick = () => $('choisir').close();

/* ---------- Onglet Cuir ---------- */

const COULEURS = COLORANTS.map((c) => c.rvb);
let recherche = 0;                // numéro de la recherche en cours : une nouvelle annule l'ancienne

function chercherCuir() {
  const numero = ++recherche, e = rechercheCuir(COULEURS, etat.cuir);
  $('resultat-cuir').hidden = true;
  (function suite() {
    if (numero !== recherche) return;
    const fin = Date.now() + 25;
    while (!e.fini && Date.now() < fin) e.avancer();
    $('calcul').textContent = e.fini ? '' : 'Essai de tous les mélanges : ' + Math.floor(e.part * 100) + '\u00a0%';
    if (e.fini) afficherCuir(e); else setTimeout(suite, 0);
  })();
}
const armure = new Image();       // rangée du haut : la partie teinte ; rangée du bas : la partie qui ne change pas
armure.src = 'armure.png';
/** Les quatre pièces de l'armure dans une couleur : comme le jeu, l'image grise est multipliée par la couleur. */
function habiller(toile, rvb) {
  const g = toile.getContext('2d'), poser = () => {
    g.clearRect(0, 0, 32, 32);
    const place = (i) => [i % 2 * 16, Math.floor(i / 2) * 16];
    for (let i = 0; i < 4; i++) g.drawImage(armure, i * 16, 0, 16, 16, place(i)[0], place(i)[1], 16, 16);
    const p = g.getImageData(0, 0, 32, 32);
    for (let i = 0; i < p.data.length; i++) if (i % 4 < 3) p.data[i] = Math.round(p.data[i] * rvb[i % 4] / 255);
    g.putImageData(p, 0, 0);
    for (let i = 0; i < 4; i++) g.drawImage(armure, i * 16, 16, 16, 16, place(i)[0], place(i)[1], 16, 16);
  };
  if (armure.complete) { if (armure.naturalWidth) poser(); } else armure.addEventListener('load', poser, { once: true });
}
function afficherCuir(e) {
  [['voulue', etat.cuir], ['obtenue', e.couleur]].forEach((x) => {
    habiller($(x[0]), x[1]);
    $(x[0] + '-code').textContent = enHexa(x[1]);
    $(x[0] + '-code').style.borderBottomColor = enHexa(x[1]);
  });
  $('qualite').textContent = e.ecart < 1e-9 ? 'La couleur est exacte.'
    : e.ecart < 0.02 ? 'La différence est presque invisible.'
      : e.ecart < 0.05 ? 'La différence est légère.' : 'Cette couleur ne peut pas être obtenue : voici la plus proche.';
  vider($('colorants'));
  COLORANTS.forEach((c, i) => {
    const n = e.choix.filter((x) => x === i).length;
    if (!n) return;
    const li = creer('li');
    li.appendChild(vignette(c.id));
    li.appendChild(creer('strong', '', n + ' × ' + Catalogue.nom(c.id, c.nom)));
    Catalogue.lier(li, c.id);
    $('colorants').appendChild(li);
  });
  $('resultat-cuir').hidden = false;
}

/* ---------- Démarrage ---------- */

function onglet(nom) {
  etat.onglet = nom;
  ['blocs', 'degrade', 'cuir'].forEach((o) => $('onglet-' + o).setAttribute('aria-pressed', String(o === nom)));
  $('catalogue').hidden = nom === 'cuir';
  $('cuir').hidden = nom !== 'cuir';
  $('blocs').hidden = nom !== 'blocs';
  $('partie-degrade').hidden = nom !== 'degrade';
  noter();
}
$('onglet-blocs').onclick = () => onglet('blocs');
$('onglet-degrade').onclick = () => onglet('degrade');
$('onglet-cuir').onclick = () => onglet('cuir');

const recalculer = retarder(() => { noter(); montres = PAR_PAGE; afficherBlocs(); }, 120);
const recalculerCuir = retarder(() => { noter(); chercherCuir(); }, 200);
reglage($('reglage-blocs'), 'blocs', (v) => { etat.couleur = v; recalculer(); })(etat.couleur);
reglage($('reglage-cuir'), 'cuir', (v) => { etat.cuir = v; recalculerCuir(); })(etat.cuir);
$('par-couleur').onclick = () => { etat.depart = 'couleur'; montres = PAR_PAGE; noter(); afficherBlocs(); };
$('par-bloc').onclick = () => partirDe(etat.bloc);
$('bloc-depart').onclick = () => choisirBloc(partirDe);
$('tous').onchange = () => { etat.tous = $('tous').checked; noter(); afficherBlocs(); afficherDegrade(); };
$('plus').onclick = () => { montres += PAR_PAGE * 2; afficherBlocs(); };
$('degrade-a').onclick = () => choisirBloc((id) => { etat.a = id; noter(); afficherDegrade(); });
$('degrade-b').onclick = () => choisirBloc((id) => { etat.b = id; noter(); afficherDegrade(); });
$('inverser').onclick = () => { const a = etat.a; etat.a = etat.b; etat.b = a; noter(); afficherDegrade(); };
for (let n = 3; n <= 12; n++) { const o = creer('option', '', String(n)); o.value = n; $('nombre').appendChild(o); }
$('nombre').onchange = () => { etat.nombre = Number($('nombre').value); noter(); afficherDegrade(); };
$('reessayer').onclick = charger;
$('version').textContent = VERSION_JEU;
onglet(['degrade', 'cuir'].indexOf(etat.onglet) < 0 ? 'blocs' : etat.onglet);
// Les teintures ont besoin de la langue, mais pas du catalogue
Catalogue.items().catch(() => {}).then(chercherCuir);
charger();
