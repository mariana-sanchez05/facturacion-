<?php
/**
 * API de clientes.
 *
 *   GET  api/clientes.php  → devuelve la lista de clientes en formato JSON
 *   POST api/clientes.php  → crea un cliente (recibe JSON con documento, nombre y email)
 */

// Traemos la función conectar() que está en config/db.php
require __DIR__ . '/../config/db.php';

// Le avisamos al navegador que la respuesta es JSON (no HTML)
header('Content-Type: application/json; charset=utf-8');

// Abrimos la conexión a la base de datos
$pdo = conectar();

// ¿Qué quiere hacer quien nos llama? Lo indica el método HTTP:
// GET = consultar, POST = crear.
$metodo = $_SERVER['REQUEST_METHOD'];

if ($metodo === 'GET') {
    // ---------- LISTAR ----------
    // Usamos query() (y no prepare()) porque esta consulta NO lleva datos
    // escritos por el usuario: siempre es exactamente el mismo texto.
    $clientes = $pdo->query('SELECT id, documento, nombre, email FROM clientes ORDER BY nombre')
                    ->fetchAll();

    // JSON_UNESCAPED_UNICODE para que las tildes salgan como "é" y no como "\u00e9".
    echo json_encode($clientes, JSON_UNESCAPED_UNICODE);

} elseif ($metodo === 'POST') {
    // ---------- CREAR ----------
    // 1. Leemos el JSON que llega en el cuerpo de la petición
    //    y lo convertimos en un arreglo de PHP (true = arreglo asociativo).
    $datos = json_decode(file_get_contents('php://input'), true);

    // 2. CONSULTA PREPARADA: primero se envía el "molde" con ? como espacios en blanco...
    $stmt = $pdo->prepare('INSERT INTO clientes (documento, nombre, email) VALUES (?, ?, ?)');

    // 3. ...y luego los valores POR SEPARADO. MySQL los trata siempre como datos,
    //    nunca como parte del SQL: esto evita la inyección SQL.
    $stmt->execute([$datos['documento'], $datos['nombre'], $datos['email']]);

    // 4. Respondemos 201 (= "creado") con el id que MySQL le asignó al nuevo cliente.
    http_response_code(201);
    echo json_encode([
        'mensaje' => 'Cliente creado correctamente.',
        'id'      => (int) $pdo->lastInsertId(),
    ], JSON_UNESCAPED_UNICODE);

} else {
    // Cualquier otro método (todavía) no está permitido: 405.
    http_response_code(405);
    echo json_encode(['error' => 'Método no permitido.'], JSON_UNESCAPED_UNICODE);
}
