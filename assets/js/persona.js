/* OneBook: «Tu cuenta» (cuentas con usuario y contraseña; sesion.js). Se abre desde el pie de la barra lateral
   (#sidePersona): quién eres (nombre, usuario y rol), «Cambiar mi contraseña» (la actual y la nueva dos veces; cierra
   tus otras sesiones) y «Cerrar sesión», que antes sube lo pendiente y, si hay cambios que no se pudieron subir (sin
   conexión), pide confirmar: al cerrar sesión se borran los datos de este dispositivo. Expone AT.persona.abrir(abridor). */
(function(){
'use strict';
var AT=window.AT,$=AT.$,esc=AT.esc,ico=AT.ico,E=AT.empresa;
if(!E||!AT.sesion)return;

var dlg=null,abridor=null;
function rolTexto(p){
  var d=E.deptosDe(p.id).map(function(x){return x.depto.nombre});
  return E.ROLES[p.rol].nombre+(d.length?' · '+d.join(', '):'');
}
function crear(){
  dlg=document.createElement('dialog');
  dlg.className='atajos pe-dlg';dlg.setAttribute('aria-labelledby','peT');
  document.body.appendChild(dlg);
  dlg.addEventListener('close',function(){
    if(abridor&&abridor.isConnected&&abridor.focus)abridor.focus({preventScroll:true});
  });
  dlg.addEventListener('click',function(e){
    if(e.target===dlg){dlg.close();return}
    var b=e.target.closest('[data-pe]');if(!b||b.getAttribute('aria-disabled')==='true')return;
    var a=b.getAttribute('data-pe');
    if(a==='cerrar')dlg.close();
    else if(a==='salir')salir(b,false);
    else if(a==='salir-ya')salir(b,true);
    else if(a==='no-salir')pintar('[data-pe="salir"]');
  });
  dlg.addEventListener('submit',function(e){e.preventDefault();cambiar(e.target)});
}
function msg(t,err){var m=$('#peMsg',dlg);if(m){m.textContent=t||'';m.classList.toggle('err',!!err)}}
function pintar(foco){
  var s=AT.sesion.actual(),p=E.activa()||(s&&{id:s.persona.id,nombre:s.persona.nombre,rol:s.persona.rol||'miembro'});
  var h='<div class="at-h"><h2 id="peT">Tu cuenta</h2><button class="lec-x" type="button" data-pe="cerrar" aria-label="Cerrar">'+ico('close')+'</button></div>';
  if(p)h+='<p class="td-p pe-yo">'+AT.avatar(p)+'<span><b>'+esc(p.nombre||'Sin nombre')+'</b><small>Usuario: '+esc(s&&s.usuario||'')+(E.ROLES[p.rol]?' · '+esc(rolTexto(p)):'')+'</small></span></p>';
  h+='<form class="pe-f" novalidate><h3 class="pe-sub">Cambiar mi contraseña</h3>'+
    '<label class="campo-l"><span>Contraseña actual</span><input type="password" name="actual" autocomplete="current-password" maxlength="200" required></label>'+
    '<label class="campo-l"><span>Contraseña nueva <small>(al menos 8 caracteres)</small></span><input type="password" name="nueva" autocomplete="new-password" maxlength="200" required></label>'+
    '<label class="campo-l"><span>Repite la nueva</span><input type="password" name="nueva2" autocomplete="new-password" maxlength="200" required></label>'+
    '<div class="td-bt"><button class="btn" type="submit">'+ico('candado')+'Cambiar contraseña</button></div></form>'+
    '<div class="pe-salir" id="peSalir"><p class="pe-nota">Al cerrar sesión se borran tus datos de este dispositivo (siguen en el servidor). Así, quien use esta computadora después no ve lo tuyo.</p>'+
    '<div class="td-bt"><button class="btn danger" type="button" data-pe="salir">'+ico('salida')+'Cerrar sesión</button></div></div>'+
    '<p class="td-msg" id="peMsg" role="status"></p>';
  dlg.innerHTML=h;
  var f=foco&&$(foco,dlg)||$('[name="actual"]',dlg);
  if(f)f.focus();
}
function cambiar(f){
  var b=f.querySelector('[type="submit"]');if(b.getAttribute('aria-disabled')==='true')return;
  var a=f.actual.value,n=f.nueva.value,n2=f.nueva2.value;
  if(!a){msg('Escribe tu contraseña actual.',true);f.actual.focus();return}
  if(n.length<8){msg('La contraseña nueva lleva al menos 8 caracteres.',true);f.nueva.focus();return}
  if(n!==n2){msg('Las dos contraseñas nuevas no son iguales.',true);f.nueva2.focus();return}
  b.setAttribute('aria-disabled','true');msg('Cambiando…');
  AT.sesion.contrasena(a,n).then(function(){
    b.removeAttribute('aria-disabled');f.reset();
    msg('Listo: tu contraseña cambió. Tus otras sesiones se cerraron.');
  },function(err){
    b.removeAttribute('aria-disabled');
    if(err&&err.status===401){AT.sesion.vencida();return}
    msg(err&&err.status?err.message:'No se pudo conectar con el servidor.',true);f.actual.select();f.actual.focus();
  });
}
/* Antes de cerrar sesión se sube lo pendiente; si queda algo (sin conexión), se pide confirmar */
function salir(b,ya){
  b.setAttribute('aria-disabled','true');
  var guardar=AT.docGuardarYa?Promise.resolve().then(function(){return AT.docGuardarYa()}).catch(function(){}):Promise.resolve();
  guardar.then(function(){return ya||!AT.sincro?null:AT.sincro.ahora().catch(function(){})}).then(function(){
    var n=AT.sincro&&AT.sincro.pendientes?AT.sincro.pendientes():0;
    if(n&&!ya){
      b.removeAttribute('aria-disabled');
      $('#peSalir',dlg).innerHTML='<p class="pe-nota"><b>Hay '+n+(n===1?' cambio que no se ha':' cambios que no se han')+' subido</b> (sin conexión con el servidor). Si cierras sesión ahora, se pierden.</p>'+
        '<div class="td-bt"><button class="btn danger" type="button" data-pe="salir-ya">Cerrar sesión de todos modos</button><button class="btn" type="button" data-pe="no-salir">Cancelar</button></div>';
      $('[data-pe="no-salir"]',dlg).focus();
      return;
    }
    msg('Cerrando sesión…');
    return AT.sesion.salir();
  });
}
AT.persona={
  abrir:function(b){
    if(!dlg)crear();
    abridor=b||document.activeElement;
    if(!dlg.open)dlg.showModal();
    pintar();
  }
};
})();
