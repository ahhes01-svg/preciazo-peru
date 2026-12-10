// Aplica los ajustes del motor local al frontend compilado del sitio original.
// Conserva el archivo original como page-Lc7aEB_D.orig.js y regenera page-Lc7aEB_D.js.
// Cada parche verifica que su punto de anclaje exista exactamente las veces esperadas; si el
// frontend cambia, el script se detiene en lugar de producir un archivo roto.
//
// Uso: node scripts/patch-frontend.js

const fs = require('fs');
const path = require('path');

const DIR = path.join(__dirname, '..', 'public', '_next', 'static', 'chunks');
const TARGET = path.join(DIR, 'page-Lc7aEB_D.js');
const ORIGINAL = path.join(DIR, 'page-Lc7aEB_D.orig.js');

if (!fs.existsSync(ORIGINAL)) fs.copyFileSync(TARGET, ORIGINAL);
let src = fs.readFileSync(ORIGINAL, 'utf8');

const RESULTS_GRID = 'children:(()=>{let __R=e=>(0,G.jsx)(Ym,{item:e,paymentFilter:f,best:e.kind===`product`&&he!==null&&Nm(e,f)===he.best,updatedAt:L?.updatedAt??null,onAdd:()=>void Me(e)},e.id),__D=(k,t,n,btn)=>(0,G.jsxs)(`div`,{id:`grupo-${k}`,style:{gridColumn:`1 / -1`},className:`flex scroll-mt-24 items-center gap-2 pt-1 text-[11px] text-slate-400`,children:[(0,G.jsx)(`span`,{className:`h-px flex-1 bg-slate-200 dark:bg-slate-700`}),btn?(0,G.jsxs)(`button`,{type:`button`,"aria-expanded":__open,style:{minHeight:44},className:`rounded-full border border-slate-200 bg-white px-3 py-1 font-semibold text-slate-600 outline-none hover:border-slate-300 hover:text-slate-900 focus-visible:ring-2 focus-visible:ring-[var(--brand-coral)] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300`,onClick:()=>__setOpen(x=>!x),children:[__open?`Ocultar `:`Ver `,n,` `,t]}):(0,G.jsxs)(`span`,{className:`font-semibold`,children:[t,` · `,n]}),(0,G.jsx)(`span`,{className:`h-px flex-1 bg-slate-200 dark:bg-slate-700`})]},k),__P=pe.filter(e=>e.kind!==`accessory`),__A=pe.filter(e=>e.kind===`accessory`),__typed=__P.some(e=>e.groupKey),__main=__typed?__P:__P.filter(e=>!e.engine||e.tier===`exact`),__rest=__typed?[]:__P.filter(e=>e.engine&&e.tier!==`exact`),__out=[],__last=null;if(__typed){for(let e of __P){if(e.groupKey!==__last){__out.push(__D(`h-${e.groupKey}`,e.groupLabel,__P.filter(x=>x.groupKey===e.groupKey).length));__last=e.groupKey}__out.push(__R(e))}}else{__out.push(...__main.map(__R));if(__rest.length){let __lbl=__rest.every(e=>e.tier===`related`)?`productos relacionados`:__rest.every(e=>e.tier===`variant`)?`variantes`:`otros modelos y variantes`,__show=__open||__main.length===0;__main.length>0&&__out.push(__D(`h-otros`,__lbl,__rest.length,!0));__show&&__out.push(...__rest.map(__R))}}return[...__out,__A.length>0&&__D(`h-acc`,`Accesorios compatibles`,__A.length),...__A.map(__R)]})()';

const ENGINE_NOTE = 'L?.engine?.clarify&&(0,G.jsxs)(`div`,{className:`mt-3 rounded-2xl border border-orange-200 bg-orange-50/60 p-3 sm:p-4`,role:`group`,"aria-label":L.engine.clarify.question,children:[(0,G.jsx)(`p`,{className:`text-sm font-black text-slate-950`,children:L.engine.clarify.question}),(0,G.jsx)(`p`,{className:`mt-0.5 text-xs text-slate-600`,children:`Encontramos productos de varios tipos. Elige uno para comparar precios del mismo producto.`}),(0,G.jsxs)(`div`,{className:`mt-2.5 flex flex-wrap gap-2`,children:[...L.engine.clarify.options.map(o=>(0,G.jsxs)(`button`,{type:`button`,className:`min-h-10 rounded-full border border-orange-300 bg-white px-3.5 text-sm font-bold text-slate-900 outline-none transition-colors hover:border-[var(--brand-coral)] hover:bg-orange-50 focus-visible:ring-2 focus-visible:ring-[var(--brand-coral)]`,onClick:()=>{a(o.query),ce(o.query)},children:[o.label,(0,G.jsxs)(`span`,{className:`ml-1.5 text-xs font-semibold text-slate-500`,children:[`(`,o.count,`)`]})]},o.query)),(0,G.jsx)(`button`,{type:`button`,className:`min-h-10 rounded-full border border-dashed border-slate-300 bg-white px-3.5 text-sm font-semibold text-slate-700 outline-none hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-[var(--brand-coral)]`,onClick:()=>{a(`${L.engine.clarify.original} `);let x=document.querySelector(`input[type=search],main input,input`);x&&(x.focus(),x.setSelectionRange?.(x.value.length,x.value.length))},children:`Otro: escribir qué necesito`}),(0,G.jsx)(`button`,{type:`button`,className:`min-h-10 rounded-full px-3.5 text-sm font-semibold text-slate-600 underline-offset-2 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-[var(--brand-coral)]`,onClick:()=>document.getElementById(`grupo-h-g0`)?.scrollIntoView({behavior:`smooth`,block:`start`}),children:`Ver todas las categorías`})]})]}),L?.engine?.interpretation&&(0,G.jsxs)(`p`,{className:`mt-1.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-600`,children:[`Interpretación elegida: «`,L.engine.interpretation.original,`» → `,(0,G.jsx)(`strong`,{className:`text-slate-900`,children:L.engine.interpretation.label}),(0,G.jsx)(`button`,{type:`button`,className:`rounded-full border border-slate-200 px-2 py-0.5 font-semibold text-[var(--brand-coral)] outline-none hover:bg-orange-50 focus-visible:ring-2 focus-visible:ring-[var(--brand-coral)]`,onClick:()=>{let q=L.engine.interpretation.original;a(q),ce(q)},children:`Cambiar`})]}),L?.engine?.note&&(0,G.jsx)(`p`,{className:`mt-1.5 text-xs leading-5 text-slate-600`,role:`status`,children:L.engine.note}),L?.engine?.suggestions?.length>0&&(0,G.jsxs)(`p`,{className:`mt-1 flex flex-wrap items-center gap-1.5 text-xs text-slate-600`,children:[L.engine.suggestions.some(s=>/ (reacondicionado|seminuevo)$/.test(s))?`Ver ofertas:`:`¿Quisiste decir?`,L.engine.suggestions.map(s=>(0,G.jsx)(`button`,{type:`button`,className:`rounded-full border border-slate-200 px-2 py-0.5 font-semibold text-[var(--brand-coral)] outline-none hover:bg-orange-50 focus-visible:ring-2 focus-visible:ring-[var(--brand-coral)]`,onClick:()=>{a(s),ce(s)},children:s},s))]}),';

const CARD_BADGES = 'e.engine&&e.available===!1&&(0,G.jsx)(Ef,{className:`px-1.5 py-0 text-[10px] bg-rose-100 text-rose-800 hover:bg-rose-100 sm:px-2 sm:text-xs`,children:`Sin stock`}),e.engine&&e.operatorName&&e.channel===`retail-operator`&&(0,G.jsxs)(Ef,{className:`px-1.5 py-0 text-[10px] bg-sky-100 text-sky-800 hover:bg-sky-100 sm:px-2 sm:text-xs`,title:`Según ${e.operatorEvidence}`,children:[`Operadora: `,e.operatorName]}),e.engine&&e.unlocked&&(0,G.jsx)(Ef,{className:`px-1.5 py-0 text-[10px] bg-teal-50 text-teal-800 hover:bg-teal-50 sm:px-2 sm:text-xs`,children:`Equipo liberado`}),e.engine&&e.channel===`operator-plan`&&(0,G.jsx)(Ef,{className:`px-1.5 py-0 text-[10px] bg-violet-50 text-violet-800 hover:bg-violet-50 sm:px-2 sm:text-xs`,title:(e.conditions||[]).join(` · `),children:`Con condiciones`}),';

const PATCHES = [
  // Comparar desde Descuentos: la búsqueda pide además el producto elegido (?ver=tienda:id), que
  // la tienda puede listar más abajo de sus primeros resultados. window.__pzIncluir está en alertas.js.
  ['incluir el producto elegido en la búsqueda',
    'fetch(`/api/search?q=${encodeURIComponent(t)}&stream=1`,{signal:a.signal})',
    'fetch(`/api/search?q=${encodeURIComponent(t)}&stream=1`+(window.__pzIncluir?window.__pzIncluir(t):``),{signal:a.signal})'],
  ['identificación en el servidor',
    'function Im(e,t){return t.filter(t=>$p(e,t.title)).map(t=>({...t,..._m(e,t)}))}',
    'var __OPN={bitel:`Bitel`,claro:`Claro`,entel:`Entel`,movistar:`Movistar`};function Im(e,t){let __ids=new Set;return t.filter(t=>t.id==null||!__ids.has(t.id)&&__ids.add(t.id)).filter(t=>t.engine?!0:$p(e,t.title)).map(t=>t.engine?t:({...t,..._m(e,t)}))}'],
  // Encabezado de la portada: titular en dos líneas y descripción visible también en celular.
  // El mismo texto está en public/index.html (HTML ya dibujado); deben coincidir para que React no
  // vuelva a dibujar la página al hidratarla.
  ['titular de la portada',
    'children:[`Encuentra el `,(0,G.jsx)(`span`,{className:`text-[#ff806e]`,children:`mejor precio`}),` del producto que buscas`]}),(0,G.jsx)(`p`,{className:`mt-4 hidden max-w-[760px] text-base leading-7 text-slate-300 sm:block`,children:`Comparamos ofertas del mismo modelo, capacidad y versión para evitar resultados equivocados.`})',
    'children:[`Encuentra tu`,(0,G.jsx)(`br`,{}),(0,G.jsx)(`span`,{className:`pz-grad`,children:`preciazo.`})]}),(0,G.jsx)(`p`,{className:`mt-4 max-w-[760px] text-base leading-7 text-slate-300`,children:`Buscamos el mismo modelo en las principales tiendas del Perú y te mostramos dónde está más barato hoy.`})'],
  // Una tienda puede devolver el mismo producto dos veces (patrocinado y normal). Con dos tarjetas de
  // igual clave React deja una tarjeta "huérfana" que seguía en pantalla en la búsqueda siguiente
  // (AirPods al buscar un iPhone). Cada lista se deja con ids únicos antes de dibujarla.
  ['ids únicos al mostrar avances',
    'function Sm(e,t=48,n=24){return[',
    'function Sm(e,t=48,n=24){e=[...new Map(e.map(x=>[x.id,x])).values()];return['],
  ['orden por nivel de coincidencia',
    '(e.kind===t.kind?0:e.kind===`product`?-1:1)||Number(t.priceVerified)-Number(e.priceVerified)',
    '(e.kind===t.kind?0:e.kind===`product`?-1:1)||(e.groupRank??0)-(t.groupRank??0)||(e.tierRank??0)-(t.tierRank??0)||Number(t.priceVerified)-Number(e.priceVerified)', 2],
  ['orden en el límite por tienda',
    'function bm(e,t){return Number(t.priceVerified)',
    'function bm(e,t){return(e.groupRank??0)-(t.groupRank??0)||(e.tierRank??0)-(t.tierRank??0)||Number(t.priceVerified)'],
  ['estado de "otros modelos" plegados',
    '[_,v]=(0,h.useState)(!1),',
    '[_,v]=(0,h.useState)(!1),[__open,__setOpen]=(0,h.useState)(!1),'],
  // Acciones de la tarjeta: «Ir» (tienda, acción principal), «Detalles» (ficha comparada) y
  // «Monitorear». El orden y el ancho se ajustan en public/tema-apple.css (.pz-acciones).
  ['acciones de la tarjeta: Ir y Detalles',
    "(0,G.jsxs)(`a`,{href:e.url,target:`_blank`,rel:`noreferrer`,\"aria-label\":`Ver ${e.title} en ${e.store}`,children:[(0,G.jsx)(H,{className:`size-3.5 shrink-0`}),(0,G.jsx)(`span`,{className:`sm:hidden`,children:`Ver`}),(0,G.jsxs)(`span`,{className:`hidden sm:inline`,children:[`Ver en `,e.store]})]})",
    "(0,G.jsxs)(`a`,{href:e.url,target:`_blank`,rel:`noreferrer`,\"aria-label\":`Ir a ${e.store} para ver ${e.title} (abre otra pestaña)`,children:[`Ir`,(0,G.jsx)(H,{className:`size-3.5 shrink-0`,\"aria-hidden\":`true`})]})}),e.engine&&e.detailQuery&&(0,G.jsx)($,{variant:`outline`,className:`pz-detalles h-auto min-h-9 whitespace-normal px-1.5 py-2 text-xs font-bold leading-4 sm:min-h-10 sm:px-2`,asChild:!0,children:(0,G.jsx)(`a`,{href:`/producto?q=${encodeURIComponent(e.detailQuery)}&id=${encodeURIComponent(e.id)}&from=${encodeURIComponent(new URL(location.href).searchParams.get(`q`)||``)}`,\"aria-label\":`Detalles y comparación de ${e.title}`,children:`Detalles`})"],
  ['contenedor de acciones de la tarjeta',
    "(0,G.jsxs)(`div`,{className:`grid grid-cols-2 gap-1.5 sm:gap-2`,children:[(0,G.jsx)($,{className:`h-auto min-h-9 whitespace-normal bg-[var(--brand-coral)]",
    "(0,G.jsxs)(`div`,{className:`pz-acciones grid grid-cols-2 gap-1.5 sm:gap-2`,children:[(0,G.jsx)($,{className:`pz-ir h-auto min-h-9 whitespace-normal bg-[var(--brand-coral)]"],
  ['Monitorear en todos los tamaños',
    "(0,G.jsx)(`span`,{className:`sm:hidden`,children:`Alerta`}),(0,G.jsx)(`span`,{className:`hidden sm:inline`,children:`Monitorear`})",
    "(0,G.jsx)(`span`,{children:`Monitorear`})"],
  ['visibilidad de variantes y alternativas',
    '(e.kind===`accessory`?_:e.priceVerified)&&(u===`all`||e.storeId===u)&&n&&r&&',
    '(e.kind===`accessory`?_:e.engine?!0:e.priceVerified)&&(u===`all`||e.storeId===u)&&n&&r&&'],
  ['grupos de resultados y accesorios separados',
    'children:pe.map(e=>(0,G.jsx)(Ym,{item:e,paymentFilter:f,best:e.kind===`product`&&he!==null&&Nm(e,f)===he.best,updatedAt:L?.updatedAt??null,onAdd:()=>void Me(e)},e.id))',
    RESULTS_GRID],
  ['nota de interpretación y sugerencias',
    'L&&(0,G.jsxs)(`p`,{className:`mt-1 text-xs text-slate-400`,children:[`Actualizado `',
    `${ENGINE_NOTE}L&&(0,G.jsxs)(\`p\`,{className:\`mt-1 text-xs text-slate-400\`,children:[\`Actualizado \``],
  ['metadatos del motor en el resumen',
    'cacheHit:!!i.cache?.hit,interpretedQuery:i.interpretedQuery})',
    'cacheHit:!!i.cache?.hit,interpretedQuery:i.interpretedQuery,engine:i.engine})'],
  ['etiqueta de coincidencia en la tarjeta',
    'children:e.kind===`accessory`?`Relacionado`:e.matchVerified?',
    'children:e.engine?e.tierLabel:e.kind===`accessory`?`Relacionado`:e.matchVerified?'],
  ['explicación visible en celular',
    '(0,G.jsx)(`span`,{className:`hidden sm:inline`,children:e.kind===`accessory`?`Complemento del producto`',
    '(0,G.jsx)(`span`,{className:e.engine?`basis-full text-slate-600 sm:basis-auto`:`hidden sm:inline`,children:e.engine?(e.matchLabel===`Coincidencia exacta`?null:e.matchLabel):e.kind===`accessory`?`Complemento del producto`'],
  ['insignias de nivel, operadora y condiciones',
    'e.purchaseModeLabel&&(0,G.jsxs)(Ef,',
    `${CARD_BADGES}e.purchaseModeLabel&&(0,G.jsxs)(Ef,`],
  ['explicación con salto de línea en celular',
    'flex min-w-0 items-center gap-1.5 text-[10px] text-slate-500 sm:min-h-6 sm:flex-wrap',
    'flex min-w-0 flex-wrap items-center gap-1.5 text-[10px] text-slate-500 sm:min-h-6'],
  ['insignia de accesorio',
    "children:`Accesorio compatible`})",
    'children:e.engine&&e.compatibility!==`confirmed`?`Accesorio · compatibilidad por confirmar`:`Accesorio compatible`})'],
  ['sin aviso de precio para variantes del motor',
    'e.kind===`product`&&!e.priceVerified&&(0,G.jsx)(Ef',
    'e.kind===`product`&&!e.priceVerified&&!e.engine&&(0,G.jsx)(Ef'],
  ['consulta en la URL y casilla de accesorios conservada',
    'R(t),v(!1);try{let e=ie.current.get(r)',
    'R(t),__setOpen(!1);try{let __u=new URL(location.href);__u.searchParams.set(`q`,t),history.replaceState(history.state,``,__u)}catch{}try{let e=ie.current.get(r)'],
  ['casilla de accesorios conservada al terminar',
    'b(a),v(!1),R(i.interpretedQuery?.trim()||t)',
    'b(a),R(i.interpretedQuery?.trim()||t)'],
  ['búsqueda desde la URL al abrir',
    '},[i]);(0,h.useEffect)(()=>{let e=i.trim(),t=Sp(e)',
    '},[i]);(0,h.useEffect)(()=>{let q=new URL(location.href).searchParams.get(`q`);q&&q.trim().length>=2&&(a(q),ce(q))},[]);(0,h.useEffect)(()=>{let e=i.trim(),t=Sp(e)'],
  ['siluetas de tarjetas mientras se consulta',
    "[1,2,3,4].map(e=>(0,G.jsx)(`div`,{className:`h-[360px] animate-pulse rounded-xl border border-slate-100 bg-slate-50 motion-reduce:animate-none sm:h-[400px]`},e))",
    "[1,2,3,4,5,6,7,8].map(e=>(0,G.jsxs)(`div`,{className:`animate-pulse rounded-xl border border-slate-100 bg-white motion-reduce:animate-none`,style:{padding:10},children:[(0,G.jsx)(`div`,{className:`aspect-square rounded-lg bg-slate-100`}),(0,G.jsx)(`div`,{className:`rounded bg-slate-100`,style:{height:12,width:`45%`,marginTop:12}}),(0,G.jsx)(`div`,{className:`rounded bg-slate-100`,style:{height:14,width:`92%`,marginTop:8}}),(0,G.jsx)(`div`,{className:`rounded bg-slate-100`,style:{height:14,width:`70%`,marginTop:6}}),(0,G.jsx)(`div`,{className:`rounded-lg border border-slate-100 bg-slate-50`,style:{height:58,marginTop:12}}),(0,G.jsx)(`div`,{className:`rounded-md bg-slate-200`,style:{height:38,marginTop:10}})]},e))"],
  // Marca: Preciazo Perú.
  ['marca en la cabecera', 'children:[`PrecioAlerta `,', 'children:[`Preciazo `,'],
  ['marca en el pie', '© 2026 PrecioAlerta Perú', '© 2026 Preciazo Perú'],
  ['marca en el aviso legal', 'PrecioAlerta Perú es un comparador', 'Preciazo Perú es un comparador'],
  ['logo', '/logo-precioalerta-peru-512.png', '/marca/icono.svg'],
  // Nombre de la marca en la cabecera: «precia↘o» dibujado (la z es la flecha a la baja).
  // Dos imágenes, una para cada tema; el mismo cambio está en public/index.html y producto.html.
  ['nombre de la marca en la cabecera',
    "(0,G.jsxs)(`p`,{className:`truncate text-[17px] font-extrabold tracking-tight`,children:[`Preciazo `,(0,G.jsx)(`span`,{className:`text-[#ff4f38]`,children:`Perú`})]})",
    "(0,G.jsxs)(`p`,{className:`pz-marca truncate text-[17px] font-extrabold tracking-tight`,children:[(0,G.jsx)(`img`,{src:`/marca/nombre.svg`,alt:`Preciazo`,className:`pz-nombre`,width:`112`,height:`26`}),(0,G.jsx)(`img`,{src:`/marca/nombre-oscuro.svg`,alt:``,className:`pz-nombre-oscuro`,width:`112`,height:`26`})]})"],
  // Enlace a los términos y condiciones (public/terminos.html), debajo de la política de privacidad.
  ['enlace a términos y condiciones',
    "children:[(0,G.jsx)(Vm,{}),(0,G.jsx)(`p`,{className:`mt-3 text-xs leading-5 text-slate-400`",
    "children:[(0,G.jsx)(Vm,{}),(0,G.jsxs)(`a`,{href:`/terminos`,className:`pz-terminos flex min-h-10 w-full items-center gap-2 rounded-lg px-2 text-left text-sm font-semibold text-slate-600 outline-none transition-colors hover:bg-slate-100 hover:text-slate-950 focus-visible:ring-2 focus-visible:ring-[var(--brand-coral)] focus-visible:ring-offset-2`,children:[(0,G.jsxs)(`svg`,{xmlns:`http://www.w3.org/2000/svg`,width:`24`,height:`24`,viewBox:`0 0 24 24`,fill:`none`,stroke:`currentColor`,strokeWidth:`2`,strokeLinecap:`round`,strokeLinejoin:`round`,className:`size-4`,\"aria-hidden\":`true`,children:[(0,G.jsx)(`path`,{d:`M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z`}),(0,G.jsx)(`path`,{d:`M14 2v4a2 2 0 0 0 2 2h4`}),(0,G.jsx)(`path`,{d:`M10 9H8`}),(0,G.jsx)(`path`,{d:`M16 13H8`}),(0,G.jsx)(`path`,{d:`M16 17H8`})]}),` Términos y condiciones`]}),(0,G.jsx)(`p`,{className:`mt-3 text-xs leading-5 text-slate-400`"],

  // Cabecera más limpia: sin eslogan ni «N tiendas activas».
  // El eslogan también se quitó de public/index.html y producto.html.
  ['cabecera sin eslogan',
    ",(0,G.jsx)(`p`,{className:`hidden text-xs text-slate-500 sm:block`,children:`Compara mejor. Compra informado.`})",
    ''],
  ['cabecera sin «tiendas activas»',
    "Ce.length>0&&(0,G.jsxs)(Ef,{variant:`outline`,className:`hidden h-8 gap-1.5 border-emerald-200 bg-emerald-50 px-3 font-semibold text-emerald-800 md:flex`,children:[(0,G.jsx)(`span`,{className:`size-2 rounded-full bg-emerald-500`}),` `,Ce.length,` tiendas activas`]}),",
    ''],
  // El botón de tema lleva la clase pz-tema: con sesión iniciada se oculta y el cambio de tema
  // pasa al menú de la cuenta (public/cuenta.js). Misma clase en public/index.html.
  ['clase del botón de tema',
    'className:`size-10 rounded-xl bg-white text-slate-700 shadow-none dark:bg-slate-900 dark:text-slate-100`,"aria-label":a?',
    'className:`pz-tema size-10 rounded-xl bg-white text-slate-700 shadow-none dark:bg-slate-900 dark:text-slate-100`,"aria-label":a?'],
  // Sin el texto de ayuda bajo el buscador (también quitado de public/index.html).
  ['buscador sin texto de ayuda',
    ",(0,G.jsxs)(`div`,{className:`mt-2.5 hidden items-start gap-2 text-[13px] leading-5 text-slate-400 sm:flex`,children:[(0,G.jsx)(te,{className:`mt-0.5 size-3.5 shrink-0`,\"aria-hidden\":`true`}),(0,G.jsx)(`p`,{id:`search-help`,children:`Escribe la marca, el modelo y, si aplica, la capacidad. También puedes presionar Enter.`})]})",
    ''],
  ['buscador: descripción sin el texto de ayuda',
    '"aria-describedby":`search-help search-feedback`', '"aria-describedby":`search-feedback`'],
  // Logos de tiendas junto a su nombre: texto alternativo vacío (el nombre ya se lee al lado).
  ['logos de tiendas sin texto alternativo repetido',
    '(0,G.jsx)(`img`,{src:s,alt:r.name,', '(0,G.jsx)(`img`,{src:s,alt:``,'],
  // Al buscar, en cualquier tamaño de pantalla se lleva la vista a los resultados (antes solo en
  // móvil), para que la entrada de las tarjetas se vea; sin animación con movimiento reducido.
  ['ir a los resultados al buscar, en todas las pantallas',
    'i.trim().length>=2&&window.matchMedia(`(max-width: 639px)`).matches&&requestAnimationFrame(()=>document.getElementById(`results-title`)?.scrollIntoView({behavior:`smooth`,block:`start`}))',
    'i.trim().length>=2&&requestAnimationFrame(()=>document.getElementById(`results-title`)?.scrollIntoView({behavior:window.matchMedia(`(prefers-reduced-motion: reduce)`).matches?`auto`:`smooth`,block:`start`}))'],
  // Navegación lateral: cada botón lleva data-nav con su sección (también en public/index.html),
  // para poder ocultar secciones desde CSS sin cambiar el orden de los elementos.
  ['data-nav en la navegación lateral',
    'Ie.map(n=>(0,G.jsxs)(`button`,{type:`button`,', 'Ie.map(n=>(0,G.jsxs)(`button`,{type:`button`,"data-nav":n.id,'],
  // «Conectores» pasa a ser «Categorías» (mismo id interno de pestaña). Ícono layout-grid de
  // Lucide, etiqueta y contenido; public/categorias.js llena #pz-categorias. La etiqueta y el
  // ícono también cambian en public/index.html.
  ['ícono de categorías',
    'Ae.node;var je=y(Ae),',
    'Ae.node;var je=y(Ae),__pzCal=y({name:`badge-percent`,size:24,node:[[`path`,{d:`M3.85 8.62a4 4 0 0 1 4.78-4.77 4 4 0 0 1 6.74 0 4 4 0 0 1 4.78 4.78 4 4 0 0 1 0 6.74 4 4 0 0 1-4.77 4.78 4 4 0 0 1-6.75 0 4 4 0 0 1-4.78-4.77 4 4 0 0 1 0-6.76Z`,key:`b1`}],[`path`,{d:`m15 9-6 6`,key:`b2`}],[`path`,{d:`M9 9h.01`,key:`b3`}],[`path`,{d:`M15 15h.01`,key:`b4`}]]}),'],
  ['sección Categorías en la navegación',
    // y va justo debajo de «Comparar».
    '{id:`comparar`,label:`Comparar`,icon:Te},{id:`monitoreo`,label:`Monitoreados`,icon:x,count:S.length},{id:`alertas`,label:`Alertas`,icon:T,count:w.filter(e=>!e.seen).length},{id:`conectores`,label:`Conectores`,icon:je}',
    '{id:`comparar`,label:`Comparar`,icon:Te},{id:`conectores`,label:`Descuentos`,icon:__pzCal},{id:`monitoreo`,label:`Monitoreados`,icon:x,count:S.length},{id:`alertas`,label:`Alertas`,icon:T,count:w.filter(e=>!e.seen).length}'],
  ['contenido de la sección Categorías',
    require('fs').readFileSync(require('path').join(__dirname, 'conectores-original.txt'), 'utf8'),
    '(0,G.jsxs)(cp,{value:`conectores`,children:[(0,G.jsx)(eh,{title:`Descuentos`,text:`En verde, lo que comprobamos. En gris, lo que dice la tienda.`}),(0,G.jsx)(`div`,{id:`pz-categorias`})]})'],
  // Tarjetas con precio atado a un plan de operadora: compiten por el mejor precio y el texto del
  // precio dice qué plan exige («Precio con Plan Max Ilimitado S/ 95.90 al mes»).
  ['texto del precio con plan de operadora',
    'children:!e.priceVerified&&e.kind===`product`?`Precio no incluido en la comparación`:',
    'children:e.planPrice&&e.priceVerified&&(e.conditions||[]).find(c=>/al mes$/.test(c))?`Precio con ${(e.conditions||[]).find(c=>/al mes$/.test(c))}`:!e.priceVerified&&e.kind===`product`?`Precio no incluido en la comparación`:'],
  // Cabecera de resultados más compacta: sin «Actualizado … · N/M tiendas respondieron» (cada
  // tarjeta ya dice la hora de consulta y el progreso se ve mientras se busca).
  ['resultados sin la línea «Actualizado … tiendas respondieron»',
    'L&&(0,G.jsxs)(`p`,{className:`mt-1 text-xs text-slate-400`,children:[`Actualizado `,Mm(L.updatedAt),` · `,L.responded,`/`,L.queried,` tiendas respondieron`,L.cacheHit?` · resultado precargado`:``]})',
    '!1'],
  ['botón de cerrar de diálogos y paneles en español (lector de pantalla)',
    '(0,G.jsx)(`span`,{className:`sr-only`,children:`Close`})',
    '(0,G.jsx)(`span`,{className:`sr-only`,children:`Cerrar`})', 2],
  // Precarga de búsquedas populares (resultados al instante): cada 60 min en vez de 20, y nunca
  // con «ahorro de datos» o conexión lenta (2G/3G), donde cuesta datos y bloquea el celular.
  ['precarga de populares: cada 60 min',
    ',Om=1200*1e3',
    ',Om=3600*1e3'],
  ['precarga de populares: no con ahorro de datos ni conexión lenta',
    '(0,h.useEffect)(()=>{if(j)return;let e=!1,t,n,r=null,i={lastWarm',
    '(0,h.useEffect)(()=>{if(j||(()=>{try{let c=navigator.connection;return!!c&&(!!c.saveData||/2g|3g/.test(c.effectiveType||``))}catch{return!1}})())return;let e=!1,t,n,r=null,i={lastWarm'],
  // El logo y el nombre llevan al inicio (también cambiado en public/index.html: <div> → <a href="/">).
  ['logo y nombre enlazan al inicio',
    '(0,G.jsxs)(`div`,{className:`flex min-w-0 items-center gap-2.5`,',
    '(0,G.jsxs)(`a`,{href:`/`,"aria-label":`Preciazo, ir al inicio`,className:`flex min-w-0 items-center gap-2.5`,'],
  ['tarjeta de resultado sin la línea «Consulta: fecha» (se sobreentiende que es de ahora)',
    'r&&(0,G.jsxs)(`p`,{className:`text-[10px] leading-4 text-slate-400 sm:text-xs`,children:[`Consulta: `,Mm(r)]}),',
    ''],
  ['precio atípico: etiqueta «Precio sospechoso» en ámbar',
    '!e.priceVerified&&e.kind===`product`?`Precio no incluido en la comparación`',
    'e.priceOutlier?(0,G.jsx)(`span`,{className:`pz-sospechoso`,children:`Precio sospechoso`}):!e.priceVerified&&e.kind===`product`?`Precio no incluido en la comparación`'],
  // «Alertas» se une a «Monitoreados» (public/alertas.js): sin botón propio en el menú; el número
  // del menú pasa a Monitoreados y cuenta solo los avisos nuevos desde la última visita.
  ['Alertas dentro de Monitoreados: menú',
    '{id:`monitoreo`,label:`Monitoreados`,icon:x,count:S.length},{id:`alertas`,label:`Alertas`,icon:T,count:w.filter(e=>!e.seen).length},',
    '{id:`monitoreo`,label:`Monitoreados`,icon:x,count:__pzAlertas.badge(w)||void 0},'],
  ['Alertas dentro de Monitoreados: tarjeta «En precio objetivo»',
    'note:`alertas activadas`,onClick:()=>t(`alertas`)}', 'note:`alertas activadas`,onClick:()=>t(`monitoreo`)}'],
  // Tarjeta de producto monitoreado: foto, cambio con flecha y porcentaje (no solo color), precio
  // objetivo con lo que falta, y un historial vacío que explica que se arma solo.
  ['Monitoreados: foto del producto',
    '(0,G.jsxs)(`div`,{className:`min-w-0`,children:[(0,G.jsxs)(`div`,{className:`flex items-center gap-2`,children:[(0,G.jsx)(rh,',
    '(0,G.jsxs)(`div`,{className:`min-w-0 pz-mon-prod`,children:[e.imageUrl?(0,G.jsx)(`img`,{src:e.imageUrl,alt:``,loading:`lazy`,className:`pz-mon-img`}):(0,G.jsx)(`div`,{className:`pz-mon-img pz-mon-img-vacia`,"aria-hidden":`true`,children:String(e.storeName||e.store||`?`).slice(0,1)}),(0,G.jsxs)(`div`,{className:`flex items-center gap-2`,children:[(0,G.jsx)(rh,'],
  ['Monitoreados: precio objetivo bajo el nombre (se define o cambia desde aquí)',
    '(0,G.jsxs)(`p`,{className:`mt-1 text-xs text-slate-500`,children:[`Actualizado: `,Mm(e.updatedAt)]}),',
    '(0,G.jsx)(`p`,{className:`mt-1 text-xs text-slate-500`,title:`Actualizado: ${Mm(e.updatedAt)}`,children:window.__pzHace?__pzHace(e.checkedAt||e.updatedAt):`Actualizado: ${Mm(e.updatedAt)}`}),(0,G.jsxs)(`div`,{className:`pz-mon-obj${e.targetPrice!=null&&e.currentPrice!=null&&e.currentPrice<=e.targetPrice?` pz-mon-obj-ok`:``}`,children:[e.targetPrice!=null&&(0,G.jsx)(`span`,{children:e.currentPrice!=null&&e.currentPrice<=e.targetPrice?`Tu objetivo: ${jm(e.targetPrice,e.currency)} · alcanzado`:`Tu objetivo: ${jm(e.targetPrice,e.currency)}${e.currentPrice!=null?` · faltan ${jm(e.currentPrice-e.targetPrice,e.currency)}`:``}`}),(0,G.jsx)(`button`,{type:`button`,className:`pz-mon-obj-btn`,onClick:()=>__pzObjetivo.abrir(e),"aria-label":e.targetPrice!=null?`Cambiar precio objetivo de ${e.title}`:`Definir precio objetivo de ${e.title}`,children:e.targetPrice!=null?`Cambiar`:`+ Avísame si baja a…`})]}),'],
  // La lista se puede recargar desde fuera de React (public/alertas.js, al guardar un objetivo).
  ['Monitoreados: recargar la lista desde fuera',
    'M(!1)}},[]),se=(0,h.useCallback)', 'M(!1)}},[]),__pzR=(window.__pzRecargar=U),se=(0,h.useCallback)'],
  // Historial con todas las lecturas al mismo precio: una línea de texto, no una gráfica plana.
  ['Monitoreados: historial sin cambios',
    'return(0,G.jsxs)(`div`,{className:`mt-5 border-t border-slate-100 pt-4`,',
    'if(c===l)return(0,G.jsx)(`div`,{className:`pz-hist-igual mt-4 rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-4 py-3`,children:(0,G.jsxs)(`div`,{className:`flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between`,children:[(0,G.jsxs)(`p`,{className:`text-sm text-slate-500`,children:[(0,G.jsx)(`span`,{className:`font-semibold text-slate-700`,children:`Historial:`}),` sin cambios desde el ${m(f)}`]}),o]})});return(0,G.jsxs)(`div`,{className:`mt-5 border-t border-slate-100 pt-4`,'],
  ['Monitoreados: cambio con flecha y porcentaje',
    'value:r===null?`Sin lectura previa`:`${r>0?`+`:``}${jm(r,e.currency)}`',
    'value:r===null?`Sin lectura previa`:r===0?`Sin cambio`:`${r<0?`↓`:`↑`} ${jm(Math.abs(r),e.currency)}${e.previousPrice?` (${Math.round(Math.abs(r)/e.previousPrice*100)} %)`:``}`'],
  ['Monitoreados: historial vacío',
    '` se necesitan dos lecturas en el periodo elegido.`',
    '` se arma con cada revisión.`'],
  ['Monitoreados: marca del historial vacío',
    'if(a.length<2)return(0,G.jsx)(`div`,{className:`mt-4 rounded-xl border border-dashed',
    'if(a.length<2)return(0,G.jsx)(`div`,{className:`pz-hist-vacio mt-4 rounded-xl border border-dashed'],
  ['Alertas dentro de Monitoreados: aviso en la tarjeta del producto',
    '(0,G.jsx)(`span`,{className:`text-xs text-slate-400`,children:e.store})',
    '(0,G.jsxs)(`span`,{className:`pz-mon-tienda`,children:[e.storeLogo&&(0,G.jsx)(`img`,{src:e.storeLogo,alt:``,className:`pz-mon-tienda-logo`}),e.storeName||e.store]}),__pzAlertas.etiqueta(e.id)&&(0,G.jsx)(`span`,{className:`pz-alerta-tag`,children:__pzAlertas.etiqueta(e.id)})'],
  // La etiqueta «Disponible» solo aporta cuando el producto NO está disponible.
  ['Monitoreados: estado solo cuando no está disponible',
    '(0,G.jsx)(rh,{status:e.status===`ok`?`available`:e.status===`pending`?`manual`:`limited`})',
    'e.status!==`ok`&&(0,G.jsx)(rh,{status:e.status===`pending`?`manual`:`limited`})'],
  ['Monitoreados: subtítulo que explica la sección',
    'text:`Historial, objetivos y estado de actualización en un solo lugar.`',
    'text:`Revisamos tus productos 4 veces al día y te avisamos cuando bajan.`'],
  // ¿Está más barato en otra tienda? Sale de la misma búsqueda que actualiza el precio.
  ['Monitoreados: más barato en otra tienda',
    'children:e.targetPrice!=null?`Cambiar`:`+ Avísame si baja a…`})]}),',
    'children:e.targetPrice!=null?`Cambiar`:`+ Avísame si baja a…`})]}),e.cheaper&&e.currentPrice!=null&&e.cheaper.price<e.currentPrice&&(0,G.jsxs)(`a`,{className:`pz-mon-mejor`,href:e.cheaper.url,target:`_blank`,rel:`noopener noreferrer`,children:[e.cheaper.storeLogo&&(0,G.jsx)(`img`,{src:e.cheaper.storeLogo,alt:``,className:`pz-mon-tienda-logo`}),(0,G.jsxs)(`span`,{children:[`En ${e.cheaper.storeName||e.cheaper.store} está `,(0,G.jsx)(`strong`,{children:`${jm(e.currentPrice-e.cheaper.price,e.currency)} más barato`}),` (${jm(e.cheaper.price,e.currency)})`]}),(0,G.jsx)(`span`,{"aria-hidden":`true`,className:`pz-mon-mejor-ir`,children:`Ver`})]}),'],
  // Al guardar un producto, se pregunta (opcional) a qué precio avisar.
  ['Monitorear: preguntar el precio objetivo al guardar',
    'if(!e.ok)throw Error(n.error);return dt.success(`Producto agregado al monitoreo.`),re(!1),V({url:``,title:``,price:``,target:``,category:`Otros`}),await U(),',
    'if(!e.ok)throw Error(n.error);return dt.success(`Producto agregado al monitoreo.`),re(!1),V({url:``,title:``,price:``,target:``,category:`Otros`}),await U(),!n.duplicate&&n.product&&n.product.targetPrice==null&&window.__pzObjetivo&&window.__pzObjetivo.abrir(n.product,{nuevo:!0}),'],
  // Confirmación propia (no la ventana gris del navegador) al dejar de monitorear.
  ['Monitoreados: confirmar con ventana propia al quitar',
    'async function Pe(e){window.confirm(`¿Dejar de monitorear este producto? Su historial también se eliminará.`)&&(',
    'async function Pe(e){await window.__pzConfirmarQuitar((S||[]).find(t=>t.id===e))&&('],
  // Cifras sin repetir: «Cambio» solo si hubo cambio y «Mínimo» solo si es menor que el actual.
  // El hueco se mantiene en escritorio (columnas fijas) y se oculta en móvil.
  ['Monitoreados: cambio solo si cambió',
    '(0,G.jsx)(Qm,{label:`Cambio`,value:r===null?`Sin lectura previa`:r===0?`Sin cambio`:',
    'r===null||r===0?(0,G.jsx)(`div`,{className:`pz-mon-hueco`}):(0,G.jsx)(Qm,{label:`Cambio`,value:r===null?`Sin lectura previa`:r===0?`Sin cambio`:'],
  ['Monitoreados: mínimo solo si es menor',
    '(0,G.jsx)(Qm,{label:`Mínimo histórico`,value:jm(e.historicalMin,e.currency)})',
    'e.historicalMin!=null&&e.currentPrice!=null&&e.historicalMin<e.currentPrice?(0,G.jsx)(Qm,{label:`Mínimo histórico`,value:jm(e.historicalMin,e.currency)}):(0,G.jsx)(`div`,{className:`pz-mon-hueco`})'],
  ['Cupones: estado vigente',
    'confirmed:{label:`Verificado ahora`', 'confirmed:{label:`Vigente`'],
  ['Cupones: subtítulo',
    'text:`Comprueba si el beneficio continúa publicado en su fuente oficial.`',
    'text:`Códigos publicados por las tiendas y los bancos en sus términos oficiales. Revisa las condiciones antes de pagar.`'],
  // El número de cupones cambia según la fecha (los vencidos se ocultan): sin número en el menú,
  // así coincide siempre con el HTML inicial.
  ['Cupones: sin número en el menú',
    '{id:`cupones`,label:`Cupones`,icon:Le,count:up.length}', '{id:`cupones`,label:`Cupones`,icon:Le}'],
  ['Cupones: fecha de vencimiento en la tarjeta',
    'children:[`Verificado: `,new Intl.DateTimeFormat(`es-PE`,{dateStyle:`medium`,timeZone:`America/Lima`}).format(new Date(`${e.verifiedAt}T12:00:00-05:00`))]',
    'children:[e.validUntil?`Vence: `:`Verificado: `,new Intl.DateTimeFormat(`es-PE`,{dateStyle:`medium`,timeZone:`America/Lima`}).format(new Date(`${e.validUntil||e.verifiedAt}T12:00:00-05:00`))]'],
  ['Cupones: aviso',
    'children:`“Verificado” significa que la fuente oficial todavía muestra el beneficio; no garantiza que tu cuenta o producto sea elegible.`',
    'children:`«Vigente» significa que la tienda o el banco lo publica para estas fechas; puede agotarse antes y no garantiza que tu cuenta o producto califique.`'],
  ['Cupones: botón actualizar',
    '(0,G.jsx)(xe,{className:`size-4`}),` Verificar ahora`]', '(0,G.jsx)(xe,{className:`size-4`}),` Actualizar`]'],
  // Filtros de Cupones: las tiendas salen de la lista vigente (con cuántos cupones tiene cada
  // una) y los tipos son solo los que existen, con su cantidad.
  ['Cupones: tiendas del filtro según la lista',
    '(0,G.jsx)(Gf,{value:`Mercado Libre Perú`,children:`Mercado Libre Perú`}),(0,G.jsx)(Gf,{value:`Falabella Perú`,children:`Falabella Perú`})',
    '...[...new Set(up.map(e=>e.store))].sort((a,b)=>a.localeCompare(b,`es`)).map(s=>(0,G.jsx)(Gf,{value:s,children:`${s} (${up.filter(e=>e.store===s).length})`},s))'],
  ['Cupones: tipos del filtro con cantidad',
    '(0,G.jsx)(Gf,{value:`coupon`,children:`Cupón`}),(0,G.jsx)(Gf,{value:`card`,children:`Con tarjeta`}),(0,G.jsx)(Gf,{value:`personal`,children:`Personal`})',
    '...[[`coupon`,`Para todos (cualquier medio de pago)`],[`card`,`Con tarjeta o banco`],[`personal`,`Personal`]].filter(([k])=>up.some(e=>e.kind===k)).map(([k,l])=>(0,G.jsx)(Gf,{value:k,children:`${l} (${up.filter(e=>e.kind===k).length})`},k))'],
  ['Cupones: etiqueta «Para todos»',
    'm={coupon:{label:`Cupón`,', 'm={coupon:{label:`Para todos`,'],
];

let applied = 0;
for (const [name, from, to, times = 1] of PATCHES) {
  const count = src.split(from).length - 1;
  if (count !== times) {
    console.error(`✗ Parche "${name}": se esperaban ${times} coincidencias y hay ${count}. No se modificó nada.`);
    process.exit(1);
  }
  src = src.split(from).join(to);
  applied++;
}
// Alertas dentro de Monitoreados: la sección «Alertas» desaparece. Los avisos nuevos se ven
// como etiqueta en cada producto y como número en el menú; al abrir Monitoreados se marcan
// como vistos (un elemento oculto llama a __pzAlertas.marcar; Radix solo dibuja el contenido de
// la pestaña activa).
{
  const start = src.indexOf('(0,G.jsxs)(cp,{value:`alertas`,children:[');
  const endMark = 'Los nuevos mínimos también aparecerán aquí.`})]}),';
  const end = src.indexOf(endMark, start);
  const anchor = '(0,G.jsxs)(`div`,{className:`mb-5 grid gap-3 sm:grid-cols-3`';
  if (start < 0 || end < start || src.split(anchor).length !== 2) {
    console.error('✗ Parche "Alertas dentro de Monitoreados": no se encontró la sección de alertas. No se modificó nada.');
    process.exit(1);
  }
  src = src.slice(0, start) + src.slice(end + endMark.length);
  // nuevas(w) arma las etiquetas de cada producto antes de dibujar la lista.
  src = src.replace(anchor, '(__pzAlertas.nuevas(w),(0,G.jsx)(`span`,{hidden:!0,ref:__pzAlertas.marcar})),' + anchor);
  applied++;
}
// Política de privacidad: el texto vive en scripts/politica-privacidad.js y reemplaza el bloque
// original, desde «Última actualización» hasta el final de la última sección.
{
  const pol = require('./politica-privacidad');
  const start = src.indexOf('(0,G.jsx)(Rf,{children:`Última actualización');
  const endMark = 'se muestra al inicio.`})]})]})';
  const end = src.indexOf(endMark, start);
  if (start < 0 || end < 0) {
    console.error('✗ Parche "política de privacidad": no se encontró el bloque original. No se modificó nada.');
    process.exit(1);
  }
  const lit = (t) => '`' + String(t).replace(/[`\\]/g, '\\$&').replace(/\$\{/g, '\\${') + '`';
  // Un texto con el correo de contacto se arma con un enlace mailto.
  const inline = (t) => {
    const i = t.indexOf(pol.contacto);
    if (i < 0) return lit(t);
    const link = '(0,G.jsx)(`a`,{href:' + lit('mailto:' + pol.contacto) + ',className:`font-semibold underline underline-offset-2`,children:' + lit(pol.contacto) + '})';
    return '[' + [t.slice(0, i), null, t.slice(i + pol.contacto.length)].map((x) => (x === null ? link : lit(x))).join(',') + ']';
  };
  const block = (b) => typeof b === 'string'
    ? '(0,G.jsx' + (b.includes(pol.contacto) ? 's' : '') + ')(`p`,{className:`mt-1`,children:' + inline(b) + '})'
    : '(0,G.jsx)(`ul`,{className:`mt-1 list-disc space-y-1 pl-5`,children:[' + b.lista.map((li) => '(0,G.jsx)(`li`,{children:' + lit(li) + '},' + lit(li.slice(0, 24)) + ')').join(',') + ']})';
  const sections = pol.secciones.map((sec) =>
    '(0,G.jsxs)(`section`,{children:[(0,G.jsx)(`h2`,{className:`font-extrabold text-slate-950`,children:' + lit(sec.titulo) + '}),' + sec.bloques.map(block).join(',') + ']})');
  const replacement = '(0,G.jsx)(Rf,{children:' + lit('Última actualización: ' + pol.actualizada + '.') + '})]}),' +
    '(0,G.jsxs)(`div`,{className:`space-y-5 text-sm leading-6 text-slate-600`,children:[' + sections.join(',') + ']})';
  src = src.slice(0, start) + replacement + src.slice(end + endMark.length);
  applied++;
}
// Cupones: la lista sale de public/cupones.js (generado desde config/cupones.json), ya sin los
// vencidos, en lugar de la lista fija del bundle.
{
  const start = src.indexOf('up=[{id:`meli-coupon-25`');
  const end = src.indexOf('}],dp=[', start);
  if (start < 0 || end < 0) {
    console.error('✗ Parche "cupones": no se encontró la lista original. No se modificó nada.');
    process.exit(1);
  }
  src = src.slice(0, start) + 'up=(window.__pzCupones||[])' + src.slice(end + 2);
  applied++;
}
// Enlaces a tiendas: siempre en otra pestaña (algunos navegadores integrados ignoran target=_blank).
src += `\n;try{document.addEventListener('click',function(ev){var a=ev.target&&ev.target.closest&&ev.target.closest('a[href^="http"]');if(!a||a.origin===location.origin||ev.button!==0||ev.defaultPrevented)return;ev.preventDefault();window.open(a.href,'_blank','noopener')},false)}catch(e){}\n`;
// Animaciones iguales para todos, aunque el sistema tenga «reducir movimiento»: se quita la regla
// de los avisos (sonner) que las apaga. Las consultas desde JS las resuelve public/errores.js.
{
  const SONNER_RM = '@media (prefers-reduced-motion){.sonner-loading-bar,[data-sonner-toast],[data-sonner-toast]>*{transition:none!important;animation:none!important}}';
  const n = src.split(SONNER_RM).length - 1;
  if (n !== 1) { console.error(`✗ Parche "avisos con animación": se esperaba 1 coincidencia y hay ${n}. No se modificó nada.`); process.exit(1); }
  src = src.replace(SONNER_RM, '');
  applied++;
}
fs.writeFileSync(TARGET, src);
// La política también como página pública (/privacidad), con el mismo texto.
require('./privacidad-html');
console.log(`✓ ${applied} ajustes aplicados a ${path.relative(process.cwd(), TARGET)} (original en ${path.basename(ORIGINAL)})`);
