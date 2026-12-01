/* Fase F2, etapa Empresas y cuentas · «Crea tu empresa» e «Iniciar sesión» (entrar.html, entrar.js, sesion.js).
   Un servidor sin empresa: Inicio manda a «Crea tu empresa»; el asistente (cuatro pasos: tu empresa, sus departamentos,
   con qué empiezas y tu cuenta) crea la empresa en el servidor (tú como propietario, con tu usuario y contraseña),
   guarda el perfil y crea las páginas sugeridas. Solo se ve el núcleo y los módulos de la empresa (barra, Inicio,
   Crear, «/» y búsqueda). Otro dispositivo entra con «Iniciar sesión» y recibe lo de la empresa. Sin servidor, se
   explica que hace falta. «Tu espacio» se cambia desde «Tus datos» (entrar.html?editar). Contraste y desbordes en
   celular, escritorio y variantes de lectura. */
'use strict';
const {prueba,pagina,cerrar,listo,revisar,api}=require('./lib');

function datosGuardados(p){
  return p.evaluate(function(){return Object.keys(localStorage).filter(function(k){return k.indexOf('aprende-tecnologia:')===0})});
}
function perfil(p){return p.evaluate(function(){return JSON.parse(localStorage.getItem('aprende-tecnologia:perfil')||'null')})}
function opcionesCrear(p){return p.$$eval('dialog.crear-dlg .crear-o b',function(e){return e.map(function(x){return x.textContent}).join(' | ')})}

prueba('Perfiles y «Crea tu empresa»',async function({browser,base,r}){
  /* ---------- Un negocio nuevo, en celular ---------- */
  const p=await pagina(browser,{ancho:390,alto:844,reducir:true,perfil:false});
  await p.goto(base+'inicio.html');await p.waitForURL(/entrar\.html$/);await listo(p);
  r.cumple(/entrar\.html$/.test(p.url())&&/Paso 1 de 4/.test(await p.textContent('#enPaso')),'sin empresa en el servidor, Inicio manda a «Crea tu empresa», paso 1 de 4');
  r.cumple(await p.isVisible('#enNegocio')&&await p.isVisible('#enNombre')&&await p.isHidden('#enAtras')&&!await p.isVisible('.en-pronto'),'empieza en «Tu empresa» (con tu nombre): ya no se elige entre negocio, finanzas o estudio');
  r.igual((await datosGuardados(p)).length,0,'abrir «Crea tu empresa» no guarda nada todavía');
  await p.click('#enSig');await p.waitForTimeout(100);
  r.cumple(/nombre de tu empresa/.test(await p.textContent('#enMsg'))&&await p.evaluate(function(){return document.activeElement.id==='enNegocio'}),'sin nombre de la empresa no avanza');
  await p.fill('#enNegocio','Abarrotes Lupita');await p.selectOption('#enGiro','tienda');await p.fill('#enTel','55 1234 5678');
  await p.click('#enSig');await p.waitForTimeout(100);
  r.cumple(/tu nombre/.test(await p.textContent('#enMsg'))&&await p.evaluate(function(){return document.activeElement.id==='enNombre'}),'ni sin tu nombre');
  await p.fill('#enNombre','Lupita Hernández');
  await revisar(p,r,'Crea tu empresa, tu empresa, en celular');
  await p.keyboard.press('Enter');await p.waitForTimeout(150);
  r.cumple(/Paso 2 de 4/.test(await p.textContent('#enPaso'))&&await p.evaluate(function(){return document.activeElement.id==='enT3'}),'paso 2: departamentos');
  r.igual(await p.$$eval('input[name="depto"]',function(e){return e.map(function(x){return x.value+(x.checked?'+':'-')}).join(' | ')}),'Ventas+ | Almacén+ | Compras+ | Administración+',
    'para una tienda sugiere Ventas, Almacén, Compras y Administración, ya marcados');
  await p.uncheck('input[name="depto"][value="Compras"]');
  await p.fill('#enDepNuevo','Reparto');await p.keyboard.press('Enter');await p.waitForTimeout(100);
  await p.fill('#enDepNuevo','ventas');await p.click('#enDepAgregar');await p.waitForTimeout(100);
  r.cumple(/ya está en la lista/.test(await p.textContent('#enMsg'))&&await p.$$eval('input[name="depto"]:checked',function(e){return e.map(function(x){return x.value}).join()})==='Ventas,Almacén,Administración,Reparto',
    'se agrega otro departamento con Enter, sin repetir uno que ya está');
  await revisar(p,r,'Crea tu empresa, departamentos, en celular');
  await p.click('#enSig');await p.waitForTimeout(150);
  r.cumple(/Paso 3 de 4/.test(await p.textContent('#enPaso'))&&await p.evaluate(function(){return document.activeElement.id==='enT4'}),'paso 3: con qué empiezas');
  const sug=await p.$$eval('input[name="plantilla"]',function(e){return e.map(function(x){return x.value+(x.checked?'+':'-')}).join(' ')});
  r.igual(sug,'corte+ fiado+ gastos+ surtir+ venta- pendientes- proveedores- precio- prestamo- notas-','para una tienda vienen marcados el corte de caja, el fiado, los gastos y la lista para surtir');
  await revisar(p,r,'Crea tu empresa, páginas, en celular');
  await p.click('#enAtras');await p.waitForTimeout(100);await p.click('#enAtras');await p.waitForTimeout(100);
  r.igual(await p.inputValue('#enNegocio'),'Abarrotes Lupita','«Atrás» conserva lo escrito');
  await p.click('#enSig');await p.waitForTimeout(100);
  r.igual(await p.$$eval('input[name="depto"]:checked',function(e){return e.map(function(x){return x.value}).join()}),'Ventas,Almacén,Administración,Reparto','y los departamentos elegidos');
  await p.click('#enSig');await p.waitForTimeout(100);
  await p.uncheck('input[name="plantilla"][value="fiado"]');await p.check('input[name="plantilla"][value="prestamo"]');
  await p.click('#enSig');await p.waitForTimeout(150);
  r.cumple(/Paso 4 de 4/.test(await p.textContent('#enPaso'))&&await p.evaluate(function(){return document.activeElement.id==='enT5'})&&await p.textContent('#enSig')==='Crear mi empresa','paso 4: tu cuenta');
  r.igual(await p.inputValue('#enNuevoUsuario'),'lupita.hernandez','sugiere el usuario a partir de tu nombre (sin acentos)');
  r.igual((await datosGuardados(p)).filter(function(k){return k!=='aprende-tecnologia:yo'}).length,0,'hasta aquí no se guarda nada');
  await p.fill('#enNuevoUsuario','Lupita Hdz');await p.click('#enSig');await p.waitForTimeout(100);
  r.cumple(/de 3 a 40 letras/.test(await p.textContent('#enMsg'))&&await p.evaluate(function(){return document.activeElement.id==='enNuevoUsuario'}),'un usuario con espacios no avanza');
  await p.fill('#enNuevoUsuario','Lupita');await p.fill('#enNuevaContrasena','corta');await p.click('#enSig');await p.waitForTimeout(100);
  r.cumple(/al menos 8/.test(await p.textContent('#enMsg'))&&await p.evaluate(function(){return document.activeElement.id==='enNuevaContrasena'}),'ni una contraseña de menos de 8 caracteres');
  await p.fill('#enNuevaContrasena','tienda-lupita-2026');await p.fill('#enNuevaContrasena2','tienda-lupita-2025');await p.click('#enSig');await p.waitForTimeout(100);
  r.cumple(/no son iguales/.test(await p.textContent('#enMsg'))&&await p.evaluate(function(){return document.activeElement.id==='enNuevaContrasena2'}),'ni dos contraseñas distintas');
  await revisar(p,r,'Crea tu empresa, tu cuenta, en celular');
  await p.fill('#enNuevaContrasena2','tienda-lupita-2026');
  await Promise.all([p.waitForURL(/inicio\.html$/),p.click('#enSig')]);await listo(p,500);
  const pf=await perfil(p);
  r.cumple(pf.perfil==='negocio'&&pf.modulos.join()==='negocio'&&pf.negocio.nombre==='Abarrotes Lupita'&&pf.negocio.giro==='tienda'&&pf.negocio.telefono==='55 1234 5678'&&!pf.migrado&&!pf.aviso,'«Crear mi empresa» guarda el perfil del negocio',pf);
  const emp=await p.evaluate(function(){var e=AT.empresa.leer(),yo=AT.empresa.activa();return {nombre:e.nombre,tel:e.telefono,deps:AT.empresa.departamentos().map(function(d){return d.nombre}).join(),
    personas:e.personas.length,yo:yo&&yo.nombre,rol:yo&&yo.rol,resp:yo&&Object.keys(yo.deptos).every(function(k){return yo.deptos[k]==='responsable'})&&Object.keys(yo.deptos).length,auto:!!e.auto,quien:AT.datos.yo().nombre}});
  r.cumple(emp.nombre==='Abarrotes Lupita'&&emp.tel==='55 1234 5678'&&emp.deps==='Administración,Almacén,Reparto,Ventas'&&emp.personas===1&&emp.yo==='Lupita Hernández'&&emp.rol==='propietario'&&emp.resp===4&&!emp.auto&&emp.quien==='Lupita Hernández',
    'y la empresa: sus departamentos y tú como propietario y responsable de cada uno',emp);
  const docs=await p.evaluate(function(){return AT.datos.documentos.todos().then(function(l){return l.filter(function(d){return d.id!=='d-minegocio'}).map(function(d){return d.tipo}).sort().join(',')})});
  r.igual(docs,'corte,gastos,prestamo,surtir','y crea las páginas marcadas');
  const ini=await p.evaluate(function(){
    function ve(s){var e=document.querySelector(s);return !!e&&!!e.getClientRects().length}
    return {h1:document.getElementById('saludo').textContent,sub:document.getElementById('iniSub').textContent,docs:document.getElementById('t-docs').textContent,
      aviso:ve('#iniAviso'),listas:document.querySelectorAll('#iniPlantillas .ini-pl').length,clases:document.documentElement.className};
  });
  r.cumple(ini.h1==='Abarrotes Lupita'&&/^Buen(os|as) [^,]+, Lupita · /.test(ini.sub)&&ini.docs==='Tus páginas','Inicio saluda con el nombre de la empresa, tu nombre y la fecha',ini);
  r.cumple(!ini.aviso&&/con-negocio/.test(ini.clases),'el Inicio es de negocio y no muestra avisos (es un espacio nuevo)',ini);
  r.cumple(ini.listas===9,'ofrece 9 páginas listas para usar',ini);
  const barra=await p.evaluate(function(){var s=document.getElementById('side');
    return {rutas:!!s.querySelector('#sideRutas'),tabs:!!s.querySelector('.tabs'),temas:!!s.querySelector('.grp-btn'),acerca:!!s.querySelector('a[href$="acerca.html"]'),
      docs:s.querySelectorAll('#arbol a.doc').length,etiqueta:s.getAttribute('aria-label'),menu:document.getElementById('menuBtn').getAttribute('aria-label'),
      empresa:(s.querySelector('#sideEmpresa')||{}).textContent,persona:(s.querySelector('#sidePersona')||{}).textContent}});
  r.cumple(!barra.rutas&&!barra.tabs&&!barra.temas&&!barra.acerca&&barra.docs===4&&barra.etiqueta==='Navegación'&&barra.menu==='Abrir menú'&&barra.empresa==='Tu empresa'&&
    barra.persona==='LHLupita HernándezTu cuenta','la barra lateral deja Inicio, Crear, Buscar, Tu empresa, tus páginas y tu cuenta',barra);
  /* En el servidor: la empresa, el perfil, la cuenta y las páginas */
  const ses=await p.evaluate(function(){return JSON.parse(localStorage.getItem('aprende-tecnologia:sesion'))});
  r.cumple(ses&&ses.usuario==='lupita'&&ses.persona.rol==='propietario'&&ses.persona.nombre==='Lupita Hernández','este dispositivo queda con tu sesión (usuario en minúsculas)',ses);
  await p.waitForFunction(function(){return AT.sincro.pendientes()===0},null,{timeout:10000});
  const srv=p.servidorPrueba,ent=await api(srv,'POST','sesion',{usuario:'lupita',contrasena:'tienda-lupita-2026'});
  const enSrv=(await api(srv,'GET','cambios?desde=0',null,ent.cookie)).json.cambios;
  const empSrv=JSON.parse(enSrv.filter(function(c){return c.a==='ls'&&c.id==='empresa'})[0].d);
  r.cumple(ent.status===200&&empSrv.nombre==='Abarrotes Lupita'&&empSrv.departamentos.length===4&&enSrv.filter(function(c){return c.a==='documentos'&&c.d}).length>=4,
    'el servidor tiene la empresa, tu cuenta y las páginas',{status:ent.status,nombre:empSrv.nombre,docs:enSrv.filter(function(c){return c.a==='documentos'}).length});
  r.igual((await api(srv,'POST','sesion',{usuario:'lupita',contrasena:'otra-cosa-123'})).status,401,'con otra contraseña, el servidor no deja entrar');
  await revisar(p,r,'Inicio de negocio en celular');
  /* Crear: solo lo de la empresa */
  await p.click('#celNuevo');await p.waitForTimeout(300);
  r.igual(await opcionesCrear(p),'Notas | Pendientes del día | Corte de caja | Fiado | Gastos del mes | Nota de venta | Precios de venta | Lista para surtir | Inventario | Reporte del mes | Presupuesto del mes | Proveedores | Caja chica | Clientes | Lista de precios | Plan de negocio | Préstamo o crédito | '+
    'Tienda o abarrotes Tu giro | Comida (cocina, cafetería, repostería) | Servicios (estética, taller, consultorio) | Ventas por catálogo o redes',
    '«Crear» ofrece notas, las plantillas del negocio y los paquetes por giro (el suyo marcado), sin estudio, finanzas personales ni freelance');
  const pronto=await p.textContent('dialog.crear-dlg .crear-p');
  r.cumple(/Cotización/.test(pronto)&&!/Corte de caja|Fiado/.test(pronto)&&!/Libro|Bitácora/.test(pronto),'«Llegan después» anuncia lo que falta y nada de estudio',pronto);
  await revisar(p,r,'Crear de negocio en celular');
  await p.keyboard.press('Escape');await p.waitForTimeout(150);
  /* Una página lista para usar se crea y se abre (en el celular, en la sección Inicio) */
  await p.click('.cn-b[data-seccion="inicio"]');await p.waitForTimeout(200);
  await Promise.all([p.waitForURL(/documento\.html\?id=/),p.click('#iniPlantillas [data-nuevo="proveedores"]')]);await listo(p,500);
  const prov=await p.evaluate(function(){var d=AT.docActual;return {tipo:d.tipo,titulo:d.titulo,cols:d.contenido.content.filter(function(b){return b.type==='table'}).map(function(t){return t.content[0].content.length})[0],
    porPagar:d.contenido.content.some(function(b){return b.type==='porpagar'}),bloque:!!document.querySelector('.nb-porpagar')}});
  r.cumple(prov.tipo==='proveedores'&&prov.titulo==='Proveedores'&&prov.cols===4&&prov.porPagar&&prov.bloque,'«Proveedores» crea la página con su tabla y sus cuentas por pagar, y la abre',prov);
  r.igual(await p.textContent('.crumbs'),'General/Proveedores','la barra superior dice en qué sala está (la General)');
  /* «/» en el editor */
  await p.evaluate(function(){AT.editorActual.tiptap.commands.focus('end')});await p.waitForTimeout(100);await p.keyboard.type('/');await p.waitForTimeout(250);
  const menu=await p.$$eval('.menu-barra .menu-i b',function(e){return e.map(function(x){return x.textContent})});
  r.cumple(menu.indexOf('Plan de pagos')>=0&&menu.indexOf('Imagen')>=0&&menu.indexOf('Tabla')>=0&&menu.indexOf('Nota al pie')>=0&&menu.indexOf('Preguntas de repaso')<0&&menu.indexOf('Ecuación')<0&&menu.indexOf('Cita bibliográfica')<0,
    '«/» ofrece el plan de pagos, imágenes, tablas y notas al pie, sin repaso, ecuaciones ni citas bibliográficas',menu);
  await p.keyboard.press('Escape');await p.keyboard.press('Backspace');await p.waitForTimeout(100);
  /* Búsqueda: tus páginas y la Ayuda */
  await p.keyboard.press('Control+k');await p.waitForSelector('#busQ');
  r.igual(await p.getAttribute('#busQ','placeholder'),'Buscar en tus páginas y en la ayuda','la búsqueda dice dónde busca');
  await p.fill('#busQ','surtir');await p.waitForTimeout(400);
  const surtir=await p.textContent('#busRes');
  r.cumple(/Lista para surtir/.test(surtir),'encuentra tus páginas',surtir);
  await p.keyboard.press('Escape');
  /* Con sesión: la dirección principal y la entrada llevan al Inicio */
  await p.goto(base);await p.waitForURL(/inicio\.html$/);
  await p.goto(base+'entrar.html');await p.waitForURL(/inicio\.html$/);await listo(p);
  r.cumple(/inicio\.html$/.test(p.url()),'con sesión, la dirección principal y la entrada pasan directo al Inicio');
  p.errores.length=0;

  /* ---------- Cambiar tu espacio desde «Tus datos» ---------- */
  await p.goto(base+'inicio.html');await listo(p);
  await p.evaluate(function(){document.getElementById('sideDatos').click()});await p.waitForSelector('#tdEspacio');await p.waitForTimeout(300);
  r.cumple(/Mi negocio/.test(await p.textContent('#tdEspacio'))&&/Abarrotes Lupita \(Tienda o comercio\)/.test(await p.textContent('#tdEspacio'))&&/1 persona y 4 departamentos/.test(await p.textContent('#tdEspacio')),
    '«Tus datos» muestra tu espacio, con su gente y sus departamentos');
  await Promise.all([p.waitForURL(/entrar\.html\?editar/),p.click('#tdEspacio a[href*="entrar"]')]);await listo(p);
  r.cumple(await p.inputValue('#enNegocio')==='Abarrotes Lupita'&&await p.inputValue('#enNombre')==='Lupita Hernández'&&/Paso 1 de 2/.test(await p.textContent('#enPaso')),
    '«Cambiar tu espacio» abre lo que ya tienes, en «Tu empresa» (sin los pasos de departamentos y de cuenta)');
  await p.fill('#enNegocio','Abarrotes Lupita e Hijos');
  await p.click('#enSig');await p.waitForTimeout(150);
  const ed=await p.evaluate(function(){return {mods:[].map.call(document.querySelectorAll('input[name="modulo"]'),function(x){return x.value+(x.checked?'+':'-')}).join(' '),
    pls:document.querySelectorAll('input[name="plantilla"]:checked').length,boton:document.getElementById('enSig').textContent}});
  r.cumple(ed.mods==='negocio+ rh-'&&ed.pls===0&&ed.boton==='Guardar cambios','al editar, se encienden o apagan módulos (negocio y recursos humanos) y las páginas vienen sin marcar',ed);
  await revisar(p,r,'Tu espacio al editar, en celular');
  await p.check('input[name="modulo"][value="rh"]');
  await Promise.all([p.waitForURL(/inicio\.html$/),p.click('#enSig')]);await listo(p,400);
  r.igual((await perfil(p)).modulos.join(),'negocio,rh','encender «Recursos humanos» se guarda');
  r.cumple(await p.evaluate(function(){return AT.empresa.leer().nombre==='Abarrotes Lupita e Hijos'&&AT.perfil.nombre()==='Abarrotes Lupita e Hijos'}),'y el nombre nuevo de la empresa, en la empresa y en el espacio');
  await p.click('.cn-b[data-seccion="paginas"]');await p.click('#celNuevo');await p.waitForTimeout(300);
  r.igual(await p.evaluate(function(){return [].map.call(document.querySelectorAll('dialog.crear-dlg .crear-g'),function(x){return x.getAttribute('data-modulo')}).join()}),'negocio,rh,paquetes','y «Crear» suma las plantillas de recursos humanos');
  r.igual(await p.evaluate(function(){return AT.datos.documentos.todos().then(function(l){return l.filter(function(d){return d.id!=='d-minegocio'&&d.id!=='d-miequipo'}).length})}),5,'cambiar el espacio no crea ni borra tus páginas');
  await cerrar(p);

  /* ---------- Otro dispositivo: «Iniciar sesión» ---------- */
  const o=await pagina(browser,{ancho:1280,alto:900,reducir:true,perfil:false,servidor:p});
  await o.goto(base+'inicio.html');await o.waitForURL(/entrar\.html$/);await listo(o);
  r.cumple(await o.isVisible('#enLogin')&&await o.isHidden('#enForm')&&await o.evaluate(function(){return document.activeElement.id==='enUsuario'})&&await o.title()==='Iniciar sesión · OneBook',
    'con la empresa ya creada, otro dispositivo ve «Iniciar sesión» (el foco en el usuario)');
  await revisar(o,r,'Iniciar sesión, en la computadora');
  await o.click('#enEntrar');await o.waitForTimeout(100);
  r.cumple(/Escribe tu usuario/.test(await o.textContent('#enLoginMsg')),'sin usuario no intenta');
  await o.fill('#enUsuario','lupita');await o.fill('#enContrasena','no-es-esta');await o.click('#enEntrar');
  await o.waitForFunction(function(){return /incorrectos/.test(document.getElementById('enLoginMsg').textContent)});
  r.cumple(/entrar\.html$/.test(o.url())&&await o.evaluate(function(){return document.activeElement.id==='enContrasena'&&document.getElementById('enLoginMsg').classList.contains('error')}),
    'con una contraseña equivocada lo dice y se queda (el foco en la contraseña)');
  await o.fill('#enContrasena','tienda-lupita-2026');
  await Promise.all([o.waitForURL(/inicio\.html$/),o.keyboard.press('Enter')]);
  await o.waitForFunction(function(){return document.getElementById('saludo')&&document.getElementById('saludo').textContent==='Abarrotes Lupita e Hijos'},null,{timeout:15000});await listo(o,600);
  const traido=await o.evaluate(function(){return AT.datos.documentos.todos().then(function(l){return {docs:l.filter(function(d){return d.id!=='d-minegocio'&&d.id!=='d-miequipo'}).length,
    mods:AT.perfil.actual().modulos.join(),yo:AT.empresa.activa().nombre}})});
  r.cumple(traido.docs===5&&traido.mods==='negocio,rh'&&traido.yo==='Lupita Hernández','al entrar, el dispositivo recibe la empresa, el perfil y las páginas del servidor',traido);
  /* La sesión que el servidor ya no reconoce: vuelve a «Iniciar sesión» */
  await o.context().clearCookies({name:'onebook_sesion'});
  await o.goto(base+'inicio.html').catch(function(){});
  await o.waitForURL(/entrar\.html\?vencida$/,{timeout:15000});await listo(o);
  r.cumple(/Tu sesión terminó/.test(await o.textContent('#enLoginTxt')),'si el servidor ya no reconoce la sesión, pide volver a entrar');
  await cerrar(o);

  /* ---------- Sin servidor ---------- */
  const n=await pagina(browser,{ancho:390,alto:844,reducir:true,perfil:false});
  await n.route('**/api/estado',function(rt){rt.abort()});
  await n.goto(base+'entrar.html');await n.waitForSelector('#enSinServidor:not([hidden])');await listo(n);
  r.cumple(await n.isHidden('#enForm')&&await n.isHidden('#enLogin')&&await n.evaluate(function(){return document.activeElement.id==='enSinT'}),'sin servidor, explica que OneBook lo necesita');
  n.errores.length=0;
  await revisar(n,r,'Sin servidor, en celular');
  await n.unroute('**/api/estado');
  await n.click('#enReintentar');await n.waitForSelector('#enForm:not([hidden])');
  r.cumple(/Paso 1 de 4/.test(await n.textContent('#enPaso')),'«Intentar otra vez» vuelve a preguntar y sigue con «Crea tu empresa»');
  await cerrar(n);

  /* ---------- Variantes de lectura (con espacio: «Cambiar tu espacio») ---------- */
  for(const [nombre,aj,ancho] of [['oscuro',{tema:'dark'},1280],['alto contraste ×1.5 y OpenDyslexic',{contraste:'high',escala:1.5,fuente:'opendyslexic'},390],['oscuro y alto contraste',{tema:'dark',contraste:'high'},900]]){
    const x=await pagina(browser,{ancho:ancho,ajustes:aj,reducir:true,perfil:{perfil:'negocio',modulos:['negocio'],nombre:'Lupita',negocio:{nombre:'Abarrotes Lupita',giro:'tienda',telefono:''}}});
    await x.goto(base+'entrar.html?editar');await listo(x);
    await revisar(x,r,'Tu espacio, tu empresa, '+nombre);
    await x.click('#enSig');await x.waitForTimeout(150);
    await revisar(x,r,'Tu espacio, módulos y páginas, '+nombre);
    const y=await pagina(browser,{ancho:ancho,ajustes:aj,reducir:true,perfil:false,servidor:x});
    await y.goto(base+'entrar.html');await y.waitForSelector('#enLogin:not([hidden])');await listo(y);
    await revisar(y,r,'Iniciar sesión, '+nombre);
    await cerrar(y);await cerrar(x);
  }
});
