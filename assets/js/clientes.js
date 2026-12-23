/**
 * Página de clientes.
 * Paso 7a: llenar la tabla con los clientes de la API, con paginación.
 */

// ---------- Configuración y elementos de la página ----------
const URL_API = 'api/clientes.php';
const POR_PAGINA = 10;

// Buscamos en el HTML los elementos que vamos a modificar (por su id).
const tabla = document.getElementById('tabla-clientes');
const contador = document.getElementById('contador-clientes');
const contenedorPaginacion = document.getElementById('paginacion');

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

    // Celda de acciones: los botones Editar y Eliminar llegan en los pasos 7b y 7c.
    const celdaAcciones = document.createElement('td');
    celdaAcciones.className = 'acciones-tabla';

    fila.append(celdaDocumento, celdaNombre, celdaEmail, celdaAcciones);
    tabla.appendChild(fila);
  }
}

// ---------- Al abrir la página ----------
cargarClientes();
