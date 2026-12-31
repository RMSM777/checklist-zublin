/* ======================================================================
   v2/plano.js — planos de los cinco niveles (31-12-2026)

   Salen del DWG de Topografía, que se carga en dt.html, "Cargar plano".
   Viven en la base (tabla planos_nivel) y quedan guardados en el equipo
   para usarlos sin señal. Los usan el Inicio (PF) y la sección DT.
   Este repositorio es público: aquí no va ningún plano.

   Un plano: o origen en metros, q esquina, w y h tamaño, t rótulos, e eje de
   cada labor [[PK, x, y]], a tronaduras, s subsistema y g el dibujo del DWG:
   o su esquina, v su tamaño, d trazos por estilo (k tipo, c color, w ancho en
   metros, s camino en decímetros) y x textos.
   ====================================================================== */
const PLANOS = (() => {
  const P = {}, K = () => 'planos|' + SB.ses.uid, limpia = t => String(t == null ? '' : t).replace(/Ã±O/g, 'ÑO').replace(/Ã[±‘]/g, 'Ñ').replace(/([EÉ])eacute;/g, 'É').replace(/eacute;/g, 'É').replace(/\s+/g, ' ').trim();
  const llano = t => limpia(t).toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Z0-9]+/g, ' ').trim();
  /* nombre escrito en una planilla o en Dalux -> nombre de la labor en el plano */
  const REGLAS = [[/^C 41 W XC 2|^C41 W XC 2/, 'C-41-NH-N51'], [/^NH N51 C 41|^C 41 NH N51/, 'C-41-NH-N51'], [/^NH N52 C 41|^C 41 NH N52|^C 41 N52 NH/, 'C-41-NH-N52'], [/^C 43 NH N52/, 'C-43-NH-N52'], [/^C 55 EXT/, 'EXT. C-55 NH'], [/^C 53 (E|NH)\b|^C 53 E N52/, 'EXT. C-53 NH'], [/^C 53 (PD|NP)/, 'C-53-PD'], [/^C 47 (PD|W)/, 'C-47-PD-N52'], [/^C 49 W N51|^C 49 NP N51|^C 49 E CAB/, 'C-49-PD-N51'], [/^C 49 (PD N52|N52)/, 'C-49-PD-N52'], [/^C 51 (PD|NP) N52/, 'C-51-PD-N52'], [/^RAC NP|^RAMPA/, 'RAMPA ACCESO NP-NH'],
    [/^(GAL|GALERIA)?\s*(ESTACIONAMIENTO|EST) (SUR|S)$/, 'GALERIA EST. S'], [/^(GAL|GALERIA)?\s*(ESTACIONAMIENTO|EST) (NORTE|N)$/, 'GALERIA EST. N'], [/^(GAL|GALERIA)?\s*(ESTACIONAMIENTO|EST) (ESTE|E)$/, 'GALERIA EST. E'], [/^GALERIA ESTACIONAMIENTO$/, 'GALERIA EST. W'], [/^GA 3.*N52|^GAL ACA N52/, 'GA-03 N52'], [/^GA 3.*N51/, 'GA-03 N51'], [/^XCA 5/, 'XCA-05'], [/^XCA 13/, 'XCA-13'], [/^XCE 1/, 'XCE-01'], [/^XCI 5/, 'XCI-05'], [/^RAC A 1/, 'RAC-A-01'], [/^RAC A ?0?2/, 'RAC-A-02'], [/^FR ?COMP/, 'FRMCOMP-ACA-N51-01'], [/^TRASVASIJE/, 'TRASVASIJE HORMIGON'], [/^FC PD N0?6 1/, 'FC-PD-N06-01'], [/^(FREXS|FR EXS) PD N52 1/, 'FREXS-PD-N52-01'], [/^CAB (PD )?(N0?6 1|1 N0?6)/, 'CAB-PD-N6-01'],
    [/^ACCESO IIFF.*NORTE/, 'ACCESO IIFF N'], [/^ACCESO IIFF.*SUR/, 'ACCESO IIFF S'], [/^XC PD NORTE/, 'XC-PRODUCCION NORTE'], [/^Z 9/, 'Z-09-PD-N51'], [/^Z 20/, 'Z-20-PD-N52'], [/^Z 22/, 'Z-22-PD-N52'], [/^Z 24/, 'Z-24-PD-N52'], [/^Z 25/, 'Z-25-PD-N52'], [/^FR INS N52 16/, 'FR-INS-N51-16'], [/^FR INS 51 7/, 'FR-INS-N51-07'], [/^FR SEU/, 'FR-SEU-PD-N05-01'], [/^FR HD N52 1A/, 'FR-HD-N52-01A']];
  function labor(t, ejes) { const d = limpia(t).toUpperCase(); if (ejes[d]) return d; const u = llano(t); if (/GALERIA EST N$/.test(u) && ejes['GALERIA EST. N']) return 'GALERIA EST. N'; const s = u.replace(/\b0+(\d)/g, '$1').replace(/\bN\b/g, '').replace(/ {2,}/g, ' ').trim(); for (const [r, l] of REGLAS) if (r.test(s) && ejes[l]) return l;
    /* C-43-N52-NH, como lo escribe SIC3PRO, es C-43-NH-N52 */
    const c = /^C (\d+) (N5[12]) (NH|PD)\b/.exec(s); if (c && ejes[`C-${c[1]}-${c[3]}-${c[2]}`]) return `C-${c[1]}-${c[3]}-${c[2]}`;
    const m = /^(FRE|FRM|FR|FRI) (EXS|INS|HD|ACA|E|H|P) (?:(N0?6|N5[12]) )?(\d+)/.exec(s); if (m) { const l = [m[1], m[2], (m[3] || '').replace('N6', 'N06'), m[4].padStart(2, '0')].filter(Boolean).join('-'); if (ejes[l]) return l; }
    /* labor nueva: mismo nombre escrito con otros signos */
    const j = u.replace(/ /g, ''); return Object.keys(ejes).find(l => llano(l).replace(/ /g, '') === j) || ''; }
  /* los rótulos parten en PK 1: el eje se lleva hasta el PK 0 */
  const alista = g => { for (const l in g.e) { const e = g.e[l], a = e[0], b = e[1]; if (b && a[0] > 0 && a[0] <= 1) { const t = -a[0] / (b[0] - a[0]); e.unshift([0, a[1] + t * (b[1] - a[1]), a[2] + t * (b[2] - a[2])]); } } g.t = g.t || []; g.a = g.a || {}; g.s = g.s || {}; g.q = g.q || [0, 0]; return g; };
  const urls = {}; const pon = (n, x) => { P[n] = x; if (urls[n]) { URL.revokeObjectURL(urls[n]); delete urls[n]; } };
  async function guardado() { const c = (await CAJA.get(K())) || {}; Object.keys(c).forEach(n => pon(n, { ...c[n], geo: alista(c[n].geo) })); return Object.keys(c).length; }
  const guarda = () => CAJA.set(K(), P);
  /* baja solo los niveles que tienen versión nueva; dice si cambió algo */
  async function trae() { let cambio = false; const N = ['P', 'H', 'I', 'E', 'A'], L = await Promise.all(N.map(n => SB.pide(`planos_nivel?select=id,version,fecha_plano,archivo,iniciales,creado_en&nivel=eq.${n}&order=version.desc&limit=6`)));
    for (let i = 0; i < 5; i++) { const n = N[i], v = L[i][0]; if (!v) continue; if (!P[n] || P[n].id !== v.id) { const g = await SB.pide('planos_nivel?select=geo&id=eq.' + v.id); if (!g || !g[0]) continue; pon(n, { id: v.id, geo: alista(g[0].geo) }); cambio = true; } const h = JSON.stringify(P[n].hist); P[n].hist = L[i]; if (h !== JSON.stringify(L[i])) cambio = true; }
    if (cambio) await guarda(); return cambio; }
  /* guarda una versión nueva; la anterior queda en la base */
  async function sube(nivel, geo, archivo, fecha, resumen) { await SB.pide('planos_nivel', { method: 'POST', body: JSON.stringify([{ nivel, version: 0, geo, archivo, fecha_plano: fecha || null, resumen: resumen || null }]) }); }
  async function vuelve(nivel, id) { const g = await SB.pide('planos_nivel?select=geo,archivo,fecha_plano&id=eq.' + id); if (!g || !g[0]) throw new Error('No se encontró ese plano.'); await sube(nivel, g[0].geo, g[0].archivo, g[0].fecha_plano, { vuelve: id }); }

  function pto(e, pk) { let a = e[0], b = e[1] || e[0]; for (let i = 0; i < e.length - 1; i++) { a = e[i]; b = e[i + 1]; if (pk <= b[0]) break; } const t = b[0] === a[0] ? 0 : (pk - a[0]) / (b[0] - a[0]); return [a[1] + t * (b[1] - a[1]), a[2] + t * (b[2] - a[2])]; }
  const medio = (g, l) => { const e = g.e[l], v = (g.a[l] || []).map(x => x[0]), a = v.length ? Math.min(...v) : e[0][0], b = v.length ? Math.max(...v) : e[e.length - 1][0]; return Math.min((a + b) / 2, e[e.length - 1][0]); };
  const conDibujo = n => !!(P[n] && P[n].geo.g);
  /* tamaño y posición en % para el Inicio, que pone los puntos sobre una imagen */
  const forma = n => { const g = P[n].geo; return { x: g.q[0], y: g.q[1], w: g.w - g.q[0], h: g.h - g.q[1] }; };
  const pct = (n, p) => { const f = forma(n); return { n, x: (p[0] - f.x) / f.w * 100, y: (p[1] - f.y) / f.h * 100 }; };
  function lugar(n, nombre, a, b) { if (!conDibujo(n)) return null; const g = P[n].geo, l = labor(nombre, g.e); if (!l) return null; return pct(n, pto(g.e[l], a == null ? medio(g, l) : b == null ? a : (a + b) / 2)); }
  /* un punto puesto a mano se guarda en metros, así sobrevive a los cambios de plano */
  const aMetros = (n, x, y) => { const f = forma(n), g = P[n].geo; return [Math.round((g.o[0] + f.x + x / 100 * f.w) * 10) / 10, Math.round((g.o[1] - f.y - y / 100 * f.h) * 10) / 10]; };
  const deMetros = (n, m) => pct(n, [m[0] - P[n].geo.o[0], P[n].geo.o[1] - m[1]]);
  const X = s => String(s).replace(/[&<>"]/g, c => '&#' + c.charCodeAt(0) + ';');
  /* los colores son los del DWG; los oscuros se aclaran para que se distingan sobre el fondo de la app */
  const tonos = {}; function tono(c) { if (tonos[c]) return tonos[c]; const [r, g, b] = [0, 2, 4].map(i => parseInt(c.substr(i, 2), 16) / 255), M = Math.max(r, g, b), m = Math.min(r, g, b), l = (M + m) / 2, d = M - m; let h = 0; if (d > .02) h = M === r ? ((g - b) / d + 6) % 6 : M === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return tonos[c] = d > .02 ? `hsl(${Math.round(h * 60)},88%,${Math.round(32 + 52 * l)}%)` : `hsl(220,${l > .9 ? 40 : 16}%,${Math.round(24 + 70 * l)}%)`; }
  /* ancho en pantalla: las líneas no engordan al acercar y el avance de cada mes se distingue también de lejos */
  const grueso = (t, k) => t.w >= 1 ? Math.max(t.w, 3.4 / k) : Math.max(t.w, (k < 1.2 ? .75 : k < 4 ? 1 : 1.3) / k);
  function imagen(n) { if (!conDibujo(n)) return ''; if (urls[n]) return urls[n]; const G = P[n].geo.g, f = forma(n), k = 2;
    const s = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${f.x} ${f.y} ${f.w} ${f.h}" width="${Math.round(f.w * k)}" height="${Math.round(f.h * k)}" fill="none" stroke-linejoin="round"><g transform="translate(${G.o[0]} ${G.o[1]}) scale(.1)">${G.d.map(t => { const c = tono(t.c); return t.k === 'f' || t.k === 'h' ? `<path d="${t.s}" fill="${c}"${t.k === 'h' ? ' fill-opacity=".3"' : ''}/>` : `<path d="${t.s}" stroke="${c}" stroke-width="${(t.w >= 1 ? Math.max(t.w, 3.4) : .9) * 10}"${t.k === 'd' ? ' stroke-opacity=".5"' : ''}/>`; }).join('')}</g><g transform="translate(${G.o[0]} ${G.o[1]})" stroke="none" font-family="Barlow,Arial,sans-serif" font-weight="600">${G.x.filter(t => t[4] >= 1).map(t => { const a = t[6] || 7, y = [.8, .35, 0][Math.floor((a - 1) / 3)]; return t[0].split('\n').map((z, i) => `<text transform="translate(${t[1]} ${t[2]}) rotate(${(-t[3] * 180 / Math.PI).toFixed(1)})" y="${((y + i * 1.6) * t[4] * 1.35).toFixed(1)}" font-size="${(t[4] * 1.35).toFixed(1)}" fill="${tono(t[5])}" text-anchor="${['start', 'middle', 'end'][(a - 1) % 3]}">${X(z)}</text>`).join(''); }).join('')}</g></svg>`;
    return urls[n] = URL.createObjectURL(new Blob([s], { type: 'image/svg+xml' })); }
  return { P, guardado, trae, guarda, sube, vuelve, alista, pto, medio, labor, llano, limpia, conDibujo, forma, lugar, aMetros, deMetros, imagen, tono, grueso };
})();
