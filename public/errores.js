// Errores del navegador → registro del servidor (/api/client-error), para diagnosticar fallos que
// solo pasan en algunos dispositivos. Máximo 6 por página; sin datos personales (solo la ruta).
// Si la página llega a la pantalla de error («This page couldn't load»), se recarga una vez sola.
// Las animaciones del sitio se ven igual para todos, aunque el sistema tenga activado «reducir
// movimiento» (Windows: «Efectos de animación»; iPhone: «Reducir movimiento»). Toda consulta a
// prefers-reduced-motion desde JavaScript responde como si no estuviera activado.
(function () {
  try {
    var mm = window.matchMedia;
    if (!mm) return;
    window.matchMedia = function (q) {
      q = String(q)
        .replace(/prefers-reduced-motion\s*:\s*reduce/g, 'max-width: 0px')
        .replace(/\(\s*prefers-reduced-motion\s*\)/g, '(max-width: 0px)')
        .replace(/prefers-reduced-motion\s*:\s*no-preference/g, 'min-width: 0px');
      return mm.call(window, q);
    };
  } catch (e) {}
})();

(function () {
  'use strict';
  // Este archivo carga primero (en <head>, sin defer): con una búsqueda en la dirección, la marca
  // data-busqueda se pone antes del primer dibujo, así el encabezado ya sale compacto y no salta
  // cuando carga el resto (portada.js la mantiene al día después).
  try { if (new URLSearchParams(location.search).get('q')) document.documentElement.setAttribute('data-busqueda', '1'); } catch (e) {}
  var sent = 0;
  function send(kind, message, stack) {
    if (sent >= 6) return;
    sent++;
    try {
      var body = JSON.stringify({ kind: kind, message: String(message || '').slice(0, 400), stack: String(stack || '').slice(0, 1500), page: location.pathname + location.search, at: new Date().toISOString() });
      if (navigator.sendBeacon) navigator.sendBeacon('/api/client-error', new Blob([body], { type: 'application/json' }));
      else fetch('/api/client-error', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: body, keepalive: true });
    } catch (e) { /* nada */ }
  }
  window.addEventListener('error', function (e) {
    send('error', e.message || (e.error && e.error.message), e.error && e.error.stack);
  });
  window.addEventListener('unhandledrejection', function (e) {
    var r = e.reason || {};
    send('promise', r.message || String(r), r.stack);
  });
  // React informa los errores que atrapa su pantalla de error con console.error.
  var orig = console.error;
  console.error = function () {
    try {
      for (var i = 0; i < arguments.length; i++) {
        var a = arguments[i];
        if (a instanceof Error) { send('react', a.message, a.stack); break; }
      }
    } catch (e) { /* nada */ }
    return orig.apply(console, arguments);
  };
  // Pantalla de error de la app: un reintento automático (como máximo uno cada 30 s).
  function watchErrorPage() {
    // Barato: la página normal tiene <main>; solo sin él se revisa el texto (textContent no
    // obliga al navegador a recalcular el diseño, innerText sí).
    if (!document.getElementById('__next_error__') && (document.querySelector('main') || !/couldn.t load/i.test((document.body && document.body.textContent) || ''))) return false;
    send('error-page', 'Se mostró la pantalla de error', '');
    var last = 0;
    try { last = Number(sessionStorage.getItem('pz-reintento') || 0); } catch (e) {}
    if (Date.now() - last > 30000) {
      try { sessionStorage.setItem('pz-reintento', String(Date.now())); } catch (e) {}
      setTimeout(function () { location.reload(); }, 600);
    }
    return true;
  }
  // Se revisa como máximo una vez cada 400 ms, no en cada cambio de la página.
  var pending = false;
  var mo = new MutationObserver(function () {
    if (pending) return;
    pending = true;
    setTimeout(function () { pending = false; if (watchErrorPage()) mo.disconnect(); }, 400);
  });
  mo.observe(document.documentElement, { childList: true, subtree: true });
})();
