/**
 * Página de clientes.
 * 7a: llenar la tabla con los clientes de la API, con paginación.
 * 7b: crear y editar desde el formulario, sin recargar la página.
 * 7c: eliminar, con confirmación.
 */

// ---------- Configuración y elementos de la página ----------
const URL_API = 'api/clientes.php';
const POR_PAGINA = 10;

// Buscamos en el HTML los elementos que vamos a modificar (por su id).
const tabla = document.getElementById('tabla-clientes');
const contador = document.getElementById('contador-clientes');
const contenedorPaginacion = document.getElementById('paginacion');

const form = document.getElementById('form-cliente');
const tituloForm = document.getElementById('titulo-form');
const btnGuardar = document.getElementById('btn-guardar');
const btnCancelar = document.getElementById('btn-cancelar');

// Estado de la página: en qué página estamos y qué clientes se están mostrando.
let paginaActual = 1;
let clientes = [];

// ---------- LISTAR ----------
/**
 * Pide a la API una página de clientes y la dibuja.
 */
async function cargarClientes(pagina = paginaActual) {
  try {
    const respuesta = await api(`${URL_API}?pagina=${pagina}&por_pagina=${POR_PAGINA}`);

    // Caso especial: si estamos en una página que quedó vacía (por ejemplo,
    // borramos el único cliente de la última página), volvemos a la anterior.
    if (respuesta.datos.length === 0 && pagina > 1) {
      return cargarClientes(pagina - 1);
    }

    paginaActual = respuesta.pagina;
    clientes = respuesta.datos;

    pintarTabla();
    contador.textContent = respuesta.total === 1 ? '1 registrado' : `${respuesta.total} registrados`;
    pintarPaginacion(contenedorPaginacion, respuesta, cargarClientes);
  } catch (error) {
    pintarFilaUnica('No se pudo cargar el listado.');
    mostrarMensaje(error.message, 'error');
  }
}

/**
 * Dibuja una fila con un solo mensaje que ocupa toda la tabla (vacío, error...).
 */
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

/**
 * Dibuja una fila <tr> por cada cliente.
 */
function pintarTabla() {
  if (clientes.length === 0) {
    pintarFilaUnica('Todavía no hay clientes. Registra el primero con el formulario.');
    return;
  }

  tabla.innerHTML = ''; // borra las filas anteriores

  for (const cliente of clientes) {
    const fila = document.createElement('tr');

    // Una celda por cada dato. Usamos textContent (y NO innerHTML) para que,
    // si alguien escribe <script> en un nombre, se muestre como texto y no
    // se ejecute (protección contra XSS).
    const celdaDocumento = document.createElement('td');
    celdaDocumento.className = 'num';
    celdaDocumento.textContent = cliente.documento;

    const celdaNombre = document.createElement('td');
    celdaNombre.textContent = cliente.nombre;

    const celdaEmail = document.createElement('td');
    celdaEmail.textContent = cliente.email;

    // Celda de acciones: Editar y Eliminar.
    const celdaAcciones = document.createElement('td');
    celdaAcciones.className = 'acciones-tabla';

    const btnEditar = document.createElement('button');
    btnEditar.type = 'button';
    btnEditar.className = 'btn secundario chico';
    btnEditar.textContent = 'Editar';
    // Al hacer clic, se llama editarCliente con ESTE cliente.
    btnEditar.addEventListener('click', () => editarCliente(cliente));

    const btnEliminar = document.createElement('button');
    btnEliminar.type = 'button';
    btnEliminar.className = 'btn peligro chico';
    btnEliminar.textContent = 'Eliminar';
    btnEliminar.addEventListener('click', () => eliminarCliente(cliente));

    celdaAcciones.append(btnEditar, btnEliminar);

    fila.append(celdaDocumento, celdaNombre, celdaEmail, celdaAcciones);
    tabla.appendChild(fila);
  }
}

// ---------- VALIDAR EN EL NAVEGADOR ----------
/**
 * Revisa los datos antes de enviarlos, para avisar al instante.
 * Son las MISMAS reglas de PHP. PHP vuelve a validar igual, porque lo que pasa
 * en el navegador se puede saltar o manipular.
 * Devuelve un objeto { campo: 'mensaje' } (vacío si todo está bien).
 */
function validarFormulario(datos) {
  const errores = {};

  if (datos.documento === '') {
    errores.documento = 'El documento es obligatorio.';
  } else if (!/^[A-Za-z0-9]{4,20}$/.test(datos.documento)) {
    errores.documento = 'El documento debe tener de 4 a 20 letras o números, sin espacios ni puntos.';
  }

  if (datos.nombre === '') {
    errores.nombre = 'El nombre es obligatorio.';
  }

  if (datos.email === '') {
    errores.email = 'El email es obligatorio.';
  } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(datos.email)) {
    errores.email = 'El email no tiene un formato válido (ejemplo: nombre@correo.com).';
  }

  return errores;
}

// ---------- CREAR / ACTUALIZAR ----------
// "Escuchamos" el envío del formulario (botón Guardar o tecla Enter).
form.addEventListener('submit', async (evento) => {
  // ¡Clave! Evita el comportamiento por defecto del formulario (recargar la página).
  evento.preventDefault();

  // 1. Tomar lo que escribió el usuario, sin espacios sobrantes.
  const datos = {
    documento: form.documento.value.trim(),
    nombre: form.nombre.value.trim(),
    email: form.email.value.trim(),
  };
  const id = form.cliente_id.value; // vacío = crear; con número = editar

  // 2. Validar en el navegador. Si hay errores, se muestran y no se envía nada.
  const errores = validarFormulario(datos);
  mostrarErroresCampos(form, errores);
  if (Object.keys(errores).length > 0) return;

  // 3. Enviar a la API. Se desactiva el botón para evitar doble clic (doble registro).
  btnGuardar.disabled = true;
  try {
    let respuesta;
    if (id) {
      respuesta = await api(`${URL_API}?id=${id}`, 'PUT', datos);   // editar
    } else {
      respuesta = await api(URL_API, 'POST', datos);                // crear
    }

    mostrarMensaje(respuesta.mensaje, 'exito');
    limpiarFormulario();
    await cargarClientes(); // recargar la tabla para ver el cambio
  } catch (error) {
    // Errores que encontró PHP (p. ej. "documento ya registrado"): debajo de cada campo
    // y arriba en la caja roja.
    mostrarErroresCampos(form, error.campos || {});
    mostrarMensaje(error.message, 'error');
  } finally {
    // finally se ejecuta siempre, haya salido bien o mal.
    btnGuardar.disabled = false;
  }
});

// ---------- EDITAR: pasar los datos de la fila al formulario ----------
function editarCliente(cliente) {
  form.cliente_id.value = cliente.id;
  form.documento.value = cliente.documento;
  form.nombre.value = cliente.nombre;
  form.email.value = cliente.email;

  tituloForm.textContent = 'Editar cliente';
  btnGuardar.textContent = 'Guardar cambios';
  btnCancelar.hidden = false;
  mostrarErroresCampos(form, {});
  form.documento.focus(); // pone el cursor en la primera casilla
}

// ---------- Volver el formulario a "Nuevo cliente" ----------
function limpiarFormulario() {
  form.reset();                 // vacía todas las casillas
  form.cliente_id.value = '';   // (reset no siempre vacía los campos ocultos)
  tituloForm.textContent = 'Nuevo cliente';
  btnGuardar.textContent = 'Guardar cliente';
  btnCancelar.hidden = true;
  mostrarErroresCampos(form, {});
}

btnCancelar.addEventListener('click', limpiarFormulario);

// ---------- ELIMINAR ----------
async function eliminarCliente(cliente) {
  // 1. Confirmar. confirm() muestra Aceptar/Cancelar y devuelve true o false.
  const seguro = confirm(`¿Eliminar a ${cliente.nombre}? Esta acción no se puede deshacer.`);
  if (!seguro) return;

  try {
    // 2. Pedir a la API que lo elimine.
    const respuesta = await api(`${URL_API}?id=${cliente.id}`, 'DELETE');
    mostrarMensaje(respuesta.mensaje, 'exito');

    // 3. Si justo lo estábamos editando, el formulario vuelve a "Nuevo cliente".
    if (form.cliente_id.value === String(cliente.id)) {
      limpiarFormulario();
    }

    // 4. Recargar la tabla (si la página quedó vacía, cargarClientes vuelve a la anterior).
    await cargarClientes();
  } catch (error) {
    // Por ejemplo: "No se puede eliminar: el cliente tiene facturas registradas."
    mostrarMensaje(error.message, 'error');
  }
}

// ---------- Al abrir la página ----------
cargarClientes();
