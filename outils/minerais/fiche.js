'use strict';
/* Noms des objets dans la langue du catalogue, et fiche d'un objet. Chaque outil a sa propre copie de ce fichier.

   Catalogue.items()                 promesse de la liste des objets, « nom » étant déjà dans la bonne langue
   Catalogue.anglais()               vrai si les noms sont en anglais (à lire après items())
   Catalogue.nom(id, secours)        nom d'un objet, ou [secours] s'il est inconnu
   Catalogue.lier(element, id, …)    toucher [element] ouvre la fiche ; [actions] : [{ texte, faire }] ajoute des boutons
   Catalogue.tourner(element, ids, quand)  fait défiler dans [element] les images de tous les objets acceptés ; [quand] reçoit l'objet montré
   La langue se choisit dans le menu de l'application. Avec une version qui ne le propose pas encore, un élément de
   classe « langue » reçoit ce choix. À charger avant script.js. */

const Catalogue = (() => {
  const TITRES = {
    table: 'Établi', four: 'Four', haut_fourneau: 'Haut fourneau', fumoir: 'Fumoir', feu_de_camp: 'Feu de camp',
    tailleur_de_pierre: 'Tailleur de pierre', forge: 'Table de forge', alambic: 'Alambic',
  };
  const RECETTES_VUES = 4, UTILISATIONS_VUES = 24, ROTATION = 2000;   // rotation : même durée que dans le catalogue
  const objets = {};
  let langue = 'fr', langueCatalogue = null, ouvrable = false, chargement = null, recettes = null, utilisations = null;

  const creer = (balise, classe, texte) => {
    const e = document.createElement(balise);
    if (balise === 'button') e.type = 'button';
    if (classe) e.className = classe;
    if (texte) e.textContent = texte;
    return e;
  };
  const json = (f) => fetch('/catalogue/' + f, f === 'infos.json' ? { cache: 'no-store' } : {}).then((r) => { if (!r.ok) throw new Error(f); return r.json(); });
  const connu = (id) => objets.hasOwnProperty(id);
  const nom = (id, secours) => (connu(id) ? objets[id].nom : secours || id);

  /* ---------- Langue ---------- */

  function choisirLangue(duCatalogue, dansLeMenu) {
    if (dansLeMenu) {
      langue = duCatalogue;
      try { localStorage.removeItem('langue'); } catch (e) { /* rien à oublier */ }
      return;
    }
    let choix = null;
    try { choix = JSON.parse(localStorage.getItem('langue')); } catch (e) { /* choix illisible : ignoré */ }
    // Le choix tombe si la langue du catalogue a changé depuis
    langue = choix && choix.catalogue === duCatalogue && (choix.voulue === 'en' || choix.voulue === 'fr') ? choix.voulue : duCatalogue;
    document.querySelectorAll('.langue').forEach((boite) => {
      boite.textContent = '';
      boite.setAttribute('role', 'group');
      boite.setAttribute('aria-label', 'Langue des noms d\'objets');
      boite.appendChild(creer('span', '', 'Noms des objets'));
      [['fr', 'Français'], ['en', 'English']].forEach((l) => {
        const b = creer('button', '', l[1]);
        b.setAttribute('aria-pressed', String(l[0] === langue));
        b.onclick = () => {
          if (l[0] === langue) return;
          try { localStorage.setItem('langue', JSON.stringify({ voulue: l[0], catalogue: duCatalogue })); } catch (e) { return; }
          location.reload();
        };
        boite.appendChild(b);
      });
    });
  }

  function items() {
    if (!chargement) {
      chargement = Promise.all([json('items.json'), json('infos.json').catch(() => ({}))]).then((r) => {
        langueCatalogue = langueDe(r[1]);
        ouvrable = r[1].ouvrir === true;                   // absent des anciennes versions de l'application
        choisirLangue(langueCatalogue, r[1].choixLangue === true);
        r[0].forEach((i) => {
          const fr = i.nom, en = i.nom_en || i.nom;
          i.nom = langue === 'en' ? en : fr;
          i.autre = langue === 'en' ? fr : en;
          objets[i.id] = i;
        });
        // Page rechargée pendant qu'une fiche était ouverte : on la rouvre
        const p = pile();
        if (p.length && connu(p[p.length - 1])) { preparer(); montrer(p[p.length - 1]); boite.showModal(); }
        return r[0];
      });
      chargement.catch(() => { chargement = null; });      // un nouvel essai reste possible
    }
    return chargement;
  }

  const langueDe = (infos) => (infos.langue === 'en' ? 'en' : 'fr');
  // La langue a pu changer dans le catalogue, ouvert par-dessus, ou dans le menu de l'outil
  document.addEventListener('visibilitychange', () => {
    if (document.hidden || !langueCatalogue) return;
    json('infos.json').then((i) => { if (langueDe(i) !== langueCatalogue) location.reload(); }).catch(() => {});
  });

  function lireRecettes() {
    if (recettes) return Promise.resolve();
    return json('recettes.json').then((r) => {
      const u = {};
      Object.keys(r).forEach((resultat) => r[resultat].forEach((x) => x.grille.forEach((c) => (c || []).forEach((id) => {
        u[id] = u[id] || [];
        if (u[id].indexOf(resultat) < 0) u[id].push(resultat);
      }))));
      utilisations = u;
      recettes = r;
    });
  }

  /* ---------- Fiche ---------- */

  let boite = null, actionsDe = {}, ensuite = null;

  /** Met l'image d'un objet ; à défaut celle de l'objet de base, sinon rien. */
  function mettre(i, id) {
    const reste = [id, id.split('.')[0]];
    i.style.visibility = '';
    i.onerror = () => { if (reste.length) i.src = '/catalogue/images/' + reste.shift() + '.png'; else i.style.visibility = 'hidden'; };
    i.onerror();
  }
  function image(id) {
    const i = creer('img');
    i.alt = '';
    i.loading = 'lazy';
    mettre(i, id);
    return i;
  }

  /* Une case qui accepte plusieurs objets les montre l'un après l'autre. Une seule minuterie : les cases restent ensemble. */
  let tournants = [], minuterie = 0;
  function tourner(element, ids, quand) {
    const bons = ids.filter(connu);
    if (bons.length < 2) return element;
    const i = element.querySelector('img') || element.insertBefore(image(bons[0]), element.firstChild);
    let n = 0;
    mettre(i, bons[0]);
    if (quand) quand(bons[0]);
    tournants.push({ i, suivant: () => { n = (n + 1) % bons.length; mettre(i, bons[n]); if (quand) quand(bons[n]); } });
    if (!minuterie) minuterie = setInterval(() => {
      tournants = tournants.filter((t) => t.i.isConnected);
      if (!document.hidden) tournants.forEach((t) => t.suivant());
      if (!tournants.length) { clearInterval(minuterie); minuterie = 0; }
    }, ROTATION);
    return element;
  }
  /** Une case d'objet ; [ids] : tous ceux que la recette accepte. */
  function caseObjet(ids, nombre) {
    if (!ids || !ids.length) return creer('span', 'fo-case fo-vide');
    const b = creer('button', 'fo-case');
    let montre = ids[0];
    b.appendChild(image(montre));
    b.setAttribute('aria-label', nom(ids[0]) + (ids.length > 1 ? ', ou ' + (ids.length - 1) + ' autres' : '') + (nombre > 1 ? ', ' + nombre : ''));
    if (nombre > 1) b.appendChild(creer('b', '', String(nombre)));
    b.onclick = () => ouvrir(montre);
    return tourner(b, ids, (id) => { montre = id; });
  }
  function recette(r, id) {
    const li = creer('li', 'fo-recette'), ligne = creer('div', 'fo-ligne'), entree = creer('div', r.type === 'table' ? 'fo-grille' : 'fo-suite');
    li.appendChild(creer('strong', '', TITRES[r.type] || r.type));
    const cases = r.type === 'table' ? r.grille : r.type === 'alambic' ? [r.grille[3], r.grille[0]] : r.grille.filter(Boolean);
    cases.forEach((c) => entree.appendChild(caseObjet(c, 1)));
    ligne.appendChild(entree);
    ligne.appendChild(creer('span', 'fo-fleche', '→'));
    ligne.appendChild(caseObjet([id], r.quantite));
    li.appendChild(ligne);
    const choix = cases.filter((c) => c && c.length > 1).map((c) => c.map((x) => nom(x)).join(', '));
    choix.filter((t, i) => choix.indexOf(t) === i).forEach((t) => {
      const d = creer('details');
      d.appendChild(creer('summary', '', 'Voir tous les objets possibles'));
      d.appendChild(creer('p', '', t));
      li.appendChild(d);
    });
    return li;
  }
  /** Une liste montrée par morceaux, sans jamais cacher qu'il en reste. */
  function liste(titre, tous, pas, dessiner, classe) {
    const zone = creer('section'), ul = creer('ul', classe), plus = creer('button', 'fo-plus');
    let vus = 0;
    zone.appendChild(creer('h3', '', titre + ' (' + tous.length + ')'));
    const suite = () => {
      tous.slice(vus, vus + pas).forEach((x) => ul.appendChild(dessiner(x)));
      vus = Math.min(vus + pas, tous.length);
      plus.textContent = 'Voir plus (' + vus + ' sur ' + tous.length + ')';
      plus.hidden = vus === tous.length;
    };
    plus.onclick = suite;
    suite();
    zone.appendChild(ul);
    zone.appendChild(plus);
    return zone;
  }

  function preparer() {
    boite = creer('dialog');
    boite.id = 'fiche-objet';
    document.body.appendChild(boite);
    boite.addEventListener('cancel', (e) => { e.preventDefault(); history.back(); });
  }

  function montrer(id) {
    const i = objets[id], tete = creer('div', 'fo-tete'), corps = creer('div');
    boite.textContent = '';
    const barre = creer('div', 'fo-barre'), retour = creer('button', '', 'Retour'), fermeture = creer('button', '', 'Fermer');
    retour.hidden = pile().length < 2;
    retour.onclick = () => history.back();
    fermeture.onclick = () => fermer();
    barre.appendChild(retour);
    barre.appendChild(fermeture);
    boite.appendChild(barre);

    const grande = creer('span', 'fo-image'), textes = creer('div'), titre = creer('h2', '', i.nom);
    titre.id = 'fo-titre';
    boite.setAttribute('aria-labelledby', titre.id);
    grande.appendChild(image(id));
    textes.appendChild(titre);
    if (i.autre !== i.nom) textes.appendChild(creer('p', '', i.autre));
    textes.appendChild(creer('p', '', i.categorie + ' · ' + (i.pile > 1 ? 'Par ' + i.pile : 'Ne s\'empile pas') + (i.durabilite ? ' · Durabilité ' + i.durabilite : '')));
    tete.appendChild(grande);
    tete.appendChild(textes);
    boite.appendChild(tete);
    (actionsDe[id] || []).forEach((a) => {
      const b = creer('button', 'fo-action', a.texte);
      b.onclick = () => fermer(a.faire);
      boite.appendChild(b);
    });
    if (ouvrable) {
      // Un vrai lien, touché par l'utilisateur : l'application n'accepte rien d'autre
      const lien = creer('a', 'fo-action' + (actionsDe[id] ? ' fo-seconde' : ''), 'Ouvrir dans le catalogue');
      lien.href = '/catalogue/ouvrir/' + id;
      boite.appendChild(lien);
    }
    boite.appendChild(corps);
    boite.scrollTop = 0;

    lireRecettes().then(() => {
      if (pile()[pile().length - 1] !== id) return;        // une autre fiche a été ouverte entre-temps
      const faire = recettes.hasOwnProperty(id) ? recettes[id] : [], sert = (utilisations[id] || []).filter(connu);
      if (faire.length) corps.appendChild(liste('Recettes', faire, RECETTES_VUES, (r) => recette(r, id), 'fo-recettes'));
      else corps.appendChild(creer('p', 'fo-rien', 'Aucune recette pour cet objet.'));
      if (sert.length) {
        sert.sort((a, b) => nom(a).localeCompare(nom(b), langue));
        corps.appendChild(liste('Utilisé dans', sert, UTILISATIONS_VUES, (x) => {
          const li = creer('li'), b = creer('button', 'fo-objet');
          b.appendChild(image(x));
          b.appendChild(creer('span', '', nom(x)));
          b.onclick = () => ouvrir(x);
          li.appendChild(b);
          return li;
        }, 'fo-objets'));
      }
    }).catch(() => corps.appendChild(creer('p', 'fo-rien', 'Les recettes sont indisponibles.')));
  }

  /* Chaque fiche est une étape de l'historique : le bouton Retour du téléphone revient à la précédente. */
  const pile = () => (history.state && history.state.fiches) || [];
  function ouvrir(id, actions) {
    if (!connu(id)) return;
    if (!boite) preparer();
    if (!boite.open) { actionsDe = {}; if (actions) actionsDe[id] = actions; }
    history.pushState(Object.assign({}, history.state, { fiches: (boite.open ? pile() : []).concat(id) }), '');
    montrer(id);
    if (!boite.open) boite.showModal();
  }
  function fermer(apres) {
    ensuite = apres || null;
    history.go(-pile().length);
  }
  window.addEventListener('popstate', (e) => {
    if (!boite || !boite.open) return;
    e.stopImmediatePropagation();                          // la page de l'outil, dessous, n'a pas changé
    const p = pile();
    if (p.length) { montrer(p[p.length - 1]); return; }
    boite.close();
    const f = ensuite;
    ensuite = null;
    if (f) f();
  });

  function lier(element, id, actions) {
    if (!connu(id)) return element;
    const cible = element.tagName === 'BUTTON' ? element : element.querySelector('.vignette') || element;
    element.classList.add('ouvre-fiche');
    if (cible.tagName !== 'BUTTON') {
      cible.tabIndex = 0;
      cible.setAttribute('role', 'button');
      cible.setAttribute('aria-label', 'Fiche : ' + nom(id));
      cible.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); ouvrir(id, actions); } };
    }
    // preventDefault : l'image peut être dans l'étiquette d'une case à cocher
    element.onclick = (e) => { e.preventDefault(); ouvrir(id, actions); };
    return element;
  }

  return { items, nom, connu, lier, tourner, anglais: () => langue === 'en' };
})();
