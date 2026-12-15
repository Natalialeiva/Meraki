(function(){
 'use strict';
 const dinero=v=>new Intl.NumberFormat('es-CL',{style:'currency',currency:'CLP',maximumFractionDigits:2}).format(Number(v));
 const fecha=v=>v?v.slice(0,10).split('-').reverse().join('-')+(v.length>10?' '+v.slice(11):''):'Sin registro';
 const periodo={sin_suscripcion:'Sin suscripción',gratuito:'Período gratuito vigente',activa:'Período pagado vigente',vencida:'Sin período vigente'};
 const paginacion=(pagina,total,tamano=50)=>({oculta:pagina===1&&total<=tamano,anterior:pagina<=1,siguiente:pagina*tamano>=total,texto:'Página '+pagina+' de '+Math.max(pagina,Math.ceil(total/tamano))});
 function presentarUltimoAcceso(s){
  const limite=s.acceso_hasta;
  if(!limite||(s.fecha_inicio&&limite<=s.fecha_inicio)) return ['Último día de acceso','Sin registro'];
  // La API entrega un DATE de Santiago. Se resta un día calendario sin convertirlo en un instante local.
  const anterior=new Date(limite+'T00:00:00Z');
  anterior.setUTCDate(anterior.getUTCDate()-1);
  const etiqueta=s.fecha_fin_prueba&&limite<=s.fecha_fin_prueba?'Último día de acceso gratuito':'Último día de acceso';
  return [etiqueta,fecha(anterior.toISOString().slice(0,10))];
 }
 function presentarFechaCobro(s,ahora=new Date()){
  const partes=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Santiago',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(ahora);
  const hoy=['year','month','day'].map(tipo=>partes.find(p=>p.type===tipo).value).join('-');
  const registrada=s.fecha_proximo_cobro;
  const renovar=s.renovacion_automatica&&s.estado_suscripcion!=='cancelada';
  const anteriorAlLimite=registrada&&[s.fecha_fin_prueba,s.acceso_hasta].some(limite=>limite&&registrada<limite);
  if(!registrada) return {etiqueta:'Próxima renovación',valor:'Sin renovación programada'};
  if(!renovar) return {etiqueta:'Fecha de renovación registrada',valor:fecha(registrada),nota:'Renovación automática desactivada.'};
  if(anteriorAlLimite) return {etiqueta:'Renovación originalmente prevista',valor:fecha(registrada),nota:'La fecha de renovación es anterior al fin de la vigencia.'};
  if(s.pago_pendiente) return {etiqueta:'Fecha de renovación registrada',valor:fecha(registrada),nota:'Hay un pago pendiente de resolución. Consulta el historial de pagos.'};
  if(registrada<=hoy) return {etiqueta:'Fecha de renovación registrada',valor:fecha(registrada),nota:registrada<hoy?'La fecha registrada ya pasó. Consulta el historial para verificar si hubo un cobro.':'La fecha registrada es hoy. Consulta el historial para verificar si hubo un cobro.'};
  return {etiqueta:'Próxima renovación prevista',valor:fecha(registrada)};
 }
 if(typeof module!=='undefined'&&module.exports){module.exports={dinero,fecha,periodo,paginacion,presentarFechaCobro,presentarUltimoAcceso};return;}
 const $=s=>document.querySelector(s),estado=$('#estado');
 let csrf='',sesion=0,conectada=true;
 const versiones={lista:0,detalle:0,resumen:0,importes:0,emprendimientos:0};
 function limpiarPrivados(){for(const s of ['#negocios','#datosDetalle','#cobros','#indicadores','#emprendimientos'])$(s)?.replaceChildren();limpiarIndicadores();}
 async function api(ruta,method='GET',datos,vigente=()=>true){
  const s=sesion;
  const r=await fetch('/api/admin'+ruta,{method,credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json','X-Meraki-Action':'1',...(csrf?{'X-Meraki-CSRF':csrf}:{})},body:datos?JSON.stringify(datos):undefined});
  if(!vigente()||s!==sesion)throw Object.assign(Error('Respuesta anterior descartada'),{obsoleta:true});
  let d;try{d=await r.json();}catch{throw Error('No se pudo leer la respuesta. Actualiza antes de intentar nuevamente.');}
  if(r.status===401&&!$('#loginAdmin')){conectada=false;sesion++;limpiarPrivados();location.assign('/admin/login');throw Error('La sesión venció. Inicia sesión nuevamente.');}
  if(!r.ok)throw Object.assign(Error(d.mensaje||'No se pudo completar la consulta'),{status:r.status});return d;
 }
 function nodo(tag,texto,clase){const e=document.createElement(tag);if(texto!==undefined)e.textContent=texto;if(clase)e.className=clase;return e;}
 function definiciones(filas){const dl=nodo('dl');for(const [k,v]of filas){const dd=nodo('dd');if(v&&typeof v==='object')dd.append(v);else dd.textContent=v??'Sin registro';dl.append(nodo('dt',k),dd);}return dl;}
 function tarjetaSuscripcion(titulo,filas,encabezado){
  const tarjeta=nodo('article',undefined,'admin-suscripcion-tarjeta');
  tarjeta.append(nodo('h3',titulo));
  if(encabezado)tarjeta.append(encabezado);
  tarjeta.append(definiciones(filas));
  return tarjeta;
 }
 const rotulo=valor=>valor?valor.charAt(0).toUpperCase()+valor.slice(1).replaceAll('_',' '):'Sin registro';
 const etiqueta=(texto,positiva=false)=>nodo('span',texto,'admin-suscripcion-estado'+(positiva?' admin-suscripcion-estado--positivo':''));
 function actualizarPaginas(nav,etiqueta,anterior,siguiente,p,total,tamano=50){const d=paginacion(p,total,tamano);$(nav).hidden=d.oculta;$(etiqueta).textContent=d.texto;$(anterior).disabled=d.anterior;$(siguiente).disabled=d.siguiente;}
 const login=$('#loginAdmin');
 if(login){login.onsubmit=async e=>{e.preventDefault();const b=login.querySelector('button');if(b.disabled)return;b.disabled=true;estado.textContent='Comprobando acceso…';try{await api('/auth/login','POST',Object.fromEntries(new FormData(login)));login.reset();location.assign('/admin/');}catch(err){estado.textContent=err.message;login.elements.namedItem('password').value='';}finally{b.disabled=false;}};return;}
 let pagina=1,idDetalle=null,paginaCobros=1,actual=null,intento=null,paginaEmprendimientos=1;
 const titulos={resumen:'Resumen general',emprendedoras:'Emprendedoras',emprendimientos:'Emprendimientos',suscripciones:'Suscripciones y pagos'};
 function vista(nombre,enfocar=true){if(!titulos[nombre])nombre='resumen';for(const e of document.querySelectorAll('[data-panel]'))e.hidden=e.dataset.panel!==nombre;for(const a of document.querySelectorAll('[data-vista]')){if(a.dataset.vista===nombre)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current');}const esResumen=nombre==='resumen';$('.introduccion').classList.toggle('introduccion--resumen',esResumen);const esEmprendedoras=nombre==='emprendedoras';$('#descripcionAdmin').hidden=esResumen||esEmprendedoras;$('#descripcionEmprendedoras').hidden=!esEmprendedoras;$('#descripcionResumen').hidden=!esResumen;$('#actualizarResumen').hidden=!esResumen;$('#tituloVistaAdmin').textContent=titulos[nombre];if(enfocar)$('#tituloVistaAdmin').focus();if(nombre==='emprendimientos')void listarEmprendimientos();if(nombre==='suscripciones'&&!versiones.importes)void consultarImportes();}
 function verSuscripcion(id){
  idDetalle=id;
  paginaCobros=1;
  location.hash='suscripciones';
  vista('suscripciones');
  void detalle();
 }
 function errorVisible(e){if(!e.obsoleta&&conectada)estado.textContent=e.message;}
 async function listar(){const v=++versiones.lista,vigente=()=>v===versiones.lista&&conectada;const params=new URLSearchParams(new FormData($('#buscar')));params.set('pagina',pagina);$('#negocios').replaceChildren();$('#cantidad').textContent='Cargando emprendedoras…';$('#anterior').disabled=$('#siguiente').disabled=true;
  try{const d=await api('/emprendedoras?'+params,'GET',undefined,vigente);if(!vigente())return;
   const etiquetas=['Emprendedora','Emprendimiento','Correo','Estado','Acción'];
   for(const n of d.emprendedoras){
    const tr=nodo('tr');
    tr.setAttribute('role','row');
    const responsable=n.responsable_nombre+' '+n.responsable_apellido;
    const valores=[responsable,n.nombre||'Sin emprendimiento',n.responsable_correo];
    valores.forEach((valor,i)=>{
     const td=nodo('td',valor);
     td.setAttribute('role','cell');
     td.setAttribute('data-label',etiquetas[i]);
     tr.append(td);
    });
    const estado=nodo('td');
    estado.setAttribute('role','cell');
    estado.setAttribute('data-label',etiquetas[3]);
    const estilo='admin-emprendedoras-estado'+(n.estado_cuenta==='activa'?' admin-emprendedoras-estado--activa':'');
    estado.append(nodo('span',rotulo(n.estado_cuenta),estilo));
    const accion=nodo('td');
    accion.setAttribute('role','cell');
    accion.setAttribute('data-label',etiquetas[4]);
    const boton=nodo('button','Ver suscripción');
    boton.type='button';
    boton.setAttribute('aria-label','Ver suscripción de '+responsable);
    boton.onclick=()=>verSuscripcion(n.id_emprendedora);
    accion.append(boton);
    tr.append(estado,accion);
    $('#negocios').append(tr);
   }
   if(!d.emprendedoras.length){const tr=nodo('tr',undefined,'admin-emprendedoras-sin-resultados'),td=nodo('td','No hay emprendedoras para estos filtros.');tr.setAttribute('role','row');td.setAttribute('role','cell');td.colSpan=5;tr.append(td);$('#negocios').append(tr);}
   $('#cantidad').textContent=d.total+(d.total===1?' encontrada':' encontradas');actualizarPaginas('#paginasNegocios','#pagina','#anterior','#siguiente',pagina,d.total);
  }catch(e){if(vigente()){$('#negocios').replaceChildren();$('#cantidad').textContent='No disponible';errorVisible(e);}}
 }
 async function listarEmprendimientos(){
  const v=++versiones.emprendimientos,vigente=()=>v===versiones.emprendimientos&&conectada;
  const params=new URLSearchParams(new FormData($('#buscarEmprendimientos')));params.set('pagina',paginaEmprendimientos);
  $('#emprendimientos').replaceChildren();$('#cantidadEmprendimientos').textContent='Cargando emprendimientos…';$('#emprendimientosAnterior').disabled=$('#emprendimientosSiguiente').disabled=true;
  try{const d=await api('/emprendimientos?'+params,'GET',undefined,vigente);if(!vigente())return;
   for(const n of d.emprendimientos){
    const tarjeta=nodo('article');
    tarjeta.append(nodo('h3',n.nombre),definiciones([
     ['Responsable',n.responsable_nombre+' '+n.responsable_apellido],
     ['Comuna',n.comuna],
     ['Publicación',etiqueta(n.emprendimiento_activo?'Publicado':'No publicado',n.emprendimiento_activo)]
    ]));
    const ficha=nodo('details',undefined,'admin-ficha-negocio');
    const expandir=nodo('summary','Ver detalle');
    expandir.setAttribute('aria-label','Ver detalle de '+n.nombre);
    const datos=[['Descripción',n.descripcion],['Dirección',n.direccion],['Correo de la responsable',n.responsable_correo]].filter(([,valor])=>valor?.trim());
    ficha.append(expandir,datos.length?definiciones(datos):nodo('p','Sin información adicional registrada.'));
    const suscripcion=nodo('button','Ver suscripción');
    suscripcion.type='button';
    suscripcion.setAttribute('aria-label','Ver suscripción de '+n.nombre);
    suscripcion.onclick=()=>verSuscripcion(n.id_emprendedora);
    tarjeta.append(ficha,suscripcion);
    $('#emprendimientos').append(tarjeta);
   }
   if(!d.emprendimientos.length)$('#emprendimientos').textContent='No hay emprendimientos para estos filtros.';
   $('#cantidadEmprendimientos').textContent=d.total+' emprendimiento(s) encontrado(s).';actualizarPaginas('#paginasEmprendimientos','#paginaEmprendimientos','#emprendimientosAnterior','#emprendimientosSiguiente',paginaEmprendimientos,d.total);
  }catch(e){if(vigente()){$('#emprendimientos').replaceChildren();$('#cantidadEmprendimientos').textContent='Listado de emprendimientos no disponible. Vuelve a buscar para reintentar.';errorVisible(e);}}
 }
 function limpiarIndicadores(){
  $('#indicadoresGenerales').hidden=true;
  for(const indicador of document.querySelectorAll('[data-indicador]'))indicador.textContent='';
 }
 async function resumen(){
  const v=++versiones.resumen,vigente=()=>v===versiones.resumen&&conectada;
  const boton=$('#actualizarResumen'), mensaje=$('#estadoResumen');
  boton.disabled=true;
  mensaje.hidden=false;
  mensaje.textContent='Cargando indicadores…';
  try{
   const n=await api('/indicadores','GET',undefined,vigente);
   for(const indicador of document.querySelectorAll('[data-indicador]')){
    const valor=n[indicador.dataset.indicador];
    indicador.textContent=valor==null?'No disponible':String(valor);
   }
   $('#indicadoresGenerales').hidden=false;
   mensaje.hidden=true;
  }catch(e){
   if(vigente()){
    limpiarIndicadores();
    mensaje.textContent='Indicadores no disponibles. Actualiza el resumen para reintentar.';
   }
  }finally{if(vigente())boton.disabled=false;}
 }
 async function consultarImportes(){
  const v=++versiones.importes,vigente=()=>v===versiones.importes&&conectada;
  const boton=$('#filtroMes').querySelector('button'), mensaje=$('#estadoImportes'), tarjetas=$('#indicadores');
  const mes=$('#mes').value;
  boton.disabled=true;
  tarjetas.replaceChildren();
  mensaje.hidden=false;
  mensaje.textContent='Consultando importes…';
  try{
   const d=await api('/resumen?mes='+encodeURIComponent(mes),'GET',undefined,vigente);
   const importes=[
    ['Suscripciones cobradas este mes',d.mensual_registrado,mes.split('-').reverse().join('-')],
    ['Total histórico de suscripciones cobradas',d.total_registrado,'Todos los períodos']
   ];
   for(const [titulo,valor,periodoConsultado] of importes){
    const tarjeta=nodo('article');
    tarjeta.append(
     nodo('h3',titulo),
     nodo('small',periodoConsultado),
     nodo('strong',valor==null?'No disponible':dinero(valor))
    );
    tarjetas.append(tarjeta);
   }
   mensaje.hidden=true;
  }catch(e){
   if(vigente())mensaje.textContent='Importes no disponibles. Vuelve a consultar el mes para reintentar.';
  }finally{if(vigente())boton.disabled=false;}
 }
 async function detalle(){const v=++versiones.detalle,vigente=()=>v===versiones.detalle&&conectada;actual=null;$('#detalle').hidden=false;$('#ayudaDetalle').hidden=true;$('#accionesSuscripcion').hidden=true;$('#historialSuscripcion').hidden=true;$('#tituloDetalle').textContent='';$('#datosDetalle').textContent='Cargando detalle…';$('#cobros').replaceChildren();$('#abrirCancelacion').hidden=true;$('#avisoCancelacion').textContent='';$('#cobrosAnterior').disabled=$('#cobrosSiguiente').disabled=true;
  try{const d=await api('/emprendedoras/'+idDetalle+'?pagina_cobros='+paginaCobros,'GET',undefined,vigente);if(!vigente())return;actual=d.emprendimiento;
   const responsable=actual.responsable_nombre+' '+actual.responsable_apellido;
   $('#tituloDetalle').textContent=actual.nombre||responsable;
   const plan=nodo('div',undefined,'admin-suscripcion-plan');
   plan.append(nodo('strong',actual.id_suscripcion?'Meraki mensual':'Sin suscripción'),nodo('span','Precio mensual registrado: '+(actual.monto_mensual==null?'Sin suscripción':dinero(actual.monto_mensual))));
   const tarjetas=nodo('div',undefined,'admin-suscripcion-cuadricula');
   const cobro=presentarFechaCobro(actual);
   const vigencia=tarjetaSuscripcion('Fechas y vigencia',[
    ['Inicio de suscripción',fecha(actual.fecha_inicio)],
    ['Fin del período gratuito',fecha(actual.fecha_fin_prueba)],
    presentarUltimoAcceso(actual),
    [cobro.etiqueta,cobro.valor]
   ]);
   if(cobro.nota)vigencia.append(nodo('p',cobro.nota,'ayuda'));
   tarjetas.append(
    tarjetaSuscripcion('Suscripción',[
     ['Estado',etiqueta(actual.estado_suscripcion==='prueba'?'En prueba':actual.estado_suscripcion?rotulo(actual.estado_suscripcion):'Sin suscripción',actual.estado_suscripcion==='activa')],
     ['Período',periodo[actual.periodo]],
     ['Renovación automática',etiqueta(actual.renovacion_automatica?'Habilitada':'Deshabilitada',actual.renovacion_automatica)],
     ['Inscripción Oneclick',etiqueta(actual.estado_inscripcion?rotulo(actual.estado_inscripcion):'Sin inscripción',actual.estado_inscripcion==='completada')]
    ],plan),
    vigencia
   );
   $('#datosDetalle').replaceChildren(tarjetas);
   $('#abrirCancelacion').hidden=!actual.id_suscripcion||actual.estado_suscripcion==='cancelada';$('#abrirCancelacion').disabled=actual.pago_pendiente;
   $('#avisoCancelacion').textContent=actual.pago_pendiente?'Hay un cobro pendiente: debe resolverse antes de cancelar. No se consulta automáticamente a Transbank.':actual.estado_suscripcion==='cancelada'?'Renovaciones canceladas localmente. La inscripción Oneclick no se elimina desde este panel.':'';
   $('#accionesSuscripcion').hidden=$('#abrirCancelacion').hidden&&!$('#avisoCancelacion').textContent;
   $('#historialSuscripcion').hidden=false;
   for(const p of d.cobros){const a=nodo('article');a.append(nodo('h3','Pago de suscripción'),definiciones([['Monto',dinero(p.monto)],['Estado',p.estado],['Procesamiento',p.proceso],['Intento',p.intento],['Período',fecha(p.periodo_inicio)+' a '+fecha(p.periodo_fin)],['Creación (Santiago)',fecha(p.fecha_creacion)],['Pago (Santiago)',fecha(p.fecha_pago)],['Resultado',p.estado==='rechazado'?'El cobro fue rechazado; no acredita pago aprobado.':p.estado==='pendiente'?'Resultado pendiente de resolución.':p.proceso==='finalizado'?'Aprobación registrada en integración.':'Requiere revisión']]));$('#cobros').append(a);}
   if(!d.cobros.length)$('#cobros').append(nodo('p',paginaCobros===1?'Sin pagos registrados.':'Sin pagos registrados en esta página.','admin-suscripcion-pagos-vacio'));actualizarPaginas('#paginasCobros','#paginaCobros','#cobrosAnterior','#cobrosSiguiente',paginaCobros,d.total_cobros);$('#tituloDetalle').focus({preventScroll:true});
  }catch(e){if(vigente()){$('#datosDetalle').textContent='No se pudo cargar el detalle. Selecciona nuevamente la emprendedora.';errorVisible(e);}}
 }
 const dialogo=$('#confirmacionCancelacion');
 $('#abrirCancelacion').onclick=()=>{if(!actual?.id_suscripcion)return;if(intento&&intento.suscripcion!==actual.id_suscripcion){estado.textContent='Verifica primero la cancelación anterior antes de iniciar otra.';return;}$('#destinoCancelacion').textContent=actual.nombre||actual.responsable_nombre;if(!intento){$('#motivoCancelacion').value='';$('#motivoCancelacion').readOnly=false;$('#estadoCancelacion').textContent='';$('#confirmarCancelacion').textContent='Confirmar cancelación local';}dialogo.showModal();$('#motivoCancelacion').focus();};
 $('#volverCancelacion').onclick=()=>dialogo.close();
 let enviando=false;
 $('#cancelarSuscripcion').onsubmit=async e=>{e.preventDefault();if(enviando||!actual)return;const motivo=$('#motivoCancelacion').value.trim();if(!intento){if(motivo.length<10||motivo.length>500){$('#estadoCancelacion').textContent='Escribe entre 10 y 500 caracteres.';return;}intento={suscripcion:actual.id_suscripcion,motivo,clave:crypto.randomUUID()};}enviando=true;$('#confirmarCancelacion').disabled=true;$('#volverCancelacion').disabled=true;$('#motivoCancelacion').readOnly=true;$('#estadoCancelacion').textContent='Registrando la cancelación local…';
  try{const d=await api('/suscripciones/'+intento.suscripcion+'/cancelar','POST',{motivo:intento.motivo,clave:intento.clave});estado.textContent=d.mensaje;intento=null;dialogo.close();await Promise.all([detalle(),listar(),listarEmprendimientos(),resumen()]);}
  catch(error){if(!error.status||error.status>=500){$('#estadoCancelacion').textContent='No se pudo confirmar el resultado. Verifica la misma cancelación antes de iniciar otra; no se generará una clave nueva.';$('#confirmarCancelacion').textContent='Verificar cancelación';}else{intento=null;$('#motivoCancelacion').readOnly=false;$('#estadoCancelacion').textContent=error.message;}}
  finally{enviando=false;$('#confirmarCancelacion').disabled=false;$('#volverCancelacion').disabled=false;}
 };
 dialogo.addEventListener('cancel',e=>{if(enviando)e.preventDefault();});
 $('#buscarEmprendimientos').onsubmit=e=>{e.preventDefault();paginaEmprendimientos=1;void listarEmprendimientos();};$('#emprendimientosAnterior').onclick=()=>{if(paginaEmprendimientos>1){paginaEmprendimientos--;void listarEmprendimientos();}};$('#emprendimientosSiguiente').onclick=()=>{paginaEmprendimientos++;void listarEmprendimientos();};
 $('#buscar').onsubmit=e=>{e.preventDefault();pagina=1;void listar();};$('#anterior').onclick=()=>{if(pagina>1){pagina--;void listar();}};$('#siguiente').onclick=()=>{pagina++;void listar();};
 $('#filtroMes').onsubmit=e=>{e.preventDefault();void consultarImportes();};$('#actualizarResumen').onclick=()=>void resumen();
 $('#cobrosAnterior').onclick=()=>{if(paginaCobros>1){paginaCobros--;void detalle();}};$('#cobrosSiguiente').onclick=()=>{paginaCobros++;void detalle();};
 $('#irEmprendedoras').onclick=()=>{location.hash='emprendedoras';vista('emprendedoras');};
 $('#salir').onclick=async()=>{try{await api('/auth/logout','POST');conectada=false;sesion++;limpiarPrivados();location.assign('/admin/login');}catch(e){errorVisible(e);}};
 function vistaDesdeHash(enfocar){
  if(location.hash==='#historial'){
   location.replace('#resumen');
   vista('resumen',enfocar);
   return;
  }
  vista(location.hash.slice(1),enfocar);
 }
 addEventListener('hashchange',()=>vistaDesdeHash(true));
 const partes=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Santiago',year:'numeric',month:'2-digit'}).formatToParts(new Date());$('#mes').value=partes.find(p=>p.type==='year').value+'-'+partes.find(p=>p.type==='month').value;
 void api('/auth/yo').then(d=>{csrf=d.csrf;$('#identidadAdmin').textContent=d.correo;vistaDesdeHash(false);return Promise.all([listar(),resumen()]);}).catch(errorVisible);
})();
