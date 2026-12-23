# Sistema de facturación – Prueba técnica desarrolladora junior

Aplicación para registrar clientes, productos y facturas de una tienda, hecha con **PHP sin framework, JavaScript y MySQL**.

| Parte | Qué es | Dónde está |
|---|---|---|
| 1 (obligatoria) | CRUD de facturación | raíz del proyecto (`api/`, `assets/`, páginas `.html`, `sql/`) |
| 2 (obligatoria) | Depuración del módulo de ventas | [`parte2/`](parte2/README.md) |
| 3 (opcional) | Personajes de Rick and Morty con React | [`parte3-react/`](parte3-react/README.md) |

## Requisitos

- [XAMPP](https://www.apachefriends.org/) 8.2 o superior (Apache + PHP + MySQL/MariaDB). Lo hice con XAMPP 8.4.
- Node.js 20 o superior, solo para la parte 3.

## Cómo ejecutarlo

1. Copiar (o clonar) esta carpeta dentro de `C:\xampp\htdocs\`, con el nombre `facturacion`.
2. Abrir el panel de XAMPP y encender **Apache** y **MySQL**.
3. Crear la base de datos y las tablas:
   ```bash
   cd C:\xampp\htdocs\facturacion
   mysql -u root -e "source sql/schema.sql"
   ```
   (También se puede pegar el contenido de `sql/schema.sql` en la pestaña SQL de phpMyAdmin.)
4. Opcional, cargar datos de ejemplo (10 clientes, 14 productos y 12 facturas):
   ```bash
   mysql -u root facturacion -e "source sql/datos_prueba.sql"
   ```
5. Abrir en el navegador: **http://localhost/facturacion/clientes.html**

La conexión usa el usuario `root` sin contraseña, que es lo que trae XAMPP por defecto. Si es distinto, se cambia en `config/db.php`.

### Consulta del top 5

```bash
mysql -u root facturacion -e "source sql/top5_productos.sql"
```

## Qué hace

- **Clientes y productos:** crear, editar, eliminar y listar con paginación. El documento del cliente no se puede repetir. No se puede eliminar un cliente que tiene facturas ni un producto que ya se vendió.
- **Nueva factura:** se elige el cliente y se agregan o quitan productos sin recargar la página. Los subtotales y el total se calculan en pantalla mientras se escribe.
- **Al guardar,** el servidor vuelve a calcular todo con los precios de la base de datos, revisa que haya stock y lo descuenta, todo dentro de una transacción.
- **Historial de facturas:** listado paginado, detalle de cada factura, **anular** (la factura queda registrada como anulada) o **eliminar**. En los dos casos se devuelve el stock, y nunca dos veces.

## Cómo está organizado

```
facturacion/
├── config/db.php          Conexión a MySQL con PDO
├── api/                   La parte del servidor: responde JSON
│   ├── helpers.php        Funciones comunes (responder, leer JSON, paginación, errores)
│   ├── clientes.php       GET / POST / PUT / DELETE de clientes
│   ├── productos.php      GET / POST / PUT / DELETE de productos
│   └── facturas.php       Listar, ver detalle, crear, anular (PATCH) y eliminar facturas
├── assets/
│   ├── css/estilos.css    Todos los estilos
│   └── js/                Un archivo por página + comun.js con funciones compartidas
├── clientes.html  productos.html  facturas.html  nueva-factura.html
└── sql/
    ├── schema.sql         Tablas, llaves foráneas y restricciones
    ├── datos_prueba.sql   Datos de ejemplo
    └── top5_productos.sql Consulta de los 5 productos más vendidos
```

Las páginas HTML no recargan: el JavaScript le pide los datos a la API con `fetch` y dibuja la tabla. La API es la única que habla con la base de datos.

### La API

| Método | URL | Qué hace |
|---|---|---|
| GET | `api/clientes.php?pagina=1&por_pagina=10` | Lista paginada (igual en productos y facturas) |
| GET | `api/clientes.php?todos=1` | Lista completa, para los menús de la factura (igual en productos) |
| POST | `api/clientes.php` | Crea (JSON en el cuerpo) |
| PUT | `api/clientes.php?id=3` | Edita |
| DELETE | `api/clientes.php?id=3` | Elimina |
| GET | `api/facturas.php?id=7` | Detalle de una factura con sus renglones |
| POST | `api/facturas.php` | Crea una factura: `{"cliente_id": 1, "items": [{"producto_id": 3, "cantidad": 2}]}` |
| PATCH | `api/facturas.php?id=7` | Anula y devuelve el stock |
| DELETE | `api/facturas.php?id=7` | Elimina (devuelve el stock solo si estaba activa) |

Códigos de respuesta: `200` bien, `201` creado, `400` petición mal armada, `404` no existe, `405` método no permitido, `409` conflicto (documento repetido, sin stock, tiene facturas), `422` datos que no pasan la validación (con el error de cada campo), `500` error interno.

## Decisiones importantes

- **Consultas preparadas en todo** (PDO con `prepare` y `?`). Los datos nunca se pegan dentro del SQL, así que no hay inyección SQL y nombres como O'Brien funcionan normal.
- **El precio y el total los pone el servidor.** El navegador solo manda qué productos y cuántos. Si se confiara en el precio que manda el navegador, alguien podría cambiarlo.
- **Transacción al facturar, anular y eliminar.** Son varias operaciones (factura, renglones, stock) y tienen que pasar todas o ninguna.
- **`SELECT ... FOR UPDATE`** al leer los productos de una venta: bloquea esas filas mientras dura la transacción, para que dos ventas al mismo tiempo no vendan la misma última unidad. Lo probé mandando dos ventas simultáneas del último producto: una se vende y la otra recibe "stock insuficiente".
- **`precio_unitario` en el detalle:** guarda el precio al momento de vender. Si después cambia el precio del producto, las facturas viejas no cambian.
- **Dinero en `DECIMAL(12,2)`** y totales calculados por MySQL, que es exacto. En el navegador los cálculos se hacen en centavos (enteros) para evitar errores como `0.1 + 0.2 = 0.30000000000000004`.
- **Llaves foráneas:** `RESTRICT` para no borrar clientes o productos que tienen facturas, y `CASCADE` para que al borrar una factura se borren sus renglones.
- **Estado de la factura (`activa` / `anulada`):** no está en el modelo mínimo, lo agregué porque en contabilidad una factura normalmente se anula y no se borra.
- **Validación doble:** en JavaScript para avisar rápido, y en PHP porque es la que de verdad protege (al servidor se le puede mandar cualquier cosa sin pasar por la página).
- **Sin XSS:** los datos que escribe la gente se ponen en la página con `textContent`, que los muestra como texto. `innerHTML` solo se usa para vaciar tablas, nunca con datos.
