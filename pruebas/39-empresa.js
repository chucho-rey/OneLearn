/* Etapa Empresas, E2 y cuentas: empresa, personas, departamentos y cuentas (empresa.js, tuempresa.js, persona.js,
   sesion.js y el servidor).
   - «Tu empresa»: tu nombre, departamentos (sin repetir nombres), personas con rol, departamentos y cuenta (usuario y
     contraseña: sin repetir correos ni usuarios; las dos contraseñas deben coincidir), el foco al cerrar cada ventana.
   - Cuentas: quien administra las crea, pone una contraseña nueva y desactiva o activa; cada quien entra con la suya
     («Iniciar sesión»), cambia su contraseña en «Tu cuenta» y cierra sesión (se borra el dispositivo).
   - Lo que puede cada quien: un miembro ve a todos y solo cambia sus datos; el responsable administra su departamento.
   - Una página: «Alguien de tu empresa» da acceso directo; quien no está en la lista no la recibe del servidor.
   - Recursos humanos: la columna Departamento de Empleados ofrece los departamentos (con su color) y, al renombrar
     uno, el servidor cambia las filas.
   - Respaldo: dos respaldos de la misma empresa se juntan; lo quitado no revive.
   - Contraste y desbordes en escritorio, celular, oscuro y alto contraste. */
'use strict';
const {prueba,pagina,cerrar,listo,revisar,iniciarSesion,subido,api,DUENO}=require('./lib');

const PF={perfil:'negocio',modulos:['negocio','rh'],nombre:'',negocio:{nombre:'Ferretería El Clavo',giro:'tienda',telefono:'55 1111 2222'},creado:'2026-01-01',migrado:true};
const DLG='dialog.emp-dlg[open]';
function id(p,nombre){return p.evaluate(function(n){var x=AT.empresa.personas().filter(function(p){return p.nombre===n})[0];return x?x.id:''},nombre)}
function depId(p,nombre){return p.evaluate(function(n){var x=AT.empresa.departamentos().filter(function(d){return d.nombre===n})[0];return x?x.id:''},nombre)}
function activa(p){return p.evaluate(function(){var a=AT.empresa.activa();return a?a.nombre:null})}

prueba('Tu empresa: personas, departamentos y cuentas',async function({browser,base,r}){
  const p=await pagina(browser,{ancho:1280,alto:900,reducir:true,perfil:PF});
  await p.goto(base+'inicio.html');await listo(p);
  const ini=await p.evaluate(function(){var e=AT.empresa.leer(),a=AT.empresa.activa();
    return {nombre:e.nombre,personas:e.personas.length,rol:a&&a.rol,yo:!!a&&a.id===AT.datos.yoId(),deps:e.departamentos.length}});
  r.cumple(ini.nombre==='Ferretería El Clavo'&&ini.personas===1&&ini.rol==='propietario'&&ini.yo&&ini.deps===0,'la empresa del servidor, con la cuenta de quien la creó como propietario',ini);
  r.cumple(await p.isVisible('#sideEmpresa')&&/Tu cuenta/.test(await p.textContent('#sidePersona')),'la barra lateral tiene «Tu empresa» y tu cuenta');

  /* ---------- «Tu empresa»: tu nombre ---------- */
  await Promise.all([p.waitForURL(/empresa\.html$/),p.click('#sideEmpresa')]);await listo(p);
  r.cumple(await p.textContent('h1')==='Ferretería El Clavo'&&/Tienda o comercio · Tel\. 55 1111 2222/.test(await p.textContent('#empSub'))&&await p.getAttribute('#sideEmpresa','aria-current')==='page',
    'la página muestra la empresa y la barra la marca');
  r.cumple(/todavía sin nombre/.test(await p.textContent('#empTu')),'si todavía no tienes nombre, te lo pide');
  await p.click('#empTu [data-emp="editar"]');await p.waitForSelector(DLG);
  r.cumple(await p.textContent('#empDlgT')==='Tus datos'&&await p.evaluate(function(){return document.activeElement.name==='nombre'}),'«Ponte tu nombre» abre tus datos, con el foco en el nombre');
  await p.fill(DLG+' input[name="nombre"]','Lupita Hernández');
  await p.click(DLG+' button[type="submit"]');await p.waitForTimeout(200);
  r.cumple(/Entras como Lupita Hernández \(propietario\)/.test(await p.textContent('#empTu'))&&/Lupita Hernández/.test(await p.textContent('#sidePersona')),'tu nombre se guarda y la barra lo muestra');
  r.cumple(await p.evaluate(function(){return AT.datos.yo().nombre==='Lupita Hernández'}),'también para tus páginas (AT.datos.yo)');

  /* ---------- Departamentos ---------- */
  async function agregarDepto(nombre,color){
    await p.click('#empAgregarD');await p.waitForSelector(DLG);
    await p.fill(DLG+' input[name="nombre"]',nombre);
    if(color)await p.check(DLG+' input[name="color"][value="'+color+'"]');
    await p.click(DLG+' button[type="submit"]');await p.waitForTimeout(150);
  }
  await agregarDepto('Ventas');await agregarDepto('Almacén','ambar');
  await p.click('#empAgregarD');await p.waitForSelector(DLG);
  await p.fill(DLG+' input[name="nombre"]','ventas');await p.click(DLG+' button[type="submit"]');await p.waitForTimeout(100);
  r.cumple(/Ya hay un departamento con ese nombre/.test(await p.textContent('#empDlgMsg')),'no se repite el nombre de un departamento (sin importar mayúsculas)');
  await p.keyboard.press('Escape');await p.waitForTimeout(150);
  r.cumple(await p.evaluate(function(){return document.activeElement.id})==='empAgregarD','al cerrar una ventana, el foco vuelve a su botón');
  r.igual(await p.$$eval('.emp-d h3',function(e){return e.map(function(x){return x.textContent}).join(', ')}),'Almacén, Ventas','los departamentos, en orden');

  /* ---------- Personas ---------- */
  async function agregarPersona(d){
    await p.click('#empAgregarP');await p.waitForSelector(DLG);
    await p.fill(DLG+' input[name="nombre"]',d.nombre);
    if(d.correo)await p.fill(DLG+' input[name="correo"]',d.correo);
    if(d.rol)await p.selectOption(DLG+' select[name="rol"]',d.rol);
    for(const k of Object.keys(d.deps||{}))await p.selectOption(DLG+' select[aria-label="Rol en '+k+'"]',d.deps[k]);
    if(d.usuario!=null)await p.fill(DLG+' input[name="usuario"]',d.usuario);
    if(d.contrasena){await p.fill(DLG+' input[name="contrasena"]',d.contrasena);await p.fill(DLG+' input[name="contrasena2"]',d.contrasena2||d.contrasena)}
    await p.click(DLG+' button[type="submit"]');
    await p.waitForFunction(function(){var m=document.getElementById('empDlgMsg');return !document.querySelector('dialog.emp-dlg[open]')||m&&m.textContent&&!/Guardando/.test(m.textContent)});
    await p.waitForTimeout(100);
  }
  /* El usuario se sugiere con el nombre */
  await p.click('#empAgregarP');await p.waitForSelector(DLG);
  await p.fill(DLG+' input[name="nombre"]','Carlos Ruiz');
  r.igual(await p.inputValue(DLG+' input[name="usuario"]'),'carlos.ruiz','al escribir el nombre se sugiere el usuario');
  await p.click(DLG+' button[type="submit"]');await p.waitForTimeout(100);
  r.cumple(/al menos 8/.test(await p.textContent('#empDlgMsg'))&&await p.evaluate(function(){return document.activeElement.name==='contrasena'}),'sin contraseña no se guarda: la cuenta la necesita');
  await p.keyboard.press('Escape');await p.waitForTimeout(100);
  await agregarPersona({nombre:'Carlos Ruiz',correo:'carlos@ejemplo.com',deps:{'Ventas':'miembro'},contrasena:'carlos-clavo-1'});
  r.cumple(/Ya puede entrar con el usuario «carlos.ruiz»/.test(await p.textContent('#empMsg')),'al agregar a Carlos se crea su cuenta y lo dice',await p.textContent('#empMsg'));
  await agregarPersona({nombre:'Ana Gómez',correo:'ana@ejemplo.com',rol:'admin',deps:{'Almacén':'responsable'},usuario:'ana',contrasena:'ana-clavo-2468',contrasena2:'ana-clavo-2469'});
  r.cumple(/no son iguales/.test(await p.textContent('#empDlgMsg')),'las dos contraseñas deben ser iguales');
  await revisar(p,r,'agregar persona (escritorio)');
  await p.fill(DLG+' input[name="contrasena2"]','ana-clavo-2468');await p.click(DLG+' button[type="submit"]');
  await p.waitForFunction(function(){return !document.querySelector('dialog.emp-dlg[open]')});await p.waitForTimeout(100);
  await agregarPersona({nombre:'Otro Carlos',correo:'CARLOS@ejemplo.com',contrasena:'otro-carlos-1'});
  r.cumple(/Ya hay alguien con ese correo/.test(await p.textContent('#empDlgMsg')),'no se repite un correo');
  await p.keyboard.press('Escape');await p.waitForTimeout(100);
  await agregarPersona({nombre:'Mario Díaz',deps:{'Almacén':'consulta'},usuario:'ana',contrasena:'mario-clavo-1'});
  r.cumple(/Ese usuario ya es de otra persona/.test(await p.textContent('#empDlgMsg'))&&await p.isVisible(DLG),'no se repite un usuario (lo dice el servidor; la persona ya se guardó)',await p.textContent('#empDlgMsg'));
  await p.fill(DLG+' input[name="usuario"]','mario');await p.fill(DLG+' input[name="contrasena"]','mario-clavo-1');await p.fill(DLG+' input[name="contrasena2"]','mario-clavo-1');
  await p.click(DLG+' button[type="submit"]');await p.waitForFunction(function(){return !document.querySelector('dialog.emp-dlg[open]')});await p.waitForTimeout(100);
  const lista=await p.$$eval('.emp-p',function(e){return e.map(function(x){var c=x.querySelector('.emp-cta');return x.querySelector('.emp-q b').textContent+' ['+x.querySelector('.emp-rol').textContent+'] '+x.querySelector('.emp-chips').textContent+' · '+(c?c.textContent:'')})});
  r.igual(lista.join(' | '),'Lupita Hernández (tú) [Propietario] Sin departamento · dueno | Ana Gómez [Administrador] Almacén · responsable · ana | Carlos Ruiz [Miembro] Ventas · miembro · carlos.ruiz | Mario Díaz [Miembro] Almacén · consulta · mario',
    'cada persona con su rol, sus departamentos y el usuario de su cuenta, en orden');
  const srvC=(await api(p.servidorPrueba,'GET','cuentas',null,p.servidorPrueba.dueno)).json.cuentas.map(function(c){return c.usuario+(c.activa?'':'-')}).sort().join(',');
  r.igual(srvC,'ana,carlos.ruiz,dueno,mario','las cuentas están en el servidor');
  r.igual(await p.$$eval('.emp-d',function(e){return e.map(function(x){return x.querySelector('h3').textContent+': '+x.querySelector('.emp-d-n').textContent}).join(' | ')}),'Almacén: 1 responsable · 1 de consulta | Ventas: 1 miembro',
    'cada departamento dice quién está');
  const guardado=await p.evaluate(function(){return Object.keys(localStorage).map(function(k){return localStorage.getItem(k)}).join('')});
  r.cumple(!/clavo-1|clavo-2468/.test(guardado),'las contraseñas no se guardan en el navegador');
  await revisar(p,r,'Tu empresa (escritorio)');
  const ids={lupita:await id(p,'Lupita Hernández'),ana:await id(p,'Ana Gómez'),carlos:await id(p,'Carlos Ruiz'),mario:await id(p,'Mario Díaz'),ventas:await depId(p,'Ventas'),almacen:await depId(p,'Almacén')};

  /* ---------- Una página y «Alguien de tu empresa» ---------- */
  await p.goto(base+'inicio.html');await listo(p);
  /* Una página privada (salas: solo su lista la ve) */
  await p.evaluate(function(){return AT.datos.documentos.guardar({formato:1,tipo:'notas',id:'d-precios',titulo:'Precios de mayoreo',props:[],acceso:AT.datos.acceso.nueva('privado'),
    contenido:{type:'doc',content:[{type:'paragraph',attrs:{id:'b-pre001'},content:[{type:'text',text:'Clavos a $40 el kilo.'}]}]}})});
  await p.goto(base+'documento.html?id=d-precios');await listo(p,500);
  await p.click('#docMas');await p.click('.menu-i:has-text("Personas y permisos")');await p.waitForSelector('dialog.perm-dlg[open]');
  r.igual(await p.$$eval('#permEmpP option',function(e){return e.map(function(x){return x.textContent}).join(', ')}),'Ana Gómez, Carlos Ruiz, Mario Díaz','«Alguien de tu empresa» ofrece a tu gente');
  await p.selectOption('#permEmpP',ids.carlos);await p.selectOption('#permEmp select[name="rol"]','editor');
  await p.click('#permEmp [type="submit"]');await p.waitForTimeout(250);
  r.cumple(/Carlos Ruiz/.test(await p.textContent('.perm-l'))&&!(await p.$$eval('#permEmpP option',function(e){return e.map(function(x){return x.value})})).includes(ids.carlos),'le da acceso directo a Carlos (y ya no se ofrece)');
  await revisar(p,r,'personas y permisos con tu empresa');
  await p.keyboard.press('Escape');

  /* ---------- Tu cuenta ---------- */
  await p.goto(base+'inicio.html');await listo(p);
  await p.click('#sidePersona');await p.waitForSelector('dialog.pe-dlg[open]');
  r.cumple(/Lupita Hernández/.test(await p.textContent('.pe-yo'))&&/Usuario: dueno · Propietario/.test(await p.textContent('.pe-yo'))&&await p.evaluate(function(){return document.activeElement.name==='actual'}),
    '«Tu cuenta» dice quién eres y tu usuario, con el foco en la contraseña actual');
  await revisar(p,r,'Tu cuenta (escritorio)');
  await p.keyboard.press('Escape');await p.waitForTimeout(100);
  r.igual(await p.evaluate(function(){return document.activeElement.id}),'sidePersona','al cerrarla, el foco vuelve a tu nombre');

  /* ---------- Un miembro: Carlos entra con su cuenta ---------- */
  await iniciarSesion(p,base,'carlos.ruiz','carlos-clavo-1');
  r.cumple(/inicio\.html/.test(p.url())&&/Carlos Ruiz/.test(await p.textContent('#sidePersona'))&&/, Carlos · /.test(await p.textContent('#iniSub')),'Carlos entra con su usuario: la barra y el saludo son suyos');
  r.cumple(await p.evaluate(function(){var s=JSON.parse(localStorage.getItem('aprende-tecnologia:sesion'));return s.usuario==='carlos.ruiz'&&AT.datos.yoId()===s.persona.id}),'el dispositivo queda con su sesión');
  await p.goto(base+'documento.html?id=d-precios');await listo(p,500);
  r.cumple(await p.evaluate(function(){return document.getElementById('docEstado').textContent!=='Solo lectura'&&!!AT.docCambio}),'Carlos recibe y puede editar la página que le compartieron');
  /* Su contraseña */
  await p.goto(base+'inicio.html');await listo(p);
  await p.click('#sidePersona');await p.waitForSelector('dialog.pe-dlg[open]');
  await p.fill('dialog.pe-dlg [name="actual"]','no-es-esta');await p.fill('dialog.pe-dlg [name="nueva"]','carlos-nueva-22');await p.fill('dialog.pe-dlg [name="nueva2"]','carlos-nueva-22');
  await p.click('dialog.pe-dlg [type="submit"]');
  await p.waitForFunction(function(){return /incorrecta|no es/.test(document.getElementById('peMsg').textContent)});
  r.cumple(await p.evaluate(function(){return document.activeElement.name==='actual'&&document.getElementById('peMsg').classList.contains('err')}),'con la contraseña actual equivocada no la cambia',await p.textContent('#peMsg'));
  await p.fill('dialog.pe-dlg [name="actual"]','carlos-clavo-1');await p.fill('dialog.pe-dlg [name="nueva"]','carlos-nueva-22');await p.fill('dialog.pe-dlg [name="nueva2"]','carlos-nueva-22');
  await p.click('dialog.pe-dlg [type="submit"]');
  await p.waitForFunction(function(){return /Listo/.test(document.getElementById('peMsg').textContent)});
  r.cumple(true,'cada quien cambia su contraseña en «Tu cuenta»');
  r.igual((await api(p.servidorPrueba,'POST','sesion',{usuario:'carlos.ruiz',contrasena:'carlos-nueva-22'})).status,200,'y la nueva es la que sirve');
  await p.keyboard.press('Escape');
  await p.goto(base+'empresa.html');await listo(p);
  r.cumple(await p.isHidden('#empAgregarP')&&await p.isHidden('#empAgregarD')&&await p.isHidden('#empDatos')&&(await p.$$('[data-emp="editar"]')).length===1&&(await p.$$('[data-emp="depto"]')).length===0&&(await p.$$('.emp-cta')).length===0,
    'un miembro ve a todos (sin sus cuentas), pero solo edita sus datos');
  const prot=await p.evaluate(function(){try{AT.empresa.agregarDepto({nombre:'X'});return 'pasó'}catch(e){return e.message}});
  r.cumple(/Solo quien administra/.test(prot),'el modelo tampoco deja a un miembro agregar departamentos',prot);
  await p.click('.emp-p [data-emp="editar"]');await p.waitForSelector(DLG);
  r.cumple(!(await p.$(DLG+' select[name="rol"]'))&&!(await p.$(DLG+' select[aria-label^="Rol en"]'))&&!(await p.$(DLG+' input[name="usuario"]'))&&/«Tu cuenta»/.test(await p.textContent(DLG)),
    'en sus datos no cambia su rol, sus departamentos ni su cuenta (la contraseña, en «Tu cuenta»)');
  await p.keyboard.press('Escape');
  await revisar(p,r,'Tu empresa como miembro');
  /* Lo que el modelo no deja, el servidor tampoco: un miembro que se sube de rol a mano */
  const trampa=await p.evaluate(function(){
    var e=JSON.parse(localStorage.getItem('aprende-tecnologia:empresa'));
    e.personas.forEach(function(x){if(x.id===AT.datos.yoId())x.rol='admin'});e.cambio=new Date().toISOString();
    localStorage.setItem('aprende-tecnologia:empresa',JSON.stringify(e));
    return AT.sincro.ahora().then(function(){return new Promise(function(ok){setTimeout(ok,600)})}).then(function(){return AT.empresa.activa().rol});
  });
  r.igual(trampa,'miembro','si un miembro se pone «administrador» a mano, el servidor lo rechaza y la empresa vuelve como estaba');
  p.errores.length=0;

  /* ---------- Ana (administradora) ---------- */
  await iniciarSesion(p,base,'ana','ana-clavo-2468');
  r.igual(await activa(p),'Ana Gómez','Ana entra con su cuenta');
  /* Ana (administradora) hace a Carlos responsable de Ventas */
  await p.goto(base+'empresa.html');await listo(p);
  await p.click('[data-emp="depto"][data-id="'+ids.ventas+'"]');await p.waitForSelector(DLG);
  await p.selectOption(DLG+' select[name="p-'+ids.carlos+'"]','responsable');
  await p.click(DLG+' button[type="submit"]');await p.waitForTimeout(150);
  r.igual(await p.evaluate(function(i){return AT.empresa.rolEnDepto(i.v,i.c)},{v:ids.ventas,c:ids.carlos}),'responsable','Ana hace a Carlos responsable de Ventas');

  /* ---------- Recursos humanos: la columna Departamento ---------- */
  await p.goto(base+'inicio.html');await listo(p);
  const emp=await p.evaluate(function(){
    return AT.inventario.asegurar('',['empleados']).then(function(ids){
      return AT.datos.filas.guardar({id:'f-emp001',base:ids.empleados,v:{'em-nombre':'Carlos Ruiz','em-depto':'Ventas'},orden:1}).then(function(){return AT.bases.cargar(ids.empleados)});
    }).then(function(b){var c=AT.bases.col(b,'em-depto');return {id:b.id,col:c&&c.nombre+'/'+c.origen,ops:AT.bases.opciones(c).join(',')}});
  });
  r.cumple(emp.col==='Departamento/departamentos'&&emp.ops==='Almacén,Ventas','Empleados tiene la columna Departamento, con los departamentos de la empresa',emp);

  /* Ana le pone otra contraseña a Mario (por ejemplo, si la olvidó) y desactiva su cuenta */
  await p.goto(base+'empresa.html');await listo(p);
  await p.waitForSelector('.emp-cta');
  await p.click('.emp-p:has-text("Mario Díaz") [data-emp="editar"]');await p.waitForSelector(DLG);
  r.cumple(await p.inputValue(DLG+' input[name="usuario"]')==='mario'&&await p.isVisible(DLG+' [data-acc="desactivar"]'),'quien administra ve la cuenta de cada quien, con «Desactivar la cuenta»');
  await p.fill(DLG+' input[name="contrasena"]','mario-nueva-33');await p.fill(DLG+' input[name="contrasena2"]','mario-nueva-33');
  await p.click(DLG+' button[type="submit"]');await p.waitForFunction(function(){return !document.querySelector('dialog.emp-dlg[open]')});
  const nuevaM=await api(p.servidorPrueba,'POST','sesion',{usuario:'mario',contrasena:'mario-nueva-33'});
  r.cumple(/Su contraseña nueva ya sirve/.test(await p.textContent('#empMsg'))&&nuevaM.status===200,'le pone una contraseña nueva',{msg:await p.textContent('#empMsg'),srv:nuevaM.json});
  await p.click('.emp-p:has-text("Mario Díaz") [data-emp="editar"]');await p.waitForSelector(DLG);
  await p.click(DLG+' [data-acc="desactivar"]');
  await p.waitForFunction(function(){return /quedó desactivada/.test(document.getElementById('empMsg').textContent)});
  r.cumple(/desactivada/.test(await p.textContent('.emp-p:has-text("Mario Díaz") .emp-cta')),'y desactiva su cuenta: se ve en la lista');
  const des=await api(p.servidorPrueba,'POST','sesion',{usuario:'mario',contrasena:'mario-nueva-33'});
  r.cumple(des.status===401&&/desactivada/.test(des.json.error),'con la cuenta desactivada no puede entrar',des.json);
  await p.click('.emp-p:has-text("Mario Díaz") [data-emp="editar"]');await p.waitForSelector(DLG);
  await p.click(DLG+' [data-acc="activar"]');
  await p.waitForFunction(function(){return /está activa/.test(document.getElementById('empMsg').textContent)});
  r.igual((await api(p.servidorPrueba,'POST','sesion',{usuario:'mario',contrasena:'mario-nueva-33'})).status,200,'al activarla, vuelve a entrar');
  p.errores.length=0;

  /* ---------- Responsable ---------- */
  await iniciarSesion(p,base,'carlos.ruiz','carlos-nueva-22');
  await p.goto(base+'empresa.html');await listo(p);
  r.cumple((await p.$$('[data-emp="depto"][data-id="'+ids.ventas+'"]')).length===1&&(await p.$$('[data-emp="depto"][data-id="'+ids.almacen+'"]')).length===0&&await p.isHidden('#empAgregarD'),
    'el responsable administra su departamento y no los demás');
  await p.click('[data-emp="depto"][data-id="'+ids.ventas+'"]');await p.waitForSelector(DLG);
  r.cumple(!(await p.$(DLG+' [data-acc="quitar"]')),'pero no lo quita (eso es de quien administra la empresa)');
  await p.fill(DLG+' input[name="nombre"]','Ventas y mostrador');await p.check(DLG+' input[name="color"][value="verde"]');
  await revisar(p,r,'administrar un departamento');
  await p.click(DLG+' button[type="submit"]');await p.waitForTimeout(200);
  await subido(p);
  const enSrv=(await api(p.servidorPrueba,'GET','cambios?desde=0',null,p.servidorPrueba.dueno)).json.cambios.filter(function(c){return c.a==='filas'&&c.id==='f-emp001'})[0];
  r.igual(enSrv&&enSrv.d.v['em-depto'],'Ventas y mostrador','renombrar el departamento cambia también a los empleados que lo tienen (lo hace el servidor)');
  /* «Mi equipo» y Empleados son de quien administra: vuelve Ana */
  await iniciarSesion(p,base,'ana','ana-clavo-2468');
  const ren=await p.evaluate(function(b){return AT.datos.filas.deBase(b).then(function(l){return l.filter(function(f){return f.id==='f-emp001'})[0].v['em-depto']})},emp.id);
  r.igual(ren,'Ventas y mostrador','y le llega a quien administra');
  /* La etiqueta del departamento, con su color, en la base de empleados */
  await p.goto(base+'inicio.html');await listo(p);
  await Promise.all([p.waitForURL(/documento\.html/),p.evaluate(function(){AT.crear.nuevo('equipo');return 1})]);await listo(p,900);
  await p.waitForSelector('select.bd-sel[data-c="em-depto"]',{state:'attached'});
  r.cumple(await p.evaluate(function(){var s=document.querySelector('select.bd-sel[data-c="em-depto"]');
    return s.value==='Ventas y mostrador'&&s.getAttribute('data-tono')==='bien'&&[].map.call(s.options,function(o){return o.value}).join()===',Almacén,Ventas y mostrador'}),
    'en «Mi equipo», el departamento sale como etiqueta con su color y sus opciones');
  await p.click('[data-equipo] [data-acc="persona"]');await p.waitForSelector('dialog[open] select[name="depto"]');
  r.igual(await p.$$eval('dialog[open] select[name="depto"] option',function(e){return e.map(function(x){return x.textContent}).join(', ')}),'Sin departamento, Almacén, Ventas y mostrador',
    '«Agregar persona» de Recursos humanos pregunta su departamento');
  await p.fill('dialog[open] [name="nombre"]','Rosa Pérez');await p.selectOption('dialog[open] select[name="depto"]','Almacén');
  await p.click('dialog[open] button[type="submit"]');await p.waitForFunction(function(){return !document.querySelector('dialog[open]')});
  r.igual(await p.evaluate(function(b){return AT.datos.filas.deBase(b).then(function(l){var f=l.filter(function(x){return x.v['em-nombre']==='Rosa Pérez'})[0];return f&&f.v['em-depto']})},emp.id),'Almacén','y lo guarda en su ficha');

  /* ---------- Quien no tiene acceso a una página ---------- */
  await iniciarSesion(p,base,'mario','mario-nueva-33');
  r.igual(await p.evaluate(function(){return AT.datos.documentos.leer('d-precios').then(function(d){return d?'la tiene':'no'})}),'no','a Mario, que no está en la lista de esa página privada, el servidor no se la manda');
  await p.goto(base+'documento.html?id=d-precios');await listo(p,500);
  r.cumple(!(await p.$('.ProseMirror'))&&!/Clavos/.test(await p.textContent('#docPage')),'y al abrir su dirección no ve nada de ella');
  /* Cerrar sesión borra el dispositivo */
  await p.goto(base+'inicio.html');await listo(p);
  await p.click('#sidePersona');await p.waitForSelector('dialog.pe-dlg[open]');
  await Promise.all([p.waitForURL(/entrar\.html$/),p.click('dialog.pe-dlg [data-pe="salir"]')]);await listo(p);
  const quedo=await p.evaluate(function(){return Object.keys(localStorage).filter(function(k){return k.indexOf('aprende-tecnologia:')===0}).sort().join(',')});
  r.cumple(!/empresa|perfil|sesion|yo\b/.test(quedo)&&await p.isVisible('#enLogin'),'«Cerrar sesión» borra los datos del dispositivo y vuelve a «Iniciar sesión»',quedo);
  await iniciarSesion(p,base,DUENO.usuario,DUENO.contrasena);
  r.igual(await activa(p),'Lupita Hernández','y la dueña vuelve a entrar');

  /* ---------- Respaldo ---------- */
  const resp=await p.evaluate(function(){return AT.datos.exportar()});
  r.cumple(resp.empresa&&resp.empresa.personas.length===4&&resp.empresa.departamentos.length===2,'el respaldo lleva la empresa');
  /* Otro respaldo de la misma empresa (con alguien más) */
  const respQ=JSON.parse(JSON.stringify(resp));
  respQ.empresa.personas.push({id:'u-rosalima',nombre:'Rosa Lima',correo:'',rol:'miembro',deptos:{},creado:new Date().toISOString(),cambio:new Date().toISOString()});
  /* Aquí se quita a Mario */
  await p.evaluate(function(m){AT.empresa.quitarPersona(m)},ids.mario);
  const junta=await p.evaluate(function(d){return AT.datos.importar(d).then(function(res){return {res:res.empresa,nombres:AT.empresa.personas().map(function(x){return x.nombre}).join(', ')}})},respQ);
  r.cumple(junta.res==='combinada'&&junta.nombres==='Lupita Hernández, Ana Gómez, Carlos Ruiz, Rosa Lima','dos respaldos de la misma empresa se juntan, y lo quitado no revive',junta);
  const viejo=await p.evaluate(function(d){return AT.datos.importar(d).then(function(){return AT.empresa.personas().length})},resp);
  r.igual(viejo,4,'un respaldo viejo tampoco revive a quien se quitó');
  /* Otra empresa no se junta */
  const otra=await p.evaluate(function(d){d=JSON.parse(JSON.stringify(d));d.empresa.id='e-otraempr';d.empresa.personas[0].nombre='Alguien más';return AT.datos.importar(d).then(function(res){return res.empresa+'|'+AT.empresa.leer().id})},resp);
  r.cumple(/^otra\|/.test(otra)&&otra.split('|')[1]===resp.empresa.id,'la empresa de otro respaldo no se junta con la tuya',otra);
  r.cumple(p.errores.length===0,'sin errores',p.errores);

  await subido(p);
  r.cumple(!(await api(p.servidorPrueba,'GET','cuentas',null,p.servidorPrueba.dueno)).json.cuentas.some(function(c){return c.persona===ids.mario}),'al quitar a Mario de la empresa, el servidor borra su cuenta');

  /* ---------- Celular y variantes ---------- */
  const q=await pagina(browser,{ancho:390,alto:844,reducir:true,perfil:false,servidor:p});
  await iniciarSesion(q,base,DUENO.usuario,DUENO.contrasena);
  await q.goto(base+'empresa.html');await listo(q);await q.waitForSelector('.emp-cta');
  await revisar(q,r,'Tu empresa (celular)');
  await q.click('.emp-p [data-emp="editar"] >> nth=1');await q.waitForSelector(DLG);
  await revisar(q,r,'editar persona (celular)');
  await q.keyboard.press('Escape');
  await q.evaluate(function(){AT.persona.abrir()});await q.waitForSelector('dialog.pe-dlg[open]');
  await revisar(q,r,'Tu cuenta (celular)');
  r.cumple(q.errores.length===0,'sin errores en celular',q.errores);
  await cerrar(q);
  for(const [nombre,aj,ancho] of [['oscuro',{tema:'dark'},1280],['alto contraste',{contraste:'high'},900],['oscuro y alto contraste ×1.5',{tema:'dark',contraste:'high',escala:1.5},390]]){
    const x=await pagina(browser,{ancho:ancho,alto:900,ajustes:aj,reducir:true,servidor:p});
    await x.goto(base+'empresa.html');await listo(x);await x.waitForSelector('.emp-d');
    await revisar(x,r,'Tu empresa, '+nombre);
    await x.click('[data-emp="depto"] >> nth=0');await x.waitForSelector(DLG);
    await revisar(x,r,'departamento, '+nombre);
    await cerrar(x);
  }
  await cerrar(p);
});
