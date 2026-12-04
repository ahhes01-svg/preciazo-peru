// Léxico general. Son datos del idioma y del comercio (marcas, unidades, términos de accesorio,
// modificadores de modelo), no reglas por producto: el motor no necesita que un producto
// aparezca aquí para encontrarlo. El vocabulario además crece con los títulos reales (vocab.js).

const list = (s) => s.trim().split(/\s+/);

// Marcas frecuentes en el comercio peruano. Sirven para detectar la marca en la consulta y en
// los títulos; una marca ausente de esta lista se trata como palabra normal y sigue funcionando.
const BRANDS = new Set(list(`
  apple samsung xiaomi redmi poco motorola moto honor huawei oppo realme vivo oneplus google pixel
  nokia zte tecno infinix alcatel lenovo hp dell asus acer msi lg sony hisense tcl philips panasonic
  sharp jbl bose sennheiser marshall anker baseus ugreen belkin nintendo microsoft xbox playstation
  nvidia amd intel gigabyte asrock corsair logitech razer hyperx steelseries kingston sandisk
  seagate crucial adata canon nikon fujifilm gopro dji garmin amazfit fitbit oster imaco electrolux
  mabe whirlpool bosch indurama daewoo miray record thomas oster ninja philco haier midea teka
  karcher stanley makita dewalt truper nike adidas puma reebok skechers converse vans fila
  epson brother xerox tplink mercusys tenda dlink ubiquiti zte huawei kindle amazon roku
  chromecast hyundai kia lego hasbro mattel bic faber castell olympus yamaha casio
`));

// Líneas de producto que implican una marca aunque el usuario no la escriba ("airpods pro 2" es
// Apple). Se usa para no presentar como exacto un producto que la tienda declara de otra marca.
const FAMILY_BRANDS = {
  iphone: 'apple', ipad: 'apple', macbook: 'apple', imac: 'apple', airpods: 'apple', airpod: 'apple', airtag: 'apple',
  galaxy: 'samsung', redmi: 'xiaomi', poco: 'xiaomi', playstation: 'sony', ps: 'sony', dualsense: 'sony',
  pixel: 'google', xbox: 'microsoft', ideapad: 'lenovo', thinkpad: 'lenovo', legion: 'lenovo',
  zenbook: 'asus', vivobook: 'asus', rog: 'asus', pavilion: 'hp', victus: 'hp', omen: 'hp', inspiron: 'dell',
};

// Nombres que una misma marca usa en la ficha de las tiendas ("Playstation" para Sony).
const BRAND_ALIASES = {
  sony: ['sony', 'playstation'], xiaomi: ['xiaomi', 'redmi', 'poco', 'mi'], microsoft: ['microsoft', 'xbox'],
  google: ['google', 'pixel'], apple: ['apple'], samsung: ['samsung'], motorola: ['motorola', 'moto'],
  hp: ['hp', 'hewlett', 'hewlettpackard', 'hpinc'], lg: ['lg', 'lgelectronics'], nintendo: ['nintendo'],
};

// Valores de "marca" que significan que no es un producto de marca (réplicas, genéricos, varios).
const GENERIC_BRANDS = new Set(list(`
  generico generica genericos generic gen oem varios varias variado importado importada importados
  alternativo alternativa replica replicas clon compatible otros otras sinmarca nd na
`));
// Señales en el título de que es una réplica o imitación ("AirPods Pro 2 AAA", "1:1").
const REPLICA_WORDS = /\b(aaa|aaa plus|replica|replicas|clon|clones|generico|generica|tipo original|alternativo|alternativa)\b/;

// Modificadores que cambian el modelo: "17 Pro" y "17 Pro Max" son productos distintos.
const VARIANT_WORDS = new Set(list(`
  pro max plus mini ultra lite fe se air neo edge fold flip note prime turbo slim digital oled
  ti super xt xl xr xs classic sport go nano studio
`));

// Variantes que también se escriben ANTES del número de modelo ("AirPods Pro 2", "Watch Ultra 2",
// "iPad Air 11"). Se limita a las que cambian el producto; "note" o "fold" son parte del nombre.
const PRE_MODIFIERS = new Set(list('pro max plus mini ultra air lite'));

// Palabras que son variante solo si van pegadas a un número de modelo ("rtx 4070 ti", "s24 fe").
const SHORT_VARIANTS = new Set(['s', 'e', 'x', 'c', 't', 'g', 'k']);

// Unidades: el número y la unidad se tratan como un solo token ("256 gb" -> "256gb").
const UNITS = new Set(list(`
  gb tb mb mah w kw hz mhz ghz mp kg g gr l lt ml mm cm pulg v btu rpm db k fps p
`));
const CAPACITY_UNITS = new Set(['gb', 'tb']);

// Términos de accesorio, agrupados por tipo para comprobar que el usuario buscó ese tipo.
const ACCESSORY_GROUPS = {
  funda: list('funda fundas case cases carcasa carcasas cover covers bumper estuche estuches forro'),
  protector: list('mica micas protector protectores lamina laminas film films vidrio templado hidrogel'),
  cargador: list('cargador cargadores adaptador adaptadores cubo'),
  cable: list('cable cables cordon'),
  soporte: list('soporte soportes base bases holder tripode tripodes stand dock docks hub hubs'),
  correa: list('correa correas strap straps malla pulso extensible'),
  repuesto: list('repuesto repuestos accesorio accesorios bateria baterias pantalla display tapa flex bandeja'),
  lapiz: list('lapiz stylus pencil'),
  teclado: list('teclado teclados keyboard'),
  audio: list('audifono audifonos auricular auriculares earbuds'),
  mando: list('mando mandos control controles joystick'),
  mochila: list('mochila mochilas maletin maletines maleta maletas funda-laptop sleeve'),
  enfriamiento: list('cooler coolers ventilador disipador'),
};
const ACCESSORY_TERMS = new Map();
for (const [group, words] of Object.entries(ACCESSORY_GROUPS)) for (const w of words) ACCESSORY_TERMS.set(w, group);

// Términos que, en cualquier posición del título, delatan un accesorio ("Xiaomi Redmi Note 14 5G
// Hidrogel HD Mica"), salvo que vayan como regalo ("con funda", "+ case", "funda de regalo").
const STRONG_ACCESSORY_TERMS = new Set(list(`
  funda fundas case cases carcasa carcasas cover covers bumper mica micas hidrogel templado
  lamina laminas skin skins tempered
`));
// Palabras que introducen un regalo o algo incluido: lo que sigue no cambia el producto.
const BUNDLE_WORDS = new Set(list('con incluye incluido incluida regalo mas y +'));

// Grupos que son productos por sí mismos cuando no hay "para <otro producto>" en el título.
const STANDALONE_GROUPS = new Set(['audio', 'teclado', 'mando', 'mochila']);

// Juguetes que imitan un equipo ("Laptop Prende y Aprende", "Primer Laptop Fisher-Price").
const TOY_BRANDS = new Set(list('vtech fisherprice fisher chicco winfun playskool mattel hasbro bright brightstarts littletikes baby play'));
const TOY_WORDS = /\b(juguete|juguetes|didactic[oa]s?|aprende|aprendizaje|infantil|ninos?|ninas?|bebes?|kids|preescolar|estimulacion)\b/;

// Equipos: si se buscan, lo que la tienda cataloga como juego, mando o accesorio no es el equipo.
const DEVICE_WORDS = new Set(list(`
  celular celulares smartphone telefono laptop laptops notebook computadora pc tablet tablets consola
  consolas tv televisor televisores smartwatch reloj monitor switch watch iphone ipad macbook galaxy
  playstation ps xbox pixel redmi airpods
`));
// Hojas de categoría que la tienda usa para complementos de un equipo (juegos, mandos, fundas…).
const ADDON_CATEGORY = /\b(juegos?|mandos?|controles?|joysticks?|accesorios?|cases|fundas?|micas?|protectores?|cargadores?|cables?|repuestos?|baterias?|correas?)\b/;

// Palabras que introducen el producto con el que algo es compatible.
const COMPAT_CONNECTORS = new Set(['para', 'compatible', 'compatibles', 'for', 'p']);

// Palabras sin valor de identidad.
const STOPWORDS = new Set(list(`
  el la los las un una unos unas de del al y o u e en con sin por mi me quiero busco buscar
  comprar compra precio precios barato barata baratos oferta ofertas nuevo nueva nuevos original
  originales the a an of and with new oficial tienda peru lima envio gratis
  para compatible compatibles for
`));
// Artículos o preposiciones que a veces quedan pegados a la siguiente palabra ("eliphone").
const GLUED_PREFIXES = ['unos', 'unas', 'los', 'las', 'una', 'del', 'el', 'la', 'un', 'al', 'mi', 'de'];

// Palabras de categoría: ayudan a entender, pero su ausencia en un título no lo descarta.
const CATEGORY_WORDS = new Set(list(`
  celular celulares smartphone smartphones telefono telefonos movil laptop laptops notebook
  notebooks computadora computadoras pc tablet tablets televisor televisores tv smart reloj
  smartwatch consola consolas audifonos parlante parlantes monitor monitores impresora camara
  tarjeta grafica video equipo
`));

const COLORS = new Set(list(`
  negro negra blanco blanca azul rojo roja gris dorado dorada verde rosa rosado rosada plateado
  plateada plata morado morada lila amarillo amarilla naranja celeste beige crema marron cafe
  black white blue red gray grey gold green pink silver purple yellow orange titanio titanium
  grafito midnight starlight medianoche estelar cosmico cosmic deep intenso oscuro claro
`));

// Palabras comunes del español de catálogo: protegen contra "correcciones" equivocadas.
const COMMON_WORDS = list(`
  lavadora refrigeradora cocina horno microondas licuadora freidora aire hervidor plancha
  aspiradora ventilador colchon zapatilla zapatillas zapato zapatos polo polos camisa pantalon
  jean casaca vestido falda reloj audifonos parlante bicicleta scooter juguete muñeca peluche
  perfume crema shampoo libro cuaderno mochila silla escritorio mesa cama sofa televisor monitor
  teclado mouse impresora router camara drone consola juego juegos control memoria disco ssd
  usb tarjeta grafica procesador placa fuente gabinete inteligente inalambrico bluetooth wifi
  gamer gaming portatil electrico manual automatico digital pulgadas generacion chip esim dual
  sim ram almacenamiento bateria pantalla
`);

module.exports = {
  BRANDS, FAMILY_BRANDS, BRAND_ALIASES, GENERIC_BRANDS, REPLICA_WORDS, VARIANT_WORDS, PRE_MODIFIERS, SHORT_VARIANTS, UNITS, CAPACITY_UNITS, ACCESSORY_GROUPS, ACCESSORY_TERMS,
  STANDALONE_GROUPS, TOY_BRANDS, TOY_WORDS, DEVICE_WORDS, ADDON_CATEGORY, STRONG_ACCESSORY_TERMS, BUNDLE_WORDS, COMPAT_CONNECTORS, STOPWORDS, GLUED_PREFIXES, CATEGORY_WORDS, COLORS, COMMON_WORDS,
};
