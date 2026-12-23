<?php
/**
 * API de clientes.
 *
 *   GET  api/clientes.php?pagina=1&por_pagina=10  → lista paginada de clientes
 *   GET  api/clientes.php?todos=1  → todos los clientes (id, documento, nombre) para un menú desplegable
 *   POST api/clientes.php  → crea un cliente (recibe JSON con documento, nombre y email)
 *   PUT    api/clientes.php?id=4  → actualiza el cliente 4 (recibe el mismo JSON)
 *   DELETE api/clientes.php?id=4  → elimina el cliente 4
 */

// Funciones compartidas: conectar(), responder(), leerJson(), obtenerId(), codigoMysql()
require __DIR__ . '/helpers.php';

/**
 * Limpia y valida los datos de un cliente.
 * Si hay errores responde 422 con un mensaje por cada campo; si no, devuelve los datos limpios.
 */
function validarCliente(array $datos): array
{
    // trim() quita espacios al inicio y al final: "  Ana  " → "Ana".
    // ?? '' = si el campo no vino, usar texto vacío.
    $documento = trim((string) ($datos['documento'] ?? ''));
    $nombre    = trim((string) ($datos['nombre'] ?? ''));
    $email     = trim((string) ($datos['email'] ?? ''));

    $errores = [];

    // Documento: obligatorio y de 4 a 20 letras o números (sin espacios, puntos ni guiones).
    if ($documento === '') {
        $errores['documento'] = 'El documento es obligatorio.';
    } elseif (!preg_match('/^[A-Za-z0-9]{4,20}$/', $documento)) {
        $errores['documento'] = 'El documento debe tener de 4 a 20 letras o números, sin espacios ni puntos.';
    }

    // Nombre: obligatorio y máximo 100 caracteres (el tamaño de la columna).
    if ($nombre === '') {
        $errores['nombre'] = 'El nombre es obligatorio.';
    } elseif (mb_strlen($nombre) > 100) {
        $errores['nombre'] = 'El nombre no puede superar 100 caracteres.';
    }

    // Email: obligatorio y con formato válido. filter_var hace la verificación por nosotros.
    if ($email === '') {
        $errores['email'] = 'El email es obligatorio.';
    } elseif (!filter_var($email, FILTER_VALIDATE_EMAIL) || mb_strlen($email) > 150) {
        $errores['email'] = 'El email no tiene un formato válido (ejemplo: nombre@correo.com).';
    }

    // Si encontramos al menos un error, respondemos 422 y el programa termina aquí.
    if ($errores) {
        responder(422, ['error' => 'Revisa los datos del formulario.', 'campos' => $errores]);
    }

    return ['documento' => $documento, 'nombre' => $nombre, 'email' => $email];
}

$pdo    = conectar();
$metodo = $_SERVER['REQUEST_METHOD'];

if ($metodo === 'GET' && isset($_GET['todos'])) {
    // ---------- LISTA COMPLETA (para el menú desplegable de la factura) ----------
    // Sin paginar y solo con los campos que el menú necesita.
    $clientes = $pdo->query('SELECT id, documento, nombre FROM clientes ORDER BY nombre, id')->fetchAll();
    responder(200, $clientes);

} elseif ($metodo === 'GET') {
    // ---------- LISTAR (paginado) ----------
    [$pagina, $porPagina, $offset] = leerPaginacion();

    // 1. ¿Cuántos clientes hay en total? (para calcular cuántas páginas existen)
    //    query() y no prepare(): esta consulta no lleva datos que vengan de afuera.
    $total = (int) $pdo->query('SELECT COUNT(*) FROM clientes')->fetchColumn();

    // 2. Traer SOLO los de esta página. LIMIT y OFFSET sí vienen de la URL,
    //    así que van con consulta preparada. bindValue(..., PDO::PARAM_INT) los envía
    //    como números (LIMIT no acepta texto).
    //    Se ordena por nombre y luego por id, para que el orden sea siempre el mismo
    //    entre páginas aunque haya dos clientes con el mismo nombre.
    $stmt = $pdo->prepare('SELECT id, documento, nombre, email FROM clientes
                           ORDER BY nombre, id
                           LIMIT ? OFFSET ?');
    $stmt->bindValue(1, $porPagina, PDO::PARAM_INT);
    $stmt->bindValue(2, $offset, PDO::PARAM_INT);
    $stmt->execute();

    responder(200, respuestaPaginada($stmt->fetchAll(), $total, $pagina, $porPagina));

} elseif ($metodo === 'POST') {
    // ---------- CREAR ----------
    // 1. Leer el JSON y validarlo. Si algo está mal, responder() corta aquí con 400 o 422.
    $cliente = validarCliente(leerJson());

    // 2. Guardar con consulta preparada.
    try {
        $stmt = $pdo->prepare('INSERT INTO clientes (documento, nombre, email) VALUES (?, ?, ?)');
        $stmt->execute([$cliente['documento'], $cliente['nombre'], $cliente['email']]);
    } catch (PDOException $e) {
        // 1062 = el documento ya existe (lo impide el UNIQUE de la tabla).
        if (codigoMysql($e) === 1062) {
            responder(409, [
                'error'  => 'Ya existe un cliente con ese documento.',
                'campos' => ['documento' => 'Este documento ya está registrado.'],
            ]);
        }
        throw $e; // cualquier otro error lo atrapa la red de seguridad (500)
    }

    // 3. Responder 201 (= creado) con el id nuevo.
    responder(201, ['mensaje' => 'Cliente creado correctamente.', 'id' => (int) $pdo->lastInsertId()]);

} elseif ($metodo === 'PUT') {
    // ---------- ACTUALIZAR ----------
    // 1. ¿Cuál cliente? (del ?id= de la URL) y ¿con qué datos? (del JSON, ya validados)
    $id      = obtenerId();
    $cliente = validarCliente(leerJson());

    // 2. Verificar que el cliente exista. Si no, 404.
    $buscar = $pdo->prepare('SELECT id FROM clientes WHERE id = ?');
    $buscar->execute([$id]);
    if (!$buscar->fetch()) {
        responder(404, ['error' => 'El cliente no existe.']);
    }

    // 3. Actualizar. El documento nuevo podría ser de OTRO cliente → mismo error 1062.
    try {
        $stmt = $pdo->prepare('UPDATE clientes SET documento = ?, nombre = ?, email = ? WHERE id = ?');
        $stmt->execute([$cliente['documento'], $cliente['nombre'], $cliente['email'], $id]);
    } catch (PDOException $e) {
        if (codigoMysql($e) === 1062) {
            responder(409, [
                'error'  => 'Ya existe otro cliente con ese documento.',
                'campos' => ['documento' => 'Este documento ya está registrado.'],
            ]);
        }
        throw $e;
    }

    responder(200, ['mensaje' => 'Cliente actualizado correctamente.']);

} elseif ($metodo === 'DELETE') {
    // ---------- ELIMINAR ----------
    $id = obtenerId();

    try {
        $stmt = $pdo->prepare('DELETE FROM clientes WHERE id = ?');
        $stmt->execute([$id]);
    } catch (PDOException $e) {
        // 1451 = la llave foránea (ON DELETE RESTRICT) no deja borrar un cliente con facturas.
        if (codigoMysql($e) === 1451) {
            responder(409, ['error' => 'No se puede eliminar: el cliente tiene facturas registradas.']);
        }
        throw $e;
    }

    // rowCount() = cuántas filas borró. Si fue 0, ese id no existía.
    if ($stmt->rowCount() === 0) {
        responder(404, ['error' => 'El cliente no existe.']);
    }

    responder(200, ['mensaje' => 'Cliente eliminado correctamente.']);

} else {
    responder(405, ['error' => 'Método no permitido.']);
}
