/* OneBook: sincronización con el servidor de la empresa (servidor/servidor.js). OneBook siempre funciona con su
   servidor: la sesión (sesion.js) dice quién eres y el servidor manda solo lo que puedes ver.
   - aprende-tecnologia:servidor = {dispositivo, nombre, servidor, seq, marca, inicial}: lo crea sesion.js al iniciar
     sesión. Con «inicial», la primera página trae todo lo que puedes ver («Trayendo los datos…») y se vuelve a cargar.
   - Cada dispositivo guarda su copia (IndexedDB y localStorage) y sigue trabajando sin conexión. Lo que cambia aquí se
     anota en una cola (aprende-tecnologia:sincro-cola:<pestaña>) y se sube; lo que cambia en otros dispositivos llega
     por eventos del servidor y se escribe aquí. Si dos dispositivos cambian lo mismo, gana el cambio más reciente (en
     las bases, cada fila por separado; las páginas, completas).
   - Lo que no puedes ver llega como borrado (se quita de aquí); lo que no podías guardar vuelve en «denegados» con lo
     que hay en el servidor (o se quita) y se avisa una vez. Si cambian tus permisos (la «marca»), se vuelve a recibir
     todo. Si el servidor ya no reconoce tu sesión (401), se vuelve a «Iniciar sesión» (AT.sesion.vencida).
   - Se comparten: páginas, plantillas, papelera, bases, filas, historial de las filas, la empresa, el perfil y los
     folios. No se comparten: tus ajustes de lectura ni el historial de versiones.
   - Presencia: este dispositivo anuncia qué páginas tiene abiertas y recibe las de los demás que puedes ver
     (aprende-tecnologia:presencia-remota, que lee AT.datos.presencia); documento.js la usa para que una página no se
     edite en dos dispositivos a la vez.
   - Una sola pestaña sincroniza (Web Locks); las demás anotan su cola y se enteran por el canal de datos.js.
   - Muestra el estado en la barra superior y en «Tus datos». Expone AT.sincro. Se carga después de datos.js. */
(function(){
'use strict';
var AT=window.AT,D=AT.datos,$=AT.$,esc=AT.esc;
var HAY=!!document.querySelector('meta[name="onebook-servidor"]');
var PREF='aprende-tecnologia:',CFG=PREF+'servidor',ESTADO=PREF+'sincro-estado',REMOTA=PREF+'presencia-remota',COLA=PREF+'sincro-cola:';
var LS={empresa:1,perfil:1,folios:1};
var oyentes=[];
function leer(k){try{return JSON.parse(localStorage.getItem(k)||'null')}catch(e){return null}}
function cfg(){var c=leer(CFG);return c&&c.dispositivo&&AT.sesion&&AT.sesion.actual()?c:null}
function on(fn){oyentes.push(fn)}
function avisarEstado(){var e=estado();oyentes.forEach(function(f){try{f(e)}catch(x){}})}
function estado(){var e=leer(ESTADO)||{};var c=cfg(),s=AT.sesion&&AT.sesion.actual();e.conectado=!!c;e.dispositivo=c&&c.nombre||'';e.usuario=s&&s.usuario||'';return e}
if(!HAY||!D||!D.sincro){AT.sincro={hay:false,conectado:function(){return false},estado:function(){return null},on:function(){},ahora:function(){return Promise.resolve()},pendientes:function(){return 0}};return}

var setOrig=Storage.prototype.setItem,delOrig=Storage.prototype.removeItem;
function escribir(k,v){try{setOrig.call(localStorage,k,JSON.stringify(v))}catch(e){}}
function ahora(){return new Date().toISOString()}
var TAB=Math.random().toString(36).slice(2,10),aplicando=false;

/* ---------- La cola de cambios (una por pestaña, para no pisarse) ---------- */
function marcar(a,id){
  var k=COLA+TAB,c=leer(k)||{};c[a+'|'+id]=ahora();escribir(k,c);
}
function pendientes(){
  var m={};
  try{for(var i=0;i<localStorage.length;i++){var k=String(localStorage.key(i));if(k.indexOf(COLA)!==0)continue;var c=leer(k)||{};Object.keys(c).forEach(function(x){if(!m[x]||c[x]>m[x])m[x]=c[x]})}}catch(e){}
  return m;
}
function quitarDeCola(lote,p){
  try{
    var ks=[];for(var i=0;i<localStorage.length;i++){var k=String(localStorage.key(i));if(k.indexOf(COLA)===0)ks.push(k)}
    ks.forEach(function(k){var c=leer(k)||{},cambio=false;lote.forEach(function(x){if(c[x]&&c[x]<=p[x]){delete c[x];cambio=true}});if(cambio){if(Object.keys(c).length)escribir(k,c);else delOrig.call(localStorage,k)}});
  }catch(e){}
}
/* Lo que se escribe aquí: los almacenes (datos.js avisa) y las claves compartidas de localStorage */
D.sincro.alCambiar(function(a,ids){if(!cfg())return;ids.forEach(function(id){marcar(a,id)});programarSubida()});
function claveLS(k){return typeof k==='string'&&k.indexOf(PREF)===0&&LS[k.slice(PREF.length)]?k.slice(PREF.length):null}
Storage.prototype.setItem=function(k,v){
  var n=this===localStorage&&!aplicando?claveLS(k):null,antes=n?this.getItem(k):null;
  setOrig.call(this,k,v);
  if(n&&cfg()&&!D.sincro.pausado()&&antes!==String(v)){marcar('ls',n);programarSubida()}
};
Storage.prototype.removeItem=function(k){
  var n=this===localStorage&&!aplicando?claveLS(k):null,antes=n?this.getItem(k):null;
  delOrig.call(this,k);
  if(n&&cfg()&&!D.sincro.pausado()&&antes!==null){marcar('ls',n);programarSubida()}
};

/* ---------- Servidor ---------- */
function pedir(metodo,ruta,cuerpo){
  return fetch(ruta,{method:metodo,headers:{'Content-Type':'application/json'},body:cuerpo?JSON.stringify(cuerpo):undefined,cache:'no-store',credentials:'same-origin'}).then(function(r){
    if(r.status===401){var e=new Error('Tu sesión terminó.');e.sesion=true;throw e}
    if(!r.ok)throw new Error('El servidor respondió '+r.status);
    return r.json();
  });
}
function sinSesion(e){if(e&&e.sesion){if(AT.sesion)AT.sesion.vencida();return true}return false}
function ponerEstado(p){
  var e=leer(ESTADO)||{};Object.keys(p).forEach(function(k){e[k]=p[k]});
  e.pendientes=Object.keys(pendientes()).length;
  escribir(ESTADO,e);avisarEstado();
}

/* ---------- Subir ---------- */
var subiendo=false,otraVez=false,tSubir=null,lider=false,avisoDenegado=0;
function programarSubida(){if(!lider)return;ponerEstado({});clearTimeout(tSubir);tSubir=setTimeout(subir,300)}
/* forzar: también desde una pestaña que no sincroniza (por ejemplo, antes de crear una cuenta, la empresa debe estar
   ya en el servidor) */
function subir(forzar){
  var c=cfg();if(!c||!lider&&forzar!==true)return Promise.resolve();
  if(subiendo){otraVez=true;return Promise.resolve()}
  var p=pendientes(),keys=Object.keys(p);
  if(!keys.length){ponerEstado({});return Promise.resolve()}
  subiendo=true;otraVez=false;
  var lote=keys.slice(0,400);
  return Promise.all(lote.map(function(k){
    var i=k.indexOf('|'),a=k.slice(0,i),id=k.slice(i+1);
    if(a==='ls'){var v=localStorage.getItem(PREF+id);return {a:a,id:id,d:v,t:p[k]}}
    return D.sincro.leer(a,id).then(function(o){return {a:a,id:id,d:o===undefined?null:o,t:p[k]}});
  })).then(function(cambios){
    return pedir('POST','api/cambios',{dispositivo:c.dispositivo,cambios:cambios});
  }).then(function(r){
    quitarDeCola(lote,p);
    var den=r.denegados||[];
    if(den.length&&Date.now()-avisoDenegado>8000){
      avisoDenegado=Date.now();
      if(AT.aviso)AT.aviso(den.length===1?'Un cambio no se guardó: no tienes permiso para hacerlo.':den.length+' cambios no se guardaron: no tienes permiso para hacerlos.');
    }
    return aplicar((r.rechazados||[]).concat(den));
  }).then(function(){
    subiendo=false;ponerEstado({enLinea:true,ultima:ahora(),error:''});
    if(otraVez||keys.length>lote.length)return subir(forzar);
  },function(e){
    subiendo=false;
    if(sinSesion(e))return;
    ponerEstado({enLinea:false,error:e.message||'Sin conexión con el servidor'});
    clearTimeout(tSubir);tSubir=setTimeout(subir,8000);
  });
}

/* ---------- Bajar ---------- */
var bajando=false,otraBajada=false;
function bajar(){
  var c=cfg();if(!c||!lider)return Promise.resolve();
  if(bajando){otraBajada=true;return Promise.resolve()}
  bajando=true;otraBajada=false;
  return pedir('GET','api/cambios?desde='+(c.seq||0)+'&marca='+encodeURIComponent(c.marca||'')).then(function(r){
    var p=pendientes();
    /* Lo que tengo pendiente de subir no se pisa: al subirlo, el servidor decide quién gana (si cambiaron los
       permisos, sí: lo que ya no puedes ver se quita) */
    var lista=r.cambios.filter(function(x){return (x.por!==c.dispositivo||r.reinicio)&&(!p[x.a+'|'+x.id]||x.d==null&&r.reinicio)});
    return aplicar(lista).then(function(){
      var cc=cfg();if(cc){cc.seq=r.seq;cc.marca=r.marca||'';escribir(CFG,cc)}
      bajando=false;ponerEstado({enLinea:true,ultima:ahora(),error:''});
      if(r.mas||otraBajada)return bajar();
    });
  }).catch(function(e){bajando=false;if(sinSesion(e))return;ponerEstado({enLinea:false,error:e.message||'Sin conexión con el servidor'})});
}
/* Escribe lo que llegó: los almacenes con datos.js y las claves de localStorage (avisando a esta pestaña) */
function aplicar(lista){
  var por={};lista.forEach(function(x){(por[x.a]=por[x.a]||[]).push(x)});
  var p=Promise.resolve();
  Object.keys(por).forEach(function(a){
    if(a==='ls'){por[a].forEach(function(x){aplicarLS(x.id,x.d)});return}
    if(!D.sincro.almacenes[a])return;
    var ponen=por[a].filter(function(x){return x.d!=null}).map(function(x){return x.d}),quitan=por[a].filter(function(x){return x.d==null}).map(function(x){return x.id});
    p=p.then(function(){return D.sincro.aplicarRemoto(a,ponen,quitan)});
  });
  return p;
}
function aplicarLS(id,d){
  if(!LS[id])return;
  var k=PREF+id,antes=localStorage.getItem(k),v=d==null?null:String(d);
  /* Folios: se queda el número más alto de cada prefijo (para no repetir folios) */
  if(id==='folios'&&v!=null){
    var a={},b={};try{a=JSON.parse(antes||'{}')||{};b=JSON.parse(v)||{}}catch(e){}
    Object.keys(b).forEach(function(x){if(!(a[x]>=b[x]))a[x]=b[x]});v=JSON.stringify(a);
  }
  if(v===antes)return;
  aplicando=true;
  try{if(v==null)delOrig.call(localStorage,k);else setOrig.call(localStorage,k,v)}catch(e){}
  aplicando=false;
  if(id==='folios'&&d!=null&&v!==String(d))marcar('ls','folios');
  /* Las otras pestañas reciben el evento solas; esta, con uno igual */
  try{window.dispatchEvent(new StorageEvent('storage',{key:k,oldValue:antes,newValue:v,storageArea:localStorage}))}catch(e){}
  /* Tu nombre o tu rol cambiaron en la empresa: la sesión de este dispositivo se pone al día */
  if(id==='empresa'&&v&&AT.sesion){
    var s=AT.sesion.actual();
    try{var e=JSON.parse(v),yo=(e.personas||[]).filter(function(p){return p&&p.id===(s&&s.persona.id)&&!p.borrado})[0];
      if(s&&yo&&(yo.nombre!==s.persona.nombre||yo.rol!==s.persona.rol)){s.persona.nombre=yo.nombre;s.persona.rol=yo.rol;escribir(PREF+'sesion',s)}}catch(x){}
  }
}

/* ---------- Presencia ---------- */
var tPres=null;
function programarPresencia(){clearTimeout(tPres);tPres=setTimeout(presenciaYa,250)}
function presenciaYa(){
  var c=cfg();if(!c||!lider)return;
  pedir('POST','api/presencia',{dispositivo:c.dispositivo,nombre:c.nombre||'',entradas:D.presencia.locales()})
    .then(function(r){guardarRemota(r.presencias)},function(e){sinSesion(e)});
}
function guardarRemota(lista){
  var c=cfg();if(!c)return;
  escribir(REMOTA,{yo:c.dispositivo,lista:Array.isArray(lista)?lista:[],t:Date.now()});
  D.sincro.avisar({almacen:'presencia',remota:true});
}
D.on(function(c){if(c.almacen==='presencia'&&!c.remota&&lider)programarPresencia()});

/* ---------- Arrancar (solo la pestaña que sincroniza) ---------- */
var fuente=null;
function eventos(){
  var c=cfg();if(!c)return;
  if(fuente)try{fuente.close()}catch(e){}
  fuente=new EventSource('api/eventos');
  fuente.addEventListener('hola',function(){ponerEstado({enLinea:true,error:''});bajar().then(subir);presenciaYa()});
  fuente.addEventListener('cambios',function(e){var x={};try{x=JSON.parse(e.data)}catch(er){}if(x.por!==c.dispositivo)bajar()});
  fuente.addEventListener('presencia',function(e){try{guardarRemota(JSON.parse(e.data))}catch(er){}});
  fuente.onerror=function(){
    ponerEstado({enLinea:false});
    /* Si el servidor cerró la conexión (por ejemplo, la sesión ya no vale), el navegador no vuelve a intentar */
    if(fuente.readyState===2)setTimeout(function(){
      pedir('GET','api/estado').then(function(r){if(!r.sesion&&AT.sesion)AT.sesion.vencida();else eventos()},function(){setTimeout(eventos,5000)});
    },3000);
  };
}
function arrancar(){
  lider=true;
  var c=cfg();
  if(c&&c.inicial){
    /* Recién iniciada la sesión: trae todo lo que puedes ver y vuelve a cargar la página */
    pintarCargando();
    return traerTodo().then(function(){
      var cc=cfg();if(cc){delete cc.inicial;escribir(CFG,cc)}
      location.replace(location.pathname.split('/').pop()+location.search+location.hash);
    },function(e){if(!sinSesion(e))pintarCargando(e.message)});
  }
  eventos();
  setInterval(function(){bajar().then(subir)},30e3);
  setInterval(presenciaYa,15e3);
  addEventListener('online',function(){ponerEstado({enLinea:true});eventos();bajar().then(subir)});
  addEventListener('offline',function(){ponerEstado({enLinea:false})});
  addEventListener('storage',function(e){if(e.key&&e.key.indexOf(COLA)===0)programarSubida()});
  subir();
}
function traerTodo(){
  var c=cfg();c.seq=0;c.marca='';escribir(CFG,c);
  function paso(){return pedir('GET','api/cambios?desde='+(cfg().seq||0)+'&marca='+encodeURIComponent(cfg().marca||'')+'&limite=1000').then(function(r){
    return aplicar(r.cambios).then(function(){var cc=cfg();cc.seq=r.seq;cc.marca=r.marca||'';escribir(CFG,cc);pintarCargando(null,r.seq);return r.mas?paso():null});
  })}
  return paso();
}
function comoLider(fn){
  if(navigator.locks&&navigator.locks.request)navigator.locks.request('onebook-sincro',function(){fn();return new Promise(function(){})}).catch(function(){});
  else fn();
}

/* ---------- En la pantalla: el estado en la barra superior y la pantalla de carga ---------- */
function textoEstado(){
  var e=estado();
  if(!e.conectado)return {t:'Sin sesión',c:'sin',l:'Este dispositivo no tiene una sesión iniciada.'};
  if(e.enLinea===false)return {t:e.pendientes?'Sin conexión · '+e.pendientes:'Sin conexión',c:'mal',l:'Sin conexión con el servidor.'+(e.pendientes?' '+e.pendientes+(e.pendientes===1?' cambio espera':' cambios esperan')+' para subirse.':' Lo que hagas se guarda aquí y se sube al volver.')};
  if(e.pendientes)return {t:'Subiendo '+e.pendientes,c:'sub',l:'Subiendo '+e.pendientes+(e.pendientes===1?' cambio':' cambios')+' al servidor.'};
  return {t:'Al día',c:'ok',l:'Todo está al día en el servidor.'};
}
function pintarIndicador(){
  var bar=$('#topbar');if(!bar)return;
  var b=$('.sx-ind',bar);
  if(!b){
    b=document.createElement('button');b.type='button';b.className='sx-ind';
    var aa=$('#aaBtn',bar);bar.insertBefore(b,aa||null);
    b.addEventListener('click',function(){if(AT.tusDatos)AT.tusDatos.abrir()});
  }
  var x=textoEstado();
  b.className='sx-ind sx-'+x.c;b.setAttribute('aria-label',x.l);b.title=x.l;
  b.innerHTML='<i aria-hidden="true"></i><span>'+esc(x.t)+'</span>';
}
function pintarCargando(error,seq){
  var v=$('#sxCarga');
  if(!v){v=document.createElement('div');v.id='sxCarga';v.className='sx-carga';v.setAttribute('role','status');document.body.appendChild(v)}
  v.innerHTML=error?'<p><b>No se pudieron traer tus datos.</b> '+esc(error)+'</p><button class="btn" type="button" onclick="location.reload()">Intentar otra vez</button>':
    '<p><b>Trayendo tus datos…</b>'+(seq?' ('+seq+')':'')+'</p>';
}
window.addEventListener('storage',function(e){if(e.key===ESTADO||e.key===CFG){pintarIndicador();avisarEstado()}});
on(function(){pintarIndicador()});

AT.sincro={hay:true,conectado:function(){return !!cfg()},estado:estado,on:on,
  ahora:function(){return lider?bajar().then(subir):subir(true)},pendientes:function(){return Object.keys(pendientes()).length},
  presencias:function(){return D.presencia.remotas()},texto:textoEstado};

function iniciar(){
  pintarIndicador();
  if(cfg())comoLider(arrancar);
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',iniciar);else iniciar();
})();
