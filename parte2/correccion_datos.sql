-- =============================================================
--  Corrección de los datos que dañó el error del módulo de ventas
--
--  ANTES de correr esto:
--   1. Subir primero el código corregido, para que no se sigan dañando datos.
--   2. Sacar copia de la base:  mysqldump -u root tienda > respaldo_tienda.sql
--   3. Averiguar desde qué fecha está en producción la versión con el error
--      (historial de Git o de despliegues) y ponerla abajo en @desde.
-- =============================================================

USE tienda;

SET @desde = '2026-12-01 00:00:00';   -- <-- cambiar por la fecha real

-- -------------------------------------------------------------
-- PASO 1. Mirar antes de tocar
-- -------------------------------------------------------------

-- Facturas cuyo total no coincide con la suma de sus renglones
SELECT f.id, f.fecha, f.total AS total_guardado,
       SUM(d.cantidad * d.precio_unitario) AS total_real
FROM facturas f
JOIN factura_detalle d ON d.factura_id = f.id
GROUP BY f.id, f.fecha, f.total
HAVING f.total <> total_real;

-- Facturas que quedaron sin renglones (no deberían existir)
SELECT f.id, f.fecha
FROM facturas f
LEFT JOIN factura_detalle d ON d.factura_id = f.id
WHERE d.id IS NULL;

-- Cuánto stock se le descontó de más a cada producto.
-- El error restaba cada renglón vendido a TODOS los productos. Entonces a cada
-- producto le quitaron: (todas las unidades vendidas en el periodo) menos
-- (las unidades que sí eran de ese producto).
SELECT p.id, p.nombre, p.stock AS stock_actual,
       ventas.total_unidades - COALESCE(propias.unidades, 0) AS descontado_de_mas,
       p.stock + ventas.total_unidades - COALESCE(propias.unidades, 0) AS stock_corregido
FROM productos p
CROSS JOIN (
    SELECT COALESCE(SUM(d.cantidad), 0) AS total_unidades
    FROM factura_detalle d
    JOIN facturas f ON f.id = d.factura_id
    WHERE f.fecha >= @desde
) ventas
LEFT JOIN (
    SELECT d.producto_id, SUM(d.cantidad) AS unidades
    FROM factura_detalle d
    JOIN facturas f ON f.id = d.factura_id
    WHERE f.fecha >= @desde
    GROUP BY d.producto_id
) propias ON propias.producto_id = p.id;

-- -------------------------------------------------------------
-- PASO 2. Corregir, todo en una transacción
-- -------------------------------------------------------------
START TRANSACTION;

-- Guardar cómo estaba el stock, por si hay que comparar o devolverse
CREATE TABLE IF NOT EXISTS respaldo_stock_correccion AS
SELECT id, stock, NOW() AS fecha_respaldo FROM productos;

-- 2.1 Devolver el stock que se descontó de más
UPDATE productos p
CROSS JOIN (
    SELECT COALESCE(SUM(d.cantidad), 0) AS total_unidades
    FROM factura_detalle d
    JOIN facturas f ON f.id = d.factura_id
    WHERE f.fecha >= @desde
) ventas
LEFT JOIN (
    SELECT d.producto_id, SUM(d.cantidad) AS unidades
    FROM factura_detalle d
    JOIN facturas f ON f.id = d.factura_id
    WHERE f.fecha >= @desde
    GROUP BY d.producto_id
) propias ON propias.producto_id = p.id
SET p.stock = p.stock + ventas.total_unidades - COALESCE(propias.unidades, 0);

-- 2.2 Recalcular el total de las facturas con la suma real de sus renglones
UPDATE facturas f
JOIN (
    SELECT factura_id, SUM(cantidad * precio_unitario) AS total_real
    FROM factura_detalle
    GROUP BY factura_id
) d ON d.factura_id = f.id
SET f.total = d.total_real
WHERE f.total <> d.total_real;

-- Revisar el resultado (volver a correr las consultas del PASO 1).
-- Si todo cuadra:   COMMIT;
-- Si algo no cuadra: ROLLBACK;
COMMIT;

-- -------------------------------------------------------------
-- PASO 3. Después
-- -------------------------------------------------------------
-- * Las facturas sin renglones (si salió alguna) se revisan una por una con
--   el negocio antes de borrarlas.
-- * Hacer un conteo físico de inventario y comparar. El cálculo de arriba
--   supone que todas las ventas del periodo pasaron por este módulo; si hubo
--   ajustes manuales o productos creados a mitad del periodo, el conteo es el
--   que manda.
-- * Preguntar si mientras no se podía facturarle a la señora O'Brien le
--   facturaron a nombre de otro cliente, para corregir esas facturas.
