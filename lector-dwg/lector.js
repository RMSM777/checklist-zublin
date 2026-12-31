/* Lector de DWG para "Cargar plano" de QC Digital.
   Copyright (C) 2026 QC Digital. Este archivo es software libre bajo la GNU GPL v3 (ver LICENSE en esta carpeta),
   igual que la librería que usa: LibreDWG (https://www.gnu.org/software/libredwg/) en la versión web
   @mlightcad/libredwg-web 0.10.4 (https://github.com/mlightcad/libredwg-web).

   Corre aparte de la aplicación, como un programa propio: recibe un archivo .dwg y devuelve, en datos simples,
   sus líneas, textos y llamadas. No conoce nada de QC Digital ni guarda el archivo. */
import { Dwg_File_Type, LibreDwg } from './dist/libredwg-web.js';
let lib = null;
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
    try { lib.dwg_free(dwg); } catch (x) {}
    self.postMessage({ id, ents: U });
  } catch (e) { self.postMessage({ id, error: String((e && e.message) || e) }); }
};
