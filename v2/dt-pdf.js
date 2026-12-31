/* v2/dt-pdf.js — informe de cierre de DT oficiales, con marca Züblin como el resto de los reportes (31-12-2026) */
const DTPDF = (() => {
  const carga = src => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => no(new Error('No se pudo preparar el PDF. Vuelve a intentar.')); document.head.appendChild(s); });
  let logo = '';
  async function listo() { if (!window.jspdf) await carga('jspdf.umd.min.js'); if (!window.QRious) await carga('qrious.min.js'); if (!logo) { const r = await fetch('logo-zublin.txt'); if (r.ok) logo = (await r.text()).trim(); } }
  const fch = s => s ? s.split('-').reverse().join('-') : '', ROJO = [215, 38, 34];
  const mide = src => new Promise(ok => { const i = new Image(); i.onload = () => ok([i.naturalWidth || 1, i.naturalHeight || 1]); i.onerror = () => ok([4, 3]); i.src = src; });
  async function arma(o) { /* o: corr, clave, fecha, labor, insp, mand, f1, f2, contrato, L: [{n, d, eje, a, b}] */
    await listo(); const doc = new window.jspdf.jsPDF({ unit: 'mm', format: 'a4', compress: true }), iz = 14, de = 196, an = de - iz; let y = 0, qr = '';
    try { qr = new window.QRious({ value: 'https://qcdigital.cl/verificar.html?c=' + encodeURIComponent(o.clave), size: 220, level: 'M' }).toDataURL(); } catch (e) {}
    const cabeza = () => { doc.setFillColor(...ROJO); doc.rect(0, 0, 210, 15, 'F'); doc.setFillColor(255, 255, 255); doc.roundedRect(6, 2.8, 30, 9.4, 1.2, 1.2, 'F'); if (logo) try { doc.addImage(logo, 'PNG', 13.2, 3.9, 15.4, 7.2); } catch (e) {} doc.setTextColor(255, 255, 255); doc.setFont('helvetica', 'bold'); doc.setFontSize(10.5); doc.text('INFORME DE CIERRE DE DETALLES DE TERMINACIÓN OFICIALES', 41, 9.2);
      doc.setFillColor(45, 45, 45); doc.rect(0, 15, 210, 9, 'F'); doc.setTextColor(230, 230, 230); doc.setFont('helvetica', 'normal'); doc.setFontSize(7.5); doc.text(doc.splitTextToSize(o.contrato, 185)[0], 8, 20.7); doc.setTextColor(30, 30, 30); y = 31; };
    const cabe = h => { if (y + h > 280) { doc.addPage(); cabeza(); } };
    cabeza(); doc.setFontSize(9.5); const D = [['N° de informe', o.corr], ['Fecha', fch(o.fecha)], ['Labor', o.labor], ['Cantidad', o.L.length + ' DT']];
    D.forEach((d, i) => { const x = iz + (i % 2) * 78, r = y + Math.floor(i / 2) * 11; doc.setFont('helvetica', 'normal'); doc.setTextColor(110, 110, 110); doc.setFontSize(7.5); doc.text(d[0], x, r); doc.setTextColor(30, 30, 30); doc.setFont('helvetica', 'bold'); doc.setFontSize(10); doc.text(doc.splitTextToSize(String(d[1] || ''), 74)[0] || '', x, r + 4.6); });
    if (qr) doc.addImage(qr, 'PNG', de - 20, y - 3, 20, 20); y += 24; doc.setDrawColor(...ROJO); doc.setLineWidth(.5); doc.line(iz, y, de, y); y += 6;
    doc.setFont('helvetica', 'normal'); doc.setFontSize(9); const intro = doc.splitTextToSize('Se deja constancia del cierre en terreno de los detalles de terminación oficiales que se listan a continuación, con su registro fotográfico.', an); doc.text(intro, iz, y); y += intro.length * 4.2 + 4;
    for (let i = 0; i < o.L.length; i++) { const d = o.L[i], F = [['a', 'Antes'], ['b', 'Después']].filter(z => d[z[0]]); doc.setFont('helvetica', 'normal'); doc.setFontSize(9); const t = doc.splitTextToSize(d.d, an - 32), alto = Math.max(9, t.length * 4.1 + 5), foto = F.length ? 52 : 0; cabe(alto + foto + 4);
      doc.setFillColor(243, 244, 246); doc.rect(iz, y, an, alto, 'F'); doc.setFont('helvetica', 'bold'); doc.setTextColor(...ROJO); doc.setFontSize(9.5); doc.text('DT ' + d.n, iz + 2.5, y + 5.6); doc.setTextColor(30, 30, 30); doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.text(t, iz + 30, y + 5.4); y += alto + 2;
      for (let j = 0; j < F.length; j++) { const s = d[F[j][0]], [w, h] = await mide(s), k = Math.min(88 / w, 44 / h), x = iz + j * 92; try { doc.addImage(s, 'JPEG', x, y, w * k, h * k); } catch (e) {} doc.setFontSize(7.5); doc.setTextColor(110, 110, 110); doc.text(F[j][1], x, y + 48); doc.setTextColor(30, 30, 30); } y += foto + 2; }
    cabe(52); y += 6; doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5); [[iz, o.f1, o.insp, 'Inspector de calidad, Züblin'], [iz + 96, o.f2, o.mand, 'Representante del mandante']].forEach(f => { if (f[1]) try { doc.addImage(f[1], 'PNG', f[0] + 8, y, 68, 24); } catch (e) {} doc.setDrawColor(60, 60, 60); doc.setLineWidth(.3); doc.line(f[0], y + 26, f[0] + 84, y + 26); doc.setFont('helvetica', 'bold'); doc.text(doc.splitTextToSize(String(f[2] || ''), 84)[0] || '', f[0] + 42, y + 30.5, { align: 'center' }); doc.setFont('helvetica', 'normal'); doc.text(f[3], f[0] + 42, y + 34.5, { align: 'center' }); });
    const n = doc.getNumberOfPages(); for (let i = 1; i <= n; i++) { doc.setPage(i); doc.setFontSize(7.5); doc.setTextColor(120, 120, 120); doc.text('ZÜBLIN, Departamento de Calidad', iz, 290); doc.text(`Informe ${o.corr}, página ${i} de ${n}`, de, 290, { align: 'right' }); }
    return doc.output('blob'); }
  return { arma, listo };
})();
