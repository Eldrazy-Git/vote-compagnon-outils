'use strict';

const $ = (id) => document.getElementById(id);
const ENCHANTEMENT = {}, OBJET = {};
ENCHANTEMENTS.forEach((e) => { ENCHANTEMENT[e.id] = e; });
OBJETS.forEach((o) => { OBJET[o.id] = o; });
const ROMAINS = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];

/* ---------- État, gardé d'une fois sur l'autre ---------- */

function lire() {
  try { return JSON.parse(localStorage.getItem('etat')) || {}; } catch (e) { return {}; }
}
const etat = lire();             // { objet, choix: { objet: { enchantement: niveau } } }
if (!OBJET.hasOwnProperty(etat.objet)) etat.objet = OBJETS[0].id;
const lus = etat.choix || {};
etat.choix = {};
OBJETS.forEach((o) => {
  const c = etat.choix[o.id] = {}, l = lus[o.id] || {};
  o.enchantements.forEach((id) => {
    const e = ENCHANTEMENT[id];
    if (Number.isInteger(l[id]) && l[id] >= 1 && !conflit(c, e)) c[id] = Math.min(l[id], e.max);
  });
});
const choisis = () => etat.choix[etat.objet];

/** Le premier enchantement déjà choisi qui interdit [e]. */
function conflit(choix, e) {
  return e.exclus.find((id) => choix[id]);
}

/* ---------- Affichage ---------- */

function creer(balise, classe, texte) {
  const e = document.createElement(balise);
  if (classe) e.className = classe;
  if (texte) e.textContent = texte;
  return e;
}

/** Images du catalogue : la première qui existe. */
function vignette(ids) {
  const v = creer('span', 'vignette'), i = creer('img');
  const reste = ids.slice();
  i.alt = '';
  i.onerror = () => { if (reste.length) i.src = '/catalogue/images/' + reste.shift() + '.png'; else i.remove(); };
  i.onerror();
  v.appendChild(i);
  return v;
}
/** Le premier objet de la liste que le catalogue connaît. */
const lier = (e, ids) => Catalogue.lier(e, ids.find(Catalogue.connu));

/** Comme dans le jeu : pas de niveau quand il n'y en a qu'un. */
const nomComplet = (id, niveau) => ENCHANTEMENT[id].nom + (ENCHANTEMENT[id].max > 1 ? '\u00a0' + ROMAINS[niveau] : '');
const pluriel = (n, un) => n + '\u00a0' + un + (n > 1 ? 's' : '');
const niveaux = (n) => n + (n > 1 ? '\u00a0niveaux' : '\u00a0niveau');

function afficherChoix() {
  const objet = OBJET[etat.objet], c = choisis();
  $('objet').value = objet.id;
  $('image-objet').textContent = '';
  $('image-objet').appendChild(vignette([objet.image]));
  lier($('image-objet'), [objet.image]);
  $('choix').textContent = '';
  // Les malédictions à la fin
  const liste = objet.enchantements.map((id) => ENCHANTEMENT[id])
    .sort((a, b) => Boolean(a.malediction) - Boolean(b.malediction) || a.nom.localeCompare(b.nom, 'fr'));
  liste.forEach((e) => {
    const li = creer('li'), etiquette = creer('label'), coche = creer('input'), texte = creer('span', '', e.nom);
    coche.type = 'checkbox';
    coche.id = 'choix-' + e.id;
    coche.onchange = () => {
      if (coche.checked) c[e.id] = e.max; else delete c[e.id];
      change();
      Page.focus($(coche.id));
    };
    etiquette.appendChild(coche);
    etiquette.appendChild(texte);
    li.appendChild(etiquette);
    coche.checked = Boolean(c[e.id]);
    const gene = conflit(c, e);
    if (gene) {
      coche.disabled = true;
      li.className = 'bloque';
      texte.appendChild(creer('small', '', 'Incompatible avec ' + ENCHANTEMENT[gene].nom));
    }
    if (c[e.id] && e.max > 1) {
      const niveau = creer('select');
      niveau.id = 'niveau-' + e.id;
      niveau.setAttribute('aria-label', 'Niveau de ' + e.nom);
      for (let n = 1; n <= e.max; n++) {
        const o = creer('option', '', ROMAINS[n]);
        o.value = n;
        niveau.appendChild(o);
      }
      niveau.value = c[e.id];
      niveau.onchange = () => { c[e.id] = Number(niveau.value); change(); Page.focus($(niveau.id)); };
      li.appendChild(niveau);
    }
    $('choix').appendChild(li);
  });
  $('effacer').disabled = !Object.keys(c).length;
}

/** Une pièce posée dans l'enclume, ou obtenue. */
function piece(p, ids, titre, classe) {
  const objet = OBJET[etat.objet], c = choisis();
  const nom = p.objet ? objet.nom + (p.livres.length ? '' : ' (objet neuf)') : 'Livre enchanté';
  const e = creer('div', 'piece ' + (classe || '')), texte = creer('div'), images = p.objet ? [objet.image] : ['enchanted_book.' + ids[p.livres[0]], 'book'];
  e.appendChild(vignette(images));
  texte.appendChild(creer('small', '', titre + (p.etape >= 0 && !classe ? "\u00a0: obtenu à l'étape " + (p.etape + 1) : '')));
  texte.appendChild(creer('strong', '', nom));
  if (p.livres.length) texte.appendChild(creer('div', '', p.livres.map((i) => nomComplet(ids[i], c[ids[i]])).join(', ')));
  e.appendChild(texte);
  return lier(e, images);
}

function afficherOrdre() {
  const c = choisis(), ids = OBJET[etat.objet].enchantements.filter((id) => c[id]);
  const r = meilleurOrdre(ids.map((id) => valeur(ENCHANTEMENT[id], c[id])));
  $('vide').hidden = ids.length > 0;
  $('resume').hidden = $('conseil').hidden = !ids.length;
  $('alerte').hidden = r.possible;
  $('etapes').textContent = '';
  if (!ids.length) return;
  $('total').textContent = niveaux(r.total) + ' au total';
  $('detail').textContent = r.etapes.length > 1
    ? 'En ' + r.etapes.length + ' étapes. La plus chère demande ' + niveaux(Math.max.apply(null, r.etapes.map((e) => e.cout))) + '.' : 'En une seule étape.';
  $('alerte').textContent = r.possible ? '' : 'Impossible en survie : quel que soit l\'ordre, une étape au moins est refusée (« Trop cher ! »). Voici le moins cher.';
  r.etapes.forEach((e, i) => {
    const li = creer('li', 'carte'), tete = creer('div', 'tete'), refusee = e.cout >= TROP_CHER;
    tete.appendChild(creer('span', '', 'Étape ' + (i + 1)));
    tete.appendChild(creer('span', refusee ? 'cout refusee' : 'cout', niveaux(e.cout) + (refusee ? ' : Trop cher\u00a0!' : '')));
    li.appendChild(tete);
    li.appendChild(piece(e.gauche, ids, 'À gauche'));
    li.appendChild(piece(e.droite, ids, 'À droite'));
    const obtenu = { objet: e.gauche.objet, livres: e.gauche.livres.concat(e.droite.livres).sort((a, b) => a - b), etape: i };
    li.appendChild(piece(obtenu, ids, i === r.etapes.length - 1 ? 'Résultat final' : 'Vous obtenez', 'resultat'));
    $('etapes').appendChild(li);
  });
}

const SETS = {};                  // objet → ses sets, avec leur coût
function afficherSets() {
  const o = etat.objet, c = choisis(), pris = Object.keys(c).filter((id) => !ENCHANTEMENT[id].malediction);
  if (!SETS.hasOwnProperty(o)) {
    SETS[o] = setsComplets(OBJET[o], ENCHANTEMENT);
    SETS[o].forEach((s) => { s.total = meilleurOrdre(s.ids.map((id) => valeur(ENCHANTEMENT[id], ENCHANTEMENT[id].max))).total; });
  }
  $('zone-sets').hidden = !SETS[o].length;
  $('sets').textContent = '';
  SETS[o].forEach((s) => {
    const b = creer('button', 'set', s.propres.length ? 'Avec ' + s.propres.map((id) => ENCHANTEMENT[id].nom).join(' et ') : 'Tous les enchantements');
    b.type = 'button';
    b.appendChild(creer('small', '', pluriel(s.ids.length, 'enchantement') + ', ' + niveaux(s.total)));
    b.setAttribute('aria-pressed', String(pris.length === s.ids.length && s.ids.every((id) => c[id] === ENCHANTEMENT[id].max)));
    b.onclick = () => {
      etat.choix[o] = {};
      s.ids.forEach((id) => { etat.choix[o][id] = ENCHANTEMENT[id].max; });
      change();
      Page.focus($('sets').children[SETS[o].indexOf(s)]);
    };
    $('sets').appendChild(b);
  });
}

function change() {
  try { localStorage.setItem('etat', JSON.stringify(etat)); } catch (e) { /* stockage plein : l'outil marche quand même */ }
  afficherSets();
  afficherChoix();
  afficherOrdre();
}

$('objet').onchange = () => { etat.objet = $('objet').value; change(); };
$('effacer').onclick = () => { etat.choix[etat.objet] = {}; change(); };
$('version').textContent = VERSION_JEU;
// Le catalogue donne la langue et les fiches : sans lui, l'outil marche quand même
Catalogue.items().catch(() => {}).then(() => {
  if (Catalogue.anglais()) ENCHANTEMENTS.concat(OBJETS).forEach((x) => { x.nom = x.nom_en; });
  OBJETS.forEach((o) => {
    const option = creer('option', '', o.nom);
    option.value = o.id;
    $('objet').appendChild(option);
  });
  change();
});
