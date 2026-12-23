<?php
/**
 * Conexión a la base de datos con PDO.
 *
 * Todos los archivos que necesiten la base de datos hacen:
 *     require __DIR__ . '/../config/db.php';
 *     $pdo = conectar();
 */

// Datos de conexión. En XAMPP el usuario es root y no tiene contraseña.
// (En producción se usaría un usuario con permisos limitados y contraseña segura.)
const DB_HOST = 'localhost';
const DB_NAME = 'facturacion';
const DB_USER = 'root';
const DB_PASS = '';

function conectar(): PDO
{
    // DSN = "Data Source Name": le dice a PDO qué motor, dónde y qué base usar.
    // charset=utf8mb4 para que tildes, ñ y apóstrofes (O'Brien) viajen bien.
    $dsn = 'mysql:host=' . DB_HOST . ';dbname=' . DB_NAME . ';charset=utf8mb4';

    return new PDO($dsn, DB_USER, DB_PASS, [
        // Si una consulta falla, lanza una excepción (error que podemos atrapar
        // con try/catch) en vez de fallar en silencio.
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,

        // Las filas llegan como arreglos con el nombre de la columna:
        // $fila['nombre'] en vez de $fila[2].
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,

        // Usa consultas preparadas REALES de MySQL (no simuladas por PHP).
        // Es lo que protege contra la inyección SQL.
        PDO::ATTR_EMULATE_PREPARES => false,
    ]);
}
