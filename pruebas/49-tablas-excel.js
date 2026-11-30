/* Las tablas de las bases de datos funcionan como Excel (basedatos.js, «Tabla como Excel»).
   - Tab avanza sin que la tabla regrese a la izquierda: la celda con el foco siempre se ve (también después de guardar
     y volver a dibujar) y no queda bajo la primera columna, que se queda fija. Al final de la fila, Tab sigue en la
     siguiente; Mayús+Tab regresa; al final de la tabla, Tab sale de ella.
   - Enter baja (después de Tab, a la columna donde empezaste); Mayús+Enter sube; en la última fila con algo, Enter
     agrega otra. Las flechas mueven entre celdas (también por las calculadas); Inicio, Fin y Ctrl+flechas.
   - Al llegar con el teclado, escribir reemplaza; F2 edita (← y → mueven el cursor); Esc deshace lo escrito.
   - Listas y fechas: las flechas no cambian su valor; Supr las vacía.
   - Rango con Mayús+flechas, Mayús+clic y arrastrando: suma, promedio y cuenta; Ctrl+C lo copia como Excel; Supr lo
     borra y Ctrl+Z lo regresa; Ctrl+D rellena hacia abajo.
   - Pegar de Excel: reparte las celdas, salta las calculadas, convierte números, fechas y casillas, agrega filas, un
     valor llena un rango y todo se deshace con un Ctrl+Z.
   - La tabla simple del editor también avanza con Tab sin mover la página.
   - Celular (sin columna fija), oscuro y alto contraste con un rango seleccionado. */
'use strict';
const {prueba,pagina,cerrar,listo,revisar}=require('./lib');

const AHORA=Date.now();
const COLS=[
  {id:'c1',nombre:'Concepto',tipo:'texto'},
  {id:'c2',nombre:'Estado',tipo:'seleccion',opciones:['Pendiente','Pagado']},
  {id:'c3',nombre:'Fecha',tipo:'fecha'},
  {id:'c4',nombre:'Cantidad',tipo:'numero'},
  {id:'c5',nombre:'Precio',tipo:'moneda',pie:'suma'},
  {id:'c6',nombre:'Total',tipo:'formula',expr:'{Cantidad} * {Precio}',moneda:true,pie:'suma'},
  {id:'c7',nombre:'Revisado',tipo:'casilla'},
  {id:'c8',nombre:'Proveedor',tipo:'texto'},
  {id:'c9',nombre:'Sucursal',tipo:'texto'},
  {id:'c10',nombre:'Referencia',tipo:'texto'},
  {id:'c11',nombre:'Notas',tipo:'texto'}];
const FILAS=[['Clavos','Pendiente','2026-11-02',10,2.5,false,'Ferremax','Centro','R-1','Caja chica'],
  ['Tornillos','Pagado','2026-11-03',20,1.25,true,'Ferremax','Norte','R-2',''],
  ['Pintura','','2026-11-04',2,180,false,'Colores SA','Centro','R-3','Blanca']];
const RESPALDO={app:'OneBook',formato:1,documentos:[{formato:1,tipo:'notas',id:'d-hoja01',titulo:'Compras de la semana',props:[],creado:AHORA,editado:AHORA,
  contenido:{type:'doc',content:[
    {type:'paragraph',attrs:{id:'b-ho01'},content:[{type:'text',text:'Lo que compramos esta semana.'}]},
    {type:'basedatos',attrs:{id:'b-ho02',base:'bd-hoja01',vista:''}},
    {type:'table',attrs:{id:'b-ho03'},content:[
      {type:'tableRow',content:['Uno','Dos','Tres'].map(function(t){return {type:'tableHeader',content:[{type:'paragraph',content:[{type:'text',text:t}]}]}})},
      {type:'tableRow',content:[1,2,3].map(function(){return {type:'tableCell',content:[{type:'paragraph'}]}})}]}]}}],
  bases:[{id:'bd-hoja01',nombre:'Compras',doc:'d-hoja01',creado:AHORA,editado:AHORA,columnas:COLS,
    vistas:[{id:'v1',nombre:'Tabla',tipo:'tabla',q:'',f:{col:'',op:'contiene',val:''},s:{col:'',dir:1},s2:{col:'',dir:1},ocultas:[]}]}],
  filas:FILAS.map(function(x,i){var v={};COLS.filter(function(c){return c.tipo!=='formula'}).forEach(function(c,j){if(x[j]!==''&&x[j]!==false)v[c.id]=x[j]});
    return {id:'f-ho'+i,base:'bd-hoja01',orden:i,creado:AHORA,editado:AHORA,v:v}})};

/* Lo que interesa del foco: columna, fila, si se ve entera y si no queda bajo la columna fija */
function foco(p){
  return p.evaluate(function(){
    var a=document.activeElement,sc=a&&a.closest('.bd-scroll');
    if(!sc)return {fuera:true,cls:a&&a.className};
    var td=a.closest('td'),r=td.getBoundingClientRect(),s=sc.getBoundingClientRect(),f=sc.querySelector('thead .bd-fija'),fr=f?f.getBoundingClientRect().right:s.left;
    var fija=getComputedStyle(td).position==='sticky';
    return {c:a.getAttribute('data-c')||a.getAttribute('data-calc'),f:a.getAttribute('data-f'),sl:Math.round(sc.scrollLeft),
      ve:r.right<=s.right+1&&(fija||r.left>=fr-1),tag:a.tagName,sel:a.selectionStart!=null&&a.selectionStart!==a.selectionEnd?a.value.slice(a.selectionStart,a.selectionEnd):''};
  });
}
function valor(p,f,c){return p.evaluate(function(x){var r=AT.bases.fila('bd-hoja01',x[0]);return r?r.v[x[1]]:null},[f,c])}
function filas(p){return p.evaluate(function(){return AT.bases.filas('bd-hoja01').map(function(f){return f.v.c1||''})})}
function msg(p){return p.textContent('.bd-msg')}
async function entrar(p,f,c){await p.focus('.bd-tabla [data-f="'+f+'"][data-c="'+c+'"],.bd-tabla [data-f="'+f+'"][data-calc="'+c+'"]');await p.waitForTimeout(50)}

prueba('Tablas como Excel',async function({browser,base,r}){
  const p=await pagina(browser,{ancho:1280,alto:900,reducir:true});
  await p.context().grantPermissions(['clipboard-read','clipboard-write']).catch(function(){});
  await p.goto(base+'inicio.html');await listo(p);
  await p.evaluate(function(d){return AT.datos.importar(d)},RESPALDO);
  await p.goto(base+'documento.html?id=d-hoja01');await listo(p,800);
  await p.waitForSelector('.bd-tabla [data-c="c1"]');

  /* ---------- Tab sin regresar a la izquierda ---------- */
  await entrar(p,'f-ho0','c1');
  let f0=await foco(p);
  r.cumple(f0.c==='c1'&&f0.sel==='Clavos','al llegar con el teclado, la celda queda seleccionada',f0);
  const orden=[];let todoVisible=true,maxSl=0;
  for(let i=0;i<9;i++){
    if(i===3)await p.keyboard.type('12');   /* escribir y seguir: guarda y vuelve a dibujar la tabla */
    await p.keyboard.press('Tab');await p.waitForTimeout(i===3?600:120);
    const x=await foco(p);orden.push(x.c);if(!x.ve)todoVisible=false;maxSl=Math.max(maxSl,x.sl||0);
  }
  r.igual(orden.join(),'c2,c3,c4,c5,c7,c8,c9,c10,c11','Tab pasa por las celdas editables (salta el Total, que se calcula)');
  r.cumple(todoVisible&&maxSl>100,'la tabla se desplaza con el foco: la celda siempre se ve (antes regresaba a la izquierda)',{maxSl});
  r.igual(await valor(p,'f-ho0','c4'),12,'lo escrito antes del Tab se guardó');
  const tras=await foco(p);
  r.cumple(tras.sl>100&&tras.ve,'después de guardar y volver a dibujar, la tabla sigue donde estaba',tras);
  const fija=await p.evaluate(function(){var sc=document.querySelector('.bd-scroll'),td=sc.querySelector('tbody td.bd-fija'),a=sc.querySelector('tbody td.bd-abrir');return Math.abs(td.getBoundingClientRect().left-a.getBoundingClientRect().right)<2&&a.getBoundingClientRect().left>=sc.getBoundingClientRect().left-1});
  r.cumple(fija,'la primera columna se queda fija a la izquierda al desplazarse');
  await p.keyboard.press('Tab');await p.waitForTimeout(120);
  let x=await foco(p);
  r.cumple(x.c==='c1'&&x.f==='f-ho1'&&x.ve,'al final de la fila, Tab sigue en la primera celda de la siguiente',x);
  await p.keyboard.press('Shift+Tab');await p.waitForTimeout(120);
  x=await foco(p);
  r.cumple(x.c==='c11'&&x.f==='f-ho0'&&x.ve,'Mayús+Tab regresa a la última de la fila anterior',x);

  /* ---------- Enter ---------- */
  await entrar(p,'f-ho0','c1');
  await p.keyboard.press('Tab');await p.keyboard.press('Tab');await p.keyboard.press('Enter');await p.waitForTimeout(150);
  x=await foco(p);
  r.cumple(x.c==='c1'&&x.f==='f-ho1','después de avanzar con Tab, Enter baja a la columna donde empezaste',x);
  await p.keyboard.press('Enter');await p.waitForTimeout(100);x=await foco(p);
  r.cumple(x.c==='c1'&&x.f==='f-ho2','Enter baja en la misma columna',x);
  await p.keyboard.press('Shift+Enter');await p.waitForTimeout(100);x=await foco(p);
  r.cumple(x.f==='f-ho1','Mayús+Enter sube',x);
  await entrar(p,'f-ho2','c8');
  await p.keyboard.press('Enter');await p.waitForTimeout(700);
  x=await foco(p);
  r.cumple((await filas(p)).length===4&&x.c==='c8'&&x.f&&x.f.indexOf('f-ho')<0,'en la última fila, Enter agrega otra y sigue en la misma columna',{n:(await filas(p)).length,x});
  await p.keyboard.type('Nuevo proveedor');await p.keyboard.press('Enter');await p.waitForTimeout(700);
  r.cumple(await p.evaluate(function(){return AT.bases.filas('bd-hoja01').some(function(f){return f.v.c8==='Nuevo proveedor'})}),'lo escrito en la fila nueva se guarda');
  /* Quita las filas nuevas para seguir con tres */
  await p.evaluate(function(){var B=AT.bases;return Promise.all(B.filas('bd-hoja01').filter(function(f){return f.id.indexOf('f-ho')<0}).map(function(f){return B.borrarFila(f)}))});
  await p.reload();await listo(p,800);await p.waitForSelector('.bd-tabla [data-c="c1"]');

  /* ---------- Flechas, Inicio, Fin ---------- */
  await entrar(p,'f-ho0','c4');
  await p.keyboard.press('ArrowDown');x=await foco(p);
  r.cumple(x.c==='c4'&&x.f==='f-ho1','↓ baja a la misma columna',x);
  await p.keyboard.press('ArrowRight');await p.keyboard.press('ArrowRight');x=await foco(p);
  r.cumple(x.c==='c6'&&x.tag==='OUTPUT','→ pasa también por las celdas calculadas (para ver o copiar su valor)',x);
  await p.keyboard.press('ArrowLeft');x=await foco(p);
  r.cumple(x.c==='c5'&&x.sel==='$1.25','← regresa y la celda queda seleccionada',x);
  await p.keyboard.press('Home');x=await foco(p);
  r.cumple(x.c==='c1'&&x.f==='f-ho1','Inicio va a la primera celda de la fila',x);
  await p.keyboard.press('End');x=await foco(p);
  r.cumple(x.c==='c11'&&x.ve,'Fin va a la última (y la tabla se desplaza)',x);
  await p.keyboard.press('Control+Home');x=await foco(p);
  r.cumple(x.c==='c1'&&x.f==='f-ho0'&&x.ve,'Ctrl+Inicio va a la primera celda de la tabla',x);
  await p.keyboard.press('Control+ArrowDown');x=await foco(p);
  r.cumple(x.c==='c1'&&x.f==='f-ho2','Ctrl+↓ va a la última fila',x);

  /* ---------- Escribir, F2 y Esc ---------- */
  await entrar(p,'f-ho1','c1');
  await p.keyboard.type('Taquetes');x=await foco(p);
  r.cumple(await p.inputValue('[data-f="f-ho1"][data-c="c1"]')==='Taquetes','escribir reemplaza lo que había (como en Excel)');
  await p.keyboard.press('ArrowRight');x=await foco(p);
  r.cumple(x.c==='c2','mientras escribes, → pasa a la celda siguiente',x);
  await p.waitForTimeout(500);
  r.igual(await valor(p,'f-ho1','c1'),'Taquetes','y lo escrito se guarda');
  await entrar(p,'f-ho1','c1');
  await p.keyboard.press('F2');await p.keyboard.press('ArrowLeft');await p.keyboard.press('ArrowLeft');await p.keyboard.type('X');
  x=await foco(p);x.valor=await p.inputValue('[data-f="f-ho1"][data-c="c1"]');
  r.cumple(x.c==='c1'&&x.valor==='TaquetXes','con F2, ← y → mueven el cursor dentro del texto',x);
  await p.keyboard.press('Escape');await p.waitForTimeout(500);
  r.cumple(await p.inputValue('[data-f="f-ho1"][data-c="c1"]')==='Taquetes'&&await valor(p,'f-ho1','c1')==='Taquetes','Esc deshace lo escrito en la celda');

  /* ---------- Listas y fechas ---------- */
  await entrar(p,'f-ho0','c2');
  await p.keyboard.press('ArrowDown');x=await foco(p);
  r.cumple(x.c==='c2'&&x.f==='f-ho1'&&await valor(p,'f-ho0','c2')==='Pendiente','en una lista, ↓ baja de fila sin cambiar el valor',x);
  await entrar(p,'f-ho2','c2');await p.keyboard.press('ArrowDown');
  r.cumple(await valor(p,'f-ho2','c2')==null&&(await foco(p)).f==='f-ho2','en la orilla, la flecha tampoco cambia el valor');
  await entrar(p,'f-ho2','c3');await p.keyboard.press('Delete');await p.waitForTimeout(400);
  r.cumple(await valor(p,'f-ho2','c3')==null,'Supr vacía una fecha');
  await p.keyboard.press('Control+z');await p.waitForTimeout(400);
  r.igual(await valor(p,'f-ho2','c3'),'2026-11-04','y Ctrl+Z la regresa');

  /* ---------- Rango ---------- */
  await entrar(p,'f-ho0','c4');
  await p.keyboard.press('Shift+ArrowDown');await p.keyboard.press('Shift+ArrowDown');await p.keyboard.press('Shift+ArrowRight');await p.keyboard.press('Shift+ArrowRight');
  r.igual(await p.$$eval('.bd-rango',function(e){return e.length}),9,'Mayús+flechas seleccionan un rango (3 × 3)');
  r.igual(await msg(p),'3 × 3 celdas. Suma: 632.75 · Promedio: 70.31 · Cuenta: 9.','abajo se ven la suma, el promedio y la cuenta (incluye la columna calculada)');
  await p.keyboard.press('Control+c');await p.waitForTimeout(150);
  const copiado=await p.evaluate(function(){return navigator.clipboard.readText().catch(function(){return ''})});
  r.igual(copiado,'12\t$2.50\t$30.00\r\n20\t$1.25\t$25.00\r\n2\t$180.00\t$360.00','Ctrl+C copia el rango como Excel (columnas con tabulador)');
  await revisar(p,r,'tabla con un rango (1280, claro)');
  await p.keyboard.press('Escape');
  r.igual(await p.$$eval('.bd-rango',function(e){return e.length}),0,'Esc quita la selección');
  /* Supr borra el rango; Ctrl+Z lo regresa */
  await entrar(p,'f-ho0','c8');await p.keyboard.press('Shift+ArrowRight');await p.keyboard.press('Shift+ArrowDown');
  await p.keyboard.press('Delete');await p.waitForTimeout(500);
  r.cumple(await valor(p,'f-ho0','c8')==null&&await valor(p,'f-ho1','c9')==null&&/Se borraron 4 celdas/.test(await msg(p)),'Supr borra las celdas del rango');
  await p.keyboard.press('Control+z');await p.waitForTimeout(500);
  r.cumple(await valor(p,'f-ho0','c8')==='Ferremax'&&await valor(p,'f-ho1','c9')==='Norte','Ctrl+Z regresa todo de una vez');
  /* Mayús+clic */
  await entrar(p,'f-ho0','c1');
  await p.click('.bd-tabla [data-f="f-ho2"][data-c="c2"]',{modifiers:['Shift']});
  r.igual(await p.$$eval('.bd-rango',function(e){return e.length}),6,'Mayús+clic selecciona del foco a esa celda');
  /* Arrastrar */
  const a1=await p.$('.bd-tabla [data-f="f-ho0"][data-c="c8"]'),a2=await p.$('.bd-tabla [data-f="f-ho2"][data-c="c9"]');
  const b1=await a1.boundingBox(),b2=await a2.boundingBox();
  await p.mouse.move(b1.x+10,b1.y+10);await p.mouse.down();await p.mouse.move(b1.x+60,b1.y+15,{steps:3});await p.mouse.move(b2.x+10,b2.y+10,{steps:6});await p.mouse.up();
  r.igual(await p.$$eval('.bd-rango',function(e){return e.length}),6,'arrastrar con el puntero selecciona un rango');
  await p.keyboard.press('Escape');

  /* ---------- Ctrl+D ---------- */
  await entrar(p,'f-ho1','c9');await p.keyboard.press('Control+d');await p.waitForTimeout(500);
  r.igual(await valor(p,'f-ho1','c9'),'Centro','Ctrl+D copia la celda de arriba');
  await entrar(p,'f-ho0','c10');await p.keyboard.press('Shift+ArrowDown');await p.keyboard.press('Shift+ArrowDown');
  await p.keyboard.press('Control+d');await p.waitForTimeout(500);
  r.cumple(await valor(p,'f-ho1','c10')==='R-1'&&await valor(p,'f-ho2','c10')==='R-1','con un rango, Ctrl+D rellena hacia abajo con la primera fila');
  await p.keyboard.press('Control+z');await p.waitForTimeout(500);
  r.cumple(await valor(p,'f-ho1','c10')==='R-2'&&await valor(p,'f-ho2','c10')==='R-3','y Ctrl+Z lo deshace');
  await p.keyboard.press('Escape');

  /* ---------- Pegar de Excel ---------- */
  async function pegar(t){
    await p.evaluate(function(t){var dt=new DataTransfer();dt.setData('text/plain',t);document.activeElement.dispatchEvent(new ClipboardEvent('paste',{clipboardData:dt,bubbles:true,cancelable:true}))},t);
    await p.waitForTimeout(700);
  }
  await entrar(p,'f-ho1','c4');
  /* Cantidad, Precio, Total (se calcula: se salta), Revisado; tres filas desde la segunda (agrega una) */
  await pegar('5\t$1,200.50\t999\tSí\r\n7\t3.5\t\tno\r\nabc\t30/11/2026\t\tx\r\n');
  r.cumple(await valor(p,'f-ho1','c4')===5&&await valor(p,'f-ho1','c5')===1200.5&&await valor(p,'f-ho1','c7')===true&&await valor(p,'f-ho2','c4')===7&&await valor(p,'f-ho2','c5')===3.5&&!(await valor(p,'f-ho2','c7')),
    'pegar de Excel reparte las celdas: números con signo y comas, y casillas (Sí / no)');
  const nuevas=await p.evaluate(function(){return AT.bases.filas('bd-hoja01').filter(function(f){return f.id.indexOf('f-ho')<0}).map(function(f){return f.v})});
  r.cumple(nuevas.length===1&&nuevas[0].c4===undefined&&nuevas[0].c5===undefined&&nuevas[0].c7===true,'si faltan filas, se agregan; lo que no es número no se pega en una columna de números',nuevas);
  r.cumple(/Se pegaron \d+ celdas y se agregaron 1 fila\. \d+ no se pegaron/.test(await msg(p))||/Se pegaron \d+ celdas y se agregaron 1 fila\. \d+ no se pegó/.test(await msg(p)),'dice cuántas celdas se pegaron, cuántas filas se agregaron y cuántas no',await msg(p));
  r.cumple(await p.$$eval('.bd-rango',function(e){return e.length})>=9,'lo pegado queda seleccionado');
  await p.keyboard.press('Control+z');await p.waitForTimeout(600);
  r.cumple((await filas(p)).length===3&&await valor(p,'f-ho1','c4')===20&&await valor(p,'f-ho1','c7')===true&&await valor(p,'f-ho1','c5')===1.25,'Ctrl+Z deshace todo lo pegado (y quita la fila agregada)');
  await p.keyboard.press('Escape');
  await entrar(p,'f-ho0','c3');await pegar('15/12/2026\r\n');
  r.igual(await valor(p,'f-ho0','c3'),'2026-12-15','una fecha de Excel (día/mes/año) se pega en una columna de fecha');
  await entrar(p,'f-ho0','c1');await p.keyboard.press('Shift+ArrowDown');await p.keyboard.press('Shift+ArrowDown');
  await pegar('Revisar\r\n');
  r.cumple(await valor(p,'f-ho0','c1')==='Revisar'&&await valor(p,'f-ho2','c1')==='Revisar','un solo valor pegado en un rango lo llena');
  await p.keyboard.press('Escape');
  await entrar(p,'f-ho0','c6');await pegar('77');
  r.cumple(/se calcula sola/.test(await msg(p)),'en una celda calculada no se pega (y lo dice)');
  r.cumple(p.errores.length===0,'sin errores',p.errores);

  /* ---------- La tabla simple del editor ---------- */
  await p.click('.ed-cuerpo td p');await p.waitForTimeout(100);
  const sx0=await p.evaluate(function(){return window.scrollX});
  await p.keyboard.press('Tab');await p.keyboard.press('Tab');
  const simple=await p.evaluate(function(){var s=getSelection(),n=s.anchorNode;var td=n&&(n.nodeType===1?n:n.parentElement).closest('td,th');return {i:td?[].indexOf.call(td.parentElement.children,td):-1,sx:window.scrollX}});
  r.cumple(simple.i===2&&simple.sx===sx0,'en la tabla simple, Tab pasa de celda en celda sin mover la página',simple);

  await cerrar(p);

  /* ---------- Celular: sin columna fija, Tab sigue mostrando la celda ---------- */
  const c=await pagina(browser,{ancho:390,alto:844,reducir:true});
  await c.goto(base+'inicio.html');await listo(c);
  await c.evaluate(function(d){return AT.datos.importar(d)},RESPALDO);
  await c.goto(base+'documento.html?id=d-hoja01');await listo(c,800);await c.waitForSelector('.bd-tabla [data-c="c1"]');
  r.cumple(await c.evaluate(function(){return getComputedStyle(document.querySelector('.bd-tabla tbody td.bd-fija')).position!=='sticky'}),'en el celular la primera columna no se queda fija (no hay espacio)');
  await c.focus('.bd-tabla [data-f="f-ho0"][data-c="c1"]');
  let ok=true;for(let i=0;i<6;i++){await c.keyboard.press('Tab');await c.waitForTimeout(80);const y=await foco(c);if(!y.ve)ok=false}
  r.cumple(ok,'en el celular, Tab también lleva la tabla a la celda');
  await revisar(c,r,'tabla en el celular');
  await cerrar(c);

  /* ---------- Variantes con un rango seleccionado ---------- */
  for(const [et,aj] of [['oscuro',{tema:'dark'}],['alto contraste',{contraste:'high'}],['oscuro y alto contraste',{tema:'dark',contraste:'high'}]]){
    const v=await pagina(browser,{ancho:1280,alto:900,reducir:true,ajustes:aj});
    await v.goto(base+'inicio.html');await listo(v);
    await v.evaluate(function(d){return AT.datos.importar(d)},RESPALDO);
    await v.goto(base+'documento.html?id=d-hoja01');await listo(v,800);await v.waitForSelector('.bd-tabla [data-c="c1"]');
    await v.focus('.bd-tabla [data-f="f-ho0"][data-c="c1"]');
    await v.keyboard.press('Shift+ArrowDown');await v.keyboard.press('Shift+ArrowRight');await v.keyboard.press('Shift+ArrowRight');
    await v.evaluate(function(){document.querySelector('.bd-scroll').scrollLeft=200});
    await revisar(v,r,'tabla con un rango ('+et+')');
    await cerrar(v);
  }
});
