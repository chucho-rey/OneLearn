/* El Inicio sencillo en la computadora (inicio.js, base.css).
   - En escritorio: el saludo, dos recuadros («Crear nuevo» y «Usar una plantilla») y «Tus páginas». Los tableros,
     «Prepara tu negocio», las páginas listas para usar e «Instala OneBook» no se ven, y los tableros ni se arman
     (no se crea «Mi negocio»). El explorador ya no trae su botón «Nuevo».
   - Los recuadros: nombre y descripción para el lector de pantalla; cuántas plantillas hay según los módulos.
   - «Crear nuevo» crea una página en blanco y la abre; en una sala del explorador (Privado), nace ahí.
   - «Usar una plantilla» abre Crear; Esc devuelve el foco al recuadro. Con el teclado: Tab llega a los dos y Enter crea.
   - «Tableros y accesos rápidos»: aria-expanded, muestra todo lo demás (y arma «Mi negocio»), se recuerda al recargar
     y se vuelve a ocultar.
   - En el celular nada cambia: sin recuadros ni el botón; la sección Inicio con sus tableros.
   - Contraste y desbordes: claro, oscuro, alto contraste, ×1.5 OpenDyslexic y 900 px justos. */
'use strict';
const {prueba,pagina,cerrar,listo,revisar}=require('./lib');

const OCULTOS=['#iniTabEmp','#iniTabTuyo','#iniPrepara','#iniEmpezar'];
async function visibles(p,l){const o=[];for(const s of l)if(await p.isVisible(s))o.push(s);return o}
function hayMiNegocio(p){return p.evaluate(function(){return AT.datos.documentos.todos().then(function(l){return l.some(function(d){return d.id==='d-minegocio'})})})}

prueba('Inicio sencillo en la computadora',async function({browser,base,r}){
  /* ---------- Lo que se ve ---------- */
  const p=await pagina(browser,{ancho:1280,alto:900,reducir:true});
  await p.goto(base+'inicio.html');await listo(p,600);
  r.cumple(await p.isVisible('#saludo')&&await p.isVisible('#iniNuevo')&&await p.isVisible('#iniUsar')&&await p.isVisible('#xp'),
    'se ven el saludo, los dos recuadros y «Tus páginas»');
  r.igual((await visibles(p,OCULTOS.concat('#instalar'))).join(),'','los tableros, «Prepara tu negocio», las páginas listas e «Instala» no se ven');
  r.cumple(!(await p.$('.xp-nuevo')),'el explorador ya no repite «Nuevo»');
  r.cumple(!(await hayMiNegocio(p))&&!(await p.$('#iniTabEmp .tab-m')),'los tableros no se arman mientras no se ven (no se crea «Mi negocio»)');
  const orden=await p.evaluate(function(){
    var a=document.getElementById('iniDos'),b=document.getElementById('iniPaginas'),c=document.getElementById('iniMasTab');
    return a.getBoundingClientRect().bottom<=b.getBoundingClientRect().top&&b.getBoundingClientRect().bottom<=c.getBoundingClientRect().top;
  });
  r.cumple(orden,'primero los recuadros, luego tus páginas y al final «Tableros y accesos rápidos»');
  const lado=await p.evaluate(function(){var a=document.getElementById('iniNuevo').getBoundingClientRect(),b=document.getElementById('iniUsar').getBoundingClientRect();return Math.abs(a.top-b.top)<2&&Math.abs(a.height-b.height)<2&&a.right<b.left});
  r.cumple(lado,'los dos recuadros van lado a lado y del mismo alto');
  const nombres=await p.evaluate(function(){
    function n(id){var b=document.getElementById(id);return document.getElementById(b.getAttribute('aria-labelledby')).textContent+' | '+document.getElementById(b.getAttribute('aria-describedby')).textContent}
    return [n('iniNuevo'),n('iniUsar')];
  });
  r.igual(nombres[0],'Crear nuevo | Una página en blanco. Escribe «/» para agregar tablas, listas y más.','«Crear nuevo» tiene nombre y descripción');
  r.igual(nombres[1],'Usar una plantilla | 17 plantillas listas para usar: corte de caja, inventario, notas de venta y más.','«Usar una plantilla» dice cuántas hay en un negocio y unos ejemplos');
  r.cumple(/«Crear nuevo» o «Usar una plantilla»/.test(await p.textContent('#xp')),'sin páginas, el explorador manda a los recuadros');
  await revisar(p,r,'inicio sencillo (1280, claro)');

  /* ---------- Teclado y «Usar una plantilla» ---------- */
  await p.focus('#iniNuevo');
  await p.keyboard.press('Tab');
  r.igual(await p.evaluate(function(){return document.activeElement.id}),'iniUsar','Tab pasa de «Crear nuevo» a «Usar una plantilla»');
  await p.keyboard.press('Enter');await p.waitForTimeout(300);
  r.cumple(await p.evaluate(function(){return document.querySelector('dialog.crear-dlg').open}),'«Usar una plantilla» abre Crear con la galería');
  r.cumple(/Corte de caja/.test(await p.textContent('dialog.crear-dlg')),'con las plantillas del negocio');
  await p.keyboard.press('Escape');await p.waitForTimeout(200);
  r.igual(await p.evaluate(function(){return document.activeElement.id}),'iniUsar','Esc cierra y el foco vuelve al recuadro');

  /* ---------- «Crear nuevo» ---------- */
  await p.focus('#iniNuevo');
  await Promise.all([p.waitForURL(/documento\.html\?id=/),p.keyboard.press('Enter')]);await listo(p,500);
  const nueva=await p.evaluate(function(){var id=new URLSearchParams(location.search).get('id');return AT.datos.documentos.leer(id).then(function(d){return d&&{tipo:d.tipo,general:AT.datos.acceso.sala(d)===AT.empresa.GENERAL}})});
  r.cumple(nueva&&nueva.tipo==='notas','Enter en «Crear nuevo» crea una página en blanco y la abre',nueva);
  r.cumple(nueva&&nueva.general,'nace en la General',nueva);
  await p.goto(base+'inicio.html#ubic=sala%3Aprivado');await listo(p,600);
  await Promise.all([p.waitForURL(/documento\.html\?id=/),p.click('#iniNuevo')]);await listo(p,500);
  const priv=await p.evaluate(function(){var id=new URLSearchParams(location.search).get('id');return AT.datos.documentos.leer(id).then(function(d){return d&&AT.datos.acceso.sala(d)})});
  r.igual(priv,'privado','en Privado (desde el explorador), la página nueva nace ahí');
  await p.goto(base+'inicio.html');await listo(p,600);
  r.cumple(!(await hayMiNegocio(p)),'crear páginas tampoco arma los tableros');

  /* ---------- «Tableros y accesos rápidos» ---------- */
  r.igual(await p.getAttribute('#iniMasTabB','aria-expanded'),'false','«Tableros y accesos rápidos» empieza cerrado');
  await p.click('#iniMasTabB');
  await p.waitForSelector('[data-m="m-minegocio"] .tab-pag',{timeout:10000});
  r.igual(await p.getAttribute('#iniMasTabB','aria-expanded'),'true','al tocarlo se abre (aria-expanded)');
  r.igual((await visibles(p,OCULTOS)).length,OCULTOS.length,'y se ven los tableros, «Prepara tu negocio» y las páginas listas');
  r.cumple(await hayMiNegocio(p),'«Mi negocio» se crea al mostrar el tablero');
  r.cumple(await p.evaluate(function(){return document.activeElement.id==='iniMasTabB'}),'el foco se queda en el botón');
  await revisar(p,r,'inicio con tableros (1280)');
  await p.reload();await listo(p,700);
  r.cumple(await p.isVisible('#iniTabEmp')&&await p.getAttribute('#iniMasTabB','aria-expanded')==='true','se recuerda al recargar');
  await p.click('#iniMasTabB');await p.waitForTimeout(150);
  r.igual((await visibles(p,OCULTOS)).join(),'','al tocarlo otra vez se ocultan');
  await p.reload();await listo(p,600);
  r.igual((await visibles(p,OCULTOS)).join(),'','y siguen ocultos al recargar');
  r.cumple(p.errores.length===0,'sin errores',p.errores);
  await cerrar(p);

  /* ---------- Con recursos humanos: más plantillas ---------- */
  const h=await pagina(browser,{ancho:1280,alto:900,reducir:true,perfil:{perfil:'negocio',modulos:['negocio','rh'],nombre:'',negocio:{nombre:'Ferretería Sol',giro:'tienda',telefono:''},creado:'2026-01-01',migrado:true}});
  await h.goto(base+'inicio.html');await listo(h,600);
  r.igual(await h.textContent('#iniUsarD'),'24 plantillas listas para usar: corte de caja, inventario, nómina y más.','con recursos humanos, la cuenta y los ejemplos incluyen la nómina');
  r.igual(await h.textContent('#saludo'),'Ferretería Sol','el saludo sigue con el nombre del negocio');
  await cerrar(h);

  /* ---------- En el celular nada cambia ---------- */
  const c=await pagina(browser,{ancho:390,alto:844,reducir:true});
  await c.goto(base+'inicio.html');await listo(c,600);
  r.cumple(!(await c.isVisible('#iniDos'))&&!(await c.isVisible('#iniMasTab'))&&await c.isVisible('#celArchivos'),'en el celular no hay recuadros ni botón: sigue la vista de archivos');
  await c.click('.cn-b[data-seccion="inicio"]');await c.waitForTimeout(300);
  await c.waitForSelector('#iniTabEmp .tab-m',{timeout:10000});
  r.cumple(await c.isVisible('#iniTabEmp')&&await c.isVisible('#iniEmpezar'),'y la sección Inicio trae sus tableros y las páginas listas');
  r.cumple(c.errores.length===0,'celular sin errores',c.errores);
  await cerrar(c);

  /* ---------- Variantes ---------- */
  for(const [et,aj,ancho] of [['oscuro',{tema:'dark'},1280],['oscuro y alto contraste',{tema:'dark',contraste:'high'},1280],['claro y alto contraste',{contraste:'high'},1280],['×1.5 OpenDyslexic',{escala:1.5,fuente:'opendyslexic'},1280],['900 px',{},900]]){
    const v=await pagina(browser,{ancho:ancho,alto:900,reducir:true,ajustes:aj});
    await v.goto(base+'inicio.html');await listo(v,600);
    r.cumple(await v.isVisible('#iniNuevo')&&await v.isVisible('#iniUsar')&&!(await v.isVisible('#iniTabEmp')),'los dos recuadros sin tableros ('+et+')');
    await revisar(v,r,'inicio sencillo ('+et+')');
    await cerrar(v);
  }
});
