// Service Worker - Checklist Züblin GCC-003
// Cachea las páginas y librerías para que la app abra aunque no haya señal.

const CACHE_NAME = 'qcdigital-v71'; // sube este número cuando publiques cambios importantes

// OJO: si un archivo de esta lista no existe con ese nombre exacto (o no
// hay señal para descargarlo en el momento de instalar), ESE archivo
// puntual se queda sin cachear -- pero ya NO tumba la instalación
// completa del Service Worker (ver el fix de 'install' más abajo). Aun
// así, al renombrar o borrar un archivo real hay que actualizarlo acá
// también, para no dejar rutas rotas en la lista.
const ARCHIVOS_PROPIOS = [
  './',
  './home.html',
  './index.html',
  './checklist-camioneta.html',
  './reporte-diario.html',
  './reporte-dt-index.html',
  './informe-procesos-constructivos.html',
  './listado-firmas-digitales.html',
  './reporte-programa-semanal.html',
  './caminata-avance-index.html',
  './ic-mi-plano-index.html',
  './plano-dt.html',
  './plano-produccion.png',
  './plano-hundimiento.png',
  './plano-inyeccion.png',
  './plano-extraccion.png',
  './plano-acarreo.png',
  './cambio-turno-general.html',
  './reporte-pnc-rnc-index.html',
  './reporte-liberacion-frente.html',
  './reporte-cambio-turno.html',
  './informe-procesos-constructivos-v2.html',
  './ciz-dt-conectado.html',
  './app-inicio.html',
  './inicio-v2.html',
  './acceso.html',
  './v2/acceso.css',
  './v2/app.js',
  './v2/barlow-400.woff2',
  './v2/barlow-500.woff2',
  './v2/barlow-600.woff2',
  './v2/barlow-700.woff2',
  './v2/barlow-semi-condensed-700.woff2',
  './v2/base.js',
  './v2/controlpf.css',
  './v2/controlpf.js',
  './v2/estilo.css',
  './dt.html',
  './v2/dt.css',
  './v2/dt.js',
  './v2/dt-datos.js',
  './v2/dt-pdf.js',
  './v2/oficiales.js',
  './v2/plano.js',
  './v2/plano-lee.js',
  './logo-zublin.txt',
  './v2/f-inspector.webp',
  './v2/f-sala.webp',
  './v2/f-tunel.webp',
  './v2/guardia.js',
  './v2/p-acarreo.webp',
  './v2/p-extraccion.webp',
  './v2/p-hundimiento.webp',
  './v2/p-inyeccion.webp',
  './v2/p-produccion.webp',
  './v2/reporte.css',
  './v2/reporte.js',
  './bitacora-turno.html',
  './bitacora-datos.js',
  './login.html',
  './control-pf.html',
  './control-pf/nucleo.js?v=fe19b138',
  './control-pf/lote.js?v=fe19b138',
  './control-pf/planilla.js?v=fe19b138',
  './control-pf/pasar.js?v=fe19b138',
  './control-pf/app.js?v=fe19b138',
  './control-pf/leerplano.js?v=fe19b138',
  './control-pf/cargaplano.js?v=fe19b138',
  './control-pf/cambios.js?v=fe19b138',
  './control-pf/malla.js?v=fe19b138',
  './control-pf/tabla.js?v=fe19b138',
  './control-pf/puente.js?v=fe19b138',
  './marca.js?v=3',
  './drive-integration.js?v=3',
  './piwii-unificado.js',
  './piwii.html',
  './empresas.json',
  './xlsx.full.min.js',
  './jszip.min.js',
  './jspdf.umd.min.js',
  './jspdf.plugin.autotable.min.js',
  './qrious.min.js',
  './chart.umd.min.js',
  './supabase-integration.js?v=5',
  './manifest.json',
  './dark-mode.css',
  './dark-mode.js',
  './verificar.html'
];

/* ------------------------------------------------------------------
   Fix (18-09-2026): "Response served by service worker has
   redirections" en iPhone/Safari.

   Que pasaba: cuando fetch(algo) sigue una redireccion en el camino
   (ej. http -> https forzado por Github Pages, o el dominio viejo
   github.io -> el dominio actual reportes.qcdigital.cl vía CNAME), el
   Response que devuelve queda marcado internamente como
   "redirected = true". Este Service Worker guardaba esa respuesta tal
   cual en la cache. Safari/iOS se niega a usar, para ABRIR una pagina
   (una navegacion), cualquier respuesta marcada como redirigida —
   sin avisar nada util, solo el error tecnico en pantalla ("Response
   served by service worker has redirections"), y la pagina no abre.

   Por que pasaba con unos reportes si y otros no: no es al azar --
   depende de si, la ULTIMA vez que ese reporte en particular se pidio
   con señal, esa peticion paso o no por una redireccion. Los reportes
   que "funcionaban offline" simplemente tuvieron la suerte de haberse
   guardado en cache sin haber pasado por ninguna redireccion.

   La solucion: antes de guardar (o de responder con) cualquier
   respuesta que vino de una redireccion, se reconstruye una respuesta
   NUEVA con el mismo contenido, status y headers, pero sin el
   historial de redireccion. Una respuesta armada asi nunca queda
   marcada como "redirected", asi que Safari ya no tiene motivo para
   rechazarla.
   ------------------------------------------------------------------ */
async function limpiarRespuesta(respuesta) {
  if (!respuesta || !respuesta.redirected) return respuesta;
  try {
    const cuerpo = await respuesta.clone().blob();
    return new Response(cuerpo, {
      status: respuesta.status,
      statusText: respuesta.statusText,
      headers: respuesta.headers
    });
  } catch (e) {
    // Si por algun motivo no se pudo reconstruir, se devuelve la
    // original -- peor es nada (sigue el comportamiento de antes).
    return respuesta;
  }
}

// Instala: guarda en caché las páginas principales
//
// Fix (07-09-2026): cache.addAll() es TODO O NADA -- si UN SOLO archivo
// de la lista falla al descargar (muy probable con la señal de interior
// mina), la promesa entera se rechaza. Eso no significa solo "faltó
// cachear un archivo": el evento 'install' entero falla, así que ESTE
// Service Worker nuevo nunca llega a activarse -- el navegador se queda
// sirviendo la versión VIEJA indefinidamente (incluyendo el
// ciz-dt-conectado.html viejo, sin el fix de duplicación), y reintenta
// la instalación completa desde cero la próxima vez, con el mismo
// resultado si la señal sigue igual de mala. Es decir: justo quien peor
// señal tiene es quien menos chance tenía de recibir cualquier
// actualización por esta vía -- esto es lo que más probablemente le
// pasó a Bastián con el fix del 06-09.
//
// Ahora cada archivo se cachea por separado y un fallo individual queda
// contenido (se avisa por consola, nada más): el Service Worker SIEMPRE
// termina de instalarse y activarse, aunque algún archivo secundario
// (ej. un plano pesado) no se haya podido descargar en ese momento --
// ese archivo puntual se cachea solo un poco más tarde, la primera vez
// que se pida con señal (ver el 'fetch' de más abajo, que ya cachea
// cualquier cosa que se descargue con éxito).
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) =>
      Promise.allSettled(
        ARCHIVOS_PROPIOS.map((ruta) =>
          fetch(ruta, { cache: 'reload' })
            .then((respuesta) => {
              if (!respuesta.ok) throw new Error('HTTP ' + respuesta.status);
              return limpiarRespuesta(respuesta);
            })
            .then((limpia) => cache.put(ruta, limpia))
            .catch((err) => {
              console.warn('Service Worker: no se pudo cachear (se reintentará solo más adelante):', ruta, err);
            })
        )
      )
    )
  );
  self.skipWaiting();
});

// Activa: antes de borrar lo guardado por la version anterior, rescata las
// paginas que esta version no alcanzo a bajar (29-12-2026: con mala senal la
// descarga fallaba, se borraba lo viejo igual y la app quedaba sin nada).
self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const nueva = await caches.open(CACHE_NAME);
    for (const n of await caches.keys()) {
      if (n === CACHE_NAME) continue;
      try {
        const vieja = await caches.open(n);
        for (const pedido of await vieja.keys()) {
          if (/[?&]v=\d+$/.test(pedido.url) && /\/v2\//.test(pedido.url)) continue; // diseño de versiones pasadas
          if (await nueva.match(pedido)) continue;
          const r = await vieja.match(pedido);
          if (r && r.ok) await nueva.put(pedido, r);
        }
        await caches.delete(n);
      } catch (e) { /* si algo falla, lo viejo se queda: sirve igual */ }
    }
    await self.clients.claim();
  })());
});

// Busca una pagina guardada aunque la direccion venga con ?datos o sin .html
async function guardada(pedido) {
  const r = await caches.match(pedido);
  if (r && r.type !== 'opaqueredirect') return r;
  const u = new URL(pedido.url);
  if (u.origin !== self.location.origin) return null;
  const base = u.origin + u.pathname, L = [base];
  if (/\.html$/.test(base)) L.push(base.slice(0, -5));
  else if (!/\.[a-z0-9]+$/i.test(u.pathname)) L.push(base.replace(/\/$/, '/index') + '.html');
  for (const d of L) {
    const x = await caches.match(d, { ignoreSearch: true });
    if (x && x.type !== 'opaqueredirect') return x;
  }
  return null;
}

const SIN_SENAL = `<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>QC Digital, sin conexion</title>
<body style="margin:0;min-height:100vh;display:grid;place-items:center;background:#0d1526;color:#fff;font:17px/1.5 system-ui,sans-serif"><main style="max-width:420px;padding:24px">
<h1 style="font-size:26px;line-height:1.2;margin:0 0 10px">No hay conexi&oacute;n con QC Digital</h1><p style="color:#b4c1d8;margin:0 0 18px">Esta p&aacute;gina todav&iacute;a no est&aacute; guardada en este equipo. Lo intentamos de nuevo cada 10 segundos.</p>
<p><button onclick="location.reload()" style="min-height:48px;padding:0 22px;border:0;border-radius:24px;background:#f5851f;color:#0d1526;font:600 17px system-ui;cursor:pointer">Intentar ahora</button></p>
<p><a href="./inicio-v2.html" style="color:#fff">Ir al Inicio</a></p></main><script>setTimeout(function(){location.reload()},10000)</script></body></html>`;

// Fetch: intenta red primero (para tener datos frescos); si falla, usa caché.
// Si tampoco está en caché, responde con un error controlado (nunca null).
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;

  // La API de Supabase NO pasa por aqui. Si el service worker respondiera
  // estas peticiones, sin senal la app recibiria un 503 en texto plano
  // justo donde espera JSON, y mostraria un error incomprensible en vez
  // de "sin senal". Los datos los maneja la app con su propia cola.
  let url;
  try { url = new URL(event.request.url); } catch (e) { return; }
  if (url.hostname.endsWith('.supabase.co')) return;

  const pagina = event.request.mode === 'navigate';
  // los archivos propios siempre se comparan con el servidor: el dominio
  // permite guardarlos horas y los cambios de diseño no se veian (29-12-2026)
  const propio = url.origin === self.location.origin;
  const red = (pagina || !propio ? fetch(event.request) : fetch(event.request, { cache: 'no-cache' })).then(async (respuesta) => {
    const limpia = await limpiarRespuesta(respuesta);
    if (limpia.ok) {
      const copia = limpia.clone();
      event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copia)).catch(() => {}));
    }
    return limpia;
  });
  event.respondWith((async () => {
    try {
      // con senal muy lenta, usa lo guardado en vez de esperar
      if (propio) {
        const r = await Promise.race([red, new Promise((ok) => setTimeout(ok, pagina ? 8000 : 4000))]);
        // un archivo con version nueva (?v=) no se reemplaza por el antiguo solo por lentitud
        return r || (!pagina && url.search ? await caches.match(event.request) : await guardada(event.request)) || (await red);
      }
      return await red;
    } catch (e) {
      const r = await guardada(event.request);
      if (r) return r;
      return pagina
        ? new Response(SIN_SENAL, { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } })
        : new Response('Sin conexion', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
    }
  })());
  event.waitUntil(red.catch(() => {}));
});
