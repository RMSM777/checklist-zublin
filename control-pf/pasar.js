// Ficha para pasar un PF a Dalux a mano: un paso por cada parte del formulario, en su mismo orden.
// La página no entra a Dalux. Lo avanzado queda en config/pasar para seguir desde otro equipo.
{
const $ = id => document.getElementById(id), esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
let st = null, leido = false, P = [];
const MENS = 'Déjalo vacío. Se llena cuando mensura tenga el levantamiento, nunca con el PK proyectado.';
// c: [dato, valor, aviso si está vacío, no copiar]
const c = (l, v, falta = '', fijo = false) => ({ l, v: String(v ?? '').trim(), falta, fijo });
const rango = b => { const m = /^\s*(\d+)\s*-\s*(\d+)\s*$/.exec(b || ''); return m ? `del ${m[1]} al ${m[2]}` : b; };
function guia(p, q) { return [c('N° de guía', p[q + '_guia'], 'Falta: cópialo de la guía'), c('Espesor (mm)', p[q + '_esp'], 'Falta: míralo en el plano o la guía'), c('m³ recepcionados', p[q + '_rec'], 'Falta: cópialo de la guía'), c('m³ proyectados', p[q + '_proy'], 'Falta: cópialo de la guía'), c('Con fibra', p[q + '_fib'], 'Falta: míralo en la guía', true)]; }
function pasos(p, a) {
  const menor = p.dir === 'PK menor', L = p.labor || '', ant = a && nPF(a.pf), T = p.tipo === 'Término de labor', num = nPF(p.pf), S = [];
  const add = (id, t, x) => S.push({ id, t, h: '', d: [], ...x });
  add('antes', ant ? 'Mira el PF anterior' : 'Revisa que no exista', { h: `<p>En Dalux, busca la labor en la lista de formularios.${ant ? ` El último debe ser el <b>PF-${esc(ant)}</b>. Si ya hay uno más nuevo, detente: este PF puede estar hecho.` : ' Si ya hay un PF de este tramo, detente.'}</p>`, d: [c('Labor para buscar', L, 'Falta la labor')] });
  if (!num) add('nuevo', 'Crea el formulario en blanco', { h: '<p>Aprieta <b>Nuevo</b> y entra en este orden:</p><ol class="ruta"><li>FORTIFICACIÓN MINERA</li><li>Formularios de puntos de retención</li><li>(PF-) PROTOCOLO DE RECEPCIÓN FORTIFICACIÓN</li></ol><p>No uses Duplicar: arrastra datos del PF viejo.</p>' });
  add('pin', 'Pon el pin en el plano', { h: `<ol class="ruta"><li>En Ubicación, toca el lápiz.</li><li>Elige el nivel${p.nivel || a?.nivel ? ` <b>${esc(p.nivel || a.nivel)}</b>` : ant ? ` que tiene el PF-${esc(ant)}` : ' de la labor'}.</li><li>Abre el plano de ese nivel que termina en <b>Minería</b>.</li><li>Acerca hasta leer las etiquetas de mensura y busca <b>${esc(L)}</b>.</li><li>Pon el pin sobre el bloque de la tronadura nueva${p.pkIni && p.pkFin && !T ? `, entre el PK ${esc(p.pkIni)} y el ${esc(p.pkFin)}` : p.pkIni ? `, desde el PK ${esc(p.pkIni)}` : p.pkFin ? `, hasta el PK ${esc(p.pkFin)}` : ''}.</li><li>Confirma con ✓.</li></ol><p>La labor y el subsistema se llenan solos. Si no dice <b>${esc(L)}</b>, el pin quedó en otra labor: muévelo.</p>` });
  add('general', 'Fecha, turno y PK', { d: [c('Fecha', p.fecha, 'Falta la fecha'), c('Turno', p.turno, 'Falta el turno', true), c('PK inicial', p.pkIni, menor || !ant ? MENS : `Queda vacío: el PF-${ant} no tiene su PK final.`), c('PK final', p.pkFin, menor && ant ? `Queda vacío: el PF-${ant} no tiene su PK inicial.` : MENS)] });
  add('roca', 'Sección y primera capa', { d: [c('Sección', p.sec, 'Falta: confírmala en el plano', true), c('Aplica primera capa de shotcrete', p.r_ap || 'NO', '', true), ...(p.r_ap === 'SI' ? guia(p, 'r') : [])] });
  const l2 = p.p_l2 && !/no aplica/i.test(p.p_l2);
  add('pernos', 'Control de pernos', { h: '<p>Deja como viene: helicoidal A440-280H, 22 mm, cada 1,2 m, ítems 2.0 a 2.9 en SI.</p>', d: [c('Largo perno 1', p.p_l1, 'Falta: míralo en el plano', true), c('Total perno 1', p.p_t1, 'Falta: cuántos van de este largo'), c('Largo perno 2', l2 ? p.p_l2 : 'No aplica', '', true), ...(l2 ? [c('Total perno 2', p.p_t2, 'Falta: cuántos van de este largo')] : []), c('Pernos de fibra', p.p_fib || 'NO', '', true), ...(p.p_fib === 'SI' ? [c('Largo fibra', p.p_fl, 'Falta', true), c('Cantidad de fibra', p.p_ft, 'Falta')] : []), c('TOTAL: se calcula solo y debe dar', p.p_tot, 'Falta calcularlo', true)] });
  add('paradas', `Paradas${p.paradas.length ? ` (${p.paradas.length})` : ''}`, { h: p.paradas.length ? '<p>Por cada una aprieta <b>⊕ Añadir grupo</b>. Los números de perno se marcan de a uno: el que marcas desaparece y el siguiente queda arriba.</p>' : '<p class="it ver">Este PF no trae paradas. Complétalas antes de seguir.</p>', par: numeros(p).map(z => ({ ...p.paradas[z.i], pk: z.pk })) });
  add('malla', 'Control de malla', { d: p.m_ap === 'SI' ? [c('Lleva malla', 'SI', '', true), c('Tipo', p.m_tipo, 'Falta', true), c('m² de malla', p.m_m2, 'Faltan los m²'), c('Instalación', p.m_inst, 'Falta: mírala en el plano', true), ...[0, 1, 2, 3, 4].filter(i => p['m_3' + i]).map(i => c('Ítem 3.' + i, p['m_3' + i], '', true))] : [c('Lleva malla', p.m_ap || 'NO', '', true)] });
  add('shot', 'Shotcrete sobre malla', { d: [c('Aplica', p.s_ap || 'NO', '', true), ...(p.s_ap === 'SI' ? [...guia(p, 's'), c('Cobertura', p.s_sec, '', true)] : [])] });
  add('guardar', num ? 'Guarda' : 'Guarda y anota el número', { h: `<p>Aprieta <b>Guardar</b>, no Reenviar. Después abre el PF otra vez y comprueba la labor y los PK.</p>${num ? '' : '<div class="fila"><label>Número que le puso Dalux<input id="paN" inputmode="numeric" autocomplete="off" placeholder="1052"></label><button class="p" id="paG">Guardarlo aquí</button></div><p id="paE" role="status"></p>'}`, fin: 1 });
  add('plano', 'Plano de fortificación: al final', { h: '<p>Se agrega cuando el PF va a firma. En Dalux se elige en dos pasos: primero el nivel, por ejemplo ACARREO, y después el plano.</p>', d: [c('Plano', p.plano, 'Queda pendiente hasta la firma')], fin: 2 });
  return S;
}
const fila = (x, i, j) => `<div class="dato${x.v ? '' : ' sinv'}"><span>${esc(x.l)}</span><b>${esc(x.v || x.falta || 'Vacío')}</b>${x.v && !x.fijo ? `<button data-cp="${i}.${j}" aria-label="Copiar ${esc(x.l)}">Copiar</button>` : ''}</div>`;
const parada = (x, i) => `<div class="parada${st.par.includes(i) ? ' ya' : ''}"><label><input type="checkbox" data-par="${i}"${st.par.includes(i) ? ' checked' : ''}>Parada ${esc(x.n || 'sin número')}</label>
  ${fila(c('N° de parada', x.n, 'Falta: sigue la numeración anterior'), 'p' + i, 'n')}${fila(c('PK', x.pk, 'Falta el PK de la parada'), 'p' + i, 'pk')}${fila(c('N° de perno: marca', rango(x.b), 'Falta: míralo en el plano', true), 'p' + i, 'b')}${x.o ? fila(c('Observación', x.o), 'p' + i, 'o') : ''}</div>`;
const guardaSt = () => PF.ajuste.pon('pasar', st);
const nombre = () => { const p = st.pf, a = st.prev && nPF(st.prev.pf); return nPF(p.pf) ? `PF-${nPF(p.pf)}, ${p.labor}` : a ? `Siguiente al PF-${a}, ${p.labor}` : `Nuevo, ${p.labor || 'sin labor'}`; };
function pinta() {
  if (!st) { $('pa').innerHTML = `<p>${leido ? 'No hay ningún PF para pasar. Prepáralo primero en <a href="#crear">Crear PF</a>.' : 'Cargando…'}</p>`; return; }
  P = pasos(st.pf, st.prev); const n = P.filter(s => st.ya.includes(s.id)).length, r = revisar(st.pf, st.prev, st.next || null, PF.tabla(), undefined, enCadena(st.pf, PF.todos())), malos = r.R.filter(x => x.s === 'obs' && !x.vac);
  if (!P.some(s => s.id === st.ab)) st.ab = P.find(s => !st.ya.includes(s.id))?.id || '';
  $('vh').textContent = 'Pásalo a Dalux'; $('vp').textContent = nombre();
  $('pa').innerHTML = `${malos.length ? `<div class="it obs"><b>Corrige esto antes de pasarlo</b>${malos.map(x => esc(x.t + ': ' + x.d)).join('<br>')}</div>` : ''}
  <div class="barra"><b>${n} de ${P.length} pasos</b><progress max="${P.length}" value="${n}" aria-label="Pasos listos"></progress></div>
  <p>Abre Dalux y sigue los pasos. Esta página no entra a Dalux: tú copias cada dato. Si cambias de equipo, sigues donde quedaste.</p>
  <ol class="pasar">${P.map((s, i) => `<li class="${st.ya.includes(s.id) ? 'ya' : ''}"><details id="pa_${s.id}" data-id="${s.id}"${st.ab === s.id ? ' open' : ''}><summary><span class="num">${st.ya.includes(s.id) ? '✓' : i + 1}</span>${esc(s.t)}</summary><div class="cuer">${s.h}${s.d.map((x, j) => fila(x, i, j)).join('')}${(s.par || []).map(parada).join('')}${s.fin === 1 && !nPF(st.pf.pf) ? '' : `<button class="p" data-ok="${s.id}">${st.ya.includes(s.id) ? 'Marcar como pendiente' : s.fin === 2 ? 'Plano agregado' : 'Listo, seguir'}</button>`}</div></details></li>`).join('')}</ol>
  <div class="fila"><button id="paV">Ver o corregir el PF completo</button><button id="paX">Dejar de pasar este PF</button></div>
  <p class="nota">Los nombres de botones son los de Dalux en el computador. En el celular pueden estar en otro lugar.</p>`;
}
$('pa').addEventListener('toggle', e => { const d = e.target; if (d.tagName !== 'DETAILS' || !st) return; if (d.open) { st.ab = d.dataset.id; $('pa').querySelectorAll('details[open]').forEach(x => x !== d && (x.open = false)); } }, true);
$('pa').addEventListener('change', e => { const i = e.target.dataset.par; if (i == null) return; st.par = e.target.checked ? [...st.par, +i] : st.par.filter(x => x !== +i); e.target.closest('.parada').classList.toggle('ya', e.target.checked); guardaSt(); });
$('pa').addEventListener('click', async e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.cp) { const [i, j] = b.dataset.cp.split('.'), v = i[0] === 'p' ? st.pf.paradas[i.slice(1)][j] : P[i].d[j].v; await PF.copia(v, `Copiado: ${v}`); }
  else if (b.dataset.ok) { const k = b.dataset.ok, sale = st.ya.includes(k); st.ya = sale ? st.ya.filter(x => x !== k) : [...st.ya, k]; const i = P.findIndex(s => s.id === k); st.ab = sale ? k : (P.slice(i + 1).find(s => !st.ya.includes(s.id)) || {}).id || ''; if (!sale && !st.ab) st.ab = '-'; pinta(); guardaSt(); ($('pa_' + st.ab)?.closest('li') || $('pa')).scrollIntoView({ block: 'start' }); $('pa_' + st.ab)?.querySelector('summary').focus({ preventScroll: true }); }
  else if (b.id === 'paV') PF.edita(st.pf, st.prev, st.next);
  else if (b.id === 'paX') { if (!b.dataset.si) { b.dataset.si = 1; b.textContent = '¿Seguro? Toca otra vez'; return; } st = null; guardaSt(); location.hash = 'crear'; }
  else if (b.id === 'paG') {
    const n = nPF($('paN').value), est = m => $('paE').textContent = m; if (!/^\d+$/.test(n)) return est('Escribe solo el número, por ejemplo 1052.');
    if (!PF.listo()) return est('Todavía se están cargando los datos. Intenta en unos segundos.');
    if (PF.todos().some(p => nPF(p.pf) === n)) return est(`Ya hay un PF-${n} guardado aquí. Revisa el número en Dalux.`);
    b.disabled = true; try { await PF.guarda({ ...st.pf, pf: n }); st.pf.pf = n; st.ya.push('guardar', 'nuevo'); st.ab = 'plano'; pinta(); guardaSt(); PF.aviso(`Guardado como PF-${n}.`); } catch { est('No se pudo guardar. Intenta otra vez.'); b.disabled = false; }
  }
});
$('pa').addEventListener('input', e => { if (e.target.id === 'paN') $('paE').textContent = ''; });
window.pasarPF = (pf, prev, next) => { const J = o => JSON.parse(JSON.stringify(o)); st = { pf: J(pf), prev: prev ? J(prev) : null, next: next ? J(next) : null, ya: [], par: [], ab: 'antes' }; leido = true; guardaSt(); location.hash = 'pasar'; pinta(); };
// lo que quedó a medias, aquí o en otro equipo
async function lee() { if (!leido && PF.listo()) { const g = await PF.ajuste.lee('pasar'); if (!leido) { st = g?.pf ? g : null; leido = true; } } }
window.pintaPasar = async () => { pinta(); if (!leido) { await lee(); if (location.hash === '#pasar') pinta(); } };
window.pasarPend = async () => { await lee(); const n = st ? pasos(st.pf, st.prev).filter(s => !st.ya.includes(s.id)).length : 0; return st && n ? `${nombre()}: ${n === 1 ? 'queda 1 paso' : `quedan ${n} pasos`}` : ''; };
}
