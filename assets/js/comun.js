/**
 * Funciones compartidas por todas las páginas (clientes, productos, facturas).
 * Es el equivalente en JavaScript de api/helpers.php.
 */

/**
 * Hace una petición a nuestra API y devuelve la respuesta ya convertida a objeto.
 *
 *   api('api/clientes.php')                     → GET
 *   api('api/clientes.php', 'POST', {nombre})   → POST con datos en JSON
 *
 * Si PHP responde con un error (400, 404, 409, 422, 500...), lanza un Error con el
 * mensaje que envió PHP, para poder mostrarlo con try / catch.
 */
async function api(url, metodo = 'GET', datos = null) {
  const opciones = { method: metodo, headers: {} };

  // Si hay datos que enviar, van en el cuerpo como texto JSON.
  if (datos !== null) {
    opciones.headers['Content-Type'] = 'application/json';
    opciones.body = JSON.stringify(datos);
  }

  let respuesta;
  try {
    respuesta = await fetch(url, opciones);
  } catch {
    // fetch solo falla así cuando no hay conexión con el servidor.
    throw new Error('No se pudo conectar con el servidor. Verifica que Apache esté encendido.');
  }

  // Convertimos el JSON de la respuesta. Si no es JSON, usamos un objeto vacío.
  const json = await respuesta.json().catch(() => ({}));

  // respuesta.ok es true para los códigos 200 a 299 (éxito).
  if (!respuesta.ok) {
    const error = new Error(json.error || 'Ocurrió un error inesperado.');
    error.campos = json.campos || {}; // errores por campo (validación de PHP)
    throw error;
  }

  return json;
}

/**
 * Muestra un mensaje verde (exito) o rojo (error) en la caja <div id="mensaje">.
 * Los de éxito se ocultan solos a los 3 segundos.
 */
function mostrarMensaje(texto, tipo = 'exito') {
  const caja = document.getElementById('mensaje');
  caja.textContent = texto;
  caja.className = 'mensaje ' + tipo;

  clearTimeout(caja.temporizador);
  if (tipo === 'exito') {
    caja.temporizador = setTimeout(() => { caja.className = 'mensaje'; }, 3000);
  }
}

/**
 * Formatea un valor como pesos colombianos: 12600.5 → "$ 12.600,50".
 * Intl.NumberFormat es la herramienta del navegador para formatear números y monedas.
 */
const formateadorPesos = new Intl.NumberFormat('es-CO', {
  style: 'currency',
  currency: 'COP',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

function formatoPesos(valor) {
  return formateadorPesos.format(Number(valor));
}

/**
 * Formatea una fecha de MySQL ("2026-12-22 21:33:38") de forma legible:
 * "22 dic 2026, 9:33 p. m."
 */
const formateadorFecha = new Intl.DateTimeFormat('es-CO', { dateStyle: 'medium', timeStyle: 'short' });

function formatoFecha(fechaMysql) {
  // MySQL separa fecha y hora con espacio; JavaScript espera una "T": 2026-12-22T21:33:38
  return formateadorFecha.format(new Date(fechaMysql.replace(' ', 'T')));
}

/**
 * Muestra los errores de validación debajo de cada campo del formulario.
 *
 *   campos → objeto { nombreDelCampo: 'mensaje de error' }
 *            (el mismo formato que envía PHP en "campos")
 *
 * Para cada campo busca <small id="error-NOMBRE"> y el input con name="NOMBRE".
 * Llamarla con {} limpia todos los errores.
 */
function mostrarErroresCampos(form, campos) {
  // 1. Limpiar los errores anteriores
  form.querySelectorAll('.error-campo').forEach((small) => { small.textContent = ''; });
  form.querySelectorAll('.invalido').forEach((input) => input.classList.remove('invalido'));

  // 2. Pintar los nuevos. Object.entries convierte {a: 1} en [['a', 1]] para recorrerlo.
  for (const [campo, mensaje] of Object.entries(campos)) {
    const small = form.querySelector(`#error-${campo}`);
    const input = form.querySelector(`[name="${campo}"]`);
    if (small) small.textContent = mensaje;
    if (input) input.classList.add('invalido'); // borde rojo
  }
}

/**
 * Dibuja los botones "Anterior / Siguiente" debajo de una tabla.
 *
 *   contenedor → el <div> donde van los botones
 *   info       → la respuesta paginada de la API (pagina, total_paginas...)
 *   irA        → función que se llama con el número de página al hacer clic
 */
function pintarPaginacion(contenedor, info, irA) {
  contenedor.innerHTML = '';

  // Si todo cabe en una sola página, no hace falta mostrar botones.
  if (info.total_paginas <= 1) return;

  const anterior = document.createElement('button');
  anterior.type = 'button';
  anterior.className = 'btn secundario chico';
  anterior.textContent = 'Anterior';
  anterior.disabled = info.pagina <= 1;
  anterior.addEventListener('click', () => irA(info.pagina - 1));

  const estado = document.createElement('span');
  estado.className = 'paginacion-estado';
  estado.textContent = `Página ${info.pagina} de ${info.total_paginas}`;

  const siguiente = document.createElement('button');
  siguiente.type = 'button';
  siguiente.className = 'btn secundario chico';
  siguiente.textContent = 'Siguiente';
  siguiente.disabled = info.pagina >= info.total_paginas;
  siguiente.addEventListener('click', () => irA(info.pagina + 1));

  contenedor.append(anterior, estado, siguiente);
}
