'use strict';

const $ = (id) => document.getElementById(id);

/* ---------- Réglages de chaque forme ---------- */

const PLAT = 256, VOLUME = 128;  // dimensions maximales
const diametre = (max, defaut) => ({ cle: 'd', nom: 'Diamètre', min: 1, max, defaut });
const largeur = (max, defaut) => ({ cle: 'l', nom: 'Largeur', min: 1, max, defaut });
const profondeur = (max, defaut) => ({ cle: 'p', nom: 'Profondeur', min: 1, max, defaut });
const hauteur = (defaut) => ({ cle: 'h', nom: 'Hauteur', min: 1, max: VOLUME, defaut });
const rotation = { cle: 'r', nom: 'Rotation en degrés', min: 0, max: 359, defaut: 0, pas: 5 };

const CHAMPS = {
  cercle: [diametre(PLAT, 21)],
  ellipse: [largeur(PLAT, 31), profondeur(PLAT, 21)],
  polygone: [{ cle: 'n', nom: 'Côtés', min: 3, max: 12, defaut: 6 },
    { cle: 'd', nom: 'Diamètre', min: 3, max: PLAT, defaut: 25, aide: 'Celui du cercle qui passe par toutes les pointes' }, rotation],
  etoile: [{ cle: 'n', nom: 'Branches', min: 3, max: 12, defaut: 5 }, { cle: 'd', nom: 'Diamètre', min: 5, max: PLAT, defaut: 31 },
    { cle: 'c', nom: 'Largeur des branches (%)', min: 10, max: 90, defaut: 40, pas: 5 }, rotation],
  sphere: [diametre(VOLUME, 15)],
  ellipsoide: [largeur(VOLUME, 21), profondeur(VOLUME, 15), hauteur(11)],
  dome: [diametre(VOLUME, 21), hauteur(11)],
  cylindre: [diametre(VOLUME, 11), hauteur(8)],
  cone: [diametre(VOLUME, 15), hauteur(15)],
  pyramide: [largeur(VOLUME, 21), profondeur(VOLUME, 21), hauteur(11)],
  tore: [{ cle: 'd', nom: 'Diamètre extérieur', min: 2, max: VOLUME, defaut: 25 },
    { cle: 'e', nom: "Épaisseur de l'anneau", min: 1, max: (v) => Math.floor(v.d / 2), defaut: 7 }]
};
const EPAISSEUR = { cle: 'epaisseur', nom: 'Épaisseur de la paroi', min: 1, max: 20, defaut: 1 };
const TEXTE_OUVERTE = { cylindre: 'Laisser le haut et le bas ouverts', autre: 'Laisser la base ouverte' };

/* ---------- État, gardé d'une fois sur l'autre ---------- */

function lire(cle) {
  try { return JSON.parse(localStorage.getItem(cle)) || {}; } catch (e) { return {}; }
}
function ecrire(cle, valeur) {
  try { localStorage.setItem(cle, JSON.stringify(valeur)); } catch (e) { /* stockage plein : l'outil marche quand même */ }
}

const maximum = (champ, valeurs) => (typeof champ.max === 'function' ? champ.max(valeurs) : champ.max);
const borner = (champ, valeurs, n) => Math.max(champ.min, Math.min(maximum(champ, valeurs), n));

const etat = lire('etat');
etat.forme = CHAMPS.hasOwnProperty(etat.forme) ? etat.forme : 'cercle';
etat.creuse = etat.creuse !== false;
etat.ouverte = etat.ouverte !== false;
const lues = etat.valeurs || {};
etat.valeurs = {};
Object.keys(CHAMPS).forEach((f) => {
  const v = etat.valeurs[f] = {};
  CHAMPS[f].forEach((c) => {
    const n = (lues[f] || {})[c.cle];
    v[c.cle] = borner(c, v, Number.isInteger(n) ? n : c.defaut);
  });
});
etat.epaisseur = borner(EPAISSEUR, etat, Number.isInteger(etat.epaisseur) ? etat.epaisseur : 1);
etat.couche = Number.isInteger(etat.couche) ? etat.couche : 0;
if (etat.vue !== 'plan') etat.vue = 'couches';     // en volume : vue de côté ou plan, jamais les deux

const faites = lire('faites');   // couches cochées de chaque forme : { signature: [numéros] }
let resultat = null;             // dernier calcul

const valeurs = () => etat.valeurs[etat.forme];
const estPlate = () => PLATES.includes(etat.forme);

/** Une forme et ses réglages : les couches cochées reviennent quand on retrouve les mêmes. */
function signature() {
  const paroi = etat.creuse ? '-creuse' + etat.epaisseur + (FACES[etat.forme] ? (etat.ouverte ? 'o' : 'f') : '') : '';
  return etat.forme + '-' + CHAMPS[etat.forme].map((c) => c.cle + valeurs()[c.cle]).join('-') + paroi;
}
const cochees = () => faites[signature()] || [];

/* ---------- Textes ---------- */

const nombre = (n) => String(n).replace(/\B(?=(\d{3})+$)/g, '\u202f');
const blocs = (n) => nombre(n) + (n > 1 ? ' blocs' : ' bloc');

function piles(n) {
  const p = Math.floor(n / 64), r = n % 64;
  if (!p) return "moins d'une pile";
  return nombre(p) + (p > 1 ? ' piles de 64' : ' pile de 64') + (r ? ' et ' + blocs(r) : '');
}

/* ---------- Champs ---------- */

function creer(balise, texte) {
  const e = document.createElement(balise);
  if (texte) e.textContent = texte;
  return e;
}

function champ(c, cible, change) {
  const boite = creer('div'), ligne = creer('div'), nom = creer('label', c.nom), saisie = creer('input'), aide = creer('small');
  boite.className = 'champ';
  saisie.id = 'champ-' + c.cle;
  nom.htmlFor = saisie.id;
  aide.id = saisie.id + '-aide';
  saisie.type = 'text';
  saisie.inputMode = 'numeric';
  saisie.autocomplete = 'off';
  saisie.value = cible[c.cle];
  saisie.setAttribute('aria-describedby', aide.id);
  const montrerAide = (erreur) => {
    saisie.setAttribute('aria-invalid', erreur);
    aide.textContent = erreur ? 'De ' + c.min + ' à ' + maximum(c, cible) : c.aide || '';
  };
  const mettre = (n) => {
    cible[c.cle] = borner(c, cible, n);
    saisie.value = cible[c.cle];
    montrerAide(false);
    change();
  };
  saisie.oninput = () => {
    const n = /^\d+$/.test(saisie.value.trim()) ? Number(saisie.value) : NaN;
    const bon = n >= c.min && n <= maximum(c, cible);
    montrerAide(!bon);
    if (bon) { cible[c.cle] = n; change(); }
  };
  saisie.onchange = () => {      // en quittant le champ : la valeur permise la plus proche
    const n = parseInt(saisie.value, 10);
    mettre(isNaN(n) ? cible[c.cle] : n);
  };
  const bouton = (signe, texte) => {
    const b = creer('button', signe > 0 ? '+' : '−');
    b.type = 'button';
    b.setAttribute('aria-label', texte + ' : ' + c.nom);
    b.onclick = () => mettre(cible[c.cle] + signe * (c.pas || 1));
    return b;
  };
  ligne.appendChild(bouton(-1, 'Diminuer'));
  ligne.appendChild(saisie);
  ligne.appendChild(bouton(1, 'Augmenter'));
  [nom, ligne, aide].forEach((e) => boite.appendChild(e));
  montrerAide(false);
  boite.corriger = () => {       // une autre dimension a changé la limite
    if (cible[c.cle] > maximum(c, cible)) { cible[c.cle] = maximum(c, cible); saisie.value = cible[c.cle]; }
  };
  return boite;
}

function afficherChamps() {
  $('forme').value = etat.forme;
  $('champs').textContent = '';
  CHAMPS[etat.forme].forEach((c) => $('champs').appendChild(champ(c, valeurs(), bientot)));
  afficherParoi();
}

function afficherParoi() {
  $('pleine').setAttribute('aria-pressed', !etat.creuse);
  $('creuse').setAttribute('aria-pressed', etat.creuse);
  $('paroi').hidden = !etat.creuse;
  $('ligne-ouverte').hidden = !etat.creuse || !FACES[etat.forme];
  $('ligne-ouverte').querySelector('span').textContent = TEXTE_OUVERTE[etat.forme] || TEXTE_OUVERTE.autre;
  $('ouverte').checked = etat.ouverte;
}

/* ---------- Calcul ---------- */

let attente = 0;
/** Attend la fin de la saisie : une grande forme demande un peu de temps sur un vieux téléphone. */
function bientot() {
  Array.from($('champs').children).forEach((b) => b.corriger());
  clearTimeout(attente);
  attente = setTimeout(recalculer, 150);
}

function recalculer() {
  clearTimeout(attente);
  resultat = calculer(etat.forme, valeurs(), etat.creuse, etat.epaisseur, etat.ouverte);
  etat.couche = Math.min(etat.couche, resultat.h - 1);
  $('total').textContent = blocs(resultat.total);
  $('piles').textContent = piles(resultat.total);
  const t = tailleReelle();
  $('taille').textContent = 'Taille au sol : ' + t.l + ' × ' + t.p + (estPlate() ? '' : ', hauteur : ' + resultat.h);
  $('couches').hidden = $('suivi').hidden = estPlate();
  choisirVue();
  $('curseur').max = resultat.h;
  const milieu = (n) => (n % 2 ? 1 : 2), n = milieu(resultat.l) * milieu(resultat.p);
  $('centre').textContent = n === 1 ? 'Centre : 1 bloc' : 'Centre : entre ' + n + ' blocs';
  if (!estPlate()) calculerProfil();
  preparerListe();
  regler(0);
  afficherCouche();
}

/** Montre la vue de côté ou le plan ; une forme à plat n'a que le plan. */
function choisirVue() {
  const plan = estPlate() || etat.vue === 'plan';
  $('cote').hidden = plan;
  $('dessus-plan').hidden = !plan;
  $('titre-plan').hidden = !estPlate();                 // en volume, le numéro de la couche est écrit juste au-dessus
  $('voir-couches').setAttribute('aria-pressed', String(!plan));
  $('voir-plan').setAttribute('aria-pressed', String(plan));
}
/** Une vue cachée n'a pas de taille : elle est redessinée en apparaissant. */
function changerVue(vue) {
  etat.vue = vue;
  choisirVue();
  regler(0);
  afficherCouche();
}

/** Place vraiment occupée : une étoile ou un polygone ne touche pas toujours les quatre bords. */
function tailleReelle() {
  const { l, p, blocs: b } = resultat;
  let x0 = l, x1 = -1, z0 = p, z1 = -1;
  for (let i = 0; i < b.length; i++) if (b[i]) {
    const x = i % l, z = Math.floor(i / l) % p;
    if (x < x0) x0 = x;
    if (x > x1) x1 = x;
    if (z < z0) z0 = z;
    if (z > z1) z1 = z;
  }
  return { l: x1 - x0 + 1, p: z1 - z0 + 1 };
}

/* ---------- Couches ---------- */

function afficherCouche() {
  ecrire('etat', etat);
  const y = etat.couche, n = resultat.parCouche[y];
  $('legende-dessous').hidden = y === 0;
  if (!estPlate()) {
    $('titre-couche').textContent = 'Couche ' + (y + 1) + ' sur ' + resultat.h;
    $('titre-couche').appendChild(creer('small', (y === 0 ? 'tout en bas' : y === resultat.h - 1 ? 'tout en haut' : 'en partant du bas') + ', ' + blocs(n) + ' à poser' + (n >= 64 ? ' (' + piles(n) + ')' : '')));
    $('legende-dessous').lastChild.textContent = 'Couche ' + y + ', juste en dessous';
    $('curseur').value = y + 1;
    $('dessous').disabled = y === 0;
    $('dessus').disabled = y === resultat.h - 1;
    afficherSuivi();
  }
  $('plan').setAttribute('aria-label', (estPlate() ? 'Plan' : 'Plan de la couche ' + (y + 1)) + ' : ' + blocs(n));
  dessiner();
}

function allerA(y) {
  etat.couche = Math.max(0, Math.min(resultat.h - 1, y));
  afficherCouche();
}

function preparerListe() {
  $('liste').textContent = '';
  if (estPlate()) return;
  resultat.parCouche.forEach((n, y) => {
    const li = creer('li'), coche = creer('input'), b = creer('button', 'Couche ' + (y + 1) + (y ? '' : ' (en bas)') + ' : ' + blocs(n));
    coche.type = 'checkbox';
    coche.setAttribute('aria-label', 'Couche ' + (y + 1) + ' terminée');
    coche.onchange = () => cocher(y, coche.checked);
    b.type = 'button';
    b.onclick = () => { allerA(y); Page.montrer($('couches')); };
    li.appendChild(coche);
    li.appendChild(b);
    $('liste').appendChild(li);
  });
}

function cocher(y, oui) {
  const l = cochees().filter((k) => k !== y);
  if (oui) l.push(y);
  if (l.length) faites[signature()] = l; else delete faites[signature()];
  ecrire('faites', faites);
  afficherSuivi();
}

function afficherSuivi() {
  const l = cochees(), reste = resultat.parCouche.reduce((s, n, y) => s + (l.includes(y) ? 0 : n), 0);
  $('faite').checked = l.includes(etat.couche);
  $('texte-faite').textContent = 'Couche ' + (etat.couche + 1) + ' terminée';
  $('avancement').textContent = !l.length ? 'Aucune couche terminée.'
    : reste ? l.length + (l.length > 1 ? ' couches terminées' : ' couche terminée') + ' sur ' + resultat.h + '. Reste ' + blocs(reste) + '\u00a0: ' + piles(reste) + '.'
      : 'Toutes les couches sont terminées.';
  dessinerProfil(l);
  $('decocher').disabled = !l.length;
  Array.from($('liste').children).forEach((li, y) => {
    li.firstChild.checked = l.includes(y);
    li.lastChild.setAttribute('aria-current', y === etat.couche);
  });
}

/* ---------- Vue de côté : une ligne par couche, la première en bas ---------- */

let largeurs = [];               // pour chaque couche, les colonnes occupées
function calculerProfil() {
  const { l, p, h, blocs: b } = resultat;
  largeurs = [];
  for (let y = 0; y < h; y++) {
    const ligne = new Uint8Array(l);
    for (let i = 0, d = y * p * l; i < p * l; i++) if (b[d + i]) ligne[i % l] = 1;
    largeurs.push(ligne);
  }
}
function dessinerProfil(finies) {
  const c = $('profil'), dpr = window.devicePixelRatio || 1, large = c.clientWidth, { l, h } = resultat;
  if (!large) return;
  const cote = Math.min(20, (large - 16) / l, 200 / h), haut = Math.max(48, h * cote + 16);
  c.style.height = haut + 'px';
  c.width = Math.round(large * dpr);
  c.height = Math.round(haut * dpr);
  c.setAttribute('aria-label', 'Vue de côté, couche ' + (etat.couche + 1) + ' choisie');
  const g = c.getContext('2d'), styles = getComputedStyle(document.documentElement), couleur = (nom) => styles.getPropertyValue('--' + nom).trim();
  const x0 = (large - l * cote) / 2, y0 = (haut + h * cote) / 2, px = (x) => Math.round((x0 + x * cote) * dpr), py = (y) => Math.round((y0 - y * cote) * dpr);
  const fente = cote >= 6 ? Math.round(dpr) : 0;
  largeurs.forEach((ligne, y) => {
    const choisie = y === etat.couche, faite = finies.includes(y);
    g.fillStyle = couleur(choisie ? 'accent' : faite ? 'valide' : 'discret');
    g.globalAlpha = choisie || faite ? 1 : .5;
    for (let x = 0; x < l; x++) {
      if (!ligne[x]) continue;
      const debut = x;
      while (x + 1 < l && ligne[x + 1]) x++;
      g.fillRect(px(debut), py(y + 1), px(x + 1) - px(debut), Math.max(1, py(y) - py(y + 1) - fente));
    }
  });
  // Un repère sur les bords, pour trouver la couche choisie même quand elle est très fine
  g.globalAlpha = 1;
  g.fillStyle = couleur('accent');
  const m = (py(etat.couche) + py(etat.couche + 1)) / 2, e = 6 * dpr;
  [[0, e], [c.width, c.width - e]].forEach((t) => { g.beginPath(); g.moveTo(t[0], m - e); g.lineTo(t[1], m); g.lineTo(t[0], m + e); g.fill(); });
}
$('profil').onclick = (e) => {
  const r = $('profil').getBoundingClientRect(), { l, h } = resultat, cote = Math.min(20, (r.width - 16) / l, 200 / h);
  allerA(Math.floor(((r.height + h * cote) / 2 - (e.clientY - r.top)) / cote));
};

/* ---------- Plan ---------- */

const CASE_MAX = 48;             // taille d'un bloc au plus fort zoom, en pixels
let taille = 1;                  // taille actuelle d'un bloc
let ajuste = 1;                  // taille qui montre toute la forme

/** Change le zoom. 0 : tout voir. Le point du plan placé en [de] arrive en [vers] (positions dans la vue, au milieu par défaut). */
function regler(demande, de, vers) {
  const vue = $('vue'), cote = Math.min(vue.clientWidth, Math.round(window.innerHeight * .7));
  if (!cote) return;
  vue.style.height = cote + 'px';
  ajuste = Math.min(CASE_MAX, vue.clientWidth / (resultat.l + 1), cote / (resultat.p + 1));
  de = de || { x: vue.clientWidth / 2, y: vue.clientHeight / 2 };
  vers = vers || de;
  const avant = taille, cx = vue.scrollLeft + de.x, cy = vue.scrollTop + de.y;
  const { x0, y0 } = marges();
  taille = Math.max(ajuste, Math.min(CASE_MAX, demande || ajuste));
  $('espace').style.width = taille > ajuste ? Math.ceil((resultat.l + 1) * taille) + 'px' : '100%';
  $('espace').style.height = taille > ajuste ? Math.ceil((resultat.p + 1) * taille) + 'px' : '100%';
  const m = marges();
  vue.scrollLeft = (cx - x0) / avant * taille + m.x0 - vers.x;
  vue.scrollTop = (cy - y0) / avant * taille + m.y0 - vers.y;
  $('entier').hidden = taille <= ajuste;
}

/** Position du coin de la forme : elle reste au milieu quand elle est plus petite que la vue. */
function marges() {
  const vue = $('vue');
  return {
    x0: (Math.max(vue.clientWidth, (resultat.l + 1) * taille) - resultat.l * taille) / 2,
    y0: (Math.max(vue.clientHeight, (resultat.p + 1) * taille) - resultat.p * taille) / 2
  };
}

/** Ne dessine que la partie visible : une grande forme zoomée ne tiendrait pas dans une image. */
function dessiner() {
  const vue = $('vue'), c = $('plan'), g = c.getContext('2d'), dpr = window.devicePixelRatio || 1;
  const lv = vue.clientWidth, hv = vue.clientHeight, { l, p, blocs: b } = resultat;
  if (!lv) return;
  if (c.width !== Math.round(lv * dpr) || c.height !== Math.round(hv * dpr)) {
    c.width = Math.round(lv * dpr); c.height = Math.round(hv * dpr);
    c.style.width = lv + 'px'; c.style.height = hv + 'px';
  }
  const m = marges(), x0 = m.x0 - vue.scrollLeft, y0 = m.y0 - vue.scrollTop;
  // Bords arrondis au pixel de l'écran : pas de fentes entre les blocs
  const px = (i) => Math.round((x0 + i * taille) * dpr), pz = (i) => Math.round((y0 + i * taille) * dpr);
  const iA = Math.max(0, Math.floor(-x0 / taille)), iB = Math.min(l, Math.ceil((lv - x0) / taille));
  const jA = Math.max(0, Math.floor(-y0 / taille)), jB = Math.min(p, Math.ceil((hv - y0) / taille));
  const styles = getComputedStyle(document.documentElement), couleur = (nom) => styles.getPropertyValue('--' + nom).trim();
  g.clearRect(0, 0, c.width, c.height);

  const remplir = (y) => {
    for (let z = jA; z < jB; z++) for (let x = iA; x < iB; x++) {
      if (!b[(y * p + z) * l + x]) continue;
      const debut = x;
      while (x + 1 < iB && b[(y * p + z) * l + x + 1]) x++;
      g.fillRect(px(debut), pz(z), px(x + 1) - px(debut), pz(z + 1) - pz(z));
    }
  };
  g.fillStyle = couleur('accent');
  if (etat.couche > 0) { g.globalAlpha = .3; remplir(etat.couche - 1); g.globalAlpha = 1; }
  remplir(etat.couche);

  const trait = (vertical, i, e) => {
    const k = vertical ? px(i) : pz(i), d = Math.floor(e / 2);
    if (vertical) g.fillRect(k - d, pz(jA), e, pz(jB) - pz(jA)); else g.fillRect(px(iA), k - d, px(iB) - px(iA), e);
  };
  $('legende-traits').hidden = taille < 5;
  if (taille >= 5) {
    const fin = Math.max(1, Math.round(dpr / 2)), epais = Math.max(2, Math.round(dpr * 1.5));
    [0, 1].forEach((gras) => {
      g.fillStyle = couleur(gras ? 'discret' : 'ligne');
      for (let i = iA; i <= iB; i++) if ((i % 5 === 0) === Boolean(gras)) trait(true, i, gras ? epais : fin);
      for (let j = jA; j <= jB; j++) if ((j % 5 === 0) === Boolean(gras)) trait(false, j, gras ? epais : fin);
    });
  }

  // Centre : la rangée du milieu si la dimension est impaire, sinon la ligne entre les deux du milieu
  g.fillStyle = couleur('valide');
  const axe = (vertical, n) => {
    const k = vertical ? px : pz;
    if (n % 2 === 0) { trait(vertical, n / 2, Math.max(2, Math.round(dpr * 2))); return; }
    const a = k((n - 1) / 2), e = Math.max(1, k((n + 1) / 2) - a);
    g.globalAlpha = .45;
    if (vertical) g.fillRect(a, pz(jA), e, pz(jB) - pz(jA)); else g.fillRect(px(iA), a, px(iB) - px(iA), e);
    g.globalAlpha = 1;
  };
  axe(true, l);
  axe(false, p);
}

/* ---------- Boutons ---------- */

$('forme').onchange = () => { etat.forme = $('forme').value; etat.couche = 0; afficherChamps(); recalculer(); };
$('pleine').onclick = () => { etat.creuse = false; afficherParoi(); recalculer(); };
$('creuse').onclick = () => { etat.creuse = true; afficherParoi(); recalculer(); };
$('ouverte').onchange = () => { etat.ouverte = $('ouverte').checked; recalculer(); };
$('voir-couches').onclick = () => changerVue('couches');
$('voir-plan').onclick = () => changerVue('plan');
$('dessous').onclick = () => allerA(etat.couche - 1);
$('dessus').onclick = () => allerA(etat.couche + 1);
$('curseur').oninput = () => allerA(Number($('curseur').value) - 1);
$('faite').onchange = () => cocher(etat.couche, $('faite').checked);
$('decocher').onclick = () => $('question').showModal();
$('non').onclick = () => $('question').close();
$('oui').onclick = () => { delete faites[signature()]; ecrire('faites', faites); $('question').close(); afficherSuivi(); };

/* Zoom avec deux doigts ; un seul doigt fait défiler le plan. */
let pince = null;                // { ecart, x, y } au dernier mouvement
function lireDoigts(e) {
  const r = $('vue').getBoundingClientRect(), a = e.touches[0], b = e.touches[1];
  return { ecart: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) || 1, x: (a.clientX + b.clientX) / 2 - r.left, y: (a.clientY + b.clientY) / 2 - r.top };
}
$('vue').addEventListener('touchstart', (e) => {
  if (e.touches.length !== 2) { pince = null; return; }
  e.preventDefault();
  pince = lireDoigts(e);
}, { passive: false });
$('vue').addEventListener('touchmove', (e) => {
  if (!pince || e.touches.length !== 2) return;
  e.preventDefault();
  const d = lireDoigts(e);
  regler(taille * d.ecart / pince.ecart, pince, d);
  pince = d;
  requestAnimationFrame(dessiner);
}, { passive: false });
['touchend', 'touchcancel'].forEach((t) => $('vue').addEventListener(t, () => { pince = null; }));
const endroit = (e) => { const r = $('vue').getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
$('vue').ondblclick = (e) => { regler(taille > ajuste ? 0 : Math.max(24, ajuste * 2.5), endroit(e)); dessiner(); };
// Sur ordinateur : Ctrl et la molette, ou les touches + et -
$('vue').addEventListener('wheel', (e) => { if (!e.ctrlKey) return; e.preventDefault(); regler(taille * Math.exp(-e.deltaY / 300), endroit(e)); dessiner(); }, { passive: false });
$('vue').onkeydown = (e) => { const k = { '+': 1.5, '-': 1 / 1.5 }[e.key]; if (k) { regler(taille * k); dessiner(); } };
$('entier').onclick = () => { regler(0); dessiner(); };
$('vue').onscroll = () => requestAnimationFrame(dessiner);
let largeurVue = 0;
const largeurVisible = () => $('vue').clientWidth || $('profil').clientWidth;
window.onresize = () => {        // rotation du téléphone, pas l'ouverture du clavier
  if (largeurVisible() === largeurVue) return;
  largeurVue = largeurVisible();
  regler(0);
  dessiner();
  if (!estPlate()) dessinerProfil(cochees());
};

$('paroi').appendChild(champ(EPAISSEUR, etat, bientot));
afficherChamps();
recalculer();
largeurVue = largeurVisible();
