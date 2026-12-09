// Buscador en la barra superior, solo fuera de «Comparar» (portada y resultados ya tienen el suyo).
// Busca en todas las tiendas: abre Comparar con la búsqueda (/?q=…).
(function () {
  'use strict';
  var form = null;
  var narrow = window.matchMedia('(max-width: 767px)');

  function el(tag, attrs, children) {
    var e = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) { e.setAttribute(k, attrs[k]); });
    (children || []).forEach(function (c) { if (c) e.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return e;
  }
  function build() {
    var input = el('input', { type: 'search', id: 'pz-nav-q', name: 'q', autocomplete: 'off', enterkeyhint: 'search', maxlength: '120', placeholder: 'Ej.: iPhone 17 Pro 256 GB' });
    var icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    icon.setAttribute('viewBox', '0 0 24 24'); icon.setAttribute('width', '18'); icon.setAttribute('height', '18'); icon.setAttribute('aria-hidden', 'true');
    icon.setAttribute('fill', 'none'); icon.setAttribute('stroke', 'currentColor'); icon.setAttribute('stroke-width', '2'); icon.setAttribute('stroke-linecap', 'round');
    icon.innerHTML = '<path d="m21 21-4.3-4.3"/><circle cx="11" cy="11" r="7"/>';
    var f = el('form', { class: 'pz-navq', role: 'search', action: '/', method: 'get' }, [
      el('label', { for: 'pz-nav-q', class: 'pz-sr' }, ['Buscar un producto en todas las tiendas']),
      icon, input,
      el('button', { type: 'submit', class: 'pz-navq-go' }, ['Buscar']),
    ]);
    f.addEventListener('submit', function (e) {
      e.preventDefault();
      var q = input.value.trim();
      if (!q) { input.focus(); return; }
      location.href = '/?q=' + encodeURIComponent(q.slice(0, 120));
    });
    return f;
  }
  function section() {
    var cur = document.querySelector('#main-navigation [data-nav][aria-current="page"]');
    return cur ? cur.getAttribute('data-nav') : 'comparar';
  }
  function hydrated(node) {
    return Object.keys(node).some(function (k) { return k.indexOf('__reactFiber') === 0; });
  }
  function sync() {
    var header = document.querySelector('header');
    var bar = header && header.firstElementChild;
    if (!bar || !hydrated(header)) return false;
    var show = section() !== 'comparar';
    if (show && !form) form = build();
    if (show && form) {
      // Computadora y tablet: dentro de la barra, junto al logo. Celular: fila propia bajo la barra.
      if (narrow.matches) {
        if (form.parentNode !== header || form.previousElementSibling !== bar) header.insertBefore(form, bar.nextSibling);
      } else if (form.parentNode !== bar) {
        var logo = bar.querySelector('a[href="/"]');
        if (logo && logo.nextSibling) bar.insertBefore(form, logo.nextSibling); else bar.appendChild(form);
      }
    }
    if (!show && form && form.parentNode) form.parentNode.removeChild(form);
    document.documentElement.toggleAttribute('data-navq', show);
    // Sección activa en <html>: en Descuentos el menú principal se repliega a íconos (tema-apple.css).
    document.documentElement.setAttribute('data-seccion', section());
    return true;
  }
  var tries = 0;
  (function wait() {
    if (sync()) {
      var nav = document.getElementById('main-navigation');
      if (nav) new MutationObserver(sync).observe(nav, { subtree: true, attributes: true, attributeFilter: ['aria-current'] });
      window.addEventListener('pz-popstate', function () { setTimeout(sync, 0); });
      if (narrow.addEventListener) narrow.addEventListener('change', sync);
      return;
    }
    if (++tries < 300) setTimeout(wait, 50);
  })();
})();
