/* Conecta la página de PF con la cuenta de QC Digital. Usa la misma sesión
   que login.html y app-inicio.html ('cizdt_sesion') y guarda cada documento
   en la tabla pf_documentos. Quienes tienen el mismo grupo en pf_accesos trabajan
   sobre los mismos PF; la base no deja ver los de otro grupo ni pisar un cambio ajeno. */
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

let yo = null, gente = new Map(); // mi fila de pf_accesos y los nombres de quienes comparten los PF
const conocidos = new Map(); // PF ya leídos: evita volver a pedir cada uno al guardar cientos
const base = new Map(); // ruta -> { v, datos }: lo que hay guardado, según la última respuesta
const sabe = new Map(); // ruta -> lo que la página tiene en pantalla: si difiere de lo guardado, se juntan los cambios
const foto = d => ({ exists: d !== undefined, data: () => d });
const q = encodeURIComponent, copia = x => x === undefined ? x : JSON.parse(JSON.stringify(x));
const ord = x => Array.isArray(x) ? x.map(ord) : x && typeof x === 'object' ? Object.fromEntries(Object.keys(x).sort().map(k => [k, ord(x[k])])) : x;
const igual = (a, b) => JSON.stringify(ord(a)) === JSON.stringify(ord(b));
// lo que se dejó a medias para pasar a Dalux es de cada persona; todo lo demás es común
const real = r => r === 'config/pasar' && yo.grupo !== ses.uid ? 'config/pasar_' + ses.uid : r;
const anota = x => { base.set(x.ruta, { v: x.actualizado_en, datos: x.datos, por: x.por }); if (x.ruta.startsWith('pfs/')) conocidos.set(x.ruta, x.datos); };
const quien = por => por === ses.uid ? 'Tú, desde otro equipo o pestaña,' : gente.get(por) || 'Otra persona';

let vieja = false; // alguien guardó algo que esta página todavía no muestra
function hayNuevo(por) {
  vieja = true; const e = document.getElementById('nuevo'); if (!e) return;
  e.firstChild.textContent = quien(por) + ' guardó cambios que aquí todavía no ves. '; e.hidden = false;
}
const choque = por => { hayNuevo(por); const e = new Error('Otra persona cambió esto antes. Aprieta «Ver lo nuevo» y repite.'); e.choque = true; return e; };

// Junta dos cambios hechos sobre lo mismo. Devuelve undefined si los dos cambiaron el mismo dato de distinta forma.
let histMal = false; // no se guardaron los completados: tampoco se anota ese Excel como el último
const delExcel = new Set();
function junta(ruta, mio) {
  const antes = sabe.get(ruta), suyo = base.get(ruta)?.datos;
  if (delExcel.has(ruta)) return { ...mio, ok: { ...suyo?.ok, ...mio.ok } }; // manda el último Excel, aunque otra persona haya guardado algo entremedio
  if (ruta === 'config/ultimo' && histMal) return undefined;
  if (igual(antes, suyo) || igual(mio, suyo)) return mio;
  if (/^config\/(vistos|planillaVistos)$/.test(ruta)) { const A = new Set(antes?.k), M = new Set(mio.k), S = new Set(suyo?.k); return { ...mio, k: [...new Set([...S, ...M])].filter(k => S.has(k) && M.has(k) || !A.has(k)) }; }
  if (/^config\/(ultimo|columnas|pasar|tronaduras)/.test(ruta)) return mio;
  if (ruta === 'config/mono') return { F: { ...suyo?.F, ...mio.F }, L: { ...suyo?.L, ...mio.L } }; // dos personas cargaron monografías distintas: quedan las de ambas
  if (ruta === 'config/cambios') { const r = { ...suyo?.D }; for (const k of Object.keys(mio.D)) if (!igual(mio.D[k], antes?.D?.[k])) { if (suyo?.D?.[k] && !igual(suyo.D[k], antes?.D?.[k]) && !igual(suyo.D[k], mio.D[k])) return undefined; r[k] = mio.D[k]; } return { D: r }; } // cada quien cargó una SCT o SDI distinta: quedan las dos
  if (ruta === 'config/tabla' && antes?.filas && suyo?.filas) { // cada quien cargó un plano distinto: quedan los dos
    const t = r => JSON.stringify(ord(r)), A = new Set(antes.filas.map(t)), M = new Set(mio.filas.map(t)), S = new Set(suyo.filas.map(t)), plano = r => String(r.plano).replace(/_(\d+|anterior)$/i, '');
    const toca = (X, L) => new Set([...L.filter(r => !A.has(t(r))), ...antes.filas.filter(r => !X.has(t(r)))].map(plano)), a = toca(M, mio.filas), b = toca(S, suyo.filas);
    if ([...a].some(p => b.has(p))) return undefined;
    return { ...mio, filas: [...suyo.filas.filter(r => !A.has(t(r))), ...mio.filas.filter(r => S.has(t(r)) || !A.has(t(r)))] };
  }
  if (!ruta.startsWith('pfs/') || !antes || !suyo) return undefined;
  const r = {}; for (const k of new Set([...Object.keys(mio), ...Object.keys(suyo)])) {
    const a = antes[k], m = mio[k], s = suyo[k], v = k === 'guardado' || igual(m, s) || igual(s, a) ? m : igual(m, a) ? s : null;
    if (v === null) return undefined; if (v !== undefined) r[k] = v;
  }
  return r;
}
const manda = (docs, juntos) => pide('rpc/pf_guarda2', { method: 'POST', body: JSON.stringify({ app: 72, docs: [...docs].map(([ruta, datos]) => ({ ruta, datos, v: base.get(ruta)?.v ?? null })), juntos }) });
async function envia(m) { // devuelve los errores por ruta
  const mal = new Map(); let faltan = new Map(m);
  for (let i = 0; faltan.size; i++) {
    const va = new Map(); for (const [k, mio] of faltan) { const x = i < 5 ? junta(k, mio) : undefined; if (x === undefined) mal.set(k, choque(base.get(k)?.por)); else va.set(k, x); }
    if (!va.size) break;
    const j = await manda(va, false); faltan = new Map();
    for (const x of j.bien) { anota({ ruta: x.ruta, datos: va.get(x.ruta), actualizado_en: x.v, por: ses.uid }); if (!igual(va.get(x.ruta), m.get(x.ruta))) hayNuevo(otro); sabe.set(x.ruta, m.get(x.ruta)); }
    for (const x of j.malos) { if (x.por) otro = x.por; base.set(x.ruta, { v: x.v ?? undefined, datos: x.datos ?? undefined, por: x.por }); faltan.set(x.ruta, m.get(x.ruta)); }
  }
  return mal;
}
let otro = null;
// junta lo que se guarda casi al mismo tiempo en un solo envío, y manda los envíos de a uno
let cola = null, fila = Promise.resolve();
const enFila = f => { const p = fila.then(f); fila = p.catch(() => {}); return p; };
async function guarda(ruta, datos) {
  ruta = real(ruta); datos = copia(datos); if (datos._x) { delExcel.add(ruta); delete datos._x; } else delExcel.delete(ruta);
  if (!cola) { const c = cola = { m: new Map() }; c.p = new Promise(r => setTimeout(r, 25)).then(() => { cola = null; return enFila(() => envia(c.m)); }); }
  cola.m.set(ruta, copia(datos)); const mal = (await cola.p).get(ruta); if (mal) throw mal;
}
// los completados van en varias partes: se guardan todas juntas al final, para no mezclar dos Excel
const partes = new Map();
async function guardaPartes(n) {
  const m = new Map([...partes, ['config/hist', copia(n)]]), j = await enFila(() => manda(m, true));
  if (j.malos.length) { for (const x of j.malos) base.set(x.ruta, { v: x.v ?? undefined, datos: x.datos ?? undefined, por: x.por }); histMal = true; const e = new Error('Otra persona cargó otro Excel.'); e.choque = true; throw e; } histMal = false;
  for (const x of j.bien) anota({ ruta: x.ruta, datos: m.get(x.ruta), actualizado_en: x.v, por: ses.uid }); partes.clear();
}
let hist = null;
const leePartes = () => hist ??= pide('pf_documentos?select=ruta,datos,actualizado_en,por&ruta=like.config/hist*&user_id=eq.' + yo.grupo).then(L => { L.forEach(anota); setTimeout(() => { hist = null; }, 5000); return new Map(L.map(x => [x.ruta, x.datos])); }, e => { hist = null; throw e; });
const db = {
  doc: ruta => ({
    async get() {
      if (/^config\/hist/.test(ruta)) return foto(copia((await leePartes()).get(ruta)));
      if (conocidos.has(ruta)) return foto(conocidos.get(ruta));
      const r = real(ruta), j = await pide(`pf_documentos?select=ruta,datos,actualizado_en,por&user_id=eq.${yo.grupo}&ruta=eq.${q(r)}`); j.forEach(anota); if (!r.startsWith('pfs/')) sabe.set(r, copia(j[0]?.datos)); return foto(copia(j[0]?.datos));
    },
    async set(v) { if (/^config\/hist-/.test(ruta)) { partes.set(ruta, copia(v)); return; } if (ruta === 'config/hist') return guardaPartes(v); return guarda(ruta, v); },
    delete: () => enFila(async () => {
      const r = real(ruta), b = base.get(r); if (!b) return;
      const j = await pide(`pf_documentos?select=ruta&user_id=eq.${yo.grupo}&ruta=eq.${q(r)}&actualizado_en=eq.${q(b.v)}`, { method: 'DELETE', headers: { Prefer: 'return=representation' } });
      if (!j?.length) { const k = await pide(`pf_documentos?select=por&user_id=eq.${yo.grupo}&ruta=eq.${q(r)}`); if (k.length) throw choque(k[0].por); }
      conocidos.delete(r); base.delete(r); sabe.delete(r);
    })
  }),
  collection: c => ({ async get() {
    const L = []; for (;;) { const j = await pide(`pf_documentos?select=ruta,datos,actualizado_en,por&user_id=eq.${yo.grupo}&ruta=like.${q(c + '/*')}&order=ruta.asc&limit=1000&offset=${L.length}`); L.push(...j); if (!j.length) break; }
    L.forEach(x => { anota(x); sabe.set(x.ruta, copia(x.datos)); }); return { docs: L.map(x => foto(x.datos)) };
  } })
};
// mira cada tanto si la otra persona guardó algo
let desde = null, mirando = false;
async function mira() {
  if (!yo || !desde || vieja || mirando || document.hidden) return; mirando = true;
  try { await enFila(async () => {
    const j = await pide(`pf_documentos?select=ruta,actualizado_en,por&user_id=eq.${yo.grupo}&actualizado_en=gt.${q(desde)}&order=actualizado_en.asc&limit=1000`);
    const o = j.find(x => !/^config\/(pasar|columnas|ultimo|planillaVistos|mono)/.test(x.ruta) && base.get(x.ruta)?.v !== x.actualizado_en && !(x.ruta === 'config/vistos' && x.por === ses.uid));
    if (j.length) desde = j[j.length - 1].actualizado_en; if (o) hayNuevo(o.por);
  }); } catch {} mirando = false;
}
setInterval(mira, 30000); addEventListener('visibilitychange', mira);
/* una pestaña que quedó abierta desde antes de publicar sigue con las reglas viejas: se revisa al volver a ella, cada 10 minutos y antes de cargar un Excel */
const versionDe = t => /lote\.js\?v=(\w+)/.exec(t)?.[1], miVersion = versionDe([...document.scripts].map(s => s.src).join(' ')) || versionDe(document.documentElement.innerHTML); let revisada = 0;
async function hayVersion() { try { const r = await fetch('control-pf.html', { cache: 'no-store' }), v = r.ok && versionDe(await r.text()); const m = versionDe([...document.scripts].map(s => s.src).join(' ')) || miVersion; return !!(v && m && v !== m); } catch { return false; } }
window.versionVieja = async () => { if (!await hayVersion()) return false; const k = 'pf-act', a = +sessionStorage.getItem(k) || 0; if (Date.now() - a < 120000) return false; sessionStorage.setItem(k, Date.now()); setTimeout(() => location.reload(), 2500); return true; };
async function avisaVersion() { if (document.hidden || Date.now() - revisada < 600000) return; revisada = Date.now(); if (await hayVersion()) { const e = document.getElementById('nuevo'); if (e) { e.firstChild.textContent = 'Hay una versión nueva de esta herramienta. '; e.lastChild.textContent = 'Actualizar'; e.hidden = false; } } }
addEventListener('load', () => setTimeout(avisaVersion, 4000)); setInterval(avisaVersion, 60000); addEventListener('visibilitychange', avisaVersion);
const downloads = { async save({ filename, data }) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([data])); a.download = filename; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); } };

let abierta; // comprueba una vez que la cuenta tenga acceso
const abre = () => abierta ??= (async () => {
  if (saliendo) return new Promise(() => {});
  let a; try { a = await pide('pf_accesos?select=user_id,grupo,nombre'); yo = a.find(x => x.user_id === ses.uid); a.forEach(x => gente.set(x.user_id, x.nombre)); if (yo) desde = (await pide(`pf_documentos?select=actualizado_en&user_id=eq.${yo.grupo}&order=actualizado_en.desc&limit=1`))[0]?.actualizado_en || '2000-01-01'; }
  catch (e) { if (e.vencida) { aLogin(); return new Promise(() => {}); } throw e; }
  if (!yo) { document.querySelector('main').innerHTML = '<section><h2>Esta cuenta no tiene acceso</h2><p>Entraste como ' + ses.email.replace(/[<&]/g, '') + '. Pide que habiliten tu cuenta o vuelve al <a href="app-inicio.html">inicio</a>.</p></section>'; document.getElementById('hero').hidden = true; return new Promise(() => {}); }
  return db;
})();
window.claude = { use: async n => n === 'db' ? abre() : n === 'downloads' ? downloads : null };

document.documentElement.dataset.theme = localStorage.getItem('qcd_dark') === '1' ? 'dark' : 'light';
addEventListener('DOMContentLoaded', () => { document.querySelector('#nuevo button').onclick = () => location.reload(); const b = document.getElementById('tema'), t = () => { b.textContent = document.documentElement.dataset.theme === 'dark' ? 'Modo claro' : 'Modo oscuro'; }; t(); b.onclick = () => { const o = document.documentElement.dataset.theme !== 'dark'; document.documentElement.dataset.theme = o ? 'dark' : 'light'; localStorage.setItem('qcd_dark', o ? '1' : '0'); t(); }; });
if ('serviceWorker' in navigator) addEventListener('load', () => navigator.serviceWorker.register('service-worker.js').catch(() => {}));
})();
