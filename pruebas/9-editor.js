/* Hito 2.3: «Crear» y el editor. Creas una página con secciones, un callout, una tabla, un resumen y el índice, y al
   leerla se ve igual. También: autoguardado, deshacer, mover y duplicar bloques, menú «/», asa «+», barra con
   teclado, Markdown, duplicar, eliminar con «Deshacer», propiedades, pendientes del día y zen. */
'use strict';
const fs=require('fs');
const {prueba,pagina,cerrar,listo,revisar}=require('./lib');

function docGuardado(p){
  return p.evaluate(function(){return AT.datos.documentos.leer(AT.documentoAbierto)});
}
function tipos(d){return d.contenido.content.map(function(b){return b.type})}
async function esperarGuardado(p){await p.waitForFunction(function(){return document.getElementById('docEstado').textContent==='Guardado'},null,{timeout:6000})}

prueba('Hito 2.3 · Crear y el editor',async function({browser,base,r}){
  const p=await pagina(browser,{ancho:1280,alto:900});
  await p.goto(base+'inicio.html');await listo(p);
  r.cumple(/Todavía no tienes páginas/.test(await p.textContent('#xp')),'el inicio invita a crear la primera página');

  /* ---------- La ventana «¿Qué quieres crear?» ---------- */
  await p.click('#iniUsar');await p.waitForTimeout(300);
  r.cumple(await p.evaluate(function(){return document.querySelector('dialog.crear-dlg').open}),'«Usar una plantilla» del inicio abre la pregunta');
  const grupos=await p.evaluate(function(){return [].slice.call(document.querySelectorAll('.crear-g')).map(function(x){return x.getAttribute('data-modulo')}).join()});
  r.igual(grupos,'negocio,paquetes','la galería tiene las plantillas del negocio y los paquetes por giro');
  const todo=await p.textContent('dialog.crear-dlg');
  r.cumple(/Notas/.test(todo)&&/Corte de caja/.test(todo)&&/Préstamo o crédito/.test(todo)&&/Presupuesto del mes/.test(todo),'las notas, los bloques de la tienda, el préstamo y el presupuesto están en «Para tu negocio»');
  r.cumple(!/Libreta|Tesis|Apuntes de clase|Finanzas del mes|Me deben|Libro|Freelance/.test(todo),'ya no hay plantillas de estudio, de finanzas personales ni el paquete freelance');
  r.cumple(/Cotización/.test(await p.textContent('.crear-p'))&&/Presentación/.test(await p.textContent('.crear-p')),'la cotización y la presentación se anuncian para después');
  r.igual(await p.evaluate(function(){return document.activeElement.getAttribute('data-tipo')}),'notas','el foco empieza en la primera opción');
  await revisar(p,r,'ventana Crear en escritorio');
  await p.keyboard.press('Escape');await p.waitForTimeout(200);
  r.cumple(await p.evaluate(function(){return !document.querySelector('dialog.crear-dlg').open&&document.activeElement.hasAttribute('data-crear')}),'Esc cierra y el foco vuelve a «Nuevo»');

  /* ---------- Crear una página ---------- */
  await p.click('#sideCrear');await p.waitForTimeout(200);
  await Promise.all([p.waitForURL(/documento\.html\?id=d-/),p.click('[data-tipo="notas"]')]);await listo(p,500);
  r.cumple(await p.evaluate(function(){var t=document.activeElement;return t.id==='docTitulo'&&t.selectionStart===0&&t.selectionEnd===t.value.length}),'la página nueva abre con el título seleccionado para escribirlo');
  await p.keyboard.type('Plan de ventas');
  await p.keyboard.press('Enter');
  r.igual(await p.evaluate(function(){var s=window.getSelection();return s.anchorNode&&(s.anchorNode.nodeType===1?s.anchorNode:s.anchorNode.parentElement).closest('.ed-cuerpo p')?'p':'otro'}),'p','Enter en el título lleva al texto');
  /* Un título de sección con «/» */
  await p.keyboard.type('/seccion');await p.waitForTimeout(250);await p.keyboard.press('Enter');await p.waitForTimeout(150);
  await p.keyboard.type('Metas del trimestre');
  r.igual(await p.evaluate(function(){var s=window.getSelection();return s.anchorNode&&s.anchorNode.parentElement.closest('h2')?'h2':'otro'}),'h2','«/» convierte el renglón en título de sección');
  await p.keyboard.press('Enter');
  await p.keyboard.type('Queremos vender más en diciembre con la nueva línea.');
  /* Negrita con el teclado y la barra lo refleja */
  await p.keyboard.down('Shift');for(let i=0;i<8;i++)await p.keyboard.press('ArrowLeft');await p.keyboard.up('Shift');
  await p.waitForTimeout(250);
  await p.keyboard.press('Control+b');
  r.igual(await p.getAttribute('.tb-btn[data-k="bold"]','aria-pressed'),'true','Ctrl+B pone negrita y la barra lo marca');
  /* (las teclas de movimiento las aplica el navegador; se da un instante, como haría una persona) */
  await p.keyboard.press('End');await p.waitForTimeout(60);
  /* Menú «/» */
  await p.keyboard.press('Enter');await p.keyboard.type('/avi');await p.waitForTimeout(250);
  const menu=await p.$$eval('.menu-barra .menu-i b',function(e){return e.map(function(x){return x.textContent})});
  r.igual(menu.join(','),'Callout de aviso','«/» abre el menú y filtra mientras escribes');
  r.cumple(await p.evaluate(function(){var d=document.querySelector('.ed-cuerpo');return !!d.getAttribute('aria-activedescendant')}),'el menú «/» indica la opción activa a los lectores de pantalla');
  await p.keyboard.press('Enter');await p.waitForTimeout(150);
  await p.keyboard.type('Revisa el inventario antes de prometer entregas.');
  r.cumple(!/\/avi/.test(await p.textContent('.ed-cuerpo')),'elegir en el menú borra lo que escribiste después de «/»');
  await p.keyboard.press('ArrowDown');await p.waitForTimeout(60);
  await p.keyboard.type('/tabla');await p.waitForTimeout(250);await p.keyboard.press('Enter');await p.waitForTimeout(150);
  await p.keyboard.type('Producto');await p.keyboard.press('Tab');await p.keyboard.type('Meta');
  await p.keyboard.press('Tab');await p.keyboard.type('Responsable');await p.keyboard.press('Tab');
  await p.keyboard.type('Café de olla');await p.keyboard.press('Tab');await p.keyboard.type('300');
  r.cumple(await p.isVisible('.tb-btn[data-k="tabla"]'),'dentro de una tabla, la barra muestra sus opciones');
  /* Lo de estudio ya no se ofrece en «/» */
  await p.click('.ed-cuerpo h2');await p.keyboard.press('End');await p.keyboard.press('Enter');await p.waitForTimeout(60);
  await p.keyboard.type('/repaso');await p.waitForTimeout(250);
  r.cumple(!/Preguntas de repaso/.test(await p.textContent('.menu-barra')),'«/» ya no ofrece preguntas de repaso',await p.textContent('.menu-barra'));
  await p.keyboard.press('Escape');for(let i=0;i<7;i++)await p.keyboard.press('Backspace');
  /* Resumen e índice, al final */
  await p.click('.ed-cuerpo .callout p');await p.keyboard.press('End');
  await p.keyboard.press('ArrowDown');await p.keyboard.press('ArrowDown');await p.keyboard.press('ArrowDown');await p.waitForTimeout(60);
  await p.evaluate(function(){var ed=AT.editorActual.tiptap;ed.commands.focus('end')});
  await p.keyboard.type('/resumen');await p.waitForTimeout(250);await p.keyboard.press('Enter');await p.waitForTimeout(150);
  await p.keyboard.type('Más ventas con buen inventario.');
  await p.evaluate(function(){var ed=AT.editorActual.tiptap;ed.chain().focus('end').insertContent({type:'indice'}).run()});
  await esperarGuardado(p);
  let d=await docGuardado(p);
  const t=tipos(d);
  r.cumple(d.titulo==='Plan de ventas'&&['indice','heading','paragraph','callout','table','resumen'].every(function(x){return t.indexOf(x)>=0}),'se guarda solo: título, secciones, callout, tabla, resumen e índice',t);
  const cal=d.contenido.content.filter(function(b){return b.type==='callout'})[0];
  r.igual(cal&&cal.attrs.variante,'aviso','el callout guarda su variante');
  const ids=d.contenido.content.map(function(b){return b.attrs&&b.attrs.id});
  r.cumple(ids.every(Boolean)&&new Set(ids).size===ids.length,'cada bloque tiene un identificador propio');
  const negrita=JSON.stringify(d.contenido.content).indexOf('"type":"bold"')>=0;
  r.cumple(negrita,'la negrita se guarda');

  /* Deshacer, mover y duplicar */
  await p.click('.ed-cuerpo h2');await p.waitForTimeout(80);await p.keyboard.press('End');await p.keyboard.type(' (prueba)');
  await p.keyboard.press('Control+z');await p.waitForTimeout(100);
  r.cumple(!/\(prueba\)/.test(await p.textContent('.ed-cuerpo h2')),'Ctrl+Z deshace');
  await p.click('.ed-cuerpo .callout p');await p.waitForTimeout(80);
  const antes=await p.evaluate(function(){return Array.from(document.querySelector('.ed-cuerpo').children).map(function(e){return e.className.split(' ')[0]||e.tagName})});
  await p.keyboard.press('Alt+ArrowUp');await p.waitForTimeout(100);
  const despues=await p.evaluate(function(){return Array.from(document.querySelector('.ed-cuerpo').children).map(function(e){return e.className.split(' ')[0]||e.tagName})});
  r.cumple(antes.indexOf('callout')-1===despues.indexOf('callout'),'Alt+↑ sube el bloque',{antes:antes,despues:despues});
  await p.keyboard.press('Alt+ArrowDown');
  await p.keyboard.press('Control+Shift+d');await p.waitForTimeout(700);
  d=await docGuardado(p);
  const callouts=d.contenido.content.filter(function(b){return b.type==='callout'});
  r.cumple(callouts.length===2&&callouts[0].attrs.id!==callouts[1].attrs.id,'Ctrl+Mayús+D duplica el bloque con un identificador nuevo');
  await p.keyboard.press('Control+z');await p.waitForTimeout(100);

  /* Asa de bloque: «+» abre el menú de bloques */
  const par=await p.$('.ed-cuerpo h2 + p');
  await par.hover();await p.waitForTimeout(150);
  r.cumple(await p.isVisible('.asa'),'al pasar el ratón por un bloque aparece su asa');
  await p.click('.asa [data-a="mas"]');await p.waitForTimeout(250);
  r.cumple(await p.isVisible('.menu-barra'),'«+» del asa abre el menú para insertar debajo');
  await p.keyboard.press('Escape');await p.keyboard.press('Backspace');
  await par.hover();await p.click('.asa [data-a="menu"]');await p.waitForTimeout(200);
  r.cumple(/Mover arriba/.test(await p.textContent('.menu'))&&await p.evaluate(function(){return document.activeElement.classList.contains('menu-i')}),'«⋮⋮» abre las opciones del bloque con el foco en el menú');
  await p.keyboard.press('Escape');
  /* Arrastrar un bloque con el asa */
  const orden0=await p.evaluate(function(){return Array.from(document.querySelectorAll('.ed-cuerpo > *')).map(function(e){return e.getAttribute('data-id')})});
  await par.hover();await p.waitForTimeout(100);
  const caja=await p.locator('.asa [data-a="menu"]').boundingBox(),meta=await p.locator('.ed-cuerpo h2').first().boundingBox();
  await p.mouse.move(caja.x+caja.width/2,caja.y+caja.height/2);await p.mouse.down();
  await p.mouse.move(caja.x+caja.width/2+5,caja.y+caja.height/2+5,{steps:3});
  await p.mouse.move(meta.x+20,meta.y+4,{steps:8});await p.mouse.up();await p.waitForTimeout(300);
  const orden1=await p.evaluate(function(){return Array.from(document.querySelectorAll('.ed-cuerpo > *')).map(function(e){return e.getAttribute('data-id')})});
  r.cumple(orden0.join()!==orden1.join()&&orden0.length===orden1.length,'arrastrar el asa mueve el bloque',{antes:orden0,despues:orden1});
  await p.keyboard.press('Control+z');

  /* Barra con teclado */
  await p.focus('#docTitulo');await p.keyboard.press('Tab');
  let foco=await p.evaluate(function(){return document.activeElement.closest('.tb')?document.activeElement.getAttribute('data-k'):document.activeElement.className});
  /* Las propiedades están antes de la barra: se avanza hasta llegar */
  for(let i=0;i<6&&foco&&foco.indexOf&&!/^(deshacer|rehacer|bloque|bold)$/.test(foco);i++){await p.keyboard.press('Tab');foco=await p.evaluate(function(){return document.activeElement.closest('.tb')?document.activeElement.getAttribute('data-k'):document.activeElement.className})}
  r.cumple(/^(deshacer|rehacer|bloque|bold)$/.test(foco),'con Tab se llega a la barra de herramientas',foco);
  const f1=foco;await p.keyboard.press('ArrowRight');
  foco=await p.evaluate(function(){return document.activeElement.getAttribute('data-k')});
  r.cumple(foco&&foco!==f1,'las flechas recorren la barra',foco);
  await p.keyboard.press('Tab');
  r.cumple(await p.evaluate(function(){return !!document.activeElement.closest('.ed-cuerpo')}),'un solo Tab sale de la barra al texto');

  /* La barra lateral lista la página y marca la abierta */
  await p.waitForTimeout(500);
  r.cumple(/Plan de ventas/.test(await p.textContent('#arbol .arb-pags .nv.on')),'«Tus páginas» lista la página y marca la abierta');

  /* ---------- Al leer se ve igual ---------- */
  await esperarGuardado(p);
  await p.click('#docModo');await p.waitForTimeout(400);
  const lec=await p.evaluate(function(){
    const pg=document.querySelector('#docPage');
    return {h1:pg.querySelector('h1').textContent,toc:pg.querySelectorAll('.toc li').length,aviso:!!pg.querySelector('.callout.aviso'),
      tabla:pg.querySelectorAll('.tbl-wrap table thead th').length,resumen:!!pg.querySelector('.resumen .callout li'),
      editor:!!pg.querySelector('.ProseMirror'),materia:!!pg.querySelector('.props')};
  });
  r.cumple(lec.h1==='Plan de ventas'&&lec.toc===1&&lec.aviso&&lec.tabla===3&&lec.resumen&&!lec.editor,'«Leer» la dibuja: índice, callout, tabla y resumen',lec);
  r.cumple(!lec.materia,'las propiedades vacías no se muestran al leer');
  await revisar(p,r,'página en modo lectura');
  await p.reload();await listo(p,400);
  r.cumple(await p.evaluate(function(){return !document.querySelector('.ProseMirror')&&!!document.querySelector('#docPage h1')}),'al volver, se abre en el último modo usado');
  await p.keyboard.press('e');await p.waitForTimeout(300);
  r.cumple(await p.evaluate(function(){return !!document.querySelector('.ProseMirror')&&!!document.activeElement.closest('.ed-cuerpo')}),'E pasa a editar con el cursor en el texto');

  /* Modo zen en el documento */
  await p.keyboard.press('Escape');await p.waitForTimeout(100);
  r.cumple(await p.evaluate(function(){return !document.activeElement.closest('.ed-cuerpo')}),'Esc en el editor suelta el foco');
  await p.keyboard.press('z');await p.waitForTimeout(300);
  r.cumple(await p.evaluate(function(){return document.documentElement.classList.contains('zen')}),'Z entra al modo zen en un documento');
  r.cumple(await p.isVisible('.doc-barra')&&!await p.isVisible('#side'),'en el modo zen quedan el texto y la barra de herramientas');
  r.cumple(!await p.$('.zen-bar [data-z="nota"]'),'sin «nota rápida» en la barra zen de un documento');
  await p.keyboard.press('Escape');await p.waitForTimeout(200);
  r.cumple(await p.evaluate(function(){return !document.documentElement.classList.contains('zen')}),'Esc sale del modo zen');
  await revisar(p,r,'página en modo edición');

  /* ---------- Markdown, duplicar y eliminar ---------- */
  await p.click('#docMas');await p.waitForTimeout(150);
  const [md]=await Promise.all([p.waitForEvent('download'),p.click('.menu-i:has-text("Markdown")')]);
  const ruta=await md.path();const texto=fs.readFileSync(ruta,'utf8');
  r.cumple(md.suggestedFilename()==='plan-de-ventas.md'&&/^# Plan de ventas/.test(texto)&&/## Metas del trimestre/.test(texto)&&/\*\*Aviso:\*\*/.test(texto)&&/\| Producto \| Meta \| Responsable \|/.test(texto)&&/## Resumen/.test(texto),
    'se descarga como Markdown con secciones, callout, tabla y resumen',texto.slice(0,300));
  await p.click('#docMas');await p.waitForTimeout(150);
  /* La copia se abre en otro documento.html: se espera una URL distinta de la actual */
  const original=p.url();
  await Promise.all([p.waitForURL(function(u){return u.href.indexOf(base)===0&&/documento/.test(u.href)&&u.href!==original}),p.click('.menu-i:has-text("Duplicar")')]);await listo(p,400);
  r.cumple(/^Copia de Plan de ventas/.test(await p.evaluate(function(){return document.title})),'«Duplicar» crea una copia y la abre');
  await p.click('#docMas');await p.click('.menu-i:has-text("Mover a la papelera")');await p.waitForTimeout(150);
  r.cumple(await p.evaluate(function(){return document.activeElement.getAttribute('data-el')==='no'}),'mover a la papelera pide confirmación con el foco en «Cancelar»');
  await Promise.all([p.waitForURL(/inicio\.html/),p.click('[data-el="si"]')]);await listo(p,300);
  r.cumple(/«Copia de Plan de ventas» se movió a la papelera/.test(await p.textContent('#avisoApp')),'al eliminar, el inicio avisa que está en la papelera y ofrece deshacer');
  r.cumple((await p.$$('#xpLista [data-fila]')).length===1,'el inicio lista los documentos que quedan');
  await Promise.all([p.waitForURL(/documento\.html/),p.click('#avisoApp .btn')]);await listo(p,300);
  r.cumple(/^Copia de Plan de ventas/.test(await p.evaluate(function(){return document.title})),'«Deshacer» la saca de la papelera');
  r.cumple(p.errores.length===0,'sin errores en escritorio',p.errores);
  await cerrar(p);

  /* ---------- Pendientes del día y propiedades, en celular ---------- */
  const c=await pagina(browser,{ancho:390,alto:844,movil:true});
  await c.goto(base+'inicio.html');await listo(c);
  await c.tap('#celNuevo');await c.waitForTimeout(300);
  await revisar(c,r,'ventana Crear en celular');
  await Promise.all([c.waitForURL(/documento/),c.tap('[data-tipo="pendientes"]')]);await listo(c,500);
  const pend=await c.evaluate(function(){return {tareas:document.querySelectorAll('.ed-cuerpo ul.tareas').length,h2:Array.from(document.querySelectorAll('.ed-cuerpo h2')).map(function(h){return h.textContent})}});
  r.cumple(pend.tareas===3&&pend.h2.join()==='Al abrir,Durante el día,Al cerrar','«Pendientes del día» trae sus tres listas de tareas',pend);
  await c.tap('[data-dp="agregar"]');await c.waitForTimeout(100);
  await c.keyboard.type('Sucursal');await c.fill('.dp-fila:nth-child(1) .dp-v','Centro');
  await c.tap('.ed-cuerpo ul.tareas li input');
  await esperarGuardado(c);
  await revisar(c,r,'pendientes del día en celular');
  await c.tap('#docModo');await c.waitForTimeout(300);
  r.cumple(/Centro/.test(await c.textContent('.props'))&&await c.$('li.tarea.hecha'),'al leer, la propiedad y la tarea hecha se muestran');
  await revisar(c,r,'pendientes del día al leer en celular');
  await c.goto(base+'inicio.html');await listo(c);
  await c.tap('#celNuevo');await c.waitForTimeout(200);
  await Promise.all([c.waitForURL(/documento/),c.tap('[data-tipo="notas"]')]);await listo(c,500);
  r.cumple(await c.evaluate(function(){return document.querySelectorAll('.ed-cuerpo > *').length===1&&!document.querySelector('.dp-fila')}),'las notas empiezan como una página en blanco');
  r.cumple(c.errores.length===0,'sin errores en celular',c.errores);
  await cerrar(c);

  /* ---------- Un documento que no existe, y enlaces peligrosos ---------- */
  const s=await pagina(browser);
  await s.goto(base+'documento.html?id=d-noexiste');await listo(s,300);
  r.cumple(/No encontramos este documento/.test(await s.textContent('#docPage')),'un documento que no existe lo explica y ofrece crear otro');
  await s.evaluate(function(){return AT.datos.documentos.guardar({formato:1,tipo:'notas',id:'d-peligro',titulo:'Peligro',contenido:{type:'doc',content:[
    {type:'paragraph',attrs:{id:'b-1'},content:[{type:'text',text:'clic',marks:[{type:'link',attrs:{href:'javascript:alert(1)'}}]}]},
    {type:'tipo-raro',attrs:{id:'b-2'}},{type:'paragraph',attrs:{id:'b-3'},content:[{type:'text',text:'sigue'}]}]}})});
  await s.goto(base+'documento.html?id=d-peligro');await listo(s,400);
  r.cumple(!await s.$('.ed-cuerpo a[href^="javascript"]'),'el editor no acepta enlaces javascript:');
  r.cumple(/sigue/.test(await s.textContent('#docPage')),'un bloque desconocido no impide abrir el documento');
  await cerrar(s);

  /* ---------- El editor en varios tamaños y modos ---------- */
  for(const [ancho,escala,fuente,tema,contraste] of [[390,1.5,'opendyslexic','dark','high'],[1280,1.3,'atkinson','light','high'],[1600,1,'normal','dark','normal']]){
    const v=await pagina(browser,{ancho:ancho,ajustes:{escala:escala,fuente:fuente,tema:tema,contraste:contraste}});
    await v.goto(base+'inicio.html');await listo(v);
    /* nuevo() navega al documento: se espera la página, no la promesa (que se pierde al navegar) */
    await Promise.all([v.waitForURL(/documento/),v.evaluate(function(){AT.crear.nuevo('pendientes');return 1}).catch(function(){return 1})]);await listo(v,500);
    await v.click('.ed-cuerpo h2');await v.keyboard.press('End');await v.keyboard.type(' y una sección de prueba con un título bastante largo para ver si cabe');
    await v.keyboard.press('Enter');await v.keyboard.type('/');await v.waitForTimeout(200);
    await revisar(v,r,'editor '+ancho+'px ×'+escala+' '+fuente+' '+tema+'/'+contraste);
    await v.keyboard.press('Escape');
    await cerrar(v);
  }
});
