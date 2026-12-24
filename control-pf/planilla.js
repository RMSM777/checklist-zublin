// Vista "Planillas": lee una planilla de control (.xlsx/.xlsm, una hoja por labor), dice dónde va cada PF y entrega las filas.
// Nada de esto lo decide la IA. El archivo se lee en el navegador y no se envía a ninguna parte.
// 1) zip y XML   2) lectura de hojas   3) plan de llenado   4) revisión de la planilla   5) escritura de una copia   6) pantalla

// ---------- 1. zip y XML ----------
const u8 = s => new TextEncoder().encode(s), txt8 = b => new TextDecoder().decode(b);
const paso = async (b, s) => new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(s)).arrayBuffer());
const CRC = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
const crc = b => { let c = ~0; for (const x of b) c = CRC[(c ^ x) & 255] ^ (c >>> 8); return ~c >>> 0; };
class Zip {
  constructor(buf) {
    this.b = new Uint8Array(buf); const v = this.v = new DataView(buf); this.e = []; this.cambio = new Map();
    let p = buf.byteLength - 22; while (p >= 0 && v.getUint32(p, true) !== 0x06054b50) p--;
    if (p < 0) throw Error('no es un Excel');
    let n = v.getUint16(p + 10, true), q = v.getUint32(p + 16, true);
    while (n--) {
      const nl = v.getUint16(q + 28, true), xl = v.getUint16(q + 30, true), cl = v.getUint16(q + 32, true), off = v.getUint32(q + 42, true);
      const ini = off + 30 + v.getUint16(off + 26, true) + v.getUint16(off + 28, true), cs = v.getUint32(q + 20, true);
      this.e.push({ n: txt8(this.b.subarray(q + 46, q + 46 + nl)), m: v.getUint16(q + 10, true), t: v.getUint32(q + 12, true), crc: v.getUint32(q + 16, true), us: v.getUint32(q + 24, true), d: this.b.subarray(ini, ini + cs) });
      q += 46 + nl + xl + cl;
    }
  }
  tiene(n) { return this.e.some(x => x.n === n); }
  async lee(n) { const x = this.e.find(x => x.n === n); if (!x) return null; return txt8(x.m ? await paso(x.d, new DecompressionStream('deflate-raw')) : x.d); }
  // lo que no cambió se copia byte por byte (macros, imagen, comentarios)
  async arma() {
    const L = [], C = []; let off = 0;
    for (const x of this.e) {
      if (this.cambio.get(x.n) === null) continue;
      let { m, crc: c, us, d } = x; const nom = u8(x.n);
      if (this.cambio.has(x.n)) { const r = u8(this.cambio.get(x.n)); c = crc(r); us = r.length; d = await paso(r, new CompressionStream('deflate-raw')); m = 8; }
      const h = new DataView(new ArrayBuffer(30)), k = new DataView(new ArrayBuffer(46));
      h.setUint32(0, 0x04034b50, true); k.setUint32(0, 0x02014b50, true); k.setUint16(4, 20, true);
      for (const [w, o] of [[h, 4], [k, 6]]) { w.setUint16(o, 20, true); w.setUint16(o + 2, 0x800, true); w.setUint16(o + 4, m, true); w.setUint32(o + 6, x.t, true); w.setUint32(o + 10, c, true); w.setUint32(o + 14, d.length, true); w.setUint32(o + 18, us, true); w.setUint16(o + 22, nom.length, true); }
      k.setUint32(42, off, true); L.push(new Uint8Array(h.buffer), nom, d); C.push(new Uint8Array(k.buffer), nom); off += 30 + nom.length + d.length;
    }
    const cs = C.reduce((s, x) => s + x.length, 0), f = new DataView(new ArrayBuffer(22)), n = C.length / 2;
    f.setUint32(0, 0x06054b50, true); f.setUint16(8, n, true); f.setUint16(10, n, true); f.setUint32(12, cs, true); f.setUint32(16, off, true);
    return new Blob([...L, ...C, f.buffer]);
  }
}
// un archivo suelto dentro de un .zip (la página no puede entregar .xlsm directo)
async function empaca(n, blob) { const d = new Uint8Array(await blob.arrayBuffer()), f = new Date(), z = Object.create(Zip.prototype); z.cambio = new Map(); z.e = [{ n, m: 0, t: ((f.getFullYear() - 1980 << 25 | f.getMonth() + 1 << 21 | f.getDate() << 16 | f.getHours() << 11 | f.getMinutes() << 5) >>> 0), crc: crc(d), us: d.length, d }]; return z.arma(); }
const NS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const xml = s => { const d = new DOMParser().parseFromString(s, 'application/xml'); if (d.getElementsByTagName('parsererror').length) throw Error('XML dañado'); return d; };
const tg = (n, t) => [...n.getElementsByTagNameNS('*', t)];
const colN = s => { let n = 0; for (const c of s) n = n * 26 + c.charCodeAt(0) - 64; return n; };
const colL = n => { let s = ''; for (; n; n = (n - 1) / 26 | 0) s = String.fromCharCode(65 + (n - 1) % 26) + s; return s; };
const rc = ref => { const m = /^([A-Z]+)(\d+)$/.exec(ref); return [colN(m[1]), +m[2]]; };
const rango = s => { const [a, b = a] = s.replace(/\$/g, '').split(':'), [c1, r1] = rc(a), [c2, r2] = rc(b); return { c1, r1, c2, r2 }; };
const mueve = (f, dc, dr) => f.replace(/"[^"]*"|(\$?)\b([A-Z]{1,3})(\$?)(\d+)\b(?!\()/g, (t, a, c, b, r) => c ? a + (a ? c : colL(colN(c) + dc)) + b + (b ? r : +r + dr) : t);

// ---------- 2. lectura ----------
class Hoja {
  constructor(nombre, ruta, doc, ss) {
    Object.assign(this, { nombre, ruta, doc, ss }); this.sd = tg(doc, 'sheetData')[0]; this.f = new Map(); this.c = new Map(); this.com = {};
    for (const r of tg(this.sd, 'row')) { this.f.set(+r.getAttribute('r'), r); for (const c of tg(r, 'c')) this.c.set(c.getAttribute('r'), c); }
    this.m = tg(doc, 'mergeCell').map(x => rango(x.getAttribute('ref')));
  }
  v(ref) { // valor guardado: texto, número o null
    const c = this.c.get(ref); if (!c) return null; const t = c.getAttribute('t'), v = tg(c, 'v')[0]?.textContent;
    if (t === 'inlineStr') return tg(c, 't').map(x => x.textContent).join('') || null;
    if (v == null || v === '') return null;
    return t === 's' ? this.ss[+v] || null : t === 'str' || t === 'e' ? v : t === 'b' ? v === '1' : +v;
  }
  fx(ref) { const c = this.c.get(ref), f = c && tg(c, 'f')[0]; if (!f) return null; if (f.textContent) return f.textContent;
    const m = this.maestra(f.getAttribute('si')); if (!m) return null; const [c1, r1] = rc(m.getAttribute('r')), [c2, r2] = rc(ref); return mueve(tg(m, 'f')[0].textContent, c2 - c1, r2 - r1); }
  maestra(si) { return [...this.c.values()].find(c => { const f = tg(c, 'f')[0]; return f && f.getAttribute('si') === si && f.textContent; }); }
}
const largo = s => { const m = /(\d+(?:[.,]\d+)?)\s*M\b/.exec(norm(s)); return m ? mm(m[1]) : null; };
// ubica las columnas por su título, para que sirvan planillas parecidas con otro orden
function columnas(h) {
  for (let r = 1; r <= 12; r++) {
    const T = {}; for (const c of tg(h.f.get(r) || h.sd.cloneNode(false), 'c')) { const v = h.v(c.getAttribute('r')); if (v != null) T[rc(c.getAttribute('r'))[0]] = v; }
    const E = Object.entries(T).map(([c, v]) => [+c, norm(v)]), hay = (re, d = 0) => E.find(([c, v]) => c > d && re.test(v))?.[0];
    const folio = hay(/^FOLIO/), parada = hay(/^PARADA/); if (!folio || !parada) continue;
    const per = E.filter(([, v]) => /^\d+$/.test(v)).map(([c, v]) => [+v, c]), gs = hay(/GUIA.*SELLO/), g2 = hay(/GUIA.*(2DA|UNICA)/);
    const k = { r, folio, parada, per: Object.fromEntries(per), pk: hay(/^PK$/), sis: hay(/^SISTEMA/), sub: hay(/^SUBSISTEMA/), plano: hay(/^PLANO/), labor: hay(/^LABOR/), sec: hay(/^SECCION/), pki: hay(/^PKI/), pkf: hay(/^PKF/), av: hay(/^AVANCE/), fecha: hay(/^FECHA/), tot: hay(/^TOTAL/),
      malla: hay(/M(2|²) ?(DE )?MALLA/), gs, ms: gs && hay(/^M(3|³)/, gs), es: gs && hay(/^ESPESOR/, gs), g2, m2: g2 && hay(/^M(3|³)/, g2), e2: g2 && hay(/^ESPESOR/, g2), obs: hay(/^OBS/) };
    // letra de cada largo: sale de la fórmula de conteo de su columna
    k.cta = E.filter(([, v]) => /^CA[NT]+\. PERNOS/.test(v)).map(([c, v]) => ({ c, fib: /FIBRA/.test(v), l: largo(v), x: null }));
    k.cta.forEach((q, i) => { for (let y = r + 1; y < r + 9 && !q.x; y++) q.x = /COUNTIF\(.*"(\w)"\)/.exec(h.fx(colL(q.c) + y) || '')?.[1] || null; q.x ||= q.fib ? 'F' : { 2500: 'A', 3000: 'B', 3500: 'C', 4000: 'D' }[q.l] || null; });
    if (k.pk && k.labor && per.length) return k;
  }
  return null;
}
const nFol = s => { const m = /(\d+)/.exec(String(s ?? '')); return m ? String(+m[1]) : ''; };
const esPF = s => /^\s*PF/i.test(String(s ?? ''));
const clave = s => norm(s).replace(/[^A-Z0-9]/g, '').replace(/N(5[12])/g, '$1');
const num = v => v == null ? null : typeof v === 'number' ? Math.round(v * 1000) : mm(v);
const serie = d => Math.round((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - Date.UTC(1899, 11, 30)) / 864e5);
const fserie = n => { const d = new Date(Date.UTC(1899, 11, 30) + n * 864e5); return [d.getUTCDate(), d.getUTCMonth() + 1].map(x => String(x).padStart(2, '0')).join('-') + '-' + d.getUTCFullYear(); };
const fch = v => v == null ? null : typeof v === 'number' ? v : (f => f ? serie(f) : NaN)(fecha(v));
const na0 = v => v == null || /^(N ?[/.]? ?A|-)?$/.test(norm(v));
const mismaGuia = (a, b) => { const g = x => (String(x ?? '').match(/\d{4,}/g) || []).sort().join(); return g(a) === g(b); };
function bloques(h) { // un bloque por protocolo
  const k = h.k, ref = (c, r) => c ? colL(c) + r : 'A0', val = (c, r) => h.v(ref(c, r)), R = [...h.f.keys()].filter(r => r > k.r).sort((a, b) => a - b), B = [];
  for (const r of R) {
    const b = {}; for (const n in k.per) { const x = val(k.per[n], r); if (x != null) b[n] = norm(x); }
    const fol = val(k.folio, r), lab = val(k.labor, r), pern = Object.keys(b).length;
    if (!pern && fol == null && lab == null) continue;
    if (fol != null || lab != null || !B.length) B.push({ r1: r, fol, n: nFol(fol), ns: (String(fol ?? '').match(/\d+/g) || []).map(x => String(+x)), lab, sec: val(k.sec, r), plano: val(k.plano, r), sub: val(k.sub, r), pki: val(k.pki, r), pkf: val(k.pkf, r), fecha: val(k.fecha, r), malla: val(k.malla, r), gs: val(k.gs, r), ms: val(k.ms, r), es: val(k.es, r), g2: val(k.g2, r), m2: val(k.m2, r), e2: val(k.e2, r), P: [] });
    const B0 = B.at(-1); B0.r2 = r; B0.P.push({ r, n: val(k.parada, r), pk: val(k.pk, r), b, plano: val(k.plano, r), sub: val(k.sub, r) });
  }
  return B;
}
async function abrir(buf, archivo) {
  const z = new Zip(buf), wb = xml(await z.lee('xl/workbook.xml')), rel = async p => { const t = await z.lee(p); return t ? Object.fromEntries(tg(xml(t), 'Relationship').map(r => [r.getAttribute('Id'), { t: r.getAttribute('Target'), y: r.getAttribute('Type') }])) : {}; };
  const abs = (t, d) => t[0] === '/' ? t.slice(1) : new URL(t, 'http://x/' + d).pathname.slice(1), R = await rel('xl/_rels/workbook.xml.rels');
  const sst = await z.lee('xl/sharedStrings.xml'), ss = sst ? tg(xml(sst), 'si').map(s => tg(s, 't').filter(t => t.parentNode.localName !== 'rPh').map(t => t.textContent).join('')) : [];
  const st = xml(await z.lee('xl/styles.xml')), xf = tg(tg(st, 'cellXfs')[0], 'xf'), fills = tg(tg(st, 'fills')[0], 'fill').map(f => { const g = tg(f, 'fgColor')[0]; return g ? [...g.attributes].map(a => a.name + a.value).join() : ''; });
  const nf = Object.fromEntries(tg(st, 'numFmt').map(n => [n.getAttribute('numFmtId'), n.getAttribute('formatCode')]));
  const L = { z, wb, archivo, H: [], otras: [], relleno: s => fills[+(xf[+s]?.getAttribute('fillId') || 0)] || '', esFecha: s => { const i = xf[+s]?.getAttribute('numFmtId'); return (i >= 14 && i <= 17) || /[dy]/i.test((nf[i] || '').replace(/\[[^\]]*\]|"[^"]*"/g, '')); } };
  for (const s of tg(wb, 'sheet')) {
    const id = s.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id') || s.getAttribute('r:id'), ruta = abs(R[id].t, 'xl/'), t = await z.lee(ruta); if (!t) continue;
    const doc = xml(t); if (!tg(doc, 'sheetData').length) continue;
    const h = new Hoja(s.getAttribute('name'), ruta, doc, ss); h.k = columnas(h);
    if (!h.k || /^PLANTILLA/i.test(h.nombre)) { L.otras.push(h); continue; }
    h.B = bloques(h); const dir = ruta.replace(/[^/]+$/, ''), hr = await rel(ruta.replace(/([^/]+)$/, '_rels/$1.rels'));
    for (const x of Object.values(hr)) if (/\/comments$/.test(x.y)) for (const c of tg(xml(await z.lee(abs(x.t, dir))), 'comment')) h.com[c.getAttribute('ref')] = tg(c, 't').map(t => t.textContent).join('').trim();
    L.H.push(h);
  }
  if (!L.H.length) throw Error('sin hojas de labor');
  return L;
}
const hojaDe = (L, labor) => vacio(labor) ? null : L.H.find(h => clave(h.nombre) === clave(labor)) || L.H.find(h => h.B.some(b => b.lab && clave(b.lab) === clave(labor)));

// ---------- 3. plan de llenado ----------
// letra de cada perno de una parada. Si hay dos tipos, la observación debe decir cuál es cuál
function letras(pf, p, k) {
  const N = pernos(p.b), out = {}; if (!N || !N.length) return { mal: `la parada ${p.n || '?'} no tiene pernos marcados` };
  const let_ = q => k.cta.find(x => q === 'F' ? x.fib : !x.fib && x.l === q)?.x, dos = pf.p_fib === 'SI' || !noAplica(pf.p_l2), g = [...norm(p.o).matchAll(/PERNOS?\s+(?:DE\s+)?(FIBRA|\d+(?:[.,]\d+)?)\s*(?:MTS?\.?|M)?\s*\(([^)]+)\)/g)];
  const l1 = mm(pf.p_l1);
  if (dos && !g.length) return { mal: `la parada ${p.n || '?'} mezcla dos tipos de perno y su observación no dice cuál es cuál` };
  if (!dos && !(l1 > 0)) return { mal: 'falta el largo del perno' };
  const t = {}; for (const [, q, l] of g) for (const n of pernos(l) || []) t[n] = q === 'FIBRA' ? 'F' : mm(q);
  for (const n of N) { const q = dos ? t[n] : l1, x = q && let_(q);
    if (!q) return { mal: `la observación de la parada ${p.n || '?'} no menciona el perno ${n}` };
    if (!x) return { mal: `la planilla no tiene letra para el perno de ${q === 'F' ? 'fibra' : fmt(q, 0) + ' m'}` };
    if (!k.per[n]) return { mal: `la planilla no tiene columna para el perno ${n}` }; out[n] = x; }
  return { b: out };
}
// Devuelve { tipo: nuevo|completa|igual|no, C: cambios, avisos, choques }. Nunca pisa un dato ya escrito.
function planear(L, pf, ocupadas = {}) {
  const n = nPF(pf.pf), h = hojaDe(L, pf.labor), A = [], X = [], C = [], no = m => ({ tipo: 'no', m, C: [], avisos: A, choques: X, h });
  if (!/^\d+$/.test(n)) return no('Falta el número de PF.');
  if (!h) return no(`La planilla no tiene una hoja para ${pf.labor || 'esta labor'}. Si la labor es nueva, duplica la hoja PLANTILLA en Excel, ponle el nombre de la labor y vuelve a cargar el archivo.`);
  if (pf.parcial) return no('Es una referencia incompleta, no un PF leído de Dalux.');
  const k = h.k, ul = h.B.at(-1), P = pf.paradas || [], T = pf.tipo === 'Término de labor'; if (!P.length) return no('El PF no tiene paradas.');
  const LT = P.map(p => letras(pf, p, k)), m = LT.find(x => x.mal); if (m) return no(`No se puede llenar: ${m.mal}.`);
  for (const [c, l] of [['pkIni', 'PK inicial'], ['pkFin', 'PK final'], ['m_m2', 'm² de malla'], ['r_rec', 'm³'], ['s_rec', 'm³']]) if (Number.isNaN(mm(pf[c]))) return no(`${l} está mal escrito: "${pf[c]}".`);
  if (P.some(p => !(mm(p.pk) >= 0) || mm(p.pk) == null)) return no('Hay una parada sin PK o con el PK mal escrito.');
  const f = vacio(pf.fecha) ? null : fecha(pf.fecha); if (!vacio(pf.fecha) && !f) return no(`La fecha está mal escrita: "${pf.fecha}".`);
  const N = v => { const x = mm(v); return x == null ? null : x / 1000; }, guia = v => vacio(v) ? null : /^\d+$/.test(String(v).trim()) ? +v : String(v).trim();
  const shot = (p, na) => pf[p + '_ap'] === 'SI' ? [guia(pf[p + '_guia']), N(pf[p + '_rec']), N(pf[p + '_esp'])] : pf[p + '_ap'] === 'NO' && na ? ['N/A', 'N/A', 'N/A'] : [null, null, null];
  const [gs, ms, es] = shot('r', true), [g2, m2, e2] = shot('s', false), malla = pf.m_ap === 'NO' ? 'N/A' : N(pf.m_m2);
  const una = [['pki', 'PKi', N(pf.pkIni)], ['pkf', 'PKf', N(pf.pkFin)], ['fecha', 'Fecha', f && serie(f)], ['malla', 'm² malla', malla], ['gs', 'Guía sello', gs], ['ms', 'm³ sello', ms], ['es', 'Espesor sello', es], ['g2', 'Guía 2da capa', g2], ['m2', 'm³ 2da capa', m2], ['e2', 'Espesor 2da capa', e2]].filter(x => k[x[0]]);
  const pon = (c, r, v, q, x = {}) => { if (c && (v != null || x.f)) C.push({ ref: colL(c) + r, c, r, v, q, ...x }); };
  const nPar = p => /^\d+$/.test(String(p.n ?? '').trim()) ? +p.n : norm(p.n) || (T ? 'FRENTE' : null);
  for (const o of L.H) for (const b of o.B) if (b.ns.includes(n) && esPF(b.fol) && o !== h) A.push(`El PF ${n} ya aparece en la hoja ${o.nombre}, fila ${b.r1}.`);
  const b = h.B.find(b => b.ns.includes(n));
  if (b) { // ya está: solo completa lo vacío
    const cmp = (q, a, y, ref) => { if (y == null) return; if (a == null) return 1; const ig = /Guía/.test(q) ? na0(a) === na0(y) && mismaGuia(a, y) : q === 'Fecha' ? fch(a) === y : na0(a) || na0(y) ? na0(a) && na0(y) : num(a) === num(y); if (!ig) X.push(`${q} (${ref}): la planilla dice ${q === 'Fecha' && typeof a === 'number' ? fserie(a) : typeof a === 'number' ? fmt(num(a), 0) : a} y el PF dice ${q === 'Fecha' ? fserie(y) : typeof y === 'number' ? fmt(num(y), 0) : y}.`); };
    for (const [c, q, v] of una) if (cmp(q, b[c], v, colL(k[c]) + b.r1)) pon(k[c], b.r1, v, q, c === 'fecha' ? { fecha: 1 } : {});
    if (k.av && !h.fx(colL(k.av) + b.r1) && (b.pki ?? N(pf.pkIni)) != null && (b.pkf ?? N(pf.pkFin)) != null) pon(k.av, b.r1, null, 'Avance', { f: `${colL(k.pkf)}${b.r1}-${colL(k.pki)}${b.r1}` });
    if (!vacio(pf.sec) && b.sec != null && nSec(b.sec) !== nSec(pf.sec)) X.push(`Sección (${colL(k.sec)}${b.r1}): la planilla dice ${b.sec} y el PF dice ${pf.sec}.`); else if (b.sec == null && !vacio(pf.sec)) pon(k.sec, b.r1, pf.sec, 'Sección');
    if (b.P.length !== P.length) X.push(`La planilla tiene ${b.P.length} filas y el PF tiene ${P.length} paradas.`);
    else P.forEach((p, i) => { const q = b.P[i], w = nPar(p), t = 'Parada ' + (p.n || i + 1);
      if (typeof w === 'number' ? num(q.n) !== w * 1000 : q.n != null && typeof q.n === 'number') X.push(`${t}: en la planilla es la ${q.n ?? '(vacía)'} (fila ${q.r}).`);
      if (num(q.pk) !== mm(p.pk)) X.push(`${t}: PK ${typeof q.pk === 'number' ? fmt(num(q.pk), 1) : q.pk ?? 'vacío'} en la planilla y ${p.pk} en el PF (fila ${q.r}).`);
      const s = JSON.stringify; if (!Object.keys(q.b).length) for (const j in LT[i].b) pon(k.per[j], q.r, LT[i].b[j], 'Pernos'); else if (s(q.b) !== s(LT[i].b)) X.push(`${t}: los pernos no son iguales. Planilla ${resumen(q.b)}; PF ${resumen(LT[i].b)} (fila ${q.r}).`); });
    if (!esPF(b.fol)) A.push(`En la planilla el folio está escrito "${b.fol}". Confirma que sea el PF ${n} y no la numeración antigua en papel.`);
    return { tipo: C.length ? 'completa' : 'igual', C, avisos: A, choques: X, h, r1: b.r1, r2: b.r2, n, pf };
  }
  // nuevo: va debajo de la última fila usada
  const num1 = h.B.flatMap(b => b.P).map(p => p.n).filter(x => typeof x === 'number'), baja = num1.length > 2 && num1.at(-1) < num1[0] && h.B.length > 1;
  if (baja) return no('Esta hoja crece hacia arriba (la labor avanza hacia PK menor). Esa forma todavía no la llena la página.');
  const antes = ocupadas[h.nombre], r1 = antes ? antes.r2 + 1 : ul ? ul.r2 + 1 : k.r + 1, fin = r1 + P.length - 1, prevP = antes ? antes.ult : ul?.P.at(-1), prevF = antes ? antes.pkf : ul?.pkf;
  const est = ul?.P.at(-1), sube = (c, r) => { for (; r > k.r; r--) { const v = c && h.v(colL(c) + r); if (v != null) return v; } return null; }, uR = ul?.r2 ?? k.r;
  const dup = ul && h.B.findLast(b => b.r2 > b.r1), comb = new Set(dup ? h.m.filter(m => m.r1 === dup.r1 && m.r2 === dup.r2 && m.c1 === m.c2).map(m => m.c1) : [k.labor, k.pki, k.pkf, k.av, k.fecha, k.folio, k.malla, k.gs, k.ms, k.es, k.g2, k.m2, k.e2]);
  const pb = vacio(pf.plano) ? null : planoBase(pf.plano), pa = est?.plano; let pkA = prevP && num(prevP.pk);
  P.forEach((p, i) => {
    const r = r1 + i, pk = mm(p.pk), uno = !i;
    for (const [c, q] of [[k.sis, 'Sistema'], [k.sub, 'Subsistema']]) ul && pon(c, r, c && h.v(colL(c) + uR), q);
    pon(k.plano, r, pb ? (pa && planoBase(pa) === pb ? String(pa).trim() : pb) : null, 'Plano');
    if (uno) { pon(k.labor, r, sube(k.labor, uR) || h.nombre, 'Labor'); pon(k.folio, r, 'PF ' + n, 'Folio'); for (const [c, q, v] of una) pon(k[c], r, v, q, c === 'fecha' ? { fecha: 1 } : {}); if (k.av && !vacio(pf.pkIni) && !vacio(pf.pkFin)) pon(k.av, r, null, 'Avance', { f: `${colL(k.pkf)}${r}-${colL(k.pki)}${r}` }); }
    if (uno || !comb.has(k.sec)) pon(k.sec, r, vacio(pf.sec) ? null : pf.sec, 'Sección');
    pon(k.parada, r, nPar(p), 'Parada'); pon(k.pk, r, pk / 1000, 'PK', !T && pkA != null && pk - pkA === PASO && r > k.r + 1 ? { f: `${colL(k.pk)}${r - 1}+1.2` } : {}); pkA = pk;
    for (const j in LT[i].b) pon(k.per[j], r, LT[i].b[j], 'Pernos');
    const per = Object.values(k.per).sort((a, b) => a - b), g = `${colL(per[0])}${r}:${colL(per.at(-1))}${r}`;
    if (k.tot) pon(k.tot, r, null, 'Conteo', { f: `COUNTA(${g})` }); for (const q of k.cta) if (q.x) pon(q.c, r, null, 'Conteo', { f: `COUNTIF(${g},"${q.x}")` });
  });
  const unir = P.length > 1 ? [...comb].filter(Boolean).map(c => `${colL(c)}${r1}:${colL(c)}${fin}`) : [];
  // avisos al agregar
  const np = P.map(nPar), up = prevP?.n, a = mm(pf.pkIni), z = num(prevF);
  if (typeof up === 'number' && typeof np[0] === 'number' && np[0] !== up + 1) A.push(`La planilla termina en la parada ${up} y este PF parte en la ${np[0]}.`);
  if (a != null && z != null && a !== z) A.push(`El PK inicial es ${fmt(a)} y el último PK final de la hoja es ${fmt(z)}: diferencia de ${fmt(Math.abs(a - z))} m.`);
  if (ul && z == null) A.push('El protocolo anterior no tiene PK final en la planilla.');
  if (ul?.n && esPF(ul.fol) && !antes && +ul.n > +n) A.push(`El último de la hoja es el PF ${ul.n}, posterior a este. Confirma si este va en otro lugar.`);
  const s0 = ul?.sec; if (s0 && pf.sec && nSec(s0) !== nSec(pf.sec) && !T) A.push(`La hoja usa sección ${s0} y el PF declara ${pf.sec}.`);
  if (pa && pb && planoBase(pa) !== pb) A.push(`El plano cambia: la hoja usaba ${String(pa).trim()}.`);
  const falta = una.filter(x => x[2] == null).map(x => x[1]); if (falta.length) A.push(`Quedan vacíos: ${falta.join(', ')}.`);
  return { tipo: 'nuevo', C, unir, avisos: A, choques: X, h, r1, r2: fin, n, pf, ult: { n: np.at(-1), pk: mm(P.at(-1).pk) / 1000 }, pkf: N(pf.pkFin) };
}
const resumen = b => { const g = {}; for (const n in b) (g[b[n]] ||= []).push(+n); return Object.entries(g).map(([l, N]) => `${l} ${N.length === N.at(-1) - N[0] + 1 && N.length > 1 ? N[0] + '-' + N.at(-1) : N.join(',')}`).join(' y ') || 'vacío'; };
function planes(L, pfs) { const oc = {}; return [...pfs].sort((a, b) => +nPF(a.pf) - +nPF(b.pf)).map(p => { const q = planear(L, p, oc); if (q.tipo === 'nuevo') oc[q.h.nombre] = { r2: q.r2, ult: q.ult, pkf: q.pkf }; else if (q.tipo === 'completa' && q.r2 === q.h.B.at(-1).r2) { const u = q.h.B.at(-1), f = q.C.find(x => x.q === 'PKf'); oc[q.h.nombre] = { r2: u.r2, ult: u.P.at(-1), pkf: f ? f.v : u.pkf }; } return { ...q, pf: p, n: nPF(p.pf) }; }); }

// texto para pegar en Excel en español: coma decimal, ; y nombres de función en español
const aPegar = x => x.f ? '=' + x.f.replace(/,/g, ';').replace(/(\d)\.(\d)/g, '$1,$2').replace(/COUNTA/g, 'CONTARA').replace(/COUNTIF/g, 'CONTAR.SI') : x.fecha ? fserie(x.v) : typeof x.v === 'number' ? String(x.v).replace('.', ',') : String(x.v);
function pegado(q) { // tramos rectangulares que no pisan nada
  const t = C => { const c1 = Math.min(...C.map(x => x.c)), c2 = Math.max(...C.map(x => x.c)), r1 = Math.min(...C.map(x => x.r)), r2 = Math.max(...C.map(x => x.r)), M = {}; C.forEach(x => M[x.ref] = x);
    return { desde: colL(c1) + r1, hasta: colL(c2) + r2, C, t: Array.from({ length: r2 - r1 + 1 }, (_, i) => Array.from({ length: c2 - c1 + 1 }, (_, j) => { const x = M[colL(c1 + j) + (r1 + i)]; return x ? aPegar(x) : ''; }).join('\t')).join('\n') }; };
  if (q.tipo === 'nuevo') return [t(q.C)];
  const G = []; for (const x of [...q.C].sort((a, b) => a.r - b.r || a.c - b.c)) { const u = G.at(-1)?.at(-1); u && u.r === x.r && u.c + 1 === x.c ? G.at(-1).push(x) : G.push([x]); }
  return G.map(t);
}

// ---------- 4. revisión de la planilla ----------
function auditar(L, tabla) {
  const O = [], di = (h, r, g, t) => O.push({ h: h.nombre, r, g, t }), guias = {}, folios = {}; const F = v => typeof v === 'number' ? fmt(num(v)) : v ?? 'vacío';
  for (const h of L.H) {
    const k = h.k, B = h.B, az = h.c.get('M3') && L.relleno(h.c.get('M3').getAttribute('s')), corto = [], sinAzul = []; let pa = null, fa = null, faltan = [];
    B.forEach((b, i) => {
      const nom = b.fol != null ? String(b.fol).trim() : 'sin folio', v = B[i - 1], a = num(b.pki), z = num(b.pkf), T = b.P.length === 1 && (typeof (b.P[0].n ?? b.P[0].pk) === 'string' || (a != null && a === z));
      if (!b.n) di(h, b.r1, 'Falta', 'El protocolo no tiene número de folio.');
      else if (esPF(b.fol)) (folios[b.n] ||= []).push([h, b.r1]);
      if (v && a != null && num(v.pkf) != null && a !== num(v.pkf)) di(h, b.r1, 'PK', `${nom}: PKi ${F(b.pki)} y el anterior termina en ${F(v.pkf)} (${fmt(Math.abs(a - num(v.pkf)))} m).`);
      if (T && a != null && z != null && a !== z) di(h, b.r1, 'PK', `${nom}: es frente, pero va de ${F(b.pki)} a ${F(b.pkf)}.`);
      if (a != null && z == null) di(h, b.r1, 'Falta', `${nom}: falta el PKf, por eso el avance sale ${F(h.v(colL(k.av) + b.r1))}.`);
      const fe = fch(b.fecha); if (typeof b.fecha === 'string') di(h, b.r1, 'Formato', `${nom}: la fecha está escrita como texto ("${b.fecha}").`);
      if (fe && fa && fe < fa.f) di(h, b.r1, 'Fecha', `${nom}: fecha ${fserie(fe)}, anterior a la del ${fa.n} (${fserie(fa.f)}).`); if (fe) fa = { f: fe, n: nom };
      if (fe && b.n && esPF(b.fol)) (L.fe ||= []).push({ n: +b.n, f: fe, h, r: b.r1 });
      const lab = b.lab; if (lab && clave(lab) !== clave(h.nombre)) di(h, b.r1, 'Formato', `${nom}: la labor dice "${lab}".`); else if (lab && norm(lab).replace(/ /g, '-') !== norm(h.nombre).replace(/ /g, '-')) di(h, b.r1, 'Formato', `${nom}: la labor está escrita "${lab}".`);
      const vac = [['fecha', 'fecha'], ['malla', 'malla'], ['g2', 'guía'], ['m2', 'm³']].filter(([c]) => k[c] && b[c] == null).map(x => x[1]); if (vac.length) faltan.push(`${nom} (${vac.join(', ')})`);
      for (const c of ['ms', 'm2', 'malla']) if (typeof b[c] === 'string' && !na0(b[c])) di(h, b.r1, 'Suma', `${nom}: ${colL(k[c])}${b.r1} dice "${b[c]}" como texto, así que no entra en el total.`);
      for (const c of ['gs', 'g2']) for (const g of String(b[c] ?? '').match(/\d{5,}/g) || []) (guias[g] ||= []).push([h, b.r1, nom, colL(k[c])]);
      if (!T) for (const p of b.P) { const q = num(p.pk); if (q != null && typeof p.pk === 'number' && a != null && z != null && z > a && typeof p.n === 'number' && (q < a || q > z)) di(h, p.r, 'PK', `${nom}: la parada ${p.n} está en ${F(p.pk)}, fuera del tramo ${F(b.pki)} a ${F(b.pkf)}.`); }
      for (const p of b.P) {
        if (typeof p.n === 'number' && pa) { if (p.n !== pa.n + 1) di(h, p.r, 'Parada', `${nom}: viene la parada ${p.n} después de la ${pa.n}.`); }
        if (!T && typeof p.n === 'number' && pa && typeof p.pk === 'number' && num(p.pk) - pa.k !== PASO) di(h, p.r, 'Parada', `${nom}: la parada ${p.n} está a ${fmt(num(p.pk) - pa.k)} m de la anterior.`);
        if (typeof p.n === 'number' && typeof p.pk === 'number') pa = { n: p.n, k: num(p.pk) };
        const b0 = B[0]; if (p.plano && b0.plano && String(p.plano).trim() !== String(b0.plano).trim()) di(h, p.r, 'Plano', `${nom}: el plano dice ${String(p.plano).trim()} y la hoja parte con ${String(b0.plano).trim()}.`);
        if (p.sub && b0.sub && p.sub !== b0.sub) di(h, p.r, 'Plano', `${nom}: el subsistema dice ${p.sub} y la hoja parte con ${b0.sub}.`);
        // contra la tabla de planos
        const S = nSec(b.sec ?? b0.sec), lab2 = norm(h.nombre).replace(/ /g, '-').replace(/-INS-(5\d)/, '-INS-N$1'), fil = tabla.filter(r => calza(r.labor, lab2) && ((r.tipo === 'T') === (T || typeof p.n === 'string') || r.tipo === '*')), nb = Object.keys(p.b).length;
        // versiones del plano que regían ese día. Sin fecha no se sabe cuál regía, así que vale cualquiera
        const de = t => { const x = t.filter(r => nSec(r.sec) === S); return x.length ? x : new Set(t.map(r => nSec(r.sec))).size === 1 ? t : []; }, todas = de(fil), rig = fe && typeof vigentes === 'function' ? de(vigentes(fil, new Date(+fserie(fe).slice(6), fserie(fe).slice(3, 5) - 1, +fserie(fe).slice(0, 2)))) : todas;
        const cN = rig.filter(r => r.n); if (cN.length && nb && !cN.some(r => nb === +r.n)) di(h, p.r, 'Pernos', `${nom}: ${nb} pernos y la sección ${cN[0].sec} pide ${cN[0].n}.`);
        const cl = k.cta.find(q => q.x === Object.values(p.b)[0]); const cL = rig.filter(r => r.l1); if (cL.length && cl && !cl.fib && !cL.some(r => cl.l === mm(r.l1)) && !corto.some(x => x.b === b)) corto.push({ b, nom, l: cl.l, p: mm(cL[0].l1), antes: todas.some(r => r.l1 && mm(r.l1) === cl.l) });
        for (const n in k.per) { const ref = colL(k.per[n]) + p.r, c = h.com[ref]; if (!c) continue; const s = h.c.get(ref)?.getAttribute('s'), d = /(\d{1,2})-(\d{1,2})-(\d{2,4})/.exec(c); 
          if (/tracc|tens/i.test(c)) { if (L.relleno(s) !== az) sinAzul.push(ref); const e = d && fch(`${d[1]}-${d[2]}-${d[3].length < 4 ? 20 + d[3] : d[3]}`); if (e && fe && e < fe) di(h, p.r, 'Ensayo', `${nom}: el ensayo de ${ref} es del ${fserie(e)}, antes de la fecha del protocolo (${fserie(fe)}).`); } }
      }
    });
    if (sinAzul.length) di(h, 0, 'Ensayo', `Tienen comentario de ensayo pero no están en azul, así que no se cuentan: ${sinAzul.join(', ')}.`);
    if (corto.length) di(h, corto[0].b.r1, 'Largo', `${corto.length === B.length ? 'Todos los protocolos' : corto.map(x => x.nom).join(', ')}: perno de ${fmt(corto[0].l, 0)} m; el plano que regía a esa fecha pide ${fmt(corto[0].p, 0)} m.${corto[0].antes ? ' Una versión anterior pedía ese largo: confirma si se ejecutó antes del cambio.' : ''}`);
    if (faltan.length) di(h, 0, 'Falta', `Datos vacíos: ${faltan.join('; ')}.`);
  }
  for (const [n, x] of Object.entries(folios)) if (x.length > 1) x.forEach(([h, r]) => di(h, r, 'Folio', `El PF ${n} está ${x.length} veces: ${x.map(([o, q]) => `${o.nombre} fila ${q}`).join(' y ')}.`));
  for (const [g, x] of Object.entries(guias)) if (new Set(x.map(y => y[0])).size > 1) di(x[0][0], x[0][1], 'Guía', `La guía ${g} está en ${x.map(([o, r, n, c]) => `${o.nombre} ${c}${r} (${n})`).join(' y ')}. Puede ser compartida.`);
  // folio y fecha deben ir en el mismo orden
  const fe = (L.fe || []).sort((a, b) => a.n - b.n); L.fe = null;
  fe.forEach((x, i) => { const v = fe.slice(Math.max(0, i - 4), i), s = fe.slice(i + 1, i + 5); if (v.length > 2 && s.length > 2 && (v.every(y => y.f > x.f + 5) || s.every(y => y.f < x.f - 5))) di(x.h, x.r, 'Fecha', `PF ${x.n}: la fecha ${fserie(x.f)} no calza con los folios vecinos (PF ${v.at(-1).n} del ${fserie(v.at(-1).f)}, PF ${s[0].n} del ${fserie(s[0].f)}).`); });
  return O;
}

// ---------- 5. escritura de una copia ----------
function escribir(h, L, q) {
  const doc = h.doc, el = (t, x) => { const e = doc.createElementNS(NS, t); if (x != null) e.textContent = x; return e; }, ul = h.B.at(-1);
  const fila = r => { let f = h.f.get(r); if (f) return f; f = el('row'); f.setAttribute('r', r); const m = h.f.get(ul?.r2 ?? h.k.r); for (const a of ['ht', 'customHeight']) if (m?.getAttribute(a)) f.setAttribute(a, m.getAttribute(a)); const s = [...h.f.entries()].filter(([n]) => n > r).sort((a, b) => a[0] - b[0])[0]; h.sd.insertBefore(f, s ? s[1] : null); h.f.set(r, f); return f; };
  const celda = (c, r) => { const ref = colL(c) + r; let x = h.c.get(ref); if (x) return x; const f = fila(r); x = el('c'); x.setAttribute('r', ref); f.insertBefore(x, tg(f, 'c').find(y => rc(y.getAttribute('r'))[0] > c) || null); f.removeAttribute('spans'); h.c.set(ref, x); return x; };
  const suelta = x => { const f = tg(x, 'f')[0], si = f?.getAttribute('si'); if (!si || !f.textContent) return; // era la fórmula madre de otras celdas
    for (const [ref, o] of h.c) { const g = tg(o, 'f')[0]; if (g && o !== x && g.getAttribute('si') === si) { const t = h.fx(ref); g.textContent = t; for (const a of ['t', 'si', 'ref']) g.removeAttribute(a); } } };
  const sf = [...h.c.values(), ...L.H.flatMap(o => o.k.fecha ? o.B.map(b => o.c.get(colL(o.k.fecha) + b.r1)).filter(Boolean) : [])].find(c => rc(c.getAttribute('r'))[1] > h.k.r && L.esFecha(c.getAttribute('s')))?.getAttribute('s');
  if (q.tipo === 'nuevo') { const cs = Object.values(h.k).filter(x => typeof x === 'number' && x !== h.k.r).concat(Object.values(h.k.per), h.k.cta.map(x => x.c)), mod = h.B.findLast(b => b.r2 > b.r1) || ul;
    for (let r = q.r1; r <= q.r2; r++) for (const c of cs) { if (h.c.has(colL(c) + r)) continue; const rm = mod ? (r === q.r1 ? mod.r1 : mod.r2) : 0, m = h.c.get(colL(c) + rm), s = m?.getAttribute('s'); if (s && !(c === h.k.folio || Object.values(h.k.per).includes(c)) || s && !L.relleno(s)) celda(c, r).setAttribute('s', s); else { const n = h.c.get(colL(h.k.parada) + rm)?.getAttribute('s'); if (n) celda(c, r).setAttribute('s', n); } } }
  for (const x of q.C) {
    const c = celda(x.c, x.r); suelta(c); c.replaceChildren(); c.removeAttribute('t');
    if (x.f) { c.append(el('f', x.f)); }
    else if (typeof x.v === 'number') c.append(el('v', x.v)); else { c.setAttribute('t', 'inlineStr'); const i = el('is'), t = el('t', x.v); i.append(t); c.append(i); }
    if (x.fecha) sf ? c.setAttribute('s', sf) : (c.replaceChildren(), c.setAttribute('t', 'inlineStr'), (i => { i.append(el('t', fserie(x.v))); c.append(i); })(el('is')));
  }
  if (q.unir?.length) { let mc = tg(doc, 'mergeCells')[0]; if (!mc) { mc = el('mergeCells'); h.sd.after(mc); }
    for (const u of q.unir) { const R = rango(u); if (h.m.some(m => m.c1 <= R.c2 && m.c2 >= R.c1 && m.r1 <= R.r2 && m.r2 >= R.r1)) continue; const e = el('mergeCell'); e.setAttribute('ref', u); mc.append(e); h.m.push(R); } mc.setAttribute('count', tg(mc, 'mergeCell').length); }
  h.tocada = Math.max(h.tocada || 0, q.r2);
}
// valores a la vista (Excel igual recalcula todo al abrir)
function calcula(h, busca) {
  const memo = {}, val = ref => { if (ref in memo) return memo[ref]; memo[ref] = 0; const f = h.fx(ref); let v = f ? ev(f) : h.v(ref); if (v === undefined) v = h.v(ref); return memo[ref] = v; };
  const lista = s => { const { c1, r1, c2, r2 } = rango(s), o = []; for (let r = r1; r <= Math.min(r2, 2500); r++) for (let c = c1; c <= c2; c++) if (h.c.has(colL(c) + r)) o.push(val(colL(c) + r)); return o; };
  const ev = f => { let m; f = f.replace(/\$/g, '');
    if (m = /^SUM\(([A-Z]+\d+:[A-Z]+\d+)\)$/.exec(f)) return lista(m[1]).reduce((s, x) => s + (typeof x === 'number' ? x : 0), 0);
    if (m = /^COUNTA\(([A-Z]+\d+:[A-Z]+\d+)\)$/.exec(f)) return lista(m[1]).filter(x => x != null).length;
    if (m = /^COUNTIF\(([A-Z]+\d+:[A-Z]+\d+),"(\w)"\)$/.exec(f)) return lista(m[1]).filter(x => norm(x) === m[2]).length;
    if (m = /^([A-Z]+\d+)([-+])([A-Z]+\d+|\d+(?:\.\d+)?)$/.exec(f)) { const a = val(m[1]), b = /^\d/.test(m[3]) ? +m[3] : val(m[3]); if (typeof (a ?? 0) !== 'number' || typeof (b ?? 0) !== 'number') return undefined; return +((a || 0) + (m[2] === '-' ? -1 : 1) * (b || 0)).toFixed(10); }
    if (m = /^([A-Z]+\d+)$/.exec(f)) return val(m[1]); if (m = /^'(.+)'!([A-Z]+\d+)$/.exec(f)) { const v = busca?.(m[1], m[2]); return v === undefined ? undefined : v ?? 0; } };
  for (const [ref, c] of h.c) { if (!tg(c, 'f')[0]) continue; const v = val(ref); let e = tg(c, 'v')[0]; if (typeof v !== 'number') { continue; } if (!e) { e = h.doc.createElementNS(NS, 'v'); c.append(e); } e.textContent = v; c.removeAttribute('t'); }
}
async function llenar(L, Q) { // L debe venir recién abierto: aquí se modifica
  const D = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n', ser = d => D + new XMLSerializer().serializeToString(d.documentElement), z = L.z, T = new Set();
  for (const q of Q) if (q.C.length) { const h = L.H.find(h => h.nombre === q.h.nombre); escribir(h, L, q); T.add(h); }
  for (const h of T) { calcula(h); const d = tg(h.doc, 'dimension')[0]; if (d) { const R = rango(d.getAttribute('ref')); if (h.tocada > R.r2) d.setAttribute('ref', `${colL(R.c1)}${R.r1}:${colL(R.c2)}${h.tocada}`); } z.cambio.set(h.ruta, ser(h.doc)); }
  for (const h of L.otras) if (!h.k) { calcula(h, (n, ref) => { const o = L.H.find(x => x.nombre === n.replace(/''/g, "'")); return o ? o.v(ref) : undefined; }); z.cambio.set(h.ruta, ser(h.doc)); }
  const hojas = tg(L.wb, 'sheet').map(s => s.getAttribute('name'));
  for (const d of tg(L.wb, 'definedName')) if (d.getAttribute('name') === '_xlnm.Print_Area') { const h = [...T].find(h => h.nombre === hojas[+d.getAttribute('localSheetId')]); if (h) d.textContent = d.textContent.replace(/\$(\d+)$/, (t, n) => '$' + Math.max(+n, h.tocada)); }
  let cp = tg(L.wb, 'calcPr')[0]; if (cp) cp.setAttribute('fullCalcOnLoad', '1'); z.cambio.set('xl/workbook.xml', ser(L.wb));
  if (z.tiene('xl/calcChain.xml')) { // índice interno de fórmulas: Excel lo rehace solo
    z.cambio.set('xl/calcChain.xml', null); for (const [p, t, a] of [['[Content_Types].xml', 'Override', 'PartName'], ['xl/_rels/workbook.xml.rels', 'Relationship', 'Target']]) { const d = xml(await z.lee(p)); tg(d, t).filter(e => /calcChain\.xml$/.test(e.getAttribute(a))).forEach(e => e.remove()); z.cambio.set(p, ser(d)); } }
  return z.arma();
}

// ---------- 6. pantalla ----------
{
const $ = id => document.getElementById(id), esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';'), pl = (n, u, v) => `${n} ${n === 1 ? u : v}`;
let buf = null, nomArch = '', L = null, Q = [], H = [], TT = [];
const faltaB = b => esPF(b.fol) && b.n && ['pki', 'pkf', 'fecha', 'malla', 'g2', 'm2'].some(c => b[c] == null);
async function carga(f) {
  const est = m => $('plaE').textContent = m; est('Leyendo la planilla…');
  try { buf = await f.arrayBuffer(); nomArch = f.name; L = await abrir(buf, f.name); }
  catch (e) { L = null; pinta(); return est('No se pudo leer. Debe ser un .xlsx o .xlsm con una hoja por labor, y las columnas FOLIO, PARADA y PK en el encabezado.'); }
  est(`${nomArch}: ${pl(L.H.length, 'labor', 'labores')} y ${L.H.reduce((s, h) => s + h.B.length, 0)} protocolos. El archivo no sale de tu computador.`);
  $('plaH').innerHTML = L.H.map((h, i) => { const n = h.B.filter(faltaB).length; return `<option value="${i}">${esc(h.nombre)}${n ? ` (${n} con datos vacíos)` : ''}</option>`; }).join('');
  H = auditar(L, PF.tabla()); pinta();
}
const cambios = q => { // muestra agrupada, sin las fórmulas de conteo
  const g = new Map(); for (const x of q.C) { if (['Conteo', 'Avance', 'Pernos'].includes(x.q)) continue; const v = x.fecha ? fserie(x.v) : typeof x.v === 'number' ? fmt(Math.round(x.v * 1000), 0) : x.v; const a = g.get(x.q) || []; if (!a.includes(v)) a.push(v); g.set(x.q, a); }
  const np = q.C.filter(x => x.q === 'Pernos'); if (np.length) { const r = {}; for (const x of np) r[x.v] = (r[x.v] || 0) + 1; g.set('Pernos', Object.entries(r).map(([l, n]) => `${n} ${l}`)); }
  return [...g].map(([k, v]) => `<tr><td data-l="Dato">${k}</td><td data-l="Valor"><b>${esc(v.join('; '))}</b></td></tr>`).join(''); };
function pinta() {
  $('plaD').hidden = !L; if (!L) return;
  const pfs = PF.lista(); Q = planes(L, pfs); const otras = Q.filter(q => !q.h), mias = Q.filter(q => q.h).sort((a, b) => !a.C.length - !b.C.length || +a.n - +b.n);
  const T = { nuevo: ['Para agregar', 'v'], completa: ['Completa datos vacíos', 'v'], igual: ['Ya está', 'k'], no: ['No se puede llenar', 'o'] }; TT = [];
  $('plaL').innerHTML = mias.length ? mias.map(q => {
    const [t, c] = q.choques.length ? ['No coincide', 'o'] : T[q.tipo], r = q.tipo === 'nuevo' ? revisar(q.pf, buscarPrev(q.pf, pfs), null, PF.tabla()) : null, av = [...q.avisos]; if (r?.obs) av.unshift(`La revisión de esta página encuentra ${r.obs} por corregir en este PF. Míralo antes de pasarlo a la planilla.`);
    const G = q.C.length ? pegado(q) : [];
    return `<article class="g"><div class="fila"><h3>PF ${esc(q.n)}, hoja ${esc(q.h.nombre)}</h3><span class="tag ${c}">${t}</span></div>${q.m ? `<p>${esc(q.m)}</p>` : ''}${q.choques.map(x => `<div class="it obs">${esc(x)}</div>`).join('')}${av.map(x => `<div class="it ver">${esc(x)}</div>`).join('')}${q.tipo === 'nuevo' ? `<p style="margin-top:10px">Va en ${q.r1 === q.r2 ? `la fila ${q.r1}` : `las filas ${q.r1} a ${q.r2}`}.</p>` : ''}${q.C.length ? `<table>${cambios(q)}</table>` : ''}${G.length ? `<div class="fila" style="margin-top:10px">${G.map(g => { TT.push([g.t, q.h.nombre, g.desde]); return `<button${q.tipo === 'nuevo' ? ' class="p"' : ''} data-cp="${TT.length - 1}">${q.tipo === 'nuevo' ? 'Copiar filas' : 'Copiar ' + esc([...new Set(g.C.map(x => x.q))].join(', '))} para pegar en ${g.desde}</button>`; }).join('')}</div>` : ''}</article>`;
  }).join('') : '<p>Ningún PF guardado en esta página es de las labores de esta planilla. Tráelos desde Dalux con el paso 2.</p>';
  $('plaO').textContent = otras.length ? `${pl(otras.length, 'PF guardado es', 'PF guardados son')} de labores que no están en esta planilla: ${otras.map(q => `PF ${q.n} (${q.pf.labor})`).join(', ')}.` : '';
  $('plaB').disabled = !Q.some(q => q.C.length);
  const g = {}; for (const x of H) (g[x.h] ||= []).push(x);
  $('plaR').innerHTML = H.length ? Object.entries(g).map(([h, X]) => `<details><summary>${esc(h)}: ${pl(X.length, 'punto', 'puntos')}</summary><ul class="okl">${X.map(x => `<li><b>${x.r ? 'Fila ' + x.r : x.g}</b> ${esc(x.t)}</li>`).join('')}</ul></details>`).join('') : '<p>No encontré inconsistencias.</p>';
  $('plaN').textContent = `${pl(H.length, 'punto', 'puntos')} por mirar en la planilla`;
}
const pedido = h => { const F = h.B.filter(faltaB), u = h.B.filter(b => esPF(b.fol) && b.n).map(b => +b.n), m = u.length ? Math.max(...u) : 0;
  return `En Dalux, lee estos protocolos de fortificación de la labor ${h.nombre}:
${F.length ? `- Los PF ${F.map(b => b.n).join(', ')}.\n` : ''}- Todos los PF de esa labor posteriores al PF ${m || '(ninguno)'}, si existen.
No edites, guardes, reenvíes ni devuelvas nada, y no recargues la página porque se cierra la sesión.
Copia cada dato exactamente como aparece, con su coma y sus decimales. No calcules ni corrijas. Si un dato no se ve, deja vacío lo que va después de los dos puntos. Si un PF no es de esa labor, no lo incluyas y avísame al final.
En las líneas "(mensura)" anota el PK de las etiquetas TRONADURA / LEVANTAMIENTO, nunca un PK proyectado. En las líneas "(guía)" anota lo que dice la guía adjunta.
Responde solo con este formato, una línea por dato y una línea "Parada" por cada parada. Repite el bloque completo por cada PF, empezando con su línea "PF:".

${PF.formato()}`; };
$('plaF').onchange = e => e.target.files[0] && carga(e.target.files[0]);
$('plaP').onclick = () => { const h = L.H[$('plaH').value]; PF.copia(pedido(h), `Pedido de ${h.nombre} copiado. Pégalo en Claude en Chrome, con Dalux abierto.`); };
$('plaC').onclick = async () => {
  const est = m => $('plaT').textContent = m, r = leer($('plaX').value), ok = r.pfs.filter(p => /^\d+$/.test(nPF(p.pf)) && !vacio(p.labor)); if (!ok.length) return est('No encontré PF en el texto. Pega la respuesta completa, con las líneas "PF:" y "Labor".');
  if (!PF.listo()) return est('Todavía se están cargando los guardados. Intenta en unos segundos.');
  $('plaC').disabled = true; try { for (const p of ok) { const a = PF.lista().find(x => nPF(x.pf) === nPF(p.pf)), n = { ...a }; for (const k in p) if (Array.isArray(p[k]) ? p[k].length : k !== 'ok' && !vacio(p[k])) n[k] = p[k]; if (vacio(n.tipo) || (p.paradas.length === 1 && !vacio(p.pkIni) && mm(p.pkIni) === mm(p.pkFin))) n.tipo = p.paradas.length === 1 ? 'Término de labor' : 'Avance'; delete n.parcial; n.ok ||= {}; await PF.guarda(n); }
    $('plaX').value = ''; est(`${pl(ok.length, 'PF guardado', 'PF guardados')}: ${ok.map(p => nPF(p.pf)).join(', ')}.${r.pfs.length > ok.length ? ` ${r.pfs.length - ok.length} sin número o labor no se guardaron.` : ''}${r.raras.length ? ' No reconocí: ' + r.raras.join('; ') + '.' : ''} Compara los números con Dalux antes de pegarlos.`); pinta(); }
  catch { est('No se pudieron guardar. El texto sigue aquí; intenta otra vez.'); } finally { $('plaC').disabled = false; }
};
$('plaL').addEventListener('click', e => { const i = e.target.dataset?.cp; if (i == null) return; const [t, h, d] = TT[i]; PF.copia(t, `Copiado. En la hoja ${h}, confirma que la celda ${d} siga vacía, párate en ella y pega con Ctrl+V.`); });
$('plaRC').onclick = () => PF.copia(H.map(x => [x.h, x.r || '', x.g, x.t].join('\t')).join('\n'), 'Lista copiada. Pégala en Excel.');
$('plaB').onclick = async () => {
  const est = m => $('plaBE').textContent = m; $('plaB').disabled = true;
  try { const d = await window.claude?.use?.('downloads'); if (!d) return est('Aquí no se puede descargar. Usa los botones de copiar.');
    const M = await abrir(buf, nomArch), x = await llenar(M, planes(M, PF.lista())), n = 'COPIA LLENADA ' + nomArch, zip = false, filename = zip ? n.replace(/\.\w+$/, '') + '.zip' : n; await d.save({ filename, data: zip ? await empaca(n, x) : x }); est(`Copia entregada${zip ? ' dentro de un .zip: ábrelo y saca el Excel' : ''}. Tu planilla original no cambió.`); }
  catch (e) { est(e?.code === 'declined' ? 'No se descargó.' : 'No se pudo entregar la copia. Usa los botones de copiar.'); } finally { $('plaB').disabled = false; }
};
window.pintaPlanilla = pinta;
}
