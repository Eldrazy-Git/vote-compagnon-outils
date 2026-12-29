'use strict';

/* Une bannière : { id, nom, fond: 'red', motifs: [{ m: 'creeper', c: 'black' }, …] }, motifs dans l'ordre de pose. */

const MAX_MOTIFS = 6;            // limite du métier à tisser
const L = 20, H = 40;            // taille d'une bannière en pixels
const $ = (id) => document.getElementById(id);
const COULEUR = {}, MOTIF = {};
COULEURS.forEach((c) => {
  COULEUR[c.id] = c;
  c.rvb = [1, 3, 5].map((i) => parseInt(c.hex.substr(i, 2), 16));
});
MOTIFS.forEach((m, i) => { MOTIF[m.id] = m; m.rang = i; });

function creer(balise, classe, texte) {
  const e = document.createElement(balise);
  if (classe) e.className = classe;
  if (texte) e.textContent = texte.replace(/« /g, '«\u00a0').replace(/ ([»:;?!×])/g, '\u00a0$1');   // pas de signe seul en début de ligne
  return e;
}

/* ---------- Dessin ---------- */

let planche = null;              // pixels de motifs.png
let interfaces = null;           // image interface.png

function charger(adresse) {
  return new Promise((ok, echec) => {
    const i = new Image();
    i.onload = () => ok(i);
    i.onerror = echec;
    i.src = adresse;
  });
}

function preparerImages([motifs, ecrans]) {
  const c = document.createElement('canvas'), g = c.getContext('2d');
  c.width = motifs.width; c.height = motifs.height;
  g.drawImage(motifs, 0, 0);
  planche = g.getImageData(0, 0, c.width, c.height);
  interfaces = ecrans;
}

/** Comme le jeu : chaque motif gris est multiplié par sa couleur, puis posé sur les précédents. */
function dessiner(canvas, banniere, nombre) {
  const g = canvas.getContext('2d'), sortie = g.createImageData(L, H);
  const calques = [{ case_: 0, rvb: COULEUR[banniere.fond].rvb }].concat(
    banniere.motifs.slice(0, nombre).map((x) => ({ case_: MOTIF[x.m].rang + 1, rvb: COULEUR[x.c].rvb })));
  for (let y = 0; y < H; y++) for (let x = 0; x < L; x++) {
    const s = (y * L + x) * 4, couleur = [0, 0, 0];
    calques.forEach(({ case_, rvb }) => {
      const p = (y * planche.width + case_ * L + x) * 4, a = planche.data[p + 3] / 255;
      for (let i = 0; i < 3; i++) couleur[i] = couleur[i] * (1 - a) + planche.data[p + i] * rvb[i] / 255 * a;
    });
    for (let i = 0; i < 3; i++) sortie.data[s + i] = Math.round(couleur[i]);
    sortie.data[s + 3] = 255;
  }
  g.putImageData(sortie, 0, 0);
}

function image(banniere, nombre) {
  const c = document.createElement('canvas');
  c.width = L; c.height = H;
  c.setAttribute('aria-hidden', 'true');
  dessiner(c, banniere, nombre);
  return c;
}

/** Le motif seul, blanc sur gris, pour le reconnaître quelles que soient les couleurs. */
const imageMotif = (m) => image({ fond: 'gray', motifs: [{ m, c: 'white' }] });

const nomMotif = (x) => MOTIF[x.m].nom + ', ' + COULEUR[x.c].nom.toLowerCase();
const nomParDefaut = (b) => COULEUR[b.fond].banniere;
const decrire = (b) => [COULEUR[b.fond].banniere].concat(b.motifs.map(nomMotif)).join(' ; ');

/* ---------- Enregistrement ---------- */

const vierge = () => ({ id: null, nom: '', fond: 'white', motifs: [] });
const copie = (b) => JSON.parse(JSON.stringify(b));

function valide(b) {
  return Boolean(b) && typeof b.nom === 'string' && COULEUR.hasOwnProperty(b.fond) && Array.isArray(b.motifs) && b.motifs.length <= MAX_MOTIFS &&
    b.motifs.every((x) => x && MOTIF.hasOwnProperty(x.m) && COULEUR.hasOwnProperty(x.c));
}

function lire(cle) {
  try { return JSON.parse(localStorage.getItem(cle)); } catch (e) { return null; }
}

function ecrire(cle, valeur) {
  try { localStorage.setItem(cle, JSON.stringify(valeur)); return true; } catch (e) { return false; }
}

const lues = lire('bannieres');
let bannieres = Array.isArray(lues) ? lues.filter((b) => valide(b) && b.id) : [];
let brouillon = lire('brouillon');     // la bannière de l'éditeur, gardée même si l'outil est fermé
if (!valide(brouillon)) brouillon = vierge();

const trouver = (id) => bannieres.find((b) => b.id === id);

/** Vrai si l'éditeur contient un travail qui n'est pas dans « Mes bannières ». */
function nonEnregistre() {
  const contenu = (b) => JSON.stringify([b.nom, b.fond, b.motifs.map((x) => [x.m, x.c])]);
  return contenu(brouillon) !== contenu(trouver(brouillon.id) || vierge());
}

function garder(liste) {
  if (!ecrire('bannieres', liste)) {
    annoncer("Enregistrement impossible : l'espace de stockage est plein ou indisponible.");
    return false;
  }
  bannieres = liste;
  return true;
}

function nouvelId() {
  let id = Date.now();
  while (trouver(String(id))) id++;
  return String(id);
}

function enregistrer() {
  brouillon.nom = brouillon.nom.trim() || nomParDefaut(brouillon);
  if (!trouver(brouillon.id)) brouillon.id = nouvelId();
  const b = copie(brouillon);
  if (!garder([b].concat(bannieres.filter((x) => x.id !== b.id)))) return;
  ecrire('brouillon', brouillon);
  $('nom').value = brouillon.nom;
  annoncer('Bannière enregistrée.');
}

/** Ouvre une bannière dans l'éditeur, après accord si cela efface un travail non enregistré. */
function ouvrir(b) {
  const go = () => {
    brouillon = copie(b);
    ecrire('brouillon', brouillon);
    choix = 0;
    aller('editeur');
  };
  if (!nonEnregistre()) go();
  else if (b.id && b.id === brouillon.id) aller('editeur');   // la même bannière : on reprend le travail en cours
  else demander('« ' + (brouillon.nom || nomParDefaut(brouillon)) + " » n'est pas enregistrée. Abandonner ses modifications ?", 'Abandonner', go);
}

/* ---------- Messages ---------- */

let minuterie = 0;
function annoncer(texte) {
  clearTimeout(minuterie);
  $('message').textContent = texte;
  minuterie = setTimeout(() => { $('message').textContent = ''; }, 4000);
}

function demander(texte, action, suite) {
  $('question').querySelector('p').textContent = texte;
  $('oui').textContent = action;
  $('oui').onclick = () => { $('question').close(); suite(); };
  $('question').showModal();
}
$('non').onclick = () => $('question').close();

/* ---------- Navigation : le bouton Retour du téléphone suit l'historique ---------- */

const profondeur = () => (history.state && history.state.n) || 0;

function aller(page) {
  history.pushState({ n: profondeur() + 1 }, '', '#' + page);
  afficher();
}

function accueil() {
  if (profondeur()) history.go(-profondeur());
  else { history.replaceState(null, '', '#'); afficher(); }
}

function afficher() {
  if ($('question').open) $('question').close();
  const [page, id, numero] = location.hash.slice(1).split('/');
  const n = Number(numero);
  const montree = page === 'fiche' || page === 'etape' ? (id === 'brouillon' ? brouillon : trouver(id)) : null;
  const vue = !montree ? (['editeur', 'modeles', 'galerie', 'importer'].indexOf(page) >= 0 ? page : 'accueil')
    : page === 'etape' && n >= 1 && n <= montree.motifs.length + 1 ? 'etape' : 'fiche';
  const quittee = $('etape').hidden ? 0 : etapeVue;
  ['accueil', 'modeles', 'galerie', 'importer', 'editeur', 'fiche', 'etape'].forEach((v) => { $(v).hidden = v !== vue; });
  if (vue === 'fiche') afficherFiche(montree, id);
  else if (vue === 'etape') afficherEtape(montree, id, Math.floor(n));
  else if (vue === 'editeur') afficherEditeur();
  else if (vue === 'modeles') afficherModeles();
  else if (vue === 'galerie') afficherGalerie();
  else afficherAccueil();
  // De retour d'une étape : la fiche se replace dessus
  const carte = vue === 'fiche' && quittee ? $('etapes').querySelectorAll('button')[quittee - 1] : null;
  if (carte) { Page.montrer(carte, 'center'); Page.focus(carte); } else Page.haut();
}
window.onpopstate = afficher;
document.querySelectorAll('.retour:not(#etape-retour)').forEach((b) => { b.onclick = accueil; });

/* ---------- Mes bannières ---------- */

function afficherAccueil() {
  const enCours = nonEnregistre();
  $('reprendre').hidden = !enCours;
  if (enCours) {
    dessiner($('reprendre').querySelector('canvas'), brouillon);
    $('reprendre').querySelector('small').textContent = (brouillon.nom || nomParDefaut(brouillon)) + ' : non enregistrée';
  }
  $('vide').hidden = bannieres.length > 0;
  $('liste').textContent = '';
  bannieres.forEach((b) => $('liste').appendChild(carteBanniere(b, () => aller('fiche/' + b.id))));
}
function carteBanniere(b, action) {
  const carte = creer('button');
  carte.type = 'button';
  carte.appendChild(image(b));
  carte.appendChild(creer('span', '', b.nom));
  carte.onclick = action;
  return carte;
}
$('voir-modeles').onclick = () => aller('modeles');

/* ---------- Modèles ---------- */

const lu = lire('modeles') || {};      // { genre, lettre, fond }
const reglage = {
  genre: ['decors', 'drapeaux', 'lettres'].indexOf(lu.genre) < 0 ? 'decors' : lu.genre,
  lettre: COULEUR.hasOwnProperty(lu.lettre) ? lu.lettre : 'black',
  fond: COULEUR.hasOwnProperty(lu.fond) ? lu.fond : 'white'
};

function lesModeles() {
  if (reglage.genre !== 'lettres') {
    return MODELES[reglage.genre].map(([nom, fond, motifs]) => ({
      id: null, nom, fond, motifs: motifs.split(' ').map((x) => ({ m: x.split(':')[0], c: x.split(':')[1] }))
    }));
  }
  const { lettre, fond } = reglage;
  return LETTRES.map(([nom, inversee, motifs]) => ({
    id: null, nom, fond: inversee ? lettre : fond,
    motifs: motifs.split(' ').map((x) => (x[0] === '-' ? { m: x.slice(1), c: fond } : { m: x, c: lettre }))
  }));
}

function afficherModeles() {
  const lettres = reglage.genre === 'lettres', illisible = lettres && reglage.lettre === reglage.fond;
  document.querySelectorAll('#genres button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.genre === reglage.genre));
  $('reglage-lettres').hidden = !lettres;
  $('couleur-lettre').value = reglage.lettre;
  $('couleur-fond').value = reglage.fond;
  $('avis-modeles').textContent = illisible ? 'Choisissez deux couleurs différentes.'
    : reglage.genre === 'drapeaux' ? 'Dessins simplifiés : les couleurs et les proportions sont celles que le jeu permet.' : '';
  $('liste-modeles').textContent = '';
  if (!illisible) lesModeles().forEach((b) => $('liste-modeles').appendChild(carteBanniere(b, () => ouvrir(b))));
}
function reglerModeles(cle, valeur) {
  reglage[cle] = valeur;
  ecrire('modeles', reglage);
  afficherModeles();
}
document.querySelectorAll('#genres button').forEach((b) => { b.onclick = () => reglerModeles('genre', b.dataset.genre); });
[['couleur-lettre', 'lettre'], ['couleur-fond', 'fond']].forEach(([id, cle]) => {
  COULEURS.forEach((c) => { const o = creer('option', '', c.nom); o.value = c.id; $(id).appendChild(o); });
  $(id).onchange = () => reglerModeles(cle, $(id).value);
});

/* ---------- Galerie en ligne ---------- */

let pageGalerie = lire('galerie');
if (!(Number.isInteger(pageGalerie) && pageGalerie >= 1)) pageGalerie = 1;
let pagesGalerie = pageGalerie, demande = 0;
const pagesLues = {};            // pages déjà reçues, pour ne pas les redemander au site

function carteGalerie(b) {
  const carte = carteBanniere(b, () => ouvrir({ id: null, nom: b.nom, fond: b.fond, motifs: b.motifs }));
  if (b.auteur) carte.appendChild(creer('small', '', 'par ' + b.auteur));
  return carte;
}
function afficherGalerie() {
  const numero = ++demande, page = pageGalerie;
  const boutons = (occupe) => {
    $('page').value = page;
    $('page-avant').disabled = occupe || page <= 1;
    $('page-apres').disabled = occupe || page >= pagesGalerie;
  };
  const montrer = (g) => {
    // Celles qui ont trop de motifs ne se fabriquent pas au métier à tisser
    const bonnes = g.bannieres.filter(valide), trop = g.bannieres.length - bonnes.length;
    pagesGalerie = Math.max(g.pages, page);
    $('etat-galerie').textContent = 'Page ' + page + ' sur ' + pagesGalerie + '.' + (trop ? ' ' + trop + (trop > 1 ? ' bannières cachées : elles ont' : ' bannière cachée : elle a') + ' plus de ' + MAX_MOTIFS + ' motifs et ne se fabrique' + (trop > 1 ? 'nt' : '') + ' pas en jeu.' : '');
    bonnes.forEach((b) => $('liste-galerie').appendChild(carteGalerie(b)));
    boutons(false);
  };
  $('liste-galerie').textContent = '';
  $('relancer').hidden = true;
  boutons(true);
  if (pagesLues[page]) { montrer(pagesLues[page]); return; }
  $('etat-galerie').textContent = 'Chargement…';
  fetch(Import.adresse(page), { credentials: 'omit' }).then((r) => { if (!r.ok) throw new Error(r.status); return r.text(); }).then((html) => {
    const g = Import.lireGalerie(html);
    if (!g.bannieres.length) throw new Error('page vide');
    pagesLues[page] = g;
    if (numero === demande) montrer(g);
  }).catch(() => {
    if (numero !== demande) return;
    $('etat-galerie').textContent = 'La galerie ne répond pas. Vérifiez votre connexion. Le reste de l\'outil fonctionne sans Internet.';
    $('relancer').hidden = false;
    boutons(false);
  });
}
function allerPage(n) {
  pageGalerie = Math.max(1, Math.min(pagesGalerie, n));
  ecrire('galerie', pageGalerie);
  afficherGalerie();
  Page.haut();
}
$('voir-galerie').onclick = () => aller('galerie');
$('relancer').onclick = afficherGalerie;
$('page-avant').onclick = () => allerPage(pageGalerie - 1);
$('page-apres').onclick = () => allerPage(pageGalerie + 1);
$('page').onfocus = () => $('page').select();
$('page').onchange = () => { const n = Number($('page').value); if (Number.isInteger(n) && n >= 1) allerPage(n); else $('page').value = pageGalerie; };

/* ---------- Importer un lien ou une commande ---------- */

$('voir-importer').onclick = () => aller('importer');
/** La bannière collée, ou la raison de son refus. */
function lireColle() {
  const texte = $('code').value;
  if (!texte.trim()) return { avis: '' };
  const b = Import.lire(texte);
  if (!b) return { avis: 'Aucune bannière reconnue dans ce texte.' };
  if (b.motifs.length > MAX_MOTIFS) return { avis: 'Cette bannière a ' + b.motifs.length + ' motifs. Le métier à tisser s\'arrête à ' + MAX_MOTIFS + ' : elle ne se fabrique pas en jeu.' };
  b.nom = '';
  if (!valide(b)) return { avis: 'Cette bannière contient un motif inconnu.' };
  return { avis: decrire(b) + '.', banniere: { id: null, nom: '', fond: b.fond, motifs: b.motifs } };
}
$('code').oninput = () => {
  const r = lireColle();
  $('avis-import').textContent = r.avis;
  $('importer-code').disabled = !r.banniere;
};
$('importer-code').onclick = () => { const r = lireColle(); if (r.banniere) ouvrir(r.banniere); };
$('nouvelle').onclick = () => ouvrir(vierge());
$('reprendre').onclick = () => aller('editeur');

/* ---------- Éditeur ---------- */

let choix = 0;                   // 0 : le fond, 1 à 6 : un motif, motifs.length + 1 : un motif à ajouter
let pinceau = 'black';           // couleur du prochain motif

const estNouveau = () => choix > brouillon.motifs.length;
const couleurChoisie = () => (choix === 0 ? brouillon.fond : estNouveau() ? pinceau : brouillon.motifs[choix - 1].c);

/** Évite d'ajouter un motif invisible, de la couleur du fond. */
function pinceauVisible() {
  if (pinceau === brouillon.fond) pinceau = brouillon.fond === 'black' ? 'white' : 'black';
}

function bouton(parent, contenu, nom, action) {
  const b = creer('button');
  b.type = 'button';
  b.setAttribute('aria-label', nom);
  if (contenu) b.appendChild(contenu);
  b.onclick = action;
  parent.appendChild(b);
  return b;
}

const boutonsCouleur = {}, boutonsMotif = {};

function preparerEditeur() {
  COULEURS.forEach((c) => {
    boutonsCouleur[c.id] = bouton($('couleurs'), null, c.nom, () => choisirCouleur(c.id));
    boutonsCouleur[c.id].style.background = c.hex;
  });
  MOTIFS.forEach((m) => {
    boutonsMotif[m.id] = bouton($(m.objet ? 'objets' : 'libres'), imageMotif(m.id), m.nom, () => choisirMotif(m.id));
  });
}

function choisirCouleur(c) {
  if (choix === 0) brouillon.fond = c;
  else {
    pinceau = c;
    if (!estNouveau()) brouillon.motifs[choix - 1].c = c;
  }
  change();
}

function choisirMotif(m) {
  if (choix > 0 && !estNouveau()) brouillon.motifs[choix - 1].m = m;
  else if (brouillon.motifs.length === MAX_MOTIFS) {
    annoncer('Une bannière a ' + MAX_MOTIFS + ' motifs au maximum. Touchez un motif posé pour le changer.');
    return;
  } else {
    if (choix === 0) pinceauVisible();
    brouillon.motifs.push({ m, c: pinceau });
    choix = brouillon.motifs.length;
  }
  change();
}

function deplacer(sens) {
  const l = brouillon.motifs, i = choix - 1;
  const x = l[i]; l[i] = l[i + sens]; l[i + sens] = x;
  choix += sens;
  change();
}
$('avant').onclick = () => deplacer(-1);
$('apres').onclick = () => deplacer(1);
$('retirer').onclick = () => {
  brouillon.motifs.splice(choix - 1, 1);
  choix = Math.min(choix, brouillon.motifs.length);
  change();
};
$('nom').oninput = () => { brouillon.nom = $('nom').value; ecrire('brouillon', brouillon); };
$('enregistrer').onclick = enregistrer;
$('voir-fiche').onclick = () => aller('fiche/brouillon');

function change() {
  ecrire('brouillon', brouillon);
  afficherCalques();
}

function afficherEditeur() {
  $('nom').value = brouillon.nom;
  choix = Math.min(choix, brouillon.motifs.length);
  afficherCalques();
}

function afficherCalques() {
  const l = brouillon.motifs, zone = $('calques');
  const focus = zone.contains(document.activeElement);
  dessiner($('grande'), brouillon);
  $('grande').setAttribute('aria-label', decrire(brouillon));
  $('nom').placeholder = nomParDefaut(brouillon);

  zone.textContent = '';
  const choisir = (i) => () => { choix = i; afficherCalques(); };
  // Chaque case montre la bannière à cette étape
  for (let i = 0; i <= l.length; i++) {
    bouton(zone, image(brouillon, i), i ? 'Motif ' + i + ' : ' + nomMotif(l[i - 1]) : 'Fond : ' + COULEUR[brouillon.fond].nom.toLowerCase(), choisir(i));
  }
  if (l.length < MAX_MOTIFS) {
    const plus = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    plus.appendChild(document.createElementNS('http://www.w3.org/2000/svg', 'use')).setAttribute('href', '#i-plus');
    bouton(zone, plus, 'Ajouter un motif', () => { pinceauVisible(); choix = l.length + 1; afficherCalques(); });
  }
  Array.from(zone.children).forEach((b, i) => b.setAttribute('aria-pressed', i === choix));
  if (focus) Page.focus(zone.children[choix]);

  const pose = choix > 0 && !estNouveau();
  $('etat').textContent = choix === 0 ? 'Fond : ' + COULEUR[brouillon.fond].nom.toLowerCase()
    : pose ? 'Motif ' + choix + ' sur ' + MAX_MOTIFS + ' : ' + nomMotif(l[choix - 1]) : 'Nouveau motif : choisissez-le plus bas';
  $('avant').disabled = !pose || choix === 1;
  $('apres').disabled = !pose || choix === l.length;
  $('retirer').disabled = !pose;
  $('titre-couleurs').textContent = choix === 0 ? 'Couleur du fond' : 'Couleur du motif';
  COULEURS.forEach((c) => boutonsCouleur[c.id].setAttribute('aria-pressed', c.id === couleurChoisie()));
  MOTIFS.forEach((m) => boutonsMotif[m.id].setAttribute('aria-pressed', pose && l[choix - 1].m === m.id));
}

/* ---------- Fiche de fabrication ---------- */

let nomBaton = 'Bâton';

/** Noms du catalogue, dans sa langue ; sans catalogue, ceux de donnees.js restent. */
function traduire() {
  nomBaton = Catalogue.nom('stick', nomBaton);
  COULEURS.forEach((c) => {
    c.laine = Catalogue.nom(c.id + '_wool', c.laine);
    c.teinture = Catalogue.nom(c.id + '_dye', c.teinture);
    c.banniere = Catalogue.nom(c.id + '_banner', c.banniere);
  });
  MOTIFS.filter((m) => m.objet).forEach((m) => { m.objet.nom = Catalogue.nom(m.objet.id, m.objet.nom); });
}

/** Tout le contenu de la fiche, utilisé pour l'écran et pour la copie en texte. */
function composer(b) {
  const fond = COULEUR[b.fond], teintures = {}, objets = {};
  b.motifs.forEach((x) => {
    teintures[x.c] = (teintures[x.c] || 0) + 1;
    if (MOTIF[x.m].objet) objets[MOTIF[x.m].objet.id] = MOTIF[x.m].objet;
  });
  const materiel = [
    { id: b.fond + '_wool', nom: fond.laine, nombre: 6, couleur: fond.hex },
    { id: 'stick', nom: nomBaton, nombre: 1 }];
  if (b.motifs.length) materiel.push({ id: 'loom', nom: Catalogue.nom('loom', 'Métier à tisser'), nombre: 1, note: 'Réutilisable' });
  COULEURS.filter((c) => teintures[c.id]).forEach((c) => materiel.push({ id: c.id + '_dye', nom: c.teinture, nombre: teintures[c.id], couleur: c.hex }));
  Object.keys(objets).forEach((id) => materiel.push({ id, nom: objets[id].nom, nombre: 1, note: objets[id].origine + '. Réutilisable' }));

  const etapes = [{
    titre: fond.banniere,
    texte: "À l'établi, remplissez les deux rangées du haut avec les 6 laines, puis mettez le bâton au milieu de la rangée du bas."
  }].concat(b.motifs.map((x) => {
    const m = MOTIF[x.m];
    return {
      titre: nomMotif(x),
      texte: 'Au métier à tisser, placez la bannière et 1 ' + COULEUR[x.c].teinture.toLowerCase() + (m.objet ? ', puis l\'objet « ' + m.objet.nom + ' ».' : '.'),
      motif: x.m,
      place: m.objet ? 'Ce motif est choisi tout seul.' : 'Choisissez ce motif : ligne ' + (Math.floor(m.rang / 4) + 1) + ', colonne ' + (m.rang % 4 + 1) + (m.rang < 16 ? '.' : ' (faites défiler la liste).'),
      jeu: 'Nom dans le jeu : ' + (Catalogue.anglais() ? m.jeu_en.replace('{c}', COULEUR[x.c].jeu_en) : m.jeu.replace('{c}', COULEUR[x.c].jeu))
    };
  }));

  const astuces = b.motifs.length ? [
    "Une erreur ? Utilisez la bannière sur un chaudron d'eau : le dernier motif s'efface.",
    "Pour la copier, mettez-la à l'établi avec une " + fond.banniere.toLowerCase() + " sans motif. L'originale vous est rendue."
  ] : ["Cette bannière n'a pas de motif : elle est finie dès l'établi."];
  return { materiel, etapes, astuces };
}

function ficheEnTexte(b, fiche) {
  const lignes = [b.nom || nomParDefaut(b), '', 'MATÉRIEL'];
  fiche.materiel.forEach((x) => lignes.push('- ' + x.nom + ' × ' + x.nombre + (x.note ? ' (' + x.note + ')' : '')));
  lignes.push('', 'ÉTAPES');
  fiche.etapes.forEach((e, i) => lignes.push((i + 1) + '. ' + [e.titre + '.', e.texte, e.place, e.jeu].filter(Boolean).join(' ')));
  lignes.push('', 'BON À SAVOIR');
  fiche.astuces.forEach((a) => lignes.push('- ' + a));
  return lignes.join('\n');
}

function copier(texte) {
  // execCommand marche sur tous les moteurs web, sans autorisation à demander
  const zone = creer('textarea');
  zone.value = texte;
  zone.readOnly = true;
  zone.style.cssText = 'position:fixed;top:0;left:0;opacity:0';
  document.body.appendChild(zone);
  zone.select();
  let ok = false;
  try { ok = document.execCommand('copy'); } catch (e) { /* ok reste faux */ }
  zone.remove();
  annoncer(ok ? 'Fiche copiée : collez-la où vous voulez.' : 'La copie a échoué.');
}

function vignette(x) {
  const v = creer('div', 'vignette'), i = creer('img');
  i.alt = '';
  i.onerror = () => {            // pas d'image dans le catalogue : la couleur suffit
    i.remove();
    if (x.couleur) { v.style.background = x.couleur; v.style.borderRadius = '8px'; }
  };
  i.src = '/catalogue/images/' + x.id + '.png';
  v.appendChild(i);
  return v;
}

function afficherFiche(b, id) {
  const fiche = composer(b), estBrouillon = id === 'brouillon';
  $('fiche-nom').textContent = b.nom || nomParDefaut(b);
  dessiner($('fiche-image'), b);
  $('fiche-image').setAttribute('aria-label', decrire(b));
  $('version').textContent = VERSION_JEU;

  $('modifier').textContent = estBrouillon ? "Revenir à l'éditeur" : 'Modifier';
  $('modifier').onclick = estBrouillon ? () => history.back() : () => ouvrir(b);
  $('copier').onclick = () => copier(ficheEnTexte(b, fiche));
  $('dupliquer').hidden = $('supprimer').hidden = estBrouillon;
  $('dupliquer').onclick = () => {
    const double = copie(b);
    double.id = nouvelId();
    double.nom = b.nom.slice(0, 32) + ' (copie)';
    if (garder([double].concat(bannieres))) { annoncer('Copie ajoutée à vos bannières.'); accueil(); }
  };
  $('supprimer').onclick = () => demander('Supprimer « ' + b.nom + ' » ?', 'Supprimer', () => {
    const enCours = brouillon.id === b.id && nonEnregistre();
    if (!garder(bannieres.filter((x) => x.id !== b.id))) return;
    if (brouillon.id === b.id) {
      if (enCours) brouillon.id = null; else brouillon = vierge();
      ecrire('brouillon', brouillon);
    }
    annoncer('Bannière supprimée.');
    accueil();
  });

  $('materiel').textContent = '';
  fiche.materiel.forEach((x) => {
    const li = creer('li'), texte = creer('div', '', x.nom);
    if (x.note) texte.appendChild(creer('small', '', x.note));
    li.appendChild(vignette(x));
    li.appendChild(texte);
    li.appendChild(creer('strong', '', '× ' + x.nombre));
    Catalogue.lier(li, x.id);
    $('materiel').appendChild(li);
  });

  $('etapes').textContent = '';
  fiche.etapes.forEach((e, i) => {
    const li = creer('li'), carte = creer('button', 'carte'), texte = creer('span');
    carte.type = 'button';
    carte.onclick = () => aller('etape/' + id + '/' + (i + 1));
    texte.appendChild(creer('strong', '', (i + 1) + '. ' + e.titre));
    texte.appendChild(creer('span', '', e.texte));
    if (e.motif) {
      const place = creer('span', 'place');
      place.appendChild(imageMotif(e.motif));
      place.appendChild(creer('span', '', e.place));
      texte.appendChild(place);
      texte.appendChild(creer('small', '', e.jeu));
    }
    texte.appendChild(creer('span', 'voir', 'Voir comme dans le jeu'));
    carte.appendChild(image(b, i));
    carte.appendChild(texte);
    li.appendChild(carte);
    $('etapes').appendChild(li);
  });

  $('astuces').textContent = '';
  fiche.astuces.forEach((a) => $('astuces').appendChild(creer('li', '', a)));
}

/* ---------- Une étape, dans l'interface du jeu ---------- */

let etapeVue = 0;                // numéro de l'étape affichée
const ZOOM = 6;                  // points du canvas par pixel du jeu
// Rangement de interface.png
const METIER = [0, 0, 176, 166], ETABLI = [176, 0, 176, 166];
const CASE_MOTIF = [0, 166, 14, 14], CASE_CHOISIE = [16, 166, 14, 14], CURSEUR = [32, 166, 12, 15], CURSEUR_INACTIF = [48, 166, 12, 15], EMPLACEMENT_MOTIF = [64, 166, 16, 16];

/** Image d'un item du catalogue, ou null si elle manque. */
const item = (id) => charger('/catalogue/images/' + id + '.png').catch(() => null);

/** Un écran du jeu à dessiner ; toutes les positions sont celles du jeu, en pixels du jeu. */
function pinceauEcran(g) {
  const poser = ([sx, sy, l, h], x, y) => {
    g.imageSmoothingEnabled = false;
    g.drawImage(interfaces, sx, sy, l, h, x, y, l, h);
  };
  const objet = (img, x, y, couleur) => {
    g.imageSmoothingEnabled = true;
    if (img) g.drawImage(img, x, y, 16, 16);
    else if (couleur) { g.fillStyle = couleur; g.fillRect(x + 3, y + 3, 10, 10); }
  };
  /** Une bannière dans une case : penchée comme l'objet du jeu. */
  const banniere = (b, nombre, x, y) => {
    g.save();
    g.translate(x + 4.6, y + 2.2);
    g.transform(1, -0.17, 0, 1, 0, 0);
    g.fillStyle = '#4a3820';
    g.fillRect(3, 12, .9, 1.8);
    g.fillRect(-.2, -.6, 7.4, .8);
    g.imageSmoothingEnabled = false;
    g.drawImage(image(b, nombre), 0, 0, 7, 12.2);
    g.restore();
  };
  const styles = getComputedStyle(document.documentElement);
  const repere = (n, x, y) => {
    g.beginPath();
    g.arc(x, y, 5, 0, Math.PI * 2);
    g.fillStyle = styles.getPropertyValue('--accent');
    g.fill();
    g.lineWidth = .8;
    g.strokeStyle = styles.getPropertyValue('--sur-accent');
    g.stroke();
    g.fillStyle = styles.getPropertyValue('--sur-accent');
    g.font = 'bold 7px sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(n, x, y + .5);
  };
  return { poser, objet, banniere, repere };
}

/** Établi : positions de CraftingMenu. */
function dessinerEtabli(g, b, [laine, baton]) {
  const p = pinceauEcran(g);
  p.poser(ETABLI, 0, 0);
  for (let i = 0; i < 6; i++) p.objet(laine, 30 + i % 3 * 18, 17 + Math.floor(i / 3) * 18, COULEUR[b.fond].hex);
  p.objet(baton, 48, 53, '#8a6a3a');
  p.banniere(b, 0, 124, 35);
  p.repere(1, 23, 25);
  p.repere(2, 41, 61);
  p.repere(3, 121, 32);
}

/** Métier à tisser : positions de LoomMenu et LoomScreen. */
function dessinerMetier(g, b, rang, [teinture, objetMotif]) {
  const p = pinceauEcran(g), x = b.motifs[rang], m = MOTIF[x.m];
  const libres = MOTIFS.filter((y) => !y.objet), liste = m.objet ? [m] : libres;
  // La liste montre 4 lignes : du début, ou tout en bas
  const debut = !m.objet && m.rang >= 16 ? libres.length - 16 : 0;
  p.poser(METIER, 0, 0);
  p.banniere(b, rang, 13, 26);
  p.objet(teinture, 33, 26, COULEUR[x.c].hex);
  if (m.objet) p.objet(objetMotif, 23, 45, '#e8dfc4'); else p.poser(EMPLACEMENT_MOTIF, 23, 45);
  p.poser(m.objet ? CURSEUR_INACTIF : CURSEUR, 119, debut ? 54 : 13);
  let choisi = null;
  liste.slice(debut, debut + 16).forEach((y, i) => {
    const px = 60 + i % 4 * 14, py = 13 + Math.floor(i / 4) * 14;
    p.poser(y === m ? CASE_CHOISIE : CASE_MOTIF, px, py);
    g.imageSmoothingEnabled = true;
    g.drawImage(imageMotif(y.id), px + 4, py + 2, 5, 10);
    if (y === m) choisi = [px, py];
  });
  g.imageSmoothingEnabled = false;
  g.drawImage(image(b, rang + 1), 141, 8, 20, 40);
  p.banniere(b, rang + 1, 143, 57);

  let n = 0;
  p.repere(++n, 12, 24);
  p.repere(++n, 50, 24);
  if (m.objet) p.repere(++n, 21, 60);
  if (debut) p.repere(++n, 125, 50);
  g.lineWidth = 1.5;
  g.strokeStyle = getComputedStyle(document.documentElement).getPropertyValue('--accent');
  g.strokeRect(choisi[0], choisi[1], 14, 14);
  if (!m.objet) p.repere(++n, choisi[0] - 1, choisi[1] - 1);
  p.repere(++n, 140, 55);
}

/** Les gestes à faire, dans l'ordre des repères du dessin : un texte, ou [texte, objet du catalogue]. */
function gestes(b, n) {
  const fond = COULEUR[b.fond];
  if (n === 1) return [[fond.laine + ' : une dans chaque case des deux rangées du haut', b.fond + '_wool'], [nomBaton + ' : au milieu de la rangée du bas', 'stick'], 'Récupérez la ' + fond.banniere.toLowerCase()];
  const x = b.motifs[n - 2], m = MOTIF[x.m];
  const l = ['Votre bannière' + (n === 2 ? '' : " de l'étape précédente"), [COULEUR[x.c].teinture, x.c + '_dye']];
  if (m.objet) l.push([m.objet.nom + ' : le motif est choisi tout seul, et cet objet vous reste', m.objet.id]);
  else {
    if (m.rang >= 16) l.push("Descendez la liste jusqu'en bas");
    l.push('Cliquez sur le motif « ' + m.nom + ' »');
  }
  return l.concat('Récupérez la bannière');
}

function afficherEtape(b, id, n) {
  const etape = composer(b).etapes[n - 1], total = b.motifs.length + 1, x = b.motifs[n - 2];
  etapeVue = n;
  $('etape-titre').textContent = n + '. ' + etape.titre;
  $('legende').textContent = '';
  gestes(b, n).forEach((geste, i) => {
    const li = creer('li'), [texte, objet] = Array.isArray(geste) ? geste : [geste];
    li.appendChild(creer('b', '', String(i + 1)));
    li.appendChild(creer('span', '', texte));
    if (objet) { Catalogue.lier(li, objet); li.setAttribute('aria-label', texte + '. Voir sa fiche'); }
    $('legende').appendChild(li);
  });

  const g = $('ecran').getContext('2d');
  $('ecran').setAttribute('aria-label', n === 1 ? "Interface de l'établi" : 'Interface du métier à tisser');
  g.setTransform(ZOOM, 0, 0, ZOOM, 0, 0);
  g.clearRect(0, 0, 176, 166);
  const objets = n === 1 ? [b.fond + '_wool', 'stick'] : [x.c + '_dye'].concat(MOTIF[x.m].objet ? MOTIF[x.m].objet.id : []);
  const page = location.hash;
  Promise.all(objets.map(item)).then((images) => {
    if (location.hash !== page) return;      // une autre étape a été ouverte entre-temps
    if (n === 1) dessinerEtabli(g, b, images); else dessinerMetier(g, b, n - 2, images);
  });

  const vers = (k) => () => { history.replaceState(history.state, '', '#etape/' + id + '/' + k); afficher(); };
  $('precedente').disabled = n === 1;
  $('suivante').disabled = n === total;
  $('precedente').onclick = vers(n - 1);
  $('suivante').onclick = vers(n + 1);
}
$('etape-retour').onclick = () => history.back();

Promise.all([charger('motifs.png'), charger('interface.png'), Catalogue.items().then(traduire).catch(() => {})])
  .then((images) => { preparerImages(images); preparerEditeur(); afficher(); })
  .catch(() => annoncer("Les motifs n'ont pas pu être chargés. Fermez puis rouvrez l'outil."));
