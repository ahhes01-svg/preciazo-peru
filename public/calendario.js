// Calendario de ofertas: las fechas de compra en Perú, con cuenta regresiva y búsquedas sugeridas.
// Llena #pz-calendario (sección «Calendario» del menú) cuando React la muestra.
//
// Fechas: solo se da día exacto cuando es fijo o ya está confirmado. El Cyber Wow lo organiza
// IAB Perú y anuncia sus fechas cada año: hasta entonces figura «por confirmar», con las de 2026
// como referencia (20–23 abr, 13–16 jul, 2–5 nov). Al confirmarse, se completan «inicio» y «fin».
(function () {
  'use strict';

  var EVENTOS = [
    { id: 'navidad-2026', nombre: 'Navidad', inicio: '2026-12-25', fin: '2026-12-25',
      nota: 'Las tiendas bajan precios durante diciembre. Monitorea el regalo y compra cuando baje.',
      buscar: ['Audífonos', 'Smartwatch', 'Consolas', 'Tablet', 'Freidora de aire'] },
    { id: 'cyberwow-abr-2027', nombre: 'Cyber Wow', mes: '2027-04', ref: 'En 2026 fue del 20 al 23 de abril',
      nota: 'Cuatro días de ofertas online organizados por IAB Perú. Monitorea antes para saber si el descuento es real.',
      buscar: ['Laptop', 'Televisor', 'Celulares', 'Refrigeradora'] },
    { id: 'madre-2027', nombre: 'Día de la Madre', inicio: '2027-05-09', fin: '2027-05-09',
      nota: 'Segundo domingo de mayo. Las ofertas empiezan las semanas previas.',
      buscar: ['Smartwatch', 'Freidora de aire', 'Celulares', 'Audífonos'] },
    { id: 'padre-2027', nombre: 'Día del Padre', inicio: '2027-06-20', fin: '2027-06-20',
      nota: 'Tercer domingo de junio. Buen momento para tecnología y consolas.',
      buscar: ['Smartwatch', 'Consolas', 'Audífonos', 'Televisor'] },
    { id: 'cyberwow-jul-2027', nombre: 'Cyber Wow', mes: '2027-07', ref: 'En 2026 fue del 13 al 16 de julio',
      nota: 'La edición de mitad de año, antes de Fiestas Patrias.',
      buscar: ['Televisor', 'Laptop', 'Lavadora', 'Celulares'] },
    { id: 'fiestas-patrias-2027', nombre: 'Fiestas Patrias', inicio: '2027-07-28', fin: '2027-07-29',
      nota: 'Con la gratificación de julio, muchas tiendas lanzan campañas todo el mes.',
      buscar: ['Televisor', 'Refrigeradora', 'Laptop', 'Lavadora'] },
    { id: 'cyberwow-nov-2027', nombre: 'Cyber Wow', mes: '2027-11', ref: 'En 2026 fue del 2 al 5 de noviembre',
      nota: 'La última edición del año, antes de Black Friday y Navidad.',
      buscar: ['Celulares', 'Laptop', 'Consolas', 'Tablet'] },
    { id: 'black-friday-2027', nombre: 'Black Friday y Cyber Monday', inicio: '2027-11-26', fin: '2027-11-29',
      nota: 'Del viernes al lunes. Compara antes de comprar: no todos los descuentos son reales.',
      buscar: ['Televisor', 'Consolas', 'Celulares', 'Audífonos'] },
  ];

  var MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  var MESES_LARGO = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

  function hoyLima() {
    try { return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Lima' }).format(new Date()); }
    catch (e) { return new Date().toISOString().slice(0, 10); }
  }
  function dias(desde, hasta) {
    return Math.round((Date.parse(hasta + 'T00:00:00Z') - Date.parse(desde + 'T00:00:00Z')) / 864e5);
  }
  function parts(iso) { var p = iso.split('-'); return { y: +p[0], m: +p[1] - 1, d: +p[2] }; }
  function rango(ev) {
    if (!ev.inicio) { var m = parts(ev.mes + '-01'); return MESES_LARGO[m.m] + ' ' + m.y + ' · fecha por confirmar'; }
    var a = parts(ev.inicio), b = parts(ev.fin);
    if (ev.inicio === ev.fin) return a.d + ' de ' + MESES_LARGO[a.m] + ' de ' + a.y;
    if (a.m === b.m) return 'Del ' + a.d + ' al ' + b.d + ' de ' + MESES_LARGO[a.m] + ' de ' + a.y;
    return 'Del ' + a.d + ' de ' + MESES_LARGO[a.m] + ' al ' + b.d + ' de ' + MESES_LARGO[b.m] + ' de ' + b.y;
  }
  // Estado respecto a hoy: en curso, faltan N días, este mes (por confirmar) o pasado.
  function estado(ev, hoy) {
    if (!ev.inicio) {
      var ini = ev.mes + '-01';
      var faltan = dias(hoy, ini);
      if (hoy.slice(0, 7) === ev.mes) return { tipo: 'pronto', texto: 'Este mes · por confirmar', orden: 0 };
      if (faltan < 0) return { tipo: 'pasado', orden: faltan };
      return { tipo: 'futuro', texto: 'En ' + MESES_LARGO[parts(ini).m], orden: faltan };
    }
    var f = dias(hoy, ev.inicio);
    if (hoy >= ev.inicio && hoy <= ev.fin) return { tipo: 'ahora', texto: 'En curso', orden: 0 };
    if (f < 0) return { tipo: 'pasado', orden: f };
    if (f === 0) return { tipo: 'ahora', texto: 'Hoy', orden: 0 };
    if (f === 1) return { tipo: 'pronto', texto: 'Mañana', orden: 1 };
    return { tipo: f <= 21 ? 'pronto' : 'futuro', texto: 'Faltan ' + f + ' días', orden: f };
  }

  function el(tag, attrs, children) {
    var n = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      if (k === 'text') n.textContent = attrs[k];
      else n.setAttribute(k, attrs[k]);
    });
    (children || []).forEach(function (c) { if (c) n.appendChild(c); });
    return n;
  }

  function irAComparar() {
    var nav = document.querySelector('aside [data-nav="comparar"]');
    if (nav) nav.click();
    setTimeout(function () {
      var input = document.getElementById('product-search');
      if (!input) return;
      var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
      input.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' });
      input.focus({ preventScroll: true });
    }, 60);
  }

  function chips(ev) {
    var nav = el('div', { class: 'pz-cal-chips', role: 'list', 'aria-label': 'Buscar para ' + ev.nombre });
    ev.buscar.forEach(function (q) {
      nav.appendChild(el('a', { class: 'pz-chip', role: 'listitem', href: '/?q=' + encodeURIComponent(q), text: q }));
    });
    return nav;
  }

  function render(root) {
    var hoy = hoyLima();
    var lista = EVENTOS.map(function (ev) { return { ev: ev, st: estado(ev, hoy) }; })
      .filter(function (x) { return x.st.tipo !== 'pasado'; })
      .sort(function (a, b) { return a.st.orden - b.st.orden; });
    root.textContent = '';
    if (!lista.length) return;

    // La próxima fecha, destacada.
    var next = lista[0];
    var d = next.ev.inicio ? parts(next.ev.inicio) : null;
    var faltan = next.ev.inicio ? Math.max(0, dias(hoy, next.ev.inicio)) : null;
    var cta = el('button', { type: 'button', class: 'pz-evento-cta', text: 'Buscar un producto' });
    cta.addEventListener('click', irAComparar);
    root.appendChild(el('section', { class: 'pz-cal-next', 'aria-labelledby': 'pz-cal-next-title' }, [
      el('div', { class: 'pz-cal-count', 'aria-hidden': faltan === null ? 'true' : 'false' }, faltan === null ? [
        el('span', { class: 'pz-cal-num', text: MESES[parts(next.ev.mes + '-01').m] }),
        el('span', { class: 'pz-cal-unit', text: 'por confirmar' }),
      ] : [
        el('span', { class: 'pz-cal-num', text: String(faltan) }),
        el('span', { class: 'pz-cal-unit', text: faltan === 1 ? 'día' : 'días' }),
      ]),
      el('div', { class: 'pz-cal-next-body' }, [
        el('p', { class: 'pz-cal-kicker', text: 'Próxima fecha de ofertas' }),
        el('h2', { class: 'pz-cal-next-title', id: 'pz-cal-next-title', text: next.ev.nombre }),
        el('p', { class: 'pz-cal-when', text: rango(next.ev) + (next.ev.ref ? ' · ' + next.ev.ref : '') }),
        el('p', { class: 'pz-cal-note', text: next.ev.nota }),
        chips(next.ev),
      ]),
      cta,
    ]));

    // El resto del año, en orden.
    var ol = el('ol', { class: 'pz-cal-list', 'aria-label': 'Fechas de ofertas de los próximos meses' });
    lista.slice(1).forEach(function (x) {
      var ev = x.ev;
      var p = parts(ev.inicio || (ev.mes + '-01'));
      ol.appendChild(el('li', { class: 'pz-cal-item' }, [
        el('div', { class: 'pz-cal-date', 'aria-hidden': 'true' }, [
          el('span', { class: 'pz-cal-day', text: ev.inicio ? String(p.d) : '—' }),
          el('span', { class: 'pz-cal-month', text: MESES[p.m] }),
        ]),
        el('div', { class: 'pz-cal-item-body' }, [
          el('div', { class: 'pz-cal-item-head' }, [
            el('h3', { class: 'pz-cal-item-title', text: ev.nombre }),
            el('span', { class: 'pz-cal-pill is-' + x.st.tipo, text: x.st.texto }),
          ]),
          el('p', { class: 'pz-cal-when', text: rango(ev) + (ev.ref ? ' · ' + ev.ref : '') }),
          el('p', { class: 'pz-cal-note', text: ev.nota }),
          chips(ev),
        ]),
      ]));
    });
    root.appendChild(ol);
    root.appendChild(el('p', { class: 'pz-cal-foot', text: 'Las fechas «por confirmar» se actualizan cuando el organizador las anuncia. Los precios siempre son los publicados por cada tienda.' }));
  }

  function mount() {
    var root = document.getElementById('pz-calendario');
    if (root && !root.childElementCount) render(root);
  }

  new MutationObserver(function () { mount(); }).observe(document.documentElement, { childList: true, subtree: true });
  mount();
})();
