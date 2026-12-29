'use strict';

const $ = (id) => document.getElementById(id);
const APPAREIL = {
  four: { nom: 'Four', un: 'Un four', des: 'fours', bloc: 'furnace' },
  haut_fourneau: { nom: 'Haut fourneau', un: 'Un haut fourneau', des: 'hauts fourneaux', bloc: 'blast_furnace' },
  fumoir: { nom: 'Fumoir', un: 'Un fumoir', des: 'fumoirs', bloc: 'smoker' },
  feu_de_camp: { nom: 'Feu de camp', un: 'Un feu de camp', des: 'feux de camp', bloc: 'campfire' },
};
const ORDRE = ['haut_fourneau', 'fumoir', 'four', 'feu_de_camp'];

/* ---------- État, gardé d'une fois sur l'autre ---------- */

function lire() {
  try { return JSON.parse(localStorage.getItem('etat')) || {}; } catch (e) { return {}; }
}
const etat = lire();              // { objet, quantite, nombre, appareil, combustible: '' pour le choix automatique }
const entier = (n, max) => Number.isInteger(n) && n >= 1 && n <= max;
if (!entier(etat.quantite, 9999)) etat.quantite = 64;
if (!entier(etat.nombre, 99)) etat.nombre = 1;
delete etat.possedes;             // cases à cocher de la version 1.0.0
if (!COMBUSTIBLES.some((c) => c.id === etat.combustible)) etat.combustible = '';
function noter() {
  try { localStorage.setItem('etat', JSON.stringify(etat)); } catch (e) { /* mémoire pleine : on continue sans garder */ }
}

/* ---------- Catalogue ---------- */

const NOMS = {}, PILES = {}, CUISSONS = {};       // CUISSONS : objet → { appareil: résultat }
let objets = [];
const nom = (id) => NOMS.hasOwnProperty(id) ? NOMS[id] : id;

function charger() {
  $('panne').hidden = $('reessayer').hidden = true;
  const json = (f) => fetch('/catalogue/' + f).then((r) => { if (!r.ok) throw new Error(f); return r.json(); });
  Promise.all([json('recettes.json'), Catalogue.items()]).then((r) => {
    r[1].forEach((i) => { NOMS[i.id] = i.nom; PILES[i.id] = i.pile; });
    Object.keys(APPAREIL).forEach((a) => { APPAREIL[a].nom = Catalogue.nom(APPAREIL[a].bloc, APPAREIL[a].nom); });
    // Une famille d'un ou deux objets porte leur nom ; les autres gardent le leur
    COMBUSTIBLES.forEach((c) => { if (c.items.length < 3 && c.items.every(Catalogue.connu)) c.nom = c.items.map(nom).sort().join(' ou '); });
    Object.keys(r[0]).forEach((resultat) => r[0][resultat].forEach((x) => {
      if (!APPAREILS.hasOwnProperty(x.type) || !x.grille[0]) return;
      x.grille[0].forEach((id) => { (CUISSONS[id] = CUISSONS[id] || {})[x.type] = resultat; });
    }));
    objets = Object.keys(CUISSONS).sort((a, b) => nom(a).localeCompare(nom(b), 'fr'));
    if (!objets.length) throw new Error('rien à cuire');
    if (!CUISSONS.hasOwnProperty(etat.objet)) etat.objet = CUISSONS.raw_iron ? 'raw_iron' : objets[0];
    $('outil').hidden = false;
    $('quantite').value = etat.quantite;
    $('nombre').value = etat.nombre;
    afficher();
  }).catch((e) => {
    $('panne').textContent = e.message === 'rien à cuire' ? 'Ce catalogue ne contient aucune recette de cuisson.' : 'Le catalogue ne répond pas : les recettes sont indisponibles.';
    $('panne').hidden = $('reessayer').hidden = false;
  });
}

/* ---------- Affichage ---------- */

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
/** [ids] : tous les objets possibles, montrés l'un après l'autre. */
function bouton(e, id, texte, aide, ids) {
  const t = creer('span', '', texte), v = vignette(id);
  e.textContent = '';
  if (aide) t.appendChild(creer('small', '', aide));
  e.appendChild(v);
  e.appendChild(t);
  if (ids) Catalogue.tourner(v, ids);
}
const milliers = (n) => String(n).replace(/\B(?=(\d{3})+$)/g, '\u202f');
const pluriel = (n, un, des) => milliers(n) + '\u00a0' + (n > 1 ? des : un);
function temps(ticks) {
  const s = Math.ceil(ticks / 20), h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), r = s % 60;
  return [h && h + '\u00a0h', m && m + '\u00a0min', r && r + '\u00a0s'].filter(Boolean).join(' ');
}
/** 130 unités d'un objet qui s'empile par 64 : « 2 piles et 2 ». */
function piles(n, pile) {
  if (pile <= 1 || n <= pile) return '';
  const p = Math.floor(n / pile), r = n % pile;
  return ' (' + pluriel(p, 'pile', 'piles') + (r ? ' et ' + r : '') + ')';
}
const perdu = (p) => p < 0.01 ? 'tout est utilisé' : 'il reste de quoi cuire ' + (Math.round(p * 10) / 10 || 0.1).toString().replace('.', ',') + ' objet' + (p >= 2 ? 's' : '') + ' de plus';
/** Une case arrondie, comme dans les recettes du catalogue. */
function caseRecette(id, nombre, titre) {
  const b = creer('button', 'case-recette');
  b.type = 'button';
  b.appendChild(vignette(id));
  if (nombre > 1) b.appendChild(creer('b', '', milliers(nombre)));
  b.setAttribute('aria-label', titre + ' : ' + (nombre > 1 ? nombre + ' × ' : '') + nom(id));
  return Catalogue.lier(b, id);
}
const quantiteDe = (n, c) => milliers(n) + ' × ' + c.nom;

function afficher() {
  const possibles = CUISSONS[etat.objet], liste = ORDRE.filter((a) => possibles[a]);
  if (!possibles[etat.appareil]) etat.appareil = liste[0];
  noter();
  const a = APPAREILS[etat.appareil], info = APPAREIL[etat.appareil], q = etat.quantite, n = etat.nombre;
  bouton($('objet'), etat.objet, nom(etat.objet), 'Toucher pour changer');
  Catalogue.lier($('voir-fiche'), etat.objet);

  $('appareils').textContent = '';
  liste.forEach((x) => {
    const b = creer('button', 'choix-objet');
    b.type = 'button';
    bouton(b, APPAREIL[x].bloc, APPAREIL[x].nom, temps(duree(APPAREILS[x], q, n)));
    b.setAttribute('aria-pressed', String(x === etat.appareil));
    b.onclick = () => { etat.appareil = x; afficher(); Page.focus($('appareils').children[liste.indexOf(x)]); };
    $('appareils').appendChild(b);
  });

  const donne = possibles[etat.appareil];
  $('recette').textContent = $('repartition').textContent = '';
  const fleche = () => { const f = creer('span', 'vers', '→'); f.setAttribute('aria-hidden', 'true'); return f; };
  [caseRecette(etat.objet, q, 'À cuire'), fleche(), caseRecette(info.bloc, n, 'Appareil'), fleche(), caseRecette(donne, q, 'Résultat')]
    .forEach((e) => $('recette').appendChild(e));
  $('recette').lastChild.classList.add('obtenu');
  $('obtenu').textContent = 'Vous obtenez';
  $('obtenu').appendChild(creer('strong', '', milliers(q) + ' × ' + nom(donne) + piles(q, PILES[donne])));

  let groupes = repartition(q, n), meilleur = null;
  $('combustible').hidden = Boolean(a.places);
  if (!a.places) {
    const tous = comparer(a, COMBUSTIBLES, q, n), auto = tous.find((x) => x.combustible.courant) || tous[0];
    meilleur = tous.find((x) => x.combustible.id === etat.combustible) || auto;
    groupes = meilleur.groupes;
    const c = meilleur.combustible;
    bouton($('combustible'), c.image, 'Combustible\u00a0: ' + quantiteDe(meilleur.total, c) + piles(meilleur.total, PILES[c.image]),
      (etat.combustible ? '' : 'Le plus économique\u00a0: ') + perdu(meilleur.perte) + '. Toucher pour changer.', c.items);
    afficherListe(tous, auto);
  }
  $('duree').textContent = 'en ';
  $('duree').appendChild(creer('strong', '', temps(meilleur ? meilleur.ticks : duree(a, q, n))));
  if (a.places) $('duree').appendChild(creer('span', '', ', sans combustible'));

  groupes.forEach((g) => {
    const seul = g.appareils === 1;
    $('repartition').appendChild(creer('li', '', (n === 1 ? 'Dans l\'appareil' : seul ? info.un : g.appareils + ' ' + info.des) + '\u00a0: ' + pluriel(g.objets, 'objet', 'objets')
      + (g.combustible ? ' et ' + pluriel(g.combustible, 'combustible', 'combustibles') : '') + (seul ? '' : ' dans chacun')));
  });
  const servis = groupes.reduce((s, g) => s + g.appareils, 0), notes = [], plus = groupes[0].objets, pile = PILES[etat.objet] || 64;
  if (servis < n) notes.push(pluriel(n - servis, 'appareil reste vide', 'appareils restent vides') + '.');
  if (a.places) {
    notes.push('Un feu de camp cuit ' + a.places + ' objets à la fois. Posez-les à la main, puis remettez-en dès qu\'ils tombent cuits.');
    if (plus > a.places) notes.push('Il faut ' + Math.ceil(plus / a.places) + ' tournées.');
  } else {
    if (plus > pile) notes.push('Une case ne contient que ' + pile + ' objets : rechargez l\'appareil, ou utilisez des entonnoirs.');
    if (meilleur && meilleur.groupes[0].combustible > (PILES[meilleur.combustible.image] || 64)) notes.push('Le combustible ne tient pas dans une seule case : remettez-en en cours de route.');
    notes.push('La durée suppose que l\'appareil ne s\'arrête jamais.');
  }
  $('remarque').textContent = notes.join(' ');
}

/** Les combustibles, du plus économique au moins économique. */
function afficherListe(resultats, auto) {
  $('aide-combustible').textContent = 'Pour ' + milliers(etat.quantite) + ' × ' + nom(etat.objet) + '. Du plus économique au moins économique.';
  $('liste').textContent = '';
  const ajouter = (id, image, texte, aide, ids) => {
    const li = creer('li'), b = creer('button', 'choix-objet');
    b.type = 'button';
    bouton(b, image, texte, aide, ids);
    b.setAttribute('aria-pressed', String(etat.combustible === id));
    b.onclick = () => { etat.combustible = id; $('choisir-combustible').close(); afficher(); };
    li.appendChild(b);
    $('liste').appendChild(li);
    return li;
  };
  ajouter('', auto.combustible.image, 'Choix automatique', 'Le plus économique des combustibles courants\u00a0: ' + quantiteDe(auto.total, auto.combustible), auto.combustible.items);
  resultats.forEach((r) => {
    const c = r.combustible, li = ajouter(c.id, c.image, quantiteDe(r.total, c) + piles(r.total, PILES[c.image]), perdu(r.perte).replace(/^./, (x) => x.toUpperCase()), c.items);
    if (c.items.length < 3) return;      // un ou deux objets : leur nom est déjà écrit
    const d = creer('details'), tous = creer('div', 'famille');
    d.appendChild(creer('summary', '', 'Voir les ' + c.items.length + ' objets possibles'));
    c.items.slice().sort((x, y) => nom(x).localeCompare(nom(y), 'fr')).forEach((id) => {
      const b = creer('button', '', nom(id));
      b.type = 'button';
      tous.appendChild(Catalogue.lier(b, id));
    });
    d.appendChild(tous);
    li.appendChild(d);
  });
}
$('combustible').onclick = () => { $('choisir-combustible').showModal(); $('choisir-combustible').scrollTop = 0; };
$('fermer-combustible').onclick = () => $('choisir-combustible').close();

/* ---------- Choix de l'objet ---------- */

const sansAccent = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/œ/g, 'oe');
const resultatDe = (id) => CUISSONS[id][ORDRE.find((a) => CUISSONS[id][a])];
function filtrer() {
  const mots = sansAccent($('recherche').value).split(/\s+/).filter(Boolean);
  const liste = objets.filter((id) => { const t = sansAccent(nom(id) + ' ' + nom(resultatDe(id))); return mots.every((m) => t.indexOf(m) >= 0); });
  $('trouves').textContent = liste.length ? pluriel(liste.length, 'objet', 'objets') : 'Aucun objet à cuire ne porte ce nom.';
  $('objets').textContent = '';
  liste.forEach((id) => {
    const li = creer('li'), b = creer('button', 'choix-objet');
    b.type = 'button';
    bouton(b, id, nom(id), 'Donne\u00a0: ' + nom(resultatDe(id)));
    b.onclick = () => { etat.objet = id; etat.appareil = ''; $('choisir').close(); afficher(); };
    li.appendChild(b);
    $('objets').appendChild(li);
  });
}
$('objet').onclick = () => { $('recherche').value = ''; $('choisir').showModal(); filtrer(); $('choisir').scrollTop = 0; };
$('recherche').oninput = filtrer;
$('fermer').onclick = () => $('choisir').close();

/* ---------- Démarrage ---------- */

[['quantite', 9999], ['nombre', 99]].forEach((x) => {
  const e = $(x[0]);
  e.oninput = () => {
    const n = Number(e.value), bon = e.value !== '' && entier(n, x[1]);
    e.setAttribute('aria-invalid', String(!bon));
    if (bon) { etat[x[0]] = n; afficher(); }
  };
  e.onblur = () => { e.value = etat[x[0]]; e.setAttribute('aria-invalid', 'false'); };
});
$('reessayer').onclick = charger;
$('version').textContent = VERSION_JEU;
charger();
