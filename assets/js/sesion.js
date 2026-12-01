/* OneBook: la sesión de este dispositivo (cuentas con usuario y contraseña; las revisa el servidor, servidor/servidor.js).
   Se carga en el <head> de todas las páginas, después de ajustes.js y antes de perfil.js.
   - aprende-tecnologia:sesion = {persona: {id, nombre, rol}, usuario, servidor, desde}: quién inició sesión aquí. Sin
     ella, cualquier página de la app manda a entrar.html («Iniciar sesión» o, la primera vez, «Crea tu empresa») antes
     de pintar. La sesión de verdad es la cookie del servidor (HttpOnly): si el servidor dice que ya no vale (401),
     AT.sesion.vencida() borra la marca y vuelve a entrar.html.
   - Al iniciar sesión (prepararDispositivo): si este dispositivo tenía los datos de otra persona o de otro servidor,
     se borran (se conservan los ajustes de lectura); se anota quién eres (aprende-tecnologia:yo) y la sincronización
     empieza desde cero (sincro.js trae lo que puedes ver).
   - Cerrar sesión (salir): avisa al servidor y borra los datos de este dispositivo (en una computadora compartida, el
     siguiente no ve lo tuyo).
   Expone AT.sesion: actual, estado, entrar, arrancar, prepararDispositivo, salir, vencida, contrasena, cuentas,
   guardarCuenta, activarCuenta. */
(function(){
'use strict';
var AT=window.AT=window.AT||{};
var PREF='aprende-tecnologia:',CLAVE=PREF+'sesion',CFG=PREF+'servidor',YO=PREF+'yo';
/* Lo que se conserva al borrar este dispositivo: los ajustes de lectura y si el Inicio muestra los tableros */
var CONSERVAR=['ajustes','inicio-tableros'];
function leerJSON(k){try{return JSON.parse(localStorage.getItem(k)||'null')}catch(e){return null}}
function escribir(k,v){try{localStorage.setItem(k,JSON.stringify(v));return true}catch(e){return false}}
function actual(){var s=leerJSON(CLAVE);return s&&s.persona&&typeof s.persona.id==='string'?s:null}

/* Sin sesión, a entrar.html (salvo en entrar.html y en la dirección principal) */
var pagina=(location.pathname.split('/').pop()||'index.html');
var LIBRES={'entrar.html':1,'index.html':1,'':1};
if(!actual()&&!LIBRES[pagina]){
  try{location.replace('entrar.html'+(pagina==='inicio.html'?location.search+location.hash:''))}catch(e){}
}

/* Las llamadas al servidor (la cookie va sola: mismo sitio) */
function pedir(metodo,ruta,cuerpo){
  return fetch('api/'+ruta,{method:metodo,headers:{'Content-Type':'application/json'},body:cuerpo?JSON.stringify(cuerpo):undefined,cache:'no-store',credentials:'same-origin'})
    .then(function(r){
      return r.json().catch(function(){return {}}).then(function(j){
        if(!r.ok){var e=new Error(j&&j.error||'El servidor respondió '+r.status+'.');e.status=r.status;e.datos=j;throw e}
        return j;
      });
    });
}
function nombreDispositivo(){var u=navigator.userAgent||'';return /Android|iPhone|iPad/i.test(u)?'Celular':/Mac/i.test(u)?'Mac':/Windows/i.test(u)?'Computadora':'Este dispositivo'}
function idDispositivo(){var a=new Uint8Array(6);crypto.getRandomValues(a);return 'dv-'+Array.prototype.map.call(a,function(x){return ('0'+x.toString(36)).slice(-2)}).join('').slice(0,10)}

/* Borra lo de OneBook en este dispositivo (con AT.datos, si está; si no, solo localStorage), sin los ajustes */
function borrarDispositivo(){
  var guardados={};
  CONSERVAR.forEach(function(n){var v=null;try{v=localStorage.getItem(PREF+n)}catch(e){}if(v!=null)guardados[n]=v});
  var p=AT.datos&&AT.datos.borrarTodo?AT.datos.borrarTodo():Promise.resolve().then(function(){
    try{var ks=[];for(var i=0;i<localStorage.length;i++){var k=String(localStorage.key(i));if(k.indexOf(PREF)===0)ks.push(k)}ks.forEach(function(k){localStorage.removeItem(k)})}catch(e){}
  });
  return p.then(function(){Object.keys(guardados).forEach(function(n){try{localStorage.setItem(PREF+n,guardados[n])}catch(e){}})});
}

/* Este dispositivo deja de anunciar páginas abiertas (al cerrar sesión o al entrar con otra cuenta): así nadie ve a
   la persona anterior «editando» */
function soltarPresencia(){
  var cfg=leerJSON(CFG);
  if(!cfg||!cfg.dispositivo)return Promise.resolve();
  return pedir('POST','presencia',{dispositivo:cfg.dispositivo,nombre:cfg.nombre||'',entradas:[]}).catch(function(){});
}

/* Después de iniciar sesión (o de crear la empresa): r = {persona, usuario, servidor, seq}. op.nueva: la empresa se
   acaba de crear aquí (sus datos ya están en este dispositivo y en el servidor) */
function prepararDispositivo(r,op){
  op=op||{};
  var antes=actual(),cfg=leerJSON(CFG)||{};
  var otra=!op.nueva&&(!antes||antes.persona.id!==r.persona.id||cfg.servidor!==r.servidor);
  return (otra?soltarPresencia().then(borrarDispositivo):Promise.resolve()).then(function(){
    var desde=new Date().toISOString();
    escribir(CLAVE,{persona:{id:r.persona.id,nombre:r.persona.nombre||'',rol:r.persona.rol||''},usuario:r.usuario||'',servidor:r.servidor||'',desde:desde});
    var y=leerJSON(YO),mismo=y&&y.id===r.persona.id;
    escribir(YO,{id:r.persona.id,nombre:r.persona.nombre||mismo&&y.nombre||'',correo:mismo&&y.correo||'',creado:mismo&&y.creado||desde});
    escribir(CFG,{dispositivo:cfg.dispositivo&&!otra?cfg.dispositivo:idDispositivo(),nombre:cfg.nombre||nombreDispositivo(),servidor:r.servidor||'',
      seq:op.nueva?(r.seq||0):0,marca:'',inicial:!op.nueva});
  });
}

AT.sesion={
  actual:actual,
  /* {app, servidor, id, nombre, empresa, sesion} o null si no hay servidor (por ejemplo, abierto sin él) */
  estado:function(){return pedir('GET','estado').then(function(j){return j&&j.servidor?j:null},function(){return null})},
  entrar:function(usuario,contrasena){return pedir('POST','sesion',{usuario:usuario,contrasena:contrasena})},
  arrancar:function(d){return pedir('POST','arranque',d)},
  prepararDispositivo:prepararDispositivo,
  /* Cerrar sesión: avisa al servidor (si se puede) y borra este dispositivo */
  salir:function(){
    return soltarPresencia().then(function(){return pedir('POST','salir').catch(function(){})}).then(borrarDispositivo).then(function(){location.replace('entrar.html')});
  },
  /* El servidor ya no reconoce la sesión: se borra la marca y se vuelve a entrar (los datos se quedan hasta que entre
     otra persona) */
  vencida:function(){
    try{localStorage.removeItem(CLAVE)}catch(e){}
    if(pagina!=='entrar.html')location.replace('entrar.html?vencida');
  },
  contrasena:function(actualC,nueva){return pedir('POST','contrasena',{actual:actualC,nueva:nueva})},
  cuentas:function(){return pedir('GET','cuentas').then(function(j){return j.cuentas||[]})},
  guardarCuenta:function(persona,usuario,contrasena){
    var c={persona:persona};if(usuario!=null)c.usuario=usuario;if(contrasena!=null)c.contrasena=contrasena;
    return pedir('POST','cuentas',c);
  },
  activarCuenta:function(persona,activa){return pedir('POST','cuentas/activa',{persona:persona,activa:activa})},
  usuarioValido:function(u){return /^[a-z0-9][a-z0-9._-]{2,39}$/.test(String(u||'').trim().toLowerCase())},
  /* Un usuario sugerido a partir del nombre: «María López» → «maria.lopez» */
  sugerirUsuario:function(nombre){
    var t=String(nombre||'').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim().split(' ').filter(Boolean);
    var u=t.length>1?t[0]+'.'+t[t.length-1]:t[0]||'';
    return u.slice(0,40);
  }
};
})();
