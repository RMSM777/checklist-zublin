// Pestaña Planos: SCT y SDI. Una aprobada manda sobre el plano que regía en su fecha. Aquí se cargan, se listan y se corrigen; las reglas están en nucleo.js
(() => {
  const $ = id => document.getElementById(id), es = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';'), pl = (n, a, b) => `${n} ${n === 1 ? a : b}`;
  const EST = ['Aprobada', 'Aprobada con observaciones', 'Respondida, sin definir aún', 'Rechazada', 'Reemplazada por otra'], MAL = { '': 'No cambia', G: 'Gradiente a gradiente', P: 'Hasta el piso', A: 'Acodamiento' };
  const DAT = [['n', 'Pernos por parada', ''], ['l1', 'Largo perno 1 (m)', ''], ['l2', 'Largo perno 2 (m)', ''], ['malla', 'Malla', ''], ['esp', 'Shotcrete total (mm)', '']];
  let R = null, lib = null;
  const est = m => $('scE').textContent = m, cont = new Date().getFullYear(), id = x => `${x.tipo}-${x.n}`;
  const planosHoy = () => [...new Map(PF.tabla().filter(r => r.plano).map(r => [planoBase(r.plano), r])).entries()].sort((a, b) => (a[1].area || '').localeCompare(b[1].area || '') || a[0].localeCompare(b[0]));
  // en una frase, qué cambia en la revisión de los PF
  const que = x => { const c = x.c || {}, L = []; if (x.usa) L.push(`se fortifica según el ${x.usa.replace(/^.*?-(\d{6}-205MI-)/, '$1')}${x.sec ? ', sección ' + x.sec : ''}`); if (c.n) L.push(`${c.n} pernos por parada`); if (c.l1) L.push(`perno de ${c.l1} m`); if (c.l2) L.push(`segundo largo de ${c.l2} m`); if (c.malla) L.push(`malla ${MAL[c.malla].toLowerCase()}`); if (c.esp) L.push(`shotcrete de ${c.esp} mm`);
    return L.length ? L.join(', ') + (!x.usa && x.sec ? `, en sección ${x.sec}` : '') : ''; };
  const activa = x => x.manda && /^Aprobad/.test(x.estado);
  function ficha(x) {
    return `<div class="sc"><div><h3>${es(x.tipo)} ${es(x.n)}</h3><p class="nota">${es(x.rige || 'Sin fecha')}</p></div><div><p>${es(x.tema)}</p>${activa(x) ? `<p><b>En los PF:</b> ${es(que(x))}. Labores: ${es(x.labor)}.${x.siempre ? ' Sigue mandando aunque salga un plano nuevo.' : ' Un plano posterior vuelve a mandar.'}</p>` : x.nota ? `<p class="nota">${es(x.nota)}</p>` : ''}</div><div><span class="tag ${/^Aprobad/.test(x.estado) ? 'k' : /^Rech|^Reem/.test(x.estado) ? 'o' : 'v'}">${es(x.estado)}</span><button data-sc="${es(id(x))}">Editar</button></div></div>`;
  }
  window.pintaCambios = () => {
    const L = Object.values(PF.cambios()).filter(x => x && !x.borrado).sort((a, b) => (fecha(b.rige) || 0) - (fecha(a.rige) || 0) || b.n - a.n), A = L.filter(activa), B = L.filter(x => !activa(x) && /^Aprobad/.test(x.estado)), C = L.filter(x => !/^Aprobad/.test(x.estado));
    const g = (t, X, ab) => X.length ? `<details${ab ? ' open' : ''}><summary>${t} (${X.length})</summary>${X.map(ficha).join('')}</details>` : '';
    $('scL').innerHTML = L.length ? g('Cambian la fortificación', A, 1) + g('Aprobadas, sin cambio en los PF', B) + g('Rechazadas, reemplazadas o sin definir', C) : '<p class="nota">Todavía no hay ninguna cargada.</p>';
  };
  // la hoja sin los márgenes en blanco, para que se lea al lado de los casilleros
  function recorta(k) { const e = 8, m = document.createElement('canvas'); m.width = Math.ceil(k.width / e); m.height = Math.ceil(k.height / e); const g = m.getContext('2d'); g.drawImage(k, 0, 0, m.width, m.height); const D = g.getImageData(0, 0, m.width, m.height).data; let x0 = m.width, y0 = m.height, x1 = 0, y1 = 0;
    for (let y = 0; y < m.height; y++) for (let x = 0; x < m.width; x++) { const i = (y * m.width + x) * 4; if (D[i] < 225 || D[i + 1] < 225 || D[i + 2] < 225) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } }
    if (x1 <= x0 || y1 <= y0) return k.toDataURL('image/jpeg', .82); x0 = Math.max(0, x0 - 2) * e; y0 = Math.max(0, y0 - 2) * e; x1 = Math.min(k.width, (x1 + 3) * e); y1 = Math.min(k.height, (y1 + 3) * e); const q = document.createElement('canvas'); q.width = x1 - x0; q.height = y1 - y0; q.getContext('2d').drawImage(k, -x0, -y0); return q.toDataURL('image/jpeg', .82); }
  async function lee(a) {
    const P = await (lib ??= LP.pdfjs()), d = await P.getDocument({ data: new Uint8Array(await a.arrayBuffer()), isEvalSupported: false, verbosity: 0 }).promise, img = []; let t = '';
    for (let i = 1; i <= Math.min(d.numPages, 4); i++) {
      est(`Leyendo la hoja ${i} de ${d.numPages}…`); const p = await d.getPage(i), c = await p.getTextContent(); let y = null; for (const q of c.items.filter(q => q.str.trim()).sort((a, b) => Math.abs(a.transform[5] - b.transform[5]) > 3 ? b.transform[5] - a.transform[5] : a.transform[4] - b.transform[4])) { if (y != null && Math.abs(q.transform[5] - y) > 3) t += '\n'; t += q.str + ' '; y = q.transform[5]; } t += '\n';
      const v0 = p.getViewport({ scale: 1 }), v = p.getViewport({ scale: 1400 / Math.max(v0.width, v0.height) }), k = document.createElement('canvas'); k.width = v.width; k.height = v.height; await p.render({ canvasContext: k.getContext('2d'), viewport: v }).promise; img.push(recorta(k)); k.width = k.height = 0;
    }
    d.destroy(); const N = a.name.toUpperCase(), m = /(SCT|SDI)\s*MI\s*-?\s*0*(\d+)/.exec(t) || /(SCT|SDI)\D{0,12}?0*(\d{1,3})(?!\d)/.exec(N), lim = s => s.replace(/\s+/g, ' ').trim();
    // la última fecha escrita es la de quien valida la respuesta
    const F = [...t.matchAll(/\b(\d{1,2})[-/.](\d{1,2})[-/.](20)?(\d\d)\b/g)].map(q => `${q[1].padStart(2, '0')}-${q[2].padStart(2, '0')}-20${q[4]}`).filter(q => { const f = fecha(q); return f && f.getFullYear() >= cont - 2 && f <= new Date(Date.now() + 864e5); }).sort((x, y) => fecha(x) - fecha(y));
    const re = /\n\s*RESPUESTA\s*\n([\s\S]*?)RESPONDIDO POR/.exec(t), te = /\n\s*(?:TEMA DE LA SOLICITUD|TEMA)\s*:([\s\S]*?)\n\s*UBICACI/i.exec(t) || /DESCRIPCI[OÓ]N DEL CAMBIO DE TERRENO:\s*\n([\s\S]*?)Informaci[oó]n Adjunta/i.exec(t), sinU = q => q.replace(/URGENCIA\s*:?|\b[abc]\s+(X\s+)?(Inmediata|Mediana|Normal)\b/g, ' ');
    return { tipo: m ? m[1] : '', n: m ? m[2] : '', rige: F.at(-1) || '', estado: '', tema: '', labor: '', c: {}, img, texto: t.trim().length > 200, dice: lim(re?.[1] || '').slice(0, 700), pide: lim(sinU(te?.[1] || '')).slice(0, 500) };
  }
  const op = (L, v) => L.map(([a, b]) => `<option value="${es(a)}"${a === v ? ' selected' : ''}>${es(b)}</option>`).join('');
  function pinta() {
    const x = R, ya = PF.cambios()[id(x)], modo = x.usa ? 'usa' : Object.values(x.c || {}).some(v => !vacio(v)) ? 'dat' : x.modo || (x.viejo ? 'no' : '');
    x.modo = modo;
    $('scR').innerHTML = `<div class="paso"><h3>${x.viejo ? `Corregir la ${es(x.tipo)} ${es(x.n)}` : ya && !ya.borrado ? `La ${es(x.tipo)} ${es(x.n)} ya está cargada. Si guardas, la reemplazas` : 'Revisa y completa'}</h3>
    <div class="scg"><div class="pila">
      <div class="fila"><label>Documento<select id="sc_tipo">${op([['', 'Elige'], ['SCT', 'SCT'], ['SDI', 'SDI']], x.tipo)}</select></label><label>Número<input id="sc_n" value="${es(x.n)}" inputmode="numeric" autocomplete="off"></label><label>Fecha de la respuesta<input id="sc_rige" value="${es(x.rige)}" placeholder="dd-mm-aaaa" autocomplete="off"></label></div>
      <label>¿Qué respondió Codelco?<select id="sc_estado">${op([['', 'Mira la casilla marcada y elige'], ...EST.map(q => [q, q])], x.estado)}</select></label>
      ${x.dice || x.pide ? `<div class="it">${x.pide ? `<b>Se preguntó</b>${es(x.pide)}` : ''}${x.dice ? `<b style="margin-top:8px">Respuesta</b>${es(x.dice)}` : ''}</div>` : ''}
      <label>De qué trata, en una frase<textarea id="sc_tema" rows="2" autocomplete="off">${es(x.tema)}</textarea></label>
      <label>Labores, igual que en Dalux y separadas por coma<textarea id="sc_labor" rows="2" autocomplete="off">${es(x.labor)}</textarea><small class="nota">Un * reemplaza cualquier texto: FR-EXS-* son todos los frontones de Extracción.</small></label>
      <label>¿Cambia la fortificación que pide el plano?<select id="sc_modo">${op([['', 'Elige'], ['no', 'No'], ['dat', 'Sí, cambia pernos, malla o shotcrete'], ['usa', 'Sí, se fortifica según otro plano']], modo)}</select></label>
      ${modo === 'dat' ? `<p class="nota">Escribe solo lo que cambia. Lo demás sigue saliendo del plano.</p><div class="fila">${DAT.map(([k, l]) => k === 'malla' ? `<label>${l}<select id="scd_malla">${op(Object.entries(MAL), x.c.malla || '')}</select></label>` : `<label>${l}<input id="scd_${k}" value="${es(x.c[k] || '')}" inputmode="decimal" autocomplete="off"></label>`).join('')}</div>` : ''}
      ${modo === 'usa' ? `<label>Plano que manda<select id="sc_usa"><option value="">Elige</option>${op(planosHoy().map(([b, r]) => [b, `${r.area}: ${b}`]), x.usa || '')}</select></label>` : ''}
      ${modo === 'dat' || modo === 'usa' ? `<div class="fila"><label>Sección, si es solo una<input id="sc_sec" value="${es(x.sec || '')}" autocomplete="off"></label><label>Vale para<select id="sc_tr">${op([['*', 'Avance y término'], ['A', 'Avance'], ['T', 'Término de labor']], x.tr || '*')}</select></label><label>Desde el PK<input id="sc_desde" value="${es(x.desde || '')}" inputmode="decimal" autocomplete="off" placeholder="Toda la labor"></label><label>Hasta el PK<input id="sc_hasta" value="${es(x.hasta || '')}" inputmode="decimal" autocomplete="off" placeholder="Toda la labor"></label></div>
      <div class="it"><label><input type="checkbox" id="sc_siempre"${x.siempre ? ' checked' : ''}>Sigue mandando aunque después salga un plano nuevo</label></div>` : ''}
      <p id="scT" role="status"></p><div class="fila"><button class="p" id="scG">Guardar</button><button id="scX">Cerrar sin guardar</button>${x.viejo ? '<button id="scB">Quitar de la lista</button>' : ''}</div><p id="scM" role="alert"></p>
    </div><div class="sci">${x.img?.map((s, i) => `<a href="${s}" target="_blank" rel="noopener"><img src="${s}" alt="Hoja ${i + 1} del documento"></a>`).join('') || ''}</div></div></div>`;
    toca();
  }
  function toma() { const v = (k, d = '') => $('sc' + d + '_' + k) ? $('sc' + d + '_' + k).value.trim() : ''; const x = R; x.tipo = v('tipo'); x.n = v('n').replace(/^0+/, ''); x.rige = v('rige').replace(/[/.]/g, '-'); x.estado = v('estado'); x.tema = v('tema'); x.labor = v('labor').toUpperCase(); x.modo = v('modo');
    x.c = {}; if (x.modo === 'dat') for (const [k] of DAT) if (v(k, 'd')) x.c[k] = v(k, 'd').replace('.', ','); x.usa = x.modo === 'usa' ? v('usa') : ''; const s = x.modo === 'dat' || x.modo === 'usa'; x.sec = s ? v('sec').toUpperCase() : ''; x.tr = s ? v('tr') : ''; x.desde = s ? v('desde') : ''; x.hasta = s ? v('hasta') : ''; x.siempre = !!$('sc_siempre')?.checked; }
  const limpio = x => { const q = {}; for (const k of ['tipo', 'n', 'rige', 'estado', 'tema', 'labor', 'sec', 'tr', 'desde', 'hasta', 'usa', 'nota']) if (!vacio(x[k])) q[k] = k === 'n' ? +x[k] : x[k]; q.c = { ...x.c }; if (x.siempre) q.siempre = true; q.manda = x.modo === 'dat' || x.modo === 'usa'; return q; };
  // qué PF en curso quedan afectados con lo que está escrito, sin guardar
  function afecta(x) { const D = PF.cambios(), L = PF.todos().filter(p => !cerrado(p) && !p.parcial), T = PF.tabla(), f = () => new Map(L.map(p => [p, JSON.stringify(candidatas(p, T).map(r => CAMK.map(k => r[k]).concat(planoBase(r.plano), r.sec)))])); const a = f(); ponCambios({ D: { ...D, [id(x)]: x } }); let b; try { b = f(); } finally { ponCambios({ D }); } return L.filter(p => a.get(p) !== b.get(p)); }
  function toca() { const x = limpio(R), e = $('scT'); if (!e) return; if (!x.manda || !x.labor || !fecha(x.rige) || !/^Aprobad/.test(x.estado || '') || !(x.usa || Object.keys(x.c).length)) { e.textContent = x.manda && /^(Rech|Resp|Reem)/.test(x.estado || '') ? 'Como no está aprobada, no cambia nada en la revisión. Queda solo como antecedente.' : ''; return; }
    const L = afecta(x).map(p => 'PF-' + nPF(p.pf)); e.textContent = L.length ? `Cambia lo que se exige en ${pl(L.length, 'PF en curso', 'PF en curso')}: ${L.slice(0, 12).join(', ')}${L.length > 12 ? ' y otros' : ''}.` : 'Hoy no cambia ningún PF en curso. Servirá para los que se creen desde su fecha.'; }
  function error(x) {
    if (!x.tipo) return 'Elige si es SCT o SDI.'; if (!(x.n > 0)) return 'Falta el número.'; if (!fecha(x.rige)) return 'Escribe la fecha de la respuesta así: 15-10-2026.'; if (!x.estado) return 'Falta elegir qué respondió Codelco.'; if (!x.tema) return 'Escribe en una frase de qué trata.'; if (!R.modo) return 'Indica si cambia la fortificación.'; if (!x.manda) return '';
    if (!x.labor) return 'Falta la labor. Sin eso no se sabe a qué PF aplicarla.'; if (R.modo === 'usa' && !x.usa) return 'Elige el plano que manda.'; if (R.modo === 'dat' && !Object.keys(x.c).length) return 'Escribe al menos un dato que cambie.';
    for (const [k, l] of DAT) if (k !== 'malla' && x.c[k] && !(mm(x.c[k]) > 0)) return `${l}: "${x.c[k]}" no es un número.`; for (const k of ['desde', 'hasta']) if (x[k] && Number.isNaN(mm(x[k]))) return `"${x[k]}" no es un PK.`; if (x.c.l1 && mm(x.c.l1) > 6000) return 'El largo del perno va en metros, por ejemplo 3,0.'; return '';
  }
  const cierra = () => { R = null; $('scR').innerHTML = ''; };
  $('scR').addEventListener('input', e => { if (!/^scd?_/.test(e.target.id)) return; $('scM').textContent = ''; toma(); clearTimeout(toca.t); toca.t = setTimeout(toca, 250); });
  $('scR').addEventListener('change', e => { if (e.target.id !== 'sc_modo') return; toma(); const m = R.modo; if (m !== 'usa') R.usa = ''; if (m !== 'dat') R.c = {}; const y = scrollY; pinta(); R.modo = m; scrollTo(0, y); $('sc_modo').focus(); });
  $('scR').addEventListener('click', async e => {
    const q = e.target.id; if (q === 'scX') { cierra(); est(''); return; } if (q !== 'scG' && q !== 'scB') return; if (!PF.listo()) return $('scM').textContent = 'Todavía se están cargando los datos. Intenta en unos segundos.';
    toma(); const x = limpio(R), D = { ...PF.cambios() }; if (q === 'scG') { const m = error(x); if (m) return $('scM').textContent = m; }
    if (R.viejo && R.viejo !== id(x)) D[R.viejo] = { ...D[R.viejo], borrado: true }; D[id(x)] = q === 'scB' ? { ...D[R.viejo], borrado: true } : x;
    const L = q === 'scG' && x.manda && /^Aprobad/.test(x.estado) ? afecta(x) : []; e.target.disabled = true; $('scM').textContent = 'Guardando…';
    if (!await PF.guardaCambios(D)) { e.target.disabled = false; $('scM').textContent = 'No se pudo guardar. Intenta otra vez.'; return; }
    cierra(); pintaCambios(); PF.repasa(); est(q === 'scB' ? `La ${x.tipo} ${x.n} ya no está en la lista.` : `Guardada la ${x.tipo} ${x.n}.${L.length ? ` Cambia lo que se exige en ${L.length} PF en curso.` : ''}`); $('scZ').scrollIntoView({ block: 'start' });
  });
  $('scL').addEventListener('click', e => { const k = e.target.dataset.sc; if (!k) return; const x = PF.cambios()[k]; R = { ...x, c: { ...x.c }, viejo: k }; pinta(); $('scR').scrollIntoView({ block: 'start' }); });
  $('scN').onclick = () => { R = { tipo: '', n: '', rige: '', estado: '', tema: '', labor: '', c: {} }; pinta(); $('sc_tipo').focus(); };
  $('scP').onchange = async e => { const a = e.target.files[0]; e.target.value = ''; if (!a) return; if (!PF.listo()) return est('Todavía se están cargando los datos. Intenta en unos segundos.'); cierra(); est('Abriendo el documento…');
    try { R = await lee(a); const ya = PF.cambios()[id(R)]; if (ya && !ya.borrado) { const { img, texto, dice, pide } = R; R = { ...ya, c: { ...ya.c }, viejo: id(R), img, texto, dice, pide }; } pinta(); est(R.texto ? `Listo: ${a.name}. Compara con la hoja y completa lo que falta.` : `${a.name} es una imagen escaneada, así que los datos los escribes tú mirando la hoja.`); } catch (x) { console.error(x); cierra(); est('No se pudo abrir ese archivo. Revisa que sea el PDF y que tengas conexión.'); } };
})();
