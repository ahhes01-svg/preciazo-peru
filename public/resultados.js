// Resultados que llegan tienda por tienda, con movimiento que explica el cambio:
//  - cuando una tienda responde y la lista se reordena por precio, cada tarjeta que ya estaba
//    se desliza a su nuevo puesto (FLIP con `translate`, 240 ms) en lugar de saltar; si el salto es
//    largo, aparece con un fundido breve en su nuevo lugar en vez de cruzar la pantalla;
//  - las tarjetas nuevas entran con la animación de tema-apple.css (pz-card-in);
//  - el aviso «N de M completadas» se llena como una barra de progreso.
// No retrasa nada: React pinta los datos al instante y esto solo anima la diferencia.
// Vive fuera del bundle; si algo falla, la página funciona igual que antes.
(function () {
  'use strict';

  var CARD = 'main article.group.w-full';
  var MAX_ANIMATED = 24;          // tope de tarjetas animadas por cambio (las demás se acomodan sin animar)
  var last = new WeakMap();       // tarjeta → { x, y } en página, tras el último cambio
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)');

  function pagePos(el) {
    var r = el.getBoundingClientRect();
    return { x: r.left + window.scrollX, y: r.top + window.scrollY, top: r.top, bottom: r.bottom };
  }

  function snapshot(cards) {
    cards.forEach(function (c) { var p = pagePos(c); last.set(c, { x: p.x, y: p.y }); });
  }

  // Desplazamiento que una tarjeta lleva ahora mismo por un deslizamiento en curso.
  function currentOffset(c) {
    if (!c._pzFlip || c._pzFlip.playState !== 'running' || !c._pzFlip._slide) return { x: 0, y: 0 };
    var t = (getComputedStyle(c).translate || '').split(' ');
    return { x: parseFloat(t[0]) || 0, y: parseFloat(t[1]) || 0 };
  }

  // Desliza cada tarjeta desde donde se veía hasta donde quedó (interrumpible: si una tienda
  // responde a mitad de un deslizamiento, sale desde su posición visible, sin saltos).
  function flip() {
    var cards = Array.prototype.slice.call(document.querySelectorAll(CARD));
    if (!cards.length) return;
    if (reduce.matches || !cards[0].animate) { snapshot(cards); return; }
    var vh = window.innerHeight;
    var plan = cards.map(function (c) {
      var before = last.get(c);
      var off = currentOffset(c);
      if (c._pzFlip) { c._pzFlip.cancel(); c._pzFlip = null; }
      return { c: c, before: before && { x: before.x + off.x, y: before.y + off.y } };
    });
    var moved = 0;
    plan.forEach(function (it) {
      var now = pagePos(it.c);
      last.set(it.c, { x: now.x, y: now.y });
      if (!it.before) return; // tarjeta nueva: la anima su entrada en CSS
      var dx = it.before.x - now.x;
      var dy = it.before.y - now.y;
      if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return;
      // Un salto largo (otra fila lejana) deslizándose cruza media pantalla y se siente forzado:
      // en ese caso la tarjeta solo aparece con un fundido breve en su nuevo lugar.
      var far = Math.abs(dy) > 320 || Math.abs(dx) > 640;
      // Solo lo que se ve (antes o después) y con tope, para no gastar en lo que está fuera.
      var visible = (now.bottom > -200 && now.top < vh + 200) || (now.top + dy > -200 && now.top + dy < vh + 200);
      if (!visible || moved >= MAX_ANIMATED) return;
      moved++;
      if (far) {
        it.c._pzFlip = it.c.animate([{ opacity: 0.35 }, { opacity: 1 }], { duration: 160, easing: 'ease-out' });
      } else {
        it.c._pzFlip = it.c.animate(
          [{ translate: dx + 'px ' + dy + 'px' }, { translate: '0px 0px' }],
          { duration: 240, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' }
        );
        it.c._pzFlip._slide = true;
      }
    });
  }

  // Otros cambios de la página (aviso, cifras) también mueven las tarjetas: se actualizan las
  // posiciones guardadas de las que no se están deslizando.
  function resnap() {
    Array.prototype.forEach.call(document.querySelectorAll(CARD), function (c) {
      if (c._pzFlip && c._pzFlip.playState === 'running') return;
      var p = pagePos(c); last.set(c, { x: p.x, y: p.y });
    });
  }

  // Barra de progreso dentro del aviso «Mostrando resultados mientras consultamos tiendas: N de M».
  var RE = /consultamos tiendas:\s*(\d+)\s*de\s*(\d+)/i;
  function progress() {
    var nodes = document.querySelectorAll('main p, main div[role="status"], main span');
    for (var i = 0; i < nodes.length; i++) {
      var n = nodes[i];
      if (n.children.length > 2) continue;
      var m = RE.exec(n.textContent || '');
      if (!m) continue;
      var box = n.closest('[class*="rounded"]') || n.parentElement;
      if (!box) return;
      var bar = box.querySelector(':scope > .pz-progreso');
      if (!bar) {
        bar = document.createElement('span');
        bar.className = 'pz-progreso';
        bar.setAttribute('aria-hidden', 'true');
        bar.appendChild(document.createElement('span'));
        box.classList.add('pz-progreso-box');
        box.appendChild(bar);
      }
      var done = +m[1], total = +m[2] || 1;
      bar.firstChild.style.transform = 'scaleX(' + Math.min(1, done / total).toFixed(3) + ')';
      return;
    }
  }

  // Fotos: mientras cargan, el recuadro queda gris claro y la foto aparece con un fundido al llegar.
  function watchImages(root) {
    Array.prototype.forEach.call((root || document).querySelectorAll(CARD + ' img'), function (img) {
      if (img._pzImg) return;
      img._pzImg = true;
      if (img.complete && img.naturalWidth) return;
      img.classList.add('pz-img-cargando');
      var done = function () { img.classList.remove('pz-img-cargando'); };
      img.addEventListener('load', done, { once: true });
      img.addEventListener('error', done, { once: true });
    });
  }

  // Aviso sobre la grilla cuando una operadora ofrece un precio menor que el «Mejor precio» pero
  // atado a un plan mensual: se explica por qué no compite y se puede ir directo a esa tarjeta.
  function priceOf(card) {
    // Recuadro del precio de la tarjeta (no el de la foto, que también tiene borde redondeado).
    var box = card.querySelector('div.rounded-lg.border.p-2');
    // Se descarta el precio del plan mensual («S/ 95.90 al mes») que va en el texto de la etiqueta.
    var txt = (box ? box.textContent : card.textContent).replace(/S\/\s?[\d.,]+\s*al mes/g, '');
    var m = /S\/\s?([\d,]+(?:\.\d{2})?)/.exec(txt);
    return m ? parseFloat(m[1].replace(/,/g, '')) : null;
  }
  function planNote() {
    var cards = Array.prototype.slice.call(document.querySelectorAll(CARD));
    var grid = cards.length ? cards[0].parentElement : null;
    var old = document.getElementById('pz-plan-nota');
    if (!grid) { if (old) old.remove(); return; }
    var best = null, plan = null;
    cards.forEach(function (c) {
      var txt = c.textContent;
      var price = priceOf(c);
      if (price == null) return;
      var m = /Solo con (Plan .*? al mes)/.exec(txt);
      if (m) { if (!plan || price < plan.price) plan = { price: price, card: c, plan: m[1], store: (c.querySelector('p, span') || {}).textContent }; }
      else if (/Mejor precio/.test(txt) && (best == null || price < best)) best = price;
    });
    if (!plan || (best != null && plan.price >= best)) { if (old) old.remove(); return; }
    var store = '';
    var head = plan.card.querySelector('.truncate, .font-bold, .font-semibold');
    if (head) store = head.textContent.trim();
    var fmt = 'S/ ' + plan.price.toLocaleString('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    var text = 'Con plan de operadora hay un precio menor: ' + fmt + (store ? ' en ' + store : '') + ', solo contratando ' + plan.plan.replace(/^Plan /, 'el plan ') + '. Por eso no cuenta como mejor precio.';
    var note = old;
    if (!note) {
      note = document.createElement('div');
      note.id = 'pz-plan-nota';
      note.className = 'pz-plan-nota';
      note.setAttribute('role', 'note');
      note.appendChild(document.createElement('p'));
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'pz-plan-nota-btn';
      btn.textContent = 'Ver esa oferta';
      note.appendChild(btn);
    }
    if (note.firstChild.textContent !== text) note.firstChild.textContent = text;
    note._card = plan.card;
    note.lastChild.onclick = function () {
      var c = note._card;
      if (!c || !c.isConnected) return;
      c.scrollIntoView({ behavior: reduce.matches ? 'auto' : 'smooth', block: 'center' });
      // Resalte breve de la tarjeta (sin tocar su animación de entrada).
      if (c.animate) c.animate([{ boxShadow: '0 0 0 3px #0071e3' }, { boxShadow: '0 0 0 3px #0071e3', offset: 0.6 }, { boxShadow: '0 0 0 0 rgba(0,113,227,0)' }], { duration: reduce.matches ? 1 : 1600, delay: reduce.matches ? 0 : 250 });
    };
    if (note.nextElementSibling !== grid) grid.parentElement.insertBefore(note, grid);
  }

  var queued = false;
  var observer = new MutationObserver(function (records) {
    // La medición «después» se hace en el mismo tick del cambio, antes del siguiente cuadro.
    var touchesCards = records.some(function (r) {
      return r.type === 'childList' && (r.target.querySelector && r.target.querySelector(':scope > article.group'));
    });
    if (touchesCards) { flip(); watchImages(); }
    if (!queued) {
      queued = true;
      requestAnimationFrame(function () { queued = false; progress(); planNote(); if (!touchesCards) resnap(); });
    }
  });

  function start() {
    var main = document.querySelector('main');
    if (!main) return false;
    observer.observe(main, { childList: true, subtree: true, characterData: true });
    snapshot(Array.prototype.slice.call(document.querySelectorAll(CARD)));
    // Si cambia el tamaño de la ventana o se hace scroll, las posiciones guardadas en página siguen
    // valiendo; al cambiar el ancho, se vuelven a tomar.
    window.addEventListener('resize', function () {
      snapshot(Array.prototype.slice.call(document.querySelectorAll(CARD)));
    });
    return true;
  }

  (function wait() {
    var main = document.querySelector('main');
    var ready = main && Object.keys(main).some(function (k) { return k.indexOf('__reactFiber') === 0; });
    if (ready && start()) return;
    setTimeout(wait, 80);
  })();
})();
