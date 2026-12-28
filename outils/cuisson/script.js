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
const etat = lire();              // { objet, quantite, nombre, appareil, possedes: { combustible: vrai ou faux } }
const entier = (n, max) => Number.isInteger(n) && n >= 1 && n <= max;
if (!entier(etat.quantite, 9999)) etat.quantite = 64;
if (!entier(etat.nombre, 99)) etat.nombre = 1;
const lus = etat.possedes || {};
etat.possedes = {};
COMBUSTIBLES.forEach((c) => { etat.possedes[c.id] = typeof lus[c.id] === 'boolean' ? lus[c.id] : c.courant; });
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
function bouton(e, id, texte, aide) {
  const t = creer('span', '', texte);
  e.textContent = '';
  if (aide) t.appendChild(creer('small', '', aide));
  e.appendChild(vignette(id));
  e.appendChild(t);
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
const perdu = (p) => p < 0.01 ? 'Rien n\'est perdu' : 'Perte\u00a0: de quoi cuire ' + (Math.round(p * 10) / 10 || 0.1).toString().replace('.', ',') + ' objet' + (p >= 2 ? 's' : '') + ' de plus';
const quantiteDe = (n, c) => milliers(n) + ' × ' + c.nom;

function afficher() {
  const possibles = CUISSONS[etat.objet], liste = ORDRE.filter((a) => possibles[a]);
  if (!possibles[etat.appareil]) etat.appareil = liste[0];
  noter();
  const a = APPAREILS[etat.appareil], info = APPAREIL[etat.appareil], q = etat.quantite, n = etat.nombre;
  bouton($('objet'), etat.objet, nom(etat.objet), 'Donne\u00a0: ' + nom(possibles[etat.appareil]));
  Catalogue.lier($('voir-fiche'), etat.objet);

  $('appareils').textContent = '';
  liste.forEach((x) => {
    const b = creer('button', 'choix-objet');
    b.type = 'button';
    bouton(b, APPAREIL[x].bloc, APPAREIL[x].nom, temps(duree(APPAREILS[x], q, n)));
    b.setAttribute('aria-pressed', String(x === etat.appareil));
    b.onclick = () => { etat.appareil = x; afficher(); $('appareils').children[liste.indexOf(x)].focus(); };
    $('appareils').appendChild(b);
  });

  $('conseil').textContent = $('repartition').textContent = '';
  $('combustibles').hidden = Boolean(a.places);
  let groupes = repartition(q, n), meilleur = null;
  if (!a.places) {
    const tous = comparer(a, COMBUSTIBLES, q, n), miens = tous.filter((x) => etat.possedes[x.combustible.id]);
    meilleur = miens[0] || null;
    afficherListe(miens.concat(tous.filter((x) => !etat.possedes[x.combustible.id])));
    if (meilleur) {
      const c = meilleur.combustible, t = creer('div');
      groupes = meilleur.groupes;
      t.appendChild(creer('small', '', 'Combustible le plus économique'));
      t.appendChild(creer('strong', '', quantiteDe(meilleur.total, c) + piles(meilleur.total, PILES[c.image])));
      t.appendChild(creer('small', '', perdu(meilleur.perte) + '.'));
      $('conseil').appendChild(Catalogue.lier(vignette(c.image), c.image));
      $('conseil').appendChild(t);
    } else $('conseil').appendChild(creer('span', 'vignette')), $('conseil').appendChild(creer('div', '', 'Cochez au moins un combustible ci-dessous.'));
  } else {
    $('conseil').appendChild(Catalogue.lier(vignette('campfire'), 'campfire'));
    $('conseil').appendChild(creer('strong', '', 'Aucun combustible'));
  }
  $('duree').textContent = temps(meilleur ? meilleur.ticks : duree(a, q, n));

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

function afficherListe(resultats) {
  const ouverts = [].map.call(document.querySelectorAll('#liste details[open]'), (d) => d.dataset.id);
  $('liste').textContent = '';
  resultats.forEach((r) => {
    const c = r.combustible, li = creer('li', 'carte' + (etat.possedes[c.id] ? '' : ' absent')), l = creer('label'), i = creer('input'), t = creer('span', '', c.nom);
    i.type = 'checkbox';
    i.id = 'c-' + c.id;
    i.checked = etat.possedes[c.id];
    i.onchange = () => { etat.possedes[c.id] = i.checked; afficher(); $(i.id).focus(); };
    t.appendChild(creer('small', '', 'Il en faut ' + milliers(r.total) + piles(r.total, PILES[c.image])));
    t.appendChild(creer('small', '', perdu(r.perte)));
    l.appendChild(i);
    l.appendChild(Catalogue.lier(vignette(c.image), c.image));
    l.appendChild(t);
    li.appendChild(l);
    if (c.items.length > 1) {
      const d = creer('details');
      d.dataset.id = c.id;
      d.open = ouverts.indexOf(c.id) >= 0;
      d.appendChild(creer('summary', '', 'Voir les ' + c.items.length + ' objets possibles'));
      const tous = creer('div', 'famille');
      c.items.slice().sort((x, y) => nom(x).localeCompare(nom(y), 'fr')).forEach((id) => {
        const b = creer('button', '', nom(id));
        b.type = 'button';
        tous.appendChild(Catalogue.lier(b, id));
      });
      d.appendChild(tous);
      li.appendChild(d);
    }
    $('liste').appendChild(li);
  });
}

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
