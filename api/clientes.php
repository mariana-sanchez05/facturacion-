<?php
/**
 * API de clientes.
 *
 *   GET  api/clientes.php  → devuelve la lista de clientes en formato JSON
 *   POST api/clientes.php  → crea un cliente (recibe JSON con documento, nombre y email)
 */

// Funciones compartidas: conectar(), responder(), leerJson(), codigoMysql()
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

if ($metodo === 'GET') {
    // ---------- LISTAR ----------
    // query() y no prepare(): esta consulta no lleva datos escritos por el usuario.
    $clientes = $pdo->query('SELECT id, documento, nombre, email FROM clientes ORDER BY nombre')
                    ->fetchAll();

    responder(200, $clientes);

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

} else {
    responder(405, ['error' => 'Método no permitido.']);
}
