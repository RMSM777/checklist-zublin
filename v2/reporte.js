/* ======================================================================
   v2/reporte.js — partes, avance y borrador de los reportes (28-12-2026)
   Lo agrega v2/app.js al abrir un reporte desde el Inicio nuevo. Usa las
   funciones del propio reporte; no cambia el código que arma el PDF.
   ====================================================================== */
window.QCDV2 = (function(){
'use strict';
const yo = document.currentScript.dataset, PAG = yo.pag, D = document, R = D.documentElement, W = D.querySelector('.wrap,.contenedor');
const $ = id => D.getElementById(id), q = (s, e) => [...(e || D).querySelectorAll(s)];
R.classList.remove('dark'); R.classList.add('v2');
q('a[href^="app-inicio"]').forEach(a => { if(/men/i.test(a.textContent)) (a.parentElement === D.body ? a : a.parentElement).classList.add('v2-fuera'); });
const codigo = ((D.querySelector('.codigo') || {}).textContent || '').replace(/^\s*c[oó]digo:\s*/i, '').trim();
const firmas = PAG.startsWith('listado-firmas'), conExcel = !!$('zonaReporte');
const se = $('selectorEmpresa'); if(se && W) W.insertBefore(se, W.querySelector('footer'));

/* ---------- partes ---------- */
let P = [], base = new Map();
const parte = t => { const m = /^\s*([A-Z0-9]{1,2})\s*\.?\s*-\s*(.+)$/s.exec(t); return m ? [m[1], m[2].trim()] : ['', t.trim()]; };
const campos = e => q('input:not([type=file]):not([type=button]),select,textarea', e);
const marcas = e => q('button.act,button.activo,button.sel,button.on,button[class*="act-"],button[class*="sel-"]', e).length;
function conDatos(p){
  if(campos(p.el).some(c => { if(!base.has(c)) base.set(c, nuevo(c)); const v = c.type === 'checkbox' || c.type === 'radio' ? c.checked : c.value; return v !== base.get(c) && v !== ''; })) return true;
  if(marcas(p.el) > p.m) return true;
  return q('canvas', p.el).some(c => c._v2) || q('.fotos-grid > *,.foto-item,.fila-foto', p.el).length > 0 || !!q('.dropzone.ok', p.el).length;
}
/* valor con que nace un campo: el que trae el reporte, no uno que escribió la persona */
const nuevo = c => c.type === 'checkbox' || c.type === 'radio' ? c.defaultChecked : c.tagName === 'SELECT' ? ((c.querySelector('option[selected]') || c.options[0] || {}).value || '') : c.defaultValue;
function arma(){
  const L = firmas ? cajasFirmas() : q('.seccion-tit').map(t => ({ el: t.closest('section') || t.parentElement, t })).filter(x => x.el && x.el.offsetParent !== null);
  L.forEach((x, i) => {
    let p = P.find(z => z.el === x.el); if(p) return;
    const [n, tx] = parte(x.t ? x.t.textContent : x.tx); p = { el:x.el, n, t: tx, m: marcas(x.el) }; campos(x.el).forEach(c => { if(!base.has(c)) base.set(c, c.type === 'checkbox' || c.type === 'radio' ? c.checked : c.value); });
    if(!x.sin){ const b = D.createElement('button'); b.type = 'button'; b.className = 'v2-cab'; b.innerHTML = '<i></i><span><b></b><small></small></span>'; b.querySelector('b').textContent = tx; b.onclick = () => { if(!acord) return; const c = p.el.classList.toggle('v2-cerr'); b.setAttribute('aria-expanded', !c); }; x.el.insertBefore(b, x.el.firstChild); p.cab = b; if(x.t) x.t.classList.add('v2-fuera'); if(acord){ if(i && !x.abre) x.el.classList.add('v2-cerr'); b.setAttribute('aria-expanded', !i); } else x.el.classList.add('v2-fija'); }
    P.push(p);
  });
  P = P.filter(p => p.el.isConnected); P.sort((a, b) => a.el.compareDocumentPosition(b.el) & 4 ? -1 : 1); pinta();
}
function cajasFirmas(){
  const S = q('.contenedor > .seccion'), o = [], caja = (els, tx, sin) => { const d = D.createElement('div'); d.className = 'v2-caja'; els[0].before(d); els.forEach(e => d.appendChild(e)); o.push({ el:d, tx, sin }); };
  if(D.querySelector('.v2-caja')) return P.map(p => ({ el:p.el, tx:p.t }));
  caja([$('grupoTurno'), $('grupoGrupo'), S[0], S[1]], 'Datos de la charla'); caja(S.slice(2, 6), 'Contenido'); caja([S[6]], 'Evidencia fotográfica'); caja([D.querySelector('.participantes-header'), $('listaParticipantes'), $('btnAgregarParticipante')], 'Participantes'); caja([D.querySelector('.relator-final')], 'Firma del relator'); return o;
}
const acord = !conExcel;

/* ---------- índice, avance y barra de abajo ---------- */
const ind = D.createElement('nav'), av = D.createElement('div'), pie = D.createElement('div'); ind.className = 'v2-ind'; ind.setAttribute('aria-label', 'Partes del reporte'); av.className = 'v2-av'; pie.className = 'v2-pie'; pie.innerHTML = '<span role="status"></span><button type="button"></button>';
D.body.append(ind, pie); W.insertBefore(av, W.firstChild);
let estado = '', actual = 0;
const principal = () => q('.btn-generar,.btn-pdf').filter(b => b.offsetParent !== null && !b.closest('[id^=modal]') && getComputedStyle(b).position !== 'fixed').pop();
function pinta(){
  let n = 0; P.forEach((p, i) => { p.si = conDatos(p); if(p.si) n++; if(p.cab){ p.el.style.setProperty('--alto', p.cab.offsetHeight + 32 + 'px'); p.cab.classList.toggle('si', p.si); p.cab.querySelector('i').textContent = p.si ? '✓' : p.n || i + 1; p.cab.querySelector('small').textContent = p.si ? 'Con datos' : 'Vacío'; } });
  if(conExcel) P.forEach(p => { if(p.cab && p.el.closest('#zonaReporte')) p.cab.querySelector('small').textContent = ''; });
  const h = P.map((p, i) => `<button type="button" data-i="${i}" class="${p.si ? 'si' : ''}" aria-current="${i === actual}"><i>${p.si ? '✓' : p.n || i + 1}</i><span><b></b><small>${conExcel && p.el.closest('#zonaReporte') ? '' : p.si ? 'Con datos' : 'Vacío'}</small></span></button>`).join('');
  if(ind._h !== h){ ind._h = h; ind.innerHTML = h; [...ind.children].forEach((b, i) => { b.querySelector('b').textContent = P[i].t; }); }
  const a = conExcel ? '' : `<div>${P.map(p => `<i class="${p.si ? 'si' : ''}"></i>`).join('')}</div><p>${n} de ${P.length} partes con datos</p>`; if(av._h !== a){ av._h = a; av.innerHTML = a; } av.style.display = conExcel ? 'none' : '';
  const b = principal(), v = b && b.getBoundingClientRect(); pie.hidden = !b || (v.top < innerHeight - 10 && v.bottom > 0); if(b){ const x = pie.lastChild; x.textContent = b.textContent.trim(); x.disabled = b.disabled; x.style.opacity = b.disabled ? .45 : 1; } pie.firstChild.textContent = estado || propio();
}
/* los que ya guardaban borrador muestran su propio aviso */
const propio = () => { const e = $('borrador-estado'); return e ? e.textContent.trim() : ''; };
ind.onclick = e => { const b = e.target.closest('button'); if(b) P[b.dataset.i].el.scrollIntoView({ behavior:'smooth', block:'start' }); };
pie.lastChild.onclick = () => { const b = principal(); if(b) b.click(); };
addEventListener('scroll', () => { let k = 0; P.forEach((p, i) => { if(p.el.getBoundingClientRect().top < innerHeight * .35) k = i; }); if(innerHeight + scrollY >= R.scrollHeight - 4) k = P.length - 1; if(k !== actual){ actual = k; } clearTimeout(pinta.s); pinta.s = setTimeout(pinta, 60); }, { passive:true });
D.addEventListener('focusin', e => { const s = e.target.closest('.v2-cerr'); if(s && !e.target.closest('.v2-cab')){ s.classList.remove('v2-cerr'); s.scrollTop = 0; } });
['pointerup','touchend'].forEach(t => D.addEventListener(t, e => { if(e.target.tagName === 'CANVAS') e.target._v2 = true; }, true));
D.addEventListener('click', e => { const b = e.target.closest('.btn-limpiar,.link-limpiar'); if(b){ const c = q('canvas', b.closest('section,.tarjeta-participante,.relator-final,.firmante-bloque') || D); if(c.length === 1) c[0]._v2 = false; } });
let tp; const luego = () => { clearTimeout(tp); tp = setTimeout(() => { arma(); if(B) agenda(); }, 250); };
['input','change','click'].forEach(t => D.addEventListener(t, luego));
new MutationObserver(M => { if(M.some(m => !m.target.closest || !m.target.closest('.v2-ind,.v2-av,.v2-pie,.v2-cab'))) luego(); }).observe(W, { childList:true, subtree:true });

/* ====================== borrador ======================
   Solo para los cuatro reportes que nunca lo tuvieron. Queda en este
   equipo (celular incluido), separado por cuenta, con fotos y firmas. */
const val = ids => Object.fromEntries(ids.map(i => [i, $(i).value])), pon = o => Object.keys(o).forEach(i => { if($(i)) $(i).value = o[i]; });
const firma = c => c._v2 ? c.toDataURL('image/png') : null;
const dibuja = (c, u) => new Promise(si => { if(!u) return si(); const i = new Image(); i.onload = () => { const x = c.getContext('2d'); x.save(); x.setTransform(1, 0, 0, 1, 0, 0); x.drawImage(i, 0, 0, c.width, c.height); x.restore(); c._v2 = true; si(); }; i.onerror = si; i.src = u; });
const filasGen = () => Object.fromEntries(Object.keys(SECCIONES).map(k => [k, q('#cont-' + k + ' .fila-dyn').map(f => Object.fromEntries(q('[data-clave]', f).map(e => [e.dataset.clave, e.value])))]));
function ponFilas(F){ Object.keys(F).forEach(k => { if(!$('cont-' + k)) return; $('cont-' + k).innerHTML = ''; F[k].forEach(r => { agregarFila(k); const f = $('cont-' + k).lastElementChild; q('[data-clave]', f).forEach(e => { if(r[e.dataset.clave] != null) e.value = r[e.dataset.clave]; }); }); renumerar(k); }); }
const TODOS = {
  'reporte-cambio-turno.html': { lee: () => ({ c: val(['periodo','turnos','cobertura']), f: filasGen(), si: incluirImagenes, im: imagenesJ.map(x => ({ data:x.data, w:x.w, h:x.h, caption:x.caption })) }),
    pone: d => { pon(d.c); ponFilas(d.f); setIncluirImagenes(d.si ? 'SI' : 'NO'); imagenesJ = d.im.map(x => Object.assign({ id: ++contImgId }, x)); renderImagenesJ(); } },
  'informe-procesos-constructivos-v2.html': { ids: () => campos(W).filter(c => c.id && !c.closest('.fila-dyn')).map(c => c.id), lee(){ return { c: val(this.ids()), f: filasGen(), im: imagenes.map(x => ({ data:x.data, w:x.w, h:x.h, caption:x.caption })) }; },
    pone: d => { pon(d.c); ponFilas(d.f); imagenes = d.im.map(x => Object.assign({ id: ++contImgId }, x)); renderImagenes(); } },
  'informe-procesos-constructivos.html': { ids: () => campos(W).filter(c => c.id && !c.closest('.registro,.fila-persona,#selectorEmpresa')).map(c => c.id), lee(){ return { c: val(this.ids()), t: turno, g: grupo, p: q('#personas .fila-persona').map(f => q('input', f).map(e => e.value)), r: registros.map(r => ({ tipo:r.tipo, t: $('rt' + r.id).value, d: $('rd' + r.id).value, f: r.fotos })), s: [firma(F1.canvas), firma(F2.canvas)] }; },
    async pone(d){ pon(d.c); [['turnoT', d.t], ['grupoT', d.g]].forEach(([k, v]) => { const b = v && D.querySelector('#' + k + ' button[data-v="' + v + '"]'); if(b) b.click(); }); $('personas').innerHTML = ''; d.p.forEach(p => { agregarPersona(); q('#personas .fila-persona').pop().querySelectorAll('input').forEach((e, i) => { e.value = p[i] || ''; }); }); actualizarFirmantes(); registros.slice().forEach(r => eliminarRegistro(r.id)); d.r.forEach(r => { agregarRegistro(); const n = registros[registros.length - 1]; if(r.tipo) setTipo(n.id, r.tipo, D.querySelector('#tt' + n.id + ' [data-t=' + r.tipo + ']')); $('rt' + n.id).value = r.t; $('rd' + n.id).value = r.d; n.fotos = r.f; renderFotos(n.id); }); actualizarChips(); await new Promise(s => setTimeout(s, 250)); await dibuja(F1.canvas, d.s[0]); if(d.s[0]) F1.hayFirma = true; await dibuja(F2.canvas, d.s[1]); if(d.s[1]) F2.hayFirma = true; } },
  'listado-firmas-digitales.html': { ids: () => campos(W).filter(c => c.id && !c.closest('.tarjeta-participante,#selectorEmpresa')).map(c => c.id), lee(){ return { c: val(this.ids()), t: turnoSeleccionado, g: grupoSeleccionado, foto: fotoEvidenciaDataUrl, p: q('.tarjeta-participante').map(t => ({ v: ['nombre','rut','area'].map(k => t.querySelector('.campo-' + k).value), f: firma(t.querySelector('canvas')) })), s: firma($('canvasFirmaRelator')) }; },
    async pone(d){ pon(d.c); [['grupoTurno', d.t], ['grupoGrupo', d.g]].forEach(([k, v]) => { const b = q('#' + k + ' button').find(x => x.dataset.valor === v); if(b) b.click(); }); if(d.foto){ fotoEvidenciaDataUrl = d.foto; previewFotoEl.src = d.foto; previewFotoEl.style.display = 'block'; placeholderFotoEl.style.display = 'none'; btnQuitarFotoEl.style.display = 'block'; } q('.tarjeta-participante').forEach(t => { delete canvasesFirma[t.querySelector('canvas').id]; t.remove(); }); for(const p of d.p){ crearTarjetaParticipante(); const t = q('.tarjeta-participante').pop(), c = t.querySelector('canvas'); ['nombre','rut','area'].forEach((k, i) => { t.querySelector('.campo-' + k).value = p.v[i]; }); await dibuja(c, p.f); if(p.f) canvasesFirma[c.id].tieneTrazo = true; } renumerarParticipantes(); const r = $('canvasFirmaRelator'); await dibuja(r, d.s); if(d.s) canvasesFirma[r.id].tieneTrazo = true; } }
};
const B = TODOS[PAG], KEY = 'borr|' + PAG + '|' + yo.uid; let bd, ini = '', ult = '', espera = false, cola = [], tb;
const abre = () => bd = bd || new Promise((si, no) => { const r = indexedDB.open('qcd_v2', 1); r.onupgradeneeded = () => r.result.createObjectStore('c'); r.onsuccess = () => si(r.result); r.onerror = () => no(r.error); });
const caja = (m, f) => abre().then(b => new Promise((si, no) => { const t = b.transaction('c', m), r = f(t.objectStore('c')); t.oncomplete = () => si(r.result); t.onerror = t.onabort = () => no(t.error); }));
const hora = d => d.toLocaleTimeString('es-CL', { hour:'2-digit', minute:'2-digit', hour12:false });
function agenda(){ clearTimeout(tb); tb = setTimeout(guarda, 700); }
async function guarda(){
  if(!B || espera) return true; let j; try { j = JSON.stringify(B.lee()); } catch(e){ return false; } if(j === ult) return true;
  if(!ult && j === ini) return true;
  try { const h = new Date(); await caja('readwrite', s => s.put({ cuando: h.toISOString(), j }, KEY)); ult = j; estado = 'Borrador guardado en este equipo, ' + hora(h); pinta(); return true; }
  catch(e){ estado = 'No se pudo guardar el borrador'; pinta(); return false; }
}
/* tareas listas de la bitácora hacia "Otros hitos": sin repetir las que ya están */
function traer(L){ if(espera){ cola = L; return; } L.forEach(t => { const F = () => q('#cont-hitos .fila-dyn'), d = f => f.querySelector('[data-clave=descripcion]'); if(F().some(f => d(f).value.trim() === t.descripcion.trim())) return; let f = F().find(x => q('[data-clave]', x).every(e => !e.value)); if(!f){ agregarFila('hitos'); f = F().pop(); } f.querySelector('[data-clave=fecha]').value = t.fecha; d(f).value = t.descripcion; }); arma(); const h = $('cont-hitos').closest('section'); if(L.length) h.classList.remove('v2-cerr'); agenda(); }
async function inicia(){
  if(!B) return; ini = JSON.stringify(B.lee()); let g; try { g = await caja('readonly', s => s.get(KEY)); } catch(e){ return; } if(!g) return;
  espera = true; const f = new Date(g.cuando), b = D.createElement('div'); b.className = 'v2-ban'; b.innerHTML = '<b></b><div><button type="button">Seguir con el borrador</button><button type="button">Empezar de nuevo</button></div>'; b.firstChild.textContent = 'Tienes un borrador del ' + f.toLocaleDateString('es-CL') + ' a las ' + hora(f); av.after(b);
  const fin = () => { b.remove(); espera = false; if(cola.length){ traer(cola); cola = []; } arma(); };
  const [si, no] = b.querySelectorAll('button'); si.onclick = async () => { si.disabled = true; try { await B.pone(JSON.parse(g.j)); ult = g.j; estado = 'Borrador recuperado'; } catch(e){ console.error(e); estado = 'No se pudo recuperar todo el borrador'; } fin(); };
  no.onclick = () => { if(!no._s){ no._s = 1; no.textContent = 'Se borrará el anterior. ¿Seguro?'; return; } caja('readwrite', s => s.delete(KEY)).catch(() => {}); fin(); };
}
D.addEventListener('visibilitychange', () => { if(D.hidden) guarda(); });
/* al reponer campos con el borrador, el avance se calcula contra el reporte vacío */
arma(); inicia(); setTimeout(pinta, 600); addEventListener('resize', pinta);
return { codigo, guarda, traer, _lee: () => B && B.lee() };
})();
