#!/usr/bin/env node
/* OneBook: el servidor de una empresa. Sirve el sitio, guarda los datos de todos y revisa quién entra y qué puede ver.
   OneBook siempre funciona con su servidor: en la oficina (una computadora siempre prendida) o en la nube. Solo usa Node
   (18 o más nuevo), sin paquetes que instalar.

   node servidor/servidor.js                         https en el puerto 8443 con el certificado de servidor/certificado/
   node servidor/servidor.js --http --puerto 8080    sin certificado (para probar o detrás de un proxy con https)
   node servidor/servidor.js --propietario [usuario]   con el servidor detenido: crea o restablece la cuenta del
                                                     propietario con una contraseña temporal (y termina)
   Opciones: --puerto N, --datos carpeta, --cert archivo.pem, --llave archivo-key.pem, --http, --nombre "Oficina",
             --sin-respaldos. En la nube, por variables de entorno: PORT (o ONEBOOK_PUERTO), ONEBOOK_DATOS,
             ONEBOOK_HTTP=1 (sin certificado propio) y ONEBOOK_PROXY=1 (detrás de un proxy que da https: confía en
             X-Forwarded-Proto y X-Forwarded-For).

   - Datos (servidor/datos/ o --datos): almacenes/<almacén>.json = {id: {d, t, seq, por}} (d null = borrado),
     estado.json = {id, nombre, seq, creado}, cuentas.json = {personas: {id de la persona: {usuario, sal, hash, activa,
     creado, cambio}}} y sesiones.json = {sha256 del token: {persona, creada, vence}}. Escritura atómica (archivo
     temporal y renombrar). Respaldos: una copia al arrancar y cada 24 horas en datos/respaldos/ (las últimas 14; con
     las cuentas, sin las sesiones).
   - Cuentas: usuario y contraseña (scrypt con sal). La primera vez, /api/arranque crea la empresa y la cuenta de su
     propietario; después, quien administra crea las cuentas de su gente (/api/cuentas). Sesión: cookie HttpOnly
     (SameSite=Strict, Secure con https) de 30 días; al cambiar o restablecer una contraseña se cierran las demás
     sesiones de esa persona. Intentos fallidos: después de 5, espera (30 s, 1 min, 2 min… hasta 15 min).
   - Permisos (permisos.js): cada persona recibe solo lo que puede ver (lo demás llega como borrado) y solo guarda lo
     que puede editar (lo que no, vuelve en «denegados» con lo que hay). La «marca» resume lo que cada quien puede ver:
     si cambia (otro departamento, una sala nueva), su dispositivo vuelve a recibir todo.
   - API (JSON; todo, salvo estado, arranque y sesion, pide sesión):
       GET  /api/estado                 {app, servidor, id, nombre, empresa, sesion}
       POST /api/arranque {empresa, perfil, usuario, contrasena}   la primera vez: empresa y cuenta del propietario
       POST /api/sesion {usuario, contrasena}                      iniciar sesión
       POST /api/salir                                              cerrar sesión
       POST /api/contrasena {actual, nueva}                         cambiar tu contraseña
       GET  /api/cuentas                 (quien administra) [{persona, usuario, activa}]
       POST /api/cuentas {persona, usuario, contrasena}            (quien administra) crear o cambiar una cuenta
       POST /api/cuentas/activa {persona, activa}                  (quien administra) desactivar o activar
       GET  /api/cambios?desde=N&marca=M {seq, marca, reinicio, cambios:[{a, id, d, t, seq, por}], mas}
       POST /api/cambios {dispositivo, cambios:[{a, id, d, t}]}   {seq, aceptados, rechazados, denegados}
       POST /api/presencia {dispositivo, nombre, entradas:[{doc, modo, toma}]}
       GET  /api/eventos                eventos del servidor: «cambios» {seq, por} y «presencia» [entradas que ves]
   - Las páginas HTML llevan <meta name="onebook-servidor">. «/» va a inicio.html. Solo se sirve el sitio (no las
     pruebas, ni este servidor, ni la documentación). */
'use strict';
const http=require('http'),https=require('https'),fs=require('fs'),path=require('path'),crypto=require('crypto'),os=require('os');
const permisos=require('./permisos');

/* ---------- Opciones ---------- */
function opcion(nombre,def){const i=process.argv.indexOf('--'+nombre);if(i<0)return def;const v=process.argv[i+1];return v&&!v.startsWith('--')?v:true}
const ENV=process.env;
const RAIZ=path.resolve(__dirname,'..');
const DATOS=path.resolve(String(opcion('datos',ENV.ONEBOOK_DATOS||path.join(__dirname,'datos'))));
const CERT=String(opcion('cert',path.join(__dirname,'certificado','onebook.pem')));
const LLAVE=String(opcion('llave',path.join(__dirname,'certificado','onebook-key.pem')));
const SIN_CERT=!!opcion('http',false)||ENV.ONEBOOK_HTTP==='1';
const HAY_CERT=!SIN_CERT&&fs.existsSync(CERT)&&fs.existsSync(LLAVE);
const PROXY=ENV.ONEBOOK_PROXY==='1';
const PUERTO=parseInt(opcion('puerto',ENV.PORT||ENV.ONEBOOK_PUERTO||(HAY_CERT?8443:8080)),10);
const RESPALDOS=!opcion('sin-respaldos',false);
const ALMACENES=['documentos','plantillas','papelera','bases','filas','historial','ls'];
const LS_PERMITIDAS=['empresa','perfil','folios'];
const ORDEN={ls:0,documentos:1,papelera:2,plantillas:3,bases:4,filas:5,historial:6};
const VIDA_PRESENCIA=45e3,MAX_CUERPO=60*1024*1024,VIDA_SESION=30*24*3600e3,COOKIE='onebook_sesion';

/* ---------- Datos ---------- */
fs.mkdirSync(path.join(DATOS,'almacenes'),{recursive:true});
function leerJSON(f,def){try{return JSON.parse(fs.readFileSync(f,'utf8'))}catch(e){return def}}
function escribirJSON(f,o){const tmp=f+'.tmp';fs.writeFileSync(tmp,JSON.stringify(o));fs.renameSync(tmp,f)}
const FEST=path.join(DATOS,'estado.json'),FCUENTAS=path.join(DATOS,'cuentas.json'),FSESIONES=path.join(DATOS,'sesiones.json');
const estado=leerJSON(FEST,null)||{id:'srv-'+crypto.randomBytes(6).toString('hex'),nombre:'OneBook',seq:0,creado:new Date().toISOString()};
delete estado.clave;
if(typeof opcion('nombre',null)==='string')estado.nombre=String(opcion('nombre'));
escribirJSON(FEST,estado);
const cuentas=leerJSON(FCUENTAS,null)||{personas:{}};
if(!cuentas.personas||typeof cuentas.personas!=='object')cuentas.personas={};
const sesiones=leerJSON(FSESIONES,null)||{};
const datos={};
ALMACENES.forEach(function(a){datos[a]=leerJSON(path.join(DATOS,'almacenes',a+'.json'),{})});
/* Escritura diferida: lo que cambió se guarda junto poco después */
const sucios=new Set();let tGuardar=null;
function guardarPronto(a){sucios.add(a);clearTimeout(tGuardar);tGuardar=setTimeout(guardarYa,250)}
function guardarYa(){
  clearTimeout(tGuardar);tGuardar=null;
  sucios.forEach(function(a){
    if(a==='cuentas')escribirJSON(FCUENTAS,cuentas);
    else if(a==='sesiones')escribirJSON(FSESIONES,sesiones);
    else escribirJSON(path.join(DATOS,'almacenes',a+'.json'),datos[a]);
  });
  sucios.clear();escribirJSON(FEST,estado);
}
function leerLS(id){const r=datos.ls[id];if(!r||r.d==null)return null;try{const o=JSON.parse(String(r.d));return o&&typeof o==='object'?o:null}catch(e){return null}}
function empresa(){return leerLS('empresa')}
function poner(a,id,d,por){datos[a][id]={d:d,t:new Date().toISOString(),seq:++estado.seq,por:por||'servidor'};guardarPronto(a)}
/* Un departamento que cambia de nombre: las filas que lo usan (columnas con origen «departamentos», como la de
   Empleados) se cambian aquí, porque quien lo renombra quizá no puede editar esas bases. Devuelve cuántas cambió */
function renombrarDeptos(antes,despues){
  if(!antes||!despues)return 0;
  const nuevos={};
  (antes.departamentos||[]).forEach(function(d){
    const x=(despues.departamentos||[]).filter(function(y){return y&&y.id===d.id&&!y.borrado})[0];
    if(d&&x&&d.nombre&&x.nombre&&x.nombre!==d.nombre)nuevos[d.nombre]=x.nombre;
  });
  if(!Object.keys(nuevos).length)return 0;
  const cols={};
  Object.keys(datos.bases).forEach(function(id){
    const b=datos.bases[id].d;if(!b||!Array.isArray(b.columnas))return;
    const c=b.columnas.filter(function(x){return x&&x.origen==='departamentos'}).map(function(x){return x.id});
    if(c.length)cols[id]=c;
  });
  let n=0;
  Object.keys(datos.filas).forEach(function(id){
    const f=datos.filas[id].d;if(!f||!f.v||!cols[f.base])return;
    const v=Object.assign({},f.v);let cambio=false;
    cols[f.base].forEach(function(c){if(typeof v[c]==='string'&&Object.prototype.hasOwnProperty.call(nuevos,v[c])){v[c]=nuevos[v[c]];cambio=true}});
    if(cambio){poner('filas',id,Object.assign({},f,{v:v}),'servidor');n++}
  });
  return n;
}

/* ---------- Respaldos ---------- */
function respaldar(){
  if(!RESPALDOS)return;
  try{
    guardarYa();
    const d=new Date(),z=function(n){return (n<10?'0':'')+n};
    const nombre=d.getFullYear()+'-'+z(d.getMonth()+1)+'-'+z(d.getDate())+'_'+z(d.getHours())+z(d.getMinutes());
    const dir=path.join(DATOS,'respaldos',nombre);
    fs.mkdirSync(dir,{recursive:true});
    ALMACENES.forEach(function(a){const f=path.join(DATOS,'almacenes',a+'.json');if(fs.existsSync(f))fs.copyFileSync(f,path.join(dir,a+'.json'))});
    [FEST,FCUENTAS].forEach(function(f){if(fs.existsSync(f))fs.copyFileSync(f,path.join(dir,path.basename(f)))});
    const todos=fs.readdirSync(path.join(DATOS,'respaldos')).sort();
    todos.slice(0,Math.max(0,todos.length-14)).forEach(function(x){fs.rmSync(path.join(DATOS,'respaldos',x),{recursive:true,force:true})});
  }catch(e){console.error('No se pudo hacer el respaldo:',e.message)}
}

/* ---------- Cuentas y sesiones ---------- */
function sha(t){return crypto.createHash('sha256').update(String(t)).digest('hex')}
function hashear(contrasena,sal){
  return new Promise(function(ok,no){
    crypto.scrypt(String(contrasena),Buffer.from(sal,'hex'),64,{N:16384,r:8,p:1,maxmem:64*1024*1024},function(e,k){if(e)no(e);else ok(k.toString('hex'))});
  });
}
function normaUsuario(u){return String(u||'').trim().toLowerCase()}
function usuarioValido(u){return /^[a-z0-9][a-z0-9._-]{2,39}$/.test(u)}
function contrasenaValida(c){return typeof c==='string'&&c.length>=8&&c.length<=200}
function cuentaPorUsuario(u){const n=normaUsuario(u);const pid=Object.keys(cuentas.personas).filter(function(k){return cuentas.personas[k].usuario===n})[0];return pid?{pid:pid,c:cuentas.personas[pid]}:null}
async function ponerContrasena(pid,contrasena){
  const sal=crypto.randomBytes(16).toString('hex'),hash=await hashear(contrasena,sal),c=cuentas.personas[pid];
  c.sal=sal;c.hash=hash;c.cambio=new Date().toISOString();guardarPronto('cuentas');
}
async function revisarContrasena(c,contrasena){
  if(!c||!c.sal||!c.hash)return false;
  const h=await hashear(contrasena,c.sal),x=Buffer.from(h,'hex'),y=Buffer.from(c.hash,'hex');
  return x.length===y.length&&crypto.timingSafeEqual(x,y);
}
function cerrarSesiones(pid,salvo){Object.keys(sesiones).forEach(function(h){if(sesiones[h].persona===pid&&h!==salvo)delete sesiones[h]});guardarPronto('sesiones')}
function abrirSesion(req,res,pid){
  const token=crypto.randomBytes(32).toString('base64url'),h=sha(token),ahora=Date.now();
  sesiones[h]={persona:pid,creada:new Date(ahora).toISOString(),vence:ahora+VIDA_SESION};
  guardarPronto('sesiones');
  ponerCookie(req,res,token,VIDA_SESION/1000);
  return h;
}
function esSeguro(req){return HAY_CERT||(PROXY&&/https/i.test(String(req.headers['x-forwarded-proto']||'')))}
function ponerCookie(req,res,valor,segundos){
  res.setHeader('Set-Cookie',COOKIE+'='+valor+'; Path=/; HttpOnly; SameSite=Strict; Max-Age='+Math.floor(segundos)+(esSeguro(req)?'; Secure':''));
}
function leerCookie(req){
  const partes=String(req.headers.cookie||'').split(/;\s*/);
  for(let i=0;i<partes.length;i++){const j=partes[i].indexOf('=');if(j>0&&partes[i].slice(0,j)===COOKIE)return partes[i].slice(j+1)}
  return '';
}
/* La sesión de esta petición: {h, pid, p (la persona), emp, cuenta} o null */
function sesionDe(req){
  const t=leerCookie(req);if(!t)return null;
  const h=sha(t),s=sesiones[h];if(!s)return null;
  if(s.vence<Date.now()){delete sesiones[h];guardarPronto('sesiones');return null}
  const emp=empresa(),p=permisos.persona(emp,s.persona),c=cuentas.personas[s.persona];
  if(!p||!c||c.activa===false)return null;
  return {h:h,pid:s.persona,p:p,emp:emp,cuenta:c};
}
function publica(x){return {persona:{id:x.p.id,nombre:x.p.nombre||'',rol:x.p.rol},usuario:x.cuenta.usuario}}
/* Intentos fallidos al iniciar sesión, por dirección y por usuario */
const intentos=new Map();
function espera(k){const x=intentos.get(k);return x&&x.hasta>Date.now()?Math.ceil((x.hasta-Date.now())/1000):0}
function fallo(k){const x=intentos.get(k)||{n:0,hasta:0};x.n++;if(x.n>=5)x.hasta=Date.now()+Math.min(15*60e3,30e3*Math.pow(2,x.n-5));intentos.set(k,x)}
function ipDe(req){return PROXY&&req.headers['x-forwarded-for']?String(req.headers['x-forwarded-for']).split(',')[0].trim():req.socket.remoteAddress||''}

/* ---------- Eventos (Server-Sent Events) y presencia ---------- */
const clientes=new Set();
function enviar(cl,evento,obj){try{cl.res.write('event: '+evento+'\ndata: '+JSON.stringify(obj)+'\n\n')}catch(e){}}
function emitir(evento,obj){clientes.forEach(function(cl){enviar(cl,evento,obj)})}
setInterval(function(){clientes.forEach(function(cl){try{cl.res.write(': latido\n\n')}catch(e){}})},25e3);
const presencias=new Map();
function listaPresencia(){
  const ahora=Date.now(),l=[];
  presencias.forEach(function(p,disp){if(ahora-p.t>VIDA_PRESENCIA){presencias.delete(disp);return}p.entradas.forEach(function(e){l.push({dispositivo:disp,nombre:p.nombre,quien:p.quien,doc:e.doc,modo:e.modo,desde:e.desde,tomo:e.tomo,t:p.t})})});
  return l;
}
/* Cada quien ve la presencia solo en las páginas que puede ver */
function presenciaPara(pid,l){
  const emp=empresa(),p=permisos.persona(emp,pid);if(!p)return [];
  return l.filter(function(x){const r=datos.documentos[x.doc];return r&&r.d&&permisos.nivelDoc(emp,r.d,p)>=1});
}
let presFirma='';
function emitirPresencia(forzar){
  const l=listaPresencia(),f=JSON.stringify(l.map(function(x){return [x.dispositivo,x.doc,x.modo,x.desde,x.quien&&x.quien.id]}));
  if(f===presFirma&&!forzar)return;presFirma=f;
  clientes.forEach(function(cl){enviar(cl,'presencia',presenciaPara(cl.pid,l))});
}
setInterval(emitirPresencia,10e3);

/* ---------- HTTP ---------- */
const TIPOS={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json; charset=utf-8',
  '.webmanifest':'application/manifest+json','.svg':'image/svg+xml','.png':'image/png','.ico':'image/x-icon','.woff2':'font/woff2','.txt':'text/plain; charset=utf-8'};
function responder(res,codigo,obj){const b=JSON.stringify(obj);res.writeHead(codigo,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(b)}
function cuerpo(req){
  return new Promise(function(ok,no){
    let n=0;const partes=[];
    req.on('data',function(c){n+=c.length;if(n>MAX_CUERPO){no(new Error('Demasiado grande'));req.destroy();return}partes.push(c)});
    req.on('end',function(){try{const o=JSON.parse(Buffer.concat(partes).toString('utf8')||'{}');ok(o&&typeof o==='object'?o:{})}catch(e){no(e)}});
    req.on('error',no);
  });
}
function idValido(id){return typeof id==='string'&&id.length>0&&id.length<=120&&/^[\w.:-]+$/.test(id)}
/* Contra peticiones desde otros sitios: con Origin, debe ser este mismo servidor */
function mismoOrigen(req){
  const o=req.headers.origin;if(!o)return true;
  let h='';try{h=new URL(o).host}catch(e){return false}
  return h===req.headers.host||(PROXY&&h===req.headers['x-forwarded-host']);
}
function marcaDe(c){
  const p=c.p,emp=c.emp||{};
  const salas=(Array.isArray(emp.salas)?emp.salas:[]).filter(function(s){return s&&!s.borrado}).map(function(s){return [s.id,permisos.rolEnSala(emp,s.id,p)]});
  return sha(permisos.canon([p.id,p.rol,p.deptos||{},salas,Array.from(c.basesVer).sort()])).slice(0,24);
}

async function api(req,res,url){
  const ruta=url.pathname.replace(/^\/api\//,''),metodo=req.method;
  if(metodo!=='GET'&&!mismoOrigen(req))return responder(res,403,{error:'Petición desde otro sitio.'});
  const ses=sesionDe(req);
  if(ruta==='estado'&&metodo==='GET')return responder(res,200,{app:'OneBook',servidor:true,id:estado.id,nombre:estado.nombre,empresa:!!empresa(),sesion:ses?publica(ses):null});

  /* La primera vez: la empresa y la cuenta de su propietario */
  if(ruta==='arranque'&&metodo==='POST'){
    const b=await cuerpo(req);
    if(empresa())return responder(res,409,{error:'Esta empresa ya existe: inicia sesión.'});
    const e=b.empresa,u=normaUsuario(b.usuario);
    const dueno=e&&Array.isArray(e.personas)?e.personas.filter(function(p){return p&&!p.borrado&&p.rol==='propietario'}):[];
    if(!e||typeof e!=='object'||!/^e-[\w-]{4,40}$/.test(String(e.id))||dueno.length!==1||!/^u-[\w-]{4,40}$/.test(String(dueno[0].id)))return responder(res,400,{error:'Faltan los datos de la empresa.'});
    if(!usuarioValido(u))return responder(res,400,{error:'El usuario lleva de 3 a 40 letras sin acentos, números, punto, guion o guion bajo.'});
    if(!contrasenaValida(b.contrasena))return responder(res,400,{error:'La contraseña lleva al menos 8 caracteres.'});
    const pid=dueno[0].id;
    poner('ls','empresa',JSON.stringify(e),'arranque');
    if(b.perfil&&typeof b.perfil==='object')poner('ls','perfil',JSON.stringify(b.perfil),'arranque');
    cuentas.personas[pid]={usuario:u,activa:true,creado:new Date().toISOString()};
    await ponerContrasena(pid,b.contrasena);
    abrirSesion(req,res,pid);
    guardarYa();emitir('cambios',{seq:estado.seq,por:'arranque'});
    return responder(res,200,{ok:true,persona:{id:pid,nombre:dueno[0].nombre||'',rol:'propietario'},usuario:u,seq:estado.seq,servidor:estado.id});
  }
  if(ruta==='sesion'&&metodo==='POST'){
    const b=await cuerpo(req),u=normaUsuario(b.usuario),ip='ip:'+ipDe(req),ku='u:'+u;
    const s=Math.max(espera(ip),espera(ku));
    if(s)return responder(res,429,{error:'Demasiados intentos. Espera '+(s>90?Math.ceil(s/60)+' minutos':s+' segundos')+' y vuelve a intentar.',espera:s});
    const x=cuentaPorUsuario(u),emp=empresa(),p=x&&permisos.persona(emp,x.pid);
    const ok=!!x&&await revisarContrasena(x.c,String(b.contrasena||''));
    if(!ok||!p||x.c.activa===false){
      fallo(ip);fallo(ku);
      return responder(res,401,{error:ok&&x.c.activa===false?'Esta cuenta está desactivada. Pide a quien administra la empresa que la active.':'Usuario o contraseña incorrectos.'});
    }
    intentos.delete(ip);intentos.delete(ku);
    abrirSesion(req,res,x.pid);
    return responder(res,200,Object.assign({ok:true,seq:estado.seq,servidor:estado.id},publica({p:p,cuenta:x.c})));
  }
  if(ruta==='salir'&&metodo==='POST'){
    if(ses){delete sesiones[ses.h];guardarPronto('sesiones')}
    ponerCookie(req,res,'',0);
    return responder(res,200,{ok:true});
  }
  if(!ses)return responder(res,401,{error:'Tu sesión terminó. Vuelve a iniciar sesión.',sesion:false});
  const admin=permisos.esAdmin(ses.p);

  if(ruta==='contrasena'&&metodo==='POST'){
    const b=await cuerpo(req);
    if(!await revisarContrasena(ses.cuenta,String(b.actual||'')))return responder(res,400,{error:'Tu contraseña actual no es esa.'});
    if(!contrasenaValida(b.nueva))return responder(res,400,{error:'La contraseña nueva lleva al menos 8 caracteres.'});
    await ponerContrasena(ses.pid,b.nueva);cerrarSesiones(ses.pid,ses.h);
    return responder(res,200,{ok:true});
  }
  if(ruta==='cuentas'&&metodo==='GET'){
    if(!admin)return responder(res,403,{error:'Solo quien administra la empresa ve las cuentas.'});
    return responder(res,200,{cuentas:Object.keys(cuentas.personas).map(function(pid){const c=cuentas.personas[pid];return {persona:pid,usuario:c.usuario,activa:c.activa!==false}})});
  }
  if(ruta==='cuentas'&&metodo==='POST'){
    if(!admin)return responder(res,403,{error:'Solo quien administra la empresa crea y cambia cuentas.'});
    const b=await cuerpo(req),pid=String(b.persona||''),p=permisos.persona(ses.emp,pid);
    if(!p)return responder(res,404,{error:'Esa persona no está en la empresa (o todavía no llega al servidor).'});
    let c=cuentas.personas[pid];
    const u=b.usuario==null?null:normaUsuario(b.usuario);
    if(u!=null){
      if(!usuarioValido(u))return responder(res,400,{error:'El usuario lleva de 3 a 40 letras sin acentos, números, punto, guion o guion bajo.'});
      const otro=cuentaPorUsuario(u);if(otro&&otro.pid!==pid)return responder(res,409,{error:'Ese usuario ya es de otra persona.'});
    }
    if(!c){
      if(u==null||b.contrasena==null)return responder(res,400,{error:'Escribe el usuario y la contraseña.'});
      if(!contrasenaValida(b.contrasena))return responder(res,400,{error:'La contraseña lleva al menos 8 caracteres.'});
      c=cuentas.personas[pid]={usuario:u,activa:true,creado:new Date().toISOString()};
      await ponerContrasena(pid,b.contrasena);
    }else{
      if(b.contrasena!=null&&!contrasenaValida(b.contrasena))return responder(res,400,{error:'La contraseña lleva al menos 8 caracteres.'});
      if(u!=null)c.usuario=u;
      if(b.contrasena!=null){await ponerContrasena(pid,b.contrasena);cerrarSesiones(pid,ses.h)}
      c.cambio=new Date().toISOString();guardarPronto('cuentas');
    }
    return responder(res,200,{ok:true,persona:pid,usuario:c.usuario,activa:c.activa!==false});
  }
  if(ruta==='cuentas/activa'&&metodo==='POST'){
    if(!admin)return responder(res,403,{error:'Solo quien administra la empresa activa o desactiva cuentas.'});
    const b=await cuerpo(req),pid=String(b.persona||''),c=cuentas.personas[pid];
    if(!c)return responder(res,404,{error:'Esa persona no tiene cuenta.'});
    if(pid===ses.pid)return responder(res,400,{error:'No puedes desactivar tu propia cuenta.'});
    c.activa=b.activa!==false;c.cambio=new Date().toISOString();guardarPronto('cuentas');
    if(!c.activa)cerrarSesiones(pid);
    return responder(res,200,{ok:true,persona:pid,activa:c.activa});
  }

  if(ruta==='cambios'&&metodo==='GET'){
    const ctx=permisos.contexto(ses.emp,datos,ses.p),marca=marcaDe(ctx),qm=url.searchParams.get('marca')||'';
    let desde=parseInt(url.searchParams.get('desde')||'0',10)||0,reinicio=false;
    if(qm&&qm!==marca){desde=0;reinicio=true}
    const limite=Math.min(5000,parseInt(url.searchParams.get('limite')||'2000',10)||2000),l=[];
    ALMACENES.forEach(function(a){Object.keys(datos[a]).forEach(function(id){
      const r=datos[a][id];if(r.seq<=desde)return;
      if(a==='ls'&&LS_PERMITIDAS.indexOf(id)<0)return;
      const ve=r.d!=null&&permisos.puedeVer(ctx,a,id,r.d);
      l.push({a:a,id:id,d:ve?r.d:null,t:r.t,seq:r.seq,por:ve?r.por||'':''});
    })});
    l.sort(function(x,y){return x.seq-y.seq});
    const parte=l.slice(0,limite);
    return responder(res,200,{seq:parte.length<l.length?parte[parte.length-1].seq:estado.seq,marca:marca,reinicio:reinicio,cambios:parte,mas:parte.length<l.length,id:estado.id});
  }
  if(ruta==='cambios'&&metodo==='POST'){
    const b=await cuerpo(req),disp=String(b.dispositivo||'').slice(0,60),rechazados=[],denegados=[];let n=0,emp=ses.emp,ctx=null;
    const lista=(Array.isArray(b.cambios)?b.cambios:[]).filter(function(c){return c&&ALMACENES.indexOf(c.a)>=0&&idValido(c.id)&&(c.a!=='ls'||LS_PERMITIDAS.indexOf(c.id)>=0)});
    lista.sort(function(x,y){return ORDEN[x.a]-ORDEN[y.a]});
    lista.forEach(function(c){
      if(!ctx)ctx=permisos.contexto(emp,datos,permisos.persona(emp,ses.pid)||ses.p);
      const t=typeof c.t==='string'?c.t:new Date().toISOString(),ant=datos[c.a][c.id],antD=ant?ant.d:null;
      let nuevo=c.d===undefined?null:c.d;
      const veAnt=antD!=null&&permisos.puedeVer(ctx,c.a,c.id,antD);
      if(!permisos.puedeEscribir(ctx,c.a,c.id,antD,nuevo,emp)){
        denegados.push({a:c.a,id:c.id,d:veAnt?antD:null,t:ant?ant.t:t,seq:ant?ant.seq:0});return;
      }
      /* Gana el cambio más reciente: uno más viejo que lo que hay se rechaza y se devuelve lo que hay */
      if(ant&&ant.t>t){rechazados.push({a:c.a,id:c.id,d:veAnt?antD:null,t:ant.t,seq:ant.seq});return}
      /* Una plantilla nueva es de quien la sube; una que ya existía conserva su autor (o sigue sin él) */
      if(c.a==='plantillas'&&nuevo&&typeof nuevo==='object'&&!nuevo.autor){const au=antD&&antD.autor||(antD?'':ses.pid);if(au)nuevo=Object.assign({},nuevo,{autor:au})}
      if(ant&&JSON.stringify(antD)===JSON.stringify(nuevo))return;
      datos[c.a][c.id]={d:nuevo,t:t,seq:++estado.seq,por:disp};
      guardarPronto(c.a);n++;
      /* Lo que cambia los permisos se vuelve a calcular para lo que sigue en este lote */
      if(c.a==='ls'&&c.id==='empresa'){
        let antes=null;try{antes=antD!=null?JSON.parse(String(antD)):null}catch(e){}
        emp=empresa();ctx=null;quitarCuentasSinPersona(emp);n+=renombrarDeptos(antes,emp);
      }
      else if(c.a==='documentos'||c.a==='papelera'||c.a==='bases')ctx=null;
    });
    if(n)emitir('cambios',{seq:estado.seq,por:disp});
    return responder(res,200,{seq:estado.seq,aceptados:n,rechazados:rechazados,denegados:denegados});
  }
  if(ruta==='presencia'&&metodo==='POST'){
    const b=await cuerpo(req),disp=String(b.dispositivo||'').slice(0,60);
    if(disp){
      const ant=presencias.get(disp),ahora=Date.now();
      const entradas=(Array.isArray(b.entradas)?b.entradas:[]).filter(function(e){return e&&idValido(e.doc)}).slice(0,20).map(function(e){
        const modo=e.modo==='editar'?'editar':'leer',viejo=ant&&ant.entradas.filter(function(x){return x.doc===e.doc&&x.modo===modo})[0];
        return {doc:e.doc,modo:modo,desde:viejo&&!e.toma?viejo.desde:ahora,tomo:e.toma?true:viejo?!!viejo.tomo:false};
      });
      presencias.set(disp,{t:ahora,nombre:String(b.nombre||'').slice(0,60),quien:{id:ses.p.id,nombre:String(ses.p.nombre||'').slice(0,80)},entradas:entradas});
      emitirPresencia();
    }
    return responder(res,200,{presencias:presenciaPara(ses.pid,listaPresencia())});
  }
  if(ruta==='eventos'&&metodo==='GET'){
    res.writeHead(200,{'Content-Type':'text/event-stream; charset=utf-8','Cache-Control':'no-store','Connection':'keep-alive','X-Accel-Buffering':'no'});
    res.write('retry: 3000\n\n');
    const cl={res:res,pid:ses.pid};
    enviar(cl,'hola',{seq:estado.seq,id:estado.id});
    enviar(cl,'presencia',presenciaPara(ses.pid,listaPresencia()));
    clientes.add(cl);
    req.on('close',function(){clientes.delete(cl)});
    return;
  }
  return responder(res,404,{error:'No existe.'});
}
/* Quien ya no está en la empresa pierde su cuenta (y su usuario queda libre) y sus sesiones */
function quitarCuentasSinPersona(emp){
  let n=0;
  Object.keys(cuentas.personas).forEach(function(pid){if(!permisos.persona(emp,pid)){cerrarSesiones(pid);delete cuentas.personas[pid];n++}});
  if(n)guardarPronto('cuentas');
  clientes.forEach(function(cl){if(!permisos.persona(emp,cl.pid)){try{cl.res.end()}catch(e){}clientes.delete(cl)}});
}

/* Solo se sirve el sitio: las páginas de la raíz, assets/, el manifiesto y el service worker */
function archivoPermitido(rel){
  if(rel.split('/').some(function(p){return p.startsWith('.')}))return false;
  if(rel.startsWith('assets/'))return true;
  return /^[\w-]+\.(html|webmanifest)$/.test(rel)||rel==='sw.js';
}
function estatico(req,res,url){
  let rel='';try{rel=decodeURIComponent(url.pathname).replace(/^\/+/,'')}catch(e){res.writeHead(400);res.end();return}
  if(rel===''){res.writeHead(302,{Location:'inicio.html'});res.end();return}
  rel=path.posix.normalize(rel);
  const f=path.join(RAIZ,rel);
  if(!f.startsWith(RAIZ+path.sep)||!archivoPermitido(rel)||!fs.existsSync(f)||!fs.statSync(f).isFile()){res.writeHead(404,{'Content-Type':'text/plain; charset=utf-8'});res.end('No existe.');return}
  const ext=path.extname(f).toLowerCase(),cab={'Content-Type':TIPOS[ext]||'application/octet-stream','Cache-Control':'no-cache','X-Content-Type-Options':'nosniff','Referrer-Policy':'same-origin'};
  if(ext==='.html'){
    cab['X-Frame-Options']='SAMEORIGIN';
    /* La marca para la app: esta copia de OneBook viene de su servidor */
    const t=fs.readFileSync(f,'utf8').replace(/<head>/i,'<head>\n<meta name="onebook-servidor" content="1">');
    res.writeHead(200,cab);res.end(req.method==='HEAD'?'':t);return;
  }
  res.writeHead(200,cab);
  if(req.method==='HEAD'){res.end();return}
  fs.createReadStream(f).pipe(res);
}
async function atender(req,res){
  const url=new URL(req.url,'http://local');
  try{
    if(url.pathname.startsWith('/api/'))return await api(req,res,url);
    if(req.method!=='GET'&&req.method!=='HEAD'){res.writeHead(405);res.end();return}
    estatico(req,res,url);
  }catch(e){
    if(!res.headersSent)responder(res,400,{error:e&&e.message||'No se pudo.'});
    else try{res.end()}catch(x){}
  }
}
/* ---------- La cuenta del propietario desde la consola ----------
   node servidor/servidor.js --propietario [usuario], con el servidor detenido: crea o restablece la cuenta del
   propietario con una contraseña temporal (que cambia al entrar, en «Tu cuenta») y termina. Para un servidor de antes
   de las cuentas (ya con empresa) o si el propietario olvidó su contraseña. */
async function cuentaPropietario(arg){
  const emp=empresa(),dueno=emp&&(Array.isArray(emp.personas)?emp.personas:[]).filter(function(p){return p&&!p.borrado&&p.rol==='propietario'})[0];
  if(!dueno){console.error('Este servidor todavía no tiene empresa: arráncalo, ábrelo en el navegador y crea la tuya.');return 1}
  const ya=cuentas.personas[dueno.id];
  const sugerido=String(dueno.nombre||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim().split(' ').filter(Boolean);
  const u=typeof arg==='string'?normaUsuario(arg):ya?ya.usuario:(sugerido.length>1?sugerido[0]+'.'+sugerido[sugerido.length-1]:sugerido[0]||'propietario').slice(0,40);
  if(!usuarioValido(u)){console.error('El usuario lleva de 3 a 40 letras sin acentos, números, punto, guion o guion bajo.');return 1}
  const otro=cuentaPorUsuario(u);if(otro&&otro.pid!==dueno.id){console.error('Ese usuario ya es de otra persona de la empresa.');return 1}
  const letras='abcdefghjkmnpqrstuvwxyz23456789';let temporal='';
  crypto.randomBytes(12).forEach(function(b,i){temporal+=(i&&i%4===0?'-':'')+letras[b%letras.length]});
  cuentas.personas[dueno.id]=Object.assign(ya||{creado:new Date().toISOString()},{usuario:u,activa:true});
  await ponerContrasena(dueno.id,temporal);cerrarSesiones(dueno.id);guardarYa();
  console.log('Cuenta del propietario de «'+(emp.nombre||'tu empresa')+'» ('+(dueno.nombre||'sin nombre')+'):');
  console.log('  Usuario: '+u);
  console.log('  Contraseña temporal: '+temporal);
  console.log('Arranca el servidor, entra con ellos y cambia la contraseña en «Tu cuenta».');
  return 0;
}
if(opcion('propietario',null)){
  cuentaPropietario(opcion('propietario')).then(function(c){process.exit(c)},function(e){console.error(e&&e.message||e);process.exit(1)});
}else arrancar();

function arrancar(){
const servidor=HAY_CERT?https.createServer({cert:fs.readFileSync(CERT),key:fs.readFileSync(LLAVE)},atender):http.createServer(atender);
servidor.listen(PUERTO,'0.0.0.0',function(){
  const puerto=servidor.address().port;
  const ips=[];Object.values(os.networkInterfaces()).forEach(function(l){(l||[]).forEach(function(i){if(i.family==='IPv4'&&!i.internal)ips.push(i.address)})});
  const prot=HAY_CERT?'https':'http';
  console.log('OneBook: servidor «'+estado.nombre+'»');
  console.log('  Ábrelo en los dispositivos: '+(ips.length?ips.map(function(ip){return prot+'://'+ip+':'+puerto+'/'}).join('  '):prot+'://<ip-de-este-equipo>:'+puerto+'/'));
  console.log(empresa()?'  Empresa: «'+(empresa().nombre||'sin nombre')+'» · '+Object.keys(cuentas.personas).length+' cuentas':'  Todavía no hay empresa: ábrelo y crea la tuya (quien la crea queda como propietario).');
  console.log('  Datos: '+DATOS);
  if(!HAY_CERT&&!PROXY)console.log('  Sin certificado (http): sirve para probar, pero no se puede instalar como app. Ver docs/servidor-local.md');
  if(empresa()&&!Object.keys(cuentas.personas).length)console.log('  Esta empresa todavía no tiene cuentas: detén el servidor y corre «node servidor/servidor.js --propietario» para crear la del propietario.');
  if(process.send)process.send({listo:true,puerto:puerto});
  respaldar();
  setInterval(respaldar,24*3600e3);
});
process.on('SIGINT',salir);process.on('SIGTERM',salir);
}
function salir(){try{guardarYa()}catch(e){}process.exit(0)}
