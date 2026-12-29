'use strict';

const $ = (id) => document.getElementById(id);
const LIMITE = 29999999;          // bord du monde, en blocs

/* ---------- État, gardé d'une fois sur l'autre ---------- */

function lire() {
  try { return JSON.parse(localStorage.getItem('etat')) || {}; } catch (e) { return {}; }
}
const etat = lire();              // { onglet, sens, x, z, edition, seed, px, pz }
const position = (n, defaut) => (Number.isInteger(n) && Math.abs(n) <= LIMITE ? n : defaut);
etat.x = position(etat.x, 800);
etat.z = position(etat.z, -240);
etat.px = position(etat.px, 0);
etat.pz = position(etat.pz, 0);
if (etat.sens !== 'overworld') etat.sens = 'nether';
if (typeof etat.seed !== 'string') etat.seed = '';
if (etat.edition !== 'bedrock') etat.edition = 'java';
function noter() {
  try { localStorage.setItem('etat', JSON.stringify(etat)); } catch (e) { /* mémoire pleine : on continue sans garder */ }
}

function creer(balise, texte) {
  const e = document.createElement(balise);
  if (texte) e.textContent = texte;
  return e;
}
/** Un vrai signe moins, et des milliers séparés. */
const ecrire = (n) => (n < 0 ? '\u2212' : '') + String(Math.abs(n)).replace(/\B(?=(\d{3})+$)/g, '\u202f');

/** Champ de coordonnée. Du texte : certains claviers numériques n'ont pas le signe moins. */
function champ(id, cle, quand) {
  const e = $(id);
  e.value = etat[cle];
  e.onfocus = () => e.select();
  e.oninput = () => {
    const t = e.value.trim().replace('\u2212', '-'), n = Number(t), bon = /^-?\d+$/.test(t) && Math.abs(n) <= LIMITE;
    e.setAttribute('aria-invalid', String(!bon));
    if (bon) { etat[cle] = n; noter(); quand(); }
  };
  e.onblur = () => { e.value = etat[cle]; e.setAttribute('aria-invalid', 'false'); };
}

/* ---------- Portail ---------- */

function calculer() {
  const conv = (n) => (etat.sens === 'nether' ? Math.floor(n / 8) : n * 8);
  document.querySelectorAll('[data-sens]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.sens === etat.sens)));
  $('ou').textContent = etat.sens === 'nether' ? 'Dans le Nether' : 'Dans l\'Overworld';
  $('res').textContent = 'X\u00a0' + ecrire(conv(etat.x)) + '  Z\u00a0' + ecrire(conv(etat.z));
}

/* ---------- Carte des slimes ---------- */

const COTE_MIN = 9, COTE_MAX = 64;
let seed = null;                  // seed comprise par le jeu
let vue = { x: 0, z: 0, cote: 22 }; // bloc au centre de la carte, et taille d'un chunk à l'écran
let choisi = null;                // chunk touché
const connus = new Map();         // chunks déjà calculés pour cette édition et cette seed
const pret = () => etat.edition === 'bedrock' || seed !== null;

function slime(x, z) {
  const cle = x + ',' + z;
  if (!connus.has(cle)) {
    if (connus.size > 20000) connus.clear();
    connus.set(cle, Slimes.estUn(etat.edition, seed, x, z));
  }
  return connus.get(cle);
}
function changerSeed() {
  const nouvelle = Slimes.lireSeed(etat.seed);
  const bedrock = etat.edition === 'bedrock';
  connus.clear();
  seed = nouvelle;
  $('edition').value = etat.edition;
  $('zone-seed').hidden = bedrock;
  $('aide-edition').textContent = bedrock ? 'Dans Bedrock, la seed ne compte pas : les chunks à slimes sont aux mêmes endroits dans tous les mondes.'
    : 'Pour une même seed, les chunks à slimes sont aux mêmes endroits dans toutes les versions de Java.';
  $('note-java').hidden = bedrock;
  $('carte-slimes').hidden = !pret();
  const nombre = /\d/.test(etat.seed) && !/[a-z]/i.test(etat.seed.replace(/^[^\d[\]]*:/, ''));
  $('aide-seed').textContent = seed === null ? 'Elle s\'affiche en jeu avec la commande /seed. Sur un serveur, demandez-la à l\'administrateur.'
    : nombre ? 'Seed utilisée : ' + seed + '.' : 'Ce texte correspond à la seed ' + seed + '.';
  if (pret()) recentrer();
}
function recentrer() {
  vue.x = etat.px;
  vue.z = etat.pz;
  choisi = { x: Math.floor(etat.px / 16), z: Math.floor(etat.pz / 16) };
  afficherProches();
  afficherCarte();
}
function afficherProches() {
  $('proches').textContent = '';
  Slimes.proches(etat.edition, seed, etat.px, etat.pz, 6).forEach((c) => {
    const li = creer('li'), b = creer('button');
    b.type = 'button';
    b.appendChild(creer('span', 'X\u00a0' + ecrire(c.x * 16 + 8) + '  Z\u00a0' + ecrire(c.z * 16 + 8)));
    b.appendChild(creer('small', Math.round(c.distance) + '\u00a0blocs'));
    b.onclick = () => { choisi = c; vue.x = c.x * 16 + 8; vue.z = c.z * 16 + 8; afficherCarte(); Page.montrer($('plan'), 'center'); };
    li.appendChild(b);
    $('proches').appendChild(li);
  });
}
function afficherCarte() {
  const c = $('plan'), g = c.getContext('2d'), dpr = window.devicePixelRatio || 1, l = c.clientWidth, h = c.clientHeight;
  if (!l || !pret()) return;
  if (c.width !== Math.round(l * dpr) || c.height !== Math.round(h * dpr)) { c.width = Math.round(l * dpr); c.height = Math.round(h * dpr); }
  const styles = getComputedStyle(document.documentElement), couleur = (nom) => styles.getPropertyValue('--' + nom).trim(), k = vue.cote;
  const px = (x) => Math.round((l / 2 + (x - vue.x / 16) * k) * dpr), pz = (z) => Math.round((h / 2 + (z - vue.z / 16) * k) * dpr);
  const xa = Math.floor(vue.x / 16 - l / 2 / k), xb = Math.ceil(vue.x / 16 + l / 2 / k), za = Math.floor(vue.z / 16 - h / 2 / k), zb = Math.ceil(vue.z / 16 + h / 2 / k);
  g.clearRect(0, 0, c.width, c.height);
  g.fillStyle = couleur('valide');
  for (let x = xa; x < xb; x++) for (let z = za; z < zb; z++) if (slime(x, z)) g.fillRect(px(x), pz(z), px(x + 1) - px(x), pz(z + 1) - pz(z));
  g.fillStyle = couleur('ligne');
  const fin = Math.max(1, Math.round(dpr / 2));
  for (let x = xa; x <= xb; x++) g.fillRect(px(x), 0, fin, c.height);
  for (let z = za; z <= zb; z++) g.fillRect(0, pz(z), c.width, fin);
  g.strokeStyle = couleur('texte');
  g.lineWidth = 3 * dpr;
  if (choisi) g.strokeRect(px(choisi.x), pz(choisi.z), px(choisi.x + 1) - px(choisi.x), pz(choisi.z + 1) - pz(choisi.z));
  // Votre position : un rond bordé, visible sur toutes les cases
  [['fond', 8, 7], ['accent', 8, 4]].forEach((t) => {
    g.beginPath();
    g.strokeStyle = couleur(t[0]);
    g.lineWidth = t[2] * dpr;
    g.arc(px((etat.px + .5) / 16), pz((etat.pz + .5) / 16), t[1] * dpr, 0, 2 * Math.PI);
    g.stroke();
  });
  if (choisi) {
    const x = choisi.x * 16, z = choisi.z * 16;
    $('detail').textContent = '';
    $('detail').appendChild(creer('strong', slime(choisi.x, choisi.z) ? 'Chunk à slimes' : 'Chunk sans slimes'));
    $('detail').appendChild(creer('br'));
    $('detail').appendChild(creer('span', 'X de ' + ecrire(x) + ' à ' + ecrire(x + 15) + ', Z de ' + ecrire(z) + ' à ' + ecrire(z + 15)));
  }
}

/* Un doigt déplace la carte, deux doigts l'agrandissent, un appui bref choisit un chunk. */
const doigts = new Map();
let bouge = false, prevue = false;
const plan = $('plan');
const bientot = () => { if (!prevue) { prevue = true; requestAnimationFrame(() => { prevue = false; afficherCarte(); }); } };
const borner = (n) => Math.max(-LIMITE, Math.min(LIMITE, n));
function zoomer(facteur, x, y) {
  const avant = vue.cote, dx = x - plan.clientWidth / 2, dy = y - plan.clientHeight / 2;
  vue.cote = Math.max(COTE_MIN, Math.min(COTE_MAX, avant * facteur));
  vue.x = borner(vue.x + dx * 16 * (1 / avant - 1 / vue.cote));
  vue.z = borner(vue.z + dy * 16 * (1 / avant - 1 / vue.cote));
  bientot();
}
const point = (e) => { const r = plan.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
plan.onpointerdown = (e) => {
  if (!doigts.size) bouge = false;
  const p = point(e);
  p.x0 = p.x;
  p.y0 = p.y;
  doigts.set(e.pointerId, p);
  try { plan.setPointerCapture(e.pointerId); } catch (x) { /* doigt déjà levé */ }
};
plan.onpointermove = (e) => {
  const avant = doigts.get(e.pointerId);
  if (!avant) return;
  const p = point(e), autre = Array.from(doigts.entries()).filter((d) => d[0] !== e.pointerId).map((d) => d[1])[0];
  if (autre) {
    bouge = true;
    const d = (a) => Math.hypot(a.x - autre.x, a.y - autre.y) || 1;
    zoomer(d(p) / d(avant), (p.x + autre.x) / 2, (p.y + autre.y) / 2);
  }
  if (Math.hypot(p.x - avant.x0, p.y - avant.y0) > 8) bouge = true;
  if (bouge) {
    const part = autre ? 2 : 1;
    vue.x = borner(vue.x - (p.x - avant.x) * 16 / vue.cote / part);
    vue.z = borner(vue.z - (p.y - avant.y) * 16 / vue.cote / part);
    avant.x = p.x;
    avant.y = p.y;
    bientot();
  }
};
const lever = (e) => {
  const p = doigts.get(e.pointerId);
  doigts.delete(e.pointerId);
  if (!p || bouge || e.type === 'pointercancel') return;
  choisi = { x: Math.floor((vue.x + (p.x - plan.clientWidth / 2) * 16 / vue.cote) / 16), z: Math.floor((vue.z + (p.y - plan.clientHeight / 2) * 16 / vue.cote) / 16) };
  afficherCarte();
};
plan.onpointerup = plan.onpointercancel = lever;
plan.addEventListener('wheel', (e) => { e.preventDefault(); const p = point(e); zoomer(Math.exp(-e.deltaY / 400), p.x, p.y); }, { passive: false });
plan.onkeydown = (e) => {
  const d = { ArrowLeft: [-16, 0], ArrowRight: [16, 0], ArrowUp: [0, -16], ArrowDown: [0, 16] }[e.key];
  if (d) { e.preventDefault(); vue.x = borner(vue.x + d[0]); vue.z = borner(vue.z + d[1]); choisi = { x: Math.floor(vue.x / 16), z: Math.floor(vue.z / 16) }; afficherCarte(); }
};
$('recentrer').onclick = recentrer;

/* ---------- Seed lue sur une photo ---------- */

const LARGE_MAX = 1400;           // un cadre plus grand est réduit avant la lecture
let photo = null, cadre = null, depart = null;

$('prendre').onclick = () => { $('fichier').value = ''; $('fichier').click(); };
$('fichier').onchange = () => {
  const f = $('fichier').files[0];
  if (!f) return;
  const i = new Image(), adresse = URL.createObjectURL(f);
  i.onload = () => {
    photo = i;
    cadre = null;
    $('lu').hidden = true;
    $('utiliser').disabled = true;
    $('consigne').textContent = 'Encadrez le nombre avec le doigt, au plus près.';
    $('lecture').showModal();
    dessinerPhoto();
  };
  i.onerror = () => { URL.revokeObjectURL(adresse); $('aide-seed').textContent = 'Cette image ne peut pas être ouverte.'; };
  i.src = adresse;
};
function dessinerPhoto() {
  const c = $('image'), g = c.getContext('2d'), large = $('lecture').clientWidth - 32, dpr = window.devicePixelRatio || 1;
  const e = Math.min(large / photo.naturalWidth, innerHeight * .5 / photo.naturalHeight);
  c.style.width = photo.naturalWidth * e + 'px';
  c.width = Math.round(photo.naturalWidth * e * dpr);
  c.height = Math.round(photo.naturalHeight * e * dpr);
  g.drawImage(photo, 0, 0, c.width, c.height);
  if (!cadre) return;
  const x = cadre.x * c.width, y = cadre.y * c.height, l = cadre.l * c.width, h = cadre.h * c.height;
  g.fillStyle = 'rgba(0, 0, 0, .55)';
  g.fillRect(0, 0, c.width, y);
  g.fillRect(0, y + h, c.width, c.height - y - h);
  g.fillRect(0, y, x, h);
  g.fillRect(x + l, y, c.width - x - l, h);
  g.strokeStyle = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim();
  g.lineWidth = 2 * dpr;
  g.strokeRect(x, y, l, h);
}
/** Position dans la photo, de 0 à 1. */
function surPhoto(e) {
  const r = $('image').getBoundingClientRect(), b = (n) => Math.max(0, Math.min(1, n));
  return { x: b((e.clientX - r.left) / r.width), y: b((e.clientY - r.top) / r.height) };
}
$('image').onpointerdown = (e) => { depart = surPhoto(e); cadre = null; try { $('image').setPointerCapture(e.pointerId); } catch (x) { /* doigt déjà levé */ } };
const cadrer = (e) => {
  if (!depart) return;
  const p = surPhoto(e);
  cadre = { x: Math.min(p.x, depart.x), y: Math.min(p.y, depart.y), l: Math.abs(p.x - depart.x), h: Math.abs(p.y - depart.y) };
  dessinerPhoto();
};
$('image').onpointermove = cadrer;
$('image').onpointerup = (e) => { cadrer(e); depart = null; if (cadre && cadre.l > .02 && cadre.h > .005) lireCadre(); };
$('image').onpointercancel = () => { depart = null; };

function lireCadre() {
  // Un peu plus large que le cadre : un doigt imprécis ne doit pas couper le premier ou le dernier chiffre
  const L = photo.naturalWidth, H = photo.naturalHeight, bord = cadre.h * H * .5;
  const x0 = Math.max(0, cadre.x * L - bord), y0 = Math.max(0, cadre.y * H - bord * .3);
  const l0 = Math.min(L, (cadre.x + cadre.l) * L + bord) - x0, h0 = Math.min(H, (cadre.y + cadre.h) * H + bord * .3) - y0, e = Math.min(1, LARGE_MAX / l0, 500 / h0);
  const c = $('extrait'), l = c.width = Math.max(1, Math.round(l0 * e)), h = c.height = Math.max(1, Math.round(h0 * e)), g = c.getContext('2d');
  g.drawImage(photo, x0, y0, l0, h0, 0, 0, l, h);
  const p = g.getImageData(0, 0, l, h).data, gris = new Uint8Array(l * h);
  for (let i = 0; i < l * h; i++) gris[i] = (p[i * 4] * 299 + p[i * 4 + 1] * 587 + p[i * 4 + 2] * 114) / 1000;
  const r = Lecture.lire(gris, l, h);
  $('lu').hidden = false;
  $('seed-lue').value = r.texte;
  $('utiliser').disabled = !r.texte;
  $('avis').textContent = !r.texte ? 'Aucun nombre reconnu. Encadrez-le plus près, prenez la photo de face, ou écrivez la seed ici.'
    : (r.manque ? 'Attention : un chiffre semble manquer au début ou à la fin. Encadrez plus large. ' : '') + (r.sur < .85 ? 'La photo est peu nette. ' : '') + 'Comparez chaque chiffre avec l\'image : une seule erreur change toute la carte.';
  Page.montrer($('avis'), 'nearest');
}
$('seed-lue').oninput = () => { $('utiliser').disabled = !$('seed-lue').value.trim(); };
$('annuler').onclick = () => $('lecture').close();
$('utiliser').onclick = () => { $('seed').value = etat.seed = $('seed-lue').value.trim(); noter(); $('lecture').close(); changerSeed(); };
$('lecture').onclose = () => { if (photo) URL.revokeObjectURL(photo.src); photo = null; };

/* ---------- Démarrage ---------- */

function onglet(nom) {
  etat.onglet = nom;
  ['portail', 'slimes'].forEach((o) => {
    $(o).hidden = o !== nom;
    $('onglet-' + o).setAttribute('aria-pressed', String(o === nom));
  });
  noter();
  if (nom === 'slimes') afficherCarte();
}
$('onglet-portail').onclick = () => onglet('portail');
$('onglet-slimes').onclick = () => onglet('slimes');
document.querySelectorAll('[data-sens]').forEach((b) => { b.onclick = () => { etat.sens = b.dataset.sens; noter(); calculer(); }; });
champ('x', 'x', calculer);
champ('z', 'z', calculer);
champ('px', 'px', recentrer);
champ('pz', 'pz', recentrer);
$('edition').onchange = () => { etat.edition = $('edition').value; noter(); changerSeed(); };
$('seed').value = etat.seed;
$('seed').oninput = () => { etat.seed = $('seed').value; noter(); changerSeed(); };
addEventListener('resize', () => { if (photo && $('lecture').open) dessinerPhoto(); else afficherCarte(); });
// Les anciennes versions de l'application ne donnent pas de photo aux outils : le bouton reste caché
fetch('/catalogue/infos.json').then((r) => r.json()).then((i) => { $('photo').hidden = i.photo !== true; }).catch(() => {});
calculer();
changerSeed();
onglet(etat.onglet === 'slimes' ? 'slimes' : 'portail');
