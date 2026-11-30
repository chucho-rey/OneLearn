/* OneBook: bloque «Base de datos» (fase F6; el motor está en bases.js).
   El bloque guarda solo {base, vista}: la base vive aparte (AT.datos.bases y AT.datos.filas). Si llega con
   {semilla} y sin base (una plantilla, un duplicado), la base se crea al abrir la página y el bloque se queda con
   su id. Se usa igual al editar y al leer (en tus documentos): los datos se guardan al momento, sin tocar el texto
   de la página. Al imprimir se dibuja la vista elegida como tabla (imprimir.js lee antes las bases).
   - Vistas guardadas (pestañas): tabla, tablero (por una columna de selección), galería y calendario (por una
     fecha); cada una con su búsqueda, filtro, orden en dos niveles, agrupar (con subtotales) y columnas ocultas.
   - Columnas: nombre, tipo, opciones, relación, dato de la relación, suma de otra base, fórmula, en pesos, total al
     pie (suma, promedio o conteo, de lo que se ve), negritas, resaltado, mover y eliminar.
   - Ficha de cada fila, con las filas de otras bases que se relacionan con ella.
   - Deshacer y rehacer (Ctrl+Z, Ctrl+Y o Ctrl+Mayús+Z dentro de la base), importar y exportar CSV.
   Registra el nodo del editor, su dibujo al leer, su texto y su Markdown, y «/base». Expone AT.basedatos. */
(function(){
'use strict';
var AT=window.AT,B=AT.bases;
if(!B)return;
var $=AT.$,$$=AT.$$,esc=AT.esc,ico=AT.ico;
var ICONO_TIPO={texto:'Aa',numero:'#',moneda:'$',fecha:'📅',seleccion:'▾',multiple:'☰',casilla:'☑',telefono:'☎',relacion:'↗',referencia:'↳',formula:'ƒ',suma:'Σ',consecutivo:'№',saldo:'⚖'};
var NOMBRE_TIPO={};B.TIPOS.forEach(function(t){NOMBRE_TIPO[t[0]]=t[1]});
var VISTAS=[['tabla','Tabla'],['tablero','Tablero'],['galeria','Galería'],['calendario','Calendario']];
var MESES=['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];
function opciones(l,v){return l.map(function(o){return '<option value="'+esc(o[0])+'"'+(String(o[0])===String(v)?' selected':'')+'>'+esc(o[1])+'</option>'}).join('')}
function hoy(){var d=new Date();return d.getFullYear()+'-'+('0'+(d.getMonth()+1)).slice(-2)+'-'+('0'+d.getDate()).slice(-2)}
function dialogo(clase,titulo,html){
  var d=document.createElement('dialog');
  d.className='atajos bd-dlg '+clase;d.setAttribute('aria-labelledby','bdT'+clase);
  d.innerHTML='<div class="at-h"><h2 id="bdT'+clase+'">'+esc(titulo)+'</h2><button class="lec-x" type="button" data-cerrar aria-label="Cerrar">'+ico('close')+'</button></div>'+html;
  document.body.appendChild(d);
  d.addEventListener('click',function(e){if(e.target===d||e.target.closest('[data-cerrar]'))d.close()});
  return d;
}

/* =====================================================================================
   La base en una página: montar(raiz, op)
   op: {base, vista, semilla, editable, alCambiar({base, vista}) para guardar el bloque}
   ===================================================================================== */
/* Las bases que se están creando desde su semilla, por bloque (si el editor arma el bloque dos veces, se crea una sola) */
/* ---------- Historial de las filas (lo anota bases.js; aquí se muestra) ---------- */
function cuandoH(t){
  var d=new Date(t),h=new Date();if(isNaN(d))return '';
  var hora=d.toLocaleTimeString('es-MX',{hour:'numeric',minute:'2-digit'});
  if(d.toDateString()===h.toDateString())return 'Hoy, '+hora;
  var ay=new Date(h);ay.setDate(h.getDate()-1);
  if(d.toDateString()===ay.toDateString())return 'Ayer, '+hora;
  return d.toLocaleDateString('es-MX',{day:'numeric',month:'short',year:d.getFullYear()===h.getFullYear()?undefined:'numeric'})+', '+hora;
}
/* El texto de un valor guardado de una columna (vacío, casilla, relación…) */
function valorH(b,c,val){
  if(val==null||val===''||(Array.isArray(val)&&!val.length))return 'vacío';
  if(c.tipo==='casilla')return val?'Sí':'No';
  try{var o={};o[c.id]=val;var t=B.texto(b,{id:'h-x',base:b.id,v:o},c);return t===''?String(val):String(t)}catch(e){return String(val)}
}
var CREANDO={};
function montar(raiz,op){
  var b=null,vistaId=op.vista||'',busca='',deshacer=[],rehacer=[],quitar=null,vivo=true,esperaTexto={},antesTexto={};
  /* Como Excel (ver «Tabla como Excel», abajo): modo de la celda, columna donde empezó Tab, rango y valor al entrar */
  var modo='nav',colTab=null,rango=null,origen=null,restaurando=false,porPuntero=false,arrastre=null,pintando=false,navegando=false;
  var ed=!!op.editable;
  raiz.classList.add('bd');
  raiz.innerHTML='<p class="hint bd-cargando">Cargando la base de datos…</p>';
  function vista(){return b.vistas.filter(function(v){return v.id===vistaId})[0]||b.vistas[0]}
  function visibles(v){return b.columnas.filter(function(c,i){return i===0||v.ocultas.indexOf(c.id)<0})}
  function fila(id){return B.fila(b.id,id)}
  /* ---------- Cargar (o crear desde la semilla) ---------- */
  var arranque;
  if(op.base)arranque=B.cargar(op.base);
  else if(op.semilla&&ed){
    var clave=op.clave||JSON.stringify(op.semilla).length+'|'+(op.semilla.nombre||'');
    /* Con rol (el inventario, fase F7): la base de ese rol del espacio, la misma en todas las páginas */
    var rol=op.semilla.rol&&AT.inventario&&AT.inventario.ROLES.indexOf(op.semilla.rol)>=0;
    /* Otros roles (los del Cedis, fase F8) se registran en AT.bases.porRol */
    var porRol=op.semilla.rol&&B.porRol&&B.porRol[op.semilla.rol];
    if(!CREANDO[clave])CREANDO[clave]=porRol?porRol(AT.docActual&&AT.docActual.id):rol?AT.inventario.base(op.semilla.rol,AT.docActual&&AT.docActual.id):B.crear(op.semilla,AT.docActual&&AT.docActual.id);
    arranque=CREANDO[clave].then(function(x){
      var vi=x&&op.semilla.vista&&x.vistas.some(function(w){return w.id===op.semilla.vista})?op.semilla.vista:x&&x.vistas[0].id;
      if(x){vistaId=vi;if(op.alCambiar)op.alCambiar({base:x.id,vista:vi,semilla:null})}
      return x;
    });
  }else arranque=Promise.resolve(null);
  arranque.then(function(x){
    if(!vivo)return;
    if(!x){raiz.innerHTML='<p class="hint">'+(op.semilla?'Abre esta página para preparar su base de datos.':'No se encontró esta base de datos en este dispositivo.')+'</p>';return}
    b=x;if(!b.vistas.some(function(v){return v.id===vistaId}))vistaId=b.vistas[0].id;
    pintar();
    if(op.enfocar){var t=$('.bd-nombre',raiz);if(t){t.focus();t.select()}}
    quitar=B.on(function(c){if(!vivo||!b)return;if(c.base===b.id||b.columnas.some(function(k){return k.base===c.base})){b=B.base(b.id)||b;if(!raiz.contains(document.activeElement)||c.tipo==='base'&&!enDialogo())pintar(marca())}});
  },function(){raiz.innerHTML='<p class="hint">No se pudo leer la base de datos.</p>'});
  function enDialogo(){return !!document.querySelector('dialog.bd-dlg[open]')}

  /* ---------- Pintar ---------- */
  function pintar(foco){
    if(!b)return;
    var v=vista(),fs=B.filasVista(b,v,busca),total=B.filas(b.id).length;
    /* Al volver a dibujar, la tabla se queda donde estaba (antes regresaba a la izquierda con cada Tab) */
    var sc0=$('.bd-scroll',raiz),izq=sc0?sc0.scrollLeft:0;
    raiz.setAttribute('data-bd',b.id);
    pintando=true;
    raiz.innerHTML=
      '<div class="bd-cab">'+(ed?'<input class="bd-nombre" type="text" data-bd-nombre value="'+esc(b.nombre)+'" aria-label="Nombre de la base de datos">':'<h3 class="bd-nombre-t">'+esc(b.nombre)+'</h3>')+
        '<span class="bd-n">'+(fs.length===total?total+(total===1?' fila':' filas'):fs.length+' de '+total+' filas')+'</span></div>'+
      '<div class="bd-vistas" role="tablist" aria-label="Vistas de '+esc(b.nombre)+'">'+b.vistas.map(function(x){
        return '<button type="button" role="tab" class="bd-vt" data-vista="'+esc(x.id)+'" aria-selected="'+(x.id===v.id)+'" tabindex="'+(x.id===v.id?0:-1)+'">'+esc(x.nombre)+'</button>';
      }).join('')+(ed?'<button type="button" class="bd-vt bd-vmas" data-acc="nuevaVista" aria-label="Nueva vista" title="Nueva vista">+</button>':'')+'</div>'+
      (ed?'<div class="bd-barra"><label class="vh" for="'+raiz.id+'-q">Buscar en '+esc(b.nombre)+'</label>'+
        '<input type="search" class="bd-buscar" id="'+raiz.id+'-q" placeholder="Buscar" value="'+esc(busca)+'" data-bd-buscar>'+
        '<button type="button" class="btn" data-acc="vista">Ajustar vista</button>'+
        '<button type="button" class="btn bd-mas" data-acc="mas" aria-label="Más opciones de la base" aria-haspopup="menu">'+ico('puntos')+'</button>'+
        '<button type="button" class="btn pri" data-acc="nuevaFila">+ Nueva</button></div>':'')+
      resumenVista(v)+franjaSaldo()+
      '<div class="bd-cuerpo">'+(v.tipo==='tablero'?tablero(v,fs):v.tipo==='galeria'?galeria(v,fs):v.tipo==='calendario'?calendario(v,fs):tabla(v,fs))+'</div>'+
      '<p class="bd-msg" role="status"></p>';
    pintando=false;
    var sc=$('.bd-scroll',raiz);
    if(sc){
      fijar(sc);
      sc.addEventListener('scroll',function(){fijar(sc)},{passive:true});
      sc.scrollLeft=izq;
    }
    pintarRango();
    enfocar(foco);
  }
  /* Saldo inicial, ingresos, egresos y saldo final (si la base tiene una columna de saldo acumulado) */
  function franjaSaldo(){
    var sc=b.columnas.filter(function(c){return c.tipo==='saldo'})[0],r=sc&&B.resumenSaldo(b,sc);
    if(!r)return '';
    var ini=ed?'<input type="text" inputmode="decimal" class="bd-in bd-num bd-ini" data-saldo-ini="'+esc(sc.id)+'" value="'+esc(B.dinero(r.inicial))+'" aria-label="Saldo inicial">':'<b>'+esc(B.dinero(r.inicial))+'</b>';
    return '<dl class="bd-saldo" aria-label="Resumen de '+esc(sc.nombre)+'">'+
      '<div><dt>Saldo inicial</dt><dd>'+ini+'</dd></div>'+
      '<div><dt>Ingresos</dt><dd class="bd-ing">+ '+esc(B.dinero(r.ingresos))+'</dd></div>'+
      '<div><dt>Egresos</dt><dd class="bd-egr">− '+esc(B.dinero(r.egresos))+'</dd></div>'+
      '<div class="bd-fin"><dt>Saldo final</dt><dd'+(r.final<0?' class="neg"':'')+'>'+esc(B.dinero(r.final))+'</dd></div></dl>';
  }
  function resumenVista(v){
    var p=[];
    if(v.q)p.push('Busca «'+esc(v.q)+'»');
    var fc=v.f&&B.col(b,v.f.col);
    if(fc)p.push('Filtro: '+esc(fc.nombre)+' '+esc((B.OPS.filter(function(o){return o[0]===v.f.op})[0]||B.OPS[0])[1])+(v.f.op==='vacio'||v.f.op==='novacio'?'':' «'+esc(v.f.val)+'»'));
    var sc=v.s&&B.col(b,v.s.col),sc2=v.s2&&B.col(b,v.s2.col);
    if(sc)p.push('Orden: '+esc(sc.nombre)+(v.s.dir===-1?' (de mayor a menor)':'')+(sc2?', luego '+esc(sc2.nombre)+(v.s2.dir===-1?' (de mayor a menor)':''):''));
    var gc=v.tipo==='tabla'&&v.agrupar&&B.col(b,v.agrupar);
    if(gc)p.push('Agrupada por '+esc(gc.nombre));
    return p.length?'<p class="bd-res">'+p.join(' · ')+'</p>':'';
  }
  /* El editor de una celda (o su texto, si no se puede editar) */
  function celda(c,f,extra){
    var v=B.valor(b,f,c),t=B.texto(b,f,c),et=esc(c.nombre+' de '+(B.titulo(b,f)||'la fila nueva')),a=' data-c="'+esc(c.id)+'" data-f="'+esc(f.id)+'" aria-label="'+et+'"'+(extra||'');
    if(B.CALCULADO[c.tipo]||B.SOLO_LEER[c.tipo]||!ed){
      var neg=typeof v==='number'&&v<0,err=typeof v==='string'&&v.charAt(0)==='#';
      /* Al editar, la celda calculada recibe el foco con las flechas (para ver o copiar su valor, como en Excel) */
      return '<output class="bd-calc'+(neg?' neg':'')+(err?' err':'')+(B.esNumerica(b,c)?' bd-num':'')+'" data-calc="'+esc(c.id)+'" data-f="'+esc(f.id)+'"'+(ed?' tabindex="-1"':'')+(err?' title="'+esc(errorTexto(t))+'"':'')+'>'+esc(t)+'</output>';
    }
    switch(c.tipo){
      case 'numero':return '<input type="text" inputmode="decimal" class="bd-in bd-num"'+a+' value="'+esc(v===''?'':String(v))+'">';
      case 'moneda':return '<input type="text" inputmode="decimal" class="bd-in bd-num"'+a+' value="'+esc(v===''?'':B.dinero(v))+'">';
      case 'fecha':return '<input type="date" class="bd-in"'+a+' value="'+esc(v)+'">';
      case 'casilla':return '<input type="checkbox" class="bd-cas"'+a+(v?' checked':'')+'>';
      case 'seleccion':{
        var ops=B.opciones(c).slice();if(v&&ops.indexOf(v)<0)ops.push(v);
        return '<select class="bd-in bd-sel" data-tono="'+tonoDe(c,v,ops.indexOf(v))+'"'+a+'><option value=""></option>'+ops.map(function(o){return '<option'+(o===v?' selected':'')+'>'+esc(o)+'</option>'}).join('')+'</select>';
      }
      case 'multiple':return '<button type="button" class="bd-in bd-multi" data-multi'+a+'>'+(t?esc(t):'<span class="bd-vacio">—</span>')+'</button>';
      case 'relacion':{
        var tb=B.base(c.base);
        if(!tb)return '<span class="bd-calc err" title="La base relacionada no está en este dispositivo">#REF</span>';
        var rs=B.filas(tb.id).map(function(x){return [x.id,B.titulo(tb,x)||'Sin nombre']}).sort(function(x,y){return x[1].localeCompare(y[1],'es')});
        return '<select class="bd-in bd-rel"'+a+'><option value=""></option>'+opciones(rs,v)+'</select>';
      }
      case 'telefono':return '<input type="tel" class="bd-in"'+a+' value="'+esc(v)+'">';
      default:return '<input type="text" class="bd-in'+(c===b.columnas[0]?' bd-tit':'')+'"'+a+' value="'+esc(v)+'">';
    }
  }
  /* El color de una opción de selección: por lo que dice (pagado, pendiente, vencido) o, si no, por su lugar */
  function tono(o,i){
    var s=String(o||'').toLowerCase();if(!s)return '';
    if(/^(sin|no) |pendiente|por (pagar|cobrar|surtir)|falta/.test(s))return 'aviso';
    if(/pagad|recibid|hech|complet|terminad|entregad|activ|^s[ií]$/.test(s))return 'bien';
    if(/vencid|cancelad|urgente|atrasad|^baja/.test(s))return 'mal';
    return ['a','b','c'][Math.max(0,i)%3];
  }
  /* Un departamento lleva el color que tiene en «Tu empresa» */
  var TONO_DEP={acento:'a',morado:'b',verde:'bien',ambar:'aviso',rojo:'mal',gris:'c'};
  function tonoDe(c,o,i){
    if(c&&c.origen==='departamentos'&&AT.empresa&&o){
      var d=AT.empresa.departamentos().filter(function(x){return x.nombre===o})[0];
      if(d)return TONO_DEP[d.color]||'c';
    }
    return tono(o,i);
  }
  function errorTexto(t){return t==='#REF'?'Una columna o una base que usa ya no existe':t==='#CICLO'?'Se usa a sí misma':t==='#ERROR'?'La fórmula está mal escrita o divide entre cero':''}
  function claseCol(c){return (c.negritas?' bd-neg':'')+(c.resaltado?' bd-res-c':'')+(B.esNumerica(b,c)?' bd-num-c':'')}
  /* Formato condicional: la celda lleva el tono de su regla (y se vuelve a revisar al cambiar los valores) */
  function tonoTd(c,f){if(!c.colores||!c.colores.length)return '';var t=B.tonoCelda(b,f,c);return (t?' bd-t-'+t:'')+'" data-tc="'+esc(c.id)+'" data-tf="'+esc(f.id)}
  /* ---------- Tabla ---------- */
  function tabla(v,fs){
    var cols=visibles(v),gc=v.agrupar&&B.col(b,v.agrupar);
    var cab='<thead><tr><th class="bd-abrir"><span class="vh">Abrir</span></th>'+cols.map(function(c,i){
      return '<th scope="col" class="'+claseCol(c)+(i?'':' bd-fija')+'">'+(ed?'<button type="button" class="bd-th" data-col="'+esc(c.id)+'" title="'+esc(NOMBRE_TIPO[c.tipo])+'">':'<span class="bd-th">')+
        '<span class="bd-tipo" aria-hidden="true">'+ICONO_TIPO[c.tipo]+'</span>'+esc(c.nombre||'Sin nombre')+(ed?'<span class="vh"> ('+esc(NOMBRE_TIPO[c.tipo])+'). Opciones de la columna</span></button>':'</span>')+'</th>';
    }).join('')+(ed?'<th class="bd-nc"><button type="button" class="bd-th" data-acc="nuevaCol" aria-label="Nueva columna" title="Nueva columna">+</button></th>':'')+'</tr></thead>';
    function filaHtml(f){
      return '<tr data-fila="'+esc(f.id)+'"><td class="bd-abrir"><button type="button" class="bd-ab" data-ficha="'+esc(f.id)+'" aria-label="Abrir la ficha de «'+esc(B.titulo(b,f)||'Sin nombre')+'»" title="Abrir ficha">'+ico('expand')+'</button></td>'+
        cols.map(function(c,i){return '<td class="'+claseCol(c)+(i?'':' bd-fija')+tonoTd(c,f)+'">'+celda(c,f)+'</td>'}).join('')+(ed?'<td></td>':'')+'</tr>';
    }
    function pie(filas,clase,etiqueta){
      if(!cols.some(function(c){return c.pie}))return '';
      return '<tr class="'+clase+'"><td class="bd-abrir">'+(etiqueta||'')+'</td>'+cols.map(function(c,i){
        var t=B.total(b,filas,c);
        return '<td class="'+claseCol(c)+(i?'':' bd-fija')+'">'+(t?'<span class="bd-pie-e">'+esc(B.PIES.filter(function(p){return p[0]===c.pie})[0][1])+'</span> <b class="'+(t.v<0?'neg':'')+'" data-total="'+esc(c.id)+'">'+esc(B.totalTexto(t))+'</b>':'')+'</td>';
      }).join('')+(ed?'<td></td>':'')+'</tr>';
    }
    var cuerpo;
    if(gc){
      cuerpo=B.agrupar(b,fs,gc.id).map(function(g){
        return '<tbody class="bd-g"><tr class="bd-grupo"><th colspan="'+(cols.length+(ed?2:1))+'" scope="rowgroup">'+esc(g.clave||'Sin '+gc.nombre.toLowerCase())+' <span class="bd-gn">'+g.filas.length+'</span></th></tr>'+
          g.filas.map(filaHtml).join('')+pie(g.filas,'bd-sub','<span class="vh">Subtotal</span>')+'</tbody>';
      }).join('');
    }else cuerpo='<tbody>'+fs.map(filaHtml).join('')+'</tbody>';
    var vacio=!fs.length?'<p class="hint bd-vacia">'+(B.filas(b.id).length?'Ninguna fila coincide con la búsqueda o el filtro.':'Todavía no hay filas. '+(ed?'Toca «+ Nueva» para agregar la primera.':''))+'</p>':'';
    return '<div class="bd-scroll"><table class="bd-tabla"><caption class="vh">'+esc(b.nombre)+'</caption>'+cab+cuerpo+
      (fs.length?'<tfoot>'+pie(fs,'bd-pie','<span class="vh">Total</span>')+'</tfoot>':'')+'</table></div>'+vacio+
      (ed?'<button type="button" class="bd-agregar" data-acc="nuevaFila">+ Nueva fila</button>':'');
  }
  /* Los campos de una tarjeta (tablero y galería): hasta cuatro columnas visibles, sin la primera */
  function campos(v,f,sin){
    return '<dl class="bd-campos">'+visibles(v).slice(1).filter(function(c){return c.id!==sin}).slice(0,4).map(function(c){
      var t=B.texto(b,f,c),n=B.valor(b,f,c);
      return t?'<div><dt>'+esc(c.nombre)+'</dt><dd class="'+(typeof n==='number'&&n<0?'neg':'')+'">'+esc(t)+'</dd></div>':'';
    }).join('')+'</dl>';
  }
  function tarjeta(v,f,gc){
    return '<li class="bd-tarjeta"><button type="button" class="bd-tar-t" data-ficha="'+esc(f.id)+'">'+esc(B.titulo(b,f)||'Sin nombre')+'</button>'+campos(v,f,gc&&gc.id)+
      (gc&&ed?'<label class="bd-mover"><span>'+esc(gc.nombre)+'</span>'+celda(gc,f)+'</label>':'')+'</li>';
  }
  function tablero(v,fs){
    var gc=B.col(b,v.agrupar);
    if(!gc||gc.tipo!=='seleccion')gc=b.columnas.filter(function(c){return c.tipo==='seleccion'})[0];
    if(!gc)return '<p class="hint">El tablero ordena las filas por una columna de selección (por ejemplo, Estado). '+(ed?'Agrega una con «+» en la tabla o en «Ajustar vista».':'')+'</p>';
    var grupos={};fs.forEach(function(f){var k=B.valor(b,f,gc)||'';(grupos[k]=grupos[k]||[]).push(f)});
    var claves=B.opciones(gc).slice();Object.keys(grupos).forEach(function(k){if(k&&claves.indexOf(k)<0)claves.push(k)});claves.push('');
    return '<div class="bd-tablero">'+claves.filter(function(k){return k||grupos['']}).map(function(k){
      var l=grupos[k]||[];
      return '<section class="bd-carril" aria-label="'+esc((k||'Sin '+gc.nombre.toLowerCase())+' ('+l.length+')')+'"><h4 class="bd-carril-t">'+esc(k||'Sin '+gc.nombre.toLowerCase())+' <span class="bd-gn">'+l.length+'</span></h4>'+
        '<ul class="bd-tarjetas">'+l.map(function(f){return tarjeta(v,f,gc)}).join('')+'</ul>'+
        (ed?'<button type="button" class="bd-agregar" data-acc="nuevaFila" data-col="'+esc(gc.id)+'" data-valor="'+esc(k)+'">+ Nueva</button>':'')+'</section>';
    }).join('')+'</div>';
  }
  function galeria(v,fs){
    return fs.length?'<ul class="bd-galeria">'+fs.map(function(f){return tarjeta(v,f,null)}).join('')+'</ul>':'<p class="hint">No hay filas que mostrar.</p>';
  }
  function calendario(v,fs){
    var fc=B.col(b,v.fecha);if(!fc||fc.tipo!=='fecha')fc=b.columnas.filter(function(c){return c.tipo==='fecha'})[0];
    if(!fc)return '<p class="hint">El calendario acomoda las filas por una columna de fecha. '+(ed?'Agrega una en la tabla.':'')+'</p>';
    var mes=/^\d{4}-\d{2}$/.test(v.mes||'')?v.mes:hoy().slice(0,7),y=+mes.slice(0,4),m=+mes.slice(5,7)-1;
    var primero=new Date(y,m,1),dias=new Date(y,m+1,0).getDate(),inicio=(primero.getDay()+6)%7,porDia={};
    fs.forEach(function(f){var d=B.valor(b,f,fc);if(d&&d.slice(0,7)===mes)(porDia[+d.slice(8,10)]=porDia[+d.slice(8,10)]||[]).push(f)});
    var celdas='';
    for(var i=0;i<inicio;i++)celdas+='<li class="bd-dia fuera" aria-hidden="true"></li>';
    for(var dd=1;dd<=dias;dd++){
      var l=porDia[dd]||[],es=mes+'-'+('0'+dd).slice(-2)===hoy();
      celdas+='<li class="bd-dia'+(l.length?' con':'')+(es?' hoy':'')+'"><span class="bd-dia-n">'+dd+'<span class="vh"> de '+MESES[m]+'</span></span>'+
        l.map(function(f){return '<button type="button" class="bd-ev" data-ficha="'+esc(f.id)+'">'+esc(B.titulo(b,f)||'Sin nombre')+'</button>'}).join('')+'</li>';
    }
    return '<div class="bd-cal"><div class="bd-cal-h"><button type="button" class="btn" data-acc="mesAnt" aria-label="Mes anterior">‹</button>'+
      '<b>'+MESES[m]+' de '+y+'</b><button type="button" class="btn" data-acc="mesSig" aria-label="Mes siguiente">›</button><span class="bd-n">por '+esc(fc.nombre)+'</span></div>'+
      '<ol class="bd-semana" aria-hidden="true">'+['lun','mar','mié','jue','vie','sáb','dom'].map(function(x){return '<li>'+x+'</li>'}).join('')+'</ol>'+
      '<ol class="bd-mes">'+celdas+'</ol></div>';
  }

  /* ---------- Foco ---------- */
  function marca(){
    var e=document.activeElement;if(!e||!raiz.contains(e))return null;
    if(e.getAttribute('data-c'))return {sel:'[data-c="'+e.getAttribute('data-c')+'"][data-f="'+e.getAttribute('data-f')+'"]',ini:selIni(e),fin:selFin(e)};
    if(e.getAttribute('data-acc'))return {sel:'[data-acc="'+e.getAttribute('data-acc')+'"]'};
    if(e.hasAttribute('data-saldo-ini'))return {sel:'[data-saldo-ini]'};
    if(e.getAttribute('data-vista'))return {sel:'[data-vista="'+e.getAttribute('data-vista')+'"]'};
    if(e.hasAttribute('data-bd-buscar'))return {sel:'[data-bd-buscar]',ini:e.selectionStart};
    if(e.hasAttribute('data-bd-nombre'))return {sel:'[data-bd-nombre]',ini:e.selectionStart};
    if(e.getAttribute('data-ficha'))return {sel:'[data-ficha="'+e.getAttribute('data-ficha')+'"]'};
    if(e.getAttribute('data-col'))return {sel:'[data-col="'+e.getAttribute('data-col')+'"]'};
    return null;
  }
  function enfocar(m){
    if(!m)return;
    var e=null;try{e=raiz.querySelector(m.sel)}catch(x){}
    if(!e)return;
    restaurando=true;e.focus({preventScroll:true});restaurando=false;
    if(m.ini!=null&&e.setSelectionRange)try{e.setSelectionRange(m.ini,m.fin!=null?m.fin:m.ini)}catch(x){}
    if(e.closest('.bd-tabla'))mostrar(e);
  }
  /* La primera columna se queda fija al desplazarse a la derecha (como «Inmovilizar» en Excel): va justo después de la
     columna de abrir (se mide al dibujar y al desplazarse, porque su ancho puede cambiar un poco al acomodarse la tabla) */
  function fijar(sc){
    var ab=$('thead .bd-abrir',sc),fija=$('thead .bd-fija',sc);if(!ab)return;
    var w=ab.getBoundingClientRect().width+'px';
    if(sc.style.getPropertyValue('--bd-fija')!==w)sc.style.setProperty('--bd-fija',w);
    var pad=fija&&getComputedStyle(fija).position==='sticky'?(ab.getBoundingClientRect().width+fija.getBoundingClientRect().width)+'px':'';
    if(sc.style.scrollPaddingLeft!==pad)sc.style.scrollPaddingLeft=pad;
  }
  /* La posición del cursor (las casillas de fecha o de número no la tienen) */
  function selIni(e){try{return typeof e.selectionStart==='number'?e.selectionStart:null}catch(x){return null}}
  function selFin(e){try{return typeof e.selectionEnd==='number'?e.selectionEnd:null}catch(x){return null}}
  /* Que la celda con el foco se vea: a lo ancho dentro de la tabla (sin quedar bajo la columna fija) y a lo alto en
     la página */
  function mostrar(el){
    var td=el.closest('td,th'),sc=el.closest('.bd-scroll');if(!td)return;
    try{td.scrollIntoView({block:'nearest',inline:'nearest'})}catch(x){}
    if(!sc||getComputedStyle(td).position==='sticky')return;
    var r=td.getBoundingClientRect(),s=sc.getBoundingClientRect(),f=$('thead .bd-fija',sc),fijo=s.left;
    if(f&&getComputedStyle(f).position==='sticky')fijo=f.getBoundingClientRect().right;
    if(r.left<fijo)sc.scrollLeft-=fijo-r.left;
    else if(r.right>s.right)sc.scrollLeft+=r.right-s.right;
  }
  function decir(t){var p=$('.bd-msg',raiz);if(p)p.textContent=t}

  /* ---------- Cambiar datos (con deshacer) ---------- */
  function registrar(cambio){deshacer.push(cambio);if(deshacer.length>100)deshacer.shift();rehacer=[]}
  function aplicar(c,hacia){
    var x=hacia==='antes'?c.antes:c.despues;
    if(c.tipo==='base'){b=x?B.clonar(x):b;return B.guardarBase(B.clonar(x))}
    if(c.tipo==='filas'){
      var pr=[];
      var lista=hacia==='antes'?c.antes:c.despues,otra=hacia==='antes'?c.despues:c.antes;
      /* Las que no están en el destino se borran */
      (otra||[]).forEach(function(f){if(!(lista||[]).some(function(g){return g.id===f.id}))pr.push(B.borrarFila(f))});
      if(lista&&lista.length)pr.push(B.guardarFilas(B.clonar(lista)));
      return Promise.all(pr);
    }
  }
  function deshacerUno(){var c=deshacer.pop();if(!c){decir('No hay nada que deshacer.');return}rehacer.push(c);aplicar(c,'antes').then(function(){b=B.base(b.id)||b;pintar(marca());decir('Se deshizo: '+c.que+'.')})}
  function rehacerUno(){var c=rehacer.pop();if(!c){decir('No hay nada que rehacer.');return}deshacer.push(c);aplicar(c,'despues').then(function(){b=B.base(b.id)||b;pintar(marca());decir('Se rehízo: '+c.que+'.')})}
  /* Un cambio de la estructura (columnas, vistas, nombre) */
  function cambiarBase(fn,que,foco){
    var antes=B.clonar(b),nueva=B.clonar(b);
    fn(nueva);
    registrar({tipo:'base',antes:antes,despues:B.clonar(nueva),que:que});
    b=nueva;
    return B.guardarBase(nueva).then(function(){pintar(foco===undefined?marca():foco)});
  }
  /* Guardar el valor de una celda */
  function ponerValor(f,c,val,reg,op){
    var antes=B.clonar(f),nf=B.clonar(f);
    if(val===''||val==null||(Array.isArray(val)&&!val.length)||val===false&&c.tipo!=='casilla')delete nf.v[c.id];else nf.v[c.id]=val;
    if(JSON.stringify(antes.v)===JSON.stringify(nf.v))return Promise.resolve(false);
    if(reg!==false)registrar({tipo:'filas',antes:[antes],despues:[B.clonar(nf)],que:'el cambio en '+c.nombre});
    return B.guardarFila(nf,op).then(function(){return true});
  }
  /* Lo calculado de la vista (sin volver a dibujar los campos donde escribes) */
  function refrescarCalculos(){
    var v=vista();
    $$('output[data-calc]',raiz).forEach(function(o){
      var f=fila(o.getAttribute('data-f')),c=B.col(b,o.getAttribute('data-calc'));if(!f||!c)return;
      var t=B.texto(b,f,c),n=B.valor(b,f,c);o.textContent=t;o.classList.toggle('neg',typeof n==='number'&&n<0);o.classList.toggle('err',typeof n==='string'&&n.charAt(0)==='#');
    });
    $$('td[data-tc]',raiz).forEach(function(td){
      var f=fila(td.getAttribute('data-tf')),c=B.col(b,td.getAttribute('data-tc'));if(!f||!c)return;
      var t=B.tonoCelda(b,f,c);['bien','aviso','mal','info'].forEach(function(k){td.classList.toggle('bd-t-'+k,t===k)});
    });
    var fs=B.filasVista(b,v,busca);
    $$('tfoot [data-total]',raiz).forEach(function(x){var c=B.col(b,x.getAttribute('data-total')),t=c&&B.total(b,fs,c);if(t){x.textContent=B.totalTexto(t);x.classList.toggle('neg',t.v<0)}});
  }

  /* ---------- Eventos ---------- */
  raiz.addEventListener('input',function(e){
    var t=e.target;
    if(t.hasAttribute('data-bd-buscar')){busca=t.value;pintar({sel:'[data-bd-buscar]',ini:t.selectionStart});return}
    if(t.hasAttribute('data-bd-nombre'))return;
    var fid=t.getAttribute('data-f'),cid=t.getAttribute('data-c');
    if(!fid||!cid||t.type==='checkbox'||t.tagName==='SELECT'||t.type==='date')return;
    var k=fid+'|'+cid,f=fila(fid),c=B.col(b,cid);if(!f||!c)return;
    if(!antesTexto[k])antesTexto[k]=B.clonar(f);
    clearTimeout(esperaTexto[k]);
    esperaTexto[k]=setTimeout(function(){
      var ff=fila(fid);if(!ff)return;
      ponerValor(ff,c,B.capturar(c,t.value),false).then(function(si){if(si)refrescarCalculos()});
    },350);
  });
  raiz.addEventListener('change',function(e){
    var t=e.target;
    if(t.hasAttribute('data-bd-nombre')){var n=t.value.trim()||'Base de datos';if(n!==b.nombre)cambiarBase(function(x){x.nombre=n},'el nombre de la base');return}
    if(t.hasAttribute('data-saldo-ini')){var si=t.getAttribute('data-saldo-ini'),ni=B.capturar({tipo:'moneda'},t.value);ni=typeof ni==='number'?ni:0;
      cambiarBase(function(x){x.columnas.forEach(function(k){if(k.id===si)k.inicial=ni})},'el saldo inicial').then(function(){decir('Saldo inicial: '+B.dinero(ni)+'.')});return}
    var fid=t.getAttribute('data-f'),cid=t.getAttribute('data-c');if(!fid||!cid)return;
    if(t.classList.contains('bd-sel'))t.setAttribute('data-tono',tonoDe(B.col(b,t.getAttribute('data-c')),t.value,t.selectedIndex-1));
    var f=fila(fid),c=B.col(b,cid),k=fid+'|'+cid;if(!f||!c)return;
    clearTimeout(esperaTexto[k]);
    var antes=antesTexto[k]||B.clonar(f);delete antesTexto[k];
    var val=t.type==='checkbox'?t.checked:B.capturar(c,t.value);
    ponerValor(f,c,val,false).then(function(){
      var nf=fila(fid);
      if(nf&&JSON.stringify(nf.v)!==JSON.stringify(antes.v))registrar({tipo:'filas',antes:[antes],despues:[B.clonar(nf)],que:'el cambio en '+c.nombre});
      /* El foco ya pudo pasar a otra celda (con Tab): se queda ahí */
      pintar(marca());
    });
  });
  raiz.addEventListener('keydown',function(e){
    var mod=e.ctrlKey||e.metaKey;
    if(mod&&!e.altKey&&(e.key==='z'||e.key==='Z')&&!e.shiftKey){if(e.target.matches('input[type="text"],input[type="search"],input:not([type])')&&e.target.value!==e.target.defaultValue)return;e.preventDefault();e.stopPropagation();deshacerUno();return}
    if(mod&&!e.altKey&&(e.key==='y'||e.key==='Y'||(e.key==='z'||e.key==='Z')&&e.shiftKey)){e.preventDefault();e.stopPropagation();rehacerUno();return}
    /* Pestañas de vistas con flechas */
    if(e.target.getAttribute&&e.target.getAttribute('role')==='tab'&&(e.key==='ArrowRight'||e.key==='ArrowLeft'||e.key==='Home'||e.key==='End')){
      var tabs=$$('[role="tab"]',raiz),i=tabs.indexOf(e.target);
      var j=e.key==='Home'?0:e.key==='End'?tabs.length-1:(i+(e.key==='ArrowRight'?1:-1)+tabs.length)%tabs.length;
      e.preventDefault();tabs[j].focus();
    }
    hojaTecla(e);
  });
  raiz.addEventListener('click',function(e){
    var t=e.target.closest('button');if(!t||!raiz.contains(t))return;
    if(t.hasAttribute('data-vista')){vistaId=t.getAttribute('data-vista');if(op.alCambiar)op.alCambiar({vista:vistaId});pintar({sel:'[data-vista="'+vistaId+'"]'});return}
    if(t.hasAttribute('data-ficha')){ficha(t.getAttribute('data-ficha'),t);return}
    if(t.hasAttribute('data-multi')){multiple(fila(t.getAttribute('data-f')),B.col(b,t.getAttribute('data-c')),t);return}
    if(t.hasAttribute('data-col')&&!t.hasAttribute('data-acc')){columna(t.getAttribute('data-col'),t);return}
    var a=t.getAttribute('data-acc');
    if(a==='nuevaFila')nuevaFila(t.getAttribute('data-col'),t.getAttribute('data-valor'));
    else if(a==='nuevaCol')columna(null,t);
    else if(a==='vista')ajustarVista(t);
    else if(a==='nuevaVista'){var nv=B.vistaNueva('Vista '+(b.vistas.length+1),'tabla');cambiarBase(function(x){x.vistas.push(nv)},'la vista nueva',null).then(function(){vistaId=nv.id;if(op.alCambiar)op.alCambiar({vista:nv.id});pintar();ajustarVista($('[data-acc="vista"]',raiz))})}
    else if(a==='mas')menuMas(t);
    else if(a==='mesAnt'||a==='mesSig'){
      var v=vista(),mes=/^\d{4}-\d{2}$/.test(v.mes||'')?v.mes:hoy().slice(0,7),d=new Date(+mes.slice(0,4),+mes.slice(5,7)-1+(a==='mesSig'?1:-1),1);
      var nm=d.getFullYear()+'-'+('0'+(d.getMonth()+1)).slice(-2);
      b.vistas.forEach(function(x){if(x.id===v.id)x.mes=nm});B.guardarBase(b).then(function(){pintar({sel:'[data-acc="'+a+'"]'})});
    }
  });
  /* =====================================================================================
     Tabla como Excel (en la vista de tabla, al editar)
     - Tab y Mayús+Tab pasan a la celda editable de al lado (al final de la fila, a la siguiente). Enter y Mayús+Enter
       bajan o suben; después de avanzar con Tab, Enter vuelve a la columna donde empezaste. En la última fila, si
       ya tiene algo, Enter agrega otra.
     - Las flechas mueven entre celdas (también por las calculadas, para ver o copiar su valor). Al llegar con el
       teclado, el texto queda seleccionado y lo que escribes lo reemplaza. F2 (o un clic) edita: entonces ← y →
       mueven el cursor. Inicio y Fin van al principio o al final de la fila; con Ctrl, de la tabla; Ctrl+↑ y Ctrl+↓,
       a la primera o la última fila. Esc deshace lo escrito en la celda.
     - Mayús+flechas, Mayús+clic o arrastrar seleccionan un rango: Ctrl+C y Ctrl+X lo copian como Excel, Supr lo
       borra, Ctrl+D rellena hacia abajo y abajo se ven la suma, el promedio y la cuenta.
     - Pegar celdas de Excel o de Hojas de cálculo las reparte desde la celda elegida y agrega filas si faltan; un
       solo valor pegado en un rango lo llena. Todo se deshace con Ctrl+Z.
     ===================================================================================== */
  function hojaActiva(){return !!(ed&&b&&vista().tipo==='tabla')}
  function esCelda(el){return !!(el&&el.getAttribute&&(el.getAttribute('data-c')||el.getAttribute('data-calc'))&&el.getAttribute('data-f')&&el.closest('.bd-tabla tbody')&&raiz.contains(el))}
  function esTexto(el){return el.tagName==='INPUT'&&(el.type==='text'||el.type==='tel')}
  function tipoCtl(el){return el.tagName==='OUTPUT'?'calc':el.tagName==='SELECT'?'sel':el.tagName==='BUTTON'?'boton':el.type==='date'?'fecha':el.type==='checkbox'?'cas':'texto'}
  function filasT(){return $$('.bd-tabla tbody tr[data-fila]',raiz).map(function(tr){return tr.getAttribute('data-fila')})}
  function colsT(){return visibles(vista())}
  function idsT(){return colsT().map(function(c){return c.id})}
  function editable(c){return !!c&&!B.CALCULADO[c.tipo]&&!B.SOLO_LEER[c.tipo]&&!(c.tipo==='relacion'&&!B.base(c.base))}
  function ctl(fid,cid){return raiz.querySelector('.bd-tabla tbody [data-f="'+fid+'"][data-c="'+cid+'"],.bd-tabla tbody [data-f="'+fid+'"][data-calc="'+cid+'"]')}
  function celdaTd(fid,cid){var x=ctl(fid,cid);return x&&x.closest('td')}
  function posDe(el){return {f:el.getAttribute('data-f'),c:el.getAttribute('data-c')||el.getAttribute('data-calc')}}
  function valorCtl(el){return el.type==='checkbox'?el.checked:'value' in el?el.value:''}
  function ponerCtl(el,v){if(el.type==='checkbox')el.checked=!!v;else el.value=v}
  /* Entrar a una celda con el teclado: queda seleccionada (escribir la reemplaza) */
  function ir(q){
    var el=q&&ctl(q.f,q.c);if(!el)return false;
    navegando=true;el.focus({preventScroll:true});navegando=false;
    modo='nav';
    if(esTexto(el))try{el.setSelectionRange(0,el.value.length)}catch(x){}
    mostrar(el);
    return true;
  }
  /* La celda vecina. A los lados: con Tab, solo las editables y con salto de fila; con flechas, todas */
  function vecina(p,df,dc,tab){
    var fs=filasT(),cs=colsT(),i=fs.indexOf(p.f),j=idsT().indexOf(p.c);
    if(i<0||j<0)return null;
    if(dc){
      do{
        j+=dc;
        if(j>=cs.length){if(!tab)return null;j=0;i++}
        else if(j<0){if(!tab)return null;j=cs.length-1;i--}
        if(i<0||i>=fs.length)return null;
      }while(tab&&!editable(cs[j]));
    }
    i+=df||0;
    if(i<0||i>=fs.length)return null;
    return {f:fs[i],c:cs[j].id};
  }
  function extremo(p,donde){
    var fs=filasT(),cs=idsT(),ce=colsT().filter(editable).map(function(c){return c.id});if(!fs.length)return null;
    if(!ce.length)ce=cs;
    return donde==='ini'?{f:p.f,c:ce[0]}:donde==='fin'?{f:p.f,c:ce[ce.length-1]}:donde==='arriba'?{f:fs[0],c:p.c}:
      donde==='abajo'?{f:fs[fs.length-1],c:p.c}:donde==='primera'?{f:fs[0],c:ce[0]}:{f:fs[fs.length-1],c:ce[ce.length-1]};
  }
  function hojaTecla(e){
    var el=e.target;
    if(!hojaActiva()||!esCelda(el)||e.isComposing||e.defaultPrevented||e.altKey)return;
    var k=e.key,mod=e.ctrlKey||e.metaKey,p=posDe(el),tipo=tipoCtl(el),editando=modo==='editar';
    function a(q){if(ir(q)){e.preventDefault();return true}return false}
    /* Rango con Mayús+flechas (al editar texto, Mayús+← y → seleccionan letras) */
    if(e.shiftKey&&!mod&&/^Arrow/.test(k)&&!(editando&&(tipo==='texto'||tipo==='fecha')&&(k==='ArrowLeft'||k==='ArrowRight'))){
      e.preventDefault();extender(p,k==='ArrowUp'?-1:k==='ArrowDown'?1:0,k==='ArrowLeft'?-1:k==='ArrowRight'?1:0);return;
    }
    if(k==='Tab'&&!mod){
      if(colTab==null)colTab=p.c;
      quitarRango();
      /* Al final de la tabla, Tab sale de ella (el foco nunca se queda atrapado) */
      if(!a(vecina(p,0,e.shiftKey?-1:1,true)))colTab=null;
      return;
    }
    if(k==='Enter'&&!mod){
      if(tipo==='boton')return;
      e.preventDefault();quitarRango();
      var col=colTab||p.c;colTab=null;
      if(ir(vecina({f:p.f,c:col},e.shiftKey?-1:1,0)))return;
      var fs=filasT();
      if(!e.shiftKey&&fs[fs.length-1]===p.f){
        var f=fila(p.f),lleno=(f&&Object.keys(f.v).some(function(x){var v=f.v[x];return v!==''&&v!=null&&v!==false}))||(esTexto(el)&&el.value.trim()!=='');
        if(lleno){if(el.blur)el.blur();nuevaFila(null,null,editable(B.col(b,col))?col:null)}
        else decir('Es la última fila.');
      }
      return;
    }
    if(k==='F2'){
      e.preventDefault();modo='editar';
      if(tipo==='texto')try{el.setSelectionRange(el.value.length,el.value.length)}catch(x){}
      else if((tipo==='sel'||tipo==='fecha')&&el.showPicker)try{el.showPicker()}catch(x){}
      return;
    }
    if(k==='Escape'){
      if(rango){e.preventDefault();e.stopPropagation();quitarRango();decir('');return}
      if(origen&&origen.f===p.f&&origen.c===p.c&&tipo!=='calc'&&valorCtl(el)!==origen.v){
        e.preventDefault();e.stopPropagation();
        ponerCtl(el,origen.v);
        el.dispatchEvent(new Event('change',{bubbles:true}));
        modo='nav';if(esTexto(el))try{el.setSelectionRange(0,el.value.length)}catch(x){}
        decir('Se deshizo lo escrito en la celda.');
      }
      return;
    }
    if(k==='ArrowUp'||k==='ArrowDown'){
      if(mod){quitarRango();colTab=null;a(extremo(p,k==='ArrowUp'?'arriba':'abajo'));return}
      if(editando&&(tipo==='sel'||tipo==='fecha'))return;
      quitarRango();colTab=null;
      /* En la orilla, una lista o una fecha no cambian de valor con la flecha */
      if(!a(vecina(p,k==='ArrowUp'?-1:1,0))&&tipo!=='texto')e.preventDefault();
      return;
    }
    if(k==='ArrowLeft'||k==='ArrowRight'){
      if(editando&&(tipo==='texto'||tipo==='fecha'))return;
      quitarRango();colTab=null;
      if(mod){a(extremo(p,k==='ArrowLeft'?'ini':'fin'));return}
      if(!a(vecina(p,0,k==='ArrowLeft'?-1:1)))e.preventDefault();
      return;
    }
    if((k==='Home'||k==='End')&&(mod||modo==='nav'||tipo!=='texto')){
      if(editando&&!mod&&(tipo==='texto'||tipo==='fecha'))return;
      quitarRango();colTab=null;
      a(extremo(p,mod?(k==='Home'?'primera':'ultima'):(k==='Home'?'ini':'fin')));
      return;
    }
    if((k==='Delete'||k==='Backspace')&&!mod){
      if(rango&&celdasRango()){e.preventDefault();borrarRango();return}
      if(modo!=='editar'&&(tipo==='sel'||tipo==='fecha'||tipo==='cas')){
        e.preventDefault();
        var vacio=tipo==='cas'?false:'';
        if(valorCtl(el)!==vacio){ponerCtl(el,vacio);el.dispatchEvent(new Event('change',{bubbles:true}))}
        return;
      }
      if(tipo==='texto')modo=modo==='editar'?'editar':'escribir';
      return;
    }
    if(mod&&!e.shiftKey&&(k==='d'||k==='D')){e.preventDefault();rellenar(p);return}
    if(k.length===1&&!mod&&tipo==='texto'&&modo==='nav'){modo='escribir';quitarRango()}
  }
  /* Al enfocar una celda: guarda su valor (para Esc); con el teclado entra seleccionada; con un clic, a editar */
  raiz.addEventListener('focusin',function(e){
    var el=e.target;
    if(!esCelda(el)||restaurando||!hojaActiva())return;
    origen={f:el.getAttribute('data-f'),c:el.getAttribute('data-c')||el.getAttribute('data-calc'),v:valorCtl(el)};
    if(navegando)return;
    /* Llegar de otro lado (un clic, Tab desde fuera de la tabla): empieza de nuevo, sin rango */
    colTab=null;quitarRango();
    if(porPuntero)return;
    modo='nav';
    if(esTexto(el))try{el.setSelectionRange(0,el.value.length)}catch(x){}
    mostrar(el);
  });
  raiz.addEventListener('focusout',function(e){
    if(restaurando||pintando)return;
    if(!e.relatedTarget||!raiz.contains(e.relatedTarget)){colTab=null}
  });

  /* ---------- El rango ---------- */
  function celdasRango(){
    if(!rango)return null;
    var fs=filasT(),cs=colsT(),ids=idsT();
    var i1=fs.indexOf(rango.a.f),i2=fs.indexOf(rango.z.f),j1=ids.indexOf(rango.a.c),j2=ids.indexOf(rango.z.c);
    if(i1<0||i2<0||j1<0||j2<0)return null;
    return {filas:fs.slice(Math.min(i1,i2),Math.max(i1,i2)+1),cols:cs.slice(Math.min(j1,j2),Math.max(j1,j2)+1)};
  }
  function pintarRango(){
    $$('.bd-rango',raiz).forEach(function(td){td.classList.remove('bd-rango')});
    if(!rango)return;
    var r=celdasRango();
    if(!r||!hojaActiva()){rango=null;return}
    if(r.filas.length*r.cols.length<2)return;
    r.filas.forEach(function(f){r.cols.forEach(function(c){var td=celdaTd(f,c.id);if(td)td.classList.add('bd-rango')})});
  }
  function quitarRango(){if(rango){rango=null;pintarRango()}}
  function extender(p,df,dc){
    var fs=filasT(),ids=idsT();
    if(!rango)rango={a:{f:p.f,c:p.c},z:{f:p.f,c:p.c}};
    var i=Math.max(0,Math.min(fs.length-1,fs.indexOf(rango.z.f)+df)),j=Math.max(0,Math.min(ids.length-1,ids.indexOf(rango.z.c)+dc));
    rango.z={f:fs[i],c:ids[j]};colTab=null;
    pintarRango();resumirRango();
    var td=celdaTd(rango.z.f,rango.z.c);if(td)mostrar(td);
  }
  function esDinero(c){return c.tipo==='moneda'||c.tipo==='saldo'||!!c.moneda}
  /* Como la barra de Excel: cuántas celdas, y la suma, el promedio y la cuenta */
  function resumirRango(){
    var r=celdasRango();if(!r)return;
    if(r.filas.length*r.cols.length<2){decir('');return}
    var n=0,cuenta=0,suma=0,dinero=true;
    r.filas.forEach(function(fid){var f=fila(fid);if(!f)return;r.cols.forEach(function(c){
      var v=B.valor(b,f,c),t=B.texto(b,f,c);
      if(t!==''&&t!=null&&v!==false)cuenta++;
      if(typeof v==='number'&&isFinite(v)&&B.esNumerica(b,c)){n++;suma+=v;if(!esDinero(c))dinero=false}
    })});
    var fmt=function(x){return dinero?B.dinero(x):B.numero(Math.round(x*100)/100)};
    decir(r.filas.length+' × '+r.cols.length+' celdas. '+(n?'Suma: '+fmt(suma)+' · Promedio: '+fmt(suma/n)+' · ':'')+'Cuenta: '+cuenta+'.');
  }
  raiz.addEventListener('mousedown',function(e){
    if(!hojaActiva()||e.button!==0)return;
    var td=e.target.closest&&e.target.closest('.bd-tabla tbody td');if(!td||!raiz.contains(td))return;
    var x=td.querySelector('[data-f]');if(!x||!(x.getAttribute('data-c')||x.getAttribute('data-calc'))){arrastre=null;return}
    var p=posDe(x),act=document.activeElement;
    if(e.shiftKey&&esCelda(act)){
      e.preventDefault();
      rango={a:rango?rango.a:posDe(act),z:p};pintarRango();resumirRango();return;
    }
    quitarRango();colTab=null;arrastre=p;
    modo='editar';porPuntero=true;setTimeout(function(){porPuntero=false},0);
  });
  /* Arrastrar con el botón apretado selecciona un rango */
  raiz.addEventListener('mouseover',function(e){
    if(!arrastre)return;
    if(!(e.buttons&1)){arrastre=null;return}
    var td=e.target.closest&&e.target.closest('.bd-tabla tbody td');if(!td)return;
    var x=td.querySelector('[data-f]');if(!x||!(x.getAttribute('data-c')||x.getAttribute('data-calc')))return;
    var p=posDe(x);
    if(!rango&&p.f===arrastre.f&&p.c===arrastre.c)return;
    rango={a:arrastre,z:p};pintarRango();resumirRango();
  });

  /* ---------- Copiar, cortar y pegar (con Excel) ---------- */
  function tsv(t){t=String(t==null?'':t);return /[\t\n\r"]/.test(t)?'"'+t.replace(/"/g,'""')+'"':t}
  function textoRango(r){
    return r.filas.map(function(fid){var f=fila(fid);return r.cols.map(function(c){return tsv(f?B.texto(b,f,c):'')}).join('\t')}).join('\r\n');
  }
  function alCopiar(e,cortar){
    var el=document.activeElement;
    if(!hojaActiva()||!esCelda(el)||!e.clipboardData)return;
    var r=celdasRango(),t=null;
    if(r&&r.filas.length*r.cols.length>1)t=textoRango(r);
    else if(!esTexto(el))t=B.texto(b,fila(posDe(el).f),B.col(b,posDe(el).c));
    else if(el.selectionStart===el.selectionEnd)t=el.value;
    if(t==null)return;   /* texto seleccionado dentro de la celda: lo copia el navegador */
    e.preventDefault();e.clipboardData.setData('text/plain',t);
    if(r&&r.filas.length*r.cols.length>1){if(cortar)borrarRango();else decir('Se copiaron '+r.filas.length*r.cols.length+' celdas. Pégalas aquí o en Excel.')}
    else if(cortar&&tipoCtl(el)!=='calc'){var vacio=el.type==='checkbox'?false:'';ponerCtl(el,vacio);el.dispatchEvent(new Event('change',{bubbles:true}))}
  }
  raiz.addEventListener('copy',function(e){alCopiar(e,false)});
  raiz.addEventListener('cut',function(e){alCopiar(e,true)});
  /* Lee lo que se copió de Excel: columnas con tabulador, filas con salto de línea, comillas para lo que los trae */
  function leerTSV(txt){
    txt=String(txt).replace(/\r\n?/g,'\n');
    if(txt.slice(-1)==='\n')txt=txt.slice(0,-1);
    var filas=[],f=[],c='',dentro=false;
    for(var i=0;i<txt.length;i++){
      var ch=txt.charAt(i);
      if(dentro){if(ch==='"'){if(txt.charAt(i+1)==='"'){c+='"';i++}else dentro=false}else c+=ch}
      else if(ch==='"'&&c==='')dentro=true;
      else if(ch==='\t'){f.push(c);c=''}
      else if(ch==='\n'){f.push(c);filas.push(f);f=[];c=''}
      else c+=ch;
    }
    f.push(c);filas.push(f);
    return filas;
  }
  /* El valor de un texto pegado para una columna (undefined: no es de ese tipo y no se pega) */
  function valorPegado(c,t){
    t=String(t==null?'':t).trim();
    if(t==='')return '';
    if(c.tipo==='relacion'){
      var tb=B.base(c.base);if(!tb)return undefined;
      var s=B.sinAcentos(t),x=B.filas(tb.id).filter(function(r){return B.sinAcentos(B.titulo(tb,r)||'')===s})[0];
      return x?x.id:undefined;
    }
    var v=B.capturar(c,t);
    if((c.tipo==='numero'||c.tipo==='moneda')&&typeof v!=='number')return undefined;
    if(c.tipo==='fecha'&&!v)return undefined;
    return v;
  }
  function vacioV(v){return v===''||v==null||(Array.isArray(v)&&!v.length)}
  /* Lo que se escribió y aún no se guarda (se guarda solo en un momento) se guarda ya, antes de cambiar varias celdas */
  function sinPendientes(){
    var l=[];
    Object.keys(esperaTexto).forEach(function(k){
      clearTimeout(esperaTexto[k]);delete esperaTexto[k];
      var pz=k.split('|'),el=ctl(pz[0],pz[1]),f=fila(pz[0]),c=B.col(b,pz[1]);
      if(el&&f&&c&&esTexto(el))l.push(ponerValor(f,c,B.capturar(c,el.value),false));
    });
    return Promise.all(l);
  }
  /* Guarda varias filas de una vez, con un solo paso de deshacer */
  function guardarVarias(antes,despues,que,listo){
    if(!despues.length)return Promise.resolve(false);
    registrar({tipo:'filas',antes:antes,despues:despues.map(B.clonar),que:que});
    return B.guardarFilas(despues).then(function(){if(listo)listo();pintar(marca());return true});
  }
  function pegarEn(p,m){
    var fs=filasT(),cs=colsT(),i0=fs.indexOf(p.f),j0=idsT().indexOf(p.c);
    if(i0<0||j0<0)return;
    sinPendientes().then(function(){
      var antes=[],despues=[],nuevas=0,celdas=0,omitidas=0,ultima=null,ancho=0;
      m.forEach(function(linea,di){
        var fid=fs[i0+di],f=fid?fila(fid):null,nf=f?B.clonar(f):B.nuevaFila(b.id,{}),toco=false;
        linea.forEach(function(t,dj){
          var c=cs[j0+dj];if(!c)return;
          ancho=Math.max(ancho,dj+1);
          if(!editable(c)){if(String(t).trim()!=='')omitidas++;return}
          var v=valorPegado(c,t);
          if(v===undefined){omitidas++;return}
          if(vacioV(v))delete nf.v[c.id];else nf.v[c.id]=v;
          celdas++;toco=true;
        });
        if(f){antes.push(B.clonar(f));despues.push(nf);ultima=nf.id}
        else if(toco){despues.push(nf);nuevas++;ultima=nf.id}
      });
      guardarVarias(antes,despues,'lo pegado',function(){
        var z=Math.min(cs.length-1,j0+Math.max(ancho,1)-1);
        rango=ultima?{a:{f:fs[i0],c:cs[j0].id},z:{f:ultima,c:cs[z].id}}:null;
      }).then(function(){
        decir('Se pegaron '+celdas+(celdas===1?' celda':' celdas')+(nuevas?' y se agregaron '+nuevas+(nuevas===1?' fila':' filas'):'')+'.'+
          (omitidas?' '+omitidas+(omitidas===1?' no se pegó':' no se pegaron')+' (columnas calculadas o datos que no son del tipo de la columna).':''));
      });
    });
  }
  /* Un solo valor en un rango: llena todas sus celdas editables */
  function llenarRango(r,t){
    sinPendientes().then(function(){
      var antes=[],despues=[],n=0;
      r.filas.forEach(function(fid){var f=fila(fid);if(!f)return;var nf=B.clonar(f),toco=false;
        r.cols.filter(editable).forEach(function(c){var v=valorPegado(c,t);if(v===undefined)return;if(vacioV(v))delete nf.v[c.id];else nf.v[c.id]=v;toco=true;n++});
        if(toco){antes.push(B.clonar(f));despues.push(nf)}});
      guardarVarias(antes,despues,'lo pegado').then(function(si){decir(si?'Se llenaron '+n+' celdas.':'Ese valor no va en las columnas elegidas.')});
    });
  }
  raiz.addEventListener('paste',function(e){
    var el=document.activeElement;
    if(!hojaActiva()||!esCelda(el)||!e.clipboardData)return;
    var txt=e.clipboardData.getData('text/plain');if(txt==null||txt==='')return;
    var m=leerTSV(txt),uno=m.length===1&&m[0].length===1,r=celdasRango(),varias=r&&r.filas.length*r.cols.length>1;
    if(uno&&!varias){
      if(tipoCtl(el)==='calc'){e.preventDefault();decir('Esa columna se calcula sola: no se puede pegar en ella.');return}
      if(esTexto(el)){
        /* Excel agrega un salto de línea al final de lo copiado: se pega sin él */
        if(txt!==m[0][0]){e.preventDefault();try{el.setRangeText(m[0][0],el.selectionStart,el.selectionEnd,'end')}catch(x){el.value=m[0][0]}el.dispatchEvent(new Event('input',{bubbles:true}))}
        if(modo==='nav')modo='escribir';
        return;
      }
      e.preventDefault();pegarEn(posDe(el),m);return;
    }
    e.preventDefault();
    if(uno&&varias){llenarRango(r,m[0][0]);return}
    pegarEn(varias?{f:r.filas[0],c:r.cols[0].id}:posDe(el),m);
  });
  function borrarRango(){
    var r=celdasRango();if(!r)return;
    sinPendientes().then(function(){
      var cols=r.cols.filter(editable),antes=[],despues=[],n=0;
      r.filas.forEach(function(fid){var f=fila(fid);if(!f)return;var nf=B.clonar(f),toco=false;
        cols.forEach(function(c){if(c.id in nf.v){delete nf.v[c.id];toco=true;n++}});
        if(toco){antes.push(B.clonar(f));despues.push(nf)}});
      if(!despues.length){decir('No hay nada que borrar en la selección.');return}
      guardarVarias(antes,despues,'lo borrado').then(function(){decir('Se borraron '+n+(n===1?' celda':' celdas')+'. Ctrl+Z lo regresa.')});
    });
  }
  /* Ctrl+D: con un rango, la primera fila llena las de abajo; en una celda, copia la de arriba */
  function rellenar(p){
    sinPendientes().then(function(){
      var r=celdasRango(),antes=[],despues=[];
      function copiar(de,a,cols){
        var nf=B.clonar(a),toco=false;
        cols.forEach(function(c){var v=de.v[c.id];if(JSON.stringify(v)===JSON.stringify(nf.v[c.id]))return;if(v===undefined)delete nf.v[c.id];else nf.v[c.id]=JSON.parse(JSON.stringify(v));toco=true});
        if(toco){antes.push(B.clonar(a));despues.push(nf)}
      }
      if(r&&r.filas.length>1){
        var top=fila(r.filas[0]),cols=r.cols.filter(editable);
        if(top)r.filas.slice(1).forEach(function(fid){var f=fila(fid);if(f)copiar(top,f,cols)});
      }else{
        var fs=filasT(),i=fs.indexOf(p.f),c=B.col(b,p.c);
        if(i<1||!editable(c)){decir(i<1?'Ctrl+D copia la celda de arriba, y esta es la primera fila.':'Esa columna se calcula sola.');return}
        var arriba=fila(fs[i-1]),f=fila(p.f);if(arriba&&f)copiar(arriba,f,[c]);
      }
      if(!despues.length){decir('Nada que rellenar: ya es igual.');return}
      guardarVarias(antes,despues,'el relleno hacia abajo').then(function(){decir('Se rellenó hacia abajo.')});
    });
  }

  /* Una fila nueva: con el valor del filtro o del grupo, para que se vea donde la creaste */
  function nuevaFila(colId,valorGrupo,focoCol){
    var v=vista(),val={},gc=colId&&B.col(b,colId);
    if(gc&&valorGrupo)val[gc.id]=B.capturar(gc,valorGrupo);
    var fc=v.f&&B.col(b,v.f.col);
    if(fc&&!B.CALCULADO[fc.tipo]&&!B.SOLO_LEER[fc.tipo]&&fc.tipo!=='relacion'&&(v.f.op==='igual'||v.f.op==='contiene')&&v.f.val!=='')val[fc.id]=B.capturar(fc,v.f.val);
    if(v.tipo==='calendario'){var dc=B.col(b,v.fecha)||b.columnas.filter(function(c){return c.tipo==='fecha'})[0];if(dc)val[dc.id]=hoy()}
    var f=B.nuevaFila(b.id,val);
    registrar({tipo:'filas',antes:[],despues:[B.clonar(f)],que:'la fila nueva'});
    B.guardarFila(f).then(function(){
      busca='';
      modo='nav';
      pintar({sel:'[data-c="'+(focoCol||b.columnas[0].id)+'"][data-f="'+f.id+'"]',ini:0,fin:99999});
      if(v.tipo!=='tabla')ficha(f.id,null,true);
      decir('Fila nueva.');
    });
  }
  function menuMas(boton){
    if(!AT.menu)return;
    AT.menu.abrir(boton,[
      {t:'Nueva columna',i:'mas',f:function(){columna(null,boton)}},
      {t:'Deshacer',i:'deshacer',d:'Ctrl+Z',f:deshacerUno},
      {t:'Rehacer',i:'rehacer',d:'Ctrl+Y',f:rehacerUno},
      {t:'Actividad',i:'historial',d:'Lo último que cambió y quién',f:function(){actividad(boton)}},
      {sep:true},
      {t:'Importar CSV',i:'datos',d:'De Excel o de otra app',f:function(){importarCSV(boton)}},
      {t:'Exportar CSV',i:'descargar',d:'Lo que se ve en esta vista',f:exportarCSV}
    ],{etiqueta:'Más opciones de la base',devolver:boton,alElegir:function(it){it.f()}});
  }
  function exportarCSV(){
    var v=vista(),txt=B.escribirCSV(b,B.filasVista(b,v,busca),visibles(v));
    var a=document.createElement('a');
    a.href=URL.createObjectURL(new Blob([txt],{type:'text/csv;charset=utf-8'}));
    a.download=(B.sinAcentos(b.nombre).replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')||'base')+'.csv';
    document.body.appendChild(a);a.click();a.remove();
    setTimeout(function(){URL.revokeObjectURL(a.href)},4000);
    decir('Se descargó el CSV.');
  }

  /* ---------- Ventanas ---------- */
  function abrirDlg(d,devolver,primero){
    d.addEventListener('close',function(){
      d.remove();
      if(devolver&&document.contains(devolver))devolver.focus({preventScroll:true});
      else if(!raiz.contains(document.activeElement)){var x=raiz.querySelector('[data-acc="nuevaFila"]');if(x)x.focus({preventScroll:true})}
    });
    if(AT.setNav)AT.setNav(false);
    d.showModal();
    var p=primero&&$(primero,d);if(p)p.focus();
  }
  /* Selección múltiple: casillas con las opciones */
  function multiple(f,c,boton){
    if(!f||!c)return;
    var act=B.valor(b,f,c),ops=B.opciones(c).slice();act.forEach(function(o){if(ops.indexOf(o)<0)ops.push(o)});
    var d=dialogo('bd-mult',c.nombre,'<fieldset class="bd-ops"><legend class="vh">'+esc(c.nombre)+'</legend>'+
      (ops.length?ops.map(function(o,i){return '<label class="pl-op"><input type="checkbox" value="'+esc(o)+'"'+(act.indexOf(o)>=0?' checked':'')+'><span>'+esc(o)+'</span></label>'}).join(''):'<p class="hint">Esta columna no tiene opciones todavía. Agrégalas en sus opciones.</p>')+
      '</fieldset><div class="td-bt"><button class="btn pri" type="button" data-ok>Listo</button></div>');
    $('[data-ok]',d).addEventListener('click',function(){
      var l=$$('input:checked',d).map(function(x){return x.value});
      ponerValor(f,c,l).then(function(){d.close();pintar({sel:'[data-c="'+c.id+'"][data-f="'+f.id+'"]'})});
    });
    abrirDlg(d,boton,'input');
  }
  /* Una entrada del historial: quién y cuándo, y cada celda que cambió (de antes → después) */
  function entradaHTML(e,enFicha){
    var yo=AT.datos.yoId?AT.datos.yoId():'',quien=esc(e.quien&&e.quien.id&&e.quien.id===yo?'Tú':e.quien&&e.quien.nombre||'Alguien'),c0='<p class="bd-hq"><b>'+quien+'</b> <span>'+esc(cuandoH(e.t))+'</span></p>';
    var existe=!!fila(e.fila),nom=existe?B.titulo(b,fila(e.fila))||'Sin nombre':e.titulo||'Sin nombre';
    var cab=enFicha?'':'<p class="bd-hf">'+(existe?'<button type="button" class="bd-hab" data-ficha="'+esc(e.fila)+'">'+esc(nom)+'</button>':'<span>'+esc(nom)+'</span>')+'</p>';
    if(e.tipo==='nueva')return '<li class="bd-he">'+cab+c0+'<p>Creó la fila.</p></li>';
    if(e.tipo==='recuperada')return '<li class="bd-he">'+cab+c0+'<p>Recuperó la fila.</p></li>';
    if(e.tipo==='borrada')return '<li class="bd-he">'+cab+c0+'<p>Eliminó la fila.</p>'+(ed&&!existe&&e.copia?'<button type="button" class="btn" data-recuperar="'+esc(e.id)+'">Recuperar fila</button>':'')+'</li>';
    var cs=e.cambios||{};
    return '<li class="bd-he">'+cab+c0+'<ul class="bd-hc">'+Object.keys(cs).map(function(k){
      var c=B.col(b,k),ch=cs[k];
      if(!c)return '<li><span class="bd-hn">Columna quitada</span></li>';
      var a=valorH(b,c,ch.a),dd=valorH(b,c,ch.d);
      return '<li><span class="bd-hn">'+esc(c.nombre)+':</span> <span class="bd-ha">'+esc(a)+'</span> <span aria-hidden="true">→</span><span class="vh"> cambió a </span> <span class="bd-hd">'+esc(dd)+'</span>'+
        (enFicha&&ed&&!B.CALCULADO[c.tipo]&&!B.SOLO_LEER[c.tipo]?' <button type="button" class="bd-hv" data-volver="'+esc(e.id+'|'+k)+'" aria-label="Volver '+esc(c.nombre)+' a «'+esc(a)+'»">Volver a «'+esc(a.length>24?a.slice(0,24)+'…':a)+'»</button>':'')+'</li>';
    }).join('')+'</ul></li>';
  }
  /* Actividad de la base: lo último que cambió, quién y cuándo, con filtro por persona y «Recuperar fila» */
  function actividad(boton){
    var d=dialogo('bd-act','Actividad de '+(b.nombre||'la base'),'<p class="hint">Lo último que cambió en esta base, quién y cuándo. Se guarda 90 días (y siempre los últimos 50 cambios de cada fila).</p>'+
      '<label class="campo-l bd-actp"><span>Persona</span><select data-act-quien><option value="">Todas</option></select></label><div class="bd-act-c"><p class="hint">Cargando…</p></div>');
    var quien='';
    function pintarAct(){
      AT.datos.historial.deBase(b.id).then(function(l){
        var sel=$('[data-act-quien]',d),ps={};l.forEach(function(e){if(e.quien&&e.quien.id)ps[e.quien.id]=e.quien.nombre||'Alguien'});
        sel.innerHTML='<option value="">Todas</option>'+Object.keys(ps).map(function(id){return '<option value="'+esc(id)+'"'+(id===quien?' selected':'')+'>'+esc(ps[id])+'</option>'}).join('');
        var fl=l.filter(function(e){return !quien||(e.quien&&e.quien.id===quien)}).slice(0,100);
        $('.bd-act-c',d).innerHTML=fl.length?'<ol class="bd-hl">'+fl.map(function(e){return entradaHTML(e,false)}).join('')+'</ol>':'<p class="hint">Todavía no hay cambios anotados'+(quien?' de esa persona':'')+'.</p>';
      });
    }
    pintarAct();
    d.addEventListener('change',function(e){if(e.target.hasAttribute('data-act-quien')){quien=e.target.value;pintarAct()}});
    d.addEventListener('click',function(e){
      var r=e.target.closest('[data-recuperar]');
      if(r&&ed){
        AT.datos.historial.deBase(b.id).then(function(l){
          var en=l.filter(function(x){return x.id===r.getAttribute('data-recuperar')})[0];if(!en||!en.copia||fila(en.fila))return;
          var nf={id:en.fila,base:b.id,v:B.clonar(en.copia.v||{}),orden:en.copia.orden||0};
          B.guardarFila(nf,{motivo:'recuperada'}).then(function(){pintar();pintarAct();decir('Se recuperó «'+(B.titulo(b,nf)||'la fila')+'».');var x=$('[data-act-quien]',d);if(x)x.focus()});
        });
        return;
      }
      var f=e.target.closest('[data-ficha]');
      if(f){var id=f.getAttribute('data-ficha');d.close();setTimeout(function(){ficha(id,null)},0)}
    });
    abrirDlg(d,boton,'[data-act-quien]');
  }
  /* La ficha de una fila: todos sus campos y lo que se relaciona con ella */
  function ficha(fid,boton,nueva){
    var f=fila(fid);if(!f)return;
    var d=dialogo('bd-ficha',B.titulo(b,f)||'Fila nueva','<div class="bd-ficha-c"></div>'+
      '<div class="bd-rel"></div>'+
      '<section class="bd-hist" aria-labelledby="bdHistT"><h3 class="bd-rel-t" id="bdHistT">Historial</h3><div class="bd-hist-c"><p class="hint">Cargando…</p></div></section>'+
      (ed?'<div class="td-bt bd-ficha-b"><button class="btn danger" type="button" data-borrar>Eliminar fila</button><button class="btn pri" type="button" data-cerrar>Listo</button></div>':''));
    function pintarFicha(){
      var ff=fila(fid);if(!ff){d.close();return}
      $('.bd-ficha-c',d).innerHTML='<dl class="bd-fcampos">'+b.columnas.map(function(c){
        return '<div><dt>'+(B.CALCULADO[c.tipo]||B.SOLO_LEER[c.tipo]||!ed?esc(c.nombre):'<label for="bdF-'+esc(c.id)+'">'+esc(c.nombre)+'</label>')+'</dt><dd>'+celda(c,ff,' id="bdF-'+esc(c.id)+'"')+'</dd></div>';
      }).join('')+'</dl>';
      $('h2',d).textContent=B.titulo(b,ff)||'Sin nombre';
    }
    pintarFicha();
    /* El historial de la fila: quién cambió qué y cuándo; «Volver a…» regresa el valor de antes */
    var verTodo=false;
    function pintarHist(){
      AT.datos.historial.deFila(fid).then(function(l){
        var cont=$('.bd-hist-c',d);if(!cont)return;
        if(!l.length){cont.innerHTML='<p class="hint">Todavía no hay cambios anotados en esta fila.</p>';return}
        var muestra=verTodo?l:l.slice(0,10);
        cont.innerHTML='<ol class="bd-hl">'+muestra.map(function(e){return entradaHTML(e,true)}).join('')+'</ol>'+
          (l.length>muestra.length?'<button type="button" class="btn" data-hist-mas>Ver los '+l.length+' cambios</button>':'');
      });
    }
    pintarHist();
    var quitarOyente=AT.datos.on(function(cm){if(cm.almacen==='historial'&&document.contains(d))pintarHist()});
    d.addEventListener('close',function(){if(typeof quitarOyente==='function')quitarOyente()});
    /* Filas de otras bases que apuntan a esta */
    B.todas().then(function(bs){
      var pr=bs.filter(function(x){return x.columnas.some(function(c){return c.tipo==='relacion'&&c.base===b.id})}).map(function(x){return B.cargar(x.id)});
      return Promise.all(pr);
    }).then(function(bs){
      var html=bs.filter(Boolean).map(function(ob){
        return ob.columnas.filter(function(c){return c.tipo==='relacion'&&c.base===b.id}).map(function(c){
          var l=B.filas(ob.id).filter(function(x){return x.v[c.id]===fid});
          return l.length?'<section><h3>'+esc(ob.nombre)+' <span class="bd-gn">'+l.length+'</span></h3><ul>'+l.map(function(x){return '<li>'+esc(B.titulo(ob,x)||'Sin nombre')+'</li>'}).join('')+'</ul></section>':'';
        }).join('');
      }).join('');
      $('.bd-rel',d).innerHTML=html?'<h3 class="bd-rel-t">Relacionadas</h3>'+html:'';
    });
    /* Lo que se cambia en la ficha se guarda igual que en la tabla */
    d.addEventListener('change',function(e){
      var t=e.target,c=B.col(b,t.getAttribute('data-c'));if(!c)return;
      var ff=fila(fid),val=t.type==='checkbox'?t.checked:B.capturar(c,t.value),m=t.id;
      ponerValor(ff,c,val).then(function(){pintarFicha();pintar();var x=document.getElementById(m);if(x)x.focus()});
    });
    d.addEventListener('click',function(e){
      if(e.target.closest('[data-hist-mas]')){verTodo=true;pintarHist();return}
      var vu=e.target.closest('[data-volver]');
      if(vu&&ed){
        var e0=vu.getAttribute('data-volver').split('|'),cc=B.col(b,e0[1]),ff0=fila(fid);if(!cc||!ff0)return;
        AT.datos.historial.deFila(fid).then(function(l){
          var en=l.filter(function(x){return x.id===e0[0]})[0],ch=en&&en.cambios&&en.cambios[cc.id];if(!ch)return;
          ponerValor(fila(fid),cc,ch.a,undefined,{juntar:false}).then(function(){pintarFicha();pintar();decir(cc.nombre+' volvió a «'+valorH(b,cc,ch.a)+'».');
            var x=d.querySelector('[data-hist-mas],[data-volver]')||$('h2',d);if(x&&x.focus)x.focus()});
        });
        return;
      }
      var t=e.target.closest('[data-multi]');if(t){multiple(fila(fid),B.col(b,t.getAttribute('data-c')),t);return}
      if(e.target.closest('[data-borrar]')){
        var ff=fila(fid);
        registrar({tipo:'filas',antes:[B.clonar(ff)],despues:[],que:'la fila eliminada'});
        B.borrarFila(ff).then(function(){
          d.close();pintar();
          decir('Se eliminó «'+(B.titulo(b,ff)||'la fila')+'». Ctrl+Z la regresa.');
          if(AT.aviso)AT.aviso('Se eliminó la fila «'+(B.titulo(b,ff)||'Sin nombre')+'».','Deshacer',deshacerUno);
        });
      }
    });
    d.addEventListener('close',function(){pintar({sel:'[data-ficha="'+fid+'"]'})});
    abrirDlg(d,null,nueva?'[data-c="'+b.columnas[0].id+'"]':'input,select,button.bd-multi,[data-cerrar]');
  }
  /* Las opciones de una columna (o una columna nueva) */
  function columna(cid,boton){
    var c=cid?B.clonar(B.col(b,cid)):{id:B.nuevoId('c'),nombre:'',tipo:'texto'},nueva=!cid,primera=cid&&b.columnas[0].id===cid,v=vista();
    B.todas().then(function(bs){
      bs.forEach(function(x){if(x.id!==b.id)B.cargar(x.id)});
      var rels=b.columnas.filter(function(k){return k.tipo==='relacion'});
      var d=dialogo('bd-col',nueva?'Columna nueva':'Columna «'+c.nombre+'»',
        '<form class="pl-form" method="dialog">'+
        '<label class="campo-l"><span>Nombre</span><input type="text" name="nombre" maxlength="60" value="'+esc(c.nombre)+'" required></label>'+
        '<label class="campo-l"><span>Tipo</span><select name="tipo"'+(primera?' disabled':'')+'>'+opciones(B.TIPOS,c.tipo)+'</select></label>'+
        (primera?'<p class="hint">La primera columna es el nombre de cada fila: siempre es de texto.</p>':'')+
        (c.origen==='departamentos'?'<p class="hint" data-si="seleccion">Las opciones son los departamentos de tu empresa: se agregan y se cambian en «Tu empresa».</p>':
          '<label class="campo-l" data-si="seleccion multiple"><span>Opciones (una por renglón)</span><textarea name="opciones" rows="4">'+esc((c.opciones||[]).join('\n'))+'</textarea></label>')+
        '<label class="campo-l" data-si="relacion"><span>Con la base</span><select name="base">'+opciones(bs.map(function(x){return [x.id,x.id===b.id?x.nombre+' (esta misma)':x.nombre]}),c.base||'')+'</select></label>'+
        '<label class="campo-l" data-si="referencia"><span>De la relación</span><select name="rel"><option value=""></option>'+opciones(rels.map(function(k){return [k.id,k.nombre]}),c.rel||'')+'</select></label>'+
        '<label class="campo-l" data-si="referencia"><span>Trae el dato</span><select name="campo"></select></label>'+
        '<label class="campo-l" data-si="suma"><span>Suma de la base</span><select name="sbase"><option value=""></option>'+opciones(bs.filter(function(x){return x.columnas.some(function(k){return k.tipo==='relacion'&&k.base===b.id})}).map(function(x){return [x.id,x.nombre]}),c.tipo==='suma'?c.base:'')+'</select></label>'+
        '<label class="campo-l" data-si="suma"><span>Las filas que se relacionan por</span><select name="srel"></select></label>'+
        '<label class="campo-l" data-si="suma"><span>Suma el campo</span><select name="scampo"></select></label>'+
        '<label class="campo-l" data-si="formula"><span>Fórmula</span><input type="text" name="expr" value="'+esc(c.expr||'')+'" placeholder="{Cantidad} * {Precio}" autocomplete="off" spellcheck="false"></label>'+
        '<p class="hint" data-si="formula">Usa el nombre de otras columnas entre llaves, + − × ÷ y paréntesis. También compara y decide: SI({Existencias} &lt; {Mínimo}; "Bajo"; "Bien"), MAX, MIN, ENTERO, REDONDEAR y DIAS({Vence}) (días que faltan). <span class="bd-prev" aria-live="polite"></span></p>'+
        '<label class="campo-l" data-si="saldo"><span>Saldo inicial</span><input type="text" inputmode="decimal" name="inicial" value="'+esc(c.tipo==='saldo'?B.dinero(Number(c.inicial)||0):'')+'" autocomplete="off"></label>'+
        '<label class="campo-l" data-si="saldo"><span>Monto de cada movimiento</span><select name="smonto"><option value=""></option>'+opciones(b.columnas.filter(function(k){return k.tipo==='numero'||k.tipo==='moneda'}).map(function(k){return [k.id,k.nombre]}),c.monto||'')+'</select></label>'+
        '<label class="campo-l" data-si="saldo"><span>Ingreso o egreso según</span><select name="ssigno"><option value="">(todo suma)</option>'+opciones(b.columnas.filter(function(k){return k.tipo==='seleccion'}).map(function(k){return [k.id,k.nombre]}),c.signo||'')+'</select></label>'+
        '<label class="campo-l" data-si="saldo"><span>Resta cuando dice</span><input type="text" name="sresta" value="'+esc(c.resta||'Egreso')+'" autocomplete="off"></label>'+
        '<label class="campo-l" data-si="saldo"><span>En el orden de</span><select name="spor"><option value="">El orden en que se agregaron</option>'+opciones(b.columnas.filter(function(k){return k.tipo==='consecutivo'||k.tipo==='fecha'||k.tipo==='numero'}).map(function(k){return [k.id,k.nombre]}),c.por||'')+'</select></label>'+
        '<p class="hint" data-si="saldo">Cada fila muestra el saldo después de su movimiento: el de la fila anterior más el ingreso o menos el egreso, empezando por el saldo inicial.</p>'+
        '<p class="hint" data-si="consecutivo">Se numera solo: cada fila nueva recibe el número que sigue. No se repite ni se vuelve a usar aunque elimines filas.</p>'+
        '<label class="pl-op" data-si="formula suma"><input type="checkbox" name="moneda"'+(c.moneda?' checked':'')+'><span>Mostrar en pesos</span></label>'+
        '<label class="campo-l"><span>Total al pie</span><select name="pie">'+opciones(B.PIES,c.pie||'')+'</select></label>'+
        '<div class="bd-col-ops"><label class="pl-op"><input type="checkbox" name="negritas"'+(c.negritas?' checked':'')+'><span>Negritas</span></label>'+
        '<label class="pl-op"><input type="checkbox" name="resaltado"'+(c.resaltado?' checked':'')+'><span>Resaltado</span></label>'+
        (primera?'':'<label class="pl-op"><input type="checkbox" name="oculta"'+(v.ocultas.indexOf(c.id)>=0?' checked':'')+'><span>Ocultar en esta vista</span></label>')+'</div>'+
        '<fieldset class="bd-colores"><legend>Color según el valor</legend>'+[0,1,2].map(function(i){var r=(c.colores||[])[i]||{};
          return '<div class="bd-regla"><select name="cop'+i+'" aria-label="Regla '+(i+1)+': condición">'+opciones([['igual','es'],['distinto','no es'],['contiene','contiene'],['mayor','es mayor que'],['menor','es menor que'],['vacio','está vacío']],r.op||'igual')+'</select>'+
            '<input type="text" name="cval'+i+'" value="'+esc(r.val==null?'':r.val)+'" aria-label="Regla '+(i+1)+': valor" autocomplete="off">'+
            '<select name="cton'+i+'" aria-label="Regla '+(i+1)+': color">'+opciones(B.TONOS,r.tono||'')+'</select></div>'}).join('')+
          '<p class="hint">La primera regla que se cumple pinta la celda. Ejemplo: es «Agotado» → Rojo.</p></fieldset>'+
        (nueva||primera?'':'<div class="td-bt bd-mover-c"><button class="btn" type="button" data-mover="-1">← Mover a la izquierda</button><button class="btn" type="button" data-mover="1">Mover a la derecha →</button></div>')+
        '<p class="td-msg" data-msg role="status"></p>'+
        '<div class="td-bt"><button class="btn pri" type="submit">'+(nueva?'Agregar columna':'Guardar')+'</button>'+(nueva||primera?'':'<button class="btn danger" type="button" data-eliminar>Eliminar columna</button>')+'</div></form>');
      var form=$('form',d);
      function sel(n){return form.elements[n]}
      function llenar(s,cols,v0){s.innerHTML='<option value=""></option>'+opciones(cols.map(function(k){return [k.id,k.nombre]}),v0||'')}
      function campoRef(){var rc=B.col(b,sel('rel').value),tb=rc&&B.base(rc.base);llenar(sel('campo'),tb?tb.columnas:[],c.campo)}
      function camposSuma(){var sb=B.base(sel('sbase').value);llenar(sel('srel'),sb?sb.columnas.filter(function(k){return k.tipo==='relacion'&&k.base===b.id}):[],c.rel);
        llenar(sel('scampo'),sb?sb.columnas.filter(function(k){return B.esNumerica(sb,k)}):[],c.campo)}
      function mostrar(){
        var t=sel('tipo').value;
        $$('[data-si]',d).forEach(function(x){x.hidden=x.getAttribute('data-si').split(' ').indexOf(t)<0});
        vista_previa();
      }
      function vista_previa(){
        var p=$('.bd-prev',d),f0=B.filas(b.id)[0];if(!p)return;
        if(sel('tipo').value!=='formula'){p.textContent='';return}
        var ex=sel('expr').value.trim();
        if(!ex){p.textContent='';return}
        if(!B.compilar(ex)){p.textContent='Así como está, la fórmula tiene un error.';return}
        var faltan=B.referencias(ex).filter(function(n){return !B.colPorNombre(b,n)});
        if(faltan.length){p.textContent='No hay columna «'+faltan[0]+'».';return}
        if(f0){var t=B.texto(b,f0,{id:c.id,tipo:'formula',expr:ex,moneda:sel('moneda').checked});p.textContent='En la primera fila da: '+t+'.'}
      }
      sel('rel').addEventListener('change',function(){c.campo='';campoRef()});
      sel('sbase').addEventListener('change',function(){c.rel='';c.campo='';camposSuma()});
      sel('tipo').addEventListener('change',mostrar);
      sel('expr').addEventListener('input',vista_previa);
      Promise.all(bs.map(function(x){return B.cargar(x.id)})).then(function(){campoRef();camposSuma()});
      mostrar();
      d.addEventListener('click',function(e){
        var mv=e.target.closest('[data-mover]');
        if(mv){
          var dir=+mv.getAttribute('data-mover'),i=b.columnas.map(function(k){return k.id}).indexOf(c.id),j=i+dir;
          if(j<1||j>=b.columnas.length){$('[data-msg]',d).textContent=dir<0?'Ya está junto al nombre.':'Ya es la última.';return}
          cambiarBase(function(x){var k=x.columnas.splice(i,1)[0];x.columnas.splice(j,0,k)},'mover la columna').then(function(){$('[data-msg]',d).textContent='Columna movida.'});
          return;
        }
        var el=e.target.closest('[data-eliminar]');
        if(el){
          if(el.getAttribute('data-seguro')!=='1'){el.setAttribute('data-seguro','1');el.textContent='¿Seguro? Toca otra vez para eliminarla';return}
          var filasAntes=B.clonar(B.filas(b.id));
          cambiarBase(function(x){x.columnas=x.columnas.filter(function(k){return k.id!==c.id});x.vistas.forEach(function(w){w.ocultas=w.ocultas.filter(function(o){return o!==c.id});if(w.agrupar===c.id)delete w.agrupar})},'eliminar la columna «'+c.nombre+'»',null)
            .then(function(){d.close();decir('Se eliminó la columna «'+c.nombre+'». Ctrl+Z la regresa.');void filasAntes});
        }
      });
      form.addEventListener('submit',function(e){
        e.preventDefault();
        var nombre=sel('nombre').value.replace(/\s+/g,' ').trim(),tipo=primera?'texto':sel('tipo').value,msg=$('[data-msg]',d);
        if(!nombre){msg.textContent='Escribe el nombre de la columna.';sel('nombre').focus();return}
        if(b.columnas.some(function(k){return k.id!==c.id&&B.sinAcentos(k.nombre)===B.sinAcentos(nombre)})){msg.textContent='Ya hay una columna con ese nombre.';sel('nombre').focus();return}
        var x={id:c.id,nombre:nombre,tipo:tipo},viejoC=nueva?null:B.col(b,c.id);
        if(tipo==='seleccion'&&c.origen==='departamentos')x.origen='departamentos';
        else if(tipo==='seleccion'||tipo==='multiple')x.opciones=(sel('opciones')?sel('opciones').value:'').split(/\n/).map(function(s){return s.trim()}).filter(function(s,i,a){return s&&a.indexOf(s)===i});
        if(tipo==='relacion'){x.base=sel('base').value;if(!x.base){msg.textContent='Elige con qué base se relaciona.';return}}
        if(tipo==='referencia'){x.rel=sel('rel').value;x.campo=sel('campo').value;if(!x.rel||!x.campo){msg.textContent='Elige la relación y el dato que trae.';return}}
        if(tipo==='suma'){x.base=sel('sbase').value;x.rel=sel('srel').value;x.campo=sel('scampo').value;if(!x.base||!x.rel||!x.campo){msg.textContent='Elige la base, la relación y el campo que se suma.';return}}
        if(tipo==='formula'){x.expr=sel('expr').value.trim();if(!B.compilar(x.expr)){msg.textContent='La fórmula tiene un error. Ejemplo: {Cantidad} * {Precio}';sel('expr').focus();return}}
        if(tipo==='saldo'){x.inicial=B.capturar({tipo:'moneda'},sel('inicial').value)||0;x.monto=sel('smonto').value;x.signo=sel('ssigno').value;x.resta=sel('sresta').value.trim()||'Egreso';x.por=sel('spor').value;
          if(!x.monto){msg.textContent='Elige la columna con el monto de cada movimiento.';return}}
        if(tipo==='consecutivo'&&viejoC&&viejoC.tipo==='consecutivo'&&viejoC.ultimo)x.ultimo=viejoC.ultimo;
        if((tipo==='formula'||tipo==='suma')&&sel('moneda').checked)x.moneda=true;
        if(sel('pie').value)x.pie=sel('pie').value;
        if(sel('negritas').checked)x.negritas=true;
        if(sel('resaltado').checked)x.resaltado=true;
        var colores=[0,1,2].map(function(i){return {op:sel('cop'+i).value,val:sel('cval'+i).value.trim(),tono:sel('cton'+i).value}}).filter(function(r){return r.tono&&(r.val!==''||r.op==='vacio')});
        if(colores.length)x.colores=colores;
        var oculta=!primera&&sel('oculta').checked,viejo=nueva?null:B.col(b,c.id);
        /* Cambiar de tipo convierte lo escrito; renombrar actualiza las fórmulas que la usan */
        var convertir=viejo&&viejo.tipo!==tipo&&!B.CALCULADO[tipo]&&!B.CALCULADO[viejo.tipo]&&tipo!=='relacion'&&viejo.tipo!=='relacion'&&tipo!=='consecutivo';
        /* Una columna que se vuelve número consecutivo numera las filas que ya hay, en el orden en que se agregaron */
        var numerar=tipo==='consecutivo'&&(!viejo||viejo.tipo!=='consecutivo');
        var antesFilas=convertir||numerar?B.clonar(B.filas(b.id)):null;
        if(numerar){var nn=0;x.ultimo=antesFilas.length}
        cambiarBase(function(base){
          if(nueva)base.columnas.push(x);else base.columnas=base.columnas.map(function(k){return k.id===x.id?x:k});
          if(viejo&&viejo.nombre!==nombre)base.columnas.forEach(function(k){if(k.tipo==='formula'&&k.expr)k.expr=k.expr.replace(/\{([^}]*)\}/g,function(m0,n){return B.sinAcentos(n.trim())===B.sinAcentos(viejo.nombre)?'{'+nombre+'}':m0})});
          base.vistas.forEach(function(w){if(w.id===v.id){w.ocultas=w.ocultas.filter(function(o){return o!==x.id});if(oculta)w.ocultas.push(x.id)}});
        },nueva?'la columna nueva':'el cambio en la columna «'+nombre+'»',null).then(function(){
          if(numerar){
            var num=antesFilas.slice().sort(function(p,q){return (p.orden||0)-(q.orden||0)}).map(function(f){var nf=B.clonar(f);nf.v[x.id]=++nn;return nf});
            registrar({tipo:'filas',antes:antesFilas,despues:B.clonar(num),que:'la numeración'});
            return B.guardarFilas(num,{historial:false});
          }
          if(convertir){
            var conv=antesFilas.map(function(f){
              var nf=B.clonar(f),r=f.v[x.id];
              if(r==null||r==='')return nf;
              var val=B.capturar(x,typeof r==='number'||typeof r==='boolean'?r:Array.isArray(r)?r.join(', '):String(r));
              if(val===''||Array.isArray(val)&&!val.length)delete nf.v[x.id];else nf.v[x.id]=val;
              return nf;
            });
            registrar({tipo:'filas',antes:antesFilas,despues:B.clonar(conv),que:'los valores convertidos'});
            return B.guardarFilas(conv);
          }
        }).then(function(){d.close();pintar({sel:'[data-col="'+x.id+'"]'});decir(nueva?'Columna «'+nombre+'» agregada.':'Columna guardada.')});
      });
      abrirDlg(d,boton,'[name="nombre"]');
    });
  }
  /* Ajustar la vista: nombre, tipo, búsqueda, filtro, orden, agrupar, fecha y columnas visibles */
  function ajustarVista(boton){
    var v=B.clonar(vista()),cols=b.columnas.map(function(c){return [c.id,c.nombre]}),sinCol=[['','—']];
    var d=dialogo('bd-vis','Ajustar la vista «'+v.nombre+'»','<form class="pl-form" method="dialog">'+
      '<div class="bd-2"><label class="campo-l"><span>Nombre de la vista</span><input type="text" name="nombre" maxlength="40" value="'+esc(v.nombre)+'" required></label>'+
      '<label class="campo-l"><span>Se ve como</span><select name="tipo">'+opciones(VISTAS,v.tipo)+'</select></label></div>'+
      '<label class="campo-l"><span>Buscar siempre</span><input type="text" name="q" value="'+esc(v.q)+'" placeholder="Palabras que deben aparecer"></label>'+
      '<fieldset class="bd-fs"><legend>Filtro</legend><div class="bd-3"><label class="campo-l"><span>Columna</span><select name="fcol">'+opciones(sinCol.concat(cols),v.f.col)+'</select></label>'+
        '<label class="campo-l"><span>Condición</span><select name="fop">'+opciones(B.OPS,v.f.op)+'</select></label>'+
        '<label class="campo-l"><span>Valor</span><input type="text" name="fval" value="'+esc(v.f.val)+'"></label></div></fieldset>'+
      '<fieldset class="bd-fs"><legend>Orden</legend><div class="bd-2"><label class="campo-l"><span>Primero por</span><select name="scol">'+opciones(sinCol.concat(cols),v.s.col)+'</select></label>'+
        '<label class="campo-l"><span>Dirección</span><select name="sdir">'+opciones([['1','De menor a mayor (A→Z)'],['-1','De mayor a menor (Z→A)']],String(v.s.dir))+'</select></label>'+
        '<label class="campo-l"><span>Luego por</span><select name="s2col">'+opciones(sinCol.concat(cols),v.s2.col)+'</select></label>'+
        '<label class="campo-l"><span>Dirección</span><select name="s2dir">'+opciones([['1','De menor a mayor (A→Z)'],['-1','De mayor a menor (Z→A)']],String(v.s2.dir))+'</select></label></div></fieldset>'+
      '<label class="campo-l" data-vt="tabla tablero"><span>Agrupar por</span><select name="agrupar">'+opciones(sinCol.concat(b.columnas.filter(function(c){return ['seleccion','texto','casilla','relacion','fecha','telefono'].indexOf(c.tipo)>=0}).map(function(c){return [c.id,c.nombre]})),v.agrupar||'')+'</select></label>'+
      '<label class="campo-l" data-vt="calendario"><span>Fecha del calendario</span><select name="fecha">'+opciones(sinCol.concat(b.columnas.filter(function(c){return c.tipo==='fecha'}).map(function(c){return [c.id,c.nombre]})),v.fecha||'')+'</select></label>'+
      '<fieldset class="bd-fs"><legend>Columnas que se ven</legend><div class="bd-col-ops">'+b.columnas.map(function(c,i){
        return '<label class="pl-op"><input type="checkbox" name="ver" value="'+esc(c.id)+'"'+(i===0||v.ocultas.indexOf(c.id)<0?' checked':'')+(i===0?' disabled':'')+'><span>'+esc(c.nombre)+'</span></label>';
      }).join('')+'</div></fieldset>'+
      '<p class="td-msg" data-msg role="status"></p>'+
      '<div class="td-bt"><button class="btn pri" type="submit">Guardar vista</button>'+(b.vistas.length>1?'<button class="btn danger" type="button" data-eliminar>Eliminar vista</button>':'')+'</div></form>');
    var form=$('form',d);
    function tipoVista(){var t=form.elements.tipo.value;$$('[data-vt]',d).forEach(function(x){x.hidden=x.getAttribute('data-vt').split(' ').indexOf(t)<0})}
    form.elements.tipo.addEventListener('change',tipoVista);tipoVista();
    d.addEventListener('click',function(e){
      var el=e.target.closest('[data-eliminar]');if(!el)return;
      if(el.getAttribute('data-seguro')!=='1'){el.setAttribute('data-seguro','1');el.textContent='¿Seguro? Toca otra vez';return}
      cambiarBase(function(x){x.vistas=x.vistas.filter(function(w){return w.id!==v.id})},'eliminar la vista',null).then(function(){
        vistaId=b.vistas[0].id;if(op.alCambiar)op.alCambiar({vista:vistaId});d.close();pintar({sel:'[data-vista="'+vistaId+'"]'});decir('Vista eliminada.');
      });
    });
    form.addEventListener('submit',function(e){
      e.preventDefault();
      var E=form.elements,nombre=E.nombre.value.trim();
      if(!nombre){$('[data-msg]',d).textContent='Escribe el nombre de la vista.';E.nombre.focus();return}
      var nv={id:v.id,nombre:nombre,tipo:E.tipo.value,q:E.q.value.trim(),f:{col:E.fcol.value,op:E.fop.value,val:E.fval.value.trim()},
        s:{col:E.scol.value,dir:+E.sdir.value===-1?-1:1},s2:{col:E.s2col.value,dir:+E.s2dir.value===-1?-1:1},
        ocultas:b.columnas.slice(1).map(function(c){return c.id}).filter(function(id){return !$$('input[name="ver"]',d).some(function(x){return x.value===id&&x.checked})})};
      if(E.agrupar.value)nv.agrupar=E.agrupar.value;
      if(E.fecha.value)nv.fecha=E.fecha.value;
      if(v.mes)nv.mes=v.mes;
      cambiarBase(function(x){x.vistas=x.vistas.map(function(w){return w.id===v.id?nv:w})},'el ajuste de la vista',null).then(function(){d.close();pintar({sel:'[data-vista="'+v.id+'"]'});decir('Vista guardada.')});
    });
    abrirDlg(d,boton,'[name="nombre"]');
  }
  /* Importar CSV a esta base: las columnas que ya están, por nombre; las demás, nuevas */
  function importarCSV(boton){
    var d=dialogo('bd-csv','Importar CSV a «'+b.nombre+'»','<p class="td-p">Un archivo CSV de Excel, Hojas de cálculo u otra app. La primera fila son los nombres de las columnas: las que ya están aquí se llenan; las demás se agregan con su tipo (números, pesos como $1,250.50, fechas día/mes/año, sí o no).</p>'+
      '<div class="td-bt"><button class="btn pri" type="button" data-archivo>Elegir archivo</button><input type="file" accept=".csv,text/csv,text/plain" hidden></div>'+
      '<label class="campo-l"><span>O pega aquí el contenido</span><textarea rows="5" data-texto></textarea></label>'+
      '<p class="td-msg" data-msg role="status"></p><div class="td-bt"><button class="btn" type="button" data-pegar>Importar lo pegado</button></div>');
    var inp=$('input[type="file"]',d);
    function importarTexto(txt){
      var r=B.deCSV(b,txt),msg=$('[data-msg]',d);
      if(r.error){msg.textContent=r.error;return}
      var antesBase=B.clonar(b),nuevasFilas=r.filas.map(function(v,i){var f=B.nuevaFila(b.id,v);f.orden+=i;return f});
      var nb=B.clonar(b);r.nuevas.forEach(function(c){nb.columnas.push(c)});
      b=nb;
      B.guardarBase(nb).then(function(){return B.guardarFilas(nuevasFilas)}).then(function(){
        registrar({tipo:'base',antes:antesBase,despues:B.clonar(nb),que:'las columnas importadas'});
        registrar({tipo:'filas',antes:[],despues:B.clonar(nuevasFilas),que:'las filas importadas'});
        d.close();pintar();
        decir('Se importaron '+nuevasFilas.length+(nuevasFilas.length===1?' fila':' filas')+(r.nuevas.length?' y '+r.nuevas.length+(r.nuevas.length===1?' columna nueva':' columnas nuevas'):'')+'.');
      });
    }
    $('[data-archivo]',d).addEventListener('click',function(){inp.click()});
    inp.addEventListener('change',function(){var f=inp.files&&inp.files[0];if(!f)return;if(f.size>10*1024*1024){$('[data-msg]',d).textContent='El archivo es demasiado grande.';return}f.text().then(importarTexto)});
    $('[data-pegar]',d).addEventListener('click',function(){var t=$('[data-texto]',d).value;if(!t.trim()){$('[data-msg]',d).textContent='Pega primero el contenido del CSV.';return}importarTexto(t)});
    abrirDlg(d,boton,'[data-archivo]');
  }

  return {destruir:function(){vivo=false;if(quitar)quitar();Object.keys(esperaTexto).forEach(function(k){clearTimeout(esperaTexto[k])})},
    base:function(){return b},vista:function(){return vistaId}};
}

/* ---------- Al imprimir: la vista elegida como tabla (sin campos) ---------- */
function tablaPapel(a){
  var s=document.createElement('section');s.className='bd bd-papel';
  var b=B.base(a.base);
  if(!b){s.innerHTML='<p class="hint">Base de datos.</p>';return s}
  var v=b.vistas.filter(function(x){return x.id===a.vista})[0]||b.vistas[0],cols=b.columnas.filter(function(c,i){return i===0||v.ocultas.indexOf(c.id)<0}),fs=B.filasVista(b,v);
  var pie=cols.some(function(c){return c.pie});
  s.innerHTML='<h3 class="bd-nombre-t">'+esc(b.nombre)+(v.nombre&&b.vistas.length>1&&v.nombre!==b.nombre?' <small>'+esc(v.nombre)+'</small>':'')+'</h3>'+
    '<table class="nb-tab bd-tabla-p'+(cols.length>10?' bd-p-muchas':cols.length>6?' bd-p-varias':'')+'"><thead><tr>'+cols.map(function(c){return '<th scope="col"'+(B.esNumerica(b,c)?' class="num"':'')+'>'+esc(c.nombre)+'</th>'}).join('')+'</tr></thead><tbody>'+
    fs.map(function(f){return '<tr>'+cols.map(function(c){var n=B.valor(b,f,c),t=B.tonoCelda(b,f,c);return '<td class="'+(B.esNumerica(b,c)?'num':'')+(typeof n==='number'&&n<0?' neg':'')+(c.negritas?' bd-neg':'')+(t?' bd-t-'+t:'')+'">'+esc(B.texto(b,f,c))+'</td>'}).join('')+'</tr>'}).join('')+'</tbody>'+
    (pie&&fs.length?'<tfoot><tr class="nb-tot">'+cols.map(function(c){var t=B.total(b,fs,c);return '<td'+(B.esNumerica(b,c)?' class="num"':'')+'>'+(t?esc(B.totalTexto(t)):'')+'</td>'}).join('')+'</tr></tfoot>':'')+'</table>'+
    '<p class="bd-n">'+fs.length+(fs.length===1?' fila':' filas')+'</p>';
  return s;
}

/* ---------- Al leer y al imprimir ---------- */
var montajes=0;
function contenedor(){var d=document.createElement('section');d.id='bdm'+(++montajes);return d}
if(AT.bloques&&AT.bloques.registrar){
  AT.bloques.registrar('basedatos',{
    dibujar:function(n,c,h){
      var a=h.attrs(n),pag=document.body.getAttribute('data-pagina');
      if(pag!=='documento')return tablaPapel(a);
      var d=contenedor(),id=a.id;
      d.setAttribute('aria-label','Base de datos');
      /* En tus documentos se usa igual que al editar; lo que cambia el bloque (vista, base nueva) se guarda en la página */
      var editable=!!(AT.docActual&&AT.docCambio);
      montar(d,{base:a.base,vista:a.vista,semilla:a.semilla,clave:id,editable:editable,alCambiar:function(x){
        var blk=(AT.docActual&&AT.docActual.contenido.content||[]).filter(function(bq){return bq.type==='basedatos'&&bq.attrs&&bq.attrs.id===id})[0];
        if(!blk||!AT.docCambio)return;
        if(x.base){blk.attrs.base=x.base;delete blk.attrs.semilla}
        if(x.vista)blk.attrs.vista=x.vista;
        AT.docCambio();
      }});
      return d;
    },
    texto:function(n){var a=n.attrs||{};return a.base?B.textoPlano(a.base)+'\n':'Base de datos\n'}
  });
}
if(AT.piezas&&AT.piezas.md)AT.piezas.md.basedatos=function(n){var a=n.attrs||{};return (a.base&&B.tablaMd(a.base,a.vista))||'**Base de datos**'};

/* ---------- Editor ---------- */
var T=window.Tiptap;
if(T&&AT.editor){
  var abrirNueva=false;
  var Nodo=T.Node.create({
    name:'basedatos',group:'block',atom:true,selectable:true,draggable:false,
    addAttributes:function(){
      function attr(k,def,json){return {default:def,parseHTML:function(e){var v=e.getAttribute('data-'+k);if(v==null)return def;if(!json)return v;try{return JSON.parse(v)}catch(x){return def}},
        renderHTML:function(a){var o={};if(a[k]!=null&&a[k]!=='')o['data-'+k]=json?JSON.stringify(a[k]):a[k];return o}}}
      return {base:attr('base',''),vista:attr('vista',''),semilla:attr('semilla',null,true)};
    },
    parseHTML:function(){return [{tag:'div[data-basedatos]'}]},
    renderHTML:function(o){return ['div',T.mergeAttributes(o.HTMLAttributes,{'data-basedatos':''})]},
    addNodeView:function(){
      return function(p){
        var dom=contenedor(),node=p.node,ctl;
        dom.contentEditable='false';dom.className='bd-ed';
        function poner(x){
          var pos=typeof p.getPos==='function'?p.getPos():null;if(pos==null)return;
          var tr=p.editor.state.tr;
          if(x.base){tr.setNodeAttribute(pos,'base',x.base);tr.setNodeAttribute(pos,'semilla',null)}
          if(x.vista)tr.setNodeAttribute(pos,'vista',x.vista);
          p.editor.view.dispatch(tr);
        }
        ctl=montar(dom,{base:node.attrs.base,vista:node.attrs.vista,semilla:node.attrs.semilla,clave:node.attrs.id,editable:true,alCambiar:poner,enfocar:abrirNueva});
        abrirNueva=false;
        return {dom:dom,
          update:function(n){if(n.type.name!=='basedatos')return false;var cambio=n.attrs.base!==node.attrs.base&&!!node.attrs.base;node=n;if(cambio){ctl.destruir();ctl=montar(dom,{base:n.attrs.base,vista:n.attrs.vista,editable:true,alCambiar:poner})}return true},
          destroy:function(){ctl.destruir()},
          stopEvent:function(){return true},
          ignoreMutation:function(){return true}};
      };
    }
  });
  AT.editorExtensiones=(AT.editorExtensiones||[]).concat([Nodo]);
  if(AT.editorConId)AT.editorConId.push('basedatos');
  if(AT.editorInsertar)AT.editorInsertar.push({k:'base',t:'Base de datos',d:'Filas y columnas con tipos, fórmulas, relaciones y vistas',i:'datos',
    p:'base datos tabla inventario clientes productos columnas filas vistas tablero galeria calendario formula relacion csv',
    f:function(c){abrirNueva=true;return c.insertContent({type:'basedatos',attrs:{semilla:SEMILLA()}})}});
}
/* La base vacía de «/base»: el nombre y una vista de tabla */
function SEMILLA(){return {nombre:'Base de datos',columnas:[{id:'c-nombre',nombre:'Nombre',tipo:'texto'},{id:B.nuevoId('c'),nombre:'Notas',tipo:'texto'}],vistas:[B.vistaNueva('Tabla','tabla')],filas:[]}}

AT.basedatos={montar:montar,tablaPapel:tablaPapel,semillaVacia:SEMILLA};
})();
