/* v2/dt-pdf.js — cierre de DT oficiales en el formato que se presenta al mandante: el "Reporte Detalles de Terminación" de SIC3PRO,
   con la tabla, las dos firmas debajo y las fotos de a cuatro por hoja. Medidas tomadas del cierre del 28-12-2026 de FR-EXS-N52-04/05/06 */
const DTPDF = (() => {
  const carga = src => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => no(new Error('No se pudo preparar el PDF. Vuelve a intentar.')); document.head.appendChild(s); });
  let logo = '';
  async function listo() { if (!window.jspdf) await carga('jspdf.umd.min.js'); if (!logo) { const r = await fetch('logo-zublin.txt'); if (r.ok) logo = (await r.text()).trim(); } }
  const PROY = { nro: 'AGD_GOMS_DCH', nombre: 'GERENCIA OBRAS MINA SUBTERRÁNEA - DCH' };
  const fch = s => s ? s.split('-').reverse().join('-') : '', AZUL = [36, 58, 142], VERDE = [226, 240, 219], RAYA = [128, 128, 128];
  const abre = src => new Promise(ok => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; });
  /* la firma se recorta a lo escrito, para que no quede chica dentro del recuadro */
  async function firma(src) { const i = src && await abre(src); if (!i) return null; const c = document.createElement('canvas'); c.width = i.naturalWidth; c.height = i.naturalHeight; const x = c.getContext('2d'); x.drawImage(i, 0, 0); const D = x.getImageData(0, 0, c.width, c.height).data; let a = c.width, b = c.height, d = 0, e = 0; for (let k = 3, n = 0; k < D.length; k += 4, n++) if (D[k] > 20) { const px = n % c.width, py = (n / c.width) | 0; if (px < a) a = px; if (px > d) d = px; if (py < b) b = py; if (py > e) e = py; } if (d <= a || e <= b) return null; const r = document.createElement('canvas'); r.width = d - a + 9; r.height = e - b + 9; r.getContext('2d').drawImage(c, a - 4, b - 4, r.width, r.height, 0, 0, r.width, r.height); return { s: r.toDataURL(), w: r.width, h: r.height }; }
  /* FR-EXS-N52-04, 05 y 06 se escriben juntas: FR-EXS-N52-04-05-06 */
  function nombre(fecha, labores) { const G = []; labores.forEach(l => { const m = l.match(/^(.*)-([^-]+)$/), g = m && G.find(z => z[0] === m[1]); if (g) g[1].push(m[2]); else G.push(m ? [m[1], [m[2]]] : [l, []]); }); let t = G.map(g => [g[0], ...g[1]].join('-')).join('_'); if (t.length > 70) t = [G[0][0], ...G[0][1]].join('-').slice(0, 60) + '_y_otras'; return `Cierre_de_Detalles_de_Terminacion_${fecha}_${t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9_-]+/g, '-')}.pdf`; }
  /* o: corr, fecha, hora, contrato, labores[], insp, mand, f1, f2, borrador, L: [{n, sub, ubic, d, fe}] y F: [{b, sn, L: [{n, ubic, d, p}]}], F = fotos de la reparación; una foto puede mostrar varios DT */
  async function arma(o) {
    await listo(); const doc = new window.jspdf.jsPDF({ unit: 'mm', format: 'a4', compress: true });
    doc.setProperties({ title: 'Cierre de Detalles de Terminación ' + fch(o.fecha), author: 'ZÜBLIN — Departamento de Calidad', keywords: o.corr || 'borrador' });
    const T = (s, x, y, f = 7.5, b = 0, col = 0, op) => { doc.setFont('helvetica', b ? 'bold' : 'normal'); doc.setFontSize(f); if (Array.isArray(col)) doc.setTextColor(...col); else doc.setTextColor(col); doc.text(s, x, y, op); };
    const par = (t, v, x, y) => { T(t, x, y, 7.5, 1); const w = doc.getTextWidth(t + ' '); T(v, x + w, y); };
    /* ---- hoja 1: encabezado de SIC3PRO ---- */
    T('Vicepresidencia de Proyectos', 14.1, 10.6, 7.5, 1); T('Gerencia de Ingeniería y Constructibilidad', 14.1, 14.1, 7.5, 1); T('Sistema de Control de Calidad VP', 14.1, 17.6, 7.5, 1); T('REPORTE DETALLES DE TERMINACIÓN', 70.6, 10.6, 7.5, 1);
    if (logo) try { doc.addImage(logo, 'PNG', 166.3, 8.3, 29.6, 13.6); } catch (e) {}
    T(`Informe de cierre : Fecha : ${fch(o.fecha)} - Hora: ${o.hora}`, 14.1, 28.9, 7.5, 1); T('Datos base: SIC3PRO. Estados de cierre registrados en terreno por Calidad ZÜBLIN; pendientes de actualizar en el sistema.', 14.1, 32.8, 6, 0, 84);
    par('Nro PROYECTO:', PROY.nro, 14.1, 37.7); par('NOMBRE DE PROYECTO:', PROY.nombre, 72, 37.7); par('WBS :', 'Todos', 14.1, 43); par('EMPRESA :', 'ZUBLIN', 14.1, 46.5); par('CONTRATO :', o.contrato, 14.1, 50.1);
    par('Registros Encontrados:', String(o.L.length), 14.1, 57.9); par('Estado de los Registros:', `Pendientes = 0    Abiertas = 0    Cerradas = ${o.L.length}    Atrasadas = 0`, 14.1, 61.4);
    /* ---- tabla ---- */
    const X = [12.6, 22.5, 45.4, 69.2, 85.1, 142.8, 161.1, 179.5, 197.8], mid = i => (X[i] + X[i + 1]) / 2, linea = 2.85; let y = 68.6;
    const celda = (i, h, c) => { doc.setFillColor(...c); doc.setDrawColor(...RAYA); doc.setLineWidth(.18); doc.rect(X[i], y, X[i + 1] - X[i], h, 'FD'); };
    const pone = (L, i, h, b, col, izq) => { const y0 = y + h / 2 - (L.length - 1) * linea / 2 + .85; L.forEach((s, k) => T(s, izq ? X[i] + 1.9 : mid(i), y0 + k * linea, 7, b, col, izq ? {} : { align: 'center' })); };
    const cabezaT = () => { [['N°'], ['SubSistema'], ['Ubic.'], ['Empresa'], ['Descripción'], ['Fecha Desv.'], ['Estado'], ['Fecha', 'Cierre']].forEach((s, i) => { celda(i, 7.75, AZUL); pone(s, i, 7.75, 1, 255); }); y += 7.75; };
    const labs = () => { const pre = `REPORTE DETALLES DE TERMINACIÓN — ${o.labores.length > 1 ? 'GALERÍAS' : 'GALERÍA'} `; doc.setFont('helvetica', 'bold'); doc.setFontSize(7.5); let n = o.labores.length, t = ''; do { t = pre + o.labores.slice(0, n).join(' / ') + (n < o.labores.length ? ` y ${o.labores.length - n} más` : ''); } while (doc.getTextWidth(t) > 184 && --n > 0); return t; };
    const hojaN = () => { doc.addPage(); T(labs(), 12.5, 9.1, 7.5, 1, 51); doc.setDrawColor(...RAYA); doc.setLineWidth(.18); doc.line(12.5, 10.8, 197.6, 10.8); };
    cabezaT(); const FIR = 52;
    o.L.forEach((d, n) => { doc.setFont('helvetica', 'normal'); doc.setFontSize(7); const D = doc.splitTextToSize(d.d, 54), U = doc.splitTextToSize(d.ubic, 21.8), h = Math.max(7.78, Math.max(D.length, U.length) * linea + 2.1);
      if (y + h + (n === o.L.length - 1 ? FIR : 0) > 282) { hojaN(); y = 14; cabezaT(); } /* las firmas nunca quedan solas en una hoja */
      for (let i = 0; i < 8; i++) celda(i, h, VERDE); pone([d.n], 0, h); pone([d.sub], 1, h); pone(U, 2, h); pone(['ZUBLIN'], 3, h); pone(D, 4, h, 0, 0, 1); pone([fch(d.fe)], 5, h); pone(['CERRADA'], 6, h, 1); pone([fch(o.fecha)], 7, h); y += h; });
    /* ---- firmas, debajo de la tabla ---- */
    y += 6; for (const [cx, s, L] of [[50.8, o.f1, [o.insp, 'Inspector de Calidad', fch(o.fecha)]], [152, o.f2, [o.mand, fch(o.fecha)]]]) { const f = await firma(s); if (f) { const k = Math.min(50 / f.w, 25 / f.h, .16); try { doc.addImage(f.s, 'PNG', cx - f.w * k / 2, y + 25 - f.h * k, f.w * k, f.h * k); } catch (e) {} } L.filter(Boolean).forEach((t, i) => T(t, cx, y + 30 + i * 4.1, 8.5, i === 0, [30, 45, 95], { align: 'center' })); }
    /* ---- fotos de a cuatro, con el número de cada DT puesto sobre la reparación ---- */
    const C = [[12.6, 105.2], [105.2, 197.8]], AF = 126.25;
    for (let i = 0; i < o.F.length; i += 2) { if (i % 4 === 0) { hojaN(); y = 14; }
      const par2 = o.F.slice(i, i + 2); doc.setFont('helvetica', 'bold'); doc.setFontSize(7); const P = par2.map(f => f.L.flatMap(d => doc.splitTextToSize(`N° ${d.n} — ${d.ubic} — ${d.d}`, 88.6))), hp = Math.max(10.6, ...P.map(p => p.length * linea + 3)), hf = AF - hp;
      for (let j = 0; j < par2.length; j++) { const f = par2[j], [x0, x1] = C[j], an = x1 - x0; doc.setDrawColor(...RAYA); doc.setLineWidth(.18); doc.rect(x0, y, an, hf); doc.setFillColor(240, 240, 240); doc.rect(x0, y + hf, an, hp, 'FD');
        const im = await abre(f.b); if (im) { const k = Math.min(87.5 / im.naturalWidth, (hf - 2) / im.naturalHeight), w = im.naturalWidth * k, h = im.naturalHeight * k, x = x0 + (an - w) / 2, yy = y + (hf - h) / 2; try { doc.addImage(f.b, 'JPEG', x, yy, w, h); } catch (e) {}
          if (!f.sn) f.L.forEach(d => { const W = Math.max(11.2, 4 + String(d.n).length * 3.1), H = 8.4, cx = Math.min(x + w - W / 2, Math.max(x + W / 2, x + d.p[0] * w)), cy = Math.min(yy + h - H / 2, Math.max(yy + H / 2, yy + d.p[1] * h)); doc.saveGraphicsState(); doc.setGState(new doc.GState({ opacity: .82 })); doc.setFillColor(214, 214, 214); doc.roundedRect(cx - W / 2, cy - H / 2, W, H, 1.3, 1.3, 'F'); doc.restoreGraphicsState(); T(String(d.n), cx, cy + 2.15, 16.5, 0, 0, { align: 'center' }); }); }
        const y0 = y + hf + hp / 2 - (P[j].length - 1) * linea / 2 + .85; P[j].forEach((s, k) => T(s, x0 + 2, y0 + k * linea, 7, 1)); }
      y += AF; }
    const N = doc.getNumberOfPages(); for (let i = 1; i <= N; i++) { doc.setPage(i); T('ZÜBLIN — Departamento de Calidad', 105.2, 289.2, 6.5, 0, 84, { align: 'center' }); T(`Página ${i} de ${N}`, 195.9, 289.2, 6.5, 0, 84, { align: 'right' }); if (o.borrador) { doc.saveGraphicsState(); doc.setGState(new doc.GState({ opacity: .16 })); T('BORRADOR', 68, 205, 72, 1, [200, 30, 30], { angle: 50 }); doc.restoreGraphicsState(); } }
    return doc.output('blob'); }
  return { arma, listo, nombre };
})();
