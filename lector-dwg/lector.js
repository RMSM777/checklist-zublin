/* Lector de DWG para "Cargar plano" de QC Digital.
   Copyright (C) 2026 QC Digital. Este archivo es software libre bajo la GNU GPL v3 (ver LICENSE en esta carpeta),
   igual que la librería que usa: LibreDWG (https://www.gnu.org/software/libredwg/) en la versión web
   @mlightcad/libredwg-web 0.10.4 (https://github.com/mlightcad/libredwg-web).

   Corre aparte de la aplicación, como un programa propio: recibe un archivo .dwg y devuelve, en datos simples,
   sus líneas, textos y llamadas, y además el dibujo completo de la lámina con sus colores. No conoce nada de
   QC Digital ni guarda el archivo. */
import { Dwg_File_Type, LibreDwg } from './dist/libredwg-web.js';
let lib = null;
/* ---------- dibujo completo del plano: lo mismo que se ve en la lámina, con sus colores ----------
   Devuelve la ventana de la lámina en metros y, por cada estilo, sus trazos ya desarmados (bloques, arcos y curvas). */
const ACI = (() => { const F = ['', 'ff0000', 'ffff00', '00ff00', '00ffff', '0000ff', 'ff00ff', 'ffffff', '808080', 'c0c0c0'], G = ['333333', '505050', '696969', '828282', 'bebebe', 'ffffff'], h = v => Math.round(v).toString(16).padStart(2, '0');
  return i => { if (i > 0 && i < 10) return F[i]; if (i >= 250) return G[i - 250] || 'ffffff'; if (i < 10) return 'ffffff'; const H = (Math.floor(i / 10) - 1) * 15, V = [255, 189, 129, 104, 79][(i % 10) >> 1], m = i % 2 ? V * 2 / 3 : 0, c = [0, 8, 4].map(n => { const k = (n + H / 30) % 12, a = Math.max(-1, Math.min(k - 3, 9 - k, 1)); return m + (V - m) * (.5 - .5 * a); }); return c.map(h).join(''); }; })();
function dibujo(db) {
  const T = db.tables, CAPA = {}, BLO = {}; T.LAYER.entries.forEach(l => { CAPA[l.name] = l; }); T.BLOCK_RECORD.entries.forEach(b => { BLO[b.name] = b; });
  const mod = T.BLOCK_RECORD.entries.find(b => /^\*model_space$/i.test(b.name)), vp = db.entities.filter(e => e.type === 'VIEWPORT' && e.viewportId > 1 && e.viewHeight > 50).sort((a, b) => b.viewHeight - a.viewHeight)[0];
  if (!mod) return null;
  const vista = vp ? [vp.displayCenter.x - vp.viewHeight * vp.width / vp.height / 2, vp.displayCenter.y - vp.viewHeight / 2, vp.displayCenter.x + vp.viewHeight * vp.width / vp.height / 2, vp.displayCenter.y + vp.viewHeight / 2].map(v => Math.round(v * 10) / 10) : null;
  const G = {}, X = [], S = t => t && typeof t === 'object' ? t.text : t, r2 = v => Math.round(v * 100) / 100;
  const col = (e, c) => { const i = e.colorIndex; if (e.color != null && i !== 256 && i !== 0) return (e.color & 0xffffff).toString(16).padStart(6, '0'); if (i === 0) return c.col || 'ffffff'; if (i !== 256 && i != null) return ACI(i); const l = e.layer === '0' && c.capa ? CAPA[c.capa] : CAPA[e.layer]; return ACI(l ? Math.abs(l.colorIndex) : 7); };
  const tipo = (e, c) => { let n = e.lineType; if (!n || /bylayer/i.test(n)) { const l = CAPA[e.layer === '0' && c.capa ? c.capa : e.layer]; n = l && l.lineType; } return /CENTER|DASH|HIDDEN|DOT|TRAZO|PHANTOM|DIVIDE/i.test(n || '') ? 1 : 0; };
  const pon = (c, k, w, P) => { const id = k + '|' + c + '|' + (w || 0); (G[id] = G[id] || []).push(P); };
  const M = (m, p) => [m[0] * p[0] + m[2] * p[1] + m[4], m[1] * p[0] + m[3] * p[1] + m[5]], por = (a, b) => [a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1], a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3], a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5]];
  const arco = (cx, cy, r, a, b) => { while (b <= a) b += 2 * Math.PI; const n = Math.max(3, Math.min(64, Math.ceil((b - a) / Math.min(.5, 2 * Math.acos(Math.max(0, 1 - .05 / Math.max(r, .06))))))), P = []; for (let i = 0; i <= n; i++) { const t = a + (b - a) * i / n; P.push([cx + r * Math.cos(t), cy + r * Math.sin(t)]); } return P; };
  const panza = (V, cerr) => { const P = [], n = V.length; for (let i = 0; i < n; i++) { const p = V[i], q = V[(i + 1) % n], b = p.bulge; P.push([p.x, p.y]); if (!b || i === n - 1 && !cerr) continue; const dx = q.x - p.x, dy = q.y - p.y, d = Math.hypot(dx, dy); if (d < .02) continue; const t = 4 * Math.atan(b), r = d / 2 / Math.sin(Math.abs(t) / 2), h = r * Math.cos(t / 2) * Math.sign(b), cx = (p.x + q.x) / 2 - dy / d * h, cy = (p.y + q.y) / 2 + dx / d * h; let A = Math.atan2(p.y - cy, p.x - cx), B = Math.atan2(q.y - cy, q.x - cx); const L = b > 0 ? arco(cx, cy, r, A, B) : arco(cx, cy, r, B, A).reverse(); P.push(...L.slice(1, -1)); } if (cerr && n > 2) P.push([V[0].x, V[0].y]); return P; };
  const texto = (c, m, s, p, rot, h, an, wf) => { s = String(s || ''); if (!s || !p || !h) return; const q = M(m, [p.x, p.y]), e = Math.hypot(m[2], m[3]) || 1, a = Math.atan2(m[1], m[0]); X.push([s, r2(q[0]), r2(q[1]), r2(rot + a), r2(h * e), c, an || 0]); };
  const PK = /^(\+ PK|01 Alineación|PK|03\.-CG_ALINEAMIENTO TEXTO)$/;
  function pinta(e, m, c, prof) {
    const l = CAPA[e.layer]; if (e.isVisible === false || l && (l.off || l.frozen) || PK.test(e.layer) && e.type !== 'INSERT') return; const k = col(e, c), pl = (P, w) => { if (P.length > 1) pon(k, tipo(e, c) ? 'd' : 'l', w ? r2(w * Math.hypot(m[0], m[1])) : 0, P.map(p => M(m, p))); };
    switch (e.type) {
      case 'LINE': pl([[e.startPoint.x, e.startPoint.y], [e.endPoint.x, e.endPoint.y]]); break;
      case 'LWPOLYLINE': { const V = e.vertices || [], f = e.flag || 0; pl(panza(V, (f & 513) > 0), e.constantWidth || (V[0] && V[0].startWidth) || 0); break; }
      case 'POLYLINE2D': case 'POLYLINE3D': { const V = (e.vertices || []).filter(v => !((v.flag || 0) & 16 && (e.flag || 0) & 4)); pl(panza(V, ((e.flag || 0) & 1) > 0), e.startWidth || 0); break; }
      case 'ARC': pl(arco(e.center.x, e.center.y, e.radius, e.startAngle, e.endAngle)); break;
      case 'CIRCLE': pl(arco(e.center.x, e.center.y, e.radius, 0, 2 * Math.PI)); break;
      case 'ELLIPSE': { const a = e.majorAxisEndPoint, q = e.axisRatio, P = []; let b = e.endAngle; while (b <= e.startAngle) b += 2 * Math.PI; for (let i = 0; i <= 40; i++) { const t = e.startAngle + (b - e.startAngle) * i / 40; P.push([e.center.x + a.x * Math.cos(t) - a.y * q * Math.sin(t), e.center.y + a.y * Math.cos(t) + a.x * q * Math.sin(t)]); } pl(P); break; }
      case 'SPLINE': { const V = (e.fitPoints && e.fitPoints.length ? e.fitPoints : e.controlPoints) || []; pl(V.map(v => [v.x, v.y])); break; }
      case 'SOLID': case '3DFACE': { const Q = [e.corner1, e.corner2, e.corner4 || e.corner3, e.corner3].filter(Boolean).map(p => M(m, [p.x, p.y])); if (Q.length > 2) pon(k, e.type === 'SOLID' ? 'f' : 'l', 0, Q.concat([Q[0]])); break; }
      case 'HATCH': (e.boundaryPaths || []).forEach(b => { let P = []; if (b.vertices && b.vertices.length) P = panza(b.vertices, true); else (b.edges || []).forEach(z => { if (z.type === 1) P.push([z.start.x, z.start.y], [z.end.x, z.end.y]); else if (z.type === 2) { const a = z.isCCW === false || z.isCCW === 0 ? arco(z.center.x, z.center.y, z.radius, -z.endAngle, -z.startAngle).reverse() : arco(z.center.x, z.center.y, z.radius, z.startAngle, z.endAngle); P.push(...a); } else if (z.controlPoints) z.controlPoints.forEach(q => P.push([q.x, q.y])); }); if (P.length > 2) pon(k, e.solidFill ? 'f' : 'h', 0, P.map(p => M(m, p))); }); break;
      case 'TEXT': { const t = e.text && typeof e.text === 'object' ? e.text : e, ha = e.halign || t.halign || 0, va = e.valign || t.valign || 0, p = (ha || va) && t.endPoint && (t.endPoint.x || t.endPoint.y) ? t.endPoint : t.startPoint || e.startPoint; texto(k, m, S(e.text), p, t.rotation || e.rotation || 0, t.textHeight || e.textHeight, ha === 1 || ha === 4 ? (va === 2 || ha === 4 ? 5 : 8) : ha === 2 ? 9 : 7); break; }
      case 'MTEXT': { const d = e.direction, r = d && (d.x || d.y) ? Math.atan2(d.y, d.x) : e.rotation || 0; texto(k, m, S(e.text), e.insertionPoint, r, e.textHeight, e.attachmentPoint || 1); break; }
      case 'MULTILEADER': { const P = []; (e.leaderSections || []).forEach(s => (s.leaderLines || []).forEach(z => { const V = (z.vertices || []).map(v => [v.x, v.y]); if (s.lastLeaderLinePoint) { V.push([s.lastLeaderLinePoint.x, s.lastLeaderLinePoint.y]); if (s.doglegVector && s.doglegLength) V.push([s.lastLeaderLinePoint.x + s.doglegVector.x * s.doglegLength, s.lastLeaderLinePoint.y + s.doglegVector.y * s.doglegLength]); } P.push(V); })); P.forEach(p => pl(p)); if (e.textContent && e.textAnchor) texto(k, m, S(e.textContent), e.textAnchor, e.textDirection ? Math.atan2(e.textDirection.y, e.textDirection.x) : e.textRotation || 0, e.textHeight, 1); break; }
      case 'LEADER': pl((e.vertices || []).map(v => [v.x, v.y])); break;
      case 'DIMENSION': { const b = BLO[e.name]; if (b) (b.entities || []).forEach(x => x.type !== 'POINT' && pinta(x, m, { col: k, capa: e.layer }, prof + 1)); break; }
      case 'INSERT': { const b = BLO[e.name]; if (!b || prof > 6 || PK.test(e.layer) && /STTN|TICK/i.test(e.name) || /^(PL-STTN|AeccTick)/.test(e.name)) return; const r = e.rotation || 0, cs = Math.cos(r), sn = Math.sin(r), sx = e.xScale || 1, sy = e.yScale || 1, o = b.basePoint || { x: 0, y: 0 }, nc = Math.max(1, e.columnCount || 1), nr = Math.max(1, e.rowCount || 1);
        for (let i = 0; i < Math.min(nc * nr, 200); i++) { const cx = (i % nc) * (e.columnSpacing || 0), ry = Math.floor(i / nc) * (e.rowSpacing || 0), q = [cs * sx, sn * sx, -sn * sy, cs * sy, e.insertionPoint.x + cs * cx - sn * ry, e.insertionPoint.y + sn * cx + cs * ry]; q[4] -= q[0] * o.x + q[2] * o.y; q[5] -= q[1] * o.x + q[3] * o.y; const mm = por(m, q); (b.entities || []).forEach(x => pinta(x, mm, { col: k, capa: e.layer === '0' && c.capa ? c.capa : e.layer }, prof + 1)); } break; }
    }
  }
  (mod.entities || []).forEach(e => { try { pinta(e, [1, 0, 0, 1, 0, 0], {}, 0); } catch (x) {} });
  /* sin lámina, la ventana es donde está la mayor parte del dibujo */
  let v = vista; if (!v) { const x = [], y = []; for (const id in G) G[id].forEach(P => { x.push(P[0][0]); y.push(P[0][1]); }); if (!x.length) return null; x.sort((a, b) => a - b); y.sort((a, b) => a - b); const q = (L, f) => L[Math.floor((L.length - 1) * f)]; v = [q(x, .03) - 30, q(y, .03) - 30, q(x, .97) + 30, q(y, .97) + 30].map(Math.round); }
  const d = Object.keys(G).map(id => { const [k, c, w] = id.split('|'), ya = new Set(); let s = '', n = 0; G[id].forEach(P => { let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const p of P) { if (p[0] < x0) x0 = p[0]; if (p[0] > x1) x1 = p[0]; if (p[1] < y0) y0 = p[1]; if (p[1] > y1) y1 = p[1]; }
    if (!(x1 >= v[0] && x0 <= v[2] && y1 >= v[1] && y0 <= v[3]) || Math.hypot(x1 - x0, y1 - y0) < .3 && k !== 'f') return; const L = aliviana(P, .08); let px = 0, py = 0, u = ''; L.forEach((p, i) => { const x = Math.round((p[0] - v[0]) * 10), y = Math.round((v[3] - p[1]) * 10); if (!i) u = 'M' + x + ' ' + y + 'l'; else { if (x === px && y === py) return; const a = x - px, b = y - py; u += (/[l]$/.test(u) || a < 0 ? '' : ' ') + a + (b < 0 ? '' : ' ') + b; } px = x; py = y; }); if (/l$/.test(u) || ya.has(u)) return; ya.add(u); s += u; n++; }); return { k, c, w: +w, n, s }; }).filter(x => x.n);
  const orden = 'hfdl'; d.sort((a, b) => (a.w >= 1) - (b.w >= 1) || orden.indexOf(a.k) - orden.indexOf(b.k) || b.n - a.n);
  const x = X.map(t => { t[0] = t[0].replace(/\\P/g, '\n').replace(/\\[A-Za-z][^;\\{}]*;/g, '').replace(/\\[LlOoKk~]/g, '').replace(/[{}]/g, '').replace(/%%[uUoO]/g, '').replace(/%%[dD]/g, '°').replace(/%%[cC]/g, 'Ø').replace(/%%%/g, '%').replace(/Ò/g, 'Ó').trim(); return t; }).filter(t => t[0] && t[1] >= v[0] - 5 && t[1] <= v[2] + 5 && t[2] >= v[1] - 5 && t[2] <= v[3] + 5).map(t => [t[0], r2(t[1] - v[0]), r2(v[3] - t[2]), t[3], t[4], t[5], t[6]]);
  return { v, d, x };
}
/* quita puntos que no cambian la forma */
function aliviana(P, t) { if (P.length < 3) return P; const k = new Uint8Array(P.length); k[0] = k[P.length - 1] = 1; const pila = [[0, P.length - 1]]; while (pila.length) { const [i, j] = pila.pop(), a = P[i], b = P[j], dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy); let m = 0, q = 0; for (let n = i + 1; n < j; n++) { const p = P[n], d = L ? Math.abs((p[0] - a[0]) * dy - (p[1] - a[1]) * dx) / L : Math.hypot(p[0] - a[0], p[1] - a[1]); if (d > m) { m = d; q = n; } } if (m > t) { k[q] = 1; pila.push([i, q], [q, j]); } } return P.filter((_, i) => k[i]); }

self.onmessage = async ev => { const { id, datos } = ev.data;
  try {
    lib = lib || await LibreDwg.create(new URL('wasm', self.location.href).href);
    const dwg = lib.dwg_read_data(datos, Dwg_File_Type.DWG); if (!dwg) throw new Error('El archivo no se pudo abrir como DWG.');
    const db = lib.convert(dwg), U = [], S = t => t && typeof t === 'object' ? t.text : t;
    for (const e of db.entities) {
      if (e.type === 'TEXT' || e.type === 'MTEXT') { const t = e.text, p = e.startPoint || e.insertionPoint || (t && t.startPoint); if (!p) continue; let r = e.rotation || 0; const d = e.type === 'MTEXT' && (e.direction || (t && t.direction)); if (d) r = Math.atan2(d.y || 0, d.x == null ? 1 : d.x); U.push({ t: 'T', k: e.type, l: e.layer, s: S(t) || '', x: p.x, y: p.y, r }); }
      else if (e.type === 'LWPOLYLINE' || e.type === 'POLYLINE3D' || e.type === 'POLYLINE2D') { const f = e.flag || 0, lw = e.type === 'LWPOLYLINE'; U.push({ t: 'P', k: lw ? 'LW' : 'PL', l: e.layer, v: (e.vertices || []).map(p => [p.x, p.y]), c: lw ? (f & 513) > 0 : (f & 1) > 0 }); }
      else if (e.type === 'LINE') U.push({ t: 'P', k: 'L', l: e.layer, v: [[e.startPoint.x, e.startPoint.y], [e.endPoint.x, e.endPoint.y]] });
      else if (e.type === 'MULTILEADER') { let q = null; try { q = e.leaderSections[0].leaderLines[0].vertices[0]; } catch (x) {} U.push({ t: 'M', l: e.layer, s: S(e.textContent) || '', x: q && q.x, y: q && q.y }); }
    }
    let dib = null; try { dib = dibujo(db); } catch (x) {}
    try { lib.dwg_free(dwg); } catch (x) {}
    self.postMessage({ id, ents: U, dib });
  } catch (e) { self.postMessage({ id, error: String((e && e.message) || e) }); }
};
