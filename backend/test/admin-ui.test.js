const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const codigo=fs.readFileSync(path.join(__dirname,'../../frontend/admin/admin.js'),'utf8');
const pausa=()=>new Promise(setImmediate),diferida=()=>{let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b;});return{promise,resolve,reject};};
function elemento(tag='div'){return{tag,children:[],attributes:{},dataset:{},classList:{toggle(){}},hidden:false,value:'',textContent:'',disabled:false,append(...h){this.children.push(...h);},replaceChildren(...h){this.children=h;this.textContent='';},setAttribute(k,v){this.attributes[k]=v;},removeAttribute(k){delete this.attributes[k];},focus(){this.enfocado=true;},scrollIntoView(){},addEventListener(){},showModal(){this.open=true;},close(){this.open=false;},querySelector(){return this.boton||(this.boton=elemento('button'));}};}
const cuenta=id=>({id_emprendedora:id,id_emprendimiento:id,id_suscripcion:id,nombre:'Estudio '+id,comuna:'Santiago',descripcion:'Descripción de muestra',responsable_nombre:'Cuenta '+id,responsable_apellido:'Fixture',responsable_correo:'cuenta'+id+'@example.test',estado_cuenta:'activa',estado_suscripcion:'activa',periodo:'activa',monto_mensual:'9990.00',renovacion_automatica:true,fecha_inicio:'2026-11-01',fecha_proximo_cobro:'2026-12-01',acceso_hasta:'2026-12-01'});
async function montar(config={}){
 const nodos=new Map(),solicitudes=[],redir=[],eventos={};const $=k=>{if(k==='#loginAdmin')return null;if(!nodos.has(k))nodos.set(k,elemento());return nodos.get(k);};
 const paneles=['resumen','emprendedoras','emprendimientos','suscripciones'].map(n=>Object.assign(elemento(),{dataset:{panel:n}}));const links=paneles.map(p=>Object.assign(elemento('a'),{dataset:{vista:p.dataset.panel}}));
 const respuesta=(datos,status=200)=>({status,ok:status>=200&&status<300,json:async()=>datos});
 const indicadores=['emprendedoras','emprendimientos','activas','gratuitas','canceladas','problemas_pago','pagos_aprobados'].map(indicador=>Object.assign(elemento('strong'),{dataset:{indicador}}));
 const ctx=vm.createContext({document:{querySelector:$,querySelectorAll:s=>s==='[data-indicador]'?indicadores:s==='[data-panel]'?paneles:links,createElement:elemento},location:{hash:config.hash||'',assign:u=>redir.push(u),replace(u){this.hash=u;}},FormData:class{*[Symbol.iterator](){yield ['q',$('#buscar').value];}},URLSearchParams,Intl,Date,crypto:require('node:crypto'),addEventListener:(n,fn)=>eventos[n]=fn,fetch:async(url,o)=>{
  solicitudes.push({url,...o});let d;
  if(url.endsWith('/auth/yo'))d={correo:'admin@example.test',csrf:'a'.repeat(64)};
  else if(url.includes('/emprendedoras?')){if(config.lista)return config.lista(url,o,respuesta);d={emprendedoras:[cuenta(1),cuenta(2)],total:2};}
  else if(/\/emprendedoras\/\d+/.test(url)){const id=Number(/emprendedoras\/(\d+)/.exec(url)[1]);if(config.detalle)return config.detalle(id,respuesta);d={emprendimiento:cuenta(id),cobros:[],total_cobros:0};}
  else if(url.includes('/emprendimientos?')){if(config.emprendimientos)return config.emprendimientos(url,o,respuesta);d={emprendimientos:[cuenta(1),cuenta(2)],total:2};}
  else if(url.includes('/resumen?'))d={mensual_registrado:url.endsWith('2026-11')?'0':'9990',total_registrado:'19980',criterio:'Integration',aprobados_sin_fecha:0,duplicados_excluidos:0};
  else if(url.endsWith('/indicadores'))d={emprendedoras:2,activas:2,gratuitas:0,canceladas:0,problemas_pago:0,pagos_aprobados:0};
  else if(url.endsWith('/cancelar'))return config.cancelar(o,respuesta);
  else if(url.endsWith('/auth/logout'))d={};
  else throw Error('Solicitud inesperada '+url);
  return respuesta(d);
 }});
 vm.runInContext(codigo,ctx);await pausa();return {$,solicitudes,redir,ctx,paneles,links,eventos,indicadores,seleccionar:i=>$('#negocios').children[i].children[4].children[0].onclick()};
}
test('Panel carga cuentas reales simuladas, navegación y resumen sin datos financieros externos',async()=>{const p=await montar();assert.equal(p.$('#negocios').children.length,2);assert.equal(p.indicadores.length,7);assert.equal(p.indicadores.find(i=>i.dataset.indicador==='gratuitas').textContent,'0');assert(p.solicitudes.every(r=>!r.url.includes('/resumen?')));assert.equal(p.$('#identidadAdmin').textContent,'admin@example.test');vm.runInContext("location.hash='#emprendedoras'",p.ctx);p.eventos.hashchange();assert.equal(p.paneles.find(x=>x.dataset.panel==='emprendedoras').hidden,false);assert(p.solicitudes.every(r=>r.url.startsWith('/api/admin/')));});
test('Cambio rápido A a B descarta el detalle antiguo y su 401 sin cerrar sesión',async()=>{const a=diferida(),b=diferida();const p=await montar({detalle:(id,res)=>id===1?a.promise:b.promise});p.seleccionar(0);p.seleccionar(1);b.resolve({ok:true,status:200,json:async()=>({emprendimiento:cuenta(2),cobros:[],total_cobros:0})});await pausa();a.resolve({ok:false,status:401,json:async()=>({mensaje:'Sesión antigua'})});await pausa();assert.equal(p.$('#tituloDetalle').textContent,'Estudio 2');assert.equal(p.redir.length,0);});
test('Error de lista retira datos antiguos y no los presenta como cero',async()=>{let fallar=false;const p=await montar({lista:(url,o,res)=>{if(fallar)throw Error('Red no disponible');return res({emprendedoras:[cuenta(1)],total:1});}});fallar=true;p.$('#buscar').onsubmit({preventDefault(){}});await pausa();assert.equal(p.$('#negocios').children.length,0);assert.equal(p.$('#cantidad').textContent,'No disponible');});
test('Sesión vencida vigente elimina datos privados y vuelve al login',async()=>{let expirada=false;const p=await montar({lista:(url,o,res)=>expirada?res({mensaje:'Sesión vencida'},401):res({emprendedoras:[cuenta(1)],total:1})});expirada=true;p.$('#buscar').onsubmit({preventDefault(){}});await pausa();assert.deepEqual(p.redir,['/admin/login']);assert.equal(p.$('#negocios').children.length,0);assert.equal(p.$('#indicadores').children.length,0);});
test('Resultado incierto conserva clave y motivo; doble clic no duplica y recuperación reutiliza cuerpo',async()=>{const perdida=diferida();let llamadas=0;const p=await montar({cancelar:(o,res)=>{llamadas++;return llamadas===1?perdida.promise:res({cancelada:true,recuperada:true,mensaje:'Cancelación recuperada'});}});p.seleccionar(0);await pausa();p.$('#abrirCancelacion').onclick();p.$('#motivoCancelacion').value='Se solicita cancelar renovaciones';const evento={preventDefault(){}};const primera=p.$('#cancelarSuscripcion').onsubmit(evento);await p.$('#cancelarSuscripcion').onsubmit(evento);assert.equal(llamadas,1);perdida.reject(Error('Respuesta perdida'));await primera;assert.equal(p.$('#motivoCancelacion').readOnly,true);assert.equal(p.$('#confirmarCancelacion').textContent,'Verificar cancelación');p.$('#motivoCancelacion').value='Edición externa no debe reemplazar el cuerpo';await p.$('#cancelarSuscripcion').onsubmit(evento);const requests=p.solicitudes.filter(r=>r.url.endsWith('/cancelar'));assert.equal(requests.length,2);assert.equal(requests[0].body,requests[1].body);assert.equal(requests[0].headers['X-Meraki-CSRF'],'a'.repeat(64));assert.equal(p.$('#confirmacionCancelacion').open,false);assert.match(p.$('#estado').textContent,/recuperada/);assert(p.solicitudes.every(r=>!r.url.includes('/api/abonos')&&!r.url.includes('/api/suscripcion/')));});

function texto(e){return [e.textContent,...e.children.map(texto)].join(' ');}
test('Emprendimientos recuperados: ficha operativa y enlace al módulo comercial',async()=>{
 const p=await montar();vm.runInContext("location.hash='#emprendimientos'",p.ctx);p.eventos.hashchange();await pausa();
 assert.equal(p.paneles.find(x=>x.dataset.panel==='emprendimientos').hidden,false);
 assert.equal(p.$('#emprendimientos').children.length,2);assert.match(texto(p.$('#emprendimientos')),/Comuna Santiago/);assert.match(texto(p.$('#emprendimientos')),/Ver detalle\s+Descripción Descripción de muestra/);assert.doesNotMatch(texto(p.$('#emprendimientos')),/Acceso vigente|Período|Próximo cobro/);
 p.$('#buscarEmprendimientos').onsubmit({preventDefault(){}});await pausa();
 p.$('#emprendimientos').children[0].children[3].onclick();await pausa();
 assert.equal(p.$('#tituloDetalle').textContent,'Estudio 1');assert.doesNotMatch(texto(p.$('#datosDetalle')),/Identificadores|ID del emprendimiento|ID de la suscripción/);assert.doesNotMatch(texto(p.$('#datosDetalle')),/Publicación|Comuna|Correo/);assert.match(texto(p.$('#datosDetalle')),/Meraki mensual/);
 assert(p.solicitudes.every(x=>x.method==='GET'));assert(p.solicitudes.every(x=>x.url.startsWith('/api/admin/')));
});
test('Error de emprendimientos no se presenta como lista vacía y limpia registros al vencer sesión',async()=>{
 let expirada=false;const p=await montar({emprendimientos:(url,o,res)=>expirada?res({mensaje:'Sesión vencida'},401):res({emprendimientos:[cuenta(1)],total:1})});
 p.$('#buscarEmprendimientos').onsubmit({preventDefault(){}});await pausa();assert.equal(p.$('#emprendimientos').children.length,1);
 expirada=true;p.$('#buscarEmprendimientos').onsubmit({preventDefault(){}});await pausa();assert.equal(p.$('#emprendimientos').children.length,0);assert.deepEqual(p.redir,['/admin/login']);
});
test('Detalle conserva creación y fechas de cobros sin identificadores visibles',async()=>{
 const p=await montar({detalle:(id,res)=>res({emprendimiento:cuenta(id),cobros:[{id_pago_suscripcion:27,monto:'9990',estado:'aprobado',proceso:'finalizado',fecha_creacion:'2026-11-01 12:00:00',fecha_pago:'2026-11-01 12:01:00'},{id_pago_suscripcion:28,monto:'9990',estado:'rechazado',proceso:'finalizado'}],total_cobros:2})});
 p.seleccionar(0);await pausa();const t=texto(p.$('#cobros'));assert.doesNotMatch(t,/ID del cobro/);assert.match(t,/Creación \(Santiago\) 01-11-2026 12:00:00/);assert.match(t,/9.990/);assert.match(t,/El cobro fue rechazado/);assert.match(t,/Aprobación registrada en integración/);
});

test('El enlace antiguo al historial vuelve a Resumen general sin solicitar auditoría',async()=>{
 const p=await montar({hash:'#historial'});
 assert.equal(vm.runInContext('location.hash',p.ctx),'#resumen');
 assert.equal(p.$('#tituloVistaAdmin').textContent,'Resumen general');
 assert.equal(p.paneles.find(x=>x.dataset.panel==='resumen').hidden,false);
 assert.equal(p.links.find(x=>x.dataset.vista==='resumen').attributes['aria-current'],'page');
 vm.runInContext("location.hash='#historial'",p.ctx);
 p.eventos.hashchange();
 assert.equal(vm.runInContext('location.hash',p.ctx),'#resumen');
 assert(p.solicitudes.every(r=>!r.url.includes('/historial')));
});

test('La consulta mensual se carga desde Suscripciones y conserva el total acumulado',async()=>{
 const p=await montar({hash:'#suscripciones'});
 assert.match(texto(p.$('#indicadores')),/9\.990/);
 assert.match(texto(p.$('#indicadores')),/19\.980/);
 p.$('#mes').value='2026-11';
 p.$('#filtroMes').onsubmit({preventDefault(){}});
 await pausa();
 assert(p.solicitudes.some(r=>r.url.endsWith('/resumen?mes=2026-11')));
 const importes=texto(p.$('#indicadores'));
 assert.match(importes,/Suscripciones cobradas este mes 11-2026 \$0/);
 assert.match(importes,/Total histórico de suscripciones cobradas Todos los períodos \$19\.980/);
});

test('Fechas de cobro distinguen la vigencia, las fechas históricas y la renovación automática',()=>{
 const {presentarFechaCobro}=require('../../frontend/admin/admin');
 const ahora=new Date('2026-12-15T01:30:00Z'); // En Santiago todavía es 14 de diciembre.
 const suscripcion={estado_suscripcion:'prueba',renovacion_automatica:true,fecha_fin_prueba:'2027-01-10',acceso_hasta:'2027-01-10'};
 const ver=(fecha,cambios={})=>presentarFechaCobro({...suscripcion,fecha_proximo_cobro:fecha,...cambios},ahora);
 assert.equal(ver(null,{renovacion_automatica:false}).valor,'Sin renovación programada');
 assert.equal(ver('2027-01-10').etiqueta,'Próxima renovación prevista');
 assert.equal(ver('2026-12-06').valor,'06-12-2026');
 assert.equal(ver('2026-12-06').etiqueta,'Renovación originalmente prevista');
 assert.doesNotMatch(ver('2026-12-06').nota,/extendido|extensión/);
 assert.match(ver('2026-12-06').nota,/anterior al fin/);
 assert.match(ver('2026-12-13',{fecha_fin_prueba:'2026-12-13',acceso_hasta:'2026-12-13',estado_suscripcion:'vencida'}).nota,/ya pasó/);
 assert.match(ver('2026-12-14',{fecha_fin_prueba:null,acceso_hasta:null}).nota,/es hoy/);
 assert.equal(ver('2026-12-15',{fecha_fin_prueba:null,acceso_hasta:null}).etiqueta,'Próxima renovación prevista');
 assert.match(ver('2027-01-10',{renovacion_automatica:false}).nota,/desactivada/);
 assert.match(ver('2027-01-10',{estado_suscripcion:'cancelada'}).nota,/desactivada/);
 assert.match(ver('2027-01-10',{pago_pendiente:true}).nota,/pendiente de resolución/);
 assert.equal(ver('2027-02-10',{estado_suscripcion:'activa',acceso_hasta:'2027-02-10'}).valor,'10-02-2027');
});

test('Último día de acceso respeta el límite exclusivo y distingue prueba de acceso pagado',()=>{
 const {presentarUltimoAcceso}=require('../../frontend/admin/admin');
 assert.deepEqual(presentarUltimoAcceso({fecha_inicio:'2026-11-06',acceso_hasta:'2027-01-10',fecha_fin_prueba:'2027-01-10'}),['Último día de acceso gratuito','09-01-2027']);
 assert.deepEqual(presentarUltimoAcceso({fecha_inicio:'2026-11-06',acceso_hasta:'2026-12-06',fecha_fin_prueba:'2026-12-06'}),['Último día de acceso gratuito','05-12-2026']);
 assert.deepEqual(presentarUltimoAcceso({acceso_hasta:'2027-01-01',fecha_fin_prueba:'2026-12-06',estado_suscripcion:'activa'}),['Último día de acceso','31-12-2026']);
 assert.deepEqual(presentarUltimoAcceso({acceso_hasta:'2028-03-01',fecha_fin_prueba:'2028-03-01'}),['Último día de acceso gratuito','29-02-2028']);
 assert.deepEqual(presentarUltimoAcceso({acceso_hasta:'2026-09-07',estado_suscripcion:'cancelada'}),['Último día de acceso','06-09-2026']);
 assert.deepEqual(presentarUltimoAcceso({fecha_inicio:'2026-11-06',acceso_hasta:'2026-11-06'}),['Último día de acceso','Sin registro']);
 assert.deepEqual(presentarUltimoAcceso({}),['Último día de acceso','Sin registro']);
});
