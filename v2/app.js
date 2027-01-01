/* ======================================================================
   v2/app.js — Inicio nuevo de QC Digital (en prueba, 28-12-2026)

   Celular: inicio por turno.  Tablet y computador: el plano manda.
   Las herramientas y los reportes son los MISMOS archivos de siempre: se
   abren dentro de esta página sin cambiarles nada, así el PDF sale igual.
   ====================================================================== */
(function(){
'use strict';
const ENTRADA = 'login.html';
const $ = id => document.getElementById(id), app = $('app'), capa = $('capa');
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const f = (x, d) => x == null ? '' : x.toFixed(d == null ? 2 : d).replace('.', ',');
const plu = (n, a, b) => n + ' ' + (n === 1 ? a : b);
const ancho = matchMedia('(min-width:700px) and (min-height:500px)');

const EST = { o:['Corregir','Hay un dato malo'], v:['Decidir tú','Algo no calza'], i:['Por completar','Faltan datos'], k:['Sin errores','Bien en lo revisado'], C:['Completado',''] };
const NIV = [['P','Producción','produccion',1081/2400],['H','Hundimiento','hundimiento',753/2400],['I','Inyección','inyeccion',1034/2400],['E','Extracción','extraccion',1149/2400],['A','Acarreo','acarreo',1346/2400]];
const IC = { dt:'M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21zM9.3 9.7l2 2 3.4-3.6', ini:'M3 10.5 12 3l9 7.5M5 9.5V21h14V9.5', rep:'M7 3h7l5 5v13H7zM14 3v5h5M10 13h6M10 17h6', piw:'M4 5h16v11H9l-5 4zM8 9.5h8M8 12.5h5', pla:'M9 4 3 6.5v13L9 17l6 3 6-2.5v-13L15 7 9 4zM9 4v13M15 7v13', mal:'M4 4h16v16H4zM4 9.3h16M4 14.7h16M9.3 4v16M14.7 4v16', chk:'M20 6 9 17l-5-5', bit:'M5 4h14v17H5zM9 9h6M9 13h6M9 17h3', sub:'M12 16V4M7 9l5-5 5 5M4 16v4h16v-4', rel:'M12 7v5l3 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z', dif:'M7 4v13M3 13l4 4 4-4M17 20V7M13 11l4-4 4 4',
  camion:'M3 7h11v9H3zM14 10h4l3 3v3h-7zM7 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM17 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4z', lista:'M9 4h6v3H9zM9 5H5v16h14V5h-4M8 12h8M8 16h5', cambio:'M4 9h14l-4-4M20 15H6l4 4', firma:'M4 20h16M5 15l10-10 3 3L8 18l-4 1z', tunel:'M4 20v-8a8 8 0 0 1 16 0v8M9 20v-7a3 3 0 0 1 6 0v7M2 20h20', doc:'M7 3h7l5 5v13H7zM14 3v5h5M10 13h6M10 17h6', plano:'M9 4 3 6.5v13L9 17l6 3 6-2.5v-13L15 7 9 4zM9 4v13M15 7v13', graf:'M4 20h16M7 16v-5M12 16V6M17 16v-8' };
const ico = (k, t) => `<svg width="${t || 24}" height="${t || 24}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${IC[k]}"/></svg>`;
const SEG = '<div class="seg" role="group" aria-label="Vista del Inicio"><button aria-pressed="true" data-a="ir" data-v="ini">PF</button><button aria-pressed="false" data-a="dt">DT</button></div>';
const LOGO = t => `<svg width="${t}" height="${t}" viewBox="0 0 512 512" aria-hidden="true"><polygon points="256,66 420.5,161 420.5,351 256,446 91.5,351 91.5,161" fill="none" stroke="#f5851f" stroke-width="26"/><path d="M181,260 L231,310 L339,194" fill="none" stroke="#f5851f" stroke-width="40" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

const REP = [
  ['Cada turno', [['Checklist camioneta','Inicio de turno','camion','checklist-camioneta.html'],['Reporte diario','Actividades del día','lista','reporte-diario.html'],['Cambio de turno','Resumen de actividades, PDF directo','cambio','reporte-cambio-turno.html'],['Cambio de turno general','Ciclo de 10 días','cambio','cambio-turno-general.html'],['Listado de firmas','Charlas y reuniones','firma','listado-firmas-digitales.html']]],
  ['En terreno', [['Liberación de frente','Recepción de fortificación','tunel','reporte-liberacion-frente.html'],['Informe de inspecciones','PDF directo','doc','informe-procesos-constructivos-v2.html'],['Informe procesos constructivos','Seguimiento de obra','doc','informe-procesos-constructivos.html']]],
  ['Trabajan con un Excel', [['Reporte gerencial de avance','Tronaduras y mensura','graf','caminata-avance-index.html'],['Avance caminado IC Minería','Sobre plano','plano','ic-mi-plano-index.html'],['Adherencia programa semanal','Cumplimiento del programa','graf','reporte-programa-semanal.html'],['Reporte de PNC y RNC','Desde SIC3PRO','graf','reporte-pnc-rnc-index.html'],['Reporte DT','Desde SIC3PRO','graf','reporte-dt-index.html']]]
];
/* Qué archivo pide cada herramienta. [id del campo, nombre, tipos] */
const DT_X = 'Listado de DT de SIC3PRO', XL = '.xls,.xlsx,.htm,.html';
const CARGA = [
  ['Protocolos', [
    { t:'Revisión de protocolos', d:'Revisa cada PF y actualiza este Inicio', u:'control-pf.html', pf:'excel', a:[['loX','Excel de Dalux','.xlsx,.xlsm,.csv,.txt']] },
    { t:'Malla por frente', d:'Calcula los m² de malla de cada frente', u:'control-pf.html#malla', pf:'tron', a:[['maX','Planilla de tronaduras','.xlsx,.xlsm']] },
    { t:'Planilla de control', d:'Compara tu planilla con los PF', u:'control-pf.html#planillas', pf:1, a:[['plaF','Planilla de control','.xlsx,.xlsm']] },
    { t:'Tabla de planos', d:'Agrega una versión nueva de un plano', u:'control-pf.html#planos', pf:1, a:[['cpP','PDF del plano','application/pdf,.pdf']] } ]],
  ['Reportes', [
    { t:'Reporte gerencial de avance', u:'caminata-avance-index.html', a:[['archivo','Caminata de Avance de Obra',XL]] },
    { t:'Avance caminado IC Minería', u:'ic-mi-plano-index.html', a:[['archivoICMI','Excel IC MI','.xls,.xlsx'],['archivoDT',DT_X,XL],['archivoBD','Excel de Caminata','.xls,.xlsx']] },
    { t:'Adherencia programa semanal', u:'reporte-programa-semanal.html', a:[['archivo',DT_X,XL],['archivoProgramados','Punch programados de la semana',XL + ',.csv']] },
    { t:'Reporte de PNC y RNC', u:'reporte-pnc-rnc-index.html', a:[['fileRNC','Archivo de RNC','.xls,.xlsx'],['filePNC','Archivo de PNC','.xls,.xlsx']] },
    { t:'Reporte DT', u:'reporte-dt-index.html', a:[['archivo',DT_X,XL]] },
    { t:'Cambio de turno general', d:'Opcional: cuenta los DT por ti', u:'cambio-turno-general.html', a:[['fileDt',DT_X,'.xls,.html,.htm']] } ]]
];
/* Reportes que se abren con el diseño nuevo (v2/reporte.css y v2/reporte.js) y dónde guarda su borrador cada uno */
const VER = ((document.currentScript || {}).src || '').split('?v=')[1] || ''; /* versión publicada: cambia en inicio-v2.html junto con CACHE_NAME */
const PIEL = /^(checklist-camioneta|reporte-|cambio-turno-general|listado-firmas|informe-procesos|caminata-avance|ic-mi-plano|control-pf)/;
const KB = { 'cambio-turno-general.html':'zublin_cambioTurno_borrador', 'checklist-camioneta.html':'qcd_borrador_checklist_camioneta', 'reporte-diario.html':'qcd_borrador_reporte_diario', 'reporte-dt-index.html':'qcd_borrador_reporte_dt', 'reporte-liberacion-frente.html':'zublin_liberacionFrente_borrador' };
let conBorrador = new Set();
async function leeBorradores(){ const n = new Set(); Object.keys(KB).forEach(u => { if(almacen.get(KB[u])) n.add(u); }); (await CAJA.claves()).forEach(k => { const m = /^borr\|([^|]+)\|(.+)$/.exec(k); if(m && m[2] === SB.ses.uid) n.add(m[1]); }); conBorrador = n; }

/* ---------- estado ---------- */
const S = { v:'ini', niv:'P', est:'', lab:null, hoja:'', fil:'', q:'', ubi:'', pfSel:'', li:'k', fam:-1 };
let PF = null, errPF = '', nombre = '', contrato = null, colas = { cam:0, rep:0, dt:0 }, elegidos = {}, hayCache = {};
const Z = { z:0, x:0, y:0 };                         /* acercamiento del plano */

const enCurso = () => PF && PF.L ? PF.L.filter(p => p.e !== 'C') : [];
const de = e => enCurso().filter(p => p.e === e).sort((a, b) => a.n - b.n);
const res = p => { const y = p.o[0] || p.v[0] || p.i[0]; if(!y) return p.e === 'C' ? 'Ya está firmado en Dalux.' : 'Bien en todo lo que trae el archivo.'; return p.e === 'i' ? 'Falta: ' + p.i.map(z => z[0].toLowerCase().replace(/\bpk\b/g, 'PK')).join(', ') : y[0] + ': ' + y[1]; };
const pk = p => p.a == null ? 'sin PK' : p.b == null ? 'PK ' + f(p.a) + ', falta el final' : 'PK ' + f(p.a) + ' a ' + f(p.b);
const fecha = s => { let m = /^(\d{1,2})[-/](\d{1,2})[-/](\d{4})/.exec(s); if(m) return new Date(+m[3], m[2] - 1, +m[1]); m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s); return m ? new Date(+m[1], m[2] - 1, +m[3]) : null; };
const dias = p => { const d = fecha(p.cr); return d ? Math.max(0, Math.round((new Date().setHours(0,0,0,0) - d) / 864e5)) : null; };
const viejos = () => enCurso().map(p => ({ p, d: dias(p) })).filter(x => x.d != null).sort((a, b) => b.d - a.d);
const turno = () => BIT.delTurno(BIT.tareas(), BIT.turnoActual());
const cuando = t => { const h = new Date(); h.setHours(0,0,0,0); const d = fecha(t || ''); if(!d) return ''; const n = Math.round((h - d) / 864e5); return n === 0 ? 'de hoy' : n === 1 ? 'de ayer' : 'del ' + t; };
const pend = () => colas.cam + colas.rep + colas.dt + BIT.cuantos();
const orden = 'ovikC';

function avisa(t){ const a = $('aviso'); a.textContent = t; a.hidden = false; clearTimeout(avisa.t); avisa.t = setTimeout(() => { a.hidden = true; }, 5000); }

/* ====================== piezas comunes ====================== */
const tarea = t => { const ok = t.estado === 'LISTO'; return `<button class="tar" data-a="marca" data-v="${esc(t.id)}" aria-pressed="${ok}"><span class="chk ${ok ? 'si' : ''}">✓</span><span class="gr ${ok ? 'lista-ok' : ''}">${esc(t.descripcion)}<span class="ln">${ok ? 'Lista' : t.estado === 'OBSERVACION' ? 'Con observación: ' + esc(t.observacion) : 'Pendiente, solicitada el ' + BIT.corta(t.fecha_solicitud)}${t._sube ? ', por subir' : ''}</span></span></button>`; };
const formTarea = () => `<form data-f="tarea" class="fil" style="flex-wrap:nowrap;gap:8px;margin:0 0 14px"><label class="gr"><span class="oc">Tarea nueva</span><input class="cam" name="t" maxlength="500" placeholder="Escribe una tarea" autocomplete="off"></label><button class="bn" type="submit">Agregar</button></form>`;
function bitacora(){
  const r = turno(), s = BIT.turnoActual(), T = [...r.abiertas, ...r.listas], er = BIT.conError().length;
  return `<p class="t2" style="margin:0 0 14px">Turno ${BIT.nomTurno(s.turno).toLowerCase()} del ${BIT.fmt(s.fecha)}. Lo pendiente pasa solo al turno siguiente.</p>${er ? `<p class="av">La base no aceptó ${plu(er, 'cambio', 'cambios')}. Revísalo en el libro completo.</p>` : ''}${formTarea()}${T.map(tarea).join('') || '<p class="t2" style="padding:8px 0 16px">No hay tareas en este turno.</p>'}
  <div class="fil" style="margin-top:14px"><button class="bn" data-a="hoja" data-v="cierre">Cerrar el turno</button><button class="bs" data-a="abre" data-u="bitacora-turno.html" data-t="Bitácora de turno">Ver el libro completo</button></div>`;
}
const reportes = () => REP.map((g, i) => `<h2 class="n"${i ? '' : ' style="margin-top:0"'}>${g[0]}</h2><div class="caj dos">${g[1].map(r => `<a class="fila" href="${r[3]}" data-a="abre" data-u="${r[3]}" data-t="${esc(r[0])}"><span class="ico">${ico(r[2])}</span><span><b>${esc(r[0])}</b><small>${esc(r[1])}</small>${conBorrador.has(r[3]) ? '<small style="color:var(--nar2);font-weight:600">Tienes un borrador guardado</small>' : ''}</span></a>`).join('')}</div>`).join('');
function carga(){
  const usa = c => c.pf === 'excel' && PF && PF.excel ? `En uso: ${PF.excel.nombre}, ${cuando(PF.excel.cuando)}` : c.pf === 'tron' && PF && PF.tron ? `En uso: ${PF.tron.nombre || 'planilla guardada'}` : '';
  const F = NIV.map(n => PLANOS.conDibujo(n[0]) && (PLANOS.P[n[0]].hist || [{}])[0].fecha_plano).filter(Boolean).sort(), pl = F.length < 5 ? `Falta el DWG de ${plu(5 - F.length, 'nivel', 'niveles')}` : 'En uso: los del ' + F[F.length - 1].split('-').reverse().join('-');
  const DTX = `<h2 class="n">Planos y DT</h2>${[['Planos de Topografía', 'Los DWG de cada nivel. Actualizan este plano y el de los DT', pl, '#plano'], ['DT oficiales', 'El Excel que entrega el mandante', '', '#cargar']].map(x => `<div class="carga"><b>${x[0]}</b><span class="ln">${x[1]}</span>${x[2] ? `<span class="ln">${esc(x[2])}</span>` : ''}<div class="arch"><span class="gr"></span><button class="bn" data-a="dt" data-v="${x[3]}">Cargar</button></div></div>`).join('')}`;
  return `<p class="t2" style="margin:0 0 14px">Elige el archivo y se abre la herramienta con él ya cargado.</p>` + CARGA.map((g, i) => {
    const L = g[1].map((c, j) => [c, i + '.' + j]).filter(x => !x[0].pf || (PF && PF.acceso)); if(!L.length) return '';
    return `<h2 class="n"${i ? '' : ' style="margin-top:0"'}>${g[0]}</h2>` + L.map(([c, k]) => { const mu = c.a.length > 1, E = elegidos[k] || {}, n = Object.keys(E).length, us = usa(c);
      return `<div class="carga"><b>${esc(c.t)}</b>${c.d ? `<span class="ln">${esc(c.d)}</span>` : ''}${us ? `<span class="ln" style="overflow-wrap:anywhere">${esc(us)}</span>` : ''}${c.a.map(a => `<div class="arch"><span class="gr">${esc(a[1])}${E[a[0]] ? `<span class="ln">${esc(E[a[0]].name)}</span>` : ''}</span><button class="${mu ? 'bs' : 'bn'}" data-a="elige" data-v="${k}" data-c="${a[0]}" aria-label="Elegir ${esc(a[1])} para ${esc(c.t)}">${E[a[0]] ? 'Cambiar' : 'Elegir'}</button></div>`).join('')}${mu ? `<button class="bn" style="width:100%;margin-top:14px" data-a="cargados" data-v="${k}" ${n ? '' : 'disabled'}>${n < c.a.length && n ? 'Abrir con ' + plu(n, 'archivo', 'archivos') : 'Abrir'}</button>` : ''}</div>`; }).join('');
  }).join('') + DTX;
}
const fPF = p => `<button class="pf" data-a="pf" data-v="${esc(p.n)}"><span><b class="n">PF-${esc(p.n)}</b><span class="gr">${esc(p.l)}</span><b class="ch" style="color:var(--${p.e})">${EST[p.e][0]}</b></span><small>${esc(res(p))}</small></button>`;
function motivos(){ const M = {}; enCurso().forEach(p => ['o','v','i'].forEach(k => new Set(p[k].map(y => y[0].replace(/ en el PF-.*$/, '').replace(/^(Fila|Largo perno) \d+$/, '$1'))).forEach(t => { const q = k + t; M[q] = M[q] || { k, t, n:0 }; M[q].n++; }))); return Object.values(M).sort((a, b) => b.n - a.n); }
/* Familias de observaciones: así se lee de un vistazo qué parte del trabajo es de pernos, de shotcrete, etc. */
const FAM = [['Shotcrete','#3987e5',/shotcrete|espesor|m³|m3|proyectad/i],['Pernos','#d95926',/fila|perno|parada|pk repetido/i],['Malla','#199e70',/malla/i],['PK','#c98500',/\bpk\b/i],['Plano','#d55181',/plano/i],['Otros','#8b96ab',/./]];
const famDe = t => FAM.findIndex(x => x[2].test(t));
const obsDe = p => { const u = new Set(), L = []; ['o','v','i'].forEach(k => p[k].forEach(y => { if(!u.has(k + y[0])){ u.add(k + y[0]); L.push(famDe(y[0])); } })); return L; };
function familias(){ const N = FAM.map(() => 0), P = FAM.map(() => 0); let t = 0, c = 0; enCurso().forEach(p => { const L = obsDe(p); if(L.length) c++; L.forEach(i => { N[i]++; t++; }); new Set(L).forEach(i => P[i]++); }); return { t, c, L: FAM.map((x, i) => ({ i, t:x[0], c:x[1], n:N[i], p:P[i] })).filter(x => x.n) }; }
const pct = (n, t) => t ? f(n / t * 100, 1) + '%' : '0%';
/* Torta: partes [cantidad, color, nombre]; separadas por 2 px y con el dato al pasar el cursor */
function torta(P, d, g, medio, aria){
  const t = P.reduce((a, x) => a + x[0], 0) || 1, R = (d - g) / 2, C = 2 * Math.PI * R; let a = 0;
  return `<div class="torta" style="width:${d}px;height:${d}px"><svg width="${d}" height="${d}" viewBox="0 0 ${d} ${d}" role="img" aria-label="${esc(aria)}">${P.filter(x => x[0]).map((x, i, L) => { const l = x[0] / t * C, h = L.length > 1 ? 2 : 0, o = a; a += l; return `<circle cx="${d / 2}" cy="${d / 2}" r="${R}" fill="none" stroke="${x[1]}" stroke-width="${g}" stroke-dasharray="${Math.max(l - h, 1)} ${C}" stroke-dashoffset="${-o}" transform="rotate(-90 ${d / 2} ${d / 2})"><title>${esc(x[2])}: ${x[0]} (${pct(x[0], t)})</title></circle>`; }).join('')}</svg><div>${medio}</div></div>`;
}
const sinAcceso = () => PF && !PF.acceso;
const estadoPF = () => errPF && !PF ? `<p class="av" style="margin-top:14px">${esc(errPF)}</p>` : '';
const cambiosTxt = () => { const c = PF && PF.cambios; if(!c) return ''; const x = []; if(c.corregidos.length) x.push(plu(c.corregidos.length, 'corregido', 'corregidos')); if(c.nuevosErr.length) x.push(plu(c.nuevosErr.length, 'con error nuevo', 'con error nuevo')); if(c.nuevos.length) x.push(plu(c.nuevos.length, 'PF nuevo', 'PF nuevos')); if(c.completados.length) x.push(plu(c.completados.length, 'completado', 'completados')); return x.join(', ') || 'Nada cambió'; };

/* ====================== plano ======================
   Si el nivel ya tiene su DWG cargado (v2/plano.js), el plano sale de ahí y cada PF se ubica solo por labor y PK.
   Si no, queda la imagen de antes con los puntos puestos a mano. */
const propor = n => { if(PLANOS.conDibujo(n)){ const f = PLANOS.forma(n); return f.h / f.w; } return NIV.find(x => x[0] === n)[3]; };
function lugarDe(l, ps, n){
  const u = (PF.ubic || {})[l]; if(!PLANOS.conDibujo(n)) return u && !u.m ? u : null;
  if(u && u.m) return (u.n || n) === n ? PLANOS.deMetros(n, u.m) : null;
  const K = ps.filter(p => p.a != null), a = K.length ? Math.min(...K.map(p => p.a)) : null, b = K.length ? Math.max(...K.map(p => p.b == null ? p.a : p.b)) : null; return PLANOS.lugar(n, l, a, b);
}
function grupos(n){ const G = {}; enCurso().filter(p => p.nv === n && (S.est ? p.e === S.est : p.e !== 'k')).forEach(p => (G[p.l] = G[p.l] || []).push(p)); return Object.keys(G).map(l => ({ l, ps:G[l], e: G[l].map(p => p.e).sort((a, b) => orden.indexOf(a) - orden.indexOf(b))[0], u: lugarDe(l, G[l], n) })); }
function plano(){
  const N = NIV.find(n => n[0] === S.niv), G = grupos(S.niv), con = G.filter(g => g.u && (g.u.n || S.niv) === S.niv), sin = G.filter(g => !con.includes(g));
  return `${S.ubi ? `<div class="av" style="margin:0 0 8px;display:flex;gap:12px;align-items:center"><span class="gr">Toca en el plano dónde está <b>${esc(S.ubi)}</b></span><button class="bs" data-a="noubi">Cancelar</button></div>` : ''}
  <div class="lienzo ${S.ubi ? 'ubi' : ''}" id="lienzo"><div class="plano" id="plano" style="aspect-ratio:${1 / propor(S.niv)}"><img src="${PLANOS.imagen(S.niv) || `v2/p-${N[2]}.webp`}" alt="Plano del nivel ${N[1]}" draggable="false">${S.ubi ? '' : con.sort((a, b) => orden.indexOf(b.e) - orden.indexOf(a.e)).map(g => `<button class="pin ${S.lab === g.l ? 'sel' : ''}" style="left:${+g.u.x}%;top:${+g.u.y}%" data-a="lab" data-v="${esc(g.l)}" aria-label="${esc(g.l)}, ${plu(g.ps.length, 'protocolo', 'protocolos')}, ${EST[g.e][0]}"><span><b class="n" style="background:var(--${g.e}L)">${g.ps.length}</b><em>${esc(g.l)}</em></span></button>`).join('')}</div>
  <div class="zoom"><button data-a="zoom" data-v="-1" aria-label="Alejar">−</button><button data-a="zoom" data-v="1" aria-label="Acercar">+</button></div></div>${sin.length && !S.ubi ? `<div class="fil" style="align-items:center${ancho.matches ? '' : ';margin-top:14px'}"><span class="ch t2">Sin ubicar en el plano:</span>${sin.slice(0, 6).map(g => `<button class="pil" data-a="lab" data-v="${esc(g.l)}">${esc(g.l)}</button>`).join('')}${sin.length > 6 ? `<span class="ch t2">y ${sin.length - 6} más</span>` : ''}</div>` : ''}`;
}
const niveles = () => `<div class="fil">${NIV.map(n => { const c = S.est ? enCurso().filter(p => p.nv === n[0] && p.e === S.est).length : enCurso().filter(p => p.nv === n[0] && p.e !== 'k').length; return `<button class="pil" data-a="niv" data-v="${n[0]}" aria-pressed="${S.niv === n[0]}">${n[1]}${PF && PF.L ? ` <span style="font-weight:500">${c}</span>` : ''}</button>`; }).join('')}</div>`;
function mide(){ const l = $('lienzo'); if(!l) return null; const ar = propor(S.niv), W = l.clientWidth, H = l.clientHeight, w = Math.min(W, H / ar); return { W, H, w, h: w * ar }; }
function acomoda(){
  const m = mide(), p = $('plano'); if(!m) return;
  if(!Z.z){ Z.z = ancho.matches ? 1 : Math.max(1, Math.min(2.6, m.H / m.h)); Z.x = (m.W - m.w * Z.z) / 2; Z.y = (m.H - m.h * Z.z) / 2; const u = p.querySelectorAll('.pin'), q = u[u.length - 1]; if(q && Z.z > 1) Z.x = m.W / 2 - m.w * Z.z * parseFloat(q.style.left) / 100; }
  const lim = (v, T, t) => t <= T ? (T - t) / 2 : Math.min(0, Math.max(T - t, v));
  Z.x = lim(Z.x, m.W, m.w * Z.z); Z.y = lim(Z.y, m.H, m.h * Z.z);
  p.style.width = m.w + 'px'; p.style.transform = `translate(${Z.x}px,${Z.y}px) scale(${Z.z})`;
  const P = [...p.querySelectorAll('.pin')]; P.forEach(b => { b.style.transform = `scale(${1 / Z.z}) translate(-50%,-50%)`; b.classList.toggle('mini', false); });
  /* si dos nombres se tapan, queda solo el número del menos urgente */
  const R = []; P.reverse().sort((a, b) => b.classList.contains('sel') - a.classList.contains('sel')).forEach(b => { const s = b.firstElementChild; let r = s.getBoundingClientRect(); const L = $('lienzo').getBoundingClientRect(); if(R.some(q => r.left < q.right && r.right > q.left && r.top < q.bottom && r.bottom > q.top) || r.left < L.left || r.right > L.right){ b.classList.add('mini'); r = s.getBoundingClientRect(); } R.push(r); });
}
function acerca(k, cx, cy){ const m = mide(); if(!m) return; if(cx == null){ cx = m.W / 2; cy = m.H / 2; } const z = Math.max(1, Math.min(8, Z.z * k)), r = z / Z.z; Z.x = cx - (cx - Z.x) * r; Z.y = cy - (cy - Z.y) * r; Z.z = z; acomoda(); }
const dedos = new Map(); let movio = 0;
document.addEventListener('pointerdown', e => { const l = e.target.closest && e.target.closest('#lienzo'); if(!l || e.target.closest('.zoom')) return; if(!dedos.size) movio = 0; dedos.set(e.pointerId, [e.clientX, e.clientY]); });
document.addEventListener('pointermove', e => {
  const a = dedos.get(e.pointerId); if(!a) return; const n = [e.clientX, e.clientY];
  if(dedos.size === 1){ Z.x += n[0] - a[0]; Z.y += n[1] - a[1]; movio += Math.abs(n[0] - a[0]) + Math.abs(n[1] - a[1]); dedos.set(e.pointerId, n); if(movio > 6) acomoda(); }
  else { const o = [...dedos].find(d => d[0] !== e.pointerId)[1], D = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]) || 1, r = $('lienzo').getBoundingClientRect(); dedos.set(e.pointerId, n); movio = 99; acerca(D(n, o) / D(a, o), (n[0] + o[0]) / 2 - r.left, (n[1] + o[1]) / 2 - r.top); }
});
['pointerup','pointercancel'].forEach(t => document.addEventListener(t, e => dedos.delete(e.pointerId)));
document.addEventListener('wheel', e => { const l = e.target.closest && e.target.closest('#lienzo'); if(!l) return; e.preventDefault(); const r = l.getBoundingClientRect(); acerca(Math.exp(-e.deltaY * .0015), e.clientX - r.left, e.clientY - r.top); }, { passive:false });
addEventListener('resize', () => { Z.z = 0; acomoda(); });

/* ====================== celular ====================== */
function celular(){
  const o = de('o'), sinS = !navigator.onLine, T = { rep:'Reportes', arch:'Cargar un Excel', pla:'Protocolos en el plano', bit:'Bitácora del turno' };
  let cab = '', cu = '';
  if(S.v === 'ini'){
    const t = sinS ? 'Estás sin señal, puedes seguir trabajando' : !PF || sinAcceso() || !PF.L ? `Hola${nombre ? ', ' + esc(nombre) : ''}` : o.length ? `${nombre ? esc(nombre) + ', tienes' : 'Tienes'} ${o.length} PF por corregir` : `${nombre ? esc(nombre) + ', no' : 'No'} hay PF por corregir`;
    const s = sinS ? (pend() ? `${plu(pend(), 'cambio guardado', 'cambios guardados')} en este teléfono` : 'No tienes nada por subir') : PF && PF.L && PF.L.length ? `${enCurso().length} en curso, según ${PF.excel && PF.excel.exp ? `Dalux ${cuando(PF.excel.exp.slice(0, 10).split('-').reverse().join('-'))} a las ${PF.excel.exp.slice(11)}` : `el Excel ${PF.excel ? cuando(PF.excel.cuando) : 'cargado'}`}` : !PF && !errPF ? 'Revisando tus protocolos' : '';
    cab = `<h1 class="n">${t}</h1><p>${s}${sinS ? ' <button data-a="hoja" data-v="senal" style="text-decoration:underline;min-height:44px;color:#fff">Ver qué puedes usar</button>' : ''}</p>${estadoPF()}`;
    if(PF && PF.L && PF.L.length) {
      const E = ['o','v','i','k'].map(k => [k, de(k).length]);
      cab += `<div class="est4"><div class="tira" aria-hidden="true">${E.filter(x => x[1]).map(x => `<i style="flex:${x[1]} 0 0;background:var(--${x[0]}L)"></i>`).join('')}</div><div class="cua">${E.map(x => `<button data-a="lista" data-v="${x[0]}" ${x[1] ? '' : 'disabled'} aria-label="Ver ${plu(x[1], 'protocolo', 'protocolos')}: ${EST[x[0]][0]}"><b class="n" style="color:var(--${x[0]}L)">${x[1]}</b><span>${EST[x[0]][0]}</span></button>`).join('')}</div></div>`;
    }
    const r = turno(), cola = de('o').concat(de('v')), ver = S.fil === 'ta' ? [] : cola, tar = S.fil === 'pf' ? [] : r.abiertas, F = (k, t, n) => `<button class="pil" data-a="fil" data-v="${k}" aria-pressed="${S.fil === k}">${t} ${n}</button>`;
    const old = viejos()[0], cam = cambiosTxt();
    cu = `<h2 class="n">Te toca ahora</h2><div class="fil" style="margin-bottom:8px">${F('', 'Todo', cola.length + r.abiertas.length)}${cola.length ? F('pf', 'PF', cola.length) : ''}${F('ta', 'Tareas', r.abiertas.length)}</div>
      ${ver.map(fPF).join('')}${tar.map(t => `<button class="fila" data-a="marca" data-v="${esc(t.id)}"><span class="chk">✓</span><span>${esc(t.descripcion)}<small>Bitácora, toca para dejarla lista</small></span></button>`).join('')}${ver.length + tar.length ? '' : '<p class="t2" style="padding:10px 0">Nada pendiente por ahora.</p>'}
      <div class="fil" style="margin-top:14px"><button class="bs" data-a="hoja" data-v="cierre">Cerrar el turno</button></div>
      ${PF && PF.L && PF.L.length ? `<h2 class="n">Protocolos</h2><div class="caj"><button class="fila" data-a="hoja" data-v="cambios"><span class="ico">${ico('dif')}</span><span><b>Qué cambió</b><small>${cam || 'Se compara con el próximo Excel que cargues'}</small></span></button>${old ? `<button class="fila" data-a="hoja" data-v="atraso"><span class="ico">${ico('rel')}</span><span><b>Los que se quedan atrás</b><small>El PF-${esc(old.p.n)} lleva ${plu(old.d, 'día', 'días')} abierto</small></span></button>` : ''}</div>` : ''}
      <h2 class="n">Herramientas</h2><div class="herr">${[PF && PF.acceso ? ['Control PF', 'Revisar y corregir', 'chk', 1, 'abre', 'control-pf.html'] : 0, PF && PF.acceso ? ['Malla', 'm² por frente', 'mal', 1, 'abre', 'control-pf.html#malla'] : 0, ['Cargar un Excel', 'Para cada herramienta', 'sub', 0, 'ir', 'arch'], ['Piwii', 'Dudas y reportes', 'piw', 0, 'abre', 'piwii.html']].filter(Boolean).map(h => `<button class="${h[3] ? 'na' : ''}" data-a="${h[4]}" ${h[4] === 'ir' ? `data-v="${h[5]}"` : `data-u="${h[5]}" data-t="${h[0]}"`}>${ico(h[2], 26)}<span><b>${h[0]}</b><small>${h[1]}</small></span></button>`).join('')}</div>
      ${motivos().length ? `<h2 class="n">Qué está fallando en los PF</h2>${motivos().map(m => `<div class="fila" style="min-height:46px;gap:10px"><span class="pt" style="background:var(--${m.k})"></span><span>${esc(m.t)}</span><b class="n" style="font-size:20px">${m.n}</b></div>`).join('')}` : ''}
      <p class="ch t2" style="margin-top:26px"><a href="app-inicio.html?clasica">Volver al Inicio anterior</a></p>`;
  } else {
    cab = `<h1 class="n">${T[S.v]}</h1>`;
    cu = S.v === 'rep' ? reportes() : S.v === 'arch' ? carga() : S.v === 'bit' ? bitacora() : `${niveles()}${sinAcceso() ? '<p class="t2" style="margin-top:12px">Tu cuenta no tiene acceso a los protocolos.</p>' : ''}<div style="margin-top:14px">${plano()}</div>`;
  }
  return `<div class="cel"><header><div class="marca">${LOGO(34)}<b class="n">QC Digital</b>${SEG}<button data-a="hoja" data-v="cuenta">${esc(contrato ? contrato.codigo : 'Mi cuenta')}</button></div>${cab}</header><main>${cu}</main></div>
  <nav class="nav" aria-label="Principal">${[['ini','Inicio','ini'],['rep','Reportes','rep'],['arch','Excel','sub'],['pla','Plano','pla'],['bit','Bitácora','bit']].map(n => `<button data-a="ir" data-v="${n[0]}" aria-pressed="${S.v === n[0]}"><span>${ico(n[2], 22)}</span>${n[1]}</button>`).join('')}</nav>`;
}

/* ====================== tablet y computador ====================== */
function hallados(){ const q = S.q.trim().toUpperCase(); if(!q) return ''; const H = PF && PF.L ? PF.L.filter(p => ('PF-' + p.n + ' ' + p.n + ' ' + p.l).toUpperCase().includes(q)).sort((a, b) => orden.indexOf(a.e) - orden.indexOf(b.e) || b.n - a.n).slice(0, 7) : []; return `<div class="pn halla">${H.map(p => `<button data-a="pf" data-v="${esc(p.n)}"><b class="n" style="font-size:18px">PF-${esc(p.n)}</b><span class="gr">${esc(p.l)}</span><span style="color:var(--${p.e})">${EST[p.e][0]}</span></button>`).join('') || '<p style="margin:10px 12px">No hay PF con ese texto.</p>'}</div>`; }
function computador(){
  const r = turno(), T = [...r.abiertas, ...r.listas], L = enCurso(), hay = PF && PF.L && PF.L.length, cam = cambiosTxt(), V = viejos(), F = familias();
  const nav = (v, t, i, u) => `<button ${u ? `data-a="abre" data-u="${u}" data-t="${t}"` : `data-a="ir" data-v="${v}" aria-pressed="${S.v === v}"`}>${ico(i)}${t}</button>`;
  const pan = { rep:['Reportes', reportes], arch:['Cargar un Excel', carga], bit:['Bitácora del turno', bitacora] }[S.v], ver = L.filter(p => (!S.est || p.e === S.est) && (S.fam < 0 || obsDe(p).includes(S.fam))).sort((a, b) => orden.indexOf(a.e) - orden.indexOf(b.e) || a.n - b.n);
  const quien = contrato ? contrato.codigo : '';
  return `<div class="gA"><header class="top">${LOGO(46)}<h1 class="n">QC Digital</h1>${SEG}<div class="busca"><label><span class="oc">Buscar un PF o una labor</span><input class="cam" type="search" id="q" placeholder="Buscar un PF o una labor" value="${esc(S.q)}" autocomplete="off"></label><div id="halla">${hallados()}</div></div>${!navigator.onLine || pend() ? `<button class="senal" data-a="hoja" data-v="senal">${navigator.onLine ? plu(pend(), 'cambio', 'cambios') + ' por subir' : 'Sin señal'}</button>` : ''}<div class="yo"><b>${esc(nombre)}</b><div class="ch t2">${esc(quien)}</div></div><button class="ava n" data-a="hoja" data-v="cuenta" aria-label="Mi cuenta">${esc((contrato && contrato.iniciales) || (nombre[0] || 'Q'))}</button></header>
  <nav class="rail pn" aria-label="Principal">${nav('ini', 'Plano', 'pla')}<button data-a="dt">${ico('dt')}DT</button>${nav('rep', 'Reportes', 'rep')}${nav('arch', 'Excel', 'sub')}${nav('bit', 'Bitácora', 'bit')}${PF && PF.acceso ? nav('', 'PF', 'chk', 'control-pf.html') + nav('', 'Malla', 'mal', 'control-pf.html#malla') : ''}${nav('', 'Piwii', 'piw', 'piwii.html')}</nav>
  <main class="mp">${niveles()}${plano()}${pan ? `<section class="pn panel"><div class="cab2" style="margin-bottom:12px"><h2 class="n">${pan[0]}</h2><button class="x" data-a="ir" data-v="ini" aria-label="Cerrar">×</button></div>${pan[1]()}</section>` : ''}</main>
  <aside class="der pn">${hay ? `<div class="res">${torta(['o','v','i','k'].map(k => [de(k).length, `var(--${k})`, EST[k][0]]), 128, 17, `<b class="n" style="font-size:42px">${L.length}</b><span>en curso</span>`, 'Reparto de los protocolos en curso')}<div class="gr"><h2 style="font-size:18px;line-height:1.2">Protocolos en curso</h2><p class="t2" style="margin-top:4px">Son el <b style="color:var(--tx)">${pct(L.length, PF.L.length)}</b> de los ${PF.L.length.toLocaleString('es-CL')} del Excel ${PF.excel ? cuando(PF.excel.cuando) : 'cargado'}. El resto ya está completado.</p></div></div>${errPF ? `<p class="av" style="margin:12px 0 0">${esc(errPF)}</p>` : ''}
    <div class="ests">${['o','v','i','k'].map(k => `<button data-a="est" data-v="${k}" aria-pressed="${S.est === k}"><span class="np"><span class="n" style="color:var(--${k})">${de(k).length}</span><span>${pct(de(k).length, L.length)}</span></span><b>${EST[k][0]}</b><small>${EST[k][1]}</small></button>`).join('')}</div>
    <button class="fila" style="border-top:1px solid var(--linea)" data-a="hoja" data-v="cambios"><span class="ico">${ico('dif')}</span><span><b>Qué cambió desde el último Excel</b><small>${cam || 'Se compara con el próximo que cargues'}</small></span></button>
    ${S.fam >= 0 ? `<button class="fila" style="min-height:48px" data-a="fam" data-v="${S.fam}"><span class="pt" style="background:${FAM[S.fam][1]}"></span><span>${plu(ver.length, 'PF', 'PF')} con fallas de <b>${FAM[S.fam][0].replace(/^[FMSO](?=[a-z])/, x => x.toLowerCase())}</b></span><b class="t2">Quitar ×</b></button>` : ''}<div class="sc gr">${ver.map(fPF).join('') || '<p class="t2" style="padding:14px 0">Ninguno.</p>'}</div>`
    : `<h2 class="n" style="font-size:26px">Protocolos</h2><p class="t2" style="margin-top:8px">${sinAcceso() ? 'Tu cuenta no tiene acceso a la revisión de protocolos.' : errPF ? esc(errPF) : PF ? 'Todavía no hay un Excel de Dalux cargado.' : 'Revisando los protocolos'}</p>${PF && PF.acceso ? '<button class="bn" style="margin-top:14px" data-a="ir" data-v="arch">Cargar el Excel</button>' : ''}`}</aside>
  <div class="pie"><section class="pn"><div class="cab"><h2>Bitácora</h2><button class="bs" data-a="hoja" data-v="cierre">Cerrar turno</button><button class="bn" data-a="ir" data-v="bit">Agregar</button></div>${T.slice(0, 3).map(t => `<button class="tt" data-a="marca" data-v="${esc(t.id)}" aria-pressed="${t.estado === 'LISTO'}"><span class="chk ${t.estado === 'LISTO' ? 'si' : ''}">✓</span><span>${esc(t.descripcion)}</span></button>`).join('') || '<p class="t2" style="padding:10px 0">No hay tareas en este turno.</p>'}${T.length > 3 ? `<button class="ch t2" data-a="ir" data-v="bit">y ${T.length - 3} más</button>` : ''}</section>
  <section class="pn"><div class="cab"><h2>Qué está fallando en los PF</h2></div>${F.t ? `<div class="fall">${torta(F.L.map(x => [x.n, x.c, x.t]), 100, 15, `<b class="n" style="font-size:28px">${F.t}</b><span>fallas</span>`, 'Reparto de las fallas')}<div class="gr">${F.L.map(x => `<button class="mot" data-a="fam" data-v="${x.i}" aria-pressed="${S.fam === x.i}" title="${plu(x.n, 'falla', 'fallas')} en ${plu(x.p, 'PF', 'PF')}"><span class="pt" style="background:${x.c}"></span><span class="gr">${x.t}</span><b>${pct(x.n, F.t)}</b></button>`).join('')}</div></div>` : '<p class="t2" style="padding:10px 0">Nada por mostrar.</p>'}</section>
  <section class="pn"><div class="cab"><h2>Los que se quedan atrás</h2>${V.length ? '<button class="bs" data-a="hoja" data-v="atraso">Todos</button>' : ''}</div>${V.slice(0, 4).map(x => `<button class="mot" style="min-height:32px" data-a="pf" data-v="${esc(x.p.n)}"><b class="n" style="font-size:17px">PF-${esc(x.p.n)}</b><span class="gr t2">${esc(x.p.l)}</span><b>${plu(x.d, 'día', 'días')}</b></button>`).join('') || '<p class="t2" style="padding:10px 0">Nada por mostrar.</p>'}</section></div></div>`;
}

/* ====================== hojas: labor, cierre, atraso, cambios, señal ====================== */
const cabeza = (t, s) => `<div class="cab2"><div class="gr"><h2 class="n">${t}</h2>${s ? `<p class="t2" style="margin-top:4px">${s}</p>` : ''}</div><button class="x" data-a="cierra" aria-label="Cerrar">×</button></div>`;
function hLabor(){
  const P = PF.L.filter(p => p.l === S.lab), con = P.filter(p => p.a != null && p.b != null && p.a !== p.b).map(p => ({ p, a: Math.min(p.a, p.b), b: Math.max(p.a, p.b) })).sort((x, y) => x.a - y.a);
  const sel = P.find(p => p.n === S.pfSel) || P.slice().sort((x, y) => orden.indexOf(x.e) - orden.indexOf(y.e) || y.n - x.n)[0], N = NIV.find(n => n[0] === (P[0] || {}).nv);
  /* tramos cubiertos y lo que falta entre ellos */
  const U = []; con.forEach(c => { const u = U[U.length - 1]; if(u && c.a <= u[1] + .05) u[1] = Math.max(u[1], c.b); else U.push([c.a, c.b]); });
  const H = U.slice(1).map((u, i) => [U[i][1], u[0]]).filter(h => h[1] - h[0] >= .3), mt = U.reduce((s, u) => s + u[1] - u[0], 0), m2 = P.reduce((s, p) => s + (p.m2 || 0), 0), g = H.slice().sort((x, y) => y[1] - y[0] - x[1] + x[0])[0];
  let regla = '';
  if(con.length){ const A = U[0][0], B = U[U.length - 1][1], W = Math.max(B - A, 1), x = v => (v - A) / W * 100;
    regla = `<p class="t2">Cada bloque es un protocolo, a escala según su PK. Tócalo para verlo.</p><div class="regla"><div></div>${con.map(c => `<button data-a="pfl" data-v="${esc(c.p.n)}" aria-pressed="${sel.n === c.p.n}" aria-label="PF-${esc(c.p.n)}, ${EST[c.p.e][0]}" style="left:${x(c.a)}%;width:${(c.b - c.a) / W * 100}%;background:var(--${c.p.e}L)"></button>`).join('')}${g && x(g[1]) - x(g[0]) > 14 ? `<b class="n" style="position:absolute;top:40px;left:${x(g[0])}%;width:${x(g[1]) - x(g[0])}%;text-align:center;color:#fff;font-size:22px">${f(g[1] - g[0], 1)} m</b>` : ''}<em style="left:0">PK ${f(A)}</em><em style="right:0">PK ${f(B)}</em></div>`; }
  const Y = ['o','v','i'].flatMap(k => sel[k].map(y => [k, y]));
  return cabeza(esc(S.lab), N ? N[1] : '') + `<div class="nums"><div><b class="n">${P.length}</b>${P.length === 1 ? 'protocolo' : 'protocolos'}</div>${mt ? `<div><b class="n">${f(mt, 1)} m</b>con PF</div>` : ''}${m2 ? `<div><b class="n">${Math.round(m2).toLocaleString('es-CL')} m²</b>de malla declarada</div>` : ''}</div>
  ${g ? `<h3 style="font-size:19px">${H.length === 1 ? `Quedan ${f(g[1] - g[0], 1)} m sin PF entre PK ${f(g[0])} y ${f(g[1])}` : `Hay ${H.length} tramos sin PF. El mayor es de ${f(g[1] - g[0], 1)} m, entre PK ${f(g[0])} y ${f(g[1])}`}</h3>` : '<div style="height:14px"></div>'}${regla}
  <section class="fch"><div style="display:flex;align-items:baseline;gap:12px"><h3 class="n gr">PF-${esc(sel.n)}</h3><b style="color:var(--${sel.e})">${EST[sel.e][0]}</b></div><p class="t2">${pk(sel)}${sel.a != null && sel.b != null ? `, avance de ${f(Math.abs(sel.b - sel.a))} m` : ''}${sel.e !== 'C' && dias(sel) != null ? `. Lleva ${plu(dias(sel), 'día', 'días')} abierto` : ''}</p>${Y.length ? `<ul>${Y.map(([k, y]) => `<li><b style="color:var(--${k})">${esc(y[0])}</b>${y[1] ? ': ' + esc(y[1]) : ''}</li>`).join('')}</ul>` : `<p style="margin-top:8px">${esc(res(sel))}</p>`}</section>
  <div class="fil" style="margin-top:14px"><button class="bn" data-a="revisa" data-v="${esc(sel.id)}" ${sel.e === 'C' ? 'hidden' : ''}>Abrir en Control PF</button><button class="bs" data-a="ubica" data-v="${esc(S.lab)}">${P[0] && lugarDe(S.lab, P, P[0].nv) ? 'Corregir su lugar en el plano' : 'Ubicar en el plano'}</button></div>
  ${P.length > 1 ? `<h3>Todos sus protocolos</h3>${P.slice().sort((x, y) => orden.indexOf(x.e) - orden.indexOf(y.e) || y.n - x.n).map(p => `<button class="mot" style="min-height:44px;border-bottom:1px solid var(--linea)" data-a="pfl" data-v="${esc(p.n)}"><span class="pt" style="background:var(--${p.e})"></span><b class="n" style="font-size:18px">PF-${esc(p.n)}</b><span class="gr t2">${pk(p)}</span><span>${EST[p.e][0]}</span></button>`).join('')}` : ''}`;
}
function hCierre(){
  const r = turno(), s = BIT.turnoActual(), li = (t, ok) => `<div class="fila" style="overflow-wrap:anywhere"><span class="chk ${ok ? 'si' : ''}">✓</span><span>${esc(t.descripcion)}${t.observacion ? `<small>${esc(t.observacion)}</small>` : ''}</span></div>`;
  return cabeza('Cerrar el turno ' + BIT.nomTurno(s.turno).toLowerCase(), `${plu(r.listas.length, 'tarea lista', 'tareas listas')} y ${plu(r.abiertas.length, 'pendiente', 'pendientes')}`) + `<h3>Van al reporte de cambio de turno</h3>${r.listas.map(t => li(t, 1)).join('') || '<p class="t2">Ninguna tarea está lista todavía. Márcalas en la bitácora.</p>'}<h3>Quedan para el turno siguiente</h3>${r.abiertas.map(t => li(t)).join('') || '<p class="t2">No queda nada pendiente.</p>'}
  <button class="bn" style="width:100%;min-height:56px;margin-top:20px;font-size:18px" data-a="armar">Armar el cambio de turno</button><p class="ch t2" style="margin-top:10px">Se abre el reporte con las tareas listas ya escritas en “Otros hitos”. Lo pendiente pasa solo.</p>`;
}
function hAtraso(){ const V = viejos(), m = V.length ? V[0].d || 1 : 1; return cabeza(V.length ? `El PF-${esc(V[0].p.n)} lleva ${plu(V[0].d, 'día', 'días')} abierto` : 'No hay protocolos abiertos', 'Los que llevan más tiempo en curso, contados desde que se crearon') + V.slice(0, 20).map((x, i) => `<button data-a="pf" data-v="${esc(x.p.n)}" style="display:block;width:100%;padding:12px 0;border-bottom:1px solid var(--linea)"><span style="display:flex;align-items:baseline;gap:9px"><b class="n" style="font-size:20px">PF-${esc(x.p.n)}</b><span class="gr t2">${esc(x.p.l)}</span><b class="n" style="font-size:22px">${plu(x.d, 'día', 'días')}</b></span><span class="barra" style="display:block"><i style="width:${x.d / m * 100}%;background:${x.d >= 20 ? 'var(--nar)' : 'var(--C)'}"></i></span><span class="ch" style="font-weight:600;color:var(--${x.p.e})">${esc(x.p.e === 'k' ? 'Sin errores' : EST[x.p.e][0] + (res(x.p) ? '. ' + (x.p.o[0] || x.p.v[0] || x.p.i[0] || [''])[0] : ''))}</span></button>`).join(''); }
function hCambios(){
  const c = PF.cambios; if(!c) return cabeza('Qué cambió', PF.excel ? `Excel en uso: ${esc(PF.excel.nombre)}, ${cuando(PF.excel.cuando)}` : '') + '<p>Ya quedó guardado el resultado de este Excel. Cuando cargues el siguiente, aquí verás qué se corrigió, qué tiene error nuevo y qué sigue igual.</p><button class="bn" style="margin-top:16px" data-a="ir" data-v="arch">Cargar un Excel</button>';
  const R = [['corregidos','k','Corregidos','Ya no tienen error'],['nuevosErr','o','Con error nuevo','Antes no lo tenían'],['igual','v','Siguen igual','Todavía por corregir'],['nuevos','i','PF nuevos','No estaban en el Excel anterior'],['completados','C','Completados','Terminaron su recorrido en Dalux']];
  return cabeza(`Desde el Excel ${PF.cambiosDesde && PF.excel && PF.cambiosDesde !== PF.excel.cuando ? cuando(PF.cambiosDesde) : 'anterior'} ${c.corregidos.length === 1 ? 'se corrigió 1' : 'se corrigieron ' + c.corregidos.length}`, 'Comparación entre los dos últimos archivos') + R.map(r => `<div class="cmb"><b class="n" style="color:var(--${r[1]})">${c[r[0]].length}</b><div class="gr"><b style="font-size:18px">${r[2]}</b><span class="ln">${r[3]}</span>${c[r[0]].length ? `<div class="fil" style="margin-top:8px">${c[r[0]].slice(0, 12).map(n => `<button data-a="pf" data-v="${esc(n)}">PF-${esc(n)}</button>`).join('')}${c[r[0]].length > 12 ? `<span class="ch t2" style="align-self:center">y ${c[r[0]].length - 12} más</span>` : ''}</div>` : ''}</div></div>`).join('');
}
function hSenal(){
  const on = navigator.onLine, q = [[colas.dt, 'cambio en los DT', 'cambios en los DT'], [colas.cam, 'registro de caminata interna', 'registros de caminata interna'], [colas.rep, 'reporte', 'reportes'], [BIT.cuantos(), 'anotación de la bitácora', 'anotaciones de la bitácora']].filter(x => x[0]);
  const U = [['Bitácora del turno','Se guarda y sube después','bitacora-turno.html'],['DT internos y caminatas','Se guarda y sube después','dt.html'],['Reportes','El PDF se arma en el equipo','reporte-diario.html'],['Plano de cada nivel','Última versión bajada','v2/p-produccion.webp']];
  return cabeza(on ? 'Tienes señal' : 'Estás sin señal, puedes seguir trabajando', q.length ? 'Lo que falta por subir está guardado en este equipo' : 'No tienes nada por subir') + (q.length ? `<section class="fch" style="margin:0 0 6px"><b style="font-size:18px">${on ? 'Falta por subir' : 'Se sube al volver la señal'}</b>${q.map(x => `<div class="t2" style="margin-top:4px">${plu(x[0], x[1], x[2])}</div>`).join('')}</section>` : '') + `<h3>Qué puedes usar sin señal</h3>${U.map(u => `<div class="fila"><span class="gr"><b>${u[0]}</b><small>${hayCache[u[2]] ? u[1] : 'Ábrelo una vez con señal para dejarlo guardado'}</small></span><b style="color:var(--${hayCache[u[2]] ? 'k' : 'v'})">${hayCache[u[2]] ? 'Disponible' : 'Falta bajar'}</b></div>`).join('')}<div class="fila"><span class="gr"><b>Control PF y malla</b><small>Necesitan conexión para guardar</small></span><b style="color:var(--v)">Con señal</b></div>`;
}
const hCuenta = () => cabeza(esc(nombre || 'Mi cuenta'), esc(SB.ses ? SB.ses.email : '')) + (contrato ? `<p>${esc(contrato.codigo)}</p>` : '') + `<div class="fil" style="margin-top:16px"><a class="bs" href="app-inicio.html?clasica" style="text-decoration:none">Volver al Inicio anterior</a><button class="bs" data-a="salir">Cerrar sesión</button></div>${VER ? `<p class="ch t2" style="margin-top:14px">Versión ${esc(VER)}</p>` : ""}`;
const hLista = () => cabeza(EST[S.li][0], plu(de(S.li).length, 'protocolo', 'protocolos')) + de(S.li).map(fPF).join('');
const HOJAS = { labor:hLabor, cierre:hCierre, atraso:hAtraso, cambios:hCambios, senal:hSenal, cuenta:hCuenta, lista:hLista };

/* ====================== pintar ====================== */
function pinta(){
  const m = ancho.matches, a = document.activeElement, dentro = a && app.contains(a), foco = dentro && a.id === 'q' ? 'q' : dentro && a.name === 't' ? 't' : '', txt = foco === 't' ? a.value : '', cur = foco ? a.selectionStart : 0, sc = [...app.querySelectorAll('.sc,.panel')].map(e => e.scrollTop), an = pinta.k === S.v + m;
  const borr = app.querySelector('[name=t]'), tx = borr ? borr.value : '';
  document.body.classList.toggle('mapa', m); app.innerHTML = m ? computador() : celular();
  if(an) [...app.querySelectorAll('.sc,.panel')].forEach((e, i) => { e.scrollTop = sc[i] || 0; }); pinta.k = S.v + m;
  const n = app.querySelector('[name=t]'); if(n && tx) n.value = tx;
  const e = foco === 'q' ? $('q') : foco === 't' ? n : null; if(e){ e.focus({ preventScroll:true }); try { e.setSelectionRange(cur, cur); } catch(x){} }
  acomoda(); pintaHoja();
}
function pintaHoja(){
  const ok = HOJAS[S.hoja] && (!/labor|atraso|cambios|lista/.test(S.hoja) || (PF && PF.L)), v = capa.firstElementChild;
  if(!ok){ capa.innerHTML = ''; document.body.style.overflow = ''; return; }
  const an = /cierre|atraso|cambios|senal|cuenta|lista/.test(S.hoja) ? ' an' : '', mismo = v && v.dataset.h === S.hoja + S.lab, y = mismo ? v.firstElementChild.scrollTop : 0;
  capa.innerHTML = `<div class="velo" data-h="${esc(S.hoja + S.lab)}"><section class="hoja${an}" role="dialog" aria-modal="true" tabindex="-1">${HOJAS[S.hoja]()}</section></div>`;
  document.body.style.overflow = 'hidden'; const h = capa.querySelector('.hoja'); h.scrollTop = y; if(!mismo) h.focus({ preventScroll:true });
}
/* Cada pantalla queda en el historial, para que "atrás" funcione en el teléfono */
const foto = () => ({ v:S.v, hoja:S.hoja, lab:S.lab, est:S.est, pfSel:S.pfSel });
function ve(ch, reemplaza){ const v0 = S.v; Object.assign(S, ch); if(!reemplaza) history.pushState(foto(), ''); pinta(); if(S.v !== v0 && !ancho.matches) scrollTo(0, 0); }
addEventListener('popstate', e => { if($('marco')){ history.pushState(Object.assign(foto(), { marco:1 }), ''); cierraMarco(); return; } Object.assign(S, { v:'ini', hoja:'', lab:null }, e.state || {}, { hoja:'', lab:null }); pinta(); });

/* ====================== abrir una herramienta o un reporte ====================== */
function abre(u, t, alListo){
  if($('marco')) return; const piel = PIEL.test(u), d = document.createElement('div'); d.id = 'marco'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-label', t);
  d.innerHTML = `<div class="mb"><button data-a="cierraMarco">‹ Inicio</button><b class="n">${esc(t)}</b><span class="mc"></span></div><div class="mm" role="status" hidden></div><iframe title="${esc(t)}" src="${esc(u)}"${piel ? ' style="opacity:0"' : ''}></iframe>`;
  document.body.appendChild(d); document.body.style.overflow = 'hidden'; history.pushState(Object.assign(foto(), { marco:1 }), '');
  const fr = d.querySelector('iframe'); let viste = null;
  /* El reporte es el archivo de siempre: solo se le agrega el diseño nuevo en pantalla. Si no carga, se ve como antes. */
  const ropa = () => viste = viste || new Promise(si => { const D = fr.contentDocument, l = D.createElement('link'), j = D.createElement('script'), ya = () => { fr.style.opacity = 1; si(); }; l.rel = 'stylesheet'; l.href = 'v2/' + (/^control-pf/.test(u) ? 'controlpf' : 'reporte') + '.css' + (VER ? '?v=' + VER : ''); j.src = l.href.replace('.css', '.js'); j.dataset.uid = SB.ses.uid; j.dataset.pag = u.split('#')[0]; D.head.appendChild(l); l.onload = l.onerror = () => { j.onload = j.onerror = () => { const c = fr.contentWindow.QCDV2; if(c && d.isConnected) d.querySelector('.mc').textContent = c.codigo || ''; ya(); }; D.body.appendChild(j); }; setTimeout(ya, 5000); });
  fr.addEventListener('load', async () => { try { const p = fr.contentWindow.location.pathname; if(/\/(app-inicio|home|index|inicio-v2)(\.html)?$/.test(p) || p === '/'){ cierraMarco(true); return; } if(piel && p.endsWith(u.split('#')[0].replace('.html', '')) || piel && p.endsWith(u.split('#')[0])) await ropa(); else fr.style.opacity = 1; } catch(e){ fr.style.opacity = 1; return; } if(alListo){ const g = alListo; alListo = null; g(fr, d.querySelector('.mm')); } });
  if(piel) setTimeout(() => { fr.style.opacity = 1; }, 12000);
}
/* Antes de salir se guarda el borrador; si no se pudo, se pregunta */
async function guardaMarco(){ const d = $('marco'); let c; try { c = d.querySelector('iframe').contentWindow.QCDV2; } catch(e){} if(!c || !c.guarda) return true; return Promise.race([c.guarda().catch(() => false), espera(2500).then(() => false)]); }
async function cierraMarco(ya){
  const d = $('marco'); if(!d || d._sale) return; d._sale = 1;
  if(!ya && !(await guardaMarco()) && !confirm('No se pudo guardar el borrador en este equipo. Si sales ahora, se pierde lo escrito. ¿Salir igual?')){ d._sale = 0; return; }
  d.remove(); document.body.style.overflow = S.hoja ? 'hidden' : ''; if(history.state && history.state.marco) history.replaceState(foto(), ''); carga2();
}
const espera = ms => new Promise(r => setTimeout(r, ms));
/* Pone los archivos elegidos en los mismos campos que tiene la herramienta */
function conArchivos(c, E){
  const nom = Object.keys(E); abre(c.u, c.t, async (fr, m) => {
    m.hidden = false; m.textContent = 'Cargando ' + nom.map(k => E[k].name).join(' y ');
    for(const k of nom){ let ok = false;
      for(let i = 0; i < 150 && !ok; i++){ try { const w = fr.contentWindow, e = w.document.getElementById(k); if(e && w.document.readyState === 'complete' && (!c.pf || (w.PF && w.PF.listo()))){ await espera(250); const dt = new DataTransfer(); dt.items.add(E[k]); e.files = dt.files; e.dispatchEvent(new w.Event('change', { bubbles:true })); ok = true; } } catch(x){ break; } if(!ok) await espera(200); if(!fr.isConnected) return; }
      if(!ok){ m.textContent = 'No se pudo pasar el archivo. Elígelo aquí mismo, en la herramienta.'; await espera(6000); m.hidden = true; return; }
      await espera(600); }
    m.hidden = true;
  });
}

/* ====================== acciones ====================== */
const LLENO = 'El teléfono no tiene espacio para guardar. Libera espacio y reintenta.';
const abrePF = n => { const p = PF.L.find(x => x.n === n); if(!p) return avisa('El PF-' + n + ' no está en el Excel en uso.'); S.q = ''; if(p.nv && p.nv !== S.niv){ S.niv = p.nv; Z.z = 0; } ve({ hoja:'labor', lab:p.l, pfSel:n }); };
const A = {
  dt: v => { location.href = 'dt.html' + (v || ''); },
  ir: v => { S.ubi = ''; ve({ v, hoja:'' }); if(v === 'pla') Z.z = 0, acomoda(); },
  hoja: v => { if(v === 'senal') mirarCache(); ve({ hoja:v }); },
  lista: v => ve({ hoja:'lista', li:v }),
  cierra: () => { ve({ hoja:'', lab:null }, true); history.replaceState(foto(), ''); },
  niv: v => { S.niv = v; Z.z = 0; pinta(); }, fam: v => { S.fam = S.fam === +v ? -1 : +v; pinta(); }, est: v => { S.est = S.est === v ? '' : v; pinta(); }, fil: v => { S.fil = v; pinta(); }, zoom: v => acerca(+v > 0 ? 1.5 : 1 / 1.5),
  lab: v => ve({ hoja:'labor', lab:v, pfSel:'' }), pf: abrePF, pfl: v => { S.pfSel = v; pintaHoja(); },
  abre: (v, b) => abre(b.dataset.u, b.dataset.t), cierraMarco: () => cierraMarco(),
  revisa: id => abre('control-pf.html', 'Control PF', async fr => { for(let i = 0; i < 150; i++){ try { const w = fr.contentWindow; if(w.PF && w.PF.listo()){ if(w.PF.abrirPF) w.PF.abrirPF(id); return; } } catch(e){ return; } await espera(200); } }),
  ubica: v => { const p = PF.L.find(x => x.l === v); if(p && p.nv) S.niv = p.nv; Z.z = 0; ve({ v: ancho.matches ? 'ini' : 'pla', hoja:'', lab:null, ubi:v }); }, noubi: () => { S.ubi = ''; pinta(); },
  /* El campo vive fuera de lo que se redibuja: si la página se actualiza mientras se elige, el archivo no se pierde */
  elige: (v, b) => { const [i, j] = v.split('.'), c = CARGA[i][1][j], id = b.dataset.c, x = $('archivoV2'); x.accept = c.a.find(a => a[0] === id)[2]; x.value = ''; x.onchange = () => { const a = x.files[0]; if(!a) return; if(c.a.length === 1) return conArchivos(c, { [id]: a }); (elegidos[v] = elegidos[v] || {})[id] = a; pinta(); }; x.click(); },
  cargados: v => { const [i, j] = v.split('.'); conArchivos(CARGA[i][1][j], elegidos[v]); elegidos = {}; },
  marca: id => { const t = BIT.tareas().find(x => x.id === id), s = BIT.turnoActual(); if(!t) return; const ok = t.estado === 'LISTO' ? BIT.cambiar(id, { estado: t.observacion ? 'OBSERVACION' : 'PENDIENTE', fecha_realizado: t.observacion ? t.fecha_realizado : null, cierre_fecha:null, cierre_turno:null }) : BIT.cambiar(id, { estado:'LISTO', fecha_realizado: BIT.hoy(), cierre_fecha:s.fecha, cierre_turno:s.turno }); if(!ok) return avisa(LLENO); avisa(t.estado === 'LISTO' ? 'La tarea vuelve a pendiente' : 'Tarea lista'); pinta(); sube(); },
  salir: async (v, b) => { if(!b._s && pend()){ b._s = 1; b.textContent = 'Hay ' + plu(pend(), 'cambio', 'cambios') + ' sin subir. ¿Salir igual?'; return; } b.disabled = true; const u = SB.ses.uid; try { await Promise.race([fetch(SB_URL + '/auth/v1/logout?scope=local', { method:'POST', headers:{ apikey:SB_KEY, Authorization:'Bearer ' + SB.ses.access } }), espera(3000)]); } catch(e){} await CAJA.del('pf|' + u); await CAJA.del('res|' + u); await CAJA.del('dt|' + u); await CAJA.del('planos|' + u); almacen.del('qcd_v2_cuenta'); SB.limpiar(); location.replace(ENTRADA); },
  armar: () => { const L = turno().listas; S.hoja = ''; pinta(); abre('reporte-cambio-turno.html', 'Cambio de turno', fr => { try { fr.contentWindow.QCDV2.traer(L.map(t => ({ fecha: t.fecha_realizado || t.cierre_fecha, descripcion: t.descripcion }))); } catch(e){ avisa('No se pudieron pasar las tareas. Escríbelas en el reporte.'); } }); }
};
document.addEventListener('click', e => {
  const l = e.target.closest('#lienzo'); if(l && movio > 6 && !e.target.closest('.zoom')){ e.preventDefault(); return; }
  if(l && S.ubi && !e.target.closest('.zoom')){ const r = $('plano').getBoundingClientRect(), x = (e.clientX - r.left) / r.width * 100, y = (e.clientY - r.top) / r.height * 100, lab = S.ubi; if(x < 0 || y < 0 || x > 100 || y > 100) return; S.ubi = ''; const antes = PF.ubic; PF.ubic = Object.assign({}, antes, { [lab]: PLANOS.conDibujo(S.niv) ? { n:S.niv, m: PLANOS.aMetros(S.niv, x, y) } : { n:S.niv, x:+x.toFixed(2), y:+y.toFixed(2) } }); pinta(); PFV.ubica(lab, PF.ubic[lab], antes).then(u => { PF.ubic = u; guardaRes(); pinta(); avisa(lab + ' quedó ubicada'); }, er => { PF.ubic = antes; pinta(); avisa(er.red ? 'Sin señal: no se guardó el lugar.' : er.message); }); return; }
  if(e.target.classList.contains('velo')) return A.cierra();
  const b = e.target.closest('[data-a]'); if(b && !b.disabled){ if(b.tagName === 'A'){ if(e.ctrlKey || e.metaKey) return; e.preventDefault(); } A[b.dataset.a](b.dataset.v, b); return; }
  if(S.q && !e.target.closest('.busca')){ S.q = ''; pinta(); }
});
document.addEventListener('input', e => { if(e.target.id === 'q'){ S.q = e.target.value; $('halla').innerHTML = hallados(); } });
document.addEventListener('submit', e => { if(e.target.dataset.f !== 'tarea') return; e.preventDefault(); const i = e.target.elements.t, d = i.value.trim(), s = BIT.turnoActual(); if(!d) return i.focus(); if(!BIT.crear({ fecha_turno:s.fecha, turno:s.turno, fecha_solicitud:BIT.hoy(), descripcion:d, solicitante:null })) return avisa(LLENO); i.value = ''; pinta(); sube(); });
document.addEventListener('keydown', e => { if(e.key !== 'Escape') return; if($('marco')) return cierraMarco(); if(S.hoja) A.cierra(); else if(S.ubi) A.noubi(); else if(S.q){ S.q = ''; pinta(); } });

/* ====================== datos ====================== */
function sesionMala(e){ if(!e || e.message !== 'Sesion expirada') return false; SB.limpiar(); location.replace('login.html?volver=inicio-v2.html'); return true; }
const K = () => 'res|' + SB.ses.uid, guardaRes = () => CAJA.set(K(), PF);
async function sube(){ try { await BIT.sincronizar(); } catch(e){ if(sesionMala(e)) return; } pinta(); }
async function leeBit(){ const i = BIT.info(), b = BIT.sumarDias(BIT.hoy(), -45); try { await BIT.sincronizar(); await BIT.bajar(i && i.desde < b ? i.desde : b); } catch(e){ sesionMala(e); } }
async function leePF(){ try { const r = await PFV.lee(); PF = r; errPF = ''; if(r.L && !leePF.ya){ leePF.ya = 1; nivelInicial(); } guardaRes(); } catch(e){ if(sesionMala(e)) return; errPF = e.red ? (PF ? '' : 'Sin señal: los protocolos se ven al volver la conexión.') : 'No se pudieron leer los protocolos ahora. ' + (PF ? 'Se muestra lo último guardado.' : 'Intenta más tarde.'); if(!e.red) console.error(e); } }
function nivelInicial(){ const c = n => enCurso().filter(p => p.nv === n && p.e !== 'k').length; if(!c(S.niv)){ const m = NIV.map(n => n[0]).sort((a, b) => c(b) - c(a))[0]; if(c(m)) S.niv = m; } }
async function leeColas(){
  try { colas.cam = (JSON.parse(almacen.get('cizdt_cola_v1') || '[]')).length; } catch(e){ colas.cam = 0; }
  colas.dt = ((await CAJA.get('dtcola|' + SB.ses.uid)) || []).length;
  colas.rep = await new Promise(si => { try { const q = indexedDB.open('qcd_cola_reportes', 1); q.onupgradeneeded = () => { if(!q.result.objectStoreNames.contains('pendientes')) q.result.createObjectStore('pendientes', { keyPath:'id', autoIncrement:true }); }; q.onerror = () => si(0); q.onsuccess = () => { const d = q.result; try { const c = d.transaction('pendientes').objectStore('pendientes').count(); c.onsuccess = () => { d.close(); si(c.result || 0); }; c.onerror = () => { d.close(); si(0); }; } catch(e){ d.close(); si(0); } }; } catch(e){ si(0); } });
}
async function mirarCache(){ if(!('caches' in window)) return; for(const u of ['bitacora-turno.html','dt.html','reporte-diario.html','v2/p-produccion.webp']) hayCache[u] = !!(await caches.match(u).catch(() => 0)); if(S.hoja === 'senal') pintaHoja(); }
async function leeCuenta(){ try { const [c, a] = await Promise.all([SB.pide('v_mi_contrato?select=*&limit=1'), SB.pide('pf_accesos?select=nombre&user_id=eq.' + SB.ses.uid)]); contrato = c && c[0] || null; if(a && a[0]) nombre = a[0].nombre; almacen.set('qcd_v2_cuenta', JSON.stringify({ uid:SB.ses.uid, contrato, nombre })); } catch(e){ sesionMala(e); } }
let leyendo = null, leido = 0;
function carga2(){ return leyendo = leyendo || (async () => { await Promise.all([leeColas(), leeBorradores()]); pinta(); if(navigator.onLine){ await Promise.all([leeCuenta(), leeBit().then(pinta), leePF().then(pinta), PLANOS.trae().then(c => { if(c){ Z.z = 0; pinta(); } }, sesionMala)]); leido = Date.now(); } pinta(); })().finally(() => { leyendo = null; }); }

(async () => {
  try { sessionStorage.removeItem('qcd_clasica'); } catch(e){}
  SB.cargar(); if(!SB.ses || !SB.ses.refresh){ location.replace('login.html?volver=inicio-v2.html'); return; }
  try { const c = JSON.parse(almacen.get('qcd_v2_cuenta') || 'null'); if(c && c.uid === SB.ses.uid){ contrato = c.contrato; nombre = c.nombre; } } catch(e){}
  const hash0 = location.hash, ha = { '#reportes':'rep', '#excel':'arch', '#plano':'pla', '#bitacora':'bit' }[location.hash]; if(ha) S.v = ha; history.replaceState(foto(), '', location.pathname + location.search); await PLANOS.guardado().catch(() => 0); const g = await CAJA.get(K()); if(g){ PF = g; nivelInicial(); }
  const H = { '#pf':['control-pf.html', 'Control PF'], '#malla':['control-pf.html#malla', 'Malla'], '#piwii':['piwii.html', 'Piwii'] }[hash0]; if(H) setTimeout(() => abre(H[0], H[1]), 0);
  carga2(); ancho.addEventListener('change', () => { Z.z = 0; pinta(); });
  addEventListener('online', carga2); addEventListener('offline', () => pinta());
  document.addEventListener('visibilitychange', () => { if(!document.hidden && Date.now() - leido > 3e5 && !$('marco')) carga2(); });
  if('serviceWorker' in navigator) navigator.serviceWorker.register('service-worker.js').catch(() => {});
  if(document.fonts) document.fonts.ready.then(acomoda);
  setTimeout(() => { if(navigator.onLine) NIV.forEach(n => { if(!PLANOS.conDibujo(n[0])) new Image().src = 'v2/p-' + n[2] + '.webp'; }); }, 4000); /* quedan guardados para usarlos sin señal */
})();
})();
