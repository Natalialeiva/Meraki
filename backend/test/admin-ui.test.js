const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const codigo=fs.readFileSync(path.join(__dirname,'../../frontend/admin/admin.js'),'utf8');
const pausa=()=>new Promise(setImmediate),diferida=()=>{let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b;});return{promise,resolve,reject};};
function elemento(tag='div'){return{tag,children:[],attributes:{},dataset:{},hidden:false,value:'',textContent:'',disabled:false,append(...h){this.children.push(...h);},replaceChildren(...h){this.children=h;this.textContent='';},setAttribute(k,v){this.attributes[k]=v;},removeAttribute(k){delete this.attributes[k];},focus(){this.enfocado=true;},scrollIntoView(){},addEventListener(){},showModal(){this.open=true;},close(){this.open=false;},querySelector(){return this.boton||(this.boton=elemento('button'));}};}
const cuenta=id=>({id_emprendedora:id,id_emprendimiento:id,id_suscripcion:id,nombre:'Estudio '+id,responsable_nombre:'Cuenta '+id,responsable_apellido:'Fixture',responsable_correo:'cuenta'+id+'@example.test',estado_cuenta:'activa',estado_suscripcion:'activa',periodo:'activa',monto_mensual:'9990.00',renovacion_automatica:true,fecha_inicio:'2026-11-01',fecha_proximo_cobro:'2026-12-01',acceso_hasta:'2026-12-01'});
async function montar(config={}){
 const nodos=new Map(),solicitudes=[],redir=[],eventos={};const $=k=>{if(k==='#loginAdmin')return null;if(!nodos.has(k))nodos.set(k,elemento());return nodos.get(k);};
 const paneles=['resumen','emprendedoras','emprendimientos','suscripciones','historial'].map(n=>Object.assign(elemento(),{dataset:{panel:n}}));const links=paneles.map(p=>Object.assign(elemento('a'),{dataset:{vista:p.dataset.panel}}));
 const respuesta=(datos,status=200)=>({status,ok:status>=200&&status<300,json:async()=>datos});
 const ctx=vm.createContext({document:{querySelector:$,querySelectorAll:s=>s==='[data-panel]'?paneles:links,createElement:elemento},location:{hash:'',assign:u=>redir.push(u)},FormData:class{*[Symbol.iterator](){yield ['q',$('#buscar').value];}},URLSearchParams,Intl,Date,crypto:require('node:crypto'),addEventListener:(n,fn)=>eventos[n]=fn,fetch:async(url,o)=>{
  solicitudes.push({url,...o});let d;
  if(url.endsWith('/auth/yo'))d={correo:'admin@example.test',csrf:'a'.repeat(64)};
  else if(url.includes('/emprendedoras?')){if(config.lista)return config.lista(url,o,respuesta);d={emprendedoras:[cuenta(1),cuenta(2)],total:2};}
  else if(/\/emprendedoras\/\d+/.test(url)){const id=Number(/emprendedoras\/(\d+)/.exec(url)[1]);if(config.detalle)return config.detalle(id,respuesta);d={emprendimiento:cuenta(id),cobros:[],total_cobros:0};}
  else if(url.includes('/emprendimientos?')){if(config.emprendimientos)return config.emprendimientos(url,o,respuesta);d={emprendimientos:[cuenta(1),cuenta(2)],total:2};}
  else if(url.includes('/resumen?'))d={mensual_registrado:'0',total_registrado:'0',criterio:'Integration',aprobados_sin_fecha:0,duplicados_excluidos:0};
  else if(url.endsWith('/indicadores'))d={emprendedoras:2,activas:2,gratuitas:0,canceladas:0,problemas_pago:0,pagos_aprobados:0};
  else if(url.includes('/historial?'))d={acciones:[],total:0};
  else if(url.endsWith('/cancelar'))return config.cancelar(o,respuesta);
  else if(url.endsWith('/auth/logout'))d={};
  else throw Error('Solicitud inesperada '+url);
  return respuesta(d);
 }});
 vm.runInContext(codigo,ctx);await pausa();return {$,solicitudes,redir,ctx,paneles,links,eventos,seleccionar:i=>$('#negocios').children[i].children[5].children[0].onclick()};
}
test('Panel carga cuentas reales simuladas, navegación y resumen sin datos financieros externos',async()=>{const p=await montar();assert.equal(p.$('#negocios').children.length,2);assert.equal(p.$('#indicadoresGenerales').children.length,9);assert.equal(p.$('#identidadAdmin').textContent,'admin@example.test');vm.runInContext("location.hash='#emprendedoras'",p.ctx);p.eventos.hashchange();assert.equal(p.paneles.find(x=>x.dataset.panel==='emprendedoras').hidden,false);assert(p.solicitudes.every(r=>r.url.startsWith('/api/admin/')));});
test('Cambio rápido A a B descarta el detalle antiguo y su 401 sin cerrar sesión',async()=>{const a=diferida(),b=diferida();const p=await montar({detalle:(id,res)=>id===1?a.promise:b.promise});p.seleccionar(0);p.seleccionar(1);b.resolve({ok:true,status:200,json:async()=>({emprendimiento:cuenta(2),cobros:[],total_cobros:0})});await pausa();a.resolve({ok:false,status:401,json:async()=>({mensaje:'Sesión antigua'})});await pausa();assert.equal(p.$('#tituloDetalle').textContent,'Estudio 2');assert.equal(p.redir.length,0);});
test('Error de lista retira datos antiguos y no los presenta como cero',async()=>{let fallar=false;const p=await montar({lista:(url,o,res)=>{if(fallar)throw Error('Red no disponible');return res({emprendedoras:[cuenta(1)],total:1});}});fallar=true;p.$('#buscar').onsubmit({preventDefault(){}});await pausa();assert.equal(p.$('#negocios').children.length,0);assert.equal(p.$('#cantidad').textContent,'No disponible');});
test('Sesión vencida vigente elimina datos privados y vuelve al login',async()=>{let expirada=false;const p=await montar({lista:(url,o,res)=>expirada?res({mensaje:'Sesión vencida'},401):res({emprendedoras:[cuenta(1)],total:1})});expirada=true;p.$('#buscar').onsubmit({preventDefault(){}});await pausa();assert.deepEqual(p.redir,['/admin/login']);assert.equal(p.$('#negocios').children.length,0);assert.equal(p.$('#indicadores').children.length,0);});
test('Resultado incierto conserva clave y motivo; doble clic no duplica y recuperación reutiliza cuerpo',async()=>{const perdida=diferida();let llamadas=0;const p=await montar({cancelar:(o,res)=>{llamadas++;return llamadas===1?perdida.promise:res({cancelada:true,recuperada:true,mensaje:'Cancelación recuperada'});}});p.seleccionar(0);await pausa();p.$('#abrirCancelacion').onclick();p.$('#motivoCancelacion').value='Se solicita cancelar renovaciones';const evento={preventDefault(){}};const primera=p.$('#cancelarSuscripcion').onsubmit(evento);await p.$('#cancelarSuscripcion').onsubmit(evento);assert.equal(llamadas,1);perdida.reject(Error('Respuesta perdida'));await primera;assert.equal(p.$('#motivoCancelacion').readOnly,true);assert.equal(p.$('#confirmarCancelacion').textContent,'Verificar cancelación');p.$('#motivoCancelacion').value='Edición externa no debe reemplazar el cuerpo';await p.$('#cancelarSuscripcion').onsubmit(evento);const requests=p.solicitudes.filter(r=>r.url.endsWith('/cancelar'));assert.equal(requests.length,2);assert.equal(requests[0].body,requests[1].body);assert.equal(requests[0].headers['X-Meraki-CSRF'],'a'.repeat(64));assert.equal(p.$('#confirmacionCancelacion').open,false);assert.match(p.$('#estado').textContent,/recuperada/);assert(p.solicitudes.every(r=>!r.url.includes('/api/abonos')&&!r.url.includes('/api/suscripcion/')));});

function texto(e){return [e.textContent,...e.children.map(texto)].join(' ');}
test('Emprendimientos recuperados: menú, filtros, acceso y detalle común sin nueva lógica financiera',async()=>{
 const p=await montar();vm.runInContext("location.hash='#emprendimientos'",p.ctx);p.eventos.hashchange();await pausa();
 assert.equal(p.paneles.find(x=>x.dataset.panel==='emprendimientos').hidden,false);
 assert.equal(p.$('#emprendimientos').children.length,2);assert.match(texto(p.$('#emprendimientos')),/Acceso vigente/);
 p.$('#buscarEmprendimientos').onsubmit({preventDefault(){}});await pausa();
 p.$('#emprendimientos').children[0].children[2].onclick();await pausa();
 assert.equal(p.$('#tituloDetalle').textContent,'Estudio 1');assert.match(texto(p.$('#datosDetalle')),/ID del emprendimiento/);assert.match(texto(p.$('#datosDetalle')),/Publicación del emprendimiento/);
 assert(p.solicitudes.every(x=>x.method==='GET'));assert(p.solicitudes.every(x=>x.url.startsWith('/api/admin/')));
});
test('Error de emprendimientos no se presenta como lista vacía y limpia registros al vencer sesión',async()=>{
 let expirada=false;const p=await montar({emprendimientos:(url,o,res)=>expirada?res({mensaje:'Sesión vencida'},401):res({emprendimientos:[cuenta(1)],total:1})});
 p.$('#buscarEmprendimientos').onsubmit({preventDefault(){}});await pausa();assert.equal(p.$('#emprendimientos').children.length,1);
 expirada=true;p.$('#buscarEmprendimientos').onsubmit({preventDefault(){}});await pausa();assert.equal(p.$('#emprendimientos').children.length,0);assert.deepEqual(p.redir,['/admin/login']);
});
test('Detalle conserva creación, identificadores de cobros y fechas existentes',async()=>{
 const p=await montar({detalle:(id,res)=>res({emprendimiento:cuenta(id),cobros:[{id_pago_suscripcion:27,monto:'9990',estado:'aprobado',proceso:'finalizado',fecha_creacion:'2026-11-01 12:00:00',fecha_pago:'2026-11-01 12:01:00'}],total_cobros:1})});
 p.seleccionar(0);await pausa();const t=texto(p.$('#cobros'));assert.match(t,/ID del cobro 27/);assert.match(t,/Creación \(Santiago\) 01-11-2026 12:00:00/);assert.match(t,/9.990/);
});
