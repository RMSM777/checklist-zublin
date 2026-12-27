// Pestaña Planos: carga de un plano en PDF. Lo que se guarda sirve a la revisión de protocolos y a la malla. Usa leerplano.js, nucleo.js y window.PF
(() => {
  const $ = id => document.getElementById(id), es = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';'), clon = o => JSON.parse(JSON.stringify(o));
  const co = (x, d) => x == null || x === '' ? '' : (d == null ? String(x) : Number(x).toFixed(d)).replace('.', ','), nu = s => { const x = mm(s); return x == null || Number.isNaN(x) ? null : x / 1000; };
  const LET = s => nSec(s).replace("'", ''), NIV = ['Producción', 'Hundimiento', 'Extracción', 'Acarreo', 'Inyección'], MAL = { '': 'Elige', G: 'Gradiente a gradiente', P: 'Hasta el piso', A: 'Acodamiento' }, TIP = { A: 'avance', T: 'término de labor', '*': 'avance y término' };
  const CA = [['n', 'Pernos por parada'], ['l1', 'Largo perno 1 (m)'], ['l2', 'Largo perno 2 (m)'], ['malla', 'Malla'], ['esp', 'Shotcrete total (mm)']], CM = [['ancho', 'Ancho (m)'], ['alto', 'Alto (m)'], ['muro', 'Alto del muro (m)'], ['gra', 'Gradiente (m)'], ['aco', 'Fin de la malla (m)']], TODO = [...CA, ...CM];
  let R = null, F = [], G = new Map(), previa = [], noVa = new Set();
  const est = m => $('cpE').textContent = m, medidas = () => { const M = new Map(); for (const r of PF.tabla()) if (nu(r.ancho) && nu(r.alto)) { const k = nu(r.ancho) + 'x' + nu(r.alto); if (!M.has(k) || !M.get(k)[2]) M.set(k, [nu(r.ancho), nu(r.alto), nu(r.muro), r.exc]); } return [...M.values()]; };
  const val = (k, x) => k === 'malla' ? MAL[x] && x ? MAL[x] : 'sin dato' : co(x) || 'sin dato', igual = (k, a, b) => k === 'malla' ? (a || '') === (b || '') : (nu(a) ?? '') === (nu(b) ?? '');
  const toks = s => String(s ?? '').split(/[,\n;]/).map(x => x.trim().toUpperCase().replace(/\s+/g, ' ')).filter(Boolean);
  // metros de malla por metro de avance, o cara del frente, con las medidas de la sección
  function mallaM(f) {
    const w = nu(f.v.ancho), h = nu(f.v.alto), m = nu(f.v.muro), g = nu(f.v.malla === 'A' ? f.v.aco : f.v.gra); if (!w || !h || !m || m >= h) return '';
    const ri = h - m, r = (w * w / 4 + ri * ri) / (2 * ri), al = 2 * Math.asin(Math.min(1, w / 2 / r)), a = al * r;
    if (f.tipo === 'T' && f.v.malla === 'P') return `Con estas medidas, la cara del frente completa mide ${co(w * m + r * r / 2 * (al - Math.sin(al)), 1)} m².`;
    return (f.v.malla === 'G' || f.v.malla === 'A') && g && g < m && f.tipo !== 'T' ? `Con estas medidas, la malla cubre ${co(a + 2 * (m - g), 2)} m² por cada metro de avance, sin contar traslapes.` : '';
  }
  function arma() {
    const b = planoBase(R.codigo), T = PF.tabla().filter(r => r.plano && planoBase(r.plano) === b), M = medidas(), fe = fecha(R.fecha) || new Date();
    const vs = [...new Set(T.map(r => planoVer(r.plano)))].filter(x => x != null).sort((a, z) => z - a), men = vs.filter(x => x < +R.ver);
    R.ya = R.ver !== '' && vs.includes(+R.ver); R.hay = T.length > 0; if (T[0] && !R.areaTu) R.area = T[0].area; R.vieja = !R.ya && R.ver !== '' && vs[0] > +R.ver;
    const pv = R.ya ? +R.ver : men[0] ?? vs[0]; R.pv = pv; previa = T.filter(r => planoVer(r.plano) === (pv ?? null) && (r.sec || r.n) && !(fecha(r.fin) && fecha(r.fin) <= fe));
    G = new Map(); for (const r of previa) { const k = LET(r.sec) + '|' + r.tipo; G.has(k) ? G.get(k).push(r) : G.set(k, [r]); }
    const us = new Set(), pre = s => {
      for (const t of [s.tipo, '*']) for (const L of [LET(s.sec), '']) { const k = L + '|' + t; if (G.has(k) && !(L === '' && us.has(k))) { us.add(k); return k; } }
      for (const [k, g] of G) if (s.sec && k.split('|')[0] === LET(s.sec) && !us.has(k) && +g[0].n === s.n) { us.add(k); if (g[0].tipo !== '*') s.tipo = g[0].tipo; return k; }
      return null; };
    F = R.sec.map(s0 => { const s = { ...s0, src: s0 }; if (s0.letra) s.sec = s0.letra;
      if (!s.sec) { const L = s.l.slice().sort().join(), q = [...G.values()].filter(g => +g[0].n === s.n && (!nu(g[0].l1) || !!g[0].fibra === s.fibra && [g[0].l1, g[0].l2].map(nu).filter(Boolean).sort().join() === L) && !R.sec.some(o => LET(o.sec) === LET(g[0].sec))); if (new Set(q.map(g => g[0].sec)).size === 1) { s.sec = q[0][0].sec; s.supone = true; } }
      const k = s.sec ? pre(s) : null, p = k && G.get(k)[0], c = s.dim && M.find(m => m[0] === s.dim[0] && m[1] === s.dim[1]), guard = p && nu(p.ancho) ? p : null, D = s.dim || (guard ? [nu(p.ancho), nu(p.alto)] : null), mu = c ? c[2] : guard && !s.dim ? nu(p.muro) : null;
      if (p && s.nn.includes(+p.n)) s.n = +p.n; if (p && p.tipo === s.tipo && LET(p.sec) === LET(s.sec)) s.sec = p.sec;
      const v = { n: s.n ?? '', l1: co(s.l[0], 1), l2: co(s.l[1], 1), malla: s.malla, esp: s.cap.length ? s.cap.reduce((a, z) => a + z, 0) : '', ancho: co(D?.[0], 2), alto: co(D?.[1], 2), muro: mu ? fmt(Math.round(mu * 1000)) : '', gra: s.gra ? co(s.gra, 2) : p?.gra || '', aco: p?.aco || '' }, de = {};
      for (const k of ['n', 'l1', 'l2', 'malla', 'esp']) de[k] = v[k] === '' ? '' : 'plano'; if (s.duda) de.n = 'duda';
      for (const k of ['l2', 'malla', 'esp']) if (v[k] === '' && p?.[k]) { v[k] = p[k]; de[k] = 'antes'; }
      de.ancho = de.alto = s.dim ? 'plano' : guard ? 'antes' : s.quiza ? 'quiza' : ''; de.muro = c ? 'igual' : v.muro ? 'antes' : ''; de.gra = s.gra ? 'plano' : v.gra ? 'antes' : ''; de.aco = v.aco ? 'antes' : '';
      return tarj({ s, sec: s.sec, tipo: s.tipo, v, de, k }); });
    R.faltan = [...G.keys()].filter(k => !us.has(k));
    if (!R.sec.length) { F = R.faltan.map(k => { const p = G.get(k)[0], v = {}, de = {}; for (const [c] of TODO) { v[c] = p[c] || ''; de[c] = v[c] ? 'antes' : ''; } return tarj({ s: { cap: [] }, sec: p.sec, tipo: p.tipo, v, de, k }); }); R.faltan = []; }
    // si antes había una sola fila para avance y término, y el plano trae solo una, sigue sirviendo a las dos
    for (const f of F) if (f.k?.endsWith('|*') && !F.some(o => o !== f && o.k === f.k)) f.tipo = '*';
  }
  function tarj(f) { const g = f.k ? G.get(f.k) : []; f.old = g[0] || null; f.lab0 = [...new Set(g.flatMap(r => toks(r.labor)))]; f.lab = f.lab0.join(', '); return f; }
  const cambio = (f, k) => f.old && !vacio(f.old[k]) && !vacio(f.v[k]) && !igual(k, f.v[k], f.old[k]);
  function campo(f, i, [k, l]) {
    if (k === 'aco' && f.v.malla !== 'A') return '';
    const x = f.v[k], cb = cambio(f, k), fa = vacio(x) && k !== 'l2', d = f.de[k];
    const t = d === 'quiza' ? `El dibujo parece decir ${co(f.s.quiza[k === 'ancho' ? 0 : 1], 2)}. Si está bien, escríbelo` : cb ? `Antes: ${val(k, f.old[k])}` : fa ? (k === 'muro' ? 'No viene escrito. Mide desde el piso hasta donde empieza la curva' : k === 'aco' ? 'Mide desde el piso hasta donde termina la malla' : R.sec.length ? 'No se pudo leer. Míralo en el plano' : 'Míralo en el plano') : d === 'duda' ? `El plano dice "${f.s.duda}". Revísalo` : d === 'plano' ? 'Leído del plano' : d === 'igual' ? 'De otra sección de igual medida' : d === 'antes' ? 'De lo ya guardado. Confírmalo' : d === 'tu' ? 'Lo escribiste tú' : k === 'l2' && f.s.img ? 'El plano no pide otro largo' : '';
    return `<label${k === 'malla' ? ' style="grid-column:span 2"' : ''} class="${cb ? 'cb' : fa || d === 'duda' || d === 'quiza' ? 'fa' : ''}">${l}${k === 'malla' ? `<select id="pz${i}_${k}" data-i="${i}" data-k="${k}">${Object.entries(MAL).map(([a, b]) => `<option value="${a}"${a === x ? ' selected' : ''}>${b}</option>`).join('')}</select>` : `<input id="pz${i}_${k}" data-i="${i}" data-k="${k}" value="${es(x)}" inputmode="decimal" autocomplete="off">`}<small>${es(t)}</small></label>`;
  }
  function tarjeta(f, i) {
    const letra = !f.sec || f.s.supone || !f.s.img || f.letra;
    return `<div class="s1" id="cpS${i}"><div>${f.s.img ? `<img src="${f.s.img}" alt="Cuadro de pernos de la sección ${es(f.sec)} en el plano"><p class="nota">Así aparece en la lámina ${f.s.lam}.</p><details><summary>Ver el dibujo de la sección</summary><img src="${f.s.dib}" alt="Dibujo de la sección"></details>` : `<p class="nota">${f.old ? 'Estos son los datos que ya tienes guardados. Compáralos con el plano.' : 'Copia estos datos del plano.'}</p>`}</div>
    <div class="der"><h3>Sección ${es(f.sec) || '(falta la letra)'}, ${TIP[f.tipo]}</h3>
    ${letra ? `<div class="cam"><label class="${f.sec ? '' : 'fa'}">Letra de la sección<input id="pz${i}_sec" data-i="${i}" data-k="sec" value="${es(f.sec)}" autocomplete="off"><small>${f.s.supone ? 'La deduje por los pernos y largos. Confírmala' : f.sec ? '' : 'Mírala en el plano'}</small></label>${f.s.img ? '' : `<label style="grid-column:span 2">Se usa en<select id="pz${i}_tipo" data-i="${i}" data-k="tipo">${Object.entries(TIP).map(([a, b]) => `<option value="${a}"${a === f.tipo ? ' selected' : ''}>${b[0].toUpperCase() + b.slice(1)}</option>`).join('')}</select></label>`}</div>` : ''}
    <h4>Para revisar los protocolos</h4><div class="cam">${CA.map(c => campo(f, i, c)).join('')}</div>
    <h4>Para calcular la malla</h4><div class="cam">${CM.map(c => campo(f, i, c)).join('')}</div><p class="nota" data-m="${i}">${mallaM(f)}</p>
    <label class="${f.lab ? '' : 'fa'}">Labores que usan esta sección<textarea id="pz${i}_lab" data-i="${i}" data-k="lab" rows="${Math.min(6, Math.max(1, Math.ceil(f.lab.length / 55)))}" autocomplete="off">${es(f.lab)}</textarea><small>${f.lab ? (f.old ? 'De lo ya guardado. Agrega las nuevas si aparecen' : '') : 'Escríbelas como en Dalux, separadas por coma. Sin labores, esta sección no se guarda'}</small></label></div></div>`;
  }
  function pinta() {
    const tit = !R.codigo ? 'No pude leer el código del plano. Escríbelo aquí.' : R.ya ? `Este plano ya está cargado con la versión ${R.ver}. Si corriges algo, cambia lo guardado.` : R.hay ? (R.ver === '' ? 'Este plano ya está en la herramienta. Falta el número de versión.' : R.vieja ? `Es una versión más antigua que la que tienes. Se agrega sin reemplazarla.` : `Es una versión nueva. Hasta ahora tenías la ${R.pv ?? 'anterior'}.`) : 'Es un plano nuevo. No estaba en la herramienta.';
    const NM = [...R.nombres].filter(n => !PF.tabla().some(r => calza(r.labor, n)) && !/^(C|Z)-\d+$/.test(n));
    $('cpR').innerHTML = `<div class="paso"><h3>1. Qué plano es</h3><p class="ver0">${es(tit)}</p>
    <div class="fila"><label style="flex:2 1 300px">Código<input id="cpC" value="${es(R.codigo)}" autocomplete="off"></label><label>Versión<input id="cpV" value="${es(R.ver)}" inputmode="numeric" autocomplete="off"></label><label>Nivel<select id="cpN"><option value="">Elige</option>${NIV.map(n => `<option${n === R.area ? ' selected' : ''}>${n}</option>`).join('')}</select></label></div>
    <div class="tim"><label>Fecha del timbre<input id="cpF" value="${es(R.fecha)}" placeholder="dd-mm-aaaa" autocomplete="off"><small class="nota">${R.pdf && R.fecha && !R.fechaTu ? 'Es la fecha en que se guardó el PDF, que casi siempre es la del timbre. ' : ''}Compárala con el timbre${R.timbres.length ? ' de al lado' : ' del plano'}.</small></label><div>${R.timbres.map(t => `<img src="${t}" alt="Timbre del plano">`).join('') || (R.lamina ? `<img src="${R.lamina}" alt="Lámina 1 del plano">` : '')}</div></div></div>
    <div class="paso"><h3>2. Qué pide cada sección</h3><p>${R.sec.length ? 'Compara cada recorte con los casilleros. En amarillo va lo que cambió y en naranjo lo que falta.' : R.cab ? 'Este plano trae solo cuadros de cables, que no se usan aquí. No hay nada que guardar.' : R.texto ? 'Este plano no trae el cuadro de pernos de la forma en que la página lo lee.' : 'Este PDF es una imagen sin texto y no se puede leer solo.'}${!R.sec.length && !R.cab && !F.length ? ' Agrega tú las secciones.' : ''}</p>${F.map(tarjeta).join('')}<div><button id="cpA">Agregar una sección a mano</button></div>
    ${R.sec.length && R.faltan.length ? `<div class="it ver"><b>Estaban guardadas y no las encontré en el PDF. Deja marcadas las que siguen igual:</b>${R.faltan.map((k, i) => { const r = G.get(k)[0]; return `<label><input type="checkbox" id="cpQ${i}" data-q="${es(k)}"${noVa.has(k) ? '' : ' checked'}>Sección ${es(r.sec || 'sin letra')}, ${TIP[r.tipo] || TIP['*']}: ${es(r.n || 'sin dato de')} pernos${hermana(k) ? `. Si cambia la sección ${es(r.sec)}, esta también` : ''}</label>`; }).join('')}</div>` : ''}
    ${NM.length ? `<div><h4>Nombres del plano que no están en ninguna labor guardada</h4><p class="nota">Pueden ser labores nuevas o solo referencias del dibujo. Si alguna es nueva, escríbela en su sección.</p><div class="chips">${NM.slice(0, 40).map(n => `<span>${es(n)}</span>`).join('')}</div></div>` : ''}</div>
    <div class="paso"><h3>3. Guardar</h3><div id="cpZ"></div><div class="fila"><button class="p" id="cpG">${R.ya ? 'Guardar correcciones' : 'Guardar plano'}</button><button id="cpX">Cerrar sin guardar</button></div><p id="cpM" role="alert"></p></div>`;
    resumen();
  }
  const nomS = f => `Sección ${f.sec || '?'}${f.tipo === 'T' ? ', término' : ''}`;
  function resumen() {
    const L = [], X = []; for (const f of F) { const q = es(nomS(f)), c = CA.filter(([k]) => cambio(f, k)); if (!toks(f.lab).length) { X.push(`<b>${q}:</b> no se guarda, porque no tiene labores`); continue; }
      if (c.length) L.push(`<b>${q}:</b> ${c.map(([k, l]) => `${l.toLowerCase()} pasa de ${es(val(k, f.old[k]))} a ${es(val(k, f.v[k]))}`).join('; ')}`); else if (!f.old) L.push(`<b>${q}:</b> sección nueva`);
      const mas = toks(f.lab).filter(x => !f.lab0.includes(x)), men = f.lab0.filter(x => !toks(f.lab).includes(x)); if (f.old && mas.length) L.push(`<b>${q}:</b> se agrega ${es(mas.join(', '))}`); if (men.length) L.push(`<b>${q}:</b> se quita ${es(men.join(', '))}`);
      const x = TODO.filter(([k]) => vacio(f.v[k]) && k !== 'l2' && (k !== 'aco' || f.v.malla === 'A')).map(([, l]) => l.toLowerCase().replace(/ \(.*/, '')); if (x.length) X.push(`<b>${q}:</b> falta ${es(x.join(', '))}`); }
    $('cpZ').innerHTML = `${L.length ? `<h4>Lo que cambia</h4><ul class="res">${L.map(x => `<li>${x}</li>`).join('')}</ul>` : F.some(f => f.old) ? '<p>Los pernos, largos, malla y shotcrete quedan igual que en lo ya guardado.</p>' : ''}${X.length ? `<h4>Lo que falta</h4><ul class="res">${X.map(x => `<li>${x}</li>`).join('')}</ul><p class="nota">Puedes guardar igual y completarlo después, cargando otra vez el PDF.</p>` : ''}`;
  }
  // una fila que no sale en el PDF, como el cierre de frente, toma los cambios de la misma letra en lo que antes era igual
  const hermana = k => F.find(f => f.old && f.k !== k && LET(f.old.sec) === k.split('|')[0]);
  function sigue(k, r) { const h = hermana(k), q = {}; if (h) for (const [c] of TODO) if (c !== 'malla' && c !== 'aco' && !vacio(r[c]) && !vacio(h.v[c]) && igual(c, r[c], h.old[c]) && !igual(c, h.v[c], h.old[c])) q[c] = co(h.v[c]).trim(); if (q.esp) q.capa = ''; if (q.ancho || q.alto) q.exc = ''; return q; }
  // arma las filas nuevas; devuelve texto si algo está mal
  function filas() {
    const v = $('cpV').value.trim().replace(/^_/, ''), f0 = $('cpF').value.trim().replace(/[/.]/g, '-'), cod = $('cpC').value.trim().toUpperCase().replace(/\s+/g, '').replace(/\.PDF$/, '').replace(/_\d+$/, ''), area = $('cpN').value;
    if (!cod) return 'Falta el código del plano.'; if (!/^\d{1,2}$/.test(v)) return 'Falta el número de la versión, por ejemplo 2.'; if (!fecha(f0)) return 'Escribe la fecha del timbre así: 23-12-2026.'; if (!area) return 'Falta elegir el nivel.';
    const suyas = PF.tabla().filter(r => r.plano && planoBase(r.plano) === planoBase(cod)), choca = !R.ya && suyas.find(r => planoVer(r.plano) != null && fecha(r.rige) && (planoVer(r.plano) < +v ? fecha(r.rige) >= fecha(f0) : fecha(r.rige) <= fecha(f0)));
    if (choca) return `La versión ${planoVer(choca.plano)} rige desde el ${choca.rige}. Con la fecha ${f0}, la versión ${v} quedaría en mal orden. Revisa el timbre.`;
    const pl = (suyas[0] ? String(suyas[0].plano).replace(/_(\d+|anterior)$/i, '') : cod) + '_' + v, hoy = new Date(), d0 = [hoy.getDate(), hoy.getMonth() + 1].map(x => String(x).padStart(2, '0')).join('-') + '-' + hoy.getFullYear(), des = R.pv != null ? 'la versión ' + R.pv : 'la versión anterior', M = medidas(), N = [], sale = [];
    for (const f of F) {
      const L = toks(f.lab); if (!L.length) { if (f.old) return `La ${nomS(f).toLowerCase()} quedó sin labores. Escribe al menos una.`; continue; } if (!f.sec) return 'Falta la letra de una sección.';
      for (const [k, l] of TODO) if (k !== 'malla' && Number.isNaN(mm(f.v[k]))) return `${nomS(f)}, ${l.toLowerCase()}: "${f.v[k]}" no es un número.`;
      if (nu(f.v.muro) && nu(f.v.alto) && nu(f.v.muro) >= nu(f.v.alto)) return `${nomS(f)}: el muro no puede ser más alto que la sección.`;
      const g = f.k ? G.get(f.k) : [], o = f.old, nuevo = { sec: f.sec.toUpperCase(), tipo: f.tipo }; for (const [k] of TODO) nuevo[k] = co(f.v[k]).trim(); if (f.v.malla !== 'A') nuevo.aco = '';
      const suma = f.s.cap.reduce((a, z) => a + z, 0); nuevo.capa = f.s.cap.length === 2 && suma === +nuevo.esp ? String(f.s.cap[1]) : o && igual('esp', o.esp, nuevo.esp) ? o.capa || '' : '';
      nuevo.fibra = f.s.img ? !!(f.s.fibra || o?.fibra) : !!o?.fibra; const w = nu(nuevo.ancho), h = nu(nuevo.alto); nuevo.exc = w && h ? (o?.exc && igual('ancho', o.ancho, nuevo.ancho) && igual('alto', o.alto, nuevo.alto) ? o.exc : M.find(m => m[0] === w && m[1] === h && m[3])?.[3] || `${co(w + .2, 2)} x ${co(h + .1, 2)}`) : '';
      nuevo.conf = nuevo.n && nuevo.l1 ? 'v' : 'r';
      const ca = CA.filter(([k]) => o && !igual(k, o[k], f.v[k])).map(([k, l]) => `${l}: ${val(k, o[k])} a ${val(k, f.v[k])}`), base = { area, plano: pl, rige: f0, visto: '', fin: '' };
      const nota = r => R.ya ? (ca.length ? `Corregido el ${d0}. ${ca.join('; ')}. ` : '') + (r.nota || '') : ca.length ? `Cambió respecto a ${des}. ${ca.join('; ')}.` : `Sin cambios respecto a ${des}.` + (/VERSI|_\d/i.test(r.nota) ? '' : ' ' + (r.nota || ''));
      for (const r of g) { const q = toks(r.labor).filter(x => L.includes(x)); sale.push(r); if (q.some(x => x[0] !== '!')) N.push({ ...clon(r), ...nuevo, ...base, labor: q.join(', '), nota: nota(r).trim(), conf: R.ya && nuevo.conf === 'v' && !ca.length ? r.conf : nuevo.conf }); }
      const mas = L.filter(x => !f.lab0.includes(x)); if (mas.length) N.push({ desde: '', hasta: '', ...nuevo, ...base, labor: mas.join(', '), nota: `Cargado del PDF el ${d0}.` });
    }
    for (const k of R.faltan) if (!noVa.has(k)) for (const r of G.get(k)) { const q = sigue(k, r), c = CA.filter(([x]) => x in q).map(([x, l]) => `${l}: ${val(x, r[x])} a ${val(x, q[x])}`).join('; '); if (R.ya && !Object.keys(q).length) continue; if (R.ya) sale.push(r);
      N.push({ ...clon(r), ...q, area, plano: pl, rige: f0, visto: '', fin: '', nota: (R.ya ? `Corregido el ${d0} junto con la sección ${r.sec}. ${c}. ${r.nota || ''}` : c ? `Cambió respecto a ${des}, igual que la sección ${r.sec}. ${c}.` : `No se encontró en el cuadro del PDF: queda igual que en ${des}. ${/VERSI|_\d/i.test(r.nota) ? '' : r.nota || ''}`).trim() }); }
    if (R.ya) for (const k of noVa) sale.push(...(G.get(k) || []));
    if (!N.length) return 'No hay secciones con labores para guardar.';
    const V = new Set(); for (const r of N) for (const x of toks(r.labor)) { const k = [LET(r.sec), r.tipo, x, r.desde, r.hasta, r.fibra].join('|'); if (V.has(k)) return `${x} está dos veces en la sección ${r.sec}. Déjala una sola vez.`; V.add(k); }
    return { N, sale: R.ya ? [...new Set(sale)] : [], base: planoBase(pl), v, f0 };
  }
  const cierra = () => { R = null; F = []; $('cpR').innerHTML = ''; };
  $('cpR').addEventListener('input', e => {
    const d = e.target.dataset, id = e.target.id; if (d.q) { e.target.checked ? noVa.delete(d.q) : noVa.add(d.q); return; } if (id === 'cpF') { R.fecha = e.target.value.trim(); R.fechaTu = true; } if (id === 'cpN') { R.area = e.target.value; R.areaTu = true; }
    if (!d.k) return; const f = F[d.i], x = e.target.value.trim(); $('cpM').textContent = '';
    if (d.k === 'sec') { f.sec = x.toUpperCase(); f.letra = true; } else if (d.k === 'tipo') f.tipo = x; else if (d.k === 'lab') f.lab = x; else { f.v[d.k] = x; f.de[d.k] = 'tu'; }
    if (d.k === 'malla') { $('cpS' + d.i).outerHTML = tarjeta(f, d.i); $(id).focus(); }
    else { const m = document.querySelector(`#cpR [data-m="${d.i}"]`); m.textContent = mallaM(f); const q = TODO.find(q => q[0] === d.k); if (q) { const c = e.target.closest('label'), n = document.createElement('div'); n.innerHTML = campo(f, d.i, q); c.className = n.firstChild.className; c.querySelector('small').textContent = n.querySelector('small').textContent; } else e.target.closest('label')?.classList.toggle('fa', !x);
      const h = $('cpS' + d.i).querySelector('h3'); h.textContent = `Sección ${f.sec || '(falta la letra)'}, ${TIP[f.tipo]}`; }
    resumen();
  });
  $('cpR').addEventListener('change', e => { const d = e.target.dataset; if (d.k === 'sec' && F[d.i].s.src) F[d.i].s.src.letra = e.target.value.trim().toUpperCase(); else if (e.target.id !== 'cpV' && e.target.id !== 'cpC') return; R.ver = $('cpV').value.trim().replace(/^_/, ''); R.codigo = $('cpC').value.trim(); R.area = $('cpN').value; noVa = new Set(); const y = scrollY, tu = F.map(f => ({ f, s: f.s.img })); arma();
    for (const { f, s } of tu) { const n = s ? F.find(x => x.s.img === s) : null; if (n) { for (const [k] of TODO) if (f.de[k] === 'tu') { n.v[k] = f.v[k]; n.de[k] = 'tu'; } if (f.lab !== f.lab0.join(', ')) n.lab = f.lab; if (f.letra) n.letra = true; } else if (f.mano) F.push(f); } pinta(); scrollTo(0, y); });
  $('cpR').addEventListener('click', async e => {
    const id = e.target.id, dice = m => $('cpM').textContent = m;
    if (id === 'cpX') { cierra(); est(''); $('cpP').focus(); }
    if (id === 'cpA') { F.push({ s: { cap: [] }, sec: '', tipo: 'A', v: Object.fromEntries(TODO.map(([k]) => [k, ''])), de: {}, k: null, old: null, lab0: [], lab: '', mano: true }); const y = scrollY; pinta(); scrollTo(0, y); $(`pz${F.length - 1}_sec`).focus(); }
    if (id !== 'cpG') return; if (!PF.listo()) return dice('Todavía se están cargando los datos. Intenta en unos segundos.');
    const q = filas(); if (typeof q === 'string') return dice(q); e.target.disabled = true; dice('Guardando…');
    const n = await PF.guardaPlano(q.N, q.sale, q.base); if (n === false) { e.target.disabled = false; return dice('No se pudo guardar. Intenta otra vez.'); }
    const ya = R.ya; cierra(); est(`${ya ? `Correcciones guardadas en la versión ${q.v}.` : `Guardado. La versión ${q.v} rige desde el ${q.f0}.`} ${n ? `Se usa en ${n} PF cargados.` : 'Ningún PF cargado la usa todavía.'}`); $('cpZona').scrollIntoView({ block: 'start' });
  });
  async function toma(a) {
    if (!a) return; if (!PF.listo()) return est('Todavía se están cargando los datos. Intenta en unos segundos.'); cierra(); noVa = new Set(); est('Abriendo el plano…');
    try { const q = await LP.leer(await a.arrayBuffer(), a.name, medidas(), est); R = { ...q, pdf: true }; arma(); pinta(); est(`Listo: ${a.name}. Revisa los datos y guarda abajo.`); }
    catch (x) { console.error(x); cierra(); est('No se pudo abrir ese archivo. Revisa que sea el PDF del plano y que tengas conexión.'); }
  }
  $('cpP').onchange = e => { const a = e.target.files[0]; toma(a); e.target.value = ''; };
  const z = $('cpZona'); z.ondragover = e => { e.preventDefault(); z.classList.add('sobre'); }; z.ondragleave = () => z.classList.remove('sobre'); z.ondrop = e => { e.preventDefault(); z.classList.remove('sobre'); toma(e.dataTransfer.files[0]); };
})();
