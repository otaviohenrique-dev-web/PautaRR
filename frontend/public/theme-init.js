/* Pauta RR — aplica o tema (claro, escuro ou automático) antes da primeira pintura. */
(function () {
  var root = document.documentElement;
  var preference = 'auto';
  try {
    var stored = window.localStorage.getItem('pautarr.tema');
    if (stored === 'light' || stored === 'dark' || stored === 'auto') preference = stored;
  } catch (e) {
    /* armazenamento indisponível */
  }
  var dark =
    preference === 'dark' ||
    (preference === 'auto' && !!window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
  root.setAttribute('data-theme', dark ? 'dark' : 'light');
  root.setAttribute('data-theme-preference', preference);
  var meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', dark ? '#0B1628' : '#08366D');
})();
