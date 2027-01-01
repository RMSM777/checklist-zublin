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
  const k = h.k, ref = (c, r) => c ? colL(c) + r : 'A0', val = (c, r) => h.v(ref(c, r)), R = [...h.f.keys()].filter(r => r > k.r).sort((a, b) => a - b), B = [], UNA = ['pki', 'pkf', 'fecha', 'malla', 'gs', 'g2', 'm2'].map(c => k[c]).filter(Boolean); h.L = [];
  for (const r of R) {
    const b = {}; for (const n in k.per) { const x = val(k.per[n], r); if (x != null) b[n] = norm(x); }
    const fol = val(k.folio, r), lab = val(k.labor, r), pern = Object.keys(b).length;
    const solo = fol == null && UNA.every(c => val(c, r) == null); // sin folio ni datos propios
    if (!pern && solo) { if (typeof val(k.parada, r) === 'number' && typeof val(k.pk, r) === 'number') h.L.push({ r, n: val(k.parada, r), pk: val(k.pk, r) }); if (!B.length || !(B.at(-1).r2 === r - 1 && lab == null && val(k.parada, r) != null && B.at(-1).n === '')) continue; }
    if (fol != null || (lab != null && !(solo && B.length && B.at(-1).r2 === r - 1)) || !B.length || B.at(-1).r2 < r - 1 && solo && lab != null) B.push({ r1: r, fol, n: nFol(fol), ns: (String(fol ?? '').match(/\d+/g) || []).map(x => String(+x)), lab, sec: val(k.sec, r), plano: val(k.plano, r), sub: val(k.sub, r), pki: val(k.pki, r), pkf: val(k.pkf, r), fecha: val(k.fecha, r), malla: val(k.malla, r), gs: val(k.gs, r), ms: val(k.ms, r), es: val(k.es, r), g2: val(k.g2, r), m2: val(k.m2, r), e2: val(k.e2, r), P: [] });
    const B0 = B.at(-1); B0.r2 = r; B0.P.push({ r, n: val(k.parada, r), pk: val(k.pk, r), b, plano: val(k.plano, r), sub: val(k.sub, r) });
  }
  // el folio quedó anotado una fila más abajo
  while (B.length > 1 && B[0].fol == null && B[0].pki == null && B[0].fecha == null && B[0].r2 === B[1].r1 - 1 && Math.abs(B[0].P.at(-1).n - B[1].P[0].n) === 1) { B[1].P.unshift(...B[0].P.filter(p => Object.keys(p.b).length)); B[1].r0 = B[1].P[0].r; B.shift(); }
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
const hojaDe = (L, labor) => vacio(labor) ? null : L.H.find(h => clave(h.nombre) === clave(labor)) || L.H.find(h => h.B.some(b => b.lab && clave(b.lab) === clave(labor))) || (H => H.length === 1 ? H[0] : undefined)(L.H.filter(h => /5[12]$/.test(clave(labor)) && clave(h.nombre) === clave(labor).slice(0, -2)));

const dirDe = h => { let s = 0; const N = h.B.flatMap(b => b.P).filter(p => typeof p.pk === 'number'); N.forEach((p, i) => i && (s += Math.sign(p.pk - N[i - 1].pk))); return s < 0 ? -1 : 1; }; // hacia dónde va el PK al bajar por la hoja
function hojasDe(L, pfs) { // labor de Dalux -> hojas que ya tienen PF de esa labor
  const lab = {}, D = new Map(pfs.map(p => [nPF(p.pf), p])), tot = {}; L.folio = {}; for (const p of pfs) if (!vacio(p.labor)) tot[clave(p.labor)] = (tot[clave(p.labor)] || 0) + 1;
  // folio sin "PF" que igual es de Dalux: los de papel son números bajos, y si es bajo tiene que calzar el PK
  const es = (b, d) => esPF(b.fol) || d && (+nPF(d.pf) > 400 || [b.pki, b.pkf].some(x => num(x) != null && [d.pkIni, d.pkFin].some(y => mm(y) === num(x))) && b.ns.length === 1);
  for (const h of L.H) for (const b of h.B) for (const n of b.ns) { const d = D.get(n); if (!es(b, d)) continue; (L.folio[n] ||= []).push([h, b]); if (d && esPF(b.fol) && !vacio(d.labor)) { const m = lab[clave(d.labor)] ||= new Map(); m.set(h, (m.get(h) || 0) + 1); } }
  // la misma labor existe en otro nivel y otra planilla: un folio suelto o un nombre parecido no la hace de esta
  for (const c in lab) if ([...lab[c].values()].reduce((a, b) => a + b, 0) < tot[c] / 4) delete lab[c];
  L.labores = lab; L.tot = tot;
}
// en qué hoja está o debería ir el PF. Una labor puede tener una hoja por frente: manda la que termina donde el PF empieza
function plazaDe(L, pf) {
  const n = nPF(pf.pf), m = L.labores?.[clave(pf.labor)], Y = L.folio?.[n], nom = hojaDe(L, pf.labor);
  if (Y?.length) { const y = Y.length > 1 ? [...Y].sort((a, b) => (m?.get(b[0]) || 0) - (m?.get(a[0]) || 0))[0] : Y[0]; return { h: y[0], b: y[1] }; }
  const ajena = nom && !m && L.tot?.[clave(pf.labor)] > 3 && nom.B.length; // la hoja se parece, pero ya es de otra labor de Dalux
  const C = [...new Set([...(m ? m.keys() : []), ...(nom && !ajena ? [nom] : [])])]; if (!C.length) return {};
  const a = mm(pf.pkIni), z = mm(pf.pkFin), lo = Math.min(a ?? z, z ?? a), hi = Math.max(a ?? z, z ?? a);
  for (const h of C) { const b = h.B.find(b => b.ns.includes(n) && (h === nom || [b.pki, b.pkf].some(x => num(x) != null && Math.abs(num(x) - lo) < 1000))); if (b) return { h, b }; }
  // el tramo ya está en la hoja con otro folio, o sin folio
  if (a != null && z != null && hi > lo) for (const h of C) for (const b of h.B) { const p = num(b.pki), q = num(b.pkf); if (p == null || q == null) continue; const c = Math.min(hi, Math.max(p, q)) - Math.max(lo, Math.min(p, q)); if (c > (hi - lo) / 2 && c > Math.abs(p - q) / 2) return { h, ya: b }; }
  let mej = null; for (const h of C) { const d = dirDe(h), P0 = h.B[0], Pz = h.B.at(-1), e0 = P0 && num(P0.pki ?? P0.P[0].pk), ez = Pz && num(Pz.pkf ?? Pz.P.at(-1).pk), num_ = x => typeof x === 'number' && !Number.isNaN(x);
    for (const [arriba, e, x] of [[0, ez, d > 0 ? lo : hi], [1, e0, d > 0 ? hi : lo]]) if (num_(e) && num_(x) && (!mej || Math.abs(e - x) < mej.dif)) mej = { h, arriba, dif: Math.abs(e - x), d }; }
  return mej ? (mej.dif > 15000 && C.length > 1 ? { lejos: C } : mej) : { h: C[0], arriba: 0, d: 1 };
}
const ARRIBA = false; // filas nuevas sobre la primera: pendiente de aprobar cómo se muestra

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
// El Excel de Dalux no trae paradas: siguen a la última de la hoja, cada 1,2 m, si todo lo demás calza
function deduce(pf, v, z) {
  const a = mm(pf.pkIni), f = mm(pf.pkFin), tot = mm(pf.p_t1), np = v && Object.keys(v.b || {}).length;
  if (a == null || f == null) return { mal: 'falta el PK inicial o el final' }; if (a === f) return { mal: 'es un término de labor' };
  if (!v || typeof v.n !== 'number' || num(v.pk) == null || typeof v.pk !== 'number' || !np) return { mal: 'la última fila de la hoja no tiene parada, PK y pernos' };
  if (z == null || num(z) !== a) return { mal: `parte en ${fmt(a)} y la hoja termina en ${z == null ? 'un PK vacío' : fmt(num(z))}` };
  const P = []; for (let k = k1(num(v.pk)) + PASO, n = v.n + 1; k < f; k += PASO) P.push({ n: String(n++), pk: fmt(k, 1), o: '' });
  if (!P.length || num(v.pk) + PASO < a) return { mal: 'las paradas no caen dentro del tramo' };
  if (tot !== P.length * np * 1000) return { mal: `en ese tramo caben ${P.length} paradas de ${np} pernos y Dalux dice ${pf.p_t1 || 'un total vacío'}` };
  return { P, b: v.b };
}
// Devuelve { tipo: nuevo|completa|igual|no, C: cambios, avisos, choques }. Nunca pisa un dato ya escrito.
const mismoPK = (a, b) => a === b || (a != null && b != null && Math.abs(a - b) < 100), un = x => fmt(Math.round(x / 100) * 100, 1); // un(): PK de parada, siempre con un decimal
function planear(L, pf, ocupadas = {}) {
  const n = nPF(pf.pf), pz = plazaDe(L, pf), h = pz.h, A = [], X = [], C = [], no = m => ({ tipo: 'no', m, C: [], avisos: A, choques: X, h });
  if (!/^\d+$/.test(n)) return no('Falta el número de PF.');
  if (pz.ya) return no(`${pz.ya.fol == null ? `La fila ${pz.ya.r1} no tiene folio y su tramo` : `No está anotado, pero su tramo ya está en la fila ${pz.ya.r1} con el folio ${String(pz.ya.fol).trim()}, que`} va de ${fmt(num(pz.ya.pki))} a ${fmt(num(pz.ya.pkf))}. En Dalux el PF ${n} va de ${pf.pkIni} a ${pf.pkFin}. ${pz.ya.fol == null ? 'Parece ser este PF: anota el folio.' : 'Revisa cuál corresponde.'}`);
  if (pz.lejos) return { ...no(''), h: undefined };
  if (!h) return no(`La planilla no tiene una hoja para ${pf.labor || 'esta labor'}. Si la labor es nueva, duplica la hoja PLANTILLA en Excel, ponle el nombre de la labor y vuelve a cargar el archivo.`);
  if (pf.parcial) return no('Es una referencia incompleta, no un PF leído de Dalux.');
  const k = h.k, T = pf.tipo === 'Término de labor'; let ul = pz.arriba ? h.B[0] : h.B.at(-1), P = numeros(pf).map(z => ({ ...pf.paradas[z.i], pk: z.pk })), sinB = P.length > 0 && P.every(p => vacio(p.b)), LT = P.map(p => sinB ? { b: {} } : letras(pf, p, k)), ded = null; const m = LT.find(x => x.mal); if (m) return no(`No se puede llenar: ${m.mal}.`);
  for (const [c, l] of [['pkIni', 'PK inicial'], ['pkFin', 'PK final'], ['m_m2', 'm² de malla'], ['r_rec', 'm³'], ['s_rec', 'm³'], ['r_proy', 'm³ proyectados'], ['s_proy', 'm³ proyectados']]) if (Number.isNaN(mm(pf[c]))) return no(`${l} está mal escrito: "${pf[c]}".`);
  if (P.some(p => !(mm(p.pk) >= 0) || mm(p.pk) == null)) return no('Hay una parada sin PK o con el PK mal escrito.');
  const f = vacio(pf.fecha) ? null : fecha(pf.fecha); if (!vacio(pf.fecha) && !f) return no(`La fecha está mal escrita: "${pf.fecha}".`);
  const N = v => { const x = mm(v); return x == null ? null : x / 1000; }, guia = v => vacio(v) ? null : /^\d+$/.test(String(v).trim()) ? +v : String(v).trim();
  // m³: manda lo proyectado (lo que se usó en la labor); lo recepcionado es el total de la guía, que puede repartirse entre labores
  const soloRec = p => pf[p + '_ap'] === 'SI' && N(pf[p + '_proy']) == null && N(pf[p + '_rec']) != null;
  const shot = (p, na) => pf[p + '_ap'] === 'SI' ? [guia(pf[p + '_guia']), N(pf[p + '_proy']) ?? N(pf[p + '_rec']), N(pf[p + '_esp'])] : pf[p + '_ap'] === 'NO' && na ? ['N/A', 'N/A', 'N/A'] : [null, null, null];
  const [gs, ms, es] = shot('r', true), [g2, m2, e2] = shot('s', false), malla = pf.m_ap === 'NO' ? 'N/A' : N(pf.m_m2);
  const b = pz.b, dH = pz.d || dirDe(h), dB = b && num(b.pki) != null && num(b.pkf) != null && num(b.pki) !== num(b.pkf) ? Math.sign(num(b.pkf) - num(b.pki)) : dH;
  const dP = mm(pf.pkIni) != null && mm(pf.pkFin) != null ? Math.sign(mm(pf.pkFin) - mm(pf.pkIni)) : P.length > 1 ? Math.sign(mm(P.at(-1).pk) - mm(P[0].pk)) : 0, va = (x, y) => num(x) != null && num(x) === mm(y), vuelta = b && (va(b.pki, pf.pkIni) || va(b.pkf, pf.pkFin)) ? false : b && (va(b.pki, pf.pkFin) || va(b.pkf, pf.pkIni)) ? true : dP && dP !== dB; // la hoja lo anota en el otro sentido
  const uno_ = (P.length > 1 ? Math.sign(mm(P.at(-1).pk) - mm(P[0].pk)) : 0), filas = b && b.P.length > 1 ? Math.sign(num(b.P.at(-1).pk) - num(b.P[0].pk)) : dH; if (uno_ && filas && uno_ !== filas) { P = [...P].reverse(); LT = [...LT].reverse(); }
  const una = [['pki', 'PKi', N(vuelta ? pf.pkFin : pf.pkIni)], ['pkf', 'PKf', N(vuelta ? pf.pkIni : pf.pkFin)], ['fecha', 'Fecha', f && serie(f)], ['malla', 'm² malla', malla], ['gs', 'Guía sello', gs], ['ms', 'm³ sello', ms], ['es', 'Espesor sello', es], ['g2', 'Guía 2da capa', g2], ['m2', 'm³ 2da capa', m2], ['e2', 'Espesor 2da capa', e2]].filter(x => k[x[0]]);
  const pon = (c, r, v, q, x = {}) => { if (c && (v != null || x.f)) C.push({ ref: colL(c) + r, c, r, v, q, ...x }); };
  const nPar = p => /^\d+$/.test(String(p.n ?? '').trim()) ? +p.n : norm(p.n) || (T ? 'FRENTE' : null);
  for (const o of L.H) for (const b of o.B) if (b.ns.includes(n) && esPF(b.fol) && o !== h) A.push(`El PF ${n} ya aparece en la hoja ${o.nombre}, fila ${b.r1}.`);
  if (b) { // ya está: solo completa lo vacío
    const cmp = (q, a, y, ref) => { if (y == null) return; const rec = q === 'm³ sello' ? soloRec('r') : q === 'm³ 2da capa' && soloRec('s'); if (a == null) { if (rec) A.push(`${q}: Dalux no trae los m³ proyectados. Se anotan los ${fmt(num(y), 0)} recepcionados; confirma cuántos se usaron.`); return 1; } if (rec && typeof a === 'number' && num(a) <= num(y)) return; const ig = /Guía/.test(q) ? na0(a) === na0(y) && mismaGuia(a, y) : q === 'Fecha' ? fch(a) === y : na0(a) || na0(y) ? na0(a) && na0(y) : num(a) === num(y); if (!ig) X.push(`${q} (${ref}): la planilla dice ${q === 'Fecha' && typeof a === 'number' ? fserie(a) : typeof a === 'number' ? fmt(num(a), 0) : a} y el PF dice ${q === 'Fecha' ? fserie(y) : typeof y === 'number' ? fmt(num(y), 0) : y}${rec ? ' recepcionados' : ''}.`); };
    for (const [c, q, v] of una) if (cmp(q, b[c], v, colL(k[c]) + b.r1)) pon(k[c], b.r1, v, q, c === 'fecha' ? { fecha: 1 } : {});
    if (k.av && !h.fx(colL(k.av) + b.r1) && (b.pki ?? una[0]?.[2]) != null && (b.pkf ?? una[1]?.[2]) != null) pon(k.av, b.r1, null, 'Avance', { f: `${colL(k.pkf)}${b.r1}-${colL(k.pki)}${b.r1}` });
    if (!vacio(pf.sec) && b.sec != null && nSec(b.sec) !== nSec(pf.sec)) X.push(`Sección (${colL(k.sec)}${b.r1}): la planilla dice ${b.sec} y el PF dice ${pf.sec}.`); else if (b.sec == null && !vacio(pf.sec)) pon(k.sec, b.r1, pf.sec, 'Sección');
    if (!P.length); else if (b.P.length !== P.length) X.push(`La planilla tiene ${b.P.length} filas y el PF tiene ${P.length} paradas.`);
    else { // todo el PF corrido en lo mismo se dice una sola vez
      const fijo = D => D.length > 1 && D.every(x => typeof x === 'number' && x && Math.abs(x - D[0]) < 100) && D[0], uz = f => `${f(0)} a ${f(P.length - 1)}`, qn = b.P.map(q => q.n), qk = b.P.map(q => typeof q.pk === 'number' ? num(q.pk) : null);
      const dn = fijo(P.map((p, i) => typeof nPar(p) === 'number' && typeof qn[i] === 'number' ? Math.round((nPar(p) - qn[i]) * 1000) : null)), dk = fijo(P.map((p, i) => qk[i] != null && !mismoPK(qk[i], mm(p.pk)) ? mm(p.pk) - qk[i] : null));
      if (dn) X.push(`Las paradas son ${uz(i => qn[i])} en la planilla y ${uz(i => nPar(P[i]))} en el PF.`); if (dk) X.push(`Los PK de las paradas van de ${uz(i => fmt(qk[i], 1))} en la planilla y de ${uz(i => P[i].pk)} en el PF.`);
      P.forEach((p, i) => { const q = b.P[i], w = nPar(p), t = 'Parada ' + (p.n || i + 1);
      if (dn); else if (typeof w === 'number' ? num(q.n) !== w * 1000 : q.n != null && typeof q.n === 'number') X.push(`${t}: en la planilla es la ${q.n ?? '(vacía)'} (fila ${q.r}).`);
      if (!dk && !mismoPK(num(q.pk), mm(p.pk))) X.push(`${t}: PK ${typeof q.pk === 'number' ? fmt(num(q.pk), 1) : q.pk ?? 'vacío'} en la planilla y ${p.pk} en el PF (fila ${q.r}).`);
      const s = JSON.stringify; if (!Object.keys(q.b).length) for (const j in LT[i].b) pon(k.per[j], q.r, LT[i].b[j], 'Pernos'); else if (!sinB && s(q.b) !== s(LT[i].b)) X.push(`${t}: los pernos no son iguales. Planilla ${resumen(q.b)}; PF ${resumen(LT[i].b)} (fila ${q.r}).`); }); }
    if (!esPF(b.fol)) A.push(`En la planilla el folio está escrito "${b.fol}". Confirma que sea el PF ${n} y no la numeración antigua en papel.`);
    return { tipo: C.length ? 'completa' : 'igual', C, avisos: A, choques: X, h, r1: b.r1, r2: b.r2, n, pf };
  }
  // nuevo: va debajo de la última fila usada
  const lib = P.length && P.map(p => h.L.find(x => x.n === nPar(p) && Math.abs(num(x.pk) - mm(p.pk)) < 100)), justo = (ocupadas[h.nombre]?.r2 ?? h.B.at(-1)?.r2 ?? k.r) + 1, listas = lib && lib.every(Boolean) && (lib[0].r !== justo || pz.arriba) && lib.every((x, i) => !i || x.r === lib[i - 1].r + 1); // la hoja ya tiene preparadas esas paradas
  if (pz.arriba && !listas && !ARRIBA) return no(`Es nuevo y va sobre la fila ${h.k.r + 1}, porque en esta hoja lo más nuevo queda arriba. Esa forma todavía no la llena la página.`);
  if (listas) ul = [...h.B].sort((x, y) => Math.min(Math.abs(x.r1 - lib[0].r), Math.abs(x.r2 - lib[0].r)) - Math.min(Math.abs(y.r1 - lib[0].r), Math.abs(y.r2 - lib[0].r)))[0];
  const sube_ = pz.arriba || listas && ul && ul.r1 > lib[0].r; // el vecino ya escrito queda debajo
  if (pz.arriba && !listas && ocupadas['^' + h.nombre]) return no(`Va sobre el PF ${ocupadas['^' + h.nombre]}. Agrega primero ese y vuelve a elegir la planilla.`);
  const antes = listas || sube_ ? null : ocupadas[h.nombre], r1 = listas ? lib[0].r : pz.arriba ? k.r + 1 : antes ? antes.r2 + 1 : ul ? ul.r2 + 1 : k.r + 1, prevP = antes ? antes.ult : sube_ ? ul?.P[0] : ul?.P.at(-1), prevF = antes ? antes.pkf : sube_ ? ul?.pki : ul?.pkf;
  if (!P.length) { ded = deduce(pf, prevP, prevF); if (ded.mal) return { ...no(`Es nuevo en la planilla, pero el Excel de Dalux no trae sus paradas y no se pueden calcular: ${ded.mal}.`), faltaP: 1 }; P = ded.P; LT = P.map(() => ({ b: ded.b })); }
  else if (sinB) { const np = Object.keys(prevP?.b || {}).length, tt = mm(pf.p_t1), otr = (mm(pf.p_t2) || 0) + (mm(pf.p_ft) || 0); // el Excel trae número y PK de cada fila, pero no qué pernos lleva
    if (T || !np || otr || tt !== np * P.length * 1000) return { ...no(`Es nuevo en la planilla, pero el Excel de Dalux no dice qué pernos lleva cada fila${T ? ' y es un término de labor' : np ? ` y no calza con las filas anteriores: ${P.length} filas de ${np} pernos y Dalux dice ${pf.p_t1 || 'un total vacío'}` : ''}.`), faltaP: 1 };
    ded = { b: prevP.b, real: 1 }; LT = P.map(() => ({ b: prevP.b })); }
  const fin = r1 + P.length - 1, est = ul?.P.at(-1), sube = (c, r) => { for (; r > k.r; r--) { const v = c && h.v(colL(c) + r); if (v != null) return v; } return null; }, uR = (sube_ ? ul?.r1 : ul?.r2) ?? k.r;
  const dup = ul && h.B.findLast(b => b.r2 > b.r1), comb = new Set(dup ? h.m.filter(m => m.r1 === dup.r1 && m.r2 === dup.r2 && m.c1 === m.c2).map(m => m.c1) : [k.labor, k.pki, k.pkf, k.av, k.fecha, k.folio, k.malla, k.gs, k.ms, k.es, k.g2, k.m2, k.e2]);
  const pb = vacio(pf.plano) ? null : planoBase(pf.plano), pa = est?.plano; let pkA = sube_ || listas ? null : prevP && num(prevP.pk);
  P.forEach((p, i) => {
    const r = r1 + i, pk = mm(p.pk), uno = !i;
    for (const [c, q] of [[k.sis, 'Sistema'], [k.sub, 'Subsistema']]) ul && pon(c, r, c && h.v(colL(c) + uR), q);
    pon(k.plano, r, pb ? (pa && planoBase(pa) === pb ? String(pa).trim() : pb) : ded && pa ? String(pa).trim() : null, 'Plano');
    if (uno) { pon(k.labor, r, sube(k.labor, uR) || h.nombre, 'Labor'); pon(k.folio, r, 'PF ' + n, 'Folio'); for (const [c, q, v] of una) pon(k[c], r, v, q, c === 'fecha' ? { fecha: 1 } : {}); if (k.av && !vacio(pf.pkIni) && !vacio(pf.pkFin)) pon(k.av, r, null, 'Avance', { f: `${colL(k.pkf)}${r}-${colL(k.pki)}${r}` }); }
    if (uno || !comb.has(k.sec)) pon(k.sec, r, vacio(pf.sec) ? (ded ? sube(k.sec, uR) : null) : pf.sec, 'Sección');
    pon(k.parada, r, nPar(p), 'Parada'); pon(k.pk, r, pk / 1000, 'PK', !T && pkA != null && pk - pkA === PASO && r > k.r + 1 ? { f: `${colL(k.pk)}${r - 1}+1.2` } : {}); pkA = pk;
    for (const j in LT[i].b) pon(k.per[j], r, LT[i].b[j], 'Pernos');
    const per = Object.values(k.per).sort((a, b) => a - b), g = `${colL(per[0])}${r}:${colL(per.at(-1))}${r}`;
    if (k.tot) pon(k.tot, r, null, 'Conteo', { f: `COUNTA(${g})` }); for (const q of k.cta) if (q.x) pon(q.c, r, null, 'Conteo', { f: `COUNTIF(${g},"${q.x}")` });
  });
  const unir = P.length > 1 ? [...comb].filter(Boolean).map(c => `${colL(c)}${r1}:${colL(c)}${fin}`) : [];
  // avisos al agregar
  if (ded?.real) A.push(`Los números y PK de las filas vienen de Dalux. Los pernos de cada fila se copiaron de la anterior (${resumen(ded.b)}), igual que la sección y el plano. Compáralo con el PF en Dalux antes de pegar.`);
  else if (ded) A.push(`Calculado desde la fila anterior, porque el Excel de Dalux no lo trae: ${P.length === 1 ? 'parada ' + P[0].n + ' en ' + P[0].pk : `paradas ${P[0].n} a ${P.at(-1).n}, de ${P[0].pk} a ${P.at(-1).pk}`}, ${Object.keys(ded.b).length} pernos por parada (${resumen(ded.b)}), sección y plano. Compáralo con el PF en Dalux antes de pegar.`);
  const np = P.map(nPar), up = prevP?.n, toca = sube_ ? np.at(-1) : np[0], a = una.find(x => x[0] === (sube_ ? 'pkf' : 'pki'))?.[2] ?? null, z = num(prevF);
  if (typeof up === 'number' && typeof toca === 'number' && Math.abs(toca - up) !== 1) A.push(`La planilla termina en la parada ${up} y este PF ${sube_ ? 'llega a' : 'parte en'} la ${toca}.`);
  if (a != null && z != null && num(a) !== z) A.push(`El PK ${sube_ ? 'final' : 'inicial'} es ${fmt(num(a))} y el ${sube_ ? 'primer PK inicial' : 'último PK final'} de la hoja es ${fmt(z)}: diferencia de ${fmt(Math.abs(num(a) - z))} m.`);
  if (ul && z == null) A.push('El protocolo anterior no tiene PK final en la planilla.');
  if (ul?.n && esPF(ul.fol) && !antes && +ul.n > +n) A.push(`El último de la hoja es el PF ${ul.n}, posterior a este. Confirma si este va en otro lugar.`);
  const s0 = ul?.sec; if (s0 && pf.sec && nSec(s0) !== nSec(pf.sec) && !T) A.push(`La hoja usa sección ${s0} y el PF declara ${pf.sec}.`);
  if (pa && pb && planoBase(pa) !== pb) A.push(`El plano cambia: la hoja usaba ${String(pa).trim()}.`);
  const falta = una.filter(x => x[2] == null).map(x => x[1]); if (falta.length) A.push(`Quedan vacíos: ${falta.join(', ')}.`);
  for (const [p, q] of [['r', 'sello'], ['s', '2da capa']]) if (soloRec(p)) A.push(`m³ ${q}: Dalux no trae los m³ proyectados. Se anotan los ${fmt(mm(pf[p + '_rec']), 0)} recepcionados; confirma cuántos se usaron.`);
  if (listas) { const W = C.filter(x => !h.fx(x.ref) && h.v(x.ref) == null); C.length = 0; C.push(...W); unir.length = 0; }
  return { tipo: 'nuevo', listas, arriba: pz.arriba && !listas, C, unir, avisos: A, choques: X, h, r1, r2: fin, n, pf, ult: { n: np.at(-1), pk: mm(P.at(-1).pk) / 1000, b: LT.at(-1).b }, pkf: N(pf.pkFin) };
}
const resumen = b => { const g = {}; for (const n in b) (g[b[n]] ||= []).push(+n); return Object.entries(g).map(([l, N]) => `${l} ${N.length === N.at(-1) - N[0] + 1 && N.length > 1 ? N[0] + '-' + N.at(-1) : N.join(',')}`).join(' y ') || 'vacío'; };
function planes(L, pfs) { hojasDe(L, pfs); const oc = {}; return [...pfs].sort((a, b) => +nPF(a.pf) - +nPF(b.pf)).map(p => { const q = planear(L, p, oc); if (q.tipo === 'nuevo' && q.arriba) oc['^' + q.h.nombre] = q.n; else if (q.tipo === 'nuevo' && (!q.listas || q.r1 > (q.h.B.at(-1)?.r2 ?? 0))) oc[q.h.nombre] = { r2: q.r2, ult: q.ult, pkf: q.pkf }; else if (q.tipo === 'completa' && q.r2 === q.h.B.at(-1).r2) { const u = q.h.B.at(-1), f = q.C.find(x => x.q === 'PKf'); oc[q.h.nombre] = { r2: u.r2, ult: u.P.at(-1), pkf: f ? f.v : u.pkf }; } return { ...q, pf: p, n: nPF(p.pf) }; }); }

// texto para pegar en Excel en español: coma decimal, ; y nombres de función en español
const aPegar = x => x.f ? '=' + x.f.replace(/,/g, ';').replace(/(\d)\.(\d)/g, '$1,$2').replace(/COUNTA/g, 'CONTARA').replace(/COUNTIF/g, 'CONTAR.SI') : x.fecha ? fserie(x.v) : typeof x.v === 'number' ? String(x.v).replace('.', ',') : String(x.v);
function pegado(q) { // tramos rectangulares que no pisan nada
  const t = C => { const c1 = Math.min(...C.map(x => x.c)), c2 = Math.max(...C.map(x => x.c)), r1 = Math.min(...C.map(x => x.r)), r2 = Math.max(...C.map(x => x.r)), M = {}; C.forEach(x => M[x.ref] = x);
    return { desde: colL(c1) + r1, hasta: colL(c2) + r2, C, t: Array.from({ length: r2 - r1 + 1 }, (_, i) => Array.from({ length: c2 - c1 + 1 }, (_, j) => { const x = M[colL(c1 + j) + (r1 + i)]; return x ? aPegar(x) : ''; }).join('\t')).join('\n') }; };
  if (q.tipo === 'nuevo' && !q.listas) return [t(q.C)];
  if (q.listas) { const col = {}, G = []; for (const x of q.C) (col[x.c] ||= []).push(x); // columnas vecinas con las mismas filas van juntas
    for (const c of Object.keys(col).map(Number).sort((a, b) => a - b)) { const f = col[c].map(x => x.r).join(), u = G.at(-1); if (u && u.c === c - 1 && u.f === f) { u.C.push(...col[c]); u.c = c; } else G.push({ c, f, C: [...col[c]] }); }
    return G.map(g => t(g.C)); }
  const G = []; for (const x of [...q.C].sort((a, b) => a.r - b.r || a.c - b.c)) { const u = G.at(-1)?.at(-1); u && u.r === x.r && u.c + 1 === x.c ? G.at(-1).push(x) : G.push([x]); }
  return G.map(t);
}

// ---------- 4. revisión de la planilla ----------
// El PK de cada parada se anota con un decimal; solo el PK inicial y el final llevan dos. Menos de 10 cm entre ambos es redondeo, no error
function auditar(L, tabla) {
  const hoja_ = new Map(L.H.map(h => [clave(h.nombre), h])), O = [], di = (h, r, g, id, t, x) => O.push({ h: h.nombre, r, g, t, k: [h.nombre, g, id].join('|'), ...x }), guias = {}, folios = {}; const F = v => typeof v === 'number' ? fmt(num(v)) : v ?? 'vacío';
  for (const h of L.H) {
    const k = h.k, B = h.B, az = h.c.get('M3') && L.relleno(h.c.get('M3').getAttribute('s')), corto = [], sinAzul = [], esc = {}; let pa = null, fa = null; B.forEach(b => { if (b.lab) esc[norm(b.lab)] = (esc[norm(b.lab)] || 0) + 1; }); let s12 = 0, sN = 0; { const Y = B.flatMap(b => b.P); Y.forEach((p, i) => { if (i && typeof p.pk === 'number' && typeof Y[i - 1].pk === 'number') { sN++; if (Math.abs(Math.abs(num(p.pk) - num(Y[i - 1].pk)) - PASO) < 100) s12++; } }); } const uno2 = sN < 6 || s12 > sN / 2; // hay labores que no van cada 1,2 m
    const usual = Object.entries(esc).sort((x, y) => y[1] - x[1])[0]?.[0];
    B.forEach((b, i) => { const n0 = O.length;
      const nom = b.fol != null ? String(b.fol).trim() : 'sin folio', v = B[i - 1], a = num(b.pki), z = num(b.pkf), papel = b.fol != null && !esPF(b.fol), T = b.P.length === 1 && (typeof (b.P[0].n ?? b.P[0].pk) === 'string' || (a != null && a === z));
      if (!b.n) di(h, b.r1, 'Falta folio', b.pki ?? '', 'El protocolo no tiene número de folio.');
      else if (esPF(b.fol)) (folios[b.n] ||= []).push([h, b.r1]);
      if (v && a != null && num(v.pkf) != null && v.r2 === b.r1 - 1 && a !== num(v.pkf) && !(z != null && z === num(v.pki))) di(h, b.r1, 'PK', `${nom} ${num(v.pkf)} ${a}`, `${nom}: PKi ${F(b.pki)} y el anterior termina en ${F(v.pkf)} (${fmt(Math.abs(a - num(v.pkf)))} m).`);
      if (T && a != null && z != null && a !== z) di(h, b.r1, 'PK', `${nom} frente ${a} ${z}`, `${nom}: es frente, pero va de ${F(b.pki)} a ${F(b.pkf)}.`);
      if (a != null && z == null) di(h, b.r1, 'Falta PKf', nom, `${nom}: falta el PKf, por eso el avance sale ${F(h.v(colL(k.av) + b.r1))}.`);
      const fe = fch(b.fecha); if (typeof b.fecha === 'string') di(h, b.r1, 'Formato', `${nom} fecha ${b.fecha}`, `${nom}: la fecha está escrita como texto ("${b.fecha}").`);
      if (fe && fa && b.n && fa.k && esPF(b.fol) === fa.pf && (+b.n > +fa.k ? fe < fa.f : fe > fa.f)) { const [x, y] = +b.n > +fa.k ? [{ f: fe, n: nom }, fa] : [fa, { f: fe, n: nom }]; di(h, b.r1, 'Fecha', `${nom} ${fe} ${fa.f}`, `${x.n}: fecha ${fserie(x.f)}, anterior a la del ${y.n} (${fserie(y.f)}).`); } if (fe) fa = { f: fe, n: nom, k: b.n, pf: esPF(b.fol) };
      if (fe && b.n && esPF(b.fol)) (L.fe ||= []).push({ n: +b.n, f: fe, h, r: b.r1 });
      const lab = b.lab; if (lab && clave(lab) !== clave(h.nombre) && hoja_.has(clave(lab))) di(h, b.r1, 'Formato', `${nom} labor ${lab}`, `${nom}: la labor dice "${lab}", que es otra hoja.`); else if (lab && clave(lab) === clave(h.nombre) && norm(lab).replace(/ /g, '-') !== norm(h.nombre).replace(/ /g, '-') && norm(lab) !== usual) di(h, b.r1, 'Formato', `${nom} labor ${lab}`, `${nom}: la labor está escrita "${lab}".`);
      for (const [c, t] of [['fecha', 'fecha'], ['malla', 'm² de malla'], ['g2', 'N° de guía'], ['m2', 'm³']]) if (k[c] && b[c] == null) di(h, b.r1, 'Falta ' + c, nom, `${nom}: no tiene ${t}.`, { ref: colL(k[c]) + b.r1 });
      for (const c of ['ms', 'm2', 'malla']) if (typeof b[c] === 'string' && !na0(b[c])) di(h, b.r1, 'Suma', `${nom} ${c} ${b[c]}`, `${nom}: ${colL(k[c])}${b.r1} dice "${b[c]}" como texto, así que no entra en el total.`);
      for (const c of ['gs', 'g2']) for (const g of String(b[c] ?? '').match(/\d{5,}/g) || []) (guias[g] ||= []).push([h, b.r1, nom, colL(k[c])]);
      if (!T) for (const p of b.P) { const q = num(p.pk); if (q != null && typeof p.pk === 'number' && a != null && z != null && z !== a && typeof p.n === 'number' && (q < Math.min(a, z) || q > Math.max(a, z)) && !mismoPK(q, q < Math.min(a, z) ? Math.min(a, z) : Math.max(a, z))) di(h, p.r, 'PK', `${nom} parada ${p.n} ${q}`, `${nom}: la parada ${p.n} está en ${un(q)}, fuera del tramo ${F(b.pki)} a ${F(b.pkf)}.`); }
      for (const p of b.P) {
        if (typeof p.n === 'number' && pa) { if (Math.abs(p.n - pa.n) !== 1 && p.r === pa.r + 1) di(h, p.r, 'Parada', `${nom} ${pa.n} ${p.n}`, `${nom}: viene la parada ${p.n} después de la ${pa.n}.`); }
        const sep = pa && typeof p.pk === 'number' ? Math.abs(num(p.pk) - pa.k) : null; if (!T && typeof p.n === 'number' && uno2 && sep != null && p.r === pa.r + 1 && sep !== PASO && !mismoPK(sep, PASO)) di(h, p.r, 'Parada', `${nom} ${p.n} a ${num(p.pk) - pa.k}`, `${nom}: la parada ${p.n} está a ${un(sep)} m de la anterior.`);
        if (typeof p.n === 'number' && typeof p.pk === 'number') pa = { n: p.n, k: num(p.pk), r: p.r };
        const b0 = B[0];
        // contra la tabla de planos
        const S = nSec(b.sec ?? b0.sec), lab2 = norm(h.nombre).replace(/ /g, '-').replace(/-INS-(5\d)/, '-INS-N$1'), fil = tabla.filter(r => calza(r.labor, lab2) && ((r.tipo === 'T') === (T || typeof p.n === 'string') || r.tipo === '*')), nb = Object.keys(p.b).length;
        // versiones del plano que regían ese día. Sin fecha no se sabe cuál regía, así que vale cualquiera
        const de = t => { const x = t.filter(r => nSec(r.sec) === S); return x.length ? x : new Set(t.map(r => nSec(r.sec))).size === 1 ? t : []; }, todas = de(fil), rig = fe && typeof vigentes === 'function' ? de(vigentes(fil, new Date(+fserie(fe).slice(6), fserie(fe).slice(3, 5) - 1, +fserie(fe).slice(0, 2)))) : todas;
        const cN = rig.filter(r => r.n); if (cN.length && nb && !cN.some(r => nb === +r.n)) di(h, p.r, 'Pernos', `${nom} ${p.n} ${nb}`, `${nom}: ${nb} pernos y la sección ${cN[0].sec} pide ${cN[0].n}.`);
        const cl = k.cta.find(q => q.x === Object.values(p.b)[0]); const cL = rig.filter(r => r.l1); if (cL.length && cl && !cl.fib && !cL.some(r => cl.l === mm(r.l1)) && !corto.some(x => x.b === b)) corto.push({ b, nom, l: cl.l, p: mm(cL[0].l1), antes: todas.some(r => r.l1 && mm(r.l1) === cl.l) });
        for (const n in k.per) { const ref = colL(k.per[n]) + p.r, c = h.com[ref]; if (!c) continue; const s = h.c.get(ref)?.getAttribute('s'), d = /(\d{1,2})-(\d{1,2})-(\d{2,4})/.exec(c); 
          if (/tracc|tens/i.test(c)) { if (L.relleno(s) !== az) sinAzul.push({ ref, id: `${nom} ${p.n} ${n}` }); const e = d && fch(`${d[1]}-${d[2]}-${d[3].length < 4 ? 20 + d[3] : d[3]}`); if (e && fe && e < fe) di(h, p.r, 'Ensayo', `${nom} ${p.n} ${n} ${e}`, `${nom}: el ensayo de ${ref} es del ${fserie(e)}, antes de la fecha del protocolo (${fserie(fe)}).`); } }
      }
      if (papel) for (const x of O.slice(n0)) x.papel = 1;
    });
    for (const [c, q] of [['plano', 'el plano'], ['sub', 'el subsistema']]) { // a lo largo de la labor el plano puede cambiar; lo raro es que cambie y vuelva, o que suba de a uno por fila
      const R = []; B.forEach((b, i) => b.P.forEach(p => { const v = p[c] == null ? '' : String(p[c]).trim(); if (!v) return; const u = R.at(-1); u && u.v === v ? u.z = p.r : R.push({ v, r: p.r, z: p.r, p, nom: b.fol != null ? String(b.fol).trim() : 'sin folio', papel: b.fol != null && !esPF(b.fol) }); }));
      const cola = v => /^(.*?)(\d+)$/.exec(v), sigue = (x, y, ini) => { const a = cola(x.v), b = y && cola(y.v); return a && b && a[1] === b[1] && +b[2] === +a[2] + 1 && y.r === x.z + 1 && (ini || x.r === x.z); };
      for (let i = 1; i < R.length; i++) { let j = i; while (j < R.length && sigue(R[j - 1], R[j], j === i)) j++; const x = R[i];
        if (j - i > 1 || (j - i === 1 && x.r === x.z && R[i + 1]?.v === R[i - 1].v)) { di(h, x.r, 'Plano', `${x.nom} ${x.p.n} ${x.p[c]}`, `${x.nom}: ${q} sube de a uno por fila (${R.slice(i - 1, j).map(y => y.v.slice(-5)).join(', ')}). Parece arrastrado desde la fila ${R[i - 1].z}.`, x.papel ? { papel: 1 } : {}); i = j - 1; }
        else if (R[i + 1] && R[i + 1].v === R[i - 1].v) di(h, x.r, 'Plano', `${x.nom} ${x.p.n} ${x.p[c]}`, `${x.nom}: ${q} dice ${x.v} ${x.r === x.z ? 'solo en esta fila' : `de la fila ${x.r} a la ${x.z}`}, y antes y después dice ${R[i - 1].v}.`, x.papel ? { papel: 1 } : {}); } }
    if (sinAzul.length) di(h, 0, 'Ensayo', 'azul ' + sinAzul.map(x => x.id).join(), `Tienen comentario de ensayo pero no están en azul, así que no se cuentan: ${sinAzul.map(x => x.ref).join(', ')}.`);
    if (corto.length) di(h, corto[0].b.r1, 'Largo', corto.map(x => x.nom + ' ' + x.l).join(), `${corto.length === B.length ? 'Todos los protocolos' : corto.map(x => x.nom).join(', ')}: perno de ${fmt(corto[0].l, 0)} m; el plano que regía a esa fecha pide ${fmt(corto[0].p, 0)} m.${corto[0].antes ? ' Una versión anterior pedía ese largo: confirma si se ejecutó antes del cambio.' : ''}`);
  }
  for (const [n, x] of Object.entries(folios)) if (x.length > 1) x.forEach(([h, r]) => di(h, r, 'Folio', `${n} ${x.map(([o]) => o.nombre).join()}`, `El PF ${n} está ${x.length} veces: ${x.map(([o, q]) => `${o.nombre} fila ${q}`).join(' y ')}.`));
  for (const [g, x] of Object.entries(guias)) if (new Set(x.map(y => y[0])).size > 1) di(x[0][0], x[0][1], 'Guía', `${g} ${x.map(y => y[2]).join()}`, `La guía ${g} está en ${x.map(([o, r, n, c]) => `${o.nombre} ${c}${r} (${n})`).join(' y ')}. Puede ser compartida.`);
  // folio y fecha deben ir en el mismo orden
  const fe = (L.fe || []).sort((a, b) => a.n - b.n); L.fe = null;
  fe.forEach((x, i) => { const v = fe.slice(Math.max(0, i - 4), i), s = fe.slice(i + 1, i + 5); if (v.length > 2 && s.length > 2 && (v.every(y => y.f > x.f + 5) || s.every(y => y.f < x.f - 5))) di(x.h, x.r, 'Fecha', `PF ${x.n} ${x.f} vecinos`, `PF ${x.n}: la fecha ${fserie(x.f)} no calza con los folios vecinos (PF ${v.at(-1).n} del ${fserie(v.at(-1).f)}, PF ${s[0].n} del ${fserie(s[0].f)}).`); });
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
let buf = null, nomArch = '', L = null, Q = [], H = [], TT = [], hoja = '', V = new Set(), leido = null, ultima = null, info = null, G = [], tope = 30;
const faltaB = b => esPF(b.fol) && b.n && ['pki', 'pkf', 'fecha', 'malla', 'g2', 'm2'].some(c => b[c] == null);
// títulos de cada tipo de observación, en el orden en que se muestran
const GR = { Dalux: 'No coincide con Dalux', Folio: 'Folio repetido', 'Falta folio': 'Sin número de folio', 'Falta PKf': 'Sin PK final', PK: 'PK que no calzan', Parada: 'Paradas que no siguen el orden o la distancia', Pernos: 'Cantidad de pernos distinta al plano', Largo: 'Largo de perno distinto al plano', Plano: 'Plano o subsistema distinto dentro de la hoja', Suma: 'Números que no entran en el total', Fecha: 'Fechas fuera de orden', Ensayo: 'Ensayos de pernos', Guía: 'Guía usada en más de una labor', 'Falta fecha': 'Sin fecha', 'Falta g2': 'Sin número de guía', 'Falta m2': 'Sin m³', 'Falta malla': 'Sin m² de malla', Formato: 'Escrito de otra forma' };
const grupo = x => x.g + (x.papel ? '|papel' : ''), titulo = g => { const [a, p] = g.split('|'); return (GR[a] || a) + (p ? ', en protocolos de papel' : ''); };

// lo descartado vive con los guardados, así vuelve al cargar otra vez la planilla o en otro equipo
const lee = async () => { const d = await PF.ajuste.lee('planillaVistos'); return new Set(d?.k || []); };
async function descarta(K, si) {
  const est = m => { $('plaU').innerHTML = m; }; K = [...new Set(K)]; if (!K.length) return;
  K.forEach(k => si ? V.add(k) : V.delete(k)); ultima = { K, si }; pinta();
  est(`<div class="caja fila" style="align-items:center"><span>${si ? pl(K.length, 'observación descartada', 'observaciones descartadas') : pl(K.length, 'observación recuperada', 'observaciones recuperadas')}.</span><button data-des>Deshacer</button></div>`);
  $('plaU').querySelector('button').focus({ preventScroll: true });
  clearTimeout(tU); tU = setTimeout(() => $('plaU').querySelector('[data-des]') && ($('plaU').innerHTML = ''), 20000);
  cola = cola.then(async () => { const s = await lee(); K.forEach(k => si ? s.add(k) : s.delete(k)); await PF.ajuste.pon('planillaVistos', { k: [...s] }); const r = await lee(); if (K.some(k => r.has(k) !== si)) throw 0; }).catch(() => est('<div class="it obs">No se pudo guardar este cambio. Revisa tu conexión y vuelve a hacerlo.</div>'));
}
// ---------- monografías como base de comparación ----------
// Guarda, de cada planilla de control, lo que anota para los PF que Dalux todavía no completa. La revisión lo compara con cada Excel nuevo (contraMono, en nucleo.js)
const monoId = f => norm(f).replace(/\.XLS[XM]$/, '').replace(/\(\d+\)/g, '').replace(/^[\d.\-_ ]+/, '').replace(/[^A-Z0-9]+/g, '-').replace(/^-|-$/g, '');
function resumeMono(L, id) {
  const hechos = new Set(PF.todos().filter(cerrado).map(p => nPF(p.pf))), hay = new Set(PF.todos().map(p => nPF(p.pf))), O = {}; let n = 0;
  for (const h of L.H) for (const b of h.B) { if (!b.n || !(esPF(b.fol) || b.ns.length === 1 && +b.n > 400 && hay.has(b.n))) continue; n++; /* los folios de papel son números bajos */ if (hechos.has(b.n)) continue;
    const l = {}; let f = 0, t = 0; for (const p of b.P) for (const x of Object.values(p.b)) { const q = h.k.cta.find(q => q.x === x); t++; if (q?.fib) f++; else if (q?.l) l[q.l] = (l[q.l] || 0) + 1; }
    const tx = v => v == null ? '' : String(v).trim(), nu = v => typeof v === 'number' || typeof v === 'string' && !na0(v) ? num(v) : null, ok = v => v === v ? v : null;
    O[b.n] = { id, h: h.nombre, r: b.r1, a: ok(nu(b.pki)), z: ok(nu(b.pkf)), P: b.P.filter(p => typeof p.n === 'number').map(p => [p.n, ok(num(p.pk))]), l, f, t, m2: ok(nu(b.malla)), gs: tx(b.gs), ms: ok(nu(b.ms)), es: ok(nu(b.es)), g2: tx(b.g2), mc: ok(nu(b.m2)), e2: ok(nu(b.e2)) }; }
  return { O, n };
}
async function guardaMono(R) { // R: [[archivo, L]]
  const d = new Date(), m = { F: { ...PF.mono()?.F }, L: { ...PF.mono()?.L } }, cu = `${String(d.getDate()).padStart(2, '0')}-${String(d.getMonth() + 1).padStart(2, '0')}-${d.getFullYear()}`;
  for (const [f, L] of R) { const id = monoId(f), { O, n } = resumeMono(L, id); for (const k in m.L) if (m.L[k].id === id) delete m.L[k]; Object.assign(m.L, O); m.F[id] = { nombre: f, cuando: cu, n }; }
  await PF.ponMono(m); return m;
}
window.MONO = { async carga(files, di) {
  const R = [], mal = []; for (const f of files) { di(`Leyendo ${f.name}…`); await new Promise(r => setTimeout(r, 20)); try { R.push([f.name, await abrir(await f.arrayBuffer(), f.name)]); } catch { mal.push(f.name); } }
  if (R.length) await guardaMono(R); return { bien: R.length, mal };
} };
let cola = Promise.resolve(), tU;
async function carga(f) {
  const est = m => $('plaE').textContent = m; est('Leyendo la planilla…'); $('plaU').innerHTML = '';
  try { buf = await f.arrayBuffer(); nomArch = f.name; L = await abrir(buf, f.name); }
  catch (e) { L = null; pinta(); return est('No se pudo leer. Debe ser un .xlsx o .xlsm con una hoja por labor, y las columnas FOLIO, PARADA y PK en el encabezado.'); }
  for (let i = 0; i < 50 && !PF.listo(); i++) await new Promise(r => setTimeout(r, 400));
  V = await lee(); hoja = ''; tope = 30; H = auditar(L, PF.tabla()); pinta();
  guardaMono([[f.name, L]]).then(() => window.pintaLote?.()).catch(() => {});
  est(`${nomArch}: ${pl(L.H.length, 'labor', 'labores')} y ${L.H.reduce((s, h) => s + h.B.length, 0)} protocolos.`);
}
const cambios = q => { // muestra agrupada, sin las fórmulas de conteo
  const g = new Map(); for (const x of q.C) { if (['Conteo', 'Avance', 'Pernos'].includes(x.q)) continue; const v = x.fecha ? fserie(x.v) : typeof x.v === 'number' ? fmt(Math.round(x.v * 1000), 0) : x.v; const a = g.get(x.q) || []; if (!a.includes(v)) a.push(v); g.set(x.q, a); }
  const np = q.C.filter(x => x.q === 'Pernos'); if (np.length) { const r = {}; for (const x of np) r[x.v] = (r[x.v] || 0) + 1; g.set('Pernos', Object.entries(r).map(([l, n]) => `${n} ${l}`)); }
  return [...g].map(([k, v]) => `<tr><td data-l="Dato">${k}</td><td data-l="Valor"><b>${esc(v.join('; '))}</b></td></tr>`).join(''); };
const li = (x, si) => `<li class="fila" style="align-items:center"><span style="flex:1 1 240px"><b>${hoja ? '' : esc(x.h) + (x.r ? ', ' : '')}${x.r ? 'fila ' + x.r : ''}</b> ${esc(x.t)}</span><button class="bien" style="min-height:44px" data-${si ? 'd' : 'v'}="${esc(x.k)}">${si ? 'Descartar' : 'Recuperar'}</button></li>`;
const lista = (X, si) => { const g = {}; for (const x of X) (g[grupo(x)] ||= []).push(x); const o = Object.keys(GR), pos = k => o.indexOf(k.split('|')[0]) + (k.includes('|') ? 100 : 0);
  return Object.entries(g).sort((a, b) => pos(a[0]) - pos(b[0])).map(([k, Y]) => { G.push(Y.map(x => x.k)); const id = (si ? 'a|' : 'b|') + k;
    return `<details data-g="${esc(id)}"><summary>${esc(titulo(k))}: ${Y.length}</summary>${Y.length > 1 ? `<div class="fila"><button data-${si ? 'dg' : 'vg'}="${G.length - 1}">${si ? 'Descartar' : 'Recuperar'} ${Y.length === 2 ? 'las 2' : `estas ${Y.length}`}</button></div>` : ''}<ul class="okl">${Y.map(x => li(x, si)).join('')}</ul></details>`; }).join(''); };
function dalux() { // paso 1: qué hay cargado
  const T = PF.todos().filter(p => !p.parcial), m = Math.max(0, ...T.map(p => +nPF(p.pf) || 0));
  $('plaD0').innerHTML = !PF.listo() ? 'Abriendo tus protocolos guardados…' : T.length ? `Ya hay ${pl(T.length, 'protocolo cargado', 'protocolos cargados')}, hasta el PF ${m}${info?.cuando ? `. Último Excel: ${esc(info.cuando)}` : ''}. Si hay PF más nuevos, descarga la lista completa desde Dalux y <a href="#lote" style="color:inherit;font-weight:600">cárgala en Revisar</a>.` : 'Todavía no hay protocolos. Descarga la lista completa desde Dalux y <a href="#lote" style="color:inherit;font-weight:600">cárgala en Revisar</a>. De ahí salen los datos para llenar la planilla.';
}
function pinta() {
  dalux(); $('plaD').hidden = !L; if (!L) return;
  const ab = new Set([...document.querySelectorAll('#plaR details[open],#plaV details[open]')].map(d => d.dataset.g)), pfs = PF.todos(); G = []; TT = [];
  Q = planes(L, pfs); const otras = Q.filter(q => !q.h && !q.pf.parcial), con = Q.filter(q => q.h && !q.pf.parcial);
  // observaciones: las de la planilla más lo que no coincide con Dalux. Lo que se puede completar va en el paso 3
  const llena = new Set(con.filter(q => q.tipo === 'completa').flatMap(q => q.C.map(x => q.h.nombre + '!' + x.ref)));
  const creada = Object.fromEntries(con.map(q => [q.n, q.pf.creada]));
  const X = [...con.flatMap(q => q.choques.map(t => ({ h: q.h.nombre, r: q.r1 || 0, g: 'Dalux', t: `PF ${q.n}. ${(/^(Parada|Los PK)/.test(t) ? t.replace(/\d+,\d\d(?!\d)/g, m => un(mm(m))) : t).replace('y el PF dice', 'y Dalux dice')}`, k: [q.h.nombre, 'Dalux', q.n, t.replace(/ \(([A-Z]+\d+|fila \d+)\)/g, '')].join('|') }))), ...H.filter(x => !(x.ref && llena.has(x.h + '!' + x.ref))).map(x => { const c = x.g === 'Falta fecha' && !x.papel && creada[nFol(x.t)]; return c ? { ...x, t: `${x.t} En Dalux aparece creado el ${c}; confirma si es la misma fecha.` } : x; })];
  const nH = {}; for (const x of X) if (!V.has(x.k)) nH[x.h] = (nH[x.h] || 0) + 1; for (const q of con) if (q.C.length || q.tipo === 'no') nH[q.h.nombre] = (nH[q.h.nombre] || 0) + 1;
  $('plaH').innerHTML = `<option value="">Todas las labores</option>` + L.H.map(h => `<option value="${esc(h.nombre)}"${h.nombre === hoja ? ' selected' : ''}>${esc(h.nombre)}${nH[h.nombre] ? ` (${nH[h.nombre]} por ver)` : ' (al día)'}</option>`).join('');
  const de = x => !hoja || x === hoja, mias = con.filter(q => de(q.h.nombre) && (q.C.length || q.tipo === 'no')).sort((a, b) => !a.C.length - !b.C.length || +a.n - +b.n), ok = con.filter(q => de(q.h.nombre) && !q.C.length && q.tipo !== 'no').length;
  $('plaL').innerHTML = (mias.length ? mias.slice(0, tope).map(q => {
    const nv = q.tipo === 'nuevo', [t, c] = nv ? ['Para agregar', 'v'] : q.tipo === 'completa' ? ['Completa datos vacíos', 'v'] : ['Falta información', 'o'], r = nv && q.pf.paradas?.length ? revisar(q.pf, buscarPrev(q.pf, pfs), null, PF.tabla()) : null, av = [...q.avisos];
    if (r?.obs) av.unshift(`La revisión de esta página encuentra ${r.obs} por corregir en este PF. Míralo antes de pasarlo a la planilla.`); if (q.pf.estado && !/complet/i.test(q.pf.estado) && q.C.length) av.unshift('Todavía no está completado en Dalux: sus datos pueden cambiar.');
    const D = q.C.length ? pegado(q) : [];
    return `<article class="g"><div class="fila"><h3>PF ${esc(q.n)}, hoja ${esc(q.h.nombre)}</h3><span class="tag ${c}">${t}</span></div>${q.m ? `<p>${esc(q.m)}</p>` : ''}${av.map(x => `<div class="it ver">${esc(x)}</div>`).join('')}${nv ? `<p style="margin-top:10px">Va en ${q.r1 === q.r2 ? `la fila ${q.r1}` : `las filas ${q.r1} a ${q.r2}`}.</p>` : ''}${q.C.length ? `<table>${cambios(q)}</table>` : ''}<div class="fila" style="margin-top:10px">${D.map(g => { TT.push([g.t, q.h.nombre, g.desde]); return `<button${nv ? ' class="p"' : ''} data-cp="${TT.length - 1}">${nv ? 'Copiar filas' : 'Copiar ' + esc([...new Set(g.C.map(x => x.q))].join(', '))} para pegar en ${g.desde}</button>`; }).join('')}${q.faltaP ? `<button data-ab="${esc(PF.idDe(q.pf))}">Abrir el PF y anotar sus paradas</button>` : ''}</div></article>`;
  }).join('') : `<p>${con.length ? 'No hay nada que pasar: la planilla ya tiene lo que trae Dalux.' : 'Ninguno de los PF cargados es de las labores de esta planilla.'}</p>`) + (mias.length > tope ? `<div class="fila" style="margin-top:14px"><button data-mas>Ver los otros ${mias.length - tope}</button></div>` : '');
  const deN = q => /N(5\d|0?6)(?!\d)/.exec(norm(q.pf.labor))?.[1], sufs = {}; for (const q of con) if (deN(q)) sufs[deN(q)] = (sufs[deN(q)] || 0) + 1;
  const niv = {}; for (const q of con) if (q.pf.nivel) niv[q.pf.nivel] = (niv[q.pf.nivel] || 0) + 1; const n0 = Object.entries(niv).sort((a, b) => b[1] - a[1])[0]?.[0], sinH = [...new Set(otras.filter(q => (!q.pf.nivel || q.pf.nivel === n0) && (!deN(q) || con.length < 20 || sufs[deN(q)] > con.length / 5)).map(q => q.pf.labor))];
  $('plaO').innerHTML = [ok ? `${pl(ok, 'PF ya está', 'PF ya están')} en la planilla, sin nada que agregar.` : '', !hoja && sinH.length ? `Labores sin hoja en esta planilla: ${sinH.map(esc).join(', ')}. Si corresponden, duplica la hoja PLANTILLA en Excel, ponle el nombre de la labor y vuelve a elegir el archivo.` : '', !hoja && otras.length ? `${pl(otras.length, 'PF cargado es', 'PF cargados son')} de labores de otras planillas.` : ''].filter(Boolean).map(x => `<p>${x}</p>`).join('');
  $('plaB').disabled = !Q.some(q => q.C.length); $('plaP').disabled = !hoja;
  const M = X.filter(x => de(x.h)), vis = M.filter(x => !V.has(x.k)), des = M.filter(x => V.has(x.k)), pap = vis.filter(x => x.papel); TT.vis = vis;
  $('plaN').textContent = `4. Observaciones de la planilla: ${vis.length}`;
  $('plaR').innerHTML = (pap.length ? `<div class="caja pila"><p>${pap.length === 1 ? 'Hay 1 observación' : `Hay ${pap.length} observaciones`} de protocolos antiguos en papel. Si ya no tienes acceso a ellos, puedes descartarlas todas juntas.</p><div class="fila"><button data-dg="${G.push(pap.map(x => x.k)) - 1}">Descartar todo lo de papel</button></div></div>` : '') + (vis.length ? lista(vis, true) : `<p>${des.length ? 'No queda nada por ver.' : 'No encontré nada que observar.'}</p>`);
  $('plaV').innerHTML = des.length ? `<details data-g="v"><summary>Descartadas: ${des.length}</summary><div class="fila"><button data-vg="${G.push(des.map(x => x.k)) - 1}">Recuperar todas</button></div><div style="padding-left:14px">${lista(des, false)}</div></details>` : ''; $('plaRC').disabled = !vis.length;
  document.querySelectorAll('#plaR details,#plaV details').forEach(d => d.open = ab.has(d.dataset.g));
}
const pedido = h => { const F = h.B.filter(faltaB), u = h.B.filter(b => esPF(b.fol) && b.n).map(b => +b.n), m = u.length ? Math.max(...u) : 0;
  return `En Dalux, lee estos protocolos de fortificación de la labor ${h.nombre}:
${F.length ? `- Los PF ${F.map(b => b.n).join(', ')}.\n` : ''}- Todos los PF de esa labor posteriores al PF ${m || '(ninguno)'}, si existen.
No edites, guardes, reenvíes ni devuelvas nada, y no recargues la página porque se cierra la sesión.
Copia cada dato exactamente como aparece, con su coma y sus decimales. No calcules ni corrijas. Si un dato no se ve, deja vacío lo que va después de los dos puntos. Si un PF no es de esa labor, no lo incluyas y avísame al final.
En las líneas "(mensura)" anota el PK de las etiquetas TRONADURA / LEVANTAMIENTO, nunca un PK proyectado. En las líneas "(guía)" anota lo que dice la guía adjunta.
Responde solo con este formato, una línea por dato y una línea "Parada" por cada parada. Repite el bloque completo por cada PF, empezando con su línea "PF:".

${PF.formato()}`; };
$('plaF').onchange = e => { const f = e.target.files[0]; if (f) carga(f); e.target.value = ''; }; // así se puede volver a elegir el mismo archivo ya corregido
$('plaH').onchange = e => { hoja = e.target.value; tope = 30; $('plaU').innerHTML = ''; pinta(); };
$('plaP').onclick = () => { const h = L.H.find(h => h.nombre === hoja); if (h) PF.copia(pedido(h), `Pedido de ${h.nombre} copiado. Pégalo en Claude en Chrome, con Dalux abierto.`); };
$('plaC').onclick = async () => {
  const est = m => $('plaT').textContent = m, r = leer($('plaX').value), ok = r.pfs.filter(p => /^\d+$/.test(nPF(p.pf)) && !vacio(p.labor)); if (!ok.length) return est('No encontré PF en el texto. Pega la respuesta completa, con las líneas "PF:" y "Labor".');
  if (!PF.listo()) return est('Todavía se están cargando los guardados. Intenta en unos segundos.');
  $('plaC').disabled = true; try { for (const p of ok) { const a = PF.todos().find(x => nPF(x.pf) === nPF(p.pf)), n = { ...a }; for (const k in p) if (Array.isArray(p[k]) ? p[k].length : k !== 'ok' && !vacio(p[k])) n[k] = p[k]; if (vacio(n.tipo) || (p.paradas.length === 1 && !vacio(p.pkIni) && mm(p.pkIni) === mm(p.pkFin))) n.tipo = p.paradas.length === 1 ? 'Término de labor' : 'Avance'; delete n.parcial; delete n.hist; n.ok ||= {}; await PF.guarda(n); }
    $('plaX').value = ''; est(`${pl(ok.length, 'PF guardado', 'PF guardados')}: ${ok.map(p => nPF(p.pf)).join(', ')}.${r.pfs.length > ok.length ? ` ${r.pfs.length - ok.length} sin número o labor no se guardaron.` : ''}${r.raras.length ? ' No reconocí: ' + r.raras.join('; ') + '.' : ''} Compara los números con Dalux antes de pegarlos.`); pinta(); }
  catch { est('No se pudieron guardar. El texto sigue aquí; intenta otra vez.'); } finally { $('plaC').disabled = false; }
};
$('s-planillas').addEventListener('click', e => { const d = e.target.closest('button')?.dataset; if (!d) return;
  if (d.cp != null) { const [t, h, c] = TT[d.cp]; PF.copia(t, `Copiado. En la hoja ${h}, confirma que la celda ${c} siga vacía, párate en ella y pega con Ctrl+V.`); }
  else if (d.ab) PF.abrirPF(d.ab); else if ('mas' in d) { tope += 100; pinta(); }
  else if (d.d) descarta([d.d], true); else if (d.v) descarta([d.v], false); else if (d.dg) descarta(G[d.dg], true); else if (d.vg) descarta(G[d.vg], false);
  else if ('des' in d && ultima) { const u = ultima; descarta(u.K, !u.si); } });
$('plaRC').onclick = () => PF.copia([['Labor', 'Fila', 'Tipo', 'Observación'], ...TT.vis.map(x => [x.h, x.r || '', titulo(grupo(x)), x.t])].map(f => f.map(x => String(x).replace(/[\t\n]/g, ' ')).join('\t')).join('\n'), 'Lista copiada. Pégala en Excel.');
$('plaB').onclick = async () => {
  const est = m => $('plaBE').textContent = m; $('plaB').disabled = true;
  try { const d = await window.claude?.use?.('downloads'); if (!d) return est('Aquí no se puede descargar. Usa los botones de copiar.');
    const M = await abrir(buf, nomArch), x = await llenar(M, planes(M, PF.todos())), n = 'COPIA LLENADA ' + nomArch, zip = false, filename = zip ? n.replace(/\.\w+$/, '') + '.zip' : n; await d.save({ filename, data: zip ? await empaca(n, x) : x }); est(`Copia entregada${zip ? ' dentro de un .zip: ábrelo y saca el Excel' : ''}. Tu planilla original no cambió.`); }
  catch (e) { est(e?.code === 'declined' ? 'No se descargó.' : 'No se pudo entregar la copia. Usa los botones de copiar.'); } finally { $('plaB').disabled = false; }
};
let pidio = false;
window.pintaPlanilla = async () => { pinta(); if (pidio) return; pidio = true; info = await PF.ajuste.lee('ultimo'); for (let i = 0; i < 60 && !PF.listo(); i++) await new Promise(r => setTimeout(r, 400)); pinta(); };
}
