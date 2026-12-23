-- =============================================================
--  Datos de ejemplo para probar el sistema
--  Ejecutar DESPUÉS de schema.sql:
--     mysql -u root facturacion < sql/datos_prueba.sql
--
--  ¡Ojo! Borra los datos que haya y deja solo estos ejemplos.
-- =============================================================

USE facturacion;

-- Vaciar las tablas. Se apagan un momento las llaves foráneas para poder
-- vaciarlas en cualquier orden; TRUNCATE además reinicia los id en 1.
SET FOREIGN_KEY_CHECKS = 0;
TRUNCATE TABLE factura_detalle;
TRUNCATE TABLE facturas;
TRUNCATE TABLE productos;
TRUNCATE TABLE clientes;
SET FOREIGN_KEY_CHECKS = 1;

-- -------------------------------------------------------------
--  CLIENTES (incluye apóstrofes y tildes a propósito: O'Brien, D'Angelo)
-- -------------------------------------------------------------
INSERT INTO clientes (id, documento, nombre, email) VALUES
  (1,  '1001',        'Ana O''Brien',                 'ana.obrien@correo.com'),
  (2,  '1017234567',  'Carlos Pérez Gómez',           'carlos.perez@correo.com'),
  (3,  '43890112',    'Luisa Fernanda Gómez',         'luisa.gomez@correo.com'),
  (4,  '900123456',   'Tienda Doña Rosa S.A.S.',      'compras@donarosa.com.co'),
  (5,  '1036998877',  'Sofía D''Angelo',              'sofia.dangelo@correo.com'),
  (6,  '71456789',    'Jorge Iván Restrepo',          'jorge.restrepo@correo.com'),
  (7,  '1152447001',  'Valentina Muñoz',              'valentina.munoz@correo.com'),
  (8,  'PA8812345',   'Mateo Núñez',                  'mateo.nunez@correo.com'),   -- sin facturas: se puede eliminar
  (9,  '32555666',    'María José Ochoa',             'mariajose.ochoa@correo.com'),
  (10, '901445112',   'Restaurante El Fogón Ltda.',   'pedidos@elfogon.com.co');

-- -------------------------------------------------------------
--  PRODUCTOS (el stock es el que queda DESPUÉS de las ventas de abajo)
-- -------------------------------------------------------------
INSERT INTO productos (id, nombre, precio, stock) VALUES
  (1,  'Arroz Diana 500 g',             3200.00, 120),
  (2,  'Aceite Premier 1 L',           12600.50,  45),
  (3,  'Café Sello Rojo 250 g',         9800.00,  30),
  (4,  'Azúcar Manuelita 1 kg',         4900.00,  80),
  (5,  'Leche Alquería 1 L',            4300.00,  60),
  (6,  'Huevos AA x 30',               18500.00,  15),
  (7,  'Pan tajado Bimbo',              6900.00,  25),
  (8,  'Chocolate Corona 500 g',       11200.00,   0),   -- agotado
  (9,  'Panela 1 kg',                   3800.00,  40),
  (10, 'Atún Van Camp''s 170 g',        7400.00,   3),   -- casi agotado
  (11, 'Pasta Doria 500 g',             3600.00,  70),
  (12, 'Fríjol bola roja 500 g',        6200.00,  35),
  (13, 'Jabón Rey x 3',                 5400.00,  50),
  (14, 'Papel higiénico Familia x 4',   9900.00,  22);   -- nunca vendido: se puede eliminar

-- -------------------------------------------------------------
--  FACTURAS (cabecera). El total se calcula al final desde el detalle.
-- -------------------------------------------------------------
INSERT INTO facturas (id, cliente_id, fecha, estado) VALUES
  (1,  4,  '2026-12-01 08:15:00', 'activa'),
  (2,  1,  '2026-12-02 10:40:00', 'activa'),
  (3,  10, '2026-12-03 07:05:00', 'activa'),
  (4,  2,  '2026-12-05 16:20:00', 'anulada'),
  (5,  3,  '2026-12-07 11:30:00', 'activa'),
  (6,  5,  '2026-12-09 18:45:00', 'activa'),
  (7,  4,  '2026-12-11 09:10:00', 'activa'),
  (8,  6,  '2026-12-13 13:25:00', 'activa'),
  (9,  10, '2026-12-15 06:50:00', 'activa'),
  (10, 7,  '2026-12-17 17:35:00', 'anulada'),
  (11, 9,  '2026-12-19 12:00:00', 'activa'),
  (12, 1,  '2026-12-21 19:15:00', 'activa');

-- -------------------------------------------------------------
--  RENGLONES de cada factura (precio_unitario = precio al momento de vender)
-- -------------------------------------------------------------
INSERT INTO factura_detalle (factura_id, producto_id, cantidad, precio_unitario) VALUES
  -- 1. Tienda Doña Rosa: compra grande
  (1, 1, 24,  3200.00), (1, 4, 12,  4900.00), (1, 2,  6, 12600.50), (1, 9, 10, 3800.00),
  -- 2. Ana O'Brien
  (2, 3,  2,  9800.00), (2, 5,  4,  4300.00), (2, 7,  1,  6900.00),
  -- 3. Restaurante El Fogón
  (3, 1, 30,  3200.00), (3, 12, 10, 6200.00), (3, 2,  8, 12600.50), (3, 6,  4, 18500.00),
  -- 4. Carlos Pérez (ANULADA: su stock ya se devolvió)
  (4, 8,  3, 11200.00), (4, 5,  2,  4300.00),
  -- 5. Luisa Fernanda
  (5, 11, 5,  3600.00), (5, 10, 2,  7400.00), (5, 5,  3,  4300.00),
  -- 6. Sofía D'Angelo
  (6, 3,  1,  9800.00), (6, 8,  2, 11200.00), (6, 13, 2,  5400.00),
  -- 7. Tienda Doña Rosa
  (7, 1, 20,  3200.00), (7, 11, 15, 3600.00), (7, 4, 10,  4900.00),
  -- 8. Jorge Iván
  (8, 6,  1, 18500.00), (8, 7,  2,  6900.00), (8, 3,  1,  9800.00),
  -- 9. Restaurante El Fogón
  (9, 1, 25,  3200.00), (9, 9,  8,  3800.00), (9, 2,  5, 12600.50), (9, 12, 6, 6200.00),
  -- 10. Valentina Muñoz (ANULADA)
  (10, 3, 3,  9800.00), (10, 6, 1, 18500.00),
  -- 11. María José
  (11, 5, 6,  4300.00), (11, 8, 1, 11200.00), (11, 10, 3, 7400.00),
  -- 12. Ana O'Brien
  (12, 3, 2,  9800.00), (12, 13, 3, 5400.00), (12, 7, 2,  6900.00);

-- Total de cada factura = suma de cantidad × precio de sus renglones.
UPDATE facturas f
SET total = (SELECT SUM(d.cantidad * d.precio_unitario)
             FROM factura_detalle d
             WHERE d.factura_id = f.id);
