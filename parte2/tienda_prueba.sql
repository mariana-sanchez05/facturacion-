-- Base de datos de prueba para reproducir el error del módulo de ventas.
-- Es una copia pequeña de "tienda" (no es la del proyecto de facturación).
-- Ejecutar:  mysql -u root < parte2/tienda_prueba.sql

DROP DATABASE IF EXISTS tienda;
CREATE DATABASE tienda CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE tienda;

CREATE TABLE clientes (
  id     INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  nombre VARCHAR(100) NOT NULL
) ENGINE=InnoDB;

CREATE TABLE productos (
  id     INT UNSIGNED  NOT NULL AUTO_INCREMENT PRIMARY KEY,
  nombre VARCHAR(100)  NOT NULL,
  precio DECIMAL(12,2) NOT NULL,
  stock  INT           NOT NULL
) ENGINE=InnoDB;

CREATE TABLE facturas (
  id         INT UNSIGNED  NOT NULL AUTO_INCREMENT PRIMARY KEY,
  cliente_id INT UNSIGNED  NOT NULL,
  fecha      DATETIME      NOT NULL,
  total      DECIMAL(12,2) NOT NULL DEFAULT 0,
  FOREIGN KEY (cliente_id) REFERENCES clientes (id)
) ENGINE=InnoDB;

CREATE TABLE factura_detalle (
  id              INT UNSIGNED  NOT NULL AUTO_INCREMENT PRIMARY KEY,
  factura_id      INT UNSIGNED  NOT NULL,
  producto_id     INT UNSIGNED  NOT NULL,
  cantidad        INT           NOT NULL,
  precio_unitario DECIMAL(12,2) NOT NULL,
  FOREIGN KEY (factura_id)  REFERENCES facturas (id) ON DELETE CASCADE,
  FOREIGN KEY (producto_id) REFERENCES productos (id)
) ENGINE=InnoDB;

INSERT INTO clientes (nombre) VALUES ('Carlos Pérez'), ('Ana O''Brien'), ('Luisa Gómez');

INSERT INTO productos (nombre, precio, stock) VALUES
  ('Arroz 500 g',  3200.00, 50),
  ('Aceite 1 L',  12600.50, 20),
  ('Café 250 g',   9800.00, 10),
  ('Panela 1 kg',  3800.00, 30);
