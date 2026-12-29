/* Pide la cuenta antes de abrir un reporte. Revisa la sesión guardada en el equipo, así también funciona sin señal.
   Los datos los protege la base; esto solo ordena la entrada. verificar.html queda libre a propósito (códigos QR de los PDF). */
(function(){ var s;
  /* sin red no hay cómo ingresar: los reportes que se llenan a mano se pueden usar igual en esta visita */
  try { if(sessionStorage.getItem('qcd_sinred') === '1' && /\/(checklist-|reporte-(diario|cambio)|cambio-turno|listado-|informe-)/.test(location.pathname)) return; } catch(e){}
  try { s = JSON.parse(localStorage.getItem('cizdt_sesion') || 'null'); } catch(e){ return; }
  if(!s || !s.refresh) location.replace('login.html?volver=' + encodeURIComponent(location.pathname.split('/').pop().replace(/(\.html)?$/, '.html'))); })();
