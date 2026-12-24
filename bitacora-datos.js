/* ======================================================================
   bitacora-datos.js — datos de la Bitacora de turno (23-12-2026)

   Lo comparten app-inicio.html (resumen del Inicio) y bitacora-turno.html
   (el libro completo), para que las dos cuenten igual y las dos suban lo
   que quedo pendiente sin señal.

   Usa lo que ya define cada pagina: SB, SB_URL, SB_KEY, almacen, pedirRed
   y leerJSON. Tiene que cargarse antes del script principal, pero no hace
   nada hasta que la pagina llama a sus funciones.

   Reglas del libro:
   - Turno DIA 08:00 a 20:00. Turno NOCHE 20:00 a 08:00, y pertenece a la
     fecha en que EMPIEZA (a las 03:00 del 24 sigue siendo la noche del 23).
   - PENDIENTE y OBSERVACION siguen abiertas y pasan solas de turno en
     turno. LISTO queda en el turno en que se cerro.
   - Nada se borra: se anula y queda tachado en su turno de origen.
   ====================================================================== */
const BIT = (function(){
  const K_CACHE = 'bitacora_cache_v1';
  const K_COLA  = 'bitacora_cola_v1';
  const TABLA   = 'bitacora_tareas';
  let sincronizando = null;

  const dos = n => String(n).padStart(2,'0');
  const isoDe = d => d.getFullYear() + '-' + dos(d.getMonth()+1) + '-' + dos(d.getDate());
  function sumarDias(iso, n){
    const p = iso.split('-').map(Number);
    return isoDe(new Date(p[0], p[1]-1, p[2]+n, 12));
  }
  const hoy = () => isoDe(new Date());
  const fmt = iso => { if(!iso) return '—'; const p = iso.split('-'); return p[2]+'/'+p[1]+'/'+p[0]; };
  const corta = iso => { if(!iso) return '—'; const p = iso.split('-'); return p[2]+'/'+p[1]; };
  const nomTurno = t => t === 'NOCHE' ? 'Noche' : 'Día';

  /* ---------- Turnos ---------- */
  function turnoActual(ahora){
    const d = ahora || new Date(), h = d.getHours();
    if(h >= 8 && h < 20) return { fecha: isoDe(d), turno:'DIA' };
    if(h >= 20) return { fecha: isoDe(d), turno:'NOCHE' };
    return { fecha: sumarDias(isoDe(d), -1), turno:'NOCHE' };
  }
  /* '2026-12-23A' (dia) < '2026-12-23B' (noche): se ordena como texto */
  const clave = (f, t) => f + (t === 'NOCHE' ? 'B' : 'A');
  function mover(s, n){
    const i = (s.turno === 'NOCHE' ? 1 : 0) + n;
    return { fecha: sumarDias(s.fecha, Math.floor(i/2)), turno: ((i % 2) + 2) % 2 ? 'NOCHE' : 'DIA' };
  }

  /* Lo que muestra el libro en un turno:
       listas    = cerradas en ESE turno
       abiertas  = venian o nacieron ahi y al terminar seguian abiertas
       anuladas  = nacidas en ese turno y despues anuladas */
  function delTurno(tareas, s){
    const k = clave(s.fecha, s.turno), r = { listas:[], abiertas:[], anuladas:[] };
    tareas.forEach(t => {
      const o = clave(t.fecha_turno, t.turno);
      if(t.anulada){ if(o === k) r.anuladas.push(t); return; }
      if(o > k) return;
      const c = t.estado === 'LISTO' ? clave(t.cierre_fecha, t.cierre_turno) : null;
      if(c === k) r.listas.push(t);
      else if(c === null || c > k) r.abiertas.push(t);
    });
    const ord = (a,b) => (a.fecha_solicitud + (a.created_at||'')).localeCompare(b.fecha_solicitud + (b.created_at||''));
    r.listas.sort(ord); r.abiertas.sort(ord); r.anuladas.sort(ord);
    return r;
  }

  /* Ciclo (cambio de turno general): del dia "desde" al turno noche de "hasta" */
  function delCiclo(tareas, desde, hasta){
    const a = clave(desde,'DIA'), b = clave(hasta,'NOCHE');
    const listas = [], abiertas = [];
    tareas.forEach(t => {
      if(t.anulada || clave(t.fecha_turno, t.turno) > b) return;
      const c = t.estado === 'LISTO' ? clave(t.cierre_fecha, t.cierre_turno) : null;
      if(c !== null && c >= a && c <= b) listas.push(t);
      else if(c === null || c > b) abiertas.push(t);
    });
    listas.sort((x,y) => clave(x.cierre_fecha,x.cierre_turno).localeCompare(clave(y.cierre_fecha,y.cierre_turno)));
    abiertas.sort((x,y) => x.fecha_solicitud.localeCompare(y.fecha_solicitud));
    return { listas, abiertas };
  }

  /* ---------- Guardado en el telefono ---------- */
  const miUid = () => (SB.ses && SB.ses.uid) || null;
  function leer(k){ try { return JSON.parse(almacen.get(k) || 'null'); } catch(e){ return null; } }
  const leerCola = () => leer(K_COLA) || [];
  function escribirCola(c){
    const txt = JSON.stringify(c);
    almacen.set(K_COLA, txt);
    return almacen.get(K_COLA) === txt;     /* false = telefono sin espacio */
  }
  /* Cada anotacion sube con la cuenta de quien la hizo. Si otro inspector
     entra en el mismo telefono, lo del primero espera a que el vuelva. */
  const mias = () => leerCola().filter(o => o.uid === miUid());
  const cuantos = () => mias().length;
  const conError = () => mias().filter(o => o.error);

  /* Lo ultimo que se bajo + lo que todavia no sube */
  function tareas(){
    const c = leer(K_CACHE), m = new Map();
    if(c && c.uid === miUid()) c.filas.forEach(t => m.set(t.id, t));
    mias().forEach(o => {
      if(o.tipo === 'crear'){ if(!m.has(o.id)) m.set(o.id, Object.assign({ id:o.id, estado:'PENDIENTE', anulada:false }, o.datos, { _sube:true })); }
      else if(m.has(o.id)) m.set(o.id, Object.assign({}, m.get(o.id), o.datos, { _sube:true }));
    });
    return [...m.values()];
  }

  /* ---------- Red ---------- */
  async function llamar(metodo, ruta, cuerpo, prefer, reintento){
    if(SB.ses && SB.ses.vence && Date.now() > SB.ses.vence - 60000 && !reintento){
      try { await SB.refrescar(); } catch(e){}
    }
    const h = { 'apikey': SB_KEY, 'Authorization': 'Bearer ' + (SB.ses ? SB.ses.access : ''), 'Content-Type':'application/json' };
    if(prefer) h.Prefer = prefer;
    const r = await pedirRed(SB_URL + '/rest/v1/' + ruta, { method: metodo, headers: h, body: cuerpo ? JSON.stringify(cuerpo) : undefined });
    if(r.status === 401 && !reintento){ await SB.refrescar(); return llamar(metodo, ruta, cuerpo, prefer, true); }
    const j = await leerJSON(r);
    if(!r.ok){
      const e = new Error((j && j.message) || ('Error ' + r.status));
      /* Solo un rechazo de los datos es definitivo; lo demas se reintenta */
      e.definitivo = r.status >= 400 && r.status < 500 && [401,408,425,429].indexOf(r.status) < 0;
      throw e;
    }
    return j;
  }

  /* Baja lo abierto y lo cerrado desde esa fecha */
  async function bajar(desde){
    const uid = miUid(), filas = [];
    for(let i = 0; ; i += 1000){
      const j = await llamar('GET', TABLA + '?select=*&or=(estado.neq.LISTO,cierre_fecha.gte.' + desde + ')&order=created_at.asc,id.asc&limit=1000&offset=' + i);
      filas.push.apply(filas, j || []);
      if(!j || j.length < 1000) break;
    }
    if(uid === miUid()) almacen.set(K_CACHE, JSON.stringify({ uid, desde, bajado: Date.now(), filas }));
    return filas;
  }
  function info(){ const c = leer(K_CACHE); return c && c.uid === miUid() ? { desde:c.desde, bajado:c.bajado } : null; }

  function nuevoId(){
    if(window.crypto && crypto.randomUUID) return crypto.randomUUID();
    const b = crypto.getRandomValues(new Uint8Array(16));
    b[6] = (b[6] & 15) | 64; b[8] = (b[8] & 63) | 128;
    const x = [...b].map(v => v.toString(16).padStart(2,'0')).join('');
    return x.slice(0,8)+'-'+x.slice(8,12)+'-'+x.slice(12,16)+'-'+x.slice(16,20)+'-'+x.slice(20);
  }

  /* Todo pasa primero por la cola: si se corta la señal a medio camino, no
     se pierde; y como el id nace en el telefono, reintentar no duplica. */
  function encolar(tipo, id, datos){
    const c = leerCola();
    c.push({ op: nuevoId(), uid: miUid(), tipo, id, datos });
    return escribirCola(c);
  }
  function crear(datos){ const id = nuevoId(); return encolar('crear', id, datos) ? id : null; }
  function cambiar(id, datos){ return encolar('cambiar', id, datos); }

  function editarCola(op, fn){
    const c = leerCola(), i = c.findIndex(o => o.op === op);
    if(i < 0) return;
    const n = fn(c[i]);
    if(n) c[i] = n; else c.splice(i, 1);
    escribirCola(c);
  }

  /* La fila que devuelve la base entra al cache antes de sacarla de la cola,
     asi la tarea no "parpadea" si despues falla la bajada. */
  function alCache(fila){
    const c = leer(K_CACHE);
    if(!c || c.uid !== miUid()) return;
    const i = c.filas.findIndex(t => t.id === fila.id);
    if(i < 0) c.filas.push(fila); else c.filas[i] = fila;
    almacen.set(K_CACHE, JSON.stringify(c));
  }

  async function subirTodo(){
    let subidas = 0;
    const trabadas = new Set(conError().map(o => o.id));
    for(;;){
      const o = mias().find(x => !x.error && !trabadas.has(x.id));
      if(!o) return subidas;
      try {
        let j;
        if(o.tipo === 'crear'){
          j = await llamar('POST', TABLA + '?on_conflict=id', [Object.assign({ id:o.id }, o.datos)], 'resolution=ignore-duplicates,return=representation');
          if(!j || !j.length) j = await llamar('GET', TABLA + '?select=*&id=eq.' + o.id);
        } else {
          j = await llamar('PATCH', TABLA + '?id=eq.' + o.id, o.datos, 'return=representation');
        }
        if(!j || !j.length){ const e = new Error('La base no aceptó el cambio (revisa que tu cuenta esté en el contrato).'); e.definitivo = true; throw e; }
        alCache(j[0]);
        editarCola(o.op, () => null);
        subidas++;
      } catch(e){
        if(!e.definitivo) throw e;
        trabadas.add(o.id);
        editarCola(o.op, x => Object.assign({}, x, { error: e.message }));
      }
    }
  }
  function sincronizar(){
    if(sincronizando) return sincronizando;
    if(!navigator.onLine || !miUid() || !cuantos()) return Promise.resolve(0);
    sincronizando = subirTodo().finally(() => { sincronizando = null; });
    return sincronizando;
  }
  function reintentarErrores(){ conError().forEach(o => editarCola(o.op, x => { const y = Object.assign({}, x); delete y.error; return y; })); }
  function descartarErrores(){
    const ids = new Set(conError().map(o => o.id));
    mias().filter(o => ids.has(o.id)).forEach(o => editarCola(o.op, () => null));
  }

  const historial = id => llamar('GET', 'bitacora_historial?select=accion,usuario,registrado_at,antes,despues&tarea_id=eq.' + id + '&order=registrado_at.asc,id.asc');

  return { hoy, fmt, corta, nomTurno, sumarDias, turnoActual, clave, mover, delTurno, delCiclo,
           tareas, bajar, info, crear, cambiar, sincronizar, cuantos, conError, reintentarErrores, descartarErrores, historial };
})();
