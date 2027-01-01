/* ======================================================================
   v2/base.js — sesión y datos del Inicio nuevo (inicio-v2.html)
   28-12-2026. No modifica ninguna página de la app actual.

   - Usa la MISMA sesión que login.html, app-inicio.html y Control PF.
   - bitacora-datos.js necesita SB, SB_URL, SB_KEY, almacen, pedirRed y
     leerJSON como globales: por eso se definen aquí con esos nombres.
   - Este repositorio es público: aquí no va ningún dato de protocolos.
     Todo se lee de la base, con la cuenta de cada persona.
   ====================================================================== */
const SB_URL = 'https://wbdmlwmnmompoamvlant.supabase.co';
const SB_KEY = 'sb_publishable_0SWuQqmBvxJYNKIal8MQNQ_NbyEMCCe';
const CLAVE_SESION = 'cizdt_sesion';

const almacen = (function(){
  const mem = {}; let ok = false;
  try { localStorage.setItem('__t','1'); localStorage.removeItem('__t'); ok = true; } catch(e){}
  return {
    get(k){ try { return ok ? localStorage.getItem(k) : (k in mem ? mem[k] : null); } catch(e){ return k in mem ? mem[k] : null; } },
    set(k,v){ try { ok ? localStorage.setItem(k,v) : (mem[k]=v); } catch(e){ mem[k]=v; } },
    del(k){ try { ok ? localStorage.removeItem(k) : delete mem[k]; } catch(e){} }
  };
})();
async function pedirRed(url, opts){
  try { return await fetch(url, opts); }
  catch(e){ const err = new Error('__SIN_SENAL__'); err.red = true; throw err; }
}
async function leerJSON(r){
  const t = await r.text(); if(t === '') return null;
  try { return JSON.parse(t); } catch(e){ throw new Error('La respuesta no vino de la base.'); }
}

const SB = {
  ses: null, renovando: null,
  leer(){ try { return JSON.parse(almacen.get(CLAVE_SESION) || 'null'); } catch(e){ return null; } },
  cargar(){ this.ses = this.leer(); return this.ses; },
  limpiar(){ this.ses = null; almacen.del(CLAVE_SESION); },
  /* La clave de renovación sirve una sola vez: si otra pestaña (o una
     herramienta abierta dentro de esta) ya la usó, se toma la sesión nueva. */
  refrescar(){ return this.renovando = this.renovando || this._refrescar().finally(() => { this.renovando = null; }); },
  async _refrescar(){
    const usado = this.ses && this.ses.access, g = this.leer();
    if(!this.ses || !this.ses.refresh) throw new Error('Sesion expirada');
    if(g && g.uid === this.ses.uid && g.access !== usado){ this.ses = g; if(!g.vence || g.vence > Date.now() + 60000) return g; }
    const r = await pedirRed(SB_URL + '/auth/v1/token?grant_type=refresh_token', { method:'POST', headers:{ apikey:SB_KEY, 'Content-Type':'application/json' }, body: JSON.stringify({ refresh_token: this.ses.refresh }) });
    const j = await leerJSON(r);
    if(!r.ok){
      if([400,401,403].indexOf(r.status) < 0) throw new Error('El servidor no responde');
      const h = this.leer(); if(h && h.uid === this.ses.uid && h.access !== this.ses.access){ this.ses = h; return h; }
      throw new Error('Sesion expirada');
    }
    this.ses = Object.assign({}, this.ses, { access:j.access_token, refresh:j.refresh_token || this.ses.refresh, vence: Date.now() + (j.expires_in || 3600)*1000 });
    almacen.set(CLAVE_SESION, JSON.stringify(this.ses)); return this.ses;
  },
  async pide(ruta, o, otra){
    if(!otra && this.ses.vence && Date.now() > this.ses.vence - 60000) await this.refrescar();
    const r = await pedirRed(SB_URL + '/rest/v1/' + ruta, Object.assign({}, o, { headers: Object.assign({ apikey:SB_KEY, Authorization:'Bearer ' + this.ses.access, 'Content-Type':'application/json' }, o && o.headers) }));
    if(r.status === 401 && !otra){ await this.refrescar(); return this.pide(ruta, o, true); }
    const j = await leerJSON(r);
    if(!r.ok) throw new Error((j && j.message) || 'Error ' + r.status);
    return j;
  }
};

/* ---------- Guardado grande en el teléfono (IndexedDB) ---------- */
const CAJA = {
  bd: null,
  abre(){ return this.bd = this.bd || new Promise((si, no) => { const q = indexedDB.open('qcd_v2', 1); q.onupgradeneeded = () => q.result.createObjectStore('c'); q.onsuccess = () => si(q.result); q.onerror = () => no(q.error); }); },
  async _(modo, f){ const d = await this.abre(); return new Promise((si, no) => { const t = d.transaction('c', modo), q = f(t.objectStore('c')); t.oncomplete = () => si(q && q.result); t.onerror = t.onabort = () => no(t.error); }); },
  get(k){ return this._('readonly', s => s.get(k)).catch(() => undefined); },
  set(k, v){ return this._('readwrite', s => s.put(v, k)).then(() => true, () => false); },
  del(k){ return this._('readwrite', s => s.delete(k)).catch(() => {}); },
  claves(){ return this._('readonly', s => s.getAllKeys()).then(x => x || [], () => []); },
  borraTodo(){ return this._('readwrite', s => s.clear()).catch(() => {}); }
};

/* ======================================================================
   PF — resultado de la revisión de protocolos.
   Las reglas NO se copian: se leen de control-pf/nucleo.js y lote.js cada
   vez, así un cambio en Control PF vale también aquí.
   ====================================================================== */
const PFV = (function(){
  let motor = null, grupo = null, vDe = {};
  const NIV = n => ({ P:'P', H:'H', I:'I', E:'E', A:'A' })[String(n || '').trim()[0]] || '';

  async function cargaMotor(){
    if(motor) return motor;
    const txt = async f => { const r = await fetch(f, { cache:'no-cache' }); if(!r.ok) throw new Error('No se pudo leer ' + f); return r.text(); };
    const [nucleo, lote, app] = await Promise.all(['control-pf/nucleo.js','control-pf/lote.js','control-pf/app.js'].map(txt));
    const L = lote.split('\n'), i = L.findIndex(l => l.startsWith('function revisarLote')), j = L.findIndex((l, k) => k > i && l === '}');
    const sueltas = L.filter(l => /^(const claveV|const agrupa|const mezcla|const frente|let vistosB)/.test(l)), estira = app.match(/^const estira = .*$/m);
    if(i < 0 || j < 0 || !estira) throw new Error('Control PF cambió de forma');
    motor = new Function('D', nucleo + '\n' + estira[0] + '\n' + sueltas.join('\n') + '\n' + L.slice(i, j + 1).join('\n') + `
      const todos = D.todos.length ? D.todos : [];
      D.hist.forEach(h => todos.push(...estira(h)));
      const M = new Map(); todos.forEach(p => M.set(nPF(p.pf), p)); D.pfs.forEach(p => M.set(nPF(p.pf), p));
      const T = [...M.values()].filter(p => !p.borrado), PF = { todos: () => T, tabla: () => D.tabla };
      if (typeof ponExcepciones === 'function') ponExcepciones(D.exc || {});
      if (typeof ponCambios === 'function') ponCambios(D.cam || {});
      vistosB = Object.fromEntries((D.vistos || []).map(k => [k, 1]));
      const arch = new Set((D.ultimo?.pfs || []).map(String));
      let V = T.filter(p => !p.parcial && (!arch.size || arch.has(nPF(p.pf)))); if (!V.length) V = T.filter(p => !p.parcial);
      const X = revisarLote(V.filter(p => !cerrado(p)), historia(T).filter(h => !h.ps.every(cerrado))), R = new Map(X.map(x => [nPF(x.p.pf), x]));
      const y = A => A.map(z => [z.t, z.d]);
      return V.map(p => { const x = R.get(nPF(p.pf)), a = mm(p.pkIni), b = mm(p.pkFin); return {
        n: nPF(p.pf), id: ('pf-' + nPF(p.pf)).replace(/[^\\w-]/g, '_'), l: String(p.labor || 'Sin labor'), nv: p.nivel || '', e: x ? x.c : 'C', a: a == null ? null : a / 1000, b: b == null ? null : b / 1000,
        cr: p.creada || p.fecha || '', m2: mm(p.m_m2) == null ? null : mm(p.m_m2) / 1000, dir: p.dir || '', o: x ? y(x.o) : [], v: x ? y(x.v) : [], i: x ? y(x.i) : [] }; });`);
    return motor;
  }

  const enLista = L => 'in.(' + L.map(r => '"' + r + '"').join(',') + ')';
  /* Baja solo lo que cambió: el resto queda guardado en el teléfono. */
  async function documentos(){
    const K = 'pf|' + SB.ses.uid, c = (await CAJA.get(K)) || {}, V = [];
    for(;;){ const j = await SB.pide(`pf_documentos?select=ruta,actualizado_en&user_id=eq.${grupo}&order=ruta.asc&limit=1000&offset=${V.length}`); V.push(...j); if(j.length < 1000) break; }
    const sirve = r => /^pfs\//.test(r) || /^config\/(hist(-\d+)?|tabla|ultimo|vistos|excepciones|cambios|tronaduras|resumen|ubicaciones)$/.test(r);
    const hay = V.filter(x => sirve(x.ruta)), faltan = hay.filter(x => !c[x.ruta] || c[x.ruta].v !== x.actualizado_en).map(x => x.ruta), n = {};
    for(let i = 0; i < faltan.length; i += 40){
      const j = await SB.pide(`pf_documentos?select=ruta,datos,actualizado_en&user_id=eq.${grupo}&ruta=${encodeURIComponent(enLista(faltan.slice(i, i + 40)))}`);
      j.forEach(x => { c[x.ruta] = { v: x.actualizado_en, d: x.datos }; });
    }
    hay.forEach(x => { if(c[x.ruta]) n[x.ruta] = c[x.ruta]; });
    if(faltan.length || Object.keys(c).length !== hay.length) await CAJA.set(K, n);
    return n;
  }

  const guarda = (ruta, datos) => SB.pide('rpc/pf_guarda', { method:'POST', body: JSON.stringify({ docs:[{ ruta, datos, v: vDe[ruta] || null }], juntos:false }) })
    .then(j => { const b = (j.bien || [])[0], m = (j.malos || [])[0]; if(b) vDe[ruta] = b.v; if(m) vDe[ruta] = m.v || null; return { ok: !!b, otro: m ? m.datos : null }; });

  /* Compara con el Excel anterior. El primer Excel solo deja la base. */
  function compara(act, prev){
    if(!prev) return null;
    const r = { corregidos:[], nuevosErr:[], igual:[], nuevos:[], completados:[] };
    act.forEach(p => { const a = prev[p.n];
      if(a === undefined){ if(p.e !== 'C') r.nuevos.push(p.n); return; }
      if(p.e === 'C'){ if(a !== 'C') r.completados.push(p.n); return; }
      if(a === 'o' && p.e !== 'o') r.corregidos.push(p.n);
      else if(a === 'o') r.igual.push(p.n);
      else if(p.e === 'o') r.nuevosErr.push(p.n); });
    return r;
  }

  async function lee(){
    if(grupo === null){ const a = await SB.pide('pf_accesos?select=grupo&user_id=eq.' + SB.ses.uid); grupo = a[0] ? a[0].grupo : ''; }
    if(!grupo) return { acceso:false };
    const [D, f] = await Promise.all([documentos(), cargaMotor()]), d = r => D[r] && D[r].d;
    Object.keys(D).forEach(r => { vDe[r] = D[r].v; });
    const hist = []; for(let i = 0; i < ((d('config/hist') || {}).n || 0); i++) if(d('config/hist-' + i)) hist.push(d('config/hist-' + i));
    const ult = d('config/ultimo') || null;
    const L = f({ todos:[], hist, pfs: Object.keys(D).filter(r => /^pfs\//.test(r)).map(d), tabla: (d('config/tabla') || {}).filas || [], exc: d('config/excepciones'), cam: d('config/cambios'), vistos: (d('config/vistos') || {}).k, ultimo: ult }).map(p => Object.assign(p, { nv: NIV(p.nv) }));
    /* foto del resultado por cada Excel, para poder decir qué cambió */
    const clave = ult ? ult.nombre + '|' + D['config/ultimo'].v : '', res = {}; L.forEach(p => { res[p.n] = p.e; });
    let R = d('config/resumen') || null, nuevo = null;
    if(clave && L.length){
      if(!R || R.clave !== clave) nuevo = { clave, cuando: ult.cuando, res, prev: R ? R.res : null, prevCuando: R ? R.cuando : null };
      else if(JSON.stringify(R.res) !== JSON.stringify(res)) nuevo = Object.assign({}, R, { res });
      if(nuevo){ R = nuevo; guarda('config/resumen', nuevo).catch(() => {}); }
    }
    return { acceso:true, L, excel: ult ? { nombre: ult.nombre, cuando: ult.cuando, exp: ult.exp || '' } : null, tron: d('config/tronaduras') ? { nombre: d('config/tronaduras').nombre, hasta: d('config/tronaduras').hasta } : null,
      cambios: compara(L, R && R.prev), cambiosDesde: R && R.prevCuando, ubic: (d('config/ubicaciones') || {}).u || {}, leido: Date.now() };
  }

  /* Ubicación de una labor en el plano, compartida entre quienes revisan PF */
  async function ubica(labor, p, actuales){
    let u = Object.assign({}, actuales, { [labor]: p });
    for(let i = 0; i < 3; i++){ const r = await guarda('config/ubicaciones', { u }); if(r.ok) return u; u = Object.assign({}, (r.otro || {}).u, { [labor]: p }); }
    throw new Error('Otra persona está ubicando labores. Intenta de nuevo.');
  }
  return { lee, ubica };
})();
