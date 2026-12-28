// Le catalogue est servi par l'application, à la même adresse que l'outil.
const $ = (id) => document.getElementById(id);
const lire = async (chemin) => { const r = await fetch(chemin); if (!r.ok) throw new Error(chemin); return r.json(); };
const sansAccent = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
let items = new Map(), recettes = {}, choisi = null;

function image(item) {
  const img = document.createElement('img');
  img.src = item.image; img.alt = ''; img.loading = 'lazy';
  return img;
}

const remplir = (el, enfants) => { el.textContent = ''; el.append(...enfants); };

function afficherChoix() {
  const q = sansAccent($('recherche').value.trim());
  const liste = [...items.values()].filter((i) => recettes[i.id] && (!q || sansAccent(i.nom + ' ' + i.nom_en).includes(q))).slice(0, 40);
  remplir($('choix'), liste.map((i) => {
    const b = document.createElement('button');
    b.type = 'button'; b.setAttribute('aria-label', i.nom); b.setAttribute('aria-pressed', i.id === choisi);
    b.append(image(i));
    b.onclick = () => { choisi = i.id; afficherChoix(); calculer(); };
    return b;
  }));
  $('message').textContent = liste.length ? '' : 'Aucune recette trouvée.';
}

function calculer() {
  const nombre = Math.max(1, Math.min(9999, parseInt($('nombre').value, 10) || 1));
  const recette = recettes[choisi][0], fois = Math.ceil(nombre / recette.quantite), total = new Map();
  // Une case peut accepter plusieurs items : on prend le premier.
  for (const c of recette.grille) if (c) total.set(c[0], (total.get(c[0]) || 0) + fois);
  $('resultat').hidden = false;
  $('nom').textContent = items.get(choisi).nom;
  remplir($('besoins'), [...total].map(([id, n]) => {
    const i = items.get(id) || { nom: id, pile: 64, image: '' };
    const carte = document.createElement('div'), nom = document.createElement('span'), detail = document.createElement('small'), b = document.createElement('b');
    const piles = Math.floor(n / i.pile), reste = n % i.pile;
    carte.className = 'carte'; nom.textContent = i.nom; b.textContent = n;
    detail.textContent = i.pile > 1 && piles ? piles + (piles > 1 ? ' piles' : ' pile') + (reste ? ' + ' + reste : '') : '';
    nom.append(detail); carte.append(image(i), nom, b);
    return carte;
  }));
}

const changer = (d) => { $('nombre').value = Math.max(1, (parseInt($('nombre').value, 10) || 1) + d); calculer(); };
$('moins').onclick = () => changer(-1);
$('plus').onclick = () => changer(1);
$('nombre').oninput = calculer;
$('recherche').oninput = afficherChoix;

Promise.all([lire('/catalogue/items.json'), lire('/catalogue/recettes.json')])
  .then(([liste, r]) => { items = new Map(liste.map((i) => [i.id, i])); recettes = r; afficherChoix(); })
  .catch(() => { $('message').textContent = "Le catalogue n'est pas disponible."; });
