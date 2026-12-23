<?php
/**
 * Funciones compartidas por todos los archivos de la API
 * (clientes.php, productos.php, facturas.php).
 *
 * Cada archivo de la API empieza con:
 *     require __DIR__ . '/helpers.php';
 */

// Trae la función conectar(). require_once = solo la primera vez, aunque se pida dos veces.
require_once __DIR__ . '/../config/db.php';

// Todas las respuestas de la API son JSON.
header('Content-Type: application/json; charset=utf-8');

/**
 * Envía una respuesta JSON con su código HTTP y TERMINA el programa (exit).
 *
 * Códigos que usamos:
 *   200 OK · 201 creado · 400 petición mal formada · 404 no existe
 *   405 método no permitido · 409 conflicto (p. ej. duplicado)
 *   422 datos inválidos · 500 error interno
 */
function responder(int $codigo, array $datos): void
{
    http_response_code($codigo);
    echo json_encode($datos, JSON_UNESCAPED_UNICODE);
    exit;
}

/**
 * Lee el JSON que llega en el cuerpo de la petición y lo devuelve como arreglo.
 * Si no es un JSON válido, responde 400.
 */
function leerJson(): array
{
    $datos = json_decode(file_get_contents('php://input'), true);

    if (!is_array($datos)) {
        responder(400, ['error' => 'Los datos enviados no tienen un formato válido.']);
    }
    return $datos;
}

/**
 * Devuelve el código de error propio de MySQL que trae una PDOException.
 *   1062 = valor repetido en un campo UNIQUE
 *   1451 = no se puede borrar: otra tabla depende de este registro (llave foránea)
 */
function codigoMysql(PDOException $e): int
{
    return (int) ($e->errorInfo[1] ?? 0);
}

/**
 * Red de seguridad: si ocurre cualquier error que no atrapamos con try/catch,
 * se responde un JSON genérico (sin rutas ni detalles internos) y el detalle
 * técnico se guarda en el log de PHP (C:\xampp\php\logs o el log de Apache).
 */
set_exception_handler(function (Throwable $e) {
    error_log($e->getMessage());
    responder(500, ['error' => 'Ocurrió un error interno. Intenta de nuevo.']);
});
