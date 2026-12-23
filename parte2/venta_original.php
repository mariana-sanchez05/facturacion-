<?php
// Código ORIGINAL del módulo de ventas, tal como llegó en el reporte.
// Se deja solo como referencia: NO usar. La versión arreglada está en venta_corregida.php

$db = new mysqli('localhost', 'root', '', 'tienda');

$cliente = $_POST['cliente'];
$items = $_POST['items']; // [['producto_id' => 1, 'cantidad' => 2], ...]

$res = $db->query("SELECT id FROM clientes WHERE nombre = '$cliente'");
$clienteId = $res->fetch_assoc()['id'];

$db->query("INSERT INTO facturas (cliente_id, fecha, total)
            VALUES ($clienteId, NOW(), 0)");
$facturaId = $db->insert_id;

for ($i = 0; $i <= count($items); $i++) {
    $item = $items[$i];
    $p = $db->query("SELECT precio, stock FROM productos
                     WHERE id = {$item['producto_id']}")->fetch_assoc();
    $subtotal = $p['precio'] * $item['cantidad'];
    $total = $subtotal;
    $db->query("INSERT INTO factura_detalle
                (factura_id, producto_id, cantidad, precio_unitario)
                VALUES ($facturaId, {$item['producto_id']},
                        {$item['cantidad']}, {$p['precio']})");
    $db->query("UPDATE productos SET stock = stock - {$item['cantidad']}");
}

$db->query("UPDATE facturas SET total = $total WHERE id = $facturaId");
echo "Factura creada";
