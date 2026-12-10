# Pendientes para más adelante

Cosas revisadas y decididas para después. Cada una dice por qué no se hizo aún y cómo hacerla.

## Comparar desde Descuentos: usar la búsqueda guardada (cuando haya más visitas)

**Qué pasa hoy.** Al tocar «Comparar» en Descuentos, el comparador busca el nombre común en todas
las tiendas y además pide aparte el producto elegido (`/api/search?incluir=tienda:id`, PR #58).
Esa búsqueda no usa la caché compartida (`engine/index.js`, `search()`: con `incluir` se salta
`cache.get` y no hace `cache.set`), así que cada clic consulta de nuevo a todas las tiendas.

**Riesgo.** Con poco tráfico no importa. Si crecen las visitas, muchas búsquedas iguales sin caché
pueden hacer que alguna tienda nos limite (429) o nos bloquee.

**Cómo resolverlo.** Si la búsqueda del nombre común ya está en la caché, devolverla tal cual y pedir
aparte solo el producto elegido (una consulta a una tienda), sumarlo a los resultados guardados y
volver a pasar por `finalize` (orden, duplicados, «Mejor precio»). Sin caché, hacer la búsqueda
normal, guardarla en la caché **sin** el producto elegido, y sumar el elegido solo a la respuesta.

**Cuándo.** Cuando el tráfico lo justifique o aparezcan errores 429 de alguna tienda en los
registros (`[client-error]`, avisos de fuentes en pausa).

## Otros pendientes conocidos

- **Stock durante el día.** El recorrido es de madrugada; al mediodía ~8 % de una muestra de
  Descuentos ya no se podía comprar. Propuesta: revisar 3 veces al día (11, 15 y 19 h) los productos
  que se ven en Descuentos, por lotes de ids en la API pública de cada tienda VTEX.
- **«Capacidad no indicada por la tienda».** Leer la capacidad de la ficha del producto (SKU de
  VTEX) en vez de solo el título, para no dejar fuera del mejor precio publicaciones correctas.
- **Marcas repetidas en filtros** («APPLE»/«Apple», «Samsumg», «generico»/«GENÉRICO»).
- **Nombres duplicados** en títulos de tienda («… Honor 600 Elite … Honor 600 Elite …»).
- **Nombre común con código de modelo** (RE505X) aunque el catálogo tenga pocos productos.
- **Error #418 intermitente** (hidratación de React) en algunas cargas.
- **Avisos de despliegue/recorrido**: una publicación no arrancó sola y el recorrido de GitHub
  Actions corre tarde; dejar un aviso si fallan.
