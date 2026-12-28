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
  if (texte) e.textContent = texte;
  return e;
}

/* ---------- Dessin ---------- */

let planche = null;              // pixels de motifs.png

function chargerPlanche() {
  return new Promise((ok, echec) => {
    const image = new Image();
    image.onload = () => {
      const c = document.createElement('canvas');
      c.width = image.width; c.height = image.height;
      const g = c.getContext('2d');
      g.drawImage(image, 0, 0);
      planche = g.getImageData(0, 0, c.width, c.height);
      ok();
    };
    image.onerror = echec;
    image.src = 'motifs.png';
  });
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
  const [page, id] = location.hash.slice(1).split('/');
  const montree = page === 'fiche' ? (id ? trouver(id) : brouillon) : null;
  const vue = montree ? 'fiche' : page === 'editeur' ? 'editeur' : 'accueil';
  ['accueil', 'editeur', 'fiche'].forEach((v) => { $(v).hidden = v !== vue; });
  if (vue === 'fiche') afficherFiche(montree, !id);
  else if (vue === 'editeur') afficherEditeur();
  else afficherAccueil();
  window.scrollTo(0, 0);
}
window.onpopstate = afficher;
document.querySelectorAll('.retour').forEach((b) => { b.onclick = accueil; });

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
  bannieres.forEach((b) => {
    const carte = creer('button');
    carte.type = 'button';
    carte.appendChild(image(b));
    carte.appendChild(creer('span', '', b.nom));
    carte.onclick = () => aller('fiche/' + b.id);
    $('liste').appendChild(carte);
  });
}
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
$('voir-fiche').onclick = () => aller('fiche');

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
  if (focus) zone.children[choix].focus();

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

/** Tout le contenu de la fiche, utilisé pour l'écran et pour la copie en texte. */
function composer(b) {
  const fond = COULEUR[b.fond], teintures = {}, objets = {};
  b.motifs.forEach((x) => {
    teintures[x.c] = (teintures[x.c] || 0) + 1;
    if (MOTIF[x.m].objet) objets[MOTIF[x.m].objet.id] = MOTIF[x.m].objet;
  });
  const materiel = [
    { id: b.fond + '_wool', nom: fond.laine, nombre: 6, couleur: fond.hex },
    { id: 'stick', nom: 'Bâton', nombre: 1 }];
  if (b.motifs.length) materiel.push({ id: 'loom', nom: 'Métier à tisser', nombre: 1, note: 'Réutilisable' });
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
      jeu: 'Nom dans le jeu : ' + m.jeu.replace('{c}', COULEUR[x.c].jeu)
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

function afficherFiche(b, estBrouillon) {
  const fiche = composer(b);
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
    $('materiel').appendChild(li);
  });

  $('etapes').textContent = '';
  fiche.etapes.forEach((e, i) => {
    const li = creer('li', 'carte'), texte = creer('div');
    texte.appendChild(creer('h3', '', (i + 1) + '. ' + e.titre));
    texte.appendChild(creer('p', '', e.texte));
    if (e.motif) {
      const place = creer('p', 'place');
      place.appendChild(imageMotif(e.motif));
      place.appendChild(creer('span', '', e.place));
      texte.appendChild(place);
      texte.appendChild(creer('small', '', e.jeu));
    }
    li.appendChild(image(b, i));
    li.appendChild(texte);
    $('etapes').appendChild(li);
  });

  $('astuces').textContent = '';
  fiche.astuces.forEach((a) => $('astuces').appendChild(creer('li', '', a)));
}

chargerPlanche().then(() => { preparerEditeur(); afficher(); })
  .catch(() => annoncer("Les motifs n'ont pas pu être chargés. Fermez puis rouvrez l'outil."));
