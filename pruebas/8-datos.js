/* Hito 2.2: tus datos en IndexedDB (la copia de este dispositivo) y el respaldo: exportas e importas; «Borrar este
   dispositivo» cierra la sesión y, al volver a entrar, todo regresa del servidor. */
'use strict';
const fs=require('fs'),path=require('path'),os=require('os');
const {prueba,pagina,cerrar,listo,revisar,subido,iniciarSesion,DUENO}=require('./lib');

/* Lee directamente de IndexedDB, sin pasar por el código del sitio */
function leerIDB(p,almacen){
  return p.evaluate(function(a){
    return new Promise(function(ok){
      const r=indexedDB.open('onelearn');
      r.onsuccess=function(){
        const db=r.result;
        if(!db.objectStoreNames.contains(a)){ok([]);return}
        const q=db.transaction(a).objectStore(a).getAll();
        q.onsuccess=function(){db.close();ok(q.result)};
      };
      r.onerror=function(){ok(null)};
    });
  },almacen);
}

prueba('Hito 2.2 · Guardado en tu dispositivo',async function({browser,base,r}){
  /* ---------- La base en IndexedDB ---------- */
  const p=await pagina(browser);
  await p.goto(base+'ayuda.html');await listo(p,500);
  r.igual(await p.evaluate(function(){return AT.datos.motor()}),'indexeddb','se usa IndexedDB');
  const almacenes=await p.evaluate(function(){return new Promise(function(ok){var r=indexedDB.open('onelearn');r.onsuccess=function(){var n=[].slice.call(r.result.objectStoreNames).sort();r.result.close();ok(n)}})});
  r.igual(almacenes.join(),'bases,documentos,filas,historial,papelera,plantillas,trozos,versiones','la base «onelearn» tiene sus almacenes');

  /* Una página llega a IndexedDB y otra pestaña se entera */
  const p2=await p.context().newPage();
  await p2.goto(base+'ayuda.html');await listo(p2,400);
  await p.bringToFront();
  await p.evaluate(function(){return AT.datos.documentos.guardar({formato:1,tipo:'notas',id:'d-otra',titulo:'Cambio desde otra pestaña',contenido:{type:'doc',content:[]}})});
  const idb=await leerIDB(p,'documentos');
  r.cumple(idb.some(function(d){return d.id==='d-otra'&&d.editado>'2026-11'}),'una página llega a IndexedDB con su fecha');
  await p2.waitForTimeout(900);
  r.cumple(/Cambio desde otra pestaña/.test(await p2.textContent('#arbol .arb-pags')),'otra pestaña abierta ve la página nueva en su barra lateral');
  await p2.close();

  /* ---------- Tus datos y respaldo ---------- */
  await p.evaluate(function(){
    return Promise.all([
      AT.datos.documentos.guardar({formato:1,tipo:'notas',id:'d-respaldo',titulo:'Página de prueba',contenido:{type:'doc',content:[{type:'paragraph',attrs:{id:'b-1'},content:[{type:'text',text:'Hola'}]}]}})
    ]);
  });
  await p.click('#sideDatos');await p.waitForTimeout(400);
  r.cumple(await p.evaluate(function(){return document.querySelector('dialog.tus-datos').open}),'«Tus datos» abre su ventana');
  const res=await p.textContent('#tdRes');
  r.cumple(/Páginas\s*2/.test(res)&&/Bases de datos\s*0/.test(res)&&!/estudio/.test(res)&&/Espacio usado/.test(res)&&/Disponible/.test(res),'muestra cuántas páginas y bases hay, el espacio usado y el disponible',res);
  r.cumple(/Usas .+ de los .+ que el navegador le reserva/.test(await p.textContent('#tdNotaEsp'))&&await p.isVisible('#tdBar'),'explica qué parte del espacio reservado se usa, con una barra');
  r.cumple(/Todavía no has descargado/.test(await p.textContent('#tdUlt')),'avisa que aún no hay respaldo');
  r.cumple((await p.textContent('#tdProt')).length>10,'explica si el navegador protege los datos');
  await revisar(p,r,'ventana Tus datos en escritorio');
  const [descarga]=await Promise.all([p.waitForEvent('download'),p.click('[data-td="descargar"]')]);
  r.cumple(/^onebook-respaldo-\d{4}-\d\d-\d\d\.json$/.test(descarga.suggestedFilename()),'el respaldo se descarga con nombre y fecha',descarga.suggestedFilename());
  const archivo=path.join(os.tmpdir(),'onelearn-prueba-respaldo.json');
  await descarga.saveAs(archivo);
  const datos=JSON.parse(fs.readFileSync(archivo,'utf8'));
  r.cumple(datos.app==='OneBook'&&datos.formato===1&&datos.documentos.length===2&&!('notas' in datos)&&!('marcadores' in datos)&&!('avance' in datos),
    'el respaldo trae las páginas',{docs:datos.documentos.length,claves:Object.keys(datos)});
  await p.waitForTimeout(200);
  r.cumple(/Listo/.test(await p.textContent('#tdMsg'))&&/hoy/.test(await p.textContent('#tdUlt')),'confirma la descarga y recuerda la fecha');
  await p.keyboard.press('Escape');await p.waitForTimeout(200);
  r.cumple(await p.evaluate(function(){return !document.querySelector('dialog.tus-datos').open&&document.activeElement.id==='sideDatos'}),'Esc cierra la ventana y el foco vuelve a «Tus datos»');
  r.cumple(p.errores.length===0,'sin errores',p.errores);
  await cerrar(p);

  /* Navegador limpio: importar recupera todo */
  const n=await pagina(browser,{ancho:390,alto:844,movil:true});
  await n.goto(base+'ayuda.html');await listo(n);
  await n.evaluate(function(){return AT.datos.documentos.guardar({formato:1,tipo:'notas',id:'d-local',titulo:'Ya estaba aquí',contenido:{type:'doc',content:[]}})});
  await n.tap('#menuBtn');await n.waitForTimeout(300);await n.tap('#sideDatos');await n.waitForTimeout(300);
  await revisar(n,r,'ventana Tus datos en celular');
  await n.setInputFiles('#tdArchivo',archivo);
  await n.waitForFunction(function(){return /Se recuperaron|No había/.test(document.getElementById('tdMsg').textContent)});
  r.cumple(/Se recuperaron 2 páginas\./.test(await n.textContent('#tdMsg')),'importar cuenta lo recuperado',await n.textContent('#tdMsg'));
  const rec=await n.evaluate(function(){return AT.datos.documentos.todos().then(function(x){return {docs:x.map(function(d){return d.id}).sort()}})});
  r.cumple(rec.docs.join()==='d-local,d-otra,d-respaldo','se recuperan las páginas y se conserva lo que ya había',rec);
  /* Importar dos veces no duplica ni pisa */
  await n.setInputFiles('#tdArchivo',archivo);
  await n.waitForFunction(function(){return /No había/.test(document.getElementById('tdMsg').textContent)});
  r.cumple(true,'importar otra vez avisa que no había nada nuevo');
  /* Un archivo que no es respaldo */
  const malo=path.join(os.tmpdir(),'onelearn-prueba-malo.json');
  fs.writeFileSync(malo,'{"hola":1}');
  await n.setInputFiles('#tdArchivo',malo);
  await n.waitForFunction(function(){return /no es un respaldo/.test(document.getElementById('tdMsg').textContent)});
  r.cumple(await n.evaluate(function(){return document.getElementById('tdMsg').classList.contains('err')}),'un archivo que no es respaldo muestra un error');
  fs.writeFileSync(malo,'esto no es json');
  await n.setInputFiles('#tdArchivo',malo);
  await n.waitForFunction(function(){return /no es un respaldo/.test(document.getElementById('tdMsg').textContent)});
  r.cumple(true,'un archivo dañado también');
  /* Un respaldo con datos peligrosos o mal formados */
  const raro=await n.evaluate(function(){
    return AT.datos.importar({app:'OneLearn',formato:1,documentos:[{id:'../x',contenido:{type:'doc'}},{id:'d-ok',titulo:'ok',contenido:{type:'doc',content:[]}},{id:'d-sin'}],notas:[{id:'ram',texto:5},{id:'x y',texto:'a'}],marcadores:'no'});
  });
  r.cumple(raro.documentos===1&&!('notas' in raro),'solo entra lo que tiene forma válida',raro);
  const futuro=await n.evaluate(function(){return AT.datos.importar({app:'OneLearn',formato:9}).then(function(){return 'aceptado'},function(e){return e.message})});
  r.cumple(/más nueva/.test(futuro),'un respaldo de una versión más nueva se rechaza con una explicación',futuro);
  r.cumple(n.errores.length===0,'sin errores en celular',n.errores);
  await cerrar(n);

  /* ---------- Sin IndexedDB, se usa localStorage ---------- */
  const s=await pagina(browser);
  await s.context().addInitScript(function(){try{Object.defineProperty(window,'indexedDB',{value:undefined})}catch(e){}});
  await s.goto(base+'ayuda.html');await listo(s,400);
  r.igual(await s.evaluate(function(){return AT.datos.motor()}),'localstorage','sin IndexedDB se usa localStorage');
  await s.evaluate(function(){return AT.datos.documentos.guardar({formato:1,tipo:'notas',id:'d-ls',titulo:'Sin IndexedDB',contenido:{type:'doc',content:[]}})});
  await s.reload();await listo(s,400);
  r.igual(await s.evaluate(function(){return AT.datos.documentos.leer('d-ls').then(function(d){return d&&d.titulo})}),'Sin IndexedDB','y las páginas se guardan igual');
  r.cumple(s.errores.length===0,'sin errores sin IndexedDB',s.errores);
  await cerrar(s);

  /* La ventana en alto contraste oscuro y letra grande */
  const h=await pagina(browser,{ancho:1280,ajustes:{tema:'dark',contraste:'high',escala:1.5,fuente:'opendyslexic'}});
  await h.goto(base+'inicio.html');await listo(h);
  await h.click('#sideDatos');await h.waitForTimeout(400);
  await revisar(h,r,'Tus datos ×1.5 OpenDyslexic oscuro/alto');
  await cerrar(h);
  fs.rmSync(archivo,{force:true});fs.rmSync(malo,{force:true});

  /* ---------- «Borrar este dispositivo»: se cierra la sesión; en el servidor no se borra nada ---------- */
  const rr=await pagina(browser,{ancho:1280});
  await rr.goto(base+'inicio.html');await listo(rr);
  r.cumple(!(await rr.$('#iniRespaldo')),'el Inicio ya no pide descargar respaldos (el servidor respalda cada día)');
  await rr.evaluate(function(){return AT.datos.documentos.guardar({formato:1,tipo:'notas',id:'d-rec',titulo:'Algo del servidor',contenido:{type:'doc',content:[]}})});
  await subido(rr);
  await rr.click('#sideDatos');await rr.waitForSelector('dialog.tus-datos[open]');
  r.cumple(/Sesión\s*dueno/.test(await rr.textContent('#tdSx'))||/dueno/.test(await rr.textContent('#tdSx')),'«Tus datos» dice con qué cuenta entraste',await rr.textContent('#tdSx'));
  await rr.click('[data-td="borrar"]');await rr.waitForSelector('#tdConf:not([hidden])');
  await revisar(rr,r,'confirmar «Borrar este dispositivo»');
  await Promise.all([rr.waitForURL(/entrar\.html$/),rr.click('[data-td="borrarSi"]')]);await listo(rr);
  const quedan=await rr.evaluate(function(){return new Promise(function(ok){var q=indexedDB.open('onelearn');q.onsuccess=function(){var db=q.result;var t=db.transaction('documentos').objectStore('documentos').count();t.onsuccess=function(){db.close();ok(t.result)}}})});
  r.cumple(quedan===0&&await rr.isVisible('#enLogin'),'borra las páginas de este dispositivo y vuelve a «Iniciar sesión»',quedan);
  await iniciarSesion(rr,base,DUENO.usuario,DUENO.contrasena);
  r.igual(await rr.evaluate(function(){return AT.datos.documentos.leer('d-rec').then(function(d){return d&&d.titulo})}),'Algo del servidor','al volver a entrar, todo regresa del servidor');
  r.cumple(rr.errores.length===0,'sin errores',rr.errores);
  await cerrar(rr);
});
