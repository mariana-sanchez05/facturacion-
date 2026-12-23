-- ============================================================
-- Top 5 de productos más vendidos
-- Muestra, por producto: unidades vendidas y valor total vendido.
--
-- Cómo ejecutarlo (desde la carpeta del proyecto):
--   mysql -u root facturacion < sql/top5_productos.sql
-- o pegarlo en la pestaña SQL de phpMyAdmin.
-- ============================================================

SELECT
    p.id,
    p.nombre                                   AS producto,
    SUM(d.cantidad)                            AS unidades_vendidas,
    SUM(d.cantidad * d.precio_unitario)        AS valor_total_vendido
FROM factura_detalle d
JOIN facturas  f ON f.id = d.factura_id      -- para saber si la factura está activa
JOIN productos p ON p.id = d.producto_id     -- para mostrar el nombre del producto
WHERE f.estado = 'activa'                    -- las facturas anuladas no cuentan como venta
GROUP BY p.id, p.nombre                      -- una fila por producto
ORDER BY unidades_vendidas DESC,             -- primero los que más unidades vendieron
         valor_total_vendido DESC            -- si empatan, el que más dinero generó
LIMIT 5;

-- Notas:
-- * Se usa d.precio_unitario (el precio guardado al vender), no p.precio
--   (el precio actual), porque el precio del producto pudo cambiar después.
-- * Las facturas eliminadas ya no existen y sus renglones se borraron
--   (ON DELETE CASCADE), así que tampoco cuentan.
