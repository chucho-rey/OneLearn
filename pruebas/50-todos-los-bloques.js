/* Todos los bloques, uno por uno, como lo haría una persona (editor.js y los archivos que agregan bloques).
   - En un espacio con todos los módulos, cada opción del menú «/» se busca por su nombre, se elige con Enter y entra a
     la página sin errores ni ventanas que se queden abiertas; el menú siempre se cierra.
   - La página con todos los bloques se guarda sola; al recargar están todos, en el mismo orden.
   - Al leer, en Markdown, al imprimir (imprimir.html) y con contraste y desbordes revisados (claro, oscuro y alto
     contraste; escritorio y celular), nada falla.
   Si alguien agrega un bloque nuevo al menú «/», esta prueba lo recorre sin cambiarla. */
'use strict';
const fs=require('fs');
const {prueba,pagina,cerrar,listo,revisar}=require('./lib');
const PERFIL={perfil:'negocio',modulos:['negocio','rh'],nombre:'Ana',negocio:{nombre:'Ferretería de prueba',giro:'tienda',telefono:''},creado:'2026-01-01',migrado:true};

/* Lo de arriba de la página (sin los párrafos vacíos que quedan entre bloques) */
function tipos(p){
  return p.evaluate(function(){return (AT.editorActual.tiptap.getJSON().content||[]).filter(function(n){return !(n.type==='paragraph'&&!n.content)}).map(function(n){return n.type})});
}
/* El cursor en un párrafo nuevo al final de la página */
function alFinal(p){
  return p.evaluate(function(){
    var e=AT.editorActual.tiptap,fin=e.state.doc.content.size;
    e.chain().insertContentAt(fin,{type:'paragraph'}).setTextSelection(fin+1).focus().run();
  });
}

prueba('Todos los bloques',async function({browser,base,r}){
  const p=await pagina(browser,{ancho:1280,alto:900,reducir:true,perfil:PERFIL});
  await p.goto(base+'inicio.html');await listo(p);
  await Promise.all([p.waitForURL(/documento\.html\?id=/),p.evaluate(function(){return AT.crear.nuevo('notas')})]);await listo(p,700);
  await p.waitForFunction(function(){return AT.editorActual&&AT.editorActual.tiptap});
  await p.fill('#docTitulo','Todos los bloques');
  const items=await p.evaluate(function(){
    return AT.editorInsertar.filter(function(it){return !it.modulo||AT.perfil.tiene(it.modulo)}).map(function(it){return {k:it.k,t:it.t}});
  });
  r.cumple(items.length>=30,'el menú «/» tiene todos los bloques del espacio (con negocio y recursos humanos)',items.length);

  const fallan=[],menuMal=[],sinCambio=[];
  for(const it of items){
    await alFinal(p);await p.waitForTimeout(80);
    const antes=JSON.stringify(await p.evaluate(function(){return AT.editorActual.tiptap.getJSON()}));
    const err0=p.errores.length;
    await p.keyboard.type('/'+it.k);
    try{await p.waitForSelector('.menu-barra .menu-i',{timeout:5000})}catch(e){menuMal.push(it.k+' (no abrió el menú)');await p.keyboard.press('Escape');continue}
    const primero=await p.evaluate(function(){var b=document.querySelector('.menu-barra .menu-i.activo')||document.querySelector('.menu-barra .menu-i');return b&&b.textContent});
    if(!primero||primero.indexOf(it.t)<0){menuMal.push(it.k+' → '+primero)}
    /* Lo que pide algo antes de entrar se completa como lo haría una persona */
    if(it.k==='imagen'){
      const png=Buffer.from(await p.evaluate(function(){var c=document.createElement('canvas');c.width=40;c.height=30;var x=c.getContext('2d');x.fillStyle='#0e7c7b';x.fillRect(0,0,40,30);return c.toDataURL('image/png').split(',')[1]}),'base64');
      const [fc]=await Promise.all([p.waitForEvent('filechooser'),p.keyboard.press('Enter')]);
      await fc.setFiles({name:'punto.png',mimeType:'image/png',buffer:png});
      await p.waitForSelector('.ed-fig img');
    }else await p.keyboard.press('Enter');
    await p.waitForTimeout(450);
    if(it.k==='notaPie'){await p.fill('.pz-form textarea','Una aclaración al pie.');await p.click('.pz-form [type="submit"]');await p.waitForTimeout(300)}
    if(it.k==='refCruzada'){await p.waitForSelector('.menu .menu-i');await p.keyboard.press('Enter');await p.waitForTimeout(300)}
    /* Lo que abre una ventana al insertarse (elegir algo) se cierra con Esc */
    for(let i=0;i<3;i++){
      const abierto=await p.evaluate(function(){return !!document.querySelector('dialog[open]')||!!document.querySelector('.menu')});
      if(!abierto)break;
      await p.keyboard.press('Escape');await p.waitForTimeout(200);
    }
    const despues=JSON.stringify(await p.evaluate(function(){return AT.editorActual.tiptap.getJSON()}));
    if(despues===antes&&it.k!=='texto')sinCambio.push(it.k);
    if(p.errores.length>err0)fallan.push(it.k+': '+p.errores.slice(err0).join(' | '));
  }
  r.igual(menuMal.join(' · '),'','cada bloque se encuentra en «/» por su nombre y sale primero');
  r.igual(fallan.join(' · '),'','ningún bloque da errores al insertarse');
  r.igual(sinCambio.join(', '),'','cada bloque cambia la página al insertarse');
  r.cumple(await p.evaluate(function(){return !document.querySelector('dialog[open]')&&!document.querySelector('.menu')}),'no queda ninguna ventana ni menú abierto');

  /* ---------- Se guarda y sigue igual al recargar ---------- */
  await p.waitForFunction(function(){return document.getElementById('docEstado').textContent==='Guardado'},null,{timeout:10000});
  const enEditor=await tipos(p);
  await p.waitForTimeout(800);
  await p.reload();await listo(p,1500);
  await p.waitForFunction(function(){return AT.editorActual&&AT.editorActual.tiptap});
  const recargado=await tipos(p);
  r.igual(recargado.join(),enEditor.join(),'al recargar están todos los bloques, en el mismo orden');
  r.cumple(recargado.length>=items.length-3,'la página guarda los bloques de todas las opciones del menú (las notas al pie y las referencias van dentro del texto)',{bloques:recargado.length,opciones:items.length});
  await revisar(p,r,'todos los bloques al editar (1280, claro)');

  /* ---------- Al leer ---------- */
  await p.click('#docModo');await p.waitForTimeout(1200);
  r.cumple(await p.evaluate(function(){return !document.documentElement.classList.contains('doc-editando')}),'la página cambia a leer');
  await revisar(p,r,'todos los bloques al leer (1280, claro)');
  /* ---------- Markdown ---------- */
  await p.click('#docMas');await p.waitForSelector('.menu .menu-i');
  const [descarga]=await Promise.all([p.waitForEvent('download'),p.click('.menu .menu-i:has-text("Descargar como Markdown")')]);
  const md=fs.readFileSync(await descarga.path(),'utf8');
  r.cumple(/^# Todos los bloques/m.test(md)&&md.length>500,'el Markdown sale con el título y el contenido',md.length);
  r.cumple(p.errores.length===0,'sin errores al editar, guardar, leer ni exportar',p.errores.slice(0,5));
  await cerrar(p);

  /* ---------- Variantes (oscuro, alto contraste y celular): la página con todos los bloques, editar e imprimir ---------- */
  for(const [et,aj,ancho] of [['oscuro',{tema:'dark'},1280],['alto contraste',{contraste:'high'},1280],['oscuro y alto contraste en el celular',{tema:'dark',contraste:'high'},390]]){
    const v=await pagina(browser,{ancho:ancho,alto:900,reducir:true,perfil:PERFIL,ajustes:aj});
    await v.goto(base+'inicio.html');await listo(v);
    await Promise.all([v.waitForURL(/documento\.html\?id=/),v.evaluate(function(){return AT.crear.nuevo('notas')})]);await listo(v,700);
    await v.waitForFunction(function(){return AT.editorActual&&AT.editorActual.tiptap});
    /* Todos los bloques de una vez, con la misma lista del menú */
    await v.evaluate(function(){
      var l=AT.editorInsertar.filter(function(it){return !it.modulo||AT.perfil.tiene(it.modulo)});
      l.forEach(function(it){
        if(it.k==='citar')return;
        var e=AT.editorActual.tiptap,fin=e.state.doc.content.size;
        e.chain().insertContentAt(fin,{type:'paragraph'}).setTextSelection(fin+1).run();
        it.f(e.chain().focus()).run();
      });
    });
    await v.waitForTimeout(1500);
    for(let i=0;i<3;i++){if(!(await v.evaluate(function(){return !!document.querySelector('dialog[open]')})))break;await v.keyboard.press('Escape');await v.waitForTimeout(200)}
    await revisar(v,r,'todos los bloques al editar ('+et+')');
    const did=new URL(v.url()).searchParams.get('id');
    await v.waitForFunction(function(){return document.getElementById('docEstado').textContent==='Guardado'},null,{timeout:10000});
    await v.waitForTimeout(600);
    await v.goto(base+'imprimir.html?id='+did);await v.waitForSelector('body[data-listo]',{timeout:30000});
    r.cumple(await v.evaluate(function(){return document.querySelectorAll('.pagedjs_page, .papel').length>0}),'la vista para imprimir se arma ('+et+')');
    r.cumple(v.errores.length===0,'sin errores al editar ni imprimir ('+et+')',v.errores.slice(0,5));
    await cerrar(v);
  }
});
