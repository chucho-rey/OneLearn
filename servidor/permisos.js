/* OneBook: los permisos en el servidor. Las mismas reglas que la app (empresa.js: salas y departamentos; datos.js:
   la lista de cada página), para que cada persona reciba solo lo que puede ver y solo guarde lo que puede editar.
   Funciones puras (sin archivos ni red): servidor.js las llama con la empresa guardada y los almacenes.

   - Persona: la de la sesión, buscada en la empresa (sin borrar). Propietario y administrador administran todo.
   - Páginas (documentos y papelera): nivel = el mayor entre su lista (dueño 4, admin 3, editor 2, lector 1) y su sala
     (General: toda la empresa edita; la de un departamento: responsable administra, miembro edita, consulta ve; más los
     departamentos y personas que la sala agrega). Privado: solo su lista. Una página sin lista está en la General.
     En el servidor solo cuenta el id de la persona (no el correo: cada quien puede cambiar el suyo).
   - Bases: las del inventario (rol productos, movimientos y compras) son de toda la empresa. Las demás se ven si se ve
     su página (base.doc) o una página o un tablero que la usa (attrs.base o cfg.base en su contenido), y se editan si
     se puede editar alguna de esas páginas. Filas e historial siguen a su base.
   - Plantillas propias: de su autor (las que no tienen autor, de quien administra).
   - Empresa (localStorage «empresa»): quien administra cambia todo; los demás, su nombre, su correo y su tablero
     («Lo tuyo»); el responsable de un departamento, además, el departamento, quién está en él y las salas que
     administra (y puede crear salas entre departamentos). El perfil (módulos), solo quien administra. */
'use strict';

const GENERAL='sa-general';
const NIVEL={dueno:4,admin:3,editor:2,lector:1};
const ACC_SALA={admin:3,edita:2,ve:1};
const COMPARTIDAS=['productos','movimientos','compras'];

function esObj(o){return !!o&&typeof o==='object'&&!Array.isArray(o)}
function lista(x){return Array.isArray(x)?x:[]}
function persona(emp,pid){return emp&&pid?lista(emp.personas).filter(function(p){return esObj(p)&&p.id===pid&&!p.borrado})[0]||null:null}
function esAdmin(p){return !!p&&(p.rol==='propietario'||p.rol==='admin')}
function sala(emp,sid){return emp&&sid?lista(emp.salas).filter(function(s){return esObj(s)&&s.id===sid&&!s.borrado})[0]||null:null}

/* El rol en una sala: admin, editor, lector o '' */
function rolEnSala(emp,sid,p){
  const sa=sala(emp,sid);if(!sa||!p)return '';
  if(esAdmin(p))return 'admin';
  const deptos=esObj(p.deptos)?p.deptos:{},acc=esObj(sa.acceso)?sa.acceso:{};
  let n=sa.tipo==='general'?2:0;
  if(sa.tipo==='depto'){const r=deptos[sa.depto];n=Math.max(n,r==='responsable'?3:r==='miembro'?2:r==='consulta'?1:0)}
  const ad=esObj(acc.deptos)?acc.deptos:{};
  Object.keys(ad).forEach(function(d){const r=deptos[d];if(r)n=Math.max(n,r==='consulta'||ad[d]==='ve'?1:2)});
  const ap=esObj(acc.personas)?acc.personas:{};
  if(ap[p.id])n=Math.max(n,ACC_SALA[ap[p.id]]||0);
  return n>=3?'admin':n===2?'editor':n===1?'lector':'';
}
function salaDeDoc(d){
  const a=d&&d.acceso;
  if(!esObj(a)||!a.dueno)return GENERAL;
  return typeof a.sala==='string'&&/^(sa-[\w-]{4,40}|privado)$/.test(a.sala)?a.sala:'privado';
}
function rolLista(a,p){
  if(esObj(a.dueno)&&a.dueno.id===p.id)return 'dueno';
  const m=lista(a.personas).filter(function(x){return esObj(x)&&x.id===p.id})[0];
  return m&&m.rol!=='dueno'&&NIVEL[m.rol]?m.rol:'ninguno';
}
/* El nivel de una persona en una página: 0 nada, 1 ver, 2 editar, 3 administrar (compartir), 4 dueño */
function nivelDoc(emp,d,p){
  if(!esObj(d)||!p)return 0;
  const a=d.acceso;
  let r=esObj(a)&&a.dueno?rolLista(a,p):'ninguno';
  const sa=salaDeDoc(d);
  const deAqui=!esObj(a)||!a.empresa||!emp||a.empresa===emp.id;
  if(sa!=='privado'&&deAqui){const rs=rolEnSala(emp,sa,p);if(rs&&(NIVEL[rs]||0)>(NIVEL[r]||0))r=rs}
  return NIVEL[r]||0;
}
/* Las bases que nombra un contenido (attrs.base de un bloque, cfg.base de un reporte o una gráfica) */
function refsBases(o,set,prof){
  if((prof||0)>40)return;
  if(Array.isArray(o)){o.forEach(function(x){refsBases(x,set,(prof||0)+1)});return}
  if(!esObj(o))return;
  if(typeof o.base==='string'&&o.base)set.add(o.base);
  Object.keys(o).forEach(function(k){const v=o[k];if(v&&typeof v==='object')refsBases(v,set,(prof||0)+1)});
}
function tableroDe(x){return esObj(x)&&esObj(x.tablero)?x.tablero:null}

/* Lo que una persona puede ver y editar, calculado una vez por petición */
function contexto(emp,datos,p){
  const c={p:p,emp:emp,docsVer:new Set(),docsEditar:new Set(),basesVer:new Set(),basesEditar:new Set(),admin:esAdmin(p)};
  if(!p)return c;
  const refVer=new Set(),refEditar=new Set();
  ['documentos','papelera'].forEach(function(a){
    const al=datos[a]||{};
    Object.keys(al).forEach(function(id){
      const d=al[id].d;if(!esObj(d))return;
      const n=nivelDoc(emp,d,p);
      if(n>=1){c.docsVer.add(a+'|'+id);refsBases(d.contenido,refVer)}
      if(n>=2){c.docsEditar.add(a+'|'+id);refsBases(d.contenido,refEditar)}
    });
  });
  /* Tableros: el de la empresa, el tuyo y la portada de las salas que ves */
  if(emp){
    const te=tableroDe(emp);if(te){refsBases(te,refVer);if(c.admin)refsBases(te,refEditar)}
    const tp=tableroDe(p);if(tp){refsBases(tp,refVer);refsBases(tp,refEditar)}
    lista(emp.salas).forEach(function(s){
      if(!esObj(s)||s.borrado)return;
      const r=rolEnSala(emp,s.id,p),t=tableroDe(s);
      if(t&&r){refsBases(t,refVer);if(r==='admin')refsBases(t,refEditar)}
    });
  }
  const bases=datos.bases||{};
  Object.keys(bases).forEach(function(id){
    const b=bases[id].d;if(!esObj(b))return;
    if(COMPARTIDAS.indexOf(b.rol)>=0){c.basesVer.add(id);c.basesEditar.add(id);return}
    const hogar=typeof b.doc==='string'?b.doc:'';
    /* Una base sin página propia es de quien administra la empresa (y de quien la vea en una página o un tablero) */
    if(!hogar&&c.admin){c.basesVer.add(id);c.basesEditar.add(id);return}
    if(c.docsVer.has('documentos|'+hogar)||c.docsVer.has('papelera|'+hogar)||refVer.has(id))c.basesVer.add(id);
    if(c.docsEditar.has('documentos|'+hogar)||c.docsEditar.has('papelera|'+hogar)||refEditar.has(id))c.basesEditar.add(id);
  });
  return c;
}

/* ¿Puede ver este registro? (r = lo guardado: {d}) */
function puedeVer(c,a,id,d){
  if(!c.p)return false;
  if(a==='ls')return true;
  if(a==='documentos'||a==='papelera')return c.docsVer.has(a+'|'+id);
  if(a==='bases')return c.basesVer.has(id);
  if(a==='filas'||a==='historial')return esObj(d)&&c.basesVer.has(d.base);
  if(a==='plantillas')return esObj(d)&&(d.autor?d.autor===c.p.id:c.admin);
  return false;
}

/* Comparación estable (llaves ordenadas) */
function canon(o){return JSON.stringify(o,function(k,v){return esObj(v)?Object.keys(v).sort().reduce(function(r,x){r[x]=v[x];return r},{}):v})}
function clon(o){return o==null?o:JSON.parse(JSON.stringify(o))}
/* Lo de una página que cambia sus permisos (dueño, lista, sala) */
function permisosDoc(d){const a=esObj(d)&&esObj(d.acceso)?d.acceso:{};return canon({dueno:a.dueno&&a.dueno.id||'',personas:lista(a.personas).map(function(x){return [x&&x.id,x&&x.rol]}),sala:salaDeDoc(d),empresa:a.empresa||''})}
/* ¿Solo cambió la lista de solicitudes? (pedir permiso lo hace quien solo puede ver) */
function soloSolicitudes(ant,nuevo){
  if(!esObj(ant)||!esObj(nuevo))return false;
  const x=clon(nuevo),y=clon(ant);
  [x,y].forEach(function(o){if(esObj(o.acceso)){delete o.acceso.solicitudes;delete o.acceso.cambio}});
  return canon(x)===canon(y);
}

/* ¿Puede guardar este cambio? ant = lo que hay en el servidor (d o null), nuevo = lo que llega (null = borrar) */
function puedeEscribir(c,a,id,ant,nuevo,emp){
  const p=c.p;if(!p)return false;
  if(a==='ls'){
    if(id==='folios')return true;
    if(id==='perfil')return c.admin;
    if(id==='empresa')return puedeEmpresa(leerLS(ant),leerLS(nuevo),p);
    return false;
  }
  if(a==='documentos'||a==='papelera'){
    if(ant){
      const n=nivelDoc(emp,ant,p);
      if(nuevo==null)return n>=2;
      if(n>=2){
        /* Cambiar quién entra o moverla de sala: quien la administra, y solo a una sala donde puede editar */
        if(permisosDoc(ant)!==permisosDoc(nuevo))return n>=3&&(salaDeDoc(ant)===salaDeDoc(nuevo)||salaPermite(emp,nuevo,p));
        return true;
      }
      return n>=1&&soloSolicitudes(ant,nuevo);
    }
    if(nuevo==null)return true;
    /* Una página nueva: en Privado o en una sala donde puede editar */
    return nivelDoc(emp,nuevo,p)>=2&&salaPermite(emp,nuevo,p);
  }
  if(a==='bases'){
    if(ant)return c.basesEditar.has(id);
    if(nuevo==null)return true;
    /* Una base nueva: si puede editar su página (o es del inventario, de toda la empresa) */
    if(COMPARTIDAS.indexOf(nuevo.rol)>=0)return true;
    const hogar=esObj(nuevo)&&typeof nuevo.doc==='string'?nuevo.doc:'';
    if(!hogar)return c.admin;
    return c.docsEditar.has('documentos|'+hogar)||c.docsEditar.has('papelera|'+hogar);
  }
  if(a==='filas'||a==='historial'){
    const b=esObj(nuevo)?nuevo.base:esObj(ant)?ant.base:'';
    if(esObj(ant)&&esObj(nuevo)&&ant.base!==nuevo.base)return false;
    return c.basesEditar.has(b);
  }
  if(a==='plantillas'){
    /* Cada plantilla es de quien la hizo (el servidor le pone autor al recibirla); las de antes, sin autor, de quien
       administra la empresa. El autor no se cambia */
    if(esObj(nuevo)&&nuevo.autor&&nuevo.autor!==(esObj(ant)&&ant.autor||p.id))return false;
    if(ant)return ant.autor?ant.autor===p.id:c.admin;
    return nuevo==null||esObj(nuevo);
  }
  return false;
}
function salaPermite(emp,d,p){const sa=salaDeDoc(d);if(sa==='privado')return true;const r=rolEnSala(emp,sa,p);return r==='editor'||r==='admin'}
function leerLS(v){if(v==null)return null;try{const o=JSON.parse(String(v));return esObj(o)?o:null}catch(e){return null}}

/* Cambios a la empresa: se deshace lo que esta persona sí puede cambiar y lo demás debe quedar igual */
function puedeEmpresa(ant,nueva,p){
  if(!esObj(nueva)||!esObj(ant))return false;
  const yo=persona(ant,p.id);if(!yo)return false;
  if(esAdmin(yo))return lista(nueva.personas).some(function(x){return esObj(x)&&!x.borrado&&x.rol==='propietario'});
  const x=clon(nueva);
  x.cambio=ant.cambio;
  function por(l,id){return lista(l).filter(function(o){return esObj(o)&&o.id===id})[0]}
  function igualar(o,de,campos){campos.forEach(function(k){if(de&&k in de)o[k]=clon(de[k]);else delete o[k]})}
  /* Tus datos y tu tablero */
  const mio=por(x.personas,p.id),mioAnt=por(ant.personas,p.id);
  if(mio)igualar(mio,mioAnt,['nombre','correo','tablero','cambio']);
  /* Lo de los departamentos que administras y las salas que administras */
  const mios=Object.keys(esObj(yo.deptos)?yo.deptos:{}).filter(function(d){return yo.deptos[d]==='responsable'});
  mios.forEach(function(did){
    const d=por(x.departamentos,did),dAnt=por(ant.departamentos,did);
    if(d&&dAnt)igualar(d,dAnt,Object.keys(Object.assign({},d,dAnt)));
    lista(x.personas).forEach(function(q){
      const qa=por(ant.personas,q.id);if(!qa||!esObj(q.deptos))return;
      if(esObj(qa.deptos)&&did in qa.deptos)q.deptos[did]=qa.deptos[did];else delete q.deptos[did];
      q.cambio=qa.cambio;
    });
  });
  lista(x.salas).forEach(function(s,i){
    const sAnt=por(ant.salas,s.id);
    if(sAnt){if(rolEnSala(ant,s.id,yo)==='admin')x.salas[i]=clon(sAnt)}
    else if(mios.length&&s.tipo==='libre')x.salas[i]=null;
  });
  x.salas=lista(x.salas).filter(function(s){return s!==null});
  return canon(x)===canon(ant);
}

module.exports={GENERAL:GENERAL,COMPARTIDAS:COMPARTIDAS,persona:persona,esAdmin:esAdmin,rolEnSala:rolEnSala,salaDeDoc:salaDeDoc,
  nivelDoc:nivelDoc,contexto:contexto,puedeVer:puedeVer,puedeEscribir:puedeEscribir,puedeEmpresa:puedeEmpresa,canon:canon};
