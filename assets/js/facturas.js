/**
 * Página de facturas: listado paginado + ventana de detalle con Anular y Eliminar.
 */

// ---------- Configuración y elementos de la página ----------
const URL_API = 'api/facturas.php';
const POR_PAGINA = 10;

const tabla = document.getElementById('tabla-facturas');
const contador = document.getElementById('contador-facturas');
const contenedorPaginacion = document.getElementById('paginacion');

// Elementos de la ventana de detalle
const dialogo = document.getElementById('dialogo-factura');
const btnAnular = document.getElementById('btn-anular');
const btnEliminar = document.getElementById('btn-eliminar');
const btnCerrar = document.getElementById('btn-cerrar');

let paginaActual = 1;
let facturaAbierta = null; // la factura que se está viendo en la ventana

// ---------- LISTAR ----------
async function cargarFacturas(pagina = paginaActual) {
  try {
    const respuesta = await api(`${URL_API}?pagina=${pagina}&por_pagina=${POR_PAGINA}`);

    if (respuesta.datos.length === 0 && pagina > 1) {
      return cargarFacturas(pagina - 1);
    }

    paginaActual = respuesta.pagina;
    pintarTabla(respuesta.datos);
    contador.textContent = respuesta.total === 1 ? '1 factura' : `${respuesta.total} facturas`;
    pintarPaginacion(contenedorPaginacion, respuesta, cargarFacturas);
  } catch (error) {
    pintarFilaUnica('No se pudo cargar el historial.');
    mostrarMensaje(error.message, 'error');
  }
}

function pintarFilaUnica(texto) {
  tabla.innerHTML = '';
  const fila = document.createElement('tr');
  const celda = document.createElement('td');
  celda.colSpan = 6;
  celda.className = 'vacio';
  celda.textContent = texto;
  fila.appendChild(celda);
  tabla.appendChild(fila);
}

/**
 * Crea la etiqueta verde "Activa" o roja "Anulada".
 */
function crearEtiquetaEstado(estado) {
  const etiqueta = document.createElement('span');
  etiqueta.className = `estado estado-${estado}`;
  etiqueta.textContent = estado === 'activa' ? 'Activa' : 'Anulada';
  return etiqueta;
}

/**
 * Crea una celda <td> con un texto (y opcionalmente una clase CSS).
 */
function crearCelda(texto, clase = '') {
  const celda = document.createElement('td');
  celda.textContent = texto;
  if (clase) celda.className = clase;
  return celda;
}

function pintarTabla(facturas) {
  if (facturas.length === 0) {
    pintarFilaUnica('Todavía no hay facturas registradas.');
    return;
  }

  tabla.innerHTML = '';

  for (const factura of facturas) {
    const fila = document.createElement('tr');
    if (factura.estado === 'anulada') fila.classList.add('fila-anulada');

    const celdaEstado = document.createElement('td');
    celdaEstado.appendChild(crearEtiquetaEstado(factura.estado));

    const celdaAcciones = document.createElement('td');
    celdaAcciones.className = 'acciones-tabla';
    const btnVer = document.createElement('button');
    btnVer.type = 'button';
    btnVer.className = 'btn secundario chico';
    btnVer.textContent = 'Ver';
    btnVer.addEventListener('click', () => verFactura(factura.id));
    celdaAcciones.appendChild(btnVer);

    fila.append(
      crearCelda(`#${factura.id}`, 'num'),
      crearCelda(formatoFecha(factura.fecha)),
      crearCelda(factura.cliente),
      crearCelda(formatoPesos(factura.total), 'derecha'),
      celdaEstado,
      celdaAcciones,
    );
    tabla.appendChild(fila);
  }
}

// ---------- VER DETALLE ----------
async function verFactura(id) {
  try {
    const factura = await api(`${URL_API}?id=${id}`);
    facturaAbierta = factura;
    llenarDialogo(factura);
    dialogo.showModal(); // abre la ventana encima de la página
  } catch (error) {
    mostrarMensaje(error.message, 'error');
  }
}

/**
 * Pone los datos de la factura dentro de la ventana de detalle.
 */
function llenarDialogo(factura) {
  document.getElementById('det-titulo').textContent = `Factura #${factura.id}`;
  document.getElementById('det-fecha').textContent = formatoFecha(factura.fecha);
  document.getElementById('det-cliente').textContent = factura.cliente;
  document.getElementById('det-documento').textContent = factura.documento;
  document.getElementById('det-email').textContent = factura.email;

  const celdaEstado = document.getElementById('det-estado');
  celdaEstado.innerHTML = '';
  celdaEstado.appendChild(crearEtiquetaEstado(factura.estado));

  // El sello rojo solo se ve si está anulada.
  const anulada = factura.estado === 'anulada';
  document.getElementById('det-sello').hidden = !anulada;

  // Una factura anulada ya no se puede volver a anular.
  btnAnular.hidden = anulada;

  // Renglones
  const renglones = document.getElementById('det-renglones');
  renglones.innerHTML = '';
  for (const renglon of factura.detalle) {
    const fila = document.createElement('tr');
    fila.append(
      crearCelda(renglon.producto),
      crearCelda(renglon.cantidad, 'derecha'),
      crearCelda(formatoPesos(renglon.precio_unitario), 'derecha'),
      crearCelda(formatoPesos(renglon.subtotal), 'derecha'),
    );
    renglones.appendChild(fila);
  }

  document.getElementById('det-total').textContent = formatoPesos(factura.total);
}

btnCerrar.addEventListener('click', () => dialogo.close());

// ---------- ANULAR ----------
btnAnular.addEventListener('click', async () => {
  const id = facturaAbierta.id;
  if (!confirm(`¿Anular la factura #${id}? Las unidades vuelven al inventario y la factura queda marcada como anulada.`)) return;

  try {
    const respuesta = await api(`${URL_API}?id=${id}`, 'PATCH');
    mostrarMensaje(respuesta.mensaje, 'exito');
    await verFactura(id);    // recarga el detalle: ahora con el sello ANULADA
    await cargarFacturas();  // y el listado
  } catch (error) {
    dialogo.close();
    mostrarMensaje(error.message, 'error');
  }
});

// ---------- ELIMINAR ----------
btnEliminar.addEventListener('click', async () => {
  const id = facturaAbierta.id;
  const aviso = facturaAbierta.estado === 'activa'
    ? `¿Eliminar la factura #${id}? Las unidades vuelven al inventario. Esta acción no se puede deshacer.`
    : `¿Eliminar la factura #${id}? Esta acción no se puede deshacer.`;
  if (!confirm(aviso)) return;

  try {
    const respuesta = await api(`${URL_API}?id=${id}`, 'DELETE');
    dialogo.close();
    mostrarMensaje(respuesta.mensaje, 'exito');
    await cargarFacturas();
  } catch (error) {
    dialogo.close();
    mostrarMensaje(error.message, 'error');
  }
});

// ---------- Al abrir la página ----------
cargarFacturas();

// Si venimos de "Nueva factura" (facturas.html?creada=15): mensaje + abrir su detalle.
const facturaCreada = new URLSearchParams(window.location.search).get('creada');
if (facturaCreada) {
  mostrarMensaje(`Factura #${facturaCreada} creada correctamente.`, 'exito');
  history.replaceState(null, '', 'facturas.html'); // limpia la URL (para que F5 no lo repita)
  verFactura(Number(facturaCreada));
}
