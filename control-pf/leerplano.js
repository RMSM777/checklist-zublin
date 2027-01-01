// Lee un plano PDF en el navegador: texto con su posición, timbres y recortes. Sin IA y sin enviar el archivo a ninguna parte.
const LP = (() => {
  const sin = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[´`’]/g, "'").replace(/\s+/g, ' ').trim();
  const KEY = [['n', /^(N.{0,3} )?PERNOS POR PARADA/], ['ep', /^ESPACIAMIENTO/], ['l', /^(LONGITUD|LARGO) (DE )?PERNO/], ['cap', /^(\d ?(E?RA|DA)\.? ?CAPA|SHOTCRETE)/], ['malla', /^MALLA(?! *:)(?! MFI)/], ['perno', /^PERNO( |$)(?!HELICOIDAL)/], ['x', /^(TRAZA|LECHADA|RESINA|PLANCHUELA|TUERCA)/]];
  function lineas(it) { const L = []; for (const [s, x, y, w, a] of [...it].filter(q => Math.abs(q[4]) < .05).sort((p, q) => Math.abs(p[2] - q[2]) < 2.2 ? p[1] - q[1] : p[2] - q[2])) { let u; for (let i = L.length - 1; i >= 0 && !u; i--) { const q = L[i]; if (Math.abs(q.y - y) < 2.2 && x - (q.x + q.w) < 6 && x - (q.x + q.w) > -3) u = q; } if (u) { u.s += (x - (u.x + u.w) > 1 ? ' ' : '') + s; u.w = x + w - u.x; } else L.push({ s, x, y, w }); } L.forEach(q => q.t = sin(q.s)); return L; }
  const metros = t => { const m = /(\d)[.,](\d+)\s*M/.exec(t || ''); return m ? +(m[1] + '.' + m[2]) : null; };
  // conocidas: medidas terminadas ya guardadas [ancho, alto, muro]
  function secciones(it, e, conocidas) {
    const L = lineas(it), K = L.map(q => ({ ...q, k: (KEY.find(k => k[1].test(q.t)) || [])[0] })).filter(q => q.k), B = [];
    const N = it.flatMap(q => /^\(?\d[.,]\d\d?\)?$/.test(q[0]) ? [{ v: Math.round(parseFloat(q[0].replace(/[()]/g, '').replace(',', '.')) * 100), x: q[1], y: q[2] }] : []);
    for (const q of K.filter(q => q.k === 'n')) {
      const col = K.filter(v => Math.abs(v.x - q.x) < 6 * e && v.y >= q.y - 1 && v.y - q.y < 230 * e).sort((a, b) => a.y - b.y), sig = col.find(v => v !== q && v.k === 'n'), C = col.filter(v => !sig || v.y < sig.y);
      const val = v => (L.filter(c => c !== v && c.x > v.x + v.w - 12 * e && Math.abs(c.y - v.y) < 7 * e && c.x - v.x < 330 * e && !K.some(k => k.x === c.x && k.y === c.y)).sort((a, b) => Math.abs(a.y - v.y) + a.x / 40 - Math.abs(b.y - v.y) - b.x / 40)[0] || {}).t || '';
      const vn = val(q), nn = vn.replace(/\(VER.*$/, '').match(/\d+/g) || [], b = { x: q.x, y: q.y, y1: C[C.length - 1].y, n: +nn[0] || null, duda: nn.length > 1 ? vn : '', nn: nn.map(Number), l: [], malla: '', mt: '', cap: [], fibra: false, gra: '' };
      for (const v of C) { const a = val(v); if (v.k === 'l') { const l = metros(a); if (l) b.l.push(l); } if (v.k === 'perno' && /FIBRA/.test(v.t + a) && !/LECHADA/.test(a)) b.fibra = true; if (v.k === 'malla') b.mt = v.t.replace(/ ?MFI.*$/, ''); if (v.k === 'cap') { const m = /(\d+)\s*MM/.exec(a || v.t); if (m) b.cap.push(+m[1]); } }
      if (b.cap.length < C.filter(v => v.k === 'cap').length) b.cap = []; // si falta una capa, no se da el total
      b.malla = /GRAD/.test(b.mt) ? 'G' : /COMPLETA|PISO/.test(b.mt) ? 'P' : '';
      const h = L.filter(v => /^\(?(VER )?SECCION/.test(v.t) && Math.abs(v.x - q.x) < 230 * e && v.y < q.y && q.y - v.y < 130 * e).sort((a, c) => (q.y - a.y + Math.abs(a.x - q.x - 95 * e) / 3) - (q.y - c.y + Math.abs(c.x - q.x - 95 * e) / 3))[0];
      b.sec = ''; b.yt = q.y - 40 * e;
      if (h) { const c = L.filter(v => Math.abs(v.y - h.y) < 22 * e && v.x >= h.x + h.w - 4 && v.x - (h.x + h.w) < 60 * e && /^"?[A-Z]{1,2}\d?'?"?$/.test(v.t)).sort((a, b) => a.x - b.x)[0]; b.sec = (/^SECCION ["' ]*([A-Z]'?)/.exec(h.t) || [])[1] || (c ? c.t.replace(/"/g, '') : ''); b.yt = h.y - 14 * e; }
      // medidas: la sección terminada aparece junto a la excavada (20 cm más de ancho y 10 cm más de alto)
      const Q = N.filter(n => Math.abs(n.x - b.x - 130 * e) < 230 * e && n.y < b.y && b.y - n.y < 450 * e), V = new Set(Q.map(n => n.v)), M = [], lejos = (v, dx) => Math.min(...Q.filter(n => n.v === v).map(n => Math.abs(n.x - b.x - dx * e)));
      for (const w of V) if (w >= 350 && w <= 800 && V.has(w + 20)) for (const a of V) if (a >= 390 && a <= 700 && V.has(a + 10)) M.push([w / 100, a / 100, lejos(w, 130) + lejos(a, 210)]);
      const ya = M.filter(m => !M.some(o => o[1] === m[1] && Math.abs(o[0] + .2 - m[0]) < .001 && o[2] < m[2] + 40 * e)).filter(m => conocidas.some(c => c[0] === m[0] && c[1] === m[1])).sort((a, b) => a[2] - b[2]); b.dim = ya[0] || null; // de dos dibujos vecinos, el más cercano
      const lee = M.filter(m => !M.some(o => (o[1] === m[1] && Math.abs(o[0] + .2 - m[0]) < .001 || o[0] === m[0] && Math.abs(o[1] + .1 - m[1]) < .001) && o[2] < m[2] + 40 * e)).sort((a, b) => a[2] - b[2]); b.quiza = !ya[0] && lee[0] || null; if (V.has(145)) b.gra = 1.45;
      B.push(b);
    }
    // sin medida conocida: sirve la de la misma letra (A y A') o queda la leída, por confirmar
    for (const b of B) if (!b.dim) { const o = B.find(o => o !== b && o.dim && o.sec && o.sec.replace("'", '') === b.sec.replace("'", '')); if (o) { b.dim = o.dim; b.quiza = null; } }
    // misma letra dos veces: la de más pernos es el término de labor
    for (const b of B) b.tipo = /'$/.test(b.sec) || b.malla === 'P' || B.some(o => o !== b && o.sec && o.sec === b.sec && o.n < b.n) ? 'T' : 'A';
    return B;
  }
  const RL = /^(?:C|Z|XC[EIA]?|FR[A-Z]*|CAB|AC|CA|RAC-[A-Z]|SEU|GA)-(?:[A-Z]{2,3}-)?(?:N\d{1,2}-)?\d{2}[A-Z]?(?:-[A-Z]{2}-N\d{1,2})?$/;
  let lib; const pdfjs = () => lib ??= import('./pdf.worker.js?v=bd888051').then(w => { globalThis.pdfjsWorker = w; return import('./pdf.js?v=44ec6f01'); });
  async function leer(buf, nombre, conocidas, avisa = () => { }) {
    const P = await pdfjs(), d = await P.getDocument({ data: new Uint8Array(buf), isEvalSupported: false, verbosity: 0 }).promise, R = { nombre, paginas: [], sec: [], cab: false, timbres: [], nombres: new Set(), fecha: '', texto: false };
    const m = (await d.getMetadata().catch(() => ({}))).info || {}, f = /^D:(\d{4})(\d\d)(\d\d)/.exec(m.ModDate || m.CreationDate || ''); if (f) R.fecha = `${f[3]}-${f[2]}-${f[1]}`;
    const c = /([A-Z0-9-]*?\d{6}-\d{3}[A-Z]{2}-\d{5}|\d{10}-\d{5}-\d{3}[A-Z]{2}-\d{5})(?:[ _-]+(?:REV\.? ?)?(\d{1,2}))?(?=\D|$)/i.exec(nombre.toUpperCase().replace(/\.PDF$/, '')); R.codigo = c ? c[1] : ''; R.ver = c && c[2] ? c[2] : '';
    for (let i = 1; i <= d.numPages; i++) {
      avisa(`Leyendo la lámina ${i} de ${d.numPages}…`); await new Promise(r => setTimeout(r, 20));
      const p = await d.getPage(i), v = p.getViewport({ scale: 1 }), e = Math.max(v.width, v.height) < 1300 ? .5 : 1, tx = await p.getTextContent();
      const it = tx.items.filter(x => x.str.trim()).map(x => { const m = P.Util.transform(v.transform, x.transform); return [x.str.trim(), m[4], m[5], x.width, Math.atan2(m[1], m[0])]; });
      if (it.length > 20) R.texto = true;
      if (!R.codigo) { const q = it.map(x => /[A-Z0-9-]*\d{6}-\d{3}[A-Z]{2}-\d{5}/.exec(x[0])).find(Boolean); if (q) R.codigo = q[0]; }
      lineas(it).forEach(q => q.t.split(/[\s@,]+/).forEach(t => RL.test(t) && R.nombres.add(t)));
      const S = secciones(it, e, conocidas); if (it.some(x => /LONGITUD CABLE/i.test(x[0]))) R.cab = true; const U = S.filter(s => s.l.length);
      if (!U.length && i > 1) continue;
      avisa(`Preparando las imágenes de la lámina ${i}…`); await new Promise(r => setTimeout(r, 20));
      const z = 1.4 / e, vz = p.getViewport({ scale: z }), cv = document.createElement('canvas'); cv.width = vz.width; cv.height = vz.height; await p.render({ canvasContext: cv.getContext('2d'), viewport: vz }).promise;
      const corta = (x0, y0, x1, y1) => { x0 = Math.max(0, x0 * z); y0 = Math.max(0, y0 * z); x1 = Math.min(cv.width, x1 * z); y1 = Math.min(cv.height, y1 * z); const k = document.createElement('canvas'); k.width = x1 - x0; k.height = y1 - y0; k.getContext('2d').drawImage(cv, x0, y0, k.width, k.height, 0, 0, k.width, k.height); return k.toDataURL('image/jpeg', .85); };
      if (i === 1) { const T = timbres(P, await p.getOperatorList(), v, e); R.timbres = T.map(q => corta(q[0] - 3, q[1] - 3, q[2] + 3, q[3] + 3)); if (!T.length) R.lamina = corta(0, 0, v.width, v.height); }
      for (const s of U) { s.lam = i; s.img = corta(s.x - 10 * e, s.yt, s.x + 330 * e, s.y1 + 14 * e); s.dib = corta(s.x - 60 * e, s.yt - 380 * e, s.x + 380 * e, s.yt + 26 * e); R.sec.push(s); }
      cv.width = cv.height = 0; p.cleanup();
    }
    d.destroy(); return R;
  }
  // los timbres son dos imágenes parecidas puestas al final, una junto a la otra
  function timbres(P, o, v, e) {
    const { OPS, Util } = P, IM = new Set([OPS.paintImageXObject, OPS.paintInlineImageXObject, OPS.paintImageMaskXObject]), I = []; let m = [1, 0, 0, 1, 0, 0], s = [];
    o.fnArray.forEach((fn, i) => { const a = o.argsArray[i]; if (fn === OPS.save) s.push(m); else if (fn === OPS.restore) m = s.pop() || m; else if (fn === OPS.transform) m = Util.transform(m, a); else if (fn === OPS.paintFormXObjectBegin) { s.push(m); if (a[0]) m = Util.transform(m, a[0]); } else if (fn === OPS.paintFormXObjectEnd) m = s.pop() || m; else if (IM.has(fn)) { const t = Util.transform(v.transform, m), q = [[0, 0], [1, 0], [0, 1], [1, 1]].map(z => Util.applyTransform(z, t)), x = q.map(z => z[0]), y = q.map(z => z[1]); I.push([Math.min(...x), Math.min(...y), Math.max(...x), Math.max(...y), i]); } });
    const ok = q => { const w = (q[2] - q[0]) / e, h = (q[3] - q[1]) / e; return w > 85 && w < 300 && h > 70 && h < 215 && w / h > .9 && w / h < 1.8; };
    for (let i = I.length - 1; i > 0; i--) if (ok(I[i]) && ok(I[i - 1]) && I[i][4] - I[i - 1][4] < 12) return [I[i - 1], I[i]];
    return [];
  }
  return { leer, secciones, lineas, sin, pdfjs };
})();
