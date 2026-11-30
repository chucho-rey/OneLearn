---
name: run-onelearn
description: Run, start, serve, screenshot and drive OneBook (formerly OneLearn), the Spanish business workspace in this repo (static pages plus its Node server with accounts). Use when asked to run the site, open the Inicio, a page, the Ayuda or the landing, click or type through it, take a screenshot of a page, or run its Playwright test suite.
---

OneBook es HTML, CSS y JS sin compilar que siempre corre con su servidor (`servidor/servidor.js`, Node sin paquetes:
cuentas, permisos y datos). Un agente lo maneja con `.claude/skills/run-onelearn/driver.cjs`: el script arranca el
servidor con una carpeta de datos nueva (se borra al terminar), abre Chromium sin ventana y ejecuta los comandos que
recibe por stdin. Las rutas de abajo son relativas a la raíz del repositorio.

## Requisitos

- **En el contenedor de Claude Code:** no se instala nada. Playwright y Chromium ya están instalados de forma global; solo
  hay que anteponer `NODE_PATH=/opt/node-tools/node_modules` a cada comando de `node` (así están los ejemplos de abajo).
- **En una máquina propia o en otra herramienta (ChatGPT, GLM…):** una vez, `cd pruebas && npm install && npx playwright
  install chromium`; después cambia el prefijo por `NODE_PATH=$PWD/pruebas/node_modules` (desde la raíz del repositorio).

## Run (ruta del agente)

```bash
NODE_PATH=/opt/node-tools/node_modules node .claude/skills/run-onelearn/driver.cjs /tmp/onebook-capturas <<'EOF'
espacio Abarrotes Lupita
size 390 844
goto inicio.html
text #saludo
eval AT.perfil.actual().modulos
shot inicio-celular
size 1280 900
goto ayuda.html
text .page h1
shotel ayuda-corte #ay-negocio-corte
errors
EOF
```

Salida real: `servidor en http://127.0.0.1:<puerto>/`, `espacio listo: Abarrotes Lupita (usuario dueno)`, el saludo del
Inicio (`Abarrotes Lupita`), `["negocio","rh"]`, la ruta de la captura, `Ayuda: cómo usar OneBook`, la ruta de la otra
captura y `sin errores`. Las capturas quedan en la carpeta del
primer argumento (`/tmp/onebook-capturas` si no le pasas ninguna).

| Comando | Qué hace |
|---|---|
| `espacio [nombre]` | Crea la empresa en el servidor (módulos negocio y rh; la dueña es Lupita Hernández, usuario `dueno`) y entra con su cuenta por «Iniciar sesión». Sin espacio, la app manda a `entrar.html` («Crea tu empresa») |
| `goto <ruta>` | Abre una página relativa a la raíz: `inicio.html`, `documento.html?id=<id>`, `ayuda.html`, `entrar.html`, `app.html` (pestañas) |
| `size <ancho> <alto>` | Cambia la ventana. `390 844` simula un celular |
| `click <sel>` · `fill <sel> <texto>` · `press <tecla>` | Clic, escribir y teclas (sintaxis de Playwright) |
| `text <sel>` · `eval <js>` | Imprime un texto o el resultado de una expresión (`eval AT.crear.nuevo('corte')` crea una página y la abre) |
| `shot <n>` · `shotel <n> <sel>` · `shotfull <n>` | Captura de la ventana, de un elemento o de la página completa |
| `wait <ms>` · `errors` | Espera; imprime los errores de consola acumulados |

## Run (ruta humana)

```bash
node servidor/servidor.js --http --puerto 8123 --datos /tmp/onebook-datos   # luego abre http://127.0.0.1:8123/
lsof -ti:8123 -sTCP:LISTEN | xargs -r kill                                  # para detenerlo
```

La primera vez aparece «Crea tu empresa» (con tu usuario y tu contraseña). Sin `--datos`, los datos quedan en
`servidor/datos/` (ignorada por git). Abrir `index.html` con doble clic o con un servidor estático ya no sirve: sin su
servidor, OneBook solo explica que lo necesita.

## Pruebas

```bash
cd pruebas
NODE_PATH=/opt/node-tools/node_modules node todas.js 21     # solo 21-pagos.js (unos 10 s)
NODE_PATH=/opt/node-tools/node_modules node todas.js        # todas (38 archivos, unos 10 min): córrela en segundo plano
```

## Gotchas

- **Cada vez que corres el driver, el servidor y el navegador empiezan limpios**: sin empresa, sin páginas y sin
  `localStorage`. Usa `espacio` antes del primer `goto` a la app; sin `espacio`, la app lleva a «Crea tu empresa», como a
  alguien nuevo.
- Para otra persona: créala y dale cuenta (`eval AT.empresa.agregarPersona({nombre:'Carlos'}).id`, luego
  `eval AT.sincro.ahora().then(()=>AT.sesion.guardarCuenta('<id>','carlos','contrasena-1'))`), cierra sesión
  (`eval AT.sesion.salir()`) y entra con `fill #enUsuario carlos`, `fill #enContrasena contrasena-1`, `click #enEntrar`.
- **En el editor (`documento.html`), espera el guardado** antes de recargar o cambiar de página: `#docEstado` dice
  «Guardado». Tiptap enfoca de forma asíncrona: espera el foco en `.ProseMirror` antes de teclear.
- **Las páginas de la app viven en IndexedDB**, no en archivos: para abrir una, créala primero (`eval AT.crear.nuevo('notas')`
  o desde «Crear») o busca su id con `eval AT.datos.documentos.todos().then(l=>l.map(d=>d.id+' '+d.titulo))`.

## Troubleshooting

- `page.textContent: Timeout 30000ms exceeded` → el selector no existe en esa página (o te mandó a `entrar.html` por
  no tener sesión).
- `Cannot find module 'playwright'` → falta `NODE_PATH=/opt/node-tools/node_modules`. Por eso el driver es `.cjs`:
  `NODE_PATH` no aplica a `import` en módulos ES.
