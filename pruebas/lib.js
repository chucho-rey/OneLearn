/* Utilidades compartidas por las pruebas de OneBook.
   OneBook necesita su servidor (servidor/servidor.js: cuentas, sesiones y permisos). Cada prueba levanta una dirección
   fija (http://127.0.0.1:<puerto>/) que reparte las peticiones entre servidores de verdad: cada página que abre
   pagina() tiene el suyo, con su carpeta de datos nueva (así quedan aisladas, como antes cada navegador), salvo que
   comparta el de otra página (opción servidor). Una cookie «prueba» dice a qué servidor va cada navegador.
   - prueba(nombre, fn): arranca la dirección y el navegador, ejecuta fn({browser, base, r}) y sale con código 1 si
     alguna comprobación falló.
   - pagina(browser, opciones): abre una página nueva con tamaño, ajustes de lectura y datos guardados. Por omisión, su
     servidor ya tiene la empresa (creada con /api/arranque a partir del perfil) y la página entra con la sesión de su
     propietario (usuario «dueno»).
   - entrarComo(p, base, personaId): crea (si falta) la cuenta de esa persona y entra con ella en esa página, como
     lo haría al iniciar sesión (se borra el dispositivo y se trae lo que puede ver).
   - subido(p): espera a que lo pendiente de la página llegue al servidor.
   - revisar(p, r, etiqueta): comprueba que la página no se desborde, no tenga errores y cumpla el contraste.
   Variables de entorno: DETALLE=1 muestra también las comprobaciones que pasan. */
'use strict';
const http=require('http'),fs=require('fs'),path=require('path'),os=require('os');
const {fork}=require('child_process');
const {chromium}=require('playwright');

const RAIZ=path.resolve(__dirname,'..');
const SERVIDOR=path.join(RAIZ,'servidor','servidor.js');
/* La cuenta del propietario de la empresa de cada prueba (su id cambia con cada servidor: son personas distintas) */
const DUENO={usuario:'dueno',contrasena:'contrasena-de-prueba'};
const CONTRASENA='contrasena-de-prueba';
const PERFIL={perfil:'negocio',modulos:['negocio'],nombre:'',negocio:{nombre:'',giro:'otro',telefono:''},creado:'2026-01-01',migrado:true};

/* ---------- Los servidores de la prueba ---------- */
const servidores=[];
let BASE='',proxy=null,ultimo=null,contador=0;
function lanzar(s){
  const proc=fork(SERVIDOR,['--http','--puerto','0','--datos',s.datos,'--sin-respaldos','--nombre','Prueba'],{silent:true});
  s.proc=proc;s.vivo=false;
  proc.stdout.on('data',function(d){s.salida+=d});
  proc.stderr.on('data',function(d){s.salida+=d;process.stdout.write('  [servidor '+s.n+'] '+d)});
  return new Promise(function(ok,no){
    proc.on('message',function(m){if(m&&m.listo){s.puerto=m.puerto;s.vivo=true;ok(s)}});
    proc.on('exit',function(c){if(s.proc===proc)s.vivo=false;no(new Error('el servidor terminó ('+c+'): '+s.salida.slice(-300)))});
  });
}
function nuevoServidor(){
  const datos=fs.mkdtempSync(path.join(os.tmpdir(),'onebook-prueba-'));
  const s={n:servidores.length,proc:null,datos:datos,puerto:0,vivo:false,empresa:false,salida:''};
  servidores.push(s);
  return lanzar(s);
}
/* Detiene el servidor de una página y lo vuelve a arrancar con la misma carpeta de datos (la dirección de la prueba
   no cambia). entre(s): lo que se hace mientras está detenido */
async function reiniciar(p,entre){
  const s=p.servidorPrueba||p;
  await new Promise(function(ok){s.proc.once('exit',function(){ok()});s.proc.kill()});
  s.vivo=false;
  if(entre)await entre(s);
  return lanzar(s);
}
async function detenerServidores(){
  await Promise.all(servidores.map(function(s){
    return new Promise(function(ok){
      if(!s.vivo){ok();return}
      s.proc.once('exit',function(){ok()});s.proc.kill();
    }).then(function(){try{fs.rmSync(s.datos,{recursive:true,force:true})}catch(e){}});
  }));
  servidores.length=0;
}
/* La dirección fija: cada petición va al servidor de su navegador (cookie «prueba»); sin ella, al último */
function repartidor(){
  return new Promise(function(listo){
    const px=http.createServer(function(req,res){
      const m=/(?:^|;\s*)prueba=(\d+)/.exec(req.headers.cookie||'');
      const s=m&&servidores[+m[1]]||ultimo;
      if(!s||!s.vivo){res.writeHead(502,{'Content-Type':'text/plain'});res.end('sin servidor');return}
      const q=http.request({host:'127.0.0.1',port:s.puerto,path:req.url,method:req.method,headers:req.headers},function(r){
        res.writeHead(r.statusCode,r.headers);r.pipe(res);
      });
      q.on('error',function(){try{if(!res.headersSent)res.writeHead(502);res.end()}catch(e){}});
      res.on('close',function(){q.destroy()});
      req.pipe(q);
    });
    px.listen(0,'127.0.0.1',function(){listo(px)});
  });
}
/* Una llamada directa al servidor s (sin navegador): {status, json, cookie} */
function api(s,metodo,ruta,cuerpo,cookie){
  return new Promise(function(ok,no){
    const txt=cuerpo?JSON.stringify(cuerpo):'';
    const q=http.request({host:'127.0.0.1',port:s.puerto,path:'/api/'+ruta,method:metodo,headers:Object.assign({'Content-Type':'application/json','Content-Length':Buffer.byteLength(txt)},cookie?{Cookie:'onebook_sesion='+cookie}:{})},function(r){
      let t='';r.setEncoding('utf8');r.on('data',function(d){t+=d});
      r.on('end',function(){
        let j=null;try{j=JSON.parse(t)}catch(e){}
        const sc=[].concat(r.headers['set-cookie']||[]).map(function(c){return /^onebook_sesion=([^;]*)/.exec(c)}).filter(Boolean)[0];
        ok({status:r.statusCode,json:j,cookie:sc?sc[1]:''});
      });
    });
    q.on('error',no);q.end(txt);
  });
}
/* La empresa de la prueba a partir del perfil: el propietario (DUENO, con id u-dueno-<servidor>) y la sala General */
function empresaDe(pf,pid){
  const t='2026-01-01T12:00:00.000Z',n=pf.negocio||{};
  return {formato:1,id:'e-prueba-'+pid.slice(8),nombre:n.nombre||'',giro:n.giro||'',telefono:n.telefono||'',rfc:'',creado:t,cambio:t,
    personas:[{id:pid,nombre:pf.nombre||'',correo:'',rol:'propietario',deptos:{},creado:t,cambio:t}],departamentos:[],
    salas:[{id:'sa-general',tipo:'general',nombre:'General',color:'gris',acceso:{deptos:{},personas:{}},creado:t,cambio:t}]};
}
async function sesionDe(s,usuario,contrasena){
  const r=await api(s,'POST','sesion',{usuario:usuario,contrasena:contrasena});
  if(r.status!==200)throw new Error('no se pudo iniciar sesión como '+usuario+': '+JSON.stringify(r.json));
  return r;
}
async function sembrar(s,pf){
  const r=await api(s,'POST','arranque',{empresa:empresaDe(pf,'u-dueno-'+s.n),perfil:pf,usuario:DUENO.usuario,contrasena:DUENO.contrasena});
  if(r.status!==200)throw new Error('no se pudo crear la empresa de prueba: '+JSON.stringify(r.json));
  /* Una sesión aparte del propietario, para las llamadas directas de las pruebas (la del navegador puede cerrarse) */
  s.empresa=true;s.dueno=(await sesionDe(s,DUENO.usuario,DUENO.contrasena)).cookie;
  return r;
}

class Registro{
  constructor(nombre){this.nombre=nombre;this.pasan=0;this.fallan=0}
  cumple(cond,msg,detalle){
    if(cond){this.pasan++;if(process.env.DETALLE)console.log('  ✓ '+msg)}
    else{this.fallan++;console.log('  ✗ '+msg+(detalle!==undefined?' → '+JSON.stringify(detalle):''))}
    return !!cond;
  }
  igual(valor,esperado,msg){return this.cumple(valor===esperado,msg,{obtenido:valor,esperado:esperado})}
}

async function prueba(nombre,fn){
  proxy=await repartidor();
  BASE='http://127.0.0.1:'+proxy.address().port+'/';
  const browser=await chromium.launch();
  const r=new Registro(nombre);
  const t0=Date.now();
  console.log('■ '+nombre);
  try{await fn({browser:browser,base:BASE,r:r})}
  catch(e){r.cumple(false,'la prueba terminó con una excepción',String(e&&e.message||e).split('\n')[0])}
  finally{await browser.close();await detenerServidores();proxy.close()}
  console.log((r.fallan?'✗ ':'✓ ')+nombre+': '+r.pasan+' comprobaciones bien, '+r.fallan+' mal ('+Math.round((Date.now()-t0)/1000)+' s)');
  process.exitCode=r.fallan?1:0;
}

/* Abre una página nueva.
   opciones: ancho, alto, ajustes (se fijan en cada carga), local (claves de localStorage, solo la primera
   carga), movil, ua (el navegador que dice ser), reducir (movimiento reducido), contraste ('more' simula que el
   sistema pide contraste),
   perfil (la empresa: por omisión un negocio con el módulo de negocio; false, un servidor sin empresa, que lleva a
   «Crea tu empresa»; o un objeto de perfil), servidor (otra página: usa su servidor en lugar de uno nuevo; entra con
   la cuenta del propietario, o con usuario y contrasena, y trae lo que ya hay en el servidor). */
async function pagina(browser,o){
  o=o||{};
  const ctx=await browser.newContext(Object.assign({
    viewport:{width:o.ancho||1280,height:o.alto||900},
    reducedMotion:o.reducir?'reduce':'no-preference'
  },o.contraste?{contrast:o.contraste}:{},o.movil?{isMobile:true,hasTouch:true}:{},o.ua?{userAgent:o.ua}:{}));
  const s=o.servidor?o.servidor.servidorPrueba:await nuevoServidor();
  const compartido=!!o.servidor;
  ultimo=s;
  await ctx.addCookies([{name:'prueba',value:String(s.n),url:BASE}]);
  if(o.ajustes)await ctx.addInitScript(function(a){try{localStorage.setItem('aprende-tecnologia:ajustes',JSON.stringify(a))}catch(e){}},o.ajustes);
  /* La empresa y la sesión: lo que dejaría «Crea tu empresa» o «Iniciar sesión» en este dispositivo */
  const semilla={};
  let ses=null;
  if(o.perfil!==false&&(!compartido||s.empresa||o.perfil)){
    if(!s.empresa)ses=await sembrar(s,o.perfil||PERFIL);
    else ses=await sesionDe(s,o.usuario||DUENO.usuario,o.contrasena||DUENO.contrasena);
    await ctx.addCookies([{name:'onebook_sesion',value:ses.cookie,url:BASE,httpOnly:true,sameSite:'Strict'}]);
    const est=(await api(s,'GET','cambios?desde=0',null,ses.cookie)).json;
    const ls={};est.cambios.forEach(function(c){if(c.a==='ls'&&c.d!=null)ls[c.id]=c.d});
    const yo=ses.json.persona;
    semilla['aprende-tecnologia:sesion']=JSON.stringify({persona:{id:yo.id,nombre:yo.nombre||'',rol:yo.rol||''},usuario:ses.json.usuario,servidor:est.id,desde:'2026-01-01T12:00:00.000Z'});
    /* En un servidor nuevo ya está todo aquí; en uno compartido, la sincronización trae lo demás */
    semilla['aprende-tecnologia:servidor']=JSON.stringify({dispositivo:'dv-prueba'+(++contador),nombre:'Prueba',servidor:est.id,seq:compartido?0:est.seq,marca:compartido?'':est.marca});
    semilla['aprende-tecnologia:yo']=JSON.stringify({id:yo.id,nombre:yo.nombre||'',correo:'',creado:'2026-01-01T12:00:00.000Z'});
    if(ls.empresa)semilla['aprende-tecnologia:empresa']=ls.empresa;
    if(ls.perfil)semilla['aprende-tecnologia:perfil']=ls.perfil;
  }
  Object.assign(semilla,o.local||{});
  if(Object.keys(semilla).length){
    await ctx.addInitScript(function(l){
      try{if(!localStorage.getItem('__sembrado')){localStorage.setItem('__sembrado','1');for(const k in l)localStorage.setItem(k,l[k])}}catch(e){}
    },semilla);
  }
  const p=await ctx.newPage();
  p.servidorPrueba=s;
  p.setDefaultTimeout(8000);
  p.errores=[];
  p.on('pageerror',function(e){p.errores.push(e.message)});
  p.on('console',function(m){if(m.type()==='error'&&!/Failed to load resource/.test(m.text()))p.errores.push(m.text())});
  /* Solo cuentan las cargas fallidas del propio sitio (sin conexión, la sincronización falla y vuelve a intentar) */
  p.on('requestfailed',function(q){if(q.url().indexOf('127.0.0.1')>=0&&q.url().indexOf('/api/')<0&&!/ERR_ABORTED/.test(q.failure()&&q.failure().errorText))p.errores.push('no cargó '+q.url())});
  /* Un archivo del sitio que no existe también es un error (las respuestas de la API con 4xx son de la app: un
     permiso negado, una contraseña equivocada); y el sitio no debe depender de otros servidores */
  p.on('response',function(res){
    const u=res.url();
    if(u.indexOf('127.0.0.1')>=0&&(res.status()>=500||res.status()>=400&&u.indexOf('/api/')<0))p.errores.push(res.status()+' '+u);
  });
  p.externos=[];
  p.on('request',function(q){if(/^https?:/.test(q.url())&&q.url().indexOf('127.0.0.1')<0)p.externos.push(q.url())});
  return p;
}
async function cerrar(p){await p.context().close()}

/* Espera a que la página termine de cargar, incluidas las fuentes */
async function listo(p,extra){
  await p.waitForLoadState('load');
  await p.evaluate(function(){return document.fonts.ready.then(function(){})});
  await p.waitForTimeout(extra||250);
}

/* Auditoría de contraste: revisa todo el texto visible contra su fondo real (incluye transparencias).
   Exige 4.5:1 (3:1 en texto grande) y, con alto contraste, 7:1 (4.5:1 en texto grande). */
function auditoria(){
  const P=function(s){const m=s.match(/rgba?\(([^)]+)\)/);if(!m)return {r:0,g:0,b:0,a:0};const v=m[1].split(/[ ,\/]+/).filter(Boolean).map(Number);return {r:v[0],g:v[1],b:v[2],a:v.length>3?v[3]:1}};
  const sobre=function(t,b){return {r:t.r*t.a+b.r*(1-t.a),g:t.g*t.a+b.g*(1-t.a),b:t.b*t.a+b.b*(1-t.a),a:1}};
  const L=function(c){const f=function(x){x/=255;return x<=.03928?x/12.92:Math.pow((x+.055)/1.055,2.4)};return .2126*f(c.r)+.7152*f(c.g)+.0722*f(c.b)};
  function fondo(el){
    const capas=[];let e=el;
    while(e&&e.nodeType===1){const cs=getComputedStyle(e);if(cs.backgroundImage!=='none')return null;const c=P(cs.backgroundColor);if(c.a>0)capas.push(c);if(c.a>=1)break;e=e.parentElement}
    let base={r:255,g:255,b:255,a:1};
    if(!capas.length||capas[capas.length-1].a<1){base=P(getComputedStyle(document.documentElement).backgroundColor);if(base.a<1)base={r:255,g:255,b:255,a:1}}
    for(let i=capas.length-1;i>=0;i--)base=sobre(capas[i],base);
    return base;
  }
  const alto=document.documentElement.getAttribute('data-contrast')==='high';
  const fallos={};let n=0;
  document.querySelectorAll('body *').forEach(function(el){
    if(el.closest('svg,script,style,[hidden]'))return;
    if(![].some.call(el.childNodes,function(t){return t.nodeType===3&&t.textContent.trim()}))return;
    const cs=getComputedStyle(el);if(cs.visibility!=='visible'||cs.display==='none')return;
    const rc=el.getBoundingClientRect();if(!rc.width||!rc.height)return;
    if(el.closest(':disabled,[aria-disabled="true"]'))return;
    let o=1,e=el;while(e){o*=parseFloat(getComputedStyle(e).opacity);e=e.parentElement}
    const b=fondo(el);if(!b)return;
    let c=P(cs.color);c=sobre({r:c.r,g:c.g,b:c.b,a:c.a*o},b);
    const ratio=(Math.max(L(c),L(b))+.05)/(Math.min(L(c),L(b))+.05);
    const t=parseFloat(cs.fontSize),grande=t>=24||(t>=18.66&&+cs.fontWeight>=700);
    const minimo=alto?(grande?4.5:7):(grande?3:4.5);
    n++;
    if(ratio<minimo-0.01){
      const k=(typeof el.className==='string'&&el.className?'.'+el.className.split(' ')[0]:el.tagName.toLowerCase())+' '+cs.color;
      fallos[k]={contraste:+ratio.toFixed(2),minimo:minimo,texto:el.textContent.trim().slice(0,30)};
    }
  });
  return {textos:n,fallos:fallos};
}

/* Revisión estándar de una página: sin desborde horizontal, sin errores y sin fallos de contraste */
async function revisar(p,r,etiqueta){
  const ov=await p.evaluate(function(){const d=document.documentElement;return d.scrollWidth-d.clientWidth});
  r.cumple(ov<=0,etiqueta+': sin desborde horizontal',ov);
  const a=await p.evaluate(auditoria);
  r.cumple(Object.keys(a.fallos).length===0,etiqueta+': contraste suficiente en '+a.textos+' textos',a.fallos);
  r.cumple(p.errores.length===0,etiqueta+': sin errores',p.errores.slice(0,3));
}

/* Espera a que lo pendiente de la página llegue al servidor */
async function subido(p){
  await p.evaluate(function(){return AT.docGuardarYa?Promise.resolve(AT.docGuardarYa()).catch(function(){}):null});
  await p.waitForFunction(function(){
    if(!window.AT||!AT.sincro)return true;
    if(AT.sincro.pendientes()>0){AT.sincro.ahora().catch(function(){});return false}
    return true;
  },null,{timeout:15000,polling:300});
}

/* Una empresa armada para probar (empresa-prueba.js; antes era la empresa de ejemplo del sitio): «Ferretería El Clavo»
   con seis personas, cuatro departamentos con su sala, páginas, inventario, gastos y equipo. Se arma sobre la empresa
   que siembra pagina() (la dueña, Lupita Hernández, es la cuenta del propietario), se sube al servidor y deja la
   página en el Inicio. */
async function empresaDePrueba(p,base){
  await p.goto(base+'inicio.html');await listo(p);
  await p.addScriptTag({path:path.join(__dirname,'empresa-prueba.js')});
  await p.evaluate(function(){return window.armarEmpresaPrueba().then(function(){})});
  await subido(p);
  await p.goto(base+'inicio.html');await listo(p,1000);
}

/* La cuenta de una persona de la empresa para las pruebas: la del propietario es DUENO; a otra que ya tiene cuenta se
   le pone la contraseña de las pruebas; si no tiene, se crea (usuario «u.<id>») */
async function cuenta(p,pid){
  const s=p.servidorPrueba;
  if(pid==='u-dueno-'+s.n)return {usuario:DUENO.usuario,contrasena:DUENO.contrasena};
  const l=(await api(s,'GET','cuentas',null,s.dueno)).json.cuentas||[];
  const ya=l.filter(function(c){return c.persona===pid})[0];
  const usuario=ya?ya.usuario:pid.replace(/^u-/,'u.').toLowerCase().replace(/[^a-z0-9._-]/g,'-').slice(0,40);
  const r=await api(s,'POST','cuentas',ya?{persona:pid,contrasena:CONTRASENA}:{persona:pid,usuario:usuario,contrasena:CONTRASENA},s.dueno);
  if(r.status!==200)throw new Error('no se pudo crear la cuenta de '+pid+': '+JSON.stringify(r.json));
  return {usuario:usuario,contrasena:CONTRASENA};
}
/* Después de iniciar sesión, la primera página trae todo lo que la persona puede ver y se vuelve a cargar: espera
   esas dos cargas (fuera de entrar.html) */
async function esperarEntrada(p,accion){
  let n=0;const f=function(fr){if(fr===p.mainFrame()&&!/entrar\.html/.test(fr.url()))n++};
  p.on('framenavigated',f);
  try{await accion()}catch(e){if(!/interrupted|ERR_ABORTED/.test(e.message))throw e}
  const t0=Date.now();
  while(n<2&&Date.now()-t0<15000)await p.waitForTimeout(50);
  p.off('framenavigated',f);
  await listo(p,400);
}
/* Entra en la página p con la cuenta de otra persona (la crea si falta), como al iniciar sesión: se borra el
   dispositivo, se trae lo que puede ver y la página se vuelve a cargar (en destino, el Inicio por omisión) */
async function entrarComo(p,base,pid,destino){
  await subido(p);
  const c=await cuenta(p,pid);
  const r=await p.context().request.post(base+'api/sesion',{data:{usuario:c.usuario,contrasena:c.contrasena}});
  if(!r.ok())throw new Error('no se pudo entrar como '+pid+': '+await r.text());
  const j=await r.json();
  await p.evaluate(function(j){return AT.sesion.prepararDispositivo(j)},j);
  await esperarEntrada(p,function(){return p.goto(base+(destino||'inicio.html'))});
  return c;
}
/* Cierra la sesión de la página (si hay) y entra por «Iniciar sesión» con ese usuario y contraseña */
async function iniciarSesion(p,base,usuario,contrasena){
  const hay=await p.evaluate(function(){return !!(window.AT&&AT.sesion&&AT.sesion.actual())}).catch(function(){return false});
  if(hay){
    await subido(p);
    await Promise.all([p.waitForURL(/entrar\.html/),p.evaluate(function(){AT.sesion.salir();return 1})]);
  }else await p.goto(base+'entrar.html');
  await p.waitForSelector('#enLogin:not([hidden])');
  await p.fill('#enUsuario',usuario);await p.fill('#enContrasena',contrasena);
  await esperarEntrada(p,function(){return p.click('#enEntrar')});
}

module.exports={prueba:prueba,pagina:pagina,cerrar:cerrar,listo:listo,revisar:revisar,auditoria:auditoria,empresaDePrueba:empresaDePrueba,
  subido:subido,cuenta:cuenta,reiniciar:reiniciar,entrarComo:entrarComo,iniciarSesion:iniciarSesion,api:api,DUENO:DUENO,CONTRASENA:CONTRASENA,RAIZ:RAIZ};
