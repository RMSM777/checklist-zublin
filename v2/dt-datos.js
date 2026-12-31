/* ======================================================================
   v2/dt-datos.js — datos de la sección DT (31-12-2026)

   - Internos: detalles_terminacion y avances_caminata. Se abren y se cierran aquí.
   - Subsistemas: dt_subsistemas, el listado de SIC3PRO. Se eligen al abrir.
   - Oficiales: dt_oficiales. La base es del mandante: se carga su Excel y aquí solo se cierran.
   - Todo cambio queda primero en el equipo (cola) y sube cuando hay señal.
     Cada envío lleva su identificación: repetirlo no duplica ni gasta números.
   ====================================================================== */
const DTD = (() => {
  const VACIO = { dt: [], cam: [], ofi: [], inf: [], sub: [], carga: null, gente: [], cuenta: null, leido: 0 };
  let B = VACIO, C = []; const KB = () => 'dt|' + SB.ses.uid, KQ = () => 'dtcola|' + SB.ses.uid;
  const nid = () => self.crypto && crypto.randomUUID ? crypto.randomUUID() : 'x' + Date.now().toString(36) + Math.random().toString(36).slice(2, 12);
  async function guardado() { B = (await CAJA.get(KB())) || VACIO; C = (await CAJA.get(KQ())) || []; }
  async function todo(ruta) { const V = []; for (;;) { const j = await SB.pide(`${ruta}&limit=1000&offset=${V.length}`); V.push(...j); if (j.length < 1000) return V; } }
  async function baja() {
    const [dt, cam, ofi, inf, car, gente, cta, sub] = await Promise.all([
      todo('detalles_terminacion?select=id,uuid_offline,numero_punch,caminata_id,labor_plano,detalle_labor,ubicacion,codigo_labor,descripcion,estado,fecha_emision,fecha_compromiso_cierre,fecha_real_cierre,resp_cierre,resp_construccion,parada,pk_aprox,originador,area,sistema,subsistema,prioridad,disciplina,contrato,cantidad_pernos&order=id.asc'),
      todo('avances_caminata?select=id,uuid_offline,codigo_caminata,fecha,frente,detalle_labor,labor_plano,codigo_labor,subsistema,pk_inicio,pk_termino,iniciales_inspector&order=id.asc'),
      todo('dt_oficiales?select=id,numero_punch,ubicacion,labor_plano,codigo_labor,descripcion,estado,estado_excel,fecha_emision,fecha_compromiso_cierre,fecha_real_cierre,resp_cierre,cierre_id&order=id.asc'),
      SB.pide('dt_cierres?select=id,correlativo,clave,fecha,labor,inspector,mandante,punches,storage_path,iniciales&order=id.desc&limit=200'),
      SB.pide('dt_cargas?select=archivo,reporte,total,creado_en,iniciales&order=id.desc&limit=1'),
      SB.pide('usuarios_contrato?select=iniciales,nombre&order=iniciales.asc'), SB.pide('v_mi_contrato?select=*&limit=1'),
      SB.pide('dt_subsistemas?select=codigo,nombre,subsistema,sistema,area,labores&order=codigo.asc')]);
    B = { dt, cam, ofi, inf, sub, carga: car[0] || null, gente, cuenta: cta[0] || null, leido: Date.now() }; await CAJA.set(KB(), B);
  }
  /* ---------- cola ---------- */
  const anota = async op => { op.id = nid(); op.creado = Date.now(); C.push(op); if (!(await CAJA.set(KQ(), C))) { C.pop(); throw new Error('El equipo no tiene espacio para guardar. Libera espacio y reintenta.'); } };
  const lista = L => 'in.(' + L.map(x => '"' + String(x).replace(/["\\]/g, '') + '"').join(',') + ')';
  async function parcha(op, cambios) { const f = []; if (op.ids.length) f.push('id.' + lista(op.ids)); if (op.uu.length) f.push('uuid_offline.' + lista(op.uu)); const r = await SB.pide(`detalles_terminacion?select=id&or=(${encodeURIComponent(f.join(','))})`, { method: 'PATCH', headers: { Prefer: 'return=representation' }, body: JSON.stringify(cambios) }); if ((r || []).length < op.ids.length + op.uu.length) throw new Error('La base no encontró todos esos DT.'); }
  async function archivo(ruta, blob) { const manda = () => pedirRed(SB_URL + '/storage/v1/object/reportes-pdf/' + ruta, { method: 'POST', headers: { apikey: SB_KEY, Authorization: 'Bearer ' + SB.ses.access, 'Content-Type': 'application/pdf', 'x-upsert': 'true' }, body: blob }); let r = await manda(); if (r.status === 401 || r.status === 403) { await SB.refrescar(); r = await manda(); } if (!r.ok) throw new Error('No se pudo subir el PDF (' + r.status + ')'); }
  const HACE = {
    abrir: async op => { const r = await SB.pide('rpc/dt_abrir', { method: 'POST', body: JSON.stringify({ p: op.p }) }); return r && r.n ? { abierto: r.n } : { caminata: r && r.codigo }; },
    cerrar: async op => { await parcha(op, { estado: 'CERRADA', fecha_real_cierre: op.fr, resp_cierre: op.rc }); return { cerrados: op.ids.length + op.uu.length }; },
    reabrir: async op => { await parcha(op, { estado: 'ABIERTA', fecha_real_cierre: null, resp_cierre: null }); return {}; },
    /* primero el PDF, después su registro para el QR y al final el cierre: si se corta, el siguiente intento sigue igual */
    informe: async op => { const p = op.p; await archivo(p.path, op.pdf); const ya = await SB.pide('reportes_pdf?select=id&clave_verificacion=eq.' + encodeURIComponent(p.clave)); if (!ya.length) await SB.pide('reportes_pdf', { method: 'POST', body: JSON.stringify([{ tipo_reporte: 'cierre-dt-oficiales', correlativo: p.corr, clave_verificacion: p.clave, empresa: 'Züblin', generado_por: p.insp, generado_por_uid: SB.ses.uid, nombre_archivo: op.nombre, storage_path: p.path, metadata: { labor: p.labor, mandante: p.mand, punches: p.punches } }]) }); await SB.pide('rpc/oficiales_cerrar', { method: 'POST', body: JSON.stringify({ p }) }); return { informe: p.corr }; }
  };
  let subiendo = null;
  /* sube lo pendiente en orden; sin señal se queda para después */
  function sube() { return subiendo = subiendo || (async () => { const hechos = []; for (const op of C.slice()) { try { hechos.push(await HACE[op.t](op)); C = C.filter(x => x !== op); await CAJA.set(KQ(), C); } catch (e) { if (e.message === 'Sesion expirada') throw e; if (e.red) break; op.err = e.message; await CAJA.set(KQ(), C); } } return hechos; })().finally(() => { subiendo = null; }); }
  async function cargaOficiales(p) { return SB.pide('rpc/oficiales_cargar', { method: 'POST', body: JSON.stringify({ p }) }); }
  /* N° del informe: lo da la base; sin señal, uno local con las mismas iniciales */
  async function correlativo(ini) { try { if (navigator.onLine) { const r = await SB.pide('rpc/siguiente_correlativo', { method: 'POST', body: JSON.stringify({ p_tipo_doc: 'CIERREDT' }) }); if (r) return String(r); } } catch (e) { if (e.message === 'Sesion expirada') throw e; } const k = 'qcd_corr_CIERREDT_' + ini, n = (parseInt(almacen.get(k)) || 0) + 1; almacen.set(k, String(n)); return `${ini || 'NN'}-${new Date().getFullYear()}-L${String(n).padStart(3, '0')}`; }
  async function pdfDe(ruta) { const r = await pedirRed(SB_URL + '/storage/v1/object/authenticated/reportes-pdf/' + ruta, { headers: { apikey: SB_KEY, Authorization: 'Bearer ' + SB.ses.access } }); if (!r.ok) throw new Error('No se pudo bajar el PDF.'); return r.blob(); }
  /* mientras la base siga siendo la de antes (DT internos y ningún oficial) solo se mira: abrir o cerrar ahí tomaría números que ya usa la planilla nueva */
  const VIEJA = 'Se está cambiando la base de DT. Por ahora solo se pueden ver.';
  return { VIEJA, get vieja() { return B.dt.length > 0 && !B.ofi.length; }, get B() { return B; }, get cola() { return C; }, nid, guardado, baja, anota, sube, cargaOficiales, correlativo, pdfDe };
})();
