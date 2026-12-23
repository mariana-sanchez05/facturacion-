<?php
/**
 * API de productos. Mismo patrón que api/clientes.php.
 *
 *   GET    api/productos.php?pagina=1&por_pagina=10  → lista paginada de productos
 *   GET    api/productos.php?todos=1                 → todos los productos (id, nombre, precio, stock) para un menú desplegable
 *   POST   api/productos.php                         → crea un producto (JSON: nombre, precio, stock)
 *   PUT    api/productos.php?id=4                    → actualiza el producto 4
 *   DELETE api/productos.php?id=4                    → elimina el producto 4
 */

// Funciones compartidas: conectar(), responder(), leerJson(), obtenerId(),
// leerPaginacion(), respuestaPaginada(), codigoMysql()
require __DIR__ . '/helpers.php';

/**
 * Limpia y valida los datos de un producto.
 * Si hay errores responde 422 con un mensaje por cada campo; si no, devuelve los datos limpios.
 */
function validarProducto(array $datos): array
{
    $nombre = trim((string) ($datos['nombre'] ?? ''));
    // El precio y el stock pueden llegar como número (12600.5) o como texto ("12600.5").
    // Se convierten a texto para validarlos con la misma regla en ambos casos.
    $precio = trim((string) ($datos['precio'] ?? ''));
    $stock  = trim((string) ($datos['stock'] ?? ''));

    $errores = [];

    // Nombre: obligatorio y máximo 100 caracteres.
    if ($nombre === '') {
        $errores['nombre'] = 'El nombre es obligatorio.';
    } elseif (mb_strlen($nombre) > 100) {
        $errores['nombre'] = 'El nombre no puede superar 100 caracteres.';
    }

    // Precio: número positivo (o cero) con máximo 2 decimales. Ej: 3000, 12600.5, 12600.50
    //   ^\d{1,10}       de 1 a 10 dígitos enteros (cabe en DECIMAL(12,2))
    //   (\.\d{1,2})?$   opcionalmente un punto y 1 o 2 decimales
    if ($precio === '') {
        $errores['precio'] = 'El precio es obligatorio.';
    } elseif (!preg_match('/^\d{1,10}(\.\d{1,2})?$/', $precio)) {
        $errores['precio'] = 'El precio debe ser un número mayor o igual a 0, con máximo 2 decimales.';
    }

    // Stock: número entero mayor o igual a 0 (no existen 2,5 unidades ni stock negativo).
    if ($stock === '') {
        $errores['stock'] = 'El stock es obligatorio.';
    } elseif (filter_var($stock, FILTER_VALIDATE_INT, ['options' => ['min_range' => 0, 'max_range' => 1000000]]) === false) {
        $errores['stock'] = 'El stock debe ser un número entero entre 0 y 1.000.000.';
    }

    if ($errores) {
        responder(422, ['error' => 'Revisa los datos del formulario.', 'campos' => $errores]);
    }

    return ['nombre' => $nombre, 'precio' => $precio, 'stock' => (int) $stock];
}

$pdo    = conectar();
$metodo = $_SERVER['REQUEST_METHOD'];

if ($metodo === 'GET' && isset($_GET['todos'])) {
    // ---------- LISTA COMPLETA (para el menú desplegable de la factura) ----------
    // Incluye precio y stock: la factura los usa para calcular el subtotal en
    // pantalla y avisar si se pide más de lo disponible.
    $productos = $pdo->query('SELECT id, nombre, precio, stock FROM productos ORDER BY nombre, id')->fetchAll();
    responder(200, $productos);

} elseif ($metodo === 'GET') {
    // ---------- LISTAR (paginado) ----------
    [$pagina, $porPagina, $offset] = leerPaginacion();

    $total = (int) $pdo->query('SELECT COUNT(*) FROM productos')->fetchColumn();

    $stmt = $pdo->prepare('SELECT id, nombre, precio, stock FROM productos
                           ORDER BY nombre, id
                           LIMIT ? OFFSET ?');
    $stmt->bindValue(1, $porPagina, PDO::PARAM_INT);
    $stmt->bindValue(2, $offset, PDO::PARAM_INT);
    $stmt->execute();

    responder(200, respuestaPaginada($stmt->fetchAll(), $total, $pagina, $porPagina));

} elseif ($metodo === 'POST') {
    // ---------- CREAR ----------
    $producto = validarProducto(leerJson());

    $stmt = $pdo->prepare('INSERT INTO productos (nombre, precio, stock) VALUES (?, ?, ?)');
    $stmt->execute([$producto['nombre'], $producto['precio'], $producto['stock']]);

    responder(201, ['mensaje' => 'Producto creado correctamente.', 'id' => (int) $pdo->lastInsertId()]);

} elseif ($metodo === 'PUT') {
    // ---------- ACTUALIZAR ----------
    $id       = obtenerId();
    $producto = validarProducto(leerJson());

    $buscar = $pdo->prepare('SELECT id FROM productos WHERE id = ?');
    $buscar->execute([$id]);
    if (!$buscar->fetch()) {
        responder(404, ['error' => 'El producto no existe.']);
    }

    // Nota: cambiar el precio aquí NO cambia las facturas ya hechas, porque cada
    // renglón de factura guarda su propio precio_unitario (el precio "congelado").
    $stmt = $pdo->prepare('UPDATE productos SET nombre = ?, precio = ?, stock = ? WHERE id = ?');
    $stmt->execute([$producto['nombre'], $producto['precio'], $producto['stock'], $id]);

    responder(200, ['mensaje' => 'Producto actualizado correctamente.']);

} elseif ($metodo === 'DELETE') {
    // ---------- ELIMINAR ----------
    $id = obtenerId();

    try {
        $stmt = $pdo->prepare('DELETE FROM productos WHERE id = ?');
        $stmt->execute([$id]);
    } catch (PDOException $e) {
        // 1451 = la llave foránea (ON DELETE RESTRICT) no deja borrar un producto que ya se vendió.
        if (codigoMysql($e) === 1451) {
            responder(409, ['error' => 'No se puede eliminar: el producto ya aparece en facturas.']);
        }
        throw $e;
    }

    if ($stmt->rowCount() === 0) {
        responder(404, ['error' => 'El producto no existe.']);
    }

    responder(200, ['mensaje' => 'Producto eliminado correctamente.']);

} else {
    responder(405, ['error' => 'Método no permitido.']);
}
