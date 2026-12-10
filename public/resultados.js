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
      // Oculta por el límite de «Mostrar más»: no tiene posición; se olvida la anterior.
      if (!it.c.getClientRects().length) { last.delete(it.c); return; }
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

  // ───────── Mostrar 25 resultados y un botón «Mostrar más resultados» ─────────
  // React pinta la lista completa; aquí solo se ocultan con CSS las tarjetas después del límite
  // (nth-child), así el orden por precio, los filtros y la animación siguen igual. El límite
  // vuelve a 25 en cada búsqueda nueva.
  var STEP = 25;
  var limit = STEP;
  var lastQuery = null;
  var limitStyle = document.createElement('style');
  limitStyle.id = 'pz-limite-css';
  document.head.appendChild(limitStyle);
  var moreBox = null;

  function query() {
    try { return new URLSearchParams(location.search).get('q') || ''; } catch (e) { return ''; }
  }
  function resultList() {
    var card = document.querySelector('main article.group');
    return card ? card.parentElement : null;
  }
  function buildMore() {
    var box = document.createElement('div');
    box.id = 'pz-mas';
    box.className = 'pz-mas';
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'pz-mas-btn';
    var status = document.createElement('p');
    status.className = 'pz-mas-estado';
    status.setAttribute('aria-live', 'polite');
    btn.addEventListener('click', function () {
      var list = resultList();
      var first = list && mainCards(list)[limit];
      limit += STEP;
      applyLimit();
      // El foco pasa a la primera tarjeta nueva para que el teclado siga desde ahí.
      var link = first && first.querySelector('a[href], button');
      if (link) link.focus({ preventScroll: true });
    });
    box.appendChild(status);
    box.appendChild(btn);
    return box;
  }
  // Resultados principales: las tarjetas antes de la fila «Ver N productos relacionados».
  // Los relacionados (después de esa fila) no se limitan: los abre el usuario.
  function mainCards(list) {
    var out = [];
    for (var el = list.firstElementChild; el; el = el.nextElementSibling) {
      if (el === moreBox || el === capBox || el.id === 'pz-elegido-fijo') continue;
      if (el.tagName !== 'ARTICLE') break;
      out.push(el);
    }
    return out;
  }
  // ───────── Producto elegido desde Descuentos (?ver=tienda:id&verurl=…) ─────────
  // Se resalta en la lista y la vista baja hasta él (aunque esté en el puesto 23), para que el
  // usuario vea las otras opciones alrededor. Deja de mover la vista en cuanto el usuario toca algo.
  var pick = (function () {
    try {
      var sp = new URLSearchParams(location.search);
      var id = sp.get('ver'), url = sp.get('verurl');
      if (!id && !url) return null;
      return { id: id || '', path: normPath(url), q: sp.get('q') || '', until: 0, timer: 0, user: false };
    } catch (e) { return null; }
  })();
  function normPath(u) {
    try { var x = new URL(u, location.origin); return x.hostname.replace(/^www\./, '') + x.pathname.replace(/\/$/, '').toLowerCase(); } catch (e) { return ''; }
  }
  function isPick(card) {
    var links = card.querySelectorAll('a[href]');
    for (var i = 0; i < links.length; i++) {
      var h = links[i].getAttribute('href') || '';
      if (pick.path && /^https?:/.test(h) && normPath(h) === pick.path) return true;
      if (pick.id && h.indexOf('/producto?') === 0) {
        var pid = new URLSearchParams(h.split('?')[1]).get('id') || '';
        if (pid === pick.id || pid.indexOf(pick.id + ':') === 0) return true;
      }
    }
    return false;
  }
  function markPick(cards) {
    if (!pick || query() !== pick.q) return;
    var idx = -1;
    cards.forEach(function (c, i) {
      var on = idx < 0 && isPick(c);
      if (on) idx = i;
      c.classList.toggle('pz-elegido', on);
    });
    if (idx < 0) { waitPinned(cards.length); return; }
    pinned(false);
    report(true);
    if (idx >= limit) limit = Math.ceil((idx + 1) / STEP) * STEP;
    if (!pick.until) pick.until = Date.now() + 20000;
    if (pick.user || Date.now() > pick.until) return;
    // Se baja apenas aparece (medio segundo después) y se vuelve a bajar solo si el producto cambió
    // de puesto porque otra tienda respondió; los demás cambios de la página no lo atrasan.
    var spot = idx + ':' + cards.length;
    if (spot === pick.spot) return;
    pick.spot = spot;
    clearTimeout(pick.timer);
    pick.timer = setTimeout(function () {
      var el = document.querySelector('main article.pz-elegido');
      if (el && !pick.user) el.scrollIntoView({ block: 'center', behavior: reduce.matches || pick.moved ? 'auto' : 'smooth' });
      pick.moved = true;
    }, pick.moved ? 250 : 500);
  }
  // Si la búsqueda terminó (4 s sin cambios en la lista) y el producto no salió, se muestra una
  // tarjeta fija «El que elegiste» arriba de los resultados, con los datos que traía Descuentos.
  function waitPinned(n) {
    // Solo se reinicia la espera cuando cambia la cantidad de resultados (otra tienda respondió).
    if (!n || (n === pick.lastN && pick.settle)) return;
    pick.lastN = n;
    clearTimeout(pick.settle);
    pick.settle = setTimeout(function () {
      pick.settle = 0;
      if (query() !== pick.q || document.querySelector('main article.pz-elegido')) return;
      pinned(true);
      report(false);
    }, 4000);
  }
  function saved() {
    try {
      var d = JSON.parse(sessionStorage.getItem('pz-elegido') || 'null');
      return d && d.id === pick.id && Date.now() - d.at < 3600000 ? d : null;
    } catch (e) { return null; }
  }
  function pinned(show) {
    var box = document.getElementById('pz-elegido-fijo');
    if (!show) { if (box) box.remove(); return; }
    var d = saved();
    var list = resultList();
    if (!d || !list || box) return;
    var money = function (v) { return 'S/ ' + Number(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); };
    var mk = function (tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
    box = mk('section', 'pz-fijo');
    box.id = 'pz-elegido-fijo';
    box.setAttribute('aria-label', 'Producto que elegiste en Descuentos');
    if (d.imagen) { var img = mk('img'); img.src = d.imagen; img.alt = ''; img.width = 96; img.height = 96; img.loading = 'lazy'; box.appendChild(img); }
    var body = mk('div', 'pz-fijo-body');
    body.appendChild(mk('p', 'pz-fijo-tag', 'El que elegiste'));
    body.appendChild(mk('p', 'pz-fijo-tienda', d.tienda || ''));
    body.appendChild(mk('h3', 'pz-fijo-nombre', d.nombre || ''));
    var price = mk('p', 'pz-fijo-precio', money(d.precio));
    if (d.antes && d.antes > d.precio) { var was = mk('s', null, money(d.antes)); price.appendChild(document.createTextNode(' ')); price.appendChild(was); }
    body.appendChild(price);
    // Descuentos sale del recorrido de la madrugada: si la tienda ya no lo muestra, lo más probable
    // es que se haya agotado o cambiado durante el día.
    body.appendChild(mk('p', 'pz-fijo-nota', 'No lo encontramos hoy en ' + (d.tienda || 'la tienda') +
      ': puede que se haya agotado o cambiado de precio desde nuestra revisión de anoche. Abajo tienes otras opciones.'));
    var go = mk('a', 'pz-fijo-go', 'Ver oferta');
    go.href = d.url; go.target = '_blank'; go.rel = 'noopener nofollow';
    body.appendChild(go);
    box.appendChild(body);
    // Dentro de la grilla, como primera fila: así queda alineada con las tarjetas y su borde no se corta.
    list.prepend(box);
    // Se le pregunta a la tienda si sigue a la venta: si ya no existe o se agotó, el enlace llevaría
    // a un error, así que se quita el botón y se dice qué pasó (y sale de Descuentos).
    var tienda = d.tienda || 'la tienda';
    fetch('/api/disponible?ref=' + encodeURIComponent(pick.id)).then(function (r) { return r.json(); }).then(function (x) {
      var nota = box.querySelector('.pz-fijo-nota');
      var tag = box.querySelector('.pz-fijo-tag');
      if (x.estado === 'no-existe' || x.estado === 'agotado') {
        if (go.parentNode) go.remove();
        box.classList.add('is-retirado');
        tag.textContent = x.estado === 'agotado' ? 'Agotado hoy' : 'Ya no está a la venta';
        nota.textContent = (x.estado === 'agotado' ? 'Se agotó hoy en ' + tienda : tienda + ' retiró esta publicación') +
          '. Ya lo quitamos de Descuentos. Abajo tienes las opciones que sí están disponibles.';
      } else if (x.estado === 'ok') {
        nota.textContent = 'Sigue a la venta en ' + tienda + (x.precio ? ' a ' + money(x.precio) : '') + ', aunque su buscador no lo muestra para esta búsqueda. Abajo tienes otras opciones.';
      }
    }).catch(function () { /* sin respuesta: queda el aviso general */ });
    if (!pick.user) box.scrollIntoView({ block: 'start', behavior: reduce.matches ? 'auto' : 'smooth' });
  }
  // Cuenta (en los registros del servidor) si el producto elegido apareció o no en la búsqueda.
  function report(found) {
    if (pick.reported) return;
    pick.reported = true;
    try {
      var body = JSON.stringify({ tipo: 'comparar-elegido', encontrado: found, tienda: pick.id.split(':')[0], q: pick.q });
      if (navigator.sendBeacon) navigator.sendBeacon('/api/evento', new Blob([body], { type: 'application/json' }));
    } catch (e) { /* sin red: no se cuenta */ }
  }
  if (pick) ['wheel', 'touchstart', 'keydown', 'pointerdown'].forEach(function (ev) {
    window.addEventListener(ev, function () { pick.user = true; }, { passive: true, once: true });
  });

  // ───────── Capacidad: «128GB · 256GB · 512GB» cuando la búsqueda no la dice ─────────
  // «iPhone 18 Pro» trae varias capacidades mezcladas y cada tienda prioriza distinto; elegir una
  // busca de nuevo con ella («iPhone 18 Pro 256GB»), así ambas formas de escribir dan lo mismo.
  var capBox = null;
  function capOf(card) {
    var t = (card.querySelector('h3') || card).textContent || '';
    var best = 0, label = '';
    var re = /(\d+(?:[.,]\d+)?)\s?(GB|TB)\b/gi, m;
    while ((m = re.exec(t))) {
      var gb = parseFloat(m[1].replace(',', '.')) * (m[2].toUpperCase() === 'TB' ? 1024 : 1);
      if (gb >= 32 && gb > best) { best = gb; label = m[1].replace(',', '.') + m[2].toUpperCase(); }
    }
    return label;
  }
  function capacityChips(cards) {
    var q = query();
    if (!q || /\d\s?(gb|tb)\b/i.test(q) || cards.length < 6) { if (capBox) capBox.remove(); return; }
    var counts = {};
    cards.forEach(function (c) { var l = capOf(c); if (l) counts[l] = (counts[l] || 0) + 1; });
    var caps = Object.keys(counts).filter(function (k) { return counts[k] >= 2; })
      .sort(function (a, b) { return parseFloat(a) * (/TB/.test(a) ? 1024 : 1) - parseFloat(b) * (/TB/.test(b) ? 1024 : 1); });
    if (caps.length < 2) { if (capBox) capBox.remove(); return; }
    var key = q + '|' + caps.join(',');
    var list = resultList();
    if (!list) return;
    if (!capBox || capBox.getAttribute('data-k') !== key) {
      if (capBox) capBox.remove();
      capBox = document.createElement('nav');
      capBox.className = 'pz-caps';
      capBox.setAttribute('aria-label', 'Elegir capacidad');
      capBox.setAttribute('data-k', key);
      var lab = document.createElement('span');
      lab.className = 'pz-caps-t';
      lab.textContent = 'Capacidad:';
      capBox.appendChild(lab);
      caps.forEach(function (c) {
        var a = document.createElement('a');
        a.className = 'pz-caps-chip';
        a.href = '/?q=' + encodeURIComponent(q + ' ' + c);
        a.textContent = c;
        capBox.appendChild(a);
      });
    }
    // Dentro de la grilla, como primera fila (alineado con las tarjetas).
    var fijoEl = document.getElementById('pz-elegido-fijo');
    if (fijoEl && fijoEl.parentNode === list) { if (fijoEl.nextElementSibling !== capBox) fijoEl.after(capBox); }
    else if (list.firstElementChild !== capBox) list.prepend(capBox);
  }

  function applyLimit() {
    var q = query();
    if (q !== lastQuery) { lastQuery = q; limit = STEP; }
    var list = resultList();
    if (!moreBox) moreBox = buildMore();
    if (!list) { if (moreBox.parentNode) moreBox.remove(); return; }
    if (!list.hasAttribute('data-pz-lista')) list.setAttribute('data-pz-lista', '');
    var cards = mainCards(list);
    markPick(cards);
    capacityChips(cards);
    var total = cards.length;
    limitStyle.textContent = '[data-pz-lista] > article.group:nth-of-type(n+' + (limit + 1) + '):not(div ~ article){display:none!important}';
    if (total <= limit) { if (moreBox.parentNode) moreBox.remove(); return; }
    // Va dentro de la grilla, justo después del último resultado principal (ocupa toda la fila).
    var lastCard = cards[cards.length - 1];
    if (lastCard.nextElementSibling !== moreBox) lastCard.after(moreBox);
    var shown = Math.min(limit, total);
    var next = Math.min(STEP, total - shown);
    moreBox.querySelector('.pz-mas-estado').textContent = 'Viendo ' + shown + ' de ' + total + ' resultados';
    moreBox.querySelector('.pz-mas-btn').textContent = 'Mostrar ' + next + ' más';
  }

  var queued = false;
  var observer = new MutationObserver(function (records) {
    // La medición «después» se hace en el mismo tick del cambio, antes del siguiente cuadro.
    var touchesCards = records.some(function (r) {
      return r.type === 'childList' && (r.target.querySelector && r.target.querySelector(':scope > article.group'));
    });
    if (touchesCards) { applyLimit(); flip(); watchImages(); }
    if (!queued) {
      queued = true;
      requestAnimationFrame(function () { queued = false; applyLimit(); progress(); if (!touchesCards) resnap(); });
    }
  });

  function start() {
    var main = document.querySelector('main');
    if (!main) return false;
    observer.observe(main, { childList: true, subtree: true, characterData: true });
    applyLimit();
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
