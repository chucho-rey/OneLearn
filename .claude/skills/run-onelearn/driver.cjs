/* Driver de OneBook para agentes: arranca el servidor de verdad (servidor/servidor.js, con una carpeta de datos
   nueva que se borra al terminar), abre Chromium sin ventana y ejecuta comandos leídos de stdin, uno por línea:
     espacio [nombre]         crea la empresa en el servidor (negocio y recursos humanos; la dueña es Lupita Hernández,
                              usuario «dueno») y entra con su cuenta; sin él, la app manda a «Crea tu empresa»
     goto <ruta>              abre una página del sitio (inicio.html, documento.html?id=…, ayuda.html, entrar.html…)
     size <ancho> <alto>      cambia el tamaño de la ventana (390 844 = celular)
     click <selector>         clic
     fill <selector> <texto>  escribe en un campo
     press <tecla>            pulsa una tecla (Enter, Control+k…)
     text <selector>          imprime el texto del elemento
     eval <expresión>         evalúa JavaScript en la página e imprime el resultado (ej. AT.perfil.actual().modulos)
     shot <nombre>            captura de lo que se ve en la ventana: <salida>/<nombre>.png
     shotel <nombre> <sel>    captura de un solo elemento (ej. #iniNegocio)
     shotfull <nombre>        captura de la página completa
     wait <ms>                espera
     errors                   imprime los errores de la consola acumulados
   Uso: node driver.cjs [carpeta-de-capturas] < comandos.txt   (con NODE_PATH apuntando a playwright) */
'use strict';
const fs=require('fs'),path=require('path'),os=require('os'),readline=require('readline'),{fork}=require('child_process');
const {chromium}=require('playwright');
const RAIZ=path.resolve(__dirname,'../../..'),SAL=path.resolve(process.argv[2]||'/tmp/onebook-capturas');
const USUARIO='dueno',CONTRASENA='contrasena-del-driver';
fs.mkdirSync(SAL,{recursive:true});
const datos=fs.mkdtempSync(path.join(os.tmpdir(),'onebook-driver-'));
const srv=fork(path.join(RAIZ,'servidor','servidor.js'),['--http','--puerto','0','--datos',datos,'--sin-respaldos'],{silent:true});
srv.stderr.on('data',function(d){process.stderr.write('[servidor] '+d)});
srv.stdout.resume();
function terminar(){try{srv.kill()}catch(e){}try{fs.rmSync(datos,{recursive:true,force:true})}catch(e){}}
srv.on('message',async function(m){
  if(!m||!m.listo)return;
  const base='http://127.0.0.1:'+m.puerto+'/';
  console.log('servidor en '+base);
  const b=await chromium.launch(),ctx=await b.newContext({viewport:{width:1280,height:900}}),p=await ctx.newPage();
  const errores=[];p.on('pageerror',e=>errores.push(e.message));p.on('console',m=>{if(m.type()==='error'&&!/Failed to load resource/.test(m.text()))errores.push(m.text())});
  const rl=readline.createInterface({input:process.stdin});
  for await (const linea of rl){
    const l=linea.trim();if(!l||l[0]==='#')continue;
    const [c,...a]=l.split(' '),resto=a.join(' ');
    try{
      if(c==='espacio'){
        const t=new Date().toISOString(),nombre=resto||'Mi negocio';
        const pf={perfil:'negocio',modulos:['negocio','rh'],nombre:'Lupita Hernández',negocio:{nombre:nombre,giro:'tienda',telefono:''},creado:t.slice(0,10)};
        const emp={formato:1,id:'e-driver01',nombre:nombre,giro:'tienda',telefono:'',rfc:'',creado:t,cambio:t,
          personas:[{id:'u-duena01',nombre:'Lupita Hernández',correo:'',rol:'propietario',deptos:{},creado:t,cambio:t}],departamentos:[],
          salas:[{id:'sa-general',tipo:'general',nombre:'General',color:'gris',acceso:{deptos:{},personas:{}},creado:t,cambio:t}]};
        const r=await fetch(base+'api/arranque',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({empresa:emp,perfil:pf,usuario:USUARIO,contrasena:CONTRASENA})});
        if(!r.ok)throw new Error('el servidor no creó la empresa: '+(await r.text()));
        /* Entra como lo haría una persona: «Iniciar sesión» y la primera carga, que trae todo y recarga */
        await p.goto(base+'entrar.html');await p.waitForSelector('#enLogin:not([hidden])');
        await p.fill('#enUsuario',USUARIO);await p.fill('#enContrasena',CONTRASENA);await p.click('#enEntrar');
        await p.waitForURL(/inicio\.html/);
        await p.waitForFunction(function(){try{var c=JSON.parse(localStorage.getItem('aprende-tecnologia:servidor'));return c&&!c.inicial&&document.readyState==='complete'&&!document.getElementById('sxCarga')}catch(e){return false}},null,{timeout:15000});
        await p.waitForTimeout(500);
        console.log('espacio listo: '+nombre+' (usuario '+USUARIO+')');
      }
      else if(c==='goto'){await p.goto(base+resto);await p.waitForLoadState('load');await p.evaluate(()=>document.fonts.ready);await p.waitForTimeout(300)}
      else if(c==='size')await p.setViewportSize({width:+a[0],height:+a[1]});
      else if(c==='click')await p.click(resto);
      else if(c==='fill')await p.fill(a[0],a.slice(1).join(' '));
      else if(c==='press')await p.keyboard.press(resto);
      else if(c==='text')console.log((await p.textContent(resto)||'').trim());
      else if(c==='eval')console.log(JSON.stringify(await p.evaluate(resto)));
      else if(c==='shot'||c==='shotfull'){const f=path.join(SAL,resto+'.png');await p.screenshot({path:f,fullPage:c==='shotfull'});console.log('captura '+f)}
      else if(c==='shotel'){const f=path.join(SAL,a[0]+'.png'),el=p.locator(a.slice(1).join(' ')).first();await el.scrollIntoViewIfNeeded();await el.screenshot({path:f});console.log('captura '+f)}
      else if(c==='wait')await p.waitForTimeout(+resto);
      else if(c==='errors')console.log(errores.length?errores.join('\n'):'sin errores');
      else console.log('comando desconocido: '+c);
    }catch(e){console.log('ERROR en «'+l+'»: '+String(e.message).split('\n')[0])}
  }
  await b.close();terminar();
});
srv.on('exit',function(c){if(c)console.log('el servidor terminó ('+c+')')});
process.on('SIGINT',function(){terminar();process.exit(1)});
