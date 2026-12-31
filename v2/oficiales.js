/* Lee el Excel de DT oficiales tal como sale de SIC3PRO y lo deja listo para la app.
   Recibe las filas ya leídas (SheetJS, header: 1, raw) y los ejes de los planos. Los nombres de labor se resuelven en v2/plano.js. */
const Oficiales = (() => {
  const { limpia, llano, labor } = PLANOS;
  /* las fechas llegan como número de Excel; algunas vienen un minuto antes de medianoche */
  const fecha = v => { if (typeof v === 'number' && v > 30000 && v < 80000) return new Date(Math.floor(v + 1 / 1440) * 864e5 - 2209161600000).toISOString().slice(0, 10); const m = /^(\d{1,2})[-/](\d{1,2})[-/](\d{4})/.exec(String(v || '').trim()); return m ? `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : ''; };
  const parada = t => { const m = /PARADAS?\s*N?\s*[°ºO]?\s*0*(\d+)/i.exec(t); return m ? +m[1] : null; };
  const pkDe = t => { const m = /(?:^|[^A-Za-z0-9_])PK\.?\s*(?:APROX\.?|APROXIMADO)?\s*:?\s*(\d+(?:[.,]\d+)?)/i.exec(t); return m ? parseFloat(m[1].replace(',', '.')) : null; };
  const COL = { n: ['PUNCH'], ubic: ['UBIC'], desc: ['DESCRIPCION'], est: ['ESTADO'], fe: ['EMISION'], fc: ['COMP CIERRE'], fr: ['REAL CIERRE'], rc: ['RESP CIERRE'], resp: ['RESP CONSTRUCCION'], orig: ['ORIGINADOR'], sub: ['SUBSISTEMA'], id: ['ID EXTERNO'], wbs: ['WBS'], area: ['AREA'], suba: ['SUBAREA'], sis: ['SISTEMA'], pri: ['PRIO'], ing: ['ING SISTEMA'] };
  function ponPk(L, GEO) {
    /* dónde se dibuja: el PK escrito; si no, el inicio de la misma revisión más 1,2 m por parada */
    const G = {}; L.forEach(q => { const p = parada(q.d), k = pkDe(q.d); if (p && k != null) (G[q.eje + q.fe] = G[q.eje + q.fe] || []).push(k - p * 1.2); });
    L.forEach(q => { if (!q.nv) return; const E = GEO[q.nv].e[q.eje], u = E[E.length - 1][0], p = parada(q.d), k = pkDe(q.d), g = G[q.eje + q.fe]; let x = null; if (k != null && k <= u + 3) x = k; else if (p != null && g) { const s = g.slice().sort((m, n) => m - n), c = s.length >> 1; x = (s.length % 2 ? s[c] : (s[c - 1] + s[c]) / 2) + p * 1.2; } else if (p != null && /^(FR|TRASVASIJE|GALERIA EST\. [NSE]|ACCESO)/.test(q.eje)) x = p * 1.2; if (x != null) q.pk = Math.round(Math.max(E[0][0], Math.min(u, x)) * 10) / 10; });
  }
  /* si el nombre viene corto ("C-43"), decide su subsistema: vale solo si calza con una labor del plano */
  const porSub = (ubic, sub, GEO) => { const c = (/^\d{6}F-\d\d-\d\d/.exec(sub) || [''])[0], u = llano(ubic.split('/')[0]); if (!c || !/\d/.test(u)) return ''; const L = Object.values(GEO).flatMap(g => Object.keys(g.s || {}).filter(l => g.s[l].startsWith(c) && llano(l).startsWith(u + ' '))); return L.length === 1 ? L[0] : ''; };
  function lee(F, GEO) {
    const h = F.findIndex(r => r && r.some(c => /^UBIC/.test(llano(c))) && r.some(c => /^DESCRIPCION/.test(llano(c)))); if (h < 0) throw new Error('Ese Excel no trae las columnas Ubic. y Descripción del reporte de SIC3PRO.');
    const a = F[h], doble = F[h + 1] && !F[h + 1].some(c => typeof c === 'number'), b = doble ? F[h + 1] : [], T = Array.from({ length: Math.max(a.length, b.length) }, (_, i) => llano((a[i] || '') + ' ' + (b[i] || '')));
    if (T.some(t => /CODIGO CAMINATA|PK INICIAL/.test(t))) throw new Error('Ese es el Excel de DT internos. Aquí va el de los oficiales.');
    const C = {}; for (const k in COL) C[k] = /^(area|sis|suba|sub|wbs)$/.test(k) ? T.findIndex(t => COL[k].includes(t)) : T.findIndex(t => COL[k].some(x => t.includes(x))); const no = ['n', 'desc', 'est', 'fe'].filter(k => C[k] < 0); if (no.length) throw new Error('Falta la columna ' + no.map(k => ({ n: 'N° Punch', desc: 'Descripción', est: 'Estado', fe: 'Fecha Emisión' })[k]).join(' y ') + '.');
    const v = (r, k) => C[k] < 0 ? '' : r[C[k]], ejes = {}; for (const z in GEO) for (const l in GEO[z].e) ejes[l] = z;
    const L = []; for (const r of F.slice(h + (doble ? 2 : 1))) { const n = limpia(v(r || [], 'n')).replace(/\.0$/, ''), d = limpia(v(r || [], 'desc')); if (!n || !d) continue; const ubic = limpia(v(r, 'ubic')), eje = labor(ubic, ejes) || porSub(ubic, limpia(v(r, 'sub')), GEO), est = llano(v(r, 'est')); L.push({ n, d, ubic, eje: eje || ubic, nv: ejes[eje] || '', fe: fecha(v(r, 'fe')), fc: fecha(v(r, 'fc')), fr: fecha(v(r, 'fr')), rc: limpia(v(r, 'rc')), ce: /^CERRAD/.test(est) ? 1 : 0, pk: null, id: limpia(v(r, 'id')), wbs: limpia(v(r, 'wbs')), area: limpia(v(r, 'area')), suba: limpia(v(r, 'suba')), sis: limpia(v(r, 'sis')), sub: limpia(v(r, 'sub')), pri: limpia(v(r, 'pri')), orig: limpia(v(r, 'orig')), ing: limpia(v(r, 'ing')), resp: limpia(v(r, 'resp')) }); }
    if (!L.length) throw new Error('No encontré ningún DT en ese Excel.');
    ponPk(L, GEO);
    const rep = F.slice(0, h).flat().map(c => /Fecha\s*:\s*(\d{2}-\d{2}-\d{4})/.exec(String(c || ''))).find(Boolean), vis = new Set(), dup = L.filter(q => vis.has(q.n) || !vis.add(q.n)).map(q => q.n);
    return { L: L.filter((q, i) => L.findIndex(z => z.n === q.n) === i), dup, reporte: rep ? rep[1] : '' };
  }
  /* base: lo que tiene la app. aqui(q) dice si lo cerramos nosotros con un informe */
  function compara(base, N, aqui) { const B = new Map(base.map(q => [q.n, q])), M = new Map(N.map(q => [q.n, q])), r = { nuevos: [], cerro: [], firmados: [], reabre: [], faltan: [], sinLabor: N.filter(q => !q.nv) };
    N.forEach(q => { const o = B.get(q.n); if (!o) r.nuevos.push(q); else if (!q.ce && aqui(o)) r.firmados.push(q); else if (q.ce && !o.ce) r.cerro.push(q); else if (!q.ce && o.ce) r.reabre.push(q); }); r.faltan = base.filter(q => !M.has(q.n)); return r; }
  return { lee, compara, ponPk, parada, pkDe, fecha };
})();
