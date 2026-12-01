# OneBook

Espacio de trabajo de **bloques y plantillas** para empresas de 5 a 100 personas: ventas, cobros, inventario, gastos, caja
chica y recursos humanos, en páginas que cada departamento arma a su medida, con salas por departamento
y un Inicio que cada quien arma. Cada empresa tiene su servidor (en la oficina o en la nube): ahí se guarda todo, cada
persona entra con su usuario y su contraseña y solo ve lo que le toca.

- **Para programar (personas o IA):** empieza por [`AGENTS.md`](AGENTS.md) y [`docs/ESTADO.md`](docs/ESTADO.md). La
  documentación técnica está en [`docs/`](docs/); la guía para trabajar con varias IA, en [`docs/ias.md`](docs/ias.md).
- El plan del producto, el Roadmap y las características viven en Notion («OneBook»).
- La rama `main` se publica en <https://chucho-rey.github.io/OneLearn/>, pero ahí OneBook solo explica que necesita su
  servidor.

## Correrlo

Sin compilación. Con Node 18 o más nuevo:

```
node servidor/servidor.js --http --puerto 8080    # y abre http://127.0.0.1:8080/
```

La primera vez aparece «Crea tu empresa» (con tu usuario y tu contraseña). Para la oficina (https, celulares, Windows) o
la nube: [`docs/servidor-local.md`](docs/servidor-local.md).

## Pruebas

```
cd pruebas
npm install && npx playwright install chromium   # la primera vez
npm test                                          # todas (unos 10 minutos)
node todas.js 3 24                                # solo algunas
```
