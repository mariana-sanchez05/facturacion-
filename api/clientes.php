<?php
/**
 * API de clientes.
 *
 *   GET api/clientes.php  → devuelve la lista de clientes en formato JSON
 */

// 1. Traemos la función conectar() que está en config/db.php
require __DIR__ . '/../config/db.php';

// 2. Le avisamos al navegador que la respuesta es JSON (no HTML)
header('Content-Type: application/json; charset=utf-8');

// 3. Abrimos la conexión a la base de datos
$pdo = conectar();

// 4. Consultamos los clientes, ordenados por nombre.
//    Usamos query() (y no prepare()) porque esta consulta NO lleva datos
//    escritos por el usuario: siempre es exactamente el mismo texto.
$clientes = $pdo->query('SELECT id, documento, nombre, email FROM clientes ORDER BY nombre')
                ->fetchAll();

// 5. Convertimos el arreglo de PHP a texto JSON y lo enviamos.
//    JSON_UNESCAPED_UNICODE para que las tildes salgan como "á" y no como "á".
echo json_encode($clientes, JSON_UNESCAPED_UNICODE);
