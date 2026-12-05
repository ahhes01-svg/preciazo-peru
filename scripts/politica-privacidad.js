// Texto de la Política de privacidad que muestra el sitio (ventana «Política de privacidad»).
// scripts/patch-frontend.js lo inserta en el código de la página. Para cambiarlo, edita este
// archivo y ejecuta: node scripts/patch-frontend.js
//
// Cada sección tiene un título y bloques: un texto es un párrafo; { lista: [...] } es una lista.
// El correo de contacto se convierte en un enlace automáticamente.

const CONTACTO = 'zahir.dev@hotmail.com';

module.exports = {
  contacto: CONTACTO,
  actualizada: '5 de diciembre de 2026',
  secciones: [
    {
      titulo: '1. Quién es responsable',
      bloques: [
        `Preciazo es un comparador público de precios de tiendas en línea del Perú. Su administrador es el responsable del tratamiento de los datos que se describen aquí y puedes escribirle a ${CONTACTO}.`,
        'Para buscar y comparar no necesitas crear una cuenta ni dar tu nombre, DNI, correo o teléfono.',
      ],
    },
    {
      titulo: '2. Qué información se procesa',
      bloques: [
        {
          lista: [
            'Búsquedas: el texto que escribes se envía a nuestro servidor, que consulta los catálogos públicos de las tiendas. Los resultados se guardan en la memoria del servidor hasta 10 minutos para responder más rápido a la misma búsqueda.',
            'Precios y fichas de productos: el servidor guarda los precios que encuentra para cada producto, para mostrar cómo cambian, y las fichas técnicas hasta 24 horas. Esta información describe productos, no personas.',
            'Imágenes de productos: las fotos se descargan a través de nuestro servidor y se guardan en su caché. Así, tu navegador no se conecta con las tiendas solo para mostrarlas.',
            'En tu navegador: tus últimas búsquedas, si usas el tema claro u oscuro y el estado de la precarga de búsquedas populares se guardan en el almacenamiento local de este navegador. No salen de tu dispositivo ni se sincronizan con otros.',
            'Productos monitoreados: si agregas uno, se guardan su nombre, enlace, tienda, imagen, precio actual y objetivo, historial de precios, estado y alertas, junto con un identificador anónimo de tu navegador (ver el punto 6).',
            'Datos técnicos: el proveedor de alojamiento registra datos de cada solicitud, como la dirección IP, el navegador, la fecha y la dirección visitada (que puede incluir el texto de una búsqueda), para operar y proteger el servicio.',
          ],
        },
        'No pedimos números de tarjeta, claves bancarias ni contraseñas de tiendas. Evita escribir datos personales en las búsquedas o en los productos que monitorees.',
      ],
    },
    {
      titulo: '3. Tu lista de productos monitoreados',
      bloques: [
        'Cada navegador tiene su propia lista. Se asocia a un identificador anónimo al azar, no a tu nombre ni a tu correo, y otros visitantes no pueden verla ni modificarla.',
        'La lista se guarda en nuestra base de datos para que no se pierda. Como no hay cuentas, solo puedes verla desde el mismo navegador: si borras las cookies del sitio o cambias de dispositivo, empezarás una lista nueva. Al eliminar un producto también se borran su historial y sus alertas.',
        'Al pulsar «Actualizar», el servidor vuelve a buscar el producto en las tiendas para obtener su precio actual.',
      ],
    },
    {
      titulo: '4. Para qué se usan los datos',
      bloques: [
        'Solo para responder tus búsquedas, mostrar y comparar precios, mantener los productos monitoreados con su historial y alertas, acelerar las consultas frecuentes y proteger el servicio. No vendemos datos, no hacemos publicidad ni creamos perfiles de los visitantes.',
      ],
    },
    {
      titulo: '5. Con quién se comparten y dónde se procesan',
      bloques: [
        {
          lista: [
            'Tiendas y operadores: para buscar, nuestro servidor les envía el texto de la búsqueda, sin tu dirección IP. Cuando pulsas «Ir», abres la página de la tienda, que recibe tu visita directamente y aplica su propia política de privacidad.',
            'Mercado Libre: cuando esta fuente está activa, el servidor consulta su API oficial con credenciales del propio sitio. No se vincula ninguna cuenta de los visitantes.',
            'Vercel Inc. (Estados Unidos) aloja el sitio y su servidor, que funciona en São Paulo, Brasil. Neon Inc. (Estados Unidos) presta la base de datos donde se guardan las listas de monitoreo. Por eso los datos descritos se procesan fuera del Perú, con las medidas de seguridad de esos proveedores.',
          ],
        },
        'La letra del sitio se sirve desde el propio sitio. No usamos servicios externos de analítica, publicidad ni redes sociales.',
      ],
    },
    {
      titulo: '6. Cookies y almacenamiento local',
      bloques: [
        'El sitio usa una sola cookie propia, «pz_uid», que guarda el identificador anónimo de tu lista de monitoreo durante un año. Es necesaria para esa función, no te identifica y no se comparte. No usamos cookies publicitarias ni de analítica.',
        'Además usa el almacenamiento local de tu navegador descrito en el punto 2. Puedes borrar la cookie y el almacenamiento cuando quieras, eliminando los datos de este sitio en la configuración de tu navegador.',
      ],
    },
    {
      titulo: '7. Cuánto tiempo se conservan',
      bloques: [
        {
          lista: [
            'Resultados de búsqueda en el servidor: hasta 10 minutos.',
            'Fichas técnicas: hasta 24 horas.',
            'Precios observados e imágenes en caché: mientras el servidor no se reinicie.',
            'Productos monitoreados: hasta que los elimines. Si una lista no se usa durante 12 meses, podemos borrarla.',
            'Datos en tu navegador: hasta que los borres.',
            'Registros técnicos del proveedor de alojamiento: según sus propios plazos.',
          ],
        },
      ],
    },
    {
      titulo: '8. Seguridad',
      bloques: [
        'Aplicamos medidas técnicas razonables, como la conexión cifrada (HTTPS) y credenciales que se guardan solo en el servidor, nunca en tu navegador. Ningún sistema conectado a Internet es completamente seguro, así que no uses el monitoreo para guardar información personal.',
      ],
    },
    {
      titulo: '9. Tus derechos',
      bloques: [
        `Conforme a la Ley N.º 29733 y su reglamento, puedes pedir información sobre tus datos y su acceso, rectificación, cancelación, oposición y portabilidad. Escribe a ${CONTACTO} contando qué necesitas. Como el sitio no tiene cuentas, indícanos qué datos buscar (por ejemplo, el producto monitoreado o la fecha de tu visita). Si no quedas conforme con la respuesta, puedes acudir a la Autoridad Nacional de Protección de Datos Personales del Ministerio de Justicia y Derechos Humanos.`,
      ],
    },
    {
      titulo: '10. Menores de edad',
      bloques: [
        'El sitio no está dirigido a menores de 14 años y no les pide datos personales.',
      ],
    },
    {
      titulo: '11. Cambios en esta política',
      bloques: [
        'Actualizaremos esta política cuando cambien las funciones del sitio, sus proveedores o las normas aplicables. La fecha de la última actualización aparece al inicio.',
      ],
    },
  ],
};
