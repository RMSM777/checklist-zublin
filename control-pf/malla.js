// Pestaña Malla: m² teóricos por frente, según avance o PK, y cruce con la planilla de tronaduras. Es una referencia: en el PF se declara lo instalado.
// Las medidas (ancho, alto, muro, gra, aco) y la malla salen de la tabla de Planos, la misma de la revisión. Usa nucleo.js, planilla.js (lector de Excel) y window.PF.

// ---------- 1. cálculo ----------
const MALLA = {
  TR: .3, // traslape mínimo entre paños que piden los planos
  nu: v => { const x = parseFloat(String(v ?? '').replace(',', '.')); return Number.isFinite(x) ? x : null; },
  // sección terminada: el arco nace a la altura "muro" y es parte de una circunferencia
  geo(w, h, muro) { const f = h - muro, r = (w * w / 4 + f * f) / (2 * f), a = 2 * Math.asin(Math.min(1, w / 2 / r)), t = r >= f - 1e-9 ? a : 2 * Math.PI - a; return { arco: r * t, cara: w * muro + r * r / 2 * (t - Math.sin(t)), r }; },
  // hasta dónde baja la malla: P piso, G gradiente, A acodamiento
  baja: (o, m) => m === 'P' ? 0 : m === 'A' ? o.aco : o.gra ?? 1.5,
  per(o, m) { const b = this.baja(o, m); return b == null || o.arco == null ? NaN : o.arco + 2 * Math.max(0, o.muro - b); },
  // rollos: el menor número de paños y, con igual número, el más angosto. Cada paño pierde el traslape; en la cara, uno menos
  rollo(a, que = '', cara = false) { let m = null; for (let i = 0; i < 9; i++) for (let j = 0; j < 7; j++) { const n = i + j; if (!n || (que === '2.5' && j) || (que === '4' && i)) continue; const w = 2.5 * i + 4 * j; if (w - this.TR * (cara ? n - 1 : n) < a - 1e-9) continue; if (!m || n < m.n || (n === m.n && w < m.w)) m = { n, w, i, j }; } return m || { n: NaN, i: 0, j: 0 }; },
  // el rollo mide 12 m de largo: si el perímetro es mayor, lleva otro empalme
  area(p, a, n) { return (p + (p > 12 ? this.TR : 0)) * (a + this.TR * n); },
  cierre(o, m, que, todo) { const g = o.frente === 'G' && !todo ? o.gra ?? 1.5 : 0, n = this.rollo(o.w, que, true), x = { cara: o.cara - g * o.w, borde: this.TR * this.per(o, m), entre: this.TR * (n.n - 1) * (o.h - g), n, g }; x.t = x.cara + x.borde + x.entre; return x; },
};

// ---------- 2. planilla de tronaduras (hoja con DESARROLLO, SECCION, PK INICIAL y PK FRENTE) ----------
function filasTron(F) { // [[celda]] -> [{nv, mb, des, sec, a, z, ton, men, obs}]
  const i = F.slice(0, 30).findIndex(f => { const t = f.map(norm); return t.includes('DESARROLLO') && t.includes('SECCION') && t.includes('PK FRENTE'); }); if (i < 0) return null;
  const T = F[i].map(norm), c = n => T.indexOf(n), C = { nv: c('NIVEL'), mb: c('MB'), des: c('DESARROLLO'), sec: c('SECCION'), a: c('PK INICIAL'), z: c('PK FRENTE'), ton: c('FECHA TRONADURA'), men: c('FECHA MENSURA'), obs: c('OBSERVACIONES') };
  const num = v => typeof v === 'number' ? Math.round(v * 100) / 100 : null, tx = v => String(v ?? '').trim();
  return F.slice(i + 1).filter(f => tx(f[C.des]) && tx(f[C.sec])).map(f => ({ nv: tx(f[C.nv]), mb: tx(f[C.mb]), des: tx(f[C.des]), sec: tx(f[C.sec]), a: num(f[C.a]), z: num(f[C.z]), ton: num(f[C.ton]), men: num(f[C.men]), obs: tx(f[C.obs]) }))
    .map(f => f.men && f.a != null && f.z != null ? f : { ...f, a: null, z: null }); // sin mensura, el PK es proyectado: no se usa
}
async function leeTron(buf) {
  const z = new Zip(buf), li = xml(await z.lee('xl/workbook.xml')), re = xml(await z.lee('xl/_rels/workbook.xml.rels')), st = await z.lee('xl/sharedStrings.xml');
  const ss = st ? tg(xml(st), 'si').map(s => tg(s, 't').filter(t => t.parentNode.localName !== 'rPh').map(t => t.textContent).join('')) : [], R = Object.fromEntries(tg(re, 'Relationship').map(x => [x.getAttribute('Id'), x.getAttribute('Target')]));
  const S = tg(li, 'sheet').sort((a, b) => (norm(b.getAttribute('name')) === 'BD') - (norm(a.getAttribute('name')) === 'BD'));
  for (const s of S) {
    const id = s.getAttribute('r:id') || [...s.attributes].find(a => a.localName === 'id')?.value, t = R[id], x = t && await z.lee(t[0] === '/' ? t.slice(1) : 'xl/' + t); if (!x) continue;
    const F = tg(xml(x), 'row').map(r => { const L = []; for (const c of tg(r, 'c')) { const v = tg(c, 'v')[0]?.textContent, ty = c.getAttribute('t'); L[rc(c.getAttribute('r'))[0] - 1] = ty === 'inlineStr' ? tg(c, 't').map(q => q.textContent).join('') : v == null || v === '' ? '' : ty === 's' ? ss[+v] ?? '' : ty === 'str' || ty === 'e' ? v : +v; } return Array.from(L, q => q ?? ''); });
    const L = filasTron(F); if (L?.length) return L;
  }
  return null;
}

// ---------- 3. frentes: une planilla, PF y planos ----------
const serieF = n => { const d = new Date(Date.UTC(1899, 11, 30) + n * 864e5); return new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()); };
const secN = s => { const m = /(\d+(?:[.,]\d+)?)\s*x\s*(\d+(?:[.,]\d+)?)/i.exec(String(s ?? '')); return m ? +m[1].replace(',', '.') + 'x' + +m[2].replace(',', '.') : ''; };
function frentes(T, pfs, tabla) {
  const nu = MALLA.nu, hoy = vigentes(tabla, null), conM = hoy.filter(r => nu(r.ancho) && nu(r.alto) && nu(r.muro));
  const P = pfs.filter(p => p.labor && !p.parcial).map(p => ({ p, l: nLab(p.labor), a: mm(p.pkIni), z: mm(p.pkFin), f: fechaRige(p) })).map(x => ({ ...x, lo: x.a != null && x.z != null ? Math.min(x.a, x.z) : null, hi: x.a != null && x.z != null ? Math.max(x.a, x.z) : null })), L = new Map(); for (const x of P) L.has(x.l) ? L.get(x.l).push(x) : L.set(x.l, [x]);
  const cerca = (x, y, t) => x != null && y != null && Math.abs(x - y) <= t, G = new Map();
  for (const t of T || []) { const k = [t.nv, t.mb, t.des].join('|'); if (!G.has(k)) G.set(k, []); G.get(k).push({ ...t, a: t.a == null ? null : Math.round(t.a * 1000), z: t.z == null ? null : Math.round(t.z * 1000) }); }
  // la planilla y Dalux escriben distinto la misma labor: se juntan por nombre o porque sus avances tienen los mismos PK
  const toca = (d, l) => { const m = /([A-Z]+)-0*(\d+)/.exec(nLab(d)); return m ? new RegExp(`(^|[^A-Z])${m[1]}-0*${m[2]}(?!\\d)`).test(l) : false; }, F = [];
  const deTabla = (lab, exc, m0) => { // fila del plano para esa labor y sección excavada
    const suya = r => lab.some(l => calza(r.labor, l)), ex = r => !exc || secN(r.exc) === exc, av = conM.filter(r => r.tipo !== 'T'); let c = av.filter(r => suya(r) && ex(r)), ap = 0; const sin = c.length ? null : hoy.find(r => r.tipo !== 'T' && r.plano && suya(r) && !nu(r.ancho)); // el plano está, pero sin la medida
    if (!c.length && exc) { c = av.filter(ex); ap = c.length ? 1 : 0; }
    if (!c.length && exc) { const [w, h] = exc.split('x').map(Number), q = av.filter(r => Math.abs(nu(r.ancho) - (w - .2)) < .02).sort((x, y) => Math.abs(nu(x.alto) - h) - Math.abs(nu(y.alto) - h))[0]; if (q) { const al = +(h - .1).toFixed(2); c = [{ ...q, alto: String(al), muro: String(+(al - nu(q.alto) + nu(q.muro)).toFixed(3)) }]; ap = 1; } }
    if (!c.length) return []; const O = new Map(); for (const r of c) { const k = [nu(r.ancho), nu(r.alto), r.malla].join('|'); if (!O.has(k)) O.set(k, r); }
    let R = [...O.values()]; if (exc) { const con = R.filter(r => r.malla); R = [(con.length ? con : R).find(r => r.malla === m0) || (con[0] || R[0])]; }
    return R.map(r => { const w = nu(r.ancho), h = nu(r.alto), t = ap ? [] : hoy.filter(x => x.tipo === 'T' && suya(x) && nu(x.ancho) === w && nu(x.alto) === h);
      return { w, h, muro: nu(r.muro), ...MALLA.geo(w, h, nu(r.muro)), gra: nu(r.gra), aco: nu(r.aco), m: sin?.malla || (ap ? m0 || 'G' : r.malla || m0 || 'G'), dudaM: sin ? !sin.malla : !r.malla || ap, plano: sin ? sin.plano : ap ? '' : r.plano, ap, frente: t.length ? t.find(x => x.malla)?.malla || '?' : '' }; }); };
  const COD = Object.fromEntries(Object.entries(MALLAS).map(([k, v]) => [v, k])), dice = X => { const n = {}; X.forEach(x => { const c = COD[x.p.m_inst]; if (c && !esFrente(x.p)) n[c] = (n[c] || 0) + 1; }); return Object.keys(n).sort((a, b) => n[b] - n[a])[0] || ''; };
  const usadas = new Set(), J = new Map();
  for (const [k, B] of G) {
    const [nv, mb, d] = k.split('|'), V = new Map();
    for (const [l, X] of L) { let v = 0; for (const b of B) if (b.a != null && X.some(x => cerca(x.lo, Math.min(b.a, b.z), 50) && cerca(x.hi, Math.max(b.a, b.z), 50))) v++;
      const d1 = nLab(d), todo = /-N\d+-/.test(d1), igual = l === d1 || (todo && l.startsWith(d1 + ' ')), n = toca(d, l), dir = igual || (!todo && n && l.includes(mb) && l.includes(nv)), pal = d1.split(/[^A-Z]/)[0], may = v > 1 && v >= Math.min(X.length, B.length) / 2; if (dir || may || (!todo && v && (n || (pal.length > 4 && l.startsWith(pal))))) V.set(l, v + (dir ? 1000 : 0) + (n ? .1 : 0)); }
    const mejor = [...V].sort((x, y) => y[1] - x[1])[0]?.[0], nom = mejor || nLab(new RegExp('-N\\d').test(d) ? d : `${d}-${nv}-${mb}`), g = J.get(nom) || { n: nom, nv, B: [], X: new Set(), otros: new Set() }; g.otros.add(nLab(d));
    g.B.push(...B); for (const l of V.keys()) { usadas.add(l); L.get(l).forEach(x => g.X.add(x)); } J.set(nom, g);
  }
  for (const [l, X] of L) if (!usadas.has(l)) J.set(l, { n: l, nv: '', B: [], X: new Set(X), otros: new Set() });
  for (const g of J.values()) {
    const X = [...g.X], E = new Map(); for (const b of g.B) { const e = secN(b.sec); if (!E.has(e)) E.set(e, []); E.get(e).push(b); }
    const fila = (e, bs) => { const de = bs ? X.filter(x => bs.some(b => b.a != null && x.a != null && x.z != null && Math.min(Math.max(b.a, b.z), Math.max(x.a, x.z)) - Math.max(Math.min(b.a, b.z), Math.min(x.a, x.z)) > 500)) : X, m0 = dice(de), O = deTabla([g.n, ...g.otros], e, m0);
      const k = []; if (E.size > 1) for (const [a, z] of bs.filter(b => b.a != null).map(b => [Math.min(b.a, b.z), Math.max(b.a, b.z)]).sort((x, y) => x[0] - y[0])) { const u = k.at(-1); if (u && a - u[1] < 1000) u[1] = Math.max(u[1], z); else k.push([a, z]); }
      const ult = Math.max(0, ...(bs || []).map(b => b.ton || 0).map(n => n ? +serieF(n) : 0), ...(bs ? [] : X.map(x => +x.f || 0)));
      return (O.length ? O : [{ w: null, ap: 1, m: m0 || 'G', plano: '' }]).map(o => ({ ...o, n: g.n, nv: g.nv || norm(X[0]?.p.nivel || '').slice(0, 3), k, ult, exc: e, nPF: de.length })); };
    g.filas = E.size ? [...E].flatMap(([e, bs]) => fila(e, bs)) : fila('', null); F.push(...g.filas);
  }
  const u = Math.max(0, ...F.map(f => f.ult)); F.forEach(f => f.act = f.ult > 0 && u - f.ult <= 30 * 864e5);
  F.sort((a, b) => a.n.localeCompare(b.n, 'es', { numeric: true }) || (a.k[0]?.[0] || 0) - (b.k[0]?.[0] || 0));
  return { F, G: [...J.values()], avisos: avisosMalla([...J.values()], tabla) };
}
// Solo PF en curso: lo firmado se revisó con el plano que regía entonces. mallaPF usa la versión vigente en la fecha de cada PF
const dichoM = t => ({ [MALLAS.G]: 'gradiente', [MALLAS.A]: 'acodamiento', [MALLAS.P]: 'hasta piso' })[t] || String(t || 'nada todavía').toLowerCase();
function avisosMalla(G, tabla) {
  const A = [], f = v => fmt(v), dia = n => { const d = serieF(n); return String(d.getDate()).padStart(2, '0') + '-' + String(d.getMonth() + 1).padStart(2, '0'); };
  for (const g of G) {
    const X = [...g.X], B = g.B.filter(b => b.a != null);
    for (const { p, a, z } of X.filter(x => !cerrado(x.p))) {
      const pf = 'PF-' + nPF(p.pf), av = (tx, x = a, y = z) => A.push({ t: 'no', n: g.n, l: pf, a: x, z: y, tx }), M = mallaPF(p, tabla);
      if (M.s === 'mal') av(`Declara ${dichoM(p.m_inst)}, y el plano que regía en su fecha pide ${dichoM(M.P.m)}.`);
      if ((a == null) !== (z == null)) { const v = a ?? z, b = B.find(b => Math.abs((a != null ? b.a : b.z) - v) <= 50); if (b) { const otro = X.filter(x => x.p !== p && (x.a == null) !== (x.z == null) && Math.abs((x.a ?? x.z) - (x.a != null ? b.a : b.z)) <= 50).map(x => 'PF-' + nPF(x.p.pf)); av(`Le falta el PK ${a == null ? 'inicial' : 'final'}. La mensura del ${dia(b.men)} dice ${f(a == null ? b.a : b.z)}.${otro.length ? ` ${otro.join(' y ')} parece ser el mismo avance.` : ''}`, b.a, b.z); } }
      if (a != null && z != null && Math.abs(a - z) > 500) {
        const b = B.find(b => (Math.abs(b.a - a) <= 50) !== (Math.abs(b.z - z) <= 50) && Math.abs(b.a - a) < 1000 && Math.abs(b.z - z) < 1000 && Math.sign(b.z - b.a) === Math.sign(z - a));
        if (b && !B.some(q => Math.abs(q.a - a) <= 50 && Math.abs(q.z - z) <= 50)) { const ini = Math.abs(b.a - a) > 50; av(`Su PK ${ini ? 'inicial' : 'final'} dice ${f(ini ? a : z)} y la mensura del ${dia(b.men)}, ${f(ini ? b.a : b.z)}.`, b.a, b.z); }
        const S = g.filas.length === 1 ? g.filas : g.filas.filter(o => o.k.some(([x, y]) => Math.min(y, Math.max(a, z)) - Math.max(x, Math.min(a, z)) > 200)); const C = MALLAS[S[0]?.m]; if (S.length === 1 && !S[0].dudaM && M.s === 'ver' && Object.values(MALLAS).includes(p.m_inst) && p.m_inst !== C && !esFrente(p) && vigentes(tabla, fechaRige(p)).some(r => r.plano === S[0].plano && r.malla === S[0].m)) av(`Declara ${dichoM(p.m_inst)}, y en esa sección el plano que regía en su fecha pide ${dichoM(C)}.`);
        if (new Set(S.map(o => o.m)).size > 1) av(`Pasa por dos secciones con distinta malla: ${S.map(o => dichoM(MALLAS[o.m])).join(' y ')}. Declara ${dichoM(p.m_inst)}.`);
      }
    }
    // mensuras sin PF: solo en labores que ya tenían PF digital en esa fecha
    const d0 = Math.min(...X.map(x => +x.f || Infinity));
    for (const b of B) {
      if (!(+serieF(b.ton || b.men) > d0) || /CAMBIO MB/.test(norm(b.obs))) continue; const lo = Math.min(b.a, b.z), hi = Math.max(b.a, b.z), cub = X.reduce((s, x) => x.a == null || x.z == null ? s + (Math.abs((x.a ?? x.z ?? -1e9) - (x.a != null ? b.a : b.z)) <= 50 ? hi - lo : 0) : s + Math.max(0, Math.min(hi, Math.max(x.a, x.z)) - Math.max(lo, Math.min(x.a, x.z))), 0);
      if (hi - lo > 500 && cub < (hi - lo) / 2) A.push({ t: 'sin', n: g.n, l: 'Sin PF', a: b.a, z: b.z, tx: `Mensura del ${dia(b.men)}.${b.obs ? ` La planilla anota: ${b.obs.toLowerCase()}.` : ''}` });
      if (/TERMINO LABOR/.test(norm(b.obs)) && /^FR(?!COMP)/.test(g.n) && !X.some(x => esFrente(x.p) && x.z != null && Math.abs(x.z - b.z) < 1000)) { const u = X.filter(x => x.z != null).sort((x, y) => Math.abs(x.z - b.z) - Math.abs(y.z - b.z))[0]; A.push({ t: 'ci', n: g.n, l: 'Sin PF de cierre', a: b.a, z: b.z, tx: `La planilla marca término de labor en ${f(b.z)} el ${dia(b.men)}.${u ? ` El último PF es el ${nPF(u.p.pf)}.` : ''}` }); }
    }
  }
  return A;
}

// ---------- 4. pantalla ----------
if (typeof document !== 'undefined') {
const $ = id => document.getElementById(id), esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const f1 = (x, d = 1) => x == null || Number.isNaN(x) ? '—' : x.toFixed(d).replace('.', ','), AV = [.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5], CO = { G: 'gradiente', A: 'acodamiento', P: 'hasta piso' }, LAR = { G: 'De gradiente a gradiente', A: 'De acodamiento a acodamiento', P: 'Hasta piso' }, corto = s => String(s).replace(/^ND20S04-?I2-/, '').replace(/-205MI/, ''), num = v => { const x = mm(String(v).trim()); return x == null || Number.isNaN(x) ? NaN : x / 1000; };
let T = null, D = null, S = [], leida = false, clave = '';

document.head.insertAdjacentHTML('beforeend', `<style>
#s-malla{--ac:var(--mAc,#ff9a6b);--mG:var(--mGra,#0b6b5f);--mA:var(--mAco,#b23c0e);--mAt:var(--mAcoT,#fff);font-size:17px}
#maC{background:var(--deep);color:#fff;border-radius:4px;padding:22px;display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.15fr);gap:20px 40px;align-items:center}
#maC .cam{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px 14px}#maC .w{grid-column:1/-1}#maC [hidden]{display:none}#maC input:disabled{opacity:.55}
#maC .res{padding:0;margin:0;border:0;display:grid;grid-template-columns:minmax(0,1.3fr) minmax(0,1fr);gap:16px;align-items:center}#ma2{display:block;font:700 clamp(46px,6vw,72px)/1 "Barlow Semi Condensed",sans-serif;font-variant-numeric:tabular-nums}#maU{display:block;margin-top:6px;line-height:1.45}
#maD{width:100%;max-width:270px;justify-self:end}#maD text{font:600 14px Barlow,sans-serif;fill:#fff}#maD.cara .ca{fill:var(--ac);fill-opacity:.4}
#s-malla .mfil{display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:12px;align-items:end}
.mbar{position:relative;height:42px;background:var(--soft);margin:4px 0 10px}.mbar i{position:absolute;inset-block:0;font:600 16px/42px "Barlow Semi Condensed",sans-serif;text-align:center;overflow:hidden;white-space:nowrap;border-right:2px solid var(--bg);color:#fff}.mbar .A{background:var(--mA);color:var(--mAt)}.mbar .G{background:var(--mG)}.mbar .P{background:var(--dim);color:var(--bg)}
.mtab{display:flex;gap:4px;margin-top:10px;border-bottom:2px solid var(--line);overflow-x:auto}.mtab button{flex:none;min-height:48px;padding:8px 14px;border:0;border-bottom:4px solid transparent;border-radius:0;color:var(--dim);font-size:17px}.mtab [aria-selected=true]{color:var(--ink);border-color:var(--ac)}
.mav{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:4px 18px;align-items:center;padding:12px 0;border-bottom:1px solid var(--line)}#maT .mav{background:var(--cubg);padding:12px 14px;border:0;border-radius:4px;margin-top:10px}
#s-malla .num0 td,#s-malla .num0 th{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap;vertical-align:middle}#s-malla .num0 .iz{text-align:left}#s-malla .num0 .an{white-space:normal;min-width:150px}#s-malla td small,#s-malla th small{display:block;font-weight:400;font-size:13px;color:var(--dim)}#s-malla .ci{border-left:1px solid var(--line)}
#s-malla .num0 .iz button{border:0;padding:0;min-height:32px;text-align:left;text-decoration:underline;text-underline-offset:3px;font-size:17px}
.mdos{display:grid;grid-template-columns:repeat(auto-fit,minmax(290px,1fr));gap:0 36px}.mdos>div{padding:10px 0;border-bottom:1px solid var(--line)}.mdos p{display:flex;align-items:center;gap:8px;font-size:15px}.mdos i{height:12px;background:var(--mG)}.mdos .d i{background:var(--mA)}
@media(max-width:860px){#maC{grid-template-columns:minmax(0,1fr);padding:16px}}@media(max-width:760px){.mav{grid-template-columns:minmax(0,1fr)}.mav button{justify-self:start}#s-malla{font-size:16px}}
</style>`);
$('s-malla').innerHTML = `<div class="pila">
<div id="maC"><div class="cam"><label class="w">Frente<select id="maF"></select></label>
<label data-x>Perímetro medido (m)<input id="maP" inputmode="decimal" value="16"></label><label data-x>Medido<select id="maH"><option value="P">de piso a piso</option><option value="G">de gradiente a gradiente</option></select></label>
<label data-f>PK inicial<input id="ma_a" inputmode="decimal" autocomplete="off"></label><label data-f>PK final<input id="ma_z" inputmode="decimal" autocomplete="off"></label>
<label>Avance (m), sin PK<input id="maL" inputmode="decimal" value="3,65"></label><label>Calcular<select id="maQ"><option value="a">El avance</option><option value="c">El cierre de frente</option><option value="ac">Avance y cierre</option></select></label></div>
<div class="res"><div aria-live="polite"><b id="ma2"></b><span id="maU"></span></div><svg id="maD" viewBox="0 0 300 250" role="img" aria-label="Sección con la malla marcada"></svg></div></div>
<div id="maT"></div>
<div class="mfil"><label>Rollo de malla<select id="maR"><option value="">El que corresponde</option><option value="2.5">Solo hay de 2,5 m</option><option value="4">Solo hay de 4 m</option></select></label><label>Malla<select id="maM"><option value="">La que pide el plano</option><option value="G">Todo de gradiente a gradiente</option><option value="P">Todo hasta piso</option></select></label></div>
<div class="caja mfil"><p id="maE" role="status" style="align-self:center"></p><div><label class="bt" style="position:relative;cursor:pointer">Elegir la planilla de tronaduras<input type="file" id="maX" accept=".xlsx,.xlsm" style="position:absolute;inset:0;opacity:0;cursor:pointer"></label></div></div>
<div class="mtab" role="tablist">${['m² por frente', 'Avisos', 'm² por sección', 'Cómo se calcula'].map((t, i) => `<button role="tab" id="mt${i}" aria-controls="mp${i}" aria-selected="${!i}">${t}</button>`).join('')}</div>
<div id="mp0" role="tabpanel" aria-labelledby="mt0"><div class="mfil"><label>Buscar frente<input id="maB" type="search" autocomplete="off"></label><label>Nivel<select id="maN"></select></label><label class="chk"><input type="checkbox" id="maK" checked>Solo frentes con avance en los últimos 30 días</label></div><p class="nota" id="maC0" style="margin:10px 0"></p><div class="scroll"><table class="num0" id="ma_f"></table></div><p class="nota" style="margin-top:10px">Bajo cada avance va el rollo que corresponde. En Cierre, “Sobre gradiente” es lo que escribe el plano; “A confirmar”, el plano no dice hasta dónde; “Sin detalle”, el plano no muestra la frente. En los dos últimos se calculó la cara completa.</p></div>
<div id="mp1" role="tabpanel" aria-labelledby="mt1" hidden></div>
<div id="mp2" role="tabpanel" aria-labelledby="mt2" hidden><div class="scroll"><table class="num0" id="ma_s"></table></div><h3 style="margin-top:26px">Lo declarado contra el teórico</h3><p>Para un avance de 3,5 m. Lo declarado es la mediana de los PF completados, por metro de avance.</p><div class="mdos" id="maDe"></div></div>
<div id="mp3" role="tabpanel" aria-labelledby="mt3" hidden><ul class="pasos"><li>m² = perímetro con malla × (avance + traslape). El perímetro es el de la sección terminada y sale de las medidas guardadas en Planos.</li><li><b>Traslape.</b> Los planos piden mínimo 0,30 m. Cada paño monta 0,30 m sobre el anterior: el rollo de 2,5 m cubre 2,20 m nuevos y el de 4 m cubre 3,70 m.</li><li><b>Rollo que corresponde.</b> El que cubre el avance con menos paños: hasta 2,20 m, uno de 2,5 m; hasta 3,70 m, uno de 4 m; hasta 4,40 m, dos de 2,5 m; más allá, uno de cada uno. Se cuenta lo instalado, sin el recorte que sobra.</li><li>Si el perímetro pasa de los 12 m del rollo, se suma otro empalme.</li><li><b>Cierre de frente.</b> Área de la cara, más 0,30 m de borde sobre la malla del contorno, más 0,30 m entre paños.</li><li><b>Hasta dónde baja la malla.</b> Hasta la gradiente, hasta el acodamiento o hasta el piso, según el plano de cada labor. Si el plano no trae la gradiente se usa 1,50 m.</li><li><b>Avisos.</b> Solo de PF en curso, contra la versión del plano que regía en la fecha de cada uno. Los que ya se firmaron no se observan.</li><li>No se suma la roca irregular.</li></ul><h3 style="margin-top:20px">Secciones aproximadas</h3><div id="maAp"></div></div></div>`;

const modo = o => $('maM').value || o.m, per = o => MALLA.per(o, modo(o)), rol = (a, c) => MALLA.rollo(a, $('maR').value, c), rtx = r => [r.i ? `${r.i} × 2,5` : '', r.j ? `${r.j} × 4` : ''].filter(Boolean).join(' + '), ar = (p, a, n = rol(a).n) => MALLA.area(p, a, n), cie = o => o.w ? MALLA.cierre(o, modo(o), $('maR').value, $('maM').value === 'P') : { t: NaN }, nom = o => o.w ? `${f1(o.w, 2)} × ${f1(o.h, 2)}` : o.exc ? `${o.exc.replace('x', ' × ').replace(/\./g, ',')} excavada` : 'Sin medida';
function dibuja(o) {
  if (!o?.w) return $('maD').innerHTML = ''; const k = 34, cx = 150, y0 = 236, x1 = cx - o.w * k / 2, x2 = cx + o.w * k / 2, ys = y0 - o.muro * k, m = modo(o), a = MALLA.baja(o, m) ?? 0, b = y0 - Math.min(a, o.muro) * k, r = o.r * k, t = (y, s) => `<text x="${cx}" y="${y}" text-anchor="middle">${s}</text>`;
  $('maD').innerHTML = `<path class="ca" d="M${x1} ${y0}V${ys}A${r} ${r} 0 0 1 ${x2} ${ys}V${y0}Z" fill="#fff" fill-opacity=".12" stroke="#fff" stroke-width="1.5"/><path d="M${x1} ${b}V${ys}A${r} ${r} 0 0 1 ${x2} ${ys}V${b}" fill="none" stroke="var(--ac)" stroke-width="6"/>${m === 'P' ? '' : `<path d="M${x1} ${b}H${x2}" stroke="#fff" stroke-dasharray="7 5"/>` + t(b + 20, `${m === 'A' ? 'Acodamiento' : 'Gradiente'} a ${f1(a, 2)} m`)}${t(y0 - 10, f1(o.w, 2) + ' m')}${t(m === 'P' ? ys + 20 : b + 42, `Malla: ${f1(per(o))} m`)}`;
}
// reparte el avance entre las secciones del frente; fuera de lo mensurado usa la más cercana
function parte(o, a, b) {
  const q = D.F.filter(x => x.n === o.n && x.w), sg = q.flatMap(o => o.k.map(k => ({ o, a: k[0] / 1000, b: k[1] / 1000 }))).sort((x, y) => x.a - y.a), r = []; if (q.length < 2 || !sg.length) return [{ o, l: b - a }];
  sg.forEach((s, i) => { const lo = i ? s.a : -1e9, hi = i < sg.length - 1 ? sg[i + 1].a : 1e9, l = Math.min(b, hi) - Math.max(a, lo); if (l > .005) { const u = r.at(-1); u && u.o === s.o ? u.l += l : r.push({ o: s.o, l }); } }); r.fuera = a < sg[0].a - .05 || b > sg.at(-1).b + .05; return r;
}
const elegido = () => D?.F[$('maF').value];
function calcula() {
  if (!D) return; const o = elegido(); $('maC').querySelectorAll('[data-x]').forEach(e => e.hidden = !!o); $('maC').querySelectorAll('[data-f]').forEach(e => e.hidden = !o);
  const a = num($('ma_a').value), b = num($('ma_z').value), pk = o && a >= 0 && b >= 0 && a !== b, L = pk ? Math.abs(a - b) : num($('maL').value), q = $('maQ').value; $('maL').disabled = !!pk; $('maD').classList.toggle('cara', q !== 'a');
  for (const x of $('maQ').options) x.disabled = !o && x.value !== 'a'; if (!o && q !== 'a') { $('maQ').value = 'a'; return calcula(); }
  if (o && !o.w) { $('ma2').textContent = '—'; $('maU').textContent = 'Falta la medida de esta sección. Agrégala en Planos.'; dibuja(null); return tramos(o); }
  let R = o ? pk ? parte(o, Math.min(a, b), Math.max(a, b)) : [{ o, l: L }] : [], p; const fuera = R.fuera; R = [...R].sort((x, y) => y.l - x.l);
  if (!o) { const m = num($('maP').value), h = $('maH').value, c = $('maM').value || 'G'; p = m + (h === c ? 0 : h === 'P' ? -3 : 3); }
  const n = rol(L), np = i => i ? 0 : n.n, fin = o && pk ? parte(o, b, b + .01)[0].o : o, ok = (q === 'c' || (L > 0 && L <= 20)), ta = q === 'c' ? 0 : o ? R.reduce((s, r, i) => s + ar(per(r.o), r.l, np(i)), 0) : ar(p, L), c = q === 'a' ? null : cie(fin), tot = ta + (c?.t || 0);
  if (!ok || !(tot > 0)) { $('ma2').textContent = '—'; $('maU').textContent = L > 20 ? 'El avance pasa de 20 m. Revisa los PK.' : 'Revisa el avance o los PK.'; }
  else {
    const tx = (p, l, n) => `${f1(p, 2)} m × ${n ? `(${f1(l, 2)} + ${f1(.3 * n, 2)})` : f1(l, 2)} m${p > 12 ? ', más un empalme' : ''}`, W = [];
    if (q !== 'c') W.push(...(o ? R.map((r, i) => `${R.length > 1 || q !== 'a' ? `<b>${f1(ar(per(r.o), r.l, np(i)))} m² ${CO[modo(r.o)]}:</b> ` : ''}${tx(per(r.o), r.l, np(i))}`) : [tx(p, L, n.n)]), `Rollo: ${rtx(n)} m`);
    if (c) W.push(`<b>${f1(c.t)} m² cierre:</b> ${f1(c.cara)} de cara${c.g ? ' sobre la gradiente' : ''} + ${f1(c.borde)} de borde + ${f1(c.entre)} entre paños`, `Rollo: ${rtx(c.n)} m`);
    if (o?.ap) W.push('Sección aproximada: falta en Planos.'); if (fuera) W.push('Parte del avance está fuera de lo mensurado: usa la sección más cercana.');
    const d = pk && D.G.find(g => g.n === o.n), x = d && [...d.X].find(x => Math.abs(x.a - a * 1000) <= 50 && Math.abs(x.z - b * 1000) <= 50 && x.a != null && x.z != null); if (x && mm(x.p.m_m2) > 0) W.push(`El PF-${nPF(x.p.pf)} declara ${esc(x.p.m_m2)} m².`);
    $('ma2').textContent = f1(tot) + ' m²'; $('maU').innerHTML = W.join('<br>');
  }
  dibuja(q === 'c' ? fin : R[0]?.o); tramos(o);
}
const avi = a => `<div class="mav"><div><b>${esc(a.l)} · ${esc(a.n)}</b><br>PK ${a.a == null ? 'sin anotar' : fmt(a.a)} a ${a.z == null ? 'sin anotar' : fmt(a.z)}. ${esc(a.tx)}</div><button data-a="${D.avisos.indexOf(a)}">Calcular</button></div>`;
function tramos(o) {
  if (!o) return $('maT').innerHTML = ''; const g = D.G.find(g => g.n === o.n), A = D.avisos.filter(a => a.n === o.n), C = Object.fromEntries(Object.entries(MALLAS).map(([k, v]) => [v, k])), pega = L => { const r = []; for (const x of L.sort((x, y) => x[0] - y[0])) { const u = r.at(-1); if (u && u[2] === x[2] && x[0] - u[1] < 1000) u[1] = Math.max(u[1], x[1]); else r.push([...x]); } return r; };
  const Q = pega(D.F.filter(x => x.n === o.n).flatMap(x => x.k.map(k => [...k, x.m]))), Z = pega([...g.X].filter(x => C[x.p.m_inst] && x.a != null && x.z != null && Math.abs(x.a - x.z) > 50).map(x => [Math.min(x.a, x.z), Math.max(x.a, x.z), C[x.p.m_inst]])); let h = '';
  if (Q.length > 1) { const lo = Math.min(...[...Q, ...Z].map(x => x[0])), w = Math.max(...[...Q, ...Z].map(x => x[1])) - lo, bar = L => '<div class="mbar">' + L.map(x => { const p = (x[1] - x[0]) / w * 100; return `<i class="${x[2]}" style="left:${(x[0] - lo) / w * 100}%;width:${p}%">${p > 24 ? CO[x[2]][0].toUpperCase() + CO[x[2]].slice(1) : ''}</i>`; }).join('') + '</div>', d = L => L.map(x => `${fmt(x[0])} a ${fmt(x[1])} ${CO[x[2]]}`).join('; ') + '.';
    h = `<h2>Tramos de ${esc(o.n)}</h2><p>Según la planilla y el plano: ${d(Q)}</p>${bar(Q)}${Z.length ? `<p>Según los PF: ${d(Z)}</p>${bar(Z)}` : ''}`; }
  $('maT').innerHTML = h + A.map(avi).join('');
}
function tablas() {
  const hd = AV.map(v => `<th>${f1(v)} m<small>${rtx(rol(v))}</small></th>`).join('') + '<th class="ci">Cierre</th>', q = nLab($('maB').value), nv = $('maN').value, L = D.F.filter(o => (!q || o.n.includes(q)) && (!nv || o.nv === nv) && (q || !$('maK').checked || o.act)), FK = { G: 'Sobre gradiente', '?': 'A confirmar', '': 'Sin detalle' };
  $('maC0').textContent = L.length === 1 ? '1 fila.' : L.length + ' filas.';
  $('ma_f').innerHTML = `<thead><tr><th class="iz">Frente</th><th class="iz">Sección (m)</th><th class="iz">Malla</th>${hd}</tr></thead><tbody>${L.map(o => `<tr><td class="iz"><button data-i="${D.F.indexOf(o)}">${esc(o.n)}</button>${o.k.length ? `<small>PK ${o.k.map(k => fmt(k[0]) + ' a ' + fmt(k[1])).join('<br>')}</small>` : ''}</td><td class="iz">${nom(o)}<small>${o.ap ? 'Aproximada' : esc(corto(o.plano))}</small></td><td class="iz an">${LAR[modo(o)]}${o.dudaM && !$('maM').value ? '<small>Según los PF: el plano no la trae</small>' : ''}</td>${AV.map(v => `<td>${f1(ar(per(o), v))}</td>`).join('')}<td class="ci">${f1(cie(o).t)}${FK[o.frente] && o.w ? `<small>${FK[o.frente]}</small>` : ''}</td></tr>`).join('') || '<tr><td colspan="13" class="iz">Ningún frente con ese filtro.</td></tr>'}</tbody>`;
  $('ma_s').innerHTML = `<thead><tr><th class="iz">Sección (m)</th><th>Perímetro</th>${hd}</tr></thead><tbody>${S.map(({ o, N }) => `<tr><td class="iz an"><b>${nom(o)}</b><small>${CO[modo(o)][0].toUpperCase() + CO[modo(o)].slice(1)}. ${esc(N.slice(0, 4).join(', '))}${N.length > 4 ? ` y ${N.length - 4} más` : ''}</small></td><td>${f1(per(o), 2)}</td>${AV.map(v => `<td>${f1(ar(per(o), v))}</td>`).join('')}<td class="ci">${f1(cie({ ...o, frente: 'P' }).t)}</td></tr>`).join('')}</tbody>`;
  const X = S.filter(s => s.d.length > 9).map(s => ({ s, t: ar(per(s.o), 3.5) / 3.5, d: s.d[s.d.length >> 1] })), mx = Math.max(1, ...X.flatMap(x => [x.t, x.d]));
  $('maDe').innerHTML = X.map(({ s, t, d }) => `<div><b>${nom(s.o)}</b> ${CO[s.o.m]} · ${s.d.length} PF<p><i style="width:${t / mx * 55}%"></i>Teórico ${f1(t)} m²/m</p><p class="d"><i style="width:${d / mx * 55}%"></i>Declarado ${f1(d)} m²/m</p></div>`).join('') || '<p class="nota">Aparece cuando hay al menos 10 PF completados de una sección.</p>';
}
function avisos() {
  const de = (t, h, n = '') => { const L = D.avisos.filter(a => a.t === t); return L.length ? `<h3 style="margin-top:18px">${h}</h3>${n ? `<p class="nota">${n}</p>` : ''}${L.map(avi).join('')}` : ''; };
  $('mt1').textContent = `Avisos (${D.avisos.length})`;
  $('mp1').innerHTML = (de('no', 'PF en curso que no calzan') + de('ci', 'Término de labor sin PF de cierre', 'Solo frontones, donde la labor queda ciega.') + de('sin', 'Avances con mensura y sin PF', 'Pueden estar en papel o con otro nombre.') || '<p>No hay avisos.</p>') + (T ? '' : '<p class="nota" style="margin-top:14px">Carga la planilla de tronaduras para comparar también con las mensuras.</p>');
}
function arma(sel) { // junta todo de nuevo; conserva el frente elegido
  D = frentes(T?.L, PF.todos(), PF.tabla()); const n = sel ?? elegidoN, M = new Map();
  for (const o of D.F.filter(o => o.w && !o.ap)) { const k = [o.w, o.h, o.m].join('|'); if (!M.has(k)) M.set(k, { o, N: [], d: [] }); const s = M.get(k); if (!s.N.includes(o.n)) s.N.push(o.n);
    for (const x of D.G.find(g => g.n === o.n).X) { const l = Math.abs(x.a - x.z) / 1000, m = mm(x.p.m_m2) / 1000, c = (Math.min(x.a, x.z) + Math.max(x.a, x.z)) / 2; if (x.a != null && x.z != null && cerrado(x.p) && l >= 1 && m > 0 && x.p.m_inst === MALLAS[o.m] && (!o.k.length || o.k.some(k => c >= k[0] && c <= k[1]))) s.d.push(m / l); } }
  S = [...M.values()].sort((a, b) => a.o.w - b.o.w || a.o.h - b.o.h); S.forEach(s => s.d.sort((a, b) => a - b));
  $('maF').innerHTML = D.F.map((o, i) => `<option value="${i}">${esc(o.n)} · ${nom(o)}, ${CO[o.m]}</option>`).join('') + '<option value="x">Otro: escribo mi perímetro</option>'; const i = D.F.findIndex(o => o.n === n), j = i < 0 ? D.F.findIndex(o => o.act && o.w) : i; $('maF').value = j < 0 ? D.F.length ? 0 : 'x' : j;
  const v = $('maN').value; $('maN').innerHTML = '<option value="">Todos</option>' + [...new Set(D.F.map(o => o.nv).filter(Boolean))].sort().map(x => `<option>${esc(x)}</option>`).join(''); $('maN').value = v; if ($('maN').selectedIndex < 0) $('maN').value = '';
  const A = [...new Set(D.F.filter(o => o.ap).map(o => `${o.n}: ${nom(o)}`))]; $('maAp').innerHTML = A.length ? `<p>Su sección no está en Planos para esa labor. Se usó una parecida.</p><ul class="pasos">${A.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : '<p>Ninguna.</p>';
  $('maE').textContent = T ? `Planilla: ${T.nombre}. Trae ${T.L.length} tronaduras, hasta el ${T.hasta}.` : 'Con la planilla de tronaduras aparecen los tramos de cada frente y los avisos de mensura. Sin ella, se usan los PF y los planos.';
  calcula(); tablas(); avisos();
}
let elegidoN = '';
const cambio = () => { const o = elegido(); elegidoN = o?.n || ''; $('ma_a').value = $('ma_z').value = ''; calcula(); }, todo = () => { calcula(); tablas(); };
$('maF').addEventListener('input', cambio); for (const i of ['ma_a', 'ma_z', 'maP', 'maH', 'maL', 'maQ']) $(i).addEventListener('input', calcula); for (const i of ['maR', 'maM']) $(i).addEventListener('input', todo); for (const i of ['maB', 'maN', 'maK']) $(i).addEventListener('input', tablas);
$('s-malla').addEventListener('click', e => {
  const t = e.target.closest('button'); if (!t) return;
  if (t.role === 'tab' || t.id.startsWith('mt')) { for (let i = 0; i < 4; i++) { $('mt' + i).setAttribute('aria-selected', t.id === 'mt' + i); $('mp' + i).hidden = t.id !== 'mt' + i; } return; }
  if (t.dataset.i) { $('maF').value = t.dataset.i; cambio(); return scrollTo({ top: $('maC').getBoundingClientRect().top + scrollY - 12 }); }
  if (t.dataset.a) { const a = D.avisos[t.dataset.a]; $('maF').value = D.F.findIndex(o => o.n === a.n); cambio(); $('maQ').value = a.t === 'ci' ? 'c' : 'a'; if (a.a != null) $('ma_a').value = fmt(a.a); if (a.z != null) $('ma_z').value = fmt(a.z); calcula(); scrollTo({ top: $('maC').getBoundingClientRect().top + scrollY - 12 }); }
});
$('maX').onchange = async e => {
  const a = e.target.files[0]; e.target.value = ''; if (!a) return; $('maE').textContent = 'Leyendo la planilla…';
  try { const L = await leeTron(await a.arrayBuffer()); if (!L) return $('maE').textContent = 'No se encontró la hoja con DESARROLLO, SECCION, PK INICIAL y PK FRENTE.';
    const u = Math.max(...L.map(x => x.ton || 0)), d = serieF(u), K = ['nv', 'mb', 'des', 'sec', 'a', 'z', 'ton', 'men', 'obs'], doc = { nombre: a.name, hasta: [d.getDate(), d.getMonth() + 1].map(x => String(x).padStart(2, '0')).join('-') + '-' + d.getFullYear(), filas: JSON.stringify(L.map(x => K.map(k => x[k]))) };
    T = { ...doc, L }; arma(); await PF.ajuste.pon('tronaduras', doc); const g = await PF.ajuste.lee('tronaduras'); if (g?.filas !== doc.filas) $('maE').textContent += ' No se pudo guardar: tendrás que cargarla otra vez.';
  } catch { $('maE').textContent = 'No se pudo leer. Debe ser el Excel de tronaduras, en .xlsx.'; }
};
window.pintaMalla = async () => {
  if (!PF.listo()) { $('ma2').textContent = '…'; return; }
  if (!leida) { leida = true; const g = await PF.ajuste.lee('tronaduras'); if (g?.filas) { const K = ['nv', 'mb', 'des', 'sec', 'a', 'z', 'ton', 'men', 'obs']; T = { ...g, L: JSON.parse(g.filas).map(v => Object.fromEntries(K.map((k, i) => [k, v[i]]))) }; } }
  const c = PF.todos().length + '|' + PF.tFecha() + '|' + JSON.stringify(PF.tabla()).length + '|' + PF.lista().map(p => p.guardado || 0).reduce((a, b) => a + b, 0); if (c !== clave || !D) { clave = c; arma(); }
};
if (location.hash === '#malla') pintaMalla(); // app.js pudo terminar de cargar antes que este archivo
}
