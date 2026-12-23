/**
 * Página de productos. Mismo patrón que clientes.js:
 * listar con paginación, crear, editar y eliminar sin recargar la página.
 */

// ---------- Configuración y elementos de la página ----------
const URL_API = 'api/productos.php';
const POR_PAGINA = 10;

const tabla = document.getElementById('tabla-productos');
const contador = document.getElementById('contador-productos');
const contenedorPaginacion = document.getElementById('paginacion');

const form = document.getElementById('form-producto');
const tituloForm = document.getElementById('titulo-form');
const btnGuardar = document.getElementById('btn-guardar');
const btnCancelar = document.getElementById('btn-cancelar');

let paginaActual = 1;
let productos = [];

// ---------- LISTAR ----------
async function cargarProductos(pagina = paginaActual) {
  try {
    const respuesta = await api(`${URL_API}?pagina=${pagina}&por_pagina=${POR_PAGINA}`);

    // Si la página quedó vacía (borramos el último de la última página), volver a la anterior.
    if (respuesta.datos.length === 0 && pagina > 1) {
      return cargarProductos(pagina - 1);
    }

    paginaActual = respuesta.pagina;
    productos = respuesta.datos;

    pintarTabla();
    contador.textContent = respuesta.total === 1 ? '1 producto' : `${respuesta.total} productos`;
    pintarPaginacion(contenedorPaginacion, respuesta, cargarProductos);
  } catch (error) {
    pintarFilaUnica('No se pudo cargar el inventario.');
    mostrarMensaje(error.message, 'error');
  }
}

function pintarFilaUnica(texto) {
  tabla.innerHTML = '';
  const fila = document.createElement('tr');
  const celda = document.createElement('td');
  celda.colSpan = 4;
  celda.className = 'vacio';
  celda.textContent = texto;
  fila.appendChild(celda);
  tabla.appendChild(fila);
}

function pintarTabla() {
  if (productos.length === 0) {
    pintarFilaUnica('Todavía no hay productos. Registra el primero con el formulario.');
    return;
  }

  tabla.innerHTML = '';

  for (const producto of productos) {
    const fila = document.createElement('tr');

    const celdaNombre = document.createElement('td');
    celdaNombre.textContent = producto.nombre; // textContent: protección contra XSS

    // Precio con formato de pesos: 3200 → "$ 3.200,00"
    const celdaPrecio = document.createElement('td');
    celdaPrecio.className = 'derecha';
    celdaPrecio.textContent = formatoPesos(producto.precio);

    // Stock como etiqueta: 0 → "Agotado" (rojo), 1 a 5 → "Quedan N" (ámbar), más → el número.
    const celdaStock = document.createElement('td');
    celdaStock.className = 'derecha';
    const etiquetaStock = document.createElement('span');
    if (producto.stock === 0) {
      etiquetaStock.textContent = 'Agotado';
      etiquetaStock.className = 'stock stock-agotado';
    } else if (producto.stock <= 5) {
      etiquetaStock.textContent = `Quedan ${producto.stock}`;
      etiquetaStock.className = 'stock stock-bajo';
    } else {
      etiquetaStock.textContent = producto.stock;
      etiquetaStock.className = 'stock';
    }
    celdaStock.appendChild(etiquetaStock);

    const celdaAcciones = document.createElement('td');
    celdaAcciones.className = 'acciones-tabla';

    const btnEditar = document.createElement('button');
    btnEditar.type = 'button';
    btnEditar.className = 'btn secundario chico';
    btnEditar.textContent = 'Editar';
    btnEditar.addEventListener('click', () => editarProducto(producto));

    const btnEliminar = document.createElement('button');
    btnEliminar.type = 'button';
    btnEliminar.className = 'btn peligro chico';
    btnEliminar.textContent = 'Eliminar';
    btnEliminar.addEventListener('click', () => eliminarProducto(producto));

    celdaAcciones.append(btnEditar, btnEliminar);
    fila.append(celdaNombre, celdaPrecio, celdaStock, celdaAcciones);
    tabla.appendChild(fila);
  }
}

// ---------- VALIDAR EN EL NAVEGADOR (mismas reglas que PHP) ----------
function validarFormulario(datos) {
  const errores = {};

  if (datos.nombre === '') {
    errores.nombre = 'El nombre es obligatorio.';
  }

  if (datos.precio === '') {
    errores.precio = 'El precio es obligatorio.';
  } else if (!/^\d{1,10}(\.\d{1,2})?$/.test(datos.precio)) {
    errores.precio = 'El precio debe ser un número mayor o igual a 0, con máximo 2 decimales.';
  }

  if (datos.stock === '') {
    errores.stock = 'El stock es obligatorio.';
  } else if (!/^\d+$/.test(datos.stock) || Number(datos.stock) > 1000000) {
    errores.stock = 'El stock debe ser un número entero entre 0 y 1.000.000.';
  }

  return errores;
}

// ---------- CREAR / ACTUALIZAR ----------
form.addEventListener('submit', async (evento) => {
  evento.preventDefault(); // sin recargar la página

  const datos = {
    nombre: form.nombre.value.trim(),
    // Si alguien escribe con coma decimal (12600,5), se cambia por punto (12600.5).
    precio: form.precio.value.trim().replace(',', '.'),
    stock: form.stock.value.trim(),
  };
  const id = form.producto_id.value; // vacío = crear; con número = editar

  const errores = validarFormulario(datos);
  mostrarErroresCampos(form, errores);
  if (Object.keys(errores).length > 0) return;

  btnGuardar.disabled = true;
  try {
    let respuesta;
    if (id) {
      respuesta = await api(`${URL_API}?id=${id}`, 'PUT', datos);
    } else {
      respuesta = await api(URL_API, 'POST', datos);
    }

    mostrarMensaje(respuesta.mensaje, 'exito');
    limpiarFormulario();
    await cargarProductos();
  } catch (error) {
    mostrarErroresCampos(form, error.campos || {});
    mostrarMensaje(error.message, 'error');
  } finally {
    btnGuardar.disabled = false;
  }
});

// ---------- EDITAR ----------
function editarProducto(producto) {
  form.producto_id.value = producto.id;
  form.nombre.value = producto.nombre;
  form.precio.value = Number(producto.precio); // "3200.00" → 3200
  form.stock.value = producto.stock;

  tituloForm.textContent = 'Editar producto';
  btnGuardar.textContent = 'Guardar cambios';
  btnCancelar.hidden = false;
  mostrarErroresCampos(form, {});
  form.nombre.focus();
}

function limpiarFormulario() {
  form.reset();
  form.producto_id.value = '';
  tituloForm.textContent = 'Nuevo producto';
  btnGuardar.textContent = 'Guardar producto';
  btnCancelar.hidden = true;
  mostrarErroresCampos(form, {});
}

btnCancelar.addEventListener('click', limpiarFormulario);

// ---------- ELIMINAR ----------
async function eliminarProducto(producto) {
  if (!confirm(`¿Eliminar "${producto.nombre}"? Esta acción no se puede deshacer.`)) return;

  try {
    const respuesta = await api(`${URL_API}?id=${producto.id}`, 'DELETE');
    mostrarMensaje(respuesta.mensaje, 'exito');

    if (form.producto_id.value === String(producto.id)) {
      limpiarFormulario();
    }
    await cargarProductos();
  } catch (error) {
    // Por ejemplo: "No se puede eliminar: el producto ya aparece en facturas."
    mostrarMensaje(error.message, 'error');
  }
}

// ---------- Al abrir la página ----------
cargarProductos();
