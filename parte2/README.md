# Parte 2 – Soporte y depuración del módulo de ventas

En esta carpeta está:

- `venta_original.php`: el código como llegó en el reporte (solo de referencia).
- `venta_corregida.php`: el código arreglado.
- `correccion_datos.sql`: cómo arreglaría los datos que ya quedaron mal.
- `tienda_prueba.sql`: una base pequeña que armé para reproducir el error en mi computador.

## Cómo lo revisé

Lo primero que hice fue no tocar nada y tratar de que me pasara lo mismo que al usuario. Armé una base `tienda` de prueba con las cuatro tablas (`tienda_prueba.sql`), le metí unos clientes (entre ellos "Ana O'Brien") y unos productos, y corrí el script original simulando el POST de una venta: Carlos compra 2 arroces y 1 aceite.

Me salieron los tres problemas del reporte:

- PHP mostró `Warning: Undefined array key 2` en la línea del `$items[$i]` y después `Fatal error: Uncaught mysqli_sql_exception: You have an error in your SQL syntax ... near ''`. La factura quedó guardada con **total 0**, aunque los dos renglones sí se habían guardado.
- Revisé la tabla de productos y **todos** habían bajado 3 unidades, incluso el café y la panela, que no se vendieron.
- Con la señora O'Brien el script se cae de una vez: `error in your SQL syntax ... near 'Brien''`.

Con eso ya sabía por dónde ir. Después fui leyendo el código línea por línea buscando la causa de cada síntoma, y fui arreglando y volviendo a probar una cosa a la vez.

## Los errores que encontré

### 1. El ciclo da una vuelta de más (por eso sale el error y el total queda en 0)

`for ($i = 0; $i <= count($items); $i++)`. Si la venta tiene 2 productos, `count` da 2 y el ciclo pasa por 0, 1 y 2. Pero la posición 2 no existe, entonces `$item` queda vacío, la consulta queda `WHERE id = ` (sin número) y MySQL lanza error de sintaxis. El script se muere ahí, antes de llegar al `UPDATE facturas SET total`, y por eso todas las facturas se quedan en 0.

Lo encontré por el warning `Undefined array key 2`: el 2 era justo la cantidad de productos que mandé.

**Solución:** recorrer los productos con `foreach`, que no se puede pasar del final. (Con `<` también se arreglaba, pero `foreach` evita el problema de raíz.)

### 2. El total no se sumaba, se reemplazaba

`$total = $subtotal;` pisa el valor en cada vuelta, así que el total queda solo con el subtotal del último producto. Este error estaba escondido detrás del anterior: cuando arreglé solo el ciclo, la factura de 2 arroces + 1 aceite quedó en $12.600,50 (solo el aceite) cuando debía ser $19.000,50.

**Solución:** no calcular el total sumando en PHP. Después de guardar los renglones, el total se saca con `SUM(cantidad * precio_unitario)` de la misma factura. Así siempre cuadra con lo que quedó guardado, y MySQL lo hace con `DECIMAL`, que es exacto (en PHP los decimales pueden dar diferencias de centavos).

### 3. El UPDATE de inventario no tiene WHERE (por eso baja el stock de lo que no se vendió)

`UPDATE productos SET stock = stock - {$item['cantidad']}` no dice a qué producto. Sin `WHERE`, MySQL se lo aplica a **toda** la tabla. Cada renglón vendido le restaba unidades a todos los productos.

Lo vi comparando el stock antes y después: todos bajaron exactamente 3, que era la suma de lo vendido (2 + 1).

**Solución:** `UPDATE productos SET stock = stock - ? WHERE id = ?`.

### 4. Inyección SQL (por eso no se le puede facturar a O'Brien)

El nombre se pega directo dentro del SQL: `WHERE nombre = '$cliente'`. El apóstrofe de O'Brien cierra la comilla antes de tiempo y la consulta queda `WHERE nombre = 'Ana O'Brien'`, que está mal escrita. Esto además es un hueco de seguridad: si alguien escribe en el campo algo como `x' OR '1'='1`, puede cambiar la consulta. Lo mismo pasa con `producto_id` y `cantidad`, que también se pegaban sin revisar.

**Solución:** consultas preparadas en todas las consultas (`prepare` + `bind_param`). El dato va aparte del SQL y MySQL nunca lo interpreta como código. Probé con O'Brien y factura normal, y probé con `x' OR '1'='1` y solo responde que no existe ese cliente.

### 5. No hay transacción

Son varias operaciones seguidas (crear factura, renglones, descontar stock, total) y si una falla a la mitad las anteriores quedan hechas. Por eso hay facturas en 0 con renglones guardados y stock descontado.

**Solución:** todo va entre `begin_transaction()` y `commit()`. Si algo falla, `rollback()` deshace todo y no queda nada a medias.

### Otros problemas que vi aunque el reporte no los menciona

- **No revisa el stock.** Se puede vender más de lo que hay; en mi prueba el café quedó en -4. Ahora se valida antes de vender, y el producto se lee con `SELECT ... FOR UPDATE` para que dos ventas al mismo tiempo no se lleven la misma última unidad.
- **No valida lo que llega.** No revisa que haya productos, que la cantidad sea un entero mayor que 0, ni que el producto exista (si no existe, `$p` queda vacío y se guarda un renglón con precio vacío). Ahora todo eso se valida al principio y responde con un mensaje claro.
- **Busca el cliente por nombre.** Si hay dos clientes que se llaman igual, toma cualquiera. Lo dejé recibiendo el nombre para no romper el formulario que ya usan, pero si encuentra más de uno avisa en lugar de adivinar. Lo correcto a futuro es que el formulario mande el id (o el documento) del cliente.
- **No maneja errores.** Siempre imprime "Factura creada", aunque haya fallado. Ahora responde con códigos HTTP (201 creada, 404 no existe, 409 sin stock, 422 datos mal, 500 error) y el detalle técnico queda en el log del servidor, no en la pantalla del usuario.
- **Conexión sin charset.** Sin `set_charset('utf8mb4')` los nombres con tildes o apóstrofes pueden compararse mal. En el reporte escriben "O’Brien" con el apóstrofe curvo; si en la base está guardado con el recto, no van a coincidir aunque se arregle la inyección. Eso hay que revisarlo en los datos.
- La conexión usa `root` sin contraseña escrita en el código. Eso debería salir de un archivo de configuración y con un usuario con menos permisos.

## Cómo arreglaría los datos que ya quedaron mal

El script está en `correccion_datos.sql`. Los pasos:

1. **Primero subir el código corregido**, para que no se sigan dañando datos mientras arreglo.
2. **Sacar copia de la base** con `mysqldump` antes de tocar nada.
3. **Saber desde cuándo está el error**: buscar la fecha en que se subió esa versión (historial de Git o de despliegues). Eso va en la variable `@desde` del script.
4. **Mirar antes de corregir**: el script tiene consultas que muestran qué facturas tienen el total distinto a la suma de sus renglones y cuánto stock se le quitó de más a cada producto.
5. **Corregir dentro de una transacción**:
   - **Totales:** recalcular cada factura con la suma de sus renglones. Los renglones sí se guardaron bien (el script se caía después), entonces son confiables.
   - **Inventario:** como cada renglón vendido se le restó a todos los productos, a cada producto le quitaron *todas las unidades vendidas en el periodo menos las que eran suyas*. Eso es lo que se le devuelve. Antes guardo una copia del stock en una tabla aparte.
6. **Confirmar con un conteo físico.** El cálculo supone que todas las ventas pasaron por este módulo. Si hubo ajustes a mano o productos creados en medio del periodo, lo que manda es el conteo real.
7. Preguntar si mientras no se podía facturarle a la señora O'Brien le hicieron facturas a nombre de otra persona, para corregirlas.

Lo probé en mi base de prueba: hice 3 ventas con el código malo (quedaron en 0 y el café en -4), corrí el script, y las facturas quedaron con su total real y cada producto con el stock que debía tener.

## Respuesta para el usuario

> Hola, gracias por el reporte, con lo que nos contaste pudimos encontrar el problema rápido.
>
> Las tres cosas venían del mismo módulo de ventas y ya quedaron corregidas:
>
> - Las facturas ya se guardan con el total correcto.
> - El inventario solo baja en los productos que de verdad se venden.
> - Ya se le puede facturar normalmente a la señora O'Brien.
>
> También arreglamos lo que ya había quedado mal: corregimos el total de las facturas que estaban en 0 y devolvimos al inventario las unidades que se habían descontado sin venderse. Aun así les recomendamos hacer un conteo del inventario para confirmar que todo cuadra, y si mientras tanto le facturaron a la señora O'Brien a nombre de otra persona, nos avisan y lo corregimos.
>
> Cualquier cosa que vean rara nos escriben.
