-- =============================================================
--  Esquema de la base de datos: facturacion
--  Motor: MySQL / MariaDB
--  Ejecutar:  mysql -u root -e "source sql/schema.sql"
-- =============================================================

-- Crea la base de datos si no existe.
-- utf8mb4 permite guardar tildes, ñ, apóstrofes (O'Brien) y emojis.
CREATE DATABASE IF NOT EXISTS facturacion
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE facturacion;

-- Si las tablas ya existen, se borran para empezar limpio.
-- El orden importa: primero las que "apuntan" a otras (hijas),
-- luego las "apuntadas" (padres). Si no, la llave foránea lo impide.
DROP TABLE IF EXISTS factura_detalle;
DROP TABLE IF EXISTS facturas;
DROP TABLE IF EXISTS productos;
DROP TABLE IF EXISTS clientes;

-- -------------------------------------------------------------
--  CLIENTES
-- -------------------------------------------------------------
CREATE TABLE clientes (
  id         INT UNSIGNED NOT NULL AUTO_INCREMENT,  -- llave primaria, MySQL asigna 1, 2, 3...
  documento  VARCHAR(20)  NOT NULL,                 -- texto: puede tener ceros a la izquierda o letras (pasaporte)
  nombre     VARCHAR(100) NOT NULL,
  email      VARCHAR(150) NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_clientes_documento (documento)      -- no puede haber dos clientes con el mismo documento
) ENGINE=InnoDB;                                    -- InnoDB es el motor que soporta llaves foráneas y transacciones

-- -------------------------------------------------------------
--  PRODUCTOS
-- -------------------------------------------------------------
CREATE TABLE productos (
  id      INT UNSIGNED  NOT NULL AUTO_INCREMENT,
  nombre  VARCHAR(100)  NOT NULL,
  precio  DECIMAL(12,2) NOT NULL,                   -- dinero: siempre DECIMAL, nunca FLOAT
  stock   INT           NOT NULL DEFAULT 0,
  PRIMARY KEY (id),
  CONSTRAINT chk_productos_precio CHECK (precio >= 0),  -- la BD rechaza precios negativos
  CONSTRAINT chk_productos_stock  CHECK (stock  >= 0)   -- y stock negativo (última línea de defensa)
) ENGINE=InnoDB;

-- -------------------------------------------------------------
--  FACTURAS (cabecera)
-- -------------------------------------------------------------
CREATE TABLE facturas (
  id          INT UNSIGNED  NOT NULL AUTO_INCREMENT,
  cliente_id  INT UNSIGNED  NOT NULL,               -- mismo tipo que clientes.id (obligatorio para la FK)
  fecha       DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  total       DECIMAL(12,2) NOT NULL DEFAULT 0,
  -- Campo extra (no está en el modelo mínimo): permite ANULAR una factura
  -- sin borrarla, como se hace en contabilidad real.
  estado      ENUM('activa','anulada') NOT NULL DEFAULT 'activa',
  PRIMARY KEY (id),
  CONSTRAINT fk_facturas_cliente
    FOREIGN KEY (cliente_id) REFERENCES clientes (id)
    ON DELETE RESTRICT                              -- no deja borrar un cliente que tiene facturas
    ON UPDATE CASCADE
) ENGINE=InnoDB;

-- -------------------------------------------------------------
--  FACTURA_DETALLE (renglones de cada factura)
-- -------------------------------------------------------------
CREATE TABLE factura_detalle (
  id               INT UNSIGNED  NOT NULL AUTO_INCREMENT,
  factura_id       INT UNSIGNED  NOT NULL,
  producto_id      INT UNSIGNED  NOT NULL,
  cantidad         INT           NOT NULL,
  precio_unitario  DECIMAL(12,2) NOT NULL,          -- precio "congelado" al momento de vender
  PRIMARY KEY (id),
  CONSTRAINT chk_detalle_cantidad CHECK (cantidad > 0),
  CONSTRAINT chk_detalle_precio   CHECK (precio_unitario >= 0),
  CONSTRAINT fk_detalle_factura
    FOREIGN KEY (factura_id) REFERENCES facturas (id)
    ON DELETE CASCADE,                              -- si se borra la factura, se borran sus renglones
  CONSTRAINT fk_detalle_producto
    FOREIGN KEY (producto_id) REFERENCES productos (id)
    ON DELETE RESTRICT                              -- no deja borrar un producto que ya se vendió
) ENGINE=InnoDB;
