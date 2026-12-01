/* El servidor de la empresa (servidor/servidor.js) y la sincronización (assets/js/sincro.js), con el servidor real y
   dos dispositivos: una «Mac» (escritorio, la dueña) y un «celular» (Luis), cada uno con su almacenamiento y su cuenta.
   - El servidor sirve el sitio con la marca <meta name="onebook-servidor"> y guarda los datos en archivos; no sirve
     las pruebas, el servidor ni la documentación; sin sesión no salen los datos; rechaza peticiones de otros sitios.
   - Lo que hace la Mac llega al servidor (sin lo que es de cada dispositivo: quién eres y los ajustes).
   - El celular inicia sesión y recibe todo lo que Luis puede ver (empresa, perfil y páginas).
   - Bases en vivo: una fila nueva en la Mac aparece en el celular.
   - Una página que edita la Mac se abre para leer en el celular («está editando esta página»); «Editar aquí» la pasa
     y la Mac queda para leer. «Trabajando ahora» muestra al otro dispositivo.
   - Sin conexión: el celular sigue trabajando y su cambio se sube al volver.
   - «Tus datos» dice con qué cuenta entraste; «Borrar este dispositivo» no toca el servidor.
   - Al reiniciar el servidor los datos y las sesiones siguen; gana el cambio más reciente.
   - Con el servidor detenido, --propietario restablece la cuenta del propietario con una contraseña temporal.
   - Demasiados intentos de entrar con una contraseña equivocada esperan.
   - Contraste y desbordes del estado y de «Tus datos». */
'use strict';
const {prueba,pagina,cerrar,listo,revisar,subido,cuenta,iniciarSesion,reiniciar,api}=require('./lib');
const path=require('path'),fs=require('fs'),{execFileSync}=require('child_process');

const PF={perfil:'negocio',modulos:['negocio'],nombre:'Ana López',negocio:{nombre:'Taquería La Oficina',giro:'comida',telefono:''},creado:'2026-01-01'};
async function esperar(p,fn,arg,ms){return p.waitForFunction(fn,arg,{timeout:ms||12000,polling:200})}
function alDia(p){return esperar(p,function(){return AT.sincro&&AT.sincro.pendientes()===0&&/Al día/.test((document.querySelector('.sx-ind')||{}).textContent||'Al día')})}
/* Directo al servidor, sin navegador */
function directo(s,ruta,op){return fetch('http://127.0.0.1:'+s.puerto+'/'+ruta,op||{})}
async function registros(s,a){return (await api(s,'GET','cambios?desde=0&limite=5000',null,s.dueno)).json.cambios.filter(function(x){return x.a===a&&x.d!=null})}

prueba('Servidor de la empresa y sincronización',async function({browser,base,r}){
  /* ---------- La Mac: la dueña ---------- */
  const a=await pagina(browser,{ancho:1280,alto:900,reducir:true,perfil:PF});
  const S=a.servidorPrueba;

  /* ---------- El servidor ---------- */
  const est=await (await directo(S,'api/estado')).json();
  r.cumple(est.servidor&&est.nombre==='Prueba'&&est.empresa&&!est.sesion,'el servidor dice quién es, que ya tiene empresa y que esta petición no tiene sesión',est);
  r.cumple(/<meta name="onebook-servidor"/.test(await (await directo(S,'inicio.html')).text()),'las páginas llevan la marca del servidor');
  const bloqueados=await Promise.all(['servidor/servidor.js','pruebas/lib.js','AGENTS.md','docs/ESTADO.md','servidor/datos/cuentas.json'].map(function(f){return directo(S,f).then(function(x){return x.status})}));
  r.cumple(bloqueados.every(function(s){return s===404}),'no sirve el servidor, las pruebas, la documentación ni los datos',bloqueados);
  r.igual((await directo(S,'api/cambios?desde=0')).status,401,'sin sesión, los datos no salen');
  r.igual((await directo(S,'',{redirect:'manual'})).headers.get('location'),'inicio.html','«/» lleva al Inicio');
  const ajena=await directo(S,'api/sesion',{method:'POST',headers:{'Content-Type':'application/json',Origin:'http://otro-sitio.example'},body:JSON.stringify({usuario:'dueno',contrasena:'x'})});
  r.igual(ajena.status,403,'rechaza peticiones que vienen de otro sitio');

  /* La dueña agrega a Luis (administrador) con su cuenta y crea una página de clientes */
  await a.goto(base+'inicio.html');await listo(a,500);
  const luis=await a.evaluate(function(){return AT.empresa.agregarPersona({nombre:'Luis Pérez',rol:'admin'}).id});
  await subido(a);
  const ctaLuis=await cuenta(a,luis);
  await Promise.all([a.waitForURL(/documento\.html/),a.evaluate(function(){AT.crear.nuevo('clientes');return 1}).catch(function(){return 1})]);await listo(a,800);
  await a.waitForSelector('.bd [data-bd-nombre]');
  const docClientes=await a.evaluate(function(){return AT.docActual.id});
  await alDia(a);
  const docs=await registros(S,'documentos'),ls=await registros(S,'ls');
  r.cumple(docs.some(function(x){return x.id===docClientes})&&ls.some(function(x){return x.id==='empresa'&&/Luis Pérez/.test(x.d)})&&ls.some(function(x){return x.id==='perfil'}),
    'lo que hace la Mac (la empresa con Luis y la página) llega al servidor',{docs:docs.length,ls:ls.map(function(x){return x.id})});
  r.cumple(!ls.some(function(x){return x.id==='yo'||x.id==='ajustes'||x.id==='sesion'||x.id==='servidor'}),'quién eres, tu sesión y los ajustes no se comparten');
  r.cumple(/Al día/.test(await a.textContent('.sx-ind')),'la barra superior dice «Al día»');

  /* ---------- El celular: Luis inicia sesión ---------- */
  const c=await pagina(browser,{ancho:390,alto:844,reducir:true,perfil:false,servidor:a});
  await iniciarSesion(c,base,ctaLuis.usuario,ctaLuis.contrasena);
  const recibido=await c.evaluate(function(){return AT.datos.documentos.todos().then(function(l){return {docs:l.map(function(d){return d.id}),empresa:AT.empresa.leer().nombre,perfil:AT.perfil.actual().negocio.nombre,yo:AT.empresa.activa().nombre}})});
  r.cumple(recibido.docs.indexOf(docClientes)>=0&&recibido.empresa==='Taquería La Oficina'&&recibido.perfil==='Taquería La Oficina'&&recibido.yo==='Luis Pérez',
    'el celular de Luis recibe la empresa, el perfil y las páginas',recibido);
  await revisar(c,r,'Inicio del celular con sesión');

  /* ---------- Una página editada en otro dispositivo ---------- */
  await c.goto(base+'documento.html?id='+docClientes);await listo(c,800);
  await esperar(c,function(){return /Ana López.*está editando esta página/.test((document.querySelector('.doc-bloqueo')||{}).textContent||'')},null,15000);
  r.cumple(!(await c.evaluate(function(){return !!AT.docCambio})),'en el celular la página se abre para leer: «Ana López está editando esta página»');
  await revisar(c,r,'página que edita otra persona (celular)');
  /* Bases en vivo: la Mac agrega una fila y aparece en el celular */
  await a.evaluate(function(){var b=document.querySelector('.bd').getAttribute('data-bd'),B=AT.bases,col=B.base(b).columnas[0].id,v={};v[col]='Abarrotes Doña Mary';return B.guardarFila(B.nuevaFila(b,v))});
  await esperar(c,function(){return /Abarrotes Doña Mary/.test(document.querySelector('.bd')?document.querySelector('.bd').textContent:'')},null,15000);
  r.cumple(true,'una fila nueva en la Mac aparece sola en el celular');
  /* «Editar aquí» en el celular: la Mac queda para leer */
  await c.reload();await listo(c,800);
  await esperar(c,function(){return !!document.getElementById('docEditarAqui')},null,15000);
  await Promise.all([c.waitForNavigation(),c.click('#docEditarAqui')]);await listo(c,800);
  await esperar(c,function(){return !!AT.docCambio&&!document.querySelector('.doc-bloqueo:not(.doc-permiso)')},null,10000);
  await esperar(a,function(){return /Luis Pérez.*está editando esta página/.test((document.querySelector('.doc-bloqueo')||{}).textContent||'')},null,15000);
  r.cumple(!(await a.evaluate(function(){return !!AT.docCambio})),'«Editar aquí» en el celular la toma: la Mac queda para leer');
  const pres=await a.evaluate(function(id){return AT.datos.presencia.de(id).filter(function(p){return p.otroDispositivo}).map(function(p){return p.quien.nombre+':'+p.modo})},docClientes);
  r.cumple(pres.indexOf('Luis Pérez:editar')>=0,'«Trabajando ahora» incluye a Luis editando en otro dispositivo',pres);

  /* ---------- Sin conexión ---------- */
  await c.context().setOffline(true);
  await esperar(c,function(){return AT.sincro.estado().enLinea===false},null,15000);
  await c.evaluate(function(){var b=document.querySelector('.bd').getAttribute('data-bd'),B=AT.bases,col=B.base(b).columnas[0].id,v={};v[col]='Cremería La Vaquita';return B.guardarFila(B.nuevaFila(b,v))});
  await esperar(c,function(){return AT.sincro.pendientes()>0});
  r.cumple(/Sin conexión · \d/.test(await c.textContent('.sx-ind'))||/esperan|espera/.test(await c.getAttribute('.sx-ind','aria-label')),'sin conexión, el celular sigue trabajando y dice cuántos cambios esperan',await c.getAttribute('.sx-ind','aria-label'));
  await revisar(c,r,'sin conexión (celular)');
  await c.context().setOffline(false);
  await c.evaluate(function(){window.dispatchEvent(new Event('online'))});
  await esperar(c,function(){return AT.sincro.pendientes()===0},null,20000);
  await esperar(a,function(){return /Cremería La Vaquita/.test(document.querySelector('.bd')?document.querySelector('.bd').textContent:'')},null,20000);
  r.cumple(true,'al volver la conexión, el cambio se sube y llega a la Mac');

  /* ---------- Tus datos ---------- */
  await c.goto(base+'inicio.html');await listo(c,600);
  await c.evaluate(function(){AT.tusDatos.abrir()});await c.waitForSelector('dialog.tus-datos[open] #tdSx:not([hidden])');
  const td=await c.textContent('#tdSx');
  r.cumple(/Luis Pérez \(u\./.test(td)&&/Sincronizar ahora/.test(td)&&/Tu cuenta/.test(td),'«Tus datos» dice con qué cuenta entraste y cómo va la sincronización',td.slice(0,160));
  await revisar(c,r,'Tus datos con el servidor (celular)');
  /* Borrar este dispositivo: el servidor no cambia */
  const antes=(await registros(S,'documentos')).length;
  await c.click('[data-td="borrar"]');
  await Promise.all([c.waitForURL(/entrar\.html/,{timeout:10000}),c.click('[data-td="borrarSi"]')]);await listo(c,500);
  r.igual((await registros(S,'documentos')).length,antes,'«Borrar este dispositivo» en el celular no toca el servidor');
  r.cumple(await c.isVisible('#enLogin'),'y el celular queda sin sesión');
  r.cumple(a.errores.length===0,'la Mac sin errores',a.errores.slice(0,3));
  r.cumple(c.errores.filter(function(e){return !/ERR_INTERNET_DISCONNECTED|net::|eventos/.test(e)}).length===0,'el celular sin errores (fuera de los de estar sin conexión)',c.errores.slice(0,3));
  await cerrar(c);await cerrar(a);

  /* ---------- Reiniciar el servidor: los datos y las sesiones siguen ---------- */
  await reiniciar(S);
  const despues=await registros(S,'documentos');
  r.igual(despues.length,antes,'al reiniciar el servidor, los datos siguen ahí (y la sesión también)');
  r.cumple(['almacenes/documentos.json','estado.json','cuentas.json','sesiones.json'].every(function(f){return fs.existsSync(path.join(S.datos,f))}),'se guardan en archivos en la carpeta de datos');
  const cuentasTxt=fs.readFileSync(path.join(S.datos,'cuentas.json'),'utf8'),sesionesTxt=fs.readFileSync(path.join(S.datos,'sesiones.json'),'utf8');
  r.cumple(!/contrasena-de-prueba/.test(cuentasTxt)&&/"hash"/.test(cuentasTxt)&&sesionesTxt.indexOf(S.dueno)<0,'las contraseñas y las sesiones no se guardan a la vista (solo su huella)');
  /* Gana el cambio más reciente: uno más viejo se rechaza y vuelve lo que hay */
  const d0=despues.filter(function(x){return x.id===docClientes})[0],viejo=Object.assign({},d0.d,{titulo:'Versión vieja'});
  const rv=(await api(S,'POST','cambios',{dispositivo:'x',cambios:[{a:'documentos',id:d0.id,d:viejo,t:'2020-01-01T00:00:00.000Z'}]},S.dueno)).json;
  r.cumple(rv.aceptados===0&&rv.rechazados.length===1&&rv.rechazados[0].d.titulo===d0.d.titulo,'un cambio más viejo que el del servidor se rechaza y vuelve lo que hay',rv);

  /* ---------- La cuenta del propietario desde la consola ---------- */
  let salida='';
  await reiniciar(S,function(s){
    salida=execFileSync(process.execPath,[path.join(__dirname,'..','servidor','servidor.js'),'--propietario','--datos',s.datos],{encoding:'utf8'});
  });
  const temporal=(/Contraseña temporal: (\S+)/.exec(salida)||[])[1];
  r.cumple(/Usuario: dueno/.test(salida)&&/^[a-z0-9]{4}-[a-z0-9]{4}-[a-z0-9]{4}$/.test(temporal||''),'«--propietario» da el usuario del propietario y una contraseña temporal',salida);
  r.igual((await api(S,'POST','sesion',{usuario:'dueno',contrasena:temporal})).status,200,'con ella entra el propietario');
  r.igual((await api(S,'GET','cambios?desde=0',null,S.dueno)).status,401,'y sus sesiones de antes se cerraron');

  /* ---------- Demasiados intentos ---------- */
  const intentos=[];
  for(let i=0;i<6;i++)intentos.push((await api(S,'POST','sesion',{usuario:ctaLuis.usuario,contrasena:'no-es-esta-'+i})).status);
  const espera=await api(S,'POST','sesion',{usuario:ctaLuis.usuario,contrasena:ctaLuis.contrasena});
  r.cumple(intentos.slice(0,5).every(function(x){return x===401})&&intentos[5]===429&&espera.status===429&&/Espera/.test(espera.json.error),
    'después de 5 intentos equivocados, hay que esperar (aunque la contraseña ya sea la buena)',{intentos:intentos,espera:espera.json});
});
