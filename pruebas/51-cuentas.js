/* Cuentas y permisos en el servidor (servidor/servidor.js y servidor/permisos.js), directo contra su API: lo que el
   navegador no deja hacer, el servidor tampoco lo acepta.
   - «Crea tu empresa» (/api/arranque) solo una vez; iniciar sesión (el usuario sin importar mayúsculas).
   - A cada quien solo le llega lo que puede ver: páginas de sus salas, sus bases y filas, y las bases del inventario
     (de toda la empresa); lo demás llega como borrado.
   - Lo que no puede escribir se rechaza («denegados»): una página de otra sala, filas de una base ajena, subirse de
     rol en la empresa, crear una página en una sala donde no edita. Sí puede: filas de su sala, una página privada,
     su propio tablero.
   - Plantillas: cada una es de quien la hizo (el servidor pone el autor); nadie más la ve ni la cambia.
   - Si cambian tus permisos (otro departamento), la siguiente sincronización vuelve a recibir todo («reinicio»).
   - Un responsable renombra su departamento, no otro.
   - Las cuentas solo las ve quien administra; cambiar tu contraseña cierra tus otras sesiones; una cuenta
     desactivada pierde su sesión. */
'use strict';
const {prueba,pagina,cerrar,api}=require('./lib');

prueba('Cuentas y permisos en el servidor',async function({browser,r}){
  const pg=await pagina(browser,{perfil:false});
  const S=pg.servidorPrueba;
  const T=new Date().toISOString(),mas=function(s){return new Date(Date.now()+s*1000).toISOString()};
  const sala=function(id,tipo,depto){return {id:id,tipo:tipo,depto:depto,nombre:tipo==='general'?'General':'',color:'gris',acceso:{deptos:{},personas:{}},creado:T,cambio:T}};
  const emp={formato:1,id:'e-cuentas1',nombre:'Papelería Prueba',giro:'tienda',telefono:'',rfc:'',creado:T,cambio:T,
    personas:[{id:'u-duena01',nombre:'Dueña',correo:'',rol:'propietario',deptos:{'dp-ventas1':'responsable','dp-admin01':'responsable'},creado:T,cambio:T}],
    departamentos:[{id:'dp-ventas1',nombre:'Ventas',color:'acento',creado:T,cambio:T},{id:'dp-admin01',nombre:'Administración',color:'verde',creado:T,cambio:T}],
    salas:[sala('sa-general','general'),sala('sa-dventas1','depto','dp-ventas1'),sala('sa-dadmin01','depto','dp-admin01')]};

  /* ---------- Crea tu empresa e iniciar sesión ---------- */
  const ar=await api(S,'POST','arranque',{empresa:emp,perfil:{perfil:'negocio',modulos:['negocio']},usuario:'Duena',contrasena:'secreta-123'});
  r.cumple(ar.status===200&&ar.json.usuario==='duena'&&ar.json.persona.rol==='propietario'&&!!ar.cookie,'«Crea tu empresa» crea la empresa y la cuenta del propietario (con su sesión)',ar.json);
  const A=ar.cookie;
  r.igual((await api(S,'POST','arranque',{empresa:emp,usuario:'otra',contrasena:'12345678'})).status,409,'y solo se puede una vez');
  r.igual((await api(S,'POST','arranque',{empresa:emp,usuario:'otra',contrasena:'12345678'})).json.error,'Esta empresa ya existe: inicia sesión.','lo explica');

  /* La dueña sube a Vendedor (Ventas), páginas en Ventas, Administración y la General, sus bases y filas */
  const emp2=JSON.parse(JSON.stringify(emp));emp2.cambio=mas(1);
  emp2.personas.push({id:'u-vende01',nombre:'Vendedor',correo:'',rol:'miembro',deptos:{'dp-ventas1':'miembro'},creado:T,cambio:T});
  const acc=function(s){return {dueno:{id:'u-duena01'},personas:[],solicitudes:[],sala:s,empresa:'e-cuentas1'}};
  const docV={id:'d-ventas1',titulo:'Ventas',acceso:acc('sa-dventas1'),contenido:{type:'doc',content:[]}};
  const docA={id:'d-admin01',titulo:'Nómina',acceso:acc('sa-dadmin01'),contenido:{type:'doc',content:[]}};
  const docG={id:'d-gral01',titulo:'Avisos',acceso:acc('sa-general'),contenido:{type:'doc',content:[]}};
  const subeA=await api(S,'POST','cambios',{dispositivo:'dv-a',cambios:[{a:'ls',id:'empresa',d:JSON.stringify(emp2),t:mas(1)},
    {a:'documentos',id:'d-ventas1',d:docV},{a:'documentos',id:'d-admin01',d:docA},{a:'documentos',id:'d-gral01',d:docG},
    {a:'bases',id:'bd-v1',d:{id:'bd-v1',doc:'d-ventas1',nombre:'Clientes'}},{a:'bases',id:'bd-a1',d:{id:'bd-a1',doc:'d-admin01',nombre:'Sueldos'}},
    {a:'bases',id:'bd-p1',d:{id:'bd-p1',doc:'d-admin01',rol:'productos',nombre:'Productos'}},
    {a:'filas',id:'f-v1',d:{id:'f-v1',base:'bd-v1',v:{x:1}}},{a:'filas',id:'f-a1',d:{id:'f-a1',base:'bd-a1',v:{sueldo:99999}}}]},A);
  r.cumple(subeA.json.aceptados===9&&!subeA.json.denegados.length,'quien administra sube la empresa, las páginas, las bases y las filas',subeA.json);
  const ct=await api(S,'POST','cuentas',{persona:'u-vende01',usuario:'vende',contrasena:'vende-1234'},A);
  r.cumple(ct.status===200&&ct.json.usuario==='vende','y crea la cuenta de Vendedor',ct.json);
  r.igual((await api(S,'POST','cuentas',{persona:'u-nadie01',usuario:'nadie',contrasena:'12345678'},A)).status,404,'no se crea la cuenta de alguien que no está en la empresa');
  r.igual((await api(S,'POST','sesion',{usuario:'vende',contrasena:'mal'})).status,401,'con otra contraseña no entra');
  const B1=await api(S,'POST','sesion',{usuario:'VENDE',contrasena:'vende-1234'});
  r.cumple(B1.status===200&&B1.json.persona.id==='u-vende01'&&!!B1.cookie,'con la suya entra (el usuario, sin importar mayúsculas)',B1.json);
  const B=B1.cookie;

  /* ---------- Lo que le llega a Vendedor ---------- */
  const vb=(await api(S,'GET','cambios?desde=0',null,B)).json;
  const ve=vb.cambios.filter(function(c){return c.d!=null}).map(function(c){return c.a+':'+c.id}).sort().join(' ');
  const oculto=vb.cambios.filter(function(c){return c.d==null}).map(function(c){return c.a+':'+c.id}).sort().join(' ');
  r.igual(ve,'bases:bd-p1 bases:bd-v1 documentos:d-gral01 documentos:d-ventas1 filas:f-v1 ls:empresa ls:perfil','a Vendedor le llegan la General, Ventas, sus bases y filas, y el inventario (de toda la empresa)');
  r.igual(oculto,'bases:bd-a1 documentos:d-admin01 filas:f-a1','lo de Administración le llega como borrado (sin su contenido)');
  r.cumple(!JSON.stringify(vb).includes('99999')&&!JSON.stringify(vb).includes('Nómina'),'nada de lo ajeno viaja, ni siquiera el título');

  /* ---------- Lo que puede y no puede escribir ---------- */
  const sube=await api(S,'POST','cambios',{dispositivo:'dv-b',cambios:[
    {a:'documentos',id:'d-admin01',d:Object.assign({},docA,{titulo:'Cambiada'}),t:mas(2)},
    {a:'filas',id:'f-a1',d:{id:'f-a1',base:'bd-a1',v:{sueldo:1}},t:mas(2)},
    {a:'filas',id:'f-v2',d:{id:'f-v2',base:'bd-v1',v:{x:2}},t:mas(2)},
    {a:'ls',id:'empresa',d:JSON.stringify(Object.assign({},emp2,{cambio:mas(2),personas:emp2.personas.map(function(p){return p.id==='u-vende01'?Object.assign({},p,{rol:'admin'}):p})})),t:mas(2)},
    {a:'documentos',id:'d-mia0001',d:{id:'d-mia0001',titulo:'Mía',acceso:{dueno:{id:'u-vende01'},personas:[],solicitudes:[],sala:'privado'},contenido:{type:'doc',content:[]}},t:mas(2)},
    {a:'documentos',id:'d-enadm01',d:{id:'d-enadm01',titulo:'En Administración',acceso:{dueno:{id:'u-vende01'},personas:[],solicitudes:[],sala:'sa-dadmin01',empresa:'e-cuentas1'},contenido:{type:'doc',content:[]}},t:mas(2)}]},B);
  const den=sube.json.denegados.map(function(d){return d.a+':'+d.id}).sort().join(' ');
  r.igual(den,'documentos:d-admin01 documentos:d-enadm01 filas:f-a1 ls:empresa','se rechaza: una página de otra sala, filas de una base ajena, subirse de rol y crear en una sala donde no edita');
  r.igual(sube.json.aceptados,2,'se acepta: una fila en una base de su sala y una página privada');
  r.cumple(sube.json.denegados.filter(function(d){return d.id==='d-admin01'||d.id==='f-a1'})[0].d===null,'lo rechazado que no puede ver vuelve sin contenido');
  const enSrv=(await api(S,'GET','cambios?desde=0',null,A)).json.cambios;
  const adm=enSrv.filter(function(c){return c.id==='d-admin01'})[0].d,emSrv=JSON.parse(enSrv.filter(function(c){return c.id==='empresa'})[0].d);
  r.cumple(adm.titulo==='Nómina'&&emSrv.personas.filter(function(p){return p.id==='u-vende01'})[0].rol==='miembro','en el servidor no cambió nada de eso');
  /* Su tablero sí */
  const emp3=JSON.parse(JSON.stringify(emp2));emp3.cambio=mas(3);emp3.personas[1].tablero={modulos:[{id:'m-nota1',tipo:'nota',tam:'m',cfg:{}}],cambio:mas(3)};
  r.igual((await api(S,'POST','cambios',{dispositivo:'dv-b',cambios:[{a:'ls',id:'empresa',d:JSON.stringify(emp3),t:mas(3)}]},B)).json.aceptados,1,'cada quien arma su propio tablero');

  /* ---------- Plantillas ---------- */
  await api(S,'POST','cambios',{dispositivo:'dv-b',cambios:[{a:'plantillas',id:'p-vende01',d:{id:'p-vende01',nombre:'Mi formato',contenido:{type:'doc',content:[]}},t:mas(3)}]},B);
  const plB=(await api(S,'GET','cambios?desde=0',null,B)).json.cambios.filter(function(c){return c.id==='p-vende01'})[0];
  const plA=(await api(S,'GET','cambios?desde=0',null,A)).json.cambios.filter(function(c){return c.id==='p-vende01'})[0];
  r.cumple(plB&&plB.d&&plB.d.autor==='u-vende01'&&plA&&plA.d===null,'una plantilla es de quien la hizo (el servidor pone el autor) y nadie más la ve',{b:plB&&plB.d,a:plA&&plA.d});
  const pisar=await api(S,'POST','cambios',{dispositivo:'dv-a',cambios:[{a:'plantillas',id:'p-vende01',d:{id:'p-vende01',nombre:'Ajena',autor:'u-duena01',contenido:{type:'doc',content:[]}},t:mas(4)}]},A);
  r.igual(pisar.json.denegados.length,1,'ni quien administra la cambia');

  /* ---------- Cambian sus permisos: reinicio ---------- */
  const emp4=JSON.parse(JSON.stringify(emp3));emp4.cambio=mas(5);emp4.personas[1].deptos['dp-admin01']='consulta';
  await api(S,'POST','cambios',{dispositivo:'dv-a',cambios:[{a:'ls',id:'empresa',d:JSON.stringify(emp4),t:mas(5)}]},A);
  const vb2=(await api(S,'GET','cambios?desde='+vb.seq+'&marca='+vb.marca,null,B)).json;
  r.cumple(vb2.reinicio&&vb2.marca!==vb.marca&&vb2.cambios.some(function(c){return c.id==='d-admin01'&&c.d&&c.d.titulo==='Nómina'}),'al entrar a Administración (consulta), la siguiente sincronización vuelve a recibir todo, con lo nuevo',{reinicio:vb2.reinicio});
  const lee=await api(S,'POST','cambios',{dispositivo:'dv-b',cambios:[{a:'documentos',id:'d-admin01',d:Object.assign({},docA,{titulo:'Otra vez'}),t:mas(6)}]},B);
  r.igual(lee.json.denegados.length,1,'de consulta, la ve pero no la cambia');

  /* ---------- Un responsable y su departamento ---------- */
  const emp5=JSON.parse(JSON.stringify(emp4));emp5.cambio=mas(7);emp5.personas[1].deptos['dp-ventas1']='responsable';
  await api(S,'POST','cambios',{dispositivo:'dv-a',cambios:[{a:'ls',id:'empresa',d:JSON.stringify(emp5),t:mas(7)}]},A);
  const ren=function(did,nombre,s){const e=JSON.parse(JSON.stringify(emp5));e.cambio=mas(s);e.departamentos.forEach(function(d){if(d.id===did){d.nombre=nombre;d.cambio=mas(s)}});return {a:'ls',id:'empresa',d:JSON.stringify(e),t:mas(s)}};
  r.igual((await api(S,'POST','cambios',{dispositivo:'dv-b',cambios:[ren('dp-admin01','Mía',8)]},B)).json.denegados.length,1,'un responsable no renombra otro departamento');
  r.igual((await api(S,'POST','cambios',{dispositivo:'dv-b',cambios:[ren('dp-ventas1','Ventas y mostrador',9)]},B)).json.aceptados,1,'sí el suyo');

  /* ---------- Las cuentas y las sesiones ---------- */
  r.igual((await api(S,'GET','cuentas',null,B)).status,403,'las cuentas solo las ve quien administra');
  r.igual(((await api(S,'GET','cuentas',null,A)).json.cuentas||[]).map(function(c){return c.usuario}).sort().join(),'duena,vende','quien administra sí');
  r.igual((await api(S,'POST','cuentas',{persona:'u-duena01',contrasena:'otra-cosa-1'},B)).status,403,'y solo quien administra cambia contraseñas ajenas');
  const B2=(await api(S,'POST','sesion',{usuario:'vende',contrasena:'vende-1234'})).cookie;
  r.igual((await api(S,'POST','contrasena',{actual:'no-es',nueva:'vende-5678'},B)).status,400,'cambiar tu contraseña pide la actual');
  r.igual((await api(S,'POST','contrasena',{actual:'vende-1234',nueva:'vende-5678'},B)).status,200,'con la actual, cambia');
  r.cumple((await api(S,'GET','cambios?desde=0',null,B2)).status===401&&(await api(S,'GET','cambios?desde=0',null,B)).status===200,'y cierra tus otras sesiones (no la tuya)');
  await api(S,'POST','cuentas/activa',{persona:'u-vende01',activa:false},A);
  const est=(await api(S,'GET','estado',null,B)).json;
  r.cumple(!est.sesion&&(await api(S,'GET','cambios?desde=0',null,B)).status===401,'una cuenta desactivada pierde su sesión',est);
  r.igual((await api(S,'POST','sesion',{usuario:'vende',contrasena:'vende-5678'})).status,401,'y no puede volver a entrar');
  await cerrar(pg);
});
