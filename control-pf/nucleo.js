// Reglas exactas de revisión y creación de PF. Todo se calcula en milímetros enteros; ninguna IA interviene aquí.
const OBS_I = 'PERNOS FIBRA (1,2,3,10,11,12); PERNOS 3,5 MTS (4,5,6,7,8,9)';
const PASO = 1200; // 1,2 m entre paradas
const SN = ['SI', 'NO'];
// [clave, etiqueta, tipo, opciones, fuente]. tipo: t texto, n número, s lista
const GRUPOS = [
  ['Datos generales', [['pf', 'PF N°', 't'], ['labor', 'Labor', 't'], ['fecha', 'Fecha', 't', 0, 'Ejecución'], ['turno', 'Turno', 's', ['Día', 'Noche']],
    ['tipo', 'Tipo', 's', ['Avance', 'Término de labor']], ['dir', 'Avanza hacia', 's', ['PK mayor', 'PK menor']],
    ['pkIni', 'PK inicial', 'n', 0, 'Mensura'], ['pkFin', 'PK final', 'n', 0, 'Mensura']]],
  ['Plano y sección', [['area', 'Plano (área)', 't'], ['plano', 'Plano de fortificación', 't'], ['sec', 'Sección', 't']]],
  ['Shotcrete sobre roca', [['r_ap', 'Aplica primera capa', 's', SN], ['r_guia', 'N° de guía', 't', 0, 'Guía'], ['r_esp', 'Espesor mm', 'n', 0, 'Guía'],
    ['r_rec', 'm³ recepcionados', 'n', 0, 'Guía'], ['r_proy', 'm³ proyectados', 'n', 0, 'Guía'], ['r_fib', 'Con fibra', 's', SN, 'Guía']]],
  ['Control de pernos', [['p_def', 'Helicoidal A440-280H, 22 mm, cada 1,2 m', 's', SN], ['p_l1', 'Largo perno 1', 'n'], ['p_t1', 'Total perno 1', 'n'],
    ['p_l2', 'Largo perno 2', 't'], ['p_t2', 'Total perno 2', 'n'], ['p_fib', 'Pernos de fibra', 's', SN], ['p_fl', 'Largo fibra', 'n'], ['p_ft', 'Cantidad fibra', 'n'],
    ['p_tot', 'TOTAL (helicoidales)', 'n'], ['p_items', 'Ítems 2.0 a 2.9 en SI', 's', SN]]],
  ['Control de malla', [['m_ap', 'Lleva malla', 's', SN], ['m_tipo', 'Tipo de malla', 't'], ['m_m2', 'm² de malla', 'n'],
    ['m_inst', 'Instalación', 's', ['Gradiente a gradiente', 'Hasta piso', 'Acodamiento / acodamiento']],
    ...[0, 1, 2, 3, 4, 5].map(i => ['m_3' + i, 'Ítem 3.' + i, 's', SN])]],
  ['Shotcrete sobre malla', [['s_ap', 'Aplica sobre malla', 's', SN], ['s_guia', 'N° de guía', 't', 0, 'Guía'], ['s_esp', 'Espesor mm', 'n', 0, 'Guía'],
    ['s_rec', 'm³ recepcionados', 'n', 0, 'Guía'], ['s_proy', 'm³ proyectados', 'n', 0, 'Guía'], ['s_fib', 'Con fibra', 's', SN, 'Guía'], ['s_sec', 'Cobertura', 't']]],
];
// columnas de la lista de Dalux que no son parte del formulario
const EXTRA = [['punto', 'Punto de retención'], ['creada', 'Fecha creada'], ['av', 'Largo Avance'], ['nivel', 'Nivel'], ['estado', 'Estado']];
const nuevo = o => ({ dir: 'PK mayor', tipo: 'Avance', paradas: [], ok: {}, ...o });

// ---------- números y textos ----------
const vacio = v => v == null || String(v).trim() === '';
// "345,24" -> 345240. null = vacío, NaN = mal escrito
function mm(v) {
  if (vacio(v)) return null;
  const m = /^(\d{1,6})(?:[.,](\d{1,3}))?$/.exec(String(v).trim());
  return m ? +m[1] * 1000 + +(m[2] || '').padEnd(3, '0') : NaN;
}
function fmt(x, dec = 2) {
  if (x == null || Number.isNaN(x)) return '';
  const a = Math.abs(x), d = String(a % 1000).padStart(3, '0').replace(/0+$/, '').padEnd(dec, '0');
  return (x < 0 ? '-' : '') + Math.floor(a / 1000) + (d ? ',' + d : '');
}
const plano0 = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const norm = s => plano0(s).toUpperCase().replace(/\s+/g, ' ').trim();
const nSec = s => norm(s).replace(/^SECCION\s*/, '').replace(/[’´`‘′]/g, "'").replace(/\s/g, '');
const nLab = s => norm(s).replace(/\s*-\s*/g, '-');
const nPF = s => String(s ?? '').replace(/^\s*PF\s*-?\s*/i, '').trim();
const noAplica = v => vacio(v) || /^NO( APLICA)?$/.test(norm(v)) || norm(v) === '-';
function fecha(v) {
  const m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/.exec(String(v ?? '').trim());
  if (!m) return null;
  const d = new Date(+m[3], m[2] - 1, +m[1]);
  return d.getDate() == m[1] && d.getMonth() == m[2] - 1 ? d : null;
}
// "1-12", "1 al 12", "1,2,3" -> lista
function pernos(v) {
  const out = [];
  for (const p of String(v ?? '').replace(/\s*(al|a|-)\s*/gi, '-').split(/[,;\s]+/).filter(Boolean)) {
    const r = /^(\d{1,2})(?:-(\d{1,2}))?$/.exec(p);
    if (!r || (r[2] && +r[2] < +r[1])) return null;
    for (let i = +r[1]; i <= +(r[2] || r[1]); i++) out.push(i);
  }
  return out;
}
const planoBase = s => norm(s).replace(/\.PDF$/, '').replace(/\s/g, '').replace(/_(\d+|ANTERIOR)$/, '').replace(/^ND20S04I2/, 'ND20S04-I2');
const planoVer = s => { const m = /_(\d+)(\.PDF)?$/.exec(norm(s)); return m ? +m[1] : null; };

// ---------- tabla de planos ----------
// Patrones de labor: * = cualquier texto, ! = excepto
function calza(patron, labor) {
  const L = nLab(labor); let si = false;
  if (!L) return false;
  for (let p of String(patron || '').split(',')) {
    p = nLab(p); if (!p) continue;
    const no = p[0] === '!'; if (no) p = p.slice(1);
    const re = new RegExp('^' + p.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*') + '( .*)?$');
    if (re.test(L)) { if (no) return false; si = true; }
  }
  return si;
}
// Versiones de plano. Cada fila lleva "rige" (fecha desde la que manda esa versión) y "visto" (fecha en que se comprobó vigente).
// Entre las versiones de un mismo plano rige la de fecha más reciente que no supere f. Las que no tienen fecha son anteriores a las que sí;
// si hay varias sin fecha y ninguna comprobada, quedan todas y la revisión avisa que falta la fecha del cambio.
const fechaRige = pf => fecha(pf.x_fecha) || fecha(pf.fecha) || fecha(pf.creada);
const enInspector = pf => /INSPECTOR/.test(norm(pf.punto)); // todavía lo tiene el inspector: lo vacío está por completar
const cerrado = pf => /COMPLET|CERRAD|APROBAD/.test(norm(pf.estado)); // ya firmado en Dalux: no se revisa entero, solo contra sus vecinos
const enFirma = pf => /FIRMA/.test(norm(pf.punto));
function vigentes(tabla, f) {
  const G = new Map(), D = (rs, k) => rs.map(r => fecha(r[k])).find(Boolean) || null;
  for (const r of tabla) { const b = r.plano ? planoBase(r.plano) : '', k = norm(r.plano); if (!G.has(b)) G.set(b, new Map()); const V = G.get(b); V.has(k) ? V.get(k).push(r) : V.set(k, [r]); }
  const si = new Set();
  for (const [b, V] of G) {
    let L = [...V.values()].map(rs => ({ rs, rige: D(rs, 'rige'), visto: D(rs, 'visto') }));
    if (b) { const con = L.filter(v => v.rige && (!f || v.rige <= f)).sort((x, y) => y.rige - x.rige);
      if (con.length) L = [con[0]]; else { L = L.filter(v => !v.rige); const vi = L.filter(v => v.visto && (!f || v.visto <= f)).sort((x, y) => y.visto - x.visto); if (vi.length) L = [vi[0]]; } }
    L.forEach(v => v.rs.forEach(r => si.add(r)));
  }
  return tabla.filter(r => si.has(r));
}
function candidatas(pf, tabla) { return posibles(pf, vigentes(tabla, fechaRige(pf))); }
function posibles(pf, tabla) {
  const a = mm(pf.pkIni), b = mm(pf.pkFin);
  let c = tabla.filter(r => calza(r.labor, pf.labor) && (r.tipo === '*' || !r.tipo || (r.tipo === 'T') === (pf.tipo === 'Término de labor'))
    && !(mm(r.hasta) != null && a != null && a >= mm(r.hasta)) && !(mm(r.desde) != null && b != null && b <= mm(r.desde)));
  const del = c.filter(r => planoBase(r.plano) === planoBase(pf.plano));
  return !vacio(pf.plano) && del.length ? del : c;
}
function filaDe(pf, tabla) {
  const c = candidatas(pf, tabla), s = nSec(pf.sec);
  return c.find(r => r.sec && nSec(r.sec) === s) || (c.length === 1 && c[0].sec ? c[0] : null);
}
const MALLAS = { G: 'Gradiente a gradiente', P: 'Hasta piso', A: 'Acodamiento / acodamiento' };

// ---------- revisión ----------
const CRIT = ['pkIni', 'pkFin', 'fecha', 'sec', 'p_l1', 'p_tot', 'p_ft', 'm_m2', 'r_guia', 'r_rec', 's_guia', 's_rec'];
const critVal = (pf, k) => { const v = pf[k]; if (vacio(v)) return ''; if (k === 'fecha') return +fecha(v) || String(v); if (/guia/.test(k)) return String(v).trim(); if (k === 'sec') return nSec(v); const x = mm(v); return Number.isNaN(x) ? String(v) : x; };
const firma = pf => JSON.stringify([CRIT.map(k => critVal(pf, k)), (pf.paradas || []).map(p => [p.n, mm(p.pk)])]);

function revisar(pf, prev, next, tabla, hoy = new Date()) {
  const mal = {}; // campos con error, para pintarlos
  const R = [], ok = (e, t, d) => R.push({ e, s: 'ok', t, d }), obs = (e, t, d) => R.push({ e, s: 'obs', t, d }), na = (e, t, d) => R.push({ e, s: 'na', t, d });
  const sin = k => (pf.sin || []).includes(k); // dato que el archivo importado no traía
  const falta = (k, e, t, d) => { if (sin(k)) return R.push({ e, s: 'nd', t, d: 'No vino en el archivo.', k }); mal[k] = 1; R.push({ e, s: 'obs', t, d, vac: 1 }); };
  const verVac = (e, t, d) => { ver(e, t, d); R.at(-1).vac = 1; };
  const ver = (e, t, d, rut) => { const id = t + '|' + d; R.push({ e, s: pf.ok?.[id] ? 'visto' : 'ver', t, d, id, rut }); }, rut = (e, t, d) => ver(e, t, d, 1); // rut: confirmación de rutina, se agrupa en la revisión por lote
  const term = pf.tipo === 'Término de labor', menor = pf.dir === 'PK menor';
  const pPF = prev ? 'PF-' + (nPF(prev.pf) || '?') : '';

  // Tipeo: todo campo numérico debe leerse como número
  for (const [g, fs] of GRUPOS) for (const [k, l, t, , src] of fs) if (t === 'n')
    for (const kk of src ? [k, 'x_' + k] : [k]) if (Number.isNaN(mm(pf[kk]))) { mal[kk] = 1; obs(0, 'Número mal escrito', `${g}, ${l}: "${pf[kk]}" no es un número válido.`); }

  // Datos generales
  const f = fecha(pf.fecha), hoy0 = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate());
  if (vacio(pf.labor)) falta('labor', 0, 'Labor', 'Falta la labor.');
  if (vacio(pf.fecha)) falta('fecha', 0, 'Fecha', 'La fecha está vacía.');
  else if (!f) { mal.fecha = 1; obs(0, 'Fecha', `"${pf.fecha}" no es una fecha válida (dd-mm-aaaa).`); }
  else if (f > hoy0) { mal.fecha = 1; obs(0, 'Fecha', `${pf.fecha} es una fecha futura.`); }
  else ok(0, 'Fecha', pf.fecha);
  const fx = fecha(pf.x_fecha);
  if (!vacio(pf.x_fecha) && !fx) { mal.x_fecha = 1; obs(0, 'Fecha de ejecución', `"${pf.x_fecha}" no es una fecha válida (dd-mm-aaaa).`); }
  else if (fx && f && fx > f) ver(0, 'Fecha de ejecución', `${pf.x_fecha} es posterior a la fecha del PF (${pf.fecha}).`);
  if (vacio(pf.turno)) falta('turno', 0, 'Turno', 'Falta el turno.'); else ok(0, 'Turno', pf.turno);
  if (prev && nLab(prev.labor) && nLab(pf.labor) && nLab(prev.labor) !== nLab(pf.labor)) obs(0, 'Labor', `El ${pPF} es de ${prev.labor}, no de ${pf.labor}. Se compara solo dentro de la misma labor.`);

  // Etapa 1. PK
  const a = mm(pf.pkIni), b = mm(pf.pkFin);
  if (a != null && b != null && a === a && b === b) {
    if (term) a === b ? ok(1, 'PK de término', `Inicial y final iguales: ${fmt(a)}.`) : (mal.pkIni = mal.pkFin = 1, obs(1, 'PK de término', `En término de labor el PK inicial y el final deben ser iguales; hay ${fmt(Math.abs(b - a))} m entre ellos.`));
    else if (a > b) { mal.pkIni = mal.pkFin = 1; obs(1, 'Orden de los PK', `Van de menor a mayor: ${fmt(a)} es mayor que ${fmt(b)}.`); }
    else if (a === b) { mal.pkFin = 1; obs(1, 'Orden de los PK', 'PK inicial y final iguales en un avance. Si es término de labor, cambia el tipo.'); }
    else { ok(1, 'Orden de los PK', `Tramo de ${fmt(b - a)} m.`); if (b - a > 6000) ver(1, 'Largo del tramo', `${fmt(b - a)} m es un avance más largo que lo habitual. Puede ser un PK mal digitado.`); }
  }
  for (const [k, l] of [['pkIni', 'PK inicial'], ['pkFin', 'PK final']]) {
    const x = mm(pf[k]), s = mm(pf['x_' + k]);
    if (x == null && sin(k)) falta(k, 1, l);
    else if (x == null && s == null) verVac(1, l, 'Está vacío. Es correcto solo si todavía no hay levantamiento.');
    else if (x == null) { mal[k] = 1; obs(1, l, `Está vacío y la mensura marca ${fmt(s)}.`); }
    else if (s == null) rut(1, l + ' contra mensura', `Falta anotar el levantamiento para comparar ${fmt(x)}. No debe ser un PK proyectado.`);
    else if (x === s) ok(1, l + ' contra mensura', `${fmt(x)} en ambos.`);
    else if (x === x && s === s) { mal[k] = 1; obs(1, l + ' contra mensura', `PF ${fmt(x)}, mensura ${fmt(s)}: diferencia de ${fmt(Math.abs(x - s))} m.`); }
  }
  const emp = (x, y, k, tx, ty) => {
    if (x == null || y == null) return rut(1, 'Empalme', `No se puede comparar ${tx} con ${ty}: falta un PK.`);
    if (x !== x || y !== y) return;
    if (x === y) ok(1, 'Empalme', `${tx} y ${ty} coinciden en ${fmt(x)}.`);
    else if (Math.abs(x - y) > 500) (pf.filtro ? rut : ver)(1, 'Empalme', `${tx} es ${fmt(x)} y ${ty} es ${fmt(y)}. Hay ${fmt(Math.abs(x - y))} m entre ellos: falta cargar un PF intermedio, es otro frente o hay un PK mal digitado.`);
    else { mal[k] = 1; obs(1, 'Empalme', `${tx} es ${fmt(x)} y ${ty} es ${fmt(y)}: diferencia de ${fmt(Math.abs(x - y))} m.`); }
  };
  if (prev) menor ? emp(b, mm(prev.pkIni), 'pkFin', 'PK final', `PK inicial del ${pPF}`) : emp(a, mm(prev.pkFin), 'pkIni', 'PK inicial', `PK final del ${pPF}`);
  else rut(1, 'Empalme', 'No hay PF anterior cargado. Confirma si este es el primero de la labor.');
  if (next) menor ? emp(a, mm(next.pkFin), 'pkIni', 'PK inicial', `PK final del PF-${nPF(next.pf)}`) : emp(b, mm(next.pkIni), 'pkFin', 'PK final', `PK inicial del PF-${nPF(next.pf)}`);

  const lejos = (x, y) => x != null && y != null && Math.abs(x - y) > 500, sigue = prev && !(menor ? lejos(b, mm(prev.pkIni)) : lejos(a, mm(prev.pkFin))); // el anterior cargado empalma de verdad
  const av = mm(pf.av); if (av != null && a != null && b != null && av === av && a === a && b === b) b - a === av ? ok(1, 'Largo Avance', `${fmt(av)} m, igual a la resta de los PK.`) : obs(1, 'Largo Avance', `Dice ${fmt(av)} m y la resta de los PK da ${fmt(b - a)} m.`);

  // Etapa 2. Plano y sección
  const fr = fechaRige(pf), vig = vigentes(tabla, fr), cual = fx ? 'la fecha de ejecución' : f ? 'la fecha del PF' : fecha(pf.creada) ? `la fecha en que se creó (${pf.creada})` : 'hoy';
  const todas = tabla.filter(r => calza(r.labor, pf.labor)), cand = candidatas(pf, tabla), fila = filaDe(pf, tabla), S = nSec(pf.sec);
  const duro = r => r && r.conf !== 'r', corto = p => String(p).replace(/^.*?-(\d{6}-205MI-)/, '$1');
  // filas de otras versiones del mismo plano, para reconocer un PF hecho con una versión anterior
  const otras = posibles(pf, todas.filter(r => !vig.includes(r) && (!cand.length || cand.some(c => planoBase(c.plano) === planoBase(r.plano)))));
  const desde = r => r?.rige ? `rige desde el ${r.rige}` : r?.visto ? `vigente al ${r.visto}` : 'sin fecha registrada';
  const pregunta = r => `Según ${cual} corresponde la ${corto(r.plano)} (${desde(r)}). Si se ejecutó antes, anota la fecha de ejecución.`;
  if (vacio(pf.plano)) { // el plano se agrega al final, cuando el PF va a firma
    if (sin('plano')) falta('plano', 2, 'Plano');
    else if (enFirma(pf)) ver(2, 'Plano', 'Ya está en firma y el plano viene vacío. Complétalo, o confirma en Dalux que lo tenga.');
    else na(2, 'Plano', 'Vacío por ahora. Se agrega antes de la firma.');
  }
  else {
    const mism = tabla.filter(r => r.plano && planoBase(r.plano) === planoBase(pf.plano)), aqui = mism.filter(r => calza(r.labor, pf.labor)), hoyR = aqui.filter(r => vig.includes(r));
    if (!mism.length) ver(2, 'Plano', `${pf.plano} no está en la tabla de planos. Confírmalo en Box.`);
    else if (!aqui.length) {
      if (todas.some(r => r.plano)) { mal.plano = 1; obs(2, 'Plano', `${pf.plano} no incluye ${pf.labor} según la tabla. Corresponde ${[...new Set(todas.filter(r => r.plano && vig.includes(r)).map(r => r.plano))].join(' o ') || 'otro plano'}.`); }
      else rut(2, 'Plano', `La tabla no registra ${pf.labor} en ${pf.plano}. ${todas[0]?.nota || 'Confírmalo en el plano.'}`);
    } else if (!hoyR.length) ver(2, 'Versión del plano', `La tabla no tiene una versión de ${corto(pf.plano)} para ${cual}. La más antigua ${desde(aqui.filter(r => r.rige).sort((x, y) => fecha(x.rige) - fecha(y.rige))[0])}.`);
    else {
      const v = planoVer(pf.plano), vs = [...new Set(hoyR.map(r => planoVer(r.plano)))], vt = Math.max(...vs.map(x => x ?? -1)), rg = hoyR.find(r => planoVer(r.plano) === v) || hoyR[0];
      if (v == null) ver(2, 'Versión del plano', `${pf.plano} no indica versión.${vt >= 0 ? ` Para ${cual} corresponde la _${vt}.` : ' Confírmala en Box.'}`);
      else if (vt < 0) rut(2, 'Versión del plano', `La tabla no registra el número de versión de este plano. Confirma la _${v} en Box.`);
      else if (vs.includes(v)) vs.length > 1 ? rut(2, 'Versión del plano', `Declara la _${v}. Falta la fecha en que cambió la versión anterior para saber cuál regía.`) : ok(2, 'Versión del plano', `_${v}, ${desde(rg)}.`);
      else if (v < vt) fx ? (mal.plano = 1, obs(2, 'Versión del plano', `Declara la _${v} y en la fecha de ejecución ya regía la _${vt} (${desde(rg)}).`)) : ver(2, 'Versión del plano', `Declara la _${v}. ${pregunta(rg)}`);
      else ver(2, 'Versión del plano', `Declara la _${v}, y para ${cual} la tabla indica la _${vt}. Si la _${v} ya regía, agrégala en Planos.`);
    }
  }
  const secs = [...new Set(cand.filter(r => r.sec).map(r => r.sec))];
  if (!S) falta('sec', 2, 'Sección', 'Falta la sección.' + (secs.length ? ` La tabla indica ${secs.join(' o ')}.` : ''));
  else if (!secs.length) rut(2, 'Sección', `La tabla no tiene sección registrada para ${pf.labor || 'esta labor'}. Confirma ${pf.sec} en el plano.`);
  else if (!secs.some(s => nSec(s) === S)) {
    const d = `Declara ${pf.sec} y para ${term ? 'término de labor' : 'avance'} corresponde ${secs.join(' o ')}.`, w = !fx && otras.find(r => nSec(r.sec) === S);
    if (w) ver(2, 'Sección', `${pf.sec} es de otra versión (${corto(w.plano)}). ${pregunta(cand[0])}`);
    else if (cand.some(r => r.sec && duro(r))) { mal.sec = 1; obs(2, 'Sección', d); } else ver(2, 'Sección', d + ' Esa fila de la tabla está por verificar.');
  } else if (secs.length > 1) rut(2, 'Sección', `${pf.sec} es posible, pero esta labor tiene ${secs.join(' y ')}. ${fila?.nota || 'Confirma en el plano según el PK.'}`);
  else duro(fila) ? ok(2, 'Sección', `${pf.sec} corresponde a la labor.`) : rut(2, 'Sección', `${pf.sec} coincide con la tabla, pero esa fila está por verificar.`);
  // Compara un dato con lo que pide el plano en la versión que regía. juzga devuelve true si coincide
  const alt = fila ? cand.filter(r => nSec(r.sec) === nSec(fila.sec) && planoBase(r.plano) === planoBase(fila.plano)) : [], ant = fila ? otras.filter(r => nSec(r.sec) === nSec(fila.sec)) : [];
  const conPlano = (e, k, t, x, c, uni, donde = '', marca = () => mal[k] = 1) => {
    const V = [...new Set(alt.map(r => mm(r[c])).filter(y => y != null))]; if (!V.length || x !== x) return;
    const q = y => fmt(y, 0) + uni, d = `${donde || 'PF'} ${x == null ? 'vacío' : q(x)}, sección ${fila.sec} pide ${V.map(q).join(' o ')}.`;
    if (V.includes(x)) return V.length === 1 ? ok(e, t, d) : rut(e, t, `${donde || 'PF'} ${q(x)}. Según la versión, la sección ${fila.sec} pide ${V.map(q).join(' o ')}: falta la fecha del cambio en Planos.`);
    const w = !fx && ant.find(r => mm(r[c]) === x);
    if (w) return ver(e, t, `${donde || 'PF'} ${q(x)}, que es lo que pedía ${/_ANTERIOR$/i.test(w.plano) ? 'una versión anterior' : 'la ' + corto(w.plano)}. ${pregunta(fila)}`);
    if (duro(fila)) { marca(); obs(e, t, d); } else ver(e, t, d + ' Dato por verificar en el plano.');
  };

  // Etapas 3 y 6. Shotcrete contra la guía
  const shot = (e, p, n) => {
    const ap = pf[p + '_ap'];
    const G = String(pf[p + '_guia'] ?? '').trim();
    if (G) { const N = G.match(/\d+/g) || [];
      if (N.some(x => x.length !== 6) || !N.length) { mal[p + '_guia'] = 1; ver(e, 'N° de guía', `"${G}": las guías tienen 6 dígitos. Revisa si falta o sobra alguno.`); }
      if (/[\/\-,;]$/.test(G)) { mal[p + '_guia'] = 1; obs(e, 'N° de guía', `Dice "${G}" y termina en signo. Falta la otra guía o sobra el signo.`); } }
    if (vacio(ap) && sin(p + '_ap') && p === 's' && !sin('s_guia') && pf.m_ap === 'SI') return falta('s_guia', e, n, 'Lleva malla y no tiene guía de shotcrete sobre malla.');
    if (vacio(ap)) return sin(p + '_ap') ? falta(p + '_ap', e, n) : ver(e, n, 'Indica si aplica o no.');
    if (ap === 'NO') return p === 's' && pf.m_ap === 'SI' ? ver(e, n, 'Lleva malla pero no shotcrete sobre malla. Confirma que falte por hacer.') : na(e, n, 'No aplica.');
    const g = pf[p + '_guia'], xg = pf['x_' + p + '_guia'];
    if (vacio(g)) falta(p + '_guia', e, 'N° de guía', 'Falta el número de guía.');
    if (vacio(xg)) rut(e, 'Guía adjunta', 'Anota los datos de la guía adjunta para compararlos. Si no está adjunta, es observación.');
    else if (!vacio(g)) String(g).trim() === String(xg).trim() ? ok(e, 'N° de guía', `${g} coincide con la adjunta.`) : (mal[p + '_guia'] = 1, obs(e, 'N° de guía', `PF ${g}, guía adjunta ${xg}.`));
    for (const [k, l, u] of [['_esp', 'Espesor', ' mm'], ['_rec', 'm³ recepcionados', ''], ['_proy', 'm³ proyectados', '']]) {
      const x = mm(pf[p + k]), y = mm(pf['x_' + p + k]);
      if (x == null) { falta(p + k, e, l, 'Está vacío.'); continue; }
      if (y == null || x !== x || y !== y) continue; // si la guía no lo trae, se omite
      x === y ? ok(e, l, `${fmt(x, 0)}${u}, igual que la guía.`) : (mal[p + k] = 1, obs(e, l, `PF ${fmt(x, 0)}${u}, guía ${fmt(y, 0)}${u}.`));
    }
    const fb = pf[p + '_fib'], xf = pf['x_' + p + '_fib'];
    if (vacio(fb)) falta(p + '_fib', e, 'Fibra', 'Falta indicar si lleva fibra.'); else if (!vacio(xf)) fb === xf ? ok(e, 'Fibra', `${fb}, igual que la guía.`) : (mal[p + '_fib'] = 1, obs(e, 'Fibra', `PF ${fb}, guía ${xf}.`));
    const r = mm(pf[p + '_rec']), q = mm(pf[p + '_proy']);
    if (r != null && q > r) ver(e, 'm³ proyectados', `${fmt(q, 0)} m³ proyectados es más que los ${fmt(r, 0)} recepcionados.`);
    if (p === 's' && fila && true) if (!vacio(pf.s_esp)) conPlano(e, 's_esp', 'Espesor según plano', mm(pf.s_esp), 'esp', ' mm');
  };
  shot(3, 'r', 'Shotcrete sobre roca');

  // Etapa 4. Pernos
  const P = pf.paradas || [], fib = pf.p_fib === 'SI', secI = S === 'I' && (!fila || fila.fibra);
  const l1 = mm(pf.p_l1), t1 = mm(pf.p_t1), t2 = vacio(pf.p_l2) ? mm(pf.p_t2) ?? 0 : noAplica(pf.p_l2) ? 0 : mm(pf.p_t2), tot = mm(pf.p_tot), ft = fib ? mm(pf.p_ft) : 0;
  if (pf.p_def === 'NO') ver(4, 'Tipo de perno', 'No es el helicoidal A440-280H de 22 mm cada 1,2 m que viene por defecto.');
  if (pf.p_items === 'NO') ver(4, 'Ítems 2.0 a 2.9', 'Hay alguno que no está en SI.');
  if (l1 == null) falta('p_l1', 4, 'Largo perno 1', 'Está vacío.');
  else if (alt.some(r => mm(r.l1) != null)) conPlano(4, 'p_l1', 'Largo perno 1', l1, 'l1', ' m');
  else rut(4, 'Largo perno 1', `Confirma ${fmt(l1, 0)} m en el plano: la tabla de planos no trae ese dato para esta labor.`);
  if (secI) {
    if (!noAplica(pf.p_l2)) { mal.p_l2 = 1; obs(4, 'Largo perno 2', 'En sección I va "no aplica": los de fibra tienen su propio ítem.'); }
    if (!fib) { if (sin('p_fib')) falta('p_fib', 4, 'Pernos de fibra'); else mal.p_fib = 1, obs(4, 'Pernos de fibra', 'En sección I el ítem de pernos de fibra va en SI, 2,5 m.'); }
    else mm(pf.p_fl) === 2500 ? ok(4, 'Largo fibra', '2,5 m.') : vacio(pf.p_fl) && sin('p_fl') ? falta('p_fl', 4, 'Largo fibra') : (mal.p_fl = 1, obs(4, 'Largo fibra', `Debe ser 2,5 m${vacio(pf.p_fl) ? ' y está vacío' : ', no ' + pf.p_fl}.`));
  } else {
    if (fib && vacio(pf.sec) && sin('sec')) falta('sec', 4, 'Pernos de fibra según sección'); else if (fib) ver(4, 'Pernos de fibra', `Marca pernos de fibra en sección ${pf.sec || 'sin indicar'}. En la tabla solo la sección I los lleva.`);
    if (fila && mm(fila.l2) != null) vacio(pf.p_l2) && sin('p_l2') ? falta('p_l2', 4, 'Largo perno 2') : conPlano(4, 'p_l2', 'Largo perno 2', noAplica(pf.p_l2) ? null : mm(pf.p_l2), 'l2', ' m');
  }
  if (t1 != null && t2 != null && tot != null && t1 === t1 && t2 === t2 && tot === tot)
    t1 + t2 === tot ? ok(4, 'TOTAL', `${fmt(tot, 0)} helicoidales.`) : (mal.p_tot = 1, obs(4, 'TOTAL', `Los helicoidales suman ${fmt(t1 + t2, 0)} y el TOTAL dice ${fmt(tot, 0)}.`));
  else if (tot == null) falta('p_tot', 4, 'TOTAL', 'Está vacío.');
  else if (sin('p_t1') || sin('p_t2')) falta(sin('p_t1') ? 'p_t1' : 'p_t2', 4, 'Total por largo');
  else if (t1 == null || t2 == null) ver(4, 'TOTAL', 'Falta el total de perno 1 o de perno 2 para sumar.');
  const mp = P.map(() => ({}));
  // Sin el detalle de paradas (lista de Dalux) se comprueba que los pernos alcancen para paradas completas
  if (!P.length && sin('paradas') && !sin('p_t1')) {
    const h1 = t1 || 0, h2 = mm(pf.p_t2) || 0, fb = mm(pf.p_ft) || 0, Q = (h1 + h2 + fb) / 1000, d = [h1 && fmt(h1, 0) + ' de largo 1', h2 && fmt(h2, 0) + ' de largo 2', fb && fmt(fb, 0) + ' de fibra'].filter(Boolean).join(' y ');
    const ns = L => [...new Set(L.filter(r => !S || !r.sec || nSec(r.sec) === S).map(r => +r.n).filter(Boolean))], N = ns(cand), la = a != null && b != null ? b - a : null, c0 = la == null ? 0 : Math.floor(la / PASO);
    const cabe = n => term ? Q === n : Q % n === 0 && (la == null || Q / n === c0 || Q / n === c0 + 1), si = N.find(cabe), mu = N.find(n => Q % n === 0);
    if (!Q) falta('p_t1', 4, 'Total de pernos', 'No tiene pernos anotados.');
    else if (!N.length) rut(4, 'Pernos por parada', `Son ${Q} pernos. La tabla de planos no trae cuántos van por parada en esta labor.`);
    else if (si) ok(4, 'Pernos por parada', term ? `${Q} pernos de frente.` : `${Q} pernos: ${Q / si} paradas de ${si}.`);
    else if (term) ver(4, 'Pernos de frente', `Tiene ${Q} y el plano pide ${N.join(' o ')}.`);
    else if (mu) ver(4, 'Pernos por parada', `${Q} pernos son ${Q / mu} paradas de ${mu}, pero en ${fmt(la)} m caben ${c0} o ${c0 + 1}.`);
    else ver(4, 'Pernos por parada', `Tiene ${Q} pernos (${d}) y no alcanza para paradas completas de ${N.join(' o ')}.${ns(otras).some(cabe) ? ' Sí calza con otra versión del plano.' : ''}`);
    if (!h1 && h2) ver(4, 'Largo 1 y Largo 2', `Largo 1 está en 0 y los ${fmt(h2, 0)} helicoidales quedaron en Largo 2. Lo normal es partir por Largo 1.`);
  }
  if (!P.length) falta('paradas', 4, 'Detalle de pernos', 'Está vacío.' + (tot ? ` Declara un total de ${fmt(tot, 0)}.` : ''));
  else {
    let suma = 0, leido = true;
    P.forEach((p, i) => {
      const L = pernos(p.b), q = p.n || i + 1;
      if (vacio(p.b) && sin('p_b')) { leido = false; if (!i) falta('p_b', 4, 'N° de pernos por parada'); return; }
      if (!L || !L.length) { leido = false; mp[i].b = 1; obs(4, 'Parada ' + q, L ? 'No tiene N° de pernos marcados.' : `"${p.b}" no se entiende como lista de pernos.`); if (L) R.at(-1).vac = 1; return; }
      suma += L.length;
      if (new Set(L).size !== L.length) { mp[i].b = 1; obs(4, 'Parada ' + q, 'Tiene un N° de perno repetido.'); }
      const N = alt.map(r => +r.n).filter(Boolean);
      if (N.length && !N.includes(L.length)) conPlano(4, '', 'Parada ' + q, L.length * 1000, 'n', '', 'Tiene pernos:', () => mp[i].b = 1);
      else if (N.length && Math.max(...L) > L.length) { mp[i].b = 1; obs(4, 'Parada ' + q, `Marca el perno ${Math.max(...L)} y la sección tiene ${L.length}.`); }
    });
    if (leido && tot != null && tot === tot && ft != null && ft === ft) {
      const dec = (tot + ft) / 1000;
      suma === dec ? ok(4, 'Total contra detalle', `${suma} pernos en ${P.length} paradas.`) : (mal.p_tot = 1, obs(4, 'Total contra detalle', `Declara ${dec} pernos${fib ? ` (${fmt(tot, 0)} helicoidales y ${fmt(ft, 0)} de fibra)` : ''} y el detalle suma ${suma}.`));
      if (secI && fib && suma === dec && tot !== ft) { mal.p_ft = 1; obs(4, 'Fibra y helicoidales', `En sección I son 6 y 6 por parada: deben ser ${suma / 2} y ${suma / 2}, no ${fmt(tot, 0)} y ${fmt(ft, 0)}.`); }
    } else if (fib && ft == null) falta('p_ft', 4, 'Cantidad fibra', 'Está vacía.');
    if (secI && sin('p_o') && P.every(p => vacio(p.o))) falta('p_o', 4, 'Observación obligatoria');
    else if (secI) {
      const mala = P.filter(p => norm(p.o).replace(/\s/g, '').replace(/\.$/, '') !== norm(OBS_I).replace(/\s/g, ''));
      mala.forEach(p => mp[P.indexOf(p)].o = 1);
      mala.length ? obs(4, 'Observación obligatoria', `Parada ${mala.map(p => p.n || '?').join(', ')}: debe decir "${OBS_I}".`) : ok(4, 'Observación obligatoria', 'Está en todas las paradas.');
    }
    // Numeración y PK
    const N = P.map(p => /^\d+$/.test(String(p.n ?? '').trim()) ? +p.n : null), K = P.map(p => mm(p.pk));
    if (N.includes(null)) ver(4, 'Numeración', `Hay una parada sin número correlativo ("${P[N.indexOf(null)].n ?? ''}").`);
    const pv = ((sigue && prev.paradas) || []).map(p => ({ n: +p.n, k: mm(p.pk) })).filter(p => p.n > 0);
    const seg = N.every((n, i) => n != null && (!i || n === N[i - 1] + 1));
    if (!N.includes(null)) {
      if (!seg) { N.forEach((n, i) => { if (i && n !== N[i - 1] + 1) mp[i].n = 1; }); obs(4, 'Numeración', `No es correlativa: ${N.join(', ')}.`); }
      if (menor) ver(4, 'Numeración con el anterior', `La labor avanza hacia PK menor. Confirma a mano que ${N.join(', ')} siga al ${pPF || 'PF anterior'}${pv.length ? ` (${pv.map(p => p.n).join(', ')})` : ''}.`);
      else if (pv.length) { const u = Math.max(...pv.map(p => p.n)), d = `El ${pPF} terminó en la parada ${u}`;
        N[0] === u + 1 ? seg && ok(4, 'Numeración', `${d}; este sigue con ${N.join(', ')}.`) : (mp[0].n = 1, obs(4, 'Numeración', `${d}. Este debe partir en ${u + 1}, no en ${N[0]}.`)); }
      else if (prev) rut(4, 'Numeración', `Faltan las paradas del ${pPF} para comparar.`);
      else if (N[0] !== 1) rut(4, 'Numeración', `Parte en ${N[0]} sin PF anterior cargado.`);
      const nx = (next?.paradas || []).map(p => +p.n).filter(n => n > 0);
      if (!menor && nx.length) { const z = Math.min(...nx); N[N.length - 1] + 1 === z ? ok(4, 'Numeración', `Calza con la ${z} del PF-${nPF(next.pf)}.`) : (mp[P.length - 1].n = 1, obs(4, 'Numeración', `Termina en ${N[N.length - 1]} y el PF-${nPF(next.pf)} parte en ${z}.`)); }
    }
    K.forEach((k, i) => {
      const q = 'Parada ' + (P[i].n || i + 1);
      if (k == null) { mp[i].pk = 1; return obs(4, q, 'Falta el PK.'); }
      if (k !== k) { mp[i].pk = 1; return obs(4, q, `PK mal escrito: "${P[i].pk}".`); }
      if ((a != null && k < a) || (b != null && k > b)) { mp[i].pk = 1; obs(4, q, `PK ${fmt(k, 1)} queda fuera del tramo ${fmt(a) || '(vacío)'} a ${fmt(b) || '(vacío)'}.`); }
      if (!term && i && K[i - 1] != null) { const d = k - K[i - 1]; if (d === d && d !== PASO) { mp[i].pk = 1; obs(4, q, d <= 0 ? `PK ${fmt(k, 1)} no sube respecto a la parada anterior.` : `Está a ${fmt(d)} m de la parada anterior; debe ser 1,2 m.`); } }
    });
    const buenos = K.every(k => k != null && k === k);
    if (buenos && a != null && b != null && K.every(k => k >= a && k <= b)) ok(4, 'Paradas dentro del tramo', `${fmt(K[0], 1)} a ${fmt(K[K.length - 1], 1)}.`);
    else if (buenos && (a == null || b == null)) ver(4, 'Paradas dentro del tramo', 'Falta un PK del tramo para comprobarlo.');
    if (buenos && !term) {
      if (K.every((k, i) => !i || k - K[i - 1] === PASO) && K.length > 1) ok(4, 'Separación de paradas', 'Todas a 1,2 m.');
      const con = (otro, nom, antes) => { const q = (otro?.paradas || []).map(p => mm(p.pk)).filter(k => k > 0); if (!q.length) return;
        const [x, y, i] = antes ? [Math.max(...q), K[0], 0] : [K[K.length - 1], Math.min(...q), P.length - 1], d = y - x;
        d === PASO ? ok(4, 'Separación con ' + nom, '1,2 m.') : (mp[i].pk = 1, obs(4, 'Separación con ' + nom, `Hay ${fmt(d)} m entre ${fmt(x, 1)} y ${fmt(y, 1)}; debe ser 1,2 m.`)); };
      if (sigue) con(prev, 'el ' + pPF, !menor);
      if (next) con(next, 'el PF-' + nPF(next.pf), menor);
    }
  }
  rut(4, 'prt de Control de Pernos', 'Revísalo a mano: las reglas lo piden, pero no explican qué comprobar.');

  // Etapa 5. Malla
  if (vacio(pf.m_ap)) sin('m_ap') ? falta('m_ap', 5, 'Malla') : verVac(5, 'Malla', 'Indica si lleva malla.');
  else if (pf.m_ap === 'NO') na(5, 'Malla', 'No aplica.');
  else {
    vacio(pf.m_tipo) && sin('m_tipo') ? falta('m_tipo', 5, 'Tipo de malla') : /MFI\s*3500\s*-\s*100/.test(norm(pf.m_tipo)) ? ok(5, 'Tipo de malla', 'MFI 3500-100.') : ver(5, 'Tipo de malla', `Dice "${pf.m_tipo || ''}"; lo habitual es MFI 3500-100.`);
    if (vacio(pf.m_m2)) falta('m_m2', 5, 'm² de malla', 'Está vacío.');
    else if (!vacio(prev?.m_m2) && mm(prev.m_m2) !== mm(pf.m_m2)) {
      // con largos distintos los m² cambian solos: solo llama la atención más malla en menos avance
      const largo = p => { const a = mm(p.pkIni), b = mm(p.pkFin); return a == null || b == null ? NaN : Math.abs(b - a); }, a = largo(pf), b = largo(prev), da = mm(pf.m_m2), db = mm(prev.m_m2);
      if (!(Math.abs(a - b) > 500)) ver(5, 'm² de malla', `Son ${pf.m_m2} y el ${pPF} tenía ${prev.m_m2}. Confirma lo instalado.`);
      else if (a < b ? da > db : da < db) ver(5, 'm² de malla', `Son ${pf.m_m2} en ${fmt(a, 0)} m de avance, y el ${pPF} tenía ${prev.m_m2} en ${fmt(b, 0)} m. Confirma lo instalado.`);
    }
    if (vacio(pf.m_inst)) falta('m_inst', 5, 'Instalación', 'Falta indicarla.');
    else if (fila && fila.malla) { const d = `PF "${pf.m_inst}", sección ${fila.sec} pide "${MALLAS[fila.malla]}".`; pf.m_inst === MALLAS[fila.malla] ? ok(5, 'Instalación', `${pf.m_inst}, según la sección.`) : duro(fila) ? (mal.m_inst = 1, obs(5, 'Instalación', d)) : ver(5, 'Instalación', d + ' Dato por verificar en el plano.'); }
    else if (term && pf.m_inst === MALLAS.G) { mal.m_inst = 1; obs(5, 'Instalación', 'El término de labor exige malla hasta piso, no gradiente a gradiente.'); }
    else rut(5, 'Instalación', `Confirma "${pf.m_inst}" en el plano: la tabla no lo registra.`);
    const dif = [0, 1, 2, 3, 4, 5].filter(i => prev && !vacio(prev['m_3' + i]) && prev['m_3' + i] !== pf['m_3' + i] && !(sin('m_3' + i) && vacio(pf['m_3' + i]))), nada = [0, 1, 2, 3, 4, 5].filter(i => vacio(pf['m_3' + i]));
    if (dif.length) ver(5, 'Ítems de malla', `Distintos al ${pPF}: ${dif.map(i => '3.' + i).join(', ')}.`);
    else if (nada.length) [0, 1, 2, 3, 4, 5].some(i => sin('m_3' + i)) ? falta('m_3' + [0, 1, 2, 3, 4, 5].find(i => sin('m_3' + i)), 5, 'Ítems de malla') : ver(5, 'Ítems de malla', `Sin marcar: ${nada.map(i => '3.' + i).join(', ')}.`);
    else ok(5, 'Ítems de malla', 'Marcados' + (prev ? ` igual que en el ${pPF}.` : '.'));
  }
  shot(6, 's', 'Shotcrete sobre malla');

  // Etapas 7 y 8
  const no = R.filter(r => r.s === 'obs').length, nv = R.filter(r => r.s === 'ver' || r.s === 'nd').length;
  if (!no && !nv) ok(7, 'Revisión completa', 'Las etapas 1 a 6 quedaron sin pendientes.');
  else R.push({ e: 7, s: 'pend', t: 'Revisión completa', d: `Quedan ${no} por corregir y ${nv} por verificar.` });
  if (pf.lect2 === firma(pf)) ok(8, 'Segunda lectura', 'Los números se leyeron dos veces y coinciden.');
  else R.push({ e: 8, s: 'pend', t: 'Segunda lectura', d: pf.lect2 ? 'Cambió un número después de la segunda lectura. Repítela.' : 'Vuelve a leer los números desde Dalux.' });
  return { R, mal, mp, fila, nd: R.filter(r => r.s === 'nd').length, obs: no, ver: nv, listo: !no && !nv && pf.lect2 === firma(pf) };
}

// Resultado de un PF en una lista: o corregir, v decidir, i por completar, k sin errores
function clasifica(p, r) {
  const I = enInspector(p), o = r.R.filter(x => x.s === 'obs' && !(x.vac && I)), i = r.R.filter(x => x.vac && I && (x.s === 'obs' || x.s === 'ver')), v = r.R.filter(x => x.s === 'ver' && !x.rut && !(x.vac && I));
  return { o, v, i, c: o.length ? 'o' : v.length ? 'v' : i.length ? 'i' : 'k' };
}

// ---------- creación ----------
// o: fecha, turno, paradas (cantidad), lev (PK del levantamiento nuevo), m2, guia, m3, esp, termino, sec, plano
function crear(prev, o, next, tabla) {
  const avisos = [], menor = prev.dir === 'PK menor', pf = nuevo({ labor: prev.labor, dir: prev.dir || 'PK mayor', tipo: o.termino ? 'Término de labor' : 'Avance', fecha: o.fecha || '', turno: o.turno || '' });
  for (const k of ['area', 'plano', 'sec', 'p_def', 'p_l1', 'p_l2', 'p_fib', 'p_fl', 'p_items', 'm_tipo', 'm_inst', 'm_30', 'm_31', 'm_32', 'm_33', 'm_34', 'm_35']) pf[k] = prev[k] ?? '';
  if (o.sec) pf.sec = o.sec; if (o.plano) pf.plano = o.plano;
  pf.p_def ||= 'SI'; pf.p_items ||= 'SI';
  // PK: solo empalme y levantamiento, nunca proyectado
  const lev = o.lev || (next ? (menor ? next.pkFin : next.pkIni) : '');
  if (menor) { pf.pkFin = prev.pkIni || ''; pf.pkIni = lev || ''; } else { pf.pkIni = prev.pkFin || ''; pf.pkFin = lev || ''; }
  if (o.termino) pf.pkIni = pf.pkFin = menor ? pf.pkFin : pf.pkIni;
  if (o.lev) pf[menor ? 'x_pkIni' : 'x_pkFin'] = o.lev;
  if (vacio(menor ? prev.pkIni : prev.pkFin)) avisos.push(`El PF-${nPF(prev.pf)} no tiene el PK de empalme, así que queda vacío.`);
  if (!o.termino && !lev) avisos.push(`El PK ${menor ? 'inicial' : 'final'} queda vacío hasta tener el levantamiento.`);
  if (o.termino) { pf.sec = o.sec || ''; pf.m_inst = 'Hasta piso'; avisos.push('En término de labor la sección cambia; confírmala en el plano.'); }
  // La misma labor puede cambiar de sección según el PK
  if (!o.sec) { const s = [...new Set(candidatas(pf, tabla).filter(r => r.sec && r.conf !== 'r').map(r => r.sec))]; if (s.length === 1 && nSec(s[0]) !== nSec(pf.sec)) { avisos.push(prev.sec ? `La sección pasa de ${prev.sec} a ${s[0]} según la tabla de planos.` : `La sección ${s[0]} sale de la tabla de planos. Confírmala.`); pf.sec = s[0]; } }
  const fila = filaDe(pf, tabla), I = nSec(pf.sec) === 'I';
  if (fila) { if (fila.l1) pf.p_l1 = fila.l1; if (!I) pf.p_l2 = fila.l2 || 'No aplica'; if (fila.malla) pf.m_inst = MALLAS[fila.malla]; }
  if (I) Object.assign(pf, { p_l1: pf.p_l1 || '3,5', p_l2: 'No aplica', p_fib: 'SI', p_fl: '2,5' }); else pf.p_fib ||= 'NO';
  // Paradas
  const pv = (prev.paradas || []).map(p => ({ n: +p.n, k: mm(p.pk), b: p.b })).filter(p => p.n > 0 && p.k > 0).sort((x, y) => x.k - y.k);
  const u = pv.length && Math.max(...pv.map(p => p.n)), lim = mm(menor ? pf.pkIni : pf.pkFin);
  const pk = i => menor ? pv[0].k - PASO * i : pv[pv.length - 1].k + PASO * i;
  let c = +o.paradas || 0;
  if (!c && pv.length && lim > 0 && !o.termino) { while (c < 20 && (menor ? pk(c + 1) >= lim : pk(c + 1) <= lim)) c++; avisos.push(`Caben ${c} paradas en el tramo cada 1,2 m.`); }
  if (!c) avisos.push('Falta saber cuántas paradas lleva.');
  const nb = +fila?.n || pernos(pv[pv.length - 1]?.b)?.length || 0, hoja = [];
  for (let i = 1; i <= Math.min(c, 40); i++) hoja.push({ n: '', pk: pv.length && !o.termino ? fmt(pk(i), 1) : '', b: nb ? '1-' + nb : '', o: I ? OBS_I : '' });
  if (menor) hoja.reverse();
  hoja.forEach((p, i) => { if (u) p.n = String(u + 1 + i); });
  if (c && !pv.length) avisos.push(`El PF-${nPF(prev.pf)} no trae sus paradas. Agrega a tu pedido cuál fue la última, por ejemplo: última parada 45 en 18,6.`);
  pf.paradas = hoja;
  if (nb && hoja.length) {
    const T = nb * hoja.length;
    if (I) { pf.p_t1 = pf.p_tot = pf.p_ft = String(T / 2); }
    else { pf.p_tot = String(T); if (noAplica(pf.p_l2)) pf.p_t1 = String(T); else avisos.push('Reparte el total entre largo 1 y largo 2 según el plano.'); }
  }
  pf.m_ap = o.m2 ? 'SI' : prev.m_ap || ''; pf.m_m2 = o.m2 || ''; if (pf.m_ap === 'SI') { pf.m_tipo ||= 'MFI 3500-100'; if (!o.m2) avisos.push('Faltan los m² de malla.'); }
  pf.r_ap = o.roca ? 'SI' : 'NO'; pf.s_ap = (o.guia || o.m3) && !o.roca ? 'SI' : 'NO';
  const q = o.roca ? 'r' : 's';
  if (o.guia || o.m3) { pf[q + '_guia'] = o.guia || ''; pf[q + '_rec'] = pf[q + '_proy'] = o.m3 || ''; pf[q + '_esp'] = o.esp || fila?.esp || ''; pf[q + '_fib'] = prev[q + '_fib'] || ''; if (!o.roca) pf.s_sec = prev.s_sec || 'Sección completa'; avisos.push('m³ proyectados quedó igual a los recepcionados. Confirma contra la guía.'); }
  return { pf, avisos };
}

// ---------- pedido en palabras ----------
function entender(txt, hoy = new Date()) {
  let t = ' ' + txt + ' '; const o = {}, saca = (re, k, i = 1) => { const m = re.exec(t); if (m) { o[k] = m[i]; t = t.replace(m[0], ' '); } return m; };
  if (/\bPRT\b/i.test(t) && !/\bPF\b/i.test(t)) o.prt = 1;
  saca(/(\d{1,2}[-/.]\d{1,2}[-/.]\d{4})/, 'fecha');
  if (o.fecha) o.fecha = o.fecha.replace(/[/.]/g, '-');
  else { const d = /\bhoy\b/i.test(t) ? 0 : /\bayer\b/i.test(t) ? 1 : null; if (d != null) { const x = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() - d); o.fecha = [x.getDate(), x.getMonth() + 1].map(n => String(n).padStart(2, '0')).join('-') + '-' + x.getFullYear(); } }
  const tu = /\b(noche|d[ií]a)\b/i.exec(t); if (tu) o.turno = /noche/i.test(tu[1]) ? 'Noche' : 'Día';
  saca(/gu[ií]a\D{0,12}(\d{4,8})/i, 'guia');
  saca(/(\d+(?:[.,]\d+)?)\s*m(?:³|3|ts?3|etros c[uú]bicos)/i, 'm3'); saca(/(\d+(?:[.,]\d+)?)\s*m(?:²|2|etros cuadrados)/i, 'm2'); saca(/(\d+)\s*mm\b/i, 'esp');
  const up = /[uú]ltima\s+parada\s*(?:fue\s+|es\s+)?(?:la\s+|n[°º]?\s*)?(\d+)\s*(?:en|a|,)?\s*(?:el\s+)?(?:pk\s*)?(\d+(?:[.,]\d+)?)?/i.exec(t); if (up) { o.ultN = up[1]; o.ultPk = up[2] || ''; t = t.replace(up[0], ' '); }
  saca(/(\d+)\s*paradas?/i, 'paradas'); t = t.replace(/\(\s*\d+\s*(?:-|a|al)\s*\d+\s*\)/g, ' ');
  saca(/(?:pk\s*(?:final|inicial)?|levantamiento|mensura)\D{0,14}(\d+(?:[.,]\d+)?)/i, 'lev');
  saca(/secci[oó]n\s+([a-z]['’´]?)(?=[\s,.;])/i, 'sec'); if (o.sec) o.sec = o.sec.toUpperCase();
  const pfs = [...t.matchAll(/\bPF\s*-?\s*(\d{1,5})/gi)].map(m => m[1]); t = t.replace(/\bPF\s*-?\s*\d{1,5}/gi, ' ');
  if (!pfs.length) { // "siguiente al 967", "entre el 915 y el 900"
    const e = /\bentre\s+(?:el\s+)?(\d{1,5})\s+y\s+(?:el\s+)?(\d{1,5})\b/i.exec(t) || /\b(?:siguiente|despu[eé]s|sigue|contin[uú]a)\s+(?:al?|del?)\s+(?:el\s+)?(\d{1,5})\b(?![.,]\d)/i.exec(t);
    if (e) { pfs.push(e[1]); if (e[2]) { o.sig = e[2]; } t = t.replace(e[0], ' '); }
  }
  o.pf = pfs[0]; if (/\bentre\b/i.test(t) && pfs[1]) o.sig = pfs[1];
  const la = /\b((?:C|Z|XCA|XCE|XC|RAC|FRI|FRE|FR|CAB|GAC|FFCC)-[A-Z0-9]+(?:-[A-Z0-9]+)*)\b/i.exec(t); if (la) { o.labor = la[1].toUpperCase(); t = t.replace(la[0], ' '); }
  if (/t[eé]rmino/i.test(t)) o.termino = 1; if (/sobre roca|primera capa/i.test(t) && !/sin (?:primera|shotcrete)/i.test(t)) o.roca = 1;
  o.sobra = [...t.matchAll(/\d+(?:[.,]\d+)?/g)].map(m => m[0]);
  return o;
}

// ---------- ficha de texto (ida y vuelta) ----------
const CAMPOS = GRUPOS.flatMap(([g, fs]) => fs.flatMap(f => [{ k: f[0], l: `${g} / ${f[1]}`, f }, ...(f[4] ? [{ k: 'x_' + f[0], l: `${g} / ${f[1]} (${f[4].toLowerCase()})`, f }] : [])]));
const ficha = (pf, conFuente = true) => {
  let g0 = ''; const L = ['PF: ' + (nPF(pf.pf) || '(lo asigna Dalux)')];
  for (const { k, l } of CAMPOS) {
    if (k === 'pf' || (k.startsWith('x_') && (!conFuente || vacio(pf[k])))) continue;
    const g = l.split(' / ')[0]; if (g !== g0) { if (g0 === 'Control de pernos') L.push(...pf.paradas.map(p => `Parada: ${p.n} | ${p.pk} | ${p.b} | ${p.o || ''}`)); L.push(''); g0 = g; }
    L.push(`${l}: ${pf[k] ?? ''}`);
  }
  return L.join('\n');
};
function leer(txt) {
  const mapa = Object.fromEntries(CAMPOS.map(c => [norm(c.l), c])), out = [], raras = []; let pf = null;
  for (let ln of String(txt).split(/\r?\n/)) {
    ln = ln.replace(/^[\s*\-•]+|\*\*/g, '').trim(); const i = ln.indexOf(':'); if (i < 0) continue;
    const k = norm(ln.slice(0, i)), v = ln.slice(i + 1).trim().replace(/^\((?:vac[ií]o|lo asigna Dalux|no visible)\)$/i, '');
    if (k === 'PF') { out.push(pf = nuevo({ pf: nPF(v) })); continue; }
    if (k === 'PARADA') { pf ||= (out.push(nuevo()), out[0]); const [n, pk, b, ...o] = v.split('|').map(s => s.trim()); pf.paradas.push({ n: n || '', pk: pk || '', b: b || '', o: o.join('|') }); continue; }
    const c = mapa[k]; if (!c) continue;
    pf ||= (out.push(nuevo()), out[0]);
    if (c.f[2] === 's' && v) { const op = c.f[3].find(x => norm(x) === norm(v)); if (op) pf[c.k] = op; else raras.push(`${c.l}: ${v}`); }
    else if (v) pf[c.k] = c.f[2] === 'n' ? v.replace(/\s*(mm|m²|m³|m)$/i, '') : v;
  }
  return { pfs: out, raras };
}
const buscarPrev = (pf, lista) => {
  const L = lista.filter(p => nLab(p.labor) === nLab(pf.labor) && nPF(p.pf) !== nPF(pf.pf)), m = pf.dir === 'PK menor';
  const e = !vacio(m ? pf.pkFin : pf.pkIni) && L.find(p => m ? mm(p.pkIni) === mm(pf.pkFin) : mm(p.pkFin) === mm(pf.pkIni));
  // sin empalme exacto manda el que casi toca: en una labor con dos frentes el de número anterior puede ser del otro lado
  const x = mm(m ? pf.pkFin : pf.pkIni), d = p => { const y = mm(m ? p.pkIni : p.pkFin); return x == null || y == null ? NaN : Math.abs(x - y); };
  const cerca = L.filter(p => d(p) <= 500).sort((p, q) => d(p) - d(q))[0];
  return e || cerca || L.filter(p => !nPF(pf.pf) || +nPF(p.pf) < +nPF(pf.pf)).sort((x, y) => +nPF(y.pf) - +nPF(x.pf))[0] || null;
};

// ---------- toda la labor a la vez ----------
// Compara cada PF con sus vecinos por PK (no por número: una labor puede tener dos frentes) y las guías entre PF.
// Cada hallazgo trae los PF que participan. c: clave de grupo, m: tamaño para ordenar.
const guiasDe = p => ['r', 's'].flatMap(q => (String(p[q + '_guia'] ?? '').match(/\d{6,}/g) || []).map(g => [g, q]));
const vecinos = (p, q) => { const [a, b, c, d] = [p.pkIni, p.pkFin, q.pkIni, q.pkFin].map(mm); return nLab(p.labor) === nLab(q.labor) && [a, b, c, d].every(x => x != null && x === x) && Math.max(a, c) - Math.min(b, d) <= 500; };
function historia(lista) {
  const G = new Map(), H = [], g = new Map(), n = p => 'PF-' + nPF(p.pf), pon = (c, m, ps, d) => H.push({ c, m, ps, d, labor: ps[0].labor });
  for (const p of lista) { if (p.parcial) continue; const k = nLab(p.labor); G.has(k) ? G.get(k).push(p) : G.set(k, [p]); for (const [x] of guiasDe(p)) { g.has(x) || g.set(x, new Set()); g.get(x).add(p); } }
  for (const L of G.values()) {
    const Z = [];
    for (const p of L) { const a = mm(p.pkIni), b = mm(p.pkFin); if (a == null || b == null || a !== a || b !== b || a === b) continue; if (a > b) pon('reves', a - b, [p], `El PK inicial es ${fmt(a)} y el final ${fmt(b)}: están al revés.`); Z.push({ a: Math.min(a, b), b: Math.max(a, b), p }); }
    const bor = new Set(Z.flatMap(z => [z.a, z.b])); // un frente (PK inicial y final iguales) tiene que caer donde termina o parte otro PF
    for (const p of L) { const a = mm(p.pkIni); if (a == null || a !== mm(p.pkFin) || bor.has(a)) continue; const z = Z.map(z => [Math.min(Math.abs(z.a - a), Math.abs(z.b - a)), z]).sort((x, y) => x[0] - y[0])[0]; if (z && z[0] <= 1000) pon('hueco', z[0], [z[1].p, p], `${n(z[1].p)} va de ${fmt(z[1].a)} a ${fmt(z[1].b)} y el frente ${n(p)} está en ${fmt(a)}: ${fmt(z[0])} m de diferencia.`); }
    // con un solo PK anotado, si es el mismo donde parte (o termina) otro PF, quedó en el casillero cambiado
    for (const p of L) { const a = mm(p.pkIni), b = mm(p.pkFin); if ((a == null) === (b == null) || a !== a || b !== b) continue; const k = a ?? b, m = a != null, q = Z.find(z => (m ? z.a : z.b) === k), r = Z.find(z => (m ? z.b : z.a) === k); if (q && !r) pon('cambiado', 0, [p, q.p], `${fmt(k)} es donde ${m ? 'parte' : 'termina'} el ${n(q.p)}, así que este PF ${m ? 'termina' : 'parte'} ahí. Va en PK ${m ? 'final' : 'inicial'}, no en PK ${m ? 'inicial' : 'final'}.`); }
    Z.sort((x, y) => x.a - y.a || x.b - y.b); let u = null;
    for (let i = 0; i < Z.length; i++) {
      const z = Z[i];
      for (let j = i + 1; j < Z.length && Z[j].a < z.b; j++) { const t = Math.min(z.b, Z[j].b) - Z[j].a; pon('solape', t, [z.p, Z[j].p], `${n(z.p)} termina en ${fmt(z.b)} y ${n(Z[j].p)} parte en ${fmt(Z[j].a)}: se pisan ${fmt(t)} m.`); }
      if (u && z.a > u.b) { const t = z.a - u.b, d = `${n(u.p)} termina en ${fmt(u.b)} y ${n(z.p)} parte en ${fmt(z.a)}: `; if (t <= 1000) pon('hueco', t, [u.p, z.p], d + `faltan ${fmt(t)} m.`); else if (t <= 5000) pon('falta', t, [u.p, z.p], d + `quedan ${fmt(t)} m sin PF.`); }
      if (!u || z.b > u.b) u = z;
    }
  }
  const dia = p => fecha(p.creada || p.fecha);
  for (const [x, S] of g) { const L = [...S]; for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) { const [p, q] = [L[i], L[j]], t = dia(p) && dia(q) ? Math.round(Math.abs(dia(p) - dia(q)) / 864e5) : 0;
    if (nLab(p.labor) !== nLab(q.labor) && t >= 7) pon('guia', t, [p, q], `La guía ${x} está en ${n(p)}, ${p.labor}, y en ${n(q)}, ${q.labor}, creados con ${t} días de diferencia.`); } }
  // el plano solo se exige donde los demás PF firmados del mismo nivel lo traen
  const N = {}; for (const p of lista) if (cerrado(p)) (N[p.nivel || ''] ||= []).push(p);
  for (const L of Object.values(N)) { const v = L.filter(p => vacio(p.plano)); if (v.length && v.length < L.length / 4) v.forEach(p => pon('plano', 0, [p], `${n(p)}, ${p.labor}, está completado sin plano de fortificación.`)); }
  for (const p of lista) for (const q of ['r', 's']) { const v = String(p[q + '_guia'] ?? '').trim(); if (/^[\/\-,;]|[\/\-,;)]$/.test(v) && !/\(.*\)$/.test(v)) pon('signo', 0, [p], `${n(p)}, ${p.labor}: la guía dice "${v}".`); }
  return H.sort((a, b) => b.m - a.m);
}
