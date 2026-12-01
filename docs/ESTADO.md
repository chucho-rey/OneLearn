# Estado del trabajo

El tablero que comparten todas las IA. **Léelo antes de empezar y actualízalo al tomar y al terminar una tarea** (en tu
rama, en el mismo commit que el trabajo). El Roadmap de Notion es la vista del usuario; este archivo manda para el trabajo
diario.

Reglas: una tarea «En curso» es de quien la tomó, no la toques; si llevas más de un día sin avanzarla, devuélvela a «Siguiente».
Cada tarea tiene un número (`T-NN`) para pedirla por nombre: «Haz la T-03».

## En curso

_(nada)_

Formato para tomar una: `- T-NN · Nombre — IA: <herramienta> · rama: ia/<herramienta>/<tarea> · desde: AAAA-MM-DD`

## Siguiente (en orden)

### T-08 · Prueba real del servidor con cuentas — prioridad alta (la hace el usuario; las IA corrigen)
Primero la Mac mini de servidor con el Nothing Phone 2: crear la empresa, crear cuentas para dos o tres colaboradores de
distintos departamentos y entrar con cada una (cada quien debe ver solo lo suyo). Después el PC de la oficina (Windows)
con varias personas, o la nube (Seenode u otra; el usuario decide). Guía: `docs/servidor-local.md`. Cada fallo que
aparezca va a «Encontrado» con cómo reproducirlo. Ojo: los scripts de Windows (`servidor/instalar-windows.ps1`) no se
han probado en un Windows real. Si ya había un servidor de antes (con «clave de la oficina»): `--propietario`.

### T-01 · Aviso de privacidad y términos de uso — prioridad alta, tamaño S
Páginas `privacidad.html` y `terminos.html` para empresas: qué datos se guardan y dónde (en el servidor de la empresa y
una copia en cada dispositivo), las cuentas y contraseñas, qué se mide, cómo borrar la copia de un dispositivo (Tus
datos › Borrar este dispositivo) y qué cambia con la nube (F9). Enlazadas desde
«Iniciar sesión», «Tus datos» y la Ayuda. **El texto legal lo aprueba el usuario** (no inventes datos de la empresa: razón social,
domicilio o correo de contacto se le piden).
Listo cuando: las páginas están publicadas, enlazadas y con su prueba.

### T-02 · Analítica respetuosa con la privacidad — alta, S
Sin cookies (GoatCounter, Plausible o Cloudflare; **el servicio lo elige el usuario**). Solo eventos: creó su empresa, creó una página (por tipo), agregó una persona, descargó un respaldo, instaló la app. Debe
funcionar sin conexión sin errores y respetar «Do Not Track». Depende de T-01 (el aviso dice qué se mide).
Listo cuando: se ven los eventos en el panel del servicio.

### T-03 · Botón «Enviar comentarios» — alta, S
En la barra lateral (pie) y en la Ayuda: abre un formulario externo (Tally o Google Forms; **el enlace lo da el usuario**)
con la página y la versión (`VERSION` de sw.js) como campos ocultos. Las entrevistas con 5 a 10 pymes las hace el usuario.
Listo cuando: el botón abre el formulario con esos datos y tiene su prueba.

### T-04 · Probar en dispositivos reales — alta, M
iPhone con Safari (instalar, sin conexión, editor, que no borre datos), Android, Firefox y un lector de pantalla; varias
personas, cada una con su cuenta, en sus dispositivos. Lo hace el usuario; las
IA corrigen la lista de fallos (cada fallo, una tarea en «Encontrado»).

### T-07 · F9 · La nube de pago para clientes — media, L (grande: planearlo antes con el usuario)
Ya hay cuentas y permisos en el servidor (T-12, una empresa por servidor). Falta: varias empresas en un mismo servidor, cada una aislada,
en la nube (Seenode u otro; el usuario decide), aviso de privacidad (LFPDPPP) y cobro. **Antes de programar: un plan por
etapas aprobado por el usuario** (proveedor, costos, región de los datos, respaldos).
Listo cuando: una empresa cliente usa OneBook en la nube y paga.

### T-09 · Plantilla «Saldos» (posición diaria de efectivo) — media, M (en pausa: el usuario la retoma)
Una página por día con: Bancos (titular por banco, inicial y final), disponibilidad en una plataforma (titular, inicial,
final), liquidaciones del día anterior por sucursal, recurso en operadores de pago (saldo anterior + ventas = saldo
inicial; − retiro = saldo final), cajas (inicial y final), **Posición diaria** (Bancos + Operadores + Efectivo = Liquidez
total, inicial y final) y un saldo aparte (saldo inicial + ingresos − entregado = saldo final). Casi todo se arma con
bases (moneda, fórmulas y totales) y el bloque de columnas. Falta: (1) un bloque que sume los totales de varias tablas de
la página (la posición diaria) y (2) «Crear el día de mañana», que pase cada «Final» al «Inicial» del día siguiente.
**Dudas para el usuario antes de empezar:** ¿el inicial de cada día es el final del anterior o se captura?; ¿de dónde
salen los ingresos del saldo aparte (a mano o calculados)?; ¿la plataforma queda fuera de la liquidez total (así está en
su hoja)?; ¿todo a mano o algo sale de los cortes de caja?; ¿bancos y titulares cambian seguido? Los nombres reales de su
hoja no van al repositorio: la plantilla lleva ejemplos inventados.

### Después (ideas, sin orden)
- Piloto con dos o tres empresas durante 4 semanas (lo organiza el usuario).
- Dominio propio y registro de errores (Sentry gratuito).
- Herramientas pendientes de la tienda: cotización que se vuelve nota de venta, tanda, datos para cobrar (CLABE y QR),
  recordatorio por WhatsApp, costo de receta y punto de equilibrio.
- IA para tus datos (preguntas en lenguaje normal, resúmenes, capturar tickets desde una foto) y conector MCP: dependen de F9.
- Pedidos al Cedis con cuentas: cada sucursal entra con su usuario y su departamento, llena su pedido en su sala y el Cedis
  ve el consolidado (lo de antes, con enlaces firmados, se quitó el 30 de noviembre de 2026; su diseño sigue en la
  historia de git, commit `3dc564e`, `docs/arquitectura.md`).

## Encontrado (problemas vistos de pasada)

Formato: `- AAAA-MM-DD · qué pasa, dónde y cómo reproducirlo — visto por <IA>`
- 2026-11-30 · Si un dispositivo se cierra sin «Cerrar sesión» con una página abierta para editar, los demás la ven
  «editando» hasta 45 segundos (la presencia caduca sola). Al cerrar sesión o entrar con otra cuenta ya no pasa — visto
  por Claude.
- 2026-11-30 · Una base de un rol único (Empleados, Incidencias) que una persona no puede ver: si esa persona abre un
  bloque que la necesita, su dispositivo podría crear otra igual (inventario.js `asegurar` busca solo entre las suyas) —
  visto por Claude al revisar permisos; no reproducido.

## Hecho recientemente

- 2026-12-01 · T-12 · Cuentas con usuario y contraseña; OneBook siempre con su servidor (`a218646`, rama `ia/claude/cuentas`) —
  Claude. «Crea tu empresa» la primera vez (con la cuenta del propietario) y después «Iniciar sesión»; quien administra
  crea las cuentas de su gente en «Tu empresa» (usuario y contraseña, contraseña nueva, desactivar); «Tu cuenta»
  (cambiar contraseña, cerrar sesión). El servidor guarda las contraseñas con scrypt, da sesiones con cookie HttpOnly y
  **hace cumplir los permisos** (`servidor/permisos.js`): a cada quien solo le llega lo que puede ver y se le rechaza lo
  que no puede escribir. Fuera: la clave de la oficina, «Conectar con la oficina», «Cambiar de persona», el PIN, la
  invitación por correo, el recordatorio de respaldo y el paso «Descarga un respaldo». Nuevo: `--propietario` (cuenta
  del propietario desde la consola). Las pruebas corren contra el servidor real (cada página con el suyo); prueba nueva
  `51-cuentas.js`. Suite: 38 archivos y 2,261 comprobaciones. Pendiente: GitHub Pages ya no corre la app (solo explica que necesita su
  servidor); una página que no te llega no se puede «pedir» desde la app.
- 2026-12-01 · Notion sincronizado hasta `a218646` (Roadmap: T-12 hecha, la prueba real ahora es con cuentas;
  «Características de la web» con cuentas y servidor) — Claude.
- 2026-11-30 · T-11 · Limpieza (rama `ia/claude/limpieza`) — Claude. Fuera: la empresa de ejemplo (sus datos siguen solo
  para las pruebas en `pruebas/empresa-prueba.js`), la bienvenida (`index.html` solo lleva al Inicio), la migración de
  OneLearn (almacenes y claves de las lecciones, claves sueltas de ajustes, perfil automático) y los pedidos al Cedis por
  enlace (cedis.js, pedidos.js, recibir.html). La caja chica traía una sucursal que parecía real: ahora «Sucursal
  Centro». Pruebas 19, 42 y 46 fuera. Suite: 37 archivos y 2,209 comprobaciones.
- 2026-11-30 · T-10 · Tablas de las bases como Excel y prueba de todos los bloques (rama `ia/claude/tablas-excel`) —
  Claude. Arreglado: con Tab la tabla regresaba a la izquierda (se volvía a dibujar y perdía su desplazamiento). Nuevo:
  primera columna fija, Tab/Enter/flechas/F2/Esc como Excel, rango con suma, copiar y pegar con Excel, Ctrl+D. La prueba
  50 recorre cada bloque del menú «/» (43 en un espacio con negocio y recursos humanos): ninguno falló. Suite: 40
  archivos y 2,372 comprobaciones. Pendiente: la tabla simple del editor sigue como en Word (Enter hace otro renglón en
  la celda); el usuario decide si también debe bajar de fila como Excel.
- 2026-11-30 · Notion sincronizado hasta las tablas como Excel (Roadmap: «Tablas como Excel» y «Saldos» pendiente) — Claude.
- 2026-11-30 · Inicio sencillo en la computadora: «Crear nuevo», «Usar una plantilla» y «Tus páginas»; los tableros,
  «Prepara tu negocio» y las páginas listas, con «Tableros y accesos rápidos» (rama `ia/claude/inicio-simple`) — Claude.
  La empresa de ejemplo también abre sencilla en la computadora. Suite: 38 archivos y 2,274 comprobaciones. Pendiente:
  que el usuario diga si el botón de los tableros se queda o se quita.
- 2026-11-30 · Notion sincronizado hasta el Inicio sencillo (Roadmap y «Características de la web») — Claude.
- 2026-11-27 · Servidor de la oficina y sincronización entre dispositivos (`a4c9a48`, rama `ia/claude/servidor-local`) — Claude.
  Pendiente: T-08 (prueba real); «Tu empresa» se guarda completa (gana la última edición).
- 2026-11-26 · F8 · Pedidos al Cedis, etapa A sin servidor (`a69d14d`) — Claude. Pendiente: T-05.
- 2026-11-26 · Vista de archivos en el celular (`6f66a7a`) — Claude.
- 2026-11-26 · Caja chica, número consecutivo, saldo acumulado y «Eliminar todos los datos» (`13a7cbb`) — Claude.
- 2026-11-26 · Historial de las filas de las bases de datos (`7ba1e7e`) — Claude.
- 2026-11-26 · Quita lo académico por completo (`92bac18`) — Claude.
- 2026-11-27 · Documentación para varias IA: `AGENTS.md`, `docs/` y procedimientos en `.claude/skills/` — Claude.

## Decisiones vigentes (no las cambies sin preguntar)

- OneBook siempre funciona con su servidor (en la oficina o en la nube); no hay versión sin servidor. La nube para
  clientes (F9) será de pago. Solo MXN. Una empresa por servidor.
- Cada persona entra con su cuenta (usuario y contraseña que le pone quien administra la empresa); el servidor hace
  cumplir los permisos.
- Lo académico (lecciones, tesis) no vuelve a OneBook.
- Pedidos al Cedis: se rehacen con cuentas (ver «Después»).
- Sin frameworks ni bundler: scripts clásicos con `window.AT`.
