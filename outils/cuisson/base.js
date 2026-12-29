'use strict';
/* Défilement doux et contour de sélection. Va avec base.css ; à charger avant les autres scripts. */

const Page = (() => {
  const racine = document.documentElement;
  // Le contour sert au clavier : au doigt, il clignoterait autour de chaque bouton
  addEventListener('pointerdown', () => racine.classList.add('doigt'), true);
  addEventListener('keydown', () => racine.classList.remove('doigt'), true);

  const allure = () => (matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth');
  return {
    /** Remonte en haut de la page. */
    haut: () => scrollTo({ top: 0, behavior: allure() }),
    /** Fait défiler jusqu'à [element] ; [place] : start, center, end ou nearest (ne bouge que s'il est caché). */
    montrer: (element, place) => element.scrollIntoView({ block: place || 'start', behavior: allure() }),
    /** Donne le focus sans déplacement brusque de la page. */
    focus: (element) => { if (element) element.focus({ preventScroll: true }); }
  };
})();
