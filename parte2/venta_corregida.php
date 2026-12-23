<?php
/**
 * Módulo de ventas: registrar una factura (versión corregida).
 *
 * Recibe por POST lo mismo que antes, para no tener que cambiar el formulario:
 *   cliente = nombre del cliente
 *   items   = [['producto_id' => 1, 'cantidad' => 2], ...]
 *
 * Responde en JSON con un código HTTP según el resultado.
 */

header('Content-Type: application/json; charset=utf-8');

// Que mysqli lance una excepción cuando una consulta falle, en vez de seguir
// como si nada (así fue que quedaban facturas a medias).
mysqli_report(MYSQLI_REPORT_ERROR | MYSQLI_REPORT_STRICT);

function responder(int $codigo, array $datos): never
{
    http_response_code($codigo);
    echo json_encode($datos, JSON_UNESCAPED_UNICODE);
    exit;
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    responder(405, ['error' => 'Método no permitido.']);
}

// ---------------------------------------------------------------
// 1. Validar lo que llega ANTES de tocar la base de datos
// ---------------------------------------------------------------
$cliente = trim((string) ($_POST['cliente'] ?? ''));
$items   = $_POST['items'] ?? null;

if ($cliente === '') {
    responder(422, ['error' => 'Falta el cliente.']);
}
if (!is_array($items) || count($items) === 0) {
    responder(422, ['error' => 'La venta debe tener al menos un producto.']);
}

// Se agrupan las cantidades por producto (si el mismo producto viene en dos
// filas, se suma, para revisar bien el stock).
$cantidades = [];
foreach (array_values($items) as $i => $item) {
    $productoId = filter_var($item['producto_id'] ?? null, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]);
    $cantidad   = filter_var($item['cantidad'] ?? null, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]);

    if ($productoId === false || $cantidad === false) {
        responder(422, ['error' => 'Fila ' . ($i + 1) . ': producto o cantidad no válidos.']);
    }
    $cantidades[$productoId] = ($cantidades[$productoId] ?? 0) + $cantidad;
}

// ---------------------------------------------------------------
// 2. Conexión (con utf8mb4 para que los nombres con tilde o apóstrofe
//    se comparen bien)
// ---------------------------------------------------------------
try {
    $db = new mysqli('localhost', 'root', '', 'tienda');
    $db->set_charset('utf8mb4');
} catch (mysqli_sql_exception $e) {
    error_log($e->getMessage());
    responder(500, ['error' => 'No se pudo conectar con la base de datos.']);
}

// ---------------------------------------------------------------
// 3. Buscar el cliente con consulta preparada (aquí estaba lo de O'Brien)
// ---------------------------------------------------------------
$stmt = $db->prepare('SELECT id FROM clientes WHERE nombre = ?');
$stmt->bind_param('s', $cliente);
$stmt->execute();
$encontrados = $stmt->get_result()->fetch_all(MYSQLI_ASSOC);

if (count($encontrados) === 0) {
    responder(404, ['error' => 'No existe un cliente con ese nombre.']);
}
if (count($encontrados) > 1) {
    // Buscar por nombre no es seguro: puede haber dos clientes que se llamen igual.
    responder(409, ['error' => 'Hay varios clientes con ese nombre. Hay que elegirlo por documento.']);
}
$clienteId = (int) $encontrados[0]['id'];

// ---------------------------------------------------------------
// 4. Registrar la venta dentro de una TRANSACCIÓN: o se guarda todo, o nada
// ---------------------------------------------------------------
$db->begin_transaction();

try {
    // 4.1 Leer cada producto y bloquearlo (FOR UPDATE) para que otra venta
    //     al mismo tiempo no use el mismo stock.
    $buscarProducto = $db->prepare('SELECT precio, stock FROM productos WHERE id = ? FOR UPDATE');
    $productos = [];

    foreach ($cantidades as $productoId => $cantidad) {
        $buscarProducto->bind_param('i', $productoId);
        $buscarProducto->execute();
        $producto = $buscarProducto->get_result()->fetch_assoc();

        if (!$producto) {
            $db->rollback();
            responder(422, ['error' => "El producto $productoId no existe."]);
        }
        if ($cantidad > (int) $producto['stock']) {
            $db->rollback();
            responder(409, ['error' => "No hay stock suficiente del producto $productoId (quedan {$producto['stock']})."]);
        }
        $productos[$productoId] = $producto;
    }

    // 4.2 Cabecera de la factura
    $crearFactura = $db->prepare('INSERT INTO facturas (cliente_id, fecha, total) VALUES (?, NOW(), 0)');
    $crearFactura->bind_param('i', $clienteId);
    $crearFactura->execute();
    $facturaId = $db->insert_id;

    // 4.3 Renglones y descuento de stock (SOLO del producto vendido: WHERE id = ?)
    $crearDetalle = $db->prepare(
        'INSERT INTO factura_detalle (factura_id, producto_id, cantidad, precio_unitario) VALUES (?, ?, ?, ?)'
    );
    $descontar = $db->prepare('UPDATE productos SET stock = stock - ? WHERE id = ?');

    foreach ($cantidades as $productoId => $cantidad) {
        $precio = $productos[$productoId]['precio'];
        $crearDetalle->bind_param('iiis', $facturaId, $productoId, $cantidad, $precio);
        $crearDetalle->execute();

        $descontar->bind_param('ii', $cantidad, $productoId);
        $descontar->execute();
    }

    // 4.4 Total = suma de TODOS los renglones. Lo calcula MySQL con DECIMAL
    //     (exacto), en vez de sumar decimales en PHP.
    $calcularTotal = $db->prepare(
        'UPDATE facturas
         SET total = (SELECT SUM(cantidad * precio_unitario) FROM factura_detalle WHERE factura_id = ?)
         WHERE id = ?'
    );
    $calcularTotal->bind_param('ii', $facturaId, $facturaId);
    $calcularTotal->execute();

    $db->commit();

} catch (Throwable $e) {
    $db->rollback();
    error_log('Error al registrar venta: ' . $e->getMessage()); // el detalle queda en el log, no en pantalla
    responder(500, ['error' => 'No se pudo registrar la venta. No se guardó nada; intenta de nuevo.']);
}

$leerTotal = $db->prepare('SELECT total FROM facturas WHERE id = ?');
$leerTotal->bind_param('i', $facturaId);
$leerTotal->execute();
$total = $leerTotal->get_result()->fetch_column();

responder(201, ['mensaje' => 'Factura creada.', 'factura_id' => $facturaId, 'total' => $total]);
