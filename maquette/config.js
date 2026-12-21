/* Où lire les candidats et les totaux.
   La clé est publique par nature : elle ne donne qu'un droit de lecture.
   Ne jamais mettre ici une clé « secret » ou « service_role ». */
window.FIVE_SCHOOL = {
  edition: 'five-school-2026',
  url: 'http://127.0.0.1:54321',
  cle: 'sb_publishable_ACJWlzQHlZjBrEguHvfOxg_3BJgxAaH',
  // Base locale : le direct ne s'active que sur cet ordinateur. Ailleurs, la maquette reste en démonstration.
  // Avec une base en ligne, remplacer url et cle, puis mettre actif: true.
  actif: ['localhost', '127.0.0.1'].includes(location.hostname)
};
