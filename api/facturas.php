<?php
/**
 * API de facturas.
 *
 *   GET  api/facturas.php?pagina=1&por_pagina=10  → listado paginado (más recientes primero)
 *   GET  api/facturas.php?id=7                    → detalle de la factura 7 con sus renglones
 *   POST api/facturas.php  → crea una factura
 *        JSON: { "cliente_id": 1, "items": [ { "producto_id": 3, "cantidad": 2 }, ... ] }
 *
 * El navegador solo envía QUÉ productos y CUÁNTOS. El precio, los subtotales y el
 * total los calcula el servidor con los datos de la base de datos (nunca se confía
 * en un precio enviado por el navegador, porque se puede manipular).
 */

require __DIR__ . '/helpers.php';

/**
 * Valida el JSON de una factura nueva.
 * Devuelve [clienteId, cantidades] donde cantidades es [producto_id => cantidad total].
 * Si el mismo producto viene en dos filas, se suman las cantidades.
 */
function validarFactura(array $datos): array
{
    $errores = [];

    // Cliente: número entero positivo.
    $clienteId = filter_var($datos['cliente_id'] ?? null, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]);
    if ($clienteId === false) {
        $errores['cliente_id'] = 'Selecciona un cliente.';
    }

    // Items: una lista con al menos un producto (y un máximo razonable).
    $items = $datos['items'] ?? null;
    $cantidades = [];

    if (!is_array($items) || count($items) === 0) {
        $errores['items'] = 'Agrega al menos un producto a la factura.';
    } elseif (count($items) > 100) {
        $errores['items'] = 'Una factura puede tener máximo 100 filas.';
    } else {
        foreach (array_values($items) as $i => $item) {
            $fila = $i + 1; // para el mensaje: "Fila 1", "Fila 2"...

            if (!is_array($item)) {
                $errores['items'] = "Fila $fila: los datos no son válidos.";
                break;
            }

            $productoId = filter_var($item['producto_id'] ?? null, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]);
            $cantidad   = filter_var($item['cantidad'] ?? null, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1, 'max_range' => 100000]]);

            if ($productoId === false) {
                $errores['items'] = "Fila $fila: selecciona un producto.";
                break;
            }
            if ($cantidad === false) {
                $errores['items'] = "Fila $fila: la cantidad debe ser un número entero mayor que 0.";
                break;
            }

            // Si el producto se repite en varias filas, se acumula la cantidad.
            $cantidades[$productoId] = ($cantidades[$productoId] ?? 0) + $cantidad;
        }
    }

    if ($errores) {
        responder(422, ['error' => 'Revisa los datos de la factura.', 'campos' => $errores]);
    }

    return [$clienteId, $cantidades];
}

$pdo    = conectar();
$metodo = $_SERVER['REQUEST_METHOD'];

if ($metodo === 'GET' && isset($_GET['id'])) {
    // ---------- DETALLE DE UNA FACTURA ----------
    $id = obtenerId();

    // 1. Cabecera + datos del cliente (JOIN: la factura solo guarda cliente_id;
    //    el nombre, documento y email están en la tabla clientes).
    $buscarFactura = $pdo->prepare(
        'SELECT f.id, f.fecha, f.total, f.estado,
                c.id AS cliente_id, c.documento, c.nombre AS cliente, c.email
         FROM facturas f
         JOIN clientes c ON c.id = f.cliente_id
         WHERE f.id = ?'
    );
    $buscarFactura->execute([$id]);
    $factura = $buscarFactura->fetch();

    if (!$factura) {
        responder(404, ['error' => 'La factura no existe.']);
    }

    // 2. Renglones + nombre del producto. El subtotal lo calcula MySQL (DECIMAL exacto).
    //    Se usa el precio_unitario GUARDADO en el renglón, no el precio actual del producto.
    $buscarDetalle = $pdo->prepare(
        'SELECT d.producto_id, p.nombre AS producto, d.cantidad, d.precio_unitario,
                d.cantidad * d.precio_unitario AS subtotal
         FROM factura_detalle d
         JOIN productos p ON p.id = d.producto_id
         WHERE d.factura_id = ?
         ORDER BY d.id'
    );
    $buscarDetalle->execute([$id]);
    $factura['detalle'] = $buscarDetalle->fetchAll();

    responder(200, $factura);

} elseif ($metodo === 'GET') {
    // ---------- LISTADO PAGINADO ----------
    [$pagina, $porPagina, $offset] = leerPaginacion();

    $total = (int) $pdo->query('SELECT COUNT(*) FROM facturas')->fetchColumn();

    // JOIN con clientes para mostrar el nombre en vez del número.
    // ORDER BY f.id DESC: las más recientes primero.
    $stmt = $pdo->prepare(
        'SELECT f.id, f.fecha, f.total, f.estado, c.nombre AS cliente, c.documento
         FROM facturas f
         JOIN clientes c ON c.id = f.cliente_id
         ORDER BY f.id DESC
         LIMIT ? OFFSET ?'
    );
    $stmt->bindValue(1, $porPagina, PDO::PARAM_INT);
    $stmt->bindValue(2, $offset, PDO::PARAM_INT);
    $stmt->execute();

    responder(200, respuestaPaginada($stmt->fetchAll(), $total, $pagina, $porPagina));

} elseif ($metodo === 'POST') {
    // ---------- CREAR FACTURA ----------
    [$clienteId, $cantidades] = validarFactura(leerJson());

    // A partir de aquí, nada es definitivo hasta el commit().
    $pdo->beginTransaction();

    try {
        // 1. El cliente debe existir.
        $buscarCliente = $pdo->prepare('SELECT id FROM clientes WHERE id = ?');
        $buscarCliente->execute([$clienteId]);
        if (!$buscarCliente->fetch()) {
            $pdo->rollBack();
            responder(422, [
                'error'  => 'El cliente seleccionado no existe.',
                'campos' => ['cliente_id' => 'Selecciona un cliente válido.'],
            ]);
        }

        // 2. Leer los productos de la factura y BLOQUEARLOS (FOR UPDATE).
        //    Si otra venta quiere los mismos productos, tendrá que esperar a que
        //    esta transacción termine. Así dos ventas simultáneas no pueden
        //    vender la misma última unidad.
        //    Se arma "IN (?, ?, ?)" con un ? por cada producto.
        $ids        = array_keys($cantidades);
        $marcadores = implode(', ', array_fill(0, count($ids), '?'));

        $buscarProductos = $pdo->prepare(
            "SELECT id, nombre, precio, stock FROM productos
             WHERE id IN ($marcadores)
             ORDER BY id
             FOR UPDATE"
        );
        $buscarProductos->execute($ids);

        // Se reorganizan por id para encontrarlos fácil: $productos[3] = [...]
        $productos = [];
        foreach ($buscarProductos->fetchAll() as $producto) {
            $productos[$producto['id']] = $producto;
        }

        // 3. Verificar que todos existan y que haya stock suficiente (requisito 4).
        foreach ($cantidades as $productoId => $cantidad) {
            if (!isset($productos[$productoId])) {
                $pdo->rollBack();
                responder(422, ['error' => "Uno de los productos de la factura ya no existe (id $productoId)."]);
            }

            $producto = $productos[$productoId];
            if ($cantidad > $producto['stock']) {
                $pdo->rollBack();
                responder(409, [
                    'error' => sprintf(
                        'Stock insuficiente para "%s": hay %d disponibles y se pidieron %d.',
                        $producto['nombre'],
                        $producto['stock'],
                        $cantidad
                    ),
                ]);
            }
        }

        // 4. Crear la cabecera de la factura (fecha = ahora, total = 0 por el momento).
        $crearFactura = $pdo->prepare('INSERT INTO facturas (cliente_id) VALUES (?)');
        $crearFactura->execute([$clienteId]);
        $facturaId = (int) $pdo->lastInsertId();

        // 5. Por cada producto: guardar el renglón con el precio ACTUAL de la base
        //    de datos (precio "congelado") y descontar el stock.
        $crearDetalle = $pdo->prepare(
            'INSERT INTO factura_detalle (factura_id, producto_id, cantidad, precio_unitario)
             VALUES (?, ?, ?, ?)'
        );
        // WHERE id = ?  → solo ESE producto (sin el WHERE se descontaría a todos).
        $descontarStock = $pdo->prepare('UPDATE productos SET stock = stock - ? WHERE id = ?');

        foreach ($cantidades as $productoId => $cantidad) {
            $crearDetalle->execute([$facturaId, $productoId, $cantidad, $productos[$productoId]['precio']]);
            $descontarStock->execute([$cantidad, $productoId]);
        }

        // 6. Calcular el total EN EL SERVIDOR: la suma de cantidad × precio de los
        //    renglones. Lo calcula MySQL con DECIMAL, que es exacto (sin errores de
        //    redondeo como los de los números con decimales en PHP o JavaScript).
        $calcularTotal = $pdo->prepare(
            'UPDATE facturas
             SET total = (SELECT SUM(cantidad * precio_unitario) FROM factura_detalle WHERE factura_id = ?)
             WHERE id = ?'
        );
        $calcularTotal->execute([$facturaId, $facturaId]);

        $leerTotal = $pdo->prepare('SELECT total FROM facturas WHERE id = ?');
        $leerTotal->execute([$facturaId]);
        $total = $leerTotal->fetchColumn();

        // 7. Todo salió bien: los cambios se vuelven definitivos.
        $pdo->commit();

    } catch (Throwable $e) {
        // Cualquier error inesperado: se deshace TODO (no queda una factura a medias).
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        throw $e; // la red de seguridad de helpers.php responde 500
    }

    responder(201, [
        'mensaje' => 'Factura creada correctamente.',
        'id'      => $facturaId,
        'total'   => $total,
    ]);

} else {
    responder(405, ['error' => 'Método no permitido.']);
}
