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
        'Para buscar y comparar no necesitas una cuenta ni dar tu nombre, DNI, correo o teléfono. La cuenta es opcional y solo sirve para guardar tu lista de productos monitoreados.',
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
            'Productos monitoreados: si agregas uno, se guardan su nombre, enlace, tienda, imagen, precio actual y objetivo, historial de precios, estado y alertas, junto con tu cuenta o, si no iniciaste sesión, un identificador anónimo de tu navegador (ver el punto 6).',
            'Cuenta (opcional): si eliges «Iniciar sesión» con Google, Google nos envía tu nombre, tu correo, tu foto de perfil y un identificador de tu cuenta de Google. Nunca recibimos tu contraseña.',
            'Datos técnicos: el proveedor de alojamiento registra datos de cada solicitud, como la dirección IP, el navegador, la fecha y la dirección visitada (que puede incluir el texto de una búsqueda), para operar y proteger el servicio.',
          ],
        },
        'No pedimos números de tarjeta, claves bancarias ni contraseñas de tiendas. Evita escribir datos personales en las búsquedas o en los productos que monitorees.',
      ],
    },
    {
      titulo: '3. Tu lista de productos monitoreados',
      bloques: [
        'Si iniciaste sesión, tu lista se guarda en tu cuenta y la ves en cualquier dispositivo donde entres. Si no, se asocia a un identificador anónimo de ese navegador y solo la ves ahí. Al iniciar sesión, la lista que tenías en el navegador pasa a tu cuenta.',
        'Otras personas no pueden ver ni modificar tu lista. Se guarda en nuestra base de datos para que no se pierda. Al eliminar un producto también se borran su historial y sus alertas.',
        'Al pulsar «Actualizar», el servidor vuelve a buscar el producto en las tiendas para obtener su precio actual.',
      ],
    },
    {
      titulo: '4. Para qué se usan los datos',
      bloques: [
        'Solo para responder tus búsquedas, mostrar y comparar precios, mantener los productos monitoreados con su historial y alertas, identificar tu cuenta y mantener tu sesión abierta, acelerar las consultas frecuentes y proteger el servicio. No vendemos datos, no hacemos publicidad ni creamos perfiles de los visitantes.',
      ],
    },
    {
      titulo: '5. Con quién se comparten y dónde se procesan',
      bloques: [
        {
          lista: [
            'Tiendas y operadores: para buscar, nuestro servidor les envía el texto de la búsqueda, sin tu dirección IP. Cuando pulsas «Ir», abres la página de la tienda, que recibe tu visita directamente y aplica su propia política de privacidad.',
            'Mercado Libre: cuando esta fuente está activa, el servidor consulta su API oficial con credenciales del propio sitio. No se vincula ninguna cuenta de los visitantes.',
            'Google LLC (Estados Unidos): si inicias sesión con Google, Google comprueba tu identidad y nos envía los datos del punto 2. Tu foto de perfil se carga desde los servidores de Google. Google aplica su propia política de privacidad.',
            'Vercel Inc. (Estados Unidos) aloja el sitio y su servidor, que funciona en São Paulo, Brasil. Neon Inc. (Estados Unidos) presta la base de datos donde se guardan las listas de monitoreo. Por eso los datos descritos se procesan fuera del Perú, con las medidas de seguridad de esos proveedores.',
          ],
        },
        'La letra del sitio se sirve desde el propio sitio. No usamos servicios externos de analítica, publicidad ni redes sociales.',
      ],
    },
    {
      titulo: '6. Cookies y almacenamiento local',
      bloques: [
        'El sitio usa cookies propias necesarias para funcionar: «pz_uid» guarda el identificador anónimo de tu lista de monitoreo durante un año; «pz_session» mantiene tu sesión abierta hasta 180 días, solo si iniciaste sesión; y «pz_oauth» dura 10 minutos mientras inicias sesión con Google, para proteger ese paso. No usamos cookies publicitarias ni de analítica.',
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
            'Productos monitoreados: hasta que los elimines. Si una lista sin cuenta no se usa durante 12 meses, podemos borrarla.',
            'Cuenta: hasta que la elimines desde el menú de tu cuenta («Eliminar mi cuenta»), lo que borra también tu lista. Cada sesión vence a los 180 días o al cerrar sesión.',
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
        `Conforme a la Ley N.º 29733 y su reglamento, puedes pedir información sobre tus datos y su acceso, rectificación, cancelación, oposición y portabilidad. Si tienes cuenta, puedes eliminarla tú mismo desde su menú. Para lo demás, escribe a ${CONTACTO} contando qué necesitas; si no tienes cuenta, indícanos qué datos buscar (por ejemplo, el producto monitoreado o la fecha de tu visita). Si no quedas conforme con la respuesta, puedes acudir a la Autoridad Nacional de Protección de Datos Personales del Ministerio de Justicia y Derechos Humanos.`,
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
