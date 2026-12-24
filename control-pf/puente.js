/* Conecta la página de PF con la cuenta de QC Digital. Usa la misma sesión
   que login.html y app-inicio.html ('cizdt_sesion') y guarda cada documento
   en la tabla pf_documentos, donde la base solo deja ver lo propio. */
(() => {
const URL_SB = 'https://wbdmlwmnmompoamvlant.supabase.co', CLAVE = 'sb_publishable_0SWuQqmBvxJYNKIal8MQNQ_NbyEMCCe', K = 'cizdt_sesion';
const REST = URL_SB + '/rest/v1/', YO = 'control-pf.html';
let ses = null, saliendo = false, refresco = null;
const lee = () => { try { return JSON.parse(localStorage.getItem(K) || 'null'); } catch { return null; } };
const aLogin = () => { if (saliendo) return; saliendo = true; location.replace('login.html?volver=' + encodeURIComponent(YO + location.hash)); };
const estado = (t, mal) => { const e = document.getElementById('cta'); if (!e) return; e.classList.toggle('mal', !!mal); e.textContent = t; };
const vencida = () => { const e = new Error('Tu sesión venció.'); e.vencida = true; return e; };

ses = lee();
if (!ses?.refresh) { aLogin(); }
else {
  // el borrador vive en el navegador: si entra otra cuenta en el mismo equipo, no lo hereda
  try { if (localStorage.getItem('pf-cuenta') !== ses.uid) { Object.keys(localStorage).filter(k => k.startsWith('pf:')).forEach(k => localStorage.removeItem(k)); localStorage.setItem('pf-cuenta', ses.uid); } } catch {}
}

async function refrescar(usado) {
  // otra pestaña pudo renovarla antes: la clave de renovación sirve una sola vez
  const g = lee(); if (g && g.uid !== ses.uid) throw vencida();
  if (g?.access && g.access !== usado) { ses = g; return; }
  const r = await fetch(URL_SB + '/auth/v1/token?grant_type=refresh_token', { method: 'POST', headers: { apikey: CLAVE, 'Content-Type': 'application/json' }, body: JSON.stringify({ refresh_token: ses.refresh }) });
  if (!r.ok) {
    if (![400, 401, 403].includes(r.status)) throw new Error('Sin respuesta del servidor');
    const h = lee(); if (h?.uid === ses.uid && h.access !== usado) { ses = h; return; }
    localStorage.removeItem(K); estado('Tu sesión venció. Recarga la página para entrar de nuevo.', true); throw vencida();
  }
  const j = await r.json();
  ses = { ...ses, access: j.access_token, refresh: j.refresh_token || ses.refresh, vence: Date.now() + (j.expires_in || 3600) * 1000 };
  localStorage.setItem(K, JSON.stringify(ses));
}
const renueva = usado => refresco ??= refrescar(usado).finally(() => { refresco = null; });

async function pide(ruta, o = {}, otra) {
  if (!otra && ses.vence && Date.now() > ses.vence - 60000) await renueva(ses.access);
  const con = ses.access;
  let r; try { r = await fetch(REST + ruta, { ...o, headers: { apikey: CLAVE, Authorization: 'Bearer ' + con, 'Content-Type': 'application/json', ...o.headers } }); }
  catch (e) { estado('Sin conexión. Lo que cambies ahora no queda guardado en tu cuenta.', true); throw e; }
  if (r.status === 401 && !otra) { await renueva(con); return pide(ruta, o, true); }
  if (!r.ok) { const j = await r.json().catch(() => null); throw new Error(j?.message || 'Error ' + r.status); }
  estado('Conectado como ' + ses.email);
  const t = await r.text(); return t ? JSON.parse(t) : null;
}

const conocidos = new Map(); // PF ya leídos: evita volver a pedir cada uno al guardar cientos
const foto = d => ({ exists: d !== undefined, data: () => d });
// junta lo que se guarda casi al mismo tiempo en un solo envío
let cola = null;
function guarda(ruta, datos) {
  if (!cola) { const c = cola = { m: new Map() }; c.p = new Promise(r => setTimeout(r, 25)).then(async () => { cola = null; await pide('pf_documentos?on_conflict=user_id,ruta', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify([...c.m].map(([ruta, datos]) => ({ user_id: ses.uid, ruta, datos, actualizado_en: new Date().toISOString() }))) }); for (const [k, v] of c.m) if (k.startsWith('pfs/')) conocidos.set(k, v); }); }
  cola.m.set(ruta, JSON.parse(JSON.stringify(datos))); return cola.p;
}
const q = encodeURIComponent;
const db = {
  doc: ruta => ({
    async get() { if (conocidos.has(ruta)) return foto(conocidos.get(ruta)); const j = await pide(`pf_documentos?select=datos&ruta=eq.${q(ruta)}`); return foto(j[0]?.datos); },
    set: v => guarda(ruta, v),
    async delete() { await pide(`pf_documentos?ruta=eq.${q(ruta)}`, { method: 'DELETE', headers: { Prefer: 'return=minimal' } }); conocidos.delete(ruta); }
  }),
  collection: c => ({ async get() {
    const L = []; for (;;) { const j = await pide(`pf_documentos?select=ruta,datos&ruta=like.${q(c + '/*')}&order=ruta.asc&limit=1000&offset=${L.length}`); L.push(...j); if (!j.length) break; }
    if (c === 'pfs') for (const x of L) conocidos.set(x.ruta, x.datos);
    return { docs: L.map(x => foto(x.datos)) };
  } })
};
const downloads = { async save({ filename, data }) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([data])); a.download = filename; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); } };

let abierta; // comprueba una vez que la cuenta tenga acceso
const abre = () => abierta ??= (async () => {
  if (saliendo) return new Promise(() => {});
  let a; try { a = await pide('pf_accesos?select=user_id&limit=1'); }
  catch (e) { if (e.vencida) { aLogin(); return new Promise(() => {}); } throw e; }
  if (!a.length) { document.querySelector('main').innerHTML = '<section><h2>Esta cuenta no tiene acceso</h2><p>Entraste como ' + ses.email.replace(/[<&]/g, '') + '. Pide que habiliten tu cuenta o vuelve al <a href="app-inicio.html">inicio</a>.</p></section>'; document.getElementById('hero').hidden = true; return new Promise(() => {}); }
  return db;
})();
window.claude = { use: async n => n === 'db' ? abre() : n === 'downloads' ? downloads : null };

document.documentElement.dataset.theme = localStorage.getItem('qcd_dark') === '1' ? 'dark' : 'light';
addEventListener('DOMContentLoaded', () => { const b = document.getElementById('tema'), t = () => { b.textContent = document.documentElement.dataset.theme === 'dark' ? 'Modo claro' : 'Modo oscuro'; }; t(); b.onclick = () => { const o = document.documentElement.dataset.theme !== 'dark'; document.documentElement.dataset.theme = o ? 'dark' : 'light'; localStorage.setItem('qcd_dark', o ? '1' : '0'); t(); }; });
if ('serviceWorker' in navigator) addEventListener('load', () => navigator.serviceWorker.register('service-worker.js').catch(() => {}));
})();
