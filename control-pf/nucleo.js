// Reglas exactas de revisión y creación de PF. Todo se calcula en milímetros enteros; ninguna IA interviene aquí.
const OBS_I = 'PERNOS FIBRA (1,2,3,10,11,12); PERNOS 3,5 MTS (4,5,6,7,8,9)';
/* Sección I: la fibra va donde se abrirá una zanja. La C-51 de Producción solo tiene zanjas al sur, así que lleva 3 por fila y no 6 (Rodrigo, 01-01-2027) */
const soloSur = pf => /^C-?51-PD/.test(nLab(pf.labor)), fibraI = pf => soloSur(pf) ? 3000 : 6000;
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
    ...[0, 1, 2, 3, 4].map(i => ['m_3' + i, 'Ítem 3.' + i, 's', SN])]], // el 3.5 de Dalux es la instalación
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
const mL = v => mm(String(v ?? '').replace(/\s*m\.?$/i, '')); // largo que puede venir como "3,5 m"
function fmt(x, dec = 2) {
  if (x == null || Number.isNaN(x)) return '';
  const a = Math.abs(x), d = String(a % 1000).padStart(3, '0').replace(/0+$/, '').padEnd(dec, '0');
  return (x < 0 ? '-' : '') + Math.floor(a / 1000) + (d ? ',' + d : '');
}
const plano0 = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const norm = s => plano0(s).toUpperCase().replace(/\s+/g, ' ').trim();
const nSec = s => norm(s).replace(/^SECCION\s*/, '').replace(/[’´`‘′]/g, "'").replace(/\s/g, '');
// Dalux solo ofrece la letra: un término de labor en la B' se anota como B
const mismaSec = (tab, dec) => { const t = nSec(tab), d = nSec(dec); return t === d || !d.includes("'") && t.replace(/'/g, '') === d; };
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
  return tabla.filter(r => si.has(r) && !(fecha(r.fin) && f >= fecha(r.fin)));
}
function candidatas(pf, tabla) { return posibles(pf, vigentes(tabla, fechaRige(pf))); }
function posibles(pf, tabla) {
  const a = mm(pf.pkIni), b = mm(pf.pkFin);
  let c = tabla.filter(r => calza(r.labor, pf.labor) && (r.tipo === '*' || !r.tipo || (r.tipo === 'T') === (pf.tipo === 'Término de labor'))
    && !(mm(r.hasta) != null && a != null && a >= mm(r.hasta)) && !(mm(r.desde) != null && b != null && b <= mm(r.desde)));
  c = conCambios(pf, c, tabla); const del = c.filter(r => planoBase(r.plano) === planoBase(pf.plano));
  return !vacio(pf.plano) && del.length ? del : c;
}
/* SCT y SDI aprobadas que cambian la fortificación: mandan sobre el plano que regía en su fecha (Rodrigo, 31-12-2026).
   Un plano emitido después vuelve a mandar, salvo que se marque "siempre". Son datos: van en config/cambios y nunca en el código.
   Cada una dice la labor, desde cuándo rige y qué cambia (c). "usa" es para cuando manda fortificar según otro plano. */
let CAMB = [], CAMT = [];
const CAMK = ['n', 'l1', 'l2', 'malla', 'esp', 'capa'], nomC = x => `${x.tipo} ${x.n}`;
const ponCambios = d => { CAMT = Object.values(d?.D || {}).filter(x => x && x.tipo && x.n && !x.borrado).sort((a, b) => (fecha(a.rige) || 0) - (fecha(b.rige) || 0)); CAMB = CAMT.filter(x => x.manda && /^Aprobad/.test(x.estado) && fecha(x.rige)); };
const tocaC = (x, pf) => { const f = fechaRige(pf), a = mm(pf.pkIni), b = mm(pf.pkFin); return calza(x.labor, pf.labor) && !(f && (fecha(x.rige) > f || fecha(x.fin) && fecha(x.fin) <= f))
  && (!x.tr || x.tr === '*' || (x.tr === 'T') === (pf.tipo === 'Término de labor')) && !(mm(x.hasta) != null && a != null && a >= mm(x.hasta)) && !(mm(x.desde) != null && b != null && b <= mm(x.desde)); };
function conCambios(pf, c, tabla) {
  for (const x of CAMB) { if (!tocaC(x, pf)) continue; const da = CAMK.filter(k => !vacio(x.c?.[k])), despues = r => !x.siempre && fecha(r.rige) > fecha(x.rige);
    if (x.usa) { const de = tabla.filter(r => r.plano && planoBase(r.plano) === planoBase(x.usa) && (!x.sec || nSec(r.sec) === nSec(x.sec)) && (r.tipo === '*' || !r.tipo || (r.tipo === 'T') === (pf.tipo === 'Término de labor'))); if (de.length && !c.some(despues)) c = de.map(r => ({ ...r, labor: x.labor, cam: { usa: x } })); }
    if (!da.length) continue;
    if (!c.length && !x.usa && x.sec) c = [{ area: '', plano: '', labor: x.labor, sec: x.sec, tipo: '*', n: '', l1: '', l2: '', malla: '', esp: '', capa: '', conf: 'v', nota: '' }];
    c = c.map(r => x.sec && !x.usa && nSec(r.sec) !== nSec(x.sec) || despues(r) ? r : { ...r, ...Object.fromEntries(da.map(k => [k, x.c[k]])), ...(da.includes('esp') && !da.includes('capa') ? { capa: '' } : {}), cam: { ...r.cam, ...Object.fromEntries(da.map(k => [k, x])) } }); }
  return c;
}
// frase que dice de dónde salió el dato, cuando no es el plano
const porC = (r, ...ks) => { const x = [...ks, 'usa'].map(k => r?.cam?.[k]).find(Boolean); return x ? ` Lo manda la ${nomC(x)} del ${x.rige}, no el plano.` : ''; };
const cambiosDe = pf => CAMT.filter(x => /^Aprobad/.test(x.estado) && !/^\s*\*\s*$/.test(x.labor || '') && !vacio(x.labor) && tocaC(x, pf));
// Paradas del PF anterior y de este en una sola lista, con el salto de número y de PK entre una y otra. No completa nada: solo muestra lo anotado
function seguidas(pf, prev) {
  const de = (p, q) => numeros(p).map(z => [p.paradas[z.i], z.i, z]).map(([x, i, z]) => ({ q, pf: nPF(p.pf), n: String(x.n ?? '').trim(), k: z.k, pk: z.pk, b: x.b, cant: pernos(x.b)?.length || 0, fr: esFrente(p), i })).sort((a, b) => /^\d+$/.test(a.n) && /^\d+$/.test(b.n) ? a.n - b.n : a.i - b.i);
  const A = de(prev, 'a'), C = de(pf, 'c'), T = [...A, ...C];
  T.forEach((x, i) => { const y = T[i - 1]; if (!y) return; x.une = y.q !== x.q;
    const s = pf.dir === 'PK menor' ? -1 : 1; if (x.fr || y.fr) { x.libre = 1; return; }
    x.dn = /^\d+$/.test(x.n) && /^\d+$/.test(y.n) ? x.n - y.n : null; x.dk = x.k >= 0 && y.k >= 0 && x.k != null && y.k != null ? Math.abs(x.k - y.k) : null; x.okN = x.dn === 1; x.okK = x.dk === PASO;
    x.vuelve = x.dk > 0 && (x.k - y.k) * s < 0; if (x.vuelve) x.okK = false; });
  const J = T.filter((x, i) => i), malas = J.filter(x => (x.dn != null && !x.okN) || (x.dk != null && !x.okK)), sinDato = J.filter(x => !x.libre && (x.dn == null || x.dk == null));
  return { T, A: A.length, C: C.length, malas: malas.length, sinDato: sinDato.length };
}
// Hacia dónde avanza la labor según sus propias filas: Dalux numera de a uno hacia adelante, así que si el PK baja mientras el número sube, avanza a PK menor
// El PK de una parada se anota y se muestra con un decimal, como en Dalux (Rodrigo, 27-12-2026). Solo llevan dos el PK inicial, el final y el frente, que es el PK final
const k1 = k => k == null || k !== k ? k : Math.round(k / 100) * 100, pk1 = v => { const k = mm(v); return k == null || k !== k ? v : fmt(k1(k), 1); };
const numeros = p => { const fr = !!p && (esFrente(p) || cierre(p)); return (p?.paradas || []).map((x, i) => { const e = fr || /FRENTE|TERMINO/.test(norm(x.n)); return { i, n: /^\d+$/.test(String(x.n ?? '').trim()) ? +x.n : null, k: e ? mm(x.pk) : k1(mm(x.pk)), pk: e ? x.pk : pk1(x.pk) }; }); };
const esFrente = p => p?.tipo === 'Término de labor' || (mm(p?.pkIni) != null && mm(p?.pkIni) === mm(p?.pkFin));
// Último avance que se cierra como frente: una sola parada escrita FRENTE o TÉRMINO y menos de 1,2 m, donde no cabe otra fila (Rodrigo, 25-12-2026)
// formas de completar el espesor en dos capas, primera y segunda. Si el plano dice el reparto, vale ese
const CAPAS2 = { 70000: [[50000, 20000], [40000, 30000]], 75000: [[50000, 25000]] };
const capasDe = (esp, c2) => c2 != null ? [[esp - c2, c2]] : CAPAS2[esp] || [];
const cierre = p => { const a = mm(p?.pkIni), b = mm(p?.pkFin); return p?.paradas?.length === 1 && /FRENTE|TERMINO/.test(norm(p.paradas[0].n)) && a != null && b != null && Math.abs(b - a) < PASO; };
function sentido(p) {
  const L = numeros(p); if (L.length < 2 || esFrente(p) || L.some(x => x.n == null || !(x.k >= 0))) return '';
  L.sort((a, b) => a.n - b.n); const s = L.slice(1).map((x, i) => Math.sign(x.k - L[i].k));
  return s.every(x => x > 0) ? 'PK mayor' : s.every(x => x < 0) ? 'PK menor' : '';
}
function filaDe(pf, tabla) {
  const c = candidatas(pf, tabla), s = nSec(pf.sec);
  return c.find(r => r.sec && nSec(r.sec) === s) || s && c.find(r => r.sec && mismaSec(r.sec, s)) || (c.length === 1 && c[0].sec ? c[0] : null);
}
// Sección que calza cuando el Excel no la trae: se descarta por labor, PK, plano y pernos por fila. Solo se muestra como cálculo, nunca se guarda en el PF
function deducida(pf, tabla, de = candidatas(pf, tabla)) {
  const Q = ((mm(pf.p_t1) || 0) + (mm(pf.p_t2) || 0) + (mm(pf.p_ft) || 0)) / 1000, k = pf.paradas?.length || 0, fb = mm(pf.p_ft) > 0; let C = de.filter(r => r.sec);
  if (C.some(r => r.fibra)) C = C.filter(r => r.fibra ? fb && k && [fibraI(pf), 6000].includes(mm(pf.p_ft) / k) : !fb); // fibra en solo parte de las filas: hay dos secciones, no se elige
  const N = [...new Set(C.map(r => nSec(r.sec)))]; if (N.length > 1 && Q && k) C = C.filter(r => +r.n && Q === r.n * k);
  return C.length && C.every(r => nSec(r.sec) === nSec(C[0].sec)) ? C.find(r => r.conf !== 'r') || C[0] : null;
}
// Lo que tendría un dato que el Excel no trae: del plano (p) o de una suma (s)
function calculado(pf, k, tabla) {
  if (!vacio(pf?.[k]) || !pf?.sin?.includes(k)) return null;
  if (k === 'p_tot') { const a = mm(pf.p_t1), b = mm(pf.p_t2); return a == null && b == null || a !== a || b !== b ? null : { v: fmt((a || 0) + (b || 0), 0), de: 'suma' }; }
  if (!['sec', 'p_l1', 'p_l2', 'm_tipo'].includes(k)) return null;
  const f = vacio(pf.sec) ? deducida(pf, tabla) : filaDe(pf, tabla); if (!f) return null;
  const v = k === 'sec' ? f.sec : k === 'p_l1' ? f.l1 : k === 'p_l2' ? (f.l2 || (f.l1 && f.fibra ? (soloSur(pf) ? '2,5' : 'No aplica') : '')) : f.malla && pf.m_ap !== 'NO' ? 'MFI 3500-100' : '';
  return v ? { v, de: f.conf === 'r' ? 'plano, por verificar' : 'plano' } : null;
}
const MALLAS = { G: 'Gradiente a gradiente', P: 'Hasta piso', A: 'Acodamiento / acodamiento' };

// ---------- revisión ----------
const CRIT = ['pkIni', 'pkFin', 'fecha', 'sec', 'p_l1', 'p_tot', 'p_ft', 'm_m2', 'r_guia', 'r_rec', 's_guia', 's_rec'];
const critVal = (pf, k) => { const v = pf[k]; if (vacio(v)) return ''; if (k === 'fecha') return +fecha(v) || String(v); if (/guia/.test(k)) return String(v).trim(); if (k === 'sec') return nSec(v); const x = mm(v); return Number.isNaN(x) ? String(v) : x; };
const firma = pf => JSON.stringify([CRIT.map(k => critVal(pf, k)), (pf.paradas || []).map(p => [p.n, mm(p.pk)])]);

function revisar(pf, prev, next, tabla, hoy = new Date(), cad = null) {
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
    for (const kk of src ? [k, 'x_' + k] : [k]) if (Number.isNaN(mm(pf[kk])) && !(/^p_(l1|fl)$/.test(kk) && noAplica(pf[kk]))) { mal[kk] = 1; obs(0, 'Número mal escrito', `${g}, ${l}: "${pf[kk]}" no es un número válido.`); }

  // Datos generales
  const f = fecha(pf.fecha), hoy0 = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate());
  if (vacio(pf.labor)) falta('labor', 0, 'Labor', 'Falta la labor.');
  if (vacio(pf.fecha)) falta('fecha', 0, 'Fecha', 'La fecha está vacía.');
  else if (!f) { mal.fecha = 1; obs(0, 'Fecha', `"${pf.fecha}" no es una fecha válida (dd-mm-aaaa).`); }
  else if (f > hoy0) { mal.fecha = 1; obs(0, 'Fecha', `${pf.fecha} es una fecha futura.`); }
  else ok(0, 'Fecha', pf.fecha);
  // casi todos los PF se crean el mismo día o al siguiente: una fecha lejana suele ser un día o un mes mal elegido
  const cr = fecha(pf.creada), dd = f && cr ? Math.round((new Date(cr.getFullYear(), cr.getMonth(), cr.getDate()) - f) / 864e5) : 0;
  if (dd > 7 || dd < -2) ver(0, 'Fecha', `Dice ${pf.fecha} y el PF se creó el ${pf.creada}: ${Math.abs(dd)} días ${dd > 0 ? 'antes' : 'después'}. Confirma que sea la fecha correcta.`);
  const fx = fecha(pf.x_fecha);
  if (!vacio(pf.x_fecha) && !fx) { mal.x_fecha = 1; obs(0, 'Fecha de ejecución', `"${pf.x_fecha}" no es una fecha válida (dd-mm-aaaa).`); }
  else if (fx && f && fx > f) ver(0, 'Fecha de ejecución', `${pf.x_fecha} es posterior a la fecha del PF (${pf.fecha}).`);
  if (vacio(pf.turno)) falta('turno', 0, 'Turno', 'Falta el turno.'); else ok(0, 'Turno', pf.turno);
  if (prev && nLab(prev.labor) && nLab(pf.labor) && nLab(prev.labor) !== nLab(pf.labor)) obs(0, 'Labor', `El ${pPF} es de ${prev.labor}, no de ${pf.labor}. Se compara solo dentro de la misma labor.`);

  // Etapa 1. PK
  const a = mm(pf.pkIni), b = mm(pf.pkFin);
  if (a != null && b != null && a === a && b === b) {
    if (term && cierre(pf)) ok(1, 'Cierre de frente', `La parada dice "${pf.paradas[0].n}" y en ${fmt(Math.abs(b - a))} m no cabe otra fila de pernos. Los PK distintos están bien.`);
    else if (term) a === b ? ok(1, 'PK de término', `Inicial y final iguales: ${fmt(a)}.`) : (mal.pkIni = mal.pkFin = 1, obs(1, 'PK de término', `En término de labor el PK inicial y el final deben ser iguales; hay ${fmt(Math.abs(b - a))} m entre ellos.`));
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
    else if (Math.abs(x - y) <= CMS) ver(1, 'Empalme', `${tx} es ${fmt(x)} y ${ty} es ${fmt(y)}: ${fmt(Math.abs(x - y))} m de diferencia. Son centímetros: confirma cuál es el de la mensura.`);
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
  // filas de versiones anteriores del mismo plano (una posterior a la fecha no explica nada), para reconocer un PF hecho con una versión anterior
  const otras = posibles(pf, todas.filter(r => !vig.includes(r) && !(fr && fecha(r.rige) > fr) && (!cand.length || cand.some(c => planoBase(c.plano) === planoBase(r.plano)))));
  const desde = r => r?.rige ? `rige desde el ${r.rige}` : r?.visto ? `vigente al ${r.visto}` : 'sin fecha registrada';
  const pregunta = r => `Según ${cual} corresponde la ${corto(r.plano)} (${desde(r)}). Si se ejecutó antes, anota la fecha de ejecución.`;
  if (vacio(pf.plano)) { // el plano se agrega al final, cuando el PF va a firma
    if (sin('plano')) falta('plano', 2, 'Plano');
    else if (enFirma(pf)) ver(2, 'Plano', 'Ya está en firma y el plano viene vacío. Complétalo, o confirma en Dalux que lo tenga.');
    else na(2, 'Plano', 'Vacío por ahora. Se agrega antes de la firma.');
  }
  else {
    const mism = tabla.filter(r => r.plano && planoBase(r.plano) === planoBase(pf.plano)), aqui = mism.filter(r => calza(r.labor, pf.labor)), hoyR = aqui.filter(r => vig.includes(r));
    const us = cand.find(r => r.cam?.usa), suyo = us && planoBase(us.plano) === planoBase(pf.plano);
    if (suyo) ok(2, 'Plano', `${corto(pf.plano)}.${porC(us)}`);
    else if (us) ver(2, 'Plano', `Declara ${corto(pf.plano)} y la ${nomC(us.cam.usa)} del ${us.cam.usa.rige} manda fortificar según el ${corto(us.plano)}.`);
    else if (!mism.length) ver(2, 'Plano', `${pf.plano} no está en la tabla de planos. Confírmalo en Box.`);
    else if (!aqui.length) {
      if (cerrado(pf)) rut(2, 'Plano', `Declara ${pf.plano}. Hoy la tabla pone ${pf.labor} en otro plano; al firmarse pudo regir este.`);
      else if (todas.some(r => r.plano)) { mal.plano = 1; obs(2, 'Plano', `${pf.plano} no incluye ${pf.labor} según la tabla. Corresponde ${[...new Set(todas.filter(r => r.plano && vig.includes(r)).map(r => r.plano))].join(' o ') || 'otro plano'}.`); }
      else rut(2, 'Plano', `La tabla no registra ${pf.labor} en ${pf.plano}. ${todas[0]?.nota || 'Confírmalo en el plano.'}`);
    } else if (!hoyR.length && !fx && !f && aqui.some(r => r.fin && +fecha(r.fin) === +fecha(pf.creada))) rut(2, 'Plano', `Declara ${corto(pf.plano)}. Se creó el mismo día en que empezó a regir el plano nuevo, así que puede ir con el anterior.`);
    else if (!hoyR.length && aqui.some(r => r.fin)) ver(2, 'Plano', `Declara ${corto(pf.plano)}, que se usó en ${pf.labor} hasta el ${aqui.find(r => r.fin).fin}. Según ${cual} corresponde ${[...new Set(cand.map(r => corto(r.plano)))].join(' o ')}. Si se ejecutó antes, anota la fecha de ejecución.`);
    else if (!hoyR.length && mism.some(r => vig.includes(r))) ver(2, 'Plano', `La ${corto(mism.find(r => vig.includes(r)).plano)}, que regía para ${cual}, no incluye ${pf.labor}. Puede estar pendiente en el plano: confírmalo.`);
    else if (!hoyR.length) rut(2, 'Versión del plano', `La tabla no tiene una versión de ${corto(pf.plano)} para ${cual}. La más antigua ${desde(aqui.filter(r => r.rige).sort((x, y) => fecha(x.rige) - fecha(y.rige))[0])}.`);
    else {
      const v = planoVer(pf.plano), vs = [...new Set(hoyR.map(r => planoVer(r.plano)))], vt = Math.max(...vs.map(x => x ?? -1)), rg = hoyR.find(r => planoVer(r.plano) === v) || hoyR[0];
      if (v == null) (cerrado(pf) ? rut : ver)(2, 'Versión del plano', `${pf.plano} no indica versión.${vt >= 0 ? ` Para ${cual} corresponde la _${vt}.` : ' Confírmala en Box.'}`);
      else if (vt < 0) rut(2, 'Versión del plano', `La tabla no registra el número de versión de este plano. Confirma la _${v} en Box.`);
      else if (vs.includes(v)) vs.length > 1 ? rut(2, 'Versión del plano', `Declara la _${v}. Falta la fecha en que cambió la versión anterior para saber cuál regía.`) : ok(2, 'Versión del plano', `_${v}, ${desde(rg)}.`);
      else if (v < vt) fx ? (mal.plano = 1, obs(2, 'Versión del plano', `Declara la _${v} y en la fecha de ejecución ya regía la _${vt} (${desde(rg)}).`)) : ver(2, 'Versión del plano', `Declara la _${v}. ${pregunta(rg)}`);
      else ver(2, 'Versión del plano', `Declara la _${v}, y para ${cual} la tabla indica la _${vt}. Si la _${v} ya regía, agrégala en Planos.`);
    }
  }
  const secs = [...new Set(cand.filter(r => r.sec).map(r => r.sec))];
  if (!S) falta('sec', 2, 'Sección', 'Falta la sección.' + (secs.length ? ` La tabla indica ${secs.join(' o ')}.` : ''));
  else if (!secs.length) rut(2, 'Sección', `La tabla no tiene sección registrada para ${pf.labor || 'esta labor'}. Confirma ${pf.sec} en el plano.`);
  else if (!secs.some(s => mismaSec(s, S))) {
    const d = `Declara ${pf.sec} y para ${term ? 'término de labor' : 'avance'} corresponde ${secs.join(' o ')}.`, w = !fx && otras.find(r => mismaSec(r.sec, S));
    if (w) ver(2, 'Sección', `${pf.sec} es de otra versión (${corto(w.plano)}). ${pregunta(cand[0])}`);
    else if (cand.some(r => r.sec && duro(r))) { mal.sec = 1; obs(2, 'Sección', d); } else ver(2, 'Sección', d + ' Esa fila de la tabla está por verificar.');
  } else if (secs.length > 1) rut(2, 'Sección', `${pf.sec} es posible, pero esta labor tiene ${secs.join(' y ')}. ${fila?.nota || 'Confirma en el plano según el PK.'}`);
  else duro(fila) ? ok(2, 'Sección', `${pf.sec} corresponde a la labor.`) : rut(2, 'Sección', `${pf.sec} coincide con la tabla, pero esa fila está por verificar.`);
  // Compara un dato con lo que pide el plano en la versión que regía. juzga devuelve true si coincide
  const alt = fila ? cand.filter(r => nSec(r.sec) === nSec(fila.sec) && planoBase(r.plano) === planoBase(fila.plano)) : [], ant = fila ? otras.filter(r => nSec(r.sec) === nSec(fila.sec)) : [];
  const conPlano = (e, k, t, x, c, uni, donde = '', marca = () => mal[k] = 1) => {
    const V = [...new Set(alt.map(r => mm(r[c])).filter(y => y != null))]; if (!V.length || x !== x) return;
    const q = y => fmt(y, 0) + uni, xc = alt.map(r => r.cam?.[c]).find(Boolean), d = `${donde || 'PF'} ${x == null ? 'vacío' : q(x)}, sección ${fila.sec} pide ${V.map(q).join(' o ')}.${xc ? porC({ cam: { [c]: xc } }, c) : ''}`;
    if (V.includes(x)) return V.length === 1 ? ok(e, t, d) : rut(e, t, `${donde || 'PF'} ${q(x)}. Según la versión, la sección ${fila.sec} pide ${V.map(q).join(' o ')}: falta la fecha del cambio en Planos.`);
    const w = !fx && !xc && ant.find(r => mm(r[c]) === x);
    if (w) return ver(e, t, `${donde || 'PF'} ${q(x)}, que es lo que pedía ${/_ANTERIOR$/i.test(w.plano) ? 'una versión anterior' : 'la ' + corto(w.plano)}. ${pregunta(fila)}`);
    if (duro(fila) || xc) { marca(); obs(e, t, d); if (x == null) R.at(-1).vac = 1; } else ver(e, t, d + ' Dato por verificar en el plano.');
  };
  for (const x of cambiosDe(pf)) na(2, nomC(x), `${x.rige ? x.rige + ': ' : ''}${x.tema || ''}${x.manda ? '' : ' No cambia pernos, malla ni shotcrete.'}`);

  // Etapas 3 y 6. Shotcrete contra la guía
  const shot = (e, p, n) => {
    const ap = pf[p + '_ap'];
    const G = String(pf[p + '_guia'] ?? '').trim();
    if (G) { const N = G.match(/\d+/g) || [];
      if (N.some(x => x.length !== 6) || !N.length) { mal[p + '_guia'] = 1; ver(e, 'N° de guía', `"${G}": las guías tienen 6 dígitos. Revisa si falta o sobra alguno.`); }
      if (/[\/\-,;]$/.test(G)) { mal[p + '_guia'] = 1; obs(e, 'N° de guía', `Dice "${G}" y termina en signo. Falta la otra guía o sobra el signo.`); } }
    if (vacio(ap) && sin(p + '_ap') && p === 's' && !sin('s_guia') && pf.m_ap === 'SI') return falta('s_guia', e, n, 'Lleva malla y no tiene guía de shotcrete sobre malla.');
    if (vacio(ap)) return sin(p + '_ap') ? falta(p + '_ap', e, n) : verVac(e, n, 'Indica si aplica o no.');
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
    // sin sección anotada también se compara, si todas las secciones posibles piden lo mismo
    const Q = fila ? [fila] : cand.filter(r => mm(r.esp) != null), pe = Q.length && Q.every(r => mm(r.esp) === mm(Q[0].esp)) ? { esp: Q[0].esp, capa: Q.every(r => r.capa === Q[0].capa) ? Q[0].capa : '', q: fila ? `la sección ${fila.sec}` : 'el plano' } : null;
    if (p === 's' && pe && !vacio(pf.s_esp)) {
      /* El espesor del plano es el total. Va en una sola capa (70 o 75) o en dos: 50 más 20, 40 más 30 o 50 más 25 (Rodrigo, 28 y 31-12-2026).
         Una segunda capa del espesor completo no se suma con la primera: sobra una de las dos */
      const x = mm(pf.s_esp), y = pf.r_ap === 'NO' ? null : mm(pf.r_esp), dos = y > 0, tot = dos ? x + y : x, c2 = mm(pe.capa), c1 = c2 == null ? null : mm(pe.esp) - c2, T = 'Espesor según plano', q = v => fmt(v, 0), marca = () => { mal.s_esp = 1; if (dos) mal.r_esp = 1; };
      const suma = `${q(y)} mm de primera capa más ${q(x)} mm de segunda dan`, par = capasDe(mm(pe.esp), c2), dice = par.map(([a, b]) => `${q(a)} más ${q(b)}`).join(' o '), pide = `${pe.q[0].toUpperCase() + pe.q.slice(1)} pide ${pe.esp} mm: una sola capa de ${pe.esp}${dice ? `, o dos de ${dice}` : ''}.${porC(Q[0], 'esp', 'capa')}`;
      if (!dos && x !== mm(pe.esp) && par.some(([, b]) => b === x)) ver(e, T, `Hay ${q(x)} mm sobre malla, que es una segunda capa, y falta anotar la primera sobre roca. ${pide}`);
      else if (!dos && pf.r_ap === 'SI' && x < mm(pe.esp)) ver(e, T, `Hay ${q(x)} mm sobre malla y falta anotar el espesor de la primera capa. ${pide}`);
      else if (dos && c2 != null && tot === mm(pe.esp) && x !== c2) ver(e, T, `Tiene ${q(y)} mm de primera capa y ${q(x)} mm de segunda. Completan los ${pe.esp} mm, pero ${pe.q} las reparte en ${q(c1)} más ${q(c2)}.`);
      else if (dos && (x === mm(pe.esp) || y === mm(pe.esp))) { const d = `Tiene ${q(y)} mm de primera capa y ${q(x)} mm de segunda. ${pide} Si es una sola, borra la ${x === mm(pe.esp) ? 'primera' : 'segunda'} capa en Dalux. Si son dos, corrige la ${x === mm(pe.esp) ? 'segunda' : 'primera'}.`; if (!fila || duro(fila)) { marca(); obs(e, T, d); } else ver(e, T, d + ' Dato por verificar en el plano.'); }
      else if (!fila) tot === mm(pe.esp) ? ok(e, T, `${dos ? `${suma} ` : 'PF '}${q(tot)} mm, igual que el plano.`) : ver(e, T, `${dos ? `${suma} ` : 'PF '}${q(tot)} mm y el plano pide ${pe.esp} mm en total.`);
      else conPlano(e, 's_esp', T, tot, 'esp', ' mm', dos ? suma : '', marca);
    }
  };
  shot(3, 'r', 'Shotcrete sobre roca');

  // Etapa 4. Pernos
  const P = pf.paradas || [], fib = pf.p_fib === 'SI', secI = S === 'I' && (!fila || fila.fibra);
  const l1 = noAplica(pf.p_l1) ? null : mL(pf.p_l1), LG = fila ? null : largosPF(pf, tabla), l2x = noAplica(pf.p_l2) ? null : mL(pf.p_l2), giro = fila && mm(fila.l2) != null && l1 === mm(fila.l2) && l2x === mm(fila.l1); // con dos largos, el orden de los casilleros da lo mismo
  const mI = (() => { if (!secI) return null; const L = [[l1, mm(pf.p_t1) || 0], [l2x, mm(pf.p_t2) || 0]], de = y => L.reduce((s, [l, n]) => s + (l === y ? n : 0), 0), F = mm(pf.p_ft) || 0, k = (pf.paradas || []).length; return { a: de(3500), b: de(2500), F, k, otro: L.find(([l, n]) => n > 0 && l != null && l !== 3500 && l !== 2500), bien: k > 0 && de(3500) === 6000 * k && F === fibraI(pf) * k && de(2500) + F === 6000 * k }; })();
  const t1 = mm(pf.p_t1), t2 = vacio(pf.p_l2) ? mm(pf.p_t2) ?? 0 : noAplica(pf.p_l2) ? 0 : mm(pf.p_t2), tot = mm(pf.p_tot), ft = fib ? mm(pf.p_ft) : 0;
  if (pf.p_def === 'NO' && (t1 > 0 || t2 > 0)) ver(4, 'Tipo de perno', 'No es el helicoidal A440-280H de 22 mm cada 1,2 m que viene por defecto.');
  if (pf.p_items === 'NO') ver(4, 'Ítems 2.0 a 2.9', 'Hay alguno que no está en SI.');
  if (l1 == null && !vacio(pf.p_l1)) { if (mm(pf.p_t1) > 0) { mal.p_l1 = 1; obs(4, 'Largo perno 1', `Dice "${pf.p_l1}" y tiene ${fmt(mm(pf.p_t1), 0)} pernos anotados.`); } }
  else if (l1 == null) falta('p_l1', 4, 'Largo perno 1', 'Está vacío.');
  else if (mI && !mI.otro) ok(4, 'Largo de pernos', 'De 3,5 y 2,5 m, como lleva la sección I.');
  else if (giro) ok(4, 'Largo de pernos', `${fmt(l1, 0)} y ${fmt(l2x, 0)} m, como pide la sección ${fila.sec}.`);
  else if (alt.some(r => mm(r.l1) != null)) conPlano(4, 'p_l1', 'Largo perno 1', l1, 'l1', ' m');
  else if (!LG || LG.s === 'np') rut(4, 'Largo perno 1', `Confirma ${fmt(l1, 0)} m en el plano: la tabla de planos no trae ese dato para esta labor.`);
  if (secI) {
    /* El plano pide 6 pernos de 3,5 m y 6 de fibra de 2,5 m por fila. En la C-51 la mitad de los de 2,5 m son helicoidales (ver soloSur).
       Antes de diciembre se firmaron muchos sin fibra: lo que no calza lo decide una persona */
    if (!mI.F && (!sin('p_ft') || !sin('p_fib'))) (mI.a || mI.b ? ver : verVac)(4, 'Pernos de fibra', `La sección I lleva ${fibraI(pf) / 1000} pernos de fibra de 2,5 m por fila y este PF no trae ninguno.`);
    else if (mI.F && mI.k && !mI.bien) ver(4, 'Pernos de sección I', `En ${mI.k} ${mI.k === 1 ? 'fila van' : 'filas van'} ${6 * mI.k} de 3,5 m y ${6 * mI.k} de 2,5 m, ${soloSur(pf) ? `con ${3 * mI.k} de fibra, porque la C-51 solo tiene zanjas al sur` : 'todos de fibra'}. Tiene ${fmt(mI.a, 0)} de 3,5 m, y de 2,5 m ${fmt(mI.b, 0)} helicoidales y ${fmt(mI.F, 0)} de fibra.`);
    if (!fib) { if (sin('p_fib') && sin('p_ft')) falta('p_fib', 4, 'Pernos de fibra'); }
    else mm(pf.p_fl) === 2500 ? ok(4, 'Largo fibra', '2,5 m.') : vacio(pf.p_fl) && sin('p_fl') ? falta('p_fl', 4, 'Largo fibra') : (mal.p_fl = 1, obs(4, 'Largo fibra', `Debe ser 2,5 m${vacio(pf.p_fl) ? ' y está vacío' : ', no ' + pf.p_fl}.`));
  } else {
    /* Acarreo: hasta 6 por fila, los pernos 1 a 6 de la caja donde se abrirá una GAC. Es solo informativo (Rodrigo, 01-01-2027) */
    if (fib && /^XCA/.test(nLab(pf.labor)) && ft > 0 && ft % 6000 === 0 && ft <= 6000 * P.length) ok(4, 'Pernos de fibra', `Tiene ${fmt(ft, 0)} de fibra: los pernos 1 a 6 de ${ft === 6000 ? 'una fila' : ft / 6000 + ' filas'}, para la apertura de una GAC.`);
    else if (fib && fila && !fila.fibra && mm(fila.l1) != null) ver(4, 'Pernos de fibra', `Tiene ${ft ? fmt(ft, 0) + ' pernos' : 'pernos'} de fibra y la sección ${fila.sec} del ${corto(fila.plano)} no los pide.`);
    else if (fib && vacio(pf.sec) && sin('sec')) falta('sec', 4, 'Pernos de fibra según sección'); else if (fib) ver(4, 'Pernos de fibra', `Marca pernos de fibra en sección ${pf.sec || 'sin indicar'}. En la tabla solo la sección I los lleva.`);
    if (fila && mm(fila.l2) != null && !giro) vacio(pf.p_l2) && sin('p_l2') ? falta('p_l2', 4, 'Largo perno 2') : conPlano(4, 'p_l2', 'Largo perno 2', l2x, 'l2', ' m');
  }
  if (LG?.s === 'nc') rut(4, 'Largo de pernos', `Tiene ${LG.i}. No está cargado el plano que regía en su fecha, así que no se compara con el de hoy.`);
  else if (LG?.P && LG.i) { const d = `Tiene ${LG.i} y el plano pide ${LG.P.t}${LG.P.f ? ` (sección ${LG.P.f.sec}, ${corto(LG.P.f.plano)})` : ''}.${porC(LG.P.f, 'l1', 'l2')}`;
    if (LG.s === 'ok') ok(4, 'Largo de pernos', d); else if (LG.s === 'mal') { mal.p_l1 = 1; obs(4, 'Largo de pernos', d); } else if (LG.s === 'ver') ver(4, 'Largo de pernos', d + ' Dato por verificar en el plano.'); }
  if (/APLICA/.test(norm(pf.p_l2)) && mm(pf.p_t2) > 0) { mal.p_l2 = 1; obs(4, 'Largo perno 2', `Dice "${pf.p_l2}" y tiene ${fmt(mm(pf.p_t2), 0)} pernos anotados.`); }
  if (l1 != null && l1 === l2x && mm(pf.p_t2) > 0) ver(4, 'Largo 1 y Largo 2', `Los dos dicen ${fmt(l1, 0)} m. Si son del mismo largo, van juntos en Largo 1.`);
  if (t1 != null && t2 != null && tot != null && t1 === t1 && t2 === t2 && tot === tot)
    t1 + t2 === tot ? ok(4, 'TOTAL', `${fmt(tot, 0)} helicoidales.`) : ft > 0 && t1 + t2 + ft === tot ? ok(4, 'TOTAL', `${fmt(tot, 0)}, con los ${fmt(ft, 0)} de fibra.`) : /* desde el 27-12-2026 Dalux suma también la fibra */ (mal.p_tot = 1, obs(4, 'TOTAL', `Los helicoidales suman ${fmt(t1 + t2, 0)} y el TOTAL dice ${fmt(tot, 0)}.`));
  else if (tot == null) falta('p_tot', 4, 'TOTAL', 'Está vacío.');
  else if (sin('p_t1') || sin('p_t2')) falta(sin('p_t1') ? 'p_t1' : 'p_t2', 4, 'Total por largo');
  else if (t1 == null || t2 == null) ver(4, 'TOTAL', 'Falta el total de perno 1 o de perno 2 para sumar.');
  const mp = P.map(() => ({}));
  // Sin el detalle de paradas (lista de Dalux) se comprueba que los pernos alcancen para paradas completas
  const cnt = P.length; // con las filas a la vista se sabe cuántas son; sin ellas se estima por el largo del tramo
  if ((cnt ? sin('p_b') && P.every(p => vacio(p.b)) : sin('paradas')) && !sin('p_t1')) {
    const h1 = t1 || 0, h2 = mm(pf.p_t2) || 0, fb = mm(pf.p_ft) || 0, Q = (h1 + h2 + fb) / 1000, d = [h1 && fmt(h1, 0) + ' de largo 1', h2 && fmt(h2, 0) + ' de largo 2', fb && fmt(fb, 0) + ' de fibra'].filter(Boolean).join(' y ');
    const ns = L => [...new Set(L.filter(r => !S || !r.sec || mismaSec(r.sec, S)).map(r => +r.n).filter(Boolean))], N = ns(cand), la = a != null && b != null ? b - a : null, c0 = la == null ? 0 : Math.floor(la / PASO);
    const cabe = n => term ? Q === n : cnt ? Q === n * cnt : Q % n === 0 && (la == null || Q / n === c0 || Q / n === c0 + 1), si = N.find(cabe), mu = N.find(n => Q % n === 0);
    if (!Q) falta('p_t1', 4, 'Total de pernos', 'No tiene pernos anotados.');
    else if (!N.length) rut(4, 'Pernos por parada', `Son ${Q} pernos. La tabla de planos no trae cuántos van por parada en esta labor.`);
    else if (si) ok(4, 'Pernos por parada', term ? `${Q} pernos de frente.` : `${Q} pernos: ${Q / si} paradas de ${si}.`);
    else if (term) ver(4, 'Pernos de frente', `Tiene ${Q} y el plano pide ${N.join(' o ')}.`);
    else if (cnt) ver(4, 'Pernos por parada', `Tiene ${Q} pernos (${d}) en ${cnt} ${cnt === 1 ? 'fila' : 'filas'}${Q % cnt ? '' : `, ${Q / cnt} por fila`}. El plano pide ${N.map(n => n * cnt).join(' o ')}: ${N.join(' o ')} por fila.${porC(cand.find(r => r.cam?.n || r.cam?.usa), 'n')}${N.some(n => Q % n === 0 && Q / n > cnt) ? ` Alcanza para ${N.map(n => Q / n).find(x => x > cnt && x % 1 === 0)} filas: puede faltar anotar una.` : ''}${ns(otras).some(cabe) ? ' Sí calza con otra versión del plano.' : ''}`);
    else if (mu) ver(4, 'Pernos por parada', `${Q} pernos son ${Q / mu} paradas de ${mu}, pero en ${fmt(la)} m caben ${c0} o ${c0 + 1}.`);
    else ver(4, 'Pernos por parada', `Tiene ${Q} pernos (${d}) y no alcanza para paradas completas de ${N.join(' o ')}.${ns(otras).some(cabe) ? ' Sí calza con otra versión del plano.' : ''}`);
    if (!h1 && h2) ver(4, 'Largo 1 y Largo 2', `Largo 1 ${/APLICA/.test(norm(pf.p_l1)) ? 'dice "No aplica"' : 'está en 0'} y los ${fmt(h2, 0)} helicoidales quedaron en Largo 2. Lo normal es partir por Largo 1.`);
  }
  // un avance corto puede quedar entre dos filas: sin pernos, con los dos largos en "no aplica", está completo
  if (!P.length && noAplica(pf.p_l1) && noAplica(pf.p_l2) && !(t1 > 0) && !(t2 > 0) && !fib && !cuadra(pf, prev, next, cad)?.E.length) na(4, 'Detalle de pernos', 'No lleva pernos: en este avance no cae ninguna fila.');
  else if (!P.length) falta('paradas', 4, 'Detalle de pernos', 'Está vacío.' + (cuadra(pf, prev, next, cad)?.E.length ? ` Corresponde ${cuadra(pf, prev, next, cad).E.map(fFila).join('; ')}.` : '') + (tot ? ` Declara un total de ${fmt(tot, 0)}.` : ''));
  else {
    let suma = 0, leido = true; const NP = [...new Set((alt.length ? alt : cand.filter(r => !S || !r.sec || mismaSec(r.sec, S))).map(r => +r.n).filter(Boolean))], n0 = NP.length === 1 ? NP[0] : 0, fm = [];
    P.forEach((p, i) => {
      const L = pernos(p.b), q = p.n || i + 1;
      if (vacio(p.b) && sin('p_b')) { leido = false; if (!i) falta('p_b', 4, 'N° de pernos por parada'); return; }
      if (!L || !L.length) { leido = false; mp[i].b = 1; obs(4, 'Parada ' + q, L ? 'No tiene N° de pernos marcados.' : `"${p.b}" no se entiende como lista de pernos.`); if (L) R.at(-1).vac = 1; return; }
      suma += L.length;
      if (new Set(L).size !== L.length) { mp[i].b = 1; obs(4, 'Parada ' + q, 'Tiene un N° de perno repetido.'); }
      if (NP.length && !NP.includes(L.length)) { mp[i].b = 1; const no = n0 ? Array.from({ length: n0 }, (_, j) => j + 1).filter(x => !L.includes(x)) : [], de = L.filter(x => n0 && x > n0);
        fm.push(`la fila ${q} marca ${L.length}${de.length ? ` y llega al ${Math.max(...de)}` : no.length && no.length < 4 ? ` y falta el ${no.join(', el ')}` : ''}`); }
      else if (NP.length && Math.max(...L) > Math.max(...NP)) { mp[i].b = 1; ver(4, 'Parada ' + q, `Marca el perno ${Math.max(...L)} y la sección tiene ${Math.max(...NP)}.`); }
    });
    // el detalle de Dalux se suma aunque no se pueda separar por fila
    if (!leido && sin('p_b') && mm(pf.p_det) > 0) { suma = mm(pf.p_det) / 1000; leido = true; }
    const pideN = n0 && !term ? ` El plano pide ${n0 * P.length}: ${n0} por fila.` : n0 ? ` El plano pide ${n0}.` : '', enN = n0 * (term ? 1 : P.length), frase = fm.length ? ' ' + (fm.join('; ') + '.').replace(/^l/, 'L') : '';
    const tt = tot ?? (sin('p_tot') && t1 != null && t2 != null ? t1 + t2 : null);
    if (leido && tt != null && tt === tt && ft != null && ft === ft) {
      const dec = (t1 != null && t2 != null && t1 + t2 + ft === tt ? tt : tt + ft) / 1000;
      if (suma !== dec) { mal.p_tot = 1; obs(4, 'Total contra detalle', `El detalle marca ${suma} pernos y los totales suman ${dec}.${pideN}${enN && suma === enN ? ' El detalle está bien: corrige el total.' : enN && dec === enN ? ' El total está bien: revisa el detalle.' : ''}${frase}`); }
      else if (fm.length) ver(4, 'Pernos por parada', `${frase.trim()}${pideN} Puede ser un inicio o una llegada en diagonal: confírmalo.`);
      else ok(4, 'Total contra detalle', `${suma} pernos en ${P.length} ${P.length === 1 ? 'parada' : 'paradas'}.`);
    } else if (fib && ft == null) falta('p_ft', 4, 'Cantidad fibra', 'Está vacía.');
    if (secI && sin('p_o') && P.every(p => vacio(p.o))) falta('p_o', 4, 'Observación obligatoria');
    else if (secI && soloSur(pf)) rut(4, 'Observación obligatoria', 'Confirma que diga cuáles son los 3 pernos de fibra de cada fila: van al lado sur.');
    else if (secI) {
      const mala = P.filter(p => norm(p.o).replace(/\s/g, '').replace(/\.$/, '') !== norm(OBS_I).replace(/\s/g, ''));
      mala.forEach(p => mp[P.indexOf(p)].o = 1);
      mala.length ? obs(4, 'Observación obligatoria', `Parada ${mala.map(p => p.n || '?').join(', ')}: debe decir "${OBS_I}".`) : ok(4, 'Observación obligatoria', 'Está en todas las paradas.');
    }
    // Numeración y PK. Las filas se siguen por su número: hacia PK menor el número también sube y el PK baja
    const L = numeros(pf), con = L.every(x => x.n != null), sg = menor ? -1 : 1, q = x => 'Parada ' + (P[x.i].n || x.i + 1);
    if (con) L.sort((x, y) => x.n - y.n);
    const N = L.map(x => x.n), lados = p => { const F = numeros(p).filter(x => x.n > 0 && x.k >= 0 && x.k != null); return !esFrente(p) && F.length ? F : null; }, pv = sigue && lados(prev), nx = lados(next);
    const cua = !term && con && L.length ? cuadra(pf, prev, next, cad) : null, dirMal = cua && !cad?.de && sentido(pf) && sentido(pf) !== (pf.dir || 'PK mayor');
    if (dirMal) ver(4, 'Sentido de avance', `Los números suben y el PK ${menor ? 'también sube' : 'baja'}: eso es avanzar hacia ${menor ? 'PK mayor' : 'PK menor'}. Revisa "Avanza hacia".`);
    if (cua) { // cada fila anotada contra la que corresponde según el avance
      const dice = `${cua.E.length === 1 ? 'Corresponde 1 fila' : `Corresponden ${cua.E.length} filas`}: ${cua.E.map(fFila).join('; ')}.`;
      for (const x of cua.X) { if (x.ok) continue; if (x.f) { if (x.mn || !x.e) mp[x.f.i].n = 1; if (x.mk || !x.e) mp[x.f.i].pk = 1; } obs(4, x.e ? `Fila ${x.f?.t || x.e.n}` : 'Fila de más', x.d); }
      for (const x of cua.ac) { ok(4, 'Excepción aceptada', dAcep(x)); R.at(-1).ac = 1; }
      if (!cua.malas && !cua.ac.length) ok(4, 'Filas de pernos', `${dice} Lo anotado está correcto.`);
      if (cua.extra.length) (cerrado(prev) && !cua.malas ? rut : ver)(4, `Fila de más en el ${pPF}`, `El ${pPF} termina en ${fmt(cua.pe)} y anota ${cua.extra.length === 1 ? 'la fila' : 'las filas'} ${cua.extra.map(fFila).join(' y ')}, fuera de su avance. ${cua.malas ? 'Míralo antes de corregir este PF.' : cua.X.some(x => x.f && cua.extra.some(z => z.k === x.f.k)) ? `Esa fila es de este PF, que la tiene bien. Lo que sobra está en el ${pPF}.` : 'Este PF siguió desde ahí.'}`);
      if (cua.salto) (cerrado(prev) && !cua.malas ? rut : ver)(4, `Fila que falta en el ${pPF}`, `Entre la última fila del ${pPF} y el inicio de este PF cabe otra en ${fPk(cua.salto)} y no está anotada.`);
      if (cua.base.de === 'propia') rut(4, 'Numeración', prev && !esFrente(prev) ? (sigue ? `Faltan las paradas del ${pPF} para comparar.` : `El ${pPF} no toca a este PF, así que no se compara la numeración.`) : `Parte en ${N[0]} sin PF anterior cargado.`);
      if (nx && cua.sig && cua.base.de !== 'next' && cua.base.de !== 'cad' && !cua.malas) { const z = nx.reduce((m, x) => x.n < m.n ? x : m); z.n === cua.sig.n ? ok(4, 'Numeración', `Calza con la ${z.n} del PF-${nPF(next.pf)}.`) : obs(4, 'Numeración', `Termina en ${N.at(-1)} y el PF-${nPF(next.pf)} parte en ${z.n}.`); }
    } else {
    if (!con && !term) ver(4, 'Numeración', `Hay una parada sin número correlativo ("${P[L.find(x => x.n == null).i].n ?? ''}").`);
    if (con && !term) {
      const seg = N.every((n, i) => !i || n === N[i - 1] + 1);
      if (!seg) { L.forEach((x, i) => { if (i && x.n !== N[i - 1] + 1) mp[x.i].n = 1; }); obs(4, 'Numeración', `No es correlativa: ${N.join(', ')}.`); }
      if (pv) { const u = Math.max(...pv.map(p => p.n)), d = `El ${pPF} terminó en la parada ${u}`;
        N[0] === u + 1 ? seg && ok(4, 'Numeración', `${d}; este sigue con ${N.join(', ')}.`) : (mp[L[0].i].n = 1, obs(4, 'Numeración', `${d}. Este debe partir en ${u + 1}, no en ${N[0]}.`)); }
      else if (prev && !esFrente(prev)) rut(4, 'Numeración', sigue ? `Faltan las paradas del ${pPF} para comparar.` : `El ${pPF} no toca a este PF, así que no se compara la numeración.`);
      else if (N[0] !== 1) rut(4, 'Numeración', `Parte en ${N[0]} sin PF anterior cargado.`);
      if (nx) { const z = Math.min(...nx.map(p => p.n)); N.at(-1) + 1 === z ? ok(4, 'Numeración', `Calza con la ${z} del PF-${nPF(next.pf)}.`) : (mp[L.at(-1).i].n = 1, obs(4, 'Numeración', `Termina en ${N.at(-1)} y el PF-${nPF(next.pf)} parte en ${z}.`)); }
    }
    let raro = 0; const lee = x => x.k != null && x.k === x.k, malK = (x, d) => { mp[x.i].pk = 1; obs(4, q(x), d); };
    L.forEach((x, i) => {
      if (x.k == null) { raro = 1; return malK(x, 'Falta el PK.'); }
      if (!lee(x)) { raro = 1; return malK(x, `PK mal escrito: "${P[x.i].pk}".`); }
      const f = a != null && x.k < a ? a - x.k : b != null && x.k > b ? x.k - b : 0; // hasta 10 cm del borde se acepta: es el redondeo a un decimal
      if (f > BORDE) { raro = 1; malK(x, `PK ${fmt(x.k, 1)} queda fuera del tramo ${fmt(a) || '(vacío)'} a ${fmt(b) || '(vacío)'}.`); }
    });
    const pasos = term || !con ? [] : L.slice(1).map((x, i) => [x, L[i]]).filter(([x, y]) => lee(x) && lee(y)).map(([x, y]) => [x, y, (x.k - y.k) * sg]);
    if (pasos.length && pasos.every(([, , d]) => d === -PASO)) ver(4, 'Sentido de avance', `Los números suben y el PK ${menor ? 'también sube' : 'baja'}: eso es avanzar hacia ${menor ? 'PK mayor' : 'PK menor'}. Revisa "Avanza hacia".`);
    else for (const [x, y, d] of pasos) if (d !== PASO) malK(x, d <= 0 ? `PK ${fmt(x.k, 1)} no ${menor ? 'baja' : 'sube'} respecto a la parada anterior, que está en ${fmt(y.k, 1)}.` : `Está a ${fmt(d)} m de la parada anterior; debe ser 1,2 m.`);
    if (!raro && a != null && b != null) { const K = L.map(x => x.k); ok(4, 'Paradas dentro del tramo', `${fmt(Math.min(...K), 1)} a ${fmt(Math.max(...K), 1)}.`); }
    else if (L.every(lee) && (a == null || b == null)) ver(4, 'Paradas dentro del tramo', 'Falta un PK del tramo para comprobarlo.');
    if (!term && L.every(lee)) {
      if (pasos.length && pasos.every(([, , d]) => d === PASO)) ok(4, 'Separación de paradas', 'Todas a 1,2 m.');
      const une = (F, nom, antes) => { if (!F) return; const G = F.map(p => p.k), K = L.map(x => x.k), abajo = antes === !menor, x = abajo ? Math.max(...G) : Math.max(...K), y = abajo ? Math.min(...K) : Math.min(...G), d = y - x;
        d === PASO ? ok(4, 'Separación con ' + nom, '1,2 m.') : (mp[L.find(z => z.k === (abajo ? y : x)).i].pk = 1, obs(4, 'Separación con ' + nom, `Hay ${fmt(d)} m entre ${fmt(x, 1)} y ${fmt(y, 1)}; debe ser 1,2 m.`)); };
      une(pv, 'el ' + pPF, true); if (next) une(nx, 'el PF-' + nPF(next.pf), false);
    }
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
    else if (/^OTRO/.test(norm(pf.m_inst))) rut(5, 'Instalación', `Dice "${pf.m_inst}". Confírmalo en Dalux.`);
    else if (fila && fila.malla) { const d = `PF "${pf.m_inst}", sección ${fila.sec} pide "${MALLAS[fila.malla]}".${porC(fila, 'malla')}`; pf.m_inst === MALLAS[fila.malla] ? ok(5, 'Instalación', `${pf.m_inst}, según la sección.`) : duro(fila) ? (mal.m_inst = 1, obs(5, 'Instalación', d)) : ver(5, 'Instalación', d + ' Dato por verificar en el plano.'); }
    else if (term && pf.m_inst === MALLAS.G) { mal.m_inst = 1; obs(5, 'Instalación', 'El término de labor exige malla hasta piso, no gradiente a gradiente.'); }
    else if (prev && !vacio(prev.m_inst) && prev.tipo === pf.tipo && prev.m_inst !== pf.m_inst) ver(5, 'Instalación', `Dice "${pf.m_inst}" y el ${pPF} tiene "${prev.m_inst}". Confirma cuál pide el plano.`);
    else rut(5, 'Instalación', `Confirma "${pf.m_inst}" en el plano: la tabla no lo registra.`);
    const dif = [0, 1, 2, 3, 4].filter(i => prev && !vacio(prev['m_3' + i]) && prev['m_3' + i] !== pf['m_3' + i] && !(sin('m_3' + i) && vacio(pf['m_3' + i]))), nada = [0, 1, 2, 3, 4].filter(i => vacio(pf['m_3' + i]));
    if (dif.length) ver(5, 'Ítems de malla', `Distintos al ${pPF}: ${dif.map(i => '3.' + i).join(', ')}.`);
    else if (nada.length) [0, 1, 2, 3, 4].some(i => sin('m_3' + i)) ? falta('m_3' + [0, 1, 2, 3, 4].find(i => sin('m_3' + i)), 5, 'Ítems de malla') : ver(5, 'Ítems de malla', `Sin marcar: ${nada.map(i => '3.' + i).join(', ')}.`);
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
  const avisos = [], menor = (o.dir || prev.dir) === 'PK menor', baja = o.baja ? -1 : 1, pf = nuevo({ labor: prev.labor, dir: o.dir || prev.dir || 'PK mayor', tipo: o.termino ? 'Término de labor' : 'Avance', fecha: o.fecha || '', turno: o.turno || '' });
  for (const k of ['area', 'plano', 'sec', 'p_def', 'p_l1', 'p_l2', 'p_fib', 'p_fl', 'p_items', 'm_tipo', 'm_inst', 'm_30', 'm_31', 'm_32', 'm_33', 'm_34']) pf[k] = prev[k] ?? '';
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
  if (!o.sec) { const s = [...new Set(candidatas(pf, tabla).filter(r => r.sec && r.conf !== 'r').map(r => r.sec))]; if (s.length === 1 && nSec(s[0]) !== nSec(pf.sec)) { avisos.push(prev.sec ? `La sección pasa de ${prev.sec} a ${s[0]} según la tabla de planos.` : `La sección ${s[0]} sale de la tabla de planos. Confírmala.`); pf.sec = s[0]; } else if (s.length > 1 && vacio(pf.sec)) { const d = deducida(prev, tabla); if (d && s.includes(d.sec)) { pf.sec = d.sec; avisos.push(`La sección ${d.sec} es la que calza con los pernos del PF-${nPF(prev.pf)}. Confírmala.`); } } }
  const fila = filaDe(pf, tabla), I = nSec(pf.sec) === 'I';
  if (fila) { if (fila.l1) pf.p_l1 = fila.l1; if (!I) pf.p_l2 = fila.l2 || 'No aplica'; if (fila.malla) pf.m_inst = MALLAS[fila.malla]; }
  if (I) Object.assign(pf, { p_l1: pf.p_l1 || '3,5', p_l2: soloSur(pf) ? '2,5' : 'No aplica', p_fib: 'SI', p_fl: '2,5' }); else pf.p_fib ||= 'NO';
  // Paradas
  const fp = mm(menor ? prev.pkIni : prev.pkFin), pv0 = numeros(prev).map(z => ({ n: z.n, k: z.k, b: prev.paradas[z.i].b })).filter(p => p.n > 0 && p.k > 0), pvD = pv0.filter(p => !(fp > 0) || (menor ? fp - p.k : p.k - fp) <= BORDE), pv = (pvD.length ? pvD : pv0).sort((x, y) => x.k - y.k);
  const u = pv.length && (o.ultV ?? (baja < 0 ? Math.min : Math.max)(...pv.map(p => p.n))), lim = mm(menor ? pf.pkIni : pf.pkFin);
  const pk = i => menor ? pv[0].k - PASO * i : pv[pv.length - 1].k + PASO * i;
  let c = +o.paradas || 0;
  if (!c && pv.length && lim > 0 && !o.termino) { while (c < 20 && (menor ? pk(c + 1) >= lim : pk(c + 1) <= lim)) c++; avisos.push(`Caben ${c} paradas en el tramo cada 1,2 m.`); }
  if (!c) avisos.push('Falta saber cuántas paradas lleva.');
  const tp = ['p_t1', 'p_t2', 'p_ft'].reduce((s, k) => s + (mm(prev[k]) || 0), 0) / 1000, nb = +fila?.n || pernos(pv[pv.length - 1]?.b)?.length || (pv.length && !o.termino && !esFrente(prev) && tp % pv.length === 0 && tp / pv.length <= 16 ? tp / pv.length : 0), hoja = [];
  for (let i = 1; i <= Math.min(c, 40); i++) hoja.push({ n: '', pk: pv.length && !o.termino ? fmt(pk(i), 1) : '', b: nb ? '1-' + nb : '', o: I && !soloSur(pf) ? OBS_I : '' });
  if (I && soloSur(pf)) avisos.push('En la C-51 van 3 pernos de fibra por fila, al lado sur. Anota en la observación cuáles son.');
  hoja.forEach((p, i) => { if (u && u + baja * (1 + i) > 0) p.n = String(u + baja * (1 + i)); });
  if (c && !pv.length) avisos.push(`El PF-${nPF(prev.pf)} no trae sus paradas. Agrega a tu pedido cuál fue la última, por ejemplo: última parada 45 en 18,6.`);
  pf.paradas = hoja;
  if (nb && hoja.length) {
    const T = nb * hoja.length;
    if (I && soloSur(pf)) { pf.p_t1 = String(T / 2); pf.p_t2 = pf.p_ft = String(T / 4); pf.p_tot = String(T * 3 / 4); } else if (I) { pf.p_t1 = pf.p_tot = pf.p_ft = String(T / 2); }
    else { pf.p_tot = String(T); if (noAplica(pf.p_l2)) pf.p_t1 = String(T); else avisos.push('Reparte el total entre largo 1 y largo 2 según el plano.'); }
  }
  pf.m_ap = o.m2 ? 'SI' : prev.m_ap || ''; pf.m_m2 = o.m2 || ''; if (pf.m_ap === 'SI') { pf.m_tipo ||= 'MFI 3500-100'; if (!o.m2) avisos.push('Faltan los m² de malla.'); }
  pf.r_ap = o.roca ? 'SI' : 'NO'; pf.s_ap = (o.guia || o.m3) && !o.roca ? 'SI' : 'NO';
  const q = o.roca ? 'r' : 's';
  if (o.guia || o.m3) { pf[q + '_guia'] = o.guia || ''; pf[q + '_rec'] = pf[q + '_proy'] = o.m3 || ''; pf[q + '_esp'] = o.esp || (o.roca && mm(fila?.capa) != null ? fmt(mm(fila.esp) - mm(fila.capa), 0) : fila?.esp) || ''; pf[q + '_fib'] = prev[q + '_fib'] || ''; if (!o.roca) pf.s_sec = prev.s_sec || 'Sección completa'; avisos.push('m³ proyectados quedó igual a los recepcionados. Confirma contra la guía.'); }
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
    const g = l.split(' / ')[0]; if (g !== g0) { if (g0 === 'Control de pernos') L.push(...pf.paradas.map((p, i) => `Parada: ${p.n} | ${numeros(pf)[i].pk} | ${p.b} | ${p.o || ''}`)); L.push(''); g0 = g; }
    L.push(`${l}: ${pf[k] ?? ''}`);
  }
  return L.join('\n');
};
// Qué instalación de malla pide el plano para un PF. de: v = su versión, r = su versión pero por verificar, hoy = lámina vigente hoy, t = regla del término
function pideMalla(pf, tabla) {
  const una = C => C.length && C.every(r => r.malla && r.malla === C[0].malla) ? C[0] : null, f0 = vacio(pf.sec) ? deducida(pf, tabla) : filaDe(pf, tabla), f = f0?.malla ? f0 : una(candidatas(pf, tabla));
  if (f) return { m: MALLAS[f.malla], f, de: f.conf === 'r' ? 'r' : 'v' };
  const C = posibles({ ...pf, plano: '' }, vigentes(tabla, null)).filter(r => r.conf !== 'r'), g = una(C) || (vacio(pf.sec) ? una([deducida(pf, tabla, C)].filter(Boolean)) : null); if (g) return { m: MALLAS[g.malla], f: g, de: 'hoy' };
  if (pf.tipo === 'Término de labor') return f0 ? { m: MALLAS.P, f: f0, de: 'r' } : { m: MALLAS.P, f: null, de: 't' };
  const D = [candidatas(pf, tabla), C].find(X => X.some(r => r.malla)), K = D ? D.filter((r, i) => r.malla && D.findIndex(y => y.malla === r.malla) === i) : []; // el tramo puede pasar por dos secciones: se muestran las dos y se confirma
  return K.length > 1 ? { m: K.map(r => `${MALLAS[r.malla]} (sección ${r.sec})`).join(' o '), f: null, de: 'dos' } : null;
}
// Cada PF se compara solo con el plano que regía en su fecha (Rodrigo, 27-12-2026). Si ese plano no está cargado no se compara ni se advierte nada: la revisión anterior pudo pedir otra cosa
const NC = { s: 'nc', t: 'No se compara' }, sinSuPlano = (pf, P, vac) => P?.de === 'hoy' && !(vac && !cerrado(pf));
function mallaPF(pf, tabla) {
  const P = pideMalla(pf, tabla), i = pf.m_inst, x = { P, i };
  if (pf.m_ap === 'NO') return { ...x, s: 'na', t: 'No lleva malla' };
  if (sinSuPlano(pf, P, vacio(i))) return { ...x, ...NC };
  if (vacio(i)) return { ...x, s: 'fa', t: 'Falta anotar la malla' };
  if (!P) return { ...x, s: 'np', t: 'Falta el dato del plano' };
  if (i === P.m) return { ...x, s: 'ok', t: '✓ Bien' };
  if (!Object.values(MALLAS).includes(i)) return { ...x, s: 'ver', t: 'Confirmar en el plano' };
  if (P.de === 'dos') return { ...x, s: 'ver', t: 'Depende de la sección' };
  return P.de === 'v' || P.de === 't' ? { ...x, s: 'mal', t: 'No calza con el plano' } : { ...x, s: 'ver', t: 'Confirmar en el plano' };
}
// Largos de perno de un PF contra el plano. Dalux no siempre pone el mismo largo en el casillero 1, así que se comparan los largos y no el orden. de: igual que en pideMalla
function pideLargos(pf, tabla) {
  const con = C => C.filter(r => mm(r.l1) != null), solo = { ...pf, plano: '' }; let C = con(candidatas(pf, tabla)), de = 'v';
  if (!C.length) C = con(candidatas(solo, tabla));
  if (!C.length) { C = con(posibles(solo, vigentes(tabla, null))).filter(r => r.conf !== 'r'); de = 'hoy'; }
  if (!vacio(pf.sec) && C.some(r => mismaSec(r.sec, pf.sec))) C = C.filter(r => mismaSec(r.sec, pf.sec));
  else { const Q = ['p_t1', 'p_t2', 'p_ft'].reduce((s, k) => s + (mm(pf[k]) || 0), 0) / 1000, k = pf.tipo === 'Término de labor' ? 1 : pf.paradas?.length || 0, n = Q && k ? C.filter(r => +r.n && Q === r.n * k) : []; if (n.length) return { C: C.filter(r => !+r.n || n.includes(r)), T: C, de: de === 'v' && n.every(r => r.conf === 'r') ? 'r' : de }; }
  return C.length ? { C, T: C, de: de === 'v' && C.every(r => r.conf === 'r') ? 'r' : de } : null;
}
const juegoP = r => [...new Set([mm(r.l1), mm(r.l2)].filter(x => x > 0))].sort((a, b) => b - a), dicelo = (L, f) => L.map(x => fmt(x, 1)).join(' y ') + ' m' + (f ? ' más fibra' : '');
function largosPF(pf, tabla) {
  const jg = r => r.fibra && soloSur(pf) ? [3500, 2500] : juegoP(r);
  const va = (l, t) => !noAplica(pf[l]) && mL(pf[l]) > 0 && mm(pf[t]) !== 0 ? mL(pf[l]) : null, L = [...new Set([va('p_l1', 'p_t1'), va('p_l2', 'p_t2')].filter(Boolean))].sort((a, b) => b - a), fb = mm(pf.p_ft) > 0 || pf.p_fib === 'SI' && !(mm(pf.p_ft) === 0);
  const i = L.length ? dicelo(L, fb) : '', q = pideLargos(pf, tabla), igual = (a, b) => a.join() === b.join(); if (!q) return { P: null, i, s: i ? 'np' : 'fa', t: i ? 'Falta el dato del plano' : 'Faltan los largos' };
  const T = [...new Set(q.C.map(r => dicelo(jg(r), r.fibra)))], f = q.C.find(r => igual(jg(r), L) && !!r.fibra === fb), todos = [...new Set(q.C.flatMap(jg))].sort((a, b) => b - a);
  const P = { t: f ? dicelo(jg(f), f.fibra) : T.join(' o '), f: f || (T.length === 1 ? q.C[0] : null), de: q.de }, x = { P, i };
  if (sinSuPlano(pf, P, !i)) return { ...x, ...NC };
  if (!i) return { ...x, s: 'fa', t: 'Faltan los largos' };
  if (f || (T.length > 1 && igual(todos, L) && (!fb || q.C.some(r => r.fibra)))) return { ...x, s: 'ok', t: '✓ Bien' }; // el tramo puede pasar por dos secciones
  if (q.T.some(r => igual(jg(r), L) && !!r.fibra === fb)) return { ...x, s: 'ver', t: 'Ese largo es de otra sección' };
  if (q.de === 'v') { const w = posibles({ ...pf, plano: '' }, tabla.filter(r => r.plano && q.C.some(c => c.plano !== r.plano && planoBase(c.plano) === planoBase(r.plano)) && !(fechaRige(pf) && fecha(r.rige) > fechaRige(pf)))).find(r => mm(r.l1) != null && igual(jg(r), L)); return w ? { ...x, s: 'ver', t: 'Lo pedía una versión anterior' } : { ...x, s: 'mal', t: 'No calza con el plano' }; }
  return { ...x, s: 'ver', t: 'Confirmar en el plano' };
}
// Instalación de la malla: Dalux la escribe "Malla Gradiente / Gradiente"; aquí se guarda siempre igual
function instala(v) {
  const n = norm(v), G = (n.match(/GRAD/g) || []).length, A = (n.match(/ACOD/g) || []).length, P = (n.match(/PISO/g) || []).length;
  if (n === 'OTRO') return 'Otro';
  if (/\bCAV\b/.test(n)) return String(v).trim();
  return P && !G && !A || /FRENTE COMPLETA/.test(n) ? MALLAS.P : G && !A && !P ? MALLAS.G : A && !G && !P ? MALLAS.A : G || A || P ? String(v).trim() : null;
}
// Formulario copiado tal cual desde Dalux (seleccionar todo, copiar). Lee título y valor, sin IA. q: r = roca, s = malla
const DLX = [[/^PK ?\(? ?INICIAL ?\)?$/, 'pkIni'], [/^PK ?\(? ?FINAL ?\)?$/, 'pkFin'], [/^LABOR$/, 'labor'], [/^TURNO$/, 'turno'], [/^SECCION$/, 'sec'], [/^NIVEL$/, 'nivel'], [/^LARGO (DE )?AVANCE/, 'av'], [/^FECHA$/, 'fecha'],
  [/PRIMERA CAPA|^CAPA SHOTCRETE SOBRE ROCA/, 'r_ap'], [/^CAPA SHOTCRETE SOBRE MALLA|^APLICA SOBRE MALLA/, 's_ap'], [/^(N[°º.]?|NUMERO) ?(DE )?GUIA ?2?$/, '*guia'], [/^ESPESOR/, '*esp'], [/^M(3|³) RECEP/, '*rec'], [/^M(3|³) PROY/, '*proy'], [/^(CON )?FIBRA$/, '*fib'],
  [/^(TOTAL|CANTIDAD).*FIBRA/, 'p_ft'], [/^LARGO.*FIBRA/, 'p_fl'], [/^PERNOS? (DE )?FIBRA/, 'p_fib'], [/^TOTAL.*LARGO.*1/, 'p_t1'], [/^TOTAL.*LARGO.*2/, 'p_t2'], [/^LARGO.*PERNO.*1|^LARGO 1/, 'p_l1'], [/^LARGO.*PERNO.*2|^LARGO 2/, 'p_l2'], [/^TOTAL( DE)?( PERNOS)?$/, 'p_tot'],
  [/^CONTROL DE MALLA$/, 'm_ap'], [/^TIPO DE MALLA/, 'm_tipo'], [/^CANTIDAD.*MALLA.*M(2|²)|^M(2|²).*MALLA/, 'm_m2'], [/^3\.5\b/, 'm_inst'], [/^3\.([0-4])\b/, 'm_3'], [/^4\.8\b/, 's_sec'], [/^PLANO$/, 'area'], [/^PLANO DE FORTIFICACION$/, 'plano'],
  [/^PARADA$/, 'q_n'], [/^PK$/, 'q_pk'], [/^N[°º] ?(DE )?PERNOS?$/, 'q_b'], [/^OBSERVACION(ES)?$/, 'q_o'],
  [/^(\d\.\d+ .*|INSTALACION DE MALLA|GUIA|ESTADO|NUMERO|FECHA CREADA|SUBSISTEMA|PUNTO DE RETENCION|FIRMA.*|DESCRIPCION.*|CONTROL .*|PLANO FORTIFICACION|UBICACION|SISTEMA|IMPRIMIR|MAS)$/, '']];
function leerDalux(txt) {
  const T = String(txt).split(/[\r\n\t]+/).map(x => x.trim()).filter(Boolean), tit = x => { const n = norm(x).replace(/\s*[:*]$/, ''); const d = DLX.find(([r]) => r.test(n)); return d ? { k: d[1] === 'm_3' ? 'm_3' + n[2] : d[1], n } : null; };
  const out = [], raras = []; let p = null, q = 'r', par = null, fin = false, num = '';
  const abre = () => { if (!p) { out.push(p = { paradas: [], pf: num, leidos: [] }); q = 'r'; par = null; } return p; };
  for (let i = 0; i < T.length; i++) {
    const m = /^PF\s*-?\s*(\d+)$/i.exec(T[i]); if (m) { if (m[1] !== num) { num = m[1]; if (p && p.leidos.length > 3) p = null; else if (p) p.pf = num; } fin = false; continue; }
    const t = tit(T[i]); if (!t) continue;
    if (/^CONTROL.*SOBRE MALLA|^CAPA SHOTCRETE SOBRE MALLA/.test(t.n)) q = 's'; if (/^CONTROL DE MALLA$/.test(t.n)) par = null;
    if (/^RECEPCION DE FORTIFICACION|^FIRMA/.test(t.n)) fin = true;
    if (fin || !t.k) continue;
    const s = T[i + 1]; let v = s == null || tit(s) || /^PF\s*-?\s*\d+$/i.test(s) ? '' : s;
    if (v) i++;
    if (t.k.startsWith('q_')) { // observaciones de otras partes del formulario no son de una parada
      const c = t.k.slice(2); if (c === 'n') abre().paradas.push(par = { n: v, pk: '', b: '', o: '' }); else if (par) { while (c === 'b' && /^[\d,\s]+$/.test(T[i + 1] || '') && /,\s*$/.test(v)) v += T[++i]; par[c] = v; if (c === 'o') par = null; } continue; }
    const k = t.k[0] === '*' ? q + '_' + t.k.slice(1) : t.k, c = CAMPOS.find(c => c.k === k)?.f; abre();
    if (p.leidos.includes(k) && !vacio(p[k])) continue;
    let w = v; if (v && k === 'm_inst') w = instala(v) || v; else if (v && c?.[2] === 's') { w = c[3].find(o => norm(o) === norm(v)); if (!w) { raras.push(`${c[1]}: ${v}`); continue; } } else if (v && c?.[2] === 'n') w = v.replace(/\s*(mm|m²|m2|m³|m3|mts?|m)\.?$/i, ''); else if (k === 'fecha') w = v.replace(/[/.]/g, '-');
    if (k === 'p_l1' || k === 'p_l2') w = w.replace(/\s*(mts?|m)\.?$/i, '');
    if (v || !p.leidos.includes(k)) { p[k] = w; p.leidos.push(k); }
  }
  for (const x of out) x.leidos = [...new Set(x.leidos)];
  return { pfs: out.filter(x => x.leidos.filter(k => !vacio(x[k])).length > 2 || x.paradas.length), raras };
}
// suma a un PF ya cargado lo leído del formulario. Lo que el formulario muestra vacío queda como vacío de verdad, pero no borra lo que ya había
function completa(v, d) {
  const o = { ...nuevo(), ...v }, dif = []; for (const k of d.leidos) { if (vacio(d[k])) continue; const n = CAMPOS.find(c => c.k === k)?.f[2] === 'n', ig = n ? mm(o[k]) === mm(d[k]) : norm(o[k]) === norm(d[k]); if (!vacio(o[k]) && !ig) dif.push([k, o[k], d[k]]); o[k] = d[k]; }
  if (!vacio(d.pf)) o.pf = d.pf; if (d.paradas.length) o.paradas = d.paradas;
  if (o.sin) { const s = new Set(d.leidos); if (d.paradas.length) ['paradas', 'p_b', 'p_o'].forEach(k => s.add(k)); o.sin = o.sin.filter(k => !s.has(k)); }
  return { pf: o, dif };
}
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
// Filas de pernos que caen en el avance de un PF: parten 1,2 m después de la última del PF anterior y llegan hasta el PK donde termina el avance.
// La que se pasa es la primera del PF siguiente (regla de Rodrigo, 25-12-2026; así están 9 de cada 10 PF completados).
// Devuelve las que corresponden (E), lo anotado comparado una a una (X) y la próxima (sig). Hasta 10 cm del borde puede ir en cualquiera de los dos PF (Rodrigo no aceptó 15, 01-01-2027)
// El PK de la fila va redondeado a un decimal y el del avance no: con 10 cm exactos marcaba filas que están bien (medido en 1.024 PF firmados, 31-12-2026)
const BORDE = 100, CMS = 50, fPk = k => fmt(k1(k), 1), fFila = x => `${x.n} en ${fPk(x.k)}`;
// Filas que no siguen la regla y la persona a cargo ya aceptó, con su motivo. Son datos: se guardan en config/excepciones y nunca van en el código.
// Cada una vale solo para ese PF, esa fila y ese PK: si algo cambia, la revisión vuelve a avisar
let EXCEP = [];
const ponExcepciones = d => { EXCEP = (Array.isArray(d?.L) ? d.L : []).filter(x => x && x.pf && x.m); };
const dAcep = x => `La fila ${x.f.t} en ${x.f.pk} queda así. ${x.ac}`;
const excepcion = (pf, f) => f && EXCEP.find(x => nPF(x.pf) === nPF(pf.pf) && String(x.n) === f.t && k1(mm(x.pk)) === k1(f.k)) || null;
function cuadra(pf, prev, next, cad) {
  if (!pf || esFrente(pf) || cierre(pf)) return null;
  const s = (sentido(pf) || pf.dir) === 'PK menor' ? -1 : 1, a = mm(pf.pkIni), b = mm(pf.pkFin), v = x => x != null && x === x ? x : null, ini = v(s > 0 ? a : b), fin = v(s > 0 ? b : a);
  const F = numeros(pf).map(x => ({ ...x, k: v(x.k) != null && x.k >= 0 ? x.k : null, t: String(pf.paradas[x.i].n ?? '').trim() })), limpias = p => p && !esFrente(p) && !cierre(p) ? numeros(p).filter(x => x.n > 0 && x.k >= 0 && x.k != null).sort((x, y) => x.n - y.n) : [];
  if (ini != null && fin != null && (fin - ini) * s <= 0) return null;
  if (F.length > 1 && F.every(x => x.n != null)) F.sort((x, y) => x.n - y.n);
  let base = null, extra = [], salto = null; const V = limpias(prev), W = limpias(next), pe = prev && v(mm(s > 0 ? prev.pkFin : prev.pkIni));
  if (V.length && ini != null && pe != null && Math.abs(pe - ini) <= 500) {
    const D = V.filter(x => (x.k - pe) * s <= BORDE); let u = D.at(-1); if (u) { extra = V.filter(x => x.n > u.n && (x.k - pe) * s > BORDE); const z = extra.at(-1);
      if (z && F.length && F[0].n === z.n + 1 && F[0].k === z.k + s * PASO) u = z; // el PF anterior se quedó con una fila de este y este siguió desde ahí
      base = { n: u.n, k: u.k, de: 'prev' }; }
  }
  const E = []; let sig = null;
  // dentro de la labor: cuando el número baja al avanzar, o el error viene de PF anteriores, se cuenta desde el último PF bueno
  if (cad?.de && (cad.giro || cad.nuevo || cad.d !== cad.sv)) {
    const d = cad.d, sg = cad.sv, cerca = v(d > 0 ? a : b), lejos = v(d > 0 ? b : a), n0 = cad.giro || cad.de.giro ? cad.z.v : cad.z.n; let n = n0 + d * sg, k = cad.z.kr + d * PASO; if (n0 == null) return null; extra = []; salto = null;
    if (cerca != null) while ((cerca - k) * d > BORDE) { salto = salto || k; n += d * sg; k += d * PASO; }
    if (lejos == null) { if (!F.length) return null; for (let i = 0; i < F.length; i++, n += d * sg, k += d * PASO) E.push({ n, k }); }
    else { for (; (lejos - k) * d >= 0 && E.length < 60; n += d * sg, k += d * PASO) E.push({ n, k }); if (F.length > E.length && (k - lejos) * d <= BORDE && F.some(x => x.k === k)) { E.push({ n, k }); n += d * sg; k += d * PASO; } else if (E.length && F.length === E.length - 1 && (lejos - E.at(-1).k) * d <= BORDE && !F.some(x => x.k === E.at(-1).k)) { E.pop(); n -= d * sg; k -= d * PASO; } sig = { n, k }; }
    if (E.some(e => e.n < 1)) return null; if (d !== sg) E.reverse(); base = { n: n0, k: cad.z.kr, de: 'cad', q: cad.de };
  } else
  if (!base && ini == null && fin != null && W.length && F.length) { for (let i = F.length; i > 0; i--) E.push({ n: W[0].n - i, k: W[0].k - s * PASO * i }); sig = { n: W[0].n, k: W[0].k }; base = { de: 'next' }; if (E[0].n < 1) return null; }
  else {
    if (!base) { const f = F.find(x => x.n != null && x.k != null); if (!f || ini == null) return null; let k = f.k - (f.i === F[0].i ? 0 : s * PASO * (f.n - F[0].n)); const tol = F.some(x => x.k != null && (ini - x.k) * s > 0 && (ini - x.k) * s <= 50) ? 50 : 0; /* su primera fila parte en el PK inicial, ya redondeada */ while ((k - ini) * s < -tol) k += s * PASO; while ((k - s * PASO - ini) * s >= -tol) k -= s * PASO; if (F[0].n == null) return null;
      // si ninguna fila cae en el avance y van bien entre ellas, están corridas de lugar: el número del que sí cabe también se corre
      const fu = fin != null && F.length > 1 && F.every((x, i) => x.k != null && (!i || x.n === F[i - 1].n + 1 && x.k - F[i - 1].k === s * PASO) && ((x.k - fin) * s > BORDE || (ini - x.k) * s > BORDE));
      base = { n: F[0].n - 1 + (fu ? Math.round((k - F[0].k) * s / PASO) : 0), k: k - s * PASO, de: 'propia' }; if (base.n < 0) return null; }
    let k = base.k + s * PASO, n = base.n + 1; while ((ini - k) * s > BORDE) { salto = salto || k; k += s * PASO; }
    if (fin == null) { if (!F.length) return null; for (let i = 0; i < F.length; i++, n++, k += s * PASO) E.push({ n, k }); }
    else { for (; (fin - k) * s >= 0 && E.length < 60; n++, k += s * PASO) E.push({ n, k }); if (F.length > E.length && (k - fin) * s <= BORDE && (F.some(x => x.k === k) || (base.de === 'propia' && F.length === E.length + 1))) { E.push({ n, k }); n++; k += s * PASO; } else if (E.length && F.length === E.length - 1 && (fin - E.at(-1).k) * s <= BORDE && !F.some(x => x.k === E.at(-1).k)) { E.pop(); n--; k -= s * PASO; } }
    sig = fin == null ? null : { n, k };
  }
  const ig = (e, f) => f.k != null && (f.k === e.k || Math.round(e.k / 100) * 100 === f.k), X = [], us = new Set(); let par;
  if (F.length === E.length && ((!cad?.giro && E.every((e, i) => e.n === F[i].n)) || !E.some(e => F.some(f => ig(e, f))))) par = E.map((e, i) => [e, F[i]]);
  else { const de = new Map(); for (const t of [(e, f) => ig(e, f) && f.n === e.n, ig, (e, f) => f.n === e.n && f.n != null, (e, f) => f.k != null && Math.abs(f.k - e.k) < PASO / 2]) for (const e of E) if (!de.has(e)) { const f = F.find(f => !us.has(f) && t(e, f)); if (f) { de.set(e, f); us.add(f); } }
    const lib = F.filter(f => !us.has(f)); for (const e of E) if (!de.has(e) && lib.length && E.filter(z => !de.has(z)).length === lib.length) { const f = lib.shift(); de.set(e, f); us.add(f); }
    par = E.map(e => [e, de.get(e) || null]); }
  par.forEach(([, f]) => f && us.add(f));
  if (F.length) for (const [e, f] of par) { const mn = f && f.n !== e.n, mk = f && !ig(e, f); X.push({ e, f, ok: !!f && !mn && !mk, mn, mk, d: !f ? `Falta anotar la fila ${fFila(e)}.` : mn && mk ? `Dice ${f.t || 'sin número'} en ${f.pk || 'vacío'} y debe ser ${fFila(e)}.` : mn ? `El número debe ser ${e.n}, no ${f.t || 'vacío'}. El PK ${fPk(e.k)} está bien.` : mk ? `El PK debe ser ${fPk(e.k)}, no ${f.pk || 'vacío'}.` : 'Correcta' }); }
  for (const f of F) if (!us.has(f)) X.push({ e: null, f, ok: false, d: f.k != null && fin != null && (f.k - fin) * s > 0 ? `La fila ${f.t} en ${f.pk} sobra: queda fuera del avance, que va de ${fmt(ini)} a ${fmt(fin)}.` : f.k != null && ini != null && (ini - f.k) * s > 0 ? `La fila ${f.t} en ${f.pk} sobra: queda antes de donde parte este avance, ${fmt(ini)}.` : `La fila ${f.t || 'sin número'} en ${f.pk || 'vacío'} sobra: no corresponde a ninguna fila de este avance.` });
  const ac = X.filter(x => { const z = !x.ok && excepcion(pf, x.f); if (z) { x.ok = true; x.ac = z.m; } return z; });
  for (const x of ac) if (!x.e && sig && sig.n === x.f.n) sig = { n: x.f.n + (cad?.giro ? -1 : 1), k: x.f.k + (cad?.de ? cad.d : s) * PASO }; // el PF que sigue cuenta desde la fila aceptada
  return { ac, s, ini, fin, av: ini != null && fin != null ? Math.abs(fin - ini) : null, base, E, X, sig, extra, salto, pe, malas: X.filter(x => !x.ok).length, hay: F.length };
}
// Con un solo PK, anotado en PK inicial, que es justo donde parte otro PF de la labor (q): ese PK es el final. Aquí se ubica el PF en su lugar real
function corrido(pf, lista) {
  const k = mm(pf.pkIni); if (k == null || k !== k || !vacio(pf.pkFin) || !lista) return null;
  const T = numeros(pf).map(x => x.n).filter(x => x != null), Z = lista.filter(p => !p.parcial && nLab(p.labor) === nLab(pf.labor) && nPF(p.pf) !== nPF(pf.pf)).map(p => ({ p, a: mm(p.pkIni), b: mm(p.pkFin) })).filter(z => z.a != null && z.b != null && z.a < z.b);
  const q = Z.find(z => z.a === k)?.p; if (Z.some(z => z.b === k)) return null;
  if (!q) { // ningún PF parte ahí, pero todas sus filas quedan antes de ese PK: también es el final (PF-1091, 31-12-2026)
    const F = numeros(pf); if (!F.length || esFrente(pf) || F.some(x => x.n == null || !(x.k >= 0) || x.k == null || x.k > k - BORDE) || k - Math.max(...F.map(x => x.k)) > PASO + BORDE) return null;
    const ab = Z.filter(z => z.b < k && k - z.b <= 6000 && z.b <= Math.min(...F.map(x => x.k)) + BORDE).sort((x, y) => y.b - x.b)[0]?.p || null, d = sentido(pf) || pf.dir;
    return { q: null, pf: { ...pf, pkIni: '', pkFin: pf.pkIni, dir: d }, prev: d === 'PK menor' ? null : ab, next: d === 'PK menor' ? ab : null }; }
  const Q = numeros(q).map(x => x.n).filter(x => x != null), dir = T.length && Q.length && Math.max(...T) < Math.min(...Q) ? 'PK mayor' : T.length && Q.length && Math.min(...T) > Math.max(...Q) ? 'PK menor' : q.dir || pf.dir;
  const abajo = Z.filter(z => z.b < k && k - z.b <= 6000).sort((x, y) => y.b - x.b)[0]?.p || null;
  return { q, pf: { ...pf, pkIni: '', pkFin: pf.pkIni, dir }, prev: dir === 'PK menor' ? q : abajo, next: dir === 'PK menor' ? abajo : q };
}
// Revisa un PF dentro de su lista. Si el PK está en el casillero cambiado, lo dice una vez y revisa lo demás como si estuviera en su lugar
function revisarEn(pf, prev, next, tabla, lista) {
  const r = revisarEn0(pf, prev, next, tabla, lista); if (!lista || esFrente(pf) || cerrado(pf)) return r;
  const m = p => { const c = corrido(p, lista)?.pf || p, a = mm(c.pkIni), b = mm(c.pkFin); return k => a == null || b == null ? null : k >= a - BORDE && k <= b + BORDE; }, mio = m(pf), V = lista.filter(p => !p.parcial && nLab(p.labor) === nLab(pf.labor) && nPF(p.pf) !== nPF(pf.pf) && !esFrente(p));
  for (const x of numeros(pf)) { if (!(x.k >= 0) || x.k == null) continue; const o = V.find(p => numeros(p).some(y => y.k === x.k)); if (!o || (mio(x.k) && m(o)(x.k) === false)) continue; // está bien aquí: sobra en el otro
    r.R.push({ e: 4, s: 'obs', t: 'PK repetido', d: `La fila ${pf.paradas[x.i].n || 'sin número'} está en ${numeros(pf)[x.i].pk}, el mismo PK de una fila del PF-${nPF(o.pf)}. Cada PK es de una sola fila.` }); (r.mp[x.i] ||= {}).pk = 1; r.obs++; r.listo = false; }
  const T = tramoDe(pf, lista); if (T) for (const o of V) { const z = tramoDe(o, lista), t = z ? Math.min(T.b, z.b) - Math.max(T.a, z.a) : 0; if (t <= CMS || t <= 500 && r.R.some(x => x.t === 'Empalme' && x.s === 'obs')) continue;
    r.R = r.R.filter(x => !(x.t === 'Empalme' && x.s === 'ver' && x.d.includes(`PF-${nPF(o.pf)} `))); r.R.push({ e: 1, s: 'ver', t: 'Se pisa con otro PF', d: pisan(...(T.a < z.a || T.a === z.a && (T.b < z.b || T.b === z.b && +nPF(pf.pf) < +nPF(o.pf)) ? [T, z] : [z, T]), t) }); r.ver = r.R.filter(x => x.s === 'ver').length; r.listo = false; }
  return r;
}
// PK menor y mayor de un PF, y cómo se cuenta que dos PF usan el mismo pedazo de labor
const tramoDe = (p, lista) => { const c = corrido(p, lista)?.pf || p, a = mm(c.pkIni), b = mm(c.pkFin); return a == null || b == null || a !== a || b !== b || a === b ? null : { a: Math.min(a, b), b: Math.max(a, b), p }; };
const pisan = (x, y, t) => { const n = z => 'PF-' + nPF(z.p.pf); return x.a === y.a && x.b === y.b ? `${n(x)} y ${n(y)} tienen el mismo tramo, de ${fmt(x.a)} a ${fmt(x.b)}.` : `${n(x)} termina en ${fmt(x.b)} y ${n(y)} parte en ${fmt(y.a)}: se pisan ${fmt(t)} m.`; };
function revisarEn0(pf, prev, next, tabla, lista) {
  const c = corrido(pf, lista), cad = enCadena(pf, lista); if (!c) { const dir = cad?.de && (cad.d > 0 ? 'PK mayor' : 'PK menor'), r = revisar(dir && dir !== pf.dir ? { ...pf, dir } : pf, prev, next, tabla, undefined, cad); r.cad = cad; return r; }
  const r = revisar(c.pf, prev, next, tabla, undefined, cad); r.cad = cad; r.R = r.R.filter(x => !(x.e === 1 && (x.vac || x.t === 'Empalme')) && (c.q || x.t !== 'Paradas dentro del tramo')); r.mal.pkIni = 1; delete r.mal.pkFin;
  r.R.push({ e: 1, s: 'obs', t: 'PK en el casillero cambiado', d: c.q ? `${fmt(mm(pf.pkIni))} es donde parte el PF-${nPF(c.q.pf)}, así que este PF termina ahí. Va en PK final, no en PK inicial.` : `Todas sus filas quedan antes de ${fmt(mm(pf.pkIni))}, así que ese PK es donde termina. Va en PK final, y falta el PK inicial.` });
  r.obs = r.R.filter(x => x.s === 'obs').length; r.ver = r.R.filter(x => x.s === 'ver').length; r.listo = false; return r;
}
const buscarPrev = (pf, lista) => {
  const co = corrido(pf, lista); if (co) return co.prev;
  const cd = enCadena(pf, lista); if (cd?.de && (cd.giro || cd.d !== cd.sv) && Math.abs((cd.d > 0 ? cd.de.b - cd.a : cd.de.a - cd.b)) <= 500) return cd.de.p;
  const L = lista.filter(p => nLab(p.labor) === nLab(pf.labor) && nPF(p.pf) !== nPF(pf.pf)), m = pf.dir === 'PK menor';
  const E = vacio(m ? pf.pkFin : pf.pkIni) ? [] : L.filter(p => m ? mm(p.pkIni) === mm(pf.pkFin) : mm(p.pkFin) === mm(pf.pkIni)), e = E.find(p => !esFrente(p)) || E[0];
  // sin empalme exacto manda el que casi toca: en una labor con dos frentes el de número anterior puede ser del otro lado
  const x = mm(m ? pf.pkFin : pf.pkIni), d = p => { const y = mm(m ? p.pkIni : p.pkFin); return x == null || y == null ? NaN : Math.abs(x - y); };
  const cerca = L.filter(p => d(p) <= 500).sort((p, q) => d(p) - d(q))[0];
  return e || cerca || L.filter(p => !nPF(pf.pf) || +nPF(p.pf) < +nPF(pf.pf)).sort((x, y) => +nPF(y.pf) - +nPF(x.pf))[0] || null;
};

// ---------- una labor completa, PF por PF ----------
// Cada frente se sigue en el orden en que se hizo (N° de PF). Cada PF se cuenta desde el vecino más antiguo que toca: la fila siguiente está a 1,2 m y su número
// sube o baja según cómo venga la labor (hay frentes que avanzan hacia PK menor contando hacia abajo, para juntarse con el otro frente).
// En cada fila: v = número que corresponde, kv = PK que corresponde. est: ok | origen (aquí se corta) | arrastra (sigue bien a un vecino que ya venía corrido)
function cadena(labor, lista) {
  const bien = x => x != null && x === x && x >= 0, edad = p => +nPF(p.pf) || 1e9, P0 = lista.filter(p => !p.parcial && nLab(p.labor) === nLab(labor));
  const Q = P0.map(p => { const c = corrido(p, P0)?.pf || p, a0 = mm(c.pkIni), b0 = mm(c.pkFin), a = bien(a0) ? a0 : null, b = bien(b0) ? b0 : null, fr = esFrente(p) || !!cierre(p);
    const F = fr ? [] : numeros(p).filter(x => bien(x.k)).map(x => ({ n: x.n, k: x.k, t: String(p.paradas[x.i].n ?? '').trim(), pk: x.pk, i: x.i, av: [] })), num = F.length && F.every(x => x.n) && new Set(F.map(x => x.n)).size === F.length;
    F.sort(num ? (x, y) => x.n - y.n : (x, y) => x.k - y.k); let s = 0;
    for (let i = 1; i < F.length; i++) { const d = F[i].k - F[i - 1].k; if (num && Math.abs(d) <= 2 * PASO) s += Math.sign(d); else if (!num && F[i].n && F[i - 1].n) s += Math.sign(F[i].n - F[i - 1].n); }
    s = Math.sign(s); if (num && (s || (c.dir === 'PK menor' ? -1 : 1)) < 0) F.reverse(); // F queda siempre de PK menor a mayor, aunque un PK esté mal escrito
    return { p, a, b, fr, F, s, e: edad(p), est: 'ok', av: [], sob: [] }; });
  const lo = q => Math.min(q.a, q.b), hi = q => Math.max(q.a, q.b), cae = (q, k) => q.a != null && q.b != null ? k >= lo(q) - BORDE && k <= hi(q) + BORDE : null; // también cuando los PK vienen al revés
  // fila copiada de un vecino: queda fuera de este avance y está igual en el PF donde sí cae. Sobra aquí y no cuenta para seguir la numeración
  for (const q of Q) { const S = q.F.filter(x => cae(q, x.k) === false && !excepcion(q.p, x)).map(x => [x, Q.find(w => w !== q && !w.fr && cae(w, x.k) && w.F.some(y => y.k === x.k && y.n === x.n))]).filter(y => y[1]);
    if (S.length && S.length < q.F.length) { for (const [x, w] of S) { x.fuera = 1; x.va = w; x.v = x.n; q.sob.push(x); } q.F = q.F.filter(x => !q.sob.includes(x)); q.s = Math.sign(q.F.slice(1).reduce((t, x, i) => t + (x.n && q.F[i].n ? Math.sign(x.n - q.F[i].n) : 0), 0)); } }
  const med = q => q.F.map(x => x.k).sort((x, y) => x - y)[q.F.length >> 1], pos = q => q.a ?? (q.b != null ? q.b - 1 : med(q)) ?? null;
  const sinPK = Q.filter(q => pos(q) == null), O = Q.filter(q => pos(q) != null).sort((x, y) => pos(x) - pos(y) || x.fr - y.fr || x.e - y.e), C = O.filter(q => !q.fr && q.F.length), T = [];
  const bajoDe = q => q.a ?? Math.min(...q.F.map(x => x.k).filter(k => q.b == null || Math.abs(k - q.b) <= 8000), q.b ?? Infinity) - 600, altoDe = q => q.b ?? med(q) + 600;
  for (const q of C) { const u = T.at(-1)?.at(-1); if (u && Math.abs(bajoDe(q) - altoDe(u)) <= 700) { T.at(-1).push(q); q.bajo = u; u.alto = q; } else T.push([q]); }
  // labores que no van cada 1,2 m: se revisa solo la numeración
  const D = C.flatMap(q => q.F.slice(1).map((x, i) => Math.abs(x.k - q.F[i].k))), libre = D.length > 3 && D.filter(d => Math.abs(d - PASO) <= 100).length < D.length / 2;
  for (const t of T) {
    const m = t.reduce((s, q) => s + q.s, 0), N = t.filter(q => q.s).length, raro = q => N >= 3 && q.s && Math.abs(m) >= N / 3 && q.s !== Math.sign(m) && ![q.bajo, q.alto].some(v => v && v.e < q.e), pend = [...t].sort((x, y) => raro(x) - raro(y) || x.e - y.e), listo = new Set();
    for (const q of pend) {
      const cand = [['bajo', 1], ['alto', -1]].filter(([l]) => listo.has(q[l])).map(([l, d]) => { const v = q[l], R = d > 0 ? q.F : [...q.F].reverse(), z = d > 0 ? v.F.at(-1) : v.F[0], sg = v.sv; return { v, d, R, z, sg, bien: R[0].n === z.v + d * sg || R[0].n === z.n + d * (v.s || sg) || (Math.abs(R[0].k - z.k) <= 150 && R[0].n === z.n) }; }).sort((x, y) => y.bien - x.bien || y.v.e - x.v.e), c = cand[0];
      listo.add(q); if (cand[1]) { q.junta = cand[1].v; q.jz = cand[1]; }
      if (c && c.R[0].n === 1 && c.z.v !== 0 && q.F.length > 1 && q.s === c.d) { q.reinicia = c.v; } // empieza a contar de nuevo desde 1
      if (!c || q.reinicia) { q.sv = q.s || c?.sg || 1; q.semilla = !c; recorre(q, q.reinicia ? c.R : q.F, q.reinicia ? c.d : 1, null, q.sv); continue; }
      q.de = c.v; q.d = c.d; q.z = c.z; q.sv = c.sg; if (c.v.s === 0 && q.s && c.v.semilla) q.sv = c.v.sv = q.s;
      recorre(q, c.R, c.d, c.z, q.sv);
      if (q.F.some(x => x.n !== x.v)) {
        const sn = c.v.s || q.sv, sigue = c.R.every((x, j) => { const y = j ? c.R[j - 1] : c.z; return x.n === y.n + (x.rep ? 0 : c.d * sn); });
        q.est = sigue && c.v.F.some(x => x.n !== x.v) ? 'arrastra' : 'origen'; q.giro = q.s ? q.s !== q.sv : !!c.v.giro && sigue; }
      const L = []; for (let v = q; v; v = v.de) if (v.est === 'origen') L.unshift(v); q.cortes = L; q.raiz = L[0] || null;
    }
  }
  // filas que faltan: el hueco o el final del avance dice a qué PF le tocaba anotarlas
  for (const q of C) { q.falta = []; }
  if (!libre) for (const q of C) {
    for (const x of q.F) if (x.hueco) for (const k of x.huecos) { const w = C.find(w => w.a != null && w.b != null && k > w.a - 1 && k < w.b + 1) || q; w.falta.push(k); }
    for (const [d, v, lim] of [[1, q.alto, q.b], [-1, q.bajo, q.a]]) if (!v && lim != null && q.a != null && q.b != null && (q.de ? q.d === d : q.F.length > 1 || q.a === 0 || d > 0) && !(q.semilla && d < 0)) { const z = d > 0 ? q.F.at(-1) : q.F[0]; for (let k = z.kr + d * PASO; (lim - k) * d > BORDE && q.falta.length < 6; k += d * PASO) q.falta.push(k); }
  }
  // fila anotada fuera del avance que el vecino también tiene: sobra en el que la anotó de más
  for (const q of C) for (const x of q.F) if (cae(q, x.k) === false && !excepcion(q.p, x)) { x.fuera = 1; const w = C.find(w => w !== q && w.F.some(y => y.k === x.k && cae(w, y.k))); x.en = x.mk && cae(q, x.kv); if (w) { x.va = w; w.F.forEach(y => { if (y.k === x.k) delete y.rep; }); } }
  // dos PF con el mismo pedazo de labor. Entre completados, los centímetros no se cuentan
  const pisa = [], TR = P0.map(p => tramoDe(p, P0)).filter(Boolean).sort((x, y) => x.a - y.a || x.b - y.b || edad(x.p) - edad(y.p));
  TR.forEach((x, i) => { for (const y of TR.slice(i + 1)) { const t = Math.min(x.b, y.b) - y.a; if (t > (cerrado(x.p) && cerrado(y.p) ? BORDE : 0)) { pisa.push({ ps: [x.p, y.p], t, d: pisan(x, y, t) }); } } });
  for (const q of O) q.pisa = pisa.filter(z => z.ps.includes(q.p));
  function recorre(q, R, d, z, sg) {
    let v = z && z.v, k = z && z.kr; const dentro = x => (q.a == null || x.k >= q.a - BORDE) && (q.b == null || x.k <= q.b + BORDE);
    R.forEach((x, j) => {
      if (k == null) { x.v = x.n ?? null; x.kv = x.kr = x.k; const y = R[j + 1], w = R[j + 2]; if (!libre && y && Math.abs(Math.abs(y.k - x.k) - PASO) > 100 && (w ? Math.abs(Math.abs(w.k - y.k) - PASO) <= 1 : !dentro(x) && dentro(y))) { x.kv = x.kr = y.k - d * PASO; x.mk = 1; } }
      else {
        const dk = (x.k - k) * d, m = Math.round(dk / PASO), y = R[j + 1], sig = y && (y.k - x.k) * d; x.kv = k + d * PASO; x.v = v + d * sg; x.kr = x.k;
        if (excepcion(q.p, x)) x.kv = x.k; // aceptada: la cuenta sigue desde donde quedó
        else if (libre || Math.abs(dk - PASO) <= 50) { if (libre) x.kv = x.k; }
        else if (!j && Math.abs(dk) <= 150) { x.rep = z; x.v = v; x.kv = k; }
        else if (m >= 2 && m <= 4 && Math.abs(dk - m * PASO) <= 100) { x.hueco = m - 1; x.huecos = Array.from({ length: m - 1 }, (_, i) => k + d * PASO * (i + 1)); x.kv = x.k; if (x.n === v + d * sg * m) x.v = x.n; }
        else { x.mk = 1; const corre = dentro(x) && (sig != null ? Math.abs(sig - PASO) <= 50 : Math.abs(dk - PASO) < PASO / 2); if (!corre) x.kr = x.kv; }
      }
      v = x.v ?? v; k = x.kr;
    });
  }
  return { labor, O, T, C, sinPK, libre, pisa };
}
// el lugar de un PF dentro de su labor, con lo que se esté escribiendo en pantalla
function enCadena(pf, lista) {
  if (!lista || vacio(pf.labor)) return null; const L = lista.filter(p => nLab(p.labor) === nLab(pf.labor) && !(nPF(pf.pf) && nPF(p.pf) === nPF(pf.pf)));
  const c = cadena(pf.labor, [...L, pf]), q = c.C.find(x => x.p === pf); if (q) return q;
  // todavía sin filas: se cuelga del vecino que toca
  const co = corrido(pf, L)?.pf || pf, a = mm(co.pkIni), b = mm(co.pkFin); if (esFrente(pf) || cierre(pf) || (pf.paradas || []).length) return null;
  const V = c.C.filter(x => x.sv).map(x => a != null && x.b === a ? { v: x, d: 1 } : b != null && x.a === b ? { v: x, d: -1 } : null).filter(Boolean).sort((x, y) => y.v.e - x.v.e)[0]; if (!V) return null;
  return { p: pf, a, b, F: [], de: V.v, d: V.d, z: V.d > 0 ? V.v.F.at(-1) : V.v.F[0], sv: V.v.sv, est: 'ok', giro: false, cortes: V.v.cortes || [], raiz: V.v.raiz || null, falta: [], nuevo: true };
}

// Cada PK es de una sola fila y el número no se repite dentro de un mismo frente. La fila 1 puede nacer en cualquier PK de la labor (Rodrigo, 25-12-2026).
// Dos frentes separados pueden llevar cada uno su cuenta: ahí los números iguales se informan, no son error
function repetidas(c) {
  const junta = (L, f) => { const m = new Map(); for (const y of L) { const z = f(y[1]); if (z != null) m.has(z) ? m.get(z).push(y) : m.set(z, [y]); } return [...m.values()].filter(a => a.length > 1); }, todas = t => t.flatMap(q => q.F.map(x => [q, x]));
  const G = new Map(), en = c.T.flatMap(t => junta(todas(t), x => x.n)); for (const a of en) { if (a.every(y => y[1].k === a[0][1].k)) continue; /* ya sale como PK repetido */ const k = [...new Set(a.map(y => y[0]))], id = k.map(q => c.C.indexOf(q)).join(); G.has(id) || G.set(id, { Q: k, N: [] }); G.get(id).N.push(a[0][1].n); }
  const libres = c.T.map(t => new Set(todas(t).map(y => y[1].n).filter(Boolean))), dos = c.T.length > 1 && libres.some((s, i) => libres.some((w, j) => j > i && [...s].some(n => w.has(n))));
  return { pk: junta(todas(c.C), x => x.k), n: [...G.values()], frentes: dos };
}
// cuántos números lleva de más o de menos un PF, si todas sus filas van corridas en lo mismo
const corridoN = q => q.F.some(x => x.n !== x.v);
function desfase(q) { const D = new Set(q.F.map(x => x.n == null || x.v == null ? null : x.n - x.v)), d = [...D][0]; return D.size !== 1 || !d ? '' : `${Math.abs(d)} ${Math.abs(d) === 1 ? 'número' : 'números'} ${d > 0 ? 'adelante' : 'atrás'}`; }
// primer PF de la seguidilla que viene con el número corrido
const naceEn = q => { while (q.de && corridoN(q.de)) q = q.de; return q; };
// el número entre dos PF que se tocan: dice si salta, cuál debía seguir y quién lo lleva mal. a es el de PK menor
function saltoEntre(a, b, libre) {
  if (a.giro || b.giro || !a.F.length || !b.F.length) return null; const x = a.F.at(-1), y = b.F[0]; if (x.n == null || y.n == null || x.mk || y.mk) return null;
  const m = libre ? 1 : Math.round((y.k - x.k) / PASO); if (y.n - x.n === m * b.sv || y.n - x.n === m * a.sv) return null;
  const alReves = a.de === b, de = alReves ? b : a, q = alReves ? a : b, z = alReves ? y : x, f = alReves ? x : y;
  return { de, q, z: z.n, f: f.n, debe: z.n + m * q.sv * (alReves ? -1 : 1), igual: m === 0, tipo: q.de !== de ? 'junta' : corridoN(q) ? 'corte' : corridoN(de) ? 'retoma' : 'junta' };
}
// aviso corto para un PF cuando el error nació en uno anterior
function vieneDe(cad) {
  if (!cad?.raiz || cad.raiz.p === cad.p) return ''; const r = `PF-${nPF(cad.raiz.p.pf)}`;
  return cad.giro ? `El error viene de más atrás: la numeración de la labor se corta en el ${r}.` : cad.est === 'arrastra' ? `Este PF sigue al anterior, pero la numeración de la labor viene corrida desde el PF-${nPF(naceEn(cad).p.pf)}.${desfase(cad) ? ` Va ${desfase(cad)}.` : ''}` : '';
}

// ---------- toda la labor a la vez ----------
// Compara cada PF con sus vecinos por PK (no por número: una labor puede tener dos frentes) y las guías entre PF.
// Cada hallazgo trae los PF que participan. c: clave de grupo, m: tamaño para ordenar.
const guiasDe = p => ['r', 's'].flatMap(q => (String(p[q + '_guia'] ?? '').match(/\d{6,}/g) || []).map(g => [g, q]));
const vecinos = (p, q) => { const [a, b, c, d] = [p.pkIni, p.pkFin, q.pkIni, q.pkFin].map(mm); return nLab(p.labor) === nLab(q.labor) && [a, b, c, d].every(x => x != null && x === x) && Math.max(a, c) - Math.min(b, d) <= 500; };
// Una guía puede repartirse entre labores. Si los m³ proyectados de todos los PF que la anotan caben en lo recepcionado, está bien repartida y no se avisa
function repartida(g, ps) {
  let suma = 0, rec = 0; for (const p of ps) for (const [x, q] of guiasDe(p)) if (x === g) { const y = mm(p[q + '_proy']), r = mm(p[q + '_rec']); if (!(y > 0) || !(r > 0)) return null; suma += y; rec = Math.max(rec, r); }
  return { suma, rec, bien: suma <= rec };
}
// ---------- contra la monografía ----------
// m: lo que anota la planilla de control para ese PF (ver MONO en planilla.js). Devuelve en palabras lo que no coincide con Dalux; lo vacío en cualquiera de los dos no se compara
function contraMono(p, m, lista) {
  const D = [], c = corrido(p, lista)?.pf || p, x = v => fmt(v), igG = (a, b) => { const g = z => (String(z ?? '').match(/\d{4,}/g) || []).sort().join(); return g(a) === g(b); }, na = v => /^(N ?[/.]? ?A|-)$/.test(norm(v)), e0 = v => fmt(v, 0);
  const [m0, m1] = m.a != null && m.z != null && m.a > m.z ? [m.z, m.a] : [m.a, m.z]; // hay hojas que anotan el avance al revés
  for (const [k, l, v] of [['pkIni', 'PK inicial', m0], ['pkFin', 'PK final', m1]]) { const y = mm(c[k]); if (y != null && y === y && v != null && Math.abs(y - v) > 10) D.push(`${l} ${x(v)} y Dalux ${x(y)}`); else if (y == null && v != null && !vacio(k === 'pkIni' ? p.pkFin || p.pkIni : p.pkIni)) D.push(`${l} ${x(v)} y Dalux no lo trae`); }
  const F = numeros(p).filter(z => z.n != null && z.k != null && z.k === z.k).map(z => [z.n, z.k]), M = m.P.filter(z => z[0] != null && z[1] != null), o = L => L.map(z => z.join()).sort().join(';'), di = L => [...L].sort((a, b) => a[0] - b[0]).map(z => `${z[0]} en ${fPk(z[1])}`).join('; ');
  if (M.length && (p.paradas || []).length && !esFrente(p)) { const sin = M.filter(z => !F.some(f => f[0] === z[0] && Math.abs(f[1] - z[1]) < 100)), mas = F.filter(f => !M.some(z => f[0] === z[0] && Math.abs(f[1] - z[1]) < 100)); if (sin.length || mas.length) D.push([sin.length && `fila ${di(sin)}, que Dalux no trae así`, mas.length && `no tiene la ${di(mas)} de Dalux`].filter(Boolean).join(' y ')); }
  const L = {}; for (const [l, t] of [['p_l1', 'p_t1'], ['p_l2', 'p_t2']]) { const a = noAplica(p[l]) ? null : mL(p[l]), b = mm(p[t]); if (a > 0 && b > 0) L[a] = (L[a] || 0) + b / 1000; } const fb = mm(p.p_ft) / 1000 || 0, tx = (L, f) => [...Object.entries(L).filter(z => z[1]).sort((a, b) => a[0] - b[0]).map(([l, n]) => `${n} de ${fmt(+l, 1)} m`), f && `${f} de fibra`].filter(Boolean).join(' y ');
  if (m.t && Object.keys(L).length && (Object.keys({ ...L, ...m.l }).some(k => (L[k] || 0) !== (m.l[k] || 0)) || fb !== (m.f || 0) && (fb || p.p_ft != null && !vacio(p.p_ft)))) D.push(`${tx(m.l, m.f)}, y Dalux ${tx(L, fb)}`);
  if (m.m2 != null && mm(p.m_m2) != null && m.m2 !== mm(p.m_m2)) D.push(`malla ${e0(m.m2)} m² y Dalux ${e0(mm(p.m_m2))}`);
  for (const [q, n, g, v, e] of [['r', 'primera capa', m.gs, m.ms, m.es], ['s', 'segunda capa o única', m.g2, m.mc, m.e2]]) {
    const G = p[q + '_guia']; if (vacio(G) || vacio(g)) continue; if (na(g)) { D.push(`dice que no lleva ${n} y Dalux trae la guía ${G}`); continue; }
    if (!igG(G, g)) D.push(`guía de ${n} ${g} y Dalux ${G}`); const y = mm(p[q + '_proy']) ?? mm(p[q + '_rec']); if (v != null && y != null && v !== y) D.push(`${e0(v)} m³ en ${n} y Dalux ${e0(y)}`); const s = mm(p[q + '_esp']); if (e != null && s != null && e !== s) D.push(`espesor de ${n} ${e0(e)} mm y Dalux ${e0(s)}`);
  }
  return D;
}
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
      for (let j = i + 1; j < Z.length && Z[j].a < z.b; j++) { const t = Math.min(z.b, Z[j].b) - Z[j].a; pon('solape', t, [z.p, Z[j].p], pisan(z, Z[j], t)); }
      if (u && z.a > u.b) { const t = z.a - u.b, d = `${n(u.p)} termina en ${fmt(u.b)} y ${n(z.p)} parte en ${fmt(z.a)}: `; if (t <= 1000) pon('hueco', t, [u.p, z.p], d + `faltan ${fmt(t)} m.`); else if (t <= 5000) pon('falta', t, [u.p, z.p], d + `quedan ${fmt(t)} m sin PF.`); }
      if (!u || z.b > u.b) u = z;
    }
  }
  // filas de pernos: número de a uno y PK cada 1,2 m, dentro de cada PF y al pasar al que lo toca
  for (const L of G.values()) {
    const Q = L.filter(p => !esFrente(p) && p.paradas?.length).map(p => ({ p, F: numeros(p) })), pasos = [];
    for (const q of Q) { q.ok = q.F.every(x => x.n != null && x.k != null && x.k === x.k); if (q.ok) { q.F.sort((x, y) => x.n - y.n); q.d = q.F.slice(1).map((x, i) => [x.n - q.F[i].n, x.k - q.F[i].k]); pasos.push(...q.d.map(d => Math.abs(d[1]))); } }
    const otro = pasos.length > 5 && pasos.filter(d => d === PASO).length < pasos.length / 2; // labor con otra separación en todas sus filas
    const dice = q => q.F.map(x => `${q.p.paradas[x.i].n} en ${x.pk || 'vacío'}`).join('; ');
    for (const q of Q) { if (!q.ok) { pon('fila', 9e6, [q.p], `${n(q.p)} tiene una fila con el número o el PK mal escrito: ${dice(q)}.`); continue; }
      const s = Math.sign(q.d[0]?.[1] || 1), mN = q.d.some(d => d[0] !== 1), mK = !otro && q.d.some(d => d[1] !== s * PASO); q.mal = mN || mK;
      if (q.mal) pon('fila', 8e6, [q.p], `${n(q.p)}, ${mN && mK ? 'el número no sigue y el PK no avanza 1,2 m' : mN ? 'el número no sigue' : 'el PK no avanza 1,2 m'}: ${dice(q)}.`); }
    // filas anotadas fuera del avance: son del PF vecino
    for (const q of Q) { if (!q.ok) continue; const a = mm(q.p.pkIni), b = mm(q.p.pkFin); if (a == null || b == null || a !== a || b !== b || a > b) continue; const de = q.F.filter(x => x.k < a - BORDE || x.k > b + BORDE); if (!de.length || q.mal) continue;
      q.F = q.F.filter(x => !de.includes(x)); pon('rebasa', Math.max(...de.map(x => Math.max(a - x.k, x.k - b))), [q.p], `${n(q.p)} va de ${fmt(a)} a ${fmt(b)} y anota ${de.map(fFila).join('; ')}: ${de.length === 1 ? 'queda' : 'quedan'} fuera de su avance.`); if (!q.F.length) q.ok = false; }
    for (const q of Q) { if (!q.ok || q.mal) continue; const V = Q.filter(r => r !== q && r.ok && !r.mal && mm(q.p.pkFin) != null && mm(r.p.pkIni) === mm(q.p.pkFin)); if (!V.length) continue;
      const R = V.map(r => { const x = q.F.reduce((m, f) => f.k > m.k ? f : m), y = r.F.reduce((m, f) => f.k < m.k ? f : m); return { r, x, y, dn: Math.abs(y.n - x.n), dk: y.k - x.k }; }).sort((u, v) => Math.abs(u.dk - PASO) - Math.abs(v.dk - PASO))[0];
      const mN = R.dn !== 1, mK = !otro && R.dk !== PASO; if (mN || mK) pon('fila', Math.abs(R.dk - PASO), [q.p, R.r.p], `${n(q.p)} tiene la fila ${R.x.n} en ${fmt(R.x.k, 1)} y ${n(R.r.p)} la ${R.y.n} en ${fmt(R.y.k, 1)}: ${[mN && 'los números no son seguidos', mK && `hay ${fmt(R.dk)} m y no 1,20`].filter(Boolean).join(' y ')}.`); }
  }
  const dia = p => fecha(p.creada || p.fecha);
  for (const [x, S] of g) { const L = [...S]; for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) { const [p, q] = [L[i], L[j]], t = dia(p) && dia(q) ? Math.round(Math.abs(dia(p) - dia(q)) / 864e5) : 0;
    if (nLab(p.labor) !== nLab(q.labor) && t >= 7) pon('guia', t, [p, q], `La guía ${x} está en ${n(p)}, ${p.labor}, y en ${n(q)}, ${q.labor}, creados con ${t} días de diferencia.`); } }
  // el plano solo se exige donde los demás PF firmados del mismo nivel lo traen
  const N = {}; for (const p of lista) if (cerrado(p)) (N[p.nivel || ''] ||= []).push(p);
  for (const L of Object.values(N)) { const v = L.filter(p => vacio(p.plano)); if (v.length && v.length < L.length / 4) v.forEach(p => pon('plano', 0, [p], `${n(p)}, ${p.labor}, está completado sin plano de fortificación.`)); }
  // un plano distinto al que traen el PF anterior y el siguiente de la misma labor
  for (const L of G.values()) { const V = L.filter(p => !vacio(p.plano)).sort((x, y) => +nPF(x.pf) - +nPF(y.pf)), bs = p => planoBase(p.plano).replace(/^ND20S04-?I2/, 'ND20S04-I2');
    V.forEach((p, i) => { const a = V[i - 1], b = V[i + 1]; if (!a || !b) return; const x = norm(a.plano) === norm(b.plano) && planoVer(p.plano) != null && bs(p) === bs(a) && planoVer(p.plano) > planoVer(a.plano);
      if (bs(a) === bs(b) && bs(p) !== bs(a) && V.filter(q => bs(q) === bs(p)).length === 1 || x && planoVer(a.plano) != null) pon('otro', 0, [p], `${n(p)} declara ${p.plano}. El ${n(a)} y el ${n(b)}, de la misma labor, declaran ${norm(a.plano) === norm(b.plano) ? a.plano : planoBase(a.plano)}.`); }); }
  for (const p of lista) for (const q of ['r', 's']) { const v = String(p[q + '_guia'] ?? '').trim(); if (/^[\/\-,;]|[\/\-,;)]$/.test(v) && !/\(.*\)$/.test(v)) pon('signo', 0, [p], `${n(p)}, ${p.labor}: la guía dice "${v}".`); }
  return H.sort((a, b) => b.m - a.m);
}
