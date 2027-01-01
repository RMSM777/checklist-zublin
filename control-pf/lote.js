// Vista "Por lote": carga muchos PF desde un Excel, CSV o filas pegadas y los revisa todos con las reglas de nucleo.js. Sin IA.
{
const $ = id => document.getElementById(id), esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';'), pl = (n, u, v) => `${n} ${n === 1 ? u : v}`;

// ---------- lectura de archivos a filas ----------
async function filasExcel(buf) { // [{nombre, F: [[celda]]}]
  const z = new Zip(buf), li = xml(await z.lee('xl/workbook.xml')), re = xml(await z.lee('xl/_rels/workbook.xml.rels')), st = await z.lee('xl/sharedStrings.xml');
  const ss = st ? tg(xml(st), 'si').map(s => tg(s, 't').filter(t => t.parentNode.localName !== 'rPh').map(t => t.textContent).join('')) : [];
  const R = Object.fromEntries(tg(re, 'Relationship').map(x => [x.getAttribute('Id'), x.getAttribute('Target')])), out = [];
  for (const s of tg(li, 'sheet')) {
    const id = s.getAttribute('r:id') || [...s.attributes].find(a => a.localName === 'id')?.value, t = R[id]; if (!t) continue;
    const x = await z.lee(t[0] === '/' ? t.slice(1) : 'xl/' + t); if (!x) continue;
    const F = [];
    for (const [i, r] of tg(xml(x), 'row').entries()) { const L = []; let j = 0; for (const c of tg(r, 'c')) { const ref = c.getAttribute('r'); j = ref ? rc(ref)[0] : j + 1; const ty = c.getAttribute('t'), v = tg(c, 'v')[0]?.textContent; L[j - 1] = ty === 'inlineStr' ? tg(c, 't').map(q => q.textContent).join('') : v == null || v === '' ? '' : ty === 's' ? ss[+v] ?? '' : ty === 'b' ? (v === '1' ? 'SI' : 'NO') : ty === 'str' || ty === 'e' || ty === 'd' ? v : +v; } F.push(Array.from(L, q => q ?? '')); }
    out.push({ nombre: s.getAttribute('name'), F });
  }
  return out;
}
function filasTexto(t) { // CSV o pegado desde Excel, con comillas
  const l1 = t.split(/\r?\n/).find(x => x.trim()) || '', s = ['\t', ';', ','].map(c => [l1.split(c).length, c]).sort((a, b) => b[0] - a[0])[0][1], F = [[]]; let v = '', q = false;
  for (let i = 0; i < t.length; i++) { const c = t[i]; if (q) { if (c === '"') { if (t[i + 1] === '"') { v += '"'; i++; } else q = false; } else v += c; } else if (c === '"' && !v) q = true; else if (c === s) { F.at(-1).push(v.trim()); v = ''; } else if (c === '\n') { F.at(-1).push(v.trim()); v = ''; F.push([]); } else if (c !== '\r') v += c; }
  F.at(-1).push(v.trim()); return F.filter(f => f.some(x => x !== ''));
}
const texto = b => { try { return new TextDecoder('utf-8', { fatal: true }).decode(b).replace(/^\uFEFF/, ''); } catch { return new TextDecoder('windows-1252').decode(b); } };

// ---------- qué es cada columna ----------
const PAR = [['q_n', 'Parada / N°'], ['q_pk', 'Parada / PK'], ['q_b', 'Parada / N° de pernos marcados'], ['q_o', 'Parada / Observación']];
const OPC = [...CAMPOS.map(c => [c.k, c.l]), ...PAR, ...EXTRA.map(([k, t]) => [k, 'Lista de Dalux / ' + t]), ['m_nota', 'Control de malla / Nota de la instalación']], DIC = {}; OPC.forEach(([k, l]) => DIC[norm(l)] = k);
{ const n = {}; CAMPOS.forEach(c => { const l = norm(c.l.split(' / ')[1]); n[l] = l in n ? null : c.k; }); for (const l in n) if (n[l]) DIC[l] ??= n[l]; }
const SIN = [[/^PUNTO DE RETENCION/, 'punto'], [/^(FECHA (DE )?CREA(DA|CION)|CREAD[OA]( EL)?)$/, 'creada'], [/^LARGO (DE )?AVANCE/, 'av'], [/^NIVEL$/, 'nivel'], [/^ESTADO$/, 'estado'],
  // Dalux repite el nombre y agrega 2 a la segunda: la primera es sobre roca y la segunda sobre malla
  [/^(N[°º.]?|NUMERO) ?(DE )?GUIA$/, 'r_guia'], [/^(N[°º.]?|NUMERO) ?(DE )?GUIA ?2$/, 's_guia'], [/^M(3|³) RECEP[A-Z]*$/, 'r_rec'], [/^M(3|³) RECEP[A-Z]* ?2$/, 's_rec'], [/^M(3|³) PROY[A-Z]*$/, 'r_proy'], [/^M(3|³) PROY[A-Z]* ?2$/, 's_proy'], [/^ESPESOR( \(?MM\)?)?$/, 'r_esp'], [/^ESPESOR( \(?MM\)?)? ?2$/, 's_esp'], [/^(CON )?FIBRA$/, 'r_fib'], [/^(CON )?FIBRA ?2$/, 's_fib'],
  [/^TIPO (DE )?PERNO$/, 'p_def'], [/^INDICA .*PERNO$/, ''], [/^PLANO DE FORT[A-Z]* ?\d*$/, 'plano'], [/^CONTROL DE MALLA$/, 'm_ap'],
  [/^(PF|N[°ºO]?\.? ?(DE )?(PF|FORMULARIO|PROTOCOLO)|NUMERO|N[°º]|FOLIO|ID)$/, 'pf'], [/^LABOR/, 'labor'], [/^FECHA( DEL? (PF|PROTOCOLO|FORMULARIO))?$/, 'fecha'], [/FECHA.*(EJECUCION|TRONADURA)/, 'x_fecha'], [/^TURNO/, 'turno'],
  [/^DETALLE (DE )?PERNOS.*OBSERVACION/, 'q_o'], [/^DETALLE (DE )?PERNOS.*PARADA$/, 'q_n'], [/^DETALLE (DE )?PERNOS.*PK$/, 'q_pk'], [/^DETALLE (DE )?PERNOS.*PERNOS?$/, 'q_b'],
  [/PARADA.*PK|PK.*PARADA/, 'q_pk'], [/(N[°º]|NUMERO).*PARADA|^PARADA$/, 'q_n'], [/PERNOS? (DE LA|POR|EN) PARADA|^N[°º] (DE )?PERNOS?$/, 'q_b'], [/OBSERVACION.*(PERNO|PARADA)/, 'q_o'],
  [/PK.*INI|^PKI$/, 'pkIni'], [/PK.*FIN|^PKF$/, 'pkFin'], [/PLANO DE FORT|CODIGO.*PLANO/, 'plano'], [/^PLANO$/, 'area'], [/^SECCION$/, 'sec'], [/PRIMERA CAPA|SHOTCRETE.*ROCA/, 'r_ap'], [/TOTAL.*LARGO.*1/, 'p_t1'], [/TOTAL.*LARGO.*2/, 'p_t2'], [/LARGO.*2/, 'p_l2'], [/LARGO.*1/, 'p_l1'], [/LARGO.*FIBRA/, 'p_fl'], [/(CANTIDAD|TOTAL).*FIBRA/, 'p_ft'], [/PERNOS?.*FIBRA/, 'p_fib'], [/^TOTAL( DE)?( PERNOS)?$/, 'p_tot'],
  [/^3\.5\b/, 'm_inst'], [/^3\.0\b/, 'm_30'], [/^3\.1\b/, 'm_31'], [/^3\.2\b/, 'm_32'], [/^3\.3\b/, 'm_33'], [/^3\.4\b/, 'm_34'], [/^4\.8\b/, 's_sec'], [/^INSTALACION (DE )?MALLA ?\d*$/, 'm_inst'], [/INSTALACION.*MALLA/, 'm_inst'], [/TIPO.*MALLA/, 'm_tipo'], [/M(2|²).*MALLA|MALLA.*M(2|²)/, 'm_m2']];
const adivina = h => { const n = norm(h).replace(/\s*[:*]$/, ''); return n ? SIN.find(([r]) => r.test(n))?.[1] || DIC[n] || '' : ''; };
function encabezado(F) { let m = { n: 0, i: -1 }; F.slice(0, 30).forEach((f, i) => { const k = new Set(f.map(x => typeof x === 'string' ? adivina(x) : '').filter(Boolean)), n = k.size + (k.has('pf') ? 2 : 0); if (n > m.n) m = { n, i }; }); return m.i; }

// ---------- celda -> dato ----------
const deNum = v => String(Math.round(v * 1e6) / 1e6).replace('.', ','); // 345.24000000000001 -> 345,24
function aFecha(v) {
  if (typeof v === 'number') return v > 30000 && v < 80000 ? fserie(Math.floor(v)) : String(v);
  const s = String(v).trim(); let m = /^(\d{4})-(\d\d)-(\d\d)/.exec(s); if (m) return `${m[3]}-${m[2]}-${m[1]}`;
  m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4}|\d{2})(?:[ ,T].*)?$/.exec(s); return m ? `${m[1].padStart(2, '0')}-${m[2].padStart(2, '0')}-${m[3].length === 2 ? '20' + m[3] : m[3]}` : s;
}
const opcion = (f, v) => { const n = norm(v); return f[3].find(o => norm(o) === n) || (f[3] === SN ? /^(SI|S|YES|TRUE|VERDADERO|X|1|CON FIBRA|HELICOIDAL.*)$/.test(n) ? 'SI' : /^(NO|N|FALSE|FALSO|0|SIN FIBRA)$/.test(n) || f[0] === 'p_def' && n ? 'NO' : null : f[3].find(o => n && (norm(o).startsWith(n) || n.startsWith(norm(o)) || n.replace(/\W/g, '') === norm(o).replace(/\W/g, '')))) || null; };
const CK = Object.fromEntries(CAMPOS.map(c => [c.k, c.f]));
const porFila = t => { const G = []; let u = null; for (const x of String(t).split(';').map(x => x.trim())) { if (x === '') { if (u) G.push(u); G.push([]); u = null; continue; } if (!/^\d{1,2}$/.test(x)) return null; if (!u) u = [+x]; else if (+x <= u.at(-1)) { G.push(u); u = [+x]; } else u.push(+x); } if (u) G.push(u); return G; };
const enRangos = L => { const R = []; for (const x of L) { const u = R.at(-1); u && u[1] === x - 1 ? u[1] = x : R.push([x, x]); } return R.map(([a, b]) => a === b ? a : a + '-' + b).join(','); };
const raro = new WeakMap(), noLeido = (p, k) => { if (!raro.has(p)) raro.set(p, new Set()); raro.get(p).add(k); }; // celdas con algo escrito que no se reconoció: no están en blanco
function armar(F, i, mapa) { // filas -> PF. Un PF puede ocupar varias filas (una por parada)
  const cols = mapa.map((k, j) => [k, j]).filter(([k]) => k), pfs = new Map(), av = [], hay = new Set(cols.map(([k]) => k)); let p = null, sueltas = 0; const otras = new Map();
  const cp = cols.find(([k]) => k === 'pf')?.[1];
  for (const f of F.slice(i + 1)) {
    const c = String(f[cp] ?? '').trim(), n = /(\d+)/.exec(c)?.[1];
    if (n) { const k = String(+n); if (!pfs.has(k)) pfs.set(k, { paradas: [], ok: {}, pf: k }); p = pfs.get(k); } else if (c || !p) { if (f.some(x => x !== '')) sueltas++; continue; }
    const q = { n: '', pk: '', b: '', o: '' };
    for (const [k, j] of cols) {
      let v = f[j]; if (k === 'pf' || v === '' || v == null) continue;
      if (k.startsWith('q_')) { q[k.slice(2)] = typeof v === 'number' ? deNum(v) : String(v).trim(); continue; }
      const t = CK[k] || [k, k, 't'];
      if (/fecha|creada/.test(k)) v = aFecha(v);
      else if (k === 'av') v = typeof v === 'number' ? deNum(v) : String(v).trim();
      else if (k === 'm_nota') v = String(v).trim();
      else if (k === 'm_inst') { const o = instala(v); if (!o) { otras.set(String(v).trim(), p.pf); noLeido(p, k); continue; } v = o; }
      else if (t[2] === 's') { const o = opcion(t, v); if (!o) { av.push(`PF-${p.pf}: no reconocí "${v}" en ${t[1]}.`); noLeido(p, k); continue; } v = o; }
      else v = typeof v === 'number' ? deNum(v) : t[2] === 'n' || k === 'p_l2' ? String(v).trim().replace(/\s*(mm|m²|m2|m³|m3|m)$/i, '') : String(v).trim();
      if (vacio(p[k])) p[k] = v; else if (norm(p[k]) !== norm(v)) av.push(`PF-${p.pf}: ${t[1]} aparece como "${p[k]}" y como "${v}".`);
    }
    // Dalux junta todas las paradas en una celda: "12;13;14" y "30.46;31.66;32.86"
    // el número de perno viene corrido, fila tras fila: "1;2;...;12;1;2;...;12". Cada vez que el número baja empieza otra fila, y una fila sin pernos deja un ";" de más
    const nf0 = String(q.n).split(';').length; if (/;/.test(q.b) || q.b && nf0 > 1) { const G = porFila(q.b); if (G && G.length === nf0) q.b = G.map(enRangos).join(';'); else { p.p_det = String(q.b.split(';').filter(x => x.trim()).length); q.b = ''; p._sinB = 1; } }
    const S = ['n', 'pk', 'b', 'o'].map(c => String(q[c]).split(';').map(x => x.trim())), nf = Math.max(S[0].length, S[1].length);
    if (nf > 1) { if (S[0].length !== S[1].length) av.push(`PF-${p.pf}: trae ${S[0].length} números de parada y ${S[1].length} PK.`);
      for (let i = 0; i < nf; i++) p.paradas.push({ n: S[0][i] || '', pk: (S[1][i] || '').replace('.', ','), b: S[2].length === nf ? S[2][i] : '', o: S[3].length === nf ? S[3][i] : '' }); }
    else if (q.n || q.pk || q.b) { q.pk = q.pk.replace('.', ','); p.paradas.push(q); }
  }
  const base = CAMPOS.map(c => c.k).filter(k => !k.startsWith('x_') && k !== 'pf' && !hay.has(k)); if (!hay.has('q_n') || !hay.has('q_pk')) base.push('paradas'); if (!hay.has('q_b')) base.push('p_b'); if (!hay.has('q_o')) base.push('p_o');
  for (const x of pfs.values()) { x.sin = [...base]; if (x._sinB) { x.sin.push('p_b'); delete x._sinB; } if (!hay.has('tipo')) x.tipo = (mm(x.pkIni) != null && mm(x.pkIni) === mm(x.pkFin)) || cierre(x) || /'$/.test(nSec(x.sec)) ? 'Término de labor' : 'Avance'; }
  // el plano de cada nivel es un campo distinto en Dalux: si ninguno ya enviado a firma lo trae en un nivel, esa columna no vino
  const X = [...pfs.values()], con = new Set(X.filter(p => !vacio(p.plano)).map(p => p.nivel || '')), van = new Set(X.filter(p => enFirma(p) || cerrado(p)).map(p => p.nivel || ''));
  // una columna con dato en casi ningún PF firmado es otro campo de Dalux con nombre parecido, no el del formulario
  const fir = X.filter(p => (enFirma(p) || cerrado(p)) && p.m_ap === 'SI'), poca = hay.has('m_inst') && fir.length > 20 && fir.filter(p => !vacio(p.m_inst)).length < fir.length * .05;
  for (const x of X) {
    if (x.m_nota) { if (x.m_inst === 'Otro' || vacio(x.m_inst)) x.m_inst = (hay.has('m_inst') && instala(x.m_nota)) || 'Otro: ' + x.m_nota; delete x.m_nota; }
    if (poca && vacio(x.m_inst)) x.sin.push('m_inst');
    if (hay.has('plano') && hay.has('nivel') && van.has(x.nivel || '') && !con.has(x.nivel || '')) x.sin.push('plano');
    if (!hay.has('r_ap') && (!vacio(x.r_guia) || !vacio(x.r_rec))) x.r_ap = 'SI'; if (!hay.has('s_ap') && (!vacio(x.s_guia) || !vacio(x.s_rec))) x.s_ap = 'SI';
    if (!hay.has('p_fib') && mm(x.p_ft) > 0) x.p_fib = 'SI';
    const fl = F.slice(0, i).flat().map(String).filter(t => /^(Estado|Punto de retenci)/i.test(t)).join(', '); x.filtro = fl;
  }
  if (otras.size) av.push(`La columna Instalación de Malla trae notas y no el tipo de instalación: ${[...otras].map(([v, n]) => `PF-${n}, "${v}"`).join('; ')}.`);
  if (sueltas) av.push(`${pl(sueltas, 'fila quedó', 'filas quedaron')} fuera porque no se reconoce su N° de PF.`);
  // columnas en las que manda este archivo, también cuando la celda viene en blanco. Si en un archivo grande una columna viene vacía entera, es que Dalux no la mandó
  const conDato = k => k === 'paradas' ? X.some(p => p.paradas.length) : X.some(p => !vacio(p[k])), trae = new Set([...hay].filter(k => k !== 'pf' && k !== 'm_nota' && !k.startsWith('q_'))); if (hay.has('q_n') && hay.has('q_pk')) trae.add('paradas');
  if (X.length >= 50) for (const k of trae) if (!conDato(k)) { trae.delete(k); X.forEach(x => x.sin.includes(k) || x.sin.push(k)); }
  return { pfs: X, av, trae };
}
// Dalux no dice hacia dónde avanza la labor: se deduce de cómo empalman sus PF
function direccion(L) {
  const G = {}; for (const p of L) (G[nLab(p.labor)] ||= []).push(p);
  for (const g of Object.values(G)) { g.sort((a, b) => +nPF(a.pf) - +nPF(b.pf)); let s = 0; const ini = new Set(), fin = new Set();
    for (const p of g) { // cada frente avanza a su lado: manda el PF anterior que toca a este
      const a = mm(p.pkIni), b = mm(p.pkFin), t = sentido(p) || (a != null && fin.has(a) ? 'PK mayor' : b != null && ini.has(b) || b == null && a != null && ini.has(a) ? 'PK menor' : '');
      if (t) s += t === 'PK mayor' ? 1 : -1; if (p.sin?.includes('dir') || !p.dir) p.dir = t; if (a != null) ini.add(a); if (b != null) fin.add(b); }
    g.forEach(p => p.dir ||= s < 0 ? 'PK menor' : 'PK mayor'); g.forEach(p => { const c = corrido(p, g); if (c) p.dir = c.pf.dir; });
    for (const q of cadena(g[0].labor, g).C) if (q.de && (q.giro || q.d !== q.sv)) q.p.dir = q.d > 0 ? 'PK mayor' : 'PK menor'; }
}
/* El último Excel reemplaza al anterior por completo (Rodrigo, 31-12-2026: "que la nueva carga sea la última versión y no dejes tomada la carga anterior").
   Nada de una carga pasada se arrastra, tampoco lo que este Excel no trae: al PF-1034 le quedaba un TOTAL de 36 que en Dalux ya decía 48.
   Solo siguen las marcas de "lo revisé" y las medidas propias (mensura y guía adjunta, x_), que no salen de Dalux */
const une = (v, n, trae = new Set(), dif = []) => {
  if (!v) return n; const o = { ...n, ok: v.ok || {} }; if (v.creado) o.creado = v.creado;
  for (const k in v) if (k.startsWith('x_') && vacio(o[k]) && !vacio(v[k])) o[k] = v[k];
  const fl = p => (p.paradas || []).map(x => `${x.n} en ${x.pk}`).join(', '), ig = (a, b) => vacio(a) && vacio(b) || norm(a ?? '') === norm(b ?? '') || (mm(a) != null && mm(a) === mm(b));
  for (const k of trae) if (!['punto', 'estado', 'nivel', 'creada', 'av'].includes(k) && !raro.get(n)?.has(k)) { const a = k === 'paradas' ? fl(v) : v[k], b = k === 'paradas' ? fl(n) : n[k]; if (!ig(a, b)) dif.push([k, vacio(a) ? '' : a, vacio(b) ? '' : b]); }
  return o;
};

// ---------- revisión del lote ----------
let ult = [], ver = '', tope = 200, rango = null;
const LSg = { get(k) { try { return JSON.parse(localStorage.getItem('pf:' + k)); } catch { return null; } }, set(k, v) { try { localStorage.setItem('pf:' + k, JSON.stringify(v)); } catch {} } };
let info = LSg.get('ultimoArchivo');
let vistosB = {}; // lo que la persona marcó como "Está bien"
const claveV = (pf, y) => `${pf}|${y.t}|${y.d}`, claveH = h => h.c + '|' + h.ps.map(p => nPF(p.pf)).sort().join('-') + '|' + h.d;
const agrupa = (L, k) => { const G = new Map(); for (const p of L) { const x = k(p); G.has(x) ? G.get(x).push(p) : G.set(x, [p]); } return G; };
const mezcla = p => [String(p.nivel || ''), nLab(p.labor).split('-')[0], mm(p.p_t1) || 0, mm(p.p_t2) || 0, mm(p.p_ft) || 0, p.paradas?.length || 0].join('|');
const frente = p => mm(p.pkIni) != null && mm(p.pkIni) === mm(p.pkFin), tipoM = p => frente(p) ? 'frente' : String(p.nivel || '') + '|' + nLab(p.labor).split('-')[0];
function revisarLote(E, H) {
  const A = PF.todos(), T = PF.tabla(), G = agrupa(A, p => nLab(p.labor)), M = agrupa(A.filter(cerrado), mezcla), MA = agrupa(A.filter(p => cerrado(p) && mm(p.m_m2) > 0), tipoM), gu = new Map();
  A.forEach(p => { if (!p.parcial) guiasDe(p).forEach(([g]) => { gu.has(g) || gu.set(g, new Set()); gu.get(g).add(p); }); });
  return E.map(p => { const n = nPF(p.pf), LL = G.get(nLab(p.labor)) || [], pv = buscarPrev(p, LL), r = revisarEn(p, pv, corrido(p, LL)?.next || null, T, LL), igs = (M.get(mezcla(p)) || []).length;
    // una combinación de pernos que ya se firmó varias veces en labores iguales no es una alerta
    if (igs >= 3) r.R.forEach(y => { if (y.s === 'ver' && y.t === 'Pernos por parada' && !y.rut) y.rut = 1; });
    // m² de malla: con suficientes PF firmados del mismo tipo, solo llama la atención lo que se sale de lo ya visto
    const mt = (MA.get(tipoM(p)) || []).map(q => mm(q.m_m2)), m2 = mm(p.m_m2);
    if (mt.length >= 5 && m2 > 0) { r.R = r.R.filter(y => !(y.s === 'ver' && y.t === 'm² de malla')); const lo = Math.min(...mt), hi = Math.max(...mt); if ((m2 < lo && (frente(p) || !(mm(p.pkFin) - mm(p.pkIni) < 3000))) || m2 > hi) r.R.push({ e: 5, s: 'ver', t: 'm² de malla', d: `Son ${p.m_m2}. Los ${mt.length} ${frente(p) ? 'frentes' : 'PF parecidos'} ya completados tienen entre ${fmt(lo, 0)} y ${fmt(hi, 0)}. Confirma lo instalado.` }); }
    const c = clasifica(p, r), cam = H.find(h => h.c === 'cambiado' && h.ps[0] === p); if (cam) { if (!c.o.some(y => y.t === 'PK en el casillero cambiado')) c.o.push({ t: 'PK en el casillero cambiado', d: cam.d }); c.v = c.v.filter(y => y.t !== 'Empalme'); c.i = c.i.filter(y => !/^PK (inicial|final)$/.test(y.t)); }
    const toca = c.o.concat(c.v).some(y => y.t === 'Empalme');
    for (const h of H) if (h.ps.some(q => nPF(q.pf) === n)) { if (h.c === 'solape' || h.c === 'hueco') { if (h.c === 'solape' ? !c.v.some(y => y.d === h.d) && (!toca || h.m > 500) : !toca) c.v.push({ t: h.c === 'solape' ? 'Se pisa con otro PF' : 'No empalma', d: h.d }); } else if (h.c === 'reves' && !c.o.length) c.v.push({ t: 'PK al revés', d: h.d }); }
    for (const [g, q] of guiasDe(p)) { const us = [...gu.get(g) || []], rp = repartida(g, us); if (rp?.bien) continue; for (const o of us) if (nPF(o.pf) !== n && !vecinos(p, o)) c.v.push({ t: 'Guía repetida', d: `La ${g} también está en el PF-${nPF(o.pf)}, ${o.labor}. ${rp ? `Entre todos proyectan ${fmt(rp.suma, 0)} m³ y la guía trae ${fmt(rp.rec, 0)}.` : o[q + '_rec'] === p[q + '_rec'] ? `Los dos anotan ${p[q + '_rec']} m³: confirma que no sean los mismos.` : 'Confirma cómo se repartieron los m³.'}` }); }
    c.v = c.v.filter(y => !vistosB[claveV(n, y)]); c.c = c.o.length ? 'o' : c.v.length ? 'v' : c.i.length ? 'i' : 'k';
    c.cua = cuadra(corrido(p, LL)?.pf || p, pv, corrido(p, LL)?.next || null, r.cad); c.viene = vieneDe(r.cad); return { p, pv, r, ...c }; });
}
const HIS = { cambiado: 'PK en el casillero cambiado', reves: 'PK al revés', solape: 'Tramos que se pisan', rebasa: 'Filas de pernos fuera de su avance', fila: 'Filas de pernos que no siguen', falta: 'Tramos sin PF, puede faltar uno', hueco: 'Tramos que no empalman', guia: 'Misma guía en labores distintas', plano: 'Sin plano de fortificación', otro: 'Plano distinto al de sus vecinos', signo: 'Guía con un signo de más' };
const EST = { o: ['Corregir', 'Hay un dato malo'], v: ['Decidir tú', 'Algo no calza y necesita tu criterio'], i: ['Por completar', 'Faltan datos y aún lo tiene el inspector'], k: ['Sin errores', 'Bien en todo lo que trae el archivo'] };
const COMO = p => vacio(p.punto) ? '' : enInspector(p) ? 'Se corrige con Editar y Guardar.' : `Está en ${p.punto}: primero Devolver, luego Editar.`;
// qué permite revisar cada columna que todavía no viene
const PIDE = [['fecha', 'Fecha', 'elegir bien la versión del plano; por ahora se usa la fecha en que se creó'], ['turno', 'Turno', 'ver si falta'], ['sec', 'Sección', 'compararla con el plano'], ['plano', 'Plano de Fortificación de cada nivel', 'ver si está puesto y si es la versión correcta. En Dalux cada nivel tiene su propia columna con este mismo nombre: agrégalas todas'], ['paradas', 'DETALLE DE PERNOS, Parada y PK', 'ver que las filas sigan y avancen 1,2 m'], ['p_b', 'DETALLE DE PERNOS, N° de perno', 'decir en qué fila falta un perno'], ['p_l1', 'Largo perno 1', 'compararlo con el plano'], ['p_l2', 'Largo perno 2', 'compararlo con el plano'], ['p_tot', 'TOTAL', 'sumar los pernos'], ['m_inst', '3.5 Instalación de malla', 'ver si es gradiente, piso o acodamiento. En Dalux busca la columna que empieza con 3.5, porque la otra trae solo notas'], ['m_tipo', 'Tipo de malla', 'confirmar que sea MFI 3500-100'], ['r_ap', 'Aplica Primera Capa de Shotcrete', 'saber si falta la guía sobre roca'], ['s_esp', 'Espesor', 'compararlo con el plano'], ['s_proy', 'M3 Proyectados', 'compararlos con los recepcionados'], ['r_fib', 'Fibra, la de la primera capa', 'ver si falta']];
function pinta() {
  const T = PF.todos().filter(p => !p.parcial).sort((x, y) => +nPF(x.pf) - +nPF(y.pf)); $('loQ').hidden = $('loC').hidden = !T.length;
  const tit = (a, b) => { $('vh').textContent = a; $('vp').textContent = b; };
  if (!T.length) { $('loR').innerHTML = ''; return tit(PF.listo() ? 'Revisa tus protocolos' : 'Cargando…', PF.listo() ? 'Elige el Excel que descargas de Dalux. El resultado sale al instante.' : 'Un momento.'); }
  const N = T.map(p => +nPF(p.pf)), a = +nPF($('loA').value), b = +nPF($('loB').value), lab = nLab($('loLab').value), arch = !a && !b && !lab && info ? new Set(info.pfs.map(String)) : null;
  $('loA').placeholder = N[0]; $('loB').placeholder = N.at(-1);
  let E = T.filter(p => (!a || +nPF(p.pf) >= a) && (!b || +nPF(p.pf) <= b) && (!lab || nLab(p.labor).includes(lab)) && (!arch || arch.has(nPF(p.pf)))); if (arch && !E.length) E = T;
  const dentro = new Set(E.map(p => nPF(p.pf))), HT = historia(PF.todos()), ce = E.filter(cerrado); E = E.filter(p => !cerrado(p));
  const HV = HT.filter(h => h.ps.every(cerrado) && h.ps.some(p => dentro.has(nPF(p.pf))) && !vistosB[claveH(h)]), nv = Object.keys(vistosB).length;
  const X = ult = revisarLote(E, HT.filter(h => !h.ps.every(cerrado))), n = k => X.filter(x => x.c === k).length; if (ver && !n(ver)) ver = '';
  tit(n('o') ? pl(n('o'), 'PF por corregir', 'PF por corregir') : n('v') ? `Nada por corregir, ${pl(n('v'), 'por decidir', 'por decidir')}` : X.length ? 'Sin errores' : 'Todos completados', `${ce.length ? `${pl(X.length, 'PF en curso', 'PF en curso')} y ${pl(ce.length, 'completado', 'completados')}` : pl(X.length, 'protocolo revisado', 'protocolos revisados')}${arch && E !== T ? ` del ${info.exp ? `Excel que ${info.de ? esc(info.de) + ' bajó' : 'se bajó'} de Dalux el ${cuandoB(info.exp)}` : `archivo ${info.nombre}, cargado el ${info.cuando}`}` : ''}.`);
  const V = X.filter(x => !ver || x.c === ver).sort((x, y) => 'ovik'.indexOf(x.c) - 'ovik'.indexOf(y.c)), li = A => A.map(y => `<li><b>${esc(y.t)}.</b> ${esc(y.d)}</li>`).join('');
  const nd = new Map(); X.forEach(x => (x.p.sin || []).forEach(k => nd.set(k, (nd.get(k) || 0) + 1))); const fal = PIDE.filter(([k]) => nd.has(k) && (k !== 'p_b' || nd.get(k) > X.length / 2)), rut = {}; X.forEach(x => new Set(x.r.R.filter(y => y.s === 'ver' && y.rut).map(y => y.t)).forEach(t => rut[t] = (rut[t] || 0) + 1));
  const no = []; if (a && b && b - a < 2000 && !lab) { const S = new Set(X.map(x => +nPF(x.p.pf))); for (let i = a; i <= b; i++) if (!S.has(i)) { const u = no.at(-1); u && u[1] === i - 1 ? u[1] = i : no.push([i, i]); } }
  const abierto = [...document.querySelectorAll('#loR>details[open]')].map(d => d.id);
  const hace = arch && info?.exp ? (Date.now() - new Date(info.exp)) / 36e5 : 0, MO = PF.mono?.()?.L || {}, LM = X.map(x => { const m = MO[nPF(x.p.pf)], D = m ? contraMono(x.p, m, PF.todos()) : []; return D.length ? { x, m, D, k: `${nPF(x.p.pf)}|Monografía|${D.join('|')}` } : null; }).filter(y => y && !vistosB[y.k]), nM = X.filter(x => MO[nPF(x.p.pf)]).length;
  $('loR').innerHTML = `${hace >= 4 ? `<div class="it ver"><b>Este Excel se bajó de Dalux hace ${hace < 48 ? Math.floor(hace) + ' horas' : Math.floor(hace / 24) + ' días'}</b>Lo que se corrigió después en Dalux todavía no aparece aquí. Baja uno nuevo antes de revisar.</div>` : ''}<div class="cu" role="group" aria-label="Mostrar">${Object.entries(EST).map(([k, [t, d]]) => `<button class="${k}" data-ver="${k}" aria-pressed="${ver === k}"${n(k) ? '' : ' disabled'}><b>${n(k)}</b><strong>${t}</strong><span>${d}</span></button>`).join('')}</div>
  ${ver ? '<button data-ver="">Mostrar todos</button>' : ''}
  <div class="pfs">${V.slice(0, tope).map(x => { const p = x.p; return `<article class="pf ${x.c}"><div><h3>PF-${esc(nPF(p.pf))}</h3><p>${esc(p.labor || 'Sin labor')}</p><p class="nota">${p.fecha ? esc(p.fecha) : p.creada ? 'Creado ' + esc(p.creada) : ''}<br>PK ${esc(p.pkIni || 'vacío')} a ${esc(p.pkFin || 'vacío')}</p></div><div><span class="tag ${x.c}">${EST[x.c][0]}</span>${x.o.length ? `<ul>${li(x.o)}</ul>` : ''}${x.v.length ? `${x.o.length ? '<p class="nota">Además, decide tú:</p>' : ''}<ul>${x.v.map(y => `<li><b>${esc(y.t)}.</b> ${esc(y.d)} <button class="bien" data-bien="${esc(claveV(nPF(p.pf), y))}">Está bien</button></li>`).join('')}</ul>` : ''}${x.i.length ? `<p>Falta completar: ${esc(x.i.map(y => y.t).join(', '))}.</p>` : ''}${x.cua?.ac?.length ? x.cua.ac.map(y => `<p class="nota acep"><b>Excepción aceptada.</b> ${esc(dAcep(y))}</p>`).join('') : x.cua?.hay && !x.cua.malas && x.cua.av ? `<p class="nota">Filas de pernos correctas: en ${fmt(x.cua.av)} m de avance ${x.cua.E.length === 1 ? 'cabe 1' : `caben ${x.cua.E.length}`}${x.cua.E.length ? `, de la ${x.cua.E[0].n} a la ${x.cua.E.at(-1).n}` : ''}.</p>`.replace(/, de la (\d+) a la \1\./, ', la $1.') : ''}${x.viene ? `<p class="nota">${esc(x.viene)} <button class="bien" data-lab="${esc(p.labor)}">Ver la labor</button></p>` : ''}${x.c === 'k' ? `<p>No encontré ${x.cua?.ac?.length ? 'otros ' : ''}errores.</p>` : COMO(p) ? `<p class="nota">${esc(COMO(p))}</p>` : ''}</div><button data-ab="${esc(PF.idDe(p))}" aria-label="Ver el PF ${esc(nPF(p.pf))}">Ver</button></article>`; }).join('')}</div>${V.length > tope ? `<button id="loMas">Mostrar ${Math.min(200, V.length - tope)} más</button>` : ''}
  ${LM.length ? `<details id="d5"><summary>Distinto a la monografía (${LM.length} PF)</summary><div class="pila caja"><p>La monografía y Dalux no dicen lo mismo. Uno de los dos está mal: confírmalo con la guía o con la mensura.</p><ul class="his">${LM.map(y => `<li><b>PF-${esc(nPF(y.x.p.pf))}, ${esc(y.x.p.labor)}.</b> Hoja ${esc(y.m.h)}, fila ${y.m.r}: ${esc(y.D.join('. '))}. <button class="bien" data-bien="${esc(y.k)}">Está bien</button> <button class="bien" data-ab="${esc(PF.idDe(y.x.p))}">Ver</button></li>`).join('')}</ul></div></details>` : nM ? `<p class="nota">Los ${nM} PF en curso que están en las monografías coinciden con Dalux.</p>` : ''}
  ${ce.length ? `<details id="d3"><summary>Ya completados: ${HV.length ? pl(HV.length, 'cosa que mirar', 'cosas que mirar') : 'nada que mirar'} en ${ce.length} PF</summary><div class="pila caja"><p>Estos PF ya están firmados. Aquí sale solo lo que no calza entre ellos. Si algo está bien así, márcalo y no vuelve a salir.</p>${Object.entries(HIS).map(([k, t]) => { const L = HV.filter(h => h.c === k); return L.length ? `<div><h3>${t} (${L.length})</h3><ul class="his">${L.map(h => `<li>${k === 'guia' || k === 'plano' || k === 'otro' || k === 'signo' ? '' : `<b>${esc(k === 'reves' ? 'PF-' + nPF(h.ps[0].pf) + ', ' : '')}${esc(h.labor)}.</b> `}${esc(h.d)} <button class="bien" data-bien="${esc(claveH(h))}">Está bien</button></li>`).join('')}</ul></div>` : ''; }).join('')}</div></details>` : ''}
  ${ce.length && (a || b || lab) ? `<details id="d4"><summary>PF completados de tu búsqueda (${ce.length})</summary><ul class="his">${ce.slice(0, 200).map(p => `<li><b>PF-${esc(nPF(p.pf))}</b> ${esc(p.labor)}, PK ${esc(p.pkIni || 'vacío')} a ${esc(p.pkFin || 'vacío')} <button class="bien" data-ab="${esc(PF.idDe(p))}">Ver</button></li>`).join('')}</ul>${ce.length > 200 ? '<p class="nota">Se muestran los primeros 200.</p>' : ''}</details>` : ''}
  ${nv ? `<div class="fila"><button id="loV">Volver a mostrar lo que marqué como "Está bien" (${nv})</button></div>` : ''}
  ${X.some(x => x.p.filtro) ? `<div class="it ver"><b>El archivo viene filtrado (${esc(X.find(x => x.p.filtro).p.filtro)})</b>Faltan los PF anteriores de cada labor, así que casi no se pudo revisar si los PK empalman. En Dalux quita ese filtro antes de exportar.</div>` : ''}
  ${fal.length ? `<details id="d1"><summary>Agrega estas columnas en Dalux para revisar más (${fal.length})</summary><ul class="okl">${fal.map(([, t, d]) => `<li><b>${esc(t)}</b>: para ${esc(d)}.</li>`).join('')}</ul></details>` : ''}
  <details id="d2"><summary>Lo que no se pudo comprobar</summary><ul class="okl">${nd.has('paradas') ? `<li><b>${nd.get('paradas')} PF</b> Número y PK de cada parada: el archivo no los trae.</li>` : ''}${Object.entries(rut).sort((x, y) => y[1] - x[1]).map(([t, n]) => `<li><b>${n} PF</b> ${esc(t)}</li>`).join('')}</ul></details>
  ${no.length ? `<details id="d3"><summary>PF de ese rango que no están cargados</summary><p>${no.map(([p, q]) => p === q ? p : p + ' a ' + q).join(', ')}</p></details>` : ''}`;
  abierto.forEach(i => $(i) && ($(i).open = true));
}
const marca = k => { vistosB[k] = 1; PF.ajuste.pon('vistos', { k: Object.keys(vistosB) }); pinta(); };
let t; for (const i of ['loA', 'loB', 'loLab']) $(i).addEventListener('input', () => { tope = 200; ver = ''; clearTimeout(t); t = setTimeout(pinta, 250); });
$('loR').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.ab) PF.abrirPF(b.dataset.ab); else if (b.dataset.lab) PF.abreLabor(b.dataset.lab); else if (b.dataset.bien) marca(b.dataset.bien); else if (b.id === 'loV') { vistosB = {}; PF.ajuste.pon('vistos', { k: [] }); pinta(); } else if (b.dataset.ver != null) { ver = ver === b.dataset.ver ? '' : b.dataset.ver; tope = 200; pinta(); document.querySelector(`#loR [data-ver="${ver}"]`)?.focus(); } else if (b.id === 'loMas') { tope += 200; pinta(); } });
$('loC').onclick = () => { const j = A => A.map(x => `${x.t}: ${x.d}`).join(' / '); PF.copia([['PF', 'Labor', 'Fecha', 'Creado', 'Punto de retención', 'PK inicial', 'PK final', 'Resultado', 'Corregir', 'Decidir', 'Por completar'], ...ult.filter(x => !ver || x.c === ver).map(x => [nPF(x.p.pf), x.p.labor, x.p.fecha, x.p.creada, x.p.punto, x.p.pkIni, x.p.pkFin, EST[x.c][0], j(x.o), j(x.v), x.i.map(y => y.t).join(', ')])].map(f => f.map(x => String(x ?? '').replace(/[\t\n]/g, ' ')).join('\t')).join('\n'), 'Resultado copiado. Abre Excel y pégalo.'); };

// ---------- carga ----------
// Dalux escribe arriba quién bajó el Excel y cuándo: "31 dic. 2026, 05:38"
const MES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
function bajada(F, i) { for (let r = 0; r < Math.min(i, 12); r++) for (const c of F[r]) { const m = /^(\d{1,2}) ([a-z]{3})[a-z]*\.? (\d{4}),? (\d{1,2}):(\d\d)/i.exec(String(c).trim()), k = m ? MES.indexOf(m[2].toLowerCase()) : -1; if (k >= 0) return { exp: `${m[3]}-${String(k + 1).padStart(2, '0')}-${m[1].padStart(2, '0')}T${m[4].padStart(2, '0')}:${m[5]}`, de: r >= 2 ? String(F[r - 2].find(x => x !== '') || '') : '' }; } return {}; }
const cuandoB = e => `${e.slice(8, 10)}-${e.slice(5, 7)}-${e.slice(0, 4)} a las ${e.slice(11)}`;
let H = [], hi = 0, fi = 0, mapa = [], mem = null, archivo = '', igual = false; const est = m => $('loE').textContent = m;
async function lee(f, tx) {
  if (window.versionVieja && await window.versionVieja()) return est('Esta página quedó con una versión anterior. Se está actualizando: en unos segundos vuelve a elegir el Excel.');
  igual = false; est('Leyendo el archivo…'); $('loM').innerHTML = ''; archivo = f ? f.name : 'pegado';
  try { if (f) { const b = await f.arrayBuffer(); H = new Uint8Array(b)[0] === 0x50 ? await filasExcel(b) : [{ nombre: f.name, F: filasTexto(texto(b)) }]; } else H = [{ nombre: 'Pegado', F: filasTexto(tx) }]; } catch { return est('No pude abrir ese archivo. Tiene que ser el Excel que descargas de Dalux.'); }
  H = H.filter(h => h.F.length > 1); if (!H.length) return est('El archivo no trae protocolos.');
  mem ||= (await PF.ajuste.lee('columnas'))?.mapa || {};
  hi = H.map((h, i) => [new Set((h.F[encabezado(h.F)] || []).map(x => typeof x === 'string' ? adivina(x) : '').filter(Boolean)).size, i]).sort((a, b) => b[0] - a[0])[0][1];
  elige(); const d = duda(); if (d) { est(d); columnasUI(true); } else cargar();
}
$('loX').addEventListener('change', () => { const f = $('loX').files[0]; if (f) lee(f); $('loX').value = ''; });
$('loL').onclick = () => { const v = $('loT').value; v.trim() ? lee(null, v) : est('Pega primero las filas, con sus títulos.'); };
const za = $('loZ'); for (const ev of ['dragover', 'drop']) za.addEventListener(ev, e => { e.preventDefault(); if (ev === 'drop' && e.dataTransfer.files[0]) lee(e.dataTransfer.files[0]); });
function elige() { const F = H[hi].F; fi = Math.max(0, encabezado(F)); mapear(); }
function mapear() { const F = H[hi].F, us = new Set(), c35 = F[fi].some(h => /^3\.5\b/.test(norm(h))); mapa = Array.from({ length: Math.max(...F.map(f => f.length)) }, (_, j) => { const h = norm(F[fi][j]), k = h in mem ? mem[h] : adivina(F[fi][j] ?? '').replace(/^m_inst$/, c35 && !/^3\.5\b/.test(h) ? 'm_nota' : 'm_inst'); if (!k || (us.has(k) && k !== 'plano')) return ''; us.add(k); return k; }); }
// lo único que la página no puede resolver sola
function duda() {
  const F = H[hi].F, T = F[fi].map(norm), k = new Set(mapa); if (!k.has('pf')) return 'No encontré la columna con el N° de PF. Indícala abajo.'; if (!k.has('labor')) return 'No encontré la columna Labor. Agrégala en Dalux o indícala abajo.';
  const dud = [['r_guia', 's_guia'], ['r_rec', 's_rec']].find(([r, s]) => { const j = mapa.indexOf(r); return j >= 0 && !k.has(s) && !(T[j] in mem) && !/ROCA|PRIMERA/.test(T[j]); });
  if (dud) return `La columna "${F[fi][mapa.indexOf(dud[0])]}" viene una sola vez. Indica abajo si es del shotcrete sobre roca o sobre malla.`;
  const [g, h, m] = ['r_guia', 's_guia', 'm_ap'].map(x => mapa.indexOf(x)); if (g >= 0 && h >= 0 && m >= 0 && !(T[g] in mem)) { const L = F.slice(fi + 1).filter(f => !/^S/.test(norm(f[m]))), q = (x, y) => L.filter(f => !vacio(f[x]) && vacio(f[y])).length; if (q(h, g) > q(g, h)) return 'Las dos columnas de guía parecen cambiadas. Indica abajo cuál es sobre roca y cuál sobre malla.'; }
  return '';
}
function columnasUI(abre) {
  const F = H[hi].F;
  $('loM').innerHTML = `<details${abre ? ' open' : ''}><summary>Columnas que reconocí</summary><div class="pila caja"><div class="fila">${H.length > 1 ? `<label>Hoja<select id="loH">${H.map((h, i) => `<option value="${i}"${i === hi ? ' selected' : ''}>${esc(h.nombre)}</option>`).join('')}</select></label>` : ''}<label>Fila de los títulos<input id="loFi" inputmode="numeric" value="${fi + 1}"></label></div>
  <table class="stack"><thead><tr><th>Columna</th><th>Ejemplo</th><th>Es el dato</th></tr></thead><tbody>${mapa.map((k, j) => { const h = F[fi][j], ej = F.slice(fi + 1).map(f => f[j]).find(x => x !== '' && x != null); return h === '' || h == null ? '' : `<tr><td data-l="Columna"><b>${esc(h)}</b></td><td data-l="Ejemplo">${esc(k === 'creada' || /fecha/.test(k) ? aFecha(ej ?? '') : typeof ej === 'number' ? deNum(ej) : String(ej ?? '').slice(0, 60))}</td><td data-l="Dato"><select data-j="${j}" aria-label="Dato de la columna ${esc(h)}"><option value="">No usar</option>${OPC.map(([v, l]) => `<option value="${v}"${v === k ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select></td></tr>`; }).join('')}</tbody></table>
  <div class="fila"><button class="p" id="loG">Revisar con estas columnas</button></div></div></details>`;
}
$('loM').addEventListener('change', e => { const q = e.target; if (q.id === 'loH') { hi = +q.value; elige(); columnasUI(true); } else if (q.id === 'loFi') { const n = +q.value - 1; if (H[hi].F[n]) { fi = n; mapear(); columnasUI(true); } } else if (q.dataset.j) { const j = +q.dataset.j; mapa[j] = q.value; mem[norm(H[hi].F[fi][j])] = q.value; } });
$('loM').addEventListener('click', e => { if (e.target.id === 'loF') { igual = true; $('loM').innerHTML = ''; cargar(); } if (e.target.id === 'loG') { H[hi].F[fi].forEach((h, j) => { if (/GUIA|RECEP/.test(norm(h))) mem[norm(h)] = mapa[j]; }); PF.ajuste.pon('columnas', { mapa: mem }); cargar(); } });
async function cargar() {
  if (!PF.listo()) { est('Esperando tus datos guardados…'); for (let i = 0; i < 50 && !PF.listo(); i++) await new Promise(r => setTimeout(r, 400)); if (!PF.listo()) return est('No se pudieron abrir tus datos guardados. Vuelve a abrir la página.'); }
  const k = mapa.filter(Boolean), dup = k.find((x, i) => x !== 'plano' && x !== 'm_inst' && k.indexOf(x) !== i); if (dup) return est(`Dos columnas apuntan a "${OPC.find(o => o[0] === dup)[1]}". Deja una.`);
  if (!k.includes('pf') || !k.includes('labor')) return est('Indica qué columnas traen el N° de PF y la labor.');
  const { pfs, av, trae } = armar(H[hi].F, fi, mapa), quit = [], B = bajada(H[hi].F, fi); if (!pfs.length) return est('No encontré números de PF en esa columna.');
  // un Excel bajado antes que el último cargado traería de vuelta lo que ya se corrigió
  const u0 = B.exp && !igual ? await PF.ajuste.lee('ultimo') : null;
  if (u0?.exp && B.exp < u0.exp) { est(`Este Excel es más antiguo. Se bajó de Dalux el ${cuandoB(B.exp)} y el último cargado es del ${cuandoB(u0.exp)}${u0.de ? `, de ${u0.de}` : ''}. No se cargó, para no traer de vuelta lo ya corregido.`); $('loM').innerHTML = '<div class="fila"><button id="loF">Cargarlo igual</button></div>'; return; }
  est('Comparando con lo guardado…'); try { await PF.relee(); } catch { return est('No se pudo leer lo guardado. Revisa la conexión y vuelve a elegir el archivo.'); }
  const V = Object.fromEntries(PF.todos().map(p => [nPF(p.pf), p])), J = pfs.map(p => { const f = [], v = V[p.pf], o = une(v, p, trae, f); if (f.length && !cerrado(o)) quit.push([p.pf, f]); return o; }), nv = pfs.filter(p => !V[p.pf]).length, dentro = new Set(J.map(p => p.pf));
  // un PF que ya no viene en la lista completa fue borrado en Dalux: no se compara más con él. Si el archivo viene filtrado no se sabe, y quedan todos
  const ult1 = Math.max(...J.map(p => +nPF(p.pf) || 0)), aus = PF.todos().filter(p => !p.parcial && !dentro.has(nPF(p.pf)) && +nPF(p.pf) < ult1), sale = J.length >= 50 && aus.length && aus.length <= J.length * .03 && !J.some(p => p.filtro) ? aus : [];
  direccion([...PF.todos().filter(p => !dentro.has(nPF(p.pf)) && !sale.includes(p)).map(p => ({ ...p })), ...J]);
  const mal = await PF.guardaLote(J, n => est(`Guardando… ${n}`)), d = new Date(); if (sale.length) mal.push(...await PF.borrados(sale, B.exp || d.toISOString().slice(0, 16)));
  info = { nombre: archivo, cuando: `${String(d.getDate()).padStart(2, '0')}-${String(d.getMonth() + 1).padStart(2, '0')}-${d.getFullYear()}`, pfs: J.map(p => p.pf), ...B }; LSg.set('ultimoArchivo', info); PF.ajuste.pon('ultimo', info);
  PF.refresca(); $('loA').value = $('loB').value = $('loLab').value = $('loT').value = ''; ver = ''; tope = 200; columnasUI(false);
  // qué cambió en los PF en curso, para que se vea que la corrección llegó
  const nom = k => k === 'paradas' ? 'Filas de pernos' : CK[k]?.[1] ? (/^r_/.test(k) ? CK[k][1] + ' sobre roca' : /^s_/.test(k) ? CK[k][1] + ' sobre malla' : CK[k][1]) : k, Q = quit.sort((a, b) => b[0] - a[0]);
  if (sale.length) $('loM').innerHTML += `<div class="it ver"><b>Ya no ${sale.length === 1 ? 'está' : 'están'} en Dalux: ${sale.map(p => 'PF-' + esc(nPF(p.pf))).join(', ')}</b>No se ${sale.length === 1 ? 'usa' : 'usan'} más para comparar.</div>`;
  if (Q.length) $('loM').innerHTML += `<details${Q.length <= 15 ? ' open' : ''}><summary>Qué cambió desde la carga anterior (${Q.length} PF)</summary><ul class="okl">${Q.slice(0, 100).map(([n, f]) => `<li><b>PF-${esc(n)}</b> ${f.map(([k, a, b]) => esc(nom(k)) + ': ' + (a === '' ? `ahora ${esc(b)}` : b === '' ? `decía ${esc(a)} y en Dalux está en blanco` : `de ${esc(a)} a ${esc(b)}`)).join('; ')}.</li>`).join('')}</ul></details>`;
  if (av.length) $('loM').innerHTML += `<details open><summary>Avisos del archivo (${av.length})</summary><ul class="okl">${av.slice(0, 100).map(x => `<li>${esc(x)}</li>`).join('')}</ul></details>`;
  est(`Listo: ${pl(J.length - mal.length, 'protocolo', 'protocolos')}, ${nv} nuevos y ${J.length - nv} actualizados.` + (mal.length ? ` No se guardaron: ${mal.length > 20 ? mal.length + ' PF' : mal.map(p => p.pf).join(', ')}. Vuelve a elegir el archivo.` : '')); pinta();
}
const pintaMono = () => { const F = Object.values(PF.mono()?.F || {}), e = $('loNd'); if (e) e.textContent = F.length ? `En uso: ${pl(F.length, 'monografía', 'monografías')}, ${F.length === 1 ? 'cargada' : 'la última cargada'} el ${F.map(x => x.cuando).sort((a, b) => a.split('-').reverse().join() < b.split('-').reverse().join() ? 1 : -1)[0]}.` : 'Todavía no hay ninguna cargada.'; };
$('loN').addEventListener('change', async () => { const f = [...$('loN').files]; $('loN').value = ''; if (!f.length) return; for (let i = 0; i < 50 && !PF.listo(); i++) await new Promise(r => setTimeout(r, 400)); const d = m => $('loNd').textContent = m;
  try { const r = await window.MONO.carga(f, d); pintaMono(); pinta(); if (r.mal.length) d(`No se ${r.mal.length === 1 ? 'pudo' : 'pudieron'} leer: ${r.mal.join(', ')}.`); } catch { d('No se pudieron guardar las monografías. Revisa la conexión y vuelve a elegirlas.'); } });
let pedido = false;
window.pintaLote = async () => { pintaMono(); pinta(); if (!pedido && PF.listo()) { pedido = true; const [u, w] = await Promise.all([PF.ajuste.lee('ultimo'), PF.ajuste.lee('vistos')]); if (u?.pfs) info = u; (w?.k || []).forEach(k => vistosB[k] = 1); if ((u?.pfs || w?.k?.length) && !$('s-lote').hidden) pinta(); } };
}
