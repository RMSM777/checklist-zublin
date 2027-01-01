/* ======================================================================
   v2/plano-lee.js — del DWG de Topografía al plano de la app (31-12-2026)

   Recibe lo que entrega lector-dwg/lector.js y el plano vigente, y devuelve
   el plano nuevo más la lista de lo que cambió. No guarda nada: eso lo
   decide la persona en "Cargar plano".

   Cada labor es un eje [PK, x, y] en metros. La labor se reconoce porque su
   PK cae en el mismo lugar que en el plano vigente; lo que no calza con
   ninguna se propone como labor nueva y una persona le pone nombre.
   ====================================================================== */
const PlanoLee = (() => {
  /* por nivel: recuadro con el que abre la vista, en coordenadas del plano. El dibujo llega completo, con sus colores, desde el lector */
  const NIVEL = { H: { box: [3040, 4530, 4062, 4826] }, E: { box: [3040, 4280, 3912, 4796] }, I: { box: [3046, 4470, 3700, 4786] }, A: { box: [3070, 4335, 3835, 4790] }, P: { box: [3034, 4530, 4096, 5000] } };
  const NOMBRE = [['P', /PRODUCC/], ['H', /HUNDIM/], ['I', /INYECC/], ['E', /EXTRACC/], ['A', /ACARREO/]];
  const llano = t => String(t || '').toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const nivelDe = archivo => { const u = llano(archivo), n = NOMBRE.find(x => x[1].test(u)); return n ? n[0] : ''; };
  const fechaDe = archivo => { const m = /(\d{1,2})[-_. ](\d{1,2})[-_. ](20\d\d)/.exec(archivo); return m ? `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : ''; };
  const limpia = s => String(s || '').replace(/\\[fpHWCQT][^;]*;/g, '').replace(/\\P/g, ' ').replace(/[{}]/g, '').replace(/\\[LlOoKk]/g, '').trim();
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]), r1 = v => Math.round(v * 10) / 10, r2 = v => Math.round(v * 100) / 100;

  /* quita puntos que no cambian la forma */
  function aliviana(P, t) { if (P.length < 3) return P.slice(); const k = new Uint8Array(P.length); k[0] = k[P.length - 1] = 1; const pila = [[0, P.length - 1]];
    while (pila.length) { const [i, j] = pila.pop(), a = P[i], b = P[j], dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy); let m = 0, q = 0; for (let n = i + 1; n < j; n++) { const p = P[n], d = L ? Math.abs((p[0] - a[0]) * dy - (p[1] - a[1]) * dx) / L : dist(p, a); if (d > m) { m = d; q = n; } } if (m > t) { k[q] = 1; pila.push([i, q], [q, j]); } }
    return P.filter((_, i) => k[i]); }

  /* PK y distancia de un punto a un eje; deja prolongarlo un poco por sus puntas */
  function proyecta(e, x, y, extra) { let m = null; for (let i = 1; i < e.length; i++) { const a = e[i - 1], b = e[i], dx = b[1] - a[1], dy = b[2] - a[2], L = dx * dx + dy * dy; if (!L) continue; const l = Math.sqrt(L), mas = (extra == null ? 6 : extra) / l; let t = ((x - a[1]) * dx + (y - a[2]) * dy) / L; t = Math.max(i === 1 ? -mas : 0, Math.min(i === e.length - 1 ? 1 + mas : 1, t)); const D = Math.hypot(x - a[1] - t * dx, y - a[2] - t * dy); if (!m || D < m[0]) m = [D, a[0] + t * (b[0] - a[0])]; } return m; }

  /* rótulos de PK consecutivos y en línea: cada cadena es un tramo de labor */
  function cadenas(ents) { const V = new Map();
    ents.forEach(e => { if (e.t !== 'T' || !/^(\+ PK|01 Alineación|PK|0|03\.-CG_ALINEAMIENTO TEXTO)$/.test(e.l) || e.x < 2900) return; const s = limpia(e.s).replace(/^(PT|PK|Pk)\s*/, ''); if (/^\d+(\.\d+)?$/.test(s)) { const p = [parseFloat(s), r2(e.x), r2(e.y), e.l]; V.set(p.join('|'), p); } });
    const P = [...V.values()].sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]), C = [];
    P.forEach(p => { let m = null; for (const c of C) { const u = c[c.length - 1], dv = p[0] - u[0]; if (!(dv > 0 && dv <= 6) || u[3] !== p[3]) continue; const D = Math.hypot(p[1] - u[1], p[2] - u[2]); if (Math.abs(D - dv) > Math.max(.35, .12 * dv)) continue;
        if (c.length > 2) { const w = c[c.length - 3], ax = u[1] - w[1], ay = u[2] - w[2], bx = p[1] - u[1], by = p[2] - u[2]; if ((ax * bx + ay * by) / ((Math.hypot(ax, ay) * Math.hypot(bx, by)) || 1) < .8) continue; } if (!m || D < m[0]) m = [D, c]; } if (m) m[1].push(p); else C.push([p]); });
    /* el rótulo va 0,6 m a un lado del eje */
    return C.filter(c => c.length >= 3).map(c => c.map((q, j) => { const a = c[Math.max(0, j - 2)], b = c[Math.min(c.length - 1, j + 2)], dx = b[1] - a[1], dy = b[2] - a[2], m = Math.hypot(dx, dy) || 1; return [q[0], q[1] - dy / m * .6, q[2] + dx / m * .6]; })); }

  function tronaduras(ents) { return ents.filter(e => e.t === 'M').map(e => { const s = limpia(e.s), m = /PK[\s:\-]*(\d+(?:[.,]\d+)?)\s*$/i.exec(s), f = /TRONADURA:\s*(\d\d)-(\d\d)-(\d{4})/.exec(s); return { pk: m ? parseFloat(m[1].replace(',', '.')) : null, x: e.x, y: e.y, f: f ? `${f[3]}-${f[2]}-${f[1]}` : '' }; }).filter(t => t.f && t.x != null); }

  const largo = e => e[e.length - 1][0] - e[0][0];
  /* alarga un eje con puntos que siguen después (o antes) de sus puntas, sin tocar lo que ya estaba */
  function alarga(e, P) { const a = e[0][0], b = e[e.length - 1][0], sube = P.filter(p => p[0] > b + .25), baja = P.filter(p => p[0] < a - .25), al = L => aliviana(L.map(p => [p[1], p[2], p[0]]), .18).map(p => [r2(p[2]), r1(p[0]), r1(p[1])]);
    let n = e.slice(); if (sube.length) { const L = [e[e.length - 1], ...sube]; n = n.concat(al(L).slice(1)); } if (baja.length) { const L = [...baja, e[0]]; n = al(L).slice(0, -1).concat(n); } return n; }

  function arma(ents, nivel, prev, dib) {
    const N = NIVEL[nivel], C = cadenas(ents), T = tronaduras(ents), avisos = [], E = {}, visto = new Set(), sueltas = [];
    if (!N) throw new Error('No reconozco de qué nivel es ese plano.');
    const [ox, oy] = prev && prev.o ? prev.o : [N.box[0], N.box[3]], rel = (x, y) => [x - ox, oy - y];
    const base = prev ? prev.e : {}; Object.keys(base).forEach(l => { E[l] = base[l].map(p => p.slice()); });
    /* 1) labores conocidas */
    C.forEach(c => { const P = c.map(p => [p[0], ...rel(p[1], p[2])]); let m = null; for (const l in base) { let n = 0, D = 0; P.forEach(p => { const z = proyecta(base[l], p[1], p[2]); if (z && z[0] < 2.2 && Math.abs(z[1] - p[0]) < 1.1) { n++; D += z[0]; } }); if (n >= 2 && (!m || n > m.n || n === m.n && D < m.D)) m = { l, n, D }; }
      if (m) { visto.add(m.l); (sueltas[m.l] = sueltas[m.l] || []).push(P); } else sueltas.push(P); });
    for (const l in base) (sueltas[l] || []).sort((x, y) => x[0][0] - y[0][0]).forEach(P => { E[l] = alarga(E[l], P); });
    /* 2) tramos que no calzan con ninguna: candidatos a labor nueva; se juntan los que siguen uno al otro */
    let L = [...sueltas].sort((a, b) => a[0][0] - b[0][0]); const nuevas = [];
    L.forEach(P => { const u = nuevas.find(n => { const z = n[n.length - 1], d = P[0][0] - z[0]; return d > 0 && d < 25 && Math.abs(Math.hypot(P[0][1] - z[1], P[0][2] - z[2]) - d) < Math.max(1.2, d * .12); }); if (u) u.push(...P); else { const rep = nuevas.some(n => { const e = n.map(p => [p[0], p[1], p[2]]); return P.filter(p => { const z = proyecta(e, p[1], p[2], 1); return z && z[0] < 2.2 && Math.abs(z[1] - p[0]) < 1.1; }).length > P.length * .6; }); if (!rep) nuevas.push(P.slice()); } });
    const X = nuevas.map(P => aliviana(P.map(p => [p[1], p[2], p[0]]), .18).map(p => [r2(p[2]), r1(p[0]), r1(p[1])])).filter(e => largo(e) >= 2);
    /* 3) las tronaduras fechadas llevan el eje hasta la frente, aunque falte el rótulo */
    const av = {}, sobra = [], con = T.filter(t => t.pk != null).map(t => ({ ...t, r: rel(t.x, t.y) })).sort((a, b) => a.pk - b.pk), ejes = () => [...Object.keys(E).map(l => [l, E[l]]), ...X.map((e, i) => ['*' + i, e])];
    con.forEach(t => { let m = null; for (const [l, e] of ejes()) { const z = proyecta(e, t.r[0], t.r[1], 14); if (z && z[0] < 6 && Math.abs(z[1] - t.pk) < 1.6 && (!m || Math.abs(z[1] - t.pk) + z[0] * .2 < m.v)) m = { l, v: Math.abs(z[1] - t.pk) + z[0] * .2, e }; }
      if (!m) { sobra.push(t); return; } (av[m.l] = av[m.l] || []).push([t.pk, t.f]); const e = m.e, a = e[e.length - 2], b = e[e.length - 1]; if (t.pk > b[0] + .3) { const k = (t.pk - b[0]) / (b[0] - a[0]), p = [r2(t.pk), r1(b[1] + (b[1] - a[1]) * k), r1(b[2] + (b[2] - a[2]) * k)]; if (b[0] - a[0] > 1.5 || e.length < 3) e[e.length - 1] = [p[0], p[1], p[2]]; else e.push(p); } });
    /* la tronadura recién hecha todavía no trae PK (falta el levantamiento): se lo da su lugar sobre el eje */
    let sinPk = 0; T.filter(t => t.pk == null).forEach(t => { const q = rel(t.x, t.y); let m = null; for (const l in E) { const z = proyecta(E[l], q[0], q[1], 8); if (z && z[0] < 1.5 && (!m || z[0] < m.d)) m = { l, d: z[0], pk: r2(z[1]) }; } if (!m) return; sinPk++; (av[m.l] = av[m.l] || []).push([m.pk, t.f]); const e = E[m.l], a = e[e.length - 2], b = e[e.length - 1]; if (m.pk > b[0] + .3) { const p = [m.pk, r1(q[0]), r1(q[1])]; if (b[0] - a[0] > 1.5 || e.length < 3) e[e.length - 1] = p; else e.push(p); } });
    /* 4) frentes que solo tienen tronaduras */
    while (sobra.length) { const t = sobra.shift(), G = [t]; for (let i = 0; i < sobra.length; i++) { const s = sobra[i], u = G[G.length - 1], d = Math.abs(s.pk - u.pk); if (d > .5 && d < 12 && Math.abs(Math.hypot(s.r[0] - u.r[0], s.r[1] - u.r[1]) - d) < Math.max(1, d * .2)) { G.push(s); sobra.splice(i--, 1); } }
      if (G.length < 2) continue; const a = G[0], b = G[G.length - 1], k = b.pk - a.pk, ux = (b.r[0] - a.r[0]) / k, uy = (b.r[1] - a.r[1]) / k, d0 = a.pk < 12 ? 0 : a.pk; X.push([[r2(d0), r1(a.r[0] - ux * (a.pk - d0)), r1(a.r[1] - uy * (a.pk - d0))], [r2(b.pk), r1(b.r[0]), r1(b.r[1])]]); av['*' + (X.length - 1)] = G.map(g => [g.pk, g.f]); }

    /* 5) rótulos y dibujo */
    const caja = [N.box[0], N.box[1], N.box[2], N.box[3]]; [...Object.values(E), ...X].forEach(e => e.forEach(p => { const x = p[1] + ox, y = oy - p[2]; if (x < caja[0] - 400 || x > caja[2] + 400 || y < caja[1] - 400 || y > caja[3] + 400) return; caja[0] = Math.min(caja[0], x - 15); caja[1] = Math.min(caja[1], y - 15); caja[2] = Math.max(caja[2], x + 15); caja[3] = Math.max(caja[3], y + 15); }));
    const dentro = (x, y) => x >= caja[0] - 2 && x <= caja[2] + 2 && y >= caja[1] - 2 && y <= caja[3] + 2, R = p => { const q = rel(p[0], p[1]); return [r1(q[0]), r1(q[1])]; };
    /* el dibujo viene desde la esquina de la lámina: aquí se anota dónde queda esa esquina */
    const g = dib && dib.d.length ? { o: [r2(dib.v[0] - ox), r2(oy - dib.v[3])], v: [r1(dib.v[2] - dib.v[0]), r1(dib.v[3] - dib.v[1])], d: dib.d, x: dib.x } : null; if (!g) avisos.push('No pude leer el dibujo de este plano: quedarían solo los ejes de las labores.');
    const rot = []; ents.forEach(e => { if (e.t !== 'T' || !(/TEXTOS/.test(e.l) || e.l === 'Defpoints' && e.k === 'MTEXT' || nivel === 'P' && e.l === '+ PLANTA')) return; if (!dentro(e.x, e.y)) return; const t = limpia(e.s).replace(/\s{2,}.*/, '').replace(/CALLE /, '').replace(/Ò/g, 'Ó'); if (!t || t.length > 42 || /%|NUEVA LABOR|CONEXION|CAMBIO|PUNTO|^[EN] =|MBN5152|ROTURA|LEVANTAMIENTO|TRONADURA|INICIO TRAB|^M-\d+$|10 %|SEU-ZUBLIN/i.test(t)) return; rot.push([t, ...R([e.x, e.y]), r2(e.r || 0)]); });

    /* 6) qué cambió. El eje suele venir rotulado más allá de la frente, así que el avance se mide con las tronaduras que antes no estaban */
    const avanzan = [], quietas = [], faltan = [], va = (prev && prev.a) || {}, hayT = Object.keys(va).length > 0;
    /* misma fecha y la de antes ya no está: Topografía corrigió su PK, no es una tronadura nueva */
    const movida = (A, B, t) => A.some(a => a[1] === t[1] && Math.abs(a[0] - t[0]) < 3 && !B.some(b => b[1] === a[1] && Math.abs(b[0] - a[0]) < .3));
    const porTron = l => { const A = va[l] || [], B = av[l] || [], N3 = B.filter(t => !A.some(a => Math.abs(a[0] - t[0]) < 1.6 && Math.abs(new Date(a[1]) - new Date(t[1])) < 5 * 864e5) && !movida(A, B, t)); if (!hayT || !A.length || !N3.length) return [0]; const p = A.map(a => a[0]), q = N3.map(a => a[0]), m = Math.max(0, Math.max(...q) - Math.max(...p)) + Math.max(0, Math.min(...p) - Math.min(...q)); const lejos = x => Math.min(...p.map(y => Math.abs(x - y))), f = q.slice().sort((x, y) => lejos(y) - lejos(x))[0]; return [m || lejos(f), f]; };
    for (const l in base) { const k = porTron(l), m = Math.max(largo(E[l]) - largo(base[l]), k[0]); if (m > .3) avanzan.push({ l, m: r2(m), a: base[l][base[l].length - 1][0], b: k[0] ? k[1] : E[l][E[l].length - 1][0] }); else quietas.push(l); if (!visto.has(l) && !av[l]) faltan.push(l); }
    const sirve = t => /[A-Z]/.test(t) && /\d/.test(t) && !/REV|AMPL|SECTOR/i.test(t) || /GALER|RAMPA|ACCESO|TRASVAS|BODEGA|SALA/i.test(t);
    const N2 = X.map((e, i) => { const z = rot.filter(t => sirve(t[0])).map(t => [proyecta(e, t[1], t[2], 4)[0], t[0]]).filter(q => q[0] < 25).sort((p, q) => p[0] - q[0]); const L3 = [...new Set(z.map(q => q[1]))].filter(t => !E[t]).slice(0, 4), f = (av['*' + i] || []).map(q => q[1]).sort(); return { id: '*' + i, e, a: e[0][0], b: e[e.length - 1][0], m: r2(largo(e)), nombres: L3, desde: f[0] || '', hasta: f[f.length - 1] || '' }; }).sort((p, q) => q.m - p.m);
    if (prev) { const n = q => q ? q.d.reduce((s, k) => s + k.n, 0) : 0, antes = n(prev.g); if (antes && n(g) < antes * .6) avisos.push('Este plano trae mucho menos dibujo que el vigente. Revisa que sea el archivo correcto.'); const k = Object.keys(base).length; if (k > 4 && visto.size < k * .4) avisos.push('Pocas labores calzan con el plano vigente. Puede ser de otro nivel.'); }
    const ult = T.map(t => t.f).sort().pop() || '';
    Object.keys(av).forEach(l => av[l].sort((p, q) => p[1] < q[1] ? -1 : p[1] > q[1] ? 1 : p[0] - q[0]));
    const geo = { n: nivel, o: [ox, oy], q: [r1(caja[0] - ox), r1(oy - caja[3])], w: r1(caja[2] - ox), h: r1(oy - caja[1]), g, t: rot, e: E, a: av, s: prev ? { ...(prev.s || {}) } : {} };
    return { geo, cambios: { avanzan: avanzan.sort((p, q) => q.m - p.m), nuevas: N2, quietas: quietas.length, faltan, avisos, ultima: ult, cadenas: C.length, tron: con.length, sinPk, sinLabor: sobra.length } };
  }
  /* pone los nombres elegidos; las que se dejan sin nombre no entran */
  function nombra(geo, nuevas, nombres) { const g = { ...geo, e: { ...geo.e }, a: { ...geo.a }, s: { ...geo.s } }; nuevas.forEach(n => { const x = nombres[n.id] || {}, l = String(x.l || '').trim().toUpperCase(), a = g.a[n.id]; delete g.a[n.id]; if (!l) return; if (g.e[l]) { /* es la misma labor con un tramo suelto */ g.e[l] = alarga(g.e[l], n.e); if (a) g.a[l] = (g.a[l] || []).concat(a); } else { g.e[l] = n.e; if (a) g.a[l] = a; } if (x.s) g.s[l] = x.s; }); return g; }
  /* a qué nivel se parece, por cuántas labores calzan */
  function parecido(ents, planos) { const C = cadenas(ents), r = {}; for (const k in planos) { const g = planos[k]; r[k] = C.filter(c => Object.values(g.e).some(e => c.filter(p => { const z = proyecta(e, p[1] - g.o[0], g.o[1] - p[2]); return z && z[0] < 2.2 && Math.abs(z[1] - p[0]) < 1.1; }).length >= Math.min(3, c.length))).length; } return { r, n: C.length }; }
  return { arma, nombra, nivelDe, fechaDe, parecido, proyecta, cadenas, NIVEL };
})();
if (typeof module !== 'undefined') module.exports = PlanoLee;
