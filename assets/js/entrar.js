/* OneBook: la entrada (entrar.html). OneBook siempre funciona con su servidor (servidor/servidor.js):
   - Pregunta al servidor (AT.sesion.estado): sin servidor, explica que hace falta; con una sesión abierta, va al Inicio;
     sin empresa, «Crea tu empresa»; con empresa, «Iniciar sesión» (usuario y contraseña; ?vencida dice que la sesión
     terminó). Al entrar, sesion.js prepara este dispositivo (si tenía los datos de otra persona, se borran) y el Inicio
     trae lo que puedes ver.
   - «Crea tu empresa», un asistente en una sola página (el paso de elegir perfil se salta mientras haya uno solo):
     1. ¿Para qué usarás OneBook? (solo si hay más de un perfil)
     2. Tu empresa: nombre, giro, teléfono, tu nombre (quedas como propietario) y «Tengo empleados».
     3. Departamentos: los sugeridos según el giro (AT.empresa.sugeridos), ya marcados, y los que agregues.
     4. ¿Con qué empiezas? Las páginas sugeridas según el giro (AT.crear.sugeridas), ya marcadas.
     5. Tu cuenta: usuario y contraseña.
     «Crear mi empresa» arma el perfil y la empresa aquí (tú como propietario y responsable de cada departamento), los
     manda al servidor con tu cuenta (/api/arranque), crea las páginas marcadas (se suben solas) y abre el Inicio.
   - ?editar (desde «Tus datos» › «Cambiar tu espacio», solo para quien administra la empresa) abre lo que ya tienes:
     sin los pasos de departamentos y de cuenta; en el último se encienden o apagan los módulos. */
(function(){
'use strict';
var AT=window.AT,$=AT.$,$$=AT.$$,esc=AT.esc,ico=AT.ico,P=AT.perfil,E=AT.empresa;
var EDITAR=/[?&]editar\b/.test(location.search),VENCIDA=/[?&]vencida\b/.test(location.search),actual=P.actual();
var param=(/[?&]perfil=([a-z]+)/.exec(location.search)||[])[1];
var ICONOS={negocio:'pagos'};
/* Con un solo perfil no se pregunta: se empieza en «Tu empresa». Al editar no hay paso de departamentos */
var UNO=Object.keys(P.PERFILES).length===1;
var PASOS=[1,2,3,4,5].filter(function(n){return !(n===1&&UNO)&&!((n===3||n===5)&&EDITAR)});
var paso=PASOS[0],form=$('#enForm');

/* ---------- Qué se muestra: según el servidor ---------- */
function ver(id){
  ['enCarga','enSinServidor','enLogin','enForm'].forEach(function(x){$('#'+x).hidden=x!==id});
  $('#enLado').hidden=id!=='enForm'&&id!=='enLogin';
}
function mostrarLogin(texto){
  ver('enLogin');document.title='Iniciar sesión · OneBook';
  if(texto)$('#enLoginTxt').textContent=texto;
  $('#enUsuario').focus();
}
function revisar(){
  ver('enCarga');
  AT.sesion.estado().then(function(st){
    if(!st){ver('enSinServidor');$('#enSinT').focus();return}
    var s=AT.sesion.actual();
    if(st.sesion&&!EDITAR){
      /* Ya hay sesión: si este dispositivo ya es de esa persona, al Inicio; si no, se prepara y luego al Inicio */
      if(s&&s.persona.id===st.sesion.persona.id){location.replace('inicio.html'+location.hash);return}
      AT.sesion.prepararDispositivo({persona:st.sesion.persona,usuario:st.sesion.usuario,servidor:st.id,seq:0}).then(function(){location.replace('inicio.html'+location.hash)});
      return;
    }
    if(st.sesion&&EDITAR){
      /* Cambiar el espacio es cosa de quien administra la empresa */
      if(E&&E.existe()&&!E.esAdmin()){
        ver('enForm');form.hidden=true;
        form.insertAdjacentHTML('afterend','<div class="en-caja"><h1>Tu espacio</h1><p class="en-txt">Solo quien administra la empresa puede cambiar el espacio y sus herramientas.</p>'+
          '<p><a class="btn pri" href="inicio.html">Volver al Inicio</a></p></div>');
        return;
      }
      ver('enForm');mostrar(PASOS[0]===1?1:2,false);return;
    }
    if(!st.empresa){document.title='Crea tu empresa · OneBook';ver('enForm');mostrar(PASOS[0]===1&&!perfilElegido()?1:2);return}
    mostrarLogin(VENCIDA?'Tu sesión terminó. Vuelve a iniciar sesión.':'');
  });
}
$('#enReintentar').addEventListener('click',revisar);

/* ---------- Iniciar sesión ---------- */
function msgLogin(t,error){var m=$('#enLoginMsg');m.textContent=t;m.classList.toggle('error',!!error)}
$('#enLogin').addEventListener('submit',function(e){
  e.preventDefault();
  var b=$('#enEntrar');if(b.getAttribute('aria-disabled')==='true')return;
  var u=$('#enUsuario').value.trim(),c=$('#enContrasena').value;
  if(!u){msgLogin('Escribe tu usuario.',true);$('#enUsuario').focus();return}
  if(!c){msgLogin('Escribe tu contraseña.',true);$('#enContrasena').focus();return}
  b.setAttribute('aria-disabled','true');msgLogin('Entrando…');
  AT.sesion.entrar(u,c).then(function(r){
    return AT.sesion.prepararDispositivo({persona:r.persona,usuario:r.usuario,servidor:r.servidor,seq:r.seq});
  }).then(function(){
    location.replace('inicio.html'+location.hash);
  },function(err){
    b.removeAttribute('aria-disabled');
    msgLogin(err&&err.status?err.message:'No se pudo conectar con el servidor. Revisa tu conexión.',true);
    var i=$('#enContrasena');i.select();i.focus();
  });
});

/* ---------- Paso 1: los perfiles ---------- */
$('#enPerfiles').insertAdjacentHTML('beforeend',Object.keys(P.PERFILES).map(function(k){
  var p=P.PERFILES[k];
  return '<label class="en-op"><input type="radio" name="perfil" value="'+k+'">'+ico(ICONOS[k])+'<span><b>'+esc(p.nombre)+'</b><small>'+esc(p.desc)+'</small></span></label>';
}).join(''));
$('#enGiro').innerHTML=P.GIROS.map(function(g){return '<option value="'+g[0]+'">'+esc(g[1])+'</option>'}).join('');
function perfilElegido(){var r=$('input[name="perfil"]:checked',form);return r?r.value:''}
function elegirPerfil(k){var r=$('input[name="perfil"][value="'+k+'"]',form);if(r)r.checked=true}

/* Lo que ya tienes, al editar */
if(EDITAR&&actual){
  elegirPerfil(actual.perfil);
  /* Al editar, los módulos (también recursos humanos) se eligen en el último paso */
  $('.en-rh').hidden=true;
  var emp=E&&E.leer(),yo=E&&E.activa();
  if(actual.negocio){$('#enNegocio').value=emp&&emp.nombre||actual.negocio.nombre;$('#enGiro').value=actual.negocio.giro;$('#enTel').value=emp?emp.telefono:actual.negocio.telefono}
  $('#enNombre').value=yo&&yo.nombre||AT.datos.yo().nombre||actual.nombre;
  document.title='Tu espacio · OneBook';
  $('#enT1').textContent='¿Para qué usas OneBook?';
}else if(P.PERFILES[param])elegirPerfil(param);
if(UNO&&!perfilElegido())elegirPerfil(Object.keys(P.PERFILES)[0]);

/* ---------- Paso 3: departamentos ---------- */
var pintadoDeps='';
function opcionDepto(nombre,marcado){
  return '<label class="en-op en-dep"><input type="checkbox" name="depto" value="'+esc(nombre)+'"'+(marcado?' checked':'')+'>'+ico('deptos')+'<span><b>'+esc(nombre)+'</b></span></label>';
}
function norma(s){return String(s||'').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase().trim()}
function pintarDeptos(){
  var giro=$('#enGiro').value,rh=$('#enRh').checked,clave=giro+'|'+rh;
  if(clave===pintadoDeps)return;
  pintadoDeps=clave;
  /* Se conservan los que agregaste a mano (y lo que desmarcaste de los sugeridos) */
  var antes={};$$('input[name="depto"]',form).forEach(function(x){antes[norma(x.value)]={v:x.value,c:x.checked,mano:x.hasAttribute('data-mano')}});
  var sug=E.sugeridos(giro,rh),h=sug.map(function(n){var a=antes[norma(n)];return opcionDepto(n,a?a.c:true)});
  Object.keys(antes).forEach(function(k){if(antes[k].mano&&!sug.some(function(n){return norma(n)===k}))h.push(opcionDepto(antes[k].v,antes[k].c).replace('name="depto"','name="depto" data-mano'))});
  $$('.en-op',$('#enDeptos')).forEach(function(x){x.remove()});
  $('#enDeptos').insertAdjacentHTML('beforeend',h.join(''));
}
function agregarDepto(){
  var i=$('#enDepNuevo'),n=i.value.replace(/\s+/g,' ').trim();
  if(!n){mensaje('Escribe el nombre del departamento.',true);i.focus();return}
  var ya=$$('input[name="depto"]',form).filter(function(x){return norma(x.value)===norma(n)})[0];
  if(ya){ya.checked=true;mensaje('Ese departamento ya está en la lista.');i.value='';i.focus();return}
  if($$('input[name="depto"]',form).length>=30){mensaje('Por ahora, hasta 30 departamentos; agrega más en «Tu empresa».',true);return}
  $('#enDeptos').insertAdjacentHTML('beforeend',opcionDepto(n,true).replace('name="depto"','name="depto" data-mano'));
  i.value='';i.focus();
  mensaje('Departamento '+n+' agregado.');
}
$('#enDepAgregar').addEventListener('click',agregarDepto);
$('#enDepNuevo').addEventListener('keydown',function(e){if(e.key==='Enter'){e.preventDefault();agregarDepto()}});

/* ---------- Paso 4: páginas para empezar y, al editar, los módulos ---------- */
var pintado4='';
function pintarPaso4(){
  var k=perfilElegido(),giro=$('#enGiro').value,rh=k==='negocio'&&!EDITAR&&$('#enRh').checked,clave=k+'|'+giro+'|'+rh;
  if(clave===pintado4)return;
  pintado4=clave;
  var sug=AT.crear.sugeridas(k,giro,rh);
  $$('.en-op',$('#enPlantillas')).forEach(function(x){x.remove()});
  $('#enPlantillas').insertAdjacentHTML('beforeend',sug.map(function(s){
    var t=AT.tiposDoc[s.tipo];
    return '<label class="en-op en-pl"><input type="checkbox" name="plantilla" value="'+s.tipo+'"'+(s.marcado&&!EDITAR?' checked':'')+'>'+ico(t.icono)+
      '<span><b>'+esc(t.nombre)+'</b><small>'+esc(t.desc)+'</small></span></label>';
  }).join(''));
  $('#enT4Txt').textContent=EDITAR?'Si quieres, crea también algunas de estas páginas. Lo que ya tienes no cambia.':
    'Te creamos estas páginas para empezar. Quita las que no quieras; después puedes crear más con «Crear».';
  if(EDITAR){
    var mods=actual&&actual.perfil===k?actual.modulos:P.PERFILES[k].modulos;
    $$('.en-op',$('#enModulos')).forEach(function(x){x.remove()});
    $('#enModulos').insertAdjacentHTML('beforeend',Object.keys(P.MODULOS).map(function(m){
      var md=P.MODULOS[m];
      return '<label class="en-op en-mod"><input type="checkbox" name="modulo" value="'+m+'"'+(mods.indexOf(m)>=0?' checked':'')+'>'+
        '<span><b>'+esc(md.nombre)+'</b><small>'+esc(md.desc)+'</small></span></label>';
    }).join(''));
    $('#enModulos').hidden=false;
  }
}

/* ---------- Pasos ---------- */
function mostrar(n,foco){
  paso=n;
  $$('.en-sec',form).forEach(function(s){s.hidden=+s.getAttribute('data-paso')!==n});
  if(n===3)pintarDeptos();
  if(n===4)pintarPaso4();
  if(n===5&&!$('#enNuevoUsuario').value)$('#enNuevoUsuario').value=AT.sesion.sugerirUsuario($('#enNombre').value);
  var i=PASOS.indexOf(n);
  $('#enPaso').textContent='Paso '+(i+1)+' de '+PASOS.length;
  $('#enAvance').style.width=Math.round((i+1)/PASOS.length*100)+'%';
  $('#enAtras').hidden=i===0;
  $('#enSig').textContent=i<PASOS.length-1?'Siguiente':EDITAR?'Guardar cambios':'Crear mi empresa';
  mensaje('');
  if(foco!==false){var h=$('#enT'+n);h.focus({preventScroll:true});window.scrollTo(0,0)}
}
function siguiente(){return PASOS[PASOS.indexOf(paso)+1]}
function mensaje(t,error){var m=$('#enMsg');m.textContent=t;m.classList.toggle('error',!!error)}

$('#enAtras').addEventListener('click',function(){var i=PASOS.indexOf(paso);if(i>0)mostrar(PASOS[i-1])});
form.addEventListener('submit',function(e){
  e.preventDefault();
  if($('#enSig').getAttribute('aria-disabled')==='true')return;
  if(paso===1){
    if(!perfilElegido()){mensaje('Elige una opción para seguir.',true);var r=$('input[name="perfil"]',form);if(r)r.focus();return}
  }else if(paso===2){
    if(!$('#enNegocio').value.trim()){mensaje('Escribe el nombre de tu empresa.',true);$('#enNegocio').focus();return}
    if(!$('#enNombre').value.trim()){mensaje('Escribe tu nombre: así te verá tu equipo.',true);$('#enNombre').focus();return}
  }else if(paso===5){
    var u=$('#enNuevoUsuario').value.trim().toLowerCase(),c1=$('#enNuevaContrasena').value,c2=$('#enNuevaContrasena2').value;
    if(!AT.sesion.usuarioValido(u)){mensaje('El usuario lleva de 3 a 40 letras sin acentos, números, punto, guion o guion bajo (por ejemplo, lupita.hernandez).',true);$('#enNuevoUsuario').focus();return}
    if(c1.length<8){mensaje('La contraseña lleva al menos 8 caracteres.',true);$('#enNuevaContrasena').focus();return}
    if(c1!==c2){mensaje('Las dos contraseñas no son iguales.',true);$('#enNuevaContrasena2').focus();return}
  }
  if(siguiente())mostrar(siguiente());
  else terminar();
});
/* Cambiar de perfil en el paso 1 deja el último paso por rehacer */
form.addEventListener('change',function(e){if(e.target.name==='perfil'){mensaje('');pintado4=''}});

/* ---------- Crear (o guardar) la empresa ---------- */
function guardarEmpresa(nombre,giro,tel,tuNombre){
  if(EDITAR){
    if(E.existe())E.cambiarDatos({nombre:nombre,giro:giro,telefono:tel});
    AT.datos.cambiarYo({nombre:tuNombre});
    return;
  }
  var deps=$$('input[name="depto"]:checked',form).map(function(x){return x.value});
  if(!E.existe()||E.automatica()){E.crear({nombre:nombre,giro:giro,telefono:tel,tuNombre:tuNombre,departamentos:deps});return}
  /* Ya había una empresa (por ejemplo, de un respaldo): se le agregan los datos y los departamentos que falten */
  if(!E.esAdmin())return;
  E.cambiarDatos({nombre:nombre,giro:giro,telefono:tel});
  var ya=E.departamentos().map(function(d){return norma(d.nombre)});
  deps.forEach(function(n){if(ya.indexOf(norma(n))<0)E.agregarDepto({nombre:n})});
}
function terminar(){
  var k=perfilElegido(),boton=$('#enSig');
  var modulos=EDITAR?$$('input[name="modulo"]:checked',form).map(function(x){return x.value}):
    P.PERFILES[k].modulos.concat(k==='negocio'&&$('#enRh').checked?['rh']:[]);
  var nombre=$('#enNegocio').value,giro=$('#enGiro').value,tel=$('#enTel').value,tuNombre=$('#enNombre').value;
  var tipos=$$('input[name="plantilla"]:checked',form).map(function(x){return x.value});
  var p=P.guardar({perfil:k,modulos:modulos,nombre:tuNombre,creado:actual&&actual.creado,
    negocio:k==='negocio'?{nombre:nombre,giro:giro,telefono:tel}:null});
  if(!p){mensaje('No se pudo guardar en este navegador. Revisa que no esté en modo privado o sin espacio.',true);return}
  try{guardarEmpresa(nombre,giro,tel,tuNombre)}
  catch(err){mensaje(err&&err.message||'No se pudo guardar tu empresa.',true);return}
  boton.setAttribute('aria-disabled','true');
  /* Se pide aquí, durante el clic: algunos navegadores solo lo permiten así */
  AT.datos.pedirPersistencia();
  var listo=EDITAR?Promise.resolve():crearEnServidor(p);
  listo.then(function(){
    mensaje(tipos.length?'Creando tus páginas…':'Guardando…');
    return tipos.reduce(function(pr,t){
      return pr.then(function(){var d=AT.crear.armar(t,{sala:AT.empresa&&AT.empresa.GENERAL});return d?AT.datos.documentos.guardar(d,{conservarFecha:true}):null});
    },Promise.resolve());
  }).then(function(){
    location.href='inicio.html'+location.hash;
  },function(err){
    boton.removeAttribute('aria-disabled');
    if(err&&err.empresaExiste){mostrarLogin('Esta empresa ya existe en el servidor: inicia sesión.');return}
    mensaje(err&&err.antes?err.message:'Tu empresa se creó, pero no se pudieron crear las páginas: '+(err&&err.message||'inténtalo otra vez')+'.',true);
  });
}
/* La empresa y tu cuenta van al servidor; si no se puede, se deshace lo de aquí */
function crearEnServidor(perfil){
  var emp=null;try{emp=JSON.parse(localStorage.getItem('aprende-tecnologia:empresa')||'null')}catch(e){}
  mensaje('Creando tu empresa…');
  return AT.sesion.arrancar({empresa:emp,perfil:perfil,usuario:$('#enNuevoUsuario').value.trim().toLowerCase(),contrasena:$('#enNuevaContrasena').value}).then(function(r){
    return AT.sesion.prepararDispositivo({persona:r.persona,usuario:r.usuario,servidor:r.servidor,seq:r.seq},{nueva:true});
  },function(err){
    try{localStorage.removeItem('aprende-tecnologia:empresa');localStorage.removeItem('aprende-tecnologia:perfil')}catch(e){}
    var e=new Error(err&&err.status?err.message:'No se pudo conectar con el servidor. Revisa tu conexión.');e.antes=true;e.empresaExiste=err&&err.status===409;
    throw e;
  });
}

revisar();
})();
