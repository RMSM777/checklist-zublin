/* v2/controlpf.js — porcentaje en los cuatro grupos de Control PF. Lo agrega v2/app.js; no guarda ni calcula nada más. */
window.QCDV2 = (function(){
'use strict';
document.documentElement.classList.add('v2');
function pone(){
  document.querySelectorAll('.cu').forEach(c => { const B = [...c.querySelectorAll('button')], N = B.map(b => +((b.querySelector('b') || {}).textContent || '').replace(/\D/g, '')), t = N.reduce((a, n) => a + n, 0); if(!t || B.length !== 4) return; B.forEach((b, i) => { const v = (N[i] / t * 100).toFixed(1).replace('.', ',') + '%'; if(b.dataset.pct !== v) b.dataset.pct = v; }); });
}
const m = document.getElementById('loR'); if(m) new MutationObserver(pone).observe(m, { childList:true, subtree:true });
const ver = () => { const a = document.querySelector('nav a[aria-current]'); if(a && innerWidth < 700) a.scrollIntoView({ block:'nearest', inline:'center' }); };
addEventListener('hashchange', () => setTimeout(ver, 50)); pone(); setTimeout(ver, 300);
return {};
})();
